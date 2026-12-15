/**
 * Utility: Spoiler Arming
 * -----------------------
 * Arms the spoilers in the air. On touchdown the airbrakes deploy once and the
 * arming clears. A green "SPLR ARM" label shows on the spoiler pad while armed.
 *
 * The flag lives in `geofs.animation.values.spoilerArming`, which the pad
 * overlay reads. It is NOT written through
 * `geofs.aircraft.instance.animationValue`: `geofs.animation.resetValues`
 * replaces the values object, so that alias goes stale.
 *
 * The overlay is appended to the stock `spoilers` instrument, so the orange
 * position bar at index 3 stays intact. A pad keeps the definition it was
 * built from, so `instruments.init(...)` runs once to rebuild a pad that is
 * already on screen with the new label.
 */
(function () {
    "use strict";

    const ARM_VALUE = "spoilerArming";
    const OVERLAY_ID = "bespokeSpoilerArmed";
    // Aircraft that ship no spoiler pad. The pad is added once per aircraft.
    const FORCE_PAD_AIRCRAFT = ["3292", "3054"];

    const state = {
        armed: false,
        aircraft: null, // last aircraft instance seen
        refreshedFor: null, // aircraft whose pad was rebuilt for the label
        watchTimer: 0,
        padTimer: 0,
    };

    let section = null;

    function isOn() {
        return !!section && section.isEnabled && section.getBool("spoilerArmingEnabled");
    }

    function aircraft() {
        if (typeof geofs === "undefined" || !geofs.aircraft) return null;
        return geofs.aircraft.instance || null;
    }

    function airbrakes() {
        if (typeof controls === "undefined" || !controls.airbrakes) return null;
        return controls.airbrakes;
    }

    function setArmed(on) {
        state.armed = !!on;
        if (typeof geofs === "undefined" || !geofs.animation || !geofs.animation.values) return;
        geofs.animation.values[ARM_VALUE] = state.armed ? 1 : 0;
    }

    /** Arms the spoilers. Works in the air only, with the airbrakes retracted. */
    function arm() {
        const ac = aircraft();
        const ab = airbrakes();
        if (!isOn() || state.armed || !ac || !ab) return;
        if (ac.groundContact) return;
        if (ab.position !== 0 || ab.target !== 0) return;

        // Clear the stock blue "ARMD" label so the two labels never stack.
        if (controls.setters && controls.setters.disarmAirbrakes) {
            controls.setters.disarmAirbrakes.set();
        }
        // Remember the aircraft, so the watch loop does not read it as a new one.
        state.aircraft = ac;
        setArmed(true);
    }

    /** Deploys the airbrakes once, then clears the arming. */
    function deployAndDisarm() {
        setArmed(false);
        if (controls.setters && controls.setters.setAirbrakes) {
            controls.setters.setAirbrakes.set();
        }
    }

    /** 100 ms watch: arming follows the aircraft, the airbrakes and the ground. */
    function watch() {
        const ac = aircraft();
        const ab = airbrakes();
        if (!ac || !ab) return;

        // Flight reset or aircraft change: controls.reset() zeroes the airbrakes.
        if (ac !== state.aircraft) {
            state.aircraft = ac;
            setArmed(false);
        }
        if (!state.armed) return;

        if (!isOn()) {
            setArmed(false);
            return;
        }
        // Deployed by hand or by the game: nothing left to arm.
        if (ab.position !== 0) {
            setArmed(false);
            return;
        }
        if (ac.groundContact) deployAndDisarm();
    }

    /** Appends the green "SPLR ARM" overlay to the definition, once. */
    function addIndicator() {
        if (typeof instruments === "undefined" || !instruments.definitions) return false;
        const definition = instruments.definitions.spoilers;
        if (!definition || !definition.overlay) return false;
        if (!Array.isArray(definition.overlay.overlays)) return false;

        const overlays = definition.overlay.overlays;
        if (overlays.some((overlay) => overlay && overlay.id === OVERLAY_ID)) return false;

        overlays.push({
            id: OVERLAY_ID,
            animations: [{ type: "show", value: ARM_VALUE, when: [1] }],
            class: "control-pad-dyn-label green-pad",
            text: "SPLR<br/>ARM",
            drawOrder: 1,
            anchor: { x: 0, y: 0 },
            size: { x: 50, y: 45 },
            position: { x: 0, y: 0 },
        });
        return true;
    }

    /** True when the pad on screen was built with the label. */
    function padHasLabel() {
        if (typeof instruments === "undefined" || !instruments.list) return false;
        const pad = instruments.list.spoilers;
        if (!pad || !pad.overlay || !Array.isArray(pad.overlay.children)) return false;
        return pad.overlay.children.some(
            (child) => child && child.definition && child.definition.id === OVERLAY_ID,
        );
    }

    /**
     * Adds the label to the definition, then rebuilds a pad that is already on
     * screen. A pad copies its definition when it is built, so the definition
     * alone changes nothing until `instruments.init` runs again.
     */
    function ensureIndicator() {
        addIndicator();
        const ac = aircraft();
        if (!ac || !ac.setup || !ac.setup.instruments) return;
        if (typeof instruments === "undefined" || !instruments.list) return;
        if (!instruments.list.spoilers) return; // this aircraft has no pad
        if (padHasLabel()) return;
        if (state.refreshedFor === ac) return; // one rebuild per aircraft
        state.refreshedFor = ac;
        instruments.init(ac.setup.instruments);
    }

    /** Gives the listed aircraft the stock spoiler pad, once. */
    function ensurePad() {
        const ac = aircraft();
        if (!ac || !ac.setup || !ac.setup.instruments) return;
        if (typeof instruments === "undefined" || !instruments.definitions) return;
        if (instruments.list && instruments.list.spoilers) return;
        if (ac.setup.instruments.spoilers !== undefined) return;
        if (!FORCE_PAD_AIRCRAFT.includes(String(ac.id))) return;

        addIndicator();
        ac.setup.instruments.spoilers = "";
        instruments.init(ac.setup.instruments);
    }

    /** 500 ms scan: label on the pad, pad on the aircraft. */
    function poll() {
        ensureIndicator();
        ensurePad();
    }

    function start() {
        ensureIndicator();
        ensurePad();
        if (!state.watchTimer) state.watchTimer = setInterval(watch, 100);
        if (!state.padTimer) state.padTimer = setInterval(poll, 500);
    }

    function stop() {
        setArmed(false);
        if (state.watchTimer) {
            clearInterval(state.watchTimer);
            state.watchTimer = 0;
        }
        if (state.padTimer) {
            clearInterval(state.padTimer);
            state.padTimer = 0;
        }
    }

    window.BespokeUtilities.register({
        id: "spoilerArming",
        name: "Spoiler Arming",
        init(utilitySection) {
            section = utilitySection;

            section.addItem("Enable", "spoilerArmingEnabled", "checkbox", true);
            section.addShortcut(
                "Arm Key",
                "armKey",
                "KeyZ&,false&,false&,false&,false",
                arm,
            );

            section.on("spoilerArmingEnabled:change", (enabled) => {
                if (!enabled) setArmed(false);
            });

            start();
        },
        setEnabled(enabled) {
            if (enabled) start();
            else stop();
        },
    });
})();
