// relicario 5.21.0 — Un reloj de pared en hora y velas que titilan, para «Tu setup». Son modelos ya hechos (consolas3d/CREDITOS.md).
// La llama es una foto y se mueve como una de verdad: ALTO y LADO son lo que medía y hacia dónde se inclinaba una vela grabada en vídeo, 15 veces por segundo.
// La luz que tiembla va pegada a la vela (lo de alrededor se aclara un poco y vuelve): el cuarto no cambia y, con todo quieto, solo se repite ese trocito.
import * as T from '../vendor/three/three.module.min.js';
const ALTO = 'SSTUTRPOMLJFDB@><<=>??????@AA@=;;=@CGKORUSPLJJJJJKLMMLJIFDDEHKNOPPPQRRRRRRQQRSTTTUUUUTSSSSTSRRRRQOOOPQSSSRRRSSTTTTTTTUUUTTSSSQMLORSRSTSRPONPRSSQOPOOMNOMLLLMOPNNONMNOPQSSRRQQRSUUUSPOOPQQPPONLLMMLMNOOPPPMIKMPRSSTVVUTTTUTTSTTUUSRQPMLNQSTTTUTSSRRRRRQQRSSTUTUVWWVURNMNMMMMNNONLKJIIIJIJJJLJKKKIGDCDGGFDA>:741..0236;AEHKNQSTUUUTUUUUUVUUUTSSSSRRSSPOPQQPNMLMNPRTUUUVVTTUVVVUSRPONNMMNPQPMJKNNOOLJJJLM', LADO = 'POMLMPSTUVWXZZZZZZZZZZZZZZZZXWVTQNMMMKJHGGHHGFEDDDCBBAAAA@@@@?=;:;=>?@@@@@@AAA@???@AAA@@@@ABCCCBBAAAAAAAA?>?@ABBA@???@@@@@????>>>?@@@?>;:;<?AABBAA@?>?@AAA@??@AA?>=>@ABBCCEFGGFFD@>>==>>>>????@ABBBBAA@??@@CEEDDB@>>>???????>>>>?@@?=<<>@@???>==>?@@@@?@@?@CDEFGHIHGHHHHIGEDEGHGFDCBCDGJLNLIHGGHHGFEEEGGFFEDB>;8558>DDCCEFFEDCA?>>@ABBBCDDCCBBBAAA@?>>>>>>===>@@@AAAABCDECBCCCA@@@AA?=<<=@CC@?>=;86421';
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), quieto = () => document.documentElement.classList.contains('reduce-motion'), R = 190; // R: hasta dónde llega el temblor, en mm
const lee = (s, t) => { const n = s.length, m = (i) => { i %= 2 * n; return (s.charCodeAt(i < n ? i : 2 * n - 1 - i) - 40) / 50; }, i = Math.floor(t), k = t - i; return m(i) * (1 - k) + m(i + 1) * k; }; // de ida y de vuelta, para que no se note dónde empieza

// Siempre de cara a quien mira, pero de pie. acerca: a qué distancia por delante se compara con lo demás, para aclarar también lo que tiene justo delante.
const VERT = `uniform vec2 tam; uniform vec3 mov; uniform float acerca; varying vec2 u;
void main() { u = uv; float e = length( modelMatrix[1].xyz ); vec3 c = ( modelMatrix * vec4( 0., 0., 0., 1. ) ).xyz, d = normalize( vec3( viewMatrix[0][0], 0., viewMatrix[2][0] ) ), up = acerca > 0. ? vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ) : vec3( 0., 1., 0. );
  float y = position.y * tam.y * mov.x, x = position.x * tam.x * mix( 1., mov.x, .35 ) + ( acerca > 0. ? 0. : mov.y * tam.y * position.y * position.y );
  vec4 v = viewMatrix * vec4( c + ( d * x + up * y ) * e, 1. ); gl_Position = projectionMatrix * v; if ( acerca > 0. ) { vec4 q = projectionMatrix * vec4( v.xy, min( v.z + acerca * e, -60. ), 1. ); gl_Position.z = q.z / q.w * gl_Position.w; } }`;

