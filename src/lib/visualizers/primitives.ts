export interface SceneDrawContext {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  t: number;
  siValues: Record<string, number>;
  ink: string;
  inkMuted: string;
  cx: number;
  cy: number;
  unit: number; // Math.min(w, h) — isotropic scale unit
}

export type SceneRenderer = (dc: SceneDrawContext) => void;

export const FONT_MATH = "italic 13px GeistSerif, Georgia, serif";
export const FONT_UI = "12px GeistSerif, Georgia, serif";

export function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

export function safeNum(val: number | undefined, fallback: number): number {
  return val !== undefined && Number.isFinite(val) ? val : fallback;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function drawNumberPlane(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  inkMuted: string,
  options?: {
    originX?: number;
    originY?: number;
    step?: number;
    showAxes?: boolean;
    xLabel?: string;
    yLabel?: string;
  }
) {
  const step = Math.max(
    18,
    options?.step ?? Math.round(Math.min(w, h) / 6)
  );
  const ox = safeNum(options?.originX, w * 0.5);
  const oy = safeNum(options?.originY, h * 0.5);
  const showAxes = options?.showAxes ?? true;

  ctx.save();
  ctx.strokeStyle = inkMuted;

  // Whisper-subtle minor grid lines
  const halfStep = step / 2;
  ctx.globalAlpha = 0.035;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let x = ((ox % halfStep) + halfStep) % halfStep; x <= w; x += halfStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = ((oy % halfStep) + halfStep) % halfStep; y <= h; y += halfStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Subtle major grid lines
  ctx.globalAlpha = 0.085;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let x = ((ox % step) + step) % step; x <= w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = ((oy % step) + step) % step; y <= h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  if (showAxes) {
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1;
    // X axis
    ctx.beginPath();
    ctx.moveTo(10, oy);
    ctx.lineTo(w - 10, oy);
    ctx.stroke();
    // Y axis
    ctx.beginPath();
    ctx.moveTo(ox, h - 10);
    ctx.lineTo(ox, 10);
    ctx.stroke();

    // Small axis arrowheads
    ctx.fillStyle = inkMuted;
    ctx.beginPath();
    ctx.moveTo(w - 10, oy);
    ctx.lineTo(w - 16, oy - 3);
    ctx.lineTo(w - 16, oy + 3);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(ox, 10);
    ctx.lineTo(ox - 3, 16);
    ctx.lineTo(ox + 3, 16);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.62;
    ctx.font = FONT_MATH;
    if (options?.xLabel) {
      ctx.fillText(options.xLabel, w - 22, clamp(oy - 7, 16, h - 8));
    }
    if (options?.yLabel) {
      ctx.fillText(options.yLabel, clamp(ox + 7, 8, w - 24), 20);
    }
  }
  ctx.restore();
}

export function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  align: CanvasTextAlign = "left",
  italic = true
) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.font = italic ? FONT_MATH : FONT_UI;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawReadout(
  ctx: CanvasRenderingContext2D,
  w: number,
  text: string,
  inkMuted: string
) {
  ctx.save();
  ctx.fillStyle = inkMuted;
  ctx.globalAlpha = 0.88;
  ctx.textAlign = "right";
  ctx.font = FONT_UI;
  ctx.fillText(text, w - 12, 20);
  ctx.restore();
}

export function drawVector(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label?: string,
  lineWidth = 2.0
) {
  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2)
  ) {
    return;
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const angle = Math.atan2(dy, dx);
  const head = clamp(len * 0.28, 5.5, 9.5);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(
    x2 - head * 0.65 * Math.cos(angle),
    y2 - head * 0.65 * Math.sin(angle)
  );
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - head * Math.cos(angle - Math.PI / 6.5),
    y2 - head * Math.sin(angle - Math.PI / 6.5)
  );
  ctx.lineTo(
    x2 - head * Math.cos(angle + Math.PI / 6.5),
    y2 - head * Math.sin(angle + Math.PI / 6.5)
  );
  ctx.closePath();
  ctx.fill();

  if (label) {
    ctx.font = FONT_MATH;
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const lx = (x1 + x2) * 0.5 + nx * 13 - 4;
    const ly = (y1 + y2) * 0.5 + ny * 13 + 4;
    ctx.fillText(label, lx, ly);
  }
  ctx.restore();
}

