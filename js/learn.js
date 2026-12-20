// Education: Anaesthesia + ICU MCQ cards organised by curriculum chapter, with progress, browse, random and
// on-demand card generation (via the 'assistant' edge function). Three reading levels per card.
// Spaced repetition (SM-2 style) per card in `progress`.
import { D, DEMO, sb, put, SUPABASE_URL, saveSettings } from './store.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const para = s => esc(s).split(/\n\n+/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');

// Chapters follow the RCoA 2021 curriculum clinical areas (anaesthesia) and FICM areas (ICU).
export const CHAPTERS = {
  anaes: [
    ['airway', 'Airway management', /airway|intubat|das\b|laryng|cico|extubat/i],
    ['pharm', 'General anaesthesia & pharmacology', /pharmac|neuromuscular|induction|volatile|tiva|opioid|reversal|sugammadex|general anaes/i],
    ['regional', 'Regional & local anaesthesia', /local anaes|regional|neuraxial|spinal|epidural|block|last\b/i],
    ['periop', 'Perioperative medicine', /periop|pre-?op|assessment|anticoag|diabet|cardiac risk|frailty|perioperative/i],
    ['emerg', 'Emergencies, resus & transfer', /emergenc|anaphyl|malignant hyper|crisis|resus|transfer|haemorrhage/i],
    ['obs', 'Obstetric anaesthesia', /obstet|labour|caesar|pregnan/i],
    ['paeds', 'Paediatric anaesthesia', /paed|child|neonat/i],
    ['pain', 'Pain medicine', /pain|analges/i],
    ['sedation', 'Procedural sedation', /sedation/i],
    ['special', 'Specialty surgery (ortho, neuro, cardiac, ENT…)', /ortho|neuro|cardiac surg|thoracic|ent\b|maxfax|vascular|bariatric|day surg/i],
    ['safety', 'Safety, QI & professional practice', /safety|quality|consent|capacity|human factors|professional/i],
  ],
  icu: [
    ['assess', 'Whole-patient assessment (Akram course)', /akram|whole-patient|daily review/i],
    ['resp', 'Respiratory failure & ventilation', /ventilat|ards|oxygen|resp/i],
    ['sepsis', 'Sepsis & shock', /sepsis|septic|shock/i],
    ['cvs', 'Cardiovascular & haemodynamics', /cardio|haemodyn|vasopress|inotrop|arrhythm/i],
    ['renal', 'Renal, fluids & metabolic', /renal|kidney|aki|fluid|electrolyte|acid|metabolic/i],
    ['neuro', 'Neuro critical care', /neuro|brain|tbi|seizure|icp/i],
    ['gi', 'GI, liver & nutrition', /liver|gi\b|nutrition|pancrea|bleed/i],
    ['haem', 'Haematology, transfusion & infection', /transfus|coag|haemat|infection|antibiot/i],
    ['proc', 'Procedures & organ support', /procedure|line|tracheostomy|rrt|ecmo|organ support/i],
    ['ethics', 'Ethics, end of life & follow-up', /ethic|end of life|palliat|withdraw|donation|rehab/i],
  ],
};
const DECKN = { anaes: 'Anaesthesia', icu: 'ICU', mc: 'Master Curriculum' };
CHAPTERS.mc = [];
// The 20-chapter curriculum plan (core targets); PRO = chapters 06–12 together.
const MC_PLAN = [['PHY', 'Physiology', 300], ['PHA', 'Pharmacology', 250], ['EQP', 'Physics and equipment', 220], ['ANA', 'Applied anatomy', 80], ['STA', 'Statistics', 50],
  ['PRO', 'Professional practice (D01–D07)', 240], ['PER', 'Perioperative medicine', 240], ['GAN', 'General anaesthesia', 250], ['SPC', 'Specialty anaesthesia', 400], ['REG', 'Regional anaesthesia', 180],
  ['RES', 'Resuscitation and transfer', 140], ['SED', 'Procedural sedation', 70], ['PAI', 'Pain medicine', 100], ['ICU', 'Intensive care medicine', 480], ['QUR', 'Qur\'an · Al-Baqarah', 288]];
let MCX = null; // content/mc/index.json: batches, media, names
const mcIndex = async () => MCX ||= await fetch('content/mc/index.json').then(r => r.json()).catch(() => ({ batches: [], media: {}, names: {} }));
async function importMC() { // load any batch not yet in the account; import_cards never deletes and keeps progress
  const X = await mcIndex(); const { data: done } = await sb.from('card_batches').select('batch'); const have = new Set((done || []).map(r => r.batch));
  for (const b of X.batches) { const tag = `${b.batch}@${b.rev || 1}`; if (have.has(tag)) continue;
    const J = await fetch('content/mc/' + b.file).then(r => r.json()); J.batch = tag;
    const r = await sb.rpc('import_cards', { batch: J }); if (r.error) { console.warn('import', tag, r.error); break; } }
  const { data: ds } = await sb.from('content_sources').select('id,kind,title,author,area,meta').eq('kind', 'deck'); // a new deck made by the import
  for (const x of ds || []) if (!D.sources.find(y => y.id === x.id)) D.sources.push(x);
}
const plain = s => String(s ?? '').replace(/\[\[img:[^\]]+\]\]/g, '🖼').trim();
function rich(s) { return String(s ?? '').split(/(\[\[img:[^\]]+\]\])/).map(p => { const m = p.match(/^\[\[img:([^\]]+)\]\]$/); if (!m) return p.trim() ? para(p.trim()) : '';
  const ext = (MCX?.media || {})[m[1]]; return ext ? `<img class="mc-img" src="content/mc/media/${esc(m[1])}${esc(ext)}" alt="Figure ${esc(m[1])}" loading="lazy">` : `<p class="small mute">🖼 Book figure (${esc(m[1])}): kept private, coming to the app later.</p>`; }).join(''); }
function chapterOf(it) {
  if (it.deck === 'mc') return it.meta?.subject || 'GEN';
  const list = CHAPTERS[it.deck] || [];
  const k = list.find(c => c[0] === it.topic || c[1] === it.topic);
  if (k) return k[0];
  const m = list.find(c => c[2].test(it.topic || '') || c[2].test(it.front || ''));
  return m ? m[0] : list[0]?.[0];
}

let ITEMS = null, PROG = {}, NOTE = '', seeded = false;
const S = { ans: {}, deck: 'all', screen: 'curr', sec: 'clin', stf: 'all', q: '', openG: new Set(), chap: null, list: [], idx: 0, picked: null, level: 0, open: null, busy: '' };

