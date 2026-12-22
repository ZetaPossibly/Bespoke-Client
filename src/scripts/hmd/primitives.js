(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.primitivesLoaded) return;
    HMD.primitivesLoaded = true;

    const PALETTE_DEFS = {
        phosphorGreen: {
            primary: "#35ff78",
            secondary: "#d8ffe6",
            muted: "#8fd9a7",
            warning: "#ffd24a",
            caution: "#ffd24a",
            danger: "#ff4d4d",
            info: "#7fe8ff",
        },
        crispWhite: {
            primary: "#f4f8ff",
            secondary: "#cdd8e6",
            muted: "#93a3b5",
            warning: "#ffc857",
            caution: "#ffc857",
            danger: "#ff5a5a",
            info: "#8fe3ff",
        },
        civilHighContrast: {
            primary: "#00e5ff",
            secondary: "#ffffff",
            muted: "#9bb4c4",
            warning: "#ffb000",
            caution: "#ffb000",
            danger: "#ff3b3b",
            info: "#7fe3ff",
        },
        nightAmber: {
            primary: "#ffb000",
            secondary: "#ffd58a",
            muted: "#b8863a",
            warning: "#ffcf4a",
            caution: "#ffcf4a",
            danger: "#ff6a3c",
            info: "#ffd58a",
        },
    };

    const PALETTE_OPTIONS = {
        "Phosphor Green": "phosphorGreen",
        "Crisp White": "crispWhite",
        "Civil High Contrast": "civilHighContrast",
        "Night Amber": "nightAmber",
    };

    const COLOR_KEYS = [
        "primary",
        "secondary",
        "muted",
        "warning",
        "caution",
        "danger",
        "info",
    ];

    const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
    const POW10 = [1, 10, 100, 1000, 10000, 100000, 1000000];
    const HEADING_LABELS = [];
    for (let i = 0; i < 72; i++) {
        const deg = i * 5;
        if (deg % 10 === 0) {
            const tens = Math.round(deg / 10) % 36;
            HEADING_LABELS.push(tens < 10 ? "0" + tens : String(tens));
        } else {
            HEADING_LABELS.push(String(deg));
        }
    }

    const FONT_CACHE = Object.create(null);
    function fontFor(size, weight) {
        const s = Math.max(8, Math.min(32, Math.round(Number.isFinite(size) ? size : 12)));
        const w = weight === "normal" ? "normal" : "bold";
        const key = w + ":" + s;
        let font = FONT_CACHE[key];
        if (!font) {
            font = w + " " + s + "px ui-monospace, Menlo, Consolas, monospace";
            FONT_CACHE[key] = font;
        }
        return font;
    }

    const PALETTE_RGB = Object.create(null);
    for (const id of Object.keys(PALETTE_DEFS)) {
        const def = PALETTE_DEFS[id];
        const rgb = {};
        for (const key of COLOR_KEYS) rgb[key] = hexToRgb(def[key]);
        PALETTE_RGB[id] = rgb;
    }

    function hexToRgb(hex) {
        const text = String(hex).replace("#", "");
        return [
            parseInt(text.slice(0, 2), 16),
            parseInt(text.slice(2, 4), 16),
            parseInt(text.slice(4, 6), 16),
        ];
    }

    function clamp(v, lo, hi) {
        return v < lo ? lo : v > hi ? hi : v;
    }

    function finiteOr(v, fallback) {
        return typeof v === "number" && Number.isFinite(v) ? v : fallback;
    }

    const OPT_LINE_DEFAULT = { color: "primary", width: 1.2, halo: true };
    const OPT_PANEL_PLAIN = { border: false };
    const OPT_TICK_LEFT = { size: 9, weight: "normal", align: "right", color: "primary" };
    const OPT_TICK_RIGHT = { size: 9, weight: "normal", align: "left", color: "primary" };
    const OPT_TICK_CENTER = { size: 9, weight: "normal", align: "center", color: "primary" };
    const OPT_TICK_HDG = { size: 9, weight: "normal", align: "center", color: "primary" };
    const OPT_TICK_HDG_SMALL = { size: 8, weight: "normal", align: "center", color: "primary" };
    const OPT_DIGIT_DEFAULT = { digits: 3, size: 14, align: "center", color: "primary" };
    const OPT_DIAMOND = { color: "primary", width: 1.1, halo: true };

    const BOX_BORDER_OPTS = Object.create(null);
    function boxBorderOpt(color) {
        let o = BOX_BORDER_OPTS[color];
        if (!o) {
            o = { border: true, color: color, width: 1.25 };
            BOX_BORDER_OPTS[color] = o;
        }
        return o;
    }

    const READOUT_OPTS = Object.create(null);
    function readoutOpt(digits, size, color, blankLeading) {
        let bySize = READOUT_OPTS[digits];
        if (!bySize) bySize = READOUT_OPTS[digits] = Object.create(null);
        let byColor = bySize[size];
        if (!byColor) byColor = bySize[size] = Object.create(null);
        const flag = blankLeading ? 1 : 0;
        let o = byColor[flag];
        if (!o) {
            o = {
                digits: digits,
                size: size,
                align: "center",
                color: color,
                blankLeading: !!blankLeading,
            };
            byColor[flag] = o;
        }
        return o;
    }

    class DrawEngine {
        constructor() {
            this.style = {
                primary: "#35ff78",
                secondary: "#d8ffe6",
                muted: "#8fd9a7",
                warning: "#ffd24a",
                caution: "#ffd24a",
                danger: "#ff4d4d",
                info: "#7fe8ff",
                halo: "rgba(0,0,0,0.55)",
                panel: "rgba(0,8,10,0.42)",
                brightness: 100,
                opacity: 50,
                night: false,
            };
            this._key = "";
            this._dashCache = new Map();
        }

        update(cfg, snap) {
            const paletteId =
                cfg && typeof cfg.palette === "string" && PALETTE_DEFS[cfg.palette]
                    ? cfg.palette
                    : "phosphorGreen";
            const brightness = clamp(finiteOr(cfg && cfg.brightness, 100), 50, 150);
            const opacity = clamp(finiteOr(cfg && cfg.opacity, 50), 10, 100);
            const mode = cfg && cfg.dayNight;
            const night =
                mode === "night" ||
                (mode === "auto" &&
                    !!(snap && snap.env && snap.env.lightingValid && snap.env.night));
            const key = paletteId + "|" + brightness + "|" + opacity + "|" + (night ? "n" : "d");
            if (key === this._key) return this.style;
            this._key = key;
            const rgbTable = PALETTE_RGB[paletteId];
            const factor = (brightness / 100) * (night ? 0.78 : 1);
            const alpha = opacity / 100;
            const st = this.style;
            for (let i = 0; i < COLOR_KEYS.length; i++) {
                const name = COLOR_KEYS[i];
                const rgb = rgbTable[name];
                st[name] =
                    "rgba(" +
                    Math.round(clamp(rgb[0] * factor, 0, 255)) +
                    "," +
                    Math.round(clamp(rgb[1] * factor, 0, 255)) +
                    "," +
                    Math.round(clamp(rgb[2] * factor, 0, 255)) +
                    "," +
                    alpha.toFixed(3) +
                    ")";
            }
            const haloAlpha = clamp((night ? 0.5 : 0.34) * Math.min(1, alpha + 0.1), 0, 1);
            st.halo = "rgba(0,0,0," + haloAlpha.toFixed(3) + ")";
            const panelAlpha = clamp((night ? 0.5 : 0.32) * alpha + 0.04, 0, 0.8);
            st.panel = "rgba(0,8,10," + panelAlpha.toFixed(3) + ")";
            st.brightness = brightness;
            st.opacity = opacity;
            st.night = night;
            return st;
        }

        _colorKey(opt, fallback) {
            return opt && typeof opt.color === "string" && this.style[opt.color] !== undefined
                ? opt.color
                : fallback;
        }

        _dash(dash, gap) {
            const d = Math.max(0.5, finiteOr(dash, 4));
            const g = Math.max(0.5, finiteOr(gap, 4));
            const key = d + ":" + g;
            let arr = this._dashCache.get(key);
            if (!arr) {
                arr = [d, g];
                this._dashCache.set(key, arr);
            }
            return arr;
        }

        _strokeLine(ctx, colorKey, width, x1, y1, x2, y2, halo, alpha) {
            const st = this.style;
            width = Math.max(0.5, finiteOr(width, 1.5));
            ctx.save();
            ctx.lineCap = "butt";
            ctx.lineJoin = "round";
            if (alpha !== undefined && alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            if (halo !== false) {
                ctx.strokeStyle = st.halo;
                ctx.lineWidth = width + 1.3;
                ctx.stroke();
            }
            ctx.strokeStyle = st[colorKey] || st.primary;
            ctx.lineWidth = width;
            ctx.stroke();
            ctx.restore();
        }

        _strokePath(ctx, colorKey, width, halo, alpha) {
            const st = this.style;
            width = Math.max(0.5, finiteOr(width, 1.5));
            if (halo !== false) {
                ctx.strokeStyle = st.halo;
                ctx.lineWidth = width + 1.3;
                ctx.stroke();
            }
            ctx.strokeStyle = st[colorKey] || st.primary;
            ctx.lineWidth = width;
            ctx.stroke();
        }

        line(ctx, x1, y1, x2, y2, opt) {
            if (
                !Number.isFinite(x1) ||
                !Number.isFinite(y1) ||
                !Number.isFinite(x2) ||
                !Number.isFinite(y2)
            ) {
                return;
            }
            const o = opt || OPT_LINE_DEFAULT;
            const width = finiteOr(o.width, 1.5);
            const colorKey = this._colorKey(o, "primary");
            this._strokeLine(
                ctx,
                colorKey,
                width,
                x1,
                y1,
                x2,
                y2,
                o.halo !== false,
                finiteOr(o.alpha, 1),
            );
        }

        polyline(ctx, points, opt) {
            if (!points || points.length < 2) return;
            const o = opt || OPT_LINE_DEFAULT;
            const width = finiteOr(o.width, 1.5);
            const colorKey = this._colorKey(o, "primary");
            const halo = o.halo !== false;
            const closed = !!o.closed;
            const alpha = finiteOr(o.alpha, 1);
            ctx.save();
            ctx.lineCap = "butt";
            ctx.lineJoin = "round";
            if (alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
            const passes = halo ? 2 : 1;
            for (let pass = 0; pass < passes; pass++) {
                ctx.beginPath();
                for (let i = 0; i < points.length; i++) {
                    const p = points[i];
                    const x = p && p.x !== undefined ? p.x : p && p[0];
                    const y = p && p.y !== undefined ? p.y : p && p[1];
                    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
                    if (i === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                if (closed) ctx.closePath();
                if (halo && pass === 0) {
                    ctx.strokeStyle = this.style.halo;
                    ctx.lineWidth = width + 1.3;
                    ctx.stroke();
                } else {
                    ctx.strokeStyle = this.style[colorKey] || this.style.primary;
                    ctx.lineWidth = width;
                    ctx.stroke();
                }
            }
            ctx.restore();
        }

        dashedLine(ctx, x1, y1, x2, y2, dash, gap, opt) {
            if (
                !Number.isFinite(x1) ||
                !Number.isFinite(y1) ||
                !Number.isFinite(x2) ||
                !Number.isFinite(y2)
            ) {
                return;
            }
            const o = opt || OPT_LINE_DEFAULT;
            const width = finiteOr(o.width, 1.3);
            const colorKey = this._colorKey(o, "primary");
            const halo = o.halo !== false;
            const alpha = finiteOr(o.alpha, 1);
            const dashArray = this._dash(dash, gap);
            ctx.save();
            ctx.lineCap = "butt";
            ctx.lineJoin = "round";
            if (alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            if (halo) {
                ctx.setLineDash(dashArray);
                ctx.strokeStyle = this.style.halo;
                ctx.lineWidth = width + 1.3;
                ctx.stroke();
            }
            ctx.setLineDash(dashArray);
            ctx.strokeStyle = this.style[colorKey] || this.style.primary;
            ctx.lineWidth = width;
            ctx.stroke();
            ctx.restore();
        }

        arc(ctx, cx, cy, radius, startRad, endRad, opt) {
            if (
                !Number.isFinite(cx) ||
                !Number.isFinite(cy) ||
                !Number.isFinite(radius) ||
                radius <= 0
            ) {
                return;
            }
            const o = opt || OPT_LINE_DEFAULT;
            const width = finiteOr(o.width, 1.4);
            const colorKey = this._colorKey(o, "primary");
            const halo = o.halo !== false;
            const alpha = finiteOr(o.alpha, 1);
            ctx.save();
            ctx.lineCap = "butt";
            ctx.lineJoin = "round";
            if (alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, startRad, endRad, false);
            this._strokePath(ctx, colorKey, width, halo, 1);
            ctx.restore();
        }

        circle(ctx, cx, cy, radius, opt) {
            if (
                !Number.isFinite(cx) ||
                !Number.isFinite(cy) ||
                !Number.isFinite(radius) ||
                radius <= 0
            ) {
                return;
            }
            const o = opt || OPT_LINE_DEFAULT;
            const width = finiteOr(o.width, 1.4);
            const colorKey = this._colorKey(o, "primary");
            const halo = o.halo !== false;
            const alpha = finiteOr(o.alpha, 1);
            ctx.save();
            ctx.lineCap = "butt";
            ctx.lineJoin = "round";
            if (alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2, false);
            if (halo) {
                ctx.strokeStyle = this.style.halo;
                ctx.lineWidth = width + 1.3;
                ctx.stroke();
            }
            if (o.fill) {
                ctx.fillStyle = this.style[colorKey] || this.style.primary;
                ctx.fill();
            } else {
                ctx.strokeStyle = this.style[colorKey] || this.style.primary;
                ctx.lineWidth = width;
                ctx.stroke();
            }
            ctx.restore();
        }

        chevron(ctx, cx, cy, size, angleRad, opt) {
            if (
                !Number.isFinite(cx) ||
                !Number.isFinite(cy) ||
                !Number.isFinite(size) ||
                !Number.isFinite(angleRad)
            ) {
                return;
            }
            const o = opt || OPT_LINE_DEFAULT;
            const width = finiteOr(o.width, 1.4);
            const colorKey = this._colorKey(o, "primary");
            const halo = o.halo !== false;
            const alpha = finiteOr(o.alpha, 1);
            const tipX = cx + Math.cos(angleRad) * size;
            const tipY = cy + Math.sin(angleRad) * size;
            const backX = cx - Math.cos(angleRad) * size * 0.25;
            const backY = cy - Math.sin(angleRad) * size * 0.25;
            const perpX = -Math.sin(angleRad) * size * 0.68;
            const perpY = Math.cos(angleRad) * size * 0.68;
            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            if (alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
            ctx.beginPath();
            ctx.moveTo(backX + perpX, backY + perpY);
            ctx.lineTo(tipX, tipY);
            ctx.lineTo(backX - perpX, backY - perpY);
            this._strokePath(ctx, colorKey, width, halo, 1);
            ctx.restore();
        }

        cornerBox(ctx, x, y, w, h, cornerLen, opt) {
            if (
                !Number.isFinite(x) ||
                !Number.isFinite(y) ||
                !Number.isFinite(w) ||
                !Number.isFinite(h) ||
                w <= 0 ||
                h <= 0
            ) {
                return;
            }
            const o = opt || OPT_LINE_DEFAULT;
            const width = finiteOr(o.width, 1.4);
            const colorKey = this._colorKey(o, "primary");
            const halo = o.halo !== false;
            const alpha = finiteOr(o.alpha, 1);
            const c = Math.max(2, Math.min(finiteOr(cornerLen, 8), w / 2, h / 2));
            ctx.save();
            ctx.lineCap = "butt";
            ctx.lineJoin = "miter";
            if (alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
            ctx.beginPath();
            ctx.moveTo(x, y + c);
            ctx.lineTo(x, y);
            ctx.lineTo(x + c, y);
            ctx.moveTo(x + w - c, y);
            ctx.lineTo(x + w, y);
            ctx.lineTo(x + w, y + c);
            ctx.moveTo(x + w, y + h - c);
            ctx.lineTo(x + w, y + h);
            ctx.lineTo(x + w - c, y + h);
            ctx.moveTo(x + c, y + h);
            ctx.lineTo(x, y + h);
            ctx.lineTo(x, y + h - c);
            this._strokePath(ctx, colorKey, width, halo, 1);
            ctx.restore();
        }

        panel(ctx, x, y, w, h, opt) {
            if (
                !Number.isFinite(x) ||
                !Number.isFinite(y) ||
                !Number.isFinite(w) ||
                !Number.isFinite(h) ||
                w <= 0 ||
                h <= 0
            ) {
                return;
            }
            const o = opt || OPT_PANEL_PLAIN;
            ctx.save();
            if (o.fill === true) {
                ctx.fillStyle = this.style.panel;
                ctx.fillRect(x, y, w, h);
            }
            if (o.border) {
                const width = finiteOr(o.width, 1.4);
                const colorKey = this._colorKey(o, "primary");
                const halo = o.halo !== false;
                ctx.lineWidth = width;
                ctx.beginPath();
                ctx.rect(x, y, w, h);
                this._strokePath(ctx, colorKey, width, halo, 1);
            }
            ctx.restore();
        }

        haloText(ctx, text, x, y, opt) {
            if (text === undefined || text === null || !Number.isFinite(x) || !Number.isFinite(y)) {
                return;
            }
            const o = opt || OPT_DIGIT_DEFAULT;
            const size = finiteOr(o.size, 12);
            const weight = o.weight || "normal";
            const align = o.align || "left";
            const baseline = o.baseline || "middle";
            const colorKey = this._colorKey(o, "primary");
            const halo = o.halo !== false;
            const alpha = finiteOr(o.alpha, 1);
            const txt = String(text);
            const st = this.style;
            ctx.save();
            ctx.font = fontFor(size, weight);
            ctx.textAlign = align;
            ctx.textBaseline = baseline;
            ctx.lineJoin = "round";
            ctx.miterLimit = 2;
            if (alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
            if (halo) {
                ctx.strokeStyle = st.halo;
                ctx.lineWidth = Math.max(1.4, finiteOr(o.width, 1) + size * 0.08);
                ctx.strokeText(txt, x, y);
            }
            ctx.fillStyle = st[colorKey] || st.primary;
            ctx.fillText(txt, x, y);
            ctx.restore();
        }

        rollingDigits(ctx, value, x, y, opt) {
            if (!Number.isFinite(x) || !Number.isFinite(y)) return;
            const o = opt || OPT_DIGIT_DEFAULT;
            const digits = Math.max(1, Math.min(7, Math.round(finiteOr(o.digits, 3))));
            const size = finiteOr(o.size, 14);
            const align = o.align || "center";
            const colorKey = this._colorKey(o, "primary");
            const alpha = finiteOr(o.alpha, 1);
            const halo = o.halo !== false;
            const blankLeading = !!o.blankLeading;
            const num = Number.isFinite(value) ? value : 0;
            const abs = Math.abs(num);
            const advance = size * 0.62;
            const totalW = advance * digits;
            const xLeft = align === "center" ? x - totalW / 2 : align === "right" ? x - totalW : x;
            const cellH = size * 1.14;
            const st = this.style;
            let startPlace = digits - 1;
            if (blankLeading) {
                startPlace = 0;
                for (let p = digits - 1; p >= 1; p--) {
                    const mod = POW10[p];
                    if (Math.floor(abs / mod) % 10 !== 0) {
                        startPlace = p;
                        break;
                    }
                }
            }
            ctx.save();
            ctx.font = fontFor(size, "normal");
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.lineJoin = "round";
            ctx.miterLimit = 2;
            if (alpha !== 1) ctx.globalAlpha = ctx.globalAlpha * alpha;
            for (let p = startPlace; p >= 0; p--) {
                const mod = POW10[p];
                const digit = Math.floor(abs / mod) % 10;
                let frac = (abs % mod) - (mod - 1);
                frac = frac < 0 ? 0 : frac > 1 ? 1 : frac;
                const centerX = xLeft + (digits - p - 0.5) * advance;
                const cellX = centerX - advance * 0.5;
                ctx.save();
                ctx.beginPath();
                ctx.rect(cellX, y - cellH * 0.5, advance, cellH);
                ctx.clip();
                const curY = y - frac * cellH;
                this._textRaw(ctx, DIGITS[digit], centerX, curY, size, colorKey, halo);
                if (frac > 0.001) {
                    const next = (digit + 1) % 10;
                    this._textRaw(ctx, DIGITS[next], centerX, curY + cellH, size, colorKey, halo);
                }
                ctx.restore();
            }
            ctx.restore();
        }

        _textRaw(ctx, text, x, y, size, colorKey, halo) {
            const st = this.style;
            if (halo) {
                ctx.strokeStyle = st.halo;
                ctx.lineWidth = Math.max(1.6, size * 0.14);
                ctx.strokeText(text, x, y);
            }
            ctx.fillStyle = st[colorKey] || st.primary;
            ctx.fillText(text, x, y);
        }

        verticalTape(ctx, spec) {
            if (!spec) return;
            const spineX = finiteOr(spec.spineX, 0);
            const centerY = finiteOr(spec.centerY, 0);
            const halfHeight = Math.max(0, finiteOr(spec.halfHeight, 0));
            const value = finiteOr(spec.value, 0);
            const pxPerUnit = finiteOr(spec.pxPerUnit, 1);
            const minorStep = Math.max(0.0001, finiteOr(spec.minorStep, 1));
            const majorStep = Math.max(minorStep, finiteOr(spec.majorStep, minorStep * 2));
            const labelStep = Math.max(majorStep, finiteOr(spec.labelStep, majorStep));
            const tickSide = finiteOr(spec.tickSide, -1) < 0 ? -1 : 1;
            const minValue = finiteOr(spec.minValue, -Infinity);
            const maxValue = finiteOr(spec.maxValue, Infinity);
            const compact = !!spec.compact;
            const tickColor = spec.tickColor || "primary";
            if (halfHeight <= 0 || !Number.isFinite(pxPerUnit) || pxPerUnit === 0) return;
            if (pxPerUnit < 0) return;
            const range = halfHeight / pxPerUnit;
            const startIdx = Math.floor((value - range) / minorStep);
            const endIdx = Math.ceil((value + range) / minorStep);
            const maxTicks = 160;
            ctx.save();
            ctx.beginPath();
            ctx.rect(-200000, centerY - halfHeight, 400000, halfHeight * 2);
            ctx.clip();
            const labelOpt = tickSide < 0 ? OPT_TICK_LEFT : OPT_TICK_RIGHT;
            const count = Math.min(maxTicks, endIdx - startIdx + 1);
            for (let i = 0; i < count; i++) {
                const tickValue = (startIdx + i) * minorStep;
                if (tickValue < minValue || tickValue > maxValue) continue;
                const y = centerY - (tickValue - value) * pxPerUnit;
                if (y < centerY - halfHeight - 0.5 || y > centerY + halfHeight + 0.5) continue;
                const majorRatio = tickValue / majorStep;
                const isMajor = Math.abs(majorRatio - Math.round(majorRatio)) < 1e-6;
                const len = isMajor ? (compact ? 5 : 7) : compact ? 3 : 4;
                this._strokeLine(
                    ctx,
                    tickColor,
                    isMajor ? 1.15 : 0.95,
                    spineX,
                    y,
                    spineX + tickSide * len,
                    y,
                    true,
                    1,
                );
                if (isMajor) {
                    const labelRatio = tickValue / labelStep;
                    if (Math.abs(labelRatio - Math.round(labelRatio)) < 1e-6) {
                        const rounded = Math.round(tickValue);
                        if (!spec.hideZeroLabel || rounded !== 0) {
                            const tx = spineX + tickSide * (len + 4);
                            this.haloText(ctx, String(rounded), tx, y, labelOpt);
                        }
                    }
                }
            }
            ctx.restore();

            const spineColor = spec.color || "primary";
            this._strokeLine(
                ctx,
                spineColor,
                compact ? 0.95 : 1.05,
                spineX,
                centerY - halfHeight,
                spineX,
                centerY + halfHeight,
                true,
                1,
            );

            const boxDir = -tickSide;
            const boxW = finiteOr(spec.boxWidth, compact ? 52 : 62);
            const boxH = finiteOr(spec.boxHeight, compact ? 22 : 26);
            const boxEdge = spineX + boxDir * (compact ? 4 : 5);
            const boxX = boxDir > 0 ? boxEdge : boxEdge - boxW;
            const boxY = centerY - boxH / 2;
            this.panel(ctx, boxX, boxY, boxW, boxH, boxBorderOpt(spineColor));
            const digitSize = finiteOr(spec.digitSize, compact ? 11 : 13);
            const readout = readoutOpt(
                finiteOr(spec.digits, 3),
                digitSize,
                spineColor,
                !!spec.blankLeading,
            );
            this.rollingDigits(ctx, value, boxX + boxW / 2, centerY, readout);

            // Open pointer on the readout box, facing inward toward the aircraft.
            const ptrLen = compact ? 4 : 5;
            const ptrHalf = compact ? 3.5 : 4.5;
            const ptrBaseX = boxDir > 0 ? boxX + boxW - 1 : boxX + 1;
            const ptrTipX = boxDir > 0 ? boxX + boxW + ptrLen : boxX - ptrLen;
            this._strokeLine(ctx, spineColor, 1.2, ptrBaseX, centerY - ptrHalf, ptrTipX, centerY, true, 1);
            this._strokeLine(ctx, spineColor, 1.2, ptrTipX, centerY, ptrBaseX, centerY + ptrHalf, true, 1);

            const bugValue = finiteOr(spec.bugValue, NaN);
            const bugColor = spec.bugColor || "primary";
            if (Number.isFinite(bugValue)) {
                let bugDelta = (bugValue - value) * pxPerUnit;
                bugDelta = clamp(bugDelta, -halfHeight, halfHeight);
                const bugY = centerY - bugDelta;
                this._strokeLine(ctx, bugColor, 1.4, spineX - 6, bugY, spineX + 6, bugY, true, 1);
                this.chevron(
                    ctx,
                    spineX + tickSide * 11,
                    bugY,
                    compact ? 3.6 : 4.2,
                    tickSide < 0 ? 0 : Math.PI,
                    bugOpt(bugColor),
                );
            }
        }

        horizontalTape(ctx, spec) {
            if (!spec) return;
            const cx = finiteOr(spec.centerX, 0);
            const y = finiteOr(spec.y, 0);
            const halfWidth = Math.max(0, finiteOr(spec.halfWidth, 0));
            const value = finiteOr(spec.value, 0);
            const pxPerDeg = finiteOr(spec.pxPerDeg, 1);
            const minorStep = Math.max(0.5, finiteOr(spec.minorStep, 5));
            const majorStep = Math.max(minorStep, finiteOr(spec.majorStep, 10));
            const labelStep = Math.max(majorStep, finiteOr(spec.labelStep, majorStep));
            const compact = !!spec.compact;
            if (halfWidth <= 0 || !Number.isFinite(pxPerDeg) || pxPerDeg <= 0) return;
            const span = halfWidth / pxPerDeg + minorStep;
            const startIdx = Math.floor((value - span) / minorStep);
            const endIdx = Math.ceil((value + span) / minorStep);
            const count = Math.min(160, endIdx - startIdx + 1);
            const baseColor = spec.color || "primary";
            const readoutY = finiteOr(spec.readoutY, y + (compact ? 12 : 14));
            const boxW = finiteOr(spec.readoutW, compact ? 50 : 56);
            const boxH = finiteOr(spec.readoutH, compact ? 20 : 22);
            const boxX = cx - boxW / 2;
            const boxY = readoutY - boxH / 2;
            const labelOpt = compact ? OPT_TICK_HDG_SMALL : OPT_TICK_HDG;
            const labelClear = boxW / 2 + (compact ? 7 : 11);

            ctx.save();
            ctx.beginPath();
            ctx.rect(cx - halfWidth, y - 10, halfWidth * 2, boxH + 34);
            ctx.clip();
            for (let i = 0; i < count; i++) {
                const deg = (startIdx + i) * minorStep;
                const delta = ((deg - value + 540) % 360) - 180;
                const x = cx + delta * pxPerDeg;
                if (x < cx - halfWidth || x > cx + halfWidth) continue;
                if (Math.abs(x - cx) < boxW / 2 + 1) continue;
                const majorRatio = deg / majorStep;
                const isMajor = Math.abs(majorRatio - Math.round(majorRatio)) < 1e-6;
                const len = isMajor ? (compact ? 6 : 7) : compact ? 3 : 4;
                this._strokeLine(
                    ctx,
                    baseColor,
                    isMajor ? 1.15 : 0.95,
                    x,
                    y,
                    x,
                    y + len,
                    true,
                    1,
                );
                if (isMajor) {
                    const labelRatio = deg / labelStep;
                    if (Math.abs(labelRatio - Math.round(labelRatio)) < 1e-6) {
                        if (Math.abs(x - cx) >= labelClear) {
                            const norm = ((Math.round(deg) % 360) + 360) % 360;
                            const idx5 = Math.round(norm / 5) % 72;
                            const label = HEADING_LABELS[idx5] || String(norm);
                            this.haloText(ctx, label, x, readoutY, labelOpt);
                        }
                    }
                }
            }
            ctx.restore();

            // Short center lubber tick above the heading box.
            this._strokeLine(ctx, baseColor, 1.1, cx, y - 6, cx, y - 1, true, 1);
            this.panel(ctx, boxX, boxY, boxW, boxH, boxBorderOpt(baseColor));
            const readout = readoutOpt(
                finiteOr(spec.digits, 3),
                finiteOr(spec.digitSize, compact ? 11 : 13),
                baseColor,
                false,
            );
            this.rollingDigits(ctx, value, cx, readoutY, readout);

            const tight = Math.max(4, Math.min(halfWidth - 4, halfWidth));
            const groundTrack = finiteOr(spec.groundTrack, NaN);
            if (Number.isFinite(groundTrack)) {
                const delta = ((groundTrack - value + 540) % 360) - 180;
                const x = cx + delta * pxPerDeg;
                if (x >= cx - tight && x <= cx + tight) {
                    const s = compact ? 2.8 : 3.5;
                    const dy = y - 2.5;
                    const o = OPT_DIAMOND;
                    this._strokeLine(ctx, baseColor, o.width, x, dy - s, x + s, dy, true, 1);
                    this._strokeLine(ctx, baseColor, o.width, x + s, dy, x, dy + s, true, 1);
                    this._strokeLine(ctx, baseColor, o.width, x, dy + s, x - s, dy, true, 1);
                    this._strokeLine(ctx, baseColor, o.width, x - s, dy, x, dy - s, true, 1);
                }
            }
        }

        clipAperture(ctx, ap) {
            if (!ap || !(ap.w > 0) || !(ap.h > 0)) {
                ctx.beginPath();
                ctx.rect(0, 0, 0, 0);
                ctx.clip();
                return;
            }
            ctx.beginPath();
            if (ap.shape === "circle") {
                ctx.arc(ap.cx, ap.cy, Math.min(ap.radiusX, ap.radiusY), 0, Math.PI * 2, false);
            } else if (ap.shape === "roundRect") {
                const x = ap.x;
                const y = ap.y;
                const w = ap.w;
                const h = ap.h;
                const r = Math.max(0, Math.min(finiteOr(ap.cornerRadius, Math.min(w, h) * 0.18), w / 2, h / 2));
                ctx.moveTo(x + r, y);
                ctx.lineTo(x + w - r, y);
                ctx.arcTo(x + w, y, x + w, y + r, r);
                ctx.lineTo(x + w, y + h - r);
                ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
                ctx.lineTo(x + r, y + h);
                ctx.arcTo(x, y + h, x, y + h - r, r);
                ctx.lineTo(x, y + r);
                ctx.arcTo(x, y, x + r, y, r);
                ctx.closePath();
            } else {
                ctx.rect(ap.x, ap.y, ap.w, ap.h);
            }
            ctx.clip();
        }
    }

    const BUG_OPTS = Object.create(null);
    function bugOpt(color) {
        let o = BUG_OPTS[color];
        if (!o) {
            o = { color: color, width: 1.6, halo: true };
            BUG_OPTS[color] = o;
        }
        return o;
    }

    const LINE_OPTS = Object.create(null);
    function lineOpt(color, width) {
        const key = color + ":" + width;
        let o = LINE_OPTS[key];
        if (!o) {
            o = { color: color, width: width, halo: true };
            LINE_OPTS[key] = o;
        }
        return o;
    }

    function createDraw() {
        return new DrawEngine();
    }

    HMD.primitives = {
        PALETTES: PALETTE_DEFS,
        getPaletteOptions: () => Object.assign({}, PALETTE_OPTIONS),
        createDraw: createDraw,
    };
    HMD.createDraw = createDraw;
})();
