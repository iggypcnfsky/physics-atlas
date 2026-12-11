import { DOMAINS } from "@/data/domains";
import { FORMULAS } from "@/data/formulas";
import type { DomainId, FormulaDefinition } from "@/types/physics";

export type AtlasLayoutMode = "domains" | "co-occurrence";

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

export interface CoOccurrenceEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  mutual: boolean;
}

const CARD_W = 380;
const CARD_H = 210;
const COL_PITCH = 540;
const ROW_PITCH = 320;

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
      y: startY - 170,
      width: totalW + 180,
      height: totalH + 260,
    });
  }

  return { positions, continentBounds };
}

export const ATLAS_LAYOUT = computeAtlasLayout();

export function computeCoOccurrenceLayout(): {
  positions: Record<string, FormulaPosition>;
  edges: CoOccurrenceEdge[];
} {
  const n = FORMULAS.length;
  const idxById = new Map<string, number>();
  FORMULAS.forEach((f, idx) => idxById.set(f.id, idx));

  const edgeMap = new Map<
    string,
    { i: number; j: number; aToB: boolean; bToA: boolean }
  >();
  const adj: number[][] = Array.from({ length: n }, () => []);

  for (let i = 0; i < n; i++) {
    const f = FORMULAS[i];
    for (const targetId of f.coOccursWith) {
      const j = idxById.get(targetId);
      if (j === undefined || i === j) continue;
      const a = Math.min(i, j);
      const b = Math.max(i, j);
      const key = `${a}:${b}`;
      let rec = edgeMap.get(key);
      if (!rec) {
        rec = { i: a, j: b, aToB: false, bToA: false };
        edgeMap.set(key, rec);
        adj[a].push(b);
        adj[b].push(a);
      }
      if (i < j) rec.aToB = true;
      else rec.bToA = true;
    }
  }

  const edges: CoOccurrenceEdge[] = [];
  const edgePairs: { i: number; j: number; weight: number }[] = [];
  for (const rec of edgeMap.values()) {
    const mutual = rec.aToB && rec.bToA;
    const weight = mutual ? 3.0 : 1.8;
    const fA = FORMULAS[rec.i];
    const fB = FORMULAS[rec.j];
    const [source, target] = fA.id < fB.id ? [fA.id, fB.id] : [fB.id, fA.id];
    edges.push({
      id: `constellation-${source}--${target}`,
      source,
      target,
      weight,
      mutual,
    });
    edgePairs.push({ i: rec.i, j: rec.j, weight });
  }

  // Pick root hub with highest degree (prefer eng-kinetic on tie)
  let rootIdx = 0;
  let bestDeg = -1;
  for (let i = 0; i < n; i++) {
    const deg = adj[i].length;
    if (deg > bestDeg || (deg === bestDeg && FORMULAS[i].id === "eng-kinetic")) {
      bestDeg = deg;
      rootIdx = i;
    }
  }

  // Deterministic BFS radial shell seeding
  const shellOf = new Array<number>(n).fill(-1);
  const parentsOf: number[][] = Array.from({ length: n }, () => []);
  const queue: number[] = [rootIdx];
  shellOf[rootIdx] = 0;

  while (queue.length > 0) {
    const u = queue.shift()!;
    const neighbors = [...adj[u]].sort((a, b) =>
      FORMULAS[a].id.localeCompare(FORMULAS[b].id)
    );
    for (const v of neighbors) {
      if (shellOf[v] === -1) {
        shellOf[v] = shellOf[u] + 1;
        parentsOf[v].push(u);
        queue.push(v);
      } else if (shellOf[v] === shellOf[u] + 1) {
        parentsOf[v].push(u);
      }
    }
  }

  let maxShell = 0;
  for (let i = 0; i < n; i++) {
    if (shellOf[i] > maxShell) maxShell = shellOf[i];
  }
  for (let i = 0; i < n; i++) {
    if (shellOf[i] === -1) shellOf[i] = maxShell + 1;
  }
  maxShell = Math.max(...shellOf);

  const px = new Array<number>(n).fill(0);
  const py = new Array<number>(n).fill(0);
  const angleOf = new Array<number>(n).fill(0);
  const domainMap = new Map(DOMAINS.map((d) => [d.id, d]));

  const shellGroups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const s = shellOf[i];
    if (!shellGroups.has(s)) shellGroups.set(s, []);
    shellGroups.get(s)!.push(i);
  }

  for (let s = 1; s <= maxShell; s++) {
    const group = shellGroups.get(s) ?? [];
    group.sort((a, b) => {
      const avgAngle = (idx: number) => {
        const pars = parentsOf[idx];
        if (pars.length > 0) {
          let sx = 0;
          let sy = 0;
          for (const p of pars) {
            sx += Math.cos(angleOf[p]);
            sy += Math.sin(angleOf[p]);
          }
          return Math.atan2(sy, sx);
        }
        const dom = domainMap.get(FORMULAS[idx].domainId);
        if (dom) return Math.atan2(dom.center.y - 950, dom.center.x - 3600);
        return 0;
      };
      const diff = avgAngle(a) - avgAngle(b);
      if (Math.abs(diff) > 1e-6) return diff;
      return FORMULAS[a].id.localeCompare(FORMULAS[b].id);
    });

    const rx = s * 920;
    const ry = s * 640;
    const count = group.length;
    for (let k = 0; k < count; k++) {
      const idx = group[k];
      const theta = (2 * Math.PI * k) / Math.max(1, count) + (s % 2) * 0.21;
      angleOf[idx] = theta;
      px[idx] = Math.cos(theta) * rx;
      py[idx] = Math.sin(theta) * ry;
    }
  }

  // Deterministic spring-embedder (160 iterations) with anisotropic card repulsion
  const ITERS = 160;
  const SCALE_Y = 1.65;
  const maxDeg = Math.max(1, bestDeg);
  const fx = new Array<number>(n).fill(0);
  const fy = new Array<number>(n).fill(0);

  for (let iter = 0; iter < ITERS; iter++) {
    fx.fill(0);
    fy.fill(0);

    const kRepel = 560 * 560;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = px[i] - px[j];
        const dy = (py[i] - py[j]) * SCALE_Y;
        const distSq = dx * dx + dy * dy + 100;
        const dist = Math.sqrt(distSq);
        const force = kRepel / distSq;
        const ux = dx / dist;
        const uy = dy / dist;
        fx[i] += ux * force;
        fy[i] += (uy * force) / SCALE_Y;
        fx[j] -= ux * force;
        fy[j] -= (uy * force) / SCALE_Y;
      }
    }

    for (const e of edgePairs) {
      const dx = px[e.j] - px[e.i];
      const dy = py[e.j] - py[e.i];
      const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const restLen = e.weight >= 3 ? 520 : 660;
      const springK = 0.045 * e.weight;
      const f = springK * (dist - restLen);
      const ux = (dx / dist) * f;
      const uy = (dy / dist) * f;
      fx[e.i] += ux;
      fy[e.i] += uy;
      fx[e.j] -= ux;
      fy[e.j] -= uy;
    }

    for (let i = 0; i < n; i++) {
      const degNorm = adj[i].length / maxDeg;
      const gravity = 0.014 + degNorm * 0.036;
      fx[i] -= px[i] * gravity;
      fy[i] -= py[i] * gravity;
    }

    const temp = 140 * (1 - iter / ITERS) + 12;
    for (let i = 0; i < n; i++) {
      const mag = Math.sqrt(fx[i] * fx[i] + fy[i] * fy[i]);
      if (mag > 1e-6) {
        const step = Math.min(mag, temp);
        px[i] += (fx[i] / mag) * step;
        py[i] += (fy[i] / mag) * step;
      }
    }
  }

  // Deterministic AABB overlap resolution (with minimum card spacing)
  const MIN_DX = 470;
  const MIN_DY = 285;
  for (let pass = 0; pass < 160; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = px[j] - px[i];
        const dy = py[j] - py[i];
        const ox = MIN_DX - Math.abs(dx);
        const oy = MIN_DY - Math.abs(dy);
        if (ox > 0 && oy > 0) {
          moved = true;
          if (ox * 0.72 <= oy) {
            const sign = dx === 0 ? ((i + j) % 2 === 0 ? 1 : -1) : Math.sign(dx);
            const push = ox * 0.52;
            px[i] -= sign * push;
            px[j] += sign * push;
          } else {
            const sign = dy === 0 ? ((i + j) % 2 === 0 ? 1 : -1) : Math.sign(dy);
            const push = oy * 0.52;
            py[i] -= sign * push;
            py[j] += sign * push;
          }
        }
      }
    }
    if (!moved) break;
  }

  const positions: Record<string, FormulaPosition> = {};
  for (let i = 0; i < n; i++) {
    const f = FORMULAS[i];
    positions[f.id] = {
      x: Math.round(px[i]),
      y: Math.round(py[i]),
      indexInDomain: ATLAS_LAYOUT.positions[f.id]?.indexInDomain ?? 0,
    };
  }

  return { positions, edges };
}

export const CO_OCCURRENCE_LAYOUT = computeCoOccurrenceLayout();
