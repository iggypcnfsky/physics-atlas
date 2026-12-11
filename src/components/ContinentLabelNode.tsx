"use client";

import type { Node, NodeProps } from "@xyflow/react";

export type ContinentLabelNodeData = {
  name: string;
  description: string;
  count: number;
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
    <div className="pointer-events-none select-none flex flex-col gap-2 max-w-[820px]">
      <div className="flex items-center gap-4">
        <span
          className="size-4 rounded-full shrink-0 border border-black/15"
          style={{ backgroundColor: data.swatchHex }}
        />
        <span className="text-[56px] leading-[1.06] tracking-[0.015em] font-normal text-[#111111]/85">
          {data.name}
        </span>
      </div>
      <div className="pl-8 text-[16px] tracking-[0.025em] text-[#666664]">
        {data.count} wzorów · {data.description}
      </div>
    </div>
  );
}
