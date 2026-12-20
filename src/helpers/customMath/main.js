(() => {
    window.customMath = {
        approxDistanceLLA(lla1, lla2) {
            const R = 6371000;
            const DEG_TO_RAD = Math.PI / 180;

            const lat1 = lla1[0] * DEG_TO_RAD;
            const lon1 = lla1[1] * DEG_TO_RAD;
            const lat2 = lla2[0] * DEG_TO_RAD;
            const lon2 = lla2[1] * DEG_TO_RAD;

            const dx = R * (lat2 - lat1);
            const dy = R * (lon2 - lon1) * Math.cos((lat1 + lat2) / 2);
            const dz = (lla2[2] || 0) - (lla1[2] || 0); // Defaults to 0 if altitude is omitted

            return Math.hypot(dx, dy, dz);
        },
    };
})();
