import { DOMAIN_MAP } from "@/data/domains";
import { FORMULA_MAP } from "@/data/formulas";
import type {
  DomainId,
  GeneratedProblem,
  SolutionStepBlueprint,
} from "@/types/physics";

export interface RawAIProblemPayload {
  title?: string;
  statement: string;
  difficulty?: "podstawowy" | "inżynierski" | "wyzwanie";
  givenValues?: {
    symbol: string;
    label: string;
    value: number;
    unit: string;
  }[];
  targetVariable?: { symbol: string; label: string; unit: string };
  expectedAnswer: number;
  canonicalFormulaIds?: string[];
  alternativePaths?: string[][];
  hints?: string[];
  solutionSummary?: string;
  solutionSteps?: SolutionStepBlueprint[];
}

export interface RawAIChatPayload {
  reply?: string;
  highlightFormulaIds?: string[];
  zoomTo?: "none" | "formulas" | "domain";
  focusDomainId?: string | null;
  gameProblem?: RawAIProblemPayload | null;
}

export interface AtlasChatApiResult {
  reply: string;
  highlightFormulaIds: string[];
  zoomTo: "none" | "formulas" | "domain";
  focusDomainId?: DomainId;
  gameProblem: GeneratedProblem | null;
  modelUsed: string;
}

export function sanitizeGeneratedProblem(
  raw: RawAIProblemPayload,
  options: {
    mode: "forward" | "reverse";
    difficulty: "podstawowy" | "inżynierski" | "wyzwanie";
    fallbackFormulaIds?: string[];
    modelUsed: string;
  }
): GeneratedProblem {
  const canonical = (raw.canonicalFormulaIds ?? []).filter((id) =>
    Boolean(FORMULA_MAP[id])
  );
  const validFallback = (options.fallbackFormulaIds ?? []).filter((id) =>
    Boolean(FORMULA_MAP[id])
  );
  const finalCanonical =
    canonical.length > 0
      ? canonical
      : validFallback.length > 0
      ? validFallback
      : ["kin-accel-vel", "dyn-newton2"];

  const cleanAlternatives = (raw.alternativePaths ?? [])
    .map((path) =>
      Array.isArray(path) ? path.filter((id) => Boolean(FORMULA_MAP[id])) : []
    )
    .filter((path) => path.length > 0);

  const sanitizedSteps: SolutionStepBlueprint[] = [];
  if (Array.isArray(raw.solutionSteps)) {
    for (let idx = 0; idx < raw.solutionSteps.length; idx++) {
      const step = raw.solutionSteps[idx];
      if (!step || typeof step.formulaId !== "string") continue;
      const formula = FORMULA_MAP[step.formulaId];
      if (!formula) continue;
      const targetVar =
        typeof step.targetVar === "string" && formula.forms[step.targetVar]
          ? step.targetVar
          : formula.defaultTarget;

      const inputsSI: Record<string, number> = {};
      if (step.inputsSI && typeof step.inputsSI === "object") {
        for (const [k, v] of Object.entries(step.inputsSI)) {
          if (typeof v === "number" && Number.isFinite(v)) {
            inputsSI[k] = v;
          }
        }
      }

      const linksFrom: { fromStepIndex: number; targetVar: string }[] = [];
      if (Array.isArray(step.linksFrom)) {
        for (const lf of step.linksFrom) {
          if (
            lf &&
            typeof lf.fromStepIndex === "number" &&
            Number.isInteger(lf.fromStepIndex) &&
            lf.fromStepIndex >= 0 &&
            lf.fromStepIndex < sanitizedSteps.length &&
            typeof lf.targetVar === "string" &&
            formula.variables.some((v) => v.id === lf.targetVar) &&
            lf.targetVar !== targetVar
          ) {
            linksFrom.push({
              fromStepIndex: lf.fromStepIndex,
              targetVar: lf.targetVar,
            });
          }
        }
      }

      sanitizedSteps.push({
        formulaId: formula.id,
        targetVar,
        inputsSI,
        linksFrom,
        explanation:
          typeof step.explanation === "string" && step.explanation.trim()
            ? step.explanation.trim()
            : `Wyznacz ${targetVar} ze wzoru „${formula.name}”.`,
      });
    }
  }

  const cleanGiven = Array.isArray(raw.givenValues)
    ? raw.givenValues.filter(
        (gv) =>
          gv &&
          typeof gv.symbol === "string" &&
          typeof gv.label === "string" &&
          typeof gv.value === "number" &&
          Number.isFinite(gv.value) &&
          typeof gv.unit === "string"
      )
    : [];

  const cleanHints = Array.isArray(raw.hints)
    ? raw.hints.filter((h): h is string => typeof h === "string" && h.trim().length > 0)
    : [];

  const domainIds = Array.from(
    new Set(
      finalCanonical
        .map((id) => FORMULA_MAP[id]?.domainId)
        .filter((d): d is DomainId => Boolean(d))
    )
  );

  const expectedNum = Number(raw.expectedAnswer);

  return {
    id: `prob-${crypto.randomUUID().slice(0, 12)}`,
    mode: options.mode,
    difficulty: options.difficulty,
    domainIds,
    title:
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.trim()
        : "Zadanie z fizyki",
    statement: raw.statement.trim(),
    givenValues: cleanGiven,
    targetVariable:
      raw.targetVariable &&
      typeof raw.targetVariable.symbol === "string" &&
      typeof raw.targetVariable.label === "string" &&
      typeof raw.targetVariable.unit === "string"
        ? raw.targetVariable
        : {
            symbol: "x",
            label: "Szukana wartość",
            unit: "SI",
          },
    expectedAnswer: Number.isFinite(expectedNum) ? expectedNum : 0,
    canonicalFormulaIds: finalCanonical,
    alternativePaths: cleanAlternatives,
    hints: cleanHints,
    solutionSummary:
      typeof raw.solutionSummary === "string" ? raw.solutionSummary.trim() : "",
    solutionSteps: sanitizedSteps.length > 0 ? sanitizedSteps : undefined,
    modelUsed: options.modelUsed,
    createdAt: new Date().toISOString(),
  };
}

