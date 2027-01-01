// relicario — Una ventana grande en una pared lateral del setup. Abre un hueco de verdad en la pared (con su grosor y su repisa) y detrás se ve una calle,
// el mar, Venecia… a varias horas. Lo de fuera está en un plano paralelo a la pared: sus líneas van a la par que las del marco y el horizonte, a la altura de los ojos.
// La hora y si llueve los dice cuarto.js (V.cielo y V.lluvia). Medidas en mm.
import * as T from '../vendor/three/three.module.min.js';
import { tabla, SUELO, MADERAS } from './cuarto.js';
import { aLoLargo } from './muebles.js';
// El marco y las cortinas se eligen cada uno por su lado. Lo guardado es un solo número: marco × cuántas cortinas hay + cortina.
const MARCOS = [['blanco', 0xe2dfd7], ['negro', 0x1b1b1e], ['gris', 0x83878a], ['roble', 0xdcc8ab, 'roble'], ['nogal', 0x7a5c49, 'nogal'], ['verde', 0x3d5a48], ['azul', 0x2c4766], ['rojo', 0x8f2a22]];
const TELAS = [['Cortinas blancas', 0xe6ded0], ['Cortinas crudas', 0xc4ab85], ['Cortinas grises', 0x74777b], ['Cortinas negras', 0x1e1e21], ['Cortinas azul noche', 0x24385c], ['Cortinas verdes', 0x3f5b43], ['Cortinas terracota', 0xa4502f], ['Cortinas mostaza', 0xbd8420], ['Cortinas burdeos', 0x5e1a26], ['Sin cortinas', null]];
const NT = TELAS.length, TODAS = MARCOS.length * NT;
export const VENTANAS = Array.from({ length: TODAS }, (_, i) => `Marco ${MARCOS[Math.floor(i / NT)][0]} · ${TELAS[i % NT][0].toLowerCase()}`);
export const otraTela = (v) => Math.floor(v / NT) * NT + ((v % NT) + 1) % NT, otroMarco = (v, d) => (v + d * NT + TODAS) % TODAS, telaDe = (v) => TELAS[v % NT][0];
const AN = 1500, AL = 1150, HONDO = 130, CERCO = 66; // el hueco, el grosor de la pared y el marco que lo rodea
export const ALTURA = 690; // el centro del hueco
// Las vistas (elige: «Cuarto»). Cada foto es un trozo de panorama de 180° de ancho, del 45 de arriba al -60 de abajo; créditos en arte/vistas/CREDITOS.md.
const url = (n) => new URL(`./arte/vistas/${n}.webp`, import.meta.url).href;
// Vistas con movimiento (5.17.0): detrás hay una grabación de verdad, con la cámara quieta, que se repite sin corte. La foto `dia` es la media de esa grabación; las otras horas salen de
// multiplicar su foto por lo que la grabación se aparta de la media en cada punto: así las olas, las ramas y los barcos se mueven también de noche y lloviendo. cx: qué trozo queda en el centro.
const VIVAS = { costa: 0.6, copenhague: 0.36, basilea: 0.42, pinos: 0.5 };
export const VISTAS = [['amsterdam', 'Ámsterdam'], ['mar', 'El mar'], ['venecia', 'Venecia'], ['pueblo', 'Pueblo junto al mar'], ['ocaso', 'Ciudad del Cabo'], ['cala', 'Una cala'], ['lago', 'El lago'], ['cascada', 'Cascada'], ['bosque', 'Bosque'], ['otono', 'Otoño'], ['nieve', 'Nieve'], ['jardin', 'Jardín chino'], ['ciudad', 'Hamburgo'], ['costa', 'La costa, en vídeo'], ['copenhague', 'Copenhague, en vídeo'], ['basilea', 'Basilea desde arriba, en vídeo'], ['pinos', 'Pinos al viento, en vídeo']].map(([k, t]) => [k, t, `center / cover url("${url(k + '-mini')}")`]);
// Solo se cargan las fotos que tocan; se guardan las cuatro últimas. Se descifran fuera del hilo de dibujo, para que no haya tirón.
const fotos = new Map();
function foto(n) {
  let p = fotos.get(n); if (p) { fotos.delete(n); fotos.set(n, p); return p; }
  p = fetch(url(n)).then((x) => x.blob()).then((b) => createImageBitmap(b, { imageOrientation: 'flipY', colorSpaceConversion: 'none' })).then((im) => { const t = new T.Texture(im); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; return t; });
  p.catch(() => fotos.delete(n)); fotos.set(n, p); return p;
}
const aligera = (usadas) => { for (const [n, p] of fotos) { if (fotos.size <= 4) return; if (!usadas.includes(n)) { fotos.delete(n); p.then((t) => { t.dispose(); t.image.close(); }).catch(() => {}); } } };
// La grabación: entera en memoria, muda, y solo avanza mientras el cristal se está dibujando.
function pelicula(vi) {
  const v = document.createElement('video'), t = new T.VideoTexture(v); v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.anisotropy = 8; t.colorSpace = T.NoColorSpace; // el color se pasa a lineal en el shader
  const P = { vi, t, v, lista: false, fin: false, u: '', visto: 0, reloj: 0, tira: () => { P.fin = true; clearInterval(P.reloj); v.pause(); v.removeAttribute('src'); v.load(); t.dispose(); if (P.u) URL.revokeObjectURL(P.u); } };
  P.corre = (si) => { if (!P.lista || P.fin) return; P.visto = performance.now(); if (!si) { if (!v.paused) v.pause(); clearInterval(P.reloj); P.reloj = 0; return; } if (v.paused) v.play().catch(() => {}); if (!P.reloj) P.reloj = setInterval(() => { if (performance.now() - P.visto > 700 || document.hidden) { v.pause(); clearInterval(P.reloj); P.reloj = 0; } }, 350); };
  P.ya = fetch(new URL(`./arte/vistas/${vi}.webm`, import.meta.url).href).then((x) => x.blob()).then((b) => { if (P.fin) return; P.u = URL.createObjectURL(b); return new Promise((ok, mal) => { v.onloadeddata = ok; v.onerror = () => mal(v.error); v.src = P.u; }); }).then(() => { if (!P.fin) { P.lista = true; t.needsUpdate = true; } });
  return P;
}

