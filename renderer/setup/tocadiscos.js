// relicario 3.13.1 — El tocadiscos de tu setup: eliges una de tus canciones de Música y gira su disco, de vinilo negro con la carátula en la galleta.
//  · Sigue siempre lo que suena en relicario (window.Music): si cambia la canción, cambia el disco; la aguja avanza con ella.
//  · Lo que eliges desde aquí va a la cola de siempre, así que sigue sonando al salir del cuarto.
//  · 4.13.0: cada disco viene en su funda, con la carátula y una banda de papel con el nombre: sale de ella, se posa, y la aguja cae con su chasquido.
//    A se lo salta. Al pasar sola de canción va más deprisa y sin acercarse. Y el aparato se puede elegir de otro color.
//  · El modelo es un Philips GF-623 (3.13.1: sin sus altavoces; hay unos aparte). Autor en consolas3d/CREDITOS.md.
import * as T from '../vendor/three/three.module.min.js';
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, V3 = (x, y, z) => new T.Vector3(x, y, z);
const quieto = () => document.documentElement.classList.contains('reduce-motion'), Mu = () => window.Music, MP = () => window.MusicaPantalla;

// Medidas del modelo, en metros. eje: centro del plato; piv: donde gira el brazo; R: radio del disco, en mm; funda: dónde se apoya la carátula.
const D = { esc: 1000, eje: [-0.09, -0.015], piv: [0.069, 0.082, -0.1], R: 140, funda: { x: -10, y: 10, z: -168, lado: 288, inc: -0.2 } };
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
const N = 1024, GAL = 0.35, NG = 768; // GAL: lo que ocupa la galleta (la etiqueta del centro) del radio del disco, como en un LP
// El vinilo, igual para todos: negro, con surcos apretados, los silencios entre canciones y la salida lisa junto a la galleta. Una textura es el color y otra el brillo.
const SIL = [0.8, 0.665, 0.52]; let vinilo = null;
function texVinilo() {
  if (vinilo) return vinilo; const m = N / 2, c = lienzo(N, N), b = lienzo(N, N), x = c.getContext('2d'), y = b.getContext('2d'); let s = 7; const az = () => (s = (s * 16807) % 2147483647) / 2147483647, aro = (g, r, a, w, col = '255,255,255') => { g.beginPath(); g.arc(m, m, r, 0, 6.2832); g.lineWidth = w; g.strokeStyle = `rgba(${col},${a})`; g.stroke(); };
  x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, N, N); const g = y.createConicGradient(0.62, m, m); for (const [p, a] of [[0, 0.02], [0.06, 0.05], [0.115, 0.34], [0.135, 0.42], [0.155, 0.34], [0.21, 0.05], [0.3, 0.02], [0.56, 0.04], [0.615, 0.26], [0.635, 0.33], [0.655, 0.26], [0.71, 0.04], [1, 0.02]]) g.addColorStop(p, `rgba(255,255,255,${a})`);
  y.beginPath(); y.arc(m, m, m * 0.992, 0, 6.2832); y.arc(m, m, m * GAL, 0, 6.2832, true); y.fillStyle = g; y.fill(); y.globalCompositeOperation = 'destination-out'; let tono = 0.5;
  for (let r = m * 0.965; r > m * 0.415; r -= 1.5) { const liso = SIL.some((q) => Math.abs(r - q * m) < 3.2); tono = lim(tono + (az() - 0.5) * 0.3, 0.1, 0.9); aro(x, r, liso ? 0.01 : 0.02 + az() * 0.05, 1); aro(y, r, liso ? 0.72 : tono * 0.42 + az() * 0.3, 1.5, '0,0,0'); }
  for (let r = m * 0.41; r > m * GAL; r -= 1.5) aro(y, r, 0.6, 1.5, '0,0,0'); y.globalCompositeOperation = 'source-over'; aro(y, m * 0.988, 0.16, 2); aro(y, m * 0.38, 0.1, 1.2); aro(y, m * 0.4, 0.07, 1);
  const t = [c, b].map((k) => { const q = new T.CanvasTexture(k); q.colorSpace = T.SRGBColorSpace; q.anisotropy = 8; return q; }); return (vinilo = { color: t[0], brillo: t[1] });
}
// La galleta: papel redondo con la carátula y el agujero del eje. Sin carátula, crema con el nombre, como las de siempre.
function pintaGalleta(c, im, q) {
  const x = c.getContext('2d'), m = NG / 2; x.clearRect(0, 0, NG, NG); x.imageSmoothingQuality = 'high'; const circ = (r) => { x.beginPath(); x.arc(m, m, r, 0, 6.2832); }; x.save(); circ(m * 0.995); x.clip();
  if (im) { const k = NG / Math.min(im.width, im.height), w = im.width * k, h = im.height * k; x.drawImage(im, m - w / 2, im.height > im.width ? (NG - h) * 0.35 : m - h / 2, w, h); } else {
    x.fillStyle = '#e9e1cf'; x.fillRect(0, 0, NG, NG); x.fillStyle = '#1c1a18'; x.textAlign = 'center'; x.font = '700 58px Manrope, sans-serif'; x.fillText((q.g || q.t).slice(0, 24), m, m * 0.62, m * 1.4); x.font = '500 42px Manrope, sans-serif'; if (q.g) x.fillText(q.t.slice(0, 30), m, m * 1.42, m * 1.4); x.font = '500 30px Manrope, sans-serif'; x.fillText('33⅓', m * 0.42, m * 1.03);
  }
  x.restore(); x.lineWidth = 3; circ(m * 0.985); x.strokeStyle = 'rgba(0,0,0,.35)'; x.stroke(); x.lineWidth = 5; circ(m * 0.29); x.strokeStyle = 'rgba(0,0,0,.13)'; x.stroke(); x.lineWidth = 2; circ(m * 0.297); x.strokeStyle = 'rgba(255,255,255,.16)'; x.stroke(); circ(m * 0.062); x.fillStyle = '#08080a'; x.fill();
}

