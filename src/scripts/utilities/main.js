/**
 *   window.BespokeUtilities.register({
 *       id:   "myUtility", // unique id
 *       name: "My Utility", // sub-heading text in the menu
 *       init(section) { ... }, // add rows, subscribe with section.on(...)
 *       setEnabled(enabled) { ... }, // optional, called when the section toggles
 *   });
 * Settings are stored as "utilities:<key>" in localStorage (BUIM does this).
 */
(function () {
    "use strict";

    const PREFIX = "utilities";

    const UTILITY_SCRIPTS = {
        chatFix: getUrl("scripts/utilities/chatFix.js"),
        spoilerArming: getUrl("scripts/utilities/spoilerArming.js"),
    };

    const utilities = [];
    const registeredIds = new Set();

    window.BespokeUtilities = {
        /** Adds a utility to the section. Called by each utility file. */
        register(utility) {
            if (
                !utility ||
                typeof utility.id !== "string" ||
                typeof utility.init !== "function"
            ) {
                console.error(
                    "[Utilities] A utility needs an id and an init(section) function.",
                    utility,
                );
                return;
            }
            if (registeredIds.has(utility.id)) return;
            registeredIds.add(utility.id);
            utilities.push(utility);
        },
        /** Registered utilities, in load order. */
        list: () => utilities.slice(),
        /** The BUIM section, or null before it is built. */
        section: null,
    };

    function callUtility(utility, method, arg) {
        if (typeof utility[method] !== "function") return;
        try {
            utility[method](arg);
        } catch (err) {
            console.error(`[Utilities] "${utility.id}" ${method} failed:`, err);
        }
    }

    function buildUi() {
        if (typeof window.BUIM !== "function") {
            console.error("[Utilities] BUIM was not loaded.");
            return;
        }

        const section = new window.BUIM("Utilities", PREFIX);
        window.BespokeUtilities.section = section;

        for (const utility of utilities) {
            const group = section.addCollapsible(utility.name || utility.id, { open: false });
            callUtility(utility, "init", group);
        }

        // The section checkbox covers every utility. Each utility also checks
        // its own row, because one section toggle cannot tell them apart.
        section.on("toggle", (enabled) => {
            for (const utility of utilities) callUtility(utility, "setEnabled", enabled);
        });

        for (const utility of utilities) callUtility(utility, "setEnabled", section.isEnabled);
    }

    (async () => {
        await loadScripts(UTILITY_SCRIPTS);
        buildUi();
    })();
})();
