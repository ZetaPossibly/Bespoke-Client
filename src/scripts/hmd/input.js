(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.inputLoaded) return;
    HMD.inputLoaded = true;

    const SHORTCUT_BINDINGS = [
        { key: "toggleHmd", action: "toggleHmd" },
        { key: "cycleDisplayMode", action: "cycleDisplayMode" },
        { key: "designateNext", action: "designateNext" },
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

    function createInput(options) {
        const cfg = options.cfg;
        const actions = options.actions || {};
        const isActive =
            typeof options.isActive === "function" ? options.isActive : () => true;
        let attached = false;
        let menuEl = null;

        // Stop key events from BUIM controls before they reach GeoFS's
        // document-level listeners. Native control handling has already run.
        function onMenuKeyEvent(e) {
            e.stopPropagation();
        }

        function onKeyDown(e) {
            if (!isActive()) return;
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
            window.removeEventListener("keydown", onKeyDown, true);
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
        };
    }

    HMD.createInput = createInput;
    HMD.matchesShortcut = matchesShortcut;
})();
