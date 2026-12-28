// relicario 4.2.0 — Lo que mide de verdad cada objeto y cada personaje, para que los modelos de la Vitrina salgan a su tamaño en «Tu setup».
// Cada línea: centímetros|clase|nombres. «~» delante de la medida: no hay una oficial y es aproximada.
// Clases: p personaje (se mide de alto) · o objeto · a arma (si es larga, a la pared) · e escudo o máscara (a la pared) · c algo muy
// grande (siempre en réplica). Detrás de @ va el juego, para los nombres que valen para varias cosas («ring@sonic»).
// Los nombres van sin acentos ni artículos y da igual el orden de las palabras: «Casco de Samus» encuentra «casco samus».
// Las alturas de los Pokémon son las de la Pokédex (en decímetros; «_» delante: es de largo, no de alto), vía pokeapi.co.
// Los de Funky Kong, Ornstein, la guardia gerudo y Guru-Guru cuentan hasta el brazo, la lanza o la bocina que llevan en alto en su modelo.
const TABLA = `
# Zelda
105|a|master sword|espada maestra
~55|e|hylian shield|escudo hyliano|escudo hylian
~55|e|mirror shield|escudo espejo
63|e|majora mask|mascara majora
~24|e|deku mask|goron mask|zora mask|bunny hood|mascara deku|mascara goron|mascara zora|capucha conejo|keaton mask|mascara keaton
~45|e|fierce deity mask|mascara fiera deidad
~22|o|ocarina
~22|o|heart container|contenedor corazon|heart piece|pieza corazon
~5|o|rupee|rupia
~30|e|triforce|trifuerza
~160|a|biggoron sword|espada biggoron|giant knife
~70|a|kokiri sword|espada kokiri
~30|o|cucco|cuco@zelda|cojiro
~40|o|bomb chu|bombchu
~15|o|navi|fairy bottle|hada botella|fairy@zelda|hada@zelda
~100|a|bow light|hero bow|arco heroe|fairy bow
~40|o|sheikah slate|tableta sheikah@zelda|piedra sheikah
~240|o|epona
~170|p|link@zelda|link|dark link|link oscuro
~130|p|young link|toon link|link nino|link joven
~170|p|zelda|princess zelda|princesa zelda|sheik|impa
~230|p|ganondorf|ganon
~77|p|midna
~80|p|skull kid|tingle
~100|p|korok|kolog|deku scrub
~600|c|king red lions|mascaron rojo
~600|c|dark beast ganon|beast ganon|ganon beast|bestia ganon|ganon bestia
~50|o|zant mask|zant helmet|mascara zant|casco zant
~45|p|ooccoo|ucucu
~170|p|yeta
~200|e|paraglider|paravela
~110|p|link grandma|abuela link
~110|p|beedle|terri
~1200|c|helmaroc king|helmaroc|rey helmaroc
~265|p|gerudo guard|guardia gerudo
~350|c|king zora|rey zora
~1500|c|lord jabu jabu|jabu jabu|senor jabu jabu
~115|p|mido@zelda
~130|p|malon@zelda|young zelda|zelda nina
~185|p|guru guru
~170|p|honey darling
~450|c|queen gohma|gohma@zelda|reina gohma
~15|o|kokiri emerald|esmeralda kokiri
~250|p|bucha@zelda|bucha
~60|p|makar
~300|c|twilit bloat|bloat@zelda
~50|o|clawshot|clawshots
~115|p|beth@zelda
~163|p|ilia@zelda
~180|p|rusl
~195|p|princess midna|princesa midna
~105|p|wolf link|link wolf|link lobo
~260|p|darbus
# Mario
155|p|mario|dr mario
175|p|luigi
185|p|peach|princess peach|princesa peach
180|p|daisy|princess daisy
168|p|rosalina|estela@mario|rosalina luma
262|p|bowser
132|p|bowser jr|bowsy
175|p|yoshi
104|p|toad|toadette|captain toad
170|p|wario
216|p|waluigi
~190|p|donkey kong
~120|p|diddy kong|dixie kong
~230|p|funky kong
~180|p|pauline
~110|p|nabbit|caco gazapo
~600|c|honey queen|queen bee|reina abeja
~250|p|whomp|whomp@mario
~60|o|mario head|cabeza mario
~3000|c|blade@super mario rpg
~250|o|enguarde
~150|p|ancient minister|anciano ministro
~500|c|dino piranha|dino pirana
~500|c|guppy@mario
~150|p|tostarenan
~60|o|t rex model|t rex@mario
~150|e|wedding poster|wedding announcement poster|cartel boda
~90|p|goomba|koopa troopa|koopa@mario|shy guy|boo@mario|bob omb|buzzy beetle|hammer bro
~100|p|chain chomp|chomp cadenas
~45|o|question block|bloque interrogacion|bloque sorpresa|item block|brick block@mario
~40|o|super mushroom|superchampinon|mushroom@mario|1 up mushroom|champinon@mario|seta@mario|poison mushroom
~40|o|fire flower|flor fuego|ice flower|flor hielo
~45|o|power star|superestrella|super star|star@mario|estrella@mario|shine sprite|power moon|luna@mario|grand star
~40|o|blue shell|spiny shell|red shell|green shell|koopa shell|caparazon azul|caparazon rojo|caparazon verde|caparazon|shell@mario|concha azul@mario|concha roja@mario|concha verde@mario
~20|o|coin@mario|moneda@mario
~200|c|warp pipe|tuberia@mario|pipe@mario
~200|c|bullet bill|bill bala|banzai bill
~200|c|kart@mario|standard kart|pipe frame
~30|o|mario cap|mario hat|gorra mario|gorra luigi|luigi cap|cappy
~25|o|yoshi egg|huevo yoshi
~30|o|dk barrel
~60|o|poltergust
~70|o|fludd|f l u d d|acuac|a c u a c
~20|o|banana@donkey|platano@donkey|banana@kong
~90|c|barrel@donkey|barril@donkey
# Kirby
20|p|kirby|waddle dee|waddle doo
~25|p|meta knight|bandana waddle dee|gooey
~45|p|king dedede|rey dedede
~45|o|warp star|estrella remolque|estrella warp
~25|a|star rod|cetro estelar
~8|o|maxim tomato|maxitomate
# Metroid, Star Fox, F-Zero, Pikmin
190|p|samus|samus aran|dark samus|zero suit samus
49|o|samus helmet|casco samus
~60|p|metroid@metroid|metroid larva
~400|c|ridley|kraid|mother brain
~65|o|samus arm cannon|arm cannon|canon brazo
~100|o|morph ball|morfosfera
~5000|c|gunship@metroid|samus ship|nave samus
~1200|c|arwing
~900|c|landmaster
~180|p|fox mccloud|falco|falco lombardi|wolf donnell|fox@star
~490|c|blue falcon
~188|p|captain falcon
1.9|p|olimar|captain olimar|capitan olimar|louie@pikmin
2.9|p|pikmin|red pikmin|blue pikmin|yellow pikmin|purple pikmin|white pikmin|pikmin rojo|pikmin azul|pikmin amarillo
~7|o|dolphin@pikmin|s s dolphin|ss dolphin|hocotate ship|nave olimar
9|p|bulborb|bulbo@pikmin
# Pokémon: objetos
7.5|o|poke ball|pokeball|great ball|ultra ball|master ball|premier ball|luxury ball|quick ball|cherish ball|heal ball|dusk ball|friend ball|superball@pok|ultraball@pok|masterball|honor ball|safari ball
~14|o|pokedex
~5|o|gym badge|medalla@pok|badge@pok
~15|o|rare candy|caramelo raro|potion@pok|pocion@pok|master potion
~25|o|pokemon egg|huevo pokemon|egg@pok|huevo@pok
~170|p|ash|ash ketchum|cynthia|cintia|pokemon trainer|entrenador pokemon|team rocket
# Final Fantasy
~180|a|buster sword|espada mortal|fusion swords|espada fusion
~220|a|masamune
129|a|gunblade|sable pistola|revolver@final fantasy|lionheart|lion heart
~125|a|brotherhood|hermandad|caladbolg
~150|a|ultima weapon|arma artema|ultima blade
~160|a|save the queen|excalibur|ragnarok@final
~12|o|materia
~60|o|save crystal|cristal guardado|crystal@final|cristal@final
~30|p|moogle|moguri|mog
~220|p|chocobo
~60|p|tonberry|cactuar|cactilio
173|p|cloud|cloud strife
185|p|sephiroth|sefirot
167|p|tifa|tifa lockhart
163|p|aerith|aeris
197|p|barret
184|p|vincent valentine|vincent
160|p|yuffie
178|p|cid highwind
100|p|cait sith
120|p|red xiii|nanaki
~185|p|zack fair|zack@final
175|p|squall|squall leonhart|leon@kingdom
163|p|rinoa
173|p|zidane|yitan
121|p|vivi|vivi ornitier
~150|p|regent cid|regente cid|cid fabool
~50|p|regent cid frog|cid frog|regente cid rana|cid rana
~400|c|tonberry king|king tonberry|rey tomberi|rey tonberry
164|p|garnet|dagger@final
190|p|steiner
187|p|freya crescent|freya@final
175|p|tidus
161|p|yuna
183|p|auron
167|p|lulu@final|lulu
188|p|wakka
157|p|rikku
204|p|kimahri
171|p|lightning@final
176|p|noctis
160|p|terra branford|terra@final
167|p|kefka
~4000|c|airship|highwind|aeronave|fahrenheit@final
~1000|c|bahamut
~400|c|griever
~1200|c|tiamat@final
~350|c|tri point
~800|c|ultima weapon@final fantasy viii|arma artema@final fantasy viii
~250|c|armadodo
~600|c|behemoth@final|begimo@final
~150|c|bomb@final|bomba@final
~300|c|cockatrice@final
~450|c|iron giant@final|gigante hierro@final
~400|c|odin@final
~280|p|yojimbo
~600|c|anima@final
~350|c|ixion@final
~1000|c|shoopuf
# Kingdom Hearts
95|a|kingdom key|keyblade|llave espada|llave reino|oathkeeper|oblivion@kingdom|llavero
160|p|sora|kairi|roxas|ventus|aqua@kingdom|xion
~175|p|riku|axel@kingdom|terra@kingdom
~100|p|heartless|shadow heartless|mickey|king mickey|donald
~20|o|star shard|wayfinder|paopu|sea salt ice cream|helado sal marina
# Dragon Quest, Chrono, NieR, Persona, Xenoblade…
~40|p|slime|limo|metal slime|limo metalico|king slime
~110|a|erdrick sword|espada erdrick|zenithian sword|sword light@dragon quest
~170|p|crono|magus|lucca|marle|ayla
~120|p|frog@chrono|rana@chrono
~120|a|masamune@chrono
168|p|2b|a2
160|p|9s
145|p|emil
172|p|kaine
75|o|pod 042|pod 153|pod@nier
~120|a|virtuous contract|contrato virtuoso|virtuous treaty
175|p|joker@persona|ren amamiya|akira kurusu
60|p|morgana
~45|p|morgana cat|morgana gato
~250|c|arsene@persona
~600|c|necronomicon@persona
170|p|ryuji|makoto yuki
165|p|ann takamaki|makoto niijima
152|p|futaba
180|p|yu narukami
130|p|teddie
163|p|aigis
~60|p|jack frost
~25|e|joker mask|mascara joker|phantom thief mask
~140|a|monado
171|p|shulk
160|p|fiora|pyra|mythra|rex@xenoblade
190|p|reyn
~100|a|falchion@fire|falchion|ragnell|aymr|sword creator
~178|p|marth|ike|chrom|byleth|lucina|roy@fire
~100|p|ness|lucas@mother|lucas@earthbound|paula|poo@earthbound|jeff@earthbound
~90|a|ness bat|bate ness|bate beisbol|baseball bat|bate|lucille
# Souls
~120|c|bonfire|hoguera|coiled sword
~20|o|estus|estus flask|frasco estus|ashen estus
~10|o|humanity|humanidad|ember@souls|sunlight medal|medalla sol
~35|o|messenger lamp|farol mensajero|hunter lamp|lampara mensajero|lamp@bloodborne|farol@bloodborne|lampara@bloodborne
~120|a|hunter axe|hacha cazador
~85|a|saw cleaver|cuchilla dentada|sierra cuchilla|saw spear
~180|a|ludwig holy blade|kirkhammer
~185|a|moonlight greatsword|moonlight sword
~200|a|greatsword|espadon|zweihander|claymore|moonlight
~30|a|blood vial|vial sangre
~20|p|messengers|mensajeros@bloodborne
~45|a|hunter pistol|pistola cazador
~60|e|grass crest shield|sunlight shield|escudo solaire
~185|p|solaire|siegmeyer|siegward|hunter@bloodborne|cazador@bloodborne|lady maria|tarnished|sinluz|chosen undead|melina|patches|ashen one|fire keeper|guardiana fuego
~150|p|ranni|plain doll|muneca@bloodborne
~378|c|great grey wolf sif|sif|gran lobo gris sif
~630|c|primordial serpent|frampt|kaathe|serpiente primordial
~10|o|human effigy|efigie humana
~203|a|smough hammer|martillo smough
~45|o|catarina helm|catarina helmet|casco catarina
~250|p|malenia|artorias|black knight@souls|gwyn|radagon|margit
~455|p|ornstein|dragonslayer ornstein
~490|p|smough|executioner smough
~1000|c|aava|aava king pet
~600|c|radahn|asylum demon|nito
~100|p|pot boy|alexander@elden|warrior jar|hombre tarro
~100|a|kusabimaru|mortal blade
~175|p|sekiro|wolf@sekiro
# Resident Evil
38|o|typewriter|maquina escribir
~25|o|green herb|red herb|blue herb|hierba verde|hierba roja|hierba azul|herb@resident|hierba@resident
~90|c|item box|baul|baul objetos|item chest
~12|o|ink ribbon|cinta tinta
~14|o|first aid spray|spray primeros auxilios|spray@resident
~22|o|samurai edge|silver ghost|matilda
~30|a|leon knife|combat knife|cuchillo combate
~6|o|police badge@resident|rpd badge|medallion@resident|medallon@resident
~8|o|umbrella sample|t virus|g virus|virus sample
180|p|leon|leon s kennedy|leon kennedy|ethan winters
169|p|claire|claire redfield
170|p|jill|jill valentine|ada|ada wong
181|p|chris|chris redfield
183|p|wesker|albert wesker
161|p|rebecca|rebecca chambers
186|p|barry burton
180|p|carlos oliveira|hunk
167|p|ashley graham|ashley@resident
~155|p|ashley robbins|ashley mizuki robbins
~220|p|mr x|tyrant|nemesis
290|p|lady dimitrescu|dimitrescu|alcina
~180|p|merchant@resident|buhonero|licker
# Silent Hill, Dead Space, terror
~180|a|great knife|cuchillo pyramid head|pyramid head knife|cuchillo gigante
~210|p|pyramid head|red pyramid thing|cabeza piramide
~175|p|james sunderland|harry mason|bubble head nurse|enfermera@silent|nurse@silent
~167|p|heather|heather mason|maria@silent
~70|p|robbie rabbit|robbie conejo
~14|o|silent hill radio|radio@silent
43|o|plasma cutter|cortadora plasma
185|p|isaac clarke|isaac@dead space
~30|o|marker@dead space|efigie@dead space
~20|o|camera obscura|camara oscura
~190|p|freddy fazbear|freddy@freddy|bonnie@freddy|chica@freddy|foxy@freddy
# Misterio
~30|o|dr kawashima|kawashima
1.5|o|attorney badge|insignia abogado|insignia fiscal|prosecutor badge
~10|o|magatama
176|p|phoenix wright|phoenix|ryunosuke
178|p|edgeworth|miles edgeworth
154|p|maya fey|maya@attorney|ema skye
165|p|apollo justice
162|p|franziska|athena cykes
182|p|gumshoe
168|p|mia fey
125|p|pearl fey
~30|o|layton hat|sombrero layton|chistera layton|top hat|sombrero copa|chistera
~178|p|layton|hershel layton|profesor layton|professor layton
~130|p|luke triton|luke@layton
~600|c|laytonmobile|laytonmovil
~65|p|monokuma
# Metal Gear
~90|o|cardboard box|caja carton|caja metal gear|box@metal gear|caja@metal gear
178|p|solid snake|snake@metal gear|raiden@metal gear|the boss|iroquois plissken
180|p|big boss|naked snake|venom snake|punished snake
182|p|ocelot|revolver ocelot
183|p|liquid snake
179|p|gray fox|cyborg ninja
176|p|sniper wolf
175|p|meryl
177|p|otacon
190|p|psycho mantis
210|p|vulcan raven
1500|c|metal gear rex|rex@metal gear|metal gear
~1800|c|metal gear ray|metal gear zeke
2400|c|sahelanthropus
~45|o|codec|metal gear mk ii
~160|a|high frequency blade|hf blade
~53|a|patriot|patriot@metal gear
# Acción
94|a|leviathan axe|hacha leviatan|leviatan
~95|a|blade chaos|espada caos|blades chaos|espadas caos
~70|e|guardian shield@god|escudo guardian
~195|p|kratos
162|p|atreus
188|p|freya@god
234|p|thor
~30|o|mimir
~50|a|mjolnir@god|mjolnir
136|a|rebellion|rebelion@devil|rebelion|devil sword dante
~150|a|yamato
~135|a|red queen
~22|a|ebony|ivory|ebony ivory
190|p|dante|vergil
~180|p|nero@devil
~220|p|bayonetta
~150|p|wander
183|o|agro
118|p|mono@colossus
150|p|yorda
~150|p|ico@ico
580|o|trico
1780|c|valus
2670|c|gaius
4910|c|malus
~2000|c|colossus|coloso@colossus|phalanx
70|a|ancient sword@colossus|espada antigua@colossus|wander sword|espada wander
173|p|lara croft|lara
~185|p|nathan drake|nate@uncharted
~4|o|drake ring|anillo drake
~22|o|uncharted compass|idol|idolo
182|p|joel@last of us|joel miller
160|p|ellie
~45|o|punk backpack|ellie backpack|mochila ellie|backpack@last of us|mochila@last of us
~180|p|clicker|chasqueador
~185|p|geralt|arthur morgan|john marston|ezio|altair|jin sakai|adam jensen
168|p|aloy
~110|a|silver sword@witcher|steel sword@witcher|witcher silver sword|witcher sword
~8|o|witcher medallion|wolf medallion|medallon lobo|medallon@witcher
~35|a|hidden blade|hoja oculta
~25|o|apple eden|manzana eden|fruto eden
~100|a|sakai katana
# Halo, Half-Life, Portal, Fallout…
208|p|master chief|jefe maestro|john 117
~32|o|master chief helmet|casco jefe maestro|chief helmet|spartan helmet|casco spartan
239|p|arbiter|inquisidor
~150|p|grunt@halo|cortana
~125|a|energy sword|espada energia|espada plasma
~66|o|ma5b|ma40|assault rifle@halo|needler
14.6|o|plasma grenade
600|c|warthog
188|p|gordon freeman|gordon
~60|a|crowbar|palanca
~60|o|headcrab|cangrejo cabeza
~95|o|gravity gun|pistola gravedad
~70|o|companion cube|cubo compania|weighted cube|storage cube|weighted storage cube|aperture cube
~70|o|portal gun|pistola portal|handheld portal device
~45|o|wheatley
~100|o|portal turret|sentry turret@portal|torreta@portal|turret@portal|sentry turret@orange|torreta@orange|turret@orange
~30|o|portal cake|cake@portal|tarta@portal|cake@orange|tarta@orange
15|o|pip boy|pipboy
~20|o|nuka cola
~28|o|radaway|rad away
~120|a|fat man@fallout|fat man
~4|o|bottle cap|chapa@fallout
~25|o|vault boy|bobblehead|muneco vault boy
~220|p|power armor|servoarmadura|t 51|t 60
~300|p|big daddy
~120|p|little sister
~20|o|adam syringe|plasmid|plasmido|eve hypo
168|p|elizabeth@bioshock
~185|p|commander shepard|shepard|garrus
17000|c|normandy|normandia
172|p|tali
198|p|legion@mass
185|p|marcus fenix
~100|o|lancer
~185|p|doom slayer|doomguy
~35|o|doom slayer helmet|casco doom slayer
~150|c|cacodemon
~100|o|bfg|super shotgun
~25|o|red skull key|medkit
~160|p|tracer|d va
~100|o|minecraft block|grass block|bloque hierba|bloque minecraft|minecraft tnt|tnt@minecraft|crafting table|mesa trabajo@minecraft|furnace@minecraft|horno@minecraft|chest@minecraft|cofre@minecraft
~100|a|diamond sword|espada diamante|diamond pickaxe|pico diamante|pickaxe|minecraft sword
180|p|steve@minecraft|steve|alex@minecraft
~170|p|creeper
290|p|enderman
# Plataformas y mascotas
100|p|sonic|sonic hedgehog|shadow|shadow hedgehog|silver hedgehog|metal sonic
80|p|tails|miles prower
110|p|knuckles|espio
90|p|amy|amy rose
185|p|eggman|dr eggman|robotnik
105|p|rouge
95|p|blaze cat
70|p|cream@sonic|chao
200|p|big cat
~30|o|ring@sonic|anillo@sonic|sonic ring|anillo sonic|power ring
~12|o|chaos emerald|esmeralda caos
~150|c|master emerald|esmeralda maestra
100|p|super sonic
~80|o|wisps|wisp
~60|o|item monitor|monitor@sonic
~25|o|sonic shoe|zapatilla sonic|sneaker|zapatilla
~140|p|crash|crash bandicoot|coco bandicoot|neo cortex|cortex
65|e|aku aku|uka uka
~60|o|crate@crash|caja@crash|nitro@crash|tnt@crash|wooden crate|crash crate
~20|o|wumpa|wumpa fruit|fruta wumpa
~20|o|crash crystal|power crystal|cristal poder
~80|p|spyro
~10|o|sparx
~25|o|dragon egg|huevo dragon
150|p|ratchet
75|p|clank
~800|c|ratchet ship|nave ratchet
~50|o|omniwrench|llave inglesa@ratchet
178|p|jak
86|p|daxter
~120|p|osmo
~20|o|precursor orb|orbe precursor
~150|p|sly cooper|sly
~150|a|sly cane|baston sly
~140|p|rayman|globox
~40|o|lum|electoon
~150|p|banjo
~70|p|kazooie
~25|o|jiggy|jigsaw piece|puzle@banjo
~30|o|jinjo
~130|p|conker
~130|p|mega man|megaman|rockman|proto man
~165|p|mega man x
175|p|zero@mega man
~35|o|mega man helmet|casco mega man
~60|o|mega buster
~15|o|e tank|energy tank
~120|p|cuphead|mugman
~20|o|pac man|pacman|pac man ghost|blinky|pinky|inky|clyde
~120|p|bomberman
~25|o|bomberman bomb|bomba bomberman
~90|p|klonoa|astro bot|astro
~150|p|parappa
~60|p|bobblun|bubblun
~60|p|pen pen
~45|p|patamon
~300|c|garurumon
~220|p|weregarurumon|were garurumon
~350|c|aeroveedramon|aero veedramon
~165|p|ahri
~250|p|alistar
~100|p|ziggs
1700|c|rathalos
~185|p|griffin@harvest
~170|p|kassey|patrick@harvest
~165|p|takakura
183|p|claude@grand theft|carl johnson|cj@grand theft
~100|o|bomb bug@darksiders
~120|p|sackboy
~100|o|amaterasu|okami wolf
~200|p|earthworm jim
~30|p|lemming|lemmings
# Animal Crossing, indies
~80|p|tom nook|isabelle|canela|k k slider|totakeke|timmy|tommy@animal|villager|celeste@animal
~85|p|crazy redd|redd@animal|ladino|lyle@animal
~70|p|mabel@animal|sable@animal|pili@animal
~30|o|leaf@animal|hoja@animal|animal crossing leaf|bell bag|saco bayas|fossil@animal|fosil@animal
~90|a|net@animal|red@animal|shovel@animal|pala@animal|fishing rod@animal
~20|p|knight@hollow|the knight|caballero@hollow|hollow knight|grub|oruga@hollow|quirrel
~30|p|hornet
~20|a|nail@hollow|aguijon@hollow|hornet needle
~60|o|hollow knight bench|bench@hollow|banco@hollow
~100|p|sans|frisk|chara|flowey
~200|p|papyrus|toriel|asgore|undyne
~15|o|save point@undertale|soul@undertale|alma@undertale
~160|p|madeline|celeste@celeste
~15|o|celeste strawberry|strawberry@celeste|fresa@celeste
~120|p|ori
~100|p|moki
~130|p|shovel knight
~120|a|shovel blade|shovel@shovel knight|pala@shovel knight
~90|p|isaac@binding|cult lamb|lamb@cult|cordero@cult
~100|p|crewmate|impostor@among|among us
~25|o|stardew chicken|junimo
~180|p|zagreus|melinoe
~160|a|stygius|stygian blade
~45|o|outer wilds probe|scout@outer
~700|c|outer wilds ship|ship@outer|nave@outer
# Lucha
180|p|ryu|ken@street|ken masters|m bison|jin kazama
170|p|chun li
183|p|guile
164|p|cammy
193|p|blanka
176|p|dhalsim
211|p|zangief
213|p|sagat
178|p|akuma|gouki|yoshimitsu
185|p|e honda
181|p|kazuya|kazuya mishima
179|p|heihachi
161|p|nina williams
190|p|king@tekken
~188|p|scorpion|sub zero|raiden@mortal|liu kang
182|p|terry bogard|terry|iori|iori yagami
165|p|mai|mai shiranui
180|p|kyo|kyo kusanagi
~215|a|soul edge|soul calibur
184|p|kiryu|kazuma kiryu
186|p|majima|goro majima
185|p|ichiban
# Otros
5|o|katamari
~600|c|feisar
~220|a|vampire killer|castlevania whip|latigo@castlevania
~185|p|alucard|simon belmont|richter|trevor belmont|dracula
~20|o|heart@castlevania|corazon@castlevania|holy water|agua bendita
~28|a|lightsaber hilt
~120|a|lightsaber|espada laser|sable luz
~202|p|darth vader|vader
66|p|yoda
109|p|r2 d2|r2d2
67|p|bb 8
34|p|grogu
~35|o|vader helmet|casco vader|stormtrooper helmet|casco stormtrooper
~100|a|frostmourne|agonia escarcha
~250|p|lich king|arthas
~20|o|hearthstone|piedra hogar
~30|o|elder scroll|skyrim helmet|dragonborn helmet|dovahkiin helmet|casco dovahkiin
~188|p|dovahkiin|dragonborn|sangre dragon
~18|o|tetromino|tetris block
~26|o|nintendo 64|n64 console
~15|o|gameboy|game boy
~180|c|arcade|arcade cabinet|recreativa|maquina recreativa|arcade machine`;
// Si no se conoce el objeto, lo que suele medir algo que se llama así.
const PALABRAS = `
100|a|sword|espada|blade|katana|sable|saber|rapier|estoque|hoja
160|a|greatsword|mandoble|spear|lanza|staff|baston|scythe|guadana|halberd|alabarda|trident|tridente
90|a|axe|hacha|hammer|martillo|mace|maza|club|garrote|pickaxe|pico|shovel|pala|bow|arco|whip|latigo|crossbow|ballesta
30|a|knife|cuchillo|dagger|daga|kunai|shuriken|wand|varita
60|e|shield|escudo
28|e|mask|mascara|careta
30|o|helmet|casco|yelmo|helm|hat|sombrero|cap|gorra|crown|corona
22|o|gun|pistola|pistol|revolver|handgun
90|o|rifle|shotgun|escopeta|fusil|launcher|lanzacohetes|bazooka|sniper|metralleta
80|c|chest|cofre|barrel|barril|bench|banco|chair|silla|table|mesa|throne|trono
40|o|crate|box|caja|cube|cubo|block|bloque|trophy|trofeo
15|o|potion|pocion|bottle|botella|flask|frasco|vial|elixir|mug|taza|cup|copa|jar|tarro|bomb|bomba|skull|calavera|egg|huevo|orb|orbe|ball|bola|pelota|heart|corazon|star|estrella
12|o|crystal|cristal|gem|gema|jewel|joya|emerald|esmeralda|diamond|diamante|ruby|rubi|key|llave|amulet|amuleto|necklace|collar|medallion|medallon|grenade|granada|mushroom|seta|champinon|fruit|fruta|apple|manzana|phone|telefono|movil
4|o|coin|moneda|badge|insignia|medal|medalla|pin|chapa|dice|dado|card|carta
2.3|o|ring|anillo
22|o|book|libro|tome|tomo|scroll|pergamino|map|mapa|diary|diario|camera|camara|radio|record|disco
30|o|lamp|lampara|lantern|farol|torch|antorcha|clock|reloj|plant|planta|flower|flor|doll|muneco|muneca|plush|peluche|figure|figura|statue|estatua|bust|busto|guitar pick
100|o|guitar|guitarra|skateboard|monopatin|umbrella|paraguas|television|tv|tele
180|c|motorcycle|moto|bike|bicicleta|arcade|door|puerta|horse|caballo|motorbike
450|c|car|coche|truck|camion|tank|tanque|kart|vehicle|vehiculo
1500|c|ship|nave|spaceship|barco|boat|plane|avion|helicopter|helicoptero|mech|robot gigante|dragon|colossus|coloso|castle|castillo|house|casa|tree|arbol`;
const POKEMON = 'bulbasaur:7 ivysaur:10 venusaur:20 charmander:6 charmeleon:11 charizard:17 squirtle:5 wartortle:10 blastoise:16 caterpie:3 _metapod:7 butterfree:11 weedle:3 kakuna:6 beedrill:10 pidgey:3 pidgeotto:11 pidgeot:15 rattata:3 raticate:7 spearow:3 fearow:12 _ekans:20 _arbok:35 pikachu:4 raichu:8 sandshrew:6 sandslash:10 nidoran:4 nidorina:8 nidoqueen:13 nidorino:9 nidoking:14 clefairy:6 clefable:13 vulpix:6 ninetales:11 jigglypuff:5 wigglytuff:10 zubat:8 golbat:16 oddish:5 gloom:8 vileplume:12 paras:3 parasect:10 venonat:10 venomoth:15 diglett:2 dugtrio:7 meowth:4 persian:10 psyduck:8 golduck:17 mankey:5 primeape:10 growlithe:7 arcanine:19 poliwag:6 poliwhirl:10 poliwrath:13 abra:9 kadabra:13 alakazam:15 machop:8 machoke:15 machamp:16 bellsprout:7 weepinbell:10 victreebel:17 tentacool:9 tentacruel:16 geodude:4 graveler:10 golem:14 ponyta:10 rapidash:17 slowpoke:12 slowbro:16 magnemite:3 magneton:10 farfetchd:8 doduo:14 dodrio:18 seel:11 dewgong:17 grimer:9 muk:12 shellder:3 cloyster:15 gastly:13 haunter:16 gengar:15 _onix:88 drowzee:10 hypno:16 krabby:4 kingler:13 voltorb:5 electrode:12 exeggcute:4 exeggutor:20 cubone:4 marowak:10 hitmonlee:15 hitmonchan:14 lickitung:12 koffing:6 weezing:12 rhyhorn:10 rhydon:19 chansey:11 tangela:10 kangaskhan:22 horsea:4 seadra:12 goldeen:6 seaking:13 staryu:8 starmie:11 mr-mime:13 scyther:15 jynx:14 electabuzz:11 magmar:13 pinsir:15 tauros:14 magikarp:9 _gyarados:65 lapras:25 ditto:3 eevee:3 vaporeon:10 jolteon:8 flareon:9 porygon:8 omanyte:4 omastar:10 kabuto:5 kabutops:13 aerodactyl:18 snorlax:21 articuno:17 zapdos:16 moltres:20 _dratini:18 _dragonair:40 dragonite:22 mewtwo:20 mew:4 chikorita:9 bayleef:12 meganium:18 cyndaquil:5 quilava:9 typhlosion:17 totodile:6 croconaw:11 feraligatr:23 sentret:8 furret:18 hoothoot:7 noctowl:16 ledyba:10 ledian:14 spinarak:5 ariados:11 crobat:18 chinchou:5 lanturn:12 pichu:3 cleffa:3 igglybuff:3 togepi:3 togetic:6 natu:2 xatu:15 mareep:6 flaaffy:8 ampharos:14 bellossom:4 marill:4 azumarill:8 sudowoodo:12 politoed:11 hoppip:4 skiploom:6 jumpluff:8 aipom:8 sunkern:3 sunflora:8 yanma:12 wooper:4 quagsire:14 espeon:9 umbreon:10 murkrow:5 slowking:20 misdreavus:7 unown:5 wobbuffet:13 girafarig:15 pineco:6 forretress:12 _dunsparce:15 gligar:11 _steelix:92 snubbull:6 granbull:14 qwilfish:5 scizor:18 shuckle:6 heracross:15 sneasel:9 teddiursa:6 ursaring:18 slugma:7 magcargo:8 swinub:4 piloswine:11 corsola:6 remoraid:6 octillery:9 delibird:9 mantine:21 skarmory:17 houndour:6 houndoom:14 kingdra:18 phanpy:5 donphan:11 porygon2:6 stantler:14 smeargle:12 tyrogue:7 hitmontop:14 smoochum:4 elekid:6 magby:7 miltank:12 blissey:15 raikou:19 entei:21 suicune:20 larvitar:6 pupitar:12 tyranitar:20 lugia:52 ho-oh:38 celebi:6 treecko:5 grovyle:9 sceptile:17 torchic:4 combusken:9 blaziken:19 mudkip:4 marshtomp:7 swampert:15 poochyena:5 mightyena:10 zigzagoon:4 linoone:5 wurmple:3 silcoon:6 beautifly:10 cascoon:7 dustox:12 lotad:5 lombre:12 ludicolo:15 seedot:5 nuzleaf:10 shiftry:13 taillow:3 swellow:7 wingull:6 pelipper:12 ralts:4 kirlia:8 gardevoir:16 surskit:5 masquerain:8 shroomish:4 breloom:12 slakoth:8 vigoroth:14 slaking:20 nincada:5 ninjask:8 shedinja:8 whismur:6 loudred:10 exploud:15 makuhita:10 hariyama:23 azurill:2 nosepass:10 skitty:6 delcatty:11 sableye:5 mawile:6 aron:4 lairon:9 aggron:21 meditite:6 medicham:13 electrike:6 manectric:15 plusle:4 minun:4 volbeat:7 illumise:6 roselia:3 gulpin:4 swalot:17 carvanha:8 sharpedo:18 _wailmer:20 _wailord:145 numel:7 camerupt:19 torkoal:5 spoink:7 grumpig:9 spinda:11 trapinch:7 vibrava:11 flygon:20 cacnea:4 cacturne:13 swablu:4 altaria:11 zangoose:13 _seviper:27 lunatone:10 solrock:12 barboach:4 whiscash:9 corphish:6 crawdaunt:11 baltoy:5 claydol:15 lileep:10 cradily:15 anorith:7 armaldo:15 feebas:6 _milotic:62 castform:3 kecleon:10 shuppet:6 banette:11 duskull:8 dusclops:16 tropius:20 chimecho:6 absol:12 wynaut:6 snorunt:7 glalie:15 spheal:8 sealeo:11 walrein:14 clamperl:4 _huntail:17 _gorebyss:18 _relicanth:10 luvdisc:6 bagon:6 shelgon:11 salamence:15 beldum:6 metang:12 metagross:16 regirock:17 regice:18 registeel:19 latias:14 latios:20 kyogre:45 groudon:35 _rayquaza:70 jirachi:3 deoxys:17 turtwig:4 grotle:11 torterra:22 chimchar:5 monferno:9 infernape:12 piplup:4 prinplup:8 empoleon:17 starly:3 staravia:6 staraptor:12 bidoof:5 bibarel:10 kricketot:3 kricketune:10 shinx:5 luxio:9 luxray:14 budew:2 roserade:9 cranidos:9 rampardos:16 shieldon:5 bastiodon:13 burmy:2 wormadam:5 mothim:9 combee:3 vespiquen:12 pachirisu:4 buizel:7 floatzel:11 cherubi:4 cherrim:5 shellos:3 gastrodon:9 ambipom:12 drifloon:4 drifblim:12 buneary:4 lopunny:12 mismagius:9 honchkrow:9 glameow:5 purugly:10 chingling:2 stunky:4 skuntank:10 bronzor:5 bronzong:13 bonsly:5 mime-jr:6 happiny:6 chatot:5 spiritomb:10 gible:7 gabite:14 garchomp:19 munchlax:6 riolu:7 lucario:12 hippopotas:8 hippowdon:20 skorupi:8 drapion:13 croagunk:7 toxicroak:13 carnivine:14 finneon:4 lumineon:12 mantyke:10 snover:10 abomasnow:22 weavile:11 magnezone:12 lickilicky:17 rhyperior:24 tangrowth:20 electivire:18 magmortar:16 togekiss:15 yanmega:19 leafeon:10 glaceon:8 gliscor:20 mamoswine:25 porygon-z:9 gallade:16 probopass:14 dusknoir:22 froslass:13 rotom:3 uxie:3 mesprit:3 azelf:3 dialga:54 palkia:42 heatran:17 regigigas:37 giratina:45 cresselia:15 phione:4 manaphy:3 darkrai:15 shaymin:2 arceus:32 victini:4 snivy:6 servine:8 _serperior:33 tepig:5 pignite:10 emboar:16 oshawott:5 dewott:8 samurott:15 patrat:5 watchog:11 lillipup:4 herdier:9 stoutland:12 purrloin:4 liepard:11 pansage:6 simisage:11 pansear:6 simisear:10 panpour:6 simipour:10 munna:6 musharna:11 pidove:3 tranquill:6 unfezant:12 blitzle:8 zebstrika:16 roggenrola:4 boldore:9 gigalith:17 woobat:4 swoobat:9 drilbur:3 excadrill:7 audino:11 timburr:6 gurdurr:12 conkeldurr:14 tympole:5 palpitoad:8 seismitoad:15 throh:13 sawk:14 sewaddle:3 swadloon:5 leavanny:12 venipede:4 whirlipede:12 scolipede:25 cottonee:3 whimsicott:7 petilil:5 lilligant:11 basculin:10 sandile:7 krokorok:10 krookodile:15 darumaka:6 darmanitan:13 maractus:10 dwebble:3 crustle:14 scraggy:6 scrafty:11 sigilyph:14 yamask:5 cofagrigus:17 tirtouga:7 carracosta:12 archen:5 archeops:14 trubbish:6 garbodor:19 zorua:7 zoroark:16 minccino:4 cinccino:5 gothita:4 gothorita:7 gothitelle:15 solosis:3 duosion:6 reuniclus:10 ducklett:5 swanna:13 vanillite:4 vanillish:11 vanilluxe:13 deerling:6 sawsbuck:19 emolga:4 karrablast:5 escavalier:10 foongus:2 amoonguss:6 frillish:12 jellicent:22 alomomola:12 joltik:1 galvantula:8 ferroseed:6 ferrothorn:10 klink:3 klang:6 klinklang:6 tynamo:2 eelektrik:12 _eelektross:21 elgyem:5 beheeyem:10 litwick:3 lampent:6 chandelure:10 axew:6 fraxure:10 haxorus:18 cubchoo:5 beartic:26 cryogonal:11 shelmet:4 accelgor:8 stunfisk:7 mienfoo:9 mienshao:14 druddigon:16 golett:10 golurk:28 pawniard:5 bisharp:16 bouffalant:16 rufflet:5 braviary:15 vullaby:5 mandibuzz:12 heatmor:14 durant:3 deino:8 zweilous:14 hydreigon:18 larvesta:11 volcarona:16 cobalion:21 terrakion:19 virizion:20 tornadus:15 thundurus:15 reshiram:32 zekrom:29 landorus:15 kyurem:30 keldeo:14 meloetta:6 genesect:15 chespin:4 quilladin:7 chesnaught:16 fennekin:4 braixen:10 delphox:15 froakie:3 frogadier:6 greninja:15 bunnelby:4 diggersby:10 fletchling:3 fletchinder:7 talonflame:12 scatterbug:3 spewpa:3 vivillon:12 litleo:6 pyroar:15 flabebe:1 floette:2 florges:11 skiddo:9 gogoat:17 pancham:6 pangoro:21 furfrou:12 espurr:3 meowstic:6 honedge:8 doublade:8 aegislash:17 spritzee:2 aromatisse:8 swirlix:4 slurpuff:8 inkay:4 malamar:15 binacle:5 barbaracle:13 skrelp:5 dragalge:18 clauncher:5 clawitzer:13 helioptile:5 heliolisk:10 tyrunt:8 tyrantrum:25 amaura:13 aurorus:27 sylveon:10 hawlucha:8 dedenne:2 carbink:3 goomy:3 sliggoo:8 goodra:20 klefki:2 phantump:4 trevenant:15 pumpkaboo:4 gourgeist:9 bergmite:10 avalugg:20 noibat:5 noivern:15 xerneas:30 yveltal:58 zygarde:50 diancie:7 hoopa:5 volcanion:17 rowlet:3 dartrix:7 decidueye:16 litten:4 torracat:7 incineroar:18 popplio:4 brionne:6 primarina:18 pikipek:3 trumbeak:6 toucannon:11 yungoos:4 gumshoos:7 grubbin:4 charjabug:5 vikavolt:15 crabrawler:6 crabominable:17 oricorio:6 cutiefly:1 ribombee:2 rockruff:5 lycanroc:8 wishiwashi:2 mareanie:4 toxapex:7 mudbray:10 mudsdale:25 dewpider:3 araquanid:18 fomantis:3 lurantis:9 morelull:2 shiinotic:10 salandit:6 salazzle:12 stufful:5 bewear:21 bounsweet:3 steenee:7 tsareena:12 comfey:1 oranguru:15 passimian:20 wimpod:5 golisopod:20 sandygast:5 palossand:13 pyukumuku:3 type-null:19 silvally:23 minior:3 komala:4 turtonator:20 togedemaru:3 mimikyu:2 bruxish:9 _drampa:30 dhelmise:39 jangmo-o:6 hakamo-o:12 kommo-o:16 tapu-koko:18 tapu-lele:12 tapu-bulu:19 tapu-fini:13 cosmog:2 cosmoem:1 solgaleo:34 lunala:40 nihilego:12 buzzwole:24 pheromosa:18 xurkitree:38 celesteela:92 kartana:3 guzzlord:55 necrozma:24 magearna:10 marshadow:7 poipole:6 naganadel:36 stakataka:55 blacephalon:18 zeraora:15 meltan:2 melmetal:25 grookey:3 thwackey:7 rillaboom:21 scorbunny:3 raboot:6 cinderace:14 sobble:3 drizzile:7 inteleon:19 skwovet:3 greedent:6 rookidee:2 corvisquire:8 corviknight:22 blipbug:4 dottler:4 orbeetle:4 nickit:6 thievul:12 gossifleur:4 eldegoss:5 wooloo:6 dubwool:13 chewtle:3 drednaw:10 yamper:3 boltund:10 rolycoly:3 carkol:11 coalossal:28 applin:2 flapple:3 appletun:4 _silicobra:22 _sandaconda:38 cramorant:8 arrokuda:5 barraskewda:13 toxel:4 toxtricity:16 sizzlipede:7 centiskorch:30 clobbopus:6 grapploct:16 sinistea:1 polteageist:2 hatenna:4 hattrem:6 hatterene:21 impidimp:4 morgrem:8 grimmsnarl:15 obstagoon:16 perrserker:8 cursola:10 sirfetchd:8 mr-rime:15 runerigus:16 milcery:2 alcremie:3 falinks:30 pincurchin:3 snom:3 frosmoth:13 stonjourner:25 eiscue:14 indeedee:9 morpeko:3 cufant:12 copperajah:30 dracozolt:18 arctozolt:23 dracovish:23 arctovish:20 duraludon:18 dreepy:5 drakloak:14 _dragapult:30 zacian:28 zamazenta:29 _eternatus:200 kubfu:6 urshifu:19 zarude:18 regieleki:12 regidrago:21 glastrier:22 spectrier:20 calyrex:11 wyrdeer:18 kleavor:18 ursaluna:24 basculegion:30 sneasler:13 overqwil:25 enamorus:16 sprigatito:4 floragato:9 meowscarada:15 fuecoco:4 crocalor:10 skeledirge:16 quaxly:5 quaxwell:12 quaquaval:18 lechonk:5 oinkologne:10 tarountula:3 spidops:10 nymble:2 lokix:10 pawmi:3 pawmo:4 pawmot:9 tandemaus:3 maushold:3 fidough:3 dachsbun:5 smoliv:3 dolliv:6 arboliva:14 squawkabilly:6 nacli:4 naclstack:6 garganacl:23 charcadet:6 armarouge:15 ceruledge:16 tadbulb:3 bellibolt:12 wattrel:4 kilowattrel:14 maschiff:5 mabosstiff:11 shroodle:2 grafaiai:7 bramblin:6 brambleghast:12 toedscool:9 toedscruel:19 klawf:13 capsakid:3 scovillain:9 rellor:2 rabsca:3 flittle:2 espathra:19 tinkatink:4 tinkatuff:7 tinkaton:7 wiglett:12 wugtrio:12 bombirdier:15 finizen:13 palafin:13 varoom:10 revavroom:18 cyclizar:16 _orthworm:25 glimmet:7 glimmora:15 greavard:6 houndstone:20 flamigo:16 cetoddle:12 cetitan:45 veluza:25 _dondozo:120 tatsugiri:3 annihilape:12 clodsire:18 farigiraf:32 _dudunsparce:36 kingambit:20 great-tusk:22 scream-tail:12 brute-bonnet:12 flutter-mane:14 slither-wing:32 sandy-shocks:23 iron-treads:9 iron-bundle:6 iron-hands:18 iron-jugulis:13 iron-moth:12 iron-thorns:16 frigibax:5 arctibax:8 baxcalibur:21 gimmighoul:3 gholdengo:12 wo-chien:15 chien-pao:19 ting-lu:27 chi-yu:4 roaring-moon:20 iron-valiant:14 koraidon:25 miraidon:35 walking-wake:35 iron-leaves:15 dipplin:4 poltchageist:1 sinistcha:2 okidogi:18 munkidori:10 fezandipiti:14 ogerpon:12 archaludon:20 hydrapple:18 gouging-fire:35 raging-bolt:52 iron-boulder:15 iron-crown:16 terapagos:2 pecharunt:3';

