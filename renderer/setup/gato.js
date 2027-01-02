// relicario — Un gato que duerme: el escaneo de uno de verdad (autores en CREDITOS.md), separado de la cama donde estaba.
// Respira (unas 20 veces por minuto), la cabeza lo acompaña un poco y de vez en cuando la acomoda. Lo hace la tarjeta
// gráfica: el modelo trae en _VIDA cuánto le toca a cada punto de respirar y de cabeza.
import * as T from '../vendor/three/three.module.min.js';
const suave = (x) => x * x * (3 - 2 * x), lim = (x) => Math.max(0, Math.min(1, x));
// Respirar dormido: entra el aire, sale algo más despacio y hay un descanso. f de 0 a 1.
export const aire = (f) => (f < 0.38 ? suave(f / 0.38) : f < 0.86 ? 1 - suave((f - 0.38) / 0.48) : 0);
export const GATOS = ['Tricolor', 'Atigrado en su manta'], MODELO = ['gato-tricolor', 'gato-manta'];
export function gato(escena, quieto, v = 0) {
  const G = new T.Group(), geo = escena.getObjectByProperty('isMesh', true).geometry.clone(), U = { value: new T.Vector2() }, S = { value: v === 1 ? new T.Vector2(-40, -20) : new T.Vector2(-6, 30) }, src = escena.getObjectByProperty('isMesh', true), m = new T.MeshStandardMaterial({ map: src.material.map, roughness: 0.92, envMapIntensity: 0.8, transparent: true }); // «transparente» solo para pintarse después de la sombra de contacto del sofá, que si no le pasa por encima
  m.map.anisotropy = 8;
  m.onBeforeCompile = (s) => {
    s.uniforms.uVida = U; s.uniforms.uSuelo = S; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlto; uniform vec2 uSuelo;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.38, 1., smoothstep(uSuelo.x, uSuelo.y, vAlto)); // lo que toca el sofá, en sombra; la manta, no');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 _vida; uniform vec2 uVida; varying float vAlto;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vAlto = position.y;
      transformed += (normal * 4.2 + vec3(0., 2., 0.)) * _vida.x * uVida.x;
      transformed += vec3(0., 1.3, 0.) * _vida.y * uVida.x + vec3(1., -5., 4.) * _vida.y * uVida.y;`);
  }; m.customProgramCacheKey = () => 'gato';
  const o = new T.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.renderOrder = 2; o.position.y = v === 1 ? 0 : -9; G.add(o);
  geo.computeBoundingBox(); const c0 = geo.boundingBox.clone(), P = geo.attributes.position, y0 = P.array.slice();
  // Un cojín no es plano: el gato se amolda a él. f(x, z): lo que sube o baja el cojín en ese punto; null, si se apoya en algo duro.
  const posa = (f) => { for (let i = 0; i < P.count; i++) P.array[i * 3 + 1] = y0[i * 3 + 1] + (f ? f(y0[i * 3], y0[i * 3 + 2]) : 0); P.needsUpdate = true; };
  let t = 0, falta = 11, c = 9; const V = U.value;
  const anima = (dt) => {
    if (quieto()) { V.set(0, 0); return; } t += dt; V.x = aire((t / 3.1) % 1) * (0.9 + 0.1 * Math.sin(t * 0.37));
    if ((falta -= dt) < 0) { c = 0; falta = 20 + Math.random() * 40; } c += dt; V.y = c < 6 ? suave(lim(c / 1.4)) * (1 - suave(lim((c - 3.6) / 2.4))) : 0;
  };
  return { o: G, w: c0.max.x - c0.min.x - 12, h: c0.max.y - 6, d: c0.max.z - c0.min.z - 12, anima, posa, prueba: { V, S, o, gesto: (a) => { falta = a; } }, tira: () => { m.dispose(); geo.dispose(); } };
}
