export const ATLAS_ACTIONS_START = "<<<ATLAS_ACTIONS>>>";
export const ATLAS_ACTIONS_END = "<<<END_ATLAS_ACTIONS>>>";

export interface SentinelSplitter {
  push: (chunk: string) => { visible: string; enteredActions: boolean };
  flush: () => { visible: string; actionsRaw: string };
}

function longestSuffixPrefixLength(str: string, needle: string): number {
  const maxLen = Math.min(str.length, needle.length - 1);
  for (let len = maxLen; len >= 1; len--) {
    if (str.endsWith(needle.slice(0, len))) {
      return len;
    }
  }
  return 0;
}

/**
 * Splits a token stream into visible Markdown text and a trailing hidden
 * structured-actions block delimited by `sentinel` without leaking partial
 * sentinel characters or corrupting physics inequalities (e.g. `v << c`).
 */
export function createSentinelSplitter(
  sentinel: string = ATLAS_ACTIONS_START,
  endSentinel: string = ATLAS_ACTIONS_END
): SentinelSplitter {
  let pending = "";
  let inActions = false;
  let actionsBuffer = "";

  return {
    push(chunk: string) {
      if (!chunk) {
        return { visible: "", enteredActions: false };
      }

      if (inActions) {
        actionsBuffer += chunk;
        return { visible: "", enteredActions: false };
      }

      const combined = pending + chunk;
      const idx = combined.indexOf(sentinel);
      if (idx !== -1) {
        inActions = true;
        pending = "";
        actionsBuffer = combined.slice(idx + sentinel.length);
        return {
          visible: combined.slice(0, idx),
          enteredActions: true,
        };
      }

      const overlap = longestSuffixPrefixLength(combined, sentinel);
      pending = overlap > 0 ? combined.slice(-overlap) : "";
      return {
        visible: combined.slice(0, combined.length - overlap),
        enteredActions: false,
      };
    },

    flush() {
      if (!inActions) {
        const visible = pending;
        pending = "";
        return { visible, actionsRaw: "" };
      }

      const endIdx = actionsBuffer.indexOf(endSentinel);
      const actionsRaw = (
        endIdx !== -1 ? actionsBuffer.slice(0, endIdx) : actionsBuffer
      ).trim();
      actionsBuffer = "";
      pending = "";
      return { visible: "", actionsRaw };
    },
  };
}
