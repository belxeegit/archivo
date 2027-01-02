// relicario 2.5 — RetroAchievements y «Jugar» con tus emuladores (proceso principal).
//
// RetroAchievements: la API web (retroachievements.org/API/API_*.php) con tu usuario y tu clave web
// (retroachievements.org → Settings → Keys). Solo se LEE: tus logros, tu perfil y la lista de juegos con logros de cada
// consola. La sesión para GANAR logros la inicias tú una vez dentro del emulador (RetroArch, Dolphin, PCSX2…): relicario
// nunca guarda tu contraseña.
//
// Jugar: relicario no trae ni descarga ROMs ni emuladores. Busca tus ROMs en la carpeta que elijas (una subcarpeta por
// consola, como la de Skraper) y abre el juego con RetroArch (con el núcleo de esa consola) o con el programa que elijas.
// Se guarda en Relicario-datos/usuario/jugar.json; las listas de RA, en Relicario-datos/retroachievements/.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const API = process.env.RELICARIO_RA_API || 'https://retroachievements.org/API';
const MEDIA = 'https://media.retroachievements.org';
const isWin = process.platform === 'win32';

// Consola de relicario → id de consola en RetroAchievements (solo las que tienen logros).
const RA_CONSOLE = { md: 1, n64: 2, snes: 3, gb: 4, gba: 5, gbc: 6, nes: 7, pce: 8, segacd: 9, '32x': 10, sms: 11, ps1: 12,
  lynx: 13, ngp: 14, gg: 15, gc: 16, nds: 18, ps2: 21, arcade: 27, vb: 28, saturn: 39, dc: 40, psp: 41, ws: 53, neogeo: 27 }; // los de Neo Geo están en Arcade

// Emuladores que se pueden elegir por consola. El primero es el de serie. «core» = núcleo de RetroArch;
// «exe» = programa aparte (lo eliges tú la primera vez) con sus argumentos ({rom} = el archivo del juego).
// «modos» (3.6.1): lo que se añade para abrirlo a pantalla completa o en su ventana cuando lo eliges al meter el juego en la
// consola. «Jugar» a secas sigue usando args tal cual. RetroArch va aparte, en launch().
const RA_CORE = (core, name) => ({ id: 'ra:' + core, kind: 'retroarch', core, name: 'RetroArch', sub: name });
const EXE = (id, name, args, hint, modos) => ({ id: 'exe:' + id, kind: 'exe', name, args, hint, modos });
const DOLPHIN = EXE('dolphin', 'Dolphin', ['-b', '-e', '{rom}'], /^dolphin.*\.exe$/i,
  { completa: ['-b', '-C', 'Dolphin.Display.Fullscreen=True', '-e', '{rom}'], ventana: ['-b', '-C', 'Dolphin.Display.Fullscreen=False', '-e', '{rom}'] });
const PCSX2 = EXE('pcsx2', 'PCSX2', ['-batch', '-fullscreen', '--', '{rom}'], /^pcsx2.*\.exe$/i,
  { ventana: ['-batch', '-nofullscreen', '--', '{rom}'] });
const DUCK = EXE('duckstation', 'DuckStation', ['-batch', '-fullscreen', '--', '{rom}'], /^duckstation.*\.exe$/i,
  { ventana: ['-batch', '-nofullscreen', '--', '{rom}'] });
const PPSSPP = EXE('ppsspp', 'PPSSPP', ['--fullscreen', '{rom}'], /^ppsspp.*\.exe$/i, { ventana: ['--windowed', '{rom}'] });
const MELON = EXE('melonds', 'melonDS', ['{rom}'], /^melonds.*\.exe$/i, { completa: ['-f', '{rom}'] });
const FLYCAST = EXE('flycast', 'Flycast', ['{rom}'], /^flycast.*\.exe$/i,
  { completa: ['-config', 'window:fullscreen=yes', '{rom}'], ventana: ['-config', 'window:fullscreen=no', '{rom}'] });
const EMULATORS = {
  nes: [RA_CORE('mesen_libretro', 'Mesen'), RA_CORE('fceumm_libretro', 'FCEUmm'), RA_CORE('nestopia_libretro', 'Nestopia')],
  snes: [RA_CORE('snes9x_libretro', 'Snes9x'), RA_CORE('bsnes_libretro', 'bsnes')],
  n64: [RA_CORE('mupen64plus_next_libretro', 'Mupen64Plus-Next'), RA_CORE('parallel_n64_libretro', 'ParaLLEl N64')],
  gb: [RA_CORE('gambatte_libretro', 'Gambatte'), RA_CORE('sameboy_libretro', 'SameBoy'), RA_CORE('mgba_libretro', 'mGBA')],
  gbc: [RA_CORE('gambatte_libretro', 'Gambatte'), RA_CORE('sameboy_libretro', 'SameBoy'), RA_CORE('mgba_libretro', 'mGBA')],
  gba: [RA_CORE('mgba_libretro', 'mGBA'), RA_CORE('vbam_libretro', 'VBA-M')],
  nds: [RA_CORE('melondsds_libretro', 'melonDS DS'), RA_CORE('desmume_libretro', 'DeSmuME'), MELON],
  gc: [DOLPHIN, RA_CORE('dolphin_libretro', 'Dolphin')],
  wii: [DOLPHIN, RA_CORE('dolphin_libretro', 'Dolphin')],
  ps1: [RA_CORE('swanstation_libretro', 'SwanStation'), RA_CORE('mednafen_psx_hw_libretro', 'Beetle PSX HW'), DUCK],
  ps2: [PCSX2, RA_CORE('pcsx2_libretro', 'LRPS2')],
  psp: [RA_CORE('ppsspp_libretro', 'PPSSPP'), PPSSPP],
  dc: [RA_CORE('flycast_libretro', 'Flycast'), FLYCAST],
  md: [RA_CORE('genesis_plus_gx_libretro', 'Genesis Plus GX'), RA_CORE('picodrive_libretro', 'PicoDrive')],
  sms: [RA_CORE('genesis_plus_gx_libretro', 'Genesis Plus GX'), RA_CORE('picodrive_libretro', 'PicoDrive')],
  gg: [RA_CORE('genesis_plus_gx_libretro', 'Genesis Plus GX')],
  saturn: [RA_CORE('mednafen_saturn_libretro', 'Beetle Saturn'), RA_CORE('yabasanshiro_libretro', 'YabaSanshiro')],
  pce: [RA_CORE('mednafen_pce_fast_libretro', 'Beetle PCE Fast')],
  arcade: [RA_CORE('fbneo_libretro', 'FinalBurn Neo'), RA_CORE('mame2003_plus_libretro', 'MAME 2003-Plus'), RA_CORE('mame2000_libretro', 'MAME 2000')], // 4.17.0: la recreativa de Tu setup
};
EMULATORS.neogeo = EMULATORS.arcade;
// Nombres de subcarpeta (Skraper, EmulationStation, Recalbox, RetroBat…) de cada consola.
const FOLDERS = { nes: ['nes', 'famicom', 'fc'], snes: ['snes', 'sfc', 'superfamicom', 'supernintendo'], n64: ['n64', 'nintendo64'],
  gb: ['gb', 'gameboy'], gbc: ['gbc', 'gameboycolor'], gba: ['gba', 'gameboyadvance'], nds: ['nds', 'ds'], gc: ['gc', 'gamecube', 'ngc'],
  wii: ['wii'], ps1: ['psx', 'ps1', 'playstation'], ps2: ['ps2', 'playstation2'], psp: ['psp'], dc: ['dreamcast', 'dc'],
  md: ['megadrive', 'genesis', 'md'], sms: ['mastersystem', 'sms'], gg: ['gamegear', 'gg'], saturn: ['saturn'], pce: ['pcengine', 'tg16', 'pce'],
  arcade: ['arcade', 'recreativas', 'recreativa', 'fbneo', 'fbn', 'finalburnneo', 'neogeo', 'mame'],
  neogeo: ['neogeo', 'neogeoaes', 'neogeomvs', 'aes', 'mvs'] };
