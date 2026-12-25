// relicario 3.15.0 — «La tienda»: una tienda de juegos de los 90 por la que se pasea, con el archivo entero en los estantes (un mueble
// por consola). Aquí está el enlace con la app: la tarjeta de Descubrir, el ajuste, los botones y los datos de cada juego. El local, las
// cajas y cómo se anda están en renderer/tienda/, que solo se carga al entrar.
//  · Ajustes → Pantalla y tema → «La tienda»: con «No» desaparece la tarjeta.
//  · Al salir se para, y a los dos minutos se suelta toda la memoria; al volver sigues donde estabas.
(() => {
  const B = window.Boxshelf; if (!B) return;
  const SCR = 'tienda', ui = () => (B.config && B.config.ui) || {}, quieto = () => document.documentElement.classList.contains('reduce-motion');
  const BAL = ['nes', 'snes', 'n64', 'gc', 'ps1', 'ps2', 'ps3', 'ps4', 'wii', 'switch', 'dc', 'x360', 'gb', 'gba', 'nds', '3ds'];
  const NOM = { nes: 'NES', snes: 'Super Nintendo', n64: 'Nintendo 64', gc: 'GameCube', ps1: 'PlayStation', ps2: 'PlayStation 2', ps3: 'PlayStation 3', ps4: 'PlayStation 4', wii: 'Wii', switch: 'Switch', dc: 'Dreamcast', x360: 'Xbox 360', gb: 'Game Boy', gba: 'Game Boy Advance', nds: 'Nintendo DS', '3ds': 'Nintendo 3DS' };
  const plat = (p) => (B.library.platforms || []).find((x) => x.id === p) || {}, juegosDe = () => B.library.games.filter((g) => NOM[g.platform]);
  let Y = null, montando = null, lib = null, adios = 0; const memo = {}, cambiadas = new Set();

  // ---------- Lo que la tienda necesita saber de cada juego ----------
  const medidas = (p) => Visor3D.boxMeasures(p);
  function porConsola() {
    const m = new Map(), Q = window.RelicarioQuiz || {}, M = {}, vistos = new Set();
    for (const g of juegosDe()) {
      const p = g.platform; if (vistos.has(g.id)) continue; vistos.add(g.id); const md = (M[p] = M[p] || medidas(p)), c = md.fixed || (md.carton && ((/japan|jap[oó]n/i.test(g.region || '') && md.carton[1]) || md.carton[0])) || [135, 190, 14];
      if (!m.has(p)) m.set(p, []); m.get(p).push({ g, n: B.norm(g.title).replace(/^[^a-z0-9\u0100-\uffff]+/, '') || '~', W: c[0], H: c[1], D: c[2], land: !md.fixed && c[0] > c[1] * 1.1, tiene: !!g.cover, fama: g.cover && !(Q.raro && Q.raro(g)) ? (Q.fama ? Q.fama(g) : (g.versions || []).length + (g.art || []).length / 4) : 0 });
    }
    return m;
  }
  const datos = (p, q) => { const g = q.g, cover = B.portada(g) || '', b = B.boxArt(g, cover); return { g: { title: String(g.title).replace(/ - /g, ': '), platform: p, year: g.year || '', consola: NOM[p] }, u: { cover, back: b.back, spine: b.spine, full: b.full, ed: b.ed, eds: b.eds } }; };
  const color = (p) => { const c = plat(p).color; return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#3a4560'; };
  const vol = () => (ui().sounds === false ? 0 : Math.min(1.4, (ui().volume ?? 0.5) * ((window.Theme && Theme.json && Theme.json.soundVolume) ?? 0.6) * 3.2));
  // Al darle la vuelta: si no tiene trasera y están las claves de ScreenScraper, se pide (como en la ficha). Llega por el aviso «caja».
  const traseras = (g) => { const bx = B.boxArt(g, B.portada(g)); if (bx.pide && B.traeCaras) Promise.resolve(B.traeCaras(g, bx)).catch(() => 0); };

  // ---------- Montarla, pararla y soltarla ----------
  function monta(el) {
    if (Y && lib !== B.library.games) tira(); // el archivo ha cambiado (se bajó o se quitó un catálogo)
    clearTimeout(adios); if (Y) { el.append(Y.caja); return Promise.resolve(Y); }
    if (montando) { el.append(montando.caja); return montando; }
    const caja = document.createElement('div'); caja.className = 'ti'; el.append(caja); lib = B.library.games;
    const p = (async () => { await Visor3D.three(); const { tienda } = await import(new URL('tienda/app.js', document.baseURI).href); const t = await tienda(caja, { juegos: porConsola(), datos, color, medidas, quieto, vol, traseras, nombre: (x) => NOM[x], pistas: () => B.screen === SCR && B.hints() }, memo); t.caja = caja; return t; })();
    montando = p; p.caja = caja; p.then((t) => { Y = t; montando = null; }, () => { montando = null; caja.remove(); }); return p;
  }
  function tira() { clearTimeout(adios); if (!Y) return; Y.tira(); Y = null; }
  const dentro = () => B.screen === SCR, tapada = () => !!document.getElementById('saver');
  function alDia() { if (Y && cambiadas.size) { Y.repasa(new Set(cambiadas)); cambiadas.clear(); } }
  new MutationObserver(() => { if (Y && !dentro() && !Y.parado) { Y.sale(); clearTimeout(adios); adios = setTimeout(() => { if (!dentro()) tira(); }, 120000); } }).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
  B.on('caja', (g) => { if (!Y) return; cambiadas.add(g.id); if (dentro()) alDia(); });

  // ---------- Pantalla ----------
  const ficha = () => { const g = Y && Y.juego; if (!g) return false; B.play('accept'); B.openGame(g); return true; };
  B.registerScreen(SCR, {
    render(el) { el.classList.add('ti-screen'); monta(el).then(() => { if (dentro()) { alDia(); Y.entra(); } }).catch((e) => { console.error(e); if (dentro()) { B.toast('Este equipo no puede dibujar en 3D'); B.back(); } }); },
    onShow() { clearTimeout(adios); if (Y) { alDia(); Y.entra(); } },
    crumb: ['La tienda'],
    hints() {
      if (!Y || Y.parado) return [['B', 'Volver']]; const m = Y.ult === 'mando';
      if (Y.abierto) return [['✥', 'Elegir'], ['A', 'Ir'], ['B Y', 'Cerrar']];
      if (Y.mano) return [['A', Y.lado ? 'Ver portada' : 'Leer la trasera'], ...(m ? [['R', 'Girar'], ['LT RT', 'Acercar']] : [['Arrastra', 'Girar'], ['Rueda', 'Acercar']]), ['X', 'Ficha'], ['B', 'Dejar en su sitio']];
      return [...(m ? [['L', 'Andar'], ['R', 'Mirar'], ['✚', 'Caja a caja']] : [['W A S D', 'Andar'], ['Arrastra', 'Mirar']]), ['A', 'Coger'], ...(Y.juego ? [['X', 'Ficha']] : []), ['LB RB', 'Consola'], ...(Y.tandas > 1 ? [['LT RT', 'Más juegos']] : []), ['Y', 'Estantes'], ['B', 'Salir']];
    },
    onAction(a) {
      if (!Y || Y.parado) return a !== 'back' && !['menu', 'profile', 'mute', 'song'].includes(a);
      const flecha = /^(left|right|up|down)$/.test(a); if (flecha && Y.esStick()) return true; if (Y.mano && /^page/.test(a) && Y.enMando()) return true;
      if (a === 'musicHold') return true; if (a === 'mark') { ficha(); return true; } return Y.accion(a);
    },
  });
  // Teclado: aquí W A S D es andar y Q/E, Z/C, X e Y son de la tienda; lo demás (F1, N, P…) sigue siendo de la app.
  addEventListener('keydown', (e) => {
    if (!Y || Y.parado || !dentro() || tapada() || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) return;
    if (e.code === 'KeyX' ? (e.repeat || ficha(), true) : Y.tecla(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  addEventListener('keyup', (e) => { if (Y) Y.sueltaTecla(e); }, true);

  B.registerExplore({ id: SCR, icon: '▥', name: 'La tienda', color: '#7a4524', open: () => B.openScreen(SCR), hide: () => ui().tienda === false || !B.library.games.some((g) => NOM[g.platform]),
    meta: () => `${juegosDe().length.toLocaleString('es')} juegos en los estantes`, text: () => 'Una tienda de los 90, de noche y con lluvia. Pasea, coge una caja y léele la trasera.',
    art: () => '<div class="ti-panel"></div>' });
  B.registerSetting({ label: 'La tienda', section: 'pantalla', value: () => (ui().tienda === false ? 'No' : 'Sí'), change: () => { B.config.ui.tienda = ui().tienda === false; if (!B.config.ui.tienda) tira(); } });
  window.RelicarioTienda = { get _test() { return Y; }, tira, BAL };
})();