// La funda, cuadrada como la de un LP: la carátula entera y, en lo que sobra, una banda de papel con el nombre (el «obi» de los vinilos japoneses). Sin carátula, de papel.
function pintaFunda(im, q) {
  const c = lienzo(N, N), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#d8d1c1'; x.fillRect(0, 0, N, N); let b = N, alta = false;
  if (im) {
    const k = N / Math.max(im.width, im.height), w = im.width * k, h = im.height * k; alta = h >= w; b = N - Math.min(w, h); x.drawImage(im, alta ? b : 0, alta ? 0 : b, w, h); if (b < 40) return c;
    const g = alta ? x.createLinearGradient(b, 0, b + 16, 0) : x.createLinearGradient(0, b, 0, b + 16); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(alta ? b : 0, alta ? 0 : b, alta ? 16 : N, alta ? N : 16); // la banda va por encima y deja su sombra
  }
  if (alta) { x.translate(b / 2, N / 2); x.rotate(-Math.PI / 2); } else x.translate(N / 2, b / 2); x.fillStyle = '#26231f'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const t = (q.g || q.t).toUpperCase(), E = 0.22; let p = Math.min(60, b * 0.45); do { x.font = `400 ${p}px "Josefin Sans", Manrope, sans-serif`; x.letterSpacing = p * E + 'px'; } while (x.measureText(t).width > N - 150 && (p -= 2) > 22); x.fillText(t, p * E / 2, p * 0.05, N - 90); return c;
}

