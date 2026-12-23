(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.profilesLoaded) return;
    HMD.profilesLoaded = true;

    const PROFILES = [
        {
            id: "military",
            name: "Military Fast-Jet",
            defaults: {
                palette: "phosphorGreen",
                registrationMode: "helmet",
                declutter: "MEDIUM",
                showFpv: true,
                showAoA: true,
                showG: true,
                showTurnRate: true,
                showEngine: false,
                showDrift: false,
                aglAlways: false,
                showNearbyAirports: false,
                altRef: "msl",
            },
        },
        {
            id: "commercial",
            name: "Commercial HUD",
            defaults: {
                palette: "civilHighContrast",
                registrationMode: "hud",
                declutter: "FULL",
                showFpv: false,
                showAoA: false,
                showG: false,
                showTurnRate: false,
                showEngine: false,
                showDrift: false,
                aglAlways: false,
                showNearbyAirports: false,
                altRef: "msl",
            },
        },
        {
            id: "rotorcraft",
            name: "Rotorcraft",
            defaults: {
                palette: "crispWhite",
                registrationMode: "helmet",
                declutter: "FULL",
                showFpv: true,
                showAoA: false,
                showG: true,
                showTurnRate: true,
                showEngine: true,
                showDrift: true,
                aglAlways: true,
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

    HMD.PROFILES = PROFILES;
    HMD.getProfile = getProfile;
    HMD.getProfileOptions = getProfileOptions;
    HMD.resolveFlightPhase = resolveFlightPhase;
    HMD.resolveEffectiveDeclutter = resolveEffectiveDeclutter;
})();
