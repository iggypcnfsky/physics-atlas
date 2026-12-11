import type { GeneratedProblem, Stage1Evaluation, Stage2Evaluation } from "@/types/physics";

const SETTINGS_KEY = "physics_atlas_settings_v1";
const HISTORY_KEY = "physics_atlas_history_v1";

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

const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1017";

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
            stage1: entry.stage1 ?? e.stage1,
            stage2: entry.stage2 ?? e.stage2,
          }
        : e
    );
  } else {
    next = [entry, ...existing].slice(0, 30);
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  }
  return next;
}
