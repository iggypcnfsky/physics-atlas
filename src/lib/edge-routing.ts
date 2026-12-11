export type NodeSide = "top" | "right" | "bottom" | "left";

export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function getSideAnchors(box: RectBox): Record<NodeSide, { x: number; y: number }> {
  return {
    top: { x: box.x + box.width * 0.5, y: box.y },
    right: { x: box.x + box.width, y: box.y + box.height * 0.5 },
    bottom: { x: box.x + box.width * 0.5, y: box.y + box.height },
    left: { x: box.x, y: box.y + box.height * 0.5 },
  };
}

export function selectClosestHandles(
  src: RectBox,
  tgt: RectBox
): { sourceHandle: `source-${NodeSide}`; targetHandle: `target-${NodeSide}` } {
  const srcCx = src.x + src.width * 0.5;
  const srcCy = src.y + src.height * 0.5;
  const tgtCx = tgt.x + tgt.width * 0.5;
  const tgtCy = tgt.y + tgt.height * 0.5;

  const dx = tgtCx - srcCx;
  const dy = tgtCy - srcCy;

  const srcCandidates: NodeSide[] = [];
  const tgtCandidates: NodeSide[] = [];

  if (dx >= 0) {
    srcCandidates.push("right");
    tgtCandidates.push("left");
  }
  if (dx <= 0) {
    srcCandidates.push("left");
    tgtCandidates.push("right");
  }
  if (dy >= 0) {
    srcCandidates.push("bottom");
    tgtCandidates.push("top");
  }
  if (dy <= 0) {
    srcCandidates.push("top");
    tgtCandidates.push("bottom");
  }

  const srcAnchors = getSideAnchors(src);
  const tgtAnchors = getSideAnchors(tgt);

  let bestSrc: NodeSide = srcCandidates[0] ?? "right";
  let bestTgt: NodeSide = tgtCandidates[0] ?? "left";
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const s of srcCandidates) {
    for (const t of tgtCandidates) {
      const a = srcAnchors[s];
      const b = tgtAnchors[t];
      const distSq = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestSrc = s;
        bestTgt = t;
      }
    }
  }

  return {
    sourceHandle: `source-${bestSrc}`,
    targetHandle: `target-${bestTgt}`,
  };
}
