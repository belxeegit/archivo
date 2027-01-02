// Puente seguro entre la ventana (renderer) y el proceso principal.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

// 2.11.0: mientras la ventana espera al proceso principal (fichas, búsquedas, IGDB, Noticias…) se marca <html data-pensando>
// y sale el logo pequeño girando (#pensando, en angelito.css, con un retraso para que no aparezca en lo instantáneo).
// No cuenta el detector de juegos abiertos (mira cada minuto por su cuenta, sin que hagas nada) ni las llamadas que abren una ventana de Windows para elegir carpeta o archivo (ahí no está pensando).
const SIN_LOGO = new Set(['detector', 'pick-folder', 'add-music-files', 'add-theme-font', 'import-portable', 'data-dir-choose', 'ia-key-paste']);
const SIN_LOGO_METODO = { retro: /^pick/, respaldo: /^elegir/ };
let pensando = 0, pensandoFin = null;
function marcarPensando() {
  const el = document.documentElement; if (!el) return;
  if (pensando > 0) { clearTimeout(pensandoFin); pensandoFin = null; el.setAttribute('data-pensando', ''); }
  else if (!pensandoFin) pensandoFin = setTimeout(() => { pensandoFin = null; if (pensando <= 0) el.removeAttribute('data-pensando'); }, 150);
}
function invoke(canal, ...args) {
  const re = SIN_LOGO_METODO[canal];
  if (SIN_LOGO.has(canal) || (re && re.test(String(args[0])))) return ipcRenderer.invoke(canal, ...args);
  pensando++; marcarPensando();
  const p = ipcRenderer.invoke(canal, ...args);
  p.then(fin, fin);
  return p;
}
function fin() { pensando = Math.max(0, pensando - 1); marcarPensando(); }

