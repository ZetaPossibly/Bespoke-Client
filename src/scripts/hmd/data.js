(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.dataLoaded) return;
    HMD.dataLoaded = true;

    const METERS_TO_FEET = 3.2808399;
    const MS_TO_KNOTS = 1.94384449;
    const TERRAIN_HAGL_FT = 2500;
    const TERRAIN_CLOSURE_FPM = -1000;
    const GEAR_HAGL_FT = 1000;
    const GEAR_MAX_KIAS = 140;

    function createSnapshot() {
        return {
            meta: {
                valid: false,
                paused: false,
                insideView: false,
                cameraMode: "",
                aircraftId: "",
                aircraftChanged: false,
            },
            caps: {
                hasAutopilot: false,
                engineCount: 0,
                engineType: "none",
                hasGear: false,
                hasFlaps: false,
                hasAirbrakes: false,
                hasVSpeeds: false,
                hasHookOrCatapult: false,
                hasFuelOnBoard: false,
            },
            attitude: {
                heading360: 0,
                heading: 0,
                pitchDeg: 0,
                rollDeg: 0,
                worldRotation: [
                    [0, 0, 0],
                    [0, 0, 0],
                    [0, 0, 0],
                ],
                lla: [0, 0, 0],
            },
            air: {
                kias: 0,
                ktas: 0,
                mach: 0,
                groundSpeedKnt: 0,
                groundTrack: 0,
                aoa: 0,
                loadFactor: 0,
                slipball: 0,
                turnRateDegSec: 0,
                fpvWorldDir: [0, 0, 0],
                fpvValid: false,
                vspeeds: {
                    VS0: null,
                    VS: null,
                    VFE: null,
                    VNO: null,
                    VNE: null,
                    VMO: null,
                    MMO: null,
                },
            },
            alt: {
                mslFt: 0,
                qnhFt: 0,
                haglFt: 0,
                groundElevFt: 0,
                verticalSpeedFpm: 0,
                groundClosureFpm: 0,
                qnhHpa: 0,
                qnhInHg: 0,
                oatC: 0,
            },
            config: {
                gearPos: 0,
                gearTarget: 0,
                flapsTarget: 0,
                flapsSteps: 0,
                airbrakesPos: 0,
                airbrakesArmed: false,
                parkingBrake: false,
                onCatapult: false,
                hookTension: 0,
            },
            warnings: {
                stall: false,
                overspeed: false,
                terrainClosure: false,
                checkGear: false,
            },
        };
    }

    const snapshot = createSnapshot();
    const vectorScratch = [0, 0, 0];
    let lastAircraftId = null;
    let lastHeading360 = null;
    let lastTimeMs = 0;

    function finiteNum(value, fallback) {
        return typeof value === "number" && Number.isFinite(value) ? value : fallback;
    }

    function normalize360(deg) {
        let value = deg % 360;
        if (value < 0) value += 360;
        return value;
    }

    function readVspeed(value) {
        return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
    }

    function resetData() {
        const caps = snapshot.caps;
        caps.hasAutopilot = false;
        caps.engineCount = 0;
        caps.engineType = "none";
        caps.hasGear = false;
        caps.hasFlaps = false;
        caps.hasAirbrakes = false;
        caps.hasVSpeeds = false;
        caps.hasHookOrCatapult = false;
        caps.hasFuelOnBoard = false;

        const attitude = snapshot.attitude;
        attitude.heading360 = 0;
        attitude.heading = 0;
        attitude.pitchDeg = 0;
        attitude.rollDeg = 0;
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) attitude.worldRotation[r][c] = 0;
        }
        attitude.lla[0] = 0;
        attitude.lla[1] = 0;
        attitude.lla[2] = 0;

        const air = snapshot.air;
        air.kias = 0;
        air.ktas = 0;
        air.mach = 0;
        air.groundSpeedKnt = 0;
        air.groundTrack = 0;
        air.aoa = 0;
        air.loadFactor = 0;
        air.slipball = 0;
        air.turnRateDegSec = 0;
        air.fpvWorldDir[0] = 0;
        air.fpvWorldDir[1] = 0;
        air.fpvWorldDir[2] = 0;
        air.fpvValid = false;
        air.vspeeds.VS0 = null;
        air.vspeeds.VS = null;
        air.vspeeds.VFE = null;
        air.vspeeds.VNO = null;
        air.vspeeds.VNE = null;
        air.vspeeds.VMO = null;
        air.vspeeds.MMO = null;

        const alt = snapshot.alt;
        alt.mslFt = 0;
        alt.qnhFt = 0;
        alt.haglFt = 0;
        alt.groundElevFt = 0;
        alt.verticalSpeedFpm = 0;
        alt.groundClosureFpm = 0;
        alt.qnhHpa = 0;
        alt.qnhInHg = 0;
        alt.oatC = 0;

        const config = snapshot.config;
        config.gearPos = 0;
        config.gearTarget = 0;
        config.flapsTarget = 0;
        config.flapsSteps = 0;
        config.airbrakesPos = 0;
        config.airbrakesArmed = false;
        config.parkingBrake = false;
        config.onCatapult = false;
        config.hookTension = 0;

        const warnings = snapshot.warnings;
        warnings.stall = false;
        warnings.overspeed = false;
        warnings.terrainClosure = false;
        warnings.checkGear = false;
    }

    function updateCaps(ac, av) {
        const caps = snapshot.caps;
        const def = ac.definition || {};
        const setup = ac.setup || {};
        const engines = Array.isArray(ac.engines) ? ac.engines : [];
        const parts = ac.parts || {};

        caps.engineCount = engines.length;
        const firstEngine = engines[0];
        caps.engineType =
            firstEngine && typeof firstEngine.engineType === "string" && firstEngine.engineType
                ? firstEngine.engineType
                : "none";
        caps.hasAutopilot = !!def.autopilot;

        let hasGearPart = false;
        let hasAirbrakePart = false;
        let hasHookPart = false;
        for (const name in parts) {
            if (!Object.prototype.hasOwnProperty.call(parts, name)) continue;
            const part = parts[name];
            if (!part) continue;
            const label = String(part.name || name).toLowerCase();
            if (label.indexOf("gear") !== -1) hasGearPart = true;
            if (
                label.indexOf("spoiler") !== -1 ||
                label.indexOf("airbrake") !== -1 ||
                label.indexOf("speedbrake") !== -1
            ) {
                hasAirbrakePart = true;
            }
            if (part.hook || part.catapult) hasHookPart = true;
        }

        caps.hasGear =
            hasGearPart ||
            "gearInitiallyUp" in setup ||
            "gearOperationAllowedOnGround" in setup;
        caps.hasAirbrakes = hasAirbrakePart;
        caps.hasFlaps =
            finiteNum(def.flapsSteps, finiteNum(av.flapsSteps, 0)) > 0;
        caps.hasHookOrCatapult = hasHookPart;

        const vspeeds = def.Vspeeds || {};
        caps.hasVSpeeds =
            finiteNum(vspeeds.VS0, 0) > 0 ||
            finiteNum(vspeeds.VS, 0) > 0 ||
            finiteNum(vspeeds.VFE, 0) > 0 ||
            finiteNum(vspeeds.VNO, 0) > 0 ||
            finiteNum(vspeeds.VNE, 0) > 0 ||
            finiteNum(vspeeds.VMO, 0) > 0 ||
            finiteNum(vspeeds.MMO, 0) > 0;
        caps.hasFuelOnBoard =
            !!av && typeof av === "object" && "fuelOnBoard" in av;
    }

    function readVec3(source, out) {
        if (!source || source.length < 3) return false;
        const x = source[0];
        const y = source[1];
        const z = source[2];
        if (
            typeof x !== "number" ||
            typeof y !== "number" ||
            typeof z !== "number" ||
            !Number.isFinite(x) ||
            !Number.isFinite(y) ||
            !Number.isFinite(z)
        ) {
            return false;
        }
        out[0] = x;
        out[1] = y;
        out[2] = z;
        return true;
    }

    function collectSnapshot(nowMs, cfg) {
        const m = snapshot.meta;
        const geofsRef = window.geofs;
        const av = geofsRef && geofsRef.animation && geofsRef.animation.values;
        const ac = geofsRef && geofsRef.aircraft && geofsRef.aircraft.instance;
        const cam = geofsRef && geofsRef.camera;
        const now =
            typeof nowMs === "number" && Number.isFinite(nowMs)
                ? nowMs
                : typeof performance !== "undefined" && typeof performance.now === "function"
                  ? performance.now()
                  : Date.now();

        m.paused = !!(geofsRef && geofsRef.pause);

        let cameraMode = "";
        if (cam && typeof cam.currentModeName === "string") cameraMode = cam.currentModeName;
        else if (av && typeof av.cameraMode === "string") cameraMode = av.cameraMode;
        m.cameraMode = cameraMode;

        if (cam && cam.currentDefinition && typeof cam.currentDefinition.insideView === "boolean") {
            m.insideView = cam.currentDefinition.insideView;
        } else {
            m.insideView = !!(av && av.insideView === true);
        }

        const valid = !!(geofsRef && av && ac && ac.object3d && ac.llaLocation);
        if (!valid) {
            m.valid = false;
            m.aircraftId = "";
            m.aircraftChanged = false;
            lastAircraftId = null;
            lastHeading360 = null;
            resetData();
            return snapshot;
        }

        const record = ac.aircraftRecord;
        const aircraftId =
            record && record.id !== undefined && record.id !== null ? String(record.id) : "";
        const aircraftChanged = aircraftId !== lastAircraftId;
        m.aircraftId = aircraftId;
        m.aircraftChanged = aircraftChanged;
        if (aircraftChanged) {
            lastAircraftId = aircraftId;
            lastHeading360 = null;
            updateCaps(ac, av);
        }

        const lla = ac.llaLocation;
        const lat = finiteNum(lla[0], NaN);
        const lon = finiteNum(lla[1], NaN);
        const altM = finiteNum(lla[2], NaN);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(altM)) {
            m.valid = false;
            m.aircraftChanged = false;
            lastAircraftId = null;
            lastHeading360 = null;
            resetData();
            return snapshot;
        }
        m.valid = true;

        const attitude = snapshot.attitude;
        attitude.lla[0] = lat;
        attitude.lla[1] = lon;
        attitude.lla[2] = altM;

        attitude.heading = finiteNum(av.heading, 0);
        attitude.heading360 = normalize360(
            finiteNum(av.heading360, attitude.heading),
        );
        attitude.pitchDeg = -finiteNum(av.atilt, 0);
        attitude.rollDeg = -finiteNum(av.aroll, 0);

        const worldRotation =
            ac.object3d.worldRotation ||
            (typeof ac.object3d.getWorldFrame === "function"
                ? ac.object3d.getWorldFrame()
                : null);
        for (let r = 0; r < 3; r++) {
            const row = worldRotation && worldRotation[r];
            for (let c = 0; c < 3; c++) {
                attitude.worldRotation[r][c] = row ? finiteNum(row[c], 0) : 0;
            }
        }

        const air = snapshot.air;
        air.kias = finiteNum(av.kias, 0);
        air.ktas = finiteNum(av.ktas, 0);
        air.mach = finiteNum(av.mach, 0);
        air.groundSpeedKnt = finiteNum(
            av.groundSpeedKnt,
            finiteNum(ac.groundSpeed, 0) * MS_TO_KNOTS,
        );
        air.groundTrack = finiteNum(av.groundTrack, 0);
        air.aoa = finiteNum(av.aoa, 0);
        air.loadFactor = finiteNum(av.loadFactor, 0);
        air.slipball = finiteNum(av.slipball, 0);
        air.vspeeds.VS0 = readVspeed(av.VS0);
        air.vspeeds.VS = readVspeed(av.VS);
        air.vspeeds.VFE = readVspeed(av.VFE);
        air.vspeeds.VNO = readVspeed(av.VNO);
        air.vspeeds.VNE = readVspeed(av.VNE);
        air.vspeeds.VMO = readVspeed(av.VMO);
        air.vspeeds.MMO = readVspeed(av.MMO);

        const heading360 = attitude.heading360;
        if (m.paused) {
            air.turnRateDegSec = 0;
            lastHeading360 = heading360;
            lastTimeMs = now;
        } else if (aircraftChanged || lastHeading360 === null) {
            air.turnRateDegSec = 0;
            lastHeading360 = heading360;
            lastTimeMs = now;
        } else {
            const dt = (now - lastTimeMs) / 1000;
            if (Number.isFinite(dt) && dt > 0) {
                let delta = ((heading360 - lastHeading360 + 540) % 360) - 180;
                if (!Number.isFinite(delta)) delta = 0;
                const rate = delta / dt;
                air.turnRateDegSec = Number.isFinite(rate) ? rate : 0;
            } else {
                air.turnRateDegSec = 0;
            }
            lastHeading360 = heading360;
            lastTimeMs = now;
        }

        if (
            !readVec3(ac.airVelocity, vectorScratch) &&
            !readVec3(ac.velocity, vectorScratch)
        ) {
            vectorScratch[0] = 0;
            vectorScratch[1] = 0;
            vectorScratch[2] = 0;
        }
        const speedComponent = Math.hypot(
            vectorScratch[0],
            vectorScratch[1],
            vectorScratch[2],
        );
        if (Number.isFinite(speedComponent) && speedComponent > 1e-6) {
            air.fpvWorldDir[0] = vectorScratch[0] / speedComponent;
            air.fpvWorldDir[1] = vectorScratch[1] / speedComponent;
            air.fpvWorldDir[2] = vectorScratch[2] / speedComponent;
            air.fpvValid = true;
        } else {
            air.fpvWorldDir[0] = 0;
            air.fpvWorldDir[1] = 0;
            air.fpvWorldDir[2] = 0;
            air.fpvValid = false;
        }

        const alt = snapshot.alt;
        alt.mslFt = finiteNum(av.altitude, altM * METERS_TO_FEET);
        alt.qnhFt = finiteNum(av.QNHFeet, 0);
        alt.haglFt = finiteNum(
            av.haglFeet,
            finiteNum(geofsRef.relativeAltitude, 0) * METERS_TO_FEET,
        );
        alt.groundElevFt = finiteNum(av.groundElevationFeet, 0);
        alt.verticalSpeedFpm = finiteNum(av.verticalSpeed, finiteNum(av.climbrate, 0));
        alt.groundClosureFpm = finiteNum(av.groundClosureSpeedFM, 0);
        alt.qnhHpa = finiteNum(av.QNH, 0);
        alt.qnhInHg = finiteNum(av.QNHHg, 0);
        alt.oatC = finiteNum(av.oat, finiteNum(av.airTemp, 0));

        const config = snapshot.config;
        config.gearPos = finiteNum(av.gearPosition, 0);
        config.gearTarget = finiteNum(av.gearTarget, 0);
        config.flapsTarget = finiteNum(av.flapsTarget, 0);
        config.flapsSteps = finiteNum(av.flapsSteps, 0);
        config.airbrakesPos = finiteNum(av.airbrakesPosition, 0);
        config.airbrakesArmed = !!av.airbrakesArmed;
        config.parkingBrake = !!av.parkingBrake;
        config.onCatapult = !!av.onCatapult;
        config.hookTension = finiteNum(av.arrestingHookTension, 0);

        const warnings = snapshot.warnings;
        const grounded = av.groundContact === 1 || av.groundContact === true;
        warnings.stall = !!av.stalling;
        warnings.overspeed = !!av.overspeed;
        warnings.terrainClosure =
            alt.haglFt < TERRAIN_HAGL_FT &&
            alt.groundClosureFpm < TERRAIN_CLOSURE_FPM;
        warnings.checkGear =
            !grounded &&
            alt.haglFt < GEAR_HAGL_FT &&
            config.gearPos > 0.5 &&
            config.flapsTarget <= 0 &&
            air.kias < GEAR_MAX_KIAS;

        return snapshot;
    }

    function resetSnapshot() {
        lastAircraftId = null;
        lastHeading360 = null;
        lastTimeMs = 0;
        snapshot.meta.valid = false;
        snapshot.meta.paused = false;
        snapshot.meta.insideView = false;
        snapshot.meta.cameraMode = "";
        snapshot.meta.aircraftId = "";
        snapshot.meta.aircraftChanged = false;
        resetData();
        return snapshot;
    }

    HMD.collectSnapshot = collectSnapshot;
    HMD.getSnapshot = () => snapshot;
    HMD.resetSnapshot = resetSnapshot;
})();
