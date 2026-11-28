(() => {
  const PP = (window.PP = {});
  const SVGNS = 'http://www.w3.org/2000/svg';

  function build(el, attrs, kids) {
    const svg = el instanceof SVGElement;
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else if (!svg && k !== 'list' && k !== 'class' && k in el) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = (kid) => {
      if (kid == null || kid === false) return;
      if (Array.isArray(kid)) kid.forEach(add);
      else el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    };
    add(kids);
    return el;
  }
  PP.h = (tag, attrs, ...kids) => build(document.createElement(tag), attrs, kids);
  PP.s = (tag, attrs, ...kids) => build(document.createElementNS(SVGNS, tag), attrs, kids);

  // ---- state (localStorage) ----
  const KEY = 'pp:v1';
  const defaults = () => ({
    log: [], // {id, date, minutes, what}
    warmups: {}, // date -> [exercise ids]
    songs: [],
    theory: {}, // lessonId -> {correct, total, last}
    settings: { bpm: 80, beats: 4 },
    timer: null, // start timestamp (ms) of running practice session
    deleted: {}, // id -> deletion timestamp, so deletions propagate when syncing
  });
  function load() {
    try {
      return Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}'));
    } catch {
      return defaults();
    }
  }
  PP.defaults = defaults;
  PP.state = load();
  PP.changed = []; // callbacks run after the user's data changes (used by cloud sync)
  PP.save = (silent) => {
    localStorage.setItem(KEY, JSON.stringify(PP.state));
    if (silent !== true) PP.changed.forEach((f) => f());
  };
  PP.replaceState = (s) => {
    PP.state = Object.assign(defaults(), s);
    PP.save();
  };

  // ---- utils ----
  const pad = (n) => String(n).padStart(2, '0');
  PP.dateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  PP.today = () => PP.dateStr();
  PP.dayNumber = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  PP.uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  PP.shuffle = (arr, rng = Math.random) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  PP.pick = (arr, rng = Math.random) => arr[Math.floor(rng() * arr.length)];
  PP.seeded = (str) => {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    let a = h >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  PP.fmtBytes = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

  PP.toast = (msg) => {
    const t = PP.h('div', { class: 'toast' }, msg);
    document.body.append(t);
    setTimeout(() => t.remove(), 2600);
  };

  // ---- practice log helpers ----
  PP.addLog = (minutes, what) => {
    PP.state.log.push({ id: PP.uid(), date: PP.today(), minutes: Math.round(minutes * 10) / 10, what: what || '' });
    PP.save();
  };
  PP.minutesByDate = () => {
    const m = {};
    for (const e of PP.state.log) m[e.date] = (m[e.date] || 0) + e.minutes;
    return m;
  };
  PP.streak = () => {
    const m = PP.minutesByDate();
    const d = new Date();
    if (!m[PP.dateStr(d)]) d.setDate(d.getDate() - 1);
    let n = 0;
    while (m[PP.dateStr(d)] > 0) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  };

  // ---- file storage (IndexedDB) ----
  const dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open('pp-files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = async (mode, fn) => {
    const db = await dbp;
    return new Promise((resolve, reject) => {
      const store = db.transaction('files', mode).objectStore('files');
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  };
  PP.files = {
    put: (id, blob) => tx('readwrite', (s) => s.put(blob, id)),
    get: (id) => tx('readonly', (s) => s.get(id)),
    del: (id) => tx('readwrite', (s) => s.delete(id)),
  };

  // ---- router ----
  const routes = {};
  let cleanups = [];
  PP.route = (name, fn) => (routes[name] = fn);
  PP.onLeave = (fn) => cleanups.push(fn);
  PP.render = () => {
    cleanups.forEach((f) => f());
    cleanups = [];
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    const name = routes[parts[0]] ? parts[0] : 'today';
    const main = document.getElementById('main');
    main.replaceChildren();
    // allow null/false/nested arrays in main.append(...) like h() does
    main.append = (...kids) => Element.prototype.append.apply(main, kids.flat(Infinity).filter((k) => k != null && k !== false));
    document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === name));
    routes[name](main, parts.slice(1));
    window.scrollTo(0, 0);
  };
})();
