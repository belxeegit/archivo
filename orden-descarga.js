// relicario 4.14.0 — en qué orden se bajan de ScreenScraper las consolas enormes (PS4 y Switch, unos 32.000 juegos).
// No se quita ni se salta ninguno: solo cambia cuál va antes. Cuatro grupos, y dentro de cada uno por puntuación:
//   0 · los tuyos: diario, estanterías, tierlists y tu Steam (también si allí los tienes en otra consola)
//   1 · los conocidos y los buenos, que incluye los indies con pocas notas pero altas
//   2 · los que tienen alguna nota, son de una saga o alguien los esperaba
//   3 · los que en IGDB no ha puntuado nadie
// 5.1.0: con esos mismos grupos se decide qué se enseña y qué se esconde (escondidos, abajo).
// Todo sale de IGDB (igdb.fame): nota media, cuántas notas, cuánta gente lo esperaba y los más queridos en Steam.
'use strict';
const RANKED = new Set(['ps4', 'switch']);

const key = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]|[™®©]/g, ' ').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, '');

// f: [nota media, nº de notas, nº de críticas, nº de gente que lo esperaba]; pos: puesto en Steam (0 = el primero) o -1.
function score(f, pos = -1, saga = false) {
  const [t = 0, n = 0, critics = 0, hypes = 0] = f || [];
  // Con pocas notas no se cree del todo la media: es como si tuviera además tres notas de 65. Así un 100 de una sola
  // persona no adelanta a nadie, pero dos o tres notas altas ya bastan para entrar con los buenos.
  const q = (Math.min(t, 95) * n + 65 * 3) / (n + 3);
  let s = q + 8 * Math.log10(1 + n + 3 * critics + hypes / 10);
  const known = n >= 30 || (n >= 15 && q >= 55), good = n >= 2 && q >= 70, awaited = hypes >= 20 && (n < 5 || q >= 60);
  if (pos >= 0) s = Math.max(s, 80 - pos / 1000);
  return { tier: known || good || awaited || pos >= 0 ? 1 : n || hypes >= 2 || saga ? 2 : 3, s };
}

// Títulos de tus juegos. store(nombre) lee usuario/<nombre>.json; games: la biblioteca entera.
function mineOf(games, store) {
  const ids = new Set(), titles = new Set(), add = (t) => { const k = key(t); if (k) titles.add(k); };
  const diary = store('diary');
  for (const [id, e] of Object.entries((diary && diary.games) || {})) { ids.add(id); if (e) add(e.title); }
  const est = store('estanterias');
  for (const s of (est && est.shelves) || []) for (const id of (s && s.games) || []) ids.add(id);
  const refs = (o) => { // en las tierlists cada juego es { id, t: título, p: consola }
    if (!o || typeof o !== 'object') return;
    if (typeof o.t === 'string' && typeof o.p === 'string') { ids.add(o.id); add(o.t); return; }
    for (const v of Object.values(o)) refs(v);
  };
  refs((store('tierlists') || {}).lists);
  for (const g of games) if (g.platform === 'steam' || ids.has(g.id)) add(g.title);
  return { ids, titles };
}

// fame: { games: { idIgdb: [t, n, críticas, esperado] }, steam: [idIgdb…] } o null si no se ha podido preguntar: entonces
// vale la nota del catálogo, contada como si fueran dos.
function rank(g, mine, fame) {
  const id = String(g.id).replace(/^igdb-[^-]+-/, '');
  const f = fame ? fame.games[id] : g.rating ? [g.rating, 2, 0, 0] : null;
  const r = score(f, fame && fame.pos ? fame.pos.get(+id) ?? -1 : -1, !!g.franchise);
  return mine.ids.has(g.id) || mine.titles.has(key(g.title)) ? { tier: 0, s: r.s } : r;
}

// 5.1.0 · Enseñar solo los dos primeros grupos (los mismos que cuenta la pantalla de descarga) y esconder el resto. No se borra
// nada: games.json queda igual. Nunca se esconde un juego con algo tuyo; citados: ids que salen en tu perfil, tu música, etc.
// Sin las notas de IGDB de una consola (fame → null) no se esconde ninguno de ella: con la nota del catálogo sola caerían
// también los buenos. Devuelve { ids: Set de escondidos, cuenta: { consola: cuántos }, faltan: [consolas sin notas] }.
function escondidos(games, { store, fame, citados = new Set() }) {
  const ids = new Set(), cuenta = {}, fames = new Map();
  let mine = null;
  for (const g of games) {
    const p = g.platform;
    if (!RANKED.has(p)) continue;
    if (!fames.has(p)) fames.set(p, fame(p));
    if (!fames.get(p) || citados.has(g.id)) continue;
    mine = mine || mineOf(games, store);
    if (rank(g, mine, fames.get(p)).tier <= 1) continue;
    ids.add(g.id); cuenta[p] = (cuenta[p] || 0) + 1;
  }
  return { ids, cuenta, faltan: [...fames].filter(([, f]) => !f).map(([p]) => p) };
}

module.exports = { RANKED, score, mineOf, rank, key, escondidos };
