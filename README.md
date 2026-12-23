# Auf de schwäbsche Eisebahne 🐐🚂

Ein humorvoller **2D Third-Person Station-Runner** (Minion-Rush-Perspektive) im Stil eines handkolorierten Kupferstichs aus dem 18./19. Jahrhundert – gebaut mit purem **HTML, CSS & JavaScript**, optimiert für Smartphones, Tablets und Desktop-Browser.

> *„Stuegert, Ulm ond Biberach, Meckebeure, Durlesbach – trula, trula, trula la!“*

## 🎮 Spielprinzip

Du spielst **’s Böckle**, das mit seinem roten Lederhalsband hinten an der schwäbischen Eisenbahn angebunden ist. Die Strecke rast dir über 3 Spuren entgegen:

- **5 Stationen im Endlos-Modus:** *Stuegert → Ulm → Biberach → Durlesbach → Meckebeure*, wie auf der echten Strecke (läuft in Runden weiter, solange die Kraft reicht)
- **Ausweichen, Springen & Ducken:** Prellböcke auf den Seitenspuren, liegende Holzfässer, Fässer, die das Bäurle aus dem letzten Waggon aufs Gleis wirft, das große, hochkant stehende Fass in der Mitte (zu hoch zum Springen), Reisekoffer, E-Bike-Opa auf den Seitenwegen und die wütende Oma mit fliegendem Nudelholz
- **Sammeln (Subway-Surfers-Stil):** *Brezel*-Reihen, Diagonalen & Sprung-Bögen, die bei jedem Tempo genau der Flugbahn des Böckles folgen (inkl. ansteigender Tonleiter & Kombo-Multiplikator `×1`–`×8`) sowie *Fuader*-Strohballen für `+1 Kraft` (Heilung)
- **Rentner-Modus:** Unter *Einschdellunga* lässt sich eine viel leichtere Fahrt einschalten, auch mitten in der Pause. Der Zug fährt gemütlich, es kommen nur halb so viele Hindernisse und nie zwei nebeneinander auf einmal, es gibt fünf statt drei Kraft, und ein etwas zu früher oder zu später Sprung zählt trotzdem. Solche Fahrten haben ihren eigenen Rekord. Die Werte stehen als `MODES` in [config.js](config.js)
- **Details:** Der *Bäurle* schaut bei jedem Zugpfiff wippend aus dem Waggonfenster und pafft Dampfwölkchen aus seiner Pfeife
- **Finale:** *„Findt er nor no Kopf ond Soil an dem hendre Wagetoil!“*

## 🕹️ Steuerung

| Plattform | Spur wechseln | Springen |
| :--- | :--- | :--- |
| **Smartphone / Tablet** | Links / Mitte / Rechts **tippen** oder **wischen** | Nach **oben wischen** (oder aktuelle Spur tippen) |
| **Tastatur** | `←` / `→` oder `A` / `D` | `↑` / `W` / `Leertaste` |

Weitere Tasten: `M` (Ton an/aus), `P` / `Esc` (Pause).

## ✨ Technik & Highlights

