// relicario 3.14.0 — El manual en la mano: con la caja abierta en la estantería (estanteria3d.js), el manual sale de su sitio (de la
// tapa en las de plástico, de dentro en las de cartón), viene hacia ti y se pasan sus páginas como en un librito.
//
//  · Es el mismo manual de la pestaña «Manual» de la ficha: PDF de ScreenScraper o imágenes de tu biblioteca.
//  · Muchos escaneos traen las páginas de dos en dos, y algunos la portada sola o con media hoja en negro: «reparte» los deja en
//    páginas sueltas y en orden. Si alguna vez se equivoca, X lo cambia y se recuerda para ese juego (usuario/manuales3d.json).
//  · Solo se dibujan las páginas de alrededor; al acercarte, las dos que miras se repiten con más nitidez.
//
// Medidas del librito: 170 de alto, sea cual sea el de verdad; el tamaño real solo cuenta mientras está en la caja.
(() => {
  const B = window.Boxshelf, api = window.boxshelf || {};
  if (!B) return;
  const ALTO = 170, LB = () => window.RelicarioLibrito; // el papel y cómo se pasan las hojas: librito.js
  const quieto = () => document.documentElement.classList.contains('reduce-motion');
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const suave = (x) => { x = lim(x, 0, 1); return x * x * (3 - 2 * x); };

  // ---------- El archivo ----------
  async function documento(g) {
    const { deImagenes, dePdf } = LB();
    return g.manualPages.length ? deImagenes(g.manualPages.length, async (i) => (await fetch(g.manualPages[i])).blob()) : dePdf(await B.pdf(g.manualUrl));
  }

  // ---------- El librito ----------
  let P = null; // el preparado: { g, doc, caras, asp, F (sus páginas dibujadas), … }
  let S = null; // el que está fuera de la caja
  let ajustes = null;
  const tiene = (g) => !!(g && ((g.manualPages && g.manualPages.length) || g.manualUrl));
  const clave = (g) => g.id + '|' + (g.manualUrl || g.manualPages[0]);
  const vale = (p) => p === P && !p.muerto;

  function prepara(V, f, g) {
    if (!tiene(g)) return Promise.resolve(null);
    if (P && P.clave === clave(g) && !P.fallo) return P.listo;
    olvida(); const p = (P = { g, V, clave: clave(g) });
    p.listo = (async () => {
      try {
        if (!ajustes) ajustes = (await B.store.get('manuales3d').catch(() => null)) || {};
        p.alto = altoDe(V); p.doc = LB().conUltima(await documento(g)); Object.assign(p, await LB().reparte(p.doc, g.platform, ajustes[g.id], p.alto));
        if (!vale(p)) return null;
        p.F = LB().fuente(V.T, V.r, p); await p.F.dibuja(0, p.alto); return vale(p) ? p : null;
      } catch (e) { console.error('Manual:', e); p.fallo = true; return null; }
    })();
    return p.listo;
  }
  function olvida() { if (!P) return; P.muerto = true; if (P.F) P.F.tira(); P = null; }
  const altoDe = (V) => lim(Math.round(V.r.getDrawingBufferSize(new V.T.Vector2()).y * 0.95), 700, 1600);

  // ---------- Sacarlo y guardarlo ----------
  // de: { malla, mas } (el que ya se ve en la tapa: se esconde mientras está fuera) o { caja, W, H, D, land } (la de cartón: sale de dentro).
  async function saca(V, f, g, de, pantalla, alSalir) {
    if (S) return true; const espera = { V, g, f, fase: 'espera', pantalla }; S = espera;
    const avisa = setTimeout(() => { if (S === espera) B.toast('Abriendo el manual…'); }, 700), p = await prepara(V, f, g); clearTimeout(avisa);
    if (S !== espera) return true; if (!p || !p.caras.length) { S = null; B.hints(); return false; }
    const { T } = V; while (p.F.sube());
    const raiz = new T.Group(), libro = LB().cuerpo(T, p, p.F), { pw } = libro; raiz.add(libro.g);
    const velo = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0x040507, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false })); velo.renderOrder = 60; velo.frustumCulled = false;
    V.sc.add(raiz, velo);
    const s = (S = { V, g, f, p, de, pantalla, alSalir, raiz, libro, velo, pw, L: libro.L, get pos() { return libro.pos; }, k: 0, dir: 1, fase: 'sale', z: 0, tz: 0, px: 0, py: 0, tx: 0, ty: 0, gx: 0, gy: 0,
      A: new T.Vector3(), Z: new T.Vector3(), qa: new T.Quaternion(), qz: new T.Quaternion(), e: new T.Euler(), v: new T.Vector3() });
    if (!de.malla) { const r = de.land && p.asp < 1, an = (r ? de.H : de.W) - 8, al = (r ? de.W : de.H) - 8; s.rollo = r ? -Math.PI / 2 : 0; s.real = Math.min(al, an / p.asp); } else s.real = de.real(p.asp);
    if (de.malla) for (const m of [de.malla, ...(de.mas || [])]) m.visible = false;
    pantalla.classList.add('e3-leyendo'); let n = pantalla.querySelector('.m3-n'); if (!n) { n = document.createElement('p'); n.className = 'm3-n'; pantalla.appendChild(n); } s.n = n; cuenta(); B.play('papel'); B.hints(); return true;
  }
  function guarda() {
    if (!S || S.fase !== 'lee') return; const s = S; s.fase = 'cierra'; if (s.pos) pasa(-s.pos, true); else B.play('papel'); B.hints();
  }
  function fin() {
    const s = S; if (!s) return; S = null; if (s.fase === 'espera') return;
    s.V.sc.remove(s.raiz, s.velo); s.libro.tira(); s.velo.geometry.dispose(); s.velo.material.dispose();
    if (s.de.malla) for (const m of [s.de.malla, ...(s.de.mas || [])]) m.visible = true;
    s.pantalla.classList.remove('e3-leyendo', 'e3-cerca'); if (s.alSalir) s.alSalir(); B.hints();
  }
  function corta() { fin(); olvida(); }

  // ---------- Pasar páginas ----------
  function pasa(d, todo) { if (!S || !d || !S.libro.pasa(d, todo)) return false; B.play('papel'); cuenta(); B.hints(); return true; }
  function cuenta() {
    const s = S; if (!s || !s.n) return; const t = s.p.caras.length, a = 2 * s.pos, l = [a, a + 1].filter((x) => x > 0 && x <= t);
    s.n.textContent = s.pos === 0 ? 'Portada' : s.pos === s.L ? 'Contraportada' : `Páginas ${l.join(' y ')} de ${t}`;
  }

  // Un fotograma: lo llama la estantería cuando ya ha colocado sus cajas y su cámara.
  function paso(dt) {
    const s = S; if (!s || s.fase === 'espera') return; const { V, p, pw } = s, cam = V.cam, ya = quieto(), kk = ya ? 1 : 1 - Math.exp(-dt * 9);
    if (!p.F.sube()) p.F.pide(s.pos, s.tz > 0 ? Math.min(2600, p.alto * 1.9) : 0, s.libro.vuelos);
    s.libro.paso(dt, ya); const v = s.libro.vuelos;
    // De la caja a tus manos.
    if (s.fase === 'cierra' && (!v.length || v[0].q < 0.4)) { s.fase = 'vuelve'; s.dir = -1; }
    s.k = ya ? (s.dir > 0 ? 1 : 0) : lim(s.k + (dt * s.dir) / 1.15, 0, 1); if (s.fase === 'sale' && s.k >= 1) { s.fase = 'lee'; B.hints(); }
    const c = s.de.malla || s.de.caja, k1 = suave(s.k / 0.34), k2 = suave((s.k - 0.24) / 0.76); c.updateWorldMatrix(true, false);
    if (s.de.malla) s.v.set(-5 * k1, 0, 24 * k1); else if (s.de.land) s.v.set(s.de.W * 0.95 * k1, 0, 0); else s.v.set(0, s.de.H * 0.95 * k1, 0);
    c.matrixWorld.decompose(s.A, s.qa, s.Z); s.A.copy(s.v.applyMatrix4(c.matrixWorld)); const esc = (s.de.malla ? c.parent.getWorldScale(s.Z) : s.Z).x; if (s.rollo) s.qa.multiply(s.qz.setFromEuler(s.e.set(0, 0, s.rollo)));
    if (s.f.gu && s.de.land) s.f.gu.position.z -= 110 * suave(s.k / 0.3); // el cartucho se echa atrás: el manual sale por delante
    // Dónde se lee: que quepa abierto entre el borde de arriba y las ayudas de abajo.
    const H = s.pantalla.clientHeight || 720, bajo = (94 + 2 * lim(0.009 * window.innerWidth, 12, 28)) / H, alto = 1 - bajo - 0.035, tan = Math.tan((cam.fov * Math.PI) / 360), vis = Math.max(ALTO / alto, (2 * pw) / (0.93 * cam.aspect));
    const st = window.Input && Input.rightStick ? Input.rightStick() : { x: 0, y: 0 }, max = lim((0.94 * vis * cam.aspect) / pw, 1, 2);
    if (s.tz) { s.tx = lim(s.tx + st.x * dt * 220, -1.02 * pw, 1.02 * pw); s.ty = lim(s.ty - st.y * dt * 190, -ALTO * 0.3, ALTO * 0.3); if (s.pos === 0) s.tx = lim(s.tx, pw * 0.2, pw * 0.8); if (s.pos === s.L) s.tx = lim(s.tx, -pw * 0.8, -pw * 0.2); } else if (!s.arrastra) { s.gx = lerp(s.gx, st.x * 0.5, kk); s.gy = lerp(s.gy, st.y * 0.4, kk); }
    s.z += (s.tz - s.z) * kk; s.px += (s.tx - s.px) * kk; s.py += (s.ty - s.py) * kk;
    const lupa = lerp(1, max, s.z), cabe = Math.min(1, (900 * tan) / vis), dist = (cabe * vis) / lupa / 2 / tan, cy = ((bajo - 0.035) / 2) * (vis / lupa) * cabe; // muy ancho: más pequeño, no más lejos, que se metería en la caja
    s.v.set(-(s.px + s.libro.off) * s.z * cabe, cy - s.py * s.z * cabe, -dist).applyQuaternion(cam.quaternion).add(cam.position);
    s.qz.setFromEuler(s.e.set(lerp(-0.1, -0.03, s.z) + s.gy * (1 - s.z), s.gx * (1 - s.z), 0)).premultiply(cam.quaternion);
    s.raiz.position.copy(s.A).lerp(s.v, k2); s.raiz.quaternion.copy(s.qa).slerp(s.qz, k2); s.raiz.scale.setScalar(lerp((s.real / ALTO) * esc, cabe, k2)); // «esc»: las cajas más altas que la balda se ven a escala, y el manual también
    const br = lerp(0.72, 1, k2); for (const x of s.libro.materiales()) x.color.setScalar(br);
    // La sombra que apaga lo de detrás.
    const dv = 1200; s.velo.material.opacity = 0.7 * k2; s.velo.quaternion.copy(cam.quaternion); s.velo.position.set(0, 0, -dv).applyQuaternion(cam.quaternion).add(cam.position); s.velo.scale.set(2.4 * dv * tan * cam.aspect, 2.4 * dv * tan, 1);
    if (s.fase === 'vuelve' && s.k <= 0) fin();
  }

  // ---------- Mando, teclado y ratón ----------
  function lupa(lado) {
    const s = S; if (s.tz) { s.tz = 0; } else { s.tz = 1; s.gx = s.gy = 0; mira(lado || (s.pos === 0 ? 1 : -1), 1); s.px = s.tx; s.py = s.ty; }
    s.pantalla.classList.toggle('e3-cerca', !!s.tz); B.play(s.tz ? 'accept' : 'back'); B.hints();
  }
  const mira = (lado, arriba) => { const s = S; s.tx = (lado * s.pw) / 2; s.ty = arriba * ALTO * 0.26; };
  // De cerca se lee en orden: página de la izquierda, la de la derecha y a la hoja siguiente.
  function lee(d) {
    const s = S; if (!s.tz) return pasa(d); const izq = s.tx < 0;
    if (d > 0 && izq && s.pos < s.L) { mira(1, 1); B.play('move'); return true; } if (d < 0 && !izq && s.pos > 0) { mira(-1, 1); B.play('move'); return true; }
    if (!pasa(d)) return false; mira(s.pos === 0 ? 1 : s.pos === s.L ? -1 : d > 0 ? -1 : 1, 1); return true;
  }
  async function cambia() { // páginas de dos en dos ↔ sueltas
    const s = S, p = s.p; if (!p.cabe || s.cambiando) return; s.cambiando = true; const { V, f, g, de, pantalla, alSalir } = s;
    ajustes[g.id] = p.dobles ? 'simple' : 'doble'; B.store.set('manuales3d', ajustes).catch(() => null); olvida(); await prepara(V, f, g);
    if (S !== s) return; s.alSalir = null; fin(); if (await saca(V, f, g, de, pantalla, alSalir)) { if (S && S.p) { S.k = 1; S.fase = 'lee'; B.hints(); } } else if (alSalir) alSalir();
  }
  function accion(a) {
    const s = S; if (!s) return false; if (['menu', 'profile', 'mute', 'song', 'music', 'musicHold'].includes(a)) return false;
    if (s.fase === 'espera') { if (a === 'back') { fin(); s.pantalla.classList.remove('e3-leyendo'); } return true; } if (s.fase === 'cierra' || s.fase === 'vuelve') return true;
    if (a === 'right' || a === 'next') lee(1); else if (a === 'left' || a === 'prev') lee(-1);
    else if (a === 'pageNext' || a === 'pagePrev') { const d = a === 'pageNext' ? 5 : -5; if (pasa(d) && s.tz) mira(s.pos === 0 ? 1 : -1, 1); }
    else if (a === 'up' || a === 'down') { if (s.tz) s.ty = lim(s.ty + (a === 'up' ? 1 : -1) * ALTO * 0.13, -ALTO * 0.3, ALTO * 0.3); }
    else if (a === 'accept') { if (s.fase === 'lee') lupa(); } else if (a === 'mark') { if (s.fase === 'lee') cambia(); } else if (a === 'back') { if (s.tz) lupa(); else if (s.fase === 'lee') guarda(); else { s.fase = 'vuelve'; s.dir = -1; } }
    return true;
  }
  function hints() {
    const s = S; if (!s || s.fase !== 'lee') return []; const pg = [['◀ ▶', s.tz ? 'Página' : 'Pasar página']];
    return s.tz ? [...pg, ['▲ ▼', 'Mover'], ['B', 'Alejar']] : [...pg, ['LT RT', 'Saltar'], ['A', 'Acercar'], ...(s.p.cabe ? [['X', s.p.dobles ? 'Juntar páginas' : 'Separar páginas']] : []), ['B', 'Guardarlo']];
  }
  // x, y: 0-1 en la pantalla · dx, dy: lo arrastrado, en px.
  const raton = {
    clic(x) { if (S && S.fase === 'lee') { if (S.tz) lupa(); else lee(x > 0.5 ? 1 : -1); } },
    arrastra(dx, dy) { const s = S; if (!s || s.fase !== 'lee') return; if (s.tz) { s.tx = lim(s.tx - dx * 0.16, -1.02 * s.pw, 1.02 * s.pw); s.ty = lim(s.ty + dy * 0.16, -ALTO * 0.3, ALTO * 0.3); } else { s.arrastra = true; s.gx = lim(s.gx + dx * 0.004, -0.7, 0.7); s.gy = lim(s.gy + dy * 0.004, -0.5, 0.5); } },
    suelta() { if (S) S.arrastra = false; },
    rueda(d) { const s = S; if (!s || s.fase !== 'lee') return; if (s.tz) s.ty = lim(s.ty - Math.sign(d) * ALTO * 0.1, -ALTO * 0.3, ALTO * 0.3); else lee(d > 0 ? 1 : -1); },
  };

  // ---------- Buscarlo en ScreenScraper, si no lo tienes ----------
  const sin = new Set(); let claves = false, buscando = null;
  const mirar = () => { if (api.ssReady) api.ssReady().then((v) => { claves = !!v; }).catch(() => null); };
  async function busca(g) {
    if (buscando) return false; buscando = g.id; B.toast('Buscando el manual en ScreenScraper…');
    const r = await api.ssManual({ id: g.id, title: g.title, platform: g.platform, ssId: g.ssId }).catch((e) => ({ ok: false, error: e.message })); buscando = null;
    if (!r.ok) { sin.add(g.id); B.toast(r.error || 'No hay manual de este juego'); return false; } g.manualUrl = r.url; return true;
  }
  setTimeout(mirar, 3000);

  window.RelicarioManual = { tiene, prepara, saca, paso, accion, hints, raton, corta, mirar, busca,
    puedeBuscar: (g) => !!(claves && api.ssManual && g && g.platform !== 'steam' && !tiene(g) && !sin.has(g.id)),
    imagen: (g) => (P && P.F && P.clave === clave(g) && P.F.imagen(0)) || null, get activo() { return !!S; }, _test: { get S() { return S; }, get P() { return P; } } };
})();
