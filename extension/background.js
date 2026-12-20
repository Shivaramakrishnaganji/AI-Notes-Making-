const OFFSCREEN_DOCUMENT_PATH = "offscreen.html";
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
const SCREENSHOT_DEBOUNCE_MS = 250;

let lastInvokedTabId = null;
let lastScreenshotAt = 0;

chrome.action.onClicked.addListener((tab) => {
  if (tab && typeof tab.id === "number") {
    lastInvokedTabId = tab.id;
  }

  // Must be called synchronously inside the click handler to preserve user gesture context.
  if (tab && typeof tab.windowId === "number") {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch((err) => {
      console.error("Failed to open side panel:", err);
    });
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== "take-screenshot") {
    return;
  }

  handleTakeScreenshot(tab?.id, tab?.windowId).then((result) => {
    if (!result.success && result.error) {
      chrome.runtime
        .sendMessage({
          type: "SCREENSHOT_ERROR",
          error: result.error,
        })
        .catch(() => {});
    }
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || (message.target && message.target !== "background")) {
    return false;
  }

  if (message.type === "START_CAPTURE") {
    handleStartCapture(
      message.tabId,
      message.apiKey,
      message.language,
      message.mode,
      message.mathTopic
    )
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ success: false, error: err.message || String(err) }));
    return true;
  }

  if (message.type === "STOP_CAPTURE") {
    handleStopCapture()
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ success: false, error: err.message || String(err) }));
    return true;
  }

  if (message.type === "GET_STATUS") {
    handleGetStatus()
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ isCapturing: false, status: "disconnected", message: "Disconnected" }));
    return true;
  }

  if (message.type === "TAKE_SCREENSHOT") {
    handleTakeScreenshot(
      message.tabId ?? sender?.tab?.id,
      message.windowId ?? sender?.tab?.windowId
    )
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ success: false, error: err.message || String(err) }));
    return true;
  }

  return false;
});

function isRestrictedUrl(url) {
  if (!url) return false;
  return (
    url.startsWith("chrome://") ||
    url.startsWith("chrome-extension://") ||
    url.startsWith("edge://") ||
    url.startsWith("about:") ||
    url.startsWith("view-source:") ||
    url.startsWith("https://chromewebstore.google.com") ||
    url.startsWith("https://chrome.google.com/webstore")
  );
}

async function resolveTargetTab(requestedTabId) {
  if (typeof requestedTabId === "number") {
    try {
      const tab = await chrome.tabs.get(requestedTabId);
      if (tab) return tab;
    } catch {
      // Fallback to active tab query below.
    }
  }

  const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (activeTab) return activeTab;

  if (typeof lastInvokedTabId === "number") {
    try {
      return await chrome.tabs.get(lastInvokedTabId);
    } catch {
      return null;
    }
  }

  return null;
}

async function handleTakeScreenshot(requestedTabId, requestedWindowId) {
  const now = Date.now();
  if (now - lastScreenshotAt < SCREENSHOT_DEBOUNCE_MS) {
    return { success: true, debounced: true };
  }
  lastScreenshotAt = now;

  const tab = await resolveTargetTab(requestedTabId);
  const windowId =
    typeof requestedWindowId === "number"
      ? requestedWindowId
      : typeof tab?.windowId === "number"
      ? tab.windowId
      : undefined;

  if (tab && isRestrictedUrl(tab.url)) {
    return {
      success: false,
      error: "Cannot screenshot internal Chrome pages. Switch to your Apna College lecture tab first.",
    };
  }

  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
      format: "jpeg",
      quality: 80,
    });

    if (!dataUrl) {
      return { success: false, error: "Chrome returned an empty screenshot." };
    }

    chrome.runtime
      .sendMessage({
        type: "SCREENSHOT_CAPTURED",
        dataUrl,
      })
      .catch(() => {
        // Ignore if the side panel is not currently open.
      });

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err?.message || "Failed to capture tab screenshot.",
    };
  }
}

async function getDeepgramApiKey(overrideKey) {
  if (typeof overrideKey === "string" && overrideKey.trim()) {
    return overrideKey.trim();
  }
  const stored = await chrome.storage.local.get([API_KEY_STORAGE_KEY]);
  return typeof stored?.[API_KEY_STORAGE_KEY] === "string"
    ? stored[API_KEY_STORAGE_KEY].trim()
    : "";
}

