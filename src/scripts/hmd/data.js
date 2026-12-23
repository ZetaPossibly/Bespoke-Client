(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.dataLoaded) return;
    HMD.dataLoaded = true;

    const METERS_TO_FEET = 3.2808399;
    const MS_TO_KNOTS = 1.94384449;
    const GEAR_HAGL_FT = 1000;
    const GEAR_MAX_KIAS = 140;
    const GLIDE_DOT_DEG = 0.15;
    const AP_DISCONNECT_WARN_MS = 3000;
    const CALLOUT_WARN_MS = 1600;
    const RUNWAY_QUERY_MS = 500;
    const AIRPORT_QUERY_MS = 1000;
    const AIRPORT_CAP = 8;
    const RUNWAY_CAP = 8;
    // geofs.runways.nearRunways holds runwayNumberLimit (6) entries; keep scratch headroom.
    const RUNWAY_SCAN_CAP = 16;
    const ILS_RANGE_M = 33000;
    const GLIDE_SLOPE_RAD = 3 * (Math.PI / 180);
    const EARTH_RADIUS_M = 6371000;
    const METERS_PER_NM = 1852;
    const DEG2RAD = Math.PI / 180;
    const RAD2DEG = 180 / Math.PI;
    const GLIDE_EXTEND_M = 10000;
    const NIGHT_SUN_ELEVATION_DEG = -0.833;
    const CLOCK_REFRESH_MS = 500;

    function haversineMeters(lat1, lon1, lat2, lon2) {
        const p1 = lat1 * DEG2RAD;
        const p2 = lat2 * DEG2RAD;
        const dp = (lat2 - lat1) * DEG2RAD;
        const dl = (lon2 - lon1) * DEG2RAD;
        const sLat = Math.sin(dp / 2);
        const sLon = Math.sin(dl / 2);
        const a = sLat * sLat + Math.cos(p1) * Math.cos(p2) * sLon * sLon;
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
        return EARTH_RADIUS_M * c;
    }

    function bearingDegrees(lat1, lon1, lat2, lon2) {
        const p1 = lat1 * DEG2RAD;
        const p2 = lat2 * DEG2RAD;
        const dl = (lon2 - lon1) * DEG2RAD;
        const y = Math.sin(dl) * Math.cos(p2);
        const x =
            Math.cos(p1) * Math.sin(p2) -
            Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
        return normalize360(Math.atan2(y, x) * RAD2DEG);
    }

    function parseWaypointAltMeters(alt) {
        if (typeof alt === "number" && Number.isFinite(alt)) return alt * 0.3048;
        const text = String(alt === undefined || alt === null ? "" : alt)
            .trim()
            .toUpperCase();
        if (!text) return NaN;
        if (text.indexOf("FL") === 0) {
            const fl = parseFloat(text.slice(2));
            return Number.isFinite(fl) ? fl * 100 * 0.3048 : NaN;
        }
        const feet = parseFloat(text);
        return Number.isFinite(feet) ? feet * 0.3048 : NaN;
    }

    function createRunwayItem() {
        return {
            valid: false,
            icao: "",
            elevationM: 0,
            headingDeg: 0,
            lengthM: 0,
            widthM: 0,
            distanceM: 0,
            label: "",
            threshold1: [0, 0, 0],
            threshold2: [0, 0, 0],
            aiming: [0, 0, 0],
            corner1L: [0, 0, 0],
            corner1R: [0, 0, 0],
            corner2L: [0, 0, 0],
            corner2R: [0, 0, 0],
            approachStart: [0, 0, 0],
            gsStart: [0, 0, 0],
        };
    }

    function createSnapshot() {
        const airportItems = [];
        for (let i = 0; i < AIRPORT_CAP; i++) {
            airportItems.push({
                icao: "",
                lat: 0,
                lon: 0,
                altM: 0,
                distanceNm: 0,
            });
        }
        const runwayItems = [];
        for (let i = 0; i < RUNWAY_CAP; i++) runwayItems.push(createRunwayItem());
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
                overspeed: false,
                sinkRate: false,
                pullUp: false,
                terrain: false,
                terrainPullUp: false,
                dontSink: false,
                tooLowGear: false,
                tooLowFlaps: false,
                tooLowTerrain: false,
                glideslope: false,
                bankAngle: false,
                takeoffConfig: false,
                checkGear: false,
                apDisconnect: false,
                callout: false,
                calloutText: "",
            },
            engines: {
                count: 0,
                rpm: 0,
                n1Pct: 0,
                n1Valid: false,
                available: false,
            },
            nav: {
                valid: false,
                unitName: "",
                unitType: "",
                hasNavaid: false,
                ident: "",
                name: "",
                navaidType: "",
                lat: 0,
                lon: 0,
                elevationM: 0,
                distanceM: NaN,
                distanceNm: NaN,
                bearingDeg: NaN,
                inRange: false,
                hasCourse: false,
                courseDeg: NaN,
                obsDeg: NaN,
                courseDeviationDeg: NaN,
                glideAngleDeviationDeg: NaN,
                glideAngleDeg: NaN,
                isTo: false,
                ils: false,
                isDst: false,
                hdgDeg: NaN,
            },
            flightPlan: {
                hasPlan: false,
                count: 0,
                activeIndex: -1,
                activeValid: false,
                activeIdent: "",
                activeType: "",
                activeLat: 0,
                activeLon: 0,
                activeAltM: 0,
                distanceM: NaN,
                distanceNm: NaN,
                bearingDeg: NaN,
                eteMin: NaN,
                etaSeconds: NaN,
                eteValid: false,
                nextValid: false,
                nextIdent: "",
                nextType: "",
                nextLat: 0,
                nextLon: 0,
                departureIdent: "",
                destinationIdent: "",
                destinationType: "",
            },
            autopilot: {
                available: false,
                on: false,
                mode: "",
                speedMode: "",
                vnav: false,
                courseDeg: NaN,
                altitudeFt: NaN,
                speedRaw: NaN,
                speedIasKt: NaN,
                verticalSpeedFpm: NaN,
                targetVerticalSpeedFpm: NaN,
                maxBankDeg: 25,
                maxPitchDeg: 15,
                minPitchDeg: -15,
            },
            radio: {
                com1Raw: 0,
                nav1Raw: 0,
                adfRaw: 0,
            },
            wind: {
                speedKnt: 0,
                directionDeg: NaN,
                valid: false,
            },
            runways: {
                count: 0,
                items: runwayItems,
            },
            airports: {
                count: 0,
                items: airportItems,
            },
            env: {
                utcHours: 0,
                dayOfYear: 1,
                solarElevationDeg: 0,
                night: false,
                lightingValid: false,
            },
        };
    }

    const snapshot = createSnapshot();
    const vectorScratch = [0, 0, 0];
    const runwayScanRefs = new Array(RUNWAY_SCAN_CAP).fill(null);
    const runwayScanDistSq = new Array(RUNWAY_SCAN_CAP).fill(0);
    let lastAircraftId = null;
    let lastHeading360 = null;
    let lastTimeMs = 0;
    let lastRunwayQueryMs = -Infinity;
    let lastAirportQueryMs = -Infinity;
    let cachedUtcHours = 0;
    let cachedDayOfYear = 1;
    let nextClockReadMs = -Infinity;
    let alarmMode3Armed = false;
    let alarmDefsRef = null;
    let alarmCalloutIndex = -1;
    let calloutLabel = "";
    let calloutUntilMs = -Infinity;
    let lastApOn = false;
    let apDisconnectUntilMs = -Infinity;
    function noteAutopilotOff() {
        const t =
            typeof performance !== "undefined" && typeof performance.now === "function"
                ? performance.now()
                : Date.now();
        apDisconnectUntilMs = t + AP_DISCONNECT_WARN_MS;
    }
    if (
        window.document &&
        typeof window.jQuery === "function"
    ) {
        window.jQuery(window.document).on("autopilotOff.hmdWarnings", noteAutopilotOff);
    }

    function finiteNum(value, fallback) {
        return typeof value === "number" && Number.isFinite(value) ? value : fallback;
    }

    function normalize360(deg) {
        let value = deg % 360;
        if (value < 0) value += 360;
        return value;
    }

    function clearWarnings() {
        const warnings = snapshot.warnings;
        warnings.overspeed = false;
        warnings.sinkRate = false;
        warnings.pullUp = false;
        warnings.terrain = false;
        warnings.terrainPullUp = false;
        warnings.dontSink = false;
        warnings.tooLowGear = false;
        warnings.tooLowFlaps = false;
        warnings.tooLowTerrain = false;
        warnings.glideslope = false;
        warnings.bankAngle = false;
        warnings.takeoffConfig = false;
        warnings.checkGear = false;
        warnings.apDisconnect = false;
        warnings.callout = false;
        warnings.calloutText = "";
    }

    function resetAlarmState() {
        alarmMode3Armed = false;
        alarmDefsRef = null;
        alarmCalloutIndex = -1;
        calloutLabel = "";
        calloutUntilMs = -Infinity;
        lastApOn = false;
        apDisconnectUntilMs = -Infinity;
    }

    function resetData() {
        resetAlarmState();
        const caps = snapshot.caps;
        caps.hasAutopilot = false;
        caps.engineCount = 0;
        caps.engineType = "none";
        caps.hasGear = false;
        caps.hasFlaps = false;
        caps.hasAirbrakes = false;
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

        clearWarnings();

        const engines = snapshot.engines;
        engines.count = 0;
        engines.rpm = 0;
        engines.n1Pct = 0;
        engines.n1Valid = false;
        engines.available = false;

        const nav = snapshot.nav;
        nav.valid = false;
        nav.unitName = "";
        nav.unitType = "";
        nav.hasNavaid = false;
        nav.ident = "";
        nav.name = "";
        nav.navaidType = "";
        nav.lat = 0;
        nav.lon = 0;
        nav.elevationM = 0;
        nav.distanceM = NaN;
        nav.distanceNm = NaN;
        nav.bearingDeg = NaN;
        nav.inRange = false;
        nav.hasCourse = false;
        nav.courseDeg = NaN;
        nav.obsDeg = NaN;
        nav.courseDeviationDeg = NaN;
        nav.glideAngleDeviationDeg = NaN;
        nav.glideAngleDeg = NaN;
        nav.isTo = false;
        nav.ils = false;
        nav.isDst = false;
        nav.hdgDeg = NaN;

        const fp = snapshot.flightPlan;
        fp.hasPlan = false;
        fp.count = 0;
        fp.activeIndex = -1;
        fp.activeValid = false;
        fp.activeIdent = "";
        fp.activeType = "";
        fp.activeLat = 0;
        fp.activeLon = 0;
        fp.activeAltM = 0;
        fp.distanceM = NaN;
        fp.distanceNm = NaN;
        fp.bearingDeg = NaN;
        fp.eteMin = NaN;
        fp.etaSeconds = NaN;
        fp.eteValid = false;
        fp.nextValid = false;
        fp.nextIdent = "";
        fp.nextType = "";
        fp.nextLat = 0;
        fp.nextLon = 0;
        fp.departureIdent = "";
        fp.destinationIdent = "";
        fp.destinationType = "";

        const ap = snapshot.autopilot;
        ap.available = false;
        ap.on = false;
        ap.mode = "";
        ap.speedMode = "";
        ap.vnav = false;
        ap.courseDeg = NaN;
        ap.altitudeFt = NaN;
        ap.speedRaw = NaN;
        ap.speedIasKt = NaN;
        ap.verticalSpeedFpm = NaN;
        ap.targetVerticalSpeedFpm = NaN;
        ap.maxBankDeg = 25;
        ap.maxPitchDeg = 15;
        ap.minPitchDeg = -15;

        const radio = snapshot.radio;
        radio.com1Raw = 0;
        radio.nav1Raw = 0;
        radio.adfRaw = 0;

        const wind = snapshot.wind;
        wind.speedKnt = 0;
        wind.directionDeg = NaN;
        wind.valid = false;

        const runways = snapshot.runways;
        for (let i = 0; i < runways.count; i++) runways.items[i].valid = false;
        runways.count = 0;
        snapshot.airports.count = 0;

        const env = snapshot.env;
        env.utcHours = 0;
        env.dayOfYear = 1;
        env.solarElevationDeg = 0;
        env.night = false;
        env.lightingValid = false;
    }

    function computeSolarElevationDeg(latDeg, lonDeg, utcHours, dayOfYear) {
        const gamma =
            (2 * Math.PI / 365) *
            (dayOfYear - 1 + (utcHours - 12) / 24);
        const eqTime =
            229.18 *
            (0.000075 +
                0.001868 * Math.cos(gamma) -
                0.032077 * Math.sin(gamma) -
                0.014615 * Math.cos(2 * gamma) -
                0.040849 * Math.sin(2 * gamma));
        const decl =
            0.006918 -
            0.399912 * Math.cos(gamma) +
            0.070257 * Math.sin(gamma) -
            0.006758 * Math.cos(2 * gamma) +
            0.000907 * Math.sin(2 * gamma) -
            0.002697 * Math.cos(3 * gamma) +
            0.00148 * Math.sin(3 * gamma);
        const hourAngle =
            ((utcHours * 60 + eqTime + 4 * lonDeg) / 4 - 180) * DEG2RAD;
        const latRad = latDeg * DEG2RAD;
        let cosZenith =
            Math.sin(latRad) * Math.sin(decl) +
            Math.cos(latRad) * Math.cos(decl) * Math.cos(hourAngle);
        if (cosZenith > 1) cosZenith = 1;
        else if (cosZenith < -1) cosZenith = -1;
        return 90 - Math.acos(cosZenith) * RAD2DEG;
    }

    function refreshClockUtc(geofsRef, nowMs) {
        if (nowMs < nextClockReadMs) return;
        const Cesium = window.Cesium;
        const clock =
            geofsRef &&
            geofsRef.api &&
            geofsRef.api.viewer &&
            geofsRef.api.viewer.clock;
        let date = null;
        if (
            Cesium &&
            Cesium.JulianDate &&
            typeof Cesium.JulianDate.toDate === "function" &&
            clock &&
            clock.currentTime
        ) {
            date = Cesium.JulianDate.toDate(clock.currentTime);
        }
        if (!date) date = new Date();
        const year = date.getUTCFullYear();
        const start = Date.UTC(year, 0, 0);
        const today = Date.UTC(year, date.getUTCMonth(), date.getUTCDate());
        cachedDayOfYear = Math.floor((today - start) / 86400000);
        cachedUtcHours =
            date.getUTCHours() +
            date.getUTCMinutes() / 60 +
            date.getUTCSeconds() / 3600 +
            date.getUTCMilliseconds() / 3600000;
        nextClockReadMs = nowMs + CLOCK_REFRESH_MS;
    }

    function updateLightingSnapshot(geofsRef, lat, lon, nowMs) {
        const env = snapshot.env;
        refreshClockUtc(geofsRef, nowMs);
        const elevation = computeSolarElevationDeg(
            lat,
            lon,
            cachedUtcHours,
            cachedDayOfYear,
        );
        env.utcHours = cachedUtcHours;
        env.dayOfYear = cachedDayOfYear;
        env.solarElevationDeg = elevation;
        env.night = elevation <= NIGHT_SUN_ELEVATION_DEG;
        env.lightingValid = true;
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
        caps.hasAirbrakes =
            hasAirbrakePart || finiteNum(def.airbrakesTravelTime, 0) > 0;
        caps.hasFlaps =
            finiteNum(def.flapsSteps, finiteNum(setup.flapsSteps, 0)) > 0;
        caps.hasHookOrCatapult = hasHookPart;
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

    function writeOffsetLla(out, lat, lon, alt, eastM, northM, latRad) {
        const cosLat = Math.max(1e-6, Math.cos(latRad));
        out[0] = lat + northM / 111320;
        out[1] = lon + eastM / (111320 * cosLat);
        out[2] = alt;
        return out;
    }

    function updateNavSnapshot(geofsRef, av) {
        const navRoot = geofsRef.nav;
        const nav = snapshot.nav;
        nav.valid = false;
        nav.unitName = "";
        nav.unitType = "";
        nav.hasNavaid = false;
        nav.ident = "";
        nav.name = "";
        nav.navaidType = "";
        nav.inRange = false;
        nav.hasCourse = false;
        nav.isTo = false;
        nav.ils = false;
        nav.isDst = false;
        nav.courseDeg = NaN;
        nav.obsDeg = NaN;
        nav.courseDeviationDeg = NaN;
        nav.glideAngleDeviationDeg = NaN;
        nav.glideAngleDeg = NaN;
        nav.distanceM = NaN;
        nav.distanceNm = NaN;
        nav.bearingDeg = NaN;
        nav.hdgDeg = NaN;
        if (!navRoot) return;
        nav.hdgDeg = finiteNum(navRoot.HDG, NaN);

        let unitName =
            typeof navRoot.currentNAVUnitName === "string" ? navRoot.currentNAVUnitName : "";
        let unit = navRoot.currentNAVUnit || null;
        const units = navRoot.units;
        if (units) {
            if (unit && !unitName) {
                for (const key in units) {
                    if (!Object.prototype.hasOwnProperty.call(units, key)) continue;
                    if (units[key] === unit) {
                        unitName = key;
                        break;
                    }
                }
            }
            if (!unit && unitName) unit = units[unitName] || null;
        }
        nav.unitName = unitName;
        if (!unit) return;
        const navaid = unit.navaid;
        if (!navaid) return;
        const typeDef =
            navRoot.types && navaid.type ? navRoot.types[navaid.type] : null;

        nav.hasNavaid = true;
        nav.ident = String(navaid.ident || navaid.icao || navaid.name || "");
        nav.name = String(navaid.name || "");
        nav.navaidType = String(navaid.type || "");
        nav.isDst = navaid.type === "DST";
        nav.ils = !!(typeDef && typeDef.ILS);
        nav.lat = finiteNum(navaid.lat, 0);
        nav.lon = finiteNum(navaid.lon, 0);
        nav.elevationM = finiteNum(navaid.elevation, 0);
        nav.inRange = !!unit.inRange;
        nav.hasCourse = Number.isFinite(unit.course);
        nav.courseDeg = finiteNum(unit.course, NaN);
        nav.obsDeg = finiteNum(unit.OBS, NaN);
        nav.distanceM = finiteNum(unit.distance, NaN);
        nav.distanceNm = Number.isFinite(nav.distanceM)
            ? nav.distanceM / METERS_PER_NM
            : NaN;
        nav.bearingDeg = finiteNum(unit.bearing, NaN);
        nav.courseDeviationDeg = finiteNum(unit.courseDeviation, NaN);
        nav.glideAngleDeviationDeg = finiteNum(unit.glideAngleDeviation, NaN);
        nav.glideAngleDeg = finiteNum(unit.glideAngle, NaN);
        nav.isTo = unit.direction === "to";
        nav.valid = true;
    }

    function updateFlightPlanSnapshot(geofsRef, av, lat, lon, altM) {
        const fpRoot = geofsRef.flightPlan;
        const fp = snapshot.flightPlan;
        fp.hasPlan = false;
        fp.count = 0;
        fp.activeIndex = -1;
        fp.activeValid = false;
        fp.activeIdent = "";
        fp.activeType = "";
        fp.distanceM = NaN;
        fp.distanceNm = NaN;
        fp.bearingDeg = NaN;
        fp.eteMin = NaN;
        fp.etaSeconds = NaN;
        fp.eteValid = false;
        fp.nextValid = false;
        fp.nextIdent = "";
        fp.nextType = "";
        fp.departureIdent = "";
        fp.destinationIdent = "";
        fp.destinationType = "";
        if (!fpRoot) return;
        const waypoints = Array.isArray(fpRoot.waypointArray)
            ? fpRoot.waypointArray
            : null;
        const dep = fpRoot.departure;
        const dst = fpRoot.destination;
        if (dep) fp.departureIdent = String(dep.ident || dep.icao || "");
        if (dst) {
            fp.destinationIdent = String(dst.ident || dst.icao || "");
            fp.destinationType = String(dst.type || "");
        }
        if (!waypoints || waypoints.length === 0) return;
        fp.hasPlan = true;
        fp.count = waypoints.length;

        const active = fpRoot.trackedWaypoint;
        if (!active) return;
        const aLat = Number(active.lat);
        const aLon = Number(active.lon);
        if (!Number.isFinite(aLat) || !Number.isFinite(aLon)) return;
        const activeId = Math.floor(finiteNum(active.id, -1));
        fp.activeIndex = activeId;
        fp.activeValid = true;
        fp.activeIdent = String(active.ident || "");
        fp.activeType = String(active.type || "");
        fp.activeLat = aLat;
        fp.activeLon = aLon;
        let altMeters = parseWaypointAltMeters(active.alt);
        const navaidElev = active.navaid
            ? finiteNum(active.navaid.elevation, NaN)
            : NaN;
        if (active.type === "DST" || active.type === "RNW" || active.type === "ILS") {
            if (Number.isFinite(navaidElev)) altMeters = navaidElev;
        }
        if (!Number.isFinite(altMeters)) {
            altMeters = Number.isFinite(navaidElev) ? navaidElev : altM;
        }
        fp.activeAltM = altMeters;
        fp.distanceM = haversineMeters(lat, lon, aLat, aLon);
        fp.distanceNm = fp.distanceM / METERS_PER_NM;
        fp.bearingDeg = bearingDegrees(lat, lon, aLat, aLon);

        const gs = finiteNum(av && av.groundSpeedKnt, 0);
        if (Number.isFinite(fp.distanceNm) && gs > 5) {
            fp.eteMin = (fp.distanceNm / gs) * 60;
            const compHours = finiteNum(av && av.compHours, NaN);
            const compMinutes = finiteNum(av && av.compMinutes, NaN);
            if (Number.isFinite(compHours) && Number.isFinite(compMinutes)) {
                let eta =
                    compHours * 3600 + compMinutes * 60 + fp.eteMin * 60;
                eta = ((eta % 86400) + 86400) % 86400;
                fp.etaSeconds = eta;
            }
            fp.eteValid = true;
        }

        const nextIdx = activeId >= 0 ? activeId + 1 : -1;
        const next = nextIdx >= 0 && nextIdx < waypoints.length ? waypoints[nextIdx] : null;
        if (next) {
            const nLat = Number(next.lat);
            const nLon = Number(next.lon);
            if (Number.isFinite(nLat) && Number.isFinite(nLon)) {
                fp.nextValid = true;
                fp.nextIdent = String(next.ident || "");
                fp.nextType = String(next.type || "");
                fp.nextLat = nLat;
                fp.nextLon = nLon;
            }
        }
    }

    function updateAutopilotSnapshot(geofsRef, av) {
        const apRoot = geofsRef.autopilot;
        const ap = snapshot.autopilot;
        ap.available = !!snapshot.caps.hasAutopilot;
        ap.on = !!(apRoot && apRoot.on);
        ap.mode = apRoot && typeof apRoot.mode === "string" ? apRoot.mode : "";
        ap.speedMode =
            apRoot && typeof apRoot.speedMode === "string" ? apRoot.speedMode : "";
        ap.vnav = !!(apRoot && apRoot.VNAV);
        const values = (apRoot && apRoot.values) || {};
        ap.courseDeg = finiteNum(values.course, NaN);
        ap.altitudeFt = finiteNum(values.altitude, NaN);
        ap.speedRaw = finiteNum(values.speed, NaN);
        ap.speedIasKt = finiteNum(values.IAS, NaN);
        ap.verticalSpeedFpm =
            values.verticalSpeed === null || values.verticalSpeed === undefined
                ? NaN
                : finiteNum(values.verticalSpeed, NaN);
        ap.targetVerticalSpeedFpm = finiteNum(apRoot && apRoot.targetVerticalSpeed, NaN);
        const def = (apRoot && apRoot.definition) || {};
        ap.maxBankDeg = finiteNum(def.maxBankAngle, 25);
        ap.maxPitchDeg = finiteNum(def.maxPitchAngle, 15);
        ap.minPitchDeg = finiteNum(def.minPitchAngle, -15);

        const radioRoot = geofsRef.radio;
        const units = radioRoot && radioRoot.units;
        const radio = snapshot.radio;
        if (units) {
            const com = units.COM1 || {};
            const nav = units.NAV1 || {};
            const adf = units.ADF || {};
            radio.com1Raw = finiteNum(com.rawFrequency, finiteNum(com.frequency, 0));
            radio.nav1Raw = finiteNum(nav.rawFrequency, finiteNum(nav.frequency, 0));
            radio.adfRaw = finiteNum(adf.rawFrequency, finiteNum(adf.frequency, 0));
        } else {
            radio.com1Raw = 0;
            radio.nav1Raw = 0;
            radio.adfRaw = 0;
        }

        const wind = snapshot.wind;
        const speed = finiteNum(av && av.windSpeed, NaN);
        const dir = finiteNum(av && av.windDirection, NaN);
        if (Number.isFinite(speed) && Number.isFinite(dir)) {
            wind.valid = true;
            wind.speedKnt = speed;
            wind.directionDeg = normalize360(dir);
        } else {
            wind.valid = false;
            wind.speedKnt = 0;
            wind.directionDeg = NaN;
        }
    }

    function updateWarnings(geofsRef, av, nowMs) {
        const warnings = snapshot.warnings;
        clearWarnings();
        const alarmRoot = geofsRef.alarms;
        let defs = alarmRoot && alarmRoot.definitions;
        if (!defs && alarmRoot && alarmRoot.defaults) {
            defs = alarmRoot.defaults.boeing || alarmRoot.defaults.airbus || null;
        }
        if (!defs) {
            alarmMode3Armed = false;
            alarmDefsRef = null;
            alarmCalloutIndex = -1;
            lastApOn = !!(snapshot.autopilot && snapshot.autopilot.on);
            return;
        }
        // HMD warnings follow the game's alarm thresholds and state gates, but
        // stay available when the game audio alarm level is muted. Aircraft
        // without alarm definitions use the game's default Boeing thresholds.
        if (defs !== alarmDefsRef) {
            alarmDefsRef = defs;
            alarmMode3Armed = false;
            alarmCalloutIndex =
                defs.callouts && defs.callouts.length ? defs.callouts.length - 1 : -1;
        }

        const apOn = !!(snapshot.autopilot && snapshot.autopilot.on);
        if (apOn) {
            lastApOn = true;
        } else {
            if (lastApOn && defs.apdisconnect) {
                apDisconnectUntilMs = nowMs + AP_DISCONNECT_WARN_MS;
            }
            lastApOn = false;
        }
        if (defs.apdisconnect && nowMs < apDisconnectUntilMs) warnings.apDisconnect = true;

        const cameraMode = snapshot.meta.cameraMode;
        if (
            (alarmRoot && alarmRoot.holdOn) ||
            geofsRef.cautiousWithTerrain ||
            cameraMode === "chase" ||
            cameraMode === "free"
        ) {
            return;
        }

        const vs = finiteNum(av.verticalSpeed, snapshot.alt.verticalSpeedFpm);
        const vsAbs = Math.abs(vs);
        const hagl = finiteNum(av.haglFeet, snapshot.alt.haglFt);
        const closure = finiteNum(av.groundClosureSpeedFM, snapshot.alt.groundClosureFpm);
        const kias = finiteNum(av.kias, snapshot.air.kias);
        const gearPos = finiteNum(av.gearPosition, 0);
        const flapsPos = finiteNum(av.flapsPosition, 0);
        const grounded = av.groundContact === 1 || av.groundContact === true;
        const vsDown = finiteNum(alarmRoot && alarmRoot.VSDownThreshold, -100);

        const mode1 = defs.mode1;
        if (mode1) {
            if (
                vs < vsDown &&
                hagl > mode1.sinkRateRA0 &&
                vsAbs > mode1.sinkRateVZ0 &&
                (vsAbs - mode1.sinkRateVZ0) / hagl > mode1.sinkRateSlope
            ) {
                if (
                    hagl > mode1.pullUpRA0 &&
                    vsAbs > mode1.pullUpVZ0 &&
                    (vsAbs - mode1.pullUpVZ0) / hagl > mode1.pullUpSlope
                ) {
                    warnings.pullUp = true;
                } else {
                    warnings.sinkRate = true;
                }
            }
        }

        const mode2 = defs.mode2;
        if (mode2) {
            const closureAbs = Math.abs(closure);
            if (
                closure < 0 &&
                hagl > mode2.pullUpRA0 &&
                hagl < mode2.terrainRA1 &&
                (closureAbs - mode2.pullUpVZ0) / hagl > mode2.slope
            ) {
                if (hagl < mode2.terrainRA0 && gearPos === 1 && flapsPos === 0) {
                    warnings.terrainPullUp = true;
                } else {
                    warnings.terrain = true;
                }
            }
        }

        const mode3 = defs.mode3;
        if (mode3) {
            if (alarmMode3Armed) {
                if (
                    vs < vsDown &&
                    hagl > mode3.dontSinkRA0 &&
                    hagl < mode3.dontSinkRA1 &&
                    vsAbs / hagl > mode3.percentLoss
                ) {
                    warnings.dontSink = true;
                } else if (hagl > mode3.dontSinkRA1) {
                    alarmMode3Armed = false;
                }
            } else if (hagl < mode3.dontSinkRAArmed) {
                alarmMode3Armed = true;
            }
        } else {
            alarmMode3Armed = false;
        }

        const mode4 = defs.mode4;
        if (mode4 && vs < vsDown && (gearPos === 1 || flapsPos === 0)) {
            if (gearPos === 1 && flapsPos === 0) {
                if (hagl < mode4.tooLowRA2) {
                    if (hagl < mode4.tooLowRA1 && kias < mode4.tooLowAS1) {
                        warnings.tooLowGear = true;
                    } else {
                        warnings.tooLowTerrain = true;
                    }
                }
            } else if (hagl < mode4.tooLowRA2) {
                if (hagl < mode4.tooLowRA1b && kias < mode4.tooLowAS1b) {
                    warnings.tooLowFlaps = true;
                } else {
                    warnings.tooLowTerrain = true;
                }
            }
        }

        const nav = snapshot.nav;
        const mode5 = defs.mode5;
        if (
            mode5 &&
            nav.valid &&
            nav.inRange &&
            nav.navaidType === "ILS" &&
            Number.isFinite(nav.glideAngleDeviationDeg)
        ) {
            const dots = nav.glideAngleDeviationDeg / GLIDE_DOT_DEG;
            if (
                hagl > mode5.glideslopeRA0 &&
                hagl < mode5.glideslopeRA2 &&
                vs < vsDown &&
                dots > mode5.GSDot0
            ) {
                warnings.glideslope = true;
            }
        }

        const toAlarm = defs.TOAlarm;
        if (toAlarm) {
            const throttle = finiteNum(av.throttle, 0);
            const airbrakes = finiteNum(av.airbrakesPosition, 0);
            const trim = finiteNum(av.trim, 0);
            if (
                grounded &&
                throttle > 0.1 &&
                (flapsPos < 0.01 ||
                    !!av.parkingBrake ||
                    airbrakes > 0.01 ||
                    trim > 0.1 ||
                    trim < -0.1)
            ) {
                warnings.takeoffConfig = true;
            }
        }

        const gearAlarm = defs.gearAlarm;
        if (
            gearAlarm &&
            vs < 0 &&
            gearPos === 1 &&
            hagl < finiteNum(gearAlarm.RA0, NaN)
        ) {
            warnings.checkGear = true;
        }

        const config = snapshot.config;
        if (
            !grounded &&
            snapshot.alt.haglFt < GEAR_HAGL_FT &&
            config.gearPos > 0.5 &&
            config.flapsTarget <= 0 &&
            snapshot.air.kias < GEAR_MAX_KIAS
        ) {
            warnings.checkGear = true;
        }

        const callouts = defs.callouts;
        if (callouts && callouts.length > 0 && alarmCalloutIndex >= 0) {
            const wheelsHagl = finiteNum(av.wheelsHaglFeet, hagl);
            while (
                alarmCalloutIndex > 0 &&
                wheelsHagl > callouts[alarmCalloutIndex - 1]
            ) {
                alarmCalloutIndex--;
            }
            if (
                alarmCalloutIndex < callouts.length &&
                vs < vsDown &&
                wheelsHagl < callouts[alarmCalloutIndex]
            ) {
                const entry = callouts[alarmCalloutIndex];
                const rawLabel =
                    entry && typeof entry === "object"
                        ? String(entry.id !== undefined ? entry.id : entry.text || "")
                        : String(entry);
                alarmCalloutIndex++;
                if (rawLabel && rawLabel !== "0") {
                    calloutLabel =
                        rawLabel === "25" ? "RETARD" : "CALLOUT " + rawLabel;
                    calloutUntilMs = nowMs + CALLOUT_WARN_MS;
                }
            }
        }
        if (calloutLabel && nowMs < calloutUntilMs) {
            warnings.callout = true;
            warnings.calloutText = calloutLabel;
        }

        if (defs.overspeed && av.overspeed) warnings.overspeed = true;

        const attitudeDef = defs.attitude;
        if (
            attitudeDef &&
            Math.abs(finiteNum(av.aroll, 0)) > finiteNum(attitudeDef.bankAngle, 45)
        ) {
            warnings.bankAngle = true;
        }
    }

    function runwayCandidateReady(candidate) {
        if (!candidate || !candidate.icao || !candidate.threshold1 || !candidate.threshold2) {
            return false;
        }
        if (candidate.elevationSet !== true) return false;
        const t1 = candidate.threshold1;
        const t2 = candidate.threshold2;
        if (
            !Number.isFinite(Number(t1[0])) ||
            !Number.isFinite(Number(t1[1])) ||
            !Number.isFinite(Number(t2[0])) ||
            !Number.isFinite(Number(t2[1]))
        ) {
            return false;
        }
        return Number.isFinite(finiteNum(candidate.heading, NaN));
    }

    function fillRunwayItem(rw, best) {
        rw.valid = false;
        const t1 = best.threshold1;
        const t2 = best.threshold2;
        if (!t1 || !t2) return false;
        const lat1 = Number(t1[0]);
        const lon1 = Number(t1[1]);
        const elev = Number(t1[2]);
        const lat2 = Number(t2[0]);
        const lon2 = Number(t2[1]);
        const elev2 = Number(t2[2]);
        if (
            !Number.isFinite(lat1) ||
            !Number.isFinite(lon1) ||
            !Number.isFinite(elev) ||
            !Number.isFinite(lat2) ||
            !Number.isFinite(lon2) ||
            !Number.isFinite(elev2)
        ) {
            return false;
        }
        const heading = finiteNum(best.heading, NaN);
        if (!Number.isFinite(heading)) return false;
        const lengthM = Math.max(
            1,
            finiteNum(best.lengthMeters, finiteNum(best.lengthFeet, 0) * 0.3048),
        );
        const widthM = Math.max(
            1,
            finiteNum(best.widthMeters, finiteNum(best.widthFeet, 0) * 0.3048) || 45,
        );
        const hRad = heading * DEG2RAD;
        const dirEast = Math.sin(hRad);
        const dirNorth = Math.cos(hRad);
        const rightEast = Math.cos(hRad);
        const rightNorth = -Math.sin(hRad);
        const latRad = lat1 * DEG2RAD;
        const halfW = widthM / 2;

        rw.icao = String(best.icao || "");
        rw.label = "DB RWY" + (rw.icao ? " " + rw.icao : "");
        rw.elevationM = elev;
        rw.headingDeg = heading;
        rw.lengthM = lengthM;
        rw.widthM = widthM;
        rw.threshold1[0] = lat1;
        rw.threshold1[1] = lon1;
        rw.threshold1[2] = elev;
        rw.threshold2[0] = lat2;
        rw.threshold2[1] = lon2;
        rw.threshold2[2] = elev2;

        const aim = best.aimingPointLla1;
        if (aim && Number.isFinite(Number(aim[0])) && Number.isFinite(Number(aim[1]))) {
            rw.aiming[0] = Number(aim[0]);
            rw.aiming[1] = Number(aim[1]);
            rw.aiming[2] = Number.isFinite(Number(aim[2])) ? Number(aim[2]) : elev;
        } else {
            writeOffsetLla(
                rw.aiming,
                lat1,
                lon1,
                elev,
                dirEast * 350,
                dirNorth * 350,
                latRad,
            );
        }

        writeOffsetLla(rw.corner1L, lat1, lon1, elev, -rightEast * halfW, -rightNorth * halfW, latRad);
        writeOffsetLla(rw.corner1R, lat1, lon1, elev, rightEast * halfW, rightNorth * halfW, latRad);
        writeOffsetLla(rw.corner2L, lat2, lon2, elev2, -rightEast * halfW, -rightNorth * halfW, latRad);
        writeOffsetLla(rw.corner2R, lat2, lon2, elev2, rightEast * halfW, rightNorth * halfW, latRad);
        writeOffsetLla(
            rw.approachStart,
            lat1,
            lon1,
            elev,
            -dirEast * GLIDE_EXTEND_M,
            -dirNorth * GLIDE_EXTEND_M,
            latRad,
        );
        writeOffsetLla(
            rw.gsStart,
            lat1,
            lon1,
            elev + Math.tan(GLIDE_SLOPE_RAD) * GLIDE_EXTEND_M,
            -dirEast * GLIDE_EXTEND_M,
            -dirNorth * GLIDE_EXTEND_M,
            latRad,
        );
        rw.valid = true;
        return true;
    }

    function updateRunwaySnapshot(geofsRef, lat, lon, now, force) {
        if (!force && now - lastRunwayQueryMs < RUNWAY_QUERY_MS) return;
        lastRunwayQueryMs = now;
        const runways = snapshot.runways;
        let count = 0;
        const runwaysRoot = geofsRef.runways;
        const near = runwaysRoot && runwaysRoot.nearRunways;
        if (near) {
            const cosLat = Math.cos(lat * DEG2RAD);
            let found = 0;
            for (const key in near) {
                if (!Object.prototype.hasOwnProperty.call(near, key)) continue;
                const candidate = near[key];
                if (!runwayCandidateReady(candidate)) continue;
                if (found >= RUNWAY_SCAN_CAP) break;
                const t1 = candidate.threshold1;
                const t2 = candidate.threshold2;
                const dLat1 = (Number(t1[0]) - lat) * 111320;
                const dLon1 = (Number(t1[1]) - lon) * 111320 * cosLat;
                const dLat2 = (Number(t2[0]) - lat) * 111320;
                const dLon2 = (Number(t2[1]) - lon) * 111320 * cosLat;
                const dsq1 = dLat1 * dLat1 + dLon1 * dLon1;
                const dsq2 = dLat2 * dLat2 + dLon2 * dLon2;
                const dsq = dsq1 < dsq2 ? dsq1 : dsq2;
                let pos = found;
                while (pos > 0 && runwayScanDistSq[pos - 1] > dsq) {
                    runwayScanRefs[pos] = runwayScanRefs[pos - 1];
                    runwayScanDistSq[pos] = runwayScanDistSq[pos - 1];
                    pos--;
                }
                runwayScanRefs[pos] = candidate;
                runwayScanDistSq[pos] = dsq;
                found++;
            }
            // Items stay sorted nearest first; renderers rely on this order.
            for (let i = 0; i < found && count < RUNWAY_CAP; i++) {
                if (fillRunwayItem(runways.items[count], runwayScanRefs[i])) {
                    runways.items[count].distanceM = Math.sqrt(runwayScanDistSq[i]);
                    count++;
                }
            }
            for (let i = 0; i < found; i++) runwayScanRefs[i] = null;
        }
        if (count < runways.count) {
            for (let i = count; i < runways.count; i++) runways.items[i].valid = false;
        }
        runways.count = count;
    }

    function updateAirportSnapshot(geofsRef, lat, lon, cfg, now, force) {
        if (!force && now - lastAirportQueryMs < AIRPORT_QUERY_MS) return;
        lastAirportQueryMs = now;
        const airports = snapshot.airports;
        airports.count = 0;
        const list = geofsRef.mainAirportList;
        if (!list) return;
        let rangeNm = finiteNum(cfg && cfg.nearbyAirportRangeNm, 20);
        rangeNm = Math.max(1, Math.min(100, rangeNm));
        const rangeM = rangeNm * METERS_PER_NM;
        const cosLat = Math.max(0.1, Math.cos(lat * DEG2RAD));
        const rangeLat = rangeNm / 60 + 0.05;
        const rangeLon = rangeNm / (60 * cosLat) + 0.05;
        const items = airports.items;
        let count = 0;
        for (const icao in list) {
            if (!Object.prototype.hasOwnProperty.call(list, icao)) continue;
            const entry = list[icao];
            if (!entry) continue;
            const aLat = Number(entry[0]);
            const aLon = Number(entry[1]);
            if (!Number.isFinite(aLat) || !Number.isFinite(aLon)) continue;
            if (Math.abs(aLat - lat) > rangeLat) continue;
            if (Math.abs(aLon - lon) > rangeLon) continue;
            const distM = haversineMeters(lat, lon, aLat, aLon);
            if (!(distM <= rangeM)) continue;
            const distNm = distM / METERS_PER_NM;
            let insertAt = count;
            for (let i = 0; i < count; i++) {
                if (distNm < items[i].distanceNm) {
                    insertAt = i;
                    break;
                }
            }
            if (insertAt >= AIRPORT_CAP) continue;
            const lastIndex = Math.min(count, AIRPORT_CAP - 1);
            for (let j = lastIndex; j > insertAt; j--) {
                items[j].icao = items[j - 1].icao;
                items[j].lat = items[j - 1].lat;
                items[j].lon = items[j - 1].lon;
                items[j].altM = items[j - 1].altM;
                items[j].distanceNm = items[j - 1].distanceNm;
            }
            const item = items[insertAt];
            item.icao = String(icao);
            item.lat = aLat;
            item.lon = aLon;
            item.altM = finiteNum(Number(entry[2]), 0);
            item.distanceNm = distNm;
            if (count < AIRPORT_CAP) count++;
        }
        airports.count = count;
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
            resetAlarmState();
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

        const engines = snapshot.engines;
        const engineCount = Math.max(
            0,
            Math.floor(finiteNum(snapshot.caps.engineCount, 0)),
        );
        engines.count = engineCount;
        engines.available = engineCount > 0;
        if (engines.available) {
            engines.rpm = finiteNum(av.rpm, finiteNum(av.rpmLeft, 0));
            const n1Raw = finiteNum(
                av.N1Pct1,
                finiteNum(av.N1PctLeft, finiteNum(av.N1PctRight, NaN)),
            );
            engines.n1Valid = Number.isFinite(n1Raw);
            engines.n1Pct = engines.n1Valid ? n1Raw : 0;
        } else {
            engines.rpm = 0;
            engines.n1Valid = false;
            engines.n1Pct = 0;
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
        const configCaps = snapshot.caps;
        config.gearPos = configCaps.hasGear ? finiteNum(av.gearPosition, 0) : 0;
        config.gearTarget = configCaps.hasGear ? finiteNum(av.gearTarget, 0) : 0;
        config.flapsTarget = configCaps.hasFlaps ? finiteNum(av.flapsTarget, 0) : 0;
        config.flapsSteps = configCaps.hasFlaps ? finiteNum(av.flapsSteps, 0) : 0;
        config.airbrakesPos = configCaps.hasAirbrakes ? finiteNum(av.airbrakesPosition, 0) : 0;
        config.airbrakesArmed = configCaps.hasAirbrakes ? !!av.airbrakesArmed : false;
        config.parkingBrake = !!av.parkingBrake;
        config.onCatapult = configCaps.hasHookOrCatapult ? !!av.onCatapult : false;
        config.hookTension = configCaps.hasHookOrCatapult ? finiteNum(av.arrestingHookTension, 0) : 0;

        updateNavSnapshot(geofsRef, av);
        updateFlightPlanSnapshot(geofsRef, av, lat, lon, altM);
        updateAutopilotSnapshot(geofsRef, av);
        updateWarnings(geofsRef, av, now);
        updateRunwaySnapshot(geofsRef, lat, lon, now, aircraftChanged);
        updateAirportSnapshot(geofsRef, lat, lon, cfg, now, aircraftChanged);
        updateLightingSnapshot(geofsRef, lat, lon, now);

        return snapshot;
    }

    function resetSnapshot() {
        lastAircraftId = null;
        lastHeading360 = null;
        lastTimeMs = 0;
        lastRunwayQueryMs = -Infinity;
        lastAirportQueryMs = -Infinity;
        nextClockReadMs = -Infinity;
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
    HMD.computeSolarElevationDeg = computeSolarElevationDeg;
    HMD.NIGHT_SUN_ELEVATION_DEG = NIGHT_SUN_ELEVATION_DEG;
})();
