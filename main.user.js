// ==UserScript==
// @name         Bespoke Client [HMD BRANCH]
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  A bespoke client for GeoFS, by Zeta
// @author       Zeta
// @match        https://*.geo-fs.com/geofs.php?v=*
// @run-at       document-idle
// @downloadURL  https://raw.githubusercontent.com/ZetaPossibly/Bespoke-Client/main/main.user.js
// @updateURL    https://raw.githubusercontent.com/ZetaPossibly/Bespoke-Client/main/main.user.js
// @grant        none
// ==/UserScript==

// Loads the latest version of the client.
await loadClient();

async function loadClient() {
    try {
        const response = await fetch(
            "https://raw.githubusercontent.com/ZetaPossibly/Bespoke-Client/hmd/src/main.js",
        );
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        const script = document.createElement("script");
        script.textContent = await response.text();
        document.body.appendChild(script);
    } catch (err) {
        console.error("Bespoke Client failed to load.", err);
        alert("Bespoke Client could not be loaded.  Please refresh the page. If the error persists past refresh, please take screenshot of the error that appears after this!");
        alert("Error: ", err);
        alert(`Check the browser console and take screenshot if you can, and submit this to the developer on discord @zetainbeta_43414!`);
    }
}


