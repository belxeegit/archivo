// Archivo — catálogos de consolas desde GitHub (proceso principal).
// Cada consola es un games.json comprimido (<id>.json.gz) en la rama «catalogos» del repositorio, con un index.json
// que dice versión, número de juegos y sha256. La app los baja a Archivo-datos/catalogos/Archivo-biblioteca-<id>/ y
// las imágenes no vienen: cada una se baja de su URL de origen la primera vez que se ve (ver remoteArt en main.js).
// Al abrir, los catálogos instalados se actualizan solos si en GitHub hay una versión nueva.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const BASE = process.env.ARCHIVO_CATALOGOS_URL || 'https://raw.githubusercontent.com/belxeegit/archivo/catalogos/catalogo/';

function createCatalogs({ net, dataDir, log = () => {} }) {
  const root = () => path.join(dataDir(), 'catalogos');
  const dirOf = (id) => path.join(root(), 'Archivo-biblioteca-' + id);
  const metaOf = (id) => { try { return JSON.parse(fs.readFileSync(path.join(dirOf(id), 'catalogo.json'), 'utf8')); } catch (e) { return null; } };
  const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
  let index = null;

  async function get(url) {
    const r = await net.fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { headers: { 'User-Agent': 'Alejandria' } });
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
    const tmp = path.join(dir, 'games.json.part');
    fs.writeFileSync(tmp, json);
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
    for (const c of await list()) if (c.installed && c.outdated) { await install(c.id, progress); done.push(c.name); }
    return done;
  }

  return { list, install, remove, updateInstalled, root, BASE };
}

module.exports = { createCatalogs };
