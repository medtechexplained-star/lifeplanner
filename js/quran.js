// Quran place: three stages — 1 Text (easy reading, any screen) · 2 Page (one Mushaf page) · 3 Spread (two pages, odd always on the right).
// Fast slider to any page (forward is to the LEFT, as in the Mushaf); pages-read saved to the account (quran_pages).
import { D, saveSettings, markPage } from './store.js';
import { ymd } from './engine.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AN = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
let QT = null, ENG = null, TAF = null, loading = null, QU = null, QX = null;
// Rak'ah units: first two rak'ahs of the 5 prayers, ~3 verses each, mapped through the whole Quran.
export const PRAYERS = [['Fajr', 'الفجر', '47,111,209'], ['Dhuhr', 'الظهر', '214,160,20'], ['Asr', 'العصر', '46,139,61'], ['Maghrib', 'المغرب', '217,101,27'], ['Isha', 'العشاء', '107,63,193']];
const dayN = d => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const qs = () => ({ pos: 0, log: {}, ...(D.settings.qunits || {}) });
function keepU(patch) { D.settings.qunits = { ...qs(), ...patch, v: 2 }; saveSettings({ qunits: D.settings.qunits }); }
async function loadUnits() { if (!QU) QU = (await (await fetch('content/qunits.json')).json()).u; }
// One continuous thread: the next unread unit always goes to the next open rak'ah. Missed rak'ahs pass their verses on.
let PT = null; // date -> {Fajr:min,...}, supplied by the app
export function setPrayerClock(fn) { PT = fn; }
const PNAMES = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const nowM = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
function closeAt(times, p) { return p < 4 ? times[PNAMES[p + 1]] : 1440; }
export function threadFor(date) { // 10 slots for that day
  const u = qs(), d = dayN(date), today = dayN(new Date()), N = QU.length, out = [];
  const logT = u.log[String(today)] || [], logD = u.log[String(d)] || [];
  if (d < today) { for (let p = 0; p < 5; p++) for (let r = 0; r < 2; r++) { const L = logD.find(x => x.p === p && x.r === r); out.push({ p, r, u: L ? L.u : null, st: L ? 'read' : 'missed' }); } return out; }
  const tt = PT ? PT(new Date()) : null, nm = nowM();
  let k = 0; const openToday = [];
  for (let p = 0; p < 5; p++) for (let r = 0; r < 2; r++) { const L = logT.find(x => x.p === p && x.r === r); if (L) continue; openToday.push(p * 2 + r); } // every rak'ah stays open until midnight; unread ones roll on to the next day
  if (d === today) {
    for (let p = 0; p < 5; p++) for (let r = 0; r < 2; r++) { const L = logT.find(x => x.p === p && x.r === r);
      if (L) out.push({ p, r, u: L.u, st: 'read' }); else if (openToday.includes(p * 2 + r)) out.push({ p, r, u: (u.pos + k++) % N, st: 'open' }); else out.push({ p, r, u: null, st: 'missed' }); }
    return out;
  }
  const base = u.pos + openToday.length + (d - today - 1) * 10;
  for (let p = 0; p < 5; p++) for (let r = 0; r < 2; r++) out.push({ p, r, u: (base + p * 2 + r) % N, st: 'future' });
  return out;
}
export function markSlot(p, r) { const u = qs(), t = String(dayN(new Date())), L = [...(u.log[t] || [])], i = L.findIndex(x => x.p === p && x.r === r), N = QU.length;
  if (i >= 0) { const x = L.splice(i, 1)[0]; keepU({ log: { ...u.log, [t]: L }, pos: x.u === (u.pos - 1 + N) % N ? x.u : u.pos }); }
  else { L.push({ p, r, u: u.pos }); keepU({ log: { ...u.log, [t]: L }, pos: (u.pos + 1) % N }); } }
export function advanceTo(ref) { // "2:45" = read up to and including this verse
  const m = String(ref).match(/(\d+)\s*[:.]\s*(\d+)/); if (!m || !QT) return false;
  const g = QT.v.findIndex(v => v[0] === +m[1] && v[1] === +m[2]) + 1; if (!g) return false;
  let i = QU.findIndex(x => x[0] > g); if (i < 0) i = 0; keepU({ pos: i }); return true; }
