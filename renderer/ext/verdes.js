// relicario — «Borrar imágenes verdes» de tu biblioteca, consola por consola, o de una carpeta de Skraper. El trabajo lo hace
// verdes.js en el proceso principal: cada verde va a la papelera según aparece y se puede salir de la pantalla mientras busca.
// Aquí se elige la consola, se ve cómo va y lo borrado se quita de las fichas ya cargadas, sin recargar.
(function () {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.greenStart) return;
  const esc = B.esc, n = (x) => (+x || 0).toLocaleString('es');
  let list = [], st = { running: false, current: null, queue: [], done: {} };

  const isFolder = (id) => id.startsWith('dir:');
  const nameOf = (id) => (id === '*' ? 'Todas las consolas' : isFolder(id) ? 'Carpeta de Skraper' : (list.find((p) => p.id === id) || { name: id }).name);
  B.verdes = { value: () => (st.current ? `en marcha · ${st.current.text}` : '') };

  function rowText(id) {
    if (st.current && st.current.id === id) return st.current.text;
    if (st.queue.includes(id)) return 'en cola';
    const d = st.done[id];
    if (!d) return 'Buscar y borrar ›';
    if (d.error) return `${d.error} · otra vez ›`;
    const trashed = `${n(d.trashed)} a la papelera${d.failed ? ` (${n(d.failed)} no se pudieron)` : ''}`;
    if (d.stopped) return `parado · ${trashed} · seguir ›`;
    return d.trashed || d.failed ? `${trashed} ✓` : `ninguna verde (${n(d.scanned)} revisadas) ✓`;
  }
  const screen = () => document.querySelector('.screen[data-screen="verdes"]');
  function paint() {
    const el = screen(); if (!el) return;
    for (const b of el.querySelectorAll('[data-verde]')) b.querySelector('.setting-value').textContent = rowText(b.dataset.verde);
  }
  const row = (id, label) => `<button type="button" class="setting" data-nav data-verde="${esc(id)}"><span class="setting-label">${label}</span><span class="setting-value"></span></button>`;
  async function render(el) {
    el.innerHTML = `<h1 class="settings-title">Borrar imágenes verdes</h1>
      <p class="acc-help">Elige una consola: relicario busca sus imágenes verdes de ScreenScraper y las manda a la papelera según las encuentra, sin preguntar una por una. También las quita de las fichas. Puedes poner varias en cola, seguir usando relicario mientras tanto y pararlo cuando quieras pulsando otra vez: luego sigue por donde iba.</p>
      <div class="acc-list verdes-lista"><p class="acc-help">Mirando tus consolas…</p></div>`;
    const box = el.querySelector('.verdes-lista');
    [list, st] = await Promise.all([api.greenConsoles(), api.greenStatus()]);
    if (!box.isConnected) return; // se ha vuelto a pintar mientras tanto
    const folders = [...new Set([st.current && st.current.id, ...st.queue, ...Object.keys(st.done)])].filter((id) => id && isFolder(id));
    if (!list.length && !folders.length) { box.innerHTML = '<p class="acc-help">No hay imágenes importadas ni bajadas en tu biblioteca.</p>'; return; }
    box.innerHTML = folders.map((id) => row(id, `${nameOf(id)} <small>${esc(id.slice(4))}</small>`)).join('')
      + list.map((p) => row(p.id, `${esc(p.name)}${p.year ? ` <small>${p.year}</small>` : ''}`)).join('')
      + (list.length ? row('*', 'Todas a la vez') : '');
    box.querySelectorAll('[data-verde]').forEach((b) => (b.onclick = () => toggle(b.dataset.verde)));
    paint();
    if (B.screen === 'verdes') B.focus(box.querySelector('[data-verde]'));
  }
  async function toggle(id) {
    if ((st.current && st.current.id === id) || st.queue.includes(id)) { await api.greenStop(id); return; }
    const r = await api.greenStart(isFolder(id) ? { folder: id.slice(4) } : { platform: id });
    if (!r.ok) B.toast(r.error);
  }

  api.onGreenStatus((s) => {
    const was = st.current; st = s;
    paint();
    const d = was && !(s.current && s.current.id === was.id) && s.done[was.id];
    if (d && B.screen !== 'verdes') B.toast(`Imágenes verdes · ${nameOf(was.id)}: ${rowText(was.id).replace(/ [›✓]$/, '')}`);
  });
  // Fuera de las fichas ya cargadas (en games.json lo quita verdes.js): si no, saldrían huecos rotos hasta volver a abrir.
  api.onGreenGone((urls) => {
    const gone = new Set(urls), front = (o) => ((o.art || []).find((a) => a.type === 'box_front') || {}).src || '';
    for (const g of B.library.games) {
      const versions = g.versions || [];
      let touched = false;
      for (const o of [g, ...versions]) {
        if (o.art && o.art.some((a) => gone.has(a.src))) { o.art = o.art.filter((a) => !gone.has(a.src)); touched = true; }
        for (const k of ['cover', 'logo']) if (gone.has(o[k])) { o[k] = ''; touched = true; }
        if (o.screenshots && o.screenshots.some((s) => gone.has(s))) { o.screenshots = o.screenshots.filter((s) => !gone.has(s)); touched = true; }
      }
      if (!touched) continue;
      for (const v of versions) if (!v.cover) v.cover = front(v);
      if (!g.cover) g.cover = (versions.find((v) => v.cover) || {}).cover || front(g);
    }
  });
  api.greenStatus().then((s) => { st = s; });

  B.registerScreen('verdes', {
    crumb: ['Ajustes', 'Imágenes verdes'],
    render,
    hints: () => [['A', 'Empezar o parar'], ['B', 'Volver']],
  });
})();