// ---------- El color del aparato ----------
// b: la caja; t: la tapa de arriba. El primero es como viene el modelo. Se guarda por su número: los nuevos, al final.
const PINTURAS = [['Rojo y negro'], ['Negro', '#1d1d20'], ['Crema', '#e2d6bd', '#ddd2ba'], ['Naranja', '#cf5a16', '#d8671f'], ['Mostaza', '#bd8415', '#c48d20'], ['Verde salvia', '#7f9c84', '#8aa68f'], ['Azul', '#254a78', '#2d5486'], ['Rosa', '#d08f98', '#d79ba3']];
export const COLORES = PINTURAS.map((p) => p[0]), MUESTRAS = PINTURAS.map((p) => p[1] || '#c12b00');
const pintados = new Map(); // color -> textura, para todos los tocadiscos
function pintura(cuerpo, v) {
  const de = cuerpo.material.map; if (!v || !PINTURAS[v]) return de; if (pintados.has(v)) return pintados.get(v);
  const im = de.image, W = im.width, H = im.height, c = lienzo(W, H), x = c.getContext('2d', { willReadFrequently: true }), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), [, b, t] = PINTURAS[v], cb = rgb(b), ct = t && rgb(t);
  // Qué trozos del dibujo son la tapa: los de las caras de arriba del cuerpo, a la altura de la tapa.
  const g = cuerpo.geometry, P = g.attributes.position, U = g.attributes.uv, I = g.index; x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = 2; if (ct) for (let i = 0; i < I.count; i += 3) { const n = [0, 1, 2].map((k) => I.getX(i + k)); if (n.some((k) => P.getY(k) < 0.1 || P.getY(k) > 0.12)) continue; x.beginPath(); n.forEach((k, j) => x[j ? 'lineTo' : 'moveTo'](U.getX(k) * W, U.getY(k) * H)); x.closePath(); x.fill(); x.stroke(); }
  const tapa = x.getImageData(0, 0, W, H).data; x.drawImage(im, 0, 0); const D2 = x.getImageData(0, 0, W, H), d = D2.data;
  // La tapa es gris oscuro y lisa, y sus rótulos y ranuras se quedan. Se pinta solo el trozo seguido más grande: las tiras de los mandos tienen casi el mismo gris y saldrían a manchas.
  const zona = new Uint16Array(W * H), pila = []; let n = 0, mayor = 0, tam = 0; const lisa = (j) => !zona[j] && tapa[j * 4 + 3] > 127 && d[j * 4] > 36 && d[j * 4] < 78;
  if (ct) for (let i = 0; i < zona.length && n < 65535; i++) {
    if (!lisa(i)) continue; let m = 0; zona[i] = ++n; pila.push(i);
    while (pila.length) { const j = pila.pop(), cx = j % W; m++; for (const k of [cx ? j - 1 : -1, cx < W - 1 ? j + 1 : -1, j - W, j + W]) if (k >= 0 && k < zona.length && lisa(k)) { zona[k] = n; pila.push(k); } }
    if (m > tam) { tam = m; mayor = n; }
  }
  for (let i = 0; i < d.length; i += 4) { const w = lim((d[i] - d[i + 1] - 40) / 105, 0, 1); if (w) for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * (1 - w) + cb[k] * w; else if (mayor && zona[i / 4] === mayor) { const l = 1 + (d[i] / 54 - 1) * 0.35; for (let k = 0; k < 3; k++) d[i + k] = ct[k] * l; } }
  x.putImageData(D2, 0, 0); const q = new T.CanvasTexture(c); q.flipY = false; q.colorSpace = T.SRGBColorSpace; for (const k of ['wrapS', 'wrapT', 'minFilter', 'magFilter', 'anisotropy']) q[k] = de[k]; pintados.set(v, q); return q;
}

