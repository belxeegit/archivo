// relicario 4.4.0 — Las teles que se pueden poner en tu setup, de los años 50 a hoy. Sirven para lo mismo que la de siempre: vídeos y jugar.
// Cada una devuelve lo que usa meter-consola.js: { id, plana, R, U, pan, centro, tam, frente, cubre, cristal, techo }. Medidas en mm.
import * as T from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
const url = (n) => new URL('./arte/teles/' + n, import.meta.url).href;
// ancho: lo que mide de lado a lado; gira: para que mire hacia ti; techo: se le pueden dejar cosas encima (con antena, no).
export const TELES = [
  { k: 'auto', t: 'La de cada consola', s: 'De tubo con las antiguas y plana con las nuevas', img: url('auto.webp'), a: 1.5 },
  { k: 'tubo', t: 'De tubo', s: 'La de siempre, con todas las consolas', img: url('tubo.webp'), a: 1 },
  { k: '50', t: 'Años 50', s: 'Granate, con rejilla y dos ruedas', ancho: 500, techo: 1, img: url('50.webp'), a: 1 },
  { k: '60', t: 'Años 60', s: 'Portátil roja, con antena de cuernos', ancho: 440, img: url('60.webp'), a: 1 },
  { k: 'azul', t: 'Años 70, azul', s: 'De plástico, con antena de cuernos', ancho: 470, gira: Math.PI / 2, img: url('azul.webp'), a: 1 },
  { k: '70', t: 'Años 70, de madera', s: 'Portátil, con asa y dos ruletas', ancho: 540, img: url('70.webp'), a: 1 },
  { k: '80', t: 'Años 80', s: 'Color crema, con botones para cada canal', ancho: 400, gira: Math.PI, techo: 1, img: url('80.webp'), a: 1 },
  { k: '90', t: 'Años 90', s: 'Negra y grande, de 29 pulgadas', ancho: 650, techo: 1, img: url('90.webp'), a: 1 },
  { k: 'plana', t: 'Plana pequeña', s: 'La de las consolas nuevas, con todas', img: url('plana.webp'), a: 1 },
  { k: '55', t: 'Plana de 55 pulgadas', s: 'Casi sin marco: ocupa media pared', img: url('55.webp'), a: 1.5 },
];

export async function carga(k) {
  const D = TELES.find((t) => t.k === k); if (!D) return null; if (k === '55') return { id: k, plana: true, ...grande() };
  const L = new GLTFLoader(); L.register((p) => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'RELICARIO_texturas' }; });
  const sc = (await L.parseAsync(await fetch(url(k + '.glb')).then((r) => r.arrayBuffer()), '')).scene, R = new T.Group(), M = new T.Group(); M.add(sc); R.add(M); M.rotation.y = D.gira || 0; R.updateMatrixWorld(true);
  const cj = () => new T.Box3().setFromObject(M, true), t = cj().getSize(new T.Vector3()); M.scale.setScalar(D.ancho / t.x); R.updateMatrixWorld(true); const b = cj(), c = b.getCenter(new T.Vector3()); M.position.set(-c.x, -b.min.y, -c.z); R.updateMatrixWorld(true);
  let pan = null; const fuera = []; sc.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (o.name === 'pan') pan = o; else if (o.material.transparent) { if (o.material.opacity < 0.05) fuera.push(o); Object.assign(o.material, { transparent: false, depthWrite: true, alphaTest: 0.5 }); } }); for (const o of fuera) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } // el cristal que traen, que taparía la pantalla
  const q = window.RelicarioConsolas.pantalla(pan, 'tubo'), cr = new T.Mesh(pan.geometry, new T.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.16, transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, envMapIntensity: 0.3 }));
  pan.parent.add(cr); cr.position.copy(pan.position); cr.quaternion.copy(pan.quaternion); cr.scale.copy(pan.scale); cr.renderOrder = 2; return { ...q, id: k, plana: false, R, cristal: cr.material, cubre: 0.925, techo: !!D.techo };
}

// 55 pulgadas: el cristal hasta el borde, un filo de metal, la caja de detrás en la mitad de abajo y dos patas.
function grande() {
  const R = new T.Group(), W = 1210, A = 681, Y = 78, neg = new T.MeshStandardMaterial({ color: 0x08090a, roughness: 0.2, metalness: 0.1 }), met = new T.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.35, metalness: 0.85 }), gris = new T.MeshStandardMaterial({ color: 0x141518, roughness: 0.6 });
  const pon = (g, m, x, y, z) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; R.add(o); return o; }, cy = Y + 13 + A / 2;
  pon(new T.BoxGeometry(W + 14, A + 20, 7), met, 0, cy - 3, -4.2); pon(new T.BoxGeometry(W + 10, A + 16, 1), neg, 0, cy - 3, 0); pon(new T.BoxGeometry(W * 0.86, A * 0.52, 40), gris, 0, Y + A * 0.3, -27);
  for (const s of [-1, 1]) { const x = s * W * 0.36; pon(new T.BoxGeometry(26, Y - 4, 8), met, x, (Y + 4) / 2, -14); pon(new T.BoxGeometry(26, 7, 250), met, x, 3.5, -14); }
  const pan = pon(new T.PlaneGeometry(W, A), neg, 0, cy, 0.8), led = new T.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 1 }); pon(new T.BoxGeometry(5, 1.2, 1), led, 0, Y + 1, 0.6).castShadow = false;
  R.updateMatrixWorld(true); return { ...window.RelicarioConsolas.pantalla(pan, 'plana'), R, led, cubre: 1, techo: false, z: -268, zona: [[-W / 2 - 8, W / 2 + 8, -326, -262], [-W * 0.36 - 16, -W * 0.36 + 16, -412, -152], [W * 0.36 - 16, W * 0.36 + 16, -412, -152]] };
}
