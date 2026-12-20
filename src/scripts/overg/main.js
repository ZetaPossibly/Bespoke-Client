(async function () {
    "use strict";

    const shaderURL = getUrl(geofs.version === "3.9" ? "scripts/overg/3.9overlay.glsl" : "scripts/overg/4.0overlay.glsl");
    let shaderSource;
    try {
        const response = await fetch(shaderURL);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        shaderSource = await response.text();
    } catch (err) {
        console.error("OverG: failed to load shader.", err);
        alert("OverG: could not load the shader. Refresh the page to try again.");
        return;
    }
    geofs["overgOverlay.glsl"] = shaderSource;

    const overgUi = new window.BUIM("OverG Shaders", "overg");

    overgUi
        .addItem("Cockpit Only", "cockpitOnly", "checkbox", true)
        .addItem("OverG Enabled", "overEnabled", "checkbox", true)
        .addItem("UnderG Enabled", "underEnabled", "checkbox", true)
        .addSlider("Base G Tolerance", "gTol", {
            min: -5,
            max: 15,
            step: 0.5,
            defaultValue: 5,
            unit: "G",
        })
        .addSlider("Base Neg-G Tolerance", "negGTol", {
            min: -10,
            max: 0,
            step: 0.5,
            defaultValue: -2,
            unit: "G",
        })
        .addSubHeading("Assistive Techniques (for fighters)")
        .addItem("Wear G-Suit (+1.5G Tol)", "gSuitEnabled", "checkbox", true)
        .addItem(
            "Anti-G Straining Maneuver Trained (+3.0G Tol)",
            "agsmEnabled",
            "checkbox",
            true,
        )

    function getUpdatedConf() {
        return {
            baseTolerance: overgUi.getNumber("gTol", 5.0),
            gSuitBonus: overgUi.getBool("gSuitEnabled") ? 1.5 : 0,
            agsmBonus: overgUi.getBool("agsmEnabled") ? 3.0 : 0,

            // Humans tolerate far less -G than +G.
            negBaseTolerance: overgUi.getNumber("negGTol", -2.0),
            cockpitOnly: overgUi.getBool("cockpitOnly"),
            overEnabled: overgUi.getBool("overEnabled"),
            underEnabled: overgUi.getBool("underEnabled"),

            // Aviation-medicine tuning, not exposed in the UI.
            posSaturationRange: 2.5, // G past tolerance to reach full blackout
            negSaturationRange: 1.5, // vascular engorgement is quicker than +Gz greyout
            onsetPenaltyPerGs: 0.35, // +Gz tolerance lost per G/s; rapid onset outruns the baroreceptor reflex
            onsetPenaltyMax: 2.5, // matches centrifuge data on rapid-onset tolerance loss
            blackoutAttackTau: 1.2, // s, greyout/tunnel closing in
            blackoutReleaseTau: 2.5, // s, cerebral reperfusion lag
            redoutAttackTau: 0.35, // s, ocular vascular engorgement is fast
            redoutReleaseTau: 1.5, // s
        };
    }

    let G_CONFIG = getUpdatedConf();

    [
        "cockpitOnly",
        "overEnabled",
        "underEnabled",
        "gTol",
        "negGTol",
        "gSuitEnabled",
        "agsmEnabled",
    ].forEach((key) => {
        overgUi.on(`${key}:change`, () => {
            G_CONFIG = getUpdatedConf();
        });
    });

    function clamp01(x) {
        return Math.max(0, Math.min(1, x));
    }

    // Asymmetric exponential approach: separate time constants for building the
    // effect up and letting it recover.
    function approach(current, target, attackTau, releaseTau, dt) {
        const tau = target > current ? attackTau : releaseTau;
        const alpha = 1 - Math.exp(-dt / Math.max(tau, 0.0001));
        return current + (target - current) * alpha;
    }

    let lastG = 1.0; // previous frame's G, for onset rate (dG/dt)
    let blackoutLevel = 0;
    let redoutLevel = 0;

    function getGState() {
        let dt = window.gameDeltaTime;
        if (!(dt > 0)) dt = 0.016;
        dt = Math.min(dt, 0.1);

        // loadFactor can be undefined or NaN during plane spawn/reset.
        const rawG = geofs?.animation?.values?.loadFactor;
        let currentG = typeof rawG === "number" && !Number.isNaN(rawG) ? rawG : 1.0;

        // Clamp extreme physics glitches (crash/respawn spikes).
        currentG = Math.max(-15.0, Math.min(25.0, currentG));

        // Only +Gz gets the rapid-onset tolerance penalty.
        const onsetRate = Math.max(0, (currentG - lastG) / dt);
        lastG = currentG;

        const onsetPenalty = Math.min(
            onsetRate * G_CONFIG.onsetPenaltyPerGs,
            G_CONFIG.onsetPenaltyMax,
        );
        const effTolerancePos =
            G_CONFIG.baseTolerance +
            G_CONFIG.gSuitBonus +
            G_CONFIG.agsmBonus -
            onsetPenalty;
        const effToleranceNeg = G_CONFIG.negBaseTolerance;

        const posExcess = Math.max(0, currentG - effTolerancePos);
        const negExcess = Math.max(0, effToleranceNeg - currentG);

        const targetBlackout = G_CONFIG.overEnabled
            ? clamp01(posExcess / G_CONFIG.posSaturationRange)
            : 0;
        const targetRedout = G_CONFIG.underEnabled
            ? clamp01(negExcess / G_CONFIG.negSaturationRange)
            : 0;

        blackoutLevel = approach(
            blackoutLevel,
            targetBlackout,
            G_CONFIG.blackoutAttackTau,
            G_CONFIG.blackoutReleaseTau,
            dt,
        );
        redoutLevel = approach(
            redoutLevel,
            targetRedout,
            G_CONFIG.redoutAttackTau,
            G_CONFIG.redoutReleaseTau,
            dt,
        );

        const uiActive =
            overgUi.isEnabled &&
            (!G_CONFIG.cockpitOnly ||
                geofs?.animation?.values?.view === "cockpit");

        return {
            blackout: uiActive ? blackoutLevel : 0,
            redout: uiActive ? redoutLevel : 0,
        };
    }

    geofs.fx.overg = {
        create: function () {
            geofs.fx.overg.shader = new Cesium.PostProcessStage({
                fragmentShader: geofs["overgOverlay.glsl"],
                uniforms: {
                    blackoutStrength: 0.0,
                    redoutStrength: 0.0,
                },
            });
            geofs.api.viewer.scene.postProcessStages.add(geofs.fx.overg.shader);
        },
        update: function () {
            const state = getGState();
            geofs.fx.overg.shader.uniforms.blackoutStrength = state.blackout;
            geofs.fx.overg.shader.uniforms.redoutStrength = state.redout;
        },
    };

    geofs.fx.overg.create();

    geofs.api.viewer.scene.preRender.addEventListener(() => {
        geofs.fx.overg.update();
    });

    setInterval(() => {
        if (geofs.api.viewer.scene.postProcessStages._activeStages.at(-1) !== geofs.fx.overg.shader) {
            geofs.api.viewer.scene.postProcessStages.remove(geofs.fx.overg.shader);
            geofs.fx.overg.create();
        }
    }, 1000); // keep the shader last in case adv atmo renders after it
})();
