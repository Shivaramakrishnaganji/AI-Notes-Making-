(() => {
  function isEditableTarget(target) {
    if (!target || typeof target.tagName !== "string") return false;
    const tag = target.tagName.toLowerCase();
    return (
      tag === "input" ||
      tag === "textarea" ||
      tag === "select" ||
      Boolean(target.isContentEditable)
    );
  }

  window.addEventListener(
    "keydown",
    (event) => {
      if (
        !event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.repeat
      ) {
        return;
      }

      const keyMatch =
        event.code === "KeyS" ||
        (typeof event.key === "string" && event.key.toLowerCase() === "s");
      if (!keyMatch || isEditableTarget(event.target)) {
        return;
      }

      if (typeof chrome === "undefined" || !chrome.runtime?.id) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      try {
        chrome.runtime
          .sendMessage({
            target: "background",
            type: "TAKE_SCREENSHOT",
          })
          .catch(() => {});
      } catch {
        // Ignore if extension context was invalidated before page refresh.
      }
    },
    true
  );
})();
