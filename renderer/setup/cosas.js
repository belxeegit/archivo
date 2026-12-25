// relicario 3.8.0 — Las cosas que se pueden poner en el setup: tus juegos, tus cartas, tus modelos de la Vitrina, las 16 consolas,
// lámparas, plantas y baldas. Cada una se carga al cogerla y devuelve { o, w, h, d }: base en y = 0 y centrada (o centrada del todo,
// si va en la pared). «tira» suelta lo que solo usa ella; «anima» es su animación, si el modelo trae.
import * as T from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { tabla } from './cuarto.js';
import { tocadiscos } from './tocadiscos.js';
const memo = {}, una = (k, f) => memo[k] || (memo[k] = f().catch((e) => { delete memo[k]; throw e; }));
const url = (n) => new URL('./arte/' + n, import.meta.url).href;
const glb = (n) => una(n, async () => { const L = new GLTFLoader(); L.register((p) => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'RELICARIO_texturas' }; }); return (await L.parseAsync(await fetch(url(n + '.glb')).then((r) => r.arrayBuffer()), '')).scene; });
const std = (o) => new T.MeshStandardMaterial(o), pon = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
// Una carta, encogida al leerla: las originales pesan varios megas.
async function foto(u, max = 1024) {
  const b = await (await fetch(u)).blob(), i = await createImageBitmap(b), k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); i.close(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return { t, a: c.width / c.height };
}
// Centra en x y z y apoya en el suelo.
function apoya(s, esc = 1, gira = 0) {
  const G = new T.Group(), I = new T.Group(); I.add(s); G.add(I); I.scale.setScalar(esc); I.rotation.y = gira; I.updateMatrixWorld(true); const b = new T.Box3().setFromObject(I, true), c = b.getCenter(new T.Vector3()), t = b.getSize(new T.Vector3()); I.position.set(-c.x, -b.min.y, -c.z);
  G.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return { o: G, w: t.x, h: t.y, d: t.z };
}
const clon = async (n) => (await glb(n)).clone(true);
// Uno suelto, para ponerlo donde quieras, o los dos con sitio para algo en medio.
async function altavoces(v) {
  const q = apoya(await clon('altavoz'), 40); if (v !== 1) return q; const G = new T.Group(), sep = 175, b = q.o.clone(true);
  q.o.position.x = -sep / 2; b.position.x = sep / 2; G.add(q.o, b); return { o: G, w: q.w + sep, h: q.h, d: q.d };
}