async function seed() {
  const J = await (await fetch('content/mcq-anaes-icu.json')).json(); NOTE = J.note;
  if (DEMO) { ITEMS = J.decks.flatMap(d => d.cards.map((c, i) => ({ id: c.k, deck: d.key, seq: i + 1, topic: c.topic, front: c.q, options: c.o, correct: c.c, back: c.l1, explanation: c.l2, body: c.l3 }))); return; }
  if (seeded) return; seeded = true;
  try { await importMC(); } catch (e) { console.warn('curriculum import', e); }
  const uid = D.user.id;
  for (const d of J.decks) {
    const src = await deckSource(d.key, d.title, d.area);
    const { data: have } = await sb.from('content_items').select('ext_key').eq('source_id', src.id).not('ext_key', 'is', null);
    const got = new Set((have || []).map(x => x.ext_key));
    let seq = await maxSeq(src.id);
    const rows = d.cards.filter(c => !got.has(c.k)).map(c => ({ user_id: uid, source_id: src.id, seq: ++seq, ext_key: c.k, topic: c.topic, front: c.q, options: c.o, correct: c.c, back: c.l1, explanation: c.l2, body: c.l3, note: J.note }));
    if (rows.length) { const r = await sb.from('content_items').insert(rows); if (r.error) console.warn(r.error); }
  }
}
async function deckSource(key, title, area) {
  let src = D.sources.find(s => s.kind === 'deck' && s.meta?.key === key);
  if (!src) { const r = await sb.from('content_sources').insert({ user_id: D.user.id, kind: 'deck', title: title || DECKN[key], area: area || 'career', meta: { key } }).select(); if (r.error) throw r.error; src = r.data[0]; D.sources.push(src); }
  return src;
}
async function maxSeq(sid) { const { data } = await sb.from('content_items').select('seq').eq('source_id', sid).order('seq', { ascending: false }).limit(1); return data?.[0]?.seq || 0; }
// Cards are kept on the phone (IndexedDB) so they show at once; the cloud copy is checked in the background
// and re-downloaded only when something changed (new batch, edited card).
const idbCards = (op, val) => new Promise(res => { try { const r = indexedDB.open('lp-cards', 1); r.onupgradeneeded = () => r.result.createObjectStore('k');
  r.onsuccess = () => { try { const tx = r.result.transaction('k', op === 'get' ? 'readonly' : 'readwrite'), q = op === 'get' ? tx.objectStore('k').get('items') : tx.objectStore('k').put(val, 'items'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch (e) { res(null); } }; r.onerror = () => res(null); } catch (e) { res(null); } });
const deckKeys = () => Object.fromEntries(D.sources.filter(s => s.kind === 'deck').map(s => [s.id, s.meta?.key]));
// Light first: only what's needed to show and answer a card (~3 MB of the 13 MB). The long "full page" notes follow in the background.
const LIGHT = 'id,source_id,seq,ext_key,topic,front,options,correct,back,explanation,m_subject:meta->>subject,m_level:meta->>level,m_check:meta->>claude_check,m_h1:meta->>h1,m_h2:meta->>h2,m_h3:meta->>h3,m_qt:meta->>qtype,m_sys:meta->>system,m_ch:meta->>chapter,m_sub:meta->>subchapter,m_obj:meta->>objective';
async function fetchRows(keys) { const data = [];
  for (let f = 0; ; f += 400) { // small pages so a slow phone connection never stalls on one huge reply
    const r = await sb.from('content_items').select(LIGHT).in('source_id', Object.keys(keys)).not('options', 'is', null).order('source_id').order('seq').range(f, f + 399);
    if (r.error) throw r.error; data.push(...r.data.map(x => { const { m_subject, m_level, m_check, m_h1, m_h2, m_h3, m_qt, m_sys, m_ch, m_sub, m_obj, ...y } = x; y.meta = { subject: m_subject, level: m_level, claude_check: m_check, h1: m_h1, h2: m_h2, h3: m_h3, qtype: m_qt, system: m_sys, chapter: m_ch, subchapter: m_sub, objective: m_obj }; return y; })); if (r.data.length < 400) break; }
  return data; }
async function fetchBodies(keys, rows) { const by = new Map(rows.map(x => [String(x.id), x]));
  for (let f = 0; ; f += 150) { const r = await sb.from('content_items').select('id,body').in('source_id', Object.keys(keys)).not('options', 'is', null).not('body', 'is', null).order('id').range(f, f + 149);
    if (r.error) return false; r.data.forEach(x => { const row = by.get(String(x.id)); if (row) row.body = x.body; const it = CMAP.get(String(x.id)); if (it) it.body = x.body; }); if (r.data.length < 150) break; }
  return true; }
const withBodies = (uid, fp, keys, rows) => fetchBodies(keys, rows).then(ok => ok && idbCards('put', { uid, fp, rows, bodies: true, lv: 2 })).catch(() => {});
async function fingerprint(keys) { const r = await sb.from('content_items').select('updated_at', { count: 'exact' }).in('source_id', Object.keys(keys)).order('updated_at', { ascending: false }).limit(1);
  return r.error ? null : `${r.count}|${r.data?.[0]?.updated_at || ''}|${Object.keys(keys).sort().join(',')}`; }
async function loadProg() {
  const pr = [];
  for (let f = 0; ; f += 1000) { const r = await sb.from('progress').select('item_id,status,seen_count,last_seen,next_due,ease,interval_days,last_grade').order('item_id').range(f, f + 999); if (r.error) break; pr.push(...r.data); if (r.data.length < 1000) break; }
  PROG = Object.fromEntries(pr.map(p => [p.item_id, p]));
  const L = []; for (let f = 0; ; f += 1000) { const r = await sb.from('answer_log').select('item_id,picked,correct,ok,src,hints,at').order('at').range(f, f + 999); if (r.error) break; L.push(...r.data); if (r.data.length < 1000) break; }
  LOG = L.concat(LOG.filter(x => !L.length || x.at > L[L.length - 1].at)); }
let CMAP = new Map();
async function build(rows, keys) {
  if (rows) ITEMS = rows.map(x => ({ ...x, deck: keys[x.source_id] })).filter(x => DECKN[x.deck]);
  ITEMS.forEach(it => { it.chap = chapterOf(it); mix(it); }); CMAP = new Map(ITEMS.map(x => [String(x.id), x]));
  if (ITEMS.some(x => x.deck === 'mc')) { const X = await mcIndex(), N = X.names || {};
    CHAPTERS.mc = MC_PLAN.map(([k, nm, exp], i) => [k, `${String(i + 1).padStart(2, '0')} · ${nm}`, /$^/, exp]);
    for (const k of new Set(ITEMS.filter(x => x.deck === 'mc').map(x => x.chap))) if (!CHAPTERS.mc.find(c => c[0] === k)) CHAPTERS.mc.push([k, (N.subjects || {})[k] || k, /$^/, 0]); } }
async function load() {
  if (DEMO) { await seed(); await build(null); return; }
  const uid = D.user.id, cached = await idbCards('get');
  if (cached && cached.uid === uid && cached.rows?.length && cached.lv === 2) { // instant start from the phone's copy
    await build(cached.rows, deckKeys()); await loadProg();
    (async () => { try { await seed(); const keys = deckKeys(), fp = await fingerprint(keys);
      if (fp && fp !== cached.fp) { const rows = await fetchRows(keys); await idbCards('put', { uid, fp, rows, lv: 2 }); await build(rows, keys); await loadProg(); dispatchEvent(new Event('lp-cards')); withBodies(uid, fp, keys, rows); }
      else { await loadProg(); dispatchEvent(new Event('lp-cards')); if (!cached.bodies) withBodies(uid, cached.fp, keys, cached.rows); } } catch (e) { console.warn('card refresh', e); } })();
    return; }
  await seed(); const keys = deckKeys(), rows = await fetchRows(keys), fp = await fingerprint(keys);
  await idbCards('put', { uid, fp, rows, lv: 2 }); await build(rows, keys); await loadProg();
  withBodies(uid, fp, keys, rows); // full pages arrive later; cards work without them
}
function mix(it) { // stable shuffle per card so the right answer isn't always in the same place
  if (it._mixed || !Array.isArray(it.options)) return; it._mixed = true;
  let h = 0; for (const ch of String(it.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const idx = it.options.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  const opts = idx.map(i => it.options[i]); it.correct = idx.indexOf(it.correct); it.options = opts;
}
// ---- Answer log: every attempt, kept for the copyable report (answer_log table, private to you)
let LOG = [];
function logAnswer(item, ok, picked, src) { const row = { id: crypto.randomUUID ? crypto.randomUUID() : 'x' + Date.now() + Math.random(), item_id: String(item.id), picked: picked ?? null, correct: item.correct, ok, hints: window.HINTS?.[item.id] || 0, src: src || 'education', at: new Date().toISOString() };
  LOG.push(row); if (!DEMO) put('answer_log', row, 'id'); }
const optTxt = (it, i) => i == null || !it.options ? '?' : plain(String(it.options[i] ?? '?'));
// scope: 'all' | 'deck:chap'
export function answerReport(scope = 'all') {
  const byId = Object.fromEntries((ITEMS || []).map(x => [String(x.id), x])), per = {};
  for (const r of LOG) { const it = byId[r.item_id]; if (!it) continue; if (scope !== 'all' && `${it.deck}:${it.chap}` !== scope) continue; (per[r.item_id] ||= { it, rows: [] }).rows.push(r); }
  const chName = (dk, k) => ((CHAPTERS[dk] || []).find(c => c[0] === k) || [k, k])[1];
  const cards = Object.values(per).map(c => { const n = c.rows.length, w = c.rows.filter(r => !r.ok).length; return { ...c, n, w, first: c.rows[0].ok, last: c.rows[n - 1].ok }; });
  const tot = cards.reduce((a, c) => a + c.n, 0), wr = cards.reduce((a, c) => a + c.w, 0), pct = x => tot ? Math.round(100 * x) : 0;
  const groups = {}; cards.forEach(c => { const g = `${DECKN[c.it.deck]} › ${chName(c.it.deck, c.it.chap)}`; (groups[g] ||= []).push(c); });
  const d = s => s ? new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
  let t = `LIFEPLANNER ANSWER REPORT · ${scope === 'all' ? 'all chapters' : 'one chapter'} · made ${new Date().toLocaleString('en-GB')}\n`;
  t += `Attempts: ${tot} · wrong: ${wr} (${tot ? Math.round(100 * wr / tot) : 0}%) · different cards: ${cards.length} · cards ever answered wrong: ${cards.filter(c => c.w).length} · wrong first time: ${cards.filter(c => !c.first).length} · still wrong last time: ${cards.filter(c => !c.last).length}\n`;
  t += `Note: answers from before ${d(LOG.find(r => r.src !== 'before-log')?.at) || 'today'} were only partly recorded (latest result per card).\n\n== BY CHAPTER (weakest first) ==\n`;
  const gs = Object.entries(groups).map(([g, cs]) => { const n = cs.reduce((a, c) => a + c.n, 0), w = cs.reduce((a, c) => a + c.w, 0); return { g, cs, n, w, acc: n ? Math.round(100 * (n - w) / n) : 0 }; }).sort((a, b) => a.acc - b.acc || b.w - a.w);
  gs.forEach(x => { t += `- ${x.g}: ${x.acc}% right · ${x.n} attempts · ${x.w} wrong · ${x.cs.filter(c => c.w).length} of ${x.cs.length} cards missed at least once\n`; });
  const topics = {}; cards.forEach(c => { const k = c.it.topic || '(no topic)'; const o = (topics[k] ||= { n: 0, w: 0 }); o.n += c.n; o.w += c.w; });
  const weakT = Object.entries(topics).filter(([, o]) => o.w).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n || b[1].w - a[1].w).slice(0, 25);
  if (weakT.length) { t += `\n== WEAKEST TOPICS (by % wrong) ==\n`; weakT.forEach(([k, o]) => { t += `- ${k}: ${o.w}/${o.n} wrong\n`; }); }
  t += `\n== EVERY CARD ANSWERED WRONG AT LEAST ONCE ==\n`;
  gs.forEach(x => { const bad = x.cs.filter(c => c.w).sort((a, b) => b.w - a.w); if (!bad.length) return; t += `\n### ${x.g}\n`;
    bad.forEach(c => { const it = c.it; t += `\n[${it.ext_key || it.id}]${it.topic ? ' topic ' + it.topic : ''}${it.meta?.level ? ' · level ' + it.meta.level : ''}\nQ: ${plain(it.front)}\nCorrect: ${optTxt(it, it.correct)}\n`;
      t += `Attempts ${c.n} · wrong ${c.w} · first time ${c.first ? 'right' : 'WRONG'} · last time ${c.last ? 'right' : 'WRONG'}\n`;
      t += `History: ${c.rows.map(r => `${d(r.at)} ${r.ok ? '✓' : '✗' + (r.picked != null ? ' (chose: ' + optTxt(it, r.picked) + ')' : '')}${r.hints ? ' [' + r.hints + ' hint' + (r.hints > 1 ? 's' : '') + ']' : ''}`).join(' → ')}\n`;
      if (it.back) t += `Key point: ${plain(it.back)}\n`; }); });
  const ok1 = cards.filter(c => !c.w); if (ok1.length) t += `\n== RIGHT EVERY TIME: ${ok1.length} cards ==\n${ok1.map(c => `${c.it.ext_key || c.it.id}`).join(', ')}\n`;
  t += `\nPlease use this to build a focused teaching session on my weakest chapters and topics, explaining why my wrong choices were wrong.\n`;
  return { text: t, tot, wr, cards: cards.length, missed: cards.filter(c => c.w).length };
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) {} const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); return ok; }
export function answersOn(k) { let n = 0, w = 0; LOG.forEach(r => { if (r.src === 'before-log') return; const d = new Date(r.at), kk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; if (kk === k) { n++; if (!r.ok) w++; } }); return { n, w }; }
export function reportStats(dk, k) { const ids = new Set((ITEMS || []).filter(x => x.deck === dk && x.chap === k).map(x => String(x.id))); let n = 0, w = 0; LOG.forEach(r => { if (ids.has(r.item_id)) { n++; if (!r.ok) w++; } }); return { n, w }; }
function grade(item, ok, picked, src) {
  logAnswer(item, ok, picked, src);
  const p = PROG[item.id] || { ease: 2.5, interval_days: 0, seen_count: 0 };
  let ease = p.ease || 2.5, iv = p.interval_days || 0;
  if (ok) iv = iv >= 1 ? Math.min(60, Math.round(iv * ease)) : 3; /* first correct answer: back in 3 days */ else { iv = 0.007; ease = Math.max(1.3, +(ease - 0.2).toFixed(2)); }
  const row = { item_id: item.id, status: ok ? 'learning' : 'again', seen_count: (p.seen_count || 0) + 1, last_seen: new Date().toISOString(), next_due: new Date(Date.now() + iv * 864e5).toISOString(), ease, interval_days: iv, last_grade: ok ? 'got' : 'missed' };
  PROG[item.id] = row; if (!DEMO) put('progress', row, 'user_id,item_id');
}
const st = it => { const p = PROG[it.id]; if (!p) return 'new'; if (p.last_grade === 'got') return new Date(p.next_due) <= new Date() ? 'due' : 'known'; return 'again'; };
const inDeck = it => S.deck === 'all' || it.deck === S.deck;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function donut(pct, size = 96) {
  const r = 40, c = 2 * Math.PI * r, d = (pct / 100) * c;
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${pct}% learnt"><circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--sf2)" stroke-width="12"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--teal)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${d} ${c}" transform="rotate(-90 50 50)"/><text x="50" y="56" text-anchor="middle" font-size="22" font-weight="700" fill="currentColor">${pct}%</text></svg>`;
}
function counts(its) { const c = { new: 0, again: 0, due: 0, known: 0 }; its.forEach(i => c[st(i)]++); c.total = its.length; c.pct = its.length ? Math.round(100 * c.known / its.length) : 0; return c; }

