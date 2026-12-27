// relicario — Una ventana en la pared del setup. Abre un hueco de verdad en la pared (con su grosor y su repisa) y detrás se ve una calle
// fotografiada a varias horas: el cristal calcula qué trozo toca desde donde mira la cámara, así que lo de fuera queda lejos al moverse.
// La hora y si llueve los dice cuarto.js (V.cielo y V.lluvia). Medidas en mm.
import * as T from '../vendor/three/three.module.min.js';
import { tabla } from './cuarto.js';
export const VENTANAS = ['Con cortinas', 'Sin cortinas'];
const AN = 1060, AL = 660, HONDO = 130, CERCO = 62, BAJA = 44; // el hueco, el grosor de la pared y el marco que lo rodea; BAJA: lo que baja el hueco para que barra y repisa queden centradas
const carga = new T.TextureLoader(); let fotos = null;
// Ámsterdam, De Pijp: «Amsterdam Sunset (Timelapse)», David Shamma, CC BY 2.0, retocada; el cielo de día es de Poly Haven (CC0).
const lee = () => fotos || (fotos = Promise.all(['dia', 'tarde', 'noche', 'lluvia'].map((n) => carga.loadAsync(new URL(`./arte/vistas/amsterdam-${n}.webp`, import.meta.url).href).then((t) => { t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.anisotropy = 8; return t; }))).catch((e) => { fotos = null; throw e; }));