const VS = 'varying vec2 mm; void main(){ mm=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const FS = `varying vec2 mm; uniform sampler2D dia,tarde,noche,lluvia; uniform vec3 pesos,ojo; uniform float agua,t,lado,plano,corre; uniform sampler2D cine; uniform vec4 mira; uniform vec3 centro;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h2(vec2 p){ float n=h1(p); return vec2(n,h1(p+n+7.1)); }
vec3 fuera(vec2 u,float b){ // la foto que toca, más o menos borrosa
  vec3 c=vec3(0.); if(pesos.x>.001) c+=pesos.x*mix(texture2D(dia,u,b).rgb,texture2D(lluvia,u,b).rgb,agua); if(pesos.y>.001) c+=pesos.y*mix(texture2D(tarde,u,b).rgb,texture2D(lluvia,u,b).rgb*vec3(.62,.58,.62),agua);
  if(pesos.z>.001){ vec3 n=texture2D(noche,u,b).rgb; c+=pesos.z*n*mix(1.,1.15,agua); }
  if(corre>.001){ vec3 a=texture2D(cine,u,b).rgb; a=mix(a/12.92,pow((a+.055)/1.055,vec3(2.4)),step(.04045,a)); vec3 k=clamp((a+.004)/(texture2D(dia,u,b).rgb+.004),0.,5.); k=mix(k,vec3(min(dot(k,vec3(.3,.55,.15)),2.5)),.6*pesos.z); c*=mix(vec3(1.),k,corre); } return c; }
