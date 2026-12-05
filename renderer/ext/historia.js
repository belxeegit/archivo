// relicario — Mi historia: todos los juegos de tu diario en una cuadrícula de carátulas, al estilo de Backloggd.
// Filtros por estado (LB/RB), orden (LT/RT) y, a la derecha, la ficha de diario del juego elegido.
// Solo lee el diario (window.Diary); no cambia nada. Se abre desde Ajustes → Mi historia.
(() => {
  const B = window.Boxshelf, D = window.Diary;
  if (!B || !D) return;
  const esc = (s) => B.esc(s);

  const FILTERS = [
    ['todos', 'Todos', () => true],
    ['jugando', 'Jugando', (e) => e.status === 'jugando'],
    ['jugado', 'Terminados', (e) => e.status === 'jugado'],
    ['abandonado', 'Abandonados', (e) => e.status === 'abandonado'],
    ['pendiente', 'Pendientes', (e) => e.status === 'pendiente'],
    ['favoritos', 'Favoritos', (e) => !!e.favorite],
  ];
  const ORDERS = [['fecha', 'Fecha'], ['nota', 'Nota'], ['titulo', 'Título'], ['consola', 'Consola']];
  const ICON = { jugado: '✓', jugando: '▶', abandonado: '✕', pendiente: '◷' };
  let filter = 0, order = 0, el = null, list = [];

  const platInfo = (id) => {
    const p = (B.library.platforms || []).find((x) => x.id === id);
    return p ? { name: p.name, color: p.color || '#3b4a6b' } : { name: id === 'pc' ? 'PC' : id || '—', color: '#2a475e' };
  };
  const lastDate = (e) => e.date || ((e.history || []).map((h) => h.date).sort().pop()) || ((e.comments || []).map((c) => c.date).sort().pop()) || '';
  const fmtMin = (m) => (m >= 60 ? `${Math.round(m / 60)} h` : `${Math.round(m)} min`);

  // Todo lo anotado: cualquier juego con estado, nota, favorito o comentarios.
  function collect() {
    const games = new Map((B.library.games || []).map((g) => [g.id, g]));
    const out = [];
    for (const [id, e] of Object.entries(D.data.games)) {
      if (!e.status && !e.rating && !e.favorite && !(e.comments || []).length) continue;
      const g = games.get(id) || {};
      const platform = g.platform || e.platform || '';
      out.push({ id, e, g, title: g.title || e.title || id, platform, plat: platInfo(platform), year: g.year || e.year || '',
        cover: D.coverOf ? D.coverOf(id, e, g) : g.cover || '', date: lastDate(e) });
    }
    return out;
  }
  function sorted(items) {
    const by = ORDERS[order][0], t = (a, b) => a.title.localeCompare(b.title, 'es');
    const s = items.slice();
    if (by === 'fecha') s.sort((a, b) => b.date.localeCompare(a.date) || t(a, b));
    if (by === 'nota') s.sort((a, b) => (b.e.rating || 0) - (a.e.rating || 0) || b.date.localeCompare(a.date));
    if (by === 'titulo') s.sort(t);
    if (by === 'consola') s.sort((a, b) => a.plat.name.localeCompare(b.plat.name, 'es') || t(a, b));
    return s;
  }
  // Separadores: por año al ordenar por fecha, por consola al ordenar por consola, por nota al ordenar por nota.
  function groupOf(x) {
    const by = ORDERS[order][0];
    if (by === 'fecha') return x.date ? x.date.slice(0, 4) : 'Sin fecha';
    if (by === 'consola') return x.plat.name;
    if (by === 'nota') return x.e.rating ? `${(x.e.rating / 2).toLocaleString('es')} ★` : 'Sin nota';
    return '';
  }

  function card(x, i) {
    const st = x.e.status;
    return `<button type="button" class="hi-card" data-nav data-i="${i}" style="--i:${Math.min(i, 30)}">
      <div class="hi-cover">${D.coverInner ? D.coverInner(x) : ''}
        <span class="hi-marks">${x.e.verified ? '<i class="hi-ver">⚡</i>' : ''}${x.e.favorite ? '<i class="hi-fav">♥</i>' : ''}${(x.e.comments || []).length ? '<i class="hi-com">✎</i>' : ''}</span>
      </div>
      <span class="hi-under">${st ? `<span class="hi-st hi-st-${st}">${ICON[st] || ''}</span>` : ''}${x.e.rating ? D.stars(x.e.rating) : '<span class="hi-norate">Sin nota</span>'}</span>
    </button>`;
  }

  function render(root) {
    el = root;
    root.classList.add('hi-screen');
    const all = collect();
    const counts = FILTERS.map(([, , f]) => all.filter((x) => f(x.e)).length);
    list = sorted(all.filter((x) => FILTERS[filter][2](x.e)));
    const rated = all.filter((x) => x.e.rating);
    const avg = rated.length ? rated.reduce((s, x) => s + x.e.rating, 0) / rated.length / 2 : 0;
    let prev = null;
    const grid = list.map((x, i) => {
      const gr = groupOf(x);
      const head = gr && gr !== prev ? `<h3 class="hi-group"><b>${esc(gr)}</b><small>${list.filter((y) => groupOf(y) === gr).length}</small></h3>` : '';
      prev = gr;
      return head + card(x, i);
    }).join('');
    root.innerHTML = `<div class="hi-bg"><div class="hi-bg-layer"></div><div class="hi-bg-layer"></div></div>
      <div class="hi">
        <header class="hi-head">
          <h1>Mi historia</h1>
          <span class="hi-sum">${all.length} ${all.length === 1 ? 'juego' : 'juegos'} · ${counts[2]} terminados${avg ? ` · nota media ${avg.toLocaleString('es', { maximumFractionDigits: 1 })} ★` : ''}</span>
        </header>
        <nav class="hi-bar">
          <div class="hi-filters"><kbd>LB</kbd>${FILTERS.map(([id, label], i) => `<button type="button" class="hi-chip ${i === filter ? 'on' : ''}" data-f="${i}">${label}<small>${counts[i]}</small></button>`).join('')}<kbd>RB</kbd></div>
          <div class="hi-order"><kbd>LT</kbd><span>Orden</span>${ORDERS.map(([id, label], i) => `<button type="button" class="hi-chip ${i === order ? 'on' : ''}" data-o="${i}">${label}</button>`).join('')}<kbd>RT</kbd></div>
        </nav>
        <div class="hi-body">
          <div class="hi-grid">${grid || `<p class="empty hi-empty">${all.length ? 'Ningún juego con este filtro.' : 'Aquí saldrán todos los juegos que marques en la pestaña Diario de cada ficha, con su nota y tus comentarios.'}</p>`}</div>
          <aside class="hi-panel"></aside>
        </div>
      </div>`;
    root.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => setFilter(+b.dataset.f)));
    root.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => setOrder(+b.dataset.o)));
    root.querySelectorAll('.hi-card').forEach((n) => {
      n.onclick = () => openGame(list[+n.dataset.i]);
      n.addEventListener('bs-focus', () => panel(list[+n.dataset.i]));
    });
    const first = root.querySelector('.hi-card');
    if (first) setTimeout(() => B.focus(first), 20);
  }

  // ---------- Panel de la derecha: el diario del juego elegido ----------
  let bgFlip = 0;
  function panel(x) {
    const box = el && el.querySelector('.hi-panel');
    if (!box || !x) return;
    const e = x.e, v = e.verified;
    const hist = (e.history || []).slice().sort((a, b) => b.date.localeCompare(a.date));
    const coms = (e.comments || []).slice().reverse();
    box.innerHTML = `<div class="hi-p-in">
      <span class="hi-p-kicker">${esc([x.plat.name, x.year].filter(Boolean).join(' · '))}</span>
      <h2 class="hi-p-title">${esc(x.title)}</h2>
      <div class="hi-p-row">
        ${e.status ? `<span class="hi-p-st hi-st-${e.status}"><i>${ICON[e.status] || ''}</i>${esc(D.statusLabel(e.status))}</span>` : ''}
        ${e.date ? `<span class="hi-p-date">${esc(D.fmtDateLong(e.date))}</span>` : ''}
      </div>
      <div class="hi-p-row">${e.rating ? `${D.stars(e.rating, 'hi-p-stars')}<b class="hi-p-num">${(e.rating / 2).toLocaleString('es')}</b>` : '<span class="hi-norate">Sin nota</span>'}
        ${e.favorite ? '<span class="hi-p-fav">♥ Favorito</span>' : ''}</div>
      ${v ? `<div class="hi-p-ver">⚡ ${fmtMin(v.minutes)} en ${esc(v.emulator || v.source)}</div>` : ''}
      ${coms.length ? `<div class="hi-p-coms">${coms.slice(0, 3).map((c) => `<blockquote><time>${esc(D.fmtDateLong(c.date))}</time>${esc(c.text)}</blockquote>`).join('')}
        ${coms.length > 3 ? `<span class="hi-p-more">y ${coms.length - 3} comentarios más en su ficha</span>` : ''}</div>` : ''}
      ${hist.length > 1 ? `<ol class="hi-p-hist">${hist.map((h) => `<li class="hi-st-${h.status}"><i>${ICON[h.status] || '·'}</i>${esc(D.statusLabel(h.status))}<time>${esc(D.fmtDateLong(h.date))}</time></li>`).join('')}</ol>` : ''}
    </div>`;
    // Fondo: la carátula del juego elegido, grande y difuminada.
    const layers = el.querySelectorAll('.hi-bg-layer');
    if (layers.length === 2 && x.cover) {
      bgFlip ^= 1;
      layers[bgFlip].style.backgroundImage = `url("${x.cover}")`;
      layers[bgFlip].classList.add('on'); layers[bgFlip ^ 1].classList.remove('on');
    }
  }

  function refocusFirst() { const f = el && el.querySelector('.hi-card'); if (f) B.focus(f); }
  function setFilter(i) { filter = (i + FILTERS.length) % FILTERS.length; render(el); if (window.Theme) Theme.play('move'); setTimeout(refocusFirst, 30); }
  function setOrder(i) { order = (i + ORDERS.length) % ORDERS.length; render(el); if (window.Theme) Theme.play('move'); setTimeout(refocusFirst, 30); }
  function openGame(x) {
    if (!x) return;
    const g = (B.library.games || []).find((y) => y.id === x.id);
    if (g && B.openGame) { B.openGame(g); return; }
    D.toast(g ? 'Abre la ficha desde la biblioteca' : 'Este juego no está en la biblioteca');
  }

  B.registerScreen('historia', {
    render,
    onAction(a) {
      if (a === 'prev' || a === 'next') { setFilter(filter + (a === 'next' ? 1 : -1)); return true; }
      if (a === 'pagePrev' || a === 'pageNext') { setOrder(order + (a === 'pageNext' ? 1 : -1)); return true; }
      return false;
    },
    hints: [['LB RB', 'Filtro'], ['LT RT', 'Orden'], ['A', 'Abrir ficha'], ['B', 'Volver']],
    crumb: ['Mi historia'],
  });
  B.registerSetting({ label: 'Mi historia', value: () => { const n = collect().length; return `${n} ${n === 1 ? 'juego' : 'juegos'}`; }, accept: () => B.openScreen('historia') });
  window.Historia = { open: () => B.openScreen('historia') };
})();
