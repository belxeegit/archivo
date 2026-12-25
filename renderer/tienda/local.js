// El local: la malla y la luz ya vienen calculadas de Blender (arte/tienda.glb + arte/luzA.webp). Aquí se visten los materiales, llueve
// en la ventana y se enciende la tele. No hay ni una luz en directo: por eso va ligera.
import * as T from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { LUZ_MAX } from './estantes.js';
export const reloj = { value: 0 };

// Luz horneada en lámina (lo del local) o en cada vértice (los objetos).
function horneado(m, tipo) {
  m.onBeforeCompile = (s) => {
    if (tipo === 'v') { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHor;').replace('#include <color_vertex>', 'vHor = color.rgb * 4.;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHor;').replace('#include <color_fragment>', ''); }
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `
      { vec3 z = ${tipo === 'v' ? 'vHor' : `texture2D(lightMap, vLightMapUv).rgb; z = z * z * ${LUZ_MAX.toFixed(1)}`};
        z *= 1. + .75 / (1. + 2.2 * dot(z, vec3(.3, .6, .1))); // las sombras, algo más abiertas
        // el relieve de la textura también se nota con la luz horneada
        irradiance = z * PI * ${tipo === 'v' ? '1.' : 'clamp(1. + dot(normal - normalize(vNormal), normalize(vec3(.35, .9, .3))) * .9, .4, 1.6)'}; 
        
        #ifdef USE_ENVMAP
        float lu = dot(z, vec3(.3, .6, .1)); radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * min(1., lu * 1.1);
        #endif
      }`);
  };
  m.customProgramCacheKey = () => 'h' + tipo; return m;
}

