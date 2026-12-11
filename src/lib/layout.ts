import { DOMAINS, DOMAIN_MAP } from "@/data/domains";
import { FORMULAS } from "@/data/formulas";
import { getFormulaGradient } from "@/lib/gradients";
import type { DomainId, FormulaDefinition } from "@/types/physics";

export type AtlasLayoutMode =
  | "domains"
  | "co-occurrence"
  | "quantity"
  | "centrality"
  | "structure";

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

export interface LayoutGroupLabel {
  id: string;
  name: string;
  swatchHex: string;
  x: number;
  y: number;
}

export interface ComputedAtlasView {
  mode: AtlasLayoutMode;
  label: string;
  shortDescription: string;
  infoText: string;
  positions: Record<string, FormulaPosition>;
  groupLabels: LayoutGroupLabel[];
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

interface LayoutSectionInput {
  id: string;
  name: string;
  swatchHex: string;
  formulas: FormulaDefinition[];
}

function buildSectionedLayout(
  sections: LayoutSectionInput[],
  options: { layout: "quadrants" | "tiers" }
): {
  positions: Record<string, FormulaPosition>;
  groupLabels: LayoutGroupLabel[];
} {
  const SEC_COL_PITCH = 510;
  const SEC_ROW_PITCH = 305;
  const nonEmpty = sections.filter((s) => s.formulas.length > 0);
  const positions: Record<string, FormulaPosition> = {};
  const groupLabels: LayoutGroupLabel[] = [];

  const measured = nonEmpty.map((sec) => {
    const cols =
      options.layout === "tiers"
        ? Math.min(7, Math.max(4, sec.formulas.length))
        : sec.formulas.length <= 9
        ? 3
        : sec.formulas.length <= 16
        ? 4
        : 5;
    const rows = Math.ceil(sec.formulas.length / cols);
    const width = (cols - 1) * SEC_COL_PITCH + CARD_W;
    const height = (rows - 1) * SEC_ROW_PITCH + CARD_H + 28;
    return { sec, cols, rows, width, height };
  });

  if (options.layout === "tiers") {
    let currY = 0;
    const TIER_GAP = 340;
    const maxTierWidth = measured.reduce(
      (acc, m) => Math.max(acc, m.width),
      0
    );

    for (const item of measured) {
      const startX = Math.round((maxTierWidth - item.width) / 2);
      const startY = currY;
      groupLabels.push({
        id: `group-${item.sec.id}`,
        name: `${item.sec.name} (${item.sec.formulas.length})`,
        swatchHex: item.sec.swatchHex,
        x: startX,
        y: startY - 110,
      });

      item.sec.formulas.forEach((f, idx) => {
        const col = idx % item.cols;
        const row = Math.floor(idx / item.cols);
        const staggerY = col % 2 === 1 ? 14 : -14;
        positions[f.id] = {
          x: Math.round(startX + col * SEC_COL_PITCH),
          y: Math.round(startY + row * SEC_ROW_PITCH + staggerY),
          indexInDomain: ATLAS_LAYOUT.positions[f.id]?.indexInDomain ?? 0,
        };
      });

      currY += item.height + TIER_GAP;
    }

    return { positions, groupLabels };
  }

  // 2x2 Quadrant layout
  const QUAD_GAP_X = 440;
  const QUAD_GAP_Y = 380;
  const leftColWidth = Math.max(
    measured[0]?.width ?? 0,
    measured[2]?.width ?? 0
  );
  const topRowHeight = Math.max(
    measured[0]?.height ?? 0,
    measured[1]?.height ?? 0
  );

  measured.forEach((item, idx) => {
    const qCol = idx % 2;
    const qRow = Math.floor(idx / 2);
    const startX = qCol === 0 ? 0 : leftColWidth + QUAD_GAP_X;
    const startY = qRow === 0 ? 0 : topRowHeight + QUAD_GAP_Y;

    groupLabels.push({
      id: `group-${item.sec.id}`,
      name: `${item.sec.name} (${item.sec.formulas.length})`,
      swatchHex: item.sec.swatchHex,
      x: startX,
      y: startY - 110,
    });

    item.sec.formulas.forEach((f, fIdx) => {
      const col = fIdx % item.cols;
      const row = Math.floor(fIdx / item.cols);
      const staggerY = col % 2 === 1 ? 14 : -14;
      positions[f.id] = {
        x: Math.round(startX + col * SEC_COL_PITCH),
        y: Math.round(startY + row * SEC_ROW_PITCH + staggerY),
        indexInDomain: ATLAS_LAYOUT.positions[f.id]?.indexInDomain ?? 0,
      };
    });
  });

  return { positions, groupLabels };
}

function getQuantityBucketId(f: FormulaDefinition): string {
  const tv = f.variables.find((v) => v.id === f.defaultTarget);
  const fam = tv?.unitFamily ?? "none";
  if (["energy", "power", "entropy", "heatFlux"].includes(fam)) {
    return "energy-power";
  }
  if (
    [
      "force",
      "momentum",
      "torque",
      "angularMomentum",
      "momentOfInertia",
    ].includes(fam)
  ) {
    return "forces-inertia";
  }
  if (
    [
      "velocity",
      "length",
      "acceleration",
      "time",
      "angularVelocity",
      "frequency",
      "angle",
    ].includes(fam)
  ) {
    return "motion-waves";
  }
  return "pressure-fields";
}

function getStructureBucketId(f: FormulaDefinition): string {
  const lx = f.forms[f.defaultTarget].latex;
  if (/\\sqrt|\\sin|\\cos|\\tan|\\arcsin|\\log|\\ln/.test(lx)) {
    return "roots-trig";
  }
  if (/\^2|\^4/.test(lx)) {
    return "powers";
  }
  if (/\\frac|\+|-/.test(lx)) {
    return "ratios-balances";
  }
  return "products";
}

function computeAllAtlasViews(): Record<AtlasLayoutMode, ComputedAtlasView> {
  const domainGroupLabels: LayoutGroupLabel[] = ATLAS_LAYOUT.continentBounds.map(
    (cb) => ({
      id: `continent-${cb.domainId}`,
      name: DOMAIN_MAP[cb.domainId].name,
      swatchHex: getFormulaGradient(cb.domainId, cb.domainId, 1).swatchHex,
      x: cb.x + 90,
      y: cb.y + 38,
    })
  );

  // Build undirected degrees for centrality view
  const adj = new Map<string, Set<string>>();
  for (const f of FORMULAS) adj.set(f.id, new Set());
  for (const f of FORMULAS) {
    for (const targetId of f.coOccursWith) {
      if (adj.has(targetId)) {
        adj.get(f.id)!.add(targetId);
        adj.get(targetId)!.add(f.id);
      }
    }
  }
  const degreeOf = (id: string) => adj.get(id)?.size ?? 0;

  const quantityLayout = buildSectionedLayout(
    [
      {
        id: "energy-power",
        name: "Energia, praca i moc",
        swatchHex: "#111111",
        formulas: FORMULAS.filter((f) => getQuantityBucketId(f) === "energy-power"),
      },
      {
        id: "forces-inertia",
        name: "Siły, pęd i bezwładność",
        swatchHex: "#444442",
        formulas: FORMULAS.filter(
          (f) => getQuantityBucketId(f) === "forces-inertia"
        ),
      },
      {
        id: "motion-waves",
        name: "Ruch, czas i fale",
        swatchHex: "#666664",
        formulas: FORMULAS.filter((f) => getQuantityBucketId(f) === "motion-waves"),
      },
      {
        id: "pressure-fields",
        name: "Ciśnienie, pola i obwody",
        swatchHex: "#8C8C88",
        formulas: FORMULAS.filter(
          (f) => getQuantityBucketId(f) === "pressure-fields"
        ),
      },
    ],
    { layout: "quadrants" }
  );

  const byDegreeDesc = (a: FormulaDefinition, b: FormulaDefinition) =>
    degreeOf(b.id) - degreeOf(a.id) || a.id.localeCompare(b.id);

  const centralityLayout = buildSectionedLayout(
    [
      {
        id: "tier-hub",
        name: "Rdzeń fizyki · najczęstsze (6+ powiązań)",
        swatchHex: "#111111",
        formulas: FORMULAS.filter((f) => degreeOf(f.id) >= 6).sort(byDegreeDesc),
      },
      {
        id: "tier-bridge",
        name: "Częste pomosty między działami (4–5 powiązań)",
        swatchHex: "#444442",
        formulas: FORMULAS.filter(
          (f) => degreeOf(f.id) >= 4 && degreeOf(f.id) <= 5
        ).sort(byDegreeDesc),
      },
      {
        id: "tier-core",
        name: "Wzory bazowe (3 powiązania)",
        swatchHex: "#666664",
        formulas: FORMULAS.filter((f) => degreeOf(f.id) === 3).sort(byDegreeDesc),
      },
      {
        id: "tier-spec",
        name: "Wzory specjalistyczne (1–2 powiązania)",
        swatchHex: "#8C8C88",
        formulas: FORMULAS.filter((f) => degreeOf(f.id) <= 2).sort(byDegreeDesc),
      },
    ],
    { layout: "tiers" }
  );

  const structureLayout = buildSectionedLayout(
    [
      {
        id: "products",
        name: "Proste proporcjonalności (iloczyny)",
        swatchHex: "#111111",
        formulas: FORMULAS.filter((f) => getStructureBucketId(f) === "products"),
      },
      {
        id: "ratios-balances",
        name: "Ilorazy, sumy i bilanse",
        swatchHex: "#444442",
        formulas: FORMULAS.filter(
          (f) => getStructureBucketId(f) === "ratios-balances"
        ),
      },
      {
        id: "powers",
        name: "Zależności kwadratowe i potęgowe",
        swatchHex: "#666664",
        formulas: FORMULAS.filter((f) => getStructureBucketId(f) === "powers"),
      },
      {
        id: "roots-trig",
        name: "Pierwiastki, trygonometria i logarytmy",
        swatchHex: "#8C8C88",
        formulas: FORMULAS.filter(
          (f) => getStructureBucketId(f) === "roots-trig"
        ),
      },
    ],
    { layout: "quadrants" }
  );

  return {
    domains: {
      mode: "domains",
      label: "Działy",
      shortDescription: "Klasyczny podział na 8 działów fizyki",
      infoText:
        "Klasyczny podział tematyczny na 8 działów. Kolor karty oznacza dział, a wzory pomostowe są wysunięte w stronę sąsiednich działów.",
      positions: ATLAS_LAYOUT.positions,
      groupLabels: domainGroupLabels,
    },
    "co-occurrence": {
      mode: "co-occurrence",
      label: "Powiązania",
      shortDescription: "Im częściej używane razem, tym bliżej siebie",
      infoText:
        "Układ przestrzenny bez linii — im częściej dwa wzory występują razem w zadaniach (nawet z różnych działów), tym bliżej siebie leżą. Kliknij dowolny wzór, aby podejrzeć jego połączenia.",
      positions: CO_OCCURRENCE_LAYOUT.positions,
      groupLabels: [],
    },
    quantity: {
      mode: "quantity",
      label: "Szukana wielkość",
      shortDescription: "Grupowanie według tego, co wzór wylicza",
      infoText:
        "Wzory pogrupowane po szukanej wielkości fizycznej (energia i moc, siły i pęd, ruch i fale, ciśnienie oraz pola) — przydatne, gdy wiesz, co masz policzyć w zadaniu.",
      positions: quantityLayout.positions,
      groupLabels: quantityLayout.groupLabels,
    },
    centrality: {
      mode: "centrality",
      label: "Częstość w zadaniach",
      shortDescription: "Od 9 kluczowych fundamentów po specjalizacje",
      infoText:
        "4 poziomy ważności od góry do dołu według liczby powiązań z innymi wzorami — od 9 najbardziej uniwersalnych wzorów rdzeniowych po wzory specjalistyczne.",
      positions: centralityLayout.positions,
      groupLabels: centralityLayout.groupLabels,
    },
    structure: {
      mode: "structure",
      label: "Struktura matematyczna",
      shortDescription: "Podział według kształtu i skalowania wzoru",
      infoText:
        "Wzory pogrupowane według charakteru matematycznego (liniowe iloczyny, bilanse i ilorazy, potęgi oraz pierwiastki i funkcje trygonometryczne) — ułatwia wyczucie, jak wynik skaluje się ze zmianą danych.",
      positions: structureLayout.positions,
      groupLabels: structureLayout.groupLabels,
    },
  };
}

export const ATLAS_VIEWS = computeAllAtlasViews();
export const ATLAS_VIEW_LIST: ComputedAtlasView[] = [
  ATLAS_VIEWS.domains,
  ATLAS_VIEWS["co-occurrence"],
  ATLAS_VIEWS.quantity,
  ATLAS_VIEWS.centrality,
  ATLAS_VIEWS.structure,
];