contextBridge.exposeInMainWorld('boxshelf', {
  getState: () => invoke('get-state'),
  loadTheme: (name) => invoke('load-theme', name),
  saveConfig: (cfg) => invoke('save-config', cfg),
  scanMusic: (folder) => invoke('scan-music', folder),
  musicTags: (folder) => invoke('music-tags', folder),
  musicCover: (name) => invoke('music-cover', name),
  pickFolder: () => invoke('pick-folder'),
  setLibraryFolder: (f) => invoke('set-library-folder', f),
  accountsGet: () => invoke('accounts-get'),
  accountsSet: (k, v) => invoke('accounts-set', k, v),
  iaReady: () => invoke('ia-ready'),
  iaAsk: (req) => invoke('ia-ask', req),
  iaTest: (model) => invoke('ia-test', model),
  iaKeyPaste: () => invoke('ia-key-paste'),
  openManual: (file) => invoke('open-manual', file),
  openDataDir: () => invoke('open-data-dir'),
  toggleFullscreen: () => invoke('toggle-fullscreen'),
  quit: () => invoke('quit'),
  storeGet: (name) => invoke('store-get', name),
  listUserFiles: (dir) => invoke('list-user-files', dir),
  avatarSkins: () => invoke('avatar-skins'), // 1.9.0: skins de avatares (usuario/avatares/<id>/)
  avatarFrases: () => invoke('avatar-frases'), // 1.16.0: frases tuyas (.txt junto al avatar)
  avatarSonidos: () => invoke('avatar-sonidos'), // 1.17.1: sonidito al ponerte un avatar
  avatarSkinsOpenDir: (id) => invoke('avatar-skins-open-dir', id),
  detector: (method, ...args) => invoke('detector', method, ...args),
  storeSet: (name, data) => invoke('store-set', name, data),
  listExt: () => invoke('list-ext'),
  escenasList: () => invoke('escenas-list'), // 1.6: cartas de escena de los sobres
  escenasOpenDir: () => invoke('escenas-open-dir'),
  personajesList: () => invoke('personajes-list'), // 1.6.1: cartas de personaje
  personajesOpenDir: () => invoke('personajes-open-dir'),
  arteList: () => invoke('arte-list'), // 1.6.4: cartas de arte
  arteOpenDir: () => invoke('arte-open-dir'),
  animadasList: () => invoke('animadas-list'), // 2.13.0: cartas animadas (GIF)
  animadasOpenDir: () => invoke('animadas-open-dir'),
  profundidadList: () => invoke('profundidad-list'), // capas de las cartas con profundidad
  vitrinaList: () => invoke('vitrina-list'), // 1.7.0: modelos 3D de la Vitrina
  vitrinaOpenDir: () => invoke('vitrina-open-dir'),
  recreativasList: () => invoke('recreativas-list'), // 4.16.0: imágenes de la recreativa de Tu setup
  scanAmbient: () => invoke('scan-ambient'),
  scanFondos: () => invoke('scan-fondos'), // 2.16.0: Relax
  consoleSounds: () => invoke('console-sounds'),
  splashGifs: () => invoke('splash-gifs'),
  splashLog: (t) => ipcRenderer.send('splash-log', String(t).slice(0, 400)), // 2.19.7: tiempos del inicio en registro.txt
  saveScreenshot: (name) => invoke('save-screenshot', name),
  tierlistSave: (name, dataUrl) => invoke('tierlist-save', name, dataUrl), // 2.2.0: imagen de una tierlist
  openTrailer: (url) => invoke('open-trailer', url),
  onPlatformPhoto: (cb) => ipcRenderer.on('platform-photo', (_e, d) => cb(d)),
  importSkraper: (folder, opts) => invoke('import-skraper', folder, opts),
  greenConsoles: () => ipcRenderer.invoke('green-consoles'), greenWhere: () => ipcRenderer.invoke('green-where'), // borrar imágenes verdes (verdes.js)
  greenStart: (job) => ipcRenderer.invoke('green-start', job), greenStop: (id) => ipcRenderer.invoke('green-stop', id), greenStatus: () => ipcRenderer.invoke('green-status'),
  onGreenStatus: (cb) => ipcRenderer.on('green-status', (_e, s) => cb(s)), onGreenGone: (cb) => ipcRenderer.on('green-gone', (_e, urls) => cb(urls)),
  onSkraperProgress: (cb) => ipcRenderer.on('skraper-progress', (_e, t) => cb(t)),
  igdbSync: () => invoke('igdb-sync'),
  igdbCatalog: (id) => invoke('igdb-catalog', id),
  igdbOnly: () => invoke('igdb-only'),
  ostFind: (g, refresh) => invoke('ost-find', g, refresh),
  wikiGame: (g) => invoke('wiki-game', g),
  wikiPerson: (qid) => invoke('wiki-person', qid),
  wikiStudio: (name) => invoke('wiki-studio', name),
  wikiPhoto: (qid, file, name) => invoke('wiki-photo', qid, file, name),
  igdbReady: () => invoke('igdb-ready'),
  igdbCharacters: (g) => invoke('igdb-characters', g),
  igdbScores: (g) => invoke('igdb-scores', g),
  // 2.19.0: lo mismo, en segundo plano (Higher or Lower va pidiendo notas y horas mientras juegas): sin logo girando.
  igdbScoresQuiet: (g) => ipcRenderer.invoke('igdb-scores', g),
  // 2.27.0: juegos con nota de 90 o más (Bingo), en segundo plano.
  igdbTop90: () => ipcRenderer.invoke('igdb-top90'),
  igdbExtras: (g) => invoke('igdb-extras', g),
  igdbTest: () => invoke('igdb-test'),
  ripsWatch: (g) => invoke('rips-watch', g),
  ripsStop: () => invoke('rips-stop'),
  ripsImport: (file, g) => invoke('rips-import', webUtils ? webUtils.getPathForFile(file) : file.path, g),
  onRipsImported: (cb) => ipcRenderer.on('rips-imported', (_e, r) => cb(r)),
  papelFind: (g) => invoke('papel-find', g),
  papelOpen: (id, about) => invoke('papel-open', id, about),
  papelRemove: (id) => invoke('papel-remove', id),
  papelNames: () => invoke('papel-names'),
  openExternal: (url) => invoke('open-external', url),
  revistasList: () => invoke('revistas-list'),
  revistaPages: (id) => invoke('revista-pages', id),
  revistaPage: (id, i) => invoke('revista-page', id, i),
  revistaCover: (id, dataUrl) => invoke('revista-cover', id, dataUrl),
  revistasOpenDir: () => invoke('revistas-open-dir'),
  noticiasList: (force) => invoke('noticias-list', force), // 1.18.0: Noticias
  noticiaArticle: (url) => invoke('noticia-article', url),
  ssManual: (g) => invoke('ss-manual', g),
  ssBox: (g) => invoke('ss-box', g),
  ssReady: () => invoke('ss-ready'),
  ssdlInfo: () => ipcRenderer.invoke('ssdl-info'), // 2.22.0: descargar de ScreenScraper sin Skraper
  ssdlStart: (opts) => invoke('ssdl-start', opts),
  ssdlPause: () => invoke('ssdl-pause'),
  ssdlConfig: (opts) => invoke('ssdl-config', opts),
  onSsdlStatus: (cb) => ipcRenderer.on('ssdl-status', (_e, s) => cb(s)),
  ssTest: () => invoke('ss-test'),
  onPapelProgress: (cb) => ipcRenderer.on('papel-progress', (_e, t) => cb(t)),
  updateCheck: () => invoke('update-check'),
  catalogsList: () => invoke('catalogs-list'),
  catalogInstall: (id, lote) => invoke('catalog-install', id, lote),
  catalogRemove: (id) => invoke('catalog-remove', id),
  onCatalogProgress: (cb) => ipcRenderer.on('catalog-progress', (_e, t) => cb(t)),
  onEscondidosListo: (cb) => ipcRenderer.on('escondidos-listo', () => cb()),
  onCatalogsUpdated: (cb) => ipcRenderer.on('catalogs-updated', (_e, n) => cb(n)),
  onCatalogsNew: (cb) => ipcRenderer.on('catalogs-new', (_e, r) => cb(r)),
  updateState: () => invoke('update-state'),
  updateInstall: () => invoke('update-install'),
  openRelease: () => invoke('open-release'),
  onUpdateState: (cb) => ipcRenderer.on('update-state', (_e, st) => cb(st)),
  onIgdbProgress: (cb) => ipcRenderer.on('igdb-progress', (_e, t) => cb(t)),
  addMusicFiles: () => invoke('add-music-files'),
  saveTheme: (name, json) => invoke('save-theme', name, json),
  addThemeFont: (name) => invoke('add-theme-font', name),
  openThemesDir: () => invoke('open-themes-dir'),
  importPortable: () => invoke('import-portable'),
  dataDirInfo: () => invoke('data-dir-info'),
  dataDirChoose: () => invoke('data-dir-choose'),
  onDataDirProgress: (cb) => ipcRenderer.on('data-dir-progress', (_e, t) => cb(t)),
  // 2.24.0: copia de seguridad (respaldo.js)
  respaldo: (method, ...args) => invoke('respaldo', method, ...args),
  onRespaldo: (cb) => ipcRenderer.on('respaldo-estado', (_e, s) => cb(s)),
  onRespaldoAviso: (cb) => ipcRenderer.on('respaldo-aviso', (_e, t) => cb(t)),
  onThemeChanged: (cb) => ipcRenderer.on('theme-changed', (_e, t) => cb(t)),
  // 1.4: biblioteca de Steam (steam.js)
  steamSync: () => invoke('steam-sync'),
  steamInfo: () => invoke('steam-info'),
  onSteamProgress: (cb) => ipcRenderer.on('steam-progress', (_e, t) => cb(t)),
  onSteamSynced: (cb) => ipcRenderer.on('steam-synced', (_e, r) => cb(r)),
  steamJuego: (que, appid, force) => invoke('steam-juego', que, appid, force), // 4.18.0: 'estado', 'abrir' o 'logros'
  onSteamPartida: (cb) => ipcRenderer.on('steam-partida', (_e, r) => cb(r)),
  // 2.5: RetroAchievements y Jugar (retro.js)
  retro: (method, ...args) => invoke('retro', method, ...args),
  onJugarCerrado: (cb) => ipcRenderer.on('jugar-cerrado', (_e, r) => cb(r)),
  // 1.1: escáner de carátulas con el móvil (escaner.js)
  escaner: (method, ...args) => invoke('escaner', method, ...args),
  onEscanerAbrir: (cb) => ipcRenderer.on('escaner-abrir', (_e, o) => cb(o)),
  // 2.27.0: el móvil pregunta por tus sobres (movil.js y ext/movil.js)
  onMovilPide: (cb) => { ipcRenderer.on('movil-pide', (_e, o) => cb(o)); ipcRenderer.send('movil-listo'); }, // 3.2.1: ya escucha
  movilResponde: (id, r) => ipcRenderer.send('movil-responde', id, r),
  // 2.29.0: la nube del móvil (nube.js)
  nube: (que, ...a) => invoke('nube', que, ...a),
  onNubeEstado: (cb) => ipcRenderer.on('nube-estado', (_e, st) => cb(st)),
  onEscanerEstado: (cb) => ipcRenderer.on('escaner-estado', (_e, st) => cb(st)),
});
