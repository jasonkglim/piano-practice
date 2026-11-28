(() => {
  const PP = window.PP;
  const { h } = PP;

  const STATUSES = {
    learning: 'Learning',
    polishing: 'Polishing',
    mastered: 'Mastered',
    wishlist: 'Want to learn',
  };

  const youtubeId = (url) => {
    const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|v\/))([\w-]{11})/.exec(url || '');
    return m ? m[1] : null;
  };
  const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : 'https://' + u);

  const PROVIDERS = [
    ['IMSLP (free scores)', (q) => `https://imslp.org/index.php?search=${q}`],
    ['MuseScore', (q) => `https://musescore.com/sheetmusic?text=${q}`],
    ['Mutopia Project', (q) => `https://www.mutopiaproject.org/cgibin/make-table.cgi?searchingfor=${q}`],
    ['8notes', (q) => `https://www.8notes.com/search/?q=${q}`],
    ['YouTube', (q) => `https://www.youtube.com/results?search_query=${q}`],
    ['Musopen (recordings)', (q) => `https://musopen.org/search/?q=${q}`],
  ];

  // ---------- list ----------
  function songCard(song) {
    return h('a', { class: 'card song', href: '#/repertoire/' + song.id },
      h('div', { class: 'song-head' },
        h('strong', {}, song.title),
        h('span', { class: 'badge status-' + song.status }, STATUSES[song.status])),
      h('div', { class: 'muted' }, song.composer || 'Unknown composer'),
      h('div', { class: 'muted small' },
        [song.youtube ? '▶ video' : null, song.files?.length ? `📎 ${song.files.length} file${song.files.length > 1 ? 's' : ''}` : null,
          song.lastPracticed ? `last played ${song.lastPracticed}` : 'not practiced yet'].filter(Boolean).join(' · ')));
  }

  function renderList(main) {
    let filter = 'all';
    let query = '';
    const grid = h('div', { class: 'grid' });
    const paint = () => {
      const q = query.toLowerCase();
      const songs = PP.state.songs
        .filter((s) => (filter === 'all' || s.status === filter) && (!q || `${s.title} ${s.composer}`.toLowerCase().includes(q)))
        .sort((a, b) => a.title.localeCompare(b.title));
      grid.replaceChildren(...(songs.length ? songs.map(songCard) : [h('p', { class: 'muted' }, 'No songs yet. Add one, or find new music.')]));
    };
    const tabs = h('div', { class: 'tabs' },
      ['all', ...Object.keys(STATUSES)].map((k) =>
        h('button', {
          class: 'tab' + (k === filter ? ' active' : ''),
          onclick: (e) => { filter = k; tabs.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === e.currentTarget)); paint(); },
        }, k === 'all' ? 'All' : STATUSES[k])));
    main.append(
      h('h1', {}, 'Repertoire'),
      h('div', { class: 'row' },
        h('input', { type: 'search', placeholder: 'Search my songs…', oninput: (e) => { query = e.target.value; paint(); } }),
        h('button', { class: 'btn primary', onclick: () => editSong() }, '+ Add song'),
        h('a', { class: 'btn', href: '#/repertoire/find' }, '🔍 Find new music')),
      tabs, grid);
    paint();
  }

  // ---------- add / edit ----------
  function editSong(song, prefill) {
    const isNew = !song;
    const s = song ? structuredClone(song) : { id: PP.uid(), title: '', composer: '', status: 'learning', notes: '', youtube: '', links: [], files: [], added: PP.today(), ...prefill };
    const pending = []; // {meta, blob}
    const removed = [];
    const dlg = h('dialog', { class: 'modal' });
    const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
    const title = h('input', { value: s.title, required: true });
    const composer = h('input', { value: s.composer });
    const status = h('select', {}, Object.entries(STATUSES).map(([k, v]) => h('option', { value: k, selected: k === s.status }, v)));
    const yt = h('input', { value: s.youtube, placeholder: 'https://www.youtube.com/watch?v=…' });
    const notes = h('textarea', { rows: 3, placeholder: 'Practice notes, tricky bars, goals…' }, s.notes);
    const links = h('textarea', { rows: 2, placeholder: 'Other links, one per line (sheet music pages, tutorials…)' }, s.links.join('\n'));
    const fileList = h('ul', { class: 'filelist' });
    const paintFiles = () =>
      fileList.replaceChildren(...[...s.files.map((f) => ({ f, existing: true })), ...pending.map((p) => ({ f: p.meta }))].map(({ f, existing }) =>
        h('li', {}, `${f.name} `, h('span', { class: 'muted' }, PP.fmtBytes(f.size)), ' ',
          h('button', {
            type: 'button', class: 'link', onclick: () => {
              if (existing) { s.files = s.files.filter((x) => x.id !== f.id); removed.push(f.id); }
              else pending.splice(pending.findIndex((p) => p.meta.id === f.id), 1);
              paintFiles();
            },
          }, 'remove'))));
    paintFiles();
    const picker = h('input', {
      type: 'file', multiple: true, accept: '.pdf,audio/*,video/*,image/*,.mid,.midi,.mxl,.musicxml',
      onchange: () => {
        for (const file of picker.files) pending.push({ meta: { id: PP.uid(), name: file.name, type: file.type, size: file.size }, blob: file });
        picker.value = '';
        paintFiles();
      },
    });
    const form = h('form', { method: 'dialog', class: 'form' },
      h('h2', {}, isNew ? 'Add song' : 'Edit song'),
      field('Title', title), field('Composer / artist', composer), field('Status', status),
      field('YouTube link', yt), field('Links', links),
      field('Sheet music & audio files (PDF, MP3, MIDI, images…)', picker), fileList,
      field('Notes', notes),
      h('div', { class: 'row end' },
        h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'),
        h('button', { class: 'btn primary', type: 'submit' }, 'Save')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!title.value.trim()) return title.focus();
      Object.assign(s, {
        title: title.value.trim(), composer: composer.value.trim(), status: status.value,
        youtube: yt.value.trim(), notes: notes.value, links: links.value.split('\n').map((x) => x.trim()).filter(Boolean),
      });
      try {
        for (const p of pending) {
          // copy into memory so the stored blob never depends on the original file handle
          await PP.files.put(p.meta.id, new Blob([await p.blob.arrayBuffer()], { type: p.blob.type }));
          s.files.push(p.meta);
        }
        for (const id of removed) await PP.files.del(id);
      } catch (err) {
        return PP.toast('Could not store files: ' + err.message);
      }
      if (isNew) PP.state.songs.push(s);
      else PP.state.songs[PP.state.songs.findIndex((x) => x.id === s.id)] = s;
      s.modified = Date.now();
      PP.save();
      dlg.close();
      location.hash = '#/repertoire/' + s.id;
      PP.render();
    });
    dlg.append(form);
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }

  // ---------- detail ----------
  function renderDetail(main, song) {
    const urls = [];
    PP.onLeave(() => urls.forEach(URL.revokeObjectURL));
    const vid = youtubeId(song.youtube);
    const filesBox = h('div', {});
    main.append(
      h('a', { href: '#/repertoire' }, '← Back to repertoire'),
      h('div', { class: 'song-head big' },
        h('h1', {}, song.title),
        h('span', { class: 'badge status-' + song.status }, STATUSES[song.status])),
      h('p', { class: 'muted' }, song.composer || 'Unknown composer'),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => {
          song.lastPracticed = PP.today();
          song.practiceCount = (song.practiceCount || 0) + 1;
          song.modified = Date.now();
          PP.save();
          PP.toast('Marked as practiced today');
          PP.render();
        } }, '✓ Practiced today'),
        h('button', { class: 'btn', onclick: () => editSong(song) }, 'Edit'),
        h('button', { class: 'btn danger', onclick: async () => {
          if (!confirm(`Delete "${song.title}" and its files?`)) return;
          for (const f of song.files || []) await PP.files.del(f.id);
          PP.state.songs = PP.state.songs.filter((x) => x.id !== song.id);
          PP.state.deleted[song.id] = Date.now();
          PP.save();
          location.hash = '#/repertoire';
        } }, 'Delete')),
      h('p', { class: 'muted small' }, `Practiced ${song.practiceCount || 0} time(s)${song.lastPracticed ? ` · last ${song.lastPracticed}` : ''} · added ${song.added}`),
      song.notes ? h('div', { class: 'card' }, h('h2', {}, 'Notes'), h('p', { class: 'pre' }, song.notes)) : null,
      song.youtube
        ? h('div', { class: 'card' }, h('h2', {}, 'Video / audio'),
            vid ? h('div', { class: 'video' }, h('iframe', {
              src: `https://www.youtube-nocookie.com/embed/${vid}`, allowfullscreen: true,
              allow: 'accelerometer; autoplay; encrypted-media; picture-in-picture', referrerpolicy: 'strict-origin-when-cross-origin', title: 'YouTube player',
            })) : null,
            h('a', { href: safeUrl(song.youtube), target: '_blank', rel: 'noopener' }, 'Open on YouTube ↗'))
        : null,
      song.links?.length ? h('div', { class: 'card' }, h('h2', {}, 'Links'), h('ul', {}, song.links.map((l) => h('li', {}, h('a', { href: safeUrl(l), target: '_blank', rel: 'noopener' }, l))))) : null,
      h('div', { class: 'card' }, h('h2', {}, 'Sheet music & files'), filesBox));

    (async () => {
      if (!song.files?.length) return filesBox.append(h('p', { class: 'muted' }, 'No files attached. Use Edit to upload PDF sheet music or audio.'));
      for (const f of song.files) {
        const blob = await PP.files.get(f.id);
        if (!blob) { filesBox.append(h('p', { class: 'muted' }, `${f.name} — missing from this browser's storage`)); continue; }
        const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
        const typed = isPdf && blob.type !== 'application/pdf' ? new Blob([blob], { type: 'application/pdf' }) : blob;
        const url = URL.createObjectURL(typed);
        urls.push(url);
        const item = h('div', { class: 'file' },
          h('div', { class: 'row' }, h('strong', {}, f.name), h('span', { class: 'muted' }, PP.fmtBytes(f.size)),
            h('a', { href: url, target: '_blank', class: 'btn small' }, 'Open ↗'),
            h('a', { href: url, download: f.name, class: 'btn small' }, 'Download')));
        if (isPdf) item.append(h('iframe', { class: 'pdf', src: url, title: f.name }));
        else if (f.type.startsWith('audio/')) item.append(h('audio', { controls: true, src: url }));
        else if (f.type.startsWith('video/')) item.append(h('video', { controls: true, src: url, class: 'vid' }));
        else if (f.type.startsWith('image/')) item.append(h('img', { src: url, class: 'sheet-img', alt: f.name }));
        filesBox.append(item);
      }
    })();
  }

  // ---------- find new music ----------
  function renderFind(main) {
    const q = h('input', { type: 'search', placeholder: 'Piece, composer or style (e.g. "Chopin nocturne")', autofocus: true });
    const links = h('div', { class: 'row wrap' });
    const results = h('div', {});
    const run = () => {
      const term = q.value.trim();
      if (!term) return;
      const enc = encodeURIComponent(term);
      links.replaceChildren(...PROVIDERS.map(([name, url]) => h('a', { class: 'btn', href: url(enc), target: '_blank', rel: 'noopener' }, name + ' ↗')));
      results.replaceChildren(h('button', { class: 'btn', onclick: () => editSong(null, { title: term, status: 'wishlist' }) }, `+ Add “${term}” to wishlist`));
    };
    q.addEventListener('keydown', (e) => e.key === 'Enter' && run());
    main.append(
      h('a', { href: '#/repertoire' }, '← Back to repertoire'),
      h('h1', {}, 'Find new music'),
      h('p', { class: 'muted' }, 'Search free scores and recordings on popular sites. Found something? Add it to your wishlist, then attach the PDF or a YouTube link.'),
      h('div', { class: 'row' }, q, h('button', { class: 'btn primary', onclick: run }, 'Search')),
      links, results);
  }

  PP.route('repertoire', (main, [id]) => {
    if (id === 'find') return renderFind(main);
    if (id) {
      const song = PP.state.songs.find((s) => s.id === id);
      if (song) return renderDetail(main, song);
    }
    renderList(main);
  });
})();
