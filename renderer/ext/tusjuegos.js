// relicario 2.19.9 — «Tus juegos»: los juegos del archivo de los que tienes la ROM, todos juntos.
//  · Las ROMs se buscan como en «Jugar» (2.5, retro.js): carpeta de Ajustes → Jugar y RetroAchievements → Emuladores y ROMs.
//  · Se abren como una consola más: A–Z, LT/RT por letra, LB/RB cambia de consola (Todas → Super Nintendo → …).
//  · Dónde sale (Ajustes → Pantalla y tema → «Tus juegos», config.ui.tusJuegos):
//      'fila'      tarjeta en la fila, justo detrás de las consolas
//      'coleccion' panel dentro del apartado «Mi colección»
//      'no'        sin tarjeta
//    3.5.0: se abren en la estantería 3D (estanteria3d.js) o en la lista de siempre (config.ui.tusJuegosVista: '3d' | 'lista'),
//    y aparte «Marca en tus juegos» (config.ui.tusJuegosMarca): un ▶ sobre la carátula de los que tienes, en todas las listas.
//  · 5.13.0: con Y («Organizar») se elige cómo se reparten (config.ui.tusJuegosOrden) y se salta a cualquier grupo.
// No toca nada de lo que ya había: si no tienes carpeta de ROMs, la tarjeta te lleva a elegirla.
(() => {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.retro) return;
  const R = (m, ...a) => api.retro(m, ...a).catch(() => null);
  const ui = () => (B.config && B.config.ui) || {};
  const MODES = [['fila', 'Junto a las consolas'], ['coleccion', 'En Mi colección'], ['no', 'No']];
  const mode = () => (MODES.some(([id]) => id === ui().tusJuegos) ? ui().tusJuegos : 'fila');
  const marca = () => ui().tusJuegosMarca !== false;
  const en3d = () => ui().tusJuegosVista !== 'lista' && !!window.RelicarioEstanteria;
  const nf = (n) => Number(n || 0).toLocaleString('es');
  const plural = (n, a, b) => `${nf(n)} ${n === 1 ? a : b}`;
  const platOf = (id) => (B.library.platforms || []).find((p) => p.id === id) || { id, name: id };

  let mine = [], mineIds = new Set(), loaded = null, hasDir = false;
  const argOf = (g) => {
    const vs = g.versions || [];
    const pref = (B.elegida && B.elegida(g)) || vs.find((v) => v.preferred) || vs[0] || {};
    return { id: g.id, platform: g.platform, title: g.title, prefer: pref.name || '', versions: vs.map((v) => v.name).filter(Boolean) };
  };
  const abc = new Intl.Collator('es', { sensitivity: 'base' }); // con miles de juegos, mucho más rápido que localeCompare
  function load(force) {
    if (loaded && !force) return loaded;
    loaded = (async () => {
      const all = (B.library.games || []).filter((g) => g && g.platform && g.platform !== 'steam');
      const r = await R('owned', all.map(argOf));
      const ids = new Set((r && r.ids) || []);
      hasDir = !!(r && r.files && Object.values(r.files).some((n) => n > 0));
      mine = all.filter((g) => ids.has(g.id)).sort((a, b) => abc.compare(String(a.title), String(b.title)));
      mineIds = ids;
      return mine;
    })();
    return loaded;
  }

  // ---------- Organizaciones (5.13.0) ----------
  // config.ui.tusJuegosOrden dice cómo se reparten. Cada una devuelve baldas: [{ id, name, games, … }] y cada juego sale al menos en una.
  //    salto: { label, de(g) }  LB/RB salta de un tramo a otro dentro de la balda (consola, año); sin él, cambia de balda.
  //    porAno: los juegos van por año, así que LT/RT no salta por letra.
  const platPos = () => { const m = new Map((B.library.platforms || []).map((p, i) => [p.id, i])); return (g) => (m.has(g.platform) ? m.get(g.platform) : 999); };
  const porPlat = (l) => { const pos = platPos(); return [...l].sort((a, b) => pos(a) - pos(b)); }; // «mine» ya viene por título
  const porAno = (l) => [...l].sort((a, b) => (a.year || 9999) - (b.year || 9999));
  const CONSOLA = { label: 'Consola', de: (g) => g.platform }, ANO = { label: 'Año', de: (g) => g.year || 0 };
  const enDisco = (g) => window.Visor3D.isDisc(g.platform);
  // Agrupa por clave; «dame» devuelve [clave, nombre] o null (sin dato).
  function grupos(dame) {
    const m = new Map(), sin = [];
    for (const g of mine) { const r = dame(g); if (!r) { sin.push(g); continue; } const x = m.get(r[0]) || m.set(r[0], { k: r[0], name: r[1], games: [] }).get(r[0]); x.games.push(g); }
    return { l: [...m.values()], sin };
  }
  // Los que se quedan solos (una saga o un estudio con un único juego tuyo) van juntos en la última balda.
  function conSueltos({ l, sin }, resto) {
    const fuera = new Set([...sin, ...l.filter((x) => x.games.length < 2).flatMap((x) => x.games)]);
    return [...l.filter((x) => x.games.length > 1).sort((a, b) => abc.compare(a.name, b.name)).map((x) => ({ name: x.name, k: x.k, games: porAno(x.games), porAno: true })),
      { name: resto, k: '-', games: mine.filter((g) => fuera.has(g)) }];
  }
  // El género viene en inglés (catálogo) o en español (ScreenScraper, Skraper): se junta. Gana el primero que case.
  const GENEROS = [['Rol', /\brpg\b|role.?playing|\brol\b/i], ['Plataformas', /platform|plataforma/i], ["Beat 'em up", /beat.?.?em|yo contra el barrio/i], ['Lucha', /fight|lucha/i], ['Carreras', /racing|driving|carrera|conducci/i],
    ['Deportes', /sport|deporte|soccer|f[uú]tbol|basket|balonces|tennis|tenis|golf|baseball|b[eé]isbol|hockey|fishing|pesca/i], ['Puzle', /puzzle|puzle|rompecabezas/i], ['Disparos', /shoot|disparo|\btiro/i], ['Estrategia', /strateg|estrategia|tactic|t[aá]ctic/i],
    ['Aventura', /adventure|aventura/i], ['Acción', /\baction|acci[oó]n/i], ['Simulación', /simulat|simulaci/i], ['Música y baile', /music|danc|m[uú]sica|baile|ritmo/i], ['Mesa y cartas', /board|card|tablero|cartas|gambling|casino|quiz|preguntas|pinball/i]];
  const generoDe = (g) => { const t = String(g.genre || '').trim(); if (!t) return null; const G = GENEROS.find(([, re]) => re.test(t)); return G ? [G[0], G[0]] : ['otros', 'Otros géneros']; };
  // «Capcom Co., Ltd.» y «CAPCOM» son el mismo estudio, y «Nintendo EAD» o «Nintendo R&D1» van con Nintendo.
  const estudioDe = (g) => { const t = String(g.developer || g.publisher || '').split(/\s*[,/;|]\s*/)[0].replace(/\s+(ead|spd|ird|r&d.*|computer entertainment.*)$/i, '').replace(/\s+(co|inc|ltd|llc|corp|corporation|gmbh|s\.?a)\.?$/i, '').trim(); const k = B.norm(t).replace(/[^a-z0-9ñ]+/g, ''); return k ? [k, t] : null; };
  const entrada = (g) => (window.Diary && Diary.data && Diary.data.games[g.id]) || {};
  const ORDEN = [
    ['soporte', 'Discos y cartuchos', 'apartados', () => {
      // Apartados (5.3.4): discos, cartuchos (con las tarjetas de DS, 3DS y Switch) y todos. Si solo tienes de una clase, no se reparten.
      const todos = porPlat(mine);
      return [['Discos', todos.filter(enDisco)], ['Cartuchos', todos.filter((g) => !enDisco(g))], ['Todos', todos]].filter(([, games]) => games.length)
        .filter(([, games], i, l) => l.length > 2 || i === 0) // solo hay discos o solo cartuchos: «Todos» sería lo mismo
        .map(([name, games]) => ({ id: 'tj-' + name, name, games, salto: CONSOLA }));
    }],
    ['consola', 'Por consola', 'consolas', () => { const pos = platPos(); return grupos((g) => [g.platform, platOf(g.platform).name]).l.sort((a, b) => pos(a.games[0]) - pos(b.games[0])); }],
    ['saga', 'Por saga', 'sagas', () => conSueltos(grupos((g) => { const s = B.sagaOf(g); return s ? [s.key, s.name] : null; }), 'Sin saga')],
    ['genero', 'Por género', 'géneros', () => { const { l, sin } = grupos(generoDe), fin = (x) => x.k === 'otros'; return [...l.sort((a, b) => fin(a) - fin(b) || b.games.length - a.games.length), { name: 'Sin género', k: '-', games: sin }].map((x) => ({ ...x, games: porPlat(x.games), salto: CONSOLA })); }],
    ['epoca', 'Por época', 'décadas', () => { const { l, sin } = grupos((g) => { const d = Math.floor((+g.year || 0) / 10) * 10; return d ? [d, d < 2000 ? `Años ${d % 100}` : `Años ${d}`] : null; }); return [...l.sort((a, b) => a.k - b.k).map((x) => ({ ...x, games: porAno(x.games), porAno: true, salto: ANO })), { name: 'Sin fecha', k: '-', games: sin }]; }],
    ['estudio', 'Por estudio', 'estudios', () => conSueltos(grupos(estudioDe), 'Otros estudios')],
    ['diario', 'Cómo los llevas', 'apartados', () => [['Jugando', (e) => e.status === 'jugando'], ['Pendientes', (e) => e.status === 'pendiente'], ['Sin empezar', (e) => !e.status], ['Jugados', (e) => e.status === 'jugado'], ['Abandonados', (e) => e.status === 'abandonado'], ['Favoritos', (e) => !!e.favorite]]
      .map(([name, vale]) => ({ name, games: porPlat(mine.filter((g) => vale(entrada(g)))), salto: CONSOLA }))],
    ['todos', 'De la A a la Z', 'letras', () => [{ name: 'Todos', games: mine }]],
  ];
  const orden = () => (ORDEN.find(([id]) => id === ui().tusJuegosOrden) || ORDEN[0])[0];
  function baldas(modo = orden()) {
    const [id, , , haz] = ORDEN.find(([x]) => x === modo) || ORDEN[0];
    return haz().filter((b) => b.games.length).map((b) => ({ id: b.id || `tj-${id}-${b.k || b.name}`, name: b.name, games: b.games, salto: b.salto, porAno: b.porAno }));
  }
  const guarda = (id) => { B.config.ui.tusJuegosOrden = id; if (api.saveConfig) api.saveConfig(B.config); };

  // Todas juntas y una por grupo; LB/RB pasa de una a otra. Con «Discos y cartuchos», la lista va por consola, como siempre.
  // «soporte»: se ha elegido Discos o Cartuchos en el panel, y entonces sí se pasa de uno a otro.
  function collections(soporte) {
    const modo = orden() === 'soporte' && !soporte ? 'consola' : orden(), label = modo === 'consola' ? 'Consola' : 'Grupo';
    const sib = [{ id: 'tus-juegos', name: 'Tus juegos', kicker: 'Tus juegos', games: mine, siblingsLabel: label },
      ...(modo === 'todos' ? [] : baldas(modo).filter((b) => b.id !== 'tj-Todos')).map((b) => ({ id: 'tus-juegos-' + b.id, balda: b.id, name: b.name, kicker: 'Tus juegos', color: modo === 'consola' ? platOf(b.games[0].platform).color : undefined, siblingsLabel: label,
        games: [...b.games].sort((p, q) => abc.compare(String(p.title), String(q.title))) }))]; // por título, que aquí LT/RT va por letra
    if (sib.length > 2) sib.forEach((c) => { c.siblings = sib; });
    // Arriba: «relicario › Tus juegos (› consola)» si la tarjeta va con las consolas; si no, desde Mi colección.
    const head = () => (mode() === 'coleccion' ? ['Mi colección', 'Tus juegos'] : ['relicario', 'Tus juegos']);
    sib.forEach((c, i) => {
      c.crumb = () => (i ? [...head(), c.name] : head());
      c.ayudas = () => (panel ? pistas() : [['A', 'Ver ficha'], ['B', 'Volver'], ...(c.siblings ? [['LB RB', label]] : []), ['LT RT', 'Letra'], ['X', 'Jugado'], ['Y', 'Organizar'], ['R3', 'Otra canción']]);
    });
    return sib;
  }

  // ---------- Panel «Organizar» (Y) ----------
  // A la izquierda, las organizaciones; a la derecha, sus grupos con sus portadas. Elegir un grupo lleva a él.
  let panel = null;
  const organiza = { abre: (host, balda, elige) => abrePanel(host, balda, elige), get abierto() { return !!panel; }, pistas: () => pistas() };
  const pistas = () => (panel.dentro ? [['✥', 'Elegir'], ['A', 'Ir a este grupo'], ['B', 'Organizaciones'], ['Y', 'Cerrar']] : [['▲ ▼', 'Organizar'], ['▶', 'Ver sus grupos'], ['A', 'Dejarlo así'], ['Y B', 'Cerrar']]);
  const esc = (t) => B.esc(t);
  function cierraPanel() { if (!panel) return; panel.host.classList.remove('tj-org'); panel.el.remove(); panel = null; }
  function abrePanel(host, balda, elige) {
    cierraPanel(); if (!host || !mine.length) return;
    const el = document.createElement('div'); el.className = 'tj-panel';
    el.innerHTML = `<div class="tj-izq"><h2>Organizar</h2><div class="tj-modos">${ORDEN.map(([id, name]) => `<button type="button" tabindex="-1" data-m="${id}"><b>${esc(name)}</b><small></small></button>`).join('')}</div></div><div class="tj-der"></div>`;
    panel = { host, el, elige, balda, m: Math.max(0, ORDEN.findIndex(([id]) => id === orden())), g: 0, dentro: false, de: new Map() };
    el.onclick = (e) => { const a = e.target.closest('[data-m]'), b = e.target.closest('[data-g]'); if (b) { panel.g = +b.dataset.g; confirma(true); } else if (a) { panel.dentro = false; panel.m = ORDEN.findIndex(([id]) => id === a.dataset.m); B.play('move'); pintaGrupos(); B.hints(); } };
    host.appendChild(el); host.classList.add('tj-org'); pintaGrupos(); B.hints();
    cuentaModos();
  }
  // Lo que hay en cada una se cuenta después de pintar: la de sagas mira el archivo entero la primera vez.
  function cuentaModos() {
    const p = panel, { el, de } = p; let i = 0; const cuenta = () => {
      if (panel !== p || p.de !== de || i >= ORDEN.length) return; const [id, , cosa] = ORDEN[i], l = deModo(i++), s = el.querySelector(`[data-m="${id}"] small`);
      const reales = ['saga', 'genero', 'epoca', 'estudio'].includes(id) ? l.filter((b) => !/-$/.test(b.id)).length : l.length;
      s.textContent = id === 'todos' ? plural(mine.length, 'juego', 'juegos') : id === 'soporte' || id === 'diario' ? l.map((b) => b.name).slice(0, 3).join(', ') : `${nf(reales)} ${reales === 1 ? cosa.replace(/s$/, '') : cosa}`;
      setTimeout(cuenta, 0);
    }; setTimeout(cuenta, 60);
  }
  const deModo = (i) => { const id = ORDEN[i][0]; if (!panel.de.has(id)) panel.de.set(id, baldas(id)); return panel.de.get(id); };
  function pintaGrupos() {
    const d = panel.el.querySelector('.tj-der'), l = deModo(panel.m), i = l.findIndex((b) => b.id === panel.balda);
    panel.g = Math.max(0, i); d.scrollTop = 0;
    d.innerHTML = l.map((b, k) => {
      const hay = b.games.filter((g) => B.portada(g)), con = hay.length > 3 ? [0, 1, 2].map((q) => hay[Math.floor((q * hay.length) / 3)]) : hay; // repartidas, para que se vea la variedad
      return `<button type="button" tabindex="-1" class="tj-grupo" data-g="${k}"><span class="tj-pila">${con.map((g) => `<img src="${esc(B.portada(g))}" alt="" loading="lazy" decoding="async">`).reverse().join('')}</span><span class="tj-nom"><b>${esc(b.name)}</b><small>${plural(b.games.length, 'juego', 'juegos')}</small></span></button>`;
    }).join('');
    marcaFoco();
  }
  function marcaFoco() {
    const { el, m, g, dentro } = panel; el.classList.toggle('dentro', dentro);
    el.querySelectorAll('[data-m]').forEach((x, i) => x.classList.toggle('on', i === m)); el.querySelectorAll('[data-g]').forEach((x, i) => x.classList.toggle('on', dentro && i === g));
    const x = dentro ? el.querySelectorAll('[data-g]')[g] : el.querySelectorAll('[data-m]')[m]; if (x) x.scrollIntoView({ block: 'nearest' });
  }
  function confirma(grupo) {
    const id = ORDEN[panel.m][0], l = deModo(panel.m), b = grupo ? l[panel.g] : l.find((x) => x.id === panel.balda) || l[0], { elige } = panel;
    if (id !== orden()) guarda(id);
    B.play('accept'); cierraPanel(); elige(l, b.id, grupo); B.hints();
  }
  function accionPanel(a) {
    const n = deModo(panel.m).length, cols = Math.max(1, getComputedStyle(panel.el.querySelector('.tj-der')).gridTemplateColumns.split(' ').length);
    const d = { left: -1, right: 1, up: -cols, down: cols }[a];
    if (a === 'music' || (a === 'back' && !panel.dentro)) { B.play('back'); cierraPanel(); }
    else if (a === 'back') { panel.dentro = false; B.play('back'); marcaFoco(); }
    else if (a === 'accept') confirma(panel.dentro);
    else if (!panel.dentro && (a === 'up' || a === 'down')) { panel.m = (panel.m + (a === 'up' ? -1 : 1) + ORDEN.length) % ORDEN.length; B.play('move'); pintaGrupos(); }
    else if (!panel.dentro && a === 'right') { panel.dentro = true; B.play('move'); marcaFoco(); }
    else if (panel.dentro && d) {
      let g = panel.g + d; if (a === 'left' && panel.g % cols === 0) { panel.dentro = false; g = panel.g; } else if (a === 'right' && g % cols === 0) g = panel.g;
      if (a === 'down' && g >= n && Math.floor(panel.g / cols) < Math.floor((n - 1) / cols)) g = n - 1; // la última fila puede estar a medias
      if (g < 0 || g >= n) return; if (g !== panel.g || !panel.dentro) B.play('move'); panel.g = g; marcaFoco();
    }
  }
  const PROPIAS = new Set(['menu', 'profile', 'musicHold']); // llevan a otra pantalla (R3 y L3 no llegan aquí: app.js las atiende antes y el panel sigue abierto)
  B.on('action', (a, scr) => {
    if (panel && !panel.el.isConnected) panel = null;
    if (panel) { if (PROPIAS.has(a)) { cierraPanel(); return false; } accionPanel(a); return true; }
    if (scr === 'games' && a === 'music' && inMine()) { abrePanel(document.querySelector('.screen.active'), B.platform.balda, (l, id, grupo) => { const cs = collections(grupo), ve = grupo ? id : B.platform.balda; B.openCollection(cs.find((c) => ve && c.balda === ve) || cs[0], true); }); return true; }
    return false;
  });
  B.on('screen-change', cierraPanel);

  async function open() {
    // Se abre al momento con lo que ya se sabe; por si has cambiado la carpeta de ROMs, se vuelve a mirar por detrás.
    if (loaded && mine.length && en3d()) {
      const antes = mineIds; muestra();
      return load(true).then(() => { if (B.screen === 'estanteria3d' && window.RelicarioEstanteria.deTusJuegos && (antes.size !== mineIds.size || [...antes].some((id) => !mineIds.has(id)))) muestra(true); });
    }
    await load(true);
    return muestra();
  }
  function muestra(otraVez) {
    const E3 = window.RelicarioEstanteria;
    if (otraVez && !mine.length) return;
    const org = panel; // «Organizar» abierto mientras cambian tus ROMs: refrescar repinta la pantalla y se lo lleva, así que se vuelve a poner con los grupos de ahora
    try { B.refresh(); } catch (e) { /* nada */ }
    if (!mine.length) { B.toast(hasDir ? 'Ningún juego del archivo casa con tus ROMs todavía' : 'Elige la carpeta de tus ROMs'); return B.openScreen('jugar'); }
    const cs = collections(), lista = () => B.openCollection(cs[0]);
    // 3.5.0: de serie, en la estantería 3D, con una balda por apartado; con Y se cambia cómo se reparten (Ajustes → «Tus juegos se ven en»).
    if (en3d()) {
      const ok = E3.open(baldas(), { miga: cs[0].crumb(), lista, tusJuegos: true, organiza });
      if (org && org === panel) { org.de = new Map(); org.host.appendChild(org.el); org.host.classList.add('tj-org'); pintaGrupos(); cuentaModos(); B.hints(); }
      return ok;
    }
    lista();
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
    text: () => (mine.length ? 'Los juegos del archivo de los que tienes la ROM, listos para jugar. Con Y los organizas por consola, saga, género, época…'
      : 'Los juegos del archivo de los que tienes la ROM. Elige tu carpeta de ROMs en Ajustes → Jugar y RetroAchievements.'),
    coverGames: () => mine,
  });

  // En la propia lista de Tus juegos no hace falta (los tienes todos).
  const inMine = () => { const p = B.platform; return !!(p && String(p.id || '').startsWith('tus-juegos')); };
  B.registerBadge((g) => (marca() && mineIds.has(g.id) && !inMine() ? '<span class="badge-rom" hidden></span>' : ''));

  B.registerSetting({ label: 'Tus juegos', section: 'pantalla',
    value: () => MODES.find(([id]) => id === mode())[1],
    change: (d) => { const i = MODES.findIndex(([id]) => id === mode()); B.config.ui.tusJuegos = MODES[(i + d + MODES.length) % MODES.length][0]; B.refresh(); } });
  B.registerSetting({ label: 'Tus juegos se ven en', section: 'pantalla',
    value: () => (en3d() ? 'Estantería 3D' : 'Lista'), change: () => { B.config.ui.tusJuegosVista = en3d() ? 'lista' : '3d'; } });
  B.registerSetting({ label: 'Organizar Tus juegos', section: 'pantalla',
    value: () => ORDEN.find(([id]) => id === orden())[1],
    change: (d) => { const i = ORDEN.findIndex(([id]) => id === orden()); B.config.ui.tusJuegosOrden = ORDEN[(i + d + ORDEN.length) % ORDEN.length][0]; } });
  B.registerSetting({ label: 'Marca ▶ en los juegos que tienes', section: 'pantalla',
    value: () => (marca() ? 'Sí' : 'No'), change: () => { B.config.ui.tusJuegosMarca = !marca(); B.refresh(); } });

  // Al arrancar (sin prisa) y cuando cambias la carpeta de ROMs.
  setTimeout(() => { load(true).then(() => { try { if (B.screen === 'platforms') B.refresh(); } catch (e) { /* nada */ } }); }, 1200);
  window.RelicarioTusJuegos = { load, abre: open, baldas, organiza, get games() { return mine; }, has: (g) => !!g && mineIds.has(g.id) };
})();
