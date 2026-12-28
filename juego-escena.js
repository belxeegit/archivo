// relicario 3.7.0 — «En la consola»: jugar dentro de la escena 3D. El emulador se abre en una ventana normal, relicario se queda por encima
// sin quitarle el foco (así el mando y el teclado son del emulador) y la imagen de esa ventana se lleva a la tele o a la portátil.
// Aquí se busca la ventana y se controla quién está encima; dibujarla lo hace renderer/ext/meter-consola.js.
const { desktopCapturer } = require('electron');
const { execFile } = require('child_process');

function createEscena({ win, vivo, pid = () => 0, log = () => {} }) {
  // Lo que se espera a la ventana del emulador. La primera vez del día RetroArch puede tardar bastante más de 12 s, que era el tope de antes.
  const ESPERA = 45000;
  let activa = null, vigia = null;
  const ventanas = async () => (await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false })).map((s) => ({ id: s.id, name: s.name }));
  function encima(si) {
    const w = win(); if (!w || w.isDestroyed()) return;
    if (si) { w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop(); } else { w.setFocusable(true); w.setAlwaysOnTop(false); w.setSkipTaskbar(false); }
  }
  // 4.17.1: en Windows, al pasar el foco al emulador, relicario deja de contar como ventana a pantalla completa y la barra de
  // tareas se pone delante. Volver a colocarse encima la tapa; se repite mientras se juega porque sale otra vez con cada aviso.
  function tapaBarra() {
    const w = win(); if (!activa || !w || w.isDestroyed() || w.isMinimized() || !w.isFullScreen()) return;
    w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop();
  }
  function vigila(si) { clearInterval(vigia); vigia = si && process.platform === 'win32' ? setInterval(tapaBarra, 500) : null; }
  // Windows no siempre le da el foco a quien lo pide si venías de otra ventana: se le pide por su número de proceso.
  function pideFoco(n, quien) {
    if (process.platform !== 'win32' || !(+n > 0)) return;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(New-Object -ComObject WScript.Shell).AppActivate(${+n})`], { windowsHide: true, timeout: 10000 }, (e, r) => log('Jugar en la consola: foco para', quien, e ? e.message : String(r).trim()));
  }
  // 5.0.1: el foco se le pasa al emulador cuando su ventana ya está, no antes. Al soltarlo, Windows se lo da a la ventana que haya justo debajo de
  // relicario: si el emulador aún no la había abierto, se lo quedaba otro programa (o la barra de tareas) y el teclado no le llegaba. Por eso aquí
  // relicario se pone un momento como una ventana más, con la del emulador debajo, suelta el foco y vuelve encima de todo. Sin poder coger el foco,
  // un clic en relicario tampoco se lo quita.
  function cede() {
    const w = win(); if (!w || w.isDestroyed()) return;
    if (process.platform === 'win32') { w.setAlwaysOnTop(false); w.moveTop(); }
    w.setFocusable(false); if (w.isFocused()) w.blur(); w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop();
    pideFoco(pid(), 'el emulador'); // por si relicario no tenía el foco al abrirlo
  }
  // Antes de abrir el emulador: qué ventanas había ya.
  async function prepara() { return new Set((await ventanas()).map((v) => v.id)); }
  // Después: espera su ventana (la primera nueva que se llame como el emulador) y la devuelve. '' si no aparece.
  async function espera(antes, nombre) {
    const s = (activa = { fin: false }); encima(true); vigila(true); const tope = Date.now() + ESPERA;
    while (!s.fin && vivo() && Date.now() < tope) {
      const v = (await ventanas()).find((x) => !antes.has(x.id) && nombre.test(x.name));
      if (v) { await new Promise((ok) => setTimeout(ok, 250)); if (s.fin) break; cede();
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
    if (cerrado) { if (apartado) w.restore(); if (era || apartado) { w.focus(); pideFoco(process.pid, 'relicario'); } apartado = false; } else if (era && vivo()) { apartado = true; w.minimize(); }
  }
  return { prepara, espera, suelta };
}
module.exports = { createEscena };
