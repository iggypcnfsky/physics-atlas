"use client";

import type { Node, NodeProps } from "@xyflow/react";

export type ContinentLabelNodeData = {
  name: string;
  description: string;
  count: number;
};

export type ContinentLabelNodeType = Node<
  ContinentLabelNodeData,
  "continentLabel"
>;

export function ContinentLabelNode({
  data,
}: NodeProps<ContinentLabelNodeType>) {
  return (
    <div className="pointer-events-none select-none flex items-baseline gap-3 text-[#666664]/80">
      <span className="font-semibold text-[14px] text-[#111111]/70">
        {data.name}
      </span>
      <span className="text-[14px] text-[#666664]/70">
        ({data.count} wzorów)
      </span>
    </div>
  );
}
