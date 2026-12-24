(function () {
    "use strict";

    const HMD = (window.HMD = window.HMD || {});
    if (HMD.projectionLoaded) return;
    HMD.projectionLoaded = true;

    const DIRECTION_RANGE_M = 10000;
    const NEAR_CLIP_M = 1;
    const DEG2RAD = Math.PI / 180;

    function clamp(v, lo, hi) {
        return v < lo ? lo : v > hi ? hi : v;
    }

    function finiteOr(v, fallback) {
        return typeof v === "number" && Number.isFinite(v) ? v : fallback;
    }

    function dot3(a, b) {
        return a.x * b.x + a.y * b.y + a.z * b.z;
    }

    function invalidProjection(out) {
        const result = out || {};
        result.x = NaN;
        result.y = NaN;
        result.inFront = false;
        result.inCanvas = false;
        result.inAperture = false;
        return result;
    }

    class ProjectionService {
        constructor() {
            this.rangeMeters = DIRECTION_RANGE_M;
            this.viewportW = 0;
            this.viewportH = 0;
            this.viewer = null;
            this._enu = null;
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
                cornerRadius: 0,
            };
            this.scratch = null;
            this._ensureScratch();
            this._frameId = 0;
            this.frame = null;
            this._ensureFrame();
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
                segA: new Cartesian3(),
                segB: new Cartesian3(),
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
                nose: { x: NaN, y: NaN, inFront: false, inCanvas: false, inAperture: false },
            };
            return true;
        }

        _ensureFrame() {
            if (this.frame) return this.frame;
            const self = this;
            this.frame = {
                frameId: 0,
                mode: "monitor",
                canvasW: 0,
                canvasH: 0,
                dpr: 1,
                pxPerDeg: 1,
                aperture: this.aperture,
                enu: null,
                cameraAllowed: true,
                apertureVisible: false,
                cameraElevRad: 0,
                cameraRollRad: 0,
                ghostHorizonY: NaN,
                noseX: NaN,
                noseY: NaN,
                noseInFront: false,
                projectWorld(lla, out) {
                    return self.projectWorld(lla, out);
                },
                projectDirection(dir, out) {
                    return self.projectDirection(dir, out);
                },
                projectEnuDirection(dir, out) {
                    return self.projectEnuDirection(dir, out);
                },
                projectWorldSegment(llaA, llaB, outA, outB) {
                    return self.projectWorldSegment(llaA, llaB, outA, outB);
                },
                projectAzEl(azDeg, elDeg, out) {
                    return self.projectAzEl(azDeg, elDeg, out);
                },
                clampToAperture(x, y, inFront, margin, out) {
                    return self.clampToAperture(x, y, inFront, margin, out);
                },
                behindDirection(lla, out) {
                    return self.behindDirection(lla, out);
                },
            };
            return this.frame;
        }

        setViewport(width, height) {
            const w = Number.isFinite(width) && width > 0 ? width : 0;
            const h = Number.isFinite(height) && height > 0 ? height : 0;
            this.viewportW = w;
            this.viewportH = h;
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
            ap.cornerRadius = 0;
            return ap;
        }

        setAperture(aperture) {
            if (!aperture) return this.aperture;
            const ap = this.aperture;
            ap.shape =
                aperture.shape === "circle" || aperture.shape === "roundRect"
                    ? aperture.shape
                    : "rect";
            ap.w = Math.max(0, finiteOr(aperture.w, 0));
            ap.h = Math.max(0, finiteOr(aperture.h, 0));
            ap.cx = finiteOr(aperture.cx, finiteOr(aperture.x, 0) + ap.w / 2);
            ap.cy = finiteOr(aperture.cy, finiteOr(aperture.y, 0) + ap.h / 2);
            ap.x = finiteOr(aperture.x, ap.cx - ap.w / 2);
            ap.y = finiteOr(aperture.y, ap.cy - ap.h / 2);
            ap.radiusX = finiteOr(
                aperture.radiusX,
                ap.shape === "circle" ? Math.min(ap.w, ap.h) / 2 : ap.w / 2,
            );
            ap.radiusY = finiteOr(
                aperture.radiusY,
                ap.shape === "circle" ? Math.min(ap.w, ap.h) / 2 : ap.h / 2,
            );
            if (ap.shape === "roundRect") {
                ap.cornerRadius = Math.max(
                    0,
                    Math.min(
                        finiteOr(aperture.cornerRadius, Math.min(ap.w, ap.h) * 0.18),
                        ap.w / 2,
                        ap.h / 2,
                    ),
                );
            } else {
                ap.cornerRadius = 0;
            }
            return ap;
        }

        _resolveViewer() {
            if (this.viewer) return this.viewer;
            const geofsRef = window.geofs;
            return geofsRef && geofsRef.api && geofsRef.api.viewer;
        }

        _insideRoundRect(x, y, cx, cy, hx, hy, r) {
            const dx = Math.abs(x - cx);
            const dy = Math.abs(y - cy);
            if (dx > hx || dy > hy) return false;
            const qx = dx - (hx - r);
            const qy = dy - (hy - r);
            if (qx <= 0 || qy <= 0) return true;
            return qx * qx + qy * qy <= r * r;
        }

        _insideAperture(x, y) {
            const ap = this.aperture;
            if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
            if (!(ap.w > 0) || !(ap.h > 0)) return false;
            if (ap.shape === "circle") {
                if (!(ap.radiusX > 0) || !(ap.radiusY > 0)) return false;
                const nx = (x - ap.cx) / ap.radiusX;
                const ny = (y - ap.cy) / ap.radiusY;
                return nx * nx + ny * ny <= 1;
            }
            if (ap.shape === "roundRect") {
                return this._insideRoundRect(
                    x,
                    y,
                    ap.cx,
                    ap.cy,
                    ap.w / 2,
                    ap.h / 2,
                    ap.cornerRadius,
                );
            }
            return x >= ap.x && x <= ap.x + ap.w && y >= ap.y && y <= ap.y + ap.h;
        }

        _finalizeProjection(result) {
            if (!result.inFront) {
                result.inCanvas = false;
                result.inAperture = false;
                return result;
            }
            const x = result.x;
            const y = result.y;
            result.inCanvas =
                Number.isFinite(x) &&
                Number.isFinite(y) &&
                x >= 0 &&
                x <= this.viewportW &&
                y >= 0 &&
                y <= this.viewportH;
            result.inAperture = this._insideAperture(x, y);
            return result;
        }

        _projectWorldCartesian(scene, camera, point, result) {
            const Cesium = window.Cesium;
            const scratch = this.scratch;
            Cesium.Cartesian3.subtract(point, camera.positionWC, scratch.diff);
            if (Cesium.Cartesian3.dot(camera.directionWC, scratch.diff) <= 0) {
                return invalidProjection(result);
            }
            const projected = Cesium.SceneTransforms.worldToWindowCoordinates(
                scene,
                point,
                scratch.window,
            );
            if (
                !projected ||
                !Number.isFinite(projected.x) ||
                !Number.isFinite(projected.y)
            ) {
                return invalidProjection(result);
            }
            result.x = projected.x;
            result.y = projected.y;
            result.inFront = true;
            return this._finalizeProjection(result);
        }

        projectWorld(lla, out) {
            const result = out || {};
            if (!lla || lla.length < 3) return invalidProjection(result);
            if (!this._ensureScratch()) return invalidProjection(result);

            const viewer = this._resolveViewer();
            const scene = viewer && viewer.scene;
            const camera = scene && scene.camera;
            if (!scene || !camera) return invalidProjection(result);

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
                return invalidProjection(result);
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
            return this._projectWorldCartesian(
                scene,
                camera,
                scratch.target,
                result,
            );
        }

        projectWorldSegment(llaA, llaB, outA, outB) {
            const resultA = outA || {};
            const resultB = outB || {};
            invalidProjection(resultA);
            invalidProjection(resultB);
            if (
                !llaA ||
                llaA.length < 3 ||
                !llaB ||
                llaB.length < 3 ||
                !this._ensureScratch()
            ) {
                return false;
            }

            const viewer = this._resolveViewer();
            const scene = viewer && viewer.scene;
            const camera = scene && scene.camera;
            if (!scene || !camera) return false;

            const aLat = llaA[0];
            const aLon = llaA[1];
            const aAlt = llaA[2];
            const bLat = llaB[0];
            const bLon = llaB[1];
            const bAlt = llaB[2];
            if (
                typeof aLat !== "number" ||
                typeof aLon !== "number" ||
                typeof aAlt !== "number" ||
                typeof bLat !== "number" ||
                typeof bLon !== "number" ||
                typeof bAlt !== "number" ||
                !Number.isFinite(aLat) ||
                !Number.isFinite(aLon) ||
                !Number.isFinite(aAlt) ||
                !Number.isFinite(bLat) ||
                !Number.isFinite(bLon) ||
                !Number.isFinite(bAlt)
            ) {
                return false;
            }

            const Cesium = window.Cesium;
            const scratch = this.scratch;
            const segA = scratch.segA;
            const segB = scratch.segB;
            Cesium.Cartesian3.fromDegrees(
                aLon,
                aLat,
                aAlt,
                Cesium.Ellipsoid.WGS84,
                segA,
            );
            Cesium.Cartesian3.fromDegrees(
                bLon,
                bLat,
                bAlt,
                Cesium.Ellipsoid.WGS84,
                segB,
            );

            Cesium.Cartesian3.subtract(segA, camera.positionWC, scratch.diff);
            const distA = Cesium.Cartesian3.dot(camera.directionWC, scratch.diff);
            Cesium.Cartesian3.subtract(segB, camera.positionWC, scratch.diff);
            const distB = Cesium.Cartesian3.dot(camera.directionWC, scratch.diff);
            if (distA < NEAR_CLIP_M && distB < NEAR_CLIP_M) return false;

            if (distA < NEAR_CLIP_M || distB < NEAR_CLIP_M) {
                const t = (NEAR_CLIP_M - distA) / (distB - distA);
                if (!Number.isFinite(t)) return false;
                if (distA < NEAR_CLIP_M) {
                    segA.x += (segB.x - segA.x) * t;
                    segA.y += (segB.y - segA.y) * t;
                    segA.z += (segB.z - segA.z) * t;
                } else {
                    segB.x = segA.x + (segB.x - segA.x) * t;
                    segB.y = segA.y + (segB.y - segA.y) * t;
                    segB.z = segA.z + (segB.z - segA.z) * t;
                }
            }

            this._projectWorldCartesian(scene, camera, segA, resultA);
            if (
                !resultA.inFront ||
                !Number.isFinite(resultA.x) ||
                !Number.isFinite(resultA.y)
            ) {
                invalidProjection(resultB);
                return false;
            }
            this._projectWorldCartesian(scene, camera, segB, resultB);
            if (
                !resultB.inFront ||
                !Number.isFinite(resultB.x) ||
                !Number.isFinite(resultB.y)
            ) {
                invalidProjection(resultA);
                return false;
            }
            return true;
        }

        projectDirection(unitWorldDir, out) {
            const result = out || {};
            if (!unitWorldDir) return invalidProjection(result);
            if (!this._ensureScratch()) return invalidProjection(result);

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
                return invalidProjection(result);
            }
            if (dx === 0 && dy === 0 && dz === 0) return invalidProjection(result);

            const viewer = this._resolveViewer();
            const scene = viewer && viewer.scene;
            const camera = scene && scene.camera;
            if (!scene || !camera) return invalidProjection(result);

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
                return invalidProjection(result);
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
                return invalidProjection(result);
            }
            result.x = projected.x;
            result.y = projected.y;
            result.inFront = true;
            return this._finalizeProjection(result);
        }

        projectEnuDirection(enuDir, out) {
            const result = out || {};
            if (!enuDir) return invalidProjection(result);
            const enu = this._enu;
            if (!enu || !this._ensureScratch()) return invalidProjection(result);

            let dx;
            let dy;
            let dz;
            if (Array.isArray(enuDir)) {
                dx = enuDir[0];
                dy = enuDir[1];
                dz = enuDir[2];
            } else {
                dx = enuDir.x;
                dy = enuDir.y;
                dz = enuDir.z;
            }
            if (
                typeof dx !== "number" ||
                typeof dy !== "number" ||
                typeof dz !== "number" ||
                !Number.isFinite(dx) ||
                !Number.isFinite(dy) ||
                !Number.isFinite(dz) ||
                (dx === 0 && dy === 0 && dz === 0)
            ) {
                return invalidProjection(result);
            }

            const dir = this.scratch.dir;
            dir.x = enu.east.x * dx + enu.north.x * dy + enu.up.x * dz;
            dir.y = enu.east.y * dx + enu.north.y * dy + enu.up.y * dz;
            dir.z = enu.east.z * dx + enu.north.z * dy + enu.up.z * dz;
            return this.projectDirection(dir, result);
        }

        projectAzEl(azDeg, elDeg, out) {
            const result = out || {};
            const enu = this._enu;
            if (!enu || !Number.isFinite(azDeg) || !Number.isFinite(elDeg)) {
                return invalidProjection(result);
            }
            const az = azDeg * DEG2RAD;
            const el = elDeg * DEG2RAD;
            const ce = Math.cos(el);
            const se = Math.sin(el);
            const eastAmt = ce * Math.sin(az);
            const northAmt = ce * Math.cos(az);
            const dir = this.scratch ? this.scratch.dir : null;
            if (!dir || !this._ensureScratch()) return invalidProjection(result);
            dir.x = enu.east.x * eastAmt + enu.north.x * northAmt + enu.up.x * se;
            dir.y = enu.east.y * eastAmt + enu.north.y * northAmt + enu.up.y * se;
            dir.z = enu.east.z * eastAmt + enu.north.z * northAmt + enu.up.z * se;
            return this.projectDirection(dir, result);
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

        buildFrameContext(viewer, snap, cfg) {
            this._ensureScratch();
            const frame = this._ensureFrame();
            this._frameId++;
            frame.frameId = this._frameId;
            const safeCfg = cfg || {};
            this.viewer = viewer || null;
            const scene = viewer && viewer.scene;
            const camera = scene && scene.camera;
            const canvasW = this.viewportW;
            const canvasH = this.viewportH;
            const dpr = window.devicePixelRatio || 1;
            frame.canvasW = canvasW;
            frame.canvasH = canvasH;
            frame.dpr = dpr;
            frame.aperture = this.aperture;

            let pxPerDeg = 1;
            if (canvasW > 0 && canvasH > 0 && camera && camera.frustum) {
                const fov = finiteOr(camera.frustum.fov, 1.4);
                const aspect = canvasW / canvasH;
                const fovy = finiteOr(
                    camera.frustum.fovy,
                    2 * Math.atan(Math.tan(fov / 2) / (aspect > 0 ? aspect : 1)),
                );
                if (fovy > 0.0001 && fovy < Math.PI) {
                    const focalPx = canvasH / 2 / Math.tan(fovy / 2);
                    if (Number.isFinite(focalPx) && focalPx > 0) {
                        pxPerDeg = focalPx * DEG2RAD;
                    }
                }
            }
            frame.pxPerDeg = pxPerDeg;

            const enu = this.getEnuFrame(snap && snap.attitude ? snap.attitude.lla : null, this.scratch.enuFrame);
            this._enu = enu;
            frame.enu = enu;
            frame.cameraElevRad = 0;
            frame.cameraRollRad = 0;
            if (enu && camera && camera.directionWC && camera.rightWC && camera.upWC) {
                frame.cameraElevRad = Math.asin(
                    clamp(dot3(camera.directionWC, enu.up), -1, 1),
                );
                frame.cameraRollRad = Math.atan2(
                    dot3(enu.up, camera.rightWC),
                    dot3(enu.up, camera.upWC),
                );
            }

            const att = snap && snap.attitude ? snap.attitude : null;
            const forward = att && att.worldRotation ? att.worldRotation[1] : null;
            const nose = this.scratch.nose;
            invalidProjection(nose);
            if (
                enu &&
                forward &&
                Number.isFinite(forward[0]) &&
                Number.isFinite(forward[1]) &&
                Number.isFinite(forward[2])
            ) {
                const dir = this.scratch.dir;
                dir.x =
                    enu.east.x * forward[0] +
                    enu.north.x * forward[1] +
                    enu.up.x * forward[2];
                dir.y =
                    enu.east.y * forward[0] +
                    enu.north.y * forward[1] +
                    enu.up.y * forward[2];
                dir.z =
                    enu.east.z * forward[0] +
                    enu.north.z * forward[1] +
                    enu.up.z * forward[2];
                this.projectDirection(dir, nose);
            }
            frame.noseX = nose.x;
            frame.noseY = nose.y;
            frame.noseInFront = nose.inFront;

            const mode =
                safeCfg.registrationMode === "hud" ||
                safeCfg.registrationMode === "monitor" ||
                safeCfg.registrationMode === "helmet"
                    ? safeCfg.registrationMode
                    : "helmet";
            frame.mode = mode;
            let apertureVisible = false;

            if (mode === "monitor") {
                this.setAperture({
                    shape: "rect",
                    x: 0,
                    y: 0,
                    w: canvasW,
                    h: canvasH,
                    cx: canvasW / 2,
                    cy: canvasH / 2,
                    radiusX: canvasW / 2,
                    radiusY: canvasH / 2,
                });
                apertureVisible = canvasW > 0 && canvasH > 0;
            } else if (mode === "helmet") {
                const visorDeg = clamp(finiteOr(safeCfg.visorFovDeg, 40), 20, 120);
                const base = visorDeg * pxPerDeg;
                const shape = safeCfg.visorShape === "circle" ? "circle" : "roundRect";
                let w;
                let h;
                if (shape === "circle") {
                    w = h = Math.min(base, canvasW, canvasH);
                } else {
                    w = Math.min(base, canvasW);
                    h = Math.min(base * 0.78, canvasH);
                }
                const offsetX = clamp(finiteOr(safeCfg.offsetX, 0), -400, 400);
                const offsetY = clamp(finiteOr(safeCfg.offsetY, 0), -400, 400);
                const cx = canvasW / 2 + offsetX;
                const cy = canvasH / 2 + offsetY;
                this.setAperture({
                    shape: shape,
                    x: cx - w / 2,
                    y: cy - h / 2,
                    w: w,
                    h: h,
                    cx: cx,
                    cy: cy,
                    radiusX: w / 2,
                    radiusY: h / 2,
                });
                apertureVisible =
                    w > 0 &&
                    h > 0 &&
                    canvasW > 0 &&
                    canvasH > 0 &&
                    cx + w / 2 > 0 &&
                    cx - w / 2 < canvasW &&
                    cy + h / 2 > 0 &&
                    cy - h / 2 < canvasH;
            } else {
                const hudDeg = clamp(finiteOr(safeCfg.hudFovDeg, 40), 20, 80);
                const base = hudDeg * pxPerDeg;
                const w = base;
                const h = base * 0.78;
                const inFront = !!(nose.inFront && Number.isFinite(nose.x) && Number.isFinite(nose.y));
                const cx = inFront ? nose.x : -1e6;
                const cy = inFront ? nose.y : -1e6;
                this.setAperture({
                    shape: "roundRect",
                    x: cx - w / 2,
                    y: cy - h / 2,
                    w: w,
                    h: h,
                    cx: cx,
                    cy: cy,
                    radiusX: w / 2,
                    radiusY: h / 2,
                });
                apertureVisible =
                    inFront &&
                    w > 0 &&
                    h > 0 &&
                    cx + w / 2 > 0 &&
                    cx - w / 2 < canvasW &&
                    cy + h / 2 > 0 &&
                    cy - h / 2 < canvasH;
            }
            frame.apertureVisible = apertureVisible;
            const focalPxForGhost = frame.pxPerDeg / DEG2RAD;
            const ghostRaw =
                frame.aperture.cy +
                Math.tan(clamp(frame.cameraElevRad, -1.25, 1.25)) * focalPxForGhost;
            frame.ghostHorizonY = clamp(
                ghostRaw,
                frame.aperture.y + 22,
                frame.aperture.y + Math.max(22, frame.aperture.h - 22),
            );

            const cameraMode = snap && snap.meta ? snap.meta.cameraMode : "";
            frame.cameraAllowed =
                cameraMode === "cockpit" ||
                (cameraMode === "follow" && !!safeCfg.allowFollow) ||
                (cameraMode === "chase" && !!safeCfg.allowChase) ||
                (cameraMode === "free" && !!safeCfg.allowFree);

            return frame;
        }

        behindDirection(lla, out) {
            const result = out || {};
            result.x = 0;
            result.y = 1;
            if (!lla || lla.length < 3) return result;
            if (!this._ensureScratch()) return result;
            const viewer = this._resolveViewer();
            const scene = viewer && viewer.scene;
            const camera = scene && scene.camera;
            if (!scene || !camera || !camera.rightWC || !camera.upWC) return result;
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
            if (!Cesium || !Cesium.Cartesian3) return result;
            const scratch = this.scratch;
            Cesium.Cartesian3.fromDegrees(
                lon,
                lat,
                alt,
                Cesium.Ellipsoid.WGS84,
                scratch.target,
            );
            Cesium.Cartesian3.subtract(scratch.target, camera.positionWC, scratch.diff);
            const x = Cesium.Cartesian3.dot(scratch.diff, camera.rightWC);
            const y = -Cesium.Cartesian3.dot(scratch.diff, camera.upWC);
            if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) {
                return result;
            }
            result.x = x;
            result.y = y;
            return result;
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

            if (ap.shape === "roundRect") {
                const hx = Math.max(0, ap.w / 2 - m);
                const hy = Math.max(0, ap.h / 2 - m);
                const r = Math.max(
                    0,
                    Math.min(Math.max(0, ap.cornerRadius - m), hx, hy),
                );
                let inside = false;
                if (hasPoint) {
                    inside = this._insideRoundRect(x, y, cx, cy, hx, hy, r);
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
                let lo = 0;
                let hi = Math.hypot(hx, hy) + Math.max(hx, hy);
                for (let i = 0; i < 20; i++) {
                    const mid = (lo + hi) / 2;
                    if (this._insideRoundRect(cx + ux * mid, cy + uy * mid, cx, cy, hx, hy, r)) {
                        lo = mid;
                    } else {
                        hi = mid;
                    }
                }
                result.x = cx + ux * lo;
                result.y = cy + uy * lo;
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
    HMD.buildFrameContext = (viewer, snap, cfg) => {
        if (!HMD.projection) return null;
        return HMD.projection.buildFrameContext(viewer, snap, cfg);
    };
    HMD.DIRECTION_RANGE_M = DIRECTION_RANGE_M;
})();
