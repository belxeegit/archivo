// relicario — tu biblioteca de Steam como una consola más (proceso principal).
// Con tu clave de API de Steam y tu perfil (SteamID64, enlace del perfil o nombre de la URL personalizada):
//  1. IPlayerService/GetOwnedGames → tus juegos, con las horas jugadas y la última vez.
//  2. IStoreBrowseService/GetItems (sin clave, de 50 en 50) → descripción en español, estudios, año, etiquetas y
//     los nombres exactos del arte (Steam guarda el arte nuevo con un código en la ruta).
// Se escribe Relicario-datos/steam/Archivo-biblioteca-steam/games.json, que se carga como cualquier otra biblioteca.
// Las imágenes NO se bajan aquí: llevan su URL de origen (coverUrl, art[].url) y main.js las baja la primera vez
// que se ven y las deja en la carpeta (arte bajo demanda). Así sincronizar tarda segundos y no llena el disco.
const { creaTiempo, junta } = require('./renderer/tiempo'); // 3.4.4
const fs = require('fs');
const path = require('path');

const API = process.env.RELICARIO_STEAM_API || 'https://api.steampowered.com';
const CDN = process.env.RELICARIO_STEAM_CDN || 'https://shared.akamai.steamstatic.com/store_item_assets/';
// 1.4.1: vídeos de la tienda. Los tráilers completos ya solo van en DASH (no se pueden poner de fondo), así que se usa
// el «microtráiler» de cada juego: unos segundos en bucle, en webm o mp4, que es justo lo que hace falta de fondo.
const VIDEO_HOSTS = (process.env.RELICARIO_STEAM_VIDEO || 'https://video.akamai.steamstatic.com/,https://video.fastly.steamstatic.com/,https://cdn.akamai.steamstatic.com/').split(',');
const ICONOS = process.env.RELICARIO_STEAM_ICONOS || 'https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/'; // logros (4.18.0)
const CACHE_V = 2; // sube si cambia lo que se pide a la tienda (2: con tráilers)
const PLATFORM = { id: 'steam', name: 'Steam', fullName: 'Steam (PC)', color: '#1b2838', maker: 'Valve', media: 'digital' };

