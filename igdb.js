// Archivo — completar la biblioteca con IGDB (proceso principal).
// Con el Client ID y el secreto de Twitch (Ajustes → Cuentas) baja el catálogo entero de cada consola de IGDB
// (unas 5-10 peticiones por consola, 500 juegos cada una), lo empareja en local por nombre con los juegos de la
// biblioteca y guarda lo encontrado en Archivo-datos/igdb.json. La biblioteca no se toca: al cargarla, la app
// añade de ahí lo que falte (descripción en inglés si no hay otra, tráilers, carátula grande, artworks y capturas).
// Las imágenes no se descargan: se enlazan a images.igdb.com y Chromium las guarda en su caché.
const fs = require('fs');
const path = require('path');
const { creaTiempo, junta } = require('./renderer/tiempo'); // 3.4.4

const PLATFORMS = { nes: 18, famicom: 18, snes: 19, sfc: 19, n64: 4, gb: 33, gbc: 22, gba: 24, md: 29, megadrive: 29, genesis: 29,
  ps1: 7, psx: 7, ps2: 8, sms: 64, mastersystem: 64, gg: 35, pce: 86, saturn: 32, dc: 23, dreamcast: 23, gc: 21, gamecube: 21, wii: 5, nds: 20,
  ps3: 9, ps4: 48, xbox: 11, x360: 12, xbox360: 12, '3ds': 37, n3ds: 37, switch: 130, neogeo: 80 };
