// boxshelf — Perfil y logros. Los logros desbloquean avatares de personajes míticos.
// Usa el Diario (diary.js) y el resumen (wrapped.js). Datos en Relicario-datos/usuario/perfil.json:
//   { "name": "Juanjo", "avatar": "link", "console": "" (vacío = la que más juegas),
//     "unlocked": { "<id del logro>": "2026-12-03" } }
//
// Imágenes de los personajes: la app no trae ninguna (son de sus dueños). Pon la tuya en
// Relicario-datos/usuario/avatares/<id>.png (o .jpg / .webp), por ejemplo link.png o samus.jpg.
// Si no hay imagen, se pinta un marcador con las iniciales y el color del personaje.
//
// 1.9.0 · Skins: una carpeta por personaje, Relicario-datos/usuario/avatares/<id>/ (p. ej. avatares/knight/), con
// todas las versiones que quieras. La básica (avatares/<id>.png, o si no la primera de la carpeta por orden) se gana
// con el logro; el resto son cartas «Skin» que salen en los sobres. En Logros y avatares, A sobre el personaje deja
// elegir cuál llevar. Lo elegido se guarda en perfil.json → "skins": { "knight": "<archivo>" } ("" = la básica).
(function () {
  const B = window.Boxshelf, D = window.Diary;
  if (!B || !D) return;
  const esc = B.esc;
  const PLAYED = new Set(['jugando', 'jugado', 'abandonado']);

  // ---------- Logros ----------
  // kind: 'saga' cuenta juegos jugados cuyo título encaja con re; el resto usa una cifra de stats().
  // Cada logro da un avatar: { id, name, from, color }. Cambia, quita o añade los que quieras.
  const A = (id, name, from, color) => ({ id, name, from, color });
  // Cada logro es un guiño a un juego mítico: title es la frase o el momento, ref de dónde sale.
  // Racha más larga de días seguidos con algo anotado en el diario (para el secreto de la Luna).
  function streakDays(t) {
    const all = Object.values(D.data.games || {});
    const days = [...new Set(all.flatMap((e) => [e.date, ...(e.history || []).map((h) => h.date), ...(e.comments || []).map((k) => k.date)])
      .map((d) => String(d || '').slice(0, 10)).filter(Boolean))].sort();
    let best = 0, run = 0, prev = 0;
    for (const d of days) { const n = Date.parse(d + 'T12:00:00Z'); if (isNaN(n)) continue; run = prev && n - prev === 86400000 ? run + 1 : 1; prev = n; best = Math.max(best, run); }
    return best;
  }
  const ACHIEVEMENTS = [
    // --- Por cifras ---
    { id: 'primera', title: '¡Es peligroso ir solo! Toma esto.', ref: 'The Legend of Zelda (1986)', desc: 'Marca tu primer juego como jugado', stat: 'played', goal: 1, avatar: A('link', 'Link', 'The Legend of Zelda', '#43a047') },
    { id: 'diez', title: 'Waka waka', ref: 'Pac-Man (1980)', desc: 'Juega 10 juegos', stat: 'played', goal: 10, avatar: A('pacman', 'Pac-Man', 'Pac-Man', '#ffd35c') },
    { id: 'veinticinco', title: 'Do a barrel roll!', ref: 'Star Fox 64 (1997)', desc: 'Juega 25 juegos', stat: 'played', goal: 25, avatar: A('peppy', 'Peppy Hare', 'Star Fox', '#9aa7b8') },
    { id: 'cincuenta', title: 'Falcon… PUNCH!', ref: 'Super Smash Bros. (1999)', desc: 'Juega 50 juegos', stat: 'played', goal: 50, avatar: A('captainfalcon', 'Captain Falcon', 'F-Zero', '#2f5fd0') },
    { id: 'cien', title: 'Would you kindly…', ref: 'BioShock (2007)', desc: 'Juega 100 juegos', stat: 'played', goal: 100, avatar: A('bigdaddy', 'Big Daddy', 'BioShock', '#b8862f') },
    { id: 'terminado', title: 'Tu princesa está en otro castillo', ref: 'Super Mario Bros. (1985)', desc: 'Termina tu primer juego', stat: 'finished', goal: 1, avatar: A('toad', 'Toad', 'Super Mario', '#e53935') },
    { id: 'terminados', title: 'GAME A · GAME B', ref: 'Game & Watch (1980)', desc: 'Termina 10 juegos', stat: 'finished', goal: 10, avatar: A('gamewatch', 'Mr. Game & Watch', 'Game & Watch', '#3a3a3a') },
    { id: 'abandonados', title: '¡Bwahahaha!', ref: 'Super Mario 64 (1996)', desc: 'Deja 3 juegos a medias', stat: 'dropped', goal: 3, avatar: A('bowser', 'Bowser', 'Super Mario', '#e6a21a') },
    { id: 'youdied', title: 'YOU DIED', ref: 'Dark Souls (2011)', desc: 'Deja 10 juegos a medias', stat: 'dropped', goal: 10, avatar: A('solaire', 'Solaire de Astora', 'Dark Souls', '#e0a526') },
    { id: 'nomada', title: '¡Te espera un mundo de sueños y aventuras con los Pokémon!', ref: 'Pokémon Rojo y Azul (1996)', desc: 'Juega en 5 consolas distintas', stat: 'consoles', goal: 5, avatar: A('red', 'Red', 'Pokémon', '#d23a2f') },
    { id: 'retro', title: '↑ ↑ ↓ ↓ ← → ← → B A', ref: 'El código Konami (1986)', desc: 'Juega 5 juegos de antes de 1990', stat: 'retro', goal: 5, avatar: A('simon', 'Simon Belmont', 'Castlevania', '#a0522d') },
    { id: 'critico', title: 'Hey! Listen!', ref: 'Ocarina of Time (1998)', desc: 'Escribe 10 comentarios', stat: 'comments', goal: 10, avatar: A('navi', 'Navi', 'The Legend of Zelda', '#8fd3ff') },
    { id: 'notas', title: '¡Protesto!', ref: 'Phoenix Wright: Ace Attorney (2001)', desc: 'Pon nota a 20 juegos', stat: 'rated', goal: 20, avatar: A('phoenix', 'Phoenix Wright', 'Ace Attorney', '#2b4fa8') },
    { id: 'favoritos', title: 'Contenedor de corazón', ref: 'The Legend of Zelda (1986)', desc: 'Marca 5 favoritos', stat: 'favorites', goal: 5, avatar: A('zelda', 'Princesa Zelda', 'The Legend of Zelda', '#d6a6e0') },
    // --- Por sagas (cuenta los juegos jugados cuyo título encaja) ---
    { id: 'mario', title: "It's-a me, Mario!", ref: 'Super Mario 64 (1996)', desc: 'Juega 3 juegos de Mario', saga: /\bmario\b/i, goal: 3, avatar: A('mario', 'Mario', 'Super Mario', '#e53935') },
    { id: 'zelda', title: 'Dodongo dislikes smoke', ref: 'The Legend of Zelda (1986)', desc: 'Juega 3 juegos de Zelda', saga: /zelda/i, goal: 3, avatar: A('ganondorf', 'Ganondorf', 'The Legend of Zelda', '#8a5a44') },
    { id: 'metroid', title: 'La galaxia está en paz', ref: 'Super Metroid (1994)', desc: 'Juega 2 juegos de Metroid', saga: /metroid/i, goal: 2, avatar: A('samus', 'Samus', 'Metroid', '#ff7043') },
    { id: 'sonic', title: 'Gotta go fast!', ref: 'Sonic the Hedgehog (1991)', desc: 'Juega 3 juegos de Sonic', saga: /sonic/i, goal: 3, avatar: A('sonic', 'Sonic', 'Sonic the Hedgehog', '#1e63d6') },
    { id: 'ff', title: 'Fanfarria de victoria', ref: 'Final Fantasy (1987)', desc: 'Juega 3 Final Fantasy', saga: /final fantasy/i, goal: 3, avatar: A('cloud', 'Cloud', 'Final Fantasy VII', '#7a8fb0') },
    { id: 'mgs', title: '¿Snake? ¿Snake? ¡SNAAAKE!', ref: 'Metal Gear Solid (1998)', desc: 'Juega 2 Metal Gear', saga: /metal gear/i, goal: 2, avatar: A('snake', 'Solid Snake', 'Metal Gear', '#6b7d5c') },
    { id: 'castlevania', title: '¿Qué es un hombre?', ref: 'Castlevania: Symphony of the Night (1997)', desc: 'Juega 3 Castlevania', saga: /castlevania|akumaj/i, goal: 3, avatar: A('dracula', 'Drácula', 'Castlevania', '#b33a5b') },
    { id: 'megaman', title: 'Weapon get!', ref: 'Mega Man (1987)', desc: 'Juega 3 de Mega Man', saga: /mega ?man|rockman/i, goal: 3, avatar: A('megaman', 'Mega Man', 'Mega Man', '#3d8bff') },
    { id: 'pokemon', title: '¡Hazte con todos!', ref: 'Pokémon (1996)', desc: 'Juega 2 juegos de Pokémon', saga: /pok[eé]mon/i, goal: 2, avatar: A('pikachu', 'Pikachu', 'Pokémon', '#ffd35c') },
    { id: 'dk', title: 'DK, Donkey Kong!', ref: 'Donkey Kong 64 (1999)', desc: 'Juega 2 de Donkey Kong', saga: /donkey kong/i, goal: 2, avatar: A('donkeykong', 'Donkey Kong', 'Donkey Kong', '#8d5a2b') },
    { id: 'kirby', title: '¡Poyo!', ref: 'Kirby', desc: 'Juega 2 de Kirby', saga: /kirby/i, goal: 2, avatar: A('kirby', 'Kirby', 'Kirby', '#ff8fc0') },
    { id: 'sf', title: '¡Hadouken!', ref: 'Street Fighter II (1991)', desc: 'Juega 2 Street Fighter', saga: /street fighter/i, goal: 2, avatar: A('ryu', 'Ryu', 'Street Fighter', '#e9e3d5') },
    { id: 'mk', title: 'Get over here!', ref: 'Mortal Kombat (1992)', desc: 'Juega 2 Mortal Kombat', saga: /mortal kombat/i, goal: 2, avatar: A('scorpion', 'Scorpion', 'Mortal Kombat', '#f2c200') },
    { id: 'crash', title: 'Whoa!', ref: 'Crash Bandicoot (1996)', desc: 'Juega 2 de Crash Bandicoot', saga: /crash bandicoot|crash team/i, goal: 2, avatar: A('crash', 'Crash', 'Crash Bandicoot', '#ff8a2a') },
    { id: 'halo', title: 'Despiértame cuando me necesites', ref: 'Halo 2 (2004)', desc: 'Juega 2 de Halo', saga: /\bhalo\b/i, goal: 2, avatar: A('jefemaestro', 'Jefe Maestro', 'Halo', '#5c7a3a') },
    { id: 're', title: 'Casi te conviertes en un sándwich de Jill', ref: 'Resident Evil (1996)', desc: 'Juega 2 Resident Evil', saga: /resident evil|biohazard/i, goal: 2, avatar: A('jill', 'Jill Valentine', 'Resident Evil', '#3f6fa5') },
    { id: 'portal', title: 'The cake is a lie', ref: 'Portal (2007)', desc: 'Juega a Portal', saga: /\bportal\b/i, goal: 1, avatar: A('glados', 'GLaDOS', 'Portal', '#e8e8e8') },
    { id: 'chrono', title: 'El Día de Lavos, 1999 d. C.', ref: 'Chrono Trigger (1995)', desc: 'Juega a Chrono Trigger o Chrono Cross', saga: /chrono (trigger|cross)/i, goal: 1, avatar: A('frog', 'Frog', 'Chrono Trigger', '#4caf50') },
    // --- Por familias de consolas ---
    { id: 'nintendo', title: 'Now you\'re playing with power', ref: 'Anuncio de NES (1987)', desc: 'Juega 20 juegos de consolas Nintendo', family: ['nes', 'snes', 'n64', 'gc', 'wii', 'wiiu', 'switch', 'gb', 'gbc', 'gba', 'nds', '3ds', 'vb'], goal: 20, avatar: A('rob', 'R.O.B.', 'NES', '#b0b4bb') },
    { id: 'sega', title: '¡SEEEGA!', ref: 'Arranque de Mega Drive (1989)', desc: 'Juega 5 juegos de consolas Sega', family: ['sg1000', 'sms', 'md', 'gg', 'scd', '32x', 'saturn', 'dc'], goal: 5, avatar: A('alexkidd', 'Alex Kidd', 'Alex Kidd', '#d93a3a') },
    // --- Por géneros (según el género de la ficha) ---
    { id: 'rpg', title: '¡Has subido de nivel!', ref: 'Final Fantasy (1987)', desc: 'Juega 10 juegos de rol', genre: /rol|rpg/i, goal: 10, avatar: A('moguri', 'Moguri', 'Final Fantasy', '#f2e6ea') },
    { id: 'plataformas', title: '1-UP', ref: 'Super Mario Bros. (1985)', desc: 'Juega 10 juegos de plataformas', genre: /plataforma|platform/i, goal: 10, avatar: A('yoshi', 'Yoshi', 'Super Mario', '#5cc45a') },
    { id: 'lucha', title: 'Round 1… FIGHT!', ref: 'Street Fighter II (1991)', desc: 'Juega 5 juegos de lucha', genre: /lucha|fight/i, goal: 5, avatar: A('chunli', 'Chun-Li', 'Street Fighter', '#2f6fd6') },
    { id: 'terror', title: '¿Adónde va todo el mundo? ¿Al bingo?', ref: 'Resident Evil 4 (2005)', desc: 'Juega 3 juegos de terror', genre: /terror|horror/i, goal: 3, avatar: A('leon', 'Leon', 'Resident Evil 4', '#8a6a4a') },
    { id: 'carreras', title: '¡Caparazón azul!', ref: 'Mario Kart 64 (1996)', desc: 'Juega 5 juegos de carreras', genre: /carrera|racing|conducci/i, goal: 5, avatar: A('lakitu', 'Lakitu', 'Mario Kart', '#f6d24a') },
    // --- Más sagas ---
    { id: 'dq', title: '¡Aparece un slime!', ref: 'Dragon Quest (1986)', desc: 'Juega 2 Dragon Quest', saga: /dragon quest|dragon warrior/i, goal: 2, avatar: A('slime', 'Slime', 'Dragon Quest', '#3fa7f0') },
    { id: 'tr', title: '¿Encerraste al mayordomo en la cámara frigorífica?', ref: 'Tomb Raider II (1997)', desc: 'Juega 2 Tomb Raider', saga: /tomb raider/i, goal: 2, avatar: A('lara', 'Lara Croft', 'Tomb Raider', '#3aa39a') },
    { id: 'silenthill', title: 'In my restless dreams, I see that town', ref: 'Silent Hill 2 (2001)', desc: 'Juega 2 Silent Hill', saga: /silent hill/i, goal: 2, avatar: A('pyramidhead', 'Pyramid Head', 'Silent Hill', '#7a2e22') },
    { id: 'gow', title: 'BOY!', ref: 'God of War (2018)', desc: 'Juega 2 God of War', saga: /god of war/i, goal: 2, avatar: A('kratos', 'Kratos', 'God of War', '#c9c3b8') },
    { id: 'uncharted', title: 'Oh, crap', ref: 'Uncharted', desc: 'Juega 2 Uncharted', saga: /uncharted/i, goal: 2, avatar: A('drake', 'Nathan Drake', 'Uncharted', '#c58b4b') },
    { id: 'halflife', title: 'Rise and shine, Mr. Freeman', ref: 'Half-Life 2 (2004)', desc: 'Juega a Half-Life', saga: /half-life/i, goal: 1, avatar: A('gman', 'G-Man', 'Half-Life', '#4a5560') },
    { id: 'fallout', title: 'War. War never changes.', ref: 'Fallout', desc: 'Juega 2 Fallout', saga: /fallout/i, goal: 2, avatar: A('vaultboy', 'Vault Boy', 'Fallout', '#f2c230') },
    { id: 'skyrim', title: 'Hey, you. You\'re finally awake.', ref: 'Skyrim (2011)', desc: 'Juega a un The Elder Scrolls', saga: /elder scrolls|skyrim|oblivion|morrowind/i, goal: 1, avatar: A('dovahkiin', 'Sangre de Dragón', 'The Elder Scrolls', '#8c8c80') },
    { id: 'gta', title: 'Ah shit, here we go again', ref: 'GTA: San Andreas (2004)', desc: 'Juega 2 Grand Theft Auto', saga: /grand theft auto|\bgta\b/i, goal: 2, avatar: A('cj', 'CJ', 'GTA: San Andreas', '#3f9b4a') },
    { id: 'ac', title: 'Nada es verdad, todo está permitido', ref: "Assassin's Creed (2007)", desc: "Juega 2 Assassin's Creed", saga: /assassin'?s creed/i, goal: 2, avatar: A('ezio', 'Ezio', "Assassin's Creed II", '#e8e4dc') },
    { id: 'kh', title: 'Que tu corazón sea la llave que te guíe', ref: 'Kingdom Hearts (2002)', desc: 'Juega 2 Kingdom Hearts', saga: /kingdom hearts/i, goal: 2, avatar: A('sora', 'Sora', 'Kingdom Hearts', '#d23b3b') },
    { id: 'persona', title: 'Yo soy tú, y tú eres yo', ref: 'Persona', desc: 'Juega 2 Persona', saga: /\bpersona\b/i, goal: 2, avatar: A('jackfrost', 'Jack Frost', 'Shin Megami Tensei', '#5aa9e6') },
    { id: 'monkey', title: '¡Mira detrás de ti, un mono de tres cabezas!', ref: 'The Secret of Monkey Island (1990)', desc: 'Juega a Monkey Island', saga: /monkey island/i, goal: 1, avatar: A('guybrush', 'Guybrush Threepwood', 'Monkey Island', '#3b5aa8') },
    { id: 'wario', title: 'Wahahaha!', ref: 'Wario Land', desc: 'Juega 2 de Wario', saga: /wario/i, goal: 2, avatar: A('wario', 'Wario', 'Wario Land', '#f2d12e') },
    { id: 'earthbound', title: 'Fuzzy pickles', ref: 'EarthBound (1994)', desc: 'Juega a EarthBound o Mother', saga: /earthbound|\bmother\b/i, goal: 1, avatar: A('ness', 'Ness', 'EarthBound', '#d8443a') },
    { id: 'doom', title: 'Rip and tear', ref: 'DOOM', desc: 'Juega 2 DOOM', saga: /\bdoom\b/i, goal: 2, avatar: A('doomguy', 'Doomguy', 'DOOM', '#5b7a3b') },
    { id: 'ac-nook', title: 'Tienes una hipoteca de 98.000 bayas', ref: 'Animal Crossing (2001)', desc: 'Juega a Animal Crossing', saga: /animal crossing/i, goal: 1, avatar: A('tomnook', 'Tom Nook', 'Animal Crossing', '#8a6a4a') },
    { id: 'layton', title: 'Todo puzle tiene una respuesta', ref: 'El profesor Layton (2007)', desc: 'Juega 2 del Profesor Layton', saga: /layton/i, goal: 2, avatar: A('layton', 'Profesor Layton', 'Profesor Layton', '#b07a4a') },
    { id: 'shenmue', title: '¿Sabes dónde hay marineros?', ref: 'Shenmue (1999)', desc: 'Juega a Shenmue', saga: /shenmue/i, goal: 1, avatar: A('ryo', 'Ryo Hazuki', 'Shenmue', '#6b5444') },
    { id: 'metalslug', title: 'Heavy Machine Gun!', ref: 'Metal Slug (1996)', desc: 'Juega 2 Metal Slug', saga: /metal slug/i, goal: 2, avatar: A('marco', 'Marco Rossi', 'Metal Slug', '#c2a25a') },
    { id: 'dmc', title: 'Let\'s rock, baby!', ref: 'Devil May Cry 3 (2005)', desc: 'Juega a un Devil May Cry', saga: /devil may cry|\bdmc\b/i, goal: 1, avatar: A('dante', 'Dante', 'Devil May Cry', '#b3262e') },
    { id: 'smash', title: '¡Un nuevo rival se acerca!', ref: 'Super Smash Bros.', desc: 'Juega 2 Smash Bros.', saga: /smash bros/i, goal: 2, avatar: A('masterhand', 'Master Hand', 'Super Smash Bros.', '#f4f4f4') },
    { id: 'banjo', title: 'Guh-huh!', ref: 'Banjo-Kazooie (1998)', desc: 'Juega 2 de Banjo-Kazooie', saga: /banjo/i, goal: 2, avatar: A('banjo', 'Banjo', 'Banjo-Kazooie', '#b5763a') },
    // --- Juegos de ahora (2015 en adelante) ---
    { id: 'nextgen', title: 'Let\'s mosey', ref: 'Final Fantasy VII Remake (2020)', desc: 'Juega 10 juegos de 2015 en adelante', fn: (t) => t.played.filter((x) => x.year >= 2015).length, goal: 10, avatar: A('tifa', 'Tifa', 'Final Fantasy VII', '#6b4a3a') },
    { id: 'souls', title: 'Let me solo her', ref: 'Elden Ring (2022)', desc: 'Juega 2 de FromSoftware (Souls, Bloodborne, Sekiro, Elden Ring)', saga: /elden ring|dark souls|demon'?s souls|bloodborne|sekiro|armored core vi/i, goal: 2, avatar: A('malenia', 'Malenia', 'Elden Ring', '#c8553d') },
    { id: 'botw', title: '¡Ya-ha-ha!', ref: 'Breath of the Wild (2017)', desc: 'Juega a Breath of the Wild o Tears of the Kingdom', saga: /breath of the wild|tears of the kingdom/i, goal: 1, avatar: A('korok', 'Korok', 'The Legend of Zelda', '#7cb342') },
    { id: 'hollow', title: 'Hallownest te espera', ref: 'Hollow Knight (2017)', desc: 'Juega a Hollow Knight', saga: /hollow knight(?!.*silksong)/i, goal: 1, avatar: A('knight', 'El Caballero', 'Hollow Knight', '#dfe6ee') },
    { id: 'silksong', title: '¡Shaw!', ref: 'Hollow Knight: Silksong (2025)', desc: 'Juega a Silksong', saga: /silksong/i, goal: 1, avatar: A('hornet', 'Hornet', 'Hollow Knight', '#b3261e') },
    { id: 'undertale', title: 'Te llena de DETERMINACIÓN', ref: 'Undertale (2015)', desc: 'Juega a Undertale o Deltarune', saga: /undertale|deltarune/i, goal: 1, avatar: A('sans', 'Sans', 'Undertale', '#6fa8dc') },
    { id: 'hades', title: 'There is no escape!', ref: 'Hades (2020)', desc: 'Juega a Hades', saga: /\bhades\b/i, goal: 1, avatar: A('zagreus', 'Zagreo', 'Hades', '#c62828') },
    { id: 'cuphead', title: 'WALLOP!', ref: 'Cuphead (2017)', desc: 'Juega a Cuphead', saga: /cuphead/i, goal: 1, avatar: A('cuphead', 'Cuphead', 'Cuphead', '#e53935') },
    { id: 'celeste', title: 'Respira hondo, tú puedes', ref: 'Celeste (2018)', desc: 'Juega a Celeste', saga: /celeste/i, goal: 1, avatar: A('madeline', 'Madeline', 'Celeste', '#c2452d') },
    { id: 'rdr', title: 'Tengo un plan, Arthur', ref: 'Red Dead Redemption 2 (2018)', desc: 'Juega a Red Dead Redemption', saga: /red dead/i, goal: 1, avatar: A('arthurmorgan', 'Arthur Morgan', 'Red Dead Redemption 2', '#8b5e3c') },
    { id: 'witcher', title: "Wind's howling", ref: 'The Witcher 3 (2015)', desc: 'Juega a The Witcher', saga: /witcher/i, goal: 1, avatar: A('geralt', 'Geralt', 'The Witcher', '#cfd4d8') },
    { id: 'cyberpunk', title: 'Wake the f*** up, Samurai', ref: 'Cyberpunk 2077 (2020)', desc: 'Juega a Cyberpunk 2077', saga: /cyberpunk/i, goal: 1, avatar: A('johnny', 'Johnny Silverhand', 'Cyberpunk 2077', '#f3e600') },
    { id: 'tlou', title: 'Resiste y sobrevive', ref: 'The Last of Us (2013)', desc: 'Juega a The Last of Us', saga: /last of us/i, goal: 1, avatar: A('ellie', 'Ellie', 'The Last of Us', '#6b8e4e') },
    { id: 'gears', title: 'WHOOOO! Cole Train, baby!', ref: 'Gears of War', desc: 'Juega 2 Gears of War', saga: /gears of war|gears \d/i, goal: 2, avatar: A('cole', 'Cole Train', 'Gears of War', '#9e2b25') },
    { id: 'minecraft', title: 'Ssssss… ¡BOOM!', ref: 'Minecraft (2011)', desc: 'Juega a Minecraft', saga: /minecraft/i, goal: 1, avatar: A('creeper', 'Creeper', 'Minecraft', '#4caf50') },
    { id: 'amongus', title: 'Ese es muy sus', ref: 'Among Us (2018)', desc: 'Juega a Among Us', saga: /among us/i, goal: 1, avatar: A('tripulante', 'Tripulante', 'Among Us', '#d32f2f') },
    { id: 'splatoon', title: 'Stay fresh!', ref: 'Splatoon (2015)', desc: 'Juega a Splatoon', saga: /splatoon/i, goal: 1, avatar: A('inkling', 'Inkling', 'Splatoon', '#ff6ec7') },
    { id: 'stardew', title: 'Una carta del abuelo', ref: 'Stardew Valley (2016)', desc: 'Juega a Stardew Valley', saga: /stardew/i, goal: 1, avatar: A('junimo', 'Junimo', 'Stardew Valley', '#7ac143') },
    { id: 'bg3', title: 'Sí, lo del oso', ref: "Baldur's Gate 3 (2023)", desc: "Juega a Baldur's Gate 3", saga: /baldur'?s gate/i, goal: 1, avatar: A('astarion', 'Astarion', "Baldur's Gate 3", '#b9b4c7') },
    { id: 'marioparty', title: '¡Que empiece la fiesta!', ref: 'Mario Party (1998)', desc: 'Juega a un Mario Party', saga: /mario party/i, goal: 1, avatar: A('peach', 'Peach', 'Super Mario', '#f29ac0') },
    { id: 'odyssey', title: 'Jump up, super star!', ref: 'Super Mario Odyssey (2017)', desc: 'Juega a Super Mario Odyssey', saga: /mario odyssey/i, goal: 1, avatar: A('cappy', 'Cappy', 'Super Mario Odyssey', '#f5f5f5') },
    { id: 'p5', title: 'Take your heart', ref: 'Persona 5 (2016)', desc: 'Juega a Persona 5', saga: /persona 5/i, goal: 1, avatar: A('joker', 'Joker', 'Persona 5', '#d50000') },
    { id: 'balatro', title: 'Jimbo te da la bienvenida', ref: 'Balatro (2024)', desc: 'Juega a Balatro', saga: /balatro/i, goal: 1, avatar: A('jimbo', 'Jimbo', 'Balatro', '#e53935') },
    { id: 'clairobscur', title: 'Por los que vendrán', ref: 'Clair Obscur: Expedition 33 (2025)', desc: 'Juega a Expedition 33', saga: /expedition 33|clair obscur/i, goal: 1, avatar: A('gustave', 'Gustave', 'Clair Obscur: Expedition 33', '#c9a86a') },
    // --- 1.3.1: juegos que le molan a Juanjo (y alguno de fuera) ---
    { id: 'skyward', title: 'Amo, las pilas de tu mando están casi agotadas', ref: 'Skyward Sword (2011)', desc: 'Juega a Skyward Sword', saga: /skyward sword/i, goal: 1, avatar: A('fi', 'Fi', 'Skyward Sword', '#6f8fd8') },
    { id: 'majora', title: 'Te has topado con un terrible destino, ¿verdad?', ref: "Majora's Mask (2000)", desc: "Juega a Majora's Mask", saga: /majora/i, goal: 1, avatar: A('skullkid', 'Skull Kid', "Majora's Mask", '#8e4fb3') },
    { id: 'windwaker', title: '¡Tingle, Tingle, Kooloo-Limpah!', ref: 'The Wind Waker (2002)', desc: 'Juega a The Wind Waker', saga: /wind waker/i, goal: 1, avatar: A('tingle', 'Tingle', 'The Legend of Zelda', '#7cc242') },
    { id: 'twilight', title: 'Link… nos vemos…', ref: 'Twilight Princess (2006)', desc: 'Juega a Twilight Princess', saga: /twilight princess/i, goal: 1, avatar: A('midna', 'Midna', 'Twilight Princess', '#3e5a6e') },
    { id: 'lbp', title: 'Play. Create. Share.', ref: 'LittleBigPlanet (2008)', desc: 'Juega a un LittleBigPlanet', saga: /little ?big ?planet|sackboy/i, goal: 1, avatar: A('sackboy', 'Sackboy', 'LittleBigPlanet', '#9a7350') },
    { id: 'sa2', title: 'Live and Learn', ref: 'Sonic Adventure 2 (2001)', desc: 'Juega a Sonic Adventure 2 o Shadow the Hedgehog', saga: /sonic adventure 2|shadow the hedgehog/i, goal: 1, avatar: A('shadow', 'Shadow', 'Sonic the Hedgehog', '#2a2a2a') },
    { id: 'aceattorney', title: '¡Un momento!', ref: 'Phoenix Wright: Ace Attorney (2001)', desc: 'Juega 3 Ace Attorney', saga: /ace attorney|phoenix wright|apollo justice|gyakuten saiban/i, goal: 3, avatar: A('edgeworth', 'Miles Edgeworth', 'Ace Attorney', '#9b1c2c') },
    { id: 'apollo', title: '¡Estoy en plena forma!', ref: 'Apollo Justice: Ace Attorney (2007)', desc: 'Juega a Apollo Justice o Dual Destinies', saga: /apollo justice|dual destinies|spirit of justice/i, goal: 1, avatar: A('apollo', 'Apollo Justice', 'Ace Attorney', '#c8382e') },
    { id: 'danganronpa', title: 'Upupupu…', ref: 'Danganronpa (2010)', desc: 'Juega a Danganronpa', saga: /danganronpa/i, goal: 1, avatar: A('monokuma', 'Monokuma', 'Danganronpa', '#f4f4f4') },
    { id: 'ghosttrick', title: '¡Soy un fantasma!', ref: 'Ghost Trick (2010)', desc: 'Juega a Ghost Trick', saga: /ghost trick/i, goal: 1, avatar: A('missile', 'Missile', 'Ghost Trick', '#e39a3b') },
    { id: 'hoteldusk', title: 'Habitación 215', ref: 'Hotel Dusk: Room 215 (2007)', desc: 'Juega a Hotel Dusk', saga: /hotel dusk|last window/i, goal: 1, avatar: A('kylehyde', 'Kyle Hyde', 'Hotel Dusk', '#7a6a58') },
    { id: 'sonic2', title: 'Miles «Tails» Prower', ref: 'Sonic the Hedgehog 2 (1992)', desc: 'Juega a Sonic 2', saga: /sonic (the hedgehog )?2\b/i, goal: 1, avatar: A('tails', 'Tails', 'Sonic the Hedgehog', '#f0a030') },
    { id: 'ff9', title: '¿Cómo demuestras que existes?', ref: 'Final Fantasy IX (2000)', desc: 'Juega a Final Fantasy IX', saga: /final fantasy (ix|9)\b/i, goal: 1, avatar: A('vivi', 'Vivi', 'Final Fantasy IX', '#3b4a8c') },
    { id: 'ff10', title: 'Escucha mi historia', ref: 'Final Fantasy X (2001)', desc: 'Juega a Final Fantasy X', saga: /final fantasy (x|10)(?![\w-])/i, goal: 1, avatar: A('tidus', 'Tidus', 'Final Fantasy X', '#e8c25a') },
    { id: 'ff12', title: 'Soy el protagonista', ref: 'Final Fantasy XII (2006)', desc: 'Juega a Final Fantasy XII', saga: /final fantasy (xii|12)\b/i, goal: 1, avatar: A('balthier', 'Balthier', 'Final Fantasy XII', '#a8743c') },
    { id: 'ff7r', title: 'Nunca seré un recuerdo', ref: 'Final Fantasy VII Remake (2020)', desc: 'Juega a FF VII Remake o Rebirth', saga: /final fantasy vii (remake|rebirth)|ff ?vii ?r/i, goal: 1, avatar: A('sephiroth', 'Sephiroth', 'Final Fantasy VII', '#c9ccd6') },
    { id: 'p3', title: 'Baby baby baby, oh!', ref: 'Persona 3 (2006)', desc: 'Juega a Persona 3', saga: /persona 3/i, goal: 1, avatar: A('aigis', 'Aigis', 'Persona 3', '#4f8fd8') },
    { id: 'bloodborne', title: 'Bienvenido a casa, buen cazador', ref: 'Bloodborne (2015)', desc: 'Juega a Bloodborne', saga: /bloodborne/i, goal: 1, avatar: A('muneca', 'La Muñeca', 'Bloodborne', '#b9a7a0') },
    { id: 'sekiro', title: 'Vacilar es la derrota', ref: 'Sekiro: Shadows Die Twice (2019)', desc: 'Juega a Sekiro', saga: /sekiro/i, goal: 1, avatar: A('isshin', 'Isshin', 'Sekiro', '#8a2b2b') },
    { id: 'ratchet', title: 'Un lombax y un robot', ref: 'Ratchet & Clank (2002)', desc: 'Juega a un Ratchet & Clank', saga: /ratchet/i, goal: 1, avatar: A('ratchet', 'Ratchet', 'Ratchet & Clank', '#e0a030') },
    { id: 'blasphemous', title: 'Todo es obra del Milagro', ref: 'Blasphemous (2019)', desc: 'Juega a Blasphemous', saga: /blasphemous/i, goal: 1, avatar: A('penitente', 'El Penitente', 'Blasphemous', '#8c1d1d') },
    { id: 'starfox', title: 'Can\'t let you do that, Star Fox!', ref: 'Star Fox 64 (1997)', desc: 'Juega a un Star Fox', saga: /star ?fox/i, goal: 1, avatar: A('fox', 'Fox McCloud', 'Star Fox', '#d9822b') },
    { id: 're4', title: '¿Qué estás comprando, extranjero?', ref: 'Resident Evil 4 (2005)', desc: 'Juega a Resident Evil 4', saga: /(resident evil|biohazard) 4/i, goal: 1, avatar: A('buhonero', 'El Buhonero', 'Resident Evil 4', '#4a3f6b') },
    { id: 're2', title: 'Toc… toc… toc…', ref: 'Resident Evil 2 (1998)', desc: 'Juega a Resident Evil 2', saga: /(resident evil|biohazard) 2\b/i, goal: 1, avatar: A('mrx', 'Mr. X', 'Resident Evil 2', '#3a3a3a') },
    { id: 'village', title: 'Bienvenido a mi castillo', ref: 'Resident Evil Village (2021)', desc: 'Juega a Resident Evil Village', saga: /(resident evil|biohazard) (village|8)/i, goal: 1, avatar: A('dimitrescu', 'Lady Dimitrescu', 'Resident Evil Village', '#e8e2da') },
    { id: 'deadspace', title: 'Corta sus extremidades', ref: 'Dead Space (2008)', desc: 'Juega a Dead Space', saga: /dead space/i, goal: 1, avatar: A('isaacclarke', 'Isaac Clarke', 'Dead Space', '#c46a2a') },
    { id: 'alanwake', title: 'No es un lago. Es un océano.', ref: 'Alan Wake (2010)', desc: 'Juega a Alan Wake', saga: /alan wake/i, goal: 1, avatar: A('alanwake', 'Alan Wake', 'Alan Wake', '#4a5a6a') },
    { id: 'pikmin', title: '¡Pikmin!', ref: 'Pikmin (2001)', desc: 'Juega a Pikmin', saga: /pikmin/i, goal: 1, avatar: A('olimar', 'Olimar', 'Pikmin', '#e04b3a') },
    { id: 'galaxy', title: 'Cuentos para dormir', ref: 'Super Mario Galaxy (2007)', desc: 'Juega a Super Mario Galaxy', saga: /mario galaxy/i, goal: 1, avatar: A('estela', 'Estela', 'Super Mario Galaxy', '#7fd0e8') },
    { id: 'marioluigi', title: '¡Tengo furia!', ref: 'Mario & Luigi: Viaje al centro de Bowser (2009)', desc: 'Juega a un Mario & Luigi', saga: /mario (&|and|y) luigi/i, goal: 1, avatar: A('fawful', 'Fawful', 'Mario & Luigi', '#6fae3c') },
    { id: 'inazuma', title: '¡Mano Celestial!', ref: 'Inazuma Eleven (2008)', desc: 'Juega 2 Inazuma Eleven', saga: /inazuma/i, goal: 2, avatar: A('markevans', 'Mark Evans', 'Inazuma Eleven', '#f28c1e') },
    { id: 'pmd', title: '¡Te has convertido en un Pokémon!', ref: 'Pokémon Mundo Misterioso (2005)', desc: 'Juega a un Pokémon Mundo Misterioso', saga: /pok[eé]mon.*(mundo misterioso|mystery dungeon)/i, goal: 1, avatar: A('grovyle', 'Grovyle', 'Pokémon Mundo Misterioso', '#4f9a4a') },
    { id: 'shovel', title: '¡Por la Pala!', ref: 'Shovel Knight (2014)', desc: 'Juega a Shovel Knight', saga: /shovel knight/i, goal: 1, avatar: A('shovelknight', 'Shovel Knight', 'Shovel Knight', '#3a7bd5') },
    { id: 'kirbysuperstar', title: 'La venganza de Meta Knight', ref: 'Kirby Super Star (1996)', desc: 'Juega a Kirby Super Star', saga: /kirby super star|kirby'?s fun pak|super star ultra/i, goal: 1, avatar: A('metaknight', 'Meta Knight', 'Kirby', '#3a3f8c') },
    { id: 'hitman', title: 'Good evening, 47.', ref: 'Hitman (2016)', desc: 'Juega a un Hitman', saga: /\bhitman\b/i, goal: 1, avatar: A('agente47', 'Agente 47', 'Hitman', '#8a1c22') },
    { id: 'arkham', title: 'Welcome to the madhouse, Batman!', ref: 'Batman: Arkham Asylum (2009)', desc: 'Juega a un Batman Arkham', saga: /arkham/i, goal: 1, avatar: A('batman', 'Batman', 'Batman Arkham', '#3a4250') },
    { id: 'pokemonrb', title: 'Mew dio a luz. Le llamamos Mewtwo.', ref: 'Pokémon Rojo y Azul (1996)', desc: 'Juega a Pokémon Rojo, Azul o Amarillo', saga: /pok[eé]mon.{0,12}\b(rojo|azul|amarillo|verde|red|blue|yellow|green)\b/i, goal: 1, avatar: A('mewtwo', 'Mewtwo', 'Pokémon', '#a98bc4') },
    { id: 'dkc', title: 'Diddy\'s Kong Quest', ref: 'Donkey Kong Country 2 (1995)', desc: 'Juega a un Donkey Kong Country', saga: /donkey kong country/i, goal: 1, avatar: A('diddy', 'Diddy Kong', 'Donkey Kong Country', '#d8322b') },
    { id: 'isaac', title: 'Isaac y su madre vivían en una casita en la colina', ref: 'The Binding of Isaac (2011)', desc: 'Juega a The Binding of Isaac', saga: /binding of isaac/i, goal: 1, avatar: A('isaac', 'Isaac', 'The Binding of Isaac', '#e9c9b8') },
    { id: 'disco', title: 'Kim Kitsuragi apunta algo en su libreta', ref: 'Disco Elysium (2019)', desc: 'Juega a Disco Elysium', saga: /disco elysium/i, goal: 1, avatar: A('kim', 'Kim Kitsuragi', 'Disco Elysium', '#d8742a') },
    { id: 'jak', title: 'El legado de los Precursores', ref: 'Jak and Daxter (2001)', desc: 'Juega a un Jak and Daxter', saga: /\bjak\b|daxter/i, goal: 1, avatar: A('jak', 'Jak', 'Jak and Daxter', '#c9b83a') },
    { id: 'overwatch', title: '¡Los héroes nunca mueren!', ref: 'Overwatch (2016)', desc: 'Juega a Overwatch', saga: /overwatch/i, goal: 1, avatar: A('mercy', 'Mercy', 'Overwatch', '#f2d27a') },
    { id: 'ewj', title: 'Groovy!', ref: 'Earthworm Jim (1994)', desc: 'Juega a Earthworm Jim', saga: /earthworm jim/i, goal: 1, avatar: A('earthwormjim', 'Earthworm Jim', 'Earthworm Jim', '#e8e8e8') },
    { id: 'tekken', title: 'GET READY FOR THE NEXT BATTLE!', ref: 'Tekken 3 (1997)', desc: 'Juega a un Tekken', saga: /tekken/i, goal: 1, avatar: A('jinkazama', 'Jin Kazama', 'Tekken', '#2b2b35') },
    { id: 'colossus', title: '¡Agro!', ref: 'Shadow of the Colossus (2005)', desc: 'Juega a Shadow of the Colossus o ICO', saga: /shadow of the colossus|\bico\b/i, goal: 1, avatar: A('wander', 'Wander', 'Shadow of the Colossus', '#6b4a2e') }, // 1.17.1: antes Agro (lo pidió Juanjo)
    { id: 'nier', title: 'Gloria a la humanidad', ref: 'NieR: Automata (2017)', desc: 'Juega a un NieR', saga: /\bnier\b/i, goal: 1, avatar: A('2b', '2B', 'NieR: Automata', '#2a2a2a') },
    { id: 'okami', title: '¡Pincel celestial!', ref: 'Ōkami (2006)', desc: 'Juega a Ōkami', saga: /(^|[^a-z])[oō]kami/i, goal: 1, avatar: A('amaterasu', 'Amaterasu', 'Ōkami', '#f4f1ea') },
    // --- Secretos: no se ve qué piden hasta conseguirlos ---
    { id: 'newgameplus', secret: true, title: 'Intensidad 9.0', ref: 'Kid Icarus: Uprising (2012)', desc: 'Termina el mismo juego dos veces', fn: (t) => t.n.replays, goal: 1, avatar: A('pit', 'Pit', 'Kid Icarus', '#f2efe6') },
    { id: 'rangos', secret: true, title: 'Rango S', ref: 'Bayonetta (2009)', desc: 'Pon 5 estrellas a 10 juegos', fn: (t) => t.n.perfect, goal: 10, avatar: A('bayonetta', 'Bayonetta', 'Bayonetta', '#2a2a3a') },
    { id: 'magikarp', secret: true, title: 'Magikarp usó Salpicadura… No ha tenido efecto', ref: 'Pokémon (1996)', desc: 'Pon media estrella a un juego', fn: (t) => t.n.halfStar, goal: 1, avatar: A('magikarp', 'Magikarp', 'Pokémon', '#f26b3a') },
    { id: 'deckard', secret: true, title: 'Stay a while and listen', ref: 'Diablo (1996)', desc: 'Escribe un comentario de más de 150 palabras', fn: (t) => (t.n.longest >= 150 ? 1 : 0), goal: 1, avatar: A('deckard', 'Deckard Cain', 'Diablo', '#8a7a5a') },
    { id: 'invader', secret: true, title: 'Hola, mundo', ref: 'Mario Bros. (1983)', desc: 'Juega a un juego de antes de 1980', fn: (t) => t.played.filter((x) => x.year && x.year < 1980).length, goal: 1, avatar: A('luigi', 'Luigi', 'Super Mario', '#2e9e44') },
    { id: 'luna', secret: true, title: 'Amanecer del primer día. Quedan 72 horas', ref: "Majora's Mask (2000)", desc: 'Anota juegos en tu diario 3 días seguidos', fn: (t) => streakDays(t), goal: 3, avatar: A('luna', 'La Luna', "Majora's Mask", '#c98a4a') },
    { id: 'ceniza', secret: true, title: 'Endure and survive', ref: 'The Last of Us (2013)', desc: 'Deja un juego a medias y termínalo después', fn: (t) => t.played.filter((x) => { const h = x.e.history || []; const i = h.findIndex((y) => y.status === 'abandonado'); return i >= 0 && h.slice(i + 1).some((y) => y.status === 'jugado'); }).length, goal: 1, avatar: A('joel', 'Joel', 'The Last of Us', '#6a5a46') },
  ];
  const AVATARS = ACHIEVEMENTS.map((a) => ({ ...a.avatar, ach: a }));
  const avatarById = (id) => AVATARS.find((a) => a.id === id) || extraAvatars().find((a) => a.id === id);

  // ---------- Datos ----------
  let prof = { name: '', avatar: '', console: '', unlocked: {}, tiers: {}, skins: {} };
  const saveProf = () => B.store.set('perfil', prof);
  let images = {}, imageNames = {}, imgStars = {}; // imgStars (2.15.11): rareza elegida con la carpeta 1-bronce … 5-rubi
   // id de avatar -> url (y nombre tal cual) de Relicario-datos/usuario/avatares/
  // 5.16.0: de una en una; si dos pantallas la piden a la vez, la lectura vieja no pisa a la nueva.
  let turno = Promise.resolve();
  const loadImages = () => (turno = turno.catch(() => {}).then(leeImagenes));
  async function leeImagenes() {
    // 5.16.0: lo nuevo se junta aparte y se cambia de golpe al final: si se vaciaba al empezar, el circulito de arriba perdía tu avatar al abrir la Tarjeta.
    const nImg = {}, nNom = {}, nEst = {}, nQui = {};
    try {
      const fileOf = {};
      for (const f of (B.listUserFiles ? await B.listUserFiles('avatares') : []) || []) {
        const m = /^(.+)\.(png|jpe?g|webp|gif|avif)$/i.exec(f.name);
        if (!m) continue;
        const k = m[1].toLowerCase(), prev = fileOf[k];
        if (f.stars) nEst[k] = Math.max(nEst[k] || 0, f.stars); // 2.15.11
        // 2.12.0: «link.png» y «link.gif» juntos = el mismo avatar; se ve el que se mueve y la quieta va al circulito.
        if (prev && isAnim(f.name) !== isAnim(prev.name)) {
          if (isAnim(f.name)) { nQui[f.url] = prev.url; } else { nQui[prev.url] = f.url; continue; }
        }
        nImg[k] = f.url; nNom[k] = m[1]; fileOf[k] = f;
      }
    } catch (e) { /* en la web no hay carpeta */ }
    try { skinDirs = (api.avatarSkins ? await api.avatarSkins() : null) || {}; } catch (e) { skinDirs = {}; }
    // 2.12.0: lo mismo dentro de la carpeta del personaje: «rojo.png» + «rojo.gif» son UNA skin (la carta y lo que
    // eliges siguen con el nombre de la quieta, así no pierdes las que ya tenías).
    for (const d of Object.values(skinDirs)) {
      const files = (d && d.files) || [], byBase = new Map(), out = [];
      for (const f of files) {
        const b = f.name.replace(/\.[^.]+$/, '').toLowerCase(), o = byBase.get(b);
        if (o && isAnim(o.name) !== isAnim(f.name)) {
          const anim = isAnim(f.name) ? f : o, still = anim === f ? o : f;
          nQui[anim.url] = still.url;
          Object.assign(o, { name: still.name, url: anim.url });
          continue;
        }
        if (!o) byBase.set(b, f);
        out.push(f);
      }
      if (d) d.files = out;
    }
    try { userFrases = (api.avatarFrases ? await api.avatarFrases() : null) || {}; } catch (e) { userFrases = {}; } frSrc = null; // 1.16.0
    try { sounds = (api.avatarSonidos ? await api.avatarSonidos() : null) || {}; } catch (e) { sounds = {}; } // 1.17.1
    images = nImg; imageNames = nNom; imgStars = nEst; stills = nQui; aliasFound = {};
    // 1.17.1: Agro ya no es avatar (su hueco es de Wander). Su imagen, si la tienes, no se vuelve avatar de sobre; y el
    // Wander que tenías de sobre («Wander - Shadow of the Colossus») pasa a ser el del logro, con su imagen y skins.
    for (const m of [images, imageNames, imgStars, skinDirs, sounds]) {
      for (const old of Object.keys(RETIRED)) delete m[old];
      for (const [id, alias] of Object.entries(ALIAS)) {
        // 2.3.0: da igual cómo se escriba el archivo («Red - Pokemon» sin tilde, mayúsculas…)
        const k = m[alias] !== undefined ? alias : Object.keys(m).find((x) => normFr(x) === normFr(alias));
        if (k === undefined) continue;
        if (m === images) aliasFound[id] = k;
        if (m[id] === undefined) m[id] = m[k]; delete m[k];
      }
    }
    extraCache = null;
    buscaRenombrados();
  }
  // 2.3.0: 21 avatares poco conocidos se cambian por iconos. Los de logros generales los sustituye el nuevo del mismo
  // logro; los de logros de un juego (que ahora son de otro juego) no tienen sustituto: quien los llevaba vuelve a su avatar de serie.
  let aliasFound = {}; // id de logro -> nombre con el que estaba en tu carpeta como avatar de sobre
  const RETIRED = { agro: 'wander', qbert: 'bowser', cats: 'red', astro: 'tifa', nemesis: 'leon', invader: 'luigi', ceniza: 'joel',
    arthur: '', ancestro: '', oca: '', inspector: '', gato: '', felyne: '', pinocho: '', marin: '', delilah: '', bb: '', hakim: '',
    quiet: '', spamton: '', zero: '', tri: '' }; // avatar que se quitó -> el que lo sustituye
  // avatar de logro <- el mismo personaje que antes salía en sobres («Personaje - Juego» en minúsculas)
  const ALIAS = { wander: 'wander - shadow of the colossus', dante: 'dante - devil may cry', red: 'red - pokémon', leon: 'leon - resident evil 4',
    tifa: 'tifa - final fantasy vii', bowser: 'bowser - super mario', luigi: 'luigi - super mario', joel: 'joel - the last of us',
    fox: 'fox mccloud - star fox', agente47: 'agent 47 - hitman', batman: 'batman - batman arkham', mewtwo: 'mewtwo - pokémon',
    jinkazama: 'jin kazama - tekken', ratchet: 'ratchet - ratchet & clank', sackboy: 'sackboy - littlebigplanet',
    diddy: 'diddy kong - donkey kong country', peach: 'peach - super mario', jak: 'jak - jak and daxter',
    earthwormjim: 'earthworm jim - earthworm jim', metaknight: 'meta knight - kirby', tails: 'tails - sonic the hedgehog',
    shadow: 'shadow - sonic the hedgehog' };

  // 5.17.1 (Juanjo): avatares de sobre a los que les has corregido el nombre del archivo. Si ya no está el de antes y sí
  // uno con el personaje y el juego bien escritos, es el mismo: conserva cartas, rareza, skin elegida y avatar puesto.
  const RENOMBRES = [['regina - dino crysis', 'regina - dino crisis', /\bregina\b/, /\bdino ?crisis\b/], ['kazuma kiryu (yakuza)', 'kazuma kiryu - yakuza', /\bkazuma\b/, /\byakuza\b/]];
  let renombrados = {}; // nombre de antes -> el de ahora
  function buscaRenombrados() {
    renombrados = {};
    const hay = [...new Set([...Object.keys(images), ...Object.keys(skinDirs)])];
    for (const [antes, bien, quien, juego] of RENOMBRES) {
      const son = hay.filter((x) => { const t = normFr(x).replace(/[^a-z0-9]+/g, ' '); return x !== antes && quien.test(t) && juego.test(t); });
      const k = son.includes(bien) ? bien : son.length === 1 ? son[0] : ''; // con varios parecidos, no se adivina
      if (!k) continue;
      if ((images[antes] && images[k]) || (skinDirs[antes] && skinDirs[k])) continue; // están los dos: son dos avatares
      renombrados[antes] = k;
      // Si solo cambiaste el nombre de la imagen o el de la carpeta de sus skins, lo que falta está con el de antes.
      for (const m of [images, imageNames, imgStars, skinDirs, sounds]) { if (m[antes] === undefined) continue; if (m[k] === undefined) m[k] = m[antes]; delete m[antes]; }
    }
    perfilRenombrado();
  }
  function perfilRenombrado() {
    for (const [antes, id] of Object.entries(renombrados)) { if (prof.avatar === antes) prof.avatar = id; if (prof.skins && prof.skins[antes] !== undefined && prof.skins[id] === undefined) prof.skins[id] = prof.skins[antes]; }
  }
  const nombreDeAntes = (id) => Object.keys(renombrados).find((a) => renombrados[a] === id) || '';

  // ---------- Sonidito al ponerte un avatar (1.17.1) ----------
  // Tuyo: «<id>.ogg|mp3|wav» o «Personaje - Juego.mp3» junto a la imagen, o un audio dentro de su carpeta (uno al azar).
  // Si no hay, suena un tintineo de serie (cada personaje en su tono). Respeta «Sonidos» y su volumen en Ajustes.
  let sounds = {}, avAudio = null;
  function soundOf(id) {
    const av = avatarById(id);
    const keys = [id];
    if (av) { keys.push(((skinDirs[id] && skinDirs[id].dir) || imageNames[id] || '').toLowerCase()); if (av.from) keys.push((av.name + ' - ' + av.from).toLowerCase()); }
    for (const k of keys) { const l = k && sounds[k]; if (l && l.length) return l[Math.floor(Math.random() * l.length)]; }
    return '';
  }
  function avatarSound(id) {
    const cfg = (B.config && B.config.ui) || {};
    if (cfg.sounds === false) return;
    const T = window.Theme && Theme.json || {};
    const vol = Math.min(1, (cfg.volume ?? 0.5) * (T.soundVolume ?? 0.6) * 1.6);
    if (avAudio) { avAudio.pause(); avAudio = null; }
    const M = window.Music, url = soundOf(id);
    if (url) {
      const a = new Audio(url); a.volume = vol; avAudio = a;
      let t = 0; const done = () => { clearTimeout(t); if (avAudio === a) avAudio = null; if (M && M.duck) M.duck(false); };
      a.onended = done; a.onerror = done; t = setTimeout(() => { a.pause(); done(); }, 8000); // como mucho 8 s
      if (M && M.duck) M.duck(true);
      setTimeout(() => a.play().catch(done), 90);
      return;
    }
    jingle(id, vol);
  }
  let ac = null;
  function jingle(id, vol) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const root = 523.25 * Math.pow(2, ((h % 7) - 3) / 12); // cada personaje en un tono
      const steps = [[0, 0], [4, 0.09], [7, 0.18], [12, 0.29]];
      const t0 = ac.currentTime + 0.08, out = ac.createGain(); out.gain.value = 0.22 * vol; out.connect(ac.destination);
      for (const [semi, at] of steps) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = (h >> 3) % 2 ? 'triangle' : 'sine'; o.frequency.value = root * Math.pow(2, semi / 12);
        g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(1, t0 + at + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + (semi === 12 ? 0.9 : 0.35));
        o.connect(g).connect(out); o.start(t0 + at); o.stop(t0 + at + 1);
      }
    } catch (e) { /* sin audio */ }
  }

  // ---------- Skins (1.9.0) ----------
  const api = window.boxshelf || {};
  let skinDirs = {}; // id de avatar -> { dir, files: [{ name, url }] } de usuario/avatares/<id>/
  const skinName = (file) => String(file).replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  // 1.9.1 · Avatares de los sobres: imágenes sueltas o carpetas de personajes SIN logro («Quirrel - Hollow Knight.png»,
  // «avatares\Quirrel - Hollow Knight\…»). No se ganan con logros: la primera carta del sobre te da el personaje y,
  // cuando ya es tuyo, salen sus skins.
  let extraCache = null;
  function extraAvatars() {
    if (extraCache) return extraCache;
    const known = new Set(AVATARS.map((a) => a.id)), seen = new Map();
    const add = (id, raw) => {
      if (known.has(id) || seen.has(id)) return;
      const i = raw.lastIndexOf(' - ');
      const name = (i > 0 ? raw.slice(0, i) : raw).replace(/[_]+/g, ' ').trim();
      let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      seen.set(id, { id, name: name.charAt(0).toUpperCase() + name.slice(1), from: i > 0 ? raw.slice(i + 3).trim() : '', color: `hsl(${h % 360} 55% 55%)`, extra: true });
    };
    for (const id of Object.keys(skinDirs)) add(id, skinDirs[id].dir || id);
    for (const id of Object.keys(images)) add(id, imageNames[id] || id);
    extraCache = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return extraCache;
  }
  // 1.16.0 · Frase propia de cada avatar (avatar-frases.js). Los de sobre se buscan por «personaje - juego».
  const normFr = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[:?*"<>|/\\]/g, '').replace(/\s+/g, ' ').trim();
  let frIdx = null, frSrc = null, userFrases = {}; // userFrases: las tuyas (avatares/*.txt), mandan sobre las de la app
  function fraseOf(id) {
    const F = window.RelicarioFrases || {}, av = avatarById(id);
    if (!av) return '';
    if (frSrc !== F) { frSrc = F; frIdx = new Map(); for (const k of Object.keys(userFrases)) frIdx.set(normFr(k), userFrases[k]); for (const k of Object.keys(F)) if (!frIdx.has(normFr(k))) frIdx.set(normFr(k), F[k]); }
    // Primero el id y «Personaje - Juego» exactos; el nombre solo, al final (hay nombres repetidos, como Clive o Axel).
    const raw = av.extra ? ((skinDirs[av.id] && skinDirs[av.id].dir) || imageNames[av.id] || '') : (ALIAS[av.id] || ''); // 2.3.0: el de sobre que era
    for (const k of [av.id, raw, av.name + (av.from ? ' - ' + av.from : ''), av.name]) { const f = k && frIdx.get(normFr(k)); if (f) return f; }
    const key = claveParecida(raw || av.name); // 5.7.2
    return (key && frIdx.get(normFr(key))) || '';
  }
  // 5.7.2: la imagen se llama un poco distinto («Lace de Hollow Knight»): personaje al principio o al final y, si queda algo más, su juego.
  function claveParecida(raw) {
    const t = normFr(raw).replace(/[^a-z0-9]+/g, ' ').trim();
    for (const [quien, juego, key] of window.RelicarioFrasesNombres || []) {
      const m = new RegExp(`^${quien}(?= |$)|(?<= )${quien}$`).exec(t); if (!m) continue;
      const resto = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).trim();
      if (!resto || /^\d+$/.test(resto) || new RegExp(`(^| )(${juego})( |$)`).test(resto)) return key;
    }
    return '';
  }
  const fraseHtml = (id, cls) => { const f = fraseOf(id); return f ? `<q class="av-frase ${cls || ''}">${esc(f)}</q>` : ''; };
  const isExtra = (id) => { const av = avatarById(id); return !!(av && av.extra); };
  // Todas las skins de un personaje. En los de logro, la primera es la básica (la del logro) y el resto se ganan en los
  // sobres (clave k:<id>/<archivo>). En los de sobre no hay básica: todas son cartas (la suelta es k:<id>/).
  function skinsOf(id) {
    const out = [], dir = (skinDirs[id] && skinDirs[id].files) || [], extra = isExtra(id);
    if (images[id]) out.push({ file: '', name: extra ? 'Original' : 'Original', url: images[id], base: !extra, key: extra ? `k:${id}/` : '', stars: imgStars[id] || 0 });
    dir.forEach((f, i) => {
      if (extra) { out.push({ file: f.name, name: skinName(f.name), url: f.url, base: false, key: `k:${id}/${f.name}`, stars: f.stars || 0 }); return; }
      const base = !images[id] && i === 0;
      out.push({ file: f.name, name: skinName(f.name), url: f.url, base, key: base ? '' : `k:${id}/${f.name}`, stars: f.stars || 0 });
    });
    return out;
  }
  const sobresHas = (k) => !!(k && window.RelicarioSobres && window.RelicarioSobres.has && window.RelicarioSobres.has(k));
  // 2.3.0: las cartas que ya tenías de un personaje de sobre que ahora es de logro siguen valiendo (k:<nombre antiguo>/…)
  const oldKey = (k) => { const m = /^k:([^/]+)\/(.*)$/.exec(k || ''); const al = m && (aliasFound[m[1]] || ALIAS[m[1]] || nombreDeAntes(m[1])); return al ? `k:${al}/${m[2]}` : ''; };
  const skinOwned = (s) => s.base || sobresHas(s.key) || sobresHas(oldKey(s.key));
  // ¿Es tuyo el personaje? Los de logro, con el logro; los de sobre, con cualquiera de sus cartas.
  function avUnlocked(av) {
    if (!av) return false;
    if (av.extra) return skinsOf(av.id).some(skinOwned);
    if (av.ach && prof.unlocked[av.ach.id]) return true;
    // 2.3.0: si ya lo habías sacado en un sobre cuando era avatar de sobre, sigue siendo tuyo
    const al = aliasFound[av.id] || ALIAS[av.id];
    return !!(al && (sobresHas(`k:${al}/`) || ((skinDirs[av.id] && skinDirs[av.id].files) || []).some((f) => sobresHas(`k:${al}/${f.name}`))));
  }
  // La imagen que lleva el personaje: la skin elegida si la tienes; si no, la básica (o la primera tuya).
  function imgOf(id) {
    const list = skinsOf(id);
    if (!list.length) return '';
    const want = prof.skins && Object.prototype.hasOwnProperty.call(prof.skins, id) ? prof.skins[id] : null;
    const s = want != null && list.find((x) => x.file === want && skinOwned(x));
    return (s || list.find(skinOwned) || list[0]).url;
  }
  // Cartas para los sobres: las skins extra de personajes de logro ya desbloqueados y, de los avatares de sobre, la
  // primera carta (el personaje) mientras no es tuyo y luego el resto de sus skins.
  function skinCards() {
    const out = [];
    const push = (av, s, first) => out.push({ key: s.key, name: s.file, url: s.url, title: first ? av.name : s.name, who: av.name, game: av.from, avatar: av.id, color: av.color, isAvatar: !!first, stars: s.stars || 0 });
    for (const av of AVATARS) {
      if (!avUnlocked(av)) continue;
      for (const s of skinsOf(av.id)) if (!s.base) push(av, s);
    }
    for (const av of extraAvatars()) {
      const list = skinsOf(av.id);
      if (!list.length) continue;
      push(av, list[0], true);
      if (avUnlocked(av)) for (const s of list.slice(1)) push(av, s);
    }
    return out;
  }
  function wearSkin(id, file) {
    const av = avatarById(id);
    if (!avUnlocked(av)) return false;
    const s = skinsOf(id).find((x) => x.file === file);
    if (!s || !skinOwned(s)) return false;
    prof.avatar = id; prof.skins = { ...(prof.skins || {}), [id]: file }; saveProf();
    avatarSound(id); // 1.17.1
    return true;
  }

  // Cifras de todo el tiempo (no solo de un año).
  // strict: solo juegos detectados. 1.1.1: los logros ya cuentan todo lo del diario (Juanjo: era muy difícil conseguir
  // alguno). Quien quiera lo de antes lo vuelve a poner en Ajustes → «Logros: solo juegos detectados».
  const STRICT_KEY = 'rel-logros-solo-detectados';
  const strictOn = () => localStorage.getItem(STRICT_KEY) === 'si';
  function totals(strict) {
    if (strict && !strictOn()) strict = false;
    const games = new Map((B.library.games || []).map((g) => [g.id, g]));
    const played = [];
    let comments = 0, rated = 0, favorites = 0, ratingSum = 0, dropped = 0, replays = 0, perfect = 0, halfStar = 0, longest = 0;
    for (const [id, e] of Object.entries(D.data.games)) {
      if (strict && !e.verified) continue;
      comments += (e.comments || []).length;
      if (e.rating) { rated++; ratingSum += e.rating; }
      if (e.favorite) favorites++;
      if (e.status === 'abandonado') dropped++;
      if ((e.history || []).filter((h) => h.status === 'jugado').length >= 2) replays++;
      if (e.rating === 10) perfect++;
      if (e.rating === 1) halfStar++;
      for (const c of e.comments || []) longest = Math.max(longest, c.text.split(/\s+/).filter(Boolean).length);
      if (PLAYED.has(e.status) || (e.history || []).some((h) => PLAYED.has(h.status))) {
        const g = games.get(id) || {};
        played.push({ id, e, g, title: g.title || e.title || '', platform: g.platform || e.platform, year: g.year || e.year, cover: D.coverOf(id, e, g), genre: g.genre || e.genre || '',
          finished: e.status === 'jugado' || (e.history || []).some((h) => h.status === 'jugado') });
      }
    }
    const thisYear = new Date().getFullYear();
    const plats = new Map();
    for (const x of played) if (x.platform) plats.set(x.platform, (plats.get(x.platform) || 0) + 1);
    return {
      played, plats: [...plats].sort((a, b) => b[1] - a[1]),
      n: { played: played.length, finished: played.filter((x) => x.finished).length, consoles: plats.size,
           retro: played.filter((x) => x.year && x.year < 1990).length, comments, rated, favorites, dropped, replays, perfect, halfStar, longest,
           year: played.filter((x) => (x.e.history || []).some((h) => PLAYED.has(h.status) && +String(h.date).slice(0, 4) === thisYear)).length },
      avg: rated ? ratingSum / rated / 2 : 0,
    };
  }
  const progressRaw = (a, t) => (
    a.fn ? a.fn(t)
    : a.saga ? t.played.filter((x) => a.saga.test(x.title)).length
    : a.genre ? t.played.filter((x) => a.genre.test(x.genre)).length
    : a.family ? t.played.filter((x) => a.family.includes(x.platform)).length
    : t.n[a.stat] || 0);
  const progressOf = (a, t) => Math.min(a.goal, progressRaw(a, t));

  // Niveles bronce / plata / oro: en sagas, géneros y familias de consolas.
  // Bronce es el propio logro; plata y oro piden más juegos.
  const TIER_NAMES = ['Bronce', 'Plata', 'Oro'], TIER_ICONS = ['🥉', '🥈', '🥇'];
  function tierGoals(a) {
    if (a.secret || a.fn) return null;
    if (a.saga && a.goal >= 2) return [a.goal, Math.max(5, a.goal + 2), Math.max(10, a.goal + 5)];
    if (a.genre || a.family) return [a.goal, Math.round(a.goal * 2.5), a.goal * 5];
    return null;
  }
  // Nivel conseguido: -1 bloqueado, 0 bronce (o logro sin niveles), 1 plata, 2 oro.
  const tierOf = (a) => (!prof.unlocked[a.id] ? -1 : prof.tiers && prof.tiers[a.id] ? Math.max(0, ...Object.keys(prof.tiers[a.id]).map(Number)) : 0);
  // Desde cuándo juegas (primer juego detectado o anotado), para decir cuánto tardaste en cada logro.
  function startDate() {
    let first = '';
    for (const e of Object.values(D.data.games)) {
      const d = (e.verified && e.verified.first) || (e.history && e.history[0] && e.history[0].date) || '';
      if (d && (!first || d < first)) first = d;
    }
    return first;
  }
  // Fecha en que se llegó a n juegos de un logro (para no poner «hoy» al desbloquear con datos antiguos).
  function reachedDate(a, t, n) {
    const match = a.saga ? (x) => a.saga.test(x.title) : a.genre ? (x) => a.genre.test(x.genre) : a.family ? (x) => a.family.includes(x.platform)
      : a.stat === 'played' ? () => true : a.stat === 'finished' ? (x) => x.finished : null;
    if (!match) return D.today();
    const dates = t.played.filter(match).map((x) => {
      const h = (x.e.history || []).filter((h) => PLAYED.has(h.status)).map((h) => h.date).sort()[0];
      return (x.e.verified && x.e.verified.first) || h || x.e.date || '';
    }).filter(Boolean).sort();
    return dates[n - 1] || D.today();
  }
  const daysBetween = (a, b) => Math.max(0, Math.round((D.parse(b) - D.parse(a)) / 86400000));

  // Revisa logros nuevos y avisa. silent: al arrancar con datos antiguos, sin una lluvia de avisos.
  function checkAchievements(silent) {
    const t = totals(true), fresh = [];
    for (const a of ACHIEVEMENTS) if (!prof.unlocked[a.id] && progressOf(a, t) >= a.goal) { prof.unlocked[a.id] = reachedDate(a, t, a.goal); fresh.push(a); }
    const ups = [];
    prof.tiers = prof.tiers || {};
    for (const a of ACHIEVEMENTS) {
      const goals = tierGoals(a);
      if (!goals || !prof.unlocked[a.id]) continue;
      const raw = progressRaw(a, t);
      for (const k of [1, 2]) {
        if (raw >= goals[k] && !(prof.tiers[a.id] && prof.tiers[a.id][k])) {
          prof.tiers[a.id] = { ...(prof.tiers[a.id] || {}), [k]: reachedDate(a, t, goals[k]) };
          ups.push([a, k]);
        }
      }
    }
    if (ups.length && !fresh.length) {
      saveProf();
      if (silent) return;
      if (window.Theme) Theme.play('accept');
      const [a, k] = ups[ups.length - 1];
      D.toast(ups.length === 1 ? `${TIER_ICONS[k]} ${TIER_NAMES[k]} en «${a.title}»` : `${TIER_ICONS[k]} ${ups.length} logros suben de nivel`);
      return;
    }
    if (!fresh.length) return;
    if (!prof.avatar) prof.avatar = fresh[0].avatar.id;
    saveProf();
    if (silent) return;
    if (window.Theme) Theme.play('accept');
    if (fresh.length === 1) D.toast(`🏆 «${fresh[0].title}» · Desbloqueas a ${fresh[0].avatar.name}`);
    else D.toast(`🏆 ${fresh.length} logros nuevos · Mira tus avatares en Mi perfil`);
  }

  // ---------- Avatares animados (2.12.0) ----------
  // Un avatar o una skin puede ser un .gif (o .webp animado): se mueve en Mi perfil, la Tarjeta, Logros y avatares y los
  // sobres. En el circulito de arriba sale QUIETO para no distraer: la .png con el mismo nombre si la hay; si no, el
  // primer fotograma (se saca una vez y se guarda en memoria).
  const isAnim = (name) => /\.(gif|webp)(\?|$)/i.test(String(name || ''));
  let stills = {}; // url animada -> url de la imagen quieta con el mismo nombre
  const frozen = new Map(); // url animada -> Promise<url del primer fotograma>
  function firstFrame(url) {
    if (frozen.has(url)) return frozen.get(url);
    const toUrl = (cv) => new Promise((r) => cv.toBlob((b) => r(b ? URL.createObjectURL(b) : url), 'image/png'));
    const viaDecoder = async () => {
      if (!window.ImageDecoder) throw new Error('sin ImageDecoder');
      const res = await fetch(url), type = /\.gif(\?|$)/i.test(url) ? 'image/gif' : 'image/webp';
      const dec = new ImageDecoder({ data: await res.arrayBuffer(), type });
      try {
        await dec.tracks.ready;
        if (dec.tracks.selectedTrack && !dec.tracks.selectedTrack.animated) return url; // un .webp quieto: tal cual
        const { image } = await dec.decode({ frameIndex: 0 });
        const cv = document.createElement('canvas'); cv.width = image.displayWidth; cv.height = image.displayHeight;
        cv.getContext('2d').drawImage(image, 0, 0); image.close();
        return toUrl(cv);
      } finally { dec.close(); }
    };
    const viaImage = () => new Promise((r) => { // plan B: dibujarla en cuanto carga (es el primer fotograma)
      const im = new Image();
      im.onload = () => { try { const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext('2d').drawImage(im, 0, 0); toUrl(cv).then(r); } catch (e) { r(url); } };
      im.onerror = () => r(url); im.src = url;
    });
    const p = viaDecoder().catch(viaImage);
    frozen.set(url, p);
    return p;
  }
  const frozenNow = new Map(); // url animada -> url quieta ya lista
  function stillUrl(url) {
    if (!url || !isAnim(url)) return url;
    if (stills[url]) return stills[url];
    if (frozenNow.has(url)) return frozenNow.get(url);
    firstFrame(url).then((u) => {
      frozenNow.set(url, u);
      document.querySelectorAll('img[data-still-of]').forEach((im) => { if (im.dataset.stillOf === url) { im.src = u; im.removeAttribute('data-still-of'); } });
    });
    return '';
  }
  // Para fotos (la Tarjeta en PNG): pasa a quietos los avatares que se mueven dentro de root; devuelve cómo deshacerlo.
  async function freezeAvatars(root) {
    const list = [...(root || document).querySelectorAll('.pf-avatar img')].filter((im) => isAnim(im.getAttribute('src')));
    const back = [];
    for (const im of list) {
      const src = im.getAttribute('src'), u = stills[src] || await firstFrame(src);
      if (u && u !== src) { back.push([im, src]); im.src = u; }
    }
    if (list.length) await new Promise((r) => setTimeout(r, 60));
    return () => back.forEach(([im, src]) => { im.src = src; });
  }

  // ---------- Avatar ----------
  const initials = (s) => String(s || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  function avatarHtml(id, cls = '', locked = false) {
    const av = avatarById(id);
    if (!av) {
      // Sin avatar todavía: la inicial de tu nombre.
      return `<div class="pf-avatar pf-avatar-none ${cls}"><span>${esc(initials(prof.name || 'Jugador'))}</span></div>`;
    }
    const img = !locked && imgOf(av.id);
    // 2.12.0: el circulito de arriba (st-av), quieto aunque el avatar sea animado.
    const still = img && /(^|\s)st-av(\s|$)/.test(cls) && isAnim(img) ? stillUrl(img) : null;
    const tag = still === '' ? `<img data-still-of="${esc(img)}" alt="">` : `<img src="${esc(still || img)}" alt="">`;
    return `<div class="pf-avatar ${locked ? 'locked' : ''} ${img ? 'has-img' : ''} ${cls}" style="--av:${av.color}" data-avatar="${av.id}">
      ${img ? tag : `<span>${locked ? '?' : esc(initials(av.name))}</span>`}
      ${locked ? '<i class="pf-lock">🔒</i>' : ''}</div>`;
  }

  // ---------- Pantalla Mi perfil ----------
  function favConsole(t) {
    const plats = B.library.platforms || [];
    const id = prof.console || (t.plats[0] && t.plats[0][0]);
    return plats.find((p) => p.id === id) || null;
  }
  // 5.12.0 (Juanjo): dos distribuciones, en Ajustes → Pantalla y tema → «Distribución de Mi perfil» (config.ui.perfil):
  //  · tarjeta (de serie): la de antes de la 5.9.0, con todo a la vista: tu tarjeta a un lado y tus cifras, favoritos, cartas y logros al otro.
  //  · portada: una sola pantalla con una ilustración de tus juegos arriba, tu avatar encima y debajo las opciones y lo tuyo. Sustituye al menú.
  const distri = () => (((B.config && B.config.ui) || {}).perfil === 'portada' ? 'portada' : 'tarjeta');
  const fondos = new Map(); // el fondo de cada distribución no se rehace al repintar, para que no parpadee
  // otro: al entrar en la «Portada», una ilustración nueva (al volver de una de sus pantallas se queda la que había).
  function conFondo(el, d, otro) {
    const hoy = new Date().toDateString(), k = d + (el.dataset.screen || ''); let f = fondos.get(k);
    if (otro && f && !f.nueva) { f.n.remove(); f = null; }
    if (!f || f.hoy !== hoy || f.av !== prof.avatar) {
      const n = document.createElement('div'); n.className = `yo-bg pf-bg pf-bg-${d}`; f = { n, hoy, av: prof.avatar, nueva: true }; fondos.set(k, f); setTimeout(() => { f.nueva = false; });
      if (window.RelicarioYo) window.RelicarioYo.pinta(n, d === 'portada');
    }
    el.prepend(f.n);
  }
  // Los favoritos llenan su cuadro: con la forma de cada carátula se prueba cuántas y en qué filas (1 o 2, para que salgan grandes) dejan menos hueco,
  // siempre por orden y sin recortar ninguna. Van en % del cuadro. Salen todas a la vez.
  let cupo = {};
  const HUECO = 12; // entre carátulas, a 1280 de ancho
  function reparte(formas, W, H, g) {
    let mejor = null;
    const prueba = (filas, n) => {
      const hs = filas.map((f) => (W - g * (f.length - 1)) / f.reduce((t, a) => t + a, 0)), total = hs.reduce((t, h) => t + h, 0), sitio = H - g * (filas.length - 1);
      const s = Math.min(1, sitio / total); if (sitio <= 0 || hs.some((h) => h <= 0)) return;
      const llena = filas.reduce((t, f, i) => t + hs[i] * s * hs[i] * s * f.reduce((q, a) => q + a, 0), 0) / (W * H);
      const nota = llena - .12 * (Math.max(...hs) / Math.min(...hs) - 1) + .03 * n;
      if (!mejor || nota > mejor.nota) mejor = { nota, n, filas, hs: hs.map((h) => h * s) };
    };
    const corta = (desde, n, filas) => {
      if (desde === n) { prueba(filas, n); return; }
      if (filas.length === 2) return;
      for (let k = desde + 1; k <= n; k++) corta(k, n, [...filas, formas.slice(desde, k)]);
    };
    for (let n = Math.min(3, formas.length); n <= formas.length; n++) corta(0, n, []);
    return mejor;
  }
  async function caben(el, llave) {
    const c = el.querySelector('.pf-shelf'); if (!c) return;
    const ns = [...c.children];
    await Promise.race([Promise.all(ns.map((n) => { const im = n.querySelector('img'); return im && im.decode().catch(() => {}); })), new Promise((ok) => setTimeout(ok, 4000))]); // si una tarda, las demás no esperan más
    if (!c.isConnected || !c.offsetHeight) return;
    const W = c.clientWidth, H = c.clientHeight, g = HUECO * W / (distri() === 'portada' ? 370 : 405);
    const formas = ns.map((n) => { const im = n.querySelector('img'); return im && im.naturalWidth ? Math.min(2, Math.max(.5, im.naturalWidth / im.naturalHeight)) : .72; });
    const r = reparte(formas, W, H, g); if (!r) return;
    let i = 0, y = (H - r.hs.reduce((t, h) => t + h, 0) - g * (r.filas.length - 1)) / 2;
    r.filas.forEach((f, q) => {
      const h = r.hs[q]; let x = (W - f.reduce((t, a) => t + a * h, 0) - g * (f.length - 1)) / 2;
      for (const a of f) { ns[i++].style.cssText = `left:${x / W * 100}%;top:${y / H * 100}%;width:${a * h / W * 100}%;height:${h / H * 100}%`; x += a * h + g; }
      y += h + g;
    });
    ns.slice(i).forEach((n) => { if (n === B.focused) B.focus(ns[i - 1]); n.remove(); });
    c.classList.add('lista');
    if (cupo.llave !== llave) cupo = { llave, ids: ns.slice(0, i).map((n) => n.dataset.juego) };
  }
  function renderProfile(el) {
    const t = totals(), u = prof.unlocked || {}, av = avatarById(prof.avatar), pc = favConsole(t), portada = distri() === 'portada';
    const unlocked = ACHIEVEMENTS.filter((a) => u[a.id]), recent = unlocked.slice().sort((a, b) => String(u[b.id]).localeCompare(u[a.id]));
    let persona = '';
    try { const W = window.Wrapped, ys = W && W.stats(new Date().getFullYear()); if (ys && ys.list.length) persona = W.persona(ys)[0]; } catch (e) { /* sin datos */ }
    const shelf = t.played.filter((x) => x.e.favorite || x.e.rating)
      .sort((a, b) => (b.e.favorite - a.e.favorite) || (b.e.rating || 0) - (a.e.rating || 0)).slice(0, portada ? 8 : 10);
    // Las que cupieron la otra vez: así al volver no cambia el número de botones y la selección cae donde estaba.
    const llave = `${distri()} ${innerWidth}x${innerHeight} ${shelf.map((x) => x.id)}`; if (cupo.llave === llave) shelf.splice(0, 99, ...shelf.filter((x) => cupo.ids.includes(x.id)));
    const stats = [['jugados', t.n.played], ['terminados', t.n.finished], ['consolas', t.n.consoles], ['logros', unlocked.length],
      ['nota media', t.avg ? t.avg.toLocaleString('es', { maximumFractionDigits: 1 }) + ' ★' : '—'], [`en ${new Date().getFullYear()}`, t.n.year]];
    const cifras = `<div class="pf-stats">${stats.map(([l, v]) => `<div class="pf-stat" data-entra><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
    const favs = `<div class="pf-bl pf-favs" data-entra><h2 class="pf-h">Mis favoritos</h2>
      ${shelf.length ? `<div class="pf-shelf">${shelf.map((x) => `<button type="button" class="pf-cover" data-nav data-juego="${esc(x.id)}" title="${esc(x.title)}">${x.cover ? `<img src="${esc(x.cover)}" alt="${esc(x.title)}">` : `<span class="pf-sincar">${esc(x.title)}</span>`}</button>`).join('')}</div>`
        : '<p class="empty">Aquí saldrán tus juegos favoritos y los de mejor nota. Márcalos en la pestaña Diario de cada ficha.</p>'}</div>`;
    const S = window.RelicarioSobres, cartas = S && S.expoHtml ? '<div class="pf-bl pf-cartas" data-entra data-nav data-act="expo"><h2 class="pf-h">Mis cartas</h2><div class="sb-expo"></div></div>' : '';
    // 2.5: tus últimos logros de RetroAchievements (si tienes la cuenta puesta) van delante de los de relicario.
    const RA = window.RelicarioRA, cab = portada ? 2 : 4, ra = RA ? RA.chipsHtml(recent.length ? cab / 2 : cab) : '', nRa = ra ? (ra.match(/ra-chip"/g) || []).length : 0;
    const rp = RA && RA.perfil, puntos = rp && rp.user && !portada ? `<small>RetroAchievements: ${nf(rp.points)} puntos</small>` : '';
    const ultimos = `<div class="pf-bl pf-ult" data-entra data-nav data-act="avatars"><h2 class="pf-h">Últimos logros${puntos}</h2>
      ${ra || recent.length ? `<div class="pf-recent">${ra}${recent.slice(0, cab - nRa).map((a) => `<div class="pf-chip">${avatarHtml(a.avatar.id, 'pf-avatar-sm')}<span><b>${esc(a.title)}</b>${esc(a.avatar.name)}</span></div>`).join('')}</div>`
        : '<p class="empty">Marca tu primer juego como jugado (X en la fila de juegos) y desbloquearás tu primer avatar.</p>'}</div>`;
    const quien = av ? esc(av.name) : 'Sin avatar todavía', frase = av ? fraseHtml(av.id, 'pf-frase') : '';
    const boton = (act, txt) => `<button type="button" class="btn" data-nav data-act="${act}">${txt}</button>`;
    const consola = `<div class="pf-console diary-row" data-nav data-act="console"><span class="diary-label">Consola favorita</span>
      <span class="diary-value"><b class="diary-arrow">‹</b><span class="diary-v"${pc ? ` title="${esc(pc.name)}"` : ''}>${pc ? (pc.logo ? `<img class="pf-console-logo" src="${esc(pc.logo)}" alt="${esc(pc.name)}">` : esc(pc.name)) : '—'}</span><b class="diary-arrow">›</b></span></div>`;
    el.classList.remove('pf-portada', 'pf-tarjeta'); el.classList.add('pf-screen', `pf-${distri()}`);
    el.style.setProperty('--pf-c', av ? av.color : 'var(--bs-color-accent)');
    if (!portada) {
      el.innerHTML = `<div class="pf">
        <aside class="pf-card" data-entra><div class="pf-cara">${avatarHtml(prof.avatar, 'pf-avatar-xl')}</div><h1 class="pf-name">${esc(prof.name || 'Jugador')}</h1>
          <div class="pf-sub">${quien}${av && av.from ? ' · ' + esc(av.from) : ''}</div>${frase}${persona ? `<div class="pf-persona">${esc(persona)}</div>` : ''}
          <div class="pf-actions">${boton('name', 'Cambiar nombre')}${boton('avatars', 'Cambiar avatar')}${boton('card', 'Tarjeta para compartir')}${consola}</div></aside>
        <section class="pf-main">${cifras}<div class="pf-dos">${favs}${cartas}</div>${ultimos}</section></div>`;
    } else {
      const items = B.yoItems().filter((x) => x.s.label !== 'Mi perfil');
      el.innerHTML = `<div class="pf">
        <header class="pf-head" data-entra>${avatarHtml(prof.avatar, 'pf-avatar-xl')}<div class="pf-id"><div><h1 class="pf-name">${esc(prof.name || 'Jugador')}</h1>${boton('edit', 'Editar perfil')}</div>
          <div class="pf-sub">${quien}${persona ? ` · ${esc(persona)}` : ''}${frase}</div></div>${cifras}</header>
        <div class="pf-fila" style="--n:${items.length}">${items.map((x, i) => { let v = ''; try { v = x.s.value() || ''; } catch (e) { /* sin dato */ }
          return `<button type="button" class="pf-pan" data-entra data-nav data-pan="${i}"><span class="pf-ar">${dibujo(x, recent)}</span><span class="pf-tx"><b data-titulo>${esc(x.s.label)}</b><small>${esc(v || x.text)}</small></span></button>`; }).join('')}</div>
        <div class="pf-tres">${favs}${cartas}${ultimos}</div></div>
        <div class="pf-edit nav-trap" ${editando ? '' : 'hidden'}><div class="pf-edit-in"><h2>Editar perfil</h2>${boton('name', 'Cambiar nombre')}${boton('avatars', 'Cambiar avatar')}${consola}</div></div>`;
      el.querySelectorAll('[data-pan]').forEach((b) => { b.onclick = async () => { if (window.Theme) Theme.play('accept'); await items[+b.dataset.pan].s.accept(); }; });
      conNav(el.querySelector('.pf-edit'), editando);
      el.querySelector('.pf-edit').onclick = (ev) => { if (ev.target.classList.contains('pf-edit')) editar(el, false); };
      el.querySelector('[data-act="edit"]').onclick = () => editar(el, true);
    }
    conFondo(el, distri()); caben(el, llave);
    const abre = (act, f) => el.querySelectorAll(`[data-act="${act}"]`).forEach((b) => { b.onclick = f; });
    abre('name', () => D.editText({
      kicker: 'Tu nombre', title: 'Mi perfil', initial: prof.name, max: 24,
      onSave: (txt) => { prof.name = txt; saveProf(); setTimeout(() => B.refresh(), 0); },
    }));
    abre('avatars', () => { editando = false; B.openScreen('logros'); });
    abre('card', () => B.openScreen('tarjeta'));
    abre('console', () => changeConsole(1));
    el.querySelectorAll('[data-juego]').forEach((b) => { b.onclick = () => { const g = (B.library.games || []).find((x) => x.id === b.dataset.juego); if (g) B.openGame(g); else D.toast('Este juego no está en la biblioteca'); }; });
    if (S && S.expoBind) { S.expoBind(el); const x = el.querySelector('.sb-expo'); if (x) x.onclick = null; abre('expo', () => B.openScreen('sobres-expo')); } // 2.14.0: expositor de cartas
  }
  // El dibujo de cada opción de la portada, con lo tuyo; si aún no hay nada, su símbolo.
  function dibujo(x, recent) {
    const l = x.s.label, c = window.RelicarioYo ? window.RelicarioYo.cosas(l) : [], im = (s) => `<img src="${esc(s)}" alt="">`, nada = `<i class="pf-sim">${esc(x.icon || '★')}</i>`;
    if (l === 'Logros y avatares') return recent.length ? `<span class="pf-mur">${recent.slice(0, 8).map((a) => avatarHtml(a.avatar.id)).join('')}</span>` : nada;
    if (l === 'Tarjeta de jugador') return `<span class="pf-mini">${avatarHtml(prof.avatar)}<i></i><i></i><s></s></span>`;
    if (l === 'Tu vida jugona') {
      const n = new Map(); for (const id of Object.keys(D.data.games)) { const g = porId().get(id); if (g) n.set(g.platform, (n.get(g.platform) || 0) + 1); }
      const ps = [...n].sort((a, b) => b[1] - a[1]).map(([id]) => (B.library.platforms || []).find((p) => p.id === id)).filter((p) => p && (p.photo || p.logo)).slice(0, 2), fotos = ps.every((p) => p.photo);
      return ps.length ? `<span class="pf-cons${fotos ? '' : ' pf-logos'}">${ps.map((p) => im(fotos ? p.photo : p.logo || p.photo)).join('')}</span>` : nada;
    }
    if (!c.length) return nada;
    return l === 'Mi historia' && c.length > 2 ? `<span class="pf-fan">${c.slice(0, 3).map(im).join('')}</span>` : im(c[0]);
  }
  let fichas = null, fichasDe = null;
  const porId = () => { const g = B.library.games || []; if (fichasDe !== g) { fichasDe = g; fichas = new Map(g.map((x) => [x.id, x])); } return fichas; };
  const DIST = [['tarjeta', 'Tu tarjeta a un lado'], ['portada', 'Portada']];
  B.registerSetting({
    label: 'Distribución de Mi perfil', section: 'pantalla',
    value: () => DIST.find((q) => q[0] === distri())[1],
    change: () => { B.config.ui.perfil = distri() === 'portada' ? 'tarjeta' : 'portada'; },
  });
  let editando = false;
  const conNav = (c, si) => c.querySelectorAll('[data-act]').forEach((b) => b.toggleAttribute('data-nav', si)); // cerrada, las flechas no entran en ella
  function editar(el, si) {
    editando = si;
    const c = el.querySelector('.pf-edit'); if (!c) return;
    c.hidden = !si; conNav(c, si);
    if (window.Theme) Theme.play(si ? 'accept' : 'back');
    B.focus(el.querySelector(si ? '[data-act="name"]' : '[data-act="edit"]')); B.hints();
  }
  // Repinta Mi perfil donde esté (llegan los logros de fuera, cambia la consola) sin mover la selección ni cerrar la ventana de editar.
  function repinta() {
    const scr = document.querySelector('.screen.active.pf-screen'); if (!scr || (B.screen !== 'perfil' && B.screen !== 'yo')) return;
    const i = [...scr.querySelectorAll('[data-nav]')].indexOf(B.focused), ab = editando;
    renderProfile(scr); editando = ab;
    const it = [...scr.querySelectorAll('[data-nav]')]; if (i >= 0 && it.length) B.focus(it[Math.min(i, it.length - 1)]);
  }
  function changeConsole(d) {
    const opts = ['', ...(B.library.platforms || []).map((p) => p.id)];
    prof.console = opts[(opts.indexOf(prof.console || '') + d + opts.length) % opts.length];
    saveProf();
    if (window.Theme) Theme.play('move');
    repinta();
    const c = document.querySelector('.screen.active [data-act="console"]');
    if (c) B.focus(c);
  }
  // Lo que comparten la pantalla «perfil» y, con la portada, la del menú (yo.js).
  let recien = null; // recién pintada: al enseñarla no hace falta repintarla
  const pantalla = {
    render(el) { editando = false; renderProfile(el); recien = el; setTimeout(() => { recien = null; }); },
    onShow(el) { if (recien === el) { recien = null; if (distri() === 'portada') conFondo(el, 'portada', true); const x = el.querySelector('.pf-pan'); if (x) setTimeout(() => B.focus(x), 0); return; } editando = false; renderProfile(el); }, // al volver puede haber cambiado algo
    onAction(action) {
      const f = B.focused;
      if (action === 'back' && editando) { editar(document.querySelector('.screen.active'), false); return true; }
      if (f && f.dataset.act === 'console' && (action === 'left' || action === 'right')) { changeConsole(action === 'left' ? -1 : 1); return true; }
      return false;
    },
    get hints() {
      const f = B.focused, d = (f && f.dataset) || {};
      return [...(d.act === 'console' ? [['◀ ▶', 'Cambiar']] : [['A', d.act === 'expo' ? 'Elegir mis cartas' : d.juego ? 'Ver ficha' : d.act === 'avatars' && f.classList.contains('pf-ult') ? 'Ver mis logros' : d.pan ? 'Abrir' : 'Elegir']]), ['B', 'Volver']];
    },
  };
  B.registerScreen('perfil', { render: pantalla.render, onShow: pantalla.onShow, onAction: pantalla.onAction, get hints() { return pantalla.hints; }, crumb: ['Mi perfil'] });

  // ---------- Pantalla Logros y avatares ----------
  function whenText(a) {
    const d = prof.unlocked[a.id], st = startDate();
    if (!d) return '';
    const n = st ? daysBetween(st, d) : 0;
    return `Conseguido el ${D.fmtDateLong(d)}${st && n ? ` · a los ${n} ${n === 1 ? 'día' : 'días'} de empezar` : ''}`;
  }
  function tierHtml(a, t) {
    const goals = tierGoals(a);
    if (!goals) return '';
    const k = tierOf(a), raw = progressRaw(a, t);
    const next = k < 2 ? goals[k + 1] : null;
    return `<span class="ach-tiers">${TIER_NAMES.map((n, i) => `<i class="t${i} ${i <= k ? 'on' : ''}" title="${n}: ${goals[i]}">${TIER_ICONS[i]}</i>`).join('')}
      ${next ? `<span class="ach-bar ach-bar-next"><i style="width:${Math.min(100, (raw / next) * 100)}%"></i></span><span class="ach-n">${raw} / ${next} para ${TIER_NAMES[k + 1].toLowerCase()}</span>` : '<span class="ach-n">¡Nivel máximo!</span>'}</span>`;
  }
  // ---------- 5.9.0: la pared de Logros, con tres apartados (LB RB): relicario, RetroAchievements y Steam ----------
  let fuente = 'relicario', pared = 0; // pared: turno de lo que se está cargando
  // 5.12.0 (Juanjo): las caras de la pared salen todas a la vez. Cada avatar se encoge una vez (192 px) y se queda en memoria; se van haciendo
  // en ratos libres tras arrancar, así que al entrar ya están; si aún no, va la grande. Los que se mueven van tal cual.
  const minis = new Map(), LADO = 192; // url → la pequeña, o la promesa de tenerla
  const miniYa = (u) => { const m = minis.get(u); return typeof m === 'string' ? m : ''; };
  function mini(u) {
    if (minis.has(u)) return Promise.resolve(minis.get(u));
    const p = (async () => {
      if (/\.gif(\?|$)/i.test(u)) return u;
      const b = await (await fetch(u)).blob(), h = new Uint8Array(await b.slice(0, 64).arrayBuffer());
      if (String.fromCharCode(...h).includes('ANIM')) return u; // un .webp que se mueve
      let im = await createImageBitmap(b); const k = LADO / Math.min(im.width, im.height);
      if (k >= 1) { im.close(); return u; }
      const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); im.close();
      const o = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.9)); return o ? URL.createObjectURL(o) : u;
    })().catch(() => u).then((r) => { minis.set(u, r); return r; });
    minis.set(u, p); return p;
  }
  function caliente() { // de una en una y solo en ratos libres
    const l = [...new Set([...ACHIEVEMENTS.map((a) => a.avatar.id), ...extraAvatars().filter(avUnlocked).map((a) => a.id)].map(imgOf).filter(Boolean))];
    const sigue = () => { const u = l.shift(); if (u) requestIdleCallback(() => mini(u).then(sigue)); }; sigue();
  }
  setTimeout(() => loaded.then(caliente), 9000);
  const puestas = new Map(); // insignias de fuera ya cargadas: url → su <img>, para que al repintar no parpadeen
  const VISTA = 64; // las que se ven al entrar
  // Enseña la pared de una vez, cuando lo que se ve está listo. Si algo tarda más de la cuenta, no se espera: sale después, con su fundido.
  function salenJuntas(grid, tope = 2500) {
    const ims = [...grid.querySelectorAll('img:not(.lista)')]; if (!ims.length) return;
    grid.classList.add('ach-espera');
    const pon = async (im) => {
      im.src = im.dataset.cara || im.dataset.placa;
      await im.decode().then(() => true, () => navigator.onLine).then((si) => { if (si && im.dataset.placa) puestas.set(im.dataset.placa, im); }); im.classList.add('lista'); // la que falla tampoco se vuelve a pedir, salvo que fuera por no haber internet
    };
    const vistas = Promise.all(ims.slice(0, VISTA).map(pon));
    vistas.then(async () => { for (let i = VISTA; i < ims.length && grid.isConnected; i += 16) await Promise.all(ims.slice(i, i + 16).map(pon)); }); // las de más abajo, a tandas
    Promise.race([vistas, new Promise((ok) => setTimeout(ok, tope))]).then(() => grid.classList.remove('ach-espera'));
  }
  const cara = (id) => { const i = imgOf(id), av = avatarById(id), m = i && miniYa(i); return i ? (m ? `<img class="lista" src="${esc(m)}" alt="" decoding="sync">` : `<img data-cara="${esc(i)}" alt="">`) : `<span class="ach-ini">${esc(initials(av ? av.name : id))}</span>`; };
  const nf = (n) => Number(n || 0).toLocaleString('es', { useGrouping: 'always' });
  const steamJuegos = () => (B.library.games || []).filter((g) => g.steam && g.steam.minutes > 0).sort((a, b) => (b.steam.last || 0) - (a.steam.last || 0) || b.steam.minutes - a.steam.minutes);
  const fuentes = () => [['relicario', 'relicario'], ...(window.RelicarioRA && window.RelicarioRA.lista ? [['ra', 'RetroAchievements']] : []), ...(api.steamJuego && steamJuegos().length ? [['steam', 'Steam']] : [])];
  function marcoLogros(resumen, pared, aviso = '') {
    const fs = fuentes();
    return `<div class="ach"><header class="ach-head"><h1>Logros y avatares</h1><span class="ach-sum">${resumen}</span></header>
      ${fs.length > 1 ? `<nav class="ach-fs"><kbd>LB</kbd>${fs.map(([id, n]) => `<button type="button" data-fuente="${id}" class="${id === fuente ? 'on' : ''}">${n}</button>`).join('')}<kbd>RB</kbd></nav>` : ''}
      <div class="ach-body"><div class="ach-grid">${pared || `<p class="empty">${aviso}</p>`}</div><aside class="ach-panel"></aside></div></div>`;
  }
  // 5.15.0: el juego de un avatar de sobre en el archivo (avatar-sagas.js). Si hay varias copias, la que has jugado.
  const abreFicha = (id) => { const g = porId().get(id); if (g) B.openGame(g); };
  let fichasAv = new Map(), fichasAvDe = null; // se vacía al pintar Logros: entre medias puede cambiar el diario
  const fichaDe = (from) => {
    const S = window.RelicarioSagas, l = B.library.games || []; if (!S || !S.ficha || !from) return null;
    if (fichasAvDe !== l) { fichasAvDe = l; fichasAv = new Map(); }
    const jugado = (x) => x && ['jugado', 'jugando', 'abandonado'].includes(x.status); // como en yo.js
    if (!fichasAv.has(from)) fichasAv.set(from, S.ficha(from, l, (g) => { const e = D.data.games[g.id]; return jugado(e) || (e && (e.history || []).some(jugado)) ? 1 + (e.rating || 0) : 0; }));
    return fichasAv.get(from);
  };
  function panelLogro(el, html, color) {
    const p = el.querySelector('.ach-panel'); if (!p) return;
    p.innerHTML = `<div class="ach-p-in">${html}</div>`;
    el.style.setProperty('--ach-c', color || '#39415a');
  }
  const cableaFuentes = (el) => el.querySelectorAll('[data-fuente]').forEach((b) => { b.onclick = () => ponFuente(el, b.dataset.fuente); });
  function ponFuente(el, id) {
    fuente = id; if (window.Theme) Theme.play('move');
    renderAchievements(el); el.scrollTop = 0;
    B.focus(el.querySelector('.ach-item') || el.querySelector('[data-nav]')); B.hints();
  }
  const fechaCorta = (d) => (isNaN(d) ? '' : d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }));
  let deFuera = []; // lo que hay en la pared de RetroAchievements o de Steam
  const ORDEN_MAX = 600; // en la pared, los últimos 600
  function pintaFuera(el, resumen, aviso, conserva) {
    const f0 = B.focused, act = conserva && f0 && f0.dataset && f0.previousElementSibling ? f0.dataset.k : ''; // si aún estás en el primero, sigues en el primero
    el.innerHTML = marcoLogros(deFuera.length > ORDEN_MAX ? `${resumen} · aquí, los últimos ${ORDEN_MAX}` : resumen, deFuera.slice(0, ORDEN_MAX).map((a) => `<button type="button" class="ach-item ok ach-fuera" data-nav data-k="${esc(a.k)}" title="${esc(a.title)}"><img data-placa="${esc(a.badge)}" alt=""></button>`).join(''), aviso);
    el.querySelectorAll('.ach-grid [data-placa]').forEach((im) => { const y = puestas.get(im.dataset.placa); if (y && !y.isConnected) im.replaceWith(y); });
    salenJuntas(el.querySelector('.ach-grid'), 5000);
    cableaFuentes(el);
    const ver = (n) => {
      const a = deFuera.find((x) => x.k === n.dataset.k); if (!a) return;
      panelLogro(el, `<img class="ach-insignia" src="${esc(a.badge)}" alt=""><h2>${esc(a.title)}</h2><p class="ach-who">${esc(a.game)}</p><p class="ach-ref">${esc(a.donde)}</p><p class="ach-desc">${esc(a.desc)}</p><p class="ach-when">${esc(a.pie)}</p>`, '#39415a');
    };
    el.querySelectorAll('.ach-item').forEach((n) => { n.addEventListener('bs-focus', () => ver(n)); n.onclick = () => { const a = deFuera.find((x) => x.k === n.dataset.k), g = a && a.ficha(); if (g) B.openGame(g); else D.toast('Este juego no está en la biblioteca'); }; });
    const n = (act && el.querySelector(`.ach-item[data-k="${CSS.escape(act)}"]`)) || el.querySelector('.ach-item');
    if (n) { ver(n); if (B.screen === 'logros') B.focus(n); }
    if (B.screen === 'logros') B.hints();
  }
  const sigue = (el, mio, f) => mio === pared && fuente === f && el.isConnected && el.querySelector('.ach');
  async function paredRA(el) {
    const mio = ++pared, RA = window.RelicarioRA; deFuera = [];
    pintaFuera(el, '', 'Preguntando a RetroAchievements…');
    const d = await RA.ganados();
    if (!sigue(el, mio, 'ra')) return;
    if (!d || d.error) { pintaFuera(el, '', `No se pudo hablar con RetroAchievements${d && d.error ? `: ${esc(d.error)}` : ''}.`); return; }
    deFuera = d.achs.map((a) => ({ k: 'r' + a.id, title: a.title, game: a.game, donde: a.console, desc: a.desc, badge: a.badge, ficha: () => RA.ficha(a.gameId),
      pie: [`${a.pts} ${a.pts === 1 ? 'punto' : 'puntos'}${a.hard ? ' · hardcore' : ''}`, a.date ? fechaCorta(new Date(a.date.replace(' ', 'T') + 'Z')) : ''].filter(Boolean).join(' · ') }));
    const p = RA.perfil || {};
    pintaFuera(el, [`${nf(d.achs.length)} ganados`, p.points ? `${nf(p.points)} puntos` : '', p.mastered ? `${nf(p.mastered)} ${p.mastered === 1 ? 'juego dominado' : 'juegos dominados'}` : '', p.rank ? `puesto ${nf(p.rank)}` : '', d.aviso ? 'sin conexión: es lo último que se supo' : ''].filter(Boolean).join(' · '),
      'Aún no has ganado ninguno. Se ganan jugando con tu sesión iniciada en el emulador.', true);
  }
  // Steam solo cuenta los logros juego a juego: se pregunta de cuatro en cuatro y la pared se va llenando. Se guarda para la próxima vez.
  async function paredSteam(el) {
    const mio = ++pared, js = steamJuegos(), cola = js.slice(), got = []; let n = 0, priv = 0, fallos = 0, total = 0, ult = 0, media = false;
    const t0 = performance.now(); deFuera = [];
    const pinta = (fin) => {
      deFuera = got.slice().sort((a, b) => b.f - a.f);
      const queda = n > 7 ? Math.ceil(((performance.now() - t0) / n) * (js.length - n) / 1000) : 0;
      const tr = `mirando tus juegos, ${Math.floor((n / js.length) * 100)} %${queda > 4 ? `, quedan unos ${queda > 90 ? Math.round(queda / 60) + ' min' : queda + ' s'}` : ''}`;
      const res = `${nf(got.length)} de ${nf(total)} en ${nf(n)} ${n === 1 ? 'juego' : 'juegos'}${fin ? (fallos ? ` · ${fallos} sin respuesta` : '') : ' · ' + tr}`;
      // 5.12.0: la pared, de una vez al acabar. Si va para largo (la primera vez), a los 6 s salen los que haya, y el resto al final.
      const toca = fin || !n || (!media && got.length && performance.now() - t0 > 6000);
      if (!toca) { const s = el.querySelector('.ach-sum'); if (s) s.textContent = res; return; }
      if (n) media = true;
      pintaFuera(el, res,
        !fin ? 'Preguntando a Steam…' : priv ? 'Steam no deja ver cuáles tienes. En tu perfil de Steam → Editar perfil → Privacidad, pon «Detalles del juego» en Público.'
          : fallos === js.length ? 'No se pudieron ver los logros de Steam. Revisa tu clave en Ajustes → Cuentas.' : 'Aún no has ganado ninguno.', true);
    };
    pinta(false);
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (cola.length && sigue(el, mio, 'steam')) {
        const g = cola.shift(), d = await api.steamJuego('logros-pared', g.steam.appid, g.steam.last || 1).catch((e) => ({ error: e.message }));
        n++;
        if (!d || d.error) fallos++;
        else if (d.privado) priv++;
        else { total += d.total || 0; for (const a of d.achs || []) if (a.si) got.push({ k: `s${g.steam.appid}-${a.id}`, f: a.fecha || 0, title: a.title, game: g.title, donde: 'Steam', desc: a.desc || '', badge: a.icon, ficha: () => g,
          pie: [a.pct ? `lo tiene el ${a.pct.toLocaleString('es', { maximumFractionDigits: 1 })} % de los jugadores` : '', a.fecha ? fechaCorta(new Date(a.fecha * 1000)) : ''].filter(Boolean).join(' · ') }); }
        if (sigue(el, mio, 'steam') && B.screen === 'logros' && performance.now() - ult > 500) { ult = performance.now(); pinta(false); }
      }
    }));
    if (sigue(el, mio, 'steam')) pinta(true);
  }
  function renderAchievements(el) {
    if (!fuentes().some(([id]) => id === fuente)) fuente = 'relicario';
    if (fuente === 'ra') { paredRA(el); return; }
    if (fuente === 'steam') { paredSteam(el); return; }
    pared++;
    const t = totals(true);
    const done = ACHIEVEMENTS.filter((a) => prof.unlocked[a.id]).length;
    // Primero los desbloqueados, luego los que tienes más cerca.
    const list = ACHIEVEMENTS.map((a) => ({ a, p: progressOf(a, t), ok: !!prof.unlocked[a.id] }))
      .sort((x, y) => (y.ok - x.ok) || (tierOf(y.a) - tierOf(x.a)) || ((!!x.a.secret) - (!!y.a.secret)) || (y.p / y.a.goal) - (x.p / x.a.goal));
    // 1.9.1: avatares de los sobres. Los tuyos van tras los logros conseguidos; los que faltan, al final.
    const extras = extraAvatars(); fichasAvDe = null;
    const exHtml = (av) => {
      const own = avUnlocked(av);
      return `<button type="button" class="ach-item ach-extra ${own ? 'ok' : 'locked'} ${prof.avatar === av.id ? 'current' : ''}" data-nav data-av="${esc(av.id)}" style="--av:${av.color}" title="${own ? esc(av.name) : '???'}">
          ${own ? cara(av.id) : '<span class="ach-q">?</span>'}</button>`;
    };
    // 5.12.0 (Juanjo): su saga. En los que faltan es la única pista: ni el nombre ni el juego.
    const sagaHtml = (from, own) => {
      const s = window.RelicarioSagas ? window.RelicarioSagas(from) : { saga: '', juego: from }; if (!s.saga && !s.juego) return '';
      if (!own) return `<p class="ach-pista">Es de <b>${esc(s.saga || s.juego)}</b></p>`;
      const f = fichaDe(from);
      if (f) { // 5.15.0: su juego con la carátula; X (o un clic) abre la ficha
        const g = f.g, p = (B.library.platforms || []).find((x) => x.id === g.platform), t = f.suyo && s.juego ? s.juego : g.title;
        const sub = f.suyo ? (s.saga && s.saga !== t ? s.saga : '') : `De la saga ${s.saga}`, c = D.coverOf(g.id, null, g);
        return `<button type="button" class="ach-juego" data-ficha="${esc(g.id)}">${c ? `<img src="${esc(c)}" alt="">` : ''}
          <span><b>${esc(t)}</b>${sub ? `<i>${esc(sub)}</i>` : ''}<i>${esc([p ? p.name : '', g.year].filter(Boolean).join(' · '))}</i></span></button>`;
      }
      return `<p class="ach-de">${s.juego ? `<b>${esc(s.juego)}</b>` : ''}${s.saga ? `<span>${esc(s.saga)}</span>` : ''}</p>`;
    };
    const exPanel = (av) => {
      const own = avUnlocked(av), l = skinsOf(av.id), have = l.filter(skinOwned).length, R = window.RelicarioSobres;
      const url = imgOf(av.id), esta = (own && l.find((s) => s.url === url)) || l[0], rz = esta && esta.key && R && R.starsOf ? R.starsOf(esta.key) : 0;
      return `<div class="ach-carta${rz ? ` ach-rz${rz}` : ''}">${own ? avatarHtml(av.id, 'ach-big') : '<div class="pf-avatar ach-big locked"><span>?</span></div>'}${rz ? R.starsHtml(esta.key) : ''}</div>
        <h2>${own ? esc(av.name) : '¿Quién será?'}${prof.avatar === av.id ? ' <small>Es tu avatar</small>' : ''}</h2>
        ${own ? fraseHtml(av.id, 'ach-frase') : ''}${sagaHtml(av.from, own)}
        ${own ? skinsFila(l, have, url) : '<p class="ach-desc">Sale en los sobres</p>'}`;
    };
    // 5.15.0: sus skins en miniatura; las que faltan, en silueta. Como mucho una fila: primero las tuyas.
    const skinsFila = (l, have, url) => {
      if (l.length < 2) return '';
      const o = [...l.filter(skinOwned), ...l.filter((s) => !skinOwned(s))], n = o.length > 5 ? 4 : o.length;
      return `<div class="ach-fila">${o.slice(0, n).map((s) => `<span class="${skinOwned(s) ? '' : 'falta'} ${s.url === url ? 'esta' : ''}"><img src="${esc(s.url)}" alt=""></span>`).join('')}${o.length > n ? `<span class="mas">+${o.length - n}</span>` : ''}<b>${have} de ${l.length} skins</b></div>`;
    };
    const okN = list.filter((x) => x.ok).length;
    const exOwn = extras.filter(avUnlocked), exLocked = extras.filter((a) => !avUnlocked(a));
    const orden = [...list.slice(0, okN).map((x) => achHtml(x)), ...exOwn.map((av) => exHtml(av)), ...list.slice(okN).map((x) => achHtml(x)), ...exLocked.map((av) => exHtml(av))];
    el.innerHTML = marcoLogros(`${done} de ${ACHIEVEMENTS.length}${exOwn.length ? ` · ${exOwn.length} ${exOwn.length === 1 ? 'avatar' : 'avatares'} de sobre` : ''}${strictOn() ? ' · solo cuentan los juegos detectados ⚡' : ''}`, orden.join(''));
    // 5.9.0 (Juanjo): pared de avatares; los datos, solo del que está elegido.
    const ver = (n) => {
      const av = n.dataset.av, x = av ? null : list.find((y) => y.a.id === n.dataset.id);
      panelLogro(el, av ? exPanel(avatarById(av)) : achPanel(x), av ? avatarById(av).color : x.a.avatar.color);
      const j = el.querySelector('.ach-juego'); if (j) { j.onclick = () => abreFicha(j.dataset.ficha); const im = j.querySelector('img'); if (im) im.onerror = () => im.remove(); }
    };
    el.querySelectorAll('.ach-item').forEach((n) => n.addEventListener('bs-focus', () => ver(n)));
    const primero = el.querySelector('.ach-item.current') || el.querySelector('.ach-item');
    if (primero) ver(primero);
    salenJuntas(el.querySelector('.ach-grid'));
    function achHtml({ a, ok }) {
      const t = ok ? 'tier-' + tierOf(a) + (tierGoals(a) ? ' has-tiers' : '') : '', secreto = a.secret && !ok;
      return `<button type="button" class="ach-item ${ok ? 'ok' : 'locked'} ${t} ${prof.avatar === a.avatar.id ? 'current' : ''}" data-nav data-id="${a.id}" style="--av:${a.avatar.color}" title="${secreto ? 'Logro secreto' : esc(a.title)}">
          ${secreto ? '<span class="ach-q">?</span>' : cara(a.avatar.id)}</button>`;
    }
    function achPanel({ a, p, ok }) {
      if (a.secret && !ok) return '<div class="pf-avatar ach-big locked"><span>?</span></div><h2>Logro secreto</h2><p class="ach-desc">Sigue jugando…</p>';
      return `<div class="${ok ? '' : 'ach-apagado'}">${avatarHtml(a.avatar.id, 'ach-big')}</div>
        <h2>${esc(a.title)}</h2><p class="ach-de"><b>${esc(a.avatar.name)}</b>${a.ref || a.avatar.from ? `<span>${esc(a.ref || a.avatar.from)}</span>` : ''}</p>
        ${ok ? fraseHtml(a.avatar.id, 'ach-frase') : ''}<p class="ach-desc">${esc(a.desc)}</p>
        ${ok ? `${tierHtml(a, t)}${skinsBadge(a.avatar.id)}<p class="ach-when">${esc(whenText(a))}</p>${prof.avatar === a.avatar.id ? '<p class="ach-uso">Es tu avatar</p>' : ''}`
          : `<span class="ach-bar"><i style="width:${(p / a.goal) * 100}%"></i></span><p class="ach-n">${p} de ${a.goal}</p>`}`;
    }
    cableaFuentes(el);
    el.querySelectorAll('.ach-extra').forEach((n) => {
      n.onclick = () => {
        const av = avatarById(n.dataset.av);
        if (!avUnlocked(av)) { D.toast('Aún no es tuyo · Sale en los sobres'); return; }
        if (skinsOf(av.id).length > 1) { skinFor = av.id; if (window.Theme) Theme.play('accept'); B.openScreen('skins'); return; }
        const s = skinsOf(av.id)[0]; wearSkin(av.id, s.file);
        D.toast(`Tu avatar ahora es ${av.name}`); if (window.Theme) Theme.play('accept'); B.refresh();
        const m = document.querySelector(`.screen.active .ach-extra[data-av="${CSS.escape(av.id)}"]`); if (m) B.focus(m);
      };
    });
    el.querySelectorAll('.ach-item:not(.ach-extra)').forEach((n) => {
      n.onclick = () => {
        const a = ACHIEVEMENTS.find((x) => x.id === n.dataset.id);
        if (a && prof.unlocked[a.id] && skinsOf(a.avatar.id).length > 1) { skinFor = a.avatar.id; if (window.Theme) Theme.play('accept'); B.openScreen('skins'); return; }
        useAvatar(n.dataset.id);
      };
    });
  }
  function skinsBadge(id) {
    const l = skinsOf(id);
    if (l.length < 2) return '';
    return `<span class="ach-skins">🎨 ${l.filter(skinOwned).length} / ${l.length} skins</span>`;
  }
  function useAvatar(achId) {
    const a = ACHIEVEMENTS.find((x) => x.id === achId);
    if (!a) return;
    if (!prof.unlocked[a.id] && !avUnlocked(avatarById(a.avatar.id))) { D.toast(`Bloqueado · ${a.desc}`); return; }
    prof.avatar = a.avatar.id; saveProf();
    avatarSound(a.avatar.id); // 1.17.1
    D.toast(`Tu avatar ahora es ${a.avatar.name}`);
    if (window.Theme) Theme.play('accept');
    B.refresh();
    const n = document.querySelector(`.screen.active .ach-item[data-id="${a.id}"]`);
    if (n) B.focus(n);
  }
  B.registerScreen('logros', {
    render: (el) => renderAchievements(el),
    onAction(a) {
      if (a === 'mark') { const j = document.querySelector('.screen.active .ach-juego'); if (!j || !B.focused || !B.focused.dataset.av) return false; abreFicha(j.dataset.ficha); return true; }
      if (a !== 'prev' && a !== 'next') return false;
      const fs = fuentes(), i = fs.findIndex(([id]) => id === fuente);
      if (fs.length > 1) ponFuente(document.querySelector('.screen.active'), fs[(i + (a === 'next' ? 1 : -1) + fs.length) % fs.length][0]);
      return true;
    },
    get hints() {
      const mas = fuentes().length > 1 ? [['LB RB', 'Apartado']] : [];
      if (fuente !== 'relicario') return [...mas, ...(B.focused && B.focused.dataset.k ? [['A', 'Ver el juego']] : []), ['B', 'Volver']];
      const f = B.focused, ok = f && f.classList.contains('ok');
      const a = ok && ACHIEVEMENTS.find((x) => x.id === f.dataset.id), id = f && (f.dataset.av || (a && a.avatar.id));
      const juego = ok && f.dataset.av && fichaDe((avatarById(f.dataset.av) || {}).from) ? [['X', 'Ver el juego']] : [];
      return ok ? [['A', id && skinsOf(id).length > 1 ? 'Elegir skin' : 'Usar como avatar'], ...juego, ...mas, ['B', 'Volver']] : [...mas, ['B', 'Volver']];
    },
    crumb: ['Mi perfil', 'Logros'],
  });

  // ---------- Pantalla Skins de un personaje (1.9.0) ----------
  let skinFor = '';
  function renderSkins(el) {
    const av = avatarById(skinFor);
    if (!av) { el.innerHTML = ''; return; }
    const dirName = av.extra ? ((skinDirs[av.id] && skinDirs[av.id].dir) || imageNames[av.id] || av.id) : av.id;
    const list = skinsOf(av.id), cur = prof.avatar === av.id ? imgOf(av.id) : '';
    const have = list.filter(skinOwned).length;
    el.innerHTML = `<div class="sk" style="--av:${av.color}">
      <header class="sk-head">
        <div class="hero-kicker">Skins${av.from ? ' · ' + esc(av.from) : ''}</div>
        <h1>${esc(av.name)}</h1>
        <span>${have} de ${list.length} conseguidas · ${av.extra ? 'todas salen en los' : 'la primera es la del logro; las demás salen en los'} <b>sobres</b></span>
      </header>
      <div class="sk-grid">${list.map((s, i) => {
        const own = skinOwned(s), on = own && cur && cur === s.url;
        return `<article class="sk-item ${own ? 'ok' : 'locked'} ${on ? 'current' : ''}" data-nav data-i="${i}" style="--i:${i}">
          <div class="sk-img">${own ? `<img src="${esc(s.url)}" alt="">` : `<img class="sk-shadow" src="${esc(s.url)}" alt=""><i class="pf-lock">🔒</i>`}</div>
          <b>${own ? esc(s.name) : '???'}</b>
          <small>${on ? 'En uso' : own ? (s.base ? 'Del logro' : 'Ganada en un sobre') : 'Sale en los sobres'}</small>
        </article>`;
      }).join('')}</div>
      ${api.avatarSkinsOpenDir ? `<button type="button" class="btn sk-dir" data-nav data-act="dir">Abrir la carpeta de skins de ${esc(av.name)}</button>` : ''}
      <p class="ach-help">Mete más imágenes en <code>Relicario-datos/usuario/avatares/${esc(dirName)}/</code> y aparecerán aquí y en los sobres.</p>
    </div>`;
    el.querySelectorAll('.sk-item').forEach((n) => {
      n.onclick = () => {
        const s = list[+n.dataset.i];
        if (!s) return;
        if (!skinOwned(s)) { D.toast('Esta skin aún no es tuya · Sale en los sobres'); return; }
        wearSkin(av.id, s.file);
        D.toast(`Ahora llevas a ${av.name}${s.base ? '' : ` · ${s.name}`}`);
        if (window.Theme) Theme.play('accept');
        B.refresh();
        const m = document.querySelector(`.screen.active .sk-item[data-i="${n.dataset.i}"]`);
        if (m) B.focus(m);
      };
    });
    const dir = el.querySelector('[data-act="dir"]');
    if (dir) dir.onclick = () => api.avatarSkinsOpenDir(dirName);
  }
  B.registerScreen('skins', {
    render: (el) => { renderSkins(el); loadImages().then(() => { if (B.screen === 'skins') { renderSkins(el); B.hints(); } }); },
    get hints() {
      const f = B.focused;
      if (f && f.dataset.act === 'dir') return [['A', 'Abrir carpeta'], ['B', 'Volver']];
      return f && f.classList.contains('ok') ? [['A', 'Llevar esta skin'], ['B', 'Volver']] : [['B', 'Volver']];
    },
    crumb: ['Mi perfil', 'Logros', 'Skins'],
  });

  B.registerSetting({
    label: 'Logros: solo juegos detectados',
    value: () => (strictOn() ? 'Sí' : 'No'),
    change: () => { localStorage.setItem(STRICT_KEY, strictOn() ? 'no' : 'si'); B.refresh(); },
    accept: () => { localStorage.setItem(STRICT_KEY, strictOn() ? 'no' : 'si'); B.refresh(); },
  });
  B.registerSetting({ label: 'Logros y avatares', value: () => `${ACHIEVEMENTS.filter((a) => prof.unlocked[a.id]).length} de ${ACHIEVEMENTS.length}`,
    accept: async () => { await loadImages(); B.openScreen('logros'); } });
  B.registerSetting({ label: 'Mi perfil', value: () => (prof.name || 'Jugador') + (avatarById(prof.avatar) ? ` · ${avatarById(prof.avatar).name}` : ''),
    accept: async () => { await loadImages(); B.openScreen('perfil'); } });

  // ---------- Carga ----------
  const loaded = Promise.all([Promise.resolve(B.store.get('perfil')).catch(() => null), D.ready, loadImages()]).then(([p]) => {
    if (p && typeof p === 'object') prof = { ...prof, ...p, unlocked: { ...(p.unlocked || {}) }, tiers: { ...(p.tiers || {}) }, skins: { ...(p.skins || {}) } };
    if (prof.avatar === 'chikorita') prof.avatar = 'grovyle'; // 1.5.3: el de Mundo Misterioso ahora es Grovyle
    // 1.17.1: quien llevaba a Agro (o a Wander del sobre) pasa a llevar a Wander.
    if (Object.prototype.hasOwnProperty.call(RETIRED, prof.avatar)) prof.avatar = RETIRED[prof.avatar]; // 2.3.0: '' = el de serie
    if (!prof.avatar) { const u = ACHIEVEMENTS.find((a) => prof.unlocked[a.id]); if (u) prof.avatar = u.avatar.id; } // 2.3.0
    for (const [id, alias] of Object.entries(ALIAS)) { if (prof.avatar === alias) prof.avatar = id; if (prof.skins[alias] !== undefined && prof.skins[id] === undefined) prof.skins[id] = prof.skins[alias]; }
    for (const old of Object.keys(RETIRED)) delete prof.skins[old];
    perfilRenombrado(); // 5.17.1
    checkAchievements(true);
    D.onChange(() => checkAchievements(false));
  });

  window.Profile = { freezeAvatars, ACHIEVEMENTS, totals, get data() { return prof; }, avatarHtml, avatarById, tierOf, tierGoals, TIER_NAMES, TIER_ICONS,
    favConsole: () => favConsole(totals()), loadImages, startDate, listo: loaded, // listo (5.16.0): logros e imágenes ya leídos
    // 1.9.0: skins para los sobres (sobres.js)
    portada: () => distri() === 'portada', pantalla, repinta, skinList: () => loaded.then(() => loadImages()).then(() => skinCards()), wearSkin, skinsOf, extraAvatars,
    renombrados: () => renombrados, claveDeAntes: (k) => { const m = /^k:([^/]+)(\/.*)$/.exec(k || ''), a = m && nombreDeAntes(m[1]); return a ? `k:${a}${m[2]}` : ''; }, // 5.17.1
    // 1.16.0: frase del avatar (sobres.js la enseña al ganarlo)
    frase: fraseOf,
    // 1.17.1: sonidito del avatar
    avatarSound };
})();