export const threadRef = () => { if (!QU || !QT) return ''; const v = QT.v[QU[qs().pos][0] - 1]; return `${QT.surahs[v[0] - 1][3]} ${v[0]}:${v[1]}`; };
function prayerMap(date = new Date()) {
  const verses = {}, starts = {}, ends = {};
  if (!QU) return { verses, starts, ends };
  for (const x of threadFor(date)) {
    if (x.u == null) continue;
    const [a, b] = QU[x.u];
    for (let g = a; g <= b; g++) (verses[g] ||= []).push([x.p, x.r]);
    if (x.r === 0) (starts[a] ||= []).push(x.p);
    if (x.r === 1) (ends[b] ||= []).push(x.p);
  }
  return { verses, starts, ends };
}
const dateFromDay = n => { const utc = new Date(n * 864e5); return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate()); };
const clampPage = p => Math.max(1, Math.min(604, p));
function nearPages(p) { return Array.from({length: Math.min(604, p + 2) - Math.max(1, p - 2) + 1}, (_, i) => Math.max(1, p - 2) + i); }
function swipePages(el, move) {
  let start = null;
  el.addEventListener('touchstart', e => { start = e.touches.length === 1 && !e.target.closest('button,input,select,textarea,a') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, {passive:true});
  el.addEventListener('touchcancel', () => { start = null; }, {passive:true});
  el.addEventListener('touchend', e => {
    if (!start || e.changedTouches.length !== 1) { start = null; return; }
    const dx = e.changedTouches[0].clientX - start[0], dy = e.changedTouches[0].clientY - start[1]; start = null;
    if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
  }, {passive:true});
}
// ---- Swipe pages inside each rak'ah (right-to-left): verses → dua → meaning → my notes. Pages appear only where content exists.
const TAGS = ['أ', 'ب', 'ج'];
const qp = () => ({ dua: true, mean: true, mine: true, ...(D.settings.qpanes || {}) });
window.QML = window.QML || null; window.QTAG = window.QTAG || {};
function slotHTML(x, dayOk, date = new Date()) {
  if (x.u == null) return `<div class="qu-u r${x.r + 1} missed"><div class="qu-meta"><span>Rak'ah ${x.r + 1} · missed: its verses moved on to the next rak'ah</span></div></div>`;
  const [a, b] = QU[x.u], va = QT.v[a - 1], vb = QT.v[b - 1], on = x.st === 'read';
  const btn = dayOk && x.st !== 'future' ? `<button data-qslot="${x.p}|${x.r}" class="${on ? 'on' : 'pri'}">${on ? '✓ Read' : 'Mark read'}</button>` : '';
  const meta = `<div class="qu-meta"><span>Rak'ah ${x.r + 1} · ${esc(QT.surahs[va[0] - 1][3])} ${va[0]}:${va[1]}${b > a ? '–' + vb[1] : ''} · p.${va[2]}</span><span><button class="ghost" data-qpeek="${va[2]}|${a}|${b}|${dayN(date)}" title="Peruse: see these verses on the Mushaf page">📖 Page ${va[2]}</button> ${btn}</span></div>`;
  // each verse, then its own extras (dua · meaning in Fusha / Egyptian / English · my notes), then the next verse: one seamless read
  const S = qshow(), X = QX || {}, Q = D.settings.qnotes || {}, oldN = Q[a] || [];
  const body = [];
  for (let gi = a; gi <= b; gi++) { const v = QT.v[gi - 1], e = X[`${v[0]}:${v[1]}`] || {}, L = TAGS[gi - a];
    const notes = [...(Q['v' + gi] || []), ...oldN.filter(n => n.tag === L || (n.tag === 'الكل' && gi === b) || (!n.tag && gi === b))];
    const ex = [], vk = `${v[0]}:${v[1]}`, U = (D.settings.qedit || {})[vk] || {}, val = k => (k in U ? U[k] : e[k]) || '';
    const box = (k, cls, lab, extra = '') => { const t = val(k), mine = k in U, ed = QED === gi + '|' + k;
      if (ed) return `<div class="qx ${cls} qx-ed"${k === 'e' ? ' dir="ltr"' : ''}><span class="qx-l">${lab} · تعديل</span><textarea data-qedin="${gi}|${k}" rows="3">${esc(t)}</textarea><div class="qsw-a"><button class="pri" data-qedsave="${gi}|${k}|${vk}">حفظ</button><button data-qed="">إلغاء</button>${mine && e[k] ? `<button data-qedreset="${vk}|${k}">رجوع للأصل</button>` : ''}</div></div>`;
      if (!t) return `<div class="qx ${cls} qx-miss"${k === 'e' ? ' dir="ltr"' : ''}><span class="qx-l">${lab} · لم يُكتب بعد<button class="qx-edb" data-qed="${gi}|${k}" title="اكتبه بنفسك" aria-label="Write your own">✍</button></span></div>`;
      return `<div class="qx ${cls}"${k === 'e' ? ' dir="ltr"' : ''}><span class="qx-l">${lab}${extra}${mine ? ' · نسختي' : ''}<button class="qx-edb" data-qed="${gi}|${k}" title="تعديل" aria-label="Edit">✎</button></span>${esc(t)}</div>`; };
    const one = { d: () => box('d', 'qx-d', 'دعاء', !('d' in U) && e.s ? ' · ' + esc(e.s) : ''), f: () => box('f', 'qx-f', 'المعنى'), m: () => box('m', 'qx-m', 'بالمصري'), e: () => box('e', 'qx-e', 'English') };
    for (const k of qorder()) { if (!S[k]) continue; if (k !== 'n') { ex.push(one[k]()); continue; }
    notes.forEach((n, ni) => { const own = ni < (Q['v' + gi] || []).length, ed = own && QED === gi + '|n' + ni;
      ex.push(ed ? `<div class="qx qx-n qx-ed"><span class="qx-l">ملاحظتي · تعديل</span><textarea data-qedin="${gi}|n${ni}" rows="3">${esc(n.t)}</textarea><div class="qsw-a"><button class="pri" data-qnsave="${gi}|${ni}">حفظ</button><button data-qed="">إلغاء</button><button data-qndel="${gi}|${ni}">حذف</button></div></div>`
        : `<div class="qx qx-n"><span class="qx-l">ملاحظتي · ${esc(n.at || '')}${own ? `<button class="qx-edb" data-qed="${gi}|n${ni}" title="تعديل" aria-label="Edit">✎</button>` : ''}</span>${n.kind === 'link' ? `<a href="${esc(n.t)}" target="_blank" rel="noopener" dir="ltr">${esc(n.t)}</a>` : esc(n.t)}</div>`); }); }
    const open = QADD.has(gi), ref = `${esc(QT.surahs[v[0] - 1][3])} ${v[1]}`;
    const add = open ? `<div class="qx qx-add"><textarea data-qvnotein="${gi}" rows="2" placeholder="ملاحظة أو تأمل عن هذه الآية…"></textarea>
      <div class="qsw-a"><button class="pri" data-qvnote="${gi}">حفظ الملاحظة</button><input data-qvlinkin="${gi}" placeholder="رابط (يوتيوب أو مقال)" dir="ltr"><button data-qvlink="${gi}">حفظ الرابط</button><button data-qsearch="${ref}">🔍 بحث</button></div>
      <div class="qsw-a"><span class="small">اكتب لهذه الآية:</span><button data-qed="${gi}|d">✍ دعائي</button><button data-qed="${gi}|f">✍ المعنى</button><button data-qed="${gi}|m">✍ بالمصري</button><button data-qed="${gi}|e">✍ English</button></div>
      <div class="qsw-a"><button disabled title="قريبًا">🎙 صوت · قريبًا</button><button disabled title="قريبًا">🖌 رسم · قريبًا</button><button data-qadd="${gi}">إغلاق</button></div></div>` : '';
    body.push(`<div class="qv"><p class="qu-t qv-t">${esc(v[4])} <span class="q-n">${AN(v[1])}</span></p>${ex.join('')}<div class="qv-plus"><button class="qv-add" data-qadd="${gi}" title="إضافة ملاحظة أو رابط لهذه الآية" aria-label="Add a note to this verse">${open ? '−' : '+'}</button></div>${add}</div>`); }
  return `<div class="qu-u r${x.r + 1}${on ? ' done' : ''}">${meta}${x.r === 0 && !location.hash.startsWith('#quran') ? `<details class="qset-d" dir="rtl"${qsetOpen() ? ' open' : ''}><summary>⚙ ما يظهر تحت كل آية وترتيبه</summary>${qShowBar()}</details>` : ''}<div class="qvs" dir="rtl">${body.join('')}</div>${btn && b - a >= 1 ? `<div class="qu-end">${btn}</div>` : ''}</div>`;
}
const QADD = new Set(); let QED = '';
const qshow = () => ({ d: true, f: false, m: true, e: false, n: true, ...(D.settings.qshow || {}) });
const qsetOpen = () => { try { return localStorage.getItem('lp_qset_open') === '1'; } catch (e) { return false; } };
document.addEventListener('toggle', e => { if (e.target.classList?.contains('qset-d')) try { localStorage.setItem('lp_qset_open', e.target.open ? '1' : '0'); } catch (x) {} }, true);
const QLAB = { d: 'الدعاء', f: 'المعنى بالفصحى', m: 'المعنى بالمصري', e: 'English', n: 'ملاحظاتي' };
const qorder = () => { const o = (D.settings.qorder || []).filter(k => QLAB[k]); return [...o, ...Object.keys(QLAB).filter(k => !o.includes(k))]; };
function qShowBar() { const S = qshow(), O = qorder();
  return `<div class="card qset" dir="rtl"><h3>ما يظهر تحت كل آية <span class="small mute">(يُحفظ لكل الجلسات حتى تغيّره)</span></h3><ol class="qset-l">${O.map((k, i) => `<li><button data-qshow="${k}" class="qset-t ${S[k] ? 'on' : ''}" aria-pressed="${S[k]}">${S[k] ? '✓' : '○'} ${QLAB[k]}</button><span class="qset-mv"><button data-qmove="${k}|-1" ${i ? '' : 'disabled'} title="أعلى" aria-label="Move up">▲</button><button data-qmove="${k}|1" ${i < O.length - 1 ? '' : 'disabled'} title="أسفل" aria-label="Move down">▼</button></span></li>`).join('')}</ol>
  <div class="qset-fz small">حجم الآيات ${window.fzBar ? window.fzBar('q') : ''} · حجم الإضافات ${window.fzBar ? window.fzBar('x') : ''}</div></div>`; }
export function qPaneBar() { return qShowBar(); }
const slotSum = x => { if (x.u == null) return `R${x.r + 1} missed`; const [a, b] = QU[x.u], va = QT.v[a - 1], vb = QT.v[b - 1]; return `R${x.r + 1} ${QT.surahs[va[0] - 1][3]} ${va[0]}:${va[1]}${b > a ? '–' + vb[1] : ''}${x.st === 'read' ? ' ✓' : ''}`; };
const advBox = () => `<div class="qu-adv small"><span class="mute">Thread is at <b>${esc(threadRef())}</b>. Read more in a Quran session?</span> <input data-qadv placeholder="read up to e.g. 2:45" size="16"> <button data-qadvgo>Move thread</button></div>`;
let TMAP = { verses: {}, starts: {}, ends: {} };
async function load() {
  if (QT) return;
  loading ||= (async () => {
    const q = await (await fetch('legacy/data/quran_text.json')).json();
    q.pages = {}; q.v.forEach((v, i) => (q.pages[v[2]] ||= []).push(i)); QT = q;
  })();
  await loading;
}
async function loadMeaning() { if (!ENG) ENG = await (await fetch('legacy/data/eng.json')).json(); if (!TAF) TAF = await (await fetch('legacy/data/tafsir_muyassar.json')).json(); }

const st = () => ({ page: 1, stage: 'text', meaning: false, ...(D.settings.quran || {}) });
let save_t; const keep = patch => { D.settings.quran = { ...st(), ...patch }; clearTimeout(save_t); save_t = setTimeout(() => saveSettings({ quran: D.settings.quran }), 1500); };
const oddOf = p => p % 2 ? p : p - 1; // first (right-hand) page of the spread
const surahOn = p => { if (!QT) return ''; const v = QT.v[QT.pages[p][0]]; return QT.surahs[v[0] - 1]; };
const juzOn = p => QT ? QT.v[QT.pages[p][0]][3] : '';

let HL = null;
function pageHTML(p, cls, pm = TMAP) {
  if (!QT.pages[p]) return '';
  let h = '';
  for (const i of QT.pages[p]) {
    const [s, a, , , t] = QT.v[i];
    if (a === 1) { const su = QT.surahs[s - 1]; h += `</div><div class="q-shead">${esc(su[1])}</div>${s !== 1 && s !== 9 ? '<div class="q-basm">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>' : ''}<div class="q-text">`; }
    const g = i + 1, tm = pm.verses[g] || [], first = tm[0], st2 = first ? ` style="background:rgba(${PRAYERS[first[0]][2]},${first[1] ? .38 : .16})" title="${tm.map(([p,r]) => PRAYERS[p][0] + " · rak'ah " + (r + 1)).join(' / ')}"` : '';
    const tags = (items, kind) => (items || []).map(p => `<span class="q-prmark ${kind}" dir="ltr" style="--pr:${PRAYERS[p][2]}">${kind === 'start' ? '▶' : '■'} ${PRAYERS[p][0]} ${kind}</span>`).join(' ');
    h += `${tags(pm.starts[g], 'start')} <span class="q-v${HL && g >= HL[0] && g <= HL[1] ? ' q-hl' : ''}"${st2}>${esc(t)}</span> <span class="q-n">${AN(a)}</span> ${tags(pm.ends[g], 'end')} `;
  }
  const surahs = [...new Set(QT.pages[p].map(i => QT.v[i][0]))].map(s => esc(QT.surahs[s - 1][1])).join(' · ');
  return `<article class="${cls}" data-p="${p}"><header class="q-pagehead" dir="rtl"><span>${surahs}</span><span>جزء ${AN(juzOn(p))}</span><span>ص ${AN(p)}</span></header><div class="q-text">${h}</div><div class="q-pno">${AN(p)}</div></article>`.replace('<div class="q-text"></div>', '');
}

// An open book: the page on its true side (odd = right-hand, even = left-hand) with the inner part of the facing page showing beside it, a curved spine shadow and a ribbon at the spine
function bookHTML(p, hl, pm = TMAP) {
  const rt = p % 2 === 1, fp = rt ? p + 1 : p - 1, save = HL; HL = hl || null;
  const pg = pageHTML(p, 'q-pg', pm), fg = fp >= 1 && fp <= 604 ? pageHTML(fp, 'q-pg', pm) : ''; HL = save;
  return `<div class="q-bookwrap"><div class="q-book ${rt ? 'rt' : 'lf'}"><div class="q-facing" aria-hidden="true">${fg}</div>${pg}<i class="q-ribbon"></i></div><div class="q-side-lbl ${rt ? 'rt' : 'lf'}">${rt ? 'Right-hand page · الصفحة اليمنى' : 'Left-hand page · الصفحة اليسرى'}</div></div>`;
}
// Peruse overlay (Today and Quran tab): the page(s) these verses are on, the verses lit; ✕ closes it
function closePeek() { document.getElementById('qpeek')?.remove(); }
function openPeek(a, z, date = new Date()) {
  if (!QT || !QT.v[a - 1] || !QT.v[z - 1]) return;
  closePeek();
  const pm = prayerMap(date), d = document.createElement('div'); d.id = 'qpeek'; d.className = 'qpk';
  let p = QT.v[a - 1][2], spread = false;
  const label = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  d.innerHTML = '<div class="qpk-card" role="dialog" aria-modal="true" aria-label="Mushaf page"><div class="qpk-h"><b></b><button type="button" class="qpk-x" data-qpkx aria-label="Close the page">✕</button></div><div class="qpk-tools"><div class="qpk-modes" role="group" aria-label="Page layout"><button data-qpkmode="page">One page</button><button data-qpkmode="spread">Two pages</button></div><div class="qpk-tabs"></div></div><div class="qpk-body"></div></div>';
  document.body.appendChild(d);
  const show = (target, focusRange = false) => {
    p = clampPage(target);
    const first = spread ? oddOf(p) : p, step = spread ? 2 : 1, last = spread ? Math.min(604, first + 1) : p;
    d.querySelector('b').textContent = `Page ${first}${spread ? '–' + last : ''} · ${label}`;
    d.querySelectorAll('[data-qpkmode]').forEach(b => { const on = b.dataset.qpkmode === (spread ? 'spread' : 'page'); b.classList.toggle('on',on); b.setAttribute('aria-pressed', String(on)); });
    d.querySelector('.qpk-tabs').innerHTML = `<button data-qpkp="${first + step}" aria-label="Next page" ${first + step > 604 ? 'disabled' : ''}>◀</button>${nearPages(p).reverse().map(x => `<button class="${x >= first && x <= last ? 'on' : ''}" data-qpkp="${x}" aria-label="Page ${x}">${x}</button>`).join('')}<button data-qpkp="${first - step}" aria-label="Previous page" ${first - step < 1 ? 'disabled' : ''}>▶</button>`;
    const bd = d.querySelector('.qpk-body'), save = HL; HL = [a,z];
    bd.innerHTML = spread ? `<div class="q-spread">${pageHTML(first,'q-pg right',pm)}${pageHTML(last,'q-pg left',pm)}<i class="q-ribbon mid"></i></div>` : bookHTML(p, [a,z], pm); HL = save;
    bd.scrollTop = 0;
    if (focusRange) requestAnimationFrame(() => bd.querySelector('.q-book > .q-pg .q-hl, .q-spread .q-hl')?.scrollIntoView({block:'center'}));
  };
  const move = dir => { const next = (spread ? oddOf(p) : p) + dir * (spread ? 2 : 1); if (next >= 1 && next <= 604) show(next); };
  swipePages(d.querySelector('.qpk-body'), move);
  d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('[data-qpkx]')) { closePeek(); return; }
    const mode = e.target.closest('[data-qpkmode]'); if (mode) { spread = mode.dataset.qpkmode === 'spread'; show(p); return; }
    const t = e.target.closest('[data-qpkp]'); if (t && !t.disabled) show(+t.dataset.qpkp);
  });
  d.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); move(e.key === 'ArrowLeft' ? 1 : -1); } });
  show(p,true); d.querySelector('[data-qpkx]').focus({preventScroll:true});
}
addEventListener('keydown', e => { if (e.key === 'Escape') closePeek(); });
export async function renderQuran(el) {
  const s = st();
  if (!el.querySelector('.q-bar')) el.innerHTML = `<div class="q-bar"></div><div class="q-body"><p class="mute">Loading the Mushaf…</p></div><div class="q-meaning"></div>`;
  await load();
  HL = s.hl || null;
  const p = Math.min(604, Math.max(1, s.page)), read = D.quranRead || {}, n = Object.keys(read).length;
  const spread = s.stage === 'spread', first = spread ? oddOf(p) : p;
  const su = surahOn(first);
  el.querySelector('.q-bar').innerHTML = `
    <div class="q-stages" role="group" aria-label="View">${[['salah', 'Prayer verses'], ['text', 'Text'], ['page', 'Page'], ['spread', 'Two pages'], ['wird', 'الورد']].map(([k, l]) => `<button data-qs="${k}" class="${s.stage === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="q-nav">
      <button data-qgo="${spread ? 2 : 1}" aria-label="Next page" ${first + (spread ? 2 : 1) > 604 ? 'disabled' : ''}>◀</button>
      <div class="q-where"><b>${spread ? `${AN(first)}–${AN(Math.min(604, first + 1))}` : AN(p)}</b><span>${esc(su[1] || '')} · جزء ${AN(juzOn(first))}</span></div>
      <button data-qgo="${spread ? -2 : -1}" aria-label="Previous page" ${first <= 1 ? 'disabled' : ''}>▶</button>
    </div>
    <div class="q-slide"><input type="range" min="1" max="604" value="${p}" dir="rtl" aria-label="Go to page" id="qSlider"><span id="qSlideLbl" class="small mute"></span>
      <input type="number" min="1" max="604" value="${p}" id="qNum" aria-label="Page number"></div><div class="q-near" dir="ltr" aria-label="Nearby pages">${nearPages(p).reverse().map(x => `<button data-qjump="${x}" class="${x === p || (spread && x === first + 1) ? 'on' : ''}" aria-label="Page ${x}">${x}</button>`).join('')}</div>`;
  const body = el.querySelector('.q-body');
  await loadUnits(); TMAP = prayerMap();
  if (s.stage === 'salah') { el.querySelector('.q-near').hidden = el.querySelector('.q-nav').hidden = el.querySelector('.q-slide').hidden = true; el.querySelector('.q-meaning').innerHTML = ''; body.innerHTML = qPaneBar() + salahHTML(); return; }
  el.querySelector('.q-near').hidden = el.querySelector('.q-nav').hidden = el.querySelector('.q-slide').hidden = false;
  if (s.stage === 'wird') { if (!body.querySelector('iframe')) body.innerHTML = '<iframe class="q-wird" src="legacy/wird.html" title="Wird"></iframe>'; el.querySelector('.q-near').hidden = el.querySelector('.q-nav').hidden = el.querySelector('.q-slide').hidden = true; el.querySelector('.q-meaning').innerHTML = ''; return; }
  if (s.stage === 'text') body.innerHTML = `<div class="q-plain">${pageHTML(p, 'q-pg-plain')}</div>`;
  else if (s.stage === 'page') body.innerHTML = bookHTML(p, s.hl);
  else body.innerHTML = `<div class="q-spread">${pageHTML(first, 'q-pg right')}${first < 604 ? pageHTML(first + 1, 'q-pg left') : ''}<i class="q-ribbon mid"></i></div>`;
  const pages = spread ? [first, first + 1].filter(x => x <= 604) : [p];
  body.insertAdjacentHTML('beforeend', `<div class="q-read">${pages.map(x => `<button data-qread="${x}" class="${read[x] ? 'on' : 'pri'}">${read[x] ? `✓ Page ${x} read` : `I read page ${x}`}</button>`).join('')}<span class="small mute">${n} of 604 pages read · <button class="ghost" data-qmean>${s.meaning ? 'Hide' : 'Show'} meaning</button></span></div>`);
  const m = el.querySelector('.q-meaning');
  if (s.meaning) {
    await loadMeaning();
    m.innerHTML = '<h3>Meaning of this page</h3>' + pages.flatMap(x => QT.pages[x]).map(i => { const [sn, a, , , t] = QT.v[i]; return `<div class="q-mn"><div class="q-mar">${esc(t)} ﴿${AN(a)}﴾</div><div class="small mute">Pickthall · ${sn}:${a}</div><div>${esc(ENG[i] || '')}</div><div class="q-taf"><span class="small mute">تفسير الميسر</span><br>${esc(TAF[i] || '')}</div></div>`; }).join('');
  } else m.innerHTML = '';
}

function salahHTML() {
  const off = D.settings.qoff || 0, dt = new Date(); dt.setDate(dt.getDate() + off);
  const T = threadFor(dt), read = T.filter(x => x.st === 'read').length;
  const date = dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  const cards = PRAYERS.map(([en, ar, rgb], p) => `<div class="qu-pr" style="--c:${rgb}"><div class="qu-h"><b>${en}</b> <span>${ar}</span></div>${T.filter(x => x.p === p).map(x => slotHTML(x, off === 0, dt)).join('')}</div>`).join('');
  return `<div class="qu"><div class="qu-top"><button data-qday="-1" aria-label="Previous day">◀</button><div><b>${date}</b><div class="small mute">${read} of 10 read · one continuous thread through ${QU.length} units (≈ ${Math.round(QU.length / 10)} days)</div></div><button data-qday="1" aria-label="Next day">▶</button></div>${off ? '<p class="small"><button class="ghost" data-qday="0">Back to today</button></p>' : ''}${advBox()}${cards}
  <p class="small mute">Each rak'ah is exactly 3 verses, never crossing a surah; at the end of a surah the last rak'ah repeats a verse or two so it is still 3. A rak'ah you miss passes its verses to the next one. Light shade = rak'ah 1, dark = rak'ah 2.</p></div>`;
}

