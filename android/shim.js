// relicario para Android: sustituye al proceso principal de Electron (main.js + preload.js).
// La interfaz (renderer/) es la misma que en el PC; aquí solo se cambia de dónde salen los datos:
//  - Catálogos de consolas: se bajan de GitHub (rama «catalogos») y se guardan en el móvil (IndexedDB).
//  - Arte: se pide a su URL de origen a través de la app (que lo guarda en caché y sigue los enlaces de libretro).
//  - Música de fondo: una carpeta del móvil que eliges tú.
//  - Mando: lo lee la app de Android y lo pasa a la interfaz como acciones (Input.emit).
// Fuera del móvil (navegador de escritorio, para pruebas) funciona igual pero sin la parte nativa.
(function () {
  const A = window.RelicarioAndroid || null; // puente nativo (MainActivity.java)
  const BASE = 'https://raw.githubusercontent.com/belxeegit/archivo/catalogos/catalogo/';
  const MANIFEST = window.__RELICARIO__ || { themes: ['cine'], version: '' };
  const DEFAULT = { theme: 'cine', music: { folder: '', volume: 0.5, shuffle: true, enabled: true }, ambient: { sound: 'bosque', volume: 0.35 }, fullscreen: true };
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  // ---------- Callbacks del lado nativo ----------
  let cbN = 0; const cbs = {};
  window.__relCb = (id, value) => { const f = cbs[id]; delete cbs[id]; if (f) f(value); };
  const nativeAsync = (fn, ...args) => new Promise((res) => { const id = 'c' + (++cbN); cbs[id] = res; A[fn](id, ...args); });

  // ---------- Arte: a través de la caché de la app ----------
  const proxied = (url) => (A && /^https?:/i.test(url) ? '/art?u=' + encodeURIComponent(url) : url);

  // ---------- Base de datos local (catálogos instalados) ----------
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('relicario', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('catalogos'); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function idb(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction('catalogos', mode), st = tx.objectStore('catalogos');
      const req = fn(st);
      tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error);
    });
  }
  const catGetAll = () => idb('readonly', (s) => s.getAll());
  const catPut = (rec) => idb('readwrite', (s) => s.put(rec, rec.id));
  const catDel = (id) => idb('readwrite', (s) => s.delete(id));

  async function gunzipText(buf) {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([buf]).stream().pipeThrough(ds);
    return await new Response(stream).text();
  }
  async function sha256(buf) {
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  async function get(url) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 30000);
    let r;
    try { r = await fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store', signal: ac.signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'GitHub no responde; prueba otra vez' : 'No hay conexión con GitHub'); }
    finally { clearTimeout(timer); }
    if (!r.ok) throw new Error(r.status === 404 ? 'Todavía no hay catálogos publicados' : 'GitHub respondió ' + r.status);
    return await r.arrayBuffer();
  }
  const entries = (j) => (Array.isArray(j) ? j : j.catalogs || j.catalogos || j.consoles || j.platforms || []);
  const versionOf = (e) => String(e.version || e.updated || e.sha256 || '');
  let index = null;
  async function catalogsList() {
    index = JSON.parse(new TextDecoder().decode(await get(BASE + 'index.json')));
    const have = new Map((await catGetAll()).map((c) => [c.id, c]));
    return entries(index).map((e) => {
      const m = have.get(e.id);
      return { id: e.id, name: e.name || e.id, year: e.year || 0, games: e.games || 0, bytes: e.bytes || 0,
        installed: !!m, outdated: !!m && m.version !== versionOf(e) };
    });
  }
  const progress = [];
  async function catalogInstall(id) {
    if (!index) await catalogsList();
    const e = entries(index).find((x) => x.id === id);
    if (!e) throw new Error('No hay catálogo de ' + id);
    progress.forEach((f) => f(`Bajando el catálogo de ${e.name || id}…`));
    const gz = await get(BASE + (e.file || id + '.json.gz'));
    const text = /\.gz$/i.test(e.file || '.gz') ? await gunzipText(gz) : new TextDecoder().decode(gz);
    if (e.sha256) {
      const a = await sha256(gz), b = a === e.sha256 ? a : await sha256(new TextEncoder().encode(text));
      if (a !== e.sha256 && b !== e.sha256) throw new Error('El catálogo de ' + (e.name || id) + ' llegó dañado; prueba otra vez');
    }
    const lib = JSON.parse(text);
    if (!lib || !Array.isArray(lib.games)) throw new Error('El catálogo de ' + (e.name || id) + ' no es válido');
    await catPut({ id, version: versionOf(e), name: e.name || id, games: lib.games.length, gz, installed: new Date().toISOString() });
    return { ok: true, id, name: e.name || id, games: lib.games.length };
  }
  const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { return { ok: false, error: e.message || String(e) }; } };

  // ---------- Biblioteca: une los catálogos instalados (como loadOne/loadLibrary de main.js) ----------
  let platformDefaults = null, platformLogos = {};
  const ALIAS = { psx: 'ps1', playstation: 'ps1', megadrive: 'md', famicom: 'nes', gameboy: 'gb', mastersystem: 'sms', dreamcast: 'dc', gamecube: 'gc', ngc: 'gc',
    xbox360: 'x360', n3ds: '3ds', nintendo3ds: '3ds', ds: 'nds', nintendods: 'nds', nswitch: 'switch', ns: 'switch', playstation3: 'ps3', playstation4: 'ps4' };
  function loadOne(lib, base) {
    const isUrl = (p) => /^(https?|data|blob):/i.test(p || '');
    const rel = (p) => (!p ? '' : isUrl(p) ? proxied(p) : base ? base + p : '');
    // Igual que en el PC: si hay URL de origen se usa esa; si no, la ruta (solo vale en la biblioteca de ejemplo).
    const ru = (src, url) => (url && /^https:/i.test(url) ? proxied(url) : rel(src));
    for (const p of lib.platforms || []) {
      for (const k of ['logo', 'background', 'icon', 'iconMono', 'video']) p[k] = ru(p[k], p[k + 'Url']);
      const def = platformDefaults[ALIAS[p.id] || p.id] || platformDefaults[p.id] || {};
      p.trailers = (p.trailers && p.trailers.length ? p.trailers : def.trailers || []).filter((t) => t && t.url);
      if (!p.photoCredit && def.photoCredit) p.photoCredit = def.photoCredit;
      if (!p.logo) p.logo = platformLogos[ALIAS[p.id] || p.id] || '';
      const urls = [...new Set([p.photoUrl, ...(def.photoUrls || [])].filter(Boolean))];
      p.photo = p.photo && !isUrl(p.photo) && base ? base + p.photo : urls.length ? proxied(urls[0]) : '';
    }
    for (const g of lib.games || []) {
      // Campos que la interfaz pinta tal cual: solo números.
      for (const k of ['year']) if (g[k] != null && g[k] !== '') { const n = parseInt(g[k], 10); g[k] = Number.isFinite(n) ? n : ''; }
      // Las capturas de los catálogos vienen como rutas: su URL está en art[] con el mismo src.
      const urlOf = new Map();
      for (const a of [...(g.art || []), ...(g.versions || []).flatMap((v) => v.art || [])]) if (a && a.src && a.url) urlOf.set(a.src, a.url);
      const fu = (s) => ru(s, urlOf.get(s));
      g.cover = ru(g.cover, g.coverUrl || urlOf.get(g.cover));
      g.logo = ru(g.logo, g.logoUrl || urlOf.get(g.logo));
      g.versions = (g.versions || []).map((v) => ({
        ...v, cover: ru(v.cover, v.coverUrl || urlOf.get(v.cover)), logo: ru(v.logo, v.logoUrl || urlOf.get(v.logo)),
        art: (v.art || []).filter((a) => a && (a.src || a.url)).map((a) => ({ ...a, src: ru(a.src, a.url) })).filter((a) => a.src),
      }));
      g.trailers = (g.trailers || []).filter((t) => t && t.url);
      g.background = fu(g.background);
      g.manualPath = ''; g.manualUrl = g.manual && /\.pdf$/i.test(g.manual) && base ? base + g.manual : '';
      g.manualPages = (g.manualPages || []).map(fu).filter(Boolean);
      g.screenshots = (g.screenshots || []).map(fu).filter(Boolean);
      g.art = (g.art || []).filter((a) => a && (a.src || a.url)).map((a) => ({ ...a, src: ru(a.src, a.url) })).filter((a) => a.src);
      g.soundtrack = []; g.soundtrackDir = '';
      g.soundtracks = (g.soundtracks || []).map((al) => ({ ...al, cover: fu(al.cover),
        tracks: (al.tracks || []).map((t) => ({ ...t, url: /^https?:/i.test(t.url || '') ? t.url : '' })) }));
      g.video = /^https?:/i.test(g.video || '') ? g.video : '';
    }
    return lib;
  }
  function merge(libs) {
    const all = { platforms: [], games: [] }, ids = new Set(), ents = new Map();
    for (const lib of libs) {
      for (const p of lib.platforms || []) {
        const have = all.platforms.find((x) => x.id === p.id);
        if (!have) all.platforms.push(p);
        else for (const [k, v] of Object.entries(p)) if (v && (!have[k] || (Array.isArray(have[k]) && !have[k].length))) have[k] = v;
      }
      for (const g of lib.games || []) if (!ids.has(g.id)) { ids.add(g.id); all.games.push(g); }
      for (const e of lib.entities || []) {
        all.entities = all.entities || [];
        const have = ents.get(e.id);
        if (!have) { const n = { ...e, roles: [...(e.roles || [])] }; ents.set(e.id, n); all.entities.push(n); continue; }
        have.games = (+have.games || 0) + (+e.games || 0);
        for (const r of e.roles || []) if (!have.roles.includes(r)) have.roles.push(r);
        for (const [k, v] of Object.entries(e)) if (v && !have[k]) have[k] = v;
      }
      for (const [k, v] of Object.entries(lib)) if (!(k in all)) all[k] = v;
    }
    all.platforms.sort((a, b) => (+a.year || 9999) - (+b.year || 9999) || String(a.name).localeCompare(String(b.name)));
    return all;
  }
  async function loadLibrary() {
    platformDefaults = platformDefaults || await fetch('defaults/platforms.json').then((r) => r.json()).catch(() => ({}));
    platformLogos = MANIFEST.platformLogos || {};
    const cats = (await catGetAll().catch(() => [])).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const libs = [];
    for (const c of cats) {
      try { libs.push(loadOne(JSON.parse(await gunzipText(c.gz)), '')); } catch (e) { console.error('Catálogo', c.id, e); }
    }
    if (libs.length) return { library: merge(libs), dirs: cats.map((c) => 'relicario-biblioteca-' + c.id) };
    const ex = await fetch('library/games.json').then((r) => r.json());
    delete ex._nota;
    return { library: merge([loadOne(ex, 'library/')]), dirs: ['/library'] };
  }

  // Al abrir: actualiza en segundo plano los catálogos que tengan versión nueva en GitHub.
  let onUpdated = null;
  async function updateInstalled() {
    if (!(await catGetAll()).length) return;
    const done = [];
    for (const c of await catalogsList()) if (c.installed && c.outdated) { await catalogInstall(c.id); done.push(c.name); }
    if (done.length && onUpdated) onUpdated(done);
  }

  // ---------- Temas: los de serie van dentro de la app; los tuyos (Editor de tema) se guardan en el móvil ----------
  const userThemes = () => ls.get('relicario-temas', {});
  async function loadTheme(name) {
    const mine = userThemes()[name];
    const from = mine ? mine.from : name;
    if (!MANIFEST.themes.includes(from)) return null;
    const base = 'themes/' + from + '/';
    try {
      const json = mine ? mine.json : await fetch(base + 'theme.json').then((r) => r.json());
      const css = await fetch(base + 'theme.css').then((r) => (r.ok ? r.text() : '')).catch(() => '');
      return { name, json, css, base };
    } catch (e) { return null; }
  }
  const themeNames = () => [...MANIFEST.themes, ...Object.keys(userThemes())];

  // ---------- Música de fondo: una carpeta del móvil ----------
  // En Ajustes se ve un nombre legible («Móvil › Music»); la dirección real de Android se guarda aparte.
  const folders = () => ls.get('relicario-carpetas', {});
  async function scanMusic(folder) {
    if (!A || !folder) return [];
    const uri = folders()[folder] || folder;
    try {
      return JSON.parse(A.listAudio(uri) || '[]').map((t) => ({ title: t.title, url: '/media?u=' + encodeURIComponent(t.uri) }));
    } catch (e) { return []; }
  }
  async function pickFolder() {
    if (!A) return '';
    const uri = (await nativeAsync('pickFolder')) || '';
    if (!uri) return '';
    let path = '';
    try { path = decodeURIComponent((uri.split('/tree/')[1] || '').split('/')[0]); } catch (e) { /* nada */ }
    const label = 'Móvil › ' + (path.replace(/^primary:/, '').replace(/^[^:]+:/, 'Tarjeta › ').replace(/\//g, ' › ') || 'carpeta');
    const all = folders(); all[label] = uri; ls.set('relicario-carpetas', all);
    return label;
  }

  const openUrl = async (url) => {
    if (A) { A.openExternal(String(url)); return true; }
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); return true;
  };

  window.boxshelf = {
    getState: async () => {
      const c = ls.get('boxshelf-config', {}) || {};
      const { library, dirs } = await loadLibrary();
      setTimeout(() => updateInstalled().catch(() => {}), 6000);
      const config = { ...DEFAULT, ...c, music: { ...DEFAULT.music, ...(c.music || {}) }, ambient: { ...DEFAULT.ambient, ...(c.ambient || {}) } };
      if (A) A.setFullscreen(config.fullscreen !== false);
      return { config, library, themes: themeNames(), dataDir: '', libraryDir: dirs[0], libraryDirs: dirs, portable: false, version: MANIFEST.version };
    },
    loadTheme,
    saveConfig: async (c) => { ls.set('boxshelf-config', c); return true; },
    scanMusic,
    pickFolder,
    openManual: async () => false,
    openDataDir: async () => { if (A) A.toast('En el móvil los datos se guardan dentro de la app'); return false; },
    toggleFullscreen: async () => {
      if (A) return A.toggleFullscreen();
      try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch (e) {}
      return !!document.fullscreenElement;
    },
    quit: async () => { if (A) A.quit(); },
    onThemeChanged: () => {},
    listUserFiles: async () => [],
    detector: async () => null,
    storeGet: async (name) => ls.get('boxshelf-store-' + name, null),
    storeSet: async (name, data) => { ls.set('boxshelf-store-' + name, data); return true; },
    listExt: async () => MANIFEST.ext || [],
    scanAmbient: async () => [],
    saveScreenshot: async () => '',
    openTrailer: openUrl,
    openExternal: openUrl,
    catalogsList: wrap(async () => ({ ok: true, list: await catalogsList() })),
    catalogInstall: wrap(catalogInstall),
    catalogRemove: wrap(async (id) => { await catDel(id); return { ok: true }; }),
    onCatalogProgress: (cb) => progress.push(cb),
    onCatalogsUpdated: (cb) => { onUpdated = cb; },
    addThemeFont: async () => { if (A) A.toast('En el móvil no se pueden añadir fuentes; usa las del tema'); return null; },
    saveTheme: async (name, json) => {
      try {
        const all = userThemes();
        let target = String(name || '').replace(/[^\w.-]/g, '');
        const from = all[target] ? all[target].from : target;
        if (!MANIFEST.themes.includes(from)) return { ok: false, error: 'No encuentro el tema' };
        if (!all[target]) { target = 'mi-' + target; json = { ...json, name: /^Mi /.test(json.name || '') ? json.name : 'Mi ' + (json.name || name) }; }
        all[target] = { from, json };
        ls.set('relicario-temas', all);
        return { ok: true, name: target, title: json.name || target, themes: themeNames() };
      } catch (e) { return { ok: false, error: e.message }; }
    },
  };

  // ---------- Mando (lo lee Android y llega aquí ya traducido) ----------
  // La Gamepad API del navegador se sustituye por un mando «virtual» con solo el stick derecho (para girar la caja 3D),
  // así no hay pulsaciones dobles: los botones y la cruceta llegan una sola vez, por Input.emit.
  if (A) {
    const pad = { id: 'relicario', connected: false, buttons: [], axes: [0, 0, 0, 0], mapping: 'standard', index: 0, timestamp: 0 };
    navigator.getGamepads = () => (pad.connected ? [pad] : []);
    window.__relPad = {
      action: (a) => { if (window.Input) Input.emit(a, 'gamepad'); },
      stick: (x, y) => { pad.axes[2] = x; pad.axes[3] = y; },
      connected: (on) => {
        pad.connected = !!on;
        if (!document.body) return;
        document.body.classList.toggle('has-gamepad', !!on);
        // Con mando se ven sus botones; al desconectarlo vuelve lo táctil si la pantalla lo es.
        document.body.classList.toggle('touch', !on && matchMedia('(pointer: coarse)').matches);
      },
      back: () => { if (window.Input) Input.emit('back', 'keyboard'); },
    };
  }

  // ---------- Táctil: botones de volver y ajustes, y deslizar en las filas ----------
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.getElementById('topbar');
    const back = document.createElement('button');
    back.id = 'web-back'; back.type = 'button'; back.setAttribute('aria-label', 'Volver'); back.textContent = '‹';
    back.onclick = () => Input.emit('back');
    const gear = document.createElement('button');
    gear.id = 'web-menu'; gear.type = 'button'; gear.setAttribute('aria-label', 'Ajustes'); gear.textContent = '⚙';
    gear.onclick = () => Input.emit('menu');
    bar.prepend(back); bar.append(gear);
    let sx = 0, sy = 0, t0 = 0;
    document.addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; t0 = Date.now(); }, { passive: true });
    document.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.3 || Date.now() - t0 > 800) return;
      const scr = document.body.dataset.screen;
      if (scr === 'detail') { Input.emit(dx < 0 ? 'next' : 'prev'); return; }
      if (scr === 'viewer' || e.target.closest('.rail') || !['platforms', 'games', 'settings'].includes(scr)) {
        const n = Math.min(6, Math.max(1, Math.round(Math.abs(dx) / 90)));
        for (let i = 0; i < n; i++) Input.emit(dx < 0 ? 'right' : 'left');
      }
    }, { passive: true });
    document.body.classList.add('web', 'android');
    if (A && A.hasGamepad()) window.__relPad.connected(true);
  });
})();
