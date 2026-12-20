const DEEPGRAM_BASE_WS_URL = "wss://api.deepgram.com/v1/listen";
const DEFAULT_LANGUAGE = "multi";
const DEFAULT_MODE = "dsa";
const DEFAULT_MATH_TOPIC = "all";
const VALID_LANGUAGES = new Set(["multi", "en-IN", "hi"]);
const VALID_MODES = new Set(["dsa", "math", "normal"]);
const VALID_MATH_TOPICS = new Set(["all", "differentiation", "integration", "probability", "algebra"]);
const DSA_KEYTERMS = [
  "Kadane",
  "Dijkstra",
  "Floyd Warshall",
  "Bellman Ford",
  "Kruskal",
  "Prim",
  "Kosaraju",
  "Tarjan",
  "KMP",
  "Rabin Karp",
  "Boyer Moore",
  "Kahn",
  "memoization",
  "tabulation",
  "backtracking",
  "recursion",
  "subarray",
  "subsequence",
  "subset",
  "permutation",
  "trie",
  "deque",
  "hashmap",
  "hashset",
  "heapify",
  "min heap",
  "max heap",
  "segment tree",
  "Fenwick tree",
  "disjoint set",
  "union find",
  "topological sort",
  "binary search",
  "sliding window",
  "two pointers",
  "prefix sum",
  "monotonic stack",
  "adjacency list",
  "adjacency matrix",
  "BFS",
  "DFS",
  "BST",
  "AVL",
  "LRU cache",
  "amortized",
  "big O",
  "time complexity",
  "space complexity",
];
const MATH_TOPIC_KEYTERMS = {
  differentiation: [
    "differentiation",
    "derivative",
    "differentiability",
    "first principle",
    "dy by dx",
    "d by dx",
    "chain rule",
    "product rule",
    "quotient rule",
    "implicit differentiation",
    "parametric differentiation",
    "logarithmic differentiation",
    "second order derivative",
    "partial derivative",
    "rate of change",
    "tangent",
    "normal",
    "maxima",
    "minima",
    "inflection point",
    "increasing function",
    "decreasing function",
    "Rolle's theorem",
    "mean value theorem",
    "L'Hopital",
    "limit",
    "continuity",
  ],
  integration: [
    "integration",
    "integral",
    "indefinite integral",
    "definite integral",
    "antiderivative",
    "constant of integration",
    "integration by parts",
    "ILATE",
    "substitution method",
    "partial fractions",
    "standard integrals",
    "King's property",
    "Leibniz rule",
    "area under curve",
    "differential equation",
    "order and degree",
    "variable separable",
    "homogeneous equation",
    "linear differential equation",
    "integrating factor",
    "dx",
    "dt",
  ],
  probability: [
    "probability",
    "sample space",
    "favorable outcomes",
    "conditional probability",
    "Bayes theorem",
    "total probability",
    "independent events",
    "mutually exclusive",
    "exhaustive events",
    "complement",
    "random variable",
    "probability distribution",
    "expectation",
    "variance",
    "standard deviation",
    "binomial distribution",
    "Bernoulli trial",
    "Poisson distribution",
    "permutation",
    "combination",
    "nCr",
    "nPr",
    "factorial",
    "Venn diagram",
  ],
  algebra: [
    "matrix",
    "matrices",
    "determinant",
    "transpose",
    "adjoint",
    "inverse matrix",
    "eigenvalue",
    "eigenvector",
    "vector",
    "dot product",
    "cross product",
    "quadratic equation",
    "discriminant",
    "polynomial",
    "binomial theorem",
    "logarithm",
    "exponential",
    "arithmetic progression",
    "geometric progression",
    "trigonometry",
    "sine",
    "cosine",
    "tangent",
    "cosecant",
    "secant",
    "cotangent",
    "inverse trigonometric",
    "complex number",
    "modulus",
    "argument",
  ],
  all: [
    "differentiation",
    "derivative",
    "dy by dx",
    "chain rule",
    "product rule",
    "quotient rule",
    "implicit differentiation",
    "partial derivative",
    "maxima",
    "minima",
    "limit",
    "continuity",
    "differentiability",
    "L'Hopital",
    "integration",
    "integral",
    "indefinite integral",
    "definite integral",
    "integration by parts",
    "ILATE",
    "partial fractions",
    "antiderivative",
    "area under curve",
    "differential equation",
    "integrating factor",
    "probability",
    "conditional probability",
    "Bayes theorem",
    "independent events",
    "mutually exclusive",
    "random variable",
    "expectation",
    "variance",
    "standard deviation",
    "binomial distribution",
    "permutation",
    "combination",
    "nCr",
    "nPr",
    "factorial",
    "sample space",
    "matrix",
    "determinant",
    "eigenvalue",
    "dot product",
    "cross product",
    "logarithm",
    "quadratic",
    "polynomial",
    "binomial theorem",
    "trigonometry",
    "cosecant",
  ],
};
const KEEPALIVE_INTERVAL_MS = 5000;
const CLOSE_GRACE_TIMEOUT_MS = 1200;
const MAX_RECONNECT_ATTEMPTS = 6;
const MAX_PENDING_BLOBS = 40; // ~10s of 250ms chunks while reconnecting

