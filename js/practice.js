(() => {
  const PP = window.PP;
  const { h } = PP;
  const M = PP.music;

  // ---------- daily warm-up generator (deterministic per date) ----------
  const FIVE_FINGER = [
    { name: 'Up and down', seq: [1, 2, 3, 4, 5, 4, 3, 2, 1], tip: 'Even tone, relaxed wrist, fingertips close to the keys.' },
    { name: 'Thumb pivot', seq: [1, 2, 1, 3, 1, 4, 1, 5, 1], tip: 'Keep the thumb light and quick; do not let the hand twist.' },
    { name: 'Skip a finger', seq: [1, 3, 2, 4, 3, 5, 4, 3, 2, 1], tip: 'Stay in position; only the fingers move.' },
    { name: 'Pinky pivot', seq: [5, 4, 5, 3, 5, 2, 5, 1, 5], tip: 'Support the weak 4th and 5th fingers with arm weight.' },
    { name: 'Triple repeat', seq: [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5], tip: 'Keep every repeated note identical in volume.' },
  ];
  const DRILLS = [
    ['Staccato / legato contrast', 4, 'Play the scale of the day one octave: 4 notes staccato, 4 notes legato, then swap. Aim for crisp contrast.'],
    ['Dynamics shaping', 4, 'Play the scale of the day crescendo going up and diminuendo coming down, 3 times with smooth control.'],
    ['Contrary motion', 4, 'Hands start on the root and move outward in mirror motion, then back in. Watch that both hands stay even.'],
    ['Wrist rotation', 3, 'Play slow broken thirds (C–E, D–F, E–G…) with a gentle rotation of the forearm. No tension in the wrist.'],
    ['Octave jumps', 3, 'Play the root note in octaves, jumping silently across the keys with your eyes off your hands.'],
    ['Hand independence', 5, 'Left hand plays quarter notes while the right hand plays triplets on a 5-note pattern. Swap hands.'],
    ['Trill builder', 3, 'Trill between fingers 2–3, then 3–4, then 4–5 for 8 seconds each. Stay loose and light.'],
    ['Rhythm variations', 4, 'Play a one-octave scale in dotted rhythm (long–short), then reversed (short–long).'],
  ];
  const SCALE_RHYTHMS = [
    'steady eighth notes', 'dotted rhythm (long–short)', 'staccato', 'legato with crescendo going up',
    'accent on every third note', 'two notes per click, then four',
  ];
  const PROGRESSIONS = [
    { name: 'I – IV – V – I', degs: [0, 3, 4, 0] },
    { name: 'I – vi – IV – V', degs: [0, 5, 3, 4] },
    { name: 'ii – V – I', degs: [1, 4, 0] },
    { name: 'I – V – vi – IV', degs: [0, 4, 5, 3] },
  ];
  const MAJOR_QUALITIES = ['major', 'minor', 'minor', 'major', 'major', 'minor', 'dim'];

  function generate(dateStr, dayNumber) {
    const rng = PP.seeded(dateStr);
    const list = [];

    list.push({
      id: 'stretch', title: 'Posture & stretch', minutes: 2,
      desc: 'Sit tall, shoulders down, feet flat. Gently stretch wrists and fingers, roll shoulders, shake out your hands. Play a few slow chords with relaxed arms.',
    });

    // five-finger pattern
    const pat = PP.pick(FIVE_FINGER, rng);
    const ffRoot = PP.pick(M.MAJOR_FIFTHS, rng);
    const ffScale = M.spell(ffRoot, M.SCALES.major.semis);
    const ffMidis = M.scaleMidis(ffRoot, M.SCALES.major.semis, 1);
    list.push({
      id: 'fivefinger', title: `Five-finger pattern: ${pat.name}`, minutes: 4,
      desc: `Position: ${ffRoot} major (${ffScale.slice(0, 5).join(' ')}). ${pat.tip}`,
      rows: [
        ['RH fingers', pat.seq.join(' ')],
        ['LH fingers', pat.seq.map((d) => 6 - d).join(' ')],
        ['Notes', pat.seq.map((d) => ffScale[d - 1]).join(' ')],
      ],
      midis: pat.seq.map((d) => ffMidis[d - 1]),
      bpm: 70 + (dayNumber % 3) * 10,
    });

    // scale of the day (circle of fifths walk; type cycles with period coprime to 12)
    const types = Object.keys(M.SCALES);
    const type = types[dayNumber % types.length];
    const sc = M.SCALES[type];
    const sRoot = (sc.minor ? M.MINOR_FIFTHS : M.MAJOR_FIFTHS)[dayNumber % 12];
    const sNames = M.scaleNames(sRoot, sc.semis, sc.degs);
    const up = M.scaleMidis(sRoot, sc.semis, 2);
    list.push({
      id: 'scale', title: `Scale of the day: ${sRoot} ${sc.name.toLowerCase()}`, minutes: 6,
      desc: `Two octaves, hands separately then together. Today's twist: ${PP.pick(SCALE_RHYTHMS, rng)}. Look up the fingering if you're unsure and keep it consistent.`,
      rows: [['Notes (1 octave)', sNames.join(' ')]],
      midis: [...up, ...up.slice(0, -1).reverse()],
      bpm: 60 + (dayNumber % 4) * 6,
    });

    // arpeggio
    const aRoot = PP.pick(M.MAJOR_FIFTHS, rng);
    const aType = PP.pick(['major', 'minor', 'dim', 'dom7', 'maj7'], rng);
    const ch = M.CHORDS[aType];
    const aNames = M.chordNotes(aRoot, aType);
    const aBase = M.baseMidi(aRoot);
    const arp = [];
    for (let o = 0; o < 2; o++) ch.semis.forEach((x) => arp.push(aBase + x + 12 * o));
    arp.push(aBase + 24);
    list.push({
      id: 'arpeggio', title: `Arpeggio: ${aRoot} ${ch.name.toLowerCase()}`, minutes: 4,
      desc: 'Two octaves, hands separately. Keep the hand rolling smoothly over the thumb with no jerks.',
      rows: [['Notes', aNames.join(' ')]],
      midis: [...arp, ...arp.slice(0, -1).reverse()],
      bpm: 60,
    });

    // chord progression
    const pRoot = PP.pick(M.MAJOR_FIFTHS, rng);
    const prog = PP.pick(PROGRESSIONS, rng);
    const degNames = M.spell(pRoot, M.SCALES.major.semis);
    const chords = prog.degs.map((d) => ({ root: degNames[d], type: MAJOR_QUALITIES[d] }));
    const voiced = chords.map((c) => {
      const base = M.baseMidi(c.root);
      return M.CHORDS[c.type].semis.map((x) => base + x);
    });
    list.push({
      id: 'chords', title: `Chord progression in ${pRoot} major`, minutes: 4,
      desc: `${prog.name}. Play with the left hand roots and right hand triads, then try inversions so the hand barely moves.`,
      rows: [
        ['Chords', chords.map((c) => M.chordLabel(c.root, c.type)).join('  →  ')],
        ...chords.map((c) => [M.chordLabel(c.root, c.type), M.chordNotes(c.root, c.type).join(' ')]),
      ],
      chordSeq: voiced,
      midis: voiced[0],
      bpm: 60,
    });

    // technique drill
    const [dt, dm, dd] = PP.pick(DRILLS, rng);
    list.push({ id: 'drill', title: `Technique drill: ${dt}`, minutes: dm, desc: dd });
    return list;
  }

  function exerciseCard(ex, done, onToggle) {
    const marks = ex.midis ? new Set(ex.midis) : null;
    const card = h('div', { class: 'card exercise' + (done ? ' done' : '') });
    const check = h('input', { type: 'checkbox', checked: done, onchange: (e) => { card.classList.toggle('done', e.target.checked); onToggle(e.target.checked); } });
    card.append(
      h('label', { class: 'ex-title' }, check, h('span', {}, ex.title), h('span', { class: 'badge' }, `${ex.minutes} min`)),
      h('p', { class: 'muted' }, ex.desc)
    );
    if (ex.rows) card.append(h('dl', { class: 'rows' }, ex.rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])));
    if (marks) {
      const { lo, hi } = PP.piano.rangeFor([...marks], 2);
      card.append(h('div', { class: 'piano-wrap' }, PP.piano({ lo, hi, marks: [...marks], w: 20, h: 70 })));
      const play = h('button', {
        class: 'btn small',
        onclick: () => (ex.chordSeq ? ex.chordSeq.forEach((c, i) => PP.audio.chord(c, i * 1.2, 1.1)) : PP.audio.seq(ex.midis, ex.id === 'scale' ? 0.28 : 0.32)),
      }, '▶ Hear it');
      const actions = h('div', { class: 'row' }, play);
      if (ex.bpm) {
        actions.append(h('button', {
          class: 'btn small ghost',
          onclick: () => { PP.metronome.setBpm(ex.bpm); PP.metronome.start(); },
        }, `⏱ Metronome ${ex.bpm} bpm`));
      }
      card.append(actions);
    }
    return card;
  }

  PP.route('warmup', (main) => {
    const date = PP.today();
    const list = generate(date, PP.dayNumber());
    const doneSet = new Set(PP.state.warmups[date] || []);
    const total = list.reduce((a, e) => a + e.minutes, 0);
    const progress = h('div', { class: 'progress' }, h('div', { class: 'bar' }));
    const label = h('span', { class: 'muted' });
    const logBtn = h('button', { class: 'btn small', onclick: () => { PP.addLog(total, 'Warm-up'); PP.toast(`Logged ${total} min`); logBtn.disabled = true; } }, `Log warm-up time (${total} min)`);
    const update = () => {
      progress.firstChild.style.width = (doneSet.size / list.length) * 100 + '%';
      label.textContent = `${doneSet.size} / ${list.length} done`;
    };
    update();
    main.append(
      h('h1', {}, 'Daily warm-up'),
      h('p', { class: 'muted' }, `New set every day (${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}). About ${total} minutes.`),
      h('div', { class: 'row' }, progress, label, logBtn),
      ...list.map((ex) =>
        exerciseCard(ex, doneSet.has(ex.id), (on) => {
          on ? doneSet.add(ex.id) : doneSet.delete(ex.id);
          PP.state.warmups[date] = [...doneSet];
          PP.save();
          update();
        })
      )
    );
  });

  // ---------- Today dashboard ----------
  const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)}m`);

  function weekChart() {
    const by = PP.minutesByDate();
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push({ label: d.toLocaleDateString(undefined, { weekday: 'short' }), min: by[PP.dateStr(d)] || 0 });
    }
    const max = Math.max(30, ...days.map((d) => d.min));
    return h('div', { class: 'chart' }, days.map((d) =>
      h('div', { class: 'col' },
        h('div', { class: 'val' }, d.min ? fmtMin(d.min) : ''),
        h('div', { class: 'colbar', style: `height:${(d.min / max) * 100}%` }),
        h('div', { class: 'lbl' }, d.label))));
  }

  PP.route('today', (main) => {
    const st = PP.state;
    const by = PP.minutesByDate();
    const weekMin = Object.entries(by).filter(([d]) => d >= PP.dateStr(new Date(Date.now() - 6 * 864e5))).reduce((a, [, v]) => a + v, 0);

    // session timer
    const clock = h('div', { class: 'clock' }, '00:00');
    const startBtn = h('button', { class: 'btn primary' });
    const tick = () => {
      if (!st.timer) return;
      const sec = Math.floor((Date.now() - st.timer) / 1000);
      clock.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    };
    const paint = () => {
      startBtn.textContent = st.timer ? '■ Stop & log session' : '▶ Start practice session';
      if (!st.timer) clock.textContent = '00:00';
      tick();
    };
    startBtn.onclick = () => {
      if (st.timer) {
        const min = (Date.now() - st.timer) / 60000;
        st.timer = null;
        if (min >= 0.1) PP.addLog(min, 'Practice session');
        PP.save();
        PP.render();
        PP.toast(`Logged ${min.toFixed(1)} min`);
      } else {
        st.timer = Date.now();
        PP.save();
        paint();
      }
    };
    paint();
    const iv = setInterval(tick, 1000);
    PP.onLeave(() => clearInterval(iv));

    const manual = h('input', { type: 'number', min: 1, max: 600, placeholder: 'min', class: 'narrow' });
    const addManual = () => {
      const v = Number(manual.value);
      if (v > 0) { PP.addLog(v, 'Manual entry'); PP.render(); }
    };

    // plan
    const warmDone = (st.warmups[PP.today()] || []).length;
    const warmTotal = generate(PP.today(), PP.dayNumber()).length;
    const songs = st.songs
      .filter((s) => s.status === 'learning' || s.status === 'polishing')
      .sort((a, b) => (a.lastPracticed || '').localeCompare(b.lastPracticed || ''))
      .slice(0, 2);
    const lessons = PP.theoryLessons || [];
    const nextLesson = lessons.slice().sort((a, b) => (st.theory[a.id]?.last || '').localeCompare(st.theory[b.id]?.last || ''))[0];

    main.append(
      h('h1', {}, 'Today'),
      h('div', { class: 'stats' },
        h('div', { class: 'card stat' }, h('div', { class: 'big' }, `🔥 ${PP.streak()}`), h('div', { class: 'muted' }, 'day streak')),
        h('div', { class: 'card stat' }, h('div', { class: 'big' }, fmtMin(by[PP.today()] || 0)), h('div', { class: 'muted' }, 'practiced today')),
        h('div', { class: 'card stat' }, h('div', { class: 'big' }, fmtMin(weekMin)), h('div', { class: 'muted' }, 'last 7 days'))),
      h('div', { class: 'card' },
        h('h2', {}, 'Practice session'),
        clock,
        h('div', { class: 'row' }, startBtn,
          h('span', { class: 'spacer' }), manual, h('button', { class: 'btn', onclick: addManual }, '+ Add minutes'))),
      h('div', { class: 'card' }, h('h2', {}, 'Last 7 days'), weekChart()),
      h('div', { class: 'card' },
        h('h2', {}, "Today's plan"),
        h('ol', { class: 'plan' },
          h('li', {}, h('a', { href: '#/warmup' }, 'Warm-up & finger exercises'), h('span', { class: 'muted' }, ` — ${warmDone}/${warmTotal} done`)),
          h('li', {}, 'Repertoire: ',
            songs.length
              ? songs.map((s, i) => [i ? ', ' : '', h('a', { href: '#/repertoire/' + s.id }, s.title)])
              : [h('a', { href: '#/repertoire' }, 'add a song you are learning')]),
          h('li', {}, 'Theory: ', nextLesson ? h('a', { href: '#/theory/' + nextLesson.id }, nextLesson.title) : h('a', { href: '#/theory' }, 'pick a lesson')),
          h('li', {}, 'Finish with something fun — play a piece you love.'))),
      st.log.length
        ? h('div', { class: 'card' }, h('h2', {}, 'Recent sessions'),
            h('ul', { class: 'loglist' }, st.log.slice(-6).reverse().map((e) =>
              h('li', {}, h('span', {}, `${e.date} — ${e.what || 'Practice'}`), h('span', { class: 'muted' }, ` ${fmtMin(e.minutes)} `),
                h('button', { class: 'link', title: 'Delete', onclick: () => { st.log = st.log.filter((x) => x.id !== e.id); st.deleted[e.id] = Date.now(); PP.save(); PP.render(); } }, '✕')))))
        : null
    );
  });
})();
