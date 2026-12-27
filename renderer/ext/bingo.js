// 2.18.0: «Bingo» (Explorar → Descubrir). Idea de Juanjo: una cuadrícula 3 × 3 en la que cada casilla pide un juego
// que cumpla dos cosas a la vez, la consola de su fila y lo de su columna (tipo «grid» de juegos, con nombre propio).
//   · Filas: tres consolas de tu archivo. Columnas: las categorías que eligió Juanjo, mezcladas en cada cartón:
//     género, saga, estudio (desarrolla o distribuye), década y «empieza por» una letra.
//   · Solo salen casillas con juegos de sobra para acertar (se miran en tu archivo al hacer el cartón).
//   · Cada juego vale para una sola casilla. Tres fallos y se acaba el cartón (o te rindes con X dos veces).
//   · Puntos: cuanto menos conocido es el juego que pones entre los que valían, más puntos (de +10 a +30).
//   · Cartón diario: el mismo todo el día, racha de días seguidos y un sobre de regalo si lo completas (¡Bingo!).
//     Después, cartones libres sin premio.
// Diseño A de las maquetas (capturas/bingo/A-cuadricula.jpg). Reutiliza los estilos del campo, las sugerencias y el
// teclado en pantalla de «Adivina la carátula» (quiz.css). Datos en Relicario-datos/usuario/bingo.json.
(function () {
  const B = window.Boxshelf; if (!B) return;
  const esc = (s) => B.esc(s);
  // Fallos: 3 en el cartón de 3 × 3 y 4 en el de 4 × 4.
  const NN = () => (G && G.s && G.s.n) || 3;
  const maxFails = () => (NN() === 4 ? 4 : 3);
  const cellsN = () => NN() * NN();

  // ---------- Datos guardados ----------
  // daily: el cartón de hoy { date, rows, cols, cells: [k|null ×9], gid: [id ×9], pts: [n ×9], fails, done, won, reward }
  let Q = { daily: null, streak: 0, best: 0, last: '', played: 0, wins: 0, free: { played: 0, wins: 0 } };
  let readOk = false;
  const ready = Promise.resolve(B.store.get('bingo')).then((d) => { if (d && typeof d === 'object') Q = { ...Q, ...d, free: { ...Q.free, ...(d.free || {}) } }; readOk = true; repasa(); })
    .catch((e) => { console.warn('bingo: no se pudo leer usuario/bingo.json', e); readOk = true; });
  const save = () => { if (!readOk) return; try { Promise.resolve(B.store.set('bingo', Q)).catch(() => {}); } catch (e) { /* sin disco */ } };

  // ---------- Fechas ----------
  const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const yesterday = () => { const y = new Date(); y.setDate(y.getDate() - 1); return iso(y); };
  const DAY0 = new Date(2026, 11, 19, 12).getTime(); // cartón nº 1: el día que se pidió
  const dayNum = (s = iso()) => Math.max(1, Math.round((new Date(s + 'T12:00:00').getTime() - DAY0) / 864e5) + 1);
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const longDate = (d = new Date()) => `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  // 3.4.0: cómo fue cada día { fecha: 1|0 }. Los de aquí y los del móvil llegan en cualquier orden: la racha sale de ahí.
  const mas = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  function repasa() {
    if (!Q.dias) { Q.dias = {}; for (let i = 0; Q.last && i < Math.min(400, Q.streak || 0); i++) Q.dias[mas(Q.last, -i)] = 1; if (Q.daily && Q.daily.done) Q.dias[Q.daily.date] = Q.daily.won ? 1 : 0; }
    const ds = Object.keys(Q.dias).sort(), fin = ds[ds.length - 1]; if (!fin) return;
    let n = 0; for (let d = fin; Q.dias[d]; d = mas(d, -1)) n++;
    for (let i = ds.length - 1; i >= 0; i--) if (Q.dias[ds[i]]) { if (ds[i] > (Q.last || '')) Q.last = ds[i]; break; }
    if (n || fin >= (Q.last || '')) Q.streak = n;
    Q.best = Math.max(Q.best || 0, Q.streak || 0);
  }
  const apunta = (dia, won) => { Q.dias = Q.dias || {}; Q.dias[dia] = won ? 1 : 0; for (const d of Object.keys(Q.dias).sort().slice(0, -400)) delete Q.dias[d]; repasa(); };
  function rng(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Juegos ----------
  const plat = (id) => (B.library.platforms || []).find((x) => x.id === id) || null;
  const platName = (id) => { const p = plat(id); return (p && p.name) || id || ''; };
  const platShort = (id) => { const p = plat(id); return (p && (p.short || p.name)) || id || ''; };
  const cleanTitle = (t) => String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim();
  // 4.10.2: hacer un cartón pregunta miles de veces lo mismo de cada juego (su nombre limpio, su saga, su letra…): se guarda.
  const guarda = (fn) => { const m = new Map(); return (x) => { let v = m.get(x); if (v === undefined) m.set(x, (v = fn(x))); return v; }; };
  const key = guarda((t) => B.norm(cleanTitle(t)).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a) /, '').replace(/ the$/, '').trim());
  const JUNK = /\b(demo|beta|proto(type)?|sample|kiosk|test ?cart|competition|powerfest|menu program|bios|unl|pirate|hack|homebrew|aftermarket|collection|compilation|anthology|\d+\s*-?in\s*-?\d+|vol(ume)?\.?\s*\d)\b/i;
  // Lo famoso (como en el quiz): para dar más puntos a lo poco conocido y elegir las consolas y sagas del cartón.
  const FAMOUS = /\b(zelda|mario|luigi|yoshi|wario|donkey kong|kirby|metroid|pok[eé]mon|star ?fox|starwing|f-zero|smash bros|pikmin|animal crossing|fire emblem|earthbound|mother|golden ?eye|perfect dark|banjo|conker|sonic|final fantasy|dragon quest|kingdom hearts|chrono|secret of mana|seiken|castlevania|mega ?man|rockman|street fighter|tekken|mortal kombat|resident evil|biohazard|silent hill|metal gear|crash bandicoot|spyro|gran turismo|tomb raider|tony hawk|ratchet|jak|sly cooper|god of war|okami|devil may cry|halo|souls|ace attorney|phoenix wright|layton|tetris|pac-man|bomberman|contra|ninja gaiden|double dragon|prince of persia|rayman|spider-man|grand theft auto|need for speed|fifa|pro evolution|winning eleven|persona|xenoblade|splatoon|wave race|pilotwings|crazy taxi|shenmue|soul ?calibur|virtua|ridge racer|wipeout|parappa|klonoa|monster hunter|doom|quake|tales of|suikoden|wild arms|breath of fire|star ocean|valkyrie profile|vagrant story|xenogears|parasite eve|dino crisis|onimusha|kid icarus|punch-out|excitebike|dr\. mario)\b/i;
  const fame = guarda((g) => {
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
  });

  // ---------- Color de la portada (2.27.0) ----------
  // Cuenta la portada que enseña la app para ese juego (la de su ficha; si cambias la carátula, se vuelve a mirar).
  // Se reduce a 40 × 56, se quitan los bordes y la franja de la consola (la negra de PS2, la blanca de DS, la tira de
  // GBA…) y cada píxel se cuenta como uno de 8 colores, o gris si no tiene color claro. Solo vale si un color ocupa al
  // menos la mitad de lo que queda y el segundo no pasa de una quinta parte. Si no, es dudosa: no cuenta para ninguno.
  // En el cartón solo salen los 6 colores que cualquiera nombra igual (naranja y morado cuentan, pero no salen).
  const COLORS = [
    ['roja', 'Roja', 'roja'], ['azul', 'Azul', 'azul'], ['verde', 'Verde', 'verde'],
    ['amarilla', 'Amarilla', 'amarilla'], ['negra', 'Negra', 'negra'], ['blanca', 'Blanca', 'blanca'],
  ];
  const CLEAR = 0.5, SECOND = 0.2;
  // Zona que se mira de cada portada [x0, x1, y0, y1] (sin la franja de la consola).
  const CROP = { def: [0.12, 0.9, 0.15, 0.92], nds: [0.1, 0.84, 0.22, 0.92], '3ds': [0.1, 0.84, 0.22, 0.92], gba: [0.17, 0.92, 0.12, 0.92],
    gb: [0.17, 0.92, 0.12, 0.92], gbc: [0.17, 0.92, 0.12, 0.92], ps2: [0.1, 0.92, 0.16, 0.94], gc: [0.1, 0.92, 0.16, 0.94],
    wii: [0.1, 0.92, 0.17, 0.94], x360: [0.1, 0.92, 0.17, 0.94], ps3: [0.1, 0.92, 0.17, 0.94], ps1: [0.14, 0.92, 0.12, 0.92] };
  function pixelColor(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), v = max / 255, s = max ? (max - min) / max : 0;
    if (v < 0.22 || (v < 0.32 && s < 0.5)) return 'negra';
    if (s < 0.16 && v > 0.8) return 'blanca';
    if (s < 0.28) return 'gris';
    const d = max - min;
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    if (h < 18 || h >= 340) return 'roja';
    if (h < 42) return v < 0.6 ? 'gris' : 'naranja'; // marrón: sin color claro
    if (h < 68) return 'amarilla';
    if (h < 165) return 'verde';
    if (h < 255) return 'azul';
    return 'morada';
  }
  function coverShares(img, pid) {
    const W = 40, H = 56, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, n = {}, [x0, x1, y0, y1] = CROP[pid] || CROP.def; let tot = 0;
    for (let y = Math.round(H * y0); y < Math.round(H * y1); y++) for (let i = Math.round(W * x0); i < Math.round(W * x1); i++) {
      const o = (y * W + i) * 4; if (d[o + 3] < 128) continue;
      const k = pixelColor(d[o], d[o + 1], d[o + 2]); n[k] = (n[k] || 0) + 1; tot++;
    }
    const list = Object.entries(n).map(([k, m]) => [k, Math.round((m / (tot || 1)) * 100) / 100]).sort((a, b) => b[1] - a[1]);
    const [a, b] = list;
    return { color: a && a[0] !== 'gris' && a[1] >= CLEAR && (!b || b[1] <= SECOND) ? a[0] : '', list };
  }
  const loadImg = (src) => new Promise((ok) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  // Las portadas de los catálogos de GitHub ya vienen miradas (bingo-colores-datos.js). Las demás que estén en tu disco
  // (las de Skraper, por ejemplo) se van mirando en segundo plano y se guardan en usuario/bingo-colores.json; nada se
  // descarga para esto. Si respondes con un juego cuya portada no se ha mirado, se mira en ese momento.
  const COVERS = (() => {
    let data = {}, loaded = false, dirty = 0, running = false, counts = null;
    const st = { ver: 0 };
    const sig = (src) => String(src || '').length + ':' + String(src || '').slice(-32);
    Promise.resolve(B.store.get('bingo-colores')).then((d) => { if (d && d.c) data = d.c; }).catch(() => {}).then(() => { loaded = true; st.ver++; });
    const persist = () => { try { Promise.resolve(B.store.set('bingo-colores', { v: 1, c: data })).catch(() => {}); } catch (e) { /* sin disco */ } };
    const SHIP = window.RelicarioBingoColores || {}, LETTER = { r: 'roja', a: 'azul', v: 'verde', y: 'amarilla', n: 'negra', b: 'blanca' };
    // ¿Es la portada del catálogo de GitHub? (…/catalogos/Archivo-biblioteca-x/media/x/box_front/<archivo>)
    const catFile = guarda((src) => { let p = ''; try { p = decodeURIComponent(String(src || '')); } catch (e) { p = String(src || ''); } const m = p.match(/[\\/]catalogos[\\/]Archivo-biblioteca-[^\\/]+[\\/]media[\\/][^\\/]+[\\/]box_front[\\/]([^\\/]+)\.\w+$/); return m ? m[1] : null; });
    const entry = (g) => {
      const e = data[g.id]; if (e && e[1] === sig(g.cover)) return e;
      const f = catFile(g.cover); if (f == null) return null;
      const x = SHIP[g.id]; return [x && x.slice(1) === f ? LETTER[x[0]] : '', sig(g.cover)];
    };
    const local = (src) => /^boxshelf:\/\/local\//.test(String(src || '')) && catFile(src) == null;
    const changed = () => { st.ver++; counts = null; };
    async function analyze(g) {
      if (!g.cover) return '';
      const e = entry(g); if (e) return e[0];
      const im = await loadImg(g.cover);
      let c = '';
      try { if (im) c = coverShares(im, g.platform).color; } catch (err) { /* portada que no se deja leer */ }
      data[g.id] = [c, sig(g.cover)];
      if (++dirty % 40 === 0) { changed(); persist(); }
      return c;
    }
    async function run() {
      if (running || !loaded || !B.library.games.length) return;
      running = true;
      try {
        await lista.pronto();
        const by = new Map(); let n = 0;
        for (const t of titles) { if (++n % 100 === 0) await new Promise((ok) => setTimeout(ok)); for (const g of t.games) if (g.cover && local(g.cover) && !entry(g)) { if (!by.has(g.platform)) by.set(g.platform, []); by.get(g.platform).push([t.fame, g]); } }
        const lanes = [...by.values()].map((l) => l.sort((a, b) => b[0] - a[0]).map((x) => x[1]));
        const queue = [];
        for (let i = 0; lanes.some((l) => i < l.length); i++) for (const l of lanes) if (l[i]) queue.push(l[i]);
        for (const g of queue) {
          await analyze(g);
          await new Promise((ok) => setTimeout(ok, document.hidden ? 400 : 150));
        }
      } finally { running = false; changed(); persist(); }
    }
    return {
      st, run, analyze,
      color: (g) => { const e = g.cover && entry(g); return e ? e[0] : ''; },
      pending: (gs) => gs.some((g) => g.cover && !entry(g)),
      // Antes de dar por mala una respuesta en una casilla de color, se miran las portadas que falten.
      ensure: async (gs) => { const todo = gs.filter((g) => g.cover && !entry(g)).slice(0, 8); if (!todo.length) return; await Promise.all(todo.map(analyze)); changed(); },
      count: (c) => { if (!counts) { counts = {}; for (const g of B.library.games) { const e = g.cover && entry(g); if (e && e[0]) counts[e[0]] = (counts[e[0]] || 0) + 1; } } return counts[c] || 0; },
    };
  })();

  // ---------- Nota de 90 o más (2.27.0) ----------
  // Lista de IGDB con sus claves (igdb-top90.json, 30 días). Se empareja por consola y nombre (o nombres alternativos);
  // sin claves no hay lista y la categoría no sale.
  const IGDB_PLAT = { 18: 'nes', 19: 'snes', 4: 'n64', 33: 'gb', 22: 'gbc', 24: 'gba', 7: 'ps1', 8: 'ps2', 9: 'ps3', 48: 'ps4', 23: 'dc', 21: 'gc', 5: 'wii', 20: 'nds', 37: '3ds', 12: 'x360', 130: 'switch' };
  const SCORES = (() => {
    const ids = new Set(), st = { ver: 0 };
    let list = null, size = -1;
    const mkey = (t) => key(t).replace(/\b(the|a|an)\b/g, ' ').replace(/ +/g, ' ').trim(); // «Legend of Zelda, The - Ocarina» = «The Legend of Zelda: Ocarina»
    function match() {
      size = B.library.games.length; ids.clear();
      if (!list) return;
      const idx = new Map();
      const add = (k, g) => { if (!k) return; const a = idx.get(k); if (a) a.push(g); else idx.set(k, [g]); };
      for (const g of B.library.games) { add(g.platform + '|' + mkey(g.title), g); if (g.igdb && g.igdb.id) add('id|' + g.igdb.id, g); }
      for (const x of list) {
        for (const g of idx.get('id|' + x.id) || []) ids.add(g.id);
        const names = [x.n, ...(x.a || [])];
        for (const p of x.p || []) {
          const pid = IGDB_PLAT[p]; if (!pid) continue;
          for (const n of names) for (const g of idx.get(pid + '|' + mkey(n)) || []) ids.add(g.id);
        }
      }
      st.ver++;
    }
    async function load() {
      const api = window.boxshelf || {};
      if (!api.igdbTop90) return;
      const r = await api.igdbTop90().catch(() => null);
      if (r && r.ok && Array.isArray(r.list)) { list = r.list; match(); }
    }
    let loading = null;
    // El cartón espera a la lista como mucho 5 s (la primera vez se pide a IGDB; luego sale del archivo al momento).
    const ready = () => (loading = loading || Promise.race([load().catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]));
    return { st, load, ready, has: (id) => { if (size !== B.library.games.length) match(); return ids.has(id); }, get size() { if (size !== B.library.games.length) match(); return ids.size; } };
  })();

  // ---------- Categorías ----------
  // Géneros: lo que venga de la biblioteca (inglés) o de Skraper (español), agrupado.
  const GENRES = [
    ['plataformas', 'Plataformas', 'de plataformas', /platform|plataforma/i],
    ['rol', 'Rol', 'de rol', /\brpg\b|role.?playing|\brol\b/i],
    ['lucha', 'Lucha', 'de lucha', /fight|lucha/i],
    ['carreras', 'Carreras', 'de carreras', /racing|driving|carrera|conducci/i],
    ['deportes', 'Deportes', 'de deportes', /sport|deporte|soccer|f[uú]tbol|basket|tennis|tenis|golf|baseball|b[eé]isbol|hockey/i],
    ['puzle', 'Puzle', 'de puzle', /puzzle|puzle|rompecabezas/i],
    ['disparos', 'Disparos', 'de disparos', /shoot|shooter|disparo|\btiro\b/i],
    ['beat', "Beat 'em up", "beat 'em up", /beat.?.?em|yo contra el barrio/i],
    ['aventura', 'Aventura', 'de aventura', /adventure|aventura/i],
    ['estrategia', 'Estrategia', 'de estrategia', /strateg|estrategia|tactic|t[aá]ctic/i],
    ['accion', 'Acción', 'de acción', /^\s*action|acci[oó]n/i],
    ['simulacion', 'Simulación', 'de simulación', /simulat|simulaci/i],
  ];
  // Estudios conocidos (desarrolla o distribuye). [id, nombre, cómo aparece en los datos]
  const STUDIOS = [
    ['nintendo', 'Nintendo', /nintendo/i], ['capcom', 'Capcom', /capcom/i], ['konami', 'Konami', /konami/i],
    ['square', 'Square', /square/i], ['enix', 'Enix', /enix/i], ['sega', 'Sega', /\bsega\b/i], ['namco', 'Namco', /namco/i],
    ['hudson', 'Hudson Soft', /hudson/i], ['rare', 'Rare', /\brare\b/i], ['ubisoft', 'Ubisoft', /ubi ?soft/i],
    ['ea', 'Electronic Arts', /electronic arts|\bea (sports|canada|games)\b|^ea$/i], ['acclaim', 'Acclaim', /acclaim/i],
    ['taito', 'Taito', /taito/i], ['sony', 'Sony', /\bsony\b|\bscea?\b|\bscee\b/i], ['activision', 'Activision', /activision/i],
    ['thq', 'THQ', /\bthq\b/i], ['koei', 'Koei', /koei/i], ['atlus', 'Atlus', /atlus/i], ['midway', 'Midway', /midway/i],
    ['tecmo', 'Tecmo', /tecmo/i], ['snk', 'SNK', /\bsnk\b/i], ['bandai', 'Bandai', /bandai/i], ['irem', 'Irem', /\birem\b/i],
    ['dataeast', 'Data East', /data ?east/i], ['jaleco', 'Jaleco', /jaleco/i], ['hal', 'HAL Laboratory', /\bhal\b/i],
    ['intsys', 'Intelligent Systems', /intelligent systems/i], ['gamefreak', 'Game Freak', /game ?freak/i],
    ['eidos', 'Eidos', /eidos/i], ['psygnosis', 'Psygnosis', /psygnosis/i], ['codemasters', 'Codemasters', /codemasters/i],
    ['infogrames', 'Infogrames', /infogrames/i], ['natsume', 'Natsume', /natsume/i], ['takara', 'Takara', /takara/i],
    ['banpresto', 'Banpresto', /banpresto/i], ['ocean', 'Ocean', /\bocean\b/i], ['virgin', 'Virgin', /virgin/i],
  ];
  const LETTERS = 'ABCDEFGHIJKLMNOPRSTUVW'.split('');
  const firstLetter = guarda((t) => (cleanTitle(t).match(/[\p{L}\p{N}]/u) || [''])[0].toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const sagaKey = (g) => { const s = B.sagaOf ? B.sagaOf(g) : null; return s ? s.key : ''; };
  const sagaByKey = (k) => { try { return B.sagas().byKey.get(k) || null; } catch (e) { return null; } };
  // 2.27.0 (Juanjo: «más variedad» y «más grande»). Categorías nuevas que se pueden comprobar en TODAS las consolas,
  // también en las que el catálogo trae sin año ni género (PS1, PS2, Wii, DS, Xbox 360…):
  //   · group: grupos de consolas («Una portátil», «De Sony», «Nintendo de sobremesa», «En cartucho», «En disco»).
  //   · multi: salió en 3 o más consolas de tu archivo.
  //   · word: una palabra en el título («Super», «Dragon», «Star»…).
  //   · score: nota de la crítica de 90 o más (IGDB, con sus claves).
  //   · color: portada en la que manda claramente un color (las dudosas no cuentan).
  // Y los ejes van cambiando: consolas a la izquierda, consolas arriba, grupos de consolas, o cartones sin consolas.
  const GROUPS = [
    ['port', 'Una portátil', 'de una portátil', ['gb', 'gbc', 'gba', 'nds', '3ds', 'psp', 'vita', 'gg', 'switch']],
    ['sony', 'De Sony', 'de una consola de Sony', ['ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'psp', 'vita']],
    ['ninhome', 'Nintendo de sobremesa', 'de una Nintendo de sobremesa', ['nes', 'snes', 'n64', 'gc', 'wii', 'wiiu']],
    ['cart', 'En cartucho', 'que saliera en cartucho', null],
    ['disc', 'En disco', 'que saliera en disco', null],
  ];
  const inGroup = (G, pid) => { const p = plat(pid); return G[3] ? G[3].includes(pid) : !!p && p.media === G[0]; };
  const WORDS = ['super', 'dragon', 'star', 'world', 'legend', 'adventure', 'battle', 'dark', 'monster', 'king', 'island', 'ninja', 'quest', 'wars', 'party', 'street', 'space', 'magic', 'tales'];
  const wordRe = (w) => new RegExp(`(^| )${w}s?( |$)`);
  // Una categoría guardada es { k, v }: plat, genre, studio, saga, decade, letter, group, multi, word, score, color.
  // 4.10.2: de cada categoría se saca una vez cómo se comprueba, y ya no se vuelve a buscar con cada juego.
  const pruebas = new Map();
  function test(c, g) {
    const id = c.k + ':' + c.v; let p = pruebas.get(id);
    if (!p) pruebas.set(id, (p = prueba(c)));
    return p(g);
  }
  function prueba(c) {
    const v = c.v;
    switch (c.k) {
      case 'plat': return (g) => g.platform === v;
      case 'genre': { const G = GENRES.find((x) => x[0] === v); if (!G) return () => false; const es = guarda((t) => G[3].test(t)); return (g) => !!g.genre && es(g.genre); }
      case 'studio': { const S = STUDIOS.find((x) => x[0] === v); if (!S) return () => false; const es = guarda((t) => S[2].test(t)); return (g) => es(g.developer || '') || es(g.publisher || ''); }
      case 'saga': return (g) => sagaKey(g) === v;
      case 'decade': return (g) => !!g.year && Math.floor(g.year / 10) * 10 === v;
      case 'letter': return (g) => firstLetter(g.title) === v;
      case 'group': { const G = GROUPS.find((x) => x[0] === v); return (g) => !!G && inGroup(G, g.platform); }
      case 'multi': return (g) => { const t = tByKey && tByKey.get(key(g.title)); return !!t && t.pids.size >= 3; };
      case 'word': { const re = wordRe(v); return (g) => re.test(key(g.title)); }
      case 'score': return (g) => SCORES.has(g.id);
      case 'color': return (g) => COVERS.color(g) === v;
      default: return () => false;
    }
  }
  function label(c) {
    switch (c.k) {
      case 'plat': return { kick: 'Consola', v: platName(c.v), q: `de ${platName(c.v)}` };
      case 'genre': { const G = GENRES.find((x) => x[0] === c.v) || []; return { kick: 'Género', v: G[1] || c.v, q: G[2] || '' }; }
      case 'studio': { const S = STUDIOS.find((x) => x[0] === c.v) || []; return { kick: 'Estudio', v: S[1] || c.v, q: `de ${S[1] || c.v}` }; }
      case 'saga': { const s = sagaByKey(c.v); const n = (s && s.name) || 'esta saga'; return { kick: 'Saga', v: n, q: `de la saga ${n}` }; }
      case 'decade': return { kick: 'Década', v: `Años ${String(c.v).slice(2)}`, q: `de los ${String(c.v).slice(2)}` };
      case 'letter': return { kick: 'Empieza por', v: c.v, q: `que empiece por ${c.v}` };
      case 'group': { const G = GROUPS.find((x) => x[0] === c.v) || []; return { kick: 'Consolas', v: G[1] || c.v, q: G[2] || '' }; }
      case 'multi': return { kick: 'Multiconsola', v: 'En 3 o más consolas', q: 'que saliera en 3 o más consolas' };
      case 'word': { const w = c.v[0].toUpperCase() + c.v.slice(1); return { kick: 'En el título', v: `«${w}»`, q: `con «${w}» en el título` }; }
      case 'score': return { kick: 'Crítica', v: 'Nota de 90 o más', q: 'con nota de 90 o más' };
      case 'color': { const C = COLORS.find((x) => x[0] === c.v) || []; return { kick: 'Portada', v: C[1] || c.v, q: `con la portada ${C[2] || c.v}` }; }
      default: return { kick: '', v: '', q: '' };
    }
  }
  // «Un juego de rol de Super Nintendo», «Un juego de Game Boy que solo saliera en Japón»: lo que empieza por «que» o
  // «con» va detrás; lo de consola, después de lo demás.
  const isCons = (c) => c.k === 'plat' || c.k === 'group';
  const tail = (q) => /^(que|con) /.test(q);
  function question(r, c) {
    let a = label(c).q, b = label(r).q;
    if (isCons(c) && !isCons(r)) [a, b] = [b, a];
    if (tail(a) && !tail(b)) [a, b] = [b, a];
    return `Un juego ${a}<br>${tail(a) && tail(b) ? 'y ' : ''}${b}`;
  }

  // ---------- El archivo, por títulos ----------
  // Un título junta el mismo juego en todas sus consolas: al responder se elige el título y vale si alguna de sus
  // versiones encaja en la casilla.
  // 4.10.2: se prepara a ratos (B.preparado, app.js); build() lo deja hecho ya si aún no lo está.
  let titles = null, tByKey = null, limpios = null; // limpios: todos menos demos, prototipos, recopilatorios…
  const lista = B.preparado(() => B.library.games.length, hazLista);
  const build = () => { lista.ya(); };
  function* hazLista() {
    const lib = B.library, porClave = new Map(), buenos = [];
    let n = 0;
    for (const g of lib.games) {
      if (++n % 100 === 0) yield;
      if (JUNK.test(g.title || '')) continue;
      buenos.push(g); firstLetter(g.title); sagaKey(g);
      const k = key(g.title); if (!k) continue;
      let t = porClave.get(k);
      if (!t) porClave.set(k, (t = { k, title: cleanTitle(g.title), games: [], plats: new Set(), pids: new Set(), fame: 0 }));
      t.games.push(g); t.plats.add(platShort(g.platform)); t.pids.add(g.platform); t.fame = Math.max(t.fame, fame(g));
    }
    const todos = [...porClave.values()];
    for (const t of todos) { if (++n % 500 === 0) yield; t.n = B.norm(t.title); }
    titles = todos; tByKey = porClave; limpios = buenos; answersDe.clear();
  }
  const fits = (t, r, c) => t.games.some((g) => test(r, g) && test(c, g));
  // Los juegos de cada categoría se miran una vez y se guardan (para que hacer un cartón sea rápido con 40.000 juegos).
  let catCache = new Map(), catSize = -1;
  const answersDe = new Map(); // «fila × columna» → sus respuestas
  const catId = (c) => c.k + ':' + c.v + (c.k === 'color' ? ':' + COVERS.st.ver : c.k === 'score' ? ':' + SCORES.st.ver : '');
  function catGames(c) {
    build();
    if (catSize !== B.library.games.length) { catCache = new Map(); catSize = B.library.games.length; }
    // Lo de color y nota cambia mientras se van mirando portadas o llega la lista de IGDB: va con su número de versión.
    const k = catId(c);
    let set = catCache.get(k);
    if (!set) { set = new Set(limpios.filter(prueba(c))); catCache.set(k, set); }
    return set;
  }
  function answers(r, c) {
    const id = catId(r) + '×' + catId(c), ya = answersDe.get(id);
    if (ya) return ya;
    const A = catGames(r), C = catGames(c), [sm, bg] = A.size <= C.size ? [A, C] : [C, A];
    const out = new Map();
    for (const g of sm) if (bg.has(g)) { const t = tByKey.get(key(g.title)); if (t) out.set(t.k, t); }
    const l = [...out.values()].sort((a, b) => b.fame - a.fame);
    if (answersDe.size > 300) answersDe.clear();
    answersDe.set(id, l);
    return l;
  }
  // La versión que se enseña en la casilla: la que encaja y tiene carátula.
  const gameFor = (t, r, c) => { const gs = t.games.filter((g) => test(r, g) && test(c, g)); return gs.find((g) => g.cover) || gs[0] || t.games[0]; };

  // ---------- Hacer un cartón ----------
  function wpick(r, list, w) { let tot = 0; for (const x of list) tot += w(x); let v = r() * tot; for (const x of list) { v -= w(x); if (v <= 0) return x; } return list[list.length - 1]; }
  // Siempre 4 × 4 (Juanjo, 22-dic).
  const sizePref = () => 4;
  const NONCONS = ['genre', 'studio', 'saga', 'decade', 'letter', 'multi', 'word', 'score', 'color'];
  // Más género, estudio y saga; lo demás, de vez en cuando para que cada cartón sea distinto.
  const KW = { genre: 3, studio: 3, saga: 2.5, decade: 1, letter: 0.8, multi: 0.25, word: 1.2, score: 0.6, color: 1.5 };
  const LIM = { genre: 2, studio: 2 };
  const MIN = { saga: 2 };
  // Lo que puede ir en un eje en los cartones sin consolas (categorías anchas, sin sagas).
  const BASEK = { color: 3, genre: 2, letter: 1.5, decade: 1.5, score: 0.8, word: 1, multi: 0.4 };
  const BASELIM = { color: 2 };
  const minFor = (a, b) => Math.min(MIN[a.k] || 4, MIN[b.k] || 4);
  // A trozos (los yield), para que la pantalla no se quede parada mientras sale. El tiempo que se le da cuenta solo lo
  // que está trabajando, no los descansos.
  function* hazCarton(seed, N = sizePref()) {
    while (!lista.paso()) yield;
    const r = rng(seed);
    const games = B.library.games;
    const count = new Map();
    for (const g of limpios) count.set(g.platform, (count.get(g.platform) || 0) + 1);
    const plats = [...count.entries()].filter(([id, n]) => n >= 60 && plat(id) && !/steam|pc/i.test(id)).map(([id, n]) => ({ id, n }));
    if (plats.length < N) return null;
    const groups = GROUPS.filter((G) => plats.filter((p) => inGroup(G, p.id)).length >= (G[3] ? 2 : 3));
    for (let tries = 0; tries < 700; tries++) {
      yield;
      // Qué va en cada lado: consolas a la izquierda, consolas arriba, grupos de consolas, o ninguna consola.
      const type = wpick(r, ['cons', 'cross', 'group', 'free'], (x) => ({ cons: 4, cross: 3, group: groups.length >= N ? 2 : 0, free: 7 }[x]));
      const pickCat = (k, list) => {
        if (k === 'genre') return { k, v: list.genre[Math.floor(r() * list.genre.length)].v };
        const c = wpick(r, list[k], (x) => x.w); return { k, v: c.v };
      };
      let cons = [];
      const base = function* (consGames) {
        const sagas = new Map(), tocan = cons.map(prueba); let n = 0;
        if (cons.length) for (const g of consGames) { if (++n % 200 === 0) yield; const k = sagaKey(g); if (k) { const x = sagas.get(k) || sagas.set(k, { c: new Set(), f: 0 }).get(k); tocan.forEach((es, i) => { if (es(g)) x.c.add(i); }); x.f = Math.max(x.f, fame(g)); } }
        const decs = new Map(); for (const g of consGames) if (g.year) { const d = Math.floor(g.year / 10) * 10; decs.set(d, (decs.get(d) || 0) + 1); }
        return {
          genre: GENRES.map((x) => ({ v: x[0], w: 1 })),
          studio: STUDIOS.map((x, i) => ({ v: x[0], w: i < 12 ? 3 : 1 })),
          saga: [...sagas.entries()].filter(([, x]) => x.c.size === N).map(([v, x]) => ({ v, w: x.f * x.f })),
          decade: [...decs.entries()].filter(([, n]) => n >= 20).map(([v]) => ({ v, w: 1 })),
          letter: LETTERS.map((v) => ({ v, w: 'AEIOUQ'.includes(v) ? 0.6 : 1 })),
          multi: [{ v: 3, w: 1 }],
          word: WORDS.map((v) => ({ v, w: 1 })),
          score: SCORES.size >= 100 ? [{ v: 90, w: 1 }] : [],
          color: COLORS.filter((x) => COVERS.count(x[0]) >= 60).map((x) => ({ v: x[0], w: 1 })),
        };
      };
      // Las respuestas de una casilla, con un respiro si hay que buscarlas.
      const cruza = function* (a, b) { if (!answersDe.has(catId(a) + '×' + catId(b))) { yield; catGames(a); yield; catGames(b); yield; } return answers(a, b); };
      if (type === 'group') {
        const left = [...groups];
        while (cons.length < N && left.length) { const G = left[Math.floor(r() * left.length)]; cons.push({ k: 'group', v: G[0] }); left.splice(left.indexOf(G), 1); }
      } else if (type === 'free') {
        // Un eje de categorías anchas, de tipos distintos, cada una con juegos de sobra.
        const all = yield* base(games);
        const n = {};
        for (let i = 0; i < 30 && cons.length < N; i++) {
          yield;
          const k = wpick(r, Object.keys(BASEK), (x) => (all[x].length && (n[x] || 0) < (BASELIM[x] || 1) ? BASEK[x] : 0));
          if (!all[k].length || (n[k] || 0) >= (BASELIM[k] || 1)) continue;
          const c = pickCat(k, all);
          if (cons.some((x) => x.k === c.k && x.v === c.v) || catGames(c).size < 40) continue;
          cons.push(c); n[k] = (n[k] || 0) + 1;
        }
      } else {
        const left = [...plats];
        while (cons.length < N && left.length) { const p = wpick(r, left, (x) => Math.sqrt(x.n)); cons.push({ k: 'plat', v: p.id }); left.splice(left.indexOf(p), 1); }
      }
      if (cons.length < N) continue;
      // Candidatas para el otro lado.
      const delEje = [], vale1 = cons.map(prueba); let vistos = 0;
      for (const g of games) { if (++vistos % 200 === 0) yield; if (vale1.some((es) => es(g))) delEje.push(g); }
      const cand = yield* base(delEje);
      const other = [], used = new Map();
      for (const c of cons) if (!isCons(c)) used.set(c.k, 99); // en los cartones sin consolas, sin repetir tipo entre ejes
      // Se elige una a una, y solo entra si cruzada con TODO el otro eje da juegos de sobra.
      for (let i = 0; i < (type === 'free' ? 90 : 40) && other.length < N; i++) {
        const k = wpick(r, NONCONS, (x) => (cand[x].length && (used.get(x) || 0) < (LIM[x] || 1) ? KW[x] : 0));
        if ((used.get(k) || 0) >= (LIM[k] || 1) || !cand[k].length) continue;
        const o = pickCat(k, cand);
        if (other.some((x) => x.k === k && x.v === o.v)) continue;
        let vale = true;
        for (const x of cons) if ((yield* cruza(x, o)).length < minFor(x, o)) { vale = false; break; }
        if (!vale) continue;
        other.push(o); used.set(k, (used.get(k) || 0) + 1);
      }
      if (other.length < N) continue;
      const swap = type === 'cross' || (type === 'free' && r() < 0.5);
      const [rows, cols] = swap ? [other, cons] : [cons, other];
      // Cada casilla tiene que tener juegos de sobra, y el cartón tiene que poder completarse con juegos distintos.
      const lists = [];
      let ok = true;
      for (const row of rows) { for (const col of cols) { const a = yield* cruza(row, col); if (a.length < minFor(row, col)) { ok = false; break; } lists.push(a); } if (!ok) break; }
      if (!ok || !solvable(lists)) continue;
      return { n: N, rows, cols };
    }
    return null;
  }
  // Hace un cartón sin parar la pantalla: trabaja como mucho 10 ms seguidos, hasta 6 s en total.
  async function makeBoard(seed) {
    const pasos = hazCarton(seed);
    await lista.pronto();
    for (let usado = 0; usado < 6000;) {
      const t0 = performance.now(); let x;
      do { x = pasos.next(); } while (!x.done && performance.now() - t0 < 10);
      if (x.done) return x.value;
      usado += performance.now() - t0;
      await new Promise((ok) => setTimeout(ok));
    }
    return null;
  }
  // ¿Se pueden llenar todas las casillas con títulos distintos? (emparejamiento sencillo)
  function solvable(lists) {
    const owner = new Map();
    const tryCell = (i, seen) => {
      for (const t of lists[i].slice(0, 40)) {
        if (seen.has(t.k)) continue; seen.add(t.k);
        if (!owner.has(t.k) || tryCell(owner.get(t.k), seen)) { owner.set(t.k, i); return true; }
      }
      return false;
    };
    return lists.every((_, i) => tryCell(i, new Set()));
  }

  // ---------- Partida ----------
  let G = null, root = null, sel = 0, typed = '', sugs = [], kbOpen = false, giveUp = 0;
  const blank = (bd) => { const n = (bd.n || 3) * (bd.n || 3); return { n: bd.n || 3, ...bd, cells: Array(n).fill(null), gid: Array(n).fill(''), pts: Array(n).fill(0), fails: 0, done: false, won: false }; };
  // 3.4.0: cartones ya hechos, para que el PC y el móvil jueguen el mismo. Van como texto: así, al juntar dos PCs, no se mezclan.
  const deCal = (d) => { try { const [r, c] = JSON.parse((Q.cal || {})[d]), f = (l) => l.map(([k, v]) => ({ k, v })); return r.length === sizePref() ? { n: r.length, rows: f(r), cols: f(c) } : null; } catch (e) { return null; } };
  const aCal = (b) => JSON.stringify([b.rows, b.cols].map((l) => l.map((c) => [c.k, c.v])));
  async function dailyGame() {
    const today = iso();
    // Si cambias el tamaño en Ajustes antes de empezar el de hoy, el cartón de hoy se rehace con el tamaño nuevo.
    const fresh = Q.daily && Q.daily.date === today && !Q.daily.done && !(Q.daily.cells || []).some(Boolean) && (Q.daily.n || 3) !== sizePref();
    if (!Q.daily || Q.daily.date !== today || !Q.daily.rows || fresh) {
      const bd = deCal(today) || await makeBoard('relicario-bingo-' + today);
      if (!bd) return null;
      if (Q.daily && Q.daily.date === today && Q.daily.rows && !fresh) return { daily: true, num: dayNum(today), s: Q.daily }; // ha llegado mientras tanto
      Q.daily = { date: today, ...blank(bd) };
      save();
    }
    return { daily: true, num: dayNum(today), s: Q.daily };
  }
  async function freeGame() {
    const bd = await makeBoard(Date.now() + ':' + Math.random());
    return bd ? { daily: false, s: blank(bd) } : null;
  }
  const rc = (i) => [G.s.rows[Math.floor(i / NN())], G.s.cols[i % NN()]];
  const filled = () => G.s.cells.filter(Boolean).length;
  const points = () => G.s.pts.reduce((a, b) => a + b, 0);
  const firstEmpty = (from = 0) => { const n = cellsN(); for (let j = 0; j < n; j++) { const i = (from + j) % n; if (!G.s.cells[i]) return i; } return -1; };
  function answer(t) {
    if (!G || G.s.done || sel < 0 || !t) return;
    const s = G.s;
    if (s.cells.includes(t.k)) { B.toast('Ese juego ya está en otra casilla'); B.play('back'); return; }
    const [r, c] = rc(sel);
    build();
    // Casilla de color: si alguna portada de ese juego no se ha mirado aún, se mira ahora y luego se corrige.
    if ((r.k === 'color' || c.k === 'color') && COVERS.pending(t.games)) {
      const cell = sel, g0 = G;
      COVERS.ensure(t.games).then(() => { if (G === g0 && sel === cell && !G.s.done) answer(t); });
      return;
    }
    if (fits(t, r, c)) {
      const list = answers(r, c), i = Math.max(0, list.findIndex((x) => x.k === t.k)), p = list.length > 1 ? i / (list.length - 1) : 0;
      s.cells[sel] = t.k; s.gid[sel] = (gameFor(t, r, c) || {}).id || ''; s.pts[sel] = 10 + 5 * Math.round(4 * p);
      B.play('accept');
      if (filled() === cellsN()) finish(true);
      else sel = firstEmpty(sel + 1);
    } else {
      s.fails++;
      B.play('back');
      B.toast(`${t.title} no encaja en esa casilla`);
      if (s.fails >= maxFails()) finish(false);
    }
    if (G.daily) save();
    typed = ''; sugs = []; kbOpen = false; giveUp = 0;
    paint();
    focusMain();
  }
  function finish(won) {
    const s = G.s;
    s.done = true; s.won = won;
    if (!G.daily) { Q.free.played++; if (won) Q.free.wins++; save(); return; }
    if (s.date in (Q.dias || {})) { save(); return; } // ya se había terminado en el móvil
    Q.played = (Q.played || 0) + 1;
    apunta(s.date, won);
    if (won) {
      Q.wins = (Q.wins || 0) + 1;
      s.reward = !!window.RelicarioSobres;
      if (window.RelicarioSobres && RelicarioSobres.grant) RelicarioSobres.grant(1).catch(() => {});
    }
    save();
  }
  const streakNow = () => (Q.last === iso() || Q.last === yesterday() ? Q.streak || 0 : 0);

  // ---------- Pantalla ----------
  const gById = (id) => (id ? B.library.games.find((g) => g.id === id) : null);
  function cellHtml(i) {
    const s = G.s, k = s.cells[i];
    if (k) {
      const g = gById(s.gid[i]), t = tByKey.get(k), cover = g && g.cover;
      const rare = s.pts[i] >= 25;
      return `<button type="button" class="bn-cell full${sel === i && !s.done ? ' sel' : ''}" data-nav data-cell="${i}">
        ${cover ? `<div class="bn-blur" style="background-image:url('${esc(cover)}')"></div><img src="${esc(cover)}" alt="">` : `<div class="bn-noimg">${esc(t ? t.title : k)}</div>`}
        <div class="bn-name"><b>${esc(t ? t.title : k)}</b><span class="bn-pts${rare ? ' rare' : ''}">+${s.pts[i]}</span></div></button>`;
    }
    if (s.done) {
      // Al terminar, en las vacías un ejemplo de lo que valía.
      const [r, c] = rc(i), ex = answers(r, c).find((x) => !s.cells.includes(x.k));
      const g = ex && gameFor(ex, r, c);
      return `<button type="button" class="bn-cell full ex" data-nav data-cell="${i}" data-ex="${esc(ex ? ex.k : '')}">
        ${g && g.cover ? `<div class="bn-blur" style="background-image:url('${esc(g.cover)}')"></div><img src="${esc(g.cover)}" alt="">` : ''}
        <div class="bn-name"><b>${ex ? 'Valía: ' + esc(ex.title) : '—'}</b></div></button>`;
    }
    return `<button type="button" class="bn-cell empty${sel === i ? ' sel' : ''}" data-nav data-cell="${i}">${sel === i ? '<em>Eligiendo</em>' : '<i>?</i>'}</button>`;
  }
  function paint() {
    const el = root; if (!el || !G) return;
    build();
    const s = G.s, done = s.done;
    el.classList.add('bn-screen');
    // Cabeceras: la consola con su logo; lo demás, con su rótulo pequeño encima.
    const headIn = (c) => { const p = c.k === 'plat' ? plat(c.v) : null, l = label(c);
      return p && p.logo ? `<img src="${esc(p.logo)}" alt="${esc(l.v)}">` : `<span>${esc(l.kick)}</span><b>${esc(l.v)}</b>`; };
    const heads = s.cols.map((c) => `<div class="bn-ch${c.k === 'plat' ? ' logo' : ''}">${headIn(c)}</div>`).join('');
    let grid = '<div class="bn-corner"></div>' + heads;
    s.rows.forEach((r, ri) => {
      grid += `<div class="bn-rh${r.k === 'plat' ? ' logo' : ' txt'}">${headIn(r)}</div>`;
      for (let ci = 0; ci < NN(); ci++) grid += cellHtml(ri * NN() + ci);
    });
    const dots = Array.from({ length: maxFails() }, (_, i) => `<i class="${i < s.fails ? 'x' : ''}"></i>`).join('');
    const stats = `<div class="bn-stats"><div class="bn-stat"><span>Casillas</span><b>${filled()}<small> / ${cellsN()}</small></b></div>
      <div class="bn-stat"><span>Puntos</span><b>${points()}</b></div>
      <div class="bn-stat"><span>Fallos</span><b>${s.fails}<small> / ${maxFails()}</small></b><div class="bn-dots">${dots}</div></div></div>`;
    const head = `<div class="bn-top"><div class="hero-kicker">${G.daily ? `Bingo diario nº ${G.num} · ${longDate()}` : 'Cartón libre'}</div>
      <div class="qz-streak"><i></i>${streakNow() ? `Racha de ${streakNow()} ${streakNow() === 1 ? 'día' : 'días'}` : 'Sin racha todavía'}</div></div>`;
    let side;
    if (!done) {
      const [r, c] = sel >= 0 ? rc(sel) : [null, null];
      const tagOf = (x) => { const l = label(x), p = x.k === 'plat' ? plat(x.v) : null; return `${p && p.logo ? `<img src="${esc(p.logo)}" alt="">` : ''}${esc(x.k === 'letter' ? 'Empieza por ' + l.v : l.v)}`; };
      side = `<div class="qz-kick">Casilla ${filled() + 1} de ${cellsN()}</div>
        <h1 class="qz-h1">${r ? question(r, c) : 'Elige una casilla'}</h1>
        ${r ? `<div class="bn-tag">${tagOf(r)} <s>×</s> ${tagOf(c)}</div>` : ''}
        <div class="qz-answer" data-nav data-act="type"><input class="qz-input" type="text" autocomplete="off" spellcheck="false" placeholder="Escribe el nombre del juego…" value="${esc(typed)}"></div>
        <div class="qz-sugs"></div>
        <div class="qz-osk nav-trap"${kbOpen ? '' : ' hidden'}></div>
        ${stats}
        <p class="bn-note">Cuanto menos conocido es el juego que pones, más puntos da. Cada juego vale para una sola casilla.</p>`;
    } else {
      const st = (l, v, sub) => `<div class="qz-stat"><div class="qz-sec">${l}</div><b>${v}</b><span>${sub}</span></div>`;
      const rareI = s.pts.reduce((b, p, i) => (p > (s.pts[b] || 0) ? i : b), -1);
      const rareT = rareI >= 0 && s.cells[rareI] ? tByKey.get(s.cells[rareI]) : null;
      side = `<div class="qz-kick ${s.won ? 'win' : 'lose'}">${s.won ? (s.fails ? `Cartón completo con ${s.fails} ${s.fails === 1 ? 'fallo' : 'fallos'}` : 'Cartón completo sin fallos') : `Fin del cartón · ${filled()} de ${cellsN()}`}</div>
        <h1 class="bn-big${s.won ? '' : ' lose'}">${s.won ? '¡BINGO!' : 'Casi…'}</h1>
        <div class="qz-stats">${st('Puntos', points(), `de ${filled()} ${filled() === 1 ? 'casilla' : 'casillas'}`)}${G.daily ? st('Racha', streakNow(), streakNow() === 1 ? 'día' : 'días seguidos') + st('Mejor', Q.best || 0, Q.best === 1 ? 'día' : 'días') : st('Fallos', s.fails, `de ${maxFails()}`) + st('Casillas', filled(), `de ${cellsN()}`)}</div>
        ${G.daily && s.won && s.reward ? '<div class="qz-sec">Premio</div><div class="qz-prize"><div class="qz-pack"></div><div><b>1 sobre de cartas</b><span>Ya lo tienes en Mi colección → Sobres</span></div></div>' : ''}
        ${rareT ? `<div class="qz-sec">Tu jugada más rara</div><div class="bn-rare"><b>${esc(rareT.title)}</b><span>${esc(label(rc(rareI)[0]).v)} × ${esc(label(rc(rareI)[1]).v)}</span><em>+${s.pts[rareI]}</em></div>` : ''}
        ${G.daily ? '<p class="qz-next">Mañana, un cartón nuevo. Mientras, juega los que quieras en cartón libre.</p>' : ''}
        <div class="qz-btns"><button type="button" class="btn" data-nav data-act="free">${G.daily ? 'Cartón libre' : 'Otro cartón'}</button></div>`;
    }
    el.innerHTML = `<div class="bn">${head}<div class="bn-board n${NN()}" style="--n:${NN()}">${grid}</div><div class="bn-side${kbOpen && !done ? ' qz-typing' : ''}">${side}</div></div>`;
    B.setBackground('bingo', '', '#1b2030');
    el.querySelectorAll('[data-cell]').forEach((b) => {
      const i = +b.dataset.cell;
      b.onclick = () => {
        if (G.s.done || G.s.cells[i]) { const g = G.s.cells[i] ? gById(G.s.gid[i]) : (() => { const t = tByKey.get(b.dataset.ex); return t && gameFor(t, ...rc(i)); })(); if (g) B.openGame(g); return; }
        const was = sel; sel = i; B.play('move');
        if (was !== i) { paint(); }
        startTyping();
      };
    });
    if (!done) wireAnswer(el);
    else el.querySelector('[data-act="free"]').onclick = async () => { const g0 = G, f = await freeGame(); if (G !== g0 || root !== el) return; if (f) { G = f; sel = 0; paint(); focusMain(); } else B.toast('No hay juegos de sobra para otro cartón'); };
    B.hints();
  }
  function focusMain() {
    if (!root || !G) return;
    const t = G.s.done ? root.querySelector('[data-act="free"]') : kbOpen ? root.querySelector('.qz-osk [data-k="q"]') : root.querySelector(`[data-cell="${sel}"]`) || root.querySelector('[data-cell]');
    if (t) B.focus(t);
    B.hints();
  }

  // ---------- Escribir la respuesta (como en el quiz) ----------
  const OSK_ROWS = ['1234567890', 'qwertyuiop', 'asdfghjklñ', "zxcvbnm-.'"];
  function suggest(q) {
    build();
    const w = B.norm(q).trim(); if (w.length < 2) return [];
    const words = w.split(/\s+/);
    const hit = titles.filter((t) => words.every((x) => t.n.includes(x)));
    const score = (t) => (t.n === w ? -1 : t.n.startsWith(w) ? 0 : t.n.split(/[\s:\-]+/).some((p) => p.startsWith(words[0])) ? 1 : 2);
    return hit.sort((a, b) => score(a) - score(b) || b.fame - a.fame || a.title.length - b.title.length).slice(0, 5);
  }
  function hl(title, q) {
    const n = B.norm(title), w = B.norm(q).trim(), i = w ? n.indexOf(w) : -1;
    if (i < 0 || n.length !== title.length) return esc(title);
    return esc(title.slice(0, i)) + '<b>' + esc(title.slice(i, i + w.length)) + '</b>' + esc(title.slice(i + w.length));
  }
  const sugHtml = (list, n) => list.slice(0, n).map((t, i) => `<button type="button" class="qz-sug" data-nav data-sug="${i}"><span>${hl(t.title, typed)}</span><small>${esc([...t.plats].slice(0, 3).join(' · '))}</small></button>`).join('');
  function paintSugs() {
    const box = root && root.querySelector('.qz-sugs'); if (!box) return;
    sugs = suggest(typed);
    const had = B.focused && box.contains(B.focused);
    box.innerHTML = sugHtml(sugs, 5) || (typed.trim().length >= 2 ? '<div class="qz-sug-none">Ningún juego se llama así</div>' : '');
    box.querySelectorAll('[data-sug]').forEach((b) => (b.onclick = () => answer(sugs[+b.dataset.sug])));
    if (had) B.focus(box.querySelector('[data-sug]') || root.querySelector('[data-act="type"]'));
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
    if (!root || G.s.done) return;
    if (sel < 0 || G.s.cells[sel]) sel = firstEmpty();
    const inp = root.querySelector('.qz-input'); if (!inp) return;
    if (document.body.classList.contains('touch') || !pad()) { inp.focus(); return; }
    kbOpen = true; root.querySelector('.bn-side').classList.add('qz-typing'); paintOsk();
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
    box.innerHTML = `<div class="qz-osk-typed">${esc(typed) || '<i>Escribe el nombre del juego</i>'}<span class="qz-caret"></span></div>` + sugHtml(sugs, 3);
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
    const sd = root.querySelector('.bn-side'); if (sd) sd.classList.remove('qz-typing');
    B.focus(root.querySelector(`[data-cell="${sel}"]`) || root.querySelector('[data-act="type"]')); B.hints();
  }

  // ---------- Registro ----------
  B.registerScreen('bingo', {
    render: (el) => {
      root = el; G = null; typed = ''; sugs = []; kbOpen = false; giveUp = 0;
      el.innerHTML = '<div class="qz-loading">Preparando el cartón…</div>';
      Promise.all([ready, SCORES.ready(), lista.pronto()]).then(async () => {
        if (root !== el) return;
        setTimeout(() => COVERS.run(), 3000);
        const g = await dailyGame() || await freeGame();
        if (root !== el) return;
        G = g;
        if (!G) { el.innerHTML = '<div class="qz-loading">Hacen falta más juegos con año y género en tu archivo para el bingo.</div>'; return; }
        sel = G.s.done ? -1 : firstEmpty();
        paint(); focusMain();
      });
    },
    onShow: () => { if (root && G && B.screen === 'bingo') { paint(); focusMain(); } },
    onResize: () => { if (root && G) paint(); },
    get crumb() { return ['Explorar', 'Bingo']; },
    hints: () => {
      const f = B.focused;
      if (!G) return [['B', 'Volver']];
      if (G.s.done) return [['A', f && f.dataset.cell != null ? 'Ver la ficha' : 'Elegir'], ['B', 'Volver']];
      if (kbOpen) return f && f.dataset.sug != null ? [['A', 'Responder'], ['B', 'Cerrar teclado']] : [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['B', 'Cerrar teclado']];
      if (f && f.dataset.sug != null) return [['A', 'Responder'], ['X', 'Rendirse'], ['B', 'Volver']];
      if (f && f.dataset.cell != null) return [['A', G.s.cells[+f.dataset.cell] ? 'Ver la ficha' : 'Elegir casilla'], ['X', 'Rendirse'], ['B', 'Volver']];
      return [['A', 'Escribir'], ['X', 'Rendirse'], ['B', 'Volver']];
    },
    onAction(a) {
      if (!G || !root) return false;
      const inp = root.querySelector('.qz-input');
      if (inp && document.activeElement === inp) { if (a === 'back') { inp.blur(); B.focus(root.querySelector(`[data-cell="${sel}"]`)); return true; } return false; }
      if (kbOpen) {
        if (a === 'back') { closeOsk(); B.play('back'); return true; }
        if (a === 'mark') { key_('del'); return true; }
        if (a === 'music') { key_(' '); return true; }
        if (a === 'menu') { closeOsk(); return true; }
        if (['prev', 'next', 'pagePrev', 'pageNext'].includes(a)) return true;
        return false;
      }
      if (a === 'mark' && !G.s.done) {
        // Rendirse pide pulsar X dos veces seguidas.
        if (!giveUp) { giveUp = 1; B.toast('Pulsa X otra vez para rendirte y ver lo que valía'); return true; }
        giveUp = 0; finish(false); B.play('back'); paint(); focusMain(); return true;
      }
      if (a !== 'mark') giveUp = 0;
      return false;
    },
  });


  // Las portadas se empiezan a mirar al rato de abrir relicario (despacio, sin estorbar).
  setTimeout(() => { SCORES.ready().then(() => COVERS.run()); }, 45000);

  B.registerExplore({ id: 'bingo', icon: '#', name: 'Bingo', color: '#1e4a5a', open: () => B.openScreen('bingo'),
    meta: () => {
      const d = Q.daily && Q.daily.date === iso() ? Q.daily : null;
      const s = streakNow();
      if (d && d.done) return d.won ? `¡Bingo! hoy${s > 1 ? ` · racha de ${s} días` : ''}` : 'Cartón de hoy sin completar · mañana, otro';
      if (d && d.cells && d.cells.some(Boolean)) return `Cartón nº ${dayNum()} a medias · ${d.cells.filter(Boolean).length} de ${d.cells.length}`;
      return `Cartón nº ${dayNum()} sin jugar${s ? ` · racha de ${s} ${s === 1 ? 'día' : 'días'}` : ''}`;
    },
    text: () => 'Un cartón de 4 × 4 que cruza consolas, géneros, sagas, estudios, décadas, notas, colores de portada, palabras del título… Encuentra un juego para cada una; si completas el cartón, sobre de regalo.' });
  // Para el panel de Descubrir (paneles.js): las cabeceras y las carátulas del cartón de hoy.
  // ---------- Con el móvil (3.4.0) ----------
  // Los cartones de un año se van haciendo de uno en uno y solo cuando no estás tocando nada: cada uno tarda un momento.
  let toque = Date.now(), haciendo = false;
  for (const ev of ['keydown', 'pointerdown', 'wheel']) window.addEventListener(ev, () => { toque = Date.now(); }, { capture: true, passive: true });
  B.on('action', () => { toque = Date.now(); });
  const quieto = () => document.hidden || Date.now() - toque > 15000;
  async function calendario(dias) {
    if (haciendo) return; haciendo = true;
    try {
      const hoy = iso(); Q.cal = Object.fromEntries(Object.entries(Q.cal || {}).filter(([d]) => d >= hoy));
      if (Q.daily && Q.daily.date === hoy && Q.daily.rows && !Q.cal[hoy]) Q.cal[hoy] = aCal(Q.daily);
      let n = 0;
      for (let i = 0; i < dias; i++) {
        const d = mas(hoy, i); if (deCal(d)) continue;
        while (!quieto()) await new Promise((ok) => setTimeout(ok, 3000));
        const b = await makeBoard('relicario-bingo-' + d); if (!b) return; // pocos juegos en la biblioteca
        Q.cal[d] = aCal(b); if (++n % 40 === 0) save();
        await new Promise((ok) => setTimeout(ok, 350));
      }
      if (n) save();
    } finally { haciendo = false; }
  }
  // El logo de una consola en pequeño, para las cabeceras del móvil.
  async function logoDe(id) {
    const p = plat(id), im = p && p.logo ? await loadImg(p.logo) : null; if (!im) return '';
    try {
      const w0 = im.naturalWidth || 300, h0 = im.naturalHeight || 100, k = Math.min(200 / w0, 90 / h0), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return c.toDataURL('image/webp', 0.85);
    } catch (e) { return ''; }
  }
  // Todo lo que hace falta para jugar sin el PC: los cartones, los títulos con sus juegos y qué juegos entran en cada categoría.
  async function paraMovil(dias) {
    await Promise.all([ready, SCORES.ready()]); if (!readOk) return null;
    const hoy = iso(), hay = () => Object.keys(Q.cal || {}).filter((d) => d >= hoy && deCal(d)).sort();
    if (hay().length < dias - 31) { calendario(dias).catch((e) => console.warn('bingo:', e)); return null; } // aún no están: en otra vuelta
    calendario(dias).catch(() => {}); build();
    const tt = [...titles].sort((a, b) => b.fame - a.fame), pos = new Map(), cats = [], ci = new Map(); let n = 0;
    const titulos = tt.map((t) => [t.title, [...t.plats].slice(0, 3).join(' · '), t.games.map((g) => { pos.set(g.id, n++); return String(g.id); })]);
    const orden = (l) => { const o = l.map((g) => pos.get(g.id)).filter((x) => x !== undefined).sort((a, b) => a - b); return o.map((x, i) => (i ? x - o[i - 1] : x)); };
    const cat = (c) => {
      const k = c.k + ':' + c.v; if (ci.has(k)) return ci.get(k);
      const l = label(c), o = { k: c.k, c: isCons(c) ? 1 : 0, kick: l.kick, v: l.v, q: l.q, g: orden([...catGames(c)]) };
      if (c.k === 'plat') o.p = c.v;
      if (c.k === 'color') o.x = orden(B.library.games.filter((g) => g.cover && COVERS.pending([g]))); // portadas sin mirar: en el móvil se dan por buenas
      ci.set(k, cats.length); cats.push(o); return ci.get(k);
    };
    const cs = [];
    for (const d of hay().slice(0, dias)) { // con descansos: mirar todas las categorías de golpe dejaría la ventana parada
      const b = deCal(d), antes = cats.length; cs.push({ d, n: dayNum(d), r: b.rows.map(cat), c: b.cols.map(cat) });
      if (cats.length > antes) await new Promise((ok) => setTimeout(ok, 30));
    }
    const logos = {}; for (const c of cats) if (c.p && !(c.p in logos)) logos[c.p] = await logoDe(c.p);
    await B.store.set('bingo', Q); // antes de subirlos, guardados: que el PC no los vuelva a hacer distintos
    return { v: 1, dias: cs, cats, titulos, logos };
  }
  async function movilEstado() {
    await ready; const D = Q.daily;
    return { dias: Q.dias || {}, best: Q.best || 0, hoy: D && D.done ? { date: D.date, cells: D.cells, gid: D.gid, pts: D.pts, fails: D.fails, won: D.won } : null };
  }
  // Un cartón terminado en el móvil. Devuelve true si trae sobre: cada día cuenta el primero que se termina.
  async function movilAplicar(ev) {
    await ready; if (!readOk) throw new Error('No se pudo leer el bingo');
    const dia = String(ev.dia); if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia > mas(iso(), 1) || dia in (Q.dias || {})) return false;
    const won = !!ev.won, N = sizePref() * sizePref(), l = (x, f) => Array.from({ length: N }, (_, i) => f((Array.isArray(x) ? x : [])[i])), bd = dia === iso() && deCal(dia);
    if (bd) {
      Q.daily = { date: dia, ...blank(bd), cells: l(ev.cells, (x) => (x ? String(x).slice(0, 200) : null)), gid: l(ev.gid, (x) => String(x || '').slice(0, 100)), pts: l(ev.pts, (x) => Math.max(0, Math.min(30, +x || 0))), fails: Math.max(0, Math.min(4, +ev.fails || 0)), done: true, won, reward: won };
      if (G && G.daily && root && B.screen === 'bingo') { G = { daily: true, num: dayNum(dia), s: Q.daily }; sel = -1; kbOpen = false; paint(); focusMain(); } else if (G && G.daily) G = null;
    }
    Q.played = (Q.played || 0) + 1; if (won) Q.wins = (Q.wins || 0) + 1;
    apunta(dia, won); await B.store.set('bingo', Q);
    return won;
  }
  window.RelicarioBingo = {
    paraMovil, estado: movilEstado, aplicar: movilAplicar,
    preview: () => {
      const d = Q.daily && Q.daily.date === iso() ? Q.daily : null;
      if (!d) return null;
      return { cols: d.cols.map((c) => label(c).v), covers: d.gid.map((id) => { const g = gById(id); return g ? g.cover : ''; }).filter((_, i) => { const n = d.n || 3; return i % n < 3 && Math.floor(i / n) < 3; }) };
    },
  };
})();
