// relicario 2.22.0 — Descargar de ScreenScraper sin Skraper (proceso principal).
// Con las claves de desarrollador (Ajustes → Cuentas) relicario pide a ScreenScraper, juego a juego (2.26.0: tantos a la
// vez como hilos le dé ScreenScraper a tu usuario; sin usuario, de uno en uno), el arte y los datos que le FALTAN a cada juego de la biblioteca, también en PS4 y Switch, que
// Skraper no tiene. Va en segundo plano, se puede pausar, sigue donde lo dejó al volver a abrir relicario y para
// solo al llegar al límite de peticiones del día (sigue al día siguiente).
//
// La biblioteca (games.json) NO se toca: lo bajado va a Relicario-datos/screenscraper/ (imágenes en
// <consola>/<tipo>/ y lo de cada juego en <consola>.json) y se añade al cargar (merge), como igdb.json. Lo que ya
// tiene un juego (lo importado de Skraper, lo de libretro, tus manuales) manda: solo se rellenan huecos.
const fs = require('fs');
const path = require('path');

const SS = process.env.ALEJANDRIA_SS_URL || 'https://api.screenscraper.fr/api2/';
const SOFT = 'Relicario';
const REGIONS = ['es', 'sp', 'eu', 'wor', 'us', 'uk', 'fr', 'jp', 'ss'];
// Tipo de ScreenScraper → tipo de arte de relicario (por orden de preferencia).
const MEDIA = [['box-2D', 'box_front'], ['box-2D-back', 'box_back'], ['box-2D-side', 'box_spine'], ['box-texture', 'box_full'],
  ['box-3D', 'box_3d'], ['wheel-hd', 'logo'], ['wheel', 'logo'], ['support-2D', 'media'], ['support-texture', 'media_label'],
  ['sstitle', 'title_screen'], ['ss', 'screenshot'], ['fanart', 'fanart'], ['manuel', 'manual'],
  ['video-normalized', 'video'], ['video', 'video'],
  // 2.22.1: lo demás que bajaba Skraper (sin los logos carbono y acero, que Juanjo no quiere)
  ['screenmarquee', 'marquee'], ['screenmarqueesmall', 'marquee'], ['steamgrid', 'steamgrid'], ['maps', 'map'],
  ['mixrbv1', 'mix'], ['mixrbv2', 'mix']];
// «Lo esencial»: la caja por delante y por detrás, el lomo, el logo, el cartucho o disco y el manual.
const ESSENTIAL = ['box_front', 'box_back', 'box_spine', 'logo', 'media', 'manual'];
const EVERYTHING = [...ESSENTIAL, 'box_full', 'box_3d', 'media_label', 'title_screen', 'screenshot', 'fanart', 'video',
  'marquee', 'steamgrid', 'map', 'mix'];