function home() {
  const its = ITEMS.filter(inDeck), c = counts(its);
  const decks = S.deck === 'all' ? ['anaes', 'icu', 'mc'] : [S.deck];
  const chapRows = decks.map(dk => `<h3 class="ed-h">${DECKN[dk]}</h3>` + CHAPTERS[dk].map(([k, n, , exp]) => {
    const ci = ITEMS.filter(x => x.deck === dk && x.chap === k), cc = counts(ci);
    const plan = exp ? `<span class="small"><b>${cc.total}/${exp}</b> cards in app${cc.total > exp ? ` (+${cc.total - exp} extra)` : ''} · <b>${cc.known}</b> learnt by you · ${Math.max(0, exp - cc.total)} still to be added</span>` : '';
    return `<div class="ed-ch"><div class="ed-cn"><b>${esc(n)}</b>${plan}<span class="small mute">${cc.total ? `${cc.known} learnt · ${cc.again + cc.due} to review · ${cc.new} new` : 'No cards yet'}</span>
      <div class="ed-bar"><i style="width:${cc.pct}%"></i><em style="width:${cc.total ? Math.round(100 * (cc.again + cc.due) / cc.total) : 0}%"></em></div>${(() => { const rs = reportStats(dk, k); return rs.n ? `<span class="small">Answered ${rs.n}× · <b class="${rs.w ? 'late' : ''}">${rs.w} wrong</b> · ${Math.round(100 * (rs.n - rs.w) / rs.n)}% right</span>` : ''; })()}</div>
      <div class="ed-ca">${cc.total ? `<button data-go="study|${dk}|${k}">Study</button>${reportStats(dk, k).n ? `<button class="ghost" data-rep="${dk}:${k}" title="Copy this chapter's answer report">📋 Report</button>` : ''}<button class="ghost" data-go="browse|${dk}|${k}">Browse</button>` : ''}</div></div>`;
  }).join('')).join('');
  return `<div class="ed">${planPanel()}
    <div class="card ed-top">${donut(c.pct)}<div><div class="ed-big">${c.known} of ${c.total} cards learnt</div>
      <div class="small mute">${c.due + c.again} to review · ${c.new} new</div>
      <div class="row" style="margin-top:10px"><button class="pri" data-go="study|${S.deck}|">Study due &amp; new</button><button data-go="random|${S.deck}|">Random 10</button><button class="ghost" data-go="browse|${S.deck}|">All cards</button><button class="ghost" data-rep="all">📋 Full answer report</button></div><div class="small mute" style="margin-top:6px">${(() => { const R = answerReport('all'); return `${R.tot} answers logged · ${R.wr} wrong · ${R.missed} cards to work on`; })()}</div></div></div>
    ${chapRows}
    <p class="small mute mc-note">Green = learnt, amber = to review. Cards come from your Clauder folder: 11 Education Sources › Medicine Cards (one txt per card). ${esc(NOTE)}</p></div>`;
}

