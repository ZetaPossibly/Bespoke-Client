# Bespoke Client
__*(Alpha)*__ v1

> # An Eschaton Project.
> Made by zeta.

----
## Installaton

Bespoke Client is a script for GeoFS. Tampermonkey is reccomended. Unsure how to install the script? Check out the guide at INSTALLATION.MD

## What is it?

Bespoke Client is a community-made userscript that adds many features to GeoFS.
Some features may stop working when GeoFS updates. Here are the included features

- **Bespoke UI Manager (BUIM):** floating, configurable sections with saved
  settings, import/export, shortcuts, sliders, and color controls.
- **Benevolance:** interface styling, map tile-style selection, and player
  marker/model filtering.
- **Lookout:** optional webcam head tracking and level-horizon assistance for
  cockpit view (fully local)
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

Features may conflict with other userscripts that modify the same game functions.
Please disable any similar scripts.

## Privacy and network behavior

- The userscript downloads its JavaScript, styles, and Lookout model data from
  this repository at runtime. Installing it therefore means trusting the code
  currently published on that branch and GitHub's availability.
- Lookout asks the browser for camera access when it is enabled in cockpit
  view. Face tracking is performed in the browser; this project does not send
  camera frames anywhere. Revoke camera permission in your browser settings to
  deny access.
- Feature settings remain in the browser's GeoFS `localStorage` and will not
  automatically sync between GeoFS 3.9 and 4.0.

## License

Read [`LICENCE`](LICENCE) before using or sharing the project. It restricts
redistribution, derivative works, and commercial use; this is not an
unrestricted open-source license. The licence also describes third-party
components. Review those terms before distributing the code or describing the
project as generally reusable.

## Feedback

Use the [feedback form](https://tally.so/r/BzYANK) to report bugs or suggest
features.