// 5.23.0: las ROMs de Neo Geo: nombre corto → [título de la ficha, otras versiones del mismo juego…]. Sale de tools/neogeo/generar.py.
let romsNeo = null;
const neoRoms = () => { if (!romsNeo) { romsNeo = new Map(); try { for (const [k, [t, ...otras]] of Object.entries(JSON.parse(fs.readFileSync(path.join(__dirname, 'defaults', 'neogeo-roms.json'), 'utf8')))) for (const n of [k, ...otras]) romsNeo.set(n, { rom: k, title: t }); } catch (e) { /* sin lista */ } } return romsNeo; };
const md5 = (t) => crypto.createHash('md5').update(t).digest('hex');
// 4.17.0: las ROMs de recreativa van en .zip con nombre corto, y el emulador las reconoce por él: no se pueden renombrar. Aquí, cómo se llaman
// de verdad las más conocidas (las demás salen con su nombre corto). NEO: las de Neo Geo, que además piden neogeo.zip en la misma carpeta.
const NEO = { mslug: 'Metal Slug', mslug2: 'Metal Slug 2', mslugx: 'Metal Slug X', mslug3: 'Metal Slug 3', mslug4: 'Metal Slug 4', mslug5: 'Metal Slug 5', kof94: "The King of Fighters '94", kof95: "The King of Fighters '95", kof96: "The King of Fighters '96", kof97: "The King of Fighters '97", kof98: "The King of Fighters '98", kof99: "The King of Fighters '99", kof2000: 'The King of Fighters 2000', kof2001: 'The King of Fighters 2001', kof2002: 'The King of Fighters 2002', kof2003: 'The King of Fighters 2003', fatfury1: 'Fatal Fury', fatfury2: 'Fatal Fury 2', fatfursp: 'Fatal Fury Special', garou: 'Garou: Mark of the Wolves', aof: 'Art of Fighting', samsho: 'Samurai Shodown', samsho2: 'Samurai Shodown II', lastblad: 'The Last Blade', lastbld2: 'The Last Blade 2', pbobblen: 'Puzzle Bobble', pbobbl2n: 'Puzzle Bobble 2', wjammers: 'Windjammers', blazstar: 'Blazing Star', pulstar: 'Pulstar', shocktro: 'Shock Troopers', turfmast: 'Neo Turf Masters', magdrop3: 'Magical Drop III', nam1975: 'NAM-1975', neobombe: 'Neo Bomberman', viewpoin: 'Viewpoint',
  strhoop: 'Street Hoop', maglord: 'Magician Lord', cyberlip: 'Cyber-Lip', superspy: 'The Super Spy', mutnat: 'Mutation Nation', kotm: 'King of the Monsters',
  kotm2: 'King of the Monsters 2', sengoku: 'Sengoku', sengoku2: 'Sengoku 2', sengoku3: 'Sengoku 3', burningf: 'Burning Fight', lbowling: 'League Bowling',
  gpilots: 'Ghost Pilots', joyjoy: 'Puzzled', lresort: 'Last Resort', eightman: 'Eight Man', alpham2: 'Alpha Mission II', ncombat: 'Ninja Combat',
  ncommand: 'Ninja Commando', bjourney: "Blue's Journey", crsword: 'Crossed Swords', trally: 'Thrash Rally', ridhero: 'Riding Hero', roboarmy: 'Robo Army',
  androdun: 'Andro Dunos', bstars: 'Baseball Stars Professional', bstars2: 'Baseball Stars 2', '2020bb': '2020 Super Baseball', socbrawl: 'Soccer Brawl', fbfrenzy: 'Football Frenzy',
  tpgolf: "Top Player's Golf", '3countb': '3 Count Bout', tophuntr: 'Top Hunter: Roddy & Cathy', spinmast: 'Spin Master', ssideki: 'Super Sidekicks', ssideki2: 'Super Sidekicks 2',
  ssideki3: 'Super Sidekicks 3', ssideki4: 'The Ultimate 11', neocup98: "Neo-Geo Cup '98", pspikes2: 'Power Spikes II', fatfury3: 'Fatal Fury 3', rbff1: 'Real Bout Fatal Fury',
  rbffspec: 'Real Bout Fatal Fury Special', rbff2: 'Real Bout Fatal Fury 2', aof2: 'Art of Fighting 2', aof3: 'Art of Fighting 3', samsho3: 'Samurai Shodown III', samsho4: 'Samurai Shodown IV',
  samsho5: 'Samurai Shodown V', samsh5sp: 'Samurai Shodown V Special', svc: 'SNK vs. Capcom: SVC Chaos', savagere: 'Savage Reign', kizuna: 'Kizuna Encounter', wh1: 'World Heroes',
  wh2: 'World Heroes 2', wh2j: 'World Heroes 2 Jet', whp: 'World Heroes Perfect', aodk: 'Aggressors of Dark Kombat', karnovr: "Karnov's Revenge", ninjamas: "Ninja Master's",
  kabukikl: 'Far East of Eden: Kabuki Klash', galaxyfg: 'Galaxy Fight', wakuwak7: 'Waku Waku 7', doubledr: 'Double Dragon (Neo-Geo)', gowcaizr: 'Voltage Fighter Gowcaizer', ragnagrd: 'Ragnagard',
  breakers: 'Breakers', breakrev: 'Breakers Revenge', rotd: 'Rage of the Dragons', matrim: 'Matrimelee', fightfev: 'Fight Fever', sdodgeb: 'Super Dodge Ball',
  shocktr2: 'Shock Troopers: 2nd Squad', nitd: 'Nightmare in the Dark', zedblade: 'Zed Blade', sonicwi2: 'Aero Fighters 2', sonicwi3: 'Aero Fighters 3', s1945p: 'Strikers 1945 Plus',
  preisle2: 'Prehistoric Isle 2', twinspri: 'Twinkle Star Sprites', magdrop2: 'Magical Drop II', miexchng: 'Money Puzzle Exchanger', panicbom: 'Panic Bomber', puzzledp: 'Puzzle De Pon!',
  neomrdo: 'Neo Mr. Do!', zupapa: 'Zupapa!', ganryu: 'Ganryu', bangbead: 'Bang Bead', flipshot: 'Battle Flip Shot', popbounc: "Pop 'n Bounce",
  ctomaday: 'Captain Tomaday', overtop: 'Over Top', neodrift: 'Neo Drift Out', stakwin: 'Stakes Winner', irrmaze: 'The Irritating Maze' };
