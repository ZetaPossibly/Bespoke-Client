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