- **Zero Dependencies / Kein Build-Schritt:** Läuft direkt über GitHub Pages
- **Web Audio API Engine ([audio.js](audio.js)):** Gemeinfreie Volkslied-Melodie im Ziehharmonika-/Bläser-Stil mit Dampflok-*Tsch-tsch*, Pfeife, *Määh*, Sammel-Tönen und Comic-Finale (inkl. Mute-Button)
- **Eine Kamera für alles ([world.js](world.js)):** Boden, Schienen, Bäume, Dörfer, Albberge und Hindernisse werden in Metern gerechnet und durch dieselbe Lochkamera gezeichnet. Alles läuft auf einen gemeinsamen Fluchtpunkt zu, Nahes zieht schnell vorbei, Fernes langsam, und der Himmel schwenkt in Kurven mit
- **Ruhig fürs Auge:** Die Landschaft taucht weit vorne aus dem Dunst auf, statt neben dem Waggon aufzuploppen. Die Kamera wackelt nie, bei Treffern schüttelt es nur ’s Böckle. Wer empfindlich ist, schaltet unter *Einschdellunga* die **Ruhige Kamera** ein (bei „Bewegung reduzieren“ im Betriebssystem automatisch an)
- **Bodenebene per Shader ([ground.js](ground.js)):** Wiesen, Felder, Schotter und Schwellen mit Mipmaps und leichter Bewegungsunschärfe gegen Flimmern. Ohne WebGL oder auf schwachen Geräten springt ein einfacher gezeichneter 2D-Boden ein
- **Hauptbahnhof Stuttgart ([station.js](station.js)):** Links neben der Abfahrt steht der Bau von Paul Bonatz mit Bogenhalle, Seitenbau und Uhrturm, auf dem sich der Stern dreht. Die Fassaden sind aus zwei schrägen Zeichnungen gerade gerechnet und als räumlicher Bau wieder aufgestellt, deshalb stimmt die Perspektive während der ganzen Vorbeifahrt
- **Großbaustelle Stuttgart 21 ([site.js](site.js)):** Vor dem Hauptbahnhof liegt die Baugrube, jede Runde beginnt mitten darin. Dampfkran, Dampframme, Gerüstturm, Bauleitung und Materiallager stehen als einzelne Bauteile in echter Tiefe an der Strecke. Der Rammbär schlägt, die Kranlast pendelt, die Fahnen wehen und aus den Schloten steigt Kohlenrauch
- **Räumliche Körper ([props.js](props.js)):** Kisten, Balkenstapel, Stahlträger, Absperrungen und die Bahnhöfe von Stuttgart und Ulm sind keine flachen Bilder, sondern Quader und Flächen, die Punkt für Punkt durch die Kamera gerechnet werden. Deshalb stehen sie aus jeder Entfernung fest auf dem Boden und drehen beim Vorbeifahren ihre Seite ins Bild
- **Zug ([train.js](train.js)):** Vor dem letzten Waggon fahren vier weitere und eine Dampflok. In den Kurven sieht man ihre Seite mit Dach, Fenstern und Rädern, der Rauch kommt aus dem Schornstein der Lok
- **Hauptbahnhof Ulm ([station.js](station.js)):** Vor dem Bahnhof ragt das Stellwerk „UHF“ aus dem Nebel. Es folgen das Empfangsgebäude aus Sandstein, drei Bahnsteige und eine Halle aus Eisen und Glas, durch die der Zug mitten hindurchfährt. Dahinter wächst das Münster, das auf einem gepflasterten Platz mit einer Zeile alter Giebelhäuser steht
- **Donau und Ulmer Schachtel ([donau.js](donau.js)):** Hinter der Altstadt und dem Metzgerturm fährt der Zug zwischen steinernen Türmen auf eine eiserne Fachwerkbrücke. Unter ihr treiben zwei Ulmer Schachteln und ein paar Schwäne flussabwärts. Wasser, Böschung und Bohlen malt der Boden-Shader in [ground.js](ground.js), die Brücke besteht aus räumlichen Körpern
- **Raben und Tauben:** Über der Alb kreisen Raben, in *Stuegert*, *Ulm* und *Biberach* fliegen stattdessen kleine Schwärme von Stadttauben (`PIGEON_TOWNS` in [config.js](config.js)). Ab und zu löst sich ein Vogel und stürzt auf das Böckle herab. Die Tauben gurren dabei
- **Nebengleise:** In *Stuegert* und *Ulm* werden aus den Seitenwegen Gleise, daneben liegen weitere mit abgestellten Wagen. Alle zweigen über Weichen ab. Die Gleispläne stehen als `TRACKS` in [station.js](station.js) und `tracks` in [site.js](site.js), gezeichnet werden sie in [ground.js](ground.js)
- **Bahnhof Biberach ([biberach.js](biberach.js)):** Das große mintgrüne Empfangsgebäude mit seinen roten Läden, dem Walmdach und dem langen Vordach auf gusseisernen Säulen steht rechts am Gleis
- **Biberach und das Jordanbad ([spa.js](spa.js)):** Links gegenüber ragt die Stadtpfarrkirche St. Martin auf. Gut zehn Sekunden später fährt der Zug mitten durch die Saunalandschaft des Jordanbads, mit Saunahäusern, dampfenden Becken, Badegästen, die sich unterhalten, umschauen und nicken, und einem Bademeister, der sein Handtuch schwingt
- **Durlesbach und das Kloster Reute ([durlesbach.js](durlesbach.js)):** Der kleine Bahnhof steht als räumlicher Bau links am Gleis, mit Laubengang, Schindelgiebel und rauchendem Schornstein. Schon lange vorher liegt das Kloster Reute auf seinem Hügel in der Ferne und wächst während der Anfahrt
- **Bahnhof Meckenbeuren ([meckenbeuren.js](meckenbeuren.js)):** Das rosa verputzte Stationsgebäude mit seinen Ziegeldächern, dem Vorbau und der Bahnhofsuhr steht links am Gleis, gegenüber das Bahnsteigdach auf seinen schrägen Stahlstützen. Beides sind räumliche Bauten mit eigenen Bahnsteigen
- **Bodensee und große Kurve ([bodensee.js](bodensee.js)):** Ab *Meckebeure* liegt weit hinten der Bodensee mit Lädinen, Raddampfer und Friedrichshafen, dahinter stehen die Alpen mit dem Säntis im Abendrot. Danach biegt die Strecke in einer langen Rechtskurve um gut 100 Grad ab. See und Abendsonne wandern links aus dem Bild, voraus geht die Morgensonne über der Alb auf, und die nächste Runde beginnt wieder in *Stuegert*. Mit **Ruhiger Kamera** bleibt es bei einem leichten Bogen, und der See verschwindet im Dunst
- **Weite Fahrt über die Schwäbische Alb:** Am Horizont steht durchgehend der Albtrauf mit seinen weißen Felsen. Davor liegen weite Felder, Wacholderheiden mit Schafherden und Kalkfelsen, Streuobstwiesen und einzelne Waldstücke. Zwischen zwei Bahnhöfen fährt man fast 600 m, am Anfang gut eine Minute lang. Was wie oft an der Strecke steht, regeln die `REGIONS` in [world.js](world.js), die Länge einer Runde `LAP_DISTANCE` in [config.js](config.js)
- **Nebel vor Ulm ([mist.js](mist.js)):** Kurz vor *Ulm* zieht Nebel über den Wiesen auf, nur das Münster ragt als Schatten heraus, und direkt vor dem Bahnhof lichtet er sich wieder. Er liegt in echten Bänken auf der Strecke und lässt die Hindernisse nahe am Zug immer frei
- **Tageslauf:** Morgen in *Stuegert*, Mittag in *Biberach*, Abendrot vor *Meckebeure*, Dämmerung in der großen Kurve
- **Laden in Etappen ([loader.js](loader.js)):** Der Ladebalken füllt sich, bis Böckle, Zug, alle Hindernisse und *Stuegert* da sind (`START_ASSETS` in [config.js](config.js)). Alles Weitere kommt während der Fahrt in der Reihenfolge der Strecke (`ROUTE_ORDER`). Fehlt ein Bild wegen schlechten Netzes, wird es immer wieder neu angefordert
- **Standbild beim Laden:** `still_landscape.webp` und `still_portrait.webp` in `assets/web/ui/` verdecken die Szene, bis dahinter alles fertig ist. Sie sind aus dem Spiel aufgenommen
- **Zeichnen über die Grafikkarte ([glpaint.js](glpaint.js), [glstore.js](glstore.js)):** Safari, alle Browser auf iPhone und iPad (`GL_ALWAYS` in [game.js](game.js)) und schwache Geräte (ab Stufe `GL_FROM`) zeichnen mit WebGL 2 statt mit Canvas 2D. Eine Wand ist dann eine einzige perspektivische Fläche statt Dutzender Streifen, die Safari vor den Bahnhöfen ins Stocken brachten, und verkleinerte, dunstige Fassungen der Bilder muss niemand mehr vorrechnen. Der Renderer bleibt derselbe, `Painter` versteht die dafür nötigen Canvas-Befehle. Ohne WebGL 2 läuft alles wie bisher
- **Entpacken im Hintergrund ([unpack.js](unpack.js)):** Browser entpacken ein Bild sonst erst beim ersten Zeichnen, und so lange steht die Fahrt. Hier übernehmen das zwei Worker. Was plötzlich auftaucht, etwa Rabe, Oma oder ein geworfenes Fass, zeichnet `_rehearse` in [game.js](game.js) schon einmal hinter dem Standbild
- **Gleichmäßiges Tempo:** Stockt es doch einmal, fährt der Zug danach im gewohnten Tempo weiter, statt die verlorene Zeit aufzuholen (`_steadyStep` in [game.js](game.js))
- **Messen auf dem Gerät:** `?fps` an der Adresse zeigt Bilder pro Sekunde, Qualitätsstufe und Zeichenweg, `?gl=an` und `?gl=aus` erzwingen den Zeichenweg
- **Kleiner Bildsatz (`assets/web-small/`):** Schwache Geräte und langsame Verbindungen laden 4,4 statt 12,4 MB
- **Flüssig auch auf schwachen Geräten:** Ältere Android-Geräte erkennt `guessQuality` in [game.js](game.js) und beginnt gleich sparsamer, alle anderen beginnen in voller Qualität. Ruckelt es, senkt `_watchFrameRate` Auflösung, Bodenschärfe und Feinheit der Bauten (`QUALITY`), bei zähem Bild mehrere Stufen auf einmal, und merkt sich die passende Stufe eine Woche lang. Der Bildvorrat in [sprites.js](sprites.js) rechnet je Bild nur wenige neue Größen aus und bereitet kommende Bahnhöfe im Voraus vor
- **Optimierte Kupferstich-Assets (`assets/web/`):** Himmel, Alb, Dörfer, Brücke, Hindernisse, Sammelobjekte, Dampf, Bauer und Böckle-Galopp als schlanke WebP-Grafiken

