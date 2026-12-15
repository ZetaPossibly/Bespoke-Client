/**
 * BUIM — Bespoke User Interface Manager
 * An Eschaton Project. Made by Zeta.
 */
(async function () {
    const response = await fetch(getUrl("helpers/buim/style.css"));
    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }
    const MENU_STYLES = await response.text();

    window.BUIM = (() => {
        // Keys are prefixed with the section prefix, so sections cannot collide.
        const Store = {
            get(key) {
                return localStorage.getItem(key);
            },
            set(key, value) {
                localStorage.setItem(key, String(value));
            },
            getOrDefault(key, defaultValue) {
                const value = this.get(key);
                if (value === null) {
                    this.set(key, defaultValue);
                    return String(defaultValue);
                }
                return value;
            },
            getBool(key, defaultValue = false) {
                return this.getOrDefault(key, defaultValue) === "true";
            },
        };

        class MicroEmitter {
            #listeners = new Map();

            on(event, fn) {
                const list = this.#listeners.get(event) ?? [];
                list.push(fn);
                this.#listeners.set(event, list);
                return () => this.off(event, fn);
            }

            off(event, fn) {
                const list = this.#listeners.get(event);
                if (list) this.#listeners.set(event, list.filter((f) => f !== fn));
            }

            emit(event, data) {
                (this.#listeners.get(event) ?? []).forEach((fn) => fn(data));
            }
        }

        let _menuEl = null;
        let _isOpen = true;
        let _isBootstrapped = false;

        const _emitter = new MicroEmitter();

        function toCamel(str) {
            return str.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        }

        function el(tag, attrs = {}, ...children) {
            const node = document.createElement(tag);
            for (const [k, v] of Object.entries(attrs)) {
                if (k === "className") {
                    node.className = v;
                } else if (k.startsWith("data-")) {
                    node.dataset[toCamel(k.slice(5))] = v;
                } else {
                    node[k] = v;
                }
            }
            for (const child of children) {
                if (child == null) continue;
                node.append(
                    typeof child === "string"
                        ? document.createTextNode(child)
                        : child,
                );
            }
            return node;
        }

        function injectStyles() {
            if (document.getElementById("buim-styles")) return;
            const style = el("style", {
                id: "buim-styles",
                textContent: MENU_STYLES,
            });
            document.head.appendChild(style);
        }

        function waitForEl(selector) {
            return new Promise((resolve) => {
                const existing = document.querySelector(selector);
                if (existing) return resolve(existing);
                const obs = new MutationObserver(() => {
                    const found = document.querySelector(selector);
                    if (found) {
                        obs.disconnect();
                        resolve(found);
                    }
                });
                obs.observe(document.body, { childList: true, subtree: true });
            });
        }

        function bootstrapMenu() {
            if (_isBootstrapped) return;
            _isBootstrapped = true;

            injectStyles();

            _menuEl = el("div", {
                id: "buim-menu",
                className: "buim-menu",
            });

            // Header
            const header = el(
                "div",
                { className: "buim-menu-header" },
                el("h3", { className: "buim-menu-title" }, "Bespoke Client"),
                el(
                    "p",
                    { className: "buim-menu-subtitle" },
                    "An Eschaton Project · Made by Zeta ",
                    el(
                        "a",
                        { href: "https://tally.so/r/BzYANK", target: "_blank" },
                        "Give Feedback",
                    ),
                ),
            );
            _menuEl.appendChild(header);
            document.body.appendChild(_menuEl);

            // Waits for geofs to build the bottom bar
            waitForEl(".geofs-ui-bottom").then((bottomBar) => {
                const btn = el("div", {
                    id: "buim-open-btn",
                    className: "mdl-button mdl-js-button geofs-f-standard-ui",
                    textContent: "BESPOKE",
                });
                btn.addEventListener("click", toggleMenu);
                bottomBar.appendChild(btn);

                bottomBar.addEventListener("click", (e) => {
                    const div = e.target.closest("div");
                    if (div && div.id === "buim-open-btn") {
                        ui.collapseLeft();
                    }
                });
            });
        }

        function toggleMenu(o) {
            _isOpen = typeof o === "boolean" ? o : !_isOpen;

            _menuEl.style.display = _isOpen ? "block" : "none";

            _emitter.emit(_isOpen ? "menu:open" : "menu:close");
        }

        ui.expandLeft = function () {
            $("body").addClass("geofs-expand-left");
            geofs.handleResize();
            toggleMenu(false);
        };

        // Shortcuts are stored as "code&,ctrl&,shift&,alt&,meta".
        function formatShortcut(stored) {
            const parts = stored.split("&,");
            if (parts.length === 1) return parts[0]; // legacy plain-key format
            const [code, ctrl, shift, alt, meta] = parts;
            return [
                ctrl === "true" ? "Ctrl+" : "",
                shift === "true" ? "Shift+" : "",
                alt === "true" ? "Alt+" : "",
                meta === "true" ? "Meta+" : "",
                code,
            ].join("");
        }

        function encodeShortcut(e) {
            const mods = ["control", "shift", "alt", "meta"];
            const isModKey = mods.some((m) => e.code.toLowerCase().includes(m));
            return [
                e.code,
                isModKey ? e.code.toLowerCase().includes("control") : e.ctrlKey,
                isModKey ? e.code.toLowerCase().includes("shift") : e.shiftKey,
                isModKey ? e.code.toLowerCase().includes("alt") : e.altKey,
                isModKey ? e.code.toLowerCase().includes("meta") : e.metaKey,
            ].join("&,");
        }

        function shortcutMatches(e, stored) {
            const parts = stored.split("&,");
            if (parts.length === 1)
                return e.key === parts[0] || e.code === parts[0];
            const [code, ctrl, shift, alt, meta] = parts;
            return (
                e.code === code &&
                e.ctrlKey.toString() === ctrl &&
                e.shiftKey.toString() === shift &&
                e.altKey.toString() === alt &&
                e.metaKey.toString() === meta
            );
        }

        class Section {
            #prefix;
            #name;
            #defaults = [];
            #bodyEl = null;
            #enableCheckbox = null;

            constructor(name, prefix) {
                if (!prefix || !name)
                    throw new Error("BUIM: name and prefix are required.");
                this.#name = name;
                this.#prefix = prefix;

                bootstrapMenu(); // idempotent
                this.#buildSection();

                // Ensure the enabled flag has a default
                Store.getOrDefault(this.#key("Enabled"), "true");
            }

            #key(lsName) {
                return this.#prefix + ":" + lsName;
            }

            #buildSection() {
                // Enable checkbox — stop click from bubbling so toggle still fires
                this.#enableCheckbox = el("input", {
                    type: "checkbox",
                    className: "buim-enable-checkbox",
                });
                this.#enableCheckbox.checked = Store.getBool(
                    this.#key("Enabled"),
                    true,
                );

                this.#enableCheckbox.addEventListener("click", (e) => {
                    e.stopPropagation();
                });

                this.#enableCheckbox.addEventListener("change", (e) => {
                    e.stopPropagation(); // don't collapse the section
                    Store.set(this.#key("Enabled"), e.target.checked);
                    _emitter.emit(`${this.#prefix}:toggle`, e.target.checked);
                });

                const title = el(
                    "h5",
                    { className: "buim-section-title" },
                    this.#name,
                );

                const arrow = el("span", {
                    className: "buim-section-arrow",
                    textContent: "▸",
                });

                const header = el(
                    "div",
                    { className: "buim-section-header" },
                    this.#enableCheckbox,
                    title,
                    arrow,
                );

                this.#bodyEl = el("div", { className: "buim-section-body" });

                const resetBtn = el("button", {
                    className: "buim-btn buim-btn-reset",
                    textContent: "RESET & REFRESH",
                });
                resetBtn.addEventListener("click", () => this.#resetDefaults());

                this.#bodyEl.appendChild(resetBtn);

                const section = el(
                    "div",
                    { className: "buim-section" },
                    header,
                    this.#bodyEl,
                );

                header.addEventListener("click", () => {
                    const open = this.#bodyEl.classList.toggle("open");
                    arrow.textContent = open ? "▾" : "▸";
                });

                _menuEl.appendChild(section);
            }

            // The reset button always stays last.
            #appendToBody(node) {
                const resetBtn = this.#bodyEl.querySelector(".buim-btn-reset");
                this.#bodyEl.insertBefore(node, resetBtn);
            }

            #resetDefaults() {
                for (const { key, defaultValue } of this.#defaults) {
                    Store.set(key, defaultValue);
                    const elem = document.getElementById(key);
                    if (!elem) continue;
                    if (elem.type === "checkbox") {
                        elem.checked =
                            defaultValue === "true" || defaultValue === true;
                    } else {
                        elem.value = defaultValue;
                    }
                    _emitter.emit(`${elem.id}:change`);
                }
                _emitter.emit(`${this.#prefix}:reset`);

                for (const key in localStorage) {
                    if (
                        key.substring(0, this.#prefix.length + 1) ==
                        this.#prefix + ":"
                    ) {
                        localStorage.removeItem(key);
                    }
                }
                window.location.reload();
            }

            // Built-in events: "toggle" (enabled checkbox changed) and "reset".
            on(event, fn) {
                return _emitter.on(`${this.#prefix}:${event}`, fn);
            }

            emit(event, data) {
                _emitter.emit(`${this.#prefix}:${event}`, data);
            }

            addItem(description, lsName, type = "text", defaultValue = "") {
                const key = this.#key(lsName);
                const stored = Store.getOrDefault(key, defaultValue);

                this.#defaults.push({
                    key,
                    defaultValue: String(defaultValue),
                });

                const input = el("input", {
                    id: key,
                    type,
                    className:
                        type === "checkbox" ? "buim-checkbox" : "buim-input",
                });

                if (type !== "checkbox") {
                    ["keydown", "keyup", "keypress"].forEach((eventType) => {
                        input.addEventListener(eventType, (e) =>
                            e.stopPropagation(),
                        );
                    });
                }

                if (type === "checkbox") {
                    input.checked = stored === "true";
                } else {
                    input.value = stored;
                }

                input.addEventListener("change", () => {
                    const value =
                        type === "checkbox" ? input.checked : input.value;
                    Store.set(key, value);
                    _emitter.emit(`${key}:change`, value);
                });

                const label = el(
                    "label",
                    { className: "buim-label", htmlFor: key },
                    description,
                );
                const row = el("div", { className: "buim-row" }, label, input);
                this.#appendToBody(row);
                return this;
            }

            addDropdown(description, lsName, options, defaultValue) {
                const key = this.#key(lsName);
                const firstVal = Object.values(options)[0] ?? "";
                const stored = Store.getOrDefault(
                    key,
                    defaultValue ?? firstVal,
                );

                this.#defaults.push({
                    key,
                    defaultValue: String(defaultValue ?? firstVal),
                });

                const select = el("select", {
                    id: key,
                    className: "buim-select",
                });
                for (const [label, value] of Object.entries(options)) {
                    select.appendChild(el("option", { value }, label));
                }
                select.value = stored;

                select.addEventListener("change", () => {
                    Store.set(key, select.value);
                    _emitter.emit(`${key}:change`, select.value);
                });

                const label = el(
                    "label",
                    { className: "buim-label", htmlFor: key },
                    description,
                );
                const row = el("div", { className: "buim-row" }, label, select);
                this.#appendToBody(row);
                return this;
            }

            addButton(label, onClick) {
                const btn = el("button", {
                    className: "buim-btn",
                    textContent: label,
                });
                btn.addEventListener("click", onClick);
                const row = el("div", { className: "buim-row" }, btn);
                this.#appendToBody(row);
                return this;
            }

            addSubHeading(text) {
                const subheading = el(`label`, {
                    textContent: text,
                    className: "buim-header",
                });
                const row = el("div", { className: "buim-row" }, subheading);
                this.#appendToBody(row);
                return this;
            }

            addShortcut(description, lsName, defaultValue, onKeyDown, onKeyUp) {
                const key = this.#key(lsName);
                const stored = Store.getOrDefault(key, defaultValue);
                this.#defaults.push({ key, defaultValue });

                const btn = el("button", {
                    id: key,
                    className: "buim-shortcut-btn",
                    textContent: formatShortcut(stored),
                });

                // Click starts listening for a new key
                btn.addEventListener("click", () => {
                    if (btn.classList.contains("listening")) return;
                    btn.classList.add("listening");
                    btn.textContent = "Press any key…";

                    const capture = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const encoded = encodeShortcut(e);
                        Store.set(key, encoded);
                        btn.textContent = formatShortcut(encoded);
                        btn.classList.remove("listening");
                    };
                    document.addEventListener("keyup", capture, {
                        capture: true,
                        once: true,
                    });
                });

                document.addEventListener("keydown", (e) => {
                    const target = e.target;
                    const isTyping =
                        target.tagName === "INPUT" ||
                        target.tagName === "TEXTAREA" ||
                        target.tagName === "SELECT" ||
                        target.isContentEditable;
                    if (isTyping || !this.isEnabled) return;
                    if (!shortcutMatches(e, Store.get(key) ?? defaultValue)) return;
                    if (e.repeat) return;
                    onKeyDown(e);
                    e.preventDefault();
                    e.stopPropagation();
                });
                if (onKeyUp) {
                    document.addEventListener("keyup", (e) => {
                        if (shortcutMatches(e, Store.get(key) ?? defaultValue))
                            onKeyUp(e);
                    });
                }

                const label = el(
                    "label",
                    { className: "buim-label" },
                    description,
                );
                const row = el("div", { className: "buim-row" }, label, btn);
                this.#appendToBody(row);
                return this;
            }

            get(lsName) {
                return Store.get(this.#key(lsName));
            }

            getBool(lsName) {
                return Store.getBool(this.#key(lsName));
            }

            // Also syncs the input element, if one exists for this key.
            set(lsName, value) {
                const key = this.#key(lsName);
                Store.set(key, value);
                const elem = document.getElementById(key);
                if (!elem) return;
                if (elem.type === "checkbox")
                    elem.checked = value === "true" || value === true;
                else elem.value = value;
            }

            get isEnabled() {
                return Store.getBool(this.#key("Enabled"), true);
            }
        }

        // The class IS the public API; attach menu-level helpers to it.
        Section.on = (event, fn) => _emitter.on(event, fn);
        Section.emit = (event, data) => _emitter.emit(event, data);
        Section.toggle = () => {
            if (_isBootstrapped) toggleMenu();
        };

        document.addEventListener(
            "DOMContentLoaded",
            () => document.dispatchEvent(new CustomEvent("BUIMLoaded", { bubbles: true })),
            { once: true },
        );

        return Section;
    })();
})();
