"""Erzeugt share-assets.js und ground-assets.js: Bilder als Data-URLs für den Start über file://.

Beim direkten Öffnen sperrt der Browser Bilddateien für WebGL (Boden) und für den Bildexport (Teilen-Bild).
Als Data-URL eingebettet sind sie erlaubt. Über http(s) werden beide Dateien nie geladen.
"""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUNDLES = {
    "share-assets.js": (
        "EisebahneShareAssets",
        [
            "assets/web/ui/share_banner.webp",
            "assets/web/ui/station_sign.webp",
            "assets/web/brezel.webp",
            "assets/web/ui/share_qr.png",
        ],
    ),
    "ground-assets.js": (
        "EisebahneGroundAssets",
        [
            "assets/web/grass.webp",
            "assets/web/stones.webp",
            "assets/web/sleeper.webp",
            "assets/web/donau/fluss.webp",
        ],
    ),
}


def data_url(path):
    mime = "image/png" if path.endswith(".png") else "image/webp"
    return f"data:{mime};base64," + base64.b64encode((ROOT / path).read_bytes()).decode("ascii")


for target, (name, images) in BUNDLES.items():
    entries = json.dumps({path: data_url(path) for path in images}, indent=2)
    (ROOT / target).write_text(
        "// Automatisch erzeugt mit scripts/embed_assets.py – nicht von Hand ändern\n"
        f"window.{name} = {entries};\n",
        encoding="utf-8",
    )
