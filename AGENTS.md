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

1. **Read the game and client API before editing.** Use MrWade for the
   base game API and cross-references. Read the current project files
   directly for Bespoke Client code, docs, and configs. Never guess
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

### Availability and startup (critical)

MrWade is a stdio MCP server that can start on demand. At the start of a
chat, `search_mcp_tools` can list the MrWade server with `tools: 0` while
the process is cold. This does **not** mean MrWade is unavailable.

- **Call MrWade directly first.** Do not use `search_mcp_tools` as a
  health check, and do not fall back to raw file searches before trying
  `call_mcp_tool`. Calling a MrWade tool directly (for example
  `get_game_map`) starts or attaches the server. Tool discovery usually
  reports all 7 tools after that.
- If a direct call fails, reconnect/enable MrWade in the Freebuff desktop
  MCP settings and check that it lists 7 tools. Keep the server command
  as `node` with arg
  `/Users/sumi/Documents/Programming/MrWade/mcp-server.mjs` and `cwd`
  `/Users/sumi/Documents/Programming/MrWade`.
- Do not assume one failed schema path means the MCP is broken. Try the
  parent path, an array path without `[0]`, or read source lines near the
  `@loc` line instead.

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

1. Inspect the compressed top-level map (`get_game_map` if not already in
   context) to locate relevant namespaces.
2. Drill down with `inspect_schema(path, max_depth)` to find exact property
   names, types, and `@loc` line numbers.
3. Use `find_references(symbol)` on any property or method you plan to
   read, mutate, or patch. Check **WRITE** and **CALL** sites so you know
   if the main game loop overwrites that property every frame or if other
   subsystems depend on it. Read the **client matches first**.
4. Use `read_symbol(symbol, context_lines)` or `read_lines(start, end)` to
   read the exact implementation and surrounding closure variables before
   writing hooks.
5. Use `search_code(query)` only when you don't know which namespace owns a
   feature.
6. After writing the userscript, run `verify_userscript` when the user
   asks to verify, when patching complex runtime behavior, or when hooks
   touch frequently rewritten game state. Read its logs and fix errors
   before reporting success. Source reading alone is not a runtime test.

### MrWade + direct project files

Use both sources for speed and accuracy:

- **MrWade is the index for the base game and cross-references.** Use
  `get_game_map` once when needed, then `inspect_schema`,
  `find_references`, `read_symbol`, `read_lines`, and `search_code` to
  confirm exact property names, `write`/`call` sites, and client hooks.
  Check client matches before changing any shared game method.
- **Live project files are the source of truth for Bespoke Client.** Use
  `read_files`, project `code_search`, and `glob` for current client code,
  docs, and configs. Read several files in one call. MrWade's `clients/*`
  snapshot can be stale until `npm run extract` is re-run.
- **Keep requests targeted and batched.** Batch independent searches and
  reads in one response. `read_lines` returns at most 200 lines per call;
  use `read_symbol(..., context_lines)` for closure context and multiple
  targeted ranges for long functions. Preserve exact line numbers from
  MrWade.
- **Prefer built-in search tools over shell tools.** Use `code_search`
  for text search and `glob` for file names. Do not depend on `rg` being
  installed in the terminal.
- **Do not verify from source alone.** `verify_userscript` launches the
  real game. Run it for complex patches or when runtime behavior is
  uncertain. If a UI or visual change was not run, say so in the report.

### Keeping MrWade in sync

The snapshot is built by `npm run extract` in the MrWade folder. Re-run it
after changing Bespoke Client files or switching game versions so the MCP
sees your current code. Until then, trust live project files over the
`clients/*` snapshot. MrWade stores its data in
`/Users/sumi/Documents/Programming/MrWade/data` (`game.pretty.js`,
`clients/*`, `schema.json`, `symbols.json`, `xrefs.json`,
`manifest.json`).

**Troubleshooting:** if MrWade tools return
`Missing /Users/sumi/data/game.pretty.js`, the server resolved its relative
`./data` path from the wrong working directory. Start/configure the MCP
server with `cwd` set to the MrWade folder (or run `npm run extract` there
and ensure the server's cwd is MrWade).

## Runtime Userscript Rules (Critical)

Userscripts execute **after or during page load** and cannot rewrite the
game file statically before startup. Follow these patterns strictly:

1. **Readiness Gate:** Never assume globals exist immediately. Poll or wait
   until core instances (e.g., `window.geofs?.aircraft?.instance` and
   `Cesium`) are initialized before attaching hooks.
2. **Non-Destructive Monkey-Patching:** Never copy-paste and replace a large
   game method just to inject behavior. Always wrap the original method,
   preserving `this` and return values:
   ```js
   const origFn = target.method;
   target.method = function (...args) {
     // pre-hook
     const res = origFn.apply(this, args);
     // post-hook
     return res;
   };
   ```
3. **Survive Instance Replacement / Resets:** Check reset/spawn/vehicle-change
   functions! If `geofs.aircraft.instance` (or similar objects) is replaced
   when switching vehicles or resetting flights, patches placed on the old
   instance vanish. Hook onto the **prototype**, the **spawning/reset
   function**, or re-verify/re-attach hooks safely on reset.
4. **Avoid Fighting the Game Loop:** If `find_references` shows a
   physics/render loop overwrites a variable every tick, do NOT use a
   separate `setInterval` to fight it. Hook immediately *after* that loop
   step (or wrap the setter via `Object.defineProperty`).
5. **Respect the Cesium vs. Game State Boundary:** Check whether the game
   engine drives Cesium camera/entities every frame before mutating
   `Cesium.*` objects directly; otherwise the game loop will overwrite your
   Cesium changes on the next frame.
6. **Idempotency & Isolation:** Wrap everything in an IIFE, guard against
   double injection (`if (window.__modNameLoaded) return;
   window.__modNameLoaded = true;`), avoid `GM_*` permissions unless strictly
   necessary (prefer `localStorage` + standard DOM styles), and use unique DOM
   IDs/CSS classes.
7. **Deliverable Format:** Output a complete, ready-to-paste
   `// ==UserScript==` block with `@match` set appropriately and clean inline
   comments explaining which `@loc` hooks were patched and why.

## Custom Client Integration (Bespoke Client)

The extracted API map and AST indexes ALREADY include the user's custom
client (`clients/*`, e.g., `clients/main.js`).

- Always inspect `clients/*` matches returned by `find_references`,
  `search_code`, and `@loc clients/...` tags before modifying game hooks or UI.
- If the custom client already wraps a game method (e.g. `flight.tick`,
  `ui.*`, `controls.*`), **wrap the current patched method** cleanly without
  overwriting or breaking the custom client's logic.
- Reuse the custom client's existing globals, event bus, settings store, or
  UI containers where appropriate so new scripts look and behave natively
  inside Bespoke Client.

## Quick checklist

- [ ] Called MrWade directly (not just `search_mcp_tools`) and used
      `get_game_map` → `inspect_schema` → `find_references` → `read_symbol` before coding.
- [ ] Read live project files for current client code; refreshed MrWade
      after client or game changes when needed.
- [ ] Wrapped game methods instead of replacing them, and handled resets.
- [ ] Registered new module in `src/main.js` `scripts`.
- [ ] Uses BUIM section with a unique prefix and cleans up on disable.
- [ ] Ran `verify_userscript` for complex/runtime-risky patches when needed.
- [ ] No edits to `classified/` used by loaded code
