/**
 * Smoke
 * -----
 * Aircraft-relative smoke emitters using GeoFS's native particle system.
 *
 * Each of the 4 slots owns one `geofs.fx.ParticleEmitter`. Every frame, before
 * `geofs.fx.update` runs, the slot offset [right, forward, up] is rotated into
 * an ENU offset with the aircraft's world frame and written to the emitter's
 * anchor. This keeps the smoke attached to the aircraft through resets and
 * aircraft changes without re-hooking anything.
 *
 * Custom colours are applied with two wrappers:
 *   - `geofs.fx.Particle.prototype.create` colours tagged particles after the
 *     original create builds the billboard.
 *   - `geofs.fx.setParticlesColor` skips tagged particles so the day/night
 *     cloud colour pass does not overwrite our colours.
 * Both wrappers, plus the `geofs.fx.update` pre-hook, are restored when the
 * BUIM section is disabled, together with emitter and particle cleanup.
 *
 * Settings live in the BUIM section "Smoke" under `smoke:*` localStorage keys.
 */
(function () {
    "use strict";

    if (window.__bespokeSmokeLoaded) return;
    window.__bespokeSmokeLoaded = true;

    const PREFIX = "smoke";
    const SLOT_COUNT = 4;
    const DEFAULT_HEX = "#ffffff";
    const UNBOUND = "Unbound";
    const HEX_RE = /^#?([0-9a-fA-F]{6})$/;

    // Defaults follow the game's contrail emitter (rate/life/scale/opacity)
    // and the plan's safe near/far culling values.
    const DEFAULTS = {
        texture: "whitesmoke",
        rate: 0.01,
        life: 30000,
        startScale: 0.05,
        endScale: 0.1,
        startOpacity: 0.1,
        endOpacity: 0.00001,
        easing: "linear",
        near: 0.5,
        far: 20000,
    };

    const SHARED_KEYS = [
        "texture",
        "rate",
        "life",
        "startScale",
        "endScale",
        "startOpacity",
        "endOpacity",
        "easing",
        "near",
        "far",
    ];

    let section = null;
    let slots = [];
    let easingNames = [];
    let originals = null;
    let wrapped = false;

    // ─── Small helpers ──────────────────────────────────────────────────────────

    function num(raw, fallback) {
        const value = parseFloat(raw);
        return Number.isFinite(value) ? value : fallback;
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function isTypingTarget(target) {
        if (!target) return false;
        const tag = target.tagName;
        return (
            tag === "INPUT" ||
            tag === "TEXTAREA" ||
            tag === "SELECT" ||
            target.isContentEditable === true
        );
    }

    function normalizeHex(raw) {
        const match = HEX_RE.exec(String(raw == null ? "" : raw).trim());
        return match ? "#" + match[1].toLowerCase() : null;
    }

    function makeColor(hex) {
        try {
            const color = window.Cesium.Color.fromCssColorString(hex);
            if (color) return color;
        } catch (err) {
            /* fall through to white */
        }
        return new window.Cesium.Color(1, 1, 1, 1);
    }

    function cloneColor(color) {
        if (!color) return null;
        return typeof color.clone === "function" ? color.clone() : color;
    }

    // ─── Readiness gate ─────────────────────────────────────────────────────────

    function isReady() {
        return (
            typeof window.BUIM === "function" &&
            typeof window.Cesium !== "undefined" &&
            typeof geofs !== "undefined" &&
            !!geofs.fx &&
            typeof geofs.fx.ParticleEmitter === "function" &&
            !!geofs.fx.Particle &&
            !!geofs.fx.Particle.prototype &&
            typeof geofs.fx.Particle.prototype.create === "function" &&
            typeof geofs.fx.update === "function" &&
            typeof geofs.fx.setParticlesColor === "function" &&
            !!geofs.aircraft &&
            !!geofs.aircraft.instance
        );
    }

    function waitForReady() {
        if (isReady()) {
            init();
            return;
        }
        const timer = setInterval(() => {
            if (!isReady()) return;
            clearInterval(timer);
            init();
        }, 100);
    }

    // ─── Settings ───────────────────────────────────────────────────────────────

    function readValidHex(slotNumber) {
        const key = `slot${slotNumber}Color`;
        const raw = section.get(key);
        const hex = normalizeHex(raw);
        if (!hex) {
            section.set(key, DEFAULT_HEX);
            return DEFAULT_HEX;
        }
        if (hex !== raw) section.set(key, hex);
        return hex;
    }

    function readSlot(i) {
        const slotNumber = i + 1;
        const colorHex = readValidHex(slotNumber);
        const slot = {
            index: i,
            on: section.getBool(`slot${slotNumber}On`),
            colorHex,
            color: makeColor(colorHex),
            right: num(section.get(`slot${slotNumber}Right`), 0),
            forward: num(section.get(`slot${slotNumber}Forward`), 0),
            up: num(section.get(`slot${slotNumber}Up`), 0),
            emitter: null,
        };
        slots[i] = slot;
        return slot;
    }

    function readShared() {
        const texture = section.get("texture");
        const validTexture =
            texture === "whitesmoke" || texture === "smoke" || texture === "darkSmoke"
                ? texture
                : DEFAULTS.texture;

        let easing = section.get("easing");
        const easingMap = geofs.utils && geofs.utils.easingFunctions;
        if (!easing || (easingMap && !easingMap[easing])) easing = DEFAULTS.easing;

        // The game uses `value || fallback` for opacity, scale and near, so a
        // stored zero would silently jump to the game defaults. Clamp them away
        // from zero before they reach the emitter options.
        return {
            texture: validTexture,
            rate: Math.max(0, num(section.get("rate"), DEFAULTS.rate)),
            life: Math.max(1, num(section.get("life"), DEFAULTS.life)),
            startScale: Math.max(1e-6, num(section.get("startScale"), DEFAULTS.startScale)),
            endScale: Math.max(1e-6, num(section.get("endScale"), DEFAULTS.endScale)),
            startOpacity: clamp(
                Math.max(1e-6, num(section.get("startOpacity"), DEFAULTS.startOpacity)),
                1e-6,
                1,
            ),
            endOpacity: clamp(
                Math.max(1e-6, num(section.get("endOpacity"), DEFAULTS.endOpacity)),
                1e-6,
                1,
            ),
            easing,
            near: Math.max(0.01, num(section.get("near"), DEFAULTS.near)),
            far: Math.max(1, num(section.get("far"), DEFAULTS.far)),
        };
    }

    function buildEmitterOptions(i) {
        const shared = readShared();
        return {
            off: true,
            duration: 1e10,
            rate: shared.rate,
            life: shared.life,
            easing: shared.easing,
            startScale: shared.startScale,
            endScale: shared.endScale,
            startOpacity: shared.startOpacity,
            endOpacity: shared.endOpacity,
            near: shared.near,
            far: shared.far,
            texture: shared.texture,
            __bespokeSmoke: { slot: i },
        };
    }

    function applySharedToEmitters() {
        const shared = readShared();
        for (const slot of slots) {
            if (!slot || !slot.emitter || !slot.emitter._options) continue;
            const o = slot.emitter._options;
            o.rate = shared.rate;
            o.life = shared.life;
            o.easing = shared.easing;
            o.startScale = shared.startScale;
            o.endScale = shared.endScale;
            o.startOpacity = shared.startOpacity;
            o.endOpacity = shared.endOpacity;
            o.near = shared.near;
            o.far = shared.far;
            o.texture = shared.texture;
        }
    }

    // ─── Aircraft-relative anchor ───────────────────────────────────────────────

    function currentFrame() {
        const ac = geofs && geofs.aircraft && geofs.aircraft.instance;
        if (!ac || !ac.object3d || typeof ac.object3d.getWorldFrame !== "function") {
            return null;
        }
        return ac.object3d.getWorldFrame() || null;
    }

    function computeEnuOffset(slot, frame) {
        if (!frame || typeof M33 === "undefined" || typeof M33.transform !== "function") {
            return [0, 0, 0];
        }
        // getWorldFrame() rows are the aircraft right/forward/up axes in ENU.
        // M33.transform() maps local [right, forward, up] metres into ENU.
        return M33.transform(frame, [slot.right, slot.forward, slot.up]);
    }

    function updateSlotAnchor(i) {
        const slot = slots[i];
        if (!slot || !slot.emitter || !slot.emitter._options) return;
        const frame = currentFrame();
        if (!frame) return;
        slot.emitter._options.anchor = { worldPosition: computeEnuOffset(slot, frame) };
    }

    function updateAnchors() {
        if (!slots.length) return;
        const frame = currentFrame();
        if (!frame) return;
        for (const slot of slots) {
            if (!slot || !slot.emitter || !slot.emitter._options) continue;
            slot.emitter._options.anchor = { worldPosition: computeEnuOffset(slot, frame) };
        }
    }

    function resetEmitterLocation(slot) {
        const emitter = slot && slot.emitter;
        if (!emitter || !emitter._options) return;
        const ac = geofs && geofs.aircraft && geofs.aircraft.instance;
        if (!ac || !ac.llaLocation) return;
        const anchor = emitter._options.anchor;
        if (!anchor) return;
        try {
            if (typeof Object3D === "undefined" || !Object3D.utilities) return;
            const lla = Object3D.utilities.getPointLla(anchor, ac.llaLocation);
            if (!lla) return;
            emitter._options.location =
                typeof V3 !== "undefined" && typeof V3.dup === "function"
                    ? V3.dup(lla)
                    : [lla[0], lla[1], lla[2]];
        } catch (err) {
            /* keep the current location */
        }
    }

    // ─── Emitters and particles ─────────────────────────────────────────────────

    function createEmitter(i) {
        const slot = slots[i];
        const options = buildEmitterOptions(i);
        options.anchor = {
            worldPosition: computeEnuOffset(slot, currentFrame()),
        };
        // `off: true` is in buildEmitterOptions; the constructor sets the
        // initial location from the anchor and geofs.aircraft.instance.
        return new geofs.fx.ParticleEmitter(options);
    }

    function destroyEmitter(slot) {
        const emitter = slot && slot.emitter;
        if (!emitter) return;
        try {
            if (typeof emitter.turnOff === "function") emitter.turnOff();
        } catch (err) {
            /* already gone */
        }
        try {
            if (typeof emitter.destroy === "function") emitter.destroy();
            else delete geofs.fx.particleEmitters[emitter._id];
        } catch (err) {
            /* already gone */
        }
        slot.emitter = null;
    }

    function eachTaggedParticle(callback) {
        if (!geofs || !geofs.fx || !geofs.fx.particles) return;
        const ids = [];
        for (const id in geofs.fx.particles) {
            const particle = geofs.fx.particles[id];
            if (particle && particle._options && particle._options.__bespokeSmoke) {
                ids.push(id);
            }
        }
        for (const id of ids) {
            const particle = geofs.fx.particles[id];
            if (particle) callback(particle);
        }
    }

    function destroyTaggedParticles() {
        eachTaggedParticle((particle) => {
            try {
                if (typeof particle.destroy === "function") particle.destroy();
                else if (particle._APIElement && typeof particle._APIElement.destroy === "function") {
                    particle._APIElement.destroy();
                }
            } catch (err) {
                /* already gone */
            }
        });
    }

    function applyColorToParticle(particle, color) {
        if (!particle || !color) return;
        try {
            const copy = cloneColor(color);
            if (typeof particle.setColor === "function") particle.setColor(copy);
            else if (particle._APIElement && typeof particle._APIElement.setColor === "function") {
                particle._APIElement.setColor(copy);
            }
        } catch (err) {
            /* particle or billboard gone */
        }
    }

    function recolorSlot(i, color) {
        eachTaggedParticle((particle) => {
            if (!particle._options || !particle._options.__bespokeSmoke) return;
            if (particle._options.__bespokeSmoke.slot !== i) return;
            applyColorToParticle(particle, color);
        });
    }

    function applySlotOn(i, on) {
        const slot = slots[i];
        if (!slot) return;
        slot.on = !!on;
        if (!section || !section.isEnabled) return;

        if (!slot.on) {
            if (slot.emitter && typeof slot.emitter.turnOff === "function") {
                slot.emitter.turnOff();
            }
            return;
        }

        if (!slot.emitter) slot.emitter = createEmitter(i);
        // Refresh the anchor and snap the emitter to the current aircraft
        // position before turning on, so the first puff does not trail from an
        // old aircraft location.
        updateSlotAnchor(i);
        resetEmitterLocation(slot);
        if (typeof slot.emitter.turnOn === "function") slot.emitter.turnOn();
    }

    function toggleSlot(i) {
        if (!section || !section.isEnabled) return;
        const slot = slots[i];
        if (!slot) return;
        const next = !slot.on;
        section.set(`slot${i + 1}On`, next);
        applySlotOn(i, next);
    }

    // ─── Game wrappers ──────────────────────────────────────────────────────────

    function installWrappers() {
        if (wrapped) return;
        wrapped = true;

        // Pre-hook: refresh anchors before emitters spawn new particles.
        geofs.fx.update = function bespokeSmokeFxUpdate() {
            updateAnchors();
            return originals.fxUpdate.apply(this, arguments);
        };

        // Post-hook: tint tagged particles right after their billboard exists.
        geofs.fx.Particle.prototype.create = function bespokeSmokeParticleCreate() {
            const result = originals.particleCreate.apply(this, arguments);
            const tag = this._options && this._options.__bespokeSmoke;
            if (tag) {
                const slot = slots[tag.slot];
                if (slot && slot.color) applyColorToParticle(this, slot.color);
            }
            return result;
        };

        // Skip our tagged particles when the game recolours all particles for
        // the day/night cloud colour, but still update every game particle.
        geofs.fx.setParticlesColor = function bespokeSmokeSetParticlesColor(color) {
            const particles = geofs.fx.particles;
            if (!particles) return;
            for (const id in particles) {
                const particle = particles[id];
                if (!particle) continue;
                if (particle._options && particle._options.__bespokeSmoke) continue;
                if (typeof particle.setColor === "function") particle.setColor(color);
            }
        };
    }

    function restoreWrappers() {
        if (!wrapped || !originals) return;
        wrapped = false;
        geofs.fx.update = originals.fxUpdate;
        geofs.fx.Particle.prototype.create = originals.particleCreate;
        geofs.fx.setParticlesColor = originals.setParticlesColor;
    }

    // ─── Section lifecycle ──────────────────────────────────────────────────────

    function setup() {
        if (!section || !section.isEnabled) return;
        installWrappers();

        for (let i = 0; i < SLOT_COUNT; i++) {
            const slot = slots[i];
            if (!slot) continue;
            if (!slot.emitter) slot.emitter = createEmitter(i);
            if (slot.on) {
                updateSlotAnchor(i);
                resetEmitterLocation(slot);
                if (typeof slot.emitter.turnOn === "function") slot.emitter.turnOn();
            } else if (typeof slot.emitter.turnOff === "function") {
                slot.emitter.turnOff();
            }
        }
    }

    function teardown() {
        for (const slot of slots) {
            if (!slot) continue;
            destroyEmitter(slot);
        }
        destroyTaggedParticles();
        restoreWrappers();
    }

    // ─── Keybinds ───────────────────────────────────────────────────────────────

    function onSlotKey(i, e) {
        if (!section || !section.isEnabled) return;
        if (e && isTypingTarget(e.target)) return;
        toggleSlot(i);
    }

    function clearSlotKey(slotNumber) {
        const lsName = `slot${slotNumber}Key`;
        if (section) section.set(lsName, UNBOUND);
        const button = document.getElementById(`${PREFIX}:${lsName}`);
        if (button) button.textContent = UNBOUND;
    }

    // ─── UI ─────────────────────────────────────────────────────────────────────

    function buildMenu() {
        section.addSubHeading("Shared Smoke Settings");
        section.addDropdown(
            "Texture",
            "texture",
            {
                whitesmoke: "whitesmoke",
                smoke: "smoke",
                darkSmoke: "darkSmoke",
            },
            DEFAULTS.texture,
        );
        section.addItem("Emission Rate", "rate", "number", DEFAULTS.rate);
        section.addItem("Lifetime (ms)", "life", "number", DEFAULTS.life);
        section.addItem("Start Scale", "startScale", "number", DEFAULTS.startScale);
        section.addItem("End Scale", "endScale", "number", DEFAULTS.endScale);
        section.addItem("Start Opacity", "startOpacity", "number", DEFAULTS.startOpacity);
        section.addItem("End Opacity", "endOpacity", "number", DEFAULTS.endOpacity);

        const easingOptions = {};
        for (const name of easingNames) easingOptions[name] = name;
        section.addDropdown("Easing", "easing", easingOptions, DEFAULTS.easing);

        section.addItem("Near Culling Distance (m)", "near", "number", DEFAULTS.near);
        section.addItem("Far Culling Distance (m)", "far", "number", DEFAULTS.far);

        for (let slotNumber = 1; slotNumber <= SLOT_COUNT; slotNumber++) {
            const i = slotNumber - 1;
            section.addSubHeading(`Slot ${slotNumber}`);
            section.addItem(`Slot ${slotNumber} On`, `slot${slotNumber}On`, "checkbox", false);
            section.addShortcut(
                `Slot ${slotNumber} Keybind`,
                `slot${slotNumber}Key`,
                UNBOUND,
                (e) => onSlotKey(i, e),
            );
            section.addButton(`Clear Slot ${slotNumber} Keybind`, () => clearSlotKey(slotNumber));
            section.addItem(
                `Slot ${slotNumber} Colour (hex)`,
                `slot${slotNumber}Color`,
                "text",
                DEFAULT_HEX,
            );
            section.addItem(
                `Slot ${slotNumber} Right / Left (m)`,
                `slot${slotNumber}Right`,
                "number",
                0,
            );
            section.addItem(
                `Slot ${slotNumber} Forward / Back (m)`,
                `slot${slotNumber}Forward`,
                "number",
                0,
            );
            section.addItem(
                `Slot ${slotNumber} Up / Down (m)`,
                `slot${slotNumber}Up`,
                "number",
                0,
            );
        }
    }

    function registerListeners() {
        section.on("toggle", (enabled) => {
            if (enabled === true || enabled === "true") setup();
            else teardown();
        });

        for (const key of SHARED_KEYS) {
            section.on(`${key}:change`, applySharedToEmitters);
        }

        for (let i = 0; i < SLOT_COUNT; i++) {
            const slotNumber = i + 1;

            section.on(`slot${slotNumber}On:change`, (value) => {
                applySlotOn(i, value === true || value === "true");
            });

            section.on(`slot${slotNumber}Color:change`, () => {
                const slot = slots[i];
                if (!slot) return;
                const hex = readValidHex(slotNumber);
                slot.colorHex = hex;
                slot.color = makeColor(hex);
                recolorSlot(i, slot.color);
            });

            for (const axis of ["Right", "Forward", "Up"]) {
                section.on(`slot${slotNumber}${axis}:change`, () => {
                    const slot = slots[i];
                    if (!slot) return;
                    slot[axis.toLowerCase()] = num(
                        section.get(`slot${slotNumber}${axis}`),
                        0,
                    );
                    updateSlotAnchor(i);
                });
            }
        }
    }

    // ─── Init ───────────────────────────────────────────────────────────────────

    function init() {
        const easingMap = geofs.utils && geofs.utils.easingFunctions;
        easingNames = easingMap ? Object.keys(easingMap) : [];
        if (!easingNames.length) easingNames = ["linear"];

        section = new window.BUIM("Smoke", PREFIX);
        buildMenu();

        // Keep the unwrapped game methods so teardown restores them exactly.
        originals = {
            fxUpdate: geofs.fx.update,
            particleCreate: geofs.fx.Particle.prototype.create,
            setParticlesColor: geofs.fx.setParticlesColor,
        };

        slots = new Array(SLOT_COUNT);
        for (let i = 0; i < SLOT_COUNT; i++) readSlot(i);

        registerListeners();

        if (section.isEnabled) setup();
    }

    waitForReady();
})();
