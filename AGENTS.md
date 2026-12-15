# AGENTS.md — Bespoke Client

Guide for AI agents and developers working on Bespoke Client, a runtime
userscript suite for GeoFS (a Cesium-based browser flight simulator).

Read `README.md` and `LICENCE` first.

## Project at a glance

- **No build step, no package manager, no tests.** Source files are plain JS
  fetched at runtime from GitHub (`dev` branch raw URLs).
- `main.user.js` — Tampermonkey entry point. It fetches
  `src/main.js` from the `dev` branch and injects it as a `<script>`.
- `src/main.js` — bootstrap. Waits until `geofs`, `ui`, `multiplayer`,
  `geofs.api.map` and `geofs.api.viewer` exist. Then loads all `helpers`
  sequentially, then all `scripts` sequentially. Defines the global
  `getUrl(path)`, `addCode(url, place)`, `loadScripts(map)`, and
  `window.bespokeClient` (`data.jeelizModels`).
- `src/helpers/` — shared runtime libraries, loaded before scripts:
  - `buim/main.js` + `buim/style.css` — **BUIM** (Bespoke User Interface
    Manager): floating settings menu. `new window.BUIM(name, prefix)` creates
    a toggleable section. Persists every setting in `localStorage` as
    `prefix:key`. Provides `addItem`, `addDropdown`, `addButton`,
    `addSubHeading`, `addShortcut`, `get`, `getBool`, `set`, `isEnabled`,
    `on(event, fn)`, `emit(event, data)`. Emits `${prefix}:toggle`,
    `${prefix}:reset`, and `${prefix}:${lsName}:change`. The reset button
    clears all `prefix:*` keys and reloads the page.
  - `buim/panel.js` — `window.createHudPanel({ fields, onUpdate, interval,
    cssText })`: simple fixed HUD panel with `create()` / `destroy()`.
  - `dt/dt.js` — sets `window.gameDeltaTime` from the Cesium clock.
  - `silk/main.js` — `window.Silk`: frame-rate independent value smoother
    (`setTarget`, `calibrate`, `setEnabled`, `update`, `get`).
  - `jeeliz/main.js` + `models/*.json` — face tracking for Lookout.
- `src/scripts/` — feature modules. Each is an IIFE loaded after the helpers:
  - `benevolance` — dark/transparent theme, map tile styles, remove "Foo"
    players (overrides map/multiplayer rendering methods).
  - `utilities` — misc utilities in one BUIM section. `main.js` builds the
    section and loads the other files; each file registers itself:
    `chatFix.js` (chat keybind, `ui.chat.showInput`), `spoilerArming.js`
    (air spoiler arming, touchdown deploy, green `SPLR ARM` pad label).
  - `freelook` — pointer-lock orbit camera.
  - `infoPanels` — flight data, FPS, missile list panels (`manager.js`
    loads the other files and builds the BUIM section).
  - `lookout` — webcam head tracking (jeeliz + Silk), overrides
    `geofs.camera.setRotation`.
  - `nametags` — custom multiplayer label content.
  - `overg` — G-force blackout/redout post-process shader.
  - `spam` — local chat "spam sets" mode (replaces
    `multiplayer.setChatMessage`).
  - `waypoint viz` — Cesium waypoint/path visualizer (`main.js` UI +
    `viz.js` engine).
- `classified/` — gitignored scratch/prototype scripts and external
  integrations. Never reference it from loaded code; do not commit it.

## How to develop

1. **Read the game and client API with MrWade before editing.** Never guess
   property names or method signatures. See the next section.
2. **Add a feature as a new module** in `src/scripts/<name>/main.js`:
   - Wrap the file in `(function () { ... })();`.
   - Create a section with `new window.BUIM("Display Name", "prefix")`.
   - Register it in the `scripts` map in `src/main.js`.
   - Use `window.BUIM`, `window.Silk`, `window.createHudPanel`,
     `window.gameDeltaTime`, `getUrl`, `addCode`, `loadScripts`.
   - Poll settings with `setInterval` or listen with
     `ui.on("key:change", ...)` for live updates.
   - Clean up on section disable (`on("toggle", ...)`): remove HUD panels,
     timers, listeners, shader stages, etc.
3. **Respect load order.** Helpers load before scripts; scripts load in
   object order and are awaited one by one. A module may use helpers and
   earlier globals. `utilities/chatFix` uses `ui`, and `overg` awaits its shader fetch
   via `getUrl`.
