# Cómo diseñar un tema

Cada tema es una carpeta dentro de `Archivo-datos/themes/`. Vienen tres:

- **cine** (el de serie): arte del juego a pantalla completa y fila de carátulas.
- **orbita**: carrusel 3D tipo coverflow, hecho solo con CSS.
- **provisional**: rejillas sencillas.

Para empezar uno nuevo, copia una carpeta, cámbiale el nombre y elígela en Ajustes → Tema.
**Con la app abierta, cada vez que guardas un archivo del tema se recarga al momento.**

Un tema tiene dos piezas:

1. `theme.json`: valores sencillos (colores, fuentes, tamaños, tiempos). Sin programar.
2. `theme.css` (opcional): CSS libre para cambiar lo que quieras.

Las imágenes, fuentes y sonidos van dentro de la carpeta del tema y se nombran por su ruta
relativa (por ejemplo `"fondo.jpg"` o `url("fuentes/MiFuente.ttf")`).

## Color dinámico, sonidos y barra de estado

- **Color dinámico**: la app saca el color más vivo de la carátula enfocada (o el de la consola) y lo pone en
  `var(--bs-dyn)`, con una transición suave. Por defecto tiñe el acento y el foco (`--bs-color-accent` y
  `--bs-color-focus`) y deja un brillo leve en `#shade::after`. Úsalo donde quieras, por ejemplo
  `.hero-title { color: var(--bs-dyn); }`. Para apagarlo: `"dynamicColor": false` en `theme.json`.
  Para quitar solo el brillo: `#shade::after { display: none; }`.
- **Sonidos de interfaz**: `"sounds": { "move": "mover.wav", "accept": "aceptar.wav", "back": "volver.wav" }`.
  Si falta alguno, suena el del estilo elegido en Ajustes → Música y sonido → «Estilo de los sonidos». Con `"uiSound": "none"` no suena nada salvo tus archivos.
  En Ajustes cada uno puede quitarlos o bajarles el volumen.
- **Barra de estado** (arriba a la derecha): `#status`, `.st-pad` (mando conectado), `.st-batt` (`.low`, `.charging`,
  `--lvl` de 0 a 1) y `.st-clock`. La batería es la del equipo: los mandos no informan de la suya al navegador.
  Si en un PC de sobremesa no hay batería, no sale.
- **Fondo que rota**: en consolas (si la consola no trae fondo propio), Explorar y los menús, el fondo va pasando arte de
  juegos (fanart y capturas mejor que carátulas) cada `background.rotate` segundos (9 por defecto; `0` para no rotar).
  `#bg-caption` (`.show`) dice de qué juego es cada imagen.
- **Carga sin saltos**: las imágenes salen con un fundido al cargar (`img.ld`) y mientras se ve un brillo
  (`.cover::before`). Las fuentes del tema usan `font-display: block`.

## Pantalla de inicio

Al abrir la app sale una pantalla de inicio que espera a que pulses cualquier botón, tecla o la pantalla, y entra con un fundido.
Se configura en `theme.json`:

```jsonc
"splash": {
  "enabled": true,           // false para entrar directamente
  "title": "Archivo",        // texto grande (se oculta si pones un logo)
  "logo": "inicio/logo.png", // imagen de la carpeta del tema
  "background": "",          // imagen de fondo del tema; vacío = arte de un juego al azar; "none" = sin fondo
  "subtitle": "",            // vacío = "1.234 juegos · 26 consolas"
  "text": "",                // vacío = "Pulsa cualquier botón" ("Toca para empezar" en el móvil)
  "daily": true,             // tarjeta "Juego del día" (su arte va de fondo si no pones background)
  "fadeIn": "1400ms", "fadeOut": "800ms"
}
```

En `theme.css`: `#splash`, `.splash-bg` (blur con `--bs-splash-blur`), `.splash-logo`, `.splash-title`, `.splash-sub`, `.splash-text`, `.splash-daily` (juego del día), y `#splash.closing` para la salida.
La música y el sonido ambiente empiezan al pulsar.

## theme.json

