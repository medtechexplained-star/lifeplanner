// Shopping & bills: repeat reminders (food, clothes, household, travel, bills).
// Items live in settings.shop (private, synced via Supabase) — never in this public repo.
// item = { id, name, cat, every (days, 0 = one-off), next ('YYYY-MM-DD' or '' = no date yet), where, note, last, off }
import { ymd, addDays, parseYmd } from './engine.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const SHOP_CATS = { food: ['🥫', 'Food & groceries'], home: ['🧴', 'Household & toiletries'], clothes: ['👕', 'Clothes'], travel: ['✈️', 'Travel & tickets'], bills: ['💡', 'Bills & utilities'], other: ['📦', 'Other'] };
const EVERY = [[0, 'Once'], [3, 'Every 3 days'], [7, 'Weekly'], [14, 'Every 2 weeks'], [28, 'Every 4 weeks'], [30, 'Monthly'], [91, 'Every 3 months'], [182, 'Every 6 months'], [365, 'Yearly']];
const everyL = n => (EVERY.find(e => e[0] === +n) || [0, `Every ${n} days`])[1];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const nice = k => { if (!k) return 'no date yet'; const d = parseYmd(k); return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
const daysTo = (k, today) => k ? Math.round((parseYmd(k) - parseYmd(today)) / 864e5) : null;
// Monthly items keep their day of the month (bills); others just add N days.
const nextAfter = (it, from) => { const n = +it.every; if (!n) return ''; if (n === 30) { const d = parseYmd(from); d.setMonth(d.getMonth() + 1); return ymd(d); } return ymd(addDays(parseYmd(from), n)); };

export const shopItems = S => (S.shop || []).filter(i => !i.off);
export const shopDue = (S, today) => shopItems(S).filter(i => i.next && i.next <= today);

export function renderShop(S, today) {
  const items = shopItems(S), due = items.filter(i => i.next && i.next <= today).sort((a, b) => a.next < b.next ? -1 : 1);
  const soon = items.filter(i => i.next && i.next > today && daysTo(i.next, today) <= 7).sort((a, b) => a.next < b.next ? -1 : 1);
  const undated = items.filter(i => !i.next && +i.every);
  const list = items.filter(i => !+i.every && !i.next); // one-off shopping list
  const row = (i, showWhen = true) => { const d = daysTo(i.next, today), c = SHOP_CATS[i.cat] || SHOP_CATS.other;
    const when = !i.next ? '<span class="mute">set a date</span>' : d < 0 ? `<b class="late">${-d} day${d === -1 ? '' : 's'} overdue</b>` : d === 0 ? '<b>today</b>' : `in ${d} day${d === 1 ? '' : 's'} · ${nice(i.next)}`;
    return `<li class="sh-it" data-sid="${esc(i.id)}"><div class="sh-main"><span class="sh-ic">${c[0]}</span><div><b>${esc(i.name)}</b><div class="small mute">${esc(everyL(i.every))}${i.where ? ' · ' + esc(i.where) : ''}${showWhen ? ' · ' + when : ''}${i.last ? ' · last ' + nice(i.last) : ''}</div>${i.note ? `<div class="small">${esc(i.note)}</div>` : ''}</div></div>
      <div class="sh-act"><button class="pri" data-shdone="${esc(i.id)}">${i.cat === 'bills' ? 'Paid' : +i.every ? 'Bought' : 'Got it'}</button>${+i.every && i.next ? `<button class="ghost" data-shskip="${esc(i.id)}" title="Not this time: move to the next date">Skip</button>` : ''}<input type="date" data-shdate="${esc(i.id)}" value="${esc(i.next || '')}" aria-label="Next date for ${esc(i.name)}"><button class="ghost" data-shoff="${esc(i.id)}" title="Hide this item (kept in Hidden, can be restored)">Hide</button></div></li>`; };
  const byCat = Object.entries(SHOP_CATS).map(([k, [ic, nm]]) => { const xs = items.filter(i => (i.cat || 'other') === k && +i.every); return xs.length ? `<details class="sh-cat"><summary>${ic} ${nm} <span class="mute">(${xs.length})</span></summary><ul class="sh-ul">${xs.sort((a, b) => (a.next || 'z') < (b.next || 'z') ? -1 : 1).map(i => row(i)).join('')}</ul></details>` : ''; }).join('');
  const hidden = (S.shop || []).filter(i => i.off);
  return `<h1>Shopping & bills</h1>
  <div class="card"><h2 style="margin-top:0">Due now ${due.length ? `<span class="pill">${due.length}</span>` : ''}</h2>${due.length ? `<ul class="sh-ul">${due.map(i => row(i)).join('')}</ul>` : '<p class="mute">Nothing due today ✓</p>'}
  ${soon.length ? `<h3>Next 7 days</h3><ul class="sh-ul">${soon.map(i => row(i)).join('')}</ul>` : ''}</div>
  <div class="card"><h2 style="margin-top:0">Shopping list <span class="small mute">(one-off things)</span></h2>${list.length ? `<ul class="sh-ul">${list.map(i => row(i, false)).join('')}</ul>` : '<p class="mute">Empty. Add something below.</p>'}</div>
  ${undated.length ? `<div class="card"><h2 style="margin-top:0">Needs a date</h2><p class="small mute">Pick the next date once (e.g. the day the bill is due) and it repeats from then.</p><ul class="sh-ul">${undated.map(i => row(i)).join('')}</ul></div>` : ''}
  <div class="card"><h2 style="margin-top:0">Add</h2><div class="sh-add">
    <input id="shName" placeholder="e.g. Baladi bread, Electricity top-up, Flights to Cairo" aria-label="Item">
    <select id="shCat" aria-label="Category">${Object.entries(SHOP_CATS).map(([k, [ic, nm]]) => `<option value="${k}">${ic} ${nm}</option>`).join('')}</select>
    <select id="shEvery" aria-label="How often">${EVERY.map(([n, l]) => `<option value="${n}">${l}</option>`).join('')}</select>
    <input id="shNext" type="date" aria-label="Next date (optional)"><input id="shWhere" placeholder="Where (optional)" aria-label="Where">
    <button class="pri" data-shadd>Add</button></div></div>
  <div class="card"><h2 style="margin-top:0">Everything, by type</h2>${byCat || '<p class="mute">No repeating items yet.</p>'}
  ${hidden.length ? `<details class="sh-cat"><summary>Hidden <span class="mute">(${hidden.length})</span></summary><ul class="sh-ul">${hidden.map(i => `<li class="sh-it"><span>${esc(i.name)}</span><button class="ghost" data-shon="${esc(i.id)}">Restore</button></li>`).join('')}</ul></details>` : ''}</div>`;
}

// Returns the new shop array for a click, or null if the click wasn't ours.
export function shopClick(x, S, today) {
  const L = (S.shop || []).map(i => ({ ...i })), f = id => L.find(i => i.id === id);
  if (x.dataset.shdone) { const i = f(x.dataset.shdone); if (!i) return null; i.last = today; if (+i.every) i.next = nextAfter(i, i.next && i.next > today ? i.next : today); else i.off = true; return L; }
  if (x.dataset.shskip) { const i = f(x.dataset.shskip); if (!i) return null; i.next = nextAfter(i, i.next || today); return L; }
  if (x.dataset.shoff) { const i = f(x.dataset.shoff); if (i) i.off = true; return L; }
  if (x.dataset.shon !== undefined && x.dataset.shon) { const i = f(x.dataset.shon); if (i) { i.off = false; if (!+i.every) i.next = ''; } return L; }
  if (x.dataset.shadd !== undefined) { const g = id => document.getElementById(id), name = g('shName').value.trim(); if (!name) return null;
    L.push({ id: 's' + Date.now().toString(36), name, cat: g('shCat').value, every: +g('shEvery').value, next: g('shNext').value || (+g('shEvery').value ? today : ''), where: g('shWhere').value.trim() }); return L; }
  return null;
}
export function shopDate(el, S) { const L = (S.shop || []).map(i => ({ ...i })), i = L.find(i => i.id === el.dataset.shdate); if (!i) return null; i.next = el.value || ''; return L; }
