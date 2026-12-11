"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import {
  FORMULA_VISUALIZATIONS,
  type VisualizationScene,
} from "@/lib/visualizations";

interface FormulaVisualizerProps {
  formulaId: string;
  siValues: Record<string, number>;
  ink: string;
  inkMuted: string;
  surfaceOverlay: string;
  borderColor: string;
}

const FONT_MATH = "italic 13px GeistSerif, Georgia, serif";
const FONT_UI = "12px GeistSerif, Georgia, serif";

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function drawNumberPlane(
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
  const step = options?.step ?? Math.max(24, Math.round(Math.min(w, h) / 7));
  const ox = options?.originX ?? w * 0.5;
  const oy = options?.originY ?? h * 0.5;
  const showAxes = options?.showAxes ?? true;

  ctx.save();
  ctx.strokeStyle = inkMuted;

  // Minor grid lines
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let x = ox % (step / 2); x <= w; x += step / 2) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = oy % (step / 2); y <= h; y += step / 2) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Major grid lines
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = ox % step; x <= w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = oy % step; y <= h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  if (showAxes) {
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 1.25;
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

    // Small axis tips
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

    if (options?.xLabel) {
      ctx.font = FONT_MATH;
      ctx.fillText(options.xLabel, w - 22, oy - 7);
    }
    if (options?.yLabel) {
      ctx.font = FONT_MATH;
      ctx.fillText(options.yLabel, ox + 7, 20);
    }
  }
  ctx.restore();
}

function drawVector(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label?: string,
  lineWidth = 2.1
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const angle = Math.atan2(dy, dx);
  const head = clamp(len * 0.28, 6, 10);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - head * 0.65 * Math.cos(angle), y2 - head * 0.65 * Math.sin(angle));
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