// ---- Curriculum: every card numbered and grouped (subject › chapter › subchapter); clinical questions and basics reading kept apart
function curriculum() { const X = sections(), icon = { new: '○', again: '↻', due: '↻', known: '✓' };
  if (S.open) { const it = ITEMS.find(x => String(x.id) === String(S.open)); if (it) return `<div class="ed mc"><div class="ed-nav"><button class="ghost" data-close>← Back to the curriculum</button><span class="small mute">${cardNo(it.id)}</span></div>${isRead(it) ? readingHTML(it) : cardHTML(it, true) + `<div class="row mc-acts"><button class="pri" data-retry="${it.id}">Try this card again</button></div>`}</div>`; }
  const L = S.sec === 'read' ? X.read : X.clin, q = S.q.trim().toLowerCase();
  const stOf = x => S.sec === 'read' ? (isReadDone(x.id) ? 'known' : 'new') : st(x);
  const keep = x => (S.stf === 'all' || (S.stf === 'todo' ? stOf(x) !== 'known' : S.stf === 'rev' ? ['again', 'due'].includes(stOf(x)) : stOf(x) === 'known')) && (!q || (cardNo(x.id).toLowerCase() === q) || plain(x.front).toLowerCase().includes(q) || String(x.meta?.chapter || '').toLowerCase().includes(q) || String(x.meta?.subchapter || '').toLowerCase().includes(q));
  const groups = new Map(); for (const x of L) { const g = x.deck === 'mc' ? x.meta?.subject || 'GEN' : 'old-' + x.deck, c = x.meta?.chapter || chapName(x) || 'General'; if (!groups.has(g)) groups.set(g, new Map()); const G = groups.get(g); if (!G.has(c)) G.set(c, []); G.get(c).push(x); }
  const gName = g => g.startsWith('old-') ? (g === 'old-icu' ? 'ICU (first deck)' : 'Anaesthesia (first deck)') : `${g} · ${subjName(g)}`;
  const done = a => a.filter(x => stOf(x) === 'known').length;
  const body = [...groups].map(([g, G]) => { const all = [...G.values()].flat(), shown = all.filter(keep); if (!shown.length) return ''; const gk = 'g:' + g, gOpen = S.openG.has(gk) || !!q;
    return `<details class="cu-g" data-cg="${gk}"${gOpen ? ' open' : ''}><summary><b>${esc(gName(g))}</b> <span class="small mute">${cardNo(all[0].id)}–${cardNo(all[all.length - 1].id).slice(1)} · ${done(all)}/${all.length} ${S.sec === 'read' ? 'read' : 'learnt'}</span></summary>${gOpen ? [...G].map(([c, arr]) => { const sh = arr.filter(keep); if (!sh.length) return ''; const ck = gk + '|' + c, cOpen = S.openG.has(ck) || !!q;
      return `<details class="cu-c" data-cg="${esc(ck)}"${cOpen ? ' open' : ''}><summary>${esc(c)} <span class="small mute">${done(arr)}/${arr.length}</span></summary>${cOpen ? `<div class="ed-list">${sh.map(x => `<button data-open="${x.id}" class="ed-li ${stOf(x)}"><span class="cu-n">${cardNo(x.id)}</span><span class="ed-ic">${icon[stOf(x)]}</span><span><b>${esc(plain(x.front))}</b>${x.meta?.subchapter ? `<span class="small mute">${esc(x.meta.subchapter)}</span>` : ''}</span></button>`).join('')}</div>` : ''}</details>`; }).join('') : ''}</details>`; }).join('');
  return `<div class="ed cu"><div class="cu-top"><div class="row"><button class="${S.sec === 'clin' ? 'pri' : 'ghost'}" data-sec="clin">🩺 Clinical questions · ${X.clin.length}</button><button class="${S.sec === 'read' ? 'pri' : 'ghost'}" data-sec="read">📘 Basics reading · ${X.read.length}</button><button class="ghost" data-shome>📊 Progress and plan</button></div>
    <div class="row"><input class="cu-q" data-cuq placeholder="Find: number (Q12, R40), words or chapter" value="${esc(S.q)}">${[['all', 'All'], ['todo', S.sec === 'read' ? 'Not read' : 'Not learnt'], ...(S.sec === 'read' ? [] : [['rev', 'To review']]), ['known', S.sec === 'read' ? 'Read' : 'Learnt']].map(([k, l]) => `<button class="chip${S.stf === k ? ' on' : ''}" data-stf="${k}">${l}</button>`).join('')}<button class="ghost" data-cuall="1">Open all</button><button class="ghost" data-cuall="0">Close all</button></div>
    <p class="small mute">${S.sec === 'read' ? 'Physiology, pharmacology, physics, anatomy and statistics, to read. Numbered R1, R2… in curriculum order.' : 'Clinical anaesthesia and ICU questions. Numbered Q1, Q2… in curriculum order.'} Tap a card to open it.</p></div>${body || '<p class="mute">Nothing matches.</p>'}</div>`; }
