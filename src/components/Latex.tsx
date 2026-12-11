"use client";

import katex from "katex";
import { memo, useMemo } from "react";

interface LatexProps {
  math: string;
  displayMode?: boolean;
  className?: string;
}

function LatexInner({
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

export const Latex = memo(LatexInner);
