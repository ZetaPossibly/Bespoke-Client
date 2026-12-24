/**
 * BUIM — Bespoke User Interface Manager
 * An Eschaton Project. Made by Zeta.
 */
(function () {
    let MENU_STYLES = null;
    let applyLoadedStyles = null;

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
                const value = this.get(key);
                if (value === null) return defaultValue;
                return value === "true";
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

        const _prefixes = new Set();
        let _sectionCount = 0;
        let _menuEl = null;
        let _menuBodyEl = null;
        let _ioEl = null;
        let _isOpen = true;
        let _isBootstrapped = false;
        let _pendingIntro = null;
        let _menuAnimation = null;

        const _emitter = new MicroEmitter();

        function toCamel(str) {
            return str.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        }

        function readCssTime(element, property, fallback) {
            const raw = getComputedStyle(element).getPropertyValue(property).trim();
            if (!raw) return fallback;
            const value = parseFloat(raw);
            if (!Number.isFinite(value)) return fallback;
            return raw.endsWith("ms") ? value : value * 1000;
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

        const ICONS = {
            chevron: ["M9 6l6 6-6 6"],
            close: ["M6 6l12 12", "M18 6 6 18"],
            search: ["M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z", "M21 21l-4.3-4.3"],
        };

        function createIcon(name, className = "buim-icon") {
            const ns = "http://www.w3.org/2000/svg";
            const svg = document.createElementNS(ns, "svg");
            svg.setAttribute("viewBox", "0 0 24 24");
            svg.setAttribute("class", className);
            svg.setAttribute("aria-hidden", "true");
            svg.setAttribute("focusable", "false");
            for (const d of ICONS[name]) {
                const path = document.createElementNS(ns, "path");
                path.setAttribute("d", d);
                path.setAttribute("fill", "none");
                path.setAttribute("stroke", "currentColor");
                path.setAttribute("stroke-width", "1.5");
                path.setAttribute("stroke-linecap", "round");
                path.setAttribute("stroke-linejoin", "round");
                path.setAttribute("vector-effect", "non-scaling-stroke");
                svg.appendChild(path);
            }
            return svg;
        }

        function createDiscordIcon() {
            const ns = "http://www.w3.org/2000/svg";
            const svg = document.createElementNS(ns, "svg");
            svg.setAttribute("viewBox", "0 0 24 24");
            svg.setAttribute("class", "buim-menu-discord-icon");
            svg.setAttribute("aria-hidden", "true");
            svg.setAttribute("focusable", "false");
            const path = document.createElementNS(ns, "path");
            path.setAttribute("fill", "currentColor");
            path.setAttribute(
                "d",
                "M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z",
            );
            svg.appendChild(path);
            return svg;
        }

        function stopKeyPropagation(input) {
            ["keydown", "keyup", "keypress"].forEach((eventType) => {
                input.addEventListener(eventType, (e) => e.stopPropagation());
            });
        }

        function setDisclosure(header, body, arrow, open) {
            body.classList.toggle("open", open);
            arrow.classList.toggle("is-open", open);
            header.setAttribute("aria-expanded", String(open));
        }

        function makeDisclosure(header, onToggle) {
            header.tabIndex = 0;
            header.setAttribute("role", "button");
            header.setAttribute("aria-expanded", "false");
            header.addEventListener("click", onToggle);
            header.addEventListener("keydown", (e) => {
                if (e.target !== header) return;
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                e.stopPropagation();
                onToggle();
            });
        }

        function normalizeHex(raw) {
            const match = /^#?([0-9a-f]{6})$/i.exec(String(raw ?? "").trim());
            return match ? "#" + match[1].toLowerCase() : null;
        }

        function injectStyles() {
            if (document.getElementById("buim-styles") || MENU_STYLES === null) return;
            document.head.appendChild(
                el("style", { id: "buim-styles", textContent: MENU_STYLES }),
            );
            _pendingIntro?.();
            _pendingIntro = null;
        }
        applyLoadedStyles = injectStyles;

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

        function setupMenuTitle(header) {
            const title = header.querySelector(".buim-menu-title");
            const mainTitle = title.querySelector(".buim-menu-title-main");
            const subTitle = title.querySelector(".buim-menu-title-sub");

            mainTitle.textContent = "";
            for (const word of ["BY ZETA", "BESPOKE", "ZETA"]) {
                const wordEl = document.createElement("span");
                const slug = word.toLowerCase().replace(/\s+/g, "-");
                wordEl.className = `buim-title-word buim-title-word-${slug}`;
                wordEl.setAttribute("aria-hidden", "true");
                [...word].forEach((letter, index) => {
                    const letterEl = el("span", {
                        className: "buim-title-letter",
                        textContent: letter === " " ? "\u00a0" : letter,
                    });
                    letterEl.style.setProperty("--letter-index", `${index}`);
                    wordEl.appendChild(letterEl);
                });
                mainTitle.appendChild(wordEl);
            }
            mainTitle.setAttribute("aria-label", "BY ZETA");
            return { mainTitle, subTitle };
        }

        function setupMenuHover(header, mainTitle, subTitle) {
            const phrases = [
                "the best dev",
                "too lovely",
                "made bespoke client <3",
                "quite goated",
                "somewhat based",
                "immensely chill"
            ];
            let phraseIndex = 0;
            let phraseTimer = null;
            let enabled = false;

            function stopPhrases() {
                clearInterval(phraseTimer);
                phraseTimer = null;
                phraseIndex = 0;
            }

            function animateBackToBespoke() {
                if (!enabled) return;
                stopPhrases();
                subTitle.classList.remove("is-cycling");
                subTitle.textContent = "CLIENT";
                mainTitle.classList.remove("is-showing-zeta");
                mainTitle.setAttribute("aria-label", "BESPOKE");
            }

            function animatePhrase() {
                subTitle.classList.remove("is-cycling");
                void subTitle.offsetWidth;
                subTitle.textContent = phrases[phraseIndex];
                subTitle.classList.add("is-cycling");
            }

            header.addEventListener("mouseenter", () => {
                if (!enabled || phraseTimer) return;
                mainTitle.classList.add("is-showing-zeta");
                mainTitle.setAttribute("aria-label", "ZETA");
                phraseIndex = 0;
                subTitle.textContent = phrases[phraseIndex];
                subTitle.classList.add("is-cycling");
                phraseTimer = setInterval(() => {
                    phraseIndex = (phraseIndex + 1) % phrases.length;
                    animatePhrase();
                }, 1000);
            });
            header.addEventListener("mouseleave", animateBackToBespoke);

            return {
                enable() {
                    enabled = true;
                },
                disable() {
                    enabled = false;
                    stopPhrases();
                },
            };
        }

        function setupMenuAnimation(menu, mainTitle, subTitle, hover) {
            let introStarted = false;
            let introRun = 0;
            let introTimers = [];
            let clientCleanup = null;
            let cancelReveal = null;

            function stopPending() {
                introRun++;
                introTimers.forEach(clearTimeout);
                introTimers = [];
                if (clientCleanup) clientCleanup();
                subTitle.classList.remove("is-entering");
            }

            function resetTitle() {
                mainTitle.classList.remove("is-intro", "is-showing-zeta");
                mainTitle.setAttribute("aria-label", "BESPOKE");
                subTitle.classList.remove("is-cycling", "is-entering");
                subTitle.textContent = "CLIENT";
            }

            function resetLayout() {
                if (cancelReveal) cancelReveal();
                menu.classList.remove("is-revealing", "is-measuring", "is-starting");
                menu.classList.add("is-compact");
                menu.style.height = "";
                menu.scrollTop = 0;
            }

            function startClientEntry(onComplete) {
                const run = introRun;
                subTitle.classList.remove("is-entering");
                void subTitle.offsetWidth;
                subTitle.classList.add("is-entering");

                let done = false;
                let fallbackTimer = null;

                function cleanup() {
                    subTitle.removeEventListener("animationend", onAnimationEnd);
                    clearTimeout(fallbackTimer);
                    if (clientCleanup === cleanup) clientCleanup = null;
                }

                function finish() {
                    if (done) return;
                    done = true;
                    cleanup();
                    if (run === introRun) onComplete();
                }

                function onAnimationEnd(e) {
                    if (e.target === subTitle && e.animationName === "buim-title-enter") {
                        finish();
                    }
                }

                clientCleanup = cleanup;
                subTitle.addEventListener("animationend", onAnimationEnd);
                fallbackTimer = setTimeout(
                    finish,
                    readCssTime(subTitle, "--buim-client-enter", 1000) + 150,
                );
            }

            function reveal(onSettled) {
                if (!_isOpen) return;
                if (cancelReveal) cancelReveal();

                const styles = getComputedStyle(menu);
                const paddingY =
                    parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom);

                menu.classList.remove("is-revealing", "is-measuring");
                menu.classList.add("is-compact");
                menu.style.height = "";
                menu.scrollTop = 0;
                const compactHeight = menu.getBoundingClientRect().height;

                // Measure the full layout without starting entrance animations.
                menu.classList.add("is-measuring");
                menu.classList.remove("is-compact");
                const fullHeight = menu.getBoundingClientRect().height;
                menu.classList.remove("is-measuring");
                menu.classList.add("is-compact");

                menu.style.height = `${Math.max(0, compactHeight - paddingY)}px`;
                void menu.offsetHeight;

                let settled = false;
                let fallbackTimer = null;

                function cleanup() {
                    menu.removeEventListener("transitionend", onTransitionEnd);
                    clearTimeout(fallbackTimer);
                    if (cancelReveal === cancel) cancelReveal = null;
                }

                function finish() {
                    if (settled) return;
                    settled = true;
                    cleanup();
                    menu.classList.remove("is-revealing", "is-measuring", "is-starting");
                    menu.style.height = "";
                    if (typeof onSettled === "function") onSettled();
                }

                function cancel() {
                    if (settled) return;
                    settled = true;
                    cleanup();
                }

                function onTransitionEnd(e) {
                    if (e.target === menu && e.propertyName === "height") finish();
                }

                cancelReveal = cancel;
                menu.addEventListener("transitionend", onTransitionEnd);
                fallbackTimer = setTimeout(
                    finish,
                    readCssTime(menu, "--buim-reveal", 700) + 150,
                );

                menu.classList.add("is-revealing");
                menu.classList.remove("is-compact");
                menu.style.height = `${Math.max(0, fullHeight - paddingY)}px`;

                if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                    finish();
                }
            }

            function playIntro() {
                if (introStarted) return;
                introStarted = true;
                if (!_isOpen) return;

                hover.disable();
                stopPending();
                const run = introRun;
                mainTitle.classList.add("is-intro");
                mainTitle.setAttribute("aria-label", "BY ZETA");

                const hold = readCssTime(menu, "--buim-intro-hold", 900);
                introTimers.push(setTimeout(() => {
                    if (run !== introRun) return;
                    mainTitle.classList.remove("is-intro");
                    mainTitle.setAttribute("aria-label", "BESPOKE");
                    startClientEntry(() => {
                        reveal(() => {
                            if (run === introRun) hover.enable();
                        });
                        subTitle.classList.remove("is-entering");
                    });
                }, hold));
            }

            function playReopen() {
                hover.disable();
                stopPending();
                const run = introRun;
                resetTitle();

                let clientSettled = false;
                let revealSettled = false;
                function checkDone() {
                    if (run === introRun && clientSettled && revealSettled) {
                        hover.enable();
                    }
                }

                reveal(() => {
                    revealSettled = true;
                    checkDone();
                });
                startClientEntry(() => {
                    subTitle.classList.remove("is-entering");
                    clientSettled = true;
                    checkDone();
                });
            }

            function reset() {
                hover.disable();
                stopPending();
                resetTitle();
                resetLayout();
            }

            return { playIntro, playReopen, reset };
        }

        function prefixOf(key) {
            const colon = key.indexOf(":");
            return colon === -1 ? null : key.slice(0, colon);
        }

        function getSettingKeys() {
            const keys = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (_prefixes.has(prefixOf(key))) keys.push(key);
            }
            return keys;
        }

        function exportSettings() {
            const settings = {};
            for (const key of getSettingKeys()) {
                settings[key] = localStorage.getItem(key);
            }

            const blob = new Blob([JSON.stringify(settings, null, 2)], {
                type: "application/json",
            });
            const url = URL.createObjectURL(blob);
            const link = el("a", {
                href: url,
                download: "bespoke-client-settings.json",
            });
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        }

        async function importSettings(file) {
            let settings;
            try {
                settings = JSON.parse((await file.text()).replace(/^\uFEFF/, ""));
            } catch {
                alert("Could not read settings file. It must be valid JSON.");
                return;
            }

            if (
                !settings ||
                typeof settings !== "object" ||
                Array.isArray(settings) ||
                !Object.entries(settings).every(
                    ([key, value]) =>
                        _prefixes.has(prefixOf(key)) &&
                        ["string", "number", "boolean"].includes(typeof value),
                )
            ) {
                alert("This file does not contain valid Bespoke Client settings.");
                return;
            }

            if (
                !window.confirm(
                    "Replace all current settings with the settings from this file? The page will reload.",
                )
            ) {
                return;
            }

            for (const key of getSettingKeys()) {
                localStorage.removeItem(key);
            }
            for (const [key, value] of Object.entries(settings)) {
                localStorage.setItem(key, String(value));
            }
            window.location.reload();
        }

        function createSettingsIo() {
            const exportBtn = el("button", {
                className: "buim-btn",
                textContent: "Export",
            });
            exportBtn.addEventListener("click", exportSettings);

            const importBtn = el("button", {
                className: "buim-btn",
                textContent: "Import",
            });
            // const fileInput = el("input", {
            //     type: "file",
            //     accept: ".json,.txt,application/json,text/plain",
            //     className: "buim-file-input",
            // });
            // importBtn.addEventListener("click", () => fileInput.click());
            // fileInput.addEventListener("change", async () => {
            //     const file = fileInput.files[0];
            //     if (!file) return;
            //     await importSettings(file);
            //     fileInput.value = "";
            // });

            return el(
                "div",
                { className: "buim-settings-io" },
                el(
                    "div",
                    { className: "buim-row buim-button-row" },
                    exportBtn,
                    importBtn,
                ),
                // fileInput,
            );
        }

        function bootstrapMenu() {
            if (_isBootstrapped) return;
            _isBootstrapped = true;

            injectStyles();

            _menuEl = el("div", {
                id: "buim-menu",
                className: "buim-menu is-compact is-starting",
            });

            // Header
            const header = el(
                "div",
                { className: "buim-menu-header" },
                el(
                    "h3",
                    { className: "buim-menu-title" },
                    el("span", { className: "buim-menu-title-main is-intro" }, "BESPOKE"),
                    el(
                        "span",
                        { className: "buim-menu-title-sub" },
                        "CLIENT",
                    ),
                ),
                el(
                    "p",
                    { className: "buim-menu-subtitle" },
                    el(
                        "span",
                        { className: "buim-menu-tagline-text" },
                        el(
                            "span",
                            { className: "buim-menu-tagline-default" },
                            "An Eschaton Project",
                            createDiscordIcon(),
                        ),
                        el(
                            "span",
                            { className: "buim-menu-tagline-hover" },
                            "Discord Server Soon?",
                        ),
                    ),
                    el("br"),
                    el(
                        "a",
                        { href: "https://tally.so/r/BzYANK", target: "_blank" },
                        "Feedback?",
                    ),
                    " - ",
                    el(
                        "a",
                        { href: "https://github.com/ZetaPossibly/Bespoke-Client/blob/main/main.user.js", target: "_blank" },
                        "Share?",
                    ),
                ),
            );
            _menuEl.appendChild(header);
            _menuBodyEl = el("div", { className: "buim-menu-body" });
            _menuEl.appendChild(_menuBodyEl);
            _ioEl = createSettingsIo();
            _menuBodyEl.appendChild(_ioEl);
            document.body.appendChild(_menuEl);

            const { mainTitle, subTitle } = setupMenuTitle(header);
            const hover = setupMenuHover(header, mainTitle, subTitle);
            _menuAnimation = setupMenuAnimation(_menuEl, mainTitle, subTitle, hover);
            if (document.getElementById("buim-styles")) {
                _menuAnimation.playIntro();
            } else {
                _pendingIntro = () => _menuAnimation.playIntro();
            }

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
            const wasOpen = _isOpen;
            _isOpen = typeof o === "boolean" ? o : !_isOpen;

            _menuEl.style.display = _isOpen ? "block" : "none";
            if (_isOpen) {
                if (!wasOpen) {
                    if (document.getElementById("buim-styles")) {
                        _menuAnimation?.playReopen();
                    } else {
                        _pendingIntro = () => _menuAnimation?.playReopen();
                    }
                }
            } else if (wasOpen) {
                _menuAnimation?.reset();
                _pendingIntro = null;
            }
            document.dispatchEvent(
                new CustomEvent("buim:menu-toggle", {
                    detail: { open: _isOpen },
                }),
            );

            _emitter.emit(_isOpen ? "menu:open" : "menu:close");
        }

        ui.expandLeft = function () {
            $("body").addClass("geofs-expand-left");
            geofs.handleResize();
            toggleMenu(false);
        };

        // Shortcuts are stored as "code&,ctrl&,shift&,alt&,meta".
        const SHORTCUT_UNBOUND = "Unbound";

        function formatShortcut(stored) {
            const parts = String(stored).split("&,");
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
            const text = String(stored ?? "");
            if (text.length === 0 || text === SHORTCUT_UNBOUND) return false;
            const parts = text.split("&,");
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
            #options;
            #rememberOpen = false;
            #openPrefs = {};
            #searchQuery = "";
            #emptyEl = null;
            #records = [];
            #rows = new Map();
            #groups = [];
            #containers = new Map();
            #bodyState = null;
            #sectionArrow = null;
            #sectionHeader = null;
            #defaults = [];
            #controls = new Map();
            #bodyEl = null;
            #sectionEl = null;
            #enableCheckbox = null;

            constructor(name, prefix, options = {}) {
                if (!prefix || !name)
                    throw new Error("BUIM: name and prefix are required.");
                this.#name = name;
                this.#prefix = prefix;
                this.#options = options || {};
                this.#rememberOpen = this.#options.rememberOpen === true;
                if (this.#rememberOpen) {
                    this.#openPrefs = this.#readOpenPrefs();
                }
                _prefixes.add(prefix);

                bootstrapMenu(); // idempotent
                this.#buildSection();
                if (this.#options.search) this.#installSearch();
                if (this.#rememberOpen) this.#restorePanelOpen();

                // Ensure the enabled flag has a default
                Store.getOrDefault(this.#key("Enabled"), "true");
            }

            #key(lsName) {
                return this.#prefix + ":" + lsName;
            }

            #register(key, defaultValue, sync) {
                this.#defaults.push({
                    key,
                    defaultValue: String(defaultValue),
                });
                this.#controls.set(key, sync);
            }

            #syncControl(key, value) {
                const sync = this.#controls.get(key);
                if (sync) sync(String(value));
            }

            #buildSection() {
                // Enable switch — stop click bubbling so it does not toggle the section
                this.#enableCheckbox = el("input", {
                    type: "checkbox",
                    className: "buim-enable-checkbox",
                });
                this.#enableCheckbox.setAttribute(
                    "aria-label",
                    `Enable ${this.#name}`,
                );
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
                    this.#sectionEl.classList.toggle("is-off", !e.target.checked);
                    _emitter.emit(`${this.#prefix}:toggle`, e.target.checked);
                });

                const title = el(
                    "h5",
                    { className: "buim-section-title" },
                    this.#name,
                );

                const arrow = createIcon(
                    "chevron",
                    "buim-icon buim-chevron buim-section-arrow",
                );
                this.#sectionArrow = arrow;

                const header = el(
                    "div",
                    { className: "buim-section-header" },
                    this.#enableCheckbox,
                    title,
                    arrow,
                );
                this.#sectionHeader = header;

                this.#bodyEl = el("div", { className: "buim-section-body" });
                this.#bodyState = {
                    subheadings: [],
                    currentSub: null,
                };
                this.#containers.set(this.#bodyEl, this.#bodyState);

                const resetBtn = el("button", {
                    type: "button",
                    className: "buim-btn buim-btn-reset",
                    textContent: "Reset & refresh",
                });
                resetBtn.addEventListener("click", () => this.#resetDefaults());

                this.#bodyEl.appendChild(resetBtn);

                this.#sectionEl = el(
                    "div",
                    { className: "buim-section" },
                    header,
                    this.#bodyEl,
                );
                this.#sectionEl.classList.toggle(
                    "is-off",
                    !this.#enableCheckbox.checked,
                );
                this.#sectionEl.style.setProperty(
                    "--buim-section-index",
                    String(_sectionCount++),
                );

                makeDisclosure(header, () => {
                    const open = !this.#bodyEl.classList.contains("open");
                    setDisclosure(header, this.#bodyEl, arrow, open);
                    if (this.#rememberOpen) {
                        Store.set(
                            this.#key("panelOpen"),
                            open ? "true" : "false",
                        );
                    }
                });

                _menuBodyEl.insertBefore(this.#sectionEl, _ioEl);
            }

            // The reset button always stays last in the section body.
            #appendRow(container, node) {
                if (container === this.#bodyEl) {
                    const resetBtn = this.#bodyEl.querySelector(".buim-btn-reset");
                    this.#bodyEl.insertBefore(node, resetBtn);
                } else {
                    container.appendChild(node);
                }
            }

            #labelRow(description, control, key) {
                const label = el(
                    "label",
                    key ? { className: "buim-label", htmlFor: key } : { className: "buim-label" },
                    description,
                );
                return el("div", { className: "buim-row" }, label, control);
            }

            #readOpenPrefs() {
                let stored = null;
                try {
                    const raw = Store.get(this.#key("openGroups"));
                    const parsed = raw ? JSON.parse(raw) : null;
                    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
                        stored = parsed;
                } catch (err) {
                    stored = null;
                }
                return stored || {};
            }

            #saveOpenPrefs() {
                Store.set(
                    this.#key("openGroups"),
                    JSON.stringify(this.#openPrefs),
                );
            }

            #restorePanelOpen() {
                const stored = Store.get(this.#key("panelOpen"));
                if (stored !== "true" && stored !== "false") return;
                const open = stored === "true";
                setDisclosure(
                    this.#sectionHeader,
                    this.#bodyEl,
                    this.#sectionArrow,
                    open,
                );
            }

            #installSearch() {
                this.#sectionEl.classList.add("buim-section-searchable");
                const placeholder =
                    typeof this.#options.searchPlaceholder === "string" &&
                    this.#options.searchPlaceholder.length > 0
                        ? this.#options.searchPlaceholder
                        : "Search options";
                const wrap = el("div", { className: "buim-search" });
                const input = el("input", {
                    id: this.#key("__search"),
                    type: "search",
                    className: "buim-search-input",
                    placeholder: placeholder,
                    autocomplete: "off",
                    spellcheck: false,
                });
                input.setAttribute("aria-label", placeholder);
                stopKeyPropagation(input);
                input.addEventListener("input", () =>
                    this.#setSearch(input.value),
                );
                wrap.appendChild(
                    createIcon("search", "buim-icon buim-search-icon"),
                );
                wrap.appendChild(input);
                const empty = el("div", {
                    className: "buim-row buim-search-empty",
                    textContent: "No options match.",
                });
                empty.style.display = "none";
                this.#emptyEl = empty;
                this.#bodyEl.insertBefore(empty, this.#bodyEl.firstChild);
                this.#bodyEl.insertBefore(wrap, this.#bodyEl.firstChild);
            }

            #setSearch(raw) {
                const next = String(raw || "").trim().toLowerCase();
                if (next === this.#searchQuery) return;
                this.#searchQuery = next;
                this.#refreshLayout();
            }

            #registerRow(container, row, { key, lsName, description, extra = {} }) {
                const state = this.#containers.get(container);
                const record = {
                    key,
                    lsName,
                    description,
                    help: extra.help || "",
                    placeholder: extra.placeholder || "",
                    optionLabels: extra.optionLabels || "",
                    label: row.querySelector(".buim-label"),
                    controls: Array.from(
                        row.querySelectorAll("input, select, button"),
                    ),
                    row,
                    group: state ? state.group : null,
                    subheading: state ? state.currentSub : null,
                    available: true,
                    reason: "",
                    shown: true,
                    inactive: false,
                    searchText: "",
                    handle: null,
                };
                record.baseTitles = record.controls.map(
                    (control) => control.title || "",
                );
                if (record.placeholder) {
                    for (const control of record.controls) {
                        if (
                            control.tagName === "INPUT" &&
                            "placeholder" in control &&
                            (control.type === "text" ||
                                control.type === "number")
                        ) {
                            control.placeholder = record.placeholder;
                        }
                    }
                }
                record.searchText = this.#buildSearchText(record);
                this.#records.push(record);
                this.#rows.set(key, record);
                this.#applyRecordState(record);
                if (this.#searchQuery.length > 0) this.#refreshLayout();
                return record;
            }

            #buildSearchText(record) {
                const parts = [
                    record.description,
                    record.help,
                    record.placeholder,
                    record.lsName,
                    record.key,
                    record.optionLabels,
                ];
                if (record.group) parts.push(record.group.title);
                if (record.subheading) parts.push(record.subheading.title);
                return parts.join(" ").toLowerCase();
            }

            #applyRecordState(record) {
                const dim = !record.available;
                if (record.inactive !== dim) {
                    record.inactive = dim;
                    record.row.classList.toggle("buim-row-inactive", dim);
                }
                const rowTitle = dim ? record.reason : "";
                if (record.row.title !== rowTitle) record.row.title = rowTitle;
                const labelTitle = dim
                    ? record.reason || record.help
                    : record.help;
                if (record.label && record.label.title !== labelTitle) {
                    record.label.title = labelTitle;
                }
                for (let i = 0; i < record.controls.length; i++) {
                    const control = record.controls[i];
                    if (control.disabled !== dim) control.disabled = dim;
                    const base = record.baseTitles[i];
                    const title = dim
                        ? record.reason || record.help || base
                        : base || record.help;
                    if (control.title !== title) control.title = title;
                }
            }

            #setGroupOpen(info, open) {
                if (
                    info.body.classList.contains("open") !== open ||
                    info.header.getAttribute("aria-expanded") !== String(open)
                ) {
                    setDisclosure(info.header, info.body, info.arrow, open);
                }
            }

            #refreshLayout() {
                const searching = this.#searchQuery.length > 0;
                const tokens = searching
                    ? this.#searchQuery
                          .split(/\s+/)
                          .filter((token) => token.length > 0)
                    : null;
                let shownCount = 0;
                for (const sub of this.#bodyState.subheadings) sub.count = 0;
                for (const info of this.#groups) {
                    info.count = 0;
                    for (const sub of info.subheadings) sub.count = 0;
                }
                for (const record of this.#records) {
                    const matches =
                        !searching ||
                        tokens.every(
                            (token) =>
                                record.searchText.indexOf(token) >= 0,
                        );
                    const show = searching ? matches : record.available;
                    if (record.shown !== show) {
                        record.shown = show;
                        record.row.style.display = show ? "" : "none";
                    }
                    this.#applyRecordState(record);
                    if (!show) continue;
                    shownCount++;
                    if (record.group) record.group.count++;
                    if (record.subheading) record.subheading.count++;
                }
                for (const info of this.#groups) {
                    const visible = info.count > 0;
                    if (info.visible !== visible) {
                        info.visible = visible;
                        info.el.style.display = visible ? "" : "none";
                    }
                    const title =
                        searching && info.count > 0
                            ? info.title + " (" + info.count + ")"
                            : info.title;
                    if (info.titleEl.textContent !== title) {
                        info.titleEl.textContent = title;
                    }
                    for (const sub of info.subheadings) {
                        const showSub = sub.count > 0;
                        if (sub.shown !== showSub) {
                            sub.shown = showSub;
                            sub.row.style.display = showSub ? "" : "none";
                        }
                    }
                    if (searching) {
                        if (info.count > 0) this.#setGroupOpen(info, true);
                    } else {
                        this.#setGroupOpen(info, info.userOpen);
                    }
                }
                for (const sub of this.#bodyState.subheadings) {
                    const showSub = sub.count > 0;
                    if (sub.shown !== showSub) {
                        sub.shown = showSub;
                        sub.row.style.display = showSub ? "" : "none";
                    }
                }
                if (this.#emptyEl) {
                    this.#emptyEl.style.display =
                        searching && shownCount === 0 ? "" : "none";
                }
            }

            #makeRowHandle(record) {
                const section = this;
                return {
                    setAvailability(active, reason) {
                        const next = active !== false;
                        const text =
                            typeof reason === "string" ? reason : "";
                        if (
                            record.available === next &&
                            record.reason === text
                        ) {
                            return this;
                        }
                        record.available = next;
                        record.reason = text;
                        section.#refreshLayout();
                        return this;
                    },
                    getElement() {
                        return record.row;
                    },
                };
            }

            #resetDefaults() {
                for (const { key, defaultValue } of this.#defaults) {
                    Store.set(key, defaultValue);
                    this.#syncControl(key, defaultValue);
                    _emitter.emit(`${key}:change`, defaultValue);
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

            #addItemTo(container, description, lsName, type = "text", defaultValue = "", extra = {}) {
                const key = this.#key(lsName);
                const stored = Store.getOrDefault(key, defaultValue);

                const input = el("input", {
                    id: key,
                    type,
                    className:
                        type === "checkbox" ? "buim-checkbox" : "buim-input",
                });

                if (type !== "checkbox") stopKeyPropagation(input);
                if (
                    this.#options.search === true &&
                    (type === "text" || type === "number")
                ) {
                    input.autocomplete = "off";
                    input.spellcheck = false;
                }

                if (type === "checkbox") {
                    input.checked = stored === "true" || stored === true;
                } else {
                    input.value = stored;
                }

                this.#register(key, defaultValue, (value) => {
                    if (type === "checkbox") {
                        input.checked = value === "true" || value === true;
                    } else {
                        input.value = value;
                    }
                });

                input.addEventListener("change", () => {
                    const value =
                        type === "checkbox" ? input.checked : input.value;
                    Store.set(key, value);
                    _emitter.emit(`${key}:change`, value);
                });

                const row = this.#labelRow(description, input, key);
                this.#appendRow(container, row);
                this.#registerRow(container, row, {
                    key,
                    lsName,
                    description,
                    extra,
                });
            }

            addItem(description, lsName, type = "text", defaultValue = "", extra = {}) {
                this.#addItemTo(
                    this.#bodyEl,
                    description,
                    lsName,
                    type,
                    defaultValue,
                    extra,
                );
                return this;
            }

            #addDropdownTo(container, description, lsName, options, defaultValue, extra = {}) {
                const key = this.#key(lsName);
                const firstVal = Object.values(options)[0] ?? "";
                const stored = Store.getOrDefault(
                    key,
                    defaultValue ?? firstVal,
                );

                const select = el("select", {
                    id: key,
                    className: "buim-select",
                });
                for (const [label, value] of Object.entries(options)) {
                    select.appendChild(el("option", { value }, label));
                }
                select.value = stored;

                this.#register(key, defaultValue ?? firstVal, (value) => {
                    select.value = value;
                });

                select.addEventListener("change", () => {
                    Store.set(key, select.value);
                    _emitter.emit(`${key}:change`, select.value);
                });

                const row = this.#labelRow(description, select, key);
                this.#appendRow(container, row);
                this.#registerRow(container, row, {
                    key,
                    lsName,
                    description,
                    extra: {
                        help: extra.help,
                        placeholder: extra.placeholder,
                        optionLabels: Object.keys(options).join(" "),
                    },
                });
            }

            addDropdown(description, lsName, options, defaultValue, extra = {}) {
                this.#addDropdownTo(
                    this.#bodyEl,
                    description,
                    lsName,
                    options,
                    defaultValue,
                    extra,
                );
                return this;
            }

            #addButtonTo(container, label, onClick) {
                const btn = el("button", {
                    className: "buim-btn",
                    textContent: label,
                });
                if (typeof onClick === "function") {
                    btn.addEventListener("click", onClick);
                }
                const row = el("div", { className: "buim-row" }, btn);
                this.#appendRow(container, row);
            }

            addButton(label, onClick) {
                this.#addButtonTo(this.#bodyEl, label, onClick);
                return this;
            }

            addButtonRow(buttons = []) {
                this.#addButtonRowTo(this.#bodyEl, buttons);
                return this;
            }

            #addButtonRowTo(container, buttons = []) {
                const row = el("div", {
                    className: "buim-row buim-button-row",
                });
                for (const button of buttons) {
                    if (!button) continue;
                    const btn = el("button", {
                        className: "buim-btn",
                        textContent: button.label ?? "",
                    });
                    if (button.title) btn.title = button.title;
                    if (typeof button.onClick === "function") {
                        btn.addEventListener("click", button.onClick);
                    }
                    row.appendChild(btn);
                }
                if (row.childElementCount) {
                    this.#appendRow(container, row);
                }
            }

            #addSubHeadingTo(container, text) {
                const subheading = el("label", {
                    textContent: text,
                    className: "buim-header",
                });
                const row = el("div", { className: "buim-row buim-subheading" }, subheading);
                this.#appendRow(container, row);
                const state = this.#containers.get(container);
                if (state) {
                    const sub = { title: text, row, count: 0, shown: true };
                    state.subheadings.push(sub);
                    state.currentSub = sub;
                }
            }

            addSubHeading(text) {
                this.#addSubHeadingTo(this.#bodyEl, text);
                return this;
            }

            #addShortcutTo(
                container,
                description,
                lsName,
                defaultValue,
                onKeyDown,
                onKeyUp,
                extra = {},
            ) {
                if (onKeyDown && typeof onKeyDown === "object") {
                    extra = onKeyDown;
                    onKeyDown = undefined;
                    onKeyUp = undefined;
                }
                const key = this.#key(lsName);
                const stored = Store.getOrDefault(key, defaultValue);

                const btn = el("button", {
                    type: "button",
                    id: key,
                    className: "buim-shortcut-btn",
                    textContent: formatShortcut(stored),
                });

                this.#register(key, defaultValue, (value) => {
                    btn.textContent = formatShortcut(value);
                });

                let activeCapture = null;

                const stopListening = () => {
                    if (activeCapture) {
                        document.removeEventListener("keyup", activeCapture, true);
                        activeCapture = null;
                    }
                    btn.classList.remove("listening");
                };

                const clearBtn = el(
                    "button",
                    {
                        type: "button",
                        className: "buim-shortcut-clear",
                        title: "Clear keybind",
                    },
                    createIcon("close"),
                );
                clearBtn.setAttribute("aria-label", "Clear keybind");

                clearBtn.addEventListener("click", (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    stopListening();
                    Store.set(key, SHORTCUT_UNBOUND);
                    btn.textContent = formatShortcut(SHORTCUT_UNBOUND);
                    _emitter.emit(`${key}:change`, SHORTCUT_UNBOUND);
                });

                // Click starts listening for a new key
                btn.addEventListener("click", () => {
                    if (btn.classList.contains("listening")) return;
                    stopListening();
                    btn.classList.add("listening");
                    btn.textContent = "Press any key…";

                    const capture = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        activeCapture = null;
                        const encoded = encodeShortcut(e);
                        Store.set(key, encoded);
                        btn.textContent = formatShortcut(encoded);
                        btn.classList.remove("listening");
                        _emitter.emit(`${key}:change`, encoded);
                    };
                    activeCapture = capture;
                    document.addEventListener("keyup", capture, {
                        capture: true,
                        once: true,
                    });
                });

                document.addEventListener("keydown", (e) => {
                    if (btn.classList.contains("listening")) return;
                    const target = e.target;
                    const isTyping =
                        target.tagName === "INPUT" ||
                        target.tagName === "TEXTAREA" ||
                        target.tagName === "SELECT" ||
                        target.isContentEditable;
                    if (isTyping || !this.isEnabled) return;
                    if (!shortcutMatches(e, Store.get(key) ?? defaultValue)) return;
                    if (e.repeat) return;
                    if (typeof onKeyDown === "function") onKeyDown(e);
                    e.preventDefault();
                    e.stopPropagation();
                });
                if (onKeyUp) {
                    document.addEventListener("keyup", (e) => {
                        if (shortcutMatches(e, Store.get(key) ?? defaultValue))
                            onKeyUp(e);
                    });
                }

                const control = el(
                    "div",
                    { className: "buim-shortcut-control" },
                    btn,
                    clearBtn,
                );

                const row = this.#labelRow(description, control);
                this.#appendRow(container, row);
                this.#registerRow(container, row, {
                    key,
                    lsName,
                    description,
                    extra,
                });
            }

            addShortcut(description, lsName, defaultValue, onKeyDown, onKeyUp, extra = {}) {
                this.#addShortcutTo(
                    this.#bodyEl,
                    description,
                    lsName,
                    defaultValue,
                    onKeyDown,
                    onKeyUp,
                    extra,
                );
                return this;
            }

            #addSliderTo(
                container,
                description,
                lsName,
                {
                    min = 0,
                    max = 100,
                    step = 1,
                    defaultValue,
                    unit = "",
                    format,
                    help = "",
                } = {},
            ) {
                const key = this.#key(lsName);
                const fallback = defaultValue ?? min;
                const stored = Store.getOrDefault(key, fallback);

                const parse = (raw) => {
                    const n = parseFloat(raw);
                    if (!Number.isFinite(n)) return fallback;
                    return Math.min(max, Math.max(min, n));
                };

                const initial = parse(stored);
                if (String(initial) !== stored) Store.set(key, initial);

                const fmt =
                    typeof format === "function"
                        ? format
                        : (value) => `${value}${unit}`;

                const input = el("input", {
                    id: key,
                    type: "range",
                    className: "buim-range",
                });
                input.min = String(min);
                input.max = String(max);
                input.step = String(step);
                input.value = String(initial);
                stopKeyPropagation(input);

                const setFill = (value) => {
                    const ratio = max > min ? (value - min) / (max - min) : 0;
                    const percent = Math.min(100, Math.max(0, ratio * 100));
                    input.style.setProperty("--buim-fill", `${percent}%`);
                };
                setFill(initial);

                const readout = el("span", {
                    className: "buim-range-value",
                    textContent: fmt(initial),
                });

                const control = el(
                    "div",
                    { className: "buim-slider-control" },
                    input,
                    readout,
                );

                const render = (value) => {
                    const n = parse(value);
                    input.value = String(n);
                    setFill(n);
                    readout.textContent = fmt(n);
                };

                this.#register(key, fallback, render);

                // Dragging updates the readout and stored value live; the
                // change event fires once on release, like other inputs.
                input.addEventListener("input", () => {
                    const value = parse(input.value);
                    Store.set(key, value);
                    setFill(value);
                    readout.textContent = fmt(value);
                });
                input.addEventListener("change", () => {
                    const value = parse(input.value);
                    Store.set(key, value);
                    setFill(value);
                    readout.textContent = fmt(value);
                    _emitter.emit(`${key}:change`, String(value));
                });

                const row = this.#labelRow(description, control, key);
                this.#appendRow(container, row);
                this.#registerRow(container, row, {
                    key,
                    lsName,
                    description,
                    extra: { help },
                });
            }

            addSlider(description, lsName, options) {
                this.#addSliderTo(this.#bodyEl, description, lsName, options);
                return this;
            }

            #addColorTo(container, description, lsName, defaultValue = "#ffffff", extra = {}) {
                const key = this.#key(lsName);
                const fallback = normalizeHex(defaultValue) ?? "#ffffff";
                const stored = Store.getOrDefault(key, fallback);
                const initial = normalizeHex(stored) ?? fallback;
                if (stored !== initial) Store.set(key, initial);

                const input = el("input", {
                    id: key,
                    type: "color",
                    className: "buim-color",
                });
                input.value = initial;
                stopKeyPropagation(input);

                const valueEl = el("span", {
                    className: "buim-color-value",
                    textContent: initial,
                });

                const control = el(
                    "div",
                    { className: "buim-color-control" },
                    input,
                    valueEl,
                );

                let lastHex = initial;
                this.#register(key, fallback, (value) => {
                    const hex = normalizeHex(value) ?? fallback;
                    input.value = hex;
                    valueEl.textContent = hex;
                    lastHex = hex;
                });

                const emitValue = () => {
                    const hex = normalizeHex(input.value) ?? fallback;
                    input.value = hex;
                    valueEl.textContent = hex;
                    if (hex === lastHex) return;
                    lastHex = hex;
                    Store.set(key, hex);
                    _emitter.emit(`${key}:change`, hex);
                };
                input.addEventListener("input", emitValue);
                input.addEventListener("change", emitValue);

                const row = this.#labelRow(description, control, key);
                this.#appendRow(container, row);
                this.#registerRow(container, row, {
                    key,
                    lsName,
                    description,
                    extra,
                });
            }

            addColor(description, lsName, defaultValue = "#ffffff", extra = {}) {
                this.#addColorTo(
                    this.#bodyEl,
                    description,
                    lsName,
                    defaultValue,
                    extra,
                );
                return this;
            }

            addCollapsible(title, { open = false, id } = {}) {
                const groupId =
                    typeof id === "string" && id.length > 0 ? id : title;
                const stored = this.#rememberOpen
                    ? this.#openPrefs[groupId]
                    : undefined;
                const initialOpen =
                    typeof stored === "boolean" ? stored : !!open;
                const arrow = createIcon(
                    "chevron",
                    "buim-icon buim-chevron buim-group-arrow",
                );
                const titleEl = el("span", {
                    className: "buim-group-title",
                    textContent: title,
                });
                const header = el(
                    "div",
                    { className: "buim-group-header" },
                    arrow,
                    titleEl,
                );
                const groupBody = el("div", { className: "buim-group-body" });
                const groupEl = el(
                    "div",
                    { className: "buim-group" },
                    header,
                    groupBody,
                );
                const info = {
                    id: groupId,
                    title,
                    defaultOpen: !!open,
                    userOpen: initialOpen,
                    el: groupEl,
                    body: groupBody,
                    header,
                    arrow,
                    titleEl,
                    subheadings: [],
                    currentSub: null,
                    count: 0,
                    visible: true,
                };
                info.group = info;
                this.#groups.push(info);
                this.#containers.set(groupBody, info);

                makeDisclosure(header, () => {
                    const isOpen = !groupBody.classList.contains("open");
                    setDisclosure(header, groupBody, arrow, isOpen);
                    if (this.#searchQuery.length > 0) return;
                    info.userOpen = isOpen;
                    if (this.#rememberOpen) {
                        this.#openPrefs[groupId] = isOpen;
                        this.#saveOpenPrefs();
                    }
                });
                setDisclosure(header, groupBody, arrow, initialOpen);

                this.#appendRow(this.#bodyEl, groupEl);

                const section = this;
                const group = {
                    addItem(description, lsName, type, defaultValue, extra) {
                        section.#addItemTo(
                            groupBody,
                            description,
                            lsName,
                            type,
                            defaultValue,
                            extra,
                        );
                        return group;
                    },
                    addDropdown(description, lsName, options, defaultValue, extra) {
                        section.#addDropdownTo(
                            groupBody,
                            description,
                            lsName,
                            options,
                            defaultValue,
                            extra,
                        );
                        return group;
                    },
                    addButton(label, onClick) {
                        section.#addButtonTo(groupBody, label, onClick);
                        return group;
                    },
                    addButtonRow(buttons) {
                        section.#addButtonRowTo(groupBody, buttons);
                        return group;
                    },
                    addSubHeading(text) {
                        section.#addSubHeadingTo(groupBody, text);
                        return group;
                    },
                    addShortcut(
                        description,
                        lsName,
                        defaultValue,
                        onKeyDown,
                        onKeyUp,
                        extra,
                    ) {
                        section.#addShortcutTo(
                            groupBody,
                            description,
                            lsName,
                            defaultValue,
                            onKeyDown,
                            onKeyUp,
                            extra,
                        );
                        return group;
                    },
                    addSlider(description, lsName, options) {
                        section.#addSliderTo(
                            groupBody,
                            description,
                            lsName,
                            options,
                        );
                        return group;
                    },
                    addColor(description, lsName, defaultValue, extra) {
                        section.#addColorTo(
                            groupBody,
                            description,
                            lsName,
                            defaultValue,
                            extra,
                        );
                        return group;
                    },
                    getRow(lsName) {
                        return section.getRow(lsName);
                    },
                    setOpen(open) {
                        info.userOpen = open !== false;
                        section.#setGroupOpen(info, info.userOpen);
                        if (section.#rememberOpen) {
                            section.#openPrefs[groupId] = info.userOpen;
                            section.#saveOpenPrefs();
                        }
                        return group;
                    },
                    isOpen() {
                        return groupBody.classList.contains("open");
                    },
                    on(event, fn) {
                        return section.on(event, fn);
                    },
                    emit(event, data) {
                        section.emit(event, data);
                    },
                    get(lsName) {
                        return section.get(lsName);
                    },
                    getBool(lsName, fallback) {
                        return section.getBool(lsName, fallback);
                    },
                    getNumber(lsName, fallback) {
                        return section.getNumber(lsName, fallback);
                    },
                    set(lsName, value) {
                        section.set(lsName, value);
                        return group;
                    },
                    get isEnabled() {
                        return section.isEnabled;
                    },
                    getElement() {
                        return groupEl;
                    },
                };
                return group;
            }

            getRow(lsName) {
                const record = this.#rows.get(this.#key(lsName));
                if (!record) return null;
                if (!record.handle) {
                    record.handle = this.#makeRowHandle(record);
                }
                return record.handle;
            }

            get(lsName) {
                return Store.get(this.#key(lsName));
            }

            getBool(lsName, fallback = false) {
                return Store.getBool(this.#key(lsName), fallback);
            }

            getNumber(lsName, fallback = 0) {
                const n = parseFloat(this.get(lsName));
                return Number.isFinite(n) ? n : fallback;
            }

            // Also syncs the control element, if one exists for this key.
            set(lsName, value) {
                const key = this.#key(lsName);
                Store.set(key, value);
                this.#syncControl(key, value);
                return this;
            }

            setEnabled(enabled) {
                const value = !!enabled;
                Store.set(this.#key("Enabled"), value);
                this.#enableCheckbox.checked = value;
                this.#sectionEl.classList.toggle("is-off", !value);
                _emitter.emit(`${this.#prefix}:toggle`, value);
                return this;
            }

            getElement() {
                return this.#sectionEl;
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

    fetch(getUrl("helpers/buim/style.css"))
        .then((response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.text();
        })
        .then((css) => {
            MENU_STYLES = css;
            applyLoadedStyles?.();
        })
        .catch((err) => console.error("BUIM: failed to load styles.", err));
})();