function pick(mode, deck, chap) {
  const pool = ITEMS.filter(x => (deck === 'all' || x.deck === deck) && (!chap || x.chap === chap));
  if (mode === 'random') return shuffle(pool).slice(0, 10);
  const due = pool.filter(x => ['again', 'due'].includes(st(x))).sort((a, b) => new Date(PROG[a.id].next_due) - new Date(PROG[b.id].next_due));
  return [...due, ...pool.filter(x => st(x) === 'new')];
}

function chapName(it) { return (CHAPTERS[it.deck].find(c => c[0] === it.chap) || [, ''])[1]; }

function cardHTML(it, review) {
  const ans = review || S.picked !== null, ok = S.picked === it.correct, lvl = review ? 3 : S.level;
  return `<div class="card mc-card">
    <div class="mc-tag">${DECKN[it.deck]} · ${esc(chapName(it))}${it.meta?.claude_check === 'auto' ? ' · <span class="mc-auto">not yet hand-checked by Claude</span>' : ''}</div><div class="mc-q">${rich(it.front)}</div>
    <div class="mc-opts">${it.options.map((o, i) => `<button data-mo="${i}" class="${ans ? (i === it.correct ? 'right' : (!review && i === S.picked) ? 'wrong' : 'dim') : ''}" ${ans ? 'disabled' : ''}><span>${'ABCDE'[i]}</span>${esc(o)}</button>`).join('')}</div>${hintBox(it, !!ans)}
    ${ans ? `${review ? '' : `<div class="mc-fb ${ok ? 'ok' : 'no'}">${ok ? '✓ Correct' : '✗ Not quite: the answer is ' + 'ABCDE'[it.correct]}</div>`}
      <div class="mc-lv"><div class="mc-l"><span class="mc-ln">1 · Short answer</span>${rich(it.back)}</div>
      ${lvl >= 2 ? `<div class="mc-l"><span class="mc-ln">2 · Explained</span>${rich(it.explanation)}</div>` : ''}
      ${lvl >= 3 ? `<div class="mc-l mc-page"><span class="mc-ln">3 · Full page</span>${it.body ? rich(it.body) : '<p class="small mute">The full page is still downloading in the background; try again in a minute.</p>'}</div>` : ''}</div>` : ''}
  </div>`;
}

function study() {
  const it = S.list[S.idx];
  const n = S.list.length, pv = S.idx <= 0 ? 'disabled' : '', nx = S.idx >= n ? 'disabled' : '';
  const top = `<div class="ed-nav"><button class="ghost" data-home>← Education</button>${n ? `<span class="ed-pn"><button class="ghost" data-mprev ${pv} aria-label="Previous card">‹ Prev</button><span class="small mute">Card ${Math.min(S.idx + 1, n)} of ${n}</span><button class="ghost" data-mnext ${nx} aria-label="Next card">Next ›</button></span>` : ''}</div>`;
  if (!it) return `<div class="ed">${top}<div class="card mc-card"><h2>Set finished ✓</h2><p class="mute">Missed cards come back in about 10 minutes; the rest return on their spaced dates. You can re-read any card under Browse.</p><button class="pri" data-home>Back to Education</button></div></div>`;
  const ans = S.picked !== null;
  return `<div class="ed mc">${top}<div class="mc-wrap"><button class="mc-side" data-mprev ${pv} aria-label="Previous card">‹</button><div class="mc-mid">${cardHTML(it, false)}
    ${ans ? `<div class="row mc-acts">${S.level < 2 ? '<button data-ml="2">Read more</button>' : ''}${S.level === 2 ? '<button data-ml="3">Read the full page</button>' : ''}<button class="pri" data-mnext>Next card →</button></div>` : ''}</div><button class="mc-side" data-mnext ${nx} aria-label="Next card">›</button></div></div>`;
}

function browse() {
  const pool = ITEMS.filter(x => (S.bdeck === 'all' || x.deck === S.bdeck) && (!S.chap || x.chap === S.chap));
  const icon = { new: '○', again: '↻', due: '↻', known: '✓' };
  if (S.open) {
    const it = ITEMS.find(x => x.id === S.open);
    return `<div class="ed mc"><div class="ed-nav"><button class="ghost" data-close>← Back to list</button></div>${cardHTML(it, true)}
      <div class="row mc-acts"><button class="pri" data-retry="${it.id}">Try this card again</button></div></div>`;
  }
  const title = S.chap ? (CHAPTERS[S.bdeck]?.find(c => c[0] === S.chap) || [, ''])[1] : (S.bdeck === 'all' ? 'All cards' : DECKN[S.bdeck] + ' — all cards');
  return `<div class="ed"><div class="ed-nav"><button class="ghost" data-home>← Education</button></div><h2>${esc(title)}</h2>
    <div class="ed-list">${pool.map(x => `<button data-open="${x.id}" class="ed-li ${st(x)}"><span class="ed-ic">${icon[st(x)]}</span><span><b>${esc(plain(x.front))}</b><span class="small mute">${DECKN[x.deck]} · ${esc(chapName(x))}</span></span></button>`).join('') || '<p class="mute">No cards here yet.</p>'}</div>
    <p class="small mute">✓ learnt · ↻ to review · ○ not tried yet. Tap any card to read all three levels.</p></div>`;
}

