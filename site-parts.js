/**
 * Maße der Baustellenteile, erzeugt von scripts/build_site.py. Nicht von Hand ändern.
 * px: Bildgröße, h: Höhe in Metern samt Schatten, foot: Anteil unterhalb der Bodenlinie,
 * übrige Einträge: Ankerpunkte als Anteil der Bildgröße.
 */
window.EisebahneSiteParts = {
  siteFlagL: {"px": [69, 80]},
  siteFlagR: {"px": [78, 84]},
  siteGate: {"px": [868, 757], "h": 6.008, "foot": 0.0489, "lampL": [0.106, 0.3057], "lampR": [0.6348, 0.2633], "flagL": [0.0334, 0.0755], "flagLend": [0.1129, 0.1798], "flagR": [0.6555, 0.0204], "flagRend": [0.7454, 0.1314]},
  siteRam: {"px": [620, 888], "h": 12.698, "foot": 0.0139, "bear": [0.1739, 0.2343], "bearEnd": [0.3258, 0.3982], "rope": [0.2498, 0.2363], "smoke": [0.8268, 0.5503], "stroke": 0.1447},
  siteRamBear: {"px": [94, 145]},
  siteTower: {"px": [546, 617], "h": 15.049, "foot": 0.0114, "smoke": [0.5714, 0.1102]},
  siteShed: {"px": [425, 181], "h": 3.62, "foot": 0.0801},
  siteCrane: {"px": [1077, 784], "h": 12.552, "foot": 0.0134, "pivot": [0.0599, 0.0389], "smoke": [0.7948, 0.3576]},
  siteCraneLoad: {"px": [268, 441], "h": 7.056, "pivot": [0.5289, -0.0499]},
  siteHut: {"px": [698, 558], "h": 8.719, "foot": 0.0278, "smoke": [0.7012, 0.0045]},
  siteStores: {"px": [361, 337], "h": 4.06, "foot": 0.0503},
  siteLamp: {"px": [261, 811], "h": 3.737, "foot": 0.0369, "lamp": [0.7854, 0.2705]},
  siteWarn: {"px": [537, 477], "h": 2.989, "foot": 0.0553},
  siteBarrow: {"px": [370, 401], "h": 1.524, "foot": 0.112},
  siteBench: {"px": [1120, 493], "h": 1.877, "foot": 0.1062},
  siteGravel: {"px": [364, 187], "h": 1.1, "foot": 0.1325},
  siteExit: {"px": [475, 806], "h": 3.712, "foot": 0.0376}
};
