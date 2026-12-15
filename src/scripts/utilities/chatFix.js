/**
 * Utility: Chat Fix
 * -----------------
 * Adds a keybind that opens the GeoFS chat input. The handler parameter is
 * named `section` so the game's global `ui` stays visible inside it.
 */
(function () {
    "use strict";

    window.BespokeUtilities.register({
        id: "chatFix",
        name: "Chat Fix",
        init(section) {
            section.addItem("Enable", "chatFixEnabled", "checkbox", true);
            section.addShortcut(
                "Chat Keybind",
                "keybind",
                "KeyT&,false&,false&,false&,false",
                function () {
                    if (!section.isEnabled || !section.getBool("chatFixEnabled")) return;
                    ui.chat.showInput();
                },
            );
        },
    });
})();