const ARCADE = { ...NEO, sf2: 'Street Fighter II', sf2ce: 'Street Fighter II: Champion Edition', sf2hf: 'Street Fighter II: Hyper Fighting', ssf2: 'Super Street Fighter II', ssf2t: 'Super Street Fighter II Turbo', sfa: 'Street Fighter Alpha', sfa2: 'Street Fighter Alpha 2', sfa3: 'Street Fighter Alpha 3', sfiii3: 'Street Fighter III: 3rd Strike', pang: 'Pang', bbros: 'Pang (Buster Bros.)', spang: 'Super Pang', pang3: 'Pang! 3', mpang: 'Mighty! Pang', snowbros: 'Snow Bros.', bublbobl: 'Bubble Bobble', rbisland: 'Rainbow Islands', ffight: 'Final Fight', dino: 'Cadillacs and Dinosaurs', punisher: 'The Punisher', captcomm: 'Captain Commando', ghouls: "Ghouls'n Ghosts", gng: "Ghosts'n Goblins", strider: 'Strider', '1942': '1942', '1943': '1943', '19xx': '19XX', mvsc: 'Marvel vs. Capcom', xmvsf: 'X-Men vs. Street Fighter', vsav: 'Vampire Savior', tmnt: 'Teenage Mutant Ninja Turtles', simpsons: 'The Simpsons', xmen: 'X-Men', contra: 'Contra', gradius: 'Gradius', mk: 'Mortal Kombat', mk2: 'Mortal Kombat II', ddragon: 'Double Dragon', rtype: 'R-Type', outrun: 'Out Run', goldnaxe: 'Golden Axe', altbeast: 'Altered Beast', shinobi: 'Shinobi', pacman: 'Pac-Man', mspacman: 'Ms. Pac-Man', galaga: 'Galaga', dkong: 'Donkey Kong', dkongjr: 'Donkey Kong Junior', frogger: 'Frogger', digdug: 'Dig Dug', invaders: 'Space Invaders', asteroid: 'Asteroids', tetris: 'Tetris', arkanoid: 'Arkanoid', ddonpach: 'DoDonPachi' };
// Archivos de sistema que van con las ROMs y no son juegos.
const ARCADE_BIOS = /^(neogeo|neocdz?|pgm|qsound|qsound_hle|skns|isgsm|decocass|cchip|ym2608|nmk004|bubsys|midssio|namcoc\d+|coleco|msx|spec\w*|fdsbios|channelf|ngp|awbios|naomi|hikaru|cvs|cps\w*|konamigx|megaplay|megatech|stvbios|coh\w+|taitofx1|acpsx|atpsx|atarisy1|alg_bios|playch10|nss|segas\w*|kviper|hng64|crysbios|macsbios)$/i;
const ROM_EXT = new Set(['.nes', '.unf', '.unif', '.fds', '.sfc', '.smc', '.fig', '.swc', '.z64', '.n64', '.v64', '.gb', '.gbc', '.gba', '.nds',
  '.iso', '.cue', '.chd', '.gcm', '.rvz', '.ciso', '.gcz', '.wbfs', '.cso', '.pbp', '.m3u', '.gdi', '.cdi', '.md', '.gen', '.smd', '.bin',
  '.sms', '.gg', '.pce', '.zip', '.7z', '.elf', '.dol']);

