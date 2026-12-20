const API_KEY_STORAGE_KEY = "deepgramApiKey";
const LANGUAGE_STORAGE_KEY = "deepgramLanguage";
const MODE_STORAGE_KEY = "transcriptionMode";
const MATH_TOPIC_STORAGE_KEY = "mathTopic";
const LEGACY_DSA_BOOST_STORAGE_KEY = "dsaKeytermBoost";
const DEFAULT_LANGUAGE = "multi";
const DEFAULT_MODE = "dsa";
const DEFAULT_MATH_TOPIC = "all";
const VALID_LANGUAGES = new Set(["multi", "en-IN", "hi"]);
const VALID_MODES = new Set(["dsa", "math", "normal"]);
const VALID_MATH_TOPICS = new Set(["all", "differentiation", "integration", "probability", "algebra"]);

const apiKeyInput = document.getElementById("apiKeyInput");
const saveKeyBtn = document.getElementById("saveKeyBtn");
const languageSelect = document.getElementById("languageSelect");
const modeSelect = document.getElementById("modeSelect");
const mathTopicRow = document.getElementById("mathTopicRow");
const mathTopicSelect = document.getElementById("mathTopicSelect");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const screenshotBtn = document.getElementById("screenshotBtn");
const copyBtn = document.getElementById("copyBtn");
const downloadBtn = document.getElementById("downloadBtn");
const downloadHtmlBtn = document.getElementById("downloadHtmlBtn");
const clearBtn = document.getElementById("clearBtn");
const statusBadge = document.getElementById("statusBadge");
const statusText = document.getElementById("statusText");
const errorBanner = document.getElementById("errorBanner");
const transcriptBox = document.getElementById("transcriptBox");
const emptyState = document.getElementById("emptyState");
const interimLine = document.getElementById("interimLine");
const chunkCountEl = document.getElementById("chunkCount");
const wordCountEl = document.getElementById("wordCount");
const lightboxModal = document.getElementById("lightboxModal");
const lightboxImg = document.getElementById("lightboxImg");
const lightboxCaption = document.getElementById("lightboxCaption");
const closeLightboxBtn = document.getElementById("closeLightboxBtn");

const timeline = [];
let nextEntryId = 1;
let activeParagraphOpen = false;
let activeChunkNode = null;
let sessionActiveStartMs = null;
let accumulatedElapsedMs = 0;
let copyResetTimer = null;
let saveResetTimer = null;

function getElapsedSessionMs() {
  if (sessionActiveStartMs !== null) {
    return accumulatedElapsedMs + Math.max(0, Date.now() - sessionActiveStartMs);
  }
  return accumulatedElapsedMs;
}

function formatElapsedTimestamp(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `[${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}]`;
}

function getCurrentTimestamp() {
  return formatElapsedTimestamp(getElapsedSessionMs());
}

function beginElapsedClock() {
  if (sessionActiveStartMs === null) {
    sessionActiveStartMs = Date.now();
  }
}

function pauseElapsedClock() {
  if (sessionActiveStartMs !== null) {
    accumulatedElapsedMs += Math.max(0, Date.now() - sessionActiveStartMs);
    sessionActiveStartMs = null;
  }
}

function normalizeLanguage(value) {
  return VALID_LANGUAGES.has(value) ? value : DEFAULT_LANGUAGE;
}

function normalizeMode(value) {
  return VALID_MODES.has(value) ? value : DEFAULT_MODE;
}

function normalizeMathTopic(value) {
  return VALID_MATH_TOPICS.has(value) ? value : DEFAULT_MATH_TOPIC;
}

function updateMathTopicVisibility() {
  if (!mathTopicRow) return;
  mathTopicRow.hidden = normalizeMode(modeSelect?.value) !== "math";
}

function setStatusBadge(state, label) {
  statusBadge.dataset.state = state || "disconnected";
  statusText.textContent = label || "Disconnected";

  const active =
    state === "connecting" ||
    state === "reconnecting" ||
    state === "recording" ||
    state === "stopping";
  startBtn.disabled = active;
  stopBtn.disabled = !active;
  if (languageSelect) {
    languageSelect.disabled = active;
  }
  if (modeSelect) {
    modeSelect.disabled = active;
  }
  if (mathTopicSelect) {
    mathTopicSelect.disabled = active;
  }
}

function showError(message) {
  if (!message) {
    errorBanner.textContent = "";
    errorBanner.classList.remove("visible");
    return;
  }
  errorBanner.textContent = message;
  errorBanner.classList.add("visible");
}

