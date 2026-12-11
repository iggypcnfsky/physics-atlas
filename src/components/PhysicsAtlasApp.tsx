"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Gamepad2,
  History,
  LayoutGrid,
  Lightbulb,
  Network,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ContinentLabelNode } from "@/components/ContinentLabelNode";
import { FormulaCardBody, FormulaNode } from "@/components/FormulaNode";
import { HistorySheet } from "@/components/HistorySheet";
import { Latex } from "@/components/Latex";
import { ModelingLab } from "@/components/ModelingLab";
import { SettingsDialog } from "@/components/SettingsDialog";
import { DOMAINS, DOMAIN_MAP } from "@/data/domains";
import { FORMULAS, FORMULA_MAP } from "@/data/formulas";
import { getFormulaGradient } from "@/lib/gradients";
import { ATLAS_LAYOUT } from "@/lib/layout";
import {
  loadLocalHistory,
  loadLocalSettings,
  upsertLocalHistory,
  type LocalHistoryEntry,
  type LocalSettings,
} from "@/lib/storage";
import type {
  DomainId,
  GeneratedProblem,
  Stage1Evaluation,
  Stage2Evaluation,
} from "@/types/physics";

const nodeTypes = {
  formula: FormulaNode,
  continentLabel: ContinentLabelNode,
};

type AppScreen = "atlas" | "modeling";
type Difficulty = "podstawowy" | "inżynierski" | "wyzwanie";

