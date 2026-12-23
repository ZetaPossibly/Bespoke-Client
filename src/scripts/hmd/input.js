(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.inputLoaded) return;
    HMD.inputLoaded = true;

    const POINTER_NOTICE = "POINTER LOCKED — USE CYCLE";
    const NOTICE_MS = 1800;

    const SHORTCUT_BINDINGS = [
        { key: "toggleHmd", action: "toggleHmd" },
        { key: "trafficNext", action: "trafficNext" },
        { key: "trafficPrev", action: "trafficPrev" },
        { key: "trafficNearest", action: "trafficNearest" },
        { key: "trafficClear", action: "trafficClear" },
        { key: "trafficPointer", action: "trafficPointer" },
    ];

    function matchesShortcut(e, stored) {
        const text = String(stored ?? "");
        if (text.length === 0 || text === "Unbound") return false;
        const parts = text.split("&,");
        if (parts.length === 1) {
            return e.key === parts[0] || e.code === parts[0];
        }
        const code = parts[0];
        const ctrl = parts[1];
        const shift = parts[2];
        const alt = parts[3];
        const meta = parts[4];
        return (
            e.code === code &&
            String(e.ctrlKey) === ctrl &&
            String(e.shiftKey) === shift &&
            String(e.altKey) === alt &&
            String(e.metaKey) === meta
        );
    }

    function isTypingTarget(target) {
        if (!target || typeof target !== "object") return false;
        if (target.id === "chatInput") return true;
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
        if (target.isContentEditable) return true;
        if (typeof target.closest === "function" && target.closest("#buim-menu")) {
            return true;
        }
        return false;
    }

    function currentTime() {
        return typeof performance !== "undefined" && typeof performance.now === "function"
            ? performance.now()
            : Date.now();
    }

    function createInput(options) {
        const cfg = options.cfg;
        const actions = options.actions || {};
        const isActive =
            typeof options.isActive === "function" ? options.isActive : () => true;
        const getTraffic =
            typeof options.getTraffic === "function"
                ? options.getTraffic
                : () => HMD.traffic;
        const getCanvas =
            typeof options.getCanvas === "function"
                ? options.getCanvas
                : () => document.getElementById("hmd-overlay-canvas");
        let attached = false;
        let menuEl = null;
        let pointerArmed = false;
        let pointerCanvas = null;
        let savedMouseOnHold = false;
        let hasSavedMouseOnHold = false;
        let pointerCameraMode = null;
        let noticeText = "";
        let noticeUntil = 0;

        function showNotice(text) {
            noticeText = text;
            noticeUntil = currentTime() + NOTICE_MS;
        }

        function getNotice(nowMs) {
            const now =
                typeof nowMs === "number" && Number.isFinite(nowMs)
                    ? nowMs
                    : currentTime();
            if (now >= noticeUntil) {
                noticeText = "";
                return "";
            }
            return noticeText;
        }

        function readCameraMode() {
            const geofsRef = window.geofs;
            const cam = geofsRef && geofsRef.camera;
            return cam && typeof cam.currentModeName === "string"
                ? cam.currentModeName
                : "";
        }

        function onCanvasClick(e) {
            if (!pointerArmed) return;
            e.preventDefault();
            e.stopPropagation();
            const canvas = pointerCanvas;
            if (!canvas || typeof canvas.getBoundingClientRect !== "function") return;
            const traffic = getTraffic();
            if (!traffic || typeof traffic.hitTest !== "function") return;
            const rect = canvas.getBoundingClientRect();
            const id = traffic.hitTest(e.clientX - rect.left, e.clientY - rect.top);
            if (id !== null && id !== undefined) {
                if (typeof traffic.selectById === "function") traffic.selectById(id);
                disarmPointer();
            }
        }

        function onCanvasContextMenu(e) {
            if (!pointerArmed) return;
            e.preventDefault();
            e.stopPropagation();
            disarmPointer();
        }

        function onCanvasMouseDown(e) {
            if (!pointerArmed) return;
            e.stopPropagation();
            if (e.button === 2) {
                e.preventDefault();
                disarmPointer();
            }
        }

        function disarmPointer() {
            if (!pointerArmed) return;
            pointerArmed = false;
            const canvas = pointerCanvas;
            pointerCanvas = null;
            if (canvas) {
                canvas.removeEventListener("click", onCanvasClick, true);
                canvas.removeEventListener("contextmenu", onCanvasContextMenu, true);
                canvas.removeEventListener("mousedown", onCanvasMouseDown, true);
                if (canvas.style) {
                    canvas.style.zIndex = "15";
                    canvas.style.pointerEvents = "none";
                    canvas.style.cursor = "";
                }
            }
            if (hasSavedMouseOnHold) {
                hasSavedMouseOnHold = false;
                const controls = window.controls;
                if (controls) controls.mouseOnHold = savedMouseOnHold;
            }
            pointerCameraMode = null;
        }

        function armPointer() {
            if (pointerArmed) return true;
            if (document.pointerLockElement !== null) {
                showNotice(POINTER_NOTICE);
                return false;
            }
            const canvas = getCanvas();
            if (!canvas || !canvas.style) return false;
            const controls = window.controls;
            if (controls && controls.mode === "mouse") {
                savedMouseOnHold = !!controls.mouseOnHold;
                hasSavedMouseOnHold = true;
                controls.mouseOnHold = true;
            } else {
                hasSavedMouseOnHold = false;
            }
            pointerArmed = true;
            pointerCanvas = canvas;
            pointerCameraMode = readCameraMode();
            canvas.style.zIndex = "40";
            canvas.style.pointerEvents = "auto";
            canvas.style.cursor = "crosshair";
            canvas.addEventListener("click", onCanvasClick, true);
            canvas.addEventListener("contextmenu", onCanvasContextMenu, true);
            canvas.addEventListener("mousedown", onCanvasMouseDown, true);
            return true;
        }

        function togglePointer() {
            if (pointerArmed) {
                disarmPointer();
                return false;
            }
            return armPointer();
        }

        function onCameraMode(mode) {
            const next = typeof mode === "string" ? mode : "";
            if (!pointerArmed || pointerCameraMode === null) {
                pointerCameraMode = next;
                return;
            }
            if (next !== pointerCameraMode) disarmPointer();
        }

        function onCameraChange() {
            if (pointerArmed) disarmPointer();
        }

        function onPointerLockChange() {
            if (document.pointerLockElement !== null && pointerArmed) {
                disarmPointer();
            }
        }

        // Stop key events from BUIM controls before they reach GeoFS's
        // document-level listeners. Native control handling has already run.
        function onMenuKeyEvent(e) {
            e.stopPropagation();
        }

        function onKeyDown(e) {
            if (!isActive()) return;
            if (pointerArmed && (e.key === "Escape" || e.code === "Escape")) {
                e.preventDefault();
                e.stopImmediatePropagation();
                disarmPointer();
                return;
            }
            if (e.repeat) return;
            if (isTypingTarget(e.target)) return;

            for (const binding of SHORTCUT_BINDINGS) {
                const handler = actions[binding.action];
                if (typeof handler !== "function") continue;
                if (!cfg.enabled && binding.action !== "toggleHmd") continue;
                if (!matchesShortcut(e, cfg[binding.key])) continue;
                e.preventDefault();
                e.stopImmediatePropagation();
                handler(e);
                return;
            }
        }

        function attach() {
            if (attached) return;
            attached = true;
            window.addEventListener("keydown", onKeyDown, true);
            document.addEventListener("pointerlockchange", onPointerLockChange);
            if (window.jQuery) {
                window.jQuery(document).on("cameraChange.hmdInput", onCameraChange);
            }
            menuEl = document.getElementById("buim-menu");
            if (menuEl) {
                menuEl.addEventListener("keydown", onMenuKeyEvent);
                menuEl.addEventListener("keyup", onMenuKeyEvent);
                menuEl.addEventListener("keypress", onMenuKeyEvent);
            }
        }

        function detach() {
            if (!attached) return;
            attached = false;
            disarmPointer();
            window.removeEventListener("keydown", onKeyDown, true);
            document.removeEventListener("pointerlockchange", onPointerLockChange);
            if (window.jQuery) {
                window.jQuery(document).off("cameraChange.hmdInput", onCameraChange);
            }
            noticeText = "";
            noticeUntil = 0;
            if (menuEl) {
                menuEl.removeEventListener("keydown", onMenuKeyEvent);
                menuEl.removeEventListener("keyup", onMenuKeyEvent);
                menuEl.removeEventListener("keypress", onMenuKeyEvent);
                menuEl = null;
            }
        }

        return {
            attach,
            detach,
            isAttached: () => attached,
            matchesShortcut,
            armPointer,
            disarmPointer,
            togglePointer,
            isPointerArmed: () => pointerArmed,
            getNotice,
            onCameraMode,
        };
    }

    HMD.createInput = createInput;
    HMD.matchesShortcut = matchesShortcut;
})();
