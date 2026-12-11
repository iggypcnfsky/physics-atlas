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

export type AtlasChatAction =
  | {
      type: "open_game";
      label: string;
      problem: GeneratedProblem;
      startEmpty?: boolean;
    }
  | {
      type: "generate_game";
      label: string;
      formulaIds: string[];
      blindSelection?: boolean;
    }
  | {
      type: "focus_formulas";
      label: string;
      formulaIds: string[];
    }
  | {
      type: "focus_domain";
      label: string;
      domainId: DomainId;
    }
  | {
      type: "select_formulas";
      label: string;
      formulaIds: string[];
    }
  | {
      type: "ask_prompt";
      label: string;
      prompt: string;
    };

export interface RawAIChatAction {
  type?: string;
  label?: string;
  problem?: RawAIProblemPayload | null;
  startEmpty?: boolean;
  formulaIds?: string[];
  blindSelection?: boolean;
  domainId?: string;
  prompt?: string;
}

export interface RawAIChatActionsPayload {
  highlightFormulaIds?: string[];
  zoomTo?: "none" | "formulas" | "domain";
  focusDomainId?: string | null;
  gameProblem?: RawAIProblemPayload | null;
  actions?: RawAIChatAction[];
}

export interface AtlasChatActionsResult {
  highlightFormulaIds: string[];
  zoomTo: "none" | "formulas" | "domain";
  focusDomainId?: DomainId;
  actions: AtlasChatAction[];
  gameProblem: GeneratedProblem | null;
  modelUsed: string;
}

export interface RawAIChatPayload extends RawAIChatActionsPayload {
  reply?: string;
}

export interface AtlasChatApiResult extends AtlasChatActionsResult {
  reply: string;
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

function toSanitizedProblem(
  raw: RawAIProblemPayload | null | undefined,
  fallbackFormulaIds: string[],
  modelUsed: string
): GeneratedProblem | null {
  if (
    !raw ||
    typeof raw !== "object" ||
    typeof raw.statement !== "string" ||
    raw.statement.trim().length === 0
  ) {
    return null;
  }
  const rawDiff = raw.difficulty;
  const difficulty =
    rawDiff === "podstawowy" ||
    rawDiff === "inżynierski" ||
    rawDiff === "wyzwanie"
      ? rawDiff
      : "inżynierski";

  return sanitizeGeneratedProblem(raw, {
    mode: "reverse",
    difficulty,
    fallbackFormulaIds,
    modelUsed,
  });
}

function filterValidFormulaIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  return Array.from(
    new Set(
      ids.filter(
        (id): id is string => typeof id === "string" && Boolean(FORMULA_MAP[id])
      )
    )
  );
}

