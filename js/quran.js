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
function todayMap() { const m = {}; if (!QU) return m; for (const x of threadFor(new Date())) if (x.u != null) { const [a, b] = QU[x.u]; for (let g = a; g <= b; g++) m[g] = [x.p, x.r]; } return m; }
// ---- Swipe pages inside each rak'ah (right-to-left): verses → dua → meaning → my notes. Pages appear only where content exists.
const TAGS = ['أ', 'ب', 'ج'];
const qp = () => ({ dua: true, mean: true, mine: true, ...(D.settings.qpanes || {}) });
window.QML = window.QML || null; window.QTAG = window.QTAG || {};
function slotHTML(x, dayOk) {
  if (x.u == null) return `<div class="qu-u r${x.r + 1} missed"><div class="qu-meta"><span>Rak'ah ${x.r + 1} · missed: its verses moved on to the next rak'ah</span></div></div>`;
  const [a, b] = QU[x.u], va = QT.v[a - 1], vb = QT.v[b - 1], on = x.st === 'read';
  const vs = QT.v.slice(a - 1, b), key = v => `${v[0]}:${v[1]}`, X = QX || {}, ex = vs.map(v => X[key(v)] || null), P = qp();
  const txt = vs.map(v => `${esc(v[4])} <span class="q-n">${AN(v[1])}</span>`).join(' ');
  const btn = dayOk && x.st !== 'future' ? `<button data-qslot="${x.p}|${x.r}" class="${on ? 'on' : 'pri'}">${on ? '✓ Read' : 'Mark read'}</button>` : '';
  const meta = `<div class="qu-meta"><span>Rak'ah ${x.r + 1} · ${esc(QT.surahs[va[0] - 1][3])} ${va[0]}:${va[1]}${b > a ? '–' + vb[1] : ''} · p.${va[2]}</span><span>${btn}</span></div>`;
  const main = `<div class="qmain">${window.fzBar ? window.fzBar('q') : ''}<div class="qu-t">${txt}</div>${btn && b - a >= 1 ? `<div class="qu-end">${btn}</div>` : ''}</div>`, pages = [];
  const tag = i => vs.length > 1 ? `<b class="qtg">${TAGS[i] || i + 1}</b>` : '';
  if (P.dua && ex.some(e => e?.d)) pages.push(`<div class="qsw-p qsw-dua" dir="rtl"><div class="qsw-h">أدعية تناسب الآيات</div>${vs.map((v, i) => ex[i]?.d ? `<div class="qsw-c">${tag(i)}<span class="qsw-s">${esc(v[1] + '')} · ${esc(ex[i].s || '')}</span><p class="qsw-d">${esc(ex[i].d)}</p></div>` : '').join('')}</div>`);
  if (P.mean && ex.some(e => e?.f || e?.m || e?.e)) { const has = { m: ex.some(e => e?.m), f: ex.some(e => e?.f), e: ex.some(e => e?.e) }, L = (window.QML && has[window.QML]) ? window.QML : has.m ? 'm' : 'f';
    pages.push(`<div class="qsw-p qsw-mean" dir="rtl"><div class="qsw-h">المعنى</div><div class="qsw-l">${[['f', 'الفصحى الميسرة'], ['m', 'العامية المصرية'], ['e', 'English']].filter(([k]) => has[k]).map(([k, l]) => `<button data-qml="${k}" class="${k === L ? 'on' : ''}">${l}</button>`).join('')}</div>${vs.map((v, i) => ex[i]?.[L] ? `<div class="qsw-c">${tag(i)}<span class="qsw-s">${esc(v[1] + '')}</span><p class="qsw-t"${L === 'e' ? ' dir="ltr"' : ''}>${esc(ex[i][L])}</p></div>` : '').join('')}<div class="qsw-s">${L === 'f' ? 'التفسير الميسر' : L === 'e' ? 'Pickthall' : 'مسودة بالعامية للمراجعة'}</div></div>`); }
  if (P.mine) { const N = (D.settings.qnotes || {})[a] || [], tg = window.QTAG[a] || (vs.length > 1 ? 'الكل' : '');
    pages.push(`<div class="qsw-p qsw-mine" dir="rtl"><div class="qsw-h">إضافاتي</div>${vs.length > 1 ? `<div class="qsw-l">عن: ${[...TAGS.slice(0, vs.length), 'الكل'].map(t => `<button data-qtag="${a}|${t}" class="${t === tg ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}
      <textarea data-qnotein="${a}" rows="2" placeholder="ملاحظة أو تأمل…"></textarea><div class="qsw-a"><button class="pri" data-qnote="${a}">حفظ الملاحظة</button><button data-qsearch="${esc(QT.surahs[va[0] - 1][3])} ${va[1]}">🔍 بحث عن تفسيرها</button></div>
      <div class="qsw-a"><input data-qlinkin="${a}" placeholder="رابط (يوتيوب أو مقال)" dir="ltr"><button data-qlink="${a}">حفظ الرابط</button></div>
      <div class="qsw-a"><button disabled title="قريبًا">🎙 تسجيل صوت · قريبًا</button><button disabled title="قريبًا">🖌 رسم · قريبًا</button></div>
      ${N.map(n => `<div class="qsw-c"><span class="qsw-s">${esc(n.tag || '')} · ${esc(n.at || '')}</span>${n.kind === 'link' ? `<p class="qsw-t" dir="ltr"><a href="${esc(n.t)}" target="_blank" rel="noopener">${esc(n.t)}</a></p>` : `<p class="qsw-t">${esc(n.t)}</p>`}</div>`).join('')}</div>`); }
  // the verses stay in view; only the extras (dua · meaning · my notes) swipe beside them (below them on a narrow screen)
  const dots = pages.length > 1 ? `<div class="qsw-dots" dir="rtl" aria-hidden="true">${pages.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}<span>${pages.length} صفحات ←</span></div>` : '';
  const side = pages.length ? `<div class="qgrip" title="اسحب لتغيير العرض · drag to resize" aria-hidden="true"></div><div class="qside">${window.fzBar ? window.fzBar('x') : ''}<div class="qsw" dir="rtl" data-k="q${a}|${x.p}|${x.r}">${pages.join('')}</div>${dots}</div>` : '';
  return `<div class="qu-u r${x.r + 1}${on ? ' done' : ''}">${meta}<div class="qsplit${pages.length ? '' : ' solo'}" dir="rtl">${main}${side}</div></div>`;
}
export function qPaneBar() { const P = qp(); return `<div class="qpb small"><span>صفحات كل ركعة:</span>${[['dua', 'أدعية'], ['mean', 'المعنى'], ['mine', 'إضافاتي']].map(([k, l]) => `<button data-qpane="${k}" class="${P[k] ? 'on' : ''}" aria-pressed="${P[k]}">${P[k] ? '✓ ' : ''}${l}</button>`).join('')}</div>`; }
const slotSum = x => { if (x.u == null) return `R${x.r + 1} missed`; const [a, b] = QU[x.u], va = QT.v[a - 1], vb = QT.v[b - 1]; return `R${x.r + 1} ${QT.surahs[va[0] - 1][3]} ${va[0]}:${va[1]}${b > a ? '–' + vb[1] : ''}${x.st === 'read' ? ' ✓' : ''}`; };
const advBox = () => `<div class="qu-adv small"><span class="mute">Thread is at <b>${esc(threadRef())}</b>. Read more in a Quran session?</span> <input data-qadv placeholder="read up to e.g. 2:45" size="16"> <button data-qadvgo>Move thread</button></div>`;
let TMAP = {};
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

function pageHTML(p, cls) {
  if (!QT.pages[p]) return '';
  let h = '';
  for (const i of QT.pages[p]) {
    const [s, a, , , t] = QT.v[i];
    if (a === 1) { const su = QT.surahs[s - 1]; h += `</div><div class="q-shead">${esc(su[1])}</div>${s !== 1 && s !== 9 ? '<div class="q-basm">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>' : ''}<div class="q-text">`; }
    const tm = TMAP[i + 1], st2 = tm ? ` style="background:rgba(${PRAYERS[tm[0]][2]},${tm[1] ? .38 : .16})" title="${PRAYERS[tm[0]][0]} · rak'ah ${tm[1] + 1}"` : '';
    h += `<span class="q-v"${st2}>${esc(t)}</span> <span class="q-n">${AN(a)}</span> `;
  }
  return `<article class="${cls}" data-p="${p}"><div class="q-text">${h}</div><div class="q-pno">${AN(p)}</div></article>`.replace('<div class="q-text"></div>', '');
}

export async function renderQuran(el) {
  const s = st();
  if (!el.querySelector('.q-bar')) el.innerHTML = `<div class="q-bar"></div><div class="q-body"><p class="mute">Loading the Mushaf…</p></div><div class="q-meaning"></div>`;
  await load();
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
      <input type="number" min="1" max="604" value="${p}" id="qNum" aria-label="Page number"></div>`;
  const body = el.querySelector('.q-body');
  await loadUnits(); TMAP = todayMap();
  if (s.stage === 'salah') { el.querySelector('.q-nav').hidden = el.querySelector('.q-slide').hidden = true; el.querySelector('.q-meaning').innerHTML = ''; body.innerHTML = qPaneBar() + salahHTML(); return; }
  el.querySelector('.q-nav').hidden = el.querySelector('.q-slide').hidden = false;
  if (s.stage === 'wird') { if (!body.querySelector('iframe')) body.innerHTML = '<iframe class="q-wird" src="legacy/wird.html" title="Wird"></iframe>'; el.querySelector('.q-nav').hidden = el.querySelector('.q-slide').hidden = true; el.querySelector('.q-meaning').innerHTML = ''; return; }
  if (s.stage === 'text') body.innerHTML = `<div class="q-plain">${pageHTML(p, 'q-pg-plain')}</div>`;
  else if (s.stage === 'page') body.innerHTML = `<div class="q-one">${pageHTML(p, 'q-pg')}</div>`;
  else body.innerHTML = `<div class="q-spread">${pageHTML(first, 'q-pg right')}${first < 604 ? pageHTML(first + 1, 'q-pg left') : ''}</div>`;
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
  const cards = PRAYERS.map(([en, ar, rgb], p) => `<div class="qu-pr" style="--c:${rgb}"><div class="qu-h"><b>${en}</b> <span>${ar}</span></div>${T.filter(x => x.p === p).map(x => slotHTML(x, off === 0)).join('')}</div>`).join('');
  return `<div class="qu"><div class="qu-top"><button data-qday="-1" aria-label="Previous day">◀</button><div><b>${date}</b><div class="small mute">${read} of 10 read · one continuous thread through ${QU.length} units (≈ ${Math.round(QU.length / 10)} days)</div></div><button data-qday="1" aria-label="Next day">▶</button></div>${off ? '<p class="small"><button class="ghost" data-qday="0">Back to today</button></p>' : ''}${advBox()}${cards}
  <p class="small mute">Each rak'ah is exactly 3 verses, never crossing a surah; at the end of a surah the last rak'ah repeats a verse or two so it is still 3. A rak'ah you miss passes its verses to the next one. Light shade = rak'ah 1, dark = rak'ah 2.</p></div>`;
}

export function bindQuran(el, rerender) {
  const go = p => { keep({ page: Math.min(604, Math.max(1, p)) }); rerender(); el.scrollTo?.(0, 0); window.scrollTo(0, 0); };
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const s = st();
    if (b.dataset.qs) { let page = s.page; if (b.dataset.qs === 'spread') page = oddOf(page); keep({ stage: b.dataset.qs, page }); rerender(); }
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
  // keyboard: left arrow = forward (Mushaf direction), right arrow = back
  addEventListener('keydown', e => {
    if (!el.classList.contains('on') || e.target.matches('input,select,textarea')) return;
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
  let wird = '';
  if (p === 0 && WIRD) { let v = 0; try { v = (D.settings.wird || {})[ymd(date)] ?? JSON.parse(localStorage.getItem('wird') || '{}')[ymd(date)] ?? 0; } catch (e) {}
    wird = WIRD.r.map((r, k) => `<div class="qu-u wd"><div class="qu-meta"><span>${esc(r.n)}</span><button data-wird="${k}" class="${v & (1 << k) ? 'on' : 'pri'}">${v & (1 << k) ? '✓ Read' : 'Mark read'}</button></div><div class="qu-t">${r.t}</div></div>`).join(''); }
  return `<details class="tdx" data-tdk="${en}" data-grp="prayer" style="--c:${rgb}"${(window.TDO?.[en] ?? open) ? ' open' : ''}><summary class="${T.every(x => x.st === 'read') ? 'vdone' : ''}">${T.map(slotSum).join(' · ')}${p === 0 ? ' · الورد' : ''}</summary>${T.map(x => slotHTML(x, isT)).join('')}${wird}</details>`;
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
  if (b.dataset.qpane) { const P = { ...qp() }; P[b.dataset.qpane] = !P[b.dataset.qpane]; D.settings.qpanes = P; saveSettings({ qpanes: P }); rr(); }
  if (b.dataset.qtag) { const [a, t] = b.dataset.qtag.split('|'); window.QTAG[a] = t; rr(); }
  const addN = (a, n) => { const Q = { ...(D.settings.qnotes || {}) }; Q[a] = [...(Q[a] || []), n]; D.settings.qnotes = Q; saveSettings({ qnotes: Q }); rr(); };
  if (b.dataset.qnote) { const a = b.dataset.qnote, i = document.querySelector(`[data-qnotein="${a}"]`), t = (i?.value || '').trim(); if (t) addN(a, { kind: 'note', t, tag: window.QTAG[a] || 'الكل', at: today() }); }
  if (b.dataset.qlink) { const a = b.dataset.qlink, i = document.querySelector(`[data-qlinkin="${a}"]`), t = (i?.value || '').trim(); if (/^https?:\/\//i.test(t)) addN(a, { kind: 'link', t, tag: window.QTAG[a] || 'الكل', at: today() }); else if (i) { i.setCustomValidity('Paste a link starting with https://'); i.reportValidity(); } }
  if (b.dataset.qsearch) window.open('https://www.google.com/search?q=' + encodeURIComponent('تفسير سورة ' + b.dataset.qsearch), '_blank');
  if (b.dataset.qadvgo !== undefined) { const i = b.parentElement.querySelector('[data-qadv]'); if (advanceTo(i.value)) window.dispatchEvent(new Event('lp-rerender')); else i.setCustomValidity('Type surah:verse, e.g. 2:45'), i.reportValidity(); }
});

// ---- Android overlay: today's unread rak'ah units as cards ----
export function overlayVerseCards(date, onlyP) {
  if (!QU || !QT) return [];
  return threadFor(date).filter(x => x.st !== 'read' && x.u != null && (onlyP == null || x.p === onlyP)).map(x => {
    const [a, b] = QU[x.u], va = QT.v[a - 1], vb = QT.v[b - 1], [en, , rgb] = PRAYERS[x.p], [r, g, bl] = rgb.split(',').map(Number);
    return { id: `v|${x.p}|${x.r}`, kind: 'verses', title: `${en} · rak'ah ${x.r + 1} · ${QT.surahs[va[0] - 1][3]} ${va[0]}:${va[1]}${b > a ? '–' + vb[1] : ''}`,
      body: QT.v.slice(a - 1, b).map(v => `${v[4]} ﴿${AN(v[1])}﴾`).join(' '), rtl: true, meaning: ENG ? QT.v.slice(a - 1, b).map((v, i) => ENG[a - 1 + i]).join(' ') : null, color: (255 << 24) | (r << 16) | (g << 8) | bl };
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
