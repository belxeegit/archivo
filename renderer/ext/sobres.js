// relicario 1.6 — Sobres de cartas y Objetos míticos.
//  · Sobre del día: cada día que abres relicario te toca un sobre con 5 cartas. Cartas normales (común y rara, con su
//    ventana de arte y un dato), full art (legendarias: la carátula entera con brillo), escenas (tus imágenes de
//    Relicario-datos/cartas/escenas, «Título - Juego.jpg») y, a veces, un objeto mítico. Las repetidas se cambian con X.
//  · Mi álbum: todas tus cartas por consola, con huecos para las que faltan.
//  · Objetos míticos: vitrina con un objeto grande en su pedestal y una fila con todos. Se consiguen abriendo fichas,
//    con el diario o en los sobres (ver sobres-objetos.js). Al conseguir uno sale un aviso grande.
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
  const longDate = (s) => { const [y, m, d] = String(s).split('-').map(Number); return y ? `${d} de ${MES_L[m - 1]}` : ''; };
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
    readOk = true;
  }).catch((e) => console.warn('sobres: no se pudo leer usuario/sobres.json', e));

  // ---------- Escenas (tus imágenes) ----------
  let scenes = [];
  const loadScenes = () => (api.escenasList ? api.escenasList().then((l) => {
    scenes = (l || []).map((f) => {
      const base = f.name.replace(/\.[^.]+$/, ''), i = base.lastIndexOf(' - ');
      return { key: 'e:' + f.name, name: f.name, url: f.url, title: (i > 0 ? base.slice(0, i) : base).trim(), game: i > 0 ? base.slice(i + 3).trim() : '' };
    }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }).catch(() => {}) : Promise.resolve());
  loadScenes();
  const sceneByKey = (k) => scenes.find((s) => s.key === k);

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

  // ---------- El sobre ----------
  const lockedObjects = () => OBJS.filter((o) => !S.objects[o.id]);
  function rollRarity() { const x = Math.random(); return x < 0.06 ? 'leg' : x < 0.3 ? 'rar' : 'com'; }
  function makePack() {
    const used = new Set(), slots = [];
    const rs = [0, 1, 2, 3, 4].map(rollRarity);
    if (!rs.some((r) => r !== 'com')) rs[4] = 'rar'; // al menos una rara
    let extra = [];
    const lockedO = lockedObjects();
    if (lockedO.length && Math.random() < 0.18) extra.push({ k: 'o:' + rnd(lockedO).id, r: 'obj' });
    const freeScenes = scenes.filter((s) => !S.cards[s.key]);
    if (scenes.length && Math.random() < (freeScenes.length ? 0.35 : 0.15)) extra.push({ k: rnd(freeScenes.length ? freeScenes : scenes).key, r: 'esc' });
    for (const r of rs) {
      if (extra.length && r === 'com') { slots.push(extra.shift()); continue; }
      const g = pickGame(r, used); if (!g) continue;
      used.add('g:' + g.id); slots.push({ k: 'g:' + g.id, r: rarityOf(g) });
    }
    while (extra.length) { const i = slots.findIndex((c) => c.r === 'com'); if (i < 0) break; slots[i] = extra.shift(); }
    const ORDER = { com: 0, rar: 1, esc: 2, obj: 3, leg: 4 };
    slots.sort((a, b) => ORDER[a.r] - ORDER[b.r]);
    return slots;
  }
  function addCard(c, today) {
    const had = S.cards[c.k];
    S.cards[c.k] = { n: (had ? had.n : 0) + 1, d: had ? had.d : today };
    c.rep = !!had;
    if (c.k.startsWith('o:')) { const id = c.k.slice(2); if (!S.objects[id]) { S.objects[id] = { d: today, how: 'sobre' }; c.rep = false; } }
  }
  const packReady = () => !S.today || S.today.date !== iso();
  function openPack() {
    const today = iso();
    if (!packReady()) return S.today;
    const y = new Date(); y.setDate(y.getDate() - 1);
    S.streak = S.last === iso(y) ? (S.streak || 0) + 1 : 1;
    S.last = today; S.packs = (S.packs || 0) + 1;
    const cards = makePack();
    for (const c of cards) addCard(c, today);
    S.today = { date: today, num: S.packs, cards };
    save();
    return S.today;
  }
  // X en una repetida: se cambia por otra carta que no tengas, de la misma rareza si se puede.
  function swapCard(i) {
    const t = S.today, c = t && t.cards[i];
    if (!c || !c.rep || c.swapped) return false;
    const used = new Set(t.cards.map((x) => x.k));
    let nc = null;
    if (c.r === 'esc') { const f = scenes.filter((s) => !S.cards[s.key] && !used.has(s.key)); if (f.length) nc = { k: rnd(f).key, r: 'esc' }; }
    if (!nc) {
      const r = c.r === 'esc' || c.r === 'obj' ? 'rar' : c.r;
      for (let k = 0; k < 60 && !nc; k++) { const g = pickGame(r, used); if (g && !S.cards['g:' + g.id]) nc = { k: 'g:' + g.id, r: rarityOf(g) }; }
    }
    if (!nc) return false;
    const old = S.cards[c.k]; if (old && old.n > 1) old.n--;
    addCard(nc, iso());
    nc.swapped = true; nc.rep = false;
    t.cards[i] = nc; save();
    return true;
  }
  const totalCards = () => { if (!pools) buildPools(); return pools.byId.size + scenes.length + OBJS.length; };
  const ownedCount = () => Object.keys(S.cards).filter((k) => !k.startsWith('o:')).length + Object.keys(S.objects).length;

  // ---------- Cartas (HTML) ----------
  const RN = { com: 'Común', rar: 'Rara', leg: 'Legendaria', esc: 'Escena', obj: 'Objeto mítico' };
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
    if (c.k.startsWith('e:')) {
      const s = sceneByKey(c.k); if (!s) return null;
      const i = scenes.indexOf(s) + 1;
      return { kind: 'esc', s, title: s.title, img: s.url, sub: s.game, num: `E · ${String(i).padStart(2, '0')}/${scenes.length}` };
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
    if (x.kind === 'full' || x.kind === 'esc') return `<div class="sb-card sb-${x.kind === 'esc' ? 'esc' : 'leg'} sb-fa" ${attrs}>
        <div class="sb-fim"><img src="${esc(x.img)}" alt="" loading="lazy"></div><div class="sb-holo"></div><div class="sb-fgr"></div>
        <div class="sb-rb">${x.kind === 'esc' ? '✦ ESCENA' : '◆ LEGENDARIA'}</div>
        <div class="sb-ftx"><div class="sb-ft-t">${esc(x.title)}</div><div class="sb-ft-m"><span>${esc(x.sub)}</span><span>${esc(x.num.replace(/^[A-Z0-9]+ · /, ''))}</span></div></div></div>`;
    return `<div class="sb-card sb-obj sb-fa" ${attrs}><div class="sb-oglow"></div><div class="sb-osvg">${svgOf(x.o.id)}</div>
        <div class="sb-rb">✦ OBJETO MÍTICO</div>
        <div class="sb-ftx"><div class="sb-ft-t">${esc(x.title)}</div><div class="sb-ft-m"><span>${esc(x.o.saga)}</span><span>${x.o.year || ''}</span></div></div></div>`;
  }

  // ---------- Pantalla: el sobre del día ----------
  let packEl = null, fanFocus = -1;
  function packSvgHtml(num, date) {
    const d = new Date(); return `<div class="sb-pack"><div class="sb-seal">relicario</div><div class="sb-psub">SOBRE DEL DÍA · Nº ${num}</div>
      <div class="sb-ang"></div><div class="sb-pfoot">5 CARTAS<span>${d.getDate()} · ${MES_L[d.getMonth()].slice(0, 3).toUpperCase()} · ${d.getFullYear()}</span></div></div>`;
  }
  function paintPack(el, anim) {
    packEl = el; el.classList.add('sb-screen');
    if (packReady()) {
      const d = new Date();
      put(el, `<div class="sb-intro">
        <div class="hero-kicker sb-kick">Sobre del día · ${DIAS[d.getDay()]} ${d.getDate()} de ${MES_L[d.getMonth()]}</div>
        <h1 class="hero-title sb-big">Tu sobre<br>de hoy</h1>
        <p class="sb-p">5 cartas de juegos al azar de tu archivo. Al menos una es <b class="sb-c-rar">rara</b> y, con suerte, sale una <b class="sb-c-leg">legendaria</b>, una de tus <b class="sb-c-esc">escenas</b> o un <b class="sb-c-obj">objeto mítico</b>.</p>
        <div class="sb-stats">${stat('Colección', `${ownedCount().toLocaleString('es')}<small> / ${totalCards().toLocaleString('es')}</small>`)}${stat('Racha', `${S.last === iso(new Date(Date.now() - 864e5)) ? S.streak : 0}<small> días</small>`)}${stat('Objetos', `${Object.keys(S.objects).length}<small> / ${OBJS.length}</small>`)}</div></div>
        <div class="sb-packwrap"><div class="sb-pglow"></div><button type="button" class="sb-packbtn" data-nav>${packSvgHtml((S.packs || 0) + 1)}</button></div>`);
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
      <div class="sb-next">Sobre nº ${t.num} · El próximo, mañana${S.streak > 1 ? ` · Racha de ${S.streak} días` : ''}</div>`);
    el.querySelectorAll('.sb-slot').forEach((s) => {
      s.addEventListener('bs-focus', () => { fanFocus = +s.dataset.i; title(); });
      s.onclick = () => openCard(t.cards[+s.dataset.i]);
    });
    const best = t.cards.reduce((bi, c, i, a) => (c.r === 'leg' || (c.r === 'obj' && a[bi].r !== 'leg') ? i : bi), Math.floor((t.cards.length - 1) / 2));
    const i = fanFocus >= 0 && fanFocus < t.cards.length ? fanFocus : best;
    setTimeout(() => B.focus(el.querySelector(`.sb-slot[data-i="${i}"]`)), anim ? 50 : 0);
  }
  function title() {
    const t = S.today, c = t && t.cards[fanFocus]; if (!c || !packEl) return;
    const x = cardInfo(c) || {};
    const k = packEl.querySelector('#sb-kick'), n = packEl.querySelector('#sb-name');
    if (k) { k.textContent = (c.r === 'leg' ? '¡Legendaria!' : c.r === 'obj' ? '¡Objeto mítico!' : RN[c.r]) + (c.rep ? ' · repetida' : ''); k.className = `hero-kicker sb-kick sb-k-${c.r}`; }
    if (n) n.textContent = x.g ? nice(x.g.title) : x.title || '';
    B.hints();
  }
  const stat = (k, v) => `<div class="sb-stat"><small>${k}</small><b>${v}</b></div>`;
  function doOpen() {
    if (!packReady()) return;
    if (!pools) buildPools();
    if (!pools.byId.size) { B.toast('Aún no hay juegos con carátula en tu archivo'); return; }
    const b = packEl && packEl.querySelector('.sb-packbtn');
    const reduce = document.documentElement.classList.contains('reduce-motion');
    openPack(); fanFocus = -1;
    for (const c of S.today.cards) if (c.r === 'obj' && !c.rep) queueUnlock(c.k.slice(2), true);
    B.play('accept');
    if (b && !reduce) { b.classList.add('sb-tear'); setTimeout(() => { if (B.screen === 'sobres') paintPack(packEl, true); }, 650); }
    else paintPack(packEl, !reduce);
  }
  function openCard(c) {
    if (!c) return;
    if (c.k.startsWith('g:')) { const g = gameById().get(c.k.slice(2)); if (g) B.openGame(g); return; }
    if (c.k.startsWith('o:')) { vitrinaAt = c.k.slice(2); B.openScreen('objetos'); return; }
    const s = sceneByKey(c.k); if (s) showScene(s);
  }
  function showScene(s) {
    closeScene();
    const d = document.createElement('div'); d.className = 'sb-scene'; d.id = 'sb-scene';
    put(d, `<img src="${esc(s.url)}" alt=""><div class="sb-scene-tx"><div class="hero-kicker">✦ Escena${s.game ? ' · ' + esc(s.game) : ''}</div><h2>${esc(s.title)}</h2></div>`);
    d.onclick = closeScene; document.body.appendChild(d);
  }
  function closeScene() { const d = document.getElementById('sb-scene'); if (d) { d.remove(); return true; } return false; }

  B.registerScreen('sobres', {
    render: (el) => { ready.then(() => loadScenes()).then(() => { if (!pools) buildPools(); paintPack(el, false); B.hints(); }); },
    onShow: () => { if (packEl && B.screen === 'sobres') paintPack(packEl, false); },
    get crumb() { return S.today && !packReady() ? ['Explorar', 'Sobres', `Sobre nº ${S.today.num}`] : ['Explorar', 'Sobres']; },
    hints: () => {
      if (document.getElementById('sb-scene')) return [['B', 'Cerrar']];
      if (packReady()) return [['A', 'Abrir sobre'], ['Y', 'Mi álbum'], ['X', 'Objetos míticos'], ['B', 'Volver']];
      const c = S.today && S.today.cards[fanFocus];
      const a = !c ? 'Ver' : c.k.startsWith('g:') ? 'Abrir ficha del juego' : c.k.startsWith('o:') ? 'Verlo en la vitrina' : 'Ver la escena';
      return [['◀ ▶', 'Carta'], ['A', a], ...(c && c.rep && !c.swapped ? [['X', 'Cambiar repetida']] : [['X', 'Objetos míticos']]), ['Y', 'Mi álbum'], ['B', 'Volver']];
    },
    onAction: (a) => {
      if (document.getElementById('sb-scene')) { if (a === 'back' || a === 'accept') { closeScene(); B.play('back'); B.hints(); } return true; }
      if (a === 'music') { B.openScreen('sobres-album'); return true; }
      if (a === 'mark') {
        const c = S.today && !packReady() && S.today.cards[fanFocus];
        if (c && c.rep && !c.swapped) { if (swapCard(fanFocus)) { B.play('accept'); paintPack(packEl, false); B.toast('Cambiada por otra carta'); } else B.toast('No quedan cartas nuevas para cambiarla'); return true; }
        B.openScreen('objetos'); return true;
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
    list.push({ id: 'obj', name: 'Objetos míticos', have: Object.keys(S.objects).length, tot: OBJS.length });
    return list;
  }
  function paintAlbum(el) {
    albumEl = el; el.classList.add('sb-screen', 'sb-album');
    const fl = filters();
    if (!fl.some((f) => f.id === albumFilter)) albumFilter = 'all';
    let cards = [];
    const gap = (n) => `<div class="sb-gap"><b>?</b><small>Nº ${String(n).padStart(3, '0')}</small></div>`;
    if (albumFilter === 'esc') cards = scenes.map((s, i) => (S.cards[s.key] ? cardHtml({ k: s.key, r: 'esc' }, 'data-nav data-k="' + esc(s.key) + '"') : gap(i + 1)));
    else if (albumFilter === 'obj') cards = OBJS.map((o, i) => (S.objects[o.id] ? cardHtml({ k: 'o:' + o.id, r: 'obj' }, 'data-nav data-k="o:' + o.id + '"') : gap(i + 1)));
    else if (albumFilter !== 'all' && (pools.per.get(albumFilter) || []).length <= 1500) cards = pools.per.get(albumFilter).map((g, i) => (S.cards['g:' + g.id] ? cardHtml({ k: 'g:' + g.id, r: rarityOf(g) }, `data-nav data-k="g:${esc(g.id)}"`) : gap(i + 1)));
    else {
      const ks = Object.keys(S.cards).filter((k) => (albumFilter === 'all' || (k.startsWith('g:') && (pools.byId.get(k.slice(2)) || {}).platform === albumFilter)));
      const ORD = { leg: 0, obj: 1, esc: 2, rar: 3, com: 4 };
      cards = ks.map((k) => {
        const r = k.startsWith('e:') ? 'esc' : k.startsWith('o:') ? 'obj' : (pools.byId.get(k.slice(2)) ? rarityOf(pools.byId.get(k.slice(2))) : null);
        return r ? { k, r } : null;
      }).filter(Boolean).sort((a, b) => ORD[a.r] - ORD[b.r] || String(S.cards[b.k].d).localeCompare(S.cards[a.k].d))
        .map((c) => cardHtml(c, `data-nav data-k="${esc(c.k)}"`));
      if (albumFilter === 'all') for (const o of OBJS) if (S.objects[o.id] && !S.cards['o:' + o.id]) cards.push(cardHtml({ k: 'o:' + o.id, r: 'obj' }, `data-nav data-k="o:${o.id}"`));
    }
    const cnt = { leg: 0, rar: 0, rep: 0 };
    for (const [k, v] of Object.entries(S.cards)) { if (v.n > 1) cnt.rep += v.n - 1; if (k.startsWith('g:')) { const g = pools.byId.get(k.slice(2)); if (g) { const r = rarityOf(g); if (r === 'leg') cnt.leg++; if (r === 'rar') cnt.rar++; } } }
    put(el, `<aside class="sb-side"><div class="hero-kicker sb-kick">Mi álbum</div><h1 class="hero-title sb-mid">${ownedCount().toLocaleString('es')} cartas</h1>
      <div class="sb-filters">${fl.map((f) => `<div class="sb-filter${f.id === albumFilter ? ' on' : ''}"><div><span>${esc(f.name)}</span><span>${f.have.toLocaleString('es')} / ${f.tot.toLocaleString('es')}</span></div><i style="--p:${f.tot ? Math.max(f.have ? 0.01 : 0, f.have / f.tot) : 0}"></i></div>`).join('')}</div>
      <div class="sb-chips"><span>◆ ${cnt.leg} ${cnt.leg === 1 ? 'legendaria' : 'legendarias'}</span><span>◆ ${cnt.rar} ${cnt.rar === 1 ? 'rara' : 'raras'}</span><span>${cnt.rep} ${cnt.rep === 1 ? 'repetida' : 'repetidas'}</span></div>
      ${albumFilter === 'esc' && api.escenasOpenDir ? '<button type="button" class="museo-chip sb-dirbtn" data-nav data-act="dir">Abrir la carpeta de escenas</button>' : ''}</aside>
      <div class="sb-grid">${cards.length ? cards.join('') : `<p class="sb-empty">${albumFilter === 'esc' ? 'Pon imágenes en Relicario-datos\\cartas\\escenas con el nombre «Título - Juego» y saldrán en los sobres.' : 'Aún no tienes cartas aquí. ¡Abre tu sobre del día!'}</p>`}</div>`);
    el.querySelectorAll('.sb-grid [data-k]').forEach((b) => { b.onclick = () => { const k = b.dataset.k; openCard({ k }); }; });
    const dir = el.querySelector('[data-act="dir"]'); if (dir) dir.onclick = () => api.escenasOpenDir();
    setTimeout(() => B.focus(el.querySelector('.sb-grid [data-nav]') || el.querySelector('[data-nav]')));
  }
  B.registerScreen('sobres-album', {
    render: (el) => { ready.then(() => loadScenes()).then(() => { paintAlbum(el); B.hints(); }); },
    onShow: () => { if (albumEl && B.screen === 'sobres-album') paintAlbum(albumEl); },
    get crumb() { return ['Explorar', 'Sobres', 'Mi álbum']; },
    hints: () => (document.getElementById('sb-scene') ? [['B', 'Cerrar']] : [['LB RB', 'Consola'], ['A', 'Ver'], ['B', 'Volver']]),
    onAction: (a) => {
      if (document.getElementById('sb-scene')) { if (a === 'back' || a === 'accept') { closeScene(); B.play('back'); B.hints(); } return true; }
      if (a === 'prev' || a === 'next') {
        const fl = filters(), i = fl.findIndex((f) => f.id === albumFilter);
        albumFilter = fl[(i + (a === 'next' ? 1 : -1) + fl.length) % fl.length].id;
        B.play('move'); paintAlbum(albumEl); return true;
      }
      return false;
    },
  });

  // ---------- Objetos míticos: cómo se consiguen ----------
  // Todos los juegos del archivo (también los que no tienen carátula), para reconocer títulos.
  let allById = null, allLen = -1;
  const anyGame = (id) => {
    const list = B.library.games || [];
    if (!allById || allLen !== list.length) { allById = new Map(); for (const g of list) if (g) allById.set(String(g.id), g); allLen = list.length; }
    return allById.get(String(id));
  };
  const titleOf = (id, e) => { const g = anyGame(id); return (g && g.title) || (e && e.title) || ''; };
  function diaryMatches(o) {
    const d = D(); if (!d || !d.data) return 0;
    const seen = new Set();
    for (const [id, e] of Object.entries(d.data.games || {})) {
      if (!e) continue;
      const t = nice(titleOf(id, e)); if (!t || !o.cond.re.test(t)) continue;
      if (o.cond.status === 'jugado' && !(e.status === 'jugado' || (e.history || []).some((h) => h.status === 'jugado'))) continue;
      if (!o.cond.status && !e.status && !(e.history || []).length && !e.rating && !e.favorite && !(e.comments || []).length) continue;
      seen.add(t);
    }
    return seen.size;
  }
  const openMatches = (o) => new Set(S.seen.map((id) => nice(titleOf(id))).filter((t) => t && o.cond.re.test(t))).size;
  function progressOf(o) {
    const c = o.cond;
    const v = c.type === 'open' ? openMatches(o) : c.type === 'diary' ? diaryMatches(o) : openMatches(o) + diaryMatches(o);
    return Math.min(c.n, v);
  }
  function check(silent) {
    const fresh = [];
    for (const o of OBJS) {
      if (S.objects[o.id]) continue;
      if (progressOf(o) >= o.cond.n) { S.objects[o.id] = { d: iso(), how: o.cond.type === 'diary' ? 'diario' : 'ficha' }; fresh.push(o); }
    }
    if (!fresh.length) return;
    save();
    if (packEl && B.screen === 'sobres' && packReady()) paintPack(packEl, false); // el contador de objetos al día
    if (silent) { B.toast(fresh.length === 1 ? `✦ Nuevo objeto mítico: ${fresh[0].name}` : `✦ ${fresh.length} objetos míticos nuevos · Míralos en Explorar`); return; }
    for (const o of fresh) queueUnlock(o.id);
  }
  B.on('game-open', (g) => {
    if (!g) return;
    ready.then(() => {
      const id = String(g.id);
      if (!S.seen.includes(id) && OBJS.some((o) => o.cond.type !== 'diary' && o.cond.re.test(nice(g.title)))) { S.seen.push(id); save(); }
      check(false);
    });
  });
  const hookDiary = () => { const d = D(); if (d && d.onChange) d.onChange(() => ready.then(() => check(false))); };
  hookDiary();

  // ---------- Aviso grande al conseguir un objeto ----------
  const unlockQ = []; let unlockEl = null, unlockTimer = null;
  function queueUnlock(id, quiet) {
    const o = objById(id); if (!o) return;
    if (quiet) return; // en el sobre ya se ve la carta
    unlockQ.push(o); if (!unlockEl) nextUnlock();
  }
  function nextUnlock() {
    const o = unlockQ.shift(); if (!o) { unlockEl = null; B.hints(); return; }
    const have = Object.keys(S.objects).length;
    unlockEl = document.createElement('div'); unlockEl.className = 'sb-unlock';
    put(unlockEl, `<div class="sb-u-in"><div class="sb-u-glow"></div><div class="sb-u-obj">${svgOf(o.id)}</div>
      <div class="hero-kicker sb-kick">✦ Nuevo objeto mítico ✦</div><h1 class="sb-u-name">${esc(o.name)}</h1>
      <p>${esc(o.how)} · ya tienes ${have} de ${OBJS.length}</p><div class="sb-u-hint"><b>A</b> Ver en la vitrina <b>B</b> Seguir</div></div>`);
    unlockEl.dataset.id = o.id;
    unlockEl.onclick = () => closeUnlock(true);
    document.body.appendChild(unlockEl);
    B.play('accept');
    clearTimeout(unlockTimer); unlockTimer = setTimeout(() => closeUnlock(false), 7000);
  }
  function closeUnlock(go) {
    if (!unlockEl) return;
    clearTimeout(unlockTimer);
    const id = unlockEl.dataset.id, el = unlockEl;
    el.classList.add('out'); setTimeout(() => el.remove(), 400);
    unlockEl = null;
    if (go) { unlockQ.length = 0; vitrinaAt = id; B.openScreen('objetos'); return; }
    setTimeout(nextUnlock, 450);
  }
  B.on('action', (a) => {
    if (!unlockEl) return false;
    closeUnlock(a === 'accept'); return true;
  });

  // ---------- Pantalla: Objetos míticos (vitrina) ----------
  let vitEl = null, vitrinaAt = null;
  function gameFor(o) { if (!pools) buildPools(); for (const g of pools.byId.values()) if (o.cond.re.test(nice(g.title))) return g; return null; }
  function paintVitrina(el) {
    vitEl = el; el.classList.add('sb-screen', 'sb-vit');
    const have = Object.keys(S.objects).length;
    const first = vitrinaAt && objById(vitrinaAt) ? vitrinaAt : (OBJS.find((o) => S.objects[o.id]) || OBJS[0] || {}).id;
    vitrinaAt = null;
    put(el, `<div class="sb-v-info"></div>
      <div class="sb-v-stage"><div class="sb-v-glow"></div><div class="sb-v-beam"></div><div class="sb-v-obj"></div><div class="sb-v-ped"><i></i></div></div>
      <div class="sb-v-rail">${OBJS.map((o) => `<button type="button" class="sb-v-slot${S.objects[o.id] ? '' : ' locked'}" data-nav data-o="${o.id}"><span>${svgOf(o.id)}</span></button>`).join('')}</div>`);
    el.querySelectorAll('.sb-v-slot').forEach((b) => {
      b.addEventListener('bs-focus', () => showObj(b.dataset.o));
      b.onclick = () => { const o = objById(b.dataset.o); const g = o && S.objects[o.id] && gameFor(o); if (g) B.openGame(g); else if (o && !S.objects[o.id]) B.toast(`Bloqueado · ${o.how}`); };
    });
    setTimeout(() => B.focus(el.querySelector(`.sb-v-slot[data-o="${first}"]`) || el.querySelector('.sb-v-slot')));
    el.dataset.have = have;
  }
  let vitCur = null;
  function showObj(id) {
    const o = objById(id); if (!o || !vitEl) return;
    vitCur = o;
    const got = S.objects[o.id], have = Object.keys(S.objects).length;
    const info = vitEl.querySelector('.sb-v-info'), ob = vitEl.querySelector('.sb-v-obj');
    put(info, got
      ? `<div class="hero-kicker sb-kick">Objeto mítico · ${have} de ${OBJS.length}</div><h1 class="hero-title sb-v-name">${esc(o.name)}</h1>
        <div class="sb-v-from">${esc(o.from)}${o.year ? ` · ${o.year}` : ''}</div><p class="sb-v-text">${esc(o.text)}</p>
        <div class="sb-v-got"><b>✦</b><div><strong>Conseguido el ${longDate(got.d)}</strong><small>${got.how === 'sobre' ? 'Te salió en el sobre del día' : esc(o.how)}</small></div></div>`
      : `<div class="hero-kicker sb-kick">Objeto mítico · ${have} de ${OBJS.length}</div><h1 class="hero-title sb-v-name">???</h1>
        <div class="sb-v-from">${esc(o.saga)}</div><p class="sb-v-text">Aún no lo tienes.</p>
        <div class="sb-v-got sb-v-lock"><b>🔒</b><div><strong>Cómo conseguirlo</strong><small>${esc(o.how)} · ${progressOf(o)}/${o.cond.n}${o.cond.n > 1 ? '' : ''}. También puede salir en el sobre del día.</small></div></div>`);
    ob.className = 'sb-v-obj' + (got ? '' : ' locked');
    put(ob, svgOf(o.id));
    ob.style.animation = 'none'; void ob.offsetWidth; ob.style.animation = '';
    vitEl.style.setProperty('--sb-v-hue', got ? '1' : '0');
    B.hints();
  }
  B.registerScreen('objetos', {
    render: (el) => { ready.then(() => { paintVitrina(el); B.hints(); }); },
    onShow: () => { if (vitEl && B.screen === 'objetos') { const id = vitCur && vitCur.id; vitrinaAt = id; paintVitrina(vitEl); } },
    get crumb() { return ['Explorar', 'Objetos míticos']; },
    hints: () => {
      const g = vitCur && S.objects[vitCur.id] && gameFor(vitCur);
      return [['◀ ▶', 'Objeto'], ...(g ? [['A', 'Ver el juego']] : []), ['Y', 'Sobres'], ['B', 'Volver']];
    },
    onAction: (a) => {
      if (a === 'music') { B.openScreen('sobres'); return true; }
      if (a === 'up' || a === 'down') return true; // solo hay una fila
      return false;
    },
  });

  // ---------- Tarjetas de Explorar ----------
  B.registerExplore({ id: 'sobres', icon: '✉', name: 'Sobres', color: '#3d3388', open: () => B.openScreen('sobres'),
    meta: () => (packReady() ? '¡Sobre del día sin abrir!' : `${ownedCount().toLocaleString('es')} cartas · el próximo, mañana`),
    text: () => 'Cada día, un sobre con 5 cartas de juegos: normales, legendarias full art, tus escenas y algún objeto mítico. Las repetidas se cambian.' });
  B.registerExplore({ id: 'objetos', icon: '⚔', name: 'Objetos míticos', color: '#7a5214', open: () => B.openScreen('objetos'),
    meta: () => `${Object.keys(S.objects).length} de ${OBJS.length}`,
    text: () => 'La Espada Maestra, el Estus, la chapa de Phoenix, la chistera de Layton… Se consiguen abriendo fichas, con tu diario o en los sobres.' });

  // ---------- Al arrancar ----------
  ready.then(() => {
    setTimeout(() => {
      check(true);
      if (packReady() && S.toastDay !== iso() && B.screen !== 'sobres') { S.toastDay = iso(); save(); setTimeout(() => B.toast('✉ Tu sobre del día te espera en Explorar → Sobres'), 1500); }
    }, 9000);
  });
})();
