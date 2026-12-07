# relicario escáner (Android)

Desde la 1.1, la app del móvil **solo es el escáner de carátulas**: le haces una foto a la caja de un juego y la ficha
se abre en relicario en el PC. El reconocimiento lo hace el PC (`escaner.js` y `huella.js`); el móvil solo hace la foto.
Nada de esta carpeta cambia la versión de Windows.

Desde la 1.5 tiene además una **copia ligera** del archivo: eliges consolas, el PC las prepara (`copia.js` en la raíz) y
el móvil se las baja. Con ella ves la ficha (Info, Arte, Creadores, Curiosidades, Saga) y reconoce cajas él solo, sin
PC y sin internet. Manuales, música y vídeos se quedan en el PC.

## Cómo está hecha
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
