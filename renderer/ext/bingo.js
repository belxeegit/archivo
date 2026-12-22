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
  const ready = Promise.resolve(B.store.get('bingo')).then((d) => { if (d && typeof d === 'object') Q = { ...Q, ...d, free: { ...Q.free, ...(d.free || {}) } }; readOk = true; })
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
  function rng(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Juegos ----------
  const plat = (id) => (B.library.platforms || []).find((x) => x.id === id) || null;
  const platName = (id) => { const p = plat(id); return (p && p.name) || id || ''; };
  const platShort = (id) => { const p = plat(id); return (p && (p.short || p.name)) || id || ''; };
  const cleanTitle = (t) => String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim();
  const key = (t) => B.norm(cleanTitle(t)).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a) /, '').replace(/ the$/, '').trim();
  const JUNK = /\b(demo|beta|proto(type)?|sample|kiosk|test ?cart|competition|powerfest|menu program|bios|unl|pirate|hack|homebrew|aftermarket|collection|compilation|anthology|\d+\s*-?in\s*-?\d+|vol(ume)?\.?\s*\d)\b/i;
  // Lo famoso (como en el quiz): para dar más puntos a lo poco conocido y elegir las consolas y sagas del cartón.
  const FAMOUS = /\b(zelda|mario|luigi|yoshi|wario|donkey kong|kirby|metroid|pok[eé]mon|star ?fox|starwing|f-zero|smash bros|pikmin|animal crossing|fire emblem|earthbound|mother|golden ?eye|perfect dark|banjo|conker|sonic|final fantasy|dragon quest|kingdom hearts|chrono|secret of mana|seiken|castlevania|mega ?man|rockman|street fighter|tekken|mortal kombat|resident evil|biohazard|silent hill|metal gear|crash bandicoot|spyro|gran turismo|tomb raider|tony hawk|ratchet|jak|sly cooper|god of war|okami|devil may cry|halo|souls|ace attorney|phoenix wright|layton|tetris|pac-man|bomberman|contra|ninja gaiden|double dragon|prince of persia|rayman|spider-man|grand theft auto|need for speed|fifa|pro evolution|winning eleven|persona|xenoblade|splatoon|wave race|pilotwings|crazy taxi|shenmue|soul ?calibur|virtua|ridge racer|wipeout|parappa|klonoa|monster hunter|doom|quake|tales of|suikoden|wild arms|breath of fire|star ocean|valkyrie profile|vagrant story|xenogears|parasite eve|dino crisis|onimusha|kid icarus|punch-out|excitebike|dr\. mario)\b/i;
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
  const firstLetter = (t) => (cleanTitle(t).match(/[\p{L}\p{N}]/u) || [''])[0].toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const sagaKey = (g) => { const s = B.sagaOf ? B.sagaOf(g) : null; return s ? s.key : ''; };
  const sagaByKey = (k) => { try { return B.sagas().byKey.get(k) || null; } catch (e) { return null; } };
  // 2.27.0 (Juanjo: «más variedad» y «más grande»). Categorías nuevas que se pueden comprobar en TODAS las consolas,
  // también en las que el catálogo trae sin año ni género (PS1, PS2, Wii, DS, Xbox 360…):
  //   · group: grupos de consolas («Una portátil», «De Sony», «Nintendo de sobremesa», «En cartucho», «En disco»).
  //   · region: «Solo salió en Japón» / «Salió en Europa» (regiones de sus versiones).
  //   · multi: salió en 3 o más consolas de tu archivo.
  //   · word: una palabra en el título («Super», «Dragon», «Star»…).
  //   · played: lo tienes como jugado en tu diario (solo si hay de sobra).
  // Y los cartones ya no son siempre «consolas a la izquierda»: a veces las filas son sagas, estudios o géneros y las
  // columnas consolas, o filas de grupos de consolas.
  const GROUPS = [
    ['port', 'Una portátil', 'de una portátil', ['gb', 'gbc', 'gba', 'nds', '3ds', 'psp', 'vita', 'gg', 'switch']],
    ['sony', 'De Sony', 'de una consola de Sony', ['ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'psp', 'vita']],
    ['ninhome', 'Nintendo de sobremesa', 'de una Nintendo de sobremesa', ['nes', 'snes', 'n64', 'gc', 'wii', 'wiiu']],
    ['cart', 'En cartucho', 'que saliera en cartucho', null],
    ['disc', 'En disco', 'que saliera en disco', null],
  ];
  const inGroup = (G, pid) => { const p = plat(pid); return G[3] ? G[3].includes(pid) : !!p && p.media === G[0]; };
  const REGIONS = [
    ['jp', 'Solo en Japón', 'que solo saliera en Japón'],
    ['eu', 'Salió en Europa', 'que saliera en Europa'],
  ];
  const regsOf = (g) => [g.region, ...(g.versions || []).map((v) => v.region)].filter(Boolean).join(',');
  const JP = /jap[aó]n|japan|jp/i, EU = /europe|europa|spain|españa|france|francia|germany|alemania|italy|italia|uk|united kingdom|reino unido|pal|eu|netherlands|sweden|scandinavia|australia/i;
  const WORDS = ['super', 'dragon', 'star', 'world', 'legend', 'adventure', 'battle', 'dark', 'monster', 'king', 'island', 'ninja', 'quest', 'wars', 'party', 'street', 'space', 'magic', 'tales'];
  const wordRe = (w) => new RegExp(`(^| )${w}s?( |$)`);
  const playedSet = () => { try { const d = window.Diary && window.Diary.data; return d && d.games ? d.games : null; } catch (e) { return null; } };
  // Una categoría guardada es { k, v }: plat, genre, studio, saga, decade, letter, group, region, multi, word, played.
  function test(c, g) {
    switch (c.k) {
      case 'plat': return g.platform === c.v;
      case 'genre': { const G = GENRES.find((x) => x[0] === c.v); return !!(G && g.genre && G[3].test(g.genre)); }
      case 'studio': { const S = STUDIOS.find((x) => x[0] === c.v); return !!(S && (S[2].test(g.developer || '') || S[2].test(g.publisher || ''))); }
      case 'saga': return sagaKey(g) === c.v;
      case 'decade': return !!g.year && Math.floor(g.year / 10) * 10 === c.v;
      case 'letter': return firstLetter(g.title) === c.v;
      case 'group': { const G = GROUPS.find((x) => x[0] === c.v); return !!G && inGroup(G, g.platform); }
      case 'region': { const r = regsOf(g); if (!r) return false; return c.v === 'jp' ? r.split(',').every((x) => JP.test(x)) : EU.test(r); }
      case 'multi': { const t = tByKey && tByKey.get(key(g.title)); return !!t && t.pids.size >= 3; }
      case 'word': return wordRe(c.v).test(key(g.title));
      case 'played': { const d = playedSet(); const e = d && d[g.id]; return !!e && (e.status === 'jugado' || e.status === 'jugando'); }
      default: return false;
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
      case 'region': { const R = REGIONS.find((x) => x[0] === c.v) || []; return { kick: 'Región', v: R[1] || c.v, q: R[2] || '' }; }
      case 'multi': return { kick: 'Multiconsola', v: 'En 3 o más consolas', q: 'que saliera en 3 o más consolas' };
      case 'word': { const w = c.v[0].toUpperCase() + c.v.slice(1); return { kick: 'En el título', v: `«${w}»`, q: `con «${w}» en el título` }; }
      case 'played': return { kick: 'Tu diario', v: 'Lo has jugado', q: 'que hayas jugado' };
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
  let titles = null, tByKey = null, poolSize = -1;
  function build() {
    const lib = B.library;
    if (titles && poolSize === lib.games.length) return;
    poolSize = lib.games.length;
    tByKey = new Map();
    for (const g of lib.games) {
      if (JUNK.test(g.title || '')) continue;
      const k = key(g.title); if (!k) continue;
      let t = tByKey.get(k);
      if (!t) tByKey.set(k, (t = { k, title: cleanTitle(g.title), games: [], plats: new Set(), pids: new Set(), fame: 0 }));
      t.games.push(g); t.plats.add(platShort(g.platform)); t.pids.add(g.platform); t.fame = Math.max(t.fame, fame(g));
    }
    titles = [...tByKey.values()];
    for (const t of titles) t.n = B.norm(t.title);
  }
  const fits = (t, r, c) => t.games.some((g) => test(r, g) && test(c, g));
  // Los juegos de cada categoría se miran una vez y se guardan (para que hacer un cartón sea rápido con 40.000 juegos).
  let catCache = new Map(), catSize = -1;
  function catGames(c) {
    if (catSize !== B.library.games.length) { catCache = new Map(); catSize = B.library.games.length; }
    const k = c.k + ':' + c.v;
    let set = catCache.get(k);
    if (!set) { set = new Set(B.library.games.filter((g) => !JUNK.test(g.title || '') && test(c, g))); if (c.k !== 'played') catCache.set(k, set); }
    return set;
  }
  function answers(r, c) {
    const A = catGames(r), C = catGames(c), [sm, bg] = A.size <= C.size ? [A, C] : [C, A];
    const out = new Map();
    for (const g of sm) if (bg.has(g)) { const t = tByKey.get(key(g.title)); if (t) out.set(t.k, t); }
    return [...out.values()].sort((a, b) => b.fame - a.fame);
  }
  // La versión que se enseña en la casilla: la que encaja y tiene carátula.
  const gameFor = (t, r, c) => { const gs = t.games.filter((g) => test(r, g) && test(c, g)); return gs.find((g) => g.cover) || gs[0] || t.games[0]; };

  // ---------- Hacer un cartón ----------
  function wpick(r, list, w) { let tot = 0; for (const x of list) tot += w(x); let v = r() * tot; for (const x of list) { v -= w(x); if (v <= 0) return x; } return list[list.length - 1]; }
  // Tamaño del cartón (Ajustes → «Tamaño del Bingo»): 3 × 3 de siempre o 4 × 4.
  const sizePref = () => { const c = B.config || {}; return c.ui && +c.ui.bingoSize === 4 ? 4 : 3; };
  const NONCONS = ['genre', 'studio', 'saga', 'decade', 'letter', 'region', 'multi', 'word', 'played'];
  // Más género, estudio y saga; lo demás, de vez en cuando para que cada cartón sea distinto.
  const KW = { genre: 3, studio: 3, saga: 2.5, decade: 1, letter: 0.8, region: 1.5, multi: 0.8, word: 1.2, played: 0.6 };
  const LIM = { genre: 2, studio: 2 };
  const MIN = { saga: 2, played: 2 };
  // Sagas que salen más a menudo (las suyas).
  const FAV = /zelda|souls|ace attorney|layton|final fantasy|resident evil|metroid|kingdom hearts|pok[eé]mon|mario/i;
  function makeBoard(seed, N = sizePref()) {
    build();
    const r = rng(seed);
    const games = B.library.games;
    const count = new Map();
    for (const g of games) if (!JUNK.test(g.title || '')) count.set(g.platform, (count.get(g.platform) || 0) + 1);
    const plats = [...count.entries()].filter(([id, n]) => n >= 60 && plat(id) && !/steam|pc/i.test(id)).map(([id, n]) => ({ id, n }));
    if (plats.length < N) return null;
    const groups = GROUPS.filter((G) => plats.filter((p) => inGroup(G, p.id)).length >= (G[3] ? 2 : 3));
    const t0 = Date.now();
    for (let tries = 0; tries < 700 && Date.now() - t0 < 2500; tries++) {
      // Qué va en cada lado: consolas a la izquierda (lo de siempre), consolas arriba, o grupos de consolas.
      const type = wpick(r, ['cons', 'cross', 'group'], (x) => ({ cons: 5, cross: 3, group: groups.length >= N ? 2 : 0 }[x]));
      let cons = [];
      if (type === 'group') {
        const left = [...groups];
        while (cons.length < N && left.length) { const G = left[Math.floor(r() * left.length)]; cons.push({ k: 'group', v: G[0] }); left.splice(left.indexOf(G), 1); }
      } else {
        const left = [...plats];
        while (cons.length < N && left.length) { const p = wpick(r, left, (x) => Math.sqrt(x.n)); cons.push({ k: 'plat', v: p.id }); left.splice(left.indexOf(p), 1); }
      }
      if (cons.length < N) continue;
      const consGames = games.filter((g) => cons.some((c) => test(c, g)));
      // Candidatas para el otro lado.
      const sagas = new Map();
      for (const g of consGames) { const k = sagaKey(g); if (k) { const x = sagas.get(k) || sagas.set(k, { c: new Set(), f: 0 }).get(k); cons.forEach((c, i) => { if (test(c, g)) x.c.add(i); }); x.f = Math.max(x.f, fame(g)); } }
      const decs = new Map(); for (const g of consGames) if (g.year) { const d = Math.floor(g.year / 10) * 10; decs.set(d, (decs.get(d) || 0) + 1); }
      const pl = playedSet();
      const cand = {
        genre: GENRES.map((x) => ({ v: x[0], w: 1 })),
        studio: STUDIOS.map((x, i) => ({ v: x[0], w: i < 12 ? 3 : 1 })),
        saga: [...sagas.entries()].filter(([, x]) => x.c.size === N).map(([v, x]) => ({ v, w: x.f * x.f * (FAV.test(v) ? 4 : 1) })),
        decade: [...decs.entries()].filter(([, n]) => n >= 20).map(([v]) => ({ v, w: 1 })),
        letter: LETTERS.map((v) => ({ v, w: 'AEIOUQ'.includes(v) ? 0.6 : 1 })),
        region: REGIONS.map((x) => ({ v: x[0], w: 1 })),
        multi: [{ v: 3, w: 1 }],
        word: WORDS.map((v) => ({ v, w: 1 })),
        played: pl && Object.keys(pl).length >= 12 ? [{ v: 1, w: 1 }] : [],
      };
      const other = [], used = new Map();
      // Se elige una a una, y solo entra si cruzada con TODAS las consolas da juegos de sobra.
      for (let i = 0; i < 40 && other.length < N; i++) {
        const k = wpick(r, NONCONS, (x) => (cand[x].length ? KW[x] : 0));
        if ((used.get(k) || 0) >= (LIM[k] || 1) || !cand[k].length) continue;
        const c = wpick(r, cand[k], (x) => x.w);
        if (other.some((x) => x.k === k && x.v === c.v)) continue;
        const o = { k, v: c.v };
        if (!cons.every((x) => answers(x, o).length >= (MIN[k] || 4))) continue;
        other.push(o); used.set(k, (used.get(k) || 0) + 1);
      }
      if (other.length < N) continue;
      const [rows, cols] = type === 'cross' ? [other, cons] : [cons, other];
      // Cada casilla tiene que tener juegos de sobra, y el cartón tiene que poder completarse con juegos distintos.
      const lists = [];
      let ok = true;
      for (const row of rows) { for (const col of cols) { const o = isCons(row) ? col : row; const a = answers(row, col); if (a.length < (MIN[o.k] || 4)) { ok = false; break; } lists.push(a); } if (!ok) break; }
      if (!ok || !solvable(lists)) continue;
      return { n: N, rows, cols };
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
  function dailyGame() {
    const today = iso();
    // Si cambias el tamaño en Ajustes antes de empezar el de hoy, el cartón de hoy se rehace con el tamaño nuevo.
    const fresh = Q.daily && Q.daily.date === today && !Q.daily.done && !(Q.daily.cells || []).some(Boolean) && (Q.daily.n || 3) !== sizePref();
    if (!Q.daily || Q.daily.date !== today || !Q.daily.rows || fresh) {
      const bd = makeBoard('relicario-bingo-' + today);
      if (!bd) return null;
      Q.daily = { date: today, ...blank(bd) };
      save();
    }
    return { daily: true, num: dayNum(today), s: Q.daily };
  }
  function freeGame() {
    const bd = makeBoard(Date.now() + ':' + Math.random());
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
    Q.played = (Q.played || 0) + 1;
    if (won) {
      Q.wins = (Q.wins || 0) + 1;
      Q.streak = Q.last === yesterday() ? (Q.streak || 0) + 1 : 1;
      Q.best = Math.max(Q.best || 0, Q.streak); Q.last = s.date;
      s.reward = !!window.RelicarioSobres;
      if (window.RelicarioSobres && RelicarioSobres.grant) RelicarioSobres.grant(1).catch(() => {});
    } else Q.streak = 0;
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
    else el.querySelector('[data-act="free"]').onclick = () => { const f = freeGame(); if (f) { G = f; sel = 0; paint(); focusMain(); } else B.toast('No hay juegos de sobra para otro cartón'); };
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
      root = el; typed = ''; sugs = []; kbOpen = false; giveUp = 0;
      el.innerHTML = '<div class="qz-loading">Preparando el cartón…</div>';
      ready.then(() => {
        if (root !== el) return;
        const d = dailyGame();
        G = d || freeGame();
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

  B.registerSetting({
    label: 'Tamaño del Bingo', section: 'pantalla',
    value: () => (sizePref() === 4 ? '4 × 4 (16 casillas, 4 fallos)' : '3 × 3 (9 casillas, 3 fallos)'),
    change: () => { const c = B.config; c.ui = c.ui || {}; c.ui.bingoSize = sizePref() === 4 ? 3 : 4; },
  });

  B.registerExplore({ id: 'bingo', icon: '#', name: 'Bingo', color: '#1e4a5a', open: () => B.openScreen('bingo'),
    meta: () => {
      const d = Q.daily && Q.daily.date === iso() ? Q.daily : null;
      const s = streakNow();
      if (d && d.done) return d.won ? `¡Bingo! hoy${s > 1 ? ` · racha de ${s} días` : ''}` : 'Cartón de hoy sin completar · mañana, otro';
      if (d && d.cells && d.cells.some(Boolean)) return `Cartón nº ${dayNum()} a medias · ${d.cells.filter(Boolean).length} de ${d.cells.length}`;
      return `Cartón nº ${dayNum()} sin jugar${s ? ` · racha de ${s} ${s === 1 ? 'día' : 'días'}` : ''}`;
    },
    text: () => 'Un cartón de 3 × 3 o 4 × 4 que cruza consolas con géneros, sagas, estudios, décadas, regiones, palabras del título… Encuentra un juego para cada una; si completas el cartón, sobre de regalo.' });
  // Para el panel de Descubrir (paneles.js): las cabeceras y las carátulas del cartón de hoy.
  window.RelicarioBingo = {
    preview: () => {
      const d = Q.daily && Q.daily.date === iso() ? Q.daily : null;
      if (!d) return null;
      return { cols: d.cols.map((c) => label(c).v), covers: d.gid.map((id) => { const g = gById(id); return g ? g.cover : ''; }).filter((_, i) => { const n = d.n || 3; return i % n < 3 && Math.floor(i / n) < 3; }) };
    },
  };
})();
