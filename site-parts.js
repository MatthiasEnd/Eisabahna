/**
 * Maße der Baustellenteile, erzeugt von scripts/build_site.py. Nicht von Hand ändern.
 * px: Bildgröße, h: Höhe in Metern samt Schatten, foot: Anteil unterhalb der Bodenlinie,
 * übrige Einträge: Ankerpunkte als Anteil der Bildgröße.
 */
window.EisebahneSiteParts = {
  siteFlagL: {"px": [69, 80]},
  siteFlagR: {"px": [78, 84]},
  siteGate: {"px": [868, 757], "h": 6.008, "foot": 0.0489, "lampL": [0.106, 0.3057], "lampR": [0.6348, 0.2633], "flagL": [0.0334, 0.0755], "flagLend": [0.1129, 0.1798], "flagR": [0.6555, 0.0204], "flagRend": [0.7454, 0.1314]},
  siteRam: {"px": [352, 655], "h": 13.646, "foot": 0.0183, "bear": [0.7926, 0.288], "bearEnd": [0.9403, 0.5053], "smoke": [0.2045, 0.73]},
  siteRamBear: {"px": [51, 147]},
  siteTower: {"px": [546, 617], "h": 15.049, "foot": 0.0114, "smoke": [0.5714, 0.1102]},
  siteShed: {"px": [425, 181], "h": 3.62, "foot": 0.0801},
  siteCrane: {"px": [597, 705], "h": 17.195, "foot": 0.0128, "pivot": [0.0268, 0.0525], "smoke": [0.8476, 0.4708]},
  siteCraneLoad: {"px": [255, 417], "pivot": [0.5137, -0.0048]},
  siteHut: {"px": [698, 558], "h": 8.719, "foot": 0.0278, "smoke": [0.7012, 0.0045]},
  siteStores: {"px": [361, 337], "h": 4.06, "foot": 0.0503},
  siteLamp: {"px": [261, 811], "h": 3.737, "foot": 0.0369, "lamp": [0.7854, 0.2705]},
  siteWarn: {"px": [537, 477], "h": 2.989, "foot": 0.0553},
  siteBarrow: {"px": [370, 401], "h": 1.524, "foot": 0.112},
  siteBench: {"px": [1120, 493], "h": 1.877, "foot": 0.1062},
  siteGravel: {"px": [364, 187], "h": 1.1, "foot": 0.1325},
  siteExit: {"px": [475, 806], "h": 3.712, "foot": 0.0376}
};
