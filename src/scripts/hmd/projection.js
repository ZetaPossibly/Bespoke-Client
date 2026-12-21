(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.projectionLoaded) return;
    HMD.projectionLoaded = true;

    const DIRECTION_RANGE_M = 10000;

    class ProjectionService {
        constructor() {
            this.rangeMeters = DIRECTION_RANGE_M;
            this.aperture = {
                shape: "rect",
                x: 0,
                y: 0,
                w: 0,
                h: 0,
                cx: 0,
                cy: 0,
                radiusX: 0,
                radiusY: 0,
            };
            this.scratch = null;
            this._ensureScratch();
        }

        _ensureScratch() {
            if (this.scratch) return true;
            const Cesium = window.Cesium;
            if (!Cesium) return false;
            const Cartesian3 = Cesium.Cartesian3;
            const Cartesian2 = Cesium.Cartesian2;
            this.scratch = {
                target: new Cartesian3(),
                diff: new Cartesian3(),
                dir: new Cartesian3(),
                origin: new Cartesian3(),
                window: new Cartesian2(),
                column: new Cesium.Cartesian4(),
                enuFrame: {
                    matrix: new Cesium.Matrix4(),
                    east: new Cartesian3(),
                    north: new Cartesian3(),
                    up: new Cartesian3(),
                },
                clamped: { x: 0, y: 0, angleRad: 0, clamped: false },
            };
            return true;
        }

        setViewport(width, height) {
            const w = Number.isFinite(width) && width > 0 ? width : 0;
            const h = Number.isFinite(height) && height > 0 ? height : 0;
            const ap = this.aperture;
            ap.shape = "rect";
            ap.x = 0;
            ap.y = 0;
            ap.w = w;
            ap.h = h;
            ap.cx = w / 2;
            ap.cy = h / 2;
            ap.radiusX = w / 2;
            ap.radiusY = h / 2;
            return ap;
        }

        setAperture(aperture) {
            if (!aperture) return this.aperture;
            const ap = this.aperture;
            ap.shape = aperture.shape || "rect";
            ap.x = Number.isFinite(aperture.x) ? aperture.x : 0;
            ap.y = Number.isFinite(aperture.y) ? aperture.y : 0;
            ap.w = Number.isFinite(aperture.w) ? aperture.w : 0;
            ap.h = Number.isFinite(aperture.h) ? aperture.h : 0;
            ap.cx = Number.isFinite(aperture.cx) ? aperture.cx : ap.x + ap.w / 2;
            ap.cy = Number.isFinite(aperture.cy) ? aperture.cy : ap.y + ap.h / 2;
            ap.radiusX = Number.isFinite(aperture.radiusX)
                ? aperture.radiusX
                : ap.shape === "circle"
                  ? Math.min(ap.w, ap.h) / 2
                  : ap.w / 2;
            ap.radiusY = Number.isFinite(aperture.radiusY)
                ? aperture.radiusY
                : ap.shape === "circle"
                  ? Math.min(ap.w, ap.h) / 2
                  : ap.h / 2;
            return ap;
        }

        projectWorld(lla, out) {
            const result = out || { x: NaN, y: NaN, inFront: false };
            result.x = NaN;
            result.y = NaN;
            result.inFront = false;
            if (!lla || lla.length < 3) return result;
            if (!this._ensureScratch()) return result;

            const geofsRef = window.geofs;
            const viewer = geofsRef && geofsRef.api && geofsRef.api.viewer;
            const scene = viewer && viewer.scene;
            const camera = scene && scene.camera;
            if (!scene || !camera) return result;

            const lat = lla[0];
            const lon = lla[1];
            const alt = lla[2];
            if (
                typeof lat !== "number" ||
                typeof lon !== "number" ||
                typeof alt !== "number" ||
                !Number.isFinite(lat) ||
                !Number.isFinite(lon) ||
                !Number.isFinite(alt)
            ) {
                return result;
            }

            const Cesium = window.Cesium;
            const scratch = this.scratch;
            Cesium.Cartesian3.fromDegrees(
                lon,
                lat,
                alt,
                Cesium.Ellipsoid.WGS84,
                scratch.target,
            );
            Cesium.Cartesian3.subtract(scratch.target, camera.positionWC, scratch.diff);
            if (Cesium.Cartesian3.dot(camera.directionWC, scratch.diff) <= 0) {
                return result;
            }
            const projected = Cesium.SceneTransforms.worldToWindowCoordinates(
                scene,
                scratch.target,
                scratch.window,
            );
            if (
                !projected ||
                !Number.isFinite(projected.x) ||
                !Number.isFinite(projected.y)
            ) {
                return result;
            }
            result.x = projected.x;
            result.y = projected.y;
            result.inFront = true;
            return result;
        }

        projectDirection(unitWorldDir, out) {
            const result = out || { x: NaN, y: NaN, inFront: false };
            result.x = NaN;
            result.y = NaN;
            result.inFront = false;
            if (!unitWorldDir) return result;
            if (!this._ensureScratch()) return result;

            let dx;
            let dy;
            let dz;
            if (Array.isArray(unitWorldDir)) {
                dx = unitWorldDir[0];
                dy = unitWorldDir[1];
                dz = unitWorldDir[2];
            } else {
                dx = unitWorldDir.x;
                dy = unitWorldDir.y;
                dz = unitWorldDir.z;
            }
            if (
                typeof dx !== "number" ||
                typeof dy !== "number" ||
                typeof dz !== "number" ||
                !Number.isFinite(dx) ||
                !Number.isFinite(dy) ||
                !Number.isFinite(dz)
            ) {
                return result;
            }
            if (dx === 0 && dy === 0 && dz === 0) return result;

            const geofsRef = window.geofs;
            const viewer = geofsRef && geofsRef.api && geofsRef.api.viewer;
            const scene = viewer && viewer.scene;
            const camera = scene && scene.camera;
            if (!scene || !camera) return result;

            const Cesium = window.Cesium;
            const scratch = this.scratch;
            Cesium.Cartesian3.fromElements(dx, dy, dz, scratch.dir);
            Cesium.Cartesian3.normalize(scratch.dir, scratch.dir);
            Cesium.Cartesian3.multiplyByScalar(
                scratch.dir,
                this.rangeMeters,
                scratch.target,
            );
            Cesium.Cartesian3.add(camera.positionWC, scratch.target, scratch.target);
            Cesium.Cartesian3.subtract(scratch.target, camera.positionWC, scratch.diff);
            if (Cesium.Cartesian3.dot(camera.directionWC, scratch.diff) <= 0) {
                return result;
            }
            const projected = Cesium.SceneTransforms.worldToWindowCoordinates(
                scene,
                scratch.target,
                scratch.window,
            );
            if (
                !projected ||
                !Number.isFinite(projected.x) ||
                !Number.isFinite(projected.y)
            ) {
                return result;
            }
            result.x = projected.x;
            result.y = projected.y;
            result.inFront = true;
            return result;
        }

        getEnuFrame(lla, out) {
            if (!this._ensureScratch()) return null;
            if (
                !lla ||
                lla.length < 3 ||
                typeof lla[0] !== "number" ||
                typeof lla[1] !== "number" ||
                typeof lla[2] !== "number" ||
                !Number.isFinite(lla[0]) ||
                !Number.isFinite(lla[1]) ||
                !Number.isFinite(lla[2])
            ) {
                return null;
            }
            const Cesium = window.Cesium;
            const scratch = this.scratch;
            const frame = out || scratch.enuFrame;
            Cesium.Cartesian3.fromDegrees(
                lla[1],
                lla[0],
                lla[2],
                Cesium.Ellipsoid.WGS84,
                scratch.origin,
            );
            Cesium.Transforms.eastNorthUpToFixedFrame(
                scratch.origin,
                Cesium.Ellipsoid.WGS84,
                frame.matrix,
            );
            Cesium.Matrix4.getColumn(frame.matrix, 0, scratch.column);
            frame.east.x = scratch.column.x;
            frame.east.y = scratch.column.y;
            frame.east.z = scratch.column.z;
            Cesium.Matrix4.getColumn(frame.matrix, 1, scratch.column);
            frame.north.x = scratch.column.x;
            frame.north.y = scratch.column.y;
            frame.north.z = scratch.column.z;
            Cesium.Matrix4.getColumn(frame.matrix, 2, scratch.column);
            frame.up.x = scratch.column.x;
            frame.up.y = scratch.column.y;
            frame.up.z = scratch.column.z;
            return frame;
        }

        clampToAperture(x, y, inFront, margin, out) {
            const result = out || (this.scratch ? this.scratch.clamped : null);
            if (!result) return { x: 0, y: 0, angleRad: 0, clamped: false };
            const ap = this.aperture;
            const cx = ap.cx;
            const cy = ap.cy;
            const m = Number.isFinite(margin) && margin > 0 ? margin : 0;

            const hasPoint =
                !!inFront && Number.isFinite(x) && Number.isFinite(y);
            let dx = hasPoint ? x - cx : NaN;
            let dy = hasPoint ? y - cy : NaN;

            if (ap.shape === "circle") {
                const rx = Math.max(0, ap.radiusX - m);
                const ry = Math.max(0, ap.radiusY - m);
                let inside = false;
                if (hasPoint) {
                    const nx = rx > 0 ? dx / rx : 0;
                    const ny = ry > 0 ? dy / ry : 0;
                    inside = nx * nx + ny * ny <= 1;
                }
                if (inside) {
                    result.x = x;
                    result.y = y;
                    result.angleRad = Math.atan2(dy, dx);
                    result.clamped = false;
                    return result;
                }
                if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) {
                    dx = 0;
                    dy = -1;
                }
                const angle = Math.atan2(dy, dx);
                const ux = Math.cos(angle);
                const uy = Math.sin(angle);
                result.x = cx + ux * rx;
                result.y = cy + uy * ry;
                result.angleRad = angle;
                result.clamped = true;
                return result;
            }

            const minX = ap.x + m;
            const maxX = Math.max(minX, ap.x + ap.w - m);
            const minY = ap.y + m;
            const maxY = Math.max(minY, ap.y + ap.h - m);
            if (hasPoint) {
                const inside = x >= minX && x <= maxX && y >= minY && y <= maxY;
                if (inside) {
                    result.x = x;
                    result.y = y;
                    result.angleRad = Math.atan2(dy, dx);
                    result.clamped = false;
                    return result;
                }
            }
            if (dx === 0 && dy === 0) {
                dx = 0;
                dy = -1;
            }
            if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
                dx = 0;
                dy = -1;
            }
            const angle = Math.atan2(dy, dx);
            const ux = Math.cos(angle);
            const uy = Math.sin(angle);
            let t = Infinity;
            if (ux > 1e-9) t = Math.min(t, (maxX - cx) / ux);
            else if (ux < -1e-9) t = Math.min(t, (minX - cx) / ux);
            if (uy > 1e-9) t = Math.min(t, (maxY - cy) / uy);
            else if (uy < -1e-9) t = Math.min(t, (minY - cy) / uy);
            if (!Number.isFinite(t)) t = 0;
            result.x = cx + ux * t;
            result.y = cy + uy * t;
            result.angleRad = angle;
            result.clamped = true;
            return result;
        }
    }

    HMD.ProjectionService = ProjectionService;
    HMD.createProjectionService = () => new ProjectionService();
    HMD.DIRECTION_RANGE_M = DIRECTION_RANGE_M;
})();
