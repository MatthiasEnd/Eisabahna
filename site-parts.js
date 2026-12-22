/**
 * Maße der Baustellenteile, erzeugt von scripts/build_site.py. Nicht von Hand ändern.
 * px: Bildgröße, h: Höhe in Metern samt Schatten, foot: Anteil unterhalb der Bodenlinie,
 * übrige Einträge: Ankerpunkte als Anteil der Bildgröße.
 */
window.EisebahneSiteParts = {
  siteFlagL: {"px": [69, 80]},
  siteFlagR: {"px": [78, 84]},
  siteGate: {"px": [872, 817], "h": 6.484, "foot": 0.0855, "lampL": [0.1078, 0.2335], "lampR": [0.6342, 0.2421], "flagL": [0.0356, 0.0208], "flagLend": [0.1147, 0.1175], "flagR": [0.6548, 0.0189], "flagRend": [0.7443, 0.1217]},
  siteRam: {"px": [356, 675], "h": 14.062, "foot": 0.0415, "bear": [0.7865, 0.277], "bearEnd": [0.9326, 0.4948], "smoke": [0.2051, 0.6741]},
  siteRamBear: {"px": [51, 147]},
  siteTower: {"px": [549, 634], "h": 15.463, "foot": 0.0377, "smoke": [0.5701, 0.1073]},
  siteShed: {"px": [438, 207], "h": 4.14, "foot": 0.1404},
  siteCrane: {"px": [597, 721], "h": 17.585, "foot": 0.0323, "pivot": [0.0268, 0.0513], "smoke": [0.8476, 0.4535]},
  siteCraneLoad: {"px": [255, 417], "pivot": [0.5137, -0.0048]},
  siteHut: {"px": [701, 569], "h": 8.891, "foot": 0.0642, "smoke": [0.6996, 0.0041]},
  siteStores: {"px": [563, 415], "h": 5.0, "foot": 0.1092},
  siteGirders: {"px": [294, 107], "h": 1.189, "foot": 0.2226},
  siteTimber: {"px": [432, 256], "h": 2.246, "foot": 0.229},
  siteBoxes: {"px": [289, 344], "h": 2.606, "foot": 0.2057, "lamp": [0.3772, 0.1134]},
  siteBarrierA: {"px": [266, 207], "h": 1.286, "foot": 0.2502},
  siteBarrierB: {"px": [238, 203], "h": 1.261, "foot": 0.2473},
  siteDrums: {"px": [273, 240], "h": 1.967, "foot": 0.2384},
  siteLamp: {"px": [269, 902], "h": 4.157, "foot": 0.1349, "lamp": [0.7918, 0.2432]},
  siteWarn: {"px": [551, 536], "h": 3.355, "foot": 0.1621},
  siteStack: {"px": [976, 560], "h": 2.902, "foot": 0.1818, "lampA": [0.1803, 0.2357], "lampB": [0.6906, 0.5589]},
  siteBarrow: {"px": [470, 540], "h": 2.052, "foot": 0.1808},
  siteBench: {"px": [1150, 583], "h": 2.218, "foot": 0.2321},
  siteGravel: {"px": [379, 212], "h": 1.247, "foot": 0.2468},
  siteTools: {"px": [794, 747], "h": 2.409, "foot": 0.2188, "lamp": [0.6046, 0.3992]},
  siteExit: {"px": [475, 891], "h": 4.105, "foot": 0.1304}
};
