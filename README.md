# IMPORTANT: THIS BRANCH IS UNDDER DEVELOPMENT AND NOT STABLE. PLEASE USE THE `main` BRANCH! THIS BRANCH MAY BE BROKEN AND SUSCEPTIBLE TO CONSTANT CHANGE. 

![alt text](images/Title.png)
<p align="center"><em><strong>(Alpha)</strong></em> v1</p>

<p align="center"> An Eschaton Project. </p>
<p align="center"> Made by zeta. </p>


- **IF YOU ALREADY HAVE TAMPERMONKEY: [QUICK INSTALL LINK](https://github.com/ZetaPossibly/Bespoke-Client/raw/refs/heads/main/main.user.js)**
- If you do not have tampermonkey, please read the [INSTALLATION-GUIDE](https://github.com/ZetaPossibly/Bespoke-Client/blob/main/INSTALLATION-GUIDE.md) which has step-by-step to install the script.

## What is it?

Bespoke Client is a community-made userscript that adds optional interface
and flight-simulation features to GeoFS. Some features may stop working when
GeoFS updates.

## Included features

- **Bespoke UI Manager (BUIM):** floating, configurable sections with saved
  settings, import/export, shortcuts, sliders, and color controls.
- **Benevolance:** interface styling, map tile-style selection, and player
  marker/model filtering.
- **Lookout:** optional webcam head tracking and level-horizon assistance for
  cockpit view. Face tracking runs locally in the browser.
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

Features may conflict with other userscripts that modify the same game
functions. Please disable similar scripts.

## Plan
The vision is an integrated, seamless experience for GeoFS with a modular and scalable design. I have a lot planned and the current structure means it is very easy to extend.

- Customisable chat filters (remove MRP, show only MRP, highlight vs remove, extra information per message)
- Customisable Smoke (colours, size, location, toggle keybinds etc) 
- Customisable map filters
- Friend lists, favourite locations etc
- MSFS Style landing stats
- Higher quality flight recordings
- Situational Awareness
> - Extending ability to be able to see more information and stay aware of your surroundings
> - Flight path vectoras
> - Target disgnator boxes
- Integration with other scripts, modified and improved. Integrated with the UI and extended customisability/
> - Modifiedd Autothrottle Integration + keybinds for mouseless control
> - Slew mode integration
> - Aircraft Fuel
... and so much more to create the best one stop shop for every GeoFS player, regardless of what they are doing.

If you want me to integrate your script, please DM me on discord @zetainbeta_43414

## Privacy and network behavior

- The userscript downloads its JavaScript, styles, and Lookout model data from
  this repository's `main` branch at runtime. Installing it means trusting the
  code currently published on that branch and GitHub's availability.
- Lookout asks the browser for camera access when enabled in cockpit view.
  Face tracking is performed in the browser.
- Feature settings are stored in the browser's GeoFS `localStorage` and do
  not automatically sync between GeoFS 3.9 and 4.0.

## License

Read [`LICENCE`](LICENCE) before using or sharing the project. It restricts
redistribution, derivative works, and commercial use; this is not an
unrestricted open-source license. The licence also describes third-party
components. Review those terms before distributing the code or describing the
project as generally reusable.

## Feedback

Use the [feedback form](https://tally.so/r/BzYANK) to report bugs or suggest
features.
