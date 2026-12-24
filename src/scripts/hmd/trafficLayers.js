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
    const behind = { x: 0, y: 1 };
    const singleEntry = { track: null, lost: false };
    const singleList = [singleEntry];
    const emptyList = [];

    function getDesignatedList(tracks) {
        if (!tracks) return emptyList;
        if (tracks.designatedTracks) return tracks.designatedTracks;
        if (tracks.designated) {
            singleEntry.track = tracks.designated;
            singleEntry.lost = !!tracks.designatedLost;
            return singleList;
        }
        return emptyList;
    }

    const PANEL_FILL = Object.create(null);
    function panelFillOpt(color) {
        let opt = PANEL_FILL[color];
        if (!opt) {
            opt = { border: true, color: color, width: 1.05, halo: true, fill: true };
            PANEL_FILL[color] = opt;
        }
        return opt;
    }

    const readouts = {
        side: 0,
        infoSize: 0,
        infoX: 0,
        align: "left",
        rangeY: 0,
        speedY: 0,
        altFit: 0,
        altX: 0,
        altY: 0,
        altAbove: false,
    };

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

    function drawBox(draw, ctx, x, y, half, opt) {
        const left = x - half;
        const right = x + half;
        const top = y - half;
        const bottom = y + half;
        draw.line(ctx, left, top, right, top, opt);
        draw.line(ctx, right, top, right, bottom, opt);
        draw.line(ctx, right, bottom, left, bottom, opt);
        draw.line(ctx, left, bottom, left, top, opt);
    }

    function layoutReadouts(lay, x, y, half, gap, baseSize, rangeText, speedText, relAltText) {
        const rightW = Math.max(0, lay.cornerRight - (x + half + gap));
        const leftW = Math.max(0, x - half - gap - lay.cornerLeft);
        const rightFit = Math.min(
            fitTextSize(rangeText, rightW, baseSize),
            fitTextSize(speedText, rightW, baseSize),
        );
        const leftFit = Math.min(
            fitTextSize(rangeText, leftW, baseSize),
            fitTextSize(speedText, leftW, baseSize),
        );
        const side =
            rightFit >= leftFit && rightFit > 0
                ? 1
                : leftFit > 0
                  ? -1
                  : 0;
        const infoSize = side > 0 ? rightFit : side < 0 ? leftFit : 0;
        let rangeY = 0;
        let speedY = 0;
        if (side !== 0) {
            rangeY = y - half + infoSize * 0.55;
            speedY = y + half - infoSize * 0.55;
            let span = Math.max(speedY - rangeY, infoSize + 2);
            const mid = (rangeY + speedY) * 0.5;
            const minY = lay.cornerTop + infoSize * 0.5;
            const maxY = lay.cornerBottom - infoSize * 0.5;
            if (span > Math.max(0, maxY - minY)) span = Math.max(0, maxY - minY);
            rangeY = mid - span * 0.5;
            speedY = mid + span * 0.5;
            if (rangeY < minY) {
                speedY += minY - rangeY;
                rangeY = minY;
            }
            if (speedY > maxY) {
                rangeY -= speedY - maxY;
                speedY = maxY;
            }
        }
        readouts.side = side;
        readouts.infoSize = infoSize;
        readouts.infoX = side > 0 ? x + half + gap : x - half - gap;
        readouts.align = side > 0 ? "left" : "right";
        readouts.rangeY = rangeY;
        readouts.speedY = speedY;

        const altFit = fitTextSize(
            relAltText,
            Math.max(0, lay.cornerRight - lay.cornerLeft),
            baseSize,
        );
        readouts.altFit = altFit;
        if (altFit > 0) {
            const altHalf = altFit * 0.5;
            const minAltY = lay.cornerTop + altHalf;
            const maxAltY = lay.cornerBottom - altHalf;
            const sideTop = side !== 0 ? rangeY - infoSize * 0.5 : y - half;
            const sideBottom = side !== 0 ? speedY + infoSize * 0.5 : y + half;
            let altY = y + half + gap + altHalf;
            if (altY > maxAltY) {
                altY = Math.min(y - half - gap - altHalf, sideTop - gap - altHalf);
                readouts.altAbove = true;
            } else {
                altY = Math.max(altY, sideBottom + gap + altHalf);
                readouts.altAbove = false;
            }
            readouts.altY = clamp(altY, minAltY, maxAltY);
            const altW = relAltText.length * altFit * 0.62;
            readouts.altX = clamp(
                x - half,
                lay.cornerLeft,
                Math.max(lay.cornerLeft, lay.cornerRight - altW),
            );
        } else {
            readouts.altAbove = false;
        }
        return readouts;
    }

    function renderSoftTracks(ctx, snap, tracks, frame, draw, cfg) {
        if (!tracks || !tracks.tracks) return;
        const lay = getLayout(frame, cfg, snap);
        const list = tracks.tracks;
        if (!list || list.length === 0) return;
        const hasDesignation = getDesignatedList(tracks).length > 0;
        const half = lay.dense ? 9 : lay.compact ? 11 : 13;
        const boxOpt = hasDesignation
            ? lineOpt("muted", lay.dense ? 1.0 : 1.2, true)
            : lineOpt("primary", lay.dense ? 1.5 : 1.7, true);
        for (let i = 0; i < list.length; i++) {
            const track = list[i];
            if (!track) continue;
            const isDesignated =
                typeof tracks.isDesignated === "function"
                    ? tracks.isDesignated(track.id)
                    : !!tracks.designated && track.id === tracks.designated.id;
            if (isDesignated) continue;
            frame.projectWorld(track.lla, proj);
            if (!proj.inFront || !proj.inCanvas || !proj.inAperture) continue;
            const x = proj.x;
            const y = proj.y;
            drawBox(draw, ctx, x, y, half, boxOpt);
            if (typeof tracks.addScreenRect === "function") {
                tracks.addScreenRect(track.id, x, y, half + 4, half + 4);
            }
        }
    }

    function drawDesignatedTrack(ctx, tracks, frame, draw, lay, track, lost) {
        frame.projectWorld(track.lla, proj);
        if (!proj.inFront || !proj.inCanvas || !proj.inAperture) return;
        const color = lost ? "warning" : track.occluded ? "muted" : "primary";
        const half = lay.dense ? 10 : lay.compact ? 12 : 14;
        const x = proj.x;
        const y = proj.y;
        drawBox(
            draw,
            ctx,
            x,
            y,
            half,
            lineOpt(color, lay.dense ? 1.6 : 1.9, true),
        );
        if (typeof tracks.addScreenRect === "function") {
            tracks.addScreenRect(track.id, x, y, half + 5, half + 5);
        }

        const baseSize = lay.dense ? 8 : 9;
        const gap = lay.dense ? 4 : 6;
        const rangeText = track.rangeText || "N/A";
        const speedText = track.speedText || "N/A";
        const relAltText = track.relAltText || "N/A";
        const info = layoutReadouts(
            lay,
            x,
            y,
            half,
            gap,
            baseSize,
            rangeText,
            speedText,
            relAltText,
        );
        if (info.side !== 0) {
            const infoOpt = textOpt(color, info.infoSize, info.align, "bold");
            draw.haloText(ctx, rangeText, info.infoX, info.rangeY, infoOpt);
            draw.haloText(ctx, speedText, info.infoX, info.speedY, infoOpt);
        }
        if (info.altFit > 0) {
            draw.haloText(
                ctx,
                relAltText,
                info.altX,
                info.altY,
                textOpt(color, info.altFit, "left", "bold"),
            );
        }

        let statusText = "";
        let statusColor = "warning";
        if (lost) {
            statusText = "LOST";
        } else if (track.occluded) {
            statusText = "OCCLUDED";
            statusColor = "muted";
        } else if (track.stale) {
            statusText = "STALE";
        }

        let boxBottomY = y + half;
        if (info.side !== 0) {
            boxBottomY = Math.max(boxBottomY, info.speedY + info.infoSize * 0.5);
        }
        if (info.altFit > 0 && !info.altAbove) {
            boxBottomY = Math.max(boxBottomY, info.altY + info.altFit * 0.5);
        }

        const callText = track.callsignText || "NO CALLSIGN";
        const callSize = lay.dense ? 8 : 9;
        const callFit = fitTextSize(
            callText,
            Math.max(0, lay.cornerRight - lay.cornerLeft),
            callSize,
        );
        let callAbove = true;
        let callY = 0;
        if (callFit > 0) {
            const aboveY = y - half - gap - callFit * 0.5;
            if (aboveY - callFit * 0.5 >= lay.cornerTop) {
                callY = aboveY;
                callAbove = true;
            } else {
                callY = Math.min(
                    lay.cornerBottom - callFit * 0.5,
                    boxBottomY + gap + callFit * 0.5,
                );
                callAbove = false;
            }
            callY = clamp(
                callY,
                lay.cornerTop + callFit * 0.5,
                lay.cornerBottom - callFit * 0.5,
            );
            const callW = callText.length * callFit * 0.62;
            const callX = clamp(
                x - half,
                lay.cornerLeft,
                Math.max(lay.cornerLeft, lay.cornerRight - callW),
            );
            draw.haloText(
                ctx,
                callText,
                callX,
                callY,
                textOpt(color, callFit, "left", "bold"),
            );
        }

        if (!statusText) return;
        const tagSize = 8;
        const tagW = statusText.length * tagSize * 0.62;
        const tagX = clamp(
            x - half,
            lay.cornerLeft,
            Math.max(lay.cornerLeft, lay.cornerRight - tagW),
        );
        let tagY =
            callFit > 0 && callAbove
                ? callY - callFit * 0.5 - 2 - tagSize * 0.5
                : y - half - gap - tagSize * 0.5;
        if (info.altFit > 0 && info.altAbove && !(callFit > 0 && callAbove)) {
            tagY = Math.min(tagY, info.altY - info.altFit * 0.5 - 3 - tagSize * 0.5);
        }
        if (tagY - tagSize * 0.5 < lay.cornerTop) {
            let belowY = boxBottomY;
            if (callFit > 0 && !callAbove) {
                belowY = Math.max(belowY, callY + callFit * 0.5);
            }
            tagY = Math.min(
                lay.cornerBottom - tagSize * 0.5,
                belowY + gap + tagSize * 0.5,
            );
        }
        tagY = clamp(
            tagY,
            lay.cornerTop + tagSize * 0.5,
            lay.cornerBottom - tagSize * 0.5,
        );
        draw.haloText(
            ctx,
            statusText,
            tagX,
            tagY,
            textOpt(statusColor, tagSize, "left", "bold"),
        );
    }

    function renderDesignated(ctx, snap, tracks, frame, draw, cfg) {
        const list = getDesignatedList(tracks);
        if (list.length === 0) return;
        const lay = getLayout(frame, cfg, snap);
        for (let i = 0; i < list.length; i++) {
            const entry = list[i];
            const track = entry && entry.track ? entry.track : null;
            if (!track) continue;
            drawDesignatedTrack(ctx, tracks, frame, draw, lay, track, !!entry.lost);
        }
    }

    function renderOffscreenCue(ctx, snap, tracks, frame, draw, cfg) {
        const list = getDesignatedList(tracks);
        if (list.length === 0) return;
        const lay = getLayout(frame, cfg, snap);
        const margin = lay.dense ? 10 : lay.compact ? 13 : 16;
        for (let i = 0; i < list.length; i++) {
            const entry = list[i];
            const track = entry && entry.track ? entry.track : null;
            if (!track) continue;
            frame.projectWorld(track.lla, proj);
            if (proj.inFront && proj.inAperture && proj.inCanvas) continue;
            let srcX;
            let srcY;
            if (proj.inFront && Number.isFinite(proj.x) && Number.isFinite(proj.y)) {
                srcX = proj.x;
                srcY = proj.y;
            } else {
                if (typeof frame.behindDirection === "function") {
                    frame.behindDirection(track.lla, behind);
                } else {
                    behind.x = 0;
                    behind.y = 1;
                }
                const len = Math.hypot(behind.x, behind.y);
                if (len > 0 && Number.isFinite(len)) {
                    behind.x /= len;
                    behind.y /= len;
                } else {
                    behind.x = 0;
                    behind.y = 1;
                }
                const ap = frame.aperture;
                const push = Math.max(ap.w, ap.h, 1) * 2 + 100;
                srcX = ap.cx + behind.x * push;
                srcY = ap.cy + behind.y * push;
            }
            frame.clampToAperture(srcX, srcY, true, margin, clamped);
            if (!Number.isFinite(clamped.x) || !Number.isFinite(clamped.y)) continue;
            let cueX = clamped.x;
            let cueY = clamped.y;
            if (frame.mode === "monitor" && frame.aperture) {
                cueX = frame.aperture.cx + (cueX - frame.aperture.cx) * 0.5;
                cueY = frame.aperture.cy + (cueY - frame.aperture.cy) * 0.5;
            }
            const lost = !!entry.lost;
            const color = lost ? "warning" : "primary";
            draw.chevron(
                ctx,
                cueX,
                cueY,
                lay.dense ? 5 : 6.5,
                clamped.angleRad,
                lineOpt(color, 1.45, true),
            );
            const size = lay.dense ? 8 : 9;
            const cos = Math.cos(clamped.angleRad);
            const sin = Math.sin(clamped.angleRad);
            const tx = clamp(
                cueX - cos * 20,
                lay.cornerLeft + 12,
                lay.cornerRight - 12,
            );
            const ty = clamp(
                cueY - sin * 16,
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
        const hasDesignation = getDesignatedList(tracks).length > 0;
        let ry = y + pad + headerH + rowH * 0.5;
        for (let i = 0; i < rows; i++) {
            const track = list[i];
            const isDesignated =
                typeof tracks.isDesignated === "function"
                    ? tracks.isDesignated(track.id)
                    : track.id === designatedId;
            const color = isDesignated
                ? "primary"
                : hasDesignation
                  ? "muted"
                  : "secondary";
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
            getDesignatedList(tracks).length > 0,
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
            getDesignatedList(tracks).length > 0,
        render: renderOffscreenCue,
    });
})();
