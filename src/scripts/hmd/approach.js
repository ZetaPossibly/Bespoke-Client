(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.approachLoaded) return;
    HMD.approachLoaded = true;

    const L = HMD.layers;
    if (!L) {
        console.error("[HMD] approach.js requires layers.js to load first.");
        return;
    }

    const clamp = L.clamp;
    const finiteOr = L.finiteOr;
    const wrap180 = L.wrap180;
    const lineOpt = L.lineOpt;
    const textOpt = L.textOpt;
    const panelOpt = L.panelOpt;
    const fillOpt = L.fillOpt;
    const getLayout = L.getLayout;

    const MODES = ["FLIGHT", "NAV", "APPROACH", "CUSTOM"];
    const ILS_RANGE_M = 33000;
    const LOC_FULL_SCALE_DEG = 2.5;
    const GS_FULL_SCALE_DEG = 0.6;

    const pointA = { x: NaN, y: NaN, inFront: false, inCanvas: false, inAperture: false };
    const pointB = { x: NaN, y: NaN, inFront: false, inCanvas: false, inAperture: false };
    const clamped = { x: 0, y: 0, angleRad: 0, clamped: false };
    const lla = [0, 0, 0];
    const diamondPts = [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
    ];
    const DIAMOND_OPTS = Object.create(null);
    function diamondOpt(color, width) {
        const key = color + ":" + width;
        let o = DIAMOND_OPTS[key];
        if (!o) {
            o = { color: color, width: width, halo: true, closed: true };
            DIAMOND_OPTS[key] = o;
        }
        return o;
    }

    function drawDiamond(draw, ctx, x, y, size, color, width, hollow) {
        diamondPts[0].x = x;
        diamondPts[0].y = y - size;
        diamondPts[1].x = x + size;
        diamondPts[1].y = y;
        diamondPts[2].x = x;
        diamondPts[2].y = y + size;
        diamondPts[3].x = x - size;
        diamondPts[3].y = y;
        draw.polyline(ctx, diamondPts, diamondOpt(color, width));
        if (!hollow) {
            draw.circle(ctx, x, y, Math.max(1.4, size * 0.28), fillOpt(color));
        }
    }

    // ------------------------------------------------------------------
    // approach.ilsScales
    // ------------------------------------------------------------------
    function renderIlsScales(ctx, snap, tracks, frame, draw, cfg) {
        const nav = snap.nav;
        if (!nav || !nav.ils) return;
        const lay = getLayout(frame, cfg, snap);
        const ap = frame.aperture;
        const cx = lay.cx;
        const textSize = lay.dense ? 8 : lay.compact ? 9 : 10;
        const inRange =
            nav.valid &&
            nav.hasCourse &&
            nav.inRange &&
            Number.isFinite(nav.distanceM) &&
            nav.distanceM <= ILS_RANGE_M;
        const outOfRange =
            nav.valid && Number.isFinite(nav.distanceM) && nav.distanceM > ILS_RANGE_M;
        const valid =
            inRange &&
            Number.isFinite(nav.courseDeviationDeg) &&
            Number.isFinite(nav.glideAngleDeviationDeg);

        const locHalf = Math.min(lay.dense ? 30 : lay.compact ? 42 : Math.min(ap.w * 0.2, 80), Math.max(12, (ap.w - 28) / 2));
        let yLoc = Math.min(lay.cy + ap.h * 0.22, ap.y + ap.h - (lay.compact ? 44 : 68));
        if (yLoc < ap.y + 44) yLoc = ap.y + 44;
        const gsHalf = Math.min(lay.compact ? 28 : 40, Math.max(12, ap.h * 0.13));
        const xGs = Math.min(cx + locHalf + (lay.compact ? 22 : 34), ap.x + ap.w - 24);
        const yGs = clamp(lay.cy - Math.min(ap.h * 0.02, 10), ap.y + gsHalf + 20, ap.y + ap.h - gsHalf - 24);

        const locColor = valid ? "primary" : "muted";
        const gsColor = valid ? "primary" : "muted";

        draw.line(ctx, cx - locHalf, yLoc, cx + locHalf, yLoc, lineOpt("secondary", 1.2, true));
        for (let i = -2; i <= 2; i++) {
            const tx = cx + (locHalf / 2) * i;
            const tick = i === 0 ? 5 : 3;
            draw.line(ctx, tx, yLoc - tick, tx, yLoc + tick, lineOpt("secondary", 1.1, true));
        }
        draw.line(ctx, xGs, yGs - gsHalf, xGs, yGs + gsHalf, lineOpt("secondary", 1.2, true));
        for (let i = -2; i <= 2; i++) {
            const ty = yGs + (gsHalf / 2) * i;
            const tick = i === 0 ? 5 : 3;
            draw.line(ctx, xGs - tick, ty, xGs + tick, ty, lineOpt("secondary", 1.1, true));
        }

        const locDev = finiteOr(nav.courseDeviationDeg, 0);
        const gsDev = finiteOr(nav.glideAngleDeviationDeg, 0);
        const locX = cx + clamp(valid ? locDev / LOC_FULL_SCALE_DEG : 0, -1, 1) * locHalf;
        const gsY = yGs - clamp(valid ? gsDev / GS_FULL_SCALE_DEG : 0, -1, 1) * gsHalf;
        const diaSize = lay.compact ? 5.5 : 6.5;
        drawDiamond(draw, ctx, locX, yLoc, diaSize, locColor, valid ? 1.8 : 1.3, !valid);
        drawDiamond(draw, ctx, xGs, gsY, diaSize, gsColor, valid ? 1.8 : 1.3, !valid);

        const ident = nav.ident ? " " + nav.ident : "";
        draw.haloText(
            ctx,
            "ILS" + ident,
            cx - locHalf,
            yLoc - (lay.compact ? 13 : 15),
            textOpt("secondary", textSize, "left"),
        );
        draw.haloText(
            ctx,
            "GS",
            xGs,
            yGs - gsHalf - 9,
            textOpt("secondary", textSize, "center"),
        );
        if (!valid) {
            const flag = outOfRange ? "ILS OUT OF RANGE" : "ILS NO SIGNAL";
            draw.haloText(
                ctx,
                flag,
                cx,
                yLoc + (lay.compact ? 20 : 23),
                textOpt("warning", textSize, "center"),
            );
        } else {
            draw.haloText(
                ctx,
                nav.isTo ? "TO" : "FROM",
                cx + locHalf,
                yLoc - (lay.compact ? 13 : 15),
                textOpt("primary", textSize, "right"),
            );
        }
    }

    // ------------------------------------------------------------------
    // approach.flightDirector
    // ------------------------------------------------------------------
    function renderFlightDirector(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        const ap = frame.aperture;
        const cx = lay.cx;
        const cy = lay.cy;
        const nav = snap.nav;
        const auto = snap.autopilot;
        const alt = snap.alt;
        const heading = finiteOr(snap.attitude.heading360, 0);

        const maxBank = Math.max(5, finiteOr(auto.maxBankDeg, 25));
        const maxPitch = Math.max(5, Math.abs(finiteOr(auto.maxPitchDeg, 15)));
        let bankCmd = NaN;
        let pitchCmd = NaN;
        let latValid = false;
        let vertValid = false;

        const ilsValid =
            !!(nav && nav.ils && nav.valid && nav.hasCourse && nav.inRange) &&
            Number.isFinite(nav.distanceM) &&
            nav.distanceM <= ILS_RANGE_M;

        if (auto.available && auto.on) {
            if (
                (auto.mode === "NAV" || auto.mode === "NOR") &&
                nav &&
                nav.valid &&
                nav.inRange &&
                nav.hasCourse &&
                Number.isFinite(nav.courseDeviationDeg)
            ) {
                bankCmd = clamp(nav.courseDeviationDeg * 2, -maxBank, maxBank);
                latValid = true;
            } else if (Number.isFinite(auto.courseDeg)) {
                bankCmd = clamp(wrap180(auto.courseDeg - heading) * 1.0, -maxBank, maxBank);
                latValid = true;
            }
            if (ilsValid && auto.vnav && Number.isFinite(nav.glideAngleDeviationDeg)) {
                pitchCmd = clamp(nav.glideAngleDeviationDeg * 6, -maxPitch, maxPitch);
                vertValid = true;
            } else if (Number.isFinite(auto.verticalSpeedFpm)) {
                pitchCmd = clamp(
                    (auto.verticalSpeedFpm - finiteOr(alt.verticalSpeedFpm, 0)) / 200,
                    -maxPitch,
                    maxPitch,
                );
                vertValid = true;
            } else if (Number.isFinite(auto.altitudeFt)) {
                const desiredVs = clamp((auto.altitudeFt - alt.mslFt) * 0.5, -1500, 1500);
                pitchCmd = clamp(
                    (desiredVs - finiteOr(alt.verticalSpeedFpm, 0)) / 200,
                    -maxPitch,
                    maxPitch,
                );
                vertValid = true;
            }
        } else if (ilsValid && Number.isFinite(nav.courseDeviationDeg)) {
            bankCmd = clamp(nav.courseDeviationDeg * 2, -25, 25);
            pitchCmd = Number.isFinite(nav.glideAngleDeviationDeg)
                ? clamp(nav.glideAngleDeviationDeg * 6, -15, 15)
                : 0;
            latValid = true;
            vertValid = Number.isFinite(nav.glideAngleDeviationDeg);
        }

        const hasGuidance = latValid || vertValid;
        const maxShift = Math.min(ap.w, ap.h) * 0.18;
        const barW = Math.min(ap.w * 0.12, 42);
        const barH = Math.min(ap.h * 0.12, 36);
        const color = hasGuidance ? "primary" : "muted";

        if (latValid) {
            const shift = clamp((bankCmd / maxBank) * maxShift, -maxShift, maxShift);
            const bx = cx + shift;
            draw.line(ctx, bx, cy - barH, bx, cy + barH, lineOpt("primary", 2, true));
        }
        if (vertValid) {
            const shift = clamp((pitchCmd / maxPitch) * maxShift, -maxShift, maxShift);
            const by = cy - shift;
            draw.line(ctx, cx - barW, by, cx + barW, by, lineOpt("primary", 2, true));
        }

        const size = lay.dense ? 8 : lay.compact ? 9 : 10;
        const text = "FD (COMP)";
        const w = Math.ceil(text.length * size * 0.62 + 16);
        const h = size + 8;
        let tx = cx + Math.min(ap.w * 0.14, 46);
        if (tx + w / 2 > ap.x + ap.w - 6) tx = ap.x + ap.w - 6 - w / 2;
        let ty = cy - Math.min(ap.h * 0.15, 52);
        if (ty - h / 2 < ap.y + 4) ty = ap.y + 4 + h / 2;
        draw.panel(ctx, tx - w / 2, ty - h / 2, w, h, panelOpt(color));
        draw.cornerBox(ctx, tx - w / 2, ty - h / 2, w, h, 4, lineOpt(color, 1.0, true));
        draw.haloText(ctx, text, tx, ty, textOpt(color, size, "center"));
    }

    // ------------------------------------------------------------------
    // approach.runwayOutline
    // ------------------------------------------------------------------
    function projectLla(frame, llaArray, out) {
        frame.projectWorld(llaArray, out);
        return out.inFront && Number.isFinite(out.x) && Number.isFinite(out.y);
    }

    function drawWorldSegment(ctx, frame, draw, aLla, bLla, opt, dashed) {
        const aOk = projectLla(frame, aLla, pointA);
        const bOk = projectLla(frame, bLla, pointB);
        if (!aOk || !bOk) return false;
        if (dashed) {
            draw.dashedLine(ctx, pointA.x, pointA.y, pointB.x, pointB.y, 7, 6, opt);
        } else {
            draw.line(ctx, pointA.x, pointA.y, pointB.x, pointB.y, opt);
        }
        return true;
    }

    function renderRunwayOutline(ctx, snap, tracks, frame, draw, cfg) {
        const rw = snap.runways && snap.runways.runway;
        if (!rw || !rw.valid) return;
        const lay = getLayout(frame, cfg, snap);
        const optEdge = lineOpt("info", 1.5, true);
        const optThreshold = lineOpt("info", 2.1, true);
        const optFar = lineOpt("secondary", 1.2, true);
        const optGround = lineOpt("secondary", 1.2, true);
        const optGs = lineOpt("info", 1.3, true);

        drawWorldSegment(ctx, frame, draw, rw.approachStart, rw.threshold1, optGround, true);
        drawWorldSegment(ctx, frame, draw, rw.gsStart, rw.threshold1, optGs, true);
        drawWorldSegment(ctx, frame, draw, rw.corner1L, rw.corner1R, optThreshold, false);
        drawWorldSegment(ctx, frame, draw, rw.corner2L, rw.corner2R, optFar, false);
        drawWorldSegment(ctx, frame, draw, rw.corner1L, rw.corner2L, optEdge, false);
        drawWorldSegment(ctx, frame, draw, rw.corner1R, rw.corner2R, optEdge, false);

        if (projectLla(frame, rw.aiming, pointA)) {
            draw.circle(ctx, pointA.x, pointA.y, lay.compact ? 3 : 4, lineOpt("info", 1.3, true));
            draw.line(
                ctx,
                pointA.x - (lay.compact ? 5 : 7),
                pointA.y,
                pointA.x + (lay.compact ? 5 : 7),
                pointA.y,
                lineOpt("info", 1.2, true),
            );
        }
        if (projectLla(frame, rw.threshold1, pointB)) {
            const size = lay.dense ? 8 : lay.compact ? 9 : 10;
            const label = "DB RWY" + (rw.icao ? " " + rw.icao : "");
            const ap = frame.aperture;
            const tx = clamp(pointB.x, ap.x + 4, ap.x + ap.w - 4);
            const ty = clamp(pointB.y - 12, ap.y + 12, ap.y + ap.h - 8);
            draw.haloText(ctx, label, tx, ty, textOpt("secondary", size, "center"));
        }
    }

    // ------------------------------------------------------------------
    // approach.nearbyAirports
    // ------------------------------------------------------------------
    function renderNearbyAirports(ctx, snap, tracks, frame, draw, cfg) {
        const airports = snap.airports;
        if (!airports || airports.count <= 0) return;
        const lay = getLayout(frame, cfg, snap);
        const size = lay.dense ? 8 : lay.compact ? 9 : 10;
        const items = airports.items;
        for (let i = 0; i < airports.count; i++) {
            const item = items[i];
            lla[0] = item.lat;
            lla[1] = item.lon;
            lla[2] = finiteOr(item.altM, 0);
            frame.projectWorld(lla, pointA);
            const inFront =
                pointA.inFront && Number.isFinite(pointA.x) && Number.isFinite(pointA.y);
            if (!inFront) continue;
            frame.clampToAperture(pointA.x, pointA.y, true, 12, clamped);
            if (!clamped.clamped) {
                drawDiamond(draw, ctx, clamped.x, clamped.y, 3.5, "secondary", 1.2, true);
                draw.haloText(
                    ctx,
                    item.icao,
                    clamped.x + 7,
                    clamped.y,
                    textOpt("secondary", size, "left"),
                );
            } else {
                draw.circle(ctx, clamped.x, clamped.y, 2.2, fillOpt("muted"));
            }
        }
    }

    HMD.registerLayer({
        id: "approach.ilsScales",
        group: "approach",
        order: 260,
        minDeclutter: "MEDIUM",
        displayModes: MODES,
        isVisible: (cfg, snap) =>
            cfg.showIlsScales !== false && !!(snap.nav && snap.nav.ils),
        render: renderIlsScales,
    });
    HMD.registerLayer({
        id: "approach.flightDirector",
        group: "approach",
        order: 270,
        minDeclutter: "MEDIUM",
        displayModes: MODES,
        isVisible: (cfg) => cfg.showFlightDirector !== false,
        render: renderFlightDirector,
    });
    HMD.registerLayer({
        id: "approach.runwayOutline",
        group: "approach",
        order: 280,
        minDeclutter: "MEDIUM",
        displayModes: MODES,
        isVisible: (cfg, snap) =>
            cfg.showRunwayOutline !== false &&
            !!(snap.runways && snap.runways.runway && snap.runways.runway.valid),
        render: renderRunwayOutline,
    });
    HMD.registerLayer({
        id: "approach.nearbyAirports",
        group: "approach",
        order: 290,
        minDeclutter: "FULL",
        displayModes: MODES,
        isVisible: (cfg) => cfg.showNearbyAirports === true,
        render: renderNearbyAirports,
    });

    HMD.approachLayersReady = true;
})();
