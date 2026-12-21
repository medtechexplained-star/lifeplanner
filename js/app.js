import {initStudyUI,refreshStudy,hasActiveStudy,todayStudyHTML,prayerStudyHTML,mountStudyLibrary,mountStudyReader} from './study-ui.mjs';
import {studyConfig,studyPlan,SPEEDS,printedToPdf,plusDay} from './study-queue.js';
import { ymd, parseYmd, addDays, hm, toMin, weekStart, planWeek } from './engine.js';
import { threadFor, renderQuran as drawQuran, bindQuran, quranReady, prayerVerses, wirdBlock, quranDaySummary, quranAdvanceBox, toggleWird, setPrayerClock, overlayVerseCards, overlayMark, quranMeaningReady } from './quran.js';
import { renderBooks, bindBooks, SUBJECTS } from './books.js';
import { renderCards, bindCards, setDeck, cardsReady, todayCards, answerCard, cardInline, getCard, answeredOn, dayTarget, nextDeck, answersOn, hintGaps, nextReading, readingHTML, isReadDone, readDone } from './learn.js';
import { D, DEMO, start, onChange, engineInput, doneMap, sessionAt, upsert, remove, saveSettings, saveNow, signIn, signOut, flush, verifyCode, signInPassword, setPassword } from './store.js';
import { initAssist } from './assist.js';
import { renderShop, shopClick, shopDate, shopDue } from './shop.js';
import { quranGaps } from './quran.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DAYF = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const AREAS = { quran: ['Quran', '#0f8a6d'], health: ['Health', '#d6455d'], clinical: ['Anaesthesia & ICU', '#2563eb'], portfolio: ['Portfolio Pathway', '#7c5cbf'], people: ['Family & friends', '#be185d'], family: ['Family', '#d97706'], money: ['Finance', '#64748b'], reading: ['Reading', '#0891b2'], study: ['Study', '#0d9488'] };
const areaC = a => (AREAS[a] || AREAS.reading)[1], areaN = a => (AREAS[a] || [a || 'Other'])[0];
// Which copy of the app is this? Shown in the corner and in Me, so the installs can't be mixed up.
export const WHERE = window.Android?.isDesktop ? 'LifePlanner desktop app' : window.Android ? 'LifePlanner Android (overlay app)' : matchMedia('(display-mode: standalone)').matches ? (/Android|iPhone|Mobile/i.test(navigator.userAgent) ? 'LifePlanner phone (browser install)' : 'LifePlanner desktop (browser install)') : (/Android|iPhone|Mobile/i.test(navigator.userAgent) ? 'LifePlanner in phone browser' : 'LifePlanner in desktop browser');
// One icon per kind of session, used on Today and on the phone pop-ups.
export function iconFor(b) { const t = (b.title || '') + ' ' + (b.dom || '');
  if (b.kind === 'pcards') return '📝'; if (b.kind === 'meal') return b.meal === 'breakfast' ? '🍳' : b.meal === 'lunch' ? '🥗' : b.meal === 'dinner' ? '🍽' : '🍎'; if (b.kind === 'verses') return '📖'; if (b.kind === 'wird') return '📿'; if (b.kind === 'prayer') return '🕌'; if (b.kind === 'sleep') return '⏰'; if (b.kind === 'work') return '🏥';
  if (/quran/i.test(t)) return '📖'; if (/squat/i.test(t)) return '🦵'; if (/pull-down|pulldown|exercise|health/i.test(t)) return '💪';
  if (/portfolio|logbook|llp/i.test(t)) return '💼'; if (/anaes/i.test(t)) return '💉'; if (/icu/i.test(t)) return '🫁';
  if (/reading|book/i.test(t)) return '📚'; if (/family|wife|call/i.test(t)) return '👨‍👩‍👧'; if (/financ|money/i.test(t)) return '💷';
  if (/diet|meal|eat/i.test(t)) return '🍽️'; if (/laundry|washing/i.test(t)) return '🧺'; if (/iron/i.test(t)) return '👔';
  if (/clean|kitchen|bathroom|hoover|vacuum|tidy/i.test(t)) return '🧹'; if (/hair|groom|barber|shave/i.test(t)) return '💈';
  if (/gas|electric|bill|pay|rent|council/i.test(t)) return '🧾'; return '📌'; }
const todayK = () => ymd(new Date()), nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
const VIEWS = ['today', 'quran', 'anaes', 'edu', 'biz', 'plan', 'me'];
let view = 'today', dayView = new Date(), weekView = new Date(), anTab = 'llp', mode = 'signin'; const bookState = { day: 0 };
dayView.setHours(0, 0, 0, 0);

// ---------- routing ----------
function route() {
  if (mode === 'signin') { show('signin'); return; }
  const h = location.hash.slice(1).split('/')[0]; if (h === 'books') { location.replace('#edu/read'); return; } if (h === 'shop') { location.replace('#biz/shop'); return; } view = VIEWS.includes(h) ? h : 'today';
  if (location.hash.startsWith('#anaes/') && !['#anaes/llp', '#anaes/tpl'].includes(location.hash)) { location.replace('#edu'); return; }
  show(view);
}
function show(v) {
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  if (v !== 'today') { document.body.classList.remove('trailon'); const tr = $('trail'); if (tr) tr.hidden = true; }
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  $('nav').classList.toggle('hidden', v === 'signin');
  render();
}
addEventListener('hashchange', route);

// ---------- helpers ----------
function weekPlan(d) { return planWeek(d, engineInput(), doneMap(), todayK()); }
function dayPlan(d) { const k = ymd(d), day = weekPlan(d).find(x => x.key === k), mv = (D.settings.moves || {})[k];
  if (!day || !mv) return day;
  const move = b => { const m = b.kind === 'target' && mv[b.tid + '|' + (b.s0 ?? b.s)]; if (m == null || m === false) return b; const len = b.e - b.s; return { ...b, s0: b.s0 ?? b.s, s: m, e: m + len }; };
  const all = day.all.map(move).sort((a, b) => (a.kind === 'prayer' ? a.at : a.s) - (b.kind === 'prayer' ? b.at : b.s));
  return { ...day, all, items: all.filter(b => b.kind === 'target') }; }
function slotStatus(k, b) { return b.kind === 'target' ? (sessionAt(k, b.tid, b.s) || {}).status : null; }
function openFor(b) {
  const t = D.targets.find(x => x.id === b.tid) || {};
  if (b.dom === 'quran') return ['#quran', 'Open Mushaf'];
  if (t.slot_type === 'cards' || t.source_id) return ['#anaes/cards', 'Cards'];
  if (b.dom === 'reading') return ['#books', 'Read'];
  return null;
}

// ---------- Today ----------
// ---------- Sadaqah plan (voluntary; tracked here, paid weekly). Counts only from the moment it was switched on.
const FEE = { prayer: 5, unit: 2, exercise: 2, portfolio: 2, family: 2 }, CAP = 50, PRN = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
function sqStart() { const d13 = new Date(2026, 11, 13).getTime(); if (!D.settings.sqStart || D.settings.sqStart > d13) { D.settings.sqStart = d13; saveSettings({ sqStart: d13 }); } if (!D.settings.sqStart) { D.settings.sqStart = Date.now(); saveSettings({ sqStart: D.settings.sqStart }); } return D.settings.sqStart; }
const prayed = k => (D.settings.prayed || {})[k] || [];
function feeKind(b) { const t = D.targets.find(x => x.id === b.tid) || {};
  if (b.dom === 'health' || t.slot_type === 'exercise') return 'exercise';
  if (/portfolio pathway/i.test(b.title)) return 'portfolio';
  if (b.dom === 'people' || /call .*family|family call/i.test(b.title)) return 'family'; return null; }
const at = (d, min) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime() + min * 60000; };
function dayFees(d) { // -> {rows:{key:£}, units:{p:£}, total}
  const k = ymd(d), day = dayPlan(d), P = day.prayers, now = Date.now(), s0 = sqStart(), f = { rows: {}, units: {}, total: 0 };
  const add = (key, v) => { f.rows[key] = (f.rows[key] || 0) + v; f.total += v; };
  // Everything can be logged until midnight; a sadaqah is due only once the day is over. The one exception: Fajr prayed late = half.
  const dayEnd = at(d, 1440), over = dayEnd <= now && dayEnd > s0;
  PRN.forEach(n => { if (n === 'Fajr' && prayed(k).includes('Fajr-late') && !prayed(k).includes('Fajr')) { if (dayEnd > s0) add('pFajr', FEE.prayer / 2); return; } if (over && !prayed(k).includes(n)) add('p' + n, FEE.prayer); });
  if (over) try { threadFor(d).forEach(x => { if (x.st !== 'missed') return; f.units[x.p] = (f.units[x.p] || 0) + FEE.unit; f.total += FEE.unit; }); } catch (e) {}
  day.items.forEach(b => { const kind = feeKind(b); if (!kind) return; const st = slotStatus(k, b), end = dayEnd;
    if (st === 'done' || end <= s0) return; if (end <= now) add('t' + b.tid + b.s, FEE[kind]); });
  return f; }
// ---- Weekly report: everything planned vs done for the week containing d (any week, past or future), copyable
function weekReport(d) {
  const ws = weekStart(d), tk = todayK(), L = [], tot = { pr: 0, prN: 0, t: 0, tN: 0, cards: 0, wrong: 0, meals: 0, units: 0, fee: 0 };
  const days = weekPlan(d);
  days.forEach(day => { const k = day.key, past = k <= tk, r = engineInput().settings.week[day.date.getDay()], pd = prayed(k), mk = (D.settings.marks || {})[k] || {}, ML = (D.settings.meals || {})[k] || {};
    L.push(`\n## ${DAYF[day.date.getDay()]} ${day.date.getDate()} ${MON[day.date.getMonth()]}${k === tk ? ' (today)' : k > tk ? ' (planned)' : ''} · ${r.on ? r.label + ' ' + r.start + '–' + r.end : 'Day off'}`);
    if (past) { const got = PRN.filter(n => pd.includes(n) || (n === 'Fajr' && pd.includes('Fajr-late'))); tot.pr += got.length; tot.prN += 5;
      L.push(`Prayers: ${got.length}/5${got.length < 5 ? ' (missed: ' + PRN.filter(n => !got.includes(n)).join(', ') + ')' : ''}${pd.includes('Fajr-late') && !pd.includes('Fajr') ? ' · Fajr late' : ''}`);
      try { const th = threadFor(day.date), rd = th.filter(x => x.st === 'read').length; tot.units += rd; L.push(`Quran rak'ah verses: ${rd} of ${th.length} read`); } catch (e) {}
      if (r.on) L.push(`Wake: ${mk.wake ? 'done' : '—'} · Work / list: ${mk.work ? 'done' : 'not ticked'}`);
      const a2 = answersOn(k); tot.cards += a2.n; tot.wrong += a2.w; L.push(`Cards answered: ${a2.n}${a2.n ? ` (${a2.w} wrong)` : ''}`);
      const me = Object.values(ML).filter(m => m.done).length; tot.meals += me; const kc = Object.values(ML).reduce((x, m) => x + (m.kc || 0), 0);
      L.push(`Meals ticked: ${me}/6${kc ? ` · logged ${kc} kcal` : ''}${Object.entries(ML).filter(([, m]) => m.text).map(([s2, m]) => ` · ${s2}: ${m.text}`).join('')}`); }
    day.all.filter(b => b.kind === 'target' || b.kind === 'fixed').forEach(b => { const st = b.kind === 'target' ? slotStatus(k, b) : null;
      if (b.kind === 'target' && past) { tot.tN++; if (st === 'done') tot.t++; }
      L.push(`- ${hm(b.s)} ${b.title}${b.kind === 'fixed' ? ' (fixed)' : ''}: ${!past ? 'planned' : st === 'done' ? '✓ done' : st === 'skipped' ? 'skipped' : b.kind === 'fixed' ? '—' : '✗ not done'}`); });
    if (past) { const f = dayFees(day.date).total; tot.fee += f; if (f) L.push(`Sadaqah from this day: £${gbp(f)}`); }
    const note = (D.settings.dayNotes || {})[k]; if (note) L.push(`Note: ${note}`); });
  const we = addDays(ws, 6), wsK = ymd(ws), weK = ymd(we), sh = (D.settings.shop || []).filter(i => i.last && i.last >= wsK && i.last <= weK);
  const head = [`LIFEPLANNER WEEK REPORT · week of ${ws.getDate()} ${MON[ws.getMonth()]} – ${we.getDate()} ${MON[we.getMonth()]} ${we.getFullYear()} · made ${new Date().toLocaleString('en-GB')} (${WEB_V})`,
    `So far: targets done ${tot.t}/${tot.tN} · prayers ${tot.pr}/${tot.prN} · Quran units read ${tot.units} · cards answered ${tot.cards} (${tot.wrong} wrong) · meals ticked ${tot.meals} · sadaqah £${gbp(Math.min(CAP, tot.fee))}`,
    sh.length ? `Shopping & bills done: ${sh.map(i => i.name + ' (' + i.last.slice(8) + ')').join('; ')}` : 'Shopping & bills done: none ticked'];
  return head.join('\n') + '\n' + L.join('\n') + '\n'; }
async function copyStr(t, what) { let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) {} if (!ok) { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); } toast(ok ? `Copied ${what}` : 'Copy failed on this device'); }
// ---- Selection area (above the day sheet): ticked groups are opened, unticked are minimised
const SELG = [['prayer', 'Prayers & verses'], ['cards', 'Education'], ['meals', 'Meals'], ['other', 'Other sessions']];
window.TDSEL = window.TDSEL || null; // null = nothing chosen yet (the sheet's own defaults)
function selBar() { const S = window.TDSEL, box = on => `<i class="sel-b">${on ? '☑' : '☐'}</i>`, all = S && SELG.every(([g]) => S.has(g)), none = S && !S.size, ovOn = D.settings.ovAuto !== false;
  return `<span class="selbar" role="group" aria-label="Selection area">${window.Android?.overlaySchedule ? `<button class="selc${ovOn ? ' on' : ''}" data-ovtog aria-pressed="${ovOn}" title="Automatic pop-ups on the phone screen">${box(ovOn)}📲 On screen</button>` : ''}<button class="selc${all ? ' on' : ''}" data-tdall="all" aria-pressed="${!!all}">${box(all)}Open all</button>${SELG.map(([g, l]) => `<button class="selc${S && S.has(g) ? ' on' : ''}" data-tdsel="${g}" aria-pressed="${!!(S && S.has(g))}">${box(S && S.has(g))}${l}</button>`).join('')}<button class="selc${none ? ' on' : ''}" data-tdall="none" aria-pressed="${!!none}">${box(none)}Close all</button></span>`; }
function applySel() { const S = window.TDSEL; if (!S) return;
  document.querySelectorAll('#v-today ol.tl > li[data-g]').forEach(li => { const g = li.dataset.g, on = S.has(g), t = li.querySelector('[data-tgl]'); if (t) window.TDO[t.dataset.tgl] = !on; li.querySelectorAll('.tdx[data-tdk]').forEach(d => { window.TDO[d.dataset.tdk] = on; }); }); render(); }
function weekFees(d) { const ws = weekStart(d); let t = 0; for (let i = 0; i < 7; i++) { const x = addDays(ws, i); if (x > new Date()) break; t += dayFees(x).total; } return Math.min(CAP, t); }
const gbp = v => (v % 1 ? v.toFixed(2) : v);
const feeTag = v => v ? `<span class="fee" title="Sadaqah for this miss">£${gbp(v)} sadaqah</span>` : '';

const CARDS_PER = 3;
const WEB_V = 'v85', WEB_AT = '21 Dec 2026, 1:28 PM'; window.__lpBooted = true; // bump with sw.js cache name and content/version.json on every publish
function potential(k, day, T) { const pr = prayed(k); let v = 0;
  PRN.forEach(n => { if (!pr.includes(n) && !(n === 'Fajr' && pr.includes('Fajr-late'))) v += FEE.prayer; });
  v += T.filter(x => x.st !== 'read').length * FEE.unit;
  day.items.forEach(b => { const f = feeKind(b); if (f && slotStatus(k, b) !== 'done') v += FEE[f]; }); return v; }
