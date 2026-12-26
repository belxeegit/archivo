// Color de cada juego: en la ficha y en Música, los detalles (pestaña elegida, barra de la canción, botones, brillo de la
// carátula) toman el tono de la carátula, el mismo que usa la Vitrina. Aquí se pone el color en --cj; el dibujo está en
// color-juego.css. Se quita en Ajustes → Pantalla y tema → «Color de cada juego».
(function () {
  const B = window.Boxshelf, raiz = document.documentElement;
  if (!B) return;
  const activo = () => (B.config.ui || {}).colorJuego !== false;

  // La carátula que manda: en Música, la de lo que suena; en la ficha, la de su juego. En lo demás se queda como estaba.
  function caratula() {
    if (B.screen === 'musica' || B.screen === 'musica-ahora') return window.MusicaPantalla ? window.MusicaPantalla.nowCover() : '';
    return B.screen === 'detail' && B.game ? B.game.cover : '';
  }
  let turno = 0;
  async function pinta() {
    const src = activo() && caratula(), t = ++turno;
    if (!src || !window.RelicarioVitrina) return;
    const color = await window.RelicarioVitrina.tonoDe(src);
    if (t === turno) raiz.style.setProperty('--cj', color || 'var(--bs-dyn)'); // carátula sin color: el del tema
  }
  const aplica = () => { raiz.classList.toggle('color-juego', activo()); pinta(); };

  B.on('game-open', pinta);
  new MutationObserver(pinta).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
  if (window.Music) window.Music.onChange(pinta);

  B.registerSetting({
    label: 'Color de cada juego', section: 'pantalla',
    value: () => (activo() ? 'Sí' : 'No'),
    change: () => { B.config.ui.colorJuego = !activo(); aplica(); },
  });
  aplica();
})();
