// relicario 1.6 — Sobres de cartas.
//  · Sobre: cada 12 horas (1.9.2; antes, uno al día) te toca un sobre con 5 cartas. Cartas normales (común y rara, con su
//    ventana de arte y un dato), full art (legendarias: la carátula entera con brillo) y cartas especiales:
//    escenas, personajes y arte (tus imágenes de Relicario-datos/cartas/escenas, /personajes y /arte, «Título - Juego.jpg») y
//    objetos míticos (dibujos de sobres-objetos.js). 1.7.0: no salen repetidas (las de antes se pueden cambiar con X).
//  · Mi álbum: todas tus cartas por consola y por tipo, con huecos para las que faltan.
//  1.9.0: cartas «Skin»: las versiones extra de tus avatares (usuario/avatares/<id>/), solo de personajes desbloqueados.
//  1.6.1: sin vitrina; los objetos míticos son solo cartas de los sobres (los que ya tenías pasan a tu álbum).
//  1.11.0 (Juanjo): las cartas salen boca abajo (dorso: desde 2.9.0 seda azul con el logo en anillo) y se giran una a una con A
//    (X las gira todas). Las doradas (objetos míticos y 3D) avisan con luz en el dorso y suben un momento al centro al
//    girarlas. Vuelven a poder salir repetidas. Debajo de cada carta: «¡Nueva!» o «×2 repetida».
//    Editor de tema → Animaciones: «Sobres: cartas boca abajo», «Sobres: pueden salir repetidas», «Sobres: cartel ¡Nueva!».
//  2.13.0 (Juanjo): cartas «Animadas»: sus GIF de Relicario-datos/cartas/animadas (clave n:). Son las más raras (como
//    mucho una por sobre, y solo en algunos sobres), llevan un filo irisado y la etiqueta «▶ ANIMADA», salen con luz
//    dorada en el dorso y, abiertas con A, se ven a pantalla completa con el GIF entero sobre negro.
//  2.14.0 (Juanjo): RAREZAS. Cada carta tiene siempre la misma rareza, de 1 a 5 estrellas (bronce, plata, oro, amatista,
//    rubí), y las animadas van por encima con una coronita azul clarito. Se ven en una pastilla negra arriba a la derecha, con
//    las estrellas de su color (o pastilla de color con estrellas negras: Editor de tema → Cartas: rareza). Las altas salen muy poco (ver STAR_DRAW) y las animadas en 1 de cada 25 sobres.
//  2.15.4 (Juanjo): la rareza la puede elegir él con carpetas dentro de cada tipo (cartas/arte/1-bronce … 5-rubi; igual en
//    escenas y personajes). main.js manda «stars» con cada archivo de esas carpetas (forcedStars). La clave sigue siendo
//    el nombre del archivo, así que mover una carta de carpeta no la duplica ni la quita del álbum.
//  1.11.1 (Juanjo): fuera los objetos míticos dibujados por Claude (no salen en sobres ni en el álbum; los meterá él
//    más adelante). Los objetos 3D solo salen si hay modelos en tu carpeta de la Vitrina.
// Datos en Relicario-datos/usuario/sobres.json. Nada de esto toca el resto de la app.
(() => {
  const B = window.Boxshelf, api = window.boxshelf || {};
  if (!B) return;
  const esc = (s) => B.esc(s);
  const SVG = window.RELICARIO_OBJETOS_SVG || {}, OBJS = window.RELICARIO_OBJETOS || [];
  const objById = (id) => OBJS.find((o) => o.id === id);
  // Cada dibujo lleva ids propios (degradados): si el mismo objeto sale dos veces, uno escondido rompería al otro.
  let svgN = 0;
  const svgOf = (id) => { const n = ++svgN; return (SVG[id] || '').replace(/(id="|url\(#)ob-/g, `$1ob${n}-`); };
  const D = () => window.Diary;
  const MES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  // Pinta HTML ya escapado (todo lo que viene de fuera pasa por esc). DOMParser no ejecuta nada de lo que lea.
  // 1.11.0: opciones del Editor de tema (todas activadas de serie).
  const themeOn = (k) => !(window.Theme && Theme.json && Theme.json[k] === false);
  const flipOn = () => themeOn('packFlip'), repeatsOn = () => themeOn('packRepeats'), newTagOn = () => themeOn('packNewTag');
  const missOn = () => themeOn('albumMissing'); // 1.13.0: el álbum enseña también las cartas que faltan, a contraluz
  const put = (el, html) => el.replaceChildren(...new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body.childNodes);

  // ---------- Datos guardados ----------
  // packs: sobres abiertos · last: día del último · streak: días seguidos · today: el sobre de hoy
  // cards: { clave: { n: veces, d: primer día } } (g:<id de juego>, e:<archivo de escena>, o:<objeto>)
  // objects: { id: { d: día, how: 'sobre' | 'ficha' | 'diario' } } · seen: fichas abiertas que cuentan para objetos
  let S = { packs: 0, last: '', streak: 0, today: null, cards: {}, objects: {}, seen: [], toastDay: '' };
  // Si no se pudo leer lo guardado, no se escribe nada (para no borrar la colección).
  let readOk = false;
  const save = () => {
    if (!readOk) return;
    try { Promise.resolve(B.store.set('sobres', S)).catch((e) => console.warn('sobres: no se pudo guardar', e)); } catch (e) { console.warn('sobres: no se pudo guardar', e); }
  };
  const ready = Promise.resolve(B.store.get('sobres')).then((d) => {
    if (d && typeof d === 'object') S = { ...S, ...d, cards: { ...(d.cards || {}) }, objects: { ...(d.objects || {}) }, seen: [...(d.seen || [])] };
    // 1.6.1: los objetos conseguidos en la 1.6.0 (fichas o diario) pasan a ser cartas del álbum.
    for (const [id, v] of Object.entries(S.objects)) if (!S.cards['o:' + id]) S.cards['o:' + id] = { n: 1, d: (v && v.d) || iso() };
    readOk = true;
    // 1.10.1 (una sola vez): fuera las cartas de carátulas de juegos (de antes de la 1.10.0) y 2 sobres listos para probar.
    if (!S.limpio1101) {
      for (const k of Object.keys(S.cards)) if (k.startsWith('g:')) delete S.cards[k];
      if (S.today && (S.today.cards || []).some((c) => String((c && c.k) || c).startsWith('g:'))) S.today.saved = true;
      S.refAt = Date.now() - PACK_MAX * PACK_MS; S.limpio1101 = true;
      save();
    }
  }).catch((e) => console.warn('sobres: no se pudo leer usuario/sobres.json', e));

  // ---------- Escenas y personajes (tus imágenes) ----------
  let scenes = [], chars = [], arts = [], models3d = [], skins = [], anims = []; // anims (2.13.0): GIF animados // skins (1.9.0): de profile.js // arts (1.6.4): pósters, anuncios, artbooks, ilustraciones
  // 2.15.4 (Juanjo): rareza que eliges tú (carpetas 1-bronce … 5-rubi dentro de cada tipo); manda sobre la del nombre.
  const forcedStars = new Map();
  const parseList = (l, pre) => { for (const k of [...forcedStars.keys()]) if (k.startsWith(pre)) forcedStars.delete(k); return parseList0(l, pre); };
  const parseList0 = (l, pre) => (l || []).map((f) => {
    const base = f.name.replace(/\.[^.]+$/, ''), i = base.lastIndexOf(' - ');
    if (f.stars >= 1 && f.stars <= 5) forcedStars.set(pre + f.name, f.stars); // 2.15.4: rareza elegida con su carpeta
    return { key: pre + f.name, name: f.name, url: f.url, title: (i > 0 ? base.slice(0, i) : base).trim(), game: i > 0 ? base.slice(i + 3).trim() : '' };
  }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const loadScenes = () => Promise.all([
    api.escenasList ? api.escenasList().then((l) => { scenes = parseList(l, 'e:'); }).catch((e) => console.warn('sobres: no se pudo leer cartas/escenas', e)) : null,
    api.personajesList ? api.personajesList().then((l) => { chars = parseList(l, 'p:'); }).catch((e) => console.warn('sobres: no se pudo leer cartas/personajes', e)) : null,
    api.arteList ? api.arteList().then((l) => { arts = parseList(l, 'a:'); }).catch((e) => console.warn('sobres: no se pudo leer cartas/arte', e)) : null,
    api.animadasList ? api.animadasList().then((l) => { anims = parseList(l, 'n:'); }).catch((e) => console.warn('sobres: no se pudo leer cartas/animadas', e)) : null,
    // 1.7.1: cada modelo de la Vitrina 3D es una carta «Objeto 3D»; el modelo se desbloquea cuando te toca.
    api.vitrinaList ? api.vitrinaList().then((l) => {
      models3d = (l || []).map((m) => { const i = m.name.lastIndexOf(' - '); return { key: 'v:' + m.name, name: m.name, title: (i > 0 ? m.name.slice(0, i) : m.name).trim(), game: i > 0 ? m.name.slice(i + 3).trim() : '' }; })
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }).catch((e) => console.warn('sobres: no se pudo leer la vitrina', e)) : null,
    window.RelicarioProfundidad ? window.RelicarioProfundidad.lee().catch((e) => console.warn('profundidad: no se pudo leer la carpeta', e)) : null,
    // 1.9.0: skins extra de avatares (clave k:<avatar>/<archivo>)
    window.Profile && window.Profile.skinList ? window.Profile.skinList().then((l) => ready.then(() => l)).then((l) => {
      skins = l || [];
      pasaRenombrados();
      for (const k of [...forcedStars.keys()]) if (k.startsWith('k:')) forcedStars.delete(k);
      for (const x of skins) if (x.stars >= 1 && x.stars <= 5) forcedStars.set(x.key, x.stars); // 2.15.11: rareza elegida con su carpeta
    }).catch((e) => console.warn('sobres: no se pudieron leer las skins', e)) : null,
  ]);
  const escenasLeidas = loadScenes();
  // 5.17.1: cartas de un avatar al que le has cambiado el nombre del archivo: pasan al nombre nuevo (también si vuelven de
  // la nube o del móvil con el de antes). Si están las dos, queda la primera fecha y el número más alto, sin sumar dos veces.
  function nueva(k) {
    const R = (window.Profile && window.Profile.renombrados && window.Profile.renombrados()) || {}, m = /^k:([^/]+)(\/.*)$/.exec(k || '');
    return m && R[m[1]] ? `k:${R[m[1]]}${m[2]}` : k;
  }
  function pasaRenombrados() {
    let cambia = false;
    for (const k of Object.keys(S.cards)) {
      const a = nueva(k); if (a === k) continue;
      const v = S.cards[k], w = S.cards[a];
      S.cards[a] = w ? { ...v, ...w, n: Math.max(+v.n || 1, +w.n || 1), d: [v.d, w.d].filter(Boolean).sort()[0] } : v;
      delete S.cards[k]; cambia = true;
    }
    if ((S.expo || []).some((k) => nueva(k) !== k)) { S.expo = [...new Set(S.expo.map(nueva))]; cambia = true; }
    for (const c of (S.today && S.today.cards) || []) if (nueva(c.k) !== c.k) { c.k = nueva(c.k); cambia = true; }
    if (cambia) save();
  }
  // La rareza y el acabado salen del nombre de la carta: los de un avatar renombrado, del de antes, para que no cambien.
  const nombreFijo = (k) => (k.startsWith('k:') && window.Profile && window.Profile.claveDeAntes && window.Profile.claveDeAntes(k)) || k;
  const listOf = (k) => (String(k).startsWith('n:') ? anims : String(k).startsWith('p:') ? chars : String(k).startsWith('a:') ? arts : String(k).startsWith('v:') ? models3d : String(k).startsWith('k:') ? skins : scenes);
  const listByR = (r) => (r === 'gif' ? anims : r === 'per' ? chars : r === 'art' ? arts : r === 'v3d' ? models3d : r === 'skin' ? skins : scenes);
  const thumb3d = (s) => (window.RelicarioVitrina && s ? window.RelicarioVitrina.thumbOfName(s.name) : '');
  const sceneByKey = (k) => listOf(k).find((s) => s.key === k);
  // 1.6.4: «Título - Juego» → el juego del archivo (para enseñar consola y año y abrir su ficha).
  // Vale el nombre entero o el subtítulo («Ocarina of Time» → «The Legend of Zelda - Ocarina of Time»).
  const normG = (t) => B.norm(t || '').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
  const gameCache = new Map();
  // Desempate por consola: muy pequeño, para no pasar por delante de un juego con año. De tres en tres años, para que PS3 y Xbox 360 empaten.
  const genOf = (id) => { const p = (B.library.platforms || []).find((x) => x.id === id); return p && p.year ? (2100 - Math.floor(p.year / 3) * 3) / 10000 : 0; };
  // 4.10.2: los nombres del archivo se preparan una vez, a ratos (B.preparado, app.js). Antes se miraba el archivo entero
  // por cada carta, y con 34.000 juegos el álbum se quedaba colgado.
  const nombres = B.preparado(() => (B.library.games || []).length, function* () {
    const ent = new Map(), sub = new Map(); let i = 0;
    const mete = (m, k, g) => { const a = m.get(k); if (a) a.push(g); else m.set(k, [g]); };
    for (const g of B.library.games || []) {
      if (++i % 100 === 0) yield;
      if (!g || !g.title) continue;
      mete(ent, normG(g.title), g);
      if (g.title.includes(' - ')) mete(sub, normG(g.title.slice(g.title.lastIndexOf(' - ') + 3)), g);
    }
    return { ent, sub, junto: '\n' + [...ent.keys()].filter((t) => t.length >= 5).join('\n') + '\n' }; // todos seguidos, para buscar un trozo de una vez
  }, { prisa: true });
  function gameOfName(name) {
    const n = normG(name); if (!n) return null;
    if (gameCache.has(n)) return gameCache.get(n);
    const N = nombres.ya();
    // El título entero; si no, el subtítulo; si no, el único título que coincide en parte.
    let list = N.ent.get(n) || N.sub.get(n);
    if (!list && n.length >= 5) {
      // Si hay varios títulos distintos que coinciden en parte, no se adivina (mejor sin juego que uno equivocado).
      const partial = new Set();
      for (let i = 0; i < n.length && partial.size < 2; i++) for (let j = i + 5; j <= n.length; j++) { const t = n.slice(i, j); if (N.ent.has(t)) partial.add(t); }
      for (let i = N.junto.indexOf(n); i >= 0 && partial.size < 2; i = N.junto.indexOf(n, i + 1)) partial.add(N.junto.slice(N.junto.lastIndexOf('\n', i) + 1, N.junto.indexOf('\n', i)));
      // 5.2.0: con palabras enteras: «League of Legends» salía con la ficha de «Legend», de Super Nintendo.
      const [t] = partial, entero = (a, b) => ` ${a} `.includes(` ${b} `);
      if (partial.size === 1 && (entero(n, t) || entero(t, n))) list = N.ent.get(t);
    }
    let best = null, bestScore = -1;
    for (const g of list || []) {
      let sc = g.cover ? 2 : 0;
      if (g.year) sc += 1 - (g.year - 1970) / 1000; // ante empate, el más antiguo (el original)
      else sc += genOf(g.platform); // 4.5.0: sin año en el catálogo, el de la consola más antigua («Luigi's Mansion» de GameCube, no el de 3DS)
      if (sc > bestScore) { best = g; bestScore = sc; }
    }
    gameCache.set(n, best);
    return best;
  }
  const gameOfSpecial = (s) => (s && s.game ? gameOfName(s.game) : null);
  // El juego de cada carta, también a ratos en cuanto se sabe qué cartas hay.
  escenasLeidas.then(() => B.preparado(() => 1, function* () { while (!nombres.paso()) yield; for (const l of [scenes, chars, arts, anims, models3d]) for (const s of l) { gameOfSpecial(s); yield; } }, { prisa: true })).catch(() => {});

  // ---------- Rareza de cada juego ----------
  // Legendarias: los muy queridos. Raras: las sagas conocidas y los juegos con curiosidades. Comunes: el resto.
  const LEGEND = /ocarina of time|majora|a link to the past|link'?s awakening|wind waker|twilight princess|minish cap|super metroid|metroid prime$|metroid fusion|super mario (64|world|bros\.? 3|sunshine|galaxy)$|chrono trigger|chrono cross|final fantasy (iii|iv|vi|vii|viii|ix|x)$|final fantasy tactics$|earthbound|mother 3|symphony of the night|metal gear solid$|resident evil$|resident evil (2|4)$|silent hill (2)?$|goldeneye|donkey kong country( 2)?|secret of mana|kingdom hearts$|shadow of the colossus|^ico$|okami|tetris$|pok[eé]mon (red|blue|rojo|azul|gold|silver|oro|plata|crystal|cristal|esmeralda|emerald|ruby|rub[ií])|mundo misterioso|mystery dungeon|ace attorney|phoenix wright|layton|dark souls|banjo-kazooie$|perfect dark$|mario kart 64|super smash bros\.?( melee)?$|street fighter ii|castlevania$|mega man (2|x)$|star fox 64|f-zero x?$|paper mario$|tales of symphonia|tales of phantasia|golden sun$|fire emblem$|advance wars$|super mario rpg|sonic the hedgehog( 2)?$|crash bandicoot$|spyro the dragon|final fantasy$/i;
  const RARE = /zelda|final fantasy|pok[eé]mon|resident evil|biohazard|mario|metroid|castlevania|mega ?man|sonic|kirby|donkey kong|street fighter|tekken|crash|spyro|silent hill|metal gear|dragon quest|tales of|persona|kingdom hearts|fire emblem|star fox|f-zero|contra|ninja gaiden|bomberman|wario|yoshi|pikmin|animal crossing|golden sun|advance wars|harvest moon|parasite eve|xenogears|xenoblade|suikoden|wild arms|breath of fire|chrono|mana|ace attorney|layton|souls|bloodborne|gran turismo|ridge racer|tony hawk|devil may cry|onimusha|shenmue|jak and daxter|ratchet|sly cooper|klonoa|rayman|earthworm jim|lufia|ogre battle|valkyrie|smash bros|rare/i;
  let curioTitles = null;
  const normT = (t) => B.norm ? B.norm(t) : String(t || '').toLowerCase();
  function hasCurio(g) {
    if (!curioTitles) { curioTitles = new Set(); for (const c of window.RELICARIO_CURIOSIDADES || []) for (const t of c.titles || []) curioTitles.add(normT(t)); }
    return curioTitles.has(normT(g.title));
  }
  const nice = (t) => String(t || '').replace(/ - /g, ': ');
  const rarityCache = new Map();
  function rarityOf(g) {
    let r = rarityCache.get(g.id);
    if (!r) { const t = nice(g.title); r = LEGEND.test(t) || LEGEND.test(g.title) ? 'leg' : RARE.test(g.title) || hasCurio(g) ? 'rar' : 'com'; rarityCache.set(g.id, r); }
    return r;
  }

  // ---------- Juegos que pueden salir ----------
  let pools = null, numbers = null;
  const gameById = () => { if (!pools) buildPools(); return pools.byId; };
  const montones = B.preparado(() => (B.library.games || []).length, hazPools); // 4.10.2: a ratos (B.preparado, app.js)
  const buildPools = () => { montones.ya(); };
  function* hazPools() {
    const all = (B.library.games || []).filter((g) => g && g.cover), hechos = { com: [], rar: [], leg: [], byId: new Map() }, nums = new Map();
    let i = 0;
    for (const g of all) { if (++i % 100 === 0) yield; hechos[rarityOf(g)].push(g); hechos.byId.set(String(g.id), g); }
    // Número de carta: orden alfabético dentro de su consola (como en la lista de juegos).
    const per = new Map();
    const col = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
    for (const g of all) (per.get(g.platform) || per.set(g.platform, []).get(g.platform)).push(g);
    for (const [, list] of per) { yield; list.sort((a, b) => col.compare(a.title, b.title)); list.forEach((g, i) => nums.set(String(g.id), [i + 1, list.length])); }
    hechos.per = per; pools = hechos; numbers = nums;
  }
  const platName = (id) => { const p = (B.library.platforms || []).find((x) => x.id === id); return p ? p.name : id || ''; };
  const platShort = (id) => String(id || '').toUpperCase();
  function diaryIds() {
    const d = D(); if (!d || !d.data) return new Set();
    return new Set(Object.keys(d.data.games || {}));
  }
  function pickGame(r, avoid) {
    if (!pools) buildPools();
    let list = pools[r].length ? pools[r] : pools.com.length ? pools.com : pools.rar.length ? pools.rar : pools.leg;
    if (!list.length) return null;
    // Los juegos de tu diario salen un poco más a menudo.
    const mine = diaryIds();
    if (mine.size && Math.random() < 0.2) { const m = list.filter((g) => mine.has(String(g.id)) && !avoid.has('g:' + g.id)); if (m.length) list = m; }
    for (let i = 0; i < 40; i++) { const g = rnd(list); if (!avoid.has('g:' + g.id)) return g; }
    return rnd(list);
  }

  // 1.7.0 (Juanjo): en los sobres no salen repetidas. Busca una carta que no tengas de esa rareza; si ya las tienes
  // todas, de otra rareza. Solo si tienes TODAS las cartas de juegos puede salir una repetida.
  function pickNewGame(r, used) {
    if (!pools) buildPools();
    const order = r === 'leg' ? ['leg', 'rar', 'com'] : r === 'rar' ? ['rar', 'com', 'leg'] : ['com', 'rar', 'leg'];
    const mine = diaryIds();
    for (const rr of order) {
      const list = pools[rr]; if (!list.length) continue;
      const ok = (g) => !S.cards['g:' + g.id] && !used.has('g:' + g.id);
      // Primero a ciegas (rápido con miles de juegos), luego recorriendo la lista entera.
      if (mine.size && Math.random() < 0.2) { const m = list.filter((g) => mine.has(String(g.id)) && ok(g)); if (m.length) return rnd(m); }
      for (let i = 0; i < 40; i++) { const g = rnd(list); if (ok(g)) return g; }
      const free = list.filter(ok); if (free.length) return rnd(free);
    }
    // Ya las tienes todas: puede salir una repetida, pero nunca dos veces la misma en el sobre.
    for (const rr of order) { const f = pools[rr].filter((g) => !used.has('g:' + g.id)); if (f.length) return rnd(f); }
    return null;
  }

  // ---------- El sobre ----------
  const lockedObjects = () => OBJS.filter((o) => !S.cards['o:' + o.id]);
  function rollRarity() { const x = Math.random(); return x < 0.06 ? 'leg' : x < 0.3 ? 'rar' : 'com'; }
  // 1.10.0 (Juanjo): los sobres ya no traen carátulas de juegos. TODAS las cartas son full art con lo que eliges tú:
  // escenas, personajes y arte (cartas\…), avatares y skins, objetos míticos y objetos 3D. Las cartas de juegos que ya
  // tenías siguen en tu álbum.
  function specialPool() {
    return [...scenes.map((x) => ({ k: x.key, r: 'esc' })), ...chars.map((x) => ({ k: x.key, r: 'per' })), ...arts.map((x) => ({ k: x.key, r: 'art' })),
      ...skins.map((x) => ({ k: x.key, r: 'skin' })), ...models3d.map((x) => ({ k: x.key, r: 'v3d' }))]; // 1.11.1: sin objetos míticos
  }
  // 2.13.0 (Juanjo): las animadas son RARAS: no entran en el reparto normal; en algunos sobres (ANIM_P) una de las
  // cinco cartas se cambia por una animada (si quedan nuevas, una nueva).
  const ANIM_P = 0.04; // 2.14.0 (Juanjo): mucho más raras, más o menos 1 de cada 25 sobres
  function addAnim(slots) {
    if (!anims.length || Math.random() >= ANIM_P) return;
    const fresh = anims.filter((x) => !S.cards[x.key]);
    if (!fresh.length && !repeatsOn()) return;
    const a = rnd(fresh.length ? fresh : anims), c = { k: a.key, r: 'gif' };
    if (slots.length >= 5) slots[slots.length - 1] = c; else slots.push(c);
  }
  // 2.14.0: rareza fija de cada carta (de su nombre): cuántas cartas hay de cada rareza…
  const STAR_SHARE = [0.40, 0.25, 0.17, 0.11, 0.07];
  // …y con qué probabilidad sale cada rareza en cada hueco del sobre (las altas, muy poco).
  const STAR_DRAW = [0.62, 0.25, 0.09, 0.03, 0.01];
  const STAR_NAME = ['', 'Bronce', 'Plata', 'Oro', 'Amatista', 'Rubí']; // 2.15.1 (Juanjo): amatista en vez de platino (no se distinguía de la plata)
  const starCache = new Map();
  function starsOf(k) {
    k = String(k || '');
    if (k.startsWith('n:')) return 6;
    if (forcedStars.has(k)) return forcedStars.get(k);
    if (starCache.has(k)) return starCache.get(k);
    const t = nombreFijo(k);
    let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
    let u = (h >>> 0) / 4294967296, st = 1;
    for (let i = 0, acc = 0; i < 5; i++) { acc += STAR_SHARE[i]; if (u < acc) { st = i + 1; break; } st = 5; }
    starCache.set(k, st);
    return st;
  }
  function rollStars() { let x = Math.random(); for (let i = 0; i < 5; i++) { if (x < STAR_DRAW[i]) return i + 1; x -= STAR_DRAW[i]; } return 1; }
  // Cartas de la rareza que ha tocado; si no hay de esa, de la más cercana por debajo (y si no, por encima).
  function ofStars(list, st) {
    for (const t of [st, st - 1, st - 2, st - 3, st - 4, st + 1, st + 2, st + 3, st + 4]) {
      if (t < 1 || t > 5) continue;
      const l = list.filter((x) => starsOf(x.k) === t); if (l.length) return l;
    }
    return list;
  }
  const STAR_SVG = '<svg viewBox="0 0 24 24"><path d="M12 2.2l2.9 6.5 7 .7-5.3 4.7 1.6 6.9L12 17.4 5.8 21l1.6-6.9L2.1 9.4l7-.7z"/></svg>';
  const CROWN_SVG = '<svg viewBox="0 0 24 24"><path d="M3 7.5l4.6 4 4.4-7 4.4 7 4.6-4-1.9 11H4.9z"/><rect x="4.9" y="19.6" width="14.2" height="2"/></svg>';
  const starsHtml = (k) => { const st = starsOf(k); return `<div class="sb-rz sb-rz${st}${window.Theme && Theme.json && Theme.json.cardRarity === 'color' ? '' : ' sb-rzk'}" title="${st === 6 ? 'Animada' : STAR_NAME[st]}">${st === 6 ? CROWN_SVG : STAR_SVG.repeat(st)}</div>`; };
  // 2.15.6 (Juanjo): los avatares y skins van APARTE: más o menos 1 de cada 6-7 sobres trae uno (con su rareza de
  // estrellas, sorteada como la de cualquier hueco) y el resto de huecos son cartas. Antes competían con todas las cartas
  // y casi no salían.
  const SKIN_P = 0.15;
  function addSkin(slots) {
    if (!skins.length || Math.random() >= SKIN_P) return;
    const all = skins.map((x) => ({ k: x.key, r: 'skin' })), st = rollStars();
    const fresh = ofStars(all.filter((x) => !S.cards[x.k]), st);
    if (!fresh.length && !repeatsOn()) return;
    const c = rnd(fresh.length && !(repeatsOn() && Math.random() >= 0.55) ? fresh : ofStars(all, st));
    if (!c) return;
    if (slots.length >= 5) slots[Math.floor(Math.random() * slots.length)] = { ...c }; else slots.push({ ...c });
  }
  function makePack() {
    const all = specialPool().filter((c) => c.r !== 'skin'), used = new Set(), slots = []; // 2.15.6: skins aparte (addSkin)
    if (!all.length) { addSkin(slots); addAnim(slots); return slots; }
    for (let n = 0; n < 5; n++) {
      // Sin repetidas mientras queden nuevas. Se elige primero el tipo al azar, para que los 21 objetos no tapen a tus escenas.
      const st = rollStars(); // 2.14.0: primero la rareza del hueco
      const fresh = ofStars(all.filter((c) => !S.cards[c.k] && !used.has(c.k)), st);
      const byKind = (l) => { const kinds = [...new Set(l.map((x) => x.r))], kind = rnd(kinds); return rnd(l.filter((x) => x.r === kind)); };
      let c = null;
      // 1.11.0 (Juanjo): pueden salir repetidas. Aun así, algo más de la mitad de las veces sale una que no tienes.
      const anyLeft = ofStars(all.filter((x) => !used.has(x.k)), st);
      if (repeatsOn() && anyLeft.length && (!fresh.length || Math.random() >= 0.55)) c = byKind(anyLeft);
      else if (fresh.length) {
        c = byKind(fresh);
      } else {
        const left = ofStars(all.filter((x) => !used.has(x.k)), st); if (!left.length) break;
        c = rnd(left); // ya las tienes todas: sale repetida (X la cambia si aparece alguna nueva)
      }
      used.add(c.k); slots.push({ ...c });
    }
    addSkin(slots);
    addAnim(slots);
    const ORDER = { esc: 0, per: 0, art: 0, skin: 1, obj: 2, v3d: 2, gif: 3 };
    slots.sort((a, b) => starsOf(a.k) - starsOf(b.k) || (ORDER[a.r] || 0) - (ORDER[b.r] || 0)); // 2.14.0: de menos a más rara
    return slots;
  }
  function addCard(c, today) {
    const had = S.cards[c.k];
    S.cards[c.k] = { n: (had ? had.n : 0) + 1, d: had ? had.d : today };
    c.rep = !!had;
  }
  // 1.9.2 (Juanjo): un sobre cada 12 horas, no uno al día, y se pueden juntar hasta 2 sin abrir.
  // S.refAt: desde cuándo se cuentan los sobres que tienes (cada 12 h desde ahí, uno más; abrir uno lo adelanta 12 h).
  // Los datos de antes de la 1.9.2 no lo tienen: se cuenta desde las 00:00 del día del último sobre abierto.
  const PACK_MS = 8 * 3600e3, PACK_MAX = 3; // 2.14.0 (Juanjo): cada 8 horas y hasta 3 (antes 12 h y 2)
  const openedAt = () => (!S.today ? 0 : S.today.at || new Date(S.today.date + 'T00:00:00').getTime() || 0);
  // 1.17.0: sobres de regalo (el reto diario de «Adivina la carátula»). Se suman a los de las 12 h y se abren primero.
  const extra = () => Math.max(0, +S.extra || 0);
  const bank = () => timeBank() + extra();
  function timeBank() {
    const now = Date.now();
    if (!S.refAt) S.refAt = S.today ? openedAt() || now - PACK_MS : now - PACK_MS;
    let n = Math.floor((now - S.refAt) / PACK_MS);
    if (n >= PACK_MAX) { S.refAt = now - PACK_MAX * PACK_MS; n = PACK_MAX; } // con 2 guardados no se sigue contando
    return Math.max(0, n);
  }
  const nextAt = () => S.refAt + (timeBank() + 1) * PACK_MS;
  const packReady = () => bank() > 0;
  // 1.10.0: tras abrir un sobre sus cartas se quedan a la vista hasta que las guardas en el álbum (RB o el botón);
  // luego sale el siguiente sobre o, si no hay, cuándo llega. view(): 'fan' | 'pack' | 'wait'.
  let showFan = false;
  const view = () => (S.today && !S.today.saved && (S.today.cards || []).length ? 'fan' : packReady() ? 'pack' : 'wait');
  const intro = () => view() === 'pack';
  // «a las 07:30» (y «mañana» si ya no es hoy) para el próximo sobre.
  function nextText() {
    const n = new Date(nextAt()), hm = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
    // 2.27.0: si has abierto de más con el móvil, el siguiente puede caer pasado mañana.
    return iso(n) === iso() ? `a las ${hm}` : iso(n) === iso(new Date(Date.now() + 864e5)) ? `mañana a las ${hm}` : `el ${DIAS[n.getDay()]} a las ${hm}`;
  }
  function openPack() {
    const today = iso();
    if (!packReady()) return S.today;
    if (extra()) S.extra = extra() - 1; else { S.refAt += PACK_MS; S.abiertos = (+S.abiertos || 0) + 1; } // abiertos (2.27.0): para el móvil
    const y = new Date(); y.setDate(y.getDate() - 1);
    // La racha sigue siendo de días: el segundo sobre del mismo día no la cambia.
    if (S.last !== today) S.streak = S.last === iso(y) ? (S.streak || 0) + 1 : 1;
    S.last = today; S.packs = (S.packs || 0) + 1;
    const cards = makePack();
    for (const c of cards) addCard(c, today);
    S.today = { date: today, at: Date.now(), num: S.packs, cards, saved: false };
    if (flipOn()) S.today.down = cards.map(() => 1); // 1.11.0: boca abajo hasta que las giras
    save();
    return S.today;
  }
  // X en una repetida: se cambia por otra carta que no tengas, de la misma rareza si se puede.
  function swapCard(i) {
    const t = S.today, c = t && t.cards[i];
    if (!c || !c.rep || c.swapped) return false;
    const used = new Set(t.cards.map((x) => x.k));
    let nc = null;
    if (c.r === 'esc' || c.r === 'per' || c.r === 'art' || c.r === 'v3d' || c.r === 'skin' || c.r === 'gif') { const f = listByR(c.r).filter((s) => !S.cards[s.key] && !used.has(s.key)); if (f.length) nc = { k: rnd(f).key, r: c.r }; }
    if (!nc) { const f = specialPool().filter((x) => !S.cards[x.k] && !used.has(x.k)); if (f.length) nc = { ...rnd(f) }; } // 1.10.0: otra carta tuya, de cualquier tipo
    if (!nc) return false;
    const old = S.cards[c.k]; if (old && old.n > 1) old.n--;
    addCard(nc, iso());
    nc.swapped = true; nc.rep = false;
    t.cards[i] = nc; save();
    return true;
  }
  // 1.10.0: las cartas de juegos ya no salen: cuentan solo las que ya tenías.
  const ownedGames = () => Object.keys(S.cards).filter((k) => k.startsWith('g:') && pools && pools.byId.get(k.slice(2))).length;
  const totalCards = () => { if (!pools) buildPools(); return ownedGames() + scenes.length + chars.length + arts.length + models3d.length + skins.length + anims.length; };
  // Las cartas de imágenes que ya no están en su carpeta (borradas o renombradas) no cuentan.
  const ownedCount = () => Object.keys(S.cards).filter((k) => !k.startsWith('o:') && (!/^[epavkn]:/.test(k) || sceneByKey(k))).length;
  const objCount = () => OBJS.filter((o) => S.cards['o:' + o.id]).length;

  // ---------- Cartas (HTML) ----------
  const RN = { com: 'Común', rar: 'Rara', leg: 'Legendaria', esc: 'Escena', per: 'Personaje', art: 'Arte', obj: 'Objeto mítico', v3d: 'Objeto 3D', skin: 'Skin', gif: 'Animada' };
  function curioLine(g) {
    for (const c of window.RELICARIO_CURIOSIDADES || []) if ((c.titles || []).some((t) => normT(t) === normT(g.title)) && c.items && c.items[0]) return c.items[0][1];
    return [g.developer, g.genre].filter(Boolean).join(' · ');
  }
  function cardInfo(c) {
    if (c.k.startsWith('g:')) {
      const g = gameById().get(c.k.slice(2)); if (!g) return null;
      const [n, tot] = (numbers && numbers.get(String(g.id))) || [0, 0];
      return { kind: c.r === 'leg' ? 'full' : 'norm', g, title: nice(g.title), img: g.cover, sub: `${platName(g.platform)}${g.year ? ' · ' + g.year : ''}`,
        num: `${platShort(g.platform)} · ${String(n).padStart(3, '0')}/${tot}`, line: curioLine(g) };
    }
    if (c.k.startsWith('e:') || c.k.startsWith('p:') || c.k.startsWith('a:')) {
      const s = sceneByKey(c.k); if (!s) return null;
      const list = listOf(c.k), i = list.indexOf(s) + 1, kind = c.k.startsWith('p:') ? 'per' : c.k.startsWith('a:') ? 'art' : 'esc';
      const g = gameOfSpecial(s);
      return { kind, s, g, title: s.title, img: s.url, sub: g ? nice(g.title).replace(/^.*: /, '') : s.game, num: `${{ per: 'P', art: 'A', esc: 'E' }[kind]} · ${String(i).padStart(2, '0')}/${list.length}` };
    }
    if (c.k.startsWith('n:')) {
      const s = sceneByKey(c.k); if (!s) return null;
      const g = gameOfSpecial(s), i = anims.indexOf(s) + 1;
      return { kind: 'gif', s, g, title: s.title, img: s.url, sub: g ? nice(g.title).replace(/^.*: /, '') : s.game, num: `N · ${String(i).padStart(2, '0')}/${anims.length}` };
    }
    if (c.k.startsWith('k:')) {
      const s = sceneByKey(c.k); if (!s) return null;
      const i = skins.indexOf(s) + 1;
      return { kind: 'skin', s, title: s.title, img: s.url, sub: s.game ? `${s.who} · ${s.game}` : s.who, num: `S · ${String(i).padStart(2, '0')}/${skins.length}` };
    }
    if (c.k.startsWith('v:')) {
      const s = sceneByKey(c.k); if (!s) return null;
      const g = gameOfSpecial(s), i = models3d.indexOf(s) + 1;
      return { kind: 'v3d', s, g, title: s.title, img: thumb3d(s), sub: g ? nice(g.title).replace(/^.*: /, '') : s.game, num: `3D · ${String(i).padStart(2, '0')}/${models3d.length}` };
    }
    const o = objById(c.k.slice(2)); if (!o) return null;
    return { kind: 'obj', o, title: o.name, sub: o.saga, num: `${o.saga}` };
  }
  // 2.13.0: las cartas animadas pueden ser GIF o vídeo corto (.mp4/.webm), siempre en bucle y sin sonido.
  const isVid = (s) => !!s && /\.(mp4|webm|m4v)$/i.test(s.name || '');
  const animMedia = (s, url) => (isVid(s) ? `<video src="${esc(url)}" autoplay muted loop playsinline disablepictureinpicture></video>` : `<img src="${esc(url)}" alt="" loading="lazy">`);
  // 2.14.0 (Juanjo): el filo de cada carta especial lleva el color liso de su rareza.
  function cardHtml(c, attrs = '') {
    const h = cardHtml0(c, attrs), k = String(c.k);
    if (!h || k.startsWith('g:') || k.startsWith('o:')) return h;
    const st = starsOf(k), fx = foilOf(k, st);
    let out = h.replace('class="sb-card ', `class="sb-card sb-rzb sb-rzb${st}${fx ? ` sb-fl sb-fl-${fx}` : ''} `);
    if (fx) out = out.replace(/(<div class="sb-fim">[\s\S]*?)(<\/div><div class="sb-holo">)/, '$1<i class="sb-flc"></i><i class="sb-flb"></i><i class="sb-fla"></i>$2');
    return out;
  }
  // 2.15.13 (Juanjo): acabado especial de las cartas raras (foils.css). Le toca uno de los 3 de su rareza al azar,
  // pero siempre el mismo para la misma carta (sale de su nombre). Se apaga en Editor de tema → «Cartas: acabados especiales».
  const FOILS = { 3: ['oroA', 'oroB', 'oroC'], 4: ['amaA', 'amaB', 'amaC'], 5: ['rubA', 'rubB', 'rubC'] };
  function foilOf(k, st) {
    if (!FOILS[st] || (window.Theme && Theme.json && Theme.json.cardFoils === false)) return '';
    k = nombreFijo(k);
    let h = 5381; for (let i = 0; i < k.length; i++) h = (Math.imul(h, 33) ^ k.charCodeAt(i)) >>> 0;
    // 2.16.2 (Juanjo): solo 1 de cada 4 cartas raras lleva acabado; las demás, el brillo de siempre.
    const h3 = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    if (h3 % 100 >= FOIL_P) return '';
    // 2.16.2 (Juanjo): acabados especiales, más raros: más o menos 1 de cada 8 de las que llevan acabado.
    const h2 = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    if (h2 % 100 < FOIL_SPECIAL_P) return FOIL_SPECIAL[(h2 >>> 8) % FOIL_SPECIAL.length];
    return FOILS[st][h % 3];
  }
  const FOIL_SPECIAL = ['kin', 'vid', 'aur', 'cau', 'pix', 'crt', 'top', 'esc'], FOIL_SPECIAL_P = 12, FOIL_P = 25;
  function cardHtml0(c, attrs = '') {
    const x = cardInfo(c); if (!x) return '';
    const r = c.r;
    if (x.kind === 'norm') return `<div class="sb-card sb-${r}" ${attrs}><div class="sb-in">
        <div class="sb-hd"><span>${esc(x.title)}</span><i class="sb-gem"></i></div>
        <div class="sb-art"><img class="sb-blur" src="${esc(x.img)}" alt=""><img class="sb-cov" src="${esc(x.img)}" alt="" loading="lazy"></div>
        <div class="sb-meta">${esc(x.sub)}</div><div class="sb-line">${esc(x.line)}</div>
        <div class="sb-ft"><span>${esc(x.num)}</span><b>${RN[r].toUpperCase()}</b></div></div></div>`;
    if (x.kind === 'full' || x.kind === 'esc' || x.kind === 'per' || x.kind === 'art') return `<div class="sb-card sb-${x.kind === 'full' ? 'leg' : x.kind === 'art' ? 'artc' : x.kind} sb-fa" ${attrs}>
        <div class="sb-fim"><img src="${esc(x.img)}" alt="" loading="lazy"></div><div class="sb-holo"></div><div class="sb-fgr"></div>
        <div class="sb-rb">${x.kind === 'esc' ? '✦ ESCENA' : x.kind === 'per' ? '✦ PERSONAJE' : x.kind === 'art' ? '✦ ARTE' : '◆ LEGENDARIA'}</div>${x.kind === 'full' ? '' : starsHtml(c.k)}
        <div class="sb-ftx"><div class="sb-ft-t">${esc(x.title)}</div><div class="sb-ft-m"><span>${esc(x.sub)}</span><span>${esc(x.num.replace(/^[A-Z0-9]+ · /, ''))}</span></div></div></div>`;
    // 2.13.0: carta animada, full art con el GIF moviéndose (recortado a 5:7) y un filo irisado que gira.
    if (x.kind === 'gif') return `<div class="sb-card sb-gifc sb-fa" ${attrs}><div class="sb-gifring"></div>
        <div class="sb-fim">${animMedia(x.s, x.img)}</div><div class="sb-holo"></div><div class="sb-fgr"></div>
        <div class="sb-rb">▶ ANIMADA</div>${starsHtml(c.k)}
        <div class="sb-ftx"><div class="sb-ft-t">${esc(x.title)}</div><div class="sb-ft-m"><span>${esc(x.sub)}</span><span>${esc(x.num.replace(/^N · /, ''))}</span></div></div></div>`;
    // 2.15.3 (Juanjo): las estrellas van colgadas del borde de abajo del cuadrito (antes pisaban «✦ SKIN»).
    // 2.3.1 (Juanjo): avatares y skins salen en un cuadrito más pequeño, sin marco de carta ni fondo difuminado.
    if (x.kind === 'skin') return `<div class="sb-card sb-skin sb-avc${x.s.isAvatar ? '' : ' sb-avc-skin'}" ${attrs}>
        <div class="sb-avk">${x.s.isAvatar ? '✦ AVATAR' : '✦ SKIN'}</div><div class="sb-avfr"><div class="sb-avimg"><img src="${esc(x.img)}" alt="" loading="lazy"></div>${starsHtml(c.k)}</div>
        <div class="sb-avn">${esc(x.title)}</div><div class="sb-avg">${esc(x.s.isAvatar ? x.s.game || '' : x.s.who || '')}</div></div>`;
    if (x.kind === 'v3d') return `<div class="sb-card sb-obj sb-v3d sb-fa" data-v3d="${esc(x.s.name)}" ${attrs}><div class="sb-oglow"></div><div class="sb-osvg sb-v3dimg">${x.img ? `<img src="${esc(x.img)}" alt="">` : '<b>3D</b>'}</div>
        <div class="sb-rb">✦ OBJETO 3D</div>${starsHtml(c.k)}
        <div class="sb-ftx"><div class="sb-ft-t">${esc(x.title)}</div><div class="sb-ft-m"><span>${esc(x.sub)}</span><span>${esc(x.num.replace(/^3D · /, ''))}</span></div></div></div>`;
    return `<div class="sb-card sb-obj sb-fa" ${attrs}><div class="sb-oglow"></div><div class="sb-osvg">${svgOf(x.o.id)}</div>
        <div class="sb-rb">✦ OBJETO MÍTICO</div>
        <div class="sb-ftx"><div class="sb-ft-t">${esc(x.title)}</div><div class="sb-ft-m"><span>${esc(x.o.saga)}</span><span>${x.o.year || ''}</span></div></div></div>`;
  }

  // 1.6.2: la carátula llena la ventana de arte cuando su forma casi encaja (se recorta poco);
  // si no, se ve entera sobre un fondo hecho con ella misma.
  function fitCovers(root) {
    root.querySelectorAll('.sb-art .sb-cov').forEach((img) => {
      const fit = () => {
        const box = img.parentElement, bw = box.offsetWidth, bh = box.offsetHeight;
        if (!img.naturalWidth || !bw || !bh) return;
        const r = (img.naturalWidth / img.naturalHeight) / (bw / bh);
        box.classList.toggle('sb-fill', r > 0.8 && r < 1.25);
      };
      if (img.complete) fit(); else img.addEventListener('load', fit, { once: true });
    });
  }

  // ---------- Pantalla: el sobre del día ----------
  let packEl = null, fanFocus = -1;
  // 1.7.0 (Juanjo): sobre de aluminio como los de verdad (bordes sellados, arrugas, brillo que sigue la inclinación)
  // que se abre rasgando la tira de arriba. Editor de tema → «Sobres: sobre de aluminio» y «Sobres: abrir rasgando».
  const foilOn = () => !(window.Theme && Theme.json && Theme.json.packFoil === false);
  // 1.9.3: de fondo, tus carátulas desenfocadas moviéndose despacio (y rayos si los activas). 1.10.4: Juanjo quitó los
  // rayos (no le encantan): de serie, solo collage. Editor de tema → Animaciones → Sobres: fondo.
  const bgMode = () => (window.Theme && Theme.json && Theme.json.packBg) || 'collage';
  let collageCovers = null;
  function collage() {
    if (collageCovers) return collageCovers;
    if (!pools) buildPools();
    const mine = Object.keys(S.cards).filter((k) => k.startsWith('g:')).map((k) => pools.byId.get(k.slice(2))).filter((g) => g && g.cover).map((g) => g.cover);
    const all = [...pools.byId.values()].filter((g) => g.cover).map((g) => g.cover);
    const list = mine.slice().sort(() => Math.random() - 0.5);
    while (list.length < 50 && all.length) list.push(all[Math.floor(Math.random() * all.length)]);
    collageCovers = list.slice(0, 50);
    return collageCovers;
  }
  function paintBg(el, where, gold) {
    const mode = bgMode();
    el.querySelectorAll(':scope > .sb-fx').forEach((n) => n.remove());
    if (mode === 'no') return;
    const cv = mode === 'rayos' ? [] : collage();
    const html = `<div class="sb-fx sb-fx-${where}${gold ? ' sb-fx-gold' : ''}${mode === 'collage' ? ' sb-fx-norays' : ''}${mode === 'rayos' ? ' sb-fx-nocol' : ''}">
      ${cv.length ? `<div class="sb-fx-col">${cv.map((c, i) => `<img src="${esc(c)}" alt="" style="--r:${(i * 37) % 11 - 5}deg">`).join('')}</div><div class="sb-fx-sh"></div>` : ''}
      ${mode !== 'collage' ? '<div class="sb-fx-glow"></div><div class="sb-fx-ray"></div>' : ''}</div>`;
    const d = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body.firstElementChild;
    el.prepend(d);
  }
  const tearOn = () => foilOn() && !(window.Theme && Theme.json && Theme.json.packTear === false);
  function packSvgHtml(num, date) {
    const d = new Date();
    const inner = `<div class="sb-seal">relicario</div><div class="sb-psub">SOBRE · Nº ${num}</div>
      <div class="sb-ang"></div><div class="sb-pfoot">5 CARTAS<span>${d.getDate()} · ${MES_L[d.getMonth()].slice(0, 3).toUpperCase()} · ${d.getFullYear()}</span></div>`;
    if (!foilOn()) return `<div class="sb-pack">${inner}</div>`;
    return `<div class="sb-foilwrap"><div class="sb-pack sb-foil"><div class="sb-wrinkle"></div>${inner}<div class="sb-crimp sb-crimp-bot"></div><div class="sb-shine"></div><div class="sb-slit"></div></div>
      <div class="sb-cap"><div class="sb-crimp"></div><div class="sb-shine"></div></div>${tearOn() ? '<div class="sb-cutline"><i></i><b></b><em>✂</em></div>' : ''}</div>`;
  }
  function paintPack(el, anim) {
    packEl = el; el.classList.add('sb-screen'); el.classList.remove('sb-saving'); cutState = null;
    const v = view();
    if (v === 'pack' || v === 'wait') {
      const d = new Date(), left = bank(), wait = v === 'wait';
      put(el, `<div class="sb-intro">
        <div class="hero-kicker sb-kick">${wait ? 'Cartas guardadas en tu álbum' : `Sobre nº ${(S.packs || 0) + 1} · ${DIAS[d.getDay()]} ${d.getDate()} de ${MES_L[d.getMonth()]}`}</div>
        <h1 class="hero-title sb-big">${wait ? 'Sin sobres<br>por ahora' : `Tu sobre<br>${d.getHours() < 14 ? 'de la mañana' : d.getHours() < 21 ? 'de la tarde' : 'de la noche'}`}</h1>
        <p class="sb-p">${wait ? `El siguiente llega ${nextText()}. Mientras, mira tu álbum con Y.` : `5 cartas full art con tu arte: tus <b class="sb-c-esc">escenas</b>, <b class="sb-c-per">personajes</b> y <b class="sb-c-art">arte</b>, <b class="sb-c-skin">avatares y skins</b>${models3d.length ? ' y <b class="sb-c-obj">objetos 3D</b> para tu vitrina' : ''}.${foilOn() && tearOn() ? ' <b>Córtalo por arriba</b> de izquierda a derecha (▶ o arrastrando con el ratón), o pulsa A.' : ''}`}</p>
        <div class="sb-stats">${stat('Colección', `${ownedCount().toLocaleString('es')}<small> / ${totalCards().toLocaleString('es')}</small>`)}${stat('Racha', `${S.last === iso(new Date(Date.now() - 864e5)) ? S.streak : 0}<small> días</small>`)}${stat('Sobres', `${left}<small> / ${PACK_MAX}</small>`)}</div>
        ${wait ? '' : `<p class="sb-p sb-left">${left >= PACK_MAX ? `Tienes ${PACK_MAX} sobres guardados: es el máximo. Abre uno para que vuelva a contar.` : `Uno nuevo cada 8 horas (puedes juntar ${PACK_MAX}). El siguiente, ${nextText()}.`}</p>`}</div>
        <div class="sb-packwrap${wait ? ' sb-wait' : ''}"><div class="sb-pglow"></div><button type="button" class="sb-packbtn" data-nav>${packSvgHtml(wait ? S.packs || 0 : (S.packs || 0) + 1)}</button></div>`);
      paintBg(el, 'pack', false);
      const b = el.querySelector('.sb-packbtn');
      b.onclick = () => { if (!wait && !(cutState && cutState.done)) doOpen(); else if (wait) B.toast(`El siguiente sobre llega ${nextText()}`); };
      if (!wait) wireCut(b);
      setTimeout(() => B.focus(b));
      return;
    }
    const t = S.today;
    put(el, `<div class="sb-top"><div class="hero-kicker sb-kick" id="sb-kick"></div><h1 class="sb-name" id="sb-name"></h1></div>
      <div class="sb-fan${anim ? ' sb-anim' : ''}">${t.cards.map((c, i) => {
        const n = t.cards.length, mid = (n - 1) / 2, d = i - mid;
        const down = isDown(i);
        const tag = down ? '' : tagHtml(c);
        const card = down ? cardHtml(c).replace(/<\/div>\s*$/, backHtml() + '</div>') : cardHtml(c);
        return `<div class="sb-slot${down ? ' sb-down' + (isGold(c) ? ' sb-down-gold' : '') : ''}" style="--d:${d};--ad:${Math.abs(d)};--i:${i}" data-nav data-i="${i}">${card}${tag}</div>`;
      }).join('')}</div>
      <div class="sb-next">${nextLine()}</div>
      <button type="button" class="museo-chip sb-another sb-savebtn" data-nav data-act="save">${saveLabel()}</button>
      <div class="sb-albumdock" aria-hidden="true"><span>📒</span><b>Mi álbum</b></div>`);
    paintBg(el, 'fan', t.cards.some((c) => c.r === 'leg' || c.r === 'obj' || c.r === 'v3d'));
    const saveB = el.querySelector('[data-act="save"]');
    if (saveB) saveB.onclick = () => saveCards();
    fitCovers(el);
    el.querySelectorAll('.sb-slot').forEach((s) => {
      s.addEventListener('bs-focus', () => { fanFocus = +s.dataset.i; title(); setTimeout(() => B.hints()); }); // 2.19.3: con el ratón también cambia «X Ver en 3D»
      s.onclick = () => { if (hero) { endHero(); return; } const i = +s.dataset.i; if (isDown(i)) flipCard(i); else openCard(t.cards[i]); };
    });
    const firstDown = t.cards.findIndex((c, j) => isDown(j));
    const best = firstDown >= 0 ? firstDown : t.cards.reduce((bi, c, i, a) => (c.r === 'leg' || ((c.r === 'obj' || c.r === 'v3d') && a[bi].r !== 'leg') ? i : bi), Math.floor((t.cards.length - 1) / 2));
    const i = fanFocus >= 0 && fanFocus < t.cards.length ? fanFocus : best;
    setTimeout(() => B.focus(el.querySelector(`.sb-slot[data-i="${i}"]`)), anim ? 50 : 0);
  }
  function title() {
    const t = S.today, c = t && t.cards[fanFocus]; if (!c || !packEl) return;
    const x = cardInfo(c) || {};
    const k = packEl.querySelector('#sb-kick'), n = packEl.querySelector('#sb-name');
    if (isDown(fanFocus)) { // 1.11.0: aún boca abajo
      if (k) { k.textContent = `Sobre nº ${t.num}`; k.className = 'hero-kicker sb-kick'; }
      if (n) n.textContent = 'Gira tus cartas';
      B.hints(); return;
    }
    if (k) { k.textContent = (c.r === 'leg' ? '¡Legendaria!' : c.r === 'obj' ? '¡Objeto mítico!' : c.r === 'v3d' ? '¡Objeto 3D para tu vitrina!' : (c.r === 'skin' && (cardInfo(c) || {}).s && cardInfo(c).s.isAvatar ? 'Avatar' : RN[c.r])) + (c.rep ? ' · repetida' : ''); k.className = `hero-kicker sb-kick sb-k-${c.r}`; }
    if (n) n.textContent = c.k.startsWith('g:') && x.g ? nice(x.g.title) : x.title || '';
    B.hints();
  }
  // ---------- 1.11.0: cartas boca abajo que se giran una a una ----------
  const isDown = (i) => !!(S.today && S.today.down && S.today.down[i] && !S.today.saved);
  const anyDown = () => !!(S.today && !S.today.saved && (S.today.cards || []).some((c, i) => isDown(i)));
  const isGold = (c) => c && (c.r === 'obj' || c.r === 'v3d' || c.r === 'leg' || c.r === 'gif' || (!String(c.k).startsWith('g:') && starsOf(c.k) >= 4)); // 2.14.0: también amatista y rubí
  // 2.9.0 (Juanjo): dorso de seda azul y negra (su imagen) con el logo grande en blanco sobre un anillo negro.
  const backHtml = () => '<div class="sb-back"><i class="sb-back-logo"><b></b></i><i class="sb-back-satin"></i></div>';
  // Debajo de la carta: «¡Nueva!» (letra de título, dorado) o «×2 repetida». Con el cartel desactivado, las etiquetas de antes.
  function tagHtml(c) {
    if (c.swapped) return '<div class="sb-tag sb-new">CAMBIADA</div>';
    const n = Math.max(2, (S.cards[c.k] && S.cards[c.k].n) || 2);
    if (!newTagOn()) return c.rep ? `<div class="sb-tag sb-rep">REPETIDA${repeatsOn() ? ` · ×${n}` : ' · X para cambiarla'}</div>` : '<div class="sb-tag sb-new">NUEVA</div>';
    return c.rep ? `<div class="sb-nt sb-nt-rep">×${n}<small>repetida</small></div>` : '<div class="sb-nt sb-nt-new">¡Nueva!</div>';
  }
  function nextLine() {
    const t = S.today; if (!t) return '';
    if (anyDown()) {
      const left = t.cards.filter((c, i) => isDown(i)), gold = left.some(isGold);
      return `Quedan ${left.length} por girar${gold ? ' · <b class="sb-gold-txt">una desprende luz dorada</b>' : ''}`;
    }
    const nw = t.cards.filter((c) => !c.rep).length, rp = t.cards.length - nw;
    const head = newTagOn() && flipOn() ? `<b class="sb-gold-txt">${nw} ${nw === 1 ? 'nueva' : 'nuevas'}</b>${rp ? ` · ${rp} ${rp === 1 ? 'repetida' : 'repetidas'}` : ''} · ` : '';
    return `${head}Sobre nº ${t.num} · ${packReady() ? `Te ${bank() > 1 ? `quedan ${bank()} sobres` : 'queda otro sobre'}` : `El próximo, ${nextText()}`}${S.streak > 1 ? ` · Racha de ${S.streak} días` : ''}`;
  }
  const saveLabel = () => (anyDown() ? '✦ Girar todas' : `📒 Guardar en el álbum${packReady() ? ' y abrir el siguiente' : ''}`);
  function refreshFanInfo() {
    if (!packEl) return;
    const n = packEl.querySelector('.sb-next'); if (n) put(n, nextLine());
    const b = packEl.querySelector('.sb-savebtn'); if (b) b.textContent = saveLabel();
  }
  const reduceMotion = () => document.documentElement.classList.contains('reduce-motion');
  let hero = null; // { slot, timer } mientras una carta dorada está en grande en el centro
  function endHero() {
    if (!hero) return false;
    clearTimeout(hero.timer);
    hero.slot.classList.remove('sb-hero');
    if (packEl) { packEl.classList.remove('sb-heroing'); const cap = packEl.querySelector('.sb-herocap'); if (cap) cap.remove(); }
    hero = null; B.hints();
    return true;
  }
  function showHero(slot, c) {
    if (!packEl || reduceMotion()) return;
    endHero();
    const x = cardInfo(c) || {};
    const cap = document.createElement('div'); cap.className = 'sb-herocap';
    const k = document.createElement('div'); k.className = `hero-kicker sb-kick sb-k-${c.r}`;
    const st = String(c.k).startsWith('g:') ? 0 : starsOf(c.k);
    k.textContent = (c.r === 'obj' ? '¡Objeto mítico!' : c.r === 'gif' ? '¡Carta animada!' : st >= 3 ? `¡${STAR_NAME[st]}!` : c.r === 'v3d' ? '¡Objeto 3D para tu vitrina!' : '¡Legendaria!') + (x.sub ? ' · ' + x.sub : '');
    const h = document.createElement('h1'); h.textContent = x.title || '';
    cap.append(k, h); packEl.appendChild(cap);
    packEl.classList.add('sb-heroing'); slot.classList.add('sb-hero');
    hero = { slot, timer: setTimeout(endHero, 1700) };
    B.hints();
  }
  // Gira una carta: media vuelta, se cambia el dorso por la cara y termina de girar con un destello.
  // 2.14.0 (Juanjo): animación según la rareza. Plata en adelante: el dorso tiembla un instante antes de girar (más
  // cuanto más rara) y al girar hay un destello liso de su color. Oro en adelante: la pantalla se oscurece y la carta sube
  // al centro. Rubí y animada: además un acorde y unas pocas chispas lisas del color.
  const RZ_COL = ['', '#b8733f', '#9aa3b2', '#e3b341', '#9b5de5', '#d2414f', '#8fd3ff'];
  const starsOfCard = (c) => (c && !String(c.k).startsWith('g:') && !String(c.k).startsWith('o:') ? starsOf(c.k) : 0);
  function rareFx(slot, card, st) {
    if (st < 2 || !card) return;
    const fl = document.createElement('div'); fl.className = 'sb-rzfl'; fl.style.setProperty('--rzc', RZ_COL[st]); fl.style.setProperty('--rzo', String(Math.min(0.85, 0.25 + st * 0.11)));
    card.appendChild(fl); setTimeout(() => fl.remove(), 900);
    if (st < 5) return;
    B.play('rare');
    const sp = document.createElement('div'); sp.className = 'sb-sparks';
    for (let n = 0; n < 14; n++) {
      const a = (n / 14) * Math.PI * 2 + Math.random() * 0.3, d = 9 + Math.random() * 6;
      const i = document.createElement('i'); i.style.setProperty('--rzc', RZ_COL[st]);
      i.style.setProperty('--dx', `calc(${(Math.cos(a) * d).toFixed(2)} * var(--vw))`); i.style.setProperty('--dy', `calc(${(Math.sin(a) * d * 1.2).toFixed(2)} * var(--vw))`);
      i.style.animationDelay = (Math.random() * 0.12).toFixed(2) + 's'; sp.appendChild(i);
    }
    slot.appendChild(sp); setTimeout(() => sp.remove(), 1500);
  }
  function flipCard(i, quick) {
    const t = S.today; if (!isDown(i) || !packEl) return;
    const slot0 = packEl.querySelector(`.sb-slot[data-i="${i}"]`), card0 = slot0 && slot0.querySelector('.sb-card'), st0 = starsOfCard(t.cards[i]);
    // Plata en adelante: el dorso tiembla antes de girar (no al girar todas de golpe)
    if (!quick && st0 >= 2 && card0 && card0.animate && !reduceMotion() && !slot0.dataset.shook) {
      slot0.dataset.shook = '1';
      const amp = 0.25 + st0 * 0.18, dur = 200 + st0 * 70;
      card0.animate([0, 1, -1, 1, -1, 0.6, -0.6, 0].map((k) => ({ transform: `translateX(calc(${(k * amp).toFixed(2)} * var(--vw))) rotate(${(k * amp * 1.6).toFixed(2)}deg)` })), { duration: dur, easing: 'ease-in-out' })
        .finished.then(() => { delete slot0.dataset.shook; doFlip(i, quick); }).catch(() => doFlip(i, quick));
      return;
    }
    doFlip(i, quick);
  }
  function doFlip(i, quick) {
    const t = S.today; if (!isDown(i) || !packEl) return;
    t.down[i] = 0; save();
    const slot = packEl.querySelector(`.sb-slot[data-i="${i}"]`); if (!slot) return;
    const card = slot.querySelector('.sb-card'), c = t.cards[i], st = starsOfCard(c);
    B.play(isGold(c) || st >= 3 ? 'accept' : 'move');
    if (window.RelicarioVibra && (isGold(c) || st >= 3)) RelicarioVibra('dorada');
    const reveal = () => {
      const back = slot.querySelector('.sb-back'); if (back) back.remove();
      // 1.12.1: sb-turned evita que vuelva a arrancar la animación de reparto (sb-flip), que la dejaba en negro y la escondía un momento.
      slot.classList.add('sb-turned'); slot.classList.remove('sb-down', 'sb-down-gold');
      const old = slot.querySelector('.sb-nt, .sb-tag'); if (old) old.remove();
      const d = new DOMParser().parseFromString(`<body>${tagHtml(c)}</body>`, 'text/html').body.firstElementChild;
      if (d) { d.classList.add('sb-nt-in'); slot.appendChild(d); }
      card.classList.add('sb-justflip'); setTimeout(() => card.classList.remove('sb-justflip'), 900);
      if (fanFocus === i) title();
      refreshFanInfo(); B.hints();
    };
    if (reduceMotion() || !card || !card.animate) { reveal(); return; }
    // 1.12.1: la primera media vuelta se queda de canto (fill) hasta que empieza la segunda, sin un fotograma de vuelta a 0°.
    const half = card.animate([{ transform: 'perspective(calc(60 * var(--vw))) rotateY(0deg)' }, { transform: 'perspective(calc(60 * var(--vw))) rotateY(90deg)' }], { duration: quick ? 130 : 170, easing: 'ease-in', fill: 'forwards' });
    half.finished
      .then(() => {
        reveal();
        card.animate([{ transform: 'perspective(calc(60 * var(--vw))) rotateY(-90deg)', filter: 'brightness(1.25)' }, { transform: 'perspective(calc(60 * var(--vw))) rotateY(0deg)', filter: 'brightness(1)' }], { duration: quick ? 180 : 240, easing: 'ease-out' });
        half.cancel();
        if (!quick) rareFx(slot, card, st);
        if (!quick && (isGold(c) || st >= 3) && B.screen === 'sobres') setTimeout(() => { if (B.screen === 'sobres' && packEl && packEl.contains(slot)) showHero(slot, c); }, 260);
      }).catch(() => reveal());
  }
  // X (o el botón): gira las que queden, una detrás de otra. then: lo que se hace al terminar (p. ej. guardar).
  function flipAll(then) {
    endHero();
    const idx = (S.today ? S.today.cards : []).map((c, i) => i).filter(isDown);
    const step = reduceMotion() ? 0 : 160;
    idx.forEach((i, n) => setTimeout(() => { if (B.screen === 'sobres') flipCard(i, true); }, n * step));
    if (then) setTimeout(() => { if (B.screen === 'sobres') then(); }, idx.length * step + (step ? 650 : 0));
  }
  const stat = (k, v) => `<div class="sb-stat"><small>${k}</small><b>${v}</b></div>`;
  // ---------- 1.10.0: cortar el sobre por arriba, de izquierda a derecha (como en Pokémon TCG Pocket) ----------
  // Con el ratón: arrastra por la tira de arriba. Con mando: mantén ▶ (o el stick). A lo corta de un tirón.
  let cutState = null; // { p: 0..1, auto }
  function setCut(b, p) {
    const w = b.querySelector('.sb-foilwrap'); if (!w) return;
    const prev = cutState ? cutState.p : 0;
    p = Math.max(prev, Math.min(1, p));
    cutState = { ...(cutState || {}), p };
    w.style.setProperty('--cut', p.toFixed(3));
    w.classList.toggle('sb-cutting', p > 0);
    if (Math.floor(p * 6) > Math.floor(prev * 6)) B.play('move'); // un «ris» cada trocito
    if (p >= 1 && !cutState.done) { cutState.done = true; setTimeout(() => doOpen(true), 120); }
  }
  function wireCut(b) {
    cutState = null;
    if (!(foilOn() && tearOn()) || document.documentElement.classList.contains('reduce-motion')) return;
    const w = b.querySelector('.sb-foilwrap'); if (!w) return;
    let drag = false, dragged = false;
    const at = (e) => { const r = w.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
    w.addEventListener('pointerdown', (e) => { const r = w.getBoundingClientRect(); if (e.clientY - r.top < r.height * 0.3) { drag = true; e.preventDefault(); w.setPointerCapture(e.pointerId); } });
    w.addEventListener('pointermove', (e) => { if (drag) { dragged = true; setCut(b, at(e)); } });
    w.addEventListener('pointerup', () => { drag = false; });
    // El clic que llega al soltar después de arrastrar no cuenta (si no, terminaría de cortar solo).
    b.addEventListener('click', (e) => { if (dragged) { dragged = false; e.stopImmediatePropagation(); } }, true);
  }
  function autoCut(b) {
    const t0 = performance.now(), from = cutState ? cutState.p : 0;
    const step = (t) => { if (B.screen !== 'sobres' || (cutState && cutState.done)) return; const k = Math.min(1, (t - t0) / 520); setCut(b, from + (1 - from) * (1 - Math.pow(1 - k, 2))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  // Guardar las cartas: vuelan al álbum y sale el siguiente sobre (o cuándo llega).
  function saveCards() {
    const t = S.today; if (!t || t.saved || !packEl) return;
    endHero();
    if (anyDown()) { flipAll(); return; } // 1.11.0: el botón primero las gira todas
    const fan = packEl.querySelector('.sb-fan');
    t.saved = true; save(); B.play('accept');
    const reduce = document.documentElement.classList.contains('reduce-motion');
    const done = () => { if (B.screen !== 'sobres') return; showFan = false; fanFocus = -1; paintPack(packEl, false); B.hints(); if (packReady()) B.toast('Cartas guardadas · ¡Otro sobre!'); };
    if (!fan || reduce) { done(); return; }
    packEl.classList.add('sb-saving');
    setTimeout(done, 1250);
  }
  function doOpen(cut) {
    if (!packReady()) return;
    if (!cut && !(cutState && cutState.done)) {
      const bb = packEl && packEl.querySelector('.sb-packbtn');
      if (bb && foilOn() && tearOn() && bb.querySelector('.sb-foilwrap') && !document.documentElement.classList.contains('reduce-motion')) { autoCut(bb); return; }
    }
    if (!pools) buildPools();
    if (!specialPool().length) { B.toast('Pon tus imágenes en Relicario-datos\\cartas (escenas, personajes o arte) para que salgan cartas'); return; }
    const b = packEl && packEl.querySelector('.sb-packbtn');
    const reduce = document.documentElement.classList.contains('reduce-motion');
    openPack(); fanFocus = -1; showFan = true;
    B.play('accept');
    if (b && !reduce && tearOn() && b.querySelector('.sb-foilwrap')) {
      // Se rasga la tira de arriba, sale un poco de luz por el corte y el sobre baja para dejar salir las cartas.
      b.classList.add('sb-tearing', 'sb-cutdone'); B.play('move'); if (window.RelicarioVibra) RelicarioVibra('sobre');
      setTimeout(() => { if (B.screen === 'sobres') b.classList.add('sb-tear-down'); }, 950);
      setTimeout(() => { if (B.screen === 'sobres') paintPack(packEl, true); }, 1500);
    } else if (b && !reduce) { b.classList.add('sb-tear'); setTimeout(() => { if (B.screen === 'sobres') paintPack(packEl, true); }, 650); }
    else paintPack(packEl, !reduce);
  }
  function openCard(c) {
    if (!c) return;
    if (c.k.startsWith('g:')) { const g = gameById().get(c.k.slice(2)); if (g) B.openGame(g); return; }
    if (c.k.startsWith('o:')) { const o = objById(c.k.slice(2)); if (o) showObject(o); return; }
    if (c.k.startsWith('v:')) { if (window.RelicarioVitrina) window.RelicarioVitrina.open(c.k.slice(2)); return; } // 1.7.1: a la Vitrina, con el modelo ya desbloqueado
    const s = sceneByKey(c.k); if (s) showScene(s);
  }
  function overlay(cls, html) {
    closeScene();
    const d = document.createElement('div'); d.className = 'sb-scene ' + cls; d.id = 'sb-scene';
    put(d, html); d.onclick = () => { if (Date.now() - drag3dEnd < 250) return; closeScene(); }; document.body.appendChild(d); // 2.19.3: soltar tras arrastrar no la cierra
    B.hints();
  }
  let sceneGame = null; // juego de la carta especial abierta en grande (A abre su ficha)
  let sceneSkin = null; // 1.9.0: skin abierta en grande (A te la pones)
  function showSkin(s) {
    overlay('sb-scene-skin', `<img src="${esc(s.url)}" alt=""><div class="sb-scene-tx"><div class="hero-kicker">✦ ${s.isAvatar ? 'Avatar nuevo' : 'Skin de avatar · ' + esc(s.who)}${s.game ? ' · ' + esc(s.game) : ''}</div><h2>${esc(s.title)}</h2>${(() => { const f = s.isAvatar && window.Profile && window.Profile.frase ? window.Profile.frase(s.avatar) : ''; return f ? `<q class="av-frase sb-frase">${esc(f)}</q>` : ''; })()}</div>`);
    sceneSkin = s; B.hints();
  }
  // 2.13.0: la carta animada abierta en grande: el GIF entero, sin recortar, a pantalla completa sobre negro.
  function showGif(s) {
    const g = gameOfSpecial(s);
    const where = g ? ` · ${esc(nice(g.title))} · ${esc(platName(g.platform))}${g.year ? ' · ' + g.year : ''}` : s.game ? ' · ' + esc(s.game) : '';
    overlay('sb-scene-gif', `${animMedia(s, s.url)}<div class="sb-scene-tx"><div class="hero-kicker">▶ Animada${where}</div><h2>${esc(s.title)}</h2></div>`);
    sceneGame = g; B.hints();
    // 2.14.0 (Juanjo): las de vídeo, a pantalla completa, se oyen; la música y el ambiente bajan mientras.
    const v = document.querySelector('#sb-scene.sb-scene-gif video');
    if (v) {
      v.muted = false; v.volume = 1;
      if (window.Music && Music.duck) Music.duck(true);
      if (window.Ambient && Ambient.duck) Ambient.duck(true);
      gifDucked = true;
    }
  }
  let gifDucked = false;
  function showScene(s) {
    if (s.key.startsWith('k:')) { showSkin(s); return; }
    if (s.key.startsWith('n:')) { showGif(s); return; }
    const per = s.key.startsWith('p:'), art = s.key.startsWith('a:'), g = gameOfSpecial(s);
    const where = g ? ` · ${esc(nice(g.title))} · ${esc(platName(g.platform))}${g.year ? ' · ' + g.year : ''}` : s.game ? ' · ' + esc(s.game) : '';
    overlay(per ? 'sb-scene-per' : art ? 'sb-scene-art' : '', `<img src="${esc(s.url)}" alt=""><div class="sb-scene-tx"><div class="hero-kicker">✦ ${per ? 'Personaje' : art ? 'Arte' : 'Escena'}${where}</div><h2>${esc(s.title)}</h2></div>`);
    sceneGame = g; B.hints();
  }
  const sceneHints = () => (scene3d() ? [['R', 'Girar la carta'], ['A', 'Ver el arte'], ...(sceneGame ? [['X', 'Ficha del juego']] : []), ['B', 'Cerrar']] : sceneSkin ? [['A', sceneSkin.isAvatar ? 'Ponérmelo de avatar' : 'Ponérmela de avatar'], ['B', 'Cerrar']] : sceneGame ? [['A', 'Abrir ficha del juego'], ['B', 'Cerrar']] : [['B', 'Cerrar']]);
  function sceneAction(a) {
    if (scene3d()) { // 2.16.2: carta en 3D
      const k = document.getElementById('sb-scene').dataset.k;
      if (a === 'accept') { closeScene(); B.play('accept'); openCard({ k }); B.hints(); return true; }
      if (a === 'mark' && sceneGame) { const g = sceneGame; closeScene(); B.play('accept'); B.openGame(g); return true; } // 2.16.3: X, a la ficha
      if (a === 'back' || a === 'mark') { closeScene(); B.play('back'); B.hints(); }
      return true;
    }
    if (a === 'accept' && sceneSkin) {
      const s = sceneSkin; closeScene();
      if (window.Profile && window.Profile.wearSkin && window.Profile.wearSkin(s.avatar, s.name)) { B.play('accept'); B.toast(s.isAvatar ? `Tu avatar ahora es ${s.who}` : `Ahora llevas a ${s.who} · ${s.title}`); B.refresh(); }
      else B.toast('No se pudo poner esta skin');
      B.hints(); return true;
    }
    if (a === 'accept' && sceneGame) { const g = sceneGame; closeScene(); B.play('accept'); B.openGame(g); return true; }
    if (a === 'back' || a === 'accept') { closeScene(); B.play('back'); B.hints(); }
    return true;
  }
  // Objeto mítico en grande: el dibujo, de dónde sale y su historia.
  function showObject(o) {
    overlay('sb-scene-obj', `<div class="sb-o-big"><div class="sb-o-glow"></div><div class="sb-o-svg">${svgOf(o.id)}</div></div>
      <div class="sb-o-tx"><div class="hero-kicker">✦ Objeto mítico · ${esc(o.saga)}</div><h2>${esc(o.name)}</h2>
      <div class="sb-o-from">${esc(o.from)}${o.year ? ` · ${o.year}` : ''}</div><p>${esc(o.text)}</p></div>`);
  }
  // 2.16.2 (Juanjo): la carta en 3D, un poco más grande que en el álbum, para girarla con el stick o el ratón y ver bien el acabado.
  function show3d(k) {
    const c = { k, r: rOfKey(k) }, h = cardHtml(c); if (!h) return;
    // 2.16.3 (Juanjo, eligió la C): debajo, una tira con el juego de la carta (si se reconoce): A ver el arte en grande, X su ficha.
    const g = gameOfSpecial(sceneByKey(k));
    const strip = `<div class="sb-3dstrip">${g ? `${g.cover ? `<img src="${esc(g.cover)}" alt="">` : ''}<div class="sb-3dg"><b>${esc(nice(g.title))}</b><span>${esc(platName(g.platform))}${g.year ? ' · ' + g.year : ''}</span></div>` : ''}
      <div class="sb-3dbtns"><span class="sb-3dbtn" data-3d="art"><i>A</i>Ver el arte</span>${g ? '<span class="sb-3dbtn" data-3d="ficha"><i>X</i>Ficha del juego</span>' : ''}</div></div>`;
    overlay('sb-scene-3d', `<div class="sb-3dbox">${h}</div>${strip}<div class="sb-scene-tx"><small>Gírala con el stick derecho o arrastrando con el ratón · rueda para acercar · clic derecho para ponerla recta</small></div>`);
    d3.x = 0; d3.y = 0; d3.z = 1; d3.held = false;
    sceneGame = g; B.hints();
    const d = document.getElementById('sb-scene');
    if (d) {
      d.dataset.k = k; fitCovers(d);
      const cd = d.querySelector('.sb-card'); if (cd) cd.onclick = (e) => e.stopPropagation();
      d.querySelectorAll('[data-3d]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); sceneAction(b.dataset['3d'] === 'ficha' ? 'mark' : 'accept'); }; });
    }
    B.play('accept');
  }
  const scene3d = () => document.querySelector('#sb-scene.sb-scene-3d .sb-card');
  function closeScene() {
    if (gifDucked) { gifDucked = false; if (window.Music && Music.duck) Music.duck(false); if (window.Ambient && Ambient.duck) Ambient.duck(false); }
    sceneGame = null; sceneSkin = null; const d = document.getElementById('sb-scene'); if (d) { d.remove(); return true; } return false; }

  B.registerScreen('sobres', {
    render: (el) => { endHero(); showFan = false; cutState = null; el.classList.remove('sb-saving'); ready.then(() => loadScenes()).then(() => { if (!pools) buildPools(); paintPack(el, false); B.hints(); }); },
    onShow: () => { if (packEl && B.screen === 'sobres') paintPack(packEl, false); },
    get crumb() { return S.today && !intro() ? ['Explorar', 'Sobres', `Sobre nº ${S.today.num}`] : ['Explorar', 'Sobres']; },
    hints: () => {
      if (document.getElementById('sb-scene')) return sceneHints();
      if (intro()) return foilOn() && tearOn() ? [['▶', 'Cortar'], ['A', 'Abrir de un tirón'], ['Y', 'Mi álbum'], ['B', 'Volver']] : [['A', 'Abrir sobre'], ['Y', 'Mi álbum'], ['B', 'Volver']];
      if (view() === 'wait') return [['Y', 'Mi álbum'], ['B', 'Volver']];
      if (B.focused && B.focused.dataset.act === 'save') return [['A', 'Guardar en el álbum'], ['Y', 'Mi álbum'], ['B', 'Volver']];
      if (hero) return [['A', 'Seguir'], ['B', 'Volver']];
      if (isDown(fanFocus)) return [['◀ ▶', 'Carta'], ['A', 'Girar'], ['X', 'Girar todas'], ['RB', 'Girar y guardar'], ['Y', 'Mi álbum'], ['B', 'Volver']];
      const c = S.today && S.today.cards[fanFocus];
      const a = !c ? 'Ver' : c.k.startsWith('g:') ? 'Abrir ficha del juego' : c.k.startsWith('o:') ? 'Ver el objeto' : c.k.startsWith('v:') ? 'Verlo en la vitrina' : c.k.startsWith('p:') ? 'Ver el personaje' : c.k.startsWith('a:') ? 'Ver el arte' : c.k.startsWith('k:') ? 'Ver la skin' : c.k.startsWith('n:') ? 'Verla a pantalla completa' : 'Ver la escena';
      return [['◀ ▶', 'Carta'], ['A', a], ...(anyDown() ? [['X', 'Girar todas']] : c && c.rep && !c.swapped && !repeatsOn() ? [['X', 'Cambiar repetida']] : c && can3d(c.k) ? [['X', 'Ver en 3D']] : []), ['RB', anyDown() ? 'Girar y guardar' : 'Guardar cartas'], ['Y', 'Mi álbum'], ['B', 'Volver']];
    },
    onAction: (a) => {
      if (document.getElementById('sb-scene')) return sceneAction(a);
      if (hero && view() === 'fan') { if (a !== 'back') { endHero(); return true; } endHero(); } // la carta dorada en grande: cualquier botón sigue
      if (a === 'music') { B.openScreen('sobres-album'); return true; }
      // 1.10.0: cortar con ▶ (mantenido) y guardar con RB
      if (a === 'right' && intro() && B.focused && B.focused.classList.contains('sb-packbtn') && foilOn() && tearOn()) { setCut(B.focused, (cutState ? cutState.p : 0) + 0.09); return true; }
      if (a === 'next' && view() === 'fan') { if (anyDown()) flipAll(() => saveCards()); else saveCards(); return true; }
      if (a === 'mark' && view() === 'fan' && anyDown()) { flipAll(); return true; }
      if (a === 'mark' && view() === 'fan') { // 2.16.2: con X libre, la carta en 3D
        const c = S.today && !intro() && S.today.cards[fanFocus];
        if (c && !(c.rep && !c.swapped && !repeatsOn()) && can3d(c.k)) { show3d(c.k); return true; }
      }
      if (a === 'mark' && repeatsOn()) return true; // con repetidas permitidas ya no se cambian
      if (a === 'mark') {
        const c = S.today && !intro() && S.today.cards[fanFocus];
        if (c && c.rep && !c.swapped) { if (swapCard(fanFocus)) { B.play('accept'); paintPack(packEl, false); B.toast('Cambiada por otra carta'); } else B.toast('No quedan cartas nuevas para cambiarla'); }
        return true;
      }
      return false;
    },
  });

  // 2.16.2: qué cartas se pueden ver en 3D (las de imagen; no los objetos, modelos, avatares ni las que faltan)
  const can3d = (k) => !!k && /^[epan]:/.test(k) && !!S.cards[k] && !!sceneByKey(k);
  const albumKey = () => (B.focused && B.focused.closest && B.focused.closest('.sb-grid') && !B.focused.dataset.miss ? B.focused.dataset.k : '');
  // ---------- Pantalla: Mi álbum ----------
  let albumEl = null, albumFilter = 'all', albumRz = 0; // albumRz: solo las cartas de esa rareza (1 a 5 estrellas, 6 = animadas; 0 = todas)
  // Cuántas cartas hay de cada rareza en el apartado elegido: [0, { have, tot }, …]. Las antiguas de juegos y los objetos míticos no llevan estrellas.
  function rarezas() {
    const n = Array.from({ length: 7 }, () => ({ have: 0, tot: 0 })), TIPOS = ['gif', 'esc', 'per', 'art', 'skin', 'v3d'];
    for (const r of albumFilter === 'all' ? TIPOS : TIPOS.filter((x) => x === albumFilter)) for (const s of listByR(r)) { const c = n[starsOf(s.key)], mia = !!S.cards[s.key]; c.have += +mia; c.tot++; }
    return n;
  }
  function rzHtml(n, rz) {
    if (n.filter((c) => c.tot).length < 2) return ''; // con una sola rareza no hay nada que elegir
    const b = (st, dentro, c, nombre) => `<button type="button" class="sb-rzf${st ? ' sb-rzf' + st : ''}${st === rz ? ' on' : ''}" data-nav data-rz="${st}" title="${nombre}" aria-pressed="${st === rz}">${dentro}${c ? `<small>${c.have.toLocaleString('es')} / ${c.tot.toLocaleString('es')}</small>` : ''}</button>`;
    return `<div class="sb-rzfs">${b(0, '<span>Todas</span>', null, 'Todas las rarezas')}${[1, 2, 3, 4, 5, 6].filter((st) => n[st].tot).map((st) => b(st, `<i>${st === 6 ? CROWN_SVG : STAR_SVG.repeat(st)}</i>`, n[st], st === 6 ? 'Animada' : STAR_NAME[st])).join('')}</div>`;
  }
  function filters() {
    if (!pools) buildPools();
    const owned = new Map();
    for (const k of Object.keys(S.cards)) if (k.startsWith('g:')) { const g = pools.byId.get(k.slice(2)); if (g) owned.set(g.platform, (owned.get(g.platform) || 0) + 1); }
    const list = [{ id: 'all', name: 'Todas', have: ownedCount(), tot: totalCards() }];
    // 1.10.0: las cartas de juegos ya no salen en los sobres: solo se ven las consolas de las que ya tenías alguna.
    for (const p of B.library.platforms || []) { const have = owned.get(p.id) || 0; if (have) list.push({ id: p.id, name: p.name, have, tot: have }); }
    list.push({ id: 'esc', name: 'Escenas', have: scenes.filter((s) => S.cards[s.key]).length, tot: scenes.length });
    list.push({ id: 'per', name: 'Personajes', have: chars.filter((s) => S.cards[s.key]).length, tot: chars.length });
    list.push({ id: 'art', name: 'Arte', have: arts.filter((s) => S.cards[s.key]).length, tot: arts.length });
    list.push({ id: 'v3d', name: 'Objetos 3D', have: models3d.filter((s) => S.cards[s.key]).length, tot: models3d.length });
    list.push({ id: 'gif', name: 'Animadas', have: anims.filter((s) => S.cards[s.key]).length, tot: anims.length });
    list.push({ id: 'skin', name: 'Avatares y skins', have: skins.filter((s) => S.cards[s.key]).length, tot: skins.length });
    return list;
  }
  function paintAlbum(el, foco) {
    albumEl = el; el.classList.add('sb-screen', 'sb-album');
    const fl = filters();
    if (!fl.some((f) => f.id === albumFilter)) albumFilter = 'all';
    let cards = [];
    const miss = missOn(), porRz = rarezas(), rz0 = porRz[albumRz].tot ? albumRz : 0, rzs = rzHtml(porRz, rz0), rz = rzs ? rz0 : 0, vale = (k) => !rz || (!/^[go]:/.test(k) && starsOf(k) === rz);
    // si en este apartado no hay de esa rareza, salen todas
    const gap = (n) => `<div class="sb-gap"><b>?</b><small>Nº ${String(n).padStart(3, '0')}</small></div>`;
    // 1.13.0: la carta que falta sale en su sitio, a contraluz (silueta oscura con el color de su tipo y el nombre en gris)
    const slot = (s, r, i) => (S.cards[s.key] ? cardHtml({ k: s.key, r }, 'data-nav data-k="' + esc(s.key) + '"') : miss ? cardHtml({ k: s.key, r }, 'data-nav data-miss="1"').replace('class="sb-card ', 'class="sb-card sb-miss ') : gap(i + 1));
    if (albumFilter === 'esc' || albumFilter === 'per' || albumFilter === 'art' || albumFilter === 'v3d' || albumFilter === 'skin' || albumFilter === 'gif') cards = listByR(albumFilter).map((s, i) => vale(s.key) && slot(s, albumFilter, i)).filter(Boolean);
    else if (albumFilter === 'obj') cards = OBJS.map((o, i) => (S.cards['o:' + o.id] ? cardHtml({ k: 'o:' + o.id, r: 'obj' }, 'data-nav data-k="o:' + o.id + '"') : gap(i + 1)));
    else {
      const full = albumFilter === 'all' && miss; // con las siluetas, «Todas» enseña la colección entera por tipo y número
      const ks = Object.keys(S.cards).filter((k) => (full ? k.startsWith('g:') : albumFilter === 'all' || (k.startsWith('g:') && (pools.byId.get(k.slice(2)) || {}).platform === albumFilter)));
      const ORD = { gif: 0, leg: 0, obj: 1, v3d: 1, art: 2, skin: 3, per: 3, esc: 4, rar: 5, com: 6 };
      cards = ks.map((k) => {
        const r = k.startsWith('n:') ? (sceneByKey(k) ? 'gif' : null) : k.startsWith('k:') ? (sceneByKey(k) ? 'skin' : null) : k.startsWith('v:') ? (sceneByKey(k) ? 'v3d' : null) : k.startsWith('e:') ? (sceneByKey(k) ? 'esc' : null) : k.startsWith('p:') ? (sceneByKey(k) ? 'per' : null) : k.startsWith('a:') ? (sceneByKey(k) ? 'art' : null) : k.startsWith('o:') ? null : (pools.byId.get(k.slice(2)) ? rarityOf(pools.byId.get(k.slice(2))) : null);
        return r && vale(k) ? { k, r } : null;
      }).filter(Boolean).sort((a, b) => ORD[a.r] - ORD[b.r] || String(S.cards[b.k].d).localeCompare(S.cards[a.k].d))
        .map((c) => cardHtml(c, `data-nav data-k="${esc(c.k)}"`));
      if (full) for (const r of ['gif', 'esc', 'per', 'art', 'skin', 'v3d']) listByR(r).forEach((s, i) => { if (vale(s.key)) cards.push(slot(s, r, i)); });
    }
    const dirOpen = albumFilter === 'skin' ? (api.avatarSkinsOpenDir ? () => api.avatarSkinsOpenDir('') : null) : albumFilter === 'v3d' ? api.vitrinaOpenDir : albumFilter === 'esc' ? api.escenasOpenDir : albumFilter === 'per' ? api.personajesOpenDir : albumFilter === 'art' ? api.arteOpenDir : albumFilter === 'gif' ? api.animadasOpenDir : null;
    const cnt = { leg: 0, rar: 0, rep: 0 };
    for (const [k, v] of Object.entries(S.cards)) { if (v.n > 1) cnt.rep += v.n - 1; if (k.startsWith('g:')) { const g = pools.byId.get(k.slice(2)); if (g) { const r = rarityOf(g); if (r === 'leg') cnt.leg++; if (r === 'rar') cnt.rar++; } } }
    put(el, `<aside class="sb-side"><div class="hero-kicker sb-kick">Mi álbum</div><h1 class="hero-title sb-mid">${ownedCount().toLocaleString('es')} ${ownedCount() === 1 ? 'carta' : 'cartas'}</h1>${miss ? `<div class="sb-midof">de ${totalCards().toLocaleString('es')}</div>` : ''}
      <div class="sb-filters">${fl.map((f) => `<div class="sb-filter${f.id === albumFilter ? ' on' : ''}" data-f="${esc(f.id)}"><div><span>${esc(f.name)}</span><span>${f.have.toLocaleString('es')} / ${f.tot.toLocaleString('es')}</span></div><i style="--p:${f.tot ? Math.max(f.have ? 0.01 : 0, f.have / f.tot) : 0}"></i></div>`).join('')}</div>
      <div class="sb-chips">${cnt.leg ? `<span>◆ ${cnt.leg} ${cnt.leg === 1 ? 'legendaria' : 'legendarias'}</span>` : ''}${cnt.rar ? `<span>◆ ${cnt.rar} ${cnt.rar === 1 ? 'rara' : 'raras'}</span>` : ''}<span>${cnt.rep} ${cnt.rep === 1 ? 'repetida' : 'repetidas'}</span></div>
      ${dirOpen ? `<button type="button" class="museo-chip sb-dirbtn" data-nav data-act="dir">Abrir la carpeta de ${albumFilter === 'skin' ? 'avatares' : albumFilter === 'per' ? 'personajes' : albumFilter === 'art' ? 'arte' : albumFilter === 'gif' ? 'animadas' : albumFilter === 'v3d' ? 'la vitrina' : 'escenas'}</button>` : ''}</aside>
      <div class="sb-main">${rzs}<div class="sb-grid">${cards.length ? (dentro = new Map(), cards.map(soloMarco).join('')) : `<p class="sb-empty">${albumFilter === 'esc' ? 'Pon imágenes en Relicario-datos\\cartas\\escenas con el nombre «Título - Juego» y saldrán en los sobres.' : albumFilter === 'per' ? 'Pon imágenes de personajes en Relicario-datos\\cartas\\personajes con el nombre «Nombre - Juego» y saldrán en los sobres.' : albumFilter === 'v3d' ? 'Pon modelos 3D en Relicario-datos\\vitrina con el nombre «Nombre - Juego». Cada uno es una carta de los sobres y, cuando te toca, se desbloquea en la Vitrina.' : albumFilter === 'skin' ? 'Las skins salen de tus avatares: mete varias imágenes de un personaje en Relicario-datos\\usuario\\avatares\\«personaje» (por ejemplo avatares\\knight). La primera es la del logro; las demás salen aquí en los sobres, solo de personajes que ya tienes desbloqueados. Los personajes sin logro («Quirrel - Hollow Knight») salen aquí como avatares nuevos.' : albumFilter === 'gif' ? 'Pon GIF animados o vídeos cortos (.mp4, .webm) en Relicario-datos\\cartas\\animadas con el nombre «Título - Juego». Son las cartas más raras de los sobres; al abrirlas con A se ven enteras, a pantalla completa.' : albumFilter === 'art' ? 'Pon pósters, anuncios de revista, páginas de artbook o ilustraciones en Relicario-datos\\cartas\\arte con el nombre «Título - Juego» y saldrán en los sobres.' : 'Aún no tienes cartas aquí. ¡Abre tu sobre!'}</p>`}</div></div>`);
    fitCovers(el);
    cercanas(el.querySelector('.sb-grid'));
    // 2.15.9: si el apartado elegido queda abajo (Avatares y skins), la lista baja hasta él.
    { const on = el.querySelector('.sb-filter.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
    el.querySelectorAll('.sb-grid [data-k]').forEach((b) => { b.onclick = () => { const k = b.dataset.k; openCard({ k }); }; });
    el.querySelectorAll('.sb-grid [data-nav]').forEach((b) => b.addEventListener('bs-focus', () => setTimeout(() => B.hints()))); // 2.19.3: «X Ver en 3D» también al pasar el ratón
    el.querySelectorAll('.sb-grid [data-miss]').forEach((b) => { b.onclick = () => B.toast('Aún no la tienes · sale en los sobres'); });
    const dir = el.querySelector('[data-act="dir"]'); if (dir) dir.onclick = () => dirOpen();
    // 1.14.1: los apartados de la izquierda también se eligen con clic (con mando, LB/RB)
    el.querySelectorAll('.sb-filter[data-f]').forEach((b) => { b.onclick = () => { if (b.dataset.f === albumFilter) return; albumFilter = b.dataset.f; B.play('move'); paintAlbum(el); }; });
    el.querySelectorAll('.sb-rzf').forEach((b) => { b.onclick = () => ponRareza(+b.dataset.rz === rz ? 0 : +b.dataset.rz, true); });
    setTimeout(() => { if (B.screen !== 'sobres-album' || !el.isConnected) return; B.focus((foco && el.querySelector('.sb-rzf.on')) || el.querySelector('.sb-grid [data-nav]') || el.querySelector('[data-nav]')); B.hints(); }); // 2.16.2: con la carta ya enfocada (X «Ver en 3D»)
  }
  function ponRareza(st, foco) { albumRz = st; B.play('move'); paintAlbum(albumEl, foco); B.hints(); }
  // LT/RT: la rareza anterior o la siguiente de las que hay en el apartado. LB/RB sigue cambiando de apartado.
  function pasaRareza(d) {
    const n = rarezas(), l = [0, 1, 2, 3, 4, 5, 6].filter((st) => !st || n[st].tot); if (l.length < 3) return;
    ponRareza(l[(Math.max(0, l.indexOf(albumRz)) + d + l.length) % l.length]);
  }
  // 4.10.2: con más de mil cartas, dibujarlas (y mover su brillo) todas a la vez iba a tirones. Las que están lejos de lo
  // que se ve guardan su sitio sin dibujarse (sb-lejos) y se dibujan unas pantallas antes de llegar a ellas.
  // Al entrar solo se escribe entera la primera tanda; de las demás, el marco vacío, y lo de dentro al acercarse.
  const TANDA = 60;
  let vigia = null, dentro = new Map(), entrando = false;
  function soloMarco(html, i) { // «<div class="sb-card …" …>…</div>» → sin lo de dentro
    const m = i >= TANDA && /^\s*<div class="sb-card [^>]*>/.exec(html);
    if (!m) return html;
    dentro.set(i, html.slice(m[0].length, html.lastIndexOf('</div>')));
    return m[0].replace('class="sb-card ', 'class="sb-card sb-lejos ') + '</div>';
  }
  function cercanas(grid) {
    if (vigia) { vigia.disconnect(); vigia = null; }
    if (!grid || grid.children.length <= TANDA) return;
    const cs = [...grid.children], num = new Map(cs.map((c, i) => [c, i]));
    vigia = new IntersectionObserver((l) => { for (const { target: c, isIntersecting: si } of l) {
      const i = num.get(c);
      c.classList.toggle('sb-lejos', !si);
      if (si && dentro.has(i)) {
        put(c, dentro.get(i)); dentro.delete(i); fitCovers(c);
        const v = c.dataset.v3d && !c.querySelector('.sb-v3dimg img') && thumb3d({ name: c.dataset.v3d }); // su miniatura se hizo después de pintar el álbum
        if (v) c.querySelector('.sb-v3dimg').innerHTML = `<img src="${esc(v)}" alt="">`;
      }
    } }, { root: grid, rootMargin: '300% 0px' });
    cs.forEach((c) => vigia.observe(c));
  }
  B.registerScreen('sobres-album', {
    render: (el) => { entrando = true; ready.then(() => loadScenes()).then(() => { entrando = false; paintAlbum(el); B.hints(); }); },
    onShow: () => { if (albumEl && !entrando && B.screen === 'sobres-album') paintAlbum(albumEl); }, // al entrar ya lo pinta render
    get crumb() { return ['Explorar', 'Sobres', 'Mi álbum']; },
    hints: () => (document.getElementById('sb-scene') ? sceneHints() : [['LB RB', 'Apartado'], ...(albumEl && albumEl.querySelector('.sb-rzfs') ? [['LT RT', 'Rareza']] : []), ['A', B.focused && B.focused.dataset.rz ? 'Elegir' : 'Ver'], ...(can3d(albumKey()) ? [['X', 'Ver en 3D']] : []), ['B', 'Volver']]),
    onAction: (a) => {
      if (document.getElementById('sb-scene')) return sceneAction(a);
      if (a === 'mark') { const k = albumKey(); if (can3d(k)) show3d(k); return true; } // 2.16.2
      if (a === 'pagePrev' || a === 'pageNext') { pasaRareza(a === 'pageNext' ? 1 : -1); return true; }
      if (a === 'prev' || a === 'next') {
        const fl = filters(), i = fl.findIndex((f) => f.id === albumFilter);
        albumFilter = fl[(i + (a === 'next' ? 1 : -1) + fl.length) % fl.length].id;
        B.play('move'); paintAlbum(albumEl); return true;
      }
      return false;
    },
  });

  // ---------- 1.6.3: cartas que se mueven (como en los juegos de cartas del móvil) ----------
  // La carta enfocada se inclina en 3D con el stick derecho o el ratón y, si no los tocas, se balancea despacito.
  // El brillo holográfico y un reflejo de luz siguen el ángulo. Se apaga en Editor de tema → «Sobres: cartas que se mueven».
  const tiltOn = () => !(window.Theme && Theme.json && Theme.json.cardTilt === false) && !document.documentElement.classList.contains('reduce-motion');
  let tiltCard = null, tiltRaf = 0, mouse = null;
  const tv = { x: 0, y: 0 };
  // Cartas con profundidad (ext/profundidad.js): la clave de la carta que se inclina. Las que faltan o están boca abajo, no.
  const profundidad = window.RelicarioProfundidad;
  function claveDe(el) {
    if (el.classList.contains('sb-miss')) return '';
    const sc = el.closest('#sb-scene'); if (sc) return sc.dataset.k || '';
    if (el.dataset.k) return el.dataset.k;
    const sl = el.closest('.sb-slot'), c = sl && !sl.classList.contains('sb-down') && S.today && S.today.cards[+sl.dataset.i];
    return c ? String(c.k) : '';
  }
  // 2.19.3 (Juanjo: con el ratón no se podía): en la carta en 3D se agarra y se arrastra con el ratón (se queda como
  // la dejas, igual que el visor «Ver en 3D» de las cajas), la rueda acerca y aleja y el clic derecho la pone recta.
  const d3 = { x: 0, y: 0, z: 1, held: false };
  let drag3d = null, drag3dEnd = 0;
  const D3_MAX = 2.3; // unas 75° hacia cada lado
  window.addEventListener('pointerdown', (e) => {
    const sc = document.getElementById('sb-scene');
    if (e.button !== 0 || !sc || !sc.classList.contains('sb-scene-3d') || e.target.closest('[data-3d], button, a')) return;
    drag3d = { x: e.clientX, y: e.clientY, sx: d3.x, sy: d3.y, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag3d) return;
    if (!(e.buttons & 1)) { drag3d = null; return; }
    const dx = e.clientX - drag3d.x, dy = e.clientY - drag3d.y;
    if (!drag3d.moved && Math.hypot(dx, dy) < 4) return;
    drag3d.moved = true; d3.held = true;
    const u = Math.max(240, window.innerHeight * 0.45); // arrastrar casi media pantalla = un giro de ~45°
    d3.x = Math.max(-D3_MAX, Math.min(D3_MAX, drag3d.sx + (dx / u) * 1.4));
    d3.y = Math.max(-D3_MAX, Math.min(D3_MAX, drag3d.sy + (dy / u) * 1.4));
  });
  window.addEventListener('pointerup', () => { if (drag3d && drag3d.moved) drag3dEnd = Date.now(); drag3d = null; });
  window.addEventListener('wheel', (e) => {
    if (!document.querySelector('#sb-scene.sb-scene-3d')) return;
    d3.z = Math.max(0.75, Math.min(1.7, d3.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
  }, { passive: true });
  window.addEventListener('contextmenu', (e) => {
    if (B.screen !== 'sobres' && B.screen !== 'sobres-album') return;
    const sc = document.getElementById('sb-scene');
    if (sc) { if (sc.classList.contains('sb-scene-3d')) { e.preventDefault(); d3.x = 0; d3.y = 0; d3.z = 1; d3.held = true; } return; }
    // Clic derecho en una carta tuya del álbum o del sobre (ya girada): verla en 3D.
    const g = e.target.closest('.sb-grid [data-k]');
    if (g && can3d(g.dataset.k)) { e.preventDefault(); B.focus(g); show3d(g.dataset.k); return; }
    const sl = e.target.closest('.sb-slot');
    if (sl && !sl.classList.contains('sb-down') && S.today) {
      const c = S.today.cards[+sl.dataset.i];
      if (c && !(c.rep && !c.swapped && !repeatsOn()) && can3d(c.k)) { e.preventDefault(); B.focus(sl); show3d(c.k); }
    }
  });
  window.addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { passive: true });
  function tiltTarget() {
    if (B.screen !== 'sobres' && B.screen !== 'sobres-album') return null;
    if (document.getElementById('sb-scene')) return scene3d(); // 2.16.2: la carta en 3D sí se gira
    const pk = B.screen === 'sobres' && document.querySelector('.sb-packbtn:not(.sb-tearing) .sb-foilwrap'); // 1.7.0: el sobre también se inclina
    if (pk) return pk;
    const f = document.querySelector('.sb-slot.focused .sb-card, .sb-grid .sb-card.focused');
    if (!f || f.closest('.sb-slot') && f.getAnimations().some((a) => a.playState === 'running' && a.animationName === 'sb-flip')) return null;
    return f;
  }
  function resetTilt(el) { if (!el) return; el.classList.remove('sb-tilt'); for (const k of ['--rx', '--ry', '--mx', '--my', '--gl']) el.style.removeProperty(k); }
  function tiltLoop(t) {
    tiltRaf = 0;
    const el = tiltOn() ? tiltTarget() : null;
    if (el !== tiltCard) { profundidad && profundidad.suelta(); resetTilt(tiltCard); tiltCard = el; tv.x = 0; tv.y = 0; }
    if (!el) { tiltRaf = requestAnimationFrame(tiltLoop); return; }
    // Objetivo: stick derecho > ratón encima de la carta (último segundo y medio) > balanceo suave.
    let gx = 0, gy = 0;
    const st = window.Input && Input.rightStick ? Input.rightStick() : { x: 0, y: 0 };
    const r = el.getBoundingClientRect(), big = !!el.closest('#sb-scene');
    if (Math.abs(st.x) + Math.abs(st.y) > 0.05) { gx = st.x; gy = st.y; if (big) d3.held = false; }
    else if (big && d3.held) { gx = d3.x; gy = d3.y; } // 2.19.3: arrastrada con el ratón, se queda como la dejas
    else if (big) { gx = Math.sin(t / 1400) * 0.45; gy = Math.sin(t / 1900 + 1) * 0.3; }
    else if (mouse && t - mouse.t < 1500 && mouse.x > r.left - 40 && mouse.x < r.right + 40 && mouse.y > r.top - 40 && mouse.y < r.bottom + 40) {
      gx = Math.max(-1, Math.min(1, ((mouse.x - r.left) / r.width) * 2 - 1)); gy = Math.max(-1, Math.min(1, ((mouse.y - r.top) / r.height) * 2 - 1));
    } else { gx = Math.sin(t / 1400) * 0.45; gy = Math.sin(t / 1900 + 1) * 0.3; }
    const ease = big && drag3d && drag3d.moved ? 0.35 : 0.12; // agarrada, sigue al ratón sin retraso
    tv.x += (gx - tv.x) * ease; tv.y += (gy - tv.y) * ease;
    el.classList.add('sb-tilt');
    const am = big ? 2.4 : 1; // 2.16.2: en 3D gira bastante más
    el.style.setProperty('--ry', (tv.x * 14 * am).toFixed(2) + 'deg');
    el.style.setProperty('--rx', (-tv.y * 12 * am).toFixed(2) + 'deg');
    el.style.setProperty('--mx', Math.max(0, Math.min(100, 50 + tv.x * 45)).toFixed(1) + '%');
    el.style.setProperty('--my', Math.max(0, Math.min(100, 50 + tv.y * 45)).toFixed(1) + '%');
    if (big) el.style.setProperty('--zm', d3.z.toFixed(3)); // 2.19.3: rueda del ratón
    if (profundidad) profundidad.pinta(el, claveDe(el), -tv.y * 12 * am, tv.x * 14 * am, big);
    el.style.setProperty('--gl', Math.min(1, 0.35 + Math.hypot(tv.x, tv.y)).toFixed(2));
    tiltRaf = requestAnimationFrame(tiltLoop);
  }
  const startTilt = () => { if (!tiltRaf) tiltRaf = requestAnimationFrame(tiltLoop); };
  startTilt();

  // ---------- 2.14.0 (Juanjo): expositor de cartas en Mi perfil ----------
  // Hasta 5 cartas tuyas en abanico. Las eliges tú (S.expo); mientras no elijas, salen tus 5 más raras.
  const EXPO_MAX = 5;
  const expoOwned = () => Object.keys(S.cards).filter((k) => /^[epavkn]:/.test(k) && sceneByKey(k))
    .sort((a, b) => starsOf(b) - starsOf(a) || String(S.cards[b].d).localeCompare(S.cards[a].d));
  const rOfKey = (k) => (k.startsWith('n:') ? 'gif' : k.startsWith('v:') ? 'v3d' : k.startsWith('k:') ? 'skin' : k.startsWith('p:') ? 'per' : k.startsWith('a:') ? 'art' : 'esc');
  function expoKeys() {
    const mine = (S.expo || []).filter((k) => S.cards[k] && sceneByKey(k));
    return mine.length ? mine.slice(0, EXPO_MAX) : expoOwned().slice(0, EXPO_MAX);
  }
  function paintExpo(box) {
    const ks = expoKeys(), n = ks.length;
    if (!n) { put(box, '<p class="empty">Abre sobres y luce aquí tus mejores cartas.</p>'); return; }
    put(box, ks.map((k, i) => cardHtml({ k, r: rOfKey(k) }, `style="--o:${(i - (n - 1) / 2).toFixed(2)};--a:${Math.abs(i - (n - 1) / 2).toFixed(2)}"`)).join(''));
  }
  let expoEl = null;
  function paintExpoScreen(el) {
    expoEl = el; el.classList.add('sb-screen', 'sb-expo-scr');
    const own = expoOwned(), sel = (S.expo || []).filter((k) => S.cards[k] && sceneByKey(k));
    const prevK = B.focused && B.focused.dataset ? B.focused.dataset.k : '';
    put(el, `<header class="sb-expo-head"><div class="hero-kicker sb-kick">Mi perfil</div><h1 class="hero-title">Mi expositor</h1>
      <p>Elige hasta ${EXPO_MAX} cartas para lucir en tu perfil (${sel.length} / ${EXPO_MAX}).${sel.length ? '' : ' Mientras no elijas, salen tus 5 más raras.'}</p></header>
      <div class="sb-grid sb-expo-grid">${own.length ? (dentro = new Map(), own.map((k) => { const i = sel.indexOf(k);
        return cardHtml({ k, r: rOfKey(k) }, `data-nav data-k="${esc(k)}"`).replace('class="sb-card ', `class="sb-card ${i >= 0 ? 'sb-expo-on ' : ''}`).replace(/<\/div>$/, `${i >= 0 ? `<b class="sb-expo-n">${i + 1}</b>` : ''}</div>`); }).map(soloMarco).join(''))
        : '<p class="sb-empty">Aún no tienes cartas. ¡Abre tu sobre!</p>'}</div>`);
    cercanas(el.querySelector('.sb-expo-grid')); // 4.10.2: como en el álbum
    el.querySelectorAll('.sb-expo-grid [data-k]').forEach((b) => { b.onclick = () => toggleExpo(b.dataset.k); });
    setTimeout(() => B.focus((prevK && el.querySelector(`[data-k="${CSS.escape(prevK)}"]`)) || el.querySelector('.sb-expo-grid [data-nav]')));
  }
  function toggleExpo(k) {
    const sel = (S.expo || []).filter((x) => S.cards[x] && sceneByKey(x)), i = sel.indexOf(k);
    if (i >= 0) sel.splice(i, 1);
    else if (sel.length >= EXPO_MAX) { B.toast(`Ya tienes ${EXPO_MAX}: quita una primero`); B.play('back'); return; }
    else sel.push(k);
    S.expo = sel; save(); B.play(i >= 0 ? 'back' : 'accept');
    paintExpoScreen(expoEl); B.hints();
  }
  B.registerScreen('sobres-expo', {
    render: (el) => { ready.then(() => loadScenes()).then(() => { paintExpoScreen(el); B.hints(); }); },
    get crumb() { return ['Mi perfil', 'Mi expositor']; },
    hints: () => [['A', B.focused && B.focused.classList.contains('sb-expo-on') ? 'Quitar' : 'Poner'], ['X', 'Vaciar'], ['B', 'Listo']],
    onAction: (a) => {
      if (a === 'mark') { S.expo = []; save(); B.play('back'); paintExpoScreen(expoEl); B.hints(); return true; }
      return false;
    },
  });

  // ---------- 2.27.0: sobres en el móvil (Juanjo) ----------
  // El móvil abre sobres también sin conexión y al volver a casa manda lo que hizo (ver movil.js). Reglas:
  //  · las cartas de los dos sitios se suman siempre; cada sobre lleva un id y solo cuenta una vez (S.movil.ids);
  //  · un sobre abierto en el móvil gasta el mismo turno de 8 horas que aquí. Si entre los dos se han abierto más de los
  //    que había, S.refAt queda en el futuro y el siguiente sobre tarda más;
  //  · la racha se rehace con los días de los dos sitios (S.dias).
  const diaMas = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x); };
  function diasAbiertos() {
    const s = new Set(S.dias || []);
    if (S.last) for (let i = 0, d = S.last; i < Math.max(1, S.streak || 1) && i < 400; i++, d = diaMas(d, -1)) s.add(d);
    return [...s].sort().slice(-400);
  }
  const claveMovil = (k) => typeof k === 'string' && k.length < 400 && /^[epankv]:./.test(k);
  function sobreDelMovil(ev) {
    const at = Math.min(Date.now(), +ev.at || Date.now());
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(ev.dia || '') && ev.dia <= iso() ? ev.dia : iso(new Date(at));
    if (ev.regalo && extra()) S.extra = extra() - 1;
    else {
      // Si aquí no se ha abierto ninguno desde que el móvil se puso al día, vale su cuenta; si no, se gasta un turno más.
      const suya = !ev.regalo && (+S.abiertos || 0) === +ev.n && +ev.ref > 0 && +ev.ref <= at + PACK_MS;
      S.refAt = suya ? +ev.ref : Math.max(+S.refAt || 0, at - PACK_MAX * PACK_MS) + PACK_MS;
      S.abiertos = (+S.abiertos || 0) + 1;
    }
    const dias = new Set(diasAbiertos()); dias.add(dia);
    S.dias = [...dias].sort().slice(-400);
    S.last = S.dias[S.dias.length - 1];
    let n = 1; for (let d = diaMas(S.last, -1); dias.has(d); d = diaMas(d, -1)) n++;
    S.streak = n;
    S.packs = (S.packs || 0) + 1;
    let nuevas = 0;
    for (const k of (ev.cards || []).filter(claveMovil).slice(0, 8).map(nueva)) { // nueva (5.17.1): el móvil puede tener aún el nombre de antes
      const had = S.cards[k]; if (!had) nuevas++;
      S.cards[k] = { n: (had ? had.n : 0) + 1, d: had && had.d < dia ? had.d : dia };
    }
    return nuevas;
  }
  async function movilAplicar(hechos) {
    await ready; await escenasLeidas;
    if (!readOk) throw new Error('No se pudieron leer tus sobres');
    const vistos = new Set((S.movil && S.movil.ids) || []), ids = [];
    let sobres = 0, nuevas = 0, retos = 0;
    timeBank();
    for (const ev of (hechos || []).filter(Boolean).sort((a, b) => (+a.at || 0) - (+b.at || 0))) {
      // 3.1.0: un reto hecho en el móvil; si lo acertó y aquí no estaba hecho ya, trae un sobre
      const juego = { quiz: window.RelicarioQuiz, hl: window.RelicarioHigher, bingo: window.RelicarioBingo }[ev.tipo];
      if (juego && ev.id) {
        ids.push(String(ev.id));
        if (!vistos.has(String(ev.id))) { if (await juego.aplicar(ev)) S.extra = extra() + 1; vistos.add(String(ev.id)); retos++; }
        continue;
      }
      // 3.2.0: un corazón puesto o quitado en la Música del móvil (repetirlo no cambia nada: no hace falta recordar el id)
      if (ev.tipo === 'fav' && ev.id) { ids.push(String(ev.id)); if (window.MusicaPantalla) await window.MusicaPantalla.ponFav(ev.file, !!ev.on); continue; }
      // 3.3.0: algo apuntado en el diario
      if (ev.tipo === 'diario' && ev.id && window.Diary) {
        ids.push(String(ev.id));
        if (!vistos.has(String(ev.id))) { await window.Diary.movil.aplicar(ev); vistos.add(String(ev.id)); retos++; }
        continue;
      }
      if (ev.tipo !== 'sobre' || !ev.id) continue;
      ids.push(String(ev.id));
      if (vistos.has(String(ev.id))) continue;
      nuevas += sobreDelMovil(ev); sobres++; vistos.add(String(ev.id));
    }
    if (sobres || retos) {
      S.movil = { ...(S.movil || {}), ids: [...vistos].slice(-1000) };
      await B.store.set('sobres', S); // solo se le dice al móvil que está hecho cuando ya está guardado
      const libre = B.screen === 'sobres-album' || (B.screen === 'sobres' && view() !== 'fan' && !cutState);
      if (libre && !document.getElementById('sb-scene')) B.refresh();
      if (sobres) B.toast(`Desde el móvil · ${sobres === 1 ? '1 sobre abierto' : sobres + ' sobres abiertos'}${nuevas ? `, ${nuevas} ${nuevas === 1 ? 'carta nueva' : 'cartas nuevas'}` : ''}`);
    }
    return ids;
  }
  async function movilEstado() {
    await ready; await loadScenes();
    if (!readOk) throw new Error('No se pudieron leer tus sobres');
    timeBank();
    const album = [], pon = (list, r, img) => { for (const s of list) { const st = starsOf(s.key);
      album.push({ k: s.key, r, st, fx: foilOf(s.key, st), t: s.title, g: r === 'skin' ? (s.isAvatar ? s.game : s.who) || '' : s.game || '', av: r === 'skin' && s.isAvatar ? 1 : 0, url: img ? img(s) : s.url, vid: r === 'gif' && isVid(s) ? 1 : 0 }); } };
    pon(arts, 'art'); pon(scenes, 'esc'); pon(chars, 'per'); pon(skins, 'skin'); pon(models3d, 'v3d', thumb3d); pon(anims, 'gif');
    const cards = {};
    for (const [k, v] of Object.entries(S.cards)) if (claveMovil(k)) cards[k] = v;
    const retos = { quiz: window.RelicarioQuiz ? await window.RelicarioQuiz.estado() : null, hl: window.RelicarioHigher ? await window.RelicarioHigher.estado() : null, bingo: window.RelicarioBingo ? await window.RelicarioBingo.estado() : null };
    const diario = window.Diary ? await window.Diary.movil.estado() : null; // 3.3.0
    return { v: 1, retos, diario, ahora: Date.now(), refAt: S.refAt, extra: extra(), abiertos: +S.abiertos || 0, packs: S.packs || 0, streak: S.streak || 0, last: S.last || '', dias: diasAbiertos(), cards, album,
      reglas: { ms: PACK_MS, max: PACK_MAX, sorteo: STAR_DRAW, animada: ANIM_P, skin: SKIN_P, repetidas: repeatsOn(), color: !!(window.Theme && Theme.json && Theme.json.cardRarity === 'color') } };
  }

  // 1.7.0: para «Mi colección» (vitrina.js): cifras del álbum y las últimas cartas conseguidas.
  window.RelicarioSobres = {
    starsOf, starsHtml, // 5.15.0: rareza de un avatar de sobre en su panel de Logros
    movil: { estado: movilEstado, aplicar: movilAplicar }, // 2.27.0 (ext/movil.js)
    // 2.14.0: expositor de Mi perfil (profile.js pone el hueco y llama a expoBind)
    expoHtml: () => '<h2 class="pf-h">Mis cartas</h2><div class="sb-expo" data-nav data-act="expo"></div>',
    expoBind: (el) => { const box = el.querySelector('.sb-expo'); if (!box) return; box.onclick = () => B.openScreen('sobres-expo'); ready.then(() => loadScenes()).then(() => { if (!pools) buildPools(); if (box.isConnected) paintExpo(box); }); },
    ready: () => ready.then(() => loadScenes()).then(() => { if (!pools) buildPools(); }),
    owned: () => ownedCount(), total: () => totalCards(),
    legendary: () => Object.keys(S.cards).filter((k) => k.startsWith('g:') && pools && pools.byId.get(k.slice(2)) && rarityOf(pools.byId.get(k.slice(2))) === 'leg').length,
    recentHtml: (n) => {
      const ks = Object.keys(S.cards).filter((k) => (k.startsWith('g:') ? pools && pools.byId.get(k.slice(2)) : k.startsWith('o:') ? objById(k.slice(2)) : sceneByKey(k)))
        .sort((a, b) => String(S.cards[b].d).localeCompare(S.cards[a].d)).slice(0, n);
      return ks.map((k) => cardHtml({ k, r: k.startsWith('g:') ? rarityOf(pools.byId.get(k.slice(2))) : k.startsWith('o:') ? 'obj' : k.startsWith('v:') ? 'v3d' : k.startsWith('k:') ? 'skin' : k.startsWith('n:') ? 'gif' : k.startsWith('p:') ? 'per' : k.startsWith('a:') ? 'art' : 'esc' }));
    },
    fitCovers: (el) => fitCovers(el),
    packHtml: () => packSvgHtml((S.packs || 0) + 1), // 1.16.1: el sobre, para el panel «Sobres» de Mi colección
    status: () => { const n = bank(); return { ready: n, max: PACK_MAX, nextAt: timeBank() >= PACK_MAX ? 0 : nextAt() }; }, // 1.16.1: cuenta atrás del panel
    // 1.17.0: regala sobres (premio del reto diario de «Adivina la carátula»).
    grant: (n) => ready.then(() => { S.extra = extra() + Math.max(1, +n || 1); save(); return bank(); }),
    // 3.8.0: tus cartas con imagen fija (Arte, Escenas y Personajes), para los pósters de «Tu setup».
    mias: () => [...arts, ...scenes, ...chars].filter((c) => S.cards[c.key] && !/\.(gif|mp4|webm)$/i.test(c.name)).map(({ key, title, game, url }) => ({ key, title, game, url })),
    // Todas las del álbum, las tengas o no, para el de cuero de «Tu setup» (setup/album-ver.js).
    album: () => [[anims, 'gif'], [arts, 'art'], [scenes, 'esc'], [chars, 'per']].flatMap(([l, r]) => l.map((s) => ({ k: s.key, r, st: starsOf(s.key), t: s.title, g: s.game || '', url: s.url, vid: isVid(s), mia: !!S.cards[s.key] }))),
    // 5.16.0: cartas que te tocaron por primera vez en un periodo («2026-» o «2026-12-»), para Mi año y Mi mes; «mias», las que tienen imagen fija, de más a menos raras.
    nuevasEn: (pre) => { const en = (k) => !k.startsWith('g:') && S.cards[k] && String(S.cards[k].d || '').startsWith(pre);
      return { n: Object.keys(S.cards).filter(en).length, mias: [...arts, ...scenes, ...chars].filter((c) => en(c.key) && !/\.(gif|mp4|webm)$/i.test(c.name)).sort((a, b) => starsOf(b.key) - starsOf(a.key)).map(({ key, title, url }) => ({ key, title, url })) }; },
    leidas: Promise.all([ready, escenasLeidas]), // 5.16.0: Mi año espera a tus cartas
    has: (k) => !!S.cards[k], // 1.7.1: ¿tienes esta carta? (la Vitrina pregunta por 'v:<modelo>')
    gameOfName: (n) => gameOfName(n), // «Nombre - Juego» → juego del archivo (también para la Vitrina)
  };

  // ---------- Tarjetas de Explorar ----------
  B.registerExplore({ id: 'sobres', icon: '✉', name: 'Sobres', color: '#3d3388', open: () => B.openScreen('sobres'),
    meta: () => (packReady() ? (bank() > 1 ? `¡${bank()} sobres sin abrir!` : '¡Tienes un sobre sin abrir!') : `${ownedCount().toLocaleString('es')} cartas · el próximo, ${nextText()}`),
    text: () => 'Cada 8 horas, un sobre con 5 cartas full art de tu arte, tus avatares y tus objetos. Se pueden juntar hasta 3.' });

  // ---------- Al arrancar ----------
  ready.then(() => {
    setTimeout(() => {
      bank(); const slot = String(S.refAt); // un aviso por sobre nuevo, no por día
      if (packReady() && S.toastDay !== slot && B.screen !== 'sobres') { S.toastDay = slot; save(); setTimeout(() => B.toast('✉ Tienes un sobre nuevo en ' + (B.menuPath ? B.menuPath('sobres') : 'Explorar → Sobres')), 1500); }
    }, 9000);
  });
})();
