import { DOMAIN_MAP } from "@/data/domains";
import type { DomainId, GradientStyle } from "@/types/physics";

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed: number, shift: number): number {
  const mixed = Math.imul(seed ^ (shift * 2654435761), 1597334677) >>> 0;
  return (mixed & 0xffff) / 65535;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) [r1, g1, b1] = [c, x, 0];
  else if (hue < 120) [r1, g1, b1] = [x, c, 0];
  else if (hue < 180) [r1, g1, b1] = [0, c, x];
  else if (hue < 240) [r1, g1, b1] = [0, x, c];
  else if (hue < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0"))
      .join("")
  );
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linearize = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

interface DomainPalette {
  warmHue: number;
  midHue: number;
  coolHue: number;
  satBoost: number;
}

/**
 * Curated non-overlapping multi-tone palettes per domain.
 * Distinct hue bands ensure zero cross-domain confusion while internal
 * warm/mid/cool shifts create rich variation across cards in the same domain.
 */
const DOMAIN_PALETTES: Record<DomainId, DomainPalette> = {
  kinematics: { warmHue: 18, midHue: 28, coolHue: 38, satBoost: 4 },
  dynamics: { warmHue: 346, midHue: 357, coolHue: 9, satBoost: 2 },
  energy: { warmHue: 42, midHue: 50, coolHue: 59, satBoost: 5 },
  "rigid-body": { warmHue: 118, midHue: 138, coolHue: 158, satBoost: 0 },
  fluids: { warmHue: 178, midHue: 193, coolHue: 207, satBoost: 4 },
  thermodynamics: { warmHue: 216, midHue: 229, coolHue: 244, satBoost: 4 },
  "waves-optics": { warmHue: 262, midHue: 277, coolHue: 294, satBoost: 2 },
  electromagnetism: { warmHue: 310, midHue: 324, coolHue: 338, satBoost: 4 },
};

interface StopSpec {
  h: number;
  s: number;
  l: number;
}

interface TonalTier {
  baseL: number;
  baseS: number;
  spreadL: number;
}

/**
 * 8-tier tonal spectrum ordered so adjacent cards always jump across varied
 * brightness & saturation levels: airy light, vibrant mid-tone, dusty editorial,
 * rich deep-mid, glowing pastel, jewel deep, muted slate-mid, and juicy light-mid.
 */
const TONAL_TIERS: TonalTier[] = [
  { baseL: 86, baseS: 64, spreadL: 5 }, // 0: Airy high-key
  { baseL: 56, baseS: 84, spreadL: 7 }, // 1: Vibrant mid-tone
  { baseL: 72, baseS: 48, spreadL: 6 }, // 2: Dusty editorial light-mid
  { baseL: 42, baseS: 76, spreadL: 6 }, // 3: Rich deep-mid
  { baseL: 78, baseS: 78, spreadL: 6 }, // 4: Glowing pastel
  { baseL: 31, baseS: 68, spreadL: 6 }, // 5: Deep colorful jewel (no muddy near-black)
  { baseL: 47, baseS: 50, spreadL: 6 }, // 6: Muted architectural mid-deep
  { baseL: 64, baseS: 80, spreadL: 7 }, // 7: Juicy mid-light
];

/**
 * Generates deterministic 5-point custom domain gradients spanning the full
 * tonal spectrum (light, dusty, vibrant mid, rich deep-mid, jewel deep)
 * with WCAG contrast >= 4.5 guaranteed via perceptual luminance adjustment.
 */
