// boxshelf — Perfil y logros. Los logros desbloquean avatares de personajes míticos.
// Usa el Diario (diary.js) y el resumen (wrapped.js). Datos en Relicario-datos/usuario/perfil.json:
//   { "name": "Juanjo", "avatar": "link", "console": "" (vacío = la que más juegas),
//     "unlocked": { "<id del logro>": "2026-12-03" } }
//
// Imágenes de los personajes: la app no trae ninguna (son de sus dueños). Pon la tuya en
// Relicario-datos/usuario/avatares/<id>.png (o .jpg / .webp), por ejemplo link.png o samus.jpg.
// Si no hay imagen, se pinta un marcador con las iniciales y el color del personaje.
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
  const ACHIEVEMENTS = [
    // --- Por cifras ---
    { id: 'primera', title: '¡Es peligroso ir solo! Toma esto.', ref: 'The Legend of Zelda (1986)', desc: 'Marca tu primer juego como jugado', stat: 'played', goal: 1, avatar: A('link', 'Link', 'The Legend of Zelda', '#43a047') },
    { id: 'diez', title: 'Waka waka', ref: 'Pac-Man (1980)', desc: 'Juega 10 juegos', stat: 'played', goal: 10, avatar: A('pacman', 'Pac-Man', 'Pac-Man', '#ffd35c') },
    { id: 'veinticinco', title: 'Do a barrel roll!', ref: 'Star Fox 64 (1997)', desc: 'Juega 25 juegos', stat: 'played', goal: 25, avatar: A('peppy', 'Peppy Hare', 'Star Fox', '#9aa7b8') },
    { id: 'cincuenta', title: 'Falcon… PUNCH!', ref: 'Super Smash Bros. (1999)', desc: 'Juega 50 juegos', stat: 'played', goal: 50, avatar: A('captainfalcon', 'Captain Falcon', 'F-Zero', '#2f5fd0') },
    { id: 'cien', title: 'Would you kindly…', ref: 'BioShock (2007)', desc: 'Juega 100 juegos', stat: 'played', goal: 100, avatar: A('bigdaddy', 'Big Daddy', 'BioShock', '#b8862f') },
    { id: 'terminado', title: 'Tu princesa está en otro castillo', ref: 'Super Mario Bros. (1985)', desc: 'Termina tu primer juego', stat: 'finished', goal: 1, avatar: A('toad', 'Toad', 'Super Mario', '#e53935') },
    { id: 'terminados', title: 'Conglaturation!!!', ref: 'Ghostbusters de NES (1988)', desc: 'Termina 10 juegos', stat: 'finished', goal: 10, avatar: A('gamewatch', 'Mr. Game & Watch', 'Game & Watch', '#3a3a3a') },
    { id: 'abandonados', title: '@!#?@!', ref: 'Q*bert (1982)', desc: 'Deja 3 juegos a medias', stat: 'dropped', goal: 3, avatar: A('qbert', 'Q*bert', 'Q*bert', '#ff7a2f') },
    { id: 'youdied', title: 'YOU DIED', ref: 'Dark Souls (2011)', desc: 'Deja 10 juegos a medias', stat: 'dropped', goal: 10, avatar: A('solaire', 'Solaire de Astora', 'Dark Souls', '#e0a526') },
    { id: 'nomada', title: 'All your base are belong to us', ref: 'Zero Wing (1991)', desc: 'Juega en 5 consolas distintas', stat: 'consoles', goal: 5, avatar: A('cats', 'CATS', 'Zero Wing', '#6a7f3c') },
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
    { id: 'rpg', title: '¡Has subido de nivel!', ref: 'Dragon Quest (1986)', desc: 'Juega 10 juegos de rol', genre: /rol|rpg/i, goal: 10, avatar: A('moguri', 'Moguri', 'Final Fantasy', '#f2e6ea') },
    { id: 'plataformas', title: '1-UP', ref: 'Super Mario Bros. (1985)', desc: 'Juega 10 juegos de plataformas', genre: /plataforma|platform/i, goal: 10, avatar: A('yoshi', 'Yoshi', 'Super Mario', '#5cc45a') },
    { id: 'lucha', title: 'Round 1… FIGHT!', ref: 'Street Fighter II (1991)', desc: 'Juega 5 juegos de lucha', genre: /lucha|fight/i, goal: 5, avatar: A('chunli', 'Chun-Li', 'Street Fighter', '#2f6fd6') },
    { id: 'terror', title: 'Bienvenido al mundo del survival horror', ref: 'Resident Evil (1996)', desc: 'Juega 3 juegos de terror', genre: /terror|horror/i, goal: 3, avatar: A('nemesis', 'Némesis', 'Resident Evil 3', '#5b4a5a') },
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
    { id: 'ghosts', title: 'En calzoncillos', ref: "Ghosts 'n Goblins (1985)", desc: "Juega a un Ghosts 'n Goblins", saga: /ghosts ?'?n ?goblins|ghouls ?'?n ?ghosts|makaimura/i, goal: 1, avatar: A('arthur', 'Sir Arthur', "Ghosts 'n Goblins", '#c9ccd2') },
    { id: 'smash', title: '¡Un nuevo rival se acerca!', ref: 'Super Smash Bros.', desc: 'Juega 2 Smash Bros.', saga: /smash bros/i, goal: 2, avatar: A('masterhand', 'Master Hand', 'Super Smash Bros.', '#f4f4f4') },
    { id: 'banjo', title: 'Guh-huh!', ref: 'Banjo-Kazooie (1998)', desc: 'Juega 2 de Banjo-Kazooie', saga: /banjo/i, goal: 2, avatar: A('banjo', 'Banjo', 'Banjo-Kazooie', '#b5763a') },
    // --- Juegos de ahora (2015 en adelante) ---
    { id: 'nextgen', title: '¡Bip bup!', ref: 'Astro Bot (2024)', desc: 'Juega 10 juegos de 2015 en adelante', fn: (t) => t.played.filter((x) => x.year >= 2015).length, goal: 10, avatar: A('astro', 'Astro', 'Astro Bot', '#e9eef5') },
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
    { id: 'deathstranding', title: 'Keep on keeping on', ref: 'Death Stranding (2019)', desc: 'Juega a Death Stranding', saga: /death stranding/i, goal: 1, avatar: A('bb', 'BB', 'Death Stranding', '#d9a441') },
    { id: 'odyssey', title: 'Jump up, super star!', ref: 'Super Mario Odyssey (2017)', desc: 'Juega a Super Mario Odyssey', saga: /mario odyssey/i, goal: 1, avatar: A('cappy', 'Cappy', 'Super Mario Odyssey', '#f5f5f5') },
    { id: 'p5', title: 'Take your heart', ref: 'Persona 5 (2016)', desc: 'Juega a Persona 5', saga: /persona 5/i, goal: 1, avatar: A('joker', 'Joker', 'Persona 5', '#d50000') },
    { id: 'balatro', title: 'Jimbo te da la bienvenida', ref: 'Balatro (2024)', desc: 'Juega a Balatro', saga: /balatro/i, goal: 1, avatar: A('jimbo', 'Jimbo', 'Balatro', '#e53935') },
    { id: 'clairobscur', title: 'Por los que vendrán', ref: 'Clair Obscur: Expedition 33 (2025)', desc: 'Juega a Expedition 33', saga: /expedition 33|clair obscur/i, goal: 1, avatar: A('gustave', 'Gustave', 'Clair Obscur: Expedition 33', '#c9a86a') },
    // --- Secretos: no se ve qué piden hasta conseguirlos ---
    { id: 'newgameplus', secret: true, title: 'New Game+', ref: 'Chrono Trigger (1995)', desc: 'Termina el mismo juego dos veces', fn: (t) => t.n.replays, goal: 1, avatar: A('pit', 'Pit', 'Kid Icarus', '#f2efe6') },
    { id: 'rangos', secret: true, title: 'Rango S', ref: 'Bayonetta (2009)', desc: 'Pon 5 estrellas a 10 juegos', fn: (t) => t.n.perfect, goal: 10, avatar: A('bayonetta', 'Bayonetta', 'Bayonetta', '#2a2a3a') },
    { id: 'magikarp', secret: true, title: 'Magikarp usó Salpicadura… No ha tenido efecto', ref: 'Pokémon (1996)', desc: 'Pon media estrella a un juego', fn: (t) => t.n.halfStar, goal: 1, avatar: A('magikarp', 'Magikarp', 'Pokémon', '#f26b3a') },
    { id: 'deckard', secret: true, title: 'Stay a while and listen', ref: 'Diablo (1996)', desc: 'Escribe un comentario de más de 150 palabras', fn: (t) => (t.n.longest >= 150 ? 1 : 0), goal: 1, avatar: A('deckard', 'Deckard Cain', 'Diablo', '#8a7a5a') },
    { id: 'invader', secret: true, title: 'Hola, mundo', ref: 'Space Invaders (1978)', desc: 'Juega a un juego de antes de 1980', fn: (t) => t.played.filter((x) => x.year && x.year < 1980).length, goal: 1, avatar: A('invader', 'Space Invader', 'Space Invaders', '#5cc45a') },
  ];
  const AVATARS = ACHIEVEMENTS.map((a) => ({ ...a.avatar, ach: a }));
  const avatarById = (id) => AVATARS.find((a) => a.id === id);

  // ---------- Datos ----------
  let prof = { name: '', avatar: '', console: '', unlocked: {}, tiers: {} };
  const saveProf = () => B.store.set('perfil', prof);
  let images = {}; // id de avatar -> url de Relicario-datos/usuario/avatares/
  async function loadImages() {
    images = {};
    try {
      for (const f of (B.listUserFiles ? await B.listUserFiles('avatares') : []) || []) {
        const m = /^(.+)\.(png|jpe?g|webp|gif|avif)$/i.exec(f.name);
        if (m) images[m[1].toLowerCase()] = f.url;
      }
    } catch (e) { /* en la web no hay carpeta */ }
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

  // ---------- Avatar ----------
  const initials = (s) => String(s || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  function avatarHtml(id, cls = '', locked = false) {
    const av = avatarById(id);
    if (!av) {
      // Sin avatar todavía: la inicial de tu nombre.
      return `<div class="pf-avatar pf-avatar-none ${cls}"><span>${esc(initials(prof.name || 'Jugador'))}</span></div>`;
    }
    const img = !locked && images[av.id];
    return `<div class="pf-avatar ${locked ? 'locked' : ''} ${img ? 'has-img' : ''} ${cls}" style="--av:${av.color}" data-avatar="${av.id}">
      ${img ? `<img src="${esc(img)}" alt="">` : `<span>${locked ? '?' : esc(initials(av.name))}</span>`}
      ${locked ? '<i class="pf-lock">🔒</i>' : ''}</div>`;
  }

  // ---------- Pantalla Mi perfil ----------
  function favConsole(t) {
    const plats = B.library.platforms || [];
    const id = prof.console || (t.plats[0] && t.plats[0][0]);
    return plats.find((p) => p.id === id) || null;
  }
  function renderProfile(el) {
    const t = totals();
    const unlocked = ACHIEVEMENTS.filter((a) => prof.unlocked[a.id]);
    const pc = favConsole(t);
    const av = avatarById(prof.avatar);
    let persona = '';
    try { const W = window.Wrapped, ys = W && W.stats(new Date().getFullYear()); if (ys && ys.list.length) persona = W.persona(ys)[0]; } catch (e) {}
    // Vitrina: favoritos primero, luego los de mejor nota.
    const shelf = t.played.filter((x) => x.e.favorite || x.e.rating)
      .sort((a, b) => (b.e.favorite - a.e.favorite) || (b.e.rating || 0) - (a.e.rating || 0)).slice(0, 6);
    const recent = unlocked.slice().sort((a, b) => String(prof.unlocked[b.id]).localeCompare(prof.unlocked[a.id])).slice(0, 4);
    const stat = (label, v) => `<div class="pf-stat"><b>${v}</b><span>${label}</span></div>`;
    el.innerHTML = `<div class="pf" style="--pf-c:${av ? av.color : 'var(--bs-color-accent)'}">
      <aside class="pf-card">
        ${avatarHtml(prof.avatar, 'pf-avatar-xl')}
        <h1 class="pf-name">${esc(prof.name || 'Jugador')}</h1>
        <div class="pf-sub">${av ? `${esc(av.name)} · ${esc(av.from)}` : 'Sin avatar todavía'}</div>
        ${persona ? `<div class="pf-persona">${esc(persona)}</div>` : ''}
        <div class="pf-actions">
          <button type="button" class="btn" data-nav data-act="name">✎ Cambiar nombre</button>
          <button type="button" class="btn" data-nav data-act="avatars">Logros y avatares</button>
          <button type="button" class="btn" data-nav data-act="timeline">Tu vida jugona</button>
          <button type="button" class="btn" data-nav data-act="card">Tarjeta para compartir</button>
        </div>
        <div class="pf-console diary-row" data-nav data-act="console">
          <span class="diary-label">Consola favorita</span>
          <span class="diary-value"><b class="diary-arrow">‹</b><span class="diary-v">${pc ? `${pc.logo ? `<img class="pf-console-logo" src="${esc(pc.logo)}" alt="">` : ''}${esc(pc.name)}` : '—'}${!prof.console && pc ? ' <small>(auto)</small>' : ''}</span><b class="diary-arrow">›</b></span>
        </div>
      </aside>
      <section class="pf-main">
        <div class="pf-stats">
          ${stat('Jugados', t.n.played)}${stat('Terminados', t.n.finished)}${stat(`En ${new Date().getFullYear()}`, t.n.year)}
          ${stat('Consolas', t.n.consoles)}${stat('Comentarios', t.n.comments)}${stat('Nota media', t.avg ? t.avg.toLocaleString('es', { maximumFractionDigits: 1 }) + ' ★' : '—')}
          ${stat('Detectados ⚡', Object.values(D.data.games).filter((e) => e.verified).length)}
          ${stat('Logros', `${unlocked.length}<small>/${ACHIEVEMENTS.length}</small>`)}
        </div>
        <h2 class="pf-h">Vitrina</h2>
        ${shelf.length ? `<div class="pf-shelf">${shelf.map((x, i) => `
          <figure style="--i:${i}"><div class="pf-cover">${D.coverInner(x)}</div>
            <figcaption><b>${esc(x.title)}</b>${x.e.rating ? D.stars(x.e.rating) : ''}${x.e.favorite ? ' <span class="wr-heart">♥</span>' : ''}</figcaption></figure>`).join('')}</div>`
          : '<p class="empty">Aquí saldrán tus juegos favoritos y los de mejor nota. Márcalos en la pestaña Diario de cada ficha.</p>'}
        <h2 class="pf-h">Últimos logros</h2>
        ${recent.length ? `<div class="pf-recent">${recent.map((a) => `<div class="pf-chip">${avatarHtml(a.avatar.id, 'pf-avatar-sm')}<span><b>${esc(a.title)}</b>${esc(a.avatar.name)}</span></div>`).join('')}</div>`
          : '<p class="empty">Marca tu primer juego como jugado (X en la fila de juegos) y desbloquearás tu primer avatar.</p>'}
      </section>
    </div>`;
    el.querySelector('[data-act="name"]').onclick = () => D.editText({
      kicker: 'Tu nombre', title: 'Mi perfil', initial: prof.name, max: 24,
      onSave: (txt) => { prof.name = txt; saveProf(); setTimeout(() => B.refresh(), 0); },
    });
    el.querySelector('[data-act="avatars"]').onclick = () => B.openScreen('logros');
    el.querySelector('[data-act="console"]').onclick = () => changeConsole(1);
    el.querySelector('[data-act="timeline"]').onclick = () => B.openScreen('linea');
    el.querySelector('[data-act="card"]').onclick = () => B.openScreen('tarjeta');
  }
  function changeConsole(d) {
    const opts = ['', ...(B.library.platforms || []).map((p) => p.id)];
    prof.console = opts[(opts.indexOf(prof.console || '') + d + opts.length) % opts.length];
    saveProf();
    if (window.Theme) Theme.play('move');
    B.refresh();
    const c = document.querySelector('.screen.active [data-act="console"]');
    if (c) B.focus(c);
  }
  B.registerScreen('perfil', {
    render: (el) => { el.classList.add('pf-screen'); renderProfile(el); },
    onAction(action) {
      const f = B.focused;
      if (f && f.dataset.act === 'console' && (action === 'left' || action === 'right')) { changeConsole(action === 'left' ? -1 : 1); return true; }
      return false;
    },
    get hints() {
      const f = B.focused;
      return f && f.dataset.act === 'console' ? [['◀ ▶', 'Cambiar'], ['B', 'Volver']] : [['A', 'Elegir'], ['B', 'Volver']];
    },
    crumb: ['Mi perfil'],
  });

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
  function renderAchievements(el) {
    const t = totals(true);
    const done = ACHIEVEMENTS.filter((a) => prof.unlocked[a.id]).length;
    // Primero los desbloqueados, luego los que tienes más cerca.
    const list = ACHIEVEMENTS.map((a) => ({ a, p: progressOf(a, t), ok: !!prof.unlocked[a.id] }))
      .sort((x, y) => (y.ok - x.ok) || (tierOf(y.a) - tierOf(x.a)) || ((!!x.a.secret) - (!!y.a.secret)) || (y.p / y.a.goal) - (x.p / x.a.goal));
    el.innerHTML = `<div class="ach">
      <header class="ach-head"><h1>Logros y avatares</h1><span>${done} de ${ACHIEVEMENTS.length} desbloqueados · ${strictOn() ? 'solo cuentan los juegos detectados ⚡' : 'cuentan los juegos de tu diario'}</span></header>
      <div class="ach-grid">${list.map(({ a, p, ok }, i) => `
        <article class="ach-item ${ok ? 'ok' : 'locked'} ${ok ? 'tier-' + tierOf(a) + (tierGoals(a) ? ' has-tiers' : '') : ''} ${prof.avatar === a.avatar.id ? 'current' : ''}" data-nav data-id="${a.id}" style="--av:${a.avatar.color};--i:${i}">
          ${avatarHtml(a.avatar.id, 'pf-avatar-md', !ok)}
          <div class="ach-text">
            <b class="ach-title">${a.secret && !ok ? 'Logro secreto' : esc(a.title)}</b>
            <span class="ach-ref">${a.secret && !ok ? '???' : esc(a.ref || '')}</span>
            <span class="ach-desc">${a.secret && !ok ? 'Sigue jugando…' : esc(a.desc)}</span>
            ${ok ? `<span class="ach-who">${esc(a.avatar.name)} <small>· ${esc(a.avatar.from)}</small></span>${tierHtml(a, t)}
                   <span class="ach-when">${esc(whenText(a))}</span>`
                 : a.secret ? '<span class="ach-n">🔒</span>'
                 : `<span class="ach-bar"><i style="width:${(p / a.goal) * 100}%"></i></span><span class="ach-n">${p} / ${a.goal}</span>`}
          </div>
          ${prof.avatar === a.avatar.id ? '<span class="ach-badge">En uso</span>' : ''}
        </article>`).join('')}</div>
      <p class="ach-help">Las imágenes de los personajes no vienen con la app. Pon la tuya en <code>Relicario-datos/usuario/avatares/</code>
        con el nombre del personaje, por ejemplo <code id="ach-file">link.png</code>.</p>
    </div>`;
    el.querySelectorAll('.ach-item').forEach((n) => {
      n.onclick = () => useAvatar(n.dataset.id);
      n.addEventListener('bs-focus', () => {
        const a = ACHIEVEMENTS.find((x) => x.id === n.dataset.id), f = el.querySelector('#ach-file');
        if (a && f && !(a.secret && !prof.unlocked[a.id])) f.textContent = `${a.avatar.id}.png`;
      });
    });
  }
  function useAvatar(achId) {
    const a = ACHIEVEMENTS.find((x) => x.id === achId);
    if (!a) return;
    if (!prof.unlocked[a.id]) { D.toast(`Bloqueado · ${a.desc}`); return; }
    prof.avatar = a.avatar.id; saveProf();
    D.toast(`Tu avatar ahora es ${a.avatar.name}`);
    if (window.Theme) Theme.play('accept');
    B.refresh();
    const n = document.querySelector(`.screen.active .ach-item[data-id="${a.id}"]`);
    if (n) B.focus(n);
  }
  B.registerScreen('logros', {
    render: (el) => renderAchievements(el),
    get hints() {
      const f = B.focused, ok = f && f.classList.contains('ok');
      return ok ? [['A', 'Usar como avatar'], ['B', 'Volver']] : [['B', 'Volver']];
    },
    crumb: ['Mi perfil', 'Logros'],
  });

  B.registerSetting({
    label: 'Logros: solo juegos detectados',
    value: () => (strictOn() ? 'Sí' : 'No'),
    change: () => { localStorage.setItem(STRICT_KEY, strictOn() ? 'no' : 'si'); B.refresh(); },
    accept: () => { localStorage.setItem(STRICT_KEY, strictOn() ? 'no' : 'si'); B.refresh(); },
  });
  B.registerSetting({ label: 'Mi perfil', value: () => (prof.name || 'Jugador') + (avatarById(prof.avatar) ? ` · ${avatarById(prof.avatar).name}` : ''),
    accept: async () => { await loadImages(); B.openScreen('perfil'); } });

  // ---------- Carga ----------
  Promise.all([Promise.resolve(B.store.get('perfil')).catch(() => null), D.ready, loadImages()]).then(([p]) => {
    if (p && typeof p === 'object') prof = { ...prof, ...p, unlocked: { ...(p.unlocked || {}) }, tiers: { ...(p.tiers || {}) } };
    checkAchievements(true);
    D.onChange(() => checkAchievements(false));
  });

  window.Profile = { ACHIEVEMENTS, totals, get data() { return prof; }, avatarHtml, avatarById, tierOf, tierGoals, TIER_NAMES, TIER_ICONS,
    favConsole: () => favConsole(totals()), loadImages, startDate };
})();