const VS = 'varying vec3 mundo; varying vec2 mm; uniform vec3 centro; void main(){ mm=position.xy; vec4 q=modelMatrix*vec4(position,1.); mundo=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }';
const FS = `varying vec3 mundo; varying vec2 mm; uniform sampler2D dia,tarde,noche,lluvia; uniform vec3 pesos,centro; uniform float agua,t;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h2(vec2 p){ float n=h1(p); return vec2(n,h1(p+n+7.1)); }
vec3 fuera(vec2 u,float b){ // la foto que toca, más o menos borrosa
  vec3 c=vec3(0.); if(pesos.x>.001) c+=pesos.x*mix(texture2D(dia,u,b).rgb,texture2D(lluvia,u,b).rgb,agua); if(pesos.y>.001) c+=pesos.y*mix(texture2D(tarde,u,b).rgb,texture2D(lluvia,u,b).rgb*vec3(.62,.58,.62),agua);
  if(pesos.z>.001){ vec3 n=texture2D(noche,u,b).rgb; c+=pesos.z*n*mix(1.,1.15,agua); } return c; }
// Gotas quietas: salen, crecen y se secan. Devuelve hacia dónde dobla la luz (xy) y cuánta gota hay (z).
vec3 quietas(vec2 p,float s,float hay,float f){ vec2 i=floor(p/s); vec2 r=h2(i+f); float v=fract(t*.035*(.5+r.x)+r.y); if(h1(i*1.7+f+floor(t*.035*(.5+r.x)+r.y))>hay) return vec3(0.); float R=s*(.12+.26*r.x*r.x)*smoothstep(0.,.12,v)*(1.-smoothstep(.8,1.,v)); if(R<.05) return vec3(0.);
  vec2 d=p-(i+.5+(r-.5)*.45)*s; d.x*=1.+.25*sin(d.y/s*9.+r.y*6.); d.y*=.86; float l=length(d)/R; return vec3(d/R,smoothstep(1.,.82,l)); }
// Gotas que resbalan a tirones y dejan rastro.
vec4 bajan(vec2 p,float an,float f){ float c=floor(p.x/an),r=h1(vec2(c,f)),L=420.+260.*r,y=p.y+t*(26.+46.*r)+r*900.+18.*sin(t*(.5+r)+r*9.); float k=floor(y/L),q=h1(vec2(c,k+f)); if(q>.62) return vec4(0.); y=mod(y,L); float x0=(c+.5+(h1(vec2(k,c))-.5)*.5)*an, ond=4.*sin(y*.021+q*20.)+2.*sin(y*.057+q*9.), x=p.x-x0-ond, R=3.4+3.2*q; float yc=L*.22; vec2 d=vec2(x,(y-yc)*(y>yc?.62:.95)); float g=smoothstep(1.,.8,length(d)/R);
  float e=step(yc,y)*smoothstep(L*.98,yc,y), ras=smoothstep(R*.8,R*.45,abs(x))*e; float yy=mod(y,15.)-7.5; vec2 d2=vec2(x-1.2*sin(y),yy); float R2=R*.5*e*step(.35,h1(vec2(floor(y/15.),c+k))); float g2=R2>.3?smoothstep(1.,.7,length(d2)/R2):0.; return vec4(g>.01?d/R:d2/max(R2,.3),max(g,g2),ras); }
void main(){
  vec3 r=normalize(mundo-cameraPosition); float D=1900.; vec2 q=mundo.xy+r.xy*(-D/min(r.z,-.05))-centro.xy; vec2 u=vec2(.61,.36)+q/vec2(2800.,1447.); u=mix(u,.18*exp((u-.18)/.18),step(u,vec2(.18))); u=mix(u,1.-.18*exp((.82-u)/.18),step(vec2(.82),u)); // cerca del borde de la foto se frena, para no salirse nunca
 
  vec3 c=fuera(u,.35);
  if(agua>.001){
    vec3 a=quietas(mm,26.,.42,1.),b=quietas(mm+9.,13.,.4,2.),e=quietas(mm+4.,6.5,.34,3.); vec4 g=bajan(mm,58.,1.),j=bajan(mm+31.,83.,5.);
    vec3 n=e; if(b.z>n.z) n=b; if(a.z>n.z) n=a; float ras=max(g.w,j.w); n.z*=1.-ras*.9; if(g.z>.02) n=vec3(g.xy,g.z); if(j.z>.02) n=vec3(j.xy,j.z);
    vec3 v=mix(fuera(u,.9),fuera(u,2.6),.35); vec3 bruma=fuera(vec2(.45,.86),7.); v=mix(v,max(bruma,vec3(.012)),.09*pesos.x+.07*pesos.y+.03*pesos.z); v=mix(v,fuera(u,1.2),ras*.7); // vaho, y el rastro lo limpia
    vec2 w=vec2(q.x*.9+q.y*.10,q.y+t*2600.); float cae=smoothstep(.965,1.,h1(vec2(floor(w.x/5.),floor(w.y/330.+h1(vec2(floor(w.x/5.),3.))*7.)))); v+=cae*.05*(pesos.x*.9+pesos.y*.5+pesos.z*.22); // la que cae fuera
    vec3 k=fuera(u-n.xy*vec2(.10,.20),1.4); float b2=length(n.xy); k*=mix(1.12,.52,smoothstep(.45,1.,b2)); k+=smoothstep(.34,.12,length(n.xy-vec2(-.35,.42)))*(.30*pesos.x+.16*pesos.y+.07*pesos.z);
    c=mix(v,k,n.z*agua);
  }
  c*=1.-.10*smoothstep(${(AL / 2 - 90).toFixed(1)},${(AL / 2).toFixed(1)},mm.y); c+=pesos.z*vec3(.010,.0065,.0035)*(1.+mm.y/500.); // sombra del dintel; de noche, el cuarto se refleja un poco
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

// Lino: la trama, dibujada una vez.
let lino = null; const trama = () => { if (lino) return lino; const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.fillStyle = '#e9e9e9'; x.fillRect(0, 0, N, N); for (let i = 0; i < N; i += 2) { x.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.1})`; x.fillRect(i, 0, 1, N); x.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.1})`; x.fillRect(0, i, N, 1); } lino = new T.CanvasTexture(c); lino.colorSpace = T.SRGBColorSpace; lino.wrapS = lino.wrapT = T.RepeatWrapping; lino.repeat.set(3, 12); lino.anisotropy = 8; return lino; };
function cortina(an, al, f, m) { // tela con pliegues, más abiertos abajo
  const g = new T.PlaneGeometry(an, al, 150, 24), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / an + 0.5, v = 0.5 - p.getY(i) / al, a = u * 6.2832 * 5.5 + f + 0.5 * Math.sin(v * 2.4 + u * 7 + f), k = 13 + 9 * v; p.setZ(i, Math.sin(a) * k + 5 * Math.sin(a * 0.37 + f * 2 + v * 1.8)); p.setX(i, p.getX(i) * (0.94 + 0.08 * v) + Math.cos(a) * 4); }
  g.computeVertexNormals(); const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o;
}

export async function ventana(v, C4) {
  const [dia, tarde, noche, lluvia] = await lee(), F = new T.Group(), G = new T.Group(), mats = [], mat = (o) => { const m = new T.MeshStandardMaterial(o); mats.push(m); return m; }, V = C4.V; F.add(G); G.position.y = -BAJA;
  const blanco = mat({ color: 0xe2dfd7, roughness: 0.42 }), yeso = mat({ color: 0xd3cfc6, roughness: 0.9 }), laton = mat({ color: 0xb08a4a, metalness: 1, roughness: 0.32 });
  const pon = (w, h, d, x, y, z, m = blanco, b = 2) => { const o = tabla(w, h, d, m, b); o.position.set(x, y, z); G.add(o); return o; };
  const W = AN + 2 * CERCO, zc = -HONDO + 26; // zc: el plano del cristal
  // El grosor de la pared
  for (const s of [-1, 1]) { const o = new T.Mesh(new T.PlaneGeometry(HONDO + 14, AL + 4), yeso); o.rotation.y = -s * Math.PI / 2; o.position.set(s * AN / 2, 0, 7 - HONDO / 2); o.receiveShadow = true; G.add(o); }
  { const o = new T.Mesh(new T.PlaneGeometry(AN + 4, HONDO + 14), yeso); o.rotation.x = Math.PI / 2; o.position.set(0, AL / 2, 7 - HONDO / 2); o.receiveShadow = true; G.add(o); }
  // Marco de la pared, repisa y su remate
  for (const s of [-1, 1]) pon(CERCO, AL + CERCO, 18, s * (AN + CERCO) / 2, CERCO / 2, 9); pon(W, CERCO, 18.5, 0, (AL + CERCO) / 2, 9.2); pon(W + 26, 16, 34, 0, AL / 2 + CERCO + 8, 17);
  pon(AN + 2 * CERCO + 40, 26, 84, 0, -AL / 2 - 13, 42, blanco, 4); pon(AN, 26, HONDO, 0, -AL / 2 - 13, -HONDO / 2); pon(W - 20, 18, 16, 0, -AL / 2 - 35, 8);
  // Dos hojas, cada una con su travesaño, el tope del medio y la manilla
  const L = 38, H2 = AN / 2 - 2; for (const s of [-1, 1]) { const x = s * AN / 4; for (const q of [-1, 1]) pon(L, AL - 4, 36, x + q * (H2 - L) / 2, 0, zc + 14); pon(H2 - 2 * L, L, 35, x, AL / 2 - L / 2 - 2, zc + 14); pon(H2 - 2 * L, L + 14, 35, x, -AL / 2 + L / 2 + 9, zc + 14); pon(H2 - 2 * L, 24, 30, x, AL * 0.2, zc + 13); }
  pon(26, AL - 6, 12, 0, 0, zc + 37); { const b = new T.Mesh(new T.CylinderGeometry(9, 9, 12, 24).rotateX(Math.PI / 2), laton), p = new T.Mesh(new T.CapsuleGeometry(5.5, 74, 6, 16), laton); b.position.set(0, -40, zc + 48); p.position.set(0, -76, zc + 60); b.castShadow = p.castShadow = true; G.add(b, p); }
  const U = { dia: { value: dia }, tarde: { value: tarde }, noche: { value: noche }, lluvia: { value: lluvia }, pesos: { value: V.cielo }, agua: V.lluvia, t: { value: 40 }, centro: { value: new T.Vector3() } };
  const mc = new T.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, toneMapped: false }); mats.push(mc); const cr = new T.Mesh(new T.PlaneGeometry(AN, AL), mc); cr.position.z = zc; cr.onBeforeRender = () => { U.centro.value.setFromMatrixPosition(cr.matrixWorld); }; G.add(cr);
  // Lo que tapa el sol alrededor del hueco: no se ve, solo hace sombra.
  const nada = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); mats.push(nada); for (const [w, h, x, y] of [[3000, 2000, 0, AL / 2 + 1000], [3000, 2000, 0, -AL / 2 - 1000], [2000, AL, -AN / 2 - 1000, 0], [2000, AL, AN / 2 + 1000, 0]]) { const o = new T.Mesh(new T.BoxGeometry(w, h, 30), nada); o.position.set(x, y, -HONDO - 20); o.castShadow = true; o.userData.tapa = true; G.add(o); }
  let w = W + 40, h = 840, d = 84, tela = null; if (v === 0) { // barra negra y dos paños de lino
    const y = AL / 2 + CERCO + 62, an = 1370, negro = mat({ color: 0x17171a, roughness: 0.45, metalness: 0.4 }), b = new T.Mesh(new T.CylinderGeometry(8, 8, an, 20).rotateZ(Math.PI / 2), negro); b.position.set(0, y, 106); b.castShadow = true; G.add(b);
    for (const s of [-1, 1]) { const p = new T.Mesh(new T.SphereGeometry(15, 24, 16), negro), t = new T.Mesh(new T.CylinderGeometry(5, 5, 106, 12).rotateX(Math.PI / 2), negro); p.position.set(s * an / 2, y, 106); t.position.set(s * (an / 2 - 24), y, 53); p.castShadow = t.castShadow = true; G.add(p, t); }
    tela = mat({ map: trama(), color: 0xe6ded0, roughness: 1, side: T.DoubleSide, emissive: 0xffffff }); for (const s of [-1, 1]) { const o = cortina(190, AL + CERCO + 100, s * 1.3, tela); o.position.set(s * (an / 2 - 112), y - (AL + CERCO + 100) / 2 + 6, 108); G.add(o); }
    w = an + 30; d = 130;
  }
  const M = { o: F, w, h, d, hueco: [AN / 2, AL / 2, -BAJA], estantes: [{ y: -AL / 2 - BAJA, alto: AL - 40, x0: -AN / 2 + 6, x1: AN / 2 - 6, z0: zc + 46, z1: 80 }], orden: [0], vivo: () => V.lluvia.value > 0.001, tira: () => { G.traverse((o) => o.geometry && o.geometry.dispose()); for (const m of mats) m.dispose(); } };
  M.anima = (dt) => { if (M.vivo() && !document.documentElement.classList.contains('reduce-motion')) U.t.value += dt; if (tela) tela.emissive.copy(V.claro).multiplyScalar(0.16); };
  return M;
}