function setInterimText(text) {
  const clean = typeof text === "string" ? text.trim() : "";
  if (!clean) {
    interimLine.textContent = "";
    interimLine.classList.remove("visible");
    updateEmptyStateVisibility();
    return;
  }

  const shouldStickToBottom = isScrolledNearBottom(transcriptBox);
  interimLine.textContent = clean;
  interimLine.classList.add("visible");
  updateEmptyStateVisibility();

  if (shouldStickToBottom) {
    transcriptBox.scrollTop = transcriptBox.scrollHeight;
  }
}

function updateEmptyStateVisibility() {
  if (!emptyState) return;
  const hasTimeline = timeline.length > 0;
  const hasInterim = interimLine.classList.contains("visible");
  emptyState.style.display = hasTimeline || hasInterim ? "none" : "block";
}

function updateStatsAndActions() {
  const textEntries = timeline.filter((entry) => entry.type === "text");
  const screenshotEntries = timeline.filter((entry) => entry.type === "screenshot");
  const hasText = textEntries.length > 0;
  const hasAny = timeline.length > 0;

  copyBtn.disabled = !hasText;
  downloadBtn.disabled = !hasText;
  downloadHtmlBtn.disabled = !hasAny;
  clearBtn.disabled = !hasAny && !interimLine.classList.contains("visible");

  updateEmptyStateVisibility();

  const totalWords = textEntries.reduce((sum, entry) => {
    const words = entry.text.trim().split(/\s+/).filter(Boolean);
    return sum + words.length;
  }, 0);

  const segmentLabel = `${textEntries.length} ${textEntries.length === 1 ? "segment" : "segments"}`;
  const shotLabel =
    screenshotEntries.length > 0
      ? ` • ${screenshotEntries.length} ${screenshotEntries.length === 1 ? "shot" : "shots"}`
      : "";

  chunkCountEl.textContent = `${segmentLabel}${shotLabel}`;
  wordCountEl.textContent = `${totalWords} ${totalWords === 1 ? "word" : "words"}`;
}

function isScrolledNearBottom(element, threshold = 48) {
  return element.scrollHeight - element.scrollTop - element.clientHeight <= threshold;
}

function appendFinalTranscript(text, speechFinal = false) {
  const cleanText = text.trim();
  if (!cleanText) return;

  const shouldStickToBottom = isScrolledNearBottom(transcriptBox);
  setInterimText("");

  const latest = timeline[timeline.length - 1];
  if (activeParagraphOpen && latest && latest.type === "text" && activeChunkNode) {
    latest.text = `${latest.text} ${cleanText}`;
    activeChunkNode.querySelector(".chunk-text").textContent = latest.text;
  } else {
    const timestamp = getCurrentTimestamp();
    const entry = {
      id: nextEntryId++,
      type: "text",
      timestamp,
      text: cleanText,
    };
    timeline.push(entry);

    const item = document.createElement("div");
    item.className = "chunk";
    item.dataset.entryId = String(entry.id);

    const timeEl = document.createElement("span");
    timeEl.className = "chunk-time";
    timeEl.textContent = timestamp;

    const textEl = document.createElement("p");
    textEl.className = "chunk-text";
    textEl.textContent = cleanText;

    item.appendChild(timeEl);
    item.appendChild(textEl);
    transcriptBox.insertBefore(item, interimLine);

    activeChunkNode = item;
  }

  activeParagraphOpen = !speechFinal;
  updateStatsAndActions();

  if (shouldStickToBottom) {
    transcriptBox.scrollTop = transcriptBox.scrollHeight;
  }
}

function appendScreenshot(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return;

  const shouldStickToBottom = isScrolledNearBottom(transcriptBox);
  const timestamp = getCurrentTimestamp();
  const entry = {
    id: nextEntryId++,
    type: "screenshot",
    timestamp,
    dataUrl,
  };
  timeline.push(entry);

  // Break any open text paragraph so subsequent speech renders chronologically below this screenshot.
  activeParagraphOpen = false;
  activeChunkNode = null;

  const item = document.createElement("div");
  item.className = "chunk screenshot-chunk";
  item.dataset.entryId = String(entry.id);

  const headerEl = document.createElement("div");
  headerEl.className = "screenshot-header";

  const timeEl = document.createElement("span");
  timeEl.className = "chunk-time";
  timeEl.textContent = `${timestamp} • Screenshot`;

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "remove-screenshot-btn";
  removeBtn.title = "Remove screenshot";
  removeBtn.setAttribute("aria-label", "Remove screenshot");
  removeBtn.textContent = "×";
  removeBtn.addEventListener("click", () => removeTimelineEntry(entry.id, item));

  const imgEl = document.createElement("img");
  imgEl.className = "screenshot-thumb";
  imgEl.src = dataUrl;
  imgEl.alt = `Lecture screenshot at ${timestamp}`;
  imgEl.title = "Click to expand";
  imgEl.addEventListener("click", () => openLightbox(dataUrl, `Screenshot at ${timestamp}`));

  headerEl.appendChild(timeEl);
  headerEl.appendChild(removeBtn);
  item.appendChild(headerEl);
  item.appendChild(imgEl);
  transcriptBox.insertBefore(item, interimLine);

  updateStatsAndActions();

  if (shouldStickToBottom) {
    transcriptBox.scrollTop = transcriptBox.scrollHeight;
  }
}

