(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.configLoaded) return;
    HMD.configLoaded = true;

    const PREFIX = "hmd";
    const DEFAULT_SHORTCUT_UNBOUND = "Unbound";
    const CUSTOM_VALUES_KEY = "customProfile";
    const OPACITY_MIGRATION_KEY = "opacityDefault50";
    const CUSTOM_EXCLUDED_KEYS = { profile: true, enabled: true };

    const GROUPS = [
        { id: "General", label: "General", open: true },
        { id: "Display", label: "Display", open: false },
        { id: "Core", label: "Flight Instruments", open: false },
        { id: "Readouts", label: "Readouts", open: false },
        { id: "Warnings", label: "Warnings", open: false },
        { id: "Nav", label: "Navigation", open: false },
        { id: "Approach", label: "Approach", open: false },
        { id: "Traffic", label: "Traffic", open: false },
        { id: "Shortcuts", label: "Shortcuts", open: false },
    ];

    const PALETTE_OPTIONS =
        typeof HMD.getPaletteOptions === "function"
            ? HMD.getPaletteOptions()
            : {
                  "Phosphor Green": "phosphorGreen",
                  "Crisp White": "crispWhite",
                  "Civil High Contrast": "civilHighContrast",
                  "Night Amber": "nightAmber",
              };

    const SETTINGS_SCHEMA = [
        {
            key: "enabled",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "General",
            label: "HMD Enabled",
            default: true,
            affectsProfile: false,
        },
        {
            key: "profile",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "General",
            label: "Profile",
            options: HMD.getProfileOptions(),
            default: "military",
            affectsProfile: false,
        },
        {
            key: "palette",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "General",
            label: "Palette",
            options: PALETTE_OPTIONS,
            default: "phosphorGreen",
            affectsProfile: true,
        },
        {
            key: "brightness",
            type: "slider",
            buimType: "slider",
            buimGroup: "General",
            label: "Brightness",
            default: 100,
            min: 50,
            max: 150,
            step: 5,
            unit: "%",
            affectsProfile: false,
        },
        {
            key: "opacity",
            type: "slider",
            buimType: "slider",
            buimGroup: "General",
            label: "Opacity",
            default: 50,
            min: 30,
            max: 100,
            step: 5,
            unit: "%",
            affectsProfile: false,
        },
        {
            key: "dayNight",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "General",
            label: "Day / Night",
            options: { Day: "day", Night: "night", Auto: "auto" },
            default: "day",
            affectsProfile: false,
        },
        {
            key: "registrationMode",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Display",
            label: "Registration Mode",
            options: { Helmet: "helmet", HUD: "hud", Monitor: "monitor" },
            default: "helmet",
            affectsProfile: true,
        },
        {
            key: "visorShape",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Display",
            label: "Visor Shape",
            options: { "Rounded Rect": "roundRect", Circle: "circle" },
            default: "roundRect",
            affectsProfile: false,
        },
        {
            key: "visorFovDeg",
            type: "slider",
            buimType: "slider",
            buimGroup: "Display",
            label: "Visor FOV",
            default: 50,
            min: 20,
            max: 120,
            step: 1,
            unit: "°",
            affectsProfile: false,
        },
        {
            key: "offsetX",
            type: "slider",
            buimType: "slider",
            buimGroup: "Display",
            label: "Position Offset X",
            default: 0,
            min: -400,
            max: 400,
            step: 5,
            unit: " px",
            affectsProfile: false,
        },
        {
            key: "offsetY",
            type: "slider",
            buimType: "slider",
            buimGroup: "Display",
            label: "Position Offset Y",
            default: 0,
            min: -400,
            max: 400,
            step: 5,
            unit: " px",
            affectsProfile: false,
        },
        {
            key: "hudFovDeg",
            type: "slider",
            buimType: "slider",
            buimGroup: "Display",
            label: "HUD Glass FOV",
            default: 40,
            min: 20,
            max: 80,
            step: 1,
            unit: "°",
            affectsProfile: false,
        },
        {
            key: "declutter",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Display",
            label: "Declutter",
            options: { Minimal: "MINIMAL", Medium: "MEDIUM", Full: "FULL" },
            default: "MEDIUM",
            affectsProfile: true,
        },
        {
            key: "autoPhase",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Display",
            label: "Auto Phase Declutter",
            default: false,
            affectsProfile: false,
        },
        {
            key: "allowFollow",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Display",
            label: "Allow Follow Camera",
            default: false,
            affectsProfile: false,
        },
        {
            key: "allowChase",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Display",
            label: "Allow Chase Camera",
            default: false,
            affectsProfile: false,
        },
        {
            key: "allowFree",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Display",
            label: "Allow Free Camera",
            default: false,
            affectsProfile: false,
        },
        {
            key: "showHorizon",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Horizon & Pitch Ladder",
            default: true,
            affectsProfile: false,
        },
        {
            key: "ladderStep",
            type: "slider",
            buimType: "slider",
            buimGroup: "Core",
            label: "Pitch Ladder Step",
            default: 5,
            min: 5,
            max: 10,
            step: 5,
            unit: "°",
            affectsProfile: false,
        },
        {
            key: "ghostHorizon",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Ghost Horizon",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showBank",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Bank & Slip",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showBoresight",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Boresight",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showFpv",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Flight Path Vector",
            default: true,
            affectsProfile: true,
        },
        {
            key: "showHeading",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Heading Tape",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showSpeed",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Airspeed Tape",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showAltitude",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Altitude Tape",
            default: true,
            affectsProfile: false,
        },
        {
            key: "altRef",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Core",
            label: "Altitude Reference",
            options: { MSL: "msl", QNH: "qnh" },
            default: "msl",
            affectsProfile: true,
        },
        {
            key: "aglThresholdFt",
            type: "slider",
            buimType: "slider",
            buimGroup: "Core",
            label: "AGL Box Threshold",
            default: 2500,
            min: 500,
            max: 5000,
            step: 100,
            unit: " ft",
            affectsProfile: false,
        },
        {
            key: "aglAlways",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Show AGL Always",
            default: false,
            affectsProfile: true,
        },
        {
            key: "showAoA",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "Show AoA",
            default: true,
            affectsProfile: true,
        },
        {
            key: "showG",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "Show G",
            default: true,
            affectsProfile: true,
        },
        {
            key: "showTurnRate",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "Show Turn Rate",
            default: true,
            affectsProfile: true,
        },
        {
            key: "showEngine",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "Show RPM / N1",
            default: false,
            affectsProfile: true,
        },
        {
            key: "showDrift",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "Show Drift Vector",
            default: false,
            affectsProfile: true,
        },
        {
            key: "showWarnings",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "On-Screen Warnings",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnPullUp",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Pull Up",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnTerrainPullUp",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Terrain / Pull Up",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnTerrain",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Terrain",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnOverspeed",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Overspeed",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnSinkRate",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Sink Rate",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnDontSink",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Don't Sink",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnTooLowGear",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Too Low Gear",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnTooLowFlaps",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Too Low Flaps",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnTooLowTerrain",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Too Low Terrain",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnGlideslope",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Glideslope",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnBankAngle",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Bank Angle",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnTakeoffConfig",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Takeoff Config",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnCheckGear",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Check Gear",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnApDisconnect",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Autopilot Disconnect",
            default: true,
            affectsProfile: false,
        },
        {
            key: "warnCallout",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "Altitude Callouts",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showNavWaypoint",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Nav",
            label: "Waypoint Cue",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showNavDataBlock",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Nav",
            label: "Nav Data Block",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showNavCdi",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Nav",
            label: "CDI & Course/Heading Bug",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showNavWind",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Nav",
            label: "Wind Arrow",
            default: true,
            affectsProfile: false,
        },
        {
            key: "windMode",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Nav",
            label: "Wind Arrow Reference",
            options: { Relative: "relative", True: "true" },
            default: "relative",
            affectsProfile: false,
        },
        {
            key: "showNavAutopilot",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Nav",
            label: "Autopilot FMA & Target Bugs",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showIlsScales",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Approach",
            label: "ILS Scales",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showFlightDirector",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Approach",
            label: "Computed Flight Director",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showRunwayOutline",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Approach",
            label: "Database Runway Outline",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showNearbyAirports",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Approach",
            label: "Nearby Airport Pips",
            default: false,
            affectsProfile: false,
        },
        {
            key: "nearbyAirportRangeNm",
            type: "slider",
            buimType: "slider",
            buimGroup: "Approach",
            label: "Airport Pip Range",
            default: 20,
            min: 5,
            max: 60,
            step: 5,
            unit: " NM",
            affectsProfile: false,
        },
        {
            key: "showTraffic",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Traffic Symbology",
            default: true,
            affectsProfile: false,
        },
        {
            key: "trafficShowSoftTracks",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Soft Track Boxes",
            default: true,
            affectsProfile: false,
        },
        {
            key: "trafficShowDesignated",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Designated Track Info",
            default: true,
            affectsProfile: false,
        },
        {
            key: "trafficShowOffscreenCue",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Offscreen Track Cue",
            default: true,
            affectsProfile: false,
        },
        {
            key: "trafficShowRangeArc",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Range Arc",
            default: false,
            affectsProfile: false,
        },
        {
            key: "trafficShowListPanel",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Track List Panel",
            default: false,
            affectsProfile: false,
        },
        {
            key: "trafficRangeKm",
            type: "slider",
            buimType: "slider",
            buimGroup: "Traffic",
            label: "Tracking Range",
            default: 50,
            min: 5,
            max: 50,
            step: 1,
            unit: " km",
            affectsProfile: false,
        },
        {
            key: "trafficAltMinFt",
            type: "slider",
            buimType: "slider",
            buimGroup: "Traffic",
            label: "Min Relative Altitude",
            default: -10000,
            min: -50000,
            max: 50000,
            step: 500,
            unit: " ft",
            affectsProfile: false,
        },
        {
            key: "trafficAltMaxFt",
            type: "slider",
            buimType: "slider",
            buimGroup: "Traffic",
            label: "Max Relative Altitude",
            default: 10000,
            min: -50000,
            max: 50000,
            step: 500,
            unit: " ft",
            affectsProfile: false,
        },
        {
            key: "trafficCallsignInclude",
            type: "text",
            buimType: "text",
            buimGroup: "Traffic",
            label: "Callsign Include (Empty = All, =exact, * ?)",
            default: "",
            affectsProfile: false,
        },
        {
            key: "trafficCallsignExclude",
            type: "text",
            buimType: "text",
            buimGroup: "Traffic",
            label: "Callsign Exclude (=exact, * ?)",
            default: "=Foo, \"\"",
            affectsProfile: false,
        },
        {
            key: "trafficAircraftInclude",
            type: "text",
            buimType: "text",
            buimGroup: "Traffic",
            label: "Aircraft Type Filter",
            default: "",
            affectsProfile: false,
        },
        {
            key: "trafficShowAdsb",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Include ADS-B Traffic",
            default: true,
            affectsProfile: false,
        },
        {
            key: "trafficHideGround",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Hide Ground Traffic (ADS-B)",
            default: false,
            affectsProfile: false,
        },
        {
            key: "trafficMaxAgeSec",
            type: "slider",
            buimType: "slider",
            buimGroup: "Traffic",
            label: "Track Max Age",
            default: 3.5,
            min: 1,
            max: 10,
            step: 0.5,
            unit: " s",
            affectsProfile: false,
        },
        {
            key: "trafficAdsbMaxAgeSec",
            type: "slider",
            buimType: "slider",
            buimGroup: "Traffic",
            label: "ADS-B Max Age",
            default: 15,
            min: 5,
            max: 60,
            step: 1,
            unit: " s",
            affectsProfile: false,
        },
        {
            key: "trafficGhostSec",
            type: "slider",
            buimType: "slider",
            buimGroup: "Traffic",
            label: "Lost Ghost Hold",
            default: 3,
            min: 2,
            max: 5,
            step: 0.5,
            unit: " s",
            affectsProfile: false,
        },
        {
            key: "trafficAutoNext",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Auto-Select Next After Lost",
            default: false,
            affectsProfile: false,
        },
        {
            key: "trafficOcclusion",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Terrain Occlusion (Designated)",
            default: false,
            affectsProfile: false,
        },
        {
            key: "trafficSort",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Traffic",
            label: "Track Sort Order",
            options: { "View Angle": "view", Range: "range", Callsign: "callsign" },
            default: "view",
            affectsProfile: false,
        },
        {
            key: "trafficUnits",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Traffic",
            label: "Range Units",
            options: { Kilometres: "km", "Nautical Miles": "nm" },
            default: "km",
            affectsProfile: false,
        },
        {
            key: "trafficNext",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Add Next Traffic Target",
            default: "KeyD&,false&,false&,false&,false",
            affectsProfile: false,
        },
        {
            key: "trafficPrev",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Add Previous Traffic Target",
            default: "Unbound",
            affectsProfile: false,
        },
        {
            key: "trafficNearest",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Add Nearest Traffic Target",
            default: "Unbound",
            affectsProfile: false,
        },
        {
            key: "trafficClear",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Clear Traffic Designations",
            default: "Unbound",
            affectsProfile: false,
        },
        {
            key: "trafficPointer",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Armed Pointer Toggle Designation",
            default: "KeyL&,false&,false&,false&,false",
            affectsProfile: false,
        },
        {
            key: "toggleHmd",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Toggle HMD",
            default: "KeyI&,false&,false&,false&,false",
            affectsProfile: false,
        },
    ];

    const schemaByKey = new Map();
    for (const def of SETTINGS_SCHEMA) schemaByKey.set(def.key, def);

    function canReachDeclutter(cfg, rank) {
        if (cfg.autoPhase) return true;
        if (rank <= 0) return true;
        if (rank === 1) return cfg.declutter === "MEDIUM" || cfg.declutter === "FULL";
        return cfg.declutter === "FULL";
    }

    // Hide controls that cannot change the HMD in the current configuration.
    function settingActive(def, cfg) {
        const key = def.key;
        if (key === "enabled" || key === "toggleHmd") return true;
        if (cfg.enabled === false) return false;
        if (key === "showTraffic") return true;
        if (key.indexOf("warn") === 0) return cfg.showWarnings !== false;
        if (key.indexOf("traffic") === 0 && cfg.showTraffic === false) return false;
        switch (key) {
            case "trafficShowSoftTracks":
            case "trafficShowRangeArc":
            case "trafficShowListPanel":
                return canReachDeclutter(cfg, 1);
            case "trafficAdsbMaxAgeSec":
            case "trafficHideGround":
                return cfg.trafficShowAdsb !== false;
            case "visorShape":
            case "visorFovDeg":
            case "offsetX":
            case "offsetY":
                return cfg.registrationMode === "helmet";
            case "hudFovDeg":
                return cfg.registrationMode === "hud";
            case "autoPhase":
                return cfg.declutter !== "FULL";
            case "ladderStep":
            case "ghostHorizon":
                return cfg.showHorizon !== false;
            case "altRef":
            case "aglAlways":
                return cfg.showAltitude !== false;
            case "aglThresholdFt":
                return cfg.showAltitude !== false && cfg.aglAlways !== true;
            case "showDrift":
                return (
                    cfg.showBoresight !== false ||
                    cfg.showFpv !== false ||
                    cfg.showSpeed !== false
                );
            case "showAoA":
            case "showG":
            case "showTurnRate":
            case "showEngine":
            case "showNavWaypoint":
            case "showNavDataBlock":
            case "showNavCdi":
            case "showNavAutopilot":
            case "showIlsScales":
            case "showFlightDirector":
            case "showRunwayOutline":
                return canReachDeclutter(cfg, 1);
            case "showNavWind":
                return (
                    cfg.registrationMode !== "monitor" &&
                    canReachDeclutter(cfg, 1)
                );
            case "windMode":
                return (
                    cfg.registrationMode !== "monitor" &&
                    cfg.showNavWind !== false &&
                    canReachDeclutter(cfg, 1)
                );
            case "showNearbyAirports":
                return canReachDeclutter(cfg, 2);
            case "nearbyAirportRangeNm":
                return cfg.showNearbyAirports === true && canReachDeclutter(cfg, 2);
            default:
                return true;
        }
    }

    function normalizeHex(raw) {
        const match = /^#?([0-9a-f]{6})$/i.exec(String(raw ?? "").trim());
        return match ? "#" + match[1].toLowerCase() : null;
    }

    function fallbackValue(def) {
        if (def.default !== undefined) return def.default;
        switch (def.type) {
            case "checkbox":
                return false;
            case "dropdown": {
                const values = Object.values(def.options || {});
                return values.length > 0 ? String(values[0]) : "";
            }
            case "slider":
            case "number":
                return Number.isFinite(def.min) ? def.min : 0;
            case "color":
                return "#ffffff";
            case "shortcut":
                return DEFAULT_SHORTCUT_UNBOUND;
            default:
                return "";
        }
    }

    function normalizeValue(def, raw) {
        const fallback = fallbackValue(def);
        switch (def.type) {
            case "checkbox": {
                if (typeof raw === "boolean") return raw;
                const text = String(raw).toLowerCase();
                if (text === "true" || text === "1") return true;
                if (text === "false" || text === "0") return false;
                return fallback === true || fallback === "true";
            }
            case "dropdown": {
                const value = String(raw);
                const options = def.options || {};
                for (const optionValue of Object.values(options)) {
                    if (String(optionValue) === value) return value;
                }
                const fallbackText = String(fallback);
                for (const optionValue of Object.values(options)) {
                    if (String(optionValue) === fallbackText)
                        return fallbackText;
                }
                const values = Object.values(options);
                return values.length > 0 ? String(values[0]) : fallbackText;
            }
            case "slider": {
                const n = typeof raw === "number" ? raw : parseFloat(raw);
                const fallbackNumber = Number(fallback);
                let value = Number.isFinite(n)
                    ? n
                    : Number.isFinite(fallbackNumber)
                      ? fallbackNumber
                      : 0;
                if (Number.isFinite(def.min)) value = Math.max(def.min, value);
                if (Number.isFinite(def.max)) value = Math.min(def.max, value);
                return value;
            }
            case "number": {
                const n = typeof raw === "number" ? raw : parseFloat(raw);
                if (Number.isFinite(n)) return n;
                const fallbackNumber = Number(fallback);
                return Number.isFinite(fallbackNumber) ? fallbackNumber : 0;
            }
            case "color":
                return normalizeHex(raw) ?? normalizeHex(fallback) ?? "#ffffff";
            case "shortcut": {
                const text = String(raw ?? "").trim();
                return text.length > 0
                    ? text
                    : String(fallback || DEFAULT_SHORTCUT_UNBOUND);
            }
            default:
                return raw === undefined || raw === null
                    ? String(fallback)
                    : String(raw);
        }
    }

    function registerSettings(entries) {
        const list = Array.isArray(entries) ? entries : [entries];
        const added = [];
        for (const entry of list) {
            if (
                !entry ||
                typeof entry.key !== "string" ||
                entry.key.length === 0
            ) {
                console.error(
                    "[HMD] registerSettings: each setting needs a key.",
                    entry,
                );
                continue;
            }
            if (schemaByKey.has(entry.key)) {
                console.error(
                    `[HMD] registerSettings: duplicate key "${entry.key}".`,
                );
                continue;
            }
            const type = entry.type || "checkbox";
            const def = Object.assign(
                {
                    type,
                    buimType: entry.buimType || type,
                    buimGroup: entry.buimGroup || "General",
                    label: entry.label || entry.key,
                    affectsProfile: false,
                },
                entry,
            );
            if (def.type === "shortcut" && def.default === undefined) {
                def.default = DEFAULT_SHORTCUT_UNBOUND;
            }
            SETTINGS_SCHEMA.push(def);
            schemaByKey.set(def.key, def);
            added.push(def);
        }
        if (added.length > 0 && HMD.configStore)
            HMD.configStore.addSettings(added);
        return added;
    }

    class ConfigStore {
        constructor(section) {
            if (!section)
                throw new Error("HMD.ConfigStore requires a BUIM section.");
            this.section = section;
            this.cfg = {};
            this._customValues = {};
            this._listeners = new Map();
            this._groups = new Map();
            this._rows = new Map();
            this._unsubs = [];
            this._attached = false;
            this._buildUi();
            this._load();
            HMD.configStore = this;
        }

        _ensureGroup(id) {
            if (this._groups.has(id)) return this._groups.get(id);
            let meta = null;
            for (const group of GROUPS) {
                if (group.id === id) {
                    meta = group;
                    break;
                }
            }
            if (!meta) meta = { id, label: id, open: false };
            const handle = this.section.addCollapsible(meta.label, {
                open: meta.open,
            });
            this._groups.set(id, handle);
            return handle;
        }

        _mount(def) {
            const group = this._ensureGroup(def.buimGroup);
            const defaultValue = fallbackValue(def);
            switch (def.buimType) {
                case "checkbox":
                    group.addItem(def.label, def.key, "checkbox", defaultValue);
                    break;
                case "text":
                case "number":
                    group.addItem(
                        def.label,
                        def.key,
                        def.buimType,
                        defaultValue,
                    );
                    break;
                case "dropdown":
                    group.addDropdown(
                        def.label,
                        def.key,
                        def.options || {},
                        defaultValue,
                    );
                    break;
                case "slider":
                    group.addSlider(def.label, def.key, {
                        min: Number.isFinite(def.min) ? def.min : 0,
                        max: Number.isFinite(def.max) ? def.max : 100,
                        step: Number.isFinite(def.step) ? def.step : 1,
                        defaultValue: defaultValue,
                        unit: def.unit || "",
                        format: def.format,
                    });
                    break;
                case "color":
                    group.addColor(def.label, def.key, defaultValue);
                    break;
                case "shortcut":
                    group.addShortcut(def.label, def.key, defaultValue);
                    break;
                default:
                    console.error(
                        `[HMD] Unknown setting type "${def.type}" for "${def.key}".`,
                    );
                    return false;
            }
            const root =
                typeof this.section.getElement === "function"
                    ? this.section.getElement()
                    : null;
            const control = root
                ? root.querySelector('[id="' + PREFIX + ":" + def.key + '"]')
                : null;
            const row =
                control && typeof control.closest === "function"
                    ? control.closest(".buim-row")
                    : null;
            this._rows.set(def.key, row);
            return true;
        }

        _buildUi() {
            for (const def of SETTINGS_SCHEMA) this._mount(def);
        }

        _readStored(def) {
            const stored = this.section.get(def.key);
            return normalizeValue(
                def,
                stored === null ? fallbackValue(def) : stored,
            );
        }

        _isCustomSetting(def) {
            return (
                def.type !== "shortcut" &&
                !CUSTOM_EXCLUDED_KEYS[def.key]
            );
        }

        _captureCustom() {
            const snapshot = {};
            for (const def of SETTINGS_SCHEMA) {
                if (this._isCustomSetting(def))
                    snapshot[def.key] = this.cfg[def.key];
            }
            return snapshot;
        }

        _storeCustom(snapshot) {
            this._customValues = snapshot;
            this.section.set(CUSTOM_VALUES_KEY, JSON.stringify(snapshot));
        }

        _snapshotCustom() {
            this._storeCustom(this._captureCustom());
        }

        _effectivePresetValue(def, preset) {
            if (
                preset &&
                preset.defaults &&
                Object.prototype.hasOwnProperty.call(preset.defaults, def.key)
            ) {
                return normalizeValue(def, preset.defaults[def.key]);
            }
            return normalizeValue(def, fallbackValue(def));
        }

        _loadCustomValues() {
            let stored = null;
            try {
                const raw = this.section.get(CUSTOM_VALUES_KEY);
                const parsed = raw ? JSON.parse(raw) : null;
                if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
                    stored = parsed;
            } catch (err) {
                stored = null;
            }
            const custom = {};
            for (const def of SETTINGS_SCHEMA) {
                if (!this._isCustomSetting(def)) continue;
                if (stored && Object.prototype.hasOwnProperty.call(stored, def.key)) {
                    custom[def.key] = normalizeValue(def, stored[def.key]);
                } else {
                    custom[def.key] = this.cfg[def.key];
                }
            }
            this._customValues = custom;
        }

        _migrateDefaults() {
            if (this.section.get(OPACITY_MIGRATION_KEY) !== null) return;
            const storedProfile = this.section.get("profile");
            const storedOpacity = this.section.get("opacity");
            if (
                storedProfile !== "custom" &&
                storedOpacity !== null &&
                Number(storedOpacity) === 100
            ) {
                this.section.set("opacity", 50);
            }
            this.section.set(OPACITY_MIGRATION_KEY, "1");
        }

        _load() {
            this._migrateDefaults();
            for (const def of SETTINGS_SCHEMA)
                this.cfg[def.key] = this._readStored(def);
            this._loadCustomValues();
            if (this.cfg.profile === "custom") {
                this._snapshotCustom();
            } else {
                const preset =
                    typeof HMD.getProfile === "function"
                        ? HMD.getProfile(this.cfg.profile)
                        : null;
                let differsFromPreset = false;
                if (preset) {
                    for (const def of SETTINGS_SCHEMA) {
                        if (!this._isCustomSetting(def)) continue;
                        if (
                            this.cfg[def.key] !==
                            this._effectivePresetValue(def, preset)
                        ) {
                            differsFromPreset = true;
                            break;
                        }
                    }
                }
                if (differsFromPreset) {
                    this.cfg.profile = "custom";
                    this._snapshotCustom();
                }
            }
            this.syncToBuim();
            this._updateVisibility();
        }

        _subscribe(def) {
            const unsubscribe = this.section.on(`${def.key}:change`, (raw) => {
                this._handleControlChange(def.key, raw);
            });
            this._unsubs.push(unsubscribe);
        }

        addSettings(defs) {
            for (const def of defs) {
                this._mount(def);
                this.cfg[def.key] = this._readStored(def);
                this.section.set(def.key, this.cfg[def.key]);
                if (this._attached) this._subscribe(def);
            }
            this._updateVisibility();
        }

        syncToBuim() {
            for (const def of SETTINGS_SCHEMA)
                this.section.set(def.key, this.cfg[def.key]);
        }

        _updateVisibility() {
            const groupCounts = new Map();
            for (const def of SETTINGS_SCHEMA) {
                const active = settingActive(def, this.cfg);
                const row = this._rows.get(def.key);
                if (row) row.style.display = active ? "" : "none";
                if (active) {
                    groupCounts.set(
                        def.buimGroup,
                        (groupCounts.get(def.buimGroup) || 0) + 1,
                    );
                }
            }
            for (const [id, handle] of this._groups) {
                const groupEl =
                    typeof handle.getElement === "function"
                        ? handle.getElement()
                        : null;
                if (!groupEl) continue;
                groupEl.style.display =
                    (groupCounts.get(id) || 0) > 0 ? "" : "none";
            }
        }

        attach() {
            if (this._attached) return;
            // BUIM controls stay editable while the section is disabled, so
            // storage can move ahead of cfg. Reload before subscribing again.
            this._load();
            this._attached = true;
            for (const def of SETTINGS_SCHEMA) this._subscribe(def);
            this._unsubs.push(
                this.section.on("reset", () => this._handleReset()),
            );
        }

        detach() {
            if (!this._attached) return;
            this._attached = false;
            for (const unsubscribe of this._unsubs) {
                if (typeof unsubscribe === "function") unsubscribe();
            }
            this._unsubs = [];
        }

        _handleControlChange(key, raw) {
            const def = schemaByKey.get(key);
            if (!def) return;
            if (key === "profile") {
                this.applyProfile(raw);
                return;
            }
            this._applySettingChange(def, raw);
        }

        _applySettingChange(def, raw) {
            const key = def.key;
            const next = normalizeValue(def, raw);
            if (this.cfg[key] === next) return next;
            const customSetting = this._isCustomSetting(def);
            const switchToCustom = customSetting && this.cfg.profile !== "custom";
            this.cfg[key] = next;
            this.section.set(key, next);
            if (customSetting) {
                if (switchToCustom) this.cfg.profile = "custom";
                this._snapshotCustom();
                if (switchToCustom) {
                    this.syncToBuim();
                    this._emit("profile", "custom");
                }
            }
            this._updateVisibility();
            this._emit(key, next);
            return next;
        }

        _handleReset() {
            for (const def of SETTINGS_SCHEMA) {
                this.cfg[def.key] = normalizeValue(def, fallbackValue(def));
            }
            this._customValues = this._captureCustom();
            this.syncToBuim();
            this._updateVisibility();
        }

        applyProfile(profileId) {
            const profileDef = schemaByKey.get("profile");
            const id = profileDef
                ? normalizeValue(profileDef, profileId)
                : String(profileId);
            const preset =
                typeof HMD.getProfile === "function"
                    ? HMD.getProfile(id)
                    : null;
            const changed = [];
            if (this.cfg.profile !== id) {
                this.cfg.profile = id;
                changed.push(["profile", id]);
            }
            for (const def of SETTINGS_SCHEMA) {
                if (!this._isCustomSetting(def)) continue;
                let next;
                if (id === "custom") {
                    next = normalizeValue(
                        def,
                        Object.prototype.hasOwnProperty.call(
                            this._customValues,
                            def.key,
                        )
                            ? this._customValues[def.key]
                            : this.cfg[def.key],
                    );
                } else if (preset) {
                    next = this._effectivePresetValue(def, preset);
                } else {
                    continue;
                }
                if (this.cfg[def.key] !== next) {
                    this.cfg[def.key] = next;
                    changed.push([def.key, next]);
                }
            }
            this.syncToBuim();
            this._updateVisibility();
            for (const [key, value] of changed) this._emit(key, value);
            return this.cfg.profile;
        }

        set(key, value) {
            if (key === "profile") return this.applyProfile(value);
            const def = schemaByKey.get(key);
            if (!def) return undefined;
            return this._applySettingChange(def, value);
        }

        on(key, fn) {
            if (typeof fn !== "function") return () => {};
            let listeners = this._listeners.get(key);
            if (!listeners) {
                listeners = new Set();
                this._listeners.set(key, listeners);
            }
            listeners.add(fn);
            return () => {
                listeners.delete(fn);
                if (listeners.size === 0) this._listeners.delete(key);
            };
        }

        _emit(key, value) {
            const listeners = this._listeners.get(key);
            if (!listeners) return;
            for (const fn of listeners) {
                try {
                    fn(value);
                } catch (err) {
                    console.error(
                        `[HMD] Config listener for "${key}" failed:`,
                        err,
                    );
                }
            }
        }
    }

    HMD.SETTINGS_PREFIX = PREFIX;
    HMD.SETTINGS_GROUPS = GROUPS;
    HMD.SETTINGS_SCHEMA = SETTINGS_SCHEMA;
    HMD.ConfigStore = ConfigStore;
    HMD.createConfigStore = (section) => new ConfigStore(section);
    HMD.registerSettings = registerSettings;
    HMD.normalizeSetting = normalizeValue;
})();
