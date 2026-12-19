(function () {
  "use strict";

  const vizURL = typeof getUrl === "function" ? getUrl("scripts/waypoint viz/viz.js") : null;

  function getUIConfig(vizUi) {
    return {
      showPoints: vizUi.getBool("showPoints"),
      showLabels: vizUi.getBool("showLabels"),
      showPath: vizUi.getBool("showPath"),
      showHeadingArrows: vizUi.getBool("showHeadingArrows"),
      labelShowBackground: vizUi.getBool("labelShowBackground"),
      pointOutlineWidth: vizUi.getNumber("pointOutlineWidth", 1),

      pathColorMode: vizUi.get("pathColorMode"),
      pathStyle: vizUi.get("pathStyle"),
      pathWidth: vizUi.getNumber("pathWidth", 3),
      pathAlpha: vizUi.getNumber("pathAlpha", 0.8),
      pathClampToGround: vizUi.getBool("pathClampToGround"),

      heightReference: vizUi.get("heightReference"),
      terrainOffsetMeters: vizUi.getNumber("terrainOffsetMeters", 10),
    };
  }

  function applyConfig(viz, vizUi) {
    viz.configure(getUIConfig(vizUi));
  }

  function handleAutoSync(viz, vizUi) {
    if (vizUi.isEnabled && vizUi.getBool("autoSync")) {
      viz.startAutoSync();
    } else {
      viz.stopAutoSync();
    }
  }

  function init() {
    if (typeof window.BUIM === "undefined") {
      console.error("[WaypointVisualizerUI] BUIM was not loaded.");
      return;
    }

    const vizUi = new window.BUIM("Waypoint Visualizer", "wpviz");

    const displayGroup = vizUi.addCollapsible("Display Controls", { open: true });
    displayGroup
      .addItem("Show Waypoint Points", "showPoints", "checkbox", true)
      .addItem("Show Waypoint Labels", "showLabels", "checkbox", true)
      .addItem("Show Flight Path", "showPath", "checkbox", true)
      .addItem("Show Heading Arrows", "showHeadingArrows", "checkbox", false)
      .addItem("Label Background", "labelShowBackground", "checkbox", true)
      .addSlider("Point Outline Width", "pointOutlineWidth", {
        min: 0.5,
        max: 5,
        step: 0.5,
        defaultValue: 1,
        unit: "px",
      });

    const pathGroup = vizUi.addCollapsible("Path Settings", { open: true });
    pathGroup
      .addDropdown(
        "Path Color Mode",
        "pathColorMode",
        {
          "By Waypoint Type": "byType",
          "Solid Color": "solid",
        },
        "byType",
      )
      .addDropdown(
        "Path Line Style",
        "pathStyle",
        {
          Solid: "solid",
          Dashed: "dashed",
        },
        "dashed",
      )
      .addSlider("Path Width", "pathWidth", {
        min: 1,
        max: 10,
        step: 1,
        defaultValue: 3,
        unit: "px",
      })
      .addSlider("Path Opacity", "pathAlpha", {
        min: 0,
        max: 1,
        step: 0.05,
        defaultValue: 0.8,
        format: (v) => v.toFixed(2),
      })
      .addItem("Clamp Path to Ground", "pathClampToGround", "checkbox", false);

    const altitudeGroup = vizUi.addCollapsible("Altitude & Elevation", { open: true });
    altitudeGroup
      .addDropdown(
        "Height Reference",
        "heightReference",
        {
          "Absolute (MSL)": "absolute",
          "Relative to Ground": "relative",
          "Clamp to Ground": "clamp",
        },
        "absolute",
      )
      .addSlider("Terrain Offset", "terrainOffsetMeters", {
        min: 0,
        max: 100,
        step: 1,
        defaultValue: 10,
        unit: "m",
      });

    const syncGroup = vizUi.addCollapsible("Sync Settings", { open: true });
    syncGroup.addItem("Auto Sync Route", "autoSync", "checkbox", true);

    const actionsGroup = vizUi.addCollapsible("Actions", { open: true });
    actionsGroup.addButtonRow([
      {
        label: "Zoom to Route",
        onClick: () => {
          if (window.viz) {geofs.camera.set(4); window.viz.zoomTo(2.0);} // set to free cam then move
        },
      },
      {
        label: "Force Refresh Waypoints",
        onClick: () => {
          if (window.viz) {
            window.viz.setWaypoints(GeoFSWaypointVisualizer.getFlightPlanWaypoints());
          }
        },
      },
    ]);

    GeoFSWaypointVisualizer.fromGeoFS().then((viz) => {
      window.viz = viz;

      applyConfig(viz, vizUi);
      handleAutoSync(viz, vizUi);
      viz.setVisible(vizUi.isEnabled);

      const settingsKeys = [
        "showPoints",
        "showLabels",
        "showPath",
        "showHeadingArrows",
        "labelShowBackground",
        "pointOutlineWidth",
        "pathColorMode",
        "pathStyle",
        "pathWidth",
        "pathAlpha",
        "pathClampToGround",
        "heightReference",
        "terrainOffsetMeters",
      ];

      settingsKeys.forEach((key) => {
        vizUi.on(`${key}:change`, () => applyConfig(viz, vizUi));
      });

      vizUi.on("autoSync:change", () => handleAutoSync(viz, vizUi));

      vizUi.on("toggle", (enabled) => {
        viz.setVisible(enabled);
        if (enabled) {
          handleAutoSync(viz, vizUi);
        } else {
          viz.stopAutoSync();
        }
      });

      vizUi.on("reset", () => {
        setTimeout(() => {
          applyConfig(viz, vizUi);
          handleAutoSync(viz, vizUi);
          viz.setVisible(vizUi.isEnabled);
        }, 100);
      });
    });
  }

  const bootstrap = async () => {
    if (typeof GeoFSWaypointVisualizer === "undefined" && vizURL && typeof addCode === "function") {
      await addCode(vizURL);
    }
    init();
  };

  setTimeout(bootstrap, 10);
})();
