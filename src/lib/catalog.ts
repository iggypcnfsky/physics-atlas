import type { GeneratedProblem } from "@/types/physics";

/**
 * Selects a random problem from a catalog list, avoiding `excludeId` when multiple problems exist.
 */
export function pickCatalogProblem(
  problems: GeneratedProblem[],
  excludeId?: string | null
): GeneratedProblem | null {
  if (problems.length === 0) return null;
  if (problems.length === 1) return problems[0];

  const pool =
    excludeId && excludeId.trim()
      ? problems.filter((p) => p.id !== excludeId)
      : problems;
  const source = pool.length > 0 ? pool : problems;
  return source[Math.floor(Math.random() * source.length)] ?? source[0];
}
