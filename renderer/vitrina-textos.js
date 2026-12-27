// relicario 4.5.0 — Descripciones cortas de los objetos de la Vitrina: una o dos frases con algo de su historia.
// Cada línea: nombres|texto. Los nombres van separados por comas, sin acentos ni artículos, y da igual el orden de las palabras.
// Detrás de @ va el juego (un trozo de su nombre), para lo que se llama igual en varios: «ring@sonic».
// Al revés que con los tamaños, aquí el nombre tiene que ser ese y no otro parecido: mejor sin texto que con el de otro objeto.
// Si junto al modelo hay un .txt con su nombre, manda ese (lo lee main.js y llega en «texto»).
import { norma, palabras } from './setup/tamanos.js';

const TEXTOS = `
# Zelda
majora mask, mascara majora|Una tribu antigua la usaba en sus rituales de embrujo. Skull Kid se la robó al vendedor de máscaras, y por eso la luna se cae sobre Termina.
ocarina of time, ocarina tiempo, ocarina@zelda|El tesoro de la familia real de Hyrule. Con su canción, Link vuelve al primer día cada vez que se le acaba el tiempo.
fairy ocarina, ocarina hadas|Se la regala Saria a Link cuando se marcha del bosque Kokiri. Es la primera que toca, antes de la del Tiempo.
hylian shield, escudo hyliano|El escudo de los caballeros de Hyrule, con la Trifuerza y el ave real. Aguanta las llamas que quemarían uno de madera.
master sword, espada maestra|La espada que rechaza el mal. Descansa clavada en su pedestal hasta que llega alguien digno de sacarla.
triforce, trifuerza|Tres triángulos que dejaron las diosas al crear Hyrule: poder, sabiduría y valor. Quien los junta puede pedir un deseo.
heart container, contenedor corazon|Lo sueltan los jefes al caer, y te da un corazón más de vida para siempre.
rupee, rupia, green rupee, rupia verde|La moneda de Hyrule. Sale de la hierba, de los jarrones y de casi todo lo que rompas por el camino.
bunny hood, capucha conejo|Dos orejas largas que tiemblan con el viento. En Termina, quien se la pone corre mucho más rápido.
fierce deity mask, mascara fiera deidad|La consigue quien regala todas las demás máscaras a los niños de la luna. Dicen que encierra un poder tan oscuro como el de Majora.
sheikah slate, tableta sheikah, piedra sheikah|Lo primero que coge Link al despertar tras cien años dormido. Hace de mapa, de catalejo, de cámara y hasta de imán.
hookshot, gancho@zelda|Se clava en la madera y tira de Link hasta el otro lado. Medio Templo del Agua se cruza a golpe de cadena.
treasure chest@zelda, cofre@zelda, cofre tesoro@zelda, chest@zelda|Link se asoma, la música sube y sube, y por fin lo levanta por encima de la cabeza. A veces, solo eran cinco rupias.
dark beast ganon, beast ganon, ganon beast, bestia ganon, ganon bestia|Ganondorf convertido en bestia dentro del castillo de Hyrule. Link lo frena transformado en lobo, con Midna agarrándolo en plena embestida.
midna|La princesa del Crepúsculo, encogida por un hechizo de Zant. Monta en el lobo como si fuera suyo, y su pelo es una mano que coge lo que haga falta.
link grandma, abuela link, grandma@wind waker|Le da a Link la ropa verde el día de su cumpleaños. Cuando vuelve a casa a verla, ella le prepara la mejor sopa del Gran Mar.
beedle, beedle figurine, terri|Vende cebo y bombas en una barca que aparece por todo el Gran Mar. Esta es su figura de la Galería Nintendo, sentado en calzones junto a la mochila.
helmaroc king, rey helmaroc|El pájaro que se lleva a la hermana de Link porque la confunde con otra. Debajo de la máscara no es tan duro: se la parte Link a martillazos.
zant mask, zant helmet, mascara zant, casco zant|El casco del rey usurpador del Crepúsculo. Con él puesto impone muchísimo; cuando por fin se lo quita, se le acaba la calma.
ooccoo, ucucu|Una ave con cara de persona que Link encuentra dentro de las mazmorras. Con ayuda de su hijo te saca fuera y te vuelve a dejar donde estabas.
yeta|Vive con Yeto en una mansión helada. Enferma desde que tiene un trozo de espejo, y él le prepara sopa mientras Link busca la llave del dormitorio.
paraglider, paravela|Se la da a Link el anciano de la Meseta de los Albores a cambio de visitar cuatro santuarios. Sin ella no hay forma de bajar de allí.
# Mario
power star, superestrella|El poder del castillo de Peach está en sus estrellas, y Bowser las ha escondido dentro de los cuadros. Hay 120.
mario cap, mario hat, gorra mario|Un cóndor y un mono se la intentan quitar a Mario. Sin ella, cada golpe le hace más daño.
super mushroom, superchampinon|Un bocado y Mario crece el doble. Está en el primer bloque de Super Mario Bros., y mucha gente intentó esquivarlo al verlo venir.
1 up mushroom, champinon 1 up, champinon verde|Una vida extra con forma de seta. Los más famosos están escondidos en bloques que no se ven.
fire flower, flor fuego|Con ella, Mario lanza bolas de fuego que van dando botes por el suelo. Lleva ahí desde el primer Super Mario Bros.
question block, bloque interrogacion, bloque sorpresa, item block|Un cabezazo desde abajo y sale una moneda, un champiñón o una flor. Desde 1985, nadie pasa por debajo sin darle.
blue shell, spiny shell, caparazon azul|Persigue al que va primero hasta que lo alcanza. Ha arruinado más últimas vueltas que ninguna otra cosa en Mario Kart.
green shell, caparazon verde|Va en línea recta y rebota en las paredes. Con buena puntería es letal; con mala, te vuelve a dar a ti.
red shell, caparazon rojo|El caparazón que busca al rival de delante. Una piel de plátano a tiempo lo para.
yoshi egg, huevo yoshi|Yoshi se come lo que pilla, lo convierte en huevo y lo lanza. Los de manchas verdes son los suyos.
bob omb|Una bomba con patas y una llave en la espalda. Se enfada, corre hacia ti y explota.
bullet bill, bill bala|Una bala de cañón con brazos y cara de pocos amigos. Va siempre recta, así que basta con agacharse a tiempo.
chain chomp, chomp cadenas|Muerde todo lo que se le acerca. Miyamoto lo sacó del perro de un vecino que le asustó de niño y que se quedó corto de cadena.
warp star, estrella remolque|El transporte de Kirby. Se sube encima, sale volando y aterriza de golpe en la siguiente fase.
maxim tomato, maxitomate|Un tomate con una M que le devuelve a Kirby toda la vida de un bocado.
poltergust 3000, poltergust, succionaentes 3000|El invento del profesor Fesor para cazar fantasmas. Luigi los deslumbra con la linterna, aspira y no suelta aunque lo arrastren por la mansión.
fludd, f l u d d, acuac, a c u a c|La mochila de agua del profesor Fesor. Mario la encuentra en el aeropuerto de Isla Delfino, y con ella limpia las pintadas de las que le culpan.
standard kart@mario kart, kart estandar@mario kart, standard kart, kart estandar|El kart de toda la vida, el que no destaca en nada y tampoco falla en nada. En Wii se lleva girando el mando como un volante.
dk barrel, barril dk|Dentro está tu compañero. Lo rompes, sale Diddy o Donkey y tienes un golpe más antes de volver a empezar.
pauline|La primera a la que Mario tuvo que rescatar, antes que a Peach, en 1981. Con los años acaba de alcaldesa, y cantando.
funky kong|Tiene avión, gafas de sol y ninguna prisa. En el primer Donkey Kong Country te lleva volando a las zonas por las que ya has pasado.
nabbit, caco gazapo|Entra en las casas de los Toads y sale con el saco lleno. Hay que correr detrás de él para recuperar lo robado.
honey queen, queen bee, reina abeja|Le pica todo y no llega a rascarse. Mario se disfraza de abeja, trepa por su pelaje y encuentra los trozos de estrella que la molestaban.
dino piranha, dino pirana|El primer jefe de Super Mario Galaxy, recién salido del huevo. Un golpe a la bola de su cola, y le rebota en la cabeza.
guppy@mario|Una orca con una cicatriz y muchos humos que se cree dueña del agua. A Mario lo reta a seguirla a nado por los aros.
tostarenan|Los vecinos del desierto de Tostarena, siempre con las maracas en la mano. Bowser les roba el anillo sagrado para su boda.
t rex model@mario|Un recuerdo para decorar la Odyssey. El de verdad duerme entre cascadas, y basta con lanzarle a Cappy para convertirse en él.
wedding poster, wedding announcement poster, cartel boda|Bowser anuncia por todas partes su boda con Peach. A ella no le ha preguntado nadie.
# Metroid, Star Fox, F-Zero, EarthBound
samus helmet, casco samus, samus hat|La visera por la que ves el mundo en Metroid Prime. Si hay un destello fuerte, se refleja la cara de Samus.
morph ball, morfosfera|Samus se hace una bola y rueda por huecos en los que no cabría. Es lo primero que recoge en el Metroid de 1986.
arwing|La nave del equipo Star Fox. Con un giro sobre sí misma desvía los disparos, como le repite Peppy a Fox.
blue falcon|El coche de Captain Falcon, con el número 7. No tiene ruedas: flota sobre la pista a más de mil kilómetros por hora.
s s dolphin, ss dolphin, dolphin@pikmin, nave olimar|La nave de Olimar choca con un meteorito y pierde treinta piezas. Tiene treinta días de aire para recuperarlas con sus Pikmin.
franklin badge, insignia franklin|Devuelve los rayos a quien los lanza. Paula se la da a Ness para que pueda plantarle cara a Carpainter.
metroid@metroid, metroid larva|Se pega a la cabeza y absorbe la vida. Con el frío se queda tieso, y aun así una cría salvó a Samus.
# Pokémon
poke ball, pokeball|Cabe en la mano, y dentro cabe un Pokémon entero. La roja y blanca es la más sencilla, con la que empieza todo entrenador.
master ball, masterball|Atrapa cualquier Pokémon a la primera, sin fallar nunca. Casi todo el mundo la guarda para algo mejor y acaba sin usarla.
pokedex|El profesor te la da para que la rellenes con todos los Pokémon que encuentres. Es la excusa para recorrer la región entera.
lugia|Duerme en el fondo del mar por prudencia: si bate las alas con ganas, levanta tormentas que duran cuarenta días.
# Final Fantasy y Kingdom Hearts
buster sword, espada mortal|Cloud la lleva a la espalda desde la primera misión. Antes fue de su amigo Zack, y por eso le pesa el doble.
masamune@final fantasy|La katana de Sefirot, más larga que él. Solo él sabe manejarla.
gunblade, sable pistola, revolver@final fantasy|Mitad sable, mitad revólver. No dispara: al apretar el gatillo justo cuando golpea, la hoja vibra y hace más daño.
materia@final fantasy|Energía del planeta hecha cristal. Se encaja en el arma o en la protección, y con ella cualquiera puede lanzar magia.
brotherhood@final fantasy, hermandad@final fantasy|Wakka la compró para su hermano Chappu, que se marchó sin ella y no volvió. Ahora la lleva Tidus.
tidus|Estrella del blitzbol en Zanarkand. Una noche, Sinh arrasa su ciudad y él aparece en Spira, donde le dicen que eso pasó hace mil años.
vivi, vivi ornitier|Un mago negro pequeñito que llega a Alexandria con una entrada falsa para el teatro. Luego descubre que hay muchos más como él.
regent cid, regente cid, cid fabool|El regente de Lindblum, que construye aeronaves. Su mujer, Hilda, lo pilló tonteando con otra, lo convirtió en bicho y se llevó la mejor.
regent cid frog, cid frog, regente cid rana, cid rana|Zidane y los demás le preparan una poción para que deje de ser un bicho. Funciona a medias: ahora es una rana, y conserva el bigote.
tonberry king, king tonberry, rey tomberi, rey tonberry|Aparece en las ruinas de Centra cuando has tumbado a unos veinte tomberis. Si le ganas, el pequeño Tomberi se une a ti.
slime@dragon quest, limo@dragon quest, slime, limo|El primer enemigo de Dragon Quest y su cara más famosa. Akira Toriyama partió de un pegote de baba y le salió una gota con sonrisa.
kingdom key, keyblade, llave reino, llave espada|La primera llave espada de Sora. Le llega la noche en que los sincorazón se tragan su isla, y con ella puede cerrar los mundos para protegerlos.
# Souls y Bloodborne
moonlight greatsword@dark souls, gran espada luz luna@dark souls, gran espada luz lunar@dark souls|Sale de la cola de Seath, el dragón sin escamas. Solo la consigue quien se la corta en plena pelea.
catarina helm, yelmo catarina|El yelmo de los caballeros de Catarina, redondo como una cebolla. El más querido es Siegmeyer, que siempre está pensando cómo seguir.
smough hammer, martillo smough|El arma del verdugo de Anor Londo. Se cuenta que molía los huesos de sus víctimas y se los echaba a la comida.
great grey wolf sif, sif, gran lobo gris sif|El lobo que guarda la tumba de Artorias, con la espada de su amo entre los dientes. Cuando le queda poca vida, empieza a cojear.
primordial serpent, serpiente primordial|Frampt y Kaathe aconsejan al no muerto elegido, pero cada uno quiere un final distinto para la Llama. Y ninguno te lo cuenta todo.
human effigy, efigie humana|En Drangleic, cada muerte te va volviendo hueco. Mirar esta figura te recuerda quién eras y te devuelve la forma humana.
estus flask, frasco estus, estus|El tesoro de los no muertos: un trago cura, y se rellena en cada hoguera. El primero te lo da Oscar, el caballero de Astora.
bonfire, hoguera|El único sitio donde descansar en Lordran. Te cura y te rellena el Estus, pero también devuelve a casi todos los enemigos.
messenger lamp, messenger lamp@bloodborne, farol mensajero, farol mensajeros|Los mensajeros se asoman a su luz desde el suelo. Al encenderlo puedes volver al Sueño del Cazador, el único sitio tranquilo de Bloodborne.
hunter axe, hacha cazador|Una de las tres primeras armas entre las que eliges en Bloodborne. Con un gesto se le alarga el mango, y entonces barre todo lo que tienes alrededor.
saw cleaver, cuchilla dentada, sierra cuchilla|La sierra con la que empiezan muchos cazadores en Yharnam. Plegada es una sierra rápida; abierta, una cuchilla que llega mucho más lejos.
asylum demon, demonio refugio|Te cae encima cuando solo tienes una espada rota. La primera vez, lo más sensato es buscar la puerta y correr.
ornstein, dragonslayer ornstein|El capitán de los caballeros de Gwyn, guardián de la catedral de Anor Londo. Si su compañero cae antes, se queda con su fuerza y crece.
smough, executioner smough|El verdugo de Anor Londo. Quería ser caballero de Gwyn, pero era tan cruel que nunca lo admitieron. Pelea junto a Ornstein, y se turnan para no dejarte respirar.
aava, aava king pet|El tigre que guarda el camino a la gran catedral de Eleum Loyce. Sin el Ojo de la sacerdotisa, no se le ve venir.
# Metal Gear
patriot@metal gear, patriot|El arma de The Boss, que la dispara con una sola mano. No se le acaban las balas: Snake dice que es porque el cargador tiene por dentro forma de infinito.
metal gear rex, rex@metal gear|Un tanque con patas capaz de lanzar una cabeza nuclear desde casi cualquier sitio. Otacon lo diseñó convencido de que era para defenderse.
metal gear ray, ray@metal gear|Lo construyeron para cazar a los demás Metal Gear. Nada, salta fuera del agua y se mueve casi como un animal.
cardboard box, cardboard box@metal gear, caja carton, caja@metal gear, box@metal gear|El mejor escondite de Snake. Mientras no te muevas delante de un guardia, solo eres una caja.
# Ace Attorney y Layton
attorney badge, insignia abogado|La prueba de que Phoenix es abogado. Se la enseña a todo el que se cruza, y casi nadie se queda impresionado.
golden layton, layton oro, layton dorado|El profesor, convertido en estatua de oro en mitad de la historia. A Phoenix le toca defender a Maya, acusada de lanzar el hechizo.
layton hat, professor layton hat, sombrero layton, top hat@layton, chistera layton|El profesor no se lo quita delante de nadie, porque un caballero no debe hacerlo. Es un regalo de alguien a quien quiso mucho.
# Sonic, Crash, PlayStation
ring@sonic, gold ring@sonic, anillo@sonic|Con un solo anillo encima, Sonic aguanta el golpe. Se le caen todos, y toca correr a recogerlos antes de que desaparezcan.
chaos emerald, esmeralda caos|Hay siete. Con todas juntas, Sonic se vuelve dorado, no hay quien lo toque y va perdiendo anillos a cada segundo.
aku aku, aku aku mask, mascara aku aku|La máscara que protege a Crash. Cada una aguanta un golpe, y con tres seguidas te vuelves invencible un rato.
wumpa fruit, fruta wumpa|Crash no sabe pasar de largo sin comérselas. Cada cien, una vida.
crate@crash, caja@crash, wooden crate@crash, caja crash|Dentro hay fruta, vidas o una máscara. Rómpelas todas y el nivel te da una gema; déjate una y toca repetirlo.
blades of chaos, espadas caos|Van encadenadas a los brazos de Kratos. Se las dio Ares a cambio de su alma, y le recuerdan lo que hizo con ellas.
leviathan axe, hacha leviatan|La forjaron Brok y Sindri, y fue de Faye antes que de Kratos. La lanzas, congela lo que toca y vuelve a la mano.
ratchet ship, nave ratchet|Ratchet la montó él solo en Veldin, pero le faltaba el arranque. Se lo pone Clank, y así empieza el viaje de los dos.
punk backpack, ellie backpack, ellie punk backpack, mochila ellie, mochila punk ellie|La mochila vaquera de Ellie, con sus parches y sus chapas. Cruza medio Estados Unidos a su espalda, llena de cómics y de chistes malos.
feisar@wipeout, feisar|La nave del equipo europeo. No es la más rápida de la liga, pero gira como ninguna, y casi todo el mundo aprende a correr con ella.
katamari|El Rey de Todo el Cosmos rompió las estrellas una noche de fiesta. Su hijo, de cinco centímetros, tiene que rehacerlas rodando esta bola, que lo pega todo.
# Resident Evil
green herb, hierba verde|Una maceta que cura. Mezclada con la roja cura del todo, y nadie en Raccoon City se pregunta por qué crecen por los pasillos.
typewriter@resident evil, maquina escribir@resident evil|Aquí se guarda la partida, si te queda cinta de tinta. Oír la música de esta sala es respirar tranquilo.
item box@resident evil, item box, baul@resident evil|Lo que guardas en un baúl aparece en todos los demás. Nadie ha explicado nunca cómo, y casi mejor no preguntar.
great knife, gran cuchillo, cuchillo pyramid head|Pyramid Head lo lleva a rastras, así que lo oyes antes de verlo. Es tan pesado que, cuando James lo coge, casi no puede con él.
plasma cutter, cortadora plasma|Una herramienta de mina en manos de un ingeniero. Isaac descubre pronto que con los necromorfos hay que apuntar a los brazos y a las piernas.
rebellion@devil may cry, rebellion, rebelion|La espada que Sparda le dejó a Dante. A su hermano Vergil le tocó otra, la Yamato, y las dos acaban cruzándose.
pyramid head, cabeza piramide|Arrastra un cuchillo enorme por los pasillos de Silent Hill. No está ahí por casualidad: James lo necesitaba para que alguien lo castigara.
# Valve, Halo, Gears y compañía
companion cube, weighted companion cube, cubo compania|Un cubo con corazones que te acompaña en una sola sala de pruebas. Al final, GLaDOS te obliga a tirarlo al incinerador.
portal gun, aperture science handheld portal device, pistola portales|Abre una puerta naranja y otra azul, y lo que entra por una sale por la otra. Con la misma velocidad con la que entró.
sentry turret@portal, portal turret, turret@portal, torreta@portal, sentry turret@orange, turret@orange, torreta@orange|Pregunta con voz dulce si sigues ahí, y en cuanto te ve, dispara. Si la tumbas, te dice que no te guarda rencor.
cake@portal, tarta@portal, portal cake, cake@orange, tarta@orange|El premio que GLaDOS te promete al acabar las pruebas. Alguien que pasó por allí antes que tú dejó escrito en la pared que es mentira.
crowbar@half life, palanca@half life|Lo primero que coge Gordon Freeman tras el desastre de Black Mesa. Abre cajas, rompe cristales y calla cangrejos.
gravity gun, pistola gravedad|Coge lo que haya cerca y lo lanza. En Ravenholm, con sierras y bidones, casi no hace falta otra cosa.
master chief helmet, casco jefe maestro|Nunca se lo quita delante de ti. En la primera entrega, lo hace justo cuando la cámara se aparta.
energy sword@halo, espada energia@halo|El arma de los élites, dos hojas de plasma. De cerca basta un tajo, así que mejor no doblar esa esquina.
big daddy helmet@bioshock, big daddy@bioshock, big daddy|Un hombre dentro de una escafandra que ya no se puede quitar. No ataca a nadie, hasta que alguien toca a su Little Sister.
pip boy, pip boy 3000|El ordenador de muñeca de los refugios. Lleva el mapa, el inventario, la radio y una luz verde que se agradece a oscuras.
radaway, rad away|Una bolsa de suero que te limpia la radiación de la sangre. En el Yermo hace falta a menudo, porque hasta el agua te la vuelve a meter.
fat man@fallout, fat man|Una catapulta de hombro que lanza bombas atómicas de bolsillo. Conviene estar lejos cuando cae, también si la has lanzado tú.
nuka cola|El refresco favorito de antes de las bombas. En el Yermo se bebe todavía, y sus chapas se usan como dinero.
elder scroll@skyrim, elder scroll@elder scrolls|Nadie sabe quién escribió estos pergaminos. Cuentan el pasado y el futuro, y leerlos puede dejarte sin vista.
frostmourne, agonia escarcha|La espada maldita que Arthas coge para salvar a su pueblo. Le roba el alma, y con ella acaba matando a su padre.
hidden blade, hoja oculta|Sale de la muñeca sin hacer ruido. En los tiempos de Altaïr, llevarla costaba el dedo anular.
soul reaver|La espada que devora almas. Kain la rompe contra Raziel, y el espíritu que llevaba dentro se queda unido a su brazo.
# Clásicos e indies
tetromino, tetris block|Cuatro cuadrados y siete formas distintas. Pajitnov las programó en Moscú en 1984, y desde entonces todos esperamos la larga.
pac man, pacman|Come puntos y huye de cuatro fantasmas. Toru Iwatani contaba que la idea le vino al ver una pizza sin un trozo.
diamond sword@minecraft, espada diamante@minecraft|Dos diamantes y un palo. Lo difícil es bajar a buscarlos y volver a casa sin caerte en la lava.
nail@hollow knight, aguijon@hollow knight|El aguijón del pequeño caballero, viejo y mellado. El herrero de la Ciudad de Lágrimas lo va dejando como nuevo a cambio de mineral pálido.
shovel blade, pala@shovel knight|Vale para cavar, para pelear y para ir rebotando de enemigo en enemigo. Al caballero de la pala no le hace falta espada.
ori|Un espíritu de luz que cayó del Árbol del Espíritu siendo una hoja. Lo crio Naru, y ahora busca a su amiga Ku en las tierras de Niwen.
moki|Los vecinos pequeños de Niwen, con más cola que cuerpo. Casi todos tienen un encargo para Ori.
dr kawashima, kawashima|Una cabeza sonriente que te pone sumas y te dice la edad de tu cerebro. El doctor existe de verdad, y es neurocientífico.
spyro|Un dragón morado, pequeño y muy seguro de sí mismo. Aquí Ripto le ha desperdigado las libélulas, y toca ir cazándolas con burbujas.
monado|La espada de luz que solo unos pocos pueden empuñar. A Shulk le enseña trozos del futuro, y él se empeña en cambiarlos.
`;
// Palabras del nombre del archivo que no cambian de qué objeto se trata.
const DA_IGUAL = new Set('3d model modelo hd low poly lowpoly remake remaster fan art fanart game juego videogame prop replica cloud squall sephiroth sefirot kratos samus isaac dante sora snake phoenix wright'.split(' '));
let L = null;
const lee = () => TEXTOS.trim().split('\n').filter((l) => l[0] !== '#').flatMap((l) => {
  const i = l.indexOf('|'), t = l.slice(i + 1).trim();
  return l.slice(0, i).split(',').map((x) => { const [n, j] = x.trim().split('@'); return { w: [...new Set(palabras(n))], j: j || '', t }; });
}).sort((a, b) => b.w.length - a.w.length || b.j.length - a.j.length);
// El texto de un modelo, o '' si no se conoce.
export function descripcion(nombre, juego) {
  L = L || lee();
  const t = [...new Set(palabras(nombre))], j = norma(juego), dj = new Set(palabras(juego));
  const q = L.find((x) => (!x.j || j.includes(x.j)) && x.w.every((p) => t.includes(p)) && t.every((p) => x.w.includes(p) || DA_IGUAL.has(p) || dj.has(p)));
  return q ? q.t : '';
}
// Modelos sin « - Juego» en el nombre (renombrarlos los volvería a bloquear): el juego de los que solo pueden ser de uno.
const JUEGO = { tidus: 'Final Fantasy X' };
export const juegoDe = (nombre) => JUEGO[norma(nombre)] || '';