// ---------- El aparato ----------
export async function tocadiscos(glb, color = 0) {
  await document.fonts.load('400 60px "Josefin Sans"', 'Aé').catch(() => null);
  const e = D.esc, G = new T.Group(), I = new T.Group(), s = (await glb('tocadiscos')).clone(true); I.add(s); G.add(I); s.scale.setScalar(e); s.updateMatrixWorld(true);
  const pieza = (n) => s.getObjectByName(n), plato = pieza('plato'), brazo = pieza('brazo'); s.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  let cuerpo = null; pieza('cuerpo').traverse((o) => { if (o.isMesh) cuerpo = o; }); const deFab = cuerpo.material, mCuerpo = deFab.clone(), pinta = (v) => { cuerpo.material = deFab; const t = pintura(cuerpo, v); cuerpo.material = mCuerpo; mCuerpo.map = t; sucio(); }; pinta(color);
  // Cuelga una pieza de un punto, para girarla desde ahí.
  const cuelga = (o, x, y, z) => { const a = new T.Group(), b = new T.Group(); a.position.set(x, y, z); a.add(b); s.add(a); b.add(o); o.position.set(-x, -y, -z); return [a, b]; };
  const caja = new T.Box3().setFromObject(plato), alto = caja.max.y, gira = cuelga(plato, D.eje[0], 0, D.eje[1])[0];
  // La aguja: lo más bajo de la punta del brazo. De ahí salen los ángulos para cada surco.
  const P = V3(...D.piv).multiplyScalar(e), aguja = V3(0, 1e9, 0), p = V3(0, 0, 0), pts = []; brazo.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) pts.push(p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).clone()); });
  const lej = Math.max(...pts.map((q) => Math.hypot(q.x - P.x, q.z - P.z))); for (const q of pts) if (Math.hypot(q.x - P.x, q.z - P.z) > lej * 0.86 && q.y < aguja.y) aguja.copy(q);
  const [codo, sube] = cuelga(brazo, ...D.piv), cx = D.eje[0] * e, cz = D.eje[1] * e, dc = Math.hypot(cx - P.x, cz - P.z), la = Math.hypot(aguja.x - P.x, aguja.z - P.z), rumbo = (x, z) => Math.atan2(x - P.x, z - P.z), r0 = rumbo(aguja.x, aguja.z), rc = rumbo(cx, cz);
  const surco = (r) => { const a = Math.acos(lim((dc * dc + la * la - r * r) / (2 * dc * la), -1, 1)); let d = rc - r0; d = Math.atan2(Math.sin(d), Math.cos(d)); return d - Math.sign(d) * a; }, trans = V3(Math.cos(r0), 0, -Math.sin(r0)); // girar sobre él sube la punta
  // Disco
  const yp = platoLiso(plato, caja, e), R = D.R, ld = lienzo(NG, NG), td = new T.CanvasTexture(ld); td.colorSpace = T.SRGBColorSpace; td.anisotropy = 8;
  const V = texVinilo(), cara = new T.MeshPhysicalMaterial({ map: V.color, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.7 }), canto = new T.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.35 }), geo = new T.CylinderGeometry(R, R, 2, 128);
  const vuelo = new T.Group(), dis = new T.Mesh(geo, [canto, cara, cara]), papel = new T.MeshStandardMaterial({ map: td, roughness: 0.7, transparent: true }), geoG = new T.CircleGeometry(R * GAL, 72), luzd = new T.Mesh(new T.CircleGeometry(R * 0.992, 96), new T.MeshBasicMaterial({ map: V.brillo, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.55 })); dis.castShadow = dis.receiveShadow = true;
  for (const k of [1, -1]) { const g = new T.Mesh(geoG, papel); g.rotation.x = -k * Math.PI / 2; g.position.y = k * 1.25; g.receiveShadow = true; g.renderOrder = 1; dis.add(g); } // una por cara
  luzd.rotation.x = -Math.PI / 2; luzd.position.y = 1.4; luzd.renderOrder = 2; vuelo.add(dis, luzd); vuelo.visible = false; I.add(vuelo); // el brillo no gira con el disco
  // Funda
  const F = D.funda, tf = new T.CanvasTexture(lienzo(4, 4)); let mapaF = tf; const mf = new T.MeshStandardMaterial({ map: tf, roughness: 0.42 }), mc = new T.MeshStandardMaterial({ color: 0xd9d5cc, roughness: 0.8 }), fu = new T.Group(), fm = new T.Mesh(new T.BoxGeometry(F.lado, F.lado, 5), [mc, mc, mc, mc, mf, mc]); fm.position.y = F.lado / 2; fm.castShadow = fm.receiveShadow = true; fu.add(fm); fu.visible = false; I.add(fu);
  // El atril de la funda: un listón negro con su ranura, detrás del aparato.
  const ma = new T.MeshStandardMaterial({ color: 0x17171a, roughness: 0.55 }), at = [[220, 10, 44, 5, F.z], [220, 13, 14, 16.5, F.z + 15], [220, 22, 12, 21, F.z - 16]].map(([w, h, d, y, z]) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), ma); o.position.set(F.x, y, z); o.castShadow = o.receiveShadow = true; I.add(o); return o; });
  function ponFunda(im, q) { const t = new T.CanvasTexture(pintaFunda(im, q)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; mapaF.dispose(); mf.map = mapaF = t; mf.needsUpdate = true; fu.visible = true; }

  // ---------- Lo que se mueve ----------
  // E: q lo que hay en el plato, w velocidad, a ángulo del brazo, h levantado (0–1), j la jugada { t, de, q, im, cambia }.
  // V0: lo que tarda el disco de antes en guardarse; sin disco en el plato, se empieza ahí.
  const V0 = 2.1, E = { q: null, w: 0, a: 0, h: 0, j: null, id: null, nota: null, mira: 0, trae: null, fuera: false }; const borde = surco(R - 5), dentro = surco(R * 0.4), baja = (yp + 2 - aguja.y) / la, ARR = 0.075;
  const ponBrazo = () => { codo.rotation.y = E.a; const k = lim(E.a / borde, 0, 1); sube.quaternion.setFromAxisAngle(trans, -(baja * ss(0.55, 0.95, k) + ARR * E.h)); };
  const mete = (q, im) => { pintaGalleta(ld, im, q); td.needsUpdate = true; ponFunda(im, q); if (im) im.close(); E.q = q; vuelo.visible = true; sucio(); };
  // Sitios de la funda y del disco: { p, q, e }, posición, giro y tamaño. El disco va dentro de su funda, pegado a ella, y entra y sale por la derecha.
  const pos = (x, y, z, rx = 0, ry = 0, rz = 0) => ({ p: V3(x, y, z), q: new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), e: 1 }), en = (o, s) => { o.position.copy(s.p); o.quaternion.copy(s.q); o.scale.setScalar(s.e || 1); if (o !== vuelo) return; const v = 1 - Math.abs(1 - 2 * (s.q.x * s.q.x + s.q.z * s.q.z)); cara.clearcoat = 0.35 * (1 - v) + 0.001; cara.specularIntensity = 1 - 0.85 * v; luzd.material.opacity = 0.55 - 0.2 * v; }; // de pie refleja el cuarto entero: se apaga para que siga siendo negro
  const entre = (a, b, k, sube = 0) => { const p = a.p.clone().lerp(b.p, k); p.y += Math.sin(k * Math.PI) * sube; return { p, q: a.q.clone().slerp(b.q, k), e: lerp(a.e || 1, b.e || 1, k) }; };
  const CARA = new T.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2), dentroF = (f, x) => ({ e: f.e, p: V3(x, F.lado / 2, 0).multiplyScalar(f.e).applyQuaternion(f.q).add(f.p), q: f.q.clone().multiply(CARA) }), FUERA = R * 2 + 14;
  const ATRIL = pos(F.x, F.y, F.z, F.inc), LEJOS = pos(cx - 640, 330, 330, -0.35, 0.9, 0.12), PASO = pos(cx - 60, 190, 110, -0.35, 0.2), MANO = pos(cx + 40, 92, 30, -0.42, 0.13), MANO2 = pos(cx - 40, 92, 30, -0.42, 0.05), PLATO = pos(cx, yp + 1.2, cz), ALTO = pos(cx, yp + 105, cz + 70, 0.2);
  // En un hueco de debajo del mueble no se puede subir: todo pasa por delante y la funda, en su atril, encoge lo justo para caber.
  const BAJO = { lejos: pos(cx - 640, 60, 430, -0.2, 0.9, 0.1), mano: pos(cx + 60, 8, 330, -0.26, 0.13), mano2: pos(cx + 10, 8, 330, -0.26, 0.05), llano: pos(cx, yp + 32, cz + 160, -1.4), frente: pos(cx, yp + 45, cz + 330, 0.12) }; for (const n of ['lejos', 'mano', 'mano2', 'llano']) BAJO[n].e = 0.82; let bajo = false;
  const vaSitio = (alto) => { const k = alto ? lim((alto - F.y - 8) / (F.lado * Math.cos(F.inc) + 2), 0.4, 1) : 1; if (bajo === !!alto && ATRIL.e === k) return; bajo = !!alto; ATRIL.e = k; if (!E.j) reposo(); sucio(); };
  const reposo = () => { en(vuelo, PLATO); en(fu, ATRIL); }; reposo(); ponBrazo();
  // v: a qué velocidad. Si la has pedido tú, con calma; si ha cambiado sola, más ligera; y si ya has pedido otra, corriendo.
  const empieza = (q, im, cambia, pedida) => { E.j = { v: pedida || !cambia ? 1 : 2, calma: pedida, t: cambia && !E.q ? V0 : 0, de: E.a, q, im, cambia, h: E.h, nota: E.nota }; E.id = q.id; };
  // Saltárselo: todo a su sitio y que suene ya.
  function salta() { const j = E.j; if (!j) { if (E.trae) E.prisa = true; return; } if (j.cambia && !j.puesto) { j.puesto = true; mete(j.q, j.im); j.im = null; } reposo(); E.a = borde; E.h = 0; E.w = 1; if (!j.ya) suena('aguja'); acaba(); }
  function acaba() { if (pide.cual === M && pide.q === E.j.nota) lanza(); E.j = null; sucio(); }
  const lentoYa = (j) => j.cambia && j.calma && j.v === 1;
  function anima(dt, ya) {
    if ((E.mira -= dt) <= 0 || pide.cual === M) { E.mira = 0.15; E.hay = ahora(); } const q = E.hay, lisa = ya || quieto();
    const pedida = pide.cual === M && pide.q !== E.nota; if (q && E.j && (q.id !== E.id || pedida)) E.j.v = 3.5; else if (q && !E.trae && (q.id !== E.id || pedida)) { // canción nueva, o la misma otra vez (3.16.1)
      E.nota = pide.cual === M ? pide.q : null;
      const cambia = !E.q || E.q.k !== q.k, sigue = (im) => { E.trae = null; if (E.fuera) { if (im) im.close(); return; } if (lisa || E.prisa) { E.prisa = false; if (cambia) mete(q, im); E.id = q.id; E.j = null; if (pide.cual === M) lanza(); } else empieza(q, im, cambia, pedida); };
      if (cambia) { E.trae = Promise.race([lee(q.c), new Promise((ok) => setTimeout(ok, 4000, null))]).then(sigue); } else sigue(null);
    }
    const j = E.j; let w = q && q.son && !E.trae ? 1 : 0;
    if (j) {
      const a = j.t, c = j.cambia, b = (j.t += Math.min(dt, 0.06) * j.v), lento = lentoYa(j), t1 = c ? V0 + 3.15 : 0.15, t2 = t1 + (c ? 0.75 : 0.5), fin = t2 + (c ? 0.75 : 0.35), musica = fin + (c ? 1.1 : 0.5), acabo = !c ? musica : j.calma ? musica + 1.2 : fin + 0.05, pasa = (x) => a < x && b >= x;
      E.h = lerp(j.h, 1, ss(0, 0.18, b)) * (1 - ss(t2, fin, b)); E.a = lerp(c ? lerp(j.de, 0, ss(0.15, 0.7, b)) : j.de, borde, ss(t1, t2, b)); w = 1;
      if (c && b < V0) { // el de antes sube, se mete en su funda y se van los dos
        const f = bajo ? entre(entre(entre(ATRIL, BAJO.llano, ss(0.7, 1.15, b)), BAJO.mano2, ss(1.1, 1.45, b)), BAJO.lejos, ss(1.78, V0 + 0.05, b)) : entre(entre(ATRIL, PASO, ss(1.45, 1.85, b)), LEJOS, ss(1.65, V0 + 0.05, b)); // por encima y por delante de lo que haya al lado
        const m0 = bajo ? 1.45 : 1.05, m1 = bajo ? 1.78 : 1.5, lado = dentroF(bajo ? BAJO.mano2 : ATRIL, FUERA); en(fu, f); en(vuelo, b >= m0 ? dentroF(f, FUERA * (1 - ss(m0, m1, b))) : bajo ? entre(entre(PLATO, BAJO.frente, ss(0.3, 0.75, b)), lado, ss(0.7, 1.3, b)) : entre(PLATO, lado, ss(0.35, m0, b), 90)); w = 0; if (pasa(m0)) suena('mete'); if (pasa(m1)) suena('abre');
      } else if (c && b < acabo) { // llega la funda y enseña la carátula, sale el disco, ella va al atril y él al plato
        if (!j.puesto) { j.puesto = true; dis.rotation.y = 0; mete(j.q, j.im); j.im = null; suena('abre'); }
        const x = b - V0, [lejos, m1, m2] = bajo ? [BAJO.lejos, BAJO.mano, BAJO.mano2] : [LEJOS, MANO, MANO2], g = x < 1.35 ? entre(lejos, m1, ss(0, 0.8, x), 30) : entre(m1, m2, ss(1.35, 1.95, x)), f = bajo ? entre(entre(g, BAJO.llano, ss(1.96, 2.35, x)), ATRIL, ss(2.3, 2.7, x)) : entre(g, ATRIL, ss(1.96, 2.5, x), x < 1.96 ? 0 : 50), suelto = bajo ? 2.3 : 2.02, d = dentroF(x < 1.96 ? g : m2, FUERA * ss(1.35, 1.95, x)); en(fu, f);
        en(vuelo, x < suelto ? d : bajo ? entre(entre(d, BAJO.frente, ss(suelto, 2.7, x)), PLATO, ss(2.65, 3, x)) : x < 2.6 ? entre(d, ALTO, ss(suelto, 2.6, x), 25) : entre(ALTO, PLATO, ss(2.6, 3, x))); w = x > 3.05 ? 1 : 0; if (pasa(V0 + 1.35)) suena('saca'); if (pasa(V0 + 2.44)) suena('carton'); if (pasa(V0 + 2.96)) suena('disco');
      }
      if (c) { sucio(); if (lento) E.zoom = ss(t1 - 0.1, t2 + 0.25, b) * (1 - ss(musica + 0.1, acabo, b)); }
      if (pasa(0.02) && E.a > 0.05) suena('paso'); if (pasa(fin - 0.06) && (lento || !c)) suena('aguja'); if (b >= musica && !j.ya) { j.ya = true; if (pide.cual === M && pide.q === j.nota) lanza(); } if (b >= acabo) { reposo(); acaba(); }
    } else if (q && E.q && !E.trae) { const m = Mu().time(), k = m.d ? lim(m.t / m.d, 0, 1) : 0, a = lerp(borde, dentro, k), f = lisa ? 1 : 1 - Math.exp(-dt * 6), parado = !q.son; E.a += (a - E.a) * f; E.h += ((parado ? 1 : 0) - E.h) * f; } else if (!q) { E.a *= Math.exp(-dt * 4); }
    if ((!j || !lentoYa(j)) && E.zoom) { E.zoom = E.zoom < 0.002 ? 0 : E.zoom * Math.exp(-dt * 5); sucio(); }
    ponBrazo(); E.w += (w - E.w) * (1 - Math.exp(-dt * (w ? 3.5 : 1.8))); if (!quieto()) { const g = -dt * 3.49 * E.w; gira.rotation.y += g; dis.rotation.y += g; } // 33 vueltas y un tercio
  }
  const b = new T.Box3().setFromObject(s, true); for (const o of at) b.expandByObject(o); const dx = (b.min.x + b.max.x) / 2, dz = (b.min.z + b.max.z) / 2; I.position.set(-dx, -b.min.y, -dz);
  const M = { o: G, w: b.max.x - b.min.x, h: b.max.y - b.min.y, d: b.max.z - b.min.z, anima, pinta, salta, vaSitio, vivo: () => !!(E.j || E.w > 0.003), vuela: () => !!(E.j && E.j.cambia), cerca: () => ({ k: E.zoom || 0, p: [cx + R * 0.62 - dx, yp - b.min.y, cz + R * 0.55 - dz] }), foco: [cx - dx + 90, yp - b.min.y + 40, cz - dz - 30], get E() { return E; }, tira() { E.fuera = true; if (pide.cual === M) lanza(); td.dispose(); mapaF.dispose(); geo.dispose(); geoG.dispose(); for (const o of at) o.geometry.dispose(); luzd.geometry.dispose(); luzd.material.dispose(); fm.geometry.dispose(); for (const m of [mCuerpo, cara, canto, papel, ma, mf, mc]) m.dispose(); } };
  // Lo que ya suena sale puesto, sin esperar.
  const q = (E.hay = ahora()); if (q) { mete(q, await lee(q.c)); E.id = q.id; anima(0, true); E.w = q.son ? 1 : 0; } return M;
}
// Altura del plato donde se apoya el disco: lo más alto, sin contar el eje del centro.
function platoLiso(plato, caja, e) { let y = caja.min.y; const p = V3(0, 0, 0); plato.updateWorldMatrix(true, true); plato.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); if (p.y > y && Math.hypot(p.x - D.eje[0] * e, p.z - D.eje[1] * e) > 14) y = p.y; } }); return y; }

