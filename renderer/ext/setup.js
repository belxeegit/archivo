// relicario 3.8.0 — «Tu setup»: decora el rincón donde metes el juego en la consola. Aquí está el enlace con lo demás: cuándo sale,
// dónde se guarda (config.setup) y los botones. El cuarto, las cosas y cómo se mueven están en renderer/setup/, que solo se carga al usarlo.
//  · Mientras no lo decores, «Meter en la consola» se ve como siempre.
//  · Ajustes → Pantalla y tema → «Tu setup»: con «No» vuelve el rincón de siempre, sin borrar lo que hayas puesto.
(() => {
  const B = window.Boxshelf, api = window.boxshelf; if (!B) return;
  const ui = () => (B.config && B.config.ui) || {}, hay = () => !!(B.config && B.config.setup), activo = () => hay() && ui().setup !== false;
  const guarda = (d) => { B.config.setup = d; if (api && api.saveConfig) api.saveConfig(B.config); };
  const FOTO = 'relicario.setup.foto'; // 3.16.0: tu cuarto, como lo dejaste, para la tarjeta de Descubrir
  // 5.10.0: las fotos grandes del menú de Mi perfil (las hace meter-consola.js al salir del cuarto). Van en IndexedDB, que no se queda sin sitio.
  const HORAS = { amanece: 8, dia: 13, tarde: 18.2, noche: 22 }, AHORA = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60; return h < 6.8 || h >= 19.5 ? 'noche' : h < 9.5 ? 'amanece' : h < 17 ? 'dia' : 'tarde'; };
  const caja = (modo, f) => new Promise((ok, no) => { const q = indexedDB.open('relicario-setup', 1); q.onupgradeneeded = () => q.result.createObjectStore('fotos'); q.onerror = () => no(q.error); q.onsuccess = () => { const db = q.result, t = db.transaction('fotos', modo), r = f(t.objectStore('fotos')); t.oncomplete = () => { db.close(); ok(r && r.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }; });
  const momentos = () => { const l = Object.keys(HORAS), i = l.indexOf(AHORA()); return [...l.slice(i), ...l.slice(0, i)]; }; // primero la de ahora
  const guardaFoto = (k, b) => caja('readwrite', (s) => { s.put(b, k); return s.put(k === 'fija' ? 'fija' : 'hora', 'modo'); }).catch((e) => console.warn('foto del setup:', e));
  async function fotoGrande() { // la de esta hora; si aún no hay, la pequeña de Descubrir
    try { const m = await caja('readonly', (s) => s.get('modo')); for (const k of m === 'hora' ? momentos() : m ? ['fija'] : []) { const b = await caja('readonly', (s) => s.get(k)); if (b) return b; } } catch (e) { /* sin fotos */ }
    return localStorage.getItem(FOTO) || null;
  }
  let leeRec = null, Y = null, montando = null, H = null, abierto = false, alSalir = null, irA = null;
  // Monta el cuarto una vez, dentro de la escena de meter-consola.js.
  function monta(h, V, { suena }) {
    if (montando) return montando; H = h;
    return (montando = (async () => {
      const base = new URL('setup/', document.baseURI).href, [C, D, K] = await Promise.all([import(base + 'cuarto.js'), import(base + 'deco.js'), import(base + 'cosas.js')]); const { RelicarioSobres: S, RelicarioVitrina: W, RelicarioTusJuegos: J } = window;
      leeRec = K.leeRecreativas; await Promise.all([S && S.ready(), W && W.lista(), J && J.load(), leeRec()].map((p) => Promise.resolve(p).catch(() => null)));
      const nuevo = new V.T.Group(); nuevo.visible = false; h.mundo.add(nuevo); const C4 = C.cuarto(h.sc, nuevo); for (const l of C4.luces) l.visible = false; await C.listas();
      const X = await D.decora({ B, sc: h.sc, mundo: nuevo, r: V.r, cam: h.cam, tv: h.tubo, ponTele: h.ponTele, C4, guardaEn: (d) => guarda(d), avisa: (t) => B.toast(t), sale: () => { abierto = false; const f = alSalir; alSalir = null; f && f(); }, estante: () => { const f = irA; if (!abierto || !f) return; corta(); f(); }, // 3.12.0: Start, a por un juego a la estantería
        suena: (n) => { if (n === 'paso') B.play('move'); else suena({ sube: 'toca', posa: 'posa', clic: 'clic', encaja: 'encaja', abre: 'vuela', aguja: 'aguja', saca: 'saca', mete: 'mete', carton: 'carton', disco: 'disco' }[n] || 'clic'); } });
      const d = B.config.setup || { c: { luz: 'dia', pared: 'gris', mueble: 'nogal', tira: 'no' }, l: [] }; X.cargando = true; await X.pone(d); X.cargando = false; X.mide();
      Y = { X, C4, nuevo, luces: [...C4.luces, ...X.luces] }; viste(false); return Y; // escondido hasta que toque: puede acabar cuando ya se ha entrado con el rincón de siempre
    })().catch((e) => { montando = null; throw e; }));
  }
  // Pone el rincón de siempre o el tuyo. Se llama antes de preparar la gráfica, para que cambiar de luces no dé tirones a la vista.
  function viste(si, tele) { // tele: la que toca con esta consola o la que hayas elegido
    if (!Y) return; Y.nuevo.visible = si; for (const o of H.fijo) o.visible = !si; for (const l of Y.luces) l.visible = si; for (const l of [H.lamp, H.pie, H.frio]) l.visible = !si; H.tubo.cristal.envMapIntensity = si ? 0.3 : 1; if (si) { if (tele) Y.X.luz.viste(tele.R); if (H.C) Y.X.luz.viste(H.C.R); Y.X.luz.dentro(); Y.C4.pon({}); Y.X.tele(tele); } else { Y.X.luz.fuera(); H.sc.environmentIntensity = 0.2; } H.setup = si ? Y : null;
  }
  const refresca = () => (Y ? Promise.all([window.RelicarioVitrina && window.RelicarioVitrina.lista(), leeRec && leeRec()]).then(() => Y.X.refresca()) : null);

  // ---------- Decorando ----------
  const ACC = { left: 'izq', right: 'der', up: 'arr', down: 'aba', accept: 'ok', back: 'no', mark: 'x', music: 'y', prev: 'lb', next: 'rb', pagePrev: 'lt', pageNext: 'rt', menu: 'st', profile: 'real' }, ejes = [0, 0], tec = {};
  function abre(host, fin, ir, sinBandeja) { if (!Y) return; irA = ir; if (!Y.escucha) Y.escucha = new WeakSet(); if (!Y.escucha.has(host)) { Y.escucha.add(host); Y.X.escucha(host); } else host.append(Y.X.ui); abierto = true; alSalir = fin; for (const k in tec) delete tec[k]; Y.X.disp = 'mando'; Y.X.entra(!hay(), sinBandeja); if (!hay()) guarda({ v: 1, c: { ...Y.C4.est }, l: [] }); }
  // 3.16.0: a poner música desde el cuarto. Con un tocadiscos puesto (c, o el primero que haya) se abre; si no hay, sale uno en la mano para colocarlo.
  function musica(host, fin, ir, c, raton) { const X = Y.X; c = c || X.disco(); abre(host, fin, ir, !!c); if (c) return X.abreDisco(c, true); B.toast('Coloca el tocadiscos donde quieras'); X.coge('tocadiscos', raton); }
  // A hojear el álbum de cartas que haya puesto.
  function album(host, fin, ir, c) { const X = Y.X; c = c || X.hayAlbum(); abre(host, fin, ir, true); return c ? X.abreAlbum(c, true) : null; }
  function accion(a) {
    const X = Y.X; if (a === 'left' || a === 'right' || a === 'up' || a === 'down') { if (X.modo === 'mano') { X.disp = 'mando'; return true; } X.disp = 'mando'; }
    if (a === 'music' && X.modo === 'album' && !X.album.usaY()) return false; // pasar de canción, como en cualquier pantalla
    if (ACC[a]) { X.accion(ACC[a]); if (abierto) B.hints(); } return true;
  }
  function corta() { if (!abierto) return; Y.X.corta(); abierto = false; alSalir = null; }
  // Teclas que solo valen aquí: X, Y, Supr, + y −, y Ctrl+Z. Las flechas mantenidas mueven lo que llevas.
  const TEC = { x: 'x', y: 'y', Delete: 'y', '+': 'rt', '=': 'rt', '-': 'lt', '0': 'real' }, FL = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' };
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
  B.registerSetting({ label: 'Tu setup', section: 'pantalla', value: () => (ui().setup === false ? 'No' : hay() ? 'Sí' : 'Sin decorar'), change: () => { B.config.ui.setup = ui().setup === false; } });
  // 5.11.0
  for (const [k, label, si] of [['setupLuz', 'Luz suave de tu setup', 'Sombras y reflejos'], ['setupBrisa', 'Cortinas de tu setup', 'Se mueven un poco'], ['setupPlantas', 'Plantas de tu setup', 'Se mueven un poco'], ['setupVista', 'Vistas en vídeo de la ventana', 'Se mueven'], ['setupPolvo', 'Polvo en el aire de tu setup', 'Motas a la luz'], ['setupLluvia', 'Lluvia de tu setup', 'Se oye en el cristal']]) B.registerSetting({ label, section: 'pantalla', value: () => (ui()[k] === false ? { setupLuz: 'Como antes', setupBrisa: 'Quietas', setupPlantas: 'Quietas', setupVista: 'Quietas', setupPolvo: 'Sin motas', setupLluvia: 'Sin sonido' }[k] : si), change: () => { B.config.ui[k] = ui()[k] === false; } });
  // 5.18.0
  const FUERA = [['no', 'Nada'], ['muy', 'Muy bajito'], ['bajo', 'Bajito'], ['medio', 'Un poco más']], cualF = () => Math.max(0, FUERA.findIndex((f) => f[0] === (ui().setupFuera || 'bajo')));
  B.registerSetting({ label: 'Lo que se oye por la ventana', section: 'pantalla', value: () => FUERA[cualF()][1], change: (d) => { ui().setupFuera = FUERA[(cualF() + (d || 1) + FUERA.length) % FUERA.length][0]; } });
  // ---------- 3.16.0: entrada directa ----------
  // La tarjeta de Descubrir lleva a tu cuarto: ahí se juega, se pone música y se decora. La estantería es la de «Tus juegos»; si aún no tienes ROMs, la del archivo.
  const conConsola = (g) => !!(window.RelicarioConsolas && RelicarioConsolas.hay(g.platform)), E3 = () => window.RelicarioEstanteria, J = () => window.RelicarioTusJuegos;
  function archivo() {
    const de = new Map((B.library.platforms || []).map((p) => [p.id, { id: 'su-' + p.id, name: p.name, games: [] }])), abc = new Intl.Collator('es', { sensitivity: 'base' });
    for (const g of B.library.games) if (conConsola(g) && de.has(g.platform)) de.get(g.platform).games.push(g); const l = [...de.values()].filter((b) => b.games.length); for (const b of l) b.games.sort((p, q) => abc.compare(String(p.title), String(q.title))); return l;
  }
  async function entra() { const t = J(); if (t && !t.games.length) await t.load(true); if (!E3().open(t && t.games.length ? t.baldas() : archivo(), { miga: ['Tu setup'], cuarto: true, organiza: t && t.games.length ? t.organiza : null })) B.toast('Descarga antes el catálogo de alguna consola'); }
  B.registerExplore({ id: 'setup', icon: '▣', name: 'Tu setup', color: '#4a3a2c', open: entra, hide: () => ui().setup === false || !E3() || !(window.RelicarioMeter && RelicarioMeter.puedeDecorar()) || !B.library.games.some(conConsola),
    meta: () => 'Juega, pon música y decóralo', text: () => 'Tu rincón: mete tus juegos en la consola, pon un disco en el tocadiscos y decóralo a tu gusto.',
    art: () => `<div class="su-panel" style="background-image:url('${localStorage.getItem(FOTO) || 'setup/arte/ej-2.webp'}')"></div>` });
  window.RelicarioSetup = { activo, hay, monta, viste, refresca, abre, musica, album, retrato: (u) => localStorage.setItem(FOTO, u), HORAS, momentos, guardaFoto, fotoGrande, accion, corta, hints: () => Y.X.pistas(), get abierto() { return abierto; }, paso: (dt, t) => Y.X.paso(dt, t, abierto ? lee() : null), get Y() { return Y; }, enciende() { B.config.ui.setup = true; } };
})();
