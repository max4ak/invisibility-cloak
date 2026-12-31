# Vanish Lab — browser invisibility cloak

An independent browser implementation of the classic chroma-key invisibility effect. The original Python/OpenCV application in the parent directory is unchanged.

## Run

From the repository root:

```sh
python3 -m http.server 8000 --directory web
```

Open <http://localhost:8000> in Safari, Chrome, Edge, or Firefox. No JavaScript installation, model, downloads of model weights, API keys, or backend are necessary. The first screen is an explicitly labeled, animated synthetic demo: no camera access is requested until **Start camera** is clicked.

To try it on an iPhone or another device, serve these static files over **HTTPS** and open the page directly in that device's browser. A plain HTTP address on your local network generally will not permit camera access. The app does not publish or upload content automatically.

## Use the effect

1. Start the camera and keep it fixed in place.
2. Select **Capture empty background**. Step out of view during the seven-second countdown and wait for the capture to finish. Five spaced frames are combined using a per-channel median.
3. Return with a bright, matte red cloth. Hold it in front of yourself. Selected pixels are replaced by the corresponding pixels in the saved background.
4. Change the key color using presets, a custom color, or pick a pixel directly in the original preview. Tune hue tolerance, saturation and brightness thresholds, cleanup, edge softness, and replacement strength.
5. Use **Result**, **Original**, **Mask**, or **Compare** to inspect the output. Save a PNG or record a silent video clip (formats depend on browser support, maximum clip length two minutes). Screen recording is a fallback when MediaRecorder/canvas capture is not supported.

Re-capture after moving the camera, changing the lighting, switching cameras or changing the mirror setting. The app discards camera frames and the in-memory background when the page is left. It requests video only, never audio, and sends no images or recordings to a server. Exports are created locally only when requested.

## Technical design

- `engine.js` — shared color-space conversion, cyclic hue distance, saturation/value gating, morphological noise removal, separable feathering, median background capture, and alpha compositing. Reusable typed arrays keep per-frame intermediate allocations small.
- `app.js` — camera lifecycle, calibration, view state, UI controls and local recording/downloads.
- `demo.js` — original procedurally drawn scene and moving cloth; the same engine processes the synthetic scene and camera frames.
- `index.html`, `style.css` — dependency-free responsive UI.

Live processing is capped at a 960-pixel long edge and targets 30 FPS; actual performance depends on device and browser. Color matching cannot distinguish fabric from other identically colored objects. A fixed background cannot reveal real motion behind the cloth. This is pixel compositing, not a trained AI model, physical invisibility, or semantic object removal.

## Tests

Unit tests (Node 18+; no npm dependencies):

```sh
npm --prefix web test
```

Optional headless browser smoke test with Playwright and Chromium (development tools only):

```sh
cd web
npm install --no-save playwright
npx playwright install chromium
npm run test:browser
```

Set `CHROMIUM_PATH` to an existing Chromium executable if preferred. The smoke test uses a local HTTP server and a synthetic camera instead of a real webcam.