## 🚀 Lokal starten

Einfach `index.html` direkt im Browser öffnen – oder mit einem lokalen Server:

```bash
python3 -m http.server 8000
```

Beim direkten Öffnen kommen die Bilder für das Teilen-Bild aus `share-assets.js` und die Bodenbilder aus `ground-assets.js`. Wer `share_banner.webp`, `station_sign.webp`, `share_qr.png`, `brezel.webp`, `grass.webp`, `stones.webp`, `sleeper.webp` oder `donau/fluss.webp` ändert, erzeugt beide Dateien neu:

```bash
python3 scripts/embed_assets.py
```

Nach jeder Änderung an Bildern in `assets/web/` oder am `ASSET_MANIFEST` müssen auch die kleinen Fassungen und die Größenliste `asset-sizes.js` neu entstehen (benötigt Pillow):

```bash
python3 scripts/build_small.py
```

Die Landschaftsbilder in `assets/web/scenery/` baut ein eigenes Skript aus den vorhandenen Zeichnungen zusammen (benötigt Pillow und NumPy):

```bash
python3 scripts/build_scenery.py
```

Die Bauteile der Baustelle in `assets/web/site/` schneidet ein zweites Skript aus den Originalen `construction_small.png`, `construction_mid.png`, `construction_big.png`, `stuttgart_21.png`, `crane.png` (Kran) und `steam_pile.png` (Dampframme) aus. Es braucht diese Dateien in `assets/sprites/background/`, also nur auf einem Rechner mit den Originalen. Maße und Ankerpunkte schreibt es nach `site-parts.js`:

