// relicario 5.11.0 — Motas de polvo en el aire del setup. Se ven donde entra el sol y casi nada en lo demás; de noche, unas pocas junto a las lámparas.
// 5.11.1: más y mucho más finas, del color de la luz pero casi blancas, y solo dentro del haz de sol o muy cerca de una lámpara.
// Todas van en un solo dibujo y las mueve la gráfica. Se pintan encima del cuarto ya dibujado: con él quieto, la foto fina no se rehace.
import * as T from '../vendor/three/three.module.min.js';
import { CX, ladoX } from './cuarto.js';
const N = 900, CAJA = [[CX - 1900, CX + 1900], [-330, 1350], [-380, 2100]]; // por dónde flotan

export function polvo({ C4, X }) {
  const p = new Float32Array(N * 3), a = new Float32Array(N * 4); for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = Math.random(); for (let k = 0; k < 4; k++) a[i * 4 + k] = Math.random(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('azar', new T.BufferAttribute(a, 4)); const V = (x, y, z) => new T.Vector3(x, y, z);
  const U = { t: { value: 0 }, k: { value: 0 }, alto: { value: 1 }, c0: { value: V(...CAJA.map((q) => q[0])) }, c1: { value: V(...CAJA.map((q) => q[1] - q[0])) }, sol: { value: V() }, dir: { value: V(0, 0, 1) }, vano: { value: new T.Vector4(0, 0, 0, 0) }, pared: { value: 0 }, tinte: { value: new T.Color() }, aire: { value: new T.Color() }, lamp: { value: [0, 1, 2].map(() => new T.Vector4(0, 0, 0, 0)) }, lampC: { value: [0, 1, 2].map(() => new T.Color()) } };
  const m = new T.ShaderMaterial({ uniforms: U, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float t,k,alto,pared; uniform vec3 c0,c1,sol,dir,tinte,aire; uniform vec4 vano,lamp[3]; uniform vec3 lampC[3]; attribute vec4 azar; varying vec3 col;
void main(){
  vec3 q = position + vec3( .006, -.0022, .004 ) * t * ( .4 + azar.xyz * .9 ) * ( azar.w < .5 ? 1. : -1. ); q = fract( q ); vec3 borde = smoothstep( vec3( 0. ), vec3( .06 ), q ) * smoothstep( vec3( 0. ), vec3( .06 ), 1. - q );
  vec3 w = c0 + q * c1 + vec3( sin( t * .23 + azar.x * 40. ), sin( t * .19 + azar.y * 40. ), cos( t * .17 + azar.z * 40. ) ) * 34.;
  float luz = 0.; if ( vano.y > vano.x ) { vec3 d = normalize( w - sol ); float s = ( pared - sol.x ) / d.x; vec3 h = sol + d * s; // por qué punto de la ventana le entraría el sol
    luz = smoothstep( -70., 70., h.z - vano.x ) * smoothstep( -70., 70., vano.y - h.z ) * smoothstep( -70., 70., h.y - vano.z ) * smoothstep( -70., 70., vano.w - h.y ); }
  float brillo = .55 + .45 * sin( t * ( .5 + azar.y ) + azar.z * 30. ); col = tinte * luz + aire; for ( int i = 0; i < 3; i ++ ) { float e = 1. - smoothstep( 60., 420., distance( w, lamp[i].xyz ) ); col += mix( vec3( dot( lampC[i], vec3( .3, .6, .1 ) ) ), lampC[i], .35 ) * lamp[i].w * e * e; }
  vec4 v = viewMatrix * vec4( w, 1. ); gl_Position = projectionMatrix * v; float r = ( .5 + 1.1 * azar.x * azar.x * azar.x ) * projectionMatrix[1][1] * alto / max( 1., - v.z ); r = min( r, alto * .0026 ); float menor = min( 1., r / 1.1 ); // r: radio en puntos; por debajo de uno, más tenue en vez de más pequeña
  gl_PointSize = 2. * max( r, 1.1 ); col *= k * brillo * borde.x * borde.y * borde.z * menor * menor * smoothstep( 500., 1100., - v.z ); if ( col.r + col.g + col.b < .006 ) gl_Position = vec4( 2., 2., 2., 1. );
}`,
    fragmentShader: 'varying vec3 col; void main(){ float d = length( gl_PointCoord - .5 ) * 2.; gl_FragColor = vec4( col * smoothstep( 1., .15, d ), 1. ); }' });
  const o = new T.Points(g, m); o.frustumCulled = false; const sc = new T.Scene(); sc.add(o); const tam = new T.Vector2(), c = new T.Color(); let cerca = 0;
  return {
    sc, U, N,
    // dt: segundos; si: encendidas en Ajustes.
    paso(dt, si) {
      U.t.value += dt; U.k.value += ((si ? 1 : 0) - U.k.value) * (1 - Math.exp(-dt * 2)); if (!si && U.k.value < 0.01) { U.k.value = 0; return; } if ((cerca -= dt) > 0) return; cerca = 0.4; // las luces, dos veces por segundo
      const w = C4.hueco, { rayo } = C4, f = C4.V.rayo / 9; if (w && f > 0) { U.sol.value.copy(rayo.position); U.pared.value = ladoX(w.s); U.vano.value.set(w.z0, w.z1, w.y0, w.y1); U.tinte.value.copy(rayo.color).lerp(c.setScalar(0.85), 0.6).multiplyScalar(1.5 * f); } else U.vano.value.set(0, 0, 0, 0);
      U.aire.value.copy(C4.cenital.color).multiplyScalar(0); for (let i = 0; i < 3; i++) { const l = X.luces[i], n = l && l.intensity > 0; U.lamp.value[i].set(0, 0, 0, 0); if (n) { U.lamp.value[i].set(...l.getWorldPosition(new T.Vector3()).toArray(), 0.16 + 0.36 * C4.V.noche); U.lampC.value[i].copy(c.copy(l.color)); } }
    },
    pinta(r, cam) { if (!U.k.value) return; r.getDrawingBufferSize(tam); U.alto.value = tam.y / 2; const x = r.autoClear; r.autoClear = false; r.render(sc, cam); r.autoClear = x; },
  };
}
