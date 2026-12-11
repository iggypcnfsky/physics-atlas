import { DOMAINS } from "@/data/domains";
import { FORMULAS } from "@/data/formulas";
import type { DomainId, FormulaDefinition } from "@/types/physics";

export interface FormulaPosition {
  x: number;
  y: number;
  indexInDomain: number;
}

export interface ContinentBounds {
  domainId: DomainId;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const CARD_W = 300;
const CARD_H = 190;
const COL_PITCH = 385;
const ROW_PITCH = 275;

function sortByCoOccurrenceAndBridge(
  formulas: FormulaDefinition[],
  domainCenter: { x: number; y: number }
): FormulaDefinition[] {
  const domainMap = new Map(DOMAINS.map((d) => [d.id, d]));

  // Score each formula's horizontal/vertical pull toward its bridgeTo continent,
  // and cluster formulas with high co-occurrence near the core.
  return [...formulas].sort((a, b) => {
    const bridgeA = a.bridgeTo ? domainMap.get(a.bridgeTo) : undefined;
    const bridgeB = b.bridgeTo ? domainMap.get(b.bridgeTo) : undefined;

    const dirA = bridgeA
      ? Math.sign(bridgeA.center.x - domainCenter.x) +
        Math.sign(bridgeA.center.y - domainCenter.y) * 2
      : 0;
    const dirB = bridgeB
      ? Math.sign(bridgeB.center.x - domainCenter.x) +
        Math.sign(bridgeB.center.y - domainCenter.y) * 2
      : 0;

    if (dirA !== dirB) return dirA - dirB;
    return b.coOccursWith.length - a.coOccursWith.length;
  });
}

export function computeAtlasLayout(): {
  positions: Record<string, FormulaPosition>;
  continentBounds: ContinentBounds[];
} {
  const positions: Record<string, FormulaPosition> = {};
  const continentBounds: ContinentBounds[] = [];

  for (const domain of DOMAINS) {
    const rawList = FORMULAS.filter((f) => f.domainId === domain.id);
    const ordered = sortByCoOccurrenceAndBridge(rawList, domain.center);

    const cols = ordered.length <= 9 ? 3 : 4;
    const rows = Math.ceil(ordered.length / cols);

    const totalW = (cols - 1) * COL_PITCH + CARD_W;
    const totalH = (rows - 1) * ROW_PITCH + CARD_H;
    const startX = domain.center.x - totalW / 2;
    const startY = domain.center.y - totalH / 2;

    // Place non-bridge core formulas centrally and bias bridge formulas outward
    ordered.forEach((formula, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);

      // Subtle organic stagger so the dot-grid atlas feels curated, not spreadsheet-rigid
      const staggerY = col % 2 === 1 ? 26 : -14;
      let x = Math.round(startX + col * COL_PITCH);
      let y = Math.round(startY + row * ROW_PITCH + staggerY);

      if (formula.bridgeTo) {
        const targetDomain = DOMAINS.find((d) => d.id === formula.bridgeTo);
        if (targetDomain) {
          const dx = targetDomain.center.x - domain.center.x;
          const dy = targetDomain.center.y - domain.center.y;
          x += Math.sign(dx) * 48;
          y += Math.sign(dy) * 38;
        }
      }

      positions[formula.id] = {
        x,
        y,
        indexInDomain: idx,
      };
    });

    continentBounds.push({
      domainId: domain.id,
      name: domain.name,
      x: startX - 90,
      y: startY - 110,
      width: totalW + 180,
      height: totalH + 200,
    });
  }

  return { positions, continentBounds };
}

export const ATLAS_LAYOUT = computeAtlasLayout();