// Peruse: from a rak'ah card, an overlay with the Mushaf page and these verses lit
document.addEventListener('click', e => { const b = e.target.closest('[data-qpeek]'); if (!b) return; e.stopPropagation(); const [, a, z, day] = b.dataset.qpeek.split('|').map(Number); openPeek(a, z, Number.isFinite(day) ? dateFromDay(day) : new Date()); }, true);
export function bindQuran(el, rerender) {
  const go = p => { keep({ page: Math.min(604, Math.max(1, p)), hl: null }); rerender(); el.scrollTo?.(0, 0); window.scrollTo(0, 0); };
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const s = st();
    if (b.dataset.qs) { let page = s.page; if (b.dataset.qs === 'spread') page = oddOf(page); keep({ stage: b.dataset.qs, page }); rerender(); }
    if (b.dataset.qjump) go(s.stage === 'spread' ? oddOf(+b.dataset.qjump) : +b.dataset.qjump);
    if (b.dataset.qgo) go((s.stage === 'spread' ? oddOf(s.page) : s.page) + +b.dataset.qgo);
    if (b.dataset.qread) { const p = +b.dataset.qread; markPage(p, !(D.quranRead || {})[p]); }
    if (b.dataset.qmean !== undefined) { keep({ meaning: !s.meaning }); rerender(); }
    if (b.dataset.qday !== undefined) { const v = +b.dataset.qday; D.settings.qoff = v ? (D.settings.qoff || 0) + v : 0; rerender(); }
    if (b.dataset.qpage) { keep({ stage: 'page', page: +b.dataset.qpage }); rerender(); }
  });
  el.addEventListener('input', e => {
    if (e.target.id === 'qSlider') { const p = +e.target.value, su = surahOn(p); el.querySelector('#qSlideLbl').textContent = `Page ${p} · ${su ? su[3] : ''}`; el.querySelector('#qNum').value = p; }
  });
  el.addEventListener('change', e => {
    if (e.target.id === 'qSlider' || e.target.id === 'qNum') { const p = +e.target.value, s = st(); go(s.stage === 'spread' ? oddOf(p) : p); }
  });
  swipePages(el, dir => { const s = st(); if (!['page','spread','text'].includes(s.stage) || document.getElementById('qpeek')) return; go((s.stage === 'spread' ? oddOf(s.page) : s.page) + dir * (s.stage === 'spread' ? 2 : 1)); });
  // keyboard: left arrow = forward (Mushaf direction), right arrow = back
  addEventListener('keydown', e => {
    if (document.getElementById('qpeek') || !el.classList.contains('on') || e.target.matches('input,select,textarea')) return;
    const s = st(), step = s.stage === 'spread' ? 2 : 1, cur = s.stage === 'spread' ? oddOf(s.page) : s.page;
    if (e.key === 'ArrowLeft') go(cur + step); if (e.key === 'ArrowRight') go(cur - step);
  });
}
export const todayKey = () => ymd(new Date());

