# Lookout

Lookout uses a webcam to track head movement and apply camera rotation and
limited position changes in GeoFS cockpit view. Face tracking runs locally in
the browser.

## Requirements

- A browser-supported webcam and permission to use it.
- A well-lit face positioned roughly in front of the camera. Extreme camera
  angles or poor lighting can reduce tracking quality.

The browser requests camera access when Lookout is enabled and the GeoFS
camera is in cockpit mode. The client processes tracking data in the browser;
it does not upload camera frames to a Bespoke Client server. Browser camera
permissions can be revoked at any time in site settings.

## Settings

Use the **Lookout** section in the Bespoke Client menu to tune rotational and
positional sensitivity, smoothing, and angle hold. The optional **Level
Horizon Assist** controls are in the section's collapsible settings group.
Use **Calibrate Positional** while seated in your normal position.

## More

Learn about the progress on Lookout and the HMD in the
[video playlist](https://www.youtube.com/playlist?list=PLhNXCpG1Q8_-xMfWcN-SCqa30swuHnyNU).