function removeTimelineEntry(entryId, domNode) {
  const index = timeline.findIndex((entry) => entry.id === entryId);
  if (index !== -1) {
    timeline.splice(index, 1);
  }
  if (domNode && typeof domNode.remove === "function") {
    domNode.remove();
  }
  updateStatsAndActions();
}

function openLightbox(dataUrl, caption) {
  if (!lightboxModal || !lightboxImg) return;
  lightboxImg.src = dataUrl;
  if (lightboxCaption) lightboxCaption.textContent = caption || "Screenshot";
  lightboxModal.classList.add("visible");
}

function closeLightbox() {
  if (!lightboxModal) return;
  lightboxModal.classList.remove("visible");
  if (lightboxImg) lightboxImg.src = "";
}

function buildPlainTranscript() {
  return timeline
    .filter((entry) => entry.type === "text")
    .map((entry) => `${entry.timestamp} ${entry.text}`)
    .join("\n\n");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildExportHtmlDocument() {
  const exportedDate = new Date().toLocaleString();
  const textCount = timeline.filter((e) => e.type === "text").length;
  const shotCount = timeline.filter((e) => e.type === "screenshot").length;

  const bodyBlocks = timeline
    .map((entry) => {
      if (entry.type === "screenshot") {
        return `
      <figure class="note-screenshot">
        <figcaption class="timestamp">${escapeHtml(entry.timestamp)} • Board Screenshot</figcaption>
        <img src="${escapeHtml(entry.dataUrl)}" alt="Lecture screenshot at ${escapeHtml(entry.timestamp)}" />
      </figure>`;
      }
      return `
      <div class="note-text">
        <span class="timestamp">${escapeHtml(entry.timestamp)}</span>
        <p>${escapeHtml(entry.text)}</p>
      </div>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Apna College Lecture Notes</title>
  <style>
    @page {
      size: A4;
      margin: 14mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 28px 20px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      line-height: 1.6;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 28px 32px;
    }
    header {
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 14px;
      margin-bottom: 22px;
    }
    h1 {
      margin: 0 0 6px;
      font-size: 22px;
      color: #0f172a;
    }
    .meta {
      font-size: 12.5px;
      color: #475569;
    }
    .note-text {
      margin-bottom: 14px;
      padding: 10px 14px;
      background: #f8fafc;
      border-left: 3px solid #3b82f6;
      border-radius: 6px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .note-text p {
      margin: 4px 0 0;
      font-size: 14.5px;
      color: #1e293b;
    }
    .note-screenshot {
      margin: 18px 0;
      padding: 12px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .note-screenshot img {
      display: block;
      width: 100%;
      height: auto;
      margin-top: 8px;
      border-radius: 6px;
      border: 1px solid #e2e8f0;
    }
    .timestamp {
      display: inline-block;
      font-size: 11.5px;
      font-weight: 700;
      color: #3b82f6;
      letter-spacing: 0.02em;
    }
    .note-screenshot .timestamp {
      color: #6d28d9;
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .sheet {
        border: none;
        padding: 0;
        max-width: 100%;
      }
    }
  </style>
</head>
<body>
  <article class="sheet">
    <header>
      <h1>Apna College Lecture Notes</h1>
      <div class="meta">Exported ${escapeHtml(exportedDate)} • ${textCount} transcript segments • ${shotCount} screenshots</div>
    </header>
    <main>
${bodyBlocks}
    </main>
  </article>
</body>
</html>
`;
}

function getFileDateStamp() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
  ].join("");
}

function triggerFileDownload(content, mimeType, filename) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showSavedFeedback() {
  saveKeyBtn.textContent = "Saved!";
  saveKeyBtn.classList.add("saved");
  if (saveResetTimer) clearTimeout(saveResetTimer);
  saveResetTimer = setTimeout(() => {
    saveKeyBtn.textContent = "Save";
    saveKeyBtn.classList.remove("saved");
  }, 1500);
}

async function saveApiKey(rawKey) {
  const key = rawKey.trim();
  await chrome.storage.local.set({ [API_KEY_STORAGE_KEY]: key });
  return key;
}

if (languageSelect) {
  languageSelect.addEventListener("change", () => {
    const language = normalizeLanguage(languageSelect.value);
    languageSelect.value = language;
    chrome.storage.local.set({ [LANGUAGE_STORAGE_KEY]: language }).catch(() => {});
  });
}

if (modeSelect) {
  modeSelect.addEventListener("change", () => {
    const mode = normalizeMode(modeSelect.value);
    modeSelect.value = mode;
    updateMathTopicVisibility();
    chrome.storage.local.set({ [MODE_STORAGE_KEY]: mode }).catch(() => {});
  });
}

if (mathTopicSelect) {
  mathTopicSelect.addEventListener("change", () => {
    const mathTopic = normalizeMathTopic(mathTopicSelect.value);
    mathTopicSelect.value = mathTopic;
    chrome.storage.local.set({ [MATH_TOPIC_STORAGE_KEY]: mathTopic }).catch(() => {});
  });
}

saveKeyBtn.addEventListener("click", async () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    showError("Please enter a Deepgram API key before saving.");
    return;
  }
  try {
    await saveApiKey(key);
    showError("");
    showSavedFeedback();
  } catch (err) {
    showError("Failed to save API key: " + (err.message || String(err)));
  }
});