let mediaStream = null;
let audioContext = null;
let sourceNode = null;
let mediaRecorder = null;
let socket = null;
let keepAliveTimer = null;
let closeGraceTimer = null;
let reconnectTimer = null;

let activeApiKey = "";
let activeConnectionConfig = {
  language: DEFAULT_LANGUAGE,
  mode: DEFAULT_MODE,
  mathTopic: DEFAULT_MATH_TOPIC,
};
let isCapturing = false;
let isReconnecting = false;
let reconnectAttempts = 0;
let currentStatus = "disconnected";
let currentStatusMessage = "Disconnected";
let pendingBlobs = [];
let droppedWhileBuffering = false;
let fatalServerError = "";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== "offscreen") {
    return false;
  }

  if (message.type === "OFFSCREEN_START") {
    startCapture(message.streamId, message.apiKey, {
      language: message.language,
      mode: message.mode,
      mathTopic: message.mathTopic,
    })
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ success: false, error: err.message || String(err) }));
    return true;
  }

  if (message.type === "OFFSCREEN_STOP") {
    stopCapture({ immediate: Boolean(message.immediate) })
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ success: false, error: err.message || String(err) }));
    return true;
  }

  if (message.type === "OFFSCREEN_GET_STATUS") {
    sendResponse({
      isCapturing,
      status: currentStatus,
      message: currentStatusMessage,
    });
    return false;
  }

  return false;
});

function broadcast(payload) {
  chrome.runtime.sendMessage(payload).catch(() => {
    // Ignore when no UI listener (e.g. closed side panel) is open.
  });
}

function setStatus(status, message) {
  currentStatus = status;
  currentStatusMessage = message;
  broadcast({
    type: "CAPTURE_STATUS",
    status,
    message,
    isCapturing,
  });
}

function clearTimers() {
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
  if (closeGraceTimer) {
    clearTimeout(closeGraceTimer);
    closeGraceTimer = null;
  }
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function normalizeLanguage(language) {
  return VALID_LANGUAGES.has(language) ? language : DEFAULT_LANGUAGE;
}

function normalizeMode(mode) {
  return VALID_MODES.has(mode) ? mode : DEFAULT_MODE;
}

function normalizeMathTopic(topic) {
  return VALID_MATH_TOPICS.has(topic) ? topic : DEFAULT_MATH_TOPIC;
}

function getKeytermsForConfig(mode, mathTopic) {
  if (mode === "dsa") {
    return DSA_KEYTERMS;
  }
  if (mode === "math") {
    return MATH_TOPIC_KEYTERMS[normalizeMathTopic(mathTopic)] || MATH_TOPIC_KEYTERMS[DEFAULT_MATH_TOPIC];
  }
  return [];
}

function buildDeepgramWebSocketUrl({
  language = DEFAULT_LANGUAGE,
  mode = DEFAULT_MODE,
  mathTopic = DEFAULT_MATH_TOPIC,
} = {}) {
  const resolvedLanguage = normalizeLanguage(language);
  const resolvedMode = normalizeMode(mode);
  const params = new URLSearchParams({
    model: "nova-3",
    language: resolvedLanguage,
    smart_format: "true",
    punctuate: "true",
    interim_results: "true",
  });

  if (resolvedLanguage === "multi") {
    // Deepgram recommends 100ms endpointing for multilingual code-switching streams.
    params.set("endpointing", "100");
  }

  for (const term of getKeytermsForConfig(resolvedMode, mathTopic)) {
    params.append("keyterm", term);
  }

  return `${DEEPGRAM_BASE_WS_URL}?${params.toString()}`;
}

function connectDeepgramWebSocket(apiKey, config = activeConnectionConfig, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ws = new WebSocket(buildDeepgramWebSocketUrl(config), ["token", apiKey]);

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        ws.close();
      } catch {
        // Ignore close error on timeout.
      }
      reject(new Error("Timed out connecting to Deepgram WebSocket."));
    }, timeoutMs);

    ws.onopen = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      attachWebSocketHandlers(ws);
      resolve(ws);
    };

    ws.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error("Failed to connect to Deepgram. Check your API key and network."));
    };

    ws.onclose = (event) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const reason = event?.reason ? `: ${event.reason}` : "";
      reject(new Error(`Deepgram rejected the connection${reason}. Verify your API key.`));
    };
  });
}

