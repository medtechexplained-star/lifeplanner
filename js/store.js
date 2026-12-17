// LifePlanner data layer: Supabase is the single source of truth; IndexedDB keeps a snapshot
// (opens instantly, works offline) and a queue of writes made offline (sent when back online, last change wins).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SEED } from './seed.js';
import { ymd, addDays, weekStart } from './engine.js';

export const SUPABASE_URL = 'https://tkvxikgsivtzkevhkblq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_iE_yVN7nxSdIvGQtAFht9g_IOnX2Oe4'; // publishable: safe in the page, RLS protects the data
export const DEMO = new URLSearchParams(location.search).has('demo');

export const sb = DEMO ? null : createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' } });

// ---------- tiny IndexedDB key/value ----------
const idb = (() => {
  let p; const open = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('lifeplanner', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('queue', { autoIncrement: true }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (store, mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out && 'result' in out ? out.result : undefined); t.onerror = () => rej(t.error); }); };
  return {
    get: k => tx('kv', 'readonly', s => s.get(k)), set: (k, v) => tx('kv', 'readwrite', s => s.put(v, k)),
    push: v => tx('queue', 'readwrite', s => s.add(v)),
    all: async () => { const db = await open(); return new Promise(res => { const out = []; const c = db.transaction('queue').objectStore('queue').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out.push([cur.key, cur.value]); cur.continue(); } else res(out); }; }); },
    del: k => tx('queue', 'readwrite', s => s.delete(k)), clear: () => tx('kv', 'readwrite', s => s.clear()),
  };
})();

// ---------- in-memory state ----------
export const D = { user: null, settings: {}, rota: [], commitments: [], targets: [], sessions: [], deadlines: [], mentor: [], sources: [], quranPages: 0, quranRead: {}, online: navigator.onLine, pending: 0 };
const listeners = new Set();
export const onChange = fn => listeners.add(fn);
const emit = () => { listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); };
const snapshot = () => idb.set('snap', JSON.parse(JSON.stringify({ ...D, online: undefined }))).catch(() => {});

const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
const T5 = t => t ? String(t).slice(0, 5) : t; // '07:45:00' -> '07:45'

// ---------- adapter: tables -> engine input ----------
export function engineInput() {
  const st = D.settings || {}, week = {};
  for (let i = 0; i < 7; i++) {
    const r = D.rota.find(x => x.weekday === i) || {}, o = (st.dayOverrides || {})[i] || {};
    week[i] = { on: !!r.on_duty, start: T5(r.start_time) || '08:00', end: T5(r.end_time) || '18:00', label: r.label || (r.on_duty ? 'Hospital' : 'Off'), wake: o.wake, sleep: o.sleep, brk: o.brk };
  }
  return {
    settings: { wake: st.wake || '06:30', sleep: st.sleep || '23:00', travel: st.travel ?? 20, prayerBuf: st.prayerBuf ?? 15, cap: st.cap ?? 8, capWork: st.capWork ?? 3, lat: st.lat ?? 51.5074, lng: st.lng ?? -0.1278, week },
    fixed: D.commitments.filter(c => c.active !== false).map(c => ({ id: c.id, title: c.title, days: c.weekdays || [], start: T5(c.start_time), end: T5(c.end_time) })),
    targets: D.targets.filter(t => t.active !== false).map(t => ({ id: t.id, title: t.title, dom: t.area, quota: t.weekly_minutes, session: t.session_minutes, pref: t.preferred, pri: t.priority, daily: t.daily, on: true, source_id: t.source_id })),
  };
}
export function doneMap() { const m = {}; for (const s of D.sessions) if (s.status === 'done' && s.target_id) { (m[s.day] ||= {})[s.target_id] = ((m[s.day] || {})[s.target_id] || 0) + (s.minutes || 0); } return m; }
export const sessionAt = (day, tid, slot) => D.sessions.find(s => s.day === day && s.target_id === tid && s.slot_min === slot);

