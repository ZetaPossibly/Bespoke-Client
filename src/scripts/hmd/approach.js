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
    const fillOpt = L.fillOpt;
    const getLayout = L.getLayout;

    const ILS_RANGE_M = 33000;
    // Non-nearest runway outlines are drawn only within this range.
    const RUNWAY_SECONDARY_RANGE_M = 20 * 1852;
    const RUNWAY_LABEL_CAP = 8;
    const runwayLabelBoxes = new Array(RUNWAY_LABEL_CAP * 4).fill(0);
    const LOC_FULL_SCALE_DEG = 2.5;
    const GS_FULL_SCALE_DEG = 0.6;
    // Extra room in pixels around the aperture for clipped runway lines.
    const CLIP_MARGIN = 16;
    const clipState = { t0: 0, t1: 1 };
    const clipA = { x: 0, y: 0 };
    const clipB = { x: 0, y: 0 };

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
            draw.circle(ctx, x, y, Math.max(1.2, size * 0.24), fillOpt(color));
        }
    }

    // approach.ilsScales
    function renderIlsScales(ctx, snap, tracks, frame, draw, cfg) {
        const nav = snap.nav;
        if (!nav || !nav.ils) return;
        const lay = getLayout(frame, cfg, snap);
        if (!lay.fixedVisible) return;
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

        const locHalf = Math.min(
            lay.dense ? 30 : lay.compact ? 42 : Math.min(lay.visW * 0.2, 80),
            Math.max(12, (lay.visW - 28) / 2),
        );
        const yLow = lay.top + 44;
        const yHigh = lay.bottom - (lay.compact ? 44 : 68);
        let yLoc = lay.cy + lay.visH * 0.22;
        if (yHigh < yLow) yLoc = lay.bottom - (lay.compact ? 16 : 20);
        else yLoc = clamp(yLoc, yLow, yHigh);
        const gsHalf = Math.min(lay.compact ? 28 : 40, Math.max(12, lay.visH * 0.13));
        const xGs = Math.min(cx + locHalf + (lay.compact ? 22 : 34), lay.right - 24);
        const gsLow = lay.top + gsHalf + 20;
        const gsHigh = lay.bottom - gsHalf - 24;
        const yGs =
            gsHigh > gsLow
                ? clamp(lay.cy - Math.min(lay.visH * 0.02, 10), gsLow, gsHigh)
                : lay.cy;

        const locColor = valid ? "primary" : "muted";
        const gsColor = valid ? "primary" : "muted";

        draw.line(ctx, cx - locHalf, yLoc, cx + locHalf, yLoc, lineOpt("secondary", 1.0, true));
        for (let i = -2; i <= 2; i++) {
            const tx = cx + (locHalf / 2) * i;
            const tick = i === 0 ? 4 : 2.5;
            draw.line(ctx, tx, yLoc - tick, tx, yLoc + tick, lineOpt("secondary", 1.0, true));
        }
        draw.line(ctx, xGs, yGs - gsHalf, xGs, yGs + gsHalf, lineOpt("secondary", 1.0, true));
        for (let i = -2; i <= 2; i++) {
            const ty = yGs + (gsHalf / 2) * i;
            const tick = i === 0 ? 4 : 2.5;
            draw.line(ctx, xGs - tick, ty, xGs + tick, ty, lineOpt("secondary", 1.0, true));
        }

        const locDev = finiteOr(nav.courseDeviationDeg, 0);
        const gsDev = finiteOr(nav.glideAngleDeviationDeg, 0);
        const locX = cx + clamp(valid ? locDev / LOC_FULL_SCALE_DEG : 0, -1, 1) * locHalf;
        const gsY = yGs - clamp(valid ? gsDev / GS_FULL_SCALE_DEG : 0, -1, 1) * gsHalf;
        const diaSize = lay.compact ? 4.5 : 5.5;
        drawDiamond(draw, ctx, locX, yLoc, diaSize, locColor, valid ? 1.3 : 1.0, !valid);
        drawDiamond(draw, ctx, xGs, gsY, diaSize, gsColor, valid ? 1.3 : 1.0, !valid);

        const ident = nav.ident ? " " + nav.ident : "";
        draw.haloText(
            ctx,
            "ILS" + ident,
            cx - locHalf,
            yLoc - (lay.compact ? 12 : 14),
            textOpt("secondary", textSize, "left", "normal"),
        );
        draw.haloText(
            ctx,
            "GS",
            xGs,
            yGs - gsHalf - 9,
            textOpt("secondary", textSize, "center", "normal"),
        );
        if (!valid) {
            const flag = outOfRange ? "ILS OUT OF RANGE" : "ILS NO SIGNAL";
            draw.haloText(
                ctx,
                flag,
                cx,
                yLoc + (lay.compact ? 20 : 23),
                textOpt("warning", textSize, "center", "normal"),
            );
        } else {
            draw.haloText(
                ctx,
                nav.isTo ? "TO" : "FROM",
                cx + locHalf,
                yLoc - (lay.compact ? 12 : 14),
                textOpt("primary", textSize, "right", "normal"),
            );
        }
    }

     
    // approach.flightDirector
     
    function renderFlightDirector(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        if (!lay.fixedVisible) return;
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
        const maxShift = Math.min(lay.visW, lay.visH) * 0.18;
        const barW = Math.min(lay.visW * 0.12, 42);
        const barH = Math.min(lay.visH * 0.12, 36);
        if (latValid) {
            const shift = clamp((bankCmd / maxBank) * maxShift, -maxShift, maxShift);
            const bx = cx + shift;
            draw.line(ctx, bx, cy - barH, bx, cy + barH, lineOpt("primary", 1.6, true));
        }
        if (vertValid) {
            const shift = clamp((pitchCmd / maxPitch) * maxShift, -maxShift, maxShift);
            const by = cy - shift;
            draw.line(ctx, cx - barW, by, cx + barW, by, lineOpt("primary", 1.6, true));
        }

        const size = lay.dense ? 8 : lay.compact ? 9 : 10;
        const text = "FD (COMP)";
        const halfW = text.length * size * 0.31;
        let tx = cx + Math.min(lay.visW * 0.14, 46);
        const minTx = lay.left + 6 + halfW;
        const maxTx = lay.right - 6 - halfW;
        if (maxTx >= minTx) tx = clamp(tx, minTx, maxTx);
        else tx = lay.cx;
        let ty = cy - Math.min(lay.visH * 0.15, 52);
        if (ty - size / 2 < lay.top + 4) ty = lay.top + 4 + size / 2;
        if (ty + size / 2 > lay.bottom - 4) ty = Math.max(lay.top + 4 + size / 2, lay.bottom - 4 - size / 2);
        draw.haloText(
            ctx,
            text,
            tx,
            ty,
            textOpt(hasGuidance ? "secondary" : "muted", size, "center", "normal"),
        );
    }

     
    // approach.runwayOutline
     
    function projectLla(frame, llaArray, out) {
        frame.projectWorld(llaArray, out);
        return out.inFront && Number.isFinite(out.x) && Number.isFinite(out.y);
    }

    function clipEdge(p, q) {
        if (p === 0) return q >= 0;
        const r = q / p;
        if (p < 0) {
            if (r > clipState.t1) return false;
            if (r > clipState.t0) clipState.t0 = r;
        } else {
            if (r < clipState.t0) return false;
            if (r < clipState.t1) clipState.t1 = r;
        }
        return true;
    }

    // Liang-Barsky clip. Near-plane clipping can put endpoints millions of pixels
    // off-screen; dashed lines over that span stall the 2D canvas for seconds.
    function clipSegmentToRect(x1, y1, x2, y2, minX, minY, maxX, maxY, outA, outB) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
        clipState.t0 = 0;
        clipState.t1 = 1;
        if (
            !clipEdge(-dx, x1 - minX) ||
            !clipEdge(dx, maxX - x1) ||
            !clipEdge(-dy, y1 - minY) ||
            !clipEdge(dy, maxY - y1)
        ) {
            return false;
        }
        outA.x = x1 + dx * clipState.t0;
        outA.y = y1 + dy * clipState.t0;
        outB.x = x1 + dx * clipState.t1;
        outB.y = y1 + dy * clipState.t1;
        return true;
    }

    function drawWorldSegment(ctx, frame, draw, aLla, bLla, opt, dashed) {
        if (!frame.projectWorldSegment(aLla, bLla, pointA, pointB)) return false;
        if (
            !Number.isFinite(pointA.x) ||
            !Number.isFinite(pointA.y) ||
            !Number.isFinite(pointB.x) ||
            !Number.isFinite(pointB.y)
        ) {
            return false;
        }
        const ap = frame.aperture;
        if (
            !clipSegmentToRect(
                pointA.x,
                pointA.y,
                pointB.x,
                pointB.y,
                ap.x - CLIP_MARGIN,
                ap.y - CLIP_MARGIN,
                ap.x + ap.w + CLIP_MARGIN,
                ap.y + ap.h + CLIP_MARGIN,
                clipA,
                clipB,
            )
        ) {
            return false;
        }
        if (dashed) {
            draw.dashedLine(ctx, clipA.x, clipA.y, clipB.x, clipB.y, 7, 6, opt);
        } else {
            draw.line(ctx, clipA.x, clipA.y, clipB.x, clipB.y, opt);
        }
        return true;
    }

    function renderRunwayOutline(ctx, snap, tracks, frame, draw, cfg) {
        const runways = snap.runways;
        if (!runways || !runways.count) return;
        const lay = getLayout(frame, cfg, snap);
        const ap = frame.aperture;
        const size = lay.dense ? 8 : lay.compact ? 9 : 10;
        const labelOpt = textOpt("secondary", size, "center", "normal");
        const optEdge = lineOpt("primary", 1.1, true);
        const optThreshold = lineOpt("primary", 1.8, true);
        const optFar = lineOpt("secondary", 1.0, true);
        const optGround = lineOpt("secondary", 1.0, true);
        const optGs = lineOpt("secondary", 1.0, true);
        const items = runways.items;
        // items are sorted nearest first by data.js
        let first = true;
        let placedLabels = 0;

        for (let i = 0; i < runways.count; i++) {
            const rw = items[i];
            if (!rw.valid) continue;
            if (!first && rw.distanceM > RUNWAY_SECONDARY_RANGE_M) break;

            drawWorldSegment(ctx, frame, draw, rw.approachStart, rw.threshold1, optGround, true);
            drawWorldSegment(ctx, frame, draw, rw.gsStart, rw.threshold1, optGs, true);
            drawWorldSegment(ctx, frame, draw, rw.corner1L, rw.corner1R, optThreshold, false);
            drawWorldSegment(ctx, frame, draw, rw.corner2L, rw.corner2R, optFar, false);
            drawWorldSegment(ctx, frame, draw, rw.corner1L, rw.corner2L, optEdge, false);
            drawWorldSegment(ctx, frame, draw, rw.corner1R, rw.corner2R, optEdge, false);

            if (
                projectLla(frame, rw.aiming, pointA) &&
                pointA.x >= ap.x - CLIP_MARGIN &&
                pointA.x <= ap.x + ap.w + CLIP_MARGIN &&
                pointA.y >= ap.y - CLIP_MARGIN &&
                pointA.y <= ap.y + ap.h + CLIP_MARGIN
            ) {
                draw.circle(ctx, pointA.x, pointA.y, lay.compact ? 2.5 : 3.5, optFar);
                draw.line(
                    ctx,
                    pointA.x - (lay.compact ? 4 : 6),
                    pointA.y,
                    pointA.x + (lay.compact ? 4 : 6),
                    pointA.y,
                    optFar,
                );
            }
            if (projectLla(frame, rw.threshold1, pointB)) {
                const inside =
                    pointB.x >= ap.x + 4 &&
                    pointB.x <= ap.x + ap.w - 4 &&
                    pointB.y >= ap.y + 12 &&
                    pointB.y <= ap.y + ap.h - 8;
                if (inside || first) {
                    const tx = clamp(pointB.x, ap.x + 4, ap.x + ap.w - 4);
                    const ty = clamp(pointB.y - 12, ap.y + 12, ap.y + ap.h - 8);
                    const halfW = rw.label.length * size * 0.31 + 4;
                    const halfH = size * 0.5 + 2;
                    let overlaps = false;
                    if (!first) {
                        for (let j = 0; j < placedLabels; j++) {
                            const o = j * 4;
                            if (
                                Math.abs(tx - runwayLabelBoxes[o]) <
                                    halfW + runwayLabelBoxes[o + 2] &&
                                Math.abs(ty - runwayLabelBoxes[o + 1]) <
                                    halfH + runwayLabelBoxes[o + 3]
                            ) {
                                overlaps = true;
                                break;
                            }
                        }
                    }
                    if (!overlaps) {
                        draw.haloText(ctx, rw.label, tx, ty, labelOpt);
                        if (placedLabels < RUNWAY_LABEL_CAP) {
                            const o = placedLabels * 4;
                            runwayLabelBoxes[o] = tx;
                            runwayLabelBoxes[o + 1] = ty;
                            runwayLabelBoxes[o + 2] = halfW;
                            runwayLabelBoxes[o + 3] = halfH;
                            placedLabels++;
                        }
                    }
                }
            }
            first = false;
        }
    }

     
    // approach.nearbyAirports
     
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
                drawDiamond(draw, ctx, clamped.x, clamped.y, 3.0, "secondary", 1.0, true);
                draw.haloText(
                    ctx,
                    item.icao,
                    clamped.x + 6,
                    clamped.y,
                    textOpt("secondary", size, "left", "normal"),
                );
            } else {
                draw.circle(ctx, clamped.x, clamped.y, 2.0, fillOpt("muted"));
            }
        }
    }

    HMD.registerLayer({
        id: "approach.ilsScales",
        group: "approach",
        order: 260,
        minDeclutter: "MEDIUM",
        isVisible: (cfg, snap) =>
            cfg.showIlsScales !== false && !!(snap.nav && snap.nav.ils),
        render: renderIlsScales,
    });
    HMD.registerLayer({
        id: "approach.flightDirector",
        group: "approach",
        order: 270,
        minDeclutter: "MEDIUM",
        isVisible: (cfg) => cfg.showFlightDirector !== false,
        render: renderFlightDirector,
    });
    HMD.registerLayer({
        id: "approach.runwayOutline",
        group: "approach",
        order: 280,
        minDeclutter: "MEDIUM",
        isVisible: (cfg, snap) =>
            cfg.showRunwayOutline !== false && !!(snap.runways && snap.runways.count > 0),
        render: renderRunwayOutline,
    });
    HMD.registerLayer({
        id: "approach.nearbyAirports",
        group: "approach",
        order: 290,
        minDeclutter: "FULL",
        isVisible: (cfg) => cfg.showNearbyAirports === true,
        render: renderNearbyAirports,
    });

    HMD.approachLayersReady = true;
})();
