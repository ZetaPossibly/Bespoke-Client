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

    function buildWildcard(pattern, exact) {
        let source = exact ? "^" : "";
        for (let i = 0; i < pattern.length; i++) {
            const ch = pattern.charAt(i);
            if (ch === "*") source += ".*";
            else if (ch === "?") source += ".";
            else source += ch.replace(WILDCARD_ESCAPE, "\\$&");
        }
        if (exact) source += "$";
        return new RegExp(source);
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
                patterns.push({
                    kind: "wildcard",
                    lower: lower,
                    regex: buildWildcard(lower, exact),
                });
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

    function matchesInclude(filters, callsignLower) {
        return filters.include.length === 0 || matchesList(filters.include, callsignLower);
    }

    function formatShortRange(rangeM, units) {
        if (!Number.isFinite(rangeM)) return "N/A";
        if (units === "nm") {
            const nm = rangeM * NM_PER_M;
            return (nm < 10 ? nm.toFixed(1) : String(Math.round(nm))) + "nm";
        }
        const km = rangeM / 1000;
        return (km < 10 ? km.toFixed(1) : String(Math.round(km))) + "km";
    }

    function formatRangeKm(rangeM) {
        if (!Number.isFinite(rangeM)) return "N/A";
        return (rangeM / 1000).toFixed(1) + " km";
    }

    function formatRelAltKm(relAltFt) {
        if (!Number.isFinite(relAltFt)) return "N/A";
        let text = (relAltFt / METERS_TO_FEET / 1000).toFixed(1);
        if (text === "-0.0") text = "0.0";
        return text + " km";
    }

    function formatSpeedMps(speedMps) {
        return Number.isFinite(speedMps)
            ? Math.round(speedMps) + " m/s"
            : "N/A";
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

    function createTrack() {
        return {
            id: "",
            lla: [0, 0, 0],
            veLat: 0,
            veLon: 0,
            veAlt: 0,
            hasVelocity: false,
            callsignLower: "",
            callsignText: "N/A",
            isTraffic: false,
            stale: false,
            lostAtMs: 0,
            durationMs: 0,
            rangeM: 0,
            horizM: 0,
            bearingDeg: 0,
            relBearingDeg: 0,
            elevationDeg: 0,
            relAltFt: 0,
            verticalTrendFpm: 0,
            groundSpeedMps: NaN,
            closureKts: NaN,
            viewAngleDeg: 0,
            occluded: false,
            rangeText: "",
            speedText: "",
            relAltText: "",
            rangeShortText: "",
            listAltText: "",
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
        target.callsignLower = source.callsignLower;
        target.callsignText = source.callsignText;
        target.isTraffic = source.isTraffic;
        target.stale = source.stale;
        target.rangeM = source.rangeM;
        target.horizM = source.horizM;
        target.bearingDeg = source.bearingDeg;
        target.relBearingDeg = source.relBearingDeg;
        target.elevationDeg = source.elevationDeg;
        target.relAltFt = source.relAltFt;
        target.verticalTrendFpm = source.verticalTrendFpm;
        target.groundSpeedMps = source.groundSpeedMps;
        target.closureKts = source.closureKts;
        target.viewAngleDeg = source.viewAngleDeg;
        target.occluded = source.occluded;
        target.rangeText = source.rangeText;
        target.speedText = source.speedText;
        target.relAltText = source.relAltText;
        target.rangeShortText = source.rangeShortText;
        target.listAltText = source.listAltText;
        target.cueText = source.cueText;
    }

    function refreshTrackText(track, cfg) {
        const units = cfg && cfg.trafficUnits === "nm" ? "nm" : "km";
        const roundedTrend = Math.round(track.verticalTrendFpm);
        const arrow =
            roundedTrend > 100 ? "↑" : roundedTrend < -100 ? "↓" : "";
        track.rangeText = formatRangeKm(track.rangeM);
        track.speedText = formatSpeedMps(track.groundSpeedMps);
        track.relAltText = formatRelAltKm(track.relAltFt);
        track.rangeShortText = formatShortRange(track.rangeM, units);
        track.listAltText = formatShortAlt(track.relAltFt, arrow);
        const rel = Math.round(track.relBearingDeg);
        track.cueText =
            "TRACK " +
            track.callsignText +
            " " +
            (rel > 0 ? "+" : "") +
            rel +
            "°";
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
            this._entries = new Map();
            this.designatedTracks = [];
            this.designated = null;
            this.designatedLost = false;
            this._navCursorId = null;
            this._suppressed = new Set();
            this._autoOff = false;
            this._autoActive = false;
            this._lastEvalMs = -Infinity;
            this._lastOcclusionMs = -Infinity;
            this._occlusionCursor = 0;
            this._filterCache = null;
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
            this._entries.clear();
            this.designatedTracks.length = 0;
            this.designated = null;
            this.designatedLost = false;
            this._navCursorId = null;
            this._suppressed.clear();
            this._autoOff = false;
            this._autoActive = false;
            this._lastEvalMs = -Infinity;
            this._lastOcclusionMs = -Infinity;
            this._occlusionCursor = 0;
            this.screenRects.length = 0;
            this._filterCache = null;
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

        _ensureEntry(id) {
            let entry = this._entries.get(id);
            if (!entry) {
                entry = {
                    id: id,
                    auto: false,
                    manual: false,
                    track: null,
                    ghost: createTrack(),
                    hasGhost: false,
                    ghostActive: false,
                    ghostStart: [0, 0, 0],
                    lostAtMs: 0,
                    durationMs: 0,
                    lost: false,
                    occluded: false,
                    orderIndex: -1,
                };
                this._entries.set(id, entry);
            }
            return entry;
        }

        _publishDesignations() {
            const list = this.designatedTracks;
            list.length = 0;
            for (const entry of this._entries.values()) {
                if (entry.track) list.push(entry);
            }
            const first = list.length > 0 ? list[0] : null;
            this.designated = first ? first.track : null;
            this.designatedLost = first ? first.lost : false;
        }

        isDesignated(id) {
            return this._entries.has(String(id));
        }

        selectById(id) {
            if (id === null || id === undefined) return false;
            const key = String(id);
            for (let i = 0; i < this.tracks.length; i++) {
                const track = this.tracks[i];
                if (track.id !== key) continue;
                this._suppressed.delete(key);
                const entry = this._ensureEntry(key);
                entry.manual = true;
                entry.track = track;
                entry.lost = false;
                entry.ghostActive = false;
                entry.orderIndex = i;
                copyTrackState(track, entry.ghost);
                entry.hasGhost = true;
                track.occluded = entry.occluded;
                this._navCursorId = key;
                this._publishDesignations();
                return true;
            }
            return false;
        }

        toggleById(id) {
            if (id === null || id === undefined) return false;
            const key = String(id);
            if (this._entries.has(key)) {
                this._entries.delete(key);
                if (this._autoActive) this._suppressed.add(key);
                this._publishDesignations();
                return true;
            }
            return this.selectById(key);
        }

        cycle(step) {
            const count = this.tracks.length;
            if (count === 0) return false;
            const direction = step < 0 ? -1 : 1;
            let start = -1;
            if (this._navCursorId !== null) {
                for (let i = 0; i < count; i++) {
                    if (this.tracks[i].id === this._navCursorId) {
                        start = i;
                        break;
                    }
                }
            }
            if (start < 0) start = direction > 0 ? -1 : 0;
            for (let n = 1; n <= count; n++) {
                const index = ((start + direction * n) % count + count) % count;
                const track = this.tracks[index];
                if (this._entries.has(track.id)) continue;
                return this.selectById(track.id);
            }
            return false;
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
                    if (this._entries.has(rect.id)) continue;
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
                    if (this._entries.has(track.id)) continue;
                    if (track.viewAngleDeg < bestAngle) {
                        bestAngle = track.viewAngleDeg;
                        bestId = track.id;
                    }
                }
            }
            return bestId === null ? false : this.selectById(bestId);
        }

        clearDesignation() {
            this._entries.clear();
            this._suppressed.clear();
            this._navCursorId = null;
            this._autoActive = false;
            this._autoOff = true;
            this._occlusionCursor = 0;
            this._publishDesignations();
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
            if (!cache || cache.includeRaw !== includeRaw) {
                this._autoOff = false;
                this._suppressed.clear();
            }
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
            if (!track.hasVelocity) {
                track.groundSpeedMps = NaN;
                track.closureKts = NaN;
                return;
            }
            const cosLat = Math.cos(lat * DEG2RAD);
            const tgtEast = track.veLon * 1000 * M_PER_DEG * cosLat;
            const tgtNorth = track.veLat * 1000 * M_PER_DEG;
            const tgtUp = track.veAlt * 1000;
            track.groundSpeedMps = Math.hypot(tgtEast, tgtNorth, tgtUp);
            if (range < 1e-3) {
                track.closureKts = NaN;
                return;
            }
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
                    track.callsignLower = callsignLower;
                    track.callsignText = callsign || "N/A";
                    track.isTraffic = isTraffic;
                    track.stale = ageMs > maxAgeMs * 0.6;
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
            this._syncDesignations(nowMs, cfg, filters);
        }

        _syncDesignations(nowMs, cfg, filters) {
            const autoDesignate = !this._autoOff;
            this._autoActive = autoDesignate;
            const tracks = this.tracks;
            const liveIndexById = this._liveIndexById || (this._liveIndexById = new Map());
            liveIndexById.clear();
            for (let i = 0; i < tracks.length; i++) {
                const track = tracks[i];
                track.occluded = false;
                liveIndexById.set(track.id, i);
                if (
                    autoDesignate &&
                    !this._suppressed.has(track.id) &&
                    matchesInclude(filters, track.callsignLower)
                ) {
                    const entry = this._ensureEntry(track.id);
                    entry.auto = true;
                }
            }
            const expired = this._expired || (this._expired = []);
            expired.length = 0;
            for (const [id, entry] of this._entries) {
                const liveIndex = liveIndexById.get(id);
                const live = liveIndex === undefined ? null : tracks[liveIndex];
                if (entry.auto) {
                    const allowed =
                        autoDesignate &&
                        !this._suppressed.has(id) &&
                        (!live || matchesInclude(filters, live.callsignLower));
                    if (!allowed) {
                        entry.auto = false;
                        if (!entry.manual) {
                            this._entries.delete(id);
                            continue;
                        }
                    }
                }
                if (live) {
                    entry.track = live;
                    entry.lost = false;
                    entry.ghostActive = false;
                    entry.orderIndex = liveIndex;
                    copyTrackState(live, entry.ghost);
                    entry.hasGhost = true;
                    live.occluded = entry.occluded;
                    continue;
                }
                if (!entry.hasGhost) {
                    this._entries.delete(id);
                    continue;
                }
                if (!entry.ghostActive) {
                    const ghostSec = clamp(finiteNum(cfg.trafficGhostSec, 3), 2, 5);
                    entry.ghostStart[0] = entry.ghost.lla[0];
                    entry.ghostStart[1] = entry.ghost.lla[1];
                    entry.ghostStart[2] = entry.ghost.lla[2];
                    entry.lostAtMs = nowMs;
                    entry.durationMs =
                        (entry.ghost.isTraffic ? ghostSec * 2 : ghostSec) * 1000;
                    entry.ghostActive = true;
                }
                if (nowMs - entry.lostAtMs > entry.durationMs) {
                    expired.push(entry);
                    this._entries.delete(id);
                    continue;
                }
                this._updateEntryGhost(entry, nowMs);
                this._computeGeometry(entry.ghost);
                entry.ghost.occluded = entry.occluded;
                refreshTrackText(entry.ghost, cfg);
                entry.track = entry.ghost;
                entry.lost = true;
            }
            let hasAuto = false;
            for (const entry of this._entries.values()) {
                if (entry.auto) {
                    hasAuto = true;
                    break;
                }
            }
            if (expired.length > 0 && cfg.trafficAutoNext === true && !hasAuto) {
                for (let i = 0; i < expired.length; i++) {
                    const start = Math.max(0, expired[i].orderIndex);
                    for (let n = 0; n < tracks.length; n++) {
                        const candidate = tracks[(start + n) % tracks.length];
                        if (this._entries.has(candidate.id)) continue;
                        this.selectById(candidate.id);
                        break;
                    }
                }
            }
            this._publishDesignations();
        }

        _updateEntryGhost(entry, nowMs) {
            if (!entry.ghostActive) return;
            const ghost = entry.ghost;
            const dt = Math.max(0, nowMs - entry.lostAtMs);
            ghost.lla[0] = entry.ghostStart[0] + ghost.veLat * dt;
            ghost.lla[1] = entry.ghostStart[1] + ghost.veLon * dt;
            ghost.lla[2] = entry.ghostStart[2] + ghost.veAlt * dt;
        }

        _updateGhosts(nowMs) {
            for (const entry of this._entries.values()) {
                if (entry.ghostActive) this._updateEntryGhost(entry, nowMs);
            }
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
            for (const entry of this._entries.values()) {
                if (!entry.track || entry.lost) continue;
                const live = entry.track;
                entry.ghost.lla[0] = live.lla[0];
                entry.ghost.lla[1] = live.lla[1];
                entry.ghost.lla[2] = live.lla[2];
            }
        }

        _updateOcclusion(nowMs, cfg) {
            const list = this.designatedTracks;
            if (cfg.trafficOcclusion !== true) {
                for (let i = 0; i < list.length; i++) {
                    const entry = list[i];
                    entry.occluded = false;
                    if (entry.track) entry.track.occluded = false;
                    if (entry.ghost) entry.ghost.occluded = false;
                }
                return;
            }
            if (list.length === 0) return;
            if (nowMs - this._lastOcclusionMs < OCCLUSION_INTERVAL_MS) return;
            this._lastOcclusionMs = nowMs;
            const entry = list[this._occlusionCursor % list.length];
            this._occlusionCursor = (this._occlusionCursor + 1) % list.length;
            const track = entry && entry.track;
            if (!track) return;
            let occluded = false;
            const viewer = window.geofs && window.geofs.api && window.geofs.api.viewer;
            const scene = viewer && viewer.scene;
            const camera = scene && scene.camera;
            const globe = scene && scene.globe;
            const scratch =
                camera && globe && typeof globe.pick === "function"
                    ? getOcclusionScratch()
                    : null;
            if (scratch) {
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
                if (targetDist > 1) {
                    Cesium.Cartesian3.divideByScalar(dir, targetDist, dir);
                    const ray = scratch.ray;
                    ray.origin.x = cameraPos.x;
                    ray.origin.y = cameraPos.y;
                    ray.origin.z = cameraPos.z;
                    ray.direction.x = dir.x;
                    ray.direction.y = dir.y;
                    ray.direction.z = dir.z;
                    const hit = globe.pick(ray, scene);
                    if (hit) {
                        const hitDist = Math.hypot(
                            hit.x - cameraPos.x,
                            hit.y - cameraPos.y,
                            hit.z - cameraPos.z,
                        );
                        occluded = hitDist < targetDist - 30;
                    }
                }
            }
            entry.occluded = occluded;
            track.occluded = occluded;
            if (entry.ghost) entry.ghost.occluded = occluded;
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
            this._updateGhosts(now);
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
