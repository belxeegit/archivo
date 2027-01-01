// relicario 2.29.0 — la nube de relicario. Parte del PC (proceso principal).
//
// Para que el móvil no necesite el PC encendido, y para tener lo tuyo en todos tus PCs, cada aparato se deja las cosas en un
// repositorio PRIVADO de GitHub de Juanjo («relicario-nube», aparte del de la app, que es público). Se entra con un código
// (entrar.js) y ese permiso solo abre ese repositorio:
//   rama yo            lo tuyo entre PCs: diario, logros, ajustes, claves cifradas… (cuenta.js)
//   rama pc            estado.json (sobres, cartas que tienes, qué se ha sumado ya), album.json (todas las cartas y en qué
//                      paquete está la imagen de cada una) y los paquetes: imágenes WebP una detrás de otra
//   rama juegos        los retos de un año para el móvil (subeRetos())
//   rama fichas        todos los juegos, para buscarlos en el diario del móvil, y las carátulas de los que tienes apuntados (3.3.0)
//   rama bingo         los cartones de un año para el móvil (3.4.0, subeBingo())
//   rama musica        tus canciones para el móvil, solo si lo pides en Tu cuenta (3.2.0, subeMusica())
//   rama movil-<id>    hechos.json: lo que ha hecho cada móvil y el PC aún no ha sumado (android/escaner/nube.js)
// En pc y movil-<id> se escribe siempre con un commit suelto (sin padres) que sustituye al anterior: así no
// se va llenando el repositorio de versiones viejas. Si tienes varios PCs, la rama pc la escribe el último que esté abierto,
// partiendo de lo que ya hubiera (ver reparte()).
// Los ajustes están en Relicario-datos/nube.json; el permiso, cifrado para este Windows. No entra en la copia de seguridad.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { creaTiempo } = require('./renderer/tiempo'); // 3.4.4
const API = 'https://api.github.com';
const REPO = 'relicario-nube';
const POR_PAQUETE = 60; // cartas por paquete (~6 MB): GitHub pone tope a cuántos archivos se suben por hora
const FORMA_RETOS = 2; // 5.3.3: los retos subidos antes llevan las formas de «Adivina la carátula» al azar; se rehacen una vez
const CADA = 5 * 60e3, PRONTO = 15e3;
const sha = (t) => crypto.createHash('sha1').update(t).digest('hex');

