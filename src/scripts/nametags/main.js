(function () {
  let aircraft_codes = new Map();
  console.log("Loading Aircraft Codes...");
  fetch("https://www.geo-fs.com/geofs.php")
    .then((res) => res.text())
    .then((data) => {
      let aircraftRegex = /geofs\.aircraftList\['([^']*)'\]\s*=\s*{\s*name:\s*'([^'(]*)[^']*',/g;
      let match;
      while ((match = aircraftRegex.exec(data)) !== null) {
        aircraft_codes.set(match[1], match[2].trim());
      }
      console.log("Done!");
      label_init();
    });

  function label_init() {
    const labUi = new window.BUIM("Nametags", "nametags");
    labUi
    .addSubHeading("What to show in labels")
    .addItem("Account ID", "acid", "checkbox", false)
    .addItem("Callsign", "cs", "checkbox", true)
    .addItem("Aircraft Name", "aircraft", "checkbox", false)
    .addItem("Distance", "distance", "checkbox", true)
    .addItem("Airspeed", "airspeed", "checkbox", true)
    .addItem("Row 1 Seperator", "row1Sep", "text", " | ")
    .addItem("Row 2 Seperator", "row2Sep", "text", " ")
    .addItem("Font size", "fontSize", "number", 12)

    let updateCallsigns = function() {
        multiplayer.visibleUsers.forEach((o) => {
            if (labUi.isEnabled) {
                const acid = labUi.getBool("acid") ? o.accountId : "";
                const cs = labUi.getBool("cs") ? o.callsign : "";
                const aircraft = labUi.getBool("aircraft") ? aircraft_codes.get(o.aircraft.toString()) : "";

                let distance = labUi.getBool("distance") ? (o.distance / 1000).toFixed(2) + " km" : "";
                if (distance < 1) {
                    distance = (o.distance).toFixed(0) + " m";
                }

                const airspeed = labUi.getBool("airspeed") ? o.airspeed.toFixed(0) + " kts" : "";

                o.label.text = [acid, cs].filter(Boolean).join(labUi.getString("row1Sep")) + "\n" + [aircraft, distance, airspeed].filter(Boolean).join(labUi.getString("row2Sep"));
              }

              o.label.text = o.callsig;
        })
    }

    setInterval(updateCallsigns, 1000);

    labUi.on("fontSize:change", (value) => {
        multiplayer.labelOptions.default.font = "bold " + value + "pt sans-serif"
        multiplayer.labelOptions.premium.font = "bold " + value + "pt sans-serif"
        multiplayer.stop();
        multiplayer.start();
    })
  }
})();
