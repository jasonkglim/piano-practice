(() => {
  const PP = window.PP;
  let ctx, master;

  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const freq = (m) => 440 * 2 ** ((m - 69) / 12);

  function note(m, t = 0, dur = 0.6, vol = 0.22) {
    const c = ensure();
    const when = c.currentTime + t + 0.02;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.01);
    g.gain.exponentialRampToValueAtTime(vol * 0.35, when + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.35);
    g.connect(master);
    [['triangle', 1, 1], ['sine', 2, 0.3]].forEach(([type, mult, amp]) => {
      const o = c.createOscillator();
      const og = c.createGain();
      o.type = type;
      o.frequency.value = freq(m) * mult;
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(when);
      o.stop(when + dur + 0.4);
    });
  }
  const seq = (ms, step = 0.4) => {
    ms.forEach((m, i) => note(m, i * step, step * 1.1));
    return ms.length * step;
  };
  const chord = (ms, t = 0, dur = 1) => ms.forEach((m) => note(m, t, dur, 0.16));

  function click(when, accent) {
    const c = ensure();
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    o.connect(g).connect(master);
    o.start(when);
    o.stop(when + 0.06);
  }

  PP.audio = { ensure, note, seq, chord, click, freq };

  // ---- metronome (lookahead scheduler) ----
  const met = {
    running: false,
    beat: 0,
    listeners: new Set(),
    get bpm() { return PP.state.settings.bpm; },
    get beats() { return PP.state.settings.beats; },
    setBpm(v) {
      PP.state.settings.bpm = Math.min(240, Math.max(20, Math.round(v)));
      PP.save();
      met.listeners.forEach((f) => f());
    },
    setBeats(v) {
      PP.state.settings.beats = v;
      PP.save();
    },
    start() {
      if (met.running) return;
      const c = ensure();
      met.running = true;
      met.beat = 0;
      let next = c.currentTime + 0.05;
      const tick = () => {
        if (!met.running) return;
        while (next < c.currentTime + 0.12) {
          const b = met.beat % met.beats;
          click(next, b === 0);
          const delay = Math.max(0, (next - c.currentTime) * 1000);
          setTimeout(() => met.running && met.listeners.forEach((f) => f(b)), delay);
          next += 60 / met.bpm;
          met.beat++;
        }
        setTimeout(tick, 25);
      };
      tick();
      met.listeners.forEach((f) => f());
    },
    stop() {
      met.running = false;
      met.listeners.forEach((f) => f());
    },
    toggle() {
      met.running ? met.stop() : met.start();
    },
  };
  let taps = [];
  met.tap = () => {
    const now = performance.now();
    taps = taps.filter((t) => now - t < 2500);
    taps.push(now);
    if (taps.length >= 2) met.setBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
  };
  PP.metronome = met;
})();
