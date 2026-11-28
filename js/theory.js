(() => {
  const PP = window.PP;
  const { h } = PP;
  const M = PP.music;
  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const uniqueOptions = (answer, pool, n = 4) => PP.shuffle([answer, ...PP.shuffle([...new Set(pool)].filter((x) => x !== answer)).slice(0, n - 1)]);

  // ---------- question generators ----------
  function reading(clef) {
    const base = clef === 'treble' ? 30 : 18;
    const step = rnd(13) - 2; // -2..10: ledger lines to above the staff
    const dn = base + step;
    const l = dn % 7;
    const o = Math.floor(dn / 7);
    const midi = M.midiOf(l, o);
    return {
      prompt: `Name this note (${clef} clef).`,
      visual: PP.staff({ clef, l, o }),
      options: M.LET.slice(),
      answer: M.LET[l],
      onAnswer: () => PP.audio.note(midi, 0, 1),
      explain: clef === 'treble'
        ? 'Treble lines (bottom up): E G B D F — “Every Good Boy Does Fine”. Spaces: F A C E — “FACE”. Middle C sits on the first ledger line below.'
        : 'Bass lines (bottom up): G B D F A — “Good Boys Do Fine Always”. Spaces: A C E G — “All Cows Eat Grass”. Middle C sits on the first ledger line above.',
    };
  }

  function intervalQ(mode) {
    const root = 48 + rnd(25);
    const iv = 1 + rnd(12);
    const answer = M.INTERVALS[iv];
    const q = {
      prompt: mode === 'eye' ? 'Name the interval between the two highlighted keys.' : 'Listen and name the interval (lowest note first).',
      options: M.INTERVALS.slice(1),
      answer,
      onAnswer: () => PP.audio.seq([root, root + iv], 0.7),
      explain: `${answer} = ${iv} semitone${iv > 1 ? 's' : ''}. Tip: learn a song for each interval (e.g. perfect 5th = “Twinkle, Twinkle”, perfect 4th = “Here Comes the Bride”).`,
    };
    if (mode === 'eye') {
      const { lo, hi } = PP.piano.rangeFor([root, root + iv], 1);
      q.visual = PP.piano({ lo, hi, marks: [root, root + iv], onKey: (m) => PP.audio.note(m, 0, 0.8), w: 24, h: 90 });
    } else {
      q.visual = h('button', { class: 'btn', onclick: () => PP.audio.seq([root, root + iv], 0.7) }, '▶ Play interval');
      q.onReady = () => PP.audio.seq([root, root + iv], 0.7);
    }
    return q;
  }

  const KEYSIGS = { 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F♯', 7: 'C♯', '-1': 'F', '-2': 'B♭', '-3': 'E♭', '-4': 'A♭', '-5': 'D♭', '-6': 'G♭', '-7': 'C♭' };
  const SHARP_ORDER = 'F♯ C♯ G♯ D♯ A♯ E♯ B♯'.split(' ');
  const FLAT_ORDER = 'B♭ E♭ A♭ D♭ G♭ C♭ F♭'.split(' ');
  const sigText = (n) => (n === 0 ? 'no sharps or flats' : `${Math.abs(n)} ${n > 0 ? 'sharp' : 'flat'}${Math.abs(n) > 1 ? 's' : ''}`);
  const sigNotes = (n) => (n > 0 ? SHARP_ORDER.slice(0, n) : FLAT_ORDER.slice(0, -n)).join(' ');
  const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];

  function keySigQ() {
    const n = rnd(15) - 7;
    const key = KEYSIGS[n];
    const explain = `${key} major has ${sigText(n)}${n ? ` (${sigNotes(n)})` : ''}. Sharps are added in the order F C G D A E B; flats in the order B E A D G C F.`;
    const type = rnd(3);
    if (type === 0) {
      return { prompt: `Which major key has ${sigText(n)}?`, options: uniqueOptions(key, Object.values(KEYSIGS)), answer: key, explain, onAnswer: () => PP.audio.seq(M.scaleMidis(key, M.SCALES.major.semis, 1), 0.2) };
    }
    if (type === 1) {
      const answer = sigText(n);
      return { prompt: `How many sharps or flats does ${key} major have?`, options: uniqueOptions(answer, [-2, -1, 1, 2, 0].map((d) => Math.max(-7, Math.min(7, n + d))).map(sigText)), answer, explain };
    }
    const deg = 1 + rnd(6);
    const names = M.spell(key, M.SCALES.major.semis);
    const answer = names[deg];
    const alt = names.filter((_, i) => i !== deg).concat([answer[0] + M.accStr((M.parse(answer).acc || 0) + 1), answer[0] + M.accStr((M.parse(answer).acc || 0) - 1)]);
    return {
      prompt: `What is the ${ORD[deg]} note of the ${key} major scale?`,
      options: uniqueOptions(answer, alt),
      answer,
      explain: `${key} major: ${names.join(' ')}. ${explain}`,
      onAnswer: () => PP.audio.seq(M.scaleMidis(key, M.SCALES.major.semis, 1), 0.2),
    };
  }

  const ROOTS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  function chordBuild() {
    const type = pick(['major', 'minor', 'dim', 'aug']);
    const root = pick(ROOTS);
    const spelled = M.chordNotes(root, type);
    const target = new Set(spelled.map(M.pc));
    return {
      prompt: `Build a ${root} ${M.CHORDS[type].name.toLowerCase()} triad: click its three keys, then Check.`,
      custom(box, finish) {
        const chosen = new Set();
        const lo = 60;
        const kb = PP.piano({
          lo, hi: lo + 23, w: 26, h: 100,
          onKey: (m) => {
            PP.audio.note(m, 0, 0.8);
            chosen.has(m) ? chosen.delete(m) : chosen.add(m);
            kb.update(new Set(), chosen);
          },
        });
        const check = () => {
          const got = new Set([...chosen].map((m) => M.mod(m, 12)));
          const ok = got.size === target.size && [...target].every((p) => got.has(p));
          PP.audio.chord([...chosen].sort((a, b) => a - b), 0, 1.2);
          finish(ok, `${root} ${M.CHORDS[type].name.toLowerCase()} = ${spelled.join(' – ')}. Formula: ${{ major: 'root, major 3rd, perfect 5th', minor: 'root, minor 3rd, perfect 5th', dim: 'root, minor 3rd, diminished 5th', aug: 'root, major 3rd, augmented 5th' }[type]}.`);
        };
        box.append(h('div', { class: 'piano-wrap' }, kb),
          h('div', { class: 'row' },
            h('button', { class: 'btn primary', onclick: check }, 'Check'),
            h('button', { class: 'btn', onclick: () => { chosen.clear(); kb.update(new Set(), chosen); } }, 'Clear')));
      },
    };
  }

  function chordEar() {
    const type = pick(['major', 'minor', 'dim', 'aug']);
    const base = 48 + rnd(13);
    const midis = M.CHORDS[type].semis.map((x) => base + x);
    const cq = ['major', 'minor', 'dim', 'aug'].map((k) => M.CHORDS[k].name);
    return {
      prompt: 'Listen to the triad and name its quality.',
      visual: h('button', { class: 'btn', onclick: () => PP.audio.chord(midis, 0, 1.4) }, '▶ Play chord'),
      options: cq,
      answer: M.CHORDS[type].name,
      onReady: () => PP.audio.chord(midis, 0, 1.4),
      onAnswer: () => PP.audio.seq(midis, 0.35),
      explain: 'Major sounds bright, minor sounds sad or dark, diminished is tense and unstable, augmented is dreamy and unresolved.',
    };
  }

  const LESSONS = [
    { id: 'treble', title: 'Reading the treble clef', blurb: 'Instantly name notes on and around the treble staff.', make: () => reading('treble'),
      intro: 'Notes on the treble clef (right hand territory) are named with the letters A–G. Learn the line and space mnemonics until naming notes is instant.' },
    { id: 'bass', title: 'Reading the bass clef', blurb: 'Same, for the left hand.', make: () => reading('bass'),
      intro: 'The bass clef (left hand territory) shifts everything: the lines are G B D F A.' },
    { id: 'intervals-eye', title: 'Intervals on the keyboard', blurb: 'Recognise intervals by the distance between keys.', make: () => intervalQ('eye'),
      intro: 'An interval is the distance between two notes, counted in semitones (adjacent keys, black or white). Count the keys between the highlighted notes.' },
    { id: 'intervals-ear', title: 'Interval ear training', blurb: 'Identify intervals by sound.', make: () => intervalQ('ear'),
      intro: 'Listen to two notes and name the interval. Associate each interval with a familiar melody.' },
    { id: 'keysigs', title: 'Key signatures & scales', blurb: 'Circle of fifths, sharps/flats, scale degrees.', make: keySigQ,
      intro: 'Each major key has a fixed set of sharps or flats. Moving up a fifth adds a sharp; moving up a fourth adds a flat.' },
    { id: 'chords-build', title: 'Build triads', blurb: 'Construct major, minor, diminished and augmented chords on the keyboard.', make: chordBuild,
      intro: 'A triad stacks two thirds. Major = major 3rd + minor 3rd. Minor = minor 3rd + major 3rd. Diminished = two minor 3rds. Augmented = two major 3rds.' },
    { id: 'chords-ear', title: 'Chord quality by ear', blurb: 'Hear the difference between triads.', make: chordEar,
      intro: 'Train your ears to distinguish major, minor, diminished and augmented triads.' },
  ];
  PP.theoryLessons = LESSONS;

  // ---------- lesson runner ----------
  function runLesson(main, lesson) {
    let correct = 0;
    let total = 0;
    const box = h('div', { class: 'card question' });
    const score = h('div', { class: 'muted' });
    const rec = () => PP.state.theory[lesson.id] || { correct: 0, total: 0 };
    const paintScore = () => (score.textContent = `This session: ${correct}/${total}  ·  All time: ${rec().correct}/${rec().total}`);
    const record = (ok) => {
      const r = rec();
      PP.state.theory[lesson.id] = { correct: r.correct + (ok ? 1 : 0), total: r.total + 1, last: PP.today() };
      PP.save();
      total++;
      if (ok) correct++;
      paintScore();
    };

    function next() {
      const q = lesson.make();
      let answered = false;
      box.replaceChildren(h('h2', {}, q.prompt));
      const feedback = h('div', { class: 'feedback' });
      const nextBtn = h('button', { class: 'btn primary', hidden: true, onclick: next }, 'Next →');
      const finish = (ok, explain) => {
        if (answered) return;
        answered = true;
        record(ok);
        feedback.className = 'feedback ' + (ok ? 'ok' : 'bad');
        feedback.textContent = (ok ? '✓ Correct. ' : `✗ Not quite${q.answer ? ` — it is ${q.answer}` : ''}. `) + (explain || q.explain || '');
        nextBtn.hidden = false;
        nextBtn.focus();
        if (q.onAnswer) q.onAnswer();
      };
      if (q.visual) box.append(h('div', { class: 'visual' }, q.visual));
      if (q.options) {
        const opts = h('div', { class: 'options' }, q.options.map((o) =>
          h('button', {
            class: 'btn option',
            onclick: (e) => {
              if (answered) return;
              const ok = o === q.answer;
              e.currentTarget.classList.add(ok ? 'right' : 'wrong');
              if (!ok) [...opts.children].find((b) => b.textContent === q.answer)?.classList.add('right');
              finish(ok);
            },
          }, o)));
        box.append(opts);
      }
      if (q.custom) q.custom(box, finish);
      box.append(feedback, nextBtn);
      if (q.onReady) q.onReady();
    }

    main.append(
      h('a', { href: '#/theory' }, '← All lessons'),
      h('h1', {}, lesson.title),
      h('p', { class: 'muted' }, lesson.intro),
      score, box);
    paintScore();
    next();
  }

  PP.route('theory', (main, [id]) => {
    const lesson = LESSONS.find((l) => l.id === id);
    if (lesson) return runLesson(main, lesson);
    main.append(
      h('h1', {}, 'Theory corner'),
      h('p', { class: 'muted' }, 'Hands-on, interactive lessons. Each one generates endless questions and tracks your accuracy.'),
      h('div', { class: 'grid' }, LESSONS.map((l) => {
        const r = PP.state.theory[l.id];
        return h('a', { class: 'card song', href: '#/theory/' + l.id },
          h('strong', {}, l.title), h('div', { class: 'muted' }, l.blurb),
          h('div', { class: 'muted small' }, r ? `${Math.round((r.correct / r.total) * 100)}% correct · ${r.total} answered` : 'Not started'));
      })));
  });
})();