function attachWebSocketHandlers(ws) {
  socket = ws;

  ws.onmessage = (event) => {
    if (typeof event.data !== "string") {
      return;
    }

    try {
      const data = JSON.parse(event.data);

      if (data.type === "Results") {
        const transcript = data?.channel?.alternatives?.[0]?.transcript || "";
        const cleanText = transcript.trim();

        if (data.is_final === true) {
          if (cleanText) {
            broadcast({
              type: "TRANSCRIPT_FINAL",
              text: cleanText,
              speechFinal: Boolean(data.speech_final),
            });
          } else {
            broadcast({ type: "TRANSCRIPT_INTERIM", text: "" });
          }
        } else {
          broadcast({
            type: "TRANSCRIPT_INTERIM",
            text: cleanText,
          });
        }
        return;
      }

      if (data.type === "Error" || data.err_msg) {
        const errMsg = data.message || data.err_msg || "Deepgram streaming error.";
        console.error("Deepgram error payload:", data);
        fatalServerError = errMsg;
        stopCapture({ immediate: true, silent: true }).finally(() => {
          setStatus("error", errMsg);
        });
      }
    } catch (err) {
      console.warn("Failed to parse Deepgram message:", err);
    }
  };

  ws.onerror = (event) => {
    console.warn("Deepgram WebSocket error:", event);
  };

  ws.onclose = (event) => {
    if (socket !== ws) return;
    socket = null;

    if (keepAliveTimer) {
      clearInterval(keepAliveTimer);
      keepAliveTimer = null;
    }

    if (isCapturing) {
      handleUnexpectedDisconnect(event);
    } else {
      clearTimers();
      setStatus("disconnected", "Disconnected");
    }
  };
}

function startKeepAliveLoop() {
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
  }
  keepAliveTimer = setInterval(() => {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "KeepAlive" }));
    }
  }, KEEPALIVE_INTERVAL_MS);
}

function getPreferredMimeType() {
  if (typeof MediaRecorder === "undefined") {
    return "";
  }
  if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
    return "audio/webm;codecs=opus";
  }
  if (MediaRecorder.isTypeSupported("audio/webm")) {
    return "audio/webm";
  }
  return "";
}

function detachAndStopRecorder(activeRecorder) {
  if (!activeRecorder) return;
  activeRecorder.ondataavailable = null;
  activeRecorder.onerror = null;
  activeRecorder.onstop = null;

  if (activeRecorder.state === "recording") {
    try {
      activeRecorder.stop();
    } catch {
      // Ignore recorder stop errors.
    }
  }
}

function createAndStartRecorder(stream) {
  const prevRecorder = mediaRecorder;
  mediaRecorder = null;
  detachAndStopRecorder(prevRecorder);

  const mimeType = getPreferredMimeType();
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);

  recorder.ondataavailable = (event) => {
    if (!event.data || event.data.size === 0) {
      return;
    }

    if (socket && socket.readyState === WebSocket.OPEN && !isReconnecting) {
      socket.send(event.data);
      return;
    }

    // Buffer chunks (starting from this recorder's initial WebM header) while reconnecting.
    if (isCapturing && isReconnecting && !droppedWhileBuffering) {
      if (pendingBlobs.length < MAX_PENDING_BLOBS) {
        pendingBlobs.push(event.data);
      } else {
        // Cannot shift chunk 0 without losing the WebM EBML header; reset and start a fresh recorder on open.
        pendingBlobs = [];
        droppedWhileBuffering = true;
      }
    }
  };

  recorder.onerror = (event) => {
    console.error("MediaRecorder error:", event.error);
  };

  mediaRecorder = recorder;
  recorder.start(250);
  return recorder;
}