function createSteam({ net, dataDir, log = () => {}, version = '' }) {
  const libDir = () => path.join(dataDir(), 'steam', 'Archivo-biblioteca-steam');
  const libFile = () => path.join(libDir(), 'games.json');
  const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };

  async function getJSON(url) {
    const r = await net.fetch(url, { headers: { 'User-Agent': 'Relicario/' + version }, signal: AbortSignal.timeout(60e3) })
      .catch((e) => { throw e && e.name === 'TimeoutError' ? new Error('Steam no contesta.') : e; });
    if (r.status === 401 || r.status === 403) throw new Error('Steam no acepta la clave de API. Revísala en Ajustes → Cuentas.');
    if (r.status === 429) throw new Error('Steam pide esperar un poco. Prueba dentro de unos minutos.');
    if (!r.ok) throw new Error('Steam respondió ' + r.status);
    return r.json();
  }

  // Acepta 7656119…, https://steamcommunity.com/profiles/7656119…, https://steamcommunity.com/id/nombre o «nombre».
  async function resolveId(key, who) {
    const s = String(who || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
    let m = s.match(/(?:^|\/profiles\/)(7656\d{13})$/);
    if (m) return m[1];
    m = s.match(/\/id\/([^/?#]+)$/);
    const vanity = m ? m[1] : s;
    if (!vanity || /[\s/]/.test(vanity)) throw new Error('No entiendo tu perfil de Steam. Pon tu SteamID64 (empieza por 7656) o el enlace de tu perfil.');
    const j = await getJSON(`${API}/ISteamUser/ResolveVanityURL/v1/?key=${encodeURIComponent(key)}&vanityurl=${encodeURIComponent(vanity)}`);
    if (j && j.response && j.response.success === 1 && j.response.steamid) return j.response.steamid;
    throw new Error(`No encuentro el perfil «${vanity}» en Steam. Pon tu SteamID64 (empieza por 7656).`);
  }

  async function ownedGames(key, steamid) {
    const j = await getJSON(`${API}/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(key)}&steamid=${steamid}&include_appinfo=1&include_played_free_games=1&format=json`);
    const r = (j && j.response) || {};
    if (!r.games) throw new Error('Steam no deja ver tus juegos. En tu perfil de Steam → Editar perfil → Privacidad, pon «Detalles del juego» en Público.');
    return r.games;
  }

  // Ficha de tienda de muchos juegos a la vez (sin clave). Devuelve Map appid → StoreItem.
  async function storeItems(appids, progress) {
    const out = new Map(), tiempo = creaTiempo();
    for (let i = 0; i < appids.length; i += 50) {
      progress(junta(`Steam: fichas ${i} de ${appids.length}…`, tiempo.texto(i, appids.length)));
      const input = { ids: appids.slice(i, i + 50).map((appid) => ({ appid })), context: { language: 'spanish', country_code: 'ES' },
        data_request: { include_assets: true, include_basic_info: true, include_release: true, include_tag_count: 6, include_trailers: true } };
      try {
        const j = await getJSON(`${API}/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`);
        for (const it of (j && j.response && j.response.store_items) || []) if (it && it.appid) out.set(it.appid, it);
      } catch (e) { log('Steam GetItems:', e.message); }
    }
    return out;
  }

  // Nombres de las etiquetas de Steam en español (una vez; se guardan).
  async function tagNames() {
    const f = path.join(dataDir(), 'steam', 'etiquetas.json');
    const have = read(f, null);
    if (have && Date.now() - (have.at || 0) < 30 * 864e5) return have.tags;
    try {
      const j = await getJSON(`${API}/IStoreService/GetTagList/v1/?language=spanish`);
      const tags = {};
      for (const t of (j && j.response && j.response.tags) || []) tags[t.tagid] = t.name;
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, JSON.stringify({ at: Date.now(), tags }));
      return tags;
    } catch (e) { log('Steam etiquetas:', e.message); return (have && have.tags) || {}; }
  }

  const assetUrl = (a, file) => (a && a.asset_url_format && file && a.asset_url_format.includes('${FILENAME}')
    ? CDN + a.asset_url_format.replace(/^\//, '').replace('${FILENAME}', file) : '');
  // Direcciones posibles del microtráiler (mp4 primero), en orden; se comprueba cuál existe al sincronizar.
  function videoCandidates(it) {
    const tr = (it && it.trailers) || {};
    const out = [];
    for (const t of [...(tr.highlights || []), ...(tr.other_trailers || [])].slice(0, 4)) {
      if (!t || !t.trailer_url_format || !t.trailer_url_format.includes('${FILENAME}')) continue;
      const files = [...(t.microtrailer || [])].filter((m) => m && m.filename).sort((a, b) => (/mp4/.test(b.type) ? 1 : 0) - (/mp4/.test(a.type) ? 1 : 0));
      for (const f of files) for (const h of VIDEO_HOSTS) out.push(h + t.trailer_url_format.replace(/^\//, '').replace('${FILENAME}', f.filename));
    }
    return out;
  }
  const legacy = (appid, file) => `${CDN}steam/apps/${appid}/${file}`;
  const yearOf = (it) => { const r = (it && it.release) || {}; const t = r.original_release_date || r.steam_release_date || 0; return t ? new Date(t * 1000).getUTCFullYear() : 0; };
  const names = (l) => (l || []).map((x) => x && x.name).filter(Boolean).join(', ');

  // ¿Existe esta imagen en el CDN? (HEAD, sin bajarla). Para no poner logos o portadas que no existen.
  async function exists(url) {
    // true / false (no existe) / null (no se pudo saber: sin red, tarda más de 10 s…; se reintenta otro día)
    const t = new Promise((r) => setTimeout(() => r(null), 10000));
    const q = net.fetch(url, { method: 'HEAD', headers: { 'User-Agent': 'Relicario/' + version } })
      .then((r) => (r.ok ? true : r.status === 404 || r.status === 403 ? false : null), () => null);
    return Promise.race([q, t]);
  }
  async function pool(items, n, fn) {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k]); } }));
  }

  // lg = { logo: bool, cover600: bool } comprobado en el CDN (los juegos nuevos no siempre tienen logo.png).
  function gameFrom(o, it, tags, lg = {}) {
    const id = o.appid, a = (it && it.assets) || {}, b = (it && it.basic_info) || {};
    const header = assetUrl(a, a.header) || legacy(id, 'header.jpg');
    const cover = assetUrl(a, a.library_capsule_2x || a.library_capsule) || (lg.cover600 !== false ? legacy(id, 'library_600x900_2x.jpg') : header);
    const hero = assetUrl(a, a.library_hero) || legacy(id, 'library_hero.jpg');
    const genre = (it && it.tagids || []).map((t) => tags[t]).filter(Boolean).slice(0, 3).join(', ');
    const ext = (u) => (/\.png(\?|$)/i.test(u) ? '.png' : '.jpg');
    return {
      id: 'steam-' + id, platform: 'steam', title: (it && it.name) || o.name || 'App ' + id,
      year: yearOf(it) || undefined, developer: names(b.developers) || undefined, publisher: names(b.publishers) || undefined,
      genre: genre || undefined, description: b.short_description || undefined,
      cover: `art/${id}/portada${ext(cover)}`, coverUrl: cover,
      ...(lg.logo ? { logo: `art/${id}/logo.png`, logoUrl: legacy(id, 'logo.png') } : {}),
      ...(lg.video ? { video: `art/${id}/video${/\.mp4(\?|$)/i.test(lg.video) ? '.mp4' : '.webm'}`, videoUrl: lg.video } : {}),
      art: [
        { type: 'box_front', src: `art/${id}/portada${ext(cover)}`, url: cover, label: 'Steam' },
        { type: 'fanart', src: `art/${id}/fondo${ext(hero)}`, url: hero, label: 'Steam' },
        { type: 'banner', src: `art/${id}/cabecera${ext(header)}`, url: header, label: 'Steam' },
        ...(lg.logo ? [{ type: 'logo', src: `art/${id}/logo.png`, url: legacy(id, 'logo.png'), label: 'Steam' }] : []),
      ].filter((x, i, l) => l.findIndex((y) => y.src === x.src) === i),
      steam: { appid: id, minutes: o.playtime_forever || 0, last: o.rtime_last_played || 0, url: 'https://store.steampowered.com/app/' + id },
    };
  }

  // Sincroniza. accounts = { key, who }. Devuelve { ok, games, played }.
  async function sync(accounts, progress = () => {}) {
    const key = String(accounts.key || '').trim();
    if (!key) throw new Error('Falta tu clave de API de Steam (Ajustes → Cuentas → Steam).');
    if (!accounts.who) throw new Error('Falta tu perfil de Steam (Ajustes → Cuentas → Steam).');
    progress('Steam: conectando…');
    const steamid = await resolveId(key, accounts.who);
    const owned = await ownedGames(key, steamid);
    progress(`Steam: ${owned.length} juegos en tu cuenta`);
    // La ficha de tienda se pide solo para los juegos nuevos o si tiene más de 30 días.
    const cacheF = path.join(dataDir(), 'steam', 'tienda.json');
    const cache = read(cacheF, {});
    const stale = owned.map((o) => o.appid).filter((id) => !cache[id] || cache[id].v !== CACHE_V || Date.now() - (cache[id].at || 0) > 30 * 864e5);
    if (stale.length) {
      const got = await storeItems(stale, progress);
      for (const id of stale) if (got.has(id)) cache[id] = { at: Date.now(), v: CACHE_V, it: got.get(id) };
      let n = 0;
      const tiempo = creaTiempo(); tiempo.texto(0, stale.length);
      await pool(stale, 8, async (id) => {
        const c = cache[id] || (cache[id] = { at: 0 }), a = (c.it && c.it.assets) || {};
        const lg = await exists(legacy(id, 'logo.png'));
        c.lg = { logo: !!lg };
        let unsure = lg === null;
        if (!(a.library_capsule_2x || a.library_capsule)) { const cv = await exists(legacy(id, 'library_600x900_2x.jpg')); c.lg.cover600 = cv !== false; unsure = unsure || cv === null; }
        let vidUnsure = false;
        for (const u of videoCandidates(c.it)) { const r = await exists(u); if (r) { c.lg.video = u; break; } if (r === null) vidUnsure = true; }
        if (unsure || (vidUnsure && !c.lg.video)) c.at = 0; // algo no se pudo comprobar: se repite en la próxima sincronización
        if (++n % 25 === 0) progress(junta(`Steam: arte ${n} de ${stale.length}…`, tiempo.texto(n, stale.length)));
      });
      fs.mkdirSync(path.dirname(cacheF), { recursive: true });
      fs.writeFileSync(cacheF, JSON.stringify(cache));
    }
    const tags = await tagNames();
    const games = owned.map((o) => gameFrom(o, cache[o.appid] && cache[o.appid].it, tags, cache[o.appid] && cache[o.appid].lg))
      .sort((x, y) => x.title.localeCompare(y.title, 'es'));
    const lib = { source: 'steam', steamid, who: String(accounts.who), synced: new Date().toISOString(), platforms: [PLATFORM], games };
    fs.mkdirSync(libDir(), { recursive: true });
    fs.writeFileSync(libFile() + '.part', JSON.stringify(lib));
    fs.renameSync(libFile() + '.part', libFile());
    log('Steam sincronizado', games.length, 'juegos');
    return { ok: true, games: games.length, played: games.filter((g) => g.steam.minutes > 0).length };
  }

  // ---------- 4.18.0: tus logros de un juego ----------
  // Nombres, textos en español, iconos y qué porcentaje de jugadores tiene cada uno: GetGameAchievements (sin clave). Los que
  // tienes tú y cuándo: GetPlayerAchievements (con tu clave; pide «Detalles del juego» en público). Lo último que se supo se
  // guarda en steam/logros/<juego>.json para cuando no hay conexión.
  const logrosMem = new Map();
  async function mios(key, steamid, appid) {
    const r = await net.fetch(`${API}/ISteamUserStats/GetPlayerAchievements/v1/?key=${encodeURIComponent(key)}&steamid=${steamid}&appid=${appid}`, { headers: { 'User-Agent': 'Relicario/' + version }, signal: AbortSignal.timeout(60e3) });
    let ps = null;
    try { ps = (await r.json()).playerstats; } catch (e) { /* Steam contesta con una página si la clave no vale */ }
    if (ps && ps.success && ps.achievements) return new Map(ps.achievements.filter((a) => a.achieved).map((a) => [String(a.apiname).toLowerCase(), a.unlocktime || 0]));
    if (ps && /not public|private/i.test(ps.error || '')) return null;
    if (ps && (r.ok || r.status === 400)) return new Map(); // el juego no lleva estadísticas tuyas
    if (r.status === 401 || r.status === 403) throw new Error('Steam no acepta la clave de API. Revísala en Ajustes → Cuentas.');
    throw new Error(r.status === 429 ? 'Steam pide esperar un poco. Prueba dentro de unos minutos.' : 'Steam respondió ' + r.status);
  }
  // jugado (5.9.0, la pared de Logros): última vez que lo abriste, en segundos. Si lo guardado es de después, vale una semana;
  // media hora si es un juego de estas dos semanas, porque «jugado» es de la última sincronización y puedes haber seguido jugando.
  async function logros(accounts, appid, force, jugado) {
    const key = String(accounts.key || '').trim(), who = String(accounts.who || '').trim();
    if (!key || !who) throw new Error('Pon tu clave y tu perfil de Steam en Ajustes → Cuentas.');
    const quien = key + '|' + who, m = logrosMem.get(appid), f = path.join(dataDir(), 'steam', 'logros', appid + '.json');
    if (!force && m && m.quien === quien && Date.now() - m.at < 5 * 60e3 && m.at > (jugado || 0) * 1000) return m.data;
    if (jugado) {
      let hecho = 0; const vale = Date.now() - jugado * 1000 < 14 * 864e5 ? 30 * 60e3 : 7 * 864e5;
      try { hecho = fs.statSync(f).mtimeMs; } catch (e) { /* aún no está */ }
      const have = hecho > jugado * 1000 && Date.now() - hecho < vale ? read(f, null) : null;
      if (have && have.who === who && !have.privado) return have;
    }
    try {
      const lib = read(libFile(), null);
      const steamid = lib && lib.who === String(accounts.who) && lib.steamid ? lib.steamid : await resolveId(key, who);
      const j = await getJSON(`${API}/IPlayerService/GetGameAchievements/v1/?appid=${appid}&language=spanish`);
      const defs = ((j && j.response && j.response.achievements) || []).filter((a) => a && a.internal_name && !a.archived);
      const tengo = defs.length ? await mios(key, steamid, appid) : new Map();
      const icono = (n) => (n ? `${ICONOS}${appid}/${n}` : '');
      const achs = defs.map((a) => {
        const k = String(a.internal_name).toLowerCase(), si = !!tengo && tengo.has(k);
        return { id: a.internal_name, title: String(a.localized_name || a.internal_name).trim(), desc: a.localized_desc || '', oculto: !!a.hidden, pct: +a.player_percent_unlocked || 0,
          icon: icono(a.icon), gris: icono(a.icon_gray || a.icon), si, fecha: si ? tengo.get(k) : 0 };
      // Primero los que tienes, del último al primero; luego los que faltan, del más común al más raro.
      }).sort((a, b) => b.si - a.si || (a.si ? b.fecha - a.fecha : 0) || b.pct - a.pct);
      const data = { who, total: achs.length, got: achs.filter((a) => a.si).length, privado: !tengo, achs };
      logrosMem.set(appid, { at: Date.now(), quien, data });
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f + '.part', JSON.stringify(data)); fs.renameSync(f + '.part', f);
      return data;
    } catch (e) {
      log('Steam logros', appid, e.message);
      const have = read(f, null);
      if (have && have.who === who) return { ...have, aviso: e.message };
      throw e;
    }
  }

  const info = () => { const l = read(libFile(), null); return l ? { games: (l.games || []).length, synced: l.synced || '', who: l.who || '' } : null; };
  return { sync, info, logros, root: () => path.join(dataDir(), 'steam'), _test: { gameFrom, resolveId } };
}

module.exports = { createSteam, PLATFORM };
