/**
 * Maße von Kirche, Saunahäusern und Badegästen, erzeugt von scripts/build_spa.py. Nicht von Hand ändern.
 * px: Bildgröße, h: Höhe in Metern samt Schatten, foot: Anteil unterhalb der Bodenlinie,
 * steam: Austritt des Dampfs, towel: Anteil des Bildes, den das bewegte Handtuch einnimmt,
 * poses, columns: Anzahl der Gesten im Raster und seine Spalten (Abstand 2 px).
 */
window.EisebahneSpaParts = {
  biberachChurch: {"px": [732, 1018], "h": 36.357, "foot": 0.0088},
  saunaRight: {"px": [1035, 685], "h": 7.78, "foot": 0.0339, "steam": [0.31, 0.16]},
  saunaLeft: {"px": [847, 618], "h": 7.02, "foot": 0.036, "steam": [0.8, 0.12]},
  guestsTalk: {"px": [265, 612], "h": 1.982, "foot": 0.1079, "poses": 7, "columns": 4},
  guestsShawl: {"px": [285, 612], "h": 1.983, "foot": 0.1002, "poses": 7, "columns": 4},
  guestBucket: {"px": [198, 612], "h": 1.983, "foot": 0.0833, "poses": 4, "columns": 4},
  saunaBucket: {"px": [145, 168], "h": 0.575, "foot": 0.2817},
  saunaMaster: {"px": [413, 697], "h": 2.169, "foot": 0.0749, "towel": [0.5379, 0.536], "frames": 8}
};