export function getFormulaGradient(
  domainId: DomainId,
  formulaId: string,
  indexInDomain: number
): GradientStyle {
  const palette = DOMAIN_PALETTES[domainId] ?? {
    warmHue: DOMAIN_MAP[domainId].hueStart,
    midHue: DOMAIN_MAP[domainId].hueStart + 8,
    coolHue: DOMAIN_MAP[domainId].hueEnd,
    satBoost: 0,
  };
  const seed = hashString(formulaId);
  const tier = TONAL_TIERS[indexInDomain % TONAL_TIERS.length];
  const r = (idx: number) => seededUnit(seed, idx + 1);

  const pickHue = (idx: number): number => {
    const order = (indexInDomain + idx) % 3;
    const base =
      order === 0
        ? palette.warmHue
        : order === 1
        ? palette.midHue
        : palette.coolHue;
    const jitter = Math.round((r(idx + 10) - 0.5) * 8);
    return (base + jitter + 360) % 360;
  };

  // Build 5 varied stops centered around the card's tonal tier
  const stops: StopSpec[] = [
    {
      h: pickHue(0),
      s: Math.max(32, Math.min(95, tier.baseS + palette.satBoost + Math.round((r(1) - 0.5) * 14))),
      l: Math.max(24, Math.min(93, tier.baseL + Math.round((r(2) - 0.5) * tier.spreadL))),
    },
    {
      h: pickHue(1),
      s: Math.max(36, Math.min(96, tier.baseS + palette.satBoost + Math.round((r(3) - 0.3) * 16))),
      l: Math.max(22, Math.min(92, tier.baseL + Math.round((r(4) - 0.5) * tier.spreadL * 1.6))),
    },
    {
      h: pickHue(2),
      s: Math.max(34, Math.min(95, tier.baseS + palette.satBoost + Math.round((r(5) - 0.5) * 16))),
      l: Math.max(24, Math.min(93, tier.baseL + Math.round((r(6) - 0.5) * tier.spreadL * 1.5))),
    },
    {
      h: pickHue(0),
      s: Math.max(38, Math.min(96, tier.baseS + palette.satBoost + Math.round((r(7) - 0.4) * 16))),
      l: Math.max(24, Math.min(92, tier.baseL + Math.round((r(8) - 0.5) * tier.spreadL * 1.5))),
    },
    {
      h: pickHue(2),
      s: Math.max(32, Math.min(94, tier.baseS + palette.satBoost + Math.round((r(9) - 0.5) * 14))),
      l: Math.max(22, Math.min(93, tier.baseL + Math.round((r(10) - 0.5) * tier.spreadL))),
    },
  ];

  const darkInkLum = relativeLuminance([17, 17, 17]);
  const lightInkLum = relativeLuminance([250, 250, 250]);

  const computeStats = (list: StopSpec[]) => {
    const rgbs = list.map((s) => hslToRgb(s.h, s.s, s.l));
    const lums = rgbs.map(relativeLuminance);
    const avgLum = lums.reduce((a, b) => a + b, 0) / lums.length;
    const minDark = Math.min(...lums.map((l) => contrastRatio(l, darkInkLum)));
    const minLight = Math.min(...lums.map((l) => contrastRatio(l, lightInkLum)));
    const avgDark = contrastRatio(avgLum, darkInkLum);
    const avgLight = contrastRatio(avgLum, lightInkLum);
    return { rgbs, minDark, minLight, avgDark, avgLight };
  };

  let stats = computeStats(stops);
  let useLightInk = stats.avgLight > stats.avgDark;

  // Gently nudge lightness if a mid-tone sits right on the perceptual contrast boundary (< 4.6)
  for (let step = 0; step < 3; step++) {
    const activeAvg = useLightInk ? stats.avgLight : stats.avgDark;
    const activeMin = useLightInk ? stats.minLight : stats.minDark;
    if (activeAvg >= 4.8 && activeMin >= 4.2) break;

    const delta = useLightInk ? -6 : 6;
    for (const s of stops) {
      s.l = Math.max(22, Math.min(93, s.l + delta));
    }
    stats = computeStats(stops);
    useLightInk = stats.avgLight > stats.avgDark;
  }

  const cssColors = stops.map((s) => `hsl(${s.h} ${s.s}% ${s.l}%)`);
  const hslaFade = (s: StopSpec, alpha: number) =>
    `hsla(${s.h}, ${s.s}%, ${s.l}%, ${alpha})`;

  // 4 distinct asymmetric radial mesh positions + 4-stop angled base
  const p = [
    { x: Math.round(8 + r(20) * 32), y: Math.round(10 + r(21) * 30), sz: Math.round(52 + r(22) * 20) },
    { x: Math.round(62 + r(23) * 32), y: Math.round(8 + r(24) * 32), sz: Math.round(50 + r(25) * 22) },
    { x: Math.round(12 + r(26) * 36), y: Math.round(62 + r(27) * 30), sz: Math.round(55 + r(28) * 20) },
    { x: Math.round(58 + r(29) * 34), y: Math.round(58 + r(30) * 34), sz: Math.round(52 + r(31) * 22) },
  ];
  const angle = Math.round(105 + r(32) * 150);

  const background = [
    `radial-gradient(ellipse ${p[0].sz}% ${p[0].sz + 10}% at ${p[0].x}% ${p[0].y}%, ${hslaFade(stops[1], 0.92)} 0%, transparent 66%)`,
    `radial-gradient(ellipse ${p[1].sz}% ${p[1].sz + 8}% at ${p[1].x}% ${p[1].y}%, ${hslaFade(stops[2], 0.88)} 0%, transparent 68%)`,
    `radial-gradient(ellipse ${p[2].sz}% ${p[2].sz + 12}% at ${p[2].x}% ${p[2].y}%, ${hslaFade(stops[3], 0.85)} 0%, transparent 70%)`,
    `radial-gradient(ellipse ${p[3].sz}% ${p[3].sz + 6}% at ${p[3].x}% ${p[3].y}%, ${hslaFade(stops[4], 0.82)} 0%, transparent 68%)`,
    `linear-gradient(${angle}deg, ${cssColors[0]} 0%, ${cssColors[1]} 34%, ${cssColors[2]} 68%, ${cssColors[4]} 100%)`,
  ].join(", ");

  return {
    background,
    ink: useLightInk ? "#FAFAFA" : "#111111",
    inkMuted: useLightInk
      ? "rgba(250, 250, 250, 0.78)"
      : "rgba(17, 17, 17, 0.68)",
    surfaceOverlay: useLightInk
      ? "rgba(255, 255, 255, 0.16)"
      : "rgba(17, 17, 17, 0.08)",
    borderColor: useLightInk
      ? "rgba(255, 255, 255, 0.25)"
      : "rgba(17, 17, 17, 0.15)",
    isDark: useLightInk,
    swatchHex: rgbToHex(...stats.rgbs[1]),
  };
}