export function sanitizeAtlasChatResponse(
  raw: RawAIChatPayload,
  modelUsed: string
): AtlasChatApiResult {
  const validHighlights = Array.from(
    new Set(
      (Array.isArray(raw.highlightFormulaIds)
        ? raw.highlightFormulaIds
        : []
      ).filter((id): id is string => typeof id === "string" && Boolean(FORMULA_MAP[id]))
    )
  );

  const rawDomain =
    typeof raw.focusDomainId === "string" ? raw.focusDomainId : undefined;
  const focusDomainId =
    rawDomain && DOMAIN_MAP[rawDomain as DomainId]
      ? (rawDomain as DomainId)
      : undefined;

  let gameProblem: GeneratedProblem | null = null;
  if (
    raw.gameProblem &&
    typeof raw.gameProblem === "object" &&
    typeof raw.gameProblem.statement === "string" &&
    raw.gameProblem.statement.trim().length > 0
  ) {
    const rawDiff = raw.gameProblem.difficulty;
    const difficulty =
      rawDiff === "podstawowy" ||
      rawDiff === "inżynierski" ||
      rawDiff === "wyzwanie"
        ? rawDiff
        : "inżynierski";

    gameProblem = sanitizeGeneratedProblem(raw.gameProblem, {
      mode: "reverse",
      difficulty,
      fallbackFormulaIds: validHighlights,
      modelUsed,
    });
  }

  const finalHighlights =
    validHighlights.length > 0
      ? validHighlights
      : gameProblem
      ? gameProblem.canonicalFormulaIds
      : [];

  let zoomTo: "none" | "formulas" | "domain" = "none";
  if (raw.zoomTo === "domain" && focusDomainId) {
    zoomTo = "domain";
  } else if (
    (raw.zoomTo === "formulas" || raw.zoomTo === undefined) &&
    finalHighlights.length > 0
  ) {
    zoomTo = "formulas";
  }

  const reply =
    typeof raw.reply === "string" && raw.reply.trim()
      ? raw.reply.trim()
      : finalHighlights.length > 0
      ? "Wskazałem odpowiednie wzory na mapie fizyki."
      : "W czym mogę pomóc przy tym zadaniu z fizyki?";

  return {
    reply,
    highlightFormulaIds: finalHighlights,
    zoomTo,
    ...(focusDomainId ? { focusDomainId } : {}),
    gameProblem,
    modelUsed,
  };
}
