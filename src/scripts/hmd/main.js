(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.mainLoaded) return;
    HMD.mainLoaded = true;

    const PREFIX = "hmd";
    const VIEWPORT_ID = "geofs-ui-3dview";
    const CANVAS_ID = "hmd-overlay-canvas";
    const SCENE_WATCH_INTERVAL_MS = 250;

    const MAGENTA = "#ff00ff";
    const CYAN = "#00ffff";

    let section = null;
    let store = null;
    let input = null;
    let projection = null;
    let draw = null;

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

    let scratchFrame = null;
    let noseDir = null;
    let addend = null;
    const projected = { x: NaN, y: NaN, inFront: false };

    function setupScratch() {
        const Cesium = window.Cesium;
        if (!Cesium) return;
        scratchFrame = {
            matrix: new Cesium.Matrix4(),
            east: new Cesium.Cartesian3(),
            north: new Cesium.Cartesian3(),
            up: new Cesium.Cartesian3(),
        };
        noseDir = new Cesium.Cartesian3();
        addend = new Cesium.Cartesian3();
    }

    function drawPlus(context, x, y, half, color, width) {
        context.save();
        context.strokeStyle = color;
        context.lineWidth = width;
        context.lineCap = "butt";
        context.beginPath();
        context.moveTo(x - half, y);
        context.lineTo(x + half, y);
        context.moveTo(x, y - half);
        context.lineTo(x, y + half);
        context.stroke();
        context.restore();
    }

    function drawCross(context, x, y, half, color, width) {
        context.save();
        context.strokeStyle = color;
        context.lineWidth = width;
        context.lineCap = "butt";
        context.beginPath();
        context.moveTo(x - half, y - half);
        context.lineTo(x + half, y + half);
        context.moveTo(x - half, y + half);
        context.lineTo(x + half, y - half);
        context.stroke();
        context.restore();
    }

    function thresholdDistanceSq(lla, threshold) {
        const lat = lla[0];
        const lon = lla[1];
        const alt = lla[2];
        const tLat = threshold[0];
        const tLon = threshold[1];
        const tAlt = Number.isFinite(threshold[2]) ? threshold[2] : 0;
        if (
            !Number.isFinite(tLat) ||
            !Number.isFinite(tLon) ||
            !Number.isFinite(tAlt)
        ) {
            return Infinity;
        }
        const dLat = (tLat - lat) * 111320;
        const dLon = (tLon - lon) * 111320 * Math.cos((lat * Math.PI) / 180);
        const dAlt = tAlt - alt;
        return dLat * dLat + dLon * dLon + dAlt * dAlt;
    }

    function pickNearestThreshold(runway, lla) {
        const first = runway.threshold1;
        const second = runway.threshold2;
        const firstValid =
            Array.isArray(first) &&
            Number.isFinite(first[0]) &&
            Number.isFinite(first[1]) &&
            Number.isFinite(first[2]);
        const secondValid =
            Array.isArray(second) &&
            Number.isFinite(second[0]) &&
            Number.isFinite(second[1]) &&
            Number.isFinite(second[2]);
        if (!firstValid && !secondValid) return null;
        if (!firstValid) return second;
        if (!secondValid) return first;
        return thresholdDistanceSq(lla, first) <= thresholdDistanceSq(lla, second)
            ? first
            : second;
    }

    function drawCalibration(context, snapshot) {
        const Cesium = window.Cesium;
        if (!Cesium || !scratchFrame || !noseDir) return;

        const enu = projection.getEnuFrame(snapshot.attitude.lla, scratchFrame);
        if (enu) {
            const forward = snapshot.attitude.worldRotation[1];
            Cesium.Cartesian3.multiplyByScalar(enu.east, forward[0], noseDir);
            Cesium.Cartesian3.multiplyByScalar(enu.north, forward[1], addend);
            Cesium.Cartesian3.add(noseDir, addend, noseDir);
            Cesium.Cartesian3.multiplyByScalar(enu.up, forward[2], addend);
            Cesium.Cartesian3.add(noseDir, addend, noseDir);
            if (Cesium.Cartesian3.magnitudeSquared(noseDir) > 1e-12) {
                Cesium.Cartesian3.normalize(noseDir, noseDir);
                projection.projectDirection(noseDir, projected);
                if (
                    projected.inFront &&
                    Number.isFinite(projected.x) &&
                    Number.isFinite(projected.y)
                ) {
                    drawPlus(context, projected.x, projected.y, 10, MAGENTA, 2);
                }
            }
        }

        const geofsRef = window.geofs;
        const runways = geofsRef && geofsRef.runways;
        if (!runways || typeof runways.getNearestRunway !== "function") return;
        const runway = runways.getNearestRunway(snapshot.attitude.lla);
        if (!runway) return;
        const threshold = pickNearestThreshold(runway, snapshot.attitude.lla);
        if (!threshold) return;
        projection.projectWorld(threshold, projected);
        if (
            projected.inFront &&
            Number.isFinite(projected.x) &&
            Number.isFinite(projected.y)
        ) {
            drawCross(context, projected.x, projected.y, 8, CYAN, 2);
        }
    }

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
        const snapshot = HMD.collectSnapshot(performance.now(), cfg);
        if (!snapshot.meta.valid) return;
        const frame = projection.buildFrameContext(viewer, snapshot, cfg);
        const registry = HMD.layerRegistry;
        if (draw) draw.update(cfg, snapshot);
        if (draw && registry && frame.cameraAllowed && frame.apertureVisible) {
            ctx.save();
            if (frame.mode !== "monitor") draw.clipAperture(ctx, frame.aperture);
            registry.render(ctx, snapshot, null, frame, draw, cfg);
            ctx.restore();
        }
        if (draw && registry && registry.hasFaults()) {
            registry.drawFaults(ctx, frame, draw);
        }
        if (cfg.calibration) drawCalibration(ctx, snapshot);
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
            cycleDisplayMode() {
                const next = HMD.nextDisplayMode(store.cfg.displayMode);
                store.set("displayMode", next);
            },
            designateNext() {
                // Track designation is wired in Phase 4. Consume the shortcut
                // now so a bound key cannot reach a GeoFS control.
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
        if (store) store.detach();
    }

    function handleConfigChange(key, value) {
        if (key === "enabled" && active) {
            if (value) activateSurface();
            else deactivateSurface();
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
            input: getUrl("scripts/hmd/input.js"),
            layers: getUrl("scripts/hmd/layers.js"),
            nav: getUrl("scripts/hmd/nav.js"),
            approach: getUrl("scripts/hmd/approach.js"),
        });

        if (
            typeof HMD.ConfigStore !== "function" ||
            typeof HMD.ProjectionService !== "function" ||
            typeof HMD.createInput !== "function" ||
            typeof HMD.collectSnapshot !== "function" ||
            typeof HMD.nextDisplayMode !== "function" ||
            typeof HMD.createDraw !== "function" ||
            !HMD.layerRegistry
        ) {
            console.error("[HMD] Core modules did not load.");
            return;
        }

        section = new window.BUIM("Helmet Mounted Display", PREFIX);
        store = new HMD.ConfigStore(section);
        projection = new HMD.ProjectionService();
        draw = HMD.createDraw();
        setupScratch();

        HMD.section = section;
        HMD.store = store;
        HMD.cfg = store.cfg;
        HMD.projection = projection;
        HMD.draw = draw;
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
