// Archivo — pantallas, navegación y ficha.
//
// Consolas y juegos se muestran en una "fila" (rail) que solo pinta los elementos cercanos al
// seleccionado, así aguanta miles de juegos por consola. Cada elemento lleva variables CSS:
//   --d   distancia al seleccionado (…, -2, -1, 0, 1, 2, …)
//   --ad  esa distancia sin signo, --dir  -1 / 0 / 1, --off 0 si es el seleccionado y 1 si no
// con ellas cada tema coloca las portadas como quiera (fila, coverflow 3D, lista vertical…).
// El resto de pantallas usan navegación "espacial": el mando va al [data-nav] más cercano.
(async function () {
  const api = window.boxshelf;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Extensiones ----------
  // Otros módulos (renderer/ext/*.js) añaden pestañas, ajustes, pantallas y marcas sin tocar este archivo.
  const ext = { tabs: [], settings: [], screens: {}, badges: [], events: {}, explore: [] };
  // Devuelve true si algún oyente dice que ha usado el evento.
  // 4.10.2: listas que salen de mirar el archivo entero (sagas, búsqueda, los juegos de preguntas, el bingo…). Con decenas
  // de miles de juegos, hacerlas al entrar en su pantalla la dejaba colgada. `hacer` es una función con yield: se va
  // haciendo a ratos libres tras arrancar y, si se entra antes de que esté, se termina sin parar la pantalla.
  //   ya(): el resultado, terminándolo de un tirón si falta · pronto(): promesa, a trozos · hecho(): si ya está.
  // `sig` dice de qué depende (el nº de juegos, por ejemplo): si cambia, se rehace.
  const porPreparar = []; let preparando = null; // null: aún arrancando
  function preparado(sig, hacer, { prisa = false } = {}) {
    let val, de, hay = false, pasos = null, pasosDe;
    const hecho = () => hay && de === sig();
    function paso() { // un trozo; true cuando está
      if (hecho()) return true;
      const s = sig();
      if (!pasos || pasosDe !== s) { pasos = hacer(); pasosDe = s; }
      let x; try { x = pasos.next(); } catch (e) { pasos = null; throw e; }
      if (!x.done) return false;
      val = x.value; de = pasosDe; hay = true; pasos = null;
      return hecho();
    }
    const p = {
      paso, hecho,
      ya() { while (!paso()) { /* hace falta ahora */ } return val; },
      async pronto() {
        for (let fin = performance.now() + 10; !paso();) if (performance.now() > fin) { await new Promise((ok) => setTimeout(ok)); fin = performance.now() + 10; }
        return val;
      },
    };
    if (prisa) porPreparar.unshift(p); else porPreparar.push(p);
    if (preparando === false) preparaTodo();
    return p;
  }
  // 4.11.1: solo con la app quieta. Mientras te mueves (y un poco después) no se prepara nada, para no quitarle cuadros a la pantalla.
  const QUIETA = 1200; let ultimoGesto = -1e9;
  const gesto = () => { ultimoGesto = performance.now(); };
  for (const e of ['keydown', 'pointermove', 'pointerdown', 'wheel']) addEventListener(e, gesto, { capture: true, passive: true });
  Input.on(gesto); // el mando
  // Un hueco libre con la app quieta.
  function enCalma(fn) {
    const falta = ultimoGesto + QUIETA - performance.now();
    if (falta > 0 && !document.hidden) setTimeout(() => enCalma(fn), falta + 20);
    else requestIdleCallback((d) => { if (performance.now() - ultimoGesto > QUIETA || document.hidden) fn(d); else enCalma(fn); }, { timeout: 250 });
  }
  function preparaTodo() {
    preparando = true;
    enCalma((d) => {
      const fin = performance.now() + (d.didTimeout ? 5 : Math.min(12, d.timeRemaining() - 2));
      while (porPreparar.length && performance.now() < fin) {
        try { if (porPreparar[0].paso()) porPreparar.shift(); } catch (e) { console.error(e); porPreparar.shift(); }
      }
      if (porPreparar.length) preparaTodo(); else preparando = false;
    });
  }
  // Ordena a trozos (mezcla, estable: sale lo mismo que con sort).
  function* ordena(lista, cmp) {
    let a = [];
    for (let i = 0; i < lista.length; i += 256) { a.push(lista.slice(i, i + 256).sort(cmp)); yield; }
    while (a.length > 1) {
      const b = [];
      for (let i = 0; i < a.length; i += 2) {
        const x = a[i], y = a[i + 1]; if (!y) { b.push(x); continue; }
        const z = []; let m = 0, n = 0;
        while (m < x.length && n < y.length) { z.push(cmp(x[m], y[n]) <= 0 ? x[m++] : y[n++]); if (z.length % 512 === 0) yield; }
        while (m < x.length) z.push(x[m++]);
        while (n < y.length) z.push(y[n++]);
        b.push(z);
      }
      a = b;
    }
    return a[0] || [];
  }
  const emitAny = (ev, ...a) => (ext.events[ev] || []).some((fn) => { try { return fn(...a) === true; } catch (e) { console.error(e); return false; } });
  const emit = (ev, ...a) => (ext.events[ev] || []).forEach((fn) => { try { fn(...a); } catch (e) { console.error(e); } });
  window.Boxshelf = {
    registerTab: (t) => ext.tabs.push(t),            // {id, label, show(g)?, render(g) -> html, wire(body, g)?, onAction(a, g)? -> true si la usa}
    registerSetting: (s) => ext.settings.push(s),    // {label, value(), change(d)?, accept()?}
    registerBadge: (fn) => ext.badges.push(fn),      // fn(g) -> html que se pinta sobre la carátula
    registerScreen: (name, def) => { ext.screens[name] = def; }, // {render(el), onAction(a)?, hints?, crumb?}
    registerExplore: (x) => ext.explore.push(x),     // 1.1: tarjeta de Explorar {id, icon, name, color, open(), meta(), text(), show()?}
    openScreen: (name) => openExtScreen(name),
    // 1.5.3: teclado en pantalla para escribir (el de las estanterías). nameEditorAction(a) devuelve true si se lo queda.
    nameEditor: (host, opts, done) => nameEditor(host, opts, done), nameEditorAction: (a) => nameEditorAction(a), nameEditorOpen: () => !!nameEd,
    back: () => pop(),
    on: (ev, fn) => (ext.events[ev] = ext.events[ev] || []).push(fn), // 'action' (devuelve true para quedársela), 'platform-select', 'game-select', 'game-open', 'tab', 'screen-change' (antes de cambiar de pantalla)
    refresh: () => refreshAll(),
    store: { get: (name) => api.storeGet(name), set: (name, data) => api.storeSet(name, data) },
    // Archivos de Relicario-datos/usuario/ (avatares, etc.). En la web no hay: '' y [].
    userFileUrl: (rel) => {
      const dd = state.dataDir, r = String(rel || '');
      if (!dd || !r || r.split(/[\\/]/).includes('..')) return '';
      const sep = dd.includes('\\') ? '\\' : '/';
      return 'boxshelf://local/' + encodeURIComponent([dd, 'usuario', ...r.split(/[\\/]/)].join(sep));
    },
    listUserFiles: (dir) => (api.listUserFiles ? api.listUserFiles(dir) : Promise.resolve([])),
    // Detector de juegos (detector.js en el proceso principal). En la web devuelve null.
    detector: (m, ...a) => (api.detector ? api.detector(m, ...a) : Promise.resolve(null)),
    esc: (s) => esc(s),
    focus: (el) => focus(el, true),
    get focused() { return focused; },
    get screen() { return current(); },
    toast: (text) => toast(text),
    hints: () => renderHints(), // repinta las ayudas de abajo (cuando una pantalla cambia sola, p. ej. al llegar una respuesta)
    saveScreenshot: (name) => api.saveScreenshot(name),
    openGame: (g, versionId) => openGame(g, versionId), // 1.1: con versionId abre esa versión (escáner del móvil)
    get library() { return lib; }, get game() { return game; }, get platform() { return currentPlatform; },
    get config() { try { return config; } catch (e) { return {}; } }, // 1.3: config, para la pantalla Música
    // 1.0.3: para Creadores, Árbol de la saga y Curiosidades (renderer/ext/).
    sagas: () => sagas(), sagaOf: (g) => sagas().ofGame.get(g) || null,
    openCollection: (col, replace) => openCollection(col, replace), // replace (5.13.0): en lugar de la lista que hay, sin sumar otra a «Volver»
    studios: () => entityList('company'), studioOf: (name) => entByName.get(entKey(name)) || null, openEntity: (e) => openEntity(e),
    wiki: { game: (g) => (api.wikiGame ? api.wikiGame({ title: g.title, year: g.year, platform: g.platform, developer: g.developer, publisher: g.publisher }) : Promise.resolve({ ok: false })),
      person: (q) => (api.wikiPerson ? api.wikiPerson(q) : Promise.resolve({ ok: false })),
      studio: (n) => (api.wikiStudio ? api.wikiStudio(n) : Promise.resolve({ ok: false })),
      photo: (q, f, n) => (api.wikiPhoto ? api.wikiPhoto(q, f, n) : Promise.resolve({ ok: false })) },
    setBackground: (key, src, color) => setBackground(key, src, color), fondoConVideo: (on, ya) => fondoConVideo(on, ya), backdropOf: (g) => backdropOf(g), logoOf: (g) => logoOf(g),
    yoItems: () => yoItems(), // 5.9.0: lo que sale en el menú «Mi perfil» (ext/yo.js)
    enCalma, // 4.11.1: un hueco libre cuando no se está tocando nada
    preparado, // 4.10.2: listas grandes hechas a ratos, para no parar la pantalla
    norm: (t) => norm(t), play: (n) => Theme.play(n), openExternal: (u) => api.openExternal && api.openExternal(u),
    // 1.1.3: para Relic. Abre una pestaña de la ficha abierta (si la tiene) y pone la banda sonora de un juego.
    tabsOf: (g) => tabsFor(g).map(([id]) => id),
    // 1.8.0: estilos de la ficha (renderer/ext/ficha-estilos.js)
    tabsWithLabels: () => (game ? TABS.map(([id, label]) => ({ id, label })) : []),
    get tab() { return tab; },
    boxArt: (g, cover) => { const v = g === game ? version() : elegida(g), av = v ? artVersion(g, v) : null; return boxArt(g, v, av, cover || (av && av.cover) || g.cover); }, // 3.11.1
    elegida: (g) => elegida(g), portada: (g) => portada(g), traeCaras: (g, bx) => traeCaras(g, bx), // 3.12.1
    artOf: (g) => artOf(g), artLabel: (t) => ART_LABELS[t] || t,
    pdf: (url) => pdfDoc(url), // 3.14.0: para el manual en 3D (manual3d.js)
    openArt: (src) => { if (game) openArtViewer(src); },
    boxPose: (p) => { boxHold = p ? { x: +p.x || 0, y: +p.y || 0 } : null; boxIdle = 0; },
    get boxRot() { return { ...boxRot }; },
    setTab: (id) => { if (current() !== 'detail' || !TABS.some(([t]) => t === id)) return false; setTab(id); return true; },
    playSoundtrack: (g) => {
      const playable = albumsOf(g).flatMap((al) => al.tracks).filter((t) => t.url && PLAYABLE.test(t.src || t.url)).map((t) => ({ title: t.title, url: t.url, sub: t.sub || 0 }));
      if (!playable.length) return false;
      Music.playSoundtrack(playable, 0, g.id); return true;
    },
  };

  setTimeout(() => { const b = document.getElementById('boot'); if (b) b.remove(); }, 30000); // por si algo falla al arrancar
  // 1.1.2: el angelito de la pantalla de carga se rellena según avanza el arranque. Cada paso marca un mínimo y, mientras
  // se espera, sube despacito solo para que no parezca parado. Si en el tema está apagado (bootFill: false), sale quieto y relleno.
  const bootFill = (() => {
    const el = document.getElementById('boot');
    let still = false; try { still = localStorage.getItem('rel-boot-fill') === '0'; } catch (e) { /* nada */ }
    if (!el) return { to() {}, done: () => Promise.resolve() };
    if (still) el.classList.add('still');
    try { if (localStorage.getItem('rel-reduce-motion') === '1') document.documentElement.classList.add('reduce-motion'); } catch (e) { /* nada */ }
    let p = 0, floor = 0;
    const set = (v) => { p = Math.min(1, v); el.style.setProperty('--boot-p', p.toFixed(3)); };
    const tick = setInterval(() => { if (p < Math.min(floor + 0.14, 0.94)) set(p + 0.012); }, 220);
    return {
      to(v) { floor = Math.max(floor, v); if (p < floor) set(floor); },
      done() { clearInterval(tick); set(1); return still || document.documentElement.classList.contains('reduce-motion') ? Promise.resolve() : new Promise((r) => setTimeout(r, 350)); }, // 2.19.3: 650 → 350 ms
    };
  })();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // que se pinte la pantalla de carga antes de recibir el archivo
  bootFill.to(0.06);
  // 2.19.3 (Juanjo: tardaba en salir el GIF del inicio): el GIF se elige y empieza a cargar ya, mientras se lee el
  // archivo, y no al final. Lo carga Chromium directamente del disco (file://), sin esperar al proceso principal.
  const splashGif = () => api.splashGifs().then((list) => {
    if (!list || !list.length) return null;
    const im = document.createElement('img'); im.className = 'splash-gif'; im.alt = ''; im.decoding = 'async';
    const ready = new Promise((res) => { im.onload = () => res(true); im.onerror = () => res(false); });
    im.src = list[Math.floor(Math.random() * list.length)];
    return { im, ready };
  }).catch(() => null);
  let splashGifFirst = null;
  try { if (api.splashGifs && localStorage.getItem('rel-splash-gifs') !== '0') splashGifFirst = splashGif(); } catch (e) { /* nada */ }
  const bootT = [['ventana', Math.round(performance.now())]], bootMark = (k) => bootT.push([k, Math.round(performance.now())]); // 2.22.3: tiempos del arranque
  let state = await api.getState();
  if (typeof state === 'string') state = JSON.parse(state); // 2.22.3: llega como texto (mucho más rápido)
  bootMark('biblioteca');
  bootFill.to(0.4);
  let config = state.config;
  config.ui = { sounds: true, volume: 0.5, ...(config.ui || {}) };
  Theme.setPrefs(config.ui);
  // Accesibilidad: menos movimiento, foco más grueso y texto de las fichas más grande.
  const TEXT_SIZES = [['Normal', 1], ['Grande', 1.18], ['Muy grande', 1.36]];
  function applyAccess() {
    const r = document.documentElement;
    r.classList.toggle('reduce-motion', !!config.ui.reduceMotion);
    try { localStorage.setItem('rel-reduce-motion', config.ui.reduceMotion ? '1' : '0'); } catch (e) { /* para la pantalla de carga */ }
    r.classList.toggle('strong-focus', !!config.ui.strongFocus);
    r.style.setProperty('--bs-access-text', (TEXT_SIZES[config.ui.textSize || 0] || TEXT_SIZES[0])[1]);
  }
  applyAccess();
  const lib = state.library;

  // ---------- Datos ----------
  // Valores por defecto de las consolas (el importador no decide colores: son cosa del tema/diseño).
  const PLATFORM_DEFAULTS = {
    nes: ['#c62828', 'cart'], snes: ['#6a4c9c', 'cart'], n64: ['#2e7d32', 'cart'], gc: ['#4527a0', 'disc'],
    wii: ['#90a4ae', 'disc'], wiiu: ['#0288d1', 'disc'], switch: ['#e53935', 'cart'], gb: ['#827717', 'cart'],
    gbc: ['#8e24aa', 'cart'], gba: ['#3949ab', 'cart'], nds: ['#546e7a', 'cart'], '3ds': ['#c62828', 'cart'],
    sms: ['#1565c0', 'cart'], md: ['#263238', 'cart'], saturn: ['#37474f', 'disc'], dc: ['#ef6c00', 'disc'],
    ps1: ['#78909c', 'disc'], ps2: ['#1a237e', 'disc'], ps3: ['#212121', 'disc'], ps4: ['#0d47a1', 'disc'],
    ps5: ['#eceff1', 'disc'], psp: ['#424242', 'disc'], xbox: ['#2e7d32', 'disc'], x360: ['#7cb342', 'disc'],
    xone: ['#1b5e20', 'disc'], xsx: ['#33691e', 'disc'], neogeo: ['#c9a227', 'cart'],
  };
  for (const p of lib.platforms) {
    const d = PLATFORM_DEFAULTS[p.id] || ['#455a64', 'disc'];
    p.color = p.color || d[0]; p.media = p.media || d[1];
  }
  const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  const gamesBy = new Map(lib.platforms.map((p) => [p.id, []]));
  for (const g of lib.games) (gamesBy.get(g.platform) || gamesBy.set(g.platform, []).get(g.platform)).push(g);
  for (const list of gamesBy.values()) list.sort((a, b) => collator.compare(a.title, b.title));
  const gamesOf = (pid) => gamesBy.get(pid) || [];
  const platformById = new Map(lib.platforms.map((p) => [p.id, p]));
  const platformOf = (g) => platformById.get(g.platform) || { name: g.platform || '', color: '#455a64' };
  // 5.1.0: juegos de PS4 y Switch que no se enseñan (Ajustes → Biblioteca)
  let escondidosT = 0;
  const escondidosDe = (pid) => { const n = ((lib.escondidos || {}).cuenta || {})[pid]; return n ? ` · ${n.toLocaleString('es')} ${n === 1 ? 'escondido' : 'escondidos'}` : ''; };
  const letterOf = (g) => {
    const c = (g.title || '').normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
    return /[A-Z]/.test(c) ? c : '#';
  };

  const ART_LABELS = {
    box_front: 'Portada', box_back: 'Contraportada', box_spine: 'Lomo', box_3d: 'Caja 3D', box_full: 'Caja desplegada',
    media: 'Cartucho / disco', media_label: 'Carátula del soporte', steamgrid: 'Steam Grid', media_scan: 'Escaneo del soporte', logo: 'Logo', screenshot: 'Captura',
    title_screen: 'Pantalla de título', fanart: 'Fondo', banner: 'Banner', artwork: 'Ilustración', marquee: 'Marquesina',
    flyer: 'Folleto', map: 'Mapa', mix: 'Mezcla', // 2.22.1: mix de ScreenScraper (descargador-ss.js)
    ost_cover: 'Portada de la banda sonora', ost_scan: 'Libreto de la banda sonora',
  };
  // Todo el arte de un juego en una lista: arte declarado + portada + capturas, sin repetir.
  function artOf(g) {
    const out = [], seen = new Set();
    const add = (type, src, label) => { if (src && !seen.has(src)) { seen.add(src); out.push({ type, src, label }); } };
    // Con una versión elegida (p. ej. la japonesa), primero su arte y luego lo común del juego.
    const v = artVersion(g, g === game ? version() : elegida(g));
    if (v && (v.cover || v.art.length)) {
      add('box_front', v.cover, versionLabel(v));
      for (const a of v.art) add(a.type, a.src, a.label);
      for (const a of g.art) if (['screenshot', 'title_screen', 'fanart', 'artwork', 'map'].includes(a.type)) add(a.type, a.src, a.label);
      for (const s of g.screenshots) add('screenshot', s);
      return out;
    }
    add('box_front', g.cover);
    for (const a of g.art) add(a.type, a.src, a.label);
    for (const s of g.screenshots) add('screenshot', s);
    return out;
  }
  const PLAYABLE = /\.(mp3|ogg|oga|wav|flac|m4a|aac|opus|webm|spc|nsf|nsfe|gbs|vgm|vgz|gym|hes|kss|ay|sap)$/i;
  // Pistas dentro de archivos de consola con muchas canciones (NSF, GBS…): se leen la primera vez y se guardan aquí.
  const chipLists = new Map();
  function albumsOf(g) {
    let albums = g.soundtracks.map((al) => ({ ...al, tracks: al.tracks.flatMap((t) => {
      if (!t.multi || !chipLists.has(t.url)) return [{ ...t }];
      return chipLists.get(t.url).map((c, i) => ({ ...t, multi: false, sub: c.sub, track: i + 1, title: c.title || `${t.title} · pista ${i + 1}`, duration: c.duration }));
    }) }));
    if (!albums.length && g.soundtrack.length)
      albums = [{ title: 'Banda sonora', tracks: g.soundtrack.map((t) => ({ ...t })) }];
    return albums;
  }
  const fmtDur = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');

  // ---------- Tema ----------
  async function useTheme(name) {
    let t = await api.loadTheme(name);
    if (!t && state.themes.length) t = await api.loadTheme(state.themes[0]);
    applyTheme(t);
  }
  let curTheme = null;
  function applyTheme(t) {
    if (t) curTheme = t;
    Theme.apply(t);
    try { localStorage.setItem('rel-boot-fill', Theme.json.bootFill === false ? '0' : '1'); } catch (e) { /* la pantalla de carga lo lee antes del tema */ }
    try { localStorage.setItem('rel-splash-gifs', (Theme.json.splash || {}).gifs === false ? '0' : '1'); } catch (e) { /* 2.19.3: para cargar el GIF antes que el tema */ }
    if (railP) { buildPlatformRail(railP.sel); if (currentPlatform) buildGameRail(railG ? railG.sel : 0); }
    reenfoca();
  }
  api.onThemeChanged((t) => applyTheme(t)); // recarga en vivo al guardar archivos del tema
  const L = () => Theme.json.layout || {};

  // ---------- Música ----------
  async function reloadMusic() {
    Music.setList(await api.scanMusic(config.music.folder));
    Music.configure(config.music);
    Music.start();
  }
  Music.onChange((cur) => {
    const mi = $('#music-indicator');
    mi.classList.toggle('playing', !!(cur && cur.playing));
    mi.classList.toggle('ost', !!(cur && cur.source === 'ost'));
    // 1.13: en silencio, la barra lo dice y el botón de al lado cambia de icono.
    const mute = Music.muted;
    mi.classList.toggle('muted', mute);
    mi.querySelector('.mi-title').textContent = cur ? (mute ? 'Música en silencio' : cur.title) : '';
    const mb = $('#music-mute');
    mb.hidden = !cur; mb.classList.toggle('on', mute); mb.setAttribute('aria-pressed', String(mute));
    mb.title = mute ? 'Volver a poner la música (L3)' : 'Silenciar la música (L3)';
    $('#music-next').hidden = !cur; // 1.16.4: el botón de pasar canción, junto al de silenciar
    if (cur && cur.playing && cur.title !== lastToast) {
      lastToast = cur.title;
      const el = $('#now-playing');
      el.innerHTML = `<span class="np-icon">♪</span><span class="np-title">${esc(cur.title)}</span>`;
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    }
    if (current() === 'detail' && tab === 'musica') markPlaying();
  });
  let lastToast = '';
  // 1.13: silenciar la música de fondo. Se recuerda al cerrar la app (config.music.muted).
  function toggleMute() {
    const on = Music.setMuted(!Music.muted);
    config.music.muted = on; api.saveConfig(config);
    toast(on ? 'Música en silencio' : 'Música activada');
  }
  $('#music-mute').addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });
  $('#music-next').addEventListener('click', (e) => { e.stopPropagation(); Theme.play('accept'); Music.next(); });

  // ---------- Pantallas ----------
  const stack = [];
  const lastFocus = {};
  const screenEl = (name) => $(`.screen[data-screen="${name}"]`);
  const current = () => stack[stack.length - 1];

  // Música según dónde estés (Ajustes → Música y sonido → Bandas sonoras de fondo).
  const ostTracks = (games) => {
    const out = [];
    for (const g of games) for (const al of g.soundtracks || []) for (const t of al.tracks || [])
      if (t.url && PLAYABLE.test(t.src || t.url)) out.push({ title: `${t.title || al.title} · ${g.title}`, url: t.url, sub: t.sub || 0 });
    return out;
  };
  const platOst = new Map();
  let ctxTimer = null;
  function musicContext(delay = 0) {
    clearTimeout(ctxTimer);
    ctxTimer = setTimeout(() => {
      if (!config.music || config.music.contextual === false) return Music.setContext(null, []);
      const scr = current();
      let key = null, tracks = [];
      const forPlat = (p) => {
        if (!p || !p.id) return;
        if (!platOst.has(p.id)) platOst.set(p.id, ostTracks(lib.games.filter((g) => g.platform === p.id && g.soundtracks && g.soundtracks.length)));
        key = 'p-' + p.id; tracks = platOst.get(p.id);
      };
      if (scr === 'detail' || scr === 'viewer') {
        const own = game ? ostTracks([game]) : [];
        if (own.length) { key = 'g-' + game.id; tracks = own; } else if (game) forPlat(platformOf(game));
      } else if (scr === 'games') forPlat(currentPlatform);
      else if (scr === 'biblioteca') forPlat(bibConsola());
      else if (scr === 'platforms' && railP) forPlat(railPlats()[railP.sel]);
      Music.setContext(tracks.length ? key : null, tracks);
    }, delay);
  }
  function show(name, dir) {
    emit('screen-change', document.body.dataset.screen, name, dir); // antes de cambiar: la de antes aún está pintada
    if (config.music && config.music.screenDip !== false) Music.dip();
    musicContext(name === 'platforms' ? 900 : 300);
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active', 'enter-forward', 'enter-back'));
    const el = screenEl(name);
    void el.offsetWidth;
    el.classList.add('active', dir === 'back' ? 'enter-back' : 'enter-forward');
    document.body.dataset.screen = name;
    if (name === 'platforms' && railP) { if (enMosaico()) pintaMosaico(); else railP.refresh(); }
    if (name === 'games' && railG) { railG.refresh(); }
    if (name === 'timeline' && railT) { railT.refresh(); }
    if (name !== 'games' && name !== 'detail') stopBgTrailer();
    else if (name === 'detail' && dir === 'back' && game && tab !== 'trailer') ensureBgTrailer(game); // al volver a la ficha
    if (name !== 'museo' && museoBootOn) stopBoot();
    stopVideosOutside(name); // 1.0.2: los vídeos se callan al salir de la ficha o del visor
    // Pantallas sin arte propio (buscar, estudios, ajustes, perfil…): el fondo rota con arte de todo el archivo.
    if (!['platforms', 'biblioteca', 'games', 'detail', 'viewer', 'timeline', 'linea', 'wrapped', 'yo', 'perfil', 'logros'].includes(name)) rotateArt('menu', lib.games, null);
    else if (['linea', 'wrapped', 'yo', 'perfil', 'logros'].includes(name)) stopRotation(); // 5.9.0: las del perfil traen su propio fondo
    if (ext.screens[name] && ext.screens[name].onShow) { try { ext.screens[name].onShow(el); } catch (e) { console.error(e); } } // 0.25: fondo propio de la pantalla
    if (!isRailScreen(name)) {
      const items = navItems();
      focus(items[Math.min(lastFocus[name] || 0, items.length - 1)], true);
    }
    renderCrumb(); renderHints(); paintAvatar();
  }
  function push(name) { if (current()) lastFocus[current()] = focusIndex(); stack.push(name); show(name, 'forward'); }
  function pop() {
    if (stack.length <= 1) return false;
    lastFocus[stack.pop()] = 0;
    show(current(), 'back');
    return true;
  }
  const isRailScreen = (name) => (name === 'platforms' && !enMosaico() && railP && railP.mode === 'rail') || (name === 'games' && railG && railG.mode === 'rail') || name === 'timeline';

  // ---------- Foco y navegación espacial ----------
  let focused = null;
  const navItems = () => {
    const scr = screenEl(current()), trap = scr.querySelector('.nav-trap:not([hidden])');
    return [...(trap || scr).querySelectorAll('[data-nav]')];
  };
  const focusIndex = () => Math.max(0, navItems().indexOf(focused));
  function focus(el, instant) {
    if (focused && focused !== el) focused.classList.remove('focused');
    focused = el || null;
    if (!el) return;
    el.classList.add('focused');
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: instant ? 'auto' : 'smooth' });
    el.dispatchEvent(new CustomEvent('bs-focus'));
  }
  function move(dir) {
    const items = navItems();
    if (!items.length) return false;
    if (!focused || !items.includes(focused)) { focus(items[0]); return true; }
    const a = focused.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of items) {
      if (el === focused) continue;
      const b = el.getBoundingClientRect();
      const dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
      const main = { left: -dx, right: dx, up: -dy, down: dy }[dir];
      const cross = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (main <= 1) continue;
      const score = main + cross * 2.5;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (!best) return false;
    focus(best); Theme.play('move');
    return true;
  }

  // ---------- Fila virtual (rail) ----------
  class Rail {
    constructor(el, count, render, { onSelect, onAccept, mode, before, after }) {
      Object.assign(this, { el, count, render, onSelect, onAccept, mode, before, after, sel: -1, nodes: new Map() });
      el.innerHTML = '';
      el.dataset.mode = mode;
    }
    node(k) {
      let n = this.nodes.get(k);
      if (n) return n;
      n = this.render(k);
      n.classList.add('rail-item');
      n.dataset.index = k;
      if (this.mode === 'grid') n.setAttribute('data-nav', '');
      n.addEventListener('click', () => (this.sel === k ? this.onAccept(k) : this.set(k)));
      n.addEventListener('bs-focus', () => { if (this.sel !== k) this.set(k, true); });
      this.nodes.set(k, n);
      return n;
    }
    set(i, fromFocus) {
      if (!this.count) { this.onSelect(-1); return; }
      i = Math.max(0, Math.min(this.count - 1, i));
      const changed = i !== this.sel;
      this.sel = i;
      if (this.mode === 'grid') {
        if (!this.nodes.size) for (let k = 0; k < this.count; k++) this.el.appendChild(this.node(k));
        if (!fromFocus) focus(this.nodes.get(i), true);
      } else {
        const lo = i - this.before, hi = i + this.after;
        for (const [k, n] of this.nodes) if (k < lo || k > hi) { n.remove(); this.nodes.delete(k); }
        for (let k = Math.max(0, lo); k <= Math.min(this.count - 1, hi); k++) {
          const n = this.node(k), d = k - i;
          n.style.setProperty('--d', d);
          n.style.setProperty('--ad', Math.abs(d));
          n.style.setProperty('--dir', Math.sign(d));
          n.style.setProperty('--off', d === 0 ? 0 : 1);
          n.classList.toggle('focused', d === 0);
          if (!n.isConnected) this.el.appendChild(n);
        }
        this.el.style.setProperty('--sel', i);
        focused = this.nodes.get(i);
      }
      if (changed) this.onSelect(i);
    }
    step(delta) { const before = this.sel; this.set(this.sel + delta); if (this.sel !== before) Theme.play('move'); }
    refresh() { const s = this.sel; this.sel = -1; this.set(Math.max(0, s)); }
  }
  const railMode = (screen) => (screen === 'platforms' ? L().platforms || 'rail' : L().games || L().library || 'rail');
  const railOpts = (screen) => ({ mode: railMode(screen), before: +(L().railBefore ?? 4), after: +(L().railAfter ?? 12) });
  // En una fila vertical (tema tipo lista) se mueve con arriba/abajo en vez de izquierda/derecha.
  const railAxis = () => (L().railAxis === 'y' ? ['up', 'down'] : ['left', 'right']);

  // ---------- Fondo con arte (dos capas que se funden) ----------
  let bgKey = null, bgK = 0, bgTimer = null, trailerTimer = null, trailerGid = null;
  // Imagen de fondo de un juego: fondo propio, fanart o ilustración si los hay; si no, la portada.
  // noShot (ficha del juego): sin fanart ni ilustración, va la portada desenfocada en vez de una captura.
  function backdropOf(g, noShot) {
    if (g.background) return { src: g.background, kind: 'art' };
    for (const t of noShot && g.cover ? ['fanart', 'artwork'] : ['fanart', 'artwork', 'screenshot', 'title_screen']) {
      const a = g.art.find((x) => x.type === t) || (t === 'screenshot' && g.screenshots[0] ? { src: g.screenshots[0] } : null);
      if (a) return { src: a.src, kind: t === 'fanart' || t === 'artwork' ? 'art' : 'shot' };
    }
    return { src: g.cover, kind: 'cover' };
  }
  const isLocalVideo = (u) => u && !/youtu\.?be/.test(u);
  // 5.3.5: primero la portada y, en cuanto el vídeo se mueve, solo el vídeo (#bg.con-video esconde las capas de arte).
  // Al quitarlo, el vídeo aguanta hasta que el fondo siguiente está puesto: así no asoma la portada del juego de antes.
  let tapT = 0;
  function fondoConVideo(on, ya) {
    clearTimeout(tapT); tapT = 0;
    if (!on && !ya) { tapT = setTimeout(() => fondoConVideo(false, true), 900); return; } // por si no llega otro fondo
    $('#bg').classList.toggle('con-video', on); document.body.classList.toggle('fondo-video', on);
    document.querySelectorAll('#bg .bg-video.out').forEach((v) => {
      if (v.dataset.fin) return;
      v.dataset.fin = '1'; v.classList.remove('act'); if (v._suave) v._suave.classList.remove('act');
      setTimeout(() => { if (v._suave) v._suave.remove(); v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }, 1250);
    });
  }
  // 5.7.1: en Pestañas laterales, detrás de la carátula va el mismo vídeo desenfocado (antes, la portada: se notaba el corte), y se
  // aclara poco a poco hacia la derecha. Es un dibujo muy pequeño estirado, uno por fotograma del vídeo: casi no cuesta.
  function videoSuave(v) {
    const c = document.createElement('canvas'), W = c.width = 192, x = c.getContext('2d');
    c.className = 'bg-video-suave'; v._suave = c; v.after(c);
    const pinta = () => {
      if (!c.isConnected || !v.videoWidth) return;
      v.requestVideoFrameCallback(pinta);
      if (current() !== 'detail' || !document.documentElement.classList.contains('ficha-pestanas')) return;
      const H = Math.max(1, Math.round(W * innerHeight / innerWidth)); if (c.height !== H) c.height = H; // la forma de la ventana, para que encaje con el vídeo
      const e = Math.max(W / v.videoWidth, H / v.videoHeight) * 1.06, w = v.videoWidth * e, h = v.videoHeight * e; // «cover», con margen para que el borde no se aclare
      x.filter = 'blur(3.6px)'; x.drawImage(v, (W - w) / 2, (H - h) / 2, w, h);
    };
    pinta(); void c.offsetWidth; c.classList.add('act');
  }
  const fondoPuesto = () => { if (tapT) fondoConVideo(false, true); };
  function stopBgTrailer(ya) {
    clearTimeout(trailerTimer); trailerTimer = null; trailerGid = null;
    const v = $('#bg .bg-video:not(.out)');
    if (!v) return;
    v.classList.add('out');
    if (v.classList.contains('act')) fondoConVideo(false, ya === true);
    else v.remove();
  }
  // Tras unos segundos con un juego seleccionado, su tráiler (sin sonido) aparece de fondo.
  function scheduleBgTrailer(g) {
    stopBgTrailer();
    const bgj = Theme.json.background || {};
    if (!g || !isLocalVideo(g.video) || bgj.trailer === false || !document.body.classList.contains('bg-game-art')) return;
    trailerGid = String(g.id);
    trailerTimer = setTimeout(() => {
      trailerTimer = null; trailerGid = null;
      if (!['games', 'detail'].includes(current()) || game && current() === 'detail' && game !== g) return;
      const v = document.createElement('video');
      Object.assign(v, { src: g.video, muted: true, loop: true, autoplay: true, playsInline: true });
      v.className = 'bg-video';
      v.dataset.gid = g.id;
      v.addEventListener('playing', () => { if (!v.classList.contains('out')) { v.classList.add('act'); videoSuave(v); fondoConVideo(true); } }, { once: true });
      v.addEventListener('error', () => { if (!v.classList.contains('out')) stopBgTrailer(true); }); // vídeo roto: vuelve la portada
      $('#bg').appendChild(v);
    }, +(bgj.trailerDelay ?? 2500));
  }
  // 1.2.1: en la ficha también sale el tráiler de fondo aunque se haya entrado sin esperar en la lista (búsqueda,
  // estanterías, ruleta…) o al volver de la pestaña Tráilers. Si ya está sonando el de ese juego, se deja.
  function ensureBgTrailer(g) {
    const v = $('#bg .bg-video:not(.out)');
    if (v && v.dataset.gid === String(g.id)) return;
    if (trailerTimer && trailerGid === String(g.id)) return; // ya está en camino: no se retrasa
    scheduleBgTrailer(g);
  }
  // ---------- Fondo que rota con arte de juegos (consolas, explorar, menús) ----------
  // theme.json -> background.rotate: segundos entre imágenes (0 o false para no rotar).
  let rotTimer = null, rotKey = '';
  const rotSecs = () => { const v = (Theme.json.background || {}).rotate; return v === 0 || v === false ? 0 : +(v || 9); };
  function caption(g) {
    const c = $('#bg-caption');
    if (!g) { c.classList.remove('show'); return; }
    c.innerHTML = `<b>${esc(g.title)}</b><span>${esc([platformOf(g).name, g.year].filter(Boolean).join(' · '))}</span>`;
    c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
  }
  function stopRotation() { clearInterval(rotTimer); rotTimer = null; rotKey = ''; caption(null); }
  function rotateArt(key, list, color) {
    if (rotKey === key) return;
    stopRotation();
    // Con el archivo entero (decenas de miles) basta una muestra al azar: repasarlos todos se notaba en cada cambio de pantalla.
    if (list.length > 1000) list = Array.from({ length: 600 }, () => list[Math.floor(Math.random() * list.length)]);
    let pool = list.map((g) => ({ g, bd: backdropOf(g) })).filter((x) => x.bd.src);
    const nice = pool.filter((x) => x.bd.kind !== 'cover'); // mejor fanart y capturas que la carátula
    if (nice.length >= Math.min(3, pool.length)) pool = nice;
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    if (!pool.length || !rotSecs()) { setBackground(key, '', color); return; }
    rotKey = key;
    let n = 0;
    const step = () => { const x = pool[n++ % pool.length]; setBackground(`${key}#${n}`, x.bd.src, color || platformOf(x.g).color, x.bd.kind, true); caption(x.g); };
    step();
    if (pool.length > 1) rotTimer = setInterval(step, rotSecs() * 1000);
  }

  function setBackground(key, image, color, kind, fromRotation) {
    if (!fromRotation) stopRotation();
    clearTimeout(bgTimer);
    bgTimer = setTimeout(async () => {
      if (key === bgKey) { fondoPuesto(); return; }
      bgKey = key;
      // Espera a que la imagen esté lista antes de fundirla (sin parpadeos ni capas a medio pintar).
      if (image && kind !== 'video') {
        const im = new Image(); im.src = image;
        await Promise.race([im.decode().catch(() => {}), new Promise((r) => setTimeout(r, 700))]);
        if (key !== bgKey) return;
      }
      const F = window.RelicarioFondo, hecho = F && image && kind !== 'video' ? await F.cuece(image, kind || 'art') : null; // 5.7.0: ya desenfocada (ext/fondo.js)
      if (key !== bgKey) return;
      const layers = document.querySelectorAll('#bg .bg-layer');
      bgK ^= 1;
      const l = layers[bgK];
      l.style.setProperty('--art', image ? `url("${image}")` : 'none');
      l.style.setProperty('--art-color', color || 'transparent');
      l.classList.toggle('is-color', !image);
      l.dataset.kind = image ? kind || 'art' : 'color';
      if (F) F.pon(l, hecho);
      l.classList.remove('act'); void l.offsetWidth; l.classList.add('act');
      if (F) F.acaba(l);
      layers[bgK ^ 1].classList.remove('act');
      fondoPuesto();
    }, 90);
  }

  const logoOf = (g) => g.logo || (g.art.find((a) => a.type === 'logo') || {}).src || '';
  function setHero(screen, kicker, title, text, logo) {
    const h = $('.hero', screenEl(screen));
    const useLogo = !!logo && L().useLogos !== false;
    let li = h.querySelector('.hero-logo');
    if (!li) { li = document.createElement('img'); li.className = 'hero-logo'; li.alt = ''; h.querySelector('.hero-title').before(li); }
    // El logo solo sustituye al título cuando ya está cargado: así el bloque no salta.
    const tok = String((+h.dataset.tok || 0) + 1); h.dataset.tok = tok;
    const showLogo = (on) => { li.hidden = !on; if (on) li.src = logo; else li.removeAttribute('src'); h.classList.toggle('has-logo', on); fitHero(h); };
    if (!useLogo) showLogo(false);
    else {
      const pre = new Image(); pre.src = logo;
      if (pre.complete && pre.naturalWidth) showLogo(true);
      else { showLogo(false); pre.decode().then(() => { if (h.dataset.tok === tok) showLogo(true); }).catch(() => {}); }
    }
    h.querySelector('.hero-kicker').textContent = kicker;
    h.querySelector('.hero-title').textContent = title;
    h.querySelector('.hero-text').textContent = text;
    h.classList.remove('swap'); void h.offsetWidth; h.classList.add('swap');
    fitHero(h);
  }
  // Si en pantallas bajas el bloque del título no cabe encima de la fila, se compacta (logo más pequeño, sin la línea
  // de texto) en vez de cortarse a media línea.
  function fitHero(h) {
    h.classList.remove('tight', 'tighter', 'one-line', 'no-kicker');
    const li = h.querySelector('.hero-logo');
    if (li) li.style.height = '';
    const over = () => h.scrollHeight - h.clientHeight;
    if (over() > 1) h.classList.add('tight');
    if (over() > 1) h.classList.add('tighter');
    // Aún no cabe (ventanas bajas, escalado de Windows): el logo encoge lo justo y el nombre se queda en una línea.
    if (over() > 1 && li && !li.hidden && h.classList.contains('has-logo')) li.style.height = Math.max(36, li.offsetHeight - over() - 2) + 'px';
    if (over() > 1) h.classList.add('one-line');
    if (over() > 1) h.classList.add('no-kicker');
    if (over() > 1 && li && !li.hidden && h.classList.contains('has-logo')) li.style.height = Math.max(22, li.offsetHeight - over() - 2) + 'px';
  }
  addEventListener('resize', () => document.querySelectorAll('.screen.active .hero').forEach(fitHero));

  // Fotos de consola con fondo blanco (algunas de Wikimedia no lo traen transparente): se quita el blanco que toca los
  // bordes (relleno desde las esquinas, con borde suave) para que la consola quede recortada como las demás.
  // 4.17.3: se hace en un hilo aparte (Worker). Aquí mismo se atascaba con las animaciones y cada foto salía cuando podía.
  function sinBlanco(x, w, h) { // devuelve false si no había fondo blanco que quitar
    const d = x.getImageData(0, 0, w, h), a = d.data;
    const white = (i) => a[i + 3] > 200 && a[i] > 232 && a[i + 1] > 232 && a[i + 2] > 232;
    // Solo si las cuatro esquinas son blancas opacas (si ya es transparente, nada que hacer).
    const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4];
    if (!corners.every(white)) return false;
    const seen = new Uint8Array(w * h), st = [];
    for (let i = 0; i < w; i++) st.push(i, (h - 1) * w + i);
    for (let j = 0; j < h; j++) st.push(j * w, j * w + w - 1);
    while (st.length) {
      const q = st.pop(); if (seen[q]) continue; seen[q] = 1;
      if (!white(q * 4)) continue;
      a[q * 4 + 3] = 0;
      const px = q % w;
      if (px > 0) st.push(q - 1); if (px < w - 1) st.push(q + 1);
      if (q >= w) st.push(q - w); if (q < w * (h - 1)) st.push(q + w);
    }
    // Borde suave: los píxeles claros junto al fondo quitado quedan semitransparentes.
    for (let q = 0; q < w * h; q++) {
      const i = q * 4; if (a[i + 3] === 0) continue;
      const px = q % w, nb = (px > 0 && a[i - 1] === 0) || (px < w - 1 && a[i + 7] === 0) || (q >= w && a[i - w * 4 + 3] === 0) || (q < w * (h - 1) && a[i + w * 4 + 3] === 0);
      if (nb) { const l = (a[i] + a[i + 1] + a[i + 2]) / 3; if (l > 200) a[i + 3] = Math.round(a[i + 3] * (255 - l) / 55); }
    }
    x.putImageData(d, 0, 0);
    return true;
  }
  function hiloFotos() { // el código del hilo: una foto detrás de otra; responde con el PNG, o con nada si vale la original
    let turno = Promise.resolve();
    self.onmessage = ({ data: { id, src, max } }) => {
      turno = turno.then(async () => {
        try {
          const r = await fetch(src); if (!r.ok) throw new Error('HTTP ' + r.status);
          const b = await createImageBitmap(await r.blob()), k = Math.min(1, max / Math.max(b.width, b.height));
          const c = new OffscreenCanvas(Math.round(b.width * k), Math.round(b.height * k)), x = c.getContext('2d', { willReadFrequently: true });
          x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close();
          const quitado = sinBlanco(x, c.width, c.height);
          self.postMessage({ id, png: quitado || k < 1 ? await c.convertToBlob({ type: 'image/png' }) : null });
        } catch (e) { self.postMessage({ id, error: String(e && e.message) }); }
      });
    };
  }
  let fotosHilo = null; // null = sin crear, false = no se puede
  const fotosPend = new Map();
  function fotoEnHilo(src, max) {
    if (fotosHilo === null) {
      try {
        fotosHilo = new Worker(URL.createObjectURL(new Blob([`${sinBlanco}\n(${hiloFotos})();`], { type: 'text/javascript' })));
        fotosHilo.onmessage = ({ data }) => { const f = fotosPend.get(data.id); fotosPend.delete(data.id); if (f) f(data); };
        fotosHilo.onerror = () => { fotosHilo = false; for (const f of fotosPend.values()) f({ error: 'hilo' }); fotosPend.clear(); };
      } catch (e) { fotosHilo = false; }
    }
    if (!fotosHilo) return Promise.resolve({ error: 'sin hilo' });
    return new Promise((res) => { const id = fotoEnHilo.n = (fotoEnHilo.n || 0) + 1; fotosPend.set(id, res); fotosHilo.postMessage({ id, src, max }); });
  }
  // Por si el hilo no puede con ella (una foto de internet, un formato raro): como se hacía antes.
  const fotoAqui = (src, max) => new Promise((res) => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onerror = () => res(src);
    im.onload = () => {
      try {
        const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height);
        if (!sinBlanco(x, c.width, c.height)) return res(src);
        c.toBlob((b) => res(b ? URL.createObjectURL(b) : src), 'image/png');
      } catch (e) { res(src); }
    };
    im.src = src;
  });
  const photoClean = new Map();
  function cleanPhoto(src, max = 1400) {
    if (!src) return Promise.resolve('');
    const k = max + '|' + src;
    if (!photoClean.has(k)) photoClean.set(k, fotoEnHilo(src, max).then((d) => (d.error ? fotoAqui(src, max) : d.png ? URL.createObjectURL(d.png) : src)));
    return photoClean.get(k);
  }
  // Las del inicio y la Biblioteca se ven pequeñas: con esta medida sobran píxeles hasta en 4K y se pintan al momento.
  const fotoMini = (src) => cleanPhoto(src, 720);

  // ---------- Consolas ----------
  let railP = null, currentPlatform = null;
  // 1.14.0: lo que enseña la fila (menuView(), más abajo): consolas + tarjetas, según «Agrupar el menú» en Ajustes.
  let menu = null;
  const railPlats = () => (menu ? menu.plats : lib.platforms);
  function buildPlatformRail(sel = 0) {
    menu = menuView();
    const PL = menu.plats, XS = enMosaico() ? [] : menu.items; // 4.0.0: con el inicio en mosaico la fila va vacía
    paintMenuTabs();
    railP = new Rail($('#platform-rail'), PL.length + XS.length, (k) => {
      if (k >= PL.length) {
        const x = XS[k - PL.length], n = document.createElement('div');
        n.className = 'platform-card explore-card';
        n.dataset.explore = x.id;
        n.style.setProperty('--platform-color', x.color);
        n.innerHTML = `<span class="explore-icon">${x.icon}</span><b class="platform-name">${esc(x.name)}</b><span class="platform-meta">${esc(x.meta())}</span>`;
        if (menu.mode !== 'no') decorateMenuCard(n, x, menu.groupAt[k - PL.length]);
        return n;
      }
      const p = PL[k], n = document.createElement('div');
      n.className = 'platform-card';
      n.style.setProperty('--platform-color', p.color);
      n.innerHTML = `${p.logo ? `<img class="platform-logo" src="${esc(p.logo)}" alt="">` : ''}${p.photo ? `<img class="platform-photo" src="${esc(p.photo)}" alt="">` : ''}${p.icon ? `<img class="platform-icon" src="${esc(p.icon)}" alt="">` : ''}
        <b class="platform-name">${esc(p.name)}</b><span class="platform-meta">${esc([p.maker, p.year].filter(Boolean).join(' · '))}</span>`;
      const ph = n.querySelector('.platform-photo');
      if (ph) cleanPhoto(p.photo).then((u) => { if (u && u !== ph.src) ph.src = u; });
      if (k === 0 && menu.mode === 'rotulos') decorateMenuCard(n, null, { name: 'Consolas', first: true });
      return n;
    }, {
      ...railOpts('platforms'),
      onSelect: (i) => {
        if (i >= PL.length) {
          const x = XS[i - PL.length], ga = menu.groupAt[i - PL.length];
          setHero('platforms', x.kicker || (ga && ga.name) || 'Explorar', x.name, x.text());
          rotateArt('x-' + x.id, lib.games, x.color);
          Theme.tint(null, x.color);
          stopBgTrailer();
          return;
        }
        const p = PL[i]; if (!p) return;
        const n = gamesOf(p.id).length;
        setHero('platforms', [p.maker, p.year].filter(Boolean).join(' · '), p.name,
          `${n.toLocaleString('es')} ${n === 1 ? 'juego' : 'juegos'} en el archivo${escondidosDe(p.id)} · ${p.media === 'digital' ? 'tu biblioteca digital' : 'formato ' + (p.media === 'disc' ? 'disco' : 'cartucho')}`, p.logo);
        if (p.background) setBackground('p-' + p.id, p.background, p.color);
        else rotateArt('p-' + p.id, gamesOf(p.id), p.color);
        Theme.tint(null, p.color);
        stopBgTrailer();
        musicContext(1200);
        emit('platform-select', p);
      },
      onAccept: (i) => (i >= PL.length ? XS[i - PL.length].open() : (platformIntro(PL[i]), openPlatform(PL[i].id))),
    });
    const antes = focused; railP.set(sel);
    if (current() && current() !== 'platforms' && antes && antes.isConnected) { focused = antes; antes.classList.add('focused'); } // 5.12.0: rehacer la fila desde otra pantalla no le quita la selección
    pintaMosaico();
  }

  if (api.onSkraperProgress) api.onSkraperProgress(toastAvance);
  if (api.onIgdbProgress) api.onIgdbProgress(toastAvance);
  // Sin biblioteca propia: indicar dónde bajar los catálogos.
  if (api.catalogsList && /[\\/]library$/.test(state.libraryDir || '')) setTimeout(() => toast('Estás viendo la biblioteca de ejemplo. Baja las consolas en Ajustes → Catálogos de consolas'), 4000);
  // Actualizaciones: la instalada se baja sola y se instala al cerrar; la portable solo avisa.
  let updState = { status: 'idle' }, updAsked = false;
  if (api.onUpdateState) api.onUpdateState((st) => {
    const prev = updState.status; updState = st;
    if (st.status === 'ready' && prev !== 'ready') toast(`relicario ${st.version} lista: se instalará al cerrar (o en Ajustes → Instalar ahora)`);
    else if (st.status === 'available' && prev !== 'available') toast(`Hay una versión nueva: relicario ${st.version}. Ajustes → Actualizaciones para descargarla`);
    else if (updAsked && st.status === 'latest') { toast('Ya tienes la última versión'); updAsked = false; }
    else if (updAsked && st.status === 'error') { toast('No se pudo buscar actualizaciones: ' + (st.error || '')); updAsked = false; }
    const i = allSettings().findIndex((x) => x.label === 'Actualizaciones');
    const el = i >= 0 && document.querySelector(`#settings .setting[data-i="${i}"] .setting-value`);
    if (el) el.textContent = settingText(allSettings()[i]);
  });
  let photoFails = [], photoFailT = null;
  if (api.onPlatformPhoto) api.onPlatformPhoto(({ id, url, error, file }) => {
    const p = lib.platforms.find((x) => x.id === id); if (!p) return;
    if (!url) {
      // Un solo aviso aunque fallen varias consolas.
      photoFails.push(p.name || id); clearTimeout(photoFailT);
      photoFailT = setTimeout(() => { toast(`No se pudieron bajar las fotos de ${photoFails.join(', ')}. Detalles en Relicario-datos/registro.txt; también puedes dejar tus imágenes en Relicario-datos/fotos-consolas/`); photoFails = []; }, 1500);
      return;
    }
    p.photo = url;
    if (railP) buildPlatformRail(railP.sel);
    fotoMini(url);
    if (current() === 'biblioteca') { fotoNueva(p); enfocaBiblioteca(); }
    if (current() === 'museo' && museoL()[museoI] === p) museoPon(screenEl('museo'), p);
  });
  // Carátula de la fila. Sin carátula: el logo del juego (si hay) sobre un fondo, con el título debajo.
  // La forma de cada carátula se respeta entera (apaisadas de N64/SNES europeas y verticales japonesas):
  // se apoya abajo, como una caja en una estantería. "coverFit": "cover" en layout de theme.json vuelve a recortarlas.
  function coverHtml(src, title, logo, plat) {
    if (src) return `<div class="cover"><img src="${esc(src)}" alt="" decoding="async"><span class="cover-title">${esc(title)}</span></div>`;
    // Sin carátula: una caja genérica con la franja y el logo de la consola, el logo del juego si hay y el título.
    const pl = plat && plat.logo ? `<img class="cover-plat" src="${esc(plat.logo)}" alt="" decoding="async">` : '';
    const col = plat && plat.color ? ` style="--plat-color:${esc(plat.color)}"` : '';
    return `<div class="cover no-cover${logo ? ' with-logo' : ''}"${col}><span class="cover-band">${pl}</span>${logo ? `<img class="cover-logo" src="${esc(logo)}" alt="" decoding="async">` : ''}<span class="cover-title">${esc(title)}</span><span class="cover-missing">Sin carátula</span></div>`;
  }
  // Al cargar, cada carátula sabe si es más ancha o más alta que su hueco (para encajarla entera).
  document.addEventListener('load', (e) => {
    const im = e.target;
    if (im.tagName !== 'IMG' || im.classList.contains('cover-logo') || !im.parentElement || !im.parentElement.classList.contains('cover')) return;
    const box = im.parentElement.getBoundingClientRect();
    const slot = box.width && box.height ? box.width / box.height : 0.75;
    im.classList.toggle('wide', im.naturalWidth / im.naturalHeight > slot);
    im.classList.toggle('tall', im.naturalWidth / im.naturalHeight <= slot);
  }, true);

  // ---------- Juegos ----------
  let railG = null, games = [];
  function buildGameRail(sel = 0) {
    games = currentPlatform.games || gamesOf(currentPlatform.id);
    railG = new Rail($('#game-rail'), games.length, (k) => {
      const g = games[k], n = document.createElement('div');
      n.className = 'game-card';
      n.innerHTML = `${coverHtml(g.cover, g.title, logoOf(g), platformOf(g))}<span class="game-title">${esc(g.title)}</span>`;
      if (g.cover) n.classList.add('has-cover');
      const badges = ext.badges.map((fn) => { try { return fn(g) || ''; } catch (e) { return ''; } }).join('');
      if (badges) n.querySelector('.cover').insertAdjacentHTML('beforeend', `<span class="badges">${badges}</span>`);
      return n;
    }, {
      ...railOpts('games'),
      onSelect: (i) => {
        const g = games[i];
        if (!g) { setHero('games', currentPlatform.name, 'Sin juegos todavía', ''); $('#rail-pos').textContent = ''; return; }
        setHero('games', [platformOf(g).name, g.year, g.genre].filter(Boolean).join(' · '), g.title, g.description || [g.developer, g.publisher].filter(Boolean).join(' · '), logoOf(g));
        $('#rail-pos').innerHTML = `<b>${letterOf(g)}</b><span>${(i + 1).toLocaleString('es')} / ${games.length.toLocaleString('es')}</span>`;
        const bd = backdropOf(g);
        setBackground('g-' + g.id, bd.src, platformOf(g).color, bd.kind);
        scheduleBgTrailer(g);
        Theme.tint(g.cover, platformOf(g).color);
        preloadNear(i);
        emit('game-select', g);
      },
      onAccept: (i) => openGame(games[i]),
    });
    railG.set(sel);
  }
  // Arranque con logo: al entrar en una consola, su logo unos segundos, como al encenderla. Cualquier botón lo salta.
  // theme.json -> "platformIntro": { "enabled": true, "duration": 1700 } (false lo quita).
  let introTimer = null;
  function platformIntro(p) {
    const o = Theme.json.platformIntro;
    if (o === false || (o && o.enabled === false) || !p || !p.logo || config.ui.reduceMotion) return;
    let el = $('#plat-intro');
    if (!el) { el = document.createElement('div'); el.id = 'plat-intro'; document.body.appendChild(el); }
    clearTimeout(introTimer);
    el.style.setProperty('--intro-color', p.color || '#223');
    el.innerHTML = `<img src="${esc(p.logo)}" alt="">`;
    el.className = 'on';
    introTimer = setTimeout(endIntro, +((o && o.duration) || 1700));
  }
  function endIntro() {
    const el = $('#plat-intro');
    if (!el || !el.classList.contains('on')) return false;
    clearTimeout(introTimer);
    el.className = 'off';
    introTimer = setTimeout(() => { el.className = ''; el.innerHTML = ''; }, 600);
    return true;
  }
  function openPlatform(pid, replace) {
    currentPlatform = lib.platforms.find((p) => p.id === pid);
    buildGameRail(0);
    if (replace) show('games', 'forward'); else push('games');
  }
  // Una colección es cualquier lista de juegos (resultados de búsqueda, un año, un estudio…)
  // que se recorre igual que una consola: {id, name, games, color?, siblings?}
  function openCollection(col, replace, sel = 0) {
    currentPlatform = col;
    buildGameRail(sel);
    if (replace) show('games', 'forward'); else push('games');
  }
  // Precarga carátula, logo y fondo de los juegos de al lado para que al moverse no haya huecos.
  const preloaded = new Set();
  function preloadNear(i) {
    for (let k = i - 3; k <= i + 9; k++) {
      const g = games[k]; if (!g) continue;
      for (const src of [g.cover, logoOf(g), backdropOf(g).kind === 'video' ? '' : backdropOf(g).src]) {
        if (!src || preloaded.has(src)) continue;
        preloaded.add(src); const im = new Image(); im.decoding = 'async'; im.src = src;
      }
    }
  }
  // Saltar a la letra anterior/siguiente (LT/RT) para moverse rápido entre miles de juegos.
  function jumpLetter(dir) {
    if (!games.length) return;
    let i = railG.sel;
    const cur = letterOf(games[i]);
    if (dir > 0) { while (i < games.length && letterOf(games[i]) === cur) i++; if (i >= games.length) return; }
    else {
      if (i > 0 && letterOf(games[i - 1]) === cur) { while (i > 0 && letterOf(games[i - 1]) === cur) i--; }
      else { if (i === 0) return; i--; const prev = letterOf(games[i]); while (i > 0 && letterOf(games[i - 1]) === prev) i--; }
    }
    railG.set(i); Theme.play('move');
  }

  // ---------- Ficha ----------
  const BASE_TABS = [['info', 'Info'], ['arte', 'Arte'], ['manual', 'Manual'], ['papel', 'Papel'], ['musica', 'Música'], ['personajes', 'Personajes']];
  let TABS = BASE_TABS;
  // 1.0.3: la pestaña Personajes se puede esconder (Ajustes → Pestaña Personajes); de serie, escondida.
  // 2.5: una pestaña de extensión puede pedir ir detrás de otra ({after: 'musica'}); si no, va al final como siempre.
  const tabsFor = (g) => {
    const list = [...BASE_TABS.filter(([id]) => id !== 'personajes' || config.ui.showCharacters), ...(g.video || g.trailers.length ? [['trailer', 'Tráilers']] : [])];
    const shown = ext.tabs.filter((t) => !t.show || t.show(g));
    shown.filter((t) => !t.after).forEach((t) => list.push([t.id, t.label]));
    shown.filter((t) => t.after).forEach((t) => { const i = list.findIndex(([id]) => id === t.after); list.splice(i < 0 ? list.length : i + 1, 0, [t.id, t.label]); });
    return list;
  };
  let game = null, tab = 'info', manualPage = 0, manualCount = 0, manualRatio = .75, viewerList = [], viewerIndex = 0;

  // Manuales en PDF: se pintan dentro de la app con pdf.js, página a página.
  let pdfjs = null;
  const pdfDocs = new Map();
  const PDF_WASM = new URL('./vendor/pdfjs-wasm/', location.href).href; // 3.14.0: para los escaneos en JPEG 2000 y JBIG2, que salían en blanco
  // Una guía o revista de «Papel»: se abre como un librito, igual que en «Revistas y guías». Si no se puede, en el visor.
  async function openPapel(url, title, sigue) {
    const R = window.RelicarioRevistas; let ok = false;
    try { ok = !!R && await R.openUrl(url, sigue); } catch (e) { console.warn('Papel:', e); }
    if (!ok && sigue()) await openPdfDoc(url, title);
  }
  // El manual: con sus hojas, como el que sale de la caja. «lista» es lo que se ve en el visor si no se puede.
  function openManual(g, lista, i, sigue) {
    const R = window.RelicarioRevistas, visor = () => openViewer(lista(), i); if (!R || g.manualPages.length === 1) return visor();
    R.openManual(g, i, sigue).catch((e) => { console.warn('Manual:', e); if (sigue()) visor(); });
  }
  // Abrir un PDF entero en el visor.
  async function openPdfDoc(url, title) {
    if (!pdfjs) { pdfjs = await import('./vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs'; }
    if (!pdfDocs.has(url)) pdfDocs.set(url, pdfjs.getDocument({ url, wasmUrl: PDF_WASM }).promise);
    const doc = await pdfDocs.get(url);
    openViewer(Array.from({ length: doc.numPages }, (_, i) => ({ pdf: url, page: i + 1, caption: title })), 0);
  }
  // ---------- Banda sonora en vivo (MusicBrainz) ----------
  const gameArg = (g) => ({ id: g.id, title: g.title, platform: g.platform, igdbId: g.igdb && g.igdb.id || 0 });
  const linkBtns = (list, kind) => list.map((l, i) => `<button type="button" class="btn ext-link" data-nav data-kind="${kind}" data-i="${i}">${esc(l.name)} ↗</button>`).join('');
  async function wireOstLive(body, g) {
    const box = body.querySelector('.ost-live');
    if (!box || !api.ostFind) return;
    box.innerHTML = '<p class="hint-small">Buscando la ficha de la banda sonora en MusicBrainz…</p>';
    const r = await api.ostFind(gameArg(g));
    if (game !== g || tab !== 'musica' || !box.isConnected) return;
    const albums = r.albums || [];
    box.innerHTML = `${albums.map((al, ai) => `<section class="album mb-album">
        <header class="album-head"><img src="${esc(al.cover)}" alt="" class="mb-cover"><div><b>${esc(al.title)}</b>
          <span>${esc([al.composers.join(', '), al.date].filter(Boolean).join(' · '))}</span></div></header>
        ${al.listen.length ? `<div class="ext-links">${linkBtns(al.listen, 'listen' + ai)}</div>` : ''}
        ${al.tracks.length ? `<ol class="tracks">${al.tracks.map((t) => `<li class="track unavailable"><span class="track-n">${t.disc > 1 ? t.disc + '-' : ''}${esc(t.n)}</span>
          <span class="track-title">${esc(t.title)}</span><span class="track-extra">${t.length ? fmtDur(t.length) : ''}</span></li>`).join('')}</ol>` : ''}
      </section>`).join('')}
      ${!albums.length ? `<p class="hint-small">${r.ok ? 'MusicBrainz no tiene ficha de esta banda sonora.' : esc(r.error || '')}</p>` : ''}
      <h3 class="ext-h">Escuchar y buscar</h3><div class="ext-links">${linkBtns(r.search || [], 'search')}</div>
      ${(r.rips || []).length ? `<h3 class="ext-h">Música original de la consola</h3><div class="ext-links">${linkBtns(r.rips, 'rips')}</div>
        <p class="hint-small">Pulsa uno, baja la música del juego en el navegador y yo la coloco aquí en cuanto termine la descarga (.rsn, .rar, .zip, SPC, NSF…). También puedes arrastrar el archivo a esta pestaña.</p>` : ''}
      ${albums.length ? '<p class="hint-small">Ficha de MusicBrainz y portada de Cover Art Archive.</p>' : ''}`;
    box.querySelectorAll('.mb-cover').forEach((im) => (im.onerror = () => im.remove()));
    const lists = { search: r.search || [], rips: r.rips || [] };
    albums.forEach((al, ai) => { lists['listen' + ai] = al.listen; });
    box.querySelectorAll('.ext-link').forEach((b) => (b.onclick = () => {
      Theme.play('accept'); api.openExternal(lists[b.dataset.kind][+b.dataset.i].url);
      if (b.dataset.kind === 'rips' && api.ripsWatch) { api.ripsWatch(gameArg(g)); toast('Cuando termine la descarga, la pongo en ' + g.title); }
    }));
  }
  // Música original importada (de Descargas o arrastrada): se ponen sus álbumes en el juego y se repinta la pestaña.
  function ripsDone(g, r) {
    if (!r.ok) { if (!r.timeout) toast(r.error); return; }
    g.soundtracks = [...r.albums, ...g.soundtracks.filter((a) => a.kind !== 'local')];
    toast(`Música de ${g.title} lista (${r.files} archivos)`);
    if (game === g && tab === 'musica') setTab('musica', true);
  }
  if (api.onRipsImported) api.onRipsImported((r) => { const g = (lib.games || []).find((x) => x.id === r.gameId); if (g) ripsDone(g, r); });
  {
    const tb = document.getElementById('tab-body');
    tb.addEventListener('dragover', (e) => { if (tab === 'musica' && api.ripsImport) { e.preventDefault(); tb.classList.add('drop-on'); } });
    tb.addEventListener('dragleave', () => tb.classList.remove('drop-on'));
    tb.addEventListener('drop', async (e) => {
      tb.classList.remove('drop-on');
      if (tab !== 'musica' || !api.ripsImport || !e.dataTransfer.files.length) return;
      e.preventDefault();
      const g = game;
      for (const f of e.dataTransfer.files) ripsDone(g, await api.ripsImport(f, gameArg(g)));
    });
  }
  // ---------- Personajes (IGDB) ----------
  async function wireChars(body, g) {
    const box = body.querySelector('.chars');
    if (!box) return;
    if (!api.igdbReady || !(await api.igdbReady())) { box.innerHTML = '<p class="empty">Los personajes salen de IGDB: pon tu Client ID y tu Client Secret en Ajustes → Cuentas.</p>'; return; }
    const r = await api.igdbCharacters(gameArg(g));
    if (game !== g || tab !== 'personajes' || !box.isConnected) return;
    if (!r.ok) { box.innerHTML = `<p class="empty">${esc(r.error)}</p>`; return; }
    if (!r.list.length) { box.innerHTML = '<p class="empty">IGDB no tiene personajes de este juego.</p>'; return; }
    box.innerHTML = `<div class="char-grid">${r.list.map((c, i) => `<figure class="char" data-nav data-i="${i}">
        ${c.image ? `<img src="${esc(c.image)}" alt="" loading="lazy">` : `<div class="char-none">${esc(c.name.charAt(0))}</div>`}
        <figcaption><b>${esc(c.name)}</b>${c.species || c.gender ? `<span>${esc([c.species, c.gender].filter(Boolean).join(' · '))}</span>` : ''}</figcaption></figure>`).join('')}</div>
      <p class="char-desc hint-small"></p><p class="hint-small">Personajes de IGDB.</p>`;
    box.querySelectorAll('.char img').forEach((im) => (im.onerror = () => { const d = document.createElement('div'); d.className = 'char-none'; d.textContent = im.closest('.char').querySelector('b').textContent.charAt(0); im.replaceWith(d); }));
    const desc = box.querySelector('.char-desc');
    const show = (el) => { const c = r.list[+el.dataset.i]; desc.textContent = c.description ? `${c.name}: ${c.description}` : ''; };
    box.querySelectorAll('.char').forEach((el) => {
      el.addEventListener('bs-focus', () => show(el)); el.addEventListener('mouseenter', () => show(el));
      el.onclick = () => { show(el); if (r.list[+el.dataset.i].image) openViewer(r.list.filter((c) => c.image).map((c) => ({ src: c.image.replace('t_cover_big', 't_cover_big_2x'), caption: c.name })), r.list.filter((c) => c.image).indexOf(r.list[+el.dataset.i])); };
    });
    if (!focused || !document.contains(focused)) focus(box.querySelector('[data-nav]'), true);
  }
  // ---------- Papel: guías y revistas ----------
  let ssReady = false;
  if (api.ssReady) api.ssReady().then((v) => { ssReady = v; }).catch(() => {});
  // Progreso de descargas (guías, revistas, manuales): un indicador pequeño en la barra de arriba, no un aviso encima.
  const dlMb = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0);
  let dlHide = 0;
  function dlChip(p) {
    let el = document.getElementById('dl-chip');
    if (!el) { el = document.createElement('span'); el.id = 'dl-chip'; const st = document.getElementById('status'); st.insertBefore(el, st.firstChild); }
    clearTimeout(dlHide);
    const pct = p.total ? Math.min(100, Math.floor(p.got * 100 / p.total)) : 0;
    el.innerHTML = `<i style="--p:${pct}%"></i><span>${p.done ? 'Listo' : '↓ ' + (p.total ? pct + ' % · ' : '')}${dlMb(p.got)}${p.total ? ' / ' + dlMb(p.total) : ''} MB${!p.done && p.falta ? ' · ' + esc(p.falta) : ''}</span>`;
    el.title = p.label || '';
    el.hidden = false;
    if (p.done) dlHide = setTimeout(() => { el.hidden = true; }, 2500);
  }
  if (api.onPapelProgress) api.onPapelProgress((t) => (typeof t === 'string' ? toast(t) : dlChip(t)));
  const papelCard = (d, kind, i) => `<figure class="papel-item" data-nav data-kind="${kind}" data-i="${i}">
      ${d.thumb ? `<img src="${esc(d.thumb)}" alt="" loading="lazy">` : '<div class="papel-pdf">PDF</div>'}
      <figcaption><b>${esc(d.title)}</b>${d.year ? `<span>${esc(d.year)}</span>` : ''}</figcaption></figure>`;
  async function wirePapel(body, g) {
    if (!api.papelFind) return;
    const r = await api.papelFind({ id: g.id, title: g.title, platform: g.platform });
    if (game !== g || tab !== 'papel') return;
    const box = body.querySelector('.papel');
    if (!box) return;
    if (!r.ok) { box.innerHTML = `<p class="empty">${esc(r.error)}</p>`; return; }
    const sec = (title, list, kind) => (list.length ? `<h3>${title}</h3><div class="papel-grid">${list.map((d, i) => papelCard(d, kind, i)).join('')}</div>` : '');
    const links = (title, list, kind) => `<h3>${title}</h3><div class="papel-links">${list.map((l, i) => `<button type="button" class="btn papel-link" data-nav data-kind="${kind}" data-i="${i}">${esc(l.name)} ↗</button>`).join('')}</div>`;
    box.innerHTML = `${sec('Tus PDF', r.local, 'local')}${sec('Guías', r.guides, 'guide')}${sec('Revistas', r.magazines, 'mag')}
      ${!r.local.length && !r.guides.length && !r.magazines.length ? `<p class="empty">${r.error ? esc(r.error) : 'No he encontrado guías ni revistas de este juego en Internet Archive.'}</p>` : ''}
      ${links('Buscar en otras webs', r.sites, 'site')}${links('Revistas de la consola en Internet Archive', r.magazineLinks, 'maglink')}
      <p class="hint-small">Tus PDF: mete guías y revistas en la carpeta «papel» de Relicario-datos o elige otra en Ajustes → Biblioteca. Salen aquí si el nombre del archivo lleva el título del juego.</p>`;
    box.querySelectorAll('.papel-item img').forEach((im) => (im.onerror = () => { const d = document.createElement('div'); d.className = 'papel-pdf'; d.textContent = 'PDF'; im.replaceWith(d); }));
    const lists = { local: r.local, guide: r.guides, mag: r.magazines, site: r.sites, maglink: r.magazineLinks };
    box.querySelectorAll('[data-kind]').forEach((el) => (el.onclick = async () => {
      const d = lists[el.dataset.kind][+el.dataset.i];
      Theme.play('accept');
      if (el.dataset.kind === 'site' || el.dataset.kind === 'maglink') { api.openExternal(d.url); return; }
      const aqui = () => game === g && tab === 'papel' && current() === 'detail';
      if (el.dataset.kind === 'local') { openPapel(d.url, d.title, aqui).catch(() => toast('No se ha podido abrir el PDF')); return; }
      if (el.classList.contains('busy')) return;
      el.classList.add('busy'); toast('Bajando «' + d.title + '». Puedes seguir usando la app.');
      const o = await api.papelOpen(d.id, { title: d.title, year: d.year, kind: el.dataset.kind, game: g.title, platform: g.platform });
      el.classList.remove('busy');
      if (!o.ok) { toast(o.error); if (/navegador/.test(o.error)) api.openExternal(d.page); return; }
      // Solo se abre si sigues en la pestaña Papel de ese juego; si no, se avisa.
      if (aqui()) openPapel(o.url, d.title, aqui).catch(() => toast('No se ha podido abrir el PDF'));
      else { if (window.RelicarioRevistas) window.RelicarioRevistas.reload(); toast('«' + d.title + '» ya está: lo tienes en Papel y en «Revistas y guías»'); }
    }));
    if (!focused || !document.contains(focused)) focus(box.querySelector('[data-nav]'), true);
  }
  async function pdfDoc(url) {
    if (!pdfjs) {
      pdfjs = await import('./vendor/pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
    }
    if (!pdfDocs.has(url)) pdfDocs.set(url, pdfjs.getDocument({ url, wasmUrl: PDF_WASM }).promise);
    return pdfDocs.get(url);
  }
  async function drawPdfPage(url, n, canvas, maxW, maxH) {
    const doc = await pdfDoc(url);
    const page = await doc.getPage(Math.min(n, doc.numPages));
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(maxW / base.width, maxH / base.height) * (window.devicePixelRatio || 1);
    const vp = page.getViewport({ scale });
    canvas.width = vp.width; canvas.height = vp.height;
    canvas.style.aspectRatio = `${vp.width} / ${vp.height}`;
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    return doc.numPages;
  }

  // ---------- Versiones (regiones, revisiones, relanzamientos) ----------
  let verIdx = 0;
  const version = () => (game && game.versions.length ? game.versions[verIdx] : null);
  // 3.12.1: la versión que dejas elegida en la ficha se recuerda, y su portada sale también en la estantería, en tu setup y al meter
  // el juego en la consola. Se guarda por su nombre completo (los números del catálogo pueden cambiar): usuario/versiones.json.
  let elegidas = {};
  (async () => { try { const d = await api.storeGet('versiones'); if (d && d.juegos) { elegidas = { ...d.juegos, ...elegidas }; for (const id of Object.keys(d.juegos)) { const g = lib && gameById(id); if (g) emit('caja', g); } } } catch (e) { /* sin datos */ } })();
  let elegidasT = 0;
  function recuerda(g, v) {
    if (v === g.versions[Math.max(0, g.versions.findIndex((x) => x.preferred))]) delete elegidas[g.id]; else elegidas[g.id] = v.name || v.id;
    clearTimeout(elegidasT); elegidasT = setTimeout(() => { Promise.resolve(api.storeSet('versiones', { juegos: elegidas })).catch(() => {}); emit('caja', g); }, 350);
  }
  const elegida = (g) => { const n = g && elegidas[g.id]; return (n && (g.versions || []).find((v) => (v.name || v.id) === n)) || null; };
  function portada(g) { const av = artVersion(g, elegida(g)); return (av && av.cover) || g.cover || (g.art.find((a) => a.type === 'box_front') || {}).src || ''; }
  const versionLabel = (v) => [v.region, v.flags].filter(Boolean).join(' ');
  // Versión de la que sacar el arte: la elegida si tiene; si no (p. ej. "USA (LodgeNet)"), otra de la misma región que sí
  // tenga carátula; si tampoco, ninguna (se usa la del juego). Así una versión americana no enseña la caja europea.
  function artVersion(g, v) {
    if (!v) return null;
    if (v.cover || v.art.length) return v;
    const same = g.versions.filter((o) => o !== v && o.cover && o.region && o.region === v.region);
    return same.find((o) => o.title === v.title) || same[0] || null;
  }
  const ytIdOf = (u) => (String(u).match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([\w-]{11})/) || [])[1];
  // Debajo de la carátula, solo el logo del juego (el de la versión si tiene), centrado bajo la caja.
  const logoStrip = (logo) => (logo ? `<div class="dc-logo"><img class="dc-logo-img" src="${esc(logo)}" alt=""></div>` : '');
  // La carátula de la ficha ocupa todo su hueco aunque la imagen sea pequeña (se amplía manteniendo su forma);
  // el logo va debajo con el mismo ancho que la carátula.
  function fitDetailCover(tries = 0) {
    const ci = $('#detail-cover .dc-cover'), box = $('#detail-cover .dc-main');
    if (!ci || !box || !ci.naturalWidth) return;
    const r = ci.naturalWidth / ci.naturalHeight, det = box.closest('.detail');
    if (det && det.classList.contains('wide-cover') !== r > 1.1) { det.classList.toggle('wide-cover', r > 1.1); requestAnimationFrame(() => fitDetailCover(tries + 1)); return; }
    const bw = box.clientWidth, bh = box.clientHeight;
    if ((!bw || !bh) && tries < 30) { requestAnimationFrame(() => fitDetailCover(tries + 1)); return; }
    // Con la caja girada asoma el lomo: se deja un poco de margen para que no se salga del hueco.
    const w = Math.min(bw * 0.9, bh * r * 0.96);
    ci.style.width = Math.round(w) + 'px'; ci.style.height = Math.round(w / r) + 'px';
    const b3 = $('#detail-cover .box3d');
    if (b3) {
      // 0.28.13: si hay lomo de verdad, el grosor sale de su proporción (cajas japonesas verticales, apaisadas…)
      const h = w / r, d = Math.max(6, b3.dataset.dh ? h * +b3.dataset.dh : b3.dataset.dw ? w * +b3.dataset.dw : h * boxDepth(b3.dataset.plat));
      b3.style.setProperty('--bw', w + 'px'); b3.style.setProperty('--bh', h + 'px'); b3.style.setProperty('--bd', d + 'px');
    }
    const lg = $('#detail-cover .dc-logo');
    if (lg) lg.style.width = Math.round(Math.max(w, bw * 0.6)) + 'px';
  }
  addEventListener('resize', () => fitDetailCover());

  // ---------- Caja 3D en la ficha ----------
  // La carátula es la cara de una caja con grosor, un poco girada para que se vea el lomo. Con el stick derecho
  // (o arrastrando con el ratón) se gira; al soltar vuelve sola a su sitio. Lomo y contraportada salen del arte del
  // juego (box_spine, box_back) y, si no hay, se pintan con el color del juego.
  // Grosor de la caja respecto a su alto, según el tipo de caja de cada consola.
  const BOX_DEPTH = { nes: 0.19, famicom: 0.17, snes: 0.19, sfc: 0.19, n64: 0.2, md: 0.13, megadrive: 0.13, gb: 0.22, gbc: 0.22, gba: 0.22,
    ps1: 0.08, psx: 0.08, saturn: 0.09, dc: 0.1, ps2: 0.075, gc: 0.075, wii: 0.075, ps3: 0.08, ps4: 0.08, x360: 0.075, xbox: 0.075,
    nds: 0.11, '3ds': 0.11, switch: 0.065, neogeo: 0.177 };
  // 3.11.1: trasera, lomo y caja desplegada de la misma edición que la portada. ScreenScraper da primero las occidentales, y una
  // portada japonesa salía con el lomo americano («46 Okunen Monogatari» con el de «E.V.O.»).
  // «ed» de cada imagen: jp, us, eu…, puesto al bajarla; sin él no se sabe, y con una portada japonesa no se usa.
  const deSkraper = (s) => /_sk_/.test(s || '');
  const editionOf = (r) => { r = String(r || ''); return /japan/i.test(r) ? (/usa|europe/i.test(r) ? '' : 'jp') : !r || /world|korea|taiwan|china|asia/i.test(r) ? '' : /usa|canada/i.test(r) ? (/[,/]/.test(r) ? '' : 'us') : 'eu'; };
  function boxArt(g, v, av, cover) {
    const art = [...((av && av.art) || []), ...(g.art || [])];
    // Skraper elige portada, trasera y lomo con el mismo orden de regiones: entre ellas van a juego, aunque no se sepa cuál es.
    const sk = deSkraper(cover), own = (av && av.cover === cover && av) || (g.versions || []).find((x) => x.cover === cover) || g, ed = sk ? '' : editionOf(own.region);
    const ok = (a) => !ed || (ed === 'jp' ? a.ed === 'jp' : a.ed !== 'jp' && a.ed !== 'asia'), out = { ed, eds: {} };
    for (const k of ['back', 'spine', 'full']) {
      const l = art.filter((a) => a.type === 'box_' + k && ok(a)), a = (ed && l.find((x) => x.ed === ed)) || (sk && l.find((x) => deSkraper(x.src))) || l[0];
      out[k] = a ? a.src : ''; out.eds[k] = a ? a.ed || (sk && deSkraper(a.src) ? 'juego' : '') : '';
    }
    // 3.12.1: falta alguna, o se sabe la edición y la que hay es prestada (la americana en la europea, o al revés).
    out.pide = !out.back || !out.spine || (!!ed && (out.eds.back !== ed || out.eds.spine !== ed));
    return out;
  }
  const boxDepth = (plat) => BOX_DEPTH[plat] || 0.09;
  function box3dHtml(g, v, av, cover) {
    const bx = boxArt(g, v, av, cover), { back, spine } = bx, full = !back || !spine ? bx.full : '';
    const p = platformOf(g), title = (v && v.title) || g.title;
    return `<div class="box3d" data-plat="${esc(g.platform)}"${full ? ` data-full="${esc(full)}"` : ''} style="--box-color:${esc(p.color || '#333')}"><div class="box3d-rot">
      <div class="b3-face b3-front"><img class="dc-cover" src="${esc(cover)}" alt=""></div>
      <div class="b3-face b3-back">${back ? `<img src="${esc(back)}" alt="">` : `<div class="b3-blank" style="background-image:url('${esc(cover)}')"></div>${logoOf(g) ? `<img class="b3-back-logo" src="${esc(logoOf(g))}" alt="">` : `<b class="b3-back-title">${esc(title)}</b>`}`}</div>
      <div class="b3-face b3-spine">${spine ? `<img src="${esc(spine)}" alt="">` : `<div class="b3-spine-gen">${p.logo ? `<img class="b3-spine-logo" src="${esc(p.logo)}" alt="">` : ''}<span>${esc(title)}</span></div>`}</div>
      <div class="b3-face b3-side"></div><div class="b3-face b3-top"></div><div class="b3-face b3-bottom"></div>
    </div></div>`;
  }
  // Caja desplegada (la «texture» de Skraper: contraportada | lomo | portada en una sola imagen). Si el juego no trae
  // contraportada o lomo sueltos, se recortan de ahí. El ancho de cada cara sale de la proporción de la portada.
  const PLASTIC = ['ps2', 'gc', 'ps3', 'ps4', 'x360', 'wii', 'switch', 'nds', '3ds', 'dc', 'ps1', 'neogeo', 'md', 'xbox'];
  function tintBoxEdges(cover) {
    const box = $('#detail-cover .box3d');
    if (!box || PLASTIC.includes(box.dataset.plat)) return;
    const im = new Image();
    im.onload = () => {
      if (!box.isConnected) return;
      let c = null;
      try {
        const N = 48, cv = document.createElement('canvas'); cv.width = cv.height = N;
        const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, N, N);
        const d = x.getImageData(0, 0, N, N).data, k = 3;
        const avg = (x0, y0, x1, y1) => { let r = 0, g = 0, b = 0, n = 0; for (let y = y0; y < y1; y++) for (let xx = x0; xx < x1; xx++) { const i = (y * N + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return `rgb(${r / n | 0},${g / n | 0},${b / n | 0})`; };
        c = { top: avg(0, 0, N, k), bottom: avg(0, N - k, N, N), left: avg(0, 0, k, N), right: avg(N - k, 0, N, N) };
      } catch (e) { c = null; }
      const black = '#0b0b0b';
      for (const [side, val] of Object.entries(c || { top: black, bottom: black, left: black, right: black })) box.style.setProperty('--e-' + side, val);
      box.classList.add('edge-tinted');
    };
    im.src = cover;
  }
  function fillBoxFromFull(cover) {
    const box = $('#detail-cover .box3d[data-full]');
    if (!box) return;
    const url = box.dataset.full, fi = new Image(), ci = new Image();
    let n = 0;
    const done = () => {
      if (++n < 2 || !box.isConnected || !fi.naturalWidth || !ci.naturalWidth) return;
      const W = fi.naturalWidth, H = fi.naturalHeight, fw = H * ci.naturalWidth / ci.naturalHeight, sw = W - 2 * fw;
      const bg = `url("${url}")`;
      // 0.28.11: caja apaisada (N64…): Skraper la despliega girada. Dorso (girado a la izquierda) | lomo | portada
      // (girada a la derecha), todo a lo alto. El lomo va en la cara de arriba.
      const cr = ci.naturalWidth / ci.naturalHeight, rw = H / cr, rs = W - 2 * rw;
      if (cr > 1.1 && W > H && rs > rw * 0.02 && rs < rw * 0.5) {
        const backF = box.querySelector('.b3-back'), topF = box.querySelector('.b3-top');
        if (backF && !backF.querySelector(':scope > img:not(.b3-back-logo)')) {
          backF.innerHTML = `<div class="b3-full b3-rotin b3-rot-cw" style="background-image:${esc(bg)};background-size:${(W / rw * 100).toFixed(3)}% 100%;background-position:0 0"></div>`;
        }
        if (topF && !topF.querySelector(':scope > img, :scope > div')) {
          box.dataset.dw = Math.max(0.05, Math.min(0.5, rs / H)).toFixed(4); fitDetailCover();
          topF.innerHTML = `<div class="b3-full b3-rotin b3-rot-ccw b3-rotin-top" style="background-image:${esc(bg)};background-size:${(W / rs * 100).toFixed(3)}% 100%;background-position:${(rw / (W - rs) * 100).toFixed(3)}% 0"></div>`;
          box.classList.add('has-top-spine');
        }
        return;
      }
      if (W < H || sw < fw * 0.02 || sw > fw * 0.5) return; // no es una caja desplegada con la forma esperada
      const backF = box.querySelector('.b3-back'), spineF = box.querySelector('.b3-spine');
      if (backF && !backF.querySelector(':scope > img:not(.b3-back-logo)')) {
        backF.innerHTML = `<div class="b3-full" style="background-image:${esc(bg)};background-size:${(W / fw * 100).toFixed(3)}% 100%;background-position:0 0"></div>`;
      }
      if (spineF && !spineF.querySelector(':scope > img')) {
        box.dataset.dh = Math.max(0.05, Math.min(0.5, sw / H)).toFixed(4); fitDetailCover();
        spineF.innerHTML = `<div class="b3-full" style="background-image:${esc(bg)};background-size:${(W / sw * 100).toFixed(3)}% 100%;background-position:${(fw / (W - sw) * 100).toFixed(3)}% 0"></div>`;
      }
    };
    fi.onload = fi.onerror = ci.onload = ci.onerror = done;
    fi.src = url; ci.src = cover;
  }
  const REST = { y: 24, x: -3 }, REST_SIDE = REST, REST_TOP = { y: 14, x: -20 }; // con el lomo arriba se mira un poco desde arriba
  let boxRot = { ...REST }, boxIdle = 0, boxDrag = null;
  let boxHold = null; // 1.8.0: postura fija pedida desde fuera (ficha «Caja física»: Lomo, Trasera…); null = vuelve a reposo
  function boxLoop(t) {
    const rot = current() === 'detail' && $('#detail-cover .box3d-rot');
    if (rot) {
      const s = Input.rightStick ? Input.rightStick() : { x: 0, y: 0 };
      if (s.x || s.y) { boxHold = null; boxRot.y += s.x * 3.2; boxRot.x = Math.max(-35, Math.min(35, boxRot.x - s.y * 2.2)); boxIdle = t; if (Saver && Saver.arm) Saver.arm(); }
      else if (!boxDrag && (boxHold || t - boxIdle > 1600)) {
        const REST = boxHold || (rot.parentElement.classList.contains('has-top-spine') ? REST_TOP : REST_SIDE); // 0.28.11
        // Vuelve a la postura de reposo por el camino corto.
        let dy = ((REST.y - boxRot.y) % 360 + 540) % 360 - 180;
        boxRot.y += dy * 0.08; boxRot.x += (REST.x - boxRot.x) * 0.08;
      }
      rot.style.transform = `rotateX(${boxRot.x.toFixed(2)}deg) rotateY(${boxRot.y.toFixed(2)}deg)`;
    }
    requestAnimationFrame(boxLoop);
  }
  requestAnimationFrame(boxLoop);
  addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('.box3d');
    if (b) boxDrag = { x: e.clientX, y: e.clientY, ry: boxRot.y, rx: boxRot.x, moved: false };
  });
  addEventListener('pointermove', (e) => {
    if (!boxDrag) return;
    const dx = e.clientX - boxDrag.x, dy = e.clientY - boxDrag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) boxDrag.moved = true;
    boxHold = null; boxRot.y = boxDrag.ry + dx * 0.5; boxRot.x = Math.max(-35, Math.min(35, boxDrag.rx - dy * 0.3)); boxIdle = performance.now();
  });
  addEventListener('pointerup', () => { if (boxDrag && boxDrag.moved) addEventListener('click', (e) => e.stopPropagation(), { capture: true, once: true }); boxDrag = null; });

  // Contraportada y lomo: si el juego no los trae y hay claves de desarrollador de ScreenScraper, se piden una vez.
  // 3.12.1: las de la edición de la portada (japonesa, europea o americana), una vez por juego y edición, y solo del juego que abres.
  const boxAsked = new Map();
  function traeCaras(g, bx) {
    const ed = bx.ed || '', key = g.id + '-' + ed;
    if (!boxAsked.has(key)) boxAsked.set(key, (async () => {
      // 2.21.3: si pusiste las claves de ScreenScraper con la app abierta, se vuelve a mirar (antes hacía falta reiniciar).
      if (!ssReady && api.ssReady) ssReady = await api.ssReady().catch(() => false);
      if (!ssReady || !api.ssBox) { boxAsked.delete(key); return null; }
      const r = await api.ssBox({ id: g.id, title: g.title, platform: g.platform, year: g.year, ssId: g.ssId, ed, falta: ['back', 'spine'].filter((k) => !bx[k]) });
      if (!r || !r.ok) return null;
      const art = (g.art = g.art || []), eds = r.eds || {}; let n = 0;
      for (const k of ['back', 'spine']) if (r[k] && !art.some((a) => a.src === r[k])) { art.push({ type: 'box_' + k, src: r[k], label: (r.de || {})[k] || 'ScreenScraper', ...(eds[k] ? { ed: eds[k] } : {}) }); n++; }
      if (n) emit('caja', g);
      return r;
    })().catch(() => null));
    return boxAsked.get(key);
  }
  async function loadBoxFaces(g) {
    const v = version(), caras = () => { const av = artVersion(g, v); return boxArt(g, v, av, (av && av.cover) || g.cover); }, bx = caras();
    if (!bx.pide || boxAsked.has(g.id + '-' + bx.ed)) return;
    await new Promise((ok) => setTimeout(ok, 500)); // al pasar versiones deprisa no se pide nada
    if (game !== g || version() !== v || !(await traeCaras(g, bx))) return;
    const x = caras(); if ((x.back !== bx.back || x.spine !== bx.spine || x.full !== bx.full) && game === g && version() === v && current() === 'detail') paintVersion();
  }
  function paintVersion() {
    const g = game, v = version(), av = artVersion(g, v);
    const cover = (av && av.cover) || g.cover;
    const borrowed = v && !v.cover && cover;
    const from = av && av !== v ? versionLabel(av) || av.name : 'la versión principal';
    Theme.tint(cover, platformOf(g).color);
    // 0.28.8: sin dorso, lomo ni caja desplegada, pero con la caja 3D ya hecha (la «box3d» de Skraper): se enseña esa.
    const fArt = [...((av && av.art) || []), ...(g.art || [])], has = (t) => fArt.some((a) => a.type === t);
    const render3d = cover && !has('box_back') && !has('box_spine') && !has('box_full') ? (fArt.find((a) => a.type === 'box_3d') || {}).src : '';
    $('#detail-cover').innerHTML = `<div class="dc-main">${render3d ? `<img class="dc-cover dc-render3d" src="${esc(render3d)}" alt="">` : cover ? box3dHtml(g, v, av, cover) : coverHtml('', (v && v.title) || g.title, (v && v.logo) || logoOf(g), platformOf(g))}</div>`
      + (borrowed && g.versions.length > 1 ? `<p class="cover-note">Sin carátula propia: se muestra la de ${esc(from)}</p>` : '')
      ;
    if (cover) fillBoxFromFull(cover);
    // 0.28.10: si el lomo que trae Skraper es apaisado (texto en horizontal), se gira para que quepa en el canto.
    // 0.28.12: los cantos sin imagen toman el color del borde de la portada que tienen al lado (cajas de cartón).
    if (cover) tintBoxEdges(cover);
    // En las cajas apaisadas (N64…) ese lomo es el canto largo: va en la cara de arriba, sin girar.
    const spImg = $('#detail-cover .b3-spine > img');
    if (spImg) {
      const ciw = new Image(); ciw.src = cover;
      const chk = () => {
        if (!spImg.naturalWidth || !ciw.naturalWidth || !spImg.isConnected) return;
        const sw = spImg.naturalWidth, sh = spImg.naturalHeight, landscapeSpine = sw > sh * 1.2, wide = ciw.naturalWidth > ciw.naturalHeight * 1.1;
        const box = spImg.closest('.box3d'), clamp = (v) => Math.max(0.05, Math.min(0.5, v)).toFixed(4);
        if (landscapeSpine && wide) {
          const top = box && box.querySelector('.b3-top');
          if (top) { top.innerHTML = `<img class="b3-topimg" src="${esc(spImg.src)}" alt="">`; box.classList.add('has-top-spine'); spImg.remove(); box.dataset.dw = clamp(sh / sw); }
        } else if (landscapeSpine) { spImg.classList.add('b3-rot'); if (box) box.dataset.dh = clamp(sh / sw); }
        else if (box) box.dataset.dh = clamp(sw / sh);
        fitDetailCover();
      };
      spImg.addEventListener('load', chk); ciw.addEventListener('load', chk); if (spImg.complete && ciw.complete) chk();
    }
    loadBoxFaces(g);
    const ci = $('#detail-cover .dc-cover');
    if (ci) {
      ci.dataset.nav = ''; ci.onclick = () => openArtViewer(cover);
      if (ci.complete && ci.naturalWidth) fitDetailCover(); else ci.addEventListener('load', () => fitDetailCover(), { once: true });
    }
    $('#detail-title').textContent = (v && v.title) || g.title;
    const vb = $('#detail-version');
    vb.hidden = g.versions.length < 2;
    if (!vb.hidden) vb.innerHTML = `<span class="ver-label">Versión</span><b>${esc(versionLabel(v) || v.name)}</b><span class="ver-count">${verIdx + 1} / ${g.versions.length}</span>`;
  }
  function stepVersion(d) {
    if (!game || game.versions.length < 2) return false;
    verIdx = (verIdx + d + game.versions.length) % game.versions.length;
    recuerda(game, version()); paintVersion(); Theme.play('move');
    if (['info', 'arte'].includes(tab)) setTab(tab, true);
    emit('version', version(), game);
    return true;
  }

  function openGame(g, versionId) {
    game = g; tab = 'info'; manualPage = 0; manualCount = g.manualPages.length;
    boxRot = config.ui.reduceMotion ? { ...REST } : { y: REST.y + 50, x: REST.x }; boxIdle = 0; boxHold = null; // entra girando hasta su postura
    verIdx = Math.max(0, g.versions.findIndex((v) => v.preferred));
    const elg = elegida(g); if (elg) verIdx = g.versions.indexOf(elg);
    if (versionId) { const vi = g.versions.findIndex((v) => v.id === versionId); if (vi >= 0) verIdx = vi; }
    $('#detail-kicker').textContent = [platformOf(g).name, g.year, g.developer].filter(Boolean).join(' · ');
    paintVersion();
    $('#detail-version').onclick = () => stepVersion(1);
    TABS = tabsFor(g);
    $('#tabs').innerHTML = TABS.map(([id, label]) => `<button type="button" data-tab="${id}">${label}</button>`).join('');
    $('#tabs').querySelectorAll('button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
    const bd = backdropOf(g, true);
    setBackground((bd.src === backdropOf(g).src ? 'g-' : 'gd-') + g.id, bd.src, platformOf(g).color, bd.kind);
    // Si ese arte no se puede cargar (p. ej. una captura que no existe), de fondo va su portada desenfocada.
    if (bd.src && g.cover && bd.src !== g.cover) {
      const im = new Image();
      im.onerror = () => { if (game === g && current() === 'detail') setBackground('gc-' + g.id, g.cover, platformOf(g).color, 'cover'); };
      im.src = bd.src;
    }
    push('detail');
    setTab('info', true);
    emit('game-open', g);
    if (elg && !versionId) emit('version', version(), g); // lo demás de la ficha (notas, Jugar…) también va con ella
  }

  function setTab(id, instant) {
    stopTrailer();
    if (id === 'trailer') stopBgTrailer(true);
    else if (game && current() === 'detail') ensureBgTrailer(game);
    tab = id;
    $('#tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
    const body = $('#tab-body');
    body.innerHTML = renderTab(id);
    body.dataset.tab = id;
    body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap');
    wireTab(id);
    // Los créditos de Info no se enfocan solos: ◀ ▶ siguen cambiando de pestaña y ▼ baja a ellos.
    const first = body.querySelector('[data-nav]:not(.credit)');
    focus(first, true);
    if (!instant) Theme.play('move');
    renderHints();
    emit('tab', id, game);
  }

  // 1.4: horas de Steam en la ficha («12 h · última vez marzo de 2024»)
  function steamHours(st) {
    const m = +st.minutes || 0;
    if (!m) return 'Sin jugar';
    const t = m < 60 ? `${m} min` : `${Math.round(m / 6) / 10} h`.replace('.', ',');
    return st.last ? `${t} · última vez ${new Date(st.last * 1000).toLocaleDateString('es', { month: 'long', year: 'numeric' })}` : t;
  }
  function renderTab(id) {
    const g = game;
    if (id === 'info') {
      const f = (label, v) => (v ? `<div><dt>${label}</dt><dd>${esc(v)}</dd></div>` : '');
      const v = version();
      return `${g.description ? `<p class="info-text">${esc(g.description)}</p>` : '<p class="info-text empty">Todavía no hay descripción de este juego.</p>'}
        ${creditsHtml(g)}${sagaHtml(g)}
        <dl class="info-meta">${f('Año', g.year)}${f('Desarrolla', g.developer)}${f('Distribuye', g.publisher)}${f('Género', g.genre)}${f('Jugadores', g.players)}${f('Región', v ? v.region : g.region)}${v ? f('Idiomas', v.languages) + f('Código', v.serial) : ''}${f('Consola', platformOf(g).name)}${g.steam ? f('Jugado en Steam', steamHours(g.steam)) : ''}</dl>
        ${v && g.versions.length > 1 ? `<p class="ver-name">${esc(v.name)}</p>` : ''}`;
    }
    if (id === 'arte') {
      const art = artOf(g);
      if (!art.length) return '<p class="empty">Todavía no hay arte de este juego.</p>';
      return `<div class="art-grid">${art.map((a, i) => `
        <figure class="art-item" data-nav data-i="${i}" data-type="${esc(a.type)}">
          ${a.type === 'video' ? '<div class="art-video">▶</div>' : `<img src="${esc(a.src)}" alt="" loading="lazy">`}
          <figcaption><b>${esc(a.type === 'video' ? 'Vídeo' : ART_LABELS[a.type] || a.type)}</b>${a.label ? `<span>${esc(a.label)}</span>` : ''}</figcaption>
        </figure>`).join('')}</div>`;
    }
    if (id === 'manual') {
      if (!g.manualPages.length && !g.manualUrl) return `<div class="manual-none"><p class="empty">Todavía no hay manual de este juego.</p>
        ${ssReady ? '<button type="button" class="btn ss-manual" data-nav>Buscar el manual en ScreenScraper</button>'
          : '<p class="hint-small">Con tus claves de desarrollador de ScreenScraper (Ajustes → Cuentas) se podrá bajar desde aquí.</p>'}</div>`;
      return `<div class="manual">
        <div class="manual-page" data-nav style="--page-r:${manualRatio}">${g.manualPages.length ? `<img src="${esc(g.manualPages[manualPage])}" alt="">` : '<canvas></canvas>'}</div>
        <div class="manual-info"><b class="manual-count">Página ${manualPage + 1}${manualCount ? ` de ${manualCount}` : ''}</b><span>▲ ▼ para pasar página · A para ampliar</span></div></div>`;
    }
    if (id === 'musica') {
      const albums = albumsOf(g);
      const ytBtn = `<button class="btn ost-yt" data-nav>▶ Buscar la banda sonora en YouTube</button>`;
      const mine = mineHtml(g);
      if (!albums.length) return `${mine}${mine ? '' : `<p class="empty">Todavía no hay banda sonora de este juego. Si tienes los archivos (mp3, flac, ogg… o de consola: SPC, NSF, GBS, VGM),
        ponlos en <b>Relicario-datos/bandas-sonoras/${esc(g.platform)}/${esc(g.title)}/</b> y aparecerán aquí.</p>`}${ytBtn}<div class="ost-live"></div>`;
      const cur = Music.current();
      return `${mine}${cur && cur.source === 'ost' ? '<button class="btn back-mine" data-nav data-act="mine">Volver a mi música</button>' : ''}
        ${albums.map((al, ai) => `
        <section class="album">
          <header class="album-head">${al.cover ? `<img src="${esc(al.cover)}" alt="">` : ''}<div><b>${esc(al.title)}</b>
            <span>${esc([al.composers, al.date, al.catalog, al.source].filter(Boolean).join(' · '))}</span></div></header>
          <ol class="tracks">${al.tracks.map((t, ti) => {
            const ok = t.url && PLAYABLE.test(t.src || t.url);
            const why = !t.url ? 'sin audio' : !ok ? 'formato de consola, aún no compatible' : '';
            return `<li class="track${ok ? '' : ' unavailable'}" ${ok ? 'data-nav' : ''} data-a="${ai}" data-t="${ti}">
              <span class="track-n">${t.disc > 1 ? t.disc + '-' : ''}${t.track || ti + 1}</span><span class="track-title">${esc(t.title)}</span>
              <span class="track-extra">${why || fmtDur(t.duration)}</span></li>`;
          }).join('')}</ol>
        </section>`).join('')}${ytBtn}<div class="ost-live"></div>`;
    }
    if (id === 'trailer') {
      return `<div class="trailer">
        ${g.video ? `<video src="${esc(g.video)}" controls preload="metadata" data-nav></video>
          <div class="trailer-seek" title="Pulsa en cualquier punto para ir ahí"><span class="ts-cur">0:00</span><div class="ts-track"><i class="ts-fill"></i><b class="ts-knob"></b><em class="ts-tip"></em></div><span class="ts-dur">0:00</span></div>` : ''}
        ${g.trailers.length ? `<div class="trailer-list">${g.trailers.map((t, i) => `<button class="btn trailer-btn" data-nav data-i="${i}">▶ ${esc(t.title || 'Tráiler')}</button>`).join('')}</div>
          <span class="trailer-hint">Los tráilers de YouTube se abren a pantalla completa; B o Esc para volver.</span>` : ''}</div>`;
    }
    if (id === 'personajes') return '<div class="chars"><p class="empty">Buscando personajes…</p></div>';
    if (id === 'papel') return '<div class="papel"><p class="empty papel-wait">Buscando guías y revistas…</p></div>';
    const et = ext.tabs.find((t) => t.id === id);
    if (et) { try { return et.render(g) || ''; } catch (e) { console.error(e); return ''; } }
    return '';
  }

  // Al ver un tráiler con sonido, tu música y el ambiente se apagan; al pararlo, vuelven.
  // 1.0.2: al salir de la ficha se para su vídeo; al cerrar el visor, el del visor.
  function stopVideosOutside(name) {
    if (name !== 'detail') { const v = $('#tab-body video'); if (v && !v.paused) { v.pause(); Music.duck(false); Ambient.duck(false); } }
    if (name !== 'viewer') { const v = $('.viewer video'); if (v) { v.pause(); v.remove(); } }
  }
  function stopTrailer() {
    const v = $('#tab-body video');
    if (v && !v.paused) v.pause();
    Music.duck(false); Ambient.duck(false);
  }

  // 1.16.4 (Juanjo): barra grande bajo el vídeo de la ficha; pulsando (o arrastrando) en cualquier punto, el vídeo va ahí.
  function wireTrailerSeek(bar, v) {
    if (!bar) return;
    const track = bar.querySelector('.ts-track'), fill = bar.querySelector('.ts-fill'), knob = bar.querySelector('.ts-knob'), tip = bar.querySelector('.ts-tip');
    const mmss = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
    const frac = (e) => { const r = track.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width || 1))); };
    const paint = () => {
      const d = v.duration, p = d > 0 && isFinite(d) ? v.currentTime / d : 0;
      fill.style.width = knob.style.left = (p * 100).toFixed(2) + '%';
      bar.querySelector('.ts-cur').textContent = mmss(v.currentTime);
      bar.querySelector('.ts-dur').textContent = d > 0 && isFinite(d) ? mmss(d) : '0:00';
    };
    const seek = (e) => { const d = v.duration; if (d > 0 && isFinite(d)) { v.currentTime = frac(e) * d; paint(); } };
    v.addEventListener('timeupdate', paint); v.addEventListener('loadedmetadata', paint); v.addEventListener('seeked', paint);
    let drag = false;
    track.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); drag = true; track.setPointerCapture(e.pointerId); bar.classList.add('drag'); seek(e); });
    track.addEventListener('pointermove', (e) => {
      const d = v.duration;
      if (d > 0 && isFinite(d)) { const f = frac(e); tip.textContent = mmss(f * d); tip.style.left = (f * 100).toFixed(2) + '%'; }
      if (drag) seek(e);
    });
    const end = () => { drag = false; bar.classList.remove('drag'); };
    track.addEventListener('pointerup', end); track.addEventListener('pointercancel', end);
    bar.addEventListener('click', (e) => e.stopPropagation());
    paint();
  }

  function wireTab(id) {
    const body = $('#tab-body');
    body.querySelectorAll('[data-entity]').forEach((el) => (el.onclick = () => { Theme.play('accept'); openEntity(ents.get(el.dataset.entity)); }));
    body.querySelectorAll('[data-saga]').forEach((el) => (el.onclick = () => { Theme.play('accept'); openSaga(sagas().byKey.get(el.dataset.saga)); }));
    if (id === 'arte') {
      const art = artOf(game);
      body.querySelectorAll('.art-item').forEach((el) => (el.onclick = () => openViewer(art.map((a) => ({
        src: a.src, video: a.type === 'video', pixel: ['screenshot', 'title_screen'].includes(a.type), caption: [a.type === 'video' ? 'Vídeo' : ART_LABELS[a.type] || a.type, a.label].filter(Boolean).join(' · '),
      })), +el.dataset.i)));
    }
    if (id === 'papel') wirePapel(body, game);
    if (id === 'musica') wireOstLive(body, game);
    if (id === 'personajes') wireChars(body, game);
    if (id === 'manual') {
      const b = body.querySelector('.ss-manual');
      if (b) b.onclick = async () => {
        const g = game;
        Theme.play('accept'); b.disabled = true; b.textContent = 'Buscando el manual…';
        const r = await api.ssManual({ id: g.id, title: g.title, platform: g.platform, ssId: g.ssId });
        if (!r.ok) { toast(r.error); b.disabled = false; b.textContent = 'Buscar el manual en ScreenScraper'; return; }
        g.manualUrl = r.url; manualPage = 0; manualCount = 0;
        if (game === g && tab === 'manual') setTab('manual', true);
        toast('Manual guardado');
      };
      const pg = body.querySelector('.manual-page');
      if (pg) pg.onclick = () => { const g = game; openManual(g, () => Array.from({ length: manualCount || 1 }, (_, i) => (
        game.manualPages.length ? { src: game.manualPages[i], caption: `Manual · página ${i + 1}` }
          : { pdf: game.manualUrl, page: i + 1, caption: `Manual · página ${i + 1}` })), manualPage, () => game === g && tab === 'manual' && current() === 'detail'); };
      // Proporción de la página, para que Pestañas laterales la enseñe entera y sin franjas.
      const setRatio = (w, h) => { if (w && h && pg.isConnected) { manualRatio = +(w / h).toFixed(4); pg.style.setProperty('--page-r', manualRatio); } };
      const im = body.querySelector('.manual-page img');
      if (im) { im.onload = () => setRatio(im.naturalWidth, im.naturalHeight); if (im.complete) im.onload(); }
      const cv = body.querySelector('.manual-page canvas');
      if (cv) {
        const g = game, p = manualPage;
        const box = document.documentElement.classList.contains('ficha-pestanas') ? pg.parentElement : pg;
        drawPdfPage(g.manualUrl, p + 1, cv, box.clientWidth || 600, box.clientHeight || 800).then((n) => {
          if (game !== g) return;
          setRatio(cv.width, cv.height);
          if (manualCount !== n) { manualCount = n; const c = body.querySelector('.manual-count'); if (c) c.textContent = `Página ${p + 1} de ${n}`; }
        }).catch(() => { pg.innerHTML = '<p class="empty">No se ha podido abrir el PDF del manual.</p>'; });
      }
    }
    if (id === 'trailer') {
      const v = body.querySelector('video');
      if (v) {
        v.onplay = () => { stopBgTrailer(true); Music.duck(true); Ambient.duck(true); };
        v.onpause = v.onended = () => { Music.duck(false); Ambient.duck(false); };
        v.onclick = (e) => { e.preventDefault(); v.paused ? v.play() : v.pause(); };
        wireTrailerSeek(body.querySelector('.trailer-seek'), v);
      }
      body.querySelectorAll('.trailer-btn').forEach((b) => (b.onclick = async () => {
        const t = game.trailers[+b.dataset.i];
        Music.duck(true); Ambient.duck(true); stopBgTrailer(true);
        await api.openTrailer(t.url);
        Music.duck(false); Ambient.duck(false);
      }));
    }
    const et = ext.tabs.find((t) => t.id === id);
    if (et && et.wire) { try { et.wire(body, game); } catch (e) { console.error(e); } }
    if (id === 'musica') {
      const albums = albumsOf(game);
      body.querySelectorAll('.ost-yt').forEach((b) => (b.onclick = () => {
        Theme.play('accept');
        api.openTrailer('https://www.youtube.com/results?search_query=' + encodeURIComponent(`${game.title} ${platformOf(game).name || ''} OST`));
      }));
      wireMine(body, game);
      body.querySelectorAll('.track[data-nav]:not(.mine-track)').forEach((el) => (el.onclick = () => {
        const al = albums[+el.dataset.a];
        const playable = al.tracks.filter((t) => t.url && PLAYABLE.test(t.src || t.url)).map((t) => ({ title: t.title, url: t.url, sub: t.sub || 0 }));
        const t = al.tracks[+el.dataset.t];
        Music.playSoundtrack(playable, playable.findIndex((p) => p.url === t.url && p.sub === (t.sub || 0)), game.id);
        setTimeout(() => { if (tab === 'musica' && !body.querySelector('.back-mine')) { const i = focusIndex(); setTab('musica', true); focus(navItems()[i + 1], true); } }, 50);
      }));
      body.querySelectorAll('[data-act="mine"]').forEach((b) => (b.onclick = () => { Music.backToMine(); setTimeout(() => setTab('musica', true), 50); }));
      markPlaying();
      // Archivos con muchas pistas sin leer todavía: se leen y se repinta la pestaña.
      const pend = [...new Set(albums.flatMap((al) => al.tracks.filter((t) => t.multi && !chipLists.has(t.url)).map((t) => t.url)))];
      if (pend.length && window.Chip) {
        const g = game;
        Promise.all(pend.map((u) => Chip.tracks(u).then((l) => chipLists.set(u, l)).catch(() => chipLists.set(u, []))))
          .then(() => { if (game === g && tab === 'musica') { const i = focusIndex(); setTab('musica', true); const it = navItems()[i]; if (it) focus(it, true); } });
      }
    }
  }
  // 2.4.0: tus canciones de este juego (las de tu pantalla Música, «Tema - Juego»), arriba del todo en la pestaña Música.
  const mineOf = (g) => { try { return (window.MusicaPantalla && MusicaPantalla.forGame && MusicaPantalla.forGame(g)) || []; } catch (e) { return []; } };
  function mineHtml(g) {
    const list = mineOf(g); if (!list.length) return '';
    const MP = window.MusicaPantalla, cov = list[0].art || list[0].cover || g.cover || '';
    const comps = [...new Set(list.flatMap((s) => s.composers || []))].slice(0, 3).join(', ');
    return `<section class="album mine-album">
      <header class="album-head">${cov ? `<img src="${esc(cov)}" alt="">` : ''}<div><b>Tu música</b>
        <span>${esc([`${list.length} ${list.length === 1 ? 'canción' : 'canciones'} de tu carpeta`, comps].filter(Boolean).join(' · '))}</span></div>
        <div class="mine-btns"><button type="button" class="btn mine-all" data-nav>▶ Escuchar todas</button><button type="button" class="btn mine-open" data-nav>♫ Abrir en Música</button></div></header>
      <ol class="tracks">${list.map((s, i) => `<li class="track mine-track${MP.isNow(s) ? ' playing' : ''}" data-nav data-m="${i}">
        <span class="track-n">${i + 1}</span><span class="track-title">${esc(s.title)}</span><span class="track-extra" data-dur="${esc(s.url)}">${esc(MP.durOf(s))}</span></li>`).join('')}</ol>
    </section>`;
  }
  function wireMine(body, g) {
    const list = mineOf(g); if (!list.length) return;
    const MP = window.MusicaPantalla;
    const after = () => setTimeout(() => { if (game === g && tab === 'musica') markPlaying(); }, 120);
    body.querySelectorAll('.mine-track').forEach((el) => (el.onclick = () => { MP.playSongs(list, +el.dataset.m); after(); }));
    body.querySelectorAll('.mine-all').forEach((b) => (b.onclick = () => { MP.playSongs(list, 0); after(); }));
    body.querySelectorAll('.mine-open').forEach((b) => (b.onclick = () => MP.openAlbum(list[0])));
  }
  function markPlaying() {
    const mineL = game ? mineOf(game) : [];
    document.querySelectorAll('#tab-body .mine-track').forEach((el) => el.classList.toggle('playing', !!(mineL[+el.dataset.m] && MusicaPantalla.isNow(mineL[+el.dataset.m]))));
    const cur = Music.current();
    document.querySelectorAll('#tab-body .track:not(.mine-track)').forEach((el) => el.classList.remove('playing'));
    if (!cur || cur.source !== 'ost' || cur.game !== game.id) return;
    const albums = albumsOf(game);
    document.querySelectorAll('#tab-body .track[data-a]:not(.mine-track)').forEach((el) => {
      const t = albums[+el.dataset.a].tracks[+el.dataset.t];
      if (t.title === cur.title && t.url) el.classList.toggle('playing', true);
    });
  }
  function turnManualPage(d) {
    const n = game.manualPages.length || manualCount;
    if (!n) return false;
    const p = Math.max(0, Math.min(n - 1, manualPage + d));
    if (p === manualPage) return true;
    manualPage = p; setTab('manual', true); Theme.play('move');
    return true;
  }
  function stepTab(d) {
    const i = TABS.findIndex(([id]) => id === tab);
    setTab(TABS[(i + d + TABS.length) % TABS.length][0]);
  }

  // Abre el visor con todo el arte del juego, empezando por la imagen indicada.
  function openArtViewer(src) {
    const art = artOf(game);
    const list = art.map((a) => ({ src: a.src, video: a.type === 'video', pixel: ['screenshot', 'title_screen'].includes(a.type),
      caption: [a.type === 'video' ? 'Vídeo' : ART_LABELS[a.type] || a.type, a.label].filter(Boolean).join(' · ') }));
    const i = Math.max(0, art.findIndex((a) => a.src === src));
    if (list.length) { Theme.play('accept'); openViewer(list, i); }
  }
  // ---------- Visor ----------
  function openViewer(list, i) { viewerList = list; viewerIndex = i; push('viewer'); renderViewer(); }
  // Zoom del visor: A amplía (x2, x3, x4) y con el zoom puesto las flechas mueven la imagen; B quita el zoom.
  // Con ratón: rueda para ampliar, arrastrar para mover, clic para ampliar en ese punto.
  let vz = { s: 1, x: 0, y: 0 };
  function paintZoom() {
    const img = $('#viewer-img');
    const w = img.clientWidth, h = img.clientHeight;
    const mx = Math.max(0, (w * vz.s - w) / 2), my = Math.max(0, (h * vz.s - h) / 2);
    vz.x = Math.max(-mx, Math.min(mx, vz.x)); vz.y = Math.max(-my, Math.min(my, vz.y));
    img.style.transform = vz.s > 1 ? `translate(${vz.x}px, ${vz.y}px) scale(${vz.s})` : '';
    $('.viewer').classList.toggle('zoomed', vz.s > 1);
    renderHints();
  }
  function setZoom(s, cx = 0, cy = 0) {
    const k = s / vz.s; vz = { s, x: (vz.x - cx) * k + cx, y: (vz.y - cy) * k + cy };
    if (s === 1) vz = { s: 1, x: 0, y: 0 };
    paintZoom();
  }
  const viewerZoomed = () => vz.s > 1;
  {
    const img = document.getElementById('viewer-img');
    let drag = null, moved = false;
    img.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(Math.max(1, Math.min(4, vz.s * (e.deltaY < 0 ? 1.25 : 0.8)))); }, { passive: false });
    img.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY, vz.x, vz.y]; moved = false; img.setPointerCapture(e.pointerId); });
    img.addEventListener('pointermove', (e) => {
      if (!drag || vz.s <= 1) return;
      if (Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1]) > 4) moved = true;
      vz.x = drag[2] + e.clientX - drag[0]; vz.y = drag[3] + e.clientY - drag[1]; paintZoom();
    });
    img.addEventListener('pointerup', () => { drag = null; });
    img.addEventListener('click', () => { if (!moved) setZoom(vz.s >= 4 ? 1 : vz.s + 1); });
  }
  function renderViewer() {
    vz = { s: 1, x: 0, y: 0 }; $('#viewer-img').style.transform = ''; $('.viewer').classList.remove('zoomed');
    const it = viewerList[viewerIndex], v = $('.viewer');
    v.querySelector('video')?.remove();
    const img = $('#viewer-img');
    v.querySelector('canvas')?.remove();
    if (it.pdf) {
      img.style.display = 'none';
      const cv = document.createElement('canvas'); v.prepend(cv);
      drawPdfPage(it.pdf, it.page, cv, window.innerWidth * 0.9, window.innerHeight * 0.86).catch(() => {});
    } else if (it.video) {
      img.style.display = 'none';
      const vid = document.createElement('video'); vid.src = it.src; vid.controls = true; vid.autoplay = true; v.prepend(vid);
    } else { img.style.display = ''; img.src = it.src; img.classList.toggle('pixel', !!it.pixel); }
    $('#viewer-cap').textContent = `${it.caption}   ·   ${viewerIndex + 1} / ${viewerList.length}`;
    img.classList.remove('swap'); void img.offsetWidth; img.classList.add('swap');
  }

  // ---------- Steam (1.4) ----------
  const steamState = { ready: false, games: 0, busy: '' };
  if (api.steamInfo) {
    const upd = () => api.steamInfo().then((i) => Object.assign(steamState, i || {})).catch(() => {});
    upd(); setInterval(() => { if (current() === 'settings') upd(); }, 4000);
    if (api.onSteamProgress) api.onSteamProgress((t) => { if (steamState.busy) { steamState.busy = t.replace(/^Steam: /, ''); toastAvance(t); } });
    if (api.onSteamSynced) api.onSteamSynced((r) => toast(r.first ? `Tus ${r.games.toLocaleString('es')} juegos de Steam ya están: saldrán la próxima vez que abras relicario.` : 'Steam al día: los cambios se verán la próxima vez que abras relicario.'));
  }
  // ---------- Ajustes ----------
  // 1.12: carpeta de datos elegible (disco externo). Aviso en pantalla mientras se mueven.
  let dataDirInfo = null;
  if (api.dataDirInfo) api.dataDirInfo().then((i) => { dataDirInfo = i; if (i && i.fallback) setTimeout(() => toast('Tu disco de datos no estaba: esta vez se usa la carpeta de este PC'), 3000); });
  if (api.onDataDirProgress) api.onDataDirProgress(toastAvance);
  const settingsItems = [
    { label: 'Tema', value: () => config.theme, change: async (d) => {
        const i = state.themes.indexOf(config.theme);
        config.theme = state.themes[(i + d + state.themes.length) % state.themes.length];
        await useTheme(config.theme);
      } },
    { label: 'Música de fondo', value: () => (config.music.enabled ? 'Sí' : 'No'), change: () => {
        config.music.enabled = !config.music.enabled; Music.configure(config.music);
        if (config.music.enabled) Music.start();
      } },
    ...(api.setLibraryFolder ? [{ label: 'Añadir carpeta de biblioteca', value: () => libraryLabel(), accept: async () => {
        const f = await api.pickFolder();
        if (!f) return;
        const r = await api.setLibraryFolder(f);
        if (!r) { toast('En esa carpeta no hay games.json ni carpetas Archivo-biblioteca'); return; }
        const st = await api.getConfig?.();
        if (st) config.library = st.library; else { const lc = config.library || {}; config.library = { ...lc, folder: '', folders: r === 'removed' ? (lc.folders || []).filter((x) => x !== f) : [...(lc.folders || []), f] }; }
        await api.saveConfig(config);
        toast(r === 'removed' ? 'Carpeta quitada. Recargando…' : 'Cargando la biblioteca…');
        setTimeout(() => location.reload(), 400);
      } }] : []),
    ...(api.papelFind ? [{ label: 'Carpeta de guías y revistas', value: () => (config.papel && config.papel.folder) || '(carpeta «papel» de Relicario-datos)', accept: async () => {
        const f = await api.pickFolder();
        if (!f) return;
        config.papel = { ...(config.papel || {}), folder: f };
        await api.saveConfig(config);
        toast('Guías y revistas: ' + f);
      } }] : []),
    ...(api.catalogsList ? [{ label: 'Catálogos de consolas', value: () => 'descargar desde GitHub', accept: () => openExtScreen('catalogos') }] : []),
    ...(api.dataDirChoose && !state.portable ? [{ label: 'Carpeta de mis datos', value: () => state.dataDir + (dataDirInfo && dataDirInfo.fallback ? '  (por esta vez: tu disco no estaba)' : ''), accept: async () => {
        const r = await api.dataDirChoose();
        if (!r || r.cancel) return;
        if (!r.ok) { toast(r.error || 'No se pudo'); return; }
        toast(r.used ? 'Usando los datos de ' + r.dir + '. relicario se reinicia…' : `Datos movidos a ${r.dir}. relicario se reinicia…`);
      } }] : []),
    ...(api.importPortable && !state.portable ? [{ label: 'Traer mis datos de la versión portable', value: () => 'diario, ajustes, temas y bibliotecas', accept: async () => {
        const r = await api.importPortable();
        if (!r || r.cancel) return;
        if (!r.ok) { toast(r.error || 'No se pudo'); return; }
        toast('Datos traídos. Recargando…'); setTimeout(() => location.reload(), 1500);
      } }] : []),
    ...(api.importSkraper ? [{ label: 'Importar carpeta de Skraper', value: () => 'imágenes, logos y vídeos (con o sin gamelist.xml)', accept: async () => {
        const f = await api.pickFolder();
        if (!f) return;
        toast('Importando de Skraper… puede tardar unos minutos');
        const r = await api.importSkraper(f);
        if (!r || !r.ok) { toast((r && r.error) || 'No se pudo importar'); return; }
        toast(`Skraper: ${r.matched.toLocaleString('es')} juegos reconocidos, ${r.unmatched.toLocaleString('es')} sin reconocer, ${r.files.toLocaleString('es')} archivos${r.perBase && r.perBase.length > 1 ? ' (' + r.perBase.join(', ') + ')' : ''}`);
        if (r.matched) setTimeout(() => location.reload(), 4500);
      } }] : []),
    // 2.15.10: lo mismo, pero se salta lo que no ha cambiado desde la última importación (fecha y tamaño de cada archivo).
    ...(api.importSkraper ? [{ label: 'Importar solo lo nuevo de Skraper', value: () => 'salta lo que no ha cambiado', accept: async () => {
        const f = await api.pickFolder();
        if (!f) return;
        toast('Buscando lo nuevo en Skraper…');
        const r = await api.importSkraper(f, { incremental: true });
        if (!r || !r.ok) { toast((r && r.error) || 'No se pudo importar'); return; }
        toast(`Skraper: ${(r.changed || 0).toLocaleString('es')} juegos nuevos o cambiados, ${(r.unchanged || 0).toLocaleString('es')} sin cambios${r.unmatched ? ', ' + r.unmatched.toLocaleString('es') + ' sin reconocer' : ''}`);
        if (r.changed) setTimeout(() => location.reload(), 4500);
      } }] : []),
    // Pregunta si en tu biblioteca o en una carpeta de Skraper y abre la pantalla «verdes» (ext/verdes.js), que trabaja en segundo plano.
    ...(api.greenStart ? [{ label: 'Borrar imágenes verdes', value: () => window.Boxshelf.verdes?.value() || 'de tu biblioteca o de una carpeta de Skraper', accept: async () => {
        if (window.Boxshelf.verdes?.value()) { openExtScreen('verdes'); return; } // ya está en marcha: a ver cómo va
        const where = await api.greenWhere();
        if (where === 'skraper') {
          const f = await api.pickFolder();
          if (!f) return;
          const r = await api.greenStart({ folder: f });
          if (!r.ok) { toast(r.error); return; }
        }
        if (where) openExtScreen('verdes');
      } }] : []),
    { label: 'Bandas sonoras de fondo', value: () => (config.music.contextual !== false ? 'Según dónde estés' : 'Solo mi música'), change: () => {
        config.music.contextual = config.music.contextual === false; musicContext();
      } },
    { label: 'Carpeta de música', value: () => config.music.folder || '(carpeta "music" de Relicario-datos)', accept: async () => {
        const f = await api.pickFolder();
        if (f) { config.music.folder = f; await reloadMusic(); }
      } },
    ...(api.addMusicFiles ? [{ label: 'Añadir canciones', value: () => `${Music.count()} en la lista · elegir archivos`, accept: async () => {
        const n = await api.addMusicFiles(config.music.folder);
        if (n) { toast(`${n} canciones añadidas`); await reloadMusic(); }
      } }] : []),
    { label: 'Salvapantallas', value: () => { const m = config.saver && config.saver.minutes !== undefined ? +config.saver.minutes : 4; return m ? `tras ${m} min sin tocar nada` : 'Nunca'; }, change: (d) => {
        const opts = [0, 1, 2, 4, 8, 15, 30];
        const cur = config.saver && config.saver.minutes !== undefined ? +config.saver.minutes : 4;
        config.saver = { ...(config.saver || {}), minutes: opts[(opts.indexOf(cur) + d + opts.length) % opts.length] };
        Saver.arm();
      } },
    // 1.2: qué sale en el salvapantallas y si suenan los vídeos
    { label: 'Salvapantallas: qué sale', value: () => (config.saver && config.saver.mode === 'arte' ? 'Arte de juegos al azar' : 'Vídeos de los juegos'), change: () => {
        config.saver = { ...(config.saver || {}), mode: config.saver && config.saver.mode === 'arte' ? 'videos' : 'arte' };
      } },
    { label: 'Salvapantallas: sonido del vídeo', value: () => (config.saver && config.saver.sound ? 'Sí (se calla tu música)' : 'No, suena tu música'), change: () => {
        config.saver = { ...(config.saver || {}), sound: !(config.saver && config.saver.sound) };
      } },
    { label: 'Fundido al cambiar de pantalla', value: () => (config.music.screenDip !== false ? 'Sí' : 'No'), change: () => {
        config.music.screenDip = config.music.screenDip === false;
      } },
    { label: 'Volumen', value: () => `${Math.round(config.music.volume * 100)}%`, change: (d) => {
        config.music.volume = Math.max(0, Math.min(1, Math.round((config.music.volume + d * 0.05) * 100) / 100));
        Music.configure(config.music);
      } },
    { label: 'Aleatorio', value: () => (config.music.shuffle ? 'Sí' : 'No'), change: () => {
        config.music.shuffle = !config.music.shuffle; Music.configure(config.music);
      } },
    { label: 'Siguiente canción', value: () => (Music.current() ? Music.current().title : `${Music.count()} canciones`), accept: () => Music.next() },
    { label: 'Sonido ambiente', value: () => Ambient.label(config.ambient.sound), change: (d) => {
        const opts = Ambient.options();
        const i = opts.indexOf(config.ambient.sound);
        config.ambient.sound = opts[(i + d + opts.length) % opts.length];
        Ambient.play(config.ambient.sound, config.ambient.volume);
      } },
    { label: 'Volumen del ambiente', value: () => `${Math.round(config.ambient.volume * 100)}%`, change: (d) => {
        config.ambient.volume = Math.max(0, Math.min(1, Math.round((config.ambient.volume + d * 0.05) * 100) / 100));
        Ambient.setVolume(config.ambient.volume);
      } },
    { label: 'Sonidos finos', value: () => (config.ui.finos !== false ? 'Sí' : 'No'), change: () => {
        config.ui.finos = config.ui.finos === false; Theme.setPrefs(config.ui); Theme.play('accept');
      } },
    { label: 'Sonidos de la interfaz', value: () => (config.ui.sounds ? 'Sí' : 'No'), change: () => {
        config.ui.sounds = !config.ui.sounds; Theme.setPrefs(config.ui);
      } },
    { label: 'Volumen de los sonidos', value: () => `${Math.round(config.ui.volume * 100)}%`, change: (d) => {
        config.ui.volume = Math.max(0.05, Math.min(1, Math.round((config.ui.volume + d * 0.05) * 100) / 100));
        Theme.setPrefs(config.ui);
      } },
    { label: 'Pestaña Personajes en la ficha', value: () => (config.ui.showCharacters ? 'Sí' : 'No'), change: () => { config.ui.showCharacters = !config.ui.showCharacters; } },
    { label: 'Reducir animaciones', value: () => (config.ui.reduceMotion ? 'Sí' : 'No'), change: () => { config.ui.reduceMotion = !config.ui.reduceMotion; applyAccess(); } },
    { label: 'Foco más visible', value: () => (config.ui.strongFocus ? 'Sí' : 'No'), change: () => { config.ui.strongFocus = !config.ui.strongFocus; applyAccess(); } },
    { label: 'Texto de las fichas', value: () => TEXT_SIZES[config.ui.textSize || 0][0], change: (d) => {
        config.ui.textSize = ((config.ui.textSize || 0) + d + TEXT_SIZES.length) % TEXT_SIZES.length; applyAccess();
      } },
    { label: 'Pantalla completa', value: () => (config.fullscreen ? 'Sí' : 'No'), change: async () => {
        config.fullscreen = await api.toggleFullscreen();
      } },
    ...(api.saveTheme ? [{ label: 'Editor de tema', value: () => 'colores, fuentes, tamaños y animaciones', accept: () => openExtScreen('editor-tema') }] : []),
    ...(api.accountsGet ? [{ label: 'Cuentas', value: () => 'ScreenScraper, IGDB, Steam, RetroAchievements', accept: () => openExtScreen('cuentas') }] : []),
    // 1.4: tus juegos de Steam salen como una consola más (steam.js)
    ...(api.steamSync ? [{ label: 'Biblioteca de Steam', value: () => {
        const s = steamState;
        if (s.busy) return s.busy;
        if (!s.ready) return 'pon tu clave y tu perfil en Cuentas';
        return s.games ? `${s.games.toLocaleString('es')} juegos · Actualizar` : 'Traer mis juegos';
      }, accept: async () => {
        if (!steamState.ready) { openExtScreen('cuentas'); return; }
        if (steamState.busy) return;
        steamState.busy = 'conectando…'; toast('Steam: conectando…');
        const r = await api.steamSync();
        steamState.busy = '';
        if (!r || !r.ok) { toast((r && r.error) || 'No se pudo conectar con Steam'); return; }
        toast(`Steam: ${r.games.toLocaleString('es')} juegos (${r.played.toLocaleString('es')} jugados). Recargando…`);
        setTimeout(() => location.reload(), 2500);
      } }] : []),
    // 5.1.0: solo los tuyos y los conocidos (main.js, sinEscondidos) o todos. Se guarda y se recarga la biblioteca.
    ...(lib.escondidos ? [{ label: 'Juegos de PS4 y Switch', value: () => {
        if (config.ui.ps4SwitchTodos) return 'Todos';
        const e = lib.escondidos, n = Object.values(e.cuenta).reduce((a, b) => a + b, 0);
        if (!e.activo) return 'Solo los buenos';
        if (n) return `Solo los buenos · ${milesDe(n)} escondidos`;
        return e.faltan.length ? 'Solo los buenos · esperando las notas de IGDB' : 'Solo los buenos';
      }, change: () => {
        config.ui.ps4SwitchTodos = !config.ui.ps4SwitchTodos;
        clearTimeout(escondidosT);
        if (!!config.ui.ps4SwitchTodos === !lib.escondidos.activo) return; // has vuelto a lo que había
        toast(config.ui.ps4SwitchTodos ? 'Enseñando todos los de PS4 y Switch…' : 'Dejando solo los buenos de PS4 y Switch…');
        escondidosT = setTimeout(() => location.reload(), 1800);
      } }] : []),
    ...(api.igdbSync ? [{ label: 'Completar con IGDB', value: () => 'descripciones, tráilers y carátulas grandes', accept: async () => {
        toast('IGDB: conectando…');
        const r = await api.igdbSync();
        if (!r || !r.ok) { toast((r && r.error) || 'No se pudo completar con IGDB'); return; }
        toast(`IGDB: ${r.matched.toLocaleString('es')} de ${r.total.toLocaleString('es')} juegos encontrados. Recargando…`);
        setTimeout(() => location.reload(), 3500);
      } }] : []),
    ...(api.updateCheck ? [{ label: 'Actualizaciones', value: () => {
        const u = updState, cur = 'versión ' + (state.version || '');
        if (u.status === 'checking') return 'buscando…';
        if (u.status === 'downloading') return `bajando ${u.version || ''}${u.percent != null ? ' (' + u.percent + ' %' + (u.falta ? ' · ' + u.falta : '') + ')' : ''}…`;
        if (u.status === 'ready') return `Instalar ahora la ${u.version}`;
        if (u.status === 'available') return `Descargar la ${u.version} (portable)`;
        if (u.status === 'latest') return cur + ', la última';
        return cur + ' · Buscar';
      }, accept: async () => {
        if (updState.status === 'ready') { api.updateInstall(); return; }
        if (updState.status === 'available') { api.openRelease(); return; }
        updAsked = true; toast('Buscando actualizaciones…'); await api.updateCheck();
      } }] : []),
    { label: 'Créditos', value: () => '', accept: () => openExtScreen('creditos') },
    { label: 'Abrir carpeta de datos', value: () => '', accept: () => api.openDataDir() },
    { label: 'Salir de relicario', value: () => '', accept: () => api.quit() },
  ];
  function libraryLabel() {
    const d = state.libraryDir || '';
    const n = lib.games.length.toLocaleString('es') + ' juegos';
    if (!d || /[\\/]library$/.test(d)) return `De ejemplo · ${n}`;
    const k = (state.libraryDirs || [d]).length;
    return k > 1 ? `${k} bibliotecas · ${n}` : `${d.split(/[\\/]/).filter(Boolean).slice(-1)[0]} · ${n}`;
  }
  // 0.28: lo del perfil (Mi perfil, Mi año, Mi historia…) ya no está en Ajustes, sino en el circulito de arriba (pantalla «yo»).
  const PROFILE_ITEMS = [['Mi perfil', '☺', 'Tu nombre, tus favoritos y tus cartas'], ['Logros y avatares', '◆', 'Los de relicario, RetroAchievements y Steam'], ['Tarjeta de jugador', '▭', 'Tu tarjeta para enseñar'],
    ['Mi año en relicario', '★', 'Tu año jugando, resumido'], ['Mi mes', '◔', 'Lo que jugaste este mes'],
    ['Mi historia', '❦', 'Todos los juegos que has jugado'], ['Tu vida jugona', '⟿', 'Tu vida, consola a consola']];
  const isProfileSetting = (s) => PROFILE_ITEMS.some(([l]) => l === s.label);
  const allSettings = () => [...settingsItems.slice(0, -3), ...ext.settings, ...settingsItems.slice(-3)].filter((s) => !isProfileSetting(s));
  // ‹ valor › = se cambia con izquierda/derecha; valor › = se abre o se elige con A.
  const settingText = (s) => (s.change ? `‹ ${s.value()} ›` : s.accept ? `${s.value()}${s.value() ? '  ' : ''}›` : s.value());
  // Ajustes por apartados: primero la lista de apartados y, al entrar en uno, sus opciones (B vuelve a la lista).
  const SECTIONS = [
    ['biblioteca', 'Biblioteca', 'catálogos, carpetas, IGDB y Skraper'],
    ['musica', 'Música y sonido', 'música de fondo, volumen, ambiente y sonidos'],
    ['pantalla', 'Pantalla y tema', 'tema, editor, pantalla completa y salvapantallas'],
    ['accesibilidad', 'Accesibilidad', 'animaciones, foco y tamaño del texto'],
    ['diario', 'Diario', 'detectar a qué juegas, Steam y RetroArch'],
    ['cuentas', 'Cuentas y datos', 'IGDB, ScreenScraper, actualizaciones y tus datos'],
    ['movil', 'Móvil', 'escáner de carátulas con el móvil'],
    ['jugar', 'Jugar y RetroAchievements', 'tus emuladores, tus ROMs y tus logros'],
  ];
  const SECTION_OF = {
    'Añadir carpeta de biblioteca': 'biblioteca', 'Catálogos de consolas': 'biblioteca', 'Carpeta de guías y revistas': 'biblioteca', 'Importar carpeta de Skraper': 'biblioteca', 'Importar solo lo nuevo de Skraper': 'biblioteca', 'Borrar imágenes verdes': 'biblioteca', 'Completar con IGDB': 'biblioteca', 'Biblioteca de Steam': 'biblioteca', 'Juegos de PS4 y Switch': 'biblioteca',
    'Música de fondo': 'musica', 'Carpeta de música': 'musica', 'Añadir canciones': 'musica', 'Fundido al cambiar de pantalla': 'musica', 'Volumen': 'musica',
    'Aleatorio': 'musica', 'Siguiente canción': 'musica', 'Sonido ambiente': 'musica', 'Volumen del ambiente': 'musica', 'Sonidos de la interfaz': 'musica', 'Sonidos finos': 'musica',
    'Volumen de los sonidos': 'musica', 'Bandas sonoras de fondo': 'musica',
    'Tema': 'pantalla', 'Editor de tema': 'pantalla', 'Pantalla completa': 'pantalla', 'Salvapantallas': 'pantalla',
    'Reducir animaciones': 'accesibilidad', 'Foco más visible': 'accesibilidad', 'Texto de las fichas': 'accesibilidad', 'Girar la caja con el stick': 'accesibilidad',
    'Cuentas': 'cuentas', 'Actualizaciones': 'cuentas', 'Carpeta de mis datos': 'cuentas', 'Traer mis datos de la versión portable': 'cuentas', 'Abrir carpeta de datos': 'cuentas',
    'Carpeta de Steam': 'diario', 'Carpeta de RetroArch': 'diario',
  };
  const sectionOf = (s) => s.section || SECTION_OF[s.label] || (['Créditos', 'Salir de relicario'].includes(s.label) ? '' : 'diario');
  let settingsSection = null;
  function renderSettings() {
    const all = allSettings();
    if (!settingsSection) {
      const rows = SECTIONS.filter(([id]) => all.some((s) => sectionOf(s) === id)).map(([id, name, sub]) => `
        <div class="setting setting-section" data-nav data-sec="${id}"><span class="setting-label">${esc(name)}</span><span class="setting-value">${esc(sub)}  ›</span></div>`);
      const loose = all.map((s, i) => [s, i]).filter(([s]) => !sectionOf(s)).map(([s, i]) => `
        <div class="setting" data-nav data-i="${i}"><span class="setting-label">${s.label}</span><span class="setting-value">${esc(settingText(s))}</span></div>`);
      $('#settings').innerHTML = rows.join('') + loose.join('');
    } else {
      $('#settings').innerHTML = `<h2 class="acc-group settings-section-title">${esc((SECTIONS.find(([id]) => id === settingsSection) || [])[1] || '')}</h2>`
        + all.map((s, i) => [s, i]).filter(([s]) => sectionOf(s) === settingsSection).map(([s, i]) => `
        <div class="setting" data-nav data-i="${i}"><span class="setting-label">${s.label}</span><span class="setting-value">${esc(settingText(s))}</span></div>`).join('');
    }
    $('#settings').querySelectorAll('.setting').forEach((el) => (el.onclick = () => settingAction(el, 'accept')));
    renderCrumb();
  }
  function openSection(id) {
    const from = settingsSection;
    settingsSection = id;
    renderSettings();
    const el = $('#settings').querySelector(id ? '[data-i]' : `[data-sec="${from}"]`) || $('#settings').querySelector('[data-nav]');
    if (el) focus(el, true);
    Theme.play(id ? 'accept' : 'back');
  }
  async function settingAction(el, action) {
    if (el.dataset.sec) { if (action === 'accept') { openSection(el.dataset.sec); return true; } return false; }
    const s = allSettings()[+el.dataset.i];
    if (action === 'accept' && s.accept) await s.accept();
    else if (action === 'accept' && s.change) await s.change(1);
    else if ((action === 'left' || action === 'right') && s.change) await s.change(action === 'left' ? -1 : 1);
    else return false;
    await api.saveConfig(config);
    el.querySelector('.setting-value').textContent = settingText(s);
    Theme.play('accept');
    return true;
  }

  // ---------- Barra superior y ayudas ----------
  function renderCrumb() {
    const s = current();
    const parts = s === 'platforms' ? ['relicario']
      : s === 'games' ? (currentPlatform && currentPlatform.games ? (typeof currentPlatform.crumb === 'function' ? currentPlatform.crumb() : ['Explorar', currentPlatform.kicker, currentPlatform.name]) : [enBiblioteca() ? 'Biblioteca' : 'relicario', currentPlatform && currentPlatform.name])
      : s === 'search' ? ['Explorar', 'Buscar']
      : s === 'timeline' ? ['Explorar', 'Línea del tiempo']
      : s === 'sagas' ? ['Explorar', 'Sagas']
      : s === 'people' ? ['Explorar', peopleKind === 'person' ? 'Compositores' : 'Estudios']
      : s === 'detail' || s === 'viewer' ? [game && platformOf(game).name, game && game.title]
      : ext.screens[s] ? ext.screens[s].crumb || [s]
      : ['Ajustes', settingsSection && (SECTIONS.find(([id]) => id === settingsSection) || [])[1]];
    // 1.14.0: con el menú agrupado, «Explorar» pasa a ser el apartado (Descubrir, Leer y escuchar, Mi colección).
    if (parts[0] === 'Explorar' && (menuMode() !== 'no' || conBiblioteca())) { const x = EXPLORE.find((y) => y.name === parts[1]); parts[0] = (x && sitioInicio(x.id)) || (MENU_GROUPS.find((g) => g.id === (x ? groupIdOf(x) : 'descubrir')) || {}).name || parts[0]; }
    $('#crumb').innerHTML = parts.filter(Boolean).map((p) => `<span${p === 'relicario' ? ' class="brand"' : ''}>${esc(p)}</span>`).join('<i>›</i>');
  }
  function extTabHints() {
    const et = ext.tabs.find((t) => t.id === tab);
    if (!et || !et.hints) return null;
    try { return typeof et.hints === 'function' ? et.hints(game) : et.hints; } catch (e) { return null; }
  }
  function extScreenHints() {
    const d = ext.screens[current()];
    if (!d || !d.hints) return null;
    try { return typeof d.hints === 'function' ? d.hints() : d.hints; } catch (e) { return null; }
  }
  function renderHints() {
    let h = {
      platforms: [['A', 'Entrar'], ...(window.Relic && window.Relic.enabled() ? [['▲', 'Relic']] : []), ...menuHints(), ...(railP && railPlats()[railP.sel] && (railPlats()[railP.sel].trailers || []).length ? [['X', 'Ver anuncio']] : []), ['Start', 'Ajustes'], ['Select', 'Mi perfil'], ['Y', 'Otra canción']],
      games: currentPlatform && currentPlatform.ayudas ? currentPlatform.ayudas() : [['A', 'Ver ficha'], ['B', 'Volver'], ...(currentPlatform && currentPlatform.siblings ? [['LB RB', currentPlatform.siblingsLabel || 'Año']] : currentPlatform && currentPlatform.games ? [] : [['LB RB', 'Consola']]), ['LT RT', 'Letra'], ...(ext.events.action ? [['X', 'Jugado']] : []), ['Y', 'Otra canción']],
      detail: (game && game.versions.length > 1 ? [['LT RT', 'Versión']] : []).concat(tab === 'manual' && game && (game.manualPages.length || game.manualUrl) ? [['LB RB', 'Pestaña'], ['▲ ▼', 'Página'], ['A', 'Ampliar'], ['B', 'Volver']]
        : tab === 'musica' ? [['LB RB', 'Pestaña'], ['A', 'Escuchar'], ['Y', 'Siguiente pista'], ['B', 'Volver']]
        : extTabHints() || [['LB RB', 'Pestaña'], ['A', 'Elegir'], ['B', 'Volver']]),
      viewer: viewerZoomed() ? [['✥', 'Mover'], ['A', 'Más zoom'], ['B', 'Quitar zoom']] : [['◀ ▶', 'Anterior / siguiente'], ['A', 'Ampliar'], ['B', 'Cerrar']],
      settings: [['◀ ▶', 'Cambiar'], ['A', 'Elegir'], ['B', 'Volver']],
      search: focused && focused.dataset.pick != null ? [['A', 'Elegir'], ['LT RT', pickCtx && pickCtx.byCount ? 'Saltar 50' : 'Letra'], ['LB RB', 'Saltar 10'], ['B', 'Cerrar']]
        : focused && focused.dataset.filter === 'sort' ? [['◀ ▶', 'Cambiar orden'], ['A', 'Siguiente'], ['B', 'Volver']]
        : focused && focused.dataset.filter ? [['◀ ▶', 'Cambiar filtro'], ['X', 'Ver lista'], ['A', 'Siguiente'], ['B', 'Volver']]
        : focused && focused.dataset.sug != null ? [['A', 'Ver ficha'], ['B', 'Cerrar teclado']]
        : focused && focused.dataset.k != null ? [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['Start', 'Listo'], ['B', 'Cerrar teclado']]
        : [['A', focused && focused.dataset.act === 'type' ? 'Escribir' : 'Elegir'], ['B', 'Volver']],
      timeline: [['A', 'Ver juegos'], ['LB RB', 'Década'], ['B', 'Volver']],
      sagas: [['A', 'Ver juegos'], ...(ext.screens['saga-arbol'] ? [['X', 'Árbol']] : []), ['LT RT', 'Letra'], ['B', 'Volver']],
      people: [['A', 'Ver juegos'], ['LB RB', peopleKind === 'person' ? 'Estudios' : 'Compositores'], ['LT RT', 'Letra'], ['B', 'Volver']],
    }[current()] || extScreenHints() || [['B', 'Volver']];
    // 1.0.2: «Otra canción» (Y) en todas las pantallas donde Y no hace otra cosa. Donde sí la hace, vale R3 (pulsar el stick derecho).
    if (!h.some(([b]) => b.split(' ').includes('Y'))) h = [...h, ['Y', 'Otra canción']];
    // Cada ayuda es también un botón que hace esa acción (para pantallas táctiles y ratón).
    const touch = document.body.classList.contains('touch');
    $('#hints').innerHTML = h.map(([b, t]) => {
      const keys = b.split(' ').filter(Boolean);
      const btns = keys.map((k) => {
        const a = HINT_ACTIONS[k];
        const label = touch && TOUCH_LABELS[k] ? TOUCH_LABELS[k] : k;
        return a ? `<button type="button" class="hint-key" data-a="${a}" aria-label="${esc(t)}">${label}</button>` : `<kbd>${esc(k)}</kbd>`;
      }).join('');
      return `<span class="hint${touch && (b === 'A' || b === 'B') ? ' hint-touch-hidden' : ''}">${btns}<span class="hint-text">${esc(t)}</span></span>`;
    }).join('');
  }
  const HINT_ACTIONS = { A: 'accept', B: 'back', X: 'mark', Y: 'music', Start: 'menu', Select: 'profile', LB: 'prev', RB: 'next', LT: 'pagePrev', RT: 'pageNext',
    '◀': 'left', '▶': 'right', '▲': 'up', '▼': 'down' };
  const TOUCH_LABELS = { LB: '‹', RB: '›', LT: '«', RT: '»', Y: '♪', X: '✓', B: '‹', Start: '⚙' };
  document.body.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);
  $('#hints').addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (b) Input.emit(b.dataset.a, 'hint');
  });

  // ---------- Acciones del mando / teclado ----------
  Input.on(async (action) => {
    if (Saver.open) { Saver.close(true); return; } // 1.2: en el modo vídeos abre la ficha del juego
    Saver.arm();
    if (action === 'song') { Music.next(); return; } // 1.0.2: R3 = otra canción, en cualquier pantalla
    if (action === 'mute') { toggleMute(); return; } // 1.13: L3 / S = silenciar la música, en cualquier pantalla
    if (splashOpen) { closeSplash(action === 'music' || action === 'mark' ? dailyGame : null); return; }
    await handleAction(action);
    renderHints(); // las ayudas pueden cambiar según lo enfocado
  });
  function verAnuncio(p) {
    if (p && p.trailers && p.trailers.length) { Theme.play('accept'); stopBgTrailer(); Music.duck(true); api.openTrailer(p.trailers[0].url).finally(() => Music.duck(false)); }
  }
  async function handleAction(action) {
    if (endIntro()) return; // un botón durante el logo de la consola solo lo quita
    const scr = current();
    if (emitAny('action', action, scr)) return;
    if (ext.screens[scr] && ext.screens[scr].onAction) {
      try { if (ext.screens[scr].onAction(action)) return; } catch (e) { console.error(e); }
    }
    if (scr === 'detail') {
      const et = ext.tabs.find((t) => t.id === tab);
      if (et && et.onAction) { try { if (et.onAction(action, game)) return; } catch (e) { console.error(e); } }
    }
    if (scr === 'settings' && focused && ['left', 'right', 'accept'].includes(action)) {
      if (await settingAction(focused, action)) return;
    }
    if (scr === 'search') {
      const pk = $('#filter-pick'), osk = $('#osk-mini');
      if (pk && !pk.hidden) {
        if (action === 'back') { closePicker(); Theme.play('back'); return; }
        if (['prev', 'next', 'pagePrev', 'pageNext'].includes(action)) return pickJump(action);
        if (action === 'music') { Music.next(); return; } // 1.0.2: Y = otra canción también con la lista abierta
        if (action === 'mark' || action === 'left' || action === 'right') return;
      } else if (osk && !osk.hidden) {
        if (action === 'mark') return oskKey('del');
        if (action === 'music') return oskKey(' ');
        if (action === 'menu') return oskKey('ok');
      } else if (action === 'mark' && focused && focused.dataset.filter && focused.dataset.filter !== 'sort') return openPicker(focused.dataset.filter);
    }
    if (scr === 'search' && action === 'back') {
      const osk = $('#osk-mini'), inp = $('#search-input');
      if (osk && !osk.hidden) { osk.hidden = true; focus(screenEl('search').querySelector('.search-field'), true); Theme.play('back'); return; }
      if (inp && document.activeElement === inp) { inp.blur(); return; }
    }
    if (action === 'back' && scr === 'viewer' && viewerZoomed()) { setZoom(1); Theme.play('back'); return; }
    if (action === 'back' && scr === 'settings' && settingsSection) { openSection(null); return; }
    if (action === 'back') { if (pop()) Theme.play('back'); return; }
    if (action === 'profile') { if (scr !== 'yo') openYo(); else pop(); return; }
    if (action === 'menu') { if (scr !== 'settings') { settingsSection = null; renderSettings(); push('settings'); } else pop(); return; }
    if (action === 'music') { Music.next(); return; }

    // Consolas: X abre el anuncio o vídeo de la consola (platforms[].trailers, de YouTube).
    if (scr === 'platforms' && action === 'mark') {
      verAnuncio(railP && railPlats()[railP.sel]);
      return;
    }
    if (scr === 'platforms' && enMosaico()) { // 4.0.0
      if (['up', 'down', 'left', 'right'].includes(action)) move(action);
      else if (action === 'accept' && focused) { Theme.play('accept'); focused.click(); }
      return;
    }
    if (scr === 'platforms' && menuAction(action)) return; // 1.14.0: LB/RB pestañas, LT/RT apartados
    if (scr === 'platforms' || scr === 'games') {
      const rail = scr === 'platforms' ? railP : railG;
      const [back, fwd] = railAxis();
      if (rail.mode === 'rail' && action === back) return rail.step(-1);
      if (rail.mode === 'rail' && action === fwd) return rail.step(1);
      if (action === 'accept' && rail.count) { if (!(scr === 'platforms' && consoleBoot(railPlats()[rail.sel]))) Theme.play('accept'); return rail.onAccept(rail.sel); }
      if (scr === 'games' && (action === 'prev' || action === 'next')) {
        const sib = currentPlatform.siblings;
        if (sib) { // p. ej. el año anterior o siguiente en la línea del tiempo
          const i = sib.findIndex((c) => c.id === currentPlatform.id);
          Theme.play('move'); return openCollection(sib[(i + (action === 'next' ? 1 : -1) + sib.length) % sib.length], true);
        }
        if (!currentPlatform.games) {
          const i = lib.platforms.indexOf(currentPlatform);
          const n = lib.platforms[(i + (action === 'next' ? 1 : -1) + lib.platforms.length) % lib.platforms.length];
          if (enBiblioteca()) bibSel = lib.platforms.indexOf(n); else if (railPlats() !== lib.platforms) { menuTab = 0; buildPlatformRail(lib.platforms.indexOf(n)); } else railP.set(lib.platforms.indexOf(n));
          Theme.play('move'); return openPlatform(n.id, true);
        }
        return;
      }
      if (scr === 'games' && (action === 'pagePrev' || action === 'pageNext')) return jumpLetter(action === 'pageNext' ? 1 : -1);
      if (rail.mode === 'grid' && ['up', 'down', 'left', 'right'].includes(action)) return move(action);
      return;
    }
    if (scr === 'detail') {
      if ((action === 'pagePrev' || action === 'pageNext') && stepVersion(action === 'pageNext' ? 1 : -1)) return;
      if (tab === 'trailer' && action === 'accept') {
        const v = $('#tab-body video');
        if (v) { v.paused ? v.play() : v.pause(); return; }
      }
      if (action === 'prev' || action === 'next') return stepTab(action === 'next' ? 1 : -1);
      if (tab === 'manual' && (action === 'up' || action === 'down') && turnManualPage(action === 'down' ? 1 : -1)) return;
      if ((action === 'left' || action === 'right') && !(focused && navItems().includes(focused))) return stepTab(action === 'right' ? 1 : -1);
      if (['up', 'down', 'left', 'right'].includes(action)) {
        if (!move(action) && (action === 'left' || action === 'right')) stepTab(action === 'right' ? 1 : -1);
        return;
      }
    }
    if (scr === 'search' && focused && focused.dataset.filter && (action === 'left' || action === 'right')) return cycleFilter(focused.dataset.filter, action === 'right' ? 1 : -1);
    if (scr === 'timeline' && railT) {
      const [back, fwd] = railAxis();
      if (action === back) return railT.step(-1);
      if (action === fwd) return railT.step(1);
      if (action === 'accept' && railT.count) { Theme.play('accept'); return railT.onAccept(railT.sel); }
      if (['prev', 'next', 'pagePrev', 'pageNext'].includes(action)) return jumpDecade(action === 'next' || action === 'pageNext' ? 1 : -1);
      return;
    }
    if (scr === 'sagas' && (action === 'pagePrev' || action === 'pageNext')) return jumpPeopleLetter(action === 'pageNext' ? 1 : -1);
    if (scr === 'people') {
      if (action === 'prev' || action === 'next') return switchPeople(peopleKind === 'person' ? 'company' : 'person');
      if (action === 'pagePrev' || action === 'pageNext') return jumpPeopleLetter(action === 'pageNext' ? 1 : -1);
    }
    if (scr === 'viewer') {
      const it = viewerList[viewerIndex] || {};
      if (!it.pdf && !it.video) {
        if (action === 'accept') { setZoom(vz.s >= 4 ? 1 : vz.s + 1); Theme.play(vz.s > 1 ? 'accept' : 'back'); return; }
        if (viewerZoomed() && ['up', 'down', 'left', 'right'].includes(action)) {
          const step = Math.min(innerWidth, innerHeight) * 0.2;
          if (action === 'left') vz.x += step; if (action === 'right') vz.x -= step;
          if (action === 'up') vz.y += step; if (action === 'down') vz.y -= step;
          paintZoom(); return;
        }
      }
      if (action === 'left' || action === 'right' || action === 'prev' || action === 'next') {
        const d = action === 'left' || action === 'prev' ? -1 : 1;
        viewerIndex = (viewerIndex + d + viewerList.length) % viewerList.length;
        Theme.play('move'); renderViewer();
      }
      return;
    }
    if (['up', 'down', 'left', 'right'].includes(action)) return move(action);
    if (action === 'accept' && focused) { Theme.play('accept'); focused.click(); }
  }

  // El ratón también vale, por comodidad (rueda = moverse por la fila).
  document.addEventListener('mousemove', (e) => {
    const t = e.target.closest('[data-nav]');
    if (t && t !== focused && screenEl(current()).contains(t)) focus(t, true);
  });
  document.addEventListener('wheel', (e) => {
    const scr = current();
    const rail = scr === 'platforms' ? railP : scr === 'games' ? railG : scr === 'timeline' ? railT : null;
    if (rail && rail.mode === 'rail') rail.step(e.deltaY > 0 || e.deltaX > 0 ? 1 : -1);
  }, { passive: true });

  // 3.4.4: sigue = el avance de un proceso largo: si ya está en pantalla cambia el texto sin volver a aparecer (parpadeaba).
  let toastFin = 0;
  function toast(text, { sigue = false } = {}) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.toggle('sigue', sigue && Date.now() < toastFin); toastFin = sigue ? Date.now() + 2000 : 0;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }

  function toastAvance(t) { toast(t, { sigue: true }); }

  // ---------- Barra de estado: hora, mando conectado y batería ----------
  // Los navegadores no dan la batería del mando; la batería que se ve es la del equipo (portátil o móvil).
  const PAD_SVG = '<svg viewBox="0 0 24 16" aria-hidden="true"><path fill="currentColor" d="M6.5 1h11A5.5 5.5 0 0 1 23 6.5v3.2a4.3 4.3 0 0 1-7.6 2.8L14.2 11H9.8l-1.2 1.5A4.3 4.3 0 0 1 1 9.7V6.5A5.5 5.5 0 0 1 6.5 1Zm.5 3.2v1.7H5.3v1.6H7v1.7h1.6V7.5h1.7V5.9H8.6V4.2H7Zm9.6.3a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm-2.2 2.3a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"/></svg>';
  function padName(id) {
    const t = id.toLowerCase();
    return /xbox|xinput|045e/.test(t) ? 'Xbox' : /playstation|dualsense|dualshock|054c|wireless controller/.test(t) ? 'PlayStation'
      : /nintendo|switch|pro controller|057e/.test(t) ? 'Switch' : 'Mando';
  }
  function paintStatus() {
    const d = new Date();
    $('#status .st-clock').textContent = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
    const sp = $('#status .st-pad');
    sp.hidden = !pads.length;
    if (pads.length) {
      const label = pads.length > 1 ? `${pads.length} mandos` : padName(pads[0].id);
      if (sp.dataset.label !== label) { sp.dataset.label = label; sp.innerHTML = `${PAD_SVG}<span>${esc(label)}</span>`; }
    }
    document.body.classList.toggle('has-gamepad', pads.length > 0);
  }
  paintStatus();
  setInterval(paintStatus, 5000);
  window.addEventListener('gamepadconnected', (e) => { paintStatus(); toast(`${padName(e.gamepad.id)} conectado`); });
  window.addEventListener('gamepaddisconnected', () => { paintStatus(); toast('Mando desconectado'); });
  if (navigator.getBattery) navigator.getBattery().then((bat) => {
    const paint = () => {
      const el = $('#status .st-batt'), pct = Math.round(bat.level * 100);
      // En un PC de sobremesa siempre dice "enchufado al 100%": entonces no se enseña.
      el.hidden = pct === 100 && (bat.charging || bat.dischargingTime === Infinity);
      el.classList.toggle('charging', bat.charging);
      el.classList.toggle('low', !bat.charging && pct <= 20);
      el.style.setProperty('--lvl', bat.level);
      el.querySelector('span').textContent = `${pct}%`;
    };
    paint();
    ['levelchange', 'chargingchange'].forEach((ev) => bat.addEventListener(ev, paint));
  }).catch(() => {});

  // Imágenes: aparecen con un fundido al terminar de cargar (sin saltos ni pintado a trozos).
  document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('ld'); }, true);
  document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('ld-err'); }, true);

  // ---------- Créditos ----------
  window.Boxshelf.registerScreen('creditos', {
    crumb: ['Ajustes', 'Créditos'],
    render(el) {
      el.innerHTML = `<h1 class="settings-title">Créditos</h1><div class="credits" data-nav>
        <p><b>Iconos de consolas</b>: tema de iconos de RetroArch, de libretro, con licencia CC BY 4.0 (creativecommons.org/licenses/by/4.0).</p>
        <p><b>Logos de consolas</b>: del tema Carbon de EmulationStation (RetroPie). Son marcas de sus dueños. Puedes poner los tuyos en Relicario-datos/logos/ (por ejemplo snes.svg o n64.png).</p>
        ${lib.platforms.filter((p) => p.photoCredit).map((p) => `<p><b>Foto de ${esc(p.name)}</b>: ${esc(p.photoCredit)}.</p>`).join('')}
        ${(window.RELICARIO_MUSEO_MAS || []).length ? `<p><b>Fotos del Museo</b> (Wikimedia Commons, sin fondo): ${window.RELICARIO_MUSEO_MAS.map((x) => `${esc(x.name)}, de ${esc(x.foto)}`).join('; ')}.</p>` : ''}
        ${window.RelicarioConsolas ? `<p><b>Consolas y tele en 3D</b> (Sketchfab y Printables, licencia CC BY 4.0, y la PlayStation CC BY-NC-SA 4.0; aligeradas y adaptadas): ${RelicarioConsolas.creditos.map(([n, a]) => `${esc(n)}, de ${esc(a)}`).join('; ')}. Maderas, suelo, lámparas, plantas, radiocasete, walkman y patito: Poly Haven, CC0. Enlaces a cada modelo en consolas3d/CREDITOS.md.</p>` : ''}
        <p><b>Las vistas de la ventana de Tu setup</b>: panoramas de Poly Haven (polyhaven.com), CC0, retocados; los cielos, también.</p>
        <p><b>Datos y arte de juegos</b>: según las fuentes que use el importador (libretro-thumbnails, ScreenScraper, IGDB, VGMdb…). Cada imagen indica su fuente en la pestaña Arte.</p>
        <p><b>Fuentes</b>: Unbounded, Manrope y Chakra Petch, con licencia SIL Open Font License 1.1.</p>
        <p><b>Manuales en PDF</b>: pdf.js de Mozilla, con licencia Apache 2.0.</p>
        <p><b>Sonido ambiente</b>: generado por la propia app, sin grabaciones de terceros.</p>
        <p><b>relicario</b>, el gran archivo de los videojuegos. Hecho con Electron.</p></div>`;
      setTimeout(() => { el.scrollTop = 0; }, 0);
    },
    // Un solo bloque largo: arriba y abajo mueven el texto cuando no cabe entero.
    onAction(a) {
      const el = screenEl('creditos');
      if (!el || (a !== 'up' && a !== 'down')) return false;
      el.scrollBy({ top: (a === 'down' ? 1 : -1) * el.clientHeight * 0.4, behavior: 'smooth' });
      return true;
    },
  });

  // ---------- Editor de temas ----------
  // Cambia colores, fuentes, tamaños y animaciones del tema actual y lo ves al momento en toda la app.
  // Al guardar, si el tema es de serie se crea una copia "Mi <tema>" (los de serie se actualizan con la app).
  const PALETTE = ['#ffffff', '#e8e8e8', '#aab2c8', '#7a8194', '#3a3f4d', '#14161d', '#05060a', '#000000',
    '#7cc4ff', '#3d8bff', '#5b5bff', '#9b6bff', '#d06bff', '#ff6bd5', '#ff5c8a', '#ff4d4d', '#ff7a3d', '#ffb02e',
    '#ffd84d', '#c8ff4d', '#6bff8e', '#2ee6a8', '#2ed1e6', '#b5e8ff', '#f5e6c8', '#c9a46b', '#8a5a3c'];
  const FONTS = [['Unbounded', '"Unbounded", "Segoe UI", sans-serif'], ['Manrope', '"Manrope", "Segoe UI", sans-serif'],
    ['Segoe UI', '"Segoe UI", sans-serif'], ['Arial Black', '"Arial Black", "Segoe UI", sans-serif'], ['Impact', 'Impact, "Arial Black", sans-serif'],
    ['Georgia', 'Georgia, serif'], ['Trebuchet MS', '"Trebuchet MS", sans-serif'], ['Verdana', 'Verdana, sans-serif'],
    ['Courier New', '"Courier New", monospace'], ['Consolas', 'Consolas, monospace']];
  const num = (v, unit) => parseFloat(String(v).replace(unit || '', '')) || 0;
  const step = (j, sec, key, d, { min, max, by, unit = '', dec = 0, def = 0 }) => {
    j[sec] = j[sec] || {};
    const cur = j[sec][key] !== undefined ? num(j[sec][key], unit) : def;
    const v = Math.min(max, Math.max(min, +(cur + d * by).toFixed(dec)));
    j[sec][key] = unit ? v + unit : v;
  };
  const cycle = (list, cur, d) => list[(Math.max(0, list.indexOf(cur)) + d + list.length) % list.length];
  const colorRow = (key, label) => ({ group: 'Colores', label, get: (j) => (j.colors || {})[key] || '—', swatch: (j) => (j.colors || {})[key],
    set: (j, d) => { j.colors = j.colors || {}; const c = String(j.colors[key] || '').toLowerCase(); const i = PALETTE.indexOf(c); j.colors[key] = PALETTE[((i < 0 ? 0 : i) + d + PALETTE.length) % PALETTE.length]; } });
  const fontRow = (key, label) => ({ group: 'Fuentes', label, get: (j) => { const f = (j.fonts || {})[key] || ''; return (f.match(/^"?([^",]+)"?/) || [])[1] || '—'; },
    set: (j, d) => { j.fonts = j.fonts || {}; const own = ((j.fonts.files || []).map((f) => [f.family, `"${f.family}", "Segoe UI", sans-serif`])); const list = [...own, ...FONTS.filter((f) => !own.some((o) => o[0] === f[0]))];
      const cur = list.findIndex((f) => (j.fonts[key] || '').includes(f[0])); j.fonts[key] = list[((cur < 0 ? 0 : cur) + d + list.length) % list.length][1]; } });
  const EDITOR = [
    colorRow('accent', 'Color de acento'), colorRow('focus', 'Borde del elemento elegido'), colorRow('background', 'Fondo'),
    colorRow('text', 'Texto'), colorRow('textDim', 'Texto secundario'),
    { group: 'Colores', label: 'Color según la carátula', get: (j) => (j.dynamicColor !== false ? 'Sí' : 'No'), set: (j) => { j.dynamicColor = j.dynamicColor === false; } },
    fontRow('title', 'Fuente de títulos'), fontRow('body', 'Fuente del texto'),
    { group: 'Fuentes', label: 'Tamaño del texto', get: (j) => { const m = String((j.layout || {}).fontSize || '').match(/([\d.]+)vw/); return m ? Math.round(+m[1] / 1.05 * 100) + '%' : '100%'; },
      set: (j, d) => { const m = String((j.layout || {}).fontSize || '').match(/([\d.]+)vw/); const v = Math.min(1.6, Math.max(0.75, +((m ? +m[1] : 1.05) + d * 0.05).toFixed(2))); j.layout = j.layout || {}; j.layout.fontSize = `clamp(14px, ${v}vw, 34px)`; } },
    { group: 'Tamaños', label: 'Ancho de las carátulas', get: (j) => (j.layout || {}).coverWidth || '11vw', set: (j, d) => step(j, 'layout', 'coverWidth', d, { min: 8, max: 26, by: 1, unit: 'vw', def: 11 }) },
    { group: 'Tamaños', label: 'Ancho de las consolas', get: (j) => (j.layout || {}).platformWidth || '19vw', set: (j, d) => step(j, 'layout', 'platformWidth', d, { min: 12, max: 30, by: 1, unit: 'vw', def: 19 }) },
    { group: 'Tamaños', label: 'Esquinas redondeadas', get: (j) => (j.layout || {}).cardRadius || '10px', set: (j, d) => step(j, 'layout', 'cardRadius', d, { min: 0, max: 40, by: 2, unit: 'px', def: 10 }) },
    { group: 'Tamaños', label: 'Margen de la pantalla', get: (j) => (j.layout || {}).padding || '6vw', set: (j, d) => step(j, 'layout', 'padding', d, { min: 2, max: 12, by: 0.5, unit: 'vw', dec: 1, def: 6 }) },
    { group: 'Tamaños', label: 'Grosor del borde', get: (j) => (j.layout || {}).focusRing || '3px', set: (j, d) => step(j, 'layout', 'focusRing', d, { min: 0, max: 12, by: 1, unit: 'px', def: 3 }) },
    { group: 'Tamaños', label: 'Brillo de lo no elegido', get: (j) => Math.round(((j.layout || {}).dimOpacity ?? 0.55) * 100) + '%', set: (j, d) => step(j, 'layout', 'dimOpacity', d, { min: 0.1, max: 1, by: 0.05, dec: 2, def: 0.55 }) },
    { group: 'Tamaños', label: 'Logos en lugar de títulos', get: (j) => ((j.layout || {}).useLogos !== false ? 'Sí' : 'No'), set: (j) => { j.layout = j.layout || {}; j.layout.useLogos = j.layout.useLogos === false; } },
    { group: 'Animaciones', label: 'Cuánto crece lo elegido', get: (j) => Math.round((num((j.animation || {}).focusScale) || 1.12) * 100 - 100) + '%', set: (j, d) => step(j, 'animation', 'focusScale', d, { min: 1, max: 1.4, by: 0.02, dec: 2, def: 1.12 }) },
    { group: 'Animaciones', label: 'Velocidad al moverse', get: (j) => (j.animation || {}).focusDuration || '250ms', set: (j, d) => step(j, 'animation', 'focusDuration', d, { min: 0, max: 1200, by: 50, unit: 'ms', def: 250 }) },
    { group: 'Animaciones', label: 'Velocidad de la fila', get: (j) => (j.animation || {}).railDuration || '450ms', set: (j, d) => step(j, 'animation', 'railDuration', d, { min: 0, max: 1500, by: 50, unit: 'ms', def: 450 }) },
    { group: 'Animaciones', label: 'Cambio de pantalla', get: (j) => ({ fade: 'Fundido', slide: 'Deslizar', zoom: 'Zoom' })[(j.animation || {}).screenTransition || 'fade'],
      set: (j, d) => { j.animation = j.animation || {}; j.animation.screenTransition = cycle(['fade', 'slide', 'zoom'], j.animation.screenTransition || 'fade', d); } },
    { group: 'Animaciones', label: 'Duración del cambio', get: (j) => (j.animation || {}).screenDuration || '400ms', set: (j, d) => step(j, 'animation', 'screenDuration', d, { min: 0, max: 1500, by: 50, unit: 'ms', def: 400 }) },
    { group: 'Animaciones', label: 'Movimiento del fondo', get: (j) => (j.animation || {}).artDrift || '26s', set: (j, d) => step(j, 'animation', 'artDrift', d, { min: 6, max: 90, by: 2, unit: 's', def: 26 }) },
    { group: 'Fondo', label: 'Arte del juego de fondo', get: (j) => ((j.background || {}).useGameArt ? 'Sí' : 'No'), set: (j) => { j.background = j.background || {}; j.background.useGameArt = !j.background.useGameArt; } },
    { group: 'Fondo', label: 'Oscurecer el fondo', get: (j) => Math.round(((j.background || {}).dim ?? 0.3) * 100) + '%', set: (j, d) => step(j, 'background', 'dim', d, { min: 0, max: 0.9, by: 0.05, dec: 2, def: 0.3 }) },
    { group: 'Fondo', label: 'Cambiar de imagen cada', get: (j) => ((j.background || {}).rotate || 0) ? (j.background.rotate + ' s') : 'Nunca', set: (j, d) => step(j, 'background', 'rotate', d, { min: 0, max: 60, by: 3, def: 9 }) },
    { group: 'Fondo', label: 'Fondo desenfocado en la ficha', get: (j) => ((j.background || {}).detailBlur !== false ? 'Sí' : 'No'), set: (j) => { j.background = j.background || {}; j.background.detailBlur = j.background.detailBlur === false; } },
    { group: 'Animaciones', label: 'Música: fondo animado', get: (j) => ({ barras: 'Barras', aura: 'Aura', luces: 'Luces', no: 'No' })[j.musicViz || 'barras'] || 'Barras',
      set: (j, d) => { const l = ['barras', 'aura', 'luces', 'no']; j.musicViz = l[(Math.max(0, l.indexOf(j.musicViz || 'barras')) + d + l.length) % l.length]; } }, // 1.3.1
    { group: 'Animaciones', label: 'Música: vídeo del juego de fondo', get: (j) => (j.musicVideo !== false ? 'Sí' : 'No'), set: (j) => { j.musicVideo = j.musicVideo === false; } }, // 1.3.1
    { group: 'Animaciones', label: 'Sobres: cartas que se mueven', get: (j) => (j.cardTilt !== false ? 'Sí' : 'No'), set: (j) => { j.cardTilt = j.cardTilt === false; } }, // 1.6.3
    { group: 'Animaciones', label: 'Sobres: sobre de aluminio', get: (j) => (j.packFoil !== false ? 'Sí' : 'No'), set: (j) => { j.packFoil = j.packFoil === false; } }, // 1.7.0
    { group: 'Animaciones', label: 'Sobres: fondo', get: (j) => ({ ambos: 'Rayos sobre collage', collage: 'Solo collage', rayos: 'Solo rayos', no: 'No' })[j.packBg || 'collage'] || 'Solo collage',
      set: (j, d) => { const l = ['ambos', 'collage', 'rayos', 'no']; j.packBg = l[(Math.max(0, l.indexOf(j.packBg || 'collage')) + d + l.length) % l.length]; } }, // 1.9.3; 1.10.4: de serie, solo collage
    { group: 'Animaciones', label: 'Sobres: abrir rasgando', get: (j) => (j.packTear !== false ? 'Sí' : 'No'), set: (j) => { j.packTear = j.packTear === false; } }, // 1.7.0
    { group: 'Animaciones', label: 'Sobres: cartas boca abajo', get: (j) => (j.packFlip !== false ? 'Sí' : 'No'), set: (j) => { j.packFlip = j.packFlip === false; } }, // 1.11.0
    { group: 'Animaciones', label: 'Sobres: pueden salir repetidas', get: (j) => (j.packRepeats !== false ? 'Sí' : 'No'), set: (j) => { j.packRepeats = j.packRepeats === false; } }, // 1.11.0
    { group: 'Animaciones', label: 'Cartas: rareza', get: (j) => (j.cardRarity !== 'color' ? 'Pastilla negra, estrellas de color' : 'Pastilla de color, estrellas negras'),
      set: (j) => { j.cardRarity = j.cardRarity !== 'color' ? 'color' : 'negra'; } }, // 2.14.0: de serie, pastilla negra (Juanjo)
    { group: 'Animaciones', label: 'Cartas: acabados especiales', get: (j) => (j.cardFoils !== false ? 'Sí' : 'No'), set: (j) => { j.cardFoils = j.cardFoils === false; } }, // 2.15.13: foils de oro, amatista y rubí
    { group: 'Animaciones', label: 'Cartas: con profundidad', get: (j) => (j.cardDepth !== false ? 'Sí' : 'No'), set: (j) => { j.cardDepth = j.cardDepth === false; } }, // ext/profundidad.js
    { group: 'Animaciones', label: 'Sobres: cartel ¡Nueva!', get: (j) => (j.packNewTag !== false ? 'Sí' : 'No'), set: (j) => { j.packNewTag = j.packNewTag === false; } }, // 1.11.0
    { group: 'Animaciones', label: 'Álbum: ver a contraluz las cartas que faltan', get: (j) => (j.albumMissing !== false ? 'Sí' : 'No'), set: (j) => { j.albumMissing = j.albumMissing === false; } }, // 1.13.0
    { group: 'Animaciones', label: 'Visor 3D: cartucho modelado', get: (j) => (j.cart3d !== false ? 'Sí' : 'No'), set: (j) => { j.cart3d = j.cart3d === false; } }, // 1.15.0
    // 1.7.0: Vitrina 3D (renderer/ext/vitrina.js)
    { group: 'Animaciones', label: 'Vitrina: el modelo gira solo', get: (j) => ((j.vitrina || {}).spin !== false ? 'Sí' : 'No'), set: (j) => { j.vitrina = j.vitrina || {}; j.vitrina.spin = j.vitrina.spin === false; } },
    { group: 'Animaciones', label: 'Vitrina: los objetos entran a oscuras', get: (j) => ((j.vitrina || {}).entrada !== false ? 'Sí' : 'No'), set: (j) => { j.vitrina = j.vitrina || {}; j.vitrina.entrada = j.vitrina.entrada === false; } },
    { group: 'Animaciones', label: 'Vitrina: haz de luz del foco', get: (j) => ((j.vitrina || {}).beam !== false ? 'Sí' : 'No'), set: (j) => { j.vitrina = j.vitrina || {}; j.vitrina.beam = j.vitrina.beam === false; } },
    { group: 'Animaciones', label: 'Vitrina: polvo en la luz', get: (j) => ((j.vitrina || {}).dust !== false ? 'Sí' : 'No'), set: (j) => { j.vitrina = j.vitrina || {}; j.vitrina.dust = j.vitrina.dust === false; } },
    { group: 'Animaciones', label: 'Vitrina: la miniatura cambia sola', get: (j) => ((j.vitrina || {}).cambia !== false ? 'Sí' : 'No'), set: (j) => { j.vitrina = j.vitrina || {}; j.vitrina.cambia = j.vitrina.cambia === false; } },
    { group: 'Animaciones', label: 'Vitrina: aro del pedestal', get: (j) => ({ juego: 'Color del juego', tema: 'Color del tema', oro: 'Dorado', blanco: 'Blanco', no: 'No' })[(j.vitrina || {}).ring || 'juego'] || 'Color del juego',
      set: (j, d) => { j.vitrina = j.vitrina || {}; const l = ['juego', 'tema', 'oro', 'blanco', 'no']; j.vitrina.ring = l[(Math.max(0, l.indexOf(j.vitrina.ring || 'juego')) + d + l.length) % l.length]; } },
    { group: 'Animaciones', label: 'Carga: el logo se rellena', get: (j) => (j.bootFill !== false ? 'Sí' : 'No'), set: (j) => { j.bootFill = j.bootFill === false; } },
    { group: 'Animaciones', label: 'Inicio: carátulas que bajan', get: (j) => ((j.splash || {}).mosaic !== false ? 'Sí' : 'No'), set: (j) => { j.splash = j.splash || {}; j.splash.mosaic = j.splash.mosaic === false; } },
    { group: 'Animaciones', label: 'Inicio: GIF de la carpeta inicio', get: (j) => ((j.splash || {}).gifs !== false ? 'Sí' : 'No'), set: (j) => { j.splash = j.splash || {}; j.splash.gifs = j.splash.gifs === false; } },
    { group: 'Animaciones', label: 'Inicio: brillo en el nombre', get: (j) => ((j.splash || {}).shine !== false ? 'Sí' : 'No'), set: (j) => { j.splash = j.splash || {}; j.splash.shine = j.splash.shine === false; } },
    { group: 'Animaciones', label: 'Luz de vitrina en la caja', get: (j) => (j.boxShine === false || (j.boxShine && j.boxShine.enabled === false) ? 'No' : 'Sí'), set: (j) => { const off = j.boxShine === false || (j.boxShine && j.boxShine.enabled === false); j.boxShine = { ...(typeof j.boxShine === 'object' ? j.boxShine : {}), enabled: off }; } },
    { group: 'Fondo', label: 'Partículas de luz', get: (j) => (j.particles === false || (j.particles && j.particles.enabled === false) ? 'No' : 'Sí'), set: (j) => { const off = j.particles === false || (j.particles && j.particles.enabled === false); j.particles = { ...(typeof j.particles === 'object' ? j.particles : {}), enabled: off }; } },
    { group: 'Animaciones', label: 'Logo al entrar en una consola', get: (j) => (j.platformIntro === false || (j.platformIntro && j.platformIntro.enabled === false) ? 'No' : 'Sí'), set: (j) => { const off = j.platformIntro === false || (j.platformIntro && j.platformIntro.enabled === false); j.platformIntro = { ...(typeof j.platformIntro === 'object' ? j.platformIntro : {}), enabled: off }; } },
    { group: 'Fondo', label: 'Tráiler de fondo', get: (j) => ((j.background || {}).trailer !== false ? 'Sí' : 'No'), set: (j) => { j.background = j.background || {}; j.background.trailer = j.background.trailer === false; } },
    { group: 'Animaciones', label: 'Revistas: paso de página', get: (j) => ({ libro: 'Como un librito', hoja: 'Hoja que gira', slide: 'Deslizar', none: 'Sin animación' })[j.magazineTurn || 'libro'],
      set: (j, d) => { j.magazineTurn = cycle(['libro', 'hoja', 'slide', 'none'], j.magazineTurn || 'libro', d); } },
    { group: 'Sonido', label: 'Sonido al entrar (inicio)', get: (j) => (j.enterSound !== false ? 'Sí' : 'No'), set: (j) => { j.enterSound = j.enterSound === false; if (j.enterSound && !playEnterSound()) Theme.play('enter'); } },
    { group: 'Sonido', label: 'Sonidos de cada consola', get: (j) => (j.consoleSounds !== false ? 'Sí' : 'No'), set: (j) => { j.consoleSounds = j.consoleSounds === false; } },
  ];
  let edDraft = null, edDirty = false;
  function renderEditor(el, keep) {
    if (!keep) { edDraft = JSON.parse(JSON.stringify(curTheme.json)); edDirty = false; }
    let g = '';
    el.innerHTML = `<h1 class="settings-title">Editor de tema <small>${esc(curTheme.json.name || curTheme.name)}</small></h1>
      <p class="acc-help">◀ ▶ cambia cada valor y lo ves al momento en toda la app. Para lo que no está aquí, theme.css en la carpeta del tema (TEMAS.md).</p>
      <div class="acc-list ed-list">${EDITOR.map((r, i) => `${r.group !== g ? `<h2 class="acc-group">${esc((g = r.group))}</h2>` : ''}
        <button type="button" class="setting" data-nav data-ed="${i}"><span class="setting-label">${esc(r.label)}</span>
        <span class="setting-value">${r.swatch ? `<i class="ed-swatch" style="background:${esc(r.swatch(edDraft) || 'transparent')}"></i>` : ''}<span class="ed-val">‹ ${esc(r.get(edDraft))} ›</span></span></button>`).join('')}
        <h2 class="acc-group">Guardar</h2>
        <button type="button" class="setting" data-nav data-edact="save"><span class="setting-label">Guardar el tema</span><span class="setting-value">${esc(isDefaultTheme(curTheme.name) ? 'como «Mi ' + (curTheme.json.name || curTheme.name) + '»' : 'en ' + curTheme.name)} ›</span></button>
        <button type="button" class="setting" data-nav data-edact="font"><span class="setting-label">Añadir una fuente</span><span class="setting-value">.ttf, .otf, .woff ›</span></button>
        <button type="button" class="setting" data-nav data-edact="undo"><span class="setting-label">Deshacer los cambios sin guardar</span><span class="setting-value">›</span></button>
        <button type="button" class="setting" data-nav data-edact="folder"><span class="setting-label">Abrir la carpeta de temas</span><span class="setting-value">›</span></button></div>`;
    el.querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => editorChange(b, 1)));
    el.querySelectorAll('[data-edact]').forEach((b) => (b.onclick = () => editorAct(el, b.dataset.edact)));
  }
  const isDefaultTheme = (n) => ['cine', 'orbita', 'provisional'].includes(n);
  function editorChange(b, d) {
    const r = EDITOR[+b.dataset.ed];
    r.set(edDraft, d);
    edDirty = true;
    Theme.apply({ ...curTheme, json: edDraft });
    if (railP) buildPlatformRail(railP.sel);
    b.querySelector('.setting-value').innerHTML = `${r.swatch ? `<i class="ed-swatch" style="background:${esc(r.swatch(edDraft) || 'transparent')}"></i>` : ''}<span class="ed-val">‹ ${esc(r.get(edDraft))} ›</span>`;
    Theme.play('move');
  }
  async function editorAct(el, act) {
    if (act === 'undo') { Theme.apply(curTheme); renderEditor(el); focus(el.querySelector('[data-edact="undo"]'), true); toast('Cambios deshechos'); return; }
    if (act === 'folder') { api.openThemesDir && api.openThemesDir(); return; }
    if (act === 'font') {
      const r = await api.addThemeFont(curTheme.name);
      if (!r) return;
      edDraft.fonts = edDraft.fonts || {}; edDraft.fonts.files = [...(edDraft.fonts.files || []).filter((f) => f.family !== r.family), { family: r.family, src: r.src }];
      edDraft.fonts.title = `"${r.family}", "Segoe UI", sans-serif`;
      edDirty = true; Theme.apply({ ...curTheme, json: edDraft });
      toast(`Fuente «${r.family}» añadida y puesta en los títulos. Guarda el tema para conservarla.`);
      renderEditor(el, true); focus(el.querySelector('[data-edact="font"]'), true); return;
    }
    if (act === 'save') {
      const r = await api.saveTheme(curTheme.name, edDraft);
      if (!r || !r.ok) { toast((r && r.error) || 'No se pudo guardar'); return; }
      state.themes = r.themes || state.themes;
      config.theme = r.name; await api.saveConfig(config);
      curTheme = await api.loadTheme(r.name); applyTheme(curTheme);
      edDirty = false;
      toast(`Tema guardado: ${r.title}`);
      renderEditor(el); focus(el.querySelector('[data-edact="save"]'), true);
    }
  }
  if (api.saveTheme) window.Boxshelf.registerScreen('editor-tema', {
    crumb: ['Ajustes', 'Editor de tema'],
    render(el) { renderEditor(el); setTimeout(() => focus(el.querySelector('[data-ed]'), true), 0); },
    hints: () => [['◀ ▶', 'Cambiar'], ['A', 'Elegir'], ['B', edDirty ? 'Volver (sin guardar)' : 'Volver']],
    onAction(a) {
      const f = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-ed]');
      const el = screenEl('editor-tema');
      const cur = el && el.querySelector('.focused[data-ed]');
      const b = cur || f;
      if (b && (a === 'left' || a === 'right')) { editorChange(b, a === 'left' ? -1 : 1); return true; }
      if (a === 'back' && edDirty) { Theme.apply(curTheme); if (railP) buildPlatformRail(railP.sel); edDirty = false; toast('Cambios sin guardar descartados'); }
      return false;
    },
  });

  // ---------- Catálogos de consolas (GitHub) ----------
  // Solo bajan las fichas (texto); las imágenes se bajan de su origen la primera vez que se ven.
  let catList = [], catBusy = false, catConfirm = '';
  const mb = (b) => (b ? (b / 1048576).toLocaleString('es', { maximumFractionDigits: 1 }) + ' MB' : '');
  function catState(c) {
    if (catBusy === c.id) return 'bajando…';
    if (catConfirm === c.id) return 'Pulsa otra vez para quitarlo';
    if (c.outdated) return 'Actualizar ›';
    if (c.igdb) return c.installed ? 'Desde IGDB ✓' : 'Crear desde IGDB (tus claves) ›';
    return c.installed ? 'Instalado ✓' : `Descargar${c.bytes ? ' · ' + mb(c.bytes) : ''} ›`;
  }
  async function renderCatalogs(el, keepId) {
    el.innerHTML = `<h1 class="settings-title">Catálogos de consolas</h1>
      <p class="acc-help">Se bajan de GitHub solo las fichas de los juegos. Las carátulas, logos y fondos se descargan de su origen la primera vez que los ves y se quedan guardados.</p>
      <div class="acc-list cat-list"><p class="acc-help">Buscando catálogos…</p></div>`;
    const r = await api.catalogsList();
    const box = el.querySelector('.cat-list');
    const only = api.igdbOnly ? await api.igdbOnly() : [];
    if ((!r || !r.ok) && !only.length) { box.innerHTML = `<p class="acc-help">${esc((r && r.error) || 'No se pudo conectar con GitHub')}</p>`; return; }
    catList = [...((r && r.ok && r.list) || []), ...only.map((o) => ({ ...o, igdb: true, games: 0 }))];
    catList.sort((a, b) => (+a.year || 9999) - (+b.year || 9999));
    const missing = catList.filter((c) => !c.igdb && (!c.installed || c.outdated));
    box.innerHTML = (missing.length > 1 ? `<button type="button" class="setting" data-nav data-cat="*"><span class="setting-label">Descargar todos</span><span class="setting-value">${missing.length} consolas ›</span></button>` : '')
      + catList.map((c) => `<button type="button" class="setting" data-nav data-cat="${esc(c.id)}"><span class="setting-label">${esc(c.name)}${c.year ? ` <small>${c.year}</small>` : ''}</span>
        <span class="setting-value">${c.games ? c.games.toLocaleString('es') + ' juegos · ' : ''}${esc(catState(c))}</span></button>`).join('');
    box.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => catAct(el, b.dataset.cat)));
    focus(box.querySelector(`[data-cat="${keepId || ''}"]`) || box.querySelector('[data-cat]'), true);
  }
  let catChanged = false;
  async function catAct(el, id) {
    if (catBusy) return;
    const ids = id === '*' ? catList.filter((c) => !c.igdb && (!c.installed || c.outdated)).map((c) => c.id) : [id];
    const c = catList.find((x) => x.id === id);
    if (c && c.installed && !c.outdated) {
      if (catConfirm !== id) { catConfirm = id; renderCatRow(el, c); return; }
      catConfirm = '';
      await api.catalogRemove(id); catChanged = true;
      toast(`${c.name} quitado`); return renderCatalogs(el, id);
    }
    catConfirm = '';
    const peso = (k) => { const c = catList.find((y) => y.id === k); return (c && c.bytes) || 0; }, total = ids.reduce((n, k) => n + peso(k), 0);
    let antes = 0; // 3.4.4: el porcentaje de «Descargar todos» es el de todas
    for (const x of ids) {
      catBusy = x; const cx = catList.find((k) => k.id === x); renderCatRow(el, cx);
      const r = cx && cx.igdb ? await api.igdbCatalog(x) : await api.catalogInstall(x, { antes, total });
      antes += peso(x);
      catBusy = false;
      if (!r || !r.ok) { toast((r && r.error) || 'No se pudo bajar'); break; }
      catChanged = true; toast(`${r.name}: ${r.games.toLocaleString('es')} juegos añadidos`);
    }
    renderCatalogs(el, id);
  }
  function renderCatRow(el, c) {
    const v = c && el.querySelector(`[data-cat="${c.id}"] .setting-value`);
    if (v) v.textContent = (c.games ? c.games.toLocaleString('es') + ' juegos · ' : '') + catState(c);
  }
  if (api.catalogsList) {
    window.Boxshelf.registerScreen('catalogos', {
      crumb: ['Ajustes', 'Catálogos'],
      render(el) { catChanged = false; catConfirm = ''; renderCatalogs(el); },
      hints: () => [['A', 'Descargar / quitar'], ['B', catChanged ? 'Volver y recargar' : 'Volver']],
      onAction(a) {
        if (a === 'back' && catChanged) { toast('Cargando los catálogos…'); setTimeout(() => location.reload(), 300); return true; }
        if (a !== 'accept') catConfirm = '';
        return false;
      },
    });
    if (api.onCatalogProgress) api.onCatalogProgress(toastAvance);
    if (api.onEscondidosListo) api.onEscondidosListo(() => toast('PS4 y Switch: ya tengo las notas de IGDB. Al volver a abrir relicario saldrán solo los buenos.'));
    if (api.onCatalogsUpdated) api.onCatalogsUpdated((n) => toast(`Catálogos actualizados: ${n.join(', ')}. Se verán la próxima vez que abras relicario.`));
    // Consolas nuevas publicadas: instaladas solas (si tenías todas) o aviso para bajarlas en Catálogos.
    if (api.onCatalogsNew) api.onCatalogsNew((r) => {
      const list = (n) => n.length > 3 ? `${n.slice(0, 3).join(', ')} y ${n.length - 3} más` : n.join(', ');
      if (r.installed && r.installed.length) toast(`Consolas nuevas en el archivo: ${list(r.installed)}. Saldrán la próxima vez que abras relicario.`);
      if (r.available && r.available.length) setTimeout(() => toast(`Hay ${r.available.length === 1 ? 'una consola nueva' : r.available.length + ' consolas nuevas'}: ${list(r.available)}. Bájalas en Ajustes → Catálogos de consolas.`), r.installed && r.installed.length ? 6000 : 0);
    });
  }

  // ---------- Cuentas (ScreenScraper, IGDB) ----------
  // Las claves se guardan en Relicario-datos/cuentas.json; contraseñas y secretos van cifrados y aquí solo se ve si están puestos.
  const ACCOUNTS = [
    ['ScreenScraper', 'Tu cuenta de screenscraper.fr', [
      ['screenscraper.user', 'Usuario'], ['screenscraper.password', 'Contraseña', true],
      ['screenscraper.devid', 'ID de desarrollador'], ['screenscraper.devpassword', 'Contraseña de desarrollador', true]]],
    ['IGDB', 'Credenciales de Twitch para IGDB (dev.twitch.tv)', [
      ['igdb.clientId', 'Client ID'], ['igdb.clientSecret', 'Client Secret', true]]],
    ['Steam', 'Tu clave (steamcommunity.com/dev/apikey) y tu perfil', [
      ['steam.apiKey', 'Clave de API', true], ['steam.id', 'Tu perfil (SteamID64 o enlace)']]],
    ['RetroAchievements', 'Tu usuario y tu clave web (retroachievements.org → Settings → Keys)', [
      ['ra.user', 'Usuario'], ['ra.apiKey', 'Clave web (Web API Key)', true]]],
  ];
  const OSK_FULL = 'abcdefghijklmnopqrstuvwxyz0123456789-_.@!#$%&*+=?/'.split('');
  let acc = {}, accEdit = null;
  async function renderAccounts(el) {
    acc = (await api.accountsGet()) || {};
    accEdit = null;
    el.innerHTML = `<h1 class="settings-title">Cuentas</h1>
      <p class="acc-help">Las usa el importador para descargar datos y arte. Se guardan solo en este PC${acc.encrypted ? '; contraseñas y secretos van cifrados' : ''}.</p>
      <div class="acc-list">${ACCOUNTS.map(([name, sub, fields]) => `<h2 class="acc-group">${esc(name)} <small>${esc(sub)}</small></h2>
        ${fields.map(([k, label, secret]) => `<button type="button" class="setting" data-nav data-acc="${k}">
          <span class="setting-label">${esc(label)}</span>
          <span class="setting-value">${secret ? (acc[k] ? '••••••••' : 'Sin poner') : esc(acc[k] || 'Sin poner')}</span></button>`).join('')}`).join('')}</div>
      <div class="acc-edit" hidden><label class="acc-edit-label"></label><input class="acc-input" autocomplete="off" spellcheck="false">
        <p class="acc-edit-help">Intro para guardar, Esc para cancelar. Déjalo vacío y guarda para borrarlo.</p><div class="osk-full"></div></div>`;
    el.querySelectorAll('[data-acc]').forEach((b) => (b.onclick = () => editAccount(el, b.dataset.acc)));
    // 2.21.4: probar las claves de ScreenScraper cuando quieras (debajo de las suyas).
    const last = el.querySelector('[data-acc="screenscraper.devpassword"]');
    if (last && api.ssTest) {
      last.insertAdjacentHTML('afterend', '<button type="button" class="setting" data-nav data-sstest><span class="setting-label">Probar las claves de ScreenScraper</span><span class="setting-value">›</span></button>');
      el.querySelector('[data-sstest]').onclick = () => { Theme.play('accept'); toast('Probando ScreenScraper…'); testSS(); };
    }
    focus(el.querySelector('[data-acc]'), true);
  }
  function editAccount(el, key) {
    const f = ACCOUNTS.flatMap((a) => a[2]).find((x) => x[0] === key);
    const box = el.querySelector('.acc-edit'), inp = box.querySelector('.acc-input'), osk = box.querySelector('.osk-full');
    accEdit = key;
    box.hidden = false;
    box.querySelector('.acc-edit-label').textContent = f[1];
    inp.type = f[2] ? 'password' : 'text';
    inp.value = f[2] ? '' : acc[key] || '';
    let upper = false;
    const paint = () => {
      osk.innerHTML = OSK_FULL.map((k) => `<button type="button" data-nav data-k="${esc(k)}">${esc(upper ? k.toUpperCase() : k)}</button>`).join('')
        + `<button type="button" data-nav data-k="shift" class="wide${upper ? ' on' : ''}">Mayús</button>`
        + (f[2] ? '<button type="button" data-nav data-k="show" class="wide">Ver</button>' : '')
        + '<button type="button" data-nav data-k="del" class="wide">⌫</button><button type="button" data-nav data-k="ok" class="wide ok">Guardar</button>';
      osk.querySelectorAll('button').forEach((b) => (b.onclick = () => {
        const k = b.dataset.k;
        if (k === 'ok') return saveAccount(el);
        if (k === 'shift') { upper = !upper; paint(); focus(osk.querySelector('[data-k="shift"]'), true); return; }
        if (k === 'show') { inp.type = inp.type === 'password' ? 'text' : 'password'; return; }
        inp.value = k === 'del' ? inp.value.slice(0, -1) : inp.value + (upper ? k.toUpperCase() : k);
      }));
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); saveAccount(el); } };
    const pad = !document.body.classList.contains('touch') && navigator.getGamepads && [...navigator.getGamepads()].some(Boolean);
    osk.hidden = !pad;
    if (pad) { paint(); focus(osk.querySelector('button'), true); } else { inp.focus(); }
    renderHints();
  }
  function testSS() {
    if (!api.ssTest) return Promise.resolve();
    return api.ssTest().then((r) => {
      if (r && r.ok && r.badUser) { ssReady = true; toast('ScreenScraper: claves de desarrollador correctas ✓. Tu usuario o tu contraseña normal no los acepta: funciona sin ellos, pero baja de uno en uno, sin tus hilos. Pon el usuario (no el correo) y la contraseña con los que entras en screenscraper.fr.'); }
      else if (r && r.ok) { ssReady = true; toast(`ScreenScraper: claves correctas ✓${r.user ? ' · ' + r.user : ''}${r.threads ? ` · ${r.threads} ${r.threads === 1 ? 'hilo' : 'hilos'}` : ''}${r.max ? ` · ${r.today.toLocaleString('es')} de ${r.max.toLocaleString('es')} peticiones hoy` : ''}`); }
      else if (r && r.nokeys) toast('ScreenScraper: faltan el ID y la contraseña de desarrollador');
      else toast((r && r.error) || 'ScreenScraper: no se ha podido conectar');
    }).catch(() => {});
  }
  async function saveAccount(el) {
    const key = accEdit, v = el.querySelector('.acc-input').value;
    await api.accountsSet(key, v);
    Theme.play('accept');
    toast(v.trim() ? 'Guardado' : 'Borrado');
    // 2.9.2: con las dos claves de IGDB puestas, se prueban al momento y se avisa si Twitch o IGDB no las aceptan.
    if (key.startsWith('igdb.') && api.igdbTest) {
      emit('igdb-keys');
      api.igdbTest().then((r) => {
        if (r && r.ok) toast('IGDB: claves correctas ✓');
        else if (r && !r.nokeys) toast('IGDB: ' + (r.error || 'no se ha podido conectar'));
      }).catch(() => {});
    }
    // 2.21.4: igual con ScreenScraper, en cuanto están el ID y la contraseña de desarrollador.
    if (key.startsWith('screenscraper.')) testSS();
    await renderAccounts(el);
    focus(el.querySelector(`[data-acc="${key}"]`), true);
    renderHints();
  }
  function closeAccountEdit(el) {
    const key = accEdit; accEdit = null;
    el.querySelector('.acc-edit').hidden = true;
    el.querySelector('.acc-input').blur();
    focus(el.querySelector(`[data-acc="${key}"]`), true);
    renderHints();
  }
  if (api.accountsGet) window.Boxshelf.registerScreen('cuentas', {
    crumb: ['Ajustes', 'Cuentas'],
    render(el) { renderAccounts(el); },
    hints: () => (accEdit ? [['A', 'Escribir'], ['B', 'Cancelar']] : [['A', 'Cambiar'], ['B', 'Volver']]),
    onAction(a) {
      if (accEdit && a === 'back') { closeAccountEdit(screenEl('cuentas')); Theme.play('back'); return true; }
      return false;
    },
  });

  // ---------- Pantallas de extensiones ----------
  function openExtScreen(name) {
    const def = ext.screens[name]; if (!def) return;
    let el = screenEl(name);
    if (!el) {
      el = document.createElement('section');
      el.className = 'screen'; el.dataset.screen = name;
      document.querySelector('#now-playing').before(el);
    }
    el.innerHTML = '';
    try { def.render(el); } catch (e) { console.error(e); }
    push(name);
  }
  function refreshAll() {
    if (railP) buildPlatformRail(railP.sel);
    if (currentPlatform && railG) buildGameRail(railG.sel);
    reenfoca();
    if (current() === 'detail' && game) {
      const i = focusIndex();
      TABS = tabsFor(game);
      $('#tabs').innerHTML = TABS.map(([id, label]) => `<button type="button" data-tab="${id}">${label}</button>`).join('');
      $('#tabs').querySelectorAll('button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
      setTab(TABS.some(([id]) => id === tab) ? tab : 'info', true);
      focus(navItems()[i], true);
    }
    if (current() && ext.screens[current()]) { const el = screenEl(current()); el.innerHTML = ''; ext.screens[current()].render(el); focus(navItems()[0], true); }
  }

  // ---------- Explorar: búsqueda, línea del tiempo, estudios y compositores ----------
  const norm = (t) => { t = String(t ?? ''); return (/[^\x00-\x7f]/.test(t) ? t.normalize('NFD').replace(/[̀-ͯ]/g, '') : t).toLowerCase(); };

  // Estudios y personas: los que trae el importador ("entities" + "credits") y, para los juegos sin
  // créditos, los que salen de desarrolla/distribuye y de los compositores de sus bandas sonoras.
  const ROLE_ES = { developer: 'Desarrolla', publisher: 'Distribuye', porting: 'Adaptación', supporting: 'Colabora',
    composer: 'Música', arranger: 'Arreglos', performer: 'Interpretación', lyricist: 'Letras' };
  const ents = new Map(), entByName = new Map(), entAlias = new Map();
  // Un mismo estudio escrito de varias formas («Sega» / «SEGA» / «Sega ???», «Konami Co., Ltd.», «Ubi Soft» / «Ubisoft»)
  // es uno solo: se comparan sin mayúsculas, signos, espacios ni «Inc.», «Corp.», «Ltd.»…
  const entKey = (name) => norm(name).replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(co|corp|corporation|inc|ltd|limited|llc|kk|gmbh|sa|plc|the)\b/g, ' ').replace(/\s+/g, '');
  const entOf = (id) => ents.get(id) || entAlias.get(id);
  function entity(name, kind, extra) {
    const key = entKey(name) || norm(name).trim();
    if (!key) return null;
    let e = entByName.get(key);
    if (e && extra && extra.id && extra.id !== e.id) entAlias.set(extra.id, e);
    // Se queda el nombre más limpio (sin «???» ni comillas).
    if (e && /[?"]/.test(e.name) && !/[?"]/.test(name)) e.name = String(name).trim();
    if (!e) {
      e = { id: extra && extra.id || 'n:' + key, name: String(name).replace(/\s*\?{2,}\s*$/, '').replace(/^"(.*)"$/, '$1').trim() || String(name).trim(), kind, roles: new Set(), games: new Set(), albums: new Set(), ...(extra || {}) };
      e.roles = new Set(); e.games = new Set(); e.albums = new Set();
      entByName.set(key, e); ents.set(e.id, e);
    }
    return e;
  }
  for (const e of lib.entities || []) entity(e.name, e.kind === 'person' ? 'person' : 'company', { id: e.id, description: e.description, country: e.country, image: e.image });
  const splitNames = (t) => String(t || '').split(/\s*(?:\/|,|;| & | y | and )\s*/).map((x) => x.trim()).filter(Boolean);
  for (const g of lib.games) {
    const credits = g.credits || [];
    for (const c of credits) {
      const e = entOf(c.entity); if (!e) continue;
      e.roles.add(c.role); e.games.add(g);
    }
    if (!credits.some((c) => c.role === 'developer')) for (const n of splitNames(g.developer)) { const e = entity(n, 'company'); e.roles.add('developer'); e.games.add(g); }
    if (!credits.some((c) => c.role === 'publisher')) for (const n of splitNames(g.publisher)) { const e = entity(n, 'company'); e.roles.add('publisher'); e.games.add(g); }
    for (const al of g.soundtracks) for (const n of splitNames(al.composers)) {
      if (/^melod/i.test(n)) continue;
      const e = entity(n, 'person'); e.roles.add('composer'); e.games.add(g); e.albums.add(al.title);
    }
  }
  const entityList = (kind) => [...ents.values()].filter((e) => e.games.size && (kind === 'person'
    ? e.kind === 'person' || [...e.roles].some((r) => ['composer', 'arranger', 'performer', 'lyricist'].includes(r))
    : e.kind === 'company' && [...e.roles].some((r) => ['developer', 'publisher', 'porting', 'supporting'].includes(r))))
    .sort((a, b) => collator.compare(a.name, b.name));
  // Juego → sus estudios y músicos, en el orden de siempre.
  const deJuego = preparado(() => ents.size, function* () {
    const m = new Map(); let n = 0;
    for (const e of ents.values()) { for (const g of e.games) (m.get(g) || m.set(g, []).get(g)).push(e); if (++n % 100 === 0) yield; }
    return m;
  }, { prisa: true });
  const creditsOf = (g) => deJuego.ya().get(g) || [];
  // Pestaña Info: estudios y músicos del juego, pulsables para ver todo lo que hicieron.
  function creditsHtml(g) {
    const cs = creditsOf(g);
    if (!cs.length) return '';
    const rolesFor = (e) => {
      const own = (g.credits || []).filter((c) => c.entity === e.id).map((c) => c.role);
      return (own.length ? own : [...e.roles]).map((r) => ROLE_ES[r] || r).join(' · ');
    };
    return `<div class="info-credits">${cs.map((e) => `<button type="button" class="credit" data-nav data-entity="${esc(e.id)}"><b>${esc(e.name)}</b><small>${esc(rolesFor(e))}</small><span class="credit-n">${e.games.size}</span></button>`).join('')}</div>`;
  }
  function openEntity(e) {
    const gs = [...e.games].sort((a, b) => (a.year || 9999) - (b.year || 9999) || collator.compare(a.title, b.title));
    const roles = [...e.roles].map((r) => ROLE_ES[r] || r).join(' · ');
    openCollection({ id: 'e-' + e.id, name: e.name, games: gs, kicker: roles });
    toast(`${e.name}: ${gs.length} ${gs.length === 1 ? 'juego' : 'juegos'}${e.albums.size ? ` · ${e.albums.size} bandas sonoras` : ''}`);
  }

  // Texto en el que se busca, por juego (título, versiones, estudios, música, género, año…).
  const hay = new Map();
  const haystack = (g) => {
    if (!hay.has(g)) hay.set(g, norm([g.title, ...g.versions.map((v) => v.title), g.developer, g.publisher, g.genre, g.year,
      platformOf(g).name, ...creditsOf(g).map((e) => e.name), ...g.soundtracks.map((a) => a.composers + ' ' + a.title)].join(' | ')));
    return hay.get(g);
  };
  // Los textos de todos los juegos y los juegos por título: con ellos, buscar no para la pantalla.
  const paraBuscar = preparado(() => lib.games.length, function* () {
    while (!deJuego.paso()) yield;
    let n = 0;
    for (const g of lib.games) { haystack(g); susRegiones(g); if (++n % 50 === 0) yield; }
    return yield* ordena(lib.games, (a, b) => collator.compare(a.title, b.title));
  });
  const regionsOf = (g) => [...new Set([g.region, ...g.versions.map((v) => v.region)].flatMap((r) => String(r || '').split(/\s*[,/]\s*/)).filter(Boolean))];

  // ----- Búsqueda y filtros -----
  const uniq = (arr) => [...new Set(arr.filter((x) => x !== '' && x != null))];
  let regiones = null, regionesDe = -1; const regionesG = new Map(); // las regiones de cada juego se sacan una vez
  const susRegiones = (g) => regionesG.get(g) || regionesG.set(g, regionsOf(g)).get(g);
  function todasRegiones() {
    if (regionesDe !== lib.games.length) { regionesDe = lib.games.length; const s = new Set(); for (const g of lib.games) for (const x of susRegiones(g)) s.add(x); regiones = [...s].sort(collator.compare); }
    return regiones;
  }
  const FILTERS = [
    { id: 'platform', label: 'Consola', values: () => lib.platforms.map((p) => p.id), show: (v) => platformById.get(v).name, test: (g, v) => g.platform === v },
    { id: 'decade', label: 'Década', values: () => uniq(lib.games.map((g) => g.year && Math.floor(g.year / 10) * 10)).sort(), show: (v) => `Años ${String(v).slice(2)}`, test: (g, v) => g.year && Math.floor(g.year / 10) * 10 === v },
    { id: 'year', label: 'Año', values: () => uniq(lib.games.filter((g) => !search.f.decade || Math.floor(g.year / 10) * 10 === search.f.decade).map((g) => g.year)).sort(), show: (v) => String(v), test: (g, v) => g.year === v },
    { id: 'genre', label: 'Género', values: () => genres().keys, show: (v) => genres().names.get(v) || v, test: (g, v) => genreKey(g.genre) === v },
    { id: 'region', label: 'Región', values: () => todasRegiones(), show: (v) => v, test: (g, v) => susRegiones(g).includes(v) },
    { id: 'composer', label: 'Compositor', values: () => entityList('person').map((e) => e.id), show: (v) => ents.get(v).name, test: (g, v) => ents.get(v).games.has(g) },
    { id: 'studio', label: 'Estudio', values: () => entityList('company').map((e) => e.id), show: (v) => ents.get(v).name, test: (g, v) => ents.get(v).games.has(g) },
    { id: 'has', label: 'Con', values: () => Object.keys(HAS), show: (v) => HAS[v][0], test: (g, v) => HAS[v][1](g) },
  ];
  const HAS = { manual: ['Manual', (g) => !!(g.manualPages.length || g.manualUrl)], ost: ['Banda sonora', (g) => !!g.soundtracks.length],
    video: ['Tráiler o vídeo', (g) => !!(g.video || g.trailers.length)], back: ['Contraportada', (g) => g.art.some((a) => a.type === 'box_back')] };
  // Orden de los resultados (el primero es el de siempre).
  // Se parte de los juegos ya puestos por título, así que cada orden solo dice lo que va antes que el título.
  const SORTS = [['Título', null],
    ['Más antiguos', (a, b) => (a.year || 9999) - (b.year || 9999)],
    ['Más recientes', (a, b) => (b.year || 0) - (a.year || 0)],
    ['Consola', (a, b) => lib.platforms.indexOf(platformOf(a)) - lib.platforms.indexOf(platformOf(b))]];
  const search = { q: '', f: {}, sort: 0 };
  // Géneros: «Beat 'em up» y «Beat'em Up» son el mismo. Se muestra la forma más usada.
  const genreKey = (t) => norm(t).replace(/[^a-z0-9]+/g, '');
  let genreCache = null;
  function genres() {
    if (genreCache) return genreCache;
    const count = new Map();
    for (const g of lib.games) if (g.genre) { const k = genreKey(g.genre); if (!k) continue; const m = count.get(k) || count.set(k, new Map()).get(k); m.set(g.genre, (m.get(g.genre) || 0) + 1); }
    const names = new Map([...count].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
    return (genreCache = { names, keys: [...names.keys()].sort((a, b) => collator.compare(names.get(a), names.get(b))) });
  }
  function searchResults() {
    const words = norm(search.q).split(/\s+/).filter(Boolean);
    const fs = FILTERS.filter((f) => search.f[f.id] != null), orden = SORTS[search.sort || 0][1];
    const res = paraBuscar.ya().filter((g) => fs.every((f) => f.test(g, search.f[f.id])) && words.every((w) => haystack(g).includes(w)));
    return orden ? res.sort(orden) : res;
  }
  function openSearch() {
    const el = screenEl('search');
    el.innerHTML = `<div class="search">
      <div class="search-main">
        <h1 class="search-title">Buscar</h1>
        <div class="search-field" data-nav data-act="type"><span class="search-icon">⌕</span>
          <input id="search-input" type="search" autocomplete="off" spellcheck="false" placeholder="Título, estudio, compositor…" value="${esc(search.q)}"></div>
        <div class="filters">${FILTERS.filter((f) => f.values().length > 1).map((f) => `<div class="filter" data-nav data-filter="${f.id}"><span class="filter-label">${f.label}</span><span class="filter-value"></span></div>`).join('')}
          <div class="filter filter-sort" data-nav data-filter="sort"><span class="filter-label">Ordenar por</span><span class="filter-value"></span></div></div>
        <div class="search-actions"><button type="button" class="btn search-go" data-nav data-act="go"></button><button type="button" class="btn" data-nav data-act="clear">Borrar filtros</button></div>
      </div>
      <div class="search-preview" id="search-preview"></div>
      <div class="filter-pick nav-trap" id="filter-pick" hidden></div>
      <div class="osk-mini nav-trap" id="osk-mini" hidden></div>
    </div>`;
    const inp = $('#search-input');
    inp.addEventListener('input', () => { search.q = inp.value; paintSearch(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); inp.blur(); move('down'); } });
    el.querySelector('[data-act="type"]').onclick = (e) => { if (e.target !== inp) startTyping(); };
    el.querySelector('[data-act="go"]').onclick = () => showResults();
    el.querySelector('[data-act="clear"]').onclick = () => { search.q = ''; search.f = {}; inp.value = ''; paintSearch(); toast('Filtros borrados'); };
    el.querySelectorAll('.filter').forEach((r) => (r.onclick = () => cycleFilter(r.dataset.filter, 1)));
    push('search');
    paintSearch();
  }
  function cycleFilter(id, d) {
    if (id === 'sort') { search.sort = ((search.sort || 0) + d + SORTS.length) % SORTS.length; Theme.play('move'); paintSearch(); return; }
    const f = FILTERS.find((x) => x.id === id), vals = [null, ...f.values()];
    const i = vals.indexOf(search.f[id] ?? null);
    search.f[id] = vals[(i + d + vals.length) % vals.length];
    if (id === 'decade') search.f.year = null;
    Theme.play('move'); paintSearch();
  }
  let searchTimer = null;
  function paintSearch() {
    const el = screenEl('search');
    for (const f of FILTERS) {
      const v = search.f[f.id];
      const row = el.querySelector(`[data-filter="${f.id}"]`);
      if (!row) continue;
      row.classList.toggle('active', v != null);
      row.querySelector('.filter-value').textContent = `‹ ${v == null ? 'Todos' : f.show(v)} ›`;
    }
    const sr = el.querySelector('[data-filter="sort"]');
    if (sr) { sr.classList.toggle('active', !!search.sort); sr.querySelector('.filter-value').textContent = `‹ ${SORTS[search.sort || 0][0]} ›`; }
    if (!$('#osk-mini').hidden) { if (paraBuscar.hecho()) paintSuggest(); else paraBuscar.pronto().then(() => { if (!$('#osk-mini').hidden) paintSuggest(); }); }
    clearTimeout(searchTimer);
    const turno = searchTimer = setTimeout(async () => {
      if (!paraBuscar.hecho()) { await paraBuscar.pronto(); if (turno !== searchTimer) return; }
      const res = searchResults();
      el.querySelector('.search-go').textContent = res.length ? `Ver ${res.length.toLocaleString('es')} ${res.length === 1 ? 'juego' : 'juegos'}` : 'Sin resultados';
      paintPreview(res);
    }, 120);
  }
  // Vista previa de la búsqueda: solo juegos con carátula, en miniatura (la misma caché que el inicio), con fundido.
  // Si una no carga se cambia por la siguiente de los resultados, y solo se pintan las filas que caben enteras.
  function paintPreview(res) {
    const box = $('#search-preview'); if (!box) return;
    const gen = String((+box.dataset.gen || 0) + 1); box.dataset.gen = gen;
    const mini = (src) => /^boxshelf:/.test(src) ? src + (src.includes('?') ? '&' : '?') + 'mini=1' : src;
    const withCover = res.filter((g) => g.cover);
    const list = withCover.length ? withCover : res;
    let next = 0;
    const tile = (g) => `<div class="cover-mini" title="${esc(g.title)}">${g.cover ? `<img src="${esc(mini(g.cover))}" alt="" decoding="async">` : `<span>${esc(g.title)}</span>`}</div>`;
    const first = list.slice(0, 24); next = first.length;
    box.innerHTML = first.map(tile).join('') + (res.length > first.length ? `<div class="cover-more">+${(res.length - first.length).toLocaleString('es')}</div>` : '');
    const fit = () => {
      if (box.dataset.gen !== gen) return;
      const bottom = box.getBoundingClientRect().bottom;
      box.querySelectorAll('.cover-mini, .cover-more').forEach((t) => { t.style.display = ''; });
      const tiles = [...box.querySelectorAll('.cover-mini')];
      let shown = 0;
      for (const t of tiles) { if (t.getBoundingClientRect().bottom > bottom + 1) t.style.display = 'none'; else shown++; }
      const more = box.querySelector('.cover-more');
      if (more) { more.textContent = `+${(res.length - shown).toLocaleString('es')}`; if (more.getBoundingClientRect().bottom > bottom + 1) { more.style.display = 'none'; const last = tiles[shown - 1]; if (last && res.length > shown) { last.style.display = 'none'; more.style.display = ''; more.textContent = `+${(res.length - shown + 1).toLocaleString('es')}`; last.after(more); } } }
    };
    box.querySelectorAll('.cover-mini img').forEach((img) => img.addEventListener('error', function swap() {
      if (box.dataset.gen !== gen) return;
      const g = list[next++];
      if (!g || !g.cover) { img.closest('.cover-mini').remove(); fit(); return; }
      img.closest('.cover-mini').title = g.title;
      img.classList.remove('ld'); img.src = mini(g.cover);
    }));
    requestAnimationFrame(fit);
  }
  function showResults() {
    const res = searchResults();
    if (!res.length) { toast('No hay juegos con esos filtros'); return; }
    const parts = [search.q && `“${search.q}”`, ...FILTERS.filter((f) => search.f[f.id] != null).map((f) => f.show(search.f[f.id]))].filter(Boolean);
    openCollection({ id: 'search', name: parts.length ? parts.join(' · ') : 'Todos los juegos', games: res });
  }
  // Teclado en pantalla para escribir con el mando (filas como un teclado de verdad). X borra, Y pone un espacio,
  // Start termina. Encima salen los juegos que ya encajan, para ir directo a uno. Con teclado físico o táctil se escribe directamente.
  const OSK_ROWS = ['1234567890', 'qwertyuiop', 'asdfghjklñ', "zxcvbnm-.'"];
  const OSK_KEYS = OSK_ROWS.join('').split('');
  function oskKey(k) {
    const inp = $('#search-input');
    if (k === 'ok') { closeOsk(true); return; }
    search.q = k === 'del' ? search.q.slice(0, -1) : (k === ' ' && (!search.q || search.q.endsWith(' '))) ? search.q : search.q + k;
    inp.value = search.q; paintSearch(); Theme.play('move');
  }
  function closeOsk(go) {
    const o = $('#osk-mini'); o.hidden = true;
    focus(screenEl('search').querySelector(go ? '.search-go' : '.search-field'), true);
  }
  function paintSuggest() {
    const box = $('#osk-sug'); if (!box) return;
    const words = norm(search.q).split(/\s+/).filter(Boolean);
    const res = words.length && search.q.trim().length >= 2 ? searchResults() : [];
    // Primero los que empiezan por lo escrito.
    const w0 = norm(search.q);
    const top = res.filter((g) => norm(g.title).startsWith(w0)).concat(res.filter((g) => !norm(g.title).startsWith(w0))).slice(0, 3);
    const had = focused && box.contains(focused);
    box.innerHTML = top.map((g, i) => `<button type="button" data-nav data-sug="${i}"><b>${esc(g.title)}</b><small>${esc([platformOf(g).name, g.year].filter(Boolean).join(' · '))}</small></button>`).join('')
      || `<span class="osk-sug-empty">${search.q.trim().length >= 2 ? 'Nada todavía' : 'Escribe y aquí salen juegos'}</span>`;
    box.querySelectorAll('[data-sug]').forEach((b) => (b.onclick = () => { $('#osk-mini').hidden = true; Theme.play('accept'); openGame(top[+b.dataset.sug]); }));
    if (had) focus(box.querySelector('[data-sug]') || $('#osk-mini [data-k]'), true);
  }
  function startTyping() {
    const inp = $('#search-input');
    if (document.body.classList.contains('touch') || !navigator.getGamepads || ![...navigator.getGamepads()].some(Boolean)) { inp.focus(); return; }
    const o = $('#osk-mini');
    o.innerHTML = '<div class="osk-sug" id="osk-sug"></div>' + OSK_KEYS.map((k) => `<button type="button" data-nav data-k="${esc(k)}">${esc(k)}</button>`).join('')
      + '<button type="button" data-nav data-k=" " class="wide">Espacio <kbd>Y</kbd></button><button type="button" data-nav data-k="del" class="wide">⌫ <kbd>X</kbd></button><button type="button" data-nav data-k="ok" class="wide ok">Listo</button>';
    o.hidden = false;
    o.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => oskKey(b.dataset.k)));
    paintSuggest();
    focus(o.querySelector('[data-k="q"]'), true);
  }

  // Lista para elegir el valor de un filtro (X sobre el filtro): todas las opciones con cuántos juegos quedan en cada una.
  let pickCtx = null;
  function filterCounts(f) {
    const saved = search.f[f.id]; search.f[f.id] = null;
    const savedYear = f.id === 'decade' ? search.f.year : undefined; if (f.id === 'decade') search.f.year = null;
    const base = searchResults();
    search.f[f.id] = saved; if (f.id === 'decade') search.f.year = savedYear;
    const counts = new Map(), all = base.length === lib.games.length, set = all ? null : new Set(base);
    if (f.id === 'composer' || f.id === 'studio') {
      for (const id of f.values()) { const e = ents.get(id); let n = 0; if (all) n = e.games.size; else for (const g of e.games) if (set.has(g)) n++; counts.set(id, n); }
    } else for (const v of f.values()) { let n = 0; for (const g of base) if (f.test(g, v)) n++; counts.set(v, n); }
    return { counts, total: base.length };
  }
  function openPicker(id) {
    const f = FILTERS.find((x) => x.id === id); if (!f) return;
    const { counts, total } = filterCounts(f);
    const cur = search.f[id] ?? null;
    let vals = f.values().filter((v) => counts.get(v) || v === cur);
    // Estudios y compositores: los que más juegos tienen, primero.
    if (id === 'composer' || id === 'studio') vals = vals.sort((a, b) => counts.get(b) - counts.get(a) || collator.compare(f.show(a), f.show(b)));
    const list = [null, ...vals];
    pickCtx = { id, list, f, byCount: id === 'composer' || id === 'studio' };
    const o = $('#filter-pick');
    o.innerHTML = `<div class="pick-head"><span class="filter-label">${esc(f.label)}</span><small>${vals.length.toLocaleString('es')} opciones</small></div>
      <div class="pick-list">${list.map((v, i) => `<button type="button" class="pick-row${v === cur ? ' on' : ''}" data-nav data-pick="${i}"><span>${esc(v == null ? 'Todos' : f.show(v))}</span><span class="pick-n">${(v == null ? total : counts.get(v) || 0).toLocaleString('es')}</span></button>`).join('')}</div>`;
    o.hidden = false;
    o.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => choosePick(+b.dataset.pick)));
    Theme.play('accept');
    focus(o.querySelector('.pick-row.on') || o.querySelector('.pick-row'), true);
  }
  function choosePick(i) {
    const { id, list } = pickCtx;
    search.f[id] = list[i];
    if (id === 'decade') search.f.year = null;
    closePicker(); paintSearch(); Theme.play('accept');
  }
  function closePicker() {
    const o = $('#filter-pick'), id = pickCtx && pickCtx.id;
    o.hidden = true; o.innerHTML = ''; pickCtx = null;
    if (id) focus(screenEl('search').querySelector(`[data-filter="${id}"]`), true);
  }
  // En la lista: LB/RB saltan 10, LT/RT saltan a la letra siguiente.
  function pickJump(action) {
    const rows = [...$('#filter-pick').querySelectorAll('[data-pick]')];
    let i = Math.max(0, rows.indexOf(focused));
    if (action === 'prev' || action === 'next') i += action === 'next' ? 10 : -10;
    else if (pickCtx && pickCtx.byCount) i += action === 'pageNext' ? 50 : -50;
    else {
      const d = action === 'pageNext' ? 1 : -1, first = (r) => norm(r.textContent).charAt(0), c = first(rows[i]);
      let k = i + d; while (k > 0 && k < rows.length - 1 && first(rows[k]) === c) k += d;
      if (d < 0) while (k > 1 && first(rows[k - 1]) === first(rows[k])) k--;
      i = k;
    }
    focus(rows[Math.max(0, Math.min(rows.length - 1, i))]); Theme.play('move');
  }

  // ----- Línea del tiempo -----
  let railT = null, years = [];
  function openTimeline() {
    const byYear = new Map();
    for (const g of lib.games) if (g.year) (byYear.get(g.year) || byYear.set(g.year, []).get(g.year)).push(g);
    years = [...byYear.keys()].sort((a, b) => a - b).map((y) => ({ id: 'y' + y, year: y, name: String(y),
      games: byYear.get(y).sort((a, b) => collator.compare(a.title, b.title)) }));
    for (const y of years) y.siblings = years;
    const el = screenEl('timeline');
    el.innerHTML = `<div class="hero"><div class="hero-kicker"></div><h1 class="hero-title"></h1><p class="hero-text"></p></div>
      <div class="timeline-axis" id="timeline-axis"></div><div class="rail" id="timeline-rail"></div>`;
    railT = null;
    push('timeline');
    railT = new Rail($('#timeline-rail'), years.length, (k) => {
      const y = years[k], n = document.createElement('div');
      n.className = 'year-card';
      n.innerHTML = `<b class="year-num">${y.year}</b><span class="year-count">${y.games.length.toLocaleString('es')} ${y.games.length === 1 ? 'juego' : 'juegos'}</span>
        <span class="year-covers">${y.games.filter((g) => g.cover).slice(0, 4).map((g) => `<img src="${esc(g.cover)}" alt="" loading="lazy">`).join('')}</span>`;
      return n;
    }, {
      mode: 'rail', before: 4, after: 12,
      onSelect: (i) => {
        const y = years[i]; if (!y) return;
        const plats = uniq(y.games.map((g) => platformOf(g).name));
        const pick = y.games.find((g) => g.cover || g.background) || y.games[0];
        setHero('timeline', `${Math.floor(y.year / 10) * 10}s`, String(y.year), `${y.games.length.toLocaleString('es')} ${y.games.length === 1 ? 'juego' : 'juegos'} · ${plats.slice(0, 5).join(', ')}${plats.length > 5 ? '…' : ''}`);
        if (pick) { const bd = backdropOf(pick); setBackground('y-' + y.year, bd.src, platformOf(pick).color, bd.kind); Theme.tint(pick.cover, platformOf(pick).color); }
        const ax = $('#timeline-axis');
        const first = years[0].year, last = years[years.length - 1].year;
        ax.innerHTML = `<span>${first}</span><i style="--p:${last > first ? (y.year - first) / (last - first) : 0}"></i><span>${last}</span>`;
      },
      onAccept: (i) => openCollection(years[i]),
    });
    railT.set(0);
    railT.refresh();
  }
  // LB/RB: al primer año de la década anterior o siguiente.
  function jumpDecade(d) {
    if (!railT || !years.length) return;
    const dec = (y) => Math.floor(y.year / 10);
    const cur = dec(years[railT.sel]);
    const target = d > 0 ? years.find((y) => dec(y) > cur) : [...years].reverse().find((y) => dec(y) < cur);
    if (!target) return;
    railT.set(years.findIndex((y) => dec(y) === dec(target))); Theme.play('move');
  }

  // ----- Estudios y compositores -----
  let peopleKind = 'company';
  function openPeople(kind) {
    if (kind) peopleKind = kind;
    const list = entityList(peopleKind);
    const el = screenEl('people');
    el.innerHTML = `<div class="people-head"><h1 class="search-title">${peopleKind === 'person' ? 'Compositores y música' : 'Estudios'}</h1>
      <nav class="tabs people-tabs"><button type="button" data-kind="company" class="${peopleKind === 'company' ? 'on' : ''}">Estudios</button><button type="button" data-kind="person" class="${peopleKind === 'person' ? 'on' : ''}">Compositores</button></nav>
      <span class="people-count">${list.length.toLocaleString('es')}</span></div>
      <div class="people-grid">${list.map((e, i) => `<div class="person" data-nav data-i="${i}">${e.image ? `<img src="${esc(e.image)}" alt="">` : `<span class="person-initial">${esc(letterOf({ title: e.name }))}</span>`}
        <span class="person-text"><b>${esc(e.name)}</b><small>${esc([...e.roles].map((r) => ROLE_ES[r] || r).join(' · '))}</small></span>
        <span class="person-n">${e.games.size}</span></div>`).join('') || '<p class="empty">Todavía no hay datos.</p>'}</div>`;
    el.querySelectorAll('.people-tabs button').forEach((b) => (b.onclick = () => switchPeople(b.dataset.kind)));
    el.querySelectorAll('.person').forEach((p) => (p.onclick = () => openEntity(list[+p.dataset.i])));
    if (current() !== 'people') push('people'); else { focus(navItems()[0], true); renderCrumb(); renderHints(); }
  }
  function switchPeople(kind) { if (kind !== peopleKind) { Theme.play('move'); openPeople(kind); } }
  function jumpPeopleLetter(d) {
    const items = navItems(); if (!items.length) return;
    const i = Math.max(0, items.indexOf(focused));
    const letter = (el) => letterOf({ title: el.querySelector('b').textContent });
    const cur = letter(items[i]);
    let j = i;
    if (d > 0) { while (j < items.length && letter(items[j]) === cur) j++; } else { while (j > 0 && letter(items[j - 1]) === cur) j--; if (j === i && j > 0) { j--; const p = letter(items[j]); while (j > 0 && letter(items[j - 1]) === p) j--; } }
    if (items[j]) { focus(items[j]); Theme.play('move'); }
  }

  // ----- Sagas -----
  // Todas las entregas de una saga juntas y por orden. La saga sale del catálogo (franquicia de libretro o de IGDB);
  // si un juego no la trae, se deduce del título («Final Fantasy III» → Final Fantasy) y se une a la saga que ya
  // tenga ese nombre. Una saga necesita al menos dos títulos distintos (el mismo juego en varias consolas no cuenta).
  const sagaKeyOf = (t) => norm(String(t || '').replace(/\(.*?\)|\[.*?\]/g, ' ').split(/\s*:\s+|\s+[-–]\s+/)[0])
    .replace(/^the\s+/, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+(\d{1,3}|[ivx]{1,5}|ii|zero|advance|ds|3d|64|gb|portable|remix|plus|deluxe|dx|hd)$/g, '')
    .replace(/\s+(\d{1,3}|[ivx]{1,5})$/, '').replace(/\s+(part|no|vol|episode|chapter)$/, '').replace(/\s+/g, ' ').trim();
  const SAGA_SKIP = /\b(\d+\s*-?\s*in\s*-?\s*\d+|\d+\s+games?\b|games? in one|game pack|double pack|combo pack|collection|compilation|anthology|vol\.?\s*\d*$)|^\d+\s+in\b|action replay|gameshark|code ?breaker|cheats?\b|codes\b|\bdemo\b|kiosk|sampler|\blive\b/i;
  const SEQUEL = /\s(\d{1,2}|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)(\s|:|$)/i;
  const sagasHechas = preparado(() => lib.games.length, hazSagas, { prisa: true });
  const sagas = () => sagasHechas.ya();
  function* hazSagas() {
    const fromTitle = new Map();
    let n = 0;
    for (const g of lib.games) {
      if (++n % 200 === 0) yield;
      if (!g.franchise) continue;
      const k = sagaKeyOf(g.title); if (!k) continue;
      const m = fromTitle.get(k) || fromTitle.set(k, new Map()).get(k);
      m.set(g.franchise, (m.get(g.franchise) || 0) + 1);
    }
    const best = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const byKey = new Map();
    for (const g of lib.games) {
      if (++n % 200 === 0) yield;
      if (!g.franchise && SAGA_SKIP.test(g.title)) continue; // recopilatorios («2 Games in One», «3-in-1»…)
      // 2.21.3: los de PS4 y Switch (catálogo de IGDB) ya traen su saga de IGDB: si no la traen, no se adivina por el
      // título (un «Golf» cualquiera de PS4 se metía en la saga Mario por el Golf de NES).
      if (!g.franchise && /^igdb-/.test(String(g.id))) continue;
      const tk = sagaKeyOf(g.title);
      const name = g.franchise || (fromTitle.has(tk) ? best(fromTitle.get(tk)) : '');
      const key = name ? 'f:' + norm(name) : tk.length >= 3 ? 't:' + tk : '';
      if (!key) continue;
      const s = byKey.get(key) || byKey.set(key, { key, name, games: [], titles: new Set() }).get(key);
      s.games.push(g); s.titles.add(norm(g.title).replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9ñ]+/g, ''));
      if (SEQUEL.test(String(g.title).replace(/\(.*?\)|\[.*?\]/g, ''))) s.sequel = true;
    }
    const list = [];
    for (const s of byKey.values()) {
      if (++n % 50 === 0) yield;
      // Las deducidas por título piden tres títulos distintos, o dos si uno es una continuación («… 2», «… II»).
      if (s.titles.size < 2 || (!s.name && s.titles.size < 3 && !s.sequel)) { byKey.delete(s.key); continue; }
      if (!s.name) { // nombre de la saga deducida: el título más corto, sin el subtítulo
        const t = s.games.map((g) => String(g.title).replace(/\(.*?\)|\[.*?\]/g, '').split(/\s*:\s+|\s+[-–]\s+/)[0].trim()).sort((a, b) => a.length - b.length)[0];
        s.name = t.replace(/\s+(\d{1,3}|[IVX]{1,5})$/, '').replace(/\s+(Part|No\.?|Vol\.?|Episode|Chapter)$/i, '');
      }
      s.games.sort((a, b) => (a.year || 9999) - (b.year || 9999) || collator.compare(a.title, b.title));
      const ys = s.games.map((g) => g.year).filter(Boolean);
      s.years = ys.length ? (Math.min(...ys) === Math.max(...ys) ? String(ys[0]) : `${Math.min(...ys)} – ${Math.max(...ys)}`) : '';
      s.cover = (s.games.find((g) => g.cover) || {}).cover || '';
      s.plats = new Set(s.games.map((g) => g.platform)).size;
      list.push(s);
    }
    list.sort((a, b) => collator.compare(a.name, b.name));
    const ofGame = new Map();
    for (const s of list) for (const g of s.games) ofGame.set(g, s);
    return { list, byKey, ofGame };
  }
  function sagaHtml(g) {
    const s = sagas().ofGame.get(g);
    if (!s) return '';
    const i = s.games.indexOf(g);
    return `<div class="info-credits info-saga"><button type="button" class="credit" data-nav data-saga="${esc(s.key)}"><b>Saga ${esc(s.name)}</b><small>Entrega ${i + 1} de ${s.games.length} · ${esc(s.years)}</small><span class="credit-n">${s.games.length}</span></button></div>`;
  }
  function openSaga(s) {
    if (!s) return;
    openCollection({ id: 'saga-' + s.key, name: s.name, games: s.games, kicker: 'Saga' });
    toast(`${s.name}: ${s.games.length} juegos${s.years ? ` · ${s.years}` : ''}`);
  }
  function openSagas() {
    const { list } = sagas();
    const el = screenEl('sagas');
    el.innerHTML = `<div class="people-head"><h1 class="search-title">Sagas</h1><span class="people-count">${list.length.toLocaleString('es')}</span></div>
      <div class="people-grid">${list.map((s, i) => `<div class="person saga" data-nav data-i="${i}">${s.cover ? `<img src="${esc(s.cover)}" alt="" loading="lazy">` : `<span class="person-initial">${esc(letterOf({ title: s.name }))}</span>`}
        <span class="person-text"><b>${esc(s.name)}</b><small>${esc([s.years, s.plats > 1 ? `${s.plats} consolas` : ''].filter(Boolean).join(' · '))}</small></span>
        <span class="person-n">${s.games.length}</span></div>`).join('') || '<p class="empty">Todavía no hay sagas en el archivo.</p>'}</div>`;
    el.querySelectorAll('.saga').forEach((p) => (p.onclick = () => { Theme.play('accept'); openSaga(list[+p.dataset.i]); }));
    push('sagas');
  }

  // ----- Un día como hoy -----
  // Juegos que salieron tal día como hoy (mes y día del catálogo o de IGDB), del más antiguo al más nuevo.
  function todayGames(d = new Date()) {
    const m = d.getMonth() + 1, day = d.getDate();
    return lib.games.filter((g) => g.month === m && g.day === day && g.year)
      .sort((a, b) => a.year - b.year || collator.compare(a.title, b.title));
  }
  const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function openToday() {
    const gs = todayGames(), d = new Date();
    if (!gs.length) { toast('Hoy no salió ningún juego del archivo (que se sepa)'); return; }
    openCollection({ id: 'hoy', name: `${d.getDate()} de ${MONTHS_ES[d.getMonth()]}`, games: gs, kicker: 'Un día como hoy' });
  }

  // ---------- 0.27: sonidos originales de cada consola ----------
  // Los pone el usuario en Relicario-datos/sonidos/<consola>/ (arranque, mover, aceptar, atras). Mientras estás en una
  // consola (en el menú sobre ella, en su lista, en la ficha de uno de sus juegos o en su Museo) suenan los suyos; el
  // que falte usa el sonido normal. Al entrar en la consola suena su arranque. Editor de tema → Sonido (consoleSounds).
  let conSounds = {}, bootAudio = null, bootTimer = null;
  // 1.1.1: sonido al entrar, uno al azar de Relicario-datos/sonidos/entrar/. Se deja cargado antes para que suene al instante.
  let enterNext = null;
  const pickEnter = () => {
    const list = conSounds._enter || [];
    if (!list.length) { enterNext = null; return; }
    enterNext = new Audio(list[Math.floor(Math.random() * list.length)]); enterNext.preload = 'auto'; enterNext.load();
  };
  function playEnterSound() {
    if (!enterNext || config.ui.sounds === false) return false;
    const a = enterNext; a.volume = Math.min(1, (config.ui.volume ?? 0.5) * (Theme.json.soundVolume ?? 0.6) * 1.6);
    a.play().catch(() => Theme.play('enter'));
    pickEnter();
    return true;
  }
  if (api.consoleSounds) api.consoleSounds().then((m) => { conSounds = m || {}; pickEnter(); }).catch(() => {});
  window.Boxshelf.consoleBootMedia = (id) => { const m = conSoundsOn() ? conSounds[id] || {} : {}; return { video: m.video || '', sound: m.boot || '' }; }; // 3.6.0: ext/meter-consola.js
  const conSoundsOn = () => Theme.json.consoleSounds !== false && config.ui.sounds !== false;
  function activePid() {
    const sc = current();
    if (sc === 'platforms') return railP && railP.sel < railPlats().length ? railPlats()[railP.sel].id : null;
    if (sc === 'games') return currentPlatform && !currentPlatform.games ? currentPlatform.id : null;
    if (sc === 'detail' || sc === 'viewer') return game && game.platform;
    if (sc === 'museo') return (museoL()[museoI] || {}).id;
    return null;
  }
  if (Theme.setSoundResolver) Theme.setSoundResolver((name) => {
    if (!conSoundsOn()) return null;
    const m = conSounds[activePid()];
    return (m && m[name]) || null;
  });
  // Devuelve true si la consola tiene sonido de arranque (y lo pone, bajando un poco la música mientras suena).
  function consoleBoot(p) {
    const url = p && conSoundsOn() && (conSounds[p.id] || {}).boot;
    if (!url) return false;
    if (bootAudio) { bootAudio.pause(); bootAudio = null; }
    clearTimeout(bootTimer);
    const a = new Audio(url);
    a.volume = Math.min(1, (config.ui.volume ?? 0.5) * (Theme.json.soundVolume ?? 0.6) * 1.6);
    const done = () => { if (bootAudio === a) { bootAudio = null; clearTimeout(bootTimer); Music.duck(false); } };
    a.onended = done; a.onerror = done;
    bootAudio = a; Music.duck(true);
    bootTimer = setTimeout(done, 20000);
    a.play().catch(done);
    return true;
  }
  // 0.28.3: en el Museo de consolas suena el arranque de la consola que estás viendo (al entrar y al cambiar con LB RB,
  // cortando el anterior). Se corta al salir del Museo. El de entrar en la consola desde el menú sigue igual.
  var museoBootT = null, museoBootOn = false; // var: show() la lee antes de llegar aquí
  function stopBoot() {
    clearTimeout(museoBootT); museoBootOn = false;
    if (bootAudio) { const a = bootAudio; bootAudio = null; clearTimeout(bootTimer); a.pause(); Music.duck(false); }
  }
  function museoBoot() {
    clearTimeout(museoBootT);
    if (museoBootOn) stopBoot();
    museoBootT = setTimeout(() => { if (current() === 'museo' && consoleBoot(museoL()[museoI])) museoBootOn = true; }, 450);
  }

  // ======================================================================================================
  // 0.25: Estanterías propias, Museo de consolas, Ruleta y Galería de manuales (Explorar).
  // Todo es añadido: pantallas nuevas (registerScreen) y una pestaña nueva en la ficha; no cambia lo que había.
  // ======================================================================================================
  const miniSrc = (src) => (/^boxshelf:/.test(src || '') ? src + (src.includes('?') ? '&' : '?') + 'mini=1' : src || '');
  const normT = (t) => norm(t).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
  let gameIdx = null;
  const gameById = (id) => {
    if (!gameIdx || gameIdx.size !== lib.games.length) gameIdx = new Map(lib.games.map((g) => [g.id, g]));
    return gameIdx.get(id);
  };
  // Teclado en pantalla para poner nombres (estanterías). Con teclado de verdad se escribe directamente.
  let nameEd = null;
  function nameEditor(host, { label, value = '', extra = [] }, done) {
    closeNameEditor(true);
    const box = document.createElement('div');
    box.className = 'acc-edit nav-trap shelf-edit';
    box.innerHTML = `<label class="acc-edit-label">${esc(label)}</label><input class="acc-input" maxlength="40" autocomplete="off" spellcheck="false">
      <div class="osk-full"></div>${extra.length ? `<div class="shelf-edit-btns">${extra.map((x, i) => `<button type="button" class="btn" data-nav data-x="${i}">${esc(x.label)}</button>`).join('')}</div>` : ''}
      <p class="acc-edit-help">Intro o Guardar para terminar · B o Esc para cancelar</p>`;
    host.appendChild(box);
    const inp = box.querySelector('input'), osk = box.querySelector('.osk-full');
    inp.value = value;
    const keys = 'abcdefghijklmnñopqrstuvwxyz0123456789'.split('').concat(['-', '.', ',', '!', '?', "'"]);
    let upper = !value;
    const save = () => { const v = inp.value.trim(); if (!v) { Theme.play('back'); return; } closeNameEditor(true); done(v); };
    const paint = () => {
      osk.innerHTML = keys.map((k) => `<button type="button" data-nav data-k="${esc(k)}">${esc(upper ? k.toUpperCase() : k)}</button>`).join('')
        + `<button type="button" data-nav data-k="shift" class="wide${upper ? ' on' : ''}">Mayús</button><button type="button" data-nav data-k=" " class="wide">Espacio</button>`
        + '<button type="button" data-nav data-k="del" class="wide">⌫</button><button type="button" data-nav data-k="ok" class="wide ok">Guardar</button>';
      osk.querySelectorAll('button').forEach((b) => (b.onclick = () => {
        const k = b.dataset.k;
        if (k === 'ok') return save();
        if (k === 'shift') { upper = !upper; paint(); focus(osk.querySelector('[data-k="shift"]'), true); return; }
        inp.value = k === 'del' ? inp.value.slice(0, -1) : (inp.value + (upper ? k.toUpperCase() : k)).slice(0, 40);
        if (upper && k !== 'del' && k !== ' ') { upper = false; const i = [...osk.children].indexOf(b); paint(); focus(osk.children[i], true); }
      }));
    };
    paint();
    box.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => { closeNameEditor(true); extra[+b.dataset.x].run(); }));
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } };
    nameEd = { box, prev: focused, key: (k) => { const b = osk.querySelector(`[data-k="${k}"]`); if (b) b.click(); } };
    const pad = navigator.getGamepads && [...navigator.getGamepads()].some(Boolean);
    if (pad || document.body.classList.contains('touch')) focus(osk.querySelector('button'), true); else { focus(null); inp.focus(); }
    renderHints();
  }
  function closeNameEditor(silent) {
    if (!nameEd) return false;
    const { box, prev } = nameEd; nameEd = null;
    box.remove();
    if (!silent) { Theme.play('back'); if (prev && prev.isConnected) focus(prev, true); }
    renderHints();
    return true;
  }
  // Mientras se escribe un nombre: B cierra, X borra, Y pone un espacio, Start guarda.
  function nameEditorAction(a) {
    if (!nameEd) return false;
    if (a === 'back') return closeNameEditor();
    if (a === 'mark') { nameEd.key('del'); return true; }
    if (a === 'music') { nameEd.key(' '); return true; }
    if (a === 'menu') { nameEd.key('ok'); return true; }
    if (['prev', 'next', 'pagePrev', 'pageNext'].includes(a)) return true;
    return false;
  }
  const NAME_HINTS = [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['Start', 'Guardar'], ['B', 'Cancelar']];

  // ---------- Estanterías propias ----------
  // Colecciones hechas por ti («RPG de mi infancia», «Joyas raras»…). Se guardan en Relicario-datos/usuario (estanterias.json).
  let shelves = [], shelfSel = 0;
  (async () => { try { const d = await api.storeGet('estanterias'); if (d && Array.isArray(d.shelves)) shelves = d.shelves; } catch (e) { /* sin datos */ } })();
  const saveShelves = () => Promise.resolve(api.storeSet('estanterias', { shelves })).catch(() => {});
  const shelfGames = (s) => (s ? s.games.map(gameById).filter(Boolean) : []);
  function newShelf(name, gid) {
    const s = { id: 'e' + Date.now().toString(36), name, games: gid ? [gid] : [] };
    shelves.push(s); saveShelves();
    return s;
  }
  // 1.1.3: Relic crea estanterías y añade juegos (siempre después de que pulses A para confirmar).
  window.Boxshelf.shelves = {
    list: () => shelves.map((s) => ({ id: s.id, name: s.name, games: s.games.slice() })),
    add: (name, ids) => { const s = newShelf(name); s.games = [...new Set(ids || [])]; saveShelves(); return s.id; },
    addGames: (id, ids) => { const s = shelves.find((x) => x.id === id); if (!s) return false; const before = s.games.slice(); s.games = [...new Set([...s.games, ...ids])]; saveShelves(); return before; },
    setGames: (id, ids) => { const s = shelves.find((x) => x.id === id); if (s) { s.games = ids.slice(); saveShelves(); } },
    remove: (id) => { const i = shelves.findIndex((x) => x.id === id); if (i >= 0) { shelves.splice(i, 1); saveShelves(); } },
    open: (id) => { const i = shelves.findIndex((x) => x.id === id); if (i >= 0) shelfSel = i; openExtScreen('estanterias'); },
  };
  function renderShelves(el) {
    if (shelfSel >= shelves.length) shelfSel = Math.max(0, shelves.length - 1);
    el.innerHTML = `<div class="shelves">
      <aside class="shelves-side"><div class="hero-kicker">Mis estanterías</div>
        <div class="shelves-list">${shelves.map((s, i) => `<button type="button" class="shelf-item${i === shelfSel ? ' sel' : ''}" data-nav data-shelf="${i}"><span>${esc(s.name)}</span><small>${s.games.length}</small></button>`).join('')}
        <button type="button" class="shelf-item shelf-new" data-nav data-newshelf>＋ Nueva estantería</button></div></aside>
      <div class="shelves-main"></div></div>`;
    paintShelf(el);
    el.querySelectorAll('[data-shelf]').forEach((b) => {
      b.onclick = () => { const first = el.querySelector('.shelves-main [data-g]'); if (first) focus(first); };
      b.addEventListener('bs-focus', () => { if (shelfSel !== +b.dataset.shelf) { shelfSel = +b.dataset.shelf; el.querySelectorAll('.shelf-item').forEach((x) => x.classList.toggle('sel', x === b)); paintShelf(el); } });
    });
    el.querySelector('[data-newshelf]').onclick = () => nameEditor(el, { label: 'Nombre de la estantería' }, (name) => {
      newShelf(name); shelfSel = shelves.length - 1; renderShelves(el); focus(el.querySelector(`[data-shelf="${shelfSel}"]`), true);
      toast('Estantería creada. Añade juegos desde su ficha, pestaña Estanterías');
    });
  }
  function paintShelf(el) {
    const main = el.querySelector('.shelves-main'), s = shelves[shelfSel];
    if (!s) {
      main.innerHTML = `<div class="shelves-empty"><h1 class="hero-title">Tus estanterías</h1>
        <p>Junta los juegos como tú quieras: «RPG de mi infancia», «Joyas raras», «Los que tenía»…</p>
        <p>Crea una a la izquierda y añade juegos desde la ficha de cada uno, en la pestaña <b>Estanterías</b>.</p></div>`;
      return;
    }
    const gs = shelfGames(s), plats = [...new Set(gs.map((g) => platformOf(g).name))];
    main.innerHTML = `<div class="hero-kicker">Estantería · ${gs.length} ${gs.length === 1 ? 'juego' : 'juegos'}${plats.length ? ' · ' + esc(plats.slice(0, 4).join(', ')) : ''}</div>
      <h1 class="hero-title shelf-title">${esc(s.name)}</h1>
      ${gs.length && window.RelicarioEstanteria ? '<button type="button" class="btn shelf-3d" data-nav data-shelf3d>Ver en 3D</button>' : ''}
      ${gs.length ? `<div class="shelf-wood">${gs.map((g) => `<div class="shelf-slot"><button type="button" class="shelf-game" data-nav data-g="${esc(g.id)}" title="${esc(g.title)}">${g.cover ? `<img src="${esc(miniSrc(g.cover))}" alt="" loading="lazy">` : `<span class="shelf-game-t">${esc(g.title)}</span>`}</button></div>`).join('')}</div>`
        : '<p class="shelves-hint">Está vacía. Abre la ficha de un juego y en la pestaña <b>Estanterías</b> márcala.</p>'}`;
    const b3 = main.querySelector('[data-shelf3d]'); // 3.5.0: tus estanterías de lomo, una balda por estantería
    if (b3) b3.onclick = () => window.RelicarioEstanteria.open(shelves.map((x) => ({ id: x.id, name: x.name, games: shelfGames(x) })), { balda: s.id, miga: ['Mis estanterías', 'En 3D'] });
    main.querySelectorAll('[data-g]').forEach((b) => {
      const g = gameById(b.dataset.g);
      b.onclick = () => openGame(g);
      b.addEventListener('bs-focus', () => { setBackground('shelf-g-' + g.id, g.cover, platformOf(g).color, 'cover'); renderHints(); });
    });
    shelfBg();
  }
  function shelfBg() {
    const s = shelves[shelfSel], bg = shelfGames(s).find((g) => g.cover);
    if (s) setBackground('shelf-' + s.id, bg ? bg.cover : null, bg ? platformOf(bg).color : '#20242e', 'cover');
  }
  window.Boxshelf.registerScreen('estanterias', {
    crumb: ['Explorar', 'Mis estanterías'],
    render: (el) => { renderShelves(el); setTimeout(() => { focus(el.querySelector('[data-shelf]') || el.querySelector('[data-newshelf]'), true); renderHints(); }); },
    onShow: () => shelfBg(),
    hints: () => nameEd ? NAME_HINTS
      : focused && focused.dataset.g ? [['A', 'Ver ficha'], ['X', 'Quitar de la estantería'], ['B', 'Volver']]
      : focused && focused.dataset.shelf ? [['A', 'Ver juegos'], ['X', 'Renombrar o borrar'], ['B', 'Volver']]
      : [['A', 'Elegir'], ['B', 'Volver']],
    onAction(a) {
      if (nameEditorAction(a)) return true;
      const el = screenEl('estanterias');
      if (a === 'mark' && focused && focused.dataset.g) {
        const s = shelves[shelfSel], id = focused.dataset.g;
        const items = [...el.querySelectorAll('[data-g]')], i = items.indexOf(focused);
        s.games = s.games.filter((x) => x !== id); saveShelves();
        toast(`Quitado de «${s.name}»`); Theme.play('back');
        renderShelves(el);
        const left = el.querySelectorAll('[data-g]');
        focus(left[Math.min(i, left.length - 1)] || el.querySelector(`[data-shelf="${shelfSel}"]`), true);
        return true;
      }
      if (a === 'mark' && focused && focused.dataset.shelf) {
        const i = +focused.dataset.shelf, s = shelves[i];
        nameEditor(el, { label: 'Renombrar estantería', value: s.name, extra: [{ label: 'Borrar estantería', run: () => {
          shelves.splice(i, 1); saveShelves(); toast(`Estantería «${s.name}» borrada`);
          shelfSel = Math.max(0, i - 1); renderShelves(el); focus(el.querySelector(`[data-shelf="${shelfSel}"]`) || el.querySelector('[data-newshelf]'), true);
        } }] }, (name) => { s.name = name; saveShelves(); renderShelves(el); focus(el.querySelector(`[data-shelf="${i}"]`), true); });
        return true;
      }
      return false;
    },
  });
  // Pestaña de la ficha: en qué estanterías está el juego.
  window.Boxshelf.registerTab({
    id: 'estanterias', label: 'Estanterías',
    render: (g) => `<div class="shelf-tab"><p class="shelf-tab-help">Marca las estanterías donde quieres este juego.</p>
      <div class="shelf-tab-list">${shelves.map((s, i) => `<button type="button" class="setting shelf-tab-item${s.games.includes(g.id) ? ' on' : ''}" data-nav data-si="${i}">
        <span class="setting-label">${esc(s.name)}</span><span class="setting-value">${s.games.includes(g.id) ? '✓ Está' : 'Añadir'} · ${s.games.length}</span></button>`).join('')}
        <button type="button" class="setting shelf-tab-item" data-nav data-si="new"><span class="setting-label">＋ Nueva estantería con este juego</span></button></div></div>`,
    wire(body, g) {
      body.querySelectorAll('[data-si]').forEach((b) => (b.onclick = () => {
        if (b.dataset.si === 'new') {
          return nameEditor(screenEl('detail'), { label: 'Nombre de la estantería' }, (name) => {
            newShelf(name, g.id); toast(`Añadido a «${name}»`); refreshAll();
          });
        }
        const s = shelves[+b.dataset.si], inS = s.games.includes(g.id);
        s.games = inS ? s.games.filter((x) => x !== g.id) : [...s.games, g.id];
        saveShelves(); Theme.play(inS ? 'back' : 'accept');
        toast(inS ? `Quitado de «${s.name}»` : `Añadido a «${s.name}»`);
        b.classList.toggle('on', !inS);
        b.querySelector('.setting-value').textContent = `${inS ? 'Añadir' : '✓ Está'} · ${s.games.length}`;
      }));
    },
    hints: () => (nameEd ? NAME_HINTS : [['LB RB', 'Pestaña'], ['A', 'Añadir o quitar'], ['B', 'Volver']]),
    onAction: (a) => nameEditorAction(a),
  });

  // ---------- Museo de consolas ----------
  // Una ficha por consola: su historia, cifras, modelos, anuncios y juegos clave (renderer/museo-datos.js) con su foto.
  let museoI = 0;
  const MUSEO = window.RELICARIO_MUSEO || {};
  // 3.6.0: detrás de las de tu archivo, las consolas que solo están en el Museo (museo-mas.js).
  const MUSEO_MAS = (window.RELICARIO_MUSEO_MAS || []).map((x) => ({ ...x, extra: true, photo: `museo/${x.id}.webp` }));
  const museoL = () => { const hay = new Set(lib.platforms.map((p) => p.id)); return [...lib.platforms, ...MUSEO_MAS.filter((x) => !hay.has(x.id))]; };
  const museoClave = new Map(); // los candidatos de cada juego clave, ya buscados: recorrer miles de títulos en cada paso se notaba
  function keyGamesOf(p) {
    const gs = gamesOf(p.id), out = [];
    let ya = museoClave.get(p.id);
    if (!ya || ya.gs !== gs || ya.n !== gs.length) {
      const T = gs.map((g) => [normT(g.title), g]);
      ya = { gs, n: gs.length, cands: ((MUSEO[p.id] || {}).keyGames || []).map((t) => { const q = normT(t); return T.filter(([x]) => x.startsWith(q)).map(([, g]) => g); }) };
      museoClave.set(p.id, ya);
    }
    // La carátula se mira cada vez: puede haber llegado o cambiado desde la última.
    for (const cands of ya.cands) { const g = cands.find((x) => x.cover) || cands[0]; if (g && !out.includes(g)) out.push(g); }
    return out;
  }
  // 5.20.0: la foto y las carátulas se preparan antes de que llegues (la consola en la que estás, luego las de al lado y
  // después el resto), y salen ya pintadas y todas a la vez. Antes cada una se pedía al llegar y aparecía cuando podía.
  const MUSEO_CERCA = 4; // a cuántas consolas de distancia se guardan las imágenes listas; más lejos se sueltan
  const museoListo = new Map(); // id → { foto, src, el (la imagen, ya lista), caras: Map(carátula → imagen) }
  const museoHechas = new Map(), museoSin = new Set(); // id → foto con la que ya se preparó; carátulas que no se pueden leer
  let museoVuelve = null, museoDir = 1, museoPrep = false;
  async function imagenLista(src) { const im = new Image(); im.alt = ''; im.src = src; await im.decode(); return im; }
  function museoDe(p) {
    let m = museoListo.get(p.id);
    if (!m || m.src !== (p.photo || '')) {
      m = { src: p.photo || '', el: null, caras: new Map() };
      museoListo.set(p.id, m);
      // Las de museo-mas.js ya vienen sin fondo: no hace falta repasarlas.
      m.foto = !p.photo ? Promise.resolve(null) : (p.extra ? Promise.resolve(p.photo) : cleanPhoto(p.photo)).then(imagenLista)
        .catch(() => imagenLista(p.photo)).catch(() => null).then((im) => (m.el = im));
    }
    return m;
  }
  const museoCara = (m, src) => { // imagen lista de una carátula, o null si no se puede leer
    if (!m.caras.has(src)) { const c = { el: null, hecha: false }; c.espera = museoSin.has(src) ? Promise.resolve(null) : imagenLista(src).catch(() => { museoSin.add(src); return null; }); c.espera = c.espera.then((im) => { c.hecha = true; return (c.el = im); }); m.caras.set(src, c); }
    return m.caras.get(src);
  };
  const museoCaras = (p) => (p.extra ? [] : keyGamesOf(p).filter((g) => g.cover).map((g) => miniSrc(g.cover)));
  async function museoPrepara() { // de una en una y siempre la que más falta hace desde donde estés
    if (museoPrep) return; museoPrep = true;
    try {
      while (current() === 'museo') {
        const L = museoL(), N = L.length, lejos = (k) => { const d = (k - museoI + N) % N; return Math.min(d, N - d); };
        for (const [id] of museoListo) if (lejos(L.findIndex((p) => p.id === id)) > MUSEO_CERCA) museoListo.delete(id);
        // Primero hacia donde vas; las lejanas solo dejan hecho lo lento (foto sin fondo, miniaturas) y se sueltan.
        const orden = L.map((_, k) => k).filter((k) => museoHechas.get(L[k].id) !== (L[k].photo || '') || (lejos(k) <= MUSEO_CERCA && !museoListo.has(L[k].id)))
          .sort((a, b) => lejos(a) - lejos(b) || ((b - museoI) * museoDir > 0 ? 1 : -1));
        if (!orden.length) break;
        const p = L[orden[0]], m = museoDe(p);
        museoHechas.set(p.id, p.photo || '');
        // Una carátula que se esté bajando de internet no para a las demás.
        await Promise.race([Promise.all([m.foto, ...museoCaras(p).map((s) => museoCara(m, s).espera)]), new Promise((ok) => setTimeout(ok, 1500))]);
      }
    } finally { museoPrep = false; }
  }
  function museoPon(el, p) {
    const m = museoDe(p), sitio = el.querySelector('.museo-photo'), fila = el.querySelector('.museo-keyrow'), sigue = () => sitio.isConnected, vale = () => sigue() && m.src === (p.photo || ''); // vale: no ha llegado otra foto mientras
    const foto = (im, entra) => { im.className = 'museo-img' + (entra ? ' entra' : ''); sitio.replaceChildren(im); };
    const logo = () => { if (p.logo) sitio.innerHTML = `<img class="museo-logo-big" src="${esc(p.logo)}" alt="">`; };
    if (m.el) foto(m.el, true);
    else if (!p.photo) logo();
    else {
      // Aún no está: si ya hay una más pequeña de la Biblioteca, sale esa mientras, del mismo tamaño en pantalla.
      let puesta = false;
      if (!p.extra && photoClean.has('720|' + p.photo)) fotoMini(p.photo).then(imagenLista).then((im) => { if (vale() && !m.el) { puesta = true; foto(im, true); } }).catch(() => {});
      m.foto.then((im) => { if (!vale()) return; if (im) foto(im, !puesta); else if (!puesta) logo(); });
    }
    if (!fila) return;
    const B = [...fila.querySelectorAll('[data-c]')].map((b) => [b, museoCara(m, b.dataset.c)]);
    // Cuánto suman de ancho respecto a su alto: con eso la fila entera cabe siempre (las cajas apaisadas de N64, más bajas).
    const mide = () => fila.style.setProperty('--suma', [...fila.children].reduce((n, b) => { const im = b.querySelector('img'); return n + (im ? im.naturalWidth / im.naturalHeight : 0.7); }, 0).toFixed(3));
    const pon = ([b, c]) => { if (c.el) { b.classList.remove('espera'); b.replaceChildren(c.el); } };
    if (B.every(([, c]) => c.hecha)) { B.forEach(pon); mide(); return; }
    // Salen todas juntas; si alguna tarda (se está bajando), las demás no la esperan y ella queda con su título.
    fila.classList.add('esperando');
    Promise.race([Promise.all(B.map(([, c]) => c.espera)), new Promise((ok) => setTimeout(ok, 1200))]).then(() => {
      if (!sigue()) return;
      fila.classList.remove('esperando');
      B.forEach((x) => { pon(x); if (!x[1].el) x[1].espera.then(() => { if (sigue()) { pon(x); mide(); } }); });
      mide();
    });
  }
  // Cómo se ve (Ajustes → Pantalla y tema → «Museo»; config.ui.museo): Juanjo eligió tener los tres, con «Consola en el centro» de serie.
  const MUSEO_ASPECTOS = [['centro', 'Consola en el centro'], ['ancho', 'A lo ancho'], ['clasico', 'El de antes']];
  function museoAspecto() { const v = config.ui && config.ui.museo; return MUSEO_ASPECTOS.some(([id]) => id === v) ? v : 'centro'; }
  window.Boxshelf.registerSetting({
    label: 'Museo', section: 'pantalla',
    value: () => MUSEO_ASPECTOS.find(([id]) => id === museoAspecto())[1],
    change: (d) => {
      const i = MUSEO_ASPECTOS.findIndex(([id]) => id === museoAspecto()), N = MUSEO_ASPECTOS.length;
      config.ui = config.ui || {}; config.ui.museo = MUSEO_ASPECTOS[(i + d + N) % N][0];
    },
  });
  function renderMuseo(el) {
    const L = museoL(), p = L[museoI] || L[0]; if (!p) return;
    const m = p.extra ? p : MUSEO[p.id] || {}, n = gamesOf(p.id).length, keys = p.extra ? [] : keyGamesOf(p);
    const facts = p.extra ? p.facts : [...(m.facts || []), [n.toLocaleString('es'), 'en tu archivo']];
    const asp = museoAspecto();
    el.innerHTML = `<div class="museo mus-${asp}" style="--platform-color:${esc(p.color || '#333')};--letras:${String(p.name).length}">
      ${asp === 'centro' ? `<div class="museo-fondo" aria-hidden="true">${esc(p.name)}</div>` : ''}
      <div class="museo-photo"></div>
      ${window.Visor3D && Visor3D.hayConsola(p) ? '<button type="button" class="museo-chip museo-3d" data-nav>Ver en 3D</button>' : ''}
      <div class="museo-info">
        <div class="hero-kicker">${esc((m.tags || [p.maker, p.year].filter(Boolean)).join(' · '))}</div>
        <h1 class="hero-title museo-title">${esc(p.name)}</h1>
        ${m.text ? `<p class="museo-text">${esc(m.text)}</p>` : ''}
        <div class="museo-facts">${facts.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>
        ${(m.models || []).length ? `<div class="museo-h">Modelos</div><div class="museo-chips">${m.models.map((x) => `<span class="museo-chip">${esc(x)}</span>`).join('')}</div>` : ''}
      </div>
      ${asp === 'ancho' && (m.models || []).length ? `<div class="museo-modelos">${m.models.map(esc).join(' · ')}</div>` : ''}
      ${keys.length ? `<div class="museo-keys"><div class="museo-h">Juegos clave</div><div class="museo-keyrow">${keys.map((g) => `<button type="button" class="museo-key${g.cover ? ' espera' : ''}" data-nav data-g="${esc(g.id)}"${g.cover ? ` data-c="${esc(miniSrc(g.cover))}"` : ''} title="${esc(g.title)}"><span>${esc(g.title)}</span></button>`).join('')}</div></div>` : ''}
      ${p.extra ? `<div class="museo-keys museo-keys-txt" data-nav><div class="museo-h">Juegos clave</div><div class="museo-chips">${p.keyGames.map((x) => `<span class="museo-chip">${esc(x)}</span>`).join('')}</div></div>` : ''}
      <div class="museo-pos">${museoI + 1} / ${L.length}</div></div>`;
    museoPon(el, p);
    const ver = el.querySelector('.museo-3d'); if (ver) ver.onclick = () => Visor3D.openConsola(p);
    el.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => openGame(gameById(b.dataset.g))));
    museoBg();
  }
  function museoBg() { const p = museoL()[museoI]; if (p) { setBackground('museo-' + p.id, p.background || null, p.color); Theme.tint(null, p.color); } }
  function stepMuseo(d) {
    const N = museoL().length; museoI = (museoI + d + N) % N; museoDir = d;
    const el = screenEl('museo'); renderMuseo(el); renderCrumb(); museoBoot(); museoPrepara();
    focus(el.querySelector('[data-g]') || el.querySelector('[data-nav]'), true); Theme.play('move');
  }
  window.Boxshelf.registerScreen('museo', {
    get crumb() { const p = museoL()[museoI]; return ['Explorar', 'Museo', p && p.name]; },
    render: (el) => { renderMuseo(el); museoBoot(); setTimeout(() => { focus(el.querySelector('[data-g]') || el.querySelector('[data-nav]'), true); renderHints(); }); },
    onShow: () => { museoBg(); setTimeout(museoPrepara, 50); },
    hints: () => ((museoL()[museoI] || {}).extra ? [['LB RB', 'Consola'], ['B', 'Volver']] : [['LB RB', 'Consola'], ['A', focused && focused.classList.contains('museo-3d') ? 'Ver en 3D' : 'Ver ficha'], ['X', 'Todos sus juegos'], ['B', 'Volver']]),
    onAction(a) {
      if (a === 'prev' || a === 'next' || a === 'pagePrev' || a === 'pageNext') { stepMuseo(a === 'next' || a === 'pageNext' ? 1 : -1); return true; }
      // «Ver en 3D» queda lejos de las primeras carátulas: arriba va siempre a él, y abajo vuelve a la que estabas.
      const ver = screenEl('museo').querySelector('.museo-3d'), en3d = ver && focused === ver;
      if (a === 'up' && ver && !en3d) { museoVuelve = focused; focus(ver); Theme.play('move'); return true; }
      if (en3d && ['up', 'down', 'left', 'right'].includes(a)) {
        const k = museoVuelve && museoVuelve.isConnected ? museoVuelve : screenEl('museo').querySelector('[data-g]');
        if (a === 'down' && k) { focus(k); Theme.play('move'); }
        return true;
      }
      if (a === 'mark') { const p = museoL()[museoI]; if (p.extra) return true; Theme.play('accept'); openPlatform(p.id); return true; }
      return false;
    },
  });
  function openMuseo() {
    if (railP && railP.sel < railPlats().length) museoI = Math.max(0, lib.platforms.indexOf(railPlats()[railP.sel]));
    window.Boxshelf.openScreen('museo');
  }

  // ---------- Ruleta ----------
  // Un juego al azar entre los que cumplen los filtros. La tira de carátulas gira y frena en el elegido.
  const roul = { plat: 'all', dec: 'all', genre: 'all', rare: false, hit: null, spinning: false };
  const genreOf = (g) => String(g.genre || '').split(/[,/;|]/)[0].trim();
  let roulGenres = null;
  const ROUL_F = {
    plat: ['Consola', () => [['all', 'Todas'], ...lib.platforms.map((p) => [p.id, p.name])]],
    dec: ['Década', () => [['all', 'Todas'], ...[...new Set(lib.games.map((g) => g.year && Math.floor(g.year / 10) * 10).filter(Boolean))].sort().map((d) => [d, d < 2000 ? `los ${String(d).slice(2)}` : `los ${d}`])]],
    genre: ['Género', () => {
      if (!roulGenres) { const c = new Map(); lib.games.forEach((g) => { const x = genreOf(g); if (x) c.set(x, (c.get(x) || 0) + 1); }); roulGenres = [...c].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([x]) => x).sort(collator.compare); }
      return [['all', 'Cualquiera'], ...roulGenres.map((x) => [x, x])];
    }],
    rare: ['Rarezas', () => [[false, 'Todas'], [true, 'Solo de Japón']]],
  };
  const onlyJapan = (g) => { const rs = (g.versions.length ? g.versions.map((v) => v.region) : [g.region]).filter(Boolean); return rs.length > 0 && rs.every((r) => /jap|jp\b/i.test(r) && !/eur|usa|world|spa|ame/i.test(r)); };
  const roulPool = () => lib.games.filter((g) => g.cover && (roul.plat === 'all' || g.platform === roul.plat)
    && (roul.dec === 'all' || (g.year && Math.floor(g.year / 10) * 10 === roul.dec)) && (roul.genre === 'all' || genreOf(g) === roul.genre) && (!roul.rare || onlyJapan(g)));
  function roulChips() {
    return Object.entries(ROUL_F).map(([k, [label, opts]]) => { const o = opts().find(([v]) => v === roul[k]) || opts()[0];
      return `<button type="button" class="museo-chip roul-chip${k === 'rare' && roul.rare ? ' on' : ''}" data-nav data-rf="${k}">${esc(label)}: <b>${esc(o[1])}</b></button>`; }).join('');
  }
  function renderRuleta(el) {
    el.innerHTML = `<div class="roul"><div class="roul-chips">${roulChips()}</div><div class="roul-count"></div>
      <div class="roul-pointer"></div><div class="roul-window"><div class="roul-strip"></div></div>
      <div class="roul-info"></div><div class="roul-actions"><button type="button" class="btn roul-open" data-nav data-open hidden>Ver ficha</button><button type="button" class="btn roul-spin" data-nav data-spin>Girar otra vez</button></div></div>`;
    el.querySelectorAll('[data-rf]').forEach((b) => (b.onclick = () => cycleRoul(b.dataset.rf, 1)));
    el.querySelector('[data-spin]').onclick = () => spinRuleta();
    el.querySelector('[data-open]').onclick = () => { if (roul.hit) openGame(roul.hit); };
    paintRoulCount(el);
  }
  function paintRoulCount(el) { const n = roulPool().length; el.querySelector('.roul-count').textContent = n ? `${n.toLocaleString('es')} ${n === 1 ? 'juego entra' : 'juegos entran'} en la ruleta` : 'Ningún juego cumple estos filtros'; }
  function cycleRoul(k, d) {
    const opts = ROUL_F[k][1](), i = opts.findIndex(([v]) => v === roul[k]);
    roul[k] = opts[(i + d + opts.length) % opts.length][0];
    const el = screenEl('ruleta'), b = el.querySelector(`[data-rf="${k}"]`);
    const tmp = document.createElement('div'); tmp.innerHTML = roulChips();
    const nb = tmp.querySelector(`[data-rf="${k}"]`); b.innerHTML = nb.innerHTML; b.classList.toggle('on', nb.classList.contains('on'));
    paintRoulCount(el); Theme.play('move');
  }
  // 0.27.2: antes de girar se cargan las carátulas (las que no cargan se cambian por otras), y mientras gira se deja
  // preparada la tirada siguiente, para que las carátulas salgan siempre nítidas y no a medio cargar.
  const imgOk = (src, ms = 3000) => new Promise((res) => {
    if (!src) { res(false); return; }
    const im = new Image(); let d = false; const end = (v) => { if (!d) { d = true; res(v); } };
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => end(im.naturalWidth > 0));
    im.onerror = () => end(false); setTimeout(() => end(false), ms); im.src = src;
  });
  const roulKey = () => [roul.plat, roul.dec, roul.genre, roul.rare].join('|');
  async function prepRuleta(pool) {
    const N = 34, at = 29, pickR = () => pool[Math.floor(Math.random() * pool.length)];
    const cand = Array.from({ length: Math.min(80, Math.max(N, pool.length * 2)) }, pickR), good = [];
    // se queda con las primeras que cargan (o con las que hayan cargado en 1,8 s)
    await new Promise((res) => {
      let left = cand.length; const t = setTimeout(res, 1800);
      cand.forEach((g) => imgOk(miniSrc(g.cover), 1800).then((ok) => {
        if (ok && !good.includes(g)) good.push(g);
        if (good.length >= N || --left === 0) { clearTimeout(t); res(); }
      }));
    });
    if (!good.length) good.push(...cand.slice(0, N));
    let hit = null, full = false;
    for (const g of good.slice(0, 2)) if (await imgOk(g.cover, 2000)) { hit = g; full = true; break; }
    if (!hit) hit = good[0];
    const rest = good.filter((g) => g !== hit);
    return { at, hit, full, items: Array.from({ length: N }, (_, i) => (i === at ? hit : rest.length ? rest[i % rest.length] : hit)) };
  }
  function prefetchRuleta() {
    const pool = roulPool(), key = roulKey();
    roul.next = pool.length ? { key, p: prepRuleta(pool) } : null;
  }
  async function spinRuleta() {
    const el = screenEl('ruleta'), pool = roulPool();
    if (roul.spinning) return;
    if (!pool.length) { toast('Ningún juego cumple estos filtros'); return; }
    roul.spinning = true;
    const key = roulKey(), pre = roul.next && roul.next.key === key ? roul.next : { key, p: prepRuleta(pool) };
    roul.next = null;
    let waitT = setTimeout(() => { if (roul.spinning) el.querySelector('.roul-info').innerHTML = '<p class="roul-sub">Preparando la ruleta…</p>'; }, 250);
    const { at, hit, full, items } = await pre.p;
    clearTimeout(waitT);
    if (current() !== 'ruleta') { roul.spinning = false; return; }
    const strip = el.querySelector('.roul-strip'), win = el.querySelector('.roul-window');
    strip.style.transition = 'none'; strip.style.transform = 'translateX(0)';
    strip.innerHTML = items.map((g, i) => `<div class="roul-slot${i === at ? ' is-hit' : ''}"><img src="${esc(i === at && full ? g.cover : miniSrc(g.cover))}" alt="" decoding="sync"></div>`).join('');
    const slot = strip.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(strip).columnGap || 0);
    const target = win.clientWidth / 2 - (at * slot + slot / 2) + (Math.random() - 0.5) * slot * 0.5;
    const instant = document.documentElement.classList.contains('reduce-motion');
    roul.hit = null; el.querySelector('.roul').classList.remove('done');
    prefetchRuleta();
    el.querySelector('.roul-info').innerHTML = '';
    const ob = el.querySelector('[data-open]'); if (focused === ob) focus(el.querySelector('[data-spin]'), true); ob.hidden = true;
    void strip.offsetWidth;
    const T = instant ? 0 : 4200;
    strip.style.transition = instant ? 'none' : `transform ${T}ms cubic-bezier(.08,.6,.12,1)`;
    strip.style.transform = `translateX(${target}px)`;
    // «tic, tic» que se va frenando
    if (!instant) { let t = 0, gap = 50; while (t < T - 600) { setTimeout(() => Theme.play('move'), t); t += gap; gap *= 1.16; } }
    setTimeout(() => {
      // que quede justo centrada
      strip.style.transition = instant ? 'none' : 'transform 260ms ease-out';
      strip.style.transform = `translateX(${win.clientWidth / 2 - (at * slot + slot / 2)}px)`;
      roul.spinning = false; roul.hit = hit;
      if (!full) imgOk(hit.cover, 15000).then((ok) => { const im = ok && roul.hit === hit && el.querySelector('.roul-slot.is-hit img'); if (im) im.src = hit.cover; });
      el.querySelector('.roul').classList.add('done');
      const p = platformOf(hit);
      el.querySelector('.roul-info').innerHTML = `<div class="hero-kicker">${esc([p.name, hit.year, genreOf(hit)].filter(Boolean).join(' · '))}</div>
        <h1 class="hero-title roul-title">${esc(hit.title)}</h1><p class="roul-sub">${esc([hit.developer, hit.publisher].filter((x, i, a) => x && a.indexOf(x) === i).join(' · '))}${onlyJapan(hit) ? ' · solo salió en Japón' : ''}</p>`;
      el.querySelector('[data-open]').hidden = false;
      setBackground('roul-' + hit.id, hit.cover, p.color, 'cover');
      Theme.play('accept');
      if (focused && focused.dataset.spin) focus(el.querySelector('[data-open]'), true);
      renderHints();
    }, T + 20);
  }
  // ---------- 0.28: el circulito del perfil ----------
  // Arriba a la derecha sale tu avatar (o tu inicial). Con el ratón, o con Select en el mando (P en el teclado), abre
  // «Mi perfil»: Mi perfil, Tarjeta, Mi año, Mi mes, Mi historia y Tu vida jugona, que antes estaban en Ajustes.
  const yoItems = () => PROFILE_ITEMS.map(([label, icon, text]) => ({ icon, text, s: ext.settings.find((x) => x.label === label) })).filter((x) => x.s && x.s.accept);
  function paintAvatar() {
    const b = $('#st-avatar'); if (!b) return;
    const P = window.Profile, html = P && P.avatarHtml ? P.avatarHtml(P.data && P.data.avatar, 'st-av') : '';
    b.hidden = !yoItems().length;
    if (html && b.dataset.html !== html) { b.innerHTML = html; b.dataset.html = html; }
  }
  function openYo() { if (!yoItems().length) return; Theme.play('accept'); window.Boxshelf.openScreen('yo'); }
  // 5.9.0: la pantalla «yo» (arte a pantalla completa) está en ext/yo.js.
  { const b = $('#st-avatar'); if (b) b.onclick = () => { if (current() !== 'yo') openYo(); }; }
  setTimeout(paintAvatar, 1500); setTimeout(paintAvatar, 5000);

  window.Boxshelf.registerScreen('ruleta', {
    crumb: ['Explorar', 'Ruleta'],
    render: (el) => { renderRuleta(el); setTimeout(() => { focus(el.querySelector('[data-spin]'), true); renderHints(); spinRuleta(); }, 350); },
    onShow: () => { if (roul.hit) setBackground('roul-' + roul.hit.id, roul.hit.cover, platformOf(roul.hit).color, 'cover'); },
    hints: () => focused && focused.dataset.rf ? [['◀ ▶', 'Cambiar filtro'], ['X', 'Girar'], ['B', 'Volver']]
      : [['A', focused && focused.dataset.open ? 'Ver ficha' : 'Girar'], ['X', 'Girar otra vez'], ...(roul.hit ? [['Y', 'Ver ficha']] : []), ['▲', 'Filtros'], ['B', 'Volver']],
    onAction(a) {
      if (a === 'mark') { spinRuleta(); return true; }
      if (a === 'music' && roul.hit && !roul.spinning) { Theme.play('accept'); openGame(roul.hit); return true; }
      if ((a === 'left' || a === 'right') && focused && focused.dataset.rf) { cycleRoul(focused.dataset.rf, a === 'right' ? 1 : -1); return true; }
      return false;
    },
  });

  // ---------- Galería de manuales ----------
  // Todos los manuales que tienes de una consola, para hojearlos seguidos: el manual abierto en grande (dos páginas)
  // y debajo la fila con los demás. LB RB: otro manual · LT RT: pasar página · A: ampliar.
  const gal = { pid: null, i: 0, page: 0, count: 0, tok: 0 };
  const hasManual = (g) => !!(g.manualPages.length || g.manualUrl);
  const galPlats = () => lib.platforms.filter((p) => gamesOf(p.id).some(hasManual));
  const galList = () => gamesOf(gal.pid).filter(hasManual);
  function renderGaleria(el) {
    const plats = galPlats();
    if (!plats.length) {
      el.innerHTML = `<div class="gal-empty"><div class="hero-kicker">Galería de manuales</div><h1 class="hero-title">Todavía no hay manuales</h1>
        <p>Aquí salen todos los manuales que tengas, consola a consola, para hojearlos seguidos.</p>
        <p>Se bajan desde la pestaña <b>Manual</b> de la ficha de cada juego (con tus claves de ScreenScraper) o puedes ponerlos tú en la carpeta de la biblioteca.</p></div>`;
      return;
    }
    if (!plats.some((p) => p.id === gal.pid)) { gal.pid = plats[0].id; gal.i = 0; gal.page = 0; }
    const list = galList(), p = platformById.get(gal.pid);
    gal.i = Math.min(gal.i, list.length - 1);
    el.innerHTML = `<div class="gal">
      <div class="gal-head"><div><div class="hero-kicker">Galería de manuales · ${list.length.toLocaleString('es')} ${list.length === 1 ? 'manual' : 'manuales'}</div><h1 class="hero-title gal-title"></h1></div>
        <button type="button" class="museo-chip gal-plat" data-nav data-gp>Consola: <b>${esc(p.name)}</b></button></div>
      <div class="gal-book"><div class="gal-page gal-l" data-nav data-pg="0"></div><div class="gal-page gal-r" data-nav data-pg="1"></div></div>
      <div class="gal-pos"></div>
      <div class="gal-strip">${list.map((g, i) => `<button type="button" class="gal-thumb${i === gal.i ? ' sel' : ''}" data-nav data-gi="${i}" title="${esc(g.title)}">${g.cover ? `<img src="${esc(miniSrc(g.cover))}" alt="" loading="lazy">` : `<span>${esc(g.title)}</span>`}</button>`).join('')}</div></div>`;
    el.querySelector('[data-gp]').onclick = () => stepGalPlat(1);
    el.querySelectorAll('[data-gi]').forEach((b) => {
      b.onclick = () => focus(el.querySelector('[data-pg="0"]'));
      b.addEventListener('bs-focus', () => { if (+b.dataset.gi !== gal.i) { gal.i = +b.dataset.gi; gal.page = 0; gal.count = 0; paintGal(el); } });
    });
    el.querySelectorAll('[data-pg]').forEach((b) => (b.onclick = () => galViewer(+b.dataset.pg)));
    paintGal(el);
  }
  function galPageSrc(g, n) { return g.manualPages.length ? g.manualPages[n] : null; }
  function paintGal(el) {
    const list = galList(), g = list[gal.i]; if (!g) return;
    const tok = ++gal.tok;
    el.querySelectorAll('.gal-thumb').forEach((b) => b.classList.toggle('sel', +b.dataset.gi === gal.i));
    el.querySelector('.gal-title').textContent = g.title;
    if (g.manualPages.length) gal.count = g.manualPages.length;
    const pos = () => { el.querySelector('.gal-pos').textContent = gal.count ? `Páginas ${gal.page + 1}${gal.page + 1 < gal.count ? '-' + (gal.page + 2) : ''} de ${gal.count}` : ''; };
    [0, 1].forEach((k) => {
      const box = el.querySelector(`[data-pg="${k}"]`), n = gal.page + k;
      if (gal.count && n >= gal.count) { box.innerHTML = ''; box.classList.add('blank'); return; }
      box.classList.remove('blank');
      const src = galPageSrc(g, n);
      if (src) { box.innerHTML = `<img src="${esc(src)}" alt="">`; return; }
      box.innerHTML = '<canvas></canvas>';
      const cv = box.querySelector('canvas');
      drawPdfPage(g.manualUrl, n + 1, cv, box.clientWidth || 500, box.clientHeight || 700).then((cnt) => {
        if (tok !== gal.tok) return;
        if (cnt) { gal.count = cnt; pos(); if (n >= cnt) { box.innerHTML = ''; box.classList.add('blank'); } }
      }).catch(() => {});
    });
    pos();
    galBg();
  }
  function galBg() { const g = gal.pid && galList()[gal.i]; if (g) setBackground('gal-' + g.id, g.cover, platformOf(g).color, 'cover'); }
  function turnGal(d) {
    const np = gal.page + d * 2;
    if (np < 0 || (gal.count && np >= gal.count)) return;
    gal.page = np; Theme.play('move'); paintGal(screenEl('galeria'));
  }
  function stepGalManual(d) {
    const list = galList(); if (!list.length) return;
    gal.i = (gal.i + d + list.length) % list.length; gal.page = 0; gal.count = 0;
    const el = screenEl('galeria'); paintGal(el); Theme.play('move');
    const t = el.querySelector(`[data-gi="${gal.i}"]`); if (t) t.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function stepGalPlat(d) {
    const plats = galPlats(); if (plats.length < 2) return;
    const i = plats.findIndex((p) => p.id === gal.pid);
    gal.pid = plats[(i + d + plats.length) % plats.length].id; gal.i = 0; gal.page = 0; gal.count = 0;
    const el = screenEl('galeria'); renderGaleria(el); renderCrumb(); focus(el.querySelector('[data-gp]'), true); Theme.play('move');
  }
  function galViewer(k) {
    const g = galList()[gal.i]; if (!g) return;
    const n = gal.count || g.manualPages.length || 1;
    Theme.play('accept');
    openManual(g, () => Array.from({ length: n }, (_, i) => (g.manualPages.length ? { src: g.manualPages[i], caption: `${g.title} · página ${i + 1}` }
      : { pdf: g.manualUrl, page: i + 1, caption: `${g.title} · página ${i + 1}` })), Math.min(n - 1, gal.page + k), () => current() === 'galeria');
  }
  window.Boxshelf.registerScreen('galeria', {
    get crumb() { const p = gal.pid && platformById.get(gal.pid); return ['Explorar', 'Manuales', p && p.name]; },
    render: (el) => { renderGaleria(el); setTimeout(() => { focus(el.querySelector('[data-pg="0"]') || el.querySelector('[data-nav]'), true); renderHints(); }); },
    onShow: () => galBg(),
    hints: () => focused && focused.dataset.gp ? [['◀ ▶', 'Consola'], ['B', 'Volver']]
      : galPlats().length ? [['LB RB', 'Otro manual'], ['LT RT', 'Pasar página'], ['A', 'Ampliar'], ['B', 'Volver']] : [['B', 'Volver']],
    onAction(a) {
      if (a === 'prev' || a === 'next') { stepGalManual(a === 'next' ? 1 : -1); return true; }
      if (a === 'pagePrev' || a === 'pageNext') { turnGal(a === 'pageNext' ? 1 : -1); return true; }
      if ((a === 'left' || a === 'right') && focused && focused.dataset.gp) { stepGalPlat(a === 'right' ? 1 : -1); return true; }
      return false;
    },
  });

  // hidden: true oculta una tarjeta sin borrar su código (Juanjo quitó la Línea del tiempo de momento, 0.12).
  // show(): solo aparece si hay datos (p. ej. Compositores cuando el catálogo no trae ninguno).
  const EXPLORE_ALL = [
    { id: 'buscar', icon: '⌕', name: 'Buscar', color: '#2b4c7e', open: () => openSearch(),
      meta: () => 'Título, año, género, región…', text: () => 'Busca por título, estudio o compositor y filtra por consola, década, año, género o región.' },
    { id: 'tiempo', hidden: true, icon: '◷', name: 'Línea del tiempo', color: '#7a4b1f', open: () => openTimeline(),
      meta: () => { const ys = lib.games.map((g) => g.year).filter(Boolean); return ys.length ? `${Math.min(...ys)} – ${Math.max(...ys)}` : ''; },
      text: () => 'Recorre el archivo año a año, desde el primer juego hasta el último.' },
    { id: 'estudios', icon: '⌂', name: 'Estudios', color: '#3a5f3a', open: () => openPeople('company'),
      meta: () => `${entityList('company').length.toLocaleString('es')} estudios`, text: () => 'Quién hizo cada juego: desarrolladoras y distribuidoras con todos sus juegos.' },
    { id: 'musica', icon: '♪', name: 'Compositores', color: '#6a2c5e', open: () => openPeople('person'), show: () => entityList('person').length > 0,
      meta: () => `${entityList('person').length.toLocaleString('es')} personas`, text: () => 'Compositores y músicos, con sus juegos y bandas sonoras.' },
    { id: 'sagas', icon: '❖', name: 'Sagas', color: '#5a3d7a', open: () => openSagas(), show: () => sagas().list.length > 0,
      meta: () => `${sagas().list.length.toLocaleString('es')} sagas`, text: () => 'Todas las entregas de cada saga, juntas y por orden de salida.' },
    { id: 'hoy', icon: '☀', name: 'Un día como hoy', color: '#8a5a1e', open: () => openToday(), show: () => lib.games.some((g) => g.month && g.day),
      meta: () => { const n = todayGames().length; return n ? `${n} ${n === 1 ? 'juego salió' : 'juegos salieron'} un ${new Date().getDate()} de ${MONTHS_ES[new Date().getMonth()]}` : 'Hoy no salió ninguno'; },
      text: () => 'Lo que salió tal día como hoy, año a año.' },
    // 0.25
    { id: 'estanterias', icon: '▤', name: 'Mis estanterías', color: '#6b4a2e', open: () => window.Boxshelf.openScreen('estanterias'),
      meta: () => shelves.length ? `${shelves.length} ${shelves.length === 1 ? 'estantería' : 'estanterías'}` : 'Crea la primera',
      text: () => 'Tus propias colecciones: «RPG de mi infancia», «Joyas raras»… Añade juegos desde su ficha.' },
    { id: 'museo', icon: '◫', name: 'Museo de consolas', color: '#3b4a6b', open: () => openMuseo(),
      meta: () => `${lib.platforms.length} consolas`, text: () => 'La historia de cada consola, sus modelos y sus juegos clave.' },
    { id: 'ruleta', icon: '◎', name: 'Ruleta', color: '#7a2e3a', open: () => window.Boxshelf.openScreen('ruleta'),
      meta: () => 'Un juego al azar', text: () => 'Gira la ruleta y descubre un juego al azar. Filtra por consola, década, género o rarezas.' },
    { id: 'manuales', icon: '❏', name: 'Galería de manuales', color: '#4a5a2e', open: () => window.Boxshelf.openScreen('galeria'),
      meta: () => { const n = lib.games.filter(hasManual).length; return n ? `${n.toLocaleString('es')} ${n === 1 ? 'manual' : 'manuales'}` : 'Todavía sin manuales'; },
      text: () => 'Todos los manuales de una consola, para hojearlos uno detrás de otro.' },
  ];
  const EXPLORE = EXPLORE_ALL.filter((x) => !x.hidden && (!x.show || x.show()));

  // ---------- 1.14.0: agrupar el menú ----------
  // Las tarjetas de detrás de las consolas se reparten en tres apartados. Se elige en Ajustes → Pantalla y tema →
  // «Agrupar el menú» (config.ui.menuGroups):
  //  · 'apartados' (de serie): tras las consolas solo van Descubrir, Leer y escuchar y Mi colección; cada una abre una
  //    pantalla con paneles grandes (pantalla 'apartado').
  //  · 'pestanas': arriba, Consolas · Descubrir · Leer y escuchar · Mi colección; LB/RB cambia de pestaña y la fila
  //    enseña solo lo de esa pestaña.
  //  · 'rotulos': la fila de siempre, ordenada por apartados con su rótulo encima; LT/RT salta de apartado.
  //  · 'no': como antes de la 1.14 (sin tocar nada).
  // Una tarjeta nueva de una extensión que no esté en ningún apartado va a Descubrir.
  const MENU_MODES = [['apartados', 'Apartados'], ['pestanas', 'Pestañas arriba'], ['rotulos', 'Fila con rótulos'], ['no', 'Sin agrupar (como antes)']];
  const menuMode = () => { const v = config.ui && config.ui.menuGroups; return MENU_MODES.some(([id]) => id === v) ? v : 'apartados'; };
  const INICIOS = [['biblioteca', 'Fila con Biblioteca'], ['mosaico', 'Mosaico'], ['consolas', 'Consolas en fila (como antes)']]; // 4.0.0
  const MG_ICON = {
    biblioteca: '<svg viewBox="0 0 48 48" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><rect x="7" y="8" width="8" height="32" rx="1.5"/><rect x="19" y="8" width="8" height="32" rx="1.5"/><path d="M32 10l7.5-2 6 30-7.5 2z"/></svg>',
    descubrir: '<svg viewBox="0 0 48 48" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><circle cx="24" cy="24" r="17"/><path d="M30 18l-4 10-8 4 4-10z"/></svg>',
    leer: '<svg viewBox="0 0 48 48" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><path d="M8 12c6-2 11-2 16 2v24c-5-4-10-4-16-2zM40 12c-6-2-11-2-16 2v24c5-4 10-4 16-2z"/></svg>',
    mio: '<svg viewBox="0 0 48 48" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.6"><rect x="7" y="11" width="18" height="26" rx="3" transform="rotate(-10 16 24)"/><rect x="22" y="9" width="18" height="26" rx="3" transform="rotate(9 31 22)"/></svg>',
  };
  const MENU_GROUPS = [
    { id: 'descubrir', name: 'Descubrir', color: '#2b4c7e', sub: 'Para recorrer el archivo',
      ids: ['buscar', 'tiempo', 'sagas', 'estudios', 'musica', 'hoy', 'museo', 'ruleta'] },
    { id: 'leer', name: 'Leer y escuchar', color: '#1f6b4a', sub: 'Lo que se lee y se oye',
      ids: ['escuchar', 'revistas', 'noticias', 'manuales', 'relax'] },
    { id: 'mio', name: 'Mi colección', color: '#3a2f66', sub: 'Todo lo que has ido consiguiendo',
      ids: ['tusjuegos', 'estanterias', 'sobres', 'coleccion'] },
  ];
  const groupIdOf = (x) => (MENU_GROUPS.find((g) => g.ids.includes(x.id)) || MENU_GROUPS[0]).id;
  // 2.19.9: una tarjeta con place 'consolas' (Tus juegos) va en la fila justo detrás de las consolas, fuera de los apartados.
  const pinnedExplore = () => EXPLORE.filter((x) => x.place === 'consolas' && !(x.hide && x.hide()));
  function menuGroups() {
    return MENU_GROUPS.map((g) => ({ ...g, icon: MG_ICON[g.id],
      items: EXPLORE.filter((x) => x.place !== 'consolas' && !(x.hide && x.hide()) && groupIdOf(x) === g.id && !sitioInicio(x.id)).sort((a, b) => (g.ids.indexOf(a.id) + 1 || 99) - (g.ids.indexOf(b.id) + 1 || 99)) }))
      .filter((g) => g.items.length);
  }
  // Dentro de la pantalla de Mi colección, «Mi colección» (álbum, avatares y vitrina) se abre en sus tres partes.
  function hubItems(g) {
    const out = [];
    for (const x of g.items) {
      if (x.id !== 'coleccion') { out.push(x); continue; }
      const S = window.RelicarioSobres, P = window.Profile;
      if (ext.screens['sobres-album']) out.push({ id: 'album', name: 'Álbum de cartas', open: () => window.Boxshelf.openScreen('sobres-album'),
        meta: () => (S ? `${S.owned().toLocaleString('es')} de ${S.total().toLocaleString('es')} cartas` : 'Tus cartas') });
      if (ext.screens.logros) out.push({ id: 'avatares', name: 'Avatares', open: () => window.Boxshelf.openScreen('logros'),
        meta: () => { const all = P && P.ACHIEVEMENTS ? P.ACHIEVEMENTS.filter((a) => a.avatar) : []; const un = (P && P.data && P.data.unlocked) || {};
          return all.length ? `${all.filter((a) => un[a.id]).length} de ${all.length} · se ganan con logros` : 'Se ganan con logros'; } });
      if (ext.screens.vitrina) out.push({ id: 'vitrina', name: 'Vitrina 3D', open: () => window.Boxshelf.openScreen('vitrina'), meta: () => 'Tus modelos 3D, en un pedestal' });
      if (!out.some((y) => ['album', 'avatares', 'vitrina'].includes(y.id))) out.push(x);
    }
    return out;
  }
  function tarjetaGrupo(g) {
    return { id: 'grupo-' + g.id, icon: g.icon, name: g.name, color: g.color, kicker: 'Apartado', group: g, open: () => openHub(g.id),
      meta: () => { const l = hubItems(g); return l.slice(0, 3).map((x) => x.name).join(', ') + (l.length > 3 ? '…' : ''); },
      text: () => `${g.sub}: ${hubItems(g).map((x, i) => (i ? x.name.toLowerCase() : x.name)).join(', ')}.` };
  }
  let menuTab = 0; const menuTabSel = {};
  function menuView() {
    const m = menuMode();
    if (inicio() === 'mosaico') return { mode: 'mosaico', plats: [], items: [], groupAt: [], groups: menuGroups() };
    if (inicio() === 'biblioteca') { const gs = menuGroups(), items = filaInicio(gs); return { mode: 'biblioteca', plats: [], items, groupAt: items.map(() => ({ name: 'Inicio' })), groups: gs }; }
    if (m === 'no') return { mode: m, plats: lib.platforms, items: [...pinnedExplore(), ...EXPLORE.filter((x) => x.place !== 'consolas' && !(x.hide && x.hide()))], groupAt: [] };
    const gs = menuGroups();
    if (m === 'apartados') {
      const items = gs.map(tarjetaGrupo);
      const pin = pinnedExplore();
      return { mode: m, plats: lib.platforms, items: [...pin, ...items], groupAt: [...pin.map(() => null), ...items.map(() => undefined)], groups: gs };
    }
    if (m === 'rotulos') {
      const items = [...pinnedExplore()], groupAt = items.map(() => ({ name: 'Consolas', id: 'consolas' }));
      gs.forEach((g) => g.items.forEach((x, i) => { items.push(x); groupAt.push({ name: g.name, id: g.id, first: i === 0 }); }));
      return { mode: m, plats: lib.platforms, items, groupAt, groups: gs };
    }
    menuTab = Math.max(0, Math.min(menuTab, gs.length));
    if (!menuTab) { const pin = pinnedExplore(); return { mode: m, plats: lib.platforms, items: pin, groupAt: pin.map(() => ({ name: 'Consolas', id: 'consolas' })), groups: gs }; }
    const g = gs[menuTab - 1];
    return { mode: m, plats: [], items: g.items, groupAt: g.items.map(() => ({ name: g.name, id: g.id })), groups: gs };
  }
  // Pestañas de arriba (solo en 'pestanas'). Con el ratón también se puede pulsar cada una.
  function paintMenuTabs() {
    const host = screenEl('platforms'); if (!host) return;
    let el = host.querySelector('#menu-tabs');
    if (!menu || menu.mode !== 'pestanas') { if (el) el.remove(); document.body.classList.remove('menu-pestanas'); return; }
    if (!el) { el = document.createElement('div'); el.id = 'menu-tabs'; host.prepend(el); }
    document.body.classList.add('menu-pestanas');
    const names = ['Consolas', ...menu.groups.map((g) => g.name)];
    el.innerHTML = `<span class="mt-key">LB</span>${names.map((n, i) => `<button type="button" class="mt-tab${i === menuTab ? ' on' : ''}" data-mt="${i}">${esc(n)}</button>`).join('')}<span class="mt-key">RB</span>`;
    el.querySelectorAll('[data-mt]').forEach((b) => { b.onclick = () => switchMenuTab(+b.dataset.mt - menuTab); });
  }
  function switchMenuTab(d) {
    if (!d || !menu || menu.mode !== 'pestanas') return;
    const n = menu.groups.length + 1;
    menuTabSel[menuTab] = railP ? railP.sel : 0;
    menuTab = ((menuTab + d) % n + n) % n;
    Theme.play('move');
    buildPlatformRail(menuTabSel[menuTab] || 0);
    renderHints();
  }
  // Primer elemento de cada apartado en la fila (consolas = 0), para LT/RT en 'rotulos'.
  function groupStarts() {
    const st = [0];
    menu.groupAt.forEach((ga, i) => { if (ga && ga.first) st.push(menu.plats.length + i); });
    return st;
  }
  function menuAction(a) {
    if (!menu || !railP) return false;
    if (menu.mode === 'pestanas' && (a === 'prev' || a === 'next')) { switchMenuTab(a === 'next' ? 1 : -1); return true; }
    if (menu.mode === 'rotulos' && (a === 'pagePrev' || a === 'pageNext')) {
      const st = groupStarts(), s = railP.sel;
      const to = a === 'pageNext' ? st.find((x) => x > s) : [...st].reverse().find((x) => x < s);
      if (to != null) railP.step(to - s);
      return true;
    }
    return false;
  }
  function menuHints() {
    if (!menu) return [];
    if (menu.mode === 'pestanas') return [['LB RB', 'Apartado']];
    if (menu.mode === 'rotulos') return [['LT RT', 'Apartado']];
    return [];
  }
  // Para avisos como «Tienes un sobre nuevo en …»: dónde está una tarjeta según cómo esté agrupado el menú.
  function menuPathOf(id) {
    const m = menuMode(), x = EXPLORE.find((y) => y.id === id), sitio = sitioInicio(id);
    if (x && sitio) return `${sitio} → ${x.name}`;
    if (!x || (m === 'no' && !conBiblioteca())) return 'Explorar → ' + (x ? x.name : id);
    const g = MENU_GROUPS.find((y) => y.id === groupIdOf(x));
    return `${g.name} → ${x.name}`;
  }
  window.Boxshelf.menuPath = (id) => menuPathOf(id);

  // Arte de cada tarjeta y panel: carátulas que tengan que ver (o al azar, siempre las mismas para cada tarjeta).
  let mgPool = null;
  const hashStr = (t) => { let h = 2166136261; for (const c of String(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  function pickCovers(seed, n, from) {
    const pool = (from || (mgPool = mgPool || lib.games.filter((g) => g.cover))).filter((g) => g.cover);
    if (!pool.length) return [];
    const out = [], used = new Set(); let h = hashStr(seed);
    for (let t = 0; out.length < Math.min(n, pool.length) && t < n * 8; t++) {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
      const g = pool[h % pool.length];
      if (!used.has(g)) { used.add(g); out.push(g.cover); }
    }
    return out;
  }
  function coversFor(id, n) {
    try {
      // 2.19.9: una tarjeta de extensión puede decir de qué juegos salen sus carátulas (Tus juegos: los tuyos).
      const xc = EXPLORE.find((y) => y.id === id && typeof y.coverGames === 'function');
      if (xc) { const t = (xc.coverGames() || []).filter((g) => g && g.cover); if (t.length) return pickCovers(id, Math.min(n, t.length), t); }
      if (id === 'hoy') { const t = todayGames(); if (t.some((g) => g.cover)) return pickCovers(id, n, t); }
      if (id === 'escuchar' || id === 'musica') { const t = lib.games.filter((g) => g.soundtracks && g.soundtracks.length); if (t.length >= n) return pickCovers(id, n, t); }
      if (id === 'manuales') { const t = lib.games.filter(hasManual); if (t.length >= n) return pickCovers(id, n, t); }
      if (id === 'sagas') { const l = sagas().list || []; const t = [...l].sort((a, b) => b.games.length - a.games.length).slice(0, 12).map((s) => s.games.find((g) => g.cover)).filter(Boolean); if (t.length >= n) return t.slice(0, n).map((g) => g.cover); }
      if (id === 'estanterias' && shelves.length) { const t = shelves.flatMap(shelfGames); if (t.length >= n) return pickCovers(id, n, t); }
    } catch (e) { /* si algo no está, al azar */ }
    return pickCovers(id, n);
  }
  const fanHtml = (srcs) => srcs.map((src, i) => `<i class="mg-c mg-c${i}"><img src="${esc(src)}" alt="" decoding="async"></i>`).join('');
  function decorateMenuCard(n, x, ga) {
    n.classList.add('mg-card');
    if (x && x.name.length > 15) n.classList.add('mg-long'); // nombres largos en una línea, sin pisar el arte
    if (ga && ga.first && menu.mode === 'rotulos') { n.classList.add('mg-first'); n.insertAdjacentHTML('afterbegin', `<span class="mg-label">${esc(ga.name)}</span>`); }
    if (!x) return;
    if (menu.mode === 'biblioteca' && x.id === 'biblioteca') { n.insertAdjacentHTML('beforeend', `<span class="bib-trio">${fotosConsolas(['snes', 'gba', 'gc'])}</span>`); setTimeout(() => ponFotos(n)); return; }
    if (menu.mode === 'biblioteca' && (x.id === 'setup' || x.id === 'tienda')) { n.classList.add('bib-foto'); n.insertAdjacentHTML('afterbegin', x.art()); return; }
    const ids = x.group ? x.group.items.map((y) => y.id) : [x.id];
    const srcs = x.group ? ids.slice(0, 3).map((id) => coversFor(id, 1)[0]).filter(Boolean) : coversFor(x.id, 3);
    if (srcs.length < 3) srcs.push(...pickCovers(x.id + '+', 3 - srcs.length));
    if (srcs.length) n.insertAdjacentHTML('beforeend', `<span class="mg-fan">${fanHtml(srcs.slice(0, 3))}</span>`);
  }

  // ----- Pantalla de un apartado (modo 'apartados') -----
  let hubId = null;
  function openHub(id) { hubId = id; window.Boxshelf.openScreen('apartado'); }
  // 2.1.0: estilo de los paneles (Ajustes → «Paneles de los apartados»); el dibujo de cada uno está en renderer/ext/paneles.js.
  const PANEL_STYLES = [['previa', 'Vista previa'], ['linea', 'Ilustración de línea'], ['sangre', 'Imagen a sangre'], ['caratulas', 'Carátulas (como antes)']];
  const panelStyle = () => { const v = config.ui && config.ui.panelStyle; return PANEL_STYLES.some(([id]) => id === v) ? v : 'previa'; };
  const panelCtx = { get lib() { return lib; }, coversFor: (id, n) => coversFor(id, n), pickCovers: (s, n, f) => pickCovers(s, n, f), sagas: () => sagas(),
    entityList: (k) => entityList(k), todayGames: () => todayGames(), MONTHS_ES, cleanPhoto: (src) => cleanPhoto(src), shelves: () => shelves, shelfGames: (s) => shelfGames(s) };
  function hubArt(x) {
    // 2.16.0: una tarjeta de extensión puede traer su propio dibujo (Relax: un fotograma de tus vídeos).
    if (typeof x.art === 'function') { try { const h = x.art(); if (h) return h; } catch (e) { console.warn('Panel:', e); } }
    const ps = panelStyle();
    if (ps !== 'caratulas' && window.RelicarioPaneles) {
      try { const h = window.RelicarioPaneles.art(ps, x, panelCtx); if (h) return h; } catch (e) { console.warn('Paneles:', e); }
    }
    if (x.id === 'museo') {
      const ps = lib.platforms.filter((p) => p.photo).slice(0, 4);
      if (ps.length) return `<div class="mg-photos">${ps.map((p) => `<img data-photo="${esc(p.photo)}" src="${esc(p.photo)}" alt="">`).join('')}</div>`;
    }
    if (x.id === 'hoy') {
      const d = new Date();
      return `<div class="mg-day"><b>${d.getDate()}</b><span>${MONTHS_ES[d.getMonth()]}</span></div><div class="mg-fanp mg-fan-2">${fanHtml(coversFor('hoy', 2))}</div>`;
    }
    if (x.id === 'avatares' && window.Profile && window.Profile.avatarHtml && window.Profile.ACHIEVEMENTS) {
      const P = window.Profile, un = (P.data && P.data.unlocked) || {}, all = P.ACHIEVEMENTS.filter((a) => a.avatar);
      const show = [...all.filter((a) => un[a.id]), ...all.filter((a) => !un[a.id])].slice(0, 8);
      return `<div class="col-avs mg-avs">${show.map((a) => P.avatarHtml(a.avatar.id, 'vt-av', !un[a.id])).join('')}</div>`;
    }
    if (x.id === 'vitrina' && window.RelicarioVitrina && window.RelicarioVitrina.previewThumb) {
      const t = window.RelicarioVitrina.previewThumb();
      if (t) return `<div class="col-vt-prev mg-vt"><img src="${esc(t.src)}" alt=""${t.locked ? ' class="vt-sil"' : ''}></div>`;
    }
    // 1.16.1: en Sobres, solo el sobre (sin cartas).
    if (x.id === 'sobres' && window.RelicarioSobres && window.RelicarioSobres.packHtml) {
      try { return `<div class="mg-pack"><div class="mg-pack-glow"></div><div class="mg-pack-in">${window.RelicarioSobres.packHtml()}</div></div><div class="mg-timer"></div>`; } catch (e) { /* sigue */ }
    }
    if (x.id === 'album' && window.RelicarioSobres && window.RelicarioSobres.recentHtml) {
      const c = window.RelicarioSobres.recentHtml(3);
      if (c.length) return `<div class="mg-cards">${c.map((h, i) => `<div class="col-card col-card-${i}">${h}</div>`).join('')}</div>`;
    }
    // Sin cartas todavía: tres cartas boca abajo (el dorso de los sobres). Vitrina vacía: su pedestal.
    if (x.id === 'album' || x.id === 'sobres') return '<div class="mg-dorsos"><i></i><i></i><i></i></div>';
    if (x.id === 'vitrina') return '<div class="col-vt-prev mg-vt"><div class="col-ped"><i></i><b></b></div></div>';
    return `<div class="mg-fanp">${fanHtml(coversFor(x.id, 4))}</div>`;
  }
  function paintHub(host) {
    const g = menuGroups().find((y) => y.id === hubId) || menuGroups()[0];
    if (!g) return;
    const items = hubItems(g), n = items.length;
    // 2.15.1 (Juanjo): con más de 6, filas de 3 con paneles grandes y se baja con el mando (antes 4 por fila, muy pequeños).
    const scroll = n > 6;
    const cols = scroll ? 3 : n <= 3 ? n : n === 4 ? 2 : 3;
    host.classList.add('mg-hub-screen');
    host.innerHTML = `<div class="mg-hub${scroll ? ' mg-scroll' : ''}" style="--cols:${cols};--rows:${Math.ceil(n / cols)}">
      <div class="mg-head"><div class="hero-kicker">Apartado</div><h1 class="mg-h1">${esc(g.name)}</h1><p>${esc(g.sub)}</p></div>
      <div class="mg-grid">${items.map((x, i) => `<button type="button" class="mg-panel mg-p-${esc(x.id)}" data-nav data-hub="${i}">
        <div class="mg-art">${hubArt(x)}</div><div class="mg-tx"><h2>${esc(x.name)}</h2><small>${esc(x.meta ? x.meta() : '')}</small></div></button>`).join('')}</div></div>`;
    ponFotos(host);
    if (window.RelicarioSobres && window.RelicarioSobres.fitCovers) window.RelicarioSobres.fitCovers(host);
    if (window.RelicarioPaneles) { try { window.RelicarioPaneles.after(host); } catch (e) { console.warn('Paneles:', e); } }
    host.querySelectorAll('[data-hub]').forEach((b) => { b.onclick = () => openHubItem(items[+b.dataset.hub]); });
    dibujosALaVez(host.querySelector('.mg-grid'));
    host._mgItems = items;
    if (scroll) hubRows(host);
    paintPackTimer(host);
    setTimeout(() => focus(host.querySelector('[data-hub]'), true));
  }
  // 2.15.1: alto de cada fila con scroll: cabe una fila entera y buena parte de la siguiente (para que se vea que hay más).
  // Los dibujos de los paneles salen a la vez, cuando sus imágenes están listas; a la que tarde más de la cuenta no se la espera.
  function dibujosALaVez(grid) {
    const ims = [...grid.querySelectorAll('.mg-art img')].filter((im) => im.loading !== 'lazy');
    if (!ims.length) return;
    grid.classList.add('mg-espera');
    const lista = async (im) => {
      if (!im.complete || !im.src) await new Promise((ok) => { im.addEventListener('load', ok, { once: true }); im.addEventListener('error', ok, { once: true }); });
      await im.decode().catch(() => {});
    };
    Promise.race([Promise.all(ims.map(lista)), new Promise((ok) => setTimeout(ok, 1200))]).then(() => grid.classList.remove('mg-espera'));
  }
  function hubRows(host) {
    const gr = host.querySelector('.mg-scroll .mg-grid'); if (!gr) return;
    const cs = getComputedStyle(gr), gap = parseFloat(cs.rowGap) || 0;
    const h = gr.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    if (h > 0) gr.style.gridAutoRows = Math.floor((h - gap) / 1.62) + 'px';
    const end = () => gr.classList.toggle('mg-end', gr.scrollTop + gr.clientHeight >= gr.scrollHeight - 4);
    gr.onscroll = end; end();
    if (window.RelicarioPaneles) { try { window.RelicarioPaneles.after(host); } catch (e) { /* nada */ } }
  }
  window.addEventListener('resize', () => { const el = document.querySelector('.screen.mg-hub-screen'); if (el && el.querySelector('.mg-scroll')) hubRows(el); });
  // 1.16.1: en el panel de Sobres, cuánto falta para el siguiente (cuenta atrás que se mueve cada segundo).
  let packTimerT = null;
  function paintPackTimer(host) {
    clearInterval(packTimerT);
    const el = host.querySelector('.mg-timer'), S = window.RelicarioSobres;
    if (!el || !S || !S.status) return;
    const pad = (n) => String(n).padStart(2, '0');
    const tick = () => {
      if (!el.isConnected) { clearInterval(packTimerT); return; }
      const st = S.status(), dots = Array.from({ length: st.max }, (_, i) => `<i class="${i < st.ready ? 'on' : ''}"></i>`).join('');
      let main, sub;
      if (!st.nextAt) { main = '<b class="mg-t-ready">Listo</b>'; sub = `Tienes ${st.ready} sobres guardados. Abre uno para que vuelva a contar`; }
      else {
        const ms = Math.max(0, st.nextAt - Date.now()), h = Math.floor(ms / 3600e3), m = Math.floor(ms / 60e3) % 60, sec = Math.floor(ms / 1e3) % 60;
        const at = new Date(st.nextAt), hm = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
        main = `<b>${pad(h)}:${pad(m)}:${pad(sec)}</b>`;
        sub = `${at.toDateString() === new Date().toDateString() ? 'hoy' : 'mañana'} a las ${hm}`;
      }
      el.innerHTML = `<span class="mg-t-k">Siguiente sobre</span>${main}<span class="mg-t-sub">${esc(sub)}</span><span class="mg-t-dots">${dots}<em>${st.ready} de ${st.max} guardados</em></span>`;
    };
    tick();
    packTimerT = setInterval(tick, 1000);
  }
  function openHubItem(x) { if (!x) return; Theme.play('accept'); x.open(); }
  window.Boxshelf.registerScreen('apartado', {
    render: (host) => { if (current() === 'apartado') paintHub(host); }, // al entrar lo pinta onShow (si no, se hacía dos veces)
    onShow: (host) => { // al volver, se repinta (cifras nuevas) sin perder dónde estabas
      const f = focused && focused.dataset && focused.dataset.hub;
      paintHub(host);
      if (f != null) setTimeout(() => focus(host.querySelector(`[data-hub="${f}"]`), true));
    },
    get crumb() { const g = MENU_GROUPS.find((y) => y.id === hubId); return [g ? g.name : 'Apartado']; },
    hints: () => [['A', 'Entrar'], ['B', 'Volver']],
    onAction: (a) => {
      if (a === 'accept' && focused && focused.dataset.hub != null) { const el = screenEl('apartado'); openHubItem(el && el._mgItems && el._mgItems[+focused.dataset.hub]); return true; }
      return false;
    },
  });
  window.Boxshelf.registerSetting({
    label: 'Paneles de los apartados', section: 'pantalla',
    value: () => (PANEL_STYLES.find(([id]) => id === panelStyle()) || PANEL_STYLES[0])[1],
    change: (d) => {
      const i = PANEL_STYLES.findIndex(([id]) => id === panelStyle());
      config.ui = config.ui || {};
      config.ui.panelStyle = PANEL_STYLES[(i + d + PANEL_STYLES.length) % PANEL_STYLES.length][0];
    },
  });
  window.Boxshelf.registerSetting({
    label: 'Inicio', section: 'pantalla',
    value: () => INICIOS.find(([id]) => id === inicio())[1],
    change: (d) => {
      const i = INICIOS.findIndex(([id]) => id === inicio());
      config.ui.inicio = INICIOS[(i + (d || 1) + INICIOS.length) % INICIOS.length][0];
      menuTab = 0; moSel = 0; bibSel = 0;
      if (railP) buildPlatformRail(0);
      lastFocus.platforms = 0;
    },
  });
  window.Boxshelf.registerSetting({
    label: 'Agrupar el menú', section: 'pantalla',
    value: () => (conBiblioteca() ? 'Solo con «Consolas en fila»' : (MENU_MODES.find(([id]) => id === menuMode()) || MENU_MODES[0])[1]),
    change: (d) => {
      if (conBiblioteca()) return;
      const i = MENU_MODES.findIndex(([id]) => id === menuMode());
      config.ui.menuGroups = MENU_MODES[(i + d + MENU_MODES.length) % MENU_MODES.length][0];
      menuTab = 0;
      if (railP) buildPlatformRail(0);
    },
  });

  // ---------- 4.0.0: inicio en mosaico y Biblioteca ----------
  // Juanjo: las consolas, dentro de un apartado grande («Biblioteca»), al lado de Descubrir y los demás. Se elige en
  // Ajustes → Pantalla y tema → «Inicio» (config.ui.inicio):
  //  · 'biblioteca' (de serie): la fila de siempre, con Biblioteca, Tus juegos, Tu setup, La tienda y los apartados.
  //  · 'mosaico': lo mismo en paneles grandes. Se pinta dentro de la pantalla 'platforms' y la fila queda vacía.
  //  · 'consolas': como hasta la 3.17, la fila de consolas con lo que diga «Agrupar el menú».
  // La raíz sigue siendo 'platforms'; las consolas están en la pantalla 'biblioteca'.
  // «function» y «var»: buildPlatformRail() y show() las usan más arriba en el archivo.
  // 'fila' es como se guardaba «como antes» en la primera prueba de la 4.0.0.
  function inicio() { const v = config.ui && config.ui.inicio; return v === 'fila' ? 'consolas' : INICIOS.some(([id]) => id === v) ? v : 'biblioteca'; }
  function conBiblioteca() { return inicio() !== 'consolas'; }
  function enBiblioteca() { return !!menu && (menu.mode === 'biblioteca' || menu.mode === 'mosaico'); }
  // Al rehacer las filas (un cambio de tema, la lista de ROMs…), el foco vuelve a donde estaba.
  function reenfoca() { if (current() === 'biblioteca') enfocaBiblioteca(); else if (current() === 'platforms') window.Boxshelf.mosaico.vuelve(); }
  function enMosaico() { return !!menu && menu.mode === 'mosaico'; }
  function sitioInicio(id) { return !conBiblioteca() ? '' : id === 'setup' || id === 'tienda' ? 'Inicio' : ''; }
  const suelta = (id) => EXPLORE.find((x) => x.id === id && !(x.hide && x.hide()));
  const milesDe = (n) => n.toLocaleString('es');
  // Las fotos (y los logos de la Biblioteca) salen todas a la vez, ya sin fondo blanco y listas para pintarse. Si alguna
  // tarda más de la cuenta, las demás no la esperan y ella sale después, también con su fundido (.ft-lista).
  function ponFotos(host) {
    const L = [...host.querySelectorAll('img[data-photo], img.bib-l')].map((im) => [im, (async () => {
      if (im.dataset.photo) { const u = await fotoMini(im.dataset.photo); if (u && im.isConnected) im.src = u; }
      if (im.src) await im.decode().catch(() => {});
    })()]);
    Promise.race([Promise.all(L.map(([, hecha]) => hecha)), new Promise((ok) => setTimeout(ok, 2500))])
      .then(() => L.forEach(([im, hecha]) => hecha.then(() => im.classList.add('ft-lista'))));
  }
  // Se preparan nada más arrancar, para que al entrar en la Biblioteca ya estén.
  setTimeout(() => { if (conBiblioteca()) lib.platforms.forEach((p) => p.photo && fotoMini(p.photo)); }, 1500);
  const tarjetaBiblioteca = () => ({ id: 'biblioteca', icon: MG_ICON.biblioteca, name: 'Biblioteca', color: '#2b3a5e', kicker: 'Todas tus consolas', open: abreBiblioteca,
    meta: () => `${lib.platforms.length} ${lib.platforms.length === 1 ? 'consola' : 'consolas'} · ${milesDe(lib.games.length)} juegos`,
    text: () => `${lib.platforms.length === 1 ? 'La consola' : `Las ${lib.platforms.length} consolas`} del archivo, con sus ${milesDe(lib.games.length)} juegos.` });
  function filaInicio(gs) { return [tarjetaBiblioteca(), ...pinnedExplore(), suelta('setup'), suelta('tienda'), ...gs.map(tarjetaGrupo)].filter(Boolean); }
  // Consolas para las tarjetas: primero unas conocidas y, si faltan, las que haya.
  function fotosConsolas(ids) { const con = lib.platforms.filter((p) => p.photo), fav = ids.map((id) => con.find((p) => p.id === id)).filter(Boolean); return [...fav, ...con.filter((p) => !fav.includes(p))].slice(0, ids.length).map((p) => `<img data-photo="${esc(p.photo)}" alt="">`).join(''); }
  var moSel = 0;
  function mosaicoPaneles() {
    const out = [tarjetaBiblioteca(), suelta('setup'), suelta('tienda')].filter(Boolean);
    out.push(...pinnedExplore());
    out.push(...menu.groups.map(tarjetaGrupo));
    return out;
  }
  function mosaicoArte(x) {
    if (x.id === 'biblioteca') return `<div class="mo-cons">${fotosConsolas(['snes', 'n64', 'gba', 'gc', 'dc'])}</div>`;
    if (!x.group) return hubArt(x);
    const l = hubItems(x.group), id = { descubrir: 'sagas', leer: 'escuchar', mio: 'album' }[x.group.id];
    return hubArt(l.find((y) => y.id === id) || l[0]);
  }
  function pintaMosaico() {
    const host = screenEl('platforms'), on = enMosaico();
    let el = host.querySelector('#mosaico');
    host.classList.toggle('con-mosaico', on);
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'mosaico'; host.appendChild(el); }
    const X = mosaicoPaneles(), arriba = X.filter((x) => ['biblioteca', 'setup', 'tienda'].includes(x.id)).length, abajo = X.length - arriba;
    el.classList.toggle('mo-solo', arriba === 1);
    el.classList.toggle('mo-tres', arriba === 3);
    el.style.setProperty('--abajo', abajo || 1);
    el.innerHTML = [X.slice(0, arriba), X.slice(arriba)].map((F, f) => `<div class="mo-fila">${F.map((x, i) => `<button type="button" class="mg-panel mo-${esc(x.id)}" data-nav data-mo="${f * arriba + i}">
      <div class="mg-art">${mosaicoArte(x)}</div><div class="mg-tx"><h2>${esc(x.name)}</h2><small>${esc(x.meta ? x.meta() : '')}</small></div></button>`).join('')}</div>`).join('');
    ponFotos(el);
    if (window.RelicarioSobres && window.RelicarioSobres.fitCovers) window.RelicarioSobres.fitCovers(el);
    if (window.RelicarioPaneles) { try { window.RelicarioPaneles.after(el); } catch (e) { console.warn('Paneles:', e); } }
    paintPackTimer(el);
    el.querySelectorAll('[data-mo]').forEach((b) => {
      const x = X[+b.dataset.mo];
      b.onclick = () => x.open();
      b.addEventListener('bs-focus', () => { moSel = +b.dataset.mo; rotateArt('inicio', lib.games, null); Theme.tint(null, x.color); stopBgTrailer(); });
    });
    if (current() === 'platforms') focus(el.querySelector(`[data-mo="${Math.min(moSel, X.length - 1)}"]`), true);
  }
  // Para Relic: ▲ sube a su circulito solo desde la fila de arriba, y al bajar se vuelve al mismo panel.
  window.Boxshelf.mosaico = {
    get on() { return enMosaico(); },
    puedeSubir: () => { const f = focused && focused.closest('.mo-fila'); return !!(f && f.previousElementSibling); },
    vuelve: () => { if (enMosaico()) focus(document.querySelector(`#mosaico [data-mo="${moSel}"]`), true); },
  };

  // Todas las consolas a la vista. La tienda está en el inicio, al lado de Tu setup.
  var bibSel = 0;
  function bibConsola() { return lib.platforms[bibSel]; }
  function abreBiblioteca() { window.Boxshelf.openScreen('biblioteca'); }
  function enfocaBiblioteca() { focus(screenEl('biblioteca').querySelector(`[data-bib="${bibSel}"]`), true); }
  function pintaBiblioteca(host) {
    const P = lib.platforms, n = P.length;
    const cols = n <= 8 ? 4 : n <= 15 ? 5 : 6;
    bibSel = Math.max(0, Math.min(bibSel, n - 1));
    host.classList.add('bib-screen');
    host.innerHTML = `<div class="bib-head"><div><div class="hero-kicker">${n} ${n === 1 ? 'consola' : 'consolas'} · ${milesDe(lib.games.length)} juegos</div><h1 class="mg-h1">Biblioteca</h1></div><p></p></div>
      <div class="bib-grid" style="--cols:${cols};--rows:${Math.max(3, Math.ceil(n / cols))}">${P.map((p, i) => `<button type="button" class="bib-c" data-nav data-bib="${i}" title="${esc(p.name)}" style="--platform-color:${esc(p.color)}">${p.photo ? `<img class="bib-f" data-photo="${esc(p.photo)}" alt="">` : ''}${p.logo ? `<img class="bib-l" src="${esc(p.logo)}" alt="">` : `<b>${esc(p.name)}</b>`}</button>`).join('')}</div>`;
    ponFotos(host);
    host.querySelectorAll('[data-bib]').forEach((b) => {
      const i = +b.dataset.bib, p = P[i];
      b.onclick = () => { platformIntro(p); openPlatform(p.id); };
      b.addEventListener('bs-focus', () => {
        bibSel = i;
        const k = gamesOf(p.id).length;
        host.querySelector('.bib-head p').innerHTML = `<b>${esc(p.name)}</b>${esc([p.maker, p.year, `${milesDe(k)} ${k === 1 ? 'juego' : 'juegos'}${escondidosDe(p.id)}`].filter(Boolean).join(' · '))}`;
        if (p.background) setBackground('p-' + p.id, p.background, p.color);
        else rotateArt('p-' + p.id, gamesOf(p.id), p.color);
        Theme.tint(null, p.color);
        stopBgTrailer();
        musicContext(1200);
        emit('platform-select', p);
      });
    });
    lastFocus.biblioteca = bibSel; // show() enfoca esta al terminar
  }
  // Llega la foto de una consola con la Biblioteca abierta (la primera vez se bajan de una en una): solo cambia su tarjeta.
  function fotoNueva(p) {
    const b = screenEl('biblioteca').querySelector(`[data-bib="${lib.platforms.indexOf(p)}"]`); if (!b) return;
    const vieja = b.querySelector('.bib-f'); if (vieja) vieja.remove();
    b.insertAdjacentHTML('afterbegin', `<img class="bib-f" data-photo="${esc(p.photo)}" alt="">`);
    ponFotos(b);
  }
  window.Boxshelf.registerScreen('biblioteca', {
    render: () => {}, // se pinta en onShow, también al volver
    onShow: (host) => pintaBiblioteca(host),
    crumb: ['Biblioteca'],
    hints: () => { const p = bibConsola(); return [['A', 'Entrar'], ['B', 'Volver'], ...(p && (p.trailers || []).length ? [['X', 'Ver anuncio']] : [])]; },
    onAction: (a) => {
      if (a === 'mark') { verAnuncio(bibConsola()); return true; }
      if (a === 'accept' && focused && focused.dataset.bib != null) { if (!consoleBoot(bibConsola())) Theme.play('accept'); focused.click(); return true; }
      return false;
    },
  });

  // ---------- Pantalla de inicio ----------
  // ---------- Salvapantallas ----------
  // Tras config.saver.minutes sin tocar nada (0 = nunca) se enciende. Dos modos (config.saver.mode):
  //  · 'videos' (1.2, de serie): el vídeo del juego (el de Skraper) a pantalla completa, con su logo, la hora y
  //    consola · año · estudio; cambia de juego cada config.saver.seconds (30). Si no hay vídeo, su arte con zoom lento.
  //    Sin sonido salvo config.saver.sound (entonces se calla tu música). Cualquier botón abre la ficha de ese juego.
  //  · 'arte' (el de antes): arte de juegos al azar con zoom lento; cualquier botón vuelve donde estabas.
  const Saver = (() => {
    let timer = null, slide = null, el = null, k = 0, open = false, lastPick = null, current = null, ducked = false;
    const minutes = () => { const m = config.saver && config.saver.minutes; return m === undefined ? 4 : +m || 0; };
    const mode = () => (config.saver && config.saver.mode === 'arte' ? 'arte' : 'videos');
    const withSound = () => !!(config.saver && config.saver.sound);
    const secs = () => Math.max(8, +(config.saver && config.saver.seconds) || 30);
    function pick() {
      const pool = lib.games;
      for (let tries = 0; tries < 40; tries++) {
        const g = pool[Math.floor(Math.random() * pool.length)];
        if (!g || g === lastPick) continue;
        const arts = [...g.art.filter((a) => ['fanart', 'artwork', 'screenshot', 'title_screen'].includes(a.type)), ...g.screenshots.map((src) => ({ type: 'screenshot', src }))];
        const a = arts.find((x) => x.type === 'fanart' || x.type === 'artwork') || arts[Math.floor(Math.random() * arts.length)];
        if (a && a.src) { lastPick = g; return { g, src: a.src, pixel: a.type === 'screenshot' || a.type === 'title_screen' }; }
      }
      return lastPick = null;
    }
    function next() {
      if (!open) return;
      const it = pick();
      if (!it) return;
      const im = new Image();
      im.onload = () => {
        if (!open) return;
        const layer = document.createElement('div');
        layer.className = 'saver-slide' + (it.pixel ? ' pixel' : '') + ((k++ % 2) ? ' alt' : '');
        const u = `url("${it.src.replace(/"/g, '%22')}")`;
        layer.innerHTML = `<div class="saver-blur"></div><div class="saver-img"></div>`;
        layer.querySelector('.saver-blur').style.backgroundImage = u;
        layer.querySelector('.saver-img').style.backgroundImage = u;
        const logo = logoOf(it.g), p = platformOf(it.g);
        const cap = document.createElement('div');
        cap.className = 'saver-cap';
        cap.innerHTML = (logo ? `<img src="${esc(logo)}" alt="">` : `<b>${esc(it.g.title)}</b>`) + `<span>${esc([p.name, it.g.year].filter(Boolean).join(' · '))}</span>`;
        layer.appendChild(cap);
        el.appendChild(layer);
        requestAnimationFrame(() => layer.classList.add('in'));
        const old = [...el.querySelectorAll('.saver-slide')].slice(0, -1);
        setTimeout(() => old.forEach((o) => o.remove()), 2200);
      };
      im.onerror = () => setTimeout(next, 200);
      im.src = it.src;
      slide = setTimeout(next, 9000);
    }

    // --- Modo vídeos (1.2) ---
    // Juegos con vídeo propio primero; si no hay ninguno (o falla), un juego con arte grande.
    const withVideo = () => lib.games.filter((g) => isLocalVideo(g.video));
    function artFor(g) {
      const a = g.art.find((x) => x.type === 'fanart') || g.art.find((x) => x.type === 'artwork');
      if (a && a.src) return { src: a.src, kind: 'fan' };
      const c = g.cover || (g.art.find((x) => x.type === 'box_front') || {}).src;
      return c ? { src: c, kind: 'box' } : null;
    }
    function pickV() {
      const vids = withVideo();
      for (let tries = 0; tries < 40; tries++) {
        const pool = vids.length ? vids : lib.games;
        const g = pool[Math.floor(Math.random() * pool.length)];
        if (!g || g === lastPick && pool.length > 1) continue;
        if (isLocalVideo(g.video)) { lastPick = g; return { g, video: g.video }; }
        const a = artFor(g);
        if (a) { lastPick = g; return { g, ...a }; }
      }
      return null;
    }
    function infoHtml(g) {
      const logo = logoOf(g), p = platformOf(g);
      return `<div class="sv-info">${logo ? `<img class="sv-logo" src="${esc(logo)}" alt="">` : `<b class="sv-title">${esc(g.title)}</b>`}
        <div class="sv-meta">${[p.name, g.year, g.developer].filter(Boolean).map(esc).join('<i>·</i>')}</div></div>`;
    }
    function nextV(fails = 0) {
      if (!open) return;
      clearTimeout(slide);
      const it = pickV();
      if (!it) return;
      const layer = document.createElement('div');
      layer.className = 'sv-slide' + ((k++ % 2) ? ' alt' : '');
      const done = () => {
        if (!open || !layer.isConnected) return;
        current = it.g;
        requestAnimationFrame(() => layer.classList.add('in'));
        const old = [...el.querySelectorAll('.sv-slide')].filter((o) => o !== layer);
        setTimeout(() => old.forEach((o) => { const v = o.querySelector('video'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); } o.remove(); }), 1600);
        const bar = el.querySelector('.sv-bar div');
        if (bar) { bar.style.transition = 'none'; bar.style.width = '0'; void bar.offsetWidth; bar.style.transition = `width ${secs()}s linear`; bar.style.width = '100%'; }
        slide = setTimeout(nextV, secs() * 1000);
      };
      const fail = () => { layer.remove(); if (fails < 5) setTimeout(() => nextV(fails + 1), 200); };
      if (it.video) {
        const v = document.createElement('video');
        Object.assign(v, { src: it.video, muted: !withSound(), loop: true, autoplay: true, playsInline: true });
        v.volume = config.music ? Math.min(1, +config.music.volume || 0.7) : 0.7;
        v.className = 'sv-video';
        v.addEventListener('playing', done, { once: true });
        v.addEventListener('error', fail, { once: true });
        layer.appendChild(v);
      } else {
        const u = `url("${it.src.replace(/"/g, '%22')}")`;
        layer.innerHTML = it.kind === 'fan' ? `<div class="sv-art"></div>` : `<div class="sv-blur"></div><img class="sv-box" alt="">`;
        layer.querySelectorAll('.sv-art, .sv-blur').forEach((d) => { d.style.backgroundImage = u; });
        const im = layer.querySelector('.sv-box') || new Image();
        im.onload = done; im.onerror = fail; im.src = it.src;
      }
      layer.insertAdjacentHTML('beforeend', infoHtml(it.g));
      el.insertBefore(layer, el.querySelector('.sv-ui'));
    }
    function buildV() {
      el.classList.add('sv');
      const ui = document.createElement('div'); ui.className = 'sv-ui';
      ui.innerHTML = `<div class="sv-brand"><i class="sv-angel"></i><span>relicario</span></div>
        <div class="sv-clock"><b></b><span></span></div>
        <div class="sv-hint"><div class="sv-chip"><span class="sv-btn">A</span>Abrir la ficha</div></div>
        <div class="sv-bar"><div></div></div>`;
      el.appendChild(ui);
      const b = ui.querySelector('.sv-clock b'), s = ui.querySelector('.sv-clock span');
      const tick = () => {
        if (!open) return;
        const d = new Date();
        b.textContent = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
        s.textContent = d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
        setTimeout(tick, 1000 * (61 - d.getSeconds()));
      };
      tick();
      if (withSound() && withVideo().length) { ducked = true; Music.duck(true); }
      nextV();
    }

    function show() {
      if (open) return;
      if (splashOpen || !lib || !lib.games.length || (window.RelicarioRA && window.RelicarioRA.abierto) || [...document.querySelectorAll('video')].some((v) => !v.paused && !v.classList.contains('bg-video'))) { arm(); return; }
      open = true; current = null;
      el = document.createElement('div'); el.id = 'saver';
      if (mode() === 'videos') {
        stopBgTrailer();
        document.body.appendChild(el);
        requestAnimationFrame(() => el.classList.add('on'));
        buildV();
        return;
      }
      const clock = document.createElement('div'); clock.className = 'saver-clock'; el.appendChild(clock);
      const tick = () => { if (!open) return; clock.textContent = new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }); setTimeout(tick, 15000); };
      tick();
      document.body.appendChild(el);
      requestAnimationFrame(() => el.classList.add('on'));
      next();
    }
    // Cierra el salvapantallas. En el modo vídeos, abre la ficha del juego que estaba saliendo (si se pide).
    function close(openIt) {
      if (!open) return false;
      open = false; clearTimeout(slide);
      const e = el, g = current;
      e.querySelectorAll('video').forEach((v) => v.pause());
      e.classList.remove('on'); setTimeout(() => e.remove(), 600);
      if (ducked) { ducked = false; Music.duck(false); }
      arm();
      if (openIt && g && e.classList.contains('sv')) { try { openGame(g); } catch (err) { console.error(err); } }
      return true;
    }
    function arm() {
      clearTimeout(timer);
      if (minutes() > 0) timer = setTimeout(show, minutes() * 60000);
    }
    ['mousemove', 'mousedown', 'wheel', 'touchstart', 'keydown'].forEach((t) => addEventListener(t, () => { if (!open) arm(); }, { passive: true, capture: true }));
    addEventListener('mousedown', (e) => { if (open) { e.stopPropagation(); e.preventDefault(); close(true); } }, true);
    return { arm, close, show, get open() { return open; } };
  })();
  Saver.arm();

  // ---------- Partículas de luz (como polvo y bokeh en el haz de un proyector) ----------
  // Tres capas a distinta distancia: al fondo motas diminutas y nítidas, en medio puntos con un halo suave y delante
  // unos pocos círculos grandes y desenfocados (bokeh). Las de delante se mueven más (paralaje) cuando cambia lo
  // elegido, y todas toman un poco del color del juego. Detrás del contenido, sin tapar nada.
  // theme.json -> "particles": { "enabled": true, "count": 36, "opacity": 0.8 } (false las quita; también Ajustes →
  // Editor de tema → Fondo). Con «Reducir animaciones» no salen.
  (() => {
    const cv = document.createElement('canvas');
    cv.id = 'particles';
    $('#bg-caption').before(cv);
    const cx = cv.getContext('2d');
    let ps = [], w = 0, h = 0, dpr = 1, last = 0, want = -1, tint = '', sprites = null, colorCheck = 0;
    const par = { x: 0, y: 0, tx: 0, ty: 0 };
    const opts = () => {
      const o = Theme.json.particles;
      if (o === false || (o && o.enabled === false) || config.ui.reduceMotion) return null;
      return { count: Math.max(0, Math.min(120, +((o && o.count) ?? 36))), opacity: Math.max(0, Math.min(1, +((o && o.opacity) ?? 0.8))) };
    };
    // Color: blanco cálido con un poco del color del juego (--bs-dyn).
    function readTint() {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--bs-dyn').trim();
      const m = v.match(/^#([0-9a-f]{6})$/i) || v.match(/^#([0-9a-f]{3})$/i);
      let r = 255, g = 236, b = 210;
      if (m) {
        const hx = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
        const [cr, cg, cb] = [0, 2, 4].map((i) => parseInt(hx.slice(i, i + 2), 16));
        r = Math.round(r * 0.62 + cr * 0.38); g = Math.round(g * 0.62 + cg * 0.38); b = Math.round(b * 0.62 + cb * 0.38);
      }
      return `${r},${g},${b}`;
    }
    function sprite(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size / 2); return c; }
    function makeSprites(c) {
      const warm = '255,246,232';
      return {
        dot: sprite(32, (x, r) => { const g = x.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, `rgba(${warm},1)`); g.addColorStop(0.35, `rgba(${warm},.55)`); g.addColorStop(1, `rgba(${warm},0)`); x.fillStyle = g; x.fillRect(0, 0, 2 * r, 2 * r); }),
        glow: sprite(64, (x, r) => { const g = x.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, `rgba(${c},.9)`); g.addColorStop(0.18, `rgba(${c},.5)`); g.addColorStop(0.5, `rgba(${c},.12)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, 2 * r, 2 * r); }),
        // Bokeh: disco casi plano con el borde un poco más claro, como el de un objetivo desenfocado.
        bokeh: sprite(256, (x, r) => {
          x.filter = 'blur(5px)';
          const g = x.createRadialGradient(r, r, 0, r, r, r * 0.86);
          g.addColorStop(0, `rgba(${c},.34)`); g.addColorStop(0.72, `rgba(${c},.42)`); g.addColorStop(0.93, `rgba(${c},.75)`); g.addColorStop(1, `rgba(${c},0)`);
          x.fillStyle = g; x.beginPath(); x.arc(r, r, r * 0.86, 0, Math.PI * 2); x.fill();
        }),
      };
    }
    const rnd = (a, b) => a + Math.random() * (b - a);
    // depth: 0 = al fondo, 1 = delante
    function seed(p, fresh) {
      const k = p.kind;
      const base = k === 'far' ? { d: rnd(0.1, 0.3), r: rnd(0.6, 1.4), a: rnd(0.5, 1), v: rnd(0.03, 0.08) }
        : k === 'mid' ? { d: rnd(0.4, 0.65), r: rnd(1.8, 3.8), a: rnd(0.5, 0.95), v: rnd(0.06, 0.14) }
          : { d: rnd(0.8, 1), r: rnd(24, 70), a: rnd(0.12, 0.26), v: rnd(0.05, 0.12) };
      const R = base.r * dpr * (k === 'near' ? 1 : 2.6);
      return Object.assign(p, {
        x: rnd(-R, w + R), y: fresh ? rnd(-R, h + R) : h + R, R, depth: base.d, a: base.a, vy: -base.v * dpr * (0.6 + base.d),
        sway: rnd(0.2, 0.9) * dpr * (0.4 + base.d), ph: rnd(0, Math.PI * 2), fs: rnd(0.0004, 0.0012), tw: rnd(0, Math.PI * 2), ts: rnd(0.0008, 0.0025),
      });
    }
    function build(count) {
      ps = [];
      const far = Math.round(count * 1.3), mid = Math.round(count * 0.55), near = Math.max(3, Math.round(count / 5));
      for (const [kind, n] of [['far', far], ['mid', mid], ['near', near]]) for (let i = 0; i < n; i++) ps.push(seed({ kind }, true));
      ps.sort((a, b) => a.depth - b.depth);
      want = count;
    }
    function resize() {
      dpr = 1; // 5.7.0: son motas suaves, no ganan nada con más puntos, y a 1,5 costaban más del doble
      w = cv.width = Math.round(innerWidth * dpr); h = cv.height = Math.round(innerHeight * dpr);
      want = -1;
    }
    // Paralaje: lo elegido tira suavemente de las capas (las de delante se mueven más).
    document.addEventListener('bs-focus', (e) => {
      const r = e.target.getBoundingClientRect && e.target.getBoundingClientRect();
      if (!r || !r.width) return;
      par.tx = -((r.left + r.width / 2) / innerWidth - 0.5) * 60 * dpr;
      par.ty = -((r.top + r.height / 2) / innerHeight - 0.5) * 30 * dpr;
    }, true);
    function frame(t) {
      requestAnimationFrame(frame);
      const dt = Math.min(3, (t - last) / 16.7 || 1); last = t;
      const o = opts();
      if (!o || document.hidden) { if (ps.length) { ps = []; want = -1; cx.clearRect(0, 0, w, h); } return; }
      if (t > colorCheck) { colorCheck = t + 1000; const c = readTint(); if (c !== tint) { tint = c; sprites = makeSprites(c); } }
      if (want !== o.count) build(o.count);
      const sc = document.body.dataset.screen; if (sc === 'tienda' || (sc === 'estanteria3d' && document.body.classList.contains('e3-tapa'))) return; // 5.7.0: no se ven, no se dibujan
      par.x += (par.tx - par.x) * 0.03 * dt; par.y += (par.ty - par.y) * 0.03 * dt;
      cx.clearRect(0, 0, w, h);
      cx.globalCompositeOperation = 'lighter';
      for (const p of ps) {
        p.y += p.vy * dt; p.ph += p.fs * 16.7 * dt; p.tw += p.ts * 16.7 * dt;
        const x = p.x + Math.sin(p.ph) * p.sway * 30 + par.x * p.depth, y = p.y + par.y * p.depth;
        if (p.y < -p.R * 2 - 60) { seed(p, false); continue; }
        // Se desvanecen cerca de los bordes de arriba y abajo, y titilan un poco.
        const edge = Math.min(1, y / (h * 0.12), (h - y) / (h * 0.25));
        if (edge <= 0) continue;
        const flick = p.kind === 'near' ? 0.75 + 0.25 * Math.sin(p.tw) : 0.45 + 0.55 * Math.pow(Math.sin(p.tw) * 0.5 + 0.5, 1.6);
        cx.globalAlpha = Math.min(1, o.opacity * p.a * flick * edge);
        const img = p.kind === 'far' ? sprites.dot : p.kind === 'mid' ? sprites.glow : sprites.bokeh;
        cx.drawImage(img, x - p.R, y - p.R, p.R * 2, p.R * 2);
      }
      cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    }
    addEventListener('resize', resize);
    resize(); requestAnimationFrame(frame);
  })();

  // "Pulsa cualquier botón": se configura en theme.json -> "splash" (ver TEMAS.md).
  let splashOpen = false, splashDone = null, dailyGame = null, dailyToday = null, splashShown = Promise.resolve();
  function openSplash(onClose) {
    const sp = Theme.json.splash || {};
    if (sp.enabled === false) return false;
    const el = $('#splash');
    // Juego del día: el mismo durante todo el día, distinto cada día.
    const withArt = lib.games.filter((g) => g.background || g.cover || g.art.length);
    if (withArt.length && sp.daily !== false) {
      const d = new Date(), key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      let h = 2166136261; for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
      dailyGame = withArt[(h >>> 0) % withArt.length];
      const today = todayGames().filter((g) => g.cover);
      dailyToday = today.length ? today[(h >>> 0) % today.length] : null;
      if (dailyToday) dailyGame = dailyToday;
    }
    const bg = sp.background ? (sp.background === 'none' ? '' : themeAsset(sp.background)) : dailyGame ? backdropOf(dailyGame).src : '';
    const dg = el.querySelector('.splash-daily');
    dg.hidden = !dailyGame;
    if (dailyGame) {
      const p = lib.platforms.find((x) => x.id === dailyGame.platform);
      dg.innerHTML = `${dailyGame.cover ? `<img src="${esc(dailyGame.cover)}" alt="">` : ''}<span><small>${dailyToday === dailyGame ? `Un día como hoy, en ${dailyGame.year}` : 'Juego del día'}</small><b>${esc(dailyGame.title)}</b>
        <em>${esc([p && p.name, dailyGame.year].filter(Boolean).join(' · '))}</em><i>${document.body.classList.contains('touch') ? 'Toca para verlo' : '<kbd>Y</kbd> para verlo'}</i></span>`;
      dg.onclick = (e) => { e.stopPropagation(); closeSplash(dailyGame); };
    }
    el.style.setProperty('--splash-bg', bg ? `url("${bg}")` : 'none');
    el.querySelector('.splash-logo').hidden = !sp.logo;
    if (sp.logo) el.querySelector('.splash-logo').src = themeAsset(sp.logo);
    el.querySelector('.splash-title').hidden = !!sp.logo;
    el.querySelector('.splash-title').textContent = (!sp.title || /^(archivo|boxshelf|alejandr[ií]a)$/i.test(sp.title)) ? 'relicario' : sp.title;
    // «Pulsa cualquier botón» va en un botón del color de acento, y debajo el número de juegos y consolas.
    // theme.json -> splash.pressButton: false vuelve a ponerlo todo en una línea.
    const touch = document.body.classList.contains('touch'), press = touch ? 'toca para empezar' : 'pulsa cualquier botón';
    let pb = el.querySelector('.splash-press');
    if (!sp.text && sp.pressButton !== false) {
      if (!pb) { pb = document.createElement('span'); pb.className = 'splash-press'; el.querySelector('.splash-text').before(pb); }
      pb.textContent = press; pb.classList.remove('on');
      el.querySelector('.splash-text').textContent = `${lib.games.length.toLocaleString('es')} juegos · ${lib.platforms.length} consolas`;
    } else {
      if (pb) pb.remove();
      el.querySelector('.splash-text').textContent = sp.text || `${lib.games.length.toLocaleString('es')} juegos · ${lib.platforms.length} consolas · ${press}`;
    }
    el.querySelector('.splash-sub').textContent = (!sp.subtitle || /^el archivo de videojuegos$/i.test(sp.subtitle)) ? 'el gran archivo de los videojuegos' : sp.subtitle;
    // 2.19.5 (Juanjo: «que salga todo a la vez, aunque tarde más al cargar»): el inicio no se enseña hasta tener
    // listos el GIF, las letras del nombre y del resto, y la carátula del juego del día (como mucho 25 s desde la 2.19.7). Mientras,
    // sigue la pantalla de carga. Con GIF ya no se prepara el mosaico de carátulas (no se ve y retrasaba lo demás).
    el.classList.remove('has-gif', 'gif-wait'); el.querySelector('.splash-gif')?.remove();
    // 2.19.7: además de cargadas, las imágenes se descodifican antes de enseñarlas (si no, en tu PC salían un poco después).
    const decoded = (im) => (im && im.naturalWidth && im.decode ? im.decode().catch(() => {}) : null);
    const loaded = (im) => new Promise((res) => { if (!im || im.complete) return res(); im.addEventListener('load', res, { once: true }); im.addEventListener('error', res, { once: true }); }).then(() => decoded(im));
    let gifOk = false;
    const waits = [], t0 = performance.now(), took = {}; // took: cuánto tardó cada cosa (va a registro.txt)
    const timed = (name, p) => Promise.resolve(p).then(() => { took[name] = Math.round(performance.now() - t0); });
    // 1.0.1: si hay GIF en Relicario-datos/inicio/, uno al azar de fondo, a pantalla completa (en vez del mosaico).
    if (sp.gifs !== false && api.splashGifs) {
      const gp = splashGifFirst || splashGif(); splashGifFirst = null; // 2.19.3: el primero ya viene cargándose desde el arranque
      waits.push(timed('gif', gp.then((g) => g && g.ready.then((ok) => (ok ? decoded(g.im) : null)).then(() => { if (g.im.naturalWidth) { el.querySelector('.splash-bg').after(g.im); gifOk = true; } }))));
    }
    // Las fuentes del inicio (se piden ya, aunque aún esté escondido).
    for (const q of ['.splash-title', '.splash-sub', '.splash-text', '.splash-press', '.splash-daily b', '.splash-daily small']) {
      const n = el.querySelector(q); if (!n || !document.fonts) continue;
      const cs = getComputedStyle(n);
      waits.push(timed('letra' + q.replace(/\W+/g, '-'), document.fonts.load(`${cs.fontStyle} ${cs.fontWeight} 64px ${cs.fontFamily}`, n.textContent || 'relicario').catch(() => {})));
    }
    // La carátula del juego del día y, si no hay GIF, la imagen de fondo.
    if (dailyGame && dailyGame.cover) { const ci = dg.querySelector('img'); waits.push(timed('caratula-del-dia', loaded(ci).then(() => ci && ci.naturalWidth && ci.classList.add('ld')))); }
    if (bg) { const im = new Image(); im.src = bg; waits.push(timed('fondo', loaded(im))); }
    // 2.19.7: hasta 25 s (antes 10): Juanjo prefiere esperar más con tal de que salga todo junto.
    let late = false;
    splashShown = Promise.race([Promise.all(waits), new Promise((r) => setTimeout(() => { late = true; r(); }, 25000))]).then(() => {
      try { api.splashLog && api.splashLog(`listo en ${Math.round(performance.now() - t0)} ms${late ? ' (se pasó de 25 s)' : ''} · ` + Object.entries(took).map(([k, v]) => `${k} ${v}`).join(', ')); } catch (e) { /* nada */ }
      if (!splashOpen) return; // se pulsó algo durante la carga
      if (gifOk) el.classList.add('has-gif');
      splashMotion(el, gifOk ? { ...sp, mosaic: false } : sp);
      el.hidden = false;
    });
    el.style.setProperty('--splash-in', sp.fadeIn || '1200ms');
    el.style.setProperty('--splash-out', sp.fadeOut || '700ms');
    document.body.classList.add('splash-on');
    splashOpen = true; splashDone = onClose;
    el.onclick = () => closeSplash();
    return true;
  }
  // Animación mientras se ve el inicio: columnas de carátulas del archivo que bajan muy despacio, oscurecidas, y un
  // destello que recorre el nombre cada pocos segundos. theme.json -> splash.mosaic / splash.shine (false los quita).
  function splashMotion(el, sp) {
    const t = el.querySelector('.splash-title');
    t.dataset.text = t.textContent;
    new MutationObserver(() => { if (t.dataset.text !== t.textContent) t.dataset.text = t.textContent; }).observe(t, { childList: true, characterData: true, subtree: true });
    const still = config.ui.reduceMotion;
    el.classList.toggle('title-shine', sp.shine !== false && !still);
    let m = el.querySelector('.splash-mosaic');
    if (sp.mosaic === false || still) { if (m) m.remove(); return; }
    const pool = lib.games.filter((g) => g.cover);
    if (pool.length < 12) { if (m) m.remove(); return; }
    if (!m) { m = document.createElement('div'); m.className = 'splash-mosaic'; el.querySelector('.splash-bg').after(m); }
    // Columnas fijas: la pared (girada) siempre cubre toda la pantalla, también las esquinas, sea cual sea el tamaño.
    const cols = 12, per = 7;
    // Miniaturas ligeras (?mini=1, guardadas en Relicario-datos/cache/mini) y, sobre todo, las que ya cargaron la vez
    // anterior: así salen al momento. El mosaico no aparece hasta que están casi todas, y las que falten se cambian
    // por otras ya cargadas, para que nunca quede un hueco oscuro.
    const mini = (src) => /^boxshelf:/.test(src) ? src + (src.includes('?') ? '&' : '?') + 'mini=1' : src;
    let ok = [];
    try { ok = JSON.parse(localStorage.getItem('bs-mosaic-ok') || '[]').filter((s) => typeof s === 'string'); } catch (e) { ok = []; }
    const known = new Set(pool.map((g) => g.cover));
    ok = ok.filter((s) => known.has(s));
    // Cuánto encaja cada consola (cajas verticales como PS2, GameCube o Mega Drive sí; PS1 o GBA, cuadradas o
    // apaisadas, no): se aprende de lo que se ve y se eligen más de las que encajan.
    let plat = {};
    try { plat = JSON.parse(localStorage.getItem('bs-mosaic-plat') || '{}') || {}; } catch (e) { plat = {}; }
    const platOf = new Map(pool.map((g) => [g.cover, g.platform]));
    const rate = (p) => { const r = plat[p] || [0, 0]; return (r[0] + 1) / (r[1] + 2); };
    const fromPool = () => {
      for (let k = 0; k < 25; k++) { const g = pool[Math.floor(Math.random() * pool.length)]; if (Math.random() < rate(g.platform)) return g.cover; }
      return pool[Math.floor(Math.random() * pool.length)].cover;
    };
    const pick = () => (ok.length >= 24 && Math.random() < 0.7 ? ok[Math.floor(Math.random() * ok.length)] : fromPool());
    let html = '';
    for (let c = 0; c < cols; c++) {
      const covers = Array.from({ length: per }, pick);
      const tiles = covers.map((src) => `<div class="sm-tile"><img src="${esc(mini(src))}" data-src="${esc(src)}" alt="" decoding="async"></div>`).join('');
      // La columna lleva sus carátulas dos veces para que el bucle no se note.
      html += `<div class="sm-col" style="--sm-dur:${Math.round(62 + Math.random() * 38)}s;--sm-delay:-${Math.round(Math.random() * 60)}s">${tiles}${tiles}</div>`;
    }
    m.classList.remove('sm-ready');
    // El inicio puede rehacerse (p. ej. al cargar el tema): cada vez es una «generación» y lo de la anterior se ignora.
    const gen = String((+m.dataset.gen || 0) + 1); m.dataset.gen = gen;
    const live = () => m.dataset.gen === gen && m.isConnected;
    m.innerHTML = `<div class="sm-wall">${html}</div>`;
    const imgs = [...m.querySelectorAll('.sm-tile img')];
    // Cada carátula sale dos veces en su columna (para el bucle): se tratan por parejas y se cambian a la vez.
    const pairs = [];
    m.querySelectorAll('.sm-col').forEach((col) => { const t = col.querySelectorAll('.sm-tile img'); for (let k = 0; k < per; k++) pairs.push([t[k], t[k + per]]); });
    // Unas cuantas de reserva, para cambiar las que no encajen sin repetir demasiado.
    const spares = Array.from({ length: 120 }, () => { const src = pick(), im = new Image(); im.decoding = 'async'; im.dataset.src = src; im.src = mini(src); return im; });
    // Solo valen las carátulas de proporción parecida a la casilla (vertical, ~3:4); las apaisadas (SNES americana,
    // N64…), las cuadradas y las que no cargan se cambian por otras, para que el recorte no corte medio dibujo.
    const loaded = (i) => i.naturalWidth > 0 && i.dataset.st !== 'err';
    const pending = (i) => !loaded(i) && i.dataset.st !== 'err';
    for (const i of [...imgs, ...spares]) {
      i.addEventListener('load', () => { i.dataset.st = 'ok'; });
      i.addEventListener('error', () => { i.dataset.st = 'err'; });
    }
    const fits = (i) => { const r = i.naturalWidth / i.naturalHeight; return r > 0.6 && r < 0.86; };
    const okImg = (i) => loaded(i) && fits(i);
    const bad = new Set();
    const fill = () => {
      if (!live()) return;
      const cands = [...pairs.map((p) => p[0]), ...spares].filter(okImg);
      if (!cands.length) return;
      const used = new Map();
      for (const [a] of pairs) if (okImg(a) || (a.dataset.swap && pending(a))) used.set(a.dataset.src, (used.get(a.dataset.src) || 0) + 1);
      for (const [a, b] of pairs) {
        // Ya está bien, aún carga antes de salir, o es un cambio que todavía se está pintando.
        if (okImg(a) || (pending(a) && (!m.classList.contains('sm-ready') || a.dataset.swap))) continue;
        if (loaded(a)) bad.add(a.dataset.src);
        // La menos repetida de las que ya están listas.
        let best = null, bn = Infinity;
        for (const c of cands) { const n = (used.get(c.dataset.src) || 0) + Math.random() * 0.5; if (n < bn) { bn = n; best = c; } }
        used.set(best.dataset.src, (used.get(best.dataset.src) || 0) + 1);
        for (const i of [a, b]) { i.dataset.swap = '1'; i.dataset.st = ''; i.src = best.src; i.dataset.src = best.dataset.src; }
      }
    };
    // Recordar las que encajan (y olvidar las que no) para la próxima vez.
    const seen = new Set();
    const remember = () => {
      if (!live()) return;
      for (const i of spares) if (loaded(i) && !fits(i)) bad.add(i.dataset.src);
      for (const i of [...pairs.map((p) => p[0]), ...spares]) {
        if (!loaded(i) || seen.has(i.dataset.src)) continue;
        seen.add(i.dataset.src);
        const p = platOf.get(i.dataset.src); if (!p) continue;
        const r = plat[p] || [0, 0]; r[1]++; if (fits(i)) r[0]++;
        if (r[1] > 400) { r[0] /= 2; r[1] /= 2; }
        plat[p] = r;
      }
      for (const s of bad) {
        if (seen.has(s)) continue; seen.add(s);
        const p = platOf.get(s); if (p) { const r = plat[p] || [0, 0]; r[1]++; plat[p] = r; }
      }
      try { localStorage.setItem('bs-mosaic-plat', JSON.stringify(plat)); } catch (e) { /* nada */ }
      const g = [...pairs.map((p) => p[0]), ...spares].filter(okImg).map((i) => i.dataset.src);
      try { localStorage.setItem('bs-mosaic-ok', JSON.stringify([...new Set([...g, ...ok])].filter((s) => !bad.has(s)).slice(0, 240))); } catch (e) { /* nada */ }
    };
    const show = () => { if (!live() || m.classList.contains('sm-ready')) return; m.classList.add('sm-ready'); fill(); remember(); };
    // Sale cuando han cargado casi todas (las de la pared y las de reserva), o a los 2,5 s como mucho.
    const all = [...pairs.map((p) => p[0]), ...spares];
    let left = all.length;
    const one = () => { if (!live()) return; --left; if (m.classList.contains('sm-ready')) fill(); else if (left <= all.length * 0.08) show(); };
    for (const a of all) { if (a.naturalWidth > 0) one(); else { a.addEventListener('load', one, { once: true }); a.addEventListener('error', one, { once: true }); } }
    setTimeout(show, 2500);
    for (const ms of [3500, 5000, 7000]) setTimeout(fill, ms);
    setTimeout(remember, 8000);
  }
  function closeSplash(openThis) {
    if (!splashOpen) return;
    splashOpen = false;
    const el = $('#splash');
    { const pb = el.querySelector('.splash-press'); if (pb) pb.classList.add('on'); } // borde de acento mientras se va
    // 1.0.2: sonido de «entrar» (Editor de tema > Sonido). 1.1.1: si hay sonidos en sonidos/entrar/, uno al azar.
    if (Theme.json.enterSound === false) Theme.play('accept');
    else if (!playEnterSound()) Theme.play('enter');
    el.classList.add('closing');
    document.body.classList.remove('splash-on');
    document.body.classList.add('app-enter');
    const ms = parseFloat(getComputedStyle(el).getPropertyValue('--splash-out')) || 700;
    setTimeout(() => { el.hidden = true; el.classList.remove('closing'); document.body.classList.remove('app-enter'); }, ms + 50);
    if (splashDone) splashDone();
    if (openThis) {
      const pi = lib.platforms.findIndex((p) => p.id === openThis.platform);
      if (enBiblioteca()) { bibSel = Math.max(0, pi); abreBiblioteca(); } else if (railPlats() !== lib.platforms) { menuTab = 0; buildPlatformRail(pi); } else railP.set(pi);
      openPlatform(openThis.platform);
      railG.set(games.indexOf(openThis));
      openGame(openThis);
    }
  }
  const themeAsset = (p) => (/^(https?|data|boxshelf|blob):/.test(p) ? p : (Theme.base || '') + encodeURIComponent(p).replace(/%2F/g, '/'));

  // ---------- Arranque ----------
  // Carga las extensiones (renderer/ext/*.js y *.css) antes de construir la interfaz.
  // 2.19.3: todas a la vez (antes una detrás de otra, ~70 archivos); async = false hace que se ejecuten en su orden.
  const ambientList = api.scanAmbient();
  await Promise.all((await api.listExt()).map((f) => new Promise((res) => {
    if (f.endsWith('.css')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f; l.onload = l.onerror = res; document.head.appendChild(l); return; }
    const sc = document.createElement('script'); sc.async = false; sc.src = f; sc.onload = sc.onerror = res; document.body.appendChild(sc);
  })));
  bootMark('extensiones');
  bootFill.to(0.6);
  for (const x of ext.explore) if (!x.show || x.show()) { if (x.first) EXPLORE.unshift(x); else EXPLORE.push(x); } // 1.1: tarjetas de Explorar de las extensiones (Revistas); 1.7.0: first = justo tras las consolas (Mi colección)
  Ambient.load(await ambientList);
  bootMark('ambiente');
  bootFill.to(0.7);
  await useTheme(config.theme);
  bootMark('tema');
  bootFill.to(0.85);
  buildPlatformRail(0);
  push('platforms');
  bootMark('menu');
  setTimeout(preparaTodo, 3000); // 4.10.2
  try { api.splashLog && api.splashLog('arranque (ms desde que se abre la ventana): ' + bootT.map(([k, v]) => `${k} ${v}`).join(', ')); } catch (e) { /* nada */ }
  const startSound = async () => { Ambient.play(config.ambient.sound, config.ambient.volume); await reloadMusic(); };
  await bootFill.done(); // el angelito se acaba de llenar antes de irse
  if (!openSplash(startSound)) await startSound(); else await splashShown; // 2.19.5: la carga sigue hasta que el inicio está entero
  { const b = $('#boot'); if (b) { b.classList.add('out'); setTimeout(() => b.remove(), 700); } } // fuera la pantalla de carga
  window.__boxshelf = { state, stack, get focused() { return focused; }, get tab() { return tab; } }; // para pruebas
})();
