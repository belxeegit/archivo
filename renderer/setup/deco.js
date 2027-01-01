// relicario 3.8.0 — Decorar el setup: coger cosas de la bandeja, moverlas por el mueble, la tele, las baldas y la pared, girarlas, cambiarles el tamaño y quitarlas.
import * as T from '../vendor/three/three.module.min.js';
import { CX, MX, ZT, HU, SUELO, sombra, ladoX, MADERAS, PAREDES, TIRAS, LUCES, TIEMPOS, ACABADOS, SUELOS, ALFOMBRAS, listas } from './cuarto.js';
import { catalogo, CATS, norma, dice, reloj as relojLava } from './cosas.js';
import { ejemplos } from './ejemplos.js';
import { usa as usaDiscos, panel } from './tocadiscos.js';
import { TELES } from './teles.js';
import { VISTAS } from './ventana.js';
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), GR = Math.PI / 180, quieto = () => document.documentElement.classList.contains('reduce-motion'), TOPE = 80;

// host: la pantalla de la estantería, donde va la bandeja; mundo: el grupo del cuarto; cam: su cámara; guarda(datos): a la configuración.
export async function decora({ B, sc, mundo, r, cam, tv, ponTele, C4, suena, guardaEn, sale, avisa, estante }) {
  let { L: LISTA, de } = catalogo(B); const cosas = []; let perdidas = []; // perdidas: lo guardado que ahora no está (otro disco, carta quitada…); se conserva
  const X = { modo: 'ver', cat: 0, i: {}, sel: null, disp: 'mando', cosas, C4, t: tv, sinTecho: false, vista: null }; let aire = null, sig = 1, pila = [], nuevo = null, antes = null, raton = false, toque = null;
  // ---------- La bandeja ----------
  const ui = document.createElement('div'); ui.className = 'su'; ui.dataset.modo = 'ver'; ui.innerHTML = '<button type="button" class="su-estante"><kbd>Start</kbd>Tu estantería</button><div class="su-rotulo"></div><div class="su-bandeja"><div class="su-cats"></div><div class="su-que"></div><div class="su-fila"></div></div>';
  const $ = (n) => ui.querySelector('.su-' + n), lienzo = r.domElement, rec = () => lienzo.getBoundingClientRect(); X.ui = ui; $('estante').onclick = () => { $('estante').blur(); X.accion('st'); };
  // ---------- Superficies ----------
  const ray = new T.Raycaster(), TV = { y: 0, x0: 0, x1: 0, z0: 0, z1: 0 }, bt = new T.Box3();
  // Lo que ocupa una tele sobre el mueble y, si se le pueden dejar cosas encima, dónde. Las antenas y el asa no cuentan como sitio ocupado.
  function mideTele(t) {
    const altura = (x, z) => { ray.set(V3(x, 2000, z), V3(0, -1, 0)); const h = ray.intersectObject(t.R, true)[0]; return h ? h.point.y : 0; }; bt.setFromObject(t.R); const l = [];
    if (t.id === 'tubo' || t.techo) {
      for (let z = bt.min.z; z < bt.max.z; z += 12) l.push([z, altura(CX + 7, z)]); TV.y = Math.max(...l.map((q) => q[1])); const p = l.filter((q) => q[1] > TV.y - 9); TV.z0 = p[0][0] + 4; TV.z1 = p[p.length - 1][0] - 4; TV.x0 = bt.min.x + 34; TV.x1 = bt.max.x - 34;
      if (t.techo) { const z = (TV.z0 + TV.z1) / 2; while (TV.x0 < CX && altura(TV.x0, z) < TV.y - 9) TV.x0 += 6; while (TV.x1 > CX && altura(TV.x1, z) < TV.y - 9) TV.x1 -= 6; }
    }
    if (t.id === 'tubo' || t.plana) return; const top = t.donde.y + t.tam[1] / 2, v = V3(), b = new T.Box3(); t.R.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).y < top) b.expandByPoint(v); }); bt.min.x = b.min.x; bt.max.x = b.max.x; bt.min.z = b.min.z; bt.max.z = b.max.z;
  }
  mideTele(tv);
  const paso = (MX[1] - MX[0] - 24) / 3, FIJAS = [{ id: 'mesa', y: 0, x0: MX[0] + 6, x1: MX[1] - 6, z0: -550, z1: 258, alto: 1e4 }, { id: 'tv', y: TV.y, x0: TV.x0, x1: TV.x1, z0: TV.z0, z1: TV.z1, alto: 1e4 }, ...[0, 1, 2].map((i) => ({ id: 'h' + i, y: HU[1], x0: MX[0] + 24 + i * paso, x1: MX[0] + (i + 1) * paso, z0: -178, z1: 248, alto: HU[0] - HU[1] - 6 }))];
  // 4.3.0: el suelo, a los lados del mueble, para lo que va de pie (la vitrina). Sus baldas («v», su número y la altura) son sitios como los demás.
  const FS = { id: 'suelo', y: SUELO, x0: -1950, x1: 2130, z0: ZT + 18, z1: 262, alto: 1e4 }, BORDES = [MX[0] - 14, MX[1] + 14], vits = () => cosas.filter((c) => c.def.suelo && c.M), carga = (c) => !!(c.def.balda || c.def.suelo || (c.M && c.M.estantes)), // carga: puede llevar cosas encima
     sitios = (c) => (c.def.suelo ? [FS] : sups().filter((s) => s !== FS)), casaDe = (c) => sup(c.s) || (c.def.suelo ? FS : FIJAS[0]);
  const sups = () => [...(X.sinTecho ? FIJAS.filter((s) => s.id !== 'tv') : FIJAS), ...cosas.filter((c) => c.def.balda && c.M).map((c) => ({ id: 'b' + c.id, y: c.y + 13, x0: c.x - c.def.balda * c.e / 2 + 3, x1: c.x + c.def.balda * c.e / 2 - 3, z0: ZT + 6, z1: ZT + 188, alto: 1e4 })), ...cosas.filter((c) => c.M && c.M.estantes).flatMap((c) => { if (c.def.lado) { const l = c.z > 0 ? 1 : -1, w = ladoX(l); return c.M.estantes.map((s, i) => { const a = [w - l * s.z0, w - l * s.z1], b = [c.x + l * s.x0, c.x + l * s.x1]; return { ...s, id: `v${c.id}-${i}`, v: c, y: c.y + s.y, x0: Math.min(...a), x1: Math.max(...a), z0: Math.min(...b), z1: Math.max(...b) }; }); } const y = c.def.pared ? c.y : SUELO, z = c.def.pared ? ZT : c.z; return c.M.estantes.map((s, i) => ({ ...s, id: `v${c.id}-${i}`, v: c, y: y + s.y, x0: c.x + s.x0, x1: c.x + s.x1, z0: z + s.z0, z1: z + s.z1 })); }), FS], sup = (id) => sups().find((s) => s.id === id);
  // Lo que no se puede pisar encima del mueble: la tele, la consola y el sitio donde se queda la caja del juego.
  // Con una tele plana, lo que ocupa ella.
  const ocupa = () => (X.t.id === 'plana' ? [[CX - 348, CX + 348, -335, -205], [CX - 180, CX + 180, -335, -90]] : X.t.zona ? X.t.zona.map(([a, b, c, d]) => [CX + a, CX + b, c, d]) : [[bt.min.x, bt.max.x, bt.min.z, bt.max.z]]), ZONA = [[CX - 200, CX + 180, -130, 262], [CX + 180, CX + 410, 30, 262]], FIJO = { suelo: [[...BORDES, -600, 290]], get mesa() { return [...ocupa(), ...ZONA]; } };
  const caja = (c, x = c.x, z = c.z, y = c.y) => { const M = c.M; if (c.def.pared) return [x - M.w * c.e / 2, x + M.w * c.e / 2, y - M.h * (c.def.balda ? 1 : c.e) / 2, y + M.h * (c.def.balda ? 1 : c.e) / 2]; const co = Math.abs(Math.cos(c.r)), se = Math.abs(Math.sin(c.r)), a = (co * M.w + se * M.d) * c.e / 2, b = (se * M.w + co * M.d) * c.e / 2; return [x - a, x + a, z - b, z + b]; };
  const pisa = (a, b, g) => a[0] < b[1] + g && a[1] > b[0] - g && a[2] < b[3] + g && a[3] > b[2] - g;
  // Lo de pie, visto de frente, y si toca lo que cuelga en la pared justo detrás.
  const alzado = (c, x = c.x) => [x - c.M.w / 2, x + c.M.w / 2, SUELO, SUELO + c.M.h], choca = (v, z, p) => z - v.M.d / 2 < ZT + p.M.d * p.e;
  // 4.15.0: con más muebles, lo de una balda puede dar con lo de otra o con lo que hay encima. Se mira el bulto entero cuando hay un mueble con baldas de por medio.
  const vol = (c, s, x = c.x, y = c.def.pared ? c.y : c.z) => { const q = caja(c, x, y, y); if (c.def.pared) return [...q, ZT, ZT + c.M.d * c.e]; const b = c.def.suelo ? SUELO : s ? s.y : 0; return [q[0], q[1], b, b + c.M.h * c.e, q[2], q[3]]; };
  const chocan = (a, b) => a[0] < b[1] - 2 && a[1] > b[0] + 2 && a[2] < b[3] - 2 && a[3] > b[2] + 2 && a[4] < b[5] - 2 && a[5] > b[4] + 2, en = (o, c) => o.s.startsWith(`v${c.id}-`) || o.s === 'b' + c.id;
  let cerca3 = null; const bultos3 = (c) => cosas.filter((o) => o !== c && o.M && !o.def.lado && !en(o, c)).map((o) => [o, vol(o, o.def.pared || o.def.suelo ? null : sup(o.s))]); // cerca3: lo de alrededor, medido una vez por búsqueda
  function despejado(c, s, x, y) {
    const l = cerca3 || bultos3(c), a = vol(c, s, x, y), m = !!c.M.estantes, v = m || !!s.v; for (const [o, b] of l) if ((v || o.M.estantes || /^v/.test(o.s)) && !(s.v === o || s.id === 'b' + o.id) && chocan(a, b)) return false;
    if (m && c.def.pared && chocan(a, [bt.min.x, bt.max.x, bt.min.y, bt.max.y, bt.min.z, bt.max.z])) return false; // la tele, que las grandes suben hasta la pared
    if (!m) return true; const dx = x - c.x, dy = c.def.pared ? y - c.y : 0, dz = c.def.pared ? 0 : y - c.z; return !hijos(c).some((h) => { if (!h.M) return false; const q = vol(h, sup(h.s)); q[0] += dx; q[1] += dx; q[2] += dy; q[3] += dy; q[4] += dz; q[5] += dz; return l.some(([, b]) => chocan(q, b)); });
  }
  // La ventana va en una pared de los lados, donde no hay nada más: x es su sitio a lo largo de esa pared y z, el lado (-1 izquierda, 1 derecha).
  const largo = (c, x) => lim(x, ZT + c.M.hueco[0] + 355, 1460 - c.M.hueco[0]);
  const libre = (c, s, x, y) => c.def.lado ? Math.abs(largo(c, x) - x) < 1 : libre2(c, s, x, y) && despejado(c, s, x, y);
  function hueco(c, s, x, y) { if (c.def.lado) return [largo(c, x), c.def.lado]; if (!c.def.pared && c.M.h * c.e > s.alto) return null; cerca3 = bultos3(c); try { return hueco2(c, s, x, y); } finally { cerca3 = null; } }
  function libre2(c, s, x, y) { // y: fondo en las superficies, altura en la pared
    if (c.def.pared) { const q = caja(c, x, 0, y); if (q[0] < -1500 || q[1] > 1700 || q[2] < 18 || q[3] > 1330) return false; return !cosas.some((o) => o !== c && o.M && !o.def.lado && (o.def.pared ? pisa(q, caja(o), 6) : o.def.suelo && choca(o, o.z, c) && pisa(q, alzado(o), 4))); }
    const q = caja(c, x, y); if (c.M.h * c.e > s.alto) return false; const g = Math.min(4, (s.z1 - s.z0 - (q[3] - q[2])) / 2); // lo que es más hondo que su sitio puede asomar por delante
    if (q[0] < s.x0 || q[1] > s.x1 || (g >= 0 ? q[2] < s.z0 || q[3] > s.z1 : Math.abs((q[2] + q[3]) / 2 - (s.z0 + s.z1) / 2) > 14)) return false;
    if (c.def.suelo && cosas.some((o) => o.M && o.def.pared && !o.def.lado && choca(c, y, o) && pisa(caja(o), alzado(c, x), 4))) return false;
    return !(FIJO[s.id] || []).some((f) => pisa(q, f, 2)) && !cosas.some((o) => o !== c && o.M && !o.def.pared && o.s === s.id && pisa(q, caja(o), 1.5));
  }
  // El hueco libre más cercano a donde apuntas.
  function hueco2(c, s, x, y) {
    if (c.def.pared) { const w = c.M.w * c.e / 2, h = c.M.h * (c.def.balda ? 1 : c.e) / 2; x = lim(x, -1500 + w, 1700 - w); y = lim(y, 18 + h, 1330 - h); } else { const q = caja(c, 0, 0); x = lim(x, s.x0 + q[1] + 0.1, s.x1 - q[1] - 0.1); const a = s.z0 + q[3] + 0.1, b = s.z1 - q[3] - 0.1; y = a > b ? (s.z0 + s.z1) / 2 : lim(y, a, b); }
    if (libre(c, s, x, y)) return [x, y]; if (c.def.suelo) { const m = c.M.w / 2 + 3, l = [BORDES[0] - m, BORDES[1] + m].sort((a, b) => Math.abs(a - x) - Math.abs(b - x)); if (x > l[0] - 1 && x < l[1] + 1 || x > l[1] - 1 && x < l[0] + 1) x = l[0]; if (libre(c, s, x, y)) return [x, y]; } for (let R = 6; R < 900; R += R < 80 ? 6 : 16) { const n = Math.max(12, Math.round(R / 5)); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, u = x + Math.cos(a) * R, v = y + Math.sin(a) * R; if (libre(c, s, u, v)) return [u, v]; } } return null;
  }

  // ---------- Cosas puestas ----------
  const G = new T.Group(); mundo.add(G); const somTele = sombra(1, 1), ponSombra = () => { const q = sombra(bt.max.x - bt.min.x - 60, bt.max.z - bt.min.z - 60); somTele.scale.copy(q.scale); q.geometry.dispose(); somTele.position.set(CX, 0.8, (bt.min.z + bt.max.z) / 2); }; ponSombra(); mundo.add(somTele);
  const luces = Array.from({ length: 5 }, () => { const l = new T.PointLight(0xffffff, 0, 1300, 1.75); l.visible = false; sc.add(l); return l; }); X.grupos = [G, somTele]; X.luces = luces;
  // Una textura por vez a la gráfica, para que poner algo no dé un tirón.
  async function sube(o) { const l = new Set(); o.traverse((q) => { if (q.isMesh) for (const m of [].concat(q.material)) for (const k in m) if (m[k] && m[k].isTexture && m[k].image) l.add(m[k]); }); for (const t of l) { r.initTexture(t); await new Promise((ok) => setTimeout(ok, 6)); } }
  const tira = (M) => { if (M && M.tira) M.tira(); };
  // otro: { k, def, v… } si a la vez pasa a ser otra cosa (de la peana a la pared); se cambia cuando el modelo nuevo ya está.
  async function monta(c, otro) {
    const my = (c.tok = (c.tok || 0) + 1), q = { ...c, ...otro }, M = await q.def.haz(q.v, C4, q); if (!M) throw new Error('sin modelo'); if (c.tok !== my || c.fuera) { tira(M); return; } const g = new T.Group(); g.add(M.o); if (!q.def.pared) { c.som = sombra(M.w, M.d, 0.6); c.som.position.y = 0.7; g.add(c.som); }
    if (!X.cargando) { if (r.compileAsync) await r.compileAsync(g, cam, sc).catch(() => null); await sube(g); if (c.tok !== my || c.fuera) { tira(M); return; } }
    if (otro) Object.assign(c, otro); if (c.g) { G.remove(c.g); tira(c.M); } c.M = M; c.g = g; G.add(g); sitio(c, 1); alumbra();
  }
  const mira = V3(); function meta(c, v = mira) { if (c.def.lado) return v.set(ladoX(c.z > 0 ? 1 : -1), c.y, c.x); if (c.def.pared) return v.set(c.x, c.y, ZT + 1); const s = sup(c.s); return v.set(c.x, s ? s.y : 0, c.z); }
  function sitio(c, ya) { if (!c.g) return; if (c.M.vaSitio) { const s = /^h/.test(c.s) && sup(c.s); c.M.vaSitio(s ? s.alto / c.e : 0); } const p = meta(c); if (ya || !c.p) c.p = p.clone(); c.g.position.copy(c.p); c.g.position.y += c.sube || 0; if (c.def.lado) { c.g.rotation.set(0, c.z > 0 ? -Math.PI / 2 : Math.PI / 2, 0); c.g.position.y = c.p.y; } else if (c.def.pared) { c.g.rotation.set(0, 0, c.r); c.g.position.z += (c.sube || 0) * 1.5; } else c.g.rotation.set(0, c.r, 0); if (c.def.balda) c.g.scale.set(c.e, 1, 1); else c.g.scale.setScalar(c.e); c.g.visible = !(X.sinTecho && c.s === 'tv'); if (c.M.hueco) C4.ventana(c.p.z, c.p.y, c.z > 0 ? 1 : -1, c.M.hueco); if (ya) C4.sucio(); else C4.roce(); }
  function alumbra() { const l = cosas.filter((c) => c.M && c.M.luz && !(X.sinTecho && c.s === 'tv')), k = lerp(0.4, 1, C4.V.noche); luces.forEach((q, i) => { const c = l[i]; q.intensity = 0; if (!c) return; q.distance = c.M.luz.lejos || 1300; q.decay = c.M.luz.cae || 1.75; q.color.set(c.M.luz.col); q.intensity = c.M.luz.f * k; q.userData.c = c; }); C4.ancho(Math.max(1500, ...vits().map((v) => Math.abs(v.x - CX) + 260)), Math.max(1300, ...vits().filter((v) => v.M.estantes).map((v) => SUELO + v.M.h + 160))); }
  const pinta5 = () => luces.forEach((q) => { const c = q.userData.c; if (q.intensity && c && c.g) { q.position.set(...c.M.luz.p).multiplyScalar(c.e).applyAxisAngle(c.def.pared ? V3(0, 0, 1) : V3(0, 1, 0), c.r).add(c.g.position); } });
  function crea(d) { const def = de(d); if (!def) return null; const c = { id: d.id || sig++, k: d.k, def, s: d.s || (def.pared ? 'pared' : def.suelo ? 'suelo' : 'mesa'), x: d.x || 0, y: d.y || 0, z: d.z || 0, r: d.r || 0, e: d.e || 1, v: d.v || 0, t: d.t || 0, sube: 0 }; sig = Math.max(sig, c.id + 1); cosas.push(c); c.lista = monta(c).catch((e) => { console.warn('setup:', d.k, e); c.mal = true; }); return c; }
  function borra(c) { c.fuera = true; if (c.g) { G.remove(c.g); if (c.M.hueco) C4.ventana(null); tira(c.M); } const i = cosas.indexOf(c); if (i >= 0) cosas.splice(i, 1); if (X.sel === c) X.sel = null; alumbra(); C4.sucio(); }
  // Al quitar o encoger una balda, lo que tenía encima baja al mueble; si no cabe, se quita.
  function recoge() { for (const c of [...cosas]) if (!c.def.pared && c.M && !(X.sinTecho && c.s === 'tv')) { const s = sup(c.s); if (s && c.x > s.x0 - 20 && c.x < s.x1 + 20) continue; const h = hueco(c, FIJAS[0], c.x, 150); if (h) c.s = 'mesa'; const q = h || enOtra(c); if (q) [c.x, c.z] = q; else borra(c); } }

  // ---------- Guardar y deshacer ----------
  const num = (v, n) => +v.toFixed(n), deJuego = (c) => (c.def.g ? { p: c.def.g.platform, n: norma(c.def.g.title) } : {});
  const foto2 = () => JSON.stringify({ v: 1, c: C4.est, l: [...cosas.filter((c) => c !== nuevo).map((c) => { const q = c.era || c; return { id: c.id, k: c.k, ...deJuego(c), s: q.s, x: num(q.x, 1), y: num(c.y, 1), z: num(q.z, 1), r: num(c.r, 3), e: num(c.e, 2), v: c.v, ...(c.t ? { t: 1 } : {}) }; }), ...perdidas] });
  const guarda = () => guardaEn(JSON.parse(foto2())), apunta = (s = foto2()) => { if (pila[pila.length - 1] !== s) pila.push(s); if (pila.length > 60) pila.shift(); };
  async function pone(txt) {
    const d = typeof txt === 'string' ? JSON.parse(txt) : txt, ids = new Map(d.l.map((q) => [q.id, q])); C4.pon(d.c); await traeTele(); for (const c of [...cosas]) { if (!ids.has(c.id) || ids.get(c.id).k !== c.k) borra(c); else c.era = null; } perdidas = [];
    for (const q of d.l) { const c = cosas.find((o) => o.id === q.id && o.k === q.k); if (!c) { if (!crea(q)) { perdidas.push(q); sig = Math.max(sig, (q.id || 0) + 1); } continue; } const v = c.v !== q.v || (c.t || 0) !== (q.t || 0); c.t = q.t || 0; for (const k of ['s', 'x', 'y', 'z', 'r', 'e', 'v']) c[k] = q[k]; if (v) c.lista = monta(c).catch(() => { c.mal = true; }); }
    alumbra(); C4.sucio(); await Promise.race([Promise.all([listas(), ...cosas.map((c) => c.lista)]), new Promise((ok) => setTimeout(ok, 12000))]); // si algo tarda mucho, ya aparecerá
    for (const c of cosas.filter((o) => o.mal && !o.M)) { perdidas.push({ id: c.id, k: c.k, ...deJuego(c), s: c.s, x: c.x, y: c.y, z: c.z, r: c.r, e: c.e, v: c.v, ...(c.t ? { t: 1 } : {}) }); borra(c); } acomoda();
  }
  // Al cambiar de tele, lo que se quede debajo de ella o sin sitio encima se aparta al hueco más cercano; al volver la de antes, cada cosa a su
  // sitio. Con la plana de las consolas nuevas, lo de encima de la de tubo se esconde y ya está: vuelve en cuanto cambias de consola.
  function acomoda() {
    const tubo = X.t.id === 'tubo', s = FIJAS[0], elegida = C4.est.tele !== 'auto', techo = FIJAS[1]; for (const c of cosas) if (c.era) { Object.assign(c, c.era); c.era = null; }
    const aparta = (c, q, h) => { if (!h) return false; c.era = { s: c.s, x: c.x, z: c.z }; c.s = q.id; [c.x, c.z] = h; return true; };
    for (const c of cosas) if (c.M && c.s === 'mesa' && (tubo ? pisa(caja(c), ocupa()[0], 0) : !libre(c, s, c.x, c.z))) aparta(c, s, hueco(c, s, c.x + (c.x < CX ? -120 : 120), c.z));
    if (elegida || !X.sinTecho) for (const c of cosas) if (c.M && c.s === 'tv' && (X.sinTecho || !libre(c, techo, c.x, c.z))) (!X.sinTecho && aparta(c, techo, hueco(c, techo, c.x, c.z))) || aparta(c, s, hueco(c, s, c.x + (c.x < CX ? -330 : 330), c.z));
    for (const c of cosas) sitio(c, 1); alumbra();
  }
  X.tele = (t) => {
    if (X.t === t) return; X.t = t; X.sinTecho = !(t.id === 'tubo' || t.techo); mideTele(t); Object.assign(FIJAS[1], { y: TV.y, x0: TV.x0, x1: TV.x1, z0: TV.z0, z1: TV.z1 }); somTele.visible = !t.plana; ponSombra(); acomoda();
  };
  // La tele que diga la configuración. Si su modelo no carga, se queda la de cada consola.
  async function traeTele() { X.tele((await ponTele(C4.est.tele || 'auto')) || (await ponTele('auto'))); }
  function deshaz() { const a = foto2(); let s = pila.pop(); if (s === a) s = pila.pop(); if (!s) return; X.sel = null; pone(s); guarda(); suena('paso'); if (X.modo === 'escena') va('bandeja'); bandeja(); }

  // ---------- Coger, mover y soltar ----------
  const mano = { x: 0, y: 0, emp: 0 };
  function va(m) { X.modo = m; ui.dataset.modo = m; if (m === 'ver' || m === 'bandeja') X.sel = null; if (m === 'bandeja') bandeja(); B.hints(); }
  function agarra(c) { antes = foto2(); c.era = null; X.sel = c; c.agarrada = true; mano.x = c.x; mano.y = c.def.pared ? c.y : c.z; mano.emp = 0; c.de = { s: c.s, x: c.x, y: c.y, z: c.z, r: c.r, e: c.e, k: c.k, def: c.def, v: c.v, t: c.t }; va('mano'); suena('sube'); }
  // Si encima del mueble no cabe, a la primera superficie donde sí.
  function enOtra(c) { for (const s of sitios(c)) { const h = s.id === 'mesa' ? null : hueco(c, s, c.x, (s.z0 + s.z1) / 2); if (h) { c.s = s.id; return h; } } return null; }
  // Algo grande para la pared: si cerca no cabe, en cualquier otro trozo de pared.
  function lejos(c) { for (const x of [-1200, 1400, -400, 500]) for (const y of [700, 350, 1050]) { const h = hueco(c, FIJAS[0], x, y); if (h) return h; } return null; }
  // De pie, al lado del mueble que tape menos cosas de la pared.
  // Lo que va contra la pared se queda pegado a ella: si al lado ya hay algo, se corre hacia fuera en vez de salir por delante.
  function contraPared(c, x) { const z = FS.z0 + caja(c, 0, 0)[3] + 0.1, d = x < CX ? -8 : 8; cerca3 = bultos3(c); try { for (let u = x; u > FS.x0 && u < FS.x1; u += d) if (libre(c, FS, u, z)) return [u, z]; } finally { cerca3 = null; } return null; }
  function alLado(c) { const m = c.M.w / 2 + (c.def.pegado ? 14 : 60), l = [BORDES[1] + m, BORDES[0] - m].map((x) => { const h = c.def.pegado ? contraPared(c, x) : hueco(c, FS, x, -210); return h && [cosas.filter((o) => o.M && !o.def.lado && (o.def.pared ? pisa(caja(o), alzado(c, h[0]), 0) : 0)).length + Math.abs(h[0] - x) / 400, h]; }).filter(Boolean).sort((a, b) => a[0] - b[0]); return l.length ? l[0][1] : null; }
  // Llenando la vitrina: lo siguiente que coges va a la misma balda o, si no cabe, a otra de la misma.
  function aVitrina(c) { const a = X.us && sup(X.us); if (!a || !a.v) return null; const l = sups().filter((s) => s.v === a.v); for (const s of [a, ...(a.v.M.orden || [2, 1, 3, 0, 4]).map((i) => l[i]).filter((s) => s !== a)]) { const h = hueco(c, s, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2); if (h) { c.s = s.id; return h; } } return null; }
  async function toma(def, conRaton) {
    if (X.trae) return; if (cosas.length >= TOPE) { avisa(`Caben ${TOPE} cosas: quita alguna antes`); return; } if (def.unica && cosas.some((c) => c.k === def.k)) { avisa('Solo cabe una ventana: mueve la que tienes'); return; } X.trae = true; antes = foto2(); const [d0, v0] = def.ini ? def.ini() : [def, 0], c = crea({ k: d0.k, v: v0, t: d0.cat === 'figuras' ? 1 : 0, x: def.lado ? 520 : X.ux ?? CX - 420, y: 560, z: def.lado ? -1 : 120 }); if (c) { nuevo = c; await c.lista; } if (c && c.M && def.g && X.ur) c.r = X.ur; X.trae = false; if (!c || !c.M) { if (c) borra(c); nuevo = null; avisa('No se ha podido cargar'); return; } def = c.def;
    if (c.def.balda) c.y = 720; else if (def.pared && def.cat === 'figuras') c.y = 700; const vi = def.pared || def.suelo ? null : aVitrina(c), h = def.suelo ? alLado(c) : vi || hueco(c, FIJAS[0], c.x, def.pared ? c.y : c.z) || (def.pared ? lejos(c) : enOtra(c)); if (!h) { borra(c); nuevo = null; if (def.pared && def.sigue) { avisa('En la pared no cabe: va en réplica'); return toma({ ...def.sigue, ini: null }, conRaton); } avisa('No queda sitio: aparta o quita algo'); return; } { c.x = h[0]; if (def.pared) c.y = h[1]; else c.z = h[1]; } sitio(c, 1); X.sel = c; c.agarrada = true; mano.x = c.x; mano.y = def.pared ? c.y : c.z; mano.emp = 0; c.fuera1 = !vi; va('mano'); suena('sube');
    if (conRaton === 'toque') suelta(); else raton = !!conRaton;
  }
  function suelta() { const c = X.sel; if (!c) return; if (c.def.g) X.ur = c.r; c.agarrada = false; nuevo = null; apunta(antes); guarda(); if (c.def.suelo || c.M.estantes) X.us = c.M.estantes ? `v${c.id}-${(c.M.orden || [2])[0]}` : X.us; else if (!c.def.pared) X.us = /^v/.test(c.s) ? c.s : c.fuera1 ? X.us : null; c.fuera1 = false; if (!c.def.suelo && !c.def.lado && !/^v/.test(c.s)) X.ux = lim(c.x + (c.M.w * c.e + 40) * (c.x < 700 ? 1 : -1), -900, 1000); raton = false; suena('posa'); va('escena'); }
  function cancela() { const c = X.sel; raton = false; if (!c) return va('bandeja'); c.agarrada = false; suena('paso'); if (nuevo === c) { nuevo = null; borra(c); return va('bandeja'); } const dx = c.de.x - c.x, dz = c.de.z - c.z; if (c.def.lado) alLargo(c, c.de.x, c.de.z); else if (carga(c)) hijos(c).forEach((h) => { h.x += dx; h.z += dz; }); const { k, def, v, t, ...sitio0 } = c.de; if (c.k !== k || c.v !== v || c.t !== t) c.lista = monta(c, { ...c.de }).then(() => B.hints()).catch(() => null); else Object.assign(c, sitio0); va('escena'); }
  function quita() { const c = X.sel; if (!c) return; if (nuevo !== c) apunta(X.modo === 'mano' ? antes : foto2()); nuevo = null; raton = false; borra(c); recoge(); guarda(); suena('abre'); va('bandeja'); }
  const hijos = (c) => cosas.filter((o) => o.s === 'b' + c.id || o.s.startsWith(`v${c.id}-`));
  // La ventana, con lo que tenga en la repisa: a otro sitio de su pared o a la de enfrente.
  function alLargo(c, x, l) { const a = c.z > 0 ? 1 : -1, dx = x - c.x; for (const o of hijos(c)) { o.z += dx; if (l !== a) { o.x = ladoX(l) - l * Math.abs(o.x - ladoX(a)); o.r = -o.r; } } c.x = x; c.z = l; }
  function mueve(c, s, x, y) { if (c.def.lado) { alLargo(c, largo(c, x), c.z > 0 ? 1 : -1); c.y = c.def.lado; return true; } const h = hueco(c, s, x, y); if (!h) return false; if (carga(c)) { const dx = h[0] - c.x, dz = c.def.suelo ? h[1] - c.z : 0; hijos(c).forEach((o) => { o.x += dx; o.z += dz; }); } c.x = h[0]; if (c.def.pared) c.y = h[1]; else { c.s = s.id; c.z = h[1]; } return true; }
  function encaja(c, x = c.x, y = c.def.pared ? c.y : c.z) { return mueve(c, casaDe(c), x, y); }
  const fija = (c) => c.def.balda || (c.M && c.M.estantes); // lo que lleva cosas encima no se gira
  function gira(d) { const c = X.sel; if (c && c.M && c.def.lado) { const a = foto2(); alLargo(c, c.x, c.z > 0 ? -1 : 1); sitio(c, 1); hijos(c).forEach((h) => sitio(h, 1)); if (X.modo === 'escena') { apunta(a); guarda(); } suena('paso'); return; } if (!c || fija(c)) return; ajusta(c, () => { c.r += d * (c.def.pared ? 2.5 : 15) * GR; }); }
  function crece(d) { const c = X.sel; if (c && c.M && c.def.otro) return varia(d); if (!c || !c.M || c.def.suelo || c.M.estantes) return; const { w, h, d: f } = c.M, tope = Math.max(c.def.pared ? 2 : 1.6, c.def.cat === 'figuras' ? 100 / Math.max(w, h, f) : 0, c.e); ajusta(c, () => { c.e = lim(Math.round((c.e + d * Math.max(0.05, tope / 40)) * 100) / 100, 0.5, tope); }); } // lo diminuto (una insignia) puede crecer hasta los 10 cm
  function ajusta(c, f) { c.era = null; const v = { r: c.r, e: c.e, x: c.x, y: c.y, z: c.z, s: c.s }, a = foto2(); f(); if (!encaja(c)) { Object.assign(c, v); return; } if (X.modo === 'escena') { apunta(a); recoge(); guarda(); } alumbra(); suena('paso'); }
  // La forma que toca con X. Al acabar las de la peana van las de la pared, y al revés.
  const otra = (c) => (c.def.otra ? { def: c.def, v: c.def.otra(c.v) } : c.v + 1 < c.def.va.length || !c.def.sigue ? { def: c.def, v: (c.v + 1) % c.def.va.length } : { def: c.def.sigue, v: 0 }), cambiando = new WeakSet();
  // 4.2.0: a su tamaño, el de verdad o el de su réplica.
  const suyo = (c) => c.e === 1 && (c.def.cat !== 'figuras' || !!c.t);
  async function real() {
    const c = X.sel; if (!c || !c.M || cambiando.has(c)) return; if (c.def.lado) { const i = VISTAS.findIndex(([k]) => k === C4.est.vista); if (X.modo === 'escena') apunta(); C4.pon({ vista: VISTAS[(i + 1) % VISTAS.length][0] }); if (X.modo === 'escena') guarda(); suena('paso'); B.hints(); return; } if (puedeLlenar(c)) return llena(c); if (suyo(c)) return; if (c.def.cat !== 'figuras' || c.t) { ajusta(c, () => { c.e = 1; }); if (c.e !== 1) avisa('A su tamaño no cabe ahí: muévelo a otro sitio'); else B.hints(); return; }
    await pasa(c, { t: 1, e: 1 }); B.hints();
  }
  // 4.15.0: ya a su tamaño, el mismo botón agranda la figura hasta donde quepa en su balda sin tocar lo de al lado; otra vez, y vuelve a su tamaño.
  const puedeLlenar = (c) => c.def.cat === 'figuras' && !c.def.pared && c.M && suyo(c);
  function llena(c) {
    const s = sup(c.s); if (!s) return; const { w, h, d } = c.M, max = Math.min((s.alto - 6) / h, (s.alto < 1e3 ? 420 : 320) / Math.max(w, h, d)); let e = max;
    for (; e > 1.05; e *= 0.95) { c.e = e; const q = hueco(c, s, c.x, c.z); c.e = 1; if (q && Math.hypot(q[0] - c.x, q[1] - c.z) < 45) break; }
    if (e <= 1.05) { avisa('Ahí ya no puede ser más grande'); return; } ajusta(c, () => { c.e = Math.floor(e * 100) / 100; }); B.hints();
  }
  // De la peana a la pared, o de los 23 cm de antes a su tamaño: cambia el modelo y, si donde está no cabe, se busca otro sitio.
  async function pasa(c, otro) {
    if (cambiando.has(c)) return; cambiando.add(c); const a = foto2(), era = { k: c.k, def: c.def, v: c.v, t: c.t, s: c.s, x: c.x, y: c.y, z: c.z, r: c.r, e: c.e }; suena('clic');
    try {
      await (c.lista = monta(c, otro)); if (c.fuera) return; const ok = encaja(c), h = ok ? null : c.def.pared ? lejos(c) : enOtra(c); if (h) { c.x = h[0]; c[c.def.pared ? 'y' : 'z'] = h[1]; } else if (!ok) { await (c.lista = monta(c, era)); avisa('No queda sitio: aparta o quita algo'); return; }
      if (X.modo === 'mano' && X.sel === c) { mano.x = c.x; mano.y = c.def.pared ? c.y : c.z; } else { apunta(a); recoge(); guarda(); }
    } catch (e) { console.warn('setup:', c.k, e); } finally { cambiando.delete(c); }
  }
  function varia(d) { const c = X.sel; if (!c || !c.def.va || cambiando.has(c)) return; const o = d ? { def: c.def, v: c.def.otro(c.v, d) } : otra(c); if (c.M && c.M.pinta) { if (X.modo === 'mano') { c.v = o.v; c.M.pinta(o.v); suena('clic'); } else tinta(c, o.v); B.hints(); return; } if (o.def !== c.def) { pasa(c, { ...o, k: o.def.k, t: 1, r: 0, e: 1, ...(o.def.pared ? { s: 'pared', y: 700, z: 0 } : { s: 'mesa', y: 0, z: 120 }) }).then(() => B.hints()); return; } const a = foto2(); if (X.modo === 'escena') apunta(a); c.v = o.v; suena('clic'); (c.lista = monta(c)).then(() => { if (c.fuera) return; if (!encaja(c)) { const h = c.def.pared ? null : enOtra(c); if (h) [c.x, c.z] = h; } if (X.modo !== 'mano') { recoge(); guarda(); } }).catch(() => { c.mal = false; }); B.hints(); }
  // Con el mando, de lado: del mueble a la vitrina y de la vitrina a lo que tenga al lado, a la altura más parecida.
  function cruza(c, s, dx, dt) {
    const d = Math.sign(dx), borde = s.v ? (d > 0 ? s.x1 : s.x0) : MX[d > 0 ? 1 : 0]; if (!d || (mano.x - borde) * d < 0) { mano.lado = 0; return false; } mano.lado = (mano.lado || 0) + dt * Math.abs(dx); if (mano.lado < 0.16) return false;
    const m = (s.x0 + s.x1) / 2, l = sitios(c).filter((q) => (q.v || s.v) && (q.v !== s.v || (q.id !== s.id && Math.abs(q.y - s.y) < 5)) && !(q.v && q.v.def.pared && !(s.v && s.v.def.pared)) && ((q.x0 + q.x1) / 2 - m) * d > 0 && c.M.h * c.e <= q.alto).sort((p, q) => Math.abs(p.y - s.y) + Math.abs(p.x0 - s.x0) / 4 - Math.abs(q.y - s.y) - Math.abs(q.x0 - s.x0) / 4);
    for (const q of l) if (mueve(c, q, d > 0 ? q.x0 : q.x1, c.z)) { mano.x = c.x; mano.y = c.z; mano.emp = mano.lado = -0.25; suena('paso'); return true; } return false;
  }
  // Con el mando: el fondo del mueble sube a la tele o a una balda; el borde de delante baja a los huecos.
  function empuja(dx, dy, dt) {
    const c = X.sel; if (!c || !c.M || (!dx && !dy)) { mano.emp = 0; return; } raton = false; const v = 620 * dt; if (c.def.lado) { mueve(c, null, c.x + ((c.z > 0 ? dx : -dx) + dy) * v); return; } mano.x += dx * v; if (c.def.pared) { mano.x = lim(mano.x, -1500, 1700); mano.y = lim(mano.y - dy * v, 18, 1330); if (!mueve(c, FIJAS[0], mano.x, mano.y)) { mano.x = c.x; mano.y = c.y; } return; }
    const s = casaDe(c); if (s === FS) { mano.x = lim(mano.x, FS.x0, FS.x1); mano.y = lim(mano.y + dy * v, FS.z0, FS.z1); if (!mueve(c, s, mano.x, mano.y)) { mano.x = c.x; mano.y = c.z; } return; }
    if (cruza(c, s, dx, dt)) return; mano.x = lim(mano.x, s.v ? s.x0 : MX[0], s.v ? s.x1 : MX[1]); mano.y += dy * v; const l = sitios(c).filter((q) => q !== s && q.id !== s.id && c.M.h * c.e <= q.alto && mano.x > q.x0 - 30 && mano.x < q.x1 + 30);
    const fuera = dy < 0 ? s.z0 - mano.y : mano.y - s.z1; if (fuera > 0) { mano.emp += dt * Math.abs(dy); mano.y = dy < 0 ? s.z0 : s.z1; const a = l.filter((q) => (dy < 0 ? q.y > s.y + 5 : q.y < s.y - 5)).sort((p, q) => Math.abs(p.y - s.y) - Math.abs(q.y - s.y) || Math.abs(p.x0 + p.x1 - 2 * mano.x) - Math.abs(q.x0 + q.x1 - 2 * mano.x))[0]; if (a && mano.emp > 0.16) { mano.emp = -0.25; const y = dy < 0 ? a.z1 : a.z0; if (mueve(c, a, mano.x, y)) { mano.y = y; suena('paso'); return; } } } else mano.emp = Math.max(0, mano.emp);
    if (!mueve(c, s, mano.x, mano.y)) { mano.x = c.x; mano.y = c.z; }
  }

  // ---------- Ratón y dedo ----------
  const p2 = new T.Vector2(), pl = new T.Plane(), q3 = V3(), apunto = (x, y) => { const q = rec(); p2.set(((x - q.left) / q.width) * 2 - 1, 1 - ((y - q.top) / q.height) * 2); ray.setFromCamera(p2, cam); };
  // Primero las cajas que las envuelven (barato) y, de cerca a lejos, la forma de verdad.
  const cb = new T.Box3(), pt = V3(); function encima(x, y, fino = true) {
    apunto(x, y); const l = []; for (const c of cosas) { if (!c.g || !c.g.visible) continue; cb.setFromCenterAndSize(V3(0, c.def.pared ? 0 : c.M.h / 2, c.def.pared ? c.M.d / 2 : 0), V3(c.M.w, c.M.h, c.M.d)).applyMatrix4(c.g.matrixWorld); if (ray.ray.intersectBox(cb, pt)) l.push([pt.distanceTo(ray.ray.origin), c]); }
    l.sort((a, b) => a[0] - b[0]); if (!l.length || !fino) return l.length ? l[0][1] : null; let m = null, md = 1e9; for (const [d, c] of l) { if (d > md) break; const h = ray.intersectObject(c.M.o, true)[0]; if (h && h.distance < md) { md = h.distance; m = c; } } return m || l[0][1];
  }
  function lleva(x, y) {
    const c = X.sel; if (!c || !c.M) return; apunto(x, y); const R = ray.ray; if (c.def.lado) { pl.set(V3(1, 0, 0), -ladoX(c.z > 0 ? 1 : -1)); if (R.intersectPlane(pl, q3)) mueve(c, null, q3.z + (toque ? toque.dz || 0 : 0)); return; }
    if (c.def.pared) { pl.set(V3(0, 0, 1), -ZT); if (R.intersectPlane(pl, q3)) mueve(c, FIJAS[0], q3.x + (toque ? toque.dx : 0), q3.y + (toque ? toque.dy : 0)); return; }
    let m = null, md = 1e9; for (const s of sitios(c)) { if (c.M.h * c.e > s.alto) continue; pl.set(V3(0, 1, 0), -s.y); let d = 0; const ok = (s.v || R.direction.y < 0) && R.intersectPlane(pl, q3); let X1, Z1; if (s.v) { Z1 = ok ? lim(q3.z, s.z0, s.z1) : (s.z0 + s.z1) / 2; X1 = lim(R.origin.x + (R.direction.x * (Z1 - R.origin.z)) / R.direction.z, s.x0, s.x1); } else if (ok) { X1 = lim(q3.x, s.x0, s.x1); Z1 = lim(q3.z, s.z0, s.z1); } else { X1 = lim(R.origin.x, s.x0, s.x1); Z1 = s.z0; } const t = V3(X1, s.y, Z1), n = t.clone().project(cam); d = Math.hypot((n.x - p2.x) * cam.aspect, n.y - p2.y) + (s.id === c.s ? 0 : 0.012); if (d < md) { md = d; m = [s, X1, Z1]; } }
    if (m) mueve(c, ...m);
  }
  // Van en la pantalla y no en el dibujo: así, decorando, la estantería no se entera de estos toques.
  X.escucha = (host) => {
    host.append(ui); const on = (t, f, o) => host.addEventListener(t, (e) => { if (X.modo === 'ver' || e.target !== lienzo) return; e.stopPropagation(); if (X.modo === 'disco') { if (t === 'wheel' || t === 'contextmenu') e.preventDefault(); if (t === 'wheel') MUS.rueda(e.deltaY); return; } f(e); }, { capture: true, ...o }); let ho = 0;
    on('pointerdown', (e) => {
      if (e.button === 2) { if (X.modo !== 'mano') { aire = { x: e.clientX, y: e.clientY, m: 0, d: 1 }; lienzo.setPointerCapture(e.pointerId); } return; } X.disp = 'raton'; if (X.modo === 'mano') { if (raton || !X.sel) { toque = null; lleva(e.clientX, e.clientY); } suelta(); return; }
      const c = encima(e.clientX, e.clientY); if (!c) { aire = { x: e.clientX, y: e.clientY, m: 0 }; lienzo.setPointerCapture(e.pointerId); return; } const n = meta(c, V3()).project(cam), q = rec(); toque = { x: e.clientX, y: e.clientY, c, ox: q.left + ((n.x + 1) / 2) * q.width - e.clientX, oy: q.top + ((1 - n.y) / 2) * q.height - e.clientY, id: e.pointerId }; X.sel = c; if (X.modo !== 'escena') va('escena'); else B.hints(); lienzo.setPointerCapture(e.pointerId);
    });
    on('pointermove', (e) => {
      if (aire) { const x = e.clientX - aire.x, y = e.clientY - aire.y; aire.m += Math.abs(x) + Math.abs(y); if (aire.m > 6) { aire.x = e.clientX; aire.y = e.clientY; lienzo.style.cursor = 'grabbing'; if (X.vista) X.vista.arrastra(x, y, e.buttons); } return; } // 4.1.0: arrastrando donde no hay nada se gira la vista
      if (toque && X.modo === 'escena' && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 6) { agarra(toque.c); raton = true; toque.arrastra = true; }
      if (X.modo === 'mano' && raton) { const k = toque && toque.arrastra ? toque : null, t = toque; toque = null; lleva(e.clientX + (k ? k.ox : 0), e.clientY + (k ? k.oy : 0)); toque = t; }
      if (X.modo === 'mano') lienzo.style.cursor = 'grabbing'; else if (e.timeStamp - ho > 60) { ho = e.timeStamp; lienzo.style.cursor = encima(e.clientX, e.clientY, false) ? 'grab' : ''; }
    });
    on('pointerup', () => { const a = aire; aire = null; if (a) { lienzo.style.cursor = ''; if (a.m <= 6 && !a.d && X.sel) { X.sel = null; va('bandeja'); } return; } const t = toque; toque = null; if (t && t.arrastra && X.modo === 'mano') suelta(); else if (t && !t.arrastra && X.modo === 'escena' && t.c === X.sel && t.c.def.usa) abreDisco(t.c); });
    on('pointercancel', () => { toque = aire = null; if (X.modo === 'mano') cancela(); });
    on('contextmenu', (e) => { e.preventDefault(); if (X.modo === 'mano') cancela(); });
    let ru = 0; on('wheel', (e) => { e.preventDefault(); if (X.modo !== 'mano' && !(X.modo === 'escena' && encima(e.clientX, e.clientY, false) === X.sel)) { const q = rec(); if (X.vista) X.vista.rueda(e.deltaY || e.deltaX, ((e.clientX - q.left) / q.width) * 2 - 1, 1 - ((e.clientY - q.top) / q.height) * 2); return; } ru += e.deltaY || e.deltaX; if (Math.abs(ru) < 50) return; (X.sel && X.sel.def.pared && !X.sel.def.lado) || e.shiftKey ? crece(ru < 0 ? 1 : -1) : gira(ru > 0 ? 1 : -1); ru = 0; }, { passive: false });
  };

  // ---------- 3.13.0: el tocadiscos ----------
  // Se usa de cerca: la cámara se acerca a él (cerca.k) y a la derecha sale tu música.
  // solo: se ha venido nada más que a poner música (3.16.0), así que al cerrar se sale en vez de quedarse decorando.
  let solo = false; const cerca = { c: null, k: 0 }; usaDiscos({ suena, sucio: () => C4.sucio() });
  const MUS = panel({ B, ui, paso: () => suena('paso'), cierra: () => { MUS.cierra(); if (!solo) return va('escena'); solo = false; va('ver'); sale(); } });
  function abreDisco(c, nadaMas) { if (!c || !c.M || !c.M.foco) return; solo = !!nadaMas; cerca.c = c; suena('clic'); va('disco'); MUS.abre(c.M, { v: () => c.v, pon: (v) => tinta(c, v) }); }
  function tinta(c, v) { apunta(foto2()); c.v = v; c.M.pinta(v); suena('clic'); guarda(); } // 4.13.0
  X.tieneDisco = () => cosas.some((c) => c.def.usa && c.g); X.abreDisco = abreDisco; X.disco = () => cosas.find((c) => c.def.usa && c.g && c.g.visible && c.M && c.M.foco) || null; X.encima = encima; X.coge = (k, conRaton) => toma(de({ k }), conRaton);
  // 4.17.0: la recreativa. Al ponerse delante se ve la máquina; jugando, la pantalla llena la vista. Un poco desde arriba, por encima de la palanca.
  const maq = { c: null, k: 0, j: 0, si: false, juega: false }; X.recreativa = () => cosas.find((c) => c.def.maquina && c.g && c.g.visible && c.M && c.M.imagen) || null;
  X.delante = (c, juega) => { if (c) maq.c = c; maq.si = !!c; maq.juega = !!c && !!juega; };
  const cp = V3(), cm = V3(); function anteMaquina(p, m, as) {
    const s = (x) => x * x * (3 - 2 * x), k = s(maq.k), j = s(maq.j), c = maq.c; if (!k || !c || !c.g || !c.M.centro) return; const el = lerp(9, 24, j) * GR, d = lerp(1900, 640, j) * c.e * Math.max(1, 1.25 / as);
    cm.set(0, lerp(c.M.h * 0.34, c.M.centro[1] - 2, j), lerp(40, c.M.centro[2], j)).multiplyScalar(c.e).applyAxisAngle(V3(0, 1, 0), c.r).add(c.g.position); cp.set(Math.sin(c.r) * Math.cos(el), Math.sin(el), Math.cos(c.r) * Math.cos(el)).multiplyScalar(d).add(cm); p.lerp(cp, k); m.lerp(cm, k);
  }
  function deCerca(p, m, as) {
    anteMaquina(p, m, as);
    const c = cerca.c, k = cerca.k * cerca.k * (3 - 2 * cerca.k); if (!k || !c || !c.g || !c.M.foco) return; const h = /^h/.test(c.s), el = lerp(h ? 17 : 38, h ? 14 : 24, c.M.cerca ? c.M.cerca().k : 0) * GR, a = lim(Math.atan2(Math.sin(c.r), Math.cos(c.r)), -1, 1) * 0.6, z = c.M.cerca ? c.M.cerca() : { k: 0 }, d = 1330 * lerp(1, 0.42, z.k) * Math.max(0.8, c.e) * Math.max(1, 1.62 / as), lado = d * 0.2309 * as * 0.33;
    cm.set(...c.M.foco); if (z.k) cm.lerp(V3(...z.p), z.k); cm.multiplyScalar(c.e).applyAxisAngle(V3(0, 1, 0), c.r).add(c.g.position); cm.x += Math.cos(a) * lado; cm.z -= Math.sin(a) * lado; cm.y -= d * 0.02; cp.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)).multiplyScalar(d).add(cm); p.lerp(cp, k); m.lerp(cm, k);
  }

  // ---------- Bandeja ----------
  const cat = () => CATS[X.cat][0], hoja = $('fila'), EJ = ejemplos();
  const CUARTO = [...LUCES.map(([k, t, c]) => ({ g: 'Luz', q: 'luz', k, t, c })), ...TIEMPOS.map(([k, t, c]) => ({ g: 'Por la ventana', q: 'tiempo', k, t, c })), ...VISTAS.map(([k, t, c]) => ({ g: 'Vista', q: 'vista', k, t, c })), ...TIRAS.map(([k, t, c]) => ({ g: 'Tira de detrás de la tele', q: 'tira', k, t, c })), ...PAREDES.map(([k, t, c]) => ({ g: 'Color de la pared', q: 'pared', k, t, c })), ...ACABADOS.map(([k, t, c]) => ({ g: 'Pared', q: 'acabado', k, t, c })), ...Object.entries(MADERAS).map(([k, m]) => ({ g: 'Mueble', q: 'mueble', k, t: m.t, c: m.c })), ...SUELOS.map(([k, t, c]) => ({ g: 'Suelo', q: 'suelo', k, t, c })), ...ALFOMBRAS.map(([k, t, c]) => ({ g: 'Alfombra', q: 'alfombra', k, t, c }))];
  const TEL = TELES.map((t) => ({ cat: 'teles', q: 'tele', k: t.k, t: t.t, s: t.s, img: t.img, a: t.a })), lista = () => (cat() === 'cuarto' ? CUARTO : cat() === 'teles' ? TEL : cat() === 'ejemplos' ? EJ : LISTA[cat()]);
  const HUECA = { juegos: 'Aquí salen los juegos que tienes en «Tus juegos»', posters: 'Aquí salen tus cartas de Arte, Escenas y Personajes: consíguelas en los sobres', cartas: 'Aquí salen tus cartas: consíguelas en los sobres', figuras: 'Aquí salen los modelos de tu Vitrina que ya has desbloqueado' };
  const dir = new URL('./arte/', import.meta.url).href, [atlas, REC] = await Promise.all([new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = dir + 'cosas.webp'; }), fetch(dir + 'cosas.json').then((x) => x.json()).catch(() => ({}))]);
  const corte = (im, m) => { const c = document.createElement('canvas'); c.width = m[2]; c.height = m[3]; c.getContext('2d').drawImage(im, m[0], m[1], m[2], m[3], 0, 0, m[2], m[3]); return c; };
  $('cats').append(...CATS.map(([, t], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { X.cat = i; suena('paso'); bandeja(1); B.hints(); b.blur(); }; return b; }));
  // Con miles de juegos solo existen los botones de alrededor; al acercarse a un borde se hacen más.
  let v0 = 0, v1 = 0; const MITAD = 26;
  function boton(q, i, l) {
    const b = document.createElement('button'); b.type = 'button'; b.className = q.q && !q.img ? 'color' : q.ej ? 'ej' : q.q ? 'mini tele' : 'mini'; b.dataset.i = i; b.setAttribute('aria-label', q.t);
    if (q.q && !q.img) { const m = document.createElement('span'); m.style.background = q.c || 'repeating-linear-gradient(45deg,#333 0 4px,#555 4px 8px)'; b.append(m, q.t); } else if (q.ej) { const im = new Image(); im.alt = ''; im.src = dir + q.img; const n = document.createElement('span'); n.textContent = q.t; b.append(im, n); } else if (q.img) { const im = new Image(); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.style.aspectRatio = q.a; if (q.cat === 'cartas') im.className = 'carta'; else im.onload = () => { q.a = im.naturalWidth / im.naturalHeight || q.a; im.style.aspectRatio = q.a; if (X.disp !== 'raton' && i <= X.i[q.cat] && cat() === q.cat) marca(1, true); }; im.onerror = () => { im.replaceWith(Object.assign(document.createElement('em'), { textContent: q.t })); }; im.src = q.img; b.append(im); } else if (atlas && REC[q.k]) b.append(corte(atlas, REC[q.k])); else b.append(Object.assign(document.createElement('em'), { textContent: q.t }));
    b.onclick = (e) => { X.i[cat()] = i; const p = e.pointerType; if (p) X.disp = 'raton'; b.blur(); usa(p === 'touch' ? 'toque' : !!p); }; b.onpointerenter = (e) => { if (e.pointerType === 'mouse' && X.i[cat()] !== i) { X.i[cat()] = i; marca(); } };
    const g = q.g && q.q && (!i || l[i - 1].g !== q.g) ? Object.assign(document.createElement('i'), { textContent: q.g }) : null; return g ? [g, b] : [b];
  }
  const tramo = (a, b) => { const l = lista(), o = []; for (let i = a; i < b; i++) o.push(...boton(l[i], i, l)); return o; };
  function pinta(i) { const n = lista().length, todo = n < 70; v0 = todo ? 0 : Math.max(0, i - MITAD); v1 = todo ? n : Math.min(n, i + MITAD); hoja.replaceChildren(...tramo(v0, v1)); }
  hoja.addEventListener('scroll', () => {
    const n = lista().length; if (v1 < n && hoja.scrollLeft + hoja.clientWidth * 2 > hoja.scrollWidth) { const a = v1; v1 = Math.min(n, v1 + 20); hoja.append(...tramo(a, v1)); }
    if (v0 > 0 && hoja.scrollLeft < hoja.clientWidth) { const a = v0, w = hoja.scrollWidth, x = hoja.scrollLeft; v0 = Math.max(0, v0 - 20); hoja.prepend(...tramo(v0, a)); hoja.scrollLeft = x + hoja.scrollWidth - w; }
  }, { passive: true });
  hoja.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); hoja.scrollLeft += e.deltaY || e.deltaX; }, { passive: false });
  function bandeja(nueva) {
    const c = cat(), l = lista(); X.i[c] = lim(X.i[c] || 0, 0, Math.max(0, l.length - 1)); $('cats').querySelectorAll('button').forEach((b, i) => { b.setAttribute('aria-pressed', i === X.cat); });
    if (hoja.dataset.c !== c) { hoja.dataset.c = c; hoja.scrollLeft = 0; if (l.length) pinta(X.i[c]); else hoja.replaceChildren(Object.assign(document.createElement('p'), { textContent: HUECA[c] || '' })); }
    marca(nueva !== undefined, nueva !== undefined);
  }
  function marca(lleva, ya) {
    const c = cat(), i = X.i[c], l = lista(), q = l[i]; if (q && (i < v0 || i >= v1)) { pinta(i); ya = true; }
    hoja.querySelectorAll('button').forEach((b) => { const j = +b.dataset.i, p = l[j]; if (!p) return; b.classList.toggle('foco', j === i); if (p.q) b.setAttribute('aria-pressed', C4.est[p.q] === p.k); if (j === i && lleva) hoja.scrollTo({ left: b.offsetLeft - (hoja.clientWidth - b.offsetWidth) / 2, behavior: ya || quieto() ? 'auto' : 'smooth' }); });
    $('que').replaceChildren(Object.assign(document.createElement('b'), { textContent: q ? (q.q && q.g ? q.g : q.t) : '' }), q ? (q.q && q.g ? q.t : q.s || '') : '', ...(q && l.length > 70 ? [Object.assign(document.createElement('small'), { textContent: `${(i + 1).toLocaleString('es')} / ${l.length.toLocaleString('es')}` })] : []));
  }
  async function usa(rt) {
    const q = lista()[X.i[cat()]]; if (!q || X.trae) return; if (q.q) { if (C4.est[q.q] === q.k) return; if (q.q === 'tele') return cambiaTele(q); apunta(); C4.pon({ [q.q]: q.k }); alumbra(); guarda(); suena('clic'); marca(); if (q.q === 'vista' && !cosas.some((c) => c.def.lado)) avisa('Para verla, pon antes la ventana'); return; }
    if (q.ej) { X.trae = true; apunta(); X.sel = null; suena('encaja'); try { await pone(q.haz(LISTA, de)); asienta(); guarda(); } finally { X.trae = false; } marca(); return; }
    toma(q, rt);
  }
  async function cambiaTele(q) {
    X.trae = true; try { const t = await ponTele(q.k); if (!t) { avisa('No se ha podido cargar'); return; } apunta(); C4.pon({ tele: q.k }); X.tele(t); acomoda(); guarda(); suena('posa'); } finally { X.trae = false; } if (cat() === 'teles') marca();
  }
  // Un ejemplo lleva tus cosas, que miden lo que miden: cada una se queda en su sitio o en el hueco más cercano.
  function asienta() { for (const c of [...cosas]) { if (!c.M) continue; const s = c.def.pared ? FIJAS[0] : casaDe(c); let h = libre(c, s, c.x, c.def.pared ? c.y : c.z) ? null : hueco(c, s, c.x, c.def.pared ? c.y : c.z); if (h === null && !libre(c, s, c.x, c.def.pared ? c.y : c.z)) { h = c.def.pared ? null : enOtra(c); if (!h) { borra(c); continue; } } else if (!c.def.pared && s.id !== c.s) c.s = s.id; if (h) { c.x = h[0]; if (c.def.pared) c.y = h[1]; else c.z = h[1]; } sitio(c, 1); } }
  // Letra y consola, para llegar antes a un juego.
  const letra = (q) => { const c = norma(q.t).charAt(0); return /[a-z]/.test(c) ? c : '#'; };
  function salta(d, por) { const l = lista(), c = cat(); let i = X.i[c]; if (!l.length) return; const k = por(l[i]); if (d > 0) { while (i < l.length && por(l[i]) === k) i++; if (i >= l.length) i = por === letra ? X.i[c] : 0; } else { while (i > 0 && por(l[i - 1]) === k) i--; if (i === X.i[c] && i > 0) { i--; const p = por(l[i]); while (i > 0 && por(l[i - 1]) === p) i--; } } if (i !== X.i[c]) { X.i[c] = i; suena('paso'); marca(1); } }
  const porLetra = () => ['juegos', 'posters', 'cartas', 'figuras'].includes(cat()) && lista().length > 12, porConsola = () => cat() === 'juegos' && new Set(LISTA.juegos.map((q) => q.p)).size > 1;

  // ---------- Acciones (mando, teclado y botones de abajo) ----------
  const punto = (c) => { const v = meta(c).clone(); if (!c.def.pared) v.y += c.M.h * c.e / 2; v.project(cam); return [v.x * cam.aspect, v.y]; };
  function busca(dx, dy) { const a = X.sel ? punto(X.sel) : [0, -0.6]; let m = null, md = 1e9; for (const c of cosas) { if (c === X.sel || !c.M || !c.g.visible) continue; const p = punto(c), x = p[0] - a[0], y = p[1] - a[1], av = x * dx + y * dy, la = Math.abs(x * dy) + Math.abs(y * dx); if (av < 0.015 || la > av * 2.4) continue; const d = av + la * 1.8; if (d < md) { md = d; m = c; } } if (m) { X.sel = m; suena('paso'); B.hints(); } return !!m; }
  X.accion = (a) => {
    const m = X.modo, D = { izq: [-1, 0], der: [1, 0], arr: [0, 1], aba: [0, -1] }[a]; if (a === 'deshaz') return m === 'mano' ? cancela() : m === 'disco' ? null : deshaz(); if (a === 'st') { if (m !== 'mano' && m !== 'ver' && m !== 'disco' && !X.trae) estante(); return; }
    if (m === 'bandeja') {
      const l = lista(), c = cat(); if (a === 'der' || a === 'izq') { const i = lim(X.i[c] + (a === 'der' ? 1 : -1), 0, l.length - 1); if (i !== X.i[c]) { X.i[c] = i; suena('paso'); marca(1); } }
      if (a === 'lb' || a === 'rb') { X.cat = (X.cat + (a === 'rb' ? 1 : CATS.length - 1)) % CATS.length; suena('paso'); bandeja(1); B.hints(); } if (a === 'ok') usa(false); if (a === 'no') { va('ver'); suena('paso'); sale(); return; } if (a === 'y') deshaz(); if (porLetra() && (a === 'lt' || a === 'rt')) salta(a === 'rt' ? 1 : -1, letra); if (a === 'x' && porConsola()) salta(1, (q) => q.p); if (a === 'arr' && cosas.length) { X.sel = null; if (!busca(0, 1)) X.sel = cosas.find((o) => o.M); if (X.sel) va('escena'); }
    } else if (m === 'disco') { MUS.accion(a); return; } else if (m === 'escena' && X.sel && X.sel.def.usa && (a === 'ok' || a === 'x')) { a === 'ok' ? abreDisco(X.sel) : agarra(X.sel); return; } else if (m === 'escena') { if (D) { if (!busca(...D) && a === 'aba') { va('bandeja'); suena('paso'); } } if (a === 'ok' && X.sel) agarra(X.sel); if (a === 'no') { va('bandeja'); suena('paso'); } } else if (m === 'mano') { if (a === 'ok') suelta(); if (a === 'no') cancela(); }
    if (m === 'escena' || m === 'mano') { if (a === 'lb') gira(1); if (a === 'rb') gira(-1); if (a === 'lt') crece(-1); if (a === 'rt') crece(1); if (a === 'x') varia(); if (a === 'y') quita(); if (a === 'real') real(); }
  };
  X.pistas = () => {
    if (X.modo === 'disco') return MUS.pistas();
    const c = X.sel, pie = c && (c.def.suelo || (c.M && c.M.estantes)), fijo = c && fija(c); if (X.modo === 'bandeja') return [['◀ ▶', 'Elegir'], ['A', ['teles', 'cuarto', 'ejemplos'].includes(cat()) ? 'Poner' : 'Coger'], ['LB RB', 'Apartado'], ...(porLetra() ? [['LT RT', 'Letra']] : []), ...(porConsola() ? [['X', 'Consola']] : []), ...(cosas.length ? [['▲', 'Lo que has puesto']] : []), ['Y', 'Deshacer'], ['B', 'Listo']];
    const g = [...(c && c.def.lado ? [['LB RB', 'Cambiar de pared']] : fijo ? [] : [['LB RB', 'Girar']]), ...(c && c.def.otro ? [['LT RT', 'Color del marco']] : pie ? [] : [['LT RT', 'Tamaño']]), ...(c && c.def.lado ? [['Select', 'Otra vista']] : c && c.M && !suyo(c) ? [['Select', 'Tamaño real']] : c && puedeLlenar(c) ? [['Select', 'Más grande']] : []), ...(c && c.def.va && (c.def.va.length > 1 || c.def.sigue) ? [['X', ((o) => (o.def.dice ? o.def.dice(o.v) : o.def.va[o.v]))(otra(c))]] : []), ['Y', 'Quitar']];
    return X.modo === 'mano' ? [['L', 'Mover'], ['A', 'Soltar'], ...g, ['B', 'Cancelar']] : c && c.def.usa ? [['◀ ▶ ▲ ▼', 'Elegir'], ['A', c.def.usa], ['X', 'Mover'], ...g.filter(([b]) => b !== 'X'), ['B', 'Volver']] : [['◀ ▶ ▲ ▼', 'Elegir'], ['A', 'Mover'], ...g, ['B', 'Volver']];
  };
  const talla = (c) => { const q = c.M && c.M.talla; if (!q) return ''; const cm = dice(q.cm * c.e); return ` · ${q.aprox ? 'unos ' : ''}${cm}` + (c.e !== 1 ? ` (${Math.round(c.e * 100)} %)` : q.x > 1 ? `, réplica 1:${q.x}` : ', tamaño real'); };
  const rotulo = () => { const c = X.sel, t = c && X.modo !== 'bandeja' && X.modo !== 'ver' && X.modo !== 'disco' ? c.def.t + (c.def.va ? ` · ${c.def.va[c.v]}` : '') + talla(c) : '', e = $('rotulo'); if (e.textContent !== t) e.textContent = t; };

  // ---------- Cámara ----------
  const K = { x: CX + 10, y: 205, z: -100, g: 0, d: 2650, sy: 0, sx: 0 }, W = { ...K };
  const GIRO = 24 * GR, AIRE = 70, SUBE = 60; const QUIETA = { x: CX + 10, y: 270, z: -100, g: 0, d: 3050 }; // el setup entero
  // Con algo de pie a los lados, lo justo más lejos para que se vea entero.
  function encuadra() { const v = cosas.find((c) => c.def.lado && c.M), E = encuadra2(); return v ? deLado(E, v) : E; }
  // Con la ventana, el cuarto se mira un poco en esquina, desde el lado contrario, para que quepan ella y el mueble. g: lo que se gira la vista.
  function deLado(E, v) {
    const l = v.z > 0 ? 1 : -1, g = -l * GIRO, co = Math.cos(g), se = Math.sin(g), as = 0.2309 * Math.max(1.5, cam.aspect || 1.6), m = AIRE, q = [[MX[0] - 40, 268], [MX[1] + 40, 268], [ladoX(l), v.x - v.M.hueco[0] - m], [ladoX(l), v.x + v.M.hueco[0] + m]];
    for (const o of vits()) for (const s of [-1, 1]) for (const f of [-1, 1]) q.push([o.x + s * (o.M.w / 2 + 24), o.z + f * o.M.d / 2]);
    let A = -1e9, B2 = -1e9; for (const [x, z] of q) { const a = (x - CX) * co - (z + 100) * se, f = (x - CX) * se + (z + 100) * co; A = Math.max(A, a + as * f); B2 = Math.max(B2, as * f - a); }
    const D = Math.max((A + B2) / 2 / as, E.d + 40), k = (A - B2) / 2; return Object.assign(E, { x: CX + co * k, z: -100 - se * k, g, d: D - 40, y: E.y + SUBE });
  }
  function encuadra2() {
    const l = vits(); Object.assign(QUIETA, { x: CX + 10, y: 270, z: -100, g: 0, d: 3050 }); if (!l.length) return QUIETA; const as = 0.2309 * Math.max(1.5, cam.aspect || 1.6), q = [[MX[0] - 40, 268], [MX[1] + 40, 268]]; let arr = 0; // los bordes, con su fondo, y lo más alto
    for (const v of l) { for (const s of [-1, 1]) q.push([v.x + s * (v.M.w / 2 + (v.M.orden ? 24 : 50)), v.z + v.M.d / 2]); arr = Math.max(arr, SUELO + v.M.h + 45, ...hijos(v).filter((o) => o.M && o.s === `v${v.id}-${v.M.estantes.length - 1}`).map((o) => SUELO + v.M.h + 100 + Math.min(420, o.M.h * o.e))); }
    const x = (Math.min(...q.map((e) => e[0])) + Math.max(...q.map((e) => e[0]))) / 2; let d = Math.max(3400, ...q.map(([a, z]) => Math.abs(a - x) / as + z + 90)), y, p; // y de alto: atrás hasta que quepan los pies y lo de arriba
    for (;;) { p = Math.atan(265 / (d + 40)); y = Math.max(250, arr - 265 - (d - 35) * Math.tan(13 * GR - p)); if (d > 5200 || y + 265 - (d - 60) * Math.tan(13 * GR + p) < SUELO - 70) break; d += 40; } Object.assign(QUIETA, { x, y, d }); return QUIETA;
  }
  X.camara = (p, m, as, ox, oy, entera) => { const w = entera ? QUIETA : W, f = as < 1.5 ? Math.min(2.1, 1.5 / as) : 1; const D = w.d * f + 40; p.set(w.x + Math.sin(w.g) * D - 50 + ox * 190, w.y + 265 + oy * 110, w.z + Math.cos(w.g) * D); m.set(w.x, w.y, w.z); deCerca(p, m, as); };
  function mide() { const m = X.modo, c = X.sel, E = encuadra(), dentro = c && /^v/.test(c.s) ? 0.8 : 0.5; K.x = E.x; K.y = E.y; K.z = E.z; K.g = E.g; K.d = m === 'bandeja' ? E.d * 3600 / 3050 : E.d; K.sy = m === 'bandeja' ? 0.115 : m === 'ver' || m === 'disco' ? 0 : 0.05; { if (c && c.M && !c.def.suelo && !c.def.lado && !(E.g && Math.abs(meta(c).x) > 1800) && m !== 'bandeja' && !raton && !toque && X.disp !== 'raton') { const q = meta(c); K.x = lerp(CX, q.x, dentro); K.y = lerp(235, q.y + 60, dentro); K.d = 2250; K.z = -100; K.g = 0; } } }
  X.sube = () => W.sy;

  // ---------- Marca de lo elegido ----------
  const aro = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, toneMapped: false })); aro.renderOrder = 9; aro.visible = false; mundo.add(aro); X.grupos.push(aro);
  const rect = (s, w, h, r) => { const x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
  function marco(t) {
    const c = X.sel; aro.visible = !!(c && c.M && c.g && (X.modo === 'escena' || X.modo === 'mano')); if (!aro.visible) return; const M = c.M, p = c.def.pared; let w = M.w * c.e + 24, h = M.h * (c.def.balda ? 1 : c.e) + 24, x0, y0, z0;
    if (!p) { // lo que ocupa a la vista, llevado al plano de delante: así la rodea entera, también lo que asoma por arriba
      c.g.updateMatrixWorld(); const e8 = []; for (let i = 0; i < 8; i++) e8.push(V3(i & 1 ? M.w / 2 : -M.w / 2, i & 2 ? M.h : 0, i & 4 ? M.d / 2 : -M.d / 2).applyMatrix4(c.g.matrixWorld)); z0 = Math.max(...e8.map((v) => v.z)) + 2;
      const o = cam.position; for (const v of e8) v.sub(o).multiplyScalar((z0 - o.z) / v.z).add(o); const l = (n, f) => Math[f](...e8.map((v) => v[n])), a = l('x', 'min'), b = l('x', 'max'), d = l('y', 'min'), u = l('y', 'max'); w = Math.round((b - a) / 2) * 2 + 20; h = Math.round((u - d) / 2) * 2 + 20; x0 = (a + b) / 2; y0 = (d + u) / 2;
    }
    const k = w.toFixed() + '/' + h.toFixed();
    if (aro.userData.k !== k) { aro.userData.k = k; aro.geometry.dispose(); const s = rect(new T.Shape(), w, h, 14); s.holes.push(rect(new T.Path(), w - 9, h - 9, 10)); aro.geometry = new T.ShapeGeometry(s, 8); }
    aro.material.opacity = quieto() ? 0.95 : 0.8 + 0.2 * Math.sin(t * 4); aro.rotation.set(0, c.def.lado ? c.g.rotation.y : 0, p ? c.r : 0); if (c.def.lado) { aro.position.copy(c.g.position); aro.position.x -= (c.z > 0 ? 1 : -1) * 150; } else if (p) { aro.position.copy(c.g.position); aro.position.z += c.def.balda ? 192 : 20; } else aro.position.set(x0, y0, z0);
  }

  // 3.16.2: dónde se mueve algo con el cuarto quieto, en puntos del dibujo: [x, y desde abajo, ancho, alto]. null: hay que dibujarlo todo.
  X.vivos = (w, h) => {
    if (X.trae || X.modo === 'mano' || cosas.some((c) => c.M && c.M.vuela && c.M.vuela())) return null; const l = [], V8 = [];
    const cabe = () => { let a = 1, b = -1, d = 1, u = -1; for (const v of V8) { v.project(cam); a = Math.min(a, v.x); b = Math.max(b, v.x); d = Math.min(d, v.y); u = Math.max(u, v.y); } V8.length = 0; const x0 = Math.max(0, Math.floor(((a + 1) / 2) * w) - 6), x1 = Math.min(w, Math.ceil(((b + 1) / 2) * w) + 6), y0 = Math.max(0, Math.floor(((d + 1) / 2) * h) - 6), y1 = Math.min(h, Math.ceil(((u + 1) / 2) * h) + 6); if (x1 > x0 && y1 > y0) l.push([x0, y0, x1 - x0, y1 - y0]); };
    for (const c of cosas) {
      if (!c.g || !c.g.visible || !(c.M.vivo ? c.M.vivo() : c.M.anima || (c.k === 'lava' && !quieto()))) continue; const { w: W1, h: H1, d: D1 } = c.M, p = c.def.pared, m = 0.56;
      for (let i = 0; i < 8; i++) V8.push(V3(i & 1 ? W1 * m : -W1 * m, p ? (i & 2 ? H1 * m : -H1 * m) : i & 2 ? H1 * 1.1 : -4, p ? (i & 4 ? D1 : 0) : i & 4 ? D1 * m : -D1 * m).applyMatrix4(c.g.matrixWorld)); cabe();
    }
    if (aro.visible && !quieto()) { aro.updateMatrixWorld(); aro.geometry.computeBoundingBox(); const b = aro.geometry.boundingBox; for (let i = 0; i < 4; i++) V8.push(V3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y).applyMatrix4(aro.matrixWorld)); cabe(); } // el marco de lo elegido, que late
    return l;
  };

  let min = -1;
  X.paso = (dt, t, ejes) => {
    relojLava.value = quieto() ? 40 : t; if (X.modo === 'mano' && ejes) empuja(ejes[0], ejes[1], dt); const k = 1 - Math.exp(-dt * 16);
    for (const c of cosas) { if (!c.g) continue; if (c.M.anima) c.M.anima(dt); const m = meta(c), s = c.agarrada ? 16 : 0; if (c.p.distanceToSquared(m) > 0.02 || Math.abs(c.sube - s) > 0.05 || (c.def.pared ? c.g.rotation.z : c.g.rotation.y) !== c.r) { c.p.lerp(m, k); c.sube += (s - c.sube) * k; sitio(c); } }
    maq.k = quieto() ? +!!maq.si : lim(maq.k + (maq.si ? dt : -dt) / 0.9, 0, 1); maq.j = quieto() ? +!!maq.juega : lim(maq.j + (maq.juega ? dt : -dt) / 0.8, 0, 1); cerca.k = quieto() ? +(X.modo === 'disco') : lim(cerca.k + (X.modo === 'disco' ? dt : -dt) / 0.9, 0, 1); MUS.paso(); pinta5(); marco(t); mide(); const q = 1 - Math.exp(-dt * 5.5); for (const n in K) W[n] += (K[n] - W[n]) * q; rotulo();
    C4.turno();
    if (C4.est.luz === 'hora') { const h = new Date().getMinutes(); if (h !== min) { min = h; const n = C4.cambios; C4.luz(); alumbra(); C4.cambios = n; X.rehaz = true; } }
  };
  X.entra = (vacio, sinBandeja) => { ({ L: LISTA, de } = catalogo(B)); delete hoja.dataset.c; pila = []; if (vacio) X.cat = CATS.length - 1; if (!sinBandeja) va('bandeja'); };
  X.alumbra = alumbra;
  X.corta = () => { MUS.cierra(); solo = false; aire = null; if (X.modo === 'mano') cancela(); toque = null; raton = false; lienzo.style.cursor = ''; va('ver'); };
  // 4.1.0: las cajas que envuelven lo que has puesto, para que la cámara suelta no se meta dentro.
  X.bultos = () => cosas.filter((c) => c.g && c.g.visible && c.M).map((c) => { if (c.def.lado) { const w = ladoX(c.z > 0 ? 1 : -1), a = c.M.w / 2, b = c.M.h / 2; return { x: [w - c.M.d, w + c.M.d], y: [c.y - b, c.y + b], z: [c.x - a, c.x + a] }; } const q = caja(c), h = c.M.h * c.e; if (c.def.pared) return { x: [q[0], q[1]], y: [q[2], q[3]], z: [ZT, ZT + c.M.d] }; const y = meta(c).y; return { x: [q[0], q[1]], y: [y, y + h], z: [q[2], q[3]] }; });
  X.lados = () => { const l = vits().map((c) => c.x); for (const c of cosas) if (c.def.lado) l.push(ladoX(c.z > 0 ? 1 : -1)); return [Math.min(-1350, ...l), Math.max(1530, ...l)]; };
  X.libre = (c) => libre(c, casaDe(c), c.x, c.def.pared ? c.y : c.z); X.va = va; X.pone = pone; X.toma = toma; X.asienta = asienta; X.foto2 = foto2; X.empuja = empuja; X.caja = caja; X.mide = () => { mide(); Object.assign(W, K); }; X.lista = () => LISTA; X.cambia = (g) => { for (const c of cosas) if (c.def.g === g && !c.agarrada) c.lista = monta(c).then(() => { const s = sup(c.s); if (c.era || c.def.pared || !c.M || !s || libre(c, s, c.x, c.z)) return; const h = hueco(c, s, c.x, c.z); if (h) { [c.x, c.z] = h; sitio(c, 1); guarda(); } }).catch(() => {}); }; // 3.12.1: otra portada
  X.refresca = () => { ({ L: LISTA, de } = catalogo(B)); if (perdidas.length) return pone(foto2()); return null; };
  return X;
}
