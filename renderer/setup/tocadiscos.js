// relicario 3.13.0 — El tocadiscos de tu setup: eliges una de tus canciones de Música y su carátula es el disco que gira.
//  · Sigue siempre lo que suena en relicario (window.Music): si cambia la canción, cambia el disco; la aguja avanza con ella.
//  · Lo que eliges desde aquí va a la cola de siempre, así que sigue sonando al salir del cuarto.
//  · Dos modelos (X al moverlo): Philips GF-623 con altavoces y maleta Victrola. Autores en consolas3d/CREDITOS.md.
import * as T from '../vendor/three/three.module.min.js';
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, V3 = (x, y, z) => new T.Vector3(x, y, z);
const quieto = () => document.documentElement.classList.contains('reduce-motion'), Mu = () => window.Music, MP = () => window.MusicaPantalla;

// Medidas en las unidades de cada modelo. eje: centro del plato; piv: donde gira el brazo; R: radio del disco, en mm; funda: dónde se apoya la carátula.
const MOD = [
  { n: 'toca-altavoces', esc: 1000, eje: [-0.09, -0.015], piv: [0.069, 0.082, -0.1], R: 140, sep: 0.05, atras: 0.035, funda: { x: 6, y: 1, z: -196, w: 196, h: 226, inc: -0.13 } },
  { n: 'toca-maleta', esc: 290, eje: [-0.2, 0.056], piv: [0.305, 0.268, -0.247], R: 118, bis: [0.2, -0.41], abre: -0.52, funda: { x: -5, y: 76, z: -118, w: 292, h: 214, inc: -0.27 } },
];
// Lo que se acaba de pedir, mientras el brazo va y viene; lo pone de verdad la mesa que tienes abierta (cual).
const pide = { q: null, cual: null }; let suena = () => {}, sucio = () => {};
export const usa = (o) => { ({ suena, sucio } = o); };
function lanza() { const p = pide.q; if (!p) return; pide.q = pide.cual = null; Mu().suelta(); Mu().playQueue(p.l.map((s) => ({ title: s.title, url: s.url, sid: s.id })), p.i, { shuffle: p.azar }); }
// Lo que tiene que haber en el plato: { k: qué disco es, c: carátula, t, g, son: suena, id: canción }.
function ahora() {
  const s = pide.q && pide.q.l[pide.q.i]; if (s) return disco(s.cover || s.art, s.title, s.gameName, true, s.id);
  const c = Mu() && Mu().current(); if (!c) return null; const n = (MP() && MP().nowInfo()) || {}; return disco(n.cover, n.title || c.title, n.game, c.playing, c.sid || c.url || c.title);
}
const disco = (c, t, g, son, id) => ({ k: (g || '') + '|' + (c || t), c: c || '', t: t || '', g: g || '', son, id });

// ---------- Carátulas ----------
async function lee(u) { if (!u) return null; try { return await createImageBitmap(await (await fetch(u)).blob()); } catch (e) { return null; } }
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const N = 1024;
function pintaDisco(c, im, q) {
  const x = c.getContext('2d'), m = N / 2; x.globalAlpha = 1; x.fillStyle = '#0c0c0e'; x.fillRect(0, 0, N, N); x.imageSmoothingQuality = 'high'; const circ = (r) => { x.beginPath(); x.arc(m, m, r, 0, 6.2832); };
  if (im) { x.save(); circ(m * 0.972); x.clip(); const k = N * 0.95 / Math.min(im.width, im.height), w = im.width * k, h = im.height * k; x.drawImage(im, m - w / 2, m - h / 2, w, h); x.restore(); } else { // sin carátula: vinilo negro con su galleta
    circ(m * 0.36); x.fillStyle = '#c8502f'; x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '700 34px Manrope, sans-serif'; x.fillText((q.g || q.t).slice(0, 20), m, m - 62, m * 0.6); x.font = '500 26px Manrope, sans-serif'; x.fillText(q.g ? q.t.slice(0, 26) : '', m, m + 92, m * 0.62);
  }
  // Surcos: finos, con los silencios entre canciones algo más marcados.
  x.lineWidth = 1; for (let r = m * 0.965, i = 0; r > m * 0.4; r -= 2.6, i++) { circ(r); x.strokeStyle = i % 2 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.17)'; x.stroke(); }
  x.lineWidth = 3; for (const r of [0.83, 0.7, 0.55]) { circ(m * r); x.strokeStyle = 'rgba(0,0,0,.2)'; x.stroke(); }
  x.lineWidth = 2; circ(m * 0.385); x.strokeStyle = 'rgba(0,0,0,.3)'; x.stroke(); circ(m * 0.026); x.fillStyle = '#08080a'; x.fill();
}
// El brillo del vinilo no gira con él: es lo que hace que se note que da vueltas.
let brillo = null; function texBrillo() {
  if (brillo) return brillo; const c = lienzo(512, 512), x = c.getContext('2d'), g = x.createConicGradient(0.5, 256, 256); for (const [p, a] of [[0, 0], [0.09, 0], [0.15, 0.3], [0.21, 0], [0.59, 0], [0.65, 0.24], [0.71, 0], [1, 0]]) g.addColorStop(p, `rgba(255,255,255,${a})`);
  x.beginPath(); x.arc(256, 256, 248, 0, 6.2832); x.arc(256, 256, 14, 0, 6.2832, true); x.fillStyle = g; x.fill(); brillo = new T.CanvasTexture(c); return brillo;
}

