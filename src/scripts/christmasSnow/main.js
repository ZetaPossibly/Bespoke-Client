/**
 * Christmas Snow ❄
 * ----------------
 * Festive snowfall rendered inside the background layer of each allowed UI
 * panel. Every panel gets its own snow canvas as the first child with
 * `z-index:-1` inside an isolated stacking context, so the snow paints above
 * the panel's background but below all of its text and controls. Every
 * canvas has `pointer-events:none`, so controls stay clickable.
 *
 * Snow is drawn in the Bespoke menu, GeoFS preferences, left panel, bottom
 * bar, lists, map viewport and user dialog. It never falls over the top bar
 * or the chat menu: those panels are excluded and cut out of every snow
 * layer. An optional "hide from nav" checkbox also keeps snow out of the
 * map / navigation panel.
 *
 * The module and its BUIM section exist in December only. Outside December
 * nothing is created; if the page stays open across the month change, the
 * canvases and the section are removed.
 *
 * Settings live in the BUIM section "🎅 Ho Ho Ho!" and are stored under
 * localStorage keys `christmasSnow:<key>`.
 *
 * Public API: window.ChristmasSnow.{getConfig,setConfig,start,stop,canvas}
 */
(() => {
    "use strict";
    if (window.__christmasSnowLoaded) return;
    window.__christmasSnowLoaded = true;

    const NAME = "🎅 Ho Ho Ho!";
    const PREFIX = "christmasSnow:"; // localStorage keys and BUIM input ids
    const VERSION = "2.1.0";
    const DECEMBER = 11; // Date#getMonth() is zero-based
    const RGB = { r: 0xe8, g: 0xec, b: 0xf1 }; // fixed silver #e8ecf1

    // Kept internal: presets set these, but no numeric setting is shown.
    // Defaults match the "Light Flurry" preset below.
    const NUMERIC = {
        particleAmount: { def: 120, min: 0, max: 2000 },
        strength: { def: 70, min: 0, max: 200 },
        fallSpeed: { def: 45, min: 0, max: 400 },
        wind: { def: 10, min: -300, max: 300 },
        sway: { def: 10, min: 0, max: 200 },
        minSize: { def: 0.8, min: 0.3, max: 10 },
        maxSize: { def: 2.5, min: 0.5, max: 15 },
        opacity: { def: 80, min: 0, max: 100 },
    };

    const SHAPES = {
        "Round": "round",
        "Soft blur": "soft",
        "Star": "star",
        "Mixed": "mixed",
    };

    const PRESETS = {
        sparse: {
            particleAmount: 60, strength: 60, fallSpeed: 35, wind: 5, sway: 10,
            minSize: 0.8, maxSize: 2, opacity: 70,
        },
        light: {
            particleAmount: 120, strength: 70, fallSpeed: 45, wind: 10, sway: 10,
            minSize: 0.8, maxSize: 2.5, opacity: 80,
        },
        gentle: {
            particleAmount: 350, strength: 100, fallSpeed: 70, wind: 25, sway: 10,
            minSize: 1, maxSize: 4, opacity: 90,
        },
        blizzard: {
            particleAmount: 1200, strength: 140, fallSpeed: 170, wind: 90, sway: 10,
            minSize: 1.5, maxSize: 6.5, opacity: 100,
        },
    };

    // UI panels which get snow inside their own background layer.
    // .geofs-ui-top (top bar) and chat panels are deliberately absent.
    // .geofs-ui-bottom is the bottom bar BUIM waits for
    // (helpers/buim/main.js waitForEl(".geofs-ui-bottom")).
    const UI_SELECTORS = [
        "#buim-menu",
        ".geofs-preferences",
        ".geofs-preference-list",
        ".geofs-ui-bottom",
        ".geofs-ui-left",
        ".geofs-list",
        ".geofs-map-viewport",
        ".geofs-user-dialog",
    ];

    // Areas where snow must never appear, even if an allowed panel overlaps
    // them. The top bar and the chat menu are always excluded.
    const EXCLUDE_SELECTORS = [
        ".geofs-ui-top",
        ".geofs-chat-messages",
        ".geofs-chat-input-section",
        ".geofs-chat-form",
    ];

    // Map / navigation panel areas, excluded when "hide from nav" is enabled.
    const NAV_SELECTORS = [
        ".geofs-map-list",
        ".geofs-map-viewport",
        ".geofs-map-popup",
    ];

    // ─── Safe localStorage (same keys BUIM uses) ────────────────────────────────
    function lsGet(key) {
        try { return localStorage.getItem(PREFIX + key); } catch (e) { return null; }
    }
    function lsSet(key, value) {
        try { localStorage.setItem(PREFIX + key, String(value)); } catch (e) { /* storage unavailable */ }
    }
    function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

    function readConfig() {
        const cfg = { Enabled: lsGet("Enabled") !== "false" };
        for (const [key, spec] of Object.entries(NUMERIC)) {
            const raw = parseFloat(lsGet(key));
            cfg[key] = clamp(Number.isFinite(raw) ? raw : spec.def, spec.min, spec.max);
        }
        const shape = lsGet("shape");
        cfg.shape = Object.values(SHAPES).includes(shape) ? shape : "mixed";
        cfg.hideInNav = lsGet("hideInNav") === "true";
        return cfg;
    }

    // ─── State ──────────────────────────────────────────────────────────────────
    let cfg = readConfig();
    const layers = new Map(); // panel element -> snow layer
    let sprites = null;
    let lastDraw = 0, cleared = true, booted = false;
    let rafId = 0, buimPoll = 0, rectTimer = 0, resizeTimer = 0;
    let buimSection = null, sectionEl = null;
    const unsubs = [];

    function isDecember() { return new Date().getMonth() === DECEMBER; }
    function isActive() { return cfg.Enabled && isDecember(); }
    function rgba(a) { return `rgba(${RGB.r},${RGB.g},${RGB.b},${clamp(a, 0, 1)})`; }

    // ─── Flake sprites (soft blur + star), fixed silver tint ───────────────────
    function makeSoftSprite() {
        const c = document.createElement("canvas"); c.width = c.height = 64;
        const g = c.getContext("2d");
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, rgba(1));
        grad.addColorStop(0.35, rgba(0.85));
        grad.addColorStop(1, rgba(0));
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        return c;
    }
    function makeStarSprite() {
        const c = document.createElement("canvas"); c.width = c.height = 64;
        const g = c.getContext("2d");
        g.translate(32, 32);
        g.strokeStyle = rgba(0.95);
        g.lineWidth = 3;
        g.lineCap = "round";
        for (let i = 0; i < 6; i++) {
            g.save();
            g.rotate((i * Math.PI) / 3);
            g.beginPath();
            g.moveTo(-26, 0);
            g.lineTo(26, 0);
            g.stroke();
            g.restore();
        }
        g.fillStyle = rgba(1);
        g.beginPath();
        g.arc(0, 0, 4, 0, Math.PI * 2);
        g.fill();
        return c;
    }
    function ensureSprites() {
        if (!sprites) sprites = { soft: makeSoftSprite(), star: makeStarSprite() };
    }

    // ─── Particles ──────────────────────────────────────────────────────────────
    function makeFlake(layer, randomY) {
        const lo = Math.min(cfg.minSize, cfg.maxSize);
        const hi = Math.max(cfg.minSize, cfg.maxSize);
        const r = lo + Math.random() * Math.max(0.01, hi - lo);
        return {
            x: Math.random() * Math.max(1, layer.w),
            y: randomY ? Math.random() * Math.max(1, layer.h) : -r - 2,
            r,
            speedFactor: 0.55 + (r / Math.max(hi, 0.01)) * 0.7 + Math.random() * 0.2,
            phase: Math.random() * Math.PI * 2,
            swayFreq: 0.4 + Math.random() * 0.8,
            twinkleFreq: 1 + Math.random() * 2.5,
            alpha: 0.5 + Math.random() * 0.5,
            shapeSeed: Math.random(),
        };
    }

    function adjustParticles() {
        let totalArea = 0;
        for (const layer of layers.values()) totalArea += layer.w * layer.h;
        const target = Math.round(cfg.particleAmount);

        for (const layer of layers.values()) {
            const area = layer.w * layer.h;
            const count = (totalArea > 0 && target > 0)
                ? Math.max(1, Math.round(target * (area / totalArea)))
                : 0;
            while (layer.flakes.length < count) layer.flakes.push(makeFlake(layer, true));
            if (layer.flakes.length > count) layer.flakes.length = count;
        }
    }

    // ─── Snow layers inside UI panels ───────────────────────────────────────────
    function injectStyles() {
        if (document.getElementById("christmas-snow-styles")) return;
        const style = document.createElement("style");
        style.id = "christmas-snow-styles";
        style.textContent = `
            .christmas-snow-layer {
                position: absolute; inset: 0; width: 100%; height: 100%;
                pointer-events: none; z-index: -1; display: block;
            }
        `;
        document.head.appendChild(style);
    }

    function setHostStyle(el, prop, value) {
        el.style.setProperty(prop, value);
    }

    function createLayer(el) {
        const layer = {
            el,
            canvas: document.createElement("canvas"),
            ctx: null,
            w: 0,
            h: 0,
            dpr: 1,
            flakes: [],
            savedPosition: null,
            savedIsolation: null,
        };
        layer.canvas.className = "christmas-snow-layer";
        layer.canvas.setAttribute("aria-hidden", "true");
        layer.ctx = layer.canvas.getContext("2d");

        const cs = getComputedStyle(el);
        layer.savedPosition = el.style.position;
        layer.savedIsolation = el.style.isolation;
        if (cs.position === "static") setHostStyle(el, "position", "relative");
        setHostStyle(el, "isolation", "isolate");

        el.insertBefore(layer.canvas, el.firstChild);
        layers.set(el, layer);
        sizeLayer(layer);
        return layer;
    }

    function sizeLayer(layer) {
        if (!layer.el.isConnected) return;
        const rect = layer.el.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (layer.w === w && layer.h === h && layer.dpr === dpr) return;

        const oldW = layer.w || w;
        const oldH = layer.h || h;
        layer.w = w;
        layer.h = h;
        layer.dpr = dpr;
        layer.canvas.width = Math.round(w * dpr);
        layer.canvas.height = Math.round(h * dpr);
        layer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (layer.flakes.length) {
            const sx = w / Math.max(1, oldW);
            const sy = h / Math.max(1, oldH);
            for (const f of layer.flakes) {
                f.x *= sx;
                f.y *= sy;
            }
        }
    }

    function removeLayer(el) {
        const layer = layers.get(el);
        if (!layer) return;
        layers.delete(el);
        if (layer.canvas && layer.canvas.parentNode) layer.canvas.parentNode.removeChild(layer.canvas);
        if (layer.el && layer.el.isConnected) {
            if (layer.savedPosition) layer.el.style.position = layer.savedPosition;
            else layer.el.style.removeProperty("position");
            if (layer.savedIsolation) layer.el.style.isolation = layer.savedIsolation;
            else layer.el.style.removeProperty("isolation");
        }
        if (layer.ctx) layer.ctx.clearRect(0, 0, layer.w, layer.h);
    }

    function clearAllLayers() {
        for (const layer of layers.values()) {
            if (layer.ctx) layer.ctx.clearRect(0, 0, layer.w, layer.h);
        }
    }

    function isVisibleElement(el) {
        if (!el || !el.isConnected) return false;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 2 || r.height <= 2) return false;
        if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return false;
        return true;
    }

    function isExcludedElement(el) {
        const exclude = cfg.hideInNav
            ? EXCLUDE_SELECTORS.concat(NAV_SELECTORS)
            : EXCLUDE_SELECTORS;
        const selector = exclude.join(",");
        if (!selector) return false;
        return !!el.closest(selector);
    }

    function collectPanelElements() {
        if (!document.body) return [];
        const found = [];
        const seen = new Set();
        for (const sel of UI_SELECTORS) {
            document.querySelectorAll(sel).forEach((el) => {
                if (seen.has(el)) return;
                seen.add(el);
                if (isExcludedElement(el)) return;
                if (!isVisibleElement(el)) return;
                found.push(el);
            });
        }
        // Keep only the innermost panel when selected panels are nested, so
        // snow is not drawn twice in the same area.
        return found.filter((el) =>
            !found.some((other) => other !== el && el.contains(other))
        );
    }

    function collectExcludeRects() {
        const selectors = cfg.hideInNav
            ? EXCLUDE_SELECTORS.concat(NAV_SELECTORS)
            : EXCLUDE_SELECTORS;
        const rects = [];
        for (const sel of selectors) {
            document.querySelectorAll(sel).forEach((el) => {
                const cs = getComputedStyle(el);
                if (cs.display === "none" || cs.visibility === "hidden") return;
                const r = el.getBoundingClientRect();
                if (r.width <= 2 || r.height <= 2) return;
                rects.push(r);
            });
        }
        return rects;
    }

    function syncLayers() {
        if (!document.body) {
            for (const el of Array.from(layers.keys())) removeLayer(el);
            return;
        }
        const wanted = collectPanelElements();
        const wantedSet = new Set(wanted);

        for (const el of Array.from(layers.keys())) {
            if (!wantedSet.has(el) || !el.isConnected) removeLayer(el);
        }
        for (const el of wanted) {
            if (!layers.has(el)) createLayer(el);
        }
        for (const layer of layers.values()) {
            // Re-attach if the panel's content was rewritten.
            if (layer.canvas.parentNode !== layer.el) {
                layer.el.insertBefore(layer.canvas, layer.el.firstChild);
            }
            sizeLayer(layer);
        }
        adjustParticles();
    }

    function onResize() {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(syncLayers, 120);
    }

    // ─── Render loop ────────────────────────────────────────────────────────────
    function drawLayer(layer, t, dt, excludeRects) {
        const ctx = layer.ctx;
        if (!ctx) return;
        const w = layer.w;
        const h = layer.h;
        if (w <= 0 || h <= 0) return;

        ctx.clearRect(0, 0, w, h);

        const strengthMul = cfg.strength / 100;
        const speedMul = 0.6 + 0.4 * strengthMul;
        let windEff = cfg.wind;
        windEff += (Math.sin(t * 0.5) * 0.6 + Math.sin(t * 0.17 + 1.3) * 0.4) *
            (Math.abs(cfg.wind) * 1.1 + 35);

        for (const f of layer.flakes) {
            const vy = cfg.fallSpeed * speedMul * f.speedFactor;
            const vx = windEff * clamp(1.2 - f.speedFactor * 0.5, 0.3, 1.2);
            f.x += vx * dt;
            f.y += vy * dt;
            if (f.x < -12) f.x = w + 12;
            else if (f.x > w + 12) f.x = -12;
            if (f.y - f.r > h) { // left the panel -> respawn at top
                f.y = -f.r - 2;
                f.x = Math.random() * Math.max(1, w);
            }

            const rx = f.x + Math.sin(t * f.swayFreq + f.phase) * cfg.sway;
            let alpha = f.alpha * (cfg.opacity / 100) * strengthMul;
            alpha *= 0.7 + 0.3 * Math.sin(t * f.twinkleFreq + f.phase); // twinkle
            alpha = clamp(alpha, 0, 1);
            if (alpha <= 0.01) continue;

            let shape = cfg.shape;
            if (shape === "mixed") {
                shape = f.shapeSeed < 0.7 ? "round" : (f.shapeSeed < 0.85 ? "soft" : "star");
            }

            if (shape === "soft") {
                const s = f.r * 6;
                ctx.globalAlpha = alpha;
                ctx.drawImage(sprites.soft, rx - s / 2, f.y - s / 2, s, s);
                ctx.globalAlpha = 1;
            } else if (shape === "star") {
                const s = f.r * 6;
                ctx.globalAlpha = alpha;
                ctx.drawImage(sprites.star, rx - s / 2, f.y - s / 2, s, s);
                ctx.globalAlpha = 1;
            } else {
                ctx.fillStyle = rgba(alpha);
                ctx.beginPath();
                ctx.arc(rx, f.y, f.r, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Cut the snow out of the top bar, chat menu and (optionally) nav.
        if (excludeRects.length) {
            const cRect = layer.canvas.getBoundingClientRect();
            let erased = false;
            for (const r of excludeRects) {
                if (r.right <= cRect.left || r.bottom <= cRect.top ||
                    r.left >= cRect.right || r.top >= cRect.bottom) continue;
                if (!erased) {
                    ctx.save();
                    ctx.globalCompositeOperation = "destination-out";
                    ctx.fillStyle = "#000";
                    erased = true;
                }
                ctx.fillRect(r.left - cRect.left, r.top - cRect.top, r.right - r.left, r.bottom - r.top);
            }
            if (erased) ctx.restore();
        }
    }

    function frame(now) {
        rafId = requestAnimationFrame(frame);

        const dt = lastDraw ? Math.min((now - lastDraw) / 1000, 0.05) : 0.016;
        lastDraw = now;
        const t = now / 1000;

        if (!isActive() || !layers.size) {
            if (!cleared) {
                clearAllLayers();
                cleared = true;
            }
            return;
        }

        cleared = false;
        ensureSprites();
        const excludeRects = collectExcludeRects();
        for (const layer of layers.values()) {
            drawLayer(layer, t, dt, excludeRects);
        }
    }

    // ─── Settings application / presets / public API ────────────────────────────
    function applySettings() {
        cfg = readConfig();
        syncLayers();
        if (!isActive()) {
            clearAllLayers();
            cleared = true;
        }
    }

    function applyPreset(preset) {
        for (const [key, value] of Object.entries(preset)) lsSet(key, value);
        applySettings();
    }

    const ALLOWED_KEYS = new Set([
        "Enabled",
        ...Object.keys(NUMERIC),
        "shape",
        "hideInNav",
    ]);

    function setConfig(values) {
        for (const [key, value] of Object.entries(values || {})) {
            if (!ALLOWED_KEYS.has(key)) continue;
            lsSet(key, value);
            if (key === "Enabled" && sectionEl) {
                const cb = sectionEl.querySelector(".buim-enable-checkbox");
                if (cb) cb.checked = value === true || value === "true";
            } else if (buimSection) {
                try { buimSection.set(key, String(value)); } catch (e) { /* section gone */ }
            }
        }
        applySettings();
    }

    window.ChristmasSnow = {
        version: VERSION,
        getConfig: () => readConfig(),
        setConfig,
        start: () => setConfig({ Enabled: true }),
        stop: () => setConfig({ Enabled: false }),
        canvas: () => {
            const first = layers.values().next();
            return first.done ? null : first.value.canvas;
        },
    };

    // ─── BUIM integration (native Bespoke Client settings section) ──────────────
    function initBuim() {
        if (buimSection) return true;
        if (typeof window.BUIM !== "function") return false;
        try {
            const ui = new window.BUIM(NAME, "christmasSnow");
            ui.addSubHeading("Its Timeeeeeeeee!");
            ui.addButton("Sparse / Subtle", () => applyPreset(PRESETS.sparse));
            ui.addButton("Light Flurry ❄", () => applyPreset(PRESETS.light));
            ui.addButton("Gentle Snow ❄❄", () => applyPreset(PRESETS.gentle));
            ui.addButton("Blizzard ❄❄❄", () => applyPreset(PRESETS.blizzard));
            ui.addDropdown("Flake Shape", "shape", SHAPES, "mixed");
            ui.addItem("Hide on Nav", "hideInNav", "checkbox", false);
            buimSection = ui;

            const sections = document.querySelectorAll("#buim-menu .buim-section");
            sectionEl = sections[sections.length - 1] || null;

            unsubs.push(ui.on("toggle", applySettings));
            unsubs.push(ui.on("shape:change", applySettings));
            unsubs.push(ui.on("hideInNav:change", applySettings));

            applySettings();
            return true;
        } catch (e) {
            console.error("[ChristmasSnow] BUIM init failed:", e);
            return false;
        }
    }

    // ─── Boot / teardown ────────────────────────────────────────────────────────
    function boot() {
        if (booted || !isDecember() || !document.body) return;
        booted = true;
        cfg = readConfig();
        injectStyles();
        syncLayers();
        window.addEventListener("resize", onResize);
        window.addEventListener("orientationchange", onResize);
        rectTimer = setInterval(syncLayers, 300);
        rafId = requestAnimationFrame(frame);

        if (!initBuim()) {
            buimPoll = setInterval(() => {
                if (initBuim()) {
                    clearInterval(buimPoll);
                    buimPoll = 0;
                }
            }, 500);
        }
    }

    function teardown() {
        booted = false;
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        if (buimPoll) { clearInterval(buimPoll); buimPoll = 0; }
        if (rectTimer) { clearInterval(rectTimer); rectTimer = 0; }
        clearTimeout(resizeTimer);
        window.removeEventListener("resize", onResize);
        window.removeEventListener("orientationchange", onResize);

        while (unsubs.length) {
            try { unsubs.pop()(); } catch (e) { /* already gone */ }
        }
        if (sectionEl) { sectionEl.remove(); sectionEl = null; }
        buimSection = null;

        for (const el of Array.from(layers.keys())) removeLayer(el);
        const style = document.getElementById("christmas-snow-styles");
        if (style) style.remove();

        sprites = null;
        lastDraw = 0;
        cleared = true;
    }

    // The section must exist in December only, even if the page stays open.
    function watchMonth() {
        if (isDecember()) {
            if (!booted) boot();
        } else if (booted) {
            teardown();
        }
    }
    setInterval(watchMonth, 60 * 1000);

    if (document.body) watchMonth();
    else {
        document.addEventListener("DOMContentLoaded", watchMonth, { once: true });
        setTimeout(watchMonth, 500); // fallback if DOMContentLoaded already fired
    }
})();
