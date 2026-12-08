// relicario — catálogos de consolas desde GitHub (proceso principal).
// Cada consola es un games.json comprimido (<id>.json.gz) en la rama «catalogos» del repositorio, con un index.json
// que dice versión, número de juegos y sha256. La app los baja a Archivo-datos/catalogos/Archivo-biblioteca-<id>/ y
// las imágenes no vienen: cada una se baja de su URL de origen la primera vez que se ve (ver remoteArt en main.js).
// Al abrir, los catálogos instalados se actualizan solos si en GitHub hay una versión nueva.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const BASE = process.env.ARCHIVO_CATALOGOS_URL || 'https://raw.githubusercontent.com/belxeegit/archivo/catalogos/catalogo/';

// Pasa al catálogo nuevo lo que se añadió en local al anterior (importación de Skraper). Devuelve cuántos juegos tocó.
// 1.10.1: solo lo de Skraper (archivos «<id>_sk_…»): antes valía cualquier ruta media/…, que son también las del propio
// catálogo, y como en la actualización del 7-dic los ids cambiaron, cada juego se quedaba con la carátula (y el logo,
// la descripción…) del juego que antes tenía su id: Persona 4 con la de Jet X2O. Y solo si es el mismo juego (mismo título).
const isSk = (p) => typeof p === 'string' && /(^|\/)media\//.test(p) && !/^https?:/i.test(p) && /_sk_/.test(p.split('/').pop());
const tnorm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[^a-z0-9]+/g, '');
function carryLocal(prev, lib, remap) {
  const byId = new Map((lib.games || []).map((g) => [g.id, g]));
  const touched = new Set();
  // A qué juego nuevo va un archivo de Skraper del juego viejo «o».
  const owner = (o, src) => {
    if (remap) return remap(o, src, byId);
    const g = byId.get(o.id); return g && tnorm(g.title) === tnorm(o.title) ? g : null;
  };
  const addArt = (to, a) => { to.art = to.art || []; if (to.art.some((x) => x.src === a.src)) return false; to.art.push(a); return true; };
  const verOf = (g, ov) => (g.versions || []).find((v) => v.name === ov.name) || (remap ? (g.versions || []).find((v) => v.preferred) || (g.versions || [])[0] : null);
  for (const o of prev.games || []) {
    const put = (src, fn) => { if (!isSk(src)) return; const g = owner(o, src); if (g && fn(g)) touched.add(g.id); };
    for (const a of o.art || []) if (a) put(a.src, (g) => addArt(g, a));
    for (const ov of o.versions || []) {
      for (const a of ov.art || []) if (a) put(a.src, (g) => { const v = verOf(g, ov); const t = addArt(g, a); return (v ? addArt(v, a) : false) || t; });
      for (const k of ['cover', 'logo']) put(ov[k], (g) => { const v = verOf(g, ov); if (!v || v[k] === ov[k]) return false; v[k] = ov[k]; return true; });
    }
    for (const k of ['cover', 'logo', 'manual', 'video']) put(o[k], (g) => { if (g[k] === o[k]) return false; g[k] = o[k]; return true; });
    // la descripción (de Skraper si el catálogo no traía) solo pasa si es el mismo juego
    const g = byId.get(o.id);
    if (o.description && g && !g.description && tnorm(g.title) === tnorm(o.title)) { g.description = o.description; touched.add(g.id); }
  }
  return touched.size;
}
// 1.10.1: para el arreglo de los ids del 7-dic. Un archivo de Skraper se llama «<id>_sk_<nombre de la ROM>_…»: va al
// juego (con el id de antes o el nuevo) cuyo nombre encaja con el de la ROM. Si ninguno encaja, no se pasa.
function remapFor(map) {
  return (o, src, byId) => {
    const base = src.split('/').pop(), pre = (base.match(/^(.+?)_sk_/) || [])[1]; if (!pre) return null;
    const rom = tnorm(base.slice(pre.length + 4).replace(/_/g, ' '));
    const fits = (g) => [g.title, ...(g.versions || []).flatMap((v) => [v.name, v.title])].some((n) => {
      const t = tnorm(n); return t.length >= 3 && (rom.startsWith(t) || rom.includes(t.slice(-12)));
    });
    return [map[pre], pre].filter(Boolean).map((id) => byId.get(id)).find((g) => g && fits(g)) || null;
  };
}

