(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.navLoaded) return;
    HMD.navLoaded = true;

    const L = HMD.layers;
    if (!L) {
        console.error("[HMD] nav.js requires layers.js to load first.");
        return;
    }

    const clamp = L.clamp;
    const finiteOr = L.finiteOr;
    const wrap180 = L.wrap180;
    const lineOpt = L.lineOpt;
    const textOpt = L.textOpt;
    const fillOpt = L.fillOpt;
    const getLayout = L.getLayout;
    const fitTextSize = L.fitTextSize;

    const DEG2RAD = Math.PI / 180;
    const MONITOR_AP_DROP = 50;
    const LINES = ["", "", "", "", ""];

    const NAV_BUGS =
        HMD.navBugs ||
        (HMD.navBugs = {
            headingBugDeg: NaN,
            speedBugKt: NaN,
            altitudeBugFt: NaN,
            active: false,
        });

    const point = { x: NaN, y: NaN, inFront: false, inCanvas: false, inAperture: false };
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

    function drawTriangle(draw, ctx, x, y, size, color, width, hollow) {
        const o = lineOpt(color, width, true);
        const topX = x;
        const topY = y - size;
        const rightX = x + size * 0.86;
        const rightY = y + size * 0.7;
        const leftX = x - size * 0.86;
        const leftY = y + size * 0.7;
        draw.line(ctx, leftX, leftY, topX, topY, o);
        draw.line(ctx, topX, topY, rightX, rightY, o);
        draw.line(ctx, rightX, rightY, leftX, leftY, o);
        if (!hollow) {
            draw.circle(ctx, x, y + size * 0.15, Math.max(1.2, size * 0.22), fillOpt(color));
        }
    }

    function pad2(n) {
        return n < 10 ? "0" + n : String(n);
    }

    function pad3(deg) {
        const v = Math.round(((deg % 360) + 360) % 360);
        return v < 10 ? "00" + v : v < 100 ? "0" + v : String(v);
    }

    function formatEte(min) {
        const total = Math.max(0, Math.round(min * 60));
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        if (h > 0) return h + ":" + pad2(m);
        return pad2(m) + ":" + pad2(s);
    }

    function formatEta(sec) {
        const total = ((Math.round(sec) % 86400) + 86400) % 86400;
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        return pad2(h) + ":" + pad2(m) + "Z";
    }

    function freqText(raw) {
        return raw > 0 ? (raw / 1000).toFixed(3) : "";
    }

    function updateNavBugs(snap, cfg) {
        NAV_BUGS.headingBugDeg = NaN;
        NAV_BUGS.speedBugKt = NaN;
        NAV_BUGS.altitudeBugFt = NaN;
        NAV_BUGS.active = false;
        if (!snap || !snap.meta || !snap.meta.valid) return;
        const nav = snap.nav;
        const ap = snap.autopilot;
        const showCdi = !cfg || cfg.showNavCdi !== false;
        const showAp = !cfg || cfg.showNavAutopilot !== false;
        if (showCdi) {
            if (nav && nav.valid && nav.hasCourse && Number.isFinite(nav.courseDeg)) {
                NAV_BUGS.headingBugDeg = nav.courseDeg;
            } else if (ap && ap.available && Number.isFinite(ap.courseDeg)) {
                NAV_BUGS.headingBugDeg = ap.courseDeg;
            }
        }
        if (showAp && ap && ap.available && ap.on) {
            NAV_BUGS.active = true;
            if (Number.isFinite(ap.speedIasKt)) NAV_BUGS.speedBugKt = ap.speedIasKt;
            if (Number.isFinite(ap.altitudeFt)) NAV_BUGS.altitudeBugFt = ap.altitudeFt;
        }
    }
    HMD.updateNavBugs = updateNavBugs;

     
    // nav.waypointCue
     
    function renderWaypointCue(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        if (!lay.fixedVisible) return;
        const fp = snap.flightPlan;
        const nav = snap.nav;

        let lat = NaN;
        let lon = NaN;
        let altM = 0;
        let ident = "";
        let valid = false;
        if (fp.activeValid) {
            lat = fp.activeLat;
            lon = fp.activeLon;
            altM = fp.activeAltM;
            ident = fp.activeIdent;
            valid = true;
        } else if (
            nav.valid &&
            nav.hasNavaid &&
            Number.isFinite(nav.lat) &&
            Number.isFinite(nav.lon)
        ) {
            lat = nav.lat;
            lon = nav.lon;
            altM = finiteOr(nav.elevationM, finiteOr(snap.attitude.lla[2], 0));
            ident = nav.ident;
            valid = true;
        }
        if (!valid) return;

        lla[0] = lat;
        lla[1] = lon;
        lla[2] = altM;
        frame.projectWorld(lla, point);
        const onScreen =
            point.inFront && Number.isFinite(point.x) && Number.isFinite(point.y);
        frame.clampToAperture(onScreen ? point.x : NaN, onScreen ? point.y : NaN, onScreen, 20, clamped);

        const size = lay.dense ? 4 : lay.compact ? 5 : 7;
        const textSize = lay.dense ? 8 : lay.compact ? 9 : 10;
        if (onScreen && !clamped.clamped) {
            drawTriangle(draw, ctx, clamped.x, clamped.y, size, "primary", 1.3, true);
            let dist = NaN;
            if (fp.activeValid && Number.isFinite(fp.distanceNm)) dist = fp.distanceNm;
            else if (nav.valid && Number.isFinite(nav.distanceNm)) dist = nav.distanceNm;
            const identText = ident || "WPT";
            const distText = Number.isFinite(dist) ? dist.toFixed(1) + " NM" : "";
            const distSize = lay.dense ? 7 : lay.compact ? 8 : 9;
            const labelHalf =
                Math.max(identText.length * textSize, distText.length * distSize) * 0.31;
            const cornerW = lay.cornerRight - lay.cornerLeft;
            const labelX =
                cornerW > labelHalf * 2 + 8
                    ? clamp(
                          clamped.x,
                          lay.cornerLeft + labelHalf + 2,
                          lay.cornerRight - labelHalf - 2,
                      )
                    : lay.cx;
            let identY = clamped.y + size + textSize * 0.9 + 4;
            const lastY = Number.isFinite(dist) ? identY + textSize + 2 : identY;
            const maxY = lay.cornerBottom - textSize * 0.5 - 2;
            if (lastY > maxY) identY -= lastY - maxY;
            draw.haloText(
                ctx,
                identText,
                labelX,
                identY,
                textOpt("primary", textSize, "center", "normal"),
            );
            if (Number.isFinite(dist)) {
                draw.haloText(
                    ctx,
                    distText,
                    labelX,
                    identY + textSize + 2,
                    textOpt("secondary", distSize, "center", "normal"),
                );
            }
            return;
        }

        drawTriangle(draw, ctx, clamped.x, clamped.y, size * 0.8, "primary", 1.2, true);
        draw.chevron(
            ctx,
            clamped.x,
            clamped.y,
            lay.compact ? 5.5 : 6.5,
            clamped.angleRad,
            lineOpt("primary", 1.4, true),
        );
        const bearing = fp.activeValid ? fp.bearingDeg : nav.bearingDeg;
        const heading = finiteOr(snap.attitude.heading360, 0);
        const delta = Number.isFinite(bearing) ? wrap180(bearing - heading) : NaN;
        let label = ident || "WPT";
        if (Number.isFinite(delta)) {
            label += " " + (delta >= 0 ? "R" : "L") + Math.abs(Math.round(delta)) + "°";
        }
        const cosA = Math.cos(clamped.angleRad);
        const sinA = Math.sin(clamped.angleRad);
        const align = cosA > 0.35 ? "right" : cosA < -0.35 ? "left" : "center";
        const labelW = label.length * textSize * 0.62;
        const cornerW = lay.cornerRight - lay.cornerLeft;
        const fits = cornerW > 8 && labelW <= cornerW - 8;
        let tx = clamped.x - cosA * 14;
        if (fits) {
            if (align === "left") tx = clamp(tx, lay.cornerLeft + 4, lay.cornerRight - 4 - labelW);
            else if (align === "right")
                tx = clamp(tx, lay.cornerLeft + 4 + labelW, lay.cornerRight - 4);
            else
                tx = clamp(
                    tx,
                    lay.cornerLeft + 4 + labelW / 2,
                    lay.cornerRight - 4 - labelW / 2,
                );
        } else {
            tx = lay.cx;
        }
        const ty =
            lay.cornerBottom - lay.cornerTop > textSize * 2
                ? clamp(
                      clamped.y - sinA * 14,
                      lay.cornerTop + textSize,
                      lay.cornerBottom - textSize,
                  )
                : lay.cy;
        draw.haloText(
            ctx,
            label,
            tx,
            ty,
            textOpt("primary", textSize, fits ? align : "center", "normal"),
        );
    }

     
    // nav.dataBlock
     
    function renderDataBlock(ctx, snap, tracks, frame, draw, cfg) {
        const lay = getLayout(frame, cfg, snap);
        if (!lay.fixedVisible) return;
        const nav = snap.nav;
        const fp = snap.flightPlan;

        let l1 = "";
        if (fp.activeValid) {
            l1 = "WPT " + (fp.activeIdent || "---") + (fp.activeType ? " " + fp.activeType : "");
        } else if (nav.valid && nav.hasNavaid) {
            l1 = "NAV " + (nav.ident || "---") + (nav.navaidType ? " " + nav.navaidType : "");
        } else {
            l1 = "NAV ---";
        }

        let bearing = NaN;
        let dist = NaN;
        if (fp.activeValid && Number.isFinite(fp.distanceNm)) {
            bearing = fp.bearingDeg;
            dist = fp.distanceNm;
        } else if (nav.valid) {
            bearing = nav.bearingDeg;
            dist = nav.distanceNm;
        }
        const src = nav.valid && nav.unitName ? nav.unitName : "---";
        let l2;
        if (lay.dense) {
            l2 = "";
            if (Number.isFinite(bearing)) l2 += "BRG " + pad3(bearing) + "°";
            if (Number.isFinite(dist)) l2 += (l2 ? " " : "") + dist.toFixed(1) + "NM";
            if (!l2) l2 = "SRC " + src;
        } else if (lay.compact) {
            l2 = "";
            if (Number.isFinite(bearing)) l2 += "BRG " + pad3(bearing) + "°";
            if (Number.isFinite(dist)) l2 += (l2 ? "  " : "") + dist.toFixed(1) + " NM";
            if (!l2) l2 = "SRC " + src;
        } else {
            l2 = "SRC " + src;
            if (Number.isFinite(bearing)) l2 += "  BRG " + pad3(bearing) + "°";
            if (Number.isFinite(dist)) l2 += "  " + dist.toFixed(1) + " NM";
        }

        let l3 = "";
        if (fp.eteValid && Number.isFinite(fp.eteMin)) {
            l3 = "ETE " + formatEte(fp.eteMin);
            if (Number.isFinite(fp.etaSeconds)) l3 += "  ETA " + formatEta(fp.etaSeconds);
        } else {
            l3 = "ETE ---";
        }

        let l4 = "";
        if (fp.nextValid) l4 = "NEXT " + (fp.nextIdent || "---");

        let l5 = "";
        const com = freqText(snap.radio.com1Raw);
        const navFreq = freqText(snap.radio.nav1Raw);
        const adf = snap.radio.adfRaw > 0 ? Math.round(snap.radio.adfRaw) + " kHz" : "";
        if (com) l5 += "COM1 " + com;
        if (navFreq) l5 += (l5 ? "  " : "") + "NAV1 " + navFreq;
        if (adf) l5 += (l5 ? "  " : "") + "ADF " + adf;

        LINES[0] = l1;
        LINES[1] = l2;
        LINES[2] = l3;
        LINES[3] = l4;
        LINES[4] = l5;
        const lineCount = lay.dense ? 2 : lay.compact ? 3 : 5;
        let count = 0;
        for (let i = 0; i < lineCount; i++) {
            if (LINES[i]) count++;
        }
        if (count === 0) return;

        const size = lay.dense ? 8 : lay.compact ? 9 : 11;
        const lineH = lay.dense ? 9 : lay.compact ? 11 : 14;
        const marginX = lay.dense ? 4 : lay.compact ? 6 : 10;
        const marginBottom = lay.dense ? 4 : lay.compact ? 6 : 8;
        const x = lay.cornerRight - marginX;
        const bottom = lay.cornerBottom - marginBottom;
        const color = nav.valid || fp.activeValid ? "primary" : "muted";
        let row = 0;
        for (let i = 0; i < lineCount; i++) {
            const text = LINES[i];
            if (!text) continue;
            const ty = bottom - (count - row - 0.5) * lineH;
            draw.haloText(
                ctx,
                text,
                x,
                ty,
                textOpt(row === 0 ? color : "secondary", size, "right", "normal"),
            );
            row++;
        }
    }

     
    // nav.cdiAndBugs
     
    function renderCdi(ctx, snap, tracks, frame, draw, cfg) {
        const nav = snap.nav;
        if (!nav || !nav.valid || !nav.hasCourse) return;
        if (nav.ils && cfg.showIlsScales !== false) return;
        const lay = getLayout(frame, cfg, snap);
        if (!lay.fixedVisible) return;
        const cx = lay.cx;
        const yMin = lay.top + 40;
        const yMax = lay.bottom - (lay.compact ? 44 : 68);
        let y = lay.cy + lay.visH * 0.22;
        if (yMax < yMin) y = lay.bottom - (lay.compact ? 16 : 20);
        else y = clamp(y, yMin, yMax);
        let halfW = lay.dense ? 32 : lay.compact ? 44 : Math.min(lay.visW * 0.18, 72);
        const maxHalf = Math.max(12, (lay.visW - 24) / 2);
        if (halfW > maxHalf) halfW = maxHalf;
        const fullScale = nav.ils ? 2.5 : 10;
        const textSize = lay.dense ? 8 : lay.compact ? 9 : 10;
        const valid = nav.inRange && Number.isFinite(nav.courseDeviationDeg);
        const color = valid ? "primary" : "muted";

        draw.line(ctx, cx - halfW, y, cx + halfW, y, lineOpt("secondary", 1.0, true));
        for (let i = -2; i <= 2; i++) {
            const tx = cx + (halfW / 2) * i;
            const tick = i === 0 ? 4 : 2.5;
            draw.line(ctx, tx, y - tick, tx, y + tick, lineOpt("secondary", 1.0, true));
        }
        const dev = finiteOr(nav.courseDeviationDeg, NaN);
        const needleX = cx + clamp(valid ? dev / fullScale : 0, -1, 1) * halfW;
        drawDiamond(
            draw,
            ctx,
            needleX,
            y,
            lay.compact ? 4.5 : 5.5,
            color,
            valid ? 1.5 : 1.0,
            true,
        );
        draw.haloText(
            ctx,
            "CDI " + (nav.unitName || "---") + (nav.ident ? " " + nav.ident : ""),
            cx - halfW,
            y - (lay.compact ? 12 : 14),
            textOpt("secondary", textSize, "left", "normal"),
        );
        draw.haloText(
            ctx,
            valid ? (nav.isTo ? "TO" : "FROM") : "NO SIG",
            cx + halfW,
            y - (lay.compact ? 12 : 14),
            textOpt(valid ? "primary" : "warning", textSize, "right", "normal"),
        );
    }

     
    // nav.wind
     
    function renderWind(ctx, snap, tracks, frame, draw, cfg) {
        const wind = snap.wind;
        if (!wind || !wind.valid) return;
        const lay = getLayout(frame, cfg, snap);
        if (!lay.fixedVisible) return;
        const textSize = lay.dense ? 8 : lay.compact ? 9 : 10;
        const radius = lay.dense ? 9 : lay.compact ? 11 : 14;
        const margin = lay.dense ? 4 : lay.compact ? 6 : 10;
        const x = lay.cornerRight - margin - radius;
        const y = lay.cornerTop + margin + radius + 2;
        draw.circle(ctx, x, y, radius, lineOpt("muted", 1.0, true));
        const speed = finiteOr(wind.speedKnt, 0);
        if (speed < 0.5) {
            draw.circle(ctx, x, y, 1.6, fillOpt("secondary"));
        } else {
            const heading = finiteOr(snap.attitude.heading360, 0);
            const rel =
                cfg.windMode === "true" ? wind.directionDeg : wind.directionDeg - heading;
            const angle = (rel - 90) * DEG2RAD;
            const len = radius - 3;
            const tipX = x + Math.cos(angle) * len;
            const tipY = y + Math.sin(angle) * len;
            draw.line(ctx, x, y, tipX, tipY, lineOpt("primary", 1.3, true));
            draw.chevron(ctx, tipX, tipY, 4.5, angle, lineOpt("primary", 1.3, true));
        }
        const label = lay.compact
            ? "W " + Math.round(speed) + "KT " + pad3(wind.directionDeg) + "°"
            : "WIND " + pad3(wind.directionDeg) + "° " + Math.round(speed) + " KT";
        const labelY = y + radius + 9;
        const labelSize = fitTextSize(
            label,
            lay.cornerRight - lay.cornerLeft - margin * 2,
            textSize,
        );
        if (labelSize > 0 && labelY + labelSize * 0.5 <= lay.cornerBottom) {
            draw.haloText(
                ctx,
                label,
                lay.cornerRight - margin,
                labelY,
                textOpt("secondary", labelSize, "right", "normal"),
            );
        }
    }

     
    // nav.autopilotFma
     
    function renderAutopilotFma(ctx, snap, tracks, frame, draw, cfg) {
        const ap = snap.autopilot;
        if (!ap || !ap.available) return;
        const lay = getLayout(frame, cfg, snap);
        if (!lay.fixedVisible) return;
        const size = lay.dense ? 8 : lay.compact ? 9 : 10;
        const on = !!ap.on;
        let lat = "---";
        if (on) {
            if (ap.mode === "NAV") lat = "NAV";
            else if (ap.mode === "NOR") lat = "ARM NAV";
            else if (ap.mode === "HDG") lat = "HDG";
            else lat = ap.mode || "HDG";
        }
        let speedText = "SPD ---";
        if (Number.isFinite(ap.speedRaw)) {
            if (ap.speedMode === "mach") speedText = "MACH " + ap.speedRaw.toFixed(2);
            else {
                const kt = Number.isFinite(ap.speedIasKt) ? ap.speedIasKt : ap.speedRaw;
                speedText = "SPD " + Math.round(kt);
            }
        }
        let altText = "ALT ---";
        if (ap.vnav) altText = "VNAV";
        else if (Number.isFinite(ap.altitudeFt)) altText = "ALT " + Math.round(ap.altitudeFt);

        const margin = lay.dense ? 4 : lay.compact ? 6 : 10;
        const monitorDrop = frame.mode === "monitor" ? MONITOR_AP_DROP : 0;
        const x = lay.cornerLeft + margin;
        const y = lay.cornerTop + margin + size / 2 + monitorDrop;
        const color = on ? "primary" : "secondary";
        const maxW = lay.cx - lay.headingHalf - x;
        if (lay.dense || lay.compact) {
            const shortLat = on && ap.mode === "NOR" ? "ARM" : lat;
            const text = on ? "AP " + shortLat : "AP OFF";
            const fitSize = Math.max(
                7,
                Math.min(size, Math.floor(maxW / (text.length * 0.62))),
            );
            draw.haloText(ctx, text, x, y, textOpt(color, fitSize, "left", "normal"));
            return;
        }
        const title = on ? "AP ON " + lat : "AP OFF";
        const titleSize = Math.max(
            8,
            Math.min(size, Math.floor(maxW / (title.length * 0.62))),
        );
        draw.haloText(ctx, title, x, y, textOpt(color, titleSize, "left", "normal"));
        const detail = speedText + "  " + altText;
        const detailSize = Math.max(
            8,
            Math.min(size, Math.floor(maxW / (detail.length * 0.62))),
        );
        draw.haloText(
            ctx,
            detail,
            x,
            y + Math.max(titleSize, detailSize) + 4,
            textOpt("secondary", detailSize, "left", "normal"),
        );
    }

    HMD.registerLayer({
        id: "nav.waypointCue",
        group: "nav",
        order: 210,
        minDeclutter: "MEDIUM",
        isVisible: (cfg) => cfg.showNavWaypoint !== false,
        render: renderWaypointCue,
    });
    HMD.registerLayer({
        id: "nav.dataBlock",
        group: "nav",
        order: 220,
        minDeclutter: "MEDIUM",
        isVisible: (cfg, snap) =>
            cfg.showNavDataBlock !== false &&
            ((snap.flightPlan && (snap.flightPlan.activeValid || snap.flightPlan.hasPlan)) ||
                (snap.nav && snap.nav.hasNavaid)),
        render: renderDataBlock,
    });
    HMD.registerLayer({
        id: "nav.cdiAndBugs",
        group: "nav",
        order: 230,
        minDeclutter: "MEDIUM",
        isVisible: (cfg) => cfg.showNavCdi !== false,
        render: renderCdi,
    });
    HMD.registerLayer({
        id: "nav.wind",
        group: "nav",
        order: 240,
        minDeclutter: "MEDIUM",
        isVisible: (cfg, snap, tracks, frame) =>
            cfg.showNavWind !== false && (!frame || frame.mode !== "monitor"),
        render: renderWind,
    });
    HMD.registerLayer({
        id: "nav.autopilotFma",
        group: "nav",
        order: 250,
        minDeclutter: "MEDIUM",
        isVisible: (cfg, snap) =>
            cfg.showNavAutopilot !== false && !!(snap.caps && snap.caps.hasAutopilot),
        render: renderAutopilotFma,
    });

    HMD.navLayersReady = true;
})();
