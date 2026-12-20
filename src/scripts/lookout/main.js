(function () {
    let config = {
        pitch: {
            enabled: true,
            min: -80,
            max: 170,
        },
        yaw: {
            enabled: true,
            min: -160,
            max: 160,
        },
        roll: {
            enabled: true,
            min: -100,
            max: 100,
        },
        leftRight: {
            enabled: true,
            min: -0.5,
            max: 0.5,
        },
        // forwardBackward: { // To the keen eyes code peepers and to the AIs who are editing this code for some dumahh, no the forward backward movement does NOT work. And even when it did work, it wasnt very usable.
        //   enabled: true,
        //   min: -0.5,
        //   max: 0.5,
        // },
        upDown: {
            enabled: true,
            min: -0.4,
            max: 0.2,
        },
        algorithm: window.bespokeClient.data.jeelizModels.default,
    };

    // ─── Silk instances ────────────────────────────────────────────────────────
    let pitchSilk = new Silk(0, {
        min: config.pitch.min,
        max: config.pitch.max,
    });
    let yawSilk = new Silk(0, { min: config.yaw.min, max: config.yaw.max });
    let rollSilk = new Silk(0, { min: config.roll.min, max: config.roll.max });
    let leftRightSilk = new Silk(0, {
        min: config.leftRight.min,
        max: config.leftRight.max,
    });
    //let forwardBackwardSilk = new Silk(0, { min: config.forwardBackward.min, max: config.forwardBackward.max });
    let upDownSilk = new Silk(0, {
        min: config.upDown.min,
        max: config.upDown.max,
    });

    const rotationalAxes = [pitchSilk, yawSilk, rollSilk];
    const positionalAxes = [leftRightSilk, upDownSilk]; // forwardBackwardSilk

    geofs.camera.setRotation = function (e, t, a) {
        // fix default geofs falsy error when inputing 0 values
        var o = geofs.camera.definitions[geofs.camera.currentModeName];

        return "follow" == geofs.camera.currentModeName ||
            "fixed" == geofs.camera.currentModeName
            ? ((o.orientations.current[0] = e ?? o.orientations.last[0]),
              (o.orientations.current[1] = t ?? o.orientations.last[1]),
              (o.orientations.current[2] = a ?? o.orientations.last[2]),
              !0)
            : "cockpit" == geofs.camera.currentModeName &&
                  ((o.orientations.current[0] = e ?? o.orientations.last[0]),
                  (o.orientations.current[1] = t ?? o.orientations.last[1]),
                  (o.orientations.current[2] = a ?? o.orientations.last[2]),
                  (geofs.camera.hasMoved = !0),
                  !0);
    };

    const lookoutUi = new window.BUIM("Lookout Headtracking", "lookout")
        .addSlider("Rotational Sensitivity", "RotationalSensitivity", {
            min: 50,
            max: 500,
            step: 10,
            defaultValue: 200,
        })
        .addSlider("Positional Sensitivity", "PositionalSensitivity", {
            min: 0,
            max: 2,
            step: 0.05,
            defaultValue: 0,
        })
        .addButton("Calibrate Positional", () => {
            positionalAxes.forEach((axis) => {
                setTimeout(() => {axis.calibrate()}, 1000)
            })
        })
        .addSlider("Snappiness", "snappiness", {
            min: 1,
            max: 50,
            step: 1,
            defaultValue: 10,
        })
        .addSlider("Angle Hold Radius", "deadzone", {
            min: 0,
            max: 50,
            step: 1,
            defaultValue: 15,
        });

    const levelHorizonUi = lookoutUi.addCollapsible(
        "Level Horizon Assist",
        { open: false },
    );
    levelHorizonUi
        .addItem("Enabled", "LHEnabled", "checkbox", false)
        .addSlider("Max Angle", "LHAngle", {
            min: 0,
            max: 90,
            step: 1,
            defaultValue: 45,
            unit: "°",
        });

    let update_settings = function () {
        const smoothSpeed = lookoutUi.getNumber("snappiness", 10);
        const deadzone = lookoutUi.getNumber("deadzone", 15);
        const rotSens = lookoutUi.getNumber("RotationalSensitivity", 200);
        const posSens = lookoutUi.getNumber("PositionalSensitivity", 0);

        rotationalAxes.forEach((axis) => {
            axis.speed = smoothSpeed;
            axis.radius = deadzone;
            axis.sensitivity = rotSens;
        });
        positionalAxes.forEach((axis) => {
            axis.speed = smoothSpeed;
            axis.sensitivity = posSens;
            // no deadzone for positonal
        });
    };

    update_settings();

    [
        "RotationalSensitivity",
        "PositionalSensitivity",
        "snappiness",
        "deadzone",
    ].forEach((key) => lookoutUi.on(`${key}:change`, update_settings));

    lookoutUi.on("toggle", () => {
        if (geofs.camera.currentModeName == "cockpit") {
            geofs.camera.setPosition(0, 0, 0);
            geofs.camera.setRotation(0, 0, 0);
        }
    });

    const removeCanvas = function (canvas = window.jeelizCanvas) {
        if (!canvas) return;
        canvas.remove();
        if (window.jeelizCanvas === canvas) window.jeelizCanvas = null;
    };

    const addCanvas = function (id) {
        removeCanvas();
        document.getElementById(id)?.remove();
        window.jeelizCanvas = document.createElement("canvas");
        window.jeelizCanvas.id = id;
        window.jeelizCanvas.width = 500;
        window.jeelizCanvas.height = 500;
        window.jeelizCanvas.style.display = "none";
        document.body.appendChild(window.jeelizCanvas);
        return window.jeelizCanvas;
    };

    let currentLHRoll = 0;

    const getLHRoll = function () {
        if (!lookoutUi.getBool("LHEnabled")) {
            currentLHRoll = 0;
            return 0;
        }

        const maxLHAngle = lookoutUi.getNumber("LHAngle", 45);
        // keep angle same to prevent wierd roll things
        const headOverrideAngle = maxLHAngle // parseFloat(lookoutUi.get("LHHeadRoll")) || 45;

        const aircraftRoll = geofs.animation.values.aroll || 0;
        const headRoll = rollSilk.get() || 0;
        const headYaw = yawSilk.get() || 0;

        // Horizon correction from aircraft roll
        const clampedAircraftRoll = Math.max(
            -maxLHAngle,
            Math.min(maxLHAngle, aircraftRoll),
        );

        const baseCorrection = -clampedAircraftRoll;

        // Reduce correction when looking sideways
        const yawRad = (headYaw * Math.PI) / 180;
        const yawFactor = Math.max(0, Math.cos(yawRad));

        // Reduce correction as head rolls
        const headTiltRatio = Math.min(
            1,
            Math.abs(headRoll) / Math.max(1, headOverrideAngle),
        );

        const headOverrideFactor = 1 - headTiltRatio;

        // Final target
        const targetLHRoll = baseCorrection * yawFactor * headOverrideFactor;

        // Smooth transition
        const lerpAlpha = 0.3;

        currentLHRoll += (targetLHRoll - currentLHRoll) * lerpAlpha;

        return currentLHRoll;
    };

    // Reads smoothed Silk values and applies them to the camera.
    const applyTransformsToCamera = function () {
        geofs.camera.setRotation(
            yawSilk.get(),
            pitchSilk.get(),
            rollSilk.get() + getLHRoll(),
        );

        //const degToRad = Math.PI / 180;
        // // aircraft details
        // const roll = geofs.animation.values.aroll * degToRad;
        // const pitch = geofs.animation.values.atilt * degToRad;
        // const heading = geofs.animation.values.heading * degToRad;

        // local camera movement inputs
        const right = leftRightSilk.get();
        //const forward = forwardBackwardSilk.get();
        const up = upDownSilk.get();

        const v = [right, 0, up];

        geofs.camera.setOffsets(...v);
    };

    const catchError = function (error) {
        if (!error) {
            return;
        }
        alert("An error occurred: " + error);
    };

    let mouseDownOrientation = null;
    geofs.api.viewer.scene.preRender.addEventListener(() => {
        const dt = window.gameDeltaTime || 0;

        // 1. Capture orientation when mouse click STARTS (clone array by value)
        if (mouseDownOrientation === null && controls.mouse.down) {
            mouseDownOrientation = [
                ...geofs.camera.currentDefinition.orientations.current,
            ];
        }

        // 2. Ignore head tracking updates while actively dragging with mouse
        if (controls.mouse.down) {
            return;
        }

        // 3. Mouse released -> compute shift and accumulate into calibration
        if (mouseDownOrientation) {
            const currentOrient =
                geofs.camera.currentDefinition.orientations.current;

            let change = [
                mouseDownOrientation[0] - currentOrient[0],
                mouseDownOrientation[1] - currentOrient[1],
                mouseDownOrientation[2] - currentOrient[2],
            ];
            mouseDownOrientation = null;

            yawSilk.setCalibrationValue(yawSilk.calibrationValue + change[0]);
            pitchSilk.setCalibrationValue(
                pitchSilk.calibrationValue + change[1],
            );
            rollSilk.setCalibrationValue(rollSilk.calibrationValue + change[2]);

            yawSilk.current = currentOrient[0];
            pitchSilk.current = currentOrient[1];
            rollSilk.current = currentOrient[2];
        }

        rotationalAxes.forEach((axis) => axis.update());
        positionalAxes.forEach((axis) => axis.update());

        if (geofs.camera.currentModeName == "cockpit" && lookoutUi.isEnabled)
            applyTransformsToCamera();
    });

    let visibilityChangeListener;
    const init = function () {
        let hasInit = false;
        setInterval(function () {
            if (
                geofs.camera.currentModeName == "cockpit" &&
                lookoutUi.isEnabled
            ) {
                if (!hasInit) {
                    console.log("Initialising Jeeliz...");
                    JEELIZFACEFILTER.init({
                        canvasId: addCanvas("jeeFaceFilterCanvas").id,
                        NNCPath: config.algorithm,
                        maxFacesDetected: 1,

                        antialias: false,
                        nExpressions: 0,
                        scanSettings: {
                            nScaleLevels: 2, // Default is 2. Reduces the scale levels scanned.
                            nDetectsPerLoopRange: [2, 4], // Default is [2, 6]. Limits neural net loops per frame.
                            isCleanGLStateAtEachIteration: false,
                        },

                        callbackReady: catchError,
                        callbackTrack: function (detectState) {
                            pitchSilk.setTarget(-detectState.rx);
                            yawSilk.setTarget(-detectState.ry);
                            rollSilk.setTarget(-detectState.rz);
                            leftRightSilk.setTarget(-detectState.x);
                            //forwardBackwardSilk.setTarget(detectState.s);s
                            upDownSilk.setTarget(detectState.y);
                        },
                    });
                    JEELIZFACEFILTER.toggle_pause(false);

                    setTimeout(() => {
                        [...rotationalAxes, ...positionalAxes].forEach((axis) =>
                            axis.calibrate(),
                        );
                    }, 500);

                    // pause processing completely when the canvas is hidden
                    visibilityChangeListener = () => {
                        JEELIZFACEFILTER.toggle_pause(document.hidden);
                    };
                    document.addEventListener(
                        "visibilitychange",
                        visibilityChangeListener,
                    );

                    hasInit = true;
                }
            } else if (hasInit) {
                if (visibilityChangeListener) {
                    document.removeEventListener(
                        "visibilitychange",
                        visibilityChangeListener,
                    );
                    visibilityChangeListener = null;
                }
                const canvas = window.jeelizCanvas;
                try {
                    JEELIZFACEFILTER.destroy();
                } finally {
                    removeCanvas(canvas);
                    hasInit = false;
                }
            }
        }, 1000);
    };
    init();
})();