// ---------- Pósters, fundas y cartas ----------
export const MARCOS = ['Marco negro', 'Marco de madera', 'Sin marco'];
const mMarco = [std({ color: 0x101113, roughness: 0.42 }), std({ color: 0x9a6b43, roughness: 0.6 })], cristal = new T.MeshPhysicalMaterial({ color: 0, roughness: 0.09, transparent: true, blending: T.AdditiveBlending, depthWrite: false, envMapIntensity: 1.3 });
async function poster(c, v = 0) {
  const { t: map, a } = await foto(c.url), G = new T.Group(), H = a > 1.15 ? 330 : a > 0.88 ? 300 : 410, W = H * a, papel = std({ map, roughness: 0.75 }), tira = () => { map.dispose(); papel.dispose(); };
  if (v === 2) { // sin marco: papel con las esquinas algo levantadas y dos chinchetas; las cuadradas, como la funda de un disco
    if (a > 0.88 && a < 1.15) { G.add(pon(new T.BoxGeometry(W, H, 4), [0, 0, 0, 0, 1, 0].map((x) => (x ? papel : std({ color: 0xd8d4cc, roughness: 0.8 }))), 0, 0, 3)); return { o: G, w: W, h: H, d: 8, tira }; }
    const g = new T.PlaneGeometry(W, H, 24, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 2 + 5 * Math.abs(p.getX(i) / W * 2) ** 3); g.computeVertexNormals(); G.add(pon(g, papel));
    for (const s of [-1, 1]) { const ch = pon(new T.SphereGeometry(4.5, 20, 12), std({ color: 0xd8b24a, metalness: 0.9, roughness: 0.3 }), s * (W / 2 - 13), H / 2 - 13, 6); ch.scale.z = 0.7; G.add(ch); }
    return { o: G, w: W, h: H, d: 8, tira };
  }
  const b = 13, p = 16, m = mMarco[v] || mMarco[0]; G.add(pon(new T.PlaneGeometry(W, H), papel, 0, 0, 7));
  for (const s of [-1, 1]) { const x = tabla(b, H + 2 * b, p, m, 1.6), y = tabla(W, b, p, m, 1.6); x.position.set(s * (W + b) / 2, 0, p / 2); y.position.set(0, s * (H + b) / 2, p / 2); G.add(x, y); }
  const v2 = pon(new T.PlaneGeometry(W, H), cristal, 0, 0, 9); v2.castShadow = false; v2.renderOrder = 3; G.add(v2); return { o: G, w: W + 2 * b, h: H + 2 * b, d: p, tira };
}
async function carta(c) {
  const G = new T.Group(), H = 128, W = H * 5 / 7, I = new T.Group(), { t: map, a: ap } = await foto(c.url, 720), a = ap / (5 / 7); if (a > 1) { map.repeat.x = 1 / a; map.offset.x = (1 - 1 / a) / 2; } else { map.repeat.y = a; map.offset.y = (1 - a) / 2; }
  const s = new T.Shape(), r = 5, x = W / 2, y = H / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new T.ShapeGeometry(s, 8), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
  I.add(pon(g, new T.MeshPhysicalMaterial({ map, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.15 }), 0, 0, 1.2)); const at = pon(g, std({ color: 0x0b0b0d, roughness: 0.5 }), 0, 0, 0); at.rotation.y = Math.PI; I.add(at);
  I.position.set(0, H / 2 * Math.cos(0.2) + 7, -6); I.rotation.x = -0.2; G.add(I);
  const ac = new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1 }); const ba = tabla(W * 0.8, 9, 46, ac, 2); ba.position.set(0, 4.5, 2); const l = tabla(W * 0.8, 20, 4, ac, 1.4); l.position.set(0, 12, 14); G.add(ba, l);
  return { o: G, w: W, h: H + 6, d: 50, tira: () => map.dispose() };
}

