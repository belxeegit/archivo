// boxshelf — detector de partidas (proceso principal). Averigua a qué juegas, sin conectarse a internet:
//  - Steam: lee userdata/<cuenta>/config/localconfig.vdf (minutos jugados y última vez de cada juego)
//    y los appmanifest_*.acf de cada biblioteca para saber el nombre.
//  - RetroArch: lee los registros de tiempo de juego playlists/logs/<núcleo>/<juego>.lrtl
//    (hay que activar en RetroArch: Ajustes → Guardado → "Guardar registros de tiempo de juego").
//  - Emuladores sueltos (Dolphin, PCSX2, DuckStation, RPCS3, PPSSPP, Cemu, Ryujinx, xemu, Xenia…):
//    mira cada minuto el título de las ventanas abiertas (PowerShell) y suma el tiempo.
// Lo detectado se guarda en boxshelf-data/usuario/deteccion.json. La interfaz (renderer/ext/detect.js)
// llama a poll() cada minuto y lo une con las fichas del archivo.
//
// Uso desde main.js:  ipcMain.handle('detector', (_e, m, ...a) => detector[m]({ dataDir }, ...a))
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

const DEFAULT_CFG = { enabled: true, steamPath: '', retroarchPath: '', minMinutes: 10 };
const isWin = process.platform === 'win32';

// ---------- Archivos ----------
const userDir = (ctx) => path.join(ctx.dataDir, 'usuario');
function readJSON(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return fb; } }
function writeJSON(f, d) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', JSON.stringify(d, null, 2));
  fs.renameSync(f + '.tmp', f);
}
const cfgFile = (ctx) => path.join(userDir(ctx), 'deteccion-ajustes.json');
const stateFile = (ctx) => path.join(userDir(ctx), 'deteccion.json');
const loadCfg = (ctx) => ({ ...DEFAULT_CFG, ...readJSON(cfgFile(ctx), {}) });
const loadState = (ctx) => ({ sessions: {}, ...readJSON(stateFile(ctx), {}) });