// ---------- writes (optimistic, queued) ----------
const TBL = { quran: 'quran_pages', settings: 'settings', rota: 'rota_days', commitments: 'commitments', targets: 'targets', sessions: 'sessions', deadlines: 'deadlines' };
const CONFLICT = { quran: 'user_id,page', settings: 'user_id', sessions: 'user_id,day,target_id,slot_min' };
async function enqueue(op) { if (DEMO) return; await idb.push(op); D.pending++; flush(); }
let flushing = false;
export async function flush() {
  if (DEMO || flushing || !D.user || !navigator.onLine) return; flushing = true;
  try {
    for (const [k, op] of await idb.all()) {
      let r;
      if (op.op === 'merge' || (op.op === 'upsert' && op.t === 'settings')) { // old full-object writes are merged too
        r = await sb.rpc('merge_settings', { patch: op.patch || op.row.data });
        if (!r.error && !(await idb.all()).some(([k2, o]) => k2 !== k && o.key === 'settings')) { D.settings = r.data || D.settings; BASE = clone(D.settings); }
      }
      else if (op.op === 'upsert') { const oc = op.onConflict || CONFLICT[op.key]; r = await sb.from(op.t).upsert(op.row, oc ? { onConflict: oc } : undefined); }
      else { let q = sb.from(op.t).delete(); for (const f in op.match) q = q.eq(f, op.match[f]); r = await q; }
      if (r.error) { console.warn('sync', op, r.error); if (/JWT|auth/i.test(r.error.message)) break; } // bad row: drop it, keep going
      await idb.del(k); D.pending = Math.max(0, D.pending - 1);
    }
  } catch (e) { console.warn('flush paused', e); }
  flushing = false; D.pending = (await idb.all()).length; emit();
  if (D.pending && navigator.onLine && !flush.again) { flush.again = true; setTimeout(() => { flush.again = false; flush(); }, 300); } // items queued while we were sending
}
export async function upsert(key, row) {
  const now = new Date().toISOString(); row = { ...row, updated_at: now };
  if (key === 'settings') { D.settings = { ...row.data }; row.user_id = D.user?.id; }
  else {
    if (!row.id && key !== 'sessions') row.id = uuid();
    if (D.user) row.user_id = D.user.id;
    const list = D[key]; const i = key === 'sessions' ? list.findIndex(s => s.day === row.day && s.target_id === row.target_id && s.slot_min === row.slot_min) : list.findIndex(x => x.id === row.id);
    if (i >= 0) list[i] = { ...list[i], ...row }; else list.push(row);
  }
  emit(); snapshot(); await enqueue({ op: 'upsert', t: TBL[key], key, row });
  return row;
}
export async function remove(key, match) {
  D[key] = D[key].filter(x => !Object.keys(match).every(f => x[f] === match[f]));
  emit(); snapshot(); await enqueue({ op: 'del', t: TBL[key], match });
}
export async function markPage(page, on) {
  D.quranRead = { ...(D.quranRead || {}) }; if (on) D.quranRead[page] = ymd(new Date()); else delete D.quranRead[page];
  D.quranPages = Object.keys(D.quranRead).length; emit(); snapshot();
  if (on) await enqueue({ op: 'upsert', t: 'quran_pages', key: 'quran', row: { user_id: D.user?.id, page, read_on: ymd(new Date()), updated_at: new Date().toISOString() } });
  else await enqueue({ op: 'del', t: 'quran_pages', match: { page } });
}
export const put = (t, row, onConflict) => enqueue({ op: 'upsert', t, key: '_' + t, onConflict, row: { ...row, user_id: D.user?.id, updated_at: new Date().toISOString() } });
// Settings are merged on the server (merge_settings RPC), never replaced whole: a device with an
// old copy can no longer wipe keys or entries another device saved (e.g. dayNotes, prayed ticks).
let BASE = {}; // last settings copy known to be on the server
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const clone = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
export function applyPatch(cur, patch) { // mirrors merge_settings in SQL
  const out = { ...(cur || {}) };
  for (const k in patch) { const v = patch[k];
    if (v === null) delete out[k];
    else if (isObj(v) && isObj(out[k])) { const m = { ...out[k], ...v }; for (const i in m) if (m[i] === null) delete m[i]; out[k] = m; }
    else out[k] = v; }
  return out;
}
export async function saveSettings(patch) {
  const diff = {};
  for (const k in patch) { const v = patch[k], b = BASE[k];
    if (isObj(v) && isObj(b)) { const d = {}; for (const i in v) if (JSON.stringify(v[i]) !== JSON.stringify(b[i])) d[i] = v[i]; for (const i in b) if (!(i in v)) d[i] = null; if (Object.keys(d).length) diff[k] = d; }
    else if (JSON.stringify(v) !== JSON.stringify(b)) diff[k] = v === undefined ? null : v;
    BASE[k] = clone(v); }
  D.settings = { ...D.settings, ...patch }; emit(); snapshot();
  if (Object.keys(diff).length) await enqueue({ op: 'merge', t: 'settings', key: 'settings', patch: diff });
}

