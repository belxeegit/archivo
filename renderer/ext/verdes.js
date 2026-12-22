// relicario 2.23.0 — «Borrar imágenes verdes» de tu biblioteca, consola por consola (Juanjo: todas de golpe era
// pesadísimo). Ajustes → Biblioteca → «Borrar imágenes verdes» → «En mi biblioteca» abre esta lista. Cada consola se
// revisa aparte (main.js, library-clean-green con { platform }); antes de mandar nada a la papelera pregunta, como antes.
(function () {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.greenConsoles) return;
  const esc = B.esc, n = (x) => (+x || 0).toLocaleString('es');
  let list = [], done = {}, busy = '', dirty = false;

  function rowText(id) {
    if (busy === id) return 'buscando…';
    const d = done[id];
    if (!d) return 'Revisar ›';
    if (d.cancel) return 'sin borrar · otra vez ›';
    if (d.error) return d.error;
    if (!d.found) return `ninguna verde (${n(d.scanned)} revisadas) ✓`;
    return `${n(d.trashed)} a la papelera${d.failed ? ` (${n(d.failed)} no)` : ''} ✓`;
  }
  function paint(el) {
    for (const b of el.querySelectorAll('[data-verde]')) b.querySelector('.setting-value').textContent = rowText(b.dataset.verde);
  }
  async function render(el) {
    el.innerHTML = `<h1 class="settings-title">Borrar imágenes verdes</h1>
      <p class="acc-help">Elige una consola: relicario busca sus imágenes verdes de ScreenScraper (lo importado de Skraper y lo bajado de ScreenScraper), te dice cuántas hay y, si le dices que sí, las manda a la papelera y las quita de las fichas. Luego sigue con otra.</p>
      <div class="acc-list verdes-lista"><p class="acc-help">Mirando tus consolas…</p></div>`;
    list = (await api.greenConsoles()) || [];
    const box = el.querySelector('.verdes-lista');
    if (!list.length) { box.innerHTML = '<p class="acc-help">No hay imágenes importadas ni bajadas en tu biblioteca.</p>'; return; }
    box.innerHTML = list.map((p) => `<button type="button" class="setting" data-nav data-verde="${esc(p.id)}"><span class="setting-label">${esc(p.name)}${p.year ? ` <small>${p.year}</small>` : ''}</span><span class="setting-value"></span></button>`).join('')
      + '<button type="button" class="setting" data-nav data-verde="*"><span class="setting-label">Todas a la vez</span><span class="setting-value"></span></button>';
    box.querySelectorAll('[data-verde]').forEach((b) => (b.onclick = () => run(el, b.dataset.verde)));
    paint(el);
    B.focus(box.querySelector('[data-verde]'), true);
  }
  async function run(el, id) {
    if (busy) return;
    busy = id; paint(el);
    let r;
    try { r = await api.libraryCleanGreen({ platform: id }); } catch (e) { r = { error: 'No se pudo' }; }
    busy = '';
    done[id] = r && r.cancel ? { cancel: true } : r && r.ok ? r : { error: (r && r.error) || 'No se pudo' };
    if (r && r.trashed) dirty = true;
    paint(el);
  }

  B.registerScreen('verdes', {
    crumb: ['Ajustes', 'Imágenes verdes'],
    render(el) { done = {}; render(el); },
    hints: () => [['A', 'Revisar'], ['B', 'Volver']],
    onAction(a) {
      if (a === 'back' && busy) { B.toast('Espera a que acabe con esta consola'); return true; }
      if (a === 'back' && dirty) { dirty = false; B.toast('Recargando para que las fichas salgan sin lo borrado…'); setTimeout(() => location.reload(), 1500); }
      return false;
    },
  });
})();
