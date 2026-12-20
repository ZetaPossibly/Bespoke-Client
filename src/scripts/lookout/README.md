# Lookout

*An Eschaton Project.*

Lookout uses a webcam to track head movement and translate it into in-game camera manipulation in GeoFS cockpit view. It supports rotation across all three axes, alongside limited positional movement, providing a more immersive and natural cockpit experience.

All face tracking is **computed locally in real time within the browser**. Camera frames are not uploaded to a Bespoke Client server.

## Requirements

A webcam is all you need. No additional equipment or complicated setup is required.

- A browser-supported webcam with permission to access it.
- A reasonably well-lit face.
- A camera positioned preferably directly in front of you. More extreme angles or poor lighting may cause tracking inaccuracies.

### Test your webcam

You can check whether your webcam can reliably detect your face using the following demo:

https://jeeliz.com/demos/faceFilter/demos/CSS3D/comedy-glasses/

If your face is accurately detected, your webcam should work reasonably well with Lookout.

## Settings & Calibration

Access the **Lookout** section in the Bespoke Client menu to configure:

- Rotational sensitivity.
- Positional sensitivity.
- Smoothing.
- Angle hold.
- **Level Horizon Assist**, available under the collapsible settings group.

Use **Calibrate Positional** while seated in your normal position to establish your positional reference.

The browser requests camera access when Lookout is enabled and the GeoFS camera is in cockpit mode. Camera permissions can be revoked at any time through your browser's site settings.