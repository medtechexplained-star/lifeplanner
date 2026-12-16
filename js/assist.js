// In-app assistant: sees the current screen, answers via the 'assistant' edge function,
// and saves notes to the backlog (assistant_notes) for the next build session.
import { sb, D, DEMO, SUPABASE_URL } from './store.js';

const css = `
#asBtn{position:fixed;right:16px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:40;width:52px;height:52px;border-radius:50%;border:0;background:var(--teal);color:#fff;font-size:24px;box-shadow:0 6px 20px rgba(0,0,0,.25);cursor:pointer}
body.nfbadge #asBtn{bottom:calc(128px + env(safe-area-inset-bottom))}
@media(min-width:700px){#asBtn{bottom:24px}body.nfbadge #asBtn{bottom:24px}}
#asPanel{position:fixed;z-index:41;right:12px;bottom:12px;width:min(420px,calc(100vw - 24px));height:min(620px,calc(100vh - 24px));background:var(--sf);color:var(--ink);border-radius:16px;box-shadow:0 14px 50px rgba(0,0,0,.35);display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(0,0,0,.1)}
#asPanel[hidden]{display:none}
.as-h{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(0,0,0,.08);font-weight:700}
.as-h .sp{flex:1}.as-h button{border:0;background:none;font-size:20px;cursor:pointer;color:inherit}
.as-ctx{font-size:12px;color:var(--mute);padding:6px 12px;border-bottom:1px solid rgba(0,0,0,.06);display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.as-log{flex:1;overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.as-m{padding:8px 10px;border-radius:12px;white-space:pre-wrap;line-height:1.45;font-size:14px;max-width:92%}
.as-m.u{align-self:flex-end;background:var(--teal);color:#fff}
.as-m.a{align-self:flex-start;background:var(--sf2);color:var(--ink)}
.as-m.n{align-self:center;background:#fff4d6;color:#5a4300;font-size:13px}
.as-quick{display:flex;gap:6px;flex-wrap:wrap;padding:6px 12px}
.as-quick button{border:1px solid rgba(0,0,0,.15);background:none;border-radius:999px;padding:5px 10px;font-size:12.5px;cursor:pointer;color:inherit}
.as-in{display:flex;gap:6px;padding:8px 10px;border-top:1px solid rgba(0,0,0,.08)}
.as-in textarea{flex:1;resize:none;height:56px;border-radius:10px;border:1px solid var(--line);padding:8px;font:inherit;background:var(--sf2);color:var(--ink)}
.as-in .col{display:flex;flex-direction:column;gap:4px}
.as-in button{border:0;border-radius:10px;padding:6px 10px;cursor:pointer;font-weight:600}
.as-send{background:var(--teal);color:#fff}.as-note{background:#ffe9a8;color:#5a4300}
`;

let hist = [];
const $ = s => document.querySelector(s);

function viewName() { return (location.hash.slice(1) || 'today'); }

function screenText(includeLLP) {
  const sec = [...document.querySelectorAll('main section, section[id^="v-"]')].find(s => !s.hidden && s.offsetParent !== null) || document.querySelector('main') || document.body;
  let t = (sec.innerText || '').replace(/\n{3,}/g, '\n\n');
  const fr = sec.querySelector('iframe');
  if (fr) {
    const isLLP = /llp\//.test(fr.src || '');
    if (!isLLP || includeLLP) {
      try { t += '\n\n[Embedded page]\n' + (fr.contentDocument?.body?.innerText || ''); } catch (e) {}
    } else t += '\n\n[LLP logbook open — not shared unless "Include LLP" is ticked]';
  }
  return t.slice(0, 24000);
}

function add(cls, text) { const d = document.createElement('div'); d.className = 'as-m ' + cls; d.textContent = text; $('#asLog').appendChild(d); d.scrollIntoView({ block: 'end' }); return d; }

async function ask(q, deep) {
  if (!q.trim()) return;
  add('u', q); const wait = add('a', deep ? 'Thinking (Sonnet)…' : '…');
  if (DEMO) { wait.textContent = 'Demo mode: no assistant.'; return; }
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { wait.textContent = 'Sign in first.'; return; }
    const r = await fetch(SUPABASE_URL + '/functions/v1/assistant', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify({ question: q, deep, view: viewName(), screen: screenText($('#asLLP').checked), history: hist })
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || r.status);
    wait.textContent = d.text;
    hist.push({ role: 'user', content: q }, { role: 'assistant', content: d.text }); hist = hist.slice(-8);
  } catch (e) {
    wait.textContent = 'Assistant unavailable (' + e.message + '). Saving your question to the backlog instead.';
    note(q, 'question', true);
  }
}

async function note(text, kind = 'note', silent = false) {
  if (!text.trim()) return;
  if (!silent) add('n', '📌 Saved to backlog: ' + text);
  if (DEMO || !D.user) return;
  const row = { user_id: D.user.id, screen: viewName(), kind, body: text };
  const { error } = await sb.from('assistant_notes').insert(row);
  if (error) { try { const q = JSON.parse(localStorage.getItem('as:queue') || '[]'); q.push(row); localStorage.setItem('as:queue', JSON.stringify(q)); } catch (e) {} }
}

async function flushNotes() {
  try { const q = JSON.parse(localStorage.getItem('as:queue') || '[]'); if (!q.length || !D.user) return;
    const { error } = await sb.from('assistant_notes').insert(q); if (!error) localStorage.removeItem('as:queue'); } catch (e) {}
}

export function initAssist() {
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'asBtn'; btn.title = 'Ask about this screen'; btn.setAttribute('aria-label', 'Open assistant'); btn.textContent = '💬';
  const p = document.createElement('div'); p.id = 'asPanel'; p.hidden = true; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Assistant');
  p.innerHTML = `<div class="as-h">💬 Assistant<span class="sp"></span><button id="asClose" aria-label="Close">✕</button></div>
  <div class="as-ctx">Sees: <b id="asView"></b><label><input type="checkbox" id="asLLP"> Include LLP</label><label><input type="checkbox" id="asDeep"> Think harder (Sonnet)</label></div>
  <div class="as-quick"><button data-q="Summarise what I see in plain words.">Summarise</button><button data-q="Explain the key points on this screen and what matters most.">Explain</button><button data-q="Give me 3 single-best-answer MCQs on what I see, with answers and short explanations at the end.">Quiz me</button></div>
  <div class="as-log" id="asLog"><div class="as-m a">Ask about anything on this screen. Use 📌 Note to save a request about the content or layout for the next build session.</div></div>
  <div class="as-in"><textarea id="asQ" placeholder="Ask, or write a note…"></textarea><div class="col"><button class="as-send" id="asSend">Ask</button><button class="as-note" id="asNote">📌 Note</button></div></div>`;
  document.body.append(btn, p);
  const open = () => { p.hidden = false; btn.hidden = true; $('#asView').textContent = viewName(); $('#asQ').focus(); flushNotes(); };
  btn.onclick = open; $('#asClose').onclick = () => { p.hidden = true; btn.hidden = false; };
  $('#asSend').onclick = () => { const q = $('#asQ').value; $('#asQ').value = ''; ask(q, $('#asDeep').checked); };
  $('#asNote').onclick = () => { const q = $('#asQ').value; $('#asQ').value = ''; note(q); };
  $('#asQ').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#asSend').click(); } });
  p.querySelector('.as-quick').onclick = e => { const b = e.target.closest('[data-q]'); if (b) ask(b.dataset.q, $('#asDeep').checked); };
  window.addEventListener('hashchange', () => { if (!p.hidden) $('#asView').textContent = viewName(); });
}
