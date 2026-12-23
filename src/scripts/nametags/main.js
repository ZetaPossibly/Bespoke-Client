(function () {
  let aircraft_codes = new Map();
  console.log("Loading Aircraft Codes...");
  fetch("https://www.geo-fs.com/geofs.php")
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    })
    .then((data) => {
      let aircraftRegex = /geofs\.aircraftList\['([^']*)'\]\s*=\s*{\s*name:\s*'([^'(]*)[^']*',/g;
      let match;
      while ((match = aircraftRegex.exec(data)) !== null) {
        aircraft_codes.set(match[1], match[2].trim());
      }
      console.log("Done!");
      label_init();
    })
    .catch((err) => {
      console.error("Nametags: failed to load aircraft codes.", err);
      alert("Nametags: could not load aircraft codes. Refresh the page to try again.");
    });

  function label_init() {
    const labUi = new window.BUIM("Nametags", "nametags");
    labUi
    .addSubHeading("What to show in labels")
    .addItem("Account ID", "acid", "checkbox", false)
    .addItem("Callsign", "cs", "checkbox", true)
    .addItem("Aircraft Name", "aircraft", "checkbox", false)
    .addItem("Shortened Aircraft Names", "shortenAircraft", "checkbox", false)
    .addItem("Distance", "distance", "checkbox", true)
    .addDropdown("Distance units", "distanceUnits", {
      "Kilometres (km)": "km",
      "Miles (mi)": "mi",
      "Nautical miles (nm)": "nm",
    }, "km")
    .addItem("Airspeed", "airspeed", "checkbox", true)
    .addItem("Relative Speed", "relSpeed", "checkbox", false)
    .addItem("Row 1 Seperator", "row1Sep", "text", " | ")   
    .addItem("Row 2 Seperator", "row2Sep", "text", "   ")
    .addSlider("Font size", "fontSize", {
      min: 6,
      max: 24,
      step: 1,
      defaultValue: 12,
      unit: "pt",
    })

    function formatDistance(meters, units) {
        if (units === "mi") {
            if (meters < 1609.344) return (meters * 3.280839895).toFixed(0) + " ft";
            return (meters / 1609.344).toFixed(2) + " mi";
        }
        if (units === "nm") {
            if (meters < 1852) return (meters * 3.280839895).toFixed(0) + " ft";
            return (meters / 1852).toFixed(2) + " nm";
        }
        if (meters < 1000) return meters.toFixed(0) + " m";
        return (meters / 1000).toFixed(2) + " km";
    }

    // Rate of change of the 3D distance to the target, in knots.
    // Positive means they are moving away, negative means they are moving towards.
    function formatRelativeSpeed(o) {
        const me = geofs.aircraft.instance;
        const targetLla = o.referencePoint && o.referencePoint.lla;
        if (!me || !me.rigidBody || !me.llaLocation || !targetLla) return "";
        const ve = (o.correctedVelocity && o.correctedVelocity.length >= 3)
            ? o.correctedVelocity
            : (o.lastUpdate && o.lastUpdate.ve);
        const myVel = me.rigidBody.getLinearVelocity();
        if (!ve || !myVel) return "";

        const R = 6371000;
        const DEG = Math.PI / 180;
        const mPerDeg = R * DEG;
        const myLla = me.llaLocation;

        const dNorth = (targetLla[0] - myLla[0]) * mPerDeg;
        const dEast = (targetLla[1] - myLla[1]) * mPerDeg * Math.cos((myLla[0] + targetLla[0]) * 0.5 * DEG);
        const dUp = (targetLla[2] || 0) - (myLla[2] || 0);
        const dist = Math.hypot(dNorth, dEast, dUp);
        if (dist < 1e-3) return "";

        // Target velocity [lat deg/ms, lon deg/ms, altitude m/ms].
        const tgtEast = ve[1] * 1000 * mPerDeg * Math.cos(targetLla[0] * DEG);
        const tgtNorth = ve[0] * 1000 * mPerDeg;
        const tgtUp = ve[2] * 1000;

        const relEast = myVel[0] - tgtEast;
        const relNorth = myVel[1] - tgtNorth;
        const relUp = myVel[2] - tgtUp;

        const closingMs = (relNorth * dNorth + relEast * dEast + relUp * dUp) / dist;
        const knots = Math.round(closingMs * 1.94384449) * -1; 
        return (knots > 0 ? "+" : "") + knots + " kts";
    }

    function withPrecedingWord(words, word) {
        const digits = (word.match(/\d/g) || []).length;
        const letters = (word.match(/[a-zA-Z]/g) || []).length;
        if (digits > 0 && (letters === 0 || letters <= 2)) {
            const i = words.indexOf(word);
            if (i > 0) return words[i - 1] + " " + word;
        }
        return word;
    }

    function shortenAircraftName(name) {
        if (!name) return name;
        const clean = name.replace(/\([^)]*\)/g, " ");
        let words = clean.split(/\s+/).filter(Boolean);
        if (!words.length) return name;

        // Rule 1: any word connected by hyphens
        const hyphenWords = words.filter((w) => w.includes("-"));
        if (hyphenWords.length) return hyphenWords.join(" ");

        // Rule 2: only one word with numbers
        let numWords = words.filter((w) => /\d/.test(w));
        if (numWords.length === 1) return withPrecedingWord(words, numWords[0]);

        // Split by forward slashes only after rule 2 fails
        words = clean.split(/[\s/]+/).filter(Boolean);
        numWords = words.filter((w) => /\d/.test(w));

        // Rule 3: word with the least digits, with rule 4 applied
        if (numWords.length === 1) return withPrecedingWord(words, numWords[0]);
        if (numWords.length > 1) {
            let best = numWords[0];
            let bestDigits = (best.match(/\d/g) || []).length;
            for (const w of numWords) {
                const d = (w.match(/\d/g) || []).length;
                if (d < bestDigits) {
                    best = w;
                    bestDigits = d;
                }
            }
            return withPrecedingWord(words, best);
        }

        // Rule 5: no hyphens or numbers
        return name
    }

    let updateCallsigns = function() {
        const row1Sep = labUi.get("row1Sep") ?? " | ";
        const row2Sep = labUi.get("row2Sep") ?? " - ";

        Object.values(multiplayer.visibleUsers).forEach((o) => {
            if (!o.label) return;

            if (!labUi.isEnabled) {
                o.label.text = o.callsign;
                return;
            }

            const acid = labUi.getBool("acid") ? o.acid : "";
            const cs = labUi.getBool("cs") ? o.callsign : "";
            let aircraft = labUi.getBool("aircraft") ? aircraft_codes.get(String(o.aircraft)) : "";
            if (aircraft && labUi.getBool("shortenAircraft")) aircraft = shortenAircraftName(aircraft);
            const distanceUnits = labUi.get("distanceUnits") ?? "km";
            const distance = labUi.getBool("distance") ? formatDistance(window.customMath.approxDistanceLLA(geofs.aircraft.instance.llaLocation, o.referencePoint.lla), distanceUnits) || o.distance : "";

            const airspeed = labUi.getBool("airspeed") && o.lastUpdate && o.lastUpdate.st && typeof o.lastUpdate.st.as === "number"
                ? o.lastUpdate.st.as.toFixed(0) + " kts"
                : "";

            const relSpeed = labUi.getBool("relSpeed") ? formatRelativeSpeed(o) : "";

            o.label.text = [acid, cs].filter(Boolean).join(row1Sep) + "\n" + [aircraft, distance, airspeed, relSpeed].filter(Boolean).join(row2Sep);
        })
    }

    const originalUpdate = multiplayer.update;
    multiplayer.update = function (...args) {
        const result = originalUpdate.apply(this, args);
        if (labUi.isEnabled) updateCallsigns();
        return result;
    };

    labUi.on("toggle", () => {
        if (!labUi.isEnabled) updateCallsigns();
    });

    labUi.on("fontSize:change", () => {
        const fontSize = labUi.getNumber("fontSize", 12);
        multiplayer.labelOptions.default.font = "bold " + fontSize + "pt sans-serif"
        multiplayer.labelOptions.premium.font = "bold " + fontSize + "pt sans-serif"
        multiplayer.stop();
        multiplayer.start();
    })
  }
})();
