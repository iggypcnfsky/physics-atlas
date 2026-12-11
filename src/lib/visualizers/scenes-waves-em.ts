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

export const WAVES_EM_RENDERERS: Record<string, SceneRenderer> = {
  "wav-pendulum": ({ ctx, w, h, t, siValues, cx, unit, ink, inkMuted }) => {
    const pivotX = cx;
    const pivotY = 30;
    const len = unit * 0.62;
    drawNumberPlane(ctx, w, h, inkMuted, { originX: pivotX, originY: pivotY, showAxes: false });

    const lVal = clamp(safeNum(siValues.l, 1), 0.2, 5);
    const gVal = clamp(safeNum(siValues.g, 9.81), 2, 20);
    const omega = clamp(Math.sqrt(gVal / lVal) * 0.9, 1.1, 4.5);
    const maxTheta = 0.46;
    const theta = maxTheta * Math.cos(t * omega);

    drawDashedLine(ctx, pivotX, pivotY, pivotX, pivotY + len + 16, inkMuted, 0.45);
    const trail = Array.from({ length: 18 }, (_, i) => {
      const a = maxTheta * Math.cos((t - (17 - i) * 0.045) * omega);
      return { x: pivotX + len * Math.sin(a), y: pivotY + len * Math.cos(a) };
    });
    drawGlowingTrail(ctx, trail, ink, 2.2);

    const bx = pivotX + len * Math.sin(theta);
    const by = pivotY + len * Math.cos(theta);
    ctx.save();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.restore();

    drawAngleArc(
      ctx,
      pivotX,
      pivotY,
      len * 0.28,
      Math.min(Math.PI * 0.5, Math.PI * 0.5 - theta),
      Math.max(Math.PI * 0.5, Math.PI * 0.5 - theta),
      inkMuted,
      "θ"
    );
    drawBracket(ctx, pivotX - 24, pivotY + 6, bx - 24, by, inkMuted, "l");

    ctx.beginPath();
    ctx.arc(bx, by, 9.5, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `l = ${lVal.toFixed(2)} m, g = ${gVal.toFixed(1)} m/s²`, inkMuted);
  },

  "wav-spring-period": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const m = clamp(safeNum(siValues.m, 2), 0.2, 20);
    const k = clamp(safeNum(siValues.k, 200), 10, 800);
    const omega = clamp(Math.sqrt(k / m) * 0.28, 1.4, 5.2);
    const amp = unit * 0.24;

    // Left: vertical mass-spring oscillator
    const sx = w * 0.22;
    const topY = 26;
    const massY = cy + amp * Math.cos(t * omega);
    drawDashedLine(ctx, sx - 20, topY, sx + 20, topY, ink, 0.85, []);
    drawSpring(ctx, sx, topY, sx, massY - 12, 8, 8, ink, 1.7);
    ctx.fillRect(sx - 12, massY - 12, 24, 24);

    // Horizontal trace connection to scrolling strip-chart y(t)
    const chartLeft = w * 0.36;
    const chartW = Math.max(80, w - chartLeft - 24);
    drawDashedLine(ctx, sx + 14, massY, chartLeft, massY, inkMuted, 0.5);
    const pts = Array.from({ length: 48 }, (_, i) => {
      const u = i / 47;
      return {
        x: chartLeft + u * chartW,
        y: cy + amp * Math.cos((t - u * 3.2) * omega),
      };
    });
    drawGlowingTrail(ctx, pts, ink, 2.2);
    drawBracket(ctx, chartLeft + 16, cy - amp - 14, chartLeft + 16 + chartW * 0.4, cy - amp - 14, inkMuted, "T");

    drawReadout(ctx, w, `m = ${m.toFixed(1)} kg, k = ${k.toFixed(0)} N/m`, inkMuted);
  },

  "wav-speed": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    const waveLeft = 30;
    const waveSpan = Math.max(90, w - 60);
    drawNumberPlane(ctx, w, h, inkMuted, { originX: waveLeft, originY: cy, showAxes: true, xLabel: "x", yLabel: "y" });

    const lambda = clamp(safeNum(siValues.lambda, 0.85), 0.2, 6);
    const f = clamp(safeNum(siValues.f, 400), 10, 2000);
    const amp = unit * 0.22;
    const cycles = clamp(2.6 / Math.sqrt(lambda), 1.6, 3.8);
    const k = (Math.PI * 2 * cycles) / waveSpan;
    const wSpeed = clamp(Math.log10(f) * 1.4, 1.5, 4.5);

    const pts = Array.from({ length: 64 }, (_, i) => {
      const px = waveLeft + (i / 63) * waveSpan;
      return { x: px, y: cy - amp * Math.sin(k * (px - waveLeft) - t * wSpeed) };
    });
    drawGlowingTrail(ctx, pts, ink, 2.4);

    // Highlighted crest-to-crest wavelength caliper lambda
    const crest1 = waveLeft + ((t * wSpeed + Math.PI * 0.5) % (Math.PI * 2)) / k;
    const crest2 = crest1 + (Math.PI * 2) / k;
    if (crest2 < waveLeft + waveSpan) {
      drawBracket(ctx, crest1, cy - amp - 12, crest2, cy - amp - 12, ink, "λ");
    }
    drawVector(ctx, w * 0.5 - 24, cy + amp + 22, w * 0.5 + 24, cy + amp + 22, inkMuted, "v = λf", 1.7);

    drawReadout(ctx, w, `λ = ${lambda.toFixed(2)} m, f = ${f.toFixed(0)} Hz`, inkMuted);
  },

  "wav-omega-freq": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const f = clamp(safeNum(siValues.f, 10), 0.5, 100);
    const omegaVisual = clamp(Math.log10(f + 1) * 2.2, 1.6, 4.8);
    const phase = t * omegaVisual;
    const r = unit * 0.24;
    const circleCx = w * 0.24;

    // Left: 3Blue1Brown rotating phasor circle
    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(circleCx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const px = circleCx + r * Math.cos(phase);
    const py = cy - r * Math.sin(phase);
    drawVector(ctx, circleCx, cy, px, py, ink, "ω");

    // Horizontal dashed projection onto live sine wave on the right
    const waveStart = w * 0.46;
    const waveW = Math.max(70, w - waveStart - 22);
    drawDashedLine(ctx, px, py, waveStart, py, inkMuted, 0.6);

    const pts = Array.from({ length: 48 }, (_, i) => {
      const u = i / 47;
      return { x: waveStart + u * waveW, y: cy - r * Math.sin(phase - u * Math.PI * 3) };
    });
    drawGlowingTrail(ctx, pts, ink, 2.3);
    ctx.beginPath();
    ctx.arc(waveStart, py, 4.5, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `f = ${f.toFixed(1)} Hz, ω = 2πf`, inkMuted);
  },

  "wav-shm-vmax": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    const ampPx = clamp(unit * 0.36, 40, w * 0.34);
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: true, xLabel: "x" });

    const omega = clamp(safeNum(siValues.omega, 15), 1, 50);
    const theta = t * clamp(omega / 6, 1.2, 3.8);
    const bx = cx + ampPx * Math.cos(theta);
    const vNorm = -Math.sin(theta);

    // Amplitude end stops -A and +A
    drawDashedLine(ctx, cx - ampPx, cy - 34, cx - ampPx, cy + 34, inkMuted, 0.5);
    drawDashedLine(ctx, cx + ampPx, cy - 34, cx + ampPx, cy + 34, inkMuted, 0.5);
    drawLabel(ctx, "-A", cx - ampPx, cy + 48, inkMuted, "center");
    drawLabel(ctx, "+A", cx + ampPx, cy + 48, inkMuted, "center");

    ctx.beginPath();
    ctx.arc(bx, cy, 9, 0, Math.PI * 2);
    ctx.fill();

    // Velocity vector peaks right at equilibrium x = 0 and vanishes at endpoints
    if (Math.abs(vNorm) > 0.08) {
      drawVector(ctx, bx, cy - 20, bx + vNorm * 46, cy - 20, ink, Math.abs(vNorm) > 0.85 ? "v_max" : "v");
    }

    drawReadout(ctx, w, `ω = ${omega.toFixed(1)} rad/s, A = ${safeNum(siValues.A, 0.2).toFixed(2)} m`, inkMuted);
  },

  "wav-sound-level": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const L = clamp(safeNum(siValues.L, 70), 10, 140);
    const sx = w * 0.22;

    // Speaker cone
    ctx.beginPath();
    ctx.moveTo(sx - 18, cy - 10);
    ctx.lineTo(sx, cy - 22);
    ctx.lineTo(sx, cy + 22);
    ctx.lineTo(sx - 18, cy + 10);
    ctx.closePath();
    ctx.fill();

    // Concentric expanding acoustic pressure rings
    for (let i = 0; i < 4; i++) {
      const phase = (t * 0.85 + i * 0.25) % 1;
      const r = 12 + phase * unit * 0.55;
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.globalAlpha = (1 - phase) * 0.85;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx + 4, cy, r, -Math.PI * 0.32, Math.PI * 0.32);
      ctx.stroke();
      ctx.restore();
    }

    // Logarithmic dB level bar gauge
    drawBarGauge(ctx, w - 52, cy - unit * 0.3, 18, unit * 0.6, L / 130, ink, inkMuted, "L [dB]");
    drawReadout(ctx, w, `L = ${L.toFixed(0)} dB`, inkMuted);
  },

  "opt-snell": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillRect(0, cy, w, h - cy);
    ctx.restore();
    drawDashedLine(ctx, 20, cy, w - 20, cy, ink, 0.85, []);
    drawDashedLine(ctx, cx, 18, cx, h - 18, inkMuted, 0.55);

    const n1 = clamp(safeNum(siValues.n_1, 1), 1, 2.5);
    const n2 = clamp(safeNum(siValues.n_2, 1.5), 1, 2.5);
    const baseAlpha = clamp(safeNum(siValues.alpha, 0.5), 0.15, 1.35);
    const alpha = clamp(baseAlpha + 0.18 * Math.sin(t * 1.1), 0.12, 1.4);
    const sinBeta = (n1 / n2) * Math.sin(alpha);
    const rayLen = unit * 0.44;

    drawVector(ctx, cx - rayLen * Math.sin(alpha), cy - rayLen * Math.cos(alpha), cx, cy, ink, "n₁");
    drawAngleArc(ctx, cx, cy, 26, -Math.PI * 0.5 - alpha, -Math.PI * 0.5, inkMuted, "α");

    if (Math.abs(sinBeta) < 1) {
      const beta = Math.asin(sinBeta);
      drawVector(ctx, cx, cy, cx + rayLen * Math.sin(beta), cy + rayLen * Math.cos(beta), ink, "n₂");
      drawAngleArc(ctx, cx, cy, 30, Math.PI * 0.5 - beta, Math.PI * 0.5, inkMuted, "β");
    } else {
      drawVector(ctx, cx, cy, cx + rayLen * Math.sin(alpha), cy - rayLen * Math.cos(alpha), ink, "odbicie");
    }

    drawReadout(ctx, w, `n₁ = ${n1.toFixed(2)}, n₂ = ${n2.toFixed(2)}, α = ${radToDeg(alpha).toFixed(0)}°`, inkMuted);
  },

  "opt-lens": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: true, xLabel: "x" });

    const lensH = unit * 0.62;
    const fPx = clamp(unit * 0.27, 34, 68);
    ctx.save();
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - lensH * 0.5);
    ctx.quadraticCurveTo(cx + 16, cy, cx, cy + lensH * 0.5);
    ctx.quadraticCurveTo(cx - 16, cy, cx, cy - lensH * 0.5);
    ctx.stroke();
    ctx.restore();

    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + s * fPx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
      drawLabel(ctx, "F", cx + s * fPx, cy + 15, inkMuted, "center");
    }

    const objDist = clamp(fPx * (1.7 + 0.4 * Math.sin(t * 1.1)), fPx * 1.24, w * 0.42);
    const imgDist = 1 / (1 / fPx - 1 / objDist);
    const objX = cx - objDist;
    const imgX = cx + imgDist;
    const objH = unit * 0.21;
    const imgH = -objH * (imgDist / objDist);

    drawVector(ctx, objX, cy, objX, cy - objH, ink);
    drawVector(ctx, imgX, cy, imgX, cy - imgH, ink);

    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(objX, cy - objH);
    ctx.lineTo(cx, cy - objH);
    ctx.lineTo(imgX, cy - imgH);
    ctx.moveTo(objX, cy - objH);
    ctx.lineTo(imgX, cy - imgH);
    ctx.stroke();
    ctx.restore();

    drawBracket(ctx, objX, cy + 28, cx, cy + 28, inkMuted, "x");
    drawBracket(ctx, cx, cy + 28, imgX, cy + 28, inkMuted, "y");

    drawReadout(ctx, w, `f = ${safeNum(siValues.f, 0.2).toFixed(2)} m`, inkMuted);
  },

  "opt-magnification": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: true });

    // Similar triangles proof through optical center O: p = y/x = h'/h
    const xDist = clamp(unit * (0.35 + 0.12 * Math.sin(t * 1.2)), 44, w * 0.36);
    const mag = clamp(safeNum(siValues.p, 0.5) + 0.45 + 0.3 * Math.sin(t * 1.2), 0.5, 1.8);
    const yDist = clamp(xDist * mag, 34, w * 0.4);
    const objH = unit * 0.2;
    const imgH = objH * (yDist / xDist);

    ctx.save();
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.moveTo(cx - xDist, cy);
    ctx.lineTo(cx - xDist, cy - objH);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + yDist, cy + imgH);
    ctx.lineTo(cx + yDist, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawDashedLine(ctx, cx - xDist, cy - objH, cx + yDist, cy + imgH, ink, 0.75, []);
    drawVector(ctx, cx - xDist, cy, cx - xDist, cy - objH, ink, "h");
    drawVector(ctx, cx + yDist, cy, cx + yDist, cy + imgH, ink, "h'");
    drawAngleArc(ctx, cx, cy, 22, -Math.atan(objH / xDist), 0, inkMuted);
    drawAngleArc(ctx, cx, cy, 22, Math.PI, Math.PI - Math.atan(objH / xDist), inkMuted, undefined, true);

    drawReadout(ctx, w, `p = y / x = ${(yDist / xDist).toFixed(2)}×`, inkMuted);
  },

  "opt-photon": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const plateX = w * 0.76;
    const cycle = (t * 0.55) % 1;
    const packetCx = 36 + Math.min(1, cycle * 1.3) * (plateX - 42);
    const sigma = unit * 0.16;
    const fNorm = clamp(safeNum(siValues.f, 5e14) / 5e14, 0.5, 2.2);

    // Metal target plate
    ctx.fillRect(plateX, cy - unit * 0.34, 12, unit * 0.68);

    // Flying localized Gaussian wavepacket photon before impact
    if (cycle < 0.77) {
      const pts = Array.from({ length: 44 }, (_, i) => {
        const px = packetCx - sigma * 2 + (i / 43) * sigma * 4;
        const env = Math.exp(-(((px - packetCx) / sigma) ** 2));
        const py = cy - env * unit * 0.18 * Math.sin((px - packetCx) * 0.32 * fNorm);
        return { x: px, y: py };
      });
      drawGlowingTrail(ctx, pts, ink, 2.2);
      drawLabel(ctx, "E = hf", packetCx, cy - unit * 0.25, ink, "center");
    } else {
      // Ejected photoelectron flying off after hit
      const ep = (cycle - 0.77) / 0.23;
      const ex = plateX - ep * 62;
      const ey = cy - ep * 42;
      ctx.beginPath();
      ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
      ctx.fill();
      drawLabel(ctx, "e⁻", ex - 12, ey - 8, ink);
    }

    drawReadout(ctx, w, `f = ${(safeNum(siValues.f, 5e14) / 1e14).toFixed(1)}×10¹⁴ Hz`, inkMuted);
  },

  "em-coulomb": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    const sep = unit * (0.28 + 0.08 * Math.sin(t * 1.5));
    const x1 = cx - sep;
    const x2 = cx + sep;

    for (const s of [-1, 1]) {
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.moveTo(x1, cy);
      ctx.quadraticCurveTo(cx, cy + s * unit * 0.34, x2, cy);
      ctx.stroke();
      ctx.restore();
    }

    const fLen = clamp(22 * ((unit * 0.28) / sep) ** 1.4, 15, 44);
    drawVector(ctx, x1 - 12, cy, x1 - 12 - fLen, cy, ink, "F_e");
    drawVector(ctx, x2 + 12, cy, x2 + 12 + fLen, cy, ink, "F_e");

    for (const [qx, lbl] of [
      [x1, "+q₁"],
      [x2, "+q₂"],
    ] as const) {
      ctx.beginPath();
      ctx.arc(qx, cy, 9.5, 0, Math.PI * 2);
      ctx.fill();
      drawLabel(ctx, lbl, qx, cy - 16, inkMuted, "center");
    }
    drawBracket(ctx, x1, cy + 28, x2, cy + 28, inkMuted, "r");

    drawReadout(ctx, w, `r = ${safeNum(siValues.r, 0.1).toFixed(2)} m`, inkMuted);
  },

  "em-e-field": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "+Q", cx, cy - 18, ink, "center");

    // Radial electric field lattice decaying 1/r^2
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r1 = unit * 0.17;
      const r2 = unit * 0.33;
      drawVector(ctx, cx + r1 * Math.cos(a), cy + r1 * Math.sin(a), cx + (r1 + 22) * Math.cos(a), cy + (r1 + 22) * Math.sin(a), ink, i === 0 ? "E" : undefined, 1.6);
      drawVector(ctx, cx + r2 * Math.cos(a), cy + r2 * Math.sin(a), cx + (r2 + 10) * Math.cos(a), cy + (r2 + 10) * Math.sin(a), inkMuted, undefined, 1.2);
    }

    // Accelerating test charge +q along horizontal ray
    const p = (t * 0.55) % 1;
    const tx = cx + unit * (0.14 + p * p * 0.36);
    ctx.beginPath();
    ctx.arc(tx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "+q", tx, cy + 16, ink, "center");

    drawReadout(ctx, w, `E = ${safeNum(siValues.E, 5000).toFixed(0)} N/C`, inkMuted);
  },

  "em-voltage-work": ({ ctx, w, h, t, siValues, cy, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const left = 46;
    const right = w - 92;
    const span = Math.max(80, right - left);

    // Parallel equipotential planes V1..V4
    for (let i = 0; i <= 4; i++) {
      const lx = left + (i / 4) * span;
      drawDashedLine(ctx, lx, 34, lx, h - 32, inkMuted, 0.55);
      drawLabel(ctx, `${4 - i}V`, lx, h - 16, inkMuted, "center");
    }

    const p = (t * 0.42) % 1;
    const qx = left + p * span;
    drawGlowingTrail(ctx, [{ x: left, y: cy }, { x: qx, y: cy }], ink, 2.2);
    ctx.beginPath();
    ctx.arc(qx, cy, 7.5, 0, Math.PI * 2);
    ctx.fill();
    drawVector(ctx, qx + 10, cy, qx + 40, cy, ink, "W");
    drawBarGauge(ctx, w - 48, 38, 16, h - 76, p, ink, inkMuted, "W=qU");

    drawReadout(ctx, w, `U = ${safeNum(siValues.U, 12).toFixed(1)} V, q = ${safeNum(siValues.q, 2).toFixed(1)} C`, inkMuted);
  },

  "em-ohm": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const loopW = unit * 0.72;
    const loopH = unit * 0.5;
    const x0 = 38;
    const y0 = cy - loopH * 0.5;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, y0, loopW, loopH);
    ctx.restore();
    ctx.fillRect(x0 + loopW * 0.5 - 20, y0 - 7, 40, 14);
    drawLabel(ctx, "R", x0 + loopW * 0.5, y0 - 12, inkMuted, "center");

    const U = clamp(safeNum(siValues.U, 12), 1, 60);
    const R = clamp(safeNum(siValues.R, 6), 0.5, 40);
    const speed = clamp((U / R) * 0.16, 0.12, 1.1);
    const perim = 2 * (loopW + loopH);
    for (let i = 0; i < 8; i++) {
      const d = ((t * speed + i / 8) % 1) * perim;
      let px = x0;
      let py = y0;
      if (d < loopW) {
        px = x0 + d;
      } else if (d < loopW + loopH) {
        px = x0 + loopW;
        py = y0 + (d - loopW);
      } else if (d < 2 * loopW + loopH) {
        px = x0 + loopW - (d - loopW - loopH);
        py = y0 + loopH;
      } else {
        py = y0 + loopH - (d - 2 * loopW - loopH);
      }
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Live linear I(U) Ohm characteristic plot on right
    const gx = x0 + loopW + 34;
    const gw = Math.max(54, w - gx - 22);
    const gy = h - 30;
    const gh = h * 0.44;
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);
    drawDashedLine(ctx, gx, gy, gx, gy - gh, inkMuted, 0.5, []);
    const slope = clamp(1 / (R * 0.18), 0.25, 1);
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + gw, gy - gh * slope);
    ctx.stroke();
    ctx.restore();
    const uFrac = clamp(U / 30, 0.15, 0.95);
    ctx.beginPath();
    ctx.arc(gx + uFrac * gw, gy - uFrac * gh * slope, 4.5, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "I(U)", gx + 6, gy - gh + 8, inkMuted);

    drawReadout(ctx, w, `U = ${U.toFixed(1)} V, R = ${R.toFixed(1)} Ω`, inkMuted);
  },

  "em-resistance-wire": ({ ctx, w, h, t, siValues, cy, unit, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const left = 40;
    const right = w - 40;
    const wireH = unit * 0.28;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeRect(left, cy - wireH * 0.5, right - left, wireH);
    ctx.restore();

    // Fixed positive lattice ions inside cylindrical wire
    for (let ix = 1; ix <= 5; ix++) {
      for (const iy of [-0.25, 0.25]) {
        const ax = left + (ix / 6) * (right - left);
        const ay = cy + iy * wireH;
        ctx.save();
        ctx.strokeStyle = inkMuted;
        ctx.beginPath();
        ctx.arc(ax, ay, 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Zig-zag scattering electrons drifting through lattice
    for (let i = 0; i < 6; i++) {
      const u = (t * 0.34 + i * 0.17) % 1;
      const ex = left + 10 + u * (right - left - 20);
      const ey = cy + Math.sin(u * 22 + i * 2) * (wireH * 0.3);
      ctx.beginPath();
      ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    drawBracket(ctx, left, cy + wireH * 0.5 + 18, right, cy + wireH * 0.5 + 18, inkMuted, "l");
    drawLabel(ctx, "S", left - 16, cy + 4, inkMuted);

    drawReadout(ctx, w, `l = ${safeNum(siValues.l, 10).toFixed(1)} m, R = ${safeNum(siValues.R, 0.085).toFixed(3)} Ω`, inkMuted);
  },

  "em-power-ui": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const U = clamp(safeNum(siValues.U, 12), 1, 60);
    const I = clamp(safeNum(siValues.I, 2), 0.2, 20);
    const glow = clamp((U * I) / 48, 0.25, 1);

    // Light bulb & pulsing radial light rays scaling with electric power P = U*I
    const bulbR = unit * 0.2;
    ctx.save();
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.08 + glow * 0.22;
    ctx.beginPath();
    ctx.arc(cx, cy - 8, bulbR * (1.2 + glow * 0.5 + 0.12 * Math.sin(t * 4)), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy - 8, bulbR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(cx - 10, cy + bulbR - 10, 20, 14);

    for (let i = 0; i < 8; i++) {
      const a = -Math.PI + (i / 7) * Math.PI;
      const r1 = bulbR + 8;
      const r2 = r1 + 10 + glow * 16 + 3 * Math.sin(t * 5 + i);
      drawDashedLine(ctx, cx + r1 * Math.cos(a), cy - 8 + r1 * Math.sin(a), cx + r2 * Math.cos(a), cy - 8 + r2 * Math.sin(a), ink, 0.75, []);
    }

    drawReadout(ctx, w, `U = ${U.toFixed(1)} V, I = ${I.toFixed(1)} A → P = ${(U * I).toFixed(0)} W`, inkMuted);
  },

  "em-power-i2r": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const I = clamp(safeNum(siValues.I, 2), 0.5, 20);
    const R = clamp(safeNum(siValues.R, 6), 1, 50);
    const heatFactor = clamp((I * I * R) / 60, 0.25, 1.2);

    // Coiled nichrome heating resistor
    const x1 = cx - unit * 0.34;
    const x2 = cx + unit * 0.34;
    const baseY = cy + 22;
    drawSpring(ctx, x1, baseY, x2, baseY, 10, 10, ink, 2.2);

    // Rising wavy Joule-Lenz thermal plumes growing quadratically with I^2 R
    for (let i = -2; i <= 2; i++) {
      const px = cx + i * (unit * 0.12);
      const pts = Array.from({ length: 14 }, (_, k) => {
        const u = k / 13;
        return {
          x: px + Math.sin(u * 9 - t * 4 + i) * 5,
          y: baseY - 14 - u * unit * 0.32 * heatFactor,
        };
      });
      drawGlowingTrail(ctx, pts, inkMuted, 1.5);
    }

    drawReadout(ctx, w, `I = ${I.toFixed(1)} A, R = ${R.toFixed(1)} Ω → P = ${(I * I * R).toFixed(0)} W`, inkMuted);
  },

  "em-capacitance": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const p1x = cx - unit * 0.28;
    const p2x = cx + unit * 0.28;
    const plateH = unit * 0.6;
    const top = cy - plateH * 0.5;

    ctx.fillRect(p1x - 5, top, 7, plateH);
    ctx.fillRect(p2x - 2, top, 7, plateH);

    // Accumulating + and - charge pairs & E-field lines
    const chargeCount = Math.max(1, Math.round(1 + 4 * (0.5 + 0.5 * Math.sin(t * 1.4))));
    for (let i = 0; i < chargeCount; i++) {
      const y = top + 14 + (i / 4) * (plateH - 28);
      drawVector(ctx, p1x + 12, y, p2x - 12, y, inkMuted, i === 0 ? "E" : undefined, 1.4);
      drawLabel(ctx, "+", p1x - 14, y + 4, ink, "center", false);
      drawLabel(ctx, "−", p2x + 14, y + 4, ink, "center", false);
    }

    drawReadout(ctx, w, `C = ${(safeNum(siValues.C, 0.0005) * 1000).toFixed(2)} mF, U = ${safeNum(siValues.U, 12).toFixed(1)} V`, inkMuted);
  },

  "em-cap-energy": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const cycle = (t * 0.42) % 1;
    const charging = cycle < 0.82;
    const frac = charging ? cycle / 0.82 : 0;

    // Left: capacitor plates flashing on discharge pulse
    const lx = w * 0.23;
    const ph = unit * 0.48;
    ctx.fillRect(lx - 18, cy - ph * 0.5, 6, ph);
    ctx.fillRect(lx + 12, cy - ph * 0.5, 6, ph);
    if (!charging) {
      ctx.beginPath();
      ctx.arc(lx, cy, ((cycle - 0.82) / 0.18) * 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Right: triangular U(q) area chart shading E_C = 1/2 C U^2
    const gx = w * 0.46;
    const gy = h - 30;
    const gw = Math.max(70, w - gx - 26);
    const gh = h * 0.48;
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);
    drawDashedLine(ctx, gx, gy, gx, gy - gh, inkMuted, 0.5, []);

    const px = gx + frac * gw;
    const py = gy - frac * gh;
    ctx.save();
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(px, gy);
    ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    drawLabel(ctx, "½CU²", gx + gw * 0.55, gy - gh * 0.3, inkMuted, "center");

    drawReadout(ctx, w, `U = ${safeNum(siValues.U, 12).toFixed(1)} V`, inkMuted);
  },

  "em-lorentz": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    // Uniform B-field crosses (into page)
    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.globalAlpha = 0.36;
    ctx.lineWidth = 1.1;
    const step = Math.max(36, Math.round(unit / 5));
    for (let gx = cx - step * 2; gx <= cx + step * 2; gx += step) {
      for (let gy = cy - step; gy <= cy + step; gy += step) {
        ctx.beginPath();
        ctx.arc(gx, gy, 4.5, 0, Math.PI * 2);
        ctx.moveTo(gx - 2.5, gy - 2.5);
        ctx.lineTo(gx + 2.5, gy + 2.5);
        ctx.moveTo(gx + 2.5, gy - 2.5);
        ctx.lineTo(gx - 2.5, gy + 2.5);
        ctx.stroke();
      }
    }
    ctx.restore();

    const r = unit * 0.27;
    const ang = t * 1.55;
    const trail = Array.from({ length: 24 }, (_, i) => {
      const a = ang - (23 - i) * 0.08;
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    });
    drawGlowingTrail(ctx, trail, ink, 2.4);

    const qx = cx + r * Math.cos(ang);
    const qy = cy + r * Math.sin(ang);
    drawVector(ctx, qx, qy, qx - Math.cos(ang) * 30, qy - Math.sin(ang) * 30, ink, "F_L");
    drawVector(ctx, qx, qy, qx - Math.sin(ang) * 30, qy + Math.cos(ang) * 30, inkMuted, "v", 1.6);
    ctx.beginPath();
    ctx.arc(qx, qy, 7, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `B = ${safeNum(siValues.B, 0.5).toFixed(2)} T, v = ${safeNum(siValues.v, 100).toFixed(0)} m/s`, inkMuted);
  },

  "em-ampere": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    const left = 40;
    const right = w - 40;
    const railGap = unit * 0.44;
    const topRail = cy - railGap * 0.5;
    const botRail = cy + railGap * 0.5;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    // Parallel rails + sliding conductive rod carrying current I
    ctx.save();
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(left, topRail);
    ctx.lineTo(right, topRail);
    ctx.moveTo(left, botRail);
    ctx.lineTo(right, botRail);
    ctx.stroke();
    ctx.restore();

    const p = (t * 0.36) % 1;
    const rodX = left + 26 + p * Math.max(60, right - left - 76);
    ctx.fillRect(rodX - 4, topRail - 4, 8, railGap + 8);
    drawVector(ctx, rodX, topRail + 12, rodX, botRail - 12, inkMuted, "I", 1.6);
    drawVector(ctx, rodX + 8, cy, rodX + 46, cy, ink, "F_B");
    drawBracket(ctx, rodX - 18, topRail, rodX - 18, botRail, inkMuted, "l");

    drawReadout(ctx, w, `B = ${safeNum(siValues.B, 0.5).toFixed(2)} T, I = ${safeNum(siValues.I, 3).toFixed(1)} A`, inkMuted);
  },

  "em-flux": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx - 18, originY: cy, showAxes: false });

    // Parallel magnetic field lines B across tilting rectangular coil S
    for (const off of [-28, 0, 28]) {
      drawVector(ctx, 28, cy + off, w - 76, cy + off, inkMuted, off === -28 ? "B" : undefined, 1.4);
    }

    const baseAlpha = clamp(safeNum(siValues.alpha, Math.PI / 6), 0, Math.PI * 0.5);
    const tilt = baseAlpha + 0.45 * Math.sin(t * 1.4);
    const loopCx = cx - 16;
    const halfH = unit * 0.28;
    const projX = Math.sin(tilt) * halfH * 0.7;
    const projY = Math.cos(tilt) * halfH;

    // Tilting coil loop + normal vector n
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(loopCx - projX, cy - projY);
    ctx.lineTo(loopCx + projX, cy + projY);
    ctx.stroke();
    ctx.restore();

    const nx = Math.cos(tilt);
    const ny = -Math.sin(tilt);
    drawVector(ctx, loopCx, cy, loopCx + nx * 36, cy + ny * 36, ink, "n");
    drawAngleArc(ctx, loopCx, cy, 22, -Math.abs(tilt), 0, inkMuted, "α");

    drawBarGauge(ctx, w - 48, cy - unit * 0.28, 16, unit * 0.56, Math.abs(Math.cos(tilt)), ink, inkMuted, "Φ_B");
    drawReadout(ctx, w, `B = ${safeNum(siValues.B, 0.5).toFixed(2)} T, α = ${radToDeg(tilt).toFixed(0)}°`, inkMuted);
  },
};
