import { FORMULAS, FORMULA_MAP } from "@/data/formulas";

function buildUndirectedAdjacency(): Map<string, Set<string>> {
  const adj = new Map<string, Set<string>>();
  for (const f of FORMULAS) {
    adj.set(f.id, new Set<string>());
  }
  for (const f of FORMULAS) {
    for (const neighborId of f.coOccursWith) {
      if (!FORMULA_MAP[neighborId] || neighborId === f.id) continue;
      adj.get(f.id)?.add(neighborId);
      adj.get(neighborId)?.add(f.id);
    }
  }
  return adj;
}

const UNDIRECTED_ADJACENCY = buildUndirectedAdjacency();

export function pickRandomFormulaSet(
  count?: number,
  rng: () => number = Math.random
): string[] {
  const targetCount = Math.max(
    1,
    Math.min(
      FORMULAS.length,
      count ?? (rng() < 0.55 ? 2 : 3)
    )
  );

  const seed = FORMULAS[Math.floor(rng() * FORMULAS.length)];
  const picked: string[] = [seed.id];
  const pickedSet = new Set<string>(picked);

  while (picked.length < targetCount) {
    const frontierSet = new Set<string>();
    for (const id of picked) {
      const neighbors = UNDIRECTED_ADJACENCY.get(id);
      if (!neighbors) continue;
      for (const nId of neighbors) {
        if (!pickedSet.has(nId)) {
          frontierSet.add(nId);
        }
      }
    }

    let pool = Array.from(frontierSet);
    if (pool.length === 0) {
      pool = FORMULAS.filter(
        (f) => f.domainId === seed.domainId && !pickedSet.has(f.id)
      ).map((f) => f.id);
    }
    if (pool.length === 0) {
      pool = FORMULAS.filter((f) => !pickedSet.has(f.id)).map((f) => f.id);
    }
    if (pool.length === 0) break;

    const nextId = pool[Math.floor(rng() * pool.length)];
    picked.push(nextId);
    pickedSet.add(nextId);
  }

  return picked;
}
