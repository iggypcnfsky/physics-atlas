import { FORMULA_MAP, getDefaultSIValues } from "@/data/formulas";
import { evaluateModelingGraph } from "@/lib/modeling-engine";
import {
  UNIT_FAMILIES,
  formatPhysicsNumber,
  getUnitOptions,
} from "@/lib/units";
import type {
  DomainId,
  FormulaDefinition,
  FormulaVariable,
  GeneratedProblem,
  ModelingNodeInstance,
  UnitFamily,
  VariableLink,
} from "@/types/physics";

export interface BuiltSolutionStep {
  stepNumber: number;
  instanceId: string;
  formulaId: string;
  formulaName: string;
  domainId: DomainId;
  latex: string;
  targetVar: string;
  targetSymbolLatex: string;
  inputs: {
    varId: string;
    symbolLatex: string;
    label: string;
    valueText: string;
    fromStepNumber?: number;
  }[];
  outputSI: number | null;
  outputText: string;
  explanation: string;
}

export interface BuiltSolution {
  instances: ModelingNodeInstance[];
  links: VariableLink[];
  finalNodeId: string | null;
  steps: BuiltSolutionStep[];
}

const UNIT_ALIASES: Record<string, string> = {
  deg: "°",
  stopni: "°",
  stopnie: "°",
  c: "°c",
  l: "dm³ (L)",
  dm3: "dm³ (L)",
  "dm^3": "dm³ (L)",
  cm3: "cm³",
  "cm^3": "cm³",
  cm2: "cm²",
  "cm^2": "cm²",
  mm2: "mm²",
  "mm^2": "mm²",
  rpm: "obr/min",
  "g/cm3": "g/cm³",
  "g/cm^3": "g/cm³",
  kohm: "kΩ",
  mohm: "MΩ",
  ohm: "Ω",
  uf: "μF",
  uc: "μC",
  "m/s2": "m/s²",
  "m/s^2": "m/s²",
  "rad/s2": "rad/s²",
  "rad/s^2": "rad/s²",
};

export function convertUnitStringToSI(
  value: number,
  unitStr: string,
  unitFamily: UnitFamily
): number {
  const options = UNIT_FAMILIES[unitFamily] ?? UNIT_FAMILIES.none;
  const raw = unitStr.trim().replace(/^\[|\]$/g, "");
  const normalized = raw.toLowerCase().replace(/\s+/g, "");
  const aliased = UNIT_ALIASES[normalized] ?? raw;
  const aliasedLower = aliased.toLowerCase();

  const match = options.find((opt) => {
    const optLower = opt.label.toLowerCase();
    const optCompact = optLower.replace(/\s+/g, "");
    return (
      optLower === aliasedLower ||
      optCompact === normalized ||
      opt.label === aliased
    );
  });

  if (match) {
    return match.toSI(value);
  }
  return options[0].toSI(value);
}

const LATEX_SYMBOL_ALIASES: Record<string, string> = {
  alpha: "alpha",
  beta: "beta",
  gamma: "gamma",
  delta: "delta",
  theta: "theta",
  phi: "phi",
  dphi: "dphi",
  deltaphi: "dphi",
  deltat: "dt",
  deltav: "dv",
  deltau: "du",
  rho: "rho",
  rhoe: "rhoe",
  omega: "omega",
  varepsilon: "eps",
  epsilon: "eps",
  lambda: "lambda",
  mu: "mu",
  eta: "eta",
  etac: "etac",
  bigphi: "phi",
  phib: "phib",
  v0: "v0",
  vi: "vi",
  vmax: "vmax",
  ad: "ad",
  fd: "fd",
  fs: "fs",
  fg: "fg",
  fw: "fw",
  ek: "ek",
  ep: "ep",
  eps: "eps",
  eko: "eko",
  esr: "esr",
  ec: "ec",
  fe: "fe",
  fl: "fl",
  fb: "fb",
  ph: "ph",
  pd: "pd",
  wu: "wu",
  wc: "wc",
  cd: "cd",
  kb: "kb",
  ke: "ke",
};

function normalizeSymbol(raw: string): string {
  const stripped = raw
    .replace(/\\text\{[^}]*\}/g, (m) => m.slice(6, -1))
    .replace(/\\Delta\s*/g, "delta")
    .replace(/\\Phi/g, "Phi")
    .replace(/\\[a-zA-Z]+/g, (m) => m.slice(1))
    .replace(/[{}_\s^]/g, "")
    .toLowerCase();
  return LATEX_SYMBOL_ALIASES[stripped] ?? stripped;
}

