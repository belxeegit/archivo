// relicario 2.19.9 — «Tus juegos»: los juegos del archivo de los que tienes la ROM, todos juntos.
//  · Las ROMs se buscan como en «Jugar» (2.5, retro.js): carpeta de Ajustes → Jugar y RetroAchievements → Emuladores y ROMs.
//  · Se abren como una consola más: A–Z, LT/RT por letra, LB/RB cambia de consola (Todas → Super Nintendo → …).
//  · Dónde sale (Ajustes → Pantalla y tema → «Tus juegos», config.ui.tusJuegos):
//      'fila'      tarjeta en la fila, justo detrás de las consolas
//      'coleccion' panel dentro del apartado «Mi colección»
//      'no'        sin tarjeta
//    y aparte «Marca en tus juegos» (config.ui.tusJuegosMarca): un ▶ sobre la carátula de los que tienes, en todas las listas.
// No toca nada de lo que ya había: si no tienes carpeta de ROMs, la tarjeta te lleva a elegirla.
(() => {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.retro) return;
  const R = (m, ...a) => api.retro(m, ...a).catch(() => null);
  const ui = () => (B.config && B.config.ui) || {};
  const MODES = [['fila', 'Junto a las consolas'], ['coleccion', 'En Mi colección'], ['no', 'No']];
  const mode = () => (MODES.some(([id]) => id === ui().tusJuegos) ? ui().tusJuegos : 'fila');
  const marca = () => ui().tusJuegosMarca !== false;
  const nf = (n) => Number(n || 0).toLocaleString('es');
  const plural = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`;
  const platOf = (id) => (B.library.platforms || []).find((p) => p.id === id) || { id, name: id };

  let mine = [], mineIds = new Set(), loaded = null, hasDir = false;
  const argOf = (g) => {
    const vs = g.versions || [];
    const pref = vs.find((v) => v.preferred) || vs[0] || {};
    return { id: g.id, platform: g.platform, title: g.title, prefer: pref.name || '', versions: vs.map((v) => v.name).filter(Boolean) };
  };
  function load(force) {
    if (loaded && !force) return loaded;
    loaded = (async () => {
      const all = (B.library.games || []).filter((g) => g && g.platform && g.platform !== 'steam');
      const r = await R('owned', all.map(argOf));
      const ids = new Set((r && r.ids) || []);
      hasDir = !!(r && r.files && Object.values(r.files).some((n) => n > 0));
      mine = all.filter((g) => ids.has(g.id)).sort((a, b) => String(a.title).localeCompare(String(b.title), 'es', { sensitivity: 'base' }));
      mineIds = ids;
      return mine;
    })();
    return loaded;
  }

  // Todas juntas y una por consola; LB/RB pasa de una a otra.
  function collections() {
    const plats = [...new Set(mine.map((g) => g.platform))];
    const order = (B.library.platforms || []).map((p) => p.id);
    plats.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const sib = [{ id: 'tus-juegos', name: 'Tus juegos', kicker: 'Tus juegos', games: mine, siblingsLabel: 'Consola' },
      ...plats.map((p) => ({ id: 'tus-juegos-' + p, name: platOf(p).name, kicker: 'Tus juegos', games: mine.filter((g) => g.platform === p), color: platOf(p).color, siblingsLabel: 'Consola' }))];
    if (sib.length > 2) sib.forEach((c) => { c.siblings = sib; });
    // Arriba: «relicario › Tus juegos (› consola)» si la tarjeta va con las consolas; si no, desde Mi colección.
    const head = () => (mode() === 'coleccion' ? ['Mi colección', 'Tus juegos'] : ['relicario', 'Tus juegos']);
    sib.forEach((c, i) => { c.crumb = () => (i ? [...head(), c.name] : head()); });
    return sib;
  }
  async function open() {
    await load(true); // por si has cambiado la carpeta de ROMs
    try { B.refresh(); } catch (e) { /* nada */ }
    if (!mine.length) { B.toast(hasDir ? 'Ningún juego del archivo casa con tus ROMs todavía' : 'Elige la carpeta de tus ROMs'); return B.openScreen('jugar'); }
    B.openCollection(collections()[0]);
  }
  const meta = () => {
    if (!loaded) return 'Los juegos de los que tienes la ROM';
    if (!mine.length) return hasDir ? 'Ningún juego casa con tus ROMs todavía' : 'Elige la carpeta de tus ROMs';
    const k = new Set(mine.map((g) => g.platform)).size;
    return `${plural(mine.length, 'juego', 'juegos')} · ${plural(k, 'consola', 'consolas')}`;
  };

  B.registerExplore({
    id: 'tusjuegos', icon: '▶', name: 'Tus juegos', color: '#2a3340', kicker: 'Tus juegos',
    get place() { return mode() === 'fila' ? 'consolas' : undefined; },
    hide: () => mode() === 'no',
    open, meta,
    text: () => (mine.length ? 'Los juegos del archivo de los que tienes la ROM, listos para jugar. LB y RB cambian de consola.'
      : 'Los juegos del archivo de los que tienes la ROM. Elige tu carpeta de ROMs en Ajustes → Jugar y RetroAchievements.'),
    coverGames: () => mine,
  });

  // En la propia lista de Tus juegos no hace falta (los tienes todos).
  const inMine = () => { const p = B.platform; return !!(p && String(p.id || '').startsWith('tus-juegos')); };
  B.registerBadge((g) => (marca() && mineIds.has(g.id) && !inMine() ? '<span class="badge-rom" hidden></span>' : ''));

  B.registerSetting({ label: 'Tus juegos', section: 'pantalla',
    value: () => MODES.find(([id]) => id === mode())[1],
    change: (d) => { const i = MODES.findIndex(([id]) => id === mode()); B.config.ui.tusJuegos = MODES[(i + d + MODES.length) % MODES.length][0]; B.refresh(); } });
  B.registerSetting({ label: 'Marca ▶ en los juegos que tienes', section: 'pantalla',
    value: () => (marca() ? 'Sí' : 'No'), change: () => { B.config.ui.tusJuegosMarca = !marca(); B.refresh(); } });

  // Al arrancar (sin prisa) y cuando cambias la carpeta de ROMs.
  setTimeout(() => { load(true).then(() => { try { if (B.screen === 'platforms') B.refresh(); } catch (e) { /* nada */ } }); }, 1200);
  window.RelicarioTusJuegos = { load, get games() { return mine; }, has: (g) => !!g && mineIds.has(g.id) };
})();
