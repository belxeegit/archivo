// relicario en el móvil (3.4.0) — el Bingo del día, sin el PC: el mismo cartón de 4 × 4 que en relicario.
//
// El PC deja en la nube (rama bingo, nube.js) los cartones de un año, todos los títulos y qué juegos entran en cada categoría;
// aquí se baja una vez y ya se juega sin conexión. Las reglas son las del PC (renderer/ext/bingo.js): cada juego vale para una
// casilla, cuatro fallos, y más puntos cuanto menos conocido. Al terminar se apunta en RelSobres.hechos, como los otros retos.
(function () {
  'use strict';
  const S = window.RelSobres, J = window.RelicarioCopia || null, C = window.RelCopia, KEY = 'rel.bingo', FALLOS = 4;
  let U = null, $ = null, esc = null, app = null;
  // idx: indice.json de la nube · rama: su commit · hoy: { dia, cells: [{ k, t, id, p }|null], fails } del cartón a medias
  let D = { rama: '', idx: null, hoy: null }, datos = null, G = null, sel = -1, rinde = 0, ver1 = -1;
  try { D = { ...D, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { /* vacío */ }
  const guarda = () => localStorage.setItem(KEY, JSON.stringify(D));
  const norm = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const clave = (t) => norm(String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim()).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a) /, '').replace(/ the$/, '').trim(); // = key() de bingo.js
  const iso = S.iso, antes = (d) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - 1); return iso(x); };

  // ---------- Bajarlo ----------
  function pon(rama, idx) { D.rama = rama; D.idx = idx; guarda(); }
  const enMovil = () => { try { return J ? JSON.parse(J.files()).filter(([n]) => /^b-\w+\.pack$/.test(n)) : []; } catch (e) { return []; } };
  let bajando = false;
  async function baja() {
    if (!J || !D.idx || bajando) return;
    bajando = true;
    try {
      const p = D.idx.datos, n = p.n + '.pack';
      if (!enMovil().some((x) => x[0] === n)) {
        const d = await window.RelNube.paquete(p), ok = await C.downloadFile(d.url, d.headers, n), f = ok && enMovil().find((x) => x[0] === n);
        if (!f || f[1] !== p.size) { if (f) J.remove(p.n); return; }
      }
      for (const [x] of enMovil()) if (x !== n) J.remove(x.replace(/\.pack$/, ''));
      await lee();
    } finally { bajando = false; }
  }
  async function lee() {
    const n = D.idx && D.idx.datos.n; if (!n || (datos && datos.n === n) || !enMovil().some((x) => x[0] === n + '.pack')) return;
    try {
      const r = await fetch('/copia/' + n + '.pack'), j = JSON.parse(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text()), de = [];
      const suma = (l) => { let a = 0; return l.map((x) => (a += x)); };
      const titulos = j.titulos.map(([t, p, ids], i) => { const o = { i, t, p, n: norm(t), k: clave(t), ids, g0: de.length }; for (const id of ids) de.push(id); return o; });
      const cats = j.cats.map((c) => ({ ...c, g: suma(c.g), x: c.x && suma(c.x), s: null, sx: null }));
      datos = { n, titulos, cats, dias: j.dias, logos: j.logos || {}, total: de.length }; U.pintaHoy();
    } catch (e) { J.remove(n); } // se bajará otra vez
  }

  // ---------- Reglas ----------
  // Qué juegos entran en una categoría, como marcas por posición. Con dudas: también las portadas que el PC no ha podido mirar.
  function marcas(c, dudas) {
    const k = dudas && c.x ? 'sx' : 's';
    if (!c[k]) { const m = new Uint8Array(datos.total); for (const i of c.g) m[i] = 1; if (k === 'sx') for (const i of c.x) m[i] = 1; c[k] = m; }
    return c[k];
  }
  const cruce = (i) => [datos.cats[G.b.r[Math.floor(i / 4)]], datos.cats[G.b.c[i % 4]]];
  // El juego de ese título que encaja en la casilla (su posición), o -1.
  function encaja(t, i, dudas) { const [a, b] = cruce(i), A = marcas(a, dudas), B = marcas(b, dudas); for (let j = 0; j < t.ids.length; j++) if (A[t.g0 + j] && B[t.g0 + j]) return j; return -1; }
  const valen = (i) => datos.titulos.filter((t) => encaja(t, i) >= 0);
  function pregunta(i) { // question() de bingo.js
    const detras = (q) => /^(que|con) /.test(q); let [r, c] = cruce(i), a = c.q, b = r.q;
    if (c.c && !r.c) [a, b] = [b, a];
    if (detras(a) && !detras(b)) [a, b] = [b, a];
    return `Un juego ${esc(a)}<br>${detras(a) && detras(b) ? 'y ' : ''}${esc(b)}`;
  }
  function sugiere(q) {
    const w = norm(q).trim(); if (w.length < 2) return [];
    const ps = w.split(/\s+/), nota = (t) => (t.n === w ? -1 : t.n.startsWith(w) ? 0 : t.n.split(/[\s:-]+/).some((x) => x.startsWith(ps[0])) ? 1 : 2);
    return datos.titulos.filter((t) => ps.every((x) => t.n.includes(x))).map((t) => [t, nota(t)]).sort((a, b) => a[1] - b[1] || a[0].i - b[0].i).slice(0, 4).map((x) => x[0]);
  }

  // ---------- Cómo va ----------
  const pcB = () => ((S.estado && S.estado.retos) || {}).bingo || null, dias = () => (pcB() || {}).dias || {};
  function racha() { const d = dias(), h = iso(); let n = 0, x = h in d ? h : antes(h); while (d[x]) { n++; x = antes(x); } return n; }
  function suma(p, R, ev) {
    const b = R.bingo || (R.bingo = { dias: {}, best: 0, hoy: null }); if (ev.dia in b.dias) return;
    b.dias[ev.dia] = ev.won ? 1 : 0; b.hoy = { date: ev.dia, cells: ev.cells, gid: ev.gid, pts: ev.pts, fails: ev.fails, won: ev.won }; if (ev.won) p.extra++;
  }
  const delDia = () => (datos && datos.dias.find((x) => x.d === iso())) || null;
  const medias = () => (D.hoy && D.hoy.dia === iso() ? D.hoy : null);

  // ---------- En «Hoy» ----------
  function tarjeta() {
    if (!pcB() || !delDia()) return '';
    const h = iso(), d = dias(), r = racha(), m = medias(), n = m ? m.cells.filter(Boolean).length : 0;
    const txt = h in d ? (d[h] ? (r > 1 ? `Racha de ${r} días` : 'Cartón completo') : 'Mañana, otro') : m && (n || m.fails) ? `${n} de 16 casillas` : r ? `Racha de ${r} ${r === 1 ? 'día' : 'días'}` : 'Un cartón de 16 casillas';
    return `<button class="reto" data-r="bingo"><span class="reto-im bi-mini" id="reto-b">${Array(4).fill('<i></i>').join('')}</span><span class="reto-t"><b>Bingo</b><small>${txt}</small></span>${h in d ? (d[h] ? '<i class="ok" aria-label="Hecho">✓</i>' : '<i class="no" aria-label="Sin completar">✕</i>') : `<em>${m && (n || m.fails) ? 'Seguir' : 'Jugar'}</em>`}</button>`;
  }
  function pintaTarjeta(el) {
    const c = el.querySelector('#reto-b'); if (!c) return;
    const m = medias(), e = (pcB() || {}).hoy, ids = m ? m.cells.filter(Boolean).map((x) => x.id) : e && e.date === iso() ? e.gid.filter(Boolean) : [];
    ids.slice(-4).forEach((id, i) => pone(c.children[i], id));
  }
  // La carátula de un juego dentro de su hueco, cuando se tenga.
  function pone(caja, id) { window.RelDiario.imagen(id).then((s) => { if (!s || !caja.isConnected) return; const i = new Image(); i.alt = ''; i.onload = () => { caja.classList.add('hay'); caja.prepend(i); }; i.src = s; }); }

  // ---------- Pantalla ----------
  function ver() {
    const b = delDia(), h = iso(); if (!b) return;
    const ya = h in dias(), e = (pcB() || {}).hoy, m = medias();
    const hecho = ya && e && e.date === h ? e.cells.map((k, i) => (k ? { k, t: (datos.titulos.find((x) => x.k === k) || { t: k }).t, id: e.gid[i], p: e.pts[i] } : null)) : null;
    G = { b, dia: h, cells: hecho || (!ya && m ? m.cells : Array(16).fill(null)), fails: hecho ? e.fails : m ? m.fails : 0, fin: ya, won: !!dias()[h], recien: false };
    sel = ya ? -1 : G.cells.findIndex((x) => !x); rinde = 0; ver1 = -1;
    U.pon('bingo'); U.pintaBarra(); pinta();
  }
  const cabeza = (c) => (c.p && datos.logos[c.p] ? `<img src="${datos.logos[c.p]}" alt="${esc(c.v)}">` : `<b>${c.k === 'letter' ? 'Empieza por ' : ''}${esc(c.v)}</b>`);
  function pinta() {
    if (U.pantalla() !== 'bingo' || !G) return;
    const b = G.b, n = G.cells.filter(Boolean).length, pts = G.cells.reduce((a, x) => a + (x ? x.p : 0), 0), r = racha();
    if (G.fin && !G.ej) { const usa = new Set(G.cells.filter(Boolean).map((x) => x.k)); G.ej = G.cells.map((x, i) => { if (x) return null; const t = valen(i).find((y) => !usa.has(y.k)); if (!t) return null; usa.add(t.k); return { t: t.t, id: t.ids[encaja(t, i)] }; }); }
    let rej = '<span></span>' + b.c.map((c) => `<div class="bi-c">${cabeza(datos.cats[c])}</div>`).join('');
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) rej += `<div class="bi-f">${cabeza(datos.cats[b.r[i / 4]])}</div>`;
      const x = G.cells[i], j = !x && G.fin && G.ej[i], o = x || j;
      rej += `<button class="bi-x${x ? ' llena' : ''}${j ? ' ej' : ''}${(G.fin ? ver1 : sel) === i ? ' sel' : ''}" data-i="${i}" aria-label="${o ? esc(o.t) : 'Casilla vacía'}">${o ? `<span>${esc(o.t)}</span>` : (sel === i ? '' : '?')}</button>`;
    }
    const cifras = `<div class="bi-n"><div><b>${n}<i>/16</i></b><small>casillas</small></div><div><b>${pts}</b><small>puntos</small></div><div><b>${G.fails}<i>/${FALLOS}</i></b><small>fallos</small></div></div>`;
    let abajo;
    if (G.fin) {
      const nueva = G.recien && G.won, o = ver1 >= 0 && (G.cells[ver1] || G.ej[ver1]);
      abajo = `<h1 class="bi-h">${G.won ? '¡BINGO!' : 'Casi…'}</h1><p class="bi-p">${o ? `${G.cells[ver1] ? `+${G.cells[ver1].p} · ` : 'Valía '}${esc(o.t)}` : G.won ? (r > 1 ? `Racha de ${r} días` : 'Cartón completo') : 'Toca una casilla vacía para ver lo que valía'}</p>${cifras}
        ${nueva ? `<div class="premio"><div class="mini">${U.sobreHtml(S.estado.packs + 1)}</div><div><b>+1 sobre</b><span>Por completar el cartón de hoy</span></div></div>` : '<p class="dim bi-p">Mañana, un cartón nuevo.</p>'}
        <button class="btn" id="sigue">${nueva ? 'Abrir el sobre' : 'Volver'}</button>`;
    } else {
      abajo = `<h1 class="bi-h">${pregunta(sel)}</h1><div class="qm-abajo"><div id="sug"></div><input id="resp" type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="Escribe el nombre del juego"></div>${cifras}<button class="link" id="rinde">${rinde ? 'Toca otra vez para rendirte' : 'Rendirse'}</button>`;
    }
    app.innerHTML = `<div class="juego bingo${G.fin ? ' fin' : ''}"><div class="juego-top"><button class="cerrar" id="cerrar" aria-label="Volver">‹</button><b>Bingo</b><small>${r ? `racha ${r}` : `nº ${b.n}`}</small></div><div class="bi-r">${rej}</div>${abajo}</div>`;
    $('#cerrar').onclick = atras;
    app.querySelectorAll('.bi-x').forEach((el) => {
      const i = +el.dataset.i, o = G.cells[i] || (G.fin && G.ej[i]); if (o && o.id) pone(el, o.id);
      el.onclick = () => {
        U.vibra(8);
        if (G.fin) { ver1 = ver1 === i ? -1 : i; return pinta(); }
        if (G.cells[i]) return U.aviso(`${G.cells[i].t} · +${G.cells[i].p}`);
        sel = i; rinde = 0; pinta();
      };
    });
    if (G.fin) { $('#sigue').onclick = () => { const s = G.recien && G.won; G = null; if (s) U.verSobre(); else U.verHoy(); }; return; }
    $('#rinde').onclick = () => { if (!rinde) { rinde = 1; return pinta(); } acaba(false); };
    const inp = $('#resp'), sg = $('#sug'), caja = app.querySelector('.juego');
    inp.oninput = () => {
      const l = sugiere(inp.value);
      sg.innerHTML = l.map((t, i) => `<button data-i="${i}"><b>${esc(t.t)}</b><small>${esc(t.p)}</small></button>`).join('') || (inp.value.trim().length > 1 ? '<p>Ningún juego se llama así</p>' : '');
      sg.querySelectorAll('button').forEach((x) => (x.onclick = () => responde(l[+x.dataset.i])));
    };
    // Con el teclado abierto queda poco alto: se quedan la pregunta y lo que escribes.
    inp.onfocus = () => caja.classList.add('escribe');
    inp.onblur = () => setTimeout(() => { if (caja.isConnected && document.activeElement !== inp && !inp.value) caja.classList.remove('escribe'); }, 150);
  }
  function responde(t) {
    if (!G || G.fin || sel < 0) return;
    if (G.dia !== iso()) { D.hoy = null; guarda(); U.aviso('Ha empezado otro día: hay cartón nuevo'); return ver(); }
    if (G.cells.some((x) => x && x.k === t.k)) return U.aviso('Ese juego ya está en otra casilla');
    const j = encaja(t, sel, true); rinde = 0;
    if (j >= 0) {
      const l = valen(sel), i = Math.max(0, l.indexOf(t)), p = l.length > 1 ? i / (l.length - 1) : 0;
      G.cells[sel] = { k: t.k, t: t.t, id: t.ids[j], p: 10 + 5 * Math.round(4 * p) }; U.vibra(40);
      if (G.cells.every(Boolean)) return acaba(true);
      for (let q = 1; q <= 16; q++) if (!G.cells[(sel + q) % 16]) { sel = (sel + q) % 16; break; }
    } else {
      G.fails++; U.vibra(120); U.aviso(`${t.t} no encaja ahí`);
      if (G.fails >= FALLOS) return acaba(false);
    }
    D.hoy = { dia: G.dia, cells: G.cells, fails: G.fails }; guarda(); pinta();
  }
  function acaba(won) {
    G.fin = true; G.won = won; G.recien = true; sel = -1; D.hoy = null; guarda(); U.vibra(won ? 90 : 25);
    S.apunta({ tipo: 'bingo', id: 'b-' + G.dia, at: Date.now(), dia: G.dia, won, fails: G.fails, cells: G.cells.map((x) => (x ? x.k : null)), gid: G.cells.map((x) => (x ? x.id : '')), pts: G.cells.map((x) => (x ? x.p : 0)) });
    pinta(); U.alDia();
  }
  function atras() {
    const inp = $('#resp'); if (inp && app.querySelector('.escribe')) { inp.value = ''; inp.blur(); pinta(); return true; }
    G = null; U.verHoy(); return true;
  }
  function inicia(u) { U = u; ({ $, esc, app } = u); lee(); }
  window.RelBingo = { inicia, pon, baja, suma, tarjeta, pintaTarjeta, ver, atras, get rama() { return D.rama; } };
})();