```bash
python3 scripts/build_site.py            # alles
python3 scripts/build_site.py ram crane  # nur einzelne Teile
```

Die Fassaden des Stuttgarter Hauptbahnhofs entzerrt `scripts/build_hauptbahnhof.py` aus `stuttgart_station.png` und `stuttgart_station_2.png`:

```bash
python3 scripts/build_hauptbahnhof.py
```

Turm, Flügel und Nabe des Windrads entstehen genauso aus `windmill_tower.png` und `windmill_rotor.png`:

```bash
python3 scripts/build_windmill.py
```

Die Biberacher Kirche, die Saunahäuser, die Badegäste und das Zubehör des Jordanbads baut `scripts/build_spa.py` aus `biberach_church.png`, `biberach_sauna.png`, `biberach_sauna_animation_1.png` bis `biberach_sauna_animation_4.png` (Badegäste) und `biberach_sauna_master.png`. Maße und Ankerpunkte landen in `spa-parts.js`:

```bash
python3 scripts/build_spa.py
```

Münster, Empfangsgebäude, Altstadt und das Stellwerk „UHF“ in Ulm kommen mit `scripts/build_ulm.py` aus `ulm_minster.png`, `ulm_station_old.png`, `ulm_station_old_2.png`, `ulm_old_town.png` und `ulm_uhf.png`, der Bahnhof Biberach mit `scripts/build_biberach.py` aus `biberach_station.png`. Dessen Giebelwand ist aus der Längsseite abgeleitet, weil es nur diese eine Ansicht gibt:

