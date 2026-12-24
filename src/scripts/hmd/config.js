(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.configLoaded) return;
    HMD.configLoaded = true;

    const PREFIX = "hmd";
    const DEFAULT_SHORTCUT_UNBOUND = "Unbound";
    const CUSTOM_VALUES_KEY = "customProfile";
    const OPACITY_MIGRATION_KEY = "opacityDefault50";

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
            label: "Show HMD Overlay",
            help: "Quick on/off for the HMD overlay. The checkbox beside the section title disables the whole HMD module.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "profile",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "General",
            label: "Profile",
            help: "Preset display style. Changes to profile settings switch to Custom; other options stay as you set them.",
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
            help: "Colors for HMD lines and text. Profiles change this.",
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
            help: "Brightness of HMD lines and text.",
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
            help: "Transparency of HMD lines and text. Higher is more solid.",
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
            help: "Auto follows the sun elevation.",
            options: { Day: "day", Night: "night", Auto: "auto" },
            default: "day",
            affectsProfile: false,
        },
        {
            key: "registrationMode",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Display",
            subheading: "Mode & Layout",
            label: "HMD Mode",
            help: "Helmet follows your head. Glass HUD follows the aircraft nose. Monitor fills the screen. Profiles change this.",
            options: { Helmet: "helmet", "Glass HUD": "hud", Monitor: "monitor" },
            default: "helmet",
            affectsProfile: true,
        },
        {
            key: "visorShape",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Display",
            label: "Visor Shape",
            help: "Outline shape in Helmet mode.",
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
            help: "Visor width in degrees in Helmet mode.",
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
            label: "Offset X",
            help: "Moves the visor left or right, in pixels, in Helmet mode.",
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
            label: "Offset Y",
            help: "Moves the visor up or down, in pixels, in Helmet mode.",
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
            label: "HUD FOV",
            help: "Glass HUD width in degrees in Glass HUD mode.",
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
            subheading: "Detail",
            label: "Detail Level",
            help: "Minimal shows core items only. Medium and Full add more layers. Profiles change this.",
            options: { Minimal: "MINIMAL", Medium: "MEDIUM", Full: "FULL" },
            default: "MEDIUM",
            affectsProfile: true,
        },
        {
            key: "autoPhase",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Display",
            label: "Auto Detail by Phase",
            help: "Raises detail on ground and approach. Needs Detail Level below Full.",
            default: false,
            affectsProfile: false,
        },
        {
            key: "allowFollow",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Display",
            subheading: "Camera Overrides",
            label: "Allow Follow Camera",
            help: "Keep the HMD visible in follow camera.",
            default: false,
            affectsProfile: false,
        },
        {
            key: "allowChase",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Display",
            label: "Allow Chase Camera",
            help: "Keep the HMD visible in chase camera.",
            default: false,
            affectsProfile: false,
        },
        {
            key: "allowFree",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Display",
            label: "Allow Free Camera",
            help: "Keep the HMD visible in free camera.",
            default: false,
            affectsProfile: false,
        },
        {
            key: "showHorizon",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            subheading: "Attitude",
            label: "Horizon & Ladder",
            help: "Horizon line and pitch ladder.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "ladderStep",
            type: "slider",
            buimType: "slider",
            buimGroup: "Core",
            label: "Ladder Step",
            help: "Degrees between pitch ladder lines.",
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
            help: "Dim horizon line for reference.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showBank",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Bank & Slip",
            help: "Bank angle and slip indicator.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showBoresight",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Boresight",
            help: "Aircraft nose reference marker.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showFpv",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Flight Path Vector",
            help: "Direction the aircraft is moving. Profiles change this.",
            default: true,
            affectsProfile: true,
        },
        {
            key: "showHeading",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            subheading: "Tapes",
            label: "Heading Tape",
            help: "Compass heading tape at the top.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showSpeed",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Airspeed Tape",
            help: "Airspeed tape at the left.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showAltitude",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Core",
            label: "Altitude Tape",
            help: "Altitude tape at the right.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "altRef",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Core",
            label: "Altitude Reference",
            help: "MSL: above sea level. QNH: with altimeter pressure setting. Profiles change this.",
            options: { MSL: "msl", QNH: "qnh" },
            default: "msl",
            affectsProfile: true,
        },
        {
            key: "aglThresholdFt",
            type: "slider",
            buimType: "slider",
            buimGroup: "Core",
            subheading: "Height",
            label: "AGL Box Below",
            help: "Show the AGL box when height above ground is below this value.",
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
            label: "Always Show AGL",
            help: "Show the AGL box at all heights. Profiles change this.",
            default: false,
            affectsProfile: true,
        },
        {
            key: "showAoA",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "Angle of Attack",
            help: "Angle of attack readout. Profiles change this.",
            default: true,
            affectsProfile: true,
        },
        {
            key: "showG",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "G Load",
            help: "Load factor readout in G. Profiles change this.",
            default: true,
            affectsProfile: true,
        },
        {
            key: "showTurnRate",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "Turn Rate",
            help: "Rate of heading change. Profiles change this.",
            default: true,
            affectsProfile: true,
        },
        {
            key: "showEngine",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "Engine RPM / N1",
            help: "Engine RPM or N1 readout. Profiles change this.",
            default: false,
            affectsProfile: true,
        },
        {
            key: "showDrift",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Readouts",
            label: "Drift Vector",
            help: "Shows wind drift from the aircraft heading. Profiles change this.",
            default: false,
            affectsProfile: true,
        },
        {
            key: "showWarnings",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Warnings",
            label: "On-Screen Warnings",
            help: "Master switch for all HMD warnings.",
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
            help: "Bearing and distance to the next waypoint.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showNavDataBlock",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Nav",
            label: "Nav Data Block",
            help: "Flight and waypoint data text block.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showNavCdi",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Nav",
            label: "CDI & Bugs",
            help: "Course deviation and course/heading bugs.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showNavWind",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Nav",
            label: "Wind Arrow",
            help: "Wind direction arrow. Off in Monitor mode.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "windMode",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Nav",
            label: "Wind Reference",
            help: "Relative: arrow is relative to the aircraft. True North: arrow points to true north.",
            options: { Relative: "relative", "True North": "true" },
            default: "relative",
            affectsProfile: false,
        },
        {
            key: "showNavAutopilot",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Nav",
            label: "Autopilot Mode & Bugs",
            help: "Autopilot mode text and target bugs.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showIlsScales",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Approach",
            label: "ILS Scales",
            help: "Localizer and glideslope deviation scales.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showFlightDirector",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Approach",
            label: "Flight Director",
            help: "Computed guidance bars.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showRunwayOutline",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Approach",
            label: "Runway Outline",
            help: "Runway outline from the airport database.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "showNearbyAirports",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Approach",
            label: "Nearby Airports",
            help: "Small pips for airports in range.",
            default: false,
            affectsProfile: false,
        },
        {
            key: "nearbyAirportRangeNm",
            type: "slider",
            buimType: "slider",
            buimGroup: "Approach",
            label: "Airport Range",
            help: "Maximum distance for nearby airport pips.",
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
            label: "Traffic Display",
            help: "Show multiplayer traffic in the HMD.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "trafficShowSoftTracks",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            subheading: "Symbols",
            label: "Soft Track Boxes",
            help: "Boxes around traffic that is not designated. Needs Medium detail or higher.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "trafficShowDesignated",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Designated Track Info",
            help: "Box, readouts, and status for designated tracks.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "trafficShowOffscreenCue",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Offscreen Cue",
            help: "Arrow and bearing to designated traffic outside the view.",
            default: true,
            affectsProfile: false,
        },
        {
            key: "trafficShowRangeArc",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Range Arc",
            help: "Range arc with distance marks around the view center. Needs Medium detail or higher.",
            default: false,
            affectsProfile: false,
        },
        {
            key: "trafficShowListPanel",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Track List Panel",
            help: "List of nearby tracks with callsign, range, and altitude. Needs Medium detail or higher.",
            default: false,
            affectsProfile: false,
        },
        {
            key: "trafficRangeKm",
            type: "slider",
            buimType: "slider",
            buimGroup: "Traffic",
            subheading: "Range & Altitude",
            label: "Tracking Range",
            help: "Traffic farther than this is ignored.",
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
            label: "Min Relative Alt",
            help: "Lowest altitude difference to show, relative to your aircraft.",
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
            label: "Max Relative Alt",
            help: "Highest altitude difference to show, relative to your aircraft.",
            default: 10000,
            min: -50000,
            max: 50000,
            step: 500,
            unit: " ft",
            affectsProfile: false,
        },
        {
            key: "trafficUnits",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Traffic",
            label: "Distance Units",
            help: "Units for the track list and range arc.",
            options: { Kilometres: "km", "Nautical Miles": "nm" },
            default: "km",
            affectsProfile: false,
        },
        {
            key: "trafficCallsignInclude",
            type: "text",
            buimType: "text",
            buimGroup: "Traffic",
            subheading: "Designation",
            label: "Designate Callsigns",
            help: "Blank designates all visible traffic except hidden callsigns. A track you remove stays a soft track. Use = for exact match, * and ? as wildcards.",
            placeholder: "Blank = all · =exact · * ?",
            default: "",
            affectsProfile: false,
        },
        {
            key: "trafficCallsignExclude",
            type: "text",
            buimType: "text",
            buimGroup: "Traffic",
            label: "Hide Callsigns",
            help: "Traffic with these callsigns is removed from the HMD. Use = for exact match, * and ? as wildcards. \"\" matches empty callsigns.",
            placeholder: "=Foo, \"\"",
            default: "=Foo, \"\"",
            affectsProfile: false,
        },
        {
            key: "trafficAutoNext",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Auto Select Next",
            help: "After a designated track is lost and removed, designate the next track.",
            default: false,
            affectsProfile: false,
        },
        {
            key: "trafficOcclusion",
            type: "checkbox",
            buimType: "checkbox",
            buimGroup: "Traffic",
            label: "Terrain Occlusion",
            help: "Mark designated tracks OCCLUDED when terrain blocks them.",
            default: false,
            affectsProfile: false,
        },
        {
            key: "trafficSort",
            type: "dropdown",
            buimType: "dropdown",
            buimGroup: "Traffic",
            label: "Sort Tracks By",
            help: "Order for the track list and target selection.",
            options: { "View Angle": "view", Range: "range", Callsign: "callsign" },
            default: "view",
            affectsProfile: false,
        },
        {
            key: "trafficMaxAgeSec",
            type: "slider",
            buimType: "slider",
            buimGroup: "Traffic",
            subheading: "Tracking",
            label: "Track Max Age",
            help: "Tracks older than this are dropped. Tracks older than 60% of this show as STALE.",
            default: 3.5,
            min: 1,
            max: 10,
            step: 0.5,
            unit: " s",
            affectsProfile: false,
        },
        {
            key: "trafficGhostSec",
            type: "slider",
            buimType: "slider",
            buimGroup: "Traffic",
            label: "Lost Target Hold",
            help: "How long a lost designated track stays on screen before removal.",
            default: 3,
            min: 2,
            max: 5,
            step: 0.5,
            unit: " s",
            affectsProfile: false,
        },
        {
            key: "trafficNext",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            subheading: "Traffic",
            label: "Designate Next Traffic",
            help: "Add the next available traffic target to the designations.",
            default: "KeyD&,false&,false&,false&,false",
            affectsProfile: false,
        },
        {
            key: "trafficPrev",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Designate Previous Traffic",
            help: "Add the previous available traffic target.",
            default: "Unbound",
            affectsProfile: false,
        },
        {
            key: "trafficNearest",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Designate Nearest Traffic",
            help: "Add the traffic target nearest the view center.",
            default: "Unbound",
            affectsProfile: false,
        },
        {
            key: "trafficClear",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Clear Designations",
            help: "Remove all designated targets. Auto-designation stops until you edit Designate Callsigns.",
            default: "Unbound",
            affectsProfile: false,
        },
        {
            key: "trafficPointer",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            label: "Pointer Designation",
            help: "Arm the cursor. Click a track to add or remove it. Right-click or Esc disarms.",
            default: "KeyL&,false&,false&,false&,false",
            affectsProfile: false,
        },
        {
            key: "toggleHmd",
            type: "shortcut",
            buimType: "shortcut",
            buimGroup: "Shortcuts",
            subheading: "General",
            label: "Toggle HMD",
            help: "Same as the Show HMD Overlay setting.",
            default: "KeyI&,false&,false&,false&,false",
            affectsProfile: false,
        },
    ];

    for (const def of SETTINGS_SCHEMA) {
        if (!def.help && def.key.indexOf("warn") === 0) {
            def.help = "Show the " + def.label + " warning.";
        }
    }

    const schemaByKey = new Map();
    for (const def of SETTINGS_SCHEMA) schemaByKey.set(def.key, def);

    function canReachDeclutter(cfg, rank) {
        if (cfg.autoPhase) return true;
        if (rank <= 0) return true;
        if (rank === 1) return cfg.declutter === "MEDIUM" || cfg.declutter === "FULL";
        return cfg.declutter === "FULL";
    }

    const NEEDS_MEDIUM = "Needs Detail Level Medium or Full.";

    // Give the reason why a control cannot change the HMD right now.
    // Returns null when the control is active.
    function settingInactiveReason(def, cfg) {
        const key = def.key;
        if (key === "enabled" || key === "toggleHmd") return null;
        if (cfg.enabled === false) return "Turn on Show HMD Overlay to use this.";
        if (key === "showTraffic") return null;
        if (key.indexOf("warn") === 0) {
            return cfg.showWarnings === false
                ? "Turn on On-Screen Warnings first."
                : null;
        }
        if (key.indexOf("traffic") === 0 && cfg.showTraffic === false) {
            return "Turn on Traffic Display first.";
        }
        switch (key) {
            case "trafficShowSoftTracks":
            case "trafficShowRangeArc":
            case "trafficShowListPanel":
                return canReachDeclutter(cfg, 1)
                    ? null
                    : NEEDS_MEDIUM;
            case "visorShape":
            case "visorFovDeg":
            case "offsetX":
            case "offsetY":
                return cfg.registrationMode === "helmet"
                    ? null
                    : "Only available in Helmet mode.";
            case "hudFovDeg":
                return cfg.registrationMode === "hud"
                    ? null
                    : "Only available in Glass HUD mode.";
            case "autoPhase":
                return cfg.declutter !== "FULL"
                    ? null
                    : "Detail Level is already Full.";
            case "ladderStep":
            case "ghostHorizon":
                return cfg.showHorizon !== false
                    ? null
                    : "Turn on Horizon & Ladder first.";
            case "altRef":
            case "aglAlways":
                return cfg.showAltitude !== false
                    ? null
                    : "Turn on Altitude Tape first.";
            case "aglThresholdFt":
                if (cfg.showAltitude === false)
                    return "Turn on Altitude Tape first.";
                return cfg.aglAlways === true
                    ? "Turn off Always Show AGL first."
                    : null;
            case "showDrift":
                return cfg.showBoresight !== false ||
                    cfg.showFpv !== false ||
                    cfg.showSpeed !== false
                    ? null
                    : "Turn on Boresight, Flight Path Vector, or Airspeed Tape first.";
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
                return canReachDeclutter(cfg, 1)
                    ? null
                    : NEEDS_MEDIUM;
            case "showNavWind":
                if (cfg.registrationMode === "monitor")
                    return "Wind Arrow is off in Monitor mode.";
                return canReachDeclutter(cfg, 1)
                    ? null
                    : NEEDS_MEDIUM;
            case "windMode":
                if (cfg.registrationMode === "monitor")
                    return "Wind Arrow is off in Monitor mode.";
                if (cfg.showNavWind === false)
                    return "Turn on Wind Arrow first.";
                return canReachDeclutter(cfg, 1)
                    ? null
                    : NEEDS_MEDIUM;
            case "showNearbyAirports":
                return canReachDeclutter(cfg, 2)
                    ? null
                    : "Needs Detail Level Full.";
            case "nearbyAirportRangeNm":
                if (cfg.showNearbyAirports !== true)
                    return "Turn on Nearby Airports first.";
                return canReachDeclutter(cfg, 2)
                    ? null
                    : "Needs Detail Level Full.";
            default:
                return null;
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
                open: meta.open === true,
                id,
            });
            this._groups.set(id, handle);
            return handle;
        }

        _mount(def) {
            const group = this._ensureGroup(def.buimGroup);
            if (def.subheading) group.addSubHeading(def.subheading);
            const defaultValue = fallbackValue(def);
            const extra = { help: def.help, placeholder: def.placeholder };
            switch (def.buimType) {
                case "checkbox":
                    group.addItem(
                        def.label,
                        def.key,
                        "checkbox",
                        defaultValue,
                        extra,
                    );
                    break;
                case "text":
                case "number":
                    group.addItem(
                        def.label,
                        def.key,
                        def.buimType,
                        defaultValue,
                        extra,
                    );
                    break;
                case "dropdown":
                    group.addDropdown(
                        def.label,
                        def.key,
                        def.options || {},
                        defaultValue,
                        extra,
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
                        help: def.help,
                    });
                    break;
                case "color":
                    group.addColor(def.label, def.key, defaultValue, extra);
                    break;
                case "shortcut":
                    group.addShortcut(def.label, def.key, defaultValue, extra);
                    break;
                default:
                    console.error(
                        `[HMD] Unknown setting type "${def.type}" for "${def.key}".`,
                    );
                    return false;
            }
            const row =
                typeof group.getRow === "function"
                    ? group.getRow(def.key)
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
            return def.type !== "shortcut" && def.affectsProfile === true;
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
            if (this.cfg.trafficAltMinFt > this.cfg.trafficAltMaxFt) {
                const min = this.cfg.trafficAltMinFt;
                this.cfg.trafficAltMinFt = this.cfg.trafficAltMaxFt;
                this.cfg.trafficAltMaxFt = min;
            }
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
            for (const def of SETTINGS_SCHEMA) {
                const row = this._rows.get(def.key);
                if (!row || typeof row.setAvailability !== "function") continue;
                const reason = settingInactiveReason(def, this.cfg);
                row.setAvailability(reason === null, reason || "");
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
            if (key === "trafficAltMinFt" && next > this.cfg.trafficAltMaxFt) {
                this._applySettingChange(
                    schemaByKey.get("trafficAltMaxFt"),
                    next,
                );
            } else if (
                key === "trafficAltMaxFt" &&
                next < this.cfg.trafficAltMinFt
            ) {
                this._applySettingChange(
                    schemaByKey.get("trafficAltMinFt"),
                    next,
                );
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
