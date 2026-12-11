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

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const sat = s / 100;
  const light = l / 100;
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

function interpolateHue(start: number, end: number, t: number): number {
  const diff = end >= start ? end - start : 360 - start + end;
  return (start + diff * t) % 360;
}

/**
 * Generates deterministic multi-stop domain gradient (mixing light & deep rich variants)
 * and picks black (#111111) or white (#FAFAFA) ink strictly via WCAG contrast.
 */
export function getFormulaGradient(
  domainId: DomainId,
  formulaId: string,
  indexInDomain: number
): GradientStyle {
  const domain = DOMAIN_MAP[domainId];
  const seed = hashString(formulaId);

  // Alternate between luminous light cards and deep saturated cards across the domain
  // avoiding mid-gray lightness bands (~44-68%) where black & white both lose crispness.
  const isDark = (indexInDomain + (seed % 2)) % 3 === 0;

  const t1 = ((seed & 0xff) / 255) * 0.85;
  const t2 = (((seed >> 8) & 0xff) / 255) * 0.85 + 0.15;
  const t3 = (((seed >> 16) & 0xff) / 255);

  const h1 = Math.round(interpolateHue(domain.hueStart, domain.hueEnd, t1));
  const h2 = Math.round(interpolateHue(domain.hueStart, domain.hueEnd, t2));
  const h3 = Math.round(
    (interpolateHue(domain.hueStart, domain.hueEnd, t3) + (isDark ? 10 : -8) + 360) %
      360
  );

  const angle = 115 + (seed % 110);
  const posX1 = 15 + ((seed >> 4) % 70);
  const posY1 = 15 + ((seed >> 10) % 70);
  const posX2 = 15 + ((seed >> 14) % 70);
  const posY2 = 15 + ((seed >> 20) % 70);

  let s1: number, s2: number, s3: number;
  let l1: number, l2: number, l3: number;

  if (isDark) {
    s1 = 68 + (seed % 18);
    s2 = 60 + ((seed >> 5) % 20);
    s3 = 72 + ((seed >> 9) % 16);
    l1 = 18 + (seed % 10); // 18-27%
    l2 = 24 + ((seed >> 6) % 10); // 24-33%
    l3 = 14 + ((seed >> 12) % 9); // 14-22%
  } else {
    s1 = 76 + (seed % 18);
    s2 = 66 + ((seed >> 5) % 22);
    s3 = 82 + ((seed >> 9) % 14);
    l1 = 81 + (seed % 9); // 81-89%
    l2 = 75 + ((seed >> 6) % 10); // 75-84%
    l3 = 86 + ((seed >> 12) % 8); // 86-93%
  }

  const rgb1 = hslToRgb(h1, s1, l1);
  const rgb2 = hslToRgb(h2, s2, l2);
  const rgb3 = hslToRgb(h3, s3, l3);

  const c1 = `hsl(${h1} ${s1}% ${l1}%)`;
  const c2 = `hsl(${h2} ${s2}% ${l2}%)`;
  const c3 = `hsl(${h3} ${s3}% ${l3}%)`;

  const background = [
    `radial-gradient(circle at ${posX1}% ${posY1}%, ${c3} 0%, transparent 62%)`,
    `radial-gradient(circle at ${posX2}% ${posY2}%, ${c2} 0%, transparent 68%)`,
    `linear-gradient(${angle}deg, ${c1} 0%, ${c2} 52%, ${c3} 100%)`,
  ].join(", ");

  // Compute worst-case luminance across the three primary gradient stops
  const lum1 = relativeLuminance(rgb1);
  const lum2 = relativeLuminance(rgb2);
  const lum3 = relativeLuminance(rgb3);

  const darkInkLum = relativeLuminance([17, 17, 17]);
  const lightInkLum = relativeLuminance([250, 250, 250]);

  const minDarkContrast = Math.min(
    contrastRatio(lum1, darkInkLum),
    contrastRatio(lum2, darkInkLum),
    contrastRatio(lum3, darkInkLum)
  );
  const minLightContrast = Math.min(
    contrastRatio(lum1, lightInkLum),
    contrastRatio(lum2, lightInkLum),
    contrastRatio(lum3, lightInkLum)
  );

  const useLightInk = minLightContrast > minDarkContrast;

  return {
    background,
    ink: useLightInk ? "#FAFAFA" : "#111111",
    inkMuted: useLightInk
      ? "rgba(250, 250, 250, 0.72)"
      : "rgba(17, 17, 17, 0.64)",
    surfaceOverlay: useLightInk
      ? "rgba(255, 255, 255, 0.13)"
      : "rgba(17, 17, 17, 0.07)",
    borderColor: useLightInk
      ? "rgba(255, 255, 255, 0.22)"
      : "rgba(17, 17, 17, 0.14)",
    isDark: useLightInk,
    swatchHex: rgbToHex(...rgb2),
  };
}
