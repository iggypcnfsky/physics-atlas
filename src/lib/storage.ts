import type { ProblemDiagramSpec } from "@/lib/diagram-spec";
import type { GeneratedProblem, Stage1Evaluation, Stage2Evaluation } from "@/types/physics";

const SETTINGS_KEY = "physics_atlas_settings_v1";
const HISTORY_KEY = "physics_atlas_history_v1";
const DIAGRAMS_KEY = "physics_atlas_diagrams_v1";

export interface LocalSettings {
  openRouterKey: string;
  model: string;
}

export interface LocalHistoryEntry {
  problem: GeneratedProblem;
  stage1?: Stage1Evaluation;
  stage2?: Stage2Evaluation;
  updatedAt: string;
}

export interface LocalDiagramRecord {
  diagram: ProblemDiagramSpec;
  updatedAt: number;
}

const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1017";

function isValidDiagramSpec(value: unknown): value is ProblemDiagramSpec {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ProblemDiagramSpec>;
  return Array.isArray(candidate.elements) && candidate.elements.length > 0;
}

export function loadAllLocalDiagrams(): Record<string, LocalDiagramRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(DIAGRAMS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const valid: Record<string, LocalDiagramRecord> = {};
    for (const [id, rec] of Object.entries(parsed)) {
      if (!rec || typeof rec !== "object") continue;
      const typed = rec as Partial<LocalDiagramRecord>;
      if (
        isValidDiagramSpec(typed.diagram) &&
        typeof typed.updatedAt === "number" &&
        Number.isFinite(typed.updatedAt)
      ) {
        valid[id] = { diagram: typed.diagram, updatedAt: typed.updatedAt };
      }
    }
    return valid;
  } catch {
    return {};
  }
}

export function loadLocalDiagram(problemId: string): ProblemDiagramSpec | null {
  if (!problemId) return null;
  const all = loadAllLocalDiagrams();
  return all[problemId]?.diagram ?? null;
}

export function saveLocalDiagram(
  problemId: string,
  diagram: ProblemDiagramSpec
): void {
  if (typeof window === "undefined" || !problemId || !isValidDiagramSpec(diagram)) {
    return;
  }
  const existing = loadAllLocalDiagrams();
  const next: Record<string, LocalDiagramRecord> = {
    ...existing,
    [problemId]: { diagram, updatedAt: Date.now() },
  };
  const entries = Object.entries(next).sort(
    (a, b) => b[1].updatedAt - a[1].updatedAt
  );
  const pruned = Object.fromEntries(entries.slice(0, 50));
  window.localStorage.setItem(DIAGRAMS_KEY, JSON.stringify(pruned));
}

export function loadLocalSettings(): LocalSettings {
  if (typeof window === "undefined") {
    return { openRouterKey: "", model: DEFAULT_MODEL };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { openRouterKey: "", model: DEFAULT_MODEL };
    const parsed = JSON.parse(raw) as Partial<LocalSettings>;
    const storedModel = parsed.model?.trim();
    return {
      openRouterKey: parsed.openRouterKey ?? "",
      model:
        !storedModel || storedModel === "google/gemini-2.5-flash"
          ? DEFAULT_MODEL
          : storedModel,
    };
  } catch {
    return { openRouterKey: "", model: DEFAULT_MODEL };
  }
}

export function saveLocalSettings(settings: LocalSettings): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadLocalHistory(): LocalHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalHistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function upsertLocalHistory(entry: LocalHistoryEntry): LocalHistoryEntry[] {
  const existing = loadLocalHistory();
  const idx = existing.findIndex((e) => e.problem.id === entry.problem.id);
  let next: LocalHistoryEntry[];
  if (idx >= 0) {
    next = existing.map((e, i) =>
      i === idx
        ? {
            ...e,
            ...entry,
            problem: {
              ...e.problem,
              ...entry.problem,
              diagram:
                entry.problem.diagram !== undefined
                  ? entry.problem.diagram
                  : e.problem.diagram,
            },
            stage1: entry.stage1 ?? e.stage1,
            stage2: entry.stage2 ?? e.stage2,
          }
        : e
    );
  } else {
    const cachedDiagram =
      entry.problem.diagram !== undefined
        ? entry.problem.diagram
        : loadLocalDiagram(entry.problem.id) ?? undefined;
    const normalizedEntry: LocalHistoryEntry = {
      ...entry,
      problem: cachedDiagram
        ? { ...entry.problem, diagram: cachedDiagram }
        : entry.problem,
    };
    next = [normalizedEntry, ...existing].slice(0, 30);
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  }
  return next;
}

export function updateLocalHistoryDiagram(
  problemId: string,
  diagram: ProblemDiagramSpec,
  fallbackProblem?: GeneratedProblem
): LocalHistoryEntry[] {
  saveLocalDiagram(problemId, diagram);
  const existing = loadLocalHistory();
  const idx = existing.findIndex((e) => e.problem.id === problemId);
  const now = new Date().toISOString();
  let next: LocalHistoryEntry[];

  if (idx >= 0) {
    next = existing.map((e, i) =>
      i === idx
        ? {
            ...e,
            problem: { ...e.problem, diagram },
            updatedAt: now,
          }
        : e
    );
  } else if (fallbackProblem) {
    next = [
      {
        problem: { ...fallbackProblem, diagram },
        updatedAt: now,
      },
      ...existing,
    ].slice(0, 30);
  } else {
    return existing;
  }

  if (typeof window !== "undefined") {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  }
  return next;
}
