// relicario 1.18.0 — Noticias (Explorar → Leer y escuchar). Lo que pasa hoy en todo el mundo del videojuego,
// de 15 medios en español e inglés (noticias.js en el proceso principal baja los RSS). Panel aparte: no toca la
// ficha de los juegos (Juanjo: «no quiero más cosas en la ficha, que sea un panel aparte y ya»).
//   · Portada: la noticia más contada en grande, tres al lado y el resto en una fila. LB/RB cambian de sección:
//     Portada · Mis sagas · Nintendo · PlayStation · Xbox · PC · Retro (y Guardadas si guardas alguna).
//   · Si varios medios cuentan lo mismo, sale una sola vez con todos los medios.
//   · «Está en relicario»: la noticia habla de un juego o una saga de tu archivo; Y te lleva a él.
//   · Leer: resumen con la imagen grande; A la lee entera aquí (texto limpio, sin anuncios, con Readability),
//     LB/RB pasan a otro medio que cuenta lo mismo, X la guarda.
//   · X en la portada: idioma y medios. Se guarda en usuario/noticias.json.
(() => {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.noticiasList) return;
  const esc = (s) => B.esc(s);

  // ---------- Preferencias y guardadas ----------
  let P = { lang: 'all', off: [], saved: [] };
  let pOk = false;
  Promise.resolve(B.store.get('noticias')).then((d) => { if (d && typeof d === 'object') P = { ...P, ...d, off: Array.isArray(d.off) ? d.off : [], saved: Array.isArray(d.saved) ? d.saved : [] }; pOk = true; })
    .catch(() => { pOk = true; });
  const saveP = () => { if (!pOk) return; try { Promise.resolve(B.store.set('noticias', P)).catch(() => {}); } catch (e) { /* sin disco */ } };
  const LANGS = [['all', 'español + inglés'], ['es', 'solo español'], ['en', 'solo inglés']];
  const langName = () => (LANGS.find(([k]) => k === P.lang) || LANGS[0])[1];

  // ---------- Datos ----------
  let raw = { items: [], feeds: [], at: 0, errors: [] }, loading = null, failed = '';
  function load(force) {
    if (loading) return loading;
    loading = api.noticiasList(!!force).then((r) => {
      if (r && r.items && r.items.length) { raw = r; failed = ''; }
      else failed = (r && r.error) || 'No he podido mirar los medios.';
      return raw;
    }).catch((e) => { failed = 'No he podido mirar los medios.'; console.warn('Noticias:', e); return raw; }).finally(() => { loading = null; });
    return loading;
  }
  const feeds = () => (raw.feeds && raw.feeds.length ? raw.feeds : []);
  const feedOn = (id) => !P.off.includes(id);
  const itemOn = (x) => feedOn(x.src) && (P.lang === 'all' || x.lang === P.lang);

  // ---------- Texto ----------
  const norm = (t) => B.norm(t).replace(/[’'`´]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9ñ]+/g, ' ').trim();
  const STOP = new Set(('el la los las un una unos unas de del al a en y o u que con por para su sus se es ya no lo le les mas más muy como sobre tras desde hasta entre ' +
    'este esta estos estas ese esa nuevo nueva nuevos nuevas todo todos toda todas hoy ahora asi así sera será ha han hay ser son fue era porque pero sin ' +
    'the a an of and or to in on for with at by from is are was be it its this that these those as new all now how why what when who will has have more ' +
    'just get gets out up into over your you our we his her their after before than about here there not no').split(' '));
  const GENERIC = new Set(('game games juego juegos videojuego videojuegos trailer trailers tráiler tráileres teaser gameplay awards premios goty 2024 2025 2026 2027 2028 ' +
    'anuncia anunciado anunciada anuncio announced announces announce announcement reveal reveals revealed revela revelado presenta presentado confirma confirmado confirmed confirms ' +
    'release released releases releasing date fecha lanzamiento llega llegará llegara saldrá saldra sale coming comes launch launches lanza estrena estreno first primer primera ' +
    'look vistazo official oficial edition edición edicion update actualización actualizacion dlc expansion expansión remake remaster remastered season temporada ' +
    'ps5 ps4 xbox series switch nintendo playstation steam pc consolas consoles console year año años years day días days week semana ahora today hoy ' +
    'beta abierta open free gratis jugar play demo prueba test ' +
    'capcom sony sega square enix bandai namco konami ubisoft activision microsoft bethesda fromsoftware rockstar netherrealm blizzard ea 2k ' +
    'best mejor mejores mejor review análisis analisis guide guía guia new nuevo nueva everything todo todos announced').split(' '));
  const toks = (t) => norm(t).split(' ').filter((w) => w && !STOP.has(w) && (w.length > 2 || /\d/.test(w)));

  // ---------- Juegos del archivo (para «Está en relicario» y Mis sagas) ----------
  // Frases que se buscan en el titular: títulos de juegos (sin región ni subtítulo partido) y nombres de sagas.
  // Una sola palabra solo cuenta si va con mayúscula en el titular y no es una palabra corriente.
  const COMMON = new Set(('action adventure alien aliens arena army battle beat blast blade blood bomb boxing brain break bubble castle champion chaos ' +
    'chess circus city clash classic code combat contra control crash cross crystal cyber dance dark dawn dead death defender desert destiny ' +
    'dragon dream dungeon earth echo empire escape evil exodus fantasy fear fighter fire flash football force fortune freedom frogger frontier fury galaxy ' +
    'genesis ghost gold golf gravity guardian hammer harvest heart hero heroes horizon hunter impact infinity inside invasion island journey judas ' +
    'justice kingdom knight knights land legacy legend legends light limbo lost machine magic master metal mirror mission monster moon mystery night ninja ' +
    'nova odyssey olympic omega origin outlaw pirates planet power prey prince prison project puzzle quest race racer racing rage rally rebel remember ' +
    'rescue revenge revolution rider rise rival road robot rocket runner saga samurai secret shadow shadows shift soccer soldier soul space speed spirit ' +
    'sports star stars storm strike super survivor sword tank tennis thunder titan tower trials turbo ultimate universe vampire venom warrior warriors ' +
    'wild wings winter wizard world wrestling xtreme zero zone gauntlet collection realm rope tactics trilogy remix ' +
    // nombres de consolas y marcas: salen en casi todos los titulares
    'switch playstation xbox nintendo steam sega atari gamecube dreamcast saturn wii sony microsoft capcom konami namco bandai square enix sonic').split(' '));
  // Con el archivo entero son decenas de miles de nombres. Van agrupados por su primera palabra, para mirar en cada
  // titular solo los que pueden salir en él, y la lista se prepara a ratos al arrancar (ver prepara, al final).
  let idx = null, idxLib = null, making = null, matches = new Map();
  const platName = (id) => { const p = (B.library.platforms || []).find((x) => x.id === id); return (p && (p.short || p.name)) || id || ''; };
  const clean = (t) => String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim();
  function index() {
    if (idx && idxLib === B.library) return idx;
    if (!making || making.lib !== B.library) making = { lib: B.library, steps: makeIndex(B.library) };
    while (!indexStep()) { /* de un tirón: hace falta ya */ }
    return idx;
  }
  function indexStep() { // un trozo; true cuando está
    const r = making.steps.next();
    if (!r.done) return false;
    idx = r.value; idxLib = making.lib; making = null; matches = new Map();
    return true;
  }
  function* makeIndex(lib) {
    const games = new Map(), sagas = new Map(), disp = new Map();
    let n = 0;
    const add = (map, k, v) => { if (!k) return; const a = map.get(k) || map.set(k, []).get(k); if (!a.includes(v)) a.push(v); };
    for (const g of (lib && lib.games) || []) {
      if (++n % 500 === 0) yield;
      if (!g || !g.title || g.platform === 'steam') continue;
      const t = clean(g.title).replace(/\s+-\s+/g, ': ');
      const k = norm(t);
      if (!k) continue;
      const words = k.split(' ');
      if (words.length >= 2 && k.length >= 7) { add(games, k, g); if (!disp.has(k)) disp.set(k, t); }
      const main = norm(t.split(/:\s+/)[0]);
      if (main !== k && main.split(' ').length >= 2 && main.length >= 8) { add(games, main, g); if (!disp.has(main)) disp.set(main, t.split(/:\s+/)[0]); }
    }
    try {
      for (const s of (B.sagas().list || [])) {
        const k = norm(s.name);
        if (k && s.games.length > 1 && ((k.split(' ').length >= 2 && k.length >= 7) || (k.length >= 5 && !COMMON.has(k)))) sagas.set(k, s);
      }
    } catch (e) { /* sin sagas */ }
    yield;
    const byWord = new Map(); // primera palabra → nombres que empiezan por ella
    for (const k of new Set([...games.keys(), ...sagas.keys()])) { const w = k.split(' ')[0]; (byWord.get(w) || byWord.set(w, []).get(w)).push(k); }
    return { games, sagas, disp, byWord };
  }
  const has = (hay, k) => (' ' + hay + ' ').includes(' ' + k + ' ');
  // { kind: 'game'|'saga', name, games, plats } o null
  function matchOf(title) {
    const I = index();
    if (!matches.has(title)) matches.set(title, findMatch(I, title));
    return matches.get(title);
  }
  function findMatch(I, title) {
    const hay = norm(title);
    if (!hay) return null;
    const c = [], seen = new Set();
    let p = 0;
    for (const w of hay.split(' ')) {
      for (const k of I.byWord.get(w) || []) {
        const end = p + k.length;
        if (seen.has(k) || !hay.startsWith(k, p) || (end < hay.length && hay[end] !== ' ')) continue;
        seen.add(k);
        if (I.games.has(k)) c.push({ k, games: I.games.get(k), p });
        const sg = I.sagas.get(k);
        if (sg && (k.includes(' ') || capital(title, sg.name))) c.push({ k, saga: sg, p });
      }
      p += w.length + 1;
    }
    if (!c.length) return null;
    // Gana lo que sale antes en el titular (de lo que habla, no lo que nombra de pasada); luego el nombre más largo
    // (dentro del mismo sitio: «Final Fantasy VII» mejor que «Final Fantasy»); a igualdad, el juego antes que la saga.
    for (const x of c) x.end = x.p + x.k.length;
    c.sort((a, b) => a.p - b.p || b.k.length - a.k.length || (a.games ? -1 : 1));
    const first = c[0];
    // Si otra coincidencia empieza dentro de la primera y es más larga, manda la larga.
    for (const x of c) if (x.p < first.end && x.k.length > first.k.length) { c.unshift(x); break; }
    const best = c[0];
    if (best.games) {
      const names = new Set(best.games.map((g) => norm(clean(g.title))));
      const sg = (() => { try { return B.sagaOf(best.games[0]); } catch (e) { return null; } })();
      return { p: best.p, kind: 'game', name: I.disp.get(best.k) || clean(best.games[0].title).replace(/\s+-\s+/g, ': '), games: best.games, plats: [...new Set(best.games.map((g) => platName(g.platform)))], multi: names.size > 1, saga: sg };
    }
    return { p: best.p, kind: 'saga', name: best.saga.name, games: best.saga.games, plats: [...new Set(best.saga.games.map((g) => platName(g.platform)))], saga: best.saga };
  }
  // Para nombres de una palabra: tiene que ir con mayúscula en el titular (Persona, no «persona»).
  const capital = (title, name) => {
    const w = clean(name).split(/\s+/)[0]; if (!w) return false;
    const re = new RegExp('(^|[^\\p{L}])' + w.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'u');
    const t = String(title).normalize('NFD').replace(/[̀-ͯ]/g, '');
    const m = t.match(re); if (!m) return false;
    const c = t[m.index + m[1].length]; return c === c.toUpperCase() && c !== c.toLowerCase();
  };
  const gameLabel = (m) => (m.kind === 'saga' ? 'Ver la saga' : m.games.length > 1 ? 'Ver los juegos' : 'Ver el juego');
  const plats = (m) => (m.plats.length > 3 ? m.plats.slice(0, 3).join(', ') + ' y más' : m.plats.join(', '));

  // Tus sagas: las de los juegos de tu diario (jugados, jugando, favoritos…).
  let mineCache = null, mineAt = 0;
  function mine() {
    if (mineCache && Date.now() - mineAt < 5000) return mineCache;
    const sagas = new Set(), titles = new Set();
    const D = window.Diary && window.Diary.data && window.Diary.data.games;
    if (D) {
      const byId = new Map(((B.library && B.library.games) || []).map((g) => [g.id, g]));
      for (const [id, e] of Object.entries(D)) {
        if (!e || (!e.status && !e.favorite)) continue;
        const g = byId.get(id);
        const s = g ? (() => { try { return B.sagaOf(g); } catch (er) { return null; } })() : null;
        if (s) sagas.add(s.key);
        const t = norm(clean((g && g.title) || e.title).replace(/\s+-\s+/g, ': ').split(/:\s+/)[0]);
        if (t && (t.split(' ').length >= 2 || (t.length >= 5 && !COMMON.has(t)))) titles.add(t);
      }
    }
    mineAt = Date.now();
    return (mineCache = { sagas, titles });
  }
  const mineOf = new WeakMap(); // noticia → { M, yes }: se pregunta muchas veces por la misma al ordenar
  function isMine(st) {
    const M = mine(), known = mineOf.get(st);
    if (known && known.M === M) return known.yes;
    const yes = checkMine(st, M);
    mineOf.set(st, { M, yes });
    return yes;
  }
  function checkMine(st, M) {
    if (st.match && st.match.saga && M.sagas.has(st.match.saga.key)) return true;
    const hay = norm(st.items.map((x) => x.title).join(' · '));
    for (const t of M.titles) if (has(hay, t)) return true;
    return false;
  }

  // ---------- Historias: la misma noticia en varios medios ----------
  const SECTIONS = [
    { id: 'portada', name: 'Portada' },
    { id: 'mias', name: 'Mis sagas' },
    { id: 'nintendo', name: 'Nintendo', re: /\b(nintendo|switch|mario|zelda|pok[eé]mon|kirby|metroid|amiibo|eshop)\b/i },
    { id: 'playstation', name: 'PlayStation', re: /\b(playstation|ps[45]|ps vr ?2|ps plus|psn|dualsense)\b/i },
    { id: 'xbox', name: 'Xbox', re: /\b(xbox|game pass)\b/i },
    { id: 'pc', name: 'PC', re: /\b(pc|steam|epic games store|gog|windows)\b/i },
    { id: 'retro', name: 'Retro', re: /\b(retro|remaster(ed|izado)?|remake|aniversario|anniversary|cl[aá]sicos?|classics?|snes|super nintendo|n64|nintendo 64|dreamcast|game ?boy|gamecube|ps1|ps2|playstation 2|psx|mega drive|genesis|saturn|nes|famicom|arcade|8-bit|16-bit|emulat\w*|homebrew|cartucho|cartridge)\b/i },
    { id: 'guardadas', name: 'Guardadas' },
  ];
  const DAY = 864e5;
  let stories = null, storiesKey = '', storiesLib = null;
  function build() {
    const key = raw.at + '|' + P.lang + '|' + P.off.join(',');
    if (stories && storiesKey === key && storiesLib === B.library) return stories;
    storiesKey = key; storiesLib = B.library;
    const list = [];
    // Fuera repetidas: el mismo titular del mismo medio (algunos lo publican dos veces).
    const seenT = new Set();
    const items = raw.items.filter(itemOn).slice().sort((a, b) => (b.at || 0) - (a.at || 0)).filter((x) => { const k = x.src + '|' + norm(x.title); if (seenT.has(k)) return false; seenT.add(k); return true; });
    // Para juntar noticias solo cuentan las palabras con contenido: «juego», «tráiler», «2027», «anuncia»… salen en todo.
    const df = new Map();
    const tks = items.map((x) => toks(x.title).filter((w) => !GENERIC.has(w)));
    // (las sagas que nombran también valen para la segunda pasada)
    for (const t of tks) for (const w of new Set(t)) df.set(w, (df.get(w) || 0) + 1);
    items.forEach((x, n) => {
      const tk = tks[n], set = new Set(tk);
      let home = null, bestSc = 0;
      for (const s of list) {
        const dt = Math.abs((s.at || 0) - (x.at || 0));
        if (dt > 2 * DAY || s.items.some((y) => y.src === x.src)) continue;
        let sh = 0; for (const w of set) if (s.set.has(w)) sh++;
        const sc = sh / Math.max(1, Math.min(set.size, s.set.size));
        // Dos palabras en común (y casi la mitad del titular más corto), o el mismo nombre propio poco común
        // al principio de los dos titulares y el mismo día (Injustice, Spyro…).
        const ok = (sh >= 2 && sc >= 0.5) || (sh === 1 && dt < DAY / 2 && tk[0] && tk[0] === s.tk[0] && tk[0].length >= 5 && (df.get(tk[0]) || 0) <= 12);
        if (ok && sc > bestSc) { home = s; bestSc = sc; }
      }
      if (home) home.items.push(x);
      else list.push({ id: x.id, items: [x], tk, set, at: x.at || 0 });
    });
    for (const s of list) {
      // Primero en español (si se leen los dos idiomas), y que la principal tenga foto.
      s.items.sort((a, b) => (a.lang === 'es' ? 0 : 1) - (b.lang === 'es' ? 0 : 1) || (b.img ? 1 : 0) - (a.img ? 1 : 0) || (b.sum.length > 140) - (a.sum.length > 140) || (b.at || 0) - (a.at || 0));
      // La principal: del idioma preferido, con foto y el titular que más se parece a los demás (el más «central»).
      if (s.items.length > 2) {
        const sets = s.items.map((y) => new Set(toks(y.title).filter((w) => !GENERIC.has(w))));
        const cen = sets.map((a, i) => sets.reduce((n, b, j) => (i === j ? n : n + [...a].filter((w) => b.has(w)).length / Math.max(1, a.size)), 0));
        const l0 = s.items[0].lang, okI = s.items.map((y, i) => i).filter((i) => s.items[i].lang === l0 && s.items[i].img);
        if (okI.length) { const bi = okI.sort((a, b) => cen[b] - cen[a])[0]; s.items.unshift(...s.items.splice(bi, 1)); }
      }
      s.main = s.items[0];
      s.img = (s.items.find((y) => y.img) || {}).img || '';
      s.n = s.items.length;
      s.first = Math.min(...s.items.map((y) => y.at || Infinity)) || s.at;
      // Lo que más titulares nombran (y, a igualdad, el nombre más largo): si uno habla de otro juego de pasada, no manda.
      const votes = new Map();
      for (const y of s.items) { const m = matchOf(y.title); if (!m) continue; const k = m.kind + ':' + norm(m.name); const v = votes.get(k) || votes.set(k, { m, n: 0 }).get(k); v.n++; }
      const mm = matchOf(s.main.title), mk = mm ? mm.kind + ':' + norm(mm.name) : '';
      const best = [...votes.entries()].sort((a, b) => b[1].n - a[1].n || a[1].m.p - b[1].m.p || (b[0] === mk) - (a[0] === mk)).map((e) => e[1])[0];
      s.match = best && (best.n * 2 >= s.items.length || s.items.length <= 2 || best.n >= 3) ? best.m : null;
      const text = s.items.map((y) => y.title + ' ' + (y.cats || []).join(' ')).join(' · ');
      s.secs = new Set(SECTIONS.filter((c) => c.re && (c.re.test(text) || s.items.some((y) => y.section === c.id))).map((c) => c.id));
      if (s.match && s.match.games.some((g) => !/^(switch|switch2|steam|pc)$/i.test(g.platform)) && /\b(remaster|remake|vuelve|regresa|returns?|back|aniversario|anniversary|collection|colecci[oó]n|cl[aá]sico)/i.test(text)) s.secs.add('retro');
    }
    return (stories = list);
  }
  function sectionStories(sec) {
    const all = build();
    if (sec === 'guardadas') return P.saved.map((sv) => all.find((s) => s.items.some((y) => y.link === sv.link)) || savedStory(sv)).filter(Boolean);
    let list = sec === 'portada' ? all : sec === 'mias' ? all.filter(isMine) : all.filter((s) => s.secs.has(sec));
    const now = Date.now();
    // Lo más contado de las últimas 36 h primero; tus sagas pesan un poco más.
    const score = (s) => s.n * 3 + (now - s.at < 36 * 3600e3 ? 4 : 0) - (now - s.at) / (6 * 3600e3) + (s.match ? 1 : 0) + (isMine(s) ? 2 : 0) + (s.img ? 1 : -3);
    list = list.slice().sort((a, b) => score(b) - score(a));
    const top = list.slice(0, 4);
    // El resto, primero las de juegos de tu archivo y después por hora.
    const rest = list.slice(4).sort((a, b) => (b.match ? 1 : 0) - (a.match ? 1 : 0) || b.at - a.at);
    return [...top, ...rest].filter((s) => now - s.at < 4 * DAY || sec !== 'portada' || list.length < 12);
  }
  const savedStory = (sv) => ({ id: 'sv:' + sv.link, items: [sv], main: sv, img: sv.img || '', n: 1, at: sv.at || 0, match: matchOf(sv.title), secs: new Set() });
  const sections = () => SECTIONS.filter((c) => c.id !== 'guardadas' || P.saved.length);

  // ---------- Formatos ----------
  function ago(t) {
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'ahora';
    if (m < 60) return `hace ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `hace ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'ayer' : `hace ${d} días`;
  }
  function clock(t) {
    if (!t) return '';
    const d = new Date(t), now = new Date();
    const hm = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return 'Hoy, ' + hm;
    const y = new Date(now); y.setDate(y.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Ayer, ' + hm;
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) + ', ' + hm;
  }
  const srcLine = (s) => (s.n > 1 ? `${s.n} medios` : esc(s.main.srcName));
  const tagHtml = (s) => {
    const mineTag = isMine(s) ? '<span class="nt-tag gold">★ Tu saga</span>' : '';
    const m = s.match;
    const arch = m ? `<span class="nt-tag">Está en relicario · ${esc(plats(m))}</span>` : '';
    return mineTag + arch;
  };
  // Las de la fila (más de doscientas, y grandes) se piden al acercarse a ellas: todas a la vez atascaban la entrada.
  const lazyBg = (s) => (s.img ? ` data-img="${esc(s.img)}"` : '');
  const lazyIo = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (!en.isIntersecting) return;
    lazyIo.unobserve(en.target);
    en.target.style.backgroundImage = `url("${en.target.dataset.img.replace(/"/g, '%22')}")`;
  }), { scrollMargin: '0px 100%' });
  const bg = (s) => (s.img ? ` style="background-image:url('${esc(s.img).replace(/'/g, '%27')}')"` : '');

  // ---------- Portada ----------
  let root = null, sec = 'portada', panel = false, lastFocus = '';
  let view = 'list'; // 'list' | 'read' | 'full'
  function paint() {
    const el = root; if (!el) return;
    el.classList.add('nt-screen');
    const secs = sections();
    if (!secs.some((c) => c.id === sec)) sec = 'portada';
    const list = raw.items.length ? sectionStories(sec) : [];
    const on = feeds().filter((f) => feedOn(f.id) && (P.lang === 'all' || f.lang === P.lang)).length;
    const head = `<header class="nt-head">
        <div class="nt-titles"><div class="hero-kicker">Todo el mundo del videojuego · ${on || 15} ${on === 1 ? 'medio' : 'medios'}${P.lang === 'all' ? ' en español e inglés' : P.lang === 'es' ? ' en español' : ' en inglés'}</div>
          <h1 class="hero-title">Noticias</h1></div>
        <div class="nt-tools"><button type="button" class="nt-pill" data-nav data-act="panel">Idioma: ${esc(langName())}</button><button type="button" class="nt-pill" data-nav data-act="panel">Medios: ${on}</button></div>
      </header>
      <nav class="nt-tabs"><kbd>LB</kbd>${secs.map((c) => `<button type="button" class="nt-tab${c.id === sec ? ' on' : ''}" data-sec="${c.id}">${esc(c.name)}</button>`).join('')}<kbd>RB</kbd></nav>`;
    let body;
    if (!raw.items.length) {
      body = loading || !failed
        ? `<div class="nt-msg"><p>Mirando ${feeds().length || 15} medios…</p></div>`
        : `<div class="nt-msg"><p>${esc(failed)}</p><button type="button" class="btn" data-nav data-act="retry">Volver a intentarlo</button></div>`;
    } else if (!list.length) {
      const why = sec === 'mias' ? 'Todavía no hay noticias de las sagas de tu diario. Marca juegos como jugados o favoritos y aquí saldrán las de sus sagas.'
        : sec === 'guardadas' ? 'No tienes noticias guardadas.' : 'Hoy no hay noticias en esta sección con los medios que tienes puestos.';
      body = `<div class="nt-msg"><p>${esc(why)}</p></div>`;
    } else {
      const [h, ...more] = list;
      const side = more.slice(0, 3), row = more.slice(3);
      body = `<div class="nt-main${side.length ? '' : ' solo'}">
          <button type="button" class="nt-hero" data-nav data-st="${esc(h.id)}"><div class="nt-img"${bg(h)}></div><div class="nt-hero-tx">
            <div class="nt-meta"><span class="hot">${h.n > 1 ? 'Lo más contado' : esc(h.main.srcName)}</span>${h.n > 1 ? ` · ${h.n} medios` : ''} · ${esc(ago(h.at))}</div>
            <h2>${esc(h.main.title)}</h2>
            <div class="nt-chips">${h.match ? `<span class="nt-chip arch">${h.match.games[0].cover ? `<img src="${esc(h.match.games[0].cover)}" alt="">` : ''}Está en relicario: ${esc(h.match.kind === 'saga' ? h.match.name : h.match.name)}</span>` : ''}
              ${h.n > 1 ? `<span class="nt-chip src">${esc(h.items.slice(0, 3).map((y) => y.srcName).join(' · '))}${h.n > 3 ? ` +${h.n - 3}` : ''}</span>` : ''}
              ${isMine(h) ? '<span class="nt-chip gold">★ Tu saga</span>' : ''}</div></div></button>
          ${side.length ? `<div class="nt-side">${side.map((s) => `<button type="button" class="nt-it" data-nav data-st="${esc(s.id)}"><div class="nt-img"${bg(s)}></div>
            <div class="nt-it-tx"><div class="nt-tags"><span class="nt-meta">${srcLine(s)} · ${esc(ago(s.at))}</span>${tagHtml(s)}</div><h3>${esc(s.main.title)}</h3></div></button>`).join('')}</div>` : ''}
        </div>
        ${row.length ? `<section class="nt-rowbox"><h2 class="nt-rowh">${sec === 'portada' ? 'Más noticias' : 'Más'} <small>${row.length} más · las de juegos de tu archivo salen antes</small></h2>
          <div class="nt-row">${row.map((s) => `<button type="button" class="nt-card" data-nav data-st="${esc(s.id)}"><div class="nt-img"${lazyBg(s)}></div>
            <h4>${esc(s.main.title)}</h4><small>${srcLine(s)} · ${esc(ago(s.at))}${s.match ? ' · <b>Está en relicario</b>' : ''}</small></button>`).join('')}</div></section>` : ''}`;
    }
    el.innerHTML = `<div class="nt">${head}${body}</div>${panel ? panelHtml() : ''}`;
    wire(el);
  }
  function wire(el) {
    lazyIo.disconnect();
    el.querySelectorAll('[data-img]').forEach((x) => lazyIo.observe(x));
    el.querySelectorAll('[data-st]').forEach((b) => {
      b.onclick = () => openStory(b.dataset.st);
      b.addEventListener('bs-focus', () => { lastFocus = b.dataset.st; const s = storyById(b.dataset.st); if (s && s.img) B.setBackground('nt-' + s.id, s.img, '#1a1d28'); });
    });
    el.querySelectorAll('[data-sec]').forEach((b) => (b.onclick = () => { setSec(b.dataset.sec); }));
    el.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act, b)));
    el.querySelectorAll('[data-feed]').forEach((b) => (b.onclick = () => toggleFeed(b.dataset.feed)));
  }
  const storyById = (id) => { const all = build(); return all.find((s) => s.id === id) || (id.startsWith('sv:') ? savedStory(P.saved.find((x) => 'sv:' + x.link === id) || {}) : null); };
  function focusList() {
    const el = root; if (!el) return;
    const t = (lastFocus && el.querySelector(`.nt [data-st="${CSS.escape(lastFocus)}"]`)) || el.querySelector('.nt [data-st]') || el.querySelector('.nt [data-nav]');
    if (t) B.focus(t);
  }
  function setSec(id) {
    if (id === sec) return;
    sec = id; lastFocus = ''; B.play('move'); paint(); focusList(); B.hints();
  }
  function stepSec(d) {
    const s = sections(), i = s.findIndex((c) => c.id === sec);
    setSec(s[(i + d + s.length) % s.length].id);
  }

  // ---------- Idioma y medios ----------
  function panelHtml() {
    const f = feeds();
    const row = (x) => `<button type="button" class="nt-feed${feedOn(x.id) ? ' on' : ''}" data-nav data-feed="${esc(x.id)}"><i></i><b>${esc(x.name)}</b><em>${x.lang.toUpperCase()}</em></button>`;
    return `<div class="nt-panel nav-trap"><div class="nt-panel-box">
      <div class="hero-kicker">Noticias</div><h2>Idioma y medios</h2>
      <button type="button" class="nt-lang" data-nav data-act="lang"><span>Idioma</span><b>‹ ${esc(langName())} ›</b></button>
      <div class="nt-feeds"><div><h3>En español</h3>${f.filter((x) => x.lang === 'es').map(row).join('')}</div><div><h3>En inglés</h3>${f.filter((x) => x.lang === 'en').map(row).join('')}</div></div>
      <p class="nt-small">${raw.at ? `Mirado ${esc(ago(raw.at))}${raw.errors && raw.errors.length ? ` · sin respuesta: ${esc(raw.errors.join(', '))}` : ''}.` : ''} Se vuelve a mirar al entrar, como mucho cada 20 minutos.</p>
      <button type="button" class="btn" data-nav data-act="refresh">Mirar ahora</button>
    </div></div>`;
  }
  function openPanel() { panel = true; B.play('accept'); paint(); const t = root.querySelector('.nt-panel [data-nav]'); if (t) B.focus(t); B.hints(); }
  function closePanel() { panel = false; B.play('back'); paint(); focusList(); B.hints(); }
  function repaintPanel(focusSel) { paint(); const t = root.querySelector(focusSel) || root.querySelector('.nt-panel [data-nav]'); if (t) B.focus(t); B.hints(); }
  function cycleLang(d) { const i = LANGS.findIndex(([k]) => k === P.lang); P.lang = LANGS[(i + d + LANGS.length) % LANGS.length][0]; saveP(); B.play('move'); repaintPanel('[data-act="lang"]'); }

  async function act(a, b) {
    if (a === 'panel') return openPanel();
    if (a === 'lang') return cycleLang(1);
    if (a === 'retry' || a === 'refresh') {
      B.play('accept');
      if (a === 'refresh') B.toast('Mirando los medios…');
      if (a === 'retry') { failed = ''; paint(); }
      await load(true);
      if (!root) return;
      if (panel) repaintPanel('[data-act="refresh"]'); else { paint(); focusList(); B.hints(); }
      if (a === 'refresh') B.toast(failed ? failed : 'Noticias al día');
      return;
    }
  }
  function toggleFeed(id) {
    const i = P.off.indexOf(id);
    if (i >= 0) P.off.splice(i, 1);
    else {
      const left = feeds().filter((f) => feedOn(f.id) && f.id !== id);
      if (!left.length) { B.toast('Deja al menos un medio'); return; }
      P.off.push(id);
    }
    saveP(); B.play('move'); repaintPanel(`[data-feed="${CSS.escape(id)}"]`);
  }

  // ---------- Leer ----------
  const R = { st: null, i: 0, el: null, full: null, tok: 0 };
  function openStory(id) {
    const s = storyById(id); if (!s) return;
    B.play('accept');
    R.st = s; R.i = 0; R.full = null;
    B.openScreen('noticia');
  }
  function cur() { return R.st ? R.st.items[R.i] || R.st.main : null; }
  function moreToday() {
    const list = sectionStories(sec).filter((s) => s.id !== (R.st && R.st.id));
    return list.slice(0, 3);
  }
  function paintRead(keepFocus) {
    const el = R.el; if (!el || !R.st) return;
    const s = R.st, x = cur();
    el.classList.add('nt-screen', 'nt-read-screen');
    const m = s.match;
    const saved = P.saved.some((y) => y.link === x.link);
    const more = moreToday();
    el.innerHTML = `<div class="nt-read">
      <div class="nt-art"${bg({ img: x.img || s.img })}></div>
      <div class="nt-text">
        <div class="nt-meta"><span class="hot">${esc(x.srcName)}</span> · ${esc(clock(x.at))} · ${x.lang === 'es' ? 'Español' : 'Inglés'}</div>
        <h1>${esc(x.title)}</h1>
        <p class="nt-sum">${esc(x.sum || 'Este medio no trae resumen: pulsa A para leerla entera.')}</p>
        <div class="nt-acts"><button type="button" class="nt-ab" data-nav data-do="full"><kbd>A</kbd>Leer entera aquí</button>
          ${m ? `<button type="button" class="nt-ab" data-nav data-do="game"><kbd>Y</kbd>${gameLabel(m)}</button>` : ''}
          <button type="button" class="nt-ab" data-nav data-do="save"><kbd>X</kbd>${saved ? 'Quitar de guardadas' : 'Guardar'}</button></div>
        ${m ? `<p class="nt-inarch">Está en relicario: <b>${esc(m.name)}</b> · ${esc(plats(m))}</p>` : ''}
      </div>
      <section class="nt-also"><div class="nt-lbl">${s.n > 1 ? `Lo cuentan ${s.n} medios · LB RB para cambiar` : `Lo cuenta ${esc(x.srcName)}`}</div>
        <div class="nt-srcs">${s.items.map((y, i) => `<button type="button" class="nt-s${i === R.i ? ' cur' : ''}" data-nav data-i="${i}"><b>${esc(y.srcName)}</b><span>${esc(y.title)}</span><em>${y.lang.toUpperCase()}</em></button>`).join('')}</div></section>
      ${more.length ? `<section class="nt-more"><div class="nt-lbl">Más noticias</div><div class="nt-more-row">${more.map((o) => `<button type="button" class="nt-card" data-nav data-st="${esc(o.id)}"><div class="nt-img"${bg(o)}></div><h4>${esc(o.main.title)}</h4></button>`).join('')}</div></section>` : ''}
      ${R.full ? fullHtml() : ''}</div>`;
    el.querySelectorAll('[data-do]').forEach((b) => (b.onclick = () => doRead(b.dataset.do)));
    el.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => setSrc(+b.dataset.i)));
    el.querySelectorAll('.nt-more [data-st]').forEach((b) => (b.onclick = () => { const o = storyById(b.dataset.st); if (!o) return; B.play('accept'); R.st = o; R.i = 0; R.full = null; paintRead(); focusRead(); B.hints(); }));
    el.querySelectorAll('[data-full]').forEach((b) => (b.onclick = () => doRead(b.dataset.full)));
    if (x.img || s.img) B.setBackground('nt-' + s.id, x.img || s.img, '#1a1d28');
    if (!keepFocus) focusRead();
  }
  function focusRead() {
    const el = R.el; if (!el) return;
    const t = R.full ? (el.querySelector('.nt-full [data-nav]')) : el.querySelector('[data-do="full"]');
    if (t) B.focus(t);
    // El botón del final no debe bajar el texto: se empieza a leer por arriba.
    const p = R.full && el.querySelector('.nt-paper'); if (p) p.scrollTop = 0;
  }
  function setSrc(i) {
    if (!R.st || i === R.i || i < 0 || i >= R.st.items.length) return;
    R.i = i; R.full = null; B.play('move'); paintRead(true);
    const t = R.el.querySelector(`[data-i="${i}"]`) || R.el.querySelector('[data-do="full"]'); if (t) B.focus(t);
    B.hints();
  }
  function openGames() {
    const m = R.st && R.st.match; if (!m) return;
    B.play('accept');
    if (m.kind === 'saga') return B.openCollection({ id: 'saga-' + m.saga.key, name: m.saga.name, games: m.saga.games, kicker: 'Saga' });
    if (m.games.length === 1) return B.openGame(m.games[0]);
    B.openCollection({ id: 'noticia-' + norm(m.name).replace(/ /g, '-'), name: m.name, games: m.games, kicker: 'Noticias' });
  }
  function toggleSave() {
    const x = cur(); if (!x) return;
    const i = P.saved.findIndex((y) => y.link === x.link);
    if (i >= 0) { P.saved.splice(i, 1); B.toast('Quitada de guardadas'); }
    else { P.saved.unshift({ link: x.link, title: x.title, srcName: x.srcName, src: x.src, lang: x.lang, img: x.img || (R.st && R.st.img) || '', sum: x.sum, at: x.at }); P.saved = P.saved.slice(0, 200); B.toast('Guardada: la tienes en la sección Guardadas'); }
    saveP(); B.play('accept');
    if (!R.full) { paintRead(true); const t = R.el.querySelector('[data-do="save"]'); if (t) B.focus(t); }
    B.hints();
  }
  function doRead(what) {
    if (what === 'full') return openFull();
    if (what === 'game') return openGames();
    if (what === 'save') return toggleSave();
    if (what === 'web') { const x = cur(); if (x) { B.play('accept'); B.openExternal(x.link); } }
  }

  // ---------- Leerla entera (texto limpio con Readability) ----------
  let readabilityP = null;
  function readability() {
    if (window.Readability) return Promise.resolve(window.Readability);
    if (!readabilityP) readabilityP = new Promise((res, rej) => {
      const sc = document.createElement('script'); sc.src = 'vendor/readability.js';
      sc.onload = () => (window.Readability ? res(window.Readability) : rej(new Error('Readability'))); sc.onerror = () => { readabilityP = null; rej(new Error('Readability')); };
      document.head.appendChild(sc);
    });
    return readabilityP;
  }
  const OK_TAGS = new Set(['P', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'STRONG', 'B', 'EM', 'I', 'IMG', 'BR', 'FIGURE', 'FIGCAPTION']);
  // Del HTML de Readability solo quedan párrafos, títulos, listas, citas e imágenes https; nada de enlaces ni scripts.
  function cleanHtml(html, base) {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const out = document.createElement('div');
    const walk = (src, dst) => {
      for (const n of [...src.childNodes]) {
        if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.textContent)); continue; }
        if (n.nodeType !== 1) continue;
        const tag = n.tagName === 'H1' ? 'H2' : n.tagName === 'H5' || n.tagName === 'H6' ? 'H4' : n.tagName;
        if (tag === 'IMG') {
          let u = n.getAttribute('data-src') || n.getAttribute('data-lazy-src') || n.getAttribute('src') || '';
          const ss = n.getAttribute('srcset') || n.getAttribute('data-srcset');
          if (ss) { const best = ss.split(',').map((p) => p.trim().split(/\s+/)).sort((a, b) => (parseInt(b[1]) || 0) - (parseInt(a[1]) || 0))[0]; if (best && best[0]) u = best[0]; }
          try { u = new URL(u, base).href; } catch (e) { u = ''; }
          if (/^https:\/\//i.test(u) && !/\.(gif|svg)(\?|$)|pixel|tracking|1x1|spacer|avatar|logo/i.test(u)) { const im = document.createElement('img'); im.src = u; im.alt = ''; im.loading = 'lazy'; im.onerror = () => im.remove(); dst.appendChild(im); }
          continue;
        }
        if (/^(SCRIPT|STYLE|IFRAME|FORM|BUTTON|INPUT|SELECT|TEXTAREA|NOSCRIPT|SVG|VIDEO|AUDIO|OBJECT|EMBED|NAV|ASIDE|FOOTER)$/.test(tag)) continue;
        if (OK_TAGS.has(tag)) { const e = document.createElement(tag); walk(n, e); if (tag === 'IMG' || e.textContent.trim() || e.querySelector('img')) dst.appendChild(e); }
        else walk(n, dst); // div, span, a, section…: solo su contenido
      }
    };
    walk(doc.body.firstChild || doc.body, out);
    // Fuera lo que no es la noticia: «Te puede interesar», compartir, formularios de cuenta, la firma del autor…
    const t = (e) => e.textContent.replace(/\s+/g, ' ').trim();
    const cut = [...out.querySelectorAll('h2, h3, h4, p')].find((e) => /^(\d+\s+)?(comentarios|comments|en vidaextra|en 3djuegos|en xataka|te recomendamos|more from|related articles|lee tambi[eé]n)\b/i.test(t(e)));
    if (cut) { let n = cut; while (n && n.parentNode === out) { const nx = n.nextSibling; n.remove(); n = nx; } if (cut.parentNode) cut.remove(); }
    out.querySelectorAll('p, li, h2, h3, h4, blockquote').forEach((e) => {
      const x = t(e);
      if (/^(te puede interesar|lee tambi[eé]n|relacionad[oa]s?|comparte|compartir|suscr[ií]bete|s[ií]guenos|read more|related|advertisement|publicidad|share this|ver en youtube|watch on youtube|image:|author profile|reply$)/i.test(x)
        || /(error: |contraseña|correo electr[oó]nico|reg[ií]strate|inicia sesi[oó]n|iniciar sesi[oó]n|¿ya tienes cuenta|¿todav[ií]a no tienes cuenta|recupera tu acceso|author profile|bluesky reply|sign up|log in)/i.test(x)
        || (x.length > 25 && !/\s/.test(x))) e.remove();
    });
    // Listas de enlaces cortos (menús, «Trucos GTA V», «Guía Minecraft»…)
    out.querySelectorAll('ul, ol').forEach((l) => { const li = [...l.children]; if (li.length >= 4 && li.every((e) => t(e).length < 40)) l.remove(); });
    // La línea «by Fulano 10 mins ago» del principio
    const f = out.querySelector('p'); if (f) f.textContent.replace(/\s+/g, ' ').trim().match(/^.{0,80}\bby [A-Z][\w'’-]+(?: [A-Z][\w'’-]+)?\s*\d+ (mins?|hours?|days?|weeks?) ago\b/) && f.remove();
    // Fuera también la firma del final (última línea corta con el nombre del autor y sus redes)
    const last = [...out.children].pop(); if (last && /\b(staff writer|editor|is a writer|joined|former|he covers|she covers|you can find (him|her|them))\b/i.test(t(last)) && t(last).length < 500) last.remove();
    [...out.querySelectorAll('p, li, h2, h3, h4, ul, ol, blockquote, figure')].forEach((e) => { if (!t(e) && !e.querySelector('img')) e.remove(); });
    return out.innerHTML;
  }
  async function openFull() {
    const x = cur(); if (!x) return;
    B.play('accept');
    const tok = ++R.tok;
    R.full = { state: 'loading', link: x.link };
    paintRead(true); focusRead(); B.hints();
    try {
      const r = await api.noticiaArticle(x.link);
      if (tok !== R.tok) return;
      if (!r || !r.ok) throw new Error((r && r.error) || 'sin respuesta');
      const Rd = await readability();
      // Sin scripts ni atributos on…=: la página solo se lee, nunca se ejecuta.
      const html0 = String(r.html).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
      const doc = new DOMParser().parseFromString(html0, 'text/html');
      const baseEl = doc.createElement('base'); baseEl.href = r.url || x.link; doc.head.prepend(baseEl);
      const art = new Rd(doc, { charThreshold: 300 }).parse();
      if (tok !== R.tok) return;
      const html = art && art.content ? cleanHtml(art.content, r.url || x.link) : '';
      const words = (art && art.textContent ? art.textContent : '').trim().split(/\s+/).length;
      if (!html || words < 60) throw new Error('sin texto');
      R.full = { state: 'ok', link: x.link, html, words };
    } catch (e) {
      if (tok !== R.tok) return;
      console.warn('Noticias: leer entera', e);
      R.full = { state: 'error', link: x.link };
    }
    if (!R.el || B.screen !== 'noticia') return;
    paintRead(true); focusRead(); B.hints();
  }
  function fullHtml() {
    const x = cur(), F = R.full;
    let body;
    if (F.state === 'loading') body = '<p class="nt-wait">Abriendo la noticia…</p>';
    else if (F.state === 'error') body = `<p class="nt-wait">No he podido sacar el texto de esta página. Puedes abrirla en el navegador.</p><button type="button" class="btn" data-nav data-full="web">Abrir en el navegador</button>`;
    else body = `<div class="nt-body">${F.html}</div><p class="nt-end">Fin · <b>${esc(x.srcName)}</b> · ${Math.max(1, Math.round(F.words / 220))} min de lectura</p>
      <button type="button" class="btn" data-nav data-full="web">Abrir en el navegador</button>`;
    return `<div class="nt-full nav-trap"><article class="nt-paper" tabindex="-1">
      <div class="nt-meta"><span class="hot">${esc(x.srcName)}</span> · ${esc(clock(x.at))}</div><h1>${esc(x.title)}</h1>${body}</article></div>`;
  }
  function scrollFull(d, page) {
    const p = R.el && R.el.querySelector('.nt-paper'); if (!p) return;
    p.scrollBy({ top: d * (page ? p.clientHeight * 0.85 : p.clientHeight * 0.22), behavior: 'smooth' });
  }

  // ---------- Registro ----------
  B.registerScreen('noticias', {
    render: (el) => {
      root = el; panel = false; view = 'list';
      if (B.screen === 'noticias') { paint(); setTimeout(focusList); } // al entrar pinta onShow: aquí sería hacerlo dos veces
      const had = raw.items.length, at = raw.at;
      load(false).then(() => { if (root === el && B.screen === 'noticias' && !panel && (raw.at !== at || !had)) { paint(); focusList(); B.hints(); } });
    },
    // (después del foco que pone la app al volver, que va por posición y aquí las fichas cambian de sitio)
    onShow: () => { if (root && B.screen === 'noticias') { paint(); setTimeout(() => { if (B.screen !== 'noticias') return; if (panel) { const t = root.querySelector('.nt-panel [data-nav]'); if (t) B.focus(t); } else focusList(); B.hints(); }); } },
    get crumb() { return ['Explorar', 'Noticias']; },
    hints: () => {
      if (panel) { const f = B.focused; return f && f.dataset.act === 'lang' ? [['◀ ▶', 'Cambiar idioma'], ['A', 'Cambiar idioma'], ['B', 'Cerrar']] : [['A', f && f.dataset.feed ? 'Poner o quitar' : 'Elegir'], ['B', 'Cerrar']]; }
      const f = B.focused, s = f && f.dataset.st ? storyById(f.dataset.st) : null;
      return [['A', s ? 'Leer' : 'Elegir'], ...(s && s.match ? [['Y', gameLabel(s.match)]] : []), ['X', 'Idioma y medios'], ['LB RB', 'Sección'], ['B', 'Volver']];
    },
    onAction(a) {
      if (!root) return false;
      if (panel) {
        const f = B.focused;
        if (a === 'back' || a === 'mark') { closePanel(); return true; }
        if (f && f.dataset.act === 'lang' && (a === 'left' || a === 'right')) { cycleLang(a === 'left' ? -1 : 1); return true; }
        if (a === 'accept' && f && f.dataset.feed) { toggleFeed(f.dataset.feed); return true; }
        if (['prev', 'next', 'pagePrev', 'pageNext'].includes(a)) return true;
        return false;
      }
      if (a === 'prev' || a === 'next') { stepSec(a === 'next' ? 1 : -1); return true; }
      if (a === 'mark') { openPanel(); return true; }
      if (a === 'music') {
        const f = B.focused, s = f && f.dataset.st ? storyById(f.dataset.st) : null;
        if (s && s.match) { R.st = s; R.i = 0; openGames(); return true; }
        return false; // sin juego: Y sigue siendo «Otra canción»
      }
      return false;
    },
  });

  B.registerScreen('noticia', {
    render: (el) => { R.el = el; paintRead(); },
    onShow: () => { if (R.el && B.screen === 'noticia') { paintRead(true); setTimeout(() => { if (B.screen === 'noticia') { focusRead(); B.hints(); } }); } },
    get crumb() { const x = cur(); return ['Explorar', 'Noticias', x ? (x.title.length > 60 ? x.title.slice(0, 58).replace(/\s+\S*$/, '') + '…' : x.title) : 'Noticia']; },
    hints: () => {
      if (R.full) return R.full.state === 'ok' ? [['▲ ▼', 'Leer'], ['LT RT', 'Página'], ['A', 'Abrir en el navegador'], ['B', 'Cerrar']]
        : R.full.state === 'error' ? [['A', 'Abrir en el navegador'], ['B', 'Cerrar']] : [['B', 'Cerrar']];
      const m = R.st && R.st.match, n = R.st ? R.st.items.length : 0;
      const x = cur(), saved = x && P.saved.some((y) => y.link === x.link);
      return [['A', 'Elegir'], ...(m ? [['Y', gameLabel(m)]] : []), ['X', saved ? 'Quitar de guardadas' : 'Guardar'], ...(n > 1 ? [['LB RB', 'Otro medio']] : []), ['B', 'Volver']];
    },
    onAction(a) {
      if (!R.st) return false;
      if (R.full) {
        if (a === 'back') { R.tok++; R.full = null; B.play('back'); paintRead(true); focusRead(); B.hints(); return true; }
        if (R.full.state === 'ok') {
          if (a === 'up' || a === 'down') { scrollFull(a === 'down' ? 1 : -1); return true; }
          if (a === 'pagePrev' || a === 'pageNext') { scrollFull(a === 'pageNext' ? 1 : -1, true); return true; }
          if (a === 'left' || a === 'right') return true;
        }
        if (['prev', 'next', 'mark'].includes(a)) return true;
        return false;
      }
      if (a === 'prev' || a === 'next') { const n = R.st.items.length; if (n > 1) setSrc((R.i + (a === 'next' ? 1 : -1) + n) % n); return true; }
      if (a === 'mark') { toggleSave(); return true; }
      if (a === 'music' && R.st.match) { openGames(); return true; }
      return false;
    },
  });

  // 2.1.0: los titulares de portada, para el panel de Noticias de los apartados (ext/paneles.js)
  window.RelicarioNoticias = { top: (n) => (raw.items.length ? sectionStories('portada').slice(0, n).map((s) => ({ title: s.main.title, img: s.img, src: s.n > 1 ? `${s.n} medios` : s.main.srcName, ago: ago(s.at) })) : []) };
  B.registerExplore({ id: 'noticias', icon: '◉', name: 'Noticias', color: '#7a2e3a', open: () => B.openScreen('noticias'),
    meta: () => { const s = raw.items.length ? build() : []; return s.length ? `${s.length} noticias · ${ago(raw.at)}` : '15 medios en español e inglés'; },
    text: () => 'Lo que pasa hoy en todo el mundo del videojuego: Vandal, 3DJuegos, Eurogamer, IGN, Nintendo Life y diez medios más, en un solo sitio y con mando.' });
  // Que la tarjeta tenga noticias que contar sin esperar: se miran un poco después de arrancar.
  // Y se dejan preparadas (nombres del archivo y noticias juntadas) a ratos libres, para que entrar sea inmediato.
  function prepara() {
    B.enCalma(() => { // 4.11.1: y con la app quieta
      const until = performance.now() + 6;
      if (!(idx && idxLib === B.library)) {
        if (!making || making.lib !== B.library) making = { lib: B.library, steps: makeIndex(B.library) };
        while (!indexStep()) if (performance.now() > until) return prepara();
        return prepara();
      }
      if (raw.items.length) sectionStories('portada');
    });
  }
  setTimeout(() => { load(false).then(prepara).catch(() => {}); }, 8000);
})();