// ---------- El aparato ----------
export async function tocadiscos(v, glb) {
  const D = MOD[v] || MOD[0], e = D.esc, G = new T.Group(), I = new T.Group(), s = (await glb(D.n)).clone(true); I.add(s); G.add(I); s.scale.setScalar(e); s.updateMatrixWorld(true);
  const pieza = (n) => s.getObjectByName(n), plato = pieza('plato'), brazo = pieza('brazo'); s.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  if (D.sep) for (const [n, k] of [['altD', 1], ['altI', -1]]) { pieza(n).position.x += k * D.sep; pieza(n).position.z -= D.atras; }
  // Cuelga una pieza de un punto, para girarla desde ahí.
  const cuelga = (o, x, y, z) => { const a = new T.Group(), b = new T.Group(); a.position.set(x, y, z); a.add(b); s.add(a); b.add(o); o.position.set(-x, -y, -z); return [a, b]; };
  const caja = new T.Box3().setFromObject(plato), alto = caja.max.y, gira = cuelga(plato, D.eje[0], 0, D.eje[1])[0]; if (D.bis) cuelga(pieza('tapa'), 0, ...D.bis)[0].rotation.x = D.abre;
  // La aguja: lo más bajo de la punta del brazo. De ahí salen los ángulos para cada surco.
  const P = V3(...D.piv).multiplyScalar(e), aguja = V3(0, 1e9, 0), p = V3(0, 0, 0), pts = []; brazo.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) pts.push(p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).clone()); });
  const lej = Math.max(...pts.map((q) => Math.hypot(q.x - P.x, q.z - P.z))); for (const q of pts) if (Math.hypot(q.x - P.x, q.z - P.z) > lej * 0.86 && q.y < aguja.y) aguja.copy(q);
  const [codo, sube] = cuelga(brazo, ...D.piv), cx = D.eje[0] * e, cz = D.eje[1] * e, dc = Math.hypot(cx - P.x, cz - P.z), la = Math.hypot(aguja.x - P.x, aguja.z - P.z), rumbo = (x, z) => Math.atan2(x - P.x, z - P.z), r0 = rumbo(aguja.x, aguja.z), rc = rumbo(cx, cz);
  const surco = (r) => { const a = Math.acos(lim((dc * dc + la * la - r * r) / (2 * dc * la), -1, 1)); let d = rc - r0; d = Math.atan2(Math.sin(d), Math.cos(d)); return d - Math.sign(d) * a; }, trans = V3(Math.cos(r0), 0, -Math.sin(r0)); // girar sobre él sube la punta
  // Disco
  const yp = platoLiso(plato, caja, D, e), R = D.R, ld = lienzo(N, N), td = new T.CanvasTexture(ld); td.colorSpace = T.SRGBColorSpace; td.anisotropy = 8;
  const cara = new T.MeshPhysicalMaterial({ map: td, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.22, envMapIntensity: 0.9 }), canto = new T.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.35 }), geo = new T.CylinderGeometry(R, R, 2, 96);
  const vuelo = new T.Group(), dis = new T.Mesh(geo, [canto, cara, cara]); dis.castShadow = dis.receiveShadow = true; const luzd = new T.Mesh(new T.CircleGeometry(R * 0.985, 64), new T.MeshBasicMaterial({ map: texBrillo(), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.5 })); luzd.rotation.x = -Math.PI / 2; luzd.position.y = 1.4; luzd.renderOrder = 2; vuelo.add(dis, luzd); vuelo.visible = false; I.add(vuelo);
  // Funda
  const F = D.funda, tf = new T.CanvasTexture(lienzo(4, 4)); let mapaF = tf; const mf = new T.MeshStandardMaterial({ map: tf, roughness: 0.5 }), mc = new T.MeshStandardMaterial({ color: 0xd9d5cc, roughness: 0.8 }), fu = new T.Group(), fm = new T.Mesh(new T.BoxGeometry(1, 1, 3), [mc, mc, mc, mc, mf, mc]); fm.position.y = 0.5; fm.castShadow = fm.receiveShadow = true; fu.add(fm); fu.position.set(F.x, F.y, F.z); fu.rotation.x = F.inc; fu.visible = false; I.add(fu);
  function ponFunda(im) { if (!im) { fu.visible = false; return; } const k = Math.min(1, N / Math.max(im.width, im.height)), c = lienzo(Math.round(im.width * k), Math.round(im.height * k)), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; mapaF.dispose(); mf.map = mapaF = t; mf.needsUpdate = true; const q = Math.min(F.w / c.width, F.h / c.height); fm.scale.set(c.width * q, c.height * q, 1); fm.position.y = c.height * q / 2; fu.visible = true; }

  // ---------- Lo que se mueve ----------
  // E: q lo que hay en el plato, w velocidad, a ángulo del brazo, h levantado (0–1), j la jugada { t, de, q, im, cambia }.
  const E = { q: null, w: 0, a: 0, h: 0, j: null, id: null, mira: 0, trae: null, fuera: false }; const borde = surco(R - 5), dentro = surco(R * 0.42), baja = (yp + 2 - aguja.y) / la, ARR = 0.075;
  const ponBrazo = () => { codo.rotation.y = E.a; const k = lim(E.a / borde, 0, 1); sube.quaternion.setFromAxisAngle(trans, -(baja * ss(0.55, 0.95, k) + ARR * E.h)); };
  const mete = (q, im) => { pintaDisco(ld, im, q); td.needsUpdate = true; ponFunda(im); if (im) im.close(); E.q = q; vuelo.visible = true; sucio(); };
  const sitioDisco = (y, x) => { vuelo.position.set(cx, yp + 1.2 + y, cz + y * 0.12); vuelo.rotation.x = x; }; sitioDisco(0, 0); ponBrazo();
  const empieza = (q, im, cambia) => { E.j = { t: cambia ? (E.q ? 0 : 0.9) : 0, de: E.a, q, im, cambia, h: E.h, nota: pide.q }; E.id = q.id; };
  function acaba() { if (pide.cual === M && pide.q === E.j.nota) lanza(); E.j = null; sucio(); }
  function anima(dt, ya) {
    if ((E.mira -= dt) <= 0 || pide.cual === M) { E.mira = 0.15; E.hay = ahora(); } const q = E.hay, lisa = ya || quieto();
    if (q && !E.trae && q.id !== E.id) { // canción nueva
      const cambia = !E.q || E.q.k !== q.k, sigue = (im) => { E.trae = null; if (E.fuera) { if (im) im.close(); return; } if (E.j && E.j.im) E.j.im.close(); if (lisa) { if (cambia) mete(q, im); E.id = q.id; E.j = null; if (pide.cual === M) lanza(); } else empieza(q, im, cambia); };
      if (cambia) { E.trae = Promise.race([lee(q.c), new Promise((ok) => setTimeout(ok, 4000, null))]).then(sigue); } else sigue(null);
    }
    const j = E.j; let w = q && q.son && !E.trae ? 1 : 0;
    if (j) { // brazo fuera, el disco sube, da la vuelta ya con la otra carátula, baja, y la aguja al borde
      const a = j.t, c = j.cambia, b = (j.t += Math.min(dt, 0.06)), t1 = c ? 1.35 : 0.15, t2 = t1 + 0.5, fin = t2 + 0.22, pasa = (x) => a < x && b >= x;
      E.h = lerp(j.h, 1, ss(0, 0.18, b)) * (1 - ss(t2, fin, b)); E.a = lerp(c ? lerp(j.de, 0, ss(0.13, 0.48, b)) : j.de, borde, ss(t1, t2, b));
      if (c) { const m = 0.92, y = 175 * ss(0.4, m, b) * (1 - ss(m, 1.42, b)), g = ss(0.45, m, b) * Math.PI / 2; if (b >= m && !j.puesto) { j.puesto = true; mete(j.q, j.im); j.im = null; } sitioDisco(y, b < m ? g : -(1 - ss(m, 1.38, b)) * Math.PI / 2); fu.rotation.y = b < m ? ss(0.5, m, b) * Math.PI / 2 : -(1 - ss(m, 1.34, b)) * Math.PI / 2; if (pasa(1.4)) suena('posa'); if (b < 1.5) sucio(); w = b > 1.42 ? 1 : 0; } else w = 1;
      if (pasa(0.02) && E.a > 0.05) suena('paso'); if (pasa(fin - 0.04)) { suena('aguja'); } if (b >= fin) { sitioDisco(0, 0); fu.rotation.y = 0; acaba(); }
    } else if (q && E.q && !E.trae) { const m = Mu().time(), k = m.d ? lim(m.t / m.d, 0, 1) : 0, a = lerp(borde, dentro, k), f = lisa ? 1 : 1 - Math.exp(-dt * 6), parado = !q.son; E.a += (a - E.a) * f; E.h += ((parado ? 1 : 0) - E.h) * f; } else if (!q) { E.a *= Math.exp(-dt * 4); }
    ponBrazo(); E.w += (w - E.w) * (1 - Math.exp(-dt * (w ? 3.5 : 1.8))); if (!quieto()) { const g = -dt * 3.49 * E.w; gira.rotation.y += g; dis.rotation.y += g; } // 33 vueltas y un tercio
  }
  const b = new T.Box3().setFromObject(s, true); b.expandByPoint(V3(cx - R, yp, cz)).expandByPoint(V3(cx, yp, cz + R)); const dx = (b.min.x + b.max.x) / 2, dz = (b.min.z + b.max.z) / 2; I.position.set(-dx, -b.min.y, -dz);
  const M = { o: G, w: b.max.x - b.min.x, h: b.max.y - b.min.y, d: b.max.z - b.min.z, anima, foco: [cx - dx + (D.sep ? 90 : 55), yp - b.min.y + 40, cz - dz - 30], get E() { return E; }, tira() { E.fuera = true; if (pide.cual === M) lanza(); td.dispose(); mapaF.dispose(); geo.dispose(); luzd.geometry.dispose(); luzd.material.dispose(); fm.geometry.dispose(); for (const m of [cara, canto, mf, mc]) m.dispose(); } };
  // Lo que ya suena sale puesto, sin esperar.
  const q = (E.hay = ahora()); if (q) { mete(q, await lee(q.c)); E.id = q.id; anima(0, true); E.w = q.son ? 1 : 0; } return M;
}
// Altura del plato donde se apoya el disco: lo más alto, sin contar el eje del centro.
function platoLiso(plato, caja, D, e) { let y = caja.min.y; const p = V3(0, 0, 0); plato.updateWorldMatrix(true, true); plato.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); if (p.y > y && Math.hypot(p.x - D.eje[0] * e, p.z - D.eje[1] * e) > 14) y = p.y; } }); return y; }