const IMG = (size, id) => `${process.env.ALEJANDRIA_IGDB_IMG || 'https://images.igdb.com/igdb/image/upload/'}${size}/${id}.jpg`;
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
// Sin artículo final/inicial ni subtítulo tras " - " o ": ", para una segunda pasada.
const loose = (t) => norm(String(t || '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/^(the|a)\s+/i, '').replace(/,\s*the\b/i, ''));
const FIELDS = 'name, alternative_names.name, summary, first_release_date, total_rating, cover.image_id, screenshots.image_id, '
  + 'artworks.image_id, videos.video_id, videos.name, genres.name, category, game_type, involved_companies.company.name, involved_companies.developer, '
  + 'involved_companies.publisher, franchises.name';

// Similitud de Dice por bigramas (0..1).
function similar(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bg = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = bg(a), B = bg(b); let inter = 0;
  for (const [k, n] of A) inter += Math.min(n, B.get(k) || 0);
  return (2 * inter) / (a.length - 1 + b.length - 1);
}

function createIgdb({ net, readJSON, dataDir, creds, log = () => {} }) {
  const cacheFile = () => path.join(dataDir(), 'igdb.json');
  let token = null;
  let last = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function getToken(force) {
    const { id, secret } = creds();
    if (!id || !secret) throw new Error('Faltan el Client ID y el Client Secret de IGDB (Ajustes → Cuentas).');
    const tf = path.join(dataDir(), 'igdb-token.json');
    if (!token && !force) { const t = readJSON(tf, null); if (t && t.id === id && t.expires > Date.now() + 864e5) token = t; }
    if (token && !force && token.id === id) return token.access;
    const res = await net.fetch(`${process.env.ALEJANDRIA_TWITCH_URL || 'https://id.twitch.tv/oauth2/token'}?client_id=${encodeURIComponent(id)}&client_secret=${encodeURIComponent(secret)}&grant_type=client_credentials`, { method: 'POST' });
    if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? 'Twitch no acepta el Client ID o el Client Secret.' : 'Twitch respondió ' + res.status);
    const j = await res.json();
    token = { id, access: j.access_token, expires: Date.now() + (j.expires_in || 0) * 1000 };
    try { fs.writeFileSync(tf, JSON.stringify(token)); } catch (e) { /* nada */ }
    return token.access;
  }

  async function query(endpoint, body, retry = true) {
    const gap = 280 - (Date.now() - last); if (gap > 0) await wait(gap); // < 4 peticiones por segundo
    last = Date.now();
    const res = await net.fetch((process.env.ALEJANDRIA_IGDB_URL || 'https://api.igdb.com/v4/') + endpoint, {
      method: 'POST', body, headers: { 'Client-ID': creds().id, Authorization: 'Bearer ' + await getToken(), Accept: 'application/json' },
    });
    if (res.status === 401 && retry) { await getToken(true); return query(endpoint, body, false); }
    if (res.status === 429 && retry) { await wait(1500); return query(endpoint, body, false); }
    if (res.status === 401 || res.status === 403) throw new Error('IGDB no acepta tus claves (revisa el Client ID y el Client Secret en Ajustes → Cuentas).');
    if (!res.ok) throw new Error(`IGDB respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  }

  // 3.4.4: cuántos juegos tiene una consola en IGDB, para el porcentaje (0 si no lo dice).
  const howMany = async (pid) => { try { return +(await query('games/count', `where platforms = (${pid});`)).count || 0; } catch (e) { return 0; } };
  async function catalog(pid, progress) {
    const out = [];
    let fields = FIELDS;
    for (let off = 0; off < 20000; off += 500) {
      let page;
      try { page = await query('games', `fields ${fields}; where platforms = (${pid}); sort id asc; limit 500; offset ${off};`); }
      catch (e) {
        // Si IGDB ya no acepta algún campo antiguo (category / game_type), se pide sin ellos.
        if (fields === FIELDS && / 400/.test(e.message)) { fields = FIELDS.replace('category, game_type, ', ''); off -= 500; continue; }
        throw e;
      }
      out.push(...page);
      progress(out.length);
      if (page.length < 500) break;
    }
    return out;
  }

  // Mes y día de salida. IGDB pone el 31 de diciembre (o el 1 de enero) cuando solo sabe el año: esos no cuentan.
  const dayOf = (t) => {
    if (!t) return {};
    const d = new Date(t * 1000), month = d.getUTCMonth() + 1, day = d.getUTCDate();
    return (month === 12 && day === 31) || (month === 1 && day === 1) ? {} : { month, day };
  };
  const slim = (x) => {
    const ic = x.involved_companies || [];
    return {
      igdbId: x.id, name: x.name,
      summary: x.summary || '',
      year: x.first_release_date ? new Date(x.first_release_date * 1000).getUTCFullYear() : 0,
      ...dayOf(x.first_release_date),
      franchise: ((x.franchises || [])[0] || {}).name || '',
      rating: x.total_rating ? Math.round(x.total_rating) : 0,
      genres: (x.genres || []).map((g) => g.name),
      developer: ic.filter((c) => c.developer && c.company).map((c) => c.company.name).join(', '),
      publisher: ic.filter((c) => c.publisher && c.company).map((c) => c.company.name).join(', '),
      cover: x.cover && x.cover.image_id ? x.cover.image_id : '',
      artworks: (x.artworks || []).map((a) => a.image_id).filter(Boolean).slice(0, 12),
      screenshots: (x.screenshots || []).map((a) => a.image_id).filter(Boolean).slice(0, 12),
      videos: (x.videos || []).filter((v) => v.video_id).map((v) => ({ id: v.video_id, name: v.name || '' })).slice(0, 6),
    };
  };

  // lib: games.json en bruto. Devuelve { ok, matched, total, platforms }.
  async function sync(lib, progress = () => {}) {
    const cache = readJSON(cacheFile(), { version: 1, games: {} });
    cache.games = cache.games || {};
    const plats = [...new Set(lib.games.map((g) => g.platform))];
    let matched = 0, total = 0;
    const done = [];
    // 3.4.4: el porcentaje es el de todas las consolas juntas.
    const tiempo = creaTiempo(), leer = new Map();
    for (const plat of plats) if (PLATFORMS[plat] && lib.games.some((g) => g.platform === plat && !String(g.id).startsWith('igdb-'))) leer.set(plat, await howMany(PLATFORMS[plat]));
    const todos = [...leer.values()].every(Boolean) ? [...leer.values()].reduce((a, b) => a + b, 0) : 0; // si falta alguno, sin porcentaje
    let antes = 0;
    for (const plat of plats) {
      const pid = PLATFORMS[plat];
      const games = lib.games.filter((g) => g.platform === plat && !String(g.id).startsWith('igdb-'));
      if (!games.length) continue; // catálogos hechos desde IGDB: ya traen todo
      if (!pid) { log('IGDB: consola sin id conocido', plat); continue; }
      const name = (lib.platforms.find((p) => p.id === plat) || {}).name || plat;
      progress(junta(`IGDB: bajando el catálogo de ${name}…`, tiempo.texto(antes, todos)));
      const cat = await catalog(pid, (n) => progress(junta(`IGDB: ${name}, ${n.toLocaleString('es')} juegos leídos…`, tiempo.texto(antes + Math.min(n, leer.get(plat)), todos))));
      antes += leer.get(plat);
      // Índices: nombre exacto normalizado y versión "suelta".
      const exact = new Map(), lz = new Map();
      for (const x of cat) for (const n of [x.name, ...(x.alternative_names || []).map((a) => a.name)]) {
        if (!n) continue;
        if (!exact.has(norm(n))) exact.set(norm(n), x);
        if (!lz.has(loose(n))) lz.set(loose(n), x);
      }
      const keys = [...lz.keys()];
      for (const g of games) {
        total++;
        const titles = [g.title, ...(g.versions || []).map((v) => v.title || String(v.name || '').replace(/\s*\(.*$/, ''))].filter(Boolean);
        let hit = null;
        for (const t of titles) { hit = exact.get(norm(t)) || lz.get(loose(t)); if (hit) break; }
        if (!hit) {
          let best = 0, bk = '';
          const t = loose(g.title);
          if (t.length >= 4) for (const k of keys) { if (Math.abs(k.length - t.length) > t.length * 0.4) continue; const s = similar(t, k); if (s > best) { best = s; bk = k; } }
          if (best >= 0.85) hit = lz.get(bk);
        }
        if (hit) { cache.games[g.id] = slim(hit); matched++; }
      }
      done.push({ id: plat, name, matched: games.filter((g) => cache.games[g.id]).length, total: games.length });
      cache.updated = new Date().toISOString();
      const tmp = cacheFile() + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(cache)); fs.renameSync(tmp, cacheFile());
    }
    if (!total) return { ok: true, matched: 0, total: 0, platforms: done };
    return { ok: true, matched, total, platforms: done };
  }

  // Añade a un juego ya cargado (rutas resueltas) lo que falte, desde la caché. No pisa nada propio.
  let cacheMem = null;
  function merge(g) {
    if (!cacheMem) cacheMem = readJSON(cacheFile(), { games: {} }).games || {};
    const x = cacheMem[g.id];
    if (!x) return;
    g.igdb = { id: x.igdbId, name: x.name, rating: x.rating };
    if (!g.description && x.summary) { g.description = x.summary; g.descriptionSource = 'IGDB (en inglés)'; }
    if (!g.year && x.year) g.year = x.year;
    if (!g.month && x.month && (!g.year || g.year === x.year)) { g.month = x.month; g.day = x.day; }
    if (!g.franchise && x.franchise) g.franchise = x.franchise;
    if (!g.genre && x.genres && x.genres.length) g.genre = x.genres.join(', ');
    if (!g.developer && x.developer) g.developer = x.developer;
    if (!g.publisher && x.publisher) g.publisher = x.publisher;
    if (!g.trailers.length && x.videos) g.trailers = x.videos.map((v) => ({ url: 'https://www.youtube.com/watch?v=' + v.id, title: v.name || 'Tráiler', source: 'IGDB' }));
    g.art = g.art || [];
    const add = (type, src, label) => { if (!g.art.some((a) => a.src === src)) g.art.push({ type, src, label }); };
    if (x.cover) {
      const big = IMG('t_cover_big_2x', x.cover);
      add('box_front', big, 'IGDB');
      if (!g.cover) g.cover = big;
    }
    for (const id of x.artworks || []) add('fanart', IMG('t_1080p', id), 'IGDB');
    for (const id of x.screenshots || []) add('screenshot', IMG('t_1080p', id), 'IGDB');
  }
  const reset = () => { cacheMem = null; };

  // Consolas sin catálogo de libretro (PS4, Switch…): la app crea el catálogo entero desde IGDB en el PC de cada uno,
  // con sus claves. Va a Archivo-datos/catalogos/Archivo-biblioteca-<id>/ como los de GitHub, con las imágenes
  // enlazadas a images.igdb.com (se guardan al verlas). Volver a generarlo trae los juegos nuevos.
  const ONLY = {
    ps4: { pid: 48, name: 'PlayStation 4', maker: 'Sony', year: 2013 },
    switch: { pid: 130, name: 'Nintendo Switch', maker: 'Nintendo', year: 2017 },
  };
  const isMainGame = (x) => { const t = x.game_type != null ? (typeof x.game_type === 'object' ? x.game_type.id : x.game_type) : x.category; return !t || [0, 4, 8, 9, 10, 11].includes(t); }; // juego, standalone, remake, remaster, expandido, port
  async function buildCatalog(id, progress = () => {}) {
    const o = ONLY[id];
    if (!o) throw new Error('IGDB: consola no prevista ' + id);
    progress(`IGDB: bajando el catálogo de ${o.name}…`);
    // 2.21.0: fuera las fichas vacías (sin carátula ni fecha de salida: suelen ser anuncios o juegos que no llegaron a salir).
    const total = await howMany(o.pid), tiempo = creaTiempo();
    tiempo.texto(0, total);
    const cat = (await catalog(o.pid, (n) => progress(junta(`IGDB: ${o.name}, ${n.toLocaleString('es')} juegos leídos…`, tiempo.texto(n, total))))).filter(isMainGame)
      .filter((x) => (x.cover && x.cover.image_id) || x.first_release_date);
    const media = (iid, kind, size, img) => ({ src: `media/${kind}/${iid}-${img}.jpg`, url: IMG(size, img) });
    const games = cat.map((x) => {
      const s = slim(x), gid = `igdb-${id}-${x.id}`;
      // 2.21.0: carátula en grande (t_1080p, la mayor que da IGDB sin pasar al original), como el resto del arte.
      const cov = s.cover ? media(x.id, 'cover-hd', 't_1080p', s.cover) : null;
      const art = [
        ...(cov ? [{ type: 'box_front', label: 'IGDB', ...cov }] : []),
        ...s.artworks.map((a) => ({ type: 'fanart', label: 'IGDB', ...media(x.id, 'fanart', 't_1080p', a) })),
        ...s.screenshots.map((a) => ({ type: 'screenshot', label: 'IGDB', ...media(x.id, 'screenshot', 't_1080p', a) })),
      ];
      return { id: gid, platform: id, title: x.name, year: s.year || 0, month: s.month, day: s.day, franchise: s.franchise, genre: s.genres.join(', '), developer: s.developer, publisher: s.publisher,
        description: s.summary, descriptionSource: s.summary ? 'IGDB (en inglés)' : '', rating: s.rating,
        cover: cov ? cov.src : '', coverUrl: cov ? cov.url : '', art,
        trailers: s.videos.map((v) => ({ url: 'https://www.youtube.com/watch?v=' + v.id, title: v.name || 'Tráiler', source: 'IGDB' })) };
    }).sort((a, b) => a.title.localeCompare(b.title));
    const dir = path.join(dataDir(), 'catalogos', 'Archivo-biblioteca-' + id);
    fs.mkdirSync(dir, { recursive: true });
    // 2.21.1: al rehacerlo (cada semana) se conserva lo importado de Skraper: versiones con su arte, arte suelto
    // «_sk_», logo, manual, vídeo y la descripción en español. Los ids de IGDB no cambian.
    const prev = new Map((readJSON(path.join(dir, 'games.json'), { games: [] }).games || []).map((g) => [g.id, g]));
    const sk = (p) => typeof p === 'string' && /_sk_/.test(p.split('/').pop());
    for (const g of games) {
      const o = prev.get(g.id); if (!o) continue;
      if (o.versions && o.versions.length) g.versions = o.versions;
      for (const a of o.art || []) if (a && sk(a.src) && !g.art.some((x) => x.src === a.src)) g.art.push(a);
      for (const k of ['logo', 'manual', 'video']) if (sk(o[k])) g[k] = o[k];
      if (sk(o.cover)) g.cover = o.cover;
      if (o.descriptionSk && o.description) { g.description = o.description; g.descriptionSk = true; g.descriptionSource = o.descriptionSource || g.descriptionSource; }
      for (const k of ['players', 'rating']) if (o[k] != null && g[k] == null) g[k] = o[k];
    }
    const lib = { platforms: [{ id, name: o.name, maker: o.maker, year: o.year }], games };
    fs.writeFileSync(path.join(dir, 'games.json.part'), JSON.stringify(lib));
    fs.renameSync(path.join(dir, 'games.json.part'), path.join(dir, 'games.json'));
    fs.writeFileSync(path.join(dir, 'catalogo.json'), JSON.stringify({ id, source: 'igdb', v: 2, games: games.length, installed: new Date().toISOString() }));
    return { ok: true, id, name: o.name, games: games.length };
  }
  // Rehace los catálogos de IGDB que ya tengas (para que salgan los juegos nuevos).
  async function refreshCatalogs(progress) {
    const out = [];
    for (const id of Object.keys(ONLY)) if (fs.existsSync(path.join(dataDir(), 'catalogos', 'Archivo-biblioteca-' + id, 'catalogo.json'))) out.push(await buildCatalog(id, progress));
    return out;
  }

  // 2.21.0 · PS4 y Switch como el resto de consolas: al abrir relicario, si tienes las claves de IGDB, se crean solas
  // la primera vez y se rehacen cada semana (como la actualización semanal de los catálogos de GitHub) para que
  // salgan los juegos nuevos. catalogos/igdb-conocidos.json apunta las que ya se crearon solas: si quitas una en
  // Ajustes → Catálogos, no vuelve. Devuelve { added: [nombres], updated: [nombres] }.
  async function autoCatalogs(progress = () => {}) {
    const out = { added: [], updated: [] };
    const { id: cid, secret } = creds();
    if (!cid || !secret) return out;
    const file = path.join(dataDir(), 'catalogos', 'igdb-conocidos.json');
    let known = readJSON(file, null);
    if (!Array.isArray(known)) known = [];
    const metaOf = (id) => readJSON(path.join(dataDir(), 'catalogos', 'Archivo-biblioteca-' + id, 'catalogo.json'), null);
    for (const id of Object.keys(ONLY)) {
      const m = metaOf(id);
      if (!m && known.includes(id)) continue; // la quitaste tú
      if (m && Date.now() - (Date.parse(m.installed) || 0) < 7 * 864e5 && m.v === 2) continue; // al día
      const r = await buildCatalog(id, m ? () => {} : progress); // la semanal, sin avisos de progreso
      (m ? out.updated : out.added).push(r.name);
      if (!known.includes(id)) known.push(id);
      try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(known)); } catch (e) { /* nada */ }
    }
    return out;
  }

  // Personajes de un juego (pestaña Personajes). g: {id, title, platform, igdbId?}. Se guardan en igdb-personajes.json.
  async function characters(g) {
    const file = path.join(dataDir(), 'igdb-personajes.json');
    const all = readJSON(file, {});
    if (all[g.id] && Date.now() - all[g.id].at < 30 * 864e5) return all[g.id].list;
    let gid = g.igdbId || (readJSON(cacheFile(), { games: {} }).games[g.id] || {}).igdbId;
    if (!gid) {
      const pid = PLATFORMS[g.platform];
      const q = String(g.title).replace(/\(.*?\)|\[.*?\]/g, '').replace(/"/g, '').trim();
      const found = await query('games', `search "${q}"; fields id, name; ${pid ? `where platforms = (${pid});` : ''} limit 10;`);
      const want = loose(g.title);
      const best = found.map((x) => ({ x, s: similar(loose(x.name), want) })).sort((a, b) => b.s - a.s)[0];
      if (!best || best.s < 0.6) return [];
      gid = best.x.id;
    }
    const base = 'name, description, mug_shot.image_id, akas';
    let rows;
    try { rows = await query('characters', `fields ${base}, character_gender.name, character_species.name; where games = (${gid}); limit 100;`); }
    catch (e) { if (!/ 400/.test(e.message)) throw e; rows = await query('characters', `fields ${base}; where games = (${gid}); limit 100;`); }
    const list = rows.map((c) => ({
      name: c.name, description: c.description || '', akas: c.akas || [],
      gender: (c.character_gender && c.character_gender.name) || '', species: (c.character_species && c.character_species.name) || '',
      image: c.mug_shot && c.mug_shot.image_id ? IMG('t_cover_big', c.mug_shot.image_id) : '',
    })).sort((a, b) => (b.image ? 1 : 0) - (a.image ? 1 : 0) || a.name.localeCompare(b.name));
    all[g.id] = { at: Date.now(), list };
    try { fs.writeFileSync(file, JSON.stringify(all)); } catch (e) { /* nada */ }
    return list;
  }

  // 2.6.0 · Notas y duración de un juego (chips de arriba del Info). Nota de la crítica (aggregated_rating, la media de
  // las reseñas de prensa, parecida a Metacritic), nota de los jugadores de IGDB (rating) y horas para terminarlo
  // (game_time_to_beats: historia, con extras y al 100 %, parecido a HowLongToBeat). Se piden al abrir la ficha y se
  // guardan 30 días en igdb-notas.json (si no hay datos, 7 días, para no preguntar cada vez).
  async function findId(g) {
    const m = /^igdb-[^-]+-(\d+)$/.exec(String(g.id || ''));
    let gid = g.igdbId || (m && +m[1]) || (readJSON(cacheFile(), { games: {} }).games[g.id] || {}).igdbId;
    if (gid) return gid;
    const pid = PLATFORMS[g.platform];
    const q = String(g.title).replace(/\(.*?\)|\[.*?\]/g, '').replace(/"/g, '').trim();
    if (!q) return 0;
    const want = loose(g.title);
    const pick = (found) => { const best = found.map((x) => ({ x, s: similar(loose(x.name), want) })).sort((a, b) => b.s - a.s)[0]; return best && best.s >= 0.6 ? best.x.id : 0; };
    // 2.9.2: «Zelda - Ocarina» se busca como «Zelda: Ocarina»; si con la consola no sale, se prueba sin ella.
    const q2 = q.replace(/\s+-\s+/g, ': ');
    let id = pick(await query('games', `search "${q2}"; fields id, name; ${pid ? `where platforms = (${pid});` : ''} limit 10;`));
    if (!id && pid) id = pick(await query('games', `search "${q2}"; fields id, name; limit 10;`));
    return id;
  }
  async function scores(g) {
    const file = path.join(dataDir(), 'igdb-notas.json');
    const all = readJSON(file, {});
    const old = all[g.id];
    // 2.9.2: los «sin datos» guardados antes de la 2.9.2 (sin v) no valen: se vuelve a preguntar.
    // 2.19.6: los guardados antes de la v 3 no traen consolas ni saga (Higher or Lower): se vuelven a pedir.
    if (old && (!old.none || old.v) && (old.none || old.v >= 3) && Date.now() - old.at < (old.none ? 7 : 30) * 864e5) return old.data;
    const gid = await findId(g);
    let data = null;
    if (gid) {
      const [x] = await query('games', `fields name, url, aggregated_rating, aggregated_rating_count, rating, rating_count, platforms, collections.name, collections.games; where id = ${gid};`);
      let t = null;
      try { [t] = await query('game_time_to_beats', `fields hastily, normally, completely, count; where game_id = ${gid};`); }
      catch (e) { log('IGDB duración:', e.message); }
      const h = (sec) => (sec ? Math.max(0.5, Math.round(sec / 1800) / 2) : 0); // horas, redondeadas a la media hora
      if (x) data = {
        igdbId: gid, name: x.name || '', url: x.url || '',
        critics: x.aggregated_rating ? Math.round(x.aggregated_rating) : 0, criticsCount: x.aggregated_rating_count || 0,
        users: x.rating ? Math.round(x.rating) : 0, usersCount: x.rating_count || 0,
        main: t ? h(t.hastily) : 0, extras: t ? h(t.normally) : 0, full: t ? h(t.completely) : 0,
        // 2.19.6 (Higher or Lower): en cuántas consolas salió y cuántos juegos tiene su saga («collection» de IGDB).
        platforms: (x.platforms || []).length,
        saga: (() => { const c = (x.collections || []).filter((k) => k && k.name && (k.games || []).length > 1)[0]; return c ? { name: c.name, games: c.games.length } : null; })(),
      };
    }
    const none = !data || (!data.critics && !data.users && !data.main && !data.extras && !data.full);
    all[g.id] = { at: Date.now(), v: 3, none, data };
    try { fs.writeFileSync(file, JSON.stringify(all)); } catch (e) { /* nada */ }
    return data;
  }

  // 2.27.0 (Bingo) · Todos los juegos con nota de la crítica de 90 o más (aggregated_rating, con 4 reseñas o más).
  // Unas pocas peticiones de 500; se guarda 30 días en igdb-top90.json.
  async function top90() {
    const file = path.join(dataDir(), 'igdb-top90.json');
    const old = readJSON(file, null);
    if (old && old.v === 1 && Array.isArray(old.list) && Date.now() - old.at < 30 * 864e5) return old.list;
    const list = [];
    for (let off = 0; off < 5000; off += 500) {
      const page = await query('games', `fields name, alternative_names.name, platforms, aggregated_rating; where aggregated_rating >= 90 & aggregated_rating_count >= 4; sort id asc; limit 500; offset ${off};`);
      for (const x of page || []) list.push({ id: x.id, n: x.name || '', a: (x.alternative_names || []).map((k) => k && k.name).filter(Boolean).slice(0, 8), p: x.platforms || [], c: Math.round(x.aggregated_rating || 0) });
      if (!page || page.length < 500) break;
    }
    try { fs.writeFileSync(file, JSON.stringify({ v: 1, at: Date.now(), list })); } catch (e) { /* nada */ }
    return list;
  }

  // 4.14.0 · Lo conocido que es cada juego de una consola, para bajar primero los buenos (orden-descarga.js): nota media, cuántas
  // notas, cuántas críticas y cuánta gente lo esperaba. Solo se piden los que tienen algo de eso (unas 10-15 peticiones de 500).
  // Aparte, los 5.000 juegos con más reseñas positivas en Steam, por orden: rescata indies que en IGDB casi nadie ha puntuado.
  // Se guarda 14 días en igdb-fama.json; si no se puede renovar, vale lo que hubiera.
  const FAME_DAYS = 14, STEAM_TOP = 5000;
  let fameMem = null;
  const fameFile = () => path.join(dataDir(), 'igdb-fama.json');
  const fameAll = () => (fameMem = fameMem || readJSON(fameFile(), null) || {});
  const fresh = (x) => !!x && Date.now() - x.at < FAME_DAYS * 864e5;
  function fame(plat) {
    const all = fameAll(), x = all[plat];
    if (!x) return null;
    if (all.steam && !all.steam.pos) Object.defineProperty(all.steam, 'pos', { value: new Map(all.steam.ids.map((id, i) => [id, i])), enumerable: false });
    return { games: x.games, pos: all.steam ? all.steam.pos : null };
  }
  // Devuelve true si ha cambiado algo.
  async function refreshFame(plats) {
    const { id, secret } = creds();
    if (!id || !secret) return false;
    const all = fameAll();
    let changed = false;
    const pages = async (max, ask) => { const out = []; for (let off = 0; off < max; off += 500) { const page = await ask(off); out.push(...page); if (page.length < 500) break; } return out; };
    for (const p of plats) {
      if (!PLATFORMS[p] || fresh(all[p])) continue;
      const list = await pages(20000, (off) => query('games', `fields total_rating, total_rating_count, aggregated_rating_count, hypes; where platforms = (${PLATFORMS[p]}) & (total_rating_count > 0 | hypes > 0); sort id asc; limit 500; offset ${off};`));
      if (!list.length) continue;
      all[p] = { at: Date.now(), games: Object.fromEntries(list.map((x) => [x.id, [Math.round(x.total_rating || 0), x.total_rating_count || 0, x.aggregated_rating_count || 0, x.hypes || 0]])) };
      changed = true;
    }
    if (!fresh(all.steam)) {
      try { // popularity_type 6 = «Positive Reviews» de Steam
        const list = await pages(STEAM_TOP, (off) => query('popularity_primitives', `fields game_id, value; where popularity_type = 6; sort value desc; limit 500; offset ${off};`));
        if (list.length) { all.steam = { at: Date.now(), ids: [...new Set(list.map((x) => x.game_id))] }; changed = true; }
      } catch (e) { log('IGDB (reseñas de Steam):', e.message); }
    }
    if (changed) { const f = fameFile(); fs.writeFileSync(f + '.tmp', JSON.stringify(all)); fs.renameSync(f + '.tmp', f); }
    return changed;
  }

  // 2.10.0 · Edades, ilustraciones oficiales, capturas y tráilers de un juego, pedidos al abrir su ficha (no hace falta
  // «Completar con IGDB»). Se guardan 30 días en igdb-extras.json (7 si no hay nada). Las imágenes se enlazan a
  // images.igdb.com en alta (t_1080p) y los tráilers son vídeos de YouTube. La app los suma a lo que ya hay sin pisar nada.
  const ORGS = { 1: 'ESRB', 2: 'PEGI', 3: 'CERO', 4: 'USK', 5: 'GRAC', 6: 'ClassInd', 7: 'ACB' };
  const OLD_RATING = { 1: '3', 2: '7', 3: '12', 4: '16', 5: '18', 6: 'RP', 7: 'EC', 8: 'E', 9: 'E10+', 10: 'T', 11: 'M', 12: 'AO',
    13: 'A', 14: 'B', 15: 'C', 16: 'D', 17: 'Z', 18: '0', 19: '6', 20: '12', 21: '16', 22: '18', 23: 'ALL', 24: '12', 25: '15', 26: '18', 27: 'TESTING',
    28: 'L', 29: '10', 30: '12', 31: '14', 32: '16', 33: '18', 34: 'G', 35: 'PG', 36: 'M', 37: 'MA15+', 38: 'R18+', 39: 'RC' };
  // IGDB escribe las de PEGI como «Three», «Seven»… y las de USK/CERO con prefijo («USK_12», «CERO_B»): se dejan cortas.
  const WORDS = { three: '3', seven: '7', twelve: '12', sixteen: '16', eighteen: '18', ten: '10', fourteen: '14', fifteen: '15', all: 'ALL', e10: 'E10+', ma15: 'MA15+', r18: 'R18+' };
  const shortRating = (r) => {
    let t = String(r || '').trim().replace(/^(usk|cero|grac|class_?ind|acb|pegi|esrb)[_ ]+/i, '');
    return WORDS[t.toLowerCase()] || t;
  };
  const AGE_FIELDS = 'age_ratings.organization.name, age_ratings.rating_category.rating, age_ratings.rating_content_descriptions.description, age_ratings.synopsis';
  const AGE_OLD = 'age_ratings.category, age_ratings.rating, age_ratings.content_descriptions.description, age_ratings.synopsis';
  const MEDIA_FIELDS = 'name, artworks.image_id, artworks.width, artworks.height, screenshots.image_id, videos.video_id, videos.name';
  async function extras(g) {
    const file = path.join(dataDir(), 'igdb-extras.json');
    const all = readJSON(file, {});
    const old = all[g.id];
    if (old && Date.now() - old.at < (old.none ? 7 : 30) * 864e5) return old.data;
    const gid = await findId(g);
    let data = null;
    if (gid) {
      let x;
      try { [x] = await query('games', `fields ${MEDIA_FIELDS}, ${AGE_FIELDS}; where id = ${gid};`); }
      catch (e) { if (!/ 400/.test(e.message)) throw e; [x] = await query('games', `fields ${MEDIA_FIELDS}, ${AGE_OLD}; where id = ${gid};`); }
      if (x) {
        const ages = [];
        for (const a of x.age_ratings || []) {
          const org = (a.organization && a.organization.name) || ORGS[a.organization] || ORGS[a.category] || '';
          const rating = shortRating((a.rating_category && a.rating_category.rating) || OLD_RATING[a.rating] || '');
          if (!org || !rating || ages.some((o) => o.org === org)) continue;
          const desc = [...(a.rating_content_descriptions || []), ...(a.content_descriptions || [])].map((d) => d && d.description).filter(Boolean);
          ages.push({ org, rating, desc: [...new Set(desc)].slice(0, 8), synopsis: a.synopsis || '' });
        }
        data = {
          igdbId: gid, name: x.name || '', ages,
          artworks: (x.artworks || []).filter((a) => a.image_id).slice(0, 16).map((a) => ({ src: IMG('t_1080p', a.image_id), w: a.width || 0, h: a.height || 0 })),
          screenshots: (x.screenshots || []).filter((a) => a.image_id).slice(0, 16).map((a) => IMG('t_1080p', a.image_id)),
          videos: (x.videos || []).filter((v) => v.video_id).slice(0, 10).map((v) => ({ id: v.video_id, name: v.name || '' })),
        };
      }
    }
    const none = !data || (!data.ages.length && !data.artworks.length && !data.screenshots.length && !data.videos.length);
    all[g.id] = { at: Date.now(), none, data };
    try { fs.writeFileSync(file, JSON.stringify(all)); } catch (e) { /* nada */ }
    return data;
  }

  // 2.9.2: al cambiar las claves se olvida el token y lo que se guardó como «sin datos» (por si falló por las claves),
  // y se prueban las nuevas pidiendo un token a Twitch y una consulta mínima a IGDB.
  function forget() {
    token = null;
    try { fs.unlinkSync(path.join(dataDir(), 'igdb-token.json')); } catch (e) { /* nada */ }
    for (const n of ['igdb-notas.json', 'igdb-extras.json', 'igdb-top90.json']) {
      const f = path.join(dataDir(), n), all = readJSON(f, null);
      if (!all) continue;
      for (const k of Object.keys(all)) if (all[k] && all[k].none) delete all[k];
      try { fs.writeFileSync(f, JSON.stringify(all)); } catch (e) { /* nada */ }
    }
  }
  async function test() {
    await getToken(true);
    await query('games', 'fields id; where id = 1020;');
    return true;
  }

  return { sync, merge, reset, getToken, PLATFORMS, ONLY, buildCatalog, refreshCatalogs, autoCatalogs, characters, scores, top90, fame, refreshFame, extras, forget, test };
}

module.exports = { createIgdb, _test: { norm, loose, similar } };
