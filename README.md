# AI-Notes-Making-

**Apna Live Transcriber** is a Chrome Extension (Manifest V3) for real-time lecture transcription and timestamped board screenshots in Chrome's Side Panel, powered by **Deepgram Nova-3**.

## Features

- **Real-Time Tab Audio Transcription:** Captures active browser tab audio (`tabCapture` + Offscreen Document) and streams Opus WebM audio to Deepgram Nova-3 over WebSocket while keeping playback audible.
- **Language Support:**
  - `Hinglish (HI + EN)` (`multi`) — code-switching support for Hindi + English lectures (with `endpointing=100`).
  - `English (India)` (`en-IN`) — Indian-accented English lectures.
  - `Hindi (Pure)` (`hi`) — pure Hindi lectures.
- **Subject / Topic Mode Boosting (Nova-3 Keyterms):**
  - `DSA` — boosts algorithms & data-structure terms (e.g., `Kadane`, `Dijkstra`, `memoization`, `segment tree`, `union find`, `time complexity`).
  - `Mathematics` — includes a **Math Topic** selector (`All Topics`, `Differentiation & Limits`, `Integration & Diff Eq`, `Probability & P&C`, `Algebra, Matrices & Trig`).
  - `Normal` — standard transcription with no domain keyterms (useful for MERN, Projects, Aptitude, or general videos).
- **Timestamped Screenshots (`Alt+S`):** Snap visible lecture tab frames directly into the chronological transcript timeline with lightbox preview and deletion.
- **Export Lecture Notes:** Copy plain transcript, download `.txt`, or export a printable `.html` notes sheet with embedded screenshots.

## Installation (Chrome Unpacked Extension)

1. Clone this repository:
   ```bash
   git clone https://github.com/Shivaramakrishnaganji/AI-Notes-Making-.git
   ```
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the `extension` folder inside this repository.
4. Click the extension icon on your lecture tab to open the Side Panel, save your **Deepgram API Key**, pick your **Language** and **Mode**, and click **Start**.

## Project Structure

- `extension/manifest.json` — Chrome Extension Manifest V3 configuration
- `extension/sidepanel.html` & `extension/sidepanel.js` — Side Panel UI, settings persistence, timeline rendering, and `.txt`/`.html` export
- `extension/background.js` — Service worker coordinating tab capture, offscreen lifecycle, and screenshots
- `extension/offscreen.html` & `extension/offscreen.js` — Tab audio capture, MediaRecorder streaming, and Deepgram WebSocket client with auto-reconnect
- `extension/content.js` — `Alt+S` shortcut handler on active lecture pages
