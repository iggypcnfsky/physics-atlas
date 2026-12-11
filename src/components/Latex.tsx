"use client";

import katex from "katex";
import { useMemo } from "react";

interface LatexProps {
  math: string;
  displayMode?: boolean;
  className?: string;
}

export function Latex({
  math,
  displayMode = false,
  className = "",
}: LatexProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(math, {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return math;
    }
  }, [math, displayMode]);

  return (
    <span
      className={`${displayMode ? "formula-display" : "formula-inline"} ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
