# relicario 1.1.0

*EL GRAN ARCHIVO DE LOS VIDEOJUEGOS.* Archivo de juegos de consola (info, arte, manuales y bandas sonoras) a pantalla completa, para usar con mando.

## relicario 1.0

La primera versión completa. Es un archivo de juegos de consola, no un lanzador: tiene la información, todo el arte posible
(portada, dorso, lomo, caja 3D, cartucho o disco, capturas, fondos), los manuales, las guías y revistas y las bandas
sonoras, y se maneja con mando a pantalla completa.

- **14 consolas** con su catálogo, que se descarga desde la app (Ajustes → Biblioteca → Catálogos de consolas).
- **Ficha de cada juego** con la caja en 3D, que se gira con el stick derecho, y pestañas de Info, Arte, Manual, Papel,
  Música, Personajes, Tráilers, Estanterías y Diario.
- **Explorar**: Buscar, Estudios, Compositores, Sagas, Un día como hoy, Mis estanterías, Museo de consolas, Ruleta y
  Galería de manuales.
- **Tu perfil**, en el círculo de arriba a la izquierda (o con Select): Mi perfil con avatares y logros, Tarjeta de
  jugador, Mi año, Mi mes, Mi historia y Tu vida jugona.
- **Skraper**: importa todo lo que descargue (ver «Importar lo que descargue Skraper»).
- **Música y sonidos**: tu música de fondo, las bandas sonoras de cada juego y los sonidos originales de cada consola.
- **Editor de tema**: colores, fuentes, tamaños, animaciones y efectos, todo activable o desactivable.
- **Instalador con actualizaciones**, o versión portable.

La lista de cambios versión a versión está en `NOVEDADES.md`.

## Cómo usarla

