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

export const ENERGY_RIGID_RENDERERS: Record<string, SceneRenderer> = {
  "eng-work": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const groundY = h * 0.7;
    const xStart = 44;
    const span = Math.max(80, w - 130);
    drawNumberPlane(ctx, w, h, inkMuted, { originX: xStart, originY: groundY, showAxes: false });
    drawDashedLine(ctx, 24, groundY, w - 24, groundY, inkMuted, 0.5, []);

    const alphaRad = clamp(safeNum(siValues.alpha, Math.PI / 6), 0.05, 1.3);
    const F = clamp(safeNum(siValues.F, 20), 2, 100);
    const phase = (t * 0.34) % 1;
    const bx = xStart + phase * span;
    const bw = 34;
    const bh = 24;
    const ax = bx + bw;
    const ay = groundY - bh * 0.5;
    const fLen = 46;

    ctx.fillRect(bx, groundY - bh, bw, bh);

    // Angled force F and its active horizontal work component F cos(alpha)
    const fx = ax + fLen * Math.cos(alphaRad);
    const fy = ay - fLen * Math.sin(alphaRad);
    const fProjX = ax + fLen * Math.cos(alphaRad);
    drawVector(ctx, ax, ay, fx, fy, ink, "F");
    drawVector(ctx, ax, ay, fProjX, ay, ink, "F cos α", 1.7);
    drawDashedLine(ctx, fx, fy, fProjX, ay, inkMuted, 0.5);
    drawAngleArc(ctx, ax, ay, 22, -alphaRad, 0, inkMuted, "α");
    drawBracket(ctx, xStart, groundY + 18, bx + bw * 0.5, groundY + 18, inkMuted, "s");

    drawReadout(ctx, w, `F = ${F.toFixed(1)} N, α = ${radToDeg(alphaRad).toFixed(0)}°`, inkMuted);
  },

  "eng-kinetic": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const trackY = h * 0.34;
    const gx = 46;
    const gw = Math.max(90, w - 108);
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const m = clamp(safeNum(siValues.m, 4), 0.5, 40);
    const vMax = clamp(safeNum(siValues.v, 10), 1, 50);
    const phase = (t * 0.4) % 1;

    // Moving body on upper track
    drawDashedLine(ctx, gx, trackY, gx + gw, trackY, inkMuted, 0.45, []);
    const bx = gx + phase * gw;
    ctx.beginPath();
    ctx.arc(bx, trackY - 12, 8, 0, Math.PI * 2);
    ctx.fill();
    drawVector(ctx, bx + 10, trackY - 12, bx + 14 + phase * 36, trackY - 12, ink, "v");

    // Live Ek = 1/2 m v^2 quadratic parabola curve below
    const gy = h - 22;
    const gh = h * 0.36;
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);
    drawDashedLine(ctx, gx, gy, gx, gy - gh, inkMuted, 0.5, []);
    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const s = i / 32;
      const px = gx + s * gw;
      const py = gy - s * s * gh;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    const trail = Array.from({ length: 18 }, (_, i) => {
      const s = Math.max(0, phase - (17 - i) * 0.025);
      return { x: gx + s * gw, y: gy - s * s * gh };
    });
    drawGlowingTrail(ctx, trail, ink, 2.2);
    drawBarGauge(ctx, w - 42, gy - gh, 16, gh, phase * phase, ink, inkMuted, "E_k");

    drawReadout(ctx, w, `m = ${m.toFixed(1)} kg, v = ${vMax.toFixed(1)} m/s`, inkMuted);
  },

  "eng-potential-grav": ({ ctx, w, h, t, siValues, cx, ink, inkMuted }) => {
    const groundY = h * 0.84;
    const topY = 34;
    const span = groundY - topY - 24;
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx - 30, originY: groundY, showAxes: false });

    const frac = 0.5 + 0.5 * Math.sin(t * 1.4 - Math.PI * 0.5);
    const by = groundY - 24 - frac * (span - 16);
    const mx = cx - 22;

    drawDashedLine(ctx, 28, groundY, w - 80, groundY, inkMuted, 0.5, []);
    // Hoist pulley wheel
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, topY, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx, topY + 10);
    ctx.lineTo(mx, by);
    ctx.stroke();
    ctx.restore();

    ctx.fillRect(mx - 14, by, 28, 22);
    drawBracket(ctx, mx - 34, groundY, mx - 34, by + 22, inkMuted, "h");
    drawBarGauge(ctx, cx + 48, topY + 6, 18, groundY - topY - 12, frac, ink, inkMuted, "E_p");

    drawReadout(
      ctx,
      w,
      `m = ${safeNum(siValues.m, 10).toFixed(1)} kg, h = ${safeNum(siValues.h, 10).toFixed(1)} m`,
      inkMuted
    );
  },

  "eng-potential-elastic": ({ ctx, w, h, t, siValues, cy, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const k = clamp(safeNum(siValues.k, 200), 10, 800);
    const amp = Math.cos(t * 2.1);

    // Left: oscillating horizontal spring
    const wallX = 24;
    const eqLeft = w * 0.28;
    const mx = eqLeft + amp * Math.min(34, w * 0.1);
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(wallX, cy - 26);
    ctx.lineTo(wallX, cy + 26);
    ctx.stroke();
    ctx.restore();
    drawSpring(ctx, wallX, cy, mx - 10, cy, 7, 9, ink, 1.7);
    ctx.fillRect(mx - 10, cy - 10, 20, 20);

    // Right: parabolic potential well U(x) = 1/2 k x^2
    const wellCx = w * 0.72;
    const wellBase = h * 0.78;
    const wellW = Math.min(90, w * 0.24);
    const wellH = h * 0.44;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    for (let i = -20; i <= 20; i++) {
      const u = i / 20;
      const px = wellCx + u * wellW;
      const py = wellBase - u * u * wellH;
      if (i === -20) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    const bx = wellCx + amp * wellW;
    const by = wellBase - amp * amp * wellH;
    ctx.beginPath();
    ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "E_ps(x)", wellCx, wellBase + 16, inkMuted, "center");

    drawReadout(ctx, w, `k = ${k.toFixed(0)} N/m, x = ${safeNum(siValues.x, 0.2).toFixed(2)} m`, inkMuted);
  },

  "eng-power-work": ({ ctx, w, h, t, siValues, cx, ink, inkMuted }) => {
    const bottomY = h * 0.8;
    const topY = 40;
    const liftSpan = bottomY - topY - 24;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    drawDashedLine(ctx, 28, topY, w - 28, topY, inkMuted, 0.35);
    drawDashedLine(ctx, 28, bottomY, w - 28, bottomY, inkMuted, 0.45, []);

    const fastProg = (t * 0.56) % 1;
    const slowProg = (t * 0.28) % 1;
    const x1 = cx - Math.min(72, w * 0.2);
    const x2 = cx + Math.min(54, w * 0.16);
    const y1 = bottomY - 22 - fastProg * liftSpan;
    const y2 = bottomY - 22 - slowProg * liftSpan;

    drawDashedLine(ctx, x1, topY, x1, y1, ink, 0.6, []);
    ctx.fillRect(x1 - 12, y1, 24, 20);
    drawBarGauge(ctx, x1 + 22, topY + 12, 12, liftSpan - 6, 0.9, ink, inkMuted, "2P");

    drawDashedLine(ctx, x2, topY, x2, y2, inkMuted, 0.6, []);
    ctx.fillRect(x2 - 12, y2, 24, 20);
    drawBarGauge(ctx, x2 + 22, topY + 12, 12, liftSpan - 6, 0.45, inkMuted, inkMuted, "P");

    drawReadout(ctx, w, `W = ${safeNum(siValues.W, 2500).toFixed(0)} J, t = ${safeNum(siValues.t, 10).toFixed(1)} s`, inkMuted);
  },

  "eng-power-vel": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    const trackY = h * 0.66;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const F = clamp(safeNum(siValues.F, 30), 2, 200);
    const v = clamp(safeNum(siValues.v, 20), 1, 60);
    const phase = (t * 0.36 * clamp(v / 20, 0.5, 1.8)) % 1;
    const bx = 44 + phase * Math.max(80, w - 190);

    drawDashedLine(ctx, 24, trackY, w - 120, trackY, inkMuted, 0.45, []);
    ctx.beginPath();
    ctx.roundRect(bx, trackY - 22, 34, 20, 6);
    ctx.fill();
    drawVector(ctx, bx + 38, trackY - 12, bx + 68, trackY - 12, ink, "F, v");

    // Semi-circular speedometer / power dial on right
    const dialCx = w - 64;
    const dialCy = h * 0.64;
    const r = 38;
    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialCx, dialCy, r, Math.PI, 0);
    ctx.stroke();
    ctx.restore();

    const pFrac = clamp((F * v) / 1400, 0.15, 0.94) + 0.04 * Math.sin(t * 4);
    const needleAng = Math.PI + clamp(pFrac, 0.08, 0.96) * Math.PI;
    drawVector(ctx, dialCx, dialCy, dialCx + (r - 6) * Math.cos(needleAng), dialCy + (r - 6) * Math.sin(needleAng), ink, "P");

    drawReadout(ctx, w, `F = ${F.toFixed(0)} N, v = ${v.toFixed(1)} m/s`, inkMuted);
  },

  "eng-efficiency": ({ ctx, w, h, t, siValues, cy, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const eta = clamp(safeNum(siValues.eta, 0.8), 0.12, 0.96);
    const inX = 34;
    const splitX = w * 0.45;
    const outX = w - 42;
    const totalW = Math.min(54, h * 0.25);
    const usefulW = totalW * eta;
    const lossW = totalW - usefulW;

    // Input conduit W_c -> bifurcating into useful W_u and waste heat
    ctx.save();
    ctx.fillStyle = inkMuted;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(inX, cy - totalW * 0.5, splitX - inX, totalW);

    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.moveTo(splitX, cy - totalW * 0.5);
    ctx.lineTo(outX, cy - totalW * 0.5);
    ctx.lineTo(outX, cy - totalW * 0.5 + usefulW);
    ctx.lineTo(splitX, cy - totalW * 0.5 + usefulW);
    ctx.closePath();
    ctx.fill();

    // Loss stream curving down
    ctx.fillStyle = inkMuted;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.moveTo(splitX, cy - totalW * 0.5 + usefulW);
    ctx.quadraticCurveTo(splitX + 44, cy + 16, splitX + 64, h - 22);
    ctx.lineTo(splitX + 64 - lossW, h - 22);
    ctx.quadraticCurveTo(splitX + 32, cy + 20, splitX, cy + totalW * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Animated flow chevrons
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.55 + i * 0.33) % 1;
      drawVector(ctx, inX + 8 + u * (splitX - inX - 24), cy, inX + 24 + u * (splitX - inX - 24), cy, ink, undefined, 1.6);
      drawVector(ctx, splitX + 8 + u * (outX - splitX - 28), cy - totalW * 0.5 + usefulW * 0.5, splitX + 24 + u * (outX - splitX - 28), cy - totalW * 0.5 + usefulW * 0.5, ink, undefined, 1.6);
    }

    drawLabel(ctx, "W_c", inX + 18, cy - totalW * 0.5 - 8, inkMuted);
    drawLabel(ctx, `W_u (${(eta * 100).toFixed(0)}%)`, outX - 8, cy - totalW * 0.5 - 8, ink, "right");
    drawLabel(ctx, "Straty Q", splitX + 74, h - 24, inkMuted);

    drawReadout(ctx, w, `η = ${(eta * 100).toFixed(0)}%`, inkMuted);
  },

  "eng-kinetic-momentum": ({ ctx, w, h, t, siValues, cx, ink, inkMuted }) => {
    const trackY = h * 0.5;
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: trackY, showAxes: false });

    const phase = (t * 0.45) % 1;
    const xLight = cx - 14 - phase * Math.min(130, cx - 38);
    const xHeavy = cx + 18 + (phase * 0.35) * Math.min(130, w - cx - 44);

    drawDashedLine(ctx, 28, trackY, w - 28, trackY, inkMuted, 0.45, []);

    // Recoil from center: equal momentum, 3x kinetic energy on lighter mass
    ctx.beginPath();
    ctx.arc(xLight, trackY - 8, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(xHeavy, trackY - 14, 14, 0, Math.PI * 2);
    ctx.fill();

    drawVector(ctx, xLight - 10, trackY - 8, xLight - 42, trackY - 8, ink, "-p");
    drawVector(ctx, xHeavy + 16, trackY - 14, xHeavy + 48, trackY - 14, ink, "+p");

    drawBarGauge(ctx, 36, h - 54, 16, 36, 0.9, ink, inkMuted, "3E_k");
    drawBarGauge(ctx, w - 52, h - 54, 16, 36, 0.3, inkMuted, inkMuted, "E_k");

    drawReadout(ctx, w, `p = ${safeNum(siValues.p, 20).toFixed(1)} kg·m/s, m = ${safeNum(siValues.m, 2).toFixed(1)} kg`, inkMuted);
  },

  "rig-torque": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx - 36, originY: cy, showAxes: false });

    const px = cx - unit * 0.22;
    const py = cy + 12;
    const rPx = unit * 0.52;
    const endX = px + rPx;
    const endY = py;

    // Lever arm & bolt pivot
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, Math.PI * 2);
    ctx.fill();

    const alphaRad = clamp(safeNum(siValues.alpha, Math.PI / 2), 0.25, 2.5) + 0.2 * Math.sin(t * 1.5);
    const fx = endX + 46 * Math.cos(-alphaRad);
    const fy = endY + 46 * Math.sin(-alphaRad);
    drawVector(ctx, endX, endY, fx, fy, ink, "F");

    // Perpendicular lever arm projection r sin(alpha)
    drawAngleArc(ctx, endX, endY, 20, -alphaRad, 0, inkMuted, "α");
    drawAngleArc(ctx, px, py, 24, -Math.PI * 0.75, Math.PI * 0.1, ink, "M");
    drawBracket(ctx, px, py + 18, endX, py + 18, inkMuted, "r");

    drawReadout(
      ctx,
      w,
      `r = ${safeNum(siValues.r, 0.5).toFixed(2)} m, F = ${safeNum(siValues.F, 50).toFixed(0)} N`,
      inkMuted
    );
  },

  "rig-newton2-rot": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    const r = unit * 0.3;
    const eps = clamp(safeNum(siValues.eps, 4), 0.5, 16);
    const cycle = (t * 0.45) % 1;
    const angle = 0.5 * eps * (cycle * 2.2) ** 2;

    ctx.save();
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 4; i++) {
      const a = angle + (i * Math.PI) / 2;
      ctx.save();
      ctx.strokeStyle = i === 0 ? ink : inkMuted;
      ctx.lineWidth = i === 0 ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
      ctx.stroke();
      ctx.restore();
    }

    const trail = Array.from({ length: 18 }, (_, i) => {
      const ct = Math.max(0, cycle - (17 - i) * 0.015);
      const a = 0.5 * eps * (ct * 2.2) ** 2;
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    });
    drawGlowingTrail(ctx, trail, ink, 2.3);

    // Constant tangential torque arrow at top of wheel
    drawVector(ctx, cx - 22, cy - r - 10, cx + 22, cy - r - 10, ink, "M");
    drawBarGauge(ctx, w - 42, cy - r, 14, r * 2, cycle, ink, inkMuted, "ω");

    drawReadout(ctx, w, `I = ${safeNum(siValues.I, 3).toFixed(1)} kg·m², ε = ${eps.toFixed(1)} rad/s²`, inkMuted);
  },

  "rig-kinetic-rot": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx - 22, originY: cy, showAxes: false });

    const r = unit * 0.3;
    const omega = clamp(safeNum(siValues.omega, 4), 0.5, 20);
    const I = clamp(safeNum(siValues.I, 3), 0.5, 25);
    const ang = t * clamp(omega * 0.45, 0.8, 3.8);
    const ringCx = cx - 22;

    // Concentric kinetic glow rings inside flywheel
    for (const frac of [0.45, 0.72, 1]) {
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.25 + frac * 0.55;
      ctx.lineWidth = frac === 1 ? 2.8 : 1.3;
      ctx.beginPath();
      ctx.arc(ringCx, cy, r * frac, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < 6; i++) {
      const a = ang + (i * Math.PI) / 3;
      drawDashedLine(ctx, ringCx, cy, ringCx + r * Math.cos(a), cy + r * Math.sin(a), inkMuted, 0.5, []);
    }

    const eFrac = clamp((0.5 * I * omega * omega) / 120, 0.15, 0.96);
    drawBarGauge(ctx, w - 52, cy - r, 18, r * 2, eFrac, ink, inkMuted, "E_ko");

    drawReadout(ctx, w, `I = ${I.toFixed(1)} kg·m², ω = ${omega.toFixed(1)} rad/s`, inkMuted);
  },

  "rig-ang-momentum": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx - 18, originY: cy, showAxes: false });

    const center = cx - 18;
    const expand = 0.5 + 0.5 * Math.sin(t * 1.15);
    const armR = unit * (0.14 + 0.2 * expand); // arms pull in -> omega shoots up!
    const omega = clamp(0.8 + (1 - expand) * 3.4, 0.8, 4.5);
    const angle = t * omega + (1 - expand) * 1.4;

    const x1 = center + armR * Math.cos(angle);
    const y1 = cy + armR * Math.sin(angle);
    const x2 = center - armR * Math.cos(angle);
    const y2 = cy - armR * Math.sin(angle);

    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();

    for (const [mx, my] of [
      [x1, y1],
      [x2, y2],
    ] as const) {
      ctx.beginPath();
      ctx.arc(mx, my, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Constant L bar vs oscillating omega bar
    drawBarGauge(ctx, w - 66, cy - unit * 0.28, 13, unit * 0.56, 0.72, ink, inkMuted, "L");
    drawBarGauge(ctx, w - 42, cy - unit * 0.28, 13, unit * 0.56, 0.25 + (1 - expand) * 0.7, inkMuted, inkMuted, "ω");

    drawReadout(ctx, w, `L = ${safeNum(siValues.L, 12).toFixed(1)} N·m·s (zachowany)`, inkMuted);
  },

  "rig-steiner": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    const dFrac = 0.5 + 0.5 * Math.sin(t * 1.3);
    const dPx = dFrac * unit * 0.26;
    const barHalf = unit * 0.34;
    const swing = 0.18 * Math.sin(t * 2.2);
    const pivotX = cx - 22;
    const pivotY = cy - dPx;

    // Bar rotating around off-center pivot offset by distance d from CM
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(swing);
    ctx.fillStyle = inkMuted;
    ctx.globalAlpha = 0.32;
    ctx.fillRect(-10, dPx - barHalf, 20, barHalf * 2);
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2;
    ctx.strokeRect(-10, dPx - barHalf, 20, barHalf * 2);

    // CM marker inside bar
    ctx.beginPath();
    ctx.arc(0, dPx, 4.5, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "CM", 15, dPx + 4, inkMuted);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(pivotX, pivotY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    drawBracket(ctx, pivotX - 24, pivotY, pivotX - 24, pivotY + dPx, ink, "d");

    drawBarGauge(ctx, w - 52, cy - unit * 0.28, 18, unit * 0.56, 0.22 + 0.74 * dFrac * dFrac, ink, inkMuted, "I₀+md²");

    drawReadout(ctx, w, `I₀ = ${safeNum(siValues.I_0, 2).toFixed(1)}, d = ${safeNum(siValues.d, 2).toFixed(1)} m`, inkMuted);
  },

  "rig-inertia-disk": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const r = unit * 0.22;
    const leftCx = cx - unit * 0.32;
    const rightCx = cx + unit * 0.32;
    const spinFast = t * 2.6;
    const spinSlow = t * 1.4;

    // Left: solid disk (I = 1/2 m r^2)
    ctx.save();
    ctx.fillStyle = inkMuted;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(leftCx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(leftCx, cy);
    ctx.lineTo(leftCx + r * Math.cos(spinFast), cy + r * Math.sin(spinFast));
    ctx.stroke();
    ctx.restore();
    drawLabel(ctx, "Dysk (½mr²)", leftCx, cy + r + 18, ink, "center");

    // Right: hollow hoop (I = mr^2) for contrast
    ctx.save();
    ctx.strokeStyle = inkMuted;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(rightCx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rightCx, cy);
    ctx.lineTo(rightCx + r * Math.cos(spinSlow), cy + r * Math.sin(spinSlow));
    ctx.stroke();
    ctx.restore();
    drawLabel(ctx, "Obręcz (mr²)", rightCx, cy + r + 18, inkMuted, "center");

    drawReadout(ctx, w, `m = ${safeNum(siValues.m, 12).toFixed(1)} kg, r = ${safeNum(siValues.r, 0.5).toFixed(2)} m`, inkMuted);
  },

  "rig-inertia-sphere": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx, originY: cy, showAxes: false });

    const r = unit * 0.29;
    const spin = t * 1.8;

    // 3D orthographic solid sphere with rotating meridians + latitude ellipses
    ctx.save();
    ctx.fillStyle = inkMuted;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();

    drawDashedLine(ctx, cx, cy - r - 14, cx, cy + r + 14, inkMuted, 0.55);

    for (let i = 0; i < 3; i++) {
      const rx = Math.max(2, Math.abs(Math.cos(spin + (i * Math.PI) / 3)) * r);
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, r, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawLabel(ctx, "I = ⅖mr²", cx, cy + r + 24, ink, "center");
    drawReadout(ctx, w, `m = ${safeNum(siValues.m, 10).toFixed(1)} kg, r = ${safeNum(siValues.r, 0.5).toFixed(2)} m`, inkMuted);
  },

  "rig-rot-work": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { originX: cx - 18, originY: cy, showAxes: false });

    const center = cx - 18;
    const r = unit * 0.34;
    const sweep = ((t * 0.45) % 1) * Math.PI * 1.45;
    const a0 = -Math.PI * 0.85;
    const a1 = a0 + sweep;

    drawAngleArc(ctx, center, cy, r * 0.82, a0, a1, ink, "Δφ");

    const hx = center + r * Math.cos(a1);
    const hy = cy + r * Math.sin(a1);
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(center, cy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.restore();

    drawVector(ctx, hx, hy, hx - Math.sin(a1) * 32, hy + Math.cos(a1) * 32, ink, "M");
    drawBarGauge(ctx, w - 48, cy - r * 0.8, 16, r * 1.6, sweep / (Math.PI * 1.45), ink, inkMuted, "W");

    drawReadout(ctx, w, `M = ${safeNum(siValues.M, 25).toFixed(1)} N·m, Δφ = ${safeNum(siValues.dphi, 6).toFixed(1)} rad`, inkMuted);
  },

  "rig-rot-power": ({ ctx, w, h, t, siValues, cy, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const leftX = 48;
    const rightX = w - 124;
    const shaftH = 18;
    const twistPhase = t * 3.2;

    // Rotating drive shaft with traveling torsion helix lines
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(leftX, cy - shaftH * 0.5, rightX - leftX, shaftH);

    ctx.strokeStyle = inkMuted;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const sx = leftX + ((i / 6 + (t * 0.4) % (1 / 6)) * (rightX - leftX)) % (rightX - leftX);
      ctx.beginPath();
      ctx.moveTo(sx, cy - shaftH * 0.5);
      ctx.lineTo(Math.min(rightX, sx + 14), cy + shaftH * 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // Spinning flange disk on right end of shaft
    const r = 30;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(rightX + 8, cy, 12, r, 0, 0, Math.PI * 2);
    ctx.stroke();
    const spokeY = cy + r * Math.sin(twistPhase);
    const spokeX = rightX + 8 + 12 * Math.cos(twistPhase);
    ctx.beginPath();
    ctx.arc(spokeX, spokeY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const pFrac = clamp((safeNum(siValues.M, 25) * safeNum(siValues.omega, 20)) / 900, 0.2, 0.95);
    drawBarGauge(ctx, w - 52, cy - 40, 16, 80, pFrac, ink, inkMuted, "P");

    drawReadout(ctx, w, `M = ${safeNum(siValues.M, 25).toFixed(0)} N·m, ω = ${safeNum(siValues.omega, 20).toFixed(0)} rad/s`, inkMuted);
  },
};