// ---- Today sheet: rak'ah verses inside each prayer row ----
let WIRD = null;
export function quranReady() { return Promise.all([load(), loadUnits(), QX ? 0 : fetch('content/qextra.json').then(r => r.json()).then(x => { QX = x.v || {}; }).catch(() => { QX = {}; }), WIRD ? 0 : fetch('legacy/wird.json').then(r => r.json()).then(x => { WIRD = x; }).catch(() => {})]); }
const PN = { Fajr: 0, Dhuhr: 1, Asr: 2, Maghrib: 3, Isha: 4 };
export function prayerVerses(date, name, open) {
  const p = PN[name]; if (p == null || !QU || !QT) return '';
  const T = threadFor(date).filter(x => x.p === p), [en, , rgb] = PRAYERS[p], isT = dayN(date) === dayN(new Date());
  return `<details class="tdx" data-tdk="${en}" data-grp="prayer" style="--c:${rgb}"${(window.TDO?.[en] ?? open) ? ' open' : ''}><summary class="${T.every(x => x.st === 'read') ? 'vdone' : ''}">${T.map(slotSum).join(' · ')}</summary>${T.map(x => slotHTML(x, isT, date)).join('')}</details>`;
}
// Wird: its own item at Fajr (morning) and at Isha (evening). Same text both times, ticked separately (bits 0-1 morning, 8-9 evening)
export function wirdBlock(date, ph, open) {
  if (!WIRD) return { html: '', done: false };
  let v = 0; try { v = (D.settings.wird || {})[ymd(date)] ?? JSON.parse(localStorage.getItem('wird') || '{}')[ymd(date)] ?? 0; } catch (e) {}
  const off = ph === 'pm' ? 8 : 0, all = WIRD.r.every((r, k) => v & (1 << (k + off)));
  const body = WIRD.r.map((r, k) => `<div class="qu-u wd"><div class="qu-meta"><span>${esc(r.n)}</span><button data-wird="${k + off}" class="${v & (1 << (k + off)) ? 'on' : 'pri'}">${v & (1 << (k + off)) ? '✓ Read' : 'Mark read'}</button></div><div class="qu-t">${r.t}</div></div>`).join('');
  return { done: all, html: `<details class="tdx" data-tdk="wird-${ph}" data-grp="prayer"${(window.TDO?.['wird-' + ph] ?? open) ? ' open' : ''}><summary class="${all ? 'vdone' : ''}">${esc(WIRD.title || 'الورد')}</summary>${body}</details>` };
}
export function quranDaySummary(date) { if (!QU) return ''; return `${threadFor(date).filter(x => x.st === 'read').length} of 10 rak'ah units read today`; }
export function quranAdvanceBox() { return QU ? advBox() : ''; }
export function toggleWird(date, k) { const key = ymd(date); let v = (D.settings.wird || {})[key]; if (v == null) { try { v = JSON.parse(localStorage.getItem('wird') || '{}')[key] || 0; } catch (e) { v = 0; } } const W = { ...(D.settings.wird || {}), [key]: v ^ (1 << k) }; D.settings.wird = W; saveSettings({ wird: W }); }
// shared clicks (Today sheet and the Prayer verses tab)
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.qslot) { const [p, r] = b.dataset.qslot.split('|').map(Number); markSlot(p, r); window.dispatchEvent(new Event('lp-rerender')); }
  const rr = () => window.dispatchEvent(new Event('lp-rerender')), today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (b.dataset.qml) { window.QML = b.dataset.qml; rr(); }
  if (b.dataset.qshow) { const S = { ...qshow() }; S[b.dataset.qshow] = !S[b.dataset.qshow]; D.settings.qshow = S; saveSettings({ qshow: S }); rr(); }
  if (b.dataset.qmove) { const [k, d] = b.dataset.qmove.split('|'), O = qorder(), i = O.indexOf(k), j = i + +d; if (j < 0 || j >= O.length) return; [O[i], O[j]] = [O[j], O[i]]; D.settings.qorder = O; saveSettings({ qorder: O }); rr(); return; }
  if (b.dataset.qed !== undefined) { QED = b.dataset.qed; if (QED) { const [g, k] = QED.split('|'), S = { ...qshow() }; if (k.length === 1 && !S[k]) { S[k] = true; D.settings.qshow = S; saveSettings({ qshow: S }); } } rr(); setTimeout(() => document.querySelector(`[data-qedin="${QED}"]`)?.focus(), 60); return; }
  const setE = (vk, k, t) => { const E = JSON.parse(JSON.stringify(D.settings.qedit || {})); E[vk] = { ...(E[vk] || {}) }; if (t === undefined) delete E[vk][k]; else E[vk][k] = t; if (!Object.keys(E[vk]).length) delete E[vk]; D.settings.qedit = E; saveSettings({ qedit: E }); QED = ''; rr(); };
  if (b.dataset.qedsave) { const [g, k, vk] = b.dataset.qedsave.split('|'), t = (document.querySelector(`[data-qedin="${g}|${k}"]`)?.value || '').trim(); setE(vk, k, t); return; }
  if (b.dataset.qedreset) { const [vk, k] = b.dataset.qedreset.split('|'); setE(vk, k, undefined); return; }
  const setN = (g, ni, t) => { const Q = { ...(D.settings.qnotes || {}) }, L = [...(Q['v' + g] || [])]; if (t == null) L.splice(ni, 1); else L[ni] = { ...L[ni], t }; Q['v' + g] = L; D.settings.qnotes = Q; saveSettings({ qnotes: Q }); QED = ''; rr(); };
  if (b.dataset.qnsave) { const [g, ni] = b.dataset.qnsave.split('|').map(Number), t = (document.querySelector(`[data-qedin="${g}|n${ni}"]`)?.value || '').trim(); if (t) setN(g, ni, t); return; }
  if (b.dataset.qndel) { const [g, ni] = b.dataset.qndel.split('|').map(Number); if (confirm('حذف هذه الملاحظة؟')) setN(g, ni, null); return; }
  if (b.dataset.qadd) { const g = +b.dataset.qadd; QADD.has(g) ? QADD.delete(g) : QADD.add(g); rr(); }
  const addV = (g, n) => { const Q = { ...(D.settings.qnotes || {}) }; Q['v' + g] = [...(Q['v' + g] || []), n]; D.settings.qnotes = Q; saveSettings({ qnotes: Q }); QADD.delete(+g); rr(); };
  if (b.dataset.qvnote) { const g = b.dataset.qvnote, i = document.querySelector(`[data-qvnotein="${g}"]`), t = (i?.value || '').trim(); if (t) addV(g, { kind: 'note', t, at: today() }); }
  if (b.dataset.qvlink) { const g = b.dataset.qvlink, i = document.querySelector(`[data-qvlinkin="${g}"]`), t = (i?.value || '').trim(); if (/^https?:\/\//i.test(t)) addV(g, { kind: 'link', t, at: today() }); else if (i) { i.value = ''; i.placeholder = 'الرابط لازم يبدأ بـ https://'; } }
  if (b.dataset.qpane) { const P = { ...qp() }; P[b.dataset.qpane] = !P[b.dataset.qpane]; D.settings.qpanes = P; saveSettings({ qpanes: P }); rr(); }
  if (b.dataset.qtag) { const [a, t] = b.dataset.qtag.split('|'); window.QTAG[a] = t; rr(); }
  const addN = (a, n) => { const Q = { ...(D.settings.qnotes || {}) }; Q[a] = [...(Q[a] || []), n]; D.settings.qnotes = Q; saveSettings({ qnotes: Q }); rr(); };
  if (b.dataset.qnote) { const a = b.dataset.qnote, i = document.querySelector(`[data-qnotein="${a}"]`), t = (i?.value || '').trim(); if (t) addN(a, { kind: 'note', t, tag: window.QTAG[a] || 'الكل', at: today() }); }
  if (b.dataset.qlink) { const a = b.dataset.qlink, i = document.querySelector(`[data-qlinkin="${a}"]`), t = (i?.value || '').trim(); if (/^https?:\/\//i.test(t)) addN(a, { kind: 'link', t, tag: window.QTAG[a] || 'الكل', at: today() }); else if (i) { i.setCustomValidity('Paste a link starting with https://'); i.reportValidity(); } }
  if (b.dataset.qsearch) window.open('https://www.google.com/search?q=' + encodeURIComponent('تفسير سورة ' + b.dataset.qsearch), '_blank');
  if (b.dataset.qadvgo !== undefined) { const i = b.parentElement.querySelector('[data-qadv]'); if (advanceTo(i.value)) window.dispatchEvent(new Event('lp-rerender')); else i.setCustomValidity('Type surah:verse, e.g. 2:45'), i.reportValidity(); }
});

// ---- Android overlay: today's unread rak'ah units as cards ----
// pop-up text: each verse, then the extras chosen in the Quran settings (same order), then the next verse
function verseWithExtras(a, b) { const S = qshow(), O = qorder(), X = QX || {}, E = D.settings.qedit || {}, Q = D.settings.qnotes || {}, out = [];
  const lab = { d: 'دعاء', f: 'المعنى', m: 'بالمصري', e: 'English', n: 'ملاحظتي' };
  for (let gi = a; gi <= b; gi++) { const v = QT.v[gi - 1], vk = `${v[0]}:${v[1]}`, e = X[vk] || {}, U = E[vk] || {}, lines = [`${v[4]} ﴿${AN(v[1])}﴾`];
    for (const k of O) { if (!S[k]) continue; if (k === 'n') { (Q['v' + gi] || []).forEach(n => lines.push(`◂ ${lab.n}: ${n.t}`)); continue; } const t = (k in U ? U[k] : e[k]) || ''; lines.push(t ? `◂ ${lab[k]}: ${t}` : `◂ ${lab[k]}: (لم يُكتب بعد)`); }
    out.push(lines.join('\n')); }
  return out.join('\n\n'); }
export function overlayVerseCards(date, onlyP) {
  if (!QU || !QT) return [];
  return threadFor(date).filter(x => x.st !== 'read' && x.u != null && (onlyP == null || x.p === onlyP)).map(x => {
    const [a, b] = QU[x.u], va = QT.v[a - 1], vb = QT.v[b - 1], [en, , rgb] = PRAYERS[x.p], [r, g, bl] = rgb.split(',').map(Number);
    return { id: `v|${x.p}|${x.r}`, kind: 'verses', title: `${en} · rak'ah ${x.r + 1} · ${QT.surahs[va[0] - 1][3]} ${va[0]}:${va[1]}${b > a ? '–' + vb[1] : ''}`,
      body: verseWithExtras(a, b), rtl: true, meaning: qshow().e ? null : ENG ? QT.v.slice(a - 1, b).map((v, i) => ENG[a - 1 + i]).join(' ') : null, color: (255 << 24) | (r << 16) | (g << 8) | bl };
  });
}
export function overlayMark(p, r) { const t = threadFor(new Date()).find(x => x.p === p && x.r === r); if (t && t.st !== 'read') markSlot(p, r); }
export { loadMeaning as quranMeaningReady };
// ---- AI tasks: which of the next days' rak'ah verses still lack a dua + Egyptian meaning (10 rak'ahs a day from the current position)
export function quranGaps(days = 6) { if (!QU || !QT || !QX) return []; const pos = qs().pos, out = [];
  for (let d = 0; d < days; d++) { const us = QU.slice(pos + d * 10, pos + d * 10 + 10); if (!us.length) break;
    const refs = []; us.forEach(([a, b]) => { for (let g = a; g <= b; g++) { const v = QT.v[g - 1], k = `${v[0]}:${v[1]}`; if (!refs.includes(k)) refs.push(k); } });
    const miss = refs.filter(k => !(QX[k] && QX[k].d && QX[k].m)); if (miss.length) out.push({ day: d, refs: miss, from: miss[0], to: miss[miss.length - 1] }); }
  return out; }