function createCatalogs({ net, dataDir, log = () => {} }) {
  const root = () => path.join(dataDir(), 'catalogos');
  const dirOf = (id) => path.join(root(), 'Archivo-biblioteca-' + id);
  const metaOf = (id) => { try { return JSON.parse(fs.readFileSync(path.join(dirOf(id), 'catalogo.json'), 'utf8')); } catch (e) { return null; } };
  const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
  let index = null;

  async function get(url) {
    const r = await net.fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { headers: { 'User-Agent': 'Relicario' } });
    if (!r.ok) throw new Error(r.status === 404 ? 'Todavía no hay catálogos publicados' : 'GitHub respondió ' + r.status);
    return Buffer.from(await r.arrayBuffer());
  }
  const entries = (j) => (Array.isArray(j) ? j : j.catalogs || j.catalogos || j.consoles || j.platforms || []);
  const versionOf = (e) => String(e.version || e.updated || e.sha256 || '');

  // Lista para la pantalla: lo publicado, con lo instalado y si hay versión nueva.
  async function list() {
    index = JSON.parse((await get(BASE + 'index.json')).toString('utf8'));
    return entries(index).map((e) => {
      const m = metaOf(e.id);
      return { id: e.id, name: e.name || e.id, year: e.year || 0, games: e.games || 0, bytes: e.bytes || 0,
        installed: !!m, outdated: !!m && m.version !== versionOf(e) };
    });
  }

  async function install(id, progress = () => {}, remap = null) {
    if (!index) await list();
    const e = entries(index).find((x) => x.id === id);
    if (!e) throw new Error('No hay catálogo de ' + id);
    progress(`Bajando el catálogo de ${e.name || id}…`);
    const gz = await get(BASE + (e.file || id + '.json.gz'));
    const json = /\.gz$/i.test(e.file || '.gz') ? zlib.gunzipSync(gz) : gz;
    if (e.sha256 && e.sha256 !== sha(gz) && e.sha256 !== sha(json)) throw new Error('El catálogo de ' + (e.name || id) + ' llegó dañado; prueba otra vez');
    const lib = JSON.parse(json.toString('utf8'));
    if (!lib || !Array.isArray(lib.games)) throw new Error('El catálogo de ' + (e.name || id) + ' no es válido');
    const dir = dirOf(id);
    fs.mkdirSync(dir, { recursive: true });
    // Lo que importaste de Skraper (arte en media/, manual, vídeo, descripción) se conserva al actualizar el catálogo.
    let out = json;
    try {
      const prev = JSON.parse(fs.readFileSync(path.join(dir, 'games.json'), 'utf8'));
      if (carryLocal(prev, lib, remap)) out = Buffer.from(JSON.stringify(lib));
    } catch (err) { /* no había catálogo anterior */ }
    const tmp = path.join(dir, 'games.json.part');
    fs.writeFileSync(tmp, out);
    fs.renameSync(tmp, path.join(dir, 'games.json'));
    fs.writeFileSync(path.join(dir, 'catalogo.json'), JSON.stringify({ id, version: versionOf(e), games: lib.games.length, installed: new Date().toISOString() }));
    log('Catálogo instalado', id, lib.games.length);
    return { ok: true, id, name: e.name || id, games: lib.games.length };
  }

  // Quita el catálogo y las imágenes que se bajaron para él.
  function remove(id) {
    fs.rmSync(dirOf(id), { recursive: true, force: true });
    return { ok: true };
  }

  // 1.10.1, una sola vez: en la actualización del 7-dic los ids de varios catálogos cambiaron y las carátulas se
  // cruzaron entre juegos. Se vuelven a bajar limpios y lo de Skraper se pasa a su juego con la tabla de ids
  // (defaults/catalogo-ids-2026-12-07.json.gz: id viejo → id nuevo, por consola).
  async function repairIds(progress) {
    const flag = path.join(root(), 'reparado-ids-2026-12.json');
    if (fs.existsSync(flag)) return [];
    let have = [];
    try { have = fs.readdirSync(root()).filter((n) => /^Archivo-biblioteca-/.test(n)).map((n) => n.slice('Archivo-biblioteca-'.length)); } catch (e) { return []; }
    let table = null;
    try { table = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'defaults', 'catalogo-ids-2026-12-07.json.gz'))).toString('utf8')); } catch (e) { log('Arreglo de ids', e.message); return []; }
    const done = [];
    for (const id of have) {
      const map = table.map && table.map[id];
      if (!map || !metaOf(id)) continue;
      progress(`Arreglando las carátulas de ${id}…`);
      const r = await install(id, progress, remapFor(map)); // si falla (sin red), se repite al abrir la próxima vez
      done.push(r.name);
    }
    fs.writeFileSync(flag, JSON.stringify({ at: new Date().toISOString(), catalogs: done }));
    if (done.length) log('Catálogos arreglados (ids del 7-dic):', done.join(', '));
    return done;
  }

  // Al abrir: actualiza los instalados que tengan versión nueva. Devuelve los nombres actualizados.
  async function updateInstalled(progress) {
    let have = [];
    try { have = fs.readdirSync(root()).filter((n) => /^Archivo-biblioteca-/.test(n)); } catch (e) { return []; }
    if (!have.length) return [];
    const done = await repairIds(progress);
    const all = await list();
    for (const c of all) if (c.installed && c.outdated && !done.includes(c.name)) { await install(c.id, progress); done.push(c.name); }
    return done;
  }

  // Consolas publicadas después: catalogos/conocidos.json guarda las que ya se habían visto. Si tenías instaladas
  // todas las conocidas (p. ej. con «Descargar todos»), las nuevas se instalan solas; si no, solo se avisa.
  // Las que quitaste tú siguen en conocidos y no vuelven. Devuelve { installed: [nombres], available: [nombres] }.
  async function addNew(progress) {
    let have = [];
    try { have = fs.readdirSync(root()).filter((n) => /^Archivo-biblioteca-/.test(n)).map((n) => n.slice('Archivo-biblioteca-'.length)); } catch (e) { return { installed: [], available: [] }; }
    if (!have.length) return { installed: [], available: [] };
    const all = index ? entries(index).map((e) => ({ id: e.id, name: e.name || e.id, installed: !!metaOf(e.id) })) : await list();
    const file = path.join(root(), 'conocidos.json');
    let known = null;
    try { known = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* primera vez */ }
    // Primera vez con esta versión: las conocidas son las instaladas; si eran bastantes, es que las bajaste todas.
    const first = !Array.isArray(known);
    if (first) known = have.slice();
    const fresh = all.filter((c) => !c.installed && !known.includes(c.id));
    const hadAll = first ? have.length >= 5 : known.every((id) => have.includes(id) || !all.some((c) => c.id === id));
    const out = { installed: [], available: [] };
    for (const c of fresh) {
      if (hadAll) {
        try { await install(c.id, progress); out.installed.push(c.name); known.push(c.id); }
        catch (e) { log('Catálogo nuevo', c.id, e.message); out.available.push(c.name); }
      } else { out.available.push(c.name); known.push(c.id); }
    }
    try { fs.writeFileSync(file, JSON.stringify([...new Set([...known, ...have])])); } catch (e) { /* nada */ }
    return out;
  }

  return { list, install, remove, updateInstalled, addNew, root, BASE };
}

module.exports = { createCatalogs, _test: { carryLocal, remapFor } };
