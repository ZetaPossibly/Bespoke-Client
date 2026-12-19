// Generic HUD Panel
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory();
    } else {
        root.createHudPanel = factory();
    }
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    const BASE_PANEL_STYLE = `
        position: fixed;
        background: rgba(0, 0, 0, 0.75);
        color: white;
        border-radius: 8px;
        font-family: 'Courier New', monospace;
        font-size: 13px;
        z-index: 9999;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4);
        user-select: none;
        opacity: 1;
        transition: opacity 0.3s;
        backdrop-filter: blur(5px);
    `;

    const FIELD_PANEL_STYLE = `
        padding: 6px 12px;
        display: flex;
        gap: 12px;
        align-items: center;
        cursor: pointer;
        white-space: nowrap;
    `;

    const STACK_PANEL_STYLE = `
        padding: 0;
        display: flex;
        flex-direction: column;
        cursor: pointer;
        overflow: hidden;
        min-width: 100px;
    `;

    const PANEL_STYLES = `
        .buim-hud-title {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 5px 10px;
            cursor: pointer;
            background: rgba(255, 255, 255, 0.1);
            font-size: 11px;
            letter-spacing: 0.05em;
            color: rgba(255, 255, 255, 0.8);
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        .buim-hud-title:hover {
            background: rgba(255, 255, 255, 0.15);
        }
        .buim-hud-toggle {
            font-size: 10px;
            display: inline-block;
            transition: transform 0.25s ease;
        }
        .buim-hud-toggle.collapsed {
            transform: rotate(-90deg);
        }
        .buim-hud-body {
            padding: 6px 12px;
            max-height: 500px;
            overflow: hidden;
            transition: max-height 0.25s ease, padding 0.25s ease;
        }
        .buim-hud-body.collapsed {
            max-height: 0;
            padding-top: 0;
            padding-bottom: 0;
        }
        .buim-hud-body.with-fields {
            display: flex;
            gap: 12px;
            align-items: center;
            white-space: nowrap;
        }
        .buim-hud-fields {
            display: flex;
            gap: 12px;
            align-items: center;
            white-space: nowrap;
        }
        .buim-hud-list {
            display: flex;
            flex-direction: column;
            gap: 1px;
            white-space: normal;
            line-height: 1.35;
        }
    `;

    function injectStyles() {
        if (document.getElementById("buim-hud-styles")) return;
        const style = document.createElement("style");
        style.id = "buim-hud-styles";
        style.textContent = PANEL_STYLES;
        document.head.appendChild(style);
    }

    function createField(label) {
        const container = document.createElement("div");
        container.style.display = "flex";
        container.style.alignItems = "center";
        container.style.gap = "4px";

        const labelSpan = document.createElement("span");
        labelSpan.textContent = label;
        labelSpan.style.color = "#aaa";
        labelSpan.style.fontSize = "12px";

        const valueSpan = document.createElement("span");
        valueSpan.className = "value";

        container.appendChild(labelSpan);
        container.appendChild(valueSpan);

        return {
            container,
            // Helper methods for the consumer
            setValue: (text) => {
                valueSpan.textContent = text;
            },
            setColor: (color) => {
                valueSpan.style.color = color;
            },
            resetColor: () => {
                valueSpan.style.color = "";
            },
            element: valueSpan,
        };
    }

    function createSeparator() {
        const sep = document.createElement("span");
        sep.textContent = "|";
        sep.style.color = "rgba(255, 255, 255, 0.3)";
        sep.style.margin = "0 2px";
        return sep;
    }

    return function createHudPanel({
        fields = {},
        title = "",
        items = null,
        collapsible = false,
        startCollapsed = false,
        clickToFade = true,
        onUpdate,
        interval = 200,
        cssText = "",
    }) {
        let panel = null;
        let timerId = null;
        let fieldHandles = {};

        const hasTitle = !!title;
        const hasItems = Array.isArray(items);
        const isStacked = hasTitle || hasItems;

        return {
            create() {
                if (panel) return;

                injectStyles();

                panel = document.createElement("div");
                panel.className = "buim-hud-panel";
                panel.style.cssText =
                    BASE_PANEL_STYLE +
                    (isStacked ? STACK_PANEL_STYLE : FIELD_PANEL_STYLE) +
                    cssText;

                if (clickToFade) {
                    panel.addEventListener("click", () => {
                        panel.style.opacity =
                            panel.style.opacity === "1" ? "0" : "1";
                    });
                }

                let body = panel;
                let toggleIcon = null;

                if (hasTitle) {
                    const header = document.createElement("div");
                    header.className = "buim-hud-title";

                    const titleText = document.createElement("span");
                    titleText.className = "buim-hud-title-text";
                    titleText.textContent = title;
                    header.appendChild(titleText);

                    if (collapsible) {
                        toggleIcon = document.createElement("span");
                        toggleIcon.className = "buim-hud-toggle";
                        toggleIcon.textContent = "▼";
                        header.appendChild(toggleIcon);

                        header.addEventListener("click", (e) => {
                            e.stopPropagation();
                            if (!body) return;
                            const collapsed =
                                body.classList.toggle("collapsed");
                            toggleIcon.classList.toggle(
                                "collapsed",
                                collapsed,
                            );
                        });
                    }

                    panel.appendChild(header);
                }

                if (isStacked) {
                    body = document.createElement("div");
                    body.className = "buim-hud-body";
                    panel.appendChild(body);

                    if (startCollapsed && collapsible) {
                        body.classList.add("collapsed");
                        if (toggleIcon) toggleIcon.classList.add("collapsed");
                    }
                }

                const entries = Object.entries(fields);
                if (entries.length) {
                    let fieldHost = body;
                    if (hasItems) {
                        fieldHost = document.createElement("div");
                        fieldHost.className = "buim-hud-fields";
                        body.appendChild(fieldHost);
                    } else if (hasTitle) {
                        body.classList.add("with-fields");
                    }

                    entries.forEach(([key, label], index) => {
                        const field = createField(label);
                        fieldHandles[key] = field;
                        fieldHost.appendChild(field.container);

                        if (index < entries.length - 1) {
                            fieldHost.appendChild(createSeparator());
                        }
                    });
                }

                if (hasItems) {
                    const list = document.createElement("div");
                    list.className = "buim-hud-list";
                    for (const item of items) {
                        const row = document.createElement("div");
                        row.className = "buim-hud-item";
                        if (item && typeof item === "object" && typeof item.nodeType === "number") {
                            row.appendChild(item);
                        } else {
                            row.textContent = String(item);
                        }
                        list.appendChild(row);
                    }
                    body.appendChild(list);
                }

                document.body.appendChild(panel);

                if (typeof onUpdate === "function") {
                    const tick = () => onUpdate(fieldHandles);
                    timerId = setInterval(tick, interval);
                    tick(); // Initial sync
                }
            },

            destroy() {
                if (timerId) {
                    clearInterval(timerId);
                    timerId = null;
                }
                if (panel) {
                    panel.remove();
                    panel = null;
                }
                fieldHandles = {};
            },

            getElement: () => panel,
            getFields: () => fieldHandles,
        };
    };
});
