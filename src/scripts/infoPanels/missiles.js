const MISSILE_NAMES = [
  "AIM-9 Sidewinder",
  "ASRAAM / AIM-132",
  "IRIS-T",
  "AAM-3",
  "Bozdoğan / Merlin",
  "Python 5",
  "Magic II",
  "R.510",
  "R.530",
  "MAA-1 Piranha",
  "MICA IR",
  "PL-9",
  "R-60 / AA-8 Aphid",
  "R-27T / AA-10T Alamo",
  "Sky Sword 1 / TC-1",
  "R-73 / AA-11 Archer",
  "Izdeliye 72 (Izd 72)",
  "V3E A-Darter",
];

let missileList = null;

function createMissileList() {
  deleteMissileList();
  missileList = window.createHudPanel({
    title: "FOX-2 MISSILES",
    items: MISSILE_NAMES,
    collapsible: true,
    clickToFade: false,
    cssText: "top: 8.5rem; right: 10px; width: 250px; max-width: 200px; min-width: 100px;",
  });
  missileList.create();
}

function deleteMissileList() {
  if (missileList) {
    missileList.destroy();
    missileList = null;
  }
}

// Kept for compatibility with scripts that call these hooks.
function bindMissileListEvents() {}

function unbindMissileListEvents() {}
