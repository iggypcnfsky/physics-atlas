import { FORMULAS } from "@/data/formulas";
import type {
  FormulaDefinition,
  FormulaVariable,
  UnitFamily,
} from "@/types/physics";

export interface VariableSubstitution {
  id: string;
  fromVarIds: string[];
  fromUnitFamily: UnitFamily;
  label: string;
  exprLatex: string;
  newSymbolLatex: string;
  newName: string;
  newUnitFamily: UnitFamily;
  defaultNewSI: number;
  toOriginalSI: (u: number) => number | null;
  fromOriginalSI: (v: number) => number | null;
  invertTargetLatex: (rhsLatex: string) => string;
}

const TWO_PI = 2 * Math.PI;

export const VARIABLE_SUBSTITUTIONS: VariableSubstitution[] = [
  {
    id: "T->f",
    fromVarIds: ["T"],
    fromUnitFamily: "time",
    label: "T → 1/f",
    exprLatex: "\\frac{1}{f}",
    newSymbolLatex: "f",
    newName: "Częstotliwość",
    newUnitFamily: "frequency",
    defaultNewSI: 1,
    toOriginalSI: (f) => (Math.abs(f) < 1e-12 ? null : 1 / f),
    fromOriginalSI: (T) => (Math.abs(T) < 1e-12 ? null : 1 / T),
    invertTargetLatex: (rhs) => `f = \\frac{1}{${rhs}}`,
  },
  {
    id: "T->omega",
    fromVarIds: ["T"],
    fromUnitFamily: "time",
    label: "T → 2π/ω",
    exprLatex: "\\frac{2\\pi}{\\omega}",
    newSymbolLatex: "\\omega",
    newName: "Częstość kołowa",
    newUnitFamily: "angularVelocity",
    defaultNewSI: 6.2832,
    toOriginalSI: (w) => (Math.abs(w) < 1e-12 ? null : TWO_PI / w),
    fromOriginalSI: (T) => (Math.abs(T) < 1e-12 ? null : TWO_PI / T),
    invertTargetLatex: (rhs) => `\\omega = \\frac{2\\pi}{${rhs}}`,
  },
  {
    id: "f->T",
    fromVarIds: ["f"],
    fromUnitFamily: "frequency",
    label: "f → 1/T",
    exprLatex: "\\frac{1}{T}",
    newSymbolLatex: "T",
    newName: "Okres",
    newUnitFamily: "time",
    defaultNewSI: 1,
    toOriginalSI: (T) => (Math.abs(T) < 1e-12 ? null : 1 / T),
    fromOriginalSI: (f) => (Math.abs(f) < 1e-12 ? null : 1 / f),
    invertTargetLatex: (rhs) => `T = \\frac{1}{${rhs}}`,
  },
  {
    id: "f->omega",
    fromVarIds: ["f"],
    fromUnitFamily: "frequency",
    label: "f → ω/(2π)",
    exprLatex: "\\frac{\\omega}{2\\pi}",
    newSymbolLatex: "\\omega",
    newName: "Częstość kołowa",
    newUnitFamily: "angularVelocity",
    defaultNewSI: 6.2832,
    toOriginalSI: (w) => w / TWO_PI,
    fromOriginalSI: (f) => TWO_PI * f,
    invertTargetLatex: (rhs) => `\\omega = 2\\pi\\left(${rhs}\\right)`,
  },
  {
    id: "omega->f",
    fromVarIds: ["omega"],
    fromUnitFamily: "angularVelocity",
    label: "ω → 2πf",
    exprLatex: "2\\pi f",
    newSymbolLatex: "f",
    newName: "Częstotliwość",
    newUnitFamily: "frequency",
    defaultNewSI: 1,
    toOriginalSI: (f) => TWO_PI * f,
    fromOriginalSI: (w) => w / TWO_PI,
    invertTargetLatex: (rhs) => `f = \\frac{${rhs}}{2\\pi}`,
  },
  {
    id: "omega->T",
    fromVarIds: ["omega"],
    fromUnitFamily: "angularVelocity",
    label: "ω → 2π/T",
    exprLatex: "\\frac{2\\pi}{T}",
    newSymbolLatex: "T",
    newName: "Okres",
    newUnitFamily: "time",
    defaultNewSI: 1,
    toOriginalSI: (T) => (Math.abs(T) < 1e-12 ? null : TWO_PI / T),
    fromOriginalSI: (w) => (Math.abs(w) < 1e-12 ? null : TWO_PI / w),
    invertTargetLatex: (rhs) => `T = \\frac{2\\pi}{${rhs}}`,
  },
  {
    id: "r->D",
    fromVarIds: ["r"],
    fromUnitFamily: "length",
    label: "r → D/2",
    exprLatex: "\\frac{D}{2}",
    newSymbolLatex: "D",
    newName: "Średnica",
    newUnitFamily: "length",
    defaultNewSI: 1,
    toOriginalSI: (D) => D / 2,
    fromOriginalSI: (r) => r * 2,
    invertTargetLatex: (rhs) => `D = 2\\left(${rhs}\\right)`,
  },
  {
    id: "D->r",
    fromVarIds: ["D"],
    fromUnitFamily: "length",
    label: "D → 2r",
    exprLatex: "2r",
    newSymbolLatex: "r",
    newName: "Promień",
    newUnitFamily: "length",
    defaultNewSI: 0.5,
    toOriginalSI: (r) => r * 2,
    fromOriginalSI: (D) => D / 2,
    invertTargetLatex: (rhs) => `r = \\frac{${rhs}}{2}`,
  },
  {
    id: "S->r",
    fromVarIds: ["S"],
    fromUnitFamily: "area",
    label: "S → πr²",
    exprLatex: "\\pi r^2",
    newSymbolLatex: "r",
    newName: "Promień koła",
    newUnitFamily: "length",
    defaultNewSI: 0.1,
    toOriginalSI: (r) => Math.PI * r * r,
    fromOriginalSI: (S) => (S < 0 ? null : Math.sqrt(S / Math.PI)),
    invertTargetLatex: (rhs) => `r = \\sqrt{\\frac{${rhs}}{\\pi}}`,
  },
  {
    id: "S->D",
    fromVarIds: ["S"],
    fromUnitFamily: "area",
    label: "S → πD²/4",
    exprLatex: "\\frac{\\pi D^2}{4}",
    newSymbolLatex: "D",
    newName: "Średnica koła",
    newUnitFamily: "length",
    defaultNewSI: 0.2,
    toOriginalSI: (D) => (Math.PI * D * D) / 4,
    fromOriginalSI: (S) => (S < 0 ? null : Math.sqrt((4 * S) / Math.PI)),
    invertTargetLatex: (rhs) => `D = \\sqrt{\\frac{4\\left(${rhs}\\right)}{\\pi}}`,
  },
];