// 4.17.1: lo que hay dentro de un .zip, sin descomprimirlo: [{ name, crc }]. [] si no se puede leer.
function zipLista(file) {
  let fd; try {
    fd = fs.openSync(file, 'r'); const n = fs.fstatSync(fd).size, cola = Buffer.alloc(Math.min(n, 65557)); fs.readSync(fd, cola, 0, cola.length, n - cola.length);
    let e = cola.length - 22; while (e >= 0 && cola.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) return [];
    const d = Buffer.alloc(Math.min(cola.readUInt32LE(e + 12), n)), l = []; fs.readSync(fd, d, 0, d.length, cola.readUInt32LE(e + 16));
    for (let p = 0; p + 46 <= d.length && d.readUInt32LE(p) === 0x02014b50;) { const k = d.readUInt16LE(p + 28); l.push({ name: d.toString('latin1', p + 46, p + 46 + k).split('/').pop().toLowerCase(), crc: d.readUInt32LE(p + 16) }); p += 46 + k + d.readUInt16LE(p + 30) + d.readUInt16LE(p + 32); }
    return l;
  } catch (e) { return []; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

function createRetro({ net, dataDir, log = () => {}, version = '', accounts, win }) {
  const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  const write = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(d)); fs.renameSync(f + '.tmp', f); };
  const raDir = () => path.join(dataDir(), 'retroachievements');
  const cfgFile = () => path.join(dataDir(), 'usuario', 'jugar.json');
  const cfg = () => ({ romRoot: '', romDirs: {}, emus: {}, exes: {}, retroarch: '', ...read(cfgFile(), {}) });
  const setCfg = (patch) => { const c = { ...cfg(), ...patch }; write(cfgFile(), c); romIndex.clear(); return c; };

  // ---------- RetroAchievements ----------
  const who = () => { const e = accounts(); return { user: e.RELICARIO_RA_USER || '', key: e.RELICARIO_RA_KEY || '' }; };
  const ready = () => { const w = who(); return !!(w.user && w.key); };
  async function call(name, params = {}) {
    const w = who();
    if (!w.user || !w.key) throw new Error('Pon tu usuario y tu clave web de RetroAchievements en Ajustes → Cuentas.');
    const q = new URLSearchParams({ y: w.key, ...params });
    const r = await net.fetch(`${API}/API_${name}.php?${q}`, { headers: { 'User-Agent': 'Relicario/' + version }, signal: AbortSignal.timeout(60e3) })
      .catch((e) => { throw e && e.name === 'TimeoutError' ? new Error('RetroAchievements no contesta.') : e; });
    if (r.status === 401 || r.status === 403) throw new Error('RetroAchievements no acepta la clave. Revísala en Ajustes → Cuentas.');
    if (r.status === 429) throw new Error('RetroAchievements pide esperar un poco.');
    if (!r.ok) throw new Error('RetroAchievements respondió ' + r.status);
    return r.json();
  }
  // Solo imágenes de RetroAchievements: una dirección de otro sitio no se pide.
  const img = (p) => (!p ? '' : /^(https?:)?\/\//i.test(p) ? (/^https:\/\/([\w-]+\.)*retroachievements\.org\//i.test(p) ? p : '') : MEDIA + (p.startsWith('/') ? '' : '/') + p);

  // Lista de juegos con logros de una consola (se guarda 7 días). Lleva las huellas (MD5) para reconocer tu ROM.
  const lists = new Map();
  async function consoleList(platform, force) {
    if (platform === 'neogeo') platform = 'arcade'; // la misma lista
    const cid = RA_CONSOLE[platform];
    if (!cid) return [];
    if (!force && lists.has(platform)) return lists.get(platform);
    const f = path.join(raDir(), 'consolas', platform + '.json');
    const have = read(f, null);
    if (!force && have && Date.now() - have.at < 7 * 864e5) { lists.set(platform, have.games); return have.games; }
    try {
      const j = await call('GetGameList', { i: cid, f: 1, h: 1 });
      const games = (Array.isArray(j) ? j : []).filter((x) => x && x.ID && !/^~|\[subset/i.test(x.Title || ''))
        .map((x) => ({ id: x.ID, title: x.Title, n: x.NumAchievements || 0, pts: x.Points || 0, icon: img(x.ImageIcon), hashes: (x.Hashes || []).map((h) => String(h).toLowerCase()) }));
      write(f, { at: Date.now(), games });
      lists.set(platform, games);
      return games;
    } catch (e) { log('RetroAchievements lista', platform, e.message); const g = (have && have.games) || []; lists.set(platform, g); return g; }
  }
  // 5.23.0: de la lista de Arcade, los de Neo Geo. Allí la huella es la del nombre de la ROM; cada uno sale con su nombre corto, que es como se
  // llama su versión en la ficha. Los que no casan por huella, por título.
  function indexNeo(list) {
    const por = new Map(), out = []; for (const g of list) for (const h of g.hashes) if (!por.has(h)) por.set(h, g);
    const tit = new Map(); for (const g of list) for (const t of String(g.title).split(/\s+\|\s+/)) if (!tit.has(norm(t))) tit.set(norm(t), g);
    const de = new Map(); for (const [n, { rom, title }] of neoRoms()) { const g = por.get(md5(n)); if (g && (n === rom || !de.has(rom))) de.set(rom, g); else if (!de.has(rom) && !g) de.set(rom, null); if (!de.get(rom)) de.set(rom, tit.get(norm(title)) || null); }
    for (const [rom, g] of de) if (g) out.push([g.id, g.title, g.n, g.pts, g.icon, rom]); return out;
  }
  // Para la ventana: id, título, nº de logros e icono (sin huellas, que pesan).
  async function index(platforms) {
    const out = {};
    if (!ready()) return out;
    for (const p of platforms || []) if (p === 'neogeo') out[p] = indexNeo(await consoleList(p)); else if (RA_CONSOLE[p]) out[p] = (await consoleList(p)).map((g) => [g.id, g.title, g.n, g.pts, g.icon]);
    return out;
  }

  const progCache = new Map();
  async function game(raId, force) {
    const k = String(raId);
    const c = progCache.get(k);
    if (!force && c && Date.now() - c.at < 5 * 60e3) return c.data;
    const j = await call('GetGameInfoAndUserProgress', { g: raId, u: who().user, a: 1 });
    const achs = Object.values(j.Achievements || {}).sort((a, b) => (a.DisplayOrder || 0) - (b.DisplayOrder || 0) || a.ID - b.ID)
      .map((a) => ({ id: a.ID, title: a.Title, desc: a.Description, pts: a.Points || 0, ratio: a.TrueRatio || 0, type: a.type || '',
        awarded: a.NumAwarded || 0, badge: `${MEDIA}/Badge/${a.BadgeName}.png`, lock: `${MEDIA}/Badge/${a.BadgeName}_lock.png`,
        date: a.DateEarnedHardcore || a.DateEarned || '', hard: !!a.DateEarnedHardcore }));
    const data = { id: j.ID, title: j.Title, console: j.ConsoleName, icon: img(j.ImageIcon), players: j.NumDistinctPlayers || 0,
      total: j.NumAchievements || achs.length, got: j.NumAwardedToUser || 0, gotHard: j.NumAwardedToUserHardcore || 0,
      award: j.HighestAwardKind || '', awardDate: j.HighestAwardDate || '', guide: j.GuideURL || '', achs };
    progCache.set(k, { at: Date.now(), data });
    return data;
  }

  // Tu perfil: puntos, juegos dominados, logros y los últimos que has ganado (30 días).
  async function profile(force) {
    const f = path.join(raDir(), 'perfil.json');
    const have = read(f, null);
    if (!force && have && have.user === who().user && Date.now() - have.at < 30 * 60e3) return have;
    if (!ready()) return null;
    try {
      const u = who().user;
      const [p, aw, rec] = await Promise.all([call('GetUserProfile', { u }), call('GetUserAwards', { u }).catch(() => ({})),
        call('GetUserRecentAchievements', { u, m: 60 * 24 * 30 }).catch(() => [])]);
      const out = { at: Date.now(), user: p.User || u, pic: img(p.UserPic), points: p.TotalPoints || 0, softPoints: p.TotalSoftcorePoints || 0,
        mastered: aw.MasteryAwardsCount || 0, beaten: aw.BeatenHardcoreAwardsCount || 0, motto: p.Motto || '',
        recent: (Array.isArray(rec) ? rec : []).slice(0, 12).map((a) => ({ title: a.Title, game: a.GameTitle, gameId: a.GameID, pts: a.Points || 0,
          badge: img(a.BadgeURL) || `${MEDIA}/Badge/${a.BadgeName}.png`, date: a.Date || '', hard: !!a.HardcoreMode })) };
      try { const s = await call('GetUserSummary', { u, g: 0, a: 0 }); out.rank = +s.Rank || 0; } catch (e) { /* sin rango */ }
      write(f, out);
      return out;
    } catch (e) { log('RetroAchievements perfil:', e.message); return have ? { ...have, error: e.message } : { error: e.message }; }
  }

  // 5.9.0: todos los logros que has ganado, para la pared de Logros. Se guardan; después solo se piden los nuevos.
  // RetroAchievements manda como mucho 500 de una vez: si salen 500, se parte el tiempo en dos y se pide cada mitad.
  // Va del más antiguo al más nuevo y con un tope de peticiones: «hasta» dice hasta cuándo está completo, y la próxima vez se sigue desde ahí.
  async function rango(u, desde, t) {
    const l = [], cola = [[desde, t]];
    let hasta = desde;
    for (let n = 0; cola.length && n < 200; n++) {
      const [a, b] = cola.shift(), r = await call('GetAchievementsEarnedBetween', { u, f: a, t: b });
      const x = Array.isArray(r) ? r : [];
      if (x.length >= 500 && b > a) { const m = Math.floor((a + b) / 2); cola.unshift([a, m], [m + 1, b]); continue; }
      l.push(...x); hasta = b;
    }
    return { l, hasta };
  }
  // De una en una: dos a la vez escribirían el mismo archivo y la última borraría lo de la otra.
  let turno = Promise.resolve();
  const ganados = (force) => (turno = turno.catch(() => 0).then(() => pideGanados(force)));
  async function pideGanados(force) {
    if (!ready()) return null;
    const u = who().user, f = path.join(raDir(), 'ganados.json'), leido = read(f, null), have = leido && leido.user === u ? leido : null;
    if (!force && have && Date.now() - have.at < 30 * 60e3) return have;
    try {
      const t = Math.floor(Date.now() / 1000), { l: nuevos, hasta } = await rango(u, have ? Math.floor(have.at / 1000) - 86400 : Date.UTC(2012, 0, 1) / 1000, t + 60);
      const m = new Map(((have && have.achs) || []).map((a) => [a.id, a]));
      for (const a of nuevos) {
        const ya = m.get(a.AchievementID), hard = !!+a.HardcoreMode;
        m.set(a.AchievementID, { id: a.AchievementID, title: a.Title || '', desc: a.Description || '', pts: a.Points || 0, game: a.GameTitle || '', gameId: a.GameID, console: a.ConsoleName || '',
          badge: img(a.BadgeURL) || `${MEDIA}/Badge/${a.BadgeName}.png`, date: ya && ya.date < a.Date ? ya.date : a.Date || '', hard: hard || !!(ya && ya.hard) });
      }
      const out = { user: u, at: Math.min(t, hasta) * 1000, achs: [...m.values()].sort((a, b) => String(b.date).localeCompare(String(a.date))) };
      write(f, out);
      return out;
    } catch (e) { log('RetroAchievements ganados:', e.message); return have ? { ...have, aviso: e.message } : { error: e.message }; }
  }

  // ---------- Tus ROMs ----------
  const exists = (p) => { try { return !!p && fs.existsSync(p); } catch (e) { return false; } };
  function romDir(platform) {
    const c = cfg();
    if (c.romDirs[platform]) return c.romDirs[platform];
    if (!c.romRoot || !exists(c.romRoot)) return '';
    let ents = [];
    try { ents = fs.readdirSync(c.romRoot, { withFileTypes: true }); } catch (e) { return ''; }
    const want = FOLDERS[platform] || [platform];
    const d = ents.find((e) => e.isDirectory() && want.includes(norm(e.name)));
    return d ? path.join(c.romRoot, d.name) : '';
  }
  const titleKeys = (t) => {
    const s = String(t || '');
    const a = s.replace(/\s*[([][^)\]]*[)\]]/g, '');
    const the = a.replace(/^(.*?),\s*the\b/i, 'the $1');
    return [...new Set([a, the, the.replace(/^the\s+/i, '')].map(norm).filter(Boolean))];
  };
  // 5.23.0: las de Neo Geo valen en su carpeta o en la de recreativas, y solo cuentan las que se conocen por su nombre corto.
  // exact: nombre corto → archivo; si solo tienes otra versión del juego (mslug3h), vale por la principal.
  function scanNeo() {
    const dir = romDir('neogeo'), exact = new Map(), otras = [], l = neoRoms();
    for (const d of new Set([dir, romDir('arcade')].filter(Boolean))) for (const [, f] of recorre(d)) { const n = path.basename(f).replace(/\.\w+$/, '').toLowerCase(), q = l.get(n); if (!q || !/\.(zip|7z)$/i.test(f)) continue; if (!exact.has(n)) exact.set(n, f); if (q.rom !== n) otras.push([q.rom, f]); }
    const n = new Set([...exact.keys()].map((k) => l.get(k).rom)).size; for (const [k, f] of otras) if (!exact.has(k)) exact.set(k, f);
    return { dir: dir || (n ? romDir('arcade') : ''), exact, loose: new Map(), n };
  }
  const romIndex = new Map(); // consola → { files: Map(clave → ruta), n }
  function scanRoms(platform) {
    if (romIndex.has(platform)) return romIndex.get(platform);
    if (platform === 'neogeo') { const q = scanNeo(); romIndex.set(platform, q); return q; }
    const dir = romDir(platform), { exact, loose, n } = dir ? recorreTodo(dir) : { exact: new Map(), loose: new Map(), n: 0 };
    const r = { dir, exact, loose, n };
    romIndex.set(platform, r);
    return r;
  }
  const recorre = (dir) => recorreTodo(dir).exact;
  function recorreTodo(dir) {
    const exact = new Map(), loose = new Map();
    let n = 0;
    const walk = (d, depth) => {
      let ents = [];
      try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
      const names = new Set(ents.map((e) => e.name.toLowerCase()));
      for (const e of ents) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) { if (depth < 3 && !/^(media|images|videos|manuals|downloaded_|skraper)/i.test(e.name)) walk(full, depth + 1); continue; }
        const ext = path.extname(e.name).toLowerCase();
        if (!ROM_EXT.has(ext)) continue;
        const stem = e.name.slice(0, -ext.length);
        // El .bin de un .cue no es el juego (el .cue sí); igual con las pistas «(Track 2)».
        if (ext === '.bin' && (names.has(stem.toLowerCase() + '.cue') || /\(track \d+\)/i.test(stem))) continue;
        const k = norm(stem);
        if (!exact.has(k)) { exact.set(k, full); n++; }
        for (const kl of titleKeys(stem)) if (!loose.has(kl)) loose.set(kl, full);
      }
    };
    walk(dir, 0);
    return { exact, loose, n };
  }
  // g = { platform, title, versions: [nombres No-Intro], prefer: nombre de la versión elegida }
  function findRom(g) {
    const ix = scanRoms(g.platform);
    if (!ix.n && g.platform !== 'arcade') return '';
    if (g.platform === 'arcade') return ix.exact.get(norm(g.prefer)) || scanRoms('neogeo').exact.get(norm(g.prefer)) || ''; // por su nombre corto y nada más
    if (g.platform === 'neogeo') { for (const v of [g.prefer, ...(g.versions || [])]) { const f = ix.exact.get(String(v || '').toLowerCase()); if (f) return f; } return ''; }
    const names = [g.prefer, ...(g.versions || [])].filter(Boolean);
    for (const v of names) { const f = ix.exact.get(norm(v)); if (f) return f; }
    for (const v of [...names, g.title]) for (const k of titleKeys(v)) { const f = ix.loose.get(k); if (f) return f; }
    return '';
  }

  const sistemas = () => { const ra = retroarchExe(); return ra ? [path.join(path.dirname(ra), 'system'), path.join(path.dirname(ra), 'system', 'fbneo')] : []; };
  // 4.17.1: juegos de Neo Geo del set antiguo (MAME 0.37b5: mslug_c1.rom, neo-geo.rom…). FinalBurn Neo no los abre, porque pide otros volcados, y
  // MAME 2000 sí. Solo cuenta si ningún neogeo.zip a mano trae el archivo que FinalBurn Neo necesita (sfix.sfix, por su CRC).
  function setAntiguo(rom) {
    if (!/\.zip$/i.test(rom) || !(NEO[path.basename(rom).slice(0, -4).toLowerCase()] || neoRoms().has(path.basename(rom).slice(0, -4).toLowerCase())) || !zipLista(rom).some((x) => /\.rom$/.test(x.name))) return false;
    const [suyo, ...otros] = [path.dirname(rom), ...sistemas()].map((d) => zipLista(path.join(d, 'neogeo.zip')));
    return suyo.some((x) => x.name === 'neo-geo.rom') && ![suyo, ...otros].some((l) => l.some((x) => x.crc === 0xc2ea0cfd));
  }
  // 4.17.0: los juegos de recreativa que tienes. falta: el archivo de sistema que pide y no está. ficha: el juego de Neo Geo que es (5.23.0).
  function maquinas() {
    romIndex.delete('arcade'); romIndex.delete('neogeo'); const ix = scanRoms('arcade'), nx = scanRoms('neogeo'), l = [], ya = new Set(), sis = sistemas(); // el de Neo Geo vale con las ROMs o en la carpeta «system» de RetroArch
    for (const f of new Set([...ix.exact.values(), ...nx.exact.values()])) {
      if (!/\.(zip|7z)$/i.test(f)) continue; const n = path.basename(f).replace(/\.\w+$/, ''), k = n.toLowerCase(); if (ARCADE_BIOS.test(k) || ya.has(k)) continue; ya.add(k); const q = neoRoms().get(k);
      l.push({ rom: n, title: ARCADE[k] || (q && q.title) || n, ...(q ? { ficha: 'neogeo-' + q.rom } : {}), falta: (NEO[k] || q) && ![path.dirname(f), ...sis].some((d) => ['.zip', '.7z'].some((e) => exists(path.join(d, 'neogeo' + e)))) ? 'neogeo.zip' : '' });
    }
    return { dir: ix.dir || nx.dir, juegos: l.sort((a, b) => a.title.localeCompare(b.title, 'es', { numeric: true })) };
  }

  // 2.19.9 «Tus juegos»: de una lista de fichas, las que tienen ROM. Cada archivo cuenta para una sola ficha
  // (la primera que lo encuentra por su nombre exacto; si no, por título), así no salen juegos repetidos.
  // Devuelve { ids: [id…], files: {consola: nº de ROMs en su carpeta}, loose: {consola: ROMs sin ficha} }.
  function owned(list) {
    const byFile = new Map(), got = new Set(), files = {}, loose = {};
    const all = (list || []).filter((g) => g && g.id && g.platform);
    // Primero las que casan por nombre exacto (más fiables), luego por título.
    for (const exactOnly of [true, false]) {
      for (const g of all) {
        const ix = scanRoms(g.platform);
        files[g.platform] = ix.n;
        if (!ix.n || got.has(g.id)) continue;
        let f = '';
        if (exactOnly) { for (const v of [g.prefer, ...(g.versions || [])].filter(Boolean)) { f = ix.exact.get(norm(v)); if (f) break; } }
        else f = findRom(g);
        if (f && !byFile.has(f)) { byFile.set(f, g.id); got.add(g.id); }
      }
    }
    for (const p of Object.keys(files)) {
      const mine = new Set(scanRoms(p).exact.values());
      loose[p] = [...mine].filter((f) => !byFile.has(f)).length;
    }
    return { ids: [...got], files, loose };
  }

  // Huella de RetroAchievements de una ROM de cartucho (MD5 con las cabeceras quitadas como hace rcheevos).
  function romHash(platform, file) {
    try {
      const ext = path.extname(file).toLowerCase();
      if (platform === 'neogeo' || platform === 'arcade') return md5(path.basename(file).slice(0, -ext.length).toLowerCase()); // en las de recreativa, la del nombre
      if (['.zip', '.7z', '.iso', '.cue', '.chd', '.rvz', '.gcm', '.cso', '.pbp', '.m3u', '.gdi', '.cdi', '.wbfs', '.ciso', '.gcz'].includes(ext)) return '';
      const st = fs.statSync(file);
      if (st.size > 72 * 1024 * 1024) return '';
      let b = fs.readFileSync(file);
      if (platform === 'nes' && b.slice(0, 4).toString('binary') === 'NES\x1a') b = b.slice(16);
      if (platform === 'snes' && b.length % 1024 === 512) b = b.slice(512);
      if (platform === 'n64' && b.length >= 4) {
        const m = b.readUInt32BE(0);
        if (m === 0x37804012) { b = Buffer.from(b); for (let i = 0; i + 1 < b.length; i += 2) { const t = b[i]; b[i] = b[i + 1]; b[i + 1] = t; } }
        else if (m === 0x40123780) { b = Buffer.from(b); for (let i = 0; i + 3 < b.length; i += 4) { const t0 = b[i], t1 = b[i + 1]; b[i] = b[i + 3]; b[i + 1] = b[i + 2]; b[i + 2] = t1; b[i + 3] = t0; } }
      }
      return crypto.createHash('md5').update(b).digest('hex');
    } catch (e) { return ''; }
  }
  // Juego de RA que corresponde a tu ROM (por su huella). 0 si no se sabe.
  async function matchRom(platform, file) {
    if (!ready() || !RA_CONSOLE[platform] || !file) return 0;
    const h = romHash(platform, file);
    if (!h) return 0;
    const hit = (await consoleList(platform)).find((x) => x.hashes.includes(h));
    return hit ? hit.id : 0;
  }

  // ---------- Emuladores ----------
  function retroarchExe() {
    const c = cfg();
    const exe = isWin ? 'retroarch.exe' : 'retroarch';
    const cands = [process.env.RELICARIO_RETROARCH, c.retroarch, ...(c.retroarchDir ? [path.join(c.retroarchDir, exe)] : [])];
    try { const d = read(path.join(dataDir(), 'usuario', 'deteccion-ajustes.json'), {}); if (d.retroarchPath) cands.push(path.join(d.retroarchPath, exe)); } catch (e) { /* nada */ }
    if (isWin) cands.push(process.env.APPDATA && path.join(process.env.APPDATA, 'RetroArch', exe), 'C:\\RetroArch-Win64\\' + exe, 'C:\\RetroArch\\' + exe,
      'C:\\Program Files\\RetroArch\\' + exe, 'C:\\Program Files (x86)\\RetroArch\\' + exe);
    else cands.push('/usr/bin/retroarch', '/usr/local/bin/retroarch');
    return cands.find((p) => exists(p)) || '';
  }
  const emuOf = (platform) => {
    const list = EMULATORS[platform] || [], c = cfg().emus;
    const id = c[platform] || (platform === 'neogeo' ? c.arcade : ''); // si no dices otra cosa, el mismo que la recreativa
    return list.find((e) => e.id === id) || list[0] || null;
  };
  // El de este juego: si no has elegido tú otro en Ajustes, los de Neo Geo antiguos van con MAME 2000.
  const emuDe = (platform, rom) => (/^(arcade|neogeo)$/.test(platform) && !cfg().emus[platform] && !cfg().emus.arcade && rom && setAntiguo(rom) ? EMULATORS.arcade.find((e) => e.id === 'ra:mame2000_libretro') : emuOf(platform));
  function corePath(ra, core) {
    const ext = isWin ? '.dll' : process.platform === 'darwin' ? '.dylib' : '.so';
    const dirs = [path.join(path.dirname(ra), 'cores')];
    if (!isWin) dirs.push(path.join(require('os').homedir(), '.config', 'retroarch', 'cores'), '/usr/lib/libretro', '/usr/lib/x86_64-linux-gnu/libretro');
    return dirs.map((d) => path.join(d, core + ext)).find((p) => exists(p)) || '';
  }
  // Qué haría «Jugar» con este juego: { ok, rom, emu, why }
  function plan(g) {
    if (!emuOf(g.platform)) return { ok: false, why: 'noemu' };
    const rom = findRom(g), emu = emuDe(g.platform, rom);
    const base = { emu: { id: emu.id, name: emu.name, sub: emu.sub || '' }, rom, romName: rom ? path.basename(rom) : '', ach: !!RA_CONSOLE[g.platform] };
    if (!rom) return { ...base, ok: false, why: romDir(g.platform) ? 'norom' : 'nodir' };
    if (emu.kind === 'retroarch') {
      const ra = retroarchExe();
      if (!ra) return { ...base, ok: false, why: 'noretroarch' };
      if (!corePath(ra, emu.core)) return { ...base, ok: false, why: 'nocore', core: emu.core };
      return { ...base, ok: true };
    }
    const exe = cfg().exes[emu.id];
    return exists(exe) ? { ...base, ok: true } : { ...base, ok: false, why: 'noexe' };
  }
  const running = new Map();
  let ultimo = null;
  const vivo = () => !!ultimo && ultimo.exitCode === null && ultimo.signalCode === null;
  const pid = () => (vivo() ? ultimo.pid : 0);
  // Cierre educado, como pulsar la X: el emulador guarda la partida antes de salir.
  function cierra() { if (!vivo()) return false; if (isWin) spawn('taskkill', ['/PID', String(ultimo.pid)], { windowsHide: true, stdio: 'ignore' }); else ultimo.kill('SIGTERM'); return true; }
  // RetroArch: -f lo abre a pantalla completa; para la ventana no hay argumento y se le pasa un ajuste añadido, solo si el
  // suyo está a pantalla completa. Con config_save_on_exit en «false» ese ajuste no se queda guardado en su configuración.
  function modoRetroarch(exe, modo, plat) {
    if (modo === 'escena') { // ventana sin marco ni menú, que siga aunque no esté delante, y sin tocar su configuración
      const port = ['gb', 'gbc', 'gba', 'nds'].includes(plat), f = path.join(dataDir(), 'usuario', port ? 'retroarch-escena-portatil.cfg' : 'retroarch-escena.cfg'); fs.mkdirSync(path.dirname(f), { recursive: true });
      // 4.17.1: sin la tecla F, que en RetroArch pone la pantalla completa: rehace la ventana y la imagen deja de llegar (se oye, pero se ve en negro).
      fs.writeFileSync(f, ['input_toggle_fullscreen = "nul"', 'video_fullscreen = "false"', 'video_windowed_fullscreen = "false"', 'video_window_show_decorations = "false"', 'video_window_save_positions = "false"', 'video_window_custom_size_enable = "false"', 'video_scale = "3"',
        'ui_menubar_enable = "false"', 'pause_nonactive = "false"', 'suspend_screensaver_enable = "true"',
        // En las portátiles la imagen tiene que llegar con la forma de su pantalla: la proporción del propio juego (22), sin marcos ni franjas.
        ...(port ? ['aspect_ratio_index = "22"', 'video_scale_integer = "false"', 'input_overlay_enable = "false"'] : []), 'config_save_on_exit = "false"'].join('\n') + '\n');
      return ['--appendconfig=' + f];
    }
    if (modo === 'completa') return ['-f'];
    if (modo !== 'ventana') return [];
    const suyo = [path.join(path.dirname(exe), 'retroarch.cfg'), ...(isWin ? [] : [path.join(require('os').homedir(), '.config', 'retroarch', 'retroarch.cfg')])].find((p) => exists(p));
    try { if (suyo && !/^\s*video_fullscreen\s*=\s*"?true/m.test(fs.readFileSync(suyo, 'utf8'))) return []; } catch (e) { /* no se puede leer: se le dice */ }
    const f = path.join(dataDir(), 'usuario', 'retroarch-ventana.cfg');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, 'video_fullscreen = "false"\nconfig_save_on_exit = "false"\n');
    return ['--appendconfig=' + f];
  }
  // modo: '' (como siempre), 'completa' o 'ventana'.
  function launch(g, modo) {
    const p = plan(g);
    if (!p.ok) return p;
    const emu = emuDe(g.platform, p.rom);
    let exe, args;
    if (emu.kind === 'retroarch') { exe = retroarchExe(); args = ['-L', corePath(exe, emu.core), ...modoRetroarch(exe, modo, g.platform), p.rom]; }
    else { exe = cfg().exes[emu.id]; args = ((emu.modos && emu.modos[modo]) || emu.args).map((a) => (a === '{rom}' ? p.rom : a)); }
    const t0 = Date.now();
    let child;
    try { child = spawn(exe, args, { cwd: path.dirname(exe), detached: false, windowsHide: false, stdio: 'ignore' }); }
    catch (e) { return { ...p, ok: false, why: 'error', error: e.message }; }
    running.set(g.id, child); ultimo = child;
    log('Jugar:', g.title, '→', emu.name, emu.sub || '', modo || '', p.rom);
    let done = false;
    const end = (err) => {
      if (done) return; done = true;
      running.delete(g.id);
      const w = win(); if (w && !w.isDestroyed()) w.webContents.send('jugar-cerrado', { id: g.id, minutes: Math.round((Date.now() - t0) / 6e4), error: err || '' });
    };
    child.on('error', (e) => end(e.message));
    child.on('exit', () => end(''));
    return { ...p, ok: true, started: true };
  }

  // ---------- Ajustes → Emuladores y ROMs ----------
  function overview(platforms) {
    const c = cfg();
    return {
      ready: ready(), user: who().user, romRoot: c.romRoot, retroarch: retroarchExe(),
      rows: (platforms || []).filter((p) => EMULATORS[p]).map((p) => {
        const e = emuOf(p), ix = scanRoms(p);
        return { platform: p, emu: e.id, emuName: e.name, emuSub: e.sub || '', exe: e.kind === 'exe' ? c.exes[e.id] || '' : '', dir: ix.dir,
          own: !!c.romDirs[p], n: ix.n, ach: !!RA_CONSOLE[p], options: EMULATORS[p].map((x) => ({ id: x.id, name: x.name, sub: x.sub || '' })) };
      }),
    };
  }
  function setEmu(platform, id) { const c = cfg(); setCfg({ emus: { ...c.emus, [platform]: id } }); return true; }
  async function pick(kind, platform) {
    const { dialog, BrowserWindow } = require('electron');
    const w = BrowserWindow.getFocusedWindow() || win();
    const c = cfg();
    if (kind === 'root' || kind === 'dir') {
      const r = await dialog.showOpenDialog(w, { properties: ['openDirectory'], title: kind === 'root' ? 'Carpeta de tus ROMs (con una subcarpeta por consola)' : 'Carpeta de las ROMs de esta consola' });
      if (r.canceled || !r.filePaths[0]) return false;
      if (kind === 'root') setCfg({ romRoot: r.filePaths[0] }); else setCfg({ romDirs: { ...c.romDirs, [platform]: r.filePaths[0] } });
      return true;
    }
    if (kind === 'retroarch' || kind === 'exe') {
      const emu = kind === 'exe' ? emuOf(platform) : null;
      const r = await dialog.showOpenDialog(w, { properties: ['openFile'], title: kind === 'retroarch' ? 'Elige retroarch.exe' : `Elige el programa de ${emu.name}`,
        filters: isWin ? [{ name: 'Programas', extensions: ['exe'] }] : [] });
      if (r.canceled || !r.filePaths[0]) return false;
      if (kind === 'retroarch') setCfg({ retroarch: r.filePaths[0] }); else setCfg({ exes: { ...c.exes, [emu.id]: r.filePaths[0] } });
      return true;
    }
    if (kind === 'cleardir') { const d = { ...c.romDirs }; delete d[platform]; setCfg({ romDirs: d }); return true; }
    return false;
  }

  return { ready, index, game, profile, ganados, findRom, owned, maquinas, matchRom, plan, launch, vivo, pid, cierra, overview, setEmu, pick, rescan: () => romIndex.clear(),
    _test: { romHash, titleKeys, norm, scanRoms } };
}

module.exports = { createRetro, RA_CONSOLE, EMULATORS };