async function getTranscriptionConfig(overrideLanguage, overrideMode, overrideMathTopic) {
  const stored = await chrome.storage.local
    .get([
      LANGUAGE_STORAGE_KEY,
      MODE_STORAGE_KEY,
      MATH_TOPIC_STORAGE_KEY,
      LEGACY_DSA_BOOST_STORAGE_KEY,
    ])
    .catch(() => ({}));
  const rawLanguage =
    typeof overrideLanguage === "string" ? overrideLanguage : stored?.[LANGUAGE_STORAGE_KEY];
  const language = VALID_LANGUAGES.has(rawLanguage) ? rawLanguage : DEFAULT_LANGUAGE;

  const rawMode =
    typeof overrideMode === "string"
      ? overrideMode
      : typeof stored?.[MODE_STORAGE_KEY] === "string"
      ? stored[MODE_STORAGE_KEY]
      : stored?.[LEGACY_DSA_BOOST_STORAGE_KEY] === false
      ? "normal"
      : DEFAULT_MODE;
  const mode = VALID_MODES.has(rawMode) ? rawMode : DEFAULT_MODE;

  const rawMathTopic =
    typeof overrideMathTopic === "string" ? overrideMathTopic : stored?.[MATH_TOPIC_STORAGE_KEY];
  const mathTopic = VALID_MATH_TOPICS.has(rawMathTopic) ? rawMathTopic : DEFAULT_MATH_TOPIC;

  return { language, mode, mathTopic };
}

async function hasOffscreenDocument() {
  if (typeof chrome.runtime.getContexts === "function") {
    const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH);
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [offscreenUrl],
    });
    return contexts.length > 0;
  }
  return false;
}

async function ensureOffscreenDocument() {
  if (await hasOffscreenDocument()) {
    return;
  }
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_DOCUMENT_PATH,
    reasons: ["USER_MEDIA"],
    justification: "Capture active tab audio and stream Opus WebM audio to Deepgram Nova-3.",
  });
}

async function sendToOffscreen(payload, retries = 1) {
  try {
    return await chrome.runtime.sendMessage({
      target: "offscreen",
      ...payload,
    });
  } catch (err) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return sendToOffscreen(payload, retries - 1);
    }
    throw err;
  }
}

async function getTabStreamId(tabId) {
  return new Promise((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (streamId) => {
      if (chrome.runtime.lastError || !streamId) {
        const rawMsg = chrome.runtime.lastError?.message || "Failed to acquire tab capture stream ID.";
        if (rawMsg.includes("not been invoked")) {
          reject(
            new Error(
              "Permission needed for this tab: click the extension icon in Chrome's toolbar once on the lecture tab, then click Start."
            )
          );
          return;
        }
        reject(new Error(rawMsg));
        return;
      }
      resolve(streamId);
    });
  });
}

async function handleStartCapture(
  requestedTabId,
  overrideApiKey,
  overrideLanguage,
  overrideMode,
  overrideMathTopic
) {
  const apiKey = await getDeepgramApiKey(overrideApiKey);
  if (!apiKey) {
    return {
      success: false,
      error: "Deepgram API key is missing. Enter your key and click Save first.",
    };
  }

  const { language, mode, mathTopic } = await getTranscriptionConfig(
    overrideLanguage,
    overrideMode,
    overrideMathTopic
  );

  const tab = await resolveTargetTab(requestedTabId);
  if (!tab || typeof tab.id !== "number") {
    return { success: false, error: "No active browser tab found to capture." };
  }

  if (isRestrictedUrl(tab.url)) {
    return {
      success: false,
      error: "Cannot capture internal Chrome pages. Switch to your Apna College lecture tab first.",
    };
  }

  // Stop any existing capture cleanly so Chrome releases any prior tab stream.
  if (await hasOffscreenDocument()) {
    try {
      await sendToOffscreen({ type: "OFFSCREEN_STOP", immediate: true }, 0);
      await new Promise((resolve) => setTimeout(resolve, 80));
    } catch {
      try {
        await chrome.offscreen.closeDocument();
        await new Promise((resolve) => setTimeout(resolve, 100));
      } catch {
        // Ignore if already closed.
      }
    }
  }

  const streamId = await getTabStreamId(tab.id);
  await ensureOffscreenDocument();

  const offscreenResponse = await sendToOffscreen({
    type: "OFFSCREEN_START",
    streamId,
    apiKey,
    language,
    mode,
    mathTopic,
    tabId: tab.id,
  });

  if (!offscreenResponse || !offscreenResponse.success) {
    return {
      success: false,
      error: offscreenResponse?.error || "Offscreen Deepgram streamer failed to start.",
    };
  }

  return { success: true, tabId: tab.id };
}

async function handleStopCapture() {
  if (!(await hasOffscreenDocument())) {
    return { success: true, status: "disconnected" };
  }

  try {
    const response = await sendToOffscreen({ type: "OFFSCREEN_STOP", immediate: false }, 0);
    return response || { success: true };
  } catch (err) {
    return { success: false, error: err.message || String(err) };
  }
}

async function handleGetStatus() {
  if (!(await hasOffscreenDocument())) {
    return { isCapturing: false, status: "disconnected", message: "Disconnected" };
  }

  try {
    return await sendToOffscreen({ type: "OFFSCREEN_GET_STATUS" }, 0);
  } catch {
    return { isCapturing: false, status: "disconnected", message: "Disconnected" };
  }
}