const SUBSTITUTION_MAP: Record<string, VariableSubstitution> = Object.fromEntries(
  VARIABLE_SUBSTITUTIONS.map((s) => [s.id, s])
);

export function getSubstitutionById(
  id?: string
): VariableSubstitution | undefined {
  if (!id) return undefined;
  return SUBSTITUTION_MAP[id];
}

export function getSubstitutionsForVariable(
  v: FormulaVariable
): VariableSubstitution[] {
  if (v.isConstant) return [];
  return VARIABLE_SUBSTITUTIONS.filter(
    (s) => s.fromVarIds.includes(v.id) && s.fromUnitFamily === v.unitFamily
  );
}

export function getEffectiveVariableMeta(
  v: FormulaVariable,
  substitutionId?: string
): {
  symbolLatex: string;
  name: string;
  unitFamily: UnitFamily;
  substitution?: VariableSubstitution;
} {
  const sub = getSubstitutionById(substitutionId);
  if (sub && sub.fromUnitFamily === v.unitFamily && sub.fromVarIds.includes(v.id)) {
    return {
      symbolLatex: sub.newSymbolLatex,
      name: `${v.name} (${sub.label})`,
      unitFamily: sub.newUnitFamily,
      substitution: sub,
    };
  }
  return {
    symbolLatex: v.symbolLatex,
    name: v.name,
    unitFamily: v.unitFamily,
  };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replaceLatexToken(
  rhs: string,
  symbolLatex: string,
  replacementLatex: string
): string {
  const sym = symbolLatex.trim();
  const isCommand = sym.startsWith("\\");
  const escaped = escapeRegex(sym);
  // Match standalone symbol outside backslash commands (e.g., avoid matching "T" in "\Delta T" if sym is T? Keep safe!)
  if (isCommand) {
    const regex = new RegExp(`${escaped}(?![A-Za-z])`, "g");
    return rhs.replace(regex, `\\left(${replacementLatex}\\right)`);
  }
  // Single or subscripted ASCII identifier: avoid preceding backslash (like \text) or letter
  const regex = new RegExp(`(?<![\\\\A-Za-z])${escaped}(?![A-Za-z0-9_])`, "g");
  return rhs.replace(regex, `\\left(${replacementLatex}\\right)`);
}

export function getSubstitutedFormLatex(
  formula: FormulaDefinition,
  targetVar: string,
  substitutions?: Record<string, string>
): string {
  const baseLatex =
    (formula.forms[targetVar] ?? formula.forms[formula.defaultTarget])?.latex ??
    "";
  if (!substitutions || Object.keys(substitutions).length === 0) {
    return baseLatex;
  }

  const eqIdx = baseLatex.indexOf("=");
  if (eqIdx === -1) return baseLatex;

  let rhs = baseLatex.slice(eqIdx + 1).trim();

  for (const v of formula.variables) {
    if (v.id === targetVar || v.isConstant) continue;
    const sub = getSubstitutionById(substitutions[v.id]);
    if (!sub || sub.fromUnitFamily !== v.unitFamily) continue;
    rhs = replaceLatexToken(rhs, v.symbolLatex, sub.exprLatex);
  }

  const targetVarDef = formula.variables.find((v) => v.id === targetVar);
  const targetSub = targetVarDef
    ? getSubstitutionById(substitutions[targetVar])
    : undefined;

  if (targetSub && targetVarDef && targetSub.fromUnitFamily === targetVarDef.unitFamily) {
    return targetSub.invertTargetLatex(rhs);
  }

  const lhs = baseLatex.slice(0, eqIdx).trim();
  return `${lhs} = ${rhs}`;
}

export function getCompatibleProducerFormulas(
  v: FormulaVariable,
  excludeFormulaId: string,
  effectiveUnitFamily?: UnitFamily
): FormulaDefinition[] {
  const targetFamily = effectiveUnitFamily ?? v.unitFamily;
  if (targetFamily === "none") return [];

  const exactIdMatches: FormulaDefinition[] = [];
  const familyMatches: FormulaDefinition[] = [];

  for (const f of FORMULAS) {
    if (f.id === excludeFormulaId) continue;
    const solvableVars = f.variables.filter(
      (cand) =>
        !cand.isConstant &&
        cand.unitFamily === targetFamily &&
        Boolean(f.forms[cand.id])
    );
    if (solvableVars.length === 0) continue;

    if (solvableVars.some((cand) => cand.id === v.id)) {
      exactIdMatches.push(f);
    } else {
      familyMatches.push(f);
    }
  }

  return [...exactIdMatches, ...familyMatches].slice(0, 5);
}