export function velas({ clon, apoya, std, pon }) {
  let foto = null; const llama = () => { if (!foto) { foto = new T.TextureLoader().load(new URL('./arte/llama.webp', import.meta.url).href, undefined, undefined, () => { foto = null; }); foto.colorSpace = T.SRGBColorSpace; } return foto; };
  // q: la vela ya a su tamaño; p: la punta de la mecha; alto: lo que mide la llama; cera: el nombre de su material, que se enciende por dentro.
  function enciende(q, p, alto, cera, C4, ce = 0.6) {
    const U = { t: { value: llama() }, mov: { value: new T.Vector3(1, 0, 1) }, tam: { value: new T.Vector2(alto * 0.387, alto) }, acerca: { value: 0 }, noche: { value: 1 } }, UH = { ...U, tam: { value: new T.Vector2(R * 2, R * 2) }, mov: { value: new T.Vector3(1, 0, 1) }, acerca: { value: 90 } }, UF = { f: { value: new T.Vector3() }, fu: { value: 1 } };
    const malla = (U2, frag, o, g, z) => { const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U2, vertexShader: VERT, fragmentShader: frag, transparent: true, depthWrite: false, toneMapped: false, ...o })); m.position.copy(p); m.renderOrder = z; m.frustumCulled = false; m.raycast = () => {}; q.o.add(m); return m; };
    // La llama tapa un poco lo de detrás: si solo sumara luz, de día y contra la pared blanca no se vería.
    malla(U, `varying vec2 u; uniform sampler2D t; uniform float noche; void main() { vec3 c = texture2D( t, u ).rgb; float l = max( c.r, c.g ), a = smoothstep( .02, .5, l ); gl_FragColor = vec4( mix( vec3( 1., .46, .1 ), vec3( 1., .9, .66 ), smoothstep( .12, .62, c.g ) ), 1. );
#include <colorspace_fragment>
 gl_FragColor = vec4( gl_FragColor.rgb * a, a * .88 ); }`, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }, new T.PlaneGeometry(1, 1, 1, 10).translate(0, 0.42, 0), 5);
    // Lo de alrededor, multiplicado: cada cosa se aclara con su propio color, como con la luz.
    malla(UH, 'varying vec2 u; uniform vec3 mov; uniform float noche; void main() { float d = min( 1., length( u - .5 ) * 2. ), f = ( 1. - d * d ); f *= f; gl_FragColor = vec4( vec3( 1., .8, .48 ) * f * mov.z * mix( .03, .2, noche ), 1. ); }', { blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneFactor }, new T.PlaneGeometry(1, 1), 4);
    // El halo, muy tenue.
    malla({ ...UH, tam: { value: new T.Vector2(alto * 6, alto * 6) } }, 'varying vec2 u; uniform vec3 mov; uniform float noche; void main() { float d = min( 1., length( u - vec2( .5, .46 ) ) * 2.2 ), f = pow( 1. - d, 3. ); gl_FragColor = vec4( vec3( 1., .55, .22 ) * f * mov.z * mix( .03, .16, noche ), 1. ); }', { blending: T.AdditiveBlending }, new T.PlaneGeometry(1, 1).translate(0, 0.02, 0), 4);
    UF.f.value.copy(p); q.o.traverse((o) => { if (!o.isMesh || !o.material.isMeshStandardMaterial || !cera.test(o.material.name)) return; const m = (o.material = o.material.clone()); m.userData.suyo = true;
      // La cera deja pasar la luz: brilla junto a la mecha y se apaga hacia abajo.
      const M = new T.Matrix4(); q.o.updateMatrixWorld(true); M.copy(q.o.matrixWorld).invert().multiply(o.matrixWorld); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { ceF: UF.f, ceI: UF.fu, ceM: { value: M } }); s.vertexShader = 'uniform mat4 ceM; varying vec3 ceP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n ceP = ( ceM * vec4( position, 1. ) ).xyz;'); s.fragmentShader = 'uniform vec3 ceF; uniform float ceI; varying vec3 ceP;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n { vec3 d = ceP - ceF; float k = exp( - length( d * vec3( 1., d.y < 0. ? .75 : 1.5, 1. ) ) / ${(alto * 0.85).toFixed(1)} ); totalEmissiveRadiance += diffuseColor.rgb * mix( vec3( .9, .3, .08 ), vec3( .8, .46, .2 ), k ) * k * ceI * ${ce.toFixed(2)} * step( .3, diffuseColor.g ); }`); }; m.customProgramCacheKey = () => 'cera' + alto + ce; });
    let t = Math.random() * ALTO.length, v = 15 * (0.9 + Math.random() * 0.2), h0 = 1, a = Math.random() < 0.5 ? -1 : 1; const pinta = () => {
      const h = 0.4 + 0.75 * lee(ALTO, t), l = -0.45 + 0.9 * lee(LADO, t), n = C4 ? C4.V.noche : 1; h0 = lim(1 + (h - 1) * 0.9, 0.45, 1.15); U.mov.value.set(h0, (l - 0.06) * a * 0.75, 1); U.noche.value = n; UH.mov.value.z = 0.35 + 0.65 * h0; UF.fu.value = (0.3 + 0.7 * h0) * (0.35 + 0.65 * n); };
    pinta(); q.anima = (dt) => { if (quieto()) { t = 120; } else t = (t + dt * v) % (ALTO.length * 2); pinta(); }; q.vivo = () => !quieto(); q.bola = [p, R];
    q.luz = { p: [p.x, p.y + 60, p.z + 25], col: 0xff9d52, f: 60, lejos: 900, cae: 1, vela: 1 }; return q;
  }
  const suelta = (q) => { const l = []; q.o.traverse((o) => { if (o.isMesh && (o.material.isShaderMaterial || o.material.userData.suyo)) l.push(o); }); q.tira = () => { for (const o of l) { o.material.dispose(); if (o.material.isShaderMaterial) o.geometry.dispose(); } }; return q; };
  const mecha = (q, x, y, z, k) => new T.Vector3(x, y, z).multiplyScalar(k).add(q.o.children[0].position); // de las medidas del modelo a las de la vela puesta

  // Vela en vaso de cristal: 8,5 cm de ancho y 10,5 de alto.
  const mVaso = new T.MeshPhysicalMaterial({ color: 0x0c0c0c, roughness: 0.05, transparent: true, blending: T.AdditiveBlending, depthWrite: false, envMapIntensity: 0.9 });
  async function vaso(v, C4) {
    const s = await clon('vela-vaso'), E = 610; const cr = []; s.traverse((o) => { if (o.isMesh && o.material.transparent) { o.material = mVaso; o.renderOrder = 3; o.raycast = () => {}; cr.push(o); } }); const q = apoya(s, E); for (const o of cr) o.castShadow = o.receiveShadow = false;
    return v === 1 ? q : suelta(enciende(q, mecha(q, -0.0022, 0.0925, 0.0052, E), 36, /003/, C4));
  }
  // Velón blanco: 9 cm de ancho y 15 de alto.
  async function velon(v, C4) {
    const s = await clon('velon'), E = 45.5; s.traverse((o) => { if (o.isMesh && o.material.name === 'Wicking') { o.material = o.material.clone(); o.material.userData.suyo = true; o.material.color.set(0x1a1512); } }); const q = apoya(s, E); return suelta(v === 1 ? q : enciende(q, mecha(q, 0.0214, 2.47, 0, E), 31, /^(material|Wax)/, C4));
  }
  // Candelero de latón con su vela: 23 cm de alto.
  async function candelero(v, C4) { const q = apoya(await clon('candelero'), 112); return v === 1 ? q : suelta(enciende(q, mecha(q, -0.0035, 2.58, -0.0065, 112), 30, /lambert/, C4, 1.5)); }

  // ---------- Reloj de pared ----------
  // 32 cm. Las agujas del modelo vienen clavadas a las diez y diez: se enderezan, se engordan y giran con la hora del ordenador.
  async function reloj(v) {
    const s = await clon('reloj'), G = new T.Group(), tira = [], neg = std({ color: 0x0e0e0f, roughness: 0.5 }); s.scale.setScalar(1000); G.add(s); G.updateMatrixWorld(true); const mano = {};
    for (const [n, ancho] of [['hours', 8.5], ['minute', 7.5], ['second', 0]]) {
      let o = null; s.traverse((x) => { if (x.isMesh && x.name.includes(n)) o = x; }); const g = o.geometry.clone(), p = g.attributes.position, q = new T.Vector3(); o.removeFromParent(); tira.push(g); if (n === 'second' && v !== 1) continue;
      const f = new Float32Array(p.count * 3); let m = 0; for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(f, i * 3); m = Math.max(m, Math.hypot(f[i * 3], f[i * 3 + 1])); } g.setAttribute('position', new T.BufferAttribute(f, 3)); let x = 0, y = 0; for (let i = 0; i < f.length; i += 3) if (Math.hypot(f[i], f[i + 1]) > m * 0.97) { x += f[i]; y += f[i + 1]; } g.rotateZ(Math.atan2(x, y));
      if (ancho) { g.computeBoundingBox(); const e = ancho / (g.boundingBox.max.x - g.boundingBox.min.x); for (let i = 0; i < f.length; i += 3) f[i] *= e * (1 - 0.28 * lim(f[i + 1] / m, 0, 1)); } g.computeVertexNormals(); const c = pon(g, neg); mano[n] = c; G.add(c);
    }
    const papel = new T.CircleGeometry(141.5, 96), uv = papel.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (558.5 + (uv.getX(i) - 0.5) * 1090) / 2048, (1483.5 - (uv.getY(i) - 0.5) * 1090) / 2048); let mt = null; s.traverse((o) => { if (o.isMesh) mt = o.material; }); const fondo = pon(papel, std({ map: mt.map, roughness: 0.75 }), 0, 0, 26.8), pa = fondo.material; fondo.castShadow = false; G.add(fondo); // la esfera, en una sola pieza: la del modelo no venía limpia
    const cup = new T.LatheGeometry(Array.from({ length: 13 }, (_, i) => new T.Vector2(142 * i / 12, 33 + 9 * Math.cos(i / 12 * Math.PI / 2))), 72).rotateX(Math.PI / 2), cm = new T.MeshPhysicalMaterial({ color: 0, roughness: 0.06, transparent: true, blending: T.AdditiveBlending, depthWrite: false, envMapIntensity: 0.8 }), cr = pon(cup, cm); cr.castShadow = cr.receiveShadow = false; cr.renderOrder = 3; cr.raycast = () => {}; G.add(cr); const aro = mt.clone(); Object.assign(aro, { map: null, metalnessMap: null, roughnessMap: null, metalness: 1, roughness: 0.2, envMapIntensity: 1.25 }); aro.color.set(0xd9dce0); // el aro del modelo es negro: aquí, cromado como el de la foto
    s.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material = aro; } });
    let min = -1, seg = -1, ya = 0; const pone = () => { const d = new Date(), m = d.getMinutes(), S = d.getSeconds(), c = m !== min; if (c) { min = m; mano.minute.rotation.z = -m * Math.PI / 30; mano.hours.rotation.z = -(d.getHours() % 12 + m / 60) * Math.PI / 6; } if (S !== seg) { seg = S; ya = 0; } return c; };
    pone(); const M = { o: G, w: 320, h: 320, d: 45, vivo: () => v === 1, zonas: () => [[-142, 142, -142, 142, 20, 40]], tira: () => { for (const g of tira) g.dispose(); for (const x of [papel, pa, cup, cm, neg, aro]) x.dispose(); } };
    M.anima = (dt) => { const c = pone(); if (mano.second) { ya += dt; mano.second.rotation.z = -(seg + (quieto() ? 0 : 0.22 * Math.exp(-ya * 16) * Math.sin(ya * 70))) * Math.PI / 30; } return c; }; return M; // true: ha cambiado el minuto y hay que repetir la foto fina del cuarto
  }

  const S = 'Como las de IKEA', L = [
    { k: 'vela-vaso', t: 'Vela en vaso', s: `${S} · 10 cm, la llama titila`, haz: vaso },
    { k: 'velon', t: 'Velón', s: `${S} · 15 cm, la llama titila`, haz: velon },
    { k: 'candelero', t: 'Candelero de latón', s: `${S} · 23 cm, la llama titila`, haz: candelero },
  ].map((d) => ({ ...d, va: ['Encendida', 'Apagada'] }));
  return [{ k: 'reloj', t: 'Reloj de pared', s: 'Como el de IKEA · 32 cm, marca la hora real', pared: 1, va: ['Sin segundero', 'Con segundero'], haz: reloj }, ...L].map((d) => ({ ...d, img: new URL(`./arte/mini/${d.k}.webp`, import.meta.url).href, a: 1 }));
}
