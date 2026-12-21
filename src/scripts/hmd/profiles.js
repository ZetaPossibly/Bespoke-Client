(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.profilesLoaded) return;
    HMD.profilesLoaded = true;

    const DISPLAY_MODES = [
        { id: "FLIGHT", label: "Flight" },
        { id: "NAV", label: "Navigation" },
        { id: "APPROACH", label: "Approach" },
        { id: "TRAFFIC", label: "Traffic" },
        { id: "SYSTEMS", label: "Systems" },
        { id: "CUSTOM", label: "Custom" },
    ];

    const PROFILES = [
        {
            id: "military",
            name: "Military Fast-Jet",
            defaults: {
                displayMode: "FLIGHT",
                palette: "phosphorGreen",
                registrationMode: "helmet",
                declutter: "MEDIUM",
                showFpv: true,
                showEnergyCaret: true,
                showAoA: true,
                showG: true,
                showTurnRate: true,
                showVspeeds: false,
                showConfig: true,
                showEngine: false,
                showDrift: false,
                aglAlways: false,
                showTorqueNote: false,
                showNearbyAirports: false,
                altRef: "msl",
            },
        },
        {
            id: "commercial",
            name: "Commercial HUD",
            defaults: {
                displayMode: "FLIGHT",
                palette: "civilHighContrast",
                registrationMode: "hud",
                declutter: "FULL",
                showFpv: false,
                showEnergyCaret: false,
                showAoA: false,
                showG: false,
                showTurnRate: false,
                showVspeeds: true,
                showConfig: true,
                showEngine: false,
                showDrift: false,
                aglAlways: false,
                showTorqueNote: false,
                showNearbyAirports: false,
                altRef: "msl",
            },
        },
        {
            id: "rotorcraft",
            name: "Rotorcraft",
            defaults: {
                displayMode: "FLIGHT",
                palette: "crispWhite",
                registrationMode: "helmet",
                declutter: "FULL",
                showFpv: true,
                showEnergyCaret: false,
                showAoA: false,
                showG: true,
                showTurnRate: true,
                showVspeeds: false,
                showConfig: true,
                showEngine: true,
                showDrift: true,
                aglAlways: true,
                showTorqueNote: true,
                showNearbyAirports: false,
                altRef: "msl",
            },
        },
        {
            id: "custom",
            name: "Custom",
            defaults: {},
        },
    ];

    const DECLUTTER_RANK = { MINIMAL: 0, MEDIUM: 1, FULL: 2 };

    function getProfile(id) {
        for (const profile of PROFILES) {
            if (profile.id === id) return profile;
        }
        return null;
    }

    function getProfileOptions() {
        const options = {};
        for (const profile of PROFILES) options[profile.name] = profile.id;
        return options;
    }

    function getDisplayModeOptions() {
        const options = {};
        for (const mode of DISPLAY_MODES) options[mode.label] = mode.id;
        return options;
    }

    function nextDisplayMode(current) {
        for (let i = 0; i < DISPLAY_MODES.length; i++) {
            if (DISPLAY_MODES[i].id === current) {
                return DISPLAY_MODES[(i + 1) % DISPLAY_MODES.length].id;
            }
        }
        return DISPLAY_MODES[0].id;
    }

    function resolveFlightPhase(snap) {
        if (!snap || !snap.meta || !snap.meta.valid) return "cruise";
        const alt = snap.alt || {};
        const air = snap.air || {};
        const config = snap.config || {};
        const hagl = typeof alt.haglFt === "number" && Number.isFinite(alt.haglFt) ? alt.haglFt : 0;
        const gs = typeof air.groundSpeedKnt === "number" && Number.isFinite(air.groundSpeedKnt) ? air.groundSpeedKnt : 0;
        const gearDown = config.gearPos < 0.5;
        const flapsOut = config.flapsTarget > 0;
        if (hagl < 100 || (gs < 30 && hagl < 300)) return "ground";
        if (hagl < 3000 || (gearDown && snap.caps && snap.caps.hasGear) || flapsOut) return "approach";
        return "cruise";
    }

    function resolveEffectiveDeclutter(cfg, snap) {
        const requested = cfg && typeof cfg.declutter === "string" ? cfg.declutter : "MEDIUM";
        let rank = Object.prototype.hasOwnProperty.call(DECLUTTER_RANK, requested)
            ? DECLUTTER_RANK[requested]
            : DECLUTTER_RANK.MEDIUM;
        if (cfg && cfg.autoPhase) {
            const phase = resolveFlightPhase(snap);
            const phaseRank = phase === "ground" ? 1 : phase === "approach" ? 2 : 0;
            if (phaseRank > rank) rank = phaseRank;
        }
        return rank <= 0 ? "MINIMAL" : rank === 1 ? "MEDIUM" : "FULL";
    }

    HMD.DISPLAY_MODES = DISPLAY_MODES;
    HMD.PROFILES = PROFILES;
    HMD.getProfile = getProfile;
    HMD.getProfileOptions = getProfileOptions;
    HMD.getDisplayModeOptions = getDisplayModeOptions;
    HMD.nextDisplayMode = nextDisplayMode;
    HMD.resolveFlightPhase = resolveFlightPhase;
    HMD.resolveEffectiveDeclutter = resolveEffectiveDeclutter;
})();
