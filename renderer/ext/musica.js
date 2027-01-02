// relicario 1.3 — Pantalla Música (tipo Spotify): tus canciones agrupadas por juego, consola y compositor, con cola,
// aleatorio, repetir y favoritas. Las canciones son las de tu carpeta de música (Ajustes, o Relicario-datos/music).
// Cada canción se coloca sola por su nombre «Tema - Juego» (lo de después del « - » es el juego); el álbum de las
// etiquetas sirve de apoyo. Si el juego está en el archivo coge su portada y su consola; si no, sale con la carátula
// que trae el mp3, en «Otros juegos». Tus archivos no se tocan. Favoritas y escuchas en usuario/musica.json.
// Se entra por la tarjeta «Música» de Explorar, pulsando el reproductor de arriba o manteniendo Y.
// Mando: A escuchar/entrar · X favorita (en una canción) o aleatorio · Y pausa · LB RB canción anterior/siguiente ·
// mantener Y «Ahora suena» · B volver.
(() => {
  const B = window.Boxshelf, api = window.boxshelf, M = window.Music;
  if (!B || !api || !api.musicTags || !M || !M.playQueue) return;
  const esc = (s) => B.esc(s);

  // ---------- Datos ----------
  let songs = [], albums = [], byFile = new Map(), byUrl = new Map(), loaded = null, folder = '';
  let user = { fav: [], recent: [], plays: {}, fix: {} }; // 1.5.3: fix = {canción: id del juego, o '' = ninguno del archivo}
  // Lo guardado se junta con lo que haya cambiado mientras se leía (no se pisa).
  const leido = Promise.resolve(B.store.get('musica')).then((d) => {
    if (!d || typeof d !== 'object') return;
    const plays = { ...(d.plays || {}) };
    for (const [k, v] of Object.entries(user.plays)) plays[k] = (plays[k] || 0) + v;
    user = { ...d, fav: [...new Set([...(d.fav || []), ...user.fav])], recent: [...new Set([...user.recent, ...(d.recent || [])])].slice(0, 12), plays, fix: { ...(d.fix || {}), ...user.fix } };
    if (raw.length && Object.keys(user.fix).length) build(raw); // tus correcciones mandan
  }).catch(() => {});
  window.addEventListener('beforeunload', () => { if (saveT) { clearTimeout(saveT); B.store.set('musica', user); } });
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => B.store.set('musica', user), 400); };
  let profName = '';
  Promise.resolve(B.store.get('perfil')).then((p) => { profName = (p && p.name) || ''; }).catch(() => {});

  // 1.3.4: comparación flexible (Juanjo: «a veces no pilla bien los nombres si no están iguales iguales»).
  // Sin tildes ni mayúsculas ni signos, «:» = «-», números romanos = arábigos («VII» = «7»), «FF7» = «Final Fantasy 7»…
  const ROMAN = { ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16 };
  const ABBR = { ff: 'final fantasy', loz: 'legend of zelda', smb: 'super mario bros', mgs: 'metal gear solid', kh: 'kingdom hearts',
    dkc: 'donkey kong country', re: 'resident evil', gta: 'grand theft auto', mk: 'mario kart', ssb: 'super smash bros', sotn: 'symphony of the night',
    oot: 'ocarina of time', mm: 'majoras mask', alttp: 'a link to the past', tp: 'twilight princess', ww: 'wind waker', bros: 'bros', pkmn: 'pokemon' };
  // 1.5.1: los Pokémon del archivo vienen en español («Pokemon - Edicion Diamante») y tus canciones en inglés
  // («Pokemon Diamond & Pearl»): se escriben igual para comparar. Solo si el nombre lleva «pokemon».
  const POKE = [[/\brojo fuego\b/g, 'firered'], [/\bfire red\b/g, 'firered'], [/\bverde hoja\b/g, 'leafgreen'], [/\bleaf green\b/g, 'leafgreen'],
    [/\boro heart ?gold\b/g, 'heartgold'], [/\bheart gold\b/g, 'heartgold'], [/\bplata soul ?silver\b/g, 'soulsilver'], [/\bsoul silver\b/g, 'soulsilver'],
    [/\bdiamante\b/g, 'diamond'], [/\bperla\b/g, 'pearl'], [/\bplatino\b/g, 'platinum'], [/\bnegra\b/g, 'black'], [/\bblanca\b/g, 'white'],
    [/\brubi\b/g, 'ruby'], [/\bzafiro\b/g, 'sapphire'], [/\besmeralda\b/g, 'emerald'], [/\brojo\b/g, 'red'], [/\bazul\b/g, 'blue'],
    [/\bamarillo\b/g, 'yellow'], [/\boro\b/g, 'gold'], [/\bplata\b/g, 'silver'], [/\bcristal\b/g, 'crystal'], [/\bverde\b/g, 'green']];
  const poke = (t) => (/\bpokemon\b/.test(t) ? POKE.reduce((x, [re, w]) => x.replace(re, w), t) : t);
  // Palabras de relleno que no cuentan al comparar. 1.5.1: una letra suelta al final SÍ cuenta («Pokemon Y» no es
  // «Pokemon»; antes la «y» se quitaba como si fuera la conjunción y todas las canciones de Pokémon caían ahí).
  const STOP = new Set(['the', 'version', 'edition', 'edicion', 'ed', 'of', 'and', 'a', 'el', 'la', 'los', 'las', 'de', 'del', 'y']);
  const normT = (t) => {
    const w = poke(B.norm(t).replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ')
      .replace(/\b([a-z]{2,4})(\d{1,2})\b/g, '$1 $2')
      .replace(/\b[a-z]+\b/g, (x) => (ROMAN[x] ? String(ROMAN[x]) : ABBR[x] || x)).replace(/\s+/g, ' ').trim()).split(' ');
    return w.filter((x, i) => !STOP.has(x) || (i === w.length - 1 && i > 0 && x.length === 1)).join(' ');
  };
  const OST_WORDS = /\b(original|game|video ?game|sound ?track|soundtrack|ost|music|musica|bgm|sound selection|sound version|complete|collection|the best of|disc \d+|cd ?\d+|ost)\b/g;
  // 4.10.2: se prepara a ratos (B.preparado, app.js), que con el archivo entero paraba la pantalla.
  const indice = B.preparado(() => (B.library.games || []).length, hazIndice);
  const gameIndex = () => indice.ya();
  function* hazIndice() {
    let n = 0; const m = new Map(), cm = new Map(); // cm: sin espacios («Heart Gold» = «HeartGold»)
    for (const g of B.library.games || []) {
      if (++n % 50 === 0) yield;
      const k = normT(g.title); if (!k) continue;
      (m.get(k) || m.set(k, []).get(k)).push(g);
      const c = k.replace(/ /g, ''); (cm.get(c) || cm.set(c, []).get(c)).push(g);
    }
    yield; fuzzyCache.clear();
    const tok = new Map([...m.keys()].map((t) => [t, t.split(' ')]));
    return { m, cm, tok, keys: [...m.keys()].sort((a, b) => b.length - a.length) };
  }
  // Busca un juego por nombre: igual, igual sin espacios («Heart Gold» = «HeartGold»), y si no, por palabras:
  // todas las del nombre están en el título del juego y cubren casi todo («Zelda Ocarina of Time» →
  // «The Legend of Zelda - Ocarina of Time»). 1.5.1: por palabras nunca vale si al título le sobra algo que
  // distingue un juego de otro (un número o una letra suelta: «Pokemon Black» no es «Pokemon Black 2», ni «Pokemon Y»).
  const fuzzyCache = new Map();
  const DISTINCT = /^(\d+|[a-z])$/;
  function lookup(name) {
    const ix = gameIndex(), k = normT(name); if (!k) return null;
    if (ix.m.has(k)) return ix.m.get(k);
    const c = k.replace(/ /g, ''); if (ix.cm.has(c)) return ix.cm.get(c);
    if (fuzzyCache.has(k)) return fuzzyCache.get(k);
    const ws = k.split(' '); let hit = null, score = 0;
    if (ws.length >= 2 || k.length >= 6) {
      for (const t of ix.keys) {
        const ts = ix.tok.get(t); if (ts.length > ws.length + 3) continue;
        let n = 0; for (const w of ws) if (ts.includes(w)) n++;
        if (n < ws.length) continue; // todas las palabras del nombre tienen que estar
        if (ts.some((x) => !ws.includes(x) && DISTINCT.test(x))) continue;
        const sc = n / ts.length;
        if (sc > score || (sc === score && hit && t.length < hit.length)) { score = sc; hit = t; }
      }
    }
    const res = hit && score >= 0.75 ? ix.m.get(hit) : null; // 1.5.1: antes 0.6 («Dark Souls» caía en «Bleach - Dark Souls»)
    fuzzyCache.set(k, res); return res;
  }
  // 1.5.1: nombres dobles («Pokemon Diamond & Pearl», «Pokemon Black and White 2»): si el nombre entero no está,
  // vale la primera versión («Pokemon Diamond») o la segunda («Pokemon Pearl»). Se enseña con tu nombre.
  function lookupPair(name) {
    const m = String(name || '').match(/^(.*\S)\s+(?:&|and|y|\/)\s+(\S.*)$/i); if (!m) return null;
    const left = m[1].trim().split(/\s+/), right = m[2].trim().split(/\s+/);
    if (left.length < 2) return null; // «Mario & Luigi» no se parte
    const tail = right.length > 1 && /^(\d+|[ivx]+)$/i.test(right[right.length - 1]) ? ' ' + right[right.length - 1] : '';
    return lookup(left.join(' ') + tail) || lookup([...left.slice(0, -1), ...right].join(' ')) || (tail && lookup(left.join(' '))) || null;
  }
  // El mejor de varios juegos con el mismo nombre: con portada y el más antiguo.
  let byId = null;
  const gameById = (id) => { const gs = B.library.games || []; if (!byId || byId.n !== gs.length) { byId = new Map(gs.map((g) => [String(g.id), g])); byId.n = gs.length; } return byId.get(String(id)) || null; };
  const best = (list) => list.slice().sort((a, b) => (!!b.cover - !!a.cover) || ((a.year || 9999) - (b.year || 9999)))[0];
  // Busca el juego de una canción. 1.5.1: más estricto; si no hay uno seguro, mejor ninguno (sale con tu nombre y
  // su propia carátula) que uno equivocado. Devuelve el juego con .pair si se encontró por un nombre doble.
  const GENERIC = new Set(['super', 'music', 'collection', 'selection', 'sound', 'arrange', 'arranged', 'vol', 'volume', 'special', 'premium', 'box', 'best', 'digital', 'plus', 'track', 'tracks', 'disc', 'cd']);
  // el álbum puede ser más completo que el nombre del archivo («Pokemon» → «Pokemon Y»), nunca menos
  const sameWords = (k, al) => { const y = al.split(' '); return k.split(' ').every((w) => y.includes(w)); };
  function findGame(name, album) {
    const ix = gameIndex(), k = normT(name);
    const c = k.replace(/ /g, ''), sure = !!k && (ix.m.has(k) || ix.cm.has(c));
    const byName = lookup(name); if (byName) return { g: best(byName), sure };
    const byPair = lookupPair(name); if (byPair) return { g: best(byPair), pair: true, sure: true }; // 1.10.1: con la caja del juego, no la del disco de música
    const al = normT(String(album || '').replace(OST_WORDS, ' ')).replace(OST_WORDS, ' ').replace(/\s+/g, ' ').trim();
    if (al && ix.m.has(al) && (!k || sameWords(k, al))) return { g: best(ix.m.get(al)), sure: true };
    // El álbum es el nombre de un juego y poco más («Donkey Kong Country Super Music Collection»). Solo si no choca
    // con el nombre de tu archivo y lo que sobra del álbum son palabras de relleno.
    if (al && (!k || sameWords(k, al))) for (const t of ix.keys) {
      if (t.length < 6 || !al.startsWith(t + ' ')) continue;
      if (al.slice(t.length).trim().split(' ').every((w) => GENERIC.has(w))) return { g: best(ix.m.get(t)) };
    }
    return null;
  }
  // «Tema - Juego»: el juego es lo de después del primer « - », salvo que otro corte encaje con un juego del archivo.
  function splitName(base) {
    const parts = String(base).split(/\s+[-–—]\s+/);
    if (parts.length < 2) return { theme: base, game: '' };
    for (let i = 1; i < parts.length; i++) {
      const game = parts.slice(i).join(' - ');
      if (lookup(game) || lookupPair(game)) return { theme: parts.slice(0, i).join(' - '), game };
    }
    return { theme: parts[0], game: parts.slice(1).join(' - ') };
  }
  // Mismo compositor escrito de otra forma (en japonés, o abreviado): se juntan con su nombre más conocido.
  const ALIAS = { '近藤浩治': 'Koji Kondo', '植松伸夫': 'Nobuo Uematsu', '光田康典': 'Yasunori Mitsuda', '下村陽子': 'Yoko Shimomura', '桜庭統': 'Motoi Sakuraba',
    '山岡晃': 'Akira Yamaoka', '増田順一': 'Junichi Masuda', '目黒将司': 'Shoji Meguro', '戸高一生': 'Kazumi Totaka', '峰岸透': 'Toru Minegishi', '浜野美奈子': 'Minako Hamano',
    '山本健誌': 'Kenji Yamamoto', '伊藤賢治': 'Kenji Ito', '古代祐三': 'Yuzo Koshiro', '菊田裕樹': 'Hiroki Kikuta', '崎元仁': 'Hitoshi Sakimoto', '岩田匡治': 'Masaharu Iwata',
    '大谷智哉': 'Tomoya Ohtani', '中村正人': 'Masato Nakamura', '一之瀬剛': 'Go Ichinose', '佐藤仁美': 'Hitomi Sato', '横田真人': 'Mahito Yokota',
    '永松亮': 'Ryo Nagamatsu', '山根ミチル': 'Michiru Yamane', '細江慎治': 'Shinji Hosoe', '久石譲': 'Joe Hisaishi',
    'Dave Wise': 'David Wise', 'Koji Kondoh': 'Koji Kondo', 'Kōji Kondō': 'Koji Kondo', 'Nobuo Uemetsu': 'Nobuo Uematsu' };
  const ALIAS_N = new Map(Object.entries(ALIAS).map(([k, v]) => [B.norm(k), v]));
  const splitPeople = (s) => String(s || '').split(/\s*(?:;|\/|,|&|・|、|\bfeat\.?|\bft\.?|\by\b|\band\b)\s*/i).map((x) => x.trim()).filter((x) => x && x.length > 1).map((x) => ALIAS_N.get(B.norm(x)) || x);
  const platName = (id) => ((B.library.platforms || []).find((p) => p.id === id) || {}).name || id;
  const platOf = (id) => (B.library.platforms || []).find((p) => p.id === id) || null;

  function build(items) {
    songs = items.map((it) => {
      const t = it.tags || {};
      const { theme, game: gname } = splitName(it.title);
      // 1.5.3: si tú le dijiste el juego («Cambiar juego»), manda eso siempre
      const own = user.fix && Object.prototype.hasOwnProperty.call(user.fix, it.file || it.url) ? user.fix[it.file || it.url] : undefined;
      const ownG = own ? gameById(own) : null;
      const f = own !== undefined && (ownG || own === '') ? (ownG ? { g: ownG, sure: true } : null) : findGame(gname || t.album || '', t.album), g = f && f.g;
      const gameName = niceTitle(g && !f.pair ? g.title : (gname || cleanAlbum(t.album) || 'Sin juego'));
      const composers = splitPeople(t.composer || t.artist || t.albumArtist);
      return { id: it.file || it.url, url: it.url, file: it.file, title: theme || t.title || it.title, tagTitle: t.title || '',
        game: g, gameName, platform: g ? g.platform : '', composers, album: t.album || '', track: parseInt(t.track, 10) || 0,
        // La carátula que trae tu canción manda (es la que sale bien en el reproductor de arriba); la caja del
        // archivo solo si el nombre coincide de verdad o la canción no trae ninguna.
        art: it.cover || '', cover: (g && g.cover && (f.sure || !it.cover)) ? g.cover : (it.cover || (g && g.cover) || ''), year: (g && g.year) || parseInt(t.year, 10) || 0 };
    });
    const map = new Map();
    for (const s of songs) {
      const key = s.game ? 'g:' + s.game.id + (s.gameName !== niceTitle(s.game.title) ? ':' + normT(s.gameName) : '') : 'n:' + normT(s.gameName);
      if (!map.has(key)) map.set(key, { key, title: s.gameName, game: s.game, platform: s.platform, cover: s.cover, art: s.art, year: s.year, songs: [] });
      const a = map.get(key); a.songs.push(s); if (!a.art && s.art) a.art = s.art; if (!a.cover && s.cover) a.cover = s.cover;
      s.albumKey = key;
    }
    albums = [...map.values()];
    for (const a of albums) {
      a.songs.sort((x, y) => (x.track || 999) - (y.track || 999) || x.title.localeCompare(y.title, 'es'));
      a.composers = [...new Set(a.songs.flatMap((s) => s.composers))];
    }
    albums.sort((a, b) => a.title.localeCompare(b.title, 'es', { numeric: true }));
    byFile = new Map(songs.map((s) => [s.id, s])); byUrl = new Map(songs.map((s) => [s.url, s]));
    fillArt();
    try { paintMini(nowSong()); } catch (e) { /* aún sin reproductor */ }
  }
  // 1.5.1: juegos sin carátula (ni en el archivo ni dentro de la canción): se busca sola por internet, de uno en uno.
  const artFound = new Map(); let artBusy = false;
  function fillArt() {
    for (const a of albums) if (!a.cover && !a.art && artFound.get(a.title)) setArt(a, artFound.get(a.title));
    if (artBusy || !api.musicCover) return;
    const a = albums.find((x) => !x.cover && !x.art && !artFound.has(x.title) && x.title !== 'Sin juego'); if (!a) return;
    artBusy = true;
    Promise.resolve(api.musicCover(a.title)).catch(() => '').then((url) => {
      artFound.set(a.title, url || ''); artBusy = false;
      if (url) {
        for (const x of albums) if (x.title === a.title && !x.cover && !x.art) setArt(x, url);
        // se cambia la letra por la carátula donde se vea, sin repintar (no se pierde dónde estás)
        document.querySelectorAll('.mu-cov[data-cov]').forEach((el) => {
          const x = albumOf(el.dataset.cov); if (!x || !x.art) return;
          const i = el.querySelector('i'); if (!i) return;
          const img = document.createElement('img'); img.className = 'mu-cov-img'; img.alt = ''; img.src = x.art;
          i.replaceWith(img); el.removeAttribute('data-cov');
        });
        const now = nowSong(); if (now && now.albumKey && albumOf(now.albumKey) === a) { paintMini(now); if (B.screen === 'musica') paintPlayer(); }
      }
      fillArt();
    });
  }
  function setArt(a, url) { a.art = url; for (const s of a.songs) if (!s.art) s.art = url; }
  // 1.3.4: los catálogos (y los nombres de archivo, que no admiten «:») separan el subtítulo con « - »
  // («Animal Crossing - Wild World»). En Música se escribe con dos puntos, como en la caja, para que todos se vean igual.
  const niceTitle = (t) => String(t || '').replace(/\s+[-–—]\s+/, ': ');
  const cleanAlbum = (a) => String(a || '').replace(/\s*[([].*?[)\]]\s*/g, ' ').trim();
  function load(force) {
    if (loaded && !force) return loaded;
    const cfg = B.config || {};
    folder = (cfg.music && cfg.music.folder) || '';
    loaded = api.musicTags(folder || undefined).then((items) => { const l = Array.isArray(items) ? items : []; return indice.pronto().then(() => { raw = l; builtFor = -1; ensure(); return songs; }); }).catch(() => songs);
    return loaded;
  }
  // Se vuelve a colocar todo si el archivo ha cambiado (p. ej. la biblioteca terminó de cargar después).
  let raw = [], builtFor = -1;
  function ensure() { const n = (B.library.games || []).length; if (builtFor !== n) { builtFor = n; build(raw); } }
  setTimeout(() => load(), 1500); // con calma, cuando ya ha arrancado todo

  const consoles = () => {
    const m = new Map();
    for (const a of albums) { const k = a.platform || 'otros'; (m.get(k) || m.set(k, []).get(k)).push(a); }
    const order = (B.library.platforms || []).map((p) => p.id);
    return [...m.entries()].sort((a, b) => (a[0] === 'otros') - (b[0] === 'otros') || order.indexOf(a[0]) - order.indexOf(b[0]))
      .map(([id, als]) => ({ id, name: id === 'otros' ? 'Otros juegos' : platName(id), albums: als, songs: als.flatMap((a) => a.songs), color: id === 'otros' ? '#4a4f63' : ((platOf(id) || {}).color || '') }));
  };
  const composers = () => {
    const m = new Map();
    for (const s of songs) for (const c of s.composers) { const k = B.norm(c); if (!m.has(k)) m.set(k, { name: c, songs: [] }); m.get(k).songs.push(s); }
    return [...m.values()].sort((a, b) => b.songs.length - a.songs.length || a.name.localeCompare(b.name, 'es'));
  };
  const isFav = (s) => user.fav.includes(s.id);
  const favSongs = () => user.fav.map((id) => byFile.get(id)).filter(Boolean);
  const albumOf = (k) => albums.find((a) => a.key === k);

  // Duraciones: se leen de una en una (solo los metadatos) la primera vez que se ve la lista.
  const dur = new Map(); let durQ = [], durBusy = false;
  function wantDur(list) { for (const s of list) if (!dur.has(s.url) && !durQ.includes(s)) durQ.push(s); if (!durBusy) runDur(); }
  function runDur() {
    const s = durQ.shift(); if (!s) { durBusy = false; return; }
    durBusy = true;
    const a = new Audio(); a.preload = 'metadata';
    let fin = false; const done = (v) => { if (fin) return; fin = true; a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); dur.set(s.url, v); document.querySelectorAll(`[data-dur="${CSS.escape(s.url)}"]`).forEach((e) => (e.textContent = fmt(v))); setTimeout(runDur, 10); };
    a.onloadedmetadata = () => done(a.duration); a.onerror = () => done(0);
    a.src = s.url;
  }
  const fmt = (t) => (t > 0 && isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : '');

  // ---------- Sonar ----------
  const item = (s) => ({ title: s.title, url: s.url, sid: s.id });
  function playList(list, start = 0, shuffle) {
    if (!list.length) { B.toast('No hay canciones aquí'); return; }
    B.play('accept');
    M.playQueue(list.map(item), shuffle ? -1 : start, { shuffle: !!shuffle });
    if (shuffle !== undefined && M.queue().shuffle !== !!shuffle) M.setShuffle(!!shuffle);
  }
  const nowSong = () => { const c = M.current(); return c ? (c.sid && byFile.get(c.sid)) || (c.url && byUrl.get(c.url)) || null : null; };
  let lastSid = '', lastVez = 0;
  M.onChange((c) => {
    if (M.vez !== lastVez) { lastVez = M.vez; sueltaBarra(); }
    const s = nowSong();
    if (s && c.playing && s.id !== lastSid) {
      lastSid = s.id;
      user.plays[s.id] = (user.plays[s.id] || 0) + 1;
      user.recent = [s.albumKey, ...user.recent.filter((k) => k !== s.albumKey)].slice(0, 12);
      save();
    }
    paintMini(s, c);
    if (B.screen === 'musica' || B.screen === 'musica-ahora') paintPlayer();
  });

  // 1.3.1: para el fondo animado (musica-viz.js): la carátula de lo que suena.
  window.MusicaPantalla = { // 2.1.0: lo que suena, para el panel de Música de los apartados (ext/paneles.js)
    nowInfo: () => { const s = nowSong(); return s ? { title: s.title, game: s.gameName, composers: s.composers, cover: s.cover || s.art } : null; },
    nowCover: () => { const s = nowSong(); const a = s && albumOf(s.albumKey); return a ? a.cover || a.art : ''; },
    // 1.3.1: y el juego de lo que suena (para poner su vídeo de fondo).
    nowGame: () => { const s = nowSong(); const a = s && albumOf(s.albumKey); return (a && a.game) || null; },
    // 2.4.0: tus canciones de un juego, para su ficha (pestaña Música). Valen las colocadas en ese juego y en otra
    // copia con el mismo nombre (otra región u otra consola), así salen en todas sus fichas.
    forGame: (g) => {
      if (!g) return [];
      ensure();
      const k = normT(g.title);
      return songs.filter((s) => s.game && (s.game.id === g.id || (k && normT(s.game.title) === k)))
        .sort((x, y) => (x.track || 999) - (y.track || 999) || x.title.localeCompare(y.title, 'es'));
    },
    durOf: (s) => { wantDur([s]); return fmt(dur.get(s.url)); },
    // 2.15.0: todas tus canciones ya colocadas, para «Adivina la canción» (ext/quiz_cancion.js).
    all: () => load().then(() => { ensure(); return songs; }),
    playSongs: (list, i) => playList(list, i || 0, false),
    isNow: (s) => { const n = nowSong(); return !!(n && s && n.id === s.id); },
    openAlbum: (s) => {
      if (!s || !s.albumKey) return;
      B.play('accept'); B.openScreen('musica');
      setTimeout(() => { if (B.screen === 'musica' && root && albumOf(s.albumKey)) go({ type: 'album', key: s.albumKey }); }, 60);
    },
    // 3.2.0: lo que se lleva el móvil (musica-movil.js): cada canción con su juego ya colocado, y los juegos con su carátula.
    movil: async () => {
      await load(!/^musica/.test(B.screen || '')); ensure(); await leido; // con Música abierta no se vuelve a leer la carpeta
      return {
        canciones: albums.flatMap((a) => a.songs.filter((s) => s.file).map((s) => ({ file: s.file, title: s.title, k: a.key, composers: s.composers }))),
        juegos: albums.map((a) => ({ k: a.key, t: a.title, p: a.platform, pn: a.platform ? platName(a.platform) : '', ps: a.platform ? short(a.platform) : '',
          co: (a.platform && (platOf(a.platform) || {}).color) || '', y: a.year || 0, d: (a.game && a.game.developer) || '', caja: a.game && a.game.cover && (a.cover || a.art) === a.game.cover ? 1 : 0, url: a.cover || a.art || '' })),
        fav: user.fav, nombre: profName,
      };
    },
    ponFav: async (id, on) => {
      await leido; if (!id || user.fav.includes(id) === on) return;
      user.fav = on ? [...user.fav, id] : user.fav.filter((x) => x !== id);
      clearTimeout(saveT); saveT = 0; await B.store.set('musica', user);
      if (B.screen === 'musica') { paintBody(true); if (!document.contains(B.focused)) focusFirst(); } else if (B.screen === 'musica-ahora') paintAhora();
    },
    // 1.5.1: para las pruebas (dónde cae una canción por su nombre y su álbum).
    _place: (title, album) => { const { game } = splitName(title); const f = findGame(game || album || '', album); return f ? { title: f.g.title, platform: f.g.platform, pair: !!f.pair, sure: !!f.sure } : null; } };

  // Reproductor de arriba (junto a la hora): la carátula de lo que suena; al pulsarlo se abre Música.
  function paintMini(s) {
    const mi = document.getElementById('music-indicator'); if (!mi) return;
    let img = mi.querySelector('.mi-cover');
    // 1.5.1: la misma carátula que en la lista de Música (antes iba por su cuenta y a veces no coincidía)
    const al = s && s.albumKey && albumOf(s.albumKey);
    const src = al ? al.cover || al.art || s.art || s.cover : s ? s.art || s.cover : '';
    if (!src) { if (img) img.remove(); return; }
    if (!img) { img = document.createElement('img'); img.className = 'mi-cover'; img.alt = ''; mi.prepend(img); }
    if (img.getAttribute('src') !== src) img.src = src;
  }
  const mi0 = document.getElementById('music-indicator');
  if (mi0) { mi0.classList.add('mu-clickable'); mi0.title = 'Abrir Música'; mi0.addEventListener('click', () => open()); }

  // ---------- Pantalla ----------
  const SECTIONS = [['inicio', '⌂', 'Inicio'], ['todas', '♫', 'Canciones'], ['consolas', '▦', 'Por consola'], ['compositores', '✎', 'Compositores'], ['favoritas', '♥', 'Favoritas'], ['cola', '☰', 'Cola']];
  let root = null, section = 'inicio', view = null, views = [], lastNav = {};
  function open() {
    if (B.screen === 'musica') return;
    B.play('accept');
    B.openScreen('musica');
  }
  const cover = (a, cls = '') => {
    const src = a.cover || a.art || '';
    const portrait = !!(a.game && a.game.cover && src === a.game.cover);
    return `<span class="mu-cov ${cls} ${portrait ? 'is-box' : ''}"${src ? '' : ` data-cov="${esc(a.key || '')}"`}>${src ? `${portrait ? `<img class="mu-cov-bg" src="${esc(src)}" alt="">` : ''}<img class="mu-cov-img" src="${esc(src)}" alt="" loading="lazy">`
      : `<i style="--h:${hue(a.title)}">${esc((a.title || '?').slice(0, 1))}</i>`}${a.platform ? `<b class="mu-tag">${esc(short(a.platform))}</b>` : ''}</span>`;
  };
  const hue = (t) => { let h = 0; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const short = (id) => ({ snes: 'SNES', n64: 'N64', nes: 'NES', ps1: 'PS1', psx: 'PS1', ps2: 'PS2', gc: 'GC', gb: 'GB', gbc: 'GBC', gba: 'GBA', dc: 'DC', nds: 'DS', ds: 'DS', wii: 'Wii', md: 'MD', switch: 'Switch', '3ds': '3DS', psp: 'PSP', neogeo: 'NEO·GEO' }[id] || platName(id));
  const greet = () => { const h = new Date().getHours(); return (h < 6 ? 'Buenas noches' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches') + (profName ? ', ' + profName : ''); };

  function albumCard(a, i, kind = 'al') {
    return `<button type="button" class="mu-card" data-nav data-k="${kind}" data-i="${esc(a.key)}">${cover(a)}
      <b>${esc(a.title)}</b><small>${esc(a.platform ? platName(a.platform) : a.composers.slice(0, 2).join(', ') || 'Otros juegos')}</small></button>`;
  }
  function songRows(list, ctx) {
    const cur = nowSong();
    wantDur(list);
    return `<div class="mu-songs">${list.map((s, i) => `<button type="button" class="mu-song ${cur && cur.id === s.id ? 'now' : ''}" data-nav data-k="song" data-ctx="${ctx}" data-i="${i}">
      <span class="mu-n">${cur && cur.id === s.id ? '<span class="eq"><i></i><i></i><i></i><i></i></span>' : i + 1}</span>
      ${cover({ ...albumOf(s.albumKey), platform: '' }, 'mini')}
      <span class="mu-st"><b>${esc(s.title)}</b><small>${esc([s.gameName, s.composers.join(', ')].filter(Boolean).join(' · '))}</small></span>
      <span class="mu-fav ${isFav(s) ? 'on' : ''}">♥</span><span class="mu-d" data-dur="${esc(s.url)}">${fmt(dur.get(s.url))}</span></button>`).join('')}</div>`;
  }
  let allSort = 'az', allQ = '';
  // Listas de canciones de la vista actual, para A (escuchar desde ahí) y X (favorita).
  let lists = {};

  function body() {
    lists = {};
    const v = view || { type: section };
    if (!songs.length) {
      return `<div class="mu-empty"><div class="hero-kicker">Música</div><h1 class="hero-title">Todavía no hay canciones</h1>
        <p>Pon tus canciones en tu carpeta de música (<b>Relicario-datos\\music</b>, o la que elegiste en Ajustes → Música). Si se llaman <b>«Tema - Juego»</b>, por ejemplo <i>«Gerudo Valley - The Legend of Zelda Ocarina of Time.mp3»</i>, se colocan solas con su juego, su portada y su consola.</p>
        <button type="button" class="museo-chip" data-nav data-k="reload">Volver a mirar</button></div>`;
    }
    if (v.type === 'inicio') {
      const recent = user.recent.map(albumOf).filter(Boolean);
      const quick = [...recent, ...albums.filter((a) => !recent.includes(a)).sort((a, b) => plays(b) - plays(a))].slice(0, 6);
      const cons = consoles(), comps = composers();
      const day = comps.length ? comps[(new Date().getDate() + new Date().getMonth() * 31) % Math.min(comps.length, 8)] : null;
      const dayAlbums = day ? [...new Set(day.songs.map((s) => s.albumKey))].map(albumOf).filter(Boolean) : [];
      return `<h1 class="mu-h1">${esc(greet())}</h1>
        <div class="mu-quick">${quick.map((a) => `<button type="button" class="mu-q" data-nav data-k="al" data-i="${esc(a.key)}">${cover(a, 'mini')}<span><b>${esc(a.title)}</b><small>${esc(a.composers.slice(0, 2).join(', ') || (a.platform ? platName(a.platform) : ''))}</small></span></button>`).join('')}</div>
        <h2 class="mu-h2">Radios por consola <small>todas sus canciones, en aleatorio</small></h2>
        <div class="mu-row">${cons.map((c) => `<button type="button" class="mu-radio" data-nav data-k="radio" data-i="${esc(c.id)}" style="--c:${esc(c.color || 'hsl(' + hue(c.name) + ',45%,35%)')}"><span>RADIO</span><b>${esc(c.id === 'otros' ? 'Otros' : short(c.id))}</b><small>${c.songs.length} ${c.songs.length === 1 ? 'canción' : 'canciones'}</small></button>`).join('')}</div>
        ${day && dayAlbums.length ? `<h2 class="mu-h2">${esc(day.name)} <small>compositor del día</small></h2><div class="mu-row">${dayAlbums.map((a) => albumCard(a)).join('')}</div>` : ''}
        <h2 class="mu-h2">Todos tus juegos <small>${albums.length}</small></h2>
        <div class="mu-grid">${albums.map((a) => albumCard(a)).join('')}</div>`;
    }
    if (v.type === 'todas') { // 2.19.10: todas tus canciones en una lista
      const qn = B.norm(allQ || '');
      let l = songs.filter((s) => !qn || B.norm([s.title, s.gameName, s.composers.join(' ')].join(' ')).includes(qn));
      const t = (s) => B.norm(s.title || ''), g = (s) => B.norm(s.gameName || '~');
      l = l.slice().sort(allSort === 'juego' ? (a, b) => g(a).localeCompare(g(b)) || songs.indexOf(a) - songs.indexOf(b) : (a, b) => t(a).localeCompare(t(b)) || g(a).localeCompare(g(b)));
      lists.t = l;
      return `<header class="mu-head"><span class="mu-avatar big all">♫</span><div><div class="hero-kicker">Tu música</div><h1 class="mu-h1">Todas las canciones</h1>
        <p class="mu-meta">${allQ ? `${l.length} de ${songs.length} · «${esc(allQ)}»` : `${songs.length} ${songs.length === 1 ? 'canción' : 'canciones'} · ${albums.length} ${albums.length === 1 ? 'juego' : 'juegos'}`}</p>
        <div class="mu-btns">${l.length ? '<button type="button" class="mu-btn on" data-nav data-k="playall" data-ctx="t">▶ Escuchar</button><button type="button" class="mu-btn" data-nav data-k="shuffle" data-ctx="t">⤨ Aleatorio</button>' : ''}
        <button type="button" class="mu-btn" data-nav data-k="all-sort">Orden: ${allSort === 'juego' ? 'por juego' : 'A–Z'}</button>
        <button type="button" class="mu-btn" data-nav data-k="all-search">⌕ ${allQ ? 'Cambiar búsqueda' : 'Buscar'}</button>${allQ ? '<button type="button" class="mu-btn" data-nav data-k="all-clear">✕ Ver todas</button>' : ''}</div></div></header>
        ${l.length ? songRows(l, 't') : '<p class="mu-meta">No hay ninguna canción con ese nombre.</p>'}`;
    }
    if (v.type === 'consolas') {
      return `<h1 class="mu-h1">Por consola</h1>${consoles().map((c) => `<h2 class="mu-h2">${esc(c.name)} <small>${c.albums.length} ${c.albums.length === 1 ? 'juego' : 'juegos'} · ${c.songs.length} ${c.songs.length === 1 ? 'canción' : 'canciones'}</small>
        <button type="button" class="mu-mini-btn" data-nav data-k="radio" data-i="${esc(c.id)}">⤨ Aleatorio</button></h2>
        <div class="mu-row">${c.albums.map((a) => albumCard(a)).join('')}</div>`).join('')}`;
    }
    if (v.type === 'compositores') {
      const cs = composers();
      return `<h1 class="mu-h1">Compositores</h1><div class="mu-grid mu-people">${cs.map((c, i) => `<button type="button" class="mu-person" data-nav data-k="comp" data-i="${i}">
        <span class="mu-avatar" style="--h:${hue(c.name)}">${esc(c.name.slice(0, 1))}</span><b>${esc(c.name)}</b><small>${c.songs.length} ${c.songs.length === 1 ? 'canción' : 'canciones'}</small></button>`).join('')}</div>`;
    }
    if (v.type === 'comp') {
      const c = composers().find((x) => B.norm(x.name) === B.norm(v.name)); if (!c) return '';
      lists.c = c.songs;
      return `<header class="mu-head"><span class="mu-avatar big" style="--h:${hue(c.name)}">${esc(c.name.slice(0, 1))}</span><div><div class="hero-kicker">Compositor</div><h1 class="mu-h1">${esc(c.name)}</h1>
        <p class="mu-meta">${c.songs.length} ${c.songs.length === 1 ? 'canción' : 'canciones'} · ${new Set(c.songs.map((s) => s.albumKey)).size} juegos</p>
        <div class="mu-btns"><button type="button" class="mu-btn on" data-nav data-k="playall" data-ctx="c">▶ Escuchar</button><button type="button" class="mu-btn" data-nav data-k="shuffle" data-ctx="c">⤨ Aleatorio</button></div></div></header>
        ${songRows(c.songs, 'c')}`;
    }
    if (v.type === 'favoritas') {
      const f = favSongs(); lists.f = f;
      return `<header class="mu-head"><span class="mu-avatar big fav">♥</span><div><div class="hero-kicker">Tu lista</div><h1 class="mu-h1">Favoritas</h1>
        <p class="mu-meta">${f.length ? `${f.length} ${f.length === 1 ? 'canción' : 'canciones'}` : 'Pulsa X en cualquier canción para guardarla aquí.'}</p>
        ${f.length ? `<div class="mu-btns"><button type="button" class="mu-btn on" data-nav data-k="playall" data-ctx="f">▶ Escuchar</button><button type="button" class="mu-btn" data-nav data-k="shuffle" data-ctx="f">⤨ Aleatorio</button></div>` : ''}</div></header>
        ${songRows(f, 'f')}`;
    }
    if (v.type === 'cola') {
      const q = M.queue();
      if (!q.active || !q.items.length) {
        const c = M.current();
        return `<h1 class="mu-h1">Cola</h1><p class="mu-meta">${c ? 'Ahora suena tu música de fondo, en aleatorio.' : 'No suena nada.'} Elige un juego, una consola o un compositor y lo que pongas aparecerá aquí.</p>`;
      }
      const up = q.items.slice(q.pos).map((it) => byFile.get(it.sid)).filter(Boolean);
      lists.q = up;
      return `<h1 class="mu-h1">Cola</h1><div class="mu-btns" style="margin-bottom:calc(1 * var(--vw))"><button type="button" class="mu-btn" data-nav data-k="mine">Volver a mi música de fondo</button></div><p class="mu-meta">${up.length} ${up.length === 1 ? 'canción' : 'canciones'}${q.shuffle ? ' · aleatorio' : ''} · ${q.repeat === 'one' ? 'repite esta' : q.repeat === 'all' ? 'repite todo' : 'sin repetir'}</p>${songRows(up, 'q')}`;
    }
    if (v.type === 'fix') return fixHtml(v);
    if (v.type === 'album') {
      const a = albumOf(v.key); if (!a) return '';
      lists.a = a.songs;
      const kick = [a.platform ? platName(a.platform) : 'Otros juegos', a.year || '', a.game && a.game.developer].filter(Boolean).join(' · ');
      return `<header class="mu-head mu-album-head">${cover(a, 'big')}<div><div class="hero-kicker">${esc(kick)}</div><h1 class="mu-h1 big">${esc(a.title)}</h1>
        <p class="mu-meta">${a.composers.length ? `<b>${esc(a.composers.join(', '))}</b> · ` : ''}${a.songs.length} ${a.songs.length === 1 ? 'canción' : 'canciones'}</p>
        <div class="mu-btns"><button type="button" class="mu-btn on" data-nav data-k="playall" data-ctx="a">▶ Escuchar</button><button type="button" class="mu-btn" data-nav data-k="shuffle" data-ctx="a">⤨ Aleatorio</button>
        <button type="button" class="mu-btn" data-nav data-k="enqueue" data-ctx="a">＋ A la cola</button>${a.game ? '<button type="button" class="mu-btn" data-nav data-k="ficha">Ver ficha</button>' : ''}<button type="button" class="mu-btn" data-nav data-k="fix">✎ Cambiar juego</button></div></div></header>
        ${songRows(a.songs, 'a')}`;
    }
    return '';
  }
  // 1.5.3: «Cambiar juego»: tú eliges de qué juego es (y qué canciones). Se guarda en usuario/musica.json y manda siempre.
  function candidates(q) {
    const ix = gameIndex(), ws = normT(q).split(' ').filter(Boolean); if (!ws.length) return [];
    const out = [];
    for (const t of ix.keys) {
      const ts = ix.tok.get(t); let n = 0; for (const w of ws) if (ts.includes(w)) n++;
      if (!n) continue;
      const sc = n / Math.max(ws.length, ts.length) + (t === ws.join(' ') ? 1 : 0) + (n === ws.length ? 0.5 : 0);
      for (const g of ix.m.get(t)) out.push([sc, g]);
    }
    out.sort((a, b) => b[0] - a[0] || (!!b[1].cover - !!a[1].cover) || a[1].title.localeCompare(b[1].title));
    const seen = new Set(), res = [];
    for (const [, g] of out) { const k = normT(g.title) + '|' + g.platform; if (seen.has(k)) continue; seen.add(k); res.push(g); if (res.length >= 24) break; }
    return res;
  }
  function fixHtml(v) {
    const a = albumOf(v.key) || {}, list = v.ids.map((id) => byFile.get(id)).filter(Boolean);
    v.name = v.name || a.title || '';
    const q = v.q || v.name, gs = candidates(q), anyOwn = v.ids.some((id) => user.fix[id] !== undefined);
    return `<header class="mu-head"><div><div class="hero-kicker">Cambiar juego</div><h1 class="mu-h1">¿De qué juego ${list.length === 1 ? 'es esta canción' : 'son estas canciones'}?</h1>
      <p class="mu-meta">Elige el juego y se quedará así siempre. ${list.length > 1 ? 'Desmarca las canciones que no sean de él.' : ''}</p>
      ${list.length > 1 ? `<div class="mu-btns mu-fx-songs">${list.map((s, i) => `<button type="button" class="mu-btn mu-fx-song ${v.pick.includes(s.id) ? 'on' : ''}" data-nav data-k="fx-song" data-i="${i}">${v.pick.includes(s.id) ? '✓ ' : ''}${esc(s.title)}</button>`).join('')}</div>` : ''}
      <div class="mu-btns" style="margin-top:calc(.8 * var(--vw))"><button type="button" class="mu-btn" data-nav data-k="fx-search">⌕ Buscar otro nombre</button>
      <button type="button" class="mu-btn" data-nav data-k="fx-none">No está en el archivo (carátula de la canción)</button>
      ${anyOwn ? '<button type="button" class="mu-btn" data-nav data-k="fx-auto">Que se coloque sola otra vez</button>' : ''}</div></div></header>
      <h2 class="mu-h2">Juegos que se parecen a «${esc(q)}» <small>${gs.length ? gs.length : 'ninguno: busca otro nombre'}</small></h2>
      <div class="mu-grid">${gs.map((g) => `<button type="button" class="mu-card ${a.game && a.game.id === g.id ? 'mu-fx-now' : ''}" data-nav data-k="fx-game" data-i="${esc(g.id)}">${cover({ key: '', title: g.title, game: g, cover: g.cover, platform: g.platform })}
        <b>${esc(niceTitle(g.title))}</b><small>${esc(platName(g.platform))}${g.year ? ' · ' + g.year : ''}${a.game && a.game.id === g.id ? ' · ahora' : ''}</small></button>`).join('')}</div>`;
  }
  function repaintFix(b) {
    const i = b.dataset.i; paintBody(true);
    const t = root.querySelector(`.mu-body [data-k="fx-song"][data-i="${i}"]`); if (t) B.focus(t);
  }
  const plays = (a) => a.songs.reduce((n, s) => n + (user.plays[s.id] || 0), 0);

  // 5.18.0 (Juanjo): saltar a cualquier parte de la canción, tipo Spotify. Con ratón se pulsa o se arrastra la barra;
  // con mando, LT / RT desde cualquier sitio de Música, o ◀ ▶ con la barra enfocada (mantener = cada vez más deprisa).
  // Mientras se mueve solo cambia la barra; la canción salta al soltar, para que no suene a trozos.
  const BARRA = `<span class="mu-t0"></span><i class="mu-bar" data-nav data-k="seek" title="Pulsa en cualquier punto para ir ahí"><em></em><b></b><u></u></i><span class="mu-t1"></span>`;
  const reloj = (x) => fmt(x) || '0:00';
  let salto = null, arrastra = null, paso = { a: '', at: 0, desde: 0 };
  function apunta(t, espera) { // espera = ms sin tocar nada hasta que la canción salta; sin espera, hay que llamar a salta()
    const d = M.time().d; if (!d) return false;
    if (salto) clearTimeout(salto.id);
    salto = { t: Math.max(0, Math.min(d - 1, t)), vez: M.vez };
    if (espera) salto.id = setTimeout(salta, espera);
    pintaBarras(); return true;
  }
  function salta() {
    if (!salto) return;
    if (salto.vez !== M.vez) { sueltaBarra(); pintaBarras(); return; } // mientras tanto ha empezado otra canción
    clearTimeout(salto.id); M.seek(salto.t);
    const s = salto; s.id = setTimeout(() => { if (salto === s) { salto = null; pintaBarras(); } }, 250); // sin esto la barra iría «patinando» hasta el sitio
  }
  function sueltaBarra() { // la canción ha cambiado: lo que se estuviera moviendo era de la anterior
    if (salto) clearTimeout(salto.id);
    salto = null; paso.a = '';
    if (arrastra) arrastra.fin();
  }
  function mueve(dir, seg) {
    const now = performance.now(), { t, d } = M.time();
    if (!d) { B.toast(M.current() ? 'Aún no se puede mover esta canción' : 'No suena nada'); return; }
    const a = dir + '|' + seg, sigue = paso.a === a && now - paso.at < 150;
    const de = salto ? salto.t : t;
    if (!sigue) paso.desde = now;
    const ritmo = Math.max(15, d / 8) * (now - paso.desde > 1500 ? 2 : 1);
    const n = sigue ? ((now - paso.at) / 1000) * ritmo : seg;
    paso = { a, at: now, desde: paso.desde };
    apunta(de + dir * n, sigue ? 200 : 450); // la primera espera más: entre la pulsación y la repetición pasan 380 ms
  }
  function wireBarra(el) {
    const bar = el.querySelector('.mu-bar'); if (!bar) return;
    const en = (e, r) => Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width || 1)));
    bar.onclick = (e) => { if (!e.detail) control('c-toggle'); }; // A del mando; el ratón va por pointerdown
    bar.addEventListener('pointermove', (e) => {
      const d = M.time().d, f = en(e, bar.getBoundingClientRect());
      bar.style.setProperty('--raton', f * 100 + '%'); bar.querySelector('u').textContent = d ? reloj(f * d) : '';
    });
    bar.addEventListener('pointerdown', (e) => {
      const d = M.time().d; if (e.button || !d) return;
      e.preventDefault(); B.focus(bar);
      if (arrastra) arrastra.fin();
      const r = bar.getBoundingClientRect(), va = (x) => apunta(en(x, r) * d);
      // En window y no en la barra: el reproductor se repinta (pausa, favorita…) y se llevaría el arrastre.
      const suelta = (x) => { arrastra.fin(); if (x.type === 'pointerup') salta(); else { salto = null; pintaBarras(); } };
      arrastra = { fin: () => { window.removeEventListener('pointermove', va); window.removeEventListener('pointerup', suelta); window.removeEventListener('pointercancel', suelta); arrastra = null; pintaBarras(); } };
      window.addEventListener('pointermove', va); window.addEventListener('pointerup', suelta); window.addEventListener('pointercancel', suelta);
      va(e);
    });
  }
  // Lo común a las dos pantallas de Música. Devuelve true si la acción era para la barra.
  function accionBarra(a) {
    if (a === 'pagePrev' || a === 'pageNext') { mueve(a === 'pageNext' ? 1 : -1, 10); return true; }
    const f = B.focused, k = f && f.dataset.k, scr = f && f.closest('.mu-screen'), boton = scr && scr.querySelector('.mu-ic.play');
    if (k === 'seek') {
      if (a === 'left' || a === 'right') { mueve(a === 'right' ? 1 : -1, 5); return true; }
      if (boton && a === (B.screen === 'musica' ? 'up' : 'down')) { B.focus(boton); B.play('move'); return true; }
    }
    // La barra es tan ancha como la lista de abajo: sin esto, subir desde la primera se saltaría los botones.
    if (k === 'up' && a === 'up' && f.dataset.i === '0' && boton) { B.focus(boton); B.play('move'); return true; }
    return false;
  }

  function playerHtml() {
    const s = nowSong(), c = M.current(), q = M.queue();
    const a = s ? albumOf(s.albumKey) : null;
    return `<div class="mu-np">${a ? cover({ ...a, platform: '' }, 'mini') : '<span class="mu-cov mini"><i>♪</i></span>'}
      <span class="mu-st"><b>${esc(s ? s.title : c ? c.title : 'No suena nada')}</b><small>${esc(s ? [s.gameName, s.composers.join(', ')].filter(Boolean).join(' · ') : '')}</small></span></div>
      <div class="mu-ctrl"><div class="mu-btns-row">
        <button type="button" class="mu-ic ${q.shuffle ? 'on' : ''}" data-nav data-k="c-shuffle" title="Aleatorio">⤨</button>
        <button type="button" class="mu-ic" data-nav data-k="c-prev" title="Anterior">⏮</button>
        <button type="button" class="mu-ic play" data-nav data-k="c-toggle" title="Pausa">${c && c.playing ? '❚❚' : '▶'}</button>
        <button type="button" class="mu-ic" data-nav data-k="c-next" title="Siguiente">⏭</button>
        <button type="button" class="mu-ic ${q.repeat !== 'off' ? 'on' : ''}" data-nav data-k="c-repeat" title="Repetir">${q.repeat === 'one' ? '↻¹' : '↻'}</button></div>
        <div class="mu-prog">${BARRA}</div></div>
      <div class="mu-side"><button type="button" class="mu-ic wide" data-nav data-k="ahora">Ahora suena</button></div>`;
  }
  function paintPlayer() {
    const el = root && root.querySelector('.mu-player');
    if (el && B.screen === 'musica') {
      const k = B.focused && el.contains(B.focused) ? B.focused.dataset.k : null;
      el.innerHTML = playerHtml(); wire(el); pintaBarras();
      if (k) { const t = el.querySelector(`[data-k="${k}"]`); if (t) B.focus(t); }
      // la canción que suena, marcada en la lista
      const s = nowSong();
      root.querySelectorAll('.mu-song').forEach((r) => {
        const l = lists[r.dataset.ctx], it = l && l[+r.dataset.i], on = !!(s && it && it.id === s.id);
        if (on !== r.classList.contains('now')) { r.classList.toggle('now', on); r.querySelector('.mu-n').innerHTML = on ? '<span class="eq"><i></i><i></i><i></i><i></i></span>' : +r.dataset.i + 1; }
      });
      if (section === 'cola' && !view) paintBody(true);
    }
    if (B.screen === 'musica-ahora') paintAhora();
    fondoSuena();
  }
  // El fondo es el del juego que suena. Al ir pasando por los juegos no cambia con cada uno: espera a que te pares.
  let fondoT = 0;
  const fondoDe = (a) => { if (a && (B.screen === 'musica' || B.screen === 'musica-ahora')) B.setBackground('mu-' + a.key, a.cover || a.art, '#203040'); };
  const fondoSuena = () => { const s = nowSong(); if (s) { clearTimeout(fondoT); fondoDe(albumOf(s.albumKey)); } };
  let tick = 0;
  function pintaBarras() {
    const t = M.time(), ya = salto ? salto.t : t.t;
    document.querySelectorAll('.mu-prog').forEach((p) => {
      p.classList.toggle('mueve', !!salto); p.classList.toggle('coge', !!arrastra); p.classList.toggle('quieta', !t.d);
      p.style.setProperty('--va', (t.d ? Math.min(100, (ya / t.d) * 100) : 0) + '%');
      p.querySelector('.mu-t0').textContent = reloj(ya); p.querySelector('.mu-t1').textContent = fmt(t.d);
      if (salto) { p.querySelector('.mu-bar').style.setProperty('--raton', 'var(--va)'); p.querySelector('u').textContent = reloj(ya); }
    });
  }
  function progress() {
    pintaBarras();
    if (B.screen === 'musica' || B.screen === 'musica-ahora') tick = setTimeout(progress, 500); else tick = 0;
  }

  function paint() {
    if (!root) return;
    root.innerHTML = `<div class="mu">
      <nav class="mu-nav">${SECTIONS.map(([id, ic, n]) => `<button type="button" class="mu-sec ${id === section ? 'on' : ''}" data-nav data-k="sec" data-i="${id}"><span>${ic}</span>${n}</button>`).join('')}
        <div class="mu-count">${songs.length ? `${albums.length} ${albums.length === 1 ? 'juego' : 'juegos'}<br>${songs.length} ${songs.length === 1 ? 'canción' : 'canciones'} · ${consoles().filter((c) => c.id !== 'otros').length} consolas` : ''}</div></nav>
      <div class="mu-body"></div>
      <div class="mu-player"></div></div>`;
    paintBody();
    const pl = root.querySelector('.mu-player'); pl.innerHTML = playerHtml(); wire(pl);
    wire(root.querySelector('.mu-nav'));
    if (!tick) progress();
  }
  function paintBody(keep) {
    const el = root.querySelector('.mu-body'); if (!el) return;
    const st = el.scrollTop;
    el.innerHTML = body(); wire(el);
    if (keep) el.scrollTop = st;
    root.querySelectorAll('.mu-sec').forEach((b) => b.classList.toggle('on', b.dataset.i === section));
  }
  function wire(el) {
    el.querySelectorAll('[data-k]').forEach((b) => {
      b.onclick = () => act(b);
      b.addEventListener('bs-focus', () => {
        const sc = b.closest('.mu-row');
        if (sc) b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        clearTimeout(fondoT);
        if (b.dataset.k === 'al') fondoT = setTimeout(() => fondoDe(albumOf(b.dataset.i)), 700);
        B.hints();
      });
    });
    wireBarra(el);
  }
  function focusFirst(sel) {
    const t = (sel && root.querySelector(sel)) || root.querySelector('.mu-body [data-nav]') || root.querySelector('[data-nav]');
    if (t) B.focus(t);
  }
  function go(v) { // entra en una vista (álbum, compositor) guardando dónde estabas
    views.push({ view, section, focus: B.focused && B.focused.dataset.i, k: B.focused && B.focused.dataset.k, scroll: root.querySelector('.mu-body').scrollTop });
    const luego = v.type === 'album' && window.Transiciones && Transiciones.musica(root); // antes de repintar
    view = v; paintBody(); root.querySelector('.mu-body').scrollTop = 0; focusFirst('.mu-btn');
    if (luego) luego();
  }
  function goBack() {
    const p = views.pop(); if (!p) return false;
    const luego = view && view.type === 'album' && p.k === 'al' && window.Transiciones && Transiciones.musica(root);
    view = p.view; section = p.section; paintBody(); root.querySelector('.mu-body').scrollTop = p.scroll || 0;
    focusFirst(p.focus != null ? `.mu-body [data-k="${p.k}"][data-i="${CSS.escape(String(p.focus))}"]` : null);
    if (luego) luego();
    return true;
  }
  function act(b) {
    const k = b.dataset.k, i = b.dataset.i;
    if (k === 'sec') { if (section !== i || view) { section = i; view = null; views = []; B.play('move'); paintBody(); } focusFirst(); return; }
    if (k === 'all-sort') { allSort = allSort === 'juego' ? 'az' : 'juego'; B.play('move'); paintBody(true); focusFirst('.mu-body [data-k="all-sort"]'); return; }
    if (k === 'all-search') { B.play('accept'); B.nameEditor(root.querySelector('.mu-body'), { label: 'Canción, juego o compositor', value: allQ }, (q) => { allQ = (q || '').trim(); paintBody(); focusFirst(allQ ? '.mu-body .mu-song' : '.mu-body [data-k="all-search"]'); }); return; }
    if (k === 'all-clear') { allQ = ''; B.play('move'); paintBody(); focusFirst('.mu-body [data-k="all-search"]'); return; }
    if (k === 'al') { B.play('accept'); return go({ type: 'album', key: i }); }
    if (k === 'comp') { B.play('accept'); const c = composers()[+i]; return c && go({ type: 'comp', name: c.name }); }
    if (k === 'radio') { const c = consoles().find((x) => x.id === i); if (c) { playList(c.songs, 0, true); B.toast(`Radio ${c.name}`); } return; }
    if (k === 'song') { const l = lists[b.dataset.ctx] || []; if (b.dataset.ctx === 'q') { const q = M.queue(); M.jump(q.pos + +i); B.play('accept'); return; } return playList(l, +i, false); }
    if (k === 'playall') return playList(lists[b.dataset.ctx] || [], 0, false);
    if (k === 'shuffle') return playList(lists[b.dataset.ctx] || [], 0, true);
    if (k === 'enqueue') { const l = lists[b.dataset.ctx] || []; M.enqueue(l.map(item)); B.play('accept'); B.toast(`${l.length} ${l.length === 1 ? 'canción' : 'canciones'} a la cola`); return; }
    if (k === 'fix') { const a = view && albumOf(view.key); if (a) { B.play('accept'); go({ type: 'fix', key: a.key, ids: a.songs.map((x) => x.id), pick: a.songs.map((x) => x.id), q: '' }); } return; }
    if (k === 'fx-song') { const id = view.ids[+i]; view.pick = view.pick.includes(id) ? view.pick.filter((x) => x !== id) : [...view.pick, id]; B.play('move'); repaintFix(b); return; }
    if (k === 'fx-search') { B.play('accept'); B.nameEditor(root.querySelector('.mu-body'), { label: 'Nombre del juego', value: view.q || view.name || '' }, (q) => { view.q = q; paintBody(); focusFirst('.mu-body [data-k="fx-game"]'); }); return; }
    if (k === 'fx-game' || k === 'fx-none' || k === 'fx-auto') {
      if (!view.pick.length) { B.toast('Elige al menos una canción'); return; }
      const v = view;
      for (const id of v.pick) { if (k === 'fx-auto') delete user.fix[id]; else user.fix[id] = k === 'fx-none' ? '' : i; }
      save(); build(raw); B.play('accept');
      const s0 = byFile.get(v.pick[0]);
      views.pop(); // fuera del buscador
      const prev = views.pop();
      view = s0 ? { type: 'album', key: s0.albumKey } : (prev ? prev.view : null);
      if (!view && prev) section = prev.section;
      paintBody(); root.querySelector('.mu-body').scrollTop = 0; focusFirst('.mu-btn');
      paintMini(nowSong()); paintPlayer();
      B.toast(k === 'fx-auto' ? 'Vuelve a colocarse sola' : 'Guardado: se quedará así');
      return;
    }
    if (k === 'ficha') { const a = view && albumOf(view.key); if (a && a.game) { B.play('accept'); B.openGame(a.game); } return; }
    if (k === 'reload') { B.play('accept'); load(true).then(() => { paint(); focusFirst(); B.toast(songs.length ? `${songs.length} canciones` : 'No hay canciones en la carpeta'); }); return; }
    if (k === 'mine') { B.play('accept'); M.backToMine(); setTimeout(() => { paintBody(); focusFirst(); }, 100); return; }
    if (k === 'ahora') { B.play('accept'); B.openScreen('musica-ahora'); return; }
    control(k);
  }
  function control(k) {
    if (k === 'c-toggle') M.toggle();
    if (k === 'c-next') M.next();
    if (k === 'c-prev') { if (M.libMode) M.prev(); else B.toast('Pon un juego o una lista para ir hacia atrás'); }
    if (k === 'c-shuffle') { const on = M.setShuffle(!M.queue().shuffle); B.toast(on ? 'Aleatorio' : 'En orden'); }
    if (k === 'c-repeat') { const r = M.cycleRepeat(); B.toast(r === 'one' ? 'Repite esta canción' : r === 'all' ? 'Repite todo' : 'Sin repetir'); }
    B.play('move'); paintPlayer();
  }
  function toggleFav(s) {
    if (!s) return;
    user.fav = isFav(s) ? user.fav.filter((x) => x !== s.id) : [...user.fav, s.id]; save();
    B.play('accept'); B.toast(isFav(s) ? '♥ En Favoritas' : 'Quitada de Favoritas');
    document.querySelectorAll('.mu-song').forEach((r) => { const l = lists[r.dataset.ctx], it = l && l[+r.dataset.i]; if (it && it.id === s.id) r.querySelector('.mu-fav').classList.toggle('on', isFav(s)); });
    if (B.screen === 'musica-ahora') paintAhora();
    // En Favoritas, la que quitas desaparece de la lista.
    if (B.screen === 'musica' && section === 'favoritas' && !view && !isFav(s)) {
      const i = B.focused && B.focused.dataset.k === 'song' ? +B.focused.dataset.i : 0;
      paintBody(true);
      const rows = root.querySelectorAll('.mu-song');
      focusFirst(rows.length ? `.mu-song[data-i="${Math.min(i, rows.length - 1)}"]` : null);
    }
  }
  const focusedSong = () => { const f = B.focused; if (!f || f.dataset.k !== 'song') return null; const l = lists[f.dataset.ctx]; return l && l[+f.dataset.i]; };

  B.registerScreen('musica', {
    render: (el) => {
      root = el; el.classList.add('mu-screen'); view = null; views = [];
      ensure(); paint(); setTimeout(() => focusFirst());
      const sig = songs.map((x) => x.id + x.albumKey).join('|');
      load(true).then(() => { if (root === el && B.screen === 'musica' && songs.map((x) => x.id + x.albumKey).join('|') !== sig) { paint(); focusFirst(); } });
    },
    onShow: () => { if (root && B.screen === 'musica') { paintPlayer(); if (section === 'cola' || (view && view.type === 'album')) paintBody(true); if (!tick) progress(); } },
    get crumb() { return ['Música']; },
    hints: () => {
      if (B.nameEditorOpen && B.nameEditorOpen()) return [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['Start', 'Guardar'], ['B', 'Cancelar']];
      const f = B.focused, k = f && f.dataset.k, c = M.current();
      if (k === 'seek') return [['◀ ▶', 'Mover la canción'], ['Y', c && c.playing ? 'Pausa' : 'Seguir'], ['LB RB', 'Canción'], ['B', 'Volver']];
      const h = [['A', k === 'song' ? 'Escuchar' : k === 'radio' ? 'Radio' : 'Elegir']];
      if (k === 'song') h.push(['X', focusedSong() && isFav(focusedSong()) ? 'Quitar ♥' : 'Favorita']);
      else if (k === 'al' || k === 'radio') h.push(['X', 'Aleatorio']);
      h.push(['Y', c && c.playing ? 'Pausa' : 'Seguir'], ['LB RB', 'Canción'], ['LT RT', 'Atrás / adelante'], ['B', 'Volver']);
      return h;
    },
    onAction(a) {
      if (B.nameEditorAction && B.nameEditorAction(a)) return true;
      if (accionBarra(a)) return true;
      if (a === 'back') { if (goBack()) { B.play('back'); return true; } return false; }
      if (a === 'music') { M.toggle(); setTimeout(() => { paintPlayer(); B.hints(); }, 60); return true; }
      if (a === 'musicHold') { B.play('accept'); B.openScreen('musica-ahora'); return true; }
      if (a === 'next') { M.next(); return true; }
      if (a === 'prev') { if (M.libMode) M.prev(); return true; }
      if (a === 'mark') {
        const f = B.focused, k = f && f.dataset.k;
        if (k === 'song') { toggleFav(focusedSong()); B.hints(); return true; }
        if (k === 'al') { const al = albumOf(f.dataset.i); if (al) playList(al.songs, 0, true); return true; }
        if (k === 'radio') { act(f); return true; }
        return true;
      }
      return false;
    },
  });

  // ---------- Ahora suena ----------
  let ahora = null, ahoraFresh = false;
  function paintAhora() {
    if (!ahora) return;
    if (ahoraFresh && B.focused && ahora.contains(B.focused)) B.focused.classList.remove('focused');
    const s = nowSong(), c = M.current(), q = M.queue(), a = s ? albumOf(s.albumKey) : null;
    const up = q.active ? q.items.slice(q.pos + 1, q.pos + 6).map((it) => byFile.get(it.sid)).filter(Boolean) : [];
    const kick = a ? [a.platform ? platName(a.platform) : 'Otros juegos', a.year || '', a.game && a.game.developer].filter(Boolean).join(' · ') : '';
    const k = !ahoraFresh && B.focused && ahora.contains(B.focused) ? B.focused.dataset.k + '|' + (B.focused.dataset.i || '') : 'c-toggle|';
    ahora.innerHTML = `<div class="mu-ahora">${a ? cover({ ...a, platform: '' }, 'huge') : '<span class="mu-cov huge"><i>♪</i></span>'}
      <div class="mu-ahora-info"><div class="hero-kicker">${esc(kick)}</div><h1 class="mu-h1 huge">${esc(s ? s.title : c ? c.title : 'No suena nada')}</h1>
        <p class="mu-meta big">${esc(s ? s.gameName : '')}${s && s.composers.length ? ` · <b>${esc(s.composers.join(', '))}</b>` : ''}</p>
        <div class="mu-prog big">${BARRA}</div>
        <div class="mu-btns-row big">
          <button type="button" class="mu-ic ${q.shuffle ? 'on' : ''}" data-nav data-k="c-shuffle">⤨</button>
          <button type="button" class="mu-ic" data-nav data-k="c-prev">⏮</button>
          <button type="button" class="mu-ic play" data-nav data-k="c-toggle">${c && c.playing ? '❚❚' : '▶'}</button>
          <button type="button" class="mu-ic" data-nav data-k="c-next">⏭</button>
          <button type="button" class="mu-ic ${q.repeat !== 'off' ? 'on' : ''}" data-nav data-k="c-repeat">${q.repeat === 'one' ? '↻¹' : '↻'}</button>
          ${s ? `<button type="button" class="mu-ic fav ${isFav(s) ? 'on' : ''}" data-nav data-k="c-fav">♥</button>` : ''}
          ${a && a.game ? '<button type="button" class="mu-ic wide" data-nav data-k="c-ficha">Ver ficha</button>' : ''}</div>
        <h2 class="mu-h2">A continuación <small>${q.active ? (q.shuffle ? 'aleatorio' : 'en orden') : 'tu música de fondo, en aleatorio'}</small></h2>
        <div class="mu-next">${up.map((x, i) => `<button type="button" class="mu-song" data-nav data-k="up" data-i="${i}">${cover({ ...albumOf(x.albumKey), platform: '' }, 'mini')}
          <span class="mu-st"><b>${esc(x.title)}</b><small>${esc([x.gameName, x.composers.join(', ')].filter(Boolean).join(' · '))}</small></span><span class="mu-d" data-dur="${esc(x.url)}">${fmt(dur.get(x.url))}</span></button>`).join('')}</div>
      </div></div>`;
    wantDur(up); ahoraFresh = false;
    ahora.querySelectorAll('[data-k]').forEach((b) => {
      b.onclick = () => {
        const kk = b.dataset.k;
        if (kk === 'up') { M.jump(q.pos + 1 + +b.dataset.i); B.play('accept'); return; }
        if (kk === 'c-fav') return toggleFav(nowSong());
        if (kk === 'c-ficha') { const al = nowSong() && albumOf(nowSong().albumKey); if (al && al.game) { B.play('accept'); B.openGame(al.game); } return; }
        control(kk);
      };
      b.addEventListener('bs-focus', () => B.hints());
    });
    wireBarra(ahora); pintaBarras();
    const [fk, fi] = k.split('|');
    const t = ahora.querySelector(`[data-k="${fk}"]${fi ? `[data-i="${fi}"]` : ''}`) || ahora.querySelector('[data-k="c-toggle"]');
    if (t && B.screen === 'musica-ahora') B.focus(t);
    if (!tick) progress();
  }
  B.registerScreen('musica-ahora', {
    render: (el) => { ahora = el; el.classList.add('mu-screen'); ahoraFresh = true; },
    onShow: () => { fondoSuena(); setTimeout(() => { if (B.screen === 'musica-ahora') paintAhora(); }); }, // sin fondoSuena, app.js deja rotando el del menú
    get crumb() { return ['Música', 'Ahora suena']; },
    hints: () => { const c = M.current(), en = B.focused && B.focused.dataset.k === 'seek'; return [...(en ? [['◀ ▶', 'Mover la canción']] : [['A', 'Elegir']]), ['Y', c && c.playing ? 'Pausa' : 'Seguir'], ['LB RB', 'Canción'], ['LT RT', 'Atrás / adelante'], ['X', '♥ Favorita'], ['B', 'Volver']]; },
    onAction(a) {
      if (accionBarra(a)) return true;
      if (a === 'music') { M.toggle(); setTimeout(() => { paintAhora(); B.hints(); }, 60); return true; }
      if (a === 'musicHold') return true;
      if (a === 'next') { M.next(); return true; }
      if (a === 'prev') { if (M.libMode) M.prev(); return true; }
      if (a === 'mark') { toggleFav(nowSong()); return true; }
      return false;
    },
  });

  // Mantener Y (o Mayúsculas+N) en cualquier pantalla abre Música.
  B.on('action', (a, scr) => {
    if (a !== 'musicHold' || scr === 'musica' || scr === 'musica-ahora') return false;
    open(); return true;
  });

  // ---------- Tarjeta de Explorar ----------
  B.registerExplore({ id: 'escuchar', icon: '♫', name: 'Música', color: '#1f6b4a', open: () => B.openScreen('musica'),
    meta: () => (songs.length ? `${songs.length.toLocaleString('es')} ${songs.length === 1 ? 'canción' : 'canciones'}` : 'Tus canciones'),
    text: () => 'Tus canciones por juego, consola y compositor, con cola, aleatorio y favoritas. Mantén Y en cualquier sitio para abrirla.' });
})();
