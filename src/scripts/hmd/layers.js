(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.layersLoaded) return;
    HMD.layersLoaded = true;

    const DEG2RAD = Math.PI / 180;
    const DECLUTTER_RANK = { MINIMAL: 0, MEDIUM: 1, FULL: 2 };

    function clamp(v, lo, hi) {
        return v < lo ? lo : v > hi ? hi : v;
    }

    function finiteOr(v, fallback) {
        return typeof v === "number" && Number.isFinite(v) ? v : fallback;
    }

    function wrap180(deg) {
        return ((deg + 540) % 360) - 180;
    }

    function childMap(map, key) {
        let value = map[key];
        if (!value) value = map[key] = Object.create(null);
        return value;
    }

    const LINE_OPTS = Object.create(null);
    function lineOpt(color, width, halo) {
        const flag = halo === false ? 0 : 1;
        const byFlag = childMap(childMap(LINE_OPTS, color), width);
        let o = byFlag[flag];
        if (!o) {
            o = { color: color, width: width, halo: halo !== false };
            byFlag[flag] = o;
        }
        return o;
    }

    const TEXT_OPTS = Object.create(null);
    function textOpt(color, size, align, weight) {
        const alignKey = align || "left";
        const weightKey = weight || "normal";
        const byWeight = childMap(childMap(childMap(TEXT_OPTS, color), size), alignKey);
        let o = byWeight[weightKey];
        if (!o) {
            o = { color: color, size: size, align: alignKey, weight: weightKey, halo: true };
            byWeight[weightKey] = o;
        }
        return o;
    }

    const PANEL_OPTS = Object.create(null);
    function panelOpt(color) {
        let o = PANEL_OPTS[color];
        if (!o) {
            o = { border: true, color: color, width: 1.25, halo: true };
            PANEL_OPTS[color] = o;
        }
        return o;
    }

    const FILL_OPTS = Object.create(null);
    function fillOpt(color) {
        let o = FILL_OPTS[color];
        if (!o) {
            o = { color: color, width: 1.2, halo: true, fill: true };
            FILL_OPTS[color] = o;
        }
        return o;
    }

    const OPT_HORIZON = { color: "primary", width: 1.25, halo: true };
    const OPT_LADDER = { color: "primary", width: 1.05, halo: true };
    const OPT_GHOST = { color: "muted", width: 1.1, halo: true };

    const PITCH_LABELS = Object.create(null);
    for (let deg = -30; deg <= 30; deg += 5) PITCH_LABELS[deg] = String(deg);
    const BANK_TICKS = [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60];

    const VSPEED_DEFS = [
        { key: "VS0", color: "danger" },
        { key: "VS", color: "danger" },
        { key: "VFE", color: "warning" },
        { key: "VNO", color: "secondary" },
        { key: "VNE", color: "danger" },
    ];
    const VSPEED_LABELS = { VS0: "VS0", VS: "VS", VFE: "VFE", VNO: "VNO", VNE: "VNE" };

    const WARNINGS = [
        { flag: "stall", text: "STALL", color: "danger" },
        { flag: "overspeed", text: "OVERSPEED", color: "warning" },
        { flag: "terrainClosure", text: "TERRAIN / PULL UP", color: "danger" },
        { flag: "checkGear", text: "CHECK GEAR", color: "warning" },
    ];

    const TEXT_TRQ_NA = "TRQ N/A";

    const NAV_BUGS =
        HMD.navBugs ||
        (HMD.navBugs = {
            headingBugDeg: NaN,
            speedBugKt: NaN,
            altitudeBugFt: NaN,
            active: false,
        });

    const SHARED_LAYOUT = {};
    let layoutFrame = null;
    let layoutFrameId = -1;

    function getLayout(frame, cfg, snap) {
        const ap = frame.aperture;
        if (frame === layoutFrame && frame.frameId === layoutFrameId) return SHARED_LAYOUT;
        layoutFrame = frame;
        layoutFrameId = frame.frameId;
        const lay = SHARED_LAYOUT;
        const dense = ap.w < 250;
        const compact = ap.w < 520 || ap.h < 380;
        const hud = frame.mode === "hud";
        lay.cx = ap.cx;
        lay.cy = ap.cy;
        lay.apLeft = ap.x;
        lay.apRight = ap.x + ap.w;
        lay.apTop = ap.y;
        lay.apBottom = ap.y + ap.h;
        lay.compact = compact;
        lay.dense = dense;
        lay.tapeOffset = hud ? Math.min(ap.w * 0.33, 430) : Math.min(ap.w * 0.35, 400);
        lay.tapeXLeft = ap.cx - lay.tapeOffset;
        lay.tapeXRight = ap.cx + lay.tapeOffset;
        lay.spdHalf = dense ? 34 : compact ? 40 : 58;
        lay.altHalf = dense ? 42 : compact ? 44 : 62;
        lay.headingHalf = hud ? Math.min(ap.w * 0.26, 340) : Math.min(ap.w * 0.30, 220);
        lay.headingY = ap.y + (dense ? 7 : compact ? 8 : 10);
        lay.headingReadoutOffset = dense ? 9 : compact ? 12 : 14;
        lay.headingReadoutW = dense ? 40 : compact ? 48 : 56;
        lay.headingReadoutH = dense ? 16 : compact ? 20 : 22;
        lay.boxHalfH = dense ? 8 : compact ? 11 : 13;
        const headingBottom = lay.headingY + lay.headingReadoutOffset + lay.headingReadoutH / 2;
        lay.bankR = dense ? 18 : Math.max(28, Math.min(ap.w, ap.h) * 0.16);
        lay.bankCy = headingBottom + (dense ? 4 : compact ? 7 : 9) + lay.bankR;
        lay.infoLineH = dense ? 9 : compact ? 11 : 14;
        lay.infoFont = dense ? 8 : compact ? 9 : 11;
        lay.leftBoxLeft = lay.tapeXLeft + (compact ? 4 : 5);
        lay.rightBoxRight = lay.tapeXRight - (compact ? 4 : 5);
        lay.infoY0 = ap.cy + lay.boxHalfH + (dense ? 4 : compact ? 6 : 10) + lay.infoLineH / 2;
        const showSpeed = !cfg || cfg.showSpeed !== false;
        lay.aeroY = lay.infoY0 + (showSpeed ? 2 * lay.infoLineH : 0);
        lay.aeroBaseX = lay.leftBoxLeft;
        return lay;
    }

    function shouldShowAglBox(cfg, snap) {
        const agl = finiteOr(snap.alt.haglFt, NaN);
        const threshold = clamp(finiteOr(cfg.aglThresholdFt, 2500), 500, 5000);
        return Number.isFinite(agl) && (agl < threshold || !!cfg.aglAlways);
    }

    function bboxHitsAperture(x1, y1, x2, y2, ap) {
        const minX = Math.min(x1, x2);
        const maxX = Math.max(x1, x2);
        const minY = Math.min(y1, y2);
        const maxY = Math.max(y1, y2);
        return maxX >= ap.x && minX <= ap.x + ap.w && maxY >= ap.y && minY <= ap.y + ap.h;
    }

    // ------------------------------------------------------------------
    // core.horizonAndLadder
    // ------------------------------------------------------------------
    const hzOut = { x: 0, y: 0, inFront: false, inCanvas: false, inAperture: false };
    const hzPrev = { x: 0, y: 0 };

    function horizonIsVisible(x1, y1, x2, y2, frame) {
        return bboxHitsAperture(x1, y1, x2, y2, frame.aperture);
    }

    function renderHorizon(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        const ap = frame.aperture;
        const canvasSpan = Math.max(frame.canvasW, frame.canvasH) * 4;
        const heading = finiteOr(snap.attitude.heading360, 0);
        const gapDeg = lay.dense ? 3.6 : lay.compact ? 3.0 : 2.4;
        let horizonVisible = false;

        const startAz = heading + gapDeg;
        const endAz = heading + 360 - gapDeg;
        const steps = Math.max(12, Math.ceil((endAz - startAz) / 5));
        let prevValid = false;
        let prevX = 0;
        let prevY = 0;
        for (let i = 0; i <= steps; i++) {
            const az = startAz + ((endAz - startAz) * i) / steps;
            frame.projectAzEl(az, 0, hzOut);
            const valid =
                hzOut.inFront &&
                Number.isFinite(hzOut.x) &&
                Number.isFinite(hzOut.y) &&
                Math.abs(hzOut.x) < 1e6 &&
                Math.abs(hzOut.y) < 1e6;
            if (valid && prevValid) {
                const dx = hzOut.x - prevX;
                const dy = hzOut.y - prevY;
                if (Math.hypot(dx, dy) < canvasSpan) {
                    draw.line(ctx, prevX, prevY, hzOut.x, hzOut.y, OPT_HORIZON);
                    if (!horizonVisible && horizonIsVisible(prevX, prevY, hzOut.x, hzOut.y, frame)) {
                        horizonVisible = true;
                    }
                }
            }
            if (valid) {
                prevX = hzOut.x;
                prevY = hzOut.y;
                prevValid = true;
            } else {
                prevValid = false;
            }
        }

        // Short downward end hooks at the broken horizon gap.
        for (let side = -1; side <= 1; side += 2) {
            const edgeAz = heading + side * gapDeg;
            frame.projectAzEl(edgeAz, 0, hzOut);
            if (!hzOut.inFront || !Number.isFinite(hzOut.x) || !Number.isFinite(hzOut.y)) continue;
            const hookX = hzOut.x;
            const hookY = hzOut.y;
            frame.projectAzEl(edgeAz, -0.7, hzOut);
            if (hzOut.inFront && Number.isFinite(hzOut.x) && Number.isFinite(hzOut.y)) {
                draw.line(ctx, hookX, hookY, hzOut.x, hzOut.y, OPT_LADDER);
            }
        }

        const ladderStep = Math.round(finiteOr(cfg.ladderStep, 5)) === 10 ? 10 : 5;
        const labelSize = lay.dense ? 8 : lay.compact ? 9 : 10;
        const labelOptL = textOpt("primary", labelSize, "right", "normal");
        const labelOptR = textOpt("primary", labelSize, "left", "normal");
        const halfDeg = lay.dense ? 4.5 : lay.compact ? 6 : 8.5;
        const centerGap = lay.dense ? 2.2 : lay.compact ? 2.6 : 3.0;
        const rungSteps = 3;
        for (let pitch = -30; pitch <= 30; pitch += ladderStep) {
            if (pitch === 0) continue;
            const dashed = pitch < 0;
            let leftOuterX = NaN;
            let leftOuterY = NaN;
            let rightOuterX = NaN;
            let rightOuterY = NaN;
            for (let side = -1; side <= 1; side += 2) {
                let rungPrevValid = false;
                let rungPrevX = 0;
                let rungPrevY = 0;
                for (let k = 0; k <= rungSteps; k++) {
                    const dAz = side * (centerGap + ((halfDeg - centerGap) * k) / rungSteps);
                    frame.projectAzEl(heading + dAz, pitch, hzOut);
                    const valid =
                        hzOut.inFront &&
                        Number.isFinite(hzOut.x) &&
                        Number.isFinite(hzOut.y) &&
                        Math.abs(hzOut.x) < 1e6 &&
                        Math.abs(hzOut.y) < 1e6;
                    if (valid && rungPrevValid) {
                        if (dashed) {
                            draw.dashedLine(
                                ctx,
                                rungPrevX,
                                rungPrevY,
                                hzOut.x,
                                hzOut.y,
                                4,
                                4,
                                OPT_LADDER,
                            );
                        } else {
                            draw.line(ctx, rungPrevX, rungPrevY, hzOut.x, hzOut.y, OPT_LADDER);
                        }
                    }
                    if (valid) {
                        rungPrevX = hzOut.x;
                        rungPrevY = hzOut.y;
                        rungPrevValid = true;
                        if (k === rungSteps) {
                            if (side < 0) {
                                leftOuterX = hzOut.x;
                                leftOuterY = hzOut.y;
                            } else {
                                rightOuterX = hzOut.x;
                                rightOuterY = hzOut.y;
                            }
                        }
                    } else {
                        rungPrevValid = false;
                    }
                }
            }
            if (Math.abs(pitch) <= 20) {
                const label = PITCH_LABELS[pitch];
                if (label) {
                    if (Number.isFinite(leftOuterX) && Number.isFinite(leftOuterY)) {
                        draw.haloText(ctx, label, leftOuterX - 5, leftOuterY, labelOptL);
                    }
                    if (Number.isFinite(rightOuterX) && Number.isFinite(rightOuterY)) {
                        draw.haloText(ctx, label, rightOuterX + 5, rightOuterY, labelOptR);
                    }
                }
            }
        }

        frame.projectAzEl(0, 90, hzOut);
        if (hzOut.inFront && Number.isFinite(hzOut.x) && Number.isFinite(hzOut.y)) {
            draw.circle(ctx, hzOut.x, hzOut.y, 4, lineOpt("secondary", 1.0, true));
        }
        frame.projectAzEl(0, -90, hzOut);
        if (hzOut.inFront && Number.isFinite(hzOut.x) && Number.isFinite(hzOut.y)) {
            draw.circle(ctx, hzOut.x, hzOut.y, 4, lineOpt("secondary", 1.0, true));
            draw.line(ctx, hzOut.x - 3, hzOut.y - 3, hzOut.x + 3, hzOut.y + 3, lineOpt("secondary", 1.0, true));
        }

        if (!horizonVisible && cfg.ghostHorizon) {
            const yLine = frame.ghostHorizonY;
            if (!Number.isFinite(yLine)) return;
            const halfW = Math.max(ap.w * 0.44, 24);
            ctx.save();
            ctx.translate(ap.cx, yLine);
            ctx.rotate(frame.cameraRollRad);
            draw.dashedLine(ctx, -halfW, 0, halfW, 0, 7, 6, OPT_GHOST);
            ctx.restore();
        }
    }

    // ------------------------------------------------------------------
    // core.bankAndSlip
    // ------------------------------------------------------------------
    const bankMarker = { x: 0, y: 0 };

    function renderBank(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        const cx = lay.cx;
        const cy = lay.bankCy;
        const R = lay.bankR;
        const topAngle = -Math.PI / 2;
        const span = 60 * DEG2RAD;
        draw.arc(ctx, cx, cy, R, topAngle - span, topAngle + span, lineOpt("primary", 1.05, true));

        for (let i = 0; i < BANK_TICKS.length; i++) {
            const angle = BANK_TICKS[i];
            const rad = topAngle + angle * DEG2RAD;
            const major = Math.abs(angle) === 30 || Math.abs(angle) === 60 || Math.abs(angle) === 45;
            const len = lay.dense ? (major ? 3 : 2) : lay.compact ? (major ? 5 : 3.5) : major ? 7 : 5;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            draw.line(
                ctx,
                cx + cos * R,
                cy + sin * R,
                cx + cos * (R + len),
                cy + sin * (R + len),
                lineOpt("primary", major ? 1.15 : 0.95, true),
            );
        }

        const bank = clamp(finiteOr(snap.attitude.rollDeg, 0), -90, 90);
        const ptrAngle = topAngle + bank * DEG2RAD;
        const pc = Math.cos(ptrAngle);
        const ps = Math.sin(ptrAngle);
        const ptrOut = lay.dense ? 2.5 : lay.compact ? 4 : 5;
        const ptrSize = lay.dense ? 3 : lay.compact ? 4 : 4.8;
        draw.chevron(
            ctx,
            cx + pc * (R + ptrOut),
            cy + ps * (R + ptrOut),
            ptrSize,
            ptrAngle + Math.PI,
            lineOpt("primary", 1.45, true),
        );

        const slipY = cy - R + (lay.dense ? 10 : lay.compact ? 14 : 18);
        const slipHalf = lay.dense ? 14 : lay.compact ? 20 : 28;
        const slipTick = lay.dense ? 2.5 : lay.compact ? 3 : 3.5;
        draw.line(ctx, cx - slipHalf, slipY, cx + slipHalf, slipY, lineOpt("secondary", 0.95, true));
        draw.line(ctx, cx - slipHalf, slipY - slipTick, cx - slipHalf, slipY + slipTick, lineOpt("secondary", 0.95, true));
        draw.line(ctx, cx + slipHalf, slipY - slipTick, cx + slipHalf, slipY + slipTick, lineOpt("secondary", 0.95, true));
        draw.line(ctx, cx, slipY - (lay.dense ? 3 : 4), cx, slipY + (lay.dense ? 3 : 4), lineOpt("secondary", 0.95, true));
        const slip = finiteOr(snap.air.slipball, 0);
        const slipOffset = clamp(slip / 3, -1, 1) * (slipHalf - 3);
        bankMarker.x = cx + slipOffset;
        bankMarker.y = slipY;
        draw.circle(ctx, bankMarker.x, bankMarker.y, lay.dense ? 2 : lay.compact ? 2.4 : 2.8, fillOpt("primary"));
    }

    // ------------------------------------------------------------------
    // core.boresightAndFpv
    // ------------------------------------------------------------------
    const fpvPoint = { x: 0, y: 0, inFront: false, inCanvas: false, inAperture: false };

    function renderBoresightFpv(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        const air = snap.air;
        let anchorX = lay.cx;
        let anchorY = lay.cy;
        let anchorVisible = false;

        const bsVisible =
            cfg.showBoresight !== false &&
            frame.noseInFront &&
            Number.isFinite(frame.noseX) &&
            Number.isFinite(frame.noseY);
        if (bsVisible) {
            anchorX = frame.noseX;
            anchorY = frame.noseY;
            anchorVisible = true;
            const x = frame.noseX;
            const y = frame.noseY;
            const s = lay.dense ? 0.65 : lay.compact ? 0.8 : 1;
            const outer = 12 * s;
            const inner = 4 * s;
            draw.line(ctx, x - outer, y, x - inner, y, lineOpt("primary", 1.25, true));
            draw.line(ctx, x + inner, y, x + outer, y, lineOpt("primary", 1.25, true));
            draw.line(ctx, x, y - outer, x, y - inner, lineOpt("primary", 1.25, true));
            draw.line(ctx, x, y + inner, x, y + outer, lineOpt("primary", 1.25, true));
        }

        const ktas = finiteOr(air.ktas, 0);
        let fpvVisible = false;
        let fpvX = NaN;
        let fpvY = NaN;
        if (cfg.showFpv && air.fpvValid && ktas >= 15) {
            frame.projectEnuDirection(air.fpvWorldDir, fpvPoint);
            if (fpvPoint.inFront && Number.isFinite(fpvPoint.x) && Number.isFinite(fpvPoint.y)) {
                fpvVisible = true;
                fpvX = fpvPoint.x;
                fpvY = fpvPoint.y;
                const fade = clamp((ktas - 15) / 7 + 0.35, 0.35, 1);
                const r = lay.dense ? 4.5 : lay.compact ? 5.5 : 6.5;
                const wingIn = r + 2;
                const wingOut = r + (lay.dense ? 8 : lay.compact ? 11 : 13);
                ctx.save();
                ctx.globalAlpha = fade;
                draw.circle(ctx, fpvX, fpvY, r, lineOpt("primary", 1.3, true));
                draw.line(ctx, fpvX - wingOut, fpvY, fpvX - wingIn, fpvY, lineOpt("primary", 1.3, true));
                draw.line(ctx, fpvX + wingIn, fpvY, fpvX + wingOut, fpvY, lineOpt("primary", 1.3, true));
                draw.line(ctx, fpvX, fpvY - r - 6, fpvX, fpvY - r - 2, lineOpt("primary", 1.25, true));
                ctx.restore();
                if (!anchorVisible) {
                    anchorX = fpvX;
                    anchorY = fpvY;
                }
            }
        }

        if (cfg.showEnergyCaret && air.accValid) {
            const accFwd = finiteOr(air.accFwd, 0);
            if (Math.abs(accFwd) > 0.4) {
                const caretX = (fpvVisible ? fpvX : anchorX) + 30;
                const caretY = fpvVisible ? fpvY : anchorY;
                const up = accFwd > 0;
                draw.chevron(
                    ctx,
                    caretX,
                    caretY,
                    lay.compact ? 5 : 6,
                    up ? -Math.PI / 2 : Math.PI / 2,
                    up ? lineOpt("primary", 1.4, true) : lineOpt("warning", 1.4, true),
                );
            }
        }

        if (cfg.showDrift && air.groundSpeedKnt > 0.5) {
            const gs = air.groundSpeedKnt;
            const heading = finiteOr(snap.attitude.heading360, 0);
            const track = finiteOr(air.groundTrack, heading);
            const drift = wrap180(track - heading);
            const len = 8 + clamp(gs / 60, 0, 1) * 30;
            const rad = drift * DEG2RAD;
            const dx = Math.sin(rad) * len;
            const dy = -Math.cos(rad) * len;
            const ax = anchorVisible ? anchorX : lay.cx;
            const ay = anchorVisible ? anchorY : lay.cy;
            const tipX = ax + dx;
            const tipY = ay + dy;
            draw.line(ctx, ax, ay, tipX, tipY, lineOpt("secondary", 1.2, true));
            const angle = Math.atan2(dy, dx);
            draw.chevron(
                ctx,
                tipX - Math.cos(angle) * 4,
                tipY - Math.sin(angle) * 4,
                5,
                angle,
                lineOpt("secondary", 1.2, true),
            );
        }
    }

    // ------------------------------------------------------------------
    // core.headingTape
    // ------------------------------------------------------------------
    const hdgSpec = {
        centerX: 0,
        y: 0,
        halfWidth: 0,
        value: 0,
        pxPerDeg: 1,
        minorStep: 5,
        majorStep: 10,
        labelStep: 10,
        digits: 3,
        digitSize: 13,
        readoutY: 0,
        readoutW: 56,
        readoutH: 22,
        compact: false,
        groundTrack: NaN,
        color: "primary",
    };

    function renderHeading(ctx, snap, tracks, frame, draw, cfg) {
        if (cfg.showHeading === false) return;
        const lay = getLayout(frame, cfg, snap);
        const value = finiteOr(snap.attitude.heading360, 0);
        hdgSpec.centerX = lay.cx;
        hdgSpec.y = lay.headingY;
        hdgSpec.halfWidth = lay.headingHalf;
        hdgSpec.value = value;
        hdgSpec.pxPerDeg = (lay.headingHalf * 2) / (lay.dense ? 40 : 60);
        hdgSpec.minorStep = 5;
        hdgSpec.majorStep = 10;
        hdgSpec.labelStep = 10;
        hdgSpec.digits = 3;
        hdgSpec.digitSize = lay.dense ? 10 : lay.compact ? 11 : 13;
        hdgSpec.readoutY = lay.headingY + lay.headingReadoutOffset;
        hdgSpec.readoutW = lay.headingReadoutW;
        hdgSpec.readoutH = lay.headingReadoutH;
        hdgSpec.compact = lay.compact;
        hdgSpec.groundTrack = finiteOr(snap.air.groundTrack, NaN);
        hdgSpec.color = "primary";
        draw.horizontalTape(ctx, hdgSpec);
        if (Number.isFinite(NAV_BUGS.headingBugDeg)) {
            const bugDelta = wrap180(NAV_BUGS.headingBugDeg - value);
            const bugX = lay.cx + bugDelta * hdgSpec.pxPerDeg;
            const bugTight = Math.max(4, Math.min(lay.headingHalf - 4, lay.headingHalf));
            if (bugX >= lay.cx - bugTight && bugX <= lay.cx + bugTight) {
                draw.chevron(
                    ctx,
                    bugX,
                    lay.headingY - 4,
                    lay.dense ? 3 : lay.compact ? 3.6 : 4,
                    Math.PI / 2,
                    lineOpt("primary", 1.4, true),
                );
            }
        }
    }

    // ------------------------------------------------------------------
    // core.airspeedTape
    // ------------------------------------------------------------------
    const spdSpec = {
        spineX: 0,
        centerY: 0,
        halfHeight: 0,
        value: 0,
        pxPerUnit: 4,
        minorStep: 5,
        majorStep: 10,
        labelStep: 10,
        tickSide: -1,
        minValue: 0,
        compact: false,
        color: "primary",
        tickColor: "primary",
        digits: 3,
        digitSize: 13,
        boxWidth: 62,
        boxHeight: 26,
        blankLeading: true,
        showBugSlot: false,
        bugValue: NaN,
        bugColor: "primary",
    };

    function renderAirspeed(ctx, snap, tracks, frame, draw, cfg) {
        if (cfg.showSpeed === false) return;
        const lay = getLayout(frame, cfg, snap);
        const air = snap.air;
        const kias = clamp(finiteOr(air.kias, 0), 0, 2000);
        spdSpec.spineX = lay.tapeXLeft;
        spdSpec.centerY = lay.cy;
        spdSpec.halfHeight = lay.spdHalf;
        spdSpec.value = kias;
        spdSpec.pxPerUnit = 4;
        spdSpec.minorStep = 5;
        spdSpec.majorStep = 10;
        spdSpec.labelStep = 10;
        spdSpec.tickSide = -1;
        spdSpec.minValue = 0;
        spdSpec.compact = lay.compact;
        spdSpec.digits = 3;
        spdSpec.digitSize = lay.dense ? 10 : lay.compact ? 11 : 13;
        spdSpec.boxWidth = lay.dense ? 44 : lay.compact ? 52 : 62;
        spdSpec.boxHeight = lay.dense ? 16 : lay.compact ? 22 : 26;
        spdSpec.blankLeading = true;
        spdSpec.showBugSlot = false;
        spdSpec.bugValue =
            NAV_BUGS.active && Number.isFinite(NAV_BUGS.speedBugKt)
                ? NAV_BUGS.speedBugKt
                : NaN;
        spdSpec.bugColor = "primary";
        draw.verticalTape(ctx, spdSpec);

        const decl =
            typeof HMD.resolveEffectiveDeclutter === "function"
                ? HMD.resolveEffectiveDeclutter(cfg, snap)
                : cfg.declutter || "FULL";
        if (cfg.showVspeeds && snap.caps && snap.caps.hasVSpeeds && decl !== "MINIMAL") {
            const vspeeds = air.vspeeds;
            const markLen = lay.compact ? 10 : 14;
            for (let i = 0; i < VSPEED_DEFS.length; i++) {
                const def = VSPEED_DEFS[i];
                const v = finiteOr(vspeeds[def.key], NaN);
                if (!Number.isFinite(v) || v <= 0) continue;
                const y = lay.cy - (v - kias) * 4;
                if (y < lay.cy - lay.spdHalf || y > lay.cy + lay.spdHalf) continue;
                draw.line(
                    ctx,
                    lay.tapeXLeft,
                    y,
                    lay.tapeXLeft - markLen,
                    y,
                    lineOpt(def.color, 1.75, true),
                );
                draw.haloText(
                    ctx,
                    VSPEED_LABELS[def.key],
                    lay.tapeXLeft - markLen - 3,
                    y,
                    textOpt(def.color, lay.compact ? 8 : 9, "right", "normal"),
                );
            }
        }

        const mach = finiteOr(air.mach, 0);
        const ktas = finiteOr(air.ktas, 0);
        const gs = finiteOr(air.groundSpeedKnt, 0);
        let line1 = "M " + mach.toFixed(2);
        if (cfg.showDrift) {
            const heading = finiteOr(snap.attitude.heading360, 0);
            const track = finiteOr(air.groundTrack, heading);
            line1 += "  DRIFT " + Math.round(wrap180(track - heading)) + "°";
        }
        const line2 = "GS " + Math.round(gs) + "  TAS " + Math.round(ktas);
        const infoOpt = textOpt("primary", lay.infoFont, "left", "normal");
        draw.haloText(ctx, line1, lay.leftBoxLeft, lay.infoY0, infoOpt);
        draw.haloText(ctx, line2, lay.leftBoxLeft, lay.infoY0 + lay.infoLineH, infoOpt);
    }

    // ------------------------------------------------------------------
    // core.altitudeTape
    // ------------------------------------------------------------------
    const altSpec = {
        spineX: 0,
        centerY: 0,
        halfHeight: 0,
        value: 0,
        pxPerUnit: 0.12,
        minorStep: 100,
        majorStep: 500,
        labelStep: 500,
        tickSide: 1,
        minValue: -2000,
        maxValue: 70000,
        compact: false,
        color: "primary",
        tickColor: "primary",
        digits: 5,
        digitSize: 13,
        boxWidth: 62,
        boxHeight: 26,
        blankLeading: true,
        showBugSlot: false,
        bugValue: NaN,
        bugColor: "primary",
    };

    function renderAltitude(ctx, snap, tracks, frame, draw, cfg) {
        if (cfg.showAltitude === false) return;
        const lay = getLayout(frame, cfg, snap);
        const alt = snap.alt;
        const useQnh = cfg.altRef === "qnh";
        const value = finiteOr(useQnh ? alt.qnhFt : alt.mslFt, 0);
        altSpec.spineX = lay.tapeXRight;
        altSpec.centerY = lay.cy;
        altSpec.halfHeight = lay.altHalf;
        altSpec.value = value;
        altSpec.pxPerUnit = 0.12;
        altSpec.minorStep = 100;
        altSpec.majorStep = 500;
        altSpec.labelStep = 500;
        altSpec.tickSide = 1;
        altSpec.compact = lay.compact;
        altSpec.digits = 5;
        altSpec.digitSize = lay.dense ? 10 : lay.compact ? 11 : 13;
        altSpec.boxWidth = lay.dense ? 46 : lay.compact ? 52 : 62;
        altSpec.boxHeight = lay.dense ? 16 : lay.compact ? 22 : 26;
        altSpec.blankLeading = true;
        altSpec.showBugSlot = false;
        altSpec.bugValue =
            NAV_BUGS.active && Number.isFinite(NAV_BUGS.altitudeBugFt)
                ? NAV_BUGS.altitudeBugFt
                : NaN;
        altSpec.bugColor = "primary";
        draw.verticalTape(ctx, altSpec);

        const vs = finiteOr(alt.verticalSpeedFpm, 0);
        const vsiColor = Math.abs(vs) > 2000 ? "warning" : "primary";
        const vsiText = "VS " + (vs >= 0 ? "+" : "") + Math.round(vs);
        const rightOpt = textOpt(vsiColor, lay.infoFont, "right", "normal");
        draw.haloText(ctx, vsiText, lay.rightBoxRight, lay.infoY0, rightOpt);

        if (shouldShowAglBox(cfg, snap)) {
            const agl = finiteOr(alt.haglFt, 0);
            const low = agl < 500 || finiteOr(alt.groundClosureFpm, 0) < -1000;
            const aglColor = low ? "warning" : "primary";
            draw.haloText(
                ctx,
                "R " + Math.round(agl),
                lay.rightBoxRight,
                lay.infoY0 + lay.infoLineH,
                textOpt(aglColor, lay.infoFont, "right", "normal"),
            );
        }
    }

    // ------------------------------------------------------------------
    // core.aeroAndEngine
    // ------------------------------------------------------------------
    function renderAeroEngine(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        const air = snap.air;
        const size = lay.infoFont;
        const step = lay.infoLineH;
        const x = lay.aeroBaseX;
        const maxY = lay.apBottom - Math.max(4, size * 0.6);
        const optPrimary = textOpt("primary", size, "left", "normal");
        const optSecondary = textOpt("secondary", size, "left", "normal");
        let y = lay.aeroY;

        if (cfg.showAoA && y <= maxY) {
            draw.haloText(ctx, "AOA " + finiteOr(air.aoa, 0).toFixed(1) + "°", x, y, optPrimary);
            y += step;
        }
        if (cfg.showG && y <= maxY) {
            draw.haloText(ctx, "G " + finiteOr(air.loadFactor, 0).toFixed(1), x, y, optPrimary);
            y += step;
        }
        if (cfg.showTurnRate && y <= maxY) {
            draw.haloText(ctx, "TRN " + finiteOr(air.turnRateDegSec, 0).toFixed(1) + "°/s", x, y, optSecondary);
            y += step;
        }

        const engines = snap.engines;
        if (cfg.showEngine && engines && (engines.available || cfg.showTorqueNote) && y <= maxY) {
            let text = "";
            if (engines.available) {
                text = "RPM " + Math.round(finiteOr(engines.rpm, 0));
                if (engines.n1Valid) text += "  N1 " + Math.round(finiteOr(engines.n1Pct, 0)) + "%";
            }
            if (cfg.showTorqueNote) {
                if (text.length > 0) text += "  " + TEXT_TRQ_NA;
                else text = TEXT_TRQ_NA;
            }
            if (text.length > 0) {
                draw.haloText(ctx, text, x, y, optSecondary);
            }
        }
    }

    // ------------------------------------------------------------------
    // core.warnings
    // ------------------------------------------------------------------
    function renderWarnings(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        const warnings = snap.warnings;
        if (!warnings) return;
        let count = 0;
        for (let i = 0; i < WARNINGS.length; i++) {
            if (warnings[WARNINGS[i].flag]) count++;
        }
        if (count === 0) return;
        const size =
            count > 1
                ? lay.dense ? 8 : lay.compact ? 9 : 11
                : lay.dense ? 9 : lay.compact ? 11 : 13;
        const gap = lay.dense ? 3 : 4;
        const zoneTop = lay.bankCy - lay.bankR * 0.5;
        const zoneBottom = lay.cy - (lay.dense ? 11 : 14);
        const zoneH = zoneBottom - zoneTop;
        let boxH = size + (count > 1 ? 7 : 10);
        if (count > 1 && zoneH > 0) {
            const fitH = (zoneH - (count - 1) * gap) / count;
            if (fitH < boxH) boxH = Math.max(10, fitH);
        }
        const step = boxH + gap;
        const total = count * boxH + (count - 1) * gap;
        let y = zoneH > total ? zoneTop + (zoneH - total) / 2 : zoneTop;
        for (let i = 0; i < WARNINGS.length; i++) {
            const def = WARNINGS[i];
            if (!warnings[def.flag]) continue;
            const w = Math.max(64, Math.ceil(def.text.length * size * 0.62 + 16));
            const x = lay.cx - w / 2;
            draw.panel(ctx, x, y, w, boxH, panelOpt(def.color));
            draw.haloText(
                ctx,
                def.text,
                lay.cx,
                y + boxH / 2,
                textOpt(def.color, size, "center", "bold"),
            );
            y += step;
        }
    }

    // ------------------------------------------------------------------
    // LayerRegistry + core registration
    // ------------------------------------------------------------------
    class LayerRegistry {
        constructor() {
            this.layers = [];
            this._faults = [];
            this._nextIndex = 0;
        }

        register(def) {
            if (!def || typeof def.id !== "string" || !def.id || typeof def.render !== "function") {
                console.error("[HMD] registerLayer: layer needs id and render.");
                return null;
            }
            for (let i = 0; i < this.layers.length; i++) {
                if (this.layers[i].id === def.id) {
                    console.error('[HMD] registerLayer: duplicate id "' + def.id + '".');
                    return null;
                }
            }
            const layer = {
                id: def.id,
                group: def.group || "core",
                order: finiteOr(def.order, 0),
                minDeclutter: def.minDeclutter || "MINIMAL",
                displayModes: def.displayModes || null,
                isVisible: typeof def.isVisible === "function" ? def.isVisible : null,
                render: def.render,
                _index: this._nextIndex++,
                _errors: 0,
                _suspended: false,
            };
            this.layers.push(layer);
            this.layers.sort((a, b) => a.order - b.order || a._index - b._index);
            return layer;
        }

        getLayers() {
            return this.layers;
        }

        getFaults() {
            return this._faults;
        }

        hasFaults() {
            return this._faults.length > 0;
        }

        resetFaults() {
            this._faults.length = 0;
            for (let i = 0; i < this.layers.length; i++) {
                this.layers[i]._errors = 0;
                this.layers[i]._suspended = false;
            }
        }

        render(ctx, snap, tracks, frame, draw, cfg, options) {
            const declutter =
                typeof HMD.resolveEffectiveDeclutter === "function"
                    ? HMD.resolveEffectiveDeclutter(cfg, snap)
                    : (cfg && cfg.declutter) || "FULL";
            const threshold = Object.prototype.hasOwnProperty.call(DECLUTTER_RANK, declutter)
                ? DECLUTTER_RANK[declutter]
                : 2;
            const displayMode = (cfg && cfg.displayMode) || "FLIGHT";
            if (typeof HMD.updateNavBugs === "function") {
                try {
                    HMD.updateNavBugs(snap, cfg);
                } catch (err) {
                    NAV_BUGS.active = false;
                    NAV_BUGS.headingBugDeg = NaN;
                    NAV_BUGS.speedBugKt = NaN;
                    NAV_BUGS.altitudeBugFt = NaN;
                }
            }
            const groups = options && Array.isArray(options.groups) ? options.groups : null;
            const excluded = options && Array.isArray(options.excludeGroups) ? options.excludeGroups : null;
            for (let i = 0; i < this.layers.length; i++) {
                const layer = this.layers[i];
                if (layer._suspended) continue;
                if (groups && groups.indexOf(layer.group) < 0) continue;
                if (excluded && excluded.indexOf(layer.group) >= 0) continue;
                if (layer.displayModes && layer.displayModes.indexOf(displayMode) < 0) continue;
                if (layer.minDeclutter !== "ALWAYS") {
                    const need = Object.prototype.hasOwnProperty.call(DECLUTTER_RANK, layer.minDeclutter)
                        ? DECLUTTER_RANK[layer.minDeclutter]
                        : 0;
                    if (threshold < need) continue;
                }
                try {
                    if (layer.isVisible && !layer.isVisible(cfg, snap, tracks)) continue;
                    layer.render(ctx, snap, tracks, frame, draw, cfg);
                    layer._errors = 0;
                } catch (err) {
                    layer._errors++;
                    if (layer._errors >= 5 && !layer._suspended) {
                        layer._suspended = true;
                        this._faults.push(layer.id);
                        console.warn(
                            '[HMD] Layer "' + layer.id + '" suspended after 5 errors:',
                            err,
                        );
                    }
                }
            }
        }

        drawFaults(ctx, frame, draw) {
            if (this._faults.length === 0) return;
            for (let i = 0; i < this._faults.length; i++) {
                const text = "LAYER FAULT: " + this._faults[i];
                const size = 12;
                const w = Math.ceil(text.length * size * 0.62 + 18);
                const h = 24;
                const x = 12;
                const y = 12 + i * (h + 5);
                draw.panel(ctx, x, y, w, h, panelOpt("danger"));
                draw.haloText(ctx, text, x + 9, y + h / 2, textOpt("danger", size, "left"));
            }
        }
    }

    HMD.LayerRegistry = LayerRegistry;
    if (!HMD.layerRegistry) HMD.layerRegistry = new LayerRegistry();
    HMD.registerLayer = (def) => HMD.layerRegistry.register(def);
    HMD.layers = {
        getLayout: getLayout,
        shouldShowAglBox: shouldShowAglBox,
        lineOpt: lineOpt,
        textOpt: textOpt,
        panelOpt: panelOpt,
        fillOpt: fillOpt,
        clamp: clamp,
        finiteOr: finiteOr,
        wrap180: wrap180,
    };

    HMD.registerLayer({
        id: "core.horizonAndLadder",
        group: "core",
        order: 100,
        minDeclutter: "MINIMAL",
        isVisible: (cfg) => cfg.showHorizon !== false,
        render: renderHorizon,
    });
    HMD.registerLayer({
        id: "core.bankAndSlip",
        group: "core",
        order: 110,
        minDeclutter: "MINIMAL",
        isVisible: (cfg) => cfg.showBank !== false,
        render: renderBank,
    });
    HMD.registerLayer({
        id: "core.boresightAndFpv",
        group: "core",
        order: 120,
        minDeclutter: "MINIMAL",
        isVisible: (cfg) => cfg.showBoresight !== false || cfg.showFpv !== false,
        render: renderBoresightFpv,
    });
    HMD.registerLayer({
        id: "core.headingTape",
        group: "core",
        order: 130,
        minDeclutter: "MINIMAL",
        isVisible: (cfg) => cfg.showHeading !== false,
        render: renderHeading,
    });
    HMD.registerLayer({
        id: "core.airspeedTape",
        group: "core",
        order: 140,
        minDeclutter: "MINIMAL",
        isVisible: (cfg) => cfg.showSpeed !== false,
        render: renderAirspeed,
    });
    HMD.registerLayer({
        id: "core.altitudeTape",
        group: "core",
        order: 150,
        minDeclutter: "MINIMAL",
        isVisible: (cfg) => cfg.showAltitude !== false,
        render: renderAltitude,
    });
    HMD.registerLayer({
        id: "core.aeroAndEngine",
        group: "core",
        order: 160,
        minDeclutter: "MEDIUM",
        isVisible: () => true,
        render: renderAeroEngine,
    });
    HMD.registerLayer({
        id: "core.warnings",
        group: "core",
        order: 200,
        minDeclutter: "ALWAYS",
        isVisible: () => true,
        render: renderWarnings,
    });
})();