function dayBox(k, day, FE) {
  const pr = prayed(k), T = (() => { try { return threadFor(dayView); } catch (e) { return []; } })(), CS = D.settings.cardSets || {}, open = at(dayView, 1440) > Date.now();
  const done = [], left = [], charged = [];
  PRN.forEach((n, p) => { const late = n === 'Fajr' && pr.includes('Fajr-late') && !pr.includes(n);
    if (pr.includes(n)) done.push(`🕌 ${n} prayed`); else if (late) { done.push('🕌 Fajr prayed (late)'); charged.push('Fajr prayed late: £2.50'); }
    else (open ? left : charged).push(`🕌 ${n} not logged: £${FEE.prayer}`);
    const unread = T.filter(x => x.p === p && x.st !== 'read').length;
    if (unread) (open ? left : charged).push(`📖 ${n} verses, ${unread} rak'ah unread: £${unread * FEE.unit}`); else done.push(`📖 ${n} verses read`); });
  day.items.forEach(b => { const st = slotStatus(k, b), f = feeKind(b), cs = CS[`${k}|${b.tid}|${b.s0 ?? b.s}`];
    const card = cs ? ` (cards ${Object.values(cs.ans).filter(v => v.ok).length}/${cs.ids.length} right)` : '';
    if (st === 'done') done.push(`${iconFor(b)} ${b.title}${card}`);
    else (f ? (open ? left : charged) : left).push(`${iconFor(b)} ${b.title}${st === 'skipped' ? ' (skipped)' : ''}: ${f ? '£' + FEE[f] : 'no sadaqah'}`); });
  const sum = a => a.reduce((t, x) => t + (+((x.match(/£([\d.]+)/) || [])[1] || 0)), 0);
  const lines = [`Day summary ${k}`, '', `DONE (${done.length})`, ...done.map(x => '  ✓ ' + x), '',
    `${open ? 'STILL OPEN before midnight' : 'NOT DONE'} (${left.length}): £${gbp(sum(left))}${open ? ' (log anything you did to clear it)' : ''}`, ...left.map(x => '  • ' + x), '',
    `SADAQAH DUE TODAY: £${gbp(FE.total)}`, ...charged.map(x => '  £ ' + x)];
  return `<div class="card" style="margin-top:16px"><h2 style="margin-top:0">End of day</h2><pre id="daySum" class="daysum">${esc(lines.join('\n'))}</pre>
  <label class="small mute" for="dayNote">Your notes: feedback on the app, the day, anything for Claude to read before tomorrow</label><textarea id="dayNote" rows="4" style="width:100%">${esc((D.settings.dayNotes || {})[k] || '')}</textarea>
  <div style="display:flex;gap:6px;margin-top:6px"><button class="pri" data-daysave>Save notes</button><button data-daycopy>Copy summary + notes</button></div></div>`;
}
// Pop-up taps are queued (kept on the phone) until the account, Quran and cards have loaded, then recorded and only then removed.
const OVQ = 'lp_ovq'; let ovReady = false;
window.lpOverlayEvent = (ev, id) => { if (!id) return; let q = []; try { q = JSON.parse(localStorage.getItem(OVQ) || '[]'); } catch (e) {} q.push([ev, id, Date.now()]); try { localStorage.setItem(OVQ, JSON.stringify(q)); } catch (e) {} drainOverlay(); };
let DRAINING = false;
async function drainOverlay() {
  if (!D.user && !DEMO) return; if (DRAINING) return; DRAINING = true;
  try { if (!ovReady) { try { await Promise.all([quranReady(), cardsReady()]); ovReady = true; } catch (e) { return; } }
    // collect taps the phone or desktop app kept (they stay there until collected, so none is lost while the app was closed)
    try { const ext = JSON.parse(window.Android?.takeEvents?.() || '[]'); if (ext.length) { let q0 = []; try { q0 = JSON.parse(localStorage.getItem(OVQ) || '[]'); } catch (e) {} ext.forEach(e => { const i = e.indexOf('|'); if (i > 0) q0.push([e.slice(0, i), e.slice(i + 1), Date.now()]); }); localStorage.setItem(OVQ, JSON.stringify(q0)); } } catch (e) {}
    let q = []; try { q = JSON.parse(localStorage.getItem(OVQ) || '[]'); } catch (e) {} if (!q.length) return;
    if (!DEMO && navigator.onLine) { try { await saveNow(); } catch (e) {} } // fresh copy first, so this device never overwrites marks made on another
    const log = (() => { try { return JSON.parse(localStorage.getItem('lp_ovlog') || '[]'); } catch (e) { return []; } })();
    for (const [ev, id] of q) { let ok = 'ok'; try { if (ev === 'done') ovApply(ev, id); else ok = 'skip'; } catch (e) { ok = 'error'; console.warn('overlay event', id, e); } log.push([Date.now(), ev, id, ok]); }
    try { localStorage.setItem('lp_ovlog', JSON.stringify(log.slice(-40))); const now = JSON.parse(localStorage.getItem(OVQ) || '[]'); localStorage.setItem(OVQ, JSON.stringify(now.slice(q.length))); } catch (e) {}
    render(); } finally { DRAINING = false; } }
