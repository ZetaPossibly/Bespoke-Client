(function () {
  const prefix = "freelook";
  const freeLookUi = new window.BUIM("Freelook", prefix)
    .addSlider("X Sensitivity: ", "xSens", {
      min: 0.01,
      max: 1,
      step: 0.01,
      defaultValue: 0.2,
    })
    .addSlider("Y Sensitivity: ", "ySens", {
      min: 0.01,
      max: 1,
      step: 0.01,
      defaultValue: 0.2,
    })
    .addSlider("Smooth Speed: ", "SmoothSpeed", {
      min: 1,
      max: 100,
      step: 1,
      defaultValue: 20,
    })
    .addItem("Lock Freelook (press to toggle): ", "lock", "checkbox", false);

  let tiltSilk = new Silk(0, { speed: freeLookUi.getNumber("SmoothSpeed", 54), sensitivity: freeLookUi.getNumber("ySens", 0.2) });
  let headingSilk = new Silk(0, { speed: freeLookUi.getNumber("SmoothSpeed", 54), sensitivity: freeLookUi.getNumber("xSens", 0.2) });

  let isActive = false;
  let isResetAnimating = false;

  let freeLookBase = [0, 0];
  const canvas = document.querySelector("canvas");

  // find shortest straight route to resting
  function shortestDelta(from, to) {
    let d = (to - from) % 360;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  }

  function resetSilks() {
    headingSilk.setCurrent(0);
    tiltSilk.setCurrent(0);
  }

  function requestLock() {
    if (!canvas || typeof canvas.requestPointerLock !== "function") {
      deactivate();
      return;
    }
    if (document.pointerLockElement === canvas) return;

    const lock = canvas.requestPointerLock();
    if (lock) lock.catch(deactivate);
  }

  function releaseLock() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  function activate() {
    if (isActive) return;

    const orientations = geofs.camera.currentDefinition?.orientations?.current;
    if (!orientations || !geofs.camera.isHandlingMouseRotation()) return;

    freeLookBase = [orientations[0], orientations[1]];
    isResetAnimating = false;
    resetSilks();

    isActive = true;
    requestLock();
  }

  function updateSilkSettings() {
    const smoothSpeed = freeLookUi.getNumber("SmoothSpeed", 54);
    headingSilk.speed = smoothSpeed;
    headingSilk.sensitivity = freeLookUi.getNumber("xSens", 0.2);
    tiltSilk.speed = smoothSpeed;
    tiltSilk.sensitivity = freeLookUi.getNumber("ySens", 0.2);
  }

  ["SmoothSpeed", "xSens", "ySens"].forEach((key) => {
    freeLookUi.on(`${key}:change`, updateSilkSettings);
  });

  function deactivate() {
    if (!isActive) return;

    isActive = false;
    isResetAnimating = true;
    releaseLock();
  }

  $(document).on("cameraChange", () => {
    isResetAnimating = false;
    resetSilks();

    if (!isActive) return;

    // lookAround is a no-op in free/chase/cockpitless views.
    if (!geofs.camera.isHandlingMouseRotation()) {
      isActive = false;
      releaseLock();
      return;
    }

    const orientations = geofs.camera.currentDefinition?.orientations?.current;
    if (orientations) freeLookBase = [orientations[0], orientations[1]];
  });

  document.addEventListener("pointerlockchange", () => {
    if (isActive && document.pointerLockElement !== canvas) deactivate();
  });
  document.addEventListener("pointerlockerror", deactivate);
  window.addEventListener("blur", deactivate);

  freeLookUi.addShortcut(
    "Use Freelook: ",
    "hotkey",
    "KeyZ&,false&,false&,false&,false",
    () => {
      if (freeLookUi.getBool("lock", false)) {
        if (isActive) deactivate();
        else activate();
      } else {
        activate();
      }
    },
    () => {
      if (freeLookUi.getBool("lock", false)) return;
      deactivate();
    },
  );

  geofs.api.viewer.scene.preRender.addEventListener(() => {
    const resetSpeed = freeLookUi.getNumber("ResetSpeed", 0.25);

    if (isActive) {
      // Sync speed from UI each frame so live tweaks take effect
      headingSilk.speed = freeLookUi.getNumber("SmoothSpeed", 54);
      tiltSilk.speed = headingSilk.speed;

      geofs.camera.lookAround(freeLookBase[0] + headingSilk.update(), freeLookBase[1] + tiltSilk.update());
    } else if (isResetAnimating) {
      const orientations = geofs.camera.currentDefinition?.orientations?.current;
      if (!orientations) {
        isResetAnimating = false;
        return;
      }

      const curH = orientations[0];
      const curT = orientations[1];
      const tgtH = freeLookBase[0];
      const tgtT = freeLookBase[1];

      const diffH = shortestDelta(curH, tgtH);
      const diffT = shortestDelta(curT, tgtT);

      const newH = curH + diffH * resetSpeed;
      const newT = curT + diffT * resetSpeed;

      if (!geofs.camera.lookAround(newH, newT)) {
        isResetAnimating = false;
        return;
      }

      if (Math.abs(diffH) < 0.05 && Math.abs(diffT) < 0.05) {
        geofs.camera.lookAround(tgtH, tgtT);
        isResetAnimating = false;
      }
    }
  });

  window.addEventListener("mousemove", (e) => {
    if (!isActive) return;

    const dx = e.movementX;
    const dy = e.movementY;

    const isCockpit = geofs.camera.currentModeName === "cockpit";

    headingSilk.setTarget(headingSilk.raw_target + dx);
    tiltSilk.setTarget(tiltSilk.raw_target + dy * (isCockpit ? -1 : 1));
  });

  if (canvas) {
    canvas.addEventListener("mousedown", () => {
      isResetAnimating = false;
    });
  }
})();
