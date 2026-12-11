export type DiagramFill = "none" | "soft" | "solid";

export type DiagramElement =
  | {
      type: "ground";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      hatchSide?: "below" | "above" | "left" | "right";
    }
  | {
      type: "incline";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      x3: number;
      y3: number;
      angleLabel?: string;
    }
  | {
      type: "box";
      x: number;
      y: number;
      width: number;
      height: number;
      rotation?: number;
      label?: string;
      fill?: DiagramFill;
    }
  | {
      type: "circle";
      cx: number;
      cy: number;
      r: number;
      label?: string;
      fill?: DiagramFill;
    }
  | {
      type: "spring";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      coils?: number;
      width?: number;
      label?: string;
    }
  | {
      type: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      dashed?: boolean;
      muted?: boolean;
      label?: string;
    }
  | {
      type: "arrow";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      label?: string;
      dashed?: boolean;
      doubleEnded?: boolean;
      emphasis?: "primary" | "secondary";
    }
  | {
      type: "curve";
      x1: number;
      y1: number;
      cx: number;
      cy: number;
      x2: number;
      y2: number;
      dashed?: boolean;
      arrowEnd?: boolean;
      label?: string;
    }
  | {
      type: "label";
      x: number;
      y: number;
      text: string;
      align?: "left" | "center" | "right";
      muted?: boolean;
    };

export interface ProblemDiagramSpec {
  caption: string;
  width: number;
  height: number;
  elements: DiagramElement[];
}

function clampCoordX(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return Math.max(-40, Math.min(480, v));
}

function clampCoordY(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return Math.max(-40, Math.min(320, v));
}

