(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.trafficLoaded) return;
    HMD.trafficLoaded = true;

    const EVAL_INTERVAL_MS = 100;
    const OCCLUSION_INTERVAL_MS = 250;
    const MIN_RANGE_M = 10;
    const EARTH_RADIUS_M = 6371000;
    const DEG2RAD = Math.PI / 180;
    const RAD2DEG = 180 / Math.PI;
    const M_PER_DEG = EARTH_RADIUS_M * DEG2RAD;
    const METERS_TO_FEET = 3.2808399;
    const MS_TO_KNOTS = 1.94384449;
    const FPM_PER_MPS = 196.8503937;
    const NM_PER_M = 1 / 1852;
    const MAX_RANGE_KM = 50;
    const WILDCARD_ESCAPE = /[.+^${}()|[\]\\]/g;

    function finiteNum(value, fallback) {
        return typeof value === "number" && Number.isFinite(value) ? value : fallback;
    }

    function clamp(value, lo, hi) {
        return value < lo ? lo : value > hi ? hi : value;
    }

    function wrap180(deg) {
        return ((deg + 540) % 360) - 180;
    }

    function normalize360(deg) {
        let value = deg % 360;
        if (value < 0) value += 360;
        return value;
    }

    function nowMs() {
        return typeof performance !== "undefined" && typeof performance.now === "function"
            ? performance.now()
            : Date.now();
    }

    function readLla(source, out) {
        if (!source || source.length < 3) return false;
        const lat = source[0];
        const lon = source[1];
        const alt = source[2];
        if (
            typeof lat !== "number" ||
            typeof lon !== "number" ||
            typeof alt !== "number" ||
            !Number.isFinite(lat) ||
            !Number.isFinite(lon) ||
            !Number.isFinite(alt) ||
            lat < -90 ||
            lat > 90 ||
            lon < -180 ||
            lon > 180
        ) {
            return false;
        }
        out[0] = lat;
        out[1] = lon;
        out[2] = alt;
        return true;
    }

    function buildWildcard(pattern) {
        let source = "^";
        for (let i = 0; i < pattern.length; i++) {
            const ch = pattern.charAt(i);
            if (ch === "*") source += ".*";
            else if (ch === "?") source += ".";
            else source += ch.replace(WILDCARD_ESCAPE, "\\$&");
        }
        return new RegExp(source + "$");
    }

    function parsePatternList(raw) {
        if (typeof raw !== "string" || raw.trim().length === 0) return [];
        const patterns = [];
        let token = "";
        let quote = "";
        let quoted = false;
        function commit() {
            let text = token.trim();
            const wasQuoted = quoted;
            token = "";
            quoted = false;
            if (text.length === 0 && !wasQuoted) return;
            let exact = false;
            if (text.charAt(0) === "=") {
                exact = true;
                text = text.slice(1).trim();
            }
            const lower = text.toLowerCase();
            if (lower.length === 0) {
                patterns.push({ kind: "empty", lower: "", regex: null });
            } else if (lower.indexOf("*") >= 0 || lower.indexOf("?") >= 0) {
                patterns.push({ kind: "wildcard", lower: lower, regex: buildWildcard(lower) });
            } else if (exact) {
                patterns.push({ kind: "exact", lower: lower, regex: null });
            } else {
                patterns.push({ kind: "substring", lower: lower, regex: null });
            }
        }
        for (let i = 0; i < raw.length; i++) {
            const ch = raw.charAt(i);
            if (quote) {
                if (ch === quote) quote = "";
                else token += ch;
            } else if (ch === '"' || ch === "'") {
                quote = ch;
                quoted = true;
            } else if (ch === ",") {
                commit();
            } else {
                token += ch;
            }
        }
        commit();
        return patterns;
    }

    function matchesList(patterns, lowerValue) {
        for (let i = 0; i < patterns.length; i++) {
            const pattern = patterns[i];
            if (pattern.kind === "empty") {
                if (lowerValue.length === 0) return true;
            } else if (pattern.kind === "wildcard") {
                if (pattern.regex.test(lowerValue)) return true;
            } else if (pattern.kind === "exact") {
                if (lowerValue === pattern.lower) return true;
            } else if (lowerValue.indexOf(pattern.lower) >= 0) {
                return true;
            }
        }
        return false;
    }

    function formatRange(rangeM, units, short) {
        if (!Number.isFinite(rangeM)) return "N/A";
        if (units === "nm") {
            const nm = rangeM * NM_PER_M;
            if (short) {
                return (nm < 10 ? nm.toFixed(1) : String(Math.round(nm))) + "nm";
            }
            return nm.toFixed(1) + " nm";
        }
        const km = rangeM / 1000;
        if (short) {
            return (km < 10 ? km.toFixed(1) : String(Math.round(km))) + "km";
        }
        if (rangeM < 1000) return Math.round(rangeM) + " m";
        return km.toFixed(1) + " km";
    }

    function formatRelAlt(relAltFt) {
        if (!Number.isFinite(relAltFt)) return "N/A";
        const rounded = Math.round(relAltFt);
        return (rounded > 0 ? "+" : "") + rounded + " ft";
    }

    function formatShortAlt(relAltFt, arrow) {
        if (!Number.isFinite(relAltFt)) return "N/A";
        const rounded = Math.round(relAltFt);
        const sign = rounded > 0 ? "+" : "";
        if (Math.abs(rounded) >= 1000) {
            return sign + (rounded / 1000).toFixed(1) + "k" + arrow;
        }
        return sign + rounded + arrow;
    }

    function formatClosure(closureKts) {
        if (!Number.isFinite(closureKts)) return "N/A";
        const rounded = Math.round(closureKts);
        return (rounded > 0 ? "+" : "") + rounded + " kts";
    }

    function formatTas(tasKts) {
        return Number.isFinite(tasKts) ? Math.round(tasKts) + " kts" : "N/A";
    }

    function createTrack() {
        return {
            id: "",
            lla: [0, 0, 0],
            veLat: 0,
            veLon: 0,
            veAlt: 0,
            hasVelocity: false,
            callsign: "",
            callsignLower: "",
            callsignText: "N/A",
            aircraftName: "unknown",
            aircraftId: "",
            isTraffic: false,
            stale: false,
            ageMs: 0,
            tasKts: NaN,
            isGhost: false,
            active: false,
            lostAtMs: 0,
            durationMs: 0,
            rangeM: 0,
            horizM: 0,
            bearingDeg: 0,
            relBearingDeg: 0,
            elevationDeg: 0,
            relAltFt: 0,
            verticalTrendFpm: 0,
            closureKts: NaN,
            viewAngleDeg: 0,
            occluded: false,
            rangeText: "",
            rangeShortText: "",
            relAltText: "",
            closureText: "",
            tasText: "",
            listAltText: "",
            softLabel: "",
            cueText: "",
        };
    }

    function copyTrackState(source, target) {
        target.id = source.id;
        target.lla[0] = source.lla[0];
        target.lla[1] = source.lla[1];
        target.lla[2] = source.lla[2];
        target.veLat = source.veLat;
        target.veLon = source.veLon;
        target.veAlt = source.veAlt;
        target.hasVelocity = source.hasVelocity;
        target.callsign = source.callsign;
        target.callsignLower = source.callsignLower;
        target.callsignText = source.callsignText;
        target.aircraftName = source.aircraftName;
        target.aircraftId = source.aircraftId;
        target.isTraffic = source.isTraffic;
        target.stale = source.stale;
        target.ageMs = source.ageMs;
        target.tasKts = source.tasKts;
        target.rangeM = source.rangeM;
        target.horizM = source.horizM;
        target.bearingDeg = source.bearingDeg;
        target.relBearingDeg = source.relBearingDeg;
        target.elevationDeg = source.elevationDeg;
        target.relAltFt = source.relAltFt;
        target.verticalTrendFpm = source.verticalTrendFpm;
        target.closureKts = source.closureKts;
        target.viewAngleDeg = source.viewAngleDeg;
        target.occluded = source.occluded;
        target.rangeText = source.rangeText;
        target.rangeShortText = source.rangeShortText;
        target.relAltText = source.relAltText;
        target.closureText = source.closureText;
        target.tasText = source.tasText;
        target.listAltText = source.listAltText;
        target.softLabel = source.softLabel;
        target.cueText = source.cueText;
        target.isGhost = false;
        target.active = false;
    }

    function refreshTrackText(track, cfg) {
        const units = cfg && cfg.trafficUnits === "nm" ? "nm" : "km";
        const roundedTrend = Math.round(track.verticalTrendFpm);
        const arrow =
            roundedTrend > 100 ? "↑" : roundedTrend < -100 ? "↓" : "";
        const arrowSpace = arrow ? " " + arrow : "";
        track.rangeText = formatRange(track.rangeM, units, false);
        track.rangeShortText = formatRange(track.rangeM, units, true);
        track.relAltText = formatRelAlt(track.relAltFt) + arrowSpace;
        track.closureText = formatClosure(track.closureKts);
        track.tasText = formatTas(track.tasKts);
        track.listAltText = formatShortAlt(track.relAltFt, arrow);
        track.softLabel = track.callsignText + " " + track.rangeShortText;
        const rel = Math.round(track.relBearingDeg);
        track.cueText = "TRACK " + (rel > 0 ? "+" : "") + rel + "°";
    }

    function trackLess(a, b, mode) {
        if (mode === "range") {
            if (a.rangeM !== b.rangeM) return a.rangeM < b.rangeM;
        } else if (mode === "callsign") {
            if (a.callsignLower !== b.callsignLower) return a.callsignLower < b.callsignLower;
            if (a.rangeM !== b.rangeM) return a.rangeM < b.rangeM;
        } else {
            if (a.viewAngleDeg !== b.viewAngleDeg) return a.viewAngleDeg < b.viewAngleDeg;
            if (a.rangeM !== b.rangeM) return a.rangeM < b.rangeM;
            if (a.callsignLower !== b.callsignLower) return a.callsignLower < b.callsignLower;
        }
        return a.id < b.id;
    }

    let occlusionScratch = null;

    function getOcclusionScratch() {
        const Cesium = window.Cesium;
        if (
            !Cesium ||
            !Cesium.Cartesian3 ||
            !Cesium.Ray ||
            typeof Cesium.Cartesian3.fromDegrees !== "function"
        ) {
            return null;
        }
        if (occlusionScratch && occlusionScratch.Cesium === Cesium) {
            return occlusionScratch;
        }
        occlusionScratch = {
            Cesium: Cesium,
            target: new Cesium.Cartesian3(),
            dir: new Cesium.Cartesian3(),
            ray: new Cesium.Ray(new Cesium.Cartesian3(), new Cesium.Cartesian3()),
        };
        return occlusionScratch;
    }

    class TrafficEngine {
        constructor() {
            this.tracks = [];
            this._pool = [];
            this._candidates = [];
            this.designatedId = null;
            this.designated = null;
            this.designatedLost = false;
            this._lastSeen = createTrack();
            this.ghost = this._lastSeen;
            this._ghostActive = false;
            this._ghostStart = [0, 0, 0];
            this._designatedOrderIndex = -1;
            this._lastEvalMs = -Infinity;
            this._lastOcclusionMs = -Infinity;
            this._filterCache = null;
            this._occlusionId = null;
            this._occlusionValue = false;
            this._ownLla = [0, 0, 0];
            this._ownVel = [0, 0, 0];
            this._heading = 0;
            this._viewCenterX = NaN;
            this._viewCenterY = NaN;
            this.screenRects = [];
            this._rectPool = [];
        }

        reset() {
            this.tracks.length = 0;
            this.designatedId = null;
            this.designated = null;
            this.designatedLost = false;
            this._lastSeen.hasData = false;
            this._lastSeen.isGhost = false;
            this._lastSeen.active = false;
            this._ghostActive = false;
            this._designatedOrderIndex = -1;
            this._lastEvalMs = -Infinity;
            this._lastOcclusionMs = -Infinity;
            this.screenRects.length = 0;
            this._filterCache = null;
            this._occlusionId = null;
            this._occlusionValue = false;
        }

        beginScreenRects() {
            this.screenRects.length = 0;
        }

        addScreenRect(id, cx, cy, halfW, halfH) {
            const index = this.screenRects.length;
            let rect = this._rectPool[index];
            if (!rect) {
                rect = { id: "", x: 0, y: 0, w: 0, h: 0 };
                this._rectPool[index] = rect;
            }
            rect.id = id;
            rect.x = cx - halfW;
            rect.y = cy - halfH;
            rect.w = halfW * 2;
            rect.h = halfH * 2;
            this.screenRects.push(rect);
        }

        hitTest(x, y) {
            for (let i = this.screenRects.length - 1; i >= 0; i--) {
                const rect = this.screenRects[i];
                if (
                    x >= rect.x &&
                    x <= rect.x + rect.w &&
                    y >= rect.y &&
                    y <= rect.y + rect.h
                ) {
                    return rect.id;
                }
            }
            return null;
        }

        selectById(id) {
            if (id === null || id === undefined) return false;
            const key = String(id);
            for (let i = 0; i < this.tracks.length; i++) {
                const track = this.tracks[i];
                if (track.id === key) {
                    this.designatedId = key;
                    this.designated = track;
                    this.designatedLost = false;
                    this._designatedOrderIndex = i;
                    this._ghostActive = false;
                    this._occlusionId = null;
                    this._occlusionValue = false;
                    this.designated.occluded = false;
                    copyTrackState(track, this._lastSeen);
                    this._lastSeen.hasData = true;
                    return true;
                }
            }
            return false;
        }

        cycle(step) {
            const count = this.tracks.length;
            if (count === 0) return false;
            const direction = step < 0 ? -1 : 1;
            let index = -1;
            for (let i = 0; i < count; i++) {
                if (this.tracks[i].id === this.designatedId) {
                    index = i;
                    break;
                }
            }
            const next =
                index >= 0
                    ? (index + direction + count) % count
                    : direction > 0
                      ? 0
                      : count - 1;
            return this.selectById(this.tracks[next].id);
        }

        selectNearest() {
            const count = this.tracks.length;
            if (count === 0) return false;
            let bestId = null;
            let bestDistSq = Infinity;
            if (
                this.screenRects.length > 0 &&
                Number.isFinite(this._viewCenterX) &&
                Number.isFinite(this._viewCenterY)
            ) {
                for (let i = 0; i < this.screenRects.length; i++) {
                    const rect = this.screenRects[i];
                    const dx = rect.x + rect.w / 2 - this._viewCenterX;
                    const dy = rect.y + rect.h / 2 - this._viewCenterY;
                    const distSq = dx * dx + dy * dy;
                    if (distSq >= bestDistSq) continue;
                    for (let j = 0; j < count; j++) {
                        if (this.tracks[j].id === rect.id) {
                            bestDistSq = distSq;
                            bestId = rect.id;
                            break;
                        }
                    }
                }
            }
            if (bestId === null) {
                let bestAngle = Infinity;
                for (let i = 0; i < count; i++) {
                    const track = this.tracks[i];
                    if (track.viewAngleDeg < bestAngle) {
                        bestAngle = track.viewAngleDeg;
                        bestId = track.id;
                    }
                }
            }
            return bestId === null ? false : this.selectById(bestId);
        }

        clearDesignation() {
            this.designatedId = null;
            this.designated = null;
            this.designatedLost = false;
            this._ghostActive = false;
            this._lastSeen.hasData = false;
            this._lastSeen.isGhost = false;
            this._lastSeen.active = false;
            this._designatedOrderIndex = -1;
            this._occlusionId = null;
            this._occlusionValue = false;
        }

        _getFilters(cfg) {
            const includeRaw = cfg.trafficCallsignInclude || "";
            const excludeRaw = cfg.trafficCallsignExclude || "";
            const aircraftRaw = cfg.trafficAircraftInclude || "";
            const cache = this._filterCache;
            if (
                cache &&
                cache.includeRaw === includeRaw &&
                cache.excludeRaw === excludeRaw &&
                cache.aircraftRaw === aircraftRaw
            ) {
                return cache;
            }
            const next = {
                includeRaw: includeRaw,
                excludeRaw: excludeRaw,
                aircraftRaw: aircraftRaw,
                include: parsePatternList(includeRaw),
                exclude: parsePatternList(excludeRaw),
                aircraft: parsePatternList(aircraftRaw),
            };
            this._filterCache = next;
            return next;
        }

        _readOwn(snap) {
            const geofsRef = window.geofs;
            const ac = geofsRef && geofsRef.aircraft && geofsRef.aircraft.instance;
            let valid = readLla(ac && ac.llaLocation, this._ownLla);
            if (!valid && snap && snap.attitude) {
                valid = readLla(snap.attitude.lla, this._ownLla);
            }
            if (!valid) return false;
            const ownVel = this._ownVel;
            ownVel[0] = 0;
            ownVel[1] = 0;
            ownVel[2] = 0;
            if (ac && ac.rigidBody && typeof ac.rigidBody.getLinearVelocity === "function") {
                const vel = ac.rigidBody.getLinearVelocity();
                if (vel && vel.length >= 3) {
                    ownVel[0] = finiteNum(vel[0], 0);
                    ownVel[1] = finiteNum(vel[1], 0);
                    ownVel[2] = finiteNum(vel[2], 0);
                }
            }
            let heading = snap && snap.attitude ? finiteNum(snap.attitude.heading360, NaN) : NaN;
            if (!Number.isFinite(heading)) {
                const av = geofsRef && geofsRef.animation && geofsRef.animation.values;
                heading = av ? finiteNum(av.heading360, 0) : 0;
            }
            this._heading = normalize360(finiteNum(heading, 0));
            return true;
        }

        _computeGeometry(track) {
            const own = this._ownLla;
            const ownVel = this._ownVel;
            const lat = track.lla[0];
            const lon = track.lla[1];
            const alt = track.lla[2];
            const dNorth = (lat - own[0]) * M_PER_DEG;
            const dEast =
                (lon - own[1]) *
                M_PER_DEG *
                Math.cos(((own[0] + lat) * 0.5) * DEG2RAD);
            const dUp = alt - own[2];
            const horiz = Math.hypot(dNorth, dEast);
            const range = Math.hypot(horiz, dUp);
            track.horizM = horiz;
            track.rangeM = range;
            track.bearingDeg = normalize360(Math.atan2(dEast, dNorth) * RAD2DEG);
            track.relBearingDeg = wrap180(track.bearingDeg - this._heading);
            track.elevationDeg =
                horiz > 1e-3
                    ? Math.atan2(dUp, horiz) * RAD2DEG
                    : dUp >= 0
                      ? 90
                      : -90;
            track.viewAngleDeg = Math.hypot(
                track.relBearingDeg,
                track.elevationDeg,
            );
            track.relAltFt = dUp * METERS_TO_FEET;
            track.verticalTrendFpm = track.hasVelocity
                ? track.veAlt * 1000 * FPM_PER_MPS
                : 0;
            if (!track.hasVelocity || range < 1e-3) {
                track.closureKts = NaN;
                return;
            }
            const cosLat = Math.cos(lat * DEG2RAD);
            const tgtEast = track.veLon * 1000 * M_PER_DEG * cosLat;
            const tgtNorth = track.veLat * 1000 * M_PER_DEG;
            const tgtUp = track.veAlt * 1000;
            const relEast = ownVel[0] - tgtEast;
            const relNorth = ownVel[1] - tgtNorth;
            const relUp = ownVel[2] - tgtUp;
            const closingMps =
                (relNorth * dNorth + relEast * dEast + relUp * dUp) / range;
            track.closureKts = closingMps * MS_TO_KNOTS;
        }

        _getPoolTrack(index) {
            let track = this._pool[index];
            if (!track) {
                track = createTrack();
                this._pool[index] = track;
            }
            return track;
        }

        _readTargetVelocity(track, user) {
            const cv = user.correctedVelocity;
            const fallback = user.lastUpdate && user.lastUpdate.ve;
            const ve = cv && cv.length >= 3 ? cv : fallback;
            if (
                !ve ||
                ve.length < 3 ||
                typeof ve[0] !== "number" ||
                typeof ve[1] !== "number" ||
                typeof ve[2] !== "number" ||
                !Number.isFinite(ve[0]) ||
                !Number.isFinite(ve[1]) ||
                !Number.isFinite(ve[2])
            ) {
                track.veLat = 0;
                track.veLon = 0;
                track.veAlt = 0;
                track.hasVelocity = false;
                return;
            }
            track.veLat = ve[0];
            track.veLon = ve[1];
            track.veAlt = ve[2];
            track.hasVelocity = true;
        }

        _evaluate(nowMs, cfg, snap) {
            if (!this._readOwn(snap)) return;
            const filters = this._getFilters(cfg);
            const mp = window.multiplayer;
            const visible = mp && mp.visibleUsers;
            const myId =
                mp && mp.myId !== undefined && mp.myId !== null
                    ? String(mp.myId)
                    : null;
            const serverNow =
                mp && typeof mp.getServerTime === "function"
                    ? finiteNum(mp.getServerTime(), Date.now())
                    : Date.now();
            const maxRangeKm = clamp(
                finiteNum(cfg.trafficRangeKm, MAX_RANGE_KM),
                1,
                MAX_RANGE_KM,
            );
            const maxRangeM = maxRangeKm * 1000;
            const altLo = Math.min(
                finiteNum(cfg.trafficAltMinFt, -10000),
                finiteNum(cfg.trafficAltMaxFt, 10000),
            );
            const altHi = Math.max(
                finiteNum(cfg.trafficAltMinFt, -10000),
                finiteNum(cfg.trafficAltMaxFt, 10000),
            );
            const normalAgeMs = clamp(finiteNum(cfg.trafficMaxAgeSec, 3.5), 0.5, 60) * 1000;
            const adsbAgeMs = clamp(finiteNum(cfg.trafficAdsbMaxAgeSec, 15), 1, 300) * 1000;
            const allowAdsb = cfg.trafficShowAdsb !== false;
            const hideGround = cfg.trafficHideGround === true;
            const candidates = this._candidates;
            let poolIndex = 0;
            let passCount = 0;

            if (visible) {
                for (const id in visible) {
                    if (!Object.prototype.hasOwnProperty.call(visible, id)) continue;
                    if (myId !== null && id === myId) continue;
                    const user = visible[id];
                    if (!user || typeof user !== "object") continue;
                    if (myId !== null && user.id !== undefined && String(user.id) === myId) {
                        continue;
                    }
                    const lla = user.referencePoint && user.referencePoint.lla;
                    if (!lla || lla.length < 3) continue;
                    const lat = lla[0];
                    const lon = lla[1];
                    const alt = lla[2];
                    if (
                        typeof lat !== "number" ||
                        typeof lon !== "number" ||
                        typeof alt !== "number" ||
                        !Number.isFinite(lat) ||
                        !Number.isFinite(lon) ||
                        !Number.isFinite(alt) ||
                        lat < -90 ||
                        lat > 90 ||
                        lon < -180 ||
                        lon > 180
                    ) {
                        continue;
                    }
                    const lastUpdate = user.lastUpdate;
                    const updatedAt = lastUpdate && lastUpdate.ti;
                    if (typeof updatedAt !== "number" || !Number.isFinite(updatedAt)) {
                        continue;
                    }
                    const isTraffic = !!(
                        user.isTraffic ||
                        (lastUpdate && lastUpdate.ad)
                    );
                    if (isTraffic && !allowAdsb) continue;
                    if (
                        hideGround &&
                        isTraffic &&
                        lastUpdate.st &&
                        lastUpdate.st.gr
                    ) {
                        continue;
                    }
                    const ageMs = Math.max(0, serverNow - updatedAt);
                    const maxAgeMs = isTraffic ? adsbAgeMs : normalAgeMs;
                    if (ageMs > maxAgeMs) continue;

                    const callsign =
                        typeof user.callsign === "string" ? user.callsign.trim() : "";
                    const callsignLower = callsign.toLowerCase();
                    if (
                        filters.exclude.length > 0 &&
                        matchesList(filters.exclude, callsignLower)
                    ) {
                        continue;
                    }
                    if (
                        filters.include.length > 0 &&
                        !matchesList(filters.include, callsignLower)
                    ) {
                        continue;
                    }
                    const aircraftName =
                        typeof user.aircraftName === "string" && user.aircraftName
                            ? user.aircraftName
                            : "unknown";
                    const aircraftId =
                        user.aircraft === undefined || user.aircraft === null
                            ? ""
                            : String(user.aircraft);
                    if (filters.aircraft.length > 0) {
                        const nameLower = aircraftName.toLowerCase();
                        const idLower = aircraftId.toLowerCase();
                        if (
                            !matchesList(filters.aircraft, nameLower) &&
                            !matchesList(filters.aircraft, idLower)
                        ) {
                            continue;
                        }
                    }

                    const track = this._getPoolTrack(poolIndex);
                    track.id = id;
                    track.lla[0] = lat;
                    track.lla[1] = lon;
                    track.lla[2] = alt;
                    track.callsign = callsign;
                    track.callsignLower = callsignLower;
                    track.callsignText = callsign || "N/A";
                    track.aircraftName = aircraftName;
                    track.aircraftId = aircraftId;
                    track.isTraffic = isTraffic;
                    track.ageMs = ageMs;
                    track.stale = ageMs > maxAgeMs * 0.6;
                    const tasRaw = lastUpdate.st ? lastUpdate.st.as : undefined;
                    track.tasKts =
                        typeof tasRaw === "number" && Number.isFinite(tasRaw)
                            ? tasRaw
                            : NaN;
                    track.isGhost = false;
                    track.active = false;
                    track.occluded = false;
                    this._readTargetVelocity(track, user);
                    this._computeGeometry(track);
                    if (track.rangeM > maxRangeM || track.rangeM <= MIN_RANGE_M) continue;
                    if (track.relAltFt < altLo || track.relAltFt > altHi) continue;
                    refreshTrackText(track, cfg);
                    candidates[passCount] = track;
                    passCount++;
                    poolIndex++;
                }
            }

            const sortMode =
                cfg.trafficSort === "range" || cfg.trafficSort === "callsign"
                    ? cfg.trafficSort
                    : "view";
            const tracks = this.tracks;
            for (let i = 0; i < passCount; i++) {
                const track = candidates[i];
                let pos = i;
                while (pos > 0 && trackLess(track, tracks[pos - 1], sortMode)) {
                    tracks[pos] = tracks[pos - 1];
                    pos--;
                }
                tracks[pos] = track;
            }
            tracks.length = passCount;

            let liveDesignated = null;
            let liveDesignatedIndex = -1;
            if (this.designatedId !== null) {
                for (let i = 0; i < tracks.length; i++) {
                    if (tracks[i].id === this.designatedId) {
                        liveDesignated = tracks[i];
                        liveDesignatedIndex = i;
                        break;
                    }
                }
            }

            if (liveDesignated) {
                this.designated = liveDesignated;
                this.designatedLost = false;
                this._ghostActive = false;
                this._designatedOrderIndex = liveDesignatedIndex;
                liveDesignated.occluded =
                    this._occlusionId === liveDesignated.id
                        ? this._occlusionValue
                        : false;
                copyTrackState(liveDesignated, this._lastSeen);
                this._lastSeen.hasData = true;
                return;
            }

            if (this.designatedId === null) {
                this.designated = null;
                this.designatedLost = false;
                this._ghostActive = false;
                this._lastSeen.hasData = false;
                this._lastSeen.isGhost = false;
                this._lastSeen.active = false;
                this._designatedOrderIndex = -1;
                return;
            }

            const ghost = this._lastSeen;
            if (!this._ghostActive) {
                if (!ghost.hasData) {
                    this.clearDesignation();
                    return;
                }
                const ghostSec = clamp(finiteNum(cfg.trafficGhostSec, 3), 2, 5);
                this._ghostStart[0] = ghost.lla[0];
                this._ghostStart[1] = ghost.lla[1];
                this._ghostStart[2] = ghost.lla[2];
                ghost.lostAtMs = nowMs;
                ghost.durationMs = (ghost.isTraffic ? ghostSec * 2 : ghostSec) * 1000;
                ghost.active = true;
                ghost.isGhost = true;
                this._ghostActive = true;
            }
            if (nowMs - ghost.lostAtMs > ghost.durationMs) {
                this._expireGhost(cfg);
                return;
            }
            this._updateGhost(nowMs);
            this._computeGeometry(ghost);
            refreshTrackText(ghost, cfg);
            this.designated = ghost;
            this.designatedLost = true;
        }

        _expireGhost(cfg) {
            const ghost = this._lastSeen;
            const orderIndex = this._designatedOrderIndex;
            this._ghostActive = false;
            ghost.active = false;
            ghost.isGhost = false;
            ghost.hasData = false;
            this.designated = null;
            this.designatedLost = false;
            if (cfg.trafficAutoNext === true && this.tracks.length > 0) {
                let index = orderIndex;
                if (!(index >= 0 && index < this.tracks.length)) index = 0;
                if (this.selectById(this.tracks[index].id)) return;
            }
            this.designatedId = null;
            this._designatedOrderIndex = -1;
        }

        _updateGhost(nowMs) {
            if (!this._ghostActive) return;
            const ghost = this._lastSeen;
            const dt = Math.max(0, nowMs - ghost.lostAtMs);
            ghost.lla[0] = this._ghostStart[0] + ghost.veLat * dt;
            ghost.lla[1] = this._ghostStart[1] + ghost.veLon * dt;
            ghost.lla[2] = this._ghostStart[2] + ghost.veAlt * dt;
        }

        _refreshLivePositions() {
            const mp = window.multiplayer;
            const visible = mp && mp.visibleUsers;
            if (!visible) return;
            const tracks = this.tracks;
            for (let i = 0; i < tracks.length; i++) {
                const track = tracks[i];
                const user = visible[track.id];
                const lla = user && user.referencePoint && user.referencePoint.lla;
                if (lla && lla.length >= 3) {
                    const lat = lla[0];
                    const lon = lla[1];
                    const alt = lla[2];
                    if (
                        typeof lat === "number" &&
                        typeof lon === "number" &&
                        typeof alt === "number" &&
                        Number.isFinite(lat) &&
                        Number.isFinite(lon) &&
                        Number.isFinite(alt)
                    ) {
                        track.lla[0] = lat;
                        track.lla[1] = lon;
                        track.lla[2] = alt;
                    }
                }
            }
            if (
                this.designatedId !== null &&
                this.designated &&
                !this.designatedLost &&
                !this._ghostActive
            ) {
                const ghost = this._lastSeen;
                const live = this.designated;
                ghost.lla[0] = live.lla[0];
                ghost.lla[1] = live.lla[1];
                ghost.lla[2] = live.lla[2];
            }
        }

        _updateOcclusion(nowMs, cfg) {
            if (cfg.trafficOcclusion !== true) {
                if (this.designated) this.designated.occluded = false;
                this._lastSeen.occluded = false;
                this._occlusionId = null;
                this._occlusionValue = false;
                return;
            }
            const track = this.designated;
            if (!track) return;
            if (
                this._occlusionId === track.id &&
                nowMs - this._lastOcclusionMs < OCCLUSION_INTERVAL_MS
            ) {
                track.occluded = this._occlusionValue;
                return;
            }
            const viewer = window.geofs && window.geofs.api && window.geofs.api.viewer;
            const scene = viewer && viewer.scene;
            const camera = scene && scene.camera;
            const globe = scene && scene.globe;
            if (!camera || !globe || typeof globe.pick !== "function") {
                this._occlusionId = track.id;
                this._occlusionValue = false;
                track.occluded = false;
                return;
            }
            const scratch = getOcclusionScratch();
            if (!scratch) {
                this._occlusionId = track.id;
                this._occlusionValue = false;
                track.occluded = false;
                return;
            }
            this._lastOcclusionMs = nowMs;
            const Cesium = scratch.Cesium;
            const cameraPos = camera.positionWC;
            const target = scratch.target;
            const dir = scratch.dir;
            Cesium.Cartesian3.fromDegrees(
                track.lla[1],
                track.lla[0],
                track.lla[2],
                Cesium.Ellipsoid.WGS84,
                target,
            );
            Cesium.Cartesian3.subtract(target, cameraPos, dir);
            const targetDist = Cesium.Cartesian3.magnitude(dir);
            if (!(targetDist > 1)) {
                this._occlusionId = track.id;
                this._occlusionValue = false;
                track.occluded = false;
                return;
            }
            Cesium.Cartesian3.divideByScalar(dir, targetDist, dir);
            const ray = scratch.ray;
            ray.origin.x = cameraPos.x;
            ray.origin.y = cameraPos.y;
            ray.origin.z = cameraPos.z;
            ray.direction.x = dir.x;
            ray.direction.y = dir.y;
            ray.direction.z = dir.z;
            const hit = globe.pick(ray, scene);
            let occluded = false;
            if (hit) {
                const hitDist = Math.hypot(
                    hit.x - cameraPos.x,
                    hit.y - cameraPos.y,
                    hit.z - cameraPos.z,
                );
                occluded = hitDist < targetDist - 30;
            }
            this._occlusionId = track.id;
            this._occlusionValue = occluded;
            track.occluded = occluded;
            if (track !== this._lastSeen) this._lastSeen.occluded = occluded;
        }

        update(nowMsArg, cfg, snap, frame) {
            const now = finiteNum(nowMsArg, nowMs());
            if (frame && frame.aperture) {
                this._viewCenterX = frame.aperture.cx;
                this._viewCenterY = frame.aperture.cy;
            } else if (frame && Number.isFinite(frame.canvasW) && Number.isFinite(frame.canvasH)) {
                this._viewCenterX = frame.canvasW / 2;
                this._viewCenterY = frame.canvasH / 2;
            }
            if (!cfg || cfg.showTraffic === false) {
                this.reset();
                return;
            }
            this._refreshLivePositions();
            this._updateGhost(now);
            if (now - this._lastEvalMs >= EVAL_INTERVAL_MS) {
                this._lastEvalMs = now;
                this._evaluate(now, cfg, snap);
            }
            this._updateOcclusion(now, cfg);
        }
    }

    HMD.TrafficEngine = TrafficEngine;
    HMD.createTraffic = () => new TrafficEngine();
})();
