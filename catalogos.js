// relicario — catálogos de consolas desde GitHub (proceso principal).
// Cada consola es un games.json comprimido (<id>.json.gz) en la rama «catalogos» del repositorio, con un index.json
// que dice versión, número de juegos y sha256. La app los baja a Archivo-datos/catalogos/Archivo-biblioteca-<id>/ y
// las imágenes no vienen: cada una se baja de su URL de origen la primera vez que se ve (ver remoteArt en main.js).
// Al abrir, los catálogos instalados se actualizan solos si en GitHub hay una versión nueva.
const fs = require('fs');
const path = require('path');
const { creaTiempo, junta } = require('./renderer/tiempo'); // 3.4.4
const zlib = require('zlib');
const crypto = require('crypto');

const BASE = process.env.ARCHIVO_CATALOGOS_URL || 'https://raw.githubusercontent.com/belxeegit/archivo/catalogos/catalogo/';

// Pasa al catálogo nuevo lo que se añadió en local al anterior (importación de Skraper). Devuelve cuántos juegos tocó.
// 1.10.1: antes se emparejaba solo por id, y cuando el catálogo semanal renumeró los juegos, cada juego heredó la
// portada, el arte, el manual y el vídeo de OTRO (Phoenix Wright con la caja de Imagine Fashion Designer…). Ahora:
//  - solo se pasa lo importado de verdad (archivos «<id>_sk_…» de Skraper), nunca el arte del propio catálogo;
//  - y solo al MISMO juego: misma consola y mismo título (da igual que el id haya cambiado).
const isLocal = (p) => typeof p === 'string' && /(^|\/)media\//.test(p) && !/^https?:/i.test(p);
// Consolas que el catálogo del 7-dic de 2026 renumeró (los juegos cambiaron de número).
const RENUMBERED = new Set(['gba', 'ps1', 'ps2', 'nds', 'wii', 'ps3', 'x360']);
const isImport = (p) => isLocal(p) && /_sk_/.test(p.split('/').pop());
const titleKey = (g) => String(g.platform || '') + '|' + String(g.title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function carryLocal(prev, lib) {
  const byKey = new Map();
  for (const o of prev.games || []) { const k = titleKey(o); if (!byKey.has(k) || o.id === undefined) byKey.set(k, o); }
  const byId = new Map((prev.games || []).map((o) => [o.id, o]));
  let n = 0;
  for (const g of lib.games || []) {
    const same = byId.get(g.id), o = same && titleKey(same) === titleKey(g) ? same : byKey.get(titleKey(g)); if (!o) continue;
    let touched = false;
    const addArt = (to, from) => { for (const a of from || []) if (a && isImport(a.src) && !(to.art = to.art || []).some((x) => x.src === a.src)) { to.art.push(a); touched = true; } };
    addArt(g, o.art);
    for (const ov of o.versions || []) {
      const v = (g.versions || []).find((x) => x.name === ov.name); if (!v) continue;
      addArt(v, ov.art);
      for (const k of ['cover', 'logo']) if (isImport(ov[k]) && v[k] !== ov[k]) { v[k] = ov[k]; touched = true; }
    }
    for (const k of ['cover', 'logo', 'manual', 'video']) if (isImport(o[k]) && g[k] !== o[k]) { g[k] = o[k]; touched = true; }
    if (o.description && !g.description && o.descriptionSk) { g.description = o.description; g.descriptionSk = true; touched = true; }
    if (touched) n++;
  }
  return n;
}

function createCatalogs({ net, dataDir, log = () => {} }) {
  // 1.10.1: manuales y caras de caja de ScreenScraper se guardan con el número del juego. Los bajados antes de que el
  // catálogo renumerase esa consola pueden ser de otro juego: se apartan a «_otro-numero» y se vuelven a bajar al verlos.
  function setAside(id, cut) {
    let n = 0;
    for (const sub of ['manuales', 'cajas']) {
      const d = path.join(dataDir(), sub); let names = [];
      try { names = fs.readdirSync(d); } catch (e) { continue; }
      for (const f of names) {
        if (!f.startsWith(id + '-')) continue;
        const full = path.join(d, f); let st; try { st = fs.statSync(full); } catch (e) { continue; }
        if (!st.isFile() || st.mtimeMs >= cut) continue;
        const to = path.join(d, '_otro-numero'); fs.mkdirSync(to, { recursive: true });
        fs.renameSync(full, path.join(to, f)); n++;
      }
    }
    if (n) log('Apartados por el cambio de números', id, n);
  }
  const root = () => path.join(dataDir(), 'catalogos');
  const dirOf = (id) => path.join(root(), 'Archivo-biblioteca-' + id);
  const metaOf = (id) => { try { return JSON.parse(fs.readFileSync(path.join(dirOf(id), 'catalogo.json'), 'utf8')); } catch (e) { return null; } };
  const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
  let index = null;

  async function get(url, avance) {
    const r = await net.fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { headers: { 'User-Agent': 'Relicario' } });
    if (!r.ok) throw new Error(r.status === 404 ? 'Todavía no hay catálogos publicados' : 'GitHub respondió ' + r.status);
    if (!avance || !r.body) return Buffer.from(await r.arrayBuffer());
    const trozos = []; let n = 0;
    for await (const b of r.body) { trozos.push(Buffer.from(b)); avance(n += b.length); }
    return Buffer.concat(trozos);
  }
  // 3.4.4: al bajar varios seguidos, el porcentaje es el de todos: lote = { antes, total }, en bytes.
  let tiempo = creaTiempo(), last = 0;
  const entries = (j) => (Array.isArray(j) ? j : j.catalogs || j.catalogos || j.consoles || j.platforms || []);
  const versionOf = (e) => String(e.version || e.updated || e.sha256 || '');

  // Lista para la pantalla: lo publicado, con lo instalado y si hay versión nueva.
  async function list() {
    index = JSON.parse((await get(BASE + 'index.json')).toString('utf8'));
    return entries(index).map((e) => {
      const m = metaOf(e.id);
      return { id: e.id, name: e.name || e.id, year: e.year || 0, games: e.games || 0, bytes: e.bytes || 0,
        installed: !!m, outdated: !!m && (m.version !== versionOf(e) || !m.carry2) }; // carry2: 1.10.1, se vuelve a bajar una vez para limpiar
    });
  }

  async function install(id, progress = () => {}, lote = null) {
    if (!index) await list();
    const e = entries(index).find((x) => x.id === id);
    if (!e) throw new Error('No hay catálogo de ' + id);
    const { antes, total } = lote || { antes: 0, total: e.bytes || 0 };
    if (!antes) tiempo = creaTiempo();
    const avisa = (n) => { last = Date.now(); progress(junta(`Bajando el catálogo de ${e.name || id}…`, tiempo.texto(antes + n, total))); };
    avisa(0);
    const gz = await get(BASE + (e.file || id + '.json.gz'), (n) => { if (Date.now() - last > 700) avisa(n); });
    const json = /\.gz$/i.test(e.file || '.gz') ? zlib.gunzipSync(gz) : gz;
    if (e.sha256 && e.sha256 !== sha(gz) && e.sha256 !== sha(json)) throw new Error('El catálogo de ' + (e.name || id) + ' llegó dañado; prueba otra vez');
    const lib = JSON.parse(json.toString('utf8'));
    if (!lib || !Array.isArray(lib.games)) throw new Error('El catálogo de ' + (e.name || id) + ' no es válido');
    const dir = dirOf(id);
    fs.mkdirSync(dir, { recursive: true });
    const before = metaOf(id);
    if (before && !before.carry2 && RENUMBERED.has(id)) {
      const cut = before.version === versionOf(e) ? Date.parse(before.installed) || Date.now() : Date.now();
      try { setAside(id, cut); } catch (err) { log('Apartar manuales/cajas', id, err.message); }
    }
    // Lo que importaste de Skraper (arte en media/, manual, vídeo, descripción) se conserva al actualizar el catálogo.
    let out = json;
    try {
      const prev = JSON.parse(fs.readFileSync(path.join(dir, 'games.json'), 'utf8'));
      // 1.10.1: en las consolas renumeradas, la primera vez se instala limpio (lo heredado puede ser de otro juego);
      // lo de Skraper vuelve al reimportar (no duplica).
      if (!(before && !before.carry2 && RENUMBERED.has(id)) && carryLocal(prev, lib)) out = Buffer.from(JSON.stringify(lib));
    } catch (err) { /* no había catálogo anterior */ }
    const tmp = path.join(dir, 'games.json.part');
    fs.writeFileSync(tmp, out);
    fs.renameSync(tmp, path.join(dir, 'games.json'));
    fs.writeFileSync(path.join(dir, 'catalogo.json'), JSON.stringify({ id, version: versionOf(e), games: lib.games.length, installed: new Date().toISOString(), carry2: true }));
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
    const cola = all.filter((c) => c.installed && c.outdated), total = cola.reduce((n, c) => n + c.bytes, 0);
    let antes = 0;
    for (const c of cola) { await install(c.id, progress, { antes, total }); antes += c.bytes; done.push(c.name); }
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
