/**
 * Konfiguration, Stationen & Asset-Manifest für „Auf de schwäbsche Eisebahne“
 */
(function () {
  window.EisebahneConfig = {
    STATIONS: [
      { name: "Stuegert", progress: 0.0, verse: "„Auf de schwäbsche Eisebahne geit es viele Statione!“" },
      { name: "Ulm", progress: 0.24, verse: "„Oi Billetle, send so guet!“ – ’s Bäurle bindet d’ Geiß na." },
      { name: "Biberach", progress: 0.49, verse: "„Böckle, tue nor woidle springe, ’s Fuader will i der scho bringe!“" },
      { name: "Meckebeure", progress: 0.74, verse: "„Setzt si zu seim Weible na ond brennt ’s stinket Pfeifle a!“" },
      { name: "Durlesbach", progress: 1.0, verse: "„Findt er nor no Kopf ond Soil an dem hendre Wagetoil!“" }
    ],

    ASSET_MANIFEST: {
      sky: "assets/web/layer_1.webp",
      hillsFar: "assets/web/layer_2.webp",
      hillsMid: "assets/web/layer_3.webp",
      grass: "assets/web/grass.webp",
      stones: "assets/web/stones.webp",
      goat: "assets/web/goat.webp",
      goatLeft: "assets/web/goat_left.webp",
      goatRight: "assets/web/goat_right.webp",
      wagon: "assets/web/railway.webp",
      brezel: "assets/web/brezel.webp",
      hay: "assets/web/hay.webp",
      buffer_stop: "assets/web/buffer_stop.webp",
      cask: "assets/web/cask.webp",
      suitcase: "assets/web/suitcase.webp",
      pine: "assets/web/pine.webp",
      pole: "assets/web/pole.webp",
      berries: "assets/web/berries.webp",
      station_shed: "assets/web/station_shed.webp",
      horizonGrass: "assets/web/horizon_grass.webp",
      grassTuft: "assets/web/grass_tuft.webp",
      meadowMound: "assets/web/meadow_mound.webp",
      tunnelArch: "assets/web/tunnel_arch.webp",
      smoke: "assets/web/smoke.webp",
      smoke2: "assets/web/smoke_2.webp",
      farmer: "assets/web/farmer.webp",
      sleeper: "assets/web/sleeper.webp",
      ulmChurch: "assets/web/ulm_church.webp",
      groundBase: "assets/web/ground_base.webp",
      gravelPatch: "assets/web/gravel_patch.webp",
      meadowPatch: "assets/web/meadow_patch.webp",
      grandma: "assets/web/grandma.webp",
      grandma2: "assets/web/grandma_2.webp",
      rollingPin: "assets/web/rolling_pin.webp",
      bicyclistBody: "assets/web/bicyclist_body.webp",
      bicyclistLegL: "assets/web/bicyclist_leg_l.webp",
      bicyclistLegR: "assets/web/bicyclist_leg_r.webp"
    },

    CORE_ASSETS: [
      "sky",
      "groundBase",
      "gravelPatch",
      "meadowPatch",
      "goat",
      "wagon",
      "tunnelArch",
      "sleeper",
      "brezel",
      "hay",
      "buffer_stop",
      "cask",
      "suitcase",
      "grandma",
      "grandma2",
      "rollingPin",
      "bicyclistBody",
      "bicyclistLegL",
      "bicyclistLegR"
    ],

    OBSTACLE_SPECS: {
      buffer_stop: { jumpable: false, dzHit: 0.068 },
      cask: { jumpable: true, dzHit: 0.068 },
      suitcase: { jumpable: true, dzHit: 0.068 },
      bicyclist: { jumpable: false, dzHit: 0.072 }
    },

    HIGHSCORE_KEY: "eisebahne_runner_highscore_v3",
    RUN_DISTANCE: 18500,
    PLAYER_Z: 0.93,
    WAGON_Z: 0.24,
    NUM_TIES: 17,
    TIE_Z_START: 0.06,
    TIE_Z_SPAN: 1.12,
    JUMP_DURATION: 0.58,
    LANE_HOP_DURATION: 0.16,
    JUMP_BUFFER_WINDOW: 0.14,
    DUCK_DURATION: 0.64,
    DUCK_BUFFER_WINDOW: 0.12,

    HIT_QUOTES: ["Määh!", "Autsch!", "Uff!", "Heilandzack!", "Hoppala!"],
    GRANDMA_QUOTES: ["Du Lomp!", "Wart no!", "Sapperlot!", "Saga mol!"],
    ROLLING_PIN_HIT_QUOTES: ["Duck di!", "Aua! Nudelholz!", "Heida Bimbam!"],
    BICYCLIST_HIT_QUOTES: ["Klingeling!", "Aufbasse!", "E-Bike Opa!"],
    COLLECT_QUOTES: {
      hayHeal: ["+1 Kraft!", "Frisch Fuader!"],
      hayBonus: ["Fuader!", "Satt!"],
      brezel: ["Brezel!"]
    }
  };
})();