// ---------- Lámpara de lava ----------
export const LAVAS = ['Naranja', 'Morada', 'Verde']; const LAV = [[0xff5a10, 0xff2a00, 0x4a0a00], [0xff3fb0, 0x8a2bff, 0x16063a], [0x9dff3a, 0x18c85a, 0x02301c]];
export const reloj = { value: 0 };
function lava(v) {
  const G = new T.Group(), cr = std({ color: 0xc4c7cd, metalness: 1, roughness: 0.22 }), L = (p, m) => pon(new T.LatheGeometry(p.map(([a, b]) => new T.Vector2(a, b)), 64), m), [a, b, c] = LAV[v || 0].map((h) => new T.Color(h));
  G.add(L([[0, 0], [50, 0], [52, 3], [34, 62], [33, 66], [47, 118], [46, 121], [40, 121]], cr), L([[27, 318], [28, 320], [19, 372], [16, 376], [0, 377]], cr));
  const U = { t: reloj, a: { value: a }, b: { value: b }, c: { value: c }, f: { value: Math.random() * 40 } };
  const vid = L([[45, 119], [47, 140], [45, 180], [38, 250], [28, 320]], new T.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 p,o; void main(){p=position; o=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p,o; uniform float t,f; uniform vec3 a,b,c;
    float R(float y){return mix(43.,27.,smoothstep(150.,322.,y));}
    float d(vec3 q){ float s=0.; for(int i=0;i<6;i++){ float k=float(i),w=.11+.035*fract(k*.618),y=.5-.5*cos(t*w+f+k*1.9); vec3 m=vec3(sin(t*.17+k*2.4)*8.,mix(130.,312.,y),cos(t*.13+k*1.7)*8.); float r=(11.+7.*fract(k*.37+.2))*mix(1.15,.8,y); vec3 e=q-m; e.y*=.8; s+=r*r/dot(e,e);} vec3 e=q-vec3(0.,112.,0.); e.xz*=.55; s+=420./dot(e,e); return s; }
    void main(){ vec3 v=normalize(p-o),q=p; float h=0.; vec3 n=vec3(0.); for(int i=0;i<30;i++){ q+=v*3.; if(length(q.xz)>R(q.y)+1.) break; if(d(q)>1.){ h=1.; q-=v*1.5; if(d(q)<1.) q+=v*.75; n=-normalize(vec3(d(q+vec3(1,0,0))-d(q-vec3(1,0,0)),d(q+vec3(0,1,0))-d(q-vec3(0,1,0)),d(q+vec3(0,0,1))-d(q-vec3(0,0,1)))); break; } }
      float y=(p.y-119.)/200.; vec3 liq=mix(b*.55+c,c,smoothstep(0.,.95,y))*(.75+.5*(1.-y)); vec3 bl=mix(a*1.5,b*.8,smoothstep(.0,1.,(q.y-119.)/200.))*(.72+.28*max(0.,-dot(n,v))+.35*max(0.,-n.y)); vec3 k=mix(liq,bl,h);
      vec3 N=normalize(vec3(p.x,0.,p.z)); float fr=pow(1.-abs(dot(N,v)),3.); k+=vec3(.5)*fr*.35; float br=smoothstep(.972,.99,dot(N,normalize(vec3(-.55,0.,.83)))); k+=vec3(.55)*br;
      gl_FragColor=vec4(k,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); vid.castShadow = false; G.add(vid);
  return { o: G, w: 104, h: 377, d: 104, luz: { p: [0, 210, 60], col: LAV[v || 0][1], f: 110000 } };
}
// Lámparas: la bombilla está en su malla o, si no la hay, en el centro de la cabeza (lo más alto del modelo).
async function flexo(n, esc, gira, col, f, malla) {
  const s = await clon(n), q = apoya(s, esc, gira), v = new T.Vector3(), c = new T.Vector3(); let k = 0; q.o.updateMatrixWorld(true);
  s.traverse((o) => { if (!o.isMesh || (malla && !o.name.includes(malla) && !o.parent.name.includes(malla))) return; if (malla) { o.material = std({ color: 0x331a05, emissive: col, emissiveIntensity: 5 }); o.castShadow = false; } const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (malla || v.y > q.h * 0.86) { c.add(v); k++; } } }); c.divideScalar(k);
  if (!malla) { const b = pon(new T.SphereGeometry(17, 24, 16), std({ color: 0x331a05, emissive: col, emissiveIntensity: 5 }), c.x, c.y - 22, c.z); b.castShadow = false; q.o.add(b); }
  q.luz = { p: [c.x, c.y - (malla ? 20 : 45), c.z + 25], col, f }; return q;
}

// ---------- Tus juegos y tus modelos ----------
const suelta = (o) => o.traverse((x) => { if (x.geometry && !x.geometry.userData.comun) x.geometry.dispose(); for (const m of [].concat(x.material || [])) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
async function juego(g, v) {
  const VJ = window.Visor3D, G = new T.Group(), p = g.platform;
  if (v === 2) { const s = await VJ.makeCart(T, g, { cover: window.Boxshelf.portada(g) }); const [w, h, d] = s.userData.size; s.traverse((o) => { o.castShadow = o.receiveShadow = true; }); s.position.y = h / 2; G.add(s); return { o: G, w, h, d, tira: () => suelta(G) }; }
  const c = await window.RelicarioEstanteria.caras(g); if (!c) return null; const pl = !!VJ.boxMeasures(p).plastic, m = (o) => std({ roughness: pl ? 0.32 : 0.62, ...o }), tx = c.im.map((im) => { const t = new T.Texture(im); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; });
  const RC = window.RelicarioCajas, [fr, ba, lo] = tx.map((map) => m({ map })), [de, iz, ar, ab] = c.col.map((x) => m({ color: new T.Color(x) })), s = RC && RC.has(p) ? RC.cerrada(T, p, RC.materiales(T, p, tx)) : RC && !pl ? RC.carton(T, c, RC.cartonMats(T, c, tx)) : pon(new T.BoxGeometry(c.W, c.H, c.depth), c.land ? [de, iz, lo, ab, fr, ba] : [de, lo, ar, ab, fr, ba]); G.add(s);
  const tira = () => { suelta(G); c.im.forEach((x) => x.close()); }; if (v === 1) { s.rotation.x = -Math.PI / 2; s.position.y = c.depth / 2; return { o: G, w: c.W, h: c.depth, d: c.H, tira }; } s.position.y = c.H / 2; return { o: G, w: c.W, h: c.H, d: c.depth, tira };
}
// Modelo de la Vitrina: 23 cm el lado mayor, de pie en una peana negra (se quita con X).
async function figura(n, v) {
  const { root, clips } = await window.RelicarioVitrina.carga(n), quieto = document.documentElement.classList.contains('reduce-motion'); let mix = null; if (clips.length) { mix = new T.AnimationMixer(root); mix.clipAction(clips[0]).play(); mix.setTime(0); }
  root.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; }); const q = apoya(root), e = 235 / Math.max(q.w, q.h, q.d, 1e-6), G = new T.Group(), pe = v === 1 ? 0 : 13; q.o.scale.setScalar(e); q.o.position.y = pe; G.add(q.o); let w = q.w * e, d = q.d * e;
  if (pe) { const r = Math.max(45, Math.min(118, Math.hypot(Math.min(w, d), Math.min(w, d)) * 0.5 + 12)), f = Math.max(w, d) > r * 2 ? tabla(w + 16, pe, d + 16, std({ color: 0x0d0e11, roughness: 0.3, metalness: 0.2 }), 1.6) : pon(new T.CylinderGeometry(r - 3, r, pe, 64), std({ color: 0x0d0e11, roughness: 0.3, metalness: 0.2 })); f.position.y = pe / 2; G.add(f); w = Math.max(w, f.isMesh && f.geometry.type === 'CylinderGeometry' ? r * 2 : w + 16); d = Math.max(d, f.geometry.type === 'CylinderGeometry' ? r * 2 : d + 16); }
  return { o: G, w, h: q.h * e + pe, d, anima: mix && !quieto ? (dt) => mix.update(dt) : null, tira: () => suelta(G) };
}
// Las consolas son las mismas que se usan para jugar, apagadas; las plegables, abiertas. Cada una se carga entera: sus tapas llevan
// un recorte ligado a su propio modelo y con una copia saldrían abiertas.
async function consola(n) {
  const C = await window.RelicarioConsolas.carga(T, GLTFLoader, n); C.pon({ mete: 0, hunde: 0, puerta: 0, bandeja: 0, on: 0, pulsa: 0, tapa: 0, abre: C.concha ? 1 : 0 }); if (C.luz) C.luz.emissiveIntensity = 0; if (C.tipo === 'mano' && !C.concha) C.R.quaternion.copy(C.poseJuega);
  const q = apoya(C.R); q.tira = () => suelta(C.R); return q;
}

// ---------- Catálogo ----------
export const norma = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const NOMBRE = { nes: 'NES', snes: 'Super Nintendo', n64: 'Nintendo 64', gc: 'GameCube', wii: 'Wii', gb: 'Game Boy', gba: 'Game Boy Advance', nds: 'Nintendo DS Lite', '3ds': 'New Nintendo 3DS', switch: 'Nintendo Switch', ps1: 'PlayStation', ps2: 'PlayStation 2', ps3: 'PlayStation 3', ps4: 'PlayStation 4', x360: 'Xbox 360', dc: 'Dreamcast' };
export function catalogo(B) {
  const S = window.RelicarioSobres, W = window.RelicarioVitrina, J = window.RelicarioTusJuegos, VJ = window.Visor3D, plats = (B.library.platforms || []), orden = new Map(plats.map((p, i) => [p.id, i])), nom = new Map(plats.map((p) => [p.id, p.name])), defs = new Map(), porId = new Map((B.library.games || []).map((g) => [String(g.id), g])); let porNombre = null;
  const alta = (d) => { defs.set(d.k, d); return d; }, titulo = (g) => String(g.title || '').replace(/ - /g, ': ');
  const defJuego = (g) => defs.get('j:' + g.id) || alta({ k: 'j:' + g.id, cat: 'juegos', t: titulo(g), s: nom.get(g.platform) || g.platform, p: g.platform, g, get img() { return B.portada(g); }, a: (() => { const f = VJ.boxMeasures(g.platform).fixed; return f ? f[0] / f[1] : 0.72; })(), va: VJ.isDisc(g.platform) ? ['De pie', 'Tumbada'] : ['De pie', 'Tumbada', 'Solo el cartucho'], haz: (v) => juego(g, v) });
  const L = { juegos: [], posters: [], cartas: [], figuras: [], consolas: [], luces: [], baldas: [] };
  const abc = new Intl.Collator('es', { sensitivity: 'base' }), mios = [...((J && J.games) || [])].filter((g) => plats.some((p) => p.id === g.platform)); L.juegos = mios.sort((a, b) => (orden.get(a.platform) - orden.get(b.platform)) || abc.compare(a.title, b.title)).map(defJuego);
  for (const c of (S && S.mias && S.mias()) || []) { const b = { t: c.title, s: c.game, url: c.url, img: c.url }; L.posters.push(alta({ ...b, k: 'p:' + c.key, cat: 'posters', a: 5 / 7, pared: 1, va: MARCOS, haz: (v) => poster(c, v) })); L.cartas.push(alta({ ...b, k: 'c:' + c.key, cat: 'cartas', a: 5 / 7, haz: () => carta(c) })); }
  for (const m of (W && W.mios && W.mios()) || []) L.figuras.push(alta({ k: 'v:' + m.name, cat: 'figuras', t: m.title, s: m.gameName || 'De tu Vitrina', img: m.thumb, a: 1, va: ['Con peana', 'Sin peana'], haz: (v) => figura(m.name, v) }));
  for (const n in NOMBRE) if (window.RelicarioConsolas.hay(n)) L.consolas.push(alta({ k: 'x-' + n, cat: 'consolas', t: NOMBRE[n], s: 'Consola', haz: () => consola(n) }));
  if (window.MusicaPantalla) L.luces.push(alta({ k: 'tocadiscos', cat: 'luces', t: 'Tocadiscos', s: 'Pon tu música', usa: 'Poner música', haz: () => tocadiscos(glb) })); // 3.13.0
  L.luces.push(alta({ k: 'altavoces', cat: 'luces', t: 'Altavoces', s: 'Negros, con madera', va: ['Uno', 'La pareja'], haz: (v) => altavoces(v) })); // 3.13.1
  for (const d of [{ k: 'lava', t: 'Lámpara de lava', s: 'Se mueve y da luz', va: LAVAS, haz: async (v) => lava(v) },
    { k: 'flexo', t: 'Flexo naranja', s: 'Da luz', haz: () => flexo('flexo', 620, -Math.PI / 2, 0xffb066, 190000) },
    { k: 'tubo', t: 'Lámpara de tubería', s: 'Da luz', haz: () => flexo('tubo', 1000, 0, 0xffa04a, 170000, 'bulb') },
    { k: 'aloe', t: 'Aloe', s: 'Planta', haz: async () => apoya(await clon('aloe'), 1000) }, { k: 'planta', t: 'Planta de hoja grande', s: 'Planta', haz: async () => apoya(await clon('planta'), 480) },
    { k: 'radio', t: 'Radiocasete', s: 'Para el mueble', haz: async () => apoya(await clon('radio'), 760) }, { k: 'walkman', t: 'Walkman', s: 'Con su cinta', haz: async () => apoya(await clon('walkman'), 1000) }, { k: 'pato', t: 'Patito de goma', s: 'Porque sí', haz: async () => apoya(await clon('pato'), 400) }]) L.luces.push(alta({ ...d, cat: 'luces' }));
  for (const [k, t, w] of [['balda-c', 'Balda corta', 520], ['balda-l', 'Balda larga', 900]]) L.baldas.push(alta({ k, cat: 'baldas', t, s: 'Va en la pared y aguanta cosas', pared: 1, balda: w, async haz(v, { mats }) { const G = new T.Group(), o = tabla(w, 26, 190, mats.mm); o.position.set(0, 0, 95); G.add(o); return { o: G, w, h: 26, d: 190 }; } }));
  // De lo guardado a la cosa: el juego, por su número y, si el catálogo ha cambiado, por consola y nombre.
  const de = (q) => {
    if (!q.k.startsWith('j:')) return defs.get(q.k) || null; const g = porId.get(q.k.slice(2)); if (g && (!q.n || norma(g.title) === q.n)) return defJuego(g);
    if (!porNombre) { porNombre = new Map(); for (const o of B.library.games || []) { const k = o.platform + '|' + norma(o.title); if (!porNombre.has(k)) porNombre.set(k, o); } } const o = porNombre.get(q.p + '|' + q.n); return o ? defJuego(o) : null;
  };
  return { L, de };
}
export const CATS = [['juegos', 'Juegos'], ['posters', 'Pósters'], ['cartas', 'Cartas'], ['figuras', 'Vitrina'], ['consolas', 'Consolas'], ['luces', 'Lámparas y más'], ['baldas', 'Baldas'], ['cuarto', 'Cuarto y luz'], ['ejemplos', 'Ejemplos']];
