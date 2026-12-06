// relicario 1.0.3 — Árbol de la saga: todos los juegos de una saga en un mapa.
// Arriba, la línea principal por orden de salida; colgando de cada entrega, las portátiles y los derivados
// (Kart, Party, Tennis…) que salieron después de ella. El mismo juego en varias consolas es un solo nudo.
// Se abre con X en Explorar → Sagas, o desde la pestaña «Saga» de la ficha.
(() => {
  const B = window.Boxshelf;
  if (!B || !B.sagas) return;
  const esc = (s) => B.esc(s);
  const PORTABLE = new Set(['gb', 'gbc', 'gba', 'nds', '3ds', 'psp', 'psv', 'gg', 'ngp', 'ws', 'vb']);
  const SPIN = /\b(kart|party|tennis|golf|picross|puzzle|pinball|racing|olympic|smash|cookie|paint|typing|hotel|baseball|soccer|football|basketball|strikers|sports|pachinko|mahjong|quiz|card|board|educational|learning|dance|music|drum|fitness|tetris|dr\.? )/i;
  const normT = (t) => B.norm(t).replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
  const platName = (id) => ((B.library.platforms || []).find((p) => p.id === id) || {}).name || id;

  // Nudos: un juego por título, con todas sus consolas y su año más antiguo.
  function build(saga) {
    const m = new Map();
    for (const g of saga.games) {
      const k = normT(g.title);
      const n = m.get(k);
      if (!n) m.set(k, { g, plats: new Set([g.platform]), year: g.year || 0 });
      else {
        n.plats.add(g.platform);
        if (g.year && (!n.year || g.year < n.year)) n.year = g.year;
        if ((!n.g.cover && g.cover) || (g === B.game)) n.g = g;
      }
    }
    const nodes = [...m.values()].sort((a, b) => (a.year || 9999) - (b.year || 9999) || a.g.title.localeCompare(b.g.title, 'es'));
    for (const n of nodes) {
      n.branch = SPIN.test(n.g.title) ? 'Derivado' : [...n.plats].every((p) => PORTABLE.has(p)) ? 'Portátil' : '';
    }
    let main = nodes.filter((n) => !n.branch);
    if (!main.length) { main = nodes.slice(); main.forEach((n) => (n.branch = '')); }
    const cols = main.map((n) => ({ main: n, kids: [] }));
    for (const n of nodes) {
      if (!n.branch) continue;
      let c = cols[0];
      for (const col of cols) if ((col.main.year || 0) <= (n.year || 9999)) c = col;
      c.kids.push(n);
    }
    return { cols, total: nodes.length };
  }

  let saga = null, root = null, tree = null, focusGame = null;
  function open(s, g) { if (!s) return; saga = s; focusGame = g || null; B.openScreen('saga-arbol'); }

  function nodeHtml(n, cls, id) {
    return `<button type="button" class="sa-node ${cls}" data-nav data-id="${id}">
      <span class="sa-img">${n.g.cover ? `<img src="${esc(n.g.cover)}" alt="" loading="lazy">` : `<i>${esc(n.g.title)}</i>`}</span>
      <b>${esc(n.year || '¿?')}</b><small>${esc([...n.plats].map(platName).join(' · '))}</small></button>`;
  }
  function render(el) {
    root = el; el.classList.add('sa-screen');
    tree = build(saga);
    const all = tree.cols.flatMap((c) => [c.main, ...c.kids]);
    const years = all.map((n) => n.year).filter(Boolean);
    const plats = new Set(all.flatMap((n) => [...n.plats]));
    let id = 0; const byId = [];
    const cols = tree.cols.map((c, ci) => {
      const prev = tree.cols[ci - 1];
      const gap = prev && c.main.year && prev.main.year ? c.main.year - prev.main.year : 0;
      byId.push({ n: c.main, i: ci });
      const main = nodeHtml(c.main, 'sa-main', id++);
      const kids = c.kids.map((k) => { byId.push({ n: k, i: ci }); return `<div class="sa-kid"><span class="sa-tag">${esc(k.branch)}</span>${nodeHtml(k, 'sa-branch', id++)}</div>`; }).join('');
      return `<div class="sa-col${c.kids.length ? ' has-kids' : ''}">${gap >= 4 ? `<span class="sa-gap">${gap} años</span>` : ''}${main}${kids ? `<div class="sa-kids">${kids}</div>` : ''}</div>`;
    }).join('');
    el.innerHTML = `<div class="sa-page">
      <header class="sa-head"><div class="sa-kick">Árbol de la saga</div><h1 class="sa-name">${esc(saga.name)}</h1>
        <p class="sa-sub">${tree.total} ${tree.total === 1 ? 'juego' : 'juegos'} en el archivo${years.length ? ` · ${Math.min(...years)} – ${Math.max(...years)}` : ''} · ${plats.size} ${plats.size === 1 ? 'consola' : 'consolas'}</p>
        <div class="sa-legend"><span><i></i>Línea principal</span><span><i class="d"></i>Portátiles y derivados</span></div></header>
      <div class="sa-tree"><div class="sa-line"></div>${cols}</div>
      <footer class="sa-foot"><div class="sa-logo"></div><div><b class="sa-title"></b><p class="sa-info"></p></div></footer>
    </div>`;
    const mainCount = tree.cols.length;
    el.querySelectorAll('.sa-node').forEach((b) => {
      const { n, i } = byId[+b.dataset.id];
      b.onclick = () => { B.play('accept'); B.openGame(n.g); };
      b.addEventListener('bs-focus', () => {
        const lg = B.logoOf(n.g);
        el.querySelector('.sa-logo').innerHTML = lg ? `<img src="${esc(lg)}" alt="">` : '';
        el.querySelector('.sa-title').textContent = n.g.title;
        const where = n.branch ? `${n.branch} · sale de ${tree.cols[i].main.g.title}` : `Entrega ${i + 1} de ${mainCount} de la línea principal`;
        el.querySelector('.sa-info').textContent = [where, n.year, [...n.plats].map(platName).join(' · ')].filter(Boolean).join(' · ') + '. Pulsa A para ver la ficha.';
        const bd = B.backdropOf(n.g); if (bd && bd.src) B.setBackground('sa-' + n.g.id, bd.src);
        b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      });
    });
    // Empieza en el juego de la ficha (si venimos de ella) o en el primero.
    el.dataset.start = 0;
    if (focusGame) {
      const k = normT(focusGame.title);
      const at = byId.findIndex((x) => normT(x.n.g.title) === k);
      el.dataset.start = Math.max(0, at);
    }
  }
  B.registerScreen('saga-arbol', {
    render,
    onShow(el) {
      const at = +(el.dataset.start || 0);
      const t = el.querySelectorAll('.sa-node')[at];
      if (t) setTimeout(() => B.focus(t), 0);
    },
    hints: [['✥', 'Moverse'], ['A', 'Ver ficha'], ['B', 'Volver']],
    get crumb() { return ['Sagas', saga ? saga.name : '']; },
  });

  // X en Explorar → Sagas: el árbol de la saga elegida.
  B.on('action', (action, screen) => {
    if (screen !== 'sagas' || action !== 'mark') return false;
    const f = B.focused;
    if (!f || !f.classList.contains('saga')) return false;
    const s = B.sagas().list[+f.dataset.i];
    if (!s) return false;
    B.play('accept'); open(s);
    return true;
  });

  // Pestaña «Saga» en la ficha: un vistazo y el botón para abrir el árbol.
  B.registerTab({
    id: 'saga', label: 'Saga',
    show: (g) => !!B.sagaOf(g),
    render: (g) => {
      const s = B.sagaOf(g);
      const t = build(s);
      const strip = t.cols.slice(0, 12).map((c) => `<span class="sa-mini${normT(c.main.g.title) === normT(g.title) ? ' on' : ''}">${c.main.g.cover ? `<img src="${esc(c.main.g.cover)}" alt="" loading="lazy">` : ''}<small>${esc(c.main.year || '')}</small></span>`).join('');
      return `<div class="sa-tabbox"><p class="sa-tabtext"><b>${esc(s.name)}</b> · ${t.total} juegos en el archivo · ${esc(s.years || '')}</p>
        <div class="sa-strip">${strip}</div>
        <button type="button" class="btn sa-open" data-nav>Ver el árbol de la saga</button></div>`;
    },
    wire: (body, g) => { const b = body.querySelector('.sa-open'); if (b) b.onclick = () => { B.play('accept'); open(B.sagaOf(g), g); }; },
    hints: [['A', 'Ver el árbol'], ['LB RB', 'Pestaña'], ['B', 'Volver']],
  });

  window.SagaArbol = { open, build };
})();
