// relicario — pestaña «Papel» (guías y revistas) y manuales de ScreenScraper bajo demanda (proceso principal).
// · Guías y revistas: busca en Internet Archive (advancedsearch) por el título del juego. Al abrir una, se baja su PDF
//   a Relicario-datos/papel/descargas/<identificador>.pdf y se ve en el visor de la app.
// · Tus PDF: los de Relicario-datos/papel/ (y la carpeta elegida en Ajustes) cuyo nombre contiene el título del juego.
// · Enlaces: búsquedas del juego en Retromags, Out of Print Archive y Retro CDN, y revistas de su consola en Internet Archive.
// · Manuales: con las claves de desarrollador de ScreenScraper, busca el juego (jeuRecherche) y baja su manual
//   (medias de tipo «manuel») a Relicario-datos/manuales/<id>.pdf; desde ahí sale en la pestaña Manual.
const { creaTiempo, dura } = require('./renderer/tiempo'); // 3.4.4
const fs = require('fs');
const path = require('path');
const { editionOf, sameBox } = require('./descargador-ss'); // 3.11.1
const { RANKED } = require('./orden-descarga'), nombre = require('./nombre-ss'), cajasLB = require('./cajas-lb'); // 5.2.1

const IA = process.env.ALEJANDRIA_IA_URL || 'https://archive.org';
const SS = process.env.ALEJANDRIA_SS_URL || 'https://api.screenscraper.fr/api2/';
const SOFT = 'Relicario';
// Sistemas de ScreenScraper (systemeid).
const SS_SYSTEMS = { md: 1, nes: 3, snes: 4, gb: 9, gbc: 10, gba: 12, gc: 13, n64: 14, nds: 15, wii: 16, '3ds': 17, dc: 23,
  xbox: 32, x360: 33, ps1: 57, ps2: 58, ps3: 59, ps4: 60, switch: 225, neogeo: 142 };
