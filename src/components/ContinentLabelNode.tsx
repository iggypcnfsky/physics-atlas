"use client";

import type { Node, NodeProps } from "@xyflow/react";

export type ContinentLabelNodeData = {
  name: string;
  swatchHex: string;
};

export type ContinentLabelNodeType = Node<
  ContinentLabelNodeData,
  "continentLabel"
>;

export function ContinentLabelNode({
  data,
}: NodeProps<ContinentLabelNodeType>) {
  return (
    <div className="pointer-events-none select-none flex items-center gap-4">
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
