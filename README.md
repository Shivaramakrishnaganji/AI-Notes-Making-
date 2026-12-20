# AI-Notes-Making-

**Apna Live Transcriber** is a Chrome Extension (Manifest V3) for real-time lecture transcription and timestamped board screenshots in Chrome's Side Panel, powered by **Deepgram Nova-3**.

## Features

- **Real-Time Tab Audio Transcription:** Captures active browser tab audio (`tabCapture` + Offscreen Document) and streams Opus WebM audio to Deepgram Nova-3 over WebSocket while keeping playback audible.
- **Language Support:**
  - `Hinglish (HI + EN)` (`multi`) — code-switching support for Hindi + English lectures (with `endpointing=100`).
  - `English (India)` (`en-IN`) — Indian-accented English lectures.
  - `Hindi (Pure)` (`hi`) — pure Hindi lectures.
- **Subject / Topic Mode Boosting (Nova-3 Keyterms):**
  - `DSA` — boosts algorithm & data-structure terms (e.g., `Kadane`, `Dijkstra`, `memoization`, `segment tree`, `union find`, `time complexity`).
  - `Mathematics` — adds a **Math Topic** selector (`All Topics`, `Differentiation & Limits`, `Integration & Diff Eq`, `Probability & P&C`, `Algebra, Matrices & Trig`).
  - `Normal` — standard transcription without domain keyterms (best for MERN, Projects, Aptitude, or general videos).
- **Timestamped Screenshots (`Alt+S`):** Snap visible lecture tab frames directly into the chronological transcript timeline with lightbox preview and removal.
- **Export Lecture Notes:** Copy plain text, download `.txt`, or export a printable `.html` notes sheet with embedded screenshots.

---

## Step-by-Step Setup Guide

### Prerequisites
- **Google Chrome** (or a Chromium-based browser supporting Manifest V3 Side Panel & `offscreen` APIs)
- A **Deepgram API Key** (from the Deepgram Console)

### Step 1: Download or Clone the Repository
Clone the repo (or download it as a ZIP from GitHub and extract it):
```bash
git clone https://github.com/Shivaramakrishnaganji/AI-Notes-Making-.git
```

### Step 2: Create a Deepgram API Key
1. Sign in at [Deepgram Console](https://console.deepgram.com/).
2. Create a new API Key (with **Member** / usage permissions for Speech-to-Text).
3. Copy the key somewhere safe—you will paste it into the extension's Side Panel.

### Step 3: Load the Extension in Chrome
1. Open Google Chrome and go to `chrome://extensions`.
2. Turn **ON** the **Developer mode** toggle in the top-right corner.
3. Click **Load unpacked** (top-left).
4. Select the **`extension`** folder inside the cloned repository (`AI-Notes-Making-/extension` — not the outer root folder).
5. *(Recommended)* Click the **Extensions** puzzle icon in Chrome's toolbar and **pin** **Apna Live Transcriber** so it is always one click away.

### Step 4: Configure & Start Live Transcription
1. Open your lecture or video tab (for example YouTube or your course portal).
2. Click the **Apna Live Transcriber** icon in Chrome's toolbar on that lecture tab to open the Side Panel and grant active-tab capture access.
3. Paste your **Deepgram API Key** into the key input and click **Save** (it is stored locally in `chrome.storage.local`).
4. Choose your **Language**:
   - **Hinglish (HI + EN)** for mixed Hindi + English videos *(note: Hindi words transcribe in Devanagari and English terms stay in English)*.
   - **English (India)** for pure-English videos.
   - **Hindi (Pure)** for pure-Hindi videos.
5. Choose your **Mode**:
   - **DSA** for Data Structures & Algorithms.
   - **Mathematics** for math lectures, then pick a **Math Topic** (`All Topics`, `Differentiation & Limits`, `Integration & Diff Eq`, `Probability & P&C`, or `Algebra, Matrices & Trig`).
   - **Normal** for MERN, Projects, Aptitude, or general videos.
6. Play the video (recommended **`1.0x`–`1.25x`** speed for highest transcription accuracy) and click **Start**.

### Step 5: Capture Screenshots & Export Notes
- Press **`Alt+S`** (or click **Screenshot** in the Side Panel; `Alt+Shift+S` also works as a global Chrome command) anytime to insert a timestamped screenshot of the visible lecture tab into your timeline.
- Click any thumbnail to enlarge it, or click **`×`** to remove it.
- Click **Stop** when finished, then use:
  - **Copy** — copies timestamped text to clipboard.
  - **Download .txt** — downloads a plain-text transcript.
  - **Download .html** — downloads a formatted lecture-notes HTML file with embedded screenshots (open in Chrome and press `Ctrl+P` → **Save as PDF** if you want a PDF).

---

## Updating Later
Whenever you pull new updates from GitHub:
```bash
git pull origin main
```
Then go to `chrome://extensions` and click the **Reload** (`↻`) button on **Apna Live Transcriber**.

## Troubleshooting
- **"Permission needed for this tab" error:** Click the **Apna Live Transcriber** toolbar icon once while your lecture tab is active, then click **Start** again.
- **"Cannot capture internal Chrome pages":** Switch away from `chrome://`, `edge://`, `about:`, or Chrome Web Store tabs to a normal web page before clicking **Start** or taking a screenshot.
- **No text appearing / WebSocket error:** Verify your Deepgram API key is valid and has active credits, and ensure the video tab is playing audible sound (not muted at the OS/player level).

## Project Structure

- `extension/manifest.json` — Chrome Extension Manifest V3 configuration
- `extension/sidepanel.html` & `extension/sidepanel.js` — Side Panel UI, settings persistence, timeline rendering, and `.txt`/`.html` export
- `extension/background.js` — Service worker coordinating tab capture, offscreen lifecycle, and screenshots
- `extension/offscreen.html` & `extension/offscreen.js` — Tab audio capture, MediaRecorder streaming, and Deepgram WebSocket client with auto-reconnect
- `extension/content.js` — `Alt+S` shortcut handler on active lecture pages