function createNube({ dataDir, fetch, movil, musica, cifra, descifra, cuentas, temasDeSerie, ventana, clientId, ocupado = () => false, onChange = () => {}, log = () => {} }) {
  const file = () => path.join(dataDir(), 'nube.json');
  // { repo, permiso, paquetes: [{ n, sha, size, c: { id: [rev, desde, largo] } }], firma, vistos: { rama: { sha, ids } }, pc: commit de la
  //   rama pc, album: lo que hay en ella, mias: { id: rev aquí la última vez }, yo: (cuenta.js), llave, at }
  let N = null;
  let trabajo = null, otra = false, reloj = 0, problema = '', subida = null, pendiente = false, falta = '', sucio = false, cuando = 0;
  const lee = () => { if (!N) { try { N = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) { N = {}; } } return N; };
  function guarda() { fs.writeFileSync(file() + '.tmp', JSON.stringify(N)); fs.renameSync(file() + '.tmp', file()); }
  const sobre = (v) => { try { return v ? JSON.parse(descifra(v)) : null; } catch (e) { return null; } };
  const entrar = require('./entrar').createEntrar({ fetch, clientId, onChange: () => onChange(),
    lee: () => sobre(lee().permiso), guarda: (t) => { lee().permiso = cifra(JSON.stringify(t)); guarda(); } });
  const cuenta = require('./cuenta').createCuenta({ dataDir, temasDeSerie, log, lee, guarda, pide: (m, r, c, o) => pide(m, R() + r, c, o),
    claves: { lee: cuentas.lee, pon: cuentas.pon, llave: () => sobre(lee().llave), ponLlave: (l) => { lee().llave = cifra(JSON.stringify(l)); guarda(); } } });
  // 3.2.0: { on, rama, hay: { canción: [blobs] }, port: { n, sha }, n, bytes, aviso }
  const M = () => lee().musica || (N.musica = {});
  const activa = () => !!(lee().repo && lee().permiso);
  // 3.4.4: de lo que se sube o se baja, el porcentaje y lo que falta. Con bytes, si se saben; si no, por piezas.
  let tiempo = creaTiempo(), de = null;
  function avance() {
    if (!subida) return null;
    const { va = subida.hechas, peso = subida.total, ...s } = subida;
    if (de !== subida) { de = subida; tiempo = creaTiempo(); }
    return { ...s, avance: peso ? tiempo.texto(va, peso) : '' };
  }
  const estado = () => ({ disponible: entrar.disponible(), dentro: !!lee().permiso, activa: activa(), quien: lee().quien || '', repo: lee().repo || '', at: lee().at || 0,
    codigo: entrar.espera(), problema, subida: avance(), ocupada: !!trabajo, pendiente, falta, contrasena: activa() && lee().yo && lee().yo.visto ? cuenta.falta() : '',
    musica: { on: !!M().on, n: M().n || 0, bytes: M().bytes || 0, aviso: M().aviso || '' } });

  async function pide(method, ruta, cuerpo, { crudo = false, bytes = false, vale = [], ms = 180e3 } = {}) {
    const k = await entrar.token();
    if (!k) { fuera(); throw new Error('Hay que volver a entrar con GitHub'); }
    const r = await fetch(API + ruta, { method, cache: 'no-store', signal: AbortSignal.timeout(ms),
      headers: { Authorization: 'Bearer ' + k, Accept: crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Relicario', ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    if (vale.includes(r.status)) return null;
    if (r.status === 401) { fuera(); throw new Error('Hay que volver a entrar con GitHub'); }
    if (r.status === 429 || (r.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0'))) throw new Error('GitHub pide ir más despacio: sigo dentro de un rato');
    if (r.status === 403) throw new Error('relicario no tiene permiso para escribir en ' + REPO);
    if (!r.ok) { const e = new Error('GitHub ha contestado ' + r.status); e.status = r.status; throw e; }
    return bytes ? Buffer.from(await r.arrayBuffer()) : r.status === 204 ? true : r.json();
  }
  const R = () => '/repos/' + lee().repo;

  // ---------- Entrar y salir ----------
  const empieza = () => { problema = ''; return entrar.empieza(() => conecta(), (t) => { problema = t; onChange(); }); };
  // Con el permiso ya dado: comprueba el repositorio. Si aún falta crearlo o instalar la app en él, se dice y se puede repetir.
  async function conecta() {
    try {
      const yo = await pide('GET', '/user'), repo = await pide('GET', `/repos/${yo.login}/${REPO}`, null, { vale: [404] });
      N.quien = yo.login; falta = '';
      if (!repo) { falta = 'repo'; guarda(); return estado(); }
      if (!repo.private) { falta = 'publico'; guarda(); return estado(); } // cualquiera vería tus cosas
      // Un repositorio recién creado está vacío y no admite ramas hasta que tiene un primer archivo.
      if (!(await pide('GET', `/repos/${repo.full_name}/contents/LEEME.md`, null, { vale: [404] }))) {
        await pide('PUT', `/repos/${repo.full_name}/contents/LEEME.md`, { message: 'relicario', content: Buffer.from('# relicario-nube\n\nLa usa relicario para guardar tus cosas y llevarlas a tus PCs y a tu móvil. No hace falta tocar nada aquí.\n').toString('base64') });
      }
      if (N.repo !== repo.full_name) { const { permiso, quien } = N; N = { permiso, quien, repo: repo.full_name, paquetes: [], vistos: {} }; cuenta.olvida(); }
      problema = ''; guarda(); pronto(0);
    } catch (e) { problema = e.message; log('Nube:', e.message); } finally { onChange(); }
    return estado();
  }
  // Se ha perdido el permiso: hay que entrar otra vez, pero no se olvida por dónde iba.
  function fuera() { if (lee().permiso) { delete N.permiso; guarda(); onChange(); } }
  function sal() { entrar.cancela(); N = {}; guarda(); cuenta.olvida(); problema = falta = ''; pendiente = false; onChange(); return estado(); }

  // ---------- Lo tuyo entre PCs (cuenta.js) ----------
  // Al abrir, antes de que salga la ventana: si otro PC ha cambiado algo, se pone ya. Con prisa: sin red no se espera.
  async function alAbrir(ms = 3000) {
    if (!activa() || !lee().yo || !lee().yo.visto) return;
    let tarde = false;
    await Promise.race([cuenta.mira().then((n) => { if (n && !tarde) cuenta.pon(n); }).catch((e) => log('Nube al abrir:', e.message)), new Promise((r) => { setTimeout(() => { tarde = true; r(); }, ms); })]);
  }
  // Devuelve false si hay cosas de otro PC sin poner (la ventana está en uso): entonces no se sube nada todavía.
  async function ponCuenta(ya) {
    const n = await cuenta.mira();
    if (!lee().yo) lee().yo = { sha: '', blobs: {}, n: 0 };
    const nuevo = !N.yo.sha;
    if (n && nuevo && n.files['claves.json'] && !N.llave && !N.sinClaves) { // un PC nuevo: primero, tu contraseña
      cuenta.apunta(n); N.yo.visto = true; guarda(); return false;
    }
    if (n) {
      if (Object.keys(n.files).length && !ya && !nuevo && !ventana.libre()) { pendiente = true; onChange(); return false; }
      N.yo.visto = true; pendiente = false;
      // Si algo ha cambiado, la ventana se recarga: lo demás, cuando vuelva a estar lista.
      if (await ventana.cambia(() => cuenta.pon(n).length > 0)) { pronto(20e3); return false; }
    }
    N.yo.visto = true; guarda();
    sucio = false;
    try { if ((await cuenta.sube()) !== 'otro') return true; } catch (e) { sucio = true; throw e; }
    sucio = true; pronto(5e3); return false;
  }
  async function contrasena(p, o) { const n = await cuenta.contrasena(p, o); sucio = true; onChange(); pronto(0); return n; }
  function sinContrasena() { lee().sinClaves = true; guarda(); onChange(); pronto(0); return estado(); }
  // Al cerrar la app: lo último que hayas cambiado, para que esté en tu otro PC. Devuelve null si no hay nada que esperar.
  function alCerrar(ms = 8000) {
    if (!activa() || !sucio || ocupado() || !lee().yo || !lee().yo.sha) return null;
    return Promise.race([cuenta.mira().then((n) => (n ? null : cuenta.sube())).catch((e) => log('Nube al cerrar:', e.message)), new Promise((r) => { setTimeout(r, ms); })]);
  }

  // ---------- Lo que han hecho los móviles ----------
  async function recoge() {
    const ramas = await pide('GET', R() + '/git/matching-refs/heads/movil-') || [], vistos = {}, hechos = [];
    for (const r of ramas) {
      const rama = r.ref.replace('refs/heads/', ''), s = r.object.sha, ya = (N.vistos || {})[rama];
      if (ya && ya.sha === s) { vistos[rama] = ya; continue; }
      const j = await pide('GET', `${R()}/contents/hechos.json?ref=${s}`, null, { crudo: true, vale: [404] });
      const l = (j && Array.isArray(j.hechos) ? j.hechos : []).filter((e) => e && e.id);
      hechos.push(...l); vistos[rama] = { sha: s, ids: l.map((e) => String(e.id)) };
    }
    return { hechos, vistos };
  }

  // ---------- Publicar la rama del PC ----------
  const blob = async (buf) => (await pide('POST', R() + '/git/blobs', { content: buf.toString('base64'), encoding: 'base64' }, { ms: 180e3 + Math.round(buf.length / 20) })).sha; // con mala conexión, 24 MB tardan (20 KB/s como poco)
  async function publica(estadoJ, albumJ) {
    const arbol = [];
    for (const [p, j] of [['estado.json', estadoJ], ['album.json', albumJ]]) arbol.push({ path: p, mode: '100644', type: 'blob', sha: await blob(Buffer.from(JSON.stringify(j))) });
    for (const p of N.paquetes) arbol.push({ path: p.n + '.pack', mode: '100644', type: 'blob', sha: p.sha });
    let t;
    try { t = await pide('POST', R() + '/git/trees', { tree: arbol }); } catch (e) {
      if (e.status === 422 || e.status === 404) { N.paquetes = []; guarda(); throw new Error('Faltaban imágenes en la nube: las subo otra vez'); } // las borró alguien
      throw e;
    }
    const c = await pide('POST', R() + '/git/commits', { message: 'relicario', tree: t.sha, parents: [] });
    const ok = await pide('PATCH', R() + '/git/refs/heads/pc', { sha: c.sha, force: true }, { vale: [404, 422] });
    if (!ok) await pide('POST', R() + '/git/refs', { ref: 'refs/heads/pc', sha: c.sha });
    N.pc = c.sha;
  }
  const albumDe = (album) => ({ album, paquetes: N.paquetes.map((p) => ({ n: p.n, sha: p.sha, size: p.size, c: p.c })) });
  // Lo que cambia solo con pasar el tiempo no cuenta como novedad.
  function firmaDe(e, album, ids) {
    const lleno = Date.now() - e.refAt >= e.reglas.max * e.reglas.ms;
    return sha(JSON.stringify([{ ...e, ahora: 0, refAt: lleno ? 0 : e.refAt }, album, ids, N.paquetes.map((p) => p.sha)]));
  }
  // Si otro PC ha escrito la rama pc, se parte de lo que dejó.
  async function reparte() {
    const ref = await pide('GET', R() + '/git/ref/heads/pc', null, { vale: [404] });
    if (!ref) { N.paquetes = []; N.album = []; N.mias = {}; N.pc = ''; N.firma = ''; return; }
    if (ref.object.sha === N.pc) return;
    const j = await pide('GET', `${R()}/contents/album.json?ref=${ref.object.sha}`, null, { crudo: true });
    N.paquetes = j.paquetes || []; N.album = j.album || []; N.pc = ref.object.sha; N.firma = '';
  }
  const enNube = () => { const m = new Map(); for (const p of N.paquetes) for (const [id, x] of Object.entries(p.c)) m.set(id, { rev: x[0], p, x }); return m; };
  const CARPETA = { art: 'arte', esc: 'escenas', per: 'personajes' };
  const RAREZA = ['', '1-bronce', '2-plata', '3-oro', '4-amatista', '5-rubi'];
  // Cartas que metiste en otro PC: se bajan aquí a su carpeta (a tamaño de móvil; el original se queda en el otro).
  async function traeCartas(cartas) {
    const nube = enNube(), porPaquete = new Map(); let n = 0;
    for (const c of cartas) { const x = nube.get(c.id); if (x) { if (!porPaquete.has(x.p)) porPaquete.set(x.p, []); porPaquete.get(x.p).push([c, x.x]); } }
    if (porPaquete.size) { subida = { trae: true, hechas: 0, total: [...porPaquete.values()].reduce((a, l) => a + l.length, 0) }; onChange(); }
    for (const [p, l] of porPaquete) {
      const b = await pide('GET', R() + '/git/blobs/' + p.sha, null, { crudo: true, bytes: true });
      subida.hechas += l.length; onChange();
      if (b.length !== p.size) continue;
      for (const [c, [, desde, largo]] of l) {
        const nombre = c.k.slice(2), dir = path.join(dataDir(), 'cartas', CARPETA[c.r], RAREZA[c.st] || '');
        if (!nombre || nombre !== path.basename(nombre) || /[\\/:*?"<>|]/.test(nombre) || !/\.(jpe?g|png|webp|gif|avif)$/i.test(nombre)) continue;
        const f = path.join(dir, nombre); if (fs.existsSync(f)) continue;
        fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f + '.tmp', b.subarray(desde, desde + largo)); fs.renameSync(f + '.tmp', f); n++;
      }
    }
    subida = null;
    return n;
  }
  // ---------- Los retos del móvil (3.1.0) ----------
  // Rama juegos: indice.json { hasta, datos: { n, sha, size }, paquetes }, los datos (JSON) y las carátulas en paquetes. Se hace
  // una vez y se alarga cada mes, con lo que el móvil tiene siempre once meses por delante sin encender el PC.
  const MES = 30 * 864e5;
  async function subeRetos() {
    const ref = await pide('GET', R() + '/git/ref/heads/juegos', null, { vale: [404] }), T = N.retos || (N.retos = {});
    if (!ref) N.retos = {};
    else if (ref.object.sha !== T.rama) { // lo ha hecho otro PC
      const j = await pide('GET', `${R()}/contents/indice.json?ref=${ref.object.sha}`, null, { crudo: true });
      N.retos = { rama: ref.object.sha, at: j.at, f: j.f, entero: j.entero, datos: j.datos, paquetes: j.paquetes || [] }; guarda();
    }
    if (N.retos.entero && N.retos.f === FORMA_RETOS && Date.now() - N.retos.at < MES) return true;
    subida = { prepara: 'los retos del móvil' }; onChange();
    const r = await movil.retos().finally(() => { subida = null; onChange(); }); if (!r) return true; // con pocos juegos en la biblioteca no hay retos
    const quiero = [...r.caratulas.keys()], valen = new Set(quiero), viejos = N.retos.paquetes || [];
    const paquetes = viejos.filter((p) => { const l = Object.keys(p.c); return l.filter((id) => valen.has(id)).length * 2 > l.length; });
    const estan = new Set(paquetes.flatMap((p) => Object.keys(p.c))), faltan = quiero.filter((id) => !estan.has(id)), total = faltan.length;
    const buf = Buffer.from(JSON.stringify(r.datos)), datos = { n: 'r-' + sha(buf).slice(0, 12), sha: await blob(buf), size: buf.length };
    const envia1 = async (entero) => {
      const ind = { v: 1, f: FORMA_RETOS, at: Date.now(), entero, datos, paquetes }, arbol = [{ path: 'indice.json', mode: '100644', type: 'blob', sha: await blob(Buffer.from(JSON.stringify(ind))) },
        { path: datos.n + '.pack', mode: '100644', type: 'blob', sha: datos.sha }, ...paquetes.map((p) => ({ path: p.n + '.pack', mode: '100644', type: 'blob', sha: p.sha }))];
      const t = await pide('POST', R() + '/git/trees', { tree: arbol }), c = await pide('POST', R() + '/git/commits', { message: 'relicario', tree: t.sha, parents: [] });
      if (!(await pide('PATCH', R() + '/git/refs/heads/juegos', { sha: c.sha, force: true }, { vale: [404, 422] }))) await pide('POST', R() + '/git/refs', { ref: 'refs/heads/juegos', sha: c.sha });
      N.retos = { rama: c.sha, at: ind.at, f: FORMA_RETOS, entero, datos, paquetes: paquetes.slice() }; guarda();
    };
    subida = total ? { hechas: 0, total, retos: true } : null;
    while (faltan.length) {
      if (!activa() || ocupado()) return false;
      const trozos = [], c = {}; let n = 0;
      const lote = faltan.splice(0, POR_PAQUETE);
      while (lote.length) { // de cuatro en cuatro (3.2.1): muchas vienen de internet
        const cuatro = lote.splice(0, 4), bs = await Promise.all(cuatro.map((id) => movil.caratula(r.caratulas.get(id)).then((b) => { subida.hechas++; onChange(); return b; })));
        cuatro.forEach((id, i) => { const b = bs[i]; if (b) { c[id] = [n, b.length]; trozos.push(b); n += b.length; } });
      }
      if (trozos.length) { const b = Buffer.concat(trozos); paquetes.push({ n: 'j-' + sha(b).slice(0, 12), sha: await blob(b), size: n, c }); await envia1(!faltan.length); }
      if (otra && faltan.length) return false;
    }
    if (!N.retos.entero || !total) await envia1(true);
    return true;
  }

  // ---------- Los juegos, para el diario del móvil (3.3.0) ----------
  // Rama fichas: indice.json { lista: { n, sha, size }, paquetes }, la lista (JSON comprimido, se rehace cada semana) y las
  // carátulas de los juegos del diario en paquetes. Las demás las busca el móvil en su dirección de internet.
  const SEMANA = 7 * 864e5;
  async function subeFichas(diario) {
    const ref = await pide('GET', R() + '/git/ref/heads/fichas', null, { vale: [404] });
    if (!ref) N.fichas = {};
    else if (ref.object.sha !== (N.fichas || {}).rama) { // lo ha hecho otro PC
      const j = await pide('GET', `${R()}/contents/indice.json?ref=${ref.object.sha}`, null, { crudo: true });
      N.fichas = { rama: ref.object.sha, at: j.at, lista: j.lista, paquetes: j.paquetes || [], sin: (N.fichas || {}).sin }; guarda();
    }
    const T = N.fichas, ids = Object.keys(diario || {}); let cambia = false;
    const sin = Object.fromEntries(Object.entries(T.sin || {}).filter(([, t]) => Date.now() - t < SEMANA)); // las que no tienen carátula o han fallado
    let { lista, at = 0 } = T, paquetes = T.paquetes || [];
    if (!lista || Date.now() - at > SEMANA) {
      const f = await movil.fichas();
      if (f && f.j.length) { // con la biblioteca vacía (un disco sin conectar) no se toca
        const b = zlib.gzipSync(Buffer.from(JSON.stringify(f))), n = 'l-' + sha(b).slice(0, 12); at = Date.now(); cambia = true;
        if (!lista || lista.n !== n) lista = { n, sha: await blob(b), size: b.length };
      }
    }
    if (!lista) return true;
    if (paquetes.length > 12) paquetes = paquetes.filter((p) => Object.keys(p.c).length >= 30); // muchos paquetes pequeños: se juntan
    const estan = new Set(paquetes.flatMap((p) => Object.keys(p.c))), faltan = ids.filter((id) => !estan.has(id) && !sin[id]);
    const envia = async () => {
      const ind = { v: 1, at, lista, paquetes }, arbol = [{ path: 'indice.json', mode: '100644', type: 'blob', sha: await blob(Buffer.from(JSON.stringify(ind))) },
        ...[lista, ...paquetes].map((p) => ({ path: p.n + '.pack', mode: '100644', type: 'blob', sha: p.sha }))];
      let t;
      try { t = await pide('POST', R() + '/git/trees', { tree: arbol }); } catch (e) {
        if (e.status === 422 || e.status === 404) { N.fichas = { rama: T.rama, paquetes: [] }; guarda(); throw new Error('Faltaban carátulas en la nube: las subo otra vez'); }
        throw e;
      }
      const c = await pide('POST', R() + '/git/commits', { message: 'relicario', tree: t.sha, parents: [] });
      if (!(await pide('PATCH', R() + '/git/refs/heads/fichas', { sha: c.sha, force: true }, { vale: [404, 422] }))) await pide('POST', R() + '/git/refs', { ref: 'refs/heads/fichas', sha: c.sha });
      N.fichas = { rama: c.sha, at, lista, paquetes: paquetes.slice(), sin }; guarda(); cambia = false;
    };
    if (cambia) await envia(); // se puede buscar ya, sin esperar a las carátulas
    subida = faltan.length ? { hechas: 0, total: faltan.length, diario: true } : null;
    while (faltan.length) {
      if (!activa() || ocupado()) return false;
      const trozos = [], c = {}; let n = 0;
      for (const id of faltan.splice(0, POR_PAQUETE)) {
        const b = await movil.portada(id).catch(() => null); subida.hechas++; onChange();
        if (b) { c[id] = [n, b.length]; trozos.push(b); n += b.length; } else sin[id] = Date.now();
      }
      if (trozos.length) { const b = Buffer.concat(trozos); paquetes = [...paquetes, { n: 'd-' + sha(b).slice(0, 12), sha: await blob(b), size: n, c }]; await envia(); }
      if (otra && faltan.length) return false;
    }
    N.fichas.sin = sin; guarda();
    return true;
  }

  // ---------- El Bingo del móvil (3.4.0) ----------
  // Rama bingo: indice.json { at, datos: { n, sha, size } } y los datos (JSON comprimido). Como los retos, se alarga cada mes.
  async function subeBingo() {
    const ref = await pide('GET', R() + '/git/ref/heads/bingo', null, { vale: [404] });
    if (!ref) N.bingo = {};
    else if (ref.object.sha !== (N.bingo || {}).rama) { const j = await pide('GET', `${R()}/contents/indice.json?ref=${ref.object.sha}`, null, { crudo: true }); N.bingo = { rama: ref.object.sha, at: j.at, v: j.v }; guarda(); }
    if (N.bingo.rama && N.bingo.v === 2 && Date.now() - N.bingo.at < MES) return true; // v 2 (5.3.0): cartones con juegos conocidos
    const j = await movil.bingo(); if (!j) return true;
    const b = zlib.gzipSync(Buffer.from(JSON.stringify(j))), datos = { n: 'b-' + sha(b).slice(0, 12), sha: await blob(b), size: b.length }, at = Date.now();
    const t = await pide('POST', R() + '/git/trees', { tree: [{ path: 'indice.json', mode: '100644', type: 'blob', sha: await blob(Buffer.from(JSON.stringify({ v: 2, at, datos }))) }, { path: datos.n + '.pack', mode: '100644', type: 'blob', sha: datos.sha }] });
    const c = await pide('POST', R() + '/git/commits', { message: 'relicario', tree: t.sha, parents: [] });
    if (!(await pide('PATCH', R() + '/git/refs/heads/bingo', { sha: c.sha, force: true }, { vale: [404, 422] }))) await pide('POST', R() + '/git/refs', { ref: 'refs/heads/bingo', sha: c.sha });
    N.bingo = { rama: c.sha, at, v: 2 }; guarda();
    return true;
  }

  // ---------- Tu música para el móvil (3.2.0) ----------
  // Rama musica: indice.json (musica-movil.js, y en cada canción b: sus blobs), las carátulas y las canciones tal cual. Las de
  // más de 24 MB van en trozos, que GitHub no admite archivos grandes de una vez. Solo la sube el PC en el que lo hayas pedido.
  const TROZO = 24 * 1024 * 1024, TOPE = 4 * 1024 ** 3;
  function ponMusica(on) {
    N.musica = on ? { ...M(), on: true, aviso: '', rama: '' } : { ...M(), on: false, aviso: '' };
    guarda(); onChange(); if (on) pronto(0); return estado();
  }
  async function subeMusica() {
    if (!M().on) return true;
    const ref = await pide('GET', R() + '/git/ref/heads/musica', null, { vale: [404] });
    if (!ref) { M().hay = {}; M().port = null; }
    else if (ref.object.sha !== M().rama) {
      if (M().rama) { N.musica = { on: false, aviso: 'Ahora la sube otro PC' }; guarda(); return true; }
      const j = await pide('GET', `${R()}/contents/indice.json?ref=${ref.object.sha}`, null, { crudo: true }); // lo que ya hubiera no se sube otra vez
      M().hay = Object.fromEntries(j.canciones.map((c) => [c.i, c.b])); M().port = j.portadas ? { n: j.portadas.n, sha: j.portadas.b } : null;
    }
    subida = { prepara: 'tu música' }; onChange(); // la primera vez lee todas las canciones
    const m = await musica.prepara((va, peso) => { if (subida && subida.prepara) { Object.assign(subida, { va, peso }); onChange(); } }).finally(() => { subida = null; onChange(); }), cs = m ? m.indice.canciones : [], habia = Object.keys(M().hay).length;
    // Un disco sin conectar o una carpeta cambiada por error no vacía la nube.
    const quitadas = habia - cs.filter((c) => M().hay[c.i]).length;
    if (!cs.length || (M().rama && quitadas > 10 && quitadas * 2 > habia)) { M().aviso = cs.length ? `Faltan ${quitadas} canciones en este PC: no toco las de la nube` : 'No encuentro canciones en tu carpeta de música'; guarda(); return true; }
    const bytes = cs.reduce((n, c) => n + c.s, 0);
    M().n = cs.length; M().bytes = bytes; M().aviso = bytes > TOPE ? 'Tu música ocupa más de 4 GB y no cabe en la nube: al móvil puede ir por el wifi de casa' : ''; guarda();
    if (M().aviso) return true;
    const p = m.indice.portadas;
    if (p && (!M().port || M().port.n !== p.n)) { M().port = { n: p.n, sha: await blob(await fs.promises.readFile(musica.portada(p.n))) }; guarda(); }
    const fav = new Set(m.indice.fav), faltan = cs.filter((c) => !M().hay[c.i]).sort((a, b) => fav.has(b.i) - fav.has(a.i)), total = faltan.length;
    const envia = async () => {
      const hay = M().hay, canciones = cs.filter((c) => hay[c.i]).map((c) => ({ ...c, b: hay[c.i] })), entero = canciones.length === cs.length;
      const ind = { ...m.indice, canciones, entero, portadas: p && { ...p, b: M().port.sha } }, firma = sha(JSON.stringify({ ...ind, at: 0 }));
      if (M().rama && firma === M().firma) return;
      const arbol = [{ path: 'indice.json', mode: '100644', type: 'blob', sha: await blob(Buffer.from(JSON.stringify(ind))) }];
      if (p) arbol.push({ path: p.n + '.pack', mode: '100644', type: 'blob', sha: M().port.sha });
      for (const c of canciones) c.b.forEach((s, i) => arbol.push({ path: `m-${c.i}.${i}`, mode: '100644', type: 'blob', sha: s }));
      let t;
      try { t = await pide('POST', R() + '/git/trees', { tree: arbol }); } catch (e) {
        if (e.status === 422 || e.status === 404) { M().hay = {}; M().port = null; guarda(); throw new Error('Faltaban canciones en la nube: las subo otra vez'); }
        throw e;
      }
      const c = await pide('POST', R() + '/git/commits', { message: 'relicario', tree: t.sha, parents: [] });
      if (!(await pide('PATCH', R() + '/git/refs/heads/musica', { sha: c.sha, force: true }, { vale: [404, 422] }))) await pide('POST', R() + '/git/refs', { ref: 'refs/heads/musica', sha: c.sha });
      M().rama = c.sha; M().firma = firma; guarda();
    };
    subida = total ? { hechas: cs.length - total, total: cs.length, musica: true, va: bytes - faltan.reduce((n, c) => n + c.s, 0), peso: bytes } : null; onChange(); // contando las que ya están: al reanudar no vuelve a cero
    let desde = Date.now();
    while (faltan.length) {
      if (!activa() || !M().on || ocupado()) return false;
      const c = faltan.shift(), a = m.archivos.get(c.i), b = await fs.promises.readFile(a.file).catch(() => null);
      if (!b || b.length !== c.s) { subida.hechas++; subida.va += c.s; continue; } // ha cambiado mientras tanto: a la próxima
      const l = []; for (let i = 0; i < b.length; i += TROZO) l.push(await blob(b.subarray(i, i + TROZO)));
      M().hay[c.i] = l; guarda(); subida.hechas++; subida.va += c.s; onChange();
      if (faltan.length && Date.now() - desde > 60e3) { await envia(); desde = Date.now(); } // el móvil va teniendo las que ya están
      if (otra && faltan.length) { await envia(); return false; }
    }
    if (!M().on) return true;
    for (const id of Object.keys(M().hay)) if (!m.archivos.has(id)) delete M().hay[id]; // las que has quitado
    await envia();
    return true;
  }

  // Devuelve true si ha quedado todo al día.
  async function pasada(ya) {
    if (!(await ponCuenta(ya))) return;
    await reparte();
    const { hechos, vistos } = await recoge();
    let r = await movil.sincronizar(hechos);
    N.vistos = vistos; N.mias = N.mias || {}; guarda();
    const tengo = () => new Set(r.estado.album.filter((c) => c.rev).map((c) => c.id));
    let aqui = tengo();
    const bajar = (N.album || []).filter((c) => CARPETA[c.r] && !aqui.has(c.id) && !N.mias[c.id]);
    if (bajar.length && await traeCartas(bajar)) { r = await movil.sincronizar([]); for (const c of r.estado.album) if (c.rev && !aqui.has(c.id)) N.mias[c.id] = c.rev; aqui = tengo(); guarda(); }
    // Un disco sin conectar o una carpeta vaciada por error no borra las cartas de la nube.
    const quitadas = (N.album || []).filter((c) => c.rev && N.mias[c.id] && !aqui.has(c.id)).length;
    if (quitadas > 20 && quitadas * 2 > N.album.length) throw new Error(`Faltan ${quitadas} cartas en este PC: no toco las de la nube`);
    const nube = enNube(), album = [];
    for (const c of r.estado.album) {
      const x = nube.get(c.id), igualQueAntes = N.mias[c.id] === c.rev;
      if (!x && igualQueAntes && (N.album || []).length) continue; // la quitaste en otro PC
      const suya = x && (igualQueAntes || !N.mias[c.id]) ? x.rev : c.rev; // la misma carta en dos PCs: vale la que ya está subida
      album.push({ ...c, local: c.rev, rev: c.rev ? suya : '' });
    }
    for (const c of N.album || []) if (!aqui.has(c.id) && !N.mias[c.id] && !album.some((a) => a.id === c.id)) album.push({ ...c, local: '' }); // solo están en otro PC (animadas, avatares…)
    delete r.estado.album;
    const ids = [...new Set(Object.values(vistos).flatMap((v) => v.ids))].sort();
    const limpio = album.map(({ local, ...c }) => c);
    const envia = async () => {
      const f = firmaDe(r.estado, limpio, ids);
      if (f === N.firma) return;
      await publica({ ...r.estado, vistos: ids }, albumDe(limpio));
      N.firma = f; N.album = limpio; for (const c of album) if (c.local && estan.has(c.id)) N.mias[c.id] = c.local; guarda();
    };
    // Paquetes con más de la mitad de imágenes que ya no valen (borradas o cambiadas): fuera, y las buenas se suben de nuevo.
    const rev = new Map(album.filter((c) => c.rev).map((c) => [c.id, c])), estan = new Set();
    const buenas = (p) => Object.entries(p.c).filter(([id, x]) => rev.has(id) && rev.get(id).rev === x[0]);
    N.paquetes = N.paquetes.filter((p) => { const b = buenas(p); return b.length * 2 > Object.keys(p.c).length || b.some(([id]) => !rev.get(id).local); });
    for (const p of N.paquetes) for (const [id] of buenas(p)) estan.add(id);
    // Primero las que tienes, que son las que más se miran.
    const faltan = album.filter((c) => c.local && !estan.has(c.id)).sort((a, b) => (r.estado.cards[b.k] ? 1 : 0) - (r.estado.cards[a.k] ? 1 : 0));
    await envia(); // los sobres no esperan a las imágenes
    subida = faltan.length ? { hechas: 0, total: faltan.length } : null;
    while (faltan.length) {
      if (!activa() || ocupado()) return;
      const lote = faltan.splice(0, POR_PAQUETE), trozos = [], c = {}; let n = 0;
      for (const x of lote) {
        const b = await movil.carta(x.id);
        subida.hechas++; onChange();
        if (!b) continue; // no se pudo preparar: se intenta en otra pasada
        c[x.id] = [x.rev, n, b.length]; trozos.push(b); n += b.length;
      }
      if (!trozos.length) continue;
      const buf = Buffer.concat(trozos);
      N.paquetes.push({ n: 'n-' + sha(buf).slice(0, 12), sha: await blob(buf), size: n, c });
      for (const id of Object.keys(c)) estan.add(id);
      guarda(); await envia();
      if (otra) return; // hay algo nuevo que subir: eso primero, y luego se sigue con las imágenes
    }
    // 3.2.1: primero tu música, si la has pedido; luego lo que pesa poco y, al final, los retos, que traen cientos de carátulas.
    // Si algo falla, lo demás sube igual (salvo que el fallo sea de la conexión o de GitHub, que sería el mismo), y se dice al final.
    let mal = null;
    for (const f of [subeMusica, () => subeFichas(r.estado.diario), subeBingo, subeRetos]) {
      try { if (!(await f())) { if (mal) throw mal; return false; } } catch (e) {
        if (e === mal || sinRed(e) || /GitHub/.test(e.message)) throw mal || e;
        mal = mal || e; log('Nube:', e.message);
      }
    }
    if (mal) throw mal;
    return true;
  }
  const sinRed = (e) => /fetch|network|ERR_|timeout|aborted/i.test(e.message);
  function sube(ya) {
    if (!activa() || ocupado()) return Promise.resolve();
    if (trabajo) { otra = true; return trabajo; }
    trabajo = pasada(ya === true).then((alDia) => { problema = ''; if (alDia) { N.at = Date.now(); guarda(); } }, (e) => {
      problema = sinRed(e) ? 'Sin conexión con GitHub: lo intento más tarde' : e.message; log('Nube:', e.message);
    }).finally(() => { trabajo = null; subida = null; onChange(); if (otra) { otra = false; pronto(2e3); } });
    onChange();
    return trabajo;
  }
  // Tras un cambio (un sobre, el diario, un ajuste): un poco después, por si vienen más seguidos.
  function pronto(ms = PRONTO) {
    if (!activa()) return;
    const t = Date.now() + ms; if (cuando > Date.now() && cuando < t) return; // ya iba a ser antes
    clearTimeout(reloj); cuando = t; reloj = setTimeout(() => { cuando = 0; sube(); }, ms);
  }
  const cambio = (ms) => { sucio = true; pronto(ms); };
  function arranca() { setTimeout(sube, 20e3); setInterval(sube, CADA); }
  return { estado, empieza, cancela: () => { entrar.cancela(); return estado(); }, conecta, sal, sube, pronto, arranca, alAbrir, alCerrar, cambio, contrasena, sinContrasena, ponMusica };
}
module.exports = { createNube, REPO };