startBtn.addEventListener("click", async () => {
  showError("");

  let apiKey = apiKeyInput.value.trim();
  if (apiKey) {
    await saveApiKey(apiKey).catch(() => {});
  } else {
    const stored = await chrome.storage.local.get([API_KEY_STORAGE_KEY]).catch(() => ({}));
    apiKey = typeof stored?.[API_KEY_STORAGE_KEY] === "string" ? stored[API_KEY_STORAGE_KEY].trim() : "";
    if (apiKey) {
      apiKeyInput.value = apiKey;
    }
  }

  if (!apiKey) {
    setStatusBadge("error", "Missing Key");
    showError("Enter and save your Deepgram API key first.");
    return;
  }

  const language = normalizeLanguage(languageSelect?.value);
  const mode = normalizeMode(modeSelect?.value);
  const mathTopic = normalizeMathTopic(mathTopicSelect?.value);

  setStatusBadge("connecting", "Connecting...");

  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.runtime.sendMessage({
      target: "background",
      type: "START_CAPTURE",
      tabId: activeTab?.id,
      apiKey,
      language,
      mode,
      mathTopic,
    });

    if (!response || !response.success) {
      const errMsg = response?.error || "Failed to start tab capture.";
      setStatusBadge("error", "Error");
      showError(errMsg);
      return;
    }

    beginElapsedClock();
  } catch (err) {
    setStatusBadge("error", "Error");
    showError(err.message || "Failed to communicate with background service worker.");
  }
});

stopBtn.addEventListener("click", async () => {
  showError("");
  setStatusBadge("stopping", "Stopping...");

  try {
    const response = await chrome.runtime.sendMessage({
      target: "background",
      type: "STOP_CAPTURE",
    });
    if (response && !response.success && response.error) {
      showError(response.error);
    }
  } catch (err) {
    setStatusBadge("error", "Error");
    showError(err.message || "Failed to stop capture.");
  }
});

screenshotBtn.addEventListener("click", async () => {
  showError("");
  screenshotBtn.disabled = true;

  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.runtime.sendMessage({
      target: "background",
      type: "TAKE_SCREENSHOT",
      tabId: activeTab?.id,
      windowId: activeTab?.windowId,
    });

    if (!response || !response.success) {
      showError(response?.error || "Failed to capture screenshot.");
    }
  } catch (err) {
    showError(err.message || "Failed to capture screenshot.");
  } finally {
    screenshotBtn.disabled = false;
  }
});

copyBtn.addEventListener("click", async () => {
  const content = buildPlainTranscript();
  if (!content) return;

  try {
    await navigator.clipboard.writeText(content);
    copyBtn.textContent = "Copied!";
    if (copyResetTimer) clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => {
      copyBtn.textContent = "Copy";
    }, 1500);
  } catch (err) {
    showError("Could not copy to clipboard: " + (err.message || String(err)));
  }
});

downloadBtn.addEventListener("click", () => {
  const content = buildPlainTranscript();
  if (!content) return;
  triggerFileDownload(
    content + "\n",
    "text/plain;charset=utf-8",
    `apna-lecture-transcript-${getFileDateStamp()}.txt`
  );
});

