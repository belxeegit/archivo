// relicario 1.0.3 (2.7.0: + Wikipedia) — Pestaña «Curiosidades» en la ficha: trucos, contenido cortado, anécdotas y secretos.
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

  // 2.7.0: miles de curiosidades más, sacadas de Wikipedia en español (renderer/curiosidades/wikipedia.js, unos MB).
  // Cada una es una frase del artículo del juego, tal cual, con su apartado (Desarrollo, Ventas, Legado…) y el enlace
  // al artículo para comprobarla. Se carga sola unos segundos después de arrancar (o al abrir la pestaña).
  let wiki = null, wikiLoading = null;
  const wikiIndex = new Map();
  function loadWiki() {
    if (wiki || wikiLoading) return wikiLoading || Promise.resolve();
    wikiLoading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'curiosidades/wikipedia.js';
      s.onload = () => {
        const d = window.RELICARIO_CURIOSIDADES_WIKI;
        wiki = (d && Array.isArray(d.juegos)) ? d.juegos : [];
        for (const e of wiki) for (const t of e.t || []) {
          const k = normT(t); if (!k) continue;
          const l = wikiIndex.get(k); if (l) { if (!l.includes(e)) l.push(e); } else wikiIndex.set(k, [e]);
        }
        resolve();
      };
      s.onerror = () => { wiki = []; resolve(); };
      document.head.appendChild(s);
    });
    return wikiLoading;
  }
  setTimeout(loadWiki, 6000);
  const wikiUrl = (w) => 'https://es.wikipedia.org/wiki/' + encodeURIComponent(String(w).replace(/ /g, '_'));
  // Artículo de Wikipedia de un juego (el primero que case), para el botón de la pestaña.
  function wikiOf(g, keys) {
    for (const k of keys) for (const e of wikiIndex.get(k) || []) if (!e.p || !e.p.length || e.p.includes(g.platform)) return e;
    return null;
  }

  // Entradas → índice por título. Cada curiosidad: {tipo, titulo, texto}.
  function entries() { return [...(window.RELICARIO_CURIOSIDADES || []), ...own]; }
  const keysOf = (g) => new Set([g.title, ...(g.versions || []).map((v) => v.title)].map(normT).filter(Boolean));
  function itemsFor(g) {
    const keys = keysOf(g);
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
    // Las de Wikipedia van detrás de las escritas a mano. Sin título propio: la frase es la curiosidad.
    const seen = new Set();
    for (const k of keys) for (const e of wikiIndex.get(k) || []) {
      if (seen.has(e) || (e.p && e.p.length && !e.p.includes(g.platform))) continue;
      seen.add(e);
      for (const it of e.i || []) if (TYPES[it[0]] && it[2]) out.push({ tipo: it[0], titulo: '', seccion: it[1], texto: it[2], fuente: e.w });
    }
    return out;
  }

  let filter = 'all';
  const card = (x) => x.fuente
    ? `<article class="cu-card cu-${x.tipo} cu-w" data-nav><span class="cu-ic">${TYPES[x.tipo][1]}</span><div><small>${TYPES[x.tipo][0]}${x.seccion ? ` · ${esc(x.seccion)}` : ''}</small><p>${esc(x.texto)}</p></div><span class="cu-wb" title="Wikipedia">W</span></article>`
    : `<article class="cu-card cu-${x.tipo}" data-nav><span class="cu-ic">${TYPES[x.tipo][1]}</span><div><small>${TYPES[x.tipo][0]}</small><h4>${esc(x.titulo)}</h4>${x.texto ? `<p>${esc(x.texto)}</p>` : ''}</div></article>`;
  function render(g) {
    const all = itemsFor(g);
    const present = Object.keys(TYPES).filter((t) => all.some((x) => x.tipo === t));
    if (filter !== 'all' && !present.includes(filter)) filter = 'all';
    const list = all.filter((x) => filter === 'all' || x.tipo === filter);
    return `<div class="cu-tab">
      <nav class="cu-filters">${['all', ...present].map((t) => `<button type="button" class="cu-f${t === filter ? ' on' : ''}" data-nav data-f="${t}">${t === 'all' ? 'Todas' : TYPES[t][2]} · ${t === 'all' ? all.length : all.filter((x) => x.tipo === t).length}</button>`).join('')}</nav>
      ${all.length ? '' : '<p class="hint-small">Aún no hay curiosidades escritas de este juego. Mira en estas webs:</p>'}
      ${!all.length && !wiki ? '<p class="hint-small cu-wait">Cargando las curiosidades de Wikipedia…</p>' : ''}
      <div class="cu-list">${list.map(card).join('')}</div>
      ${all.some((x) => x.fuente) ? `<p class="cu-src">Las marcadas con <b>W</b> son frases del artículo de Wikipedia en español <i>${esc(all.find((x) => x.fuente).fuente)}</i>, tal cual.</p>` : ''}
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
    const w = site === 'wiki' ? wikiOf(g, keysOf(g)) : null;
    if (w) url = wikiUrl(w.w);
    else if (site === 'wiki' && window.Creadores && window.Creadores.infoOf) {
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
      // Si Wikipedia aún no se había cargado, se vuelve a pintar cuando llega (sin mover el foco si ya estás dentro).
      if (!wiki) loadWiki().then(() => {
        const box = body.querySelector('.cu-tab');
        if (!box || !box.isConnected || box.contains(B.focused)) return;
        box.outerHTML = render(g); wire(body, g);
      });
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
  window.Curiosidades = { itemsFor, load: loadWiki };
})();
