// relicario 1.6 — Sobres de cartas.
//  · Sobre: cada 12 horas (1.9.2; antes, uno al día) te toca un sobre con 5 cartas. Cartas normales (común y rara, con su
//    ventana de arte y un dato), full art (legendarias: la carátula entera con brillo) y cartas especiales:
//    escenas, personajes y arte (tus imágenes de Relicario-datos/cartas/escenas, /personajes y /arte, «Título - Juego.jpg») y
//    objetos míticos (dibujos de sobres-objetos.js). 1.7.0: no salen repetidas (las de antes se pueden cambiar con X).
//  · Mi álbum: todas tus cartas por consola y por tipo, con huecos para las que faltan.
//  1.9.0: cartas «Skin»: las versiones extra de tus avatares (usuario/avatares/<id>/), solo de personajes desbloqueados.
//  1.6.1: sin vitrina; los objetos míticos son solo cartas de los sobres (los que ya tenías pasan a tu álbum).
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
  }).catch((e) => console.warn('sobres: no se pudo leer usuario/sobres.json', e));

  // ---------- Escenas y personajes (tus imágenes) ----------
  let scenes = [], chars = [], arts = [], models3d = [], skins = []; // skins (1.9.0): de profile.js // arts (1.6.4): pósters, anuncios, artbooks, ilustraciones
  const parseList = (l, pre) => (l || []).map((f) => {
    const base = f.name.replace(/\.[^.]+$/, ''), i = base.lastIndexOf(' - ');
    return { key: pre + f.name, name: f.name, url: f.url, title: (i > 0 ? base.slice(0, i) : base).trim(), game: i > 0 ? base.slice(i + 3).trim() : '' };
  }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const loadScenes = () => Promise.all([
    api.escenasList ? api.escenasList().then((l) => { scenes = parseList(l, 'e:'); }).catch((e) => console.warn('sobres: no se pudo leer cartas/escenas', e)) : null,
    api.personajesList ? api.personajesList().then((l) => { chars = parseList(l, 'p:'); }).catch((e) => console.warn('sobres: no se pudo leer cartas/personajes', e)) : null,
    api.arteList ? api.arteList().then((l) => { arts = parseList(l, 'a:'); }).catch((e) => console.warn('sobres: no se pudo leer cartas/arte', e)) : null,
    // 1.7.1: cada modelo de la Vitrina 3D es una carta «Objeto 3D»; el modelo se desbloquea cuando te toca.
    api.vitrinaList ? api.vitrinaList().then((l) => {
      models3d = (l || []).map((m) => { const i = m.name.lastIndexOf(' - '); return { key: 'v:' + m.name, name: m.name, title: (i > 0 ? m.name.slice(0, i) : m.name).trim(), game: i > 0 ? m.name.slice(i + 3).trim() : '' }; })
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }).catch((e) => console.warn('sobres: no se pudo leer la vitrina', e)) : null,
    // 1.9.0: skins extra de avatares (clave k:<avatar>/<archivo>)
    window.Profile && window.Profile.skinList ? window.Profile.skinList().then((l) => { skins = l || []; }).catch((e) => console.warn('sobres: no se pudieron leer las skins', e)) : null,
  ]);
  loadScenes();
  const listOf = (k) => (String(k).startsWith('p:') ? chars : String(k).startsWith('a:') ? arts : String(k).startsWith('v:') ? models3d : String(k).startsWith('k:') ? skins : scenes);
  const listByR = (r) => (r === 'per' ? chars : r === 'art' ? arts : r === 'v3d' ? models3d : r === 'skin' ? skins : scenes);
  const thumb3d = (s) => (window.RelicarioVitrina && s ? window.RelicarioVitrina.thumbOfName(s.name) : '');
  const sceneByKey = (k) => listOf(k).find((s) => s.key === k);
  // 1.6.4: «Título - Juego» → el juego del archivo (para enseñar consola y año y abrir su ficha).
  // Vale el nombre entero o el subtítulo («Ocarina of Time» → «The Legend of Zelda - Ocarina of Time»).
  const normG = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
  const gameCache = new Map();
  function gameOfName(name) {
    const n = normG(name); if (!n) return null;
    if (gameCache.has(n)) return gameCache.get(n);
    let best = null, bestScore = -1;
    const partial = new Set(); // títulos distintos que solo coinciden en parte
    for (const g of B.library.games || []) {
      if (!g || !g.title) continue;
      const t = normG(g.title), sub = g.title.includes(' - ') ? normG(g.title.slice(g.title.lastIndexOf(' - ') + 3)) : '';
      let sc = t === n ? 100 : sub === n ? 90 : n.length >= 5 && t.length >= 5 && (t.includes(n) || n.includes(t)) ? 60 - Math.abs(t.length - n.length) / 4 : -1;
      if (sc < 0) continue;
      if (sc < 90) partial.add(t);
      if (g.cover) sc += 2;
      if (g.year) sc += 1 - (g.year - 1970) / 1000; // ante empate, el más antiguo (el original)
      if (sc > bestScore) { best = g; bestScore = sc; }
    }
    // Si solo hay coincidencias parciales y son de juegos distintos, no se adivina (mejor sin juego que uno equivocado).
    if (best && bestScore < 90 && partial.size > 1) best = null;
    gameCache.set(n, best);
    return best;
  }
  const gameOfSpecial = (s) => (s && s.game ? gameOfName(s.game) : null);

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
  function buildPools() {
    const all = (B.library.games || []).filter((g) => g && g.cover);
    pools = { com: [], rar: [], leg: [], byId: new Map() };
    for (const g of all) { pools[rarityOf(g)].push(g); pools.byId.set(String(g.id), g); }
    // Número de carta: orden alfabético dentro de su consola (como en la lista de juegos).
    numbers = new Map(); const per = new Map();
    const col = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
    for (const g of all) (per.get(g.platform) || per.set(g.platform, []).get(g.platform)).push(g);
    for (const [, list] of per) { list.sort((a, b) => col.compare(a.title, b.title)); list.forEach((g, i) => numbers.set(String(g.id), [i + 1, list.length])); }
    pools.per = per;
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
  function makePack() {
    const used = new Set(), slots = [];
    const rs = [0, 1, 2, 3, 4].map(rollRarity);
    if (!rs.some((r) => r !== 'com')) rs[4] = 'rar'; // al menos una rara
    // Cartas especiales: escenas, personajes, arte y objetos míticos. Como mucho dos por sobre.
    let extra = [];
    const lockedO = lockedObjects();
    // 1.7.0 (Juanjo): sin repetidas. Solo salen especiales que aún no tienes.
    if (lockedO.length && Math.random() < 0.22) extra.push({ k: 'o:' + rnd(lockedO).id, r: 'obj' });
    for (const [list, r] of [[scenes, 'esc'], [chars, 'per'], [arts, 'art'], [models3d, 'v3d'], [skins, 'skin']]) {
      const free = list.filter((x) => !S.cards[x.key]);
      if (free.length && Math.random() < 0.3) extra.push({ k: rnd(free).key, r });
    }
    extra.sort(() => Math.random() - 0.5); extra = extra.slice(0, 2);
    for (const r of rs) {
      if (extra.length && r === 'com') { slots.push(extra.shift()); continue; }
      const g = pickNewGame(r, used); if (!g) continue;
      used.add('g:' + g.id); slots.push({ k: 'g:' + g.id, r: rarityOf(g) });
    }
    while (extra.length) { const i = slots.findIndex((c) => c.r === 'com'); if (i < 0) break; slots[i] = extra.shift(); }
    const ORDER = { com: 0, rar: 1, esc: 2, per: 2, art: 2, skin: 2, obj: 3, v3d: 3, leg: 4 };
    slots.sort((a, b) => ORDER[a.r] - ORDER[b.r]);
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
  const PACK_MS = 12 * 3600e3, PACK_MAX = 2;
  const openedAt = () => (!S.today ? 0 : S.today.at || new Date(S.today.date + 'T00:00:00').getTime() || 0);
  function bank() {
    const now = Date.now();
    if (!S.refAt) S.refAt = S.today ? openedAt() || now - PACK_MS : now - PACK_MS;
    let n = Math.floor((now - S.refAt) / PACK_MS);
    if (n >= PACK_MAX) { S.refAt = now - PACK_MAX * PACK_MS; n = PACK_MAX; } // con 2 guardados no se sigue contando
    return Math.max(0, n);
  }
  const nextAt = () => S.refAt + (bank() + 1) * PACK_MS;
  const packReady = () => bank() > 0;
  // Tras abrir un sobre se ven sus cartas aunque quede otro por abrir.
  let showFan = false;
  const intro = () => packReady() && !(showFan && S.today);
  // «a las 07:30» (y «mañana» si ya no es hoy) para el próximo sobre.
  function nextText() {
    const n = new Date(nextAt()), hm = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
    return iso(n) === iso() ? `a las ${hm}` : `mañana a las ${hm}`;
  }
  function openPack() {
    const today = iso();
    if (!packReady()) return S.today;
    S.refAt += PACK_MS;
    const y = new Date(); y.setDate(y.getDate() - 1);
    // La racha sigue siendo de días: el segundo sobre del mismo día no la cambia.
    if (S.last !== today) S.streak = S.last === iso(y) ? (S.streak || 0) + 1 : 1;
    S.last = today; S.packs = (S.packs || 0) + 1;
    const cards = makePack();
    for (const c of cards) addCard(c, today);
    S.today = { date: today, at: Date.now(), num: S.packs, cards };
    save();
    return S.today;
  }
  // X en una repetida: se cambia por otra carta que no tengas, de la misma rareza si se puede.
  function swapCard(i) {
    const t = S.today, c = t && t.cards[i];
    if (!c || !c.rep || c.swapped) return false;
    const used = new Set(t.cards.map((x) => x.k));
    let nc = null;
    if (c.r === 'esc' || c.r === 'per' || c.r === 'art' || c.r === 'v3d' || c.r === 'skin') { const f = listByR(c.r).filter((s) => !S.cards[s.key] && !used.has(s.key)); if (f.length) nc = { k: rnd(f).key, r: c.r }; }
    if (c.r === 'obj') { const f = lockedObjects().filter((o) => !used.has('o:' + o.id)); if (f.length) nc = { k: 'o:' + rnd(f).id, r: 'obj' }; }
    if (!nc) {
      const r = c.r === 'esc' || c.r === 'per' || c.r === 'art' || c.r === 'obj' || c.r === 'v3d' || c.r === 'skin' ? 'rar' : c.r;
      for (let k = 0; k < 60 && !nc; k++) { const g = pickGame(r, used); if (g && !S.cards['g:' + g.id]) nc = { k: 'g:' + g.id, r: rarityOf(g) }; }
    }
    if (!nc) return false;
    const old = S.cards[c.k]; if (old && old.n > 1) old.n--;
    addCard(nc, iso());
    nc.swapped = true; nc.rep = false;
    t.cards[i] = nc; save();
    return true;
  }
  const totalCards = () => { if (!pools) buildPools(); return pools.byId.size + scenes.length + chars.length + arts.length + models3d.length + skins.length + OBJS.length; };
  // Las cartas de imágenes que ya no están en su carpeta (borradas o renombradas) no cuentan.
  const ownedCount = () => Object.keys(S.cards).filter((k) => !/^[epavk]:/.test(k) || sceneByKey(k)).length;
  const objCount = () => OBJS.filter((o) => S.cards['o:' + o.id]).length;

  // ---------- Cartas (HTML) ----------
  const RN = { com: 'Común', rar: 'Rara', leg: 'Legendaria', esc: 'Escena', per: 'Personaje', art: 'Arte', obj: 'Objeto mítico', v3d: 'Objeto 3D', skin: 'Skin' };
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
  function cardHtml(c, attrs = '') {
    const x = cardInfo(c); if (!x) return '';
    const r = c.r;
    if (x.kind === 'norm') return `<div class="sb-card sb-${r}" ${attrs}><div class="sb-in">
        <div class="sb-hd"><span>${esc(x.title)}</span><i class="sb-gem"></i></div>
        <div class="sb-art"><img class="sb-blur" src="${esc(x.img)}" alt=""><img class="sb-cov" src="${esc(x.img)}" alt="" loading="lazy"></div>
        <div class="sb-meta">${esc(x.sub)}</div><div class="sb-line">${esc(x.line)}</div>
        <div class="sb-ft"><span>${esc(x.num)}</span><b>${RN[r].toUpperCase()}</b></div></div></div>`;
    if (x.kind === 'full' || x.kind === 'esc' || x.kind === 'per' || x.kind === 'art') return `<div class="sb-card sb-${x.kind === 'full' ? 'leg' : x.kind === 'art' ? 'artc' : x.kind} sb-fa" ${attrs}>
        <div class="sb-fim"><img src="${esc(x.img)}" alt="" loading="lazy"></div><div class="sb-holo"></div><div class="sb-fgr"></div>
        <div class="sb-rb">${x.kind === 'esc' ? '✦ ESCENA' : x.kind === 'per' ? '✦ PERSONAJE' : x.kind === 'art' ? '✦ ARTE' : '◆ LEGENDARIA'}</div>
        <div class="sb-ftx"><div class="sb-ft-t">${esc(x.title)}</div><div class="sb-ft-m"><span>${esc(x.sub)}</span><span>${esc(x.num.replace(/^[A-Z0-9]+ · /, ''))}</span></div></div></div>`;
    if (x.kind === 'skin') return `<div class="sb-card sb-skin sb-fa" ${attrs}>
        <div class="sb-fim"><img class="sb-blur" src="${esc(x.img)}" alt=""><img class="sb-skimg" src="${esc(x.img)}" alt="" loading="lazy"></div><div class="sb-holo"></div><div class="sb-fgr"></div>
        <div class="sb-rb">${x.s.isAvatar ? '✦ AVATAR' : '✦ SKIN'}</div>
        <div class="sb-ftx"><div class="sb-ft-t">${esc(x.title)}</div><div class="sb-ft-m"><span>${esc(x.s.isAvatar ? x.s.game : x.s.who)}</span><span>${esc(x.num.replace(/^S · /, ''))}</span></div></div></div>`;
    if (x.kind === 'v3d') return `<div class="sb-card sb-obj sb-v3d sb-fa" data-v3d="${esc(x.s.name)}" ${attrs}><div class="sb-oglow"></div><div class="sb-osvg sb-v3dimg">${x.img ? `<img src="${esc(x.img)}" alt="">` : '<b>3D</b>'}</div>
        <div class="sb-rb">✦ OBJETO 3D</div>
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
  // 1.9.3 (Juanjo eligió «rayos sobre collage»): de fondo, tus carátulas desenfocadas moviéndose despacio y un foco
  // con rayos detrás del sobre, dorado si en el sobre sale una legendaria. Editor de tema → Animaciones → Sobres: fondo.
  const bgMode = () => (window.Theme && Theme.json && Theme.json.packBg) || 'ambos';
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
      <div class="sb-cap"><div class="sb-crimp"></div><div class="sb-shine"></div></div></div>`;
  }
  function paintPack(el, anim) {
    packEl = el; el.classList.add('sb-screen');
    if (intro()) {
      const d = new Date(), left = bank();
      put(el, `<div class="sb-intro">
        <div class="hero-kicker sb-kick">Sobre nº ${(S.packs || 0) + 1} · ${DIAS[d.getDay()]} ${d.getDate()} de ${MES_L[d.getMonth()]}</div>
        <h1 class="hero-title sb-big">Tu sobre<br>${d.getHours() < 14 ? 'de la mañana' : d.getHours() < 21 ? 'de la tarde' : 'de la noche'}</h1>
        <p class="sb-p">5 cartas de juegos al azar de tu archivo. Al menos una es <b class="sb-c-rar">rara</b> y, con suerte, sale una <b class="sb-c-leg">legendaria</b>, una de tus <b class="sb-c-esc">escenas</b>, un <b class="sb-c-per">personaje</b>, una carta de <b class="sb-c-art">arte</b>, un <b class="sb-c-obj">objeto mítico</b>, un <b class="sb-c-obj">objeto 3D</b> para tu vitrina o una <b class="sb-c-skin">skin</b> de tus avatares.</p>
        <div class="sb-stats">${stat('Colección', `${ownedCount().toLocaleString('es')}<small> / ${totalCards().toLocaleString('es')}</small>`)}${stat('Racha', `${S.last === iso(new Date(Date.now() - 864e5)) ? S.streak : 0}<small> días</small>`)}${stat('Objetos', `${objCount()}<small> / ${OBJS.length}</small>`)}${stat('Sobres', `${left}<small> / ${PACK_MAX}</small>`)}</div>
        <p class="sb-p sb-left">${left >= PACK_MAX ? `Tienes ${PACK_MAX} sobres guardados: es el máximo. Abre uno para que vuelva a contar.` : `Uno nuevo cada 12 horas (puedes juntar ${PACK_MAX}). El siguiente, ${nextText()}.`}</p></div>
        <div class="sb-packwrap"><div class="sb-pglow"></div><button type="button" class="sb-packbtn" data-nav>${packSvgHtml((S.packs || 0) + 1)}</button></div>`);
      paintBg(el, 'pack', false);
      const b = el.querySelector('.sb-packbtn');
      b.onclick = () => doOpen();
      setTimeout(() => B.focus(b));
      return;
    }
    const t = S.today;
    put(el, `<div class="sb-top"><div class="hero-kicker sb-kick" id="sb-kick"></div><h1 class="sb-name" id="sb-name"></h1></div>
      <div class="sb-fan${anim ? ' sb-anim' : ''}">${t.cards.map((c, i) => {
        const n = t.cards.length, mid = (n - 1) / 2, d = i - mid;
        const tag = c.swapped ? '<div class="sb-tag sb-new">CAMBIADA</div>' : c.rep ? '<div class="sb-tag sb-rep">REPETIDA · X para cambiarla</div>' : '<div class="sb-tag sb-new">NUEVA</div>';
        return `<div class="sb-slot" style="--d:${d};--ad:${Math.abs(d)};--i:${i}" data-nav data-i="${i}">${cardHtml(c)}${tag}</div>`;
      }).join('')}</div>
      <div class="sb-next">Sobre nº ${t.num} · ${packReady() ? `Te ${bank() > 1 ? `quedan ${bank()} sobres` : 'queda otro sobre'}` : `El próximo, ${nextText()}`}${S.streak > 1 ? ` · Racha de ${S.streak} días` : ''}</div>
      ${packReady() ? `<button type="button" class="museo-chip sb-another" data-nav data-act="another">✉ Abrir ${bank() > 1 ? 'otro' : 'el otro'} sobre</button>` : ''}`);
    paintBg(el, 'fan', t.cards.some((c) => c.r === 'leg'));
    const another = el.querySelector('[data-act="another"]');
    if (another) another.onclick = () => { showFan = false; B.play('accept'); paintPack(packEl, false); B.hints(); };
    fitCovers(el);
    el.querySelectorAll('.sb-slot').forEach((s) => {
      s.addEventListener('bs-focus', () => { fanFocus = +s.dataset.i; title(); });
      s.onclick = () => openCard(t.cards[+s.dataset.i]);
    });
    const best = t.cards.reduce((bi, c, i, a) => (c.r === 'leg' || ((c.r === 'obj' || c.r === 'v3d') && a[bi].r !== 'leg') ? i : bi), Math.floor((t.cards.length - 1) / 2));
    const i = fanFocus >= 0 && fanFocus < t.cards.length ? fanFocus : best;
    setTimeout(() => B.focus(el.querySelector(`.sb-slot[data-i="${i}"]`)), anim ? 50 : 0);
  }
  function title() {
    const t = S.today, c = t && t.cards[fanFocus]; if (!c || !packEl) return;
    const x = cardInfo(c) || {};
    const k = packEl.querySelector('#sb-kick'), n = packEl.querySelector('#sb-name');
    if (k) { k.textContent = (c.r === 'leg' ? '¡Legendaria!' : c.r === 'obj' ? '¡Objeto mítico!' : c.r === 'v3d' ? '¡Objeto 3D para tu vitrina!' : RN[c.r]) + (c.rep ? ' · repetida' : ''); k.className = `hero-kicker sb-kick sb-k-${c.r}`; }
    if (n) n.textContent = c.k.startsWith('g:') && x.g ? nice(x.g.title) : x.title || '';
    B.hints();
  }
  const stat = (k, v) => `<div class="sb-stat"><small>${k}</small><b>${v}</b></div>`;
  function doOpen() {
    if (!packReady()) return;
    if (!pools) buildPools();
    if (!pools.byId.size) { B.toast('Aún no hay juegos con carátula en tu archivo'); return; }
    const b = packEl && packEl.querySelector('.sb-packbtn');
    const reduce = document.documentElement.classList.contains('reduce-motion');
    openPack(); fanFocus = -1; showFan = true;
    B.play('accept');
    if (b && !reduce && tearOn() && b.querySelector('.sb-foilwrap')) {
      // Se rasga la tira de arriba, sale un poco de luz por el corte y el sobre baja para dejar salir las cartas.
      b.classList.add('sb-tearing'); B.play('move');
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
    put(d, html); d.onclick = closeScene; document.body.appendChild(d);
    B.hints();
  }
  let sceneGame = null; // juego de la carta especial abierta en grande (A abre su ficha)
  let sceneSkin = null; // 1.9.0: skin abierta en grande (A te la pones)
  function showSkin(s) {
    overlay('sb-scene-skin', `<img src="${esc(s.url)}" alt=""><div class="sb-scene-tx"><div class="hero-kicker">✦ ${s.isAvatar ? 'Avatar nuevo' : 'Skin de avatar · ' + esc(s.who)}${s.game ? ' · ' + esc(s.game) : ''}</div><h2>${esc(s.title)}</h2></div>`);
    sceneSkin = s; B.hints();
  }
  function showScene(s) {
    if (s.key.startsWith('k:')) { showSkin(s); return; }
    const per = s.key.startsWith('p:'), art = s.key.startsWith('a:'), g = gameOfSpecial(s);
    const where = g ? ` · ${esc(nice(g.title))} · ${esc(platName(g.platform))}${g.year ? ' · ' + g.year : ''}` : s.game ? ' · ' + esc(s.game) : '';
    overlay(per ? 'sb-scene-per' : art ? 'sb-scene-art' : '', `<img src="${esc(s.url)}" alt=""><div class="sb-scene-tx"><div class="hero-kicker">✦ ${per ? 'Personaje' : art ? 'Arte' : 'Escena'}${where}</div><h2>${esc(s.title)}</h2></div>`);
    sceneGame = g; B.hints();
  }
  const sceneHints = () => (sceneSkin ? [['A', sceneSkin.isAvatar ? 'Ponérmelo de avatar' : 'Ponérmela de avatar'], ['B', 'Cerrar']] : sceneGame ? [['A', 'Abrir ficha del juego'], ['B', 'Cerrar']] : [['B', 'Cerrar']]);
  function sceneAction(a) {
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
  function closeScene() { sceneGame = null; sceneSkin = null; const d = document.getElementById('sb-scene'); if (d) { d.remove(); return true; } return false; }

  B.registerScreen('sobres', {
    render: (el) => { showFan = false; ready.then(() => loadScenes()).then(() => { if (!pools) buildPools(); paintPack(el, false); B.hints(); }); },
    onShow: () => { if (packEl && B.screen === 'sobres') paintPack(packEl, false); },
    get crumb() { return S.today && !intro() ? ['Explorar', 'Sobres', `Sobre nº ${S.today.num}`] : ['Explorar', 'Sobres']; },
    hints: () => {
      if (document.getElementById('sb-scene')) return sceneHints();
      if (intro()) return [['A', 'Abrir sobre'], ['Y', 'Mi álbum'], ['B', 'Volver']];
      if (B.focused && B.focused.dataset.act === 'another') return [['A', 'Abrir el sobre'], ['Y', 'Mi álbum'], ['B', 'Volver']];
      const c = S.today && S.today.cards[fanFocus];
      const a = !c ? 'Ver' : c.k.startsWith('g:') ? 'Abrir ficha del juego' : c.k.startsWith('o:') ? 'Ver el objeto' : c.k.startsWith('v:') ? 'Verlo en la vitrina' : c.k.startsWith('p:') ? 'Ver el personaje' : c.k.startsWith('a:') ? 'Ver el arte' : c.k.startsWith('k:') ? 'Ver la skin' : 'Ver la escena';
      return [['◀ ▶', 'Carta'], ['A', a], ...(c && c.rep && !c.swapped ? [['X', 'Cambiar repetida']] : []), ['Y', 'Mi álbum'], ['B', 'Volver']];
    },
    onAction: (a) => {
      if (document.getElementById('sb-scene')) return sceneAction(a);
      if (a === 'music') { B.openScreen('sobres-album'); return true; }
      if (a === 'mark') {
        const c = S.today && !intro() && S.today.cards[fanFocus];
        if (c && c.rep && !c.swapped) { if (swapCard(fanFocus)) { B.play('accept'); paintPack(packEl, false); B.toast('Cambiada por otra carta'); } else B.toast('No quedan cartas nuevas para cambiarla'); }
        return true;
      }
      return false;
    },
  });

  // ---------- Pantalla: Mi álbum ----------
  let albumEl = null, albumFilter = 'all';
  function filters() {
    if (!pools) buildPools();
    const owned = new Map();
    for (const k of Object.keys(S.cards)) if (k.startsWith('g:')) { const g = pools.byId.get(k.slice(2)); if (g) owned.set(g.platform, (owned.get(g.platform) || 0) + 1); }
    const list = [{ id: 'all', name: 'Todas', have: ownedCount(), tot: totalCards() }];
    for (const p of B.library.platforms || []) { const tot = (pools.per.get(p.id) || []).length; if (tot) list.push({ id: p.id, name: p.name, have: owned.get(p.id) || 0, tot }); }
    list.push({ id: 'esc', name: 'Escenas', have: scenes.filter((s) => S.cards[s.key]).length, tot: scenes.length });
    list.push({ id: 'per', name: 'Personajes', have: chars.filter((s) => S.cards[s.key]).length, tot: chars.length });
    list.push({ id: 'art', name: 'Arte', have: arts.filter((s) => S.cards[s.key]).length, tot: arts.length });
    list.push({ id: 'obj', name: 'Objetos míticos', have: objCount(), tot: OBJS.length });
    list.push({ id: 'v3d', name: 'Objetos 3D', have: models3d.filter((s) => S.cards[s.key]).length, tot: models3d.length });
    list.push({ id: 'skin', name: 'Avatares y skins', have: skins.filter((s) => S.cards[s.key]).length, tot: skins.length });
    return list;
  }
  function paintAlbum(el) {
    albumEl = el; el.classList.add('sb-screen', 'sb-album');
    const fl = filters();
    if (!fl.some((f) => f.id === albumFilter)) albumFilter = 'all';
    let cards = [];
    const gap = (n) => `<div class="sb-gap"><b>?</b><small>Nº ${String(n).padStart(3, '0')}</small></div>`;
    if (albumFilter === 'esc' || albumFilter === 'per' || albumFilter === 'art' || albumFilter === 'v3d' || albumFilter === 'skin') cards = listByR(albumFilter).map((s, i) => (S.cards[s.key] ? cardHtml({ k: s.key, r: albumFilter }, 'data-nav data-k="' + esc(s.key) + '"') : gap(i + 1)));
    else if (albumFilter === 'obj') cards = OBJS.map((o, i) => (S.cards['o:' + o.id] ? cardHtml({ k: 'o:' + o.id, r: 'obj' }, 'data-nav data-k="o:' + o.id + '"') : gap(i + 1)));
    else if (albumFilter !== 'all' && (pools.per.get(albumFilter) || []).length <= 1500) cards = pools.per.get(albumFilter).map((g, i) => (S.cards['g:' + g.id] ? cardHtml({ k: 'g:' + g.id, r: rarityOf(g) }, `data-nav data-k="g:${esc(g.id)}"`) : gap(i + 1)));
    else {
      const ks = Object.keys(S.cards).filter((k) => (albumFilter === 'all' || (k.startsWith('g:') && (pools.byId.get(k.slice(2)) || {}).platform === albumFilter)));
      const ORD = { leg: 0, obj: 1, v3d: 1, art: 2, skin: 3, per: 3, esc: 4, rar: 5, com: 6 };
      cards = ks.map((k) => {
        const r = k.startsWith('k:') ? (sceneByKey(k) ? 'skin' : null) : k.startsWith('v:') ? (sceneByKey(k) ? 'v3d' : null) : k.startsWith('e:') ? (sceneByKey(k) ? 'esc' : null) : k.startsWith('p:') ? (sceneByKey(k) ? 'per' : null) : k.startsWith('a:') ? (sceneByKey(k) ? 'art' : null) : k.startsWith('o:') ? (objById(k.slice(2)) ? 'obj' : null) : (pools.byId.get(k.slice(2)) ? rarityOf(pools.byId.get(k.slice(2))) : null);
        return r ? { k, r } : null;
      }).filter(Boolean).sort((a, b) => ORD[a.r] - ORD[b.r] || String(S.cards[b.k].d).localeCompare(S.cards[a.k].d))
        .map((c) => cardHtml(c, `data-nav data-k="${esc(c.k)}"`));
    }
    const dirOpen = albumFilter === 'skin' ? (api.avatarSkinsOpenDir ? () => api.avatarSkinsOpenDir('') : null) : albumFilter === 'v3d' ? api.vitrinaOpenDir : albumFilter === 'esc' ? api.escenasOpenDir : albumFilter === 'per' ? api.personajesOpenDir : albumFilter === 'art' ? api.arteOpenDir : null;
    const cnt = { leg: 0, rar: 0, rep: 0 };
    for (const [k, v] of Object.entries(S.cards)) { if (v.n > 1) cnt.rep += v.n - 1; if (k.startsWith('g:')) { const g = pools.byId.get(k.slice(2)); if (g) { const r = rarityOf(g); if (r === 'leg') cnt.leg++; if (r === 'rar') cnt.rar++; } } }
    put(el, `<aside class="sb-side"><div class="hero-kicker sb-kick">Mi álbum</div><h1 class="hero-title sb-mid">${ownedCount().toLocaleString('es')} cartas</h1>
      <div class="sb-filters">${fl.map((f) => `<div class="sb-filter${f.id === albumFilter ? ' on' : ''}"><div><span>${esc(f.name)}</span><span>${f.have.toLocaleString('es')} / ${f.tot.toLocaleString('es')}</span></div><i style="--p:${f.tot ? Math.max(f.have ? 0.01 : 0, f.have / f.tot) : 0}"></i></div>`).join('')}</div>
      <div class="sb-chips"><span>◆ ${cnt.leg} ${cnt.leg === 1 ? 'legendaria' : 'legendarias'}</span><span>◆ ${cnt.rar} ${cnt.rar === 1 ? 'rara' : 'raras'}</span><span>${cnt.rep} ${cnt.rep === 1 ? 'repetida' : 'repetidas'}</span></div>
      ${dirOpen ? `<button type="button" class="museo-chip sb-dirbtn" data-nav data-act="dir">Abrir la carpeta de ${albumFilter === 'skin' ? 'avatares' : albumFilter === 'per' ? 'personajes' : albumFilter === 'art' ? 'arte' : albumFilter === 'v3d' ? 'la vitrina' : 'escenas'}</button>` : ''}</aside>
      <div class="sb-grid">${cards.length ? cards.join('') : `<p class="sb-empty">${albumFilter === 'esc' ? 'Pon imágenes en Relicario-datos\\cartas\\escenas con el nombre «Título - Juego» y saldrán en los sobres.' : albumFilter === 'per' ? 'Pon imágenes de personajes en Relicario-datos\\cartas\\personajes con el nombre «Nombre - Juego» y saldrán en los sobres.' : albumFilter === 'v3d' ? 'Pon modelos 3D en Relicario-datos\\vitrina con el nombre «Nombre - Juego». Cada uno es una carta de los sobres y, cuando te toca, se desbloquea en la Vitrina.' : albumFilter === 'skin' ? 'Las skins salen de tus avatares: mete varias imágenes de un personaje en Relicario-datos\\usuario\\avatares\\«personaje» (por ejemplo avatares\\knight). La primera es la del logro; las demás salen aquí en los sobres, solo de personajes que ya tienes desbloqueados. Los personajes sin logro («Quirrel - Hollow Knight») salen aquí como avatares nuevos.' : albumFilter === 'art' ? 'Pon pósters, anuncios de revista, páginas de artbook o ilustraciones en Relicario-datos\\cartas\\arte con el nombre «Título - Juego» y saldrán en los sobres.' : 'Aún no tienes cartas aquí. ¡Abre tu sobre!'}</p>`}</div>`);
    fitCovers(el);
    el.querySelectorAll('.sb-grid [data-k]').forEach((b) => { b.onclick = () => { const k = b.dataset.k; openCard({ k }); }; });
    const dir = el.querySelector('[data-act="dir"]'); if (dir) dir.onclick = () => dirOpen();
    setTimeout(() => B.focus(el.querySelector('.sb-grid [data-nav]') || el.querySelector('[data-nav]')));
  }
  B.registerScreen('sobres-album', {
    render: (el) => { ready.then(() => loadScenes()).then(() => { paintAlbum(el); B.hints(); }); },
    onShow: () => { if (albumEl && B.screen === 'sobres-album') paintAlbum(albumEl); },
    get crumb() { return ['Explorar', 'Sobres', 'Mi álbum']; },
    hints: () => (document.getElementById('sb-scene') ? sceneHints() : [['LB RB', 'Consola'], ['A', 'Ver'], ['B', 'Volver']]),
    onAction: (a) => {
      if (document.getElementById('sb-scene')) return sceneAction(a);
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
  window.addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { passive: true });
  function tiltTarget() {
    if (B.screen !== 'sobres' && B.screen !== 'sobres-album') return null;
    if (document.getElementById('sb-scene')) return null;
    const pk = B.screen === 'sobres' && document.querySelector('.sb-packbtn:not(.sb-tearing) .sb-foilwrap'); // 1.7.0: el sobre también se inclina
    if (pk) return pk;
    const f = document.querySelector('.sb-slot.focused .sb-card, .sb-grid .sb-card.focused');
    if (!f || f.getAnimations().some((a) => a.playState === 'running' && a.animationName === 'sb-flip')) return null;
    return f;
  }
  function resetTilt(el) { if (!el) return; el.classList.remove('sb-tilt'); for (const k of ['--rx', '--ry', '--mx', '--my', '--gl']) el.style.removeProperty(k); }
  function tiltLoop(t) {
    tiltRaf = 0;
    const el = tiltOn() ? tiltTarget() : null;
    if (el !== tiltCard) { resetTilt(tiltCard); tiltCard = el; tv.x = 0; tv.y = 0; }
    if (!el) { tiltRaf = requestAnimationFrame(tiltLoop); return; }
    // Objetivo: stick derecho > ratón encima de la carta (último segundo y medio) > balanceo suave.
    let gx = 0, gy = 0;
    const st = window.Input && Input.rightStick ? Input.rightStick() : { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    if (Math.abs(st.x) + Math.abs(st.y) > 0.05) { gx = st.x; gy = st.y; }
    else if (mouse && t - mouse.t < 1500 && mouse.x > r.left - 40 && mouse.x < r.right + 40 && mouse.y > r.top - 40 && mouse.y < r.bottom + 40) {
      gx = Math.max(-1, Math.min(1, ((mouse.x - r.left) / r.width) * 2 - 1)); gy = Math.max(-1, Math.min(1, ((mouse.y - r.top) / r.height) * 2 - 1));
    } else { gx = Math.sin(t / 1400) * 0.45; gy = Math.sin(t / 1900 + 1) * 0.3; }
    tv.x += (gx - tv.x) * 0.12; tv.y += (gy - tv.y) * 0.12;
    el.classList.add('sb-tilt');
    el.style.setProperty('--ry', (tv.x * 14).toFixed(2) + 'deg');
    el.style.setProperty('--rx', (-tv.y * 12).toFixed(2) + 'deg');
    el.style.setProperty('--mx', (50 + tv.x * 45).toFixed(1) + '%');
    el.style.setProperty('--my', (50 + tv.y * 45).toFixed(1) + '%');
    el.style.setProperty('--gl', Math.min(1, 0.35 + Math.hypot(tv.x, tv.y)).toFixed(2));
    tiltRaf = requestAnimationFrame(tiltLoop);
  }
  const startTilt = () => { if (!tiltRaf) tiltRaf = requestAnimationFrame(tiltLoop); };
  startTilt();

  // 1.7.0: para «Mi colección» (vitrina.js): cifras del álbum y las últimas cartas conseguidas.
  window.RelicarioSobres = {
    ready: () => ready.then(() => loadScenes()).then(() => { if (!pools) buildPools(); }),
    owned: () => ownedCount(), total: () => totalCards(),
    legendary: () => Object.keys(S.cards).filter((k) => k.startsWith('g:') && pools && pools.byId.get(k.slice(2)) && rarityOf(pools.byId.get(k.slice(2))) === 'leg').length,
    recentHtml: (n) => {
      const ks = Object.keys(S.cards).filter((k) => (k.startsWith('g:') ? pools && pools.byId.get(k.slice(2)) : k.startsWith('o:') ? objById(k.slice(2)) : sceneByKey(k)))
        .sort((a, b) => String(S.cards[b].d).localeCompare(S.cards[a].d)).slice(0, n);
      return ks.map((k) => cardHtml({ k, r: k.startsWith('g:') ? rarityOf(pools.byId.get(k.slice(2))) : k.startsWith('o:') ? 'obj' : k.startsWith('v:') ? 'v3d' : k.startsWith('k:') ? 'skin' : k.startsWith('p:') ? 'per' : k.startsWith('a:') ? 'art' : 'esc' }));
    },
    fitCovers: (el) => fitCovers(el),
    has: (k) => !!S.cards[k], // 1.7.1: ¿tienes esta carta? (la Vitrina pregunta por 'v:<modelo>')
    gameOfName: (n) => gameOfName(n), // «Nombre - Juego» → juego del archivo (también para la Vitrina)
  };

  // ---------- Tarjetas de Explorar ----------
  B.registerExplore({ id: 'sobres', icon: '✉', name: 'Sobres', color: '#3d3388', open: () => B.openScreen('sobres'),
    meta: () => (packReady() ? (bank() > 1 ? `¡${bank()} sobres sin abrir!` : '¡Tienes un sobre sin abrir!') : `${ownedCount().toLocaleString('es')} cartas · el próximo, ${nextText()}`),
    text: () => 'Cada 12 horas, un sobre con 5 cartas que aún no tienes: normales, legendarias full art, tus escenas, personajes y arte, y algún objeto mítico.' });

  // ---------- Al arrancar ----------
  ready.then(() => {
    setTimeout(() => {
      bank(); const slot = String(S.refAt); // un aviso por sobre nuevo, no por día
      if (packReady() && S.toastDay !== slot && B.screen !== 'sobres') { S.toastDay = slot; save(); setTimeout(() => B.toast('✉ Tienes un sobre nuevo en Explorar → Sobres'), 1500); }
    }, 9000);
  });
})();