export const norma = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const SOBRAN = new Set('de del la el los las un una the of a an s y and'.split(' '));
export const palabras = (t) => norma(String(t || '').replace(/['’]s\b/g, '')).split(' ').filter((p) => p && !SOBRAN.has(p));
let L = null, P = null, K = null;
function lee(txt) {
  const o = []; for (const l of txt.trim().split('\n')) { const [m, k, ...n] = l.split('|'), q = { cm: +m.replace('~', ''), k, aprox: m[0] === '~' }; for (const x of n) { const [a, j] = x.split('@'); o.push({ ...q, w: palabras(a), j: j || '', n: a.length + (j ? 100 : 0) }); } }
  return o.sort((a, b) => b.n - a.n); // primero lo más concreto
}
// Todas las palabras del nombre de la tabla tienen que estar en el del modelo.
const da = (l, t, juego, si) => l.find((q) => si(q) && q.w.every((p) => t.has(p)) && (!q.j || juego.includes(q.j))) || null;

// Lo que mide: { cm, k, aprox, sabe }. sabe: si se conoce por su nombre, por una palabra suelta o nada (''). cm0: el del nombre del archivo, que manda.
export function mide(nombre, juego, cm0) {
  if (!L) { L = lee(TABLA); P = lee(PALABRAS); K = new Map(POKEMON.split(' ').map((x) => { const [n, h] = x.replace('_', '').split(':'); return [n.replace(/-/g, ' '), { cm: h * 10, k: x[0] === '_' ? 'c' : 'p', w: palabras(n) }]; })); }
  const t = palabras(String(nombre || '').replace(/\s(con|with|holding|vs)\s.*$/i, '')), s = new Set(t), j = norma(juego), igual = (q) => q.w.length === s.size;
  let q = da(L, s, j, (x) => x.k !== 'p' || igual(x)); if (q) q = { ...q, sabe: 'nombre' };
  if (!q) { let p = K.get(norma(nombre)); if (!p && /pokemon/.test(j)) p = [...K.values()].filter((x) => x.w.every((y) => s.has(y))).sort((a, b) => b.w.length - a.w.length)[0]; if (p) q = { ...p, sabe: 'nombre' }; }
  if (!q) { const g = da(P, s, j, () => true); if (g) q = { ...g, aprox: true, sabe: 'palabra' }; }
  if (!q) { const g = da(L, s, j, (x) => x.k === 'p'); if (g) q = { ...g, sabe: 'nombre' }; }
  const r = q ? { cm: q.cm, k: q.k, aprox: !!q.aprox, sabe: q.sabe } : { cm: 0, k: 'o', aprox: true, sabe: '' };
  if (cm0 > 0) { r.cm = cm0; r.aprox = false; r.sabe = 'archivo'; } return r;
}
// Lo que cabe encima del mueble va a tamaño real; lo demás, en réplica. Los personajes, todos a 1:8, para que guarden la proporción entre
// ellos; lo demás, a la primera escala que lo deje en 30 cm o menos.
const CABE = { p: 45, a: 45, e: 45, o: 60, c: 60 }, ESCALAS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 30, 40, 50, 72, 100, 150, 200, 300, 400, 500, 700, 1000];
export const escala = (m) => (m.cm <= CABE[m.k] ? 1 : m.k === 'p' && m.cm <= 300 ? 8 : ESCALAS.find((e) => m.cm / e <= 30) || Math.ceil(m.cm / 30));
export const enPared = (m) => (m.k === 'a' || m.k === 'e') && m.cm >= 20 && m.cm <= 290;
export const dice = (cm) => (cm >= 300 ? `${(cm / 100).toLocaleString('es', { maximumFractionDigits: 1 })} m` : `${cm.toLocaleString('es', { maximumFractionDigits: cm < 10 ? 1 : 0 })} cm`);
