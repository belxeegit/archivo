// relicario 3.8.0 — Las cosas que se pueden poner en el setup: tus juegos, tus cartas, tus modelos de la Vitrina, las 16 consolas,
// lámparas, plantas y baldas. Cada una se carga al cogerla y devuelve { o, w, h, d }: base en y = 0 y centrada (o centrada del todo,
// si va en la pared). «tira» suelta lo que solo usa ella; «anima» es su animación, si el modelo trae.
import * as T from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { tabla, crudo } from './cuarto.js';
import { tocadiscos, COLORES } from './tocadiscos.js';
import { vitrina, VITRINAS } from './vitrina.js';
import { ikea } from './ikea.js';
import { alAire } from './brisa.js';
import { velas } from './velas.js';
import { MUEBLES } from './muebles.js';
import { ASIENTOS } from './asientos.js';
import { ventana, VENTANAS, ALTURA, otraTela, otroMarco, telaDe } from './ventana.js';
import { recreativa } from './recreativa.js';
import { gato, GATOS, MODELO } from './gato.js';
import { tapado, SELLOS } from './album.js';
import { norma, mide, escala, enPared, dice } from './tamanos.js';
export { norma, dice };
const memo = {}, una = (k, f) => memo[k] || (memo[k] = f().catch((e) => { delete memo[k]; throw e; }));
const url = (n) => new URL('./arte/' + n, import.meta.url).href;
const glb = (n) => una(n, async () => { const L = new GLTFLoader(); L.register((p) => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'RELICARIO_texturas' }; }); return (await L.parseAsync(await fetch(url(n + '.glb')).then((r) => r.arrayBuffer()), '')).scene; });
const std = (o) => new T.MeshStandardMaterial(o), pon = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
// Una carta, encogida al leerla: las originales pesan varios megas.
async function foto(u, max = 1536) {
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
const mDorso = std({ color: 0x0b0b0d, roughness: 0.5 }), mAtril = new T.MeshPhysicalMaterial({ color: 0x1a1f22, roughness: 0.06, transparent: true, blending: T.AdditiveBlending, depthWrite: false, envMapIntensity: 0.8 });
async function carta(c) {
  const G = new T.Group(), H = 128, W = H * 5 / 7, I = new T.Group(), { t: map, a: ap } = await foto(c.url, 720), a = ap / (5 / 7); if (a > 1) { map.repeat.x = 1 / a; map.offset.x = (1 - 1 / a) / 2; } else { map.repeat.y = a; map.offset.y = (1 - a) / 2; }
  const s = new T.Shape(), r = 5, x = W / 2, y = H / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new T.ShapeGeometry(s, 8), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
  // Papel satinado: con barniz reflejaba el cuarto entero de frente y parecía que se veía la pared a través. Y con canto, que sin grosor era una lámina.
  // La cara va separada del canto casi medio milímetro: con menos, de lejos se mezclan y sale a rayas blancas (4.15.0).
  const cara = new T.MeshPhysicalMaterial({ map, roughness: 0.62, specularIntensity: 0.35 }), canto = std({ color: 0xe4e1da, roughness: 0.8 }), GR = 1.6;
  I.add(pon(g, cara, 0, 0, GR + 0.4)); const at = pon(g, mDorso, 0, 0, -0.4); at.rotation.y = Math.PI; I.add(at, pon(new T.ExtrudeGeometry(s, { depth: GR, bevelEnabled: false, curveSegments: 8 }), canto));
  I.position.set(0, H / 2 * Math.cos(0.2) + 7, -6); I.rotation.x = -0.2; G.add(I);
  // El atril, transparente de verdad (solo brilla) y con el labio bajo, para no tapar el dibujo con un velo blanco.
  const ba = tabla(W * 0.8, 7, 46, mAtril, 2); ba.position.set(0, 3.5, 2); const l = tabla(W * 0.8, 9, 3, mAtril, 1.4); l.position.set(0, 9, 19); for (const o of [ba, l]) { o.castShadow = false; o.renderOrder = 3; } G.add(ba, l);
  return { o: G, w: W, h: H + 6, d: 50, tira: () => { map.dispose(); cara.dispose(); canto.dispose(); } };
}

// ---------- Lámpara de lava ----------
export const LAVAS = ['Naranja', 'Morada', 'Verde', 'Roja']; const LAV = [[0xff5a10, 0xff2a00, 0x4a0a00], [0xff3fb0, 0x8a2bff, 0x16063a], [0x9dff3a, 0x18c85a, 0x02301c], [0xff1a0c, 0xe00508, 0x3c0003]];
export const reloj = { value: 0 };
// 5.21.0: la roja, con la cera translúcida: la bombilla la alumbra desde abajo, se aclara en el borde, donde es más fina, y se estira al subir. El contorno sale del punto más denso de cada rayo, así que no hace dientes.
const ROJA = `varying vec3 p,o; uniform float t,f; uniform vec3 a,b,c;
    float R(float y){return y<180.?mix(47.,45.,smoothstep(140.,180.,y)):y<250.?mix(45.,38.,(y-180.)/70.):mix(38.,28.,(y-250.)/70.);}
    vec4 B6[6]; float S6[6]; // las bolas de cera se colocan una vez por punto, no en cada paso del rayo
    void pon(){ for(int i=0;i<6;i++){ float k=float(i),w=.085+.03*fract(k*.618),g=t*w+f+k*1.9,y=.5-.5*cos(g),r=(11.5+8.*fract(k*.37+.2))*mix(1.12,.82,y); B6[i]=vec4(sin(t*.11+k*2.4)*11.,mix(122.,306.,y),cos(t*.09+k*1.7)*11.,r*r); S6[i]=abs(sin(g)); } }
    float d(vec3 q){ float s=0.; for(int i=0;i<6;i++){ vec3 e=q-B6[i].xyz; e.y*=1.-.34*S6[i]; e.xz*=1.+.14*S6[i]; s+=B6[i].w/dot(e,e); } vec3 e=q-vec3(0.,110.,0.); e.xz*=.5; return s+430./dot(e,e); }
    void main(){ pon(); vec3 v=normalize(p-o),q=p,z=p; float M=0.,g=0.,n=0.; bool h=false; vec3 x=p; for(int i=0;i<44;i++){ q+=v*2.4; if(length(q.xz)>R(q.y)-.5&&i>0) break; float e=d(q); if(e>M){ M=e; z=q; } if(e>1.){ n+=2.4; if(!h){ h=true; vec3 A=q-v*2.4,B=q; for(int j=0;j<5;j++){ vec3 C=(A+B)*.5; if(d(C)>1.) B=C; else A=C; } x=B; } } g+=e; }
      for(float s=1.2;s>.1;s*=.5){ float e1=d(z+v*s),e2=d(z-v*s); if(e1>M){M=e1;z+=v*s;} else if(e2>M){M=e2;z-=v*s;} }
      float an=max(fwidth(p.x)+fwidth(p.y)+fwidth(p.z),.02),cu=h?1.:0.; vec3 w=h?x:z; vec2 E=vec2(.8,0.); vec3 G=vec3(d(w+E.xyy)-d(w-E.xyy),d(w+E.yxy)-d(w-E.yxy),d(w+E.yyx)-d(w-E.yyx))/1.6,N1=-normalize(G); cu=smoothstep(-.9,.9,(M-1.)/max(length(G)*an,.004));
      float yw=clamp((w.y-119.)/200.,0.,1.),y=(p.y-119.)/200.,fino=1.-smoothstep(4.,42.,n),lu=exp(-yw*1.9);
      vec3 ce=mix(b*.5,a,lu)*(.34+.95*lu); ce*=.72+.5*max(0.,-N1.y)+.16*max(0.,dot(N1,-v)); ce+=vec3(1.,.1,.03)*(.1+.36*lu)*fino; ce+=vec3(1.,.22,.06)*exp(-yw*9.)*.42; ce+=vec3(1.,.5,.4)*.1*pow(max(0.,dot(reflect(v,N1),normalize(vec3(-.5,.6,.6)))),18.);
      vec3 li=mix(b*.42,c*.62,smoothstep(0.,.9,y))*(.5+.9*exp(-max(y,0.)*2.6)); li+=b*.02*min(g*.12,6.)*(1.1-.7*y); vec3 k=mix(li,ce,cu);
      vec3 N=normalize(vec3(p.x,6.,p.z)); float co=abs(dot(N,v)); k*=mix(.55,1.,smoothstep(0.,.35,co)); k+=vec3(.5,.46,.46)*pow(1.-co,4.)*.3; // el cristal: oscurece y brilla en el canto
      vec3 rf=reflect(v,N); float al=smoothstep(.0,.12,y)*(1.-smoothstep(.78,1.,y)); k+=vec3(.95,.93,.9)*(.2*smoothstep(.925,.985,dot(normalize(rf.xz),normalize(vec2(-.72,.7))))+.1*smoothstep(.975,.995,dot(normalize(rf.xz),normalize(vec2(.9,.44)))))*al;
      gl_FragColor=vec4(k,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
const canto = (p, e = 1.2) => p.flatMap((q, i) => { if (!i || i === p.length - 1) return [q]; const l = (r) => { const x = r[0] - q[0], y = r[1] - q[1], k = Math.min(0.4, e / Math.hypot(x, y)); return [q[0] + x * k, q[1] + y * k]; }, A = l(p[i - 1]), B = l(p[i + 1]); return [l([A[0], A[1]]), [(A[0] + B[0] + 2 * q[0]) / 4, (A[1] + B[1] + 2 * q[1]) / 4], B]; }); // los cantos del metal, matados pero marcados
function lava(v) {
  const G = new T.Group(), cr = std({ color: 0xc4c7cd, metalness: 1, roughness: 0.22 }), L = (p, m) => pon(new T.LatheGeometry(p.map(([a, b]) => new T.Vector2(a, b)), 64), m), [a, b, c] = LAV[v || 0].map((h) => new T.Color(h));
  const K = v === 3 ? (p) => canto(p).flatMap((q, i, l) => (i < l.length - 1 && Math.hypot(l[i + 1][0] - q[0], l[i + 1][1] - q[1]) > 8 ? [q, [q[0] + (l[i + 1][0] - q[0]) * 0.03, q[1] + (l[i + 1][1] - q[1]) * 0.03], [q[0] + (l[i + 1][0] - q[0]) * 0.97, q[1] + (l[i + 1][1] - q[1]) * 0.97]] : [q])) : (p) => p; G.add(L(K([[0, 0], [50, 0], [52, 3], [34, 62], [33, 66], [47, 118], [46, 121], [40, 121]]), cr), L(K([[27, 318], [28, 320], [19, 372], [16, 376], [0, 377]]), cr));
  const U = { t: reloj, a: { value: a }, b: { value: b }, c: { value: c }, f: { value: Math.random() * 40 } };
  const vid = L([[45, 119], [47, 140], [45, 180], [38, 250], [28, 320]], new T.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 p,o; void main(){p=position; o=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: v === 3 ? ROJA : `varying vec3 p,o; uniform float t,f; uniform vec3 a,b,c;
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
// ---------- 4.1.0: neones de pared ----------
// Tubo de vidrio con su luz, el resplandor en la pared y las patillas que lo sujetan.
export const NEONES = ['Rosa', 'Azul', 'Verde', 'Ámbar', 'Blanco']; const NEO = [0xff2f8e, 0x2f8bff, 0x2fe87a, 0xff9a2a, 0xfff0dc];
const TRAZOS = { // en mm, desde el centro; cada lista es un tubo, y el que acaba donde empieza se cierra
  corazon: [[[-30, 90], [-90, 90], [-90, 60], [-120, 60], [-120, 0], [-90, 0], [-90, -30], [-60, -30], [-60, -60], [-30, -60], [-30, -90], [30, -90], [30, -60], [60, -60], [60, -30], [90, -30], [90, 0], [120, 0], [120, 60], [90, 60], [90, 90], [30, 90], [30, 60], [-30, 60], [-30, 90]]],
  mando: [[[-150, 75], [150, 75], [190, 45], [190, -45], [150, -75], [-150, -75], [-190, -45], [-190, 45], [-150, 75]], [[-118, 38], [-92, 38], [-92, 13], [-67, 13], [-67, -13], [-92, -13], [-92, -38], [-118, -38], [-118, -13], [-143, -13], [-143, 13], [-118, 13], [-118, 38]], 'o:75:-14:20', 'o:131:14:20', [[-28, -34], [-6, -34]], [[14, -34], [36, -34]]],
  play: [[[-210, -70], [-210, 70], [-150, 70], [-125, 48], [-125, 18], [-150, -4], [-206, -4]], [[-85, 70], [-85, -70], [-15, -70]], [[15, -70], [62, 70], [109, -70]], [[33, -22], [91, -22]], [[125, 70], [170, 2], [215, 70]], [[170, -4], [170, -70]]],
};
class Quebrada extends T.Curve { // recta a recta, con las esquinas dobladas como las dobla el vidrio
  constructor(p, r) { super(); const n = p.length, cer = p[0][0] === p[n - 1][0] && p[0][1] === p[n - 1][1], P = p.map(([x, y]) => new T.Vector3(x, y, 0)), l = (this.c = new T.CurvePath()), q = cer ? P.slice(0, -1) : P, m = q.length, cor = (i) => { const a = q[(i - 1 + m) % m], b = q[i % m], c = q[(i + 1) % m], d = Math.min(r, a.distanceTo(b) / 2, b.distanceTo(c) / 2); return [b.clone().lerp(a, d / a.distanceTo(b)), b, b.clone().lerp(c, d / b.distanceTo(c))]; }; let u = cer ? cor(0)[2] : q[0]; for (let i = 1; i < (cer ? m + 1 : m - 1); i++) { const [a, b, c] = cor(i % m); if (u.distanceTo(a) > 0.01) l.add(new T.LineCurve3(u, a)); l.add(new T.QuadraticBezierCurve3(a, b, c)); u = c; } if (!cer) l.add(new T.LineCurve3(u, q[m - 1])); this.cer = cer; }
  getPoint(t, o) { return this.c.getPoint(t, o); }
}
function neon(cual, v) {
  const G = new T.Group(), col = new T.Color(NEO[v || 0]), claro = col.clone().lerp(new T.Color(0xffffff), 0.62), Z = 24, tubo = crudo({ color: claro.multiplyScalar(1.5), toneMapped: false }), funda = crudo({ color: col, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), pata = std({ color: 0x1a1b1e, roughness: 0.5 }), caja = new T.Box3();
  const c = document.createElement('canvas'), K = 0.8, M = 150, tr = TRAZOS[cual].map((p) => (typeof p === 'string' ? (([, x, y, r]) => Array.from({ length: 25 }, (_, i) => [+x + r * Math.cos(i / 24 * 6.2832), +y + r * Math.sin(i / 24 * 6.2832)]).map((q, i, l) => (i === 24 ? l[0] : q)))(p.split(':')) : p)), xs = tr.flat().map((q) => q[0]), ys = tr.flat().map((q) => q[1]), W = Math.max(...xs) * 2 + 20, H = Math.max(...ys) * 2 + 20;
  for (const p of tr) { const cu = new Quebrada(p, 14), n = Math.max(24, Math.round(cu.getLength() / 2.5)); for (const [r, m] of [[3.6, tubo], [6.4, funda]]) { const o = new T.Mesh(new T.TubeGeometry(cu, n, r, 12, cu.cer), m); o.position.z = Z; if (r > 5) o.renderOrder = 4; G.add(o); if (!cu.cer && r < 5) for (const q of [p[0], p[p.length - 1]]) { const e = new T.Mesh(new T.SphereGeometry(r, 12, 8), m); e.position.set(q[0], q[1], Z); G.add(e); } } for (const t of p.length > 6 ? [0.12, 0.62] : [0.5]) { const q = cu.getPointAt(t); G.add(pon(new T.CylinderGeometry(2.2, 2.2, Z, 10).rotateX(Math.PI / 2), pata, q.x, q.y, Z / 2)); } }
  // El resplandor: el mismo dibujo, muy desenfocado, sobre la pared.
  c.width = Math.round((W + 2 * M) * K); c.height = Math.round((H + 2 * M) * K); const x = c.getContext('2d'); x.scale(K, -K); x.translate(W / 2 + M, -H / 2 - M); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#fff'; for (const [b, w, a] of [[46, 34, 0.75], [14, 12, 0.6]]) { x.filter = `blur(${b * K}px)`; x.lineWidth = w; x.globalAlpha = a; for (const p of tr) { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.stroke(); } }
  const t = new T.CanvasTexture(c), mr = crudo({ color: col, map: t, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), re = new T.Mesh(new T.PlaneGeometry(W + 2 * M, H + 2 * M), mr); re.position.z = 2.5; re.renderOrder = 2; G.add(re);
  return { o: G, w: W, h: H, d: Z + 6, luz: { p: [0, 0, 150], col: NEO[v || 0], f: 130000 }, tira: () => { t.dispose(); mr.dispose(); tubo.dispose(); funda.dispose(); pata.dispose(); G.traverse((o) => o.geometry && o.geometry.dispose()); } };
}
// Lámparas: la bombilla está en su malla o, si no la hay, en el centro de la cabeza (lo más alto del modelo).
async function flexo(n, esc, gira, col, f, malla) {
  const s = await clon(n), q = apoya(s, esc, gira), v = new T.Vector3(), c = new T.Vector3(); let k = 0; q.o.updateMatrixWorld(true);
  s.traverse((o) => { if (!o.isMesh || (malla && !o.name.includes(malla) && !o.parent.name.includes(malla))) return; if (malla) { o.material = std({ color: 0x331a05, emissive: col, emissiveIntensity: 5 }); o.castShadow = false; } const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (malla || v.y > q.h * 0.86) { c.add(v); k++; } } }); c.divideScalar(k);
  if (!malla) { const b = pon(new T.SphereGeometry(17, 24, 16), std({ color: 0x331a05, emissive: col, emissiveIntensity: 5 }), c.x, c.y - 22, c.z); b.castShadow = false; q.o.add(b); }
  q.luz = { p: [c.x, c.y - (malla ? 20 : 45), c.z + 25], col, f }; return q;
}

// ---------- Tus juegos y tus modelos ----------
// Cómo se pone un juego. El número se guarda, así que los nuevos van al final: 3 de lomo, 4 y 5 apoyado en lo que tenga a su izquierda o a su derecha.
export const DE_LOMO = 3, APOYADO = 4, TUMBADA = 1; const POSES = ['De pie', 'Tumbada', 'Solo el cartucho', 'De lomo', 'Apoyada a la izquierda', 'Apoyada a la derecha'], LADEA = 0.2;
const sigPose = (cart) => (v) => ({ 0: 3, 3: 4, 4: 5, 5: 1, 1: cart ? 2 : 0, 2: 0 })[v] ?? 0;
const suelta = (o) => o.traverse((x) => { if (x.geometry && !x.geometry.userData.comun) x.geometry.dispose(); for (const m of [].concat(x.material || [])) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } });
async function juego(g, v) {
  const VJ = window.Visor3D, G = new T.Group(), p = g.platform;
  if (v === 2) { const s = await VJ.makeCart(T, g, { cover: window.Boxshelf.portada(g) }); const [w, h, d] = s.userData.size; s.traverse((o) => { o.castShadow = o.receiveShadow = true; }); s.position.y = h / 2; G.add(s); return { o: G, w, h, d, tira: () => suelta(G) }; }
  const c = await window.RelicarioEstanteria.caras(g); if (!c) return null; // de lomo o tumbado, la portada y la contraportada casi no se ven: más pequeñas, que una balda entera pesa
  if (v === TUMBADA || v >= DE_LOMO) for (const i of [0, 1]) { const im = c.im[i], k = v === TUMBADA ? 0.6 : 0.4; if (im && im.height > 500) { c.im[i] = await createImageBitmap(im, { resizeWidth: Math.round(im.width * k), resizeHeight: Math.round(im.height * k), resizeQuality: 'high' }); im.close(); } }
  const pl = !!VJ.boxMeasures(p).plastic, m = (o) => std({ roughness: pl ? 0.32 : 0.62, ...o }), tx = c.im.map((im) => { const t = new T.Texture(im); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; });
  const RC = window.RelicarioCajas, [fr, ba, lo] = tx.map((map) => m({ map })), [de, iz, ar, ab] = c.col.map((x) => m({ color: new T.Color(x) })), s = RC && RC.has(p) ? RC.cerrada(T, p, RC.materiales(T, p, tx)) : RC && !pl ? RC.carton(T, c, RC.cartonMats(T, c, tx)) : pon(new T.BoxGeometry(c.W, c.H, c.depth), c.land ? [de, iz, lo, ab, fr, ba] : [de, lo, ar, ab, fr, ba]); G.add(s);
  const tira = () => { suelta(G); c.im.forEach((x) => x.close()); }; if (v === 1) { s.rotation.x = -Math.PI / 2; s.position.y = c.depth / 2; return { o: G, w: c.W, h: c.depth, d: c.H, lomo: c.land ? Math.PI : Math.PI / 2, tira }; } /* lomo: lo que hay que girarla para verlo de frente */
  if (v >= DE_LOMO) { // el lomo mira hacia ti; las apaisadas lo llevan arriba y se ponen de lado, como en la estantería
    const P = new T.Group(), h = c.land ? c.W : c.H, f = c.land ? c.H : c.W, g = c.depth, a = v === DE_LOMO ? 0 : v === APOYADO ? LADEA : -LADEA, co = Math.cos(a), se = Math.sin(Math.abs(a)); if (c.land) { s.rotation.z = -Math.PI / 2; P.rotation.y = -Math.PI / 2; } else P.rotation.y = Math.PI / 2; P.add(s); G.remove(s); const I = new T.Group(); I.add(P); I.rotation.z = a; I.position.y = (h * co + g * se) / 2; G.add(I);
    return { o: G, w: g * co + h * se, h: h * co + g * se, d: f, tira };
  }
  s.position.y = c.H / 2; return { o: G, w: c.W, h: c.H, d: c.depth, tira };
}
// Modelo de la Vitrina, a su tamaño (4.2.0): lo que mide está en tamanos.js. v: 0 con peana, 1 sin ella. vieja: los que se pusieron antes,
// que siguen con los 23 cm de siempre hasta que se les da a «Tamaño real».
async function modelo(n) {
  const { root, clips } = await window.RelicarioVitrina.carga(n), quieto = document.documentElement.classList.contains('reduce-motion'); let mix = null, piel = false; if (clips.length) { mix = new T.AnimationMixer(root); mix.clipAction(clips[0]).play(); mix.setTime(0); }
  root.traverse((o) => { if (o.isSkinnedMesh) { o.frustumCulled = false; piel = true; } }); return { root, piel, anima: mix && !quieto ? (dt) => mix.update(dt) : null };
}
async function figura(n, m, v, vieja) {
  const { root, piel, anima } = await modelo(n), q = apoya(root), G = new T.Group(), pe = v === 1 ? 0 : 13, max = Math.max(q.w, q.h, q.d, 1e-6), t = m.cm ? m : { ...m, cm: piel ? 170 : 20, k: piel ? 'p' : 'o' }, x = escala(t);
  // Los personajes se miden de alto, que con los brazos abiertos son más anchos; si el modelo está tumbado, de largo.
  const e = vieja ? 235 / max : (t.cm * 10) / x / (t.k === 'p' && q.h > max * 0.35 ? q.h : max);
  q.o.scale.setScalar(e); q.o.position.y = pe; G.add(q.o); let w = q.w * e, d = q.d * e;
  if (pe) { const c = Math.max(0.35, Math.min(1, Math.max(w, d, q.h * e) / 150)), r = Math.max(45 * c, Math.min(118, Math.hypot(Math.min(w, d), Math.min(w, d)) * 0.5 + 12 * c)), f = Math.max(w, d) > r * 2 ? tabla(w + 16, pe, d + 16, std({ color: 0x0d0e11, roughness: 0.3, metalness: 0.2 }), 1.6) : pon(new T.CylinderGeometry(r - 3, r, pe, 64), std({ color: 0x0d0e11, roughness: 0.3, metalness: 0.2 })); f.position.y = pe / 2; G.add(f); w = Math.max(w, f.isMesh && f.geometry.type === 'CylinderGeometry' ? r * 2 : w + 16); d = Math.max(d, f.geometry.type === 'CylinderGeometry' ? r * 2 : d + 16); }
  return { o: G, w, h: q.h * e + pe, d, anima, talla: vieja ? null : { cm: t.cm / x, x, aprox: m.aprox }, tira: () => suelta(G) };
}
// Espadas, escudos y máscaras, colgados a tamaño real. El lado más fino mira a la pared. v = 1: las armas, de pie; lo demás, del otro lado.
async function colgado(n, m, v) {
  const { root, anima } = await modelo(n), q = apoya(root), A = new T.Group(), arma = m.k === 'a', fino = Math.min(q.w, q.h, q.d), k = (m.cm * 10) / Math.max(q.w, q.h, q.d, 1e-6); A.add(q.o);
  if (fino === q.w && q.w < q.d) A.rotation.y = Math.PI / 2; else if (fino === q.h && q.h < q.d) A.rotation.x = Math.PI / 2;
  const B = new T.Group(), C = new T.Group(), G = new T.Group(); B.add(A); const mide1 = (o) => { o.updateMatrixWorld(true); return new T.Box3().setFromObject(o, true); }, s = mide1(B).getSize(new T.Vector3());
  if (arma) { if ((s.y > s.x) === (v !== 1)) B.rotation.z = Math.PI / 2; } else if (v === 1) B.rotation.y = Math.PI;
  C.add(B); C.scale.setScalar(k); const b = mide1(C), c = b.getCenter(new T.Vector3()), t = b.getSize(new T.Vector3()); C.position.set(-c.x, -c.y, 6 - b.min.z); G.add(C);
  return { o: G, w: t.x, h: t.y, d: t.z + 6, anima, talla: { cm: m.cm, x: 1, aprox: m.aprox }, tira: () => suelta(G) };
}
// Las consolas son las mismas que se usan para jugar, apagadas; las plegables, abiertas. Cada una se carga entera: sus tapas llevan
// un recorte ligado a su propio modelo y con una copia saldrían abiertas.
async function consola(n) {
  const C = await window.RelicarioConsolas.carga(T, GLTFLoader, n); C.pon({ mete: 0, hunde: 0, puerta: 0, bandeja: 0, on: 0, pulsa: 0, tapa: 0, abre: C.concha ? 1 : 0 }); if (C.luz) C.luz.emissiveIntensity = 0; if (C.tipo === 'mano' && !C.concha) C.R.quaternion.copy(C.poseJuega);
  const q = apoya(C.R); q.tira = () => suelta(C.R); return q;
}

// ---------- Catálogo ----------
const IK = ikea({ clon, apoya, std, pon }), VE = velas({ clon, apoya, std, pon }); // 4.4.0 y 5.19.0
const NOMBRE = { nes: 'NES', snes: 'Super Nintendo', n64: 'Nintendo 64', gc: 'GameCube', wii: 'Wii', gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance SP', nds: 'Nintendo DS Lite', '3ds': 'New Nintendo 3DS', switch: 'Nintendo Switch', ps1: 'PlayStation', ps2: 'PlayStation 2', ps3: 'PlayStation 3', ps4: 'PlayStation 4', x360: 'Xbox 360', dc: 'Dreamcast', md: 'Mega Drive', xbox: 'Xbox', neogeo: 'Neo Geo AES' };
// 4.16.0: las recreativas con imágenes tuyas. Se leen antes de montar el cuarto y cada vez que se refresca.
let recreativas = [];
export async function leeRecreativas() { const a = window.boxshelf; recreativas = (a && a.recreativasList && await a.recreativasList().catch(() => null)) || recreativas; }
export function catalogo(B) {
  const S = window.RelicarioSobres, W = window.RelicarioVitrina, J = window.RelicarioTusJuegos, VJ = window.Visor3D, plats = (B.library.platforms || []), orden = new Map(plats.map((p, i) => [p.id, i])), nom = new Map(plats.map((p) => [p.id, p.name])), defs = new Map(), porId = new Map((B.library.games || []).map((g) => [String(g.id), g])); let porNombre = null;
  const alta = (d) => { defs.set(d.k, d); return d; }, titulo = (g) => String(g.title || '').replace(/ - /g, ': ');
  const defJuego = (g) => defs.get('j:' + g.id) || alta({ k: 'j:' + g.id, cat: 'juegos', t: titulo(g), s: nom.get(g.platform) || g.platform, p: g.platform, g, get img() { return B.portada(g); }, a: (() => { const f = VJ.boxMeasures(g.platform).fixed; return f ? f[0] / f[1] : 0.72; })(), va: POSES, otra: sigPose(!VJ.isDisc(g.platform)), haz: (v) => juego(g, v) });
  const L = { juegos: [], posters: [], cartas: [], figuras: [], consolas: [], luces: [], baldas: [] };
  const abc = new Intl.Collator('es', { sensitivity: 'base' }), mios = [...((J && J.games) || [])].filter((g) => plats.some((p) => p.id === g.platform)); L.juegos = mios.sort((a, b) => (orden.get(a.platform) - orden.get(b.platform)) || abc.compare(a.title, b.title)).map(defJuego);
  for (const c of (S && S.mias && S.mias()) || []) { const b = { t: c.title, s: c.game, url: c.url, img: c.url }; L.posters.push(alta({ ...b, k: 'p:' + c.key, cat: 'posters', a: 5 / 7, pared: 1, va: MARCOS, haz: (v) => poster(c, v) })); L.cartas.push(alta({ ...b, k: 'c:' + c.key, cat: 'cartas', a: 5 / 7, haz: () => carta(c) })); }
  for (const m of (W && W.mios && W.mios()) || []) {
    const t = mide(m.title, m.gameName, m.cm), b = { cat: 'figuras', t: m.title, s: [m.gameName || 'De tu Vitrina', t.cm && `${t.aprox ? 'unos ' : ''}${dice(t.cm)} de verdad`].filter(Boolean).join(' · '), img: m.thumb, a: 1 };
    const d = alta({ ...b, k: 'v:' + m.name, va: ['Con peana', 'Sin peana'], haz: (v, _, c) => figura(m.name, t, v, c && !c.t) }); L.figuras.push(d); d.ini = () => [d, t.k === 'p' || t.k === 'a' || escala(t) > 1 || (t.cm && t.cm < 5) ? 0 : 1];
    if (enPared(t)) { const p = alta({ ...b, k: 'w:' + m.name, pared: 1, va: t.k !== 'a' ? ['En la pared', 'Del otro lado'] : t.cm <= 128 ? ['En la pared', 'En la pared, de pie'] : ['En la pared'], haz: (v) => colgado(m.name, t, v) }); d.sigue = p; p.sigue = d; if (t.cm >= 45) d.ini = () => [p, 0]; } // la espada y el escudo, de primeras, a la pared
  }
  for (const n in NOMBRE) if (window.RelicarioConsolas.hay(n)) L.consolas.push(alta({ k: 'x-' + n, cat: 'consolas', t: NOMBRE[n], s: 'Consola', haz: () => consola(n) }));
  if (S && S.album) { const d = alta({ k: 'album', cat: 'cartas', t: 'Álbum de cartas', s: 'Un archivador de cuero con todas: cógelo y pasa sus hojas', hojea: 'Coger el álbum', va: SELLOS.map((q) => 'Letras: ' + q[1].toLowerCase()), img: url('mini/album.webp'), a: 1, haz: (v) => tapado(v) }); L.cartas.unshift(d); } // de cuero negro, para todas
  if (window.MusicaPantalla) L.luces.push(alta({ k: 'tocadiscos', cat: 'luces', t: 'Tocadiscos', s: 'Pon tu música', usa: 'Poner música', va: COLORES, haz: (v) => tocadiscos(glb, v) })); // 3.13.0
  L.luces.push(alta({ k: 'altavoces', cat: 'luces', t: 'Altavoces', s: 'Negros, con madera', va: ['Uno', 'La pareja'], haz: (v) => altavoces(v) })); // 3.13.1
  for (const d of [{ k: 'lava', t: 'Lámpara de lava', s: 'Se mueve y da luz', va: LAVAS, haz: async (v) => lava(v) },
    { k: 'flexo', t: 'Flexo naranja', s: 'Da luz', haz: () => flexo('flexo', 620, -Math.PI / 2, 0xffb066, 190000) },
    { k: 'tubo', t: 'Lámpara de tubería', s: 'Da luz', haz: () => flexo('tubo', 1000, 0, 0xffa04a, 170000, 'bulb') },
    ...IK.lamparas, ...VE,
    { k: 'aloe', t: 'Aloe', s: 'Planta', haz: async () => alAire(apoya(await clon('aloe'), 1000), 0.02, 0.003) }, { k: 'planta', t: 'Planta de hoja grande', s: 'Planta', haz: async () => alAire(apoya(await clon('planta'), 480), 0.13, 0.012) }, ...IK.plantas,
    { k: 'radio', t: 'Radiocasete', s: 'Para el mueble', haz: async () => apoya(await clon('radio'), 760) }, { k: 'walkman', t: 'Walkman', s: 'Con su cinta', haz: async () => apoya(await clon('walkman'), 1000) }, { k: 'recreativa', t: 'Recreativa pequeña', s: 'De sobremesa, 59 cm de alto', img: url('mini/recreativa.webp'), a: 1, maquina: ' ', haz: () => recreativa() }, ...recreativas.map((q) => ({ k: 'recreativa:' + norma(q.name), t: q.name, s: 'Recreativa pequeña, con tus imágenes', img: q.marquesina || q.lateral || q.izquierdo || q.derecho || url('mini/recreativa.webp'), a: 1, maquina: q.name, haz: () => recreativa(q) })), { k: 'gato', t: 'Gato dormido', s: 'Respira y a veces acomoda la cabeza', va: GATOS, img: url('mini/gato.webp'), a: 1, haz: async (v) => gato(await clon(MODELO[v] || MODELO[0]), () => document.documentElement.classList.contains('reduce-motion'), v) }, { k: 'pato', t: 'Patito de goma', s: 'Porque sí', haz: async () => apoya(await clon('pato'), 400) }]) L.luces.push(alta({ ...d, cat: 'luces' }));
  { const a = defs.get('rosquilla'), b = alta({ ...IK.pared, cat: 'luces' }); a.sigue = b; b.sigue = a; }
  for (const [k, t] of [['corazon', 'Neón de corazón'], ['mando', 'Neón de mando'], ['play', 'Neón «PLAY»']]) L.luces.push(alta({ k: 'neon-' + k, cat: 'luces', t, s: 'Va en la pared y da luz', pared: 1, va: NEONES, haz: async (v) => neon(k, v) })); // 4.1.0
  for (const [k, t, w] of [['balda-c', 'Balda corta', 520], ['balda-l', 'Balda larga', 900]]) L.baldas.push(alta({ k, cat: 'baldas', t, s: 'Va en la pared y aguanta cosas', pared: 1, balda: w, async haz(v, { mats }) { const G = new T.Group(), o = tabla(w, 26, 190, mats.mm); o.position.set(0, 0, 95); G.add(o); return { o: G, w, h: 26, d: 190 }; } }));
  L.baldas.unshift(alta({ k: 'ventana', cat: 'baldas', t: 'Ventana', s: 'Se ve la calle a la hora que es; en la repisa caben cosas', pared: 1, lado: ALTURA, unica: 1, va: VENTANAS, otra: otraTela, otro: otroMarco, dice: telaDe, img: url('mini/ventana.webp'), a: 1, haz: (v, C4) => ventana(v, C4) }));
  L.baldas.unshift(alta({ k: 'vitrina', cat: 'baldas', t: 'Vitrina de cristal', s: 'De pie, 42 × 37 × 155 cm: caben cosas en cinco alturas', suelo: 1, va: VITRINAS, img: url('vitrina.webp'), a: 0.32, haz: async (v) => vitrina(v) })); // 4.3.0
  for (const m of [...ASIENTOS, ...MUEBLES]) { const d = alta({ ...m, cat: 'baldas', img: url(`mini/${m.k}.webp`), a: 1 }); if (m.v0) d.ini = () => [d, m.v0]; L.baldas.push(d); } // 4.15.0
  // Con tus juegos ya puestos: son una balda y una librería de las de arriba, que al soltarlas se llenan (balda-llena.js).
  if (L.juegos.length) for (const [k, t, s, m, v] of [['libreria', 'Librería con tus juegos', 'De pie, 80 × 28 × 202 cm: sale con tus juegos de lomo, apoyados y en pilas', 'm-libreria', 7], ['balda', 'Balda con tus juegos', 'En la pared, 110 × 26 cm: sale con tus juegos de lomo, apoyados y en pila, y el álbum', 'm-gruesa', 7]]) { const d = defs.get(m); L.baldas.unshift(alta({ k: 'llena-' + k, cat: 'baldas', t, s, llena: k, pared: d.pared, suelo: d.suelo, pegado: d.pegado, img: url(`mini/llena-${k}.webp`), a: 1, ini: () => [d, v], haz: d.haz })); }
  // De lo guardado a la cosa: el juego, por su número y, si el catálogo ha cambiado, por consola y nombre.
  const de = (q) => {
    if (!q.k.startsWith('j:')) return defs.get(q.k) || null; const g = porId.get(q.k.slice(2)); if (g && (!q.n || norma(g.title) === q.n)) return defJuego(g);
    if (!porNombre) { porNombre = new Map(); for (const o of B.library.games || []) { const k = o.platform + '|' + norma(o.title); if (!porNombre.has(k)) porNombre.set(k, o); } } const o = porNombre.get(q.p + '|' + q.n); return o ? defJuego(o) : null;
  };
  return { L, de };
}
export const CATS = [['juegos', 'Juegos'], ['posters', 'Pósters'], ['cartas', 'Cartas'], ['figuras', 'Vitrina'], ['consolas', 'Consolas'], ['luces', 'Lámparas y más'], ['baldas', 'Baldas y muebles'], ['teles', 'Teles'], ['cuarto', 'Cuarto y luz'], ['ejemplos', 'Ejemplos']];