window.lpPullEvents = () => drainOverlay();
setInterval(drainOverlay, 5000);
// Tapping a pop-up opens the app at its screen (Android calls this; also on a cold start via takePending)
window.openSession = route => { const r = String(route || '').split(/[|/#]/)[0]; if (VIEWS.includes(r)) location.hash = '#' + r; };
setTimeout(() => { try { const p = window.Android?.takePending?.(); if (p) window.openSession(p); } catch (e) {} }, 1500);
function ovApply(ev, id) { const [t, a, b2, c] = id.split('|'); if (t === 'x') return;
  if (t === 'r') { if (!isReadDone(a)) readDone(a); return; }
  if (t === 'q') { const it = getCard(a); if (!it || answeredOn(a, todayK())) return; const pick = c != null && c !== '' ? +c : it.correct; const r = answerCard(a, pick, 'popup'); const set = String(b2 || '').replace(/~/g, '|'), CS = D.settings.cardSets || {};
    if (CS[set]) { D.settings.cardSets = { ...CS, [set]: { ...CS[set], ans: { ...CS[set].ans, [a]: { i: pick, ok: !!r?.ok } } } }; saveSettings({ cardSets: D.settings.cardSets }); } return; }
  if (t === 'p') { const pk = { ...(D.settings.prayed || {}) }, L = new Set(pk[b2] || []); L.add(a); pk[b2] = [...L]; D.settings.prayed = pk; saveSettings({ prayed: pk }); }
  if (t === 'v') { overlayMark(+a, +b2); }
  if (t === 't') { const k = todayK(), blk = dayPlan(new Date()).items.find(bb => bb.tid === a && String(bb.s) === b2); const st = new Date(); st.setHours(0, 0, 0, 0); st.setMinutes(+b2);
    upsert('sessions', { day: k, target_id: a, slot_min: +b2, minutes: +c, title: blk ? blk.title : '', status: 'done', planned_start: st.toISOString() }); } }
// Android: hand today's and tomorrow's timetable to the phone so cards pop up by themselves.
let lastSched = '';
const TESTS = {
  prayer: () => [{ id: 'x|prayer', kind: 'task', title: '🕌 Test · Dhuhr', body: 'Time for Dhuhr. (Test card: Done here does not log anything.)', rtl: false, meaning: null }],
  verses: () => { const c = overlayVerseCards(new Date(), null).slice(0, 2).map(x => ({ ...x, id: 'x|' + x.id, title: '📖 Test · ' + x.title })); return c.length ? c : [{ id: 'x|v', kind: 'verses', title: '📖 Test verses', body: 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ', rtl: true, meaning: 'In the name of Allah, the Most Gracious, the Most Merciful.' }]; },
  wake: () => [{ id: 'x|wake', kind: 'task', title: '⏰ Test · Wake up', body: 'Good morning. Fajr, then your first squat set.', rtl: false, meaning: null }],
  portfolio: () => [{ id: 'x|pp', kind: 'task', title: '💼 Test · Portfolio Pathway: log a case', body: 'Log one case in the LLP; add a short reflection if it taught you something.', rtl: false, meaning: null }],
  exercise: () => [{ id: 'x|ex', kind: 'task', title: '🦵 Test · Squats ×25', body: '25 squats now. Then tap Done.', rtl: false, meaning: null }],
  study: () => [{ id: 'x|st', kind: 'study', title: '💉 Test · Anaesthesia revision', body: 'What is the maximum dose of lidocaine with adrenaline? (Answer: 7 mg/kg)', rtl: false, meaning: null }],
};
let testQueue = [], ovAsked = false;
const plainTxt = v => String(v || '').replace(/\[\[img:[^\]]+\]\]/g, '').trim();
function revCards(k, b) { // the session's own card set (same as the Today sheet), as question cards for the pop-up
  const dk = /icu/i.test(b.title) ? 'icu' : /anaes/i.test(b.title) ? 'anaes' : 'all', key = `${k}|${b.tid}|${b.s0 ?? b.s}`, CS = D.settings.cardSets || {};
  let set = CS[key];
  if (!set) { const used = Object.entries(CS).filter(([x]) => x.startsWith(k)).flatMap(([, v]) => v.ids), cs = todayCards(dk, CARDS_PER, used);
    if (!cs.length) { if (!ovAsked) { ovAsked = true; cardsReady().then(ok => ok && scheduleOverlays(true)); } return null; }
    set = { ids: cs.map(c => String(c.id)), ans: {} }; D.settings.cardSets = { ...CS, [key]: set }; saveSettings({ cardSets: D.settings.cardSets }); }
  const its = set.ids.map(getCard).filter(it => it && !set.ans[it.id] && !answeredOn(it.id, k));
  if (!its.length && set.ids.some(id => !getCard(id))) { if (!ovAsked) { ovAsked = true; cardsReady().then(ok => ok && scheduleOverlays(true)); } return null; }
  return its.map((it, i) => ({ id: `q|${it.id}|${key.replace(/\|/g, '~')}`, kind: 'mcq', open: 'today', title: `${iconFor(b)} ${hm(b.s)} · ${b.title} · card ${i + 1}/${its.length}`,
    body: plainTxt(it.front), options: it.options.map(plainTxt), correct: it.correct, hints: [it.meta?.h1, it.meta?.h2, it.meta?.h3].filter(Boolean).map(plainTxt),
    levels: [it.back, it.explanation, it.body].map(plainTxt), rtl: false,
    meaning: `Answer ${'ABCD'[it.correct]}: ${it.options[it.correct]}\n\n${plainTxt(it.back)}\n\n${plainTxt(it.explanation)}` })); // meaning kept for the old Android app
}
function scheduleOverlays(force) {
  if (!window.Android?.overlaySchedule) return; if (D.settings.ovAuto === false) return;
  const out = [...testQueue.filter(x => x.at > Date.now())], now = Date.now();
  for (const off of [0, 1]) {
    const d = addDays(new Date(new Date().setHours(0, 0, 0, 0)), off), k = ymd(d), day = dayPlan(d), P = day.prayers;
    PRN.forEach((n, p) => { // verses: own pop-up 10 min before the prayer; the prayer: its own pop-up at prayer time
      const vc = overlayVerseCards(d, p).map(c => ({ ...c, open: 'today' })); if (vc.length) out.push({ at: at(d, P[n]) - 600000, cards: vc });
      if (!prayed(k).includes(n)) out.push({ at: at(d, P[n]) + 60000, cards: [{ id: `p|${n}|${k}`, kind: 'task', open: 'today', title: `🕌 ${n} · ${hm(P[n])}`, body: `Time for ${n}.`, rtl: false, meaning: null }] }); });
    day.items.forEach(b => { if (!feeKind(b) && !/revision|quran/i.test(b.title)) return; if (slotStatus(k, b) === 'done') return;
      const rc = /revision/i.test(b.title) ? revCards(k, b) : null;
      if (rc && rc.length) { out.push({ at: at(d, b.s), cards: [...rc, { id: `t|${b.tid}|${b.s}|${b.e - b.s}`, kind: 'task', title: `${iconFor(b)} ${hm(b.s)} · ${b.title}`, body: 'All cards for this session answered? ✓ Done ticks the session.', rtl: false, meaning: null }] }); return; }
      out.push({ at: at(d, b.s), cards: [{ id: `t|${b.tid}|${b.s}|${b.e - b.s}`, kind: 'task', title: `${iconFor(b)} ${hm(b.s)} · ${b.title}`, body: /portfolio/i.test(b.title) ? 'Log one case in the LLP; add a short reflection if it taught you something.' : /revision/i.test(b.title) ? 'Open LifePlanner and answer your 3 cards for this session.' : /quran/i.test(b.title) ? 'Quran session: read on, then use “Move thread” in the app.' : b.title, rtl: false, meaning: null }] }); });
  }
  const j = JSON.stringify(out.filter(x => x.at > now).sort((a, b) => a.at - b.at));
  if (force || j !== lastSched) { lastSched = j; try { window.Android.overlaySchedule(j); } catch (e) {} }
}
let tdReady = false; window.TDO = {}; addEventListener('lp-rerender', () => render()); setPrayerClock(d => dayPlan(d).prayers);
document.addEventListener('toggle', e => { const k = e.target.dataset?.tdk; if (k) window.TDO[k] = e.target.open; }, true);

let mpBook=null, mpError=false;
fetch('content/books/masterpass-3-pilot.json').then(r=>{if(!r.ok)throw Error('Pilot unavailable');return r.json();}).then(p=>{mpBook=studyConfig(p);render();}).catch(()=>{mpError=true;render();});
function mpPanel(full=false){
 if(!mpBook)return full?'<div class="card">'+(mpError?'Study plan unavailable. Reconnect and reload.':'Loading study plan…')+'</div>':'';
 const p=studyPlan(mpBook,D.settings,todayK()), total=p.read.length+p.unread.length;
 if(!p.active&&!full)return '';
 const todayRows=p.upcoming.filter(s=>s.date===todayK());
 const nextAssignment=todayRows.find(s=>!s.review);
 const reviewToday=todayRows.some(s=>s.review);
 const pageOne=D.settings.studyPace?.[mpBook.id]?.pdfPageOne;
 const pdfIndex=printedToPdf(p.next,pageOne);
 const mapping='<div class="card mp-mapping"><h3>Private PDF page mapping</h3><p class="small mute">Import the private page pack via Reading Replay; printed page 1 is viewer page 16 in your supplied edition. For other PDFs, enter the viewer’s page number for printed page 1. Leave blank if you do not know the mapping.</p><label for="mp-page-one">Viewer page for printed page 1</label><div class="ed-chips"><input id="mp-page-one" type="number" min="1" max="10000" step="1" inputmode="numeric" value="'+esc(pageOne??'')+'" placeholder="e.g. 12"><button data-mpmap="1">Save mapping</button></div><p id="mp-map-msg" class="small" role="status">'+(pdfIndex!==null?'Next unread: viewer page '+pdfIndex:'No PDF page mapping available; use the printed page number.')+'</p><p class="small mute">If your edition has nonconsecutive page numbering, verify every printed page manually.</p></div>';
 const controls=SPEEDS.map(s=>'<button data-mpspeed="'+s+'" aria-pressed="'+(s===p.speed)+'" class="'+(s===p.speed?'pri':'ghost')+'">'+s+'×</button>').join(' ');
 const rows=p.upcoming.filter(s=>s.date<plusDay(todayK(),5)).map(s=>'<div class="ed-li"><span>'+esc(s.date)+' · '+esc(s.anchor)+'</span><b>'+(s.review?'Review':s.pages.map(n=>'<a href="#edu/replay/'+n+'" aria-label="Open printed page '+n+'">Page '+n+'</a>').join(' · '))+'</b></div>').join('');
 const last=p.read.slice().sort((a,b)=>String(D.settings.studyDone[p.key(b)]).localeCompare(String(D.settings.studyDone[p.key(a)]))||b-a)[0];
 return '<div class="card mp-study" style="margin:12px 0"><h2>MasterPass Three</h2><p class="small mute">Rolling Study Queue · 1× = one page per prayer</p><progress style="width:100%" max="'+total+'" value="'+p.read.length+'"></progress><p>'+p.read.length+'/'+total+' pages · '+p.readToday+'/'+p.dailyTarget+' today · '+p.behind+' behind target</p><p><b>'+(p.finished?'Pilot completed':'Next unread page: '+p.next)+'</b>'+(pdfIndex!==null?' · PDF viewer page '+pdfIndex:'')+'</p><p class="small">'+(reviewToday?'Today: revision day':nextAssignment?'Next scheduled: '+esc(nextAssignment.anchor)+' · page '+nextAssignment.pages.join(', '):p.finished?'Reading complete':p.dailyTarget&&p.readToday>=p.dailyTarget?'Today’s reading target complete':'No reading scheduled today')+'</p><div class="ed-chips">'+controls+'</div><p>'+(p.finished?'':'<a class="small" href="#edu/replay/'+p.next+'">Open page '+p.next+'</a> · <button class="pri" data-mpdone="'+p.next+'">Mark page '+p.next+' read</button> ')+(last?'<button data-mpundo="'+last+'">Undo page '+last+'</button> ':'')+'<a href="#edu/masterpass">Study plan</a> · <a href="#edu/replay">Reading replay</a></p>'+(full?'<button data-mptoggle="1">'+(p.active?'Pause Today assignments':'Activate Today assignments')+'</button>'+mapping+'<h3>Next 5 days</h3>'+rows:'')+'</div>';
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-mpspeed],[data-mpdone],[data-mpundo],[data-mptoggle],[data-mpmap]');if(!b||!mpBook)return;
 const p=studyPlan(mpBook,D.settings,todayK()), prefs={...(D.settings.studyPace||{})}, old=prefs[mpBook.id]||{};
 if(b.dataset.mpspeed!==undefined){const speed=Number(b.dataset.mpspeed);if(SPEEDS.includes(speed)){prefs[mpBook.id]={...old,speed};saveSettings({studyPace:prefs});}return;}
 if(b.dataset.mpmap!==undefined){const input=$('mp-page-one'), msg=$('mp-map-msg');if(!input)return;const raw=input.value.trim(), value=Number(raw);if((raw===''&&!input.validity.badInput)||(input.validity.valid&&Number.isInteger(value)&&value>=1&&value<=10000)){const updated={...old};if(raw==='')delete updated.pdfPageOne;else updated.pdfPageOne=value;prefs[mpBook.id]=updated;saveSettings({studyPace:prefs});}else if(msg)msg.textContent='Enter a whole number from 1 to 10000, or leave blank.';return;}
 if(b.dataset.mptoggle!==undefined){prefs[mpBook.id]={...old,active:!p.active};saveSettings({studyPace:prefs});return;}
 const done={...(D.settings.studyDone||{})};
 if(b.dataset.mpdone!==undefined&&Number(b.dataset.mpdone)===p.next){done[p.key(p.next)]=todayK();saveSettings({studyDone:done});}
 if(b.dataset.mpundo!==undefined&&p.read.includes(Number(b.dataset.mpundo))){delete done[p.key(Number(b.dataset.mpundo))];saveSettings({studyDone:done});}
});

window.addEventListener('message',e=>{const frame=$('rp-frame'),p=e.data?.page;if(frame&&e.source===frame.contentWindow&&e.origin===location.origin&&e.data?.type==='lp-reader-page'&&Number.isInteger(p)&&p>=1&&p<=60){location.hash='edu/replay/'+p;}});

function studyContext(){const d=new Date(),P=dayPlan(d).prayers,n=nowMin(),names=['Fajr','Dhuhr','Asr','Maghrib','Isha'];const prayer=names.filter(x=>Number.isFinite(P[x])&&P[x]<=n).at(-1);return prayer?{date:todayK(),prayer}:{date:ymd(addDays(d,-1)),prayer:'Isha'};}
function renderToday() { renderToday0(); if(hasActiveStudy()) $('v-today').insertAdjacentHTML('beforeend',todayStudyHTML(ymd(dayView),studyContext().prayer));else if(ymd(dayView)===todayK()) $('v-today').insertAdjacentHTML('beforeend',mpPanel()); buildTodayRail(); }
function renderToday0() {
  if (!tdReady && (DEMO || D.user)) { tdReady = true; Promise.all([quranReady(), cardsReady()]).then(() => { render(); drainOverlay(); }); }
  if (tdReady) setTimeout(scheduleOverlays, 500);
  const k = ymd(dayView), isT = k === todayK(), day = dayPlan(dayView), rota = engineInput().settings.week[dayView.getDay()];
  const nm = nowMin(), live = day.all.filter(b => b.kind !== 'sleep');
  const cur = isT ? live.find(b => nm >= b.s && nm < b.e && b.kind !== 'prayer') || live.find(b => b.kind === 'prayer' && nm >= b.s && nm < b.e) : null;
  const next = isT ? live.find(b => (b.kind === 'prayer' ? b.at : b.kind === 'work' ? b.core[0] : b.s) > nm && b !== cur) : live.find(b => b.kind === 'target');
  const card = (lbl, b) => b ? `<div class="card" style="--c:${b.kind === 'target' ? areaC(b.dom) : b.kind === 'prayer' ? '#0f8a6d' : b.kind === 'work' ? '#334155' : '#a16207'}"><div class="lbl">${lbl}</div><div class="nm">${esc(b.title)}</div><div class="mute small">${b.kind === 'prayer' ? 'at ' + hm(b.at) : b.kind === 'work' ? hm(b.core[0]) + '–' + (b.core[1] >= 1440 ? '00:00' : hm(b.core[1])) : hm(b.s) + '–' + hm(b.e)}</div></div>` : `<div class="card"><div class="lbl">${lbl}</div><div class="nm">Nothing planned</div></div>`;
  const P = day.prayers; var nextPr = isT ? ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].find(n => P[n] > nm) : null;
  const cds = D.deadlines.filter(d => !d.done).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6)
    .map(d => { const n = Math.round((parseYmd(d.due) - parseYmd(todayK())) / 864e5); return `<div><b>${n}</b><span class="small">${n === 1 ? 'day' : 'days'} · ${esc(d.title)}</span></div>`; }).join('');
  const men = D.mentor.find(m => m.day === k) || (isT ? D.mentor[0] : null);
  const FE = dayFees(dayView);
  const marks = (D.settings.marks || {})[k] || {};
  const MEALS = (D.settings.meals || {})[k] || {}, kcal = +(D.settings.kcal || 2200), w0 = (engineInput().settings.week || {})[dayView.getDay()] || {};
  const mealT = [['breakfast', 'Breakfast', 0.25], ['snack1', 'Snack', 0.1], ['lunch', 'Lunch', 0.3], ['snack2', 'Snack', 0.1], ['dinner', 'Dinner', 0.2], ['snack3', 'Snack', 0.05]];
  const wakeM = toMin(engineInput().settings.wake || '06:30'), mt = [wakeM + 30, 630, w0.on && toMin(w0.start || '08:00') < 600 ? 750 : 780, 960, 1140, 1260];
  const mealItems = mealT.map(([id, nm, f], i) => ({ s: mt[i], e: mt[i] + 20, kind: 'meal', title: nm, meal: id, kcal: Math.round(kcal * f / 10) * 10 }));
  const tkey = b => b.kind === 'sleep' && b.s === 0 ? b.e : b.kind === 'prayer' || b.kind === 'verses' || b.kind === 'wird' || b.kind === 'pcards' ? b.at : b.kind === 'work' ? b.core[0] : b.s;
  const rows = [...day.all.flatMap(b => b.kind === 'prayer' && PRN.includes(b.title) ? [{ ...b, kind: 'verses', title: `R1 + R2 verses · before ${b.title}`, vfor: b.title }, ...(b.title === 'Fajr' || b.title === 'Isha' ? [{ ...b, kind: 'wird', title: `Wird · ${b.title === 'Fajr' ? 'morning' : 'evening'} (الورد)`, wfor: b.title }] : []), b, { ...b, kind: 'pcards', at: b.at + 15, title: `Education after ${b.title}`, pfor: b.title }] : [b]), ...mealItems].sort((a, b) => tkey(a) - tkey(b)).map(b => {
    let t = hm(b.s), sub = hm(b.e), title = iconFor(b) + ' ' + esc(b.title), meta = '', acts = '', cls = 'k-' + b.kind, st = '';
    if (b.kind === 'sleep') { if (b.s === 0) { t = hm(b.e); sub = ''; title = '⏰ Wake'; acts = `<button class="${marks.wake ? 'on' : 'pri'}" data-mark="wake">${marks.wake ? '✓ Up' : 'Done'}</button>`; if (marks.wake) cls += ' done'; } else { sub = ''; title = '🌙 Wind down and sleep'; } }
    let extra = '';
    if(b.kind==='pcards'&&hasActiveStudy()){title='📚 Study books';t=hm(b.at);sub='';extra=prayerStudyHTML(k,b.pfor);meta=extra?'Assigned reading':'No active book pages for this prayer';}
    else if (b.kind === 'pcards') { const pi = PRN.indexOf(b.pfor), key = `${k}|pc${pi}`, CS = D.settings.cardSets || {}; t = hm(b.at); sub = '';
      let set = CS[key]; const T = isT ? dayTarget() : null;
      const pending = Object.entries(CS).filter(([x]) => x.startsWith(k + '|pc')).reduce((a, [, v]) => a + v.ids.filter(id => !v.ans[id] && !answeredOn(id, k)).length, 0);
      const later = PRN.filter(n2 => !CS[`${k}|pc${PRN.indexOf(n2)}`]).length || 1, nEst = 3; // fixed: 3 clinical questions + 1 basics reading after every prayer
      if (!set && isT && T && at(dayView, b.at) <= Date.now() + 3600e3) { const n = nEst; // made when the prayer is due (or within the hour), so extra work earlier shrinks it
        if (n > 0) { const used = Object.entries(CS).filter(([x]) => x.startsWith(k)).flatMap(([, v]) => v.ids), cs = todayCards('clin', 3, used), usedR = Object.entries(CS).filter(([x]) => x.startsWith(k)).map(([, v]) => v.rd).filter(Boolean), rd = nextReading(usedR); if (cs.length) { set = { ids: cs.map(c => String(c.id)), ans: {}, ...(rd ? { rd: String(rd.id) } : {}) }; D.settings.cardSets = { ...CS, [key]: set }; setTimeout(() => saveSettings({ cardSets: D.settings.cardSets }), 0); } } }
      if (set && !set.rd && isT) { const usedR = Object.entries(CS).filter(([x]) => x.startsWith(k)).map(([, v]) => v.rd).filter(Boolean), rd = nextReading(usedR); if (rd) { set = { ...set, rd: String(rd.id) }; D.settings.cardSets = { ...(D.settings.cardSets || {}), [key]: set }; setTimeout(() => saveSettings({ cardSets: D.settings.cardSets }), 0); } } // sets made before 20 Dec get their reading too
      if (set) { const items = set.ids.map(getCard).filter(Boolean), A2 = Object.fromEntries(set.ids.map(id => [id, set.ans[id] || answeredOn(id, k)]).filter(([, v]) => v)), nA = Object.keys(A2).length, rdIt = set.rd ? getCard(set.rd) : null, rdOk = rdIt ? isReadDone(rdIt.id) : true;
        if (nA >= set.ids.length && rdOk) cls += ' done'; meta = `${nA}/${set.ids.length} answered${rdIt ? ` · reading ${rdOk ? '✓' : 'to do'}` : ''} · today ${Object.entries(CS).filter(([x]) => x.startsWith(k + '|pc')).reduce((s2, [, v]) => s2 + v.ids.filter(id => v.ans[id] || answeredOn(id, k)).length, 0)}/15`;
        extra = `<details class="tdx" data-grp="cards" data-tdk="pc${pi}"${window.TDO?.['pc' + pi] ? ' open' : ''}><summary>${nA}/${set.ids.length} answered · answer here</summary><div class="cs-top"><button type="button" class="ghost" data-cs="-1" aria-label="Previous card">‹ Prev</button><span class="cs-pos small mute">Card 1 of ${items.length}</span><button type="button" class="ghost" data-cs="1" aria-label="Next card">Next ›</button></div><div class="cs-sticky"><button type="button" class="cs-side cs-l" data-cs="-1" aria-label="Previous card">‹</button><button type="button" class="cs-side cs-r" data-cs="1" aria-label="Next card">›</button></div><div class="csw" data-k="c${key}">${items.map((it, ci) => `<div class="csw-p" data-pl="Card ${ci + 1} of ${items.length}">${cardInline(it, key, set.ans[it.id]?.i ?? (A2[it.id] ? -1 : undefined))}<div class="cx-plus"><button type="button" class="cx-pb" data-cxp="${esc(it.id)}" aria-label="Add a note, link or search to this card" title="Add a note, link or search">${(D.settings.cnotes || {})[it.id]?.length ? '＋ ' + (D.settings.cnotes || {})[it.id].length : '＋'}</button></div><div class="cx-box" hidden>${cardExtras(it, ci + 1)}</div></div>`).join('')}${rdIt ? `<div class="csw-p" data-pl="Reading">${readingHTML(rdIt)}</div>` : ''}</div><div class="qsw-dots csw-dots" aria-hidden="true">${items.map(() => '<i class="q"></i>').join('')}${rdIt ? '<i class="q"></i>' : ''}<span>use ‹ › or swipe</span></div><button class="tgl tgl-b" data-tdclose="pc${pi}" aria-label="Close these cards">▴ Close cards</button></details>`; }
      else meta = isT ? (T && !T.left ? "Today's target met ✓ (extra cards are in Education)" : `about ${nEst} card${nEst === 1 ? '' : 's'}, set when the prayer is due`) : '3+ cards, chosen on the day'; }
    if (b.kind === 'meal') { const m = MEALS[b.meal] || {}; meta = `about ${b.kcal} kcal of ${kcal} today`; if (m.done) cls += ' done';
      const mine = true, opts = myMeals(b.meal) /* only foods Mo actually buys (Medina / Eurospar) */, sg = opts.length ? opts[(doy(dayView) + (m.sug || 0)) % opts.length] : null;
      extra = (sg ? `<div class="meal-sg small"><b>Suggestion:</b> ${esc(sg.name)} · ${sg.kcal} kcal · ${Math.round(sg.protein_g)} g protein · ${sg.prep_min} min${sg.portable ? ' · portable' : ''} <button class="ghost" data-mealnext="${b.meal}">Another</button><details><summary>Ingredients</summary>${esc((sg.ingredients || []).join(', '))}${sg.note ? `<br><span class="mute">${esc(sg.note)}</span>` : ''}</details></div>` : '') + (MYF ? `<details class="meal-add small"><summary>Add from my foods${m.kc ? ` · logged <b>${m.kc} kcal</b>, ${Math.round(m.pr || 0)} g protein` : ''}</summary>${MYF.foods.map(f => `<button class="chip" data-mealadd="${b.meal}|${f.id}" title="${esc(f.unit)} · ${f.kcal} kcal">${esc(f.name)} <span class="mute">${f.kcal}</span></button>`).join('')}${m.kc ? `<button class="ghost" data-mealclr="${b.meal}">Clear log</button>` : ''}</details>` : '') + `<div class="meal-in"><input data-meal="${b.meal}" value="${esc(m.text || '')}" placeholder="What I ate (optional)" aria-label="What I ate at ${b.title}"></div>`;
      acts = `<button class="${m.done ? 'on' : 'pri'}" data-mealdone="${b.meal}">${m.done ? '✓ Eaten' : 'Done'}</button>`; }
    if (b.kind === 'verses') { const pi = PRN.indexOf(b.vfor); t = hm(b.at); sub = ''; meta = `Read before ${b.vfor}; read them again in the prayer if you wish`;
      extra = prayerVerses(dayView, b.vfor, isT ? b.vfor === nextPr : b.vfor === 'Fajr');
      const T = (() => { try { return threadFor(dayView).filter(x => x.p === pi); } catch (e) { return []; } })(), allR = T.length && T.every(x => x.st === 'read' || x.u == null);
      if (allR) cls += ' done';
      acts = allR ? '<span class="small mute">Read ✓</span>' : (isT ? `<button class="pri" data-vdone="${pi}">Done (both read)</button>` : ''); }
    if (b.kind === 'wird') { t = hm(b.at); sub = ''; const W = wirdBlock(dayView, b.wfor === 'Fajr' ? 'am' : 'pm', isT ? b.wfor === nextPr : false);
      meta = b.wfor === 'Fajr' ? 'Morning wird: read it after Fajr' : 'Evening wird: read it after Isha'; extra = W.html; if (W.done) cls += ' done'; acts = W.done ? '<span class="small mute">Read ✓</span>' : ''; }
    if (b.kind === 'prayer') { t = hm(b.at); sub = b.title === 'Fajr' && day.prayers.Sunrise ? `☀ ${hm(day.prayers.Sunrise)}` : ''; meta = `Kept free ${hm(b.s)}–${hm(b.e)}${b.title === 'Fajr' && day.prayers.Sunrise ? ` · Fajr ends at Shurooq ${hm(day.prayers.Sunrise)}` : ''}`;
      const pd = prayed(k).includes(b.title), pi = PRN.indexOf(b.title);
      const late = prayed(k).includes('Fajr-late'), vr = (() => { try { return threadFor(dayView).filter(x => x.p === pi && x.st === 'read').length; } catch (e) { return 0; } })();
      const vleft = 2 - vr, over = at(dayView, 1440) <= Date.now();
      const pend = !over ? `${!pd && !(pi === 0 && late) ? `<span class="fee pend" title="Due at midnight only if not logged. Fajr after sunrise: £2.50.">£5 if not prayed</span>` : ''}${vleft > 0 ? `<span class="fee pend" title="£2 for each rak'ah unit still unread at midnight">£${vleft * 2} if verses unread</span>` : ''}` : '';
      if (pi >= 0) acts = `${pend}${feeTag(FE.rows['p' + b.title])}${FE.units[pi] ? `<span class="fee" title="Missed rak'ah verses">£${FE.units[pi]} verses</span>` : ''}<button class="ghost" data-openv="${b.title}" title="Verses for this prayer">Verses ${vr}/2</button>${window.Android?.overlayShow && vr < 2 ? `<button class="ghost" data-ovp="${pi}" title="Show these verses over other apps">📲</button>` : ''}${pi === 0 && !pd ? `<button data-prayed="Fajr-late" class="${late ? 'on' : ''}" title="After sunrise: half the sadaqah">${late ? '✓ Prayed late' : 'Prayed late'}</button>` : ''}${pi === 0 && late ? '' : `<button data-prayed="${b.title}" class="${pd ? 'on' : 'pri'}">${pd ? '✓ Prayed' : 'Prayed'}</button>`}`; }
    if (b.kind === 'work') { t = hm(b.core[0]); sub = b.core[1] >= 1440 ? '00:00' : hm(b.core[1]); meta = b.s < b.core[0] ? `Includes ${engineInput().settings.travel} min travel each way` : '';
      acts = `<button class="${marks.work ? 'on' : 'pri'}" data-mark="work">${marks.work ? '✓ Done' : 'Done'}</button><button class="ghost" data-golp>Log in LLP</button>`; if (marks.work) cls += ' done'; }
    if (b.kind === 'fixed') meta = 'Fixed commitment';
    if (b.kind === 'target') {
      st = slotStatus(k, b) || ''; meta = b.win ? `${areaN(b.dom)} · any time ${hm(b.win[0])}–${hm(b.win[1])}` : `${areaN(b.dom)} · ${b.e - b.s} min`; if (st) cls += ' ' + st;
      const o = openFor(b), tt = D.targets.find(x => x.id === b.tid) || {};
      if (/portfolio pathway/i.test(b.title)) extra = `<div class="small">Log one case in the LLP now. If it taught you something, add a short reflection (what happened · what you learnt · what you'll change). <a href="#anaes">Open LLP</a></div>`;
      if (b.dom === 'quran') { extra = `<div class="small mute">${quranDaySummary(dayView)} · the verses sit under each prayer</div>${quranAdvanceBox()}`; }
      else if (D.settings.revCards && (tt.slot_type === 'cards' || tt.source_id || /anaes|icu|card/i.test(b.title))) { const dk = /icu/i.test(b.title) ? 'icu' : /anaes/i.test(b.title) ? 'anaes' : 'all', key = `${k}|${b.tid}|${b.s0 ?? b.s}`, CS = D.settings.cardSets || {};
        let set = CS[key];
        if (!set) { const used = Object.entries(CS).filter(([x]) => x.startsWith(k)).flatMap(([, v]) => v.ids), cs = todayCards(dk, CARDS_PER, used); if (cs.length) { set = { ids: cs.map(c => String(c.id)), ans: {} }; D.settings.cardSets = { ...CS, [key]: set }; saveSettings({ cardSets: D.settings.cardSets }); } }
        if (set && !set.rd && isT) { const usedR = Object.entries(CS).filter(([x]) => x.startsWith(k)).map(([, v]) => v.rd).filter(Boolean), rd = nextReading(usedR); if (rd) { set = { ...set, rd: String(rd.id) }; D.settings.cardSets = { ...(D.settings.cardSets || {}), [key]: set }; setTimeout(() => saveSettings({ cardSets: D.settings.cardSets }), 0); } } // sets made before 20 Dec get their reading too
      if (set) { const items = set.ids.map(getCard).filter(Boolean), A = Object.fromEntries(set.ids.map(id => [id, set.ans[id] || answeredOn(id, k)]).filter(([, v]) => v)), nA = Object.keys(A).length, nC = Object.values(A).filter(v => v.ok).length;
          if (nA >= set.ids.length && !slotStatus(k, b) && !b._auto) { b._auto = 1; const st0 = new Date(dayView); st0.setMinutes(b.s); setTimeout(() => upsert('sessions', { day: k, target_id: b.tid, slot_min: b.s, minutes: b.e - b.s, title: b.title, status: 'done', planned_start: st0.toISOString() }), 0); }
          meta += ` · cards ${nA}/${set.ids.length}${nA ? ` (${nC} right)` : ''}`;
          extra = `<details class="tdx" data-grp="cards" data-tdk="c${b.s}"${(window.TDO?.['c' + b.s] ?? cur === b) ? ' open' : ''}><summary>${nA}/${set.ids.length} answered · answer here</summary>${items.map(it => cardInline(it, key, set.ans[it.id]?.i ?? (A[it.id] ? -1 : undefined))).join('')}<button class="tgl tgl-b" data-tdclose="c${b.s}" aria-label="Close these cards">▴ Close cards</button></details>`; } }
      const fv = FE.rows['t' + b.tid + b.s], fk = feeKind(b), pot = fk && !fv && slotStatus(k, b) !== 'done' && at(dayView, 1440) > Date.now() ? `<span class="fee pend" title="Due at midnight only if not done">£${FEE[fk]} if not done</span>` : '';
      acts = st ? `${feeTag(fv)}${st === 'skipped' ? pot : ''}<span class="small mute">${st === 'done' ? 'Done ✓' : 'Skipped'}</span><button class="ghost" data-undo="${b.tid}|${b.s}">Undo</button>`
        : (o ? `<a href="${o[0]}"><button class="ghost" tabindex="-1">${o[1]}</button></a>` : '') + feeTag(fv) + pot + `<span class="mvud"><button class="ghost" data-mvup="${b.tid}|${b.s0 ?? b.s}" aria-label="Move ${title} earlier" title="Swap with the session above">▲</button><button class="ghost" data-mvdn="${b.tid}|${b.s0 ?? b.s}" aria-label="Move ${title} later" title="Swap with the session below">▼</button></span><button class="ghost" data-mvbtn aria-label="Set a time for ${title}" title="Set exact time">⏱</button><input type="time" hidden data-mv="${b.tid}|${b.s0 ?? b.s}" value="${hm(b.s)}" aria-label="New start time"><button class="pri" data-done="${b.tid}|${b.s}|${b.e - b.s}|${esc(b.title)}" aria-label="Mark ${title} done">Done</button><button data-skip="${b.tid}|${b.s}|${b.e - b.s}|${esc(b.title)}" aria-label="Skip ${title}">Skip</button>`;
    }
    if (b.kind === 'prayer' && (prayed(k).includes(b.title) || (b.title === 'Fajr' && prayed(k).includes('Fajr-late')))) cls += ' done';
    if (cur === b) cls += ' cur';
    const rk = 'r' + (b.tid || b.title) + '|' + b.s, col = window.TDO[rk] ?? (/\bdone\b/.test(cls) || st === 'done');
    if (col) cls += ' col';
    const gq = b.kind === 'prayer' || b.kind === 'verses' || b.kind === 'wird' ? 'prayer' : b.kind === 'pcards' || /<details class="tdx" data-grp="cards"/.test(extra || '') ? 'cards' : b.kind === 'meal' ? 'meals' : 'other';
    return `<li data-g="${gq}" class="${cls}" style="${b.kind === 'target' ? '--c:' + areaC(b.dom) : ''}"><div class="t">${t}${sub ? `<small>to ${sub}</small>` : ''}</div><div class="bar"></div><div class="mainc"><div class="nm"><button class="tgl" data-tgl="${esc(rk)}" aria-expanded="${!col}" aria-label="${col ? 'Expand' : 'Minimise'} this session">${col ? '▸' : '▾'}</button>${title}</div>${meta ? `<div class="meta">${esc(meta)}</div>` : ''}${extra}${extra && !col ? `<button class="tgl tgl-b" data-tgl="${esc(rk)}" data-tgscroll="1" aria-label="Minimise this session">▴ Minimise session</button>` : ''}</div><div class="acts">${acts}</div></li>`;
  }).join('');
  const nT = day.items.length, nD = day.items.filter(b => slotStatus(k, b) === 'done').length;
  const dm = doneMap(), ws = weekStart(dayView), wk = {};
  for (let i = 0; i < 7; i++) { const d = dm[ymd(addDays(ws, i))] || {}; for (const t in d) wk[t] = (wk[t] || 0) + d[t]; }
  const meters = D.targets.filter(t => t.active !== false).map(t => { const d = wk[t.id] || 0, pc = Math.min(100, Math.round(d / t.weekly_minutes * 100)); return `<div class="meter" style="--c:${areaC(t.area)}"><div class="top"><span>${esc(t.title)}</span><span class="mute">${d}/${t.weekly_minutes} min</span></div><div class="bg"><div class="fg" style="width:${pc}%"></div></div></div>`; }).join('');
  $('v-today').innerHTML = `
  <div class="dayhead"><button class="arrow" data-day="-1" aria-label="Previous day">‹</button>
    <div class="mid"><h1>${isT ? 'Today' : DAYF[dayView.getDay()]}</h1><div class="mute">${DAYF[dayView.getDay()]} ${dayView.getDate()} ${MON[dayView.getMonth()]} · ${rota.on ? esc(rota.label) + ' ' + rota.start + '–' + rota.end : 'Day off'}</div>${isT ? '' : '<button class="ghost" data-day="0">Back to today</button>'}<button class="ghost" data-wkcopy="today">📋 Copy this week</button></div>
    <button class="arrow" data-day="1" aria-label="Next day">›</button></div>
  ${isT ? `<div class="now" style="margin-top:14px">${card('Now', cur)}${card('Next', next)}</div>` : ''}
  <div class="prs">${['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map(n => `<span class="${n === nextPr ? 'nx' : ''}${n === 'Sunrise' ? ' shq' : ''}">${n === 'Sunrise' ? 'Shurooq' : n} <b>${hm(P[n])}</b></span>`).join('')}</div>
  ${(() => { const sd = isT ? shopDue(D.settings, k) : []; return sd.length ? `<a class="card shopdue" href="#biz/shop">🛒 <b>${sd.length} shopping / bill item${sd.length === 1 ? '' : 's'} due</b> <span class="small mute">${sd.slice(0, 4).map(i => esc(i.name)).join(' · ')}${sd.length > 4 ? ' …' : ''}</span></a>` : ''; })()}
  ${men ? `<div class="card mentor"><h3>Mentor</h3><p>${esc(men.text)}</p></div>` : ''}
  ${cds ? `<div class="cds">${cds}</div>` : ''}
  <div><div class="card"><div class="head"><h2 style="margin:0">${isT ? "Today's sheet" : 'Day sheet'}</h2><span class="tdbar">${selBar()}</span></div>${nT || FE.total ? `<div class="day-progress"><span class="mute small">${nT ? `<b>${nD}/${nT}</b> targets done` : ''}${FE.total ? ` <span class="fee">£${gbp(FE.total)} sadaqah today</span>` : ''}</span>${nT ? `<progress max="${nT}" value="${nD}" aria-label="Daily targets completed"></progress>` : ''}</div>` : ''}<ol class="tl">${rows}</ol></div>
  ${dayBox(k, day, FE)}<div class="card" style="margin-top:16px"><h2 style="margin-top:0">This week</h2>${meters}<p class="small mute">Quran pages read: <b>${D.quranPages}</b> of 604</p><p><b>Sadaqah this week: £${gbp(weekFees(dayView))} due</b>${at(dayView, 1440) > Date.now() ? ` + <b>£${gbp(potential(k, day, (() => { try { return threadFor(dayView); } catch (e) { return []; } })()))}</b> still open today` : ''} <span class="small mute">(cap £${CAP}; pay on Friday). Prayer £5 · rak'ah verses £2 · exercise set, Portfolio, family call £2. A voluntary plan, not a vow.</span></p></div></div>`;
}
document.addEventListener('change', e => { const sd = e.target.closest('[data-shdate]'); if (sd) { const L = shopDate(sd, D.settings); if (L) { D.settings.shop = L; saveSettings({ shop: L }); render(); } return; } });
document.addEventListener('change', e => { const x = e.target.closest('[data-meal]'); if (!x) return; const k2 = ymd(dayView), M = { ...(D.settings.meals || {}) }, m = { ...(M[k2] || {}) }; m[x.dataset.meal] = { ...(m[x.dataset.meal] || {}), text: x.value.trim() }; M[k2] = m; D.settings.meals = M; saveSettings({ meals: M }); });
// ---- Meal suggestions (content/meals.json, 25 halal options per slot by ChatGPT): one per day, "Another" cycles
let MEALDB = null; const mealDB = () => { if (MEALDB === null) { MEALDB = false; fetch('content/meals.json').then(r => r.json()).then(j => { MEALDB = j; render(); }).catch(() => {}); } return MEALDB || null; };
// ---- My own foods (content/myfoods.json): meals built from what's in the kitchen; kcal from pack labels where shown
let MYF = null; const myFoods = () => { if (MYF === null) { MYF = false; fetch('content/myfoods.json').then(r => r.json()).then(j => { MYF = j; render(); }).catch(() => {}); } return MYF || null; };
const myMeals = slot => { const j = myFoods(); if (!j) return []; const F = Object.fromEntries(j.foods.map(f => [f.id, f]));
  return (j.meals[slot] || []).map(m => ({ name: m.name, prep_min: m.prep_min, portable: m.portable, note: m.note, kcal: Math.round(m.parts.reduce((a, [id, q]) => a + (F[id]?.kcal || 0) * q, 0)), protein_g: m.parts.reduce((a, [id, q]) => a + (F[id]?.protein_g || 0) * q, 0), ingredients: m.parts.map(([id, q]) => `${q === 1 ? '' : q + ' × '}${F[id]?.name} (${F[id]?.unit})`) })); };
function renderShopView() { location.replace('#biz/shop'); }
const doy = d => Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
// ---- Copy: everything on the current screen (closed sections opened first), optionally with the page's layout and design
async function copyView(design) {
  const v = document.querySelector('.view.on'); if (!v) return; const shut = [...v.querySelectorAll('details:not([open])')]; shut.forEach(d => d.open = true);
  const cols = [...v.querySelectorAll('.col, .tcol')]; cols.forEach(e => e.classList.add('cpyopen'));
  const head = `LifePlanner ${WEB_V} (published ${WEB_AT}) · screen: ${location.hash.slice(1) || 'today'} · copied ${new Date().toLocaleString('en-GB')}`;
  let txt = head + '\n\n' + v.innerText.replace(/\n{3,}/g, '\n\n');
  if (design) { const cs = getComputedStyle(document.documentElement), vars = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } }).filter(r => r.selectorText === ':root').map(r => r.cssText).join('\n');
    txt += `\n\n===== DESIGN: screen width ${innerWidth}px, theme ${document.documentElement.dataset.theme || 'default'} =====\n${vars}\n\n===== PAGE STRUCTURE (HTML) =====\n${v.outerHTML}`; }
  shut.forEach(d => d.open = false); cols.forEach(e => e.classList.remove('cpyopen'));
  let ok = false; try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {}
  if (!ok) { const ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); }
  toast(ok ? `Copied ${design ? 'page + design' : 'page'} (${Math.round(txt.length / 1000)}k characters): paste it to Claude` : 'Copy failed on this device'); }
