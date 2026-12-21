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
            defaults: { displayMode: "FLIGHT" },
        },
        {
            id: "commercial",
            name: "Commercial HUD",
            defaults: { displayMode: "FLIGHT" },
        },
        {
            id: "rotorcraft",
            name: "Rotorcraft",
            defaults: { displayMode: "FLIGHT" },
        },
        {
            id: "custom",
            name: "Custom",
            defaults: {},
        },
    ];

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

    HMD.DISPLAY_MODES = DISPLAY_MODES;
    HMD.PROFILES = PROFILES;
    HMD.getProfile = getProfile;
    HMD.getProfileOptions = getProfileOptions;
    HMD.getDisplayModeOptions = getDisplayModeOptions;
    HMD.nextDisplayMode = nextDisplayMode;
})();