const TODO = 'todo2'; // 2.22.1 (fichas viejas): ya se pidió todo EVERYTHING
const TIMEOUT = 2 * 60e3, TIMEOUT_MEDIA = 10 * 60e3; // 2.26.0: una petición colgada no deja parado un hilo
const DISC = new Set(['ps1', 'ps2', 'ps3', 'ps4', 'gc', 'wii', 'dc', 'x360']);

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
const query = (s) => String(s || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/["\\:()]/g, ' ').replace(/\s+/g, ' ').trim();
const safe = (s) => String(s).replace(/[^\w.-]/g, '_');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function similar(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bg = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = bg(a), B = bg(b); let inter = 0;
  for (const [k, n] of A) inter += Math.min(n, B.get(k) || 0);
  return (2 * inter) / (a.length - 1 + b.length - 1);
}
const IMG_OK = (h) => (h[0] === 0xff && h[1] === 0xd8) || h.toString('latin1', 1, 4) === 'PNG' || h.toString('latin1', 8, 12) === 'WEBP' || h.toString('latin1', 0, 3) === 'GIF';
const PDF_OK = (h) => h.toString('latin1', 0, 4) === '%PDF';
const MP4_OK = (h) => h.toString('latin1', 4, 8) === 'ftyp' || (h[0] === 0x1a && h[1] === 0x45);

function createDescargador({ net, dataDir, creds, rawGames, ssSystems, hasLocal = () => ({}), isGreen = () => false, log = () => {}, send = () => {} }) {
  const root = () => path.join(dataDir(), 'screenscraper');
  const stateFile = () => path.join(root(), 'estado.json');
  const platFile = (p) => path.join(root(), safe(p) + '.json');
  const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  const writeJSON = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); };

  // estado.json: { on, platforms: [ids en orden], mode: 'esencial'|'todo', day, today, limit, total }
  let st = readJSON(stateFile(), null) || {};
  st = { on: false, platforms: [], mode: 'esencial', kinds: [...ESSENTIAL], day: today(), today: 0, limit: 100000, total: 0, ...st };
  // 2.22.8: el tope era 20.000 al día, pero con claves de desarrollador ScreenScraper deja 100.000 (lo dice tu ficha de
  // miembro). Si te pasas del tuyo, ScreenScraper responde 430 y se sigue al día siguiente, así que no hace falta más.
  if (st.limit === 20000) st.limit = 100000;
  const saveState = () => { try { writeJSON(stateFile(), st); } catch (e) { log('ScreenScraper (descargas):', e.message); } };
  const plats = new Map(); // consola → { games: { id: { ss, m, nf, got: {tipo: ruta}, d: {datos} } } }
  const platData = (p) => { if (!plats.has(p)) plats.set(p, readJSON(platFile(p), null) || { games: {} }); return plats.get(p); };
  const dirty = new Set();
  const flush = () => { for (const p of dirty) try { writeJSON(platFile(p), platData(p)); } catch (e) { log('ScreenScraper (descargas):', e.message); } dirty.clear(); };

  // ---------- Al cargar la biblioteca: añadir lo bajado (solo huecos) ----------
  let memo = null;
  function merge(g, fileUrl) {
    if (!g || !g.id || !g.platform) return;
    if (!memo) memo = new Map();
    if (!memo.has(g.platform)) memo.set(g.platform, readJSON(platFile(g.platform), null));
    const pd = memo.get(g.platform); const x = pd && pd.games && pd.games[g.id];
    if (!x || x.nf) return;
    if (x.ss && !g.ssId) g.ssId = x.ss;
    const d = x.d || {};
    // La descripción de ScreenScraper (en español si la hay) gana a la de IGDB, que va en inglés, como la de Skraper.
    if (d.description && (!g.description || /^IGDB/.test(g.descriptionSource || ''))) { g.description = d.description; g.descriptionSource = 'ScreenScraper'; }
    for (const k of ['developer', 'publisher', 'genre', 'players']) if (!g[k] && d[k]) g[k] = d[k];
    if (!g.year && d.year) g.year = d.year;
    g.art = g.art || [];
    for (const [kind, rel] of Object.entries(x.got || {})) {
      const abs = path.join(root(), rel);
      const url = fileUrl('', abs);
      if (kind === 'manual') { if (!g.manualUrl) { g.manualPath = abs; g.manualUrl = url; } continue; }
      if (kind === 'video') { if (!g.video) g.video = url; continue; }
      // 2.22.1: también en cada versión, porque la pestaña Arte enseña el de la versión elegida (si no, no salía).
      for (const v of g.versions || []) if (v && Array.isArray(v.art) && !v.art.some((a) => a.type === kind)) v.art.push({ type: kind, src: url, label: 'ScreenScraper' });
      if (g.art.some((a) => a.type === kind)) continue;
      g.art.push({ type: kind, src: url, label: 'ScreenScraper' });
      if (kind === 'box_front' && !g.cover) g.cover = url;
      if (kind === 'logo' && !g.logo) g.logo = url;
    }
  }
  const resetMemo = () => { memo = null; };

  // ---------- Qué le falta a cada juego ----------
  function present(g) {
    const have = new Set((g.art || []).map((a) => a && a.type).filter(Boolean));
    for (const v of g.versions || []) for (const a of v.art || []) if (a && a.type) have.add(a.type);
    if (g.cover || g.coverUrl) have.add('box_front');
    if (g.logo || g.logoUrl) have.add('logo');
    if (g.manual || (g.manualPages && g.manualPages.length)) have.add('manual');
    if (g.video || g.videoUrl) have.add('video');
    const loc = hasLocal(g) || {}; // contraportada, lomo y manual bajados antes desde la ficha
    for (const k of Object.keys(loc)) if (loc[k]) have.add(k);
    return have;
  }
  // 2.22.2: «A mi gusto» = los tipos que marques uno a uno (st.kinds).
  const wanted = () => (st.mode === 'todo' ? EVERYTHING : st.mode === 'elegir' ? EVERYTHING.filter((k) => (st.kinds || []).includes(k)) : ESSENTIAL);
  // Lo que ya se le pidió a ScreenScraper para este juego (si no lo bajó, es que no lo tiene). Las fichas de la 2.22.0/1
  // guardaban solo el modo.
  const askedOf = (x) => new Set(x.asked || (x.m === TODO ? EVERYTHING : x.m === 'todo' ? EVERYTHING.slice(0, 13) : x.m === 'esencial' ? ESSENTIAL : []));
  function needs(g) {
    const pd = platData(g.platform), x = pd.games[g.id];
    if (x && x.nf) return [];
    const have = present(g);
    for (const k of Object.keys((x && x.got) || {})) have.add(k);
    const asked = x ? askedOf(x) : new Set();
    return wanted().filter((k) => !have.has(k) && !asked.has(k));
  }

  // ---------- Peticiones ----------
  // 2.26.0: los hilos y el cupo van con tu usuario, así que un rechazo no es para siempre: se vuelve a probar al darle a
  // Empezar y cada media hora (antes, hasta reabrir relicario).
  let badUser = '', badAt = 0;
  const rejected = (c) => badUser === userKey(c) && Date.now() - badAt < 30 * 60e3;
  const userKey = (c) => c.user + '\u0000' + (c.password || '');
  function params(noUser) {
    const c = creds();
    if (!c.devid || !c.devpassword) { const e = new Error('Faltan las claves de desarrollador de ScreenScraper (Ajustes → Cuentas)'); e.fatal = true; throw e; }
    const p = new URLSearchParams({ devid: c.devid.trim(), devpassword: c.devpassword.trim(), softname: SOFT, output: 'json' });
    if (c.user && !noUser && !rejected(c)) { p.set('ssid', c.user.trim()); p.set('sspassword', (c.password || '').trim()); }
    return p;
  }
  // 2.26.0: hilos = peticiones abiertas a la vez. Cada juego va en serie, así que hilos = juegos a la vez. Lo dice
  // ScreenScraper en cada respuesta (maxthreads); hasta saberlo, uno. Si se queja de que son muchos (429) se baja uno y
  // se recupera poco a poco.
  const MAX_THREADS = 8;
  let maxThreads = 1, less = 0, lessAt = 0, perMin = 0;
  const threads = () => {
    if (less && Date.now() - lessAt > 2 * 60e3) { less--; lessAt = Date.now(); }
    return Math.max(1, maxThreads - less);
  };
  function setThreads(n) {
    n = Math.max(1, Math.min(MAX_THREADS, +n || 1));
    if (n === maxThreads) return;
    log('ScreenScraper (descargas): juegos a la vez:', n);
    maxThreads = n; less = 0;
    if (pump) pump();
  }
  // Tope de peticiones por minuto (maxrequestspermin): si se llena, se espera un poco antes de pedir más.
  const lastMin = [];
  async function turn() {
    for (;;) {
      const now = Date.now();
      while (lastMin.length && now - lastMin[0] >= 60e3) lastMin.shift();
      if (!perMin || lastMin.length < perMin) { lastMin.push(now); return; }
      await wait(60e3 - (now - lastMin[0]) + 20);
    }
  }
  // Lo que ScreenScraper responde cuando no puede atender: hay que esperar y repetir, no dar la imagen por inexistente.
  const busyStatus = (n) => n === 401 || n === 423 || n === 429 || n >= 500;
  const offline = (e) => {
    const slow = !!e && /^(Timeout|Abort)Error$/.test(e.name);
    const err = new Error(slow ? 'ScreenScraper tarda demasiado' : 'Sin conexión con ScreenScraper'); err.offline = !slow; return err;
  };
  function failure(status, what) {
    const err = new Error(status === 430 || status === 431 ? 'Límite de hoy alcanzado' : status === 429 ? 'Demasiadas descargas a la vez' : what || 'ScreenScraper está saturado');
    if (status === 430 || status === 431) err.tomorrow = true;
    else if (status === 429) err.busy = true;
    return err;
  }
  const count = () => { if (st.day !== today()) { st.day = today(); st.today = 0; } st.today++; st.total++; speed.req++; };
  // Devuelve el JSON, null si ScreenScraper no conoce el juego, o lanza un error (.fatal, .tomorrow, .busy, .offline o nada: repetir más tarde).
  async function ss(endpoint, extra, noUser) {
    const p = params(noUser);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    await turn(); count();
    let r, text;
    try { r = await net.fetch(SS + endpoint + '?' + p, { headers: { 'User-Agent': SOFT }, signal: AbortSignal.timeout(TIMEOUT) }); text = await r.text(); }
    catch (e) { throw offline(e); }
    if (r.status === 403 && p.has('ssid') && /utilisateur/i.test(text)) {
      if (!rejected(creds())) log('ScreenScraper (descargas): no acepta tu usuario o contraseña; sigo sin él, de uno en uno');
      badUser = userKey(creds()); badAt = Date.now(); setThreads(1);
      return ss(endpoint, extra, true);
    }
    if (r.status === 404 || (r.status === 400 && endpoint === 'jeuInfos.php') || (r.ok && /non trouv/i.test(text.slice(0, 200)))) return null;
    if (!r.ok) {
      const why = text.replace(/\s+/g, ' ').trim().slice(0, 160);
      log('ScreenScraper (descargas)', endpoint, r.status, why);
      if (r.status === 403) { const err = new Error('ScreenScraper no acepta las claves de desarrollador'); err.fatal = true; throw err; }
      throw failure(r.status);
    }
    let json = null;
    // 2.26.0: una respuesta a medias ya no cuenta como «no está» (se quedaba sin arte para siempre): se repite luego.
    try { json = JSON.parse(text); } catch (e) { throw new Error('ScreenScraper ha respondido a medias'); }
    // Con tu usuario, ScreenScraper dice cuántas llevas hoy y cuántas puedes: se usa eso.
    const u = json && json.response && json.response.ssuser;
    if (u) { if (+u.requeststoday) st.today = Math.max(st.today, +u.requeststoday); if (+u.maxrequestsperday) st.ssMax = +u.maxrequestsperday; if (+u.maxrequestspermin) perMin = +u.maxrequestspermin; }
    if (p.has('ssid')) { badUser = ''; if (u && +u.maxthreads) setThreads(u.maxthreads); } else setThreads(1);
    return json;
  }
  const limit = () => Math.min(st.limit, st.ssMax || Infinity);
  async function download(url, file, ok, retry = true) {
    await turn(); count();
    let r, buf;
    try { r = await net.fetch(url, { headers: { 'User-Agent': SOFT }, signal: AbortSignal.timeout(TIMEOUT_MEDIA) }); buf = Buffer.from(await r.arrayBuffer()); }
    catch (e) { throw offline(e); }
    // 2.26.0: con varias a la vez es más fácil que alguna imagen se encuentre ScreenScraper ocupado. Antes se daba por
    // inexistente y no se volvía a pedir; ahora se espera y se repite.
    if (r.status === 430 || r.status === 431 || r.status === 403 || busyStatus(r.status)) throw failure(r.status, r.status === 403 && 'ScreenScraper no deja bajar una imagen');
    if (!r.ok) return false;
    if (buf.length < 3000 && !ok(buf) && /quota|satur|threads|ferm[ée]|erreur/i.test(buf.toString('utf8'))) throw failure(0);
    speed.bytes += buf.length;
    if (buf.length < 1000 || !ok(buf)) { // «NOMEDIA», texto de error…
      if (!retry || /^\s*NOMEDIA/.test(buf.toString('latin1', 0, 20))) return false;
      await wait(1000); return download(url, file, ok, false); // ha llegado mal: se prueba otra vez
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', buf); fs.renameSync(file + '.tmp', file);
    return true;
  }

  // Buscar el juego: por el nombre de la ROM (los catálogos usan los nombres No-Intro/Redump, que ScreenScraper conoce)
  // y, si no, por el título. Con la búsqueda solo vale si el nombre coincide de verdad (no se arriesga a mezclar juegos).
  async function findGame(g) {
    const sys = ssSystems[g.platform];
    const base = sys ? { systemeid: String(sys) } : {};
    const vs = (g.versions || []).filter((v) => v && v.name);
    const v = vs.find((x) => x.preferred) || vs[0];
    if (v) {
      const r = await ss('jeuInfos.php', { ...base, romtype: DISC.has(g.platform) ? 'iso' : 'rom', romnom: v.name + (DISC.has(g.platform) ? '.iso' : '.zip') });
      const j = r && r.response && r.response.jeu;
      if (j && j.id) return j;
    }
    const want = norm(g.title);
    if (want.length < 2) return null;
    const r = await ss('jeuRecherche.php', { ...base, recherche: query(g.title) });
    const jeux = ((r && r.response && r.response.jeux) || []).filter((j) => j && j.id);
    const names = (j) => (j.noms || []).map((n) => norm(n.text));
    const best = jeux.find((j) => names(j).includes(want)) || jeux.find((j) => names(j).some((n) => similar(n, want) >= 0.9));
    if (!best) return null;
    if (best.medias && best.medias.length) return best;
    const info = await ss('jeuInfos.php', { ...base, gameid: String(best.id) });
    return (info && info.response && info.response.jeu) || best;
  }
  const regionRank = (m) => (REGIONS.indexOf(m.region || '') + 1) || (m.region ? 50 : 40);
  const textOf = (list, prefer = ['es', 'sp', 'en']) => {
    const arr = (Array.isArray(list) ? list : []).filter((x) => x && x.text);
    for (const l of prefer) { const x = arr.find((y) => (y.langue || y.region) === l); if (x) return x.text; }
    return arr[0] ? arr[0].text : '';
  };

  async function doGame(g, need) {
    const pd = platData(g.platform);
    const x = pd.games[g.id] || { got: {} };
    const j = await findGame(g);
    // Desde aquí lo que se vaya bajando queda apuntado: si se corta a medias, no se vuelve a bajar.
    if (j && !pd.games[g.id]) pd.games[g.id] = x;
    if (!j) { pd.games[g.id] = { ...x, nf: 1 }; dirty.add(g.platform); return { nf: true }; }
    x.ss = String(j.id);
    // Datos: los que vienen en la misma respuesta (no gastan peticiones).
    const d = x.d || {};
    const syn = textOf(j.synopsis); if (syn) d.description = syn;
    if (j.developpeur && j.developpeur.text) d.developer = j.developpeur.text;
    if (j.editeur && j.editeur.text) d.publisher = j.editeur.text;
    if (j.joueurs && j.joueurs.text) d.players = String(j.joueurs.text).replace(/^1-/, '');
    const genre = (j.genres || []).map((ge) => textOf(ge.noms)).filter(Boolean).slice(0, 2).join(', '); if (genre) d.genre = genre;
    const yr = ((j.dates || []).map((t) => String(t.text || '').slice(0, 4)).filter((t) => /^\d{4}$/.test(t)).sort()[0]);
    if (yr) d.year = +yr;
    x.d = d;
    const medias = (j.medias || []).filter((m) => m && m.url && m.type);
    let n = 0;
    for (const kind of need) {
      if (x.got[kind]) continue;
      const types = MEDIA.filter(([, k]) => k === kind).map(([t]) => t);
      const cands = medias.filter((m) => types.includes(m.type))
        .sort((a, b) => types.indexOf(a.type) - types.indexOf(b.type) || regionRank(a) - regionRank(b));
      for (const m of cands.slice(0, 2)) { // si la primera es una plantilla verde, se prueba otra región
        const ext = kind === 'manual' ? 'pdf' : kind === 'video' ? 'mp4' : (/^(png|jpg|jpeg|webp|gif)$/i.test(m.format || '') ? m.format.toLowerCase() : 'png');
        const rel = path.join(safe(g.platform), kind, safe(g.id) + '.' + ext);
        const file = path.join(root(), rel);
        if (!(await download(m.url, file, kind === 'manual' ? PDF_OK : kind === 'video' ? MP4_OK : IMG_OK))) continue;
        if (kind !== 'manual' && kind !== 'video' && isGreen(file)) { try { fs.unlinkSync(file); } catch (e) { /* nada */ } continue; }
        x.got[kind] = rel.split(path.sep).join('/'); n++; dirty.add(g.platform);
        break;
      }
    }
    x.asked = [...new Set([...askedOf(x), ...need])]; delete x.m; delete x.nf;
    pd.games[g.id] = x; dirty.add(g.platform);
    return { files: n };
  }

  // ---------- El bucle ----------
  // 2.22.8: cuánto tarda de verdad (va a registro.txt cada 25 juegos), para saber si lo lento es ScreenScraper.
  const speed = { t: Date.now(), games: 0, req: 0, bytes: 0, wait: 0 };
  function speedLog() {
    const min = (Date.now() - speed.t) / 60e3; if (min <= 0) return;
    log(`ScreenScraper (descargas): ${speed.games} juegos en ${min.toFixed(1)} min (${(speed.games / min).toFixed(1)}/min) · ${speed.req} peticiones (${((Date.now() - speed.t - speed.wait) / 1000 / Math.max(1, speed.req)).toFixed(1)} s de media) · ${(speed.bytes / 1048576).toFixed(0)} MB bajados · ${Math.round(speed.wait / 1000)} s esperando · ${threads()} a la vez`);
    Object.assign(speed, { t: Date.now(), games: 0, req: 0, bytes: 0, wait: 0 });
  }
  let pump = null, hold = null, fails = 0, rounds = 0, lastFlush = 0;
  let again = false, done = 0, running = false, stopAsked = false, sleepUntil = 0, wake = null, lastError = '', current = null, counts = null;
  function status() {
    if (st.day !== today()) { st.day = today(); st.today = 0; }
    return { on: !!st.on, running, mode: st.mode, kinds: st.kinds || ESSENTIAL, platforms: st.platforms, today: st.today, limit: limit(), total: st.total,
      sleepUntil, error: lastError, current, counts, threads: threads(), noUser: !creds().user, user: !badUser };
  }
  const push = () => send(status());
  // Una sola espera para todos los hilos: si fallan varios a la vez no se suman.
  function snooze(ms, why) {
    if (hold) return hold;
    const t0 = Date.now(); let timer = null;
    sleepUntil = t0 + ms; lastError = why || '';
    log('ScreenScraper (descargas): espero', Math.round(ms / 1000), 's ·', why || '');
    hold = new Promise((r) => { wake = r; timer = setTimeout(r, ms); }).then(() => {
      clearTimeout(timer); wake = null; hold = null; sleepUntil = 0; speed.wait += Date.now() - t0;
    });
    push();
    return hold;
  }
  function msToTomorrow() { const d = new Date(); d.setHours(24, 5, 0, 0); return d - Date.now(); }
  // Recuento por consola (lo que queda y lo hecho), para la pantalla.
  // 2.22.3: cede el proceso cada pocos ms (con decenas de miles de juegos lo dejaba congelado al abrir relicario).
  let lastBreath = Date.now();
  const breathe = async () => { if (Date.now() - lastBreath > 12) { await new Promise((r) => setImmediate(r)); lastBreath = Date.now(); } };
  async function tally(games) {
    const out = {};
    for (const g of games) {
      await breathe();
      if (!ssSystems[g.platform]) continue;
      const c = out[g.platform] || (out[g.platform] = { games: 0, pending: 0, done: 0, nf: 0, miss: {} });
      c.games++;
      const x = platData(g.platform).games[g.id];
      if (x && x.nf) { c.nf++; continue; }
      const ns = needs(g);
      if (!ns.length) { c.done++; continue; }
      c.pending++;
      for (const k of ns) c.miss[k] = (c.miss[k] || 0) + 1; // 2.22.4: qué falta, para verlo en la pantalla
    }
    return out;
  }
  // 2.26.0: varios juegos a la vez (threads()), cada uno en serie. Si algo falla, el juego vuelve a la cola: no se da
  // por hecho ni por inexistente.
  let okCount = 0;
  const PAUSES = [30e3, 2 * 60e3, 5 * 60e3, 10 * 60e3, 20 * 60e3, 30 * 60e3]; // si sigue fallando, cada vez más
  function runQueue(p, q) {
    return new Promise((resolve) => {
      let active = 0;
      let over = false;
      const finish = () => { over = true; pump = null; resolve(); };
      const next = () => {
        if (over) return;
        if (stopAsked || !q.length) { if (!active) finish(); return; }
        if (hold) { hold.then(next); return; }
        if (st.day !== today()) { st.day = today(); st.today = 0; }
        if (st.today >= limit() - 30) { save(); snooze(msToTomorrow(), 'Límite de hoy alcanzado: sigue mañana').then(next); return; }
        // Tras una espera prueba uno solo; en cuanto va bien, vuelven todos.
        while (active < (rounds ? 1 : threads()) && q.length) {
          active++;
          one(p, q.shift(), q).catch((e) => log('ScreenScraper (descargas):', e.stack || e.message))
            .then(() => wait(60)).then(() => { active--; next(); });
        }
      };
      pump = next;
      next();
    });
  }
  async function one(p, it, q) {
    const { g, need } = it;
    current = { platform: p, title: g.title };
    push();
    try {
      const r = await doGame(g, need);
      const c = counts && counts[p];
      if (c) { c.pending = Math.max(0, c.pending - 1); if (r.nf) c.nf++; else c.done++; for (const k of need) if (c.miss && c.miss[k]) c.miss[k]--; }
      okCount++; fails = 0; rounds = 0;
      if (!hold) lastError = '';
      if (Date.now() - lastFlush > 15e3) { lastFlush = Date.now(); save(); }
      if (++speed.games >= 25) speedLog();
    } catch (e) {
      save();
      if (e.fatal) { lastError = e.message; st.on = false; stopAsked = true; if (wake) wake(); return; }
      if (e.tomorrow) { q.unshift(it); st.today = Math.max(st.today, limit()); if (!hold) snooze(msToTomorrow(), 'Límite de hoy alcanzado: sigue mañana'); return; }
      if (e.busy) {
        q.unshift(it);
        if (hold) return;
        if (threads() > 1) less++;
        lessAt = Date.now();
        snooze(Math.min(60e3, 10e3 * ++rounds), e.message + ': espero un momento'); return;
      }
      // Si otros juegos van bien y este falla una y otra vez, el problema es él: se deja pendiente para otro día.
      if (!e.offline) {
        if (!it.tries++) it.ok = okCount;
        if (it.tries >= 4 && okCount > it.ok) { log('ScreenScraper (descargas): dejo para otro día', g.id, '·', e.message); return; }
        q.push(it);
      } else q.unshift(it);
      // Un fallo suelto no para a los demás; tres seguidos sin que nada vaya bien (o sin conexión), sí.
      fails++;
      if (!hold && (e.offline || fails >= 3)) { snooze(PAUSES[Math.min(++rounds, PAUSES.length) - 1], e.message + ': vuelvo a probar en un rato'); }
    }
  }
  async function loop() {
    if (running) return;
    running = true; stopAsked = false; lastError = ''; fails = 0; rounds = 0;
    try {
      await wait(0);
      const games = rawGames();
      counts = await tally(games);
      push();
      for (const p of [...st.platforms]) {
        if (stopAsked) break;
        const list = games.filter((g) => g.platform === p && ssSystems[p]);
        // Primero los que tienen menos (más le van a lucir), luego el resto; dentro, por título.
        const q = [];
        for (const g of list) { await breathe(); const n = needs(g); if (n.length) q.push([g, n]); }
        q.sort((a, b) => b[1].length - a[1].length || String(a[0].title).localeCompare(String(b[0].title)));
        await runQueue(p, q.map(([g, need]) => ({ g, need, tries: 0, ok: 0 })));
      }
      if (!stopAsked && !again) { st.on = false; current = null; }
    } catch (e) { lastError = e.message; log('ScreenScraper (descargas):', e.stack || e.message); }
    finally {
      flush(); saveState(); running = false; current = null; resetMemo(); push();
      // 2.22.7: si le diste a Empezar (u otras consolas) mientras acababa, vuelve a empezar con lo nuevo.
      if (again && st.on) { again = false; setTimeout(resume, 500); }
      again = false;
    }
  }
  function start(opts = {}) {
    if (opts.platforms) st.platforms = opts.platforms.filter((p) => ssSystems[p]);
    if (opts.mode) st.mode = ['todo', 'elegir'].includes(opts.mode) ? opts.mode : 'esencial';
    if (Array.isArray(opts.kinds)) st.kinds = opts.kinds.filter((k) => EVERYTHING.includes(k));
    if (!st.platforms.length) return status();
    st.on = true; saveState();
    // 2.22.7: antes, Pausar y Empezar enseguida dejaba «En marcha» sin bajar nada (el bucle viejo acababa por la pausa
    // y no arrancaba otro). Ahora la pausa se anula y, si el bucle ya iba, se repasa la lista al acabar.
    stopAsked = false; badUser = '';
    if (!running) loop();
    else { again = true; if (wake) wake(); if (pump) pump(); }
    return status();
  }
  function pause() { st.on = false; stopAsked = true; saveState(); if (wake) wake(); push(); return status(); }
  function configure(opts = {}) {
    if (opts.platforms) st.platforms = opts.platforms.filter((p) => ssSystems[p]);
    if (opts.mode) st.mode = ['todo', 'elegir'].includes(opts.mode) ? opts.mode : 'esencial';
    if (Array.isArray(opts.kinds)) st.kinds = opts.kinds.filter((k) => EVERYTHING.includes(k));
    if (opts.limit) st.limit = Math.max(100, +opts.limit || 100000);
    saveState();
    if (!running) counts = null;
    return status();
  }
  async function info() {
    if (!counts && !running) counts = await tally(rawGames());
    return status();
  }
  // Al abrir relicario: si estaba en marcha, sigue sola.
  function resume() { if (st.on && st.platforms.length && !running) loop(); }
  // 2.22.7: vigilante: si está en marcha pero el bucle se ha parado por lo que sea, sigue solo (cada minuto).
  const guard = setInterval(() => {
    if (!st.on || running || stopAsked || !st.platforms.length) return;
    log('ScreenScraper (descargas): estaba en marcha pero parada; sigo', lastError ? '(' + lastError + ')' : '');
    loop();
  }, 60e3);
  if (guard.unref) guard.unref();

  const save = () => { flush(); saveState(); }; // al cerrar relicario
  // 2.22.2: «Borrar imágenes verdes»: lo bajado que se ha mandado a la papelera se olvida (se volverá a pedir).
  function forget(files) {
    const set = new Set([...files].map((f) => path.resolve(f)));
    let n = 0;
    let ents = []; try { ents = fs.readdirSync(root()).filter((f) => f.endsWith('.json') && f !== 'estado.json'); } catch (e) { return 0; }
    for (const f of ents) {
      const p = f.slice(0, -5), pd = platData(p);
      for (const x of Object.values(pd.games || {})) for (const [k, rel] of Object.entries(x.got || {})) {
        if (!set.has(path.resolve(root(), rel))) continue;
        delete x.got[k]; x.asked = [...askedOf(x)].filter((a) => a !== k); delete x.m; dirty.add(p); n++;
      }
    }
    flush(); resetMemo(); counts = null;
    return n;
  }
  const dir = () => root();
  return { forget, dir, save, merge, resetMemo, start, pause, configure, info, resume, status, _test: { needs, findGame, doGame, present } };
}

module.exports = { createDescargador, ESSENTIAL, EVERYTHING };
