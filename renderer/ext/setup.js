// relicario 3.8.0 — «Tu setup»: decora el rincón donde metes el juego en la consola. Aquí está el enlace con lo demás: cuándo sale,
// dónde se guarda (config.setup) y los botones. El cuarto, las cosas y cómo se mueven están en renderer/setup/, que solo se carga al usarlo.
//  · Mientras no lo decores, «Meter en la consola» se ve como siempre.
//  · Ajustes → Pantalla y tema → «Tu setup»: con «No» vuelve el rincón de siempre, sin borrar lo que hayas puesto.
(() => {
  const B = window.Boxshelf, api = window.boxshelf; if (!B) return;
  const ui = () => (B.config && B.config.ui) || {}, hay = () => !!(B.config && B.config.setup), activo = () => hay() && ui().setup !== false;
  const guarda = (d) => { B.config.setup = d; if (api && api.saveConfig) api.saveConfig(B.config); };
  let Y = null, montando = null, H = null, abierto = false, alSalir = null, irA = null;
  // Monta el cuarto una vez, dentro de la escena de meter-consola.js.
  function monta(h, V, { suena }) {
    if (montando) return montando; H = h;
    return (montando = (async () => {
      const base = new URL('setup/', document.baseURI).href, [C, D] = await Promise.all([import(base + 'cuarto.js'), import(base + 'deco.js')]); const { RelicarioSobres: S, RelicarioVitrina: W, RelicarioTusJuegos: J } = window;
      await Promise.all([S && S.ready(), W && W.lista(), J && J.load()].map((p) => Promise.resolve(p).catch(() => null)));
      const nuevo = new V.T.Group(); nuevo.visible = false; h.mundo.add(nuevo); const C4 = C.cuarto(h.sc, nuevo); for (const l of C4.luces) l.visible = false; await C.listas();
      const X = await D.decora({ B, sc: h.sc, mundo: nuevo, r: V.r, cam: h.cam, tv: h.tubo, C4, guardaEn: (d) => guarda(d), avisa: (t) => B.toast(t), sale: () => { abierto = false; const f = alSalir; alSalir = null; f && f(); }, estante: () => { const f = irA; if (!abierto || !f) return; corta(); f(); }, // 3.12.0: Start, a por un juego a la estantería
        suena: (n) => { if (n === 'paso') B.play('move'); else suena({ sube: 'toca', posa: 'posa', clic: 'clic', encaja: 'encaja', abre: 'vuela', aguja: 'aguja' }[n] || 'clic'); } });
      const d = B.config.setup || { c: { luz: 'dia', pared: 'gris', mueble: 'nogal', tira: 'no' }, l: [] }; X.cargando = true; await X.pone(d); X.cargando = false; X.mide();
      Y = { X, C4, nuevo, luces: [...C4.luces, ...X.luces] }; viste(false); return Y; // escondido hasta que toque: puede acabar cuando ya se ha entrado con el rincón de siempre
    })().catch((e) => { montando = null; throw e; }));
  }
  // Pone el rincón de siempre o el tuyo. Se llama antes de preparar la gráfica, para que cambiar de luces no dé tirones a la vista.
  function viste(si, plana) {
    if (!Y) return; Y.nuevo.visible = si; for (const o of H.fijo) o.visible = !si; for (const l of Y.luces) l.visible = si; for (const l of [H.lamp, H.pie, H.frio]) l.visible = !si; H.tubo.cristal.envMapIntensity = si ? 0.3 : 1; if (si) { Y.C4.pon({}); Y.X.tele(!!plana); } else H.sc.environmentIntensity = 0.2; H.setup = si ? Y : null;
  }
  const refresca = () => (Y ? Promise.resolve(window.RelicarioVitrina && window.RelicarioVitrina.lista()).then(() => Y.X.refresca()) : null);

  // ---------- Decorando ----------
  const ACC = { left: 'izq', right: 'der', up: 'arr', down: 'aba', accept: 'ok', back: 'no', mark: 'x', music: 'y', prev: 'lb', next: 'rb', pagePrev: 'lt', pageNext: 'rt', menu: 'st' }, ejes = [0, 0], tec = {};
  function abre(host, fin, ir) { if (!Y) return; irA = ir; if (!Y.escucha) Y.escucha = new WeakSet(); if (!Y.escucha.has(host)) { Y.escucha.add(host); Y.X.escucha(host); } else host.append(Y.X.ui); abierto = true; alSalir = fin; for (const k in tec) delete tec[k]; Y.X.disp = 'mando'; Y.X.entra(!hay()); if (!hay()) guarda({ v: 1, c: { ...Y.C4.est }, l: [] }); }
  function accion(a) {
    const X = Y.X; if (a === 'left' || a === 'right' || a === 'up' || a === 'down') { if (X.modo === 'mano') { X.disp = 'mando'; return true; } X.disp = 'mando'; }
    if (ACC[a]) { X.accion(ACC[a]); if (abierto) B.hints(); } return true;
  }
  function corta() { if (!abierto) return; Y.X.corta(); abierto = false; alSalir = null; }
  // Teclas que solo valen aquí: X, Y, Supr, + y −, y Ctrl+Z. Las flechas mantenidas mueven lo que llevas.
  const TEC = { x: 'x', y: 'y', Delete: 'y', '+': 'rt', '=': 'rt', '-': 'lt' }, FL = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' };
  addEventListener('keydown', (e) => {
    if (!abierto) return; if (FL[e.key]) tec[FL[e.key]] = 1; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, z = k === 'z' && (e.ctrlKey || e.metaKey); if (!z && (e.ctrlKey || e.metaKey || e.altKey || !TEC[k])) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat && !/^[lr]t$/.test(TEC[k] || '')) return; Y.X.disp = 'mando'; Y.X.accion(z ? 'deshaz' : TEC[k]); B.hints();
  }, true);
  addEventListener('keyup', (e) => { if (FL[e.key]) delete tec[FL[e.key]]; }, true); addEventListener('blur', () => { for (const k in tec) delete tec[k]; });
  function lee() {
    ejes[0] = (tec.r ? 1 : 0) - (tec.l ? 1 : 0); ejes[1] = (tec.d ? 1 : 0) - (tec.u ? 1 : 0); const z = (v) => (Math.abs(v) < 0.18 ? 0 : v);
    for (const g of navigator.getGamepads()) { if (!g) continue; const b = (i) => g.buttons[i] && g.buttons[i].pressed, x = z(g.axes[0] || 0) || (b(15) ? 0.6 : 0) - (b(14) ? 0.6 : 0), y = z(g.axes[1] || 0) || (b(13) ? 0.6 : 0) - (b(12) ? 0.6 : 0); if (x || y) { ejes[0] = x; ejes[1] = y; } } return ejes;
  }
  B.on('caja', (g) => { if (Y) Y.X.cambia(g); }); // 3.12.1: cambió su portada o llegó su lomo
  B.registerSetting({ label: 'Tu setup', section: 'pantalla', value: () => (!hay() ? 'Sin decorar' : activo() ? 'Sí' : 'No'), change: () => { if (hay()) B.config.ui.setup = !activo(); } });
  window.RelicarioSetup = { activo, hay, monta, viste, refresca, abre, accion, corta, hints: () => Y.X.pistas(), get abierto() { return abierto; }, paso: (dt, t) => Y.X.paso(dt, t, abierto ? lee() : null), get Y() { return Y; }, enciende() { B.config.ui.setup = true; } };
})();
