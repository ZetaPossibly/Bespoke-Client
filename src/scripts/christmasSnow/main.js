/**
 * Christmas Snow ❄
 * ----------------
 * Festive snowfall rendered on a single full-screen 2D canvas that sits above
 * every GeoFS / Bespoke UI layer with `pointer-events:none`, so every control
 * underneath stays clickable.
 *
 * The snow is clipped to the visible UI panels (Bespoke menu, GeoFS
 * preferences, aircraft / left panel, bottom bar, chat…). An optional "hide
 * from nav" checkbox also cuts the snow out of the map / navigation panel.
 *
 * The module and its BUIM section exist in December only. Outside December
 * nothing is created; if the page stays open across the month change, the
 * canvas and the section are removed.
 *
 * Settings live in the BUIM section "Christmas Snow ❄" and are stored under
 * localStorage keys `christmasSnow:<key>`.
 *
 * Public API: window.ChristmasSnow.{getConfig,setConfig,start,stop,canvas}
 */
(() => {
    "use strict";
    if (window.__christmasSnowLoaded) return;
    window.__christmasSnowLoaded = true;

    const NAME = "Christmas Snow ❄";
    const PREFIX = "christmasSnow:"; // localStorage keys and BUIM input ids
    const VERSION = "2.0.0";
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

    // UI which the snow is drawn over. .geofs-ui-bottom is the bottom bar
    // BUIM itself waits for (helpers/buim/main.js waitForEl(".geofs-ui-bottom")).
    const UI_SELECTORS = [
        "#buim-menu",
        ".geofs-preferences",
        ".geofs-preference-list",
        ".geofs-ui-bottom",
        ".geofs-ui-left",
        ".geofs-ui-top",
        ".geofs-list",
        ".geofs-chat-messages",
        ".geofs-map-viewport",
        ".geofs-user-dialog",
    ];

    // Map / navigation panel areas, cut out when "hide from nav" is enabled.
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
    let canvas = null, ctx = null;
    let W = 0, H = 0;
    let flakes = [];
    let uiRects = [], navRects = [];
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
    function makeFlake(randomY) {
        const lo = Math.min(cfg.minSize, cfg.maxSize);
        const hi = Math.max(cfg.minSize, cfg.maxSize);
        const r = lo + Math.random() * Math.max(0.01, hi - lo);
        return {
            x: Math.random() * Math.max(1, W),
            y: randomY ? Math.random() * Math.max(1, H) : -r - 2,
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
        const target = Math.round(cfg.particleAmount);
        while (flakes.length < target) flakes.push(makeFlake(true));
        if (flakes.length > target) flakes.length = target;
    }

    // ─── Canvas setup / resize ──────────────────────────────────────────────────
    function injectStyles() {
        if (document.getElementById("christmas-snow-styles")) return;
        const style = document.createElement("style");
        style.id = "christmas-snow-styles";
        style.textContent = `
            #christmas-snow-canvas {
                position: fixed; inset: 0; width: 100%; height: 100%;
                pointer-events: none; z-index: 2147483000;
            }
        `;
        document.head.appendChild(style);
    }

    function ensureCanvas() {
        if (canvas) return;
        canvas = document.createElement("canvas");
        canvas.id = "christmas-snow-canvas";
        canvas.setAttribute("aria-hidden", "true");
        ctx = canvas.getContext("2d");
        document.body.appendChild(canvas);
        resize();
    }
    function resize() {
        if (!canvas || !ctx) return;
        W = window.innerWidth;
        H = window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        refreshRects();
    }
    function onResize() {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resize, 120);
    }

    function collectRects(selectors) {
        const out = [];
        for (const sel of selectors) {
            document.querySelectorAll(sel).forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.width <= 2 || r.height <= 2) return;
                if (r.right <= 0 || r.bottom <= 0 || r.left >= W || r.top >= H) return;
                const cs = getComputedStyle(el);
                if (cs.display === "none" || cs.visibility === "hidden") return;
                out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
            });
        }
        return out;
    }

    function refreshRects() {
        if (!document.body) { uiRects = []; navRects = []; return; }
        uiRects = collectRects(UI_SELECTORS);
        navRects = cfg.hideInNav ? collectRects(NAV_SELECTORS) : [];
    }

    // ─── Render loop ────────────────────────────────────────────────────────────
    function clearCanvas() {
        if (!cleared && ctx) ctx.clearRect(0, 0, W, H);
        cleared = true;
    }

    function frame(now) {
        rafId = requestAnimationFrame(frame);
        if (!canvas || !ctx) return;
        if (!canvas.isConnected && document.body) document.body.appendChild(canvas); // survive DOM churn

        const dt = lastDraw ? Math.min((now - lastDraw) / 1000, 0.05) : 0.016;
        lastDraw = now;
        const t = now / 1000;

        if (!isActive() || !uiRects.length) {
            clearCanvas();
            return;
        }

        cleared = false;
        ensureSprites();

        // Strength scales opacity (x0–x2) and, mildly, fall speed.
        const strengthMul = cfg.strength / 100;
        const speedMul = 0.6 + 0.4 * strengthMul;

        // Wind plus smooth gusts.
        let windEff = cfg.wind;
        windEff += (Math.sin(t * 0.5) * 0.6 + Math.sin(t * 0.17 + 1.3) * 0.4) *
            (Math.abs(cfg.wind) * 1.1 + 35);

        ctx.clearRect(0, 0, W, H);

        // Snow is drawn over UI panels only.
        ctx.save();
        ctx.beginPath();
        for (const r of uiRects) ctx.rect(r.x, r.y, r.w, r.h);
        ctx.clip();

        for (const f of flakes) {
            const vy = cfg.fallSpeed * speedMul * f.speedFactor;
            const vx = windEff * clamp(1.2 - f.speedFactor * 0.5, 0.3, 1.2);
            f.x += vx * dt;
            f.y += vy * dt;
            if (f.x < -12) f.x = W + 12;
            else if (f.x > W + 12) f.x = -12;
            if (f.y - f.r > H) { // left the screen -> respawn at top
                f.y = -f.r - 2;
                f.x = Math.random() * Math.max(1, W);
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

        ctx.restore();

        // Optional: erase the snow from the map / navigation panel.
        if (navRects.length) {
            ctx.save();
            ctx.globalCompositeOperation = "destination-out";
            for (const r of navRects) ctx.fillRect(r.x, r.y, r.w, r.h);
            ctx.restore();
        }
    }

    // ─── Settings application / presets / public API ────────────────────────────
    function applySettings() {
        cfg = readConfig();
        adjustParticles();
        refreshRects();
        if (!isActive()) clearCanvas();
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
        canvas: () => canvas,
    };

    // ─── BUIM integration (native Bespoke Client settings section) ──────────────
    function initBuim() {
        if (buimSection) return true;
        if (typeof window.BUIM !== "function") return false;
        try {
            const ui = new window.BUIM(NAME, "christmasSnow");
            ui.addSubHeading("Snow falls over the Bespoke menu, GeoFS panels and the bottom bar. Pick a preset.");
            ui.addButton("Preset: Sparse / Subtle", () => applyPreset(PRESETS.sparse));
            ui.addButton("Preset: Light Flurry ❄", () => applyPreset(PRESETS.light));
            ui.addButton("Preset: Gentle Snow ❄❄", () => applyPreset(PRESETS.gentle));
            ui.addButton("Preset: Blizzard ❄❄❄", () => applyPreset(PRESETS.blizzard));
            ui.addDropdown("Flake Shape", "shape", SHAPES, "mixed");
            ui.addItem("Hide Snow Over Nav / Map Panel", "hideInNav", "checkbox", false);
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
        ensureCanvas();
        flakes = [];
        adjustParticles();
        window.addEventListener("resize", onResize);
        window.addEventListener("orientationchange", onResize);
        rectTimer = setInterval(refreshRects, 300);
        refreshRects();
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
        if (canvas) { canvas.remove(); canvas = null; }
        ctx = null;
        const style = document.getElementById("christmas-snow-styles");
        if (style) style.remove();

        flakes = [];
        uiRects = [];
        navRects = [];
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