function drawGlowingTrail(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<{ x: number; y: number }>,
  color: string,
  lineWidth = 2.4
) {
  if (points.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let i = 1; i < points.length; i++) {
    const progress = i / (points.length - 1);
    // Soft outer halo
    ctx.strokeStyle = color;
    ctx.globalAlpha = progress * 0.22;
    ctx.lineWidth = lineWidth * 2.6;
    ctx.beginPath();
    ctx.moveTo(points[i - 1].x, points[i - 1].y);
    ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();

    // Crisp core trace
    ctx.globalAlpha = 0.15 + progress * 0.8;
    ctx.lineWidth = lineWidth * (0.4 + 0.6 * progress);
    ctx.beginPath();
    ctx.moveTo(points[i - 1].x, points[i - 1].y);
    ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAngleArc(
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
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;

  // Sector tint
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, startAngle, endAngle, anticlockwise);
  ctx.closePath();
  ctx.fill();

  // Arc stroke
  ctx.globalAlpha = 0.85;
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

function drawReadout(
  ctx: CanvasRenderingContext2D,
  text: string,
  inkMuted: string,
  x = 14,
  y = 22
) {
  ctx.save();
  ctx.fillStyle = inkMuted;
  ctx.font = FONT_UI;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  scene: VisualizationScene,
  formulaId: string,
  siValues: Record<string, number>,
  ink: string,
  inkMuted: string
) {
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 1.9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.font = FONT_UI;

  const cx = w * 0.5;
  const cy = h * 0.5;
  const unit = Math.min(w, h);

  switch (scene) {
    case "linear-motion": {
      const groundY = h * 0.68;
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: 44,
        originY: groundY,
        showAxes: true,
        xLabel: "s",
        yLabel: "v",
      });

      const hasAccel =
        formulaId !== "kin-uniform" && (siValues.a ?? 0) !== 0;
      const vBase = siValues.v ?? siValues.v0 ?? 10;
      const speedScale = clamp(Math.abs(vBase) / 14, 0.45, 2.2);
      const phase = (t * 0.34 * speedScale) % 1;
      const u = hasAccel ? phase * phase : phase;
      const trackStart = 52;
      const trackSpan = Math.max(80, w - 116);
      const bx = trackStart + u * trackSpan;

      // Glowing trail behind block
      const trailPts = Array.from({ length: 16 }, (_, i) => {
        const pt = Math.max(0, phase - (15 - i) * 0.022);
        const pu = hasAccel ? pt * pt : pt;
        return { x: trackStart + pu * trackSpan, y: groundY - 14 };
      });
      drawGlowingTrail(ctx, trailPts, ink, 2.4);

      // Tick marks along axis
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.lineWidth = 1.1;
      for (let i = 0; i <= 5; i++) {
        const tx = trackStart + (i / 5) * trackSpan;
        ctx.beginPath();
        ctx.moveTo(tx, groundY - 4);
        ctx.lineTo(tx, groundY + 4);
        ctx.stroke();
      }
      ctx.restore();

      // Sliding block
      const bw = 28;
      const bh = 22;
      ctx.save();
      ctx.fillStyle = ink;
      ctx.fillRect(bx - bw * 0.5, groundY - bh, bw, bh);
      ctx.restore();

      const velLen = clamp(24 + (hasAccel ? phase * 38 : 18), 22, 68);
      drawVector(ctx, bx + bw * 0.5 + 4, groundY - bh * 0.5, bx + bw * 0.5 + 4 + velLen, groundY - bh * 0.5, ink, "v");
      if (hasAccel) {
        drawVector(ctx, bx, groundY - bh - 12, bx + 34, groundY - bh - 12, inkMuted, "a", 1.6);
      }

      drawReadout(
        ctx,
        hasAccel
          ? `v₀ = ${(siValues.v0 ?? 0).toFixed(1)} m/s, a = ${(siValues.a ?? 2).toFixed(1)} m/s²`
          : `v = ${vBase.toFixed(1)} m/s`,
        inkMuted
      );
      break;
    }

    case "free-fall": {
      const groundY = h * 0.84;
      const topY = 34;
      const span = groundY - topY;
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: cx - unit * 0.25,
        originY: groundY,
        showAxes: true,
        xLabel: "t",
        yLabel: "h",
      });

      const gVal = clamp(siValues.g ?? 9.81, 1.5, 25);
      const speed = clamp(Math.sqrt(gVal / 9.81), 0.55, 1.8);
      const phase = (t * 0.52 * speed) % 1;
      const y = topY + phase * phase * (span - 12);
      const bx = cx;

      // Vertical stroboscopic snapshots
      const strobePts = Array.from({ length: 12 }, (_, i) => {
        const pf = Math.max(0, phase - (11 - i) * 0.035);
        return { x: bx, y: topY + pf * pf * (span - 12) };
      });
      drawGlowingTrail(ctx, strobePts, ink, 2.2);

      for (let i = 0; i < 4; i++) {
        const sp = Math.max(0, phase - (i + 1) * 0.16);
        ctx.save();
        ctx.globalAlpha = 0.22 - i * 0.04;
        ctx.fillStyle = inkMuted;
        ctx.beginPath();
        ctx.arc(bx, topY + sp * sp * (span - 12), 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Falling ball
      ctx.beginPath();
      ctx.arc(bx, y, 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Ground impact pulse near end
      if (phase > 0.9) {
        const rPulse = ((phase - 0.9) / 0.1) * 26;
        ctx.save();
        ctx.globalAlpha = 1 - (phase - 0.9) / 0.1;
        ctx.strokeStyle = ink;
        ctx.beginPath();
        ctx.ellipse(bx, groundY, rPulse, rPulse * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const vArrowLen = 14 + phase * 38;
      drawVector(ctx, bx + 16, y, bx + 16, Math.min(groundY - 2, y + vArrowLen), ink, "v(t)");
      drawVector(ctx, bx - 22, topY + 18, bx - 22, topY + 52, inkMuted, "g", 1.6);
      drawReadout(ctx, `g = ${gVal.toFixed(2)} m/s²`, inkMuted);
      break;
    }

    case "projectile": {
      const originX = 48;
      const groundY = h * 0.8;
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX,
        originY: groundY,
        showAxes: true,
        xLabel: "x",
        yLabel: "y",
      });

      const alphaDeg = clamp(siValues.alpha ?? 45, 15, 78);
      const alphaRad = (alphaDeg * Math.PI) / 180;
      const v0 = clamp(siValues.v0 ?? 20, 5, 50);
      const gVal = clamp(siValues.g ?? 9.81, 2, 20);
      const rangeMax = w - originX - 44;
      const maxHeightPx = groundY - 34;

      // Normalized parabola proportional to angle
      const tanA = Math.tan(alphaRad);
      const heightRatio = clamp(Math.sin(alphaRad) ** 2, 0.18, 0.92);
      const peakH = maxHeightPx * heightRatio;
      const rangePx = rangeMax * clamp(Math.sin(2 * alphaRad), 0.32, 1);

      // Dashed theoretical envelope
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.45;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const s = i / 40;
        const px = originX + s * rangePx;
        const py = groundY - 4 * peakH * s * (1 - s);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();

      const phase = (t * 0.44 * clamp(v0 / 20, 0.6, 1.5)) % 1;
      const trailPts = Array.from({ length: 24 }, (_, i) => {
        const s = Math.max(0, phase - (23 - i) * 0.016);
        return {
          x: originX + s * rangePx,
          y: groundY - 4 * peakH * s * (1 - s),
        };
      });
      drawGlowingTrail(ctx, trailPts, ink, 2.5);

      const bx = originX + phase * rangePx;
      const by = groundY - 4 * peakH * phase * (1 - phase);

      // Launch angle arc
      drawAngleArc(ctx, originX, groundY, 26, -Math.atan(tanA * (peakH / Math.max(1, rangePx * 0.25))), 0, inkMuted, "α");

      // Tangent velocity vector
      const vx = rangePx;
      const vy = -4 * peakH * (1 - 2 * phase);
      const vNorm = Math.hypot(vx, vy) || 1;
      drawVector(ctx, bx, by, bx + (vx / vNorm) * 34, by + (vy / vNorm) * 34, ink, "v");
      drawVector(ctx, bx, by, bx, by + 26, inkMuted, "g", 1.5);

      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();

      // Peak marker H
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.4;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(originX + rangePx * 0.5, groundY);
      ctx.lineTo(originX + rangePx * 0.5, groundY - peakH);
      ctx.stroke();
      ctx.restore();

      drawReadout(ctx, `α = ${alphaDeg.toFixed(0)}°, v₀ = ${v0.toFixed(1)} m/s, g = ${gVal.toFixed(1)}`, inkMuted);
      break;
    }

    case "circular-orbit": {
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: cx,
        originY: cy,
        showAxes: true,
        xLabel: "x",
        yLabel: "y",
      });

      const r = unit * 0.31;
      const speed = clamp((siValues.v ?? siValues.omega ?? 5) / 5, 0.5, 2.2);
      const angle = t * 1.45 * speed;

      // Full circular orbit ring
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Glowing orbital wake
      const trail = Array.from({ length: 24 }, (_, i) => {
        const a = angle - (23 - i) * 0.075;
        return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
      });
      drawGlowingTrail(ctx, trail, ink, 2.6);

      const px = cx + r * Math.cos(angle);
      const py = cy + r * Math.sin(angle);

      // Radius vector & angle arc
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.restore();

      drawAngleArc(ctx, cx, cy, r * 0.34, 0, angle % (Math.PI * 2), inkMuted, "φ");

      // Central mass / focus
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Tangential velocity (counter-clockwise visual: (-sin, cos) or clockwise (+))
      const tx = -Math.sin(angle);
      const ty = Math.cos(angle);
      drawVector(ctx, px, py, px + tx * 38, py + ty * 38, ink, "v");

      // Centripetal vector inward
      const nx = -Math.cos(angle);
      const ny = -Math.sin(angle);
      drawVector(ctx, px, py, px + nx * 30, py + ny * 30, inkMuted, "aₙ", 1.7);

      ctx.beginPath();
      ctx.arc(px, py, 7.5, 0, Math.PI * 2);
      ctx.fill();

      drawReadout(ctx, `r = ${(siValues.r ?? 2).toFixed(1)} m`, inkMuted);
      break;
    }

    case "force-block": {
      const groundY = h * 0.72;
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: 36,
        originY: groundY,
        showAxes: false,
      });

      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(20, groundY);
      ctx.lineTo(w - 20, groundY);
      ctx.stroke();
      ctx.restore();

      const F = clamp(siValues.F ?? 20, 2, 100);
      const m = clamp(siValues.m ?? 5, 0.5, 40);
      const accel = clamp(F / m, 0.4, 8);
      const phase = ((t * 0.28 * Math.sqrt(accel)) % 1);
      const bx = 64 + phase * phase * Math.max(90, w - 160);
      const bw = 38;
      const bh = 28;
      const by = groundY - bh;

      ctx.fillRect(bx, by, bw, bh);

      const forceVec = clamp(24 + F * 0.45, 24, 64);
      const bCenterX = bx + bw * 0.5;
      const bCenterY = by + bh * 0.5;

      drawVector(ctx, bx + bw + 4, bCenterY, bx + bw + 4 + forceVec, bCenterY, ink, "F");
      drawVector(ctx, bx - 4, bCenterY, bx - 26, bCenterY, inkMuted, "T", 1.6);
      drawVector(ctx, bCenterX, by - 4, bCenterX, by - 36, inkMuted, "N", 1.6);
      drawVector(ctx, bCenterX, groundY + 4, bCenterX, groundY + 34, inkMuted, "mg", 1.6);

      drawReadout(ctx, `F = ${F.toFixed(1)} N, m = ${m.toFixed(1)} kg`, inkMuted);
      break;
    }

    case "spring-oscillator": {
      const eqX = cx + 22;
      const wallX = Math.max(36, cx - unit * 0.55);
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: eqX,
        originY: cy,
        showAxes: true,
        xLabel: "x",
      });

      // Fixed wall
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(wallX, cy - 36);
      ctx.lineTo(wallX, cy + 36);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      for (let i = -30; i <= 30; i += 10) {
        ctx.beginPath();
        ctx.moveTo(wallX, cy + i);
        ctx.lineTo(wallX - 8, cy + i + 6);
        ctx.stroke();
      }
      ctx.restore();

      const kVal = clamp(siValues.k ?? 25, 2, 200);
      const mVal = clamp(siValues.m ?? 1, 0.2, 10);
      const omega = clamp(Math.sqrt(kVal / mVal) * 0.55, 1.2, 6);
      const amp = clamp(unit * 0.24, 24, 52);
      const disp = amp * Math.cos(t * omega);
      const mx = eqX + disp;

      // Clean spring coils
      const coils = 10;
      const springLen = mx - 15 - wallX;
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(wallX, cy);
      for (let i = 1; i < coils; i++) {
        const sx = wallX + (i / coils) * springLen;
        const sy = cy + (i % 2 === 0 ? -12 : 12);
        ctx.lineTo(sx, sy);
      }
      ctx.lineTo(mx - 15, cy);
      ctx.stroke();
      ctx.restore();

      // Mass block
      ctx.fillRect(mx - 15, cy - 15, 30, 30);

      // Restoring force F_s = -k x
      if (Math.abs(disp) > 5) {
        const dir = disp > 0 ? -1 : 1;
        drawVector(
          ctx,
          mx,
          cy - 26,
          mx + dir * clamp(Math.abs(disp) * 0.85, 14, 42),
          cy - 26,
          ink,
          "Fₛ"
        );
      }

      // Live vertical harmonic history strip below
      const wavePts = Array.from({ length: 28 }, (_, i) => {
        const dt = i * 0.06;
        const dx = amp * Math.cos((t - dt) * omega);
        return { x: eqX + dx, y: cy + 28 + i * 2.1 };
      });
      drawGlowingTrail(ctx, wavePts, inkMuted, 1.7);

      drawReadout(ctx, `k = ${kVal.toFixed(0)} N/m, m = ${mVal.toFixed(1)} kg`, inkMuted);
      break;
    }

    case "collision-momentum": {
      const groundY = h * 0.64;
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: cx,
        originY: groundY,
        showAxes: true,
        xLabel: "x",
      });

      const cycle = (t * 0.45) % 2;
      const impact = cycle >= 1;
      const u = impact ? cycle - 1 : 1 - cycle;
      const gap = 22 + u * (unit * 0.34);

      const m1 = clamp(siValues.m1 ?? 2, 0.5, 10);
      const m2 = clamp(siValues.m2 ?? 4, 0.5, 10);
      const r1 = clamp(10 + Math.cbrt(m1) * 3.5, 11, 20);
      const r2 = clamp(10 + Math.cbrt(m2) * 3.5, 11, 20);

      const x1 = cx - gap - r1 * 0.4;
      const x2 = cx + gap + r2 * 0.4;

      // Shockwave ring right after bounce
      if (impact && u < 0.35) {
        const ringR = u * 85;
        ctx.save();
        ctx.globalAlpha = 1 - u / 0.35;
        ctx.strokeStyle = ink;
        ctx.beginPath();
        ctx.arc(cx, groundY - 14, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.arc(x1, groundY - r1, r1, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x2, groundY - r2, r2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const dir = impact ? -1 : 1;
      drawVector(ctx, x1, groundY - r1 * 2 - 10, x1 + dir * 32, groundY - r1 * 2 - 10, ink, "p₁");
      drawVector(ctx, x2, groundY - r2 * 2 - 10, x2 - dir * 32, groundY - r2 * 2 - 10, inkMuted, "p₂");

      drawReadout(ctx, `m₁ = ${m1.toFixed(1)} kg, m₂ = ${m2.toFixed(1)} kg`, inkMuted);
      break;
    }

    case "rotating-wheel": {
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: cx,
        originY: cy,
        showAxes: true,
        xLabel: "x",
        yLabel: "y",
      });

      const r = unit * 0.31;
      const omega = clamp(siValues.omega ?? 3, 0.5, 10);
      const theta = t * omega * 0.7;

      // Rim
      ctx.save();
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Spokes
      for (let i = 0; i < 6; i++) {
        const a = theta + (i * Math.PI) / 3;
        ctx.save();
        ctx.strokeStyle = i === 0 ? ink : inkMuted;
        ctx.lineWidth = i === 0 ? 2.2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
        ctx.stroke();
        ctx.restore();
      }

      // Rim tracer
      const trail = Array.from({ length: 18 }, (_, i) => {
        const a = theta - (17 - i) * 0.08;
        return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
      });
      drawGlowingTrail(ctx, trail, ink, 2.2);

      const px = cx + r * Math.cos(theta);
      const py = cy + r * Math.sin(theta);
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();

      drawAngleArc(ctx, cx, cy, r * 0.35, 0, theta % (Math.PI * 2), inkMuted, "ω");
      drawVector(ctx, px, py, px - Math.sin(theta) * 34, py + Math.cos(theta) * 34, ink, "F");

      drawReadout(ctx, `ω = ${omega.toFixed(1)} rad/s`, inkMuted);
      break;
    }

    case "hydrostatic-tank": {
      const tankW = unit * 0.72;
      const tankH = unit * 0.74;
      const left = cx - tankW * 0.5;
      const top = cy - tankH * 0.44;
      const waterTop = top + tankH * 0.2;
      const bottom = top + tankH;

      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: left,
        originY: bottom,
        showAxes: false,
      });

      // Fluid body
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = ink;
      ctx.fillRect(left, waterTop, tankW, bottom - waterTop);
      ctx.restore();

      // Animated surface wave
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.beginPath();
      for (let x = left; x <= left + tankW; x += 6) {
        const wy = waterTop + Math.sin((x - left) * 0.08 + t * 2.5) * 2.5;
        if (x === left) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
      ctx.restore();

      // Tank walls
      ctx.save();
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(left, top);
      ctx.lineTo(left, bottom);
      ctx.lineTo(left + tankW, bottom);
      ctx.lineTo(left + tankW, top);
      ctx.stroke();
      ctx.restore();

      // Pressure vectors increasing with depth h
      for (let i = 1; i <= 3; i++) {
        const py = waterTop + ((bottom - waterTop) * i) / 3.6;
        const len = 14 + i * 11;
        drawVector(ctx, left + 4, py, left + 4 + len, py, inkMuted, i === 3 ? "p" : undefined, 1.5);
      }

      // Bobbing submerged body
      const bobY = waterTop + (bottom - waterTop) * 0.52 + Math.sin(t * 2.2) * 8;
      const cube = 24;
      ctx.fillRect(cx - cube * 0.5, bobY - cube * 0.5, cube, cube);
      drawVector(ctx, cx, bobY - cube * 0.5 - 3, cx, bobY - cube * 0.5 - 34, ink, "F_w");
      drawVector(ctx, cx + 16, bobY + cube * 0.5 + 3, cx + 16, bobY + cube * 0.5 + 26, inkMuted, "mg", 1.5);

      drawReadout(ctx, `ρ = ${(siValues.rho ?? 1000).toFixed(0)} kg/m³, h = ${(siValues.h ?? 2).toFixed(1)} m`, inkMuted);
      break;
    }

    case "hydraulic-press": {
      const baseH = h * 0.78;
      const smallW = unit * 0.16;
      const largeW = unit * 0.42;
      const leftX = cx - unit * 0.45;
      const rightX = cx + unit * 0.05;
      const shift = Math.sin(t * 1.9) * 14;

      drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

      // Fluid fill inside U-channel
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = ink;
      ctx.fillRect(leftX, cy + shift, smallW, baseH - (cy + shift));
      ctx.fillRect(rightX, cy - shift * 0.4, largeW, baseH - (cy - shift * 0.4));
      ctx.fillRect(leftX, baseH - 22, rightX + largeW - leftX, 22);
      ctx.restore();

      // Vessel outline
      ctx.save();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftX, cy - 44);
      ctx.lineTo(leftX, baseH);
      ctx.lineTo(rightX + largeW, baseH);
      ctx.lineTo(rightX + largeW, cy - 44);
      ctx.moveTo(leftX + smallW, cy - 44);
      ctx.lineTo(leftX + smallW, baseH - 22);
      ctx.lineTo(rightX, baseH - 22);
      ctx.lineTo(rightX, cy - 44);
      ctx.stroke();
      ctx.restore();

      // Left & right pistons
      ctx.fillRect(leftX + 2, cy + shift - 8, smallW - 4, 8);
      ctx.fillRect(rightX + 2, cy - shift * 0.4 - 8, largeW - 4, 8);

      drawVector(ctx, leftX + smallW * 0.5, cy + shift - 36, leftX + smallW * 0.5, cy + shift - 12, ink, "F₁");
      drawVector(ctx, rightX + largeW * 0.5, cy - shift * 0.4 - 12, rightX + largeW * 0.5, cy - shift * 0.4 - 44, ink, "F₂");
      drawReadout(ctx, "F₁ / S₁ = F₂ / S₂", inkMuted);
      break;
    }

    case "pipe-flow": {
      drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });
      const pipeLeft = 26;
      const pipeRight = w - 26;
      const span = pipeRight - pipeLeft;
      const halfWide = unit * 0.25;
      const halfNarrow = unit * 0.11;

      const pipeHalfAt = (u: number) => {
        const throat = Math.exp(-(((u - 0.52) / 0.18) ** 2));
        return halfWide - (halfWide - halfNarrow) * throat;
      };

      // Top & bottom Venturi walls
      ctx.save();
      ctx.lineWidth = 2.1;
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const u = i / 40;
          const x = pipeLeft + u * span;
          const y = cy + sign * pipeHalfAt(u);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Streamlines + accelerating particles
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.1;
      for (const lane of [-0.55, 0, 0.55]) {
        ctx.beginPath();
        for (let i = 0; i <= 32; i++) {
          const u = i / 32;
          const x = pipeLeft + u * span;
          const y = cy + lane * pipeHalfAt(u);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Fluid tracers moving faster in throat
      for (let i = 0; i < 8; i++) {
        const lane = ((i % 3) - 1) * 0.48;
        const baseU = ((t * 0.35 + i * 0.125) % 1);
        const u = clamp(baseU + 0.08 * Math.sin((baseU - 0.5) * Math.PI), 0.02, 0.98);
        const px = pipeLeft + u * span;
        const py = cy + lane * pipeHalfAt(u);
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }

      drawVector(ctx, pipeLeft + 26, cy, pipeLeft + 54, cy, inkMuted, "v₁", 1.6);
      drawVector(ctx, pipeLeft + span * 0.46, cy, pipeLeft + span * 0.46 + 44, cy, ink, "v₂");
      drawReadout(ctx, `v₁ = ${(siValues.v1 ?? 2).toFixed(1)} m/s`, inkMuted);
      break;
    }

    case "aerodynamic-drag": {
      drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });
      const bx = cx - unit * 0.08;
      const r = unit * 0.13;

      // Streamlines curving cleanly around isotropic circle
      for (let lane = -3; lane <= 3; lane++) {
        if (lane === 0) continue;
        const baseY = cy + lane * (r * 0.68);
        ctx.save();
        ctx.strokeStyle = inkMuted;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const x = 24 + (i / 40) * (w - 48);
          const dx = x - bx;
          const deflect =
            Math.sign(lane) * r * 1.15 * Math.exp(-((dx / (r * 2.2)) ** 2)) / (1 + Math.abs(lane) * 0.45);
          const y = baseY + deflect;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();

        // Moving air particle along streamline
        const u = ((t * 0.55 + Math.abs(lane) * 0.21) % 1);
        const px = 24 + u * (w - 48);
        const dx = px - bx;
        const py =
          baseY +
          Math.sign(lane) * r * 1.15 * Math.exp(-((dx / (r * 2.2)) ** 2)) / (1 + Math.abs(lane) * 0.45);
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Isotropic sphere
      ctx.beginPath();
      ctx.arc(bx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      drawVector(ctx, bx + r + 8, cy, bx + r + 52, cy, ink, "F_D");
      drawReadout(ctx, `v = ${(siValues.v ?? 15).toFixed(1)} m/s`, inkMuted);
      break;
    }

    case "ideal-gas-piston": {
      const cylW = unit * 0.85;
      const cylH = unit * 0.62;
      const left = cx - cylW * 0.5;
      const top = cy - cylH * 0.44;
      const right = left + cylW;
      const pistonRatio = 0.62 + 0.22 * Math.sin(t * 1.6);
      const pistonX = left + cylW * pistonRatio;

      drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

      // Gas fill
      ctx.save();
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = ink;
      ctx.fillRect(left, top, pistonX - left, cylH);
      ctx.restore();

      // Cylinder walls
      ctx.save();
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(right, top);
      ctx.lineTo(left, top);
      ctx.lineTo(left, top + cylH);
      ctx.lineTo(right, top + cylH);
      ctx.stroke();
      ctx.restore();

      // Piston + rod
      ctx.fillRect(pistonX - 5, top + 2, 10, cylH - 4);
      ctx.save();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pistonX + 5, top + cylH * 0.5);
      ctx.lineTo(right + 16, top + cylH * 0.5);
      ctx.stroke();
      ctx.restore();

      // Deterministic bouncing gas molecules
      const T = clamp(siValues.T ?? 300, 120, 900);
      const speed = Math.sqrt(T / 300);
      const innerW = Math.max(24, pistonX - left - 18);
      const innerH = cylH - 20;
      for (let i = 0; i < 16; i++) {
        const sx = (0.5 + 0.46 * Math.sin(t * speed * (2.1 + (i % 5) * 0.4) + i * 1.7));
        const sy = (0.5 + 0.46 * Math.cos(t * speed * (1.8 + (i % 4) * 0.5) + i * 2.3));
        const gx = left + 9 + sx * innerW;
        const gy = top + 10 + sy * innerH;
        ctx.beginPath();
        ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      drawVector(ctx, pistonX - 8, top + cylH * 0.5, pistonX - 38, top + cylH * 0.5, inkMuted, "p", 1.7);
      drawReadout(ctx, `T = ${T.toFixed(0)} K`, inkMuted);
      break;
    }

    case "heat-transfer": {
      drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });
      const blockSize = unit * 0.24;
      const leftX = cx - unit * 0.52;
      const rightX = cx + unit * 0.28;
      const barY = cy - blockSize * 0.22;
      const barH = blockSize * 0.44;

      // Thermal bar connecting hot & cold reservoirs
      const grad = ctx.createLinearGradient(leftX + blockSize, 0, rightX, 0);
      grad.addColorStop(0, ink);
      grad.addColorStop(1, inkMuted);
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = grad;
      ctx.fillRect(leftX + blockSize, barY, rightX - (leftX + blockSize), barH);
      ctx.restore();

      ctx.strokeRect(leftX + blockSize, barY, rightX - (leftX + blockSize), barH);

      // Hot reservoir
      ctx.fillRect(leftX, cy - blockSize * 0.5, blockSize, blockSize);
      // Cold reservoir
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(rightX, cy - blockSize * 0.5, blockSize, blockSize);
      ctx.restore();

      // Animated heat flux waves
      for (let i = 0; i < 3; i++) {
        const u = ((t * 0.55 + i * 0.33) % 1);
        const hx = leftX + blockSize + 10 + u * (rightX - leftX - blockSize - 24);
        drawVector(ctx, hx, cy, hx + 20, cy, ink, i === 1 ? "Q" : undefined, 1.8);
      }

      drawReadout(ctx, `ΔT = ${(siValues.dT ?? siValues.T ?? 40).toFixed(1)} K`, inkMuted);
      break;
    }

    case "pendulum": {
      const pivotX = cx;
      const pivotY = 34;
      const len = unit * 0.62;
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: pivotX,
        originY: pivotY,
        showAxes: false,
      });

      const lVal = clamp(siValues.l ?? 1, 0.2, 5);
      const gVal = clamp(siValues.g ?? 9.81, 2, 20);
      const omega = clamp(Math.sqrt(gVal / lVal) * 0.85, 1.1, 4.5);
      const maxTheta = 0.48;
      const theta = maxTheta * Math.cos(t * omega);

      // Vertical reference line
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX, pivotY + len + 18);
      ctx.stroke();
      ctx.restore();

      // Arc trajectory trail
      const arcPts = Array.from({ length: 18 }, (_, i) => {
        const a = maxTheta * Math.cos((t - (17 - i) * 0.045) * omega);
        return {
          x: pivotX + len * Math.sin(a),
          y: pivotY + len * Math.cos(a),
        };
      });
      drawGlowingTrail(ctx, arcPts, ink, 2.2);

      const bx = pivotX + len * Math.sin(theta);
      const by = pivotY + len * Math.cos(theta);

      // Rod
      ctx.save();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.restore();

      // Angle arc around vertical down (PI/2)
      const a0 = Math.PI * 0.5;
      const a1 = Math.PI * 0.5 - theta;
      drawAngleArc(
        ctx,
        pivotX,
        pivotY,
        len * 0.28,
        Math.min(a0, a1),
        Math.max(a0, a1),
        inkMuted,
        "θ"
      );

      // Bob & tangential velocity
      const velDir = -Math.sin(t * omega);
      drawVector(
        ctx,
        bx,
        by,
        bx + velDir * Math.cos(theta) * 32,
        by - velDir * Math.sin(theta) * 32,
        ink,
        "v"
      );

      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      drawReadout(ctx, `l = ${lVal.toFixed(2)} m, g = ${gVal.toFixed(1)} m/s²`, inkMuted);
      break;
    }

    case "traveling-wave": {
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: 34,
        originY: cy,
        showAxes: true,
        xLabel: "x",
        yLabel: "y",
      });

      const amp = unit * 0.22;
      const lambda = clamp(siValues.lambda ?? 2, 0.5, 8);
      const freq = clamp(siValues.f ?? 1.5, 0.4, 5);
      const waveLeft = 36;
      const waveSpan = w - 72;
      const k = (Math.PI * 2 * clamp(3.5 / lambda, 1.2, 4.5)) / waveSpan;
      const wSpeed = freq * 2.2;

      const pts = Array.from({ length: 64 }, (_, i) => {
        const px = waveLeft + (i / 63) * waveSpan;
        return {
          x: px,
          y: cy - amp * Math.sin(k * (px - waveLeft) - t * wSpeed),
        };
      });
      drawGlowingTrail(ctx, pts, ink, 2.5);

      // Single phase particle oscillating purely vertically
      const probeX = cx;
      const probeY = cy - amp * Math.sin(k * (probeX - waveLeft) - t * wSpeed);
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(probeX, cy - amp - 8);
      ctx.lineTo(probeX, cy + amp + 8);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(probeX, probeY, 6, 0, Math.PI * 2);
      ctx.fill();

      // Propagation vector
      drawVector(ctx, cx + 28, cy - amp - 18, cx + 70, cy - amp - 18, inkMuted, "v", 1.7);
      drawReadout(ctx, `λ = ${lambda.toFixed(1)} m, f = ${freq.toFixed(1)} Hz`, inkMuted);
      break;
    }

    case "snell-refraction": {
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: cx,
        originY: cy,
        showAxes: false,
      });

      // Lower medium n2 tint
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = ink;
      ctx.fillRect(0, cy, w, h - cy);
      ctx.restore();

      // Boundary & vertical normal
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(18, cy);
      ctx.lineTo(w - 18, cy);
      ctx.stroke();
      ctx.strokeStyle = inkMuted;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, 18);
      ctx.lineTo(cx, h - 18);
      ctx.stroke();
      ctx.restore();

      const n1 = clamp(siValues.n1 ?? 1.0, 1.0, 2.4);
      const n2 = clamp(siValues.n2 ?? 1.5, 1.0, 2.5);
      const alpha = 0.58 + 0.25 * Math.sin(t * 1.1);
      const sinBeta = (n1 / n2) * Math.sin(alpha);
      const rayLen = unit * 0.44;

      const inX = cx - rayLen * Math.sin(alpha);
      const inY = cy - rayLen * Math.cos(alpha);
      drawVector(ctx, inX, inY, cx, cy, ink, "n₁");

      drawAngleArc(ctx, cx, cy, 28, -Math.PI * 0.5 - alpha, -Math.PI * 0.5, inkMuted, "α");

      if (Math.abs(sinBeta) < 1) {
        const beta = Math.asin(sinBeta);
        const outX = cx + rayLen * Math.sin(beta);
        const outY = cy + rayLen * Math.cos(beta);
        drawVector(ctx, cx, cy, outX, outY, ink, "n₂");
        drawAngleArc(ctx, cx, cy, 32, Math.PI * 0.5 - beta, Math.PI * 0.5, inkMuted, "β");
      } else {
        // Total internal reflection
        const refX = cx + rayLen * Math.sin(alpha);
        const refY = cy - rayLen * Math.cos(alpha);
        drawVector(ctx, cx, cy, refX, refY, ink, "odbicie");
      }

      drawReadout(ctx, `n₁ = ${n1.toFixed(2)}, n₂ = ${n2.toFixed(2)}`, inkMuted);
      break;
    }

    case "thin-lens": {
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: cx,
        originY: cy,
        showAxes: true,
        xLabel: "x",
      });

      const lensH = unit * 0.62;
      const fPx = clamp(unit * 0.28, 36, 72);

      // Biconvex lens symbol
      ctx.save();
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - lensH * 0.5);
      ctx.quadraticCurveTo(cx + 18, cy, cx, cy + lensH * 0.5);
      ctx.quadraticCurveTo(cx - 18, cy, cx, cy - lensH * 0.5);
      ctx.stroke();
      ctx.restore();

      // Focal markers F
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + s * fPx, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      const objDist = clamp(fPx * (1.7 + 0.45 * Math.sin(t * 1.1)), fPx * 1.22, w * 0.42);
      const objX = cx - objDist;
      const objH = unit * 0.22;
      const imgDist = 1 / (1 / fPx - 1 / objDist);
      const imgX = cx + imgDist;
      const imgH = -objH * (imgDist / objDist);

      drawVector(ctx, objX, cy, objX, cy - objH, ink, "y");
      drawVector(ctx, imgX, cy, imgX, cy - imgH, ink, "y'");

      // Two principal rays
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      // Parallel ray through focus
      ctx.moveTo(objX, cy - objH);
      ctx.lineTo(cx, cy - objH);
      ctx.lineTo(imgX, cy - imgH);
      // Central ray straight through optical center
      ctx.moveTo(objX, cy - objH);
      ctx.lineTo(imgX, cy - imgH);
      ctx.stroke();
      ctx.restore();

      drawReadout(ctx, `f = ${(siValues.f ?? 0.2).toFixed(2)} m`, inkMuted);
      break;
    }

    case "coulomb-charges": {
      drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });
      const sep = unit * (0.28 + 0.08 * Math.sin(t * 1.6));
      const x1 = cx - sep;
      const x2 = cx + sep;

      // Symmetric field arcs
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.42;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x1, cy);
        ctx.quadraticCurveTo(cx, cy + s * unit * 0.36, x2, cy);
        ctx.stroke();
      }
      ctx.restore();

      const arrowLen = clamp(24 * ((unit * 0.28) / sep) ** 1.2, 16, 42);
      drawVector(ctx, x1 - 12, cy, x1 - 12 - arrowLen, cy, ink, "F");
      drawVector(ctx, x2 + 12, cy, x2 + 12 + arrowLen, cy, ink, "F");

      // Charges
      for (const [qx, sign] of [
        [x1, "+q₁"],
        [x2, "+q₂"],
      ] as const) {
        ctx.beginPath();
        ctx.arc(qx, cy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.fillStyle = inkMuted;
        ctx.font = FONT_MATH;
        ctx.fillText(sign, qx - 10, cy - 16);
        ctx.restore();
      }

      drawReadout(ctx, `r = ${(siValues.r ?? 0.5).toFixed(2)} m`, inkMuted);
      break;
    }

    case "electric-circuit": {
      drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });
      const loopW = unit * 0.96;
      const loopH = unit * 0.56;
      const x0 = cx - loopW * 0.5;
      const y0 = cy - loopH * 0.5;

      // Circuit rectangle
      ctx.save();
      ctx.lineWidth = 2;
      ctx.strokeRect(x0, y0, loopW, loopH);
      ctx.restore();

      // Resistor box on top branch
      ctx.save();
      ctx.fillStyle = ink;
      ctx.fillRect(cx - 24, y0 - 8, 48, 16);
      ctx.restore();

      // Battery cell symbol on left branch
      ctx.save();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0 - 12, cy - 7);
      ctx.lineTo(x0 + 12, cy - 7);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0 - 6, cy + 7);
      ctx.lineTo(x0 + 6, cy + 7);
      ctx.stroke();
      ctx.restore();

      const uVal = clamp(siValues.U ?? 12, 1, 60);
      const rVal = clamp(siValues.R ?? 4, 0.5, 40);
      const speed = clamp((uVal / rVal) * 0.14, 0.12, 1.1);
      const perim = 2 * (loopW + loopH);

      // Drift charges circulating clockwise
      for (let i = 0; i < 10; i++) {
        const d = ((t * speed + i / 10) % 1) * perim;
        let px = x0;
        let py = y0;
        if (d < loopW) {
          px = x0 + d;
          py = y0;
        } else if (d < loopW + loopH) {
          px = x0 + loopW;
          py = y0 + (d - loopW);
        } else if (d < 2 * loopW + loopH) {
          px = x0 + loopW - (d - loopW - loopH);
          py = y0 + loopH;
        } else {
          px = x0;
          py = y0 + loopH - (d - 2 * loopW - loopH);
        }
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      drawVector(ctx, cx - 18, y0 + loopH - 14, cx + 22, y0 + loopH - 14, inkMuted, "I", 1.7);
      drawReadout(ctx, `U = ${uVal.toFixed(1)} V, R = ${rVal.toFixed(1)} Ω`, inkMuted);
      break;
    }

    case "capacitor-plates": {
      drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });
      const plateX1 = cx - unit * 0.3;
      const plateX2 = cx + unit * 0.3;
      const plateH = unit * 0.62;
      const top = cy - plateH * 0.5;

      // Plates
      ctx.fillRect(plateX1 - 6, top, 8, plateH);
      ctx.fillRect(plateX2 - 2, top, 8, plateH);

      // Uniform electric field vectors E
      for (let i = -2; i <= 2; i++) {
        const ey = cy + i * (plateH * 0.18);
        drawVector(
          ctx,
          plateX1 + 14,
          ey,
          plateX2 - 14,
          ey,
          inkMuted,
          i === 0 ? "E" : undefined,
          1.4
        );
      }

      // Drifting test charge across gap
      const u = (t * 0.65) % 1;
      const qx = plateX1 + 14 + u * (plateX2 - plateX1 - 28);
      ctx.beginPath();
      ctx.arc(qx, cy - 16, 6, 0, Math.PI * 2);
      ctx.fill();

      drawReadout(ctx, `U = ${(siValues.U ?? 12).toFixed(1)} V`, inkMuted);
      break;
    }

    case "magnetic-force": {
      drawNumberPlane(ctx, w, h, inkMuted, {
        originX: cx,
        originY: cy,
        showAxes: false,
      });

      // Uniform B-field crosses (into page)
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.2;
      const step = Math.max(36, Math.round(unit / 5));
      for (let gx = cx - step * 2; gx <= cx + step * 2; gx += step) {
        for (let gy = cy - step; gy <= cy + step; gy += step) {
          ctx.beginPath();
          ctx.arc(gx, gy, 5, 0, Math.PI * 2);
          ctx.moveTo(gx - 3, gy - 3);
          ctx.lineTo(gx + 3, gy + 3);
          ctx.moveTo(gx + 3, gy - 3);
          ctx.lineTo(gx - 3, gy + 3);
          ctx.stroke();
        }
      }
      ctx.restore();

      const r = unit * 0.27;
      const speed = clamp((siValues.v ?? 10) / 8, 0.6, 2.2);
      const ang = t * 1.55 * speed;

      // Dashed cyclotron path
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.38;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const trail = Array.from({ length: 24 }, (_, i) => {
        const a = ang - (23 - i) * 0.08;
        return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
      });
      drawGlowingTrail(ctx, trail, ink, 2.6);

      const qx = cx + r * Math.cos(ang);
      const qy = cy + r * Math.sin(ang);

      drawVector(ctx, qx, qy, qx - Math.cos(ang) * 30, qy - Math.sin(ang) * 30, ink, "F_L");
      drawVector(ctx, qx, qy, qx - Math.sin(ang) * 32, qy + Math.cos(ang) * 32, inkMuted, "v", 1.7);

      ctx.beginPath();
      ctx.arc(qx, qy, 7, 0, Math.PI * 2);
      ctx.fill();

      drawReadout(ctx, `B = ${(siValues.B ?? 0.5).toFixed(2)} T`, inkMuted);
      break;
    }
  }
}

