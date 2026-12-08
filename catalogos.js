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
const isLocal = (p) => typeof p === 'string' && /(^|\/)media\//.test(p) && !/^https?:/i.test(p);
function carryLocal(prev, lib) {
  const byId = new Map((prev.games || []).map((g) => [g.id, g]));
  let n = 0;
  for (const g of lib.games || []) {
    const o = byId.get(g.id); if (!o) continue;
    let touched = false;
    const addArt = (to, from) => { for (const a of from || []) if (a && isLocal(a.src) && !(to.art = to.art || []).some((x) => x.src === a.src)) { to.art.push(a); touched = true; } };
    addArt(g, o.art);
    for (const ov of o.versions || []) {
      const v = (g.versions || []).find((x) => x.name === ov.name); if (!v) continue;
      addArt(v, ov.art);
      for (const k of ['cover', 'logo']) if (isLocal(ov[k]) && v[k] !== ov[k]) { v[k] = ov[k]; touched = true; }
    }
    for (const k of ['cover', 'logo', 'manual', 'video']) if (isLocal(o[k]) && g[k] !== o[k]) { g[k] = o[k]; touched = true; }
    if (o.description && !g.description) { g.description = o.description; touched = true; }
    if (touched) n++;
  }
  return n;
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

  async function install(id, progress = () => {}) {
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
      if (carryLocal(prev, lib)) out = Buffer.from(JSON.stringify(lib));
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

  // Al abrir: actualiza los instalados que tengan versión nueva. Devuelve los nombres actualizados.
  async function updateInstalled(progress) {
    let have = [];
    try { have = fs.readdirSync(root()).filter((n) => /^Archivo-biblioteca-/.test(n)); } catch (e) { return []; }
    if (!have.length) return [];
    const done = [];
    const all = await list();
    for (const c of all) if (c.installed && c.outdated) { await install(c.id, progress); done.push(c.name); }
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

module.exports = { createCatalogs, _test: { carryLocal } };
