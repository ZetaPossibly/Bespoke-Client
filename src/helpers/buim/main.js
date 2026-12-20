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

        function normalizeHex(raw) {
            const match = /^#?([0-9a-f]{6})$/i.exec(String(raw ?? "").trim());
            return match ? "#" + match[1].toLowerCase() : null;
        }

        function injectStyles() {
            if (document.getElementById("buim-styles") || MENU_STYLES === null) return;
            const style = el("style", {
                id: "buim-styles",
                textContent: MENU_STYLES,
            });
            document.head.appendChild(style);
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
            const bespokeLetters = mainTitle.querySelectorAll(
                ".buim-title-word-bespoke .buim-title-letter",
            );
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
                menu.style.setProperty("--buim-client-delay", "0ms");
            }

            function resetLayout() {
                if (cancelReveal) cancelReveal();
                menu.classList.remove("is-revealing", "is-measuring", "is-starting");
                menu.classList.add("is-compact");
                menu.style.height = "";
                menu.scrollTop = 0;
            }

            function startClientEntry(delay, onComplete) {
                const run = introRun;
                menu.style.setProperty("--buim-client-delay", `${delay}ms`);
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
                    delay + readCssTime(subTitle, "--buim-client-enter", 1000) + 150,
                );
            }

            function flipDuration() {
                const stagger = readCssTime(menu, "--buim-letter-stagger", 65);
                const flip = readCssTime(menu, "--buim-letter-flip", 700);
                return (bespokeLetters.length - 1) * stagger + flip;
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
                    const clientDelay = Math.max(
                        0,
                        flipDuration() - readCssTime(menu, "--buim-client-lead", 100),
                    );
                    startClientEntry(clientDelay, () => {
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
                startClientEntry(0, () => {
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
            const fileInput = el("input", {
                type: "file",
                accept: ".json,.txt,application/json,text/plain",
                className: "buim-file-input",
            });
            importBtn.addEventListener("click", () => fileInput.click());
            fileInput.addEventListener("change", async () => {
                const file = fileInput.files[0];
                if (!file) return;
                await importSettings(file);
                fileInput.value = "";
            });

            return el(
                "div",
                { className: "buim-settings-io" },
                el(
                    "div",
                    { className: "buim-row buim-button-row" },
                    exportBtn,
                    importBtn,
                ),
                fileInput,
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
                        { href: "https://github.com/ZetaPossibly/Bespoke-Client/blob/dev/main.user.js", target: "_blank" },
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
            const parts = String(stored).split("&,");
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
            #controls = new Map();
            #bodyEl = null;
            #sectionEl = null;
            #enableCheckbox = null;

            constructor(name, prefix) {
                if (!prefix || !name)
                    throw new Error("BUIM: name and prefix are required.");
                this.#name = name;
                this.#prefix = prefix;
                _prefixes.add(prefix);

                bootstrapMenu(); // idempotent
                this.#buildSection();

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

                this.#sectionEl = el(
                    "div",
                    { className: "buim-section" },
                    header,
                    this.#bodyEl,
                );
                this.#sectionEl.style.setProperty(
                    "--buim-section-index",
                    String(_sectionCount++),
                );

                header.addEventListener("click", () => {
                    const open = this.#bodyEl.classList.toggle("open");
                    arrow.textContent = open ? "▾" : "▸";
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

            #addItemTo(container, description, lsName, type = "text", defaultValue = "") {
                const key = this.#key(lsName);
                const stored = Store.getOrDefault(key, defaultValue);

                const input = el("input", {
                    id: key,
                    type,
                    className:
                        type === "checkbox" ? "buim-checkbox" : "buim-input",
                });

                if (type !== "checkbox") stopKeyPropagation(input);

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

                this.#appendRow(
                    container,
                    this.#labelRow(description, input, key),
                );
            }

            addItem(description, lsName, type = "text", defaultValue = "") {
                this.#addItemTo(
                    this.#bodyEl,
                    description,
                    lsName,
                    type,
                    defaultValue,
                );
                return this;
            }

            #addDropdownTo(container, description, lsName, options, defaultValue) {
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

                this.#appendRow(
                    container,
                    this.#labelRow(description, select, key),
                );
            }

            addDropdown(description, lsName, options, defaultValue) {
                this.#addDropdownTo(
                    this.#bodyEl,
                    description,
                    lsName,
                    options,
                    defaultValue,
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
                const row = el("div", { className: "buim-row" }, subheading);
                this.#appendRow(container, row);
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
            ) {
                const key = this.#key(lsName);
                const stored = Store.getOrDefault(key, defaultValue);

                const btn = el("button", {
                    id: key,
                    className: "buim-shortcut-btn",
                    textContent: formatShortcut(stored),
                });

                this.#register(key, defaultValue, (value) => {
                    btn.textContent = formatShortcut(value);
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
                        _emitter.emit(`${key}:change`, encoded);
                    };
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

                this.#appendRow(
                    container,
                    this.#labelRow(description, btn),
                );
            }

            addShortcut(description, lsName, defaultValue, onKeyDown, onKeyUp) {
                this.#addShortcutTo(
                    this.#bodyEl,
                    description,
                    lsName,
                    defaultValue,
                    onKeyDown,
                    onKeyUp,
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
                    readout.textContent = fmt(n);
                };

                this.#register(key, fallback, render);

                // Dragging updates the readout and stored value live; the
                // change event fires once on release, like other inputs.
                input.addEventListener("input", () => {
                    const value = parse(input.value);
                    Store.set(key, value);
                    readout.textContent = fmt(value);
                });
                input.addEventListener("change", () => {
                    const value = parse(input.value);
                    Store.set(key, value);
                    readout.textContent = fmt(value);
                    _emitter.emit(`${key}:change`, String(value));
                });

                this.#appendRow(
                    container,
                    this.#labelRow(description, control, key),
                );
            }

            addSlider(description, lsName, options) {
                this.#addSliderTo(this.#bodyEl, description, lsName, options);
                return this;
            }

            #addColorTo(container, description, lsName, defaultValue = "#ffffff") {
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

                this.#appendRow(
                    container,
                    this.#labelRow(description, control, key),
                );
            }

            addColor(description, lsName, defaultValue = "#ffffff") {
                this.#addColorTo(this.#bodyEl, description, lsName, defaultValue);
                return this;
            }

            addCollapsible(title, { open = false } = {}) {
                const arrow = el("span", {
                    className: "buim-group-arrow",
                    textContent: open ? "▾" : "▸",
                });
                const header = el(
                    "div",
                    { className: "buim-group-header" },
                    arrow,
                    el("span", {
                        className: "buim-group-title",
                        textContent: title,
                    }),
                );
                const groupBody = el("div", {
                    className: "buim-group-body" + (open ? " open" : ""),
                });
                const groupEl = el(
                    "div",
                    { className: "buim-group" },
                    header,
                    groupBody,
                );

                header.addEventListener("click", () => {
                    const isOpen = groupBody.classList.toggle("open");
                    arrow.textContent = isOpen ? "▾" : "▸";
                });

                this.#appendRow(this.#bodyEl, groupEl);

                const section = this;
                const group = {
                    addItem(description, lsName, type, defaultValue) {
                        section.#addItemTo(
                            groupBody,
                            description,
                            lsName,
                            type,
                            defaultValue,
                        );
                        return group;
                    },
                    addDropdown(description, lsName, options, defaultValue) {
                        section.#addDropdownTo(
                            groupBody,
                            description,
                            lsName,
                            options,
                            defaultValue,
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
                    ) {
                        section.#addShortcutTo(
                            groupBody,
                            description,
                            lsName,
                            defaultValue,
                            onKeyDown,
                            onKeyUp,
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
                    addColor(description, lsName, defaultValue) {
                        section.#addColorTo(
                            groupBody,
                            description,
                            lsName,
                            defaultValue,
                        );
                        return group;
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
