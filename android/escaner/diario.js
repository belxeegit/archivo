// relicario en el móvil (3.3.0) — el diario rápido: buscas un juego y apuntas cómo vas, qué nota le das y un comentario.
//
// El diario entero llega con el estado del PC (RelSobres.estado.diario). La lista de todos los juegos y las carátulas de los
// que tienes apuntados vienen de la nube (rama fichas, nube.js); las demás carátulas se piden a su dirección de internet.
// Lo que apuntas se guarda en RelSobres.hechos y el PC lo suma cuando se enciende (movilAplicar en renderer/ext/diary.js).
(function () {
  'use strict';
  const S = window.RelSobres, J = window.RelicarioCopia || null, C = window.RelCopia, KEY = 'rel.diario';
  const ESTADOS = [['pendiente', 'Pendiente'], ['jugando', 'Jugando'], ['jugado', 'Jugado'], ['abandonado', 'Abandonado']];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const LUPA = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';
  const CAMARA = '<svg viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/></svg>';
  let U = null, $ = null, esc = null, app = null;
  let D = { rama: '', idx: null }, lista = null, mapa = null; // idx: indice.json de la nube · rama: su commit
  try { D = { ...D, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { /* vacío */ }
  const guarda = () => localStorage.setItem(KEY, JSON.stringify(D));
  const norm = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const diario = () => (S.estado && S.estado.diario) || null;

  // ---------- Bajar la lista y las carátulas ----------
  let tengo = null;
  const enMovil = () => { if (!tengo) { tengo = new Set(); if (J) try { for (const [n] of JSON.parse(J.files())) if (/^[dl]-\w+\.pack$/.test(n)) tengo.add(n); } catch (e) { /* nada */ } } return tengo; };
  function pon(rama, idx) { D.rama = rama; D.idx = idx; mapa = null; guarda(); }
  let bajando = false;
  async function baja() {
    if (!J || !D.idx || bajando) return;
    bajando = true;
    try {
      const have = enMovil(), quiero = [D.idx.lista, ...D.idx.paquetes];
      for (const p of quiero) {
        const n = p.n + '.pack'; if (have.has(n)) continue;
        const d = await window.RelNube.paquete(p), ok = await C.downloadFile(d.url, d.headers, n), f = ok && JSON.parse(J.files()).find((x) => x[0] === n);
        if (!f || f[1] !== p.size) { if (f) J.remove(p.n); break; } // se sigue la próxima vez
        have.add(n); repinta();
      }
      const valen = new Set(quiero.map((p) => p.n + '.pack'));
      if (quiero.every((p) => have.has(p.n + '.pack'))) for (const n of [...have]) if (!valen.has(n)) { J.remove(n.replace(/\.pack$/, '')); have.delete(n); }
    } finally { bajando = false; }
  }
  let leyendo = null;
  function lee() {
    const n = D.idx && D.idx.lista.n;
    if (!n || !enMovil().has(n + '.pack') || (lista && lista.n === n)) return Promise.resolve(lista);
    leyendo = leyendo || (async () => {
      try {
        const r = await fetch('/copia/' + n + '.pack'), j = JSON.parse(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text());
        const m = new Map(), l = j.j.map((x) => { const g = { id: x[0], t: x[1], p: j.ps[x[2]][0], pn: j.ps[x[2]][1], y: x[3], k: norm(x[1]), u: x.length > 4 ? j.us[x[4]] + x[5] : '' }; m.set(g.id, g); return g; });
        lista = { n, l, m };
      } catch (e) { tengo.delete(n + '.pack'); } // se bajará otra vez
      leyendo = null; return lista;
    })();
    return leyendo;
  }
  // Sin la nube, los juegos de la copia ligera, si la tienes.
  const deCopia = (g) => ({ id: g.id, t: g.t, p: g.p, pn: g.pn, y: g.y || 0, im: g.cover });
  function busca(q) {
    const w = norm(q); if (!w) return [];
    if (!lista) return C && C.has() ? C.search(q, 30).map(deCopia) : [];
    const ps = w.split(' '), out = [];
    for (const g of lista.l) if (ps.every((x) => g.k.includes(x))) out.push([g.k === w ? 0 : g.k.startsWith(w + ' ') ? 1 : g.k.startsWith(w) ? 2 : (' ' + g.k).includes(' ' + w) ? 3 : 4, g]);
    return out.sort((a, b) => a[0] - b[0] || a[1].k.length - b[1].k.length || a[1].t.localeCompare(b[1].t, 'es')).slice(0, 30).map((x) => x[1]);
  }

  // ---------- Carátulas ----------
  function guardada(id) {
    if (!mapa) { mapa = new Map(); for (const p of (D.idx && D.idx.paquetes) || []) for (const [k, x] of Object.entries(p.c)) mapa.set(k, [p.n, x[0], x[1]]); }
    const t = mapa.get(String(id)); return t && enMovil().has(t[0] + '.pack') ? `/copia/img/${t[0]}/${t[1]}/${t[2]}` : '';
  }
  // En las carátulas de libretro hay enlaces: llega un texto corto con el nombre de la imagen buena.
  async function baja1(u, saltos = 3) {
    const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) return null;
    const b = await r.blob(); if (b.size > 400) return b;
    const t = (await b.text()).trim(); return saltos && /\.(png|jpe?g|webp)$/i.test(t) && !/[\n<>]/.test(t) ? baja1(new URL(t.split('/').map(encodeURIComponent).join('/'), u).href, saltos - 1) : null;
  }
  const deRed = new Map(); // dirección → promesa de blob:
  function red(u) {
    if (!deRed.has(u)) {
      if (deRed.size > 40) { const [k, v] = deRed.entries().next().value; deRed.delete(k); v.then((b) => { if (b) URL.revokeObjectURL(b); }); }
      deRed.set(u, baja1(u).then((b) => (b ? URL.createObjectURL(b) : '')).catch(() => { deRed.delete(u); return ''; }));
    }
    return deRed.get(u);
  }
  // La carátula de un juego cualquiera (también para el Bingo): '' si no hay o no hay internet.
  async function imagen(id) { const s = guardada(id); if (s) return s; const l = await lee(), g = l && l.m.get(String(id)); return g && g.u ? red(g.u) : ''; }
  const caja = (g) => `<span class="di-im" data-im="${esc(g.id)}"><b>${esc(g.t)}</b></span>`;
  // Rellena las cajas: primero lo que está en el móvil; de internet, solo las primeras, que son imágenes grandes.
  function rellena(el, juegos, deInternet = 6) {
    let n = 0;
    for (const g of juegos) {
      const c = [...el.querySelectorAll('[data-im]')].find((x) => x.dataset.im === String(g.id)); if (!c) continue;
      const pone = (src) => { if (!src || !c.isConnected) return; const i = new Image(); i.alt = ''; i.onload = () => { c.replaceChildren(i); c.classList.add('hay'); }; i.src = src; };
      const src = g.im || guardada(g.id), f = lista && lista.m.get(String(g.id)), u = g.u || (f && f.u);
      if (src) pone(src); else if (u && n++ < deInternet) red(u).then(pone);
    }
  }

  // ---------- El diario ----------
  // Suma a la copia del estado del PC lo apuntado aquí (RelSobres lo repite sobre lo nuevo que mande el PC).
  function suma(p, ev) {
    const d = p.diario || (p.diario = {}), e = d[ev.g] || (d[ev.g] = { t: ev.t, p: ev.p, pn: ev.pn, y: ev.y, s: '', d: '', n: 0, f: 0, c: [] });
    if (ev.s !== undefined) { e.s = ev.s; e.d = ev.s ? ev.dia : ''; }
    if (ev.n !== undefined) e.n = ev.n;
    if (ev.c && !e.c.some((x) => x[0] === ev.dia && x[1] === ev.c)) e.c.push([ev.dia, ev.c]);
    if (!e.s && !e.n && !e.f && !e.c.length) delete d[ev.g];
  }
  const nombreDe = (s) => (ESTADOS.find((x) => x[0] === s) || ['', ''])[1];
  const fecha = (s) => new Date(s + 'T12:00:00');
  function cuando(s) {
    const h = S.iso(), a = S.iso(new Date(Date.now() - 864e5)); if (s === h) return 'hoy'; if (s === a) return 'ayer';
    const d = fecha(s); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}${d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear()}`;
  }
  const larga = (s) => { const d = fecha(s), t = `${d.getDate()} de ${MESES[d.getMonth()]}${d.getFullYear() === new Date().getFullYear() ? '' : ' de ' + d.getFullYear()}`; return s === S.iso() ? 'Hoy, ' + t : t; };
  const media = (n) => (n / 2).toLocaleString('es');
  const ultimo = (e) => [e.d, ...e.c.map((x) => x[0])].sort().pop() || '';
  const juego = (id) => { const e = diario()[id]; return { id, t: e.t, p: e.p, pn: e.pn, y: e.y }; };
  let q = '', cuantos = 20, y = 0;
  function repinta() { if (U.pantalla() === 'diario' && !(document.activeElement && document.activeElement.id === 'di-q')) pinta(); }
  function ver() { q = ''; cuantos = 20; y = 0; U.pon('diario'); U.pintaBarra(); pinta(); lee().then(repinta); U.alDia(); }
  function vuelve() { U.pon('diario'); U.pintaBarra(); pinta(); }
  function pinta() {
    const d = diario();
    if (!d) {
      app.innerHTML = `<div class="di"><h1>Diario</h1><p class="note">${S.hay() ? 'Actualiza relicario en el PC a la 3.3 y ábrelo una vez para que tu diario llegue aquí.' : 'Tu diario llega cuando el móvil se pone al día con relicario. Entra desde «Hoy».'}</p></div>`;
      return;
    }
    app.innerHTML = `<div class="di"><h1>Diario</h1><div class="di-busca">${LUPA}<input id="di-q" type="search" placeholder="Buscar un juego" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" value="${esc(q)}"><button id="di-cam" aria-label="Escanear una caja">${CAMARA}</button></div><div class="di-c" id="di-c"></div></div>`;
    const inp = $('#di-q'), c = $('#di-c'); let t = 0;
    inp.oninput = () => { clearTimeout(t); t = setTimeout(() => { q = inp.value; y = 0; contenido(); }, 160); };
    inp.onkeydown = (e) => { if (e.key === 'Enter') inp.blur(); };
    $('#di-cam').onclick = () => { U.vibra(8); U.camara(); };
    c.onscroll = () => { y = c.scrollTop; };
    contenido(); c.scrollTop = y;
  }
  const fila = (g, txt) => `<button class="di-fila" data-g="${esc(g.id)}">${caja(g)}<span class="di-t"><b>${esc(g.t)}</b><small>${esc(txt)}</small></span><i aria-hidden="true">›</i></button>`;
  function contenido() {
    const c = $('#di-c'), d = diario(); if (!c || !d) return;
    let juegos = [];
    if (norm(q)) {
      juegos = busca(q);
      const nada = lista || (C && C.has()) ? 'No encuentro ese juego. Prueba con otra parte del nombre.' : 'La lista de juegos aún no ha llegado. Abre relicario en el PC un momento y espera a que ponga «Al día».';
      c.innerHTML = juegos.length ? `<div class="di-lista">${juegos.map((g) => fila(g, [g.pn, g.y, d[g.id] && d[g.id].s ? nombreDe(d[g.id].s) : ''].filter(Boolean).join(' · '))).join('')}</div>` : `<p class="note">${nada}</p>`;
    } else {
      const ids = Object.keys(d), ahora = ids.filter((i) => d[i].s === 'jugando').sort((a, b) => ultimo(d[b]).localeCompare(ultimo(d[a])));
      const resto = ids.filter((i) => d[i].s !== 'jugando').sort((a, b) => ultimo(d[b]).localeCompare(ultimo(d[a]))), ven = resto.slice(0, cuantos);
      const txt = (e) => [nombreDe(e.s) || (e.n ? `Nota ${media(e.n)}` : 'Comentado'), ultimo(e) && cuando(ultimo(e))].filter(Boolean).join(' · ');
      c.innerHTML = `${ahora.length ? `<h2>Jugando ahora</h2><div class="di-ahora">${ahora.map((i) => { const g = juego(i); return `<button data-g="${esc(i)}">${caja(g)}<b>${esc(g.t)}</b></button>`; }).join('')}</div>` : ''}
        ${ven.length ? `<h2>Últimos días</h2><div class="di-lista">${ven.map((i) => fila(juego(i), txt(d[i]))).join('')}</div>${resto.length > cuantos ? `<button class="link" id="di-mas">Ver más</button>` : ''}` : ''}
        ${ids.length ? '' : '<p class="note">Busca el juego que tengas entre manos y apunta cómo vas. Aquí verás los últimos.</p>'}`;
      juegos = [...ahora, ...ven].map(juego);
      if ($('#di-mas')) $('#di-mas').onclick = () => { cuantos += 40; contenido(); };
    }
    const de = new Map(juegos.map((g) => [String(g.id), g]));
    c.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => { U.vibra(8); apuntar(de.get(b.dataset.g)); }));
    rellena(c, juegos, norm(q) ? 6 : 12);
  }

  // ---------- Apuntar ----------
  // g: { id, t, p, pn, y, im? } · volver: a dónde se vuelve (del diario o de la ficha)
  let alVolver = null;
  function apuntar(g, volver = vuelve) {
    if (!diario()) return U.aviso('Tu diario aún no ha llegado al móvil');
    alVolver = volver;
    U.pon('apuntar'); U.pintaBarra();
    const e = diario()[g.id] || { s: '', d: '', n: 0, c: [] };
    let s = e.s, n = e.n, dia = S.iso(), tocada = false;
    app.innerHTML = `<div class="ap"><div class="juego-top"><button class="cerrar" id="cerrar" aria-label="Volver">‹</button><b>Apuntar</b></div>
      <div class="ap-c"><div class="ap-im">${caja(g)}</div><h1>${esc(g.t)}</h1><p class="ap-p">${esc([g.pn, g.y].filter(Boolean).join(' · '))}</p>
      <div class="ap-s" role="group" aria-label="Estado">${ESTADOS.map(([k, t]) => `<button data-s="${k}">${t}</button>`).join('')}</div>
      <div class="ap-n" id="ap-n" role="slider" aria-label="Nota" aria-valuemin="0" aria-valuemax="5" tabindex="0"><span>★★★★★</span><span class="si">★★★★★</span></div>
      <textarea id="ap-t" rows="3" maxlength="4000" placeholder="Escribe un comentario"></textarea>
      <label class="ap-d"><span id="ap-f"></span><input type="date" id="ap-d" max="${dia}" aria-label="Fecha"></label>
      ${e.c.length ? `<h2>Lo que ya has escrito</h2>${[...e.c].reverse().map(([d, t]) => `<div class="ap-com"><small>${esc(larga(d))}</small><p>${esc(t)}</p></div>`).join('')}` : ''}</div>
      <button class="btn" id="guarda">Guardar</button></div>`;
    const txt = $('#ap-t'), est = $('#ap-n');
    const ev = () => {
      const o = {}, c = txt.value.trim();
      if (c) o.c = c;
      if (s !== e.s || (s && tocada && !c && dia !== e.d)) o.s = s; // con la fecha cambiada y sin comentario, se corrige la del estado
      if (n !== e.n) o.n = n;
      return o;
    };
    const pone = () => {
      app.querySelectorAll('[data-s]').forEach((b) => { const si = b.dataset.s === s; b.classList.toggle('on', si); b.setAttribute('aria-pressed', si); });
      est.style.setProperty('--n', n * 10 + '%'); est.setAttribute('aria-valuenow', n / 2);
      $('#ap-f').textContent = larga(dia); $('#guarda').disabled = !Object.keys(ev()).length;
    };
    app.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { s = s === b.dataset.s ? '' : b.dataset.s; U.vibra(10); pone(); })); // tocar el que está puesto lo quita
    // Las estrellas, de media en media: se tocan o se arrastra el dedo. Tocar la misma nota la quita.
    let desde = -1, movido = false;
    const enX = (x) => { const r = est.getBoundingClientRect(); return Math.max(0, Math.min(10, Math.ceil(((x - r.left) / r.width) * 10))); };
    est.onpointerdown = (x) => { est.setPointerCapture(x.pointerId); desde = n; movido = false; n = Math.max(1, enX(x.clientX)); U.vibra(8); pone(); };
    est.onpointermove = (x) => { if (desde < 0) return; const v = enX(x.clientX); if (v !== n) { n = v; movido = true; U.vibra(6); pone(); } };
    est.onpointerup = () => { if (desde >= 0 && !movido && n === desde) n = 0; desde = -1; pone(); };
    est.onpointercancel = () => { if (desde >= 0) n = desde; desde = -1; pone(); };
    est.onkeydown = (x) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[x.key]; if (k) { n = Math.max(0, Math.min(10, n + k)); pone(); } };
    txt.oninput = pone;
    txt.onfocus = () => setTimeout(() => txt.isConnected && txt.scrollIntoView({ block: 'center' }), 350); // cuando ya ha salido el teclado
    $('#ap-d').value = dia;
    $('#ap-d').onchange = (x) => { const v = x.target.value; if (/^\d{4}-\d\d-\d\d$/.test(v) && v <= S.iso()) { dia = v; tocada = true; } else x.target.value = dia; pone(); };
    $('#cerrar').onclick = atras;
    $('#guarda').onclick = () => {
      const o = ev(); if (!Object.keys(o).length) return;
      S.apunta({ tipo: 'diario', id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), at: Date.now(), dia, g: String(g.id), t: g.t, p: g.p, pn: g.pn, y: g.y || 0, ...o });
      U.vibra(30); U.aviso('Apuntado en tu diario'); q = ''; y = 0; alVolver(); U.alDia();
    };
    pone(); rellena(app, [g]); lee().then(() => { if (U.pantalla() === 'apuntar' && !app.querySelector('.ap-im .hay')) rellena(app, [g]); });
  }
  function atras() {
    if (U.pantalla() === 'apuntar') { alVolver(); return true; }
    if (U.pantalla() === 'diario' && q) { q = ''; y = 0; pinta(); return true; }
    return false;
  }
  function inicia(u) { U = u; ({ $, esc, app } = u); }
  window.RelDiario = { inicia, imagen, ver, apuntar, suma, pon, baja, atras, repinta, get listo() { return !!diario(); }, get rama() { return D.rama; } };
})();
