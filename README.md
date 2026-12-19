# Bespoke Client

## Get Bespoke Client running

You do not need to be a developer. Bespoke Client is an add-on script for the
GeoFS website.

1. **Install Tampermonkey**, the browser add-on that runs user scripts:
   [Chrome / Chromium](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo)
   or [Firefox](https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/).
2. **Install Bespoke Client:** open the
   [Bespoke Client install script](https://raw.githubusercontent.com/ZetaPossibly/Bespoke-Client/main/main.user.js).
   Tampermonkey will show an install page; choose **Install**.
3. **Open or refresh GeoFS** at [geo-fs.com](https://www.geo-fs.com/). Click
   **BESPOKE** in the in-game controls to open the menu, then turn on the
   sections you want.

If clicking the install link shows code instead, make sure Tampermonkey is
installed and enabled, then open the link again. For help or to report a
problem, use the [feedback form](https://tally.so/r/BzYANK).

## What is it?

Bespoke Client is a community-made userscript that adds optional interface
and flight-simulation features to GeoFS. It runs in your browser on the GeoFS
page and is not an official GeoFS product. Some features may stop working
when GeoFS changes.

## Status

The `dev` branch is a staging branch. The published userscript and runtime
loader track `main`; install the release from `main` after the changes have
been merged there. The project currently has no automated test suite, build
step, or CI workflow. Syntax checks alone do not verify behavior in GeoFS.

The userscript matches `https://*.geo-fs.com/geofs.php?v=*`. It uses no
Tampermonkey-specific privileged grants. Feature settings are stored in the
browser's `localStorage` for the GeoFS site; use the menu's reset control to
clear Bespoke Client settings.

## Included features

- **Bespoke UI Manager (BUIM):** floating, configurable sections with saved
  settings, import/export, shortcuts, sliders, and color controls.
- **Benevolance:** interface styling, map tile-style selection, and player
  marker/model filtering.
- **Lookout:** optional webcam head tracking and level-horizon assistance for
  cockpit view.
- **Freelook:** orbit camera controls.
- **Information Panels:** flight details, FPS, and a missile list.
- **Waypoint Visualizer:** route and waypoint display, styling, altitude
  controls, and route synchronization.
- **OverG Shaders:** configurable blackout/redout effects and G-suit settings.
- **Nametags:** configurable multiplayer label information and formatting.
- **Utilities:** chat input key handling and spoiler arming/deployment options.
- **Smoke:** configurable visual smoke slots, colors, and emission settings.
- **Private Spam:** a local-only typing practice mode. While active, typed
  messages are displayed locally and are not sent through multiplayer chat.
- **Christmas Snow:** optional decorative snow effects.

Features may require compatible GeoFS APIs and can conflict with other
userscripts that modify the same game functions.

## Privacy and network behavior

- The userscript downloads its JavaScript, styles, and Lookout model data from
  this repository's `main` branch at runtime. Installing it therefore means
  trusting the code currently published on that branch and GitHub's
  availability.
- Lookout asks the browser for camera access when it is enabled in cockpit
  view. Face tracking is performed in the browser; this project does not send
  camera frames to a Bespoke Client server. Revoke camera permission in your
  browser settings to deny access.
- Map tiles come from the provider selected in Benevolance. Nametags also
  request GeoFS pilot data to display account IDs.
- Feature settings remain in the browser's GeoFS `localStorage`; the client
  does not provide a settings server.

## Development and verification

Source is plain JavaScript with no package manager or build step. The runtime
entry point is `main.user.js`; it loads `src/main.js`, which then fetches the
helpers and feature modules from the `main` branch. For local checks, run
`node --check` on the changed JavaScript files and `git diff --check`.

There are no automated tests or configured CI workflows. Before publishing
changes, manually smoke-test startup and the affected features in GeoFS,
including camera permission behavior if testing Lookout. Review the browser
console for runtime errors.

## License

Read [`LICENCE`](LICENCE) before using or sharing the project. It restricts
redistribution, derivative works, and commercial use; this is not an
unrestricted open-source license. The licence also describes third-party
components. Review those terms before distributing the code or describing the
project as generally reusable.

## Feedback

Use the [feedback form](https://tally.so/r/BzYANK) to report bugs or suggest
features.
