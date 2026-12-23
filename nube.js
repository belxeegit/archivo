// relicario 2.29.0 — la nube del móvil. Parte del PC (proceso principal).
//
// Para que el móvil no necesite el PC encendido, los dos se dejan las cosas en un repositorio PRIVADO de GitHub de Juanjo
// («relicario-nube», aparte del de la app, que es público), con una clave que solo abre ese repositorio:
//   rama pc            estado.json (sobres, cartas que tienes, qué se ha sumado ya), album.json (todas las cartas y en qué
//                      paquete está la imagen de cada una) y los paquetes: imágenes WebP una detrás de otra
//   rama movil-<id>    hechos.json: lo que ha hecho cada móvil y el PC aún no ha sumado (android/escaner/nube.js)
// Cada aparato escribe solo en su rama y siempre con un commit suelto (sin padres) que sustituye al anterior: así no
// chocan ni se va llenando el repositorio de versiones viejas.
// Los ajustes están en Relicario-datos/nube.json; la clave, cifrada para este Windows. No entra en la copia de seguridad.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const API = 'https://api.github.com';
const REPO = 'relicario-nube';
const POR_PAQUETE = 60; // cartas por paquete (~6 MB): GitHub pone tope a cuántos archivos se suben por hora
const CADA = 5 * 60e3, PRONTO = 8e3;
const sha = (t) => crypto.createHash('sha1').update(t).digest('hex');

