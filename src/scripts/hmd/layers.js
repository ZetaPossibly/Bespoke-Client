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
        const weightKey = weight || "bold";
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
            o = { border: true, color: color, width: 1.3, halo: true };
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

    const OPT_HORIZON = { color: "primary", width: 1.6, halo: true };
    const OPT_LADDER = { color: "primary", width: 1.2, halo: true };
    const OPT_GHOST = { color: "muted", width: 1.3, halo: true };

    const PITCH_LABELS = { 5: Object.create(null), 10: Object.create(null) };
    for (let deg = -90; deg <= 90; deg += 5) {
        PITCH_LABELS[5][deg] = deg === 0 ? "0" : (deg > 0 ? "+" : "") + deg;
    }
    for (let deg = -90; deg <= 90; deg += 10) {
        PITCH_LABELS[10][deg] = deg === 0 ? "0" : (deg > 0 ? "+" : "") + deg;
    }
    const BANK_TICKS = [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60];
    const BANK_LABELS = Object.create(null);
    for (const angle of BANK_TICKS) BANK_LABELS[angle] = String(Math.abs(angle));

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

    const TEXT_HDG = "HDG";
    const TEXT_IAS = "IAS";
    const TEXT_MSL = "MSL";
    const TEXT_QNH = "QNH";
    const TEXT_VS = "VS";
    const TEXT_GHOST = "GHOST HORIZON";
    const TEXT_ZEN = "ZEN";
    const TEXT_NAD = "NAD";
    const TEXT_GEAR_DN = "GEAR DN";
    const TEXT_GEAR_TRANS = "GEAR TRANS";
    const TEXT_GEAR_UP = "GEAR UP";
    const TEXT_PARK_BRK = "PARK BRK";
    const TEXT_CAT = "CAT";
    const TEXT_HOOK = "HOOK";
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
        lay.cx = ap.cx;
        lay.cy = ap.cy;
        lay.apLeft = ap.x;
        lay.apRight = ap.x + ap.w;
        lay.apTop = ap.y;
        lay.apBottom = ap.y + ap.h;
        lay.compact = ap.w < 520 || ap.h < 380;
        lay.dense = false;
        lay.tapeOffset = Math.min(ap.w * 0.33, 400);
        lay.tapeXLeft = ap.cx - lay.tapeOffset;
        lay.tapeXRight = ap.cx + lay.tapeOffset;
        lay.tapeHalf = Math.min(175, ap.h * 0.23);
        lay.headingY = ap.cy - Math.min(ap.h * 0.28, 235);
        lay.headingHalf = Math.min(210, ap.w * 0.27);
        lay.bankR = Math.max(36, Math.min(ap.w, ap.h) * 0.2);
        lay.warnY = ap.cy - Math.min(ap.h * 0.16, 115);
        const tapeBottom = ap.cy + lay.tapeHalf;
        if (lay.compact) {
            lay.dense = ap.w < 250;
            const dense = lay.dense;
            const rowGap = 2;
            const tagH = (dense ? 8 : 9) + 10;
            const aglH = dense ? 18 : 20;
            const engineH = dense ? 8 : 9;
            const showAglRow =
                (cfg && shouldShowAglBox(cfg, snap)) ||
                !!(cfg && (cfg.showAoA || cfg.showG || cfg.showTurnRate));
            const showEngineRow =
                !!(cfg && cfg.showEngine && snap && snap.engines && (snap.engines.available || cfg.showTorqueNote));
            const showConfigRow = !!(cfg && cfg.showConfig);
            let stackH = 0;
            if (showConfigRow) stackH += tagH;
            if (showAglRow) stackH += (stackH > 0 ? rowGap : 0) + aglH;
            if (showEngineRow) stackH += (stackH > 0 ? rowGap : 0) + engineH;
            const limit = ap.y + ap.h - 3;
            let cursor = tapeBottom + 14;
            if (cursor + stackH > limit) cursor = Math.max(tapeBottom + 1, limit - stackH);
            if (showConfigRow) {
                lay.configY = cursor + tagH / 2;
                cursor += tagH + rowGap;
            } else {
                lay.configY = limit - tagH / 2;
            }
            if (showAglRow) {
                lay.aglY = cursor + aglH / 2;
                lay.aeroY = lay.aglY;
                cursor += aglH + rowGap;
            } else {
                lay.aglY = limit - aglH / 2;
                lay.aeroY = lay.aglY;
            }
            if (showEngineRow) {
                lay.engineY = cursor + engineH / 2;
            } else {
                lay.engineY = limit - engineH / 2;
            }
            lay.aeroBaseX = ap.x + 8;
            lay.engineX = ap.x + 8;
            lay.configRight = ap.x + ap.w - 8;
            lay.aglBoxW = dense ? 64 : 74;
            lay.aglBoxH = aglH;
            lay.aglBoxLeft = ap.x + 8;
        } else {
            const rowY = ap.cy + Math.min(ap.h * 0.34, 300);
            lay.configY = rowY;
            lay.aeroY = rowY + 20;
            lay.engineY = rowY + 38;
            lay.aglY = Math.min(ap.cy + lay.tapeHalf + 26, rowY - 27);
            lay.aeroBaseX = ap.cx - Math.min(ap.w * 0.3, 380);
            lay.engineX = lay.aeroBaseX;
            lay.configRight = ap.cx + Math.min(ap.w * 0.3, 380);
            lay.aglBoxW = 86;
            lay.aglBoxH = 22;
            lay.aglBoxLeft = lay.tapeXRight - 86 - 6;
        }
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
        let horizonVisible = false;

        let prevValid = false;
        for (let az = 0; az <= 360; az += 5) {
            frame.projectAzEl(az, 0, hzOut);
            const valid =
                hzOut.inFront &&
                Number.isFinite(hzOut.x) &&
                Number.isFinite(hzOut.y) &&
                Math.abs(hzOut.x) < 1e6 &&
                Math.abs(hzOut.y) < 1e6;
            if (valid && prevValid) {
                const dx = hzOut.x - hzPrev.x;
                const dy = hzOut.y - hzPrev.y;
                if (Math.hypot(dx, dy) < canvasSpan) {
                    draw.line(ctx, hzPrev.x, hzPrev.y, hzOut.x, hzOut.y, OPT_HORIZON);
                    if (!horizonVisible && horizonIsVisible(hzPrev.x, hzPrev.y, hzOut.x, hzOut.y, frame)) {
                        horizonVisible = true;
                    }
                }
            }
            if (valid) {
                hzPrev.x = hzOut.x;
                hzPrev.y = hzOut.y;
                prevValid = true;
            } else {
                prevValid = false;
            }
        }

        const ladderStep = Math.round(finiteOr(cfg.ladderStep, 5)) === 10 ? 10 : 5;
        const labels5 = PITCH_LABELS[ladderStep];
        const heading = finiteOr(snap.attitude.heading360, 0);
        const labelOpt = textOpt("primary", lay.compact ? 9 : 10, "left");
        for (let pitch = -90; pitch <= 90; pitch += ladderStep) {
            if (pitch === 0) continue;
            const dashed = pitch < 0;
            let rungPrevValid = false;
            let leftX = 0;
            let leftY = 0;
            let leftValid = false;
            let rightX = 0;
            let rightY = 0;
            let rightValid = false;
            for (let dAz = -20; dAz <= 20; dAz += 5) {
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
                            hzPrev.x,
                            hzPrev.y,
                            hzOut.x,
                            hzOut.y,
                            6,
                            5,
                            OPT_LADDER,
                        );
                    } else {
                        draw.line(ctx, hzPrev.x, hzPrev.y, hzOut.x, hzOut.y, OPT_LADDER);
                    }
                }
                if (valid) {
                    hzPrev.x = hzOut.x;
                    hzPrev.y = hzOut.y;
                    rungPrevValid = true;
                    if (!leftValid) {
                        leftX = hzOut.x;
                        leftY = hzOut.y;
                        leftValid = true;
                    }
                    rightX = hzOut.x;
                    rightY = hzOut.y;
                    rightValid = true;
                } else {
                    rungPrevValid = false;
                }
            }
            const label = labels5[pitch];
            if (label) {
                if (leftValid && leftX > 0 && leftX < frame.canvasW) {
                    draw.haloText(ctx, label, leftX - 5, leftY, textOpt("primary", lay.compact ? 9 : 10, "right"));
                } else if (rightValid && rightX > 0 && rightX < frame.canvasW) {
                    draw.haloText(ctx, label, rightX + 5, rightY, labelOpt);
                }
            }
        }

        frame.projectAzEl(0, 90, hzOut);
        if (hzOut.inFront && Number.isFinite(hzOut.x) && Number.isFinite(hzOut.y)) {
            draw.circle(ctx, hzOut.x, hzOut.y, 5, lineOpt("secondary", 1.3, true));
            draw.circle(ctx, hzOut.x, hzOut.y, 1.5, fillOpt("secondary"));
            draw.haloText(ctx, TEXT_ZEN, hzOut.x + 8, hzOut.y, labelOpt);
        }
        frame.projectAzEl(0, -90, hzOut);
        if (hzOut.inFront && Number.isFinite(hzOut.x) && Number.isFinite(hzOut.y)) {
            draw.circle(ctx, hzOut.x, hzOut.y, 5, lineOpt("secondary", 1.3, true));
            draw.line(ctx, hzOut.x - 4, hzOut.y - 4, hzOut.x + 4, hzOut.y + 4, lineOpt("secondary", 1.2, true));
            draw.haloText(ctx, TEXT_NAD, hzOut.x + 8, hzOut.y, labelOpt);
        }

        if (!horizonVisible && cfg.ghostHorizon) {
            const yLine = frame.ghostHorizonY;
            if (!Number.isFinite(yLine)) return;
            const halfW = Math.max(ap.w * 0.44, 24);
            ctx.save();
            ctx.translate(ap.cx, yLine);
            ctx.rotate(frame.cameraRollRad);
            draw.dashedLine(ctx, -halfW, 0, halfW, 0, 7, 6, OPT_GHOST);
            draw.haloText(ctx, TEXT_GHOST, 0, -8, textOpt("muted", lay.compact ? 9 : 10, "center"));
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
        const cy = lay.cy;
        const R = lay.bankR;
        const topAngle = -Math.PI / 2;
        const span = 60 * DEG2RAD;
        draw.arc(ctx, cx, cy, R, topAngle - span, topAngle + span, lineOpt("primary", 1.3, true));

        for (let i = 0; i < BANK_TICKS.length; i++) {
            const angle = BANK_TICKS[i];
            const rad = topAngle + angle * DEG2RAD;
            const major = Math.abs(angle) === 30 || Math.abs(angle) === 60 || Math.abs(angle) === 45;
            const len = major ? 9 : 6;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            draw.line(
                ctx,
                cx + cos * R,
                cy + sin * R,
                cx + cos * (R + len),
                cy + sin * (R + len),
                lineOpt("primary", major ? 1.4 : 1.1, true),
            );
            const labelX = cx + cos * (R + len + 9);
            const labelY = cy + sin * (R + len + 9);
            draw.haloText(ctx, BANK_LABELS[angle], labelX, labelY, textOpt("primary", lay.compact ? 8 : 9, "center"));
        }

        const bank = clamp(finiteOr(snap.attitude.rollDeg, 0), -90, 90);
        const ptrAngle = topAngle + bank * DEG2RAD;
        const pc = Math.cos(ptrAngle);
        const ps = Math.sin(ptrAngle);
        draw.chevron(
            ctx,
            cx + pc * (R + 8),
            cy + ps * (R + 8),
            5.5,
            ptrAngle + Math.PI,
            lineOpt("primary", 1.7, true),
        );

        const slipY = cy - R + (lay.compact ? 24 : 30);
        const slipHalf = lay.compact ? 30 : 42;
        draw.line(ctx, cx - slipHalf, slipY, cx + slipHalf, slipY, lineOpt("secondary", 1.2, true));
        draw.line(ctx, cx - slipHalf, slipY - 4, cx - slipHalf, slipY + 4, lineOpt("secondary", 1.2, true));
        draw.line(ctx, cx + slipHalf, slipY - 4, cx + slipHalf, slipY + 4, lineOpt("secondary", 1.2, true));
        draw.line(ctx, cx, slipY - 5, cx, slipY + 5, lineOpt("secondary", 1.1, true));
        const slip = finiteOr(snap.air.slipball, 0);
        const slipOffset = clamp(slip / 3, -1, 1) * (slipHalf - 4);
        bankMarker.x = cx + slipOffset;
        bankMarker.y = slipY;
        draw.circle(ctx, bankMarker.x, bankMarker.y, 3.4, fillOpt("primary"));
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
            const s = lay.compact ? 0.85 : 1;
            draw.line(ctx, x - 19 * s, y, x - 7 * s, y, lineOpt("primary", 1.5, true));
            draw.line(ctx, x + 7 * s, y, x + 19 * s, y, lineOpt("primary", 1.5, true));
            draw.line(ctx, x - 6 * s, y - 5 * s, x, y + 5 * s, lineOpt("primary", 1.5, true));
            draw.line(ctx, x, y + 5 * s, x + 6 * s, y - 5 * s, lineOpt("primary", 1.5, true));
        }

        const ktas = finiteOr(air.ktas, 0);
        let fpvVisible = false;
        let fpvX = NaN;
        let fpvY = NaN;
        if (cfg.showFpv && air.fpvValid && ktas >= 15) {
            frame.projectDirection(air.fpvWorldDir, fpvPoint);
            if (fpvPoint.inFront && Number.isFinite(fpvPoint.x) && Number.isFinite(fpvPoint.y)) {
                fpvVisible = true;
                fpvX = fpvPoint.x;
                fpvY = fpvPoint.y;
                const fade = clamp((ktas - 15) / 7 + 0.35, 0.35, 1);
                ctx.save();
                ctx.globalAlpha = fade;
                draw.circle(ctx, fpvX, fpvY, 7, lineOpt("primary", 1.5, true));
                draw.line(ctx, fpvX - 22, fpvY, fpvX - 8, fpvY, lineOpt("primary", 1.5, true));
                draw.line(ctx, fpvX + 8, fpvY, fpvX + 22, fpvY, lineOpt("primary", 1.5, true));
                draw.line(ctx, fpvX, fpvY - 12, fpvX, fpvY - 8, lineOpt("primary", 1.4, true));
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
                    6,
                    up ? -Math.PI / 2 : Math.PI / 2,
                    up ? lineOpt("primary", 1.6, true) : lineOpt("warning", 1.6, true),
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
            draw.line(ctx, ax, ay, tipX, tipY, lineOpt("info", 1.4, true));
            const angle = Math.atan2(dy, dx);
            draw.chevron(
                ctx,
                tipX - Math.cos(angle) * 4,
                tipY - Math.sin(angle) * 4,
                6,
                angle,
                lineOpt("info", 1.4, true),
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
        digitSize: 14,
        readoutY: 0,
        readoutW: 66,
        readoutH: 26,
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
        hdgSpec.pxPerDeg = (lay.headingHalf * 2) / 60;
        hdgSpec.minorStep = 5;
        hdgSpec.majorStep = 10;
        hdgSpec.labelStep = 10;
        hdgSpec.digits = 3;
        hdgSpec.digitSize = lay.compact ? 11 : 14;
        hdgSpec.readoutY = lay.headingY - 22;
        hdgSpec.readoutW = lay.compact ? 56 : 66;
        hdgSpec.readoutH = lay.compact ? 22 : 26;
        hdgSpec.compact = lay.compact;
        hdgSpec.groundTrack = finiteOr(snap.air.groundTrack, NaN);
        hdgSpec.color = "primary";
        draw.horizontalTape(ctx, hdgSpec);
        draw.haloText(
            ctx,
            TEXT_HDG,
            lay.cx - hdgSpec.readoutW / 2 - 6,
            hdgSpec.readoutY,
            textOpt("primary", lay.compact ? 9 : 10, "right"),
        );
        if (Number.isFinite(NAV_BUGS.headingBugDeg)) {
            const bugDelta = wrap180(NAV_BUGS.headingBugDeg - value);
            const bugX = lay.cx + bugDelta * hdgSpec.pxPerDeg;
            const bugTight = Math.max(4, Math.min(lay.headingHalf - 6, lay.headingHalf * 0.55));
            if (bugX >= lay.cx - bugTight && bugX <= lay.cx + bugTight) {
                draw.line(
                    ctx,
                    bugX,
                    lay.headingY - 4,
                    bugX,
                    lay.headingY + 4,
                    lineOpt("warning", 1.8, true),
                );
                draw.chevron(
                    ctx,
                    bugX,
                    lay.headingY - 10,
                    4.5,
                    Math.PI / 2,
                    lineOpt("warning", 1.5, true),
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
        labelStep: 20,
        tickSide: -1,
        minValue: 0,
        compact: false,
        color: "primary",
        tickColor: "primary",
        digits: 3,
        digitSize: 14,
        boxWidth: 66,
        boxHeight: 28,
        blankLeading: true,
        showBugSlot: true,
        bugValue: NaN,
        bugColor: "warning",
    };

    function renderAirspeed(ctx, snap, tracks, frame, draw, cfg) {
        if (cfg.showSpeed === false) return;
        const lay = getLayout(frame, cfg, snap);
        const air = snap.air;
        const kias = clamp(finiteOr(air.kias, 0), 0, 2000);
        spdSpec.spineX = lay.tapeXLeft;
        spdSpec.centerY = lay.cy;
        spdSpec.halfHeight = lay.tapeHalf;
        spdSpec.value = kias;
        spdSpec.pxPerUnit = 4;
        spdSpec.minorStep = 5;
        spdSpec.majorStep = 10;
        spdSpec.labelStep = 20;
        spdSpec.tickSide = -1;
        spdSpec.minValue = 0;
        spdSpec.compact = lay.compact;
        spdSpec.digits = 3;
        spdSpec.digitSize = lay.compact ? 12 : 14;
        spdSpec.boxWidth = lay.compact ? 58 : 66;
        spdSpec.boxHeight = lay.compact ? 24 : 28;
        spdSpec.blankLeading = true;
        spdSpec.showBugSlot = true;
        spdSpec.bugValue =
            NAV_BUGS.active && Number.isFinite(NAV_BUGS.speedBugKt)
                ? NAV_BUGS.speedBugKt
                : NaN;
        draw.verticalTape(ctx, spdSpec);
        draw.haloText(
            ctx,
            TEXT_IAS,
            lay.tapeXLeft,
            lay.cy - lay.tapeHalf - 9,
            textOpt("primary", lay.compact ? 9 : 10, "center"),
        );

        const decl =
            typeof HMD.resolveEffectiveDeclutter === "function"
                ? HMD.resolveEffectiveDeclutter(cfg, snap)
                : cfg.declutter || "FULL";
        if (cfg.showVspeeds && snap.caps && snap.caps.hasVSpeeds && decl !== "MINIMAL") {
            const vspeeds = air.vspeeds;
            for (let i = 0; i < VSPEED_DEFS.length; i++) {
                const def = VSPEED_DEFS[i];
                const v = finiteOr(vspeeds[def.key], NaN);
                if (!Number.isFinite(v) || v <= 0) continue;
                const y = lay.cy - (v - kias) * 4;
                if (y < lay.cy - lay.tapeHalf || y > lay.cy + lay.tapeHalf) continue;
                draw.line(
                    ctx,
                    lay.tapeXLeft,
                    y,
                    lay.tapeXLeft - (lay.compact ? 14 : 18),
                    y,
                    lineOpt(def.color, 2, true),
                );
                draw.haloText(
                    ctx,
                    VSPEED_LABELS[def.key],
                    lay.tapeXLeft - (lay.compact ? 17 : 21),
                    y,
                    textOpt(def.color, lay.compact ? 8 : 9, "right"),
                );
            }
        }

        const mach = finiteOr(air.mach, 0);
        const ktas = finiteOr(air.ktas, 0);
        const gs = finiteOr(air.groundSpeedKnt, 0);
        let footer =
            "M " +
            mach.toFixed(3) +
            "  TAS " +
            Math.round(ktas) +
            "  GS " +
            Math.round(gs);
        if (cfg.showDrift) {
            const heading = finiteOr(snap.attitude.heading360, 0);
            const track = finiteOr(air.groundTrack, heading);
            footer += "  DRIFT " + Math.round(wrap180(track - heading)) + "°";
        }
        draw.haloText(
            ctx,
            footer,
            lay.tapeXLeft + (lay.compact ? 16 : 22),
            lay.cy + lay.tapeHalf + 15,
            textOpt("secondary", lay.compact ? 8 : 10, "center"),
        );
    }

    // ------------------------------------------------------------------
    // core.altitudeTape
    // ------------------------------------------------------------------
    const altSpec = {
        spineX: 0,
        centerY: 0,
        halfHeight: 0,
        value: 0,
        pxPerUnit: 0.3,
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
        digitSize: 14,
        boxWidth: 78,
        boxHeight: 28,
        blankLeading: true,
        showBugSlot: true,
        bugValue: NaN,
        bugColor: "warning",
    };

    function renderAltitude(ctx, snap, tracks, frame, draw, cfg) {
        if (cfg.showAltitude === false) return;
        const lay = getLayout(frame, cfg, snap);
        const alt = snap.alt;
        const useQnh = cfg.altRef === "qnh";
        const value = finiteOr(useQnh ? alt.qnhFt : alt.mslFt, 0);
        altSpec.spineX = lay.tapeXRight;
        altSpec.centerY = lay.cy;
        altSpec.halfHeight = lay.tapeHalf;
        altSpec.value = value;
        altSpec.pxPerUnit = 0.3;
        altSpec.minorStep = 100;
        altSpec.majorStep = 500;
        altSpec.labelStep = 500;
        altSpec.tickSide = 1;
        altSpec.compact = lay.compact;
        altSpec.digits = 5;
        altSpec.digitSize = lay.compact ? 11 : 14;
        altSpec.boxWidth = lay.compact ? 68 : 78;
        altSpec.boxHeight = lay.compact ? 24 : 28;
        altSpec.blankLeading = true;
        altSpec.showBugSlot = true;
        altSpec.bugValue =
            NAV_BUGS.active && Number.isFinite(NAV_BUGS.altitudeBugFt)
                ? NAV_BUGS.altitudeBugFt
                : NaN;
        draw.verticalTape(ctx, altSpec);
        draw.haloText(
            ctx,
            useQnh ? TEXT_QNH : TEXT_MSL,
            lay.tapeXRight,
            lay.cy - lay.tapeHalf - 9,
            textOpt("primary", lay.compact ? 9 : 10, "center"),
        );

        const vs = finiteOr(alt.verticalSpeedFpm, 0);
        const vsiX = Math.min(
            lay.tapeXRight + (lay.compact ? 42 : 54),
            frame.aperture.x + frame.aperture.w - 10,
        );
        const vsiHalf = lay.compact ? 24 : 34;
        draw.line(ctx, vsiX, lay.cy - vsiHalf, vsiX, lay.cy + vsiHalf, lineOpt("secondary", 1.1, true));
        draw.line(ctx, vsiX - 4, lay.cy - vsiHalf, vsiX + 4, lay.cy - vsiHalf, lineOpt("secondary", 1.1, true));
        draw.line(ctx, vsiX - 4, lay.cy + vsiHalf, vsiX + 4, lay.cy + vsiHalf, lineOpt("secondary", 1.1, true));
        draw.line(ctx, vsiX - 3, lay.cy, vsiX + 3, lay.cy, lineOpt("secondary", 1.1, true));
        const vsiOffset = -clamp(vs / 2000, -1, 1) * vsiHalf;
        const vsiColor = Math.abs(vs) > 2000 ? "warning" : "primary";
        draw.chevron(ctx, vsiX, lay.cy + vsiOffset, 5, Math.PI, lineOpt(vsiColor, 1.6, true));
        draw.haloText(
            ctx,
            vs >= 0 ? "+" + Math.round(vs) : String(Math.round(vs)),
            vsiX,
            lay.cy + vsiHalf + 11,
            textOpt(vsiColor, lay.compact ? 8 : 9, "center"),
        );
        draw.haloText(
            ctx,
            TEXT_VS,
            vsiX,
            lay.cy - vsiHalf - 9,
            textOpt("secondary", lay.compact ? 8 : 9, "center"),
        );

        if (shouldShowAglBox(cfg, snap)) {
            const agl = finiteOr(alt.haglFt, 0);
            const boxW = lay.aglBoxW;
            const boxH = lay.aglBoxH;
            const boxX = lay.aglBoxLeft;
            const boxY = lay.aglY - boxH / 2;
            const low = agl < 500 || finiteOr(alt.groundClosureFpm, 0) < -1000;
            const boxColor = low ? "warning" : "primary";
            draw.panel(ctx, boxX, boxY, boxW, boxH, panelOpt(boxColor));
            draw.cornerBox(ctx, boxX, boxY, boxW, boxH, 5, lineOpt(boxColor, 1.2, true));
            draw.haloText(
                ctx,
                "AGL " + Math.round(agl) + " FT",
                boxX + boxW / 2,
                boxY + boxH / 2,
                textOpt(boxColor, lay.dense ? 8 : lay.compact ? 9 : 10, "center"),
            );
        }
    }

    // ------------------------------------------------------------------
    // core.aeroAndConfig
    // ------------------------------------------------------------------
    function drawTagRight(ctx, draw, text, xRight, yCenter, color, size, minLeft) {
        const w = Math.ceil(text.length * size * 0.62 + (size <= 8 ? 12 : 14));
        const h = size + 10;
        const x = xRight - w;
        if (x < minLeft) return 0;
        const y = yCenter - h / 2;
        draw.panel(ctx, x, y, w, h, panelOpt(color));
        draw.cornerBox(ctx, x, y, w, h, 4, lineOpt(color, 1.1, true));
        draw.haloText(ctx, text, x + w / 2, yCenter, textOpt(color, size, "center"));
        return w;
    }

    function renderAeroConfig(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        const air = snap.air;
        const size = lay.dense ? 8 : lay.compact ? 9 : 12;
        const gap = lay.dense ? 6 : lay.compact ? 8 : 14;
        const y = lay.aeroY;
        let cursorX = lay.aeroBaseX;
        if (lay.compact && shouldShowAglBox(cfg, snap)) {
            cursorX = lay.aglBoxLeft + lay.aglBoxW + 8;
        } else if (lay.compact) {
            cursorX = lay.apLeft + 8;
        }

        if (cfg.showAoA) {
            const t = "AOA " + finiteOr(air.aoa, 0).toFixed(1) + "°";
            draw.haloText(ctx, t, cursorX, y, textOpt("primary", size, "left"));
            cursorX += t.length * size * 0.62 + gap;
        }
        if (cfg.showG) {
            const t = "G " + finiteOr(air.loadFactor, 0).toFixed(1);
            draw.haloText(ctx, t, cursorX, y, textOpt("primary", size, "left"));
            cursorX += t.length * size * 0.62 + gap;
        }
        if (cfg.showTurnRate) {
            const t = "TRN " + finiteOr(air.turnRateDegSec, 0).toFixed(1) + "°/s";
            draw.haloText(ctx, t, cursorX, y, textOpt("secondary", size, "left"));
            cursorX += t.length * size * 0.62 + gap;
        }

        const engines = snap.engines;
        if (cfg.showEngine && engines && (engines.available || cfg.showTorqueNote)) {
            const ey = lay.engineY;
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
                draw.haloText(
                    ctx,
                    text,
                    lay.engineX,
                    ey,
                    textOpt("secondary", lay.dense ? 8 : lay.compact ? 9 : 11, "left"),
                );
            }
        }

        if (cfg.showConfig) {
            const tagSize = lay.dense ? 8 : lay.compact ? 9 : 10;
            const tagGap = lay.dense ? 3 : lay.compact ? 4 : 6;
            const tagY = lay.configY;
            const minLeft = lay.apLeft + 6;
            let right = lay.configRight;
            const config = snap.config;
            const caps = snap.caps;

            if (caps.hasGear) {
                const pos = finiteOr(config.gearPos, 0);
                let text = TEXT_GEAR_UP;
                let color = "secondary";
                if (pos <= 0.25) {
                    text = TEXT_GEAR_DN;
                    color = "primary";
                } else if (pos < 0.75) {
                    text = TEXT_GEAR_TRANS;
                    color = "warning";
                }
                const w = drawTagRight(ctx, draw, text, right, tagY, color, tagSize, minLeft);
                if (w > 0) right -= w + tagGap;
            }
            if (caps.hasFlaps) {
                const step = Math.round(finiteOr(config.flapsTarget, 0));
                const w = drawTagRight(ctx, draw, "FLAPS " + step, right, tagY, "secondary", tagSize, minLeft);
                if (w > 0) right -= w + tagGap;
            }
            if (caps.hasAirbrakes) {
                if (config.airbrakesArmed) {
                    const w = drawTagRight(ctx, draw, "SPD BRK ARMED", right, tagY, "warning", tagSize, minLeft);
                    if (w > 0) right -= w + tagGap;
                } else {
                    const pct = Math.round(clamp(finiteOr(config.airbrakesPos, 0), 0, 1) * 100);
                    const w = drawTagRight(ctx, draw, "SPD BRK " + pct + "%", right, tagY, "secondary", tagSize, minLeft);
                    if (w > 0) right -= w + tagGap;
                }
            }
            if (config.parkingBrake) {
                const w = drawTagRight(ctx, draw, TEXT_PARK_BRK, right, tagY, "warning", tagSize, minLeft);
                if (w > 0) right -= w + tagGap;
            }
            if (caps.hasHookOrCatapult) {
                if (config.onCatapult) {
                    const cw = drawTagRight(ctx, draw, TEXT_CAT, right, tagY, "warning", tagSize, minLeft);
                    if (cw > 0) right -= cw + tagGap;
                }
                const tension = finiteOr(config.hookTension, 0);
                const text = tension > 0.01 ? "HOOK " + Math.round(tension) : TEXT_HOOK;
                const w = drawTagRight(ctx, draw, text, right, tagY, "info", tagSize, minLeft);
                if (w > 0) right -= w + tagGap;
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
            const def = WARNINGS[i];
            if (!warnings[def.flag]) continue;
            const size = lay.compact ? 11 : 13;
            const w = Math.max(86, Math.ceil(def.text.length * size * 0.62 + 26));
            const h = size + 13;
            const x = lay.cx - w / 2;
            const y = lay.warnY + count * (h + 5) - h / 2;
            draw.panel(ctx, x, y, w, h, panelOpt(def.color));
            draw.cornerBox(ctx, x, y, w, h, 6, lineOpt(def.color, 1.5, true));
            draw.haloText(
                ctx,
                def.text,
                lay.cx,
                y + h / 2,
                textOpt(def.color, size, "center"),
            );
            count++;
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
                draw.cornerBox(ctx, x, y, w, h, 5, lineOpt("danger", 1.3, true));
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
        drawTagRight: drawTagRight,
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
        id: "core.aeroAndConfig",
        group: "core",
        order: 160,
        minDeclutter: "MEDIUM",
        isVisible: () => true,
        render: renderAeroConfig,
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
