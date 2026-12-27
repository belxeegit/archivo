// 2.17.0: «Adivina la captura» (Explorar → Descubrir). Idea de Juanjo (19-dic): «rollo Guess The Game, pero que cada
// intento sea una captura diferente». Eligió la maqueta A (clásica): la captura grande y debajo la fila de los seis
// intentos, cada uno con SU captura.
//   · Seis capturas DISTINTAS del mismo juego, una por intento. Cada fallo (o intento pasado) enseña la siguiente y
//     destapa una pista (consola, año, género, estudio, inicial). Las ya vistas se pueden volver a mirar con LB/RB.
//   · De dónde salen las capturas, por este orden:
//       1. Las del juego en el archivo (catálogo y Skraper), sin pantallas de título (llevan el nombre).
//       2. Las de IGDB (hasta 16 por juego, en HD), si hay claves de IGDB en Ajustes.
//       3. Fotogramas de los vídeos de Skraper del juego, sacados a lo largo del vídeo.
//     Se quitan las repetidas (las de cada región suelen ser la misma imagen) y las negras o lisas. Solo entran en el
//     quiz los juegos que llegan a seis capturas distintas.
//   · Reto diario con racha y un sobre de regalo al acertarlo (como los otros dos quiz); partida libre sin premio.
//   · Fallo de la misma saga en amarillo y más probabilidad para los juegos famosos (como en «Adivina la carátula»).
// Se llama quiz_captura.js para cargarse detrás de quiz.js; quiz.js no se toca. Datos en usuario/captura.json.
(function () {
  const B = window.Boxshelf; if (!B) return;
  const api = window.boxshelf || {};
  const esc = (s) => B.esc(s);
  const TRIES = 6;
  const CLUES = [
    ['Consola', (g) => platName(g)],
    ['Año', (g) => g.year || '¿?'],
    ['Género', (g) => g.genre || '¿?'],
    ['Estudio', (g) => g.developer || g.publisher || '¿?'],
    ['Empieza por', (g) => (cleanTitle(g.title).match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase()],
  ];

  // ---------- Datos guardados ----------
  // daily: el reto de hoy { date, id, shots: [{ src } | { video, t }], guesses, done, won } · resto como en quiz.js
  let Q = { daily: null, streak: 0, best: 0, last: '', played: 0, wins: 0, dist: [0, 0, 0, 0, 0, 0], seen: [], bad: [], free: { played: 0, wins: 0 } };
  let readOk = false;
  const ready = Promise.resolve(B.store.get('captura')).then((d) => { if (d && typeof d === 'object') Q = { ...Q, ...d, free: { ...Q.free, ...(d.free || {}) } }; readOk = true; })
    .catch((e) => { console.warn('captura: no se pudo leer usuario/captura.json', e); readOk = true; });
  const save = () => { if (!readOk) return; try { Promise.resolve(B.store.set('captura', Q)).catch(() => {}); } catch (e) { /* sin disco */ } };

  // ---------- Fechas ----------
  const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const yesterday = () => { const y = new Date(); y.setDate(y.getDate() - 1); return iso(y); };
  const DAY0 = new Date(2026, 11, 19, 12).getTime(); // reto nº 1: el día que se pidió
  const dayNum = (s = iso()) => Math.max(1, Math.round((new Date(s + 'T12:00:00').getTime() - DAY0) / 864e5) + 1);
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const longDate = (d = new Date()) => `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  function rng(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Juegos ----------
  const platName = (g) => { const p = (B.library.platforms || []).find((x) => x.id === g.platform); return (p && (p.short || p.name)) || g.platform || ''; };
  const cleanTitle = (t) => String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim();
  const key = (t) => B.norm(cleanTitle(t)).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a) /, '').replace(/ the$/, '').trim();
  const JUNK = /\b(demo|beta|proto(type)?|sample|kiosk|test ?cart|competition|powerfest|menu program|bios|unl|pirate|hack|homebrew|aftermarket|collection|compilation|anthology|\d+\s*-?in\s*-?\d+|vol(ume)?\.?\s*\d)\b/i;
  const FAMOUS = /\b(zelda|mario|luigi|yoshi|wario|donkey kong|kirby|metroid|pok[eé]mon|star ?fox|lylat|starwing|f-zero|smash bros|pikmin|animal crossing|fire emblem|earthbound|mother|golden ?eye|perfect dark|banjo|conker|sonic|final fantasy|dragon quest|kingdom hearts|chrono|secret of mana|seiken|castlevania|mega ?man|rockman|street fighter|tekken|mortal kombat|resident evil|biohazard|silent hill|metal gear|crash bandicoot|spyro|gran turismo|tomb raider|tony hawk|ratchet|jak|sly cooper|god of war|shadow of the colossus|ico|okami|devil may cry|halo|fable|gears of war|souls|bloodborne|elden ring|sekiro|ace attorney|phoenix wright|gyakuten|layton|tetris|pac-man|bomberman|contra|ninja gaiden|double dragon|prince of persia|rayman|spider-man|grand theft auto|gta|need for speed|fifa|pro evolution|winning eleven|persona|shin megami|xenoblade|splatoon|wave race|pilotwings|paper mario|mario kart|mario party|crazy taxi|shenmue|jet set radio|soul ?calibur|virtua|ridge racer|wipeout|parappa|klonoa|monster hunter|hollow knight|celeste|undertale|portal|half-life|bioshock|minecraft|doom|quake|tales of|suikoden|wild arms|breath of fire|star ocean|valkyrie profile|vagrant story|xenogears|parasite eve|dino crisis|onimusha|kid icarus|punch-out|excitebike|ice climber|duck hunt|dr\. mario|wii (sports|fit))\b/i;

  // Las capturas de partida que el juego ya trae (sin pantallas de título, que llevan el nombre) y sus vídeos.
  const isTitleShot = (s) => /title|sstitle|titlescreen/i.test(String(s || ''));
  // 2.26.6 (Juanjo): las «mix» de Skraper/ScreenScraper (captura con la caja 3D, el cartucho y el logo encima) llegan a
  // veces como captura y regalan la respuesta. Fuera por el nombre y, sobre todo, por la imagen: son PNG con fondo
  // transparente, y una captura de verdad no tiene ni un píxel transparente.
  const isMixName = (s) => /(^|[\/\\_-])(mix(rbv\d?|v\d)?|miximages?|composite)([\/\\_.-]|$)/i.test(dec(String(s || '').split(/[?#]/)[0]));
  const dec = (x) => { try { return decodeURIComponent(x); } catch (e) { return x; } };
  function localShots(g) {
    const titleSrc = new Set((g.art || []).filter((a) => a.type === 'title_screen').map((a) => a.src));
    const out = [];
    const add = (s) => { if (s && !titleSrc.has(s) && !isTitleShot(s) && !isMixName(s) && !out.includes(s)) out.push(s); };
    for (const a of g.art || []) if (a.type === 'screenshot' && !a.igdb) add(a.src);
    for (const s of g.screenshots || []) add(s);
    return out;
  }
  const videosOf = (g) => (g.art || []).filter((a) => a.type === 'video' && a.src && !/youtu/i.test(a.src)).map((a) => a.src);

  function fame(g) {
    let s = 1;
    s += Math.min(6, (g.versions || []).length) * 0.6;
    s += Math.min(8, (g.art || []).filter((a) => a.type === 'box_front').length) * 0.5;
    if (g.description) s += 1;
    if ((g.screenshots || []).length) s += 0.5;
    if ((g.manualPages || []).length || g.manualUrl) s += 0.7;
    if ((g.soundtracks || []).length || (g.soundtrack || []).length) s += 0.7;
    if (g.developer) s += 0.3;
    if (FAMOUS.test(g.title || '')) s += 6;
    return s;
  }
  let pool = null, titles = null, igdbOk = false;
  // 4.10.2: se prepara a ratos (B.preparado, app.js); build() lo deja hecho ya si aún no lo está.
  const lista = B.preparado(() => B.library.games.length + (igdbOk ? ':igdb' : ''), hazLista);
  const build = () => { lista.ya(); };
  function* hazLista() {
    const lib = B.library;
    let n = 0;
    const byKey = new Map();
    for (const g of lib.games) {
      if (++n % 25 === 0) yield;
      const k = key(g.title); if (!k) continue;
      let t = byKey.get(k);
      if (!t) byKey.set(k, (t = { k, title: cleanTitle(g.title), games: [], plats: new Set() }));
      t.games.push(g); t.plats.add(platName(g)); t.fame = Math.max(t.fame || 0, fame(g));
    }
    const nombres = [...byKey.values()];
    for (const t of nombres) { if (++n % 500 === 0) yield; t.n = B.norm(t.title); }
    // Candidatos: con carátula (para enseñarla al final) y con opciones de llegar a seis capturas.
    // Con IGDB casi cualquiera; sin IGDB, los que ya tienen varias capturas o un vídeo del que sacar fotogramas.
    const best = new Map();
    for (const g of lib.games) {
      if (++n % 25 === 0) yield;
      if (!g.cover || /nocover|placeholder/i.test(g.cover) || JUNK.test(g.title || '')) continue;
      const k = key(g.title); if (!k) continue;
      const room = localShots(g).length + (videosOf(g).length ? 6 : 0) + (igdbOk ? 6 : 0);
      if (room < TRIES) continue;
      const f = fame(g) + Math.min(6, localShots(g).length) * 0.2 + (videosOf(g).length ? 0.5 : 0);
      const b = best.get(k); if (!b || f > b.f) best.set(k, { g, f });
    }
    const orden = [...best.values()].sort((a, b) => b.f - a.f);
    orden.forEach((p, i) => { p.w = p.f * p.f * (i < 1500 ? 1 : 0.15); });
    titles = nombres; pool = orden;
  }
  const byId = (id) => B.library.games.find((g) => g.id === id);
  function pick(r, avoid) {
    build();
    const list = pool.filter((p) => !avoid.has(key(p.g.title)));
    const src = list.length ? list : pool;
    let tot = 0; for (const p of src) tot += p.w;
    let x = r() * tot;
    for (const p of src) { x -= p.w; if (x <= 0) return p.g; }
    return src.length ? src[src.length - 1].g : null;
  }

  // ---------- Capturas: cargar, comparar y quitar repetidas ----------
  const withTimeout = (p, ms, v) => Promise.race([p, new Promise((res) => setTimeout(() => res(v), ms))]);
  function loadImg(src) {
    // Con crossOrigin para poder comparar píxeles (boxshelf:// e IGDB lo permiten); si falla, sin él (y sin comparar).
    const one = (cors) => new Promise((res) => { const im = new Image(); if (cors) im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    return withTimeout(one(true).then((im) => im || one(false)), 12000, null);
  }
  // Huella pequeña: 16×12 en grises (para ver si dos capturas son la misma) y cuánto dibujo tiene (las negras, fuera).
  function print(src) {
    try {
      const c = document.createElement('canvas'); c.width = 16; c.height = 12;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, 16, 12);
      const d = x.getImageData(0, 0, 16, 12).data, v = [];
      for (let i = 0; i < d.length; i += 4) v.push(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11);
      const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
      // Parte transparente (mezclas con caja y logo): se mira en una copia algo mayor.
      const a = document.createElement('canvas'); a.width = 48; a.height = 36;
      const ax = a.getContext('2d', { willReadFrequently: true }); ax.drawImage(src, 0, 0, 48, 36);
      const ad = ax.getImageData(0, 0, 48, 36).data; let tr = 0;
      for (let i = 3; i < ad.length; i += 4) if (ad[i] < 235) tr++;
      return { bits: v.map((y) => (y > m ? 1 : 0)), m, sd, transp: tr / (48 * 36) };
    } catch (e) { return null; } // imagen que no deja leer píxeles
  }
  const dist = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
  // Fotogramas de un vídeo, repartidos (sin el principio, que suele ser un logo).
  function videoFrames(src, max) {
    return withTimeout(new Promise((res) => {
      const v = document.createElement('video'), out = [];
      v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'auto'; v.src = src;
      const T = [0.14, 0.27, 0.4, 0.52, 0.64, 0.76, 0.88];
      let i = 0;
      const fail = () => res(out);
      v.onerror = fail;
      v.onloadedmetadata = () => {
        if (!isFinite(v.duration) || v.duration < 2) return fail();
        const next = () => { if (i >= T.length || out.length >= max) return res(out); v.currentTime = T[i] * v.duration; };
        v.onseeked = () => {
          try {
            const w = Math.min(960, v.videoWidth || 640), h = Math.round(w * (v.videoHeight || 480) / (v.videoWidth || 640));
            const c = document.createElement('canvas'); c.width = w; c.height = h;
            c.getContext('2d').drawImage(v, 0, 0, w, h);
            out.push({ video: src, t: +(T[i] * v.duration).toFixed(2), url: c.toDataURL('image/jpeg', 0.9), canvas: c });
          } catch (e) { /* sin permiso para leer el vídeo */ }
          i++; next();
        };
        next();
      };
    }), 20000, []);
  }
  const frameCache = new Map(); // «vídeo#segundo» → dataURL (para repintar sin volver a buscar en el vídeo)
  // Junta las capturas de un juego, sin repetidas ni negras. Devuelve [{ src } | { video, t }] (lo que se guarda).
  async function gather(g, seed, need = TRIES) {
    const r = rng(seed);
    const kept = []; // { d (lo que se guarda), p (huella), local }
    const tryAdd = (d, p, local) => {
      if (kept.length >= 12) return;
      if (p) {
        if (p.sd < 14 || p.m < 14) return; // negra, blanca o lisa
        if (p.transp > 0.02) return; // mezcla con caja, cartucho y logo (fondo transparente)
        if (kept.some((k) => k.p && dist(k.p.bits, p.bits) <= 20)) return; // la misma (otra región, otro tamaño)
      } else if (kept.some((k) => k.d.src === d.src)) return;
      kept.push({ d, p, local });
    };
    for (const s of localShots(g).slice(0, 14)) { const im = await loadImg(s); if (im) tryAdd({ src: s }, print(im), true); }
    if (kept.length < need && igdbOk && api.igdbExtras) {
      try {
        const res = await withTimeout(api.igdbExtras({ id: g.id, title: g.title, platform: g.platform, igdbId: (g.igdb && g.igdb.id) || 0 }), 15000, null);
        const list = (res && res.ok && res.data && res.data.screenshots) || [];
        for (const s of list) { if (kept.length >= need + 2) break; const im = await loadImg(s); if (im) tryAdd({ src: s }, print(im), false); }
      } catch (e) { /* sin IGDB */ }
    }
    for (const v of videosOf(g)) {
      if (kept.length >= need) break;
      const fr = await videoFrames(v, 7);
      for (const f of fr) { frameCache.set(f.video + '#' + f.t, f.url); tryAdd({ video: f.video, t: f.t }, print(f.canvas), false); }
    }
    if (kept.length < need) return null;
    // Orden: primero las de IGDB y los fotogramas (al azar, con la semilla), y las del archivo al final: la captura
    // «de siempre» del juego suele ser la que más lo delata.
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const extra = shuffle(kept.filter((k) => !k.local)), local = shuffle(kept.filter((k) => k.local));
    // Al final, una o dos del archivo; si no hay bastantes de fuera, más del archivo.
    const nLocal = Math.max(need - extra.length, Math.min(local.length, 2));
    return [...extra.slice(0, need - nLocal), ...local.slice(0, nLocal)].map((k) => k.d);
  }
  // La imagen que se enseña de una captura guardada.
  async function shotUrl(d) {
    if (!d) return '';
    if (d.src) return d.src;
    const k = d.video + '#' + d.t;
    if (frameCache.has(k)) return frameCache.get(k);
    const url = await withTimeout(new Promise((res) => {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'auto'; v.src = d.video;
      v.onerror = () => res('');
      v.onloadedmetadata = () => { v.currentTime = Math.min(d.t, Math.max(0, v.duration - 0.1)); };
      v.onseeked = () => { try { const w = Math.min(960, v.videoWidth || 640), h = Math.round(w * (v.videoHeight || 480) / (v.videoWidth || 640)); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h); res(c.toDataURL('image/jpeg', 0.9)); } catch (e) { res(''); } };
    }), 15000, '');
    if (url) frameCache.set(k, url);
    return url;
  }

  // ---------- Partida ----------
  let G = null, root = null, typed = '', sugs = [], kbOpen = false, view = -1, urls = [], busy = false;
  // Busca un juego que llegue a seis capturas: va probando candidatos (con la misma semilla, el mismo orden).
  async function findGame(seed, avoid, onTry) {
    // Los que ya se miraron y no llegaban (Q.bad) no se vuelven a probar (con IGDB se miran de nuevo).
    const r = rng(seed), tried = new Set(avoid), bad = new Set(igdbOk ? [] : Q.bad || []);
    for (const id of bad) { const g = byId(id); if (g) tried.add(key(g.title)); }
    for (let n = 0; n < 60; n++) {
      const g = pick(r, tried); if (!g || tried.has(key(g.title))) return null;
      tried.add(key(g.title));
      if (onTry) onTry(n);
      const shots = await gather(g, seed + ':' + g.id);
      if (shots) return { g, shots };
      if (!igdbOk) { Q.bad = [...(Q.bad || []), g.id].slice(-4000); save(); }
    }
    return null;
  }
  async function hasMix(shots) {
    for (const d of shots || []) {
      if (!d || !d.src) continue;
      if (isMixName(d.src)) return true;
      const im = await loadImg(d.src), p = im && print(im);
      if (p && p.transp > 0.02) return true;
    }
    return false;
  }
  async function dailyGame(onTry) {
    const today = iso();
    if (!Q.daily || Q.daily.date !== today || !byId(Q.daily.id) || !(Q.daily.shots || []).length) {
      const f = await findGame('relicario-captura-' + today, new Set((Q.seen || []).slice(-120)), onTry);
      if (!f) return null;
      Q.daily = { date: today, id: f.g.id, shots: f.shots, guesses: [], done: false, won: false };
      Q.seen = [...(Q.seen || []), key(f.g.title)].slice(-200);
      save();
    } else if (!Q.daily.done && !Q.daily.checked) {
      // 2.26.6: un reto guardado por una versión anterior puede llevar una mezcla con la caja: se rehacen sus capturas
      // (mismo juego y mismos intentos); si el juego ya no llega a seis y no se ha jugado, se elige otro.
      const bad = await hasMix(Q.daily.shots);
      if (bad) {
        const g = byId(Q.daily.id), shots = g && await gather(g, 'relicario-captura-' + today + ':' + g.id);
        if (shots) Q.daily.shots = shots;
        else if (!(Q.daily.guesses || []).length) { Q.daily = null; save(); return dailyGame(onTry); }
      }
      Q.daily.checked = true; save();
    }
    return { daily: true, g: byId(Q.daily.id), shots: Q.daily.shots, guesses: Q.daily.guesses, done: Q.daily.done, won: Q.daily.won, num: dayNum(today) };
  }
  async function freeGame(onTry) {
    const avoid = new Set([...(Q.seen || []).slice(-40), ...(Q.daily ? [key((byId(Q.daily.id) || {}).title || '')] : [])]);
    const f = await findGame(Date.now() + ':' + Math.random(), avoid, onTry);
    return f ? { daily: false, g: f.g, shots: f.shots, guesses: [], done: false, won: false } : null;
  }
  const stage = () => Math.min(TRIES - 1, G.guesses.length);
  const isRight = (t) => !!t && t.games.some((x) => x === G.g) || (t && key(t.title) === key(G.g.title));
  function answer(t) {
    if (!G || G.done) return;
    if (t && G.guesses.some((x) => x && x === t.k)) { B.toast('Ese ya lo has dicho'); B.play('back'); return; }
    G.guesses.push(t ? t.k : '');
    const ok = !!t && isRight(t);
    if (ok || G.guesses.length >= TRIES) finish(ok);
    else { B.play(t ? 'back' : 'move'); if (G.daily) { Q.daily.guesses = G.guesses; save(); } if (t && sameSaga(t.k)) B.toast('¡Caliente! Es de la misma saga'); }
    typed = ''; sugs = []; kbOpen = false; view = -1;
    paint();
  }
  function finish(won) {
    G.done = true; G.won = won;
    B.play(won ? 'accept' : 'back');
    if (!G.daily) { Q.free.played++; if (won) Q.free.wins++; save(); return; }
    Object.assign(Q.daily, { guesses: G.guesses, done: true, won });
    Q.played = (Q.played || 0) + 1;
    if (won) {
      Q.wins = (Q.wins || 0) + 1;
      Q.dist[G.guesses.length - 1] = (Q.dist[G.guesses.length - 1] || 0) + 1;
      Q.streak = Q.last === yesterday() ? (Q.streak || 0) + 1 : 1;
      Q.best = Math.max(Q.best || 0, Q.streak); Q.last = Q.daily.date;
      Q.daily.reward = !!window.RelicarioSobres;
      if (window.RelicarioSobres && RelicarioSobres.grant) RelicarioSobres.grant(1).catch(() => {});
    } else Q.streak = 0;
    save();
  }
  const streakNow = () => (Q.last === iso() || Q.last === yesterday() ? Q.streak || 0 : 0);
  // Prepara las imágenes de las seis capturas (los fotogramas de vídeo se sacan una vez).
  async function prepare() { urls = await Promise.all(G.shots.map(shotUrl)); }

  // ---------- Pantalla ----------
  function titleOfKey(k) { build(); const t = titles.find((x) => x.k === k); return t ? t.title : k; }
  function sameSaga(k) {
    if (!k || !G) return false;
    build();
    const t = titles.find((x) => x.k === k); if (!t) return false;
    const s = B.sagaOf ? B.sagaOf(G.g) : null; if (!s) return false;
    if (t.games.some((x) => { const o = B.sagaOf(x); return o && o.key === s.key; })) return true;
    const STOP = new Set(['the', 'of', 'and', 'a', 'legend', 'super', 'new', 'game', 'games', 'adventure', 'adventures', 'world', 'series']);
    const words = key(s.name || '').split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
    const have = new Set(key(t.title).split(' '));
    return words.length > 0 && words.every((w) => have.has(w));
  }
  const pixelish = (i) => { const d = G.shots[i]; return !!(d && d.src && !/^https?:/i.test(d.src)); }; // las retro, sin suavizar
  function paint() {
    const el = root; if (!el || !G) return;
    el.classList.add('qz-screen', 'qc-screen');
    const s = stage(), done = G.done, g = G.g, n = G.guesses.length;
    const shown = view >= 0 ? view : s;
    const head = `<div class="qz-top"><div class="hero-kicker">${G.daily ? `Reto diario nº ${G.num} · ${longDate()}` : 'Partida libre'}</div>
      <div class="qz-streak"><i></i>${streakNow() ? `Racha de ${streakNow()} ${streakNow() === 1 ? 'día' : 'días'}` : 'Sin racha todavía'}</div></div>`;
    const img = (i, cls = '') => (urls[i] ? `<img class="qc-shot${pixelish(i) ? ' px' : ''}${cls}" src="${esc(urls[i])}" alt="">` : '<div class="qc-noimg">Sin imagen</div>');
    const fails = G.guesses.slice(0, done && G.won ? -1 : undefined).map((k) => (k ? `<span class="qz-fail${sameSaga(k) ? ' saga' : ''}">${sameSaga(k) ? '≈' : '✕'} <s>${esc(titleOfKey(k))}</s>${sameSaga(k) ? '<em>misma saga</em>' : ''}</span>` : '<span class="qz-fail skip">Pasado</span>')).join('');
    let stageHtml, side;
    if (!done) {
      const steps = Array.from({ length: TRIES }, (_, i) => {
        const gs = G.guesses[i];
        if (i < n) { const near = sameSaga(gs); return `<button type="button" class="qz-step past${near ? ' saga' : ''}${view === i ? ' sel' : ''}" data-nav data-step="${i}">${img(i)}<b>${near ? '≈' : gs ? '✕' : '–'}</b><span>${i + 1}</span></button>`; }
        if (i === s) return `<button type="button" class="qz-step cur${view < 0 ? ' sel' : ''}" data-nav data-step="${i}">${img(i)}<span>${i + 1}</span></button>`;
        return `<div class="qz-step fut"><em>${i + 1}</em></div>`;
      }).join('');
      stageHtml = `<div class="qz-stage"><div class="qz-frame qc-frame"><div class="qc-big">${img(shown)}<div class="qz-mode">Captura ${shown + 1} de ${TRIES}</div></div></div><div class="qz-steps qc-steps">${steps}</div></div>`;
      const clues = CLUES.map(([k, fn], i) => (i < n
        ? `<div class="qz-clue"><span>${k}</span><b>${esc(fn(g))}</b></div>`
        : `<div class="qz-clue lock"><span>${k}</span><i>tras el ${i + 1}.º fallo</i></div>`)).join('');
      side = `<div class="qz-kick">Intento ${s + 1} de ${TRIES}</div><h1 class="qz-h1">¿De qué juego <br>es esta captura?</h1>
        <div class="qz-sec">Pistas</div><div class="qz-clues">${clues}</div>
        ${fails ? `<div class="qz-sec">Fallos</div><div class="qz-fails">${fails}</div>` : ''}
        <div class="qz-answer" data-nav data-act="type"><input class="qz-input" type="text" autocomplete="off" spellcheck="false" placeholder="Escribe el nombre del juego…" value="${esc(typed)}"></div>
        <div class="qz-sugs"></div>
        <div class="qz-osk nav-trap"${kbOpen ? '' : ' hidden'}></div>`;
    } else {
      // Al terminar: la carátula y las seis capturas (también las que no llegaste a ver).
      const all = Array.from({ length: TRIES }, (_, i) => {
        const gs = G.guesses[i], ok = G.won && i === n - 1, near = i < n && !ok && sameSaga(gs);
        const mark = i < n ? `<b>${ok ? '✓' : near ? '≈' : gs ? '✕' : '–'}</b>` : '';
        return `<button type="button" class="qc-all-i${ok ? ' ok' : ''}${near ? ' saga' : ''}${i < n && !ok ? ' past' : ''}${view === i ? ' sel' : ''}" data-nav data-step="${i}">${img(i)}${mark}<span>${i + 1}</span></button>`;
      }).join('');
      const big = view >= 0 ? `<div class="qc-cover qc-cover-shot">${img(view)}</div>` : `<div class="qc-cover"><img src="${esc(g.cover)}" alt=""></div>`;
      stageHtml = `<div class="qz-stage qc-end">${big}<div class="qc-all-wrap"><div class="qz-sec">Las ${TRIES} capturas</div><div class="qc-all">${all}</div></div></div>`;
      const st = (l, v, sub) => `<div class="qz-stat"><div class="qz-sec">${l}</div><b>${v}</b><span>${sub}</span></div>`;
      side = `<div class="qz-kick ${G.won ? 'win' : 'lose'}">${G.won ? (n === 1 ? '¡A la primera!' : `¡Acertado en el intento ${n}!`) : 'Esta vez no ha podido ser'}</div>
        <h1 class="qz-h1 qz-name">${esc(cleanTitle(g.title))}</h1>
        <div class="qz-meta">${esc([platName(g), g.year, g.developer].filter(Boolean).join(' · '))}</div>
        ${G.daily ? `<div class="qz-stats">${st('Racha', streakNow(), streakNow() === 1 ? 'día' : 'días seguidos')}${st('Mejor', Q.best || 0, Q.best === 1 ? 'día' : 'días')}${st('Aciertos', Q.played ? Math.round(100 * (Q.wins || 0) / Q.played) + '%' : '—', `de ${Q.played} ${Q.played === 1 ? 'reto' : 'retos'}`)}</div>` : ''}
        ${G.daily && G.won && Q.daily.reward ? '<div class="qz-sec">Premio</div><div class="qz-prize"><div class="qz-pack"></div><div><b>1 sobre de cartas</b><span>Ya lo tienes en Mi colección → Sobres</span></div></div>' : ''}
        ${fails ? `<div class="qz-sec">Fallos</div><div class="qz-fails">${fails}</div>` : ''}
        ${G.daily ? '<p class="qz-next">Mañana, capturas nuevas. Mientras, juega las que quieras en partida libre.</p>' : ''}
        <div class="qz-btns"><button type="button" class="btn" data-nav data-act="ficha">Ver la ficha</button><button type="button" class="btn" data-nav data-act="free">${G.daily ? 'Partida libre' : 'Otra partida'}</button></div>`;
    }
    el.innerHTML = `<div class="qz qc">${head}${stageHtml}<div class="qz-side${kbOpen && !done ? ' qz-typing' : ''}">${side}</div></div>`;
    B.setBackground(done ? 'captura:' + g.id : 'captura', done ? g.cover : '', done ? null : '#1b2030');
    el.querySelectorAll('[data-step]').forEach((b) => {
      const i = +b.dataset.step;
      b.onclick = () => {
        if (done) { view = view === i ? -1 : i; B.play('move'); paint(); B.focus(root.querySelector(`[data-step="${i}"]`)); return; }
        if (i < n) { view = view === i ? -1 : i; B.play('move'); paint(); B.focus(root.querySelector(`[data-step="${i}"]`)); } else { view = -1; paint(); focusMain(); }
      };
    });
    if (!done) wireAnswer(el); else {
      el.querySelector('[data-act="ficha"]').onclick = () => B.openGame(g);
      el.querySelector('[data-act="free"]').onclick = () => startFree();
    }
    B.hints();
  }
  function focusMain() {
    if (!root) return;
    const t = (G && G.done) ? root.querySelector('[data-act="free"]') : kbOpen ? root.querySelector('.qz-osk [data-k="q"]') : root.querySelector('[data-act="type"]');
    if (t) B.focus(t);
  }
  function loading(el, msg) { el.classList.add('qz-screen', 'qc-screen'); el.innerHTML = `<div class="qz-loading qc-loading">${esc(msg)}</div>`; B.setBackground('captura', '', '#1b2030'); }
  async function startFree() {
    if (busy || !root) return;
    busy = true; const el = root;
    loading(el, 'Buscando capturas…');
    const f = await freeGame((n) => { if (n && root === el) loading(el, `Buscando un juego con seis capturas distintas… (${n + 1})`); });
    busy = false;
    if (root !== el) return;
    if (!f) { loading(el, 'No hay más juegos con seis capturas distintas.'); return; }
    G = f; view = -1; await prepare(); if (root !== el) return; paint(); focusMain();
  }

  // ---------- Escribir la respuesta (igual que en «Adivina la carátula») ----------
  const OSK_ROWS = ['1234567890', 'qwertyuiop', 'asdfghjklñ', "zxcvbnm-.'"];
  function suggest(q) {
    build();
    const w = B.norm(q).trim(); if (w.length < 2) return [];
    const words = w.split(/\s+/);
    const hit = titles.filter((t) => words.every((x) => t.n.includes(x)));
    const score = (t) => (t.n.startsWith(w) ? 0 : t.n.split(/[\s:\-]+/).some((p) => p.startsWith(words[0])) ? 1 : 2);
    return hit.sort((a, b) => score(a) - score(b) || b.fame - a.fame || a.title.length - b.title.length).slice(0, 5);
  }
  function paintSugs() {
    const box = root && root.querySelector('.qz-sugs'); if (!box) return;
    sugs = suggest(typed);
    const had = B.focused && box.contains(B.focused);
    box.innerHTML = sugs.map((t, i) => `<button type="button" class="qz-sug" data-nav data-sug="${i}"><span>${hl(t.title, typed)}</span><small>${esc([...t.plats].slice(0, 3).join(' · '))}</small></button>`).join('')
      || (typed.trim().length >= 2 ? '<div class="qz-sug-none">Ningún juego se llama así</div>' : '');
    box.querySelectorAll('[data-sug]').forEach((b) => (b.onclick = () => answer(sugs[+b.dataset.sug])));
    if (had) B.focus(box.querySelector('[data-sug]') || root.querySelector('[data-act="type"]'));
  }
  function hl(title, q) {
    const n = B.norm(title), w = B.norm(q).trim(), i = w ? n.indexOf(w) : -1;
    if (i < 0 || n.length !== title.length) return esc(title);
    return esc(title.slice(0, i)) + '<b>' + esc(title.slice(i, i + w.length)) + '</b>' + esc(title.slice(i + w.length));
  }
  function wireAnswer(el) {
    const inp = el.querySelector('.qz-input'), field = el.querySelector('[data-act="type"]');
    inp.addEventListener('input', () => { typed = inp.value; paintSugs(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); if (sugs[0]) answer(sugs[0]); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); const f = el.querySelector('[data-sug]'); if (f) { inp.blur(); B.focus(f); B.hints(); } }
    });
    field.onclick = (e) => { if (e.target !== inp) startTyping(); };
    paintSugs();
    if (kbOpen) paintOsk();
  }
  const pad = () => navigator.getGamepads && [...navigator.getGamepads()].some(Boolean);
  function startTyping() {
    const inp = root.querySelector('.qz-input');
    if (document.body.classList.contains('touch') || !pad()) { inp.focus(); return; }
    kbOpen = true; root.querySelector('.qz-side').classList.add('qz-typing'); paintOsk();
    B.focus(root.querySelector('.qz-osk [data-k="q"]')); B.hints();
  }
  function paintOsk() {
    const o = root.querySelector('.qz-osk'); if (!o) return;
    o.hidden = false;
    o.innerHTML = '<div class="qz-osk-sugs"></div><div class="qz-keys">' + OSK_ROWS.join('').split('').map((k) => `<button type="button" data-nav data-k="${esc(k)}">${esc(k)}</button>`).join('')
      + '<button type="button" data-nav data-k=" " class="wide">Espacio <kbd>Y</kbd></button><button type="button" data-nav data-k="del" class="wide">⌫ <kbd>X</kbd></button><button type="button" data-nav data-k="ok" class="wide ok">Cerrar</button></div>';
    o.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => key_(b.dataset.k)));
    paintOskSugs();
  }
  function paintOskSugs() {
    const box = root && root.querySelector('.qz-osk-sugs'); if (!box) return;
    const had = B.focused && box.contains(B.focused);
    box.innerHTML = `<div class="qz-osk-typed">${esc(typed) || '<i>Escribe el nombre del juego</i>'}<span class="qz-caret"></span></div>`
      + sugs.slice(0, 3).map((t, i) => `<button type="button" class="qz-sug" data-nav data-sug="${i}"><span>${hl(t.title, typed)}</span><small>${esc([...t.plats].slice(0, 2).join(' · '))}</small></button>`).join('');
    box.querySelectorAll('[data-sug]').forEach((b) => (b.onclick = () => answer(sugs[+b.dataset.sug])));
    if (had) B.focus(box.querySelector('[data-sug]') || root.querySelector('.qz-osk [data-k="q"]'));
  }
  function key_(k) {
    if (k === 'ok') { closeOsk(); return; }
    typed = k === 'del' ? typed.slice(0, -1) : (k === ' ' && (!typed || typed.endsWith(' '))) ? typed : (typed + k).slice(0, 60);
    const inp = root.querySelector('.qz-input'); if (inp) inp.value = typed;
    paintSugs(); paintOskSugs(); B.play('move');
  }
  function closeOsk() {
    kbOpen = false;
    const o = root.querySelector('.qz-osk'); if (o) { o.hidden = true; o.innerHTML = ''; }
    const sd = root.querySelector('.qz-side'); if (sd) sd.classList.remove('qz-typing');
    B.focus(root.querySelector('[data-sug]') || root.querySelector('[data-act="type"]')); B.hints();
  }

  // ---------- Registro ----------
  B.registerScreen('captura', {
    render: (el) => {
      root = el; typed = ''; sugs = []; kbOpen = false; view = -1;
      loading(el, 'Preparando el reto…');
      const igdb = api.igdbReady ? Promise.resolve(api.igdbReady()).catch(() => false) : Promise.resolve(false);
      Promise.all([ready, igdb]).then(async ([, ok]) => {
        igdbOk = !!ok;
        await lista.pronto(); // 4.10.2
        if (root !== el) return;
        const d = await dailyGame((n) => { if (n && root === el) loading(el, `Buscando un juego con seis capturas distintas… (${n + 1})`); });
        if (root !== el) return;
        G = d && d.g ? d : await freeGame();
        if (root !== el) return;
        if (!G) { loading(el, igdbOk ? 'No hay juegos con seis capturas distintas en tu archivo todavía.' : 'Hacen falta más capturas: pon tus claves de IGDB en Ajustes o importa los vídeos de Skraper.'); return; }
        await prepare(); if (root !== el) return;
        paint(); focusMain();
      });
    },
    onShow: () => { if (root && G && B.screen === 'captura') { paint(); focusMain(); } },
    onResize: () => { if (root && G) paint(); },
    get crumb() { return ['Explorar', 'Adivina la captura']; },
    hints: () => {
      const f = B.focused;
      if (!G) return [['B', 'Volver']];
      if (G.done) return [['A', 'Elegir'], ['LB RB', 'Ver capturas'], ['B', 'Volver']];
      if (kbOpen) return f && f.dataset.sug != null ? [['A', 'Responder'], ['B', 'Cerrar teclado']] : [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['B', 'Cerrar teclado']];
      if (f && f.dataset.sug != null) return [['A', 'Responder'], ['X', 'Pasar intento'], ['B', 'Volver']];
      return [['A', f && f.dataset.step != null ? 'Ver' : 'Escribir'], ['X', 'Pasar intento'], ['LB RB', 'Ver capturas'], ['B', 'Volver']];
    },
    onAction(a) {
      if (!G || !root) return false;
      const inp = root.querySelector('.qz-input');
      if (inp && document.activeElement === inp) { if (a === 'back') { inp.blur(); B.focus(root.querySelector('[data-act="type"]')); return true; } return false; }
      if (kbOpen) {
        if (a === 'back') { closeOsk(); B.play('back'); return true; }
        if (a === 'mark') { key_('del'); return true; }
        if (a === 'music') { key_(' '); return true; }
        if (a === 'menu') { closeOsk(); return true; }
        if (['prev', 'next', 'pagePrev', 'pageNext'].includes(a)) return true;
        return false;
      }
      if (a === 'mark' && !G.done) { answer(null); B.toast('Intento pasado: aquí tienes otra captura'); focusMain(); return true; }
      if (a === 'prev' || a === 'next') {
        // Se pasa por las capturas ya vistas y se vuelve a la de ahora (al terminar, por las seis y la carátula).
        const n = G.done ? TRIES : G.guesses.length; if (!n) return true;
        const order = [...Array(n).keys(), -1], i = order.indexOf(view);
        view = order[Math.max(0, Math.min(order.length - 1, i + (a === 'next' ? 1 : -1)))];
        B.play('move'); paint();
        B.focus(root.querySelector(view >= 0 ? `[data-step="${view}"]` : G.done ? '[data-act="free"]' : '[data-act="type"]'));
        return true;
      }
      if (a === 'back' && view >= 0) { view = -1; paint(); focusMain(); B.play('back'); return true; }
      return false;
    },
  });

  B.registerExplore({ id: 'captura', icon: '▣', name: 'Adivina la captura', color: '#24405a', open: () => B.openScreen('captura'),
    meta: () => {
      const d = Q.daily && Q.daily.date === iso() ? Q.daily : null;
      const s = streakNow();
      return d && d.done ? (d.won ? `Reto de hoy acertado${s > 1 ? ` · racha de ${s} días` : ''}` : 'Reto de hoy fallado · mañana, otro') : `Reto nº ${dayNum()} sin jugar${s ? ` · racha de ${s} ${s === 1 ? 'día' : 'días'}` : ''}`;
    },
    text: () => 'Seis capturas distintas del mismo juego, una por intento. Un reto al día y un sobre si lo aciertas.' });
})();