function variableMatchesSymbol(v: FormulaVariable, rawSymbol: string): boolean {
  const targetNorm = normalizeSymbol(rawSymbol);
  if (!targetNorm) return false;
  return (
    normalizeSymbol(v.id) === targetNorm ||
    normalizeSymbol(v.symbolLatex) === targetNorm
  );
}

function buildStepsSummary(
  instances: ModelingNodeInstance[],
  links: VariableLink[],
  stepExplanations: Record<string, string>
): BuiltSolution | null {
  if (instances.length === 0) return null;
  const evalResult = evaluateModelingGraph(instances, links);
  if (evalResult.hasCycle) return null;

  const instanceIndexMap = new Map(
    instances.map((inst, idx) => [inst.instanceId, idx])
  );
  const linkByTarget = new Map<string, VariableLink>();
  for (const l of links) {
    linkByTarget.set(`${l.targetNodeId}::${l.targetVar}`, l);
  }

  const steps: BuiltSolutionStep[] = [];
  for (let idx = 0; idx < instances.length; idx++) {
    const inst = instances[idx];
    const formula = FORMULA_MAP[inst.formulaId];
    if (!formula) return null;

    const nodeEval = evalResult.nodes[inst.instanceId];
    const outputSI = nodeEval?.outputSI ?? null;
    if (outputSI === null || !Number.isFinite(outputSI)) return null;

    const targetVarDef = formula.variables.find((v) => v.id === inst.targetVar);
    const targetUnit = targetVarDef
      ? getUnitOptions(targetVarDef.unitFamily)[0].label
      : "";
    const form =
      formula.forms[inst.targetVar] ?? formula.forms[formula.defaultTarget];

    const inputs = formula.variables
      .filter((v) => v.id !== inst.targetVar)
      .map((v) => {
        const incoming = linkByTarget.get(`${inst.instanceId}::${v.id}`);
        const baseUnit = getUnitOptions(v.unitFamily)[0].label;
        const unitSuffix = baseUnit === "—" ? "" : ` ${baseUnit}`;
        const val =
          nodeEval?.effectiveSI?.[v.id] ?? inst.manualSI[v.id] ?? v.defaultSI;
        const fromIdx = incoming
          ? instanceIndexMap.get(incoming.sourceNodeId)
          : undefined;
        return {
          varId: v.id,
          symbolLatex: v.symbolLatex,
          label: v.name,
          valueText: `${formatPhysicsNumber(val)}${unitSuffix}`,
          fromStepNumber: fromIdx !== undefined ? fromIdx + 1 : undefined,
        };
      });

    const outSuffix = targetUnit === "—" ? "" : ` ${targetUnit}`;
    steps.push({
      stepNumber: idx + 1,
      instanceId: inst.instanceId,
      formulaId: formula.id,
      formulaName: formula.name,
      domainId: formula.domainId,
      latex: form.latex,
      targetVar: inst.targetVar,
      targetSymbolLatex: targetVarDef?.symbolLatex ?? inst.targetVar,
      inputs,
      outputSI,
      outputText: `${formatPhysicsNumber(outputSI)}${outSuffix}`,
      explanation:
        stepExplanations[inst.instanceId] ??
        `Obliczamy wielkość ${targetVarDef?.name ?? inst.targetVar} ze wzoru „${formula.name}”.`,
    });
  }

  return {
    instances,
    links,
    finalNodeId: instances[instances.length - 1]?.instanceId ?? null,
    steps,
  };
}

