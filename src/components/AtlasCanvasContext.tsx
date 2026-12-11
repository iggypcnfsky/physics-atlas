"use client";

import { createContext, useContext } from "react";

export interface AtlasCanvasContextValue {
  selectedIds: string[];
  focusedId: string | null;
  highlightedNeighborSet: Set<string>;
  onTogglePick: (formulaId: string) => void;
  onExpandChange: (formulaId: string, expanded: boolean) => void;
}

const defaultCtx: AtlasCanvasContextValue = {
  selectedIds: [],
  focusedId: null,
  highlightedNeighborSet: new Set<string>(),
  onTogglePick: () => {},
  onExpandChange: () => {},
};

export const AtlasCanvasContext =
  createContext<AtlasCanvasContextValue>(defaultCtx);

export function useAtlasCanvas() {
  return useContext(AtlasCanvasContext);
}
