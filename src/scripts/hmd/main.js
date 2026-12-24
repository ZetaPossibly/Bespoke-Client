(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.mainLoaded) return;
    HMD.mainLoaded = true;

    const PREFIX = "hmd";
    const VIEWPORT_ID = "geofs-ui-3dview";
    const CANVAS_ID = "hmd-overlay-canvas";
    const SCENE_WATCH_INTERVAL_MS = 250;
    const NOTICE_PANEL = {
        border: true,
        color: "warning",
        width: 1.25,
        halo: true,
        fill: true,
    };

    let section = null;
    let store = null;
    let input = null;
    let projection = null;
    let draw = null;
    let traffic = null;

    let active = false;
    let surfaceActive = false;

    let viewport = null;
    let canvas = null;
    let ctx = null;
    let resizeObserver = null;
    let geofsResizeId = null;
    let sceneWatchTimer = 0;
    let attachedScene = null;
    let removePostRender = null;

    let lastDpr = 0;
    let lastWidth = 0;
    let lastHeight = 0;

    function onPostRender() {
        if (!active || !surfaceActive || !store || !store.cfg.enabled) return;
        const geofsRef = window.geofs;
        const viewer = geofsRef && geofsRef.api && geofsRef.api.viewer;
        const scene = viewer && viewer.scene;
        if (!scene || scene !== attachedScene) return;
        if (!ctx || !canvas || !viewport) return;

        const cssWidth = viewport.clientWidth;
        const cssHeight = viewport.clientHeight;
        const dpr = window.devicePixelRatio || 1;
        if (dpr !== lastDpr || cssWidth !== lastWidth || cssHeight !== lastHeight) {
            resizeCanvas();
        }
        if (cssWidth <= 0 || cssHeight <= 0) return;

        const scale = lastDpr || dpr;
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.clearRect(0, 0, cssWidth, cssHeight);

        const cfg = store.cfg;
        const now = performance.now();
        const snapshot = HMD.collectSnapshot(now, cfg);
        if (traffic) traffic.beginScreenRects();
        if (!snapshot.meta.valid) return;
        const frame = projection.buildFrameContext(viewer, snapshot, cfg);
        if (input && typeof input.onCameraMode === "function") {
            input.onCameraMode(snapshot.meta.cameraMode);
        }
        if (traffic) traffic.update(now, cfg, snapshot, frame);
        const registry = HMD.layerRegistry;
        if (draw) draw.update(cfg, snapshot);
        if (draw && registry && frame.cameraAllowed && frame.apertureVisible) {
            ctx.save();
            if (frame.mode !== "monitor") draw.clipAperture(ctx, frame.aperture);
            registry.render(ctx, snapshot, traffic, frame, draw, cfg);
            ctx.restore();
        }
        if (draw) drawPointerNotice(ctx, snapshot, frame, draw, cfg, now);
        if (draw && registry && registry.hasFaults()) {
            registry.drawFaults(ctx, frame, draw);
        }
    }

    function drawPointerNotice(ctx, snapshot, frame, draw, cfg, nowMs) {
        if (!input || typeof input.getNotice !== "function" || !HMD.layers) return;
        const text = input.getNotice(nowMs);
        if (!text) return;
        const inView = frame.cameraAllowed && frame.apertureVisible;
        const lay = inView ? HMD.layers.getLayout(frame, cfg, snapshot) : null;
        const canvasW = Number.isFinite(frame.canvasW) ? frame.canvasW : 0;
        const canvasH = Number.isFinite(frame.canvasH) ? frame.canvasH : 0;
        const left = lay ? lay.left : 0;
        const right = lay ? lay.right : canvasW;
        const top = lay ? lay.top + 4 : 8;
        const bottom = lay ? lay.bottom - 4 : canvasH - 8;
        const visW = lay ? lay.visW : canvasW;
        const visH = lay ? lay.visH : canvasH;
        if (!(visW > 0) || !(visH > 0)) return;
        const size = lay ? (lay.dense ? 8 : lay.compact ? 9 : 10) : 10;
        const fit = HMD.layers.fitTextSize(
            text,
            Math.max(0, visW - 16),
            size,
        );
        const fontSize = fit > 0 ? fit : size;
        const w = Math.min(
            Math.max(0, right - left - 6),
            Math.ceil(text.length * fontSize * 0.62 + 18),
        );
        if (w < 40) return;
        const h = fontSize + 12;
        const cx = lay ? lay.cx : canvasW / 2;
        const cy = lay ? lay.cy - Math.min(visH * 0.28, 80) : Math.min(canvasH * 0.18, 120);
        const x = Math.max(left + 3, Math.min(right - w - 3, cx - w / 2));
        const y = Math.max(top, Math.min(bottom - h, cy - h / 2));
        ctx.save();
        if (inView && frame.mode !== "monitor") draw.clipAperture(ctx, frame.aperture);
        draw.panel(ctx, x, y, w, h, NOTICE_PANEL);
        draw.haloText(
            ctx,
            text,
            x + w / 2,
            y + h / 2,
            HMD.layers.textOpt("warning", fontSize, "center", "bold"),
        );
        ctx.restore();
    }

    function attachScene() {
        if (!surfaceActive) return;
        const geofsRef = window.geofs;
        const viewer = geofsRef && geofsRef.api && geofsRef.api.viewer;
        const scene = viewer && viewer.scene;
        if (
            !scene ||
            !scene.postRender ||
            typeof scene.postRender.addEventListener !== "function"
        ) {
            detachScene();
            return;
        }
        if (scene === attachedScene) return;
        detachScene();
        attachedScene = scene;
        removePostRender = scene.postRender.addEventListener(onPostRender);
    }

    function detachScene() {
        if (typeof removePostRender === "function") {
            removePostRender();
        } else if (
            attachedScene &&
            attachedScene.postRender &&
            typeof attachedScene.postRender.removeEventListener === "function"
        ) {
            attachedScene.postRender.removeEventListener(onPostRender);
        }
        removePostRender = null;
        attachedScene = null;
    }

    function resizeCanvas() {
        if (!canvas || !viewport || !surfaceActive) return;
        const cssWidth = Math.max(0, viewport.clientWidth);
        const cssHeight = Math.max(0, viewport.clientHeight);
        const dpr = window.devicePixelRatio || 1;
        const backingWidth = Math.max(1, Math.round(cssWidth * dpr));
        const backingHeight = Math.max(1, Math.round(cssHeight * dpr));
        if (canvas.width !== backingWidth) canvas.width = backingWidth;
        if (canvas.height !== backingHeight) canvas.height = backingHeight;
        lastWidth = cssWidth;
        lastHeight = cssHeight;
        lastDpr = dpr;
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (projection) projection.setViewport(cssWidth, cssHeight);
    }

    function activateSurface() {
        if (surfaceActive) return;
        const targetViewport = document.getElementById(VIEWPORT_ID);
        if (!targetViewport) return;
        viewport = targetViewport;
        canvas = document.createElement("canvas");
        canvas.id = CANVAS_ID;
        canvas.setAttribute("aria-hidden", "true");
        canvas.style.position = "absolute";
        canvas.style.inset = "0";
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        canvas.style.display = "block";
        canvas.style.pointerEvents = "none";
        canvas.style.zIndex = "15";
        canvas.style.background = "transparent";
        viewport.appendChild(canvas);
        ctx = canvas.getContext("2d");
        if (!ctx) {
            if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
            canvas = null;
            viewport = null;
            return;
        }

        surfaceActive = true;
        lastDpr = 0;
        lastWidth = 0;
        lastHeight = 0;
        resizeCanvas();

        if (typeof ResizeObserver === "function") {
            resizeObserver = new ResizeObserver(resizeCanvas);
            resizeObserver.observe(viewport);
        }
        if (
            typeof window.geofs !== "undefined" &&
            typeof window.geofs.addResizeHandler === "function"
        ) {
            geofsResizeId = window.geofs.addResizeHandler(resizeCanvas);
        }
        attachScene();
        sceneWatchTimer = window.setInterval(attachScene, SCENE_WATCH_INTERVAL_MS);
    }

    function deactivateSurface() {
        if (input && typeof input.disarmPointer === "function") {
            input.disarmPointer();
        }
        if (sceneWatchTimer) {
            window.clearInterval(sceneWatchTimer);
            sceneWatchTimer = 0;
        }
        detachScene();
        if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver = null;
        }
        if (
            geofsResizeId !== null &&
            typeof window.geofs !== "undefined" &&
            typeof window.geofs.removeResizeHandler === "function"
        ) {
            window.geofs.removeResizeHandler(geofsResizeId);
            geofsResizeId = null;
        }
        if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
        canvas = null;
        ctx = null;
        viewport = null;
        surfaceActive = false;
        lastDpr = 0;
        lastWidth = 0;
        lastHeight = 0;
    }

    function buildActions() {
        return {
            toggleHmd() {
                store.set("enabled", !store.cfg.enabled);
            },
            trafficNext() {
                if (traffic) traffic.cycle(1);
            },
            trafficPrev() {
                if (traffic) traffic.cycle(-1);
            },
            trafficNearest() {
                if (traffic) traffic.selectNearest();
            },
            trafficClear() {
                if (traffic) traffic.clearDesignation();
            },
            trafficPointer() {
                if (input) input.togglePointer();
            },
        };
    }

    function enable() {
        if (active) return;
        active = true;
        if (HMD.layerRegistry && HMD.layerRegistry.resetFaults) HMD.layerRegistry.resetFaults();
        if (!store) return;
        store.attach();
        if (!input) {
            input = HMD.createInput({
                cfg: store.cfg,
                isActive: () => active,
                actions: buildActions(),
                getTraffic: () => traffic,
                getCanvas: () => canvas,
            });
        }
        input.attach();
        if (store.cfg.enabled) activateSurface();
        else deactivateSurface();
    }

    function disable() {
        if (!active && !surfaceActive) return;
        active = false;
        if (input) input.detach();
        deactivateSurface();
        if (traffic) traffic.reset();
        if (store) store.detach();
    }

    function handleConfigChange(key, value) {
        if (key === "enabled" && active) {
            if (value) activateSurface();
            else {
                deactivateSurface();
                if (traffic) traffic.reset();
            }
        } else if (key === "showTraffic" && !value && input) {
            input.disarmPointer();
        }
    }

    async function boot() {
        if (typeof window.BUIM !== "function") {
            console.error("[HMD] BUIM is not loaded.");
            return;
        }
        if (typeof getUrl !== "function" || typeof loadScripts !== "function") {
            console.error("[HMD] Client loader helpers are missing.");
            return;
        }

        await loadScripts({
            profiles: getUrl("scripts/hmd/profiles.js"),
            primitives: getUrl("scripts/hmd/primitives.js"),
            config: getUrl("scripts/hmd/config.js"),
            data: getUrl("scripts/hmd/data.js"),
            projection: getUrl("scripts/hmd/projection.js"),
            traffic: getUrl("scripts/hmd/traffic.js"),
            input: getUrl("scripts/hmd/input.js"),
            layers: getUrl("scripts/hmd/layers.js"),
            nav: getUrl("scripts/hmd/nav.js"),
            approach: getUrl("scripts/hmd/approach.js"),
            trafficLayers: getUrl("scripts/hmd/trafficLayers.js"),
        });

        if (
            typeof HMD.ConfigStore !== "function" ||
            typeof HMD.ProjectionService !== "function" ||
            typeof HMD.createInput !== "function" ||
            typeof HMD.collectSnapshot !== "function" ||
            typeof HMD.createDraw !== "function" ||
            typeof HMD.createTraffic !== "function" ||
            !HMD.layerRegistry
        ) {
            console.error("[HMD] Core modules did not load.");
            return;
        }

        section = new window.BUIM("Helmet Mounted Display", PREFIX, {
            search: true,
            searchPlaceholder: "Search HMD options",
            rememberOpen: true,
        });
        store = new HMD.ConfigStore(section);
        projection = new HMD.ProjectionService();
        draw = HMD.createDraw();
        traffic = HMD.createTraffic();

        HMD.section = section;
        HMD.store = store;
        HMD.cfg = store.cfg;
        HMD.projection = projection;
        HMD.draw = draw;
        HMD.traffic = traffic;
        HMD.getTraffic = () => traffic;
        HMD.enable = enable;
        HMD.disable = disable;
        HMD.isEnabled = () => active;
        HMD.isSurfaceActive = () => surfaceActive;
        HMD.getFrame = () => projection.frame;

        store.on("enabled", (enabled) => handleConfigChange("enabled", enabled));
        section.on("toggle", (enabled) => {
            if (enabled) enable();
            else disable();
        });

        if (section.isEnabled) enable();
    }

    boot();
})();