// ---------- Elegir la canción ----------
const min = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, el = (t, c, x) => { const o = document.createElement(t); if (c) o.className = c; if (x != null) o.textContent = x; return o; };
export function panel({ B, ui, paso: tic, cierra }) {
  const P = el('div', 'su-musica'), cab = el('div', 'su-m-son'), tit = el('b'), sub = el('span'), bar = el('i'), tie = el('small'), hoja = el('div', 'su-m-lista'); bar.append(el('i')); cab.append(tit, sub, bar, tie); P.append(cab, hoja); ui.append(P);
  let l = [], i = 0, M = null, sig = '', filas = []; const abc = new Intl.Collator('es', { sensitivity: 'base', numeric: true }), letra = (s) => { const c = String(s.gameName || '').normalize('NFD').charAt(0).toLowerCase(); return /[a-z]/.test(c) ? c : '#'; };
  const idAhora = () => { const q = ahora(); return q && q.id; };
  function marca(ya) { filas.forEach((f, n) => f.classList.toggle('foco', n === i)); const f = filas[i]; if (f) { const y = f.offsetTop - (hoja.clientHeight - f.offsetHeight) / 2; hoja.scrollTo({ top: y, behavior: ya || quieto() ? 'auto' : 'smooth' }); } }
  function pinta() {
    filas = l.map((s, n) => { const b = el('button', 'su-m-c'), t = el('span'); b.type = 'button'; const u = s.cover || s.art; if (u) { const im = new Image(); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.src = u; im.onerror = () => im.replaceWith(el('em', '', '♪')); b.append(im); } else b.append(el('em', '', '♪')); t.append(el('b', '', s.title), el('small', '', s.gameName)); b.append(t); b.onclick = () => { b.blur(); i = n; marca(); pon(n); }; return b; });
    hoja.replaceChildren(...(filas.length ? filas : [el('p', '', 'Aquí salen tus canciones de Música. Mételas en su carpeta (Ajustes → Música) y elige una para ponerla en el plato.')])); sig = '';
  }
  function pon(n, azar) { if (!l.length) return; if (Mu().current() && Mu().current().playing) Mu().toggle(); Mu().suelta(); pide.q = { l, i: n, azar: !!azar }; pide.cual = M; sig = ''; }
  const mueve = (d) => { const n = lim(i + d, 0, l.length - 1); if (n !== i) { i = n; tic(); marca(); } };
  return {
    async abre(m) { M = m; ui.dataset.musica = '1'; const a = await MP().all().catch(() => []); if (M !== m) return; l = [...a].sort((x, y) => abc.compare(x.gameName, y.gameName) || (x.track || 999) - (y.track || 999) || abc.compare(x.title, y.title)); const id = idAhora(); i = Math.max(0, l.findIndex((s) => s.id === id || s.url === id)); pinta(); marca(true); B.hints(); },
    cierra() { if (!M) return; if (pide.cual === M) lanza(); M = null; delete ui.dataset.musica; },
    accion(a) {
      if (a === 'arr' || a === 'aba') mueve(a === 'aba' ? 1 : -1); else if (a === 'no') { tic(); cierra(); } else if (a === 'ok') { if (!l.length) return; if (l[i].id === idAhora() && !pide.q) alterna(); else pon(i); }
      else if (a === 'x' && l.length) { let n = Math.floor(Math.random() * l.length); if (l.length > 1 && l[n].id === idAhora()) n = (n + 1) % l.length; i = n; marca(); pon(n, true); } else if (a === 'y') alterna();
      else if (a === 'lt' || a === 'rt') { const d = a === 'rt' ? 1 : -1, k = l[i] && letra(l[i]); let n = i; while (l[n + d] && letra(l[n]) === k) n += d; if (d < 0) while (n > 0 && letra(l[n - 1]) === letra(l[n])) n--; if (n !== i) { i = n; tic(); marca(); } }
      else if ((a === 'lb' || a === 'rb') && l.length) { const c = Mu().queue(); if (pide.q) return; Mu().suelta(); if (c.active) { a === 'rb' ? Mu().next() : Mu().prev(); } else pon(lim(i, 0, l.length - 1)); }
    },
    rueda(d) { hoja.scrollTop += d; },
    paso() { // lo que suena, su barra y su marca en la lista
      if (!M) return; const q = ahora(), t = Mu().time(), c = Mu().current(), s = `${q ? q.id : ''}|${c && c.playing}|${filas.length}`; if (s !== sig) { sig = s; tit.textContent = q ? q.t : 'Elige un disco'; sub.textContent = q ? q.g : ''; filas.forEach((f, n) => f.classList.toggle('son', !!q && (l[n].id === q.id || l[n].url === q.id))); B.hints(); }
      const hay = q && !pide.q && t.d; bar.firstChild.style.transform = `scaleX(${hay ? t.t / t.d : 0})`; const x = hay ? `${min(t.t)} / ${min(t.d)}` : ''; if (tie.textContent !== x) tie.textContent = x;
    },
    pistas() { const c = Mu().current(), so = c && c.playing; return l.length ? [['▲ ▼', 'Elegir'], ['A', 'Poner'], ['X', 'Aleatorio'], ['Y', so ? 'Pausa' : 'Seguir'], ['LB RB', 'Anterior y siguiente'], ['LT RT', 'Letra'], ['B', 'Volver']] : [['B', 'Volver']]; },
  };
  function alterna() { if (pide.q) return; Mu().suelta(); Mu().toggle(); suena('clic'); }
}