function handleUnexpectedDisconnect(event) {
  if (!isCapturing || !mediaStream || mediaStream.getAudioTracks().every((t) => t.readyState !== "live")) {
    isCapturing = false;
    isReconnecting = false;
    cleanupAudioPipeline().catch(() => {});
    setStatus("error", "Tab audio stream ended unexpectedly.");
    return;
  }

  // Stop the old MediaRecorder and start a fresh one so the next WebSocket receives a valid WebM EBML header.
  isReconnecting = true;
  pendingBlobs = [];
  droppedWhileBuffering = false;
  createAndStartRecorder(mediaStream);

  const codeInfo = event?.code ? ` (code ${event.code})` : "";
  setStatus("reconnecting", `Connection dropped${codeInfo}. Reconnecting...`);
  scheduleReconnect();
}

function scheduleReconnect() {
  if (!isCapturing || reconnectTimer) {
    return;
  }

  if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    isCapturing = false;
    isReconnecting = false;
    pendingBlobs = [];
    cleanupAudioPipeline().catch(() => {});
    setStatus(
      "error",
      "Deepgram connection dropped and could not reconnect. Check your internet or API key, then click Start."
    );
    return;
  }

  const delayMs = reconnectAttempts === 0 ? 500 : Math.min(1000 * Math.pow(2, reconnectAttempts - 1), 10000);
  reconnectAttempts += 1;

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (!isCapturing || !mediaStream) {
      return;
    }

    try {
      const ws = await connectDeepgramWebSocket(activeApiKey, activeConnectionConfig);
      if (!isCapturing || !mediaStream) {
        ws.close(1000, "Stopped during reconnect");
        return;
      }

      socket = ws;
      reconnectAttempts = 0;

      if (droppedWhileBuffering || !mediaRecorder || mediaRecorder.state !== "recording") {
        pendingBlobs = [];
        droppedWhileBuffering = false;
        createAndStartRecorder(mediaStream);
      } else {
        while (pendingBlobs.length > 0 && socket && socket.readyState === WebSocket.OPEN) {
          socket.send(pendingBlobs.shift());
        }
      }

      isReconnecting = false;
      startKeepAliveLoop();
      setStatus("recording", "Live • Deepgram Nova-3");
    } catch {
      scheduleReconnect();
    }
  }, delayMs);
}

async function cleanupAudioPipeline({ waitForRecorderStop = false } = {}) {
  const activeRecorder = mediaRecorder;
  mediaRecorder = null;

  if (activeRecorder && activeRecorder.state === "recording") {
    if (waitForRecorderStop) {
      await new Promise((resolve) => {
        const prevOnStop = activeRecorder.onstop;
        const done = () => {
          clearTimeout(safetyTimer);
          resolve();
        };
        const safetyTimer = setTimeout(done, 400);
        activeRecorder.onstop = (ev) => {
          try {
            prevOnStop?.(ev);
          } finally {
            done();
          }
        };
        try {
          activeRecorder.stop();
        } catch {
          done();
        }
      });
    } else {
      detachAndStopRecorder(activeRecorder);
    }
  }

  if (sourceNode) {
    try {
      sourceNode.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
    sourceNode = null;
  }

  if (audioContext) {
    try {
      if (audioContext.state !== "closed") {
        await audioContext.close();
      }
    } catch {
      // Ignore close errors.
    }
    audioContext = null;
  }

  if (mediaStream) {
    for (const track of mediaStream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore stop errors.
      }
    }
    mediaStream = null;
  }
}

function closeWebSocketNow({ sendCloseStream = true } = {}) {
  clearTimers();
  if (socket) {
    const ws = socket;
    socket = null;
    if (sendCloseStream) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "CloseStream" }));
        }
      } catch {
        // Ignore send error while closing.
      }
    }
    try {
      ws.close(1000, "Capture stopped");
    } catch {
      // Ignore close error.
    }
  }
}