function clampPositive(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function cleanText(v: unknown, maxLen = 48): string | undefined {
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim().replace(/\s+/g, " ");
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function cleanFill(v: unknown, fallback: DiagramFill = "soft"): DiagramFill {
  return v === "none" || v === "soft" || v === "solid" ? v : fallback;
}

export function sanitizeDiagramSpec(raw: unknown): ProblemDiagramSpec {
  if (!raw || typeof raw !== "object") {
    throw new Error("Nie udało się wygenerować poprawnego schematu zadania.");
  }

  const obj = raw as Record<string, unknown>;
  const rawElements = Array.isArray(obj.elements) ? obj.elements : [];
  const elements: DiagramElement[] = [];

  for (const item of rawElements) {
    if (elements.length >= 40) break;
    if (!item || typeof item !== "object") continue;
    const el = item as Record<string, unknown>;

    switch (el.type) {
      case "ground": {
        const x1 = clampCoordX(el.x1);
        const y1 = clampCoordY(el.y1);
        const x2 = clampCoordX(el.x2);
        const y2 = clampCoordY(el.y2);
        if (x1 === null || y1 === null || x2 === null || y2 === null) break;
        const hatchSide =
          el.hatchSide === "below" ||
          el.hatchSide === "above" ||
          el.hatchSide === "left" ||
          el.hatchSide === "right"
            ? el.hatchSide
            : "below";
        elements.push({ type: "ground", x1, y1, x2, y2, hatchSide });
        break;
      }
      case "incline": {
        const x1 = clampCoordX(el.x1);
        const y1 = clampCoordY(el.y1);
        const x2 = clampCoordX(el.x2);
        const y2 = clampCoordY(el.y2);
        const x3 = clampCoordX(el.x3);
        const y3 = clampCoordY(el.y3);
        if (
          x1 === null ||
          y1 === null ||
          x2 === null ||
          y2 === null ||
          x3 === null ||
          y3 === null
        ) {
          break;
        }
        const angleLabel = cleanText(el.angleLabel);
        elements.push({
          type: "incline",
          x1,
          y1,
          x2,
          y2,
          x3,
          y3,
          ...(angleLabel ? { angleLabel } : {}),
        });
        break;
      }
      case "box": {
        const x = clampCoordX(el.x);
        const y = clampCoordY(el.y);
        if (x === null || y === null) break;
        const width = clampPositive(el.width, 10, 260, 48);
        const height = clampPositive(el.height, 10, 200, 36);
        const rotation =
          typeof el.rotation === "number" && Number.isFinite(el.rotation)
            ? Math.max(-180, Math.min(180, el.rotation))
            : undefined;
        const label = cleanText(el.label);
        const fill = cleanFill(el.fill, "soft");
        elements.push({
          type: "box",
          x,
          y,
          width,
          height,
          ...(rotation !== undefined ? { rotation } : {}),
          ...(label ? { label } : {}),
          fill,
        });
        break;
      }
      case "circle": {
        const cx = clampCoordX(el.cx);
        const cy = clampCoordY(el.cy);
        if (cx === null || cy === null) break;
        const r = clampPositive(el.r, 4, 120, 20);
        const label = cleanText(el.label);
        const fill = cleanFill(el.fill, "soft");
        elements.push({
          type: "circle",
          cx,
          cy,
          r,
          ...(label ? { label } : {}),
          fill,
        });
        break;
      }
      case "spring": {
        const x1 = clampCoordX(el.x1);
        const y1 = clampCoordY(el.y1);
        const x2 = clampCoordX(el.x2);
        const y2 = clampCoordY(el.y2);
        if (x1 === null || y1 === null || x2 === null || y2 === null) break;
        if (Math.hypot(x2 - x1, y2 - y1) < 8) break;
        const coils = Math.round(clampPositive(el.coils, 3, 14, 7));
        const width = clampPositive(el.width, 6, 40, 16);
        const label = cleanText(el.label);
        elements.push({
          type: "spring",
          x1,
          y1,
          x2,
          y2,
          coils,
          width,
          ...(label ? { label } : {}),
        });
        break;
      }
      case "line": {
        const x1 = clampCoordX(el.x1);
        const y1 = clampCoordY(el.y1);
        const x2 = clampCoordX(el.x2);
        const y2 = clampCoordY(el.y2);
        if (x1 === null || y1 === null || x2 === null || y2 === null) break;
        const label = cleanText(el.label);
        elements.push({
          type: "line",
          x1,
          y1,
          x2,
          y2,
          dashed: Boolean(el.dashed),
          muted: Boolean(el.muted),
          ...(label ? { label } : {}),
        });
        break;
      }
      case "arrow": {
        const x1 = clampCoordX(el.x1);
        const y1 = clampCoordY(el.y1);
        const x2 = clampCoordX(el.x2);
        const y2 = clampCoordY(el.y2);
        if (x1 === null || y1 === null || x2 === null || y2 === null) break;
        if (Math.hypot(x2 - x1, y2 - y1) < 6) break;
        const label = cleanText(el.label);
        const emphasis =
          el.emphasis === "secondary" ? "secondary" : "primary";
        elements.push({
          type: "arrow",
          x1,
          y1,
          x2,
          y2,
          ...(label ? { label } : {}),
          dashed: Boolean(el.dashed),
          doubleEnded: Boolean(el.doubleEnded),
          emphasis,
        });
        break;
      }
      case "curve": {
        const x1 = clampCoordX(el.x1);
        const y1 = clampCoordY(el.y1);
        const cx = clampCoordX(el.cx);
        const cy = clampCoordY(el.cy);
        const x2 = clampCoordX(el.x2);
        const y2 = clampCoordY(el.y2);
        if (
          x1 === null ||
          y1 === null ||
          cx === null ||
          cy === null ||
          x2 === null ||
          y2 === null
        ) {
          break;
        }
        const label = cleanText(el.label);
        elements.push({
          type: "curve",
          x1,
          y1,
          cx,
          cy,
          x2,
          y2,
          dashed: Boolean(el.dashed),
          arrowEnd: el.arrowEnd !== false,
          ...(label ? { label } : {}),
        });
        break;
      }
      case "label": {
        const x = clampCoordX(el.x);
        const y = clampCoordY(el.y);
        const text = cleanText(el.text);
        if (x === null || y === null || !text) break;
        const align =
          el.align === "left" || el.align === "right" ? el.align : "center";
        elements.push({
          type: "label",
          x,
          y,
          text,
          align,
          muted: Boolean(el.muted),
        });
        break;
      }
      default:
        break;
    }
  }

  if (elements.length === 0) {
    throw new Error("Model AI nie zwrócił żadnych poprawnych elementów schematu.");
  }

  const caption =
    cleanText(obj.caption, 140) ?? "Uproszczony schemat fizyczny do zadania";

  return {
    caption,
    width: 400,
    height: 240,
    elements,
  };
}

export function buildSpringPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  coils = 7,
  width = 16
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) return `M ${x1} ${y1}`;

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const lead = Math.min(len * 0.16, 16);
  const bodyLen = Math.max(4, len - 2 * lead);
  const safeCoils = Math.max(2, Math.round(coils));
  const halfAmp = width * 0.5;

  const startBodyX = x1 + ux * lead;
  const startBodyY = y1 + uy * lead;
  const endBodyX = x2 - ux * lead;
  const endBodyY = y2 - uy * lead;

  const pts: string[] = [
    `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
    `L ${startBodyX.toFixed(1)} ${startBodyY.toFixed(1)}`,
  ];

  const halfSteps = safeCoils * 2;
  for (let k = 1; k < halfSteps; k++) {
    const t = k / halfSteps;
    const bx = startBodyX + ux * bodyLen * t;
    const by = startBodyY + uy * bodyLen * t;
    const sign = k % 2 === 1 ? 1 : -1;
    const vx = bx + px * halfAmp * sign;
    const vy = by + py * halfAmp * sign;
    pts.push(`L ${vx.toFixed(1)} ${vy.toFixed(1)}`);
  }

  pts.push(`L ${endBodyX.toFixed(1)} ${endBodyY.toFixed(1)}`);
  pts.push(`L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
  return pts.join(" ");
}

export function buildArrowHeadPoints(
  tipX: number,
  tipY: number,
  fromX: number,
  fromY: number,
  headLen = 10,
  headWidth = 6
): string {
  const dx = tipX - fromX;
  const dy = tipY - fromY;
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) {
    return `${tipX},${tipY} ${tipX},${tipY} ${tipX},${tipY}`;
  }

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const baseX = tipX - ux * headLen;
  const baseY = tipY - uy * headLen;
  const halfW = headWidth * 0.5;

  const p1x = (baseX + px * halfW).toFixed(1);
  const p1y = (baseY + py * halfW).toFixed(1);
  const p2x = (baseX - px * halfW).toFixed(1);
  const p2y = (baseY - py * halfW).toFixed(1);

  return `${tipX.toFixed(1)},${tipY.toFixed(1)} ${p1x},${p1y} ${p2x},${p2y}`;
}