function createNube({ dataDir, fetch, movil, cifra, descifra, ocupado = () => false, onChange = () => {}, log = () => {} }) {
  const file = () => path.join(dataDir(), 'nube.json');
  let N = null; // { repo, clave, paquetes: [{ n, sha, size, c: { id: [rev, desde, largo] } }], firma, vistos: { rama: { sha, ids } }, at }
  let trabajo = null, otra = false, reloj = 0, problema = '', subida = null;
  const lee = () => { if (!N) { try { N = JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) { N = {}; } } return N; };
  function guarda() { fs.writeFileSync(file() + '.tmp', JSON.stringify(N)); fs.renameSync(file() + '.tmp', file()); }
  const clave = () => { const n = lee(); return n.clave ? descifra(n.clave) : ''; };
  const activa = () => !!(lee().repo && clave());
  const estado = () => ({ activa: activa(), repo: lee().repo || '', at: lee().at || 0, problema, subida, ocupada: !!trabajo });

  async function pide(method, ruta, cuerpo, { k = clave(), crudo = false, vale = [] } = {}) {
    const r = await fetch(API + ruta, { method, cache: 'no-store', signal: AbortSignal.timeout(180e3),
      headers: { Authorization: 'Bearer ' + k, Accept: crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Relicario', ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    if (vale.includes(r.status)) return null;
    if (r.status === 401) throw new Error('GitHub no acepta la clave: puede que haya caducado o la hayas borrado');
    if (r.status === 429 || (r.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0'))) throw new Error('GitHub pide ir más despacio: sigo dentro de un rato');
    if (r.status === 403) throw new Error('La clave no tiene permiso para escribir en ' + REPO);
    if (!r.ok) { const e = new Error('GitHub ha contestado ' + r.status); e.status = r.status; throw e; }
    return r.status === 204 ? null : r.json();
  }
  const R = () => '/repos/' + lee().repo;

  // ---------- Conectar ----------
  async function conecta(k) {
    k = String(k || '').trim();
    if (!/^(github_pat_|ghp_)\w{20,}$/.test(k)) throw new Error('Eso no parece una clave de GitHub. Cópiala entera: empieza por github_pat_');
    const yo = await pide('GET', '/user', null, { k });
    const repo = await pide('GET', `/repos/${yo.login}/${REPO}`, null, { k, vale: [404] });
    if (!repo) throw new Error(`La clave no ve ${REPO}. Crea el repositorio con ese nombre y márcalo en la clave`);
    if (!repo.private) throw new Error(`${REPO} es público: cualquiera vería tus cartas. Ponlo en privado y prueba otra vez`);
    // Un repositorio recién creado está vacío y no admite ramas hasta que tiene un primer archivo. De paso se ve si se puede escribir.
    if (!(await pide('GET', `/repos/${repo.full_name}/contents/LEEME.md`, null, { k, vale: [404] }))) {
      await pide('PUT', `/repos/${repo.full_name}/contents/LEEME.md`, { message: 'relicario', content: Buffer.from('# relicario-nube\n\nLa usa relicario para que el PC y el móvil se pasen tus cosas. No hace falta tocar nada aquí.\n').toString('base64') }, { k });
    }
    const antes = lee();
    N = antes.repo === repo.full_name ? { ...antes, clave: cifra(k) } : { repo: repo.full_name, clave: cifra(k), paquetes: [], vistos: {} };
    guarda(); problema = ''; onChange(); pronto(0);
    return estado();
  }
  function desconecta() { N = {}; guarda(); problema = ''; onChange(); return estado(); }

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
  const blob = async (buf) => (await pide('POST', R() + '/git/blobs', { content: buf.toString('base64'), encoding: 'base64' })).sha;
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
  }
  const albumDe = (album) => ({ album, paquetes: N.paquetes.map((p) => ({ n: p.n, sha: p.sha, size: p.size, c: p.c })) });
  // Lo que cambia solo con pasar el tiempo no cuenta como novedad.
  function firmaDe(e, album, ids) {
    const lleno = Date.now() - e.refAt >= e.reglas.max * e.reglas.ms;
    return sha(JSON.stringify([{ ...e, ahora: 0, refAt: lleno ? 0 : e.refAt }, album, ids, N.paquetes.map((p) => p.sha)]));
  }
  async function pasada() {
    const { hechos, vistos } = await recoge();
    const r = await movil.sincronizar(hechos), album = r.estado.album;
    N.vistos = vistos; guarda();
    delete r.estado.album;
    const ids = [...new Set(Object.values(vistos).flatMap((v) => v.ids))].sort();
    const envia = async () => {
      const f = firmaDe(r.estado, album, ids);
      if (f === N.firma) return;
      await publica({ ...r.estado, vistos: ids }, albumDe(album));
      N.firma = f; guarda();
    };
    // Paquetes con más de la mitad de imágenes que ya no valen (borradas o cambiadas): fuera, y las buenas se suben de nuevo.
    const rev = new Map(album.filter((c) => c.rev).map((c) => [c.id, c.rev]));
    const buenas = (p) => Object.entries(p.c).filter(([id, x]) => rev.get(id) === x[0]).length;
    N.paquetes = (N.paquetes || []).filter((p) => buenas(p) * 2 > Object.keys(p.c).length);
    const estan = new Set(); for (const p of N.paquetes) for (const [id, x] of Object.entries(p.c)) if (rev.get(id) === x[0]) estan.add(id);
    // Primero las que tienes, que son las que más se miran.
    const faltan = album.filter((c) => c.rev && !estan.has(c.id)).sort((a, b) => (r.estado.cards[b.k] ? 1 : 0) - (r.estado.cards[a.k] ? 1 : 0));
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
      guarda(); await envia();
    }
  }
  function sube() {
    if (!activa() || ocupado()) return Promise.resolve();
    if (trabajo) { otra = true; return trabajo; }
    trabajo = pasada().then(() => { problema = ''; N.at = Date.now(); guarda(); }, (e) => {
      problema = /fetch|network|ERR_|timeout|aborted/i.test(e.message) ? 'Sin conexión con GitHub: lo intento más tarde' : e.message; log('Nube:', e.message);
    }).finally(() => { trabajo = null; subida = null; onChange(); if (otra) { otra = false; pronto(); } });
    onChange();
    return trabajo;
  }
  // Tras un cambio (un sobre, una carta): un poco después, por si vienen más seguidos.
  function pronto(ms = PRONTO) { if (!activa()) return; clearTimeout(reloj); reloj = setTimeout(sube, ms); }
  function arranca() { setTimeout(sube, 20e3); setInterval(sube, CADA); }
  const paraMovil = () => (activa() ? { repo: N.repo, clave: clave() } : null);
  return { estado, conecta, desconecta, sube, pronto, arranca, paraMovil };
}
module.exports = { createNube, REPO };
