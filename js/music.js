(() => {
  const LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const NAT = [0, 2, 4, 5, 7, 9, 11];
  const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

  const mod = (n, m) => ((n % m) + m) % m;
  const accStr = (n) => (n > 0 ? '♯'.repeat(n) : '♭'.repeat(-n));

  function parse(name) {
    const m = /^([A-G])([♯♭#b]*)$/.exec(name);
    if (!m) throw new Error('bad note name: ' + name);
    let acc = 0;
    for (const c of m[2]) acc += c === '♯' || c === '#' ? 1 : -1;
    return { l: LET.indexOf(m[1]), acc };
  }
  const pc = (name) => {
    const { l, acc } = parse(name);
    return mod(NAT[l] + acc, 12);
  };

  // Spell notes with consecutive letter names, e.g. spell('D♭', major) -> D♭ E♭ F G♭ A♭ B♭ C
  function spell(root, semis, degs) {
    const r = parse(root);
    const rpc = pc(root);
    return semis.map((s, i) => {
      const li = mod(r.l + (degs ? degs[i] : i), 7);
      const diff = mod(rpc + s - NAT[li] + 6, 12) - 6;
      return LET[li] + accStr(diff);
    });
  }

  const SCALES = {
    major: { name: 'Major', semis: [0, 2, 4, 5, 7, 9, 11], minor: false },
    natural: { name: 'Natural minor', semis: [0, 2, 3, 5, 7, 8, 10], minor: true },
    harmonic: { name: 'Harmonic minor', semis: [0, 2, 3, 5, 7, 8, 11], minor: true },
    melodic: { name: 'Melodic minor (ascending)', semis: [0, 2, 3, 5, 7, 9, 11], minor: true },
    pentatonic: { name: 'Major pentatonic', semis: [0, 2, 4, 7, 9], degs: [0, 1, 2, 4, 5], minor: false },
  };
  const CHORDS = {
    major: { name: 'Major', suffix: '', semis: [0, 4, 7] },
    minor: { name: 'Minor', suffix: 'm', semis: [0, 3, 7] },
    dim: { name: 'Diminished', suffix: 'dim', semis: [0, 3, 6] },
    aug: { name: 'Augmented', suffix: 'aug', semis: [0, 4, 8] },
    dom7: { name: 'Dominant 7th', suffix: '7', semis: [0, 4, 7, 10], degs: [0, 2, 4, 6] },
    maj7: { name: 'Major 7th', suffix: 'maj7', semis: [0, 4, 7, 11], degs: [0, 2, 4, 6] },
  };
  const MAJOR_FIFTHS = ['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'D♭', 'A♭', 'E♭', 'B♭', 'F'];
  const MINOR_FIFTHS = ['A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'E♭', 'B♭', 'F', 'C', 'G', 'D'];
  const INTERVALS = [
    'Unison', 'Minor 2nd', 'Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th',
    'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th', 'Octave',
  ];

  // Starting midi for a root, kept in a comfortable range around middle C
  const baseMidi = (root) => {
    const p = pc(root);
    return 60 + p - (p >= 7 ? 12 : 0);
  };
  const midiOf = (letterIdx, octave, acc = 0) => 12 * (octave + 1) + NAT[letterIdx] + acc;
  const midiName = (m) => SHARP_NAMES[mod(m, 12)] + (Math.floor(m / 12) - 1);
  // lowest midi strictly above `prev` with pitch class p
  const midiAbove = (prev, p) => prev + (mod(p - prev, 12) || 12);

  function scaleMidis(root, semis, octaves = 2) {
    const base = baseMidi(root);
    const out = [];
    for (let o = 0; o < octaves; o++) semis.forEach((s) => out.push(base + s + 12 * o));
    out.push(base + 12 * octaves);
    return out;
  }
  function scaleNames(root, semis, degs) {
    const n = spell(root, semis, degs);
    return [...n, n[0]];
  }
  const chordNotes = (root, type) => spell(root, CHORDS[type].semis, CHORDS[type].degs || [0, 2, 4]);
  const chordLabel = (root, type) => root + CHORDS[type].suffix;

  window.PP.music = {
    LET, NAT, SCALES, CHORDS, MAJOR_FIFTHS, MINOR_FIFTHS, INTERVALS,
    mod, accStr, parse, pc, spell, baseMidi, midiOf, midiName, midiAbove,
    scaleMidis, scaleNames, chordNotes, chordLabel,
  };
})();
