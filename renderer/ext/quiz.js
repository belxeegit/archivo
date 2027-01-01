// 1.17.0: «Adivina la carátula» (Explorar → Descubrir). Idea de Juanjo, con la mecánica de Guess The Game:
// una carátula que se va desvelando en 6 intentos, cada uno más fácil, y una pista nueva tras cada fallo.
//   · Tres formas, mezcladas (Juanjo: «podríamos mezclar los 3 tipos»): borrosa (se va enfocando), pixelada
//     (gana resolución) y aumentada (un trozo con zoom que se va alejando). Cada partida usa una al azar; en
//     Ajustes → «Adivina la carátula» se puede dejar fija una sola.
//   · Reto diario: el mismo juego todo el día, racha de días seguidos y un sobre de regalo al acertarlo.
//   · Partida libre: todas las que quieras, sin premio.
//   · Más probabilidad para los juegos famosos (fame(g)): cuántas regiones/versiones y carátulas tiene en el
//     catálogo, lo documentado que está (texto, capturas, manual, música) y una lista de sagas conocidas.
// Se responde eligiendo un juego de la lista (teclado en pantalla con sugerencias, como Buscar). Las sugerencias
// son solo texto, sin carátulas, para no chivar la respuesta. Datos en Relicario-datos/usuario/quiz.json.
(function () {
  const B = window.Boxshelf; if (!B) return;
  const esc = (s) => B.esc(s);
  const TRIES = 6;
  const MODES = { blur: 'Borrosa', pix: 'Pixelada', zoom: 'Aumentada' };
  const MODE_IDS = Object.keys(MODES);
  // Cuánto se ve en cada intento (del 1 al 6). Al acertar o al gastar los 6 sale la carátula entera.
  const BLUR = [0.040, 0.028, 0.019, 0.012, 0.007, 0.0035]; // radio del desenfoque, en fracción del ancho
  const PIX = [8, 13, 20, 32, 50, 72];                        // cuadros a lo ancho
  const ZOOM = [0.13, 0.2, 0.3, 0.44, 0.6, 0.8];              // trozo que se ve, en fracción del ancho
  const CLUES = [
    ['Consola', (g) => platName(g)],
    ['Año', (g) => g.year || '¿?'],
    ['Género', (g) => g.genre || '¿?'],
    ['Estudio', (g) => g.developer || g.publisher || '¿?'],
    ['Empieza por', (g) => (cleanTitle(g.title).match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase()],
  ];

  // ---------- Datos guardados ----------
  // daily: el reto de hoy { date, id, mode, guesses: [id|'' (pasado)], done, won } · last: último reto acertado
  // streak / best: racha de días seguidos · stats: partidas y aciertos por intento · seen: juegos de los últimos retos
  let Q = { daily: null, streak: 0, best: 0, last: '', played: 0, wins: 0, dist: [0, 0, 0, 0, 0, 0], seen: [], free: { played: 0, wins: 0 } };
  let readOk = false;
  const ready = Promise.resolve(B.store.get('quiz')).then((d) => { if (d && typeof d === 'object') Q = { ...Q, ...d, free: { ...Q.free, ...(d.free || {}) } }; readOk = true; repasa(); })
    .catch((e) => { console.warn('quiz: no se pudo leer usuario/quiz.json', e); });
  const save = () => { if (!readOk) return; try { Promise.resolve(B.store.set('quiz', Q)).catch(() => {}); } catch (e) { /* sin disco */ } };
  const modePref = () => { const c = B.config || {}; return (c.ui && c.ui.quizMode) || 'mix'; };

  // ---------- Fechas ----------
  const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const yesterday = () => { const y = new Date(); y.setDate(y.getDate() - 1); return iso(y); };
  const DAY0 = new Date(2026, 11, 11, 12).getTime(); // reto nº 1: el día que se pidió
  const dayNum = (s = iso()) => Math.max(1, Math.round((new Date(s + 'T12:00:00').getTime() - DAY0) / 864e5) + 1);
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const longDate = (d = new Date()) => `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  // 3.1.0: dias = { fecha: 1 acertado | 0 fallado }. Con el móvil y con varios PCs los retos no llegan en orden, así que la
  // racha se saca de ahí. Lo de antes de la 3.1.0 se apunta a partir de la racha que hubiera.
  const mas = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  function repasa() {
    if (!Q.dias) { Q.dias = {}; for (let i = 0; Q.last && i < Math.min(400, Q.streak || 0); i++) Q.dias[mas(Q.last, -i)] = 1; }
    const ds = Object.keys(Q.dias).sort(), fin = ds[ds.length - 1]; if (!fin) return;
    let n = 0; for (let d = fin; Q.dias[d]; d = mas(d, -1)) n++;
    for (let i = ds.length - 1; i >= 0; i--) if (Q.dias[ds[i]]) { if (ds[i] > (Q.last || '')) Q.last = ds[i]; break; }
    if (n || fin >= (Q.last || '')) Q.streak = Q.dias[fin] ? n : 0;
    Q.best = Math.max(Q.best || 0, Q.streak || 0);
  }
  const apunta = (dia, won) => { Q.dias = Q.dias || {}; Q.dias[dia] = won ? 1 : 0; for (const d of Object.keys(Q.dias).sort().slice(0, -400)) delete Q.dias[d]; repasa(); };
  // Azar con semilla (el reto del día sale siempre igual).
  function rng(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Juegos ----------
  const platName = (g) => { const p = (B.library.platforms || []).find((x) => x.id === g.platform); return (p && (p.short || p.name)) || g.platform || ''; };
  const cleanTitle = (t) => String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim();
  const key = (t) => B.norm(cleanTitle(t)).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a) /, '').replace(/ the$/, '').trim();
  // Lo que no es un juego normal: demos, prototipos, recopilatorios, programas…
  const JUNK = /\b(demo|beta|proto(type)?|sample|kiosk|test ?cart|competition|powerfest|menu program|bios|unl|pirate|hack|homebrew|aftermarket|collection|compilation|anthology|\d+\s*-?in\s*-?\d+|vol(ume)?\.?\s*\d)\b/i;
  // Sagas y juegos muy conocidos (y los que más le gustan a Juanjo): suben mucho la probabilidad.
  const FAMOUS = /\b(zelda|mario|luigi|yoshi|wario|donkey kong|kirby|metroid|pok[eé]mon|star ?fox|lylat|starwing|f-zero|smash bros|pikmin|animal crossing|fire emblem|earthbound|mother|golden ?eye|perfect dark|banjo|conker|sonic|final fantasy|dragon quest|kingdom hearts|chrono|secret of mana|seiken|castlevania|mega ?man|rockman|street fighter|tekken|mortal kombat|resident evil|biohazard|silent hill|metal gear|crash bandicoot|spyro|gran turismo|tomb raider|tony hawk|ratchet|jak|sly cooper|god of war|shadow of the colossus|ico|okami|devil may cry|halo|fable|gears of war|souls|bloodborne|elden ring|sekiro|ace attorney|phoenix wright|gyakuten|layton|tetris|pac-man|bomberman|contra|ninja gaiden|double dragon|prince of persia|rayman|spider-man|grand theft auto|gta|need for speed|fifa|pro evolution|winning eleven|persona|shin megami|xenoblade|splatoon|wave race|pilotwings|paper mario|mario kart|mario party|street racer|crazy taxi|shenmue|jet set radio|soul ?calibur|virtua|ridge racer|wipeout|parappa|klonoa|monster hunter|hollow knight|celeste|undertale|portal|half-life|bioshock|minecraft|doom|quake|tales of|suikoden|wild arms|breath of fire|star ocean|valkyrie profile|vagrant story|xenogears|parasite eve|dino crisis|onimusha|kid icarus|punch-out|excitebike|ice climber|duck hunt|dr\. mario|wii (sports|fit))\b/i;
  let pool = null, titles = null;
  function fame(g) {
    let s = 1;
    s += Math.min(6, (g.versions || []).length) * 0.6;                                  // regiones y revisiones
    s += Math.min(8, (g.art || []).filter((a) => a.type === 'box_front').length) * 0.5; // carátulas de varios países
    if (g.description) s += 1;
    if ((g.screenshots || []).length) s += 0.5;
    if ((g.manualPages || []).length || g.manualUrl) s += 0.7;
    if ((g.soundtracks || []).length || (g.soundtrack || []).length) s += 0.7;
    if (g.developer) s += 0.3;
    if (FAMOUS.test(g.title || '')) s += 6;
    return s;
  }
  // 4.10.2: se prepara a ratos (B.preparado, app.js); build() lo deja hecho ya si aún no lo está.
  const lista = B.preparado(() => B.library.games.length, hazLista);
  const build = () => { lista.ya(); };
  function* hazLista() {
    const lib = B.library;
    let n = 0;
    // Una entrada por título (el mismo juego en varias consolas cuenta como uno al responder).
    const byKey = new Map();
    for (const g of lib.games) {
      if (++n % 100 === 0) yield;
      const k = key(g.title); if (!k) continue;
      let t = byKey.get(k);
      if (!t) byKey.set(k, (t = { k, title: cleanTitle(g.title), games: [], plats: new Set() }));
      t.games.push(g); t.plats.add(platName(g)); t.fame = Math.max(t.fame || 0, fame(g));
    }
    const nombres = [...byKey.values()];
    for (const t of nombres) { if (++n % 500 === 0) yield; t.n = B.norm(t.title); }
    // Del mismo título, solo la versión más famosa (para que no salga Ocarina tres veces).
    const best = new Map();
    for (const g of lib.games) {
      if (++n % 100 === 0) yield;
      if (!g.cover || /nocover|placeholder/i.test(g.cover) || JUNK.test(g.title || '')) continue;
      const k = key(g.title); if (!k) continue;
      const f = fame(g); const b = best.get(k); if (!b || f > b.f) best.set(k, { g, f, k });
    }
    const orden = [...best.values()].sort((a, b) => b.f - a.f);
    // Peso: fama al cuadrado. Los 1.500 más famosos llevan casi todo; el resto sale de vez en cuando.
    orden.forEach((p, i) => { p.w = p.f * p.f * (i < 1500 ? 1 : 0.15); });
    titles = nombres; pool = orden;
  }
  const byId = (id) => B.library.games.find((g) => g.id === id);
  function pick(r, avoid) {
    build();
    const list = pool.filter((p) => !avoid.has(p.k));
    const src = list.length ? list : pool;
    let tot = 0; for (const p of src) tot += p.w;
    let x = r() * tot;
    for (const p of src) { x -= p.w; if (x <= 0) return p.g; }
    return src.length ? src[src.length - 1].g : null;
  }
  // 5.3.3 (Juanjo: «¿puede ser que salga siempre el mismo?»): con la mezcla, nunca la misma forma dos veces seguidas.
  // El reto: cada tres días salen las tres, en un orden que depende solo de la fecha (igual en el PC y en el móvil).
  function modeOfDay(d) {
    const m = modePref(); if (MODES[m]) return m;
    const n = dayNum(d) - 1; let prev = '', ord = [];
    for (let b = 0; b <= Math.floor(n / 3); b++) {
      const r = rng('relicario-quiz-forma-' + b), left = MODE_IDS.slice(); ord = [];
      while (left.length) ord.push(left.splice(Math.floor(r() * left.length), 1)[0]);
      if (ord[0] === prev) ord.push(ord.shift());
      prev = ord[2];
    }
    return ord[n % 3];
  }
  // Las partidas libres: distinta de la que se acaba de jugar.
  function modeOfFree(r) {
    const m = modePref(); if (MODES[m]) return m;
    // Al volver a entrar se ve el reto: cuentan el reto y la última libre (Q.free.mode).
    const no = G && !G.daily ? [G.mode] : [Q.daily && Q.daily.mode, Q.free.mode], ids = MODE_IDS.filter((x) => !no.includes(x));
    return ids[Math.floor(r() * ids.length)];
  }

  // ---------- Partida ----------
  // G: la partida en pantalla. daily: true para el reto del día.
  let G = null, root = null, typed = '', sugs = [], kbOpen = false, view = -1, anchor = null, imgCache = null;
  // Si cambia el ajuste y el reto de hoy está sin empezar, el reto cambia también.
  function repasaForma() {
    const D = Q.daily; if (!D || D.date !== iso() || D.done || D.guesses.length) return;
    const m = modeOfDay(D.date); if (m !== D.mode) { D.mode = m; save(); }
  }
  function dailyGame() {
    const today = iso();
    if (!Q.daily || Q.daily.date !== today || !byId(Q.daily.id)) {
      const r = rng('relicario-quiz-' + today);
      const c = (Q.cal || {})[today], prev = c && enCal(c); // 3.1.0: si está en el calendario que tiene el móvil, ese
      const g = prev || pick(r, new Set((Q.seen || []).slice(-120)));
      if (!g) return null;
      Q.daily = { date: today, id: g.id, mode: modeOfDay(today), guesses: [], done: false, won: false };
      Q.seen = [...(Q.seen || []), key(g.title)].slice(-200);
      save();
    }
    repasaForma();
    return { daily: true, g: byId(Q.daily.id), mode: Q.daily.mode, guesses: Q.daily.guesses, done: Q.daily.done, won: Q.daily.won, num: dayNum(today) };
  }
  function freeGame() {
    const r = rng(Date.now() + ':' + Math.random());
    const avoid = new Set([...(Q.seen || []).slice(-40), ...(Q.daily ? [key((byId(Q.daily.id) || {}).title || '')] : [])]);
    const g = pick(r, avoid);
    if (!g) return null;
    const mode = modeOfFree(r); Q.free.mode = mode; save();
    return { daily: false, g, mode, guesses: [], done: false, won: false };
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
    if (G.daily && Q.daily.date in (Q.dias || {})) { Object.assign(Q.daily, { guesses: G.guesses, done: true, won }); save(); return; } // ya lo habías terminado en el móvil
    if (!G.daily) { Q.free.played++; if (won) Q.free.wins++; save(); return; }
    Object.assign(Q.daily, { guesses: G.guesses, done: true, won });
    Q.played = (Q.played || 0) + 1;
    if (won) {
      Q.wins = (Q.wins || 0) + 1;
      apunta(Q.daily.date, true);
      Q.dist[G.guesses.length - 1] = (Q.dist[G.guesses.length - 1] || 0) + 1;
      Q.daily.reward = !!window.RelicarioSobres;
      if (window.RelicarioSobres && RelicarioSobres.grant) RelicarioSobres.grant(1).catch(() => {});
    } else apunta(Q.daily.date, false);
    save();
  }
  const streakNow = () => (Q.last === iso() || Q.last === yesterday() ? Q.streak || 0 : 0);

  // ---------- La carátula con el efecto ----------
  function loadImg(src) {
    if (imgCache && imgCache.src === src) return imgCache.p;
    const p = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    imgCache = { src, p }; return p;
  }
  // Para la aumentada: un punto con dibujo (no un fondo liso). Se busca en una copia pequeña; si no se puede leer, al azar.
  function findAnchor(im, seed) {
    const r = rng(seed);
    try {
      const W = 48, H = Math.max(8, Math.round(48 * im.naturalHeight / im.naturalWidth));
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0, W, H);
      const d = x.getImageData(0, 0, W, H).data;
      let best = null, bs = -1;
      for (let i = 0; i < 40; i++) {
        const cx = 0.2 + r() * 0.6, cy = 0.2 + r() * 0.6, px = Math.round(cx * W), py = Math.round(cy * H);
        // Mejor un trozo con color y dibujo (un personaje) que un borde blanco y negro o un fondo liso.
        let sum = 0, sq = 0, sat = 0, n = 0;
        for (let yy = Math.max(0, py - 4); yy < Math.min(H, py + 4); yy++) for (let xx = Math.max(0, px - 4); xx < Math.min(W, px + 4); xx++) {
          const o = (yy * W + xx) * 4, v = d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11;
          sat += Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]);
          sum += v; sq += v * v; n++;
        }
        const s = n ? (sat / n) * 1.6 + Math.min(60, Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2))) : 0;
        if (s > bs) { bs = s; best = { x: cx, y: cy }; }
      }
      if (best) return best;
    } catch (e) { /* imagen de otro origen: sin leer píxeles */ }
    return { x: 0.3 + r() * 0.4, y: 0.3 + r() * 0.4 };
  }
  // Pinta la carátula en box con el efecto del intento s (0-5) o entera (s = -1).
  async function paintArt(box, s, small) {
    const src = G.g.cover, gen = (box.dataset.gen = String((+box.dataset.gen || 0) + 1));
    const im = await loadImg(src);
    if (box.dataset.gen !== gen || !box.isConnected) return;
    if (!im) { box.innerHTML = '<div class="qz-noimg">No se pudo cargar la carátula</div>'; return; }
    const ar = im.naturalWidth / im.naturalHeight || 0.75;
    box.style.setProperty('--ar', ar);
    if (!small) fitArt(box, ar);
    if (s < 0) { box.innerHTML = `<img src="${esc(src)}" alt="">`; return; }
    const w = box.clientWidth || 300;
    if (G.mode === 'pix') {
      const c = document.createElement('canvas'), n = PIX[s], h = Math.max(1, Math.round(n / ar));
      c.width = n; c.height = h;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, n, h);
      box.replaceChildren(c);
      return;
    }
    if (G.mode === 'zoom') {
      if (!anchor || anchor.src !== src) anchor = { src, ...findAnchor(im, src + (G.daily ? Q.daily.date : '')) };
      const f = ZOOM[s], sc = 1 / f;
      // El trozo visible no se sale de la carátula.
      const cx = Math.min(1 - f / 2, Math.max(f / 2, anchor.x)), cy = Math.min(1 - f / 2, Math.max(f / 2, anchor.y));
      box.innerHTML = `<img src="${esc(src)}" alt="" style="transform-origin:0 0;transform:translate(${(-(cx - f / 2) * sc * 100).toFixed(3)}%,${(-(cy - f / 2) * sc * 100).toFixed(3)}%) scale(${sc.toFixed(4)})">`;
      return;
    }
    box.innerHTML = `<img src="${esc(src)}" alt="" style="filter:blur(${(BLUR[s] * w).toFixed(1)}px);transform:scale(1.12)">`;
  }
  // La carátula ocupa todo el sitio que hay sin deformarse.
  function fitArt(box, ar) {
    const wrap = box.parentElement; if (!wrap) return;
    const W = wrap.clientWidth, H = wrap.clientHeight; if (!W || !H) return;
    let w = W, h = W / ar; if (h > H) { h = H; w = H * ar; }
    box.style.width = Math.floor(w) + 'px'; box.style.height = Math.floor(h) + 'px';
    const tag = wrap.querySelector('.qz-mode'); // la etiqueta, en la esquina de la carátula
    if (tag) { tag.style.left = `calc(${Math.floor((W - w) / 2)}px + 1em)`; tag.style.top = `calc(${Math.floor((H - h) / 2)}px + 1em)`; }
  }

  // ---------- Pantalla ----------
  function titleOfKey(k) { build(); const t = titles.find((x) => x.k === k); return t ? t.title : k; }
  // 2.1.1 (Juanjo): un fallo de la misma saga que el juego bueno sale en amarillo, para ir encaminando.
  // Vale si comparten saga (la de Sagas) o si el título dicho lleva el nombre de la saga del bueno («Zelda II»).
  function sameSaga(k) {
    if (!k || !G) return false;
    build();
    const t = titles.find((x) => x.k === k); if (!t) return false;
    const s = B.sagaOf ? B.sagaOf(G.g) : null; if (!s) return false;
    if (t.games.some((x) => { const o = B.sagaOf(x); return o && o.key === s.key; })) return true;
    // Sagas que el archivo separa (Zelda II va aparte de The Legend of Zelda): cuentan las palabras que dan nombre a la saga.
    const STOP = new Set(['the', 'of', 'and', 'a', 'legend', 'super', 'new', 'game', 'games', 'adventure', 'adventures', 'world', 'series']);
    const words = key(s.name || '').split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
    const have = new Set(key(t.title).split(' '));
    return words.length > 0 && words.every((w) => have.has(w));
  }
  function paint() {
    const el = root; if (!el || !G) return;
    el.classList.add('qz-screen');
    const s = stage(), done = G.done, g = G.g, n = G.guesses.length;
    const shown = view >= 0 ? view : done ? -1 : s;
    const steps = Array.from({ length: TRIES }, (_, i) => {
      const gs = G.guesses[i];
      if (i < n) {
        const ok = done && G.won && i === n - 1, near = !ok && sameSaga(gs);
        return `<button type="button" class="qz-step ${ok ? 'ok' : 'past'}${near ? ' saga' : ''}${view === i ? ' sel' : ''}" data-nav data-step="${i}"><div class="qz-mini"></div><b>${ok ? '✓' : near ? '≈' : '✕'}</b><span>${i + 1}</span></button>`;
      }
      if (!done && i === s) return `<button type="button" class="qz-step cur${view < 0 ? ' sel' : ''}" data-nav data-step="${i}"><em>Ahora</em><span>${i + 1}</span></button>`;
      return `<div class="qz-step fut"><em>${done ? '·' : '?'}</em><span>${i + 1}</span></div>`;
    }).join('');
    const clues = CLUES.map(([k, fn], i) => (done || i < n
      ? `<div class="qz-clue"><span>${k}</span><b>${esc(fn(g))}</b></div>`
      : `<div class="qz-clue lock"><span>${k}</span><i>tras el intento ${i + 1}</i></div>`)).join('');
    const fails = G.guesses.slice(0, done && G.won ? -1 : undefined).map((k) => (k ? `<span class="qz-fail${sameSaga(k) ? ' saga' : ''}">${sameSaga(k) ? '≈' : '✕'} <s>${esc(titleOfKey(k))}</s>${sameSaga(k) ? '<em>misma saga</em>' : ''}</span>` : '<span class="qz-fail skip">Intento pasado</span>')).join('');
    const head = `<div class="qz-top"><div class="hero-kicker">${G.daily ? `Reto diario nº ${G.num} · ${longDate()}` : 'Partida libre'}</div>
      <div class="qz-streak"><i></i>${streakNow() ? `Racha de ${streakNow()} ${streakNow() === 1 ? 'día' : 'días'}` : 'Sin racha todavía'}</div></div>`;
    let side;
    if (!done) {
      side = `<div class="qz-kick">Intento ${s + 1} de ${TRIES}</div><h1 class="qz-h1">¿De qué juego <br>es esta carátula?</h1>
        <div class="qz-sec">Pistas</div><div class="qz-clues">${clues}</div>
        ${fails ? `<div class="qz-sec">Fallos</div><div class="qz-fails">${fails}</div>` : ''}
        <div class="qz-answer" data-nav data-act="type"><input class="qz-input" type="text" autocomplete="off" spellcheck="false" placeholder="Escribe el nombre del juego…" value="${esc(typed)}"></div>
        <div class="qz-sugs"></div>
        <div class="qz-osk nav-trap"${kbOpen ? '' : ' hidden'}></div>`;
    } else {
      const st = (l, v, sub) => `<div class="qz-stat"><div class="qz-sec">${l}</div><b>${v}</b><span>${sub}</span></div>`;
      side = `<div class="qz-kick ${G.won ? 'win' : 'lose'}">${G.won ? (n === 1 ? '¡A la primera!' : `¡Acertado en el ${n}.º intento!`) : 'Esta vez no ha podido ser'}</div>
        <h1 class="qz-h1 qz-name">${esc(cleanTitle(g.title))}</h1>
        <div class="qz-meta">${esc([platName(g), g.year, g.developer].filter(Boolean).join(' · '))}</div>
        ${G.daily ? `<div class="qz-stats">${st('Racha', streakNow(), streakNow() === 1 ? 'día' : 'días seguidos')}${st('Mejor', Q.best || 0, Q.best === 1 ? 'día' : 'días')}${st('Aciertos', Q.played ? Math.round(100 * (Q.wins || 0) / Q.played) + '%' : '—', `de ${Q.played} ${Q.played === 1 ? 'reto' : 'retos'}`)}</div>` : ''}
        ${G.daily && G.won && Q.daily.reward ? '<div class="qz-sec">Premio</div><div class="qz-prize"><div class="qz-pack"></div><div><b>1 sobre de cartas</b><span>Ya lo tienes en Mi colección → Sobres</span></div></div>' : ''}
        ${G.daily ? `<p class="qz-next">Mañana, un reto nuevo. Mientras, juega las que quieras en partida libre.</p>` : ''}
        <div class="qz-btns"><button type="button" class="btn" data-nav data-act="ficha">Ver la ficha</button><button type="button" class="btn" data-nav data-act="free">${G.daily ? 'Partida libre' : 'Otra partida'}</button></div>`;
    }
    el.innerHTML = `<div class="qz">${head}<div class="qz-stage"><div class="qz-frame"><div class="qz-art"></div>${done ? '' : `<div class="qz-mode">${MODES[G.mode]}</div>`}</div>
      <div class="qz-steps">${steps}</div></div><div class="qz-side${kbOpen && !done ? ' qz-typing' : ''}">${side}</div></div>`;
    // De fondo, nada que chive el juego; al terminar, su carátula.
    B.setBackground(done ? 'quiz:' + g.id : 'quiz', done ? g.cover : '', done ? null : '#1b2030');
    const art = el.querySelector('.qz-art');
    requestAnimationFrame(() => paintArt(art, shown));
    el.querySelectorAll('.qz-step[data-step]').forEach((b) => {
      const i = +b.dataset.step, mini = b.querySelector('.qz-mini');
      if (mini) paintArt(mini, i, true);
      b.onclick = () => { if (i < n || (done && i === n - 1)) { view = view === i ? -1 : i; B.play('move'); paint(); B.focus(root.querySelector(`[data-step="${i}"]`)); } else { view = -1; paint(); focusMain(); } };
    });
    if (!done) wireAnswer(el); else {
      el.querySelector('[data-act="ficha"]').onclick = () => B.openGame(g);
      el.querySelector('[data-act="free"]').onclick = () => { const f = freeGame(); if (f) { G = f; anchor = null; view = -1; paint(); focusMain(); } };
    }
    B.hints();
  }
  function focusMain() {
    if (!root) return;
    const t = (G && G.done) ? root.querySelector('[data-act="free"]') : kbOpen ? root.querySelector('.qz-osk [data-k="q"]') : root.querySelector('[data-act="type"]');
    if (t) B.focus(t);
  }

  // ---------- Escribir la respuesta ----------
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
  // Resalta lo escrito dentro del título (sin tildes ni mayúsculas).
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

  // ---------- En el móvil (3.1.0, ext/movil.js) ----------
  // El reto de cada día se decide con un año de adelanto (Q.cal) y se sube a la nube: así el móvil juega el mismo sin el PC.
  const enCal = (c) => byId(c.id) || (build(), (pool.find((p) => p.k === c.k && p.g.platform === c.p) || {}).g) || null;
  function calendario(dias) {
    build(); if (pool.length < 200) return null; // con la biblioteca de ejemplo no hay para un año
    const hoy = iso(), cal = {}; for (const [d, c] of Object.entries(Q.cal || {})) if (d >= hoy) cal[d] = c;
    if (Q.daily && Q.daily.date === hoy && !cal[hoy]) { const g = byId(Q.daily.id); if (g) cal[hoy] = { id: g.id, k: key(g.title), p: g.platform, m: Q.daily.mode }; }
    const usados = [...(Q.seen || []).slice(-120), ...Object.keys(cal).sort().map((d) => cal[d].k)];
    for (let i = 0; i < dias; i++) {
      const d = mas(hoy, i); if (cal[d]) continue;
      const r = rng('relicario-quiz-' + d), g = pick(r, new Set(usados.slice(-Math.min(365, Math.floor(pool.length / 2)))));
      usados.push(key(g.title)); cal[d] = { id: g.id, k: key(g.title), p: g.platform, m: modeOfDay(d) };
    }
    // La forma no se queda fijada con el calendario: si estaba en «Siempre pixelada» al hacerlo, el año entero salía así.
    repasaForma();
    for (const d of Object.keys(cal)) cal[d].m = Q.daily && Q.daily.date === d ? Q.daily.mode : modeOfDay(d);
    Q.cal = cal; save(); return cal;
  }
  window.RelicarioQuiz = {
    fama: (g) => fame(g), raro: (g) => JUNK.test(g.title || ''), // 3.15.0: los más conocidos primero, en la tienda (tienda.js)
    async retos(dias, ntit) {
      await ready; if (!readOk) return null;
      const cal = calendario(dias); if (!cal) return null;
      const sagas = new Map(), saga = (g) => { const s = B.sagaOf ? B.sagaOf(g) : null; if (!s) return 0; if (!sagas.has(s.key)) sagas.set(s.key, sagas.size + 1); return sagas.get(s.key); };
      const out = [], salen = new Set();
      for (const d of Object.keys(cal).sort()) {
        const g = enCal(cal[d]); if (!g) continue;
        const s = B.sagaOf ? B.sagaOf(g) : null; salen.add(key(g.title));
        out.push({ d, m: cal[d].m, k: key(g.title), t: cleanTitle(g.title), p: g.platform, pistas: CLUES.map(([n, f]) => [n, String(f(g))]), s: saga(g), sw: s ? s.name || '' : '', url: g.cover });
      }
      // Los nombres que se pueden responder: los más conocidos y todos los que salen.
      const lista = titles.filter((t) => !JUNK.test(t.title)).sort((a, b) => b.fame - a.fame), van = lista.filter((t, i) => i < ntit || salen.has(t.k));
      return { dias: out, titulos: van.map((t) => [t.title, [...t.plats].slice(0, 3).join(' · '), saga(t.games[0])]) };
    },
    async estado() {
      await ready; const D = Q.daily;
      return { dias: Q.dias || {}, best: Q.best || 0, hoy: D && D.done ? { date: D.date, guesses: D.guesses, won: D.won } : null };
    },
    // Un reto terminado en el móvil. Devuelve true si trae sobre: cada día cuenta el primero que se termina.
    async aplicar(ev) {
      await ready;
      if (!readOk) throw new Error('No se pudo leer el quiz');
      const dia = String(ev.dia); if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia > mas(iso(), 1) || dia in (Q.dias || {})) return false;
      const gs = (Array.isArray(ev.guesses) ? ev.guesses : []).slice(0, TRIES).map((x) => String(x).slice(0, 200)), won = !!ev.won;
      const c = (Q.cal || {})[dia], g = c && enCal(c);
      if (g && dia === iso()) {
        Q.daily = { date: dia, id: g.id, mode: c.m, guesses: gs, done: true, won, reward: won };
        if (!(Q.seen || []).includes(c.k)) Q.seen = [...(Q.seen || []), c.k].slice(-200);
      }
      Q.played = (Q.played || 0) + 1;
      if (won) { Q.wins = (Q.wins || 0) + 1; const i = Math.max(0, gs.length - 1); Q.dist[i] = (Q.dist[i] || 0) + 1; }
      apunta(dia, won);
      await B.store.set('quiz', Q);
      return won;
    },
  };

  // ---------- Registro ----------
  B.registerScreen('quiz', {
    render: (el) => {
      root = el; typed = ''; sugs = []; kbOpen = false; view = -1;
      el.innerHTML = '<div class="qz-loading">Preparando el reto…</div>';
      ready.then(() => lista.pronto()).then(() => {
        if (root !== el) return;
        const d = dailyGame();
        G = d && d.g ? d : freeGame();
        if (!G) { el.innerHTML = '<div class="qz-loading">No hay juegos con carátula en tu archivo todavía.</div>'; return; }
        anchor = null; paint(); focusMain();
      });
    },
    onShow: () => { if (root && G && B.screen === 'quiz') { paint(); focusMain(); } },
    onResize: () => { if (root && G) paint(); },
    get crumb() { return ['Explorar', 'Adivina la carátula']; },
    hints: () => {
      const f = B.focused;
      if (!G) return [['B', 'Volver']];
      if (G.done) return [['A', 'Elegir'], ['LB RB', 'Ver intentos'], ['B', 'Volver']];
      if (kbOpen) return f && f.dataset.sug != null ? [['A', 'Responder'], ['B', 'Cerrar teclado']] : [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['B', 'Cerrar teclado']];
      if (f && f.dataset.sug != null) return [['A', 'Responder'], ['X', 'Pasar intento'], ['B', 'Volver']];
      return [['A', f && f.dataset.step != null ? 'Ver' : 'Escribir'], ['X', 'Pasar intento'], ['LB RB', 'Ver intentos'], ['B', 'Volver']];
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
      if (a === 'mark' && !G.done) { answer(null); B.toast('Intento pasado: la carátula se ve un poco más'); focusMain(); return true; }
      if (a === 'prev' || a === 'next') {
        // Se pasa por los intentos ya jugados y se vuelve a «ahora» (o a la carátula entera al terminar).
        const n = G.guesses.length; if (!n) return true;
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
  window.addEventListener('resize', () => { if (root && G && B.screen === 'quiz') { const a = root.querySelector('.qz-art'); if (a && a.style.getPropertyValue('--ar')) fitArt(a, +a.style.getPropertyValue('--ar')); } });

  B.registerSetting({
    label: 'Adivina la carátula', section: 'pantalla',
    value: () => ({ mix: 'Mezcla de las tres', blur: 'Siempre borrosa', pix: 'Siempre pixelada', zoom: 'Siempre aumentada' }[modePref()] || 'Mezcla de las tres'),
    change: (d) => {
      const c = B.config; c.ui = c.ui || {};
      const all = ['mix', ...MODE_IDS], i = all.indexOf(modePref());
      c.ui.quizMode = all[(i + d + all.length) % all.length];
    },
  });

  B.registerExplore({ id: 'quiz', icon: '?', name: 'Adivina la carátula', color: '#5a3d1e', open: () => B.openScreen('quiz'),
    meta: () => {
      const d = Q.daily && Q.daily.date === iso() ? Q.daily : null;
      const s = streakNow();
      return d && d.done ? (d.won ? `Reto de hoy acertado${s > 1 ? ` · racha de ${s} días` : ''}` : 'Reto de hoy fallado · mañana, otro') : `Reto nº ${dayNum()} sin jugar${s ? ` · racha de ${s} ${s === 1 ? 'día' : 'días'}` : ''}`;
    },
    text: () => 'Una carátula borrosa, pixelada o aumentada que se ve mejor en cada fallo. Seis intentos, un reto al día y un sobre si lo aciertas.' });
})();
