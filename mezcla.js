// relicario 3.0.0 — juntar lo tuyo de dos PCs sin pisar nada. Solo funciones, sin disco ni red (las usa cuenta.js).
//
// Es una mezcla «a tres»: cómo estaba en la última puesta al día (base), cómo está aquí (mio) y cómo está en la nube (suyo).
// Lo que solo ha cambiado en un sitio, se coge de ahí. Si un dato ha cambiado en los dos: los contadores de los sobres se
// suman, las marcas de los minijuegos se quedan con la mayor y en lo demás vale lo de este PC, que es donde estás.
// Al entrar por primera vez en un PC no hay base: manda lo de la nube y lo de aquí se añade.
'use strict';
const esObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const igual = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const PROHIBIDA = new Set(['__proto__', 'constructor', 'prototype']);

// Contadores de sobres.json: lo que han subido los dos se suma.
const SUMAN = [/^(packs|abiertos|extra|refAt)$/, /^cards\/.+\/n$/];
const JUEGOS = new Set(['quiz', 'bingo', 'cancion', 'captura', 'higherlower']);

const idDe = (x) => (esObj(x) ? x.id ?? x.key ?? null : null);
function lista(b, m, s) {
  const conId = [...m, ...s].length > 0 && [...m, ...s].every((x) => idDe(x) !== null);
  const k = (x) => (conId ? 'i' + idDe(x) : JSON.stringify(x));
  const B = new Map((b || []).map((x) => [k(x), x])), M = new Map(m.map((x) => [k(x), x])), S = new Map(s.map((x) => [k(x), x]));
  return { k, B, M, S };
}
function mezcla(base, mio, suyo, archivo = '', ruta = '') {
  if (mio === undefined) return suyo === undefined || igual(suyo, base) ? undefined : suyo; // lo has quitado aquí y allí no ha cambiado
  if (suyo === undefined) return base !== undefined && igual(mio, base) ? undefined : mio;
  // Dos sobres abiertos, uno en cada PC, dejan el mismo número en los dos sitios: ahí «iguales» no quiere decir «sin cambios».
  const suma = archivo === 'sobres' && base !== undefined;
  if (igual(suyo, base) || (igual(mio, suyo) && !suma)) return mio;
  if (base !== undefined && igual(mio, base)) return suyo;
  // El cartón de hoy del Bingo va entero: el que esté terminado o, si no, el más nuevo o el de aquí.
  if (archivo === 'bingo' && ruta === 'daily' && mio && suyo) return !!mio.done !== !!suyo.done && mio.date === suyo.date ? (mio.done ? mio : suyo) : suyo.date > mio.date ? suyo : mio;
  if (esObj(mio) && esObj(suyo)) {
    const b = esObj(base) ? base : {}, out = {};
    for (const k of new Set([...Object.keys(suyo), ...Object.keys(mio)])) {
      if (PROHIBIDA.has(k)) continue;
      const v = mezcla(b[k], mio[k], suyo[k], archivo, ruta ? ruta + '/' + k : k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(mio) && Array.isArray(suyo)) {
    // Cifras por posición (aciertos en cada intento) y listas con repetidos (las casillas de un cartón) no son conjuntos.
    const num = (l) => l.every((x) => typeof x === 'number');
    if (JUEGOS.has(archivo) && mio.length && mio.length === suyo.length && num(mio) && num(suyo)) return mio.map((x, i) => Math.max(x, suyo[i]));
    const rep = (l) => new Set(l.map((x) => JSON.stringify(x))).size < l.length;
    if (rep(mio) || rep(suyo)) return base === undefined ? suyo : mio;
    const { k, B, M, S } = lista(Array.isArray(base) ? base : [], mio, suyo), out = [], puesto = new Set();
    // El orden, el de aquí; lo que solo está allí, detrás. Lo que se quitó en un sitio, fuera (si en el otro no se tocó).
    for (const x of [...mio, ...suyo]) {
      const c = k(x); if (puesto.has(c)) continue; puesto.add(c);
      const v = mezcla(B.get(c), M.get(c), S.get(c), archivo, ruta + '/*');
      if (v !== undefined) out.push(v);
    }
    return out;
  }
  if (typeof mio === 'number' && typeof suyo === 'number') {
    if (archivo === 'sobres' && SUMAN.some((r) => r.test(ruta))) return typeof base === 'number' ? mio + suyo - base : Math.max(mio, suyo);
    if (JUEGOS.has(archivo)) return Math.max(mio, suyo);
  }
  return base === undefined ? suyo : mio;
}

// Las rutas de disco (carpetas de música, de la biblioteca, emuladores…) son de cada PC: no viajan.
const esRuta = (v) => typeof v === 'string' && /^([a-z]:[\\/]|\\\\|\/[^/]|file:|boxshelf:\/\/local)/i.test(v);
function sinRutas(x) {
  if (esRuta(x)) return undefined;
  if (Array.isArray(x)) return x.map(sinRutas).filter((v) => v !== undefined);
  if (esObj(x)) { const o = {}; for (const [k, v] of Object.entries(x)) { const w = sinRutas(v); if (w !== undefined) o[k] = w; } return o; }
  return x;
}
// Devuelve a lo mezclado las rutas que había en este PC.
function conRutas(x, local) {
  if (esRuta(local)) return x === undefined ? local : x;
  if (Array.isArray(local) && (Array.isArray(x) || x === undefined)) {
    const r = local.filter((v) => esRuta(v));
    return r.length ? [...(x || []), ...r] : x;
  }
  if (esObj(local) && (esObj(x) || x === undefined)) {
    const o = { ...(x || {}) }; let algo = false;
    for (const [k, v] of Object.entries(local)) { const w = conRutas(o[k], v); if (w !== undefined && w !== o[k]) { o[k] = w; algo = true; } }
    return algo ? o : x;
  }
  return x;
}
module.exports = { mezcla, sinRutas, conRutas };