document.addEventListener('click', e => {
  const x = e.target.closest('button'); if (!x) return;
  { const L = shopClick(x, D.settings, todayK()); if (L) { D.settings.shop = L; saveSettings({ shop: L }); toast(x.dataset.shadd !== undefined ? 'Added' : 'Updated'); render(); return; } }
  if (x.dataset.wkcopy) { copyStr(weekReport(x.dataset.wkcopy === 'plan' ? weekView : dayView), 'the week report'); return; }
  if (x.dataset.orient) { const v = x.dataset.orient; D.settings.orient = v; saveSettings({ orient: v }); try { window.Android?.setOrientation?.(v); } catch (e) {} toast(v === 'land' ? 'Sideways: locked' : v === 'port' ? 'Upright: locked' : 'Turns with the phone'); render(); return; }
  if (x.dataset.mealsrc !== undefined) { const v2 = (D.settings.mealSrc || 'mine') === 'mine' ? 'ideas' : 'mine'; D.settings.mealSrc = v2; saveSettings({ mealSrc: v2 }); render(); return; }
  if (x.dataset.mealadd || x.dataset.mealclr) { const [slot, fid] = (x.dataset.mealadd || x.dataset.mealclr).split('|'), f = fid && MYF && MYF.foods.find(z => z.id === fid), k2 = ymd(dayView), M = { ...(D.settings.meals || {}) }, mm = { ...(M[k2] || {}) }, cur2 = { ...(mm[slot] || {}) };
    if (f) { cur2.kc = (cur2.kc || 0) + f.kcal; cur2.pr = (cur2.pr || 0) + f.protein_g; cur2.text = (cur2.text ? cur2.text + ', ' : '') + f.name; cur2.done = true; toast(`+${f.kcal} kcal · ${f.name}`); } else { cur2.kc = 0; cur2.pr = 0; }
    mm[slot] = cur2; M[k2] = mm; D.settings.meals = M; saveSettings({ meals: M }); render(); return; }
  if (x.dataset.mealnext) { const k2 = ymd(dayView), M = { ...(D.settings.meals || {}) }, m = { ...(M[k2] || {}) }; m[x.dataset.mealnext] = { ...(m[x.dataset.mealnext] || {}), sug: ((m[x.dataset.mealnext] || {}).sug || 0) + 1 }; M[k2] = m; D.settings.meals = M; saveSettings({ meals: M }); render(); return; }
  if (x.dataset.mealdone) { const k2 = ymd(dayView), M = { ...(D.settings.meals || {}) }, m = { ...(M[k2] || {}) }; m[x.dataset.mealdone] = { ...(m[x.dataset.mealdone] || {}), done: !(m[x.dataset.mealdone] || {}).done }; M[k2] = m; D.settings.meals = M; saveSettings({ meals: M }); render(); return; }
  if (x.dataset.copy) { copyView(x.dataset.copy === 'design'); return; }
  if (x.dataset.mark) { const k2 = ymd(dayView), M = { ...(D.settings.marks || {}) }, m = { ...(M[k2] || {}) }; m[x.dataset.mark] = !m[x.dataset.mark]; M[k2] = m; D.settings.marks = M; saveSettings({ marks: M }); render(); return; }
  if (x.dataset.vdone) { const pi = +x.dataset.vdone; try { threadFor(new Date()).filter(t2 => t2.p === pi && t2.u != null && t2.st !== 'read').forEach(t2 => overlayMark(pi, t2.r)); } catch (e) {} render(); return; }
  if (x.dataset.golp !== undefined) { location.hash = '#anaes'; return; }
  if (x.dataset.tgl) { const key = x.dataset.tgl; window.TDO[key] = !x.closest('li').classList.contains('col'); render();
    if (x.dataset.tgscroll) setTimeout(() => document.querySelector(`[data-tgl="${CSS.escape(key)}"]`)?.closest('li')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30); return; }
  if (x.dataset.tdclose) { const dt = x.closest('details'); if (dt) { dt.open = false; window.TDO[x.dataset.tdclose] = false; dt.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
  if (x.dataset.tct) { const tc = x.closest('.tc'), c = !tc.classList.contains('tcol'); tc.classList.toggle('tcol', c); window.TDO['q' + x.dataset.tct] = c; tc.querySelectorAll('[data-tct]').forEach(b => { b.textContent = c ? '▸' : (b.classList.contains('tct-b') ? '▴' : '▾'); b.setAttribute('aria-expanded', String(!c)); }); if (x.classList.contains('tct-b')) tc.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (x.dataset.day !== undefined) { const n = +x.dataset.day; if (!n) { dayView = new Date(); dayView.setHours(0, 0, 0, 0); } else dayView = addDays(dayView, n); render(); }
  const k = ymd(dayView);
  for (const kind of ['done', 'skip']) if (x.dataset[kind]) {
    const [tid, s, min, ...t] = x.dataset[kind].split('|'); const start = new Date(dayView); start.setMinutes(+s);
    upsert('sessions', { day: k, target_id: tid, slot_min: +s, minutes: +min, title: t.join('|'), status: kind === 'done' ? 'done' : 'skipped', planned_start: start.toISOString() });
    toast(kind === 'done' ? 'Done ✓' : 'Skipped');
  }
  if (x.dataset.prayed) { const pk = { ...(D.settings.prayed || {}) }, L = new Set(pk[k] || []), n = x.dataset.prayed; L.has(n) ? L.delete(n) : L.add(n); pk[k] = [...L]; D.settings.prayed = pk; saveSettings({ prayed: pk }); render(); return; }
  if (x.dataset.openv) { window.TDO[x.dataset.openv] = true; render(); document.querySelector(`.tdx[data-tdk="${x.dataset.openv}"]`)?.scrollIntoView({ block: 'nearest' }); return; }
  if (x.dataset.mvup || x.dataset.mvdn) { const k2 = ymd(dayView), its = dayPlan(dayView).items, i = its.findIndex(bb => `${bb.tid}|${bb.s0 ?? bb.s}` === (x.dataset.mvup || x.dataset.mvdn)), j = i + (x.dataset.mvup ? -1 : 1);
    if (i < 0 || j < 0 || j >= its.length) return; const A = its[i], B = its[j], mv = { ...(D.settings.moves || {}) }, m = { ...(mv[k2] || {}) };
    const lenA = A.e - A.s, lenB = B.e - B.s; if (x.dataset.mvup) { m[`${A.tid}|${A.s0 ?? A.s}`] = B.s; m[`${B.tid}|${B.s0 ?? B.s}`] = B.s + lenA; } else { m[`${B.tid}|${B.s0 ?? B.s}`] = A.s; m[`${A.tid}|${A.s0 ?? A.s}`] = A.s + lenB; }
    mv[k2] = m; D.settings.moves = mv; saveSettings({ moves: mv }); render(); return; }
  if (x.dataset.daysave !== undefined) { const ta = document.getElementById('dayNote'), dn = { ...(D.settings.dayNotes || {}) }; dn[ymd(dayView)] = ta.value; D.settings.dayNotes = dn; saveSettings({ dayNotes: dn }); toast('Saved: Claude reads this before the next day'); return; }
  if (x.dataset.daycopy !== undefined) { const t = document.getElementById('daySum').innerText + '\n\nNotes:\n' + document.getElementById('dayNote').value; navigator.clipboard?.writeText(t); toast('Copied'); return; }
  if (x.dataset.ovall !== undefined || x.dataset.ovp) { quranMeaningReady().catch(() => {}).then(() => {
      const d = dayPlan(dayView), k2 = ymd(dayView), onlyP = x.dataset.ovp ? +x.dataset.ovp : null;
      const cards = overlayVerseCards(dayView, onlyP);
      if (onlyP == null) d.items.filter(b => /revision/i.test(b.title) && slotStatus(k2, b) !== 'done').forEach(b => cards.push(...(revCards(k2, b) || [])));
      if (onlyP == null) d.items.filter(b => feeKind(b) && slotStatus(k2, b) !== 'done').forEach(b => cards.push({ id: `t|${b.tid}|${b.s}|${b.e - b.s}`, kind: 'task', title: `${hm(b.s)} · ${b.title}`, body: /portfolio/i.test(b.title) ? 'Log one case in the LLP; add a short reflection if it taught you something.' : b.title, rtl: false, meaning: null }));
      if (!cards.length) return toast('Nothing left to show today'); window.Android.overlayShow(JSON.stringify(cards)); }); return; }
  if (x.dataset.setpw !== undefined) { const v = $('mePw').value; if (v.length < 8) return toast('At least 8 characters'); setPassword(v).then(({ error }) => toast(error ? 'Could not save: ' + error.message : 'Password saved ✓')); return; }
  if (x.dataset.ovtest) { window.Android.overlayShow(JSON.stringify(TESTS[x.dataset.ovtest]())); return; }
  if (x.dataset.ovtest1) { testQueue.push({ at: Date.now() + 60000, cards: TESTS[x.dataset.ovtest1]() }); scheduleOverlays(true); toast('Pops up in 1 minute: switch app or lock the phone'); return; }
  if (x.dataset.updcheck !== undefined) { const m = $('updMsg'); let r = {}; try { r = JSON.parse(window.Android.checkUpdate()); } catch (e) {}
    if (r.available) { m.innerHTML = 'New version found: installing… (tap Install when Android asks)'; window.Android.updateApp(); const t = setInterval(() => { const st = window.Android.updateStatus?.(); if (st) m.textContent = st; }, 1500); setTimeout(() => clearInterval(t), 120000); }
    else if (r.error) m.innerHTML = `Can't check from inside the app (${esc(r.error)}). <a href="https://github.com/medtechexplained-star/MoPlanner/releases/tag/latest">Open the download page</a>`;
    else m.textContent = `You have the latest Android app ✓${r.published ? ' (built ' + new Date(r.published).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ')' : ''}`; return; }
  if (x.dataset.webcheck !== undefined) { const m = $('webMsg'); m.textContent = 'Checking…';
    fetch('content/version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(v => { m.innerHTML = v.v === WEB_V ? `Latest screens ✓ (${esc(v.v)}, ${esc(v.at)})` : `Newer screens on the server: <b>${esc(v.v)}</b> (${esc(v.at)}). <button class="pri" data-webreload>Reload now</button>`; }).catch(() => { m.textContent = 'Could not reach the server (offline?)'; }); return; }
  if (x.dataset.webreload !== undefined) { (navigator.serviceWorker?.getRegistrations?.() || Promise.resolve([])).then(rs => Promise.all(rs.map(r => r.update()))).finally(() => location.reload()); return; }
  if (x.dataset.lookreset !== undefined) { saveSettings({ look: {} }); D.settings.look = {}; applyLook(); render(); return; }
  if (x.dataset.tdall) { window.TDSEL = new Set(x.dataset.tdall === 'all' ? SELG.map(z => z[0]) : []); applySel(); return; }
  if (x.dataset.tdsel) { const S = new Set(window.TDSEL || []), g = x.dataset.tdsel; S.has(g) ? S.delete(g) : S.add(g); window.TDSEL = S; applySel(); return; }
  if (x.dataset.ovtog !== undefined) { const on = D.settings.ovAuto === false; D.settings.ovAuto = on; saveSettings({ ovAuto: on }); if (!on) { try { window.Android?.overlaySchedule?.('[]'); } catch (e) {} } else scheduleOverlays(true); toast(on ? 'Pop-ups on screen: on' : 'Pop-ups on screen: off'); render(); return; }
  if (x.dataset.rdone && !x.closest('.ed')) { readDone(x.dataset.rdone, !isReadDone(x.dataset.rdone)); render(); return; }
  if (x.dataset.save !== undefined) { x.disabled = true; x.querySelector('span').textContent = 'Saving…'; drainOverlay().catch(() => {}).then(() => saveNow()).then(r => { toast(r.demo ? 'Demo mode: nothing to save' : !r.online ? `Saved on this phone · ${r.left} change${r.left === 1 ? '' : 's'} will upload when you're online` : r.left ? `${r.left} change${r.left === 1 ? '' : 's'} still waiting: tap Save again in a moment` : 'Saved ✓ everything is in the cloud, and the latest is loaded'); x.disabled = false; x.querySelector('span').textContent = 'Save'; render(); }); return; }
  if (x.dataset.mvbtn !== undefined) { const i = x.nextElementSibling; i.hidden = false; i.focus(); i.showPicker?.(); return; }
  if (x.dataset.wird) { toggleWird(dayView, +x.dataset.wird); render(); return; }
  if (x.dataset.tcans) { const [id, i] = x.dataset.tcans.split('|'), set = x.dataset.set, r = answerCard(id, +i), box = x.closest('.tc'); if (!r) return;
    { const tb = x.closest('li')?.querySelector('[data-tgl]'); if (tb) window.TDO[tb.dataset.tgl] = false; const dt = x.closest('details[data-tdk]'); if (dt) window.TDO[dt.dataset.tdk] = true; } // stay open to read the explanation
    const CS = D.settings.cardSets || {};
    if (set && CS[set]) { const st2 = { ...CS[set], ans: { ...CS[set].ans, [id]: { i: +i, ok: r.ok } } }; D.settings.cardSets = { ...CS, [set]: st2 }; saveSettings({ cardSets: D.settings.cardSets });
      const [, tid, s0] = set.split('|'), blk = dayPlan(dayView).items.find(bb => bb.tid === tid && String(bb.s0 ?? bb.s) === s0);
      if (blk && Object.keys(st2.ans).length >= st2.ids.length && !slotStatus(k, blk)) { const start = new Date(dayView); start.setMinutes(blk.s); upsert('sessions', { day: k, target_id: tid, slot_min: blk.s, minutes: blk.e - blk.s, title: blk.title, status: 'done', planned_start: start.toISOString() }); toast(`Session done ✓ ${Object.values(st2.ans).filter(v => v.ok).length}/${st2.ids.length} right`); }
      setTimeout(render, 1200); }
    box.querySelectorAll('.tc-o button').forEach((bb, j) => { bb.disabled = true; bb.classList.toggle('ok', j === r.it.correct); bb.classList.toggle('bad', j === +i && !r.ok); });
    box.querySelector('.tc-a').hidden = false; return; }
  if (x.dataset.undo) { const [tid, s] = x.dataset.undo.split('|'); remove('sessions', { day: k, target_id: tid, slot_min: +s }); }
});

// ---------- Quran / Learn: the diary pages, for now ----------
const EMBED_CSS = 'header.top,nav.appnav,.lpstrip,a#back{display:none!important}';
function frame(sec, src) {
  let f = sec.querySelector('iframe');
  if (!f) { f = document.createElement('iframe'); f.title = sec.id; sec.appendChild(f); f.addEventListener('load', () => { try { const st = f.contentDocument.createElement('style'); st.textContent = EMBED_CSS; f.contentDocument.head.appendChild(st); } catch (e) {} }); }
  if (f.dataset.src !== src) { f.dataset.src = src; f.src = src; }
}
let qBound = false;
function renderQuran() { const el = $('v-quran'); if (!qBound) { bindQuran(el, renderQuran); qBound = true; } drawQuran(el).catch(e => console.error(e)); }
let bBound = false;
function renderBooksView() { const el = $('v-books'); if (!bBound) { bindBooks(el, bookState, renderBooksView); bBound = true; } renderBooks(el, bookState).catch(e => console.error(e)); }
function renderAnaes() {
  const s = $('v-anaes');
  let bar = s.querySelector('.subtabs'); if (!bar) { bar = document.createElement('div'); bar.className = 'subtabs'; s.prepend(bar); }
  const tpl = location.hash === '#anaes/tpl', src = tpl ? 'llp/templates.html' : 'llp/index.html';
  bar.innerHTML = `<button data-antab="llp" class="${tpl ? '' : 'on'}">LLP logbook</button><button data-antab="tpl" class="${tpl ? 'on' : ''}">Templates</button><a class="small" href="${src}" target="_blank" rel="noopener" style="margin-left:auto;align-self:center;white-space:nowrap">Open in own window ↗</a>`;
  if (!bar.dataset.bound) { bar.dataset.bound = '1'; bar.addEventListener('click', e => { const b = e.target.closest('[data-antab]'); if (b) location.hash = 'anaes/' + b.dataset.antab; }); }
  frame(s, src);
}
let bizBound = false;
function renderBiz() {
  const s = $('v-biz'), tab = ['online', 'fin'].includes(location.hash.split('/')[1]) ? location.hash.split('/')[1] : 'shop', links = (D.settings.biz || {}).links || [];
  if (!bizBound) { s.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.bt) location.hash = 'biz/' + b.dataset.bt;
      if (b.dataset.badd !== undefined) { const u = s.querySelector('#bizUrl').value.trim(), n = s.querySelector('#bizNote').value.trim(); if (!u && !n) return; saveSettings({ biz: { ...(D.settings.biz || {}), links: [...links, { u, n, d: new Date().toISOString().slice(0, 10) }] } }); }
      if (b.dataset.bdel) { const l = links.slice(); l.splice(+b.dataset.bdel, 1); saveSettings({ biz: { ...(D.settings.biz || {}), links: l } }); } });
    bizBound = true; }
  const fin = `<div class="card" style="padding:18px"><h2>Finance</h2>
    <p>Planned: your holdings and performance in one place, with Claude's insights on news, concentration and halal screening (Zoya / MSCI Islamic).</p>
    <ul><li><b>IBKR</b>: can connect through Interactive Brokers' read-only reporting (Flex Queries), or the IBKR connector in Claude chats.</li>
    <li><b>Revolut</b>: has no public investment API, so holdings come from a monthly statement export (CSV/PDF) dropped into your Clauder folder.</li></ul>
    <p class="small mute">Insights only, not financial advice. The app will never place trades; buying and selling stays with you in the broker's own app.</p>
    <div class="row"><a class="btn" href="https://www.interactivebrokers.co.uk/sso/Login" target="_blank" rel="noopener">Open IBKR ↗</a><a class="btn" href="https://app.revolut.com" target="_blank" rel="noopener">Open Revolut ↗</a></div></div>`;
  const online = `<div class="card" style="padding:18px"><h2>Online business</h2>
    <p>Planned: a workspace to plan, launch and run an online business with AI agents: idea, market research, offer, site, content and sales, with tasks feeding your Plan.</p>
    <h3>Videos, links and notes</h3>
    <div class="row"><input id="bizUrl" placeholder="Paste a video or web link" style="flex:2;min-width:200px"><input id="bizNote" placeholder="Note (optional)" style="flex:2;min-width:160px"><button class="pri" data-badd>Add</button></div>
    <div class="ed-list">${links.map((l, i) => `<div class="ed-li"><span>${l.u ? `<a href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.u)}</a>` : ''}<span class="small mute">${esc(l.n || '')} · ${l.d}</span></span><button class="ghost" data-bdel="${i}" aria-label="Remove">✕</button></div>`).join('') || '<p class="mute small">Nothing saved yet.</p>'}</div></div>`;
  s.innerHTML = `<div class="ed-body"><div class="ed-chips"><button class="chip g-reading ${tab === 'shop' ? 'on' : ''}" data-bt="shop">🛒 Shopping &amp; bills</button><button class="chip g-humanities ${tab === 'fin' ? 'on' : ''}" data-bt="fin">Finance</button><button class="chip g-explore ${tab === 'online' ? 'on' : ''}" data-bt="online">Online business</button></div>${tab === 'shop' ? `<div id="v-shop">${renderShop(D.settings, todayK())}</div>` : tab === 'fin' ? fin : online}</div>`;
}
let eduBound = false; const edu = { tab: 'study', day: 0, book: null };
const EDU_TABS = [['study','Study library','reading'],['masterpass','MasterPass','reading'],['replay','Replay','reading'],['all', 'All cards', 'medicine'], ['anaes', 'Anaesthesia', 'medicine'], ['icu', 'ICU', 'medicine'], ['mc', 'Curriculum', 'medicine'], ['read', "Today's reading", 'reading'],
  ...SUBJECTS.map(([k, n, g]) => [k, n, g]), ['fun', 'Explore', 'explore']];
function renderEdu() {
  const s = $('v-edu');
  if (!eduBound) { s.innerHTML = '<div class="ed-chips" role="tablist"></div><div class="ed-body"></div>';
    s.querySelector('.ed-chips').onclick = e => { const b = e.target.closest('[data-et]'); if (b) { edu.tab = b.dataset.et; edu.book = null; location.hash = 'edu/' + edu.tab; } };
    const body = s.querySelector('.ed-body'); bindCards(body, renderEdu); bindBooks(body, edu, renderEdu); eduBound = true; }
  const h = location.hash.split('/')[1]; if(!h)edu.tab='study';else if(h==='studyreader'||EDU_TABS.some(t => t[0] === h)) edu.tab = h;
  const tabButton=([k,n,g])=>`<button data-et="${k}" class="chip g-${g} ${edu.tab===k?'on':''}">${n}</button>`;s.querySelector('.ed-chips').innerHTML=tabButton(EDU_TABS[0])+'<details '+(!['study','studyreader'].includes(edu.tab)?'open':'')+'><summary>Other education tools</summary><div class="row">'+EDU_TABS.slice(1).map(tabButton).join('')+'</div></details>';
  const body = s.querySelector('.ed-body');
  if(edu.tab==='study'){mountStudyLibrary(body,studyContext());return;}
  if(edu.tab==='studyreader'){const parts=location.hash.split('/');let id;try{id=decodeURIComponent(parts[2]||'')}catch(e){id=''}const page=Number(parts[3]);if(/^[-a-zA-Z0-9]+$/.test(id)&&Number.isInteger(page)&&page>=1&&page<=10000)mountStudyReader(body,id,page);else body.innerHTML='<a href="#edu/study">Open study library</a>';return;}
  if (['all', 'anaes', 'icu', 'mc'].includes(edu.tab)) { setDeck(edu.tab); renderCards(body); return; }
  if (edu.tab === 'fun') { body.innerHTML = `<div class="card" style="padding:18px"><h2>Explore</h2><p class="mute">Coming later: hand-picked YouTube playlists and shorts, interesting websites, and brain games for when you have a spare moment. Use 📌 Note in the 💬 assistant to suggest things you'd like here.</p></div>`; return; }
  if(edu.tab==='replay'){const raw=Number(location.hash.split('/')[2]),page=Number.isInteger(raw)&&raw>=1&&raw<=60?raw:(mpBook?studyPlan(mpBook,D.settings,todayK()).next||1:1);const src='content/books/reading-replay.html#'+page;let frame=body.querySelector('#rp-frame');if(!frame||frame.getAttribute('src')!==src)body.innerHTML='<p id="rp-head"></p><iframe id="rp-frame" title="MasterPass reading and replay" src="'+src+'" sandbox="allow-scripts allow-same-origin" style="width:100%;height:1700px;border:0;border-radius:12px"></iframe>';body.querySelector('#rp-head').innerHTML='<a href="#edu/masterpass">← Study schedule</a> · '+(mpBook&&studyPlan(mpBook,D.settings,todayK()).next===page?'<button data-mpdone="'+page+'">Mark page '+page+' read</button>':'');return;}
  if(edu.tab==='masterpass'){body.innerHTML=mpPanel(true);return;}
  const subj = SUBJECTS.find(x => x[0] === edu.tab);
  renderBooks(body, subj ? { areas: subj[3], book: edu.book, subjName: subj[1] } : edu).catch(e => console.error(e));
}

// ---------- Plan ----------
function renderPlan() {
  const days = weekPlan(weekView), ws = weekStart(weekView), tk = todayK();
  const wk = days.map(d => {
    const r = engineInput().settings.week[d.date.getDay()];
    const its = d.all.filter(b => b.kind === 'target' || b.kind === 'fixed').map(b => { const st = b.kind === 'target' ? slotStatus(d.key, b) : ''; return `<div class="it ${st || ''}" style="--c:${b.kind === 'target' ? areaC(b.dom) : '#a16207'}">${hm(b.s)} ${esc(b.title)}</div>`; }).join('');
    return `<div class="d ${d.key === tk ? 'today' : ''}"><h3>${DAYN[d.date.getDay()]} ${d.date.getDate()}</h3><div class="w">${r.on ? esc(r.label) + ' ' + r.start + '–' + r.end : 'Off'}</div>${its || '<span class="mute">Free</span>'}</div>`;
  }).join('');
  const opt = (v, list) => list.map(([k, n]) => `<option value="${k}" ${String(v) === String(k) ? 'selected' : ''}>${n}</option>`).join('');
  const areaOpts = Object.entries(AREAS).map(([k, v]) => [k, v[0]]);
  const tg = D.targets.slice().sort((a, b) => (a.priority || 3) - (b.priority || 3) || a.title.localeCompare(b.title)).map(t => `<tr data-t="targets" data-id="${t.id}">
    <td><input type="checkbox" data-f="active" ${t.active !== false ? 'checked' : ''} aria-label="On"></td><td><input data-f="title" value="${esc(t.title)}"></td>
    <td><select data-f="area">${opt(t.area, areaOpts)}</select></td><td><input type="number" min="0" step="10" data-f="weekly_minutes" value="${t.weekly_minutes}" style="width:80px"></td>
    <td><input type="number" min="5" step="5" data-f="session_minutes" value="${t.session_minutes}" style="width:70px"></td>
    <td><select data-f="preferred">${opt(t.preferred, [['any', 'Any'], ['am', 'Morning'], ['mid', 'Afternoon (12–5)'], ['pm', 'Afternoon/evening'], ['eve', 'Evening (5–8)'], ['late', 'Late (after 8, with Isha)']])}</select></td>
    <td><select data-f="priority">${opt(t.priority, [[1, '1 top'], [2, '2'], [3, '3'], [4, '4'], [5, '5 low']])}</select></td>
    <td><input type="checkbox" data-f="daily" ${t.daily ? 'checked' : ''} aria-label="Daily"></td><td><button class="ghost" data-del="targets|${t.id}" aria-label="Delete">✕</button></td></tr>`).join('');
  const ov = D.settings.dayOverrides || {};
  const rota = [1, 2, 3, 4, 5, 6, 0].map(i => { const r = D.rota.find(x => x.weekday === i) || { weekday: i }; const o = ov[i] || {}; return `<tr data-t="rota" data-id="${r.id || ''}" data-wd="${i}">
    <td><b>${DAYF[i]}</b></td><td><input type="checkbox" data-f="on_duty" ${r.on_duty ? 'checked' : ''} aria-label="Working"></td>
    <td><input type="time" data-f="start_time" value="${(r.start_time || '08:00').slice(0, 5)}"></td><td><input type="time" data-f="end_time" value="${(r.end_time || '18:00').slice(0, 5)}"></td>
    <td><input data-f="label" value="${esc(r.label || '')}"></td><td><input type="time" data-o="wake" value="${o.wake || ''}"></td><td><input type="time" data-o="sleep" value="${o.sleep || ''}"></td></tr>`; }).join('');
  const fx = D.commitments.slice().sort((a, b) => (a.weekdays[0] ?? 9) - (b.weekdays[0] ?? 9) || String(a.start_time).localeCompare(b.start_time)).map(c => `<tr data-t="commitments" data-id="${c.id}"${c.active === false ? ' class="off"' : ''}>
    <td><input type="checkbox" data-f="active" ${c.active !== false ? 'checked' : ''} aria-label="On"></td><td><input data-f="title" value="${esc(c.title)}"></td><td><div class="days">${[1, 2, 3, 4, 5, 6, 0].map(i => `<label>${DAYN[i][0]}<input type="checkbox" data-wdx="${i}" ${(c.weekdays || []).includes(i) ? 'checked' : ''} aria-label="${DAYF[i]}"></label>`).join('')}</div></td>
    <td><input type="time" data-f="start_time" value="${String(c.start_time).slice(0, 5)}"></td><td><input type="time" data-f="end_time" value="${String(c.end_time).slice(0, 5)}"></td><td><button class="ghost" data-del="commitments|${c.id}" aria-label="Delete">✕</button></td></tr>`).join('');
  const dl = D.deadlines.slice().sort((a, b) => a.due.localeCompare(b.due)).map(d => `<tr data-t="deadlines" data-id="${d.id}"><td><input type="checkbox" data-f="done" ${d.done ? 'checked' : ''} aria-label="Done"></td><td><input data-f="title" value="${esc(d.title)}"></td><td><input type="date" data-f="due" value="${d.due}"></td><td><button class="ghost" data-del="deadlines|${d.id}" aria-label="Delete">✕</button></td></tr>`).join('');
  $('v-plan').innerHTML = `<div class="head"><div><h1>Plan</h1><div class="mute">Week of ${ws.getDate()} ${MON[ws.getMonth()]}</div></div><div class="daynav"><button data-wk="-7" aria-label="Previous week">‹</button><button data-wk="0">This week</button><button data-wk="7" aria-label="Next week">›</button><button class="ghost" data-wkcopy="plan">📋 Copy week</button></div></div>
  <div class="week" style="margin-top:14px">${wk}</div>
  <h2>Deadlines and countdowns</h2><div class="card scroll"><table class="ed"><thead><tr><th>Done</th><th>Title</th><th>Date</th><th></th></tr></thead><tbody>${dl}</tbody></table><button data-add="deadlines" style="margin-top:8px">Add deadline</button></div>
  <h2>Weekly targets</h2><p class="small mute">Minutes per week. Daily targets get one session every day; the rest are spread over the days left in the week.</p>
  <div class="card scroll"><table class="ed"><thead><tr><th>On</th><th>Target</th><th>Area</th><th>Min/week</th><th>Session</th><th>Time</th><th>Priority</th><th>Daily</th><th></th></tr></thead><tbody>${tg}</tbody></table><button data-add="targets" style="margin-top:8px">Add target</button></div>
  <h2>Working week (rota)</h2><p class="small mute">Travel time is blocked either side of each shift. Leave wake/sleep blank to use the defaults in Me.</p>
  <div class="card scroll"><table class="ed"><thead><tr><th>Day</th><th>Working</th><th>Start</th><th>End</th><th>Label</th><th>Wake</th><th>Sleep</th></tr></thead><tbody>${rota}</tbody></table></div>
  <h2>Fixed commitments</h2><p class="small mute">Only ticked (On) ones appear on Today. They never get side-pane buttons.</p><div class="card scroll"><table class="ed"><thead><tr><th>On</th><th>Title</th><th>Days</th><th>Start</th><th>End</th><th></th></tr></thead><tbody>${fx}</tbody></table><button data-add="commitments" style="margin-top:8px">Add commitment</button></div>`;
}
$('v-plan').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.wk !== undefined) { weekView = +b.dataset.wk ? addDays(weekView, +b.dataset.wk) : new Date(); render(); }
  if (b.dataset.add === 'targets') upsert('targets', { title: 'New target', area: 'study', weekly_minutes: 60, session_minutes: 30, preferred: 'any', priority: 3, daily: false, active: true });
  if (b.dataset.add === 'commitments') upsert('commitments', { title: 'New commitment', weekdays: [], start_time: '12:00', end_time: '12:30', active: true });
  if (b.dataset.add === 'deadlines') upsert('deadlines', { title: 'New deadline', due: ymd(addDays(new Date(), 30)), done: false });
  if (b.dataset.del) { const [t, id] = b.dataset.del.split('|'); if (confirm('Delete this row?')) remove(t, { id }); }
});
$('v-plan').addEventListener('change', e => {
  const el = e.target, tr = el.closest('tr[data-t]'); if (!tr) return;
  const t = tr.dataset.t, val = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value;
  if (el.dataset.o) { const ov = JSON.parse(JSON.stringify(D.settings.dayOverrides || {})); (ov[tr.dataset.wd] ||= {})[el.dataset.o] = val || undefined; saveSettings({ dayOverrides: ov }); return; }
  if (t === 'rota') { const cur = D.rota.find(x => x.weekday === +tr.dataset.wd) || { weekday: +tr.dataset.wd, on_duty: false }; upsert('rota', { ...cur, [el.dataset.f]: val }); return; }
  const row = D[t].find(x => x.id === tr.dataset.id); if (!row) return;
  if (el.dataset.wdx !== undefined) { const days = [...tr.querySelectorAll('[data-wdx]')].filter(c => c.checked).map(c => +c.dataset.wdx); upsert(t, { ...row, weekdays: days }); return; }
  upsert(t, { ...row, [el.dataset.f]: el.dataset.f === 'priority' ? +val : val });
});

