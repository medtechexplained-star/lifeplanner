// LifePlanner shim for the Theatre Case Logbook page: gives it the same `window.claude.use(...)` it had inside Claude,
// but stores everything in your Supabase account (table llp_docs), shared with the LifePlanner app, the phone and Claude chats.
(() => {
  const URL_ = 'https://tkvxikgsivtzkevhkblq.supabase.co', KEY = 'sb_publishable_iE_yVN7nxSdIvGQtAFht9g_IOnX2Oe4';
  const sb = window.supabase.createClient(URL_, KEY, { auth: { persistSession: true, detectSessionInUrl: false } });
  const CACHE = 'llp:cache', QUEUE = 'llp:queue';
  const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  let uid = null, cache = ls.get(CACHE, {}); // path -> data
  const subs = new Set(); // {kind:'coll'|'doc', key, cb}
  const ready = (async () => { const { data } = await sb.auth.getSession(); uid = data.session?.user?.id || null; return uid; })();

  const snapColl = (coll, fromCache) => ({ metadata: { fromCache }, docs: Object.entries(cache).filter(([p]) => p.startsWith(coll + '/')).map(([p, v]) => { const id = p.slice(coll.length + 1); return { id, ref: { id }, data: () => JSON.parse(JSON.stringify(v)) }; }) });
  const snapDoc = (path) => ({ exists: path in cache, id: path.split('/')[1], data: () => (path in cache ? JSON.parse(JSON.stringify(cache[path])) : undefined) });
  const notify = (fromCache) => { for (const s of subs) { try { s.cb(s.kind === 'coll' ? snapColl(s.key, fromCache) : snapDoc(s.key)); } catch (e) { console.error(e); } } };

  async function pull() {
    if (!uid || !navigator.onLine) return false;
    const all = []; let from = 0;
    for (;;) { const { data, error } = await sb.from('llp_docs').select('path,data').range(from, from + 999); if (error) throw error; all.push(...data); if (data.length < 1000) break; from += 1000; }
    cache = Object.fromEntries(all.map(r => [r.path, r.data]));
    for (const op of ls.get(QUEUE, [])) { if (op.del) delete cache[op.path]; else cache[op.path] = op.data; } // unsent edits win
    ls.set(CACHE, cache); return true;
  }
  async function flush() {
    if (!uid || !navigator.onLine) return; let q = ls.get(QUEUE, []);
    while (q.length) {
      const op = q[0]; const r = op.del ? await sb.from('llp_docs').delete().eq('path', op.path) : await sb.from('llp_docs').upsert({ user_id: uid, path: op.path, data: op.data, updated_at: new Date().toISOString() }, { onConflict: 'user_id,path' });
      if (r.error) { console.warn('llp sync', r.error); if (/JWT|auth|network|fetch/i.test(r.error.message)) return; }
      q.shift(); ls.set(QUEUE, q);
    }
  }
  function write(path, data, del) {
    if (del) delete cache[path]; else cache[path] = JSON.parse(JSON.stringify(data));
    ls.set(CACHE, cache); const q = ls.get(QUEUE, []); q.push(del ? { path, del: true } : { path, data: cache[path] }); ls.set(QUEUE, q);
    notify(false); flush(); return Promise.resolve();
  }
  let live = null, t = null;
  function startLive() {
    if (live || !uid) return;
    live = sb.channel('llp').on('postgres_changes', { event: '*', schema: 'public', table: 'llp_docs' }, () => { clearTimeout(t); t = setTimeout(async () => { try { await pull(); notify(false); } catch (e) {} }, 400); }).subscribe();
  }
  addEventListener('online', async () => { await flush(); try { await pull(); notify(false); } catch (e) {} });

  const docApi = path => ({
    set: d => write(path, d), delete: () => write(path, null, true),
    get: async () => snapDoc(path),
    onSnapshot(cb, err) { const s = { kind: 'doc', key: path, cb }; subs.add(s); cb(snapDoc(path)); boot(err); return () => subs.delete(s); },
  });
  let booted = null;
  function boot(err) {
    booted ||= (async () => { try { await ready; if (!uid) throw new Error('not signed in'); await flush(); await pull(); notify(false); startLive(); } catch (e) { if (err) err(e); notify(true); } })();
  }
  const db = {
    doc: p => docApi(p),
    collection: c => ({
      doc: id => docApi(c + '/' + id),
      get: async () => { await ready; return snapColl(c, false); },
      onSnapshot(cb, err) { const s = { kind: 'coll', key: c, cb }; subs.add(s); if (Object.keys(cache).length) cb(snapColl(c, true)); boot(err); return () => subs.delete(s); },
    }),
  };
  const downloads = { save: async ({ filename, data }) => { const b = data instanceof Blob ? data : new Blob([data], { type: /\.json$/.test(filename) ? 'application/json' : /\.csv$/.test(filename) ? 'text/csv' : /\.html$/.test(filename) ? 'text/html' : 'application/octet-stream' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); } };
  window.claude = {
    use: async name => {
      if (name === 'db') { await ready; return uid ? db : null; }
      if (name === 'downloads') return downloads;
      return null; // 'user' (old-format migration not needed here), 'sample' (AI drafting: use Claude chats for now)
    },
  };
  window.__llpSignedIn = ready;
})();
