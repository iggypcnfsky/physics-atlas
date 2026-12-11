import {
  clamp,
  drawAngleArc,
  drawBarGauge,
  drawBracket,
  drawDashedLine,
  drawGlowingTrail,
  drawLabel,
  drawNumberPlane,
  drawReadout,
  drawSpring,
  drawVector,
  radToDeg,
  safeNum,
  type SceneRenderer,
} from "./primitives";

export const KINEMATICS_DYNAMICS_RENDERERS: Record<string, SceneRenderer> = {
  "kin-uniform": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const trackY = h * 0.48;
    const trackStart = 36;
    const trackEnd = w - 36;
    const span = Math.max(80, trackEnd - trackStart);
    drawNumberPlane(ctx, w, h, inkMuted, {
      originX: trackStart,
      originY: trackY,
      showAxes: true,
      xLabel: "s",
    });

    const v = clamp(safeNum(siValues.v, 20), 0.5, 100);
    const phase = (t * 0.3 * clamp(v / 20, 0.45, 2.1)) % 1;
    const bx = trackStart + phase * (span - 44);

    // Even milestone ticks
    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.lineWidth = 1.1;
    for (let i = 0; i <= 4; i++) {
      const mx = trackStart + (i / 4) * (span - 44);
      ctx.beginPath();
      ctx.moveTo(mx, trackY - 5);
      ctx.lineTo(mx, trackY + 5);
      ctx.stroke();
    }
    ctx.restore();

    const trail = Array.from({ length: 16 }, (_, i) => {
      const p = Math.max(0, phase - (15 - i) * 0.02);
      return { x: trackStart + p * (span - 44), y: trackY - 12 };
    });
    drawGlowingTrail(ctx, trail, ink, 2.2);

    ctx.fillRect(bx - 13, trackY - 22, 26, 20);
    drawVector(ctx, bx + 16, trackY - 12, bx + 52, trackY - 12, ink, "v");

    // Bottom-left synced s(t) linear graph
    const gx = 38;
    const gy = h - 22;
    const gw = Math.min(110, w * 0.3);
    const gh = Math.min(48, h * 0.22);
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);
    drawDashedLine(ctx, gx, gy, gx, gy - gh, inkMuted, 0.5, []);
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + phase * gw, gy - phase * gh);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(gx + phase * gw, gy - phase * gh, 3.2, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "s(t)", gx + gw + 6, gy - gh + 8, inkMuted);

    drawReadout(ctx, w, `v = ${v.toFixed(1)} m/s, a = 0`, inkMuted);
  },

  "kin-accel-vel": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const trackY = h * 0.38;
    const x0 = 40;
    const span = Math.max(80, w - 104);
    drawNumberPlane(ctx, w, h, inkMuted, {
      originX: x0,
      originY: trackY,
      showAxes: false,
    });

    const v0 = clamp(safeNum(siValues.v0, 4), 0, 50);
    const a = clamp(safeNum(siValues.a, 2.5), 0.2, 25);
    const phase = (t * 0.36 * clamp(Math.sqrt(a / 2.5), 0.6, 1.8)) % 1;
    const u = phase * (0.35 + 0.65 * phase);
    const bx = x0 + u * span;

    drawDashedLine(ctx, x0, trackY, x0 + span + 28, trackY, inkMuted, 0.45, []);
    ctx.fillRect(bx - 12, trackY - 22, 24, 20);

    const vLen = clamp(18 + phase * 42, 18, 62);
    drawVector(ctx, bx + 14, trackY - 12, bx + 14 + vLen, trackY - 12, ink, "v(t)");
    drawVector(ctx, bx, trackY - 30, bx + 28, trackY - 30, inkMuted, "a", 1.5);

    // Lower live linear v(t) = v0 + a*t ramp chart
    const gx = 46;
    const gy = h - 22;
    const gw = Math.max(90, w - 92);
    const gh = h * 0.3;
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);
    drawDashedLine(ctx, gx, gy, gx, gy - gh, inkMuted, 0.5, []);
    const yStart = gy - gh * clamp(v0 / (v0 + a * 6), 0.14, 0.5);
    const yEnd = gy - gh * 0.92;
    drawDashedLine(ctx, gx, yStart, gx + gw, yStart, inkMuted, 0.35);

    const px = gx + phase * gw;
    const py = yStart + (yEnd - yStart) * phase;
    drawGlowingTrail(
      ctx,
      [
        { x: gx, y: yStart },
        { x: px, y: py },
      ],
      ink,
      2.2
    );
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "v₀", gx - 18, yStart + 4, inkMuted);
    drawLabel(ctx, "t", gx + gw + 6, gy + 4, inkMuted);

    drawReadout(ctx, w, `v₀ = ${v0.toFixed(1)} m/s, a = ${a.toFixed(1)} m/s²`, inkMuted);
  },

  "kin-accel-dist": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const gx = 46;
    const gy = h * 0.62;
    const gw = Math.max(90, w - 92);
    const gh = h * 0.38;
    drawNumberPlane(ctx, w, h, inkMuted, {
      originX: gx,
      originY: gy,
      showAxes: true,
      xLabel: "t",
      yLabel: "v",
    });

    const v0 = clamp(safeNum(siValues.v0, 4), 0.5, 40);
    const a = clamp(safeNum(siValues.a, 2), 0.2, 20);
    const phase = (t * 0.34) % 1;
    const yV0 = gy - gh * 0.35;
    const yTop = gy - gh * 0.92;
    const px = gx + phase * gw;
    const py = yV0 + (yTop - yV0) * phase;

    // Bottom rectangle: v0 * t
    ctx.save();
    ctx.fillStyle = inkMuted;
    ctx.globalAlpha = 0.16;
    ctx.fillRect(gx, yV0, px - gx, gy - yV0);

    // Top triangle: 1/2 a t^2
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(gx, yV0);
    ctx.lineTo(px, yV0);
    ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawDashedLine(ctx, gx, yV0, px, yV0, inkMuted, 0.55);
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(gx, yV0);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.restore();

    drawLabel(ctx, "v₀t", gx + Math.max(8, (px - gx) * 0.42), (gy + yV0) * 0.5 + 4, inkMuted);
    if (phase > 0.28) {
      drawLabel(ctx, "½at²", gx + (px - gx) * 0.65, yV0 - (yV0 - py) * 0.35, ink);
    }

    // Bottom quadratic track synced with shaded area
    const trackY = h - 24;
    const u = phase * phase;
    const bx = gx + u * gw;
    drawDashedLine(ctx, gx, trackY, gx + gw, trackY, inkMuted, 0.45, []);
    ctx.beginPath();
    ctx.arc(bx, trackY, 6, 0, Math.PI * 2);
    ctx.fill();
    drawBracket(ctx, gx, trackY + 12, bx, trackY + 12, inkMuted, "s");

    drawReadout(ctx, w, `v₀ = ${v0.toFixed(1)}, a = ${a.toFixed(1)} m/s²`, inkMuted);
  },

  "kin-no-time": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const trackY = h * 0.56;
    const xStart = 44;
    const xEnd = w - 44;
    const span = Math.max(80, xEnd - xStart);
    drawNumberPlane(ctx, w, h, inkMuted, {
      originX: xStart,
      originY: trackY,
      showAxes: false,
    });

    const v0 = clamp(safeNum(siValues.v0, 5), 0.5, 40);
    const a = clamp(safeNum(siValues.a, 2), 0.2, 20);
    const s = clamp(safeNum(siValues.s, 14), 1, 200);
    const phase = (t * 0.38) % 1;
    const u = phase * (0.4 + 0.6 * phase);
    const bx = xStart + u * span;

    drawDashedLine(ctx, xStart - 10, trackY, xEnd + 10, trackY, inkMuted, 0.5, []);
    // Entry and exit speed gates
    for (const [gx, lbl] of [
      [xStart, "v₀"],
      [xEnd, "v"],
    ] as const) {
      drawDashedLine(ctx, gx, trackY - 56, gx, trackY + 6, ink, 0.55);
      drawLabel(ctx, lbl, gx, trackY - 62, ink, "center");
    }

    // Speed-squared strobe markers across corridor
    for (let i = 0; i <= 5; i++) {
      const fu = i / 5;
      const sx = xStart + fu * span;
      const barH = 12 + fu * 34;
      ctx.save();
      ctx.fillStyle = inkMuted;
      ctx.globalAlpha = fu <= u ? 0.35 : 0.12;
      ctx.fillRect(sx - 2, trackY - barH, 4, barH);
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(bx, trackY - 14, 7.5, 0, Math.PI * 2);
    ctx.fill();
    drawVector(ctx, bx + 10, trackY - 14, bx + 26 + u * 34, trackY - 14, ink, "v");
    drawBracket(ctx, xStart, trackY + 22, xEnd, trackY + 22, inkMuted, "s");

    drawReadout(ctx, w, `v₀ = ${v0.toFixed(1)} m/s, a = ${a.toFixed(1)}, s = ${s.toFixed(0)} m`, inkMuted);
  },

  "kin-free-fall": ({ ctx, w, h, t, siValues, cx, ink, inkMuted }) => {
    const topY = 34;
    const groundY = h * 0.84;
    const span = groundY - topY;
    drawNumberPlane(ctx, w, h, inkMuted, {
      originX: cx - Math.min(w, h) * 0.25,
      originY: groundY,
      showAxes: true,
      xLabel: "t",
      yLabel: "h",
    });

    const gVal = clamp(safeNum(siValues.g, 9.81), 1.5, 25);
    const speed = clamp(Math.sqrt(gVal / 9.81), 0.55, 1.75);
    const phase = (t * 0.52 * speed) % 1;
    const y = topY + phase * phase * (span - 12);

    drawDashedLine(ctx, 28, groundY, w - 28, groundY, inkMuted, 0.6, []);

    const trail = Array.from({ length: 12 }, (_, i) => {
      const pf = Math.max(0, phase - (11 - i) * 0.035);
      return { x: cx, y: topY + pf * pf * (span - 12) };
    });
    drawGlowingTrail(ctx, trail, ink, 2.2);

    // Equal-dt stroboscopic snapshots (1:3:5 gap progression)
    for (let i = 1; i <= 4; i++) {
      const tp = Math.max(0, phase - i * 0.16);
      ctx.save();
      ctx.globalAlpha = 0.26 - i * 0.04;
      ctx.fillStyle = inkMuted;
      ctx.beginPath();
      ctx.arc(cx, topY + tp * tp * (span - 12), 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(cx, y, 8.5, 0, Math.PI * 2);
    ctx.fill();

    if (phase > 0.88) {
      const rPulse = ((phase - 0.88) / 0.12) * 28;
      ctx.save();
      ctx.globalAlpha = 1 - (phase - 0.88) / 0.12;
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.ellipse(cx, groundY, rPulse, rPulse * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawBracket(ctx, cx - 34, topY, cx - 34, groundY, inkMuted, "h");
    drawVector(ctx, cx + 16, y, cx + 16, Math.min(groundY - 2, y + 14 + phase * 38), ink, "v");
    drawVector(ctx, cx + 52, topY + 14, cx + 52, topY + 48, inkMuted, "g", 1.5);

    drawReadout(ctx, w, `g = ${gVal.toFixed(2)} m/s²`, inkMuted);
  },

  "kin-proj-range": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const originX = 46;
    const groundY = h * 0.78;
    drawNumberPlane(ctx, w, h, inkMuted, {
      originX,
      originY: groundY,
      showAxes: true,
      xLabel: "x",
      yLabel: "y",
    });

    // siValues.alpha is in RADIANS!
    const alphaRad = clamp(safeNum(siValues.alpha, 0.5), 0.15, 1.38);
    const v0 = clamp(safeNum(siValues.v0, 20), 5, 55);
    const gVal = clamp(safeNum(siValues.g, 9.81), 2, 20);

    const maxRangePx = w - originX - 42;
    const maxHeightPx = groundY - 34;
    const rangePx = maxRangePx * clamp(Math.sin(2 * alphaRad), 0.25, 1);
    const peakH = maxHeightPx * clamp(Math.sin(alphaRad) ** 2, 0.14, 0.92);

    // Main theoretical parabola + complementary angle comparison (90 - alpha)
    const compAlpha = Math.PI * 0.5 - alphaRad;
    const compPeakH = maxHeightPx * clamp(Math.sin(compAlpha) ** 2, 0.14, 0.92);

    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.globalAlpha = 0.28;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      const px = originX + s * rangePx;
      const py = groundY - 4 * compPeakH * s * (1 - s);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.globalAlpha = 0.5;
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
    const trail = Array.from({ length: 24 }, (_, i) => {
      const s = Math.max(0, phase - (23 - i) * 0.016);
      return { x: originX + s * rangePx, y: groundY - 4 * peakH * s * (1 - s) };
    });
    drawGlowingTrail(ctx, trail, ink, 2.4);

    const bx = originX + phase * rangePx;
    const by = groundY - 4 * peakH * phase * (1 - phase);

    const visualLaunchAngle = Math.atan((4 * peakH) / Math.max(1, rangePx));
    drawAngleArc(ctx, originX, groundY, 26, -visualLaunchAngle, 0, inkMuted, "α");

    const vx = rangePx;
    const vy = -4 * peakH * (1 - 2 * phase);
    const vn = Math.hypot(vx, vy) || 1;
    drawVector(ctx, bx, by, bx + (vx / vn) * 32, by + (vy / vn) * 32, ink, "v");
    drawBracket(ctx, originX, groundY + 18, originX + rangePx, groundY + 18, inkMuted, "Z");

    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(
      ctx,
      w,
      `α = ${radToDeg(alphaRad).toFixed(0)}°, v₀ = ${v0.toFixed(1)} m/s, g = ${gVal.toFixed(1)}`,
      inkMuted
    );
  },

  "kin-proj-height": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const originX = 46;
    const groundY = h * 0.82;
    drawNumberPlane(ctx, w, h, inkMuted, {
      originX,
      originY: groundY,
      showAxes: true,
      xLabel: "x",
      yLabel: "y",
    });

    const alphaRad = clamp(safeNum(siValues.alpha, 0.6), 0.2, 1.4);
    const v0 = clamp(safeNum(siValues.v0, 20), 5, 55);
    const rangePx = (w - originX - 42) * clamp(Math.sin(2 * alphaRad), 0.28, 1);
    const peakH = (groundY - 36) * clamp(Math.sin(alphaRad) ** 2, 0.22, 0.94);
    const peakX = originX + rangePx * 0.5;
    const peakY = groundY - peakH;

    // Horizontal ceiling line at H
    drawDashedLine(ctx, originX, peakY, peakX + 36, peakY, inkMuted, 0.45);
    drawBracket(ctx, peakX + 18, groundY, peakX + 18, peakY, ink, "H");

    const phase = (t * 0.42) % 1;
    const trail = Array.from({ length: 24 }, (_, i) => {
      const s = Math.max(0, phase - (23 - i) * 0.016);
      return { x: originX + s * rangePx, y: groundY - 4 * peakH * s * (1 - s) };
    });
    drawGlowingTrail(ctx, trail, ink, 2.3);

    const bx = originX + phase * rangePx;
    const by = groundY - 4 * peakH * phase * (1 - phase);

    // Highlight vy collapsing to zero at apex
    const vyFactor = 1 - 2 * phase;
    drawVector(ctx, bx, by, bx + 26, by, inkMuted, "vₓ", 1.5);
    if (Math.abs(vyFactor) > 0.08) {
      drawVector(ctx, bx, by, bx, by - vyFactor * 32, ink, "v_y");
    } else {
      drawLabel(ctx, "v_y = 0", bx, by - 14, ink, "center");
    }

    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `α = ${radToDeg(alphaRad).toFixed(0)}°, v₀ = ${v0.toFixed(1)} m/s`, inkMuted);
  },

  "kin-circ-vel": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: true, xLabel: "x", yLabel: "y" });

    const rOuter = unit * 0.33;
    const rInner = rOuter * 0.5;
    const omega = clamp(safeNum(siValues.omega, 4), 0.5, 16);
    const ang = t * clamp(omega * 0.45, 0.8, 3.6);

    drawDashedLine(ctx, cx, cy, cx + rOuter, cy, inkMuted, 0.25);
    for (const r of [rInner, rOuter]) {
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.36;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const xOut = cx + rOuter * Math.cos(ang);
    const yOut = cy + rOuter * Math.sin(ang);
    const xIn = cx + rInner * Math.cos(ang);
    const yIn = cy + rInner * Math.sin(ang);

    // Rotating rigid radial arm
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(xOut, yOut);
    ctx.stroke();
    ctx.restore();

    const tx = -Math.sin(ang);
    const ty = Math.cos(ang);
    drawVector(ctx, xIn, yIn, xIn + tx * 20, yIn + ty * 20, inkMuted, "v/2", 1.5);
    drawVector(ctx, xOut, yOut, xOut + tx * 40, yOut + ty * 40, ink, "v = ωr");

    ctx.beginPath();
    ctx.arc(xIn, yIn, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(xOut, yOut, 7, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `ω = ${omega.toFixed(1)} rad/s, r = ${safeNum(siValues.r, 3).toFixed(1)} m`, inkMuted);
  },

  "kin-centripetal-acc": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: true });

    const r = unit * 0.31;
    const v = clamp(safeNum(siValues.v, 8), 1, 40);
    const ang = t * clamp(v / 5.5, 0.7, 2.8);
    const angNext = ang + 0.45;

    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.globalAlpha = 0.42;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const trail = Array.from({ length: 22 }, (_, i) => {
      const a = ang - (21 - i) * 0.08;
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    });
    drawGlowingTrail(ctx, trail, ink, 2.4);

    const px = cx + r * Math.cos(ang);
    const py = cy + r * Math.sin(ang);
    const p2x = cx + r * Math.cos(angNext);
    const p2y = cy + r * Math.sin(angNext);

    // Consecutive velocity vectors v(t) and v(t+dt)
    drawVector(ctx, px, py, px - Math.sin(ang) * 32, py + Math.cos(ang) * 32, inkMuted, "v₁", 1.5);
    drawVector(ctx, p2x, p2y, p2x - Math.sin(angNext) * 32, p2y + Math.cos(angNext) * 32, inkMuted, "v₂", 1.5);

    // Centripetal acceleration strictly inward
    drawVector(ctx, px, py, px - Math.cos(ang) * 34, py - Math.sin(ang) * 34, ink, "a_d");

    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `v = ${v.toFixed(1)} m/s, r = ${safeNum(siValues.r, 2).toFixed(1)} m`, inkMuted);
  },

  "kin-period-omega": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    const dialY = cy - 12;
    const r = unit * 0.27;
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: dialY, showAxes: false });

    const omega = clamp(safeNum(siValues.omega, 4), 0.5, 20);
    const cycleFrac = ((t * clamp(omega / 4, 0.4, 2.0)) % (Math.PI * 2)) / (Math.PI * 2);
    const ang = -Math.PI * 0.5 + cycleFrac * Math.PI * 2;

    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, dialY, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    drawAngleArc(ctx, cx, dialY, r * 0.82, -Math.PI * 0.5, ang, ink, "2π");
    drawVector(ctx, cx, dialY, cx + r * Math.cos(ang), dialY + r * Math.sin(ang), ink, "ω");

    // Bottom period progress bar (0 -> T)
    const barW = Math.min(220, w * 0.58);
    drawBarGauge(ctx, cx - barW * 0.5, h - 30, barW, 12, cycleFrac, ink, inkMuted, "0 → T", false);

    drawReadout(ctx, w, `ω = ${omega.toFixed(1)} rad/s, T = ${((Math.PI * 2) / omega).toFixed(2)} s`, inkMuted);
  },

  "dyn-newton2": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const lane1Y = h * 0.39;
    const lane2Y = h * 0.75;
    const startX = 46;
    const span = Math.max(80, w - 116);
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const F = clamp(safeNum(siValues.F, 30), 1, 200);
    const m = clamp(safeNum(siValues.m, 10), 0.5, 100);
    const p = (t * 0.34 * clamp(Math.sqrt(F / m / 3), 0.6, 1.8)) % 1;

    // Equal force pushes mass m (fast) vs 2m (half accel)
    const x1 = startX + p * p * span;
    const x2 = startX + 0.5 * p * p * span;

    drawDashedLine(ctx, startX, lane1Y, startX + span + 28, lane1Y, inkMuted, 0.45, []);
    drawDashedLine(ctx, startX, lane2Y, startX + span + 28, lane2Y, inkMuted, 0.45, []);

    ctx.fillRect(x1 - 11, lane1Y - 22, 22, 20);
    drawLabel(ctx, "m", x1, lane1Y - 27, ink, "center");
    drawVector(ctx, x1 + 14, lane1Y - 12, x1 + 44, lane1Y - 12, ink, "a");

    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(x2 - 16, lane2Y - 26, 32, 24);
    ctx.restore();
    drawLabel(ctx, "2m", x2, lane2Y - 31, inkMuted, "center");
    drawVector(ctx, x2 + 18, lane2Y - 14, x2 + 34, lane2Y - 14, inkMuted, "a/2", 1.6);

    drawReadout(ctx, w, `F = ${F.toFixed(1)} N, m = ${m.toFixed(1)} kg`, inkMuted);
  },

  "dyn-weight": ({ ctx, w, h, t, siValues, cx, ink, inkMuted }) => {
    const anchorY = 26;
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: anchorY, showAxes: false });

    const m = clamp(safeNum(siValues.m, 10), 0.5, 100);
    const g = clamp(safeNum(siValues.g, 9.81), 1.5, 25);
    const loadFrac = clamp((m * g) / 250, 0.2, 1);
    const springLen = h * 0.28 + loadFrac * (h * 0.22) + Math.sin(t * 3.2) * 3;
    const massY = anchorY + springLen;

    // Ceiling mount
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 28, anchorY);
    ctx.lineTo(cx + 28, anchorY);
    ctx.stroke();
    ctx.restore();

    drawSpring(ctx, cx, anchorY, cx, massY, 8, 9, ink, 1.8);
    ctx.fillRect(cx - 16, massY, 32, 26);
    drawLabel(ctx, "m", cx, massY + 17, inkMuted, "center");

    drawVector(ctx, cx, massY + 28, cx, massY + 34 + loadFrac * 26, ink, "Q = mg");
    drawBarGauge(ctx, cx + 52, anchorY + 14, 14, h * 0.56, loadFrac, ink, inkMuted, "Q");

    drawReadout(ctx, w, `m = ${m.toFixed(1)} kg, g = ${g.toFixed(2)} m/s²`, inkMuted);
  },

  "dyn-friction": ({ ctx, w, h, t, siValues, cx, ink, inkMuted }) => {
    const groundY = h * 0.68;
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: groundY, showAxes: false });

    // Hatched rough surface
    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(22, groundY);
    ctx.lineTo(w - 22, groundY);
    for (let hx = 28; hx < w - 24; hx += 12) {
      ctx.moveTo(hx, groundY);
      ctx.lineTo(hx - 6, groundY + 7);
    }
    ctx.stroke();
    ctx.restore();

    const mu = clamp(safeNum(siValues.mu, 0.25), 0.02, 1.2);
    const N = clamp(safeNum(siValues.N, 100), 10, 500);
    const slide = ((t * 0.34) % 1);
    const bx = 56 + slide * Math.max(80, w - 150);
    const bw = 38;
    const bh = 26;

    ctx.fillRect(bx, groundY - bh, bw, bh);
    drawVector(ctx, bx + bw + 4, groundY - bh * 0.5, bx + bw + 42, groundY - bh * 0.5, ink, "F");
    drawVector(ctx, bx - 4, groundY - 6, bx - 14 - mu * 36, groundY - 6, ink, "T = μN");
    drawVector(ctx, bx + bw * 0.5, groundY - bh - 4, bx + bw * 0.5, groundY - bh - 34, inkMuted, "N", 1.5);

    // Deterministic friction-heat sparks behind sliding block
    for (let i = 0; i < 4; i++) {
      const sp = ((t * 2.2 + i * 0.27) % 1);
      ctx.save();
      ctx.globalAlpha = (1 - sp) * 0.75;
      ctx.beginPath();
      ctx.arc(bx - sp * 18, groundY - 2 - Math.sin(sp * Math.PI) * 10, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawReadout(ctx, w, `μ = ${mu.toFixed(2)}, N = ${N.toFixed(0)} N`, inkMuted);
  },

  "dyn-hooke": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    const eqX = cx + 22;
    const wallX = Math.max(32, cx - unit * 0.58);
    drawNumberPlane(ctx, w, h, inkMuted, { originX: eqX, originY: cy, showAxes: true, xLabel: "x" });

    const k = clamp(safeNum(siValues.k, 200), 5, 1000);
    const xAmp = clamp(safeNum(siValues.x, 0.2), 0.04, 1);
    const dispPx = clamp(unit * 0.26, 20, 56) * Math.cos(t * 2.4);
    const mx = eqX + dispPx;

    // Wall + equilibrium ruler ticks (-x, 0, +x)
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(wallX, cy - 34);
    ctx.lineTo(wallX, cy + 34);
    ctx.stroke();
    ctx.restore();

    drawDashedLine(ctx, eqX, cy - 38, eqX, cy + 38, inkMuted, 0.5);
    drawLabel(ctx, "0", eqX, cy + 50, inkMuted, "center");

    drawSpring(ctx, wallX, cy, mx - 14, cy, 9, 11, ink, 1.8);
    ctx.fillRect(mx - 14, cy - 14, 28, 28);

    if (Math.abs(dispPx) > 6) {
      const dir = dispPx > 0 ? -1 : 1;
      drawVector(ctx, mx, cy - 26, mx + dir * Math.abs(dispPx) * 0.9, cy - 26, ink, "Fₛ");
      drawBracket(ctx, eqX, cy + 28, mx, cy + 28, inkMuted, "x");
    }

    drawReadout(ctx, w, `k = ${k.toFixed(0)} N/m, x = ${xAmp.toFixed(2)} m`, inkMuted);
  },

  "dyn-centripetal-force": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    const r = unit * 0.31;
    const m = clamp(safeNum(siValues.m, 5), 0.5, 50);
    const v = clamp(safeNum(siValues.v, 8), 1, 35);
    const ang = t * clamp(v / 5, 0.8, 2.8);
    const px = cx + r * Math.cos(ang);
    const py = cy + r * Math.sin(ang);

    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.globalAlpha = 0.38;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Taut cord whose width reflects tension F_d
    const cordWidth = clamp(1.4 + (m * v * v) / 280, 1.6, 4.2);
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = cordWidth;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.restore();

    // Dashed inertial tendency vs real inward force
    drawDashedLine(ctx, px, py, px - Math.sin(ang) * 34, py + Math.cos(ang) * 34, inkMuted, 0.55);
    drawVector(ctx, px, py, px - Math.cos(ang) * 36, py - Math.sin(ang) * 36, ink, "F_d");

    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, 8, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `m = ${m.toFixed(1)} kg, v = ${v.toFixed(1)} m/s`, inkMuted);
  },

  "dyn-gravity": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    const pulse = 0.5 + 0.5 * Math.sin(t * 1.4);
    const sep = unit * (0.24 + 0.2 * pulse);
    const x1 = cx - sep;
    const x2 = cx + sep;
    const fLen = clamp(18 + ((1 - pulse) ** 1.6) * 34, 16, 52);

    ctx.beginPath();
    ctx.arc(x1, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x2, cy, 16, 0, Math.PI * 2);
    ctx.fill();

    drawLabel(ctx, "m₁", x1, cy - 20, inkMuted, "center");
    drawLabel(ctx, "m₂", x2, cy - 23, inkMuted, "center");

    drawVector(ctx, x1 + 15, cy, x1 + 15 + fLen, cy, ink, "F_g");
    drawVector(ctx, x2 - 18, cy, x2 - 18 - fLen, cy, ink, "F_g");
    drawBracket(ctx, x1, cy + 28, x2, cy + 28, inkMuted, "r");

    drawReadout(ctx, w, `r = ${safeNum(siValues.r, 2).toFixed(1)} m (F ∝ 1/r²)`, inkMuted);
  },

  "dyn-grav-field": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    const rPlanet = unit * 0.12;
    const rInner = unit * 0.25;
    const rOuter = unit * 0.42;

    ctx.beginPath();
    ctx.arc(cx, cy, rPlanet, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "M", cx, cy + rPlanet + 14, inkMuted, "center");

    // Concentric inward gravitational field arrows (4x weaker at 2r)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + t * 0.12;
      drawVector(
        ctx,
        cx + (rInner + 18) * Math.cos(a),
        cy + (rInner + 18) * Math.sin(a),
        cx + rInner * Math.cos(a),
        cy + rInner * Math.sin(a),
        ink,
        i === 0 ? "g" : undefined,
        1.7
      );
      drawVector(
        ctx,
        cx + (rOuter + 8) * Math.cos(a + Math.PI / 8),
        cy + (rOuter + 8) * Math.sin(a + Math.PI / 8),
        cx + rOuter * Math.cos(a + Math.PI / 8),
        cy + rOuter * Math.sin(a + Math.PI / 8),
        inkMuted,
        i === 0 ? "g/4" : undefined,
        1.2
      );
    }

    drawReadout(ctx, w, `g = ${safeNum(siValues.g, 9.82).toFixed(2)} m/s²`, inkMuted);
  },

  "dyn-orbital-vel": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    const rPlanet = unit * 0.15;
    const rOrbit = unit * 0.34;
    const ang = -Math.PI * 0.5 + t * 1.15;

    // Central planet + top launch tower
    ctx.beginPath();
    ctx.arc(cx, cy, rPlanet, 0, Math.PI * 2);
    ctx.fill();

    // Dashed sub-orbital impact curve (Newton's cannonball comparison)
    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.globalAlpha = 0.45;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy - rOrbit);
    ctx.quadraticCurveTo(cx + rOrbit * 0.72, cy - rOrbit * 0.85, cx + rPlanet * 0.95, cy - rPlanet * 0.25);
    ctx.stroke();
    ctx.restore();

    const trail = Array.from({ length: 24 }, (_, i) => {
      const a = ang - (23 - i) * 0.08;
      return { x: cx + rOrbit * Math.cos(a), y: cy + rOrbit * Math.sin(a) };
    });
    drawGlowingTrail(ctx, trail, ink, 2.3);

    const sx = cx + rOrbit * Math.cos(ang);
    const sy = cy + rOrbit * Math.sin(ang);
    drawVector(ctx, sx, sy, sx - Math.sin(ang) * 34, sy + Math.cos(ang) * 34, ink, "v_I");
    ctx.beginPath();
    ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `v_I = ${safeNum(siValues.v_I, 7909).toFixed(0)} m/s`, inkMuted);
  },

  "dyn-momentum": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const lane1Y = h * 0.38;
    const lane2Y = h * 0.74;
    const x0 = 44;
    const span = Math.max(80, w - 150);
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const p1 = ((t * 0.28) % 1); // heavy & slow
    const p2 = ((t * 0.56) % 1); // light & fast

    const x1 = x0 + p1 * span;
    const x2 = x0 + p2 * span;

    drawDashedLine(ctx, x0, lane1Y, x0 + span + 24, lane1Y, inkMuted, 0.4, []);
    drawDashedLine(ctx, x0, lane2Y, x0 + span + 24, lane2Y, inkMuted, 0.4, []);

    ctx.beginPath();
    ctx.arc(x1, lane1Y - 12, 12, 0, Math.PI * 2);
    ctx.fill();
    drawVector(ctx, x1 + 14, lane1Y - 12, x1 + 32, lane1Y - 12, inkMuted, "v/2", 1.6);

    ctx.beginPath();
    ctx.arc(x2, lane2Y - 7, 7, 0, Math.PI * 2);
    ctx.fill();
    drawVector(ctx, x2 + 9, lane2Y - 7, x2 + 45, lane2Y - 7, ink, "v");

    // Equal momentum comparison bar on right
    drawBarGauge(ctx, w - 58, h * 0.25, 14, h * 0.24, 0.78, ink, inkMuted, "p₁");
    drawBarGauge(ctx, w - 34, h * 0.25, 14, h * 0.24, 0.78, ink, inkMuted, "p₂");

    drawReadout(ctx, w, `m = ${safeNum(siValues.m, 5).toFixed(1)} kg, v = ${safeNum(siValues.v, 12).toFixed(1)} m/s`, inkMuted);
  },

  "dyn-impulse": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const wallX = w * 0.52;
    const ballY = h * 0.52;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    // Rigid right wall
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(wallX, 34);
    ctx.lineTo(wallX, h - 30);
    ctx.stroke();
    ctx.restore();

    const cycle = (t * 0.6) % 1;
    const dist = Math.abs(cycle - 0.5) * 2;
    const contactStrength = Math.exp(-(((cycle - 0.5) / 0.1) ** 2));
    const bx = wallX - 11 - dist * Math.min(110, wallX - 44);
    const rx = 11 * (1 - 0.28 * contactStrength);
    const ry = 11 * (1 + 0.22 * contactStrength);

    ctx.beginPath();
    ctx.ellipse(bx, ballY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    if (contactStrength > 0.15) {
      drawVector(ctx, bx, ballY - 22, bx - contactStrength * 34, ballY - 22, ink, "F");
    }

    // Live F(t) bell-curve graph on right showing shaded area J = F*dt
    const gx = wallX + 20;
    const gw = Math.max(60, w - gx - 24);
    const gy = h - 34;
    const gh = h * 0.42;
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);
    ctx.save();
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    for (let i = 0; i <= 32; i++) {
      const s = i / 32;
      if (s > cycle) break;
      const pulse = Math.exp(-(((s - 0.5) / 0.14) ** 2));
      ctx.lineTo(gx + s * gw, gy - pulse * gh);
    }
    ctx.lineTo(gx + cycle * gw, gy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const s = i / 32;
      const pulse = Math.exp(-(((s - 0.5) / 0.14) ** 2));
      const px = gx + s * gw;
      const py = gy - pulse * gh;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
    drawLabel(ctx, "J = ∫Fdt", gx + gw * 0.5, gy + 15, inkMuted, "center");

    drawReadout(ctx, w, `F = ${safeNum(siValues.F, 15).toFixed(1)} N, Δt = ${safeNum(siValues.dt, 3).toFixed(1)} s`, inkMuted);
  },
};