export function drawGlowingTrail(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<{ x: number; y: number }>,
  color: string,
  lineWidth = 2.3
) {
  if (points.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;

  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    if (
      !Number.isFinite(p0.x) ||
      !Number.isFinite(p0.y) ||
      !Number.isFinite(p1.x) ||
      !Number.isFinite(p1.y)
    ) {
      continue;
    }
    const progress = i / (points.length - 1);
    ctx.globalAlpha = progress * 0.2;
    ctx.lineWidth = lineWidth * 2.5;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();

    ctx.globalAlpha = 0.14 + progress * 0.82;
    ctx.lineWidth = lineWidth * (0.4 + 0.6 * progress);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawAngleArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
  color: string,
  label?: string,
  anticlockwise = false
) {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cy) ||
    !Number.isFinite(r) ||
    r < 2
  ) {
    return;
  }
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.4;

  ctx.globalAlpha = 0.13;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, startAngle, endAngle, anticlockwise);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.82;
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, endAngle, anticlockwise);
  ctx.stroke();

  if (label) {
    let mid = (startAngle + endAngle) * 0.5;
    if (anticlockwise && endAngle > startAngle) {
      mid += Math.PI;
    } else if (!anticlockwise && endAngle < startAngle) {
      mid += Math.PI;
    }
    ctx.globalAlpha = 0.95;
    ctx.font = FONT_MATH;
    ctx.fillText(
      label,
      cx + (r + 12) * Math.cos(mid) - 4,
      cy + (r + 12) * Math.sin(mid) + 4
    );
  }
  ctx.restore();
}

export function drawDashedLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  alpha = 0.45,
  dash: number[] = [4, 4]
) {
  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2)
  ) {
    return;
  }
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.2;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export function drawBracket(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label?: string
) {
  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2)
  ) {
    return;
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 4) return;
  const nx = (-dy / len) * 4.5;
  const ny = (dx / len) * 4.5;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.78;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.moveTo(x1 - nx, y1 - ny);
  ctx.lineTo(x1 + nx, y1 + ny);
  ctx.moveTo(x2 - nx, y2 - ny);
  ctx.lineTo(x2 + nx, y2 + ny);
  ctx.stroke();

  if (label) {
    ctx.font = FONT_MATH;
    ctx.textAlign = "center";
    ctx.fillText(label, (x1 + x2) * 0.5 + nx * 2.5, (y1 + y2) * 0.5 + ny * 2.5 + 4);
  }
  ctx.restore();
}

export function drawBarGauge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  fraction: number,
  ink: string,
  inkMuted: string,
  label: string,
  vertical = true
) {
  const f = clamp(fraction, 0, 1);
  ctx.save();
  ctx.strokeStyle = inkMuted;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, width, height);

  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.85;
  if (vertical) {
    const fillH = Math.max(0, (height - 2) * f);
    ctx.fillRect(x + 1, y + height - 1 - fillH, width - 2, fillH);
    ctx.font = FONT_MATH;
    ctx.textAlign = "center";
    ctx.fillStyle = inkMuted;
    ctx.fillText(label, x + width * 0.5, y + height + 13);
  } else {
    const fillW = Math.max(0, (width - 2) * f);
    ctx.fillRect(x + 1, y + 1, fillW, height - 2);
    ctx.font = FONT_MATH;
    ctx.textAlign = "left";
    ctx.fillStyle = inkMuted;
    ctx.fillText(label, x, y - 5);
  }
  ctx.restore();
}

export function drawSpring(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  coils: number,
  amp: number,
  color: string,
  lineWidth = 1.7
) {
  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2)
  ) {
    return;
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const lead = Math.min(10, len * 0.12);
  const bodyLen = len - lead * 2;
  const steps = Math.max(4, coils * 2);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 + ux * lead, y1 + uy * lead);
  for (let i = 1; i < steps; i++) {
    const d = lead + (i / steps) * bodyLen;
    const offset = (i % 2 === 0 ? -1 : 1) * amp;
    ctx.lineTo(x1 + ux * d + nx * offset, y1 + uy * d + ny * offset);
  }
  ctx.lineTo(x2 - ux * lead, y2 - uy * lead);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}