function buildFromBlueprints(problem: GeneratedProblem): BuiltSolution | null {
  const blueprints = problem.solutionSteps;
  if (!blueprints || blueprints.length === 0) return null;

  const instances: ModelingNodeInstance[] = [];
  const links: VariableLink[] = [];
  const explanations: Record<string, string> = {};

  for (let idx = 0; idx < blueprints.length; idx++) {
    const bp = blueprints[idx];
    const formula = FORMULA_MAP[bp.formulaId];
    if (!formula) return null;
    const targetVar = formula.forms[bp.targetVar]
      ? bp.targetVar
      : formula.defaultTarget;
    const instanceId = `sol-${idx}-${formula.id}`;
    const manualSI = {
      ...getDefaultSIValues(formula),
      ...(bp.inputsSI ?? {}),
    };

    instances.push({
      instanceId,
      formulaId: formula.id,
      targetVar,
      manualSI,
      position: {
        x: 60 + idx * 450,
        y: 90 + (idx % 2) * 70,
      },
    });
    explanations[instanceId] = bp.explanation;

    for (const lf of bp.linksFrom ?? []) {
      const src = instances[lf.fromStepIndex];
      if (!src || lf.targetVar === targetVar) continue;
      links.push({
        id: `edge-sol-${lf.fromStepIndex}-${idx}-${lf.targetVar}`,
        sourceNodeId: src.instanceId,
        targetNodeId: instanceId,
        targetVar: lf.targetVar,
      });
    }
  }

  return buildStepsSummary(instances, links, explanations);
}

interface ProducerRecord {
  instanceId: string;
  stepNumber: number;
  symbol: string;
  unitFamily: UnitFamily;
}

function findMatchingGiven(
  v: FormulaVariable,
  givenValues: GeneratedProblem["givenValues"]
): { siValue: number; rawLabel: string } | null {
  const exact = givenValues.find((gv) => variableMatchesSymbol(v, gv.symbol));
  if (exact && Number.isFinite(exact.value)) {
    return {
      siValue: convertUnitStringToSI(exact.value, exact.unit, v.unitFamily),
      rawLabel: `${exact.value} ${exact.unit}`.trim(),
    };
  }
  return null;
}

function findMatchingProducer(
  v: FormulaVariable,
  producers: ProducerRecord[]
): ProducerRecord | null {
  const bySymbol = producers.find((p) => variableMatchesSymbol(v, p.symbol));
  if (bySymbol) return bySymbol;

  if (v.unitFamily !== "none") {
    const byFamily = producers.filter((p) => p.unitFamily === v.unitFamily);
    if (byFamily.length === 1) return byFamily[0];
  }
  return null;
}

function pickFormulaTargetVar(
  formula: FormulaDefinition,
  givenValues: GeneratedProblem["givenValues"],
  producers: ProducerRecord[],
  preferredSymbol?: string
): string {
  if (preferredSymbol) {
    const byTarget = formula.variables.find(
      (v) => !v.isConstant && variableMatchesSymbol(v, preferredSymbol)
    );
    if (byTarget && formula.forms[byTarget.id]) return byTarget.id;
  }

  const unknowns = formula.variables.filter(
    (v) =>
      !v.isConstant &&
      !findMatchingGiven(v, givenValues) &&
      !findMatchingProducer(v, producers) &&
      Boolean(formula.forms[v.id])
  );
  if (unknowns.length === 1) return unknowns[0].id;
  if (unknowns.length > 1) {
    const defInUnknowns = unknowns.find((v) => v.id === formula.defaultTarget);
    return defInUnknowns ? defInUnknowns.id : unknowns[0].id;
  }
  return formula.defaultTarget;
}