const REGIONS = ['es', 'sp', 'eu', 'wor', 'us', 'uk', 'fr', 'jp', 'ss'];
// Revistas que se miran en Internet Archive según la familia de la consola.
const NINTENDO = ['nes', 'snes', 'n64', 'gb', 'gbc', 'gba', 'gc', 'wii', 'nds', '3ds', 'switch'];
const SONY = ['ps1', 'ps2', 'ps3', 'ps4'];
const MAGAZINES = (p) => [
  ...(NINTENDO.includes(p) ? ['Nintendo Power', 'Nintendo Dream', 'Nintendo Acción', 'Club Nintendo'] : []),
  ...(SONY.includes(p) ? ['PlayStation Magazine', 'Superjuegos', 'Revista Oficial PlayStation'] : []),
  ...(p === 'x360' ? ['Official Xbox Magazine', 'Revista Oficial Xbox'] : []),
  ...(p === 'dc' ? ['Dreamcast Magazine', 'Revista Oficial Dreamcast'] : []),
  'Hobby Consolas', 'Electronic Gaming Monthly', 'Famitsu',
];

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
// Para buscar: el título sin lo que va entre paréntesis ni comillas.
const query = (s) => String(s || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/["\\:()]/g, ' ').replace(/\s+/g, ' ').trim();

function createPapel({ net, dataDir, creds, folders = () => [], isGreen = () => false, imageSize = () => null, log = () => {} }) {
  const cache = new Map();
  const dl = new Map(); // descargas en curso (para no bajar dos veces lo mismo)

  async function getJSON(url) {
    const r = await net.fetch(url, { headers: { 'User-Agent': SOFT } });
    if (!r.ok) throw new Error('respondió ' + r.status);
    return r.json();
  }

  async function download(url, file, progress = () => {}, label = '', check = (h) => h.toString('latin1', 0, 5) === '%PDF-') {
    if (fs.existsSync(file) && fs.statSync(file).size > 1000) return file;
    if (dl.has(file)) return dl.get(file);
    const p = (async () => {
      let r = await net.fetch(url, { headers: { 'User-Agent': SOFT } });
      for (let i = 0; r.status === 429 && i < 5; i++) { await new Promise((ok) => setTimeout(ok, 1500)); r = await net.fetch(url, { headers: { 'User-Agent': SOFT } }); }
      if (!r.ok) throw new Error('La descarga respondió ' + r.status);
      const total = +r.headers.get('content-length') || 0;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + '.part', out = fs.createWriteStream(tmp);
      let got = 0, last = 0;
      const tiempo = creaTiempo();
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got += value.length;
        if (!out.write(Buffer.from(value))) await new Promise((res) => out.once('drain', res));
        if (Date.now() - last > 500) { last = Date.now(); progress({ label, got, total, falta: dura(tiempo.queda(got, total)) }); }
      }
      await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
      progress({ label, got, total: total || got, done: true });
      const head = Buffer.alloc(16); const fd = fs.openSync(tmp, 'r'); fs.readSync(fd, head, 0, 16, 0); fs.closeSync(fd);
      if (!check(head)) { fs.rmSync(tmp, { force: true }); throw new Error('Lo que ha llegado no es ' + (label === 'imagen' ? 'una imagen' : 'un PDF')); }
      fs.renameSync(tmp, file);
      return file;
    })();
    dl.set(file, p);
    try { return await p; } finally { dl.delete(file); }
  }

  // ---------- Internet Archive ----------
  async function iaSearch(q, rows = 24) {
    const u = IA + '/advancedsearch.php?q=' + encodeURIComponent(q) +
      ['identifier', 'title', 'year', 'date', 'subject', 'collection'].map((f) => '&fl[]=' + f).join('') + '&rows=' + rows + '&output=json';
    const j = await getJSON(u);
    return ((j.response && j.response.docs) || []).map((d) => ({
      id: d.identifier, title: Array.isArray(d.title) ? d.title[0] : d.title || d.identifier,
      year: String(d.year || d.date || '').slice(0, 4),
      thumb: IA + '/services/img/' + encodeURIComponent(d.identifier),
      page: IA + '/details/' + encodeURIComponent(d.identifier),
    }));
  }

  function localFiles(g) {
    const t = norm(g.title);
    if (t.length < 2) return [];
    const out = [], seen = new Set();
    const walk = (dir, depth) => {
      let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const d of list) {
        const f = path.join(dir, d.name);
        if (d.isDirectory()) { if (depth < 3 && d.name !== 'descargas') walk(f, depth + 1); continue; }
        if (!/\.pdf$/i.test(d.name) || seen.has(f)) continue;
        const n = ' ' + norm(path.basename(d.name, '.pdf')) + ' ';
        if (n.includes(' ' + t + ' ')) { seen.add(f); out.push({ file: f, title: path.basename(d.name, path.extname(d.name)) }); }
      }
    };
    for (const d of [path.join(dataDir(), 'papel'), ...folders()]) if (d) walk(d, 0);
    return out.slice(0, 40);
  }

  function links(g) {
    const t = encodeURIComponent(query(g.title));
    return {
      sites: [
        { name: 'Retromags', url: 'https://www.retromags.com/search/?q=' + t },
        { name: 'Out of Print Archive', url: 'https://outofprintarchive.com/?s=' + t },
        { name: 'Retro CDN', url: 'https://retrocdn.net/index.php?search=' + t },
      ],
      magazines: MAGAZINES(g.platform).map((m) => ({ name: m, url: IA + '/search?query=' + encodeURIComponent(`"${m}"`) + '&and%5B%5D=mediatype%3A%22texts%22' })),
    };
  }

  // Todo lo de la pestaña para un juego: {guides, magazines, local, sites, magazineLinks, error?}
  async function find(g) {
    const key = g.id + '|' + g.title;
    const local = localFiles(g);
    const l = links(g);
    if (cache.has(key)) return { ...cache.get(key), local };
    const q = query(g.title);
    const res = { guides: [], magazines: [], sites: l.sites, magazineLinks: l.magazines };
    if (q.length >= 2) {
      const t = `title:("${q}")`;
      const [gd, mg] = await Promise.allSettled([
        iaSearch(`${t} AND mediatype:texts AND (subject:(guide) OR subject:(strategy) OR subject:(walkthrough) OR title:(guide) OR title:(guía))`),
        iaSearch(`(${t} OR subject:("${q}")) AND mediatype:texts AND (subject:(magazine) OR subject:(revista) OR collection:(magazine_rack))`),
      ]);
      if (gd.status === 'fulfilled') res.guides = gd.value;
      if (mg.status === 'fulfilled') res.magazines = mg.value.filter((m) => !res.guides.some((x) => x.id === m.id));
      if (gd.status === 'rejected' && mg.status === 'rejected') res.error = 'No se ha podido buscar en Internet Archive (' + gd.reason.message + ')';
      else cache.set(key, res);
    }
    return { ...res, local };
  }

  // ---------- Lo bajado, para «Revistas y guías» (revistas.js) ----------
  // descargas/indice.json: identificador → {title, year, kind: 'guide' | 'mag', game, platform}. El archivo solo lleva el identificador.
  const downDir = () => path.join(dataDir(), 'papel', 'descargas'), indexFile = () => path.join(downDir(), 'indice.json');
  const readIndex = () => { try { return JSON.parse(fs.readFileSync(indexFile(), 'utf8')) || {}; } catch (e) { return {}; } };
  const note = (items) => save({ ...readIndex(), ...items });
  function save(ix) {
    try {
      fs.mkdirSync(downDir(), { recursive: true });
      fs.writeFileSync(indexFile() + '.tmp', JSON.stringify(ix)); fs.renameSync(indexFile() + '.tmp', indexFile());
    } catch (e) { log('Papel: índice:', e.message); }
  }
  const one = (x) => String((Array.isArray(x) ? x[0] : x) || '');
  const GUIDE = /\b(guias?|guides?|strategy|walkthroughs?|solucion(es)?|trucos|secretos|hints?|tips)\b/, MAG = /\b(revistas?|magazines?)\b/;
  const TITLES = [...new Set(['nes', 'ps1', 'x360', 'dc'].flatMap(MAGAZINES))].map((name) => [name, ' ' + norm(name) + ' ']);
  const magazineOf = (title) => (TITLES.find(([, n]) => (' ' + norm(title) + ' ').includes(n)) || [''])[0];
  const kindOf = (title, more = '') => (GUIDE.test(norm(title)) ? 'guide' : magazineOf(title) || MAG.test(norm(title)) ? 'mag' : GUIDE.test(norm(more)) ? 'guide' : MAG.test(norm(more)) ? 'mag' : 'guide');
  // Todo lo que hay: lo bajado de la pestaña y los PDF que metes tú en la carpeta «papel» (o en la de Ajustes).
  function shelf() {
    const ix = readIndex(), out = new Map();
    const add = (file, down) => {
      const stem = path.basename(file).replace(/\.pdf$/i, ''), m = (down && ix[stem]) || {}, title = m.title || stem.replace(/[_-]+/g, ' ').trim(), kind = m.kind || kindOf(title);
      out.set(file, { file, key: (down ? 'papel:' : 'papel-tuyo:') + stem, title, kind, year: +m.year || 0, game: m.game || '', platform: m.platform || '', magazine: kind === 'mag' ? magazineOf(title) : '' });
    };
    const walk = (dir, depth) => {
      let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const d of list) {
        if (d.name.startsWith('.')) continue; const f = path.join(dir, d.name);
        if (d.isDirectory()) { if (depth < 3 && f !== downDir()) walk(f, depth + 1); } else if (/\.pdf$/i.test(d.name) && !out.has(f)) add(f, false);
      }
    };
    try { for (const n of fs.readdirSync(downDir())) if (/\.pdf$/i.test(n)) add(path.join(downDir(), n), true); } catch (e) { /* aún no se ha bajado nada */ }
    for (const d of [path.join(dataDir(), 'papel'), ...folders()]) if (d) walk(d, 0);
    return [...out.values()];
  }
  // Borrar una guía o revista: a la papelera. Lo bajado, si el disco no tiene papelera, se borra sin más (se puede volver a bajar).
  async function remove(file, trash) {
    const it = shelf().find((x) => x.file === file); if (!it) throw new Error('Ese archivo no es de «Papel»');
    try { await trash(file); } catch (e) { if (path.dirname(file) !== downDir()) throw e; fs.unlinkSync(file); }
    const ix = readIndex(), id = path.basename(file, '.pdf'); if (path.dirname(file) === downDir() && ix[id]) { delete ix[id]; save(ix); }
  }
  // Lo que se bajó antes de haber índice: se pregunta su título una vez. Devuelve si ha averiguado alguno.
  let naming = null;
  const nameOld = () => (naming = naming || (async () => {
    const ix = readIndex(), got = {}; let names = []; try { names = fs.readdirSync(downDir()); } catch (e) { return false; }
    for (const id of names.filter((n) => /\.pdf$/i.test(n)).map((n) => n.slice(0, -4)).filter((n) => !ix[n])) {
      try {
        const m = (await getJSON(IA + '/metadata/' + encodeURIComponent(id))).metadata; if (!m || !m.title) { got[id] = {}; continue; }
        const title = one(m.title);
        got[id] = { title, year: one(m.year || m.date).slice(0, 4), kind: kindOf(title, [].concat(m.subject || [], m.collection || []).join(' ')) };
      } catch (e) { break; } // sin internet: otro día
    }
    if (Object.keys(got).length) note(got);
    return Object.keys(got).some((k) => got[k].title);
  })().finally(() => { naming = null; }));

  // Bajar el PDF de un documento de Internet Archive. Devuelve la ruta local. «about»: lo que ya se sabe de él, para el índice.
  async function openIa(id, progress, about = {}) {
    id = String(id).replace(/[^\w.-]/g, '');
    const file = path.join(downDir(), id + '.pdf');
    const done = (f) => { if (about.title) note({ [id]: { title: String(about.title), year: String(about.year || ''), kind: about.kind === 'mag' ? 'mag' : 'guide', game: String(about.game || ''), platform: String(about.platform || '') } }); return f; };
    if (fs.existsSync(file)) return done(file);
    const meta = await getJSON(IA + '/metadata/' + encodeURIComponent(id));
    const pdfs = (meta.files || []).filter((f) => /\.pdf$/i.test(f.name));
    if (!pdfs.length) throw new Error('Este documento no tiene PDF; ábrelo en el navegador');
    // El original antes que los derivados («_text.pdf»); si hay varios, el primero por nombre.
    pdfs.sort((a, b) => (a.source === 'original' ? 0 : 1) - (b.source === 'original' ? 0 : 1) || /_text\.pdf$/i.test(a.name) - /_text\.pdf$/i.test(b.name) || a.name.localeCompare(b.name));
    // Si el original es enorme (revistas escaneadas de cientos de MB), mejor la versión más ligera.
    let pick = pdfs[0];
    if (+pick.size > 150e6) pick = pdfs.slice().sort((a, b) => (+a.size || 9e12) - (+b.size || 9e12))[0];
    const url = IA + '/download/' + encodeURIComponent(id) + '/' + pick.name.split('/').map(encodeURIComponent).join('/');
    return done(await download(url, file, progress, (meta.metadata && meta.metadata.title) || id));
  }

  // ---------- ScreenScraper: manuales ----------
  const manualFile = (gameId) => path.join(dataDir(), 'manuales', String(gameId).replace(/[^\w.-]/g, '_') + '.pdf');
  const hasManual = (gameId) => { try { return fs.statSync(manualFile(gameId)).size > 1000; } catch (e) { return false; } };
  // 2.21.5: si ScreenScraper no acepta tu usuario y contraseña normales (pero sí las de desarrollador), se sigue sin
  // ellos: funciona igual, con el cupo de un usuario anónimo. Se vuelve a probar si cambias el usuario o la contraseña.
  let badUser = '';
  const userKey = (c) => c.user + '\u0000' + (c.password || '');
  function ssParams(noUser) {
    const c = creds();
    if (!c.devid || !c.devpassword) throw new Error('Faltan las claves de desarrollador de ScreenScraper (Ajustes → Cuentas)');
    const p = new URLSearchParams({ devid: c.devid.trim(), devpassword: c.devpassword.trim(), softname: SOFT, output: 'json' });
    if (c.user && !noUser && badUser !== userKey(c)) { p.set('ssid', c.user.trim()); p.set('sspassword', (c.password || '').trim()); }
    return p;
  }
  async function ss(endpoint, extra, noUser) {
    const p = ssParams(noUser);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    let r = await net.fetch(SS + endpoint + '?' + p, { headers: { 'User-Agent': SOFT } });
    // 2.26.0: «Descargar de ScreenScraper» puede estar usando todos tus hilos: se espera a que quede uno libre.
    for (let i = 0; r.status === 429 && i < 5; i++) { await new Promise((ok) => setTimeout(ok, 1500)); r = await net.fetch(SS + endpoint + '?' + p, { headers: { 'User-Agent': SOFT } }); }
    const text = await r.text();
    if (r.status === 403 && p.has('ssid') && /utilisateur/i.test(text)) {
      badUser = userKey(creds());
      log('ScreenScraper: no acepta tu usuario o contraseña; sigo solo con las claves de desarrollador');
      if (endpoint === 'ssuserInfos.php') throw new Error('ScreenScraper no acepta tu usuario o tu contraseña');
      return ss(endpoint, extra, true);
    }
    // 2.21.4: el aviso dice qué ha fallado de verdad (ScreenScraper lo explica en el texto de la respuesta).
    if (!r.ok) {
      const why = text.replace(/\s+/g, ' ').trim().slice(0, 160);
      const msg = r.status === 430 || r.status === 431 ? 'ScreenScraper: has llegado al límite de hoy'
        : r.status === 403 && /d[ée]velopp/i.test(why) ? 'ScreenScraper no acepta el ID o la contraseña de DESARROLLADOR (Ajustes → Cuentas)'
        : r.status === 403 ? 'ScreenScraper no acepta tu usuario o tu contraseña (Ajustes → Cuentas)'
        : r.status === 401 || r.status === 423 ? 'ScreenScraper está saturado o cerrado ahora mismo; prueba más tarde'
        : r.status === 429 ? 'ScreenScraper: demasiadas peticiones a la vez; prueba en un momento'
        : r.status === 404 ? 'ScreenScraper no conoce este juego'
        : 'ScreenScraper respondió ' + r.status;
      log('ScreenScraper', endpoint, r.status, why);
      throw new Error(msg + (why && r.status !== 404 ? ` (dice: «${why}»)` : ''));
    }
    try { return JSON.parse(text); } catch (e) { throw new Error('ScreenScraper: ' + text.slice(0, 120)); }
  }
  const nameOf = (j) => (j.noms || []).map((n) => n.text);
  async function manual(g, progress = () => {}) {
    if (hasManual(g.id)) return manualFile(g.id);
    const sys = SS_SYSTEMS[g.platform];
    progress(`Buscando el manual de ${g.title}…`);
    let gameid = g.ssId || '';
    if (!gameid) {
      const r = await ss('jeuRecherche.php', { recherche: query(g.title), ...(sys ? { systemeid: String(sys) } : {}) });
      const jeux = ((r.response && r.response.jeux) || []).filter((j) => j && j.id);
      const want = norm(g.title);
      const best = jeux.find((j) => nameOf(j).some((n) => norm(n) === want)) || jeux[0];
      if (!best) throw new Error('ScreenScraper no conoce este juego');
      gameid = best.id;
    }
    const info = await ss('jeuInfos.php', { gameid: String(gameid), ...(sys ? { systemeid: String(sys) } : {}) });
    const medias = ((info.response && info.response.jeu && info.response.jeu.medias) || []).filter((m) => m.type === 'manuel' && m.url);
    if (!medias.length) throw new Error('ScreenScraper no tiene manual de este juego');
    medias.sort((a, b) => (REGIONS.indexOf(a.region) + 1 || 99) - (REGIONS.indexOf(b.region) + 1 || 99));
    const file = await download(medias[0].url, manualFile(g.id), progress, 'el manual');
    log('Manual de ScreenScraper', g.id, medias[0].region || '');
    return file;
  }

  // ---------- ScreenScraper: contraportada y lomo de la caja ----------
  const IMG_OK = (h) => (h[0] === 0xff && h[1] === 0xd8) || h.toString('latin1', 1, 4) === 'PNG' || h.toString('latin1', 8, 12) === 'WEBP';
  const boxDir = () => path.join(dataDir(), 'cajas');
  // 3.11.1: las de cada edición van aparte (…-jp-spine.img; desde la 3.12.1 también -us- y -eu-); sin edición, las prestadas o de las que no se sabe.
  const boxFile = (gameId, face, ed) => path.join(boxDir(), String(gameId).replace(/[^\w.-]/g, '_') + (ed ? `-${ed}-` : '-') + face + '.img');
  function boxLocal(gameId, ed) {
    const out = {};
    for (const face of ['back', 'spine']) { const f = boxFile(gameId, face, ed); try { if (fs.statSync(f).size > 1000) out[face] = f; } catch (e) { /* no está */ } }
    return out;
  }
  async function gameInfo(g) {
    const sys = SS_SYSTEMS[g.platform];
    let gameid = g.ssId || '';
    // 5.2.1: PS4 y Switch, como en la descarga (nombre-ss.js). Antes, si no salía con su nombre, se cogía la caja del primero de la lista.
    if (!gameid && RANKED.has(g.platform)) {
      let best = null;
      for (const q of nombre.queries(g.title, 3)) {
        const r = await ss('jeuRecherche.php', { recherche: q, systemeid: String(sys) });
        const jeux = ((r.response && r.response.jeux) || []).filter((j) => j && j.id), es = (n) => jeux.find((j) => nameOf(j).some((x) => nombre.match(x, g.title) === n));
        const hit = es(2); best = hit || best || es(1); if (hit) break;
      }
      if (!best) throw new Error('ScreenScraper no conoce este juego');
      gameid = best.id;
    }
    if (!gameid) {
      const r = await ss('jeuRecherche.php', { recherche: query(g.title), ...(sys ? { systemeid: String(sys) } : {}) });
      const jeux = ((r.response && r.response.jeux) || []).filter((j) => j && j.id);
      const want = norm(g.title);
      const best = jeux.find((j) => nameOf(j).some((n) => norm(n) === want)) || jeux[0];
      if (!best) throw new Error('ScreenScraper no conoce este juego');
      gameid = best.id;
    }
    const info = await ss('jeuInfos.php', { gameid: String(gameid), ...(sys ? { systemeid: String(sys) } : {}) });
    return (info.response && info.response.jeu) || {};
  }
  // 3.12.1: devuelve también de qué edición es cada una (eds). Lo que ScreenScraper no tiene de esa edición no se vuelve a pedir
  // hasta pasados dos meses (…-us-visto.txt); mientras, si no hay ninguna (g.falta), vale la de la otra edición occidental.
  const VISTO = 60 * 864e5, enCurso = new Map();
  function boxArt(g) {
    const k = g.id + '|' + g.ed;
    if (!enCurso.has(k)) enCurso.set(k, boxArtDe(g).finally(() => enCurso.delete(k)));
    return enCurso.get(k);
  }
  async function boxArtDe(g) {
    const ed = g.ed || '', FACES = [['back', 'box-2D-back'], ['spine', 'box-2D-side']], out = { eds: {}, de: {} };
    const pon = (l, e) => { for (const f in l) if (!out[f]) { out[f] = l[f]; out.eds[f] = e; } };
    pon(boxLocal(g.id, ed), ed);
    if (out.back && out.spine) return out;
    const visto = ed && boxFile(g.id, 'visto', ed).replace(/img$/, 'txt'), marca = () => { if (visto) try { fs.mkdirSync(boxDir(), { recursive: true }); fs.writeFileSync(visto, '1'); } catch (e) { /* se mirará otra vez */ } };
    const falta = (f) => ed !== 'jp' && !out[f] && (g.falta || ['back', 'spine']).includes(f);
    if (visto) try { if (Date.now() - fs.statSync(visto).mtimeMs < VISTO) { if (ed !== 'jp') pon(boxLocal(g.id), ''); return out; } } catch (e) { /* aún no se ha mirado */ }
    let medias, fallo = null;
    try { medias = (await gameInfo(g)).medias || []; }
    catch (e) { if (/no conoce este juego/.test(e.message)) marca(); if (!cajasLB.find(g)) throw e; medias = []; fallo = e; }
    const pick = (type, propia) => medias.filter((m) => m.type === type && m.url && (propia ? editionOf(m.region) === ed : sameBox(ed, editionOf(m.region))))
      .sort((a, b) => (REGIONS.indexOf(a.region) + 1 || 99) - (REGIONS.indexOf(b.region) + 1 || 99))[0];
    for (const [face, type] of FACES) {
      if (out[face]) continue;
      const m = ed && pick(type, true);
      if (!m) continue;
      const f = await download(m.url, boxFile(g.id, face, ed), () => {}, 'imagen', IMG_OK);
      if (isGreen(f)) { try { fs.unlinkSync(f); } catch (e) { /* nada */ } continue; } // plantilla verde, sin arte
      out[face] = f; out.eds[face] = ed;
    }
    if (ed !== 'jp') pon(boxLocal(g.id), '');
    for (const [face, type] of FACES) {
      const m = falta(face) && pick(type);
      if (m) { out[face] = await download(m.url, boxFile(g.id, face), () => {}, 'imagen', IMG_OK); out.eds[face] = ''; }
    }
    // 5.2.1: lo que ScreenScraper no tiene de PS4 y Switch, de LaunchBox.
    const lb = cajasLB.find(g) || {};
    for (const [face] of FACES) {
      const m = falta(face) && lb['box_' + face]; if (!m) continue;
      const f = await download(m.url, boxFile(g.id, face), () => {}, 'imagen', IMG_OK).catch((e) => { log('Caja: LaunchBox:', e.message); return ''; });
      if (!f) continue;
      if (!cajasLB.fits(g.platform, 'box_' + face, imageSize(fs.readFileSync(f)))) { fs.unlinkSync(f); continue; }
      out[face] = f; out.eds[face] = ''; out.de[face] = 'LaunchBox';
    }
    if (!fallo) marca();
    if (fallo && !out.back && !out.spine) throw fallo;
    if (!out.back && !out.spine) throw new Error('ScreenScraper no tiene contraportada ni lomo de este juego');
    return out;
  }

  // 2.21.4: probar las claves (Ajustes → Cuentas): datos de tu cuenta y cuántas peticiones llevas hoy.
  async function test() {
    badUser = ''; // al probar, se vuelve a intentar con tu usuario
    const c = creds();
    if (!c.user) { await ss('systemesListe.php', {}); return { user: '', noUser: true }; }
    let r;
    // 2.21.6: ssuserInfos sin usuario también falla, así que si ScreenScraper rechaza tu usuario se comprueban
    // las claves de desarrollador con otra petición que no necesita usuario.
    try { r = await ss('ssuserInfos.php', {}); }
    catch (e) { if (!badUser) throw e; }
    if (badUser) { // tu usuario no vale, pero las claves de desarrollador sí (si no, habría fallado arriba)
      await ss('systemesListe.php', {}, true);
      return { user: '', badUser: true };
    }
    const u = (r.response && r.response.ssuser) || {};
    return { user: u.id || '', today: +u.requeststoday || 0, max: +u.maxrequestsperday || 0, threads: +u.maxthreads || 0 };
  }

  return { test, find, openIa, shelf, remove, nameOld, manual, manualFile, hasManual, localFiles, links, norm, boxArt, boxLocal, boxDir };
}

module.exports = { createPapel, SS_SYSTEMS };
