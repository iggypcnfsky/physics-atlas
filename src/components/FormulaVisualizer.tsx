"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { FORMULA_VISUALIZATIONS, type VisualizationScene } from "@/lib/visualizations";

interface FormulaVisualizerProps {
  formulaId: string;
  siValues: Record<string, number>;
  ink: string;
  inkMuted: string;
  surfaceOverlay: string;
  borderColor: string;
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 1.8
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const angle = Math.atan2(dy, dx);
  const head = Math.min(8, len * 0.35);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - head * Math.cos(angle - Math.PI / 6),
    y2 - head * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - head * Math.cos(angle + Math.PI / 6),
    y2 - head * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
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
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.font = "12px Georgia, serif";

  const cy = h * 0.54;
  const cx = w * 0.5;

  switch (scene) {
    case "linear-motion": {
      const groundY = h * 0.72;
      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(20, groundY);
      ctx.lineTo(w - 20, groundY);
      ctx.stroke();

      const hasAccel =
        formulaId !== "kin-uniform" && (siValues.a ?? 0) !== 0;
      const speedScale = Math.max(0.4, Math.min(2.2, (siValues.v ?? siValues.v0 ?? 10) / 14));
      const phase = ((t * 0.38 * speedScale) % 1);
      const u = hasAccel ? phase * phase : phase;
      const bx = 36 + u * (w - 92);

      // Motion trail dots
      ctx.fillStyle = inkMuted;
      for (let i = 0; i < 6; i++) {
        const pt = Math.max(0, phase - i * 0.09);
        const pu = hasAccel ? pt * pt : pt;
        ctx.globalAlpha = Math.max(0.1, 0.55 - i * 0.09);
        ctx.beginPath();
        ctx.arc(36 + pu * (w - 92) + 12, groundY - 12, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.strokeStyle = ink;
      ctx.strokeRect(bx, groundY - 24, 28, 22);
      const vecLen = hasAccel ? 24 + u * 30 : 34;
      drawArrow(ctx, bx + 28, groundY - 13, bx + 28 + vecLen, groundY - 13, ink);
      ctx.fillStyle = inkMuted;
      ctx.fillText(hasAccel ? "v(t), a" : "v = const", 22, 22);
      break;
    }

    case "free-fall": {
      const topY = 20;
      const botY = h - 18;
      ctx.strokeStyle = inkMuted;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, botY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(cx - 56, botY);
      ctx.lineTo(cx + 56, botY);
      ctx.stroke();

      const u = (t * 0.65) % 1;
      const y = topY + 8 + u * u * (botY - topY - 28);
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(cx, y, 9, 0, Math.PI * 2);
      ctx.fill();
      drawArrow(ctx, cx + 18, y - 6, cx + 18, y + 14 + u * 12, ink);
      ctx.fillStyle = inkMuted;
      ctx.fillText("g", cx + 26, y + 8);
      ctx.fillText("h", cx - 44, (topY + botY) * 0.5);
      break;
    }

    case "projectile": {
      const groundY = h - 20;
      const alpha = Math.max(0.2, Math.min(1.3, siValues.alpha ?? 0.55));
      const startX = 28;
      const span = w - 64;
      const peak = Math.min(h - 40, 26 + Math.sin(alpha) * 68);

      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(16, groundY);
      ctx.lineTo(w - 16, groundY);
      ctx.stroke();

      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const s = i / 40;
        const px = startX + s * span;
        const py = groundY - 4 * s * (1 - s) * peak;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      const u = (t * 0.45) % 1;
      const bx = startX + u * span;
      const by = groundY - 4 * u * (1 - u) * peak;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
      ctx.fill();
      drawArrow(
        ctx,
        startX,
        groundY,
        startX + Math.cos(alpha) * 32,
        groundY - Math.sin(alpha) * 32,
        inkMuted
      );
      ctx.fillStyle = inkMuted;
      ctx.fillText("H", cx - 4, groundY - peak - 6);
      ctx.fillText("Z", w - 34, groundY - 6);
      break;
    }

    case "circular-orbit": {
      const r = Math.min(w, h) * 0.34;
      const omega = Math.max(0.8, Math.min(3.2, (siValues.omega ?? 2) * 0.55));
      const ang = t * omega;

      ctx.strokeStyle = inkMuted;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = inkMuted;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      const ox = cx + r * Math.cos(ang);
      const oy = cy + r * Math.sin(ang);

      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ox, oy);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(ox, oy, 7, 0, Math.PI * 2);
      ctx.fill();

      // Centripetal vector inward + tangential velocity
      drawArrow(
        ctx,
        ox,
        oy,
        ox - Math.cos(ang) * 24,
        oy - Math.sin(ang) * 24,
        ink
      );
      drawArrow(
        ctx,
        ox,
        oy,
        ox - Math.sin(ang) * 26,
        oy + Math.cos(ang) * 26,
        inkMuted
      );
      break;
    }

    case "force-block": {
      const groundY = h * 0.72;
      const alpha = formulaId === "eng-work" ? siValues.alpha ?? 0.5 : 0;
      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(18, groundY);
      ctx.lineTo(w - 18, groundY);
      ctx.stroke();

      const slide = Math.sin(t * 1.4) * 14;
      const bx = cx - 22 + slide;
      ctx.strokeStyle = ink;
      ctx.strokeRect(bx, groundY - 30, 44, 28);
      ctx.fillStyle = inkMuted;
      ctx.fillText("m", bx + 16, groundY - 12);

      // Applied force F
      drawArrow(
        ctx,
        bx + 44,
        groundY - 16,
        bx + 44 + Math.cos(alpha) * 42,
        groundY - 16 - Math.sin(alpha) * 42,
        ink
      );
      ctx.fillStyle = ink;
      ctx.fillText("F", bx + 48 + Math.cos(alpha) * 32, groundY - 20 - Math.sin(alpha) * 32);

      if (formulaId === "dyn-friction") {
        drawArrow(ctx, bx, groundY - 6, bx - 30, groundY - 6, inkMuted);
        ctx.fillStyle = inkMuted;
        ctx.fillText("T", bx - 34, groundY - 12);
      }
      break;
    }

    case "spring-oscillator": {
      const wallX = 24;
      const restX = cx + 10;
      const amp = 32;
      const freq = Math.max(1.4, Math.min(4.5, Math.sqrt((siValues.k ?? 200) / Math.max(0.5, siValues.m ?? 2)) * 0.25));
      const x = restX + Math.sin(t * freq) * amp;

      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(wallX, 24);
      ctx.lineTo(wallX, h - 22);
      ctx.moveTo(wallX, h - 22);
      ctx.lineTo(w - 20, h - 22);
      ctx.stroke();

      // Zigzag spring coils
      ctx.strokeStyle = ink;
      ctx.beginPath();
      const coils = 8;
      const midY = h - 40;
      ctx.moveTo(wallX, midY);
      for (let i = 1; i < coils; i++) {
        const px = wallX + ((x - wallX - 18) * i) / coils;
        const py = midY + (i % 2 === 0 ? -9 : 9);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(x - 16, midY);
      ctx.stroke();

      ctx.strokeRect(x - 16, midY - 16, 32, 32);
      ctx.fillStyle = inkMuted;
      ctx.fillText("k, x", wallX + 10, 26);
      break;
    }

    case "collision-momentum": {
      const groundY = h * 0.72;
      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(18, groundY);
      ctx.lineTo(w - 18, groundY);
      ctx.stroke();

      const phase = (t * 0.55) % 1;
      let x1: number, x2: number;
      if (phase < 0.5) {
        const u = phase * 2;
        x1 = 30 + u * (cx - 60);
        x2 = cx + 12;
      } else {
        const u = (phase - 0.5) * 2;
        x1 = cx - 30 - u * 16;
        x2 = cx + 12 + u * (w - cx - 54);
      }

      ctx.strokeStyle = ink;
      ctx.strokeRect(x1, groundY - 26, 28, 24);
      ctx.strokeRect(x2, groundY - 32, 34, 30);
      drawArrow(ctx, x1 + 14, groundY - 36, x1 + 40, groundY - 36, inkMuted);
      if (phase >= 0.5) {
        drawArrow(ctx, x2 + 17, groundY - 42, x2 + 49, groundY - 42, ink);
      }
      ctx.fillStyle = inkMuted;
      ctx.fillText("p = mv", 22, 22);
      break;
    }

    case "rotating-wheel": {
      const r = Math.min(w, h) * 0.34;
      const omega = Math.max(0.8, Math.min(3.5, (siValues.omega ?? 4) * 0.4));
      const ang = t * omega;

      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 4; i++) {
        const a = ang + (i * Math.PI) / 2;
        ctx.strokeStyle = i === 0 ? ink : inkMuted;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
        ctx.stroke();
      }
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();

      // Tangential force / torque arrow
      const fx = cx + r * Math.cos(ang);
      const fy = cy + r * Math.sin(ang);
      drawArrow(ctx, fx, fy, fx - Math.sin(ang) * 26, fy + Math.cos(ang) * 26, ink);
      ctx.fillStyle = inkMuted;
      ctx.fillText("ω, I, M", 20, 22);
      break;
    }

    case "hydrostatic-tank": {
      const left = cx - 72;
      const right = cx + 72;
      const top = 26;
      const bot = h - 18;
      const waterY = 44;

      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(left, top);
      ctx.lineTo(left, bot);
      ctx.lineTo(right, bot);
      ctx.lineTo(right, top);
      ctx.stroke();

      // Rippling water surface
      ctx.strokeStyle = ink;
      ctx.beginPath();
      for (let x = left; x <= right; x += 4) {
        const y = waterY + Math.sin(x * 0.08 + t * 2.6) * 2;
        if (x === left) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Submerged object bobbing gently
      const by = cy + 6 + Math.sin(t * 2) * 5;
      ctx.strokeRect(cx - 16, by - 14, 32, 28);
      drawArrow(ctx, cx, by - 16, cx, by - 36, ink);
      drawArrow(ctx, cx + 22, by, cx + 22, by + 20, inkMuted);
      ctx.fillStyle = inkMuted;
      ctx.fillText("ρ, Fw", right + 8, by);
      break;
    }

    case "hydraulic-press": {
      const bot = h - 18;
      const u = Math.sin(t * 1.8) * 10;
      const y1 = 44 + u;
      const y2 = 54 - u * 0.35;

      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(cx - 72, 28);
      ctx.lineTo(cx - 72, bot);
      ctx.lineTo(cx + 76, bot);
      ctx.lineTo(cx + 76, 28);
      ctx.stroke();

      // Left narrow piston
      ctx.fillStyle = ink;
      ctx.fillRect(cx - 66, y1, 22, 8);
      drawArrow(ctx, cx - 55, y1 - 20, cx - 55, y1 - 2, ink);

      // Right wide piston
      ctx.fillRect(cx + 10, y2, 58, 10);
      drawArrow(ctx, cx + 39, y2 - 2, cx + 39, y2 - 26, ink);

      ctx.fillStyle = inkMuted;
      ctx.fillText("S₁", cx - 62, bot - 6);
      ctx.fillText("S₂", cx + 32, bot - 6);
      break;
    }

    case "pipe-flow": {
      // Venturi tube narrowing in center
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(20, 26);
      ctx.lineTo(cx - 34, 26);
      ctx.lineTo(cx - 14, 42);
      ctx.lineTo(cx + 14, 42);
      ctx.lineTo(cx + 34, 26);
      ctx.lineTo(w - 20, 26);

      ctx.moveTo(20, h - 24);
      ctx.lineTo(cx - 34, h - 24);
      ctx.lineTo(cx - 14, h - 40);
      ctx.lineTo(cx + 14, h - 40);
      ctx.lineTo(cx + 34, h - 24);
      ctx.lineTo(w - 20, h - 24);
      ctx.stroke();

      // Particles speeding up in throat
      for (let i = 0; i < 6; i++) {
        const s = ((t * 0.45 + i / 6) % 1);
        const px = 24 + s * (w - 48);
        const inThroat = Math.abs(px - cx) < 28;
        const spread = inThroat ? 7 : 18;
        const py = cy + ((i % 3) - 1) * spread;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = inkMuted;
      ctx.fillText("v₁ < v₂", cx - 20, 20);
      break;
    }

    case "aerodynamic-drag": {
      const carX = cx + 10;
      // Streamlines flowing left-to-right around body
      for (let row = -2; row <= 2; row++) {
        ctx.strokeStyle = row === 0 ? ink : inkMuted;
        ctx.beginPath();
        for (let x = 18; x <= w - 18; x += 6) {
          const dist = Math.hypot(x - carX, row * 12);
          const deflect = Math.exp(-dist * 0.03) * (row >= 0 ? 12 : -12);
          const py = cy + row * 14 + deflect + Math.sin(x * 0.08 - t * 4) * 1.5;
          if (x === 18) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
        ctx.stroke();
      }
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(carX, cy, 24, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      drawArrow(ctx, carX + 26, cy, carX + 58, cy, ink);
      ctx.fillStyle = inkMuted;
      ctx.fillText("FD", carX + 34, cy - 10);
      break;
    }

    case "ideal-gas-piston": {
      const left = cx - 64;
      const right = cx + 64;
      const bot = h - 18;
      const tempFactor = Math.max(0.6, Math.min(2.2, (siValues.T ?? 300) / 300));
      const pistonY = 34 + Math.sin(t * 1.3 * tempFactor) * 10;

      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(left, 20);
      ctx.lineTo(left, bot);
      ctx.lineTo(right, bot);
      ctx.lineTo(right, 20);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.fillRect(left + 2, pistonY, right - left - 4, 8);

      // Bouncing gas particles
      for (let i = 0; i < 10; i++) {
        const px = left + 12 + ((Math.sin(t * (1.7 + i * 0.3) * tempFactor + i * 2) * 0.5 + 0.5) * (right - left - 24));
        const py = pistonY + 16 + ((Math.cos(t * (2.1 + i * 0.25) * tempFactor + i) * 0.5 + 0.5) * (bot - pistonY - 24));
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = inkMuted;
      ctx.fillText("p, V, T", right + 8, cy);
      break;
    }

    case "heat-transfer": {
      // Hot left block -> heat waves -> cool right block
      ctx.strokeStyle = ink;
      ctx.strokeRect(28, 30, 42, h - 54);
      ctx.strokeStyle = inkMuted;
      ctx.strokeRect(w - 70, 30, 42, h - 54);

      for (let row = 0; row < 3; row++) {
        const y = 44 + row * 20;
        ctx.strokeStyle = ink;
        ctx.beginPath();
        for (let x = 80; x <= w - 80; x += 4) {
          const py = y + Math.sin(x * 0.14 - t * 4 + row) * 3.5;
          if (x === 80) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
        ctx.stroke();
        drawArrow(ctx, w - 92, y, w - 76, y, ink);
      }
      ctx.fillStyle = inkMuted;
      ctx.fillText("T₁", 42, 24);
      ctx.fillText("Q", cx - 4, 24);
      ctx.fillText("T₂", w - 56, 24);
      break;
    }

    case "pendulum": {
      const pivotX = cx;
      const pivotY = 18;
      const len = h - 42;
      const omega = Math.max(1.2, Math.min(3.4, 2.2 / Math.sqrt(Math.max(0.25, siValues.l ?? 1))));
      const theta = 0.48 * Math.sin(t * omega);
      const bobX = pivotX + len * Math.sin(theta);
      const bobY = pivotY + len * Math.cos(theta);

      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(pivotX - 36, pivotY);
      ctx.lineTo(pivotX + 36, pivotY);
      ctx.stroke();

      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(bobX, bobY);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(bobX, bobY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = inkMuted;
      ctx.fillText("T, l", pivotX + 42, pivotY + 18);
      break;
    }

    case "traveling-wave": {
      const freq = Math.max(0.8, Math.min(2.8, Math.log10(Math.max(10, siValues.f ?? 400)) * 0.6));
      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(18, cy);
      ctx.lineTo(w - 18, cy);
      ctx.stroke();

      ctx.strokeStyle = ink;
      ctx.beginPath();
      for (let x = 20; x <= w - 20; x += 3) {
        const y = cy + Math.sin(x * 0.065 * freq - t * 4) * 26;
        if (x === 20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = inkMuted;
      ctx.fillText("λ, f", 22, 22);
      break;
    }

    case "snell-refraction": {
      const midY = h * 0.5;
      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(18, midY);
      ctx.lineTo(w - 18, midY);
      ctx.setLineDash([4, 4]);
      ctx.moveTo(cx, 16);
      ctx.lineTo(cx, h - 16);
      ctx.stroke();
      ctx.setLineDash([]);

      const n1 = Math.max(1, siValues.n_1 ?? 1);
      const n2 = Math.max(1, siValues.n_2 ?? 1.5);
      const alpha = Math.max(0.15, Math.min(1.2, siValues.alpha ?? 0.6));
      const sinB = Math.min(0.95, (n1 / n2) * Math.sin(alpha));
      const beta = Math.asin(sinB);

      const xStart = cx - Math.tan(alpha) * 44;
      const xEnd = cx + Math.tan(beta) * 44;
      drawArrow(ctx, xStart, 18, cx, midY, ink);
      drawArrow(ctx, cx, midY, xEnd, h - 18, ink);

      ctx.fillStyle = inkMuted;
      ctx.fillText(`n₁=${n1.toFixed(1)}`, 22, 26);
      ctx.fillText(`n₂=${n2.toFixed(1)}`, 22, h - 16);
      break;
    }

    case "thin-lens": {
      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(18, cy);
      ctx.lineTo(w - 18, cy);
      ctx.stroke();

      // Biconvex lens
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 8, 42, 0, 0, Math.PI * 2);
      ctx.stroke();

      const pulse = Math.sin(t * 1.5) * 8;
      const objX = cx - 72 + pulse;
      const imgX = cx + 68 - pulse * 0.7;

      // Object & inverted image
      drawArrow(ctx, objX, cy, objX, cy - 28, ink);
      drawArrow(ctx, imgX, cy, imgX, cy + 22, inkMuted);

      // Rays
      ctx.strokeStyle = inkMuted;
      ctx.beginPath();
      ctx.moveTo(objX, cy - 28);
      ctx.lineTo(cx, cy - 28);
      ctx.lineTo(imgX, cy + 22);
      ctx.moveTo(objX, cy - 28);
      ctx.lineTo(imgX, cy + 22);
      ctx.stroke();
      break;
    }

    case "coulomb-charges": {
      const d = 44 + Math.sin(t * 1.8) * 14;
      const x1 = cx - d;
      const x2 = cx + d;

      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.arc(x1, cy, 12, 0, Math.PI * 2);
      ctx.arc(x2, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.fillText("+", x1 - 4, cy + 4);
      ctx.fillText("+", x2 - 4, cy + 4);

      drawArrow(ctx, x1 - 14, cy, x1 - 36, cy, inkMuted);
      drawArrow(ctx, x2 + 14, cy, x2 + 36, cy, inkMuted);
      ctx.fillStyle = inkMuted;
      ctx.fillText("q₁, q₂", cx - 18, 24);
      break;
    }

    case "electric-circuit": {
      const left = 48;
      const right = w - 48;
      const top = 26;
      const bot = h - 24;

      ctx.strokeStyle = ink;
      ctx.strokeRect(left, top, right - left, bot - top);

      // Resistor block on top wire
      ctx.fillStyle = ink;
      ctx.fillRect(cx - 22, top - 7, 44, 14);
      ctx.fillStyle = inkMuted;
      ctx.fillText("R, I, U", cx - 20, bot - 8);

      // Animated current dots around loop
      const perim = 2 * (right - left + bot - top);
      const speed = Math.max(0.2, Math.min(1.4, (siValues.I ?? 2) * 0.2));
      for (let i = 0; i < 6; i++) {
        const d = ((t * 90 * speed + (i * perim) / 6) % perim);
        const wLen = right - left;
        const hLen = bot - top;
        let px = left, py = top;
        if (d < wLen) { px = left + d; py = top; }
        else if (d < wLen + hLen) { px = right; py = top + (d - wLen); }
        else if (d < 2 * wLen + hLen) { px = right - (d - wLen - hLen); py = bot; }
        else { px = left; py = bot - (d - 2 * wLen - hLen); }
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case "capacitor-plates": {
      const p1 = cx - 28;
      const p2 = cx + 28;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p1, 24);
      ctx.lineTo(p1, h - 22);
      ctx.moveTo(p2, 24);
      ctx.lineTo(p2, h - 22);
      ctx.stroke();
      ctx.lineWidth = 1.8;

      const shift = Math.sin(t * 2) * 6;
      for (let row = 0; row < 3; row++) {
        const y = 36 + row * 22;
        drawArrow(ctx, p1 + 6, y, p2 - 8 + shift * 0.4, y, inkMuted);
      }
      ctx.fillStyle = inkMuted;
      ctx.fillText("C, U, E", 20, 24);
      break;
    }

    case "magnetic-force": {
      // B field crosses into screen + curved moving charge path
      ctx.fillStyle = inkMuted;
      for (let gx = 40; gx <= w - 40; gx += 46) {
        for (let gy = 26; gy <= h - 20; gy += 32) {
          ctx.fillText("×", gx, gy);
        }
      }
      const r = 34;
      const ang = t * 1.9;
      ctx.strokeStyle = inkMuted;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const qx = cx + r * Math.cos(ang);
      const qy = cy + r * Math.sin(ang);
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(qx, qy, 6, 0, Math.PI * 2);
      ctx.fill();
      drawArrow(ctx, qx, qy, qx - Math.cos(ang) * 22, qy - Math.sin(ang) * 22, ink);
      ctx.fillStyle = inkMuted;
      ctx.fillText("B, FL", 18, 22);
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [paused, setPaused] = useState(false);
  const spec = FORMULA_VISUALIZATIONS[formulaId] ?? {
    scene: "linear-motion" as VisualizationScene,
    realWorld: "Model zjawiska fizycznego w warunkach idealnych.",
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = 340;
    const height = 132;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    const start = performance.now();

    const frame = (now: number) => {
      const elapsed = paused ? 0.8 : (now - start) / 1000;
      drawScene(
        ctx,
        width,
        height,
        elapsed,
        spec.scene,
        formulaId,
        siValues,
        ink,
        inkMuted
      );
      if (!paused) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [formulaId, siValues, ink, inkMuted, spec.scene, paused]);

  return (
    <div
      className="nodrag nopan border-t px-5 py-4 space-y-3"
      style={{ borderColor }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="relative rounded-xl overflow-hidden border"
        style={{ backgroundColor: surfaceOverlay, borderColor }}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-[132px] block"
          aria-label={`Animacja dla ${formulaId}`}
        />
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          style={{ backgroundColor: surfaceOverlay, color: ink }}
          className="absolute bottom-2 right-2 inline-flex size-7 items-center justify-center rounded-md cursor-pointer hover:opacity-80"
          title={paused ? "Wznów animację" : "Zatrzymaj animację"}
        >
          {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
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