// Gotas quietas: salen, crecen y se secan. Devuelve hacia dónde dobla la luz (xy) y cuánta gota hay (z).
vec3 quietas(vec2 p,float s,float hay,float f){ vec2 i=floor(p/s); vec2 r=h2(i+f); float v=fract(t*.035*(.5+r.x)+r.y); if(h1(i*1.7+f+floor(t*.035*(.5+r.x)+r.y))>hay) return vec3(0.); float R=s*(.12+.26*r.x*r.x)*smoothstep(0.,.12,v)*(1.-smoothstep(.8,1.,v)); if(R<.05) return vec3(0.);
  vec2 d=p-(i+.5+(r-.5)*.45)*s; d.x*=1.+.25*sin(d.y/s*9.+r.y*6.); d.y*=.86; float l=length(d)/R; return vec3(d/R,smoothstep(1.,.82,l)); }
// Gotas que resbalan a tirones y dejan rastro.
vec4 bajan(vec2 p,float an,float f){ float c=floor(p.x/an),r=h1(vec2(c,f)),L=420.+260.*r,y=p.y+t*(26.+46.*r)+r*900.+18.*sin(t*(.5+r)+r*9.); float k=floor(y/L),q=h1(vec2(c,k+f)); if(q>.62) return vec4(0.); y=mod(y,L); float x0=(c+.5+(h1(vec2(k,c))-.5)*.5)*an, ond=4.*sin(y*.021+q*20.)+2.*sin(y*.057+q*9.), x=p.x-x0-ond, R=3.4+3.2*q; float yc=L*.22; vec2 d=vec2(x,(y-yc)*(y>yc?.62:.95)); float g=smoothstep(1.,.8,length(d)/R);
  float e=step(yc,y)*smoothstep(L*.98,yc,y), ras=smoothstep(R*.8,R*.45,abs(x))*e; float yy=mod(y,15.)-7.5; vec2 d2=vec2(x-1.2*sin(y),yy); float R2=R*.5*e*step(.35,h1(vec2(floor(y/15.),c+k))); float g2=R2>.3?smoothstep(1.,.7,length(d2)/R2):0.; return vec4(g>.01?d/R:d2/max(R2,.3),max(g,g2),ras); }