async function generate(deck, chap) {
  const name = CHAPTERS[deck].find(c => c[0] === chap)[1];
  const existing = ITEMS.filter(x => x.deck === deck && x.chap === chap).map(x => x.front).slice(-40);
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(SUPABASE_URL + '/functions/v1/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
    body: JSON.stringify({ mode: 'cards', deck: DECKN[deck], chapter: name, n: 5, existing }) });
  const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
  const cards = d.cards || [];
  if (!cards.length) throw new Error('no cards returned');
  const src = await deckSource(deck); let seq = await maxSeq(src.id); const stamp = Date.now().toString(36);
  const rows = cards.map((c, i) => ({ user_id: D.user.id, source_id: src.id, seq: ++seq, ext_key: `gen-${chap}-${stamp}-${i}`, topic: chap, front: c.q, options: c.o, correct: c.c, back: c.l1, explanation: c.l2, body: c.l3, note: 'Written by Claude on request. Check against current local and national guidance.' }));
  const ins = await sb.from('content_items').insert(rows).select('id,source_id,seq,topic,front,options,correct,back,explanation,body');
  if (ins.error) throw ins.error;
  ins.data.forEach(x => { const it = { ...x, deck, chap }; mix(it); ITEMS.push(it); });
  return ins.data.length;
}