```bash
python3 scripts/build_ulm.py
python3 scripts/build_biberach.py
```

Die Donau hinter Ulm bereitet `scripts/build_donau.py` auf: Wasser und Bohlen aus `donau_wasser.jpeg` und `donau_bohlen.jpeg` werden zu nahtlosen Kacheln, `donau_traeger.png` und `donau_turm.png` zur Brücke. Die Schachtel aus `donau_schachtel.png` und der Schwan aus `ulm_ufer.png` bekommen ihre Spiegelung gleich mit ins Bild, dazu kommen Schilf, Weide und `ulm_metzgerturm.png`:

```bash
python3 scripts/build_donau.py
```

Wände und Dächer des Bahnhofs Durlesbach und der Hügel des Klosters Reute entstehen mit `scripts/build_durlesbach.py` aus `durlesbach_station.png`, das Kloster selbst mit `scripts/build_reute.py` aus `durlesbach_church.png`:

```bash
python3 scripts/build_durlesbach.py
python3 scripts/build_reute.py
```

Wände, Dächer und Bahnhofsuhr von Meckenbeuren kommen mit `scripts/build_meckenbeuren.py` aus `meckenbeuren_station.png` und `meckenbeuren_station_2.png`. Alpen, Wasser, Friedrichshafen, Lädine und Raddampfer des Bodensees setzt `scripts/build_bodensee.py` aus `bodensee_alps.png`, `bodensee_lakeside.png`, `bodensee_water.jpeg`, `bodensee_sail_boat.png` und `bodensee_big_boat.png` zum Panorama zusammen:

```bash
python3 scripts/build_meckenbeuren.py
python3 scripts/build_bodensee.py
```

Die Animation der Schafe rechnet `scripts/build_sheep.py` aus den fünf Zeichnungen `sheep_0.png` (Kopf oben) bis `sheep_4.png` (Maul am Gras) samt Zwischenbildern. Bildgröße und Spaltenzahl stehen in `sheep.js`:

```bash
python3 scripts/build_sheep.py
```

Die Stadttauben stellt `scripts/build_pigeon.py` aus `taube_vorne.jpeg`, `taube_angriff.jpeg` und `taube_seite.jpeg` (in `assets/sprites/pigeon/`) frei. Von den vier Flügelstellungen der Vorderansicht ist nur die erste gezeichnet, die anderen rechnet das Skript:

```bash
python3 scripts/build_pigeon.py
```

Die Flächen der räumlichen Körper, der Ulmer Bahnhof und die Alb kommen ohne Vorlagen aus. Sie werden mit dem kleinen Zeichenkasten `scripts/ink.py` gezeichnet oder aus vorhandenen Bildern zusammengesetzt:

```bash
python3 scripts/build_props.py
python3 scripts/build_station.py
python3 scripts/build_alb.py
```

Seitenwand und Dach der Waggons sowie die Dampflok baut `scripts/build_train.py` aus `railway_side.png`, `railway_locomotive.png` und `railway.png` in `assets/sprites/`:

```bash
python3 scripts/build_train.py
```

## 📁 Projektstruktur

```text
├── index.html       # Spiel-Shell, HUD & Overlays
├── style.css        # Kupferstich-/Pergament-Theme & Responsive Layout
├── config.js        # Stationen, Asset-Manifest & Spielkonstanten
├── audio.js         # Web-Audio-Melodie & Soundeffekte
├── world.js         # Kamera, Kurven & Landschaft entlang der Strecke
├── sheep.js         # Schafe: Grasen & Kopfheben
├── site-parts.js    # Maße der Baustellenteile (erzeugt)
├── props.js         # Räumliche Körper: Kisten, Balken, Absperrungen, Hausflächen
├── train.js         # Waggons und Dampflok vor dem letzten Waggon
├── station.js       # Hauptbahnhöfe Stuttgart & Ulm
├── donau.js         # Donau hinter Ulm: Brücke, Ulmer Schachteln & Metzgerturm
├── site.js          # Großbaustelle Stuttgart 21: Aufstellplan & bewegte Teile
├── spa-parts.js     # Maße von Kirche, Saunahäusern & Badegästen (erzeugt)
├── spa.js           # Jordanbad: Aufstellplan, wedelnder Bademeister & Dampf
├── biberach.js      # Bahnhof Biberach
├── durlesbach.js    # Bahnhof Durlesbach & Kloster Reute auf seinem Hügel
├── meckenbeuren.js  # Bahnhof Meckenbeuren & Bahnsteigdach
├── bodensee.js      # Bodensee & Alpen in der Ferne
├── mist.js          # Nebelbänke vor Ulm
├── ground.js        # Bodenebene (WebGL-Shader mit 2D-Ersatz)
├── sprites.js       # Verkleinerte, dunstige Fassungen der Sprites
├── renderer.js      # Zeichnet das Bild von hinten nach vorne
├── share.js         # Ergebniskarte & Teilen-Funktion
├── share-assets.js  # Bilder der Ergebniskarte als Data-URLs (nur beim direkten Öffnen geladen)
├── ground-assets.js # Bodenbilder als Data-URLs (nur beim direkten Öffnen geladen)
├── game.js          # Spielzustand, Eingabe, Physik & faires Spawning
├── TODO.md          # Roadmap & Erweiterungsideen
├── scripts/         # Hilfsskripte für eingebettete Bilder, Landschaft, Baustelle und Bahnhof
└── assets/web/      # Web-optimierte WebP-Sprites & Layer
```

*(Die unkomprimierten Original-PNGs in `assets/sprites/` sind per `.gitignore` ausgeschlossen, damit das Repository schlank bleibt.)*

## 📜 Lizenz & Hintergrund

- **Programmcode:** [MIT](LICENSE)
- **Bilder:** [CC BY-NC 4.0](assets/LICENSE.md), also Weitergabe und Bearbeitung mit Namensnennung, aber nicht kommerziell
- Melodie und Texttradition von **„Auf de schwäbsche Eisebahne“** stammen aus der gemeinfreien Volkslied-Überlieferung (um 1850/1853).
- Highscores werden lokal im Browser über `localStorage` gespeichert.
