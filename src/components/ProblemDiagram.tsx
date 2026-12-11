"use client";

import {
  buildArrowHeadPoints,
  buildSpringPath,
  computeDiagramViewBox,
  type DiagramFill,
  type ProblemDiagramSpec,
} from "@/lib/diagram-spec";
import { cn } from "@/lib/utils";

function resolveFill(fill: DiagramFill | undefined): string {
  switch (fill) {
    case "solid":
      return "#111111";
    case "none":
      return "none";
    case "soft":
    default:
      return "#F4F4F2";
  }
}

function resolveTextColorOnFill(fill: DiagramFill | undefined): string {
  return fill === "solid" ? "#FFFFFF" : "#111111";
}

function perpLabelOffset(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dist = 14
): { x: number; y: number } {
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) return { x: mx, y: my - dist };

  // Prefer upward perpendicular normal when nearly horizontal
  let nx = dy / len;
  let ny = -dx / len;
  if (ny > 0.25) {
    nx = -nx;
    ny = -ny;
  }
  return {
    x: mx + nx * dist,
    y: my + ny * dist,
  };
}

export function ProblemDiagram({
  spec,
  className,
}: {
  spec: ProblemDiagramSpec;
  className?: string;
}) {
  const vb = computeDiagramViewBox(spec);

  return (
    <svg
      viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`}
      preserveAspectRatio="xMidYMid meet"
      className={cn("w-full h-auto block select-none", className)}
      role="img"
      aria-label={spec.caption || "Schemat zadania"}
    >
      {spec.elements.map((el, idx) => {
        switch (el.type) {
          case "ground": {
            const dx = el.x2 - el.x1;
            const dy = el.y2 - el.y1;
            const len = Math.hypot(dx, dy);
            const steps = Math.max(3, Math.floor(len / 14));
            const hatchSide = el.hatchSide ?? "below";
            const hx =
              hatchSide === "left" ? -7 : hatchSide === "right" ? 7 : -5;
            const hy =
              hatchSide === "above" ? -7 : hatchSide === "below" ? 7 : 6;

            const hatches: { x1: number; y1: number; x2: number; y2: number }[] =
              [];
            for (let k = 0; k <= steps; k++) {
              const t = k / steps;
              const bx = el.x1 + dx * t;
              const by = el.y1 + dy * t;
              hatches.push({ x1: bx, y1: by, x2: bx + hx, y2: by + hy });
            }

            return (
              <g key={idx}>
                <line
                  x1={el.x1}
                  y1={el.y1}
                  x2={el.x2}
                  y2={el.y2}
                  stroke="#111111"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                {hatches.map((h, hIdx) => (
                  <line
                    key={hIdx}
                    x1={h.x1}
                    y1={h.y1}
                    x2={h.x2}
                    y2={h.y2}
                    stroke="#666664"
                    strokeWidth={1.2}
                    strokeLinecap="round"
                  />
                ))}
              </g>
            );
          }

          case "incline": {
            const midX = (el.x1 + el.x2) * 0.5;
            const labelX = el.x1 + (el.x2 - el.x1) * 0.28;
            const labelY = el.y1 - 12;
            return (
              <g key={idx}>
                <polygon
                  points={`${el.x1},${el.y1} ${el.x2},${el.y2} ${el.x3},${el.y3}`}
                  fill="#F4F4F2"
                  stroke="#111111"
                  strokeWidth={1.8}
                  strokeLinejoin="round"
                />
                {el.angleLabel && (
                  <text
                    x={Math.abs(labelX - midX) > 5 ? labelX : el.x1 + 26}
                    y={labelY}
                    fontSize={12.5}
                    fontWeight={600}
                    fill="#111111"
                    textAnchor="middle"
                  >
                    {el.angleLabel}
                  </text>
                )}
              </g>
            );
          }

          case "box": {
            const rx = el.x - el.width / 2;
            const ry = el.y - el.height / 2;
            const transform = el.rotation
              ? `rotate(${el.rotation} ${el.x} ${el.y})`
              : undefined;
            return (
              <g key={idx} transform={transform}>
                <rect
                  x={rx}
                  y={ry}
                  width={el.width}
                  height={el.height}
                  rx={6}
                  fill={resolveFill(el.fill)}
                  stroke="#111111"
                  strokeWidth={1.8}
                />
                {el.label && (
                  <text
                    x={el.x}
                    y={el.y + 4.5}
                    fontSize={13}
                    fontWeight={600}
                    fill={resolveTextColorOnFill(el.fill)}
                    textAnchor="middle"
                  >
                    {el.label}
                  </text>
                )}
              </g>
            );
          }

          case "circle":
            return (
              <g key={idx}>
                <circle
                  cx={el.cx}
                  cy={el.cy}
                  r={el.r}
                  fill={resolveFill(el.fill)}
                  stroke="#111111"
                  strokeWidth={1.8}
                />
                {el.label && (
                  <text
                    x={el.cx}
                    y={el.cy + 4.5}
                    fontSize={13}
                    fontWeight={600}
                    fill={resolveTextColorOnFill(el.fill)}
                    textAnchor="middle"
                  >
                    {el.label}
                  </text>
                )}
              </g>
            );

          case "spring": {
            const pathD = buildSpringPath(
              el.x1,
              el.y1,
              el.x2,
              el.y2,
              el.coils,
              el.width
            );
            const lblPos = perpLabelOffset(
              el.x1,
              el.y1,
              el.x2,
              el.y2,
              (el.width ?? 16) * 0.65 + 10
            );
            return (
              <g key={idx}>
                <path
                  d={pathD}
                  fill="none"
                  stroke="#111111"
                  strokeWidth={1.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {el.label && (
                  <text
                    x={lblPos.x}
                    y={lblPos.y}
                    fontSize={12.5}
                    fontWeight={600}
                    fill="#111111"
                    textAnchor="middle"
                  >
                    {el.label}
                  </text>
                )}
              </g>
            );
          }

          case "line": {
            const lblPos = perpLabelOffset(el.x1, el.y1, el.x2, el.y2, 12);
            return (
              <g key={idx}>
                <line
                  x1={el.x1}
                  y1={el.y1}
                  x2={el.x2}
                  y2={el.y2}
                  stroke={el.muted ? "#666664" : "#111111"}
                  strokeWidth={el.muted ? 1.3 : 1.7}
                  strokeDasharray={el.dashed ? "5 4" : undefined}
                  strokeLinecap="round"
                />
                {el.label && (
                  <text
                    x={lblPos.x}
                    y={lblPos.y}
                    fontSize={12.5}
                    fontWeight={600}
                    fill={el.muted ? "#666664" : "#111111"}
                    textAnchor="middle"
                  >
                    {el.label}
                  </text>
                )}
              </g>
            );
          }

          case "arrow": {
            const strokeColor =
              el.emphasis === "secondary" ? "#666664" : "#111111";
            const headEnd = buildArrowHeadPoints(
              el.x2,
              el.y2,
              el.x1,
              el.y1,
              9,
              5.5
            );
            const headStart = el.doubleEnded
              ? buildArrowHeadPoints(el.x1, el.y1, el.x2, el.y2, 9, 5.5)
              : null;
            const lblPos = perpLabelOffset(el.x1, el.y1, el.x2, el.y2, 13);

            return (
              <g key={idx}>
                <line
                  x1={el.x1}
                  y1={el.y1}
                  x2={el.x2}
                  y2={el.y2}
                  stroke={strokeColor}
                  strokeWidth={el.emphasis === "secondary" ? 1.6 : 2}
                  strokeDasharray={el.dashed ? "5 4" : undefined}
                  strokeLinecap="round"
                />
                <polygon points={headEnd} fill={strokeColor} />
                {headStart && <polygon points={headStart} fill={strokeColor} />}
                {el.label && (
                  <text
                    x={lblPos.x}
                    y={lblPos.y}
                    fontSize={13}
                    fontWeight={600}
                    fill={strokeColor}
                    textAnchor="middle"
                  >
                    {el.label}
                  </text>
                )}
              </g>
            );
          }

          case "curve": {
            const headEnd =
              el.arrowEnd !== false
                ? buildArrowHeadPoints(el.x2, el.y2, el.cx, el.cy, 9, 5.5)
                : null;
            return (
              <g key={idx}>
                <path
                  d={`M ${el.x1} ${el.y1} Q ${el.cx} ${el.cy} ${el.x2} ${el.y2}`}
                  fill="none"
                  stroke="#111111"
                  strokeWidth={1.7}
                  strokeDasharray={el.dashed ? "5 4" : undefined}
                  strokeLinecap="round"
                />
                {headEnd && <polygon points={headEnd} fill="#111111" />}
                {el.label && (
                  <text
                    x={el.cx}
                    y={el.cy - 6}
                    fontSize={12.5}
                    fontWeight={600}
                    fill="#111111"
                    textAnchor="middle"
                  >
                    {el.label}
                  </text>
                )}
              </g>
            );
          }

          case "label": {
            const textAnchor =
              el.align === "left"
                ? "start"
                : el.align === "right"
                ? "end"
                : "middle";
            return (
              <text
                key={idx}
                x={el.x}
                y={el.y}
                fontSize={13}
                fontWeight={el.muted ? 400 : 600}
                fill={el.muted ? "#666664" : "#111111"}
                textAnchor={textAnchor}
              >
                {el.text}
              </text>
            );
          }

          default:
            return null;
        }
      })}
    </svg>
  );
}
