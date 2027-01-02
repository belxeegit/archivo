// relicario 3.8.0 — Decorar el setup: coger cosas de la bandeja, moverlas por el mueble, la tele, las baldas y la pared, girarlas, cambiarles el tamaño y quitarlas.
import * as T from '../vendor/three/three.module.min.js';
import { CX, MX, ZT, HU, SUELO, sombra, ladoX, MADERAS, PAREDES, TIRAS, LUCES, TIEMPOS, ACABADOS, SUELOS, ALFOMBRAS, listas } from './cuarto.js';
import { catalogo, CATS, norma, dice, reloj as relojLava, DE_LOMO, APOYADO, TUMBADA } from './cosas.js';
import { visor } from './album-ver.js';
import { juegosPara, conEstos, CABEN } from './balda-llena.js';
import { elector } from './elige-juegos.js';
import { ejemplos } from './ejemplos.js';
import { usa as usaDiscos, panel } from './tocadiscos.js';
import { TELES } from './teles.js';
import { VISTAS } from './ventana.js';
import { luzSuave } from './luz.js';
import { TECHOS } from './techo.js';
import { llueve } from './lluvia.js';
import { afuera, NIVEL } from './afuera.js';
import { polvo } from './polvo.js';
import { racha } from './brisa.js';
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), GR = Math.PI / 180, quieto = () => document.documentElement.classList.contains('reduce-motion'), TOPE = 120;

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
  const FS = { id: 'suelo', y: SUELO, x0: ladoX(-1) + 18, x1: ladoX(1) - 18, z0: ZT + 18, z1: 2450, alto: 1e4 }, BORDES = [MX[0] - 14, MX[1] + 14], vits = () => cosas.filter((c) => c.def.suelo && c.M && !c.def.plano), carga = (c) => !!(c.def.balda || c.def.suelo || (c.M && c.M.estantes)), // carga: puede llevar cosas encima
     sitios = (c) => (c.def.suelo ? [FS] : sups().filter((s) => s !== FS)), casaDe = (c) => MUROS[c.s] || sup(c.s) || (c.def.suelo ? FS : FIJAS[0]);
  // 5.11.0: las paredes de los lados también se decoran y los muebles se giran. En ellas «x» es el sitio a lo largo de la pared (de la tele hacia ti) y «s», cuál es.
  const MUROS = { pi: { id: 'pi', muro: -1 }, pd: { id: 'pd', muro: 1 } }, muro = (s) => (s === 'pi' ? -1 : s === 'pd' ? 1 : 0), C90 = Math.PI / 2, recto = (a) => Math.round(a / C90) * C90;
  // Dónde está puesto algo con baldas y hacia dónde mira: [x, y, z, giro].
  const base = (c) => { const l = c.def.lado ? (c.z > 0 ? 1 : -1) : c.def.pared ? muro(c.s) : 0; return l ? [ladoX(l), c.y, c.x, -l * C90] : c.def.pared ? [c.x, c.y, ZT, 0] : [c.x, SUELO, c.z, recto(c.r)]; }, gira2 = (x, z, a) => { const co = Math.cos(a), se = Math.sin(a); return [x * co + z * se, z * co - x * se]; };
  // A qué lado del cuarto hay que mirar para verlo: -1, 0 (de frente) o 1. ya: el lado al que se mira ahora, para no ir y venir en la raya.
  function zona(c, ya = 0) { if (c.def.lado) return 0; const l = muro(c.s); if (l) return l; if (c.def.pared) return 0; if (!c.def.suelo) { const s = sup(c.s); return (s && s.zona) || 0; } const d = c.x - CX, k = d < 0 ? -1 : 1, a = Math.abs(d), q = Math.abs(Math.sin(recto(c.r))) > 0.5; return (a > (ya ? 700 : 850) && c.z > (ya ? 180 : 380)) || (q && !c.def.plano && a > 1300) ? k : 0; }
  function desde(c, s, id) { const [ox, oy, oz, a] = base(c), e = [[s.x0, s.z0], [s.x1, s.z1]].map(([x, z]) => gira2(x, z, a)), xs = e.map((q) => ox + q[0]), zs = e.map((q) => oz + q[1]); return { ...s, id, v: c, y: oy + s.y, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), giro: c.def.lado ? 0 : a, zona: zona(c) }; }
  const sups = () => [...(X.sinTecho ? FIJAS.filter((s) => s.id !== 'tv') : FIJAS), ...cosas.filter((c) => c.def.balda && c.M).map((c) => ({ ...desde(c, { y: 13, x0: -c.def.balda * c.e / 2 + 3, x1: c.def.balda * c.e / 2 - 3, z0: 6, z1: 188, alto: 1e4 }, 'b' + c.id), v: undefined })), ...cosas.filter((c) => c.M && c.M.estantes).flatMap((c) => c.M.estantes.map((s, i) => desde(c, s, `v${c.id}-${i}`))), FS], sup = (id) => sups().find((s) => s.id === id);
  const giroDe = (c) => { const s = c.def.pared || c.def.suelo ? null : sup(c.s); return s ? s.giro || 0 : c.giro || 0; };
  // Los juegos tumbados se apilan: cada uno descansa en los que se pusieron antes debajo de él, así que al quitar uno los demás bajan solos.
  const enPila = (c) => !!c.def.g && c.v === TUMBADA && !!c.M, apilan = (a, b, x = a.x, z = a.z) => enPila(a) && enPila(b) && Math.abs(x - b.x) < 62 * Math.min(a.e, b.e) && Math.abs(z - b.z) < 62 * Math.min(a.e, b.e);
  function alza(c, x = c.x, z = c.z, s = c.s) { if (!enPila(c)) return 0; const l = [], sobre = (q, u, v) => l.reduce((y, [o, t]) => (t > y && apilan(q, o, u, v) ? t : y), 0); for (const o of cosas) { if (o === c) break; if (o.s === s && enPila(o)) l.push([o, sobre(o, o.x, o.z) + o.M.h * o.e + 0.2]); } return sobre(c, x, z); } // de abajo arriba y una sola vez cada uno: con pilas altas, volver a empezar por cada uno no acababa nunca
  const arriba = (c) => { const i = cosas.indexOf(c); if (i >= 0 && i < cosas.length - 1) { cosas.splice(i, 1); cosas.push(c); } }; // lo que se coge va encima
  // Al cambiar de balda, lo que estaba de frente sigue de frente.
  function aSitio(c, s) { c.r += (s.giro || 0) - giroDe(c); c.giro = s.giro || 0; c.s = s.id; }
  // Lo que lleva encima va con él, también si gira o cambia de pared.
  function conHijos(c, f) { const a = base(c), l = carga(c) ? hijos(c) : []; f(); const b = base(c); for (const o of l) { const [x, z] = gira2(o.x - a[0], o.z - a[2], -a[3]), [u, v] = gira2(x, z, b[3]); o.x = b[0] + u; o.z = b[2] + v; o.r += b[3] - a[3]; } }
  // Lo que no se puede pisar encima del mueble: la tele, la consola y el sitio donde se queda la caja del juego.
  // Con una tele plana, lo que ocupa ella.
  const ocupa = () => (X.t.id === 'plana' ? [[CX - 348, CX + 348, -335, -205], [CX - 180, CX + 180, -335, -90]] : X.t.zona ? X.t.zona.map(([a, b, c, d]) => [CX + a, CX + b, c, d]) : [[bt.min.x, bt.max.x, bt.min.z, bt.max.z]]), ZONA = [[CX - 200, CX + 180, -130, 262], [CX + 180, CX + 410, 30, 262]], FIJO = { suelo: [[...BORDES, -600, 290]], get mesa() { return [...ocupa(), ...ZONA]; } };
  const caja = (c, x = c.x, z = c.z, y = c.y) => { const M = c.M; if (c.def.pared) return [x - M.w * c.e / 2, x + M.w * c.e / 2, y - M.h * (c.def.balda ? 1 : c.e) / 2, y + M.h * (c.def.balda ? 1 : c.e) / 2]; const co = Math.abs(Math.cos(c.r)), se = Math.abs(Math.sin(c.r)), a = (co * M.w + se * M.d) * c.e / 2, b = (se * M.w + co * M.d) * c.e / 2; return [x - a, x + a, z - b, z + b]; };
  const pisa = (a, b, g) => a[0] < b[1] + g && a[1] > b[0] - g && a[2] < b[3] + g && a[3] > b[2] - g;
  // Lo de pie, visto de frente, y si toca lo que cuelga en la pared justo detrás.
  const alzado = (c, x = c.x) => { const q = caja(c, x); return [q[0], q[1], SUELO, SUELO + c.M.h]; }, choca = (v, z, p) => !muro(p.s) && !v.def.plano && caja(v, v.x, z)[2] < ZT + p.M.d * p.e;
  // 4.15.0: con más muebles, lo de una balda puede dar con lo de otra o con lo que hay encima. Se mira el bulto entero cuando hay un mueble con baldas de por medio.
  const vol = (c, s, x = c.x, y = c.def.pared ? c.y : c.z) => { if (c.def.lado) { const l = c.z > 0 ? 1 : -1, w = ladoX(l); return [Math.min(w, w - l * 130), Math.max(w, w - l * 130), 49, 1330, x - 1090, x + 1090]; } const q = caja(c, x, y, y), l = c.def.pared ? (s ? s.muro || 0 : muro(c.s)) : 0; if (l) { const w = ladoX(l), f = w - l * c.M.d * c.e; return [Math.min(w, f), Math.max(w, f), q[2], q[3], q[0], q[1]]; } if (c.def.pared) return [...q, ZT, ZT + c.M.d * c.e]; const b = (c.def.suelo ? SUELO : s ? s.y : 0) + (s ? alza(c, x, y, s.id) : 0); return [q[0], q[1], b, b + c.M.h * c.e, q[2], q[3]]; };
  const chocan = (a, b) => a[0] < b[1] - 2 && a[1] > b[0] + 2 && a[2] < b[3] - 2 && a[3] > b[2] + 2 && a[4] < b[5] - 2 && a[5] > b[4] + 2, en = (o, c) => o.s.startsWith(`v${c.id}-`) || o.s === 'b' + c.id;
  let cerca3 = null; const bultos3 = (c) => cosas.filter((o) => o !== c && o.M && (!o.def.lado || c.def.suelo || c.def.pared) && !o.def.plano && !en(o, c)).map((o) => [o, vol(o, o.def.pared || o.def.suelo ? null : sup(o.s))]); // cerca3: lo de alrededor, medido una vez por búsqueda
  function despejado(c, s, x, y) {
    if (c.def.plano) return true; const l = cerca3 || bultos3(c), a = vol(c, s, x, y), m = !!c.M.estantes, v = m || !!s.v || !!s.muro || !!c.def.zona; for (const [o, b] of l) if (!(o.def.lado && o === s.v) && (v || o.M.estantes || o.def.zona || muro(o.s) || /^v/.test(o.s)) && !(s.v === o || s.id === 'b' + o.id) && chocan(a, b)) return false;
    if (m && c.def.pared && !s.muro && chocan(a, [bt.min.x, bt.max.x, bt.min.y, bt.max.y, bt.min.z, bt.max.z])) return false; // la tele, que las grandes suben hasta la pared
    if (!m || (c.def.pared && (s.muro || 0) !== muro(c.s))) return true; const dx = s.muro ? 0 : x - c.x, dy = c.def.pared ? y - c.y : 0, dz = s.muro ? x - c.x : c.def.pared ? 0 : y - c.z; return !hijos(c).some((h) => { if (!h.M) return false; const q = vol(h, sup(h.s)), t = c.era3 && gira2(h.x - c.era3[0], h.z - c.era3[2], recto(c.r) - c.era3[3]), mx = t ? x + t[0] - h.x : dx, mz = t ? y + t[1] - h.z : dz; /* era3: cruzando el cuarto también se da la vuelta */ q[0] += mx; q[1] += mx; q[2] += dy; q[3] += dy; q[4] += mz; q[5] += mz; return l.some(([, b]) => chocan(q, b)); });
  }
  // La ventana va en una pared de los lados, donde no hay nada más: x es su sitio a lo largo de esa pared y z, el lado (-1 izquierda, 1 derecha).
  const largo = (c, x) => lim(x, ZT + c.M.hueco[0] + 355, 1460 - c.M.hueco[0]);
  const tapada = (c, x) => { const a = vol(c, null, x); return bultos3(c).some(([o, b]) => (muro(o.s) || o.def.suelo) && chocan(a, b)); };
  const libre = (c, s, x, y) => c.def.lado ? Math.abs(largo(c, x) - x) < 1 && !tapada(c, x) : libre2(c, s, x, y) && despejado(c, s, x, y);
  function hueco(c, s, x, y) { if (c.def.lado) { for (let d = 0; d < 1600; d += 20) for (const k of d ? [-1, 1] : [1]) { const u = largo(c, x + k * d); if (!tapada(c, u)) return [u, c.def.lado]; } return null; }
    if (!c.def.pared && c.M.h * c.e > s.alto) return null; cerca3 = bultos3(c); const r0 = c.r; if (!c.def.pared && !c.def.suelo) c.r += (s.giro || 0) - giroDe(c); try { return hueco2(c, s, x, y); } finally { cerca3 = null; c.r = r0; } }
  const LP = (s) => (s.muro ? [-560, 2300, -200, 1330] : [-1500, 1700, 18, 1330]); // hasta dónde se cuelga en cada pared
  function libre2(c, s, x, y) { // y: fondo en las superficies, altura en la pared
    if (c.def.pared) { const q = caja(c, x, 0, y), [a, b, d, e] = LP(s), l = s.muro || 0; if (q[0] < a || q[1] > b || q[2] < d || q[3] > e) return false; return !cosas.some((o) => o !== c && o.M && !o.def.lado && (o.def.pared ? muro(o.s) === l && pisa(q, caja(o), 6) : !l && o.def.suelo && choca(o, o.z, c) && pisa(q, alzado(o), 4))); }
    const q = caja(c, x, y); if (c.M.h * c.e + alza(c, x, y, s.id) > s.alto) return false; const g = Math.min(4, (s.z1 - s.z0 - (q[3] - q[2])) / 2); // lo que es más hondo que su sitio puede asomar por delante
    if (q[0] < s.x0 || q[1] > s.x1 || (g >= 0 ? q[2] < s.z0 || q[3] > s.z1 : Math.abs((q[2] + q[3]) / 2 - (s.z0 + s.z1) / 2) > 14)) return false;
    if (c.def.suelo && !c.def.plano && q[2] > 262 && c.M.h > 480 && q[1] > -620 && q[0] < 800) return false; // delante de la tele, solo lo bajito
    if (c.def.suelo && cosas.some((o) => o.M && o.def.pared && !o.def.lado && choca(c, y, o) && pisa(caja(o), alzado(c, x), 4))) return false;
    return !(FIJO[s.id] || []).some((f) => pisa(q, f, 2)) && !cosas.some((o) => o !== c && o.M && !o.def.pared && o.s === s.id && !!o.def.plano === !!c.def.plano && !apilan(c, o, x, y) && pisa(q, caja(o), junta(c, o)));
  }
  const junta = (a, b) => (a.def.g && b.def.g ? 0.4 : 1.5); // los juegos, pegados
  // El hueco libre más cercano a donde apuntas.
  function hueco2(c, s, x, y) {
    if (c.def.pared) { const w = c.M.w * c.e / 2, h = c.M.h * (c.def.balda ? 1 : c.e) / 2; const [a, b, d, e] = LP(s); x = lim(x, a + w, b - w); y = lim(y, d + h, e - h); } else { const q = caja(c, 0, 0); x = lim(x, s.x0 + q[1] + 0.1, s.x1 - q[1] - 0.1); const a = s.z0 + q[3] + 0.1, b = s.z1 - q[3] - 0.1; y = a > b ? (s.z0 + s.z1) / 2 : lim(y, a, b); }
    if (libre(c, s, x, y)) return [x, y]; if (c.def.suelo && y - caja(c, 0, 0)[3] < 292) { const m = caja(c, 0, 0)[1] + 3, l = [BORDES[0] - m, BORDES[1] + m].sort((a, b) => Math.abs(a - x) - Math.abs(b - x)); if (x > l[0] - 1 && x < l[1] + 1 || x > l[1] - 1 && x < l[0] + 1) x = l[0]; if (libre(c, s, x, y)) return [x, y]; } for (let R = 6; R < 900; R += R < 80 ? 6 : 16) { const n = Math.max(12, Math.round(R / 5)); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, u = x + Math.cos(a) * R, v = y + Math.sin(a) * R; if (libre(c, s, u, v)) return [u, v]; } } return null;
  }

  // ---------- Cosas puestas ----------
  const G = new T.Group(); mundo.add(G); const somTele = sombra(1, 1), ponSombra = () => { const q = sombra(bt.max.x - bt.min.x - 60, bt.max.z - bt.min.z - 60); somTele.scale.copy(q.scale); q.geometry.dispose(); somTele.position.set(CX, 0.8, (bt.min.z + bt.max.z) / 2); }; ponSombra(); mundo.add(somTele);
  const luces = Array.from({ length: 5 }, () => { const l = new T.PointLight(0xffffff, 0, 1300, 1.75); l.visible = false; sc.add(l); return l; }); X.grupos = [G, somTele]; X.luces = luces;
  const luz = (X.luz = luzSuave({ r, sc, mundo, C4, X })); luz.viste(C4.R); const ui2 = () => (B.config && B.config.ui) || {}; luz.quiere = () => ui2().setupLuz !== false; // 5.11.0
  const motas = polvo({ C4, X }); X.motas = motas; // polvo en el aire, que también se quita en Ajustes
  // Una textura por vez a la gráfica, para que poner algo no dé un tirón.
  async function sube(o) { const l = new Set(); o.traverse((q) => { if (q.isMesh) for (const m of [].concat(q.material)) for (const k in m) if (m[k] && m[k].isTexture && m[k].image) l.add(m[k]); }); for (const t of l) { r.initTexture(t); await new Promise((ok) => setTimeout(ok, 6)); } }
  const tira = (M) => { if (M && M.tira) M.tira(); };
  // otro: { k, def, v… } si a la vez pasa a ser otra cosa (de la peana a la pared); se cambia cuando el modelo nuevo ya está.
  async function monta(c, otro) {
    const my = (c.tok = (c.tok || 0) + 1), q = { ...c, ...otro }, M = await q.def.haz(q.v, C4, q); if (!M) throw new Error('sin modelo'); if (c.tok !== my || c.fuera) { tira(M); return; } const g = new T.Group(); g.add(M.o); luz.viste(M.o); if (!q.def.pared) { c.som = sombra(M.w, M.d, 0.6); c.som.position.y = 0.7; g.add(c.som); }
    if (!X.cargando) { if (r.compileAsync) await r.compileAsync(g, cam, sc).catch(() => null); await sube(g); if (c.tok !== my || c.fuera) { tira(M); return; } }
    if (otro) Object.assign(c, otro); if (c.g) { G.remove(c.g); tira(c.M); } c.M = M; c.g = g; G.add(g); sitio(c, 1); alumbra();
  }
  const mira = V3(); function meta(c, v = mira) { if (c.def.lado) return v.set(ladoX(c.z > 0 ? 1 : -1), c.y, c.x); const w = muro(c.s); if (w) return v.set(ladoX(w) - w, c.y, c.x); if (c.def.pared) return v.set(c.x, c.y, ZT + 1); const s = sup(c.s); return v.set(c.x, (s ? s.y : 0) + alza(c), c.z); }
  // Lo que se amolda (un gato) sigue la forma del cojín donde esté, y su sombra de contacto con él.
  function amolda(c) {
    const v = /^v(\d+)-/.exec(c.s), m = v && cosas.find((o) => o.id === +v[1] && o.M), f = m && m.M.mullido, b = f && [m.x, 0, m.z, m.r], q = f ? [m.id, c.x - b[0], c.z - b[2], c.r - b[3], c.e].map((n) => +n.toFixed(3)).join() : ''; if (c.M.posado === q) return; c.M.posado = q;
    const en = f && ((x, z) => { const [u, w] = gira2(x * c.e, z * c.e, c.r), [i, j] = gira2(c.x + u - b[0], c.z + w - b[2], -b[3]); return f(i, j) / c.e; }); c.M.posa(en); if (!c.som) return;
    if (!c.som.userData.suya) { const g = (c.som.geometry = new T.PlaneGeometry(1, 1, 28, 28)), t = c.M.tira; c.som.userData.suya = 1; c.M.tira = () => { t(); g.dispose(); }; } const p = c.som.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, en ? en(p.getX(i) * c.som.scale.x, -p.getY(i) * c.som.scale.y) + 0.4 : 0); p.needsUpdate = true;
  }
  function sitio(c, ya) { if (!c.g) return; if (c.M.posa) amolda(c); if (c.M.vaSitio) { const s = /^h/.test(c.s) && sup(c.s); c.M.vaSitio(s ? s.alto / c.e : 0); } const p = meta(c); if (ya || !c.p) c.p = p.clone(); c.g.position.copy(c.p); c.g.position.y += c.sube || 0; if (c.def.lado) { c.g.rotation.set(0, c.z > 0 ? -Math.PI / 2 : Math.PI / 2, 0); c.g.position.y = c.p.y; } else if (c.def.pared) { const l = muro(c.s); c.g.rotation.set(0, -l * C90, c.r); if (l) c.g.position.x -= l * (c.sube || 0) * 1.5; else c.g.position.z += (c.sube || 0) * 1.5; } else c.g.rotation.set(0, c.r, 0); if (c.def.balda) c.g.scale.set(c.e, 1, 1); else c.g.scale.setScalar(c.e); c.g.visible = !(X.sinTecho && c.s === 'tv') && !c.fuera2; if (c.M.hueco) C4.ventana(c.p.z, c.p.y, c.z > 0 ? 1 : -1, c.M.hueco); if (ya) C4.sucio(); else C4.roce(); }
  function alumbra() { const l = cosas.filter((c) => c.M && c.M.luz && !(X.sinTecho && c.s === 'tv')).sort((a, b) => (a.M.luz.vela || 0) - (b.M.luz.vela || 0)).filter((c, i, a) => !c.M.luz.vela || i < 3 || !a[i - 3].M.luz.vela), k = lerp(0.4, 1, C4.V.noche); luces.forEach((q, i) => { const c = l[i]; q.intensity = 0; if (!c) return; q.distance = c.M.luz.lejos || 1300; q.decay = c.M.luz.cae || 1.75; q.color.set(c.M.luz.col); q.intensity = c.M.luz.f * k; q.userData.c = c; }); C4.ancho(Math.max(1500, ...vits().map((v) => Math.abs(v.x - CX) + 260)), Math.max(1300, ...vits().filter((v) => v.M.estantes).map((v) => SUELO + v.M.h + 160)), vits().some((v) => v.z > 300) ? -1750 : -1000); }
  const pinta5 = () => luces.forEach((q) => { const c = q.userData.c; if (q.intensity && c && c.g) { q.position.set(...c.M.luz.p).multiplyScalar(c.e).applyQuaternion(c.g.quaternion).add(c.g.position); } });
  function crea(d) { const def = de(d); if (!def) return null; const c = { id: d.id || sig++, k: d.k, def, s: d.s || (def.pared ? 'pared' : def.suelo ? 'suelo' : 'mesa'), x: d.x || 0, y: d.y || 0, z: d.z || 0, r: d.r || 0, e: d.e || 1, v: d.v || 0, t: d.t || 0, j: d.j, sube: 0 }; sig = Math.max(sig, c.id + 1); cosas.push(c); c.lista = monta(c).catch((e) => { console.warn('setup:', d.k, e); c.mal = true; }); return c; }
  function borra(c) { c.fuera = true; if (c.g) { G.remove(c.g); if (c.M.hueco) C4.ventana(null); tira(c.M); } const i = cosas.indexOf(c); if (i >= 0) cosas.splice(i, 1); if (X.sel === c) X.sel = null; alumbra(); C4.sucio(); }
  // Al quitar o encoger una balda, lo que tenía encima baja al mueble; si no cabe, se quita.
  function recoge() { for (const c of [...cosas]) if (!c.def.pared && c.M && !(X.sinTecho && c.s === 'tv')) { const s = sup(c.s); if (s && c.x > s.x0 - 20 && c.x < s.x1 + 20) continue; const h = hueco(c, FIJAS[0], c.x, 150); if (h) aSitio(c, FIJAS[0]); const q = h || enOtra(c); if (q) [c.x, c.z] = q; else borra(c); } }

  // ---------- Guardar y deshacer ----------
  const num = (v, n) => +v.toFixed(n), deJuego = (c) => (c.def.g ? { p: c.def.g.platform, n: norma(c.def.g.title) } : {});
  const foto2 = () => JSON.stringify({ v: 1, c: C4.est, l: [...cosas.filter((c) => c !== nuevo).map((c) => { const q = c.era || c; return { id: c.id, k: c.k, ...deJuego(c), s: q.s, x: num(q.x, 1), y: num(c.y, 1), z: num(q.z, 1), r: num(c.r, 3), e: num(c.e, 2), v: c.v, ...(c.t ? { t: 1 } : {}), ...(c.j ? { j: 1 } : {}) }; }), ...perdidas] });
  const guarda = () => guardaEn(JSON.parse(foto2())), apunta = (s = foto2()) => { if (pila[pila.length - 1] !== s) pila.push(s); if (pila.length > 60) pila.shift(); };
  async function pone(txt) {
    const d = typeof txt === 'string' ? JSON.parse(txt) : txt, ids = new Map(d.l.map((q) => [q.id, q])); C4.pon(d.c); await traeTele(); for (const c of [...cosas]) { if (!ids.has(c.id) || ids.get(c.id).k !== c.k) borra(c); else c.era = null; } perdidas = [];
    for (const q of d.l) { const c = cosas.find((o) => o.id === q.id && o.k === q.k); if (!c) { if (!crea(q)) { perdidas.push(q); sig = Math.max(sig, (q.id || 0) + 1); } continue; } const v = c.v !== q.v || (c.t || 0) !== (q.t || 0); c.t = q.t || 0; c.j = q.j; for (const k of ['s', 'x', 'y', 'z', 'r', 'e', 'v']) c[k] = q[k]; if (v) c.lista = monta(c).catch(() => { c.mal = true; }); }
    const pos = new Map(d.l.map((q, i) => [q.id, i])); cosas.sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9)); // las pilas, en su orden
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
    if (X.t === t) return; X.t = t; luz.viste(t.R); X.sinTecho = !(t.id === 'tubo' || t.techo); mideTele(t); Object.assign(FIJAS[1], { y: TV.y, x0: TV.x0, x1: TV.x1, z0: TV.z0, z1: TV.z1 }); somTele.visible = !t.plana; ponSombra(); acomoda();
  };
  // La tele que diga la configuración. Si su modelo no carga, se queda la de cada consola.
  async function traeTele() { X.tele((await ponTele(C4.est.tele || 'auto')) || (await ponTele('auto'))); }
  function deshaz() { const a = foto2(); let s = pila.pop(); if (s === a) s = pila.pop(); if (!s) return; X.sel = null; pone(s); guarda(); suena('paso'); if (X.modo === 'escena') va('bandeja'); bandeja(); }

  // ---------- Coger, mover y soltar ----------
  const mano = { x: 0, y: 0, emp: 0 };
  function va(m) { X.modo = m; if (m === 'ver') X.lado = 0; ui.dataset.modo = m; if (m === 'ver' || m === 'bandeja') X.sel = null; if (m === 'bandeja') bandeja(); B.hints(); }
  function agarra(c) { antes = foto2(); if (enPila(c)) arriba(c); c.era = null; X.sel = c; c.agarrada = true; mano.x = c.x; mano.y = c.def.pared ? c.y : c.z; mano.emp = mano.lado = 0; mano.tope = -1e9; c.de = { s: c.s, x: c.x, y: c.y, z: c.z, r: c.r, e: c.e, k: c.k, def: c.def, v: c.v, t: c.t }; va('mano'); suena('sube'); }
  // Si encima del mueble no cabe, a la primera superficie donde sí.
  function enOtra(c) { for (const s of sitios(c)) { const h = s.id === 'mesa' ? null : hueco(c, s, c.x, (s.z0 + s.z1) / 2); if (h) { if (c.def.suelo) c.s = s.id; else aSitio(c, s); return h; } } return null; }
  // Algo grande para la pared: si cerca no cabe, en cualquier otro trozo de pared.
  function lejos(c) { if (muro(c.s)) { for (const x of [200, 1400, 800, -300]) for (const y of [700, 350, 1050, 0]) { const h = hueco(c, MUROS[c.s], x, y); if (h) return h; } return null; } for (const x of [-1200, 1400, -400, 500]) for (const y of [700, 350, 1050]) { const h = hueco(c, FIJAS[0], x, y); if (h) return h; } return null; }
  // De pie, al lado del mueble que tape menos cosas de la pared.
  // Lo que va contra la pared se queda pegado a ella: si al lado ya hay algo, se corre hacia fuera en vez de salir por delante.
  function contraPared(c, x) { const z = FS.z0 + caja(c, 0, 0)[3] + 0.1, d = x < CX ? -8 : 8; cerca3 = bultos3(c); try { for (let u = x; u > FS.x0 && u < FS.x1; u += d) if (libre(c, FS, u, z)) return [u, z]; } finally { cerca3 = null; } return null; }
  function alLado(c) { const m = c.M.w / 2 + (c.def.pegado ? 14 : 60), l = [BORDES[1] + m, BORDES[0] - m].map((x) => { const h = c.def.pegado ? contraPared(c, x) : hueco(c, FS, x, -210); return h && [cosas.filter((o) => o.M && !o.def.lado && (o.def.pared ? pisa(caja(o), alzado(c, h[0]), 0) : 0)).length + Math.abs(h[0] - x) / 400, h]; }).filter(Boolean).sort((a, b) => a[0] - b[0]); return l.length ? l[0][1] : null; }
  // Llenando la vitrina: lo siguiente que coges va a la misma balda o, si no cabe, a otra de la misma.
  function aVitrina(c) { const a = X.us && sup(X.us); if (!a || !a.v) return null; const l = sups().filter((s) => s.v === a.v); for (const s of [a, ...(a.v.M.orden || [2, 1, 3, 0, 4]).map((i) => l[i]).filter((s) => s !== a)]) { const h = hueco(c, s, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2); if (h) { aSitio(c, s); return h; } } return null; }
  // Pegado a la pared de ese lado (o a las cortinas), lo más cerca posible de u, corriéndose por ella.
  function alMuro(c, l, u) { const a = caja(c, 0, 0)[1]; cerca3 = bultos3(c); try { for (let d = 0; d < 1500; d += 15) for (const k of d ? [-1, 1] : [1]) for (const sep of [18.2, 131]) { const x = ladoX(l) - l * (a + sep); if (libre(c, FS, x, u + k * d)) return [x, u + k * d]; } } finally { cerca3 = null; } return null; }
  // Un mueble de pie, con lo que lleve encima, al otro lado del cuarto, como en un espejo: lo que estaba contra una pared queda contra la otra. Hace falta porque por el medio, delante de la tele, lo alto no pasa.
  const cruzable = (c) => !!(c && c.M && c.def.suelo && !c.def.plano);
  function otroLado(c) {
    const l = c.x < CX ? 1 : -1, r0 = c.r, a = foto2(), junto = Math.abs(ladoX(-l) - c.x) - caja(c, 0, 0)[1] < 180; c.era3 = base(c); c.r = -r0; let h = junto ? alMuro(c, l, c.z) : null; if (!h) { h = hueco(c, FS, 2 * CX - c.x, c.z); if (h && (h[0] - CX) * l < 500) h = alMuro(c, l, c.z); } c.r = r0; c.era3 = null;
    if (!h) { avisa('Al otro lado no cabe: aparta o quita algo'); return false; } conHijos(c, () => { c.r = -r0; [c.x, c.z] = h; }); sitio(c, 1); for (const o of hijos(c)) sitio(o, 1);
    if (X.modo === 'escena') { apunta(a); guarda(); } else { mano.x = c.x; mano.y = c.z; } alumbra(); suena('paso'); B.hints(); return true;
  }
  // A uno de los lados del cuarto: de espaldas a la pared o donde pida cada mueble. Lo alto, mejor donde no hay ventana.
  function enZona(c, lado) {
    const z = c.def.zona || { u: 560, r: 90 }, w = cosas.find((o) => o.def.lado && o.M), v = w ? (w.z > 0 ? 1 : -1) : 1, l2 = lado ? [lado, -lado] : c.M.h > 700 ? [-v, v] : [v, -v];
    for (const l of l2) { c.r = -l * z.r * GR; let h = z.x ? null : alMuro(c, l, z.u); h = h || hueco(c, FS, ladoX(l) - l * (z.x || caja(c, 0, 0)[1] + 18), z.u); if (h && (h[0] - CX) * l > 500) return h; } return null;
  }
  // Mirando a un lado, lo que coges va a lo que haya allí; si no hay dónde, al mueble de la tele.
  function enLado(c) { for (const s of X.lado ? sups().filter((q) => q.zona === X.lado) : []) { const h = hueco(c, s, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2); if (h) { aSitio(c, s); return h; } } return null; }
  async function toma(def, conRaton) {
    if (X.trae) return; if (cosas.length >= TOPE) { avisa(`Caben ${TOPE} cosas: quita alguna antes`); return; } if (def.unica && cosas.some((c) => c.k === def.k)) { avisa('Solo cabe una ventana: mueve la que tienes'); return; } X.trae = true; antes = foto2(); const otroJ = def.g && X.ult && cosas.some((q) => q.id === X.ult) ? X.uv : 0, [d0, v0] = def.ini ? def.ini() : [def, otroJ === 2 && !def.otra(1) ? 0 : otroJ], llena0 = def.llena, c = crea({ k: d0.k, v: v0, t: d0.cat === 'figuras' ? 1 : 0, x: def.lado ? 520 : X.ux ?? CX - 420, y: 560, z: def.lado ? -1 : 120 }); if (c) { nuevo = c; await c.lista; } if (c && c.M && def.g && X.ur) c.r = X.ur; X.trae = false; if (!c || !c.M) { if (c) borra(c); nuevo = null; avisa('No se ha podido cargar'); return; } def = c.def; c.llena = llena0;
    if (c.def.balda) c.y = 720; else if (def.pared && def.cat === 'figuras') c.y = 700; if (def.pared && !def.lado && X.lado) { c.s = X.lado < 0 ? 'pi' : 'pd'; c.x = 600; } const vi = def.pared || def.suelo ? null : seguido(c) || aVitrina(c) || enLado(c), h = def.suelo ? (def.zona || X.lado ? enZona(c, X.lado) : alLado(c)) : vi || hueco(c, MUROS[c.s] || FIJAS[0], c.x, def.pared ? c.y : c.z) || (def.pared ? lejos(c) : enOtra(c)); if (!h) { borra(c); nuevo = null; if (def.pared && def.sigue) { avisa('En la pared no cabe: va en réplica'); return toma({ ...def.sigue, ini: null }, conRaton); } avisa('No queda sitio: aparta o quita algo'); return; } { c.x = h[0]; if (def.pared) c.y = h[1]; else c.z = h[1]; } sitio(c, 1); X.sel = c; c.agarrada = true; mano.x = c.x; mano.y = def.pared ? c.y : c.z; mano.emp = mano.lado = 0; mano.tope = -1e9; c.fuera1 = !vi; va('mano'); suena('sube');
    if (conRaton === 'toque') suelta(); else raton = !!conRaton;
  }
  // Un juego de lomo, apoyado o tumbado se arrima solo al que tenga al lado, y el siguiente que cojas sale puesto igual y a continuación.
  function arrima(c) {
    if (!c.def.g || !c.M || c.v === 0 || c.v === 2) return; const s = sup(c.s); if (!s) return; const q = caja(c), l = cosas.filter((o) => o !== c && o.M && o.s === c.s && o.def.g);
    if (enPila(c)) { const b = l.filter((o) => apilan(c, o)).pop(); if (b && Math.abs(Math.sin(b.r - c.r)) < 0.3) { const k = c.id % 5; const x = b.x + (k - 2) * 1.6, z = b.z + ((c.id * 3) % 5 - 2) * 1.4; if (libre(c, s, x, z)) { c.x = x; c.z = z; } return; } return; }
    if (c.v < DE_LOMO) return; const eje = Math.abs(Math.sin(c.r)) < 0.3 ? 'x' : Math.abs(Math.cos(c.r)) < 0.3 ? 'z' : null; if (!eje) return; const i = eje === 'x' ? 0 : 2, j = 2 - i, f = eje === 'x' ? 'z' : 'x'; let m = null, md = 34;
    for (const o of l) { const p = caja(o); if (o.v < DE_LOMO || Math.cos(o.r - c.r) < 0.99 || p[j] > q[j + 1] || p[j + 1] < q[j]) continue; for (const d of [p[i + 1] - q[i] + 0.5, p[i] - q[i + 1] - 0.5]) if (Math.abs(d) < md) { const n = { [eje]: c[eje] + d, [f]: o[f] }; if (libre(c, s, n.x, n.z)) { md = Math.abs(d); m = n; } } }
    if (m) { c.x = m.x; c.z = m.z; }
  }
  // Dónde va el siguiente: pegado al último por la derecha o, si es una pila, encima.
  function seguido(c) {
    const o = X.ult && cosas.find((q) => q.id === X.ult); if (!o || !o.M || o === c || !c.def.g || (o.v !== TUMBADA && o.v < DE_LOMO)) return null; const s = sup(o.s); if (!s) return null; const q0 = { s: c.s, r: c.r, giro: c.giro }; aSitio(c, s); c.r = o.r; const b = caja(o), w = caja(c, 0, 0), l = Math.abs(Math.sin(o.r - (s.giro || 0))) < 0.3 || enPila(o) ? [[b[1] + w[1] + 0.5, o.z], [b[0] - w[1] - 0.5, o.z]] : [[o.x, b[3] + w[3] + 0.5], [o.x, b[2] - w[3] - 0.5]];
    if (enPila(o) && cosas.filter((q) => q !== c && apilan(o, q)).length < 7) l.unshift([o.x, o.z]); for (const [x, z] of l) if (libre(c, s, x, z)) return [x, z]; Object.assign(c, q0); return null;
  }
  function suelta() { const c = X.sel; if (!c) return; if (c.def.g) { arrima(c); X.ult = c.id; X.uv = c.v; } const llena1 = c.llena; if (c.def.g) X.ur = c.r - giroDe(c); c.agarrada = false; nuevo = null; apunta(antes); guarda(); if (c.def.suelo || c.M.estantes) X.us = c.M.estantes ? `v${c.id}-${(c.M.orden || [2])[0]}` : X.us; else if (!c.def.pared) X.us = /^v/.test(c.s) ? c.s : c.fuera1 ? X.us : null; c.fuera1 = false; if (llena1) { c.llena = null; llenaBalda(c, llena1); } if (!c.def.suelo && !c.def.lado && !/^v/.test(c.s)) X.ux = lim(c.x + (c.M.w * c.e + 40) * (c.x < 700 ? 1 : -1), -900, 1000); raton = false; suena('posa'); va('escena'); }
  function cancela() { const c = X.sel; raton = false; if (!c) return va('bandeja'); c.agarrada = false; suena('paso'); if (nuevo === c) { nuevo = null; borra(c); return va('bandeja'); } if (c.def.lado) alLargo(c, c.de.x, c.de.z); else if (carga(c)) conHijos(c, () => { for (const k of ['s', 'x', 'y', 'z', 'r']) c[k] = c.de[k]; }); const { k, def, v, t, ...sitio0 } = c.de; if (c.k !== k || c.v !== v || c.t !== t) c.lista = monta(c, { ...c.de }).then(() => B.hints()).catch(() => null); else Object.assign(c, sitio0); va('escena'); }
  // Quitar. Si es un mueble con cosas, o un juego con unos cuantos más en el mismo mueble, antes se pregunta qué se va con él (X.pide); otra vez Y es lo de siempre.
  function quita() {
    const c = X.sel; if (!c) return; if (nuevo !== c && c.M) {
      const l = carga(c) ? hijos(c) : [], g = c.def.g ? vecinos(c) : []; if (l.length || g.length > 3) { if (X.modo === 'mano') { cancela(); if (!cosas.includes(c)) return; X.sel = c; } const m = mueble(c);
        X.pide = l.length ? { t: `¿Quitar también lo que lleva encima? ${l.length === 1 ? 'Hay 1 cosa' : `Son ${l.length} cosas`}`, y: ['Quitarlo con todo', [c, ...l]], x: [`Solo ${m}`, [c]] } : { t: '¿Quitar solo este juego?', y: ['Solo este', [c]], x: [`Los ${g.length} juegos que hay aquí`, g] }; suena('paso'); va('quita'); return; }
    } quitaYa([c]);
  }
  const mueble = (c) => (/^balda/i.test(c.def.t) ? 'la balda' : /^librer/i.test(c.def.t) ? 'la librería' : 'el mueble'), donde = (s) => { const v = /^[vb](\d+)/.exec(s); return v ? v[1] : 'fijo'; }, vecinos = (c) => cosas.filter((o) => o.def.g && donde(o.s) === donde(c.s)); // el mueble de la tele, con sus huecos y lo de encima de la tele, es uno
  function quitaYa(l) { const c = X.sel; X.pide = null; if (nuevo !== c) apunta(X.modo === 'mano' ? antes : foto2()); nuevo = null; raton = false; for (const o of l) borra(o); recoge(); guarda(); suena('abre'); va('bandeja'); }
  function responde(a) { const q = X.pide && X.pide[a]; if (q) return quitaYa(q[1]); if (a === 'no') { X.pide = null; suena('paso'); va('escena'); } }
  const hijos = (c) => cosas.filter((o) => o.s === 'b' + c.id || o.s.startsWith(`v${c.id}-`));
  // La ventana, con lo que tenga en la repisa: a otro sitio de su pared o a la de enfrente.
  function alLargo(c, x, l) { const a = c.z > 0 ? 1 : -1, dx = x - c.x; for (const o of hijos(c)) { o.z += dx; if (l !== a) { o.x = ladoX(l) - l * Math.abs(o.x - ladoX(a)); o.r = -o.r; } } c.x = x; c.z = l; }
  function mueve(c, s, x, y) {
    if (c.def.lado) { const h = hueco(c, s, x); if (!h) return false; alLargo(c, h[0], c.z > 0 ? 1 : -1); c.y = c.def.lado; return true; }
    const h = hueco(c, s, x, y); if (!h) return false; conHijos(c, () => { c.x = h[0]; if (c.def.pared) { c.y = h[1]; c.s = s.muro ? s.id : 'pared'; } else { if (c.def.suelo) c.s = s.id; else aSitio(c, s); c.z = h[1]; } }); return true;
  }
  // Un mueble con cosas encima gira de cuarto en cuarto de vuelta; una balda o un cubo de la pared pasan a la pared de al lado.
  function giraFija(c, d) {
    const a = foto2(); let ok = false; if (c.def.suelo) { const r0 = c.r, h = (c.r = recto(c.r) + d * C90, hueco(c, FS, c.x, c.z)); c.r = r0; if (h) { conHijos(c, () => { c.r = recto(r0) + d * C90; [c.x, c.z] = h; }); ok = true; } } else { const l = ['pi', 'pared', 'pd'], i = l.indexOf(c.s) < 0 ? 1 : l.indexOf(c.s); for (const k of [1, 2]) { const s = MUROS[l[(i + 3 - d * k + 3) % 3]] || FIJAS[0]; for (const x of s.muro ? [200, 1400, 800] : [1200, -1200, CX]) if (mueve(c, s, x, c.y)) { ok = true; break; } if (ok) break; } }
    if (!ok) { avisa(c.def.suelo ? 'Ahí no se puede girar: no cabe' : 'No cabe en las otras paredes'); return; } for (const h of hijos(c)) sitio(h); if (X.modo === 'escena') { apunta(a); guarda(); } else { mano.x = c.x; mano.y = c.def.pared ? c.y : c.z; } alumbra(); suena('paso'); B.hints();
  }
  function encaja(c, x = c.x, y = c.def.pared ? c.y : c.z) { return mueve(c, casaDe(c), x, y); }
  const fija = (c) => c.def.balda || (c.M && c.M.estantes); // lo que lleva cosas encima no se gira
  function gira(d) { const c = X.sel; if (c && c.M && c.def.lado) { const a = foto2(), z0 = c.z; c.z = c.z > 0 ? -1 : 1; const q = hueco(c, null, c.x), l = c.z; c.z = z0; if (!q) { avisa('En esa pared no cabe: aparta o quita algo'); return; } alLargo(c, q[0], l); sitio(c, 1); hijos(c).forEach((h) => sitio(h, 1)); if (X.modo === 'escena') { apunta(a); guarda(); } suena('paso'); return; } if (!c || !c.M) return; if (fija(c)) return giraFija(c, d); ajusta(c, () => { c.r += d * (c.def.pared ? 2.5 : 15) * GR; }); }
  function crece(d) { const c = X.sel; if (c && c.M && c.def.otro) return varia(d); if (!c || !c.M || c.def.suelo || c.M.estantes) return; const { w, h, d: f } = c.M, tope = Math.max(c.def.pared ? 2 : 1.6, c.def.cat === 'figuras' ? 100 / Math.max(w, h, f) : 0, c.e); ajusta(c, () => { c.e = lim(Math.round((c.e + d * Math.max(0.05, tope / 40)) * 100) / 100, 0.5, tope); }); } // lo diminuto (una insignia) puede crecer hasta los 10 cm
  function ajusta(c, f) { c.era = null; const v = { r: c.r, e: c.e, x: c.x, y: c.y, z: c.z, s: c.s }, a = foto2(); f(); if (!encaja(c)) { Object.assign(c, v); return; } if (X.modo === 'escena') { apunta(a); recoge(); guarda(); } alumbra(); suena('paso'); }
  // La forma que toca con X. Al acabar las de la peana van las de la pared, y al revés.
  const otra = (c) => (c.def.otra ? { def: c.def, v: c.def.otra(c.v) } : c.v + 1 < c.def.va.length || !c.def.sigue ? { def: c.def, v: (c.v + 1) % c.def.va.length } : { def: c.def.sigue, v: 0 }), cambiando = new WeakSet();
  // 4.2.0: a su tamaño, el de verdad o el de su réplica.
  const suyo = (c) => c.e === 1 && (c.def.cat !== 'figuras' || !!c.t);
  async function real() {
    const c = X.sel; if (!c || !c.M || cambiando.has(c)) return; if (cruzable(c)) { otroLado(c); return; } if (c.def.lado) { const i = VISTAS.findIndex(([k]) => k === C4.est.vista); if (X.modo === 'escena') apunta(); C4.pon({ vista: VISTAS[(i + 1) % VISTAS.length][0] }); if (X.modo === 'escena') guarda(); suena('paso'); B.hints(); return; } if (puedeLlenar(c)) return llena(c); if (suyo(c)) return; if (c.def.cat !== 'figuras' || c.t) { ajusta(c, () => { c.e = 1; }); if (c.e !== 1) avisa('A su tamaño no cabe ahí: muévelo a otro sitio'); else B.hints(); return; }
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
  function varia(d) { const c = X.sel; if (!c || !c.def.va || cambiando.has(c)) return; const o = d ? { def: c.def, v: c.def.otro(c.v, d) } : otra(c); if (c.M && c.M.pinta) { if (X.modo === 'mano') { c.v = o.v; c.M.pinta(o.v); suena('clic'); } else tinta(c, o.v); B.hints(); return; } if (o.def !== c.def) { pasa(c, { ...o, k: o.def.k, t: 1, r: 0, e: 1, ...(o.def.pared ? { s: X.lado ? (X.lado < 0 ? 'pi' : 'pd') : 'pared', x: X.lado ? 600 : c.x, y: 700, z: 0 } : { s: 'mesa', x: muro(c.s) ? CX - 420 : c.x, y: 0, z: 120 }) }).then(() => B.hints()); return; } const a = foto2(); if (X.modo === 'escena') apunta(a); c.v = o.v; suena('clic'); (c.lista = monta(c)).then(() => { if (c.fuera) return; if (!encaja(c)) { const h = c.def.pared ? null : enOtra(c); if (h) [c.x, c.z] = h; } if (X.modo !== 'mano') { recoge(); guarda(); } }).catch(() => { c.mal = false; }); B.hints(); }
  // Con el mando, de lado: del mueble a la vitrina y de la vitrina a lo que tenga al lado, a la altura más parecida.
  // Todo en coordenadas de pantalla: u a la derecha y w hacia ti, se mire a la tele o a una de las paredes de los lados.
  const aV = (l, x, z) => (l < 0 ? [-z, x] : l > 0 ? [z, -x] : [x, z]), deV = (l, u, w) => (l < 0 ? [w, -u] : l > 0 ? [-w, u] : [u, w]);
  const sV = (l, s) => { const a = aV(l, s.x0, s.z0), b = aV(l, s.x1, s.z1); return { id: s.id, v: s.v, y: s.y, alto: s.alto, s, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) }; }, MV = { x: 0, y: 0 };
  const aqui = (c, l) => sitios(c).filter((q) => (q.zona || 0) === l).map((q) => sV(l, q)), llevaA = (c, q, u, w, l) => mueve(c, q.s, ...deV(l, u, w)), coge = (c, l) => { [MV.x, MV.y] = aV(l, c.x, c.z); };
  function cruza(c, s, dx, dt, l) {
    const d = Math.sign(dx), borde = s.v || l ? (d > 0 ? s.x1 : s.x0) : MX[d > 0 ? 1 : 0]; if (!d || (MV.x - borde) * d < 0) { mano.lado = 0; return false; } mano.lado = (mano.lado || 0) + dt * Math.abs(dx); if (mano.lado < 0.16) return false;
    const m = (s.x0 + s.x1) / 2, q0 = aqui(c, l).filter((q) => (q.v || s.v || l) && (q.v !== s.v || (q.id !== s.id && Math.abs(q.y - s.y) < 5)) && (l || !(q.v && q.v.def.pared && !(s.v && s.v.def.pared))) && ((q.x0 + q.x1) / 2 - m) * d > 0 && c.M.h * c.e <= q.alto).sort((p, q) => Math.abs(p.y - s.y) + Math.abs(p.x0 - s.x0) / 4 - Math.abs(q.y - s.y) - Math.abs(q.x0 - s.x0) / 4);
    for (const q of q0) if (llevaA(c, q, d > 0 ? q.x0 : q.x1, aV(l, c.x, c.z)[1], l)) { coge(c, l); mano.emp = mano.lado = -0.25; suena('paso'); return true; }
    // En el borde del todo y empujando: a la pared de al lado, si allí hay dónde.
    if (mano.lado > 0.6 && Math.abs(l + d) < 2) { const n = l + d, v = aqui(c, n).filter((q) => c.M.h * c.e <= q.alto).sort((p, q) => Math.abs(p.y - s.y) - Math.abs(q.y - s.y) || (d > 0 ? p.x0 - q.x0 : q.x1 - p.x1)); for (const q of v) if (llevaA(c, q, d > 0 ? q.x0 : q.x1, (q.z0 + q.z1) / 2, n)) { coge(c, n); mano.emp = mano.lado = -0.4; suena('paso'); return true; } }
    return false;
  }
  // Con el mando: el fondo del mueble sube a la tele o a una balda; el borde de delante baja a los huecos.
  function empuja(dx, dy, dt) {
    const c = X.sel; if (!c || !c.M || (!dx && !dy)) { mano.emp = 0; return; } raton = false; const v = 620 * dt, l = zona(c, X.lado); if (c.def.lado) { mueve(c, null, c.x + ((c.z > 0 ? dx : -dx) + dy) * v); return; }
    if (c.def.pared) {
      const s = MUROS[c.s] || FIJAS[0], [a, b, d, e] = LP(s), du = l ? l * dx : dx; mano.x += du * v; const f = mano.x < a ? -1 : mano.x > b ? 1 : 0; mano.lado = f && du * f > 0 ? (mano.lado || 0) + dt * Math.abs(dx) : 0; mano.x = lim(mano.x, a, b); mano.y = lim(mano.y - dy * v, d, e); // al llegar a la esquina y seguir empujando, a la otra pared
      if (mano.lado > 0.3 && !(l && f > 0)) { const n = l ? FIJAS[0] : f < 0 ? MUROS.pi : MUROS.pd, x = l ? (l < 0 ? -1500 : 1700) : -560; if (mueve(c, n, x, mano.y)) { mano.x = c.x; mano.y = c.y; mano.lado = -0.4; suena('paso'); return; } mano.lado = 0; }
      if (!mueve(c, s, mano.x, mano.y)) { mano.x = c.x; mano.y = c.y; } return;
    }
    const s0 = casaDe(c); if (s0 === FS) { const [x, z] = deV(l, dx * v, dy * v); mano.x = lim(mano.x + x, FS.x0, FS.x1); mano.y = lim(mano.y + z, FS.z0, FS.z1); if (!mueve(c, s0, mano.x, mano.y)) { mano.x = c.x; mano.y = c.z; }
      const al = c.x < CX ? 1 : -1, va2 = c.x * al; if (!cruzable(c)) return; if (x * al <= Math.abs(z)) { mano.lado = 0; mano.tope = -1e9; } else if (va2 > (mano.tope ?? -1e9) + 1) { mano.tope = va2; mano.lado = 0; } else if ((mano.lado += dt) > 0.5) { mano.tope = -1e9; mano.lado = -0.6; otroLado(c); } return; } // empujando hacia el otro lado y sin poder pasar: cruza
    const s = sV(l, s0), ya = () => { [mano.x, mano.y] = deV(zona(c, X.lado), MV.x, MV.y); }; [MV.x, MV.y] = aV(l, mano.x, mano.y); MV.x += dx * v;
    if (cruza(c, s, dx, dt, l)) return ya(); MV.x = lim(MV.x, s.v || l ? s.x0 : MX[0], s.v || l ? s.x1 : MX[1]); MV.y += dy * v; const q = aqui(c, l).filter((q) => q.id !== s.id && c.M.h * c.e <= q.alto && MV.x > q.x0 - 30 && MV.x < q.x1 + 30);
    const fuera = dy < 0 ? s.z0 - MV.y : MV.y - s.z1; if (fuera > 0) { mano.emp += dt * Math.abs(dy); MV.y = dy < 0 ? s.z0 : s.z1; const a = q.filter((q) => (dy < 0 ? q.y > s.y + 5 : q.y < s.y - 5)).sort((p, q) => Math.abs(p.y - s.y) - Math.abs(q.y - s.y) || Math.abs(p.x0 + p.x1 - 2 * MV.x) - Math.abs(q.x0 + q.x1 - 2 * MV.x))[0]; if (a && mano.emp > 0.16) { mano.emp = -0.25; const y = dy < 0 ? a.z1 : a.z0; if (llevaA(c, a, MV.x, y, l)) { MV.y = y; suena('paso'); return ya(); } } } else mano.emp = Math.max(0, mano.emp);
    if (!llevaA(c, s, MV.x, MV.y, l)) coge(c, l); ya();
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
    if (c.def.pared) { // la pared a la que apuntas
      const o = R.origin, d = R.direction, t0 = d.z < -1e-3 ? (ZT - o.z) / d.z : 1e9, l = d.x < 0 ? -1 : 1, t1 = Math.abs(d.x) > 1e-3 ? (ladoX(l) - o.x) / d.x : 1e9, t = Math.min(t0, t1); if (t <= 0 || t > 1e8) return; q3.copy(d).multiplyScalar(t).add(o); if (t0 <= t1) mueve(c, FIJAS[0], q3.x, q3.y); else mueve(c, l < 0 ? MUROS.pi : MUROS.pd, q3.z, q3.y); return; }
    let m = null, md = 1e9; for (const s of sitios(c)) { if (c.M.h * c.e > s.alto) continue; pl.set(V3(0, 1, 0), -s.y); let d = 0; const ok = (s.v || s.zona || R.direction.y < 0) && R.intersectPlane(pl, q3); let X1, Z1; if (s.zona) { X1 = ok ? lim(q3.x, s.x0, s.x1) : (s.x0 + s.x1) / 2; Z1 = Math.abs(R.direction.x) > 1e-3 ? lim(R.origin.z + (R.direction.z * (X1 - R.origin.x)) / R.direction.x, s.z0, s.z1) : lim(q3.z, s.z0, s.z1); } else if (s.v) { Z1 = ok ? lim(q3.z, s.z0, s.z1) : (s.z0 + s.z1) / 2; X1 = lim(R.origin.x + (R.direction.x * (Z1 - R.origin.z)) / R.direction.z, s.x0, s.x1); } else if (ok) { X1 = lim(q3.x, s.x0, s.x1); Z1 = lim(q3.z, s.z0, s.z1); } else { X1 = lim(R.origin.x, s.x0, s.x1); Z1 = s.z0; } const t = V3(X1, s.y, Z1), n = t.clone().project(cam); if (n.z > 1) continue; d = Math.hypot((n.x - p2.x) * cam.aspect, n.y - p2.y) + (s.id === c.s ? 0 : 0.012); if (d < md) { md = d; m = [s, X1, Z1]; } }
    if (m) mueve(c, ...m);
  }
  // Van en la pantalla y no en el dibujo: así, decorando, la estantería no se entera de estos toques.
  X.escucha = (host) => {
    host.append(ui); const on = (t, f, o) => host.addEventListener(t, (e) => { if (X.modo === 'ver' || e.target !== lienzo) return; e.stopPropagation(); if (X.modo === 'album') { LIB.raton(t, e); return; } if (X.modo === 'disco') { if (t === 'wheel' || t === 'contextmenu') e.preventDefault(); if (t === 'wheel') MUS.rueda(e.deltaY); return; } f(e); }, { capture: true, ...o }); let ho = 0;
    on('pointerdown', (e) => {
      if (e.button === 2) { if (X.modo !== 'mano') { aire = { x: e.clientX, y: e.clientY, m: 0, d: 1 }; lienzo.setPointerCapture(e.pointerId); } return; } X.disp = 'raton'; if (X.modo === 'quita') return responde('no'); if (X.modo === 'mano') { if (raton || !X.sel) { toque = null; lleva(e.clientX, e.clientY); } suelta(); return; }
      const c = encima(e.clientX, e.clientY); if (!c) { aire = { x: e.clientX, y: e.clientY, m: 0 }; lienzo.setPointerCapture(e.pointerId); return; } const n = meta(c, V3()).project(cam), q = rec(); toque = { x: e.clientX, y: e.clientY, c, ox: q.left + ((n.x + 1) / 2) * q.width - e.clientX, oy: q.top + ((1 - n.y) / 2) * q.height - e.clientY, id: e.pointerId }; X.sel = c; if (X.modo !== 'escena') va('escena'); else B.hints(); lienzo.setPointerCapture(e.pointerId);
    });
    on('pointermove', (e) => {
      if (aire) { const x = e.clientX - aire.x, y = e.clientY - aire.y; aire.m += Math.abs(x) + Math.abs(y); if (aire.m > 6) { aire.x = e.clientX; aire.y = e.clientY; lienzo.style.cursor = 'grabbing'; if (X.vista) X.vista.arrastra(x, y, e.buttons); } return; } // 4.1.0: arrastrando donde no hay nada se gira la vista
      if (toque && X.modo === 'escena' && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 6) { agarra(toque.c); raton = true; toque.arrastra = true; }
      if (X.modo === 'mano' && raton) { const k = toque && toque.arrastra ? toque : null, t = toque; toque = null; lleva(e.clientX + (k ? k.ox : 0), e.clientY + (k ? k.oy : 0)); toque = t; }
      if (X.modo === 'mano') lienzo.style.cursor = 'grabbing'; else if (e.timeStamp - ho > 60) { ho = e.timeStamp; lienzo.style.cursor = encima(e.clientX, e.clientY, false) ? 'grab' : ''; }
    });
    on('pointerup', () => { const a = aire; aire = null; if (a) { lienzo.style.cursor = ''; if (a.m <= 6 && !a.d && X.sel) { X.sel = null; va('bandeja'); } return; } const t = toque; toque = null; if (t && t.arrastra && X.modo === 'mano') suelta(); else if (t && !t.arrastra && X.modo === 'escena' && t.c === X.sel && (t.c.def.usa || t.c.def.hojea)) t.c.def.usa ? abreDisco(t.c) : abreAlbum(t.c); else if (t && !t.arrastra && X.modo === 'escena' && t.c === X.sel && surtida(t.c)) abreElige(t.c); });
    on('pointercancel', () => { toque = aire = null; if (X.modo === 'mano') cancela(); });
    on('contextmenu', (e) => { e.preventDefault(); if (X.modo === 'mano') cancela(); });
    let ru = 0; on('wheel', (e) => { e.preventDefault(); if (X.modo !== 'mano' && !(X.modo === 'escena' && encima(e.clientX, e.clientY, false) === X.sel)) { const q = rec(); if (X.vista) X.vista.rueda(e.deltaY || e.deltaX, ((e.clientX - q.left) / q.width) * 2 - 1, 1 - ((e.clientY - q.top) / q.height) * 2); return; } ru += e.deltaY || e.deltaX; if (Math.abs(ru) < 50) return; (X.sel && X.sel.def.pared && !X.sel.def.lado) || e.shiftKey ? crece(ru < 0 ? 1 : -1) : gira(ru > 0 ? 1 : -1); ru = 0; }, { passive: false });
  };

  // ---------- 3.13.0: el tocadiscos ----------
  // Se usa de cerca: la cámara se acerca a él (cerca.k) y a la derecha sale tu música.
  // solo: se ha venido nada más que a poner música (3.16.0), así que al cerrar se sale en vez de quedarse decorando.
  const LIB = visor({ B, ui, r, cam, lienzo, pistas: () => B.hints(), avisa, ruido: (n) => (n === 'hoja' || n === 'funda' ? B.play('papel') : n === 'nueva' ? suena('encaja') : suena({ paso: 'paso', vuela: 'abre', posa: 'posa', tapa: 'posa', encaja: 'encaja' }[n] || 'clic')) }); X.album = LIB;
  let solo = false; const cerca = { c: null, k: 0 }; usaDiscos({ suena, sucio: () => C4.sucio() });
  const MUS = panel({ B, ui, paso: () => suena('paso'), cierra: () => { MUS.cierra(); if (!solo) return va('escena'); solo = false; va('ver'); sale(); } });
  function abreDisco(c, nadaMas) { if (!c || !c.M || !c.M.foco) return; solo = !!nadaMas; cerca.c = c; suena('clic'); va('disco'); MUS.abre(c.M, { v: () => c.v, pon: (v) => tinta(c, v) }); }
  function tinta(c, v) { apunta(foto2()); c.v = v; c.M.pinta(v); suena('clic'); guarda(); } // 4.13.0
  // El álbum de cartas: de la balda a la mano (album-ver.js).
  async function abreAlbum(c, nadaMas) {
    if (!c || !c.M || !c.M.dentro || LIB.trae) return; const m0 = X.modo, fin = () => { X.rehaz = true; C4.sucio(); if (!nadaMas) return va('escena'); va('ver'); sale(); }; suena('clic'); va('album'); const ok = await LIB.abre(c, { v: () => c.v, pon: (v) => tinta(c, v) }, fin); if (!ok && X.modo === 'album') { if (nadaMas) { va('ver'); sale(); } else va(m0 === 'album' ? 'escena' : m0); } else C4.sucio(); B.hints();
  }
  X.abreAlbum = abreAlbum; X.hayAlbum = () => cosas.find((c) => c.def.hojea && c.g && c.M && c.M.dentro) || null;
  // Una balda recién puesta, con tus juegos ya dentro: una pila, una fila de lomo con el último apoyado y el álbum entre ellos. Cada cosa queda suelta, como puesta a mano.
  async function llenaBalda(c, cual, elegidos) {
    c.j = 1; const fuera = elegidos ? hijos(c).filter((o) => o.def.g || ['album', 'aloe'].includes(o.k)) : []; if (elegidos) apunta();
    X.trae = true; try { const l = elegidos ? conEstos(cual, c, elegidos, fuera.filter((o) => !o.def.g).map((o) => ({ k: o.k, v: o.v, e: o.e }))) : juegosPara(cual, c, { LISTA, hayAlbum: !!X.hayAlbum() }), n = []; for (const q of l.slice(0, Math.max(0, TOPE - cosas.length + fuera.length))) { const o = crea({ ...q, r: 0, s: 'espera', x: 1e5 }); if (o) { o.porPoner = { ...q, s: `v${c.id}-${q.piso || 0}` }; o.fuera2 = true; n.push(o); } } // hasta tener su sitio, lejos y sin verse
      await Promise.all(n.map((o) => o.lista)); for (const o of fuera) borra(o); const no = acomodaFila(c, n, !!elegidos) + l.length - n.length; if (elegidos && no) avisa(no === 1 ? 'Ha quedado fuera un juego: no cabía' : `Han quedado fuera ${no} juegos: no cabían`); guarda(); alumbra(); C4.sucio(); } finally { X.trae = false; } B.hints();
  }
  // Coloca lo de la fila midiendo cada cosa: «q.h», lo que se separa de la anterior; «q.p», en la pila de la anterior.
  // Un sitio libre a lo largo de una balda, de izquierda a derecha. no: por balda, el ancho del más estrecho que ya no cupo, para no volver a mirar.
  function alFilo(o, s, no) {
    const g = s.giro || 0, r0 = o.r; o.r -= g; const [, w, , d] = caja(o, 0, 0); o.r = r0; if (o.M.h * o.e > s.alto || w >= (no.get(s.id) ?? 1e9)) return null; const largo1 = Math.abs(Math.sin(g)) > 0.5, L0 = largo1 ? s.z1 - s.z0 : s.x1 - s.x0, F = largo1 ? s.x1 - s.x0 : s.z1 - s.z0, v = Math.min(F - d - 8, F / 2);
    for (let u = w + 4; u + w < L0 - 2; u += 5) { const [gx, gz] = gira2(u - L0 / 2, v - F / 2, g), x = (s.x0 + s.x1) / 2 + gx, z = (s.z0 + s.z1) / 2 + gz; if (libre(o, s, x, z) && alza(o, x, z, s.id) < 110) return [x, z]; } no.set(s.id, w); return null;
  }
  function acomodaFila(c, l, busca1) {
    const sobran = [], noCabe = (o) => (busca1 ? sobran.push(o) : borra(o)); let x = null, piso = -1, ant = null, fila1 = [], medio = null; for (const o of l) {
      const q = o.porPoner; delete o.porPoner; if (!o.M) { borra(o); continue; } o.s = q.s; o.fuera2 = false; if (o.v === TUMBADA && o.M.lomo) q.r = o.M.lomo; const s = sup(o.s); if (!s) { borra(o); continue; } const [, , , a] = base(c), [X0, Z0, X1, Z1] = [s.x0, s.z0, s.x1, s.z1], largo1 = Math.abs(Math.sin(a)) > 0.5, L0 = largo1 ? Z1 - Z0 : X1 - X0; o.giro = s.giro || 0; o.r = (q.r || 0) + o.giro;
      if ((q.piso || 0) !== piso) { if (medio) medio(); fila1 = []; piso = q.piso || 0; x = 6; ant = null; } const r0 = o.r; o.r = q.r || 0; const w = caja(o, 0, 0)[1], d = caja(o, 0, 0)[3]; o.r = r0; let u = q.p && ant ? ant.u : x + (q.h || 0) + w; if (u + w > L0 - 2) { noCabe(o); continue; }
      const fondo = (largo1 ? X1 - X0 : Z1 - Z0), v = q.p && ant ? ant.v : Math.min(fondo - d - 8, Math.max(fondo / 2, 0)), [gx, gz] = gira2(u - L0 / 2, v - fondo / 2, a); o.x = (X0 + X1) / 2 + gx + (q.p ? (o.id % 3 - 1) * 2 : 0); o.z = (Z0 + Z1) / 2 + gz + (q.p ? (o.id % 4 - 1.5) * 2 : 0); if (!libre(o, s, o.x, o.z)) { const h = busca1 ? null : hueco(o, s, o.x, o.z); if (!h) { noCabe(o); continue; } [o.x, o.z] = h; } sitio(o, 1); ant = { u, v }; if (!q.p) x = u + w;
      fila1.push(o); const l1 = fila1, x1 = x; medio = busca1 && (() => { const [dx, dz] = gira2((L0 - x1 - 6) / 2, 0, a); if (L0 - x1 < L0 * 0.12) return; for (const c1 of l1) { c1.x += dx; c1.z += dz; } if (l1.every((c1) => libre(c1, s, c1.x, c1.z))) for (const c1 of l1) sitio(c1, 1); else for (const c1 of l1) { c1.x -= dx; c1.z -= dz; } }); // con pocos, centrados
    }
    if (medio) medio();
    // Los que no han cabido donde tocaba, a cualquier hueco del mismo mueble.
    let no = 0; const lleno = new Map(); for (const o of sobran) { const ss = (c.M.orden || [0]).map((i) => sup(`v${c.id}-${i}`)).filter(Boolean); let h = null; for (const s of ss.length > 1 ? ss.slice(0, -1) : ss) { o.s = s.id; o.r = (o.v === TUMBADA && o.M.lomo ? o.M.lomo : 0) + (s.giro || 0); if ((h = alFilo(o, s, lleno))) break; } if (h) { [o.x, o.z] = h; sitio(o, 1); } else { borra(o); no++; } } return no;
  }
  // Elegir qué juegos lleva: en las que salen llenas y, si las montaste así antes, en las mismas con unos cuantos puestos.
  const ELIGE = elector({ B, ui, suena, avisa }), surtida = (c) => !!(c && c.M && LISTA.juegos.length && (c.j || (['m-gruesa', 'm-libreria'].includes(c.k) && hijos(c).filter((o) => o.def.g).length >= 8)) && c.M.estantes); X.ELIGE = ELIGE; X.surtida = surtida;
  function abreElige(c) {
    if (X.trae) return; const cual = c.k.startsWith('m-libreria') ? 'libreria' : 'balda', puestos = hijos(c).filter((o) => o.def.g), max = Math.max(puestos.length, Math.min(CABEN[cual], TOPE - cosas.length + puestos.length)), porK = new Map(LISTA.juegos.map((q) => [q.k, q])); for (const o of puestos) if (!porK.has(o.k)) porK.set(o.k, o.def); suena('clic'); va('elige');
    ELIGE.abre({ titulo: cual === 'libreria' ? 'Los juegos de tu librería' : 'Los juegos de tu balda', lista: [...porK.values()], ya: new Set(puestos.map((o) => o.k)), max, azar: () => LISTA.juegos.map((q) => [Math.random(), q.k]).sort((a, b) => a[0] - b[0]).slice(0, Math.min(max, cual === 'libreria' ? 80 : 26)).map((q) => q[1]),
      fin: (l) => { va('escena'); X.sel = c; B.hints(); if (l) { avisa('Colocando tus juegos…'); llenaBalda(c, cual, l.map((k) => porK.get(k))).catch((e) => console.warn('setup:', e)); } } });
  }
  X.abreElige = abreElige;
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
  const CUARTO = [...LUCES.map(([k, t, c]) => ({ g: 'Luz', q: 'luz', k, t, c })), ...TIEMPOS.map(([k, t, c]) => ({ g: 'Por la ventana', q: 'tiempo', k, t, c })), ...VISTAS.map(([k, t, c]) => ({ g: 'Vista', q: 'vista', k, t, c })), ...TIRAS.map(([k, t, c]) => ({ g: 'Tira de detrás de la tele', q: 'tira', k, t, c })), ...PAREDES.map(([k, t, c]) => ({ g: 'Color de la pared', q: 'pared', k, t, c })), ...ACABADOS.map(([k, t, c]) => ({ g: 'Pared', q: 'acabado', k, t, c })), ...TECHOS.map(([k, t, c]) => ({ g: 'Techo', q: 'techo', k, t, c })), ...Object.entries(MADERAS).map(([k, m]) => ({ g: 'Mueble', q: 'mueble', k, t: m.t, c: m.c })), ...SUELOS.map(([k, t, c]) => ({ g: 'Suelo', q: 'suelo', k, t, c })), ...ALFOMBRAS.map(([k, t, c]) => ({ g: 'Alfombra', q: 'alfombra', k, t, c }))];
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
  function asienta() { for (const c of [...cosas]) { if (!c.M) continue; const s = c.def.pared ? MUROS[c.s] || FIJAS[0] : casaDe(c); let h = libre(c, s, c.x, c.def.pared ? c.y : c.z) ? null : hueco(c, s, c.x, c.def.pared ? c.y : c.z); if (h === null && !libre(c, s, c.x, c.def.pared ? c.y : c.z)) { h = c.def.pared ? null : enOtra(c); if (!h) { borra(c); continue; } } else if (!c.def.pared && s.id !== c.s) c.s = s.id; if (h) { c.x = h[0]; if (c.def.pared) c.y = h[1]; else c.z = h[1]; } sitio(c, 1); } }
  // Letra y consola, para llegar antes a un juego.
  const letra = (q) => { const c = norma(q.t).charAt(0); return /[a-z]/.test(c) ? c : '#'; };
  function salta(d, por) { const l = lista(), c = cat(); let i = X.i[c]; if (!l.length) return; const k = por(l[i]); if (d > 0) { while (i < l.length && por(l[i]) === k) i++; if (i >= l.length) i = por === letra ? X.i[c] : 0; } else { while (i > 0 && por(l[i - 1]) === k) i--; if (i === X.i[c] && i > 0) { i--; const p = por(l[i]); while (i > 0 && por(l[i - 1]) === p) i--; } } if (i !== X.i[c]) { X.i[c] = i; suena('paso'); marca(1); } }
  const porLetra = () => ['juegos', 'posters', 'cartas', 'figuras'].includes(cat()) && lista().length > 12, porConsola = () => cat() === 'juegos' && new Set(LISTA.juegos.map((q) => q.p)).size > 1;

  // ---------- Acciones (mando, teclado y botones de abajo) ----------
  const punto = (c) => { const v = meta(c).clone(); if (!c.def.pared) v.y += c.M.h * c.e / 2; v.project(cam); return v.z > 1 ? null : [v.x * cam.aspect, v.y]; };
  function busca(dx, dy) { const a = (X.sel && punto(X.sel)) || [0, -0.6]; let m = null, md = 1e9; for (const c of cosas) { if (c === X.sel || !c.M || !c.g.visible) continue; const p = punto(c); if (!p || Math.abs(p[0]) > cam.aspect * 1.25) continue; const x = p[0] - a[0], y = p[1] - a[1], av = x * dx + y * dy, la = Math.abs(x * dy) + Math.abs(y * dx); if (av < 0.015 || la > av * 2.4) continue; const d = av + la * 1.8; if (d < md) { md = d; m = c; } } if (m) { X.sel = m; suena('paso'); B.hints(); } return !!m; }
  X.accion = (a) => {
    if (X.modo === 'album') return LIB.accion(a); if (X.modo === 'elige') return ELIGE.accion(a); if (X.modo === 'quita') return responde(a); const m = X.modo, D = { izq: [-1, 0], der: [1, 0], arr: [0, 1], aba: [0, -1] }[a]; if (a === 'deshaz') return m === 'mano' ? cancela() : m === 'disco' ? null : deshaz(); if (a === 'st') { if (m !== 'mano' && m !== 'ver' && m !== 'disco' && !X.trae) estante(); return; }
    if (m === 'bandeja') {
      const l = lista(), c = cat(); if (a === 'der' || a === 'izq') { const i = lim(X.i[c] + (a === 'der' ? 1 : -1), 0, l.length - 1); if (i !== X.i[c]) { X.i[c] = i; suena('paso'); marca(1); } }
      if (a === 'lb' || a === 'rb') { X.cat = (X.cat + (a === 'rb' ? 1 : CATS.length - 1)) % CATS.length; suena('paso'); bandeja(1); B.hints(); } if (a === 'ok') usa(false); if (a === 'no') { va('ver'); suena('paso'); sale(); return; } if (a === 'y') deshaz(); if (porLetra() && (a === 'lt' || a === 'rt')) salta(a === 'rt' ? 1 : -1, letra); if (a === 'x' && porConsola()) salta(1, (q) => q.p); if (a === 'arr' && cosas.length) { X.sel = null; if (!busca(0, 1)) X.sel = cosas.find((o) => o.M); if (X.sel) va('escena'); } if (a === 'real') X.mira(({ 0: -1, '-1': 1, 1: 0 })[X.lado]);
    } else if (m === 'disco') { MUS.accion(a); return; } else if (m === 'escena' && X.sel && X.sel.def.usa && (a === 'ok' || a === 'x')) { a === 'ok' ? abreDisco(X.sel) : agarra(X.sel); return; } else if (m === 'escena' && X.sel && X.sel.def.hojea && a === 'ok') { abreAlbum(X.sel); return; } else if (m === 'escena' && X.sel && X.sel.def.hojea && a === 'x') { agarra(X.sel); return; } else if (m === 'escena' && (a === 'ok' || a === 'x') && surtida(X.sel)) { a === 'ok' ? abreElige(X.sel) : agarra(X.sel); return; } else if (m === 'escena') { if (D) { if (!busca(...D) && a === 'aba') { va('bandeja'); suena('paso'); } } if (a === 'ok' && X.sel) agarra(X.sel); if (a === 'no') { va('bandeja'); suena('paso'); } } else if (m === 'mano') { if (a === 'ok') suelta(); if (a === 'no') cancela(); }
    if (m === 'escena' || m === 'mano') { if (a === 'lb') gira(1); if (a === 'rb') gira(-1); if (a === 'lt') crece(-1); if (a === 'rt') crece(1); if (a === 'x') varia(); if (a === 'y') quita(); if (a === 'real') real(); }
  };
  X.volumen = () => Math.min(1.6, (ui2().volume ?? 0.5) * 2.4); X.lado = 0; X.mira = (l) => { X.lado = l; X.us = null; suena('paso'); B.hints(); }; // 5.11.0: a qué pared se mira decorando
  X.pistas = () => {
    if (X.modo === 'album') return LIB.pistas(); if (X.modo === 'elige') return ELIGE.pistas(); if (X.modo === 'quita') return [['Y', X.pide.y[0]], ['X', X.pide.x[0]], ['B', 'Dejarlo']]; if (X.modo === 'disco') return MUS.pistas();
    const c = X.sel, pie = c && (c.def.suelo || (c.M && c.M.estantes)), fijo = c && fija(c); if (X.modo === 'bandeja') return [['◀ ▶', 'Elegir'], ['A', ['teles', 'cuarto', 'ejemplos'].includes(cat()) ? 'Poner' : 'Coger'], ['LB RB', 'Apartado'], ...(porLetra() ? [['LT RT', 'Letra']] : []), ...(porConsola() ? [['X', 'Consola']] : []), ...(cosas.length ? [['▲', 'Lo que has puesto']] : []), ['Select', { 0: 'Pared izquierda', '-1': 'Pared derecha', 1: 'De frente' }[X.lado]], ['Y', 'Deshacer'], ['B', 'Listo']];
    const g = [...(c && c.def.lado ? [['LB RB', 'Cambiar de pared']] : fijo && c.def.pared ? [['LB RB', 'Cambiar de pared']] : c && c.def.plano ? [] : [['LB RB', 'Girar']]), ...(c && c.def.otro ? [['LT RT', 'Color del marco']] : pie ? [] : [['LT RT', 'Tamaño']]), ...(c && c.def.lado ? [['Select', 'Otra vista']] : cruzable(c) ? [['Select', zona(c) ? 'A la otra pared' : 'Al otro lado']] : c && c.M && !suyo(c) ? [['Select', 'Tamaño real']] : c && puedeLlenar(c) ? [['Select', 'Más grande']] : []), ...(c && c.def.va && (c.def.va.length > 1 || c.def.sigue) ? [['X', ((o) => (o.def.dice ? o.def.dice(o.v) : o.def.va[o.v]))(otra(c))]] : []), ['Y', 'Quitar']];
    return X.modo === 'mano' ? [['L', 'Mover'], ['A', 'Soltar'], ...g, ['B', 'Cancelar']] : c && (c.def.usa || c.def.hojea || surtida(c)) ? [['◀ ▶ ▲ ▼', 'Elegir'], ['A', c.def.usa || c.def.hojea || 'Elegir sus juegos'], ['X', 'Mover'], ...g.filter(([b]) => b !== 'X'), ['B', 'Volver']] : [['◀ ▶ ▲ ▼', 'Elegir'], ['A', 'Mover'], ...g, ['B', 'Volver']];
  };
  const talla = (c) => { const q = c.M && c.M.talla; if (!q) return ''; const cm = dice(q.cm * c.e); return ` · ${q.aprox ? 'unos ' : ''}${cm}` + (c.e !== 1 ? ` (${Math.round(c.e * 100)} %)` : q.x > 1 ? `, réplica 1:${q.x}` : ', tamaño real'); };
  const rotulo = () => { const c = X.sel, t = X.modo === 'quita' && X.pide ? X.pide.t : c && X.modo !== 'bandeja' && X.modo !== 'ver' && X.modo !== 'disco' && X.modo !== 'album' && X.modo !== 'elige' ? c.def.t + (c.def.va ? ` · ${c.def.va[c.v]}` : '') + talla(c) : '', e = $('rotulo'); if (e.textContent !== t) e.textContent = t; };

  // ---------- Cámara ----------
  const K = { x: CX + 10, y: 205, z: -100, g: 0, d: 2650, sy: 0, sx: 0, u: 0 }, W = { ...K };
  const GIRO = 24 * GR, AIRE = 70, SUBE = 60; const QUIETA = { x: CX + 10, y: 270, z: -100, g: 0, d: 3050 }; // el setup entero
  // Con algo de pie a los lados, lo justo más lejos para que se vea entero.
  function encuadra() { const v = cosas.find((c) => c.def.lado && c.M), E = encuadra2(); return v ? deLado(E, v) : E; }
  // Con la ventana, el cuarto se mira un poco en esquina, desde el lado contrario, para que quepan ella y el mueble. g: lo que se gira la vista.
  function deLado(E, v) {
    const l = v.z > 0 ? 1 : -1, g = -l * GIRO, co = Math.cos(g), se = Math.sin(g), as = 0.2309 * Math.max(1.5, cam.aspect || 1.6), m = AIRE, q = [[MX[0] - 40, 268], [MX[1] + 40, 268], [ladoX(l), v.x - v.M.hueco[0] - m], [ladoX(l), v.x + v.M.hueco[0] + m]];
    for (const o of vits()) if (!zona(o) && o.z < 300) for (const s of [-1, 1]) for (const f of [-1, 1]) q.push([o.x + s * (o.M.w / 2 + 24), o.z + f * o.M.d / 2]);
    let A = -1e9, B2 = -1e9; for (const [x, z] of q) { const a = (x - CX) * co - (z + 100) * se, f = (x - CX) * se + (z + 100) * co; A = Math.max(A, a + as * f); B2 = Math.max(B2, as * f - a); }
    const D = Math.max((A + B2) / 2 / as, E.d + 40), k = (A - B2) / 2; return Object.assign(E, { x: CX + co * k, z: -100 - se * k, g, d: D - 40, y: E.y + SUBE });
  }
  function encuadra2() {
    const l = vits().filter((v) => !zona(v) && v.z < 300); Object.assign(QUIETA, { x: CX + 10, y: 270, z: -100, g: 0, d: 3050 }); if (!l.length) return QUIETA; const as = 0.2309 * Math.max(1.5, cam.aspect || 1.6), q = [[MX[0] - 40, 268], [MX[1] + 40, 268]]; let arr = 0; // los bordes, con su fondo, y lo más alto
    for (const v of l) { for (const s of [-1, 1]) q.push([v.x + s * (caja(v, 0, 0)[1] + (v.M.orden ? 24 : 50)), v.z + caja(v, 0, 0)[3]]); arr = Math.max(arr, SUELO + v.M.h + 45, ...hijos(v).filter((o) => o.M && o.s === `v${v.id}-${v.M.estantes.length - 1}`).map((o) => SUELO + v.M.h + 100 + Math.min(420, o.M.h * o.e))); }
    const x = (Math.min(...q.map((e) => e[0])) + Math.max(...q.map((e) => e[0]))) / 2; let d = Math.max(3400, ...q.map(([a, z]) => Math.abs(a - x) / as + z + 90)), y, p; // y de alto: atrás hasta que quepan los pies y lo de arriba
    for (;;) { p = Math.atan(265 / (d + 40)); y = Math.max(250, arr - 265 - (d - 35) * Math.tan(13 * GR - p)); if (d > 5200 || y + 265 - (d - 60) * Math.tan(13 * GR + p) < SUELO - 70) break; d += 40; } Object.assign(QUIETA, { x, y, d }); return QUIETA;
  }
  X.camara = (p, m, as, ox, oy, entera) => { const w = entera ? QUIETA : W, f = as < 1.5 ? Math.min(2.1, 1.5 / as) : 1; const D = w.d * f + 40; p.set(w.x + Math.sin(w.g) * D - 50 + ox * 190, w.y + 265 + oy * 110, w.z + Math.cos(w.g) * D); m.set(w.x, w.y, w.z); if (w.u > 0.001) { p.y = lerp(p.y, -60, w.u); m.y = lerp(m.y, 1330, w.u); } deCerca(p, m, as); };
  // De frente a una de las paredes de los lados, desde dentro del cuarto.
  const LADOS = { x: 0, y: 250, z: 740, g: 0, d: 3960 }, aLado = (l) => Object.assign(LADOS, { x: ladoX(l), g: -l * C90 });
  function mide() { const m = X.modo, c = X.sel, tq = m === 'bandeja' && cat() === 'cuarto' && lista()[X.i.cuarto]; K.u = +!!(tq && tq.q === 'techo'); /* eligiendo techo, se mira hacia arriba */ if (c && c.M && (m === 'escena' || m === 'mano' || m === 'quita')) { const z = zona(c, X.lado); if (z !== X.lado) { X.lado = z; B.hints(); } } if (X.lado && m !== 'ver' && m !== 'disco') { const E = aLado(X.lado), f = c && c.M && m !== 'bandeja' && !raton && !toque && X.disp !== 'raton', q = f && meta(c); Object.assign(K, E, { z: f ? lerp(E.z, q.z, 0.55) : E.z, y: f ? lerp(E.y, q.y + (c.def.pared ? 0 : c.M.h * c.e / 2), 0.45) : E.y, d: f ? 3250 : E.d, sy: m === 'bandeja' ? 0.115 : 0.05 }); return; }
    const E = encuadra(), dentro = c && /^v/.test(c.s) ? 0.8 : 0.5; K.x = E.x; K.y = E.y; K.z = E.z; K.g = E.g; K.d = m === 'bandeja' ? E.d * 3600 / 3050 : E.d; K.sy = m === 'bandeja' ? 0.115 : m === 'ver' || m === 'disco' ? 0 : 0.05; { if (c && c.M && !c.def.suelo && !c.def.lado && !(E.g && Math.abs(meta(c).x) > 1800) && !(c.def.suelo) && m !== 'bandeja' && !raton && !toque && X.disp !== 'raton') { const q = meta(c); K.x = lerp(CX, q.x, dentro); K.y = lerp(235, q.y + 60, dentro); K.d = 2250; K.z = -100; K.g = 0; } } }
  X.sube = () => W.sy;
  // Mirando de frente a una pared, lo que hay en la de enfrente queda detrás de la cámara o encima de ella: no se dibuja.
  let tapado = 0; function aparta2() {
    cam.getWorldDirection(EY2); const l = Math.abs(EY2.x) > 0.75 && Math.abs(cam.position.x - CX) > 900 && (cam.position.x - CX) * EY2.x < 0 ? -Math.sign(EY2.x) : 0; if (l !== tapado) { tapado = l; X.rehaz = true; }
    for (const c of cosas) if (c.g) { let q = false; if (l && !c.agarrada) { const b = c.def.pared && !c.def.lado ? 0 : c.g.position.x - CX; q = c.def.pared ? (c.def.lado ? (c.z > 0 ? 1 : -1) : muro(c.s)) === l : b * l > 900; } if (!!c.g.userData.fuera !== q) { c.g.userData.fuera = q; c.g.traverse((o) => o.layers.set(q ? 5 : 0)); } }
  } const EY2 = V3();

  // ---------- Marca de lo elegido ----------
  const aro = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, toneMapped: false })); aro.renderOrder = 9; aro.visible = false; mundo.add(aro); luz.oculta = () => [aro]; X.grupos.push(aro);
  const rect = (s, w, h, r) => { const x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const EY = V3(0, 1, 0);
  function marco(t) {
    const c = X.sel; aro.visible = !!(c && c.M && c.g && (X.modo === 'escena' || X.modo === 'mano' || X.modo === 'quita')); if (!aro.visible) return; const M = c.M, p = c.def.pared, gi = X.lado ? -X.lado * C90 : 0, mu = muro(c.s); let w = M.w * c.e + 24, h = M.h * (c.def.balda ? 1 : c.e) + 24, x0, y0, z0;
    if (!p) { // lo que ocupa a la vista, llevado al plano de delante: así la rodea entera, también lo que asoma por arriba
      c.g.updateMatrixWorld(); const e8 = []; for (let i = 0; i < 8; i++) e8.push(V3(i & 1 ? M.w / 2 : -M.w / 2, i & 2 ? M.h : 0, i & 4 ? M.d / 2 : -M.d / 2).applyMatrix4(c.g.matrixWorld)); const o = V3().copy(cam.position); if (gi) { o.applyAxisAngle(EY, -gi); for (const v of e8) v.applyAxisAngle(EY, -gi); } z0 = Math.max(...e8.map((v) => v.z)) + 2;
      for (const v of e8) v.sub(o).multiplyScalar((z0 - o.z) / v.z).add(o); const l = (n, f) => Math[f](...e8.map((v) => v[n])), a = l('x', 'min'), b = l('x', 'max'), d = l('y', 'min'), u = l('y', 'max'); w = Math.round((b - a) / 2) * 2 + 20; h = Math.round((u - d) / 2) * 2 + 20; x0 = (a + b) / 2; y0 = (d + u) / 2;
    }
    const k = w.toFixed() + '/' + h.toFixed();
    if (aro.userData.k !== k) { aro.userData.k = k; aro.geometry.dispose(); const s = rect(new T.Shape(), w, h, 14); s.holes.push(rect(new T.Path(), w - 9, h - 9, 10)); aro.geometry = new T.ShapeGeometry(s, 8); }
    aro.material.opacity = quieto() ? 0.95 : 0.8 + 0.2 * Math.sin(t * 4); aro.rotation.set(0, c.def.lado ? c.g.rotation.y : mu ? -mu * C90 : p ? 0 : gi, p && !c.def.lado ? c.r : 0); if (c.def.lado) { aro.position.copy(c.g.position); aro.position.x -= (c.z > 0 ? 1 : -1) * 150; } else if (p) { aro.position.copy(c.g.position); const f = c.def.balda ? 192 : 20; if (mu) aro.position.x -= mu * f; else aro.position.z += f; } else aro.position.set(x0, y0, z0).applyAxisAngle(EY, gi);
  }

  // 3.16.2: dónde se mueve algo con el cuarto quieto, en puntos del dibujo: [x, y desde abajo, ancho, alto]. null: hay que dibujarlo todo.
  X.vivos = (w, h) => {
    if (X.trae || X.modo === 'mano' || LIB.vuela || cosas.some((c) => c.M && c.M.vuela && c.M.vuela())) return null; const l = [], V8 = []; let velas = false, hojas = 0;
    const cabe = () => { let a = 1, b = -1, d = 1, u = -1; for (const v of V8) { v.project(cam); a = Math.min(a, v.x); b = Math.max(b, v.x); d = Math.min(d, v.y); u = Math.max(u, v.y); } V8.length = 0; const x0 = Math.max(0, Math.floor(((a + 1) / 2) * w) - 6), x1 = Math.min(w, Math.ceil(((b + 1) / 2) * w) + 6), y0 = Math.max(0, Math.floor(((d + 1) / 2) * h) - 6), y1 = Math.min(h, Math.ceil(((u + 1) / 2) * h) + 6); if (x1 > x0 && y1 > y0) l.push([x0, y0, x1 - x0, y1 - y0]); };
    for (const c of cosas) {
      if (!c.g || !c.g.visible || !(c.M.vivo ? c.M.vivo() : c.M.anima || (c.k === 'lava' && !quieto()))) continue; const { w: W1, h: H1, d: D1 } = c.M, p = c.def.pared, m = 0.56, zs = c.M.zonas && c.M.zonas(); if (c.M.hojas) { velas = true; hojas = 0.08 * w * h; } if (c.M.bola) { const [o, R] = c.M.bola, q = o.clone().applyMatrix4(c.g.matrixWorld), e = cam.matrixWorld.elements; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) V8.push(V3(a * e[0] + b * e[4], a * e[1] + b * e[5], a * e[2] + b * e[6]).multiplyScalar(R * c.e).add(q)); cabe(); velas = true; continue; } /* 5.21.0: una vela, de cara a la cámara */ if (zs) { for (const [a, b, d, u, z0 = 60, z1 = 215] of zs) { for (let i = 0; i < 8; i++) V8.push(V3(i & 1 ? b : a, i & 2 ? u : d, i & 4 ? z1 : z0).applyMatrix4(c.g.matrixWorld)); cabe(); } continue; }
      for (let i = 0; i < 8; i++) V8.push(V3(i & 1 ? W1 * m : -W1 * m, p ? (i & 2 ? H1 * m : -H1 * m) : i & 2 ? H1 * 1.1 : -4, p ? (i & 4 ? D1 : 0) : i & 4 ? D1 * m : -D1 * m).applyMatrix4(c.g.matrixWorld)); cabe();
    }
    if (aro.visible && !quieto()) { aro.updateMatrixWorld(); aro.geometry.computeBoundingBox(); const b = aro.geometry.boundingBox; for (let i = 0; i < 4; i++) V8.push(V3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y).applyMatrix4(aro.matrixWorld)); cabe(); } // el marco de lo elegido, que late
    // Con velas, los trocitos que se pisan se juntan: dos velas seguidas son un solo dibujo. Con plantas, también los que están cerca: cada trozo repasa el cuarto entero, y uno algo mayor sale más barato que dos.
    if (velas) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j], x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w2 = Math.max(a[0] + a[2], b[0] + b[2]) - x, h2 = Math.max(a[1] + a[3], b[1] + b[3]) - y; if (w2 * h2 <= (a[2] * a[3] + b[2] * b[3]) * 1.1 + hojas) { l[i] = [x, y, w2, h2]; l.splice(j, 1); i = -1; break; } }
    return l;
  };

  const guardada = (c) => { const s = !c.def.pared && !c.def.suelo && sup(c.s); return !!(s && s.v && s.v.k === 'vitrina'); };
  X.reposa = () => { const l = cosas.map((c) => c.M && c.M.reposa && c.M.reposa()); return () => { for (const f of l) if (f) f(); }; }; // mientras se hace la foto fina: con las hojas y las cortinas quietas, que es como quedan entre racha y racha
  let min = -1;
  X.paso = (dt, t, ejes) => {
    LIB.paso(dt); relojLava.value = quieto() ? 40 : t; if (X.modo === 'mano' && ejes) empuja(ejes[0], ejes[1], dt); const k = 1 - Math.exp(-dt * 16);
    racha.paso(dt); const quietas = quieto() || ui2().setupPlantas === false; // la brisa entra por la ventana: llega antes a lo que está cerca, y dentro de la vitrina, nada
    for (const c of cosas) { if (!c.g) continue; if (c.M.hojas) c.M.hojas(quietas || guardada(c) ? 0 : racha.fuerza(lim((c.g.position.x - C4.lados[0]) / 3600, 0, 1) * 0.9)); if (c.M.anima && c.M.anima(dt) === true) X.rehaz = true; const m = meta(c), s = c.agarrada ? 16 : 0; if (c.p.distanceToSquared(m) > 0.02 || Math.abs(c.sube - s) > 0.05 || (c.def.pared ? c.g.rotation.z : c.g.rotation.y) !== c.r) { c.p.lerp(m, k); c.sube += (s - c.sube) * k; sitio(c); } }
    maq.k = quieto() ? +!!maq.si : lim(maq.k + (maq.si ? dt : -dt) / 0.9, 0, 1); maq.j = quieto() ? +!!maq.juega : lim(maq.j + (maq.juega ? dt : -dt) / 0.8, 0, 1); cerca.k = quieto() ? +(X.modo === 'disco') : lim(cerca.k + (X.modo === 'disco' ? dt : -dt) / 0.9, 0, 1); MUS.paso(); pinta5(); marco(t); mide(); const q = 1 - Math.exp(-dt * 5.5); for (const n in K) W[n] += (K[n] - W[n]) * q; rotulo();
    const ve = cosas.find((c) => c.def.lado && c.M && c.M.llueve) || null; if (ve && !ve.M.brisa) { ve.M.brisa = () => ui2().setupBrisa !== false; ve.M.mueve = () => ui2().setupVista !== false; } // 5.11.0: lluvia que se oye, si llueve y hay ventana
    { // 5.18.0: lo de fuera, bajito, y más bajito aún si suena tu música o la tele; los pájaros y la gente, casi nada cuando llueve
      const c = window.Music && Music.current(), ll = !!ve && ve.M.llueve(), v = ve && C4.R.parent.visible && ui2().sounds !== false ? X.volumen() * (X.calla ?? 1) * (c && c.playing && !Music.muted ? 0.65 : 1) : 0;
      llueve(ll && ui2().setupLluvia !== false ? v * 0.16 : 0); afuera(C4.est.vista, C4.V.cielo.z > 0.5, ui2().setupFuera === 'no' ? 0 : v * (NIVEL[ui2().setupFuera] || NIVEL.bajo) * (ll ? 0.3 : 1));
    }
    motas.paso(dt, ui2().setupPolvo !== false && !quieto()); aparta2(); C4.turno(); if (luz.paso(dt, !X.calma || X.calma())) X.rehaz = true;
    if (C4.est.luz === 'hora') { const h = new Date().getMinutes(); if (h !== min) { min = h; const n = C4.cambios; C4.luz(); alumbra(); C4.cambios = n; X.rehaz = true; } }
  };
  X.entra = (vacio, sinBandeja) => { ({ L: LISTA, de } = catalogo(B)); delete hoja.dataset.c; pila = []; if (vacio) X.cat = CATS.length - 1; if (!sinBandeja) va('bandeja'); };
  X.alumbra = alumbra;
  X.corta = () => { X.pide = null; LIB.corta(); ELIGE.cierra(); MUS.cierra(); solo = false; aire = null; if (X.modo === 'mano') cancela(); toque = null; raton = false; lienzo.style.cursor = ''; va('ver'); };
  // 4.1.0: las cajas que envuelven lo que has puesto, para que la cámara suelta no se meta dentro.
  X.bultos = () => cosas.filter((c) => c.g && c.g.visible && c.M && !c.def.plano).map((c) => { if (c.def.lado) { const w = ladoX(c.z > 0 ? 1 : -1), a = c.M.w / 2, b = c.M.h / 2; return { x: [w - c.M.d, w + c.M.d], y: [c.y - b, c.y + b], z: [c.x - a, c.x + a] }; } const q = caja(c), h = c.M.h * c.e, mu = muro(c.s); if (mu) { const w = ladoX(mu), f = w - mu * c.M.d; return { x: [Math.min(w, f), Math.max(w, f)], y: [q[2], q[3]], z: [q[0], q[1]] }; } if (c.def.pared) return { x: [q[0], q[1]], y: [q[2], q[3]], z: [ZT, ZT + c.M.d] }; const y = meta(c).y; return { x: [q[0], q[1]], y: [y, y + h], z: [q[2], q[3]] }; });
  X.lados = () => { const l = vits().map((c) => c.x); for (const c of cosas) if (c.def.lado) l.push(ladoX(c.z > 0 ? 1 : -1)); return [Math.min(-1350, ...l), Math.max(1530, ...l)]; };
  X.aLado = (l, p, m, as) => { const E = aLado(l), D = (E.d + 40) * (as < 1.5 ? Math.min(1.25, 1.5 / as) : 1); m.set(E.x, E.y, E.z); p.set(E.x + Math.sin(E.g) * D, E.y + 265, E.z); }; X.encasa = (c) => encaja(c); X.libre = (c) => libre(c, casaDe(c), c.x, c.def.pared ? c.y : c.z); X.va = va; X.pone = pone; X.toma = toma; X.asienta = asienta; X.foto2 = foto2; X.empuja = empuja; X.caja = caja; X.mide = () => { mide(); Object.assign(W, K); }; X.lista = () => LISTA; X.cambia = (g) => { for (const c of cosas) if (c.def.g === g && !c.agarrada) c.lista = monta(c).then(() => { const s = sup(c.s); if (c.era || c.def.pared || !c.M || !s || libre(c, s, c.x, c.z)) return; const h = hueco(c, s, c.x, c.z); if (h) { [c.x, c.z] = h; sitio(c, 1); guarda(); } }).catch(() => {}); }; // 3.12.1: otra portada
  X.refresca = () => { ({ L: LISTA, de } = catalogo(B)); if (perdidas.length) return pone(foto2()); return null; };
  return X;
}
