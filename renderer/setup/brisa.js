// relicario — La brisa de tu setup: una racha suave cada rato, la misma para las cortinas y para las plantas, y lo que hace en las hojas.
// El tallo apenas se mece; cada hoja cabecea y se retuerce un poco desde su rabillo, más cuanto más a la punta, a su ritmo y con su
// peso. Lo hace la tarjeta gráfica: los modelos traen en _AIRE y _TALLO qué le toca a cada punto (setup/herramienta/brisa/hornea.mjs).
import * as T from '../vendor/three/three.module.min.js';
const DURA = 8.5; let soplo = 3, fuerte = 1, t = 0;
export const racha = {
  get t() { return t; },
  sopla() { soplo = 0; fuerte = 1; },
  paso(dt) { t += dt; soplo += dt; if (soplo > DURA + 7) { soplo = -4 * Math.random(); fuerte = 0.55 + 0.45 * Math.random(); } },
  // tarde: los segundos que tarda en llegar hasta ahí. Entre racha y racha, 0: todo quieto.
  fuerza(tarde = 0) { const u = (soplo - tarde) / DURA; return u <= 0 || u >= 1 ? 0 : fuerte * Math.sin(u * Math.PI) ** 2; },
};

const CAB = `#include <common>
attribute vec4 _aire, _tallo; uniform vec4 brA, brB; // brA: reloj, fuerza y ritmo de esta planta. brB: cabeceo, vaivén, largo de la hoja mayor y alto
vec3 brisa() {
  if ( brA.y <= 0. ) return vec3( 0. );
  vec3 n = normalize( _aire.xyz ), d = normalize( ( vec4( .92, 0., .39, 0. ) * modelMatrix ).xyz ); // viene de la ventana
  float f = _aire.w * 3.1416 + brA.z, r = brA.x * mix( 1.5, 1., _tallo.w ), w = max( 0., _tallo.y );
  float va = .55 * dot( n, d ) + .12 + .62 * sin( r * 2.9 + f ) * ( .7 + .3 * sin( r * 1.1 + f * 2.3 ) ); // la empuja y la deja volver
  return brA.y * ( n * brB.x * brB.z * ( w * sqrt( w ) * va + .8 * _tallo.z * sin( r * 3.7 + f * 1.7 ) ) + d * brB.y * brB.w * max( 0., _tallo.x ) * ( .55 + .45 * sin( brA.x * 1.6 + brA.z ) ) );
}`;
// Prepara una planta ya colocada (M = { o, w, h, d }). cabeceo y vaiven, en radianes: lo que se ladea la hoja mayor y lo que se mece la planta entera.
export function alAire(M, cabeceo, vaiven) {
  const A = new T.Vector4(0, 0, Math.random() * 6.28, 0), mats = [], caja = new T.Box3();
  M.o.updateMatrixWorld(true); caja.setFromObject(M.o, true);
  M.o.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes._aire) return; const [l, h] = o.userData.brisa || o.parent.userData.brisa, m = (o.material = o.material.clone()), U = { brA: { value: A }, brB: { value: new T.Vector4(cabeceo, vaiven, l, h) } }; mats.push(m);
    // Se mueve al final, al colocarla en la pantalla: las sombras se miran donde la hoja está quieta y no le salen manchas.
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', CAB).replace('#include <project_vertex>', 'vec3 brQ = transformed; transformed += brisa();\n#include <project_vertex>\ntransformed = brQ;'); }; m.customProgramCacheKey = () => 'hojas';
  });
  const g = 24, zonas = [[caja.min.x - g, caja.max.x + g, caja.min.y, caja.max.y + g, caja.min.z - g, caja.max.z + g]], tira = M.tira;
  return Object.assign(M, { hojas: (fuerza) => { A.x = t; A.y = fuerza; }, vivo: () => A.y > 0, zonas: () => zonas, reposa: () => { const f = A.y; A.y = 0; return () => { A.y = f; }; }, tira: () => { for (const m of mats) m.dispose(); if (tira) tira(); } });
}
