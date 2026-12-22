# TODO – Ideen für mehr Spieltiefe & Wiederspielwert

Hier sind die gesammelten Erweiterungsideen für **„Auf de schwäbsche Eisebahne“**:

## 1. Kombo- & Serien-Multiplikator
- [x] **Sammel- & Sprung-Kombo (`×1` – `×4`)**: Aufeinanderfolgende *Brezeln*, `Hopp!`- oder `Duck!`-Boni ohne Treffer steigern den Multiplikator.
- [x] **Kombo-Anzeige im HUD**: Kupferstich-Plakette (`×2`–`×4`) neben dem Punktestand + eigener Brezel-Zähler (`🥨`).
- [ ] **Risiko-Belohnung**: Knappe Ausweichmanöver („Knapp!“) lösen ein kurzes fröhliches *Määh!* und extra Gold-Funken aus.

## 2. Visuelle Abwechslung zwischen den 5 Stationen
- [x] **Tageszeit- & Lichtstimmung**: Sanfter Farbverlauf von *Stuegert* (heller Morgen) über *Ulm* & *Biberach* (Mittagssonne) bis *Durlesbach* & *Meckebeure* (warmes Abendrot).
- [x] **Ulmer Münster am Horizont**: Steht hinter der Station *Ulm* und wächst während der Anfahrt (`assets/web/ulm_church.webp`).
- [x] **Landschaft mit echter Tiefe**: Albberge, Weinberge, Dörfer, Wälder, Felder und Brücken entlang der Strecke, je nach Station verschieden.
- [x] **Hauptbahnhof Stuttgart**: Bogenhalle, Seitenbau und Uhrturm mit drehendem Stern als räumlicher Bau hinter der Baugrube (`station.js`).
- [x] **Großbaustelle Stuttgart 21**: Kräne, Ramme, Gerüst, Bauleitung und Material rund um *Stuegert*, mit Lehmboden, Rauch, bewegten Teilen (`site.js`) und räumlichen Kisten, Balken und Absperrungen (`props.js`).
- [x] **Mehr Landschaft zwischen den Bahnhöfen**: Lange Abschnitte mit wechselndem Charakter und Windrädern mit drehendem Rotor (`LANDMARKS` in `config.js`).
- [x] **Weite Alb**: Durchgehender Albtrauf am Horizont, Wacholderheide mit Schafen und Kalkfelsen, viel freier Blick (`REGIONS` in `world.js`).
- [x] **Lebendige Schafherden**: Detaillierte Schafe, die grasen und zwischendurch den Kopf heben (`sheep.js`).
- [x] **Hauptbahnhof Ulm**: Empfangsgebäude, Bahnsteige und Halle als räumliche Körper (`station.js`).
- [x] **Nebel vor Ulm**: Zieht auf und lichtet sich kurz vor dem Bahnhof (`mist.js`).
- [x] **Biberach und Jordanbad**: Stadtpfarrkirche St. Martin am Bahnhof, kurz danach die Fahrt durch die Saunalandschaft (`spa.js`).
- [x] **Durlesbach und Kloster Reute**: Der kleine Bahnhof als räumlicher Bau, das Kloster gut sichtbar in der Ferne (`durlesbach.js`).
- [x] **Bahnhof Meckenbeuren**: Stationsgebäude und Bahnsteigdach als räumliche Bauten (`meckenbeuren.js`).
- [x] **Bodensee und große Kurve**: Seeblick mit Alpen hinter *Meckebeure*, danach die Kurve zurück nach *Stuegert* (`bodensee.js`).
- [x] **Eigener Bahnhof für Biberach**: Räumlicher Bau mit Vordach und Säulen (`biberach.js`).
- [ ] **Kurze Tunnel-Passagen**: Beim Einfahren in einen Tunnel kurzes Abdunkeln der Szene mit warmem Laternenlicht am Waggonheck und anschließendem Hellwerden.
- [ ] **Spürbarere Beschleunigung**: Bei steigendem Tempo dichterer Dampf, leichte Funken aus dem Schornstein und dezentes Seil-Rucken bei Treffern.

## 3. Endlos-Modus & Highscore-Ausbau
- [x] **Endlos-Modus in Runden**: Die 5 Stationen wiederholen sich in Runden (*Runde 2: Stuegert…*) mit weiter steigendem Tempo bis `0 Kraft`.
- [ ] **Lokale Top-5-Bestenliste**: Neben dem besten Punktestand auch die besten 5 Fahrten (Punkte, Brezeln, erreichte Station/Runde, Datum) in `localStorage` speichern.
- [ ] **Ungenutzte Bilder bei Bedarf aufräumen**: `rails.webp`, `layer_3.webp`, `ground_base.webp`, `gravel_patch.webp`, `meadow_patch.webp`, `horizon_grass.webp`.
