(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.trafficLayersLoaded) return;
    HMD.trafficLayersLoaded = true;

    const layers = HMD.layers;
    if (!layers || typeof HMD.registerLayer !== "function") return;

    const getLayout = layers.getLayout;
    const lineOpt = layers.lineOpt;
    const textOpt = layers.textOpt;
    const fitTextSize = layers.fitTextSize;
    const clamp = layers.clamp;

    const DEG2RAD = Math.PI / 180;
    const proj = { x: 0, y: 0, inFront: false, inCanvas: false, inAperture: false };
    const clamped = { x: 0, y: 0, angleRad: 0, clamped: false };

    const PANEL_FILL = Object.create(null);
    function panelFillOpt(color) {
        let opt = PANEL_FILL[color];
        if (!opt) {
            opt = { border: true, color: color, width: 1.05, halo: true, fill: true };
            PANEL_FILL[color] = opt;
        }
        return opt;
    }

    const ROW_LABELS = ["Callsign", "Aircraft", "Range", "Rel Alt", "Closure", "TAS"];
    const rowValues = ["", "", "", "", "", ""];
    const badgeTexts = ["", "", "", ""];
    const badgeColors = ["", "", "", ""];

    let rangeHeadingRounded = NaN;
    let rangeHeadingText = "HDG ---";

    const RANGE_MARKS_KM = [
        { value: 5, text: "5 km" },
        { value: 10, text: "10 km 3D" },
        { value: 20, text: "20 km" },
        { value: 50, text: "50 km MAX" },
    ];
    const RANGE_MARKS_NM = [
        { value: 5.4, text: "5.4 nm 3D" },
        { value: 10, text: "10 nm" },
        { value: 20, text: "20 nm" },
        { value: 27, text: "27 nm MAX" },
    ];

    function drawBrackets(draw, ctx, x, y, half, segment, opt) {
        draw.line(ctx, x - half, y - half, x - half + segment, y - half, opt);
        draw.line(ctx, x - half, y - half, x - half, y - half + segment, opt);
        draw.line(ctx, x + half, y - half, x + half - segment, y - half, opt);
        draw.line(ctx, x + half, y - half, x + half, y - half + segment, opt);
        draw.line(ctx, x - half, y + half, x - half + segment, y + half, opt);
        draw.line(ctx, x - half, y + half, x - half, y + half - segment, opt);
        draw.line(ctx, x + half, y + half, x + half - segment, y + half, opt);
        draw.line(ctx, x + half, y + half, x + half, y + half - segment, opt);
    }

    function renderSoftTracks(ctx, snap, tracks, frame, draw, cfg) {
        if (!tracks || !tracks.tracks) return;
        const lay = getLayout(frame, cfg, snap);
        const list = tracks.tracks;
        if (!list || list.length === 0) return;
        const designatedId = tracks.designated ? tracks.designated.id : null;
        const size = lay.dense ? 8 : lay.compact ? 9 : 10;
        const symbolOpt = lineOpt("secondary", 1.1, true);
        const tickOpt = lineOpt("secondary", 1.0, true);
        for (let i = 0; i < list.length; i++) {
            const track = list[i];
            if (!track || track.id === designatedId) continue;
            frame.projectWorld(track.lla, proj);
            if (!proj.inFront || !proj.inCanvas || !proj.inAperture) continue;
            const x = proj.x;
            const y = proj.y;
            const r = lay.dense ? 3.2 : lay.compact ? 4 : 4.5;
            draw.line(ctx, x, y - r, x + r, y, symbolOpt);
            draw.line(ctx, x + r, y, x, y + r, symbolOpt);
            draw.line(ctx, x, y + r, x - r, y, symbolOpt);
            draw.line(ctx, x - r, y, x, y - r, symbolOpt);
            draw.line(ctx, x + r, y, x + r + 4, y, tickOpt);
            const label = track.softLabel || track.callsignText;
            const maxW = Math.max(0, lay.cornerRight - (x + r + 8));
            const fit = fitTextSize(label, maxW, size);
            let textW = 0;
            if (fit > 0) {
                draw.haloText(
                    ctx,
                    label,
                    x + r + 6,
                    y,
                    textOpt("secondary", fit, "left", "normal"),
                );
                textW = label.length * fit * 0.62;
            }
            if (typeof tracks.addScreenRect === "function") {
                const left = x - r - 2;
                const right = x + r + (fit > 0 ? 8 + textW : 5);
                const halfH = Math.max(r, size * 0.5) + 2;
                tracks.addScreenRect(
                    track.id,
                    (left + right) / 2,
                    y,
                    (right - left) / 2,
                    halfH,
                );
            }
        }
    }

    function renderDesignated(ctx, snap, tracks, frame, draw, cfg) {
        if (!tracks || !tracks.designated) return;
        const track = tracks.designated;
        frame.projectWorld(track.lla, proj);
        if (!proj.inFront || !proj.inCanvas || !proj.inAperture) return;
        const lay = getLayout(frame, cfg, snap);
        const lost = !!tracks.designatedLost;
        const color = lost ? "warning" : track.occluded ? "muted" : "primary";
        const size = lay.dense ? 8 : lay.compact ? 9 : 10;
        const half = lay.dense ? 11 : lay.compact ? 14 : 17;
        const x = proj.x;
        const y = proj.y;
        drawBrackets(draw, ctx, x, y, half, half * 0.55, lineOpt(color, 1.55, true));
        let labelY = y - half - size * 0.9;
        if (labelY < lay.top + size * 0.6) labelY = y + half + size * 0.9;
        labelY = clamp(labelY, lay.top + size * 0.6, lay.bottom - size * 0.6);
        draw.haloText(
            ctx,
            "DESIGNATED",
            x,
            labelY,
            textOpt(color, size, "center", "bold"),
        );
        if (typeof tracks.addScreenRect === "function") {
            tracks.addScreenRect(track.id, x, y, half + 5, half + 5);
        }

        rowValues[0] = track.callsignText || "N/A";
        rowValues[1] = track.aircraftName || "unknown";
        rowValues[2] = track.rangeText || "N/A";
        rowValues[3] = track.relAltText || "N/A";
        rowValues[4] = track.closureText || "N/A";
        rowValues[5] = track.tasText || "N/A";
        let badgeCount = 0;
        if (track.isTraffic) {
            badgeTexts[badgeCount] = "ADS-B";
            badgeColors[badgeCount] = "secondary";
            badgeCount++;
        }
        if (track.stale) {
            badgeTexts[badgeCount] = "STALE";
            badgeColors[badgeCount] = "warning";
            badgeCount++;
        }
        if (track.occluded) {
            badgeTexts[badgeCount] = "OCCLUDED";
            badgeColors[badgeCount] = "muted";
            badgeCount++;
        }
        if (lost) {
            badgeTexts[badgeCount] = "LOST";
            badgeColors[badgeCount] = "warning";
            badgeCount++;
        }

        const pad = 6;
        const rowH = size + 4;
        const headerH = size + 5;
        const badgeH = badgeCount > 0 ? size + 6 : 0;
        const blockH = pad * 2 + headerH + ROW_LABELS.length * rowH + badgeH;
        const maxW = Math.max(0, lay.cornerRight - lay.cornerLeft);
        const maxH = Math.max(0, lay.cornerBottom - lay.cornerTop);
        let blockW = lay.compact ? 154 : 178;
        if (blockW > maxW - 2) blockW = maxW - 2;
        if (blockW < 108 || blockH > maxH - 2) return;
        let bx = x + half + 14;
        if (bx + blockW > lay.cornerRight) bx = x - half - 14 - blockW;
        bx = clamp(bx, lay.cornerLeft, Math.max(lay.cornerLeft, lay.cornerRight - blockW));
        let by = y - blockH / 2;
        by = clamp(by, lay.cornerTop, Math.max(lay.cornerTop, lay.cornerBottom - blockH));

        let edgeX;
        let edgeY;
        if (x < bx) {
            edgeX = bx;
            edgeY = clamp(y, by + 4, by + blockH - 4);
        } else if (x > bx + blockW) {
            edgeX = bx + blockW;
            edgeY = clamp(y, by + 4, by + blockH - 4);
        } else if (y < by) {
            edgeX = clamp(x, bx + 4, bx + blockW - 4);
            edgeY = by;
        } else {
            edgeX = clamp(x, bx + 4, bx + blockW - 4);
            edgeY = by + blockH;
        }
        const ldx = edgeX - x;
        const ldy = edgeY - y;
        const ldist = Math.hypot(ldx, ldy);
        if (ldist > 1) {
            draw.line(
                ctx,
                x + (ldx / ldist) * (half + 2),
                y + (ldy / ldist) * (half + 2),
                edgeX,
                edgeY,
                lineOpt("muted", 0.95, true),
            );
        }

        draw.panel(ctx, bx, by, blockW, blockH, panelFillOpt(color));
        draw.haloText(
            ctx,
            "DESIGNATED",
            bx + pad,
            by + pad + size * 0.5,
            textOpt(color, size, "left", "bold"),
        );
        const lineY = by + pad + headerH - 2;
        draw.line(
            ctx,
            bx + pad,
            lineY,
            bx + blockW - pad,
            lineY,
            lineOpt("secondary", 0.8, true),
        );
        const labelW = Math.max(42, Math.round(blockW * 0.34));
        const valueW = Math.max(0, blockW - pad * 2 - labelW);
        const rowSize = lay.dense ? 8 : lay.compact ? 8 : 9;
        const labelOpt = textOpt("muted", rowSize, "left", "normal");
        const valueOpt = textOpt(color, rowSize, "left", "normal");
        let ry = by + pad + headerH + rowH * 0.5;
        for (let i = 0; i < ROW_LABELS.length; i++) {
            draw.haloText(ctx, ROW_LABELS[i], bx + pad, ry, labelOpt);
            const fit = fitTextSize(rowValues[i], valueW, rowSize);
            if (fit > 0) {
                draw.haloText(
                    ctx,
                    rowValues[i],
                    bx + pad + labelW,
                    ry,
                    textOpt(color, fit, "left", "normal"),
                );
            }
            ry += rowH;
        }
        if (badgeCount > 0) {
            const badgeSize = lay.dense ? 8 : 9;
            let tx = bx + pad;
            const ty = by + blockH - pad - badgeSize * 0.5;
            for (let i = 0; i < badgeCount; i++) {
                const text = badgeTexts[i];
                draw.haloText(
                    ctx,
                    text,
                    tx,
                    ty,
                    textOpt(badgeColors[i], badgeSize, "left", "bold"),
                );
                tx += Math.ceil(text.length * badgeSize * 0.62) + 7;
            }
        }
    }

    function renderOffscreenCue(ctx, snap, tracks, frame, draw, cfg) {
        if (!tracks || !tracks.designated) return;
        const track = tracks.designated;
        frame.projectWorld(track.lla, proj);
        if (!proj.inFront) return;
        if (proj.inAperture && proj.inCanvas) return;
        const lay = getLayout(frame, cfg, snap);
        const margin = lay.dense ? 10 : lay.compact ? 13 : 16;
        frame.clampToAperture(proj.x, proj.y, proj.inFront, margin, clamped);
        if (!Number.isFinite(clamped.x) || !Number.isFinite(clamped.y)) return;
        const lost = !!tracks.designatedLost;
        const color = lost ? "warning" : "primary";
        draw.chevron(
            ctx,
            clamped.x,
            clamped.y,
            lay.dense ? 5 : 6.5,
            clamped.angleRad,
            lineOpt(color, 1.45, true),
        );
        const size = lay.dense ? 8 : 9;
        const cos = Math.cos(clamped.angleRad);
        const sin = Math.sin(clamped.angleRad);
        const tx = clamp(
            clamped.x - cos * 20,
            lay.cornerLeft + 12,
            lay.cornerRight - 12,
        );
        const ty = clamp(
            clamped.y - sin * 16,
            lay.cornerTop + 8,
            lay.cornerBottom - 8,
        );
        const label = track.cueText || "TRACK";
        if (fitTextSize(label, lay.visW * 0.35, size) > 0) {
            draw.haloText(
                ctx,
                label,
                tx,
                ty,
                textOpt(color, size, "center", "normal"),
            );
        }
    }

    function renderRangeArc(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        if (lay.dense || lay.visW < 140 || lay.visH < 110) return;
        const marks = cfg.trafficUnits === "nm" ? RANGE_MARKS_NM : RANGE_MARKS_KM;
        const maxValue = marks[marks.length - 1].value;
        const originY = lay.bottom - 6;
        const topLimit = lay.top + (lay.compact ? 44 : 56);
        const maxR = Math.min(originY - topLimit, lay.visW * 0.42);
        if (maxR < 24) return;
        const cx = lay.cx;
        const span = 55 * DEG2RAD;
        const size = lay.compact ? 8 : 9;
        const arcOpt = lineOpt("secondary", 1.0, true);
        const headingValue = snap && snap.attitude ? snap.attitude.heading360 : 0;
        const rawHeading =
            typeof headingValue === "number" && Number.isFinite(headingValue)
                ? headingValue
                : 0;
        let heading = Math.round(rawHeading) % 360;
        if (heading < 0) heading += 360;
        if (heading !== rangeHeadingRounded) {
            rangeHeadingRounded = heading;
            rangeHeadingText =
                "HDG " + (heading < 10 ? "00" : heading < 100 ? "0" : "") + heading + "°";
        }
        for (let i = 0; i < marks.length; i++) {
            const mark = marks[i];
            const radius = maxR * (mark.value / maxValue);
            if (radius < 6) continue;
            draw.arc(
                ctx,
                cx,
                originY,
                radius,
                -Math.PI / 2 - span,
                -Math.PI / 2 + span,
                arcOpt,
            );
            draw.line(
                ctx,
                cx,
                originY - radius,
                cx,
                originY - radius - 3,
                arcOpt,
            );
            const labelY = originY - radius - 7;
            if (labelY > lay.top + 12) {
                draw.haloText(
                    ctx,
                    mark.text,
                    cx,
                    labelY,
                    textOpt("secondary", size, "center", "normal"),
                );
            }
        }
        draw.chevron(
            ctx,
            cx,
            originY - 1,
            lay.compact ? 3 : 3.8,
            -Math.PI / 2,
            lineOpt("primary", 1.25, true),
        );
        const headingY = originY - maxR - 20;
        if (headingY > lay.top + 9) {
            draw.haloText(
                ctx,
                rangeHeadingText,
                cx,
                headingY,
                textOpt("primary", size, "center", "bold"),
            );
        }
    }

    function renderListPanel(ctx, snap, tracks, frame, draw, cfg) {
        if (!tracks || !tracks.tracks) return;
        const list = tracks.tracks;
        if (!list || list.length === 0) return;
        const lay = getLayout(frame, cfg, snap);
        if (lay.dense || lay.visW < 280 || lay.visH < 170) return;
        const size = lay.compact ? 8 : 9;
        const rowH = size + 4;
        const pad = 5;
        const headerH = size + 6;
        const maxRows = lay.compact ? 5 : 6;
        const count = Math.min(list.length, maxRows);
        const w = Math.min(lay.compact ? 142 : 162, lay.cornerRight - lay.cornerLeft);
        let h = pad * 2 + headerH + count * rowH;
        let rows = count;
        while (rows > 1 && h > lay.cornerBottom - lay.cornerTop - 2) {
            rows--;
            h = pad * 2 + headerH + rows * rowH;
        }
        if (w < 112 || h > lay.cornerBottom - lay.cornerTop - 2) return;
        const x = lay.cornerRight - w;
        const y = lay.cornerBottom - h;
        draw.panel(ctx, x, y, w, h, panelFillOpt("secondary"));
        draw.haloText(
            ctx,
            "TRAFFIC",
            x + pad,
            y + pad + size * 0.5,
            textOpt("primary", size, "left", "bold"),
        );
        const lineY = y + pad + headerH - 2;
        draw.line(
            ctx,
            x + pad,
            lineY,
            x + w - pad,
            lineY,
            lineOpt("secondary", 0.8, true),
        );
        const rangeRight = x + w - pad - (lay.compact ? 34 : 38);
        const altRight = x + w - pad;
        const callsignMaxW = Math.max(0, rangeRight - (x + pad) - 4);
        const rangeW = lay.compact ? 32 : 36;
        const altW = lay.compact ? 34 : 38;
        const designatedId = tracks.designated ? tracks.designated.id : null;
        let ry = y + pad + headerH + rowH * 0.5;
        for (let i = 0; i < rows; i++) {
            const track = list[i];
            const color = track.id === designatedId ? "primary" : "secondary";
            const fit = fitTextSize(track.callsignText, callsignMaxW, size);
            if (fit > 0) {
                draw.haloText(
                    ctx,
                    track.callsignText,
                    x + pad,
                    ry,
                    textOpt(color, fit, "left", "normal"),
                );
            }
            const rfit = fitTextSize(track.rangeShortText, rangeW, size);
            if (rfit > 0) {
                draw.haloText(
                    ctx,
                    track.rangeShortText,
                    rangeRight,
                    ry,
                    textOpt(color, rfit, "right", "normal"),
                );
            }
            const afit = fitTextSize(track.listAltText, altW, size);
            if (afit > 0) {
                draw.haloText(
                    ctx,
                    track.listAltText,
                    altRight,
                    ry,
                    textOpt(color, afit, "right", "normal"),
                );
            }
            ry += rowH;
        }
    }

    HMD.registerLayer({
        id: "traffic.rangeArc",
        group: "traffic",
        order: 300,
        minDeclutter: "MEDIUM",
        isVisible: (cfg, snap, tracks) =>
            !!cfg &&
            cfg.showTraffic !== false &&
            cfg.trafficShowRangeArc === true,
        render: renderRangeArc,
    });
    HMD.registerLayer({
        id: "traffic.softTracks",
        group: "traffic",
        order: 310,
        minDeclutter: "MEDIUM",
        isVisible: (cfg, snap, tracks) =>
            !!cfg &&
            cfg.showTraffic !== false &&
            cfg.trafficShowSoftTracks !== false &&
            !!tracks &&
            !!tracks.tracks &&
            tracks.tracks.length > 0,
        render: renderSoftTracks,
    });
    HMD.registerLayer({
        id: "traffic.listPanel",
        group: "traffic",
        order: 320,
        minDeclutter: "MEDIUM",
        isVisible: (cfg, snap, tracks) =>
            !!cfg &&
            cfg.showTraffic !== false &&
            cfg.trafficShowListPanel === true &&
            !!tracks &&
            !!tracks.tracks &&
            tracks.tracks.length > 0,
        render: renderListPanel,
    });
    HMD.registerLayer({
        id: "traffic.designated",
        group: "traffic",
        order: 330,
        minDeclutter: "MINIMAL",
        isVisible: (cfg, snap, tracks) =>
            !!cfg &&
            cfg.showTraffic !== false &&
            cfg.trafficShowDesignated !== false &&
            !!tracks &&
            !!tracks.designated,
        render: renderDesignated,
    });
    HMD.registerLayer({
        id: "traffic.offscreenCue",
        group: "traffic",
        order: 340,
        minDeclutter: "MINIMAL",
        isVisible: (cfg, snap, tracks) =>
            !!cfg &&
            cfg.showTraffic !== false &&
            cfg.trafficShowOffscreenCue !== false &&
            !!tracks &&
            !!tracks.designated,
        render: renderOffscreenCue,
    });
})();
