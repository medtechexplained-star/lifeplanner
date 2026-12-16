// Books place: today's reading from the 52-week plan (author's words only; explanations come later, clearly separated),
// plus the full library. "Your own books" (upload) comes in a later session.
import { D, DEMO, sb, saveSettings, SUPABASE_URL } from './store.js';
import { ymd, parseYmd } from './engine.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let PLAN = null, IDX = null; const BOOK = {}; const STUDY = {}, QS = {}, PICK = {}, POS = {}; let busy = '';
const KINDS = [['summary', 'Summary'], ['explain', 'Explained & annotated'], ['mcq', 'Questions (MCQs)']];
const para = s => esc(s).split(/\n\n+/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
async function loadStudy(keys) { const need = keys.filter(k => !(k in STUDY)); if (!need.length || DEMO) return; need.forEach(k => STUDY[k] = {}); const { data } = await sb.from('book_study').select('key,kind,body').in('key', need); (data || []).forEach(r => STUDY[r.key][r.kind] = r.body); }
async function loadQs(keys) { const need = keys.filter(k => !(k in QS)); if (!need.length || DEMO) return; need.forEach(k => QS[k] = null); const { data } = await sb.from('book_study').select('key,body').eq('kind', 'q').in('key', need); (data || []).forEach(r => { try { QS[r.key] = JSON.parse(r.body); } catch (e) {} }); }
const book = async id => BOOK[id] ||= await (await fetch(`legacy/books/${id}.json`)).json();

async function sectionHTML(s, reader) { const b = await book(s.b), k = `${s.b}:${s.from}-${s.to}`, st = STUDY[k] || {};
    const box = `<div class="bk-study"><div class="bk-sh">📘 Study box <span class="small mute">· written by Claude, not the author</span></div>
      <div class="row">${KINDS.map(([kind, n]) => `<button data-bs="${k}|${kind}" class="${st[kind] ? 'on' : ''}" ${busy ? 'disabled' : ''}>${busy === k + '|' + kind ? 'Writing…' : (st[kind] ? '✓ ' : '') + n}</button>`).join('')}</div>
      ${KINDS.filter(([kind]) => st[kind]).map(([kind, n]) => `<details ${kind === 'summary' ? 'open' : ''}><summary>${n}</summary><div class="bk-sb">${para(st[kind])}</div></details>`).join('')}</div>`;
    const all = !reader && !!(D.settings.booksReadAll), n = s.to - s.from + 1, pos = Math.min(n - 1, POS[k] || 0);
    let body;
    if (all) body = b.p.slice(s.from, s.to + 1).map(t => `<p class="bk-p">${esc(t)}</p>`).join('');
    else {
      const i = s.from + pos, qk = `${s.b}:p${i}`, q = QS[qk], pk = PICK[qk];
      const prev = pos ? `<details class="bk-prev"><summary>Earlier parts (${pos})</summary>${b.p.slice(s.from, i).map(t => `<p class="bk-p">${esc(t)}</p>`).join('')}</details>` : '';
      const qhtml = !q ? `<button data-bq="${qk}" ${busy ? 'disabled' : ''}>${busy === qk ? 'Writing a question…' : '❓ Check my understanding'}</button>`
        : `<div class="bk-q"><b>${esc(q.q)}</b><div class="mc-opts">${q.o.map((o, j) => `<button data-bqa="${qk}|${j}" class="${pk === undefined ? '' : j === q.c ? 'right' : j === pk ? 'wrong' : 'dim'}" ${pk === undefined ? '' : 'disabled'}><span>${'ABCDE'[j]}</span>${esc(o)}</button>`).join('')}</div>${pk === undefined ? '' : `<p class="small">${pk === q.c ? '✓ ' : '✗ '}${esc(q.why || '')}</p>`}</div>`;
      body = `${prev}<div class="bk-step"><span class="small mute">Part ${pos + 1} of ${n}</span><p class="bk-p">${esc(b.p[i])}</p>${qhtml}
        <div class="row" style="margin-top:8px">${pos ? `<button class="ghost" data-bpos="${k}|${pos - 1}">← Back</button>` : ''}${pos < n - 1 ? `<button class="pri" data-bpos="${k}|${pos + 1}">Next part →</button>` : '<span class="small mute">End of today\'s passages for this book.</span>'}</div></div>`;
    }
    return `<h3>${esc(b.title)} <span class="mute small">· ${esc(b.author)} · ${reader ? `${b.p.length} passages` : `passages ${s.from + 1}–${s.to + 1} of ${b.p.length}`}</span></h3>` + (reader ? '' : box) + body; }

export const SUBJECTS = [ // reading subjects inside Education (group → colour)
  ['med', 'Medical classics', 'medicine', ['Medicine']],
  ['sci', 'Science', 'science', ['Science', 'Physics']],
  ['phil', 'Philosophy & religion', 'philosophy', ['Philosophy', 'Religion']],
  ['hum', 'History & politics', 'humanities', ['Politics', 'History']],
  ['lang', 'Languages', 'languages', ['Spanish', 'German', 'Languages']],
];
export async function renderBooks(el, sub) {
  PLAN ||= await (await fetch('legacy/books/plan.json')).json();
  IDX ||= await (await fetch('legacy/books/index.json')).json();
  if (sub.book) { // in-app reader, part by part
    const b = await book(sub.book), n = b.p.length, k = `${sub.book}:0-${n - 1}`;
    if (POS[k] === undefined) POS[k] = (D.settings.bookPos || {})[sub.book] || 0;
    await loadQs([`${sub.book}:p${POS[k]}`]);
    el.innerHTML = `<div class="ed-nav"><button class="ghost" data-bback>← ${esc(sub.subjName || 'Library')}</button><span class="small mute">${Math.round(100 * (POS[k] + 1) / n)}% read</span></div><div class="card bk">${await sectionHTML({ b: sub.book, from: 0, to: n - 1 }, true)}</div>`;
    return;
  }
  if (sub.areas) { // one subject's library
    const list = IDX.filter(b => sub.areas.includes(b.area)), pos = D.settings.bookPos || {};
    el.innerHTML = `<div class="bk-lib">${list.map(b => `<button class="card bk-book" data-bopen="${b.id}"><b>${esc(b.title)}</b><span class="small mute">${esc(b.author)} · ${b.n} passages</span><div class="ed-bar"><i style="width:${Math.round(100 * (pos[b.id] || 0) / b.n)}%"></i></div><span class="small">${pos[b.id] ? `Continue · part ${pos[b.id] + 1}` : 'Start reading'}</span></button>`).join('')}
      <div class="card mute"><b>Add books</b><span class="small">Put PDFs or EPUBs in Clauder → 11 Education Sources → the matching subject folder. They appear here after the next build session.</span></div></div>`;
    return;
  }
  PLAN ||= await (await fetch('legacy/books/plan.json')).json();
  IDX ||= await (await fetch('legacy/books/index.json')).json();
  const start = parseYmd(PLAN.start), today = parseYmd(ymd(new Date()));
  let d = Math.round((today - start) / 864e5); const before = d < 0; if (before) d = 0;
  const off = +(sub?.day ?? 0), di = Math.max(0, Math.min(PLAN.days.length - 1, d + off));
  const day = PLAN.days.find(x => x.d === di) || { s: [] }, done = (D.settings.booksRead || {})[di];
  const parts = [];
  await loadStudy(day.s.map(s => `${s.b}:${s.from}-${s.to}`));
  await loadQs(day.s.flatMap(s => Array.from({ length: s.to - s.from + 1 }, (_, j) => `${s.b}:p${s.from + j}`)));
  for (const s of day.s) parts.push(await sectionHTML(s, false));
  const week = Math.floor(di / 7) + 1;
  el.innerHTML = `<div class="head"><div><h1>Books</h1><div class="mute">${before ? `Your 52-week plan starts ${start.toDateString().slice(0, 10)}. Here is day 1 as a preview.` : `Week ${week} · day ${di + 1} of ${PLAN.days.length}`}</div></div>
    <div class="daynav"><button class="ghost" data-ball>${D.settings.booksReadAll ? 'Step by step' : 'Show all at once'}</button><button data-bday="${off - 1}" aria-label="Previous day">‹</button>${off ? '<button data-bday="0">Today</button>' : ''}<button data-bday="${off + 1}" aria-label="Next day">›</button></div></div>
    <div class="card bk">${parts.length ? `<div class="row" style="margin-bottom:10px"><button class="${done ? '' : 'pri'}" data-bdone="${di}">${done ? '✓ Read' : 'I have read today\'s passages'}</button></div>` : ''}${parts.join('') || '<p>No reading planned for this day.</p>'}
      <div class="row" style="margin-top:14px"><button class="${done ? '' : 'pri'}" data-bdone="${di}">${done ? '✓ Read' : 'I have read today\'s passages'}</button></div>
      <p class="small mute">The passages are the author's own words. The Study box is written by Claude and kept separate; each one is saved once written, so it costs nothing to reopen.</p></div>
    <h2>Library</h2><div class="bk-lib">${IDX.map(b => `<a class="card" href="legacy/reader.html?b=${b.id}" target="_blank" rel="noopener"><b>${esc(b.title)}</b><span class="small mute">${esc(b.author)} · ${esc(b.area)} · ${b.n} passages</span></a>`).join('')}
      <div class="card mute"><b>Your own books</b><span class="small">Upload a PDF or EPUB: coming next session.</span></div></div>`;
}
export function bindBooks(el, state, rerender) {
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ball !== undefined) { saveSettings({ booksReadAll: !D.settings.booksReadAll }); return; }
    if (b.dataset.bopen) { state.book = b.dataset.bopen; rerender(); window.scrollTo(0, 0); return; }
    if (b.dataset.bback !== undefined) { state.book = null; rerender(); return; }
    if (b.dataset.bpos) { const [k, p] = b.dataset.bpos.split('|'); POS[k] = +p; if (state.book && k.startsWith(state.book + ':0-')) saveSettings({ bookPos: { ...(D.settings.bookPos || {}), [state.book]: +p } }); rerender(); el.querySelector('.bk-step')?.scrollIntoView({ block: 'start' }); return; }
    if (b.dataset.bqa) { const [qk, j] = b.dataset.bqa.split('|'); PICK[qk] = +j; rerender(); return; }
    if (b.dataset.bq) { const qk = b.dataset.bq; if (DEMO) return alert('Demo mode'); const [bid, pi] = qk.split(':p'); const bk = await book(bid);
      busy = qk; rerender();
      try { const { data: { session } } = await sb.auth.getSession();
        const r = await fetch(SUPABASE_URL + '/functions/v1/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
          body: JSON.stringify({ mode: 'book', kind: 'q', title: bk.title, author: bk.author, text: bk.p[+pi] }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
        const m = d.text.match(/\{[\s\S]*\}/); const q = JSON.parse(m[0]); if (!q.q || !Array.isArray(q.o)) throw new Error('bad question');
        QS[qk] = q; await sb.from('book_study').upsert({ user_id: D.user.id, key: qk, kind: 'q', body: JSON.stringify(q) }, { onConflict: 'user_id,key,kind' });
      } catch (err) { alert('Could not write a question: ' + err.message); }
      busy = ''; rerender(); return; }
    if (b.dataset.bs) { const [k, kind] = b.dataset.bs.split('|'); if ((STUDY[k] || {})[kind]) return; if (DEMO) return alert('Demo mode');
      const [bid, rng] = k.split(':'), [from, to] = rng.split('-').map(Number), bk = await book(bid);
      busy = b.dataset.bs; rerender();
      try { const { data: { session } } = await sb.auth.getSession();
        const r = await fetch(SUPABASE_URL + '/functions/v1/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
          body: JSON.stringify({ mode: 'book', kind, title: bk.title, author: bk.author, text: bk.p.slice(from, to + 1).join('\n\n') }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
        (STUDY[k] ||= {})[kind] = d.text; await sb.from('book_study').upsert({ user_id: D.user.id, key: k, kind, body: d.text }, { onConflict: 'user_id,key,kind' });
      } catch (err) { alert('Could not write the study box: ' + err.message); }
      busy = ''; rerender(); return; }
    if (b.dataset.bday !== undefined) { state.day = +b.dataset.bday; rerender(); }
    if (b.dataset.bdone) { const r = { ...(D.settings.booksRead || {}) }; if (r[b.dataset.bdone]) delete r[b.dataset.bdone]; else r[b.dataset.bdone] = ymd(new Date()); saveSettings({ booksRead: r }); }
  });
}
