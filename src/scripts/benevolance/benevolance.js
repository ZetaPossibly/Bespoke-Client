(function () {
  const prefix = "benevolance";
  const mapTilesets = {
    "CartoDB Dark": "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png?key=cb1_25qo_1_eb7846a120e7b449cea89184", // using this key outside this project is fraudulent and a crime in most places
    Google: "https://mt0.google.com/vt/lyrs=m&x={x}&y={y}&z={z}",
    "GeoFS 3.9": "https://data.geo-fs.com/osm/{z}/{x}/{y}.png",
    "GeoFS 4.0": "https://data.geo-fs.com/osm25/{z}/{x}/{y}.png",
    "ESRI Satellite": "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    // "Earth at night":
      //"https://map1.vis.earthdata.nasa.gov/wmts-webmerc/VIIRS_CityLights_2012/default/2012-01-01/GoogleMapsCompatible_Level{z}/{z}/{y}/{x}.jpg",
    OSM: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  };

  const benevolanceUi = new window.BUIM("Benevolance UI", prefix);
  benevolanceUi
    .addSubHeading("Dark theme automatically enabled 'Transparent UI'. Using without it, is not supported. ")
    .addDropdown("Map Style", "MapStyle", mapTilesets, mapTilesets["CartoDB Dark"])
    .addItem("Remove Foos", "RemoveFoos", "checkbox", true)
    .addItem("Nav fade", "NavFade", "checkbox", false);

  function game_map_tileset() {
    return geofs.version === "3.9" ? mapTilesets["GeoFS 3.9"] : mapTilesets["GeoFS 4.0"];
  }

  // Stored dropdown values can point at a style removed in a later version.
  function get_selected_map_style() {
    const curStyle = benevolanceUi.get("MapStyle");
    return Object.values(mapTilesets).includes(curStyle)
      ? curStyle
      : mapTilesets["CartoDB Dark"];
  }

  // Layer "25" is the game's Leaflet map tile layer.
  function change_map_tileset(url) {
    geofs.api.map._map._layers["25"].setUrl(
      benevolanceUi.isEnabled ? url : game_map_tileset()
    );
  }

  function get_theme_css() {
    // Nav fade fades the right edge of the map viewport.
    const navFadeMask = benevolanceUi.getBool("NavFade")
      ? "linear-gradient(90deg, #ffffffe0 40%, #ffffff00 100%)"
      : "linear-gradient(90deg, #ffffffe0 100%, #ffffff00 100%)";

    return `
            .geofs-transparentUI .geofs-map-viewport {
                -webkit-mask-image: ${navFadeMask};
                backdrop-filter: blur(10px);
            }
            
            .geofs-transparentUI .geofs-ui-bottom {
                background-color: #0000005e;
                backdrop-filter: blur(5px);
            }

            /* Livery Selector */ 
            #favorites li.livery-list-item, #airlinelist li.livery-list-item, #liverylist li.livery-list-item {
                background-color: #0000005e;
                backdrop-filter: blur(5px);
            }

            .geofs-expand-left.geofs-transparentUI .geofs-chat-messages {
                left: 38%;
            }

            .geofs-transparentUI .geofs-ui-left {
                backdrop-filter: blur(5px);
            }

            .geofs-transparentUI .geofs-list {
                background: #0000003b;
            }

            .geofs-transparentUI #Qantas94Heavy-ap {
                background-color: #000000;
                backdrop-filter: blur(5px);
            }

            .geofs-transparentUI {
                color: rgb(255 255 255 / 87%);
            }

            .geofs-preferences fieldset {
                box-shadow: none;
                border: none;
                background: transparent;
                border-radius: 10px;
            }

            .geofs-preferences legend {
                color: white;
            }
            
            .geofs-preferenceForm {
                background: #00000000;
            }

            .geofs-transparentUI .geofs-ui-bottom .mdl-button {
                color: white;
            }
            
            .mdl-button.mdl-button--colored {
                color: rgb(255, 193, 7) !important;
            }

            .mdl-button--raised.mdl-button--colored {
                background-color: rgb(10 95 141);
            }

            .slider label {
                color: #d2d2d2ff;
            }

            .geofs-user-dialog {
                background-color: #0000005e;
                backdrop-filter: blur(5px);
                padding: 5px;
                font_size: 15px;
            }
            
            .geofs-haring {
                background-color: #0000007e;
                backdrop-filter: blur(10px);
                border-radius: 30px;
                margin: 2px;
                width: 40%;
                box-shadow: none !important;

            }
            .geofs-closeHaring {
                top: 15%;
                height: 75%;
                background-color: #000000ca;
                backdrop-filter: blur(10px);
                border-radius: 30px
            }
            .leaflet-popup-content-wrapper, .leaflet-popup-tip {
                background-color: #000000ca !important;
                box-shadow: none
            }

            .geofs-map-popup > button {
                color: white !important
            }
            
            .mdl-chip {
                background-color: #000000ca;
                color: white;
            }
            .mdl-menu {
                color: white
            }

            .geofs-onlyForSR {
                background: none !important;
            }

            .geofs-preferences .geofs-debug-info {
                background: none;
            }

            /* In-nav Map Style picker, placed next to the flight plan button. */
            .bespoke-nav-style {
                position: absolute;
                top: 5px;
                left: 122px;
                z-index: 2;
                display: flex;
                align-items: center;
                gap: 4px;
                height: 28px;
                max-width: calc(100% - 134px);
                padding: 0 8px;
                box-sizing: border-box;
                background-color: #000;
                border: 1px solid #888;
                border-radius: 15px;
                box-shadow: 0 0 5px #000;
                color: #fff;
                opacity: 0.65;
                transition: opacity 120ms;
                pointer-events: auto;
                backdrop-filter: blur(5px);
            }
            .bespoke-nav-style:hover,
            .bespoke-nav-style:focus-within {
                opacity: 1;
            }
            .bespoke-nav-style > .material-icons {
                font-size: 16px;
                color: #fff;
                pointer-events: none;
            }
            .bespoke-nav-style select {
                appearance: none;
                -webkit-appearance: none;
                min-width: 0;
                max-width: 135px;
                height: 26px;
                margin: 0;
                padding: 0 14px 0 0;
                border: none;
                outline: none;
                background-color: transparent;
                background-image: linear-gradient(45deg, transparent 50%, #fff 50%), linear-gradient(135deg, #fff 50%, transparent 50%);
                background-position: right 5px center, right 1px center;
                background-size: 4px 4px, 4px 4px;
                background-repeat: no-repeat;
                color: #fff;
                font-family: Helvetica, Arial, sans-serif;
                font-size: 12px;
                line-height: 26px;
                text-overflow: ellipsis;
                cursor: pointer;
            }
            .bespoke-nav-style select option {
                background: #000;
                color: #fff;
            }
        `;
  }

  function apply_styles() {
    // Theme rules solely for .geofs-transparentUI.
    geofs.preferences.interface.transparent = true;
    ui.applyPreferences();

    document.getElementById("BespokeTheme")?.remove();
    const style = document.createElement("style");
    style.id = "BespokeTheme";
    style.textContent = get_theme_css();
    document.head.appendChild(style);

    // Allow closer zoom than the game default (13), and a dark backdrop
    geofs.api.map._map.options.maxZoom = 19;
    geofs.api.map._map._panes.mapPane.parentElement.style.background = "black";
    change_map_tileset(get_selected_map_style());
    ensure_nav_style_control();
    sync_nav_style_control();
  }

  function remove_styles() {
    geofs.api.map._map.options.maxZoom = 13;
    geofs.api.map._map._panes.mapPane.parentElement.style.background = "";
    document.getElementById("BespokeTheme")?.remove();
    change_map_tileset(game_map_tileset());
    sync_nav_style_control();
  }

  // Map style picker in the nav bar, next to the flight plan button. GeoFS
  // builds the map list after the client loads, so the picker waits for
  // .geofs-map-list before attaching itself.

  let navStyleControl = null;
  let navStyleSelect = null;
  let navStyleWaitObserver = null;
  let navStyleResizeObserver = null;

  function position_nav_style_control() {
    if (!navStyleControl || !navStyleControl.isConnected) return;
    const mapList = navStyleControl.parentElement;
    const pad = mapList?.querySelector(".geofs-flightPlan-pad");
    const parent = navStyleControl.offsetParent;
    if (!pad || !parent) return;
    const parentRect = parent.getBoundingClientRect();
    const padRect = pad.getBoundingClientRect();
    navStyleControl.style.left = `${Math.round(padRect.right - parentRect.left - parent.clientLeft + 8)}px`;
    navStyleControl.style.top = `${Math.round(padRect.top - parentRect.top - parent.clientTop)}px`;
  }

  function sync_nav_style_control() {
    if (!navStyleControl || !navStyleSelect) return;
    if (!benevolanceUi.isEnabled) {
      navStyleControl.style.display = "none";
      return;
    }
    navStyleControl.style.display = "";
    position_nav_style_control();
    const curStyle = get_selected_map_style();
    if (navStyleSelect.value !== curStyle) navStyleSelect.value = curStyle;
  }

  function ensure_nav_style_control() {
    if (navStyleControl && navStyleControl.isConnected) {
      sync_nav_style_control();
      return;
    }
    const mapList = document.querySelector(".geofs-map-list");
    if (!mapList) {
      if (!navStyleWaitObserver) {
        navStyleWaitObserver = new MutationObserver(() => {
          if (!document.querySelector(".geofs-map-list")) return;
          navStyleWaitObserver.disconnect();
          navStyleWaitObserver = null;
          ensure_nav_style_control();
        });
        navStyleWaitObserver.observe(document.body, { childList: true, subtree: true });
      }
      return;
    }

    navStyleControl = document.createElement("div");
    navStyleControl.id = "bespoke-nav-style";
    navStyleControl.className = "bespoke-nav-style geofs-stopMousePropagation geofs-stopKeyboardPropagation geofs-stopKeyupPropagation";
    navStyleControl.title = "Map Style";

    const icon = document.createElement("i");
    icon.className = "material-icons";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "layers";

    navStyleSelect = document.createElement("select");
    navStyleSelect.id = "bespoke-nav-style-select";
    navStyleSelect.setAttribute("aria-label", "Map Style");
    Object.entries(mapTilesets).forEach(([name, url]) => {
      const option = document.createElement("option");
      option.value = url;
      option.textContent = name;
      navStyleSelect.appendChild(option);
    });
    navStyleSelect.value = get_selected_map_style();

    // Keep picker input from moving the map or reaching other game handlers.
    const stop = (e) => e.stopPropagation();
    [
      "click", "mousedown", "mouseup", "dblclick",
      "pointerdown", "pointerup", "touchstart", "touchend",
      "keydown", "keyup", "keypress", "wheel", "contextmenu",
    ].forEach((evt) => navStyleControl.addEventListener(evt, stop));

    navStyleSelect.addEventListener("change", (e) => {
      e.stopPropagation();
      const url = navStyleSelect.value;
      if (!Object.values(mapTilesets).includes(url)) return;
      // set() updates the BUIM dropdown without emitting MapStyle:change.
      benevolanceUi.set("MapStyle", url);
      if (benevolanceUi.isEnabled) change_map_tileset(url);
    });

    navStyleControl.appendChild(icon);
    navStyleControl.appendChild(navStyleSelect);
    mapList.appendChild(navStyleControl);
    if (typeof ResizeObserver !== "undefined") {
      if (!navStyleResizeObserver) {
        navStyleResizeObserver = new ResizeObserver(() => position_nav_style_control());
      }
      navStyleResizeObserver.disconnect();
      navStyleResizeObserver.observe(mapList);
    }
    window.addEventListener("resize", position_nav_style_control);
    sync_nav_style_control();
  }

  // Hide "Foo" players and players with no callsign from the 3D view,
  // nametags, and map markers while the section and Remove Foos are on.

  function remove_foos_active() {
    return benevolanceUi.isEnabled && benevolanceUi.getBool("RemoveFoos");
  }

  function is_foo_callsign(callsign) {
    return callsign === "Foo" || callsign === "";
  }

  // The map API passes "-" or an empty label when a player has no callsign.
  function should_hide_player_marker(id, label) {
    if (!remove_foos_active()) return false;
    if (!label || label === "-") return true;
    return is_foo_callsign(multiplayer.users[id]?.callsign);
  }

  function set_user_visibility(user, visible) {
    if (user.model && user.model.setVisibility) user.model.setVisibility(visible);
    if (user.label) user.label.show = visible;
    if (user.icon && user.icon.setVisibility) user.icon.setVisibility(visible);
  }

  function update_foo_visibility() {
    const hideFoos = remove_foos_active();
    Object.values(multiplayer.visibleUsers).forEach((user) => {
      if (!user) return;
      const hidden = hideFoos && is_foo_callsign(user.callsign);
      set_user_visibility(user, !hidden);
    });
  }

  // Remove any existing marker so it can be recreated after the option clears.
  const original_add_player_marker = geofs.map.addPlayerMarker;
  geofs.map.addPlayerMarker = function (id, icon, label) {
    if (should_hide_player_marker(id, label)) {
      if (ui.playerMarkers[id]) geofs.map.deletePlayerMarker(id);
      return;
    }
    return original_add_player_marker.apply(this, arguments);
  };

  // Patch the prototype because multiplayer.stop/start creates new User
  // objects. Foo callsign labels would otherwise appear when a model spawns.
  const original_add_callsign = multiplayer.User.prototype.addCallsign;
  multiplayer.User.prototype.addCallsign = function (callsign) {
    if (remove_foos_active() && is_foo_callsign(callsign)) return;
    return original_add_callsign.apply(this, arguments);
  };

  // Run after the game's own update so our visibility change sticks.
  const original_multiplayer_update = multiplayer.update;
  multiplayer.update = function () {
    const result = original_multiplayer_update.apply(this, arguments);
    update_foo_visibility();
    return result;
  };

  // Remove popups (geofs.api.notify) as soon as their close button is
  // clicked, and stop any other click handlers from running.
  $(document).on("click", ".geofs-closeHaring", function (e) {
    e.stopImmediatePropagation();

    $(this).parents(".geofs-haring").remove();
  });

  // Section events and startup.

  // multiplayer.stop() removes every player, so a reconnect rebuilds player
  // models, callsign labels, and map markers with the current Foo setting.
  function restart_multiplayer() {
    multiplayer.stop();
    setTimeout(() => {
      multiplayer.start();
    }, 500);
  }

  benevolanceUi.on("toggle", () => {
    if (benevolanceUi.isEnabled) {
      apply_styles();
    } else {
      remove_styles();
    }
    restart_multiplayer();
  });

  if (benevolanceUi.isEnabled) {
    apply_styles();
  } else {
    remove_styles();
  }

  benevolanceUi.on("MapStyle:change", (tileset) => {
    if (benevolanceUi.isEnabled) change_map_tileset(tileset);
    sync_nav_style_control();
  });

  benevolanceUi.on("RemoveFoos:change", () => {
    if (benevolanceUi.isEnabled) restart_multiplayer();
  });

  benevolanceUi.on("NavFade:change", () => {
    const style = document.getElementById("BespokeTheme");
    if (benevolanceUi.isEnabled && style) style.textContent = get_theme_css();
  });
})();
