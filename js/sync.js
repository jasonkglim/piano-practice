(() => {
  const PP = window.PP;
  const { h } = PP;
  const cfg = window.PP_CONFIG || {};
  const configured = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const base = (cfg.supabaseUrl || '').replace(/\/$/, '');
  const SKEY = 'pp:sync';
  const SYNCED = ['log', 'songs', 'warmups', 'theory', 'deleted'];

  // ---------- merge (local + remote -> merged) ----------
  const total = (t) => (t && t.total) || 0;
  function mergeStates(a, b) {
    const deleted = { ...(b.deleted || {}) };
    for (const [id, ts] of Object.entries(a.deleted || {})) deleted[id] = Math.max(ts, deleted[id] || 0);

    const logs = new Map();
    [...(b.log || []), ...(a.log || [])].forEach((e) => logs.set(e.id, e));
    const log = [...logs.values()].filter((e) => !deleted[e.id]).sort((x, y) => x.date.localeCompare(y.date));

    const songs = new Map();
    (b.songs || []).forEach((s) => songs.set(s.id, s));
    (a.songs || []).forEach((s) => {
      const other = songs.get(s.id);
      if (!other || (s.modified || 0) >= (other.modified || 0)) songs.set(s.id, s);
    });
    const mergedSongs = [...songs.values()].filter((s) => !(deleted[s.id] && deleted[s.id] >= (s.modified || 0)));

    const warmups = {};
    for (const src of [b.warmups || {}, a.warmups || {}]) {
      for (const [d, ids] of Object.entries(src)) warmups[d] = [...new Set([...(warmups[d] || []), ...ids])];
    }

    const theory = { ...(b.theory || {}) };
    for (const [id, rec] of Object.entries(a.theory || {})) {
      const o = theory[id];
      if (!o || total(rec) > total(o) || (total(rec) === total(o) && (rec.last || '') >= (o.last || ''))) theory[id] = rec;
    }
    return { log, songs: mergedSongs, warmups, theory, deleted };
  }
  const pickSynced = (s) => Object.fromEntries(SYNCED.map((k) => [k, s[k]]));
  const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => p.localeCompare(q))) : x));
  PP.mergeStates = mergeStates;

  // ---------- session ----------
  let sess = null;
  try { sess = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch { /* ignore */ }
  const saveSess = () => (sess ? localStorage.setItem(SKEY, JSON.stringify(sess)) : localStorage.removeItem(SKEY));
  const authErr = async (r) => {
    let d = {};
    try { d = await r.json(); } catch { /* ignore */ }
    return new Error(d.error_description || d.msg || d.message || d.error || `HTTP ${r.status}`);
  };

  function setSession(d) {
    sess = {
      ...sess,
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: d.expires_at || Math.floor(Date.now() / 1000) + d.expires_in,
      user: { id: d.user.id, email: d.user.email },
    };
    saveSess();
  }
  async function authCall(path, body) {
    const r = await fetch(`${base}/auth/v1/${path}`, {
      method: 'POST', headers: { apikey: cfg.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!r.ok) throw await authErr(r);
    return r.json();
  }
  async function token() {
    if (!sess) throw new Error('Not signed in');
    if (sess.expires_at - 60 < Date.now() / 1000) {
      try {
        setSession(await authCall('token?grant_type=refresh_token', { refresh_token: sess.refresh_token }));
      } catch (e) {
        if (navigator.onLine) { sess = null; saveSess(); paint(); }
        throw e;
      }
    }
    return sess.access_token;
  }
  async function api(path, opts = {}) {
    const r = await fetch(base + path, {
      ...opts,
      headers: { apikey: cfg.supabaseKey, Authorization: 'Bearer ' + (await token()), ...(opts.headers || {}) },
    });
    return r;
  }
  const ok = async (r) => { if (!r.ok) throw await authErr(r); return r; };

  // ---------- remote operations ----------
  const getRow = async () => {
    const r = await ok(await api(`/rest/v1/app_data?select=state,updated_at&user_id=eq.${sess.user.id}`));
    return (await r.json())[0] || null;
  };
  async function writeRow(row, state) {
    const stamp = new Date().toISOString();
    if (!row) {
      const r = await api('/rest/v1/app_data', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: sess.user.id, state, updated_at: stamp }),
      });
      if (r.status === 409) return false; // someone inserted first
      await ok(r);
      return true;
    }
    const r = await ok(await api(`/rest/v1/app_data?user_id=eq.${sess.user.id}&updated_at=eq.${encodeURIComponent(row.updated_at)}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ state, updated_at: stamp }),
    }));
    return (await r.json()).length > 0; // empty = changed by another device meanwhile
  }
  const listRemoteFiles = async () => {
    const r = await ok(await api('/storage/v1/object/list/files', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: sess.user.id, limit: 1000 }),
    }));
    return new Set((await r.json()).map((o) => o.name));
  };
  const fileIds = (state) => (state.songs || []).flatMap((s) => (s.files || []).map((f) => f.id));

  async function syncFiles(merged) {
    const remote = await listRemoteFiles();
    for (const f of (merged.songs || []).flatMap((s) => s.files || [])) {
      try {
        const local = await PP.files.get(f.id);
        if (local && !remote.has(f.id)) {
          await ok(await api(`/storage/v1/object/files/${sess.user.id}/${f.id}`, {
            method: 'POST', headers: { 'Content-Type': local.type || 'application/octet-stream' }, body: local,
          }));
        } else if (!local && remote.has(f.id)) {
          const r = await ok(await api(`/storage/v1/object/authenticated/files/${sess.user.id}/${f.id}`));
          await PP.files.put(f.id, new Blob([await r.blob()], { type: f.type }));
        }
      } catch (e) {
        console.warn('file sync failed', f.name, e);
      }
    }
  }

  // ---------- sync loop ----------
  let running = false;
  let again = false;
  let status = '';
  const setStatus = (s) => { status = s; paint(); };

  async function sync() {
    if (!configured || !sess) return;
    if (running) { again = true; return; }
    running = true;
    setStatus('Syncing…');
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const row = await getRow();
        const remote = row ? row.state : {};
        const merged = mergeStates(PP.state, remote);
        await syncFiles(merged);
        const pushed = !row || canon(pickSynced(merged)) !== canon(pickSynced({ log: [], songs: [], warmups: {}, theory: {}, deleted: {}, ...remote }));
        if (pushed && !(await writeRow(row, merged))) continue;

        if (pushed) {
          const keep = new Set(fileIds(merged));
          for (const id of fileIds(remote)) if (!keep.has(id)) api(`/storage/v1/object/files/${sess.user.id}/${id}`, { method: 'DELETE' }).catch(() => {});
        }
        const changed = canon(pickSynced(merged)) !== canon(pickSynced(PP.state));
        if (changed) {
          Object.assign(PP.state, merged);
          PP.save(true);
          if (!document.querySelector('dialog[open]') && !/^#\/theory\/./.test(location.hash)) PP.render();
        }
        sess.lastSync = Date.now();
        saveSess();
        setStatus('');
        break;
      }
    } catch (e) {
      setStatus(navigator.onLine ? 'Sync failed: ' + e.message : 'Offline — will sync later');
    } finally {
      running = false;
      if (again) { again = false; schedule(); }
    }
  }
  let timer;
  function schedule(ms = 2500) {
    clearTimeout(timer);
    timer = setTimeout(sync, ms);
  }
  PP.syncNow = sync;
  PP.changed.push(() => sess && schedule());

  // ---------- UI ----------
  const label = h('button', { class: 'link', onclick: () => openDialog() });
  const slot = document.getElementById('sync');
  if (slot) slot.append(label);
  function paint() {
    if (!configured) label.textContent = '☁ Cloud sync (not set up)';
    else if (!sess) label.textContent = '☁ Sign in to sync';
    else label.textContent = '☁ ' + (status || (sess.lastSync ? 'Synced ' + new Date(sess.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Signed in'));
  }
  paint();

  function openDialog() {
    const dlg = h('dialog', { class: 'modal' });
    const msg = h('p', { class: 'muted' });
    const body = h('div', {});
    const close = h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => dlg.close() }, 'Close'));
    const draw = () => {
      body.replaceChildren();
      if (!configured) {
        body.append(h('p', {}, 'Cloud sync is not configured yet. Follow the “Cloud sync” section of the README to create a free Supabase project and fill in '), h('code', {}, 'js/config.js'), '.');
      } else if (!sess) {
        const email = h('input', { type: 'email', placeholder: 'email', autocomplete: 'email' });
        const pw = h('input', { type: 'password', placeholder: 'password (min 6 chars)', autocomplete: 'current-password' });
        const go = (signup) => async () => {
          msg.textContent = '…';
          try {
            const d = await authCall(signup ? 'signup' : 'token?grant_type=password', { email: email.value.trim(), password: pw.value });
            if (d.access_token) { setSession(d); draw(); paint(); sync(); PP.toast('Signed in'); }
            else msg.textContent = 'Check your email to confirm your account, then sign in.';
          } catch (e) { msg.textContent = e.message; }
        };
        body.append(h('p', {}, 'Sign in with the same account on every device to keep your data in sync.'),
          h('label', { class: 'field' }, h('span', {}, 'Email'), email), h('label', { class: 'field' }, h('span', {}, 'Password'), pw),
          h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: go(false) }, 'Sign in'), h('button', { class: 'btn', onclick: go(true) }, 'Create account')));
      } else {
        body.append(h('p', {}, `Signed in as ${sess.user.email}`),
          h('p', { class: 'muted' }, sess.lastSync ? `Last synced ${new Date(sess.lastSync).toLocaleString()}` : 'Not synced yet'),
          h('div', { class: 'row' },
            h('button', { class: 'btn primary', onclick: async () => { msg.textContent = 'Syncing…'; await sync(); msg.textContent = status || 'Up to date.'; draw(); } }, 'Sync now'),
            h('button', { class: 'btn', onclick: () => { sess = null; saveSess(); draw(); paint(); } }, 'Sign out')));
      }
    };
    draw();
    dlg.append(h('h2', {}, '☁ Cloud sync'), body, msg, close);
    dlg.addEventListener('close', () => {
      dlg.remove();
      if (!/^#\/theory\/./.test(location.hash)) PP.render();
    });
    document.body.append(dlg);
    dlg.showModal();
  }

  if (configured && sess) {
    sync();
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && schedule(500));
    window.addEventListener('online', () => schedule(500));
    setInterval(() => document.visibilityState === 'visible' && sync(), 60000);
  }
})();