```jsonc
{
  "name": "Mi tema",
  "colors": {
    "background": "#05060a", "surface": "rgba(14,17,28,.62)",   // fondo y paneles
    "text": "#ffffff", "textDim": "#aab2c8",
    "accent": "#7cc4ff", "onAccent": "#0a0c14",                // color de detalles y el texto encima de él
    "focus": "#7cc4ff"
  },
  "fonts": {
    "body": "\"Manrope\", sans-serif", "title": "\"Unbounded\", sans-serif",
    "files": [ { "family": "Manrope", "src": "fuentes/Manrope.ttf", "weight": 400 } ]
  },
  "layout": {
    "platforms": "rail",        // pantalla de consolas: "rail" (fila) o "grid" (rejilla)
    "games": "rail",            // pantalla de juegos: "rail" o "grid"
    "railAxis": "x",            // "y" si tu fila es vertical (tipo lista): se mueve con arriba/abajo
    "railBefore": 3, "railAfter": 10,   // cuántos elementos se pintan antes y después del enfocado
    "coverWidth": "12vw", "platformWidth": "20vw", "gap": "1.4vw",
    "columns": 8,               // columnas en modo rejilla
    "coverAspect": "3 / 4", "cardRadius": "10px", "padding": "6vw",
    "coverFit": "contain",      // "contain": cada carátula entera con su forma, apoyada abajo; "cover": recortadas al hueco
    "fontSize": "clamp(16px, 1.05vw, 28px)", "focusRing": "4px",
    "heroWidth": "52vw",        // ancho del título grande
    "detailCoverWidth": "21vw", // portada en la ficha
    "dimOpacity": 0.55,         // opacidad de lo no enfocado en la fila
    "artThumb": "9em"           // tamaño de las miniaturas de la pestaña Arte
  },
  "animation": {
    "focusScale": 1.14, "focusDuration": "320ms", "railDuration": "500ms",
    "easing": "cubic-bezier(.2,.8,.2,1)",
    "screenTransition": "fade",  // "fade", "slide", "zoom" o "none"
    "screenDuration": "450ms", "heroDuration": "550ms",
    "artFade": "900ms"           // fundido entre fondos
  },
  "background": { "image": "", "useGameArt": true, "dim": 0.25 },
  "sounds": { "move": "mover.wav", "accept": "aceptar.wav", "back": "volver.wav" },
  "soundVolume": 0.6
}
```

Todo valor de `colors`, `layout` y `animation` está en `theme.css` como variable:
`colors.textDim` es `var(--bs-color-text-dim)`, `layout.heroWidth` es `var(--bs-layout-hero-width)`,
`animation.artFade` es `var(--bs-anim-art-fade)`. Puedes inventar valores nuevos y usarlos.

## La fila (consolas y juegos)

Solo se pintan los elementos cercanos al enfocado, así que aguanta miles de juegos. Cada
elemento `.rail-item` lleva estas variables, con las que lo colocas como quieras:

| Variable | Valor |
|---|---|
| `--d` | distancia al enfocado: …, -2, -1, 0, 1, 2, … |
| `--ad` | la misma distancia sin signo |
| `--dir` | -1 si está a la izquierda, 0 si es el enfocado, 1 si está a la derecha |
| `--off` | 0 si es el enfocado, 1 si no |
| `--sel` | (en `.rail`) posición del enfocado en la lista |

Por ejemplo, Órbita hace el coverflow así:

```css
.rail .rail-item {
  transform: translateX(calc(var(--dir) * (11vw + (var(--ad) - 1) * 4.5vw)))
             translateZ(calc(5vw - var(--off) * 10vw - var(--ad) * 1.5vw))
             rotateY(calc(var(--dir) * -55deg));
  opacity: calc(1 - var(--ad) * .14);
}
```

## Qué se puede tocar en theme.css

Lo enfocado con el mando siempre lleva la clase **`.focused`**. El `<body>` lleva
`data-screen` (`platforms`, `games`, `detail`, `viewer`, `settings`) y las clases
`layout-platforms-rail|grid` y `layout-games-rail|grid`. La pantalla visible tiene `.active` y
además `.enter-forward` o `.enter-back`, según se entre o se vuelva.

| Selector | Qué es |
|---|---|
| `#bg .bg-layer` (`.act`, `.is-color`) | Las dos capas de fondo que se funden. `--art` es la imagen y `--art-color` el color de la consola |
| `#shade` | Capa de sombra sobre el fondo |
| `#topbar`, `#crumb`, `#music-indicator` (`.playing`, `.ost`), `.eq i`, `.mi-title` | Barra superior: dónde estás y qué suena |
| `.hero`, `.hero-kicker`, `.hero-title`, `.hero-text` (`.hero.swap` al cambiar) | Título grande del elemento enfocado |
| `.rail`, `.rail-item`, `.rail-pos` (`b` letra, `span` "12 / 3.000") | Fila o rejilla y posición |
| `.platform-card`, `.platform-name`, `.platform-meta`, `.platform-logo` | Tarjetas de consola (`--platform-color`) |
| `.game-card`, `.cover`, `.cover img`, `.cover-title`, `.game-title` | Carátulas |
| `.detail`, `.detail-cover`, `.detail-panel`, `.detail-kicker`, `.detail-title` | Ficha |
| `.tabs button` (`.on`), `.tab-body` (`data-tab="info|arte|manual|musica"`, `.swap`) | Pestañas |
| `.info-text`, `.info-meta dt/dd` | Pestaña Info |
| `.art-grid`, `.art-item` (`data-type`), `figcaption b/span` | Pestaña Arte |
| `.manual`, `.manual-page` (img o canvas), `.manual-info` | Pestaña Manual |
| `.album`, `.album-head`, `.tracks`, `.track` (`.playing`, `.unavailable`), `.track-n`, `.track-title`, `.track-extra`, `.back-mine` | Pestaña Música |
| `.viewer`, `.viewer img/canvas/video`, `.viewer-cap` | Visor de arte y manual a pantalla completa |
| `.setting`, `.setting-label`, `.setting-value` | Ajustes |
| `#now-playing` (`.show`) | Aviso temporal de canción |
| `#hints`, `#hints kbd` | Ayudas de botones |
| `.btn` | Botones |

