"use client";

import { useEffect } from "react";

const NON_TEXT_INPUT_TYPES = new Set([
  "range",
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "file",
  "color",
  "image",
]);

export function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const inputType = (el.getAttribute("type") ?? "text").toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(inputType);
  }
  const contentEditable = el.getAttribute("contenteditable");
  return contentEditable === "" || contentEditable === "true";
}

function snapWindowToOrigin() {
  if (typeof window === "undefined") return;
  if (
    window.scrollX !== 0 ||
    window.scrollY !== 0 ||
    document.documentElement.scrollTop !== 0 ||
    document.documentElement.scrollLeft !== 0 ||
    document.body.scrollTop !== 0 ||
    document.body.scrollLeft !== 0
  ) {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.documentElement.scrollLeft = 0;
    document.body.scrollTop = 0;
    document.body.scrollLeft = 0;
  }
}

export function useIosViewportLock() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const timeouts = new Set<number>();

    const scheduleSnap = (delayMs: number) => {
      const id = window.setTimeout(() => {
        timeouts.delete(id);
        if (!isEditableElement(document.activeElement)) {
          snapWindowToOrigin();
        }
      }, delayMs);
      timeouts.add(id);
    };

    const handleFocusOut = () => {
      scheduleSnap(60);
      scheduleSnap(220);
    };

    const handleScrollOrResize = () => {
      if (!isEditableElement(document.activeElement)) {
        snapWindowToOrigin();
      }
    };

    window.addEventListener("focusout", handleFocusOut, true);
    window.addEventListener("scroll", handleScrollOrResize, { passive: true });
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", handleScrollOrResize);
      vv.addEventListener("scroll", handleScrollOrResize);
    }

    return () => {
      window.removeEventListener("focusout", handleFocusOut, true);
      window.removeEventListener("scroll", handleScrollOrResize);
      if (vv) {
        vv.removeEventListener("resize", handleScrollOrResize);
        vv.removeEventListener("scroll", handleScrollOrResize);
      }
      for (const id of timeouts) {
        window.clearTimeout(id);
      }
      timeouts.clear();
    };
  }, []);
}
