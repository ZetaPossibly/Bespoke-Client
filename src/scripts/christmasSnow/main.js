// Festive snowfall inside the allowed GeoFS UI panels, December only. Each
// panel gets a canvas at z-index -1 in an isolated stacking context so snow
// paints above the panel background but below its controls. Excluded panels
// (top bar, chat) are cut out of every layer.
// Settings live in the "🎅 Ho Ho Ho!" BUIM section under `christmasSnow:<key>`.
// Public API: window.ChristmasSnow.{getConfig,setConfig,start,stop,canvas}
(() => {
    "use strict";
    if (window.__christmasSnowLoaded) return;
    window.__christmasSnowLoaded = true;

    const NAME = "🎅 Ho Ho Ho!";
    const PREFIX = "christmasSnow:"; // localStorage keys and BUIM input ids
    const VERSION = "2.2.0";
    const DECEMBER = 11; // Date#getMonth() is zero-based
    const RGB = { r: 0xe8, g: 0xec, b: 0xf1 }; // fixed silver #e8ecf1

    // No numeric settings are shown in the UI; presets set these.
    // Defaults match the "Light Flurry" preset.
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

    // .geofs-ui-top and the chat panels are deliberately absent. BUIM waits
    // for .geofs-ui-bottom before adding its button.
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

    // Areas where snow must never appear, even when an allowed panel overlaps.
    const EXCLUDE_SELECTORS = [
        ".geofs-ui-top",
        ".geofs-chat-messages",
        ".geofs-chat-input-section",
        ".geofs-chat-form",
    ];

    function lsGet(key) {
        return localStorage.getItem(PREFIX + key);
    }
    function lsSet(key, value) {
        localStorage.setItem(PREFIX + key, String(value));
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
        return cfg;
    }

    let cfg = readConfig();
    const layers = new Map();
    let sprites = null;
    let lastDraw = 0, cleared = true, booted = false;
    let rafId = 0, buimPoll = 0, rectTimer = 0, resizeTimer = 0;
    let buimSection = null;
    const unsubs = [];

    function isDecember() { return new Date().getMonth() === DECEMBER; }
    function isActive() { return cfg.Enabled && isDecember(); }
    function rgba(a) { return `rgba(${RGB.r},${RGB.g},${RGB.b},${clamp(a, 0, 1)})`; }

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

    // Fixed reference area (one full-height left panel), so each panel gets
    // snow at the same density no matter which other panels are open.
    function referenceArea() {
        const w = Math.max(600, window.innerWidth * 0.35);
        const h = Math.max(1, window.innerHeight - 36);
        return w * h;
    }

    function adjustParticles() {
        const target = Math.round(cfg.particleAmount);
        const density = target > 0 ? target / referenceArea() : 0;

        for (const layer of layers.values()) {
            const area = Math.max(1, layer.w * layer.h);
            const count = target > 0
                ? Math.max(1, Math.round(density * area))
                : 0;
            while (layer.flakes.length < count) layer.flakes.push(makeFlake(layer, true));
            if (layer.flakes.length > count) layer.flakes.length = count;
        }
    }

    function injectStyles() {
        if (document.getElementById("christmas-snow-styles")) return;
        const style = document.createElement("style");
        style.id = "christmas-snow-styles";
        style.textContent = `
            .christmas-snow-layer {
                position: absolute; top: 0; left: 0; width: 100%; height: 100%;
                pointer-events: none; z-index: -1; display: block;
            }
        `;
        document.head.appendChild(style);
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
            scrollX: false,
            scrollY: false,
            anchorToAncestor: false,
            sx: 0,
            sy: 0,
            savedPosition: null,
            savedIsolation: null,
        };
        layer.canvas.className = "christmas-snow-layer";
        layer.canvas.setAttribute("aria-hidden", "true");
        layer.ctx = layer.canvas.getContext("2d");

        const cs = getComputedStyle(el);
        const scrolls = isScrollOverflow(cs.overflowX) || isScrollOverflow(cs.overflowY);
        layer.savedPosition = el.style.position;
        layer.savedIsolation = el.style.isolation;
        // Making a scrolling panel position:relative turns it into the
        // containing block for its absolutely positioned footer forms
        // (.geofs-preferenceForm, .geofs-locationForm), so those scroll away
        // with the content. Keep scroll containers static and size the canvas
        // explicitly against the nearest positioned ancestor instead.
        layer.anchorToAncestor = cs.position === "static" && scrolls;
        if (cs.position === "static" && !scrolls) el.style.setProperty("position", "relative");
        el.style.setProperty("isolation", "isolate");

        el.insertBefore(layer.canvas, el.firstChild);
        layers.set(el, layer);
        sizeLayer(layer);
        return layer;
    }

    function isScrollOverflow(value) {
        return value === "auto" || value === "scroll" || value === "overlay";
    }

    // Keep a scroll container's canvas pinned over its visible viewport. The
    // canvas box is always 100% of the panel's visible size, and the transform
    // moves it with the scroll offset so scrolled content stays covered.
    function positionLayer(layer) {
        if (!layer.scrollX && !layer.scrollY) return;
        // Positioned against an ancestor outside the scroller, so it stays put
        // without the scroll-offset transform.
        if (layer.anchorToAncestor) return;
        const el = layer.el;
        const sx = layer.scrollX ? el.scrollLeft : 0;
        const sy = layer.scrollY ? el.scrollTop : 0;
        if (sx === layer.sx && sy === layer.sy) return;
        layer.sx = sx;
        layer.sy = sy;
        layer.canvas.style.transform = `translate(${sx}px, ${sy}px)`;
    }

    function sizeLayer(layer) {
        if (!layer.el.isConnected) return;
        const el = layer.el;
        const cs = getComputedStyle(el);
        const scrollX = isScrollOverflow(cs.overflowX);
        const scrollY = isScrollOverflow(cs.overflowY);
        layer.scrollX = scrollX;
        layer.scrollY = scrollY;

        if (scrollX || scrollY) {
            // Measure content height with the canvas back at the origin, so
            // the shifted canvas cannot keep a shrinking panel scrollable.
            layer.canvas.style.transform = "none";
        }

        const rect = el.getBoundingClientRect();
        const w = Math.max(1, Math.round(scrollX || scrollY ? el.clientWidth : rect.width));
        const h = Math.max(1, Math.round(scrollX || scrollY ? el.clientHeight : rect.height));

        if (scrollX || scrollY) {
            const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
            const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
            if (el.scrollTop > maxTop) el.scrollTop = maxTop;
            if (el.scrollLeft > maxLeft) el.scrollLeft = maxLeft;
            if (layer.anchorToAncestor) {
                layer.sx = 0;
                layer.sy = 0;
                layer.canvas.style.transform = "none";
            } else {
                layer.sx = scrollX ? el.scrollLeft : 0;
                layer.sy = scrollY ? el.scrollTop : 0;
                layer.canvas.style.transform = `translate(${layer.sx}px, ${layer.sy}px)`;
            }
        } else {
            layer.sx = 0;
            layer.sy = 0;
        }

        layer.canvas.style.width = `${w}px`;
        layer.canvas.style.height = `${h}px`;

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
        layer.canvas.remove();
        if (layer.el.isConnected) {
            if (layer.savedPosition) layer.el.style.position = layer.savedPosition;
            else layer.el.style.removeProperty("position");
            if (layer.savedIsolation) layer.el.style.isolation = layer.savedIsolation;
            else layer.el.style.removeProperty("isolation");
        }
        layer.ctx.clearRect(0, 0, layer.w, layer.h);
    }

    function clearAllLayers() {
        for (const layer of layers.values()) {
            if (layer.ctx) layer.ctx.clearRect(0, 0, layer.w, layer.h);
        }
    }

    function isVisibleElement(el) {
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 2 || r.height <= 2) return false;
        if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return false;
        return true;
    }

    const EXCLUDE_SELECTOR = EXCLUDE_SELECTORS.join(",");

    function isExcludedElement(el) {
        return !!el.closest(EXCLUDE_SELECTOR);
    }

    function collectPanelElements() {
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
        const rects = [];
        for (const sel of EXCLUDE_SELECTORS) {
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

    function drawLayer(layer, t, dt, excludeRects) {
        positionLayer(layer);
        const ctx = layer.ctx;
        const { w, h } = layer;
        ctx.clearRect(0, 0, w, h);

        const strengthMul = cfg.strength / 100;
        const speedMul = 0.6 + 0.4 * strengthMul;
        const windEff = cfg.wind +
            (Math.sin(t * 0.5) * 0.6 + Math.sin(t * 0.17 + 1.3) * 0.4) *
            (Math.abs(cfg.wind) * 1.1 + 35);

        for (const f of layer.flakes) {
            const vy = cfg.fallSpeed * speedMul * f.speedFactor;
            const vx = windEff * clamp(1.2 - f.speedFactor * 0.5, 0.3, 1.2);
            f.x += vx * dt;
            f.y += vy * dt;
            if (f.x < -12) f.x = w + 12;
            else if (f.x > w + 12) f.x = -12;
            if (f.y - f.r > h) {
                f.y = -f.r - 2;
                f.x = Math.random() * Math.max(1, w);
            }

            const rx = f.x + Math.sin(t * f.swayFreq + f.phase) * cfg.sway;
            let alpha = f.alpha * (cfg.opacity / 100) * strengthMul;
            alpha *= 0.7 + 0.3 * Math.sin(t * f.twinkleFreq + f.phase);
            alpha = clamp(alpha, 0, 1);
            if (alpha <= 0.01) continue;

            let shape = cfg.shape;
            if (shape === "mixed") {
                shape = f.shapeSeed < 0.7 ? "round" : (f.shapeSeed < 0.85 ? "soft" : "star");
            }

            if (shape === "soft" || shape === "star") {
                const s = f.r * 6;
                ctx.globalAlpha = alpha;
                ctx.drawImage(sprites[shape], rx - s / 2, f.y - s / 2, s, s);
                ctx.globalAlpha = 1;
            } else {
                ctx.fillStyle = rgba(alpha);
                ctx.beginPath();
                ctx.arc(rx, f.y, f.r, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Cut excluded panels out of the snow layer.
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
    ]);

    function setConfig(values) {
        for (const [key, value] of Object.entries(values || {})) {
            if (!ALLOWED_KEYS.has(key)) continue;
            lsSet(key, value);
            if (buimSection) {
                if (key === "Enabled") {
                    buimSection.setEnabled(value === true || value === "true");
                } else {
                    buimSection.set(key, String(value));
                }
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

    function initBuim() {
        if (buimSection) return true;
        if (typeof window.BUIM !== "function") return false;
        const ui = new window.BUIM(NAME, "christmasSnow");
        ui.addSubHeading("Its Timeeeeeeeee!");
        ui.addButtonRow([
            { label: "Sparse / Subtle", onClick: () => applyPreset(PRESETS.sparse) },
            { label: "Light Flurry ❄", onClick: () => applyPreset(PRESETS.light) },
        ]);
        ui.addButtonRow([
            { label: "Gentle Snow ❄❄", onClick: () => applyPreset(PRESETS.gentle) },
            { label: "Blizzard ❄❄❄", onClick: () => applyPreset(PRESETS.blizzard) },
        ]);
        ui.addDropdown("Flake Shape", "shape", SHAPES, "mixed");
        buimSection = ui;

        unsubs.push(ui.on("toggle", applySettings));
        unsubs.push(ui.on("shape:change", applySettings));

        applySettings();
        return true;
    }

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

        while (unsubs.length) unsubs.pop()();
        if (buimSection) {
            const sectionElement = buimSection.getElement();
            if (sectionElement) sectionElement.remove();
            buimSection = null;
        }

        for (const el of Array.from(layers.keys())) removeLayer(el);
        const style = document.getElementById("christmas-snow-styles");
        if (style) style.remove();

        sprites = null;
        lastDraw = 0;
        cleared = true;
    }

    // The section exists in December only, even if the page stays open.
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
        setTimeout(watchMonth, 500);
    }
})();
