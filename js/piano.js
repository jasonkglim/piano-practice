(() => {
  const { s } = window.PP;
  const M = window.PP.music;
  const isBlack = (m) => [1, 3, 6, 8, 10].includes(M.mod(m, 12));

  // Keyboard SVG covering midi lo..hi. Click keys via onKey(midi).
  function piano({ lo, hi, marks = [], sel = [], onKey, w = 22, h = 90 }) {
    const whites = [];
    for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
    const width = whites.length * w;
    const bw = w * 0.62;
    const bh = h * 0.62;
    const svg = s('svg', { class: 'piano', viewBox: `0 0 ${width} ${h}`, width, height: h });
    const keys = new Map();
    const add = (m, attrs, label) => {
      const r = s('rect', { ...attrs, class: 'key ' + (isBlack(m) ? 'black' : 'white') });
      if (onKey) r.addEventListener('pointerdown', () => onKey(m));
      keys.set(m, r);
      svg.append(r);
      if (label) svg.append(s('text', { x: attrs.x + w / 2, y: h - 4, class: 'keylabel' }, label));
    };
    whites.forEach((m, i) => add(m, { x: i * w, y: 0, width: w, height: h }, M.mod(m, 12) === 0 ? 'C' + (Math.floor(m / 12) - 1) : ''));
    for (let m = lo; m <= hi; m++) {
      if (!isBlack(m) || m === lo) continue;
      const idx = whites.indexOf(m - 1);
      add(m, { x: (idx + 1) * w - bw / 2, y: 0, width: bw, height: bh });
    }
    svg.update = (markSet, selSet) => {
      keys.forEach((r, m) => {
        r.classList.toggle('mark', markSet.has(m));
        r.classList.toggle('sel', selSet.has(m));
      });
    };
    svg.update(new Set(marks), new Set(sel));
    return svg;
  }

  // Pick a keyboard range (whole octaves) that covers the given midi notes
  piano.rangeFor = (midis, minOctaves = 1) => {
    const lo = Math.min(...midis) - M.mod(Math.min(...midis), 12);
    const topC = Math.max(...midis) - M.mod(Math.max(...midis), 12);
    return { lo, hi: Math.max(topC + 11, lo + 12 * minOctaves - 1) };
  };

  // Single note on a staff. clef: 'treble' | 'bass'; letterIdx 0..6 (C..B)
  function staff({ clef, l, o, acc = 0 }) {
    const base = clef === 'treble' ? 4 * 7 + 2 : 2 * 7 + 4; // bottom line: E4 / G2
    const step = o * 7 + l - base;
    const yOf = (st) => 70 - st * 5;
    const svg = s('svg', { class: 'staff', viewBox: '0 0 170 130', width: 170, height: 130 });
    for (let i = 0; i < 5; i++) svg.append(s('line', { x1: 8, x2: 162, y1: yOf(i * 2), y2: yOf(i * 2), class: 'sline' }));
    svg.append(
      clef === 'treble'
        ? s('text', { x: 14, y: yOf(0) + 6, class: 'clef', style: 'font-size:62px' }, '\u{1D11E}')
        : s('text', { x: 14, y: yOf(8) + 22, class: 'clef', style: 'font-size:44px' }, '\u{1D122}')
    );
    const x = 105;
    for (let st = -2; st >= step; st -= 2) svg.append(s('line', { x1: x - 14, x2: x + 14, y1: yOf(st), y2: yOf(st), class: 'sline' }));
    for (let st = 10; st <= step; st += 2) svg.append(s('line', { x1: x - 14, x2: x + 14, y1: yOf(st), y2: yOf(st), class: 'sline' }));
    svg.append(s('ellipse', { cx: x, cy: yOf(step), rx: 7.5, ry: 5.2, class: 'head', transform: `rotate(-20 ${x} ${yOf(step)})` }));
    if (acc) svg.append(s('text', { x: x - 24, y: yOf(step) + 5, class: 'accidental' }, M.accStr(acc)));
    return svg;
  }

  window.PP.piano = piano;
  window.PP.staff = staff;
})();
