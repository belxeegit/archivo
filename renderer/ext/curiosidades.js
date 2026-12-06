// relicario 1.0.3 — Pestaña «Curiosidades» en la ficha: trucos, contenido cortado, anécdotas y secretos.
// Los de serie están en curiosidades-datos.js; los tuyos, en Relicario-datos/usuario/curiosidades.json (mismo formato)
// y se suman. En todos los juegos hay enlaces a The Cutting Room Floor y Wikipedia para ver más.
(() => {
  const B = window.Boxshelf;
  if (!B) return;
  const esc = (s) => B.esc(s);
  const TYPES = {
    truco: ['Truco', '▲', 'Trucos'], cortado: ['Contenido cortado', '✂', 'Contenido cortado'],
    anecdota: ['Anécdota', '✦', 'Anécdotas'], secreto: ['Secreto', '◈', 'Secretos'],
  };
  const normT = (t) => B.norm(t).replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
  let own = [];
  Promise.resolve(B.store.get('curiosidades')).then((d) => { if (Array.isArray(d)) own = d; }).catch(() => {});

  // Entradas → índice por título. Cada curiosidad: {tipo, titulo, texto}.
  function entries() { return [...(window.RELICARIO_CURIOSIDADES || []), ...own]; }
  function itemsFor(g) {
    const keys = new Set([g.title, ...(g.versions || []).map((v) => v.title)].map(normT).filter(Boolean));
    const out = [];
    for (const e of entries()) {
      if (!e || !Array.isArray(e.titles)) continue;
      if (e.platforms && e.platforms.length && !e.platforms.includes(g.platform)) continue;
      if (!e.titles.some((t) => keys.has(normT(t)))) continue;
      for (const it of e.items || []) {
        const x = Array.isArray(it) ? { tipo: it[0], titulo: it[1], texto: it[2] } : it;
        if (x && TYPES[x.tipo] && x.titulo) out.push(x);
      }
    }
    return out;
  }

  let filter = 'all';
  function render(g) {
    const all = itemsFor(g);
    const present = Object.keys(TYPES).filter((t) => all.some((x) => x.tipo === t));
    if (filter !== 'all' && !present.includes(filter)) filter = 'all';
    const list = all.filter((x) => filter === 'all' || x.tipo === filter);
    return `<div class="cu-tab">
      <nav class="cu-filters">${['all', ...present].map((t) => `<button type="button" class="cu-f${t === filter ? ' on' : ''}" data-nav data-f="${t}">${t === 'all' ? 'Todas' : TYPES[t][2]} · ${t === 'all' ? all.length : all.filter((x) => x.tipo === t).length}</button>`).join('')}</nav>
      ${all.length ? '' : '<p class="hint-small">Aún no hay curiosidades escritas de este juego. Mira en estas webs:</p>'}
      ${list.map((x) => `<article class="cu-card cu-${x.tipo}" data-nav><span class="cu-ic">${TYPES[x.tipo][1]}</span><div><small>${TYPES[x.tipo][0]}</small><h4>${esc(x.titulo)}</h4>${x.texto ? `<p>${esc(x.texto)}</p>` : ''}</div></article>`).join('')}
      <div class="cu-links">${all.length ? '<small>Más en</small>' : ''}<button type="button" class="btn ext-link cu-link" data-nav data-site="tcrf">The Cutting Room Floor ↗</button><button type="button" class="btn ext-link cu-link" data-nav data-site="wiki">Wikipedia ↗</button></div>
    </div>`;
  }
  // Enlaces: The Cutting Room Floor (contenido cortado y secretos, en inglés) y Wikipedia (la página del juego si
  // Creadores ya la encontró; si no, una búsqueda).
  const searchTitle = (g) => String(g.title).replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+-\s+/g, ': ').replace(/\s+/g, ' ').trim();
  async function openSite(site, g) {
    const t = searchTitle(g);
    let url = site === 'tcrf' ? 'https://tcrf.net/index.php?search=' + encodeURIComponent(t)
      : 'https://es.wikipedia.org/w/index.php?search=' + encodeURIComponent(t + ' videojuego');
    if (site === 'wiki' && window.Creadores && window.Creadores.infoOf) {
      const info = await Promise.race([window.Creadores.infoOf(g), new Promise((r) => setTimeout(() => r(null), 1500))]);
      if (info && info.wiki) url = info.wiki;
    }
    B.openExternal(url);
  }
  B.registerTab({
    id: 'curiosidades', label: 'Curiosidades',
    show: () => true,
    render: (g) => { filter = 'all'; return render(g); },
    wire: function wire(body, g) {
      body.querySelectorAll('.cu-link').forEach((b) => (b.onclick = () => { B.play('accept'); openSite(b.dataset.site, g); }));
      body.querySelectorAll('.cu-f').forEach((b) => (b.onclick = () => {
        if (filter === b.dataset.f) return;
        filter = b.dataset.f; B.play('move');
        const box = body.querySelector('.cu-tab');
        box.outerHTML = render(g);
        wire(body, g);
        B.focus(body.querySelector(`.cu-f[data-f="${filter}"]`));
      }));
    },
    hints: [['A', 'Elegir'], ['LB RB', 'Pestaña'], ['B', 'Volver']],
  });
  window.Curiosidades = { itemsFor };
})();