// ---------- loading ----------
async function loadAll() {
  const from = ymd(addDays(weekStart(new Date()), -28));
  const q = (t, f) => f ? f(sb.from(t).select('*')) : sb.from(t).select('*');
  const [st, ro, co, ta, se, de, me, so, qp] = await Promise.all([
    q('settings'), q('rota_days'), q('commitments'), q('targets'),
    q('sessions', x => x.gte('day', from)), q('deadlines'),
    q('mentor_notes', x => x.order('day', { ascending: false }).limit(7)),
    sb.from('content_sources').select('id,kind,title,author,area,meta'),
    sb.from('quran_pages').select('page,read_on'),
  ]);
  const err = [st, ro, co, ta, se, de, me, so].find(r => r.error); if (err) throw err.error;
  D.settings = st.data[0]?.data || {}; D.rota = ro.data; D.commitments = co.data; D.targets = ta.data;
  D.sessions = se.data; D.deadlines = de.data; D.mentor = me.data; D.sources = so.data; D.quranRead = Object.fromEntries((qp.data || []).map(r => [r.page, r.read_on])); D.quranPages = Object.keys(D.quranRead).length;
  // offline writes not yet sent win over what the server returned
  BASE = clone(D.settings);
  for (const [, op] of await idb.all()) if (op.key === 'settings') D.settings = applyPatch(D.settings, op.patch || op.row.data); // unsent local changes on top of the server copy
  for (const [, op] of await idb.all()) if (op.op === 'upsert' && op.key !== 'settings') { const l = D[op.key], r = op.row; const i = op.key === 'sessions' ? l.findIndex(s => s.day === r.day && s.target_id === r.target_id && s.slot_min === r.slot_min) : l.findIndex(x => x.id === r.id); if (i >= 0) l[i] = { ...l[i], ...r }; else l.push(r); }
  snapshot(); emit();
}

// ---------- one-off import (first sign-in on an empty account) ----------
async function importOnce(log) {
  if (D.rota.length || D.targets.length || D.settings.imported) return false;
  log('Setting up your account (one-off import)…');
  const S = SEED, uid = D.user.id, ins = async (t, rows) => { const r = await sb.from(t).insert(rows.map(x => ({ ...x, user_id: uid }))).select(); if (r.error) throw r.error; return r.data; };
  const { week, ...gen } = S.settings, over = {};
  for (const d in week) if (week[d].wake || week[d].sleep) over[d] = { wake: week[d].wake, sleep: week[d].sleep };
  await ins('rota_days', Object.entries(week).map(([d, w]) => ({ weekday: +d, on_duty: w.on, start_time: w.start, end_time: w.end, label: w.label })));
  await ins('commitments', S.fixed.map(f => ({ title: f.title, weekdays: f.days, start_time: f.start, end_time: f.end })));
  await ins('budgets', S.budgets.map(([name, a]) => ({ name, monthly_amount: a })));
  await ins('quran_pages', Object.entries(S.quranPages).map(([p, d]) => ({ page: +p, read_on: d })));
  // content: anaesthesia deck, books, wird
  const deck = await (await fetch('legacy/cards/anaesthesia.json')).json();
  const books = await (await fetch('legacy/books/index.json')).json();
  const srcRows = [{ kind: 'deck', title: 'Anaesthesia essentials', area: 'clinical', meta: { file: 'legacy/cards/anaesthesia.json', key: 'anaes', note: deck.note } },
    { kind: 'deck', title: 'ICU', area: 'clinical', meta: { key: 'icu' } },
    { kind: 'wird', title: 'الورد اليومي', area: 'quran', meta: { file: 'legacy/wird.json' } },
    { kind: 'quran', title: 'Mushaf (604 pages)', area: 'quran', meta: { pages: 604 } },
    ...books.map(b => ({ kind: 'book', title: b.title, author: b.author, area: b.area, meta: { file: `legacy/books/${b.id}.json`, key: b.id, n: b.n, plan: 'legacy/books/plan.json' } }))];
  const src = await ins('content_sources', srcRows), byKey = k => src.find(s => s.meta?.key === k)?.id;
  await ins('content_items', deck.cards.map((c, i) => ({ source_id: byKey('anaes'), seq: i + 1, front: c.q, back: c.a, note: [c.t, c.s].filter(Boolean).join(' · ') })));
  await ins('targets', S.targets.map(t => ({ title: t.title, area: t.dom, weekly_minutes: t.quota, session_minutes: t.session, preferred: t.pref, priority: t.pri, daily: !!t.daily, legacy_key: t.id, source_id: t.deck ? byKey(t.deck) || null : null, slot_type: t.dom === 'quran' ? 'quran' : t.deck ? 'cards' : t.dom === 'reading' ? 'reading' : t.dom === 'health' ? 'exercise' : null })));
  const r = await sb.from('settings').upsert({ user_id: uid, data: { ...gen, dayOverrides: over, imported: '2026-12-13', booksImported: false } }); if (r.error) throw r.error;
  await loadAll();
  importBooks(log); // passages in the background
  return true;
}
async function importBooks(log) {
  if (D.settings.booksImported) return;
  for (const s of D.sources.filter(s => s.kind === 'book')) {
    const { count } = await sb.from('content_items').select('id', { count: 'exact', head: true }).eq('source_id', s.id);
    if (count >= (s.meta.n || 1)) continue;
    const b = await (await fetch(s.meta.file)).json(); const rows = b.p.map((t, i) => ({ user_id: D.user.id, source_id: s.id, seq: i + 1, body: t }));
    for (let i = count || 0; i < rows.length; i += 200) { const r = await sb.from('content_items').upsert(rows.slice(i, i + 200), { onConflict: 'source_id,seq' }); if (r.error) { console.warn(r.error); return; } }
    log(`Library: ${s.title} imported`);
  }
  await saveSettings({ booksImported: true });
}

