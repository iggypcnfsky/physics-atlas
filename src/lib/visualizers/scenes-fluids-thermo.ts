import {
  clamp,
  drawBarGauge,
  drawBracket,
  drawDashedLine,
  drawGlowingTrail,
  drawLabel,
  drawNumberPlane,
  drawReadout,
  drawVector,
  safeNum,
  type SceneRenderer,
} from "./primitives";

export const FLUIDS_THERMO_RENDERERS: Record<string, SceneRenderer> = {
  "flu-density": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const rho = clamp(safeNum(siValues.rho, 1000), 100, 14000);
    const tilt = clamp(0.18 + Math.log10(rho / 500) * 0.12, 0.08, 0.34) + 0.03 * Math.sin(t * 2);
    const beamR = unit * 0.44;
    const pivotY = cy + 16;

    // Fulcrum triangle
    ctx.beginPath();
    ctx.moveTo(cx, pivotY);
    ctx.lineTo(cx - 12, pivotY + 24);
    ctx.lineTo(cx + 12, pivotY + 24);
    ctx.closePath();
    ctx.fill();

    const lx = cx - beamR * Math.cos(tilt);
    const ly = pivotY - beamR * Math.sin(tilt);
    const rx = cx + beamR * Math.cos(tilt);
    const ry = pivotY + beamR * Math.sin(tilt);

    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(rx, ry);
    ctx.stroke();
    ctx.restore();

    // Equal-volume cubes V with sparse vs dense internal particle lattice
    const box = 32;
    for (const [bx, by, gridN, lbl] of [
      [lx, ly - box - 4, 2, "ρ₁"],
      [rx, ry - box - 4, 4, "ρ₂"],
    ] as const) {
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(bx - box * 0.5, by, box, box);
      for (let ix = 0; ix < gridN; ix++) {
        for (let iy = 0; iy < gridN; iy++) {
          ctx.beginPath();
          ctx.arc(
            bx - box * 0.5 + ((ix + 0.5) / gridN) * box,
            by + ((iy + 0.5) / gridN) * box,
            2.2,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
      ctx.restore();
      drawLabel(ctx, lbl, bx, by - 7, inkMuted, "center");
    }

    drawReadout(ctx, w, `ρ = ${rho.toFixed(0)} kg/m³`, inkMuted);
  },

  "flu-pressure": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const pressPulse = 0.5 + 0.5 * Math.sin(t * 1.9);
    const surfY = cy + 20;
    const leftCx = cx - unit * 0.34;
    const rightCx = cx + unit * 0.34;

    // Equal force F pressing wide pad S1 (shallow dent) vs sharp tip S2 (deep dent)
    for (const [px, padW, dent, lbl] of [
      [leftCx, 54, 4 + pressPulse * 4, "S₁ (małe p)"],
      [rightCx, 10, 14 + pressPulse * 14, "S₂ (duże p)"],
    ] as const) {
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(px - 44, surfY);
      ctx.quadraticCurveTo(px, surfY + dent, px + 44, surfY);
      ctx.stroke();
      ctx.restore();

      const blockTop = surfY + dent * 0.5 - 16;
      ctx.fillRect(px - padW * 0.5, blockTop, padW, 16);
      drawVector(ctx, px, blockTop - 38, px, blockTop - 4, ink, "F");
      drawLabel(ctx, lbl, px, surfY + 34, inkMuted, "center");
    }

    drawReadout(
      ctx,
      w,
      `F = ${safeNum(siValues.F, 1000).toFixed(0)} N, S = ${safeNum(siValues.S, 0.02).toFixed(3)} m²`,
      inkMuted
    );
  },

  "flu-hydrostatic": ({ ctx, w, h, t, siValues, cx, unit, ink, inkMuted }) => {
    const tankW = unit * 0.58;
    const tankH = unit * 0.74;
    const left = cx - tankW * 0.75;
    const top = 34;
    const bottom = top + tankH;
    const waterTop = top + 14;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    // Tank fluid + walls
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = ink;
    ctx.fillRect(left, waterTop, tankW, bottom - waterTop);
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left, bottom);
    ctx.lineTo(left + tankW, bottom);
    ctx.lineTo(left + tankW, top);
    ctx.stroke();
    ctx.restore();

    // Linear pressure-depth profile on left wall + 3 parabolic jets shooting from spigots
    for (let i = 1; i <= 3; i++) {
      const sy = waterTop + ((bottom - waterTop) * i) / 3.4;
      const depth = sy - waterTop;
      drawVector(ctx, left - 6 - depth * 0.3, sy, left - 2, sy, inkMuted, i === 3 ? "p_h" : undefined, 1.4);

      const jetReach = 28 + depth * 0.85;
      const pulse = (t * 1.6 + i * 0.3) % 1;
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let s = 0; s <= 16; s++) {
        const u = s / 16;
        const jx = left + tankW + u * jetReach;
        const jy = sy + u * u * (bottom - sy);
        if (s === 0) ctx.moveTo(jx, jy);
        else ctx.lineTo(jx, jy);
      }
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(left + tankW + pulse * jetReach, sy + pulse * pulse * (bottom - sy), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    drawBracket(ctx, left + tankW * 0.5, waterTop, left + tankW * 0.5, bottom - 8, inkMuted, "h");
    drawReadout(
      ctx,
      w,
      `ρ = ${safeNum(siValues.rho, 1000).toFixed(0)} kg/m³, h = ${safeNum(siValues.h, 5).toFixed(1)} m`,
      inkMuted
    );
  },

  "flu-pascal": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    const baseH = h * 0.8;
    const smallW = unit * 0.16;
    const largeW = unit * 0.44;
    const leftX = cx - unit * 0.46;
    const rightX = cx + unit * 0.04;
    const shift = Math.sin(t * 1.8) * 14;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = ink;
    ctx.fillRect(leftX, cy + shift, smallW, baseH - (cy + shift));
    ctx.fillRect(rightX, cy - shift * 0.36, largeW, baseH - (cy - shift * 0.36));
    ctx.fillRect(leftX, baseH - 22, rightX + largeW - leftX, 22);
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(leftX, cy - 42);
    ctx.lineTo(leftX, baseH);
    ctx.lineTo(rightX + largeW, baseH);
    ctx.lineTo(rightX + largeW, cy - 42);
    ctx.moveTo(leftX + smallW, cy - 42);
    ctx.lineTo(leftX + smallW, baseH - 22);
    ctx.lineTo(rightX, baseH - 22);
    ctx.lineTo(rightX, cy - 42);
    ctx.stroke();
    ctx.restore();

    ctx.fillRect(leftX + 2, cy + shift - 8, smallW - 4, 8);
    ctx.fillRect(rightX + 2, cy - shift * 0.36 - 8, largeW - 4, 8);

    drawVector(ctx, leftX + smallW * 0.5, cy + shift - 36, leftX + smallW * 0.5, cy + shift - 12, ink, "F₁");
    drawVector(ctx, rightX + largeW * 0.5, cy - shift * 0.36 - 12, rightX + largeW * 0.5, cy - shift * 0.36 - 44, ink, "F₂");
    drawLabel(ctx, "S₁", leftX + smallW * 0.5, baseH + 13, inkMuted, "center");
    drawLabel(ctx, "S₂", rightX + largeW * 0.5, baseH + 13, inkMuted, "center");

    drawReadout(
      ctx,
      w,
      `F₁ = ${safeNum(siValues.F_1, 100).toFixed(0)} N, S₂/S₁ = ${(safeNum(siValues.S_2, 0.2) / Math.max(1e-4, safeNum(siValues.S_1, 0.01))).toFixed(0)}×`,
      inkMuted
    );
  },

  "flu-buoyancy": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    const tankW = unit * 0.85;
    const tankH = unit * 0.7;
    const left = cx - tankW * 0.5;
    const waterTop = cy - 12;
    const bottom = cy + tankH * 0.55;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = ink;
    ctx.fillRect(left, waterTop, tankW, bottom - waterTop);
    ctx.restore();

    // Animated fluid surface
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.beginPath();
    for (let x = left; x <= left + tankW; x += 6) {
      const wy = waterTop + Math.sin((x - left) * 0.09 + t * 2.4) * 2.2;
      if (x === left) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
    ctx.restore();

    // Bobbing block with hatched displaced underwater volume V
    const bobY = waterTop + Math.sin(t * 2) * 5;
    const bw = 38;
    const bh = 38;
    const blockTop = bobY - bh * 0.42;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - bw * 0.5, blockTop, bw, bh);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.26;
    ctx.fillRect(cx - bw * 0.5, waterTop, bw, blockTop + bh - waterTop);
    ctx.restore();

    drawVector(ctx, cx - 10, blockTop - 2, cx - 10, blockTop - 36, ink, "F_w");
    drawVector(ctx, cx + 10, blockTop + bh + 2, cx + 10, blockTop + bh + 30, inkMuted, "mg", 1.6);
    drawLabel(ctx, "V", cx, waterTop + 16, ink, "center");

    drawReadout(
      ctx,
      w,
      `ρ = ${safeNum(siValues.rho, 1000).toFixed(0)} kg/m³, V = ${safeNum(siValues.V, 0.05).toFixed(3)} m³`,
      inkMuted
    );
  },

  "flu-continuity": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });
    const left = 26;
    const right = w - 26;
    const span = right - left;
    const halfWide = unit * 0.25;
    const halfNarrow = unit * 0.1;

    const halfAt = (u: number) =>
      u < 0.4
        ? halfWide
        : u > 0.6
          ? halfNarrow
          : halfWide - (halfWide - halfNarrow) * ((u - 0.4) / 0.2);

    ctx.save();
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const px = left + u * span;
        const py = cy + s * halfAt(u);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Rectangular fluid parcels preserving volume: wider & shorter on left -> stretched & fast on right
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.26 + i * 0.33) % 1;
      const hw = halfAt(u) * 0.72;
      const len = 14 * (halfWide / Math.max(8, halfAt(u)));
      const px = left + u * (span - len);
      ctx.save();
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.24;
      ctx.fillRect(px, cy - hw, len, hw * 2);
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.85;
      ctx.strokeRect(px, cy - hw, len, hw * 2);
      ctx.restore();
    }

    drawVector(ctx, left + 18, cy + halfWide + 18, left + 48, cy + halfWide + 18, inkMuted, "v₁", 1.6);
    drawVector(ctx, right - 82, cy + halfNarrow + 22, right - 18, cy + halfNarrow + 22, ink, "v₂");

    drawReadout(
      ctx,
      w,
      `v₁ = ${safeNum(siValues.v_1, 2).toFixed(1)} m/s → v₂ = ${safeNum(siValues.v_2, 8).toFixed(1)} m/s`,
      inkMuted
    );
  },

  "flu-dynamic-press": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const v = clamp(safeNum(siValues.v, 4), 0.5, 40);
    const noseX = w * 0.48;
    const manometerH = clamp(unit * 0.12 + (v / 12) * unit * 0.22, 16, unit * 0.36);

    // Oncoming streamlines stagnating at Pitot nose
    for (const lane of [-2, -1, 0, 1, 2]) {
      const ly = cy + lane * 14;
      drawDashedLine(ctx, 26, ly, noseX - (lane === 0 ? 4 : -24), ly, inkMuted, 0.38);
      const u = (t * 0.45 * clamp(v / 4, 0.6, 1.8) + Math.abs(lane) * 0.2) % 1;
      const px = 26 + u * (noseX - 30);
      ctx.beginPath();
      ctx.arc(px, ly, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // L-shaped Pitot tube connected to vertical U-manometer column
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(noseX, cy - 7, 56, 14);
    ctx.strokeRect(noseX + 56, cy - manometerH - 14, 16, manometerH + 21);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(noseX + 57, cy - manometerH, 14, manometerH + 6);
    ctx.restore();

    drawBracket(ctx, noseX + 82, cy, noseX + 82, cy - manometerH, ink, "p_d");
    drawReadout(ctx, w, `ρ = ${safeNum(siValues.rho, 1000).toFixed(0)} kg/m³, v = ${v.toFixed(1)} m/s`, inkMuted);
  },

  "flu-bernoulli": ({ ctx, w, h, t, siValues, unit, ink, inkMuted }) => {
    const tubeY = h * 0.68;
    const left = 32;
    const right = w - 32;
    const span = right - left;
    const halfWide = unit * 0.17;
    const halfNarrow = unit * 0.08;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const halfAt = (u: number) =>
      halfWide - (halfWide - halfNarrow) * Math.exp(-(((u - 0.5) / 0.18) ** 2));

    // Venturi tube
    ctx.save();
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const px = left + u * span;
        const py = tubeY + s * halfAt(u);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Three piezometer standpipes showing high static pressure in wide ends & low column over fast throat
    for (const [u, colH, lbl] of [
      [0.2, unit * 0.34, "p₁"],
      [0.5, unit * 0.13, "p₂↓"],
      [0.8, unit * 0.31, "p₃"],
    ] as const) {
      const px = left + u * span;
      const topWall = tubeY - halfAt(u);
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.strokeRect(px - 7, topWall - unit * 0.4, 14, unit * 0.4);
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(px - 6, topWall - colH, 12, colH);
      ctx.restore();
      drawLabel(ctx, lbl, px, topWall - colH - 6, ink, "center");
    }

    // Flow dots accelerating through throat
    for (let i = 0; i < 6; i++) {
      const u = (t * 0.38 + i / 6) % 1;
      ctx.beginPath();
      ctx.arc(left + u * span, tubeY, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    drawReadout(ctx, w, `v = ${safeNum(siValues.v, 4).toFixed(1)} m/s, p = ${(safeNum(siValues.p, 101325) / 1000).toFixed(1)} kPa`, inkMuted);
  },

  "flu-reynolds": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    const left = 26;
    const right = w - 26;
    const halfH = unit * 0.26;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const Re = clamp(safeNum(siValues.Re, 50000), 200, 100000);
    const turb = clamp((Re - 2300) / 15000, 0, 1);

    ctx.save();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, cy - halfH);
    ctx.lineTo(right, cy - halfH);
    ctx.moveTo(left, cy + halfH);
    ctx.lineTo(right, cy + halfH);
    ctx.stroke();
    ctx.restore();

    // Streamlines smooth at low Re, curling into turbulent eddies at high Re
    for (let lane = -2; lane <= 2; lane++) {
      const baseY = cy + lane * (halfH * 0.34);
      ctx.save();
      ctx.strokeStyle = lane === 0 ? ink : inkMuted;
      ctx.lineWidth = lane === 0 ? 1.8 : 1.3;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        const px = left + u * (right - left);
        const eddy = turb * Math.sin(u * 18 - t * 4.5 + lane * 1.4) * (4 + 8 * u);
        const py = baseY + eddy;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawLabel(ctx, turb > 0.3 ? "Przepływ burzliwy" : "Przepływ laminarny", left + 8, cy + halfH + 18, inkMuted);
    drawReadout(ctx, w, `Re = ${Re.toFixed(0)}`, inkMuted);
  },

  "flu-drag": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const v = clamp(safeNum(siValues.v, 18.08), 1, 80);
    const yTop = cy - unit * 0.2;
    const yBot = cy + unit * 0.2;
    const bx = cx - 22;

    // Top: sleek teardrop airfoil (low CD) vs Bottom: blunt disk/sphere (high CD)
    for (const [yRow, dragLen, lbl] of [
      [yTop, 22, "Profil opływowy"],
      [yBot, 54, "Kula / płyta"],
    ] as const) {
      for (const off of [-14, 14]) {
        const u = (t * 0.65 * clamp(v / 18, 0.6, 1.8) + (off > 0 ? 0.35 : 0)) % 1;
        drawDashedLine(ctx, 26, yRow + off, w - 26, yRow + off, inkMuted, 0.32);
        ctx.beginPath();
        ctx.arc(26 + u * (w - 52), yRow + off, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      drawVector(ctx, bx + 20, yRow, bx + 20 + dragLen, yRow, ink, "F_D");
      drawLabel(ctx, lbl, 28, yRow - 20, inkMuted);
    }

    // Airfoil teardrop
    ctx.beginPath();
    ctx.ellipse(bx, yTop, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Sphere
    ctx.beginPath();
    ctx.arc(bx, yBot, 13, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `C_D = ${safeNum(siValues.C_D, 0.3).toFixed(2)}, v = ${v.toFixed(1)} m/s`, inkMuted);
  },

  "thm-ideal-gas": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    const cylW = unit * 0.84;
    const cylH = unit * 0.56;
    const left = cx - cylW * 0.6;
    const top = cy - cylH * 0.46;
    const pistonRatio = 0.6 + 0.22 * Math.sin(t * 1.5);
    const pistonX = left + cylW * pistonRatio;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    ctx.save();
    ctx.globalAlpha = 0.13;
    ctx.fillRect(left, top, pistonX - left, cylH);
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left + cylW, top);
    ctx.lineTo(left, top);
    ctx.lineTo(left, top + cylH);
    ctx.lineTo(left + cylW, top + cylH);
    ctx.stroke();
    ctx.restore();
    ctx.fillRect(pistonX - 5, top + 2, 10, cylH - 4);

    const T = clamp(safeNum(siValues.T, 298.15), 100, 1200);
    const speed = Math.sqrt(T / 300);
    const innerW = Math.max(20, pistonX - left - 18);
    for (let i = 0; i < 16; i++) {
      const gx = left + 9 + (0.5 + 0.45 * Math.sin(t * speed * (2 + (i % 5) * 0.4) + i * 1.7)) * innerW;
      const gy = top + 10 + (0.5 + 0.45 * Math.cos(t * speed * (1.8 + (i % 4) * 0.5) + i * 2.2)) * (cylH - 20);
      ctx.beginPath();
      ctx.arc(gx, gy, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Analog pressure gauge p scaling inversely with piston volume
    const pFrac = clamp(0.45 / pistonRatio, 0.2, 0.95);
    drawBarGauge(ctx, w - 46, top, 16, cylH, pFrac, ink, inkMuted, "p");

    drawReadout(ctx, w, `T = ${T.toFixed(0)} K, n = ${safeNum(siValues.n, 1).toFixed(1)} mol`, inkMuted);
  },

  "thm-specific-heat": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const phase = (t * 0.34) % 1;
    // Left: heated beaker + rising thermometer mercury column
    const bx = w * 0.24;
    const bw = unit * 0.28;
    const bh = unit * 0.38;
    const by = cy - bh * 0.45;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - bw * 0.5, by, bw, bh);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.2;
    ctx.fillRect(bx - bw * 0.5, by + 12, bw, bh - 12);
    ctx.restore();

    drawBarGauge(ctx, bx + bw * 0.5 + 14, by, 10, bh, 0.2 + 0.72 * phase, ink, inkMuted, "T");

    // Right: linear climbing T(Q) curve
    const gx = w * 0.52;
    const gy = h - 30;
    const gw = Math.max(70, w - gx - 28);
    const gh = h * 0.48;
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);
    drawDashedLine(ctx, gx, gy, gx, gy - gh, inkMuted, 0.5, []);

    const px = gx + phase * gw;
    const py = gy - 14 - phase * (gh - 20);
    drawGlowingTrail(ctx, [{ x: gx, y: gy - 14 }, { x: px, y: py }], ink, 2.2);
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "T(Q)", gx + gw - 16, gy - gh + 10, inkMuted);

    drawReadout(ctx, w, `m = ${safeNum(siValues.m, 1).toFixed(1)} kg, ΔT = ${safeNum(siValues.dT, 10).toFixed(0)} K`, inkMuted);
  },

  "thm-phase-heat": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const phase = (t * 0.32) % 1;
    // Left: melting ice cube shrinking cleanly into water pool
    const bx = w * 0.23;
    const poolY = cy + unit * 0.2;
    const cubeSize = unit * 0.26 * clamp(1.15 - phase * 0.75, 0.35, 1);
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - cubeSize * 0.5, poolY - cubeSize, cubeSize, cubeSize);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.24;
    ctx.fillRect(bx - 36, poolY, 72, 8);
    ctx.restore();
    drawLabel(ctx, "T = const", bx, poolY + 24, inkMuted, "center");

    // Right: T(Q) heating curve showing the iconic flat horizontal melting plateau!
    const gx = w * 0.48;
    const gy = h - 30;
    const gw = Math.max(70, w - gx - 26);
    const gh = h * 0.48;
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);
    drawDashedLine(ctx, gx, gy, gx, gy - gh, inkMuted, 0.5, []);

    const platY = gy - gh * 0.48;
    const p1x = gx + gw * 0.25;
    const p2x = gx + gw * 0.75;
    const curX = gx + phase * gw;
    const curY =
      phase < 0.25
        ? gy - (phase / 0.25) * (gh * 0.48)
        : phase <= 0.75
          ? platY
          : platY - ((phase - 0.75) / 0.25) * (gh * 0.44);

    drawGlowingTrail(
      ctx,
      [
        { x: gx, y: gy },
        { x: Math.min(curX, p1x), y: phase < 0.25 ? curY : platY },
        ...(phase >= 0.25 ? [{ x: Math.min(curX, p2x), y: platY }] : []),
        ...(phase > 0.75 ? [{ x: curX, y: curY }] : []),
      ],
      ink,
      2.3
    );
    ctx.beginPath();
    ctx.arc(curX, curY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    drawLabel(ctx, "Q = mL", (p1x + p2x) * 0.5, platY - 10, ink, "center");

    drawReadout(ctx, w, `m = ${safeNum(siValues.m, 1).toFixed(1)} kg, L = ${(safeNum(siValues.L, 334000) / 1000).toFixed(0)} kJ/kg`, inkMuted);
  },

  "thm-first-law": ({ ctx, w, h, t, siValues, cx, cy, unit, ink, inkMuted }) => {
    const cylW = unit * 0.56;
    const cylH = unit * 0.44;
    const left = cx - cylW * 0.55;
    const top = cy - cylH * 0.4;
    const strokePos = 0.58 + 0.24 * Math.sin(t * 1.7);
    const pistonX = left + cylW * strokePos;
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    ctx.save();
    ctx.globalAlpha = 0.14 + 0.1 * Math.sin(t * 1.7);
    ctx.fillRect(left, top, pistonX - left, cylH);
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left + cylW, top);
    ctx.lineTo(left, top);
    ctx.lineTo(left, top + cylH);
    ctx.lineTo(left + cylW, top + cylH);
    ctx.stroke();
    ctx.restore();
    ctx.fillRect(pistonX - 4, top + 2, 8, cylH - 4);

    // Upward heat Q entering from bottom + mechanical work W at piston
    drawVector(ctx, left + cylW * 0.35, top + cylH + 30, left + cylW * 0.35, top + cylH + 3, ink, "Q");
    drawVector(ctx, pistonX + 8, cy, pistonX + 42, cy, inkMuted, "W");
    drawBarGauge(ctx, w - 48, top, 16, cylH, 0.45 + 0.35 * Math.sin(t * 1.7), ink, inkMuted, "ΔU");

    drawReadout(ctx, w, `Q = ${safeNum(siValues.Q, 2000).toFixed(0)} J, W = ${safeNum(siValues.W, -500).toFixed(0)} J`, inkMuted);
  },

  "thm-isobaric-work": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const frac = 0.5 + 0.5 * Math.sin(t * 1.5 - Math.PI * 0.5);
    // Left: vertical constant-pressure weighted piston rising with Delta V
    const cw = unit * 0.28;
    const ch = unit * 0.56;
    const cxLeft = w * 0.24;
    const bot = cy + ch * 0.46;
    const pisY = bot - ch * (0.35 + 0.48 * frac);

    ctx.save();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cxLeft - cw * 0.5, bot - ch);
    ctx.lineTo(cxLeft - cw * 0.5, bot);
    ctx.lineTo(cxLeft + cw * 0.5, bot);
    ctx.lineTo(cxLeft + cw * 0.5, bot - ch);
    ctx.stroke();
    ctx.restore();
    ctx.fillRect(cxLeft - cw * 0.5 + 2, pisY - 6, cw - 4, 6);
    drawLabel(ctx, "p=const", cxLeft, pisY - 12, inkMuted, "center");

    // Right: live p-V rectangle area W = p * Delta V
    const gx = w * 0.48;
    const gy = h - 30;
    const gw = Math.max(70, w - gx - 26);
    const gh = h * 0.48;
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);
    drawDashedLine(ctx, gx, gy, gx, gy - gh, inkMuted, 0.5, []);

    const v1x = gx + gw * 0.18;
    const v2x = v1x + frac * (gw * 0.7);
    const pY = gy - gh * 0.68;

    ctx.save();
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(v1x, pY, v2x - v1x, gy - pY);
    ctx.restore();
    drawVector(ctx, v1x, pY, v2x, pY, ink, "W = pΔV");
    drawLabel(ctx, "p", gx - 12, pY + 4, inkMuted);
    drawLabel(ctx, "V", gx + gw + 4, gy + 4, inkMuted);

    drawReadout(ctx, w, `p = ${(safeNum(siValues.p, 100000) / 1000).toFixed(0)} kPa, ΔV = ${safeNum(siValues.dV, 0.02).toFixed(3)} m³`, inkMuted);
  },

  "thm-kinetic-temp": ({ ctx, w, h, t, siValues, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const T = clamp(safeNum(siValues.T, 300), 100, 1200);
    const speed = Math.sqrt(T / 300);

    // Left: gas box with velocity arrows attached to molecules
    const boxX = 24;
    const boxY = 36;
    const boxW = w * 0.4;
    const boxH = h - 62;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    for (let i = 0; i < 8; i++) {
      const mx = boxX + 12 + (0.5 + 0.42 * Math.sin(t * speed * (1.8 + i * 0.25) + i)) * (boxW - 24);
      const my = boxY + 12 + (0.5 + 0.42 * Math.cos(t * speed * (1.5 + i * 0.3) + i * 1.9)) * (boxH - 24);
      const vx = Math.cos(t * speed * (1.8 + i * 0.25) + i) * 14 * speed;
      const vy = -Math.sin(t * speed * (1.5 + i * 0.3) + i * 1.9) * 14 * speed;
      ctx.beginPath();
      ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
      ctx.fill();
      drawVector(ctx, mx, my, mx + clamp(vx, -20, 20), my + clamp(vy, -20, 20), inkMuted, undefined, 1.3);
    }

    // Right: Maxwell-Boltzmann speed distribution shifting right with T
    const gx = w * 0.54;
    const gy = h - 28;
    const gw = Math.max(70, w - gx - 24);
    const gh = h * 0.5;
    drawDashedLine(ctx, gx, gy, gx + gw, gy, inkMuted, 0.5, []);

    const peakScale = clamp(0.32 + (T / 1200) * 0.45, 0.25, 0.78);
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const xRatio = u / peakScale;
      const yVal = xRatio * xRatio * Math.exp(1 - xRatio * xRatio);
      const px = gx + u * gw;
      const py = gy - yVal * gh * 0.85;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
    drawLabel(ctx, "f(v)", gx + 6, gy - gh + 8, inkMuted);

    drawReadout(ctx, w, `T = ${T.toFixed(0)} K (E_śr = 3/2 k_B T)`, inkMuted);
  },

  "thm-carnot": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const T1 = clamp(safeNum(siValues.T_1, 600), 250, 2000);
    const T2 = clamp(safeNum(siValues.T_2, 300), 100, T1 - 20);
    const etaC = 1 - T2 / T1;

    // Left: Vertical Carnot heat engine schematic (T1 -> wheel W -> T2)
    const ex = w * 0.28;
    const topBox = 28;
    const botBox = h - 46;
    ctx.fillRect(ex - 36, topBox, 72, 22);
    ctx.strokeRect(ex - 36, botBox, 72, 22);
    drawLabel(ctx, `T₁`, ex + 44, topBox + 15, ink);
    drawLabel(ctx, `T₂`, ex + 44, botBox + 15, inkMuted);

    drawVector(ctx, ex, topBox + 24, ex, cy - 22, ink, "Q₁", 1.8);
    drawVector(ctx, ex, cy + 22, ex, botBox - 2, inkMuted, "Q₂", 1.6);

    ctx.beginPath();
    ctx.arc(ex, cy, 18, 0, Math.PI * 2);
    ctx.stroke();
    drawVector(ctx, ex + 20, cy, ex + 52, cy, ink, "W");

    // Right: Closed Carnot cycle p-V loop with animated orbiting cycle marker
    const lx = w * 0.62;
    const lw = Math.max(60, w * 0.28);
    const loopPts = [
      { x: lx, y: cy - unit * 0.25 },
      { x: lx + lw * 0.65, y: cy - unit * 0.14 },
      { x: lx + lw, y: cy + unit * 0.22 },
      { x: lx + lw * 0.28, y: cy + unit * 0.12 },
    ];
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    loopPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    const seg = (t * 0.8) % 4;
    const idx = Math.floor(seg);
    const f = seg - idx;
    const pA = loopPts[idx];
    const pB = loopPts[(idx + 1) % 4];
    ctx.beginPath();
    ctx.arc(pA.x + (pB.x - pA.x) * f, pA.y + (pB.y - pA.y) * f, 4.5, 0, Math.PI * 2);
    ctx.fill();

    drawReadout(ctx, w, `η_C = ${(etaC * 100).toFixed(0)}% (T₁ = ${T1.toFixed(0)} K, T₂ = ${T2.toFixed(0)} K)`, inkMuted);
  },

  "thm-entropy": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const boxW = unit * 0.96;
    const boxH = unit * 0.56;
    const left = w * 0.44 - boxW * 0.5;
    const top = cy - boxH * 0.46;
    ctx.strokeRect(left, top, boxW, boxH);

    // Partition opens mid-cycle while molecules diffuse irreversibly from left half across whole box
    const phase = (t * 0.28) % 1;
    const spread = clamp(phase * 1.25, 0, 1);
    const midX = left + boxW * 0.5;
    drawDashedLine(ctx, midX, top + spread * boxH * 0.7, midX, top + boxH, inkMuted, 0.55);

    for (let i = 0; i < 16; i++) {
      const baseLeft = 0.08 + ((i % 4) / 4) * 0.36;
      const targetFull = 0.08 + (((i * 7) % 16) / 16) * 0.84;
      const fracX = baseLeft + (targetFull - baseLeft) * spread + 0.04 * Math.sin(t * 2.5 + i);
      const fracY = 0.14 + (0.5 + 0.36 * Math.cos(t * 2.1 + i * 1.9)) * 0.72;
      ctx.beginPath();
      ctx.arc(left + clamp(fracX, 0.05, 0.95) * boxW, top + fracY * boxH, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    drawBarGauge(ctx, w - 46, top, 16, boxH, 0.15 + 0.85 * spread, ink, inkMuted, "ΔS");
    drawReadout(ctx, w, `Q = ${safeNum(siValues.Q, 30000).toFixed(0)} J, T = ${safeNum(siValues.T, 300).toFixed(0)} K`, inkMuted);
  },

  "thm-fourier": ({ ctx, w, h, t, siValues, cy, unit, ink, inkMuted }) => {
    drawNumberPlane(ctx, w, h, inkMuted, { showAxes: false });

    const wallW = unit * 0.56;
    const wallH = unit * 0.6;
    const left = w * 0.5 - wallW * 0.5;
    const top = cy - wallH * 0.46;

    // Wall thermal gradient + linear declining temperature overlay T(x)
    const grad = ctx.createLinearGradient(left, 0, left + wallW, 0);
    grad.addColorStop(0, ink);
    grad.addColorStop(1, inkMuted);
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = grad;
    ctx.fillRect(left, top, wallW, wallH);
    ctx.restore();
    ctx.strokeRect(left, top, wallW, wallH);

    // Linear T(x) line sloping across the wall
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, top + 10);
    ctx.lineTo(left + wallW, top + wallH - 10);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 3; i++) {
      const u = (t * 0.45 + i * 0.33) % 1;
      const fx = left + 10 + u * (wallW - 34);
      drawVector(ctx, fx, cy, fx + 20, cy, ink, i === 1 ? "Φ" : undefined, 1.7);
    }

    drawLabel(ctx, "T₁", left - 18, top + 16, ink);
    drawLabel(ctx, "T₂", left + wallW + 8, top + wallH - 8, inkMuted);
    drawBracket(ctx, left, top + wallH + 16, left + wallW, top + wallH + 16, inkMuted, "d");

    drawReadout(
      ctx,
      w,
      `λ = ${safeNum(siValues.lambda, 0.8).toFixed(2)} W/(m·K), ΔT = ${safeNum(siValues.dT, 20).toFixed(0)} K`,
      inkMuted
    );
  },
};