void main(){
  // Lo de fuera es un plano paralelo a la pared, un poco por detrás del cristal: se ve con la misma perspectiva que el marco. En alto sigue a los ojos, y así el horizonte no se mueve.
  vec3 r=vec3(mm,0.)-ojo; float z=max(-r.z,1.); float baja=.25*tanh(ojo.y/350.)+.6*ojo.y/z; // mirando desde arriba se va viendo lo de abajo, pero sin llegar a los pies
  vec2 q=vec2(lado*(mm.x/1400.+.6*r.x/z),mm.y*(1./1400.+.6/z)-.6*tanh(baja/.6)); // tangentes de la foto
  float az=atan(q.x); vec2 u=vec2(az/3.14159265+.5,(atan(q.y*cos(az))*57.29578+60.)/105.), ref=vec2(.10,.20), alto=vec2(.45,.86);
  if(plano>.5){ // una grabación normal: se pone de cara a quien mira, así no se estira al verla de lado, y siempre cabe entera detrás del hueco
    vec2 p=r.xz; float hond=max(dot(p,mira.xy),1.),lt=dot(p,vec2(-mira.y,mira.x))/hond,el=r.y/hond-centro.z; u=vec2(centro.x+lt*mira.w,.5+el*mira.w*1.7778); q=vec2(lt,el); ref=vec2(.16,.26); alto=vec2(.5,.94); }
  vec3 c=fuera(u,0.);
  if(agua>.001){
    vec3 a=quietas(mm,26.,.42,1.),b=quietas(mm+9.,13.,.4,2.),e=quietas(mm+4.,6.5,.34,3.); vec4 g=bajan(mm,58.,1.),j=bajan(mm+31.,83.,5.);
    vec3 n=e; if(b.z>n.z) n=b; if(a.z>n.z) n=a; float ras=max(g.w,j.w); n.z*=1.-ras*.9; if(g.z>.02) n=vec3(g.xy,g.z); if(j.z>.02) n=vec3(j.xy,j.z);
    vec3 v=mix(fuera(u,1.1),fuera(u,2.9),.35); vec3 bruma=fuera(alto,7.); v=mix(v,max(bruma,vec3(.012)),.09*pesos.x+.07*pesos.y+.03*pesos.z); v=mix(v,fuera(u,1.2),ras*.7); // vaho, y el rastro lo limpia
    vec2 w=vec2(q.x*1260.+q.y*140.,q.y*1400.+t*2600.); float cae=smoothstep(.965,1.,h1(vec2(floor(w.x/5.),floor(w.y/330.+h1(vec2(floor(w.x/5.),3.))*7.)))); v+=cae*.05*(pesos.x*.9+pesos.y*.5+pesos.z*.22); // la que cae fuera
    vec3 k=fuera(u-n.xy*ref,1.4); float b2=length(n.xy); k*=mix(1.12,.52,smoothstep(.45,1.,b2)); k+=smoothstep(.34,.12,length(n.xy-vec2(-.35,.42)))*(.30*pesos.x+.16*pesos.y+.07*pesos.z);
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
  const F = new T.Group(), G = new T.Group(), mats = [], mat = (o) => { const m = new T.MeshStandardMaterial(o); mats.push(m); return m; }, V = C4.V; F.add(G);
  const blanco = mat({ roughness: 0.42 }), yeso = mat({ color: 0xd3cfc6, roughness: 0.9 }), laton = mat({ color: 0xb08a4a, metalness: 1, roughness: 0.32 });
  const pon = (w, h, d, x, y, z, m = blanco, b = 2) => { const o = tabla(w, h, d, m, b); o.position.set(x, y, z); G.add(o); return o; };
  const W = AN + 2 * CERCO, zc = -HONDO + 26; // zc: el plano del cristal
  // El grosor de la pared
  for (const s of [-1, 1]) { const o = new T.Mesh(new T.PlaneGeometry(HONDO + 14, AL + 4), yeso); o.rotation.y = -s * Math.PI / 2; o.position.set(s * (AN / 2 - 3), 0, 7 - HONDO / 2); o.receiveShadow = true; G.add(o); }
  { const o = new T.Mesh(new T.PlaneGeometry(AN + 4, HONDO + 14), yeso); o.rotation.x = Math.PI / 2; o.position.set(0, AL / 2 - 3, 7 - HONDO / 2); o.receiveShadow = true; G.add(o); }
  // Marco de la pared, repisa y su remate
  for (const s of [-1, 1]) pon(CERCO, AL + CERCO, 18, s * (AN + CERCO) / 2, CERCO / 2, 9).castShadow = false; pon(W, CERCO, 18.5, 0, (AL + CERCO) / 2, 9.2); pon(W + 26, 16, 34, 0, AL / 2 + CERCO + 8, 17);
  pon(AN + 2 * CERCO + 40, 26, 84 + HONDO, 0, -AL / 2 - 13, (84 - HONDO) / 2, blanco, 4); pon(W - 20, 18, 16, 0, -AL / 2 - 35, 8);
  // Dos hojas, cada una con su travesaño, el tope del medio y la manilla
  const L = 38, H2 = AN / 2 - 2; for (const s of [-1, 1]) { const x = s * AN / 4; for (const q of [-1, 1]) pon(L, AL - 4, 36, x + q * (H2 - L) / 2, 0, zc + 14); pon(H2 - 2 * L, L, 35, x, AL / 2 - L / 2 - 2, zc + 14); pon(H2 - 2 * L, L + 14, 35, x, -AL / 2 + L / 2 + 9, zc + 14); pon(H2 - 2 * L, 24, 30, x, AL * 0.2, zc + 13); }
  pon(26, AL - 6, 12, 0, 0, zc + 37); { const b = new T.Mesh(new T.CylinderGeometry(9, 9, 12, 24).rotateX(Math.PI / 2), laton), p = new T.Mesh(new T.CapsuleGeometry(5.5, 74, 6, 16), laton); b.position.set(0, -40, zc + 48); p.position.set(0, -76, zc + 60); b.castShadow = p.castShadow = true; G.add(b, p); }
  const nula = new T.Texture(), U = { dia: { value: nula }, tarde: { value: nula }, noche: { value: nula }, lluvia: { value: nula }, pesos: { value: new T.Vector3() }, agua: { value: 0 }, t: { value: 40 }, ojo: { value: new T.Vector3() }, lado: { value: 1 }, plano: { value: 0 }, corre: { value: 0 }, cine: { value: nula }, mira: { value: new T.Vector4(0, -1, 1, 1) }, centro: { value: new T.Vector3(0.5, 0.5, 0) } };
  // Qué fotos hacen falta con esta vista, esta hora y este tiempo. Hasta que llegan se queda la de antes.
  let pide = '', tirada = false, cine = null;
  const pon5 = () => { U.pesos.value.copy(V.cielo); U.agua.value = V.lluvia.value; };
  const cuales = () => {
    const vi = (C4.est && VISTAS.some(([k]) => k === C4.est.vista) && C4.est.vista) || VISTAS[0][0], c = V.cielo, ll = V.lluvia.value > 0.001, h = [...((c.x > 0.001 && !ll) || VIVAS[vi] ? ['dia'] : []), ...(c.y > 0.001 && !ll ? ['tarde'] : []), ...(c.z > 0.001 ? ['noche'] : []), ...(ll && c.x + c.y > 0.001 ? ['lluvia'] : [])]; return [vi, h];
  };
  async function mira() {
    const [vi, h] = cuales(), k = vi + ':' + h;
    if (k === pide) { if (!mira.falta) pon5(); return; } pide = k; mira.falta = true;
    try { const n = h.map((x) => `${vi}-${x}`), l = await Promise.all(n.map(foto)); if (tirada || pide !== k) return; h.forEach((x, i) => { U[x].value = l[i]; }); for (const x of ['dia', 'tarde', 'noche', 'lluvia']) if (!h.includes(x)) U[x].value = l[0]; mira.falta = false; pon5(); aligera(n); U.plano.value = VIVAS[vi] ? 1 : 0; U.corre.value = 0; if (cine && cine.vi !== vi) { cine.tira(); cine = null; U.cine.value = nula; } if (VIVAS[vi] && !cine) { const p = (cine = pelicula(vi)); p.ya.then(() => { if (!p.fin) { U.cine.value = p.t; C4.sucio(); } }).catch((e) => console.error('Ventana, vídeo:', e)); } C4.sucio(); } catch (e) { if (pide === k) console.error('Ventana:', e); throw e; }
  }
  await mira();
  const mc = new T.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, toneMapped: false, defines: { CRUDO: '' } }); mats.push(mc); const cr = new T.Mesh(new T.PlaneGeometry(AN, AL), mc); cr.position.z = zc; cr.onBeforeRender = (r, e, cam) => { cr.worldToLocal(U.ojo.value.setFromMatrixPosition(cam.matrixWorld)); U.lado.value = cr.matrixWorld.elements[8] < 0 ? -1 : 1; if (U.plano.value) encara(); };
  // Dónde cae la grabación vista desde aquí: de cara a la cámara y a la escala en la que las cuatro esquinas del hueco quedan dentro. Al moverse de lado se ve otro trozo.
  function encara() {
    const o = U.ojo.value, D = Math.max(Math.hypot(o.x, o.z), 1), fx = -o.x / D, fz = -o.z / D, c = -o.y / D; let ex = 0, ey = 0; for (const x of [-AN / 2, AN / 2]) { const p = x - o.x, h = Math.max(p * fx - o.z * fz, 1); ex = Math.max(ex, Math.abs((-fz * p - fx * o.z) / h)); for (const y of [-AL / 2, AL / 2]) ey = Math.max(ey, Math.abs((y - o.y) / h - c)); }
    const s = Math.min(0.00044 * D, 0.485 / (1.7778 * ey), 0.485 / ex), l = Math.max(0, 0.49 - ex * s), gira = Math.atan2(-o.x, Math.abs(o.z)) - DE * U.lado.value, cx = (VIVAS[cine && cine.vi] || 0.5) - 0.5; U.mira.value.set(fx, fz, D, s); U.centro.value.set(0.5 + l * Math.tanh((cx + 0.35 * gira) / Math.max(l, 0.01)), 0.5, c);
    if (cine && cine.lista) cine.corre(!parada());
  }
  const DE = 0.6, parada = () => document.documentElement.classList.contains('reduce-motion') || !!(M.mueve && !M.mueve()), rueda = () => U.plano.value > 0 && !!cine && cine.lista && !parada(); G.add(cr);
  // Lo que tapa el sol alrededor del hueco: no se ve, solo hace sombra.
  const nada = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); mats.push(nada); for (const [w, h, x, y] of [[3000, 2000, 0, AL / 2 + 1000], [3000, 2000, 0, -AL / 2 - 1000], [2000, AL, -AN / 2 - 1000, 0], [2000, AL, AN / 2 + 1000, 0]]) { const o = new T.Mesh(new T.BoxGeometry(w, h, 30), nada); o.position.set(x, y, -HONDO - 20); o.castShadow = true; o.userData.tapa = true; G.add(o); }
  const brisa = { value: new T.Vector2() }, borde = [], cristal = [-AN / 2, AN / 2, -AL / 2, AL / 2, zc - 2, zc + 40]; let soplo = 3, racha = 1; const telas = new T.Group(); let tela = null; G.add(telas); { // barra negra y dos paños de lino
    const y = AL / 2 + CERCO + 62, lar = ALTURA + y - SUELO - 14, an = AN + 2 * CERCO + 520, negro = mat({ color: 0x17171a, roughness: 0.45, metalness: 0.4 }), b = new T.Mesh(new T.CylinderGeometry(8, 8, an, 20).rotateZ(Math.PI / 2), negro); b.position.set(0, y, 106); b.castShadow = true; telas.add(b);
    for (const s of [-1, 1]) { const p = new T.Mesh(new T.SphereGeometry(15, 24, 16), negro), t = new T.Mesh(new T.CylinderGeometry(5, 5, 106, 12).rotateX(Math.PI / 2), negro); p.position.set(s * an / 2, y, 106); t.position.set(s * (an / 2 - 24), y, 53); p.castShadow = t.castShadow = true; telas.add(p, t); }
    tela = mat({ map: trama(), roughness: 1, side: T.DoubleSide, emissive: 0xffffff }); // 5.11.0: la brisa. Arriba están sujetas; abajo se mecen. Solo cambia dónde se dibuja cada punto: no cuesta nada más.
    tela.onBeforeCompile = (q) => { q.uniforms.brisa = brisa; q.vertexShader = q.vertexShader.replace('void main() {', `uniform vec2 brisa;
float mece( vec3 p, float b ) { float f = max( 0., 1. - b ); return brisa.y * f * sqrt( f ) * 1.5 * ( 24. + 26. * sin( brisa.x * 1.9 + p.x * .012 + b * 2.4 ) + 9. * sin( brisa.x * 3.7 - p.x * .02 + b * 5. ) ); }
void main() {`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n\tobjectNormal = normalize( objectNormal + vec3( 0., ( mece( position, uv.y + .01 ) - mece( position, uv.y ) ) * .035, 0. ) );').replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttransformed.z += mece( position, uv.y ); transformed.x += .45 * mece( position.zyx, uv.y );'); }; tela.customProgramCacheKey = () => 'brisa';
    for (const s of [-1, 1]) { const o = cortina(300, lar, s * 1.3, tela); o.frustumCulled = false; borde.push([s * (an / 2 - 160) - 205, s * (an / 2 - 160) + 205, y - lar, y + 20]); o.position.set(s * (an / 2 - 160), y - lar / 2 + 6, 108); telas.add(o); }
  }
  const M = { o: F, hueco: [AN / 2, AL / 2], estantes: [{ y: -AL / 2, alto: AL - 40, x0: -AN / 2 + 6, x1: AN / 2 - 6, z0: zc + 46, z1: 80 }], orden: [0], vivo: () => V.lluvia.value > 0.001 || brisa.value.y > 0 || rueda(), zonas: () => (V.lluvia.value > 0.001 ? null : rueda() ? (brisa.value.y > 0 ? [cristal, ...borde] : [cristal]) : borde), llueve: () => V.lluvia.value > 0.001, tira: () => { tirada = true; if (cine) cine.tira(); G.traverse((o) => o.geometry && o.geometry.dispose()); for (const m of mats) m.dispose(); } };
  M.pinta = (n) => {
    const [, col, ma] = MARCOS[Math.floor(n / NT)] || MARCOS[0], te = (TELAS[n % NT] || TELAS[0])[1], q = ma && MADERAS[ma]; blanco.color.set(col); blanco.map = q ? aLoLargo(ma, q.m[0]) : null; blanco.roughnessMap = q ? aLoLargo(ma, q.m[1]) : null; blanco.normalMap = q && q.nor ? q.m[2] : null; blanco.normalScale.setScalar(q ? q.nor : 1); blanco.roughness = q ? q.rug : 0.42; blanco.needsUpdate = true;
    telas.visible = te !== null; if (te !== null) tela.color.set(te); const an = AN + 2 * CERCO; [M.w, M.h, M.d] = telas.visible ? [an + 550, AL + 2 * CERCO + 154, 130] : [an + 40, AL + 2 * CERCO + 60, 84]; C4.sucio();
  };
  M.pinta(v);
  // 5.10.0: para la foto de otra hora. Busca ya las vistas que harán falta y devuelve cómo ponerlas; eso, a su vez, devuelve cómo volver a la de ahora.
  const tinta = () => tela.emissive.copy(V.claro).multiply(tela.color).multiplyScalar(0.2);
  M.otraHora = async () => {
    const [vi, h] = cuales(), l = await Promise.all(h.map((x) => foto(`${vi}-${x}`)));
    return () => { const K = ['dia', 'tarde', 'noche', 'lluvia'], a = K.map((x) => U[x].value); for (const x of K) U[x].value = l[Math.max(0, h.indexOf(x))]; pon5(); tinta(); return () => { K.forEach((x, i) => { U[x].value = a[i]; }); pon5(); tinta(); }; };
  };
  // Una racha suave cada rato, de unos ocho segundos; entre medias, quietas del todo.
  const DURA = 8.5; M.sopla = () => { soplo = 0; racha = 1; }; function mecer(dt) { const no = !telas.visible || document.documentElement.classList.contains('reduce-motion') || (M.brisa && !M.brisa()); soplo += dt; if (soplo > DURA + 7) { soplo = -4 * Math.random(); racha = 0.55 + 0.45 * Math.random(); } const u = soplo / DURA; brisa.value.x += dt; brisa.value.y = no || u <= 0 || u >= 1 ? 0 : racha * Math.sin(u * Math.PI) ** 2; }
  M.anima = (dt) => { mira().catch(() => {}); mecer(dt); if (cine && cine.lista && U.corre.value < 1) { U.corre.value = Math.min(1, U.corre.value + dt * 1.5); C4.sucio(); } if (V.lluvia.value > 0.001 && !document.documentElement.classList.contains('reduce-motion')) U.t.value += dt; tinta(); };
  return M;
}