Lo más cómodo es el instalador de [Releases](https://github.com/belxeegit/archivo/releases): crea los accesos directos y se
actualiza solo (Ajustes → Actualizaciones). También está la portable: descomprime `Relicario-1.0.2.zip` y abre
`Relicario-1.0.2-portable.exe`. No hace falta instalar nada. La primera vez crea,
junto al .exe, una carpeta `Relicario-datos` con todo lo tuyo:

```
Relicario-datos/
  config.json        ajustes (tema, música, volumen…)
  library/games.json consolas y juegos (lo genera el importador; trae 7 de ejemplo)
  library/...        portadas, arte, manuales (PDF) y bandas sonoras
  music/             mete aquí tu música, o elige otra carpeta en Ajustes
  themes/            los temas: aquí diseñas tú la interfaz
```

## Copia de seguridad

Ajustes → Cuentas y datos → Copia de seguridad. Elige dónde (OneDrive, otro disco u otra carpeta) y se hace sola, como
mucho cada 4 horas con relicario abierto y otra al cerrarlo, siempre que algo haya cambiado. Todo queda en `Relicario-copias/`:
una carpeta por fecha con tus datos y `archivos/` con las imágenes de cartas, avatares y vitrina. Para recuperarla en
otro PC: «Restaurar una copia» → «Buscar copias en otra carpeta». Las claves de Cuentas hay que ponerlas de nuevo.

## Tu cuenta: lo mismo en todos tus PCs y en el móvil

Ajustes → Cuentas y datos → Entrar en relicario. Se entra con GitHub escribiendo un código, y todo se guarda en un
repositorio privado tuyo, `relicario-nube`. Viajan el diario, las cartas, los logros, los minijuegos, los ajustes, los temas
y las claves de Cuentas. Las claves van cifradas con una contraseña que eliges tú: relicario la pide una vez en cada PC y, si
la olvidas, solo hay que volver a escribirlas. No viajan la biblioteca, la música, los avatares ni las cartas animadas.
Al entrar en un PC que ya tenía datos, lo que se cambie se aparta antes en `Relicario-datos/antes-de-la-cuenta/`.

## Catálogos de consolas (desde GitHub)

Ajustes → Catálogos de consolas enseña las consolas publicadas en GitHub. Con A se baja una (o todas), y con A dos veces se quita.
Solo bajan las fichas de los juegos, unos pocos MB. Las carátulas, logos y fondos se bajan de su origen la primera vez que
los ves y se quedan guardados en `Relicario-datos/catalogos/`. Cuando se publica una versión nueva de un catálogo, la app la
baja sola al abrir.

PlayStation 4 y Switch no tienen catálogo en libretro: en esa misma pantalla, «Crear desde IGDB» hace el catálogo en tu PC con
tus claves de IGDB (Ajustes → Cuentas). Ajustes → Completar con IGDB lo vuelve a hacer y así salen los juegos nuevos.

## El catálogo completo

El catálogo descargado (por ejemplo `Archivo-biblioteca-SNES-N64.zip`) va aparte porque pesa varios GB. Descomprímelo junto al .exe
y la app lo encuentra sola: busca las carpetas que empiecen por `Archivo-biblioteca`, `Alejandria-biblioteca` o `Relicario-biblioteca` con un `games.json` dentro. Puede haber
varias (por ejemplo una para SNES y N64 y otra para NES, Mega Drive, PlayStation y Game Boy) y se ven todas juntas.
También puedes tenerlas en otro sitio y añadirlas en Ajustes → Añadir carpeta de biblioteca (se suman; elegir otra vez la misma la quita). Si eliges una carpeta Archivo-biblioteca suelta, también se cargan las que tenga al lado. Si no hay ninguna, se ven los 7 juegos de ejemplo.

## Papel: guías y revistas

En la ficha de cada juego, la pestaña Papel busca en Internet Archive guías y revistas con el nombre del juego. Con A se baja
el PDF (se guarda en `Relicario-datos/papel/descargas/`) y se lee en el visor, con zoom. Debajo hay enlaces para buscar el
juego en Retromags, Out of Print Archive y Retro CDN, y las revistas de su consola en Internet Archive (Nintendo Dream,
Hobby Consolas…), que se abren en el navegador.

Tus propios PDF de guías y revistas: mételos en `Relicario-datos/papel/` (o elige otra carpeta en Ajustes → Biblioteca →
Carpeta de guías y revistas). Salen en Papel si el nombre del archivo lleva el título del juego, por ejemplo
`Chrono Trigger - guía Hobby Consolas.pdf`.

Todo eso sale además en Leer y escuchar → **Revistas y guías**: las guías en su fila y las revistas con las de su mismo nombre.

## Manuales desde ScreenScraper

Si un juego no tiene manual y has puesto tus claves de desarrollador de ScreenScraper (Ajustes → Cuentas), la pestaña Manual
tiene «Buscar el manual en ScreenScraper». Lo baja (en español o europeo si lo hay) a `Relicario-datos/manuales/` y desde
entonces sale siempre.

## Contraportada y lomo de la caja

Los catálogos solo traen la portada, así que la parte de atrás y el lomo de la caja 3D se dibujan con la portada difuminada,
el logo y el título. Con tus claves de desarrollador de ScreenScraper (Ajustes → Cuentas), al abrir cada juego se bajan su
contraportada y su lomo de verdad (a `Relicario-datos/cajas/`). Si importas lo de Skraper, también se usan los suyos: si solo trae la caja desplegada (carpeta `texture`), la
contraportada y el lomo se recortan de ella. En la ficha, si el juego no tiene fanart ni ilustración, el fondo es su portada
desenfocada en vez de una captura.

## Banda sonora y personajes

En la pestaña Música, debajo de tus archivos, sale la ficha de la banda sonora de MusicBrainz: disco, compositores, fecha,
portada y lista de pistas, con botones para escucharla donde esté publicada (Spotify, Apple Music, Bandcamp, YouTube…).
Siempre hay una búsqueda en YouTube Music y en VGMdb, y para las consolas antiguas un enlace a la música original
(SNESmusic.org, Zophar o VGMRips; y para N64, PlayStation, PS2, GBA, DS, GameCube, Wii, Dreamcast y 3DS,
KHInsider, que la tiene en MP3 o FLAC). Pulsa el enlace, baja la música en el navegador y, según vayan terminando las descargas
(.rsn, .rar, .zip, SPC, NSF, GBS, VGM…), la app la coloca sola en `Relicario-datos/bandas-sonoras/<consola>/<nombre del juego>/`
y suena en la propia app. También puedes arrastrar el archivo a la pestaña Música.

La pestaña Personajes trae los personajes del juego desde IGDB, con su imagen y su descripción. Necesita tus claves de IGDB
(Ajustes → Cuentas).

## Caja 3D

En la ficha, la carátula es una caja con su grosor (según la consola: cartón de NES o N64, caja de DVD, de DS o de Switch),
un poco girada para que se vea el lomo. Con el stick derecho, o arrastrando con el ratón, la giras y ves el lomo y la
contraportada; al soltar vuelve sola. Si el juego no tiene lomo o contraportada (vienen de Skraper o ScreenScraper), se pintan
con el color y el logo del juego.

## Escáner de carátulas con el móvil (1.1)
Hazle una foto a la caja de un juego con el móvil y su ficha se abre en relicario.
1. En el PC: Ajustes → Móvil → **Escáner de carátulas** → **Encender el escáner**. La primera vez, Windows puede
   preguntar si relicario puede usar la red: marca **Redes privadas** y **Permitir**.
2. Instala en el móvil **relicario escáner** (el .apk de Android) y ábrelo: apunta al QR que sale en el PC (o pulsa
   «escribe el código a mano», elige tu PC y escribe las 4 cifras). Solo hace falta la primera vez.
3. Encuadra la portada en el hueco y pulsa el botón. Sale «¿Es este?» con el parecido y dos alternativas; «Abrir en
   el PC» abre la ficha en esa versión (región). En el móvil queda la lista de los últimos escaneos.

El PC reconoce la foto comparando su «huella» (un resumen diminuto de la imagen, ver `huella.js`) con la de todas las
carátulas del archivo: las de los catálogos vienen de serie (`defaults/huellas/`, se generan con
`tools/huellas/generar.js`) y las de tus carpetas (Skraper, bibliotecas .zip) se calculan en tu PC la primera vez y
se guardan en `Relicario-datos/cache/huellas-locales.json`. Los móviles emparejados están en
`Relicario-datos/usuario/moviles.json`. Todo va por el wifi de casa (puerto 47123 o siguientes).

## Ajustes

Van por apartados: Biblioteca, Música y sonido, Pantalla y tema, Accesibilidad (reducir animaciones, foco más visible y texto
de las fichas más grande), Diario, y Cuentas y datos. B vuelve a la lista de apartados.

## Completar con IGDB

Con tus claves de Twitch puestas en Ajustes → Cuentas, Ajustes → Completar con IGDB baja el catálogo de IGDB de cada consola
(un par de minutos), lo empareja por nombre con tus juegos y añade lo que falte: descripción (en inglés, solo si no había otra),
tráilers de YouTube (pestaña Tráiler de la ficha), carátula grande, fondos y capturas (pestaña Arte, marcados como IGDB).
No cambia tu `games.json`: lo guarda en `Relicario-datos/igdb.json`.
Si un catálogo trae la dirección de origen de cada imagen, la app la baja la primera vez que se ve y la guarda en su carpeta. Las imágenes se ven con internet y se quedan en la caché.
Las claves se sacan gratis en dev.twitch.tv → Your Console → Applications → Register (OAuth Redirect: http://localhost).

## Ver el arte en grande

En la ficha, pulsa sobre la carátula (o elígela con el mando y A) para verla a pantalla completa con todo el arte del juego.
En el visor, A amplía (hasta x4) y con el zoom puesto las flechas mueven la imagen; B quita el zoom y luego cierra.
Con ratón: rueda para ampliar y arrastrar para mover. Las capturas se amplían sin emborronar los píxeles.

## Logos de consolas

Cada consola muestra su logo. Si quieres otro, pon el tuyo en `Relicario-datos/logos/` con el id de la consola
(`snes.svg`, `n64.png`…). Los de PS3, PS4, Xbox 360, 3DS y Switch son de ES-DE system-logos (marcas de sus dueños). En el tema, `"platformLogoFilter": "none"` dentro de `layout` los deja a color en vez de en blanco.

## Fotos y anuncios de consolas

La app ya trae de serie las direcciones de la foto real y los anuncios de cada consola (`defaults/platforms.json`), así que
no depende de que la biblioteca los tenga. La foto se descarga la primera vez que abres la app con internet y se guarda en
`Relicario-datos/fotos-consolas/`. Si no se puede descargar, sale un aviso y el motivo queda en `Relicario-datos/registro.txt`.
También puedes poner ahí tu propia foto como `<id>.png`, `.jpg` o `.webp` (por ejemplo `snes.png`), mejor con fondo transparente.

En la pantalla de consolas, X abre el anuncio. B o Esc vuelve; Y o N lo abre en tu navegador si YouTube no deja verlo dentro de la app.

## Importar lo que descargue Skraper

Ajustes → Importar carpeta de Skraper: elige la carpeta donde Skraper dejó su trabajo (por ejemplo `Archivo-skraper`; vale
también la que tiene `roms/`, o directamente `snes/` o `n64/`). La app busca las carpetas de consola hasta tres niveles por
debajo. No hace falta `gamelist.xml`: si no lo hay, o está vacío, reconoce cada imagen, logo o vídeo por su nombre de archivo,
que es el de la ROM (también con sufijos como `-image`, `-thumb` o `-marquee`). Si el `gamelist.xml` trae datos, añade además
la descripción y lo que falte. Copia todo a la biblioteca (`Archivo-biblioteca/media/`) y antes guarda una copia de
`games.json` como `games.json.antes-de-skraper`. Al acabar dice cuántos juegos ha reconocido y la app se recarga.
Las carátulas y logos de Skraper pasan a ser los principales de cada versión, porque suelen tener más resolución.
Si vuelves a importar, lo que trajo Skraper antes para cada juego se sustituye por lo nuevo, y las imágenes repetidas
entran una sola vez.

### Cómo configurar Skraper

Para que la caja 3D tenga su dorso y su lomo de verdad, en Skraper → la consola → **MEDIA**, añade con ⊕ estos tipos y dale
a cada uno **su propia carpeta de destino**. Si comparten carpeta, Skraper los pisa unos con otros.

| Tipo de media en Skraper | Carpeta de destino                      | En relicario            |
|--------------------------|-----------------------------------------|-------------------------|
| Box 2D (portada)         | `%ROMROOTFOLDER%\media\box2dfront`    | Portada                 |
| Box 2D back              | `%ROMROOTFOLDER%\media\box2dback`     | Dorso                   |
| Box 2D side              | `%ROMROOTFOLDER%\media\box2dside`     | Lomo                    |
| Box texture              | `%ROMROOTFOLDER%\media\boxtexture`    | Caja desplegada         |
| Box 3D                   | `%ROMROOTFOLDER%\media\box3d`         | Caja 3D                 |
| Support / Support texture| `media\support`, `media\supporttexture` | Cartucho o disco, y su carátula |
| Steam Grid               | `%ROMROOTFOLDER%\media\steamgrid`     | Steam Grid              |

Las imágenes se reconocen por el nombre de la carpeta o por el sufijo del archivo (`Juego-box2dback.png`). Si solo hay caja
desplegada, el dorso y el lomo se recortan de ella. Si solo hay caja 3D, la ficha enseña esa caja 3D. Las cajas apaisadas
(las europeas y americanas de N64) llevan el lomo en el canto de arriba, y las verticales en el lateral. El grosor sale del
propio lomo.

## GIF en la pantalla de inicio

Pon GIF animados (o .webp, .png, .jpg) en `Relicario-datos/inicio/`. En cada arranque sale uno al azar a pantalla
completa, un poco oscurecido, con el nombre encima. Si no hay ninguno, sale el mosaico de carátulas de siempre. Se quita en
Editor de tema → Animaciones → «Inicio: GIF de la carpeta inicio».

## Sonidos de cada consola

relicario crea la carpeta `Relicario-datos/sonidos/`, con una subcarpeta por consola (snes, ps1, gc…). Pon en cada una
los sonidos que quieras, con estos nombres (en .mp3, .wav, .ogg, .m4a o .flac):

- `arranque`: suena al entrar en la consola (el logo de la PlayStation, el de la GameCube…).
- `mover`: al moverte por sus juegos.
- `aceptar`: al elegir.
- `atras`: al volver.
- `arranque.mp4` (o `.webm`): su vídeo de arranque. Se ve y se oye en la tele al usar «Meter en la consola» en tu estantería.

Por ejemplo `sonidos/ps1/arranque.mp3`. Suenan mientras estás en esa consola: en el menú sobre ella, en su lista, en la
ficha de sus juegos y en su Museo. En el Museo, además, suena su arranque al verla. El que falte usa el sonido normal. Se ven al volver a abrir relicario y se quitan en
Ajustes → Editor de tema → Sonido → «Sonidos de cada consola». No vienen con la app porque son de sus dueños.

## Estanterías, Museo, Ruleta y Galería de manuales

En el menú principal, junto a Buscar, Estudios, Sagas…, están también estas cuatro tarjetas:

- **Mis estanterías**: tus propias colecciones («RPG de mi infancia», «Joyas raras»…). Crea una con «Nueva estantería»
  y añade juegos desde la ficha de cada uno, en la pestaña **Estanterías**. X sobre un juego lo quita; X sobre una
  estantería la renombra o la borra. Se guardan en `Relicario-datos/usuario/estanterias.json`.
- **Museo de consolas**: la historia de cada consola, sus cifras, sus modelos y sus juegos clave,
  con la foto de la consola. LB RB cambian de consola; X abre todos sus juegos.
- **Ruleta**: un juego al azar. Arriba eliges consola, década, género o «Solo de Japón». X vuelve a girar; Y abre la ficha.
- **Galería de manuales**: todos los manuales que tengas de una consola, para hojearlos seguidos. LB RB: otro manual;
  LT RT: pasar página; A: ampliar.

## Sobres de cartas (1.6)

En Explorar → **Sobres**, cada día que abres relicario te toca un sobre con 5 cartas de juegos de tu archivo:

- Cartas **normales** (común o rara, con su ventana de arte y un dato) y **legendarias full art** (la carátula entera
  con brillo). Las repetidas se cambian por otra con X.
- **Cartas especiales**, que salen de vez en cuando (como mucho dos por sobre):
  - **Escenas** (marco morado): pon imágenes en `Relicario-datos\cartas\escenas` con el nombre «Título - Juego»,
    por ejemplo `La Llanura de Hyrule - Ocarina of Time.jpg`.
  - **Personajes** (marco verde agua, 1.6.1): pon imágenes en `Relicario-datos\cartas\personajes` con el nombre
    «Nombre - Juego», por ejemplo `Solaire - Dark Souls.png`. Mejor en vertical.
  - **Arte** (marco carmesí, 1.6.4): pósters, anuncios de revista, páginas de artbook, ilustraciones… en
    `Relicario-datos\\cartas\\arte`, con el nombre «Nombre - Videojuego».
  - Escenas, personajes y arte se relacionan solos con el juego de tu archivo por el nombre de después del guion;
    en grande, A abre su ficha.
  - **Objetos míticos** (marco dorado): la Espada Maestra, el Estus, la chapa de Phoenix, la chistera de Layton, la
    Poké Ball… (21). Los dibujos son de relicario, no arte oficial. A en la carta lo enseña en grande.
  - **Objetos 3D** (marco dorado, 1.7.1): uno por cada modelo de `Relicario-datos\\vitrina`. Los modelos de la
    Vitrina empiezan bloqueados (silueta y candado) y se desbloquean cuando te toca su carta. A en la carta lo abre en
    la Vitrina. La miniatura de Vitrina 3D en Mi colección va cambiando entre los que tienes. Ahí cada objeto lleva una descripción corta (`renderer/vitrina-textos.js`); un `.txt` con el mismo nombre que el
    modelo, a su lado, pone la tuya.
- La carta seleccionada se mueve: se inclina con el stick derecho o el ratón (se apaga en Editor de tema).
- **Cartas con profundidad** (4.12.0): las que tienen sus capas en `Relicario-datos\cartas\profundidad\<nombre de la carta>` separan al
  personaje del fondo al inclinarse. Los archivos de cada carpeta se explican en `renderer/ext/profundidad.js`. Se apaga en
  Editor de tema → «Cartas: con profundidad».
- Con Y vas a **Mi álbum**: todas tus cartas por consola y por tipo (LB/RB), con huecos para las que faltan.
- Se guarda en `usuario\sobres.json`.

## Cuentas

En Ajustes → Cuentas pones tu usuario y contraseña de ScreenScraper (y las claves de desarrollador que te den en su foro) y el
Client ID y Client Secret de IGDB. Se guardan en `Relicario-datos/cuentas.json`, solo en tu PC. Las contraseñas y los secretos
van cifrados con tu usuario de Windows. Las usará el importador para descargar datos y arte.

Si vienes de una versión anterior (cuando se llamaba boxshelf), deja el .exe nuevo en la misma carpeta que el antiguo:
la primera vez renombra `Relicario-datos` (de cuando se llamaba relicario), `Archivo-datos` o `boxshelf-data` a `Relicario-datos` y conserva tu diario, perfil, logros y ajustes.

## Controles

| Acción              | Mando (Xbox / PlayStation) | Teclado            |
|---------------------|----------------------------|--------------------|
| Moverse             | Cruceta o stick izquierdo  | Flechas            |
| Entrar / elegir     | A / ✕                      | Enter o Espacio    |
| Volver              | B / ○                      | Esc o Retroceso    |
| Cambiar de consola / pestaña | LB / RB (L1 / R1) | Q / E              |
| Saltar de letra / cambiar de versión (en la ficha) | LT / RT (L2 / R2) | Re Pág / Av Pág |
| Ajustes             | Start / Options            | M o F1             |
| Mi perfil           | Select / Share             | P                  |
| Siguiente canción   | Y / △                      | N                  |
| Marcar (diario)     | X / □                      | J                  |

En la ficha de cada juego hay cuatro pestañas: Info, Arte (A amplía cualquier imagen),
Manual (se lee dentro de la app; arriba y abajo pasan página) y Música (A escucha una pista;
al terminar la banda sonora vuelve tu música). Si el juego tiene varias versiones (regiones, revisiones,
relanzamientos), con LT/RT o tocando "Versión" cambias la caja, el título y el arte a los de esa versión.

El ratón también funciona.

## Ambiente

En la pantalla de inicio, de fondo, bajan muy despacio columnas de carátulas del archivo, y un destello recorre el
nombre cada pocos segundos. Al entrar en una consola sale su logo unos segundos, como al encenderla (cualquier botón lo salta). Por detrás flota luz en tres capas
(motas al fondo, puntos con halo en medio y círculos desenfocados delante, que se mueven un poco con lo que eliges), en la ficha de cada juego su arte va de fondo desenfocado y, de vez en cuando, un brillo recorre la caja como la luz
de una vitrina. Todo se puede quitar en
Ajustes → Editor de tema (ver TEMAS.md).

## Explorar

Al final de la fila de consolas hay más tarjetas:

- **Buscar**: escribe un título, estudio o compositor y ajusta los filtros de consola, década, año, género, región,
  compositor, estudio y «Con» (manual, banda sonora, tráiler o contraportada) con ◀ ▶. Con X sobre un filtro se abre la
  lista entera con cuántos juegos quedan en cada opción (LT / RT saltan de letra, LB / RB de 10 en 10). «Ordenar por»
  cambia el orden: título, más antiguos, más recientes o consola. Con mando sale un teclado en pantalla en filas, como
  uno de verdad: X borra, Y pone un espacio, Start termina, y encima salen tres juegos que ya encajan para ir directo
  a su ficha. Los géneros y estudios escritos de varias formas («Beat 'em up» / «Beat'em Up», «Sega» / «SEGA»,
  «Ubi Soft» / «Ubisoft») salen una sola vez. A la derecha ves los primeros resultados; "Ver N juegos" los abre como una fila más.
- **Sagas**: todas las entregas de cada saga juntas y por orden de salida. La saga sale del catálogo (franquicia de
  libretro o de IGDB) y, si no la trae, del título. En la pestaña Info de cada juego hay un botón a su saga.
- **Un día como hoy**: los juegos que salieron tal día como hoy, año a año. Si alguno tiene carátula, la pantalla de
  inicio lo enseña en lugar del juego del día («Un día como hoy, en 1991»). La fecha de salida llega con los catálogos
  (libretro y, con claves, IGDB): si aún no hay ninguna, la tarjeta no sale.
- **Línea del tiempo**: un año por tarjeta. LB / RB saltan de década y A abre los juegos de ese año
  (dentro, LB / RB pasan al año anterior o siguiente).
- **Estudios** y **Compositores**: todos con su número de juegos. LB / RB cambian de lista, LT / RT saltan de letra
  y A abre sus juegos por orden de salida.

En la pestaña Info de cada juego, los estudios y compositores son botones que llevan a su página.

## Bandas sonoras

La pestaña Música de cada juego reproduce sus bandas sonoras si tienes los archivos. Ponlos en
`Relicario-datos/bandas-sonoras/<consola>/<nombre del juego>/`, por ejemplo `bandas-sonoras/snes/Chrono Trigger/`
(vale también «Chrono Trigger - Original Soundtrack» o «Chrono Trigger (SPC)»). Formatos: mp3, flac, ogg, wav, m4a… y los
de consola SPC (Super Nintendo), NSF (NES), GBS (Game Boy), VGM/VGZ (Mega Drive y otras), HES, KSS, AY y SAP. Un NSF o
GBS trae todas las pistas en un solo archivo y se despliegan solas. Si la carpeta tiene `cover.jpg`, sale como portada.
También hay un botón para buscar la banda sonora en YouTube. Los formatos de N64 (USF) y PlayStation (PSF) aún no.

## Editor de tema

Ajustes → Editor de tema: colores, fuentes (también tus .ttf/.otf), tamaños, animaciones y fondo, con ◀ ▶ y viéndolo al
momento en toda la app. Al guardar, si el tema es de serie se crea una copia «Mi …» que ya no se pisa al actualizar.

## Diario y Mi año

Con X / □ (o J) marcas un juego como jugado desde la fila. En la ficha, la pestaña Diario guarda cuándo lo jugaste, tu nota
y tus comentarios (con teclado en pantalla si usas mando). En Mi perfil (el círculo de arriba) → Mi año en relicario tienes tu resumen anual,
que puedes guardar como imagen. Todo queda en `Relicario-datos/usuario/`.

## Perfil, logros y Mi mes

En el círculo de arriba → Mi perfil tienes tu nombre, tus números y una vitrina de favoritos. Logros y avatares lista 28 logros, y cada uno
desbloquea un avatar de un personaje. Las imágenes de los personajes no vienen con la app: pon la tuya en
`Relicario-datos/usuario/avatares/` con el nombre del personaje (por ejemplo `link.png` o `pacman.png`). Si no hay imagen, sale
un marcador con sus iniciales. Mi perfil → Mi mes es un resumen del mes con el mismo estilo que Mi año.

## Sonido ambiente

En Ajustes → Sonido ambiente eliges Bosque, Lluvia, Mar, Hoguera o Noche de verano (los genera la app) o cualquier
audio que metas en `Relicario-datos/ambient/`. Tiene su propio volumen y suena a la vez que tu música.
Mientras ves un tráiler, la música y el ambiente se apagan solos.

## Música

Con «Bandas sonoras de fondo: según dónde estés» (Ajustes → Música y sonido), en los menús suena tu música, al pararte en
una consola suenan las bandas sonoras que tengas de sus juegos y en la ficha la del juego; si no hay, sigue la tuya.

Formatos: mp3, ogg, wav, flac, m4a, opus y aac. Lee también subcarpetas.
Las bandas sonoras en formatos de consola (.spc, .nsf, .vgm…) aún no se pueden escuchar.
En Ajustes eliges la carpeta, el volumen, si suena en aleatorio o no, o pasas a la siguiente. Con «Añadir canciones» eliges
archivos sueltos y se copian a la carpeta de música (si no has elegido ninguna, a `Relicario-datos/music`).
Al cambiar de pantalla la música baja un momento y vuelve; se quita en Ajustes → Fundido al cambiar de pantalla.

## Salvapantallas

Tras 4 minutos sin tocar nada pasa arte de juegos al azar a pantalla completa, con su logo y la hora, y la música sigue.
Cualquier botón vuelve donde estabas. Ajustes → Salvapantallas cambia el tiempo (1 a 30 minutos) o lo quita.
Entre canciones hace un fundido suave y arriba a la derecha aparece el título un momento.

## Diseñar tu propia interfaz

Mira `TEMAS.md`.

## Para programadores

```
npm install
npm start               # pantalla completa
npm run start:ventana   # en ventana
npm run dist            # genera dist/Relicario-<versión>-portable.exe
```

Estructura: `main.js` (proceso principal: archivos, ventana), `preload.js` (puente),
`renderer/` (interfaz: `app.js` pantallas, fila virtual, ficha y navegación; `vendor/` pdf.js para los manuales y Readability para leer noticias enteras, `input.js` mando y teclado,
`music.js` música, `theme.js` aplicar temas, `base.css` estructura) y `defaults/`
(lo que se copia a `Relicario-datos` la primera vez).

## Versión web (móvil)

`npm run web` genera `web/dist/Archivo.html`: la misma interfaz en un solo archivo con datos de ejemplo, táctil y con mando Bluetooth. Está publicada en https://claude.ai/artifact/SG4g9v7aS6nM9RWGdUeoLd