// Noche con lluvia al otro lado del cristal: luces de la calle desenfocadas, gotas quietas y gotas que resbalan.
const CRISTAL = `
  varying vec2 u; varying vec3 vp; uniform float t; uniform vec2 borde;
  float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} vec2 h2(vec2 p){return vec2(h1(p),h1(p+17.3));}
  // Un círculo de luz borroso, con el filo algo más claro, como en una foto.
  vec3 disco(vec2 p,vec2 c,float r,vec3 col){float d=length(p-c)/r; return col*(smoothstep(1.04,.72,d)*(.62+.38*smoothstep(.2,.95,d))+.16*exp(-d*d*.30));}
  vec3 calle(vec2 p){
    vec3 c=mix(vec3(.010,.022,.060),vec3(.003,.007,.024),smoothstep(.4,2.8,p.y)); c+=vec3(.085,.036,.012)*exp(-abs(p.y-.95)*1.9);
    // edificios de enfrente, muy borrosos, con ventanas encendidas que se funden
    float a=p.x*.36,hh=1.9+.7*sin(floor(a)*7.3),te=smoothstep(hh+.18,hh-.18,p.y)*smoothstep(0.,.05,fract(a))*smoothstep(1.,.95,fract(a)); c=mix(c,vec3(.006,.008,.016)+vec3(.05,.022,.008)*exp(-abs(p.y-.9)*1.6),te*.8);
    for(int i=0;i<34;i++){float k=float(i),b=h1(vec2(k,2.)),z=h1(vec2(k,5.)); vec2 o=vec2(-6.6+k*.39+.5*h1(vec2(k,1.)),.74+1.25*b*b); float e=h1(vec2(k,7.)); vec3 q=e<.46?vec3(1.,.50,.16):e<.62?vec3(1.,.13,.20):e<.78?vec3(.16,.62,1.):e<.86?vec3(.25,1.,.55):vec3(1.,.74,.42);
      float f=e>.62&&e<.7?.6+.4*step(.0,sin(t*1.7+k)):1.; c+=disco(p,o,.11+.19*z,q*f*(.20+.62*pow(1.-z,1.4)));}
    for(int i=0;i<3;i++){float k=float(i),s=mod(k,2.)<1.?1.:-1.,x=mod(t*(.9+.25*k)+k*8.5,30.)-15.; vec3 q=s>0.?vec3(1.,.86,.6):vec3(1.,.06,.04); c+=disco(p,vec2(s*x,.80-.04*k),.12,q*.9)+disco(p,vec2(s*x+.33,.80-.04*k),.12,q*.9);}
    return c;
  }
  vec3 fuera(vec2 p){ if(p.y<.60){vec2 q=vec2(p.x+.04*sin(p.y*46.+t*1.4),.60+(.60-p.y)*1.7); return calle(q)*.5;} return calle(p); }
  vec3 gotas(vec2 p){ // xy: cuánto dobla la luz, z: hay gota
    vec3 r=vec3(0.);
    for(int k=0;k<3;k++){float e=k==0?13.:k==1?27.:52.; vec2 g=p*e+float(k)*7.7,i=floor(g),f=fract(g)-.5,o=(h2(i)-.5)*.62; float v=h1(i+9.+float(k)),a=fract(t*.03*(.4+v)+v*7.),ra=.27*pow(v,5.)*smoothstep(0.,.1,a)*smoothstep(1.,.75,a); vec2 q=f-o; q.y*=.86; q.x*=1.+.25*sin(q.y*30.+v*40.); float d=length(q); if(d<ra) r=vec3(q/ra*.9,smoothstep(ra,ra*.8,d));}
    vec2 g=vec2(p.x*7.,p.y*1.5); float col=floor(g.x),vel=.10+.30*h1(vec2(col,1.)); g.y+=t*vel+.12*sin(t*1.3+col*5.)+h1(vec2(col,4.))*9.; vec2 i=floor(g),f=fract(g)-.5; float w=h1(i+3.); if(w>.62){float x=(h1(i)-.5)*.6+.05*sin(p.y*19.+w*9.)+.025*sin(p.y*47.+w*30.),y=-.30; vec2 e=vec2(f.x-x,(f.y-y)*4.4); e.x*=1.+.35*smoothstep(-.02,.12,f.y-y); float rr=.085+.05*w,d=length(e); if(d<rr) r=vec3(e/rr*.95,1.); else if(f.y>y){float an=.030*smoothstep(.5,-.3,f.y),q=abs(f.x-x); float cu=smoothstep(.35,.6,h1(floor(vec2(col,p.y*46.)))); if(q<an) r=vec3((f.x-x)/an*.6,0.,.35+.4*cu);}}
    return r;
  }
  void main(){
    vec3 v=normalize(vp-cameraPosition); vec2 p=vp.xy+v.xy/max(.12,v.z)*2.6; vec3 G=gotas(vp.xy);
    vec3 c=G.z>.0?mix(fuera(p),fuera(p-G.xy*.9),.75)*1.15+vec3(.006,.010,.018):mix(fuera(p),vec3(.016,.022,.040),.12);
    c+=vec3(.10,.12,.16)*G.z*pow(max(0.,dot(normalize(vec3(G.xy,.5)),normalize(vec3(-.5,.8,.4)))),14.);
    // vaho abajo y en las esquinas, y un poco de reflejo cálido de dentro
    float va=smoothstep(1.5,.3,vp.y)*.35*(1.-G.z); c=mix(c,vec3(.045,.040,.046),va); c+=vec3(.010,.006,.0035)*(1.+3.*pow(1.-abs(v.z),3.));
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function pantalla(o, map, n, fase, gira) {
  const g = o.geometry; g.computeBoundingBox(); const b = g.boundingBox, p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new T.Vector3(...gira), c = b.getCenter(new T.Vector3()); let mx = 1e-6, my = 1e-6;
  for (let i = 0; i < p.count; i++) { const x = (p.getX(i) - c.x) * a.x + (p.getZ(i) - c.z) * a.z, y = p.getY(i) - c.y; uv[i * 2] = x; uv[i * 2 + 1] = y; mx = Math.max(mx, Math.abs(x)); my = Math.max(my, Math.abs(y)); }
  for (let i = 0; i < p.count; i++) { uv[i * 2] = uv[i * 2] / mx / 2 + 0.5; uv[i * 2 + 1] = uv[i * 2 + 1] / my / 2 + 0.5; } g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  o.material = new T.ShaderMaterial({ uniforms: { map: { value: map }, n: { value: n }, t: reloj, f: { value: fase } }, vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `varying vec2 u; uniform sampler2D map; uniform float n,t,f;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 im(vec2 q,float k){float y=(k+clamp(1.-q.y,.004,.996))/n; vec3 c=texture2D(map,vec2(q.x,y)).rgb; return pow(c,vec3(2.2));}
    void main(){ vec2 q=(u-.5)/vec2(.935,.925),d=q; q=.5+d*(1.+dot(d,d)*.035); vec2 r=abs(q-.5); float den=1.-smoothstep(.485,.5,max(r.x,r.y));
      float s=t/5.+f,k=mod(floor(s),n),m=fract(s); vec3 c=im(clamp(q,.002,.998),k); float ni=smoothstep(.05,.0,m); c=mix(c,vec3(h(floor(q*vec2(320.,240.))+floor(t*30.)))*.6,ni);
      float px=fwidth(q.y)*240.,fi=1.-smoothstep(.35,.9,px); c*=mix(1.,.85+.3*sin(q.y*240.*6.2832),fi); c*=1.-.7*dot(d,d); gl_FragColor=vec4(vec3(.004)+c*1.35*den,1.);
      #include <colorspace_fragment>
    }` });
}

export async function local(sc, avance) {
  const TL = new T.TextureLoader(), L = new GLTFLoader(); L.register((p) => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'RELICARIO_texturas' }; });
  const arte = (n) => new URL('./arte/' + n, import.meta.url).href;
  const [luz, tele, G] = await Promise.all([TL.loadAsync(arte('luzA.webp')), TL.loadAsync(arte('teles.webp')), fetch(arte('tienda.glb')).then((r) => r.arrayBuffer()).then((b) => L.parseAsync(b, ''))]); avance(4);
  luz.flipY = false; luz.channel = 1; luz.generateMipmaps = false; luz.minFilter = T.LinearFilter; tele.flipY = false; tele.generateMipmaps = false; tele.minFilter = T.LinearFilter;
  const R = G.scene; sc.add(R); let k = 0; const quita = [];
  let cartel = null, rotulo = null;
  R.traverse((o) => {
    if (!o.isMesh) return; const m = o.material, nm = m.name; o.matrixAutoUpdate = false; for (const x of ['map', 'normalMap', 'roughnessMap']) if (m[x]) m[x].anisotropy = 8;
    if (nm === 'vidrio') { o.material = new T.ShaderMaterial({ uniforms: { t: reloj, borde: { value: new T.Vector2() } }, vertexShader: 'varying vec2 u; varying vec3 vp; void main(){u=uv; vec4 w=modelMatrix*vec4(position,1.); vp=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: CRISTAL }); return; }
    if (/^TVScreen|^Black_Screen/.test(nm) && !o.geometry.attributes.color && !o.geometry.attributes.uv1) { o.geometry.computeBoundingBox(); const c = o.geometry.boundingBox.getCenter(new T.Vector3()); pantalla(o, tele, 16, k++ * 7, c.x < 0 ? [1, 0, 0] : [Math.cos((-110 * Math.PI) / 180), 0, -Math.sin((-110 * Math.PI) / 180)]); return; }
    if (nm === 'neonaz') { // las letras de la puerta se pintan aparte, más finas; las tiras de los muebles se quedan
      const g = o.geometry, P = g.attributes.position, I = g.index, q = [], v = new T.Vector3(); o.updateWorldMatrix(true, false); cartel = new T.Box3();
      for (let i = 0; i < I.count; i += 3) { v.fromBufferAttribute(P, I.getX(i)).applyMatrix4(o.matrixWorld); if (Math.abs(v.x) < 1 && v.z > 0) cartel.expandByPoint(v); else q.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); }
      g.setIndex(q);
    }
    if (nm === 'neon') rotulo = o;
    if (nm === 'neon' || nm === 'neonaz' || nm === 'bombilla' || nm === 'tubo') { o.material = new T.MeshBasicMaterial({ color: { neon: new T.Color(2.2, 0.95, 0.3), neonaz: new T.Color(0.55, 1.35, 1.9), bombilla: new T.Color(2.5, 1.7, 0.95), tubo: new T.Color(1.7, 1.08, 0.55) }[nm] }); return; }
    if (nm === 'pantalla') { // tela con la bombilla detrás: más viva abajo y en el centro
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d'), g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, '#ffb765'); g.addColorStop(0.4, '#ffd08c'); g.addColorStop(1, '#c96a28'); x.fillStyle = g; x.fillRect(0, 0, 256, 128);
      x.globalAlpha = 0.06; x.fillStyle = '#5a2400'; for (let i = 0; i < 256; i += 4) x.fillRect(i, 0, 1.5, 128); x.globalAlpha = 0.5; x.fillRect(0, 0, 256, 3); x.fillRect(0, 124, 256, 4);
      const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; o.material = new T.MeshBasicMaterial({ map: t, side: T.DoubleSide, color: new T.Color(1.35, 1.2, 1.05) }); return;
    }
    if (nm === 'letrero') { o.material = new T.MeshBasicMaterial({ map: m.map, color: new T.Color(0.80, 0.66, 0.48) }); return; }
    if (nm === 'tarima') m.color.multiply(new T.Color(0.86, 0.93, 1.0));
    if (o.geometry.attributes.uv1) { m.lightMap = luz; m.envMapIntensity = /encimera|laminado/.test(nm) ? 1 : 0.7; if (m.normalMap) m.normalScale.setScalar(nm === 'ladrillo' ? 1.2 : 0.8); horneado(m, 'l'); if (/^p_/.test(nm)) m.roughness = 0.32; }
    else if (o.geometry.attributes.color) { m.vertexColors = true; m.emissiveMap = null; m.emissive.set(0); if (m.transparent && !/leaves/.test(nm)) m.opacity = Math.min(m.opacity, 0.25); if (/leaves|fringe/.test(nm)) { m.transparent = false; m.alphaTest = 0.4; m.side = T.DoubleSide; } horneado(m, 'v'); }
  });
  // El resplandor del neón.
  const nb = new T.Box3().setFromObject(rotulo), nw = nb.max.x - nb.min.x, hc = document.createElement('canvas'); hc.width = 1024; hc.height = 384; await document.fonts.load('700 100px Unbounded');
  { const x = hc.getContext('2d'); x.font = '700 100px Unbounded'; const k = 640 / x.measureText('relicario').width; x.font = `700 ${100 * k}px Unbounded`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; for (const [b, a] of [[60, 0.9], [26, 0.45], [9, 0.25]]) { x.filter = `blur(${b}px)`; x.globalAlpha = a; x.fillText('relicario', 512, 192); } }
  const h = new T.Mesh(new T.PlaneGeometry(nw * 1.6, nw * 0.6), new T.MeshBasicMaterial({ map: new T.CanvasTexture(hc), color: new T.Color(0.9, 0.3, 0.07), transparent: true, blending: T.AdditiveBlending, depthWrite: false })); h.position.set((nb.min.x + nb.max.x) / 2, (nb.min.y + nb.max.y) / 2, nb.max.z + 0.01); h.renderOrder = 5; sc.add(h);
  if (cartel) { // «ABIERTO» mira a la calle: desde dentro se lee del revés
    await document.fonts.load('700 100px Unbounded'); const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const x = cv.getContext('2d'); x.translate(1024, 0); x.scale(-1, 1); x.font = '700 104px Unbounded'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.letterSpacing = '14px'; x.lineJoin = 'round';
    for (const [w, b, c] of [[10, 46, '#7a2f08'], [8, 18, '#e0701d'], [5, 0, '#ffe2b8']]) { x.lineWidth = w; x.shadowBlur = b; x.shadowColor = c; x.strokeStyle = c; x.strokeText('ABIERTO', 519, 130); }
    const c = cartel.getCenter(new T.Vector3()), tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
    const p = new T.Mesh(new T.PlaneGeometry(0.96, 0.24), new T.MeshBasicMaterial({ map: tx, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, color: new T.Color(1.5, 1.5, 1.5) })); p.position.copy(c); p.position.z = cartel.min.z - 0.01; p.rotation.y = Math.PI; p.renderOrder = 4; sc.add(p);
  }
  return { R, halo: h };
}