// ---------- Me ----------
let installEvt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (view === 'me') render(); });
function renderMe() {
  const s = { ...engineInput().settings }, standalone = matchMedia('(display-mode: standalone)').matches;
  const f = (k, lbl, type = 'time', extra = '') => `<label>${lbl}<input type="${type}" data-s="${k}" value="${s[k]}" ${extra}></label>`;
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const ap = D.settings.look || {}, upd = window.Android?.checkUpdate;
  const OR = D.settings.orient || 'auto';
  $('v-me').innerHTML = `<h1>Profile</h1>
  ${(() => { let L = []; try { L = JSON.parse(localStorage.getItem('lp_ovlog') || '[]'); } catch (e) {} const nm = id => { const [t, a2, b2] = id.split('|'); return t === 'p' ? 'Prayed ' + a2 : t === 'v' ? `Verses (prayer ${+a2 + 1}, rak'ah ${+b2 + 1}) read` : t === 'q' ? 'Card answered' : t === 'r' ? 'Reading done' : t === 't' ? 'Session done' : t === 'x' ? 'Test card' : id; };
    return `<details class="card" style="margin:10px 0"><summary><b>Pop-up taps received on this device</b> <span class="small mute">${L.length ? 'last ' + new Date(L[L.length - 1][0]).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'none yet'}</span></summary><p class="small mute">Every Done (or Snooze) tapped on a pop-up is listed here once it reaches the screens and is saved to your account.</p><ol class="small">${L.slice().reverse().slice(0, 20).map(([t, ev, id, ok]) => `<li>${new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${esc(ev)} · ${esc(nm(id))}${ok === 'ok' ? ' ✓' : ok === 'error' ? ' ⚠ not saved' : ''}</li>`).join('')}</ol></details>`; })()}
  ${window.Android?.isDesktop ? '' : `<div class="card" style="margin:10px 0"><h3 style="margin-top:0">Screen direction</h3><div class="qsw-a">${[['auto', 'Turn with the phone'], ['land', 'Always sideways (landscape)'], ['port', 'Always upright (portrait)']].map(([k, l]) => `<button data-orient="${k}" class="${OR === k ? 'pri' : ''}" aria-pressed="${OR === k}">${OR === k ? '✓ ' : ''}${l}</button>`).join('')}</div>
  <p class="small mute" style="margin:6px 0 0">${window.Android?.setOrientation ? 'Sideways turns both ways and keeps the top at the top. It stays like this every time the app opens.' : 'Locking the direction works in the phone app from v1.0.27; in a browser the page follows the screen.'}</p></div>`}
  <div class="card" style="margin:10px 0"><h3 style="margin-top:0">Version</h3><p style="margin:4px 0">${(() => { let v = ''; try { v = window.Android?.appVersion?.() || ''; } catch (e) {} return v ? `${window.Android?.isDesktop ? 'Desktop app' : 'Phone app'}: <b>LifePlanner ${esc(v)}</b><br>` : (window.Android ? 'Phone app: an older build (before v1.0.25): download the latest from Releases<br>' : ''); })()}Screens running: <b>${WEB_V}</b> · published ${WEB_AT}</p><p class="small mute" style="margin:4px 0">The phone app shows these screens from the website, so a new screens version arrives without a new download. Only a new phone-app number needs a fresh APK.</p><button data-webcheck>Check for newer screens</button> <span id="webMsg" class="small"></span></div>
  ${upd ? `<div class="card" style="margin:10px 0"><h3 style="margin-top:0">App update</h3><p class="small mute">The screens update by themselves. This installs a new version of the Android app itself (needed for pop-up changes).</p><button class="pri" data-updcheck>Check for update</button> <span id="updMsg" class="small"></span></div>` : ''}
  <div class="card" style="margin:10px 0"><h3 style="margin-top:0">Appearance</h3>
    <label>Text size <input type="range" min="85" max="135" step="5" value="${ap.size || 100}" data-look="size"> <span class="small mute">${ap.size || 100}%</span></label>
    <label style="display:block;margin-top:8px">Accent colour <input type="color" value="${ap.accent || '#0f6e74'}" data-look="accent"></label>
    <button class="ghost" data-lookreset style="margin-top:6px">Reset</button></div>
  ${window.Android?.overlayShow ? `<div class="card" style="margin:10px 0"><h3 style="margin-top:0">Pop-up (overlay) test</h3><p class="small mute">Show now, or tap ⏱ and lock the phone / switch app: it pops up in 1 minute. Test cards log nothing.</p>
    ${[['prayer', '🕌 Prayer'], ['verses', '📖 Verses'], ['wake', '⏰ Wake-up'], ['portfolio', '💼 Portfolio'], ['exercise', '🦵 Exercise'], ['study', '💉 Study card']].map(([k, l]) => `<span style="display:inline-flex;gap:4px;margin:3px 6px 3px 0"><button data-ovtest="${k}">${l}</button><button class="ghost" data-ovtest1="${k}" title="in 1 minute">⏱</button></span>`).join('')}
    <p class="small" style="margin-bottom:0">Permission: <b>${window.Android.overlayReady?.() ? 'allowed ✓' : 'not yet: tap any test to allow'}</b></p></div>` : ''}
  ${D.user ? `<div class="card" style="margin:10px 0"><h3 style="margin-top:0">Password for other devices</h3><p class="small mute">Set a password once, then sign in on your phone or another computer with email + password (no sign-in email needed).</p><input id="mePw" type="password" autocomplete="new-password" placeholder="new password (at least 8 characters)" minlength="8"> <button type="button" class="ghost pweye" data-pweye="mePw" aria-pressed="false">👁 Show</button> <button class="pri" data-setpw>Save password</button></div>` : ''}
  <div class="card"><h3>Account</h3><p><b>This copy: ${esc(WHERE)}</b></p><p class="small">${DEMO ? 'Demo mode (nothing is saved).' : `Signed in as <b>${esc(D.user?.email)}</b>. Phone and computer share this account; a tick on one shows on the other within seconds.`}</p>
    <p class="small mute">${D.online ? 'Online' : 'Offline: changes are kept on this device and sent when you are back online.'}${D.pending ? ` · ${D.pending} change(s) waiting to sync` : ''}</p>
    <div class="row">${DEMO ? '' : '<button id="soBtn">Sign out</button>'}<button id="exBtn">Download my data (JSON)</button></div></div>
  <h2>Day settings</h2><div class="card setgrid">${f('wake', 'Wake (default)')}${f('sleep', 'Sleep (default)')}${f('travel', 'Travel each way (min)', 'number', 'min="0" step="5"')}${f('prayerBuf', 'Time kept around each prayer (min)', 'number', 'min="0" step="5"')}${f('cap', 'Max sessions on a day off', 'number', 'min="1"')}${f('capWork', 'Max sessions on a work day', 'number', 'min="0"')}</div>
  <h2>Reminders on this computer</h2><div class="card"><p class="small">${standalone ? 'Running as an installed app.' : installEvt ? 'Install LifePlanner as an app for its own window, icon and reminders.' : 'To install: in Chrome or Edge, use the install icon at the right of the address bar (or menu → Install LifePlanner).'}</p>
    <div class="row">${installEvt && !standalone ? '<button class="pri" id="inBtn">Install as an app</button>' : ''}${perm === 'default' ? '<button id="nfBtn">Allow reminders</button>' : ''}${perm === 'granted' ? '<button id="ntBtn">Send a test reminder</button>' : ''}</div>
    <label class="small row" style="margin-top:10px"><input type="checkbox" id="prBox" ${D.settings.remindPrayers ? 'checked' : ''}> Also remind me at each prayer time</label>
    <p class="small mute">Reminders come while LifePlanner is open (it can sit minimised). Phone alarms come with the phone app in session 2.</p></div>
  <h2>Links</h2><div class="card small"><p><a href="https://claude.ai/artifact/FHzNwA4Whhd8G6kuj4Aw69" target="_blank" rel="noopener">LLP logbook</a> · <a href="https://claude.ai/artifact/5ZwD1aMgqrE2SLL33q62r5" target="_blank" rel="noopener">Old LifePlanner artifact (read-only history)</a></p>
  <p class="mute">Prayer times: Muslim World League (Fajr 18°, Isha 17°, standard Asr), always UK time. May differ by a few minutes from your masjid.</p></div>`;
}
$('v-me').addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.s) saveSettings({ [el.dataset.s]: el.type === 'number' ? +el.value : el.value });
  if (el.id === 'prBox') { saveSettings({ remindPrayers: el.checked }); scheduleReminders(); }
});
$('v-me').addEventListener('click', async e => {
  const id = e.target.id;
  if (id === 'soBtn') signOut();
  if (id === 'inBtn' && installEvt) { installEvt.prompt(); installEvt = null; }
  if (id === 'nfBtn') { await Notification.requestPermission(); render(); scheduleReminders(); }
  if (id === 'ntBtn') notify('LifePlanner', 'Reminders are working.');
  if (id === 'exBtn') { const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), ...D }, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `LifePlanner-${todayK()}.json`; a.click(); }
});

// ---------- reminders (desktop, while open) ----------
async function notify(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration(); const opt = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: location.origin + location.pathname + '#today' } };
  if (reg) reg.showNotification(title, opt); else new Notification(title, opt);
}
let timers = [];
function scheduleReminders() {
  timers.forEach(clearTimeout); timers = [];
  if (mode !== 'ready' || !('Notification' in window) || Notification.permission !== 'granted') return;
  const now = new Date(), base = new Date(now); base.setHours(0, 0, 0, 0); const k = ymd(now);
  for (const b of dayPlan(base).all) {
    let at, body;
    if (b.kind === 'target' && !slotStatus(k, b)) { at = b.s; body = `${b.e - b.s} min · ${areaN(b.dom)}`; }
    else if (b.kind === 'fixed') { at = b.s; body = `${hm(b.s)}–${hm(b.e)}`; }
    else if (b.kind === 'prayer' && D.settings.remindPrayers) { at = b.at; body = `${b.title} at ${hm(b.at)}`; }
    else continue;
    const ms = base.getTime() + at * 6e4 - now.getTime();
    if (ms > 0 && ms < 864e5) timers.push(setTimeout(() => notify(b.title, body, k + b.title + at), ms));
  }
}

// ---------- render ----------
const R = { today: renderToday, quran: renderQuran, anaes: renderAnaes, edu: renderEdu, biz: renderBiz, books: renderBooksView, shop: renderShopView, plan: renderPlan, me: renderMe };
let rq = 0;
// ---- Card extras page (to the right of each card): note, link, web search; voice and sketch come next
function cardExtras(it, n) { const N = (D.settings.cnotes || {})[it.id] || [];
  return `<div class="cx"><b>Q${n} · my extras</b><textarea data-cnotein="${esc(it.id)}" rows="2" placeholder="Note to self about this question…"></textarea>
  <div class="qsw-a"><button class="pri" data-cnote="${esc(it.id)}">Save note</button><button data-csearch="${esc(String(it.front || '').slice(0, 120))}">🔍 Search the web</button></div>
  <div class="qsw-a"><input data-clinkin="${esc(it.id)}" placeholder="YouTube or article link"><button data-clink="${esc(it.id)}">Save link</button></div>
  <div class="qsw-a"><button disabled>🎙 Voice · coming next</button><button disabled>🖌 Sketch · coming next</button></div>
  ${N.map(x => `<div class="qsw-c"><span class="qsw-s">${esc(x.at)}</span>${x.kind === 'link' ? `<p class="qsw-t"><a href="${esc(x.t)}" target="_blank" rel="noopener">${esc(x.t)}</a></p>` : `<p class="qsw-t">${esc(x.t)}</p>`}</div>`).join('')}
  <div class="qsw-s">Saved with this card; it shows in your answer report.</div></div>`; }
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  const add = (id, n) => { const C = { ...(D.settings.cnotes || {}) }; C[id] = [...(C[id] || []), n]; D.settings.cnotes = C; saveSettings({ cnotes: C }); render(); };
  const at = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (b.dataset.cnote) { const i = document.querySelector(`[data-cnotein="${CSS.escape(b.dataset.cnote)}"]`), t = (i?.value || '').trim(); if (t) add(b.dataset.cnote, { kind: 'note', t, at }); }
  if (b.dataset.clink) { const i = document.querySelector(`[data-clinkin="${CSS.escape(b.dataset.clink)}"]`), t = (i?.value || '').trim(); if (/^https?:\/\//i.test(t)) add(b.dataset.clink, { kind: 'link', t, at }); else if (i) { i.setCustomValidity('Paste a link starting with https://'); i.reportValidity(); } }
  if (b.dataset.csearch) window.open('https://www.google.com/search?q=' + encodeURIComponent(b.dataset.csearch), '_blank'); });
// swipe boxes: dots follow the page you're on; the page survives redraws (the sheet refreshes every minute)
const SWP = {};
document.addEventListener('scroll', e => { const el = e.target; if (!el.classList || !(el.classList.contains('qsw') || el.classList.contains('csw'))) return;
  const i = Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth)); if (el.dataset.k) SWP[el.dataset.k] = el.scrollLeft;
  if (el.classList.contains('csw')) csLabel(el);
  const dots = el.nextElementSibling; if (dots?.classList.contains('qsw-dots')) [...dots.querySelectorAll('i')].forEach((d, j) => d.classList.toggle('on', j === i)); }, true);
function swArrows() { document.querySelectorAll('.qsw-dots').forEach(d => { if (d.querySelector('.swb')) return; const el = d.previousElementSibling; if (!el?.matches('.qsw,.csw')) return;
  const left = '<button type="button" dir="ltr" class="swb" data-swb="-1" aria-label="L" title="L">◀</button>', right = '<button type="button" dir="ltr" class="swb" data-swb="1" aria-label="R" title="R">▶</button>';
  if (el.classList.contains('qsw')) { d.insertAdjacentHTML('afterbegin', right.replace(/"R"/g, '"السابق"')); d.insertAdjacentHTML('beforeend', left.replace(/"L"/g, '"التالي"')); } // Arabic: pages run right → left; the first dot is on the right
  else { d.insertAdjacentHTML('afterbegin', left.replace(/"L"/g, '"Previous"')); d.insertAdjacentHTML('beforeend', right.replace(/"R"/g, '"Next"')); } }); }
// drag the line between the verses and the extras to give the verses more or less room (remembered on this device)
try { const w = +localStorage.getItem('lp_qw'); if (w) document.documentElement.style.setProperty('--qw', w + '%'); } catch (e) {}
document.addEventListener('pointerdown', e => { const g = e.target.closest('.qgrip'); if (!g) return; e.preventDefault(); const sp = g.closest('.qsplit'); g.setPointerCapture(e.pointerId);
  const mv = ev => { const r = sp.getBoundingClientRect(), p = Math.max(30, Math.min(80, Math.round((r.right - ev.clientX) / r.width * 100))); document.documentElement.style.setProperty('--qw', p + '%'); try { localStorage.setItem('lp_qw', p); } catch (x) {} };
  const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); }; g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); });
document.addEventListener('click', e => { const b = e.target.closest('[data-cs]'); if (!b) return; e.stopPropagation(); const el = b.closest('details')?.querySelector('.csw'); if (el) el.scrollBy({ left: +b.dataset.cs * el.clientWidth, behavior: 'smooth' }); }, true);
document.addEventListener('click', e => { const b = e.target.closest('[data-cxp]'); if (!b) return; e.stopPropagation(); const box = b.closest('.csw-p')?.querySelector('.cx-box'); if (box) { box.hidden = !box.hidden; b.classList.toggle('on', !box.hidden); } }, true);
function csLabel(el) { const i = Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth)), p = el.querySelectorAll(':scope > .csw-p')[i], lab = p?.dataset.pl || '', pos = el.closest('details')?.querySelector('.cs-pos'); if (pos && lab) pos.textContent = lab; }
document.addEventListener('click', e => { const b = e.target.closest('[data-swb]'); if (!b) return; e.stopPropagation(); const el = b.closest('.qsw-dots')?.previousElementSibling; if (el) el.scrollBy({ left: +b.dataset.swb * el.clientWidth, behavior: 'smooth' }); }, true);
function widenOpen() { if (innerWidth < 601) return; document.querySelectorAll('#v-today ol.tl > li').forEach(li => { const a = li.querySelector(':scope > .acts'); li.style.setProperty('--acw', (a && a.offsetWidth ? a.offsetWidth + 12 : 0) + 'px'); }); }
addEventListener('resize', () => { clearTimeout(widenOpen.t); widenOpen.t = setTimeout(widenOpen, 200); });
function keepSwipes() { document.querySelectorAll('.qsw[data-k], .csw[data-k]').forEach(el => { const v = SWP[el.dataset.k]; if (v) el.scrollLeft = v; }); }
// ---- AI tasks (bottom of Today): work for Claude, split into small daily pieces so the weekly allowance is spread out.
// Nothing runs by itself: Mo copies a task's prompt into a new chat in the project when he chooses. A task disappears once its content is in the app.
function aiPrompt(g) { const when = g.day === 0 ? 'today' : g.day === 1 ? 'tomorrow' : `in ${g.day} days`;
  return `LifePlanner AI task · Quran rak'ah extras ${g.from}–${g.to} (needed ${when})
