// relicario 1.5.1 — carátula para las canciones de juegos que no están en el archivo y no traen carátula dentro
// (las tarjetas con una letra en Música). Se busca sola, por el nombre del juego, en la Wikipedia en inglés (la
// imagen de la ficha del artículo, que en los juegos es la caja) y, si no está, en la tienda de Steam.
// Solo se acepta si el título encontrado es de verdad ese juego (mismas palabras, mismos números). Si no, nada:
// mejor la letra que una carátula equivocada. Se guarda en Relicario-datos/cache/musica-portadas/ y lo buscado en
// cache/musica-portadas.json (lo no encontrado se vuelve a intentar la próxima vez que abras relicario).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const WP = process.env.RELICARIO_WP_URL || 'https://en.wikipedia.org/w/api.php';
const STEAM = process.env.RELICARIO_STEAM_SEARCH || 'https://store.steampowered.com/api/storesearch/';
const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13 };
const STOP = new Set(['the', 'of', 'and', 'a', 'an', 'el', 'la', 'de', 'video', 'game', 'videogame']);
const words = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  .split(' ').filter(Boolean).map((w) => (ROMAN[w] && w !== 'x' && w !== 'v' ? String(ROMAN[w]) : w)).filter((w) => !STOP.has(w));
// ¿Es el mismo juego? Las mismas palabras en el mismo orden (sin contar «the», «of», «video game»…) y los mismos números.
function same(a, b) {
  const x = words(a), y = words(b); if (!x.length || !y.length) return false;
  if (x.join('') === y.join('')) return true;
  const nums = (l) => l.filter((w) => /^\d+$/.test(w)).sort().join(',');
  if (nums(x) !== nums(y)) return false;
  return x.join(' ') === y.join(' '); // las mismas palabras y en el mismo orden («Hollow Knight» no es «Hollow Knight: Silksong»)
}

function createMusicArt({ net, dataDir, version, log = () => {} }) {
  const UA = `Relicario/${version} (archivo personal de videojuegos; Electron)`;
  const cacheFile = () => path.join(dataDir(), 'cache', 'musica-portadas.json');
  const dir = () => path.join(dataDir(), 'cache', 'musica-portadas');
  let cache = null, saveT = 0; const missed = new Set();
  const load = () => { if (!cache) { try { cache = JSON.parse(fs.readFileSync(cacheFile(), 'utf8')); } catch (e) { cache = {}; } } return cache; };
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.mkdirSync(path.dirname(cacheFile()), { recursive: true }); fs.writeFileSync(cacheFile(), JSON.stringify(cache)); } catch (e) { /* nada */ } }, 500); };
  async function get(url, json = true) {
    const res = await net.fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(json ? 15000 : 30000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return json ? res.json() : Buffer.from(await res.arrayBuffer());
  }

  async function fromWikipedia(name) {
    for (const q of [name + ' video game', name]) {
      const r = await get(WP + '?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search',
        gsrsearch: q, gsrlimit: '6', gsrnamespace: '0', prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '600', pilicense: 'any', redirects: '1' }));
      const pages = ((r.query && r.query.pages) || []).slice().sort((a, b) => (a.index || 0) - (b.index || 0));
      const hit = pages.find((p) => p.thumbnail && p.thumbnail.source && same(p.title, name) && (/game/i.test(p.description || '') || /\(video game\)/i.test(p.title)));
      if (hit) return hit.thumbnail.source;
    }
    return '';
  }
  async function fromSteam(name) {
    const r = await get(STEAM + '?' + new URLSearchParams({ term: name, l: 'english', cc: 'US' }));
    const hit = ((r && r.items) || []).find((it) => it && it.id && same(it.name, name));
    return hit ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${hit.id}/library_600x900.jpg` : '';
  }

  // Devuelve la ruta en disco de la carátula, o '' si no hay una segura.
  async function cover(name) {
    name = String(name || '').trim(); if (words(name).length === 0) return '';
    // la clave es el nombre entero (con «The», ediciones entre paréntesis…), para no compartir carátula entre dos juegos
    const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' '), c = load()[key];
    if (c && c.file && fs.existsSync(c.file)) return c.file;
    if (missed.has(key)) return ''; // lo no encontrado solo se recuerda mientras la app está abierta
    let file = '';
    for (const src of [fromWikipedia, fromSteam]) {
      let url = '';
      try { url = await src(name); } catch (e) { log('Carátula de música', name, e.message); }
      if (!url) continue;
      try {
        const buf = await get(url, false); if (buf.length < 2000) continue;
        const ext = buf[0] === 0x89 ? '.png' : buf[0] === 0x47 ? '.gif' : buf.slice(8, 12).toString() === 'WEBP' ? '.webp' : '.jpg';
        file = path.join(dir(), crypto.createHash('sha1').update(key).digest('hex').slice(0, 20) + ext);
        fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(file + '.tmp', buf); fs.renameSync(file + '.tmp', file);
        break;
      } catch (e) { log('Carátula de música', name, e.message); file = ''; }
    }
    if (file) { load()[key] = { at: Date.now(), file }; save(); } else missed.add(key);
    return file;
  }
  return { cover };
}

module.exports = { createMusicArt, _test: { same, words } };
