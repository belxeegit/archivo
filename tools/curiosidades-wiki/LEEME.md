# Curiosidades de Wikipedia (2.7.0)

Genera `renderer/curiosidades/wikipedia.js` a partir del volcado de Wikipedia en español (no hace falta la API, que
limita mucho desde la nube).

1. Bajar de dumps.wikimedia.org/eswiki/latest/: `eswiki-latest-pages-articles-multistream.xml.bz2` (5,5 GB),
   su `-index.txt.bz2` y `eswiki-latest-langlinks.sql.gz`.
2. `python3 ll.py langlinks.sql.gz en.json` (título en inglés de cada artículo, para casar con el catálogo).
3. `proc.py DUMP INDEX desde hasta salida.jsonl` en 4 trozos a la vez: guarda las redirecciones y el texto de cada
   artículo con categoría «Videojuegos para <consola>».
4. `run_extract.py`: saca las frases candidatas de cada artículo (extract.py: apartados de desarrollo, ventas,
   legado, curiosidades…; puntúa señales como «originalmente», «se canceló», «Guinness», «huevo de pascua»; descarta
   frases que dependen de la anterior, notas de la prensa y fechas de lanzamiento).
5. `elegir.py`: hasta 6 por juego (máx. 2 por apartado, 1 de ventas), casa con los títulos de los catálogos y la
   biblioteca, y `emit.py` escribe el archivo. Las rutas están puestas a /home/user/cu: cámbialas si hace falta.