Ejemplo de animación propia (la carátula enfocada "late"):

```css
.rail-item.focused .cover { animation: latido 1.2s ease-in-out infinite; }
@keyframes latido { 50% { transform: scale(1.03); } }
```

## Ambiente: logo de la consola, partículas y fondo de la ficha

Todos vienen encendidos; se apagan en Ajustes → Editor de tema o en `theme.json`:

```json
"platformIntro": { "enabled": true, "duration": 1700 },
"particles": { "enabled": true, "count": 36, "opacity": 0.8 },
"background": { "detailBlur": true },
"boxShine": { "enabled": true, "every": 9 }
```

- `platformIntro`: al entrar en una consola sale su logo (`logos/`) unos segundos. Cualquier botón lo salta.
- `particles`: luz en tres capas a distinta distancia (motas, puntos con halo y bokeh desenfocado), con un poco del
  color del juego y algo de paralaje con lo elegido, detrás de todo. `count` (0–120) y `opacity` (0–1).
- `background.detailBlur`: en la ficha de un juego su arte de fondo va desenfocado. En `theme.css`,
  `--bs-bg-detail-blur` (por defecto `1.3vw`) cambia cuánto. Si el arte no carga, va la portada.

- `splash.mosaic` y `splash.shine`: en la pantalla de inicio, carátulas que bajan despacio de fondo y un destello
  que recorre el nombre (false los quita).
- `splash.pressButton`: «pulsa cualquier botón» dentro de un botón del color de acento que late despacio (false lo
  vuelve a poner en la línea del contador).
- `boxShine`: luz de vitrina; un brillo recorre la caja 3D de la ficha cada `every` segundos.

Con «Reducir animaciones» no salen ni el logo, ni las partículas, ni la luz de vitrina.

## Explorar (buscar, línea del tiempo, estudios y compositores)

Las cuatro tarjetas del final de la fila de consolas son `.platform-card.explore-card` (`data-explore="buscar|tiempo|estudios|musica"`)
con un `.explore-icon`. Cada pantalla tiene su `data-screen`:

| Selector | Qué es |
|---|---|
| `.search`, `.search-title`, `.search-field` (`input`), `.filters`, `.filter` (`.active` si filtra), `.filter-label`, `.filter-value`, `.search-go` | Buscar |
| `.search-preview`, `.cover-mini`, `.cover-more` | Vista previa de resultados |
| `.osk-mini`, `.osk-mini button` (`.wide`, `.ok`) | Teclado en pantalla para el mando |
| `#timeline-axis` (`.timeline-axis i`, `--p` de 0 a 1), `#timeline-rail .year-card`, `.year-num`, `.year-count`, `.year-covers` | Línea del tiempo (es una fila: valen `--d`, `--ad`, etc.) |
| `.people-head`, `.people-tabs`, `.people-count`, `.people-grid`, `.person`, `.person-initial`, `.person-text b/small`, `.person-n` | Estudios y compositores |
| `.info-credits`, `.credit` (`b`, `small`, `.credit-n`) | Créditos pulsables en la pestaña Info |

El ancho de las tarjetas de año es `layout.yearWidth` en `theme.json` (`var(--bs-layout-year-width)`).

## Diario y Mi año

`theme.json` admite `"wrapped": {"palette": [6 colores], "slideSeconds": 7}` para el resumen anual.
Cada diapositiva tiene un fondo líquido (`.wr-slide::before` y `::after`) hecho con sus colores `--a`, `--b`, `--lc` y `--ld`,
y grano de película por encima (`.screen.wrapped::after`, quítalo con `display: none`).
En `theme.css` puedes tocar `.wr-slide[data-slide="…"]`, `.diary-row`, `.osk-key` y el resto de clases de `renderer/ext/diary.css`.
Los avisos breves salen en `#toast` (`.show`).

## Tamaños en ventana (2.25.2)

Puedes seguir escribiendo los tamaños en `vw`, tanto en `theme.json` como en `theme.css`: la app los convierte sola a su
unidad, `calc(N * var(--vw))`, para que todo se encoja a la vez cuando la ventana es más ancha que 16:9. A pantalla
completa vale lo mismo que un `vw` normal. Los valores de 80vw o más se dejan tal cual, para lo que llena la pantalla.
