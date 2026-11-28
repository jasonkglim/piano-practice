(() => {
  const PP = window.PP;
  const { h } = PP;

  // ---------- metronome panel ----------
  const met = PP.metronome;
  const bpmLabel = h('span', { class: 'bpm' });
  const bpmInput = h('input', { type: 'range', min: 20, max: 240, value: met.bpm, oninput: (e) => met.setBpm(Number(e.target.value)) });
  const dots = h('div', { class: 'dots' });
  const toggle = h('button', { class: 'btn primary', onclick: () => met.toggle() });
  const beatsSel = h('select', { onchange: (e) => { met.setBeats(Number(e.target.value)); paintDots(); } },
    [2, 3, 4, 5, 6, 7].map((n) => h('option', { value: n, selected: n === met.beats }, `${n}/4`)));
  function paintDots(active = -1) {
    dots.replaceChildren(...Array.from({ length: met.beats }, (_, i) => h('span', { class: 'dot' + (i === active ? ' on' : '') + (i === 0 ? ' first' : '') })));
  }
  const refresh = (beat) => {
    bpmLabel.textContent = `${met.bpm} bpm`;
    bpmInput.value = met.bpm;
    toggle.textContent = met.running ? '■ Stop' : '▶ Start';
    paintDots(met.running && typeof beat === 'number' ? beat : -1);
  };
  met.listeners.add(refresh);
  refresh();
  const panel = h('div', { class: 'metro-panel', hidden: true },
    h('strong', {}, 'Metronome'), bpmLabel, bpmInput,
    h('div', { class: 'row' },
      h('button', { class: 'btn small', onclick: () => met.setBpm(met.bpm - 1) }, '−'),
      h('button', { class: 'btn small', onclick: () => met.setBpm(met.bpm + 1) }, '+'),
      h('button', { class: 'btn small', onclick: () => met.tap() }, 'Tap'), beatsSel),
    dots, toggle);
  document.getElementById('metro').append(
    h('button', { class: 'btn', onclick: () => (panel.hidden = !panel.hidden), title: 'Metronome' }, '🎵 Metronome'), panel);

  // ---------- backup / restore ----------
  const blobToDataUrl = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  async function exportData() {
    const files = {};
    for (const song of PP.state.songs) {
      for (const f of song.files || []) {
        const blob = await PP.files.get(f.id);
        if (blob) files[f.id] = await blobToDataUrl(blob);
      }
    }
    const data = new Blob([JSON.stringify({ app: 'piano-practice', version: 1, state: PP.state, files })], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(data), download: `piano-practice-backup-${PP.today()}.json` });
    a.click();
    URL.revokeObjectURL(a.href);
  }
  async function importData(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'piano-practice') throw new Error('not a piano-practice backup');
      if (!confirm('Replace all current data with this backup?')) return;
      for (const [id, url] of Object.entries(data.files || {})) await PP.files.put(id, await (await fetch(url)).blob());
      PP.replaceState(data.state);
      PP.toast('Backup restored');
      PP.render();
    } catch (e) {
      PP.toast('Import failed: ' + e.message);
    }
  }
  const picker = h('input', { type: 'file', accept: 'application/json', hidden: true, onchange: () => picker.files[0] && importData(picker.files[0]) });
  document.getElementById('backup').append(
    h('button', { class: 'link', onclick: exportData }, 'Export backup'), ' · ',
    h('button', { class: 'link', onclick: () => picker.click() }, 'Import backup'), picker);

  window.addEventListener('hashchange', PP.render);
  PP.render();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