// ---------- Elegir la canción ----------
const min = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, el = (t, c, x) => { const o = document.createElement(t); if (c) o.className = c; if (x != null) o.textContent = x; return o; };
export function panel({ B, ui, paso: tic, cierra }) {
  const P = el('div', 'su-musica'), cab = el('div', 'su-m-son'), pal = el('div', 'su-m-color'), palN = el('span'), bol = COLORES.map((n, v) => { const b = el('button'); b.type = 'button'; b.title = n; b.setAttribute('aria-label', n); b.style.background = v ? MUESTRAS[v] : `linear-gradient(135deg, #2b2b2d 50%, ${MUESTRAS[0]} 50%)`; b.onclick = () => { b.blur(); tinta(v); }; return b; }), tit = el('b'), sub = el('span'), bar = el('i'), tie = el('small'), hoja = el('div', 'su-m-lista'); bar.append(el('i')); cab.append(tit, sub, bar, tie); pal.append(...bol, palN); P.append(cab, pal, hoja); ui.append(P);
  let l = [], i = 0, M = null, sig = '', filas = []; const abc = new Intl.Collator('es', { sensitivity: 'base', numeric: true }), letra = (s) => { const c = String(s.gameName || '').normalize('NFD').charAt(0).toLowerCase(); return /[a-z]/.test(c) ? c : '#'; };
  let C = null, pedido = 0; // C: { v, pon } el color del que tienes abierto
  function tinta(v) { if (!C) return; if (v !== C.v()) C.pon(v); verTinta(); }
  function verTinta() { const v = C ? C.v() : 0; bol.forEach((b, n) => b.setAttribute('aria-pressed', n === v)); palN.textContent = COLORES[v]; }
  const esperando = () => !!(pide.q && pide.cual === M && l[i] && pide.q.l[pide.q.i].id === l[i].id); // la elegida es la que se está poniendo
  const idAhora = () => { const q = ahora(); return q && q.id; };
  function marca(ya) { filas.forEach((f, n) => f.classList.toggle('foco', n === i)); const f = filas[i]; if (f) { const y = f.offsetTop - (hoja.clientHeight - f.offsetHeight) / 2; hoja.scrollTo({ top: y, behavior: ya || quieto() ? 'auto' : 'smooth' }); } }
  function pinta() {
    filas = l.map((s, n) => { const b = el('button', 'su-m-c'), t = el('span'); b.type = 'button'; const u = s.cover || s.art; if (u) { const im = new Image(); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.src = u; im.onerror = () => im.replaceWith(el('em', '', '♪')); b.append(im); } else b.append(el('em', '', '♪')); t.append(el('b', '', s.title), el('small', '', s.gameName)); b.append(t); b.onclick = () => { b.blur(); i = n; marca(); pon(n); }; return b; });
    hoja.replaceChildren(...(filas.length ? filas : [el('p', '', 'Aquí salen tus canciones de Música. Mételas en su carpeta (Ajustes → Música) y elige una para ponerla en el plato.')])); sig = '';
  }
  function pon(n, azar) { if (!l.length) return; if (pide.q && pide.cual === M && !azar && pide.q.l[pide.q.i].id === l[n].id) { if (performance.now() - pedido > 500) M.salta(); return; } pedido = performance.now(); // pedirla otra vez se salta la espera; un doble clic no
    if (Mu().current() && Mu().current().playing) Mu().toggle(); Mu().suelta(); pide.q = { l, i: n, azar: !!azar }; pide.cual = M; sig = ''; }
  const mueve = (d) => { const n = lim(i + d, 0, l.length - 1); if (n !== i) { i = n; tic(); marca(); } };
  return {
    async abre(m, col) { M = m; C = col; verTinta(); ui.dataset.musica = '1'; const a = await MP().all().catch(() => []); if (M !== m) return; l = [...a].sort((x, y) => abc.compare(x.gameName, y.gameName) || (x.track || 999) - (y.track || 999) || abc.compare(x.title, y.title)); const id = idAhora(); i = Math.max(0, l.findIndex((s) => s.id === id || s.url === id)); pinta(); marca(true); B.hints(); },
    cierra() { if (!M) return; if (pide.cual === M) lanza(); M = C = null; delete ui.dataset.musica; },
    accion(a) {
      if (a === 'arr' || a === 'aba') mueve(a === 'aba' ? 1 : -1); else if (a === 'no') { tic(); cierra(); } else if (a === 'ok') { if (!l.length) return; if (l[i].id === idAhora() && !pide.q) alterna(); else pon(i); }
      else if (a === 'x' && l.length) { let n = Math.floor(Math.random() * l.length); if (l.length > 1 && l[n].id === idAhora()) n = (n + 1) % l.length; i = n; marca(); pon(n, true); } else if (a === 'y') alterna(); else if (a === 'real') tinta((C.v() + 1) % COLORES.length);
      else if (a === 'lt' || a === 'rt') { const d = a === 'rt' ? 1 : -1, k = l[i] && letra(l[i]); let n = i; while (l[n + d] && letra(l[n]) === k) n += d; if (d < 0) while (n > 0 && letra(l[n - 1]) === letra(l[n])) n--; if (n !== i) { i = n; tic(); marca(); } }
      else if ((a === 'lb' || a === 'rb') && l.length) { const c = Mu().queue(); if (pide.q) return; Mu().suelta(); if (c.active) { a === 'rb' ? Mu().next() : Mu().prev(); } else pon(lim(i, 0, l.length - 1)); }
    },
    rueda(d) { hoja.scrollTop += d; },
    paso() { // lo que suena, su barra y su marca en la lista
      if (!M) return; const q = ahora(), t = Mu().time(), c = Mu().current(), s = `${q ? q.id : ''}|${c && c.playing}|${filas.length}|${esperando()}`; if (s !== sig) { sig = s; tit.textContent = q ? q.t : 'Elige un disco'; sub.textContent = q ? q.g : ''; filas.forEach((f, n) => f.classList.toggle('son', !!q && (l[n].id === q.id || l[n].url === q.id))); B.hints(); }
      const hay = q && !pide.q && t.d; bar.firstChild.style.transform = `scaleX(${hay ? t.t / t.d : 0})`; const x = hay ? `${min(t.t)} / ${min(t.d)}` : ''; if (tie.textContent !== x) tie.textContent = x;
    },
    pistas() { const c = Mu().current(), so = c && c.playing; return l.length ? [['▲ ▼', 'Elegir'], ['A', esperando() ? 'Saltar' : 'Poner'], ['X', 'Aleatorio'], ['Y', so ? 'Pausa' : 'Seguir'], ['LB RB', 'Anterior y siguiente'], ['LT RT', 'Letra'], ['Select', 'Color'], ['B', 'Volver']] : [['Select', 'Color'], ['B', 'Volver']]; },
  };
  function alterna() { if (pide.q) return; Mu().suelta(); Mu().toggle(); suena('clic'); }
}