export function setDeck(d) { if (S.deck !== d) { S.deck = d; S.screen = d === 'all' ? 'curr' : 'home'; S.open = null; } }
export async function renderCards(el) {
  if (!ITEMS) { el.innerHTML = '<p class="mute" style="padding:16px">Loading cards…</p>'; try { await load(); } catch (e) { el.innerHTML = `<p style="padding:16px">Cards could not load: ${esc(e.message)}</p>`; return; } }
  el.innerHTML = S.screen === 'study' ? study() : S.screen === 'browse' ? browse() : S.screen === 'curr' ? curriculum() : home();
}
export function bindCards(el, rerender) {
  el.addEventListener('toggle', e => { const d = e.target; if (!d.dataset?.cg) return; const was = S.openG.has(d.dataset.cg); if (d.open) S.openG.add(d.dataset.cg); else S.openG.delete(d.dataset.cg); if (d.open !== was && d.open) rerender(); }, true);
  let qT = 0; el.addEventListener('input', e => { if (!e.target.matches('[data-cuq]')) return; S.q = e.target.value; clearTimeout(qT); qT = setTimeout(() => { const pos = e.target.selectionStart; rerender(); const i = el.querySelector('[data-cuq]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }, 350); });
  el.addEventListener('change', e => { const x = e.target.closest('[data-plexam]'); if (!x || !x.value) return; setPlan(x.dataset.plexam, 'turbo', x.value); rerender(); });
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const it = S.list[S.idx];
    if (b.dataset.deck) { S.deck = b.dataset.deck; return rerender(); }
    if (b.dataset.sec) { S.sec = b.dataset.sec; S.stf = 'all'; return rerender(); }
    if (b.dataset.stf) { S.stf = b.dataset.stf; return rerender(); }
    if (b.dataset.shome !== undefined) { S.screen = 'home'; return rerender(); }
    if (b.dataset.cuall) { const X = sections(), L = S.sec === 'read' ? X.read : X.clin; if (b.dataset.cuall === '1') L.forEach(x => { const g = 'g:' + (x.deck === 'mc' ? x.meta?.subject || 'GEN' : 'old-' + x.deck); S.openG.add(g); S.openG.add(g + '|' + (x.meta?.chapter || chapName(x) || 'General')); }); else S.openG.clear(); return rerender(); }
    if (b.dataset.rdone) { readDone(b.dataset.rdone, !isReadDone(b.dataset.rdone)); return rerender(); }
    if (b.dataset.plmode) { const [d, m] = b.dataset.plmode.split('|'); setPlan(d, m, m === 'turbo' ? ((D.settings.studyPlan || {})[d] || {}).end : null); return rerender(); }
    if (b.dataset.home !== undefined) { S.screen = 'curr'; S.open = null; return rerender(); }
    if (b.dataset.go) { const [mode, deck, chap] = b.dataset.go.split('|');
      if (mode === 'browse') { S.screen = 'browse'; S.bdeck = deck; S.chap = chap || null; S.open = null; }
      else { S.screen = 'study'; S.list = pick(mode, deck, chap || null); S.ans = {}; S.idx = 0; S.picked = null; S.level = 0; }
      el.scrollTop = 0; window.scrollTo(0, 0); return rerender(); }
    if (b.dataset.open) { S.open = b.dataset.open; window.scrollTo(0, 0); return rerender(); }
    if (b.dataset.close !== undefined) { S.open = null; return rerender(); }
    if (b.dataset.retry) { S.screen = 'study'; S.list = [ITEMS.find(x => x.id === b.dataset.retry)]; S.ans = {}; S.idx = 0; S.picked = null; S.level = 0; return rerender(); }
    if (b.dataset.mo !== undefined && it && S.picked === null && S.screen === 'study') { S.picked = +b.dataset.mo; S.level = 1; S.ans[S.idx] = S.picked; grade(it, S.picked === it.correct, S.picked, 'education'); return rerender(); }
    if (b.dataset.rep) { const R = answerReport(b.dataset.rep); copyText(R.text).then(ok => { b.textContent = ok ? `✓ Copied (${R.tot} answers, ${R.missed} weak cards)` : 'Copy failed'; setTimeout(() => { b.textContent = b.dataset.rep === 'all' ? '📋 Full answer report' : '📋 Report'; }, 3500); }); return; }
    if (b.dataset.ml) { S.level = +b.dataset.ml; return rerender(); }
    if (b.dataset.mnext !== undefined) { if (S.idx < S.list.length) S.idx++; S.picked = S.ans[S.idx] ?? null; S.level = S.picked !== null ? 1 : 0; window.scrollTo(0, 0); return rerender(); }
    if (b.dataset.mprev !== undefined) { if (S.idx > 0) S.idx--; S.picked = S.ans[S.idx] ?? null; S.level = S.picked !== null ? 1 : 0; window.scrollTo(0, 0); return rerender(); }
    if (b.dataset.gen) { if (DEMO) return alert('Demo mode'); const [dk, ch] = b.dataset.gen.split('|'); S.busy = b.dataset.gen; rerender();
      try { const n = await generate(dk, ch); S.busy = ''; rerender(); } catch (err) { S.busy = ''; rerender(); alert('Could not write cards: ' + err.message); } }
  });
}

// ---- Today sheet: a few cards inline, answered in place ----
let READY = null;
export function cardsReady() { return READY ||= load().then(() => true).catch(e => { console.warn(e); READY = null; return false; }); }
// Clinical questions vs basic-science reading (Mo, 20 Dec 2026): the clinical subjects (and any next-step / scenario card) stay as questions; physiology, pharmacology, physics, anatomy and statistics are read.
const CLIN = new Set(['GAN', 'PER', 'PRO', 'REG', 'RES', 'SED', 'SPC', 'PAI', 'ICU']);
export const isClin = x => x.deck !== 'mc' ? (x.deck === 'icu' || x.deck === 'anaes') : (CLIN.has(x.meta?.subject) || ['next-step', 'scenario'].includes(x.meta?.qtype));
export const isRead = x => x.deck === 'mc' && !isClin(x) && x.meta?.subject !== 'QUR';
const SUBJ_ORDER = MC_PLAN.map(x => x[0]);
const subjName = k => (MC_PLAN.find(x => x[0] === k) || [, k])[1];
const corder = (a, b) => { const sa = a.deck === 'mc' ? SUBJ_ORDER.indexOf(a.meta?.subject) : 90 + (a.deck === 'icu' ? 1 : 0), sb2 = b.deck === 'mc' ? SUBJ_ORDER.indexOf(b.meta?.subject) : 90 + (b.deck === 'icu' ? 1 : 0);
  return sa - sb2 || String(a.meta?.system || '').localeCompare(String(b.meta?.system || '')) || String(a.meta?.chapter || a.chap || '').localeCompare(String(b.meta?.chapter || b.chap || '')) || String(a.meta?.subchapter || '').localeCompare(String(b.meta?.subchapter || '')) || (a.seq || 0) - (b.seq || 0) || String(a.ext_key || '').localeCompare(String(b.ext_key || '')); };
let SECS = null; // {clin: [...], read: [...]} in curriculum order, numbered
function sections() { if (SECS && SECS.n === ITEMS.length) return SECS; const c = ITEMS.filter(isClin).sort(corder), r = ITEMS.filter(isRead).sort(corder); const num = new Map(); c.forEach((x, i) => num.set(String(x.id), 'Q' + (i + 1))); r.forEach((x, i) => num.set(String(x.id), 'R' + (i + 1))); return SECS = { clin: c, read: r, num, n: ITEMS.length }; }
export const cardNo = id => (ITEMS ? sections().num.get(String(id)) : '') || '';
const readLog = () => D.settings.readLog || {};
export const isReadDone = id => !!readLog()[String(id)];
export function readDone(id, on = true) { const L = { ...readLog() }; if (on) L[String(id)] = new Date().toISOString().slice(0, 10); else delete L[String(id)]; D.settings.readLog = L; saveSettings({ readLog: L }); }
export function nextReading(skip = []) { if (!ITEMS) return null; return sections().read.find(x => !isReadDone(x.id) && !skip.includes(String(x.id))) || null; }
export function readingHTML(it, opts = {}) { if (!it) return ''; const m = it.meta || {}, done = isReadDone(it.id);
  return `<div class="rd-card${done ? ' done' : ''}"><div class="rd-tag">📘 Reading ${cardNo(it.id)} · ${esc(subjName(m.subject))}${m.chapter ? ' › ' + esc(m.chapter) : ''}${m.subchapter ? ' › ' + esc(m.subchapter) : ''}</div>
    ${m.objective ? `<h4 class="rd-h">${esc(m.objective)}</h4>` : ''}<div class="rd-q">${rich(it.front)}</div>
    <div class="rd-a"><b>Answer:</b> ${esc(it.options?.[it.correct] ?? '')}</div>${it.back ? `<div class="rd-p">${rich(it.back)}</div>` : ''}${it.explanation ? `<div class="rd-p">${rich(it.explanation)}</div>` : ''}
    ${it.body ? `<details class="rd-more"><summary>Full page</summary>${rich(it.body)}</details>` : ''}
    <div class="row"><button class="${done ? 'on' : 'pri'}" data-rdone="${it.id}">${done ? '✓ Read' : 'Mark read'}</button></div></div>`; }
const inPool = (x, deck) => deck === 'clin' ? isClin(x) : deck === 'read' ? isRead(x) : deck === 'all' ? true : deck === 'icu' ? (x.deck === 'icu' || (x.deck === 'mc' && x.meta?.subject === 'ICU')) : deck === 'anaes' ? (x.deck === 'anaes' || (x.deck === 'mc' && !['ICU', 'QUR'].includes(x.meta?.subject))) : x.deck === deck;
// ---- Study plan (per deck): minimum / intermediate / turbo. Cheap arithmetic only: cards left ÷ days left.
export const PLAN_DECKS = [['anaes', 'Anaesthesia (incl. curriculum)'], ['icu', 'Intensive care']];
const MODE = { min: ['Minimum', 211], mid: ['Intermediate', 105], turbo: ['Turbo (exam)', 30] };
const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function planInfo(deck) {
  const P = (D.settings.studyPlan || {})[deck] || {}, mode = P.mode || 'min', today = new Date(); today.setHours(0, 0, 0, 0);
  const end = P.end ? new Date(P.end + 'T00:00') : new Date(today.getTime() + MODE[mode][1] * 864e5);
  const daysLeft = Math.max(1, Math.round((end - today) / 864e5));
  const pool = ITEMS ? ITEMS.filter(x => inPool(x, deck)) : [], k = dkey(today);
  const newLeft = pool.filter(x => st(x) === 'new').length, due = pool.filter(x => ['again', 'due'].includes(st(x))).length;
  const doneToday = pool.filter(x => answeredOn(x.id, k)).length, newPerDay = Math.ceil(newLeft / daysLeft);
  return { mode, modeName: MODE[mode][0], end: dkey(end), daysLeft, total: pool.length, newLeft, due, doneToday, newPerDay, target: newPerDay + Math.min(due, Math.max(3, newPerDay)) };
}
// Today's total card target (frozen at the first look each day; minimum 15 = 3 after each prayer) and how much is left.
export function dayTarget() {
  if (!ITEMS) return null; const k = dkey(new Date()), SD = D.settings.studyDay || {};
  let t = SD[k]?.target; if (t == null) { t = Math.max(15, PLAN_DECKS.reduce((a, [d]) => a + planInfo(d).target, 0)); D.settings.studyDay = { [k]: { target: t } }; saveSettings({ studyDay: D.settings.studyDay }); }
  const done = PLAN_DECKS.reduce((a, [d]) => a + planInfo(d).doneToday, 0);
  return { target: t, done, left: Math.max(0, t - done) };
}
// Which deck the next after-prayer set should come from: the one furthest behind its own target today.
export function nextDeck() { return PLAN_DECKS.map(([d]) => [d, planInfo(d)]).sort((a, b) => (b[1].target - b[1].doneToday) - (a[1].target - a[1].doneToday))[0][0]; }
export function setPlan(deck, mode, exam) { const SP = { ...(D.settings.studyPlan || {}) }; const end = mode === 'turbo' && exam ? exam : null; SP[deck] = { mode, end, set: dkey(new Date()) };
  if (!end && mode !== 'min') { const d = new Date(); d.setDate(d.getDate() + MODE[mode][1]); SP[deck].end = dkey(d); }
  D.settings.studyPlan = SP; const SD = { ...(D.settings.studyDay || {}) }; delete SD[dkey(new Date())]; D.settings.studyDay = SD; saveSettings({ studyPlan: SP, studyDay: SD }); }
function planPanel() {
  if (!ITEMS || DEMO && !ITEMS.length) return ''; const T = dayTarget();
  return `<div class="card ed-plan"><h3 style="margin:0 0 6px">Study plan</h3>${T ? `<p class="small" style="margin:0 0 8px">Today: <b>${T.done}</b> of <b>${T.target}</b> cards (minimum 15 = 3 after each prayer). Extra cards today lower the next sessions; the plan re-balances each morning.</p>` : ''}
    ${PLAN_DECKS.map(([d, nm]) => { const p = planInfo(d); return `<div class="ed-pl"><b>${esc(nm)}</b><div class="row">${Object.entries(MODE).map(([m, [lbl]]) => `<button class="${p.mode === m ? 'pri' : 'ghost'}" data-plmode="${d}|${m}">${lbl}</button>`).join('')}${p.mode === 'turbo' ? `<label class="small">Exam date <input type="date" data-plexam="${d}" value="${p.end}"></label>` : ''}</div>
      <span class="small mute">${p.newLeft} new of ${p.total} · ${p.due} to review · about <b>${p.newPerDay} new + reviews a day</b> · finish by ${p.end} (${p.daysLeft} days) · ${p.doneToday} done today</span></div>`; }).join('')}</div>`;
}
export function todayCards(deck, n = 3, skip = []) { // Today/pop-up sessions: anaesthesia = old deck + curriculum (not ICU/Quran); ICU = old ICU deck + curriculum ICU. At most 1 review card per set, the rest new.
  if (!ITEMS) return []; const pool = (deck === 'clin' ? sections().clin : ITEMS).filter(x => inPool(x, deck) && !skip.includes(String(x.id)));
  const due = pool.filter(x => ['again', 'due'].includes(st(x))).sort((a, b) => new Date(PROG[a.id].next_due) - new Date(PROG[b.id].next_due));
  const fresh = pool.filter(x => st(x) === 'new'), out = [...due.slice(0, 1), ...fresh.slice(0, n)];
  for (const x of due.slice(1)) if (out.length < n) out.push(x);
  return out.slice(0, n); }
// AI tasks: the cards that will come up in the next days (same order todayCards uses) that still have only placeholder hints, in batches
export function hintGaps(days = 6, size = 20) { if (!ITEMS) return []; const need = [];
  for (const [dk, perDay] of [['anaes', 10], ['icu', 5]]) { const pool = ITEMS.filter(x => inPool(x, dk)), due = pool.filter(x => ['again', 'due'].includes(st(x))), fresh = pool.filter(x => st(x) === 'new');
    [...due, ...fresh].slice(0, perDay * days).forEach((x, i) => { if (!x.meta?.h1) need.push({ id: String(x.id), day: Math.floor(i / perDay) }); }); }
  need.sort((a, b) => a.day - b.day); const out = []; for (let i = 0; i < need.length; i += size) { const c = need.slice(i, i + size); out.push({ ids: c.map(x => x.id), day: c[c.length - 1].day }); } return out; }
export const getCard = id => CMAP.get(String(id)) || ITEMS?.find(x => String(x.id) === String(id));
export function answerCard(id, idx, src = 'today') { const it = ITEMS?.find(x => String(x.id) === String(id)); if (!it) return null; const ok = idx === it.correct; grade(it, ok, idx, src); return { ok, it }; }
// ---- Hints: 3 per card, shown one at a time before answering. ChatGPT's hints (meta.h1–h3) where the card has them;
// otherwise the app makes them: the topic, then rule out one wrong option, then two (50:50).
window.HINTS = window.HINTS || {};
function hintsFor(it) { const m = it.meta || {}; if (m.h1) return [m.h1, m.h2, m.h3].filter(Boolean);
  const wrong = it.options.map((o, i) => i).filter(i => i !== it.correct); let h = 0; for (const ch of String(it.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = wrong[h % wrong.length], rest = wrong.filter(i => i !== a), b = rest.length ? rest[(h >>> 3) % rest.length] : null;
  return [`Think about: ${it.topic || DECKN[it.deck] || 'this topic'}.`, `It is not ${'ABCDE'[a]}.`, b != null ? `It is not ${'ABCDE'[a]} or ${'ABCDE'[b]}.` : `It is not ${'ABCDE'[a]}.`]; }
function hintBox(it, done) { if (done) { const n = window.HINTS[it.id] || 0; return n ? `<div class="small mute hn-used">💡 ${n} hint${n === 1 ? '' : 's'} used</div>` : ''; }
  const H = hintsFor(it), n = window.HINTS[it.id] || 0;
  return `<div class="hn" data-hid="${esc(it.id)}">${H.map((t, i) => `<div class="hn-t"${i < n ? '' : ' hidden'}><b>Hint ${i + 1}:</b> ${esc(plain(t))}</div>`).join('')}<div class="hn-b">${H.map((t, i) => `<button class="ghost hn-btn" data-hint="${esc(it.id)}|${i + 1}"${i < n ? ' disabled' : ''}>💡 Hint ${i + 1}</button>`).join('')}</div></div>`; }
document.addEventListener('click', e => { const b = e.target.closest('[data-hint]'); if (!b) return; e.stopPropagation(); const [id, k] = b.dataset.hint.split('|'), box = b.closest('.hn'); window.HINTS[id] = Math.max(window.HINTS[id] || 0, +k);
  box.querySelectorAll('.hn-t').forEach((t, i) => { t.hidden = i >= window.HINTS[id]; }); box.querySelectorAll('.hn-btn').forEach((x, i) => { x.disabled = i < window.HINTS[id]; }); }, true);
export function cardInline(it, set, picked) {
  const done = picked != null;
  const col = window.TDO?.['q' + it.id] === true;
  return `<div class="tc${col ? ' tcol' : ''}" data-cid="${esc(it.id)}"><div class="tc-q"><button class="tgl tct" data-tct="${esc(it.id)}" aria-expanded="${!col}" aria-label="Minimise or expand this card">${col ? '▸' : '▾'}</button>${esc(plain(it.front))}</div><div class="tc-o">${it.options.map((o, i) => `<button data-tcans="${esc(it.id)}|${i}" data-set="${esc(set || '')}"${done ? ` disabled class="${i === it.correct ? 'ok' : i === picked ? 'bad' : ''}"` : ''}>${'ABCD'[i]}. ${esc(o)}</button>`).join('')}</div>${hintBox(it, done)}<div class="tc-a"${done ? '' : ' hidden'}><p><b>${esc(it.options[it.correct])}</b></p><p>${esc(it.back || '')}</p><details><summary>Explained</summary>${para(it.explanation)}</details>${it.body ? `<details><summary>Full page</summary>${para(it.body)}</details>` : ''}</div><button class="tgl tct tct-b" data-tct="${esc(it.id)}" aria-label="Minimise this card">▴</button></div>`;
}

// a card counts as answered today if it was answered anywhere (Today sheet or Education)
export function answeredOn(id, ymdStr) { const p = PROG[id]; if (!p || !p.last_seen) return null; const d = new Date(p.last_seen); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return k === ymdStr ? { ok: p.last_grade === 'got' } : null; }
