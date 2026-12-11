"use client";

import { memo } from "react";
import type { Node, NodeProps } from "@xyflow/react";
import { useAtlasCanvas } from "@/components/AtlasCanvasContext";

export type ContinentLabelNodeData = {
  name: string;
  swatchHex: string;
};

export type ContinentLabelNodeType = Node<
  ContinentLabelNodeData,
  "continentLabel"
>;

function ContinentLabelNodeInner({
  data,
}: NodeProps<ContinentLabelNodeType>) {
  const { focusedId, aiHighlightedIds } = useAtlasCanvas();
  const dimmed = Boolean(focusedId) || aiHighlightedIds.length > 0;

  return (
    <div
      className={[
        "pointer-events-none select-none flex items-center gap-4 transition-opacity duration-200",
        dimmed ? "opacity-20" : "opacity-100",
      ].join(" ")}
    >
      <span
        className="size-4 rounded-full shrink-0 border border-black/15"
        style={{ backgroundColor: data.swatchHex }}
      />
      <span className="text-[56px] leading-[1.06] tracking-[0.015em] font-normal text-[#111111]/85 whitespace-nowrap">
        {data.name}
      </span>
    </div>
  );
}

export const ContinentLabelNode = memo(ContinentLabelNodeInner);