4. **Patch the game non-destructively.** Prefer wrapping an existing method:
   save the original, call it with `apply(this, arguments)`, return its
   result, and add pre/post logic. Check `find_references` (`write`, `call`,
   `read`) first — especially for methods already overridden by the client
   (`geofs.camera.setRotation`, `geofs.map.addPlayerMarker`,
   `multiplayer.User.prototype.addCallsign`, `multiplayer.update`,
   `multiplayer.setChatMessage`, `ui.expandLeft`) and for methods the game
   rewrites every frame.
5. **Survive resets and multiplayer restarts.** `multiplayer.stop()` /
   `multiplayer.start()` and flight resets recreate objects and can erase
   instance patches. Reapply hooks or patch prototypes.
6. **Use unique DOM IDs/CSS classes** and namespaced localStorage keys
   (`BUIM` does this automatically). Do not use `GM_*` APIs.
7. **Publishing:** commit on the `dev` branch. Users load `main.user.js`,
   which always pulls `src/main.js` and all modules from `dev`. A broken
   `dev` branch breaks every user immediately. Test before pushing.

## Developing with the MrWade MCP (use heavily)

MrWade is a local MCP server at
`/Users/sumi/Documents/Programming/MrWade` (outside this repo). It holds an
extracted snapshot of the real GeoFS game (`beta.geo-fs.com`, v4) plus all
Bespoke Client source files captured by loading `main.user.js`. It indexes
symbols, schema, and cross-references.

### Tools and when to use them

1. `get_game_map` — start here. Returns the top-level compressed TypeScript
   map (`geofs`, `ui`, `instruments`, client globals), the captured client
   files, and auto-discovered client globals.
2. `inspect_schema(path, max_depth)` — expand a dot-path such as
   `geofs.camera` or `geofs.aircraft.instance`. Gives exact property names,
   types, and `@loc` source lines. Use it to confirm every property you
   read or mutate.
3. `find_references(symbol, kind)` — find `read` / `write` / `call` sites
   across both the game and the custom client. Client matches are listed
   first. Use this before patching any method or property:
   - Check client matches so you do not overwrite an existing Bespoke hook.
   - Check `write` sites to see if the game loop overwrites the value.
4. `read_symbol(symbol, context_lines)` — exact implementation, file, line
   and parameters. Add `context_lines` to see closure variables.
5. `read_lines(start_line, end_line, file)` — read ranges of
   `game.pretty.js` or a client file such as `clients/lookout__main.js`.
6. `search_code(query, is_regex, file)` — keyword/regex search across
   symbol paths and source lines. Client files are searched before the game.
   Use it when you do not know which namespace owns a feature.
7. `verify_userscript(script, wait_ms)` — launches the real game headless,
   injects Bespoke Client first, waits for `BUIM` and `Silk`, then injects
   your script and reports runtime errors and console logs. Use it to test
   a standalone userscript or patch alongside the client.

### Required workflow

Before writing code that touches the game:

1. Call `get_game_map` (if the map is not already in context).
2. Call `inspect_schema` on the relevant namespace.
3. Call `find_references` on each method/property you plan to patch or
   mutate. Read the **client matches first**.
4. Call `read_symbol` (with context) or `read_lines` to see the real
   implementation.
5. Only then write the code. Run `verify_userscript` when testing a
   candidate script.

### Keeping MrWade in sync

The snapshot is built by `npm run extract` in the MrWade folder. Re-run it
after changing Bespoke Client files or switching game versions so the MCP
sees your current code. MrWade stores its data in
`/Users/sumi/Documents/Programming/MrWade/data` (`game.pretty.js`,
`clients/*`, `schema.json`, `symbols.json`, `xrefs.json`,
`manifest.json`).

**Troubleshooting:** if MrWade tools return
`Missing /Users/sumi/data/game.pretty.js`, the server resolved its relative
`./data` path from the wrong working directory. Start/configure the MCP
server with `cwd` set to the MrWade folder (or run `npm run extract` there
and ensure the server's cwd is MrWade).

## Quick checklist

- [ ] Used MrWade (`get_game_map` → `inspect_schema` → `find_references` → `read_symbol`) before coding.
- [ ] Wrapped game methods instead of replacing them, and handled resets.
- [ ] Registered new module in `src/main.js` `scripts`.
- [ ] Uses BUIM section with a unique prefix and cleans up on disable.
- [ ] No edits to `classified/` used by loaded code