Category ORG. Repos: medtechexplained-star/lifeplanner (live site) and medtechexplained-star/MoPlanner (copy in web/).
Add rak'ah extras for these ${g.refs.length} verses: ${g.refs.join(', ')}.
For each verse key "S:A" in content/qextra.json → v (the entry exists with f = التفسير الميسر and e = English; keep them), add:
  m: Egyptian colloquial meaning, 1–2 short sentences, faithful to f (التفسير الميسر); no new rulings; keep the context of the tafsir in verses on law, fighting or punishment.
  d: one short dua matching the verse's theme. Prefer a Quranic dua (s = surah name + verse number in Arabic) or a well-known authentic hadith dua (s = "حديث، <collection>"); otherwise a general dua (s = "دعاء عام").
  s: the source as above.
Then: validate the JSON, write the same file to both repos (lifeplanner content/qextra.json and MoPlanner web/content/qextra.json), change no other file, commit "qextra ${g.from}–${g.to}", push.
Reply in one line: how many verses were added. Do not start any other task.`; }
function aiTasksHTML() { let G = []; try { G = quranGaps(6); } catch (e) {}
  const rows = G.map((g, i) => `<li class="ai-t${i === 0 ? ' next' : ''}"><div><b>${i === 0 ? 'Next · ' : ''}Quran extras ${esc(g.from)}–${esc(g.to)}</b><div class="small mute">${g.refs.length} verses · dua + Egyptian meaning · needed ${g.day === 0 ? 'today' : g.day === 1 ? 'tomorrow' : 'in ' + g.day + ' days'} · about one short chat</div></div><button data-aicopy="${i}">📋 Copy prompt</button></li>`).join('');
  let HG = []; try { HG = hintGaps(6, 20); } catch (e) {} window.__AIH = HG;
  const hrows = HG.slice(0, 3).map((g, i) => `<li class="ai-t${!rows && i === 0 ? ' next' : ''}"><div><b>Card hints · ${g.ids.length} cards</b><div class="small mute">real hints for cards coming up ${g.day === 0 ? 'today' : 'in the next ' + (g.day + 1) + ' days'} (replaces the "It is not B" placeholders) · about one short chat</div></div><button data-aihint="${i}">📋 Copy prompt</button></li>`).join('');
  window.__AIG = G;
  return `<div class="card ai-tasks"><h2 style="margin-top:0">AI tasks <span class="small mute">(for Claude, not for you)</span></h2>
    <p class="small mute">Small pieces of content work for the coming days, so your weekly allowance is spread out. Tap Copy, open a new chat in this project, paste and send. Do one a day, earliest first; a task disappears once its content is in the app.</p>
    ${rows ? `<ol class="ai-l">${rows}</ol>` : '<p class="small">Quran: the next 6 days of rak\'ah extras are ready ✓</p>'}
    ${hrows ? `<ol class="ai-l">${hrows}</ol>` : '<p class="small">Card hints: the cards for the next 6 days all have real hints ✓</p>'}</div>`; }
function hintPrompt(g) { return `Task: write real hints for ${g.ids.length} LifePlanner study cards (LifePlanner AI task).
Use the Supabase tool, project tkvxikgsivtzkevhkblq, table content_items. For each id below, read front, options, correct (0 = A) and explanation, then write three hints in English, each at most 25 words:
- h1: the key concept or principle to recall (does not give the answer away);
- h2: the mechanism or clue that narrows it to two options;
- h3: almost the answer, but without naming the letter or quoting the correct option.
Never write elimination hints such as "It is not B". Keep to the card's own facts; no patient details.
Save each card with: update content_items set meta = coalesce(meta,'{}'::jsonb) || jsonb_build_object('h1', …, 'h2', …, 'h3', …), updated_at = now() where id = '<id>';
Change nothing else: no other columns, no other rows, no files.
Ids: ${g.ids.join(', ')}
Reply in one line: how many cards got hints. Do not start any other task.`; }
document.addEventListener('click', e => { const b = e.target.closest('[data-aihint]'); if (!b) return; const g = (window.__AIH || [])[+b.dataset.aihint]; if (g) copyStr(hintPrompt(g), 'the hints prompt'); });
document.addEventListener('click', e => { const b = e.target.closest('[data-aicopy]'); if (!b) return; const g = (window.__AIG || [])[+b.dataset.aicopy]; if (!g) return;
  copyStr(aiPrompt(g), 'the task prompt'); });
let ANC = null;
const scroller = el => { for (let p = el && el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight) return p; } return document.scrollingElement; };
document.addEventListener('click', e => { const x = e.target.closest('button,summary'); if (!x || !x.closest('#v-today,#v-quran,#v-edu')) { ANC = null; return; }
  const card = x.closest('[data-cid]'), li = x.closest('li'), tg = li?.querySelector('[data-tgl]')?.dataset.tgl, qu = x.closest('.qu-u'), el = card || li || qu; if (!el) return;
  ANC = { cid: card?.dataset.cid, tg, top: el.getBoundingClientRect().top, t: Date.now() }; }, true);
function keepPlace() { if (!ANC || Date.now() - ANC.t > 2500) return; const A = ANC;
  const el = (A.cid && document.querySelector(`[data-cid="${CSS.escape(A.cid)}"]`)) || (A.tg && document.querySelector(`[data-tgl="${CSS.escape(A.tg)}"]`)?.closest('li')); if (!el) return;
  const d = el.getBoundingClientRect().top - A.top; if (Math.abs(d) > 2) { const s = scroller(el); s.scrollTop += d; } }
function render() {
  cancelAnimationFrame(rq);
  rq = requestAnimationFrame(() => {
    const a = document.activeElement; if (view === 'quran' && a && a.id === 'qSlider') return; if (view === 'plan' && a && a.closest('#v-plan') && a.matches('input,select')) return; // don't redraw under the cursor
    const sc = document.scrollingElement, sy = sc.scrollTop, hadA = ANC && Date.now() - ANC.t < 2500;
    if (mode !== 'signin') { (R[view] || renderToday)(); if (view === 'today') $('v-today').insertAdjacentHTML('beforeend', aiTasksHTML()); swArrows(); widenOpen(); keepSwipes(); keepPlace(); if (!hadA && Math.abs(sc.scrollTop - sy) > 2) sc.scrollTop = sy; }
    $('sync').textContent = WHERE + ' · ' + (DEMO ? 'Demo mode' : !D.online ? 'Offline · saved on this device' : D.pending ? `Syncing ${D.pending}…` : 'Synced');
  });
}
onChange(() => { render(); clearTimeout(render.r); render.r = setTimeout(scheduleReminders, 1000); });
let LASTSCR = 0; addEventListener('scroll', () => { LASTSCR = Date.now(); }, { passive: true, capture: true });
setInterval(() => { if (view === 'today' && Date.now() - LASTSCR > 4000 && !document.querySelector('#v-today :focus')) render(); }, 60e3);
addEventListener('lp-cards', () => render()); // cards refreshed from the cloud in the background
document.addEventListener('change', e => { const i = e.target; if (!i.dataset?.mv) return; const k = ymd(dayView), mv = { ...(D.settings.moves || {}) }; mv[k] = { ...(mv[k] || {}), [i.dataset.mv]: toMin(i.value) }; saveSettings({ moves: mv }); D.settings.moves = mv; toast('Moved to ' + i.value); render(); });
function applyLook() { const l = D.settings.look || {}, r = document.documentElement.style; r.fontSize = (l.size || 100) + '%'; if (l.accent) r.setProperty('--teal', l.accent); else r.removeProperty('--teal'); }
document.addEventListener('input', e => { const k = e.target.dataset?.look; if (!k) return; const l = { ...(D.settings.look || {}), [k]: k === 'size' ? +e.target.value : e.target.value }; D.settings.look = l; applyLook(); if (k === 'size') e.target.nextElementSibling.textContent = l.size + '%'; clearTimeout(applyLook.t); applyLook.t = setTimeout(() => saveSettings({ look: l }), 600); });
onChange(() => applyLook());
document.addEventListener('focusout', e => { if (e.target.closest?.('.qvs,.qsw-mine,.csw-x,.cx-box')) return; if (e.target.matches?.('input,select,textarea,[contenteditable]')) setTimeout(render, 0); }); // not while writing a verse note/edit: the Save tap must land

// ---------- sign-in ----------
const siSubmit = async e => {
  e.preventDefault(); if (e.target.id === 'siPwForm') { const em = $('siEmail').value.trim(); if (!em) { $('siMsg').textContent = 'Type your email above first.'; return; } $('siMsg').textContent = 'Signing in…'; const { error } = await signInPassword(em, $('siPw').value); if (error) $('siMsg').textContent = 'Not accepted: ' + error.message; return; }
  if (e.target.id === 'siCodeForm') { const em = $('siEmail').value.trim() || localStorage.getItem('lpEmail') || ''; $('siMsg').textContent = 'Checking…'; const { error } = await verifyCode(em, $('siCode').value.trim()); if (error) $('siMsg').textContent = 'Code not accepted: ' + error.message; return; }
  const em = $('siEmail').value.trim(); $('siMsg').textContent = 'Sending…';
  const { error } = await signIn(em); $('siMsg').textContent = error ? 'Could not send: ' + error.message : `Link sent to ${em}. Open it on this device (check spam if it is not there in a minute).`;
};
$('siForm').addEventListener('submit', siSubmit); $('siCodeForm').addEventListener('submit', siSubmit); $('siPwForm').addEventListener('submit', siSubmit);

// ---------- boot ----------
const badgeCheck = () => document.body.classList.toggle('nfbadge', !!document.querySelector('#nl-badge-frame,#nl-hud-frame'));
initAssist(); badgeCheck(); new MutationObserver(badgeCheck).observe(document.body, { childList: true });
if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => {});
// self-update: on opening (and when the app comes back to the front), ask the server which screens version is live; if newer, refresh once
function autoUpdate() { if (DEMO || !navigator.onLine) return; fetch('content/version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(v => {
  if (!v?.v || v.v === WEB_V) return; const k = 'lp_upd_' + v.v; try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) {}
  toast(`Updating to ${v.v}…`); flush().catch(() => {}).finally(() => (navigator.serviceWorker?.getRegistrations?.() || Promise.resolve([])).then(rs => Promise.all(rs.map(r => r.update()))).finally(() => setTimeout(() => location.reload(), 600))); }).catch(() => {}); }
setTimeout(autoUpdate, 4000); setTimeout(() => { try { if (D.settings.orient) window.Android?.setOrientation?.(D.settings.orient); } catch (e) {} }, 2500); document.addEventListener('visibilitychange', () => { if (!document.hidden) autoUpdate(); });
(async () => {
  try { mode = await start(t => toast(t)); } catch (e) { console.error(e); mode = 'signin'; }
  if (mode === 'offline' || mode === 'demo') mode = 'ready';
  if (mode === 'signin') $('siEmail').value = localStorage.getItem('lpEmail') || '';
  if (location.hash.includes('access_token')) history.replaceState(null, '', location.pathname + '#today');
  route(); scheduleReminders(); flush();
})();


// ---------- Today: left navigation panel (one button per session, colour-coded, pressed-in = where you are) ----------
const TR_SEQ = ['#2563eb', '#d97706', '#16a34a', '#9333ea', '#db2777', '#0891b2', '#92400e', '#475569'];
const TR_COL = { prayer: '#0f8a6d', cards: '#7c3aed', meals: '#d97706', work: '#2563eb', other: '#64748b' };
function buildTodayRail() {
  const sec = $('v-today'); if (!sec) return;
  let nav = $('trail'); if (!nav) { nav = document.createElement('nav'); nav.id = 'trail'; nav.className = 'trail'; nav.setAttribute('aria-label', 'Prayer zones'); document.body.appendChild(nav);
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(ev => nav.addEventListener(ev, railHold, { passive: true })); railGrip(nav);
    nav.addEventListener('click', e => { const b = e.target.closest('button[data-ti]'); if (!b) return; const li = document.getElementById(b.dataset.ti); if (li) { try { li.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (x) { li.scrollIntoView(); } } }); }
  const rows = [...sec.querySelectorAll('ol.tl > li')];
  const on = view === 'today' && rows.length > 0; nav.hidden = !on; document.body.classList.toggle('trailon', on); if (!on) return;
  // zones: Wake (start of day) → Fajr → Dhuhr → Asr → Maghrib → Isha. A zone starts at the verses before its prayer (or the prayer itself).
  const PR = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'], ZC = { Wake: '#64748b', Fajr: '#2563eb', Dhuhr: '#d97706', Asr: '#16a34a', Maghrib: '#db2777', Isha: '#7c3aed' }, ZI = { Wake: '⏰', Fajr: '🌅', Dhuhr: '☀️', Asr: '🌤', Maghrib: '🌇', Isha: '🌙' };
  const zones = []; let cur = null;
  rows.forEach((li, i) => { li.id = 'tl-' + i;
    const nm = (li.querySelector('.nm')?.textContent || '').replace(/[▸▾]/g, '').trim(), t = (li.querySelector('.t')?.childNodes[0]?.textContent || '').trim().slice(0, 5);
    const p = PR.find(x => new RegExp('before ' + x + '\\b').test(nm) || (li.dataset.g === 'prayer' && new RegExp('^\\W*' + x + '\\b').test(nm.replace(/^[^A-Za-z]+/, ''))));
    if (p && (!cur || cur.name !== p)) { cur = { name: p, first: li.id, time: '', rows: [] }; zones.push(cur); }
    if (!cur) { cur = { name: 'Wake', first: li.id, time: t, rows: [] }; zones.push(cur); }
    if (p && li.dataset.g === 'prayer' && !/before/.test(nm)) cur.time = t;
    if (!cur.time && cur.name !== 'Wake' && p) cur.time = t;
    cur.rows.push(li); });
  zones.forEach(z => { const c = ZC[z.name], n = parseInt(c.slice(1), 16), rgb = `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`;
    z.rows.forEach(li => { li.dataset.zone = z.first; li.style.setProperty('--rc', c); li.style.setProperty('--rt', `rgba(${rgb},.07)`); });
    z.rows[0].classList.add('zstart'); z.rows[0].style.setProperty('--zlabel', `"${z.name.toUpperCase()}${z.time ? ' · ' + z.time : ''}"`); z.tint = `rgba(${rgb},.2)`; z.c = c; });
  const done = z => z.rows.every(li => li.classList.contains('done') || li.classList.contains('skip'));
  // under each zone: one indented button per activity, and (for open activities) one more-indented button per part: rak'ah verses, wird, each card
  const rowBtn = (li, z) => { const nm = (li.querySelector('.nm')?.textContent || '').replace(/[▸▾]/g, '').trim(), t = (li.querySelector('.t')?.childNodes[0]?.textContent || '').trim().slice(0, 5);
    const short = /R1 \+ R2 verses/.test(nm) ? 'Quran' : /^\W*Wird/.test(nm) ? 'Wird' : /Education after/.test(nm) ? 'Education' : li.dataset.g === 'prayer' && PR.some(x => new RegExp('^\\W*' + x + '\\b').test(nm.replace(/^[^A-Za-z]+/, ''))) ? 'Prayer' : nm.replace(/^[^A-Za-z؀-ۿ]+/, '').split(/[·(:]/)[0].trim().slice(0, 28);
    const dn = li.classList.contains('done') || li.classList.contains('skip'), parts = '';
    return `<button type="button" class="sub${dn ? ' dn' : ''}" data-ti="${li.id}" style="--rc:${z.c};--rl:${z.tint}" title="${esc(t + ' ' + nm)}"><span>${esc(short)}</span></button>${parts}`; };
  // Shurooq (end of Fajr time): its own button straight after the Fajr zone; it jumps to the first activity at or after sunrise
  const shq = (document.querySelector('#v-today .prs .shq b')?.textContent || '').trim(), mins = s2 => { const m = /(\d\d?):(\d\d)/.exec(s2 || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const shqBtn = z => { const tgt = z.rows.find(li => li.dataset.g === 'prayer' && /Fajr ends at Shurooq/.test(li.textContent)) || z.rows[0];
    return `<button type="button" data-ti="${tgt.id}" style="--rc:#d97706;--rl:rgba(217,119,6,.2)" class="sub shqb" title="Shurooq: Fajr time ends ${esc(shq)}"><span>Shurooq</span><span>${esc(shq)}</span></button>`; };
  const tOf = li => mins(li.querySelector('.t')?.childNodes[0]?.textContent);
  const PT = {}; document.querySelectorAll('#v-today .prs > *').forEach(c => { const m = /^\s*([A-Za-z]+)\s+(\d\d?:\d\d)/.exec(c.textContent || ''); if (m) PT[m[1]] = m[2]; });
  const zEnd = n => ({ Fajr: PT.Shurooq || shq, Dhuhr: PT.Asr, Asr: PT.Maghrib, Maghrib: PT.Isha, Isha: PT.Fajr })[n] || '';
  const subsOf = z => { const rows = z.rows.filter(li => li.dataset.g === 'prayer' || li.dataset.g === 'cards' || (!li.classList.contains('k-fixed') && /squat|pull-?down/i.test(li.querySelector('.nm')?.textContent || '')));
    if (z.name !== 'Fajr' || !shq) return rows.map(li => rowBtn(li, z)).join(''); const sm = mins(shq); let out = '', put = false;
    rows.forEach(li => { const tm = tOf(li); if (!put && tm != null && tm >= sm) { out += shqBtn(z); put = true; } out += rowBtn(li, z); }); return out + (put ? '' : shqBtn(z)); };
  const keepTop = nav.scrollTop; nav.innerHTML = fzBar('tr') + zones.filter(z => z.name !== 'Wake').map(z => `<button type="button" data-ti="${z.first}" style="--rc:${z.c};--rl:${z.tint}" class="zb${done(z) ? ' dn' : ''}" title="${esc(z.name)} zone"><i>${ZI[z.name]}</i><b>${esc(z.name)}</b><span>${esc(z.time || '')}${zEnd(z.name) ? '<br>–' + esc(zEnd(z.name)) : ''}</span></button>${subsOf(z)}`).join(''); nav.scrollTop = keepTop; placeGrip();
  spyToday();
}
let RAILHOLD = 0; const railHold = () => { RAILHOLD = Date.now() + 5000; };
function railGrip(nav) { let g = $('trgrip'); if (g) return; g = document.createElement('div'); g.id = 'trgrip'; g.title = 'Drag to widen the side pane'; document.body.appendChild(g);
  try { const w = +localStorage.getItem('lp_trw'); if (w) document.documentElement.style.setProperty('--trw', w + 'px'); } catch (e) {}
  g.addEventListener('pointerdown', e => { e.preventDefault(); g.setPointerCapture(e.pointerId); const x0 = e.clientX, w0 = nav.getBoundingClientRect().width;
    const mv = ev => { const w = Math.max(46, Math.min(240, Math.round(w0 + ev.clientX - x0))); document.documentElement.style.setProperty('--trw', w + 'px'); placeGrip(); };
    const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); try { localStorage.setItem('lp_trw', Math.round(nav.getBoundingClientRect().width)); } catch (x) {} };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); });
  addEventListener('resize', placeGrip); }
function placeGrip() { const nav = $('trail'), g = $('trgrip'); if (!nav || !g) return; if (nav.hidden) { g.hidden = true; return; } g.hidden = false; const r = nav.getBoundingClientRect();
  Object.assign(g.style, { left: (r.right - 5) + 'px', top: r.top + 'px', height: r.height + 'px' }); }
function spyToday() {
  const nav = $('trail'); if (!nav || nav.hidden) return; const btns = [...nav.querySelectorAll('button[data-ti]')]; let cur = null, first = null;
  for (const b of btns) { const li = document.getElementById(b.dataset.ti); if (!li) continue; const r = li.getBoundingClientRect(); if (!r.height) continue; if (!first) first = b; if (r.top <= Math.min(160, innerHeight * .3)) cur = b; }
  cur = cur || first; btns.forEach(b => b.classList.toggle('spy', b === cur));
  if (cur && Date.now() > RAILHOLD) { const br = cur.getBoundingClientRect(), nr = nav.getBoundingClientRect(); if (br.top < nr.top + 4 || br.bottom > nr.bottom - 4) nav.scrollTop += br.top - nr.top - nr.height / 2; }
}
let trT = 0; addEventListener('scroll', e => { if (view !== 'today' || e.target === $('trail')) return; clearTimeout(trT); trT = setTimeout(spyToday, 120); }, { passive: true, capture: true });

// show / hide a password while typing
document.addEventListener('click', e => { const b = e.target.closest('[data-pweye]'); if (!b) return; e.preventDefault(); const i = document.getElementById(b.dataset.pweye); if (!i) return; const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.textContent = show ? '🙈 Hide' : '👁 Show'; b.setAttribute('aria-pressed', String(show)); });

// ---------- pane sizes: every pane can be made wider/narrower (drag handle) and its text bigger/smaller (A− A+). Remembered on this device. ----------
const FZK = { sb: 'menu', tr: 'side pane', q: 'verses', x: 'extras' };
function fzGet(k) { try { return +localStorage.getItem('lp_fz_' + k) || 1; } catch (e) { return 1; } }
function fzApply() { Object.keys(FZK).forEach(k => document.documentElement.style.setProperty('--fz-' + k, fzGet(k))); }
function fzBar(k) { return `<div class="fzb" dir="ltr" data-fzbar="${k}"><button type="button" data-fz="${k}|-1" title="Smaller text (${FZK[k]})" aria-label="Smaller text, ${FZK[k]}">A−</button><button type="button" data-fz="${k}|1" title="Bigger text (${FZK[k]})" aria-label="Bigger text, ${FZK[k]}">A+</button></div>`; }
window.fzBar = fzBar; fzApply();
document.addEventListener('click', e => { const b = e.target.closest('[data-fz]'); if (!b) return; e.preventDefault(); e.stopPropagation(); const [k, d] = b.dataset.fz.split('|');
  if (k === 'pg') { const l = { ...(D.settings.look || {}) }; l.size = Math.max(70, Math.min(160, (l.size || 100) + 10 * +d)); D.settings.look = l; applyLook(); saveSettings({ look: l }); toast('Page text ' + l.size + '%'); return; }
  const v = Math.max(.7, Math.min(2, Math.round((fzGet(k) + .1 * +d) * 10) / 10)); try { localStorage.setItem('lp_fz_' + k, v); } catch (x) {} fzApply(); toast(`${FZK[k][0].toUpperCase() + FZK[k].slice(1)} text ${Math.round(v * 100)}%`); setTimeout(() => { placeGrip(); placeSbGrip(); }, 50); }, true);
// left menu: drag its right edge; narrow = icons only; double-click the edge to switch between narrow and normal
(function sbSetup() { const nav = $('nav'); if (!nav) return;
  nav.querySelector('.sync')?.insertAdjacentHTML('beforebegin', `<div class="fzrow"><span>Menu</span>${fzBar('sb')}</div><div class="fzrow"><span>Page</span><div class="fzb"><button type="button" data-fz="pg|-1" title="Smaller page text" aria-label="Smaller page text">A−</button><button type="button" data-fz="pg|1" title="Bigger page text" aria-label="Bigger page text">A+</button></div></div>`);
  const g = document.createElement('div'); g.id = 'sbgrip'; g.title = 'Drag to resize the menu · double-click: icons only / full'; document.body.appendChild(g);
  const setW = w => { w = Math.max(64, Math.min(300, Math.round(w))); document.documentElement.style.setProperty('--sbw', w + 'px'); document.body.classList.toggle('sbmini', w < 140); placeSbGrip(); placeGrip(); return w; };
  try { const w = +localStorage.getItem('lp_sbw'); if (w) setW(w); } catch (e) {}
  const save = w => { try { localStorage.setItem('lp_sbw', w); } catch (x) {} };
  g.addEventListener('dblclick', () => save(setW(nav.getBoundingClientRect().width < 140 ? 210 : 72)));
  g.addEventListener('pointerdown', e => { e.preventDefault(); g.setPointerCapture(e.pointerId); let w = 0; const mv = ev => { w = setW(ev.clientX); }; const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); if (w) save(w); }; g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); });
  addEventListener('resize', placeSbGrip); setTimeout(placeSbGrip, 300); })();
function placeSbGrip() { const g = $('sbgrip'), nav = $('nav'); if (!g || !nav) return; const wide = innerWidth >= 700; g.hidden = !wide; if (wide) g.style.left = (nav.getBoundingClientRect().right - 5) + 'px'; }
document.addEventListener('visibilitychange', () => { if (!document.hidden) drainOverlay(); });
// Opening the app (or coming back after 5+ minutes, or tapping Today) jumps once to the prayer whose time it is now; after that the page scrolls freely.
let SNAPWANT = true, HIDDENAT = 0;
function snapNow() { if (!SNAPWANT || view !== 'today' || !D.settings || (!D.user && !DEMO)) return; const zs = [...document.querySelectorAll('#trail button.zb[data-ti]')]; if (!zs.length) return;
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes(), t = b => { const x = /(\d\d?):(\d\d)/.exec(b.querySelector('span')?.textContent || ''); return x ? +x[1] * 60 + +x[2] : null; };
  let z = null; zs.forEach(b => { const v = t(b); if (v != null && v <= m) z = b; }); if (!z) z = zs[zs.length - 1]; // before Fajr: still Isha
  const li = document.getElementById(z.dataset.ti); if (!li) return; SNAPWANT = false; li.scrollIntoView({ block: 'start' }); }
addEventListener('hashchange', () => { if (location.hash === '#today' || location.hash === '') SNAPWANT = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) HIDDENAT = Date.now(); else if (HIDDENAT && Date.now() - HIDDENAT > 5 * 60e3) SNAPWANT = true; });
onChange(() => setTimeout(snapNow, 150)); setInterval(snapNow, 1000);
// the prayer times at the top of Today jump to that prayer's section, like the side-pane buttons
document.addEventListener('click', e => { const c = e.target.closest('#v-today .prs > span'); if (!c) return; const n = (c.textContent || '').trim().split(/\s+/)[0];
  const b = [...document.querySelectorAll('#trail button[data-ti]')].find(x => (x.querySelector('b')?.textContent || x.textContent || '').trim().startsWith(n)); const li = b && document.getElementById(b.dataset.ti);
  if (li) { SNAPWANT = false; li.scrollIntoView({ block: 'start', behavior: 'smooth' }); } });

window.addEventListener('message',e=>{const f=$('generic-reader-frame');if(!f||e.source!==f.contentWindow||e.origin!==location.origin)return;const d=e.data;if(d?.type==='lp-generic-reader-page'&&/^[-a-zA-Z0-9]+$/.test(d.id)&&Number.isInteger(d.viewer)&&d.viewer>=1&&d.viewer<=10000)location.hash='edu/studyreader/'+encodeURIComponent(d.id)+'/'+d.viewer;else if(d?.type==='lp-generic-study-updated')refreshStudy();});
initStudyUI(()=>render());