downloadHtmlBtn.addEventListener("click", () => {
  if (timeline.length === 0) return;
  triggerFileDownload(
    buildExportHtmlDocument(),
    "text/html;charset=utf-8",
    `apna-lecture-notes-${getFileDateStamp()}.html`
  );
});

clearBtn.addEventListener("click", () => {
  timeline.length = 0;
  activeParagraphOpen = false;
  activeChunkNode = null;
  accumulatedElapsedMs = 0;
  if (sessionActiveStartMs !== null) {
    sessionActiveStartMs = Date.now();
  }
  transcriptBox.querySelectorAll(".chunk").forEach((node) => node.remove());
  setInterimText("");
  updateStatsAndActions();
});

if (closeLightboxBtn) {
  closeLightboxBtn.addEventListener("click", closeLightbox);
}

if (lightboxModal) {
  lightboxModal.addEventListener("click", (event) => {
    if (event.target === lightboxModal) {
      closeLightbox();
    }
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeLightbox();
    return;
  }

  const targetTag = event.target?.tagName?.toLowerCase();
  if (targetTag === "input" || targetTag === "textarea") {
    return;
  }

  if (
    event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.repeat &&
    (event.code === "KeyS" ||
      (typeof event.key === "string" && event.key.toLowerCase() === "s"))
  ) {
    event.preventDefault();
    screenshotBtn.click();
  }
});

function applyStatusPayload(payload) {
  const state = payload?.status || "disconnected";
  if (state === "error") {
    pauseElapsedClock();
    setInterimText("");
    activeParagraphOpen = false;
    setStatusBadge("error", "Error");
    if (payload.message) showError(payload.message);
    return;
  }

  if (state === "disconnected") {
    pauseElapsedClock();
    setInterimText("");
    activeParagraphOpen = false;
  } else if (state === "reconnecting") {
    setInterimText("");
    activeParagraphOpen = false;
  } else if (state === "recording") {
    beginElapsedClock();
  }

  const badgeLabel =
    state === "recording"
      ? "Live • Nova-3"
      : state === "connecting"
      ? "Connecting..."
      : state === "reconnecting"
      ? "Reconnecting..."
      : state === "stopping"
      ? "Stopping..."
      : "Disconnected";

  setStatusBadge(state, badgeLabel);
  if (state === "recording") {
    showError("");
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (!message) return;

  if (message.type === "TRANSCRIPT_FINAL" && typeof message.text === "string") {
    appendFinalTranscript(message.text, Boolean(message.speechFinal));
    return;
  }

  if (message.type === "TRANSCRIPT_INTERIM" && typeof message.text === "string") {
    setInterimText(message.text);
    updateStatsAndActions();
    return;
  }

  if (message.type === "SCREENSHOT_CAPTURED" && typeof message.dataUrl === "string") {
    appendScreenshot(message.dataUrl);
    return;
  }

  if (message.type === "SCREENSHOT_ERROR" && typeof message.error === "string") {
    showError(message.error);
    return;
  }

  if (message.type === "CAPTURE_STATUS") {
    applyStatusPayload(message);
  }
});

async function initializeSidePanel() {
  updateStatsAndActions();

  try {
    const stored = await chrome.storage.local.get([
      API_KEY_STORAGE_KEY,
      LANGUAGE_STORAGE_KEY,
      MODE_STORAGE_KEY,
      MATH_TOPIC_STORAGE_KEY,
      LEGACY_DSA_BOOST_STORAGE_KEY,
    ]);
    const savedKey = typeof stored?.[API_KEY_STORAGE_KEY] === "string" ? stored[API_KEY_STORAGE_KEY] : "";
    if (savedKey) {
      apiKeyInput.value = savedKey;
    }
    if (languageSelect) {
      languageSelect.value = normalizeLanguage(stored?.[LANGUAGE_STORAGE_KEY]);
    }
    if (modeSelect) {
      const savedMode =
        typeof stored?.[MODE_STORAGE_KEY] === "string"
          ? stored[MODE_STORAGE_KEY]
          : stored?.[LEGACY_DSA_BOOST_STORAGE_KEY] === false
          ? "normal"
          : DEFAULT_MODE;
      modeSelect.value = normalizeMode(savedMode);
    }
    if (mathTopicSelect) {
      mathTopicSelect.value = normalizeMathTopic(stored?.[MATH_TOPIC_STORAGE_KEY]);
    }
    updateMathTopicVisibility();
  } catch {
    // Ignore storage read failure.
  }

  try {
    const status = await chrome.runtime.sendMessage({
      target: "background",
      type: "GET_STATUS",
    });
    if (status) {
      applyStatusPayload(status);
    }
  } catch {
    setStatusBadge("disconnected", "Disconnected");
  }
}

initializeSidePanel();