function AtlasWorkspace() {
  const { fitBounds, setCenter, fitView } = useReactFlow();

  const [screen, setScreen] = useState<AppScreen>("atlas");
  const [mobileView, setMobileView] = useState<"canvas" | "list">("canvas");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [showAllConnections, setShowAllConnections] = useState(false);

  const [difficulty, setDifficulty] = useState<Difficulty>("inżynierski");
  const [activeDomainFilter, setActiveDomainFilter] = useState<DomainId | "all">(
    "all"
  );

  // Game Mode / Problem State
  const [activeProblem, setActiveProblem] = useState<GeneratedProblem | null>(
    null
  );
  const [stage1Eval, setStage1Eval] = useState<Stage1Evaluation | null>(null);
  const [hintsShown, setHintsShown] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [evaluatingStage1, setEvaluatingStage1] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  // Modals & Drawers
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [settings, setSettings] = useState<LocalSettings>({
    openRouterKey: "",
    model: "google/gemini-2.5-flash",
  });
  const [historyEntries, setHistoryEntries] = useState<LocalHistoryEntry[]>(
    []
  );
  const [serverConfig, setServerConfig] = useState({
    hasServerKey: false,
    hasDatabase: false,
    defaultModel: "google/gemini-2.5-flash",
    recommendedModels: [
      {
        id: "google/gemini-2.5-flash",
        label: "Gemini 2.5 Flash (szybki, polecany)",
      },
      {
        id: "anthropic/claude-sonnet-4",
        label: "Claude Sonnet 4 (precyzyjny)",
      },
    ],
  });

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setSettings(loadLocalSettings());
      setHistoryEntries(loadLocalHistory());
    });
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setServerConfig(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Cmd+K / Ctrl+K shortcut for formula search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleTogglePick = useCallback((formulaId: string) => {
    setSelectedIds((prev) =>
      prev.includes(formulaId)
        ? prev.filter((id) => id !== formulaId)
        : [...prev, formulaId]
    );
  }, []);

  const handleExpandChange = useCallback(
    (formulaId: string, expanded: boolean) => {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        if (expanded) next.add(formulaId);
        else next.delete(formulaId);
        return next;
      });
    },
    []
  );

  const highlightedNeighborSet = useMemo(() => {
    if (!focusedId) return new Set<string>();
    const f = FORMULA_MAP[focusedId];
    if (!f) return new Set<string>();
    return new Set([focusedId, ...f.coOccursWith]);
  }, [focusedId]);

  const nodes: Node[] = useMemo(() => {
    const continentNodes: Node[] = ATLAS_LAYOUT.continentBounds.map((cb) => {
      const dom = DOMAIN_MAP[cb.domainId];
      const count = FORMULAS.filter((f) => f.domainId === cb.domainId).length;
      return {
        id: `continent-${cb.domainId}`,
        type: "continentLabel",
        position: { x: cb.x + 80, y: cb.y + 42 },
        draggable: false,
        selectable: false,
        zIndex: 0,
        data: {
          name: dom.name,
          description: dom.description,
          count,
        },
      };
    });

    const formulaNodes: Node[] = FORMULAS.map((f) => {
      const pos = ATLAS_LAYOUT.positions[f.id];
      const isPicked = selectedIds.includes(f.id);
      const isExpanded = expandedIds.has(f.id);
      const isHighlighted = focusedId
        ? highlightedNeighborSet.has(f.id)
        : false;
      const dimmed =
        showAllConnections &&
        Boolean(focusedId) &&
        !highlightedNeighborSet.has(f.id) &&
        !isPicked;

      return {
        id: f.id,
        type: "formula",
        position: { x: pos.x, y: pos.y },
        zIndex: isExpanded ? 60 : isPicked ? 30 : 10,
        draggable: false,
        selectable: true,
        style: { pointerEvents: "all" },
        data: {
          formula: f,
          indexInDomain: pos.indexInDomain,
          isPicked,
          isHighlighted,
          dimmed,
          selectionModeLabel: activeProblem ? "game" : "forward",
          onTogglePick: handleTogglePick,
          onFocusFormula: setFocusedId,
          onExpandChange: handleExpandChange,
        },
      };
    });

    return [...continentNodes, ...formulaNodes];
  }, [
    selectedIds,
    expandedIds,
    focusedId,
    showAllConnections,
    highlightedNeighborSet,
    activeProblem,
    handleTogglePick,
    handleExpandChange,
  ]);

  const edges: Edge[] = useMemo(() => {
    const result: Edge[] = [];
    const seen = new Set<string>();

    const sourceIds = showAllConnections
      ? FORMULAS.map((f) => f.id)
      : focusedId
      ? [focusedId]
      : [];

    for (const srcId of sourceIds) {
      const src = FORMULA_MAP[srcId];
      if (!src) continue;
      for (const targetId of src.coOccursWith) {
        if (!FORMULA_MAP[targetId]) continue;
        const pairKey = [srcId, targetId].sort().join("--");
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);
        const isFocusedEdge = focusedId === srcId || focusedId === targetId;
        result.push({
          id: `co-${pairKey}`,
          source: srcId,
          target: targetId,
          animated: isFocusedEdge,
          style: {
            stroke: isFocusedEdge ? "#111111" : "#9E9E9A",
            strokeWidth: isFocusedEdge ? 1.8 : 1,
            strokeDasharray: "5 5",
            opacity: isFocusedEdge ? 0.85 : 0.35,
          },
        });
      }
    }

    return result;
  }, [showAllConnections, focusedId]);

  const jumpToContinent = (domainId: DomainId) => {
    const bounds = ATLAS_LAYOUT.continentBounds.find(
      (b) => b.domainId === domainId
    );
    if (!bounds) return;
    fitBounds(
      {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      },
      { duration: 500, padding: 0.12 }
    );
  };

  const jumpToFormula = (formulaId: string) => {
    const pos = ATLAS_LAYOUT.positions[formulaId];
    if (!pos) return;
    setCenter(pos.x + 155, pos.y + 96, { zoom: 0.95, duration: 500 });
    setFocusedId(formulaId);
    setSearchOpen(false);
    setSearchQuery("");
  };

  const handleGenerateProblem = async (mode: "forward" | "reverse") => {
    setErrorToast(null);
    setGenerating(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (settings.openRouterKey) {
        headers["x-openrouter-key"] = settings.openRouterKey;
      }
      if (settings.model) {
        headers["x-openrouter-model"] = settings.model;
      }

      const res = await fetch("/api/ai/generate-problem", {
        method: "POST",
        headers,
        body: JSON.stringify({
          mode,
          selectedFormulaIds: mode === "forward" ? selectedIds : [],
          difficulty,
          domainFilter:
            mode === "reverse" && activeDomainFilter !== "all"
              ? activeDomainFilter
              : undefined,
        }),
      });

      const json = (await res.json()) as {
        problem?: GeneratedProblem;
        error?: string;
      };
      if (!res.ok || !json.problem) {
        throw new Error(json.error || "Nie udało się wygenerować zadania.");
      }

      setActiveProblem(json.problem);
      setStage1Eval(null);
      setHintsShown(0);
      setHistoryEntries(
        upsertLocalHistory({
          problem: json.problem,
          updatedAt: new Date().toISOString(),
        })
      );

      if (mode === "forward") {
        // In Forward mode, user already chose formulas; take them straight to Modeling Lab or keep on map
        setScreen("modeling");
      } else {
        // In Reverse Game Mode, clear selections so user must identify formulas on the map
        setSelectedIds([]);
        setScreen("atlas");
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Błąd generowania zadania.";
      setErrorToast(message);
      if (message.includes("Brak klucza OpenRouter")) {
        setSettingsOpen(true);
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleEvaluateStage1 = async () => {
    if (!activeProblem) return;
    setErrorToast(null);
    setEvaluatingStage1(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (settings.openRouterKey) {
        headers["x-openrouter-key"] = settings.openRouterKey;
      }
      if (settings.model) {
        headers["x-openrouter-model"] = settings.model;
      }

      const res = await fetch("/api/ai/evaluate-selection", {
        method: "POST",
        headers,
        body: JSON.stringify({
          problemId: activeProblem.id,
          statement: activeProblem.statement,
          selectedFormulaIds: selectedIds,
          canonicalFormulaIds: activeProblem.canonicalFormulaIds,
          alternativePaths: activeProblem.alternativePaths,
        }),
      });

      const json = (await res.json()) as {
        evaluation?: Stage1Evaluation;
        error?: string;
      };
      if (!res.ok || !json.evaluation) {
        throw new Error(json.error || "Błąd oceny doboru wzorów.");
      }

      setStage1Eval(json.evaluation);
      setHistoryEntries(
        upsertLocalHistory({
          problem: activeProblem,
          stage1: json.evaluation,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch (err) {
      setErrorToast(
        err instanceof Error ? err.message : "Nie udało się ocenić wyboru."
      );
    } finally {
      setEvaluatingStage1(false);
    }
  };

  const handleSaveStage2 = (evalResult: Stage2Evaluation) => {
    if (!activeProblem) return;
    setHistoryEntries(
      upsertLocalHistory({
        problem: activeProblem,
        stage2: evalResult,
        updatedAt: new Date().toISOString(),
      })
    );
  };

  const filteredSearchFormulas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return FORMULAS;
    return FORMULAS.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.subdomain.toLowerCase().includes(q) ||
        DOMAIN_MAP[f.domainId].name.toLowerCase().includes(q) ||
        f.variables.some((v) => v.name.toLowerCase().includes(q))
    );
  }, [searchQuery]);

  if (screen === "modeling" && activeProblem) {
    return (
      <div className="h-screen w-screen overflow-hidden flex flex-col">
        <ModelingLab
          problem={activeProblem}
          initialFormulaIds={
            selectedIds.length > 0
              ? selectedIds
              : activeProblem.canonicalFormulaIds
          }
          openRouterKey={settings.openRouterKey}
          model={settings.model}
          onBackToMap={() => setScreen("atlas")}
          onSaveAttempt={handleSaveStage2}
        />
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#ECECEB] text-[#111111]">
      {/* Top Monochrome Editorial Bar */}
      <header className="absolute top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF]/95 px-3 py-1.5 shadow-sm backdrop-blur-xs">
          <span className="font-semibold text-[14px] px-1">Atlas fizyki</span>
          <span className="text-[#DCDCD9]">|</span>

          <Button
            variant="ghost"
            onClick={() => setSearchOpen(true)}
            className="gap-1.5 px-2.5"
          >
            <Search className="size-4" />
            <span className="hidden sm:inline">Szukaj wzoru (⌘K)</span>
          </Button>

          <Button
            variant={showAllConnections ? "default" : "ghost"}
            onClick={() => setShowAllConnections((s) => !s)}
            className="gap-1.5 px-2.5"
            title="Pokaż sieć powiązań między wzorami"
          >
            <Network className="size-4" />
            <span className="hidden md:inline">Powiązania</span>
          </Button>

          <Button
            variant="ghost"
            onClick={() => fitView({ duration: 500, padding: 0.08 })}
            className="gap-1.5 px-2.5"
            title="Pokaż całą mapę kontynentów"
          >
            <Compass className="size-4" />
            <span className="hidden lg:inline">Cała mapa</span>
          </Button>

          {/* Mobile Canvas / List switch */}
          <Button
            variant="outline"
            onClick={() =>
              setMobileView((v) => (v === "canvas" ? "list" : "canvas"))
            }
            className="md:hidden gap-1.5 px-2.5"
          >
            <LayoutGrid className="size-4" />
            <span>{mobileView === "canvas" ? "Lista" : "Mapa"}</span>
          </Button>
        </div>

        {/* Right Controls: Difficulty + Game Mode + History + Settings */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF]/95 px-3 py-1.5 shadow-sm backdrop-blur-xs">
          <div className="hidden sm:flex items-center gap-1 rounded-lg bg-[#F4F4F2] p-0.5">
            {(["podstawowy", "inżynierski", "wyzwanie"] as Difficulty[]).map(
              (lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDifficulty(lvl)}
                  className={[
                    "rounded-md px-2.5 py-1 text-[14px] cursor-pointer transition-colors",
                    difficulty === lvl
                      ? "bg-[#FFFFFF] font-semibold text-[#111111] shadow-xs"
                      : "text-[#666664] hover:text-[#111111]",
                  ].join(" ")}
                >
                  {lvl}
                </button>
              )
            )}
          </div>

          <Button
            onClick={() => handleGenerateProblem("reverse")}
            disabled={generating}
            className="gap-1.5"
          >
            <Gamepad2 className="size-4" />
            <span>
              {generating ? "Generuję zadanie..." : "Tryb gry: nowe zadanie"}
            </span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setHistoryOpen(true)}
            title="Historia zadań i postępy"
          >
            <History className="size-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSettingsOpen(true)}
            title="Ustawienia OpenRouter i status bazy"
          >
            <Settings className="size-4" />
          </Button>
        </div>
      </header>

      {/* Error Toast */}
      {errorToast && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-xl border border-[#111111] bg-[#FFFFFF] px-4 py-2.5 shadow-md text-[14px]">
          <span>{errorToast}</span>
          <button
            type="button"
            onClick={() => setErrorToast(null)}
            className="cursor-pointer text-[#666664] hover:text-[#111111]"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Floating Game Mode Stage 1 Card */}
      {activeProblem && (
        <aside className="absolute top-20 right-3 z-30 w-[calc(100%-1.5rem)] sm:w-[390px] max-h-[calc(100vh-11rem)] flex flex-col rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF]/96 shadow-lg backdrop-blur-xs">
          <div className="flex items-center justify-between gap-2 border-b border-[#DCDCD9] px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <Gamepad2 className="size-4 shrink-0" />
              <span className="font-semibold truncate">
                {activeProblem.mode === "reverse"
                  ? "Etap 1: wskaż potrzebne wzory"
                  : "Zadanie z wybranych wzorów"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveProblem(null);
                setStage1Eval(null);
                setSelectedIds([]);
              }}
              className="text-[#666664] hover:text-[#111111] cursor-pointer"
              title="Zamknij tryb gry"
            >
              <X className="size-4" />
            </button>
          </div>

          <ScrollArea className="flex-1 p-4">
            <div className="space-y-3 text-[14px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{activeProblem.title}</span>
                <span className="text-[#666664]">
                  {activeProblem.difficulty}
                </span>
              </div>
              <p className="leading-relaxed text-[#111111]/90">
                {activeProblem.statement}
              </p>

              {activeProblem.givenValues.length > 0 && (
                <div className="rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] p-3 space-y-1">
                  {activeProblem.givenValues.map((gv, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-[#666664]">
                        <Latex math={gv.symbol} /> · {gv.label}
                      </span>
                      <span className="font-semibold">
                        {gv.value} {gv.unit}
                      </span>
                    </div>
                  ))}
                  <div className="border-t border-[#DCDCD9] pt-1 flex items-center justify-between gap-2">
                    <span className="text-[#666664]">
                      Szukane: <Latex math={activeProblem.targetVariable.symbol} />
                    </span>
                    <span className="font-semibold">
                      [{activeProblem.targetVariable.unit}]
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl bg-[#F4F4F2] px-3 py-2">
                <span className="text-[#666664]">Zaznaczone wzory na mapie:</span>
                <span className="font-semibold">{selectedIds.length}</span>
              </div>

              {selectedIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleTogglePick(id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCDCD9] bg-[#FFFFFF] px-2.5 py-1 text-[14px] cursor-pointer hover:bg-[#F4F4F2]"
                    >
                      <span>{FORMULA_MAP[id]?.name ?? id}</span>
                      <X className="size-3.5 text-[#666664]" />
                    </button>
                  ))}
                </div>
              )}

              {activeProblem.hints.length > 0 &&
                hintsShown < activeProblem.hints.length && (
                  <Button
                    variant="outline"
                    onClick={() => setHintsShown((c) => c + 1)}
                    className="w-full gap-1.5"
                  >
                    <Lightbulb className="size-4" />
                    <span>
                      Pokaż wskazówkę ({hintsShown}/{activeProblem.hints.length})
                    </span>
                  </Button>
                )}

              {hintsShown > 0 && (
                <div className="rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] p-3 space-y-1.5">
                  {activeProblem.hints.slice(0, hintsShown).map((h, i) => (
                    <p key={i}>
                      {i + 1}. {h}
                    </p>
                  ))}
                </div>
              )}

              {stage1Eval && (
                <div className="rounded-xl border border-[#111111] bg-[#F6F6F5] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="size-4" />
                      <span>
                        {stage1Eval.verdict === "exact"
                          ? "Idealny dobór"
                          : stage1Eval.verdict === "alternative"
                          ? "Poprawna ścieżka alternatywna"
                          : stage1Eval.verdict === "partial"
                          ? "Częściowo poprawny"
                          : "Spróbuj jeszcze raz"}
                      </span>
                    </span>
                    <span>{stage1Eval.score}%</span>
                  </div>
                  <p>{stage1Eval.feedback}</p>
                </div>
              )}
            </div>
          </ScrollArea>

          <div className="border-t border-[#DCDCD9] p-3 flex flex-col gap-2">
            <Button
              variant="outline"
              onClick={handleEvaluateStage1}
              disabled={evaluatingStage1 || selectedIds.length === 0}
              className="w-full"
            >
              {evaluatingStage1 ? "Oceniam wybór..." : "Sprawdź wybór wzorów"}
            </Button>
            <Button
              onClick={() => setScreen("modeling")}
              className="w-full gap-1.5"
            >
              <span>Przejdź do stołu modelowania</span>
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </aside>
      )}

      {/* Forward Mode Bottom Selection Pill (when NOT in reverse game mode) */}
      {!activeProblem && selectedIds.length > 0 && (
        <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-2xl border border-[#111111] bg-[#FFFFFF] px-3 py-2 shadow-lg">
          <span className="px-2 text-[14px]">
            Wybrano: <span className="font-semibold">{selectedIds.length}</span>
          </span>
          <Button
            onClick={() => handleGenerateProblem("forward")}
            disabled={generating}
            className="gap-1.5"
          >
            <Sparkles className="size-4" />
            <span>
              {generating
                ? "Generuję zadanie..."
                : `Wygeneruj zadanie (${selectedIds.length})`}
            </span>
          </Button>
          <Button
            variant="ghost"
            onClick={() => setSelectedIds([])}
            className="px-2.5"
          >
            Wyczyść
          </Button>
        </div>
      )}

      {/* Continent Jump Bar */}
      <nav className="hidden md:flex absolute bottom-3 left-3 right-3 z-20 justify-center pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF]/95 p-1.5 shadow-sm backdrop-blur-xs">
          {DOMAINS.map((d) => {
            const swatch = getFormulaGradient(d.id, d.id, 1).swatchHex;
            const isActiveFilter = activeDomainFilter === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  jumpToContinent(d.id);
                  setActiveDomainFilter((curr) =>
                    curr === d.id ? "all" : d.id
                  );
                }}
                className={[
                  "inline-flex items-center gap-2 rounded-xl px-2.5 py-1 text-[14px] cursor-pointer transition-colors",
                  isActiveFilter
                    ? "bg-[#111111] text-[#FFFFFF]"
                    : "hover:bg-[#F4F4F2] text-[#111111]",
                ].join(" ")}
                title={`Skocz do działu: ${d.name} (kliknij ponownie, aby odznaczyć filtr zadań)`}
              >
                <span
                  className="size-2.5 rounded-full shrink-0 border border-black/15"
                  style={{ backgroundColor: swatch }}
                />
                <span>{d.name}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Desktop/Mobile Canvas OR Mobile List Fallback */}
      {mobileView === "list" ? (
        <div className="md:hidden h-full pt-20 pb-6 px-3 overflow-y-auto space-y-6">
          {DOMAINS.map((dom) => {
            const list = FORMULAS.filter((f) => f.domainId === dom.id);
            return (
              <section key={dom.id} className="space-y-3">
                <div className="font-semibold text-[#111111] px-1">
                  {dom.name} ({list.length})
                </div>
                <div className="space-y-3">
                  {list.map((f, idx) => (
                    <FormulaCardBody
                      key={f.id}
                      formula={f}
                      indexInDomain={idx}
                      isPicked={selectedIds.includes(f.id)}
                      onTogglePick={handleTogglePick}
                      compactMobile
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="h-full w-full">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            className="light"
            fitView
            fitViewOptions={{ padding: 0.08 }}
            minZoom={0.14}
            maxZoom={1.7}
            panOnScroll
            zoomOnPinch
            onlyRenderVisibleElements
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={26}
              size={1.6}
              color="#C4C4C0"
              bgColor="#ECECEB"
            />
            <Controls
              position="bottom-right"
              showInteractive={false}
              className="!mb-14 md:!mb-14"
            />
            <MiniMap
              position="bottom-left"
              pannable
              zoomable
              className="!hidden lg:!block !mb-14"
              nodeColor={(n) => {
                if (n.type !== "formula") return "transparent";
                const f = FORMULA_MAP[n.id];
                if (!f) return "#D4D4D0";
                const pos = ATLAS_LAYOUT.positions[f.id];
                return getFormulaGradient(f.domainId, f.id, pos.indexInDomain)
                  .swatchHex;
              }}
            />
          </ReactFlow>
        </div>
      )}

      {/* Search Modal (Cmd+K) */}
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Wyszukaj wzór lub wielkość fizyczną</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Wpisz nazwę wzoru, dział lub zmienną (np. Bernoulli, prędkość, tarcie)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          <ScrollArea className="h-[340px] pr-2">
            <div className="space-y-2">
              {filteredSearchFormulas.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => jumpToFormula(f.id)}
                  className="w-full rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] hover:bg-[#F4F4F2] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{f.name}</div>
                    <div className="text-[#666664]">
                      {DOMAIN_MAP[f.domainId].name} · {f.subdomain}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <Latex math={f.forms[f.defaultTarget].latex} />
                  </div>
                </button>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <SettingsDialog
        key={settingsOpen ? `open-${settings.model}` : "closed"}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
        onSave={setSettings}
        serverConfig={serverConfig}
      />

      <HistorySheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        localEntries={historyEntries}
        onOpenProblem={(prob) => {
          setActiveProblem(prob);
          setStage1Eval(null);
          setHintsShown(0);
          setSelectedIds([]);
          setScreen("atlas");
        }}
      />
    </div>
  );
}

export function PhysicsAtlasApp() {
  return (
    <ReactFlowProvider>
      <AtlasWorkspace />
    </ReactFlowProvider>
  );
}
