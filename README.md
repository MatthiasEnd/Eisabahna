# Auf de schwäbsche Eisebahne 🐐🚂

Ein humorvoller **2D Third-Person Station-Runner** (Minion-Rush-Perspektive) im Stil eines handkolorierten Kupferstichs aus dem 18./19. Jahrhundert – gebaut mit purem **HTML, CSS & JavaScript**, optimiert für Smartphones, Tablets und Desktop-Browser.

> *„Stuegert, Ulm ond Biberach, Meckebeure, Durlesbach – trula, trula, trula la!“*

## 🎮 Spielprinzip

Du spielst **’s Böckle**, das mit seinem roten Lederhalsband hinten an der schwäbischen Eisenbahn angebunden ist. Die Strecke rast dir über 3 Spuren entgegen:

- **5 Stationen:** *Stuegert → Ulm → Biberach → Meckebeure → Durlesbach*
- **Ausweichen & Springen:** Prellböcke, rollende Holzfässer und Reisekoffer auf und neben den Gleisen
- **Sammeln:** Rollendes *Fueder* (+10), leuchtende *Brezeln* (+25), *Glücks-Schellen* (+1 Kraft) und **`Hopp! +15`** beim Drüberspringen
- **Details:** Der *Bäurle* schaut bei jedem Zugpfiff wippend aus dem Waggonfenster und pafft Dampfwölkchen aus seiner Pfeife
- **Durlesbach-Finale:** *„Findt er nor no Kopf ond Soil an dem hendre Wagetoil!“*

## 🕹️ Steuerung

| Plattform | Spur wechseln | Springen |
| :--- | :--- | :--- |
| **Smartphone / Tablet** | Links / Mitte / Rechts **tippen** oder **wischen** | Nach **oben wischen** (oder aktuelle Spur tippen) |
| **Tastatur** | `←` / `→` oder `A` / `D` | `↑` / `W` / `Leertaste` |

Weitere Tasten: `M` (Ton an/aus), `P` / `Esc` (Pause).

## ✨ Technik & Highlights

- **Zero Dependencies / Kein Build-Schritt:** Läuft direkt über GitHub Pages
- **Web Audio API Engine ([audio.js](audio.js)):** Gemeinfreie Volkslied-Melodie im Ziehharmonika-/Bläser-Stil mit Dampflok-*Tsch-tsch*, Pfeife, *Määh*, Sammel-Tönen und Comic-Finale (inkl. Mute-Button)
- **Optimierte Kupferstich-Assets (`assets/web/`):** Alle Hintergründe, Parallax-Layer, Tunnelportal, Gleisschwellen, Hindernisse, Sammelobjekte, Dampf, Bauer und 3-Frame-Böckle-Galopp als schlanke WebP-Grafiken (~1,6 MB gesamt)
- **1:1 Perspektiv-Physik:** Wiese, Schottersteine, Holzschwellen, Hindernisse, Sammelobjekte und Seiten-Props laufen exakt synchron auf denselben Tiefenbändern

## 🚀 Lokal starten

Einfach `index.html` direkt im Browser öffnen – oder mit einem lokalen Server:

```bash
python3 -m http.server 8000
```

## 📁 Projektstruktur

```text
├── index.html      # Spiel-Shell, HUD & Overlays
├── style.css       # Kupferstich-/Pergament-Theme & Responsive Layout
├── config.js       # Stationen, Asset-Manifest & Spielkonstanten
├── audio.js        # Web-Audio-Melodie & Soundeffekte
├── renderer.js     # Kupferstich-2D-Canvas-Renderer
├── game.js         # Spielzustand, Eingabe, Physik & faires Spawning
├── TODO.md         # Roadmap & Erweiterungsideen
└── assets/web/     # Web-optimierte WebP-Sprites & Layer
```

*(Die unkomprimierten Original-PNGs in `assets/sprites/` sind per `.gitignore` ausgeschlossen, damit das Repository schlank bleibt.)*

## 📜 Lizenz & Hintergrund

- Melodie und Texttradition von **„Auf de schwäbsche Eisebahne“** stammen aus der gemeinfreien Volkslied-Überlieferung (um 1850/1853).
- Highscores werden lokal im Browser über `localStorage` gespeichert.