async function startCapture(streamId, apiKey, config = {}) {
  if (!apiKey || typeof apiKey !== "string" || !apiKey.trim()) {
    throw new Error("Deepgram API key is missing.");
  }

  await stopCapture({ immediate: true, silent: true });
  activeApiKey = apiKey.trim();
  activeConnectionConfig = {
    language: normalizeLanguage(config?.language),
    mode: normalizeMode(config?.mode),
    mathTopic: normalizeMathTopic(config?.mathTopic),
  };
  isReconnecting = false;
  reconnectAttempts = 0;
  pendingBlobs = [];
  droppedWhileBuffering = false;
  fatalServerError = "";
  setStatus("connecting", "Connecting to Deepgram...");

  let capturedStream = null;
  let createdContext = null;

  try {
    const [stream, ws] = await Promise.all([
      navigator.mediaDevices
        .getUserMedia({
          audio: {
            mandatory: {
              chromeMediaSource: "tab",
              chromeMediaSourceId: streamId,
            },
          },
          video: false,
        })
        .then((s) => {
          capturedStream = s;
          return s;
        }),
      connectDeepgramWebSocket(activeApiKey, activeConnectionConfig),
    ]);

    if (!ws || ws.readyState !== WebSocket.OPEN) {
      throw new Error("Deepgram WebSocket closed before streaming started.");
    }

    // Keep audio playing cleanly in the user's headphones.
    createdContext = new AudioContext();
    if (createdContext.state === "suspended") {
      await createdContext.resume();
    }
    const source = createdContext.createMediaStreamSource(stream);
    source.connect(createdContext.destination);

    mediaStream = stream;
    audioContext = createdContext;
    sourceNode = source;
    socket = ws;
    isCapturing = true;

    for (const track of mediaStream.getAudioTracks()) {
      track.addEventListener("ended", () => {
        if (isCapturing) {
          stopCapture({ immediate: true, reason: "Tab closed or capture stopped." });
        }
      });
    }

    createAndStartRecorder(stream);
    startKeepAliveLoop();
    setStatus("recording", "Live • Deepgram Nova-3");
  } catch (err) {
    isCapturing = false;
    isReconnecting = false;
    pendingBlobs = [];
    if (createdContext && createdContext.state !== "closed") {
      await createdContext.close().catch(() => {});
    }
    if (capturedStream) {
      capturedStream.getTracks().forEach((track) => track.stop());
    }
    closeWebSocketNow();
    setStatus("error", err.message || "Failed to start Deepgram streaming.");
    throw err;
  }
}

async function stopCapture({ immediate = false, silent = false, reason = "" } = {}) {
  const wasCapturing = isCapturing;
  isCapturing = false;
  isReconnecting = false;
  reconnectAttempts = 0;
  pendingBlobs = [];
  droppedWhileBuffering = false;
  clearTimers();

  if (immediate || !wasCapturing) {
    await cleanupAudioPipeline({ waitForRecorderStop: false });
    closeWebSocketNow();
    if (!silent) {
      setStatus("disconnected", reason || fatalServerError || "Disconnected");
    }
    return;
  }

  if (!silent) {
    setStatus("stopping", "Stopping...");
  }

  // Wait briefly for MediaRecorder to emit its final trailing audio blob before sending CloseStream.
  await cleanupAudioPipeline({ waitForRecorderStop: true });

  const activeWs = socket;
  if (!activeWs || activeWs.readyState !== WebSocket.OPEN) {
    closeWebSocketNow();
    if (!silent) {
      setStatus("disconnected", reason || "Disconnected");
    }
    return;
  }

  try {
    activeWs.send(JSON.stringify({ type: "CloseStream" }));
  } catch {
    closeWebSocketNow();
    if (!silent) {
      setStatus("disconnected", reason || "Disconnected");
    }
    return;
  }

  // Give Deepgram a short window to deliver any final buffered words before closing the socket.
  closeGraceTimer = setTimeout(() => {
    closeWebSocketNow({ sendCloseStream: false });
    if (!silent) {
      setStatus("disconnected", reason || "Disconnected");
    }
  }, CLOSE_GRACE_TIMEOUT_MS);
}
