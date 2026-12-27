// relicario 3.7.0 — «En la consola»: jugar dentro de la escena 3D. El emulador se abre en una ventana normal, relicario se queda por encima
// sin quitarle el foco (así el mando y el teclado son del emulador) y la imagen de esa ventana se lleva a la tele o a la portátil.
// Aquí se busca la ventana y se controla quién está encima; dibujarla lo hace renderer/ext/meter-consola.js.
const { desktopCapturer } = require('electron');

function createEscena({ win, vivo, log = () => {} }) {
  let activa = null, vigia = null;
  const ventanas = async () => (await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false })).map((s) => ({ id: s.id, name: s.name }));
  function encima(si) {
    const w = win(); if (!w || w.isDestroyed()) return;
    // Encima de todo y sin poder coger el foco: un clic en relicario no se lo quita al emulador.
    if (si) { w.setAlwaysOnTop(true, 'screen-saver'); w.setFocusable(false); w.moveTop(); } else { w.setFocusable(true); w.setAlwaysOnTop(false); w.setSkipTaskbar(false); }
  }
  // 4.17.1: en Windows, al pasar el foco al emulador, relicario deja de contar como ventana a pantalla completa y la barra de
  // tareas se pone delante. Volver a colocarse encima la tapa; se repite mientras se juega porque sale otra vez con cada aviso.
  function tapaBarra() {
    const w = win(); if (!activa || !w || w.isDestroyed() || w.isMinimized() || !w.isFullScreen()) return;
    w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop();
  }
  function vigila(si) { clearInterval(vigia); vigia = si && process.platform === 'win32' ? setInterval(tapaBarra, 500) : null; }
  // Antes de abrir el emulador: qué ventanas había ya.
  async function prepara() { return new Set((await ventanas()).map((v) => v.id)); }
  // Después: espera su ventana (la primera nueva que se llame como el emulador) y la devuelve. '' si no aparece.
  async function espera(antes, nombre) {
    const s = (activa = { fin: false }); encima(true); vigila(true); const tope = Date.now() + 12000;
    while (!s.fin && vivo() && Date.now() < tope) {
      const v = (await ventanas()).find((x) => !antes.has(x.id) && nombre.test(x.name));
      if (v) { const w = win(); await new Promise((ok) => setTimeout(ok, 250)); if (w && !w.isDestroyed() && w.isFocused()) w.blur(); // el foco, siempre para el emulador
        log('Jugar en la consola: ventana', v.name); return v.id; }
      await new Promise((ok) => setTimeout(ok, 120));
    }
    suelta(); return '';
  }
  // Vuelve a lo normal. cerrado: el juego ha terminado y relicario recupera el foco; si no, el emulador sigue abierto y relicario
  // se aparta (minimizado) para que se vea, hasta que se cierre.
  let apartado = false;
  function suelta(cerrado) {
    const era = !!activa; if (activa) { activa.fin = true; activa = null; vigila(false); encima(false); }
    const w = win(); if (!w || w.isDestroyed()) return;
    if (cerrado) { if (apartado) w.restore(); if (era || apartado) w.focus(); apartado = false; } else if (era && vivo()) { apartado = true; w.minimize(); }
  }
  return { prepara, espera, suelta };
}
module.exports = { createEscena };
