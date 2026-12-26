/**
 * True for an ordinary left click, the only kind a link should intercept.
 * Ctrl/Cmd/Shift/Alt and middle clicks belong to the browser: they open a new
 * tab or window, which is much of the point of using a real link.
 */
export function isPlainClick(e) {
  return !e.defaultPrevented && e.button === 0
    && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}