export function computeDiagramViewBox(spec: ProblemDiagramSpec): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  const expand = (x: number, y: number, pad = 0) => {
    if (x - pad < minX) minX = x - pad;
    if (y - pad < minY) minY = y - pad;
    if (x + pad > maxX) maxX = x + pad;
    if (y + pad > maxY) maxY = y + pad;
  };

  for (const el of spec.elements) {
    switch (el.type) {
      case "ground":
      case "line":
      case "arrow":
        expand(el.x1, el.y1, 10);
        expand(el.x2, el.y2, 10);
        break;
      case "spring":
        expand(el.x1, el.y1, (el.width ?? 16) * 0.6);
        expand(el.x2, el.y2, (el.width ?? 16) * 0.6);
        break;
      case "incline":
        expand(el.x1, el.y1, 8);
        expand(el.x2, el.y2, 8);
        expand(el.x3, el.y3, 8);
        break;
      case "box": {
        const halfDiag = Math.hypot(el.width, el.height) * 0.5;
        expand(el.x, el.y, halfDiag);
        break;
      }
      case "circle":
        expand(el.cx, el.cy, el.r + 4);
        break;
      case "curve":
        expand(el.x1, el.y1, 8);
        expand(el.cx, el.cy, 8);
        expand(el.x2, el.y2, 8);
        break;
      case "label":
        expand(el.x, el.y, 18);
        break;
    }
  }

  if (!Number.isFinite(minX)) {
    return { x: 0, y: 0, width: spec.width || 400, height: spec.height || 240 };
  }

  const padX = 42;
  const padY = 34;
  let vx = Math.round(minX - padX);
  let vy = Math.round(minY - padY);
  let vw = Math.round(maxX - minX + padX * 2);
  let vh = Math.round(maxY - minY + padY * 2);

  if (vw < 260) {
    const diff = 260 - vw;
    vx -= Math.round(diff / 2);
    vw = 260;
  }
  if (vh < 150) {
    const diff = 150 - vh;
    vy -= Math.round(diff / 2);
    vh = 150;
  }

  return { x: vx, y: vy, width: vw, height: vh };
}
