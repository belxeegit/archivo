# relicario en el móvil (Android)

Desde la 1.1, la app del móvil **solo es el escáner de carátulas**: le haces una foto a la caja de un juego y la ficha
se abre en relicario en el PC. El reconocimiento lo hace el PC (`escaner.js` y `huella.js`); el móvil solo hace la foto.
Nada de esta carpeta cambia la versión de Windows.

Desde la 1.5 tiene además una **copia ligera** del archivo: eliges consolas, el PC las prepara (`copia.js` en la raíz) y
el móvil se las baja. Con ella ves la ficha (Info, Arte, Creadores, Curiosidades, Saga) y reconoce cajas él solo, sin
PC y sin internet. Manuales, música y vídeos se quedan en el PC.

Desde la 2.27.0 se abre en **Hoy**, con los **sobres** y el **álbum** de cartas (también sin conexión); el escáner es una
pestaña más.

## Cómo está hecha
- `escaner/sobres.js` (2.27.0): sobres y álbum sin pantallas. Guarda la última copia del estado del PC y una lista de
  sobres abiertos aquí (`hechos`), cada uno con su id, hasta que el PC dice que los ha sumado. `escaner/hoy.js` y
  `hoy.css`: las pantallas. El sobre y las cartas usan `renderer/ext/sobres.css` y `foils.css`, que copia `build.js`.
- `escaner/`: la interfaz (HTML, CSS y JS, estilo Cine). Pantallas: emparejar (QR del PC con `jsQR.js`, Apache-2.0,
  o código a mano buscando relicario en el wifi), cámara, «¿Es este?» y hecho con historial.
- `app/src/.../MainActivity.java`: un WebView que sirve `assets/www` desde `https://appassets.androidplatform.net/`
  (origen seguro, así funciona la cámara), da permiso de cámara, y hace las peticiones al PC (`RelicarioAndroid.pc`),
  porque la página es https y el PC habla http en la red de casa (solo direcciones locales). `scanLan` busca relicario
  en el wifi (puerto 47123).
- `escaner/copia.js` (1.5): la copia ligera sin pantallas (qué hay, leer datos, bajar/borrar, reconocer en un Worker
  con `huella.js`, la misma del PC). Java (`RelicarioCopia`) baja los archivos a la memoria de la app y los sirve en
  `/copia/<archivo>`; cada imagen, en `/copia/img/<consola>/<desde>/<largo>` (un trozo del `.pack`).
- `build.js` copia `escaner/`, `huella.js`, las curiosidades de serie y las fuentes del tema Cine a `build/www/`.

## Protocolo con el PC (HTTP, puerto 47123)
- `GET /relicario` → `{ app: 'relicario', pc }` (para encontrarlo en el wifi).
- `POST /emparejar { codigo, nombre }` → `{ token, pc }` (el código de 4 cifras que sale en el PC; sirve una vez).
- Con la cabecera `X-Relicario-Token`: `GET /hola`, `POST /escanear` (la foto en JPEG) → `{ results: [{ id, version,
  title, platform, year, region, score, thumb }] }`, y `POST /abrir { id, version }`.
- Sobres (2.27.0, `movil.js` en la raíz): `POST /movil/sincronizar { hechos }` → `{ hechos: [ids sumados], estado }` y
  `GET /movil/carta/<id>` → la imagen de una carta en WebP.
- Nube (3.0.0, `nube.js` en la raíz y `escaner/nube.js`): sin el PC. Un repositorio privado de GitHub, `relicario-nube`,
  con una rama del PC (`pc`: `estado.json`, `album.json` y paquetes de imágenes) y una de cada móvil (`movil-<id>`:
  `hechos.json`). El móvil entra por su cuenta con un código de GitHub
  (github.com/login/device); el Client ID es el de `entrar.js` y lo copia `build.js`.
- Retos (3.1.0, `escaner/retos.js`): la rama `juegos` de la nube trae los de 365 días (`indice.json`, los datos y las carátulas en
  paquetes). Lo terminado va en `hechos.json` como los sobres (`quiz` y `hl`) y el PC lo suma una vez.
- Copia ligera (1.5): `GET /copia` → consolas que tiene el PC (`count`, `estimate`, `built { rev, size, files }`,
  `queued`) y el trabajo en curso; `POST /copia/preparar { platforms }` las prepara en Relicario-datos/movil/;
  `GET /copia/<consola>.json.gz|.pack|.huellas` las baja.

## Compilar
Sin Android Studio ni Gradle, con paquetes de Ubuntu:
```
sudo apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 openjdk-21-jdk-headless
android/build-apk.sh /ruta/a/relicario.jks
```
Sale `android/build/Relicario-<versión>-a<entrega>.apk`. Sube `build` en `android/version.json` en cada entrega para
que el móvil vea la actualización. La clave de firma tiene que ser siempre la misma para que el móvil acepte las
actualizaciones encima (la del proyecto está en la carpeta del proyecto, `boxshelf/android/relicario.jks`; no va al
repositorio).
