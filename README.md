# VocNotes

**VocNotes** is a specialized web application for vocal analysis, intonation training, and real‑time voice monitoring. The tool is designed for vocalists, teachers, and sound engineers, providing in‑depth audio analytics directly in the browser without the need to install third‑party software.

## Key features

*   **Multi‑track analysis:** Supports simultaneous work with three sound sources: microphone (MIC), reference vocal track (REF), and background track (MUS).
* **Transport Panel:** Play, pause, timeline navigation and precise control of the current time and duration.
* **Pitch Visualization (Pitch Tracking):** Construction of detailed frequency graphs for visual comparison of the user's performance with the original.
* **Spectral Analyzer:** Built-in monitoring of the microphone frequency spectrum in the range from 60 Hz to 10 kHz.
* **Calculation of the vocal range:** Automatic detection and visualization of the vocal range (Vocal Range) based on spoken phrases, with the option to reset the statistics.

## Interface and metrics

The application provides a set of informative widgets for precise control of voice parameters:
*   **Current note and deviation:** Determination of the played note and the intonation accuracy in cents (scale from -50 to +50).
*   **Frequency (Hz):** Display of the exact value of the fundamental frequency.
*   **Signal level (dBFS):** Volume meter with peak value indication (scale from -60 to 0 dB).
*   **Independent mixer:** Precise volume controls for the backing track and the reference track.
*   **Hotkeys:** Support for hotkeys for quick interface control.
*   **Offline PWA:** Installable and fully usable without a network connection.

## Technical details

*   **Architecture:** A single-page client application based on pure Vanilla JavaScript (HTML/CSS/JS) without the use of heavy frameworks. The code is split into native ES modules; all mutable state lives in documented stores (`state.js`) instead of scattered globals.
*   **Audio processing:** Based on the **Web Audio API**. Live pitch detection (NSDF) runs in an **AudioWorklet** on the audio thread with a fixed 512-sample hop, so the detector cadence is independent of the display refresh rate. The reference track is analysed in a **Web Worker**; both paths keep an `AnalyserNode` / main-thread fallback for older browsers.
*   **Rendering:** The pitch chart and spectrum are redrawn each frame; the static track peaks are rendered once into an offscreen canvas and blitted, which removes thousands of `fillRect` calls per frame.
*   **Measurement-grade microphone capture:** `noiseSuppression` and `autoGainControl` are disabled because they reshape the spectrum and the absolute level the app measures; `echoCancellation` is kept on to remove playback bleed without colouring the voice.
*   **Privacy:** All audio routing, analysis, and visualization takes place locally on the user's device. Audio data is not sent to the server.
*   **UI/UX:** Responsive design using Manrope typography and Font Awesome iconography. Support for customizing the displayed indicators.

## Running locally

ES modules, the AudioWorklet and the service worker require an HTTP origin (opening `index.html` via `file://` will not work). Serve the folder with any static server:

```bash
python3 -m http.server 8000
# or
npm run serve
```

Then open <http://localhost:8000>. For the microphone and the service worker, `localhost` is treated as a secure context; on a network host use HTTPS.

## Tests

The pure functions (note names, frequency ↔ MIDI, time formatting, lyrics parser, NSDF detector, reference analysis) are covered by Node's built-in test runner and need no browser:

```bash
npm test
```

The app also runs a small browser self-test on every load and logs an error if the note table is broken.

## Project layout

```
index.html                  single entry page
sw.js                       offline cache (precache + runtime cache)
static/script/
  main.js                   boot, render loop, service-worker registration
  state.js                  S / ui / audioState / renderCache stores
  audio.js                  Web Audio graph, transport, mic, reference loader
  render.js                 canvas rendering and offscreen peak cache
  ui.js                     settings-backed UI state
  events.js, hotkeys.js     interaction wiring
  dsp/pitch.js              NSDF detector (pure, shared)
  dsp/analyze.js             reference pitch track (generator, shared)
  lyrics-parser.js           pure lyrics markup parser
static/worklet/pitch-processor.js   audio-thread pitch detector
static/worker/analyze-ref-worker.js  reference analysis worker
tests/pure.test.js          Node test suite
```

## Use cases

* **Vocal training:** Comparing your own pitch curve with a professional performer’s part to work on pitch accuracy.
* **Self‑monitoring:** Real‑time monitoring of pitch accuracy and control over dynamics (volume).
* **Voice research:** Analysis of frequency characteristics, identification of resonant frequencies, and documentation of one’s own vocal range.
