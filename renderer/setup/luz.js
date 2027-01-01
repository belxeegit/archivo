// relicario 5.11.0 — Luz suave del setup: se calcula una vez, al terminar de decorar, y se queda fija. Mirarla luego cuesta casi nada.
//  · Sombras suaves en los rincones, debajo de las baldas y dentro de los huecos, y el color que unas cosas echan en otras (luz-hilo.js).
//  · Reflejos: el cuarto de verdad, fotografiado desde dentro, en vez de una habitación inventada. En el suelo, puestos en su sitio.
// Los materiales de siempre se quedan; solo se les añade leer esto («viste»). Apagado (U.k = 0), todo se ve como antes.
import * as T from '../vendor/three/three.module.min.js';
import { CX, SUELO, ZT, ladoX, LADO } from './cuarto.js';
import { techoAlto } from './techo.js';
const LD = 40, DIM = [128, 67, 79], ORG = [CX - 2560, SUELO - 40, ZT - 50]; // cubitos de 4 cm
// 5.18.0: la cuenta llega hasta el techo. Antes acababa a 2,20 m del suelo y de ahí para arriba se repetía lo último: salían rayas en las paredes.
const dims = (k) => [DIM[0], Math.ceil((techoAlto(k) - ORG[1]) / LD) + 1, DIM[2]];
const textura = (d, x, y, z) => { const t = new T.Data3DTexture(d, x, y, z); t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };

export function luzSuave({ r, sc, mundo, C4, X }) {
  const nada = textura(new Uint8Array([128, 128, 128, 255, 0, 0, 0, 255, 128, 128, 128, 255]), 1, 1, 3), U = { lzV: { value: nada }, lzO: { value: new T.Vector3(...ORG) }, lzD: { value: new T.Vector3(...DIM).multiplyScalar(LD) }, lzT: { value: 1 }, lzK: { value: 0 }, lzM: { value: 0 }, lzF: { value: new T.Vector3() }, lzQ: { value: new T.Vector3() }, lzE: { value: null }, lzR: { value: 0 }, lzA: { value: new T.Vector3() }, lzB: { value: new T.Vector3() }, lzC: { value: new T.Vector3() } };
  // ---------- En los materiales ----------
  const CAB = `
#ifdef USE_ENVMAP
uniform highp sampler3D lzV; uniform sampler2D lzE; uniform vec3 lzO, lzD, lzA, lzB, lzC; uniform float lzT, lzK, lzM, lzR; uniform vec3 lzF, lzQ; vec4 lzS; vec3 lzP, lzN;
vec4 lzLee( vec3 u, float piso ) { float h = ${(0.5 / DIM[2]).toFixed(6)}; return textureLod( lzV, vec3( u.xy, ( clamp( u.z, h, 1. - h ) + piso ) / 3. ), 0. ); }
float lzHueco( vec3 d ) { return mix( 1., clamp( lzS.a + 2. * dot( lzS.xyz, d ), 0., 1. ), lzK ); }
vec3 lzRefleja( vec3 v, vec3 n, float ru ) {
  vec3 q = normalize( mix( reflect( - v, n ), n, ru * ru ) ); q = inverseTransformDirection( q, viewMatrix );
  vec3 a = ( lzB - lzP ) / q, b = ( lzA - lzP ) / q, m = max( a, b ); float t = min( min( m.x, m.y ), m.z ); // dónde da en la caja del cuarto
  return textureCubeUV( lzE, t > 0. ? lzP + q * t - lzC : q, ru ).rgb;
}
#endif
`;
  // El sol, como el de verdad: la sombra sale nítida pegada a lo que la hace y se va difuminando con la distancia. Ocho lecturas donde todo es sol o todo es sombra, y de 8 a 16 más, según lo difuminado, solo en el borde (5.11.1: eran menos y se veía grano).
  // d: del mapa a milímetros. El rayo (radio 3) entra por la ventana; el otro sol (radio 4), sin ella.
  const SOL = `
#ifdef USE_ENVMAP
#if NUM_SPOT_LIGHT_SHADOWS > 0
float lzSol( sampler2D m, float q, vec4 c, float cae ) {
  c.xyz /= c.w; if ( c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1. ) return 1.;
  if ( cae <= 0. ) return 0.; float a = q > 3.5 ? 800. : 500., b = q > 3.5 ? 6500. : 9500., ab = a * b, ba = b - a, z = ab / ( b - c.z * ba ), k = 1. / ( ( q > 3.5 ? .8932 : .7528 ) * z ), g = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ), s = 0., n = 0., t = min( 4., sqrt( 1. - min( 1., cae * cae ) ) / max( .05, cae ) );
  vec2 h = vec2( cos( g ), sin( g ) ); const mat2 giro = mat2( -.73737, .67549, -.67549, -.73737 ); z -= 4.;
  const mat2 quinto = mat2( .30902, .95106, -.95106, .30902 );
  // Dónde tapa: el centro, dos a los lados y cinco en el borde de lo más difuminado que puede salir. Casi todo acaba aquí: a pleno sol o a la sombra.
  for ( int i = 0; i < 8; i ++ ) { float r = i == 0 ? 0. : i < 3 ? 34. : 74., d = ab / ( b - unpackRGBAToDepth( textureLod( m, c.xy + r * k * h, 0. ) ) * ba ); if ( d < z - r * t ) { s += d; n ++; } h = i == 1 ? - h : quinto * h; }
  if ( n > 7.5 ) return 0.; if ( n < .5 ) return 1.;
  float w = clamp( ( z - s / n ) * .03, 3., 75. ), l = 0.; int nn = w < 30. ? 8 : 16; float u = w / sqrt( float( nn ) ); // textureLod y no texture2D: así Windows se salta de verdad lo que no toca
  for ( int i = 0; i < nn; i ++ ) { float r = u * sqrt( float( i ) + .5 ); l += step( z - r * t, ab / ( b - unpackRGBAToDepth( textureLod( m, c.xy + r * k * h, 0. ) ) * ba ) ); h = giro * h; }
  return l / float( nn );
}
#endif
#endif
`;
  const tapado = (k) => ` directLight.color *= mix( 1., clamp( lzS.a + 2. * dot( lzW, directLight.direction ), 0., 1. ), ${k} * lzK );`, puestos = new WeakSet();
  function viste(raiz) {
    raiz.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) {
      if (!m || !m.isMeshStandardMaterial || puestos.has(m)) continue; puestos.add(m); const antes = m.onBeforeCompile, clave = m.customProgramCacheKey.call(m);
      m.onBeforeCompile = function (s, q) {
        antes.call(this, s, q); Object.assign(s.uniforms, U); let f = s.fragmentShader.replace('void main() {', CAB + SOL + 'void main() {'); const C = T.ShaderChunk;
        // Las luces sin sombra propia (lámparas, relleno) ya no atraviesan los muebles.
        const luces = C.lights_fragment_begin.replace('IncidentLight directLight;', `lzP = cameraPosition + ( vec4( geometryPosition, 0. ) * viewMatrix ).xyz; lzN = inverseTransformDirection( geometryNormal, viewMatrix );
if ( lzK > 0. ) { vec3 u = ( lzP + lzN * 52. - lzO ) / lzD; lzS = lzLee( u, 0. ); lzS = mix( vec4( 0., 0., 0., 1. ), vec4( lzS.xyz - .5, lzS.a ), lzM ); } else lzS = vec4( 0., 0., 0., 1. );
vec3 lzW = ( viewMatrix * vec4( lzS.xyz, 0. ) ).xyz;
IncidentLight directLight;`)
          // Lo que no llega aquí (una lámpara lejos o apagada, el sol por detrás) no se calcula: sale lo mismo y cuesta bastante menos.
          .replaceAll('RE_Direct( directLight,', 'if ( directLight.color.r + directLight.color.g + directLight.color.b > 1e-5 ) RE_Direct( directLight,').replace(/\( directLight\.visible && receiveShadow \) \? (getShadow\(.*\)) : 1\.0;/g, '( directLight.visible && receiveShadow ) ? ( dot( geometryNormal, directLight.direction ) > 0. ? $1 : 0. ) : 1.0;')
          // 5.11.1: una lámpara apagada o que no llega hasta aquí se salta entera, y lo tapado se mira sin salir de la cámara (lzW). La imagen es la misma y cuesta entre un 7 y un 13 % menos.
          .replace('PointLight pointLight;', 'PointLight pointLight; vec3 lzJ;').replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `lzJ = pointLight.position - geometryPosition; if ( pointLight.color.r + pointLight.color.g + pointLight.color.b > 0. && ( pointLight.distance <= 0. || dot( lzJ, lzJ ) < pointLight.distance * pointLight.distance ) ) {
 getPointLightInfo( pointLight, geometryPosition, directLight );\n${tapado('.8')}`).replace('#pragma unroll_loop_end', '}\n#pragma unroll_loop_end') // la llave cierra el «if» dentro de su vuelta
          .replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );${tapado('.6')}`)
          .replace('#undef SPOT_LIGHT_MAP_INDEX\n', `#undef SPOT_LIGHT_MAP_INDEX\n if ( directLight.visible ) {${tapado('.7')} }\n`)
          .replace(/getShadow\( (spotShadowMap\[ i \]), .*?(vSpotLightCoord\[ i \]) \)/, '( lzK > 0. ? lzSol( $1, spotLightShadow.shadowRadius, $2, dot( geometryNormal, directLight.direction ) ) : $& )');
        const mapas = C.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', `if ( lzK > 0. ) { iblIrradiance += lzF * ( 1. + .35 * lzN.y ) * lzHueco( lzN ); vec3 u = ( lzP + lzN * 52. - lzO ) / lzD, c = lzLee( u, 1. ).rgb, d = lzLee( u, 2. ).rgb * 2. - 1.; iblIrradiance += mix( lzQ, lzT * c * c * max( 0., 1. + 2. * dot( d, lzN ) ), lzM ); } else iblIrradiance += getIBLIrradiance( geometryNormal );`)
          .replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'if ( lzR > 0. ) radiance += lzR * lzRefleja( geometryViewDir, geometryNormal, material.roughness ); else radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );\n\tradiance *= mix( 1., lzHueco( lzN ), .7 );');
        s.fragmentShader = f.replace('#include <lights_fragment_begin>', luces).replace('#include <lights_fragment_maps>', mapas);
      };
      m.customProgramCacheKey = () => 'luz|' + clave; m.needsUpdate = true;
    } });
  }

  // ---------- Qué hay en el cuarto ----------
  // De cada modelo, una nube de puntos en su superficie y de qué material es cada uno; se hace una vez y luego solo se coloca. El color se mira en cada cálculo: la madera o el acabado pueden cambiar.
  // Las varillas y ranuras repetidas (InstancedMesh) no cuentan: son de 2 a 5 mm y en cubitos de 4 cm taparían como una tabla.
  const mini = document.createElement('canvas'); mini.width = mini.height = 1; const mx = mini.getContext('2d', { willReadFrequently: true }), medias = new WeakMap(), lin = (v) => Math.pow(v / 255, 2.2);
  function media(t) { if (!t || !t.image) return [1, 1, 1]; let c = medias.get(t.image); if (!c) { c = [0.5, 0.5, 0.5]; try { mx.clearRect(0, 0, 1, 1); mx.drawImage(t.image, 0, 0, 1, 1); const d = mx.getImageData(0, 0, 1, 1).data; c = [lin(d[0]), lin(d[1]), lin(d[2])]; } catch (e) { /* sin color */ } medias.set(t.image, c); } return c; }
  const color = (m) => { const a = media(m.map), k = 1 - 0.6 * (m.metalness || 0); return [m.color.r * a[0] * k, m.color.g * a[1] * k, m.color.b * a[2] * k]; };
  const nubes = new WeakMap(), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), D = new T.Vector3(), M = new T.Matrix4(), cede = async () => { do await new Promise((ok) => setTimeout(ok, api.quieta ? 60 : 0)); while (api.quieta); }; let ini = 0; // api.quieta: hay una animación en marcha y el cálculo espera
  async function nube(raiz) {
    let n = nubes.get(raiz); if (n) return n; const p = [], c = [], tonos = [], vistos = new Set(); raiz.updateWorldMatrix(true, true); const inv = new T.Matrix4().copy(raiz.matrixWorld).invert(), esc = raiz.getWorldScale(new T.Vector3()).x || 1, paso = 26 / esc; const l = [];
    raiz.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry && o.geometry.attributes.position && o.castShadow) l.push(o); });
    for (const o of l) {
      const ms = [].concat(o.material), g = o.geometry, pos = g.attributes.position, ix = g.index, tot = ix ? ix.count : pos.count; M.multiplyMatrices(inv, o.matrixWorld); const gr = Array.isArray(o.material) && g.groups.length ? g.groups : [{ start: 0, count: tot, materialIndex: 0 }], lee = (i, q) => { const k = ix ? ix.getX(i) : i; if (o.isSkinnedMesh) { q.fromBufferAttribute(pos, k); o.applyBoneTransform(k, q); } else q.fromBufferAttribute(pos, k); return q.applyMatrix4(M); };
      for (const q of gr) {
        const m = ms[q.materialIndex] || ms[0]; if (!m || !m.color || m.visible === false || (m.transparent && (m.opacity < 0.9 || m.blending !== T.NormalBlending)) || m.isShaderMaterial) continue; const k = tonos.push([o, q.materialIndex || 0]) - 1, fin = Math.min(tot, q.start + q.count);
        const mete = (v) => { const h = Math.round(v.x / paso) + ',' + Math.round(v.y / paso) + ',' + Math.round(v.z / paso); if (vistos.has(h)) return; vistos.add(h); p.push(v.x, v.y, v.z); c.push(k); };
        for (let i = q.start; i + 2 < fin; i += 3) {
          if (!((i - q.start) % 1500) && performance.now() - ini > 4) { await cede(); ini = performance.now(); M.multiplyMatrices(inv, o.matrixWorld); } lee(i, A); lee(i + 1, B); lee(i + 2, C); const e = Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)), s = Math.min(160, Math.ceil(e / paso)); if (s <= 1) { mete(A); continue; }
          for (let a = 0; a <= s; a++) for (let b = 0; b <= s - a; b++) mete(D.set(0, 0, 0).addScaledVector(A, a / s).addScaledVector(B, b / s).addScaledVector(C, 1 - (a + b) / s));
        }
      }
    }
    n = { p: new Float32Array(p), c: new Uint16Array(c), tonos }; nubes.set(raiz, n); return n;
  }

  // ---------- Calcular ----------
  let hilo = null, pide = 0, hechoN = 0, sello = '', espera = 0, cubo = null, pmrem = null, cara = -1, sube = 0, meta = null, tercia = false, fallos = 0; const api = { ms: 0 };
  const falla = (e, s) => { console.warn('Luz del setup:', e); tercia = false; sello = ++fallos < 3 ? '' : s; }; // se reintenta, pero no sin fin
  const quien = () => X.cosas.filter((c) => c.g && c.M && c.g.visible && !c.agarrada && !c.M.hueco);
  const firma = () => JSON.stringify([C4.est, ...[C4.piezas.pared, C4.piezas.suelo, C4.piezas.ma].map((m) => +!!(m.map && !m.map.image)), X.t && X.t.id, Math.round(C4.V.cen * 12), Math.round(C4.V.rayo), C4.V.cielo.toArray().map((x) => Math.round(x * 8)), ...X.cosas.map((c) => (c.agarrada ? 0 : [c.id, c.k, c.v, Math.round(c.x / 4), Math.round(c.y / 4), Math.round(c.z / 4), c.s, c.e, +(+c.r).toFixed(2), !!c.M, c.g && c.g.visible]))]);
  const rgb = (c) => [c.r, c.g, c.b];
  async function calcula(s) {
    const mio = ++pide, t0 = performance.now(); tercia = true; ini = performance.now();
    try {
      const l = [C4.mueble, X.t && X.t.R, ...quien().map((c) => c.M.o)].filter(Boolean), nb = []; for (const o of l) { nb.push([o, await nube(o)]); if (mio !== pide) return; }
      let n = 0; for (const [, q] of nb) n += q.p.length; const pts = new Float32Array(n), cols = new Uint8Array(n); let k = 0; for (const [o, q] of nb) { o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; const tn = q.tonos.map(([o2, j]) => { const ms = [].concat(o2.material); return color(ms[j] || ms[0]).map((x) => Math.min(255, Math.round(x * 255))); }); for (let i = 0; i < q.c.length; i++) cols.set(tn[q.c[i]], k + i * 3); for (let i = 0; i < q.p.length; i += 3) { const x = q.p[i], y = q.p[i + 1], z = q.p[i + 2]; pts[k++] = e[0] * x + e[4] * y + e[8] * z + e[12]; pts[k++] = e[1] * x + e[5] * y + e[9] * z + e[13]; pts[k++] = e[2] * x + e[6] * y + e[10] * z + e[14]; } }
      const luces = [], fz = new Map(C4.fuerzas(1)); for (const q of [...C4.luces, ...X.luces]) {
        const fu = fz.has(q) ? fz.get(q) : q.intensity; const hn = C4.horno.includes(q); if (!(fu > 0) || !(q.visible || (hn && (q === C4.horno[0] || C4.hueco)))) continue; const o = { f: fu, c: rgb(q.color), sombra: true }; if (q.isDirectionalLight) { o.dir = q.position.clone().sub(q.target.position).normalize().toArray(); } else { o.p = q.position.toArray(); o.cae = q.decay; o.lejos = q.distance; if (q.isSpotLight) { o.cono = Math.cos(q.angle); o.eje = q.target.position.clone().sub(q.position).normalize().toArray(); if (q === C4.sol) o.f *= 0.5; else if (!hn) o.hueco = true; } } if (hn) { o.horno = true; if (q === C4.horno[1]) { const w = C4.hueco, x = C4.lados[w.s < 0 ? 0 : 1] - w.s * 30; o.area = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) o.area.push([x, w.y0 + (w.y1 - w.y0) * (j + 0.5) / 3, w.z0 + (w.z1 - w.z0) * (i + 0.5) / 4]); } } luces.push(o);
      }
      const P = C4.piezas, w = C4.hueco, lim = [C4.lados[0], C4.lados[1], SUELO, ZT], al = P.alf.visible ? { x0: P.alf.position.x - 1150, x1: P.alf.position.x + 1150, z0: P.alf.position.z - 750, z1: P.alf.position.z + 750, c: color(P.ma) } : null, a = sc.environmentIntensity * 1.9;
      if (!hilo) { hilo = new Worker(new URL('./luz-hilo.js', import.meta.url)); hilo.onmessage = ({ data }) => llega(data); hilo.onerror = (e) => { hilo.terminate(); hilo = null; falla(e.message, sello); }; }
      const dim = dims(C4.est.techo); hilo.postMessage({ n: mio, dim, techo: techoAlto('liso'), org: ORG, lado: LD, pts, cols, luces, amb: [a, a, a], caja: { lim, pared: color(P.pared), suelo: color(P.suelo), alfombra: al, hueco: w } }, [pts.buffer, cols.buffer]); hechoN = mio; api.prepara = Math.round(performance.now() - t0); sello = s;
    } catch (e) { falla(e, s); }
  }
  function llega(d) {
    tercia = false; if (d.n !== pide) return; fallos = 0; api.ms = d.ms; const v = U.lzV.value; if (v !== nada && v.image.height === d.dim[1]) { v.image.data = d.s; v.needsUpdate = true; } else { U.lzV.value = textura(d.s, d.dim[0], d.dim[1], d.dim[2] * 3); U.lzD.value.set(...d.dim).multiplyScalar(LD); if (v !== nada) v.dispose(); } U.lzT.value = d.tope; cara = 0; api.nueva = true;
  }
  // El reflejo: seis fotos desde el centro, una por fotograma. Solo ahí hay techo y pared de detrás, que en el cuarto no se dibujan.
  let tapa = null, plano = null, limpia = null; const centro = new T.Vector3(CX, 420, 620), FRENTE = 3300, TECHO = 2050;
  function caras() {
    if (!cubo) {
      cubo = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: false, depthBuffer: false }); plano = new T.WebGLRenderTarget(256, 256, { type: T.HalfFloatType, generateMipmaps: false });
      // Cada cara pasa por un filtro: un solo punto mal calculado (o deslumbrante) mancharía el reflejo entero.
      limpia = new T.Scene(); limpia.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: plano.texture } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { vec3 c = texture2D( t, u ).rgb; if ( any( isnan( c ) ) || any( isinf( c ) ) ) c = vec3( 0. ); gl_FragColor = vec4( clamp( c, 0., 24. ), 1. ); }' }))); limpia.children[0].frustumCulled = false; pmrem = new T.PMREMGenerator(r); api.cam = new T.CubeCamera(40, 12000, cubo); api.cam.position.copy(centro); api.cam.updateMatrixWorld(true); api.cam.coordinateSystem = r.coordinateSystem; api.cam.updateCoordinateSystem(); api.cam.updateMatrixWorld(true);
      tapa = new T.Group(); const m = new T.MeshBasicMaterial({ side: T.DoubleSide }), luz = new T.MeshBasicMaterial({ side: T.DoubleSide }), pl = (w, h, x, y, z, rx, q = m) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), q); o.position.set(x, y, z); o.rotation.x = rx; tapa.add(o); }; pl(9000, 9000, CX, TECHO, 1500, Math.PI / 2); pl(9000, 6000, CX, 1500, FRENTE, 0); pl(1500, 500, CX - 700, TECHO - 20, 900, Math.PI / 2, luz); pl(1500, 500, CX + 1300, TECHO - 20, 900, Math.PI / 2, luz); tapa.userData = { m, luz }; tapa.visible = false; mundo.add(tapa);
    }
    const P = C4.piezas, q = color(P.pared), e = 0.25 * (C4.V.cen + sc.environmentIntensity * 2 + C4.V.claridad / 9000); tapa.userData.m.color.setRGB(q[0] * e + 0.01, q[1] * e + 0.01, q[2] * e + 0.01); tapa.userData.luz.color.copy(C4.cenital.color).multiplyScalar(0.25 + 7 * sc.environmentIntensity);
    const ocultas = []; if (api.oculta) for (const o of api.oculta()) if (o.visible) { o.visible = false; ocultas.push(o); } tapa.visible = true; const tch = C4.techo.G; tch.visible = false; /* el reflejo tiene el suyo */ const x = r.autoClear, l = api.cam.children[cara], rk = U.lzR.value, mas = X.cosas.map((c) => c.M && c.M.fuerte && c.M.fuerte(1.9)), tl = api.tele, ti = tl ? tl.intensity : 0; if (tl) tl.intensity = 0; /* 5.19.0: la luz de la tele cambia sin parar; en el reflejo, que es fijo, no va */
    try { U.lzR.value = 0; r.autoClear = true; r.shadowMap.needsUpdate = true; l.updateMatrixWorld(true); RelicarioNitidez.crudo(T, r, plano, () => r.render(sc, l)); r.setRenderTarget(cubo, cara); r.render(limpia, l); } finally { r.setRenderTarget(null); r.autoClear = x; tapa.visible = false; tch.visible = true; U.lzR.value = rk; for (const o of ocultas) o.visible = true; for (const f of mas) if (f) f(); if (tl) tl.intensity = ti; }
    if (++cara < 6) return; cara = -1; const v = meta; meta = pmrem.fromCubemap(cubo.texture, v || undefined); U.lzE.value = meta.texture; U.lzA.value.set(C4.lados[0], SUELO, ZT + 200); U.lzB.value.set(C4.lados[1], TECHO, FRENTE); U.lzC.value.copy(centro); if (!sube) { sube = 1e-3; U.lzR.value = 1e-3; }
  }
  // Encendida, las luces de relleno van dentro del cálculo y dejan de costar en cada punto. Apagada en Ajustes, todo como antes de la 5.11.0.
  let dentro = false, si = null; const modo = () => { const v = api.quiere ? !!api.quiere() : true; if (v === si) return false; si = v; C4.V.horno = v; C4.V.suave = +v; U.lzK.value = +(v && dentro); U.lzR.value = v && dentro ? sube : 0; C4.luz(); return true; }; modo(); const llano = () => { const s = sc.environmentIntensity * 3.6 + 0.38, o = [0, 0, 0], V = C4.V, w = C4.hueco; for (const [l, f] of C4.fuerzas(1)) { const k = l === C4.horno[1] ? (w ? f / 9000 * 0.5 : 0) : C4.horno.includes(l) && (w || l === C4.horno[0]) ? f * 0.3 : 0; o[0] += l.color.r * k; o[1] += l.color.g * k; o[2] += l.color.b * k; } U.lzF.value.setScalar(s); U.lzQ.value.fromArray(o); return V; };
  // Cada fotograma con el cuarto a la vista. Devuelve true si la luz ha cambiado y hay que repetir la foto fina.
  api.paso = (dt, calma = true) => {
    api.quieta = !calma; if (modo()) return true; if (!si) return false; if (dentro) llano(); if (!calma) return false;
    if (!tercia && cara < 0 && (espera += dt) > 0.25) { espera = 0; const s = firma(); if (s !== sello && X.cosas.every((c) => c.M || c.mal || c.fuera)) calcula(s); } // espera: no mirarlo en cada fotograma
    if (cara >= 0) { caras(); return cara < 0; }
    if (sube > 0 && sube < 1) { sube = Math.min(1, sube + dt / 0.7); U.lzM.value = U.lzR.value = sube; return true; } return false;
  };
  // Lo mismo, pero antes de enseñar el cuarto: así, al entrar, la luz ya está. sigue(): si aún se puede.
  api.adelanta = async (sigue) => { const t = performance.now(); modo(); while (si && !api.lista && performance.now() - t < 20000 && sigue()) { api.paso(0.3); if (sube > 0) sube = 1; await new Promise((ok) => setTimeout(ok, 40)); } if (sube >= 1) U.lzM.value = U.lzR.value = 1; if (!dentro) U.lzR.value = 0; };
  api.fuera = () => { dentro = false; U.lzK.value = U.lzR.value = 0; }; api.dentro = () => { dentro = true; modo(); llano(); U.lzK.value = +si; U.lzR.value = si ? sube : 0; };
  return Object.defineProperties(Object.assign(api, { viste, U, firma }), { lista: { get: () => sube >= 1 && !tercia && cara < 0 }, sello: { get: () => sello } });
}