// ---------- realtime ----------
let chan, rt;
function realtime() {
  chan = sb.channel('lp').on('postgres_changes', { event: '*', schema: 'public' }, () => { clearTimeout(rt); rt = setTimeout(() => loadAll().catch(() => {}), 600); }).subscribe();
}

// ---------- start ----------
// Save button: upload everything waiting, then pull the latest from the cloud. -> {left, online}
export async function saveNow() { if (DEMO) return { left: 0, online: true, demo: true }; if (!navigator.onLine || !D.user) return { left: D.pending, online: false };
  for (let i = 0; i < 3; i++) { await flush(); D.pending = (await idb.all().catch(() => [])).length; if (!D.pending) break; await new Promise(r => setTimeout(r, 800)); }
  try { await loadAll(); } catch (e) {} emit(); return { left: D.pending, online: true }; }
export async function start(log = () => {}) {
  const snap = await idb.get('snap').catch(() => null);
  if (snap) Object.assign(D, snap, { online: navigator.onLine });
  D.pending = (await idb.all().catch(() => [])).length;
  addEventListener('online', () => { D.online = true; emit(); flush(); loadAll().catch(() => {}); });
  addEventListener('offline', () => { D.online = false; emit(); });
  if (DEMO) { demoData(); emit(); return 'demo'; }
  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_IN' && !D.user) location.reload(); if (ev === 'SIGNED_OUT') { idb.clear(); location.reload(); } });
  if (!session) { D.user = null; return snap?.user ? 'offline' : 'signin'; }
  D.user = { id: session.user.id, email: session.user.email };
  emit();
  if (!navigator.onLine) return 'ready';
  try { await loadAll(); await importOnce(log); if (D.settings.imported && !D.settings.booksImported) importBooks(log); realtime(); flush(); }
  catch (e) { console.warn(e); log('Could not reach the server; showing your last saved copy.'); }
  return 'ready';
}
export async function signIn(email) {
  try { localStorage.setItem('lpEmail', email); } catch (e) {}
  return sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
}
export const signOut = () => sb.auth.signOut();
export async function signInPassword(email, password) { try { localStorage.setItem('lpEmail', email); } catch (e) {} const r = await sb.auth.signInWithPassword({ email, password }); if (!r.error) location.reload(); return r; }
export const setPassword = password => sb.auth.updateUser({ password });
export async function verifyCode(email, token) { // a 6-digit code, or the sign-in link copied from the email
  let r; token = token.trim();
  if (/^https?:/i.test(token)) { const u = new URL(token), h = new URLSearchParams(u.hash.slice(1)), th = u.searchParams.get('token') || u.searchParams.get('token_hash');
    if (h.get('access_token')) r = await sb.auth.setSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token') });
    else if (th) r = await sb.auth.verifyOtp({ token_hash: th, type: u.searchParams.get('type') || 'magiclink' });
    else return { error: { message: 'That link has no sign-in token' } }; }
  else r = await sb.auth.verifyOtp({ email, token, type: 'email' });
  if (!r.error) location.reload(); return r; }

// ---------- demo data (?demo) for testing without an account ----------
function demoData() {
  const S = SEED; D.user = { id: 'demo', email: 'demo' };
  const { week, ...gen } = S.settings, over = {}; for (const d in week) if (week[d].wake || week[d].sleep) over[d] = { wake: week[d].wake, sleep: week[d].sleep };
  D.settings = { ...gen, dayOverrides: over };
  D.rota = Object.entries(week).map(([d, w]) => ({ id: uuid(), weekday: +d, on_duty: w.on, start_time: w.start, end_time: w.end, label: w.label }));
  D.commitments = S.fixed.map(f => ({ id: uuid(), title: f.title, weekdays: f.days, start_time: f.start, end_time: f.end, active: true }));
  D.targets = S.targets.map(t => ({ id: uuid(), title: t.title, area: t.dom, weekly_minutes: t.quota, session_minutes: t.session, preferred: t.pref, priority: t.pri, daily: !!t.daily, active: true }));
  D.deadlines = [{ id: uuid(), title: 'Portfolio Pathway: submit evidence', due: ymd(addDays(new Date(), 40)), done: false }];
  D.mentor = [{ day: ymd(new Date()), text: 'Demo mentor line: one page, one card, one passage. Small units, every day.' }];
  D.sessions = []; D.quranRead = { 1: ymd(new Date()) }; D.quranPages = 1;
}