function run(cmd, args, timeout = 8000) {
  return new Promise((res) => {
    try {
      execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, out) => res(err ? '' : String(out)));
    } catch (e) { res(''); }
  });
}
const dayOf = (d) => { const x = new Date(d); return isNaN(x) ? '' : `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

// ---------- Formato VDF de Valve (texto) ----------
function parseVDF(text) {
  let i = 0;
  const n = text.length;
  const skip = () => {
    while (i < n) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') i++;
      else if (c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; }
      else break;
    }
  };
  const str = () => {
    if (text[i] !== '"') { const m = /^[^\s{}"]+/.exec(text.slice(i)); i += m ? m[0].length : 1; return m ? m[0] : ''; }
    i++; let s = '';
    while (i < n && text[i] !== '"') { if (text[i] === '\\' && i + 1 < n) { s += text[i + 1]; i += 2; } else s += text[i++]; }
    i++; return s;
  };
  const obj = () => {
    const o = {};
    for (;;) {
      skip();
      if (i >= n || text[i] === '}') { i++; return o; }
      const k = str(); skip();
      if (text[i] === '{') { i++; o[k] = obj(); }
      else o[k] = str();
    }
  };
  return obj();
}
// Busca una clave sin distinguir mayúsculas (Valve mezcla "apps" y "Apps").
const getCI = (o, k) => { if (!o) return undefined; const key = Object.keys(o).find((x) => x.toLowerCase() === k.toLowerCase()); return key ? o[key] : undefined; };

// ---------- Steam ----------
async function steamRoot(cfg) {
  const cands = [cfg.steamPath];
  if (isWin) {
    const out = await run('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath']);
    const m = /SteamPath\s+REG_SZ\s+(.+)/i.exec(out);
    if (m) cands.push(m[1].trim().replace(/\//g, '\\'));
    cands.push('C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam');
  } else {
    cands.push(path.join(os.homedir(), '.steam', 'steam'), path.join(os.homedir(), '.local', 'share', 'Steam'));
  }
  return cands.find((p) => p && fs.existsSync(path.join(p, 'userdata'))) || '';
}
function steamLibs(root) {
  const libs = new Set([path.join(root, 'steamapps')]);
  try {
    const lf = parseVDF(fs.readFileSync(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8'));
    const top = getCI(lf, 'libraryfolders') || {};
    for (const v of Object.values(top)) {
      const p = typeof v === 'string' ? v : v && getCI(v, 'path');
      if (p) libs.add(path.join(p, 'steamapps'));
    }
  } catch (e) { /* sin libraryfolders.vdf */ }
  return libs;
}
function steamNames(root) {
  const names = {};
  for (const lib of steamLibs(root)) {
    let files = [];
    try { files = fs.readdirSync(lib).filter((f) => /^appmanifest_\d+\.acf$/.test(f)); } catch (e) { continue; }
    for (const f of files) {
      try {
        const st = getCI(parseVDF(fs.readFileSync(path.join(lib, f), 'utf8')), 'AppState') || {};
        const id = getCI(st, 'appid'), name = getCI(st, 'name');
        if (id && name) names[id] = name;
      } catch (e) { /* manifiesto roto */ }
    }
  }
  return names;
}
// 4.18.0: cómo está un juego de Steam en este PC, por su manifiesto. estado: 'si' (se puede jugar), 'bajando' (con pct) o 'no'.
// StateFlags lleva el 4 cuando está instalado entero, también si le espera una actualización (la baja Steam antes de abrirlo).
async function steamJuego(ctx, appid) {
  const root = await steamRoot(loadCfg(ctx));
  if (!root) return { steam: false, estado: 'no' };
  for (const lib of steamLibs(root)) {
    let st;
    try { st = getCI(parseVDF(fs.readFileSync(path.join(lib, `appmanifest_${+appid}.acf`), 'utf8')), 'AppState') || {}; } catch (e) { continue; }
    if (+getCI(st, 'StateFlags') & 4) return { steam: true, estado: 'si', bytes: +getCI(st, 'SizeOnDisk') || 0 };
    const hay = +getCI(st, 'BytesDownloaded') || 0, total = +getCI(st, 'BytesToDownload') || 0;
    return { steam: true, estado: 'bajando', pct: total ? Math.min(99, Math.floor((hay / total) * 100)) : 0 };
  }
  return { steam: true, estado: 'no' };
}
// El juego que Steam tiene abierto ahora mismo (0 si ninguno).
async function steamAbierto() {
  if (isWin) {
    const m = /RunningAppID\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(await run('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'RunningAppID']));
    return m ? parseInt(m[1], 16) : 0;
  }
  try {
    let o = parseVDF(fs.readFileSync(path.join(os.homedir(), '.steam', 'registry.vdf'), 'utf8'));
    for (const k of ['Registry', 'HKCU', 'Software', 'Valve', 'Steam']) o = getCI(o, k);
    return +getCI(o, 'RunningAppID') || 0;
  } catch (e) { return 0; }
}
// Programas de Steam que no son juegos.
const STEAM_SKIP = /^(steamworks|proton|steam linux runtime|steamvr|wallpaper engine|soundtrack)/i;
async function scanSteam(cfg) {
  const root = await steamRoot(cfg);
  if (!root) return { found: false, games: [] };
  const names = steamNames(root);
  const games = new Map();
  let users = [];
  try { users = fs.readdirSync(path.join(root, 'userdata')); } catch (e) {}
  for (const u of users) {
    const f = path.join(root, 'userdata', u, 'config', 'localconfig.vdf');
    if (!fs.existsSync(f)) continue;
    try {
      const v = parseVDF(fs.readFileSync(f, 'utf8'));
      const steam = getCI(getCI(getCI(getCI(v, 'UserLocalConfigStore'), 'Software'), 'Valve'), 'Steam');
      const apps = getCI(steam, 'apps') || {};
      for (const [id, a] of Object.entries(apps)) {
        const minutes = +getCI(a, 'Playtime') || 0, last = +getCI(a, 'LastPlayed') || 0;
        const title = names[id];
        if (!minutes || !title || STEAM_SKIP.test(title)) continue;
        const prev = games.get(id);
        games.set(id, { title, minutes: Math.max(minutes, prev ? prev.minutes : 0), last: Math.max(last, prev ? prev.last : 0) });
      }
    } catch (e) { /* localconfig ilegible */ }
  }
  return { found: true, root, games: [...games].map(([appid, g]) => ({ appid, ...g })) };
}

// ---------- RetroArch ----------
// Núcleo de RetroArch → consola de boxshelf (por el nombre de la carpeta del registro).
const CORE_PLATFORM = [
  [/snes9x|bsnes|higan|mesen-s/i, 'snes'], [/mupen64|parallel|n64/i, 'n64'], [/fceumm|nestopia|quicknes|mesen(?!-s)/i, 'nes'],
  [/gambatte|sameboy|gearboy|tgbdual/i, 'gbc'], [/mgba|vba|gpsp|meteor/i, 'gba'], [/melonds|desmume/i, 'nds'], [/citra/i, '3ds'],
  [/dolphin/i, 'gc'], [/swanstation|duckstation|beetle psx|mednafen psx|pcsx|psx/i, 'ps1'], [/lrps2|pcsx2|play!/i, 'ps2'], [/ppsspp/i, 'psp'],
  [/genesis plus|picodrive|blastem|clownmdemu/i, 'md'], [/beetle saturn|mednafen saturn|yabause|kronos|yaba/i, 'saturn'], [/flycast|redream/i, 'dc'],
  [/gearsystem|smsplus/i, 'sms'],
];
const corePlatform = (core) => (CORE_PLATFORM.find(([re]) => re.test(core)) || [null, ''])[1];
// 5.23.0: FinalBurn Neo y MAME apuntan el nombre corto de la ROM (mslug): si es de Neo Geo, se sabe qué juego es.
let romsNeo = null;
function neo(file, core) {
  if (!/final ?burn|fbneo|mame/i.test(core || '')) return {};
  if (!romsNeo) { romsNeo = new Map(); for (const [k, [t, ...o]] of Object.entries(readJSON(path.join(__dirname, 'defaults', 'neogeo-roms.json'), {}))) for (const n of [k, ...o]) romsNeo.set(n, t); }
  const t = romsNeo.get(file.toLowerCase().replace(/\.(zip|7z)$/, '')); return t ? { platform: 'neogeo', title: t } : {};
}
function retroarchRoots(cfg) {
  const c = [cfg.retroarchPath];
  if (isWin) c.push(process.env.APPDATA && path.join(process.env.APPDATA, 'RetroArch'), 'C:\\RetroArch-Win64', 'C:\\RetroArch', 'C:\\Program Files\\RetroArch');
  else c.push(path.join(os.homedir(), '.config', 'retroarch'));
  return c.filter((p) => p && fs.existsSync(p));
}
// "0:12:34" o "12:34:56" → minutos
const hmsToMin = (s) => { const p = String(s || '').split(':').map(Number); return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : 0; };
function scanRetroArch(cfg) {
  const games = [];
  let found = false;
  for (const root of retroarchRoots(cfg)) {
    const logs = path.join(root, 'playlists', 'logs');
    if (!fs.existsSync(logs)) continue;
    found = true;
    const walk = (dir, core, depth) => {
      let ents = [];
      try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of ents) {
        const full = path.join(dir, e.name);
        if (e.isDirectory() && depth < 2) walk(full, e.name, depth + 1);
        else if (/\.lrtl$/i.test(e.name)) {
          const j = readJSON(full, null);
          if (!j) continue;
          const minutes = hmsToMin(j.runtime), last = Date.parse(String(j.last_played || '').replace(' ', 'T'));
          if (minutes > 0) games.push({ file: e.name.replace(/\.lrtl$/i, ''), core: core || '', platform: corePlatform(core || ''), ...neo(e.name.replace(/\.lrtl$/i, ''), core), minutes, last: isNaN(last) ? 0 : last });
        }
      }
    };
    walk(logs, '', 0);
  }
  return { found, games };
}

// ---------- Ventanas de emuladores ----------
const EMULATORS = [
  [/^dolphin/i, 'Dolphin', 'gc'], [/^pcsx2/i, 'PCSX2', 'ps2'], [/^duckstation/i, 'DuckStation', 'ps1'], [/^rpcs3/i, 'RPCS3', 'ps3'],
  [/^ppsspp/i, 'PPSSPP', 'psp'], [/^cemu/i, 'Cemu', 'wiiu'], [/^(ryujinx|yuzu|suyu|sudachi|citron|eden)/i, 'Switch', 'switch'],
  [/^xemu/i, 'xemu', 'xbox'], [/^xenia/i, 'Xenia', 'x360'], [/^melonds/i, 'melonDS', 'nds'], [/^(citra|lime3ds|azahar)/i, '3DS', '3ds'],
  [/^(flycast|redream)/i, 'Dreamcast', 'dc'], [/^mgba/i, 'mGBA', 'gba'], [/^(mesen|nestopia|fceux)/i, 'NES', 'nes'], [/^(snes9x|bsnes)/i, 'SNES', 'snes'],
  [/^(retroarch)/i, 'RetroArch', ''], [/^(shadps4)/i, 'shadPS4', 'ps4'], [/^(vita3k)/i, 'Vita3K', 'psvita'],
];
// Saca el nombre del juego del título de la ventana, quitando el emulador, versiones y datos técnicos.
function titleFromWindow(win, emuName) {
  const parts = String(win).split(/\s+[|\-–—:]\s+|\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
  const noise = new RegExp(`${emuName}|retroarch|dolphin|pcsx2|duckstation|rpcs3|ppsspp|cemu|ryujinx|yuzu|xemu|xenia|melonds|citra|flycast|mgba|vulkan|opengl|direct3d|d3d1\\d|fps|vps|speed|\\d+%|^v?\\d+(\\.\\d+)+|^\\d+$|^[a-f0-9]{7,}$|^\\[?[A-Z]{4}-?\\d{5}\\]?$|^[A-Z]{4}\\d{2}$`, 'i');
  const keep = parts.filter((p) => !noise.test(p) && p.length > 2);
  const t = keep.sort((a, b) => b.length - a.length)[0] || '';
  // Fuera versiones ("v1.2.1") y etiquetas entre paréntesis o corchetes (id del juego, disco, 64-bit…).
  return t.replace(/\s+v\d+(\.\d+)+\b/gi, '').replace(/\s*[([][^)\]]*[)\]]/g, '').trim();
}
async function scanWindows() {
  if (!isWin) return [];
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    'Get-Process | Where-Object { $_.MainWindowTitle } | Select-Object ProcessName, MainWindowTitle | ConvertTo-Json -Compress']);
  let list = [];
  try { list = JSON.parse(out || '[]'); } catch (e) { return []; }
  if (!Array.isArray(list)) list = [list];
  const found = [];
  for (const p of list) {
    const emu = EMULATORS.find(([re]) => re.test(p.ProcessName || ''));
    if (!emu) continue;
    const title = titleFromWindow(p.MainWindowTitle, emu[1]);
    if (title) found.push({ emulator: emu[1], platform: emu[2], title, window: p.MainWindowTitle });
  }
  return found;
}

// ---------- API para la interfaz ----------
let lastPoll = 0, lastSteam = 0, steamCache = { found: false, games: [] }, running = [];

// Una sola consulta a la vez: si la anterior aún no ha acabado, se devuelve su resultado.
let busy = null;
function poll(ctx) {
  if (!busy) busy = doPoll(ctx).finally(() => { busy = null; });
  return busy;
}
async function doPoll(ctx) {
  const cfg = loadCfg(ctx);
  if (!cfg.enabled) return { enabled: false, sessions: [], running: [], sources: {} };
  const st = loadState(ctx);
  const now = Date.now();
  const today = dayOf(now);
  const upsert = (key, data, addMin, absMin) => {
    const s = st.sessions[key] || (st.sessions[key] = { ...data, minutes: 0, first: '', last: '' });
    Object.assign(s, data);
    if (absMin != null) s.minutes = Math.max(s.minutes, Math.round(absMin));
    if (addMin) s.minutes = Math.round((s.minutes + addMin) * 10) / 10;
    return s;
  };

  // Ventanas: suma el tiempo desde la última consulta (como mucho 3 min, por si el PC estuvo dormido).
  const delta = lastPoll ? Math.min(3, (now - lastPoll) / 60000) : 0;
  lastPoll = now;
  running = await scanWindows();
  for (const r of running) {
    const s = upsert(`ventana:${r.emulator}:${r.title.toLowerCase()}`, { source: 'emulador', emulator: r.emulator, platform: r.platform, title: r.title }, delta);
    if (!s.first) s.first = today;
    s.last = today;
  }
  // RetroArch: su propio registro, con el tiempo total.
  const ra = scanRetroArch(cfg);
  for (const g of ra.games) {
    const s = upsert(`retroarch:${g.core}:${g.file.toLowerCase()}`, { source: 'retroarch', emulator: `RetroArch · ${g.core}`, platform: g.platform, title: g.title || g.file }, 0, g.minutes);
    const d = g.last ? dayOf(g.last) : today;
    if (!s.first) s.first = d;
    if (!s.last || d > s.last) s.last = d;
  }
  // Steam: cada 10 minutos basta.
  if (now - lastSteam > 10 * 60000) { lastSteam = now; steamCache = await scanSteam(cfg); }
  for (const g of steamCache.games) {
    const s = upsert(`steam:${g.appid}`, { source: 'steam', emulator: 'Steam', platform: 'pc', title: g.title, appid: g.appid }, 0, g.minutes);
    const d = g.last ? dayOf(g.last * 1000) : today;
    if (!s.first) s.first = d;
    if (!s.last || d > s.last) s.last = d;
  }
  writeJSON(stateFile(ctx), st);
  return {
    enabled: true, minMinutes: cfg.minMinutes,
    sessions: Object.entries(st.sessions).map(([key, s]) => ({ key, ...s })),
    running, sources: { steam: steamCache.found, retroarch: ra.found, windows: isWin },
  };
}
function getConfig(ctx) { return loadCfg(ctx); }
function setConfig(ctx, patch) { const c = { ...loadCfg(ctx), ...(patch || {}) }; writeJSON(cfgFile(ctx), c); return c; }
async function pickFolder(ctx, which) {
  const { dialog, BrowserWindow } = require('electron');
  const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), { properties: ['openDirectory'], title: which === 'steam' ? 'Carpeta de Steam' : 'Carpeta de RetroArch' });
  if (r.canceled || !r.filePaths[0]) return loadCfg(ctx);
  return setConfig(ctx, { [which === 'steam' ? 'steamPath' : 'retroarchPath']: r.filePaths[0] });
}

module.exports = { poll, getConfig, setConfig, pickFolder, steamJuego, steamAbierto, _test: { parseVDF, scanSteam, scanRetroArch, titleFromWindow, hmsToMin, corePlatform } };