export function sanitizeAtlasChatActions(
  raw: RawAIChatActionsPayload,
  modelUsed: string
): AtlasChatActionsResult {
  const validHighlights = filterValidFormulaIds(raw.highlightFormulaIds);

  const rawDomain =
    typeof raw.focusDomainId === "string" ? raw.focusDomainId : undefined;
  const focusDomainId =
    rawDomain && DOMAIN_MAP[rawDomain as DomainId]
      ? (rawDomain as DomainId)
      : undefined;

  let gameProblem = toSanitizedProblem(
    raw.gameProblem,
    validHighlights,
    modelUsed
  );

  const sanitizedActions: AtlasChatAction[] = [];
  if (Array.isArray(raw.actions)) {
    for (const item of raw.actions) {
      if (sanitizedActions.length >= 4) break;
      if (!item || typeof item !== "object" || typeof item.type !== "string") {
        continue;
      }
      const label =
        typeof item.label === "string" && item.label.trim()
          ? item.label.trim().slice(0, 72)
          : "";

      switch (item.type) {
        case "open_game": {
          const prob =
            toSanitizedProblem(item.problem, validHighlights, modelUsed) ??
            gameProblem;
          if (prob) {
            if (!gameProblem) gameProblem = prob;
            sanitizedActions.push({
              type: "open_game",
              label: label || "Otwórz zadanie w trybie gry",
              problem: prob,
              startEmpty:
                typeof item.startEmpty === "boolean" ? item.startEmpty : true,
            });
          }
          break;
        }
        case "generate_game": {
          const formulaIds = filterValidFormulaIds(item.formulaIds);
          const resolvedIds =
            formulaIds.length > 0 ? formulaIds : validHighlights;
          if (resolvedIds.length > 0) {
            sanitizedActions.push({
              type: "generate_game",
              label: label || "Zrób zadanie w stole modelowym",
              formulaIds: resolvedIds,
              blindSelection: Boolean(item.blindSelection),
            });
          }
          break;
        }
        case "focus_formulas": {
          const formulaIds = filterValidFormulaIds(item.formulaIds);
          if (formulaIds.length > 0) {
            sanitizedActions.push({
              type: "focus_formulas",
              label: label || "Pokaż wzory na mapie",
              formulaIds,
            });
          }
          break;
        }
        case "focus_domain": {
          const dId =
            typeof item.domainId === "string" &&
            DOMAIN_MAP[item.domainId as DomainId]
              ? (item.domainId as DomainId)
              : focusDomainId;
          if (dId) {
            sanitizedActions.push({
              type: "focus_domain",
              label: label || `Pokaż dział: ${DOMAIN_MAP[dId].name}`,
              domainId: dId,
            });
          }
          break;
        }
        case "select_formulas": {
          const formulaIds = filterValidFormulaIds(item.formulaIds);
          if (formulaIds.length > 0) {
            sanitizedActions.push({
              type: "select_formulas",
              label: label || "Zaznacz wzory na mapie",
              formulaIds,
            });
          }
          break;
        }
        case "ask_prompt": {
          const prompt =
            typeof item.prompt === "string" ? item.prompt.trim() : "";
          if (prompt) {
            sanitizedActions.push({
              type: "ask_prompt",
              label: label || prompt.slice(0, 60),
              prompt,
            });
          }
          break;
        }
        default:
          break;
      }
    }
  }

  if (gameProblem && !sanitizedActions.some((a) => a.type === "open_game")) {
    sanitizedActions.unshift({
      type: "open_game",
      label: "Otwórz zadanie w trybie gry",
      problem: gameProblem,
      startEmpty: true,
    });
    if (sanitizedActions.length > 4) {
      sanitizedActions.length = 4;
    }
  }

  const firstActionWithFormulas = sanitizedActions.find(
    (
      a
    ): a is Extract<
      AtlasChatAction,
      { type: "generate_game" | "focus_formulas" | "select_formulas" }
    > =>
      a.type === "generate_game" ||
      a.type === "focus_formulas" ||
      a.type === "select_formulas"
  );

  const finalHighlights =
    validHighlights.length > 0
      ? validHighlights
      : gameProblem
      ? gameProblem.canonicalFormulaIds
      : firstActionWithFormulas
      ? firstActionWithFormulas.formulaIds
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

  return {
    highlightFormulaIds: finalHighlights,
    zoomTo,
    ...(focusDomainId ? { focusDomainId } : {}),
    actions: sanitizedActions,
    gameProblem,
    modelUsed,
  };
}

export function sanitizeAtlasChatResponse(
  raw: RawAIChatPayload,
  modelUsed: string
): AtlasChatApiResult {
  const sanitized = sanitizeAtlasChatActions(raw, modelUsed);
  const reply =
    typeof raw.reply === "string" && raw.reply.trim()
      ? raw.reply.trim()
      : sanitized.highlightFormulaIds.length > 0
      ? "Wskazałem odpowiednie wzory na mapie fizyki."
      : "W czym mogę pomóc przy tym zadaniu z fizyki?";

  return {
    reply,
    ...sanitized,
  };
}
