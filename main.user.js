// ==UserScript==
// @name         Bespoke Client
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  A bespoke client for GeoFS, by Zeta
// @author       Zeta
// @match        https://*.geo-fs.com/geofs.php?v=*
// @run-at       document-idle
// @downloadURL  https://github.com/ZetaPossibly/Bespoke-Client/raw/refs/heads/dev/main.user.js
// @updateURL    https://github.com/ZetaPossibly/Bespoke-Client/raw/refs/heads/dev/main.user.js
// @grant        none
// ==/UserScript==

// Loads the latest version of the client.
await loadClient();

async function loadClient() {
    try {
        const response = await fetch("https://raw.githubusercontent.com/ZetaPossibly/Bespoke-Client/refs/heads/dev/src/main.js");
        const script = document.createElement("script");
        script.textContent = await response.text();
        document.body.appendChild(script);
    } catch (err) {
        alert("Fetch error:", err);
    }
}


