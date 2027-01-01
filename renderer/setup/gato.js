// relicario — Un gato que duerme: el escaneo de uno de verdad («My other cat», de abby, CC BY 4.0), sin su manta y aligerado.
// Respira (unas 20 veces por minuto) y, de vez en cuando, mueve una oreja o estira un poco las patas. Lo hace la tarjeta gráfica: el modelo
// trae en _VIDA cuánto le toca a cada punto de respirar, de oreja y de patas.
import * as T from '../vendor/three/three.module.min.js';
const suave = (x) => x * x * (3 - 2 * x), lim = (x) => Math.max(0, Math.min(1, x));
// Respirar dormido: entra el aire, sale algo más despacio y hay un descanso. f de 0 a 1.
export const aire = (f) => (f < 0.38 ? suave(f / 0.38) : f < 0.86 ? 1 - suave((f - 0.38) / 0.48) : 0);
export function gato(escena, quieto) {
  const G = new T.Group(), U = { value: new T.Vector3() }, src = escena.getObjectByProperty('isMesh', true), m = new T.MeshStandardMaterial({ map: src.material.map, roughness: 0.92, envMapIntensity: 0.8, transparent: true }); // «transparente» solo para pintarse después de la sombra de contacto del sofá, que si no le pasa por encima
  m.map.anisotropy = 8;
  m.onBeforeCompile = (s) => {
    s.uniforms.uVida = U; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlto;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.38, 1., smoothstep(-6., 30., vAlto)); // lo que toca el sofá, en sombra');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 _vida; uniform vec3 uVida; varying float vAlto;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vAlto = position.y;
      transformed += (normal * 3.6 + vec3(0., 1.6, 0.)) * _vida.x * uVida.x;
      transformed += vec3(-5., -3.5, -6.) * _vida.y * _vida.y * uVida.y;
      transformed += vec3(-1.5, 0., 7.) * _vida.z * uVida.z;`);
  }; m.customProgramCacheKey = () => 'gato';
  const o = new T.Mesh(src.geometry, m); o.castShadow = o.receiveShadow = true; o.renderOrder = 2; G.add(o);
  let t = 0, oreja = 5, pata = 11, to = 9, tp = 9; const V = U.value;
  const anima = (dt) => {
    if (quieto()) { V.set(0, 0, 0); return; } t += dt; V.x = aire((t / 3.1) % 1) * (0.9 + 0.1 * Math.sin(t * 0.37));
    if ((oreja -= dt) < 0) { to = 0; oreja = 7 + Math.random() * 16; } if ((pata -= dt) < 0) { tp = 0; pata = 25 + Math.random() * 40; } to += dt; tp += dt;
    V.y = to < 0.55 ? Math.abs(Math.sin((to / 0.55) * Math.PI * 2)) * (1 - to / 0.55 * 0.4) : 0; V.z = tp < 2.4 ? suave(lim(tp / 0.7)) * (1 - suave(lim((tp - 1.3) / 1.1))) : 0;
  };
  return { o: G, w: 430, h: 112, d: 424, anima, prueba: { V, gesto: (a, b) => { oreja = a; pata = b; } }, tira: () => m.dispose() };
}