export function FormulaVisualizer({
  formulaId,
  siValues,
  ink,
  inkMuted,
  surfaceOverlay,
  borderColor,
}: FormulaVisualizerProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedRef = useRef(0.85);
  const [paused, setPaused] = useState(false);

  const spec = FORMULA_VISUALIZATIONS[formulaId] ?? {
    scene: "linear-motion" as VisualizationScene,
    realWorld: "Model zjawiska fizycznego w warunkach idealnych.",
  };

  const renderAtTime = useCallback(
    (t: number) => {
      const wrapper = wrapperRef.current;
      const canvas = canvasRef.current;
      if (!wrapper || !canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const w = Math.max(120, wrapper.clientWidth);
      const h = Math.max(120, wrapper.clientHeight);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawScene(
        ctx,
        w,
        h,
        t,
        spec.scene,
        formulaId,
        siValues,
        ink,
        inkMuted
      );
    },
    [formulaId, siValues, ink, inkMuted, spec.scene]
  );

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const observer = new ResizeObserver(() => {
      renderAtTime(elapsedRef.current);
    });
    observer.observe(wrapper);

    let rafId = 0;
    const baseElapsed = elapsedRef.current;
    const start = performance.now();

    const frame = (now: number) => {
      const currentT = paused ? elapsedRef.current : baseElapsed + (now - start) / 1000;
      elapsedRef.current = currentT;
      renderAtTime(currentT);
      if (!paused) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [renderAtTime, paused]);

  return (
    <div
      className="nodrag nopan border-t px-5 py-4 space-y-3"
      style={{ borderColor }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        ref={wrapperRef}
        className="relative h-[220px] sm:h-[248px] w-full rounded-xl overflow-hidden border"
        style={{ backgroundColor: surfaceOverlay, borderColor }}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          aria-label={`Animacja dla ${formulaId}`}
        />
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          style={{ backgroundColor: surfaceOverlay, color: ink }}
          className="absolute bottom-2.5 right-2.5 inline-flex size-8 items-center justify-center rounded-md cursor-pointer hover:opacity-80"
          title={paused ? "Wznów animację" : "Zatrzymaj animację"}
        >
          {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
        </button>
      </div>
      <div
        className="rounded-lg px-3 py-2 text-[16px]"
        style={{ backgroundColor: surfaceOverlay, color: ink }}
      >
        <span className="font-semibold">Gdzie w praktyce: </span>
        {spec.realWorld}
      </div>
    </div>
  );
}
