// relicario en el móvil (3.1.0) — los retos del día: «Adivina la carátula» y «Higher or Lower», sin el PC.
//
// El PC deja en la nube (rama juegos, nube.js) los retos de un año con sus carátulas; aquí se bajan una vez y ya se juega sin
// conexión. Lo que terminas se apunta en RelSobres.hechos y el PC lo suma cuando se enciende: cada día cuenta una vez y da
// un solo sobre, lo juegues donde lo juegues. Las reglas y los efectos son los del PC (renderer/ext/quiz.js y higherlower.js).
(function () {
  'use strict';
  const S = window.RelSobres, J = window.RelicarioCopia || null, C = window.RelCopia, KEY = 'rel.retos';
  const INTENTOS = 6, PREMIO = 10;
  const BLUR = [0.040, 0.028, 0.019, 0.012, 0.007, 0.0035], PIX = [8, 13, 20, 32, 50, 72], ZOOM = [0.13, 0.2, 0.3, 0.44, 0.6, 0.8];
  const CATS = {
    ventas: ['Ventas en todo el mundo', 'Vendió', 'Más', 'Menos', (v) => (v >= 10 ? v.toFixed(1) : v.toFixed(2).replace(/0$/, '')).replace('.', ',') + ' M'],
    anyo: ['Año de salida', 'Salió', 'Después', 'Antes', String],
    nota: ['Nota de la crítica', 'Su nota', 'Más alta', 'Más baja', String],
    horas: ['Horas para terminarlo', 'Se tarda', 'Más horas', 'Menos horas', (v) => String(v).replace('.', ',') + ' h'],
    jugadores: ['Nota de los jugadores', 'Los jugadores le dan', 'Más alta', 'Más baja', String],
    completo: ['Horas al 100 %', 'Al 100 % se tarda', 'Más horas', 'Menos horas', (v) => String(v).replace('.', ',') + ' h'],
    consolas: ['En cuántas consolas salió', 'Salió en', 'Más', 'Menos', String],
    saga: ['Juegos de su saga', 'Su saga tiene', 'Más', 'Menos', String],
  };
  let U = null, $ = null, esc = null, app = null;
  // idx: indice.json de la nube · rama: su commit · hoy: { dia, guesses } del reto a medias
  let D = { rama: '', idx: null, hoy: null }, datos = null, tit = null, mapa = null;
  try { D = { ...D, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { /* vacío */ }
  const guarda = () => localStorage.setItem(KEY, JSON.stringify(D));
  const norm = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const clave = (t) => norm(String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim()).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a) /, '').replace(/ the$/, '').trim(); // = key() de quiz.js

  // ---------- Bajarlos ----------
  let tengo = null;
  const enMovil = () => { if (!tengo) { tengo = new Set(); if (J) try { for (const [n] of JSON.parse(J.files())) if (/^[jr]-\w+\.pack$/.test(n)) tengo.add(n); } catch (e) { /* nada */ } } return tengo; };
  function pon(rama, idx) { D.rama = rama; D.idx = idx; mapa = null; guarda(); }
  function img(i) {
    if (!mapa) { mapa = new Map(); for (const p of (D.idx && D.idx.paquetes) || []) for (const [id, x] of Object.entries(p.c)) mapa.set(id, [p.n, x[0], x[1]]); }
    const t = mapa.get(i); return t && enMovil().has(t[0] + '.pack') ? `/copia/img/${t[0]}/${t[1]}/${t[2]}` : '';
  }
  async function lee() {
    const n = D.idx && D.idx.datos.n; if (!n || (datos && datos.n === n) || !enMovil().has(n + '.pack')) return;
    try { const j = await (await fetch('/copia/' + n + '.pack')).json(); j.n = n; datos = j; tit = null; U.pintaHoy(); } catch (e) { /* se bajará otra vez */ tengo.delete(n + '.pack'); }
  }
  let bajando = false;
  async function baja() {
    if (!J || !D.idx || bajando) return;
    bajando = true;
    try {
      const have = enMovil(), quiero = [D.idx.datos, ...D.idx.paquetes];
      for (const p of quiero) {
        const n = p.n + '.pack'; if (have.has(n)) continue;
        const d = await window.RelNube.paquete(p), ok = await C.downloadFile(d.url, d.headers, n), f = ok && JSON.parse(J.files()).find((x) => x[0] === n);
        if (!f || f[1] !== p.size) { if (f) J.remove(p.n); break; } // se sigue la próxima vez
        have.add(n); if (p === D.idx.datos) await lee(); else U.pintaHoy();
      }
      // Lo viejo se quita cuando ya está lo nuevo.
      const valen = new Set(quiero.map((p) => p.n + '.pack'));
      if (quiero.every((p) => have.has(p.n + '.pack'))) for (const n of [...have]) if (!valen.has(n)) { J.remove(n.replace(/\.pack$/, '')); have.delete(n); }
    } finally { bajando = false; }
  }

  // ---------- Cómo van ----------
  const iso = S.iso, antes = (d) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - 1); return iso(x); };
  const pcR = () => (S.estado && S.estado.retos) || null, dias = () => ((pcR() || {}).quiz || {}).dias || {};
  function racha() { const d = dias(), h = iso(); let n = 0; let x = h in d ? h : antes(h); while (d[x]) { n++; x = antes(x); } return n; }
  // Suma a la copia del estado del PC lo terminado aquí (RelSobres lo repite sobre lo nuevo que mande el PC).
  function suma(p, ev) {
    const R = p.retos || (p.retos = {});
    if (ev.tipo === 'quiz') {
      const q = R.quiz || (R.quiz = { dias: {}, best: 0, hoy: null }); if (ev.dia in q.dias) return;
      q.dias[ev.dia] = ev.won ? 1 : 0; q.hoy = { date: ev.dia, guesses: ev.guesses, won: ev.won }; if (ev.won) p.extra++;
    } else if (ev.tipo === 'bingo') window.RelBingo.suma(p, R, ev);
    else if (ev.tipo === 'hl') {
      const h = R.hl || (R.hl = { best: 0, prize: '' }); h.best = Math.max(h.best, ev.racha);
      if (ev.premio && h.prize < ev.dia) { h.prize = ev.dia; p.extra++; }
    }
  }
  const nuevoId = (t) => t + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const delDia = () => (datos && datos.dias.find((x) => x.d === iso())) || null;
  const hlJuegos = () => (datos ? datos.hl.filter((e) => img(e.i)) : []);

  // ---------- En «Hoy» ----------
  function hoyHtml() {
    if (!pcR()) return '';
    const bingo = window.RelBingo.tarjeta(); if (!datos) return bingo ? `<h2>Retos de hoy</h2><div class="retos">${bingo}</div>` : '';
    const q = delDia(), h = iso(), d = dias(), hl = hlJuegos(), out = [];
    if (q && (img(q.i) || h in d)) {
      const r = racha(), medias = D.hoy && D.hoy.dia === h && D.hoy.guesses.length;
      const txt = h in d ? (d[h] ? (r > 1 ? `Racha de ${r} días` : 'Acertada') : 'Mañana, otra') : medias ? `Intento ${medias + 1} de ${INTENTOS}` : r ? `Racha de ${r} ${r === 1 ? 'día' : 'días'}` : 'Seis intentos';
      out.push(`<button class="reto" data-r="quiz"><span class="reto-im" id="reto-q"></span><span class="reto-t"><b>Adivina la carátula</b><small>${txt}</small></span>${h in d ? (d[h] ? '<i class="ok" aria-label="Hecho">✓</i>' : '<i class="no" aria-label="Fallado">✕</i>') : `<em>${medias ? 'Seguir' : 'Jugar'}</em>`}</button>`);
    }
    if (bingo) out.push(bingo);
    if (hl.length >= 20) {
      const e = pcR().hl || { best: 0, prize: '' }, dado = e.prize === h, n = [...h].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7), par = [hl[n % hl.length], hl[(n + 7) % hl.length]];
      out.push(`<button class="reto" data-r="hl"><span class="reto-im dos">${par.map((x) => `<img src="${img(x.i)}" alt="">`).join('')}</span><span class="reto-t"><b>Higher or Lower</b><small>${dado ? 'Sobre de hoy ganado' : e.best ? `Tu mejor racha: ${e.best}` : 'Diez seguidas, un sobre'}</small></span>${dado ? '<i class="ok" aria-label="Hecho">✓</i>' : '<em>Jugar</em>'}</button>`);
    }
    return out.length ? `<h2>Retos de hoy</h2><div class="retos">${out.join('')}</div>` : '';
  }
  function hoyPinta(el) {
    el.querySelectorAll('.reto').forEach((b) => (b.onclick = () => { U.vibra(8); ({ quiz: verQuiz, hl: verHl, bingo: window.RelBingo.ver })[b.dataset.r](); }));
    window.RelBingo.pintaTarjeta(el);
    const c = el.querySelector('#reto-q'), q = delDia();
    if (c && q) arte(c, q, iso() in dias() ? -1 : 0, 'pix'); // en pequeño siempre pixelada: no chiva cuál toca
  }

  // ---------- La carátula con su efecto (paintArt de quiz.js) ----------
  const fotos = new Map();
  const foto = (src) => { if (!fotos.has(src)) { if (fotos.size > 6) fotos.clear(); fotos.set(src, new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; })); } return fotos.get(src); };
  let ancla = null;
  function buscaAncla(im) {
    let mejor = { x: 0.5, y: 0.5 }, bs = -1;
    try {
      const W = 48, H = Math.max(8, Math.round(48 * im.naturalHeight / im.naturalWidth)), c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
      for (let i = 0; i < 49; i++) { // el trozo con más color y dibujo, no un fondo liso
        const cx = 0.2 + (i % 7) * 0.1, cy = 0.2 + Math.floor(i / 7) * 0.1, px = Math.round(cx * W), py = Math.round(cy * H);
        let s = 0, sq = 0, sat = 0, n = 0;
        for (let yy = Math.max(0, py - 4); yy < Math.min(H, py + 4); yy++) for (let xx = Math.max(0, px - 4); xx < Math.min(W, px + 4); xx++) {
          const o = (yy * W + xx) * 4, v = d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11; s += v; sq += v * v; n++;
          sat += Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]);
        }
        const p = (sat / n) * 1.6 + Math.min(60, Math.sqrt(Math.max(0, sq / n - (s / n) ** 2))); if (p > bs) { bs = p; mejor = { x: cx, y: cy }; }
      }
    } catch (e) { /* sin leer píxeles: el centro */ }
    return mejor;
  }
  async function arte(caja, q, s, modo) {
    const src = img(q.i), im = src && await foto(src); if (!caja.isConnected) return;
    if (!im) { caja.innerHTML = ''; return; }
    const ar = im.naturalWidth / im.naturalHeight, m = modo || q.m; caja.style.setProperty('--ar', ar);
    if (s < 0) { caja.innerHTML = `<img src="${src}" alt="">`; return; }
    if (m === 'pix') {
      const c = document.createElement('canvas'), n = PIX[s]; c.width = n; c.height = Math.max(1, Math.round(n / ar));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); caja.replaceChildren(c); return;
    }
    if (m === 'zoom') {
      if (!ancla || ancla.src !== src) ancla = { src, ...buscaAncla(im) };
      const f = ZOOM[s], k = 1 / f, cx = Math.min(1 - f / 2, Math.max(f / 2, ancla.x)), cy = Math.min(1 - f / 2, Math.max(f / 2, ancla.y));
      caja.innerHTML = `<img src="${src}" alt="" style="transform-origin:0 0;transform:translate(${(-(cx - f / 2) * k * 100).toFixed(3)}%,${(-(cy - f / 2) * k * 100).toFixed(3)}%) scale(${k.toFixed(4)})">`; return;
    }
    caja.innerHTML = `<img src="${src}" alt="" style="filter:blur(${(BLUR[s] * (caja.clientWidth || 300)).toFixed(1)}px);transform:scale(1.12)">`;
  }

  // ---------- Adivina la carátula ----------
  let G = null;
  function titulos() { if (!tit) tit = datos.titulos.map(([t, p, s]) => ({ t, p, s, n: norm(t), k: clave(t) })); return tit; }
  function sugiere(q) {
    const w = norm(q).trim(); if (w.length < 2) return [];
    const ps = w.split(/\s+/), nota = (t) => (t.n === w ? -1 : t.n.startsWith(w) ? 0 : t.n.split(/[\s:-]+/).some((x) => x.startsWith(ps[0])) ? 1 : 2);
    return titulos().filter((t) => ps.every((x) => t.n.includes(x))).map((t, i) => [t, nota(t), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).slice(0, 4).map((x) => x[0]);
  }
  const NO = new Set(['the', 'of', 'and', 'a', 'legend', 'super', 'new', 'game', 'games', 'adventure', 'adventures', 'world', 'series']);
  function mismaSaga(k) {
    const q = G.q, t = k && titulos().find((x) => x.k === k); if (!t || !q.s) return false;
    if (t.s === q.s) return true;
    const ps = clave(q.sw).split(' ').filter((w) => w.length >= 3 && !NO.has(w)), hay = new Set(k.split(' '));
    return ps.length > 0 && ps.every((w) => hay.has(w));
  }
  function verQuiz() {
    const q = delDia(), h = iso(); if (!q) return;
    const ya = dias()[h] !== undefined, e = (pcR().quiz || {}).hoy;
    G = { q, dia: h, guesses: ya ? (e && e.date === h ? e.guesses.slice() : []) : D.hoy && D.hoy.dia === h ? D.hoy.guesses : [], fin: ya, won: !!dias()[h] };
    U.pon('quiz'); U.pintaBarra(); pintaQuiz();
  }
  const barras = () => Array.from({ length: INTENTOS }, (_, i) => `<i class="${i < G.guesses.length ? (G.fin && G.won && i === G.guesses.length - 1 ? 'ok' : G.guesses[i] && mismaSaga(G.guesses[i]) ? 'saga' : 'mal') : ''}"></i>`).join('');
  const ORD = ['', 'la primera', 'la segunda', 'la tercera', 'la cuarta', 'la quinta', 'la sexta'];
  function pintaQuiz() {
    if (U.pantalla() !== 'quiz' || !G) return;
    const { q } = G, n = G.guesses.length;
    if (G.fin) {
      const r = racha(), nueva = G.recien && G.won;
      app.innerHTML = `<div class="juego"><div class="juego-top"><button class="cerrar" id="cerrar" aria-label="Volver">‹</button><b>Adivina la carátula</b></div><div class="qm-fin">
        <div class="qm-marco"><div class="qm-arte" id="arte"></div></div><h1>${esc(q.t)}</h1><p>${G.won ? (n ? 'A ' + ORD[n] : 'Acertada') + (r > 1 ? ` · racha de ${r} días` : '') : 'Esta vez no ha podido ser'}</p>
        <div class="qm-barras corta">${barras()}</div>${nueva ? `<div class="premio"><div class="mini">${U.sobreHtml(S.estado.packs + 1)}</div><div><b>+1 sobre</b><span>Por acertar el reto de hoy</span></div></div>` : '<p class="dim">Mañana, un reto nuevo.</p>'}</div>
        <button class="btn" id="sigue">${nueva ? 'Abrir el sobre' : 'Volver'}</button></div>`;
      $('#sigue').onclick = () => { sal(); if (nueva) U.verSobre(); else U.verHoy(); };
    } else {
      const fallos = G.guesses.filter(Boolean).slice(-3).map((k) => { const t = titulos().find((x) => x.k === k), sg = mismaSaga(k); return `<span class="${sg ? 'saga' : ''}">${sg ? '≈' : '✕'} ${esc(t ? t.t : k)}${sg ? ' · misma saga' : ''}</span>`; }).join('');
      app.innerHTML = `<div class="juego"><div class="juego-top"><button class="cerrar" id="cerrar" aria-label="Volver">‹</button><b>Adivina la carátula</b><small>${n + 1} de ${INTENTOS}</small></div>
        <div class="qm-marco"><div class="qm-arte" id="arte"></div></div><div class="qm-barras">${barras()}</div>
        ${n ? `<div class="qm-pistas">${q.pistas.slice(0, n).map(([k, v]) => `<span><small>${esc(k)}</small>${esc(v)}</span>`).join('')}</div>` : ''}${fallos ? `<div class="qm-fallos">${fallos}</div>` : ''}
        <div class="qm-abajo"><div id="sug"></div><input id="resp" type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="Escribe el nombre del juego"><button class="link" id="paso">Pasar este intento</button></div></div>`;
      const inp = $('#resp'), sg = $('#sug');
      inp.oninput = () => {
        const l = sugiere(inp.value);
        sg.innerHTML = l.map((t, i) => `<button data-i="${i}"><b>${esc(t.t)}</b><small>${esc(t.p)}</small></button>`).join('') || (inp.value.trim().length > 1 ? '<p>Ningún juego se llama así</p>' : '');
        sg.querySelectorAll('button').forEach((b) => (b.onclick = () => responde(l[+b.dataset.i])));
      };
      // Con el teclado abierto queda poco alto: lo que se encoge es la carátula.
      inp.onfocus = () => app.querySelector('.juego').classList.add('escribe');
      inp.onblur = () => setTimeout(() => { const j = app.querySelector('.juego'); if (j && document.activeElement !== inp) j.classList.remove('escribe'); }, 150);
      $('#paso').onclick = () => responde(null);
    }
    $('#cerrar').onclick = () => { sal(); U.verHoy(); };
    arte($('#arte'), q, G.fin ? -1 : Math.min(INTENTOS - 1, n));
  }
  function responde(t) {
    if (!G || G.fin) return;
    if (t && G.guesses.includes(t.k)) return U.aviso('Ese ya lo has dicho');
    if (G.dia !== iso()) { D.hoy = null; guarda(); U.aviso('Ha empezado otro día: hay reto nuevo'); return verQuiz(); }
    const seguia = document.activeElement === $('#resp');
    G.guesses.push(t ? t.k : ''); const ok = !!t && t.k === G.q.k;
    U.vibra(ok ? 70 : 25);
    if (ok || G.guesses.length >= INTENTOS) {
      G.fin = true; G.won = ok; G.recien = true; D.hoy = null; guarda();
      S.apunta({ tipo: 'quiz', id: 'q-' + G.dia, at: Date.now(), dia: G.dia, guesses: G.guesses.slice(), won: ok });
      U.alDia();
    } else { D.hoy = { dia: G.dia, guesses: G.guesses }; guarda(); if (t && mismaSaga(t.k)) U.aviso('¡Caliente! Es de la misma saga'); }
    pintaQuiz(); if (seguia && !G.fin) $('#resp').focus();
  }

  // ---------- Higher or Lower ----------
  let H = null, recientes = [], reloj = 0;
  const azar = (l) => l[Math.floor(Math.random() * l.length)], val = (e, c) => e.v[c][0];
  function siguiente(izq) {
    const l = hlJuegos(), no = new Set([izq.id, ...recientes.slice(-30)]);
    for (let i = 0; i < 400; i++) {
      const e = azar(l); if (e.id === izq.id || (i < 300 && no.has(e.id))) continue;
      const cs = Object.keys(CATS).filter((c) => e.v[c] && izq.v[c] && (c === 'anyo' || val(e, c) !== val(izq, c))); if (cs.length) return { der: e, cat: azar(cs) };
    }
    return null;
  }
  function verHl() {
    clearTimeout(reloj); const izq = azar(hlJuegos()), n = siguiente(izq); if (!n) return;
    recientes.push(izq.id, n.der.id); H = { izq, ...n, racha: 0, est: 'pide', antes: (pcR().hl || {}).best || 0 };
    U.pon('hl'); U.pintaBarra(); pintaHl();
  }
  function lado(e, cls, dentro) {
    const s = img(e.i);
    return `<section class="hm ${cls}"><div class="hm-bg" style="background-image:url('${s}')"></div><img src="${s}" alt=""><h2>${esc(e.t)}</h2><div class="hm-p">${esc(e.p)}</div>${dentro}</section>`;
  }
  function pintaHl(cuenta) {
    if (U.pantalla() !== 'hl' || !H) return;
    const [nombre, dijo, mas, menos, fmt] = CATS[H.cat], cifra = (e, x = '') => `<div class="hm-n${x}">${esc(fmt(val(e, H.cat)))}</div><small>${esc(e.v[H.cat][1])}</small>`;
    const pide = H.est === 'pide', mal = H.est === 'mal';
    const abajo = pide ? `<small>${esc(dijo)}…</small><div class="hm-btns"><button class="btn" data-d="1">↑ ${esc(mas)}</button><button class="btn osc" data-d="-1">↓ ${esc(menos)}</button></div>` : cifra(H.der, mal ? ' bad' : ' ok');
    const e = pcR().hl || {}, dado = e.prize === iso();
    const pie = mal ? `<div class="hm-fin"><div><b>${H.racha}</b><small>racha</small></div><div><b>${e.best || 0}</b><small>la mejor</small></div><button class="btn" id="otra">Otra</button></div>` : H.premio ? '<div class="hm-fin"><p><b>¡10 seguidas!</b> Has ganado un sobre</p></div>' : '';
    app.innerHTML = `<div class="hl-m${pie ? ' conpie' : ''}">${lado(H.izq, 'a', cifra(H.izq))}${lado(H.der, 'b', abajo)}<div class="hm-vs ${pide ? '' : mal ? 'bad' : 'ok'}">${pide ? 'VS' : mal ? '✕' : '✓'}</div>
      <div class="hm-top"><button class="cerrar" id="cerrar" aria-label="Volver">‹</button><span>${esc(nombre)}</span></div><div class="hm-racha">Racha ${H.racha}</div>${pie}</div>`;
    $('#cerrar').onclick = () => { sal(); U.verHoy(); };
    app.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => di(+b.dataset.d)));
    if ($('#otra')) $('#otra').onclick = verHl;
    if (cuenta && !matchMedia('(prefers-reduced-motion: reduce)').matches) { // la cifra sube, como en el PC
      const c = app.querySelector('.b .hm-n'), fin = val(H.der, H.cat), ini = H.cat === 'anyo' ? fin - 25 : 0, t0 = performance.now(), ent = Number.isInteger(fin);
      const paso = (t) => { if (!c.isConnected) return; const k = Math.min(1, (t - t0) / 700), v = ini + (fin - ini) * (1 - (1 - k) ** 3); c.textContent = fmt(k === 1 ? fin : ent ? Math.round(v) : H.cat === 'ventas' ? Math.round(v * 100) / 100 : Math.round(v * 2) / 2); if (k < 1) requestAnimationFrame(paso); };
      requestAnimationFrame(paso);
    }
  }
  function di(d) {
    if (!H || H.est !== 'pide') return;
    const a = val(H.izq, H.cat), b = val(H.der, H.cat), ok = a === b || (d > 0 ? b > a : b < a), hl = pcR().hl || {};
    H.est = ok ? 'bien' : 'mal'; U.vibra(ok ? 12 : 80);
    if (ok) {
      H.racha++; H.premio = H.racha === PREMIO && (hl.prize || '') < iso();
      if (H.premio) { S.apunta({ tipo: 'hl', id: 'h-' + iso(), at: Date.now(), dia: iso(), racha: H.racha, premio: true }); U.alDia(); }
      reloj = setTimeout(() => {
        if (!H || H.est !== 'bien') return;
        const n = siguiente(H.der); if (!n) return;
        recientes.push(n.der.id); H = { ...H, izq: H.der, ...n, est: 'pide', premio: false }; pintaHl();
      }, H.premio ? 2600 : 1500);
    } else record();
    pintaHl(true);
  }
  // Solo se le cuenta al PC si has batido tu racha.
  function record() { if (H && H.racha > ((pcR().hl || {}).best || 0)) { S.apunta({ tipo: 'hl', id: nuevoId('h'), at: Date.now(), dia: iso(), racha: H.racha, fin: true }); U.alDia(); } }

  function sal() { clearTimeout(reloj); if (H && H.est !== 'mal') record(); H = null; G = null; }
  function inicia(u) { U = u; ({ $, esc, app } = u); lee(); }
  window.RelRetos = { inicia, suma, pon, baja, hoyHtml, hoyPinta, sal, get rama() { return D.rama; } };
})();
