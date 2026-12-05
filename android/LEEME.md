# relicario para Android

La misma interfaz del PC (`renderer/`), empaquetada como app de Android. Nada de esta carpeta cambia la versión de Windows.

## Cómo está hecha
- `build.js` copia `renderer/`, los temas y datos de serie de `defaults/` y los ajustes de móvil de `web/mobile.css` a `build/www/`, y mete `shim.js` antes de `input.js`.
- `shim.js` hace el papel de `main.js` + `preload.js` (`window.boxshelf`):
  - **Catálogos**: Ajustes → Biblioteca → Catálogos de consolas. Se bajan de la rama `catalogos` de GitHub y se guardan en el móvil (IndexedDB). Solo las consolas que elijas.
  - **Arte**: cada imagen se pide a su URL de origen a través de la app (`/art?u=…`), que la guarda en el móvil y sigue los enlaces simbólicos de libretro.
  - **Música de fondo**: Ajustes → Música → Carpeta de música abre el selector de carpetas de Android (`/media?u=…`).
  - **Temas**: los de serie; el Editor de tema guarda los tuyos en el móvil («Mi …»).
  - Sin detección automática de juegos, ni IGDB/ScreenScraper, ni Skraper (son cosas del PC).
- `app/src/.../MainActivity.java`: un WebView a pantalla completa que sirve `assets/www` desde `https://appassets.androidplatform.net/`, el arte, la música, y el **mando**: lee los botones y sticks en Android y los manda a la interfaz como acciones (`Input.emit`), así no hay pulsaciones dobles. El botón «atrás» del móvil es el B. También sale en Android TV.

## Compilar
Sin Android Studio ni Gradle, con paquetes de Ubuntu:
```
sudo apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 openjdk-21-jdk-headless
android/build-apk.sh /ruta/a/relicario.jks
```
Sale `android/build/Relicario-<versión>-a<entrega>.apk`. Sube `build` en `android/version.json` en cada entrega para que el móvil vea la actualización. La clave de firma tiene que ser siempre la misma para que el móvil acepte las actualizaciones encima (la del proyecto está en la carpeta del proyecto, `boxshelf/android/relicario.jks`; no va al repositorio).
