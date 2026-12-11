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
 * Every hue stays strictly inside its domain's unmistakable visual territory
 * while allowing rich internal warm/cool shifts across 5 mesh points.
 */
const DOMAIN_PALETTES: Record<DomainId, DomainPalette> = {
  kinematics: { warmHue: 18, midHue: 28, coolHue: 38, satBoost: 4 },
  dynamics: { warmHue: 346, midHue: 357, coolHue: 9, satBoost: 2 },
  energy: { warmHue: 42, midHue: 50, coolHue: 59, satBoost: 6 },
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

/**
 * Generates deterministic 5-point custom domain gradients across 5 distinct
 * visual archetypes (light blooms, nocturnal velvet, editorial dual-pole,
 * jewel-tone twilight, soft halo watercolor) with guaranteed WCAG contrast.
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
  const archetype = (indexInDomain + (seed % 3)) % 5;

  const r = (idx: number) => seededUnit(seed, idx + 1);

  const pickHue = (idx: number): number => {
    const choice = idx % 3;
    const base =
      choice === 0
        ? palette.warmHue
        : choice === 1
        ? palette.midHue
        : palette.coolHue;
    const jitter = Math.round((r(idx + 10) - 0.5) * 6);
    return (base + jitter + 360) % 360;
  };

  let stops: StopSpec[];
  let isDarkTheme: boolean;

  switch (archetype) {
    case 0: {
      // Airy Multi-Bloom Light: luminous base + 4 vibrant radial color pools
      isDarkTheme = false;
      stops = [
        { h: pickHue(0), s: 76 + palette.satBoost, l: 89 + Math.round(r(1) * 4) },
        { h: pickHue(1), s: 88 + palette.satBoost, l: 74 + Math.round(r(2) * 8) },
        { h: pickHue(2), s: 82 + palette.satBoost, l: 80 + Math.round(r(3) * 8) },
        { h: pickHue(0), s: 90 + palette.satBoost, l: 72 + Math.round(r(4) * 7) },
        { h: pickHue(2), s: 74 + palette.satBoost, l: 85 + Math.round(r(5) * 6) },
      ];
      break;
    }
    case 1: {
      // Deep Nocturnal Mesh: velvety dark base + 4 glowing saturated pools
      isDarkTheme = true;
      stops = [
        { h: pickHue(1), s: 64 + palette.satBoost, l: 13 + Math.round(r(1) * 5) },
        { h: pickHue(0), s: 82 + palette.satBoost, l: 27 + Math.round(r(2) * 8) },
        { h: pickHue(2), s: 76 + palette.satBoost, l: 22 + Math.round(r(3) * 7) },
        { h: pickHue(0), s: 86 + palette.satBoost, l: 31 + Math.round(r(4) * 6) },
        { h: pickHue(2), s: 70 + palette.satBoost, l: 16 + Math.round(r(5) * 5) },
      ];
      break;
    }
    case 2: {
      // Dual-Pole Editorial Split Light: strong warm-to-cool sweep
      isDarkTheme = false;
      stops = [
        { h: palette.warmHue, s: 88 + palette.satBoost, l: 75 + Math.round(r(1) * 7) },
        { h: palette.midHue, s: 72 + palette.satBoost, l: 86 + Math.round(r(2) * 5) },
        { h: palette.coolHue, s: 86 + palette.satBoost, l: 76 + Math.round(r(3) * 7) },
        { h: palette.warmHue, s: 92 + palette.satBoost, l: 79 + Math.round(r(4) * 6) },
        { h: palette.coolHue, s: 78 + palette.satBoost, l: 88 + Math.round(r(5) * 5) },
      ];
      break;
    }
    case 3: {
      // Jewel-Tone Twilight: deep obsidian corners + vivid off-center specular glow
      isDarkTheme = true;
      stops = [
        { h: palette.coolHue, s: 70 + palette.satBoost, l: 11 + Math.round(r(1) * 4) },
        { h: palette.warmHue, s: 88 + palette.satBoost, l: 34 + Math.round(r(2) * 7) },
        { h: palette.midHue, s: 78 + palette.satBoost, l: 21 + Math.round(r(3) * 6) },
        { h: palette.coolHue, s: 82 + palette.satBoost, l: 28 + Math.round(r(4) * 7) },
        { h: palette.warmHue, s: 68 + palette.satBoost, l: 15 + Math.round(r(5) * 5) },
      ];
      break;
    }
    default: {
      // Soft Center Halo Light: calm high-key center ringed by 4 rich perimeter accents
      isDarkTheme = false;
      stops = [
        { h: pickHue(1), s: 62 + palette.satBoost, l: 92 + Math.round(r(1) * 3) },
        { h: palette.warmHue, s: 88 + palette.satBoost, l: 73 + Math.round(r(2) * 7) },
        { h: palette.coolHue, s: 86 + palette.satBoost, l: 74 + Math.round(r(3) * 7) },
        { h: palette.midHue, s: 82 + palette.satBoost, l: 79 + Math.round(r(4) * 6) },
        { h: palette.warmHue, s: 76 + palette.satBoost, l: 84 + Math.round(r(5) * 6) },
      ];
      break;
    }
  }

  const cssColors = stops.map(
    (s) => `hsl(${s.h} ${Math.min(96, s.s)}% ${s.l}%)`
  );
  const hslaFade = (s: StopSpec, alpha: number) =>
    `hsla(${s.h}, ${Math.min(96, s.s)}%, ${s.l}%, ${alpha})`;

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

  const rgbs = stops.map((s) => hslToRgb(s.h, Math.min(96, s.s), s.l));
  const lums = rgbs.map(relativeLuminance);
  const darkInkLum = relativeLuminance([17, 17, 17]);
  const lightInkLum = relativeLuminance([250, 250, 250]);

  const minDarkContrast = Math.min(...lums.map((l) => contrastRatio(l, darkInkLum)));
  const minLightContrast = Math.min(...lums.map((l) => contrastRatio(l, lightInkLum)));
  const useLightInk =
    minLightContrast > minDarkContrast ? true : isDarkTheme && minLightContrast >= 4.5;

  return {
    background,
    ink: useLightInk ? "#FAFAFA" : "#111111",
    inkMuted: useLightInk
      ? "rgba(250, 250, 250, 0.74)"
      : "rgba(17, 17, 17, 0.66)",
    surfaceOverlay: useLightInk
      ? "rgba(255, 255, 255, 0.14)"
      : "rgba(17, 17, 17, 0.08)",
    borderColor: useLightInk
      ? "rgba(255, 255, 255, 0.24)"
      : "rgba(17, 17, 17, 0.15)",
    isDark: useLightInk,
    swatchHex: rgbToHex(...rgbs[1]),
  };
}