function buildDeterministicFallback(problem: GeneratedProblem): BuiltSolution {
  const validFormulas = problem.canonicalFormulaIds
    .map((id) => FORMULA_MAP[id])
    .filter((f): f is FormulaDefinition => Boolean(f));

  if (validFormulas.length === 0) {
    return { instances: [], links: [], finalNodeId: null, steps: [] };
  }

  // Reserve the formula containing the final problem target variable as last step
  let finalIdx = validFormulas.findIndex((f) =>
    f.variables.some(
      (v) => !v.isConstant && variableMatchesSymbol(v, problem.targetVariable.symbol)
    )
  );
  if (finalIdx === -1) {
    finalIdx = validFormulas.length - 1;
  }

  const finalFormula = validFormulas[finalIdx];
  const remaining = validFormulas.filter((_, idx) => idx !== finalIdx);
  const ordered: FormulaDefinition[] = [];
  const producers: ProducerRecord[] = [];

  // Iteratively pick formulas whose unknown count <= 1 given already produced variables
  const pool = [...remaining];
  while (pool.length > 0) {
    let bestPoolIdx = 0;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i];
      const nonConst = cand.variables.filter((v) => !v.isConstant);
      const knownCount = nonConst.filter(
        (v) =>
          findMatchingGiven(v, problem.givenValues) ||
          findMatchingProducer(v, producers)
      ).length;
      const unknownCount = nonConst.length - knownCount;
      const score = (unknownCount <= 1 ? 100 : 0) + knownCount * 10 - i;
      if (score > bestScore) {
        bestScore = score;
        bestPoolIdx = i;
      }
    }

    const [chosen] = pool.splice(bestPoolIdx, 1);
    const tgt = pickFormulaTargetVar(chosen, problem.givenValues, producers);
    const tgtDef = chosen.variables.find((v) => v.id === tgt);
    ordered.push(chosen);
    producers.push({
      instanceId: `sol-${ordered.length - 1}-${chosen.id}`,
      stepNumber: ordered.length,
      symbol: tgtDef?.id ?? tgt,
      unitFamily: tgtDef?.unitFamily ?? "none",
    });
  }

  ordered.push(finalFormula);

  // Build actual instances, links, and Polish instructions in order
  const instances: ModelingNodeInstance[] = [];
  const links: VariableLink[] = [];
  const explanations: Record<string, string> = {};
  const builtProducers: ProducerRecord[] = [];

  for (let idx = 0; idx < ordered.length; idx++) {
    const formula = ordered[idx];
    const isLast = idx === ordered.length - 1;
    const instanceId = `sol-${idx}-${formula.id}`;
    const targetVar = pickFormulaTargetVar(
      formula,
      problem.givenValues,
      builtProducers,
      isLast ? problem.targetVariable.symbol : undefined
    );
    const targetDef = formula.variables.find((v) => v.id === targetVar);
    const manualSI = getDefaultSIValues(formula);
    const stepLinks: { fromStep: number; targetVarName: string }[] = [];

    for (const v of formula.variables) {
      if (v.isConstant || v.id === targetVar) continue;
      const producer = findMatchingProducer(v, builtProducers);
      if (producer) {
        links.push({
          id: `edge-sol-${producer.stepNumber - 1}-${idx}-${v.id}`,
          sourceNodeId: producer.instanceId,
          targetNodeId: instanceId,
          targetVar: v.id,
        });
        stepLinks.push({
          fromStep: producer.stepNumber,
          targetVarName: v.name,
        });
      } else {
        const given = findMatchingGiven(v, problem.givenValues);
        if (given) {
          manualSI[v.id] = given.siValue;
        }
      }
    }

    instances.push({
      instanceId,
      formulaId: formula.id,
      targetVar,
      manualSI,
      position: {
        x: 60 + idx * 450,
        y: 90 + (idx % 2) * 70,
      },
    });

    if (stepLinks.length > 0) {
      const sources = stepLinks
        .map((sl) => `wynik z kroku ${sl.fromStep} (jako ${sl.targetVarName})`)
        .join(" oraz ");
      explanations[instanceId] = isLast
        ? `Krok ${idx + 1}: Dodajemy wzór „${formula.name}”, podpinamy ${sources} i wyznaczamy szukane ${targetDef?.name ?? targetVar}.`
        : `Krok ${idx + 1}: Dodajemy wzór „${formula.name}”, podpinamy ${sources} i obliczamy ${targetDef?.name ?? targetVar}.`;
    } else {
      explanations[instanceId] = isLast
        ? `Krok ${idx + 1}: Podstawiamy dane z treści do wzoru „${formula.name}” i wyznaczamy wynik końcowy (${targetDef?.name ?? targetVar}).`
        : `Krok ${idx + 1}: Wstawiamy wzór „${formula.name}”, wpisujemy dane z treści zadania i wyznaczamy wielkość pośrednią (${targetDef?.name ?? targetVar}).`;
    }

    builtProducers.push({
      instanceId,
      stepNumber: idx + 1,
      symbol: targetDef?.id ?? targetVar,
      unitFamily: targetDef?.unitFamily ?? "none",
    });
  }

  return (
    buildStepsSummary(instances, links, explanations) ?? {
      instances,
      links,
      finalNodeId: instances[instances.length - 1]?.instanceId ?? null,
      steps: [],
    }
  );
}

export function buildProblemSolution(problem: GeneratedProblem): BuiltSolution {
  const fromAI = buildFromBlueprints(problem);
  if (fromAI && fromAI.steps.length > 0) {
    return fromAI;
  }
  return buildDeterministicFallback(problem);
}
