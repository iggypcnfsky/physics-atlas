import { MECHANICS_FORMULAS } from "@/data/formulas-mechanics";
import { FIELDS_FORMULAS } from "@/data/formulas-fields";
import type { FormulaDefinition } from "@/types/physics";

export const FORMULAS: FormulaDefinition[] = [
  ...MECHANICS_FORMULAS,
  ...FIELDS_FORMULAS,
];

export const FORMULA_MAP: Record<string, FormulaDefinition> = Object.fromEntries(
  FORMULAS.map((f) => [f.id, f])
);

export function getFormulaById(id: string): FormulaDefinition | undefined {
  return FORMULA_MAP[id];
}

export function getDefaultSIValues(formula: FormulaDefinition): Record<string, number> {
  const values: Record<string, number> = {};
  for (const v of formula.variables) {
    values[v.id] = v.defaultSI;
  }
  return values;
}

export function computeFormulaTarget(
  formula: FormulaDefinition,
  targetVarId: string,
  siValues: Record<string, number>
): number | null {
  const form = formula.forms[targetVarId] ?? formula.forms[formula.defaultTarget];
  if (!form) return null;
  try {
    const result = form.compute(siValues);
    if (result === null || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

export function getFormulaCatalogSummary(): string {
  return FORMULAS.map((f) => {
    const vars = f.variables.map((v) => `${v.id} (${v.name})`).join(", ");
    return `- id="${f.id}" | dział="${f.domainId}" | nazwa="${f.name}" | wzór="${f.forms[f.defaultTarget].latex}" | zmienne=[${vars}] | warunek="${f.condition}"`;
  }).join("\n");
}
