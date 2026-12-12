"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dices,
  Gamepad2,
  History,
  Info,
  Layers,
  LayoutGrid,
  Lightbulb,
  List,
  Loader2,
  Network,
  Search,
  Settings,
  Sigma,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AtlasAiChat, type AtlasChatMessage } from "@/components/AtlasAiChat";
import { AtlasCanvasContext } from "@/components/AtlasCanvasContext";
import { ContinentLabelNode } from "@/components/ContinentLabelNode";
import { FormulaCardBody, FormulaNode } from "@/components/FormulaNode";
import { HistorySheet } from "@/components/HistorySheet";
import { Latex } from "@/components/Latex";
import { ModelingLab } from "@/components/ModelingLab";
import { SettingsDialog } from "@/components/SettingsDialog";
import { DOMAINS, DOMAIN_MAP } from "@/data/domains";
import { FORMULAS, FORMULA_MAP } from "@/data/formulas";
import { getFormulaGradient } from "@/lib/gradients";
import {
  ATLAS_VIEWS,
  ATLAS_VIEW_LIST,
  type AtlasLayoutMode,
} from "@/lib/layout";
import { selectClosestHandles } from "@/lib/edge-routing";
import { pickCatalogProblem } from "@/lib/catalog";
import type { ProblemDiagramSpec } from "@/lib/diagram-spec";
import { pickRandomFormulaSet } from "@/lib/random-problem";
import {
  loadLocalDiagram,
  loadLocalHistory,
  loadLocalSettings,
  updateLocalHistoryDiagram,
  upsertLocalHistory,
  type LocalHistoryEntry,
  type LocalSettings,
} from "@/lib/storage";
import { useIosViewportLock } from "@/lib/use-ios-viewport-lock";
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

function getLayoutModeIcon(mode: AtlasLayoutMode) {
  switch (mode) {
    case "domains":
      return <LayoutGrid className="size-4 shrink-0" />;
    case "co-occurrence":
      return <Network className="size-4 shrink-0" />;
    case "quantity":
      return <Target className="size-4 shrink-0" />;
    case "centrality":
      return <Layers className="size-4 shrink-0" />;
    case "structure":
      return <Sigma className="size-4 shrink-0" />;
  }
}

function createGroupLabelNodes(mode: AtlasLayoutMode): Node[] {
  return ATLAS_VIEWS[mode].groupLabels.map((lbl) => ({
    id: lbl.id,
    type: "continentLabel",
    position: { x: lbl.x, y: lbl.y },
    draggable: false,
    selectable: false,
    zIndex: 0,
    data: {
      name: lbl.name,
      swatchHex: lbl.swatchHex,
    },
  }));
}

function createNodesForView(mode: AtlasLayoutMode): Node[] {
  const positionMap = ATLAS_VIEWS[mode].positions;

  const formulaNodes: Node[] = FORMULAS.map((f) => {
    const layoutPos = positionMap[f.id] ?? ATLAS_VIEWS.domains.positions[f.id];
    return {
      id: f.id,
      type: "formula",
      position: { x: layoutPos.x, y: layoutPos.y },
      zIndex: 10,
      draggable: true,
      selectable: true,
      style: { pointerEvents: "all" },
      data: {
        formula: f,
        indexInDomain: layoutPos.indexInDomain,
      },
    };
  });

  return [...createGroupLabelNodes(mode), ...formulaNodes];
}

const INITIAL_ATLAS_NODES: Node[] = createNodesForView("domains");

function AtlasWorkspace() {
  useIosViewportLock();
  const { setCenter, getNode, fitView } = useReactFlow();

  const [screen, setScreen] = useState<AppScreen>("atlas");
  const [layoutMode, setLayoutMode] = useState<AtlasLayoutMode>("domains");
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [showLayoutInfo, setShowLayoutInfo] = useState(false);
  const desktopLayoutMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileLayoutMenuRef = useRef<HTMLDivElement | null>(null);
  const [mobileView, setMobileView] = useState<"canvas" | "list">("canvas");
  const [mobileDomainFilter, setMobileDomainFilter] = useState<DomainId | "all">(
    "all"
  );
  const [mobileGameExpanded, setMobileGameExpanded] = useState(true);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(
    INITIAL_ATLAS_NODES
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [aiHighlightedIds, setAiHighlightedIds] = useState<string[]>([]);
  const [chatMessages, setChatMessages] = useState<AtlasChatMessage[]>([]);

  // Game Mode / Problem State
  const [activeProblem, setActiveProblem] = useState<GeneratedProblem | null>(
    null
  );
  const [stage1CardOpen, setStage1CardOpen] = useState(false);
  const [stage1Eval, setStage1Eval] = useState<Stage1Evaluation | null>(null);
  const [hintsShown, setHintsShown] = useState(0);
  const [generatingMode, setGeneratingMode] = useState<
    null | "forward" | "reverse" | "random"
  >(null);
  const generating = generatingMode !== null;
  const [modelingStartEmpty, setModelingStartEmpty] = useState(false);
  const [modelingAutoSolve, setModelingAutoSolve] = useState(false);
  const [evaluatingStage1, setEvaluatingStage1] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  // Modals & Drawers
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [settings, setSettings] = useState<LocalSettings>({
    openRouterKey: "",
    model: "deepseek/deepseek-v4.1-flash-1017",
  });
  const [historyEntries, setHistoryEntries] = useState<LocalHistoryEntry[]>(
    []
  );
  const [serverConfig, setServerConfig] = useState({
    hasServerKey: false,
    hasDatabase: false,
    defaultModel: "deepseek/deepseek-v4.1-flash-1017",
    recommendedModels: [
      {
        id: "deepseek/deepseek-v4.1-flash-1017",
        label: "DeepSeek V4.1 Flash",
      },
    ],
  });
  const hasAiAccess = Boolean(
    settings.openRouterKey.trim() || serverConfig.hasServerKey
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setSettings(loadLocalSettings());
      setHistoryEntries(loadLocalHistory());
      if (typeof window !== "undefined" && window.innerWidth < 768) {
        setMobileView("list");
      }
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

  // Cmd+K / Ctrl+K / Escape shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setLayoutMenuOpen(false);
        setFocusedId(null);
        setAiHighlightedIds([]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!layoutMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as globalThis.Node;
      const inDesktop = desktopLayoutMenuRef.current?.contains(target);
      const inMobile = mobileLayoutMenuRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setLayoutMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [layoutMenuOpen]);

  const handleTogglePick = useCallback((formulaId: string) => {
    setSelectedIds((prev) =>
      prev.includes(formulaId)
        ? prev.filter((id) => id !== formulaId)
        : [...prev, formulaId]
    );
  }, []);

  const handleExpandChange = useCallback(
    (formulaId: string, expanded: boolean) => {
      setNodes((prev) =>
        prev.map((n) =>
          n.id === formulaId ? { ...n, zIndex: expanded ? 60 : 10 } : n
        )
      );
    },
    [setNodes]
  );

  const highlightedNeighborSet = useMemo(() => {
    if (!focusedId) return new Set<string>();
    const f = FORMULA_MAP[focusedId];
    if (!f) return new Set<string>();
    return new Set([focusedId, ...f.coOccursWith]);
  }, [focusedId]);

  const atlasContextValue = useMemo(
    () => ({
      selectedIds,
      focusedId,
      highlightedNeighborSet,
      aiHighlightedIds,
      onTogglePick: handleTogglePick,
      onExpandChange: handleExpandChange,
    }),
    [
      selectedIds,
      focusedId,
      highlightedNeighborSet,
      aiHighlightedIds,
      handleTogglePick,
      handleExpandChange,
    ]
  );

  const getLayoutFallbackPosition = useCallback(
    (id: string) => ATLAS_VIEWS[layoutMode].positions[id],
    [layoutMode]
  );

  const handleSwitchLayoutMode = useCallback(
    (nextMode: AtlasLayoutMode) => {
      setLayoutMenuOpen(false);
      if (nextMode === layoutMode) return;
      setLayoutMode(nextMode);
      setShowLayoutInfo(true);
      const posMap = ATLAS_VIEWS[nextMode].positions;

      setNodes((prev) => {
        const formulaOnly = prev
          .filter((n) => n.type === "formula")
          .map((n) => {
            const target = posMap[n.id];
            return target
              ? { ...n, position: { x: target.x, y: target.y } }
              : n;
          });
        return [...createGroupLabelNodes(nextMode), ...formulaOnly];
      });

      if (typeof window !== "undefined" && window.innerWidth < 768) {
        setMobileView("canvas");
      }

      requestAnimationFrame(() => {
        void fitView({ padding: 0.08, duration: 550 });
      });
    },
    [layoutMode, setNodes, fitView]
  );

  const edges: Edge[] = useMemo(() => {
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const getRect = (id: string) => {
      const node = nodeById.get(id);
      const fallbackPos = getLayoutFallbackPosition(id);
      return {
        x: node?.position.x ?? fallbackPos?.x ?? 0,
        y: node?.position.y ?? fallbackPos?.y ?? 0,
        width: node?.measured?.width ?? 380,
        height: node?.measured?.height ?? 210,
      };
    };

    if (aiHighlightedIds.length >= 2) {
      const chainEdges: Edge[] = [];
      for (let i = 0; i < aiHighlightedIds.length - 1; i++) {
        const srcId = aiHighlightedIds[i];
        const tgtId = aiHighlightedIds[i + 1];
        if (!FORMULA_MAP[srcId] || !FORMULA_MAP[tgtId] || srcId === tgtId) {
          continue;
        }
        const { sourceHandle, targetHandle } = selectClosestHandles(
          getRect(srcId),
          getRect(tgtId)
        );
        chainEdges.push({
          id: `ai-chain-${i}-${srcId}-${tgtId}`,
          source: srcId,
          target: tgtId,
          sourceHandle,
          targetHandle,
          animated: true,
          style: {
            stroke: "#111111",
            strokeWidth: 2,
            strokeDasharray: "6 5",
            opacity: 0.9,
          },
        });
      }
      return chainEdges;
    }

    if (focusedId) {
      const src = FORMULA_MAP[focusedId];
      if (!src) return [];

      const srcRect = getRect(focusedId);
      const result: Edge[] = [];
      const seen = new Set<string>();

      for (const targetId of src.coOccursWith) {
        if (!FORMULA_MAP[targetId]) continue;
        const pairKey = [focusedId, targetId].sort().join("--");
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);

        const tgtRect = getRect(targetId);
        const { sourceHandle, targetHandle } = selectClosestHandles(srcRect, tgtRect);

        result.push({
          id: `co-${pairKey}`,
          source: focusedId,
          target: targetId,
          sourceHandle,
          targetHandle,
          animated: true,
          style: {
            stroke: "#111111",
            strokeWidth: 2,
            strokeDasharray: "6 5",
            opacity: 0.9,
          },
        });
      }

      return result;
    }

    return [];
  }, [focusedId, aiHighlightedIds, nodes, getLayoutFallbackPosition]);

  const jumpToFormula = (formulaId: string) => {
    const liveNode = getNode(formulaId);
    const pos = liveNode?.position ?? getLayoutFallbackPosition(formulaId);
    if (!pos) return;
    setCenter(pos.x + 190, pos.y + 105, { zoom: 0.9, duration: 500 });
    setAiHighlightedIds([]);
    setFocusedId(formulaId);
    setSearchOpen(false);
    setSearchQuery("");
  };

  const handleAiCanvasFocus = useCallback(
    (
      formulaIds: string[],
      zoomTo: "none" | "formulas" | "domain",
      focusDomainId?: DomainId
    ) => {
      const validIds = formulaIds.filter((id) => Boolean(FORMULA_MAP[id]));
      const targetIds =
        validIds.length > 0
          ? validIds
          : focusDomainId
            ? FORMULAS.filter((f) => f.domainId === focusDomainId).map(
                (f) => f.id
              )
            : [];

      if (targetIds.length === 0) return;

      setFocusedId(null);
      setAiHighlightedIds(targetIds);

      if (zoomTo === "none") return;

      const isDesktop =
        typeof window !== "undefined" ? window.innerWidth >= 768 : true;
      if (!isDesktop) {
        setMobileView("canvas");
      }

      if (targetIds.length === 1) {
        const id = targetIds[0];
        const liveNode = getNode(id);
        const pos = liveNode?.position ?? getLayoutFallbackPosition(id);
        if (!pos) return;
        const w = liveNode?.measured?.width ?? 360;
        const h = liveNode?.measured?.height ?? 210;
        setCenter(
          pos.x + w / 2 + (isDesktop ? 120 : 0),
          pos.y + h / 2 + (isDesktop ? 40 : 0),
          { zoom: 0.9, duration: 550 }
        );
      } else {
        setTimeout(() => {
          void fitView({
            nodes: targetIds.map((id) => ({ id })),
            padding: 0.34,
            duration: 600,
            maxZoom: 0.92,
          });
        }, 40);
      }
    },
    [getNode, setCenter, fitView, getLayoutFallbackPosition]
  );

  const handleOpenChatProblemInGame = useCallback(
    (prob: GeneratedProblem, startEmpty = true) => {
      const cachedDiagram = prob.diagram ?? loadLocalDiagram(prob.id);
      const resolvedProblem = cachedDiagram
        ? { ...prob, diagram: cachedDiagram }
        : prob;
      setActiveProblem(resolvedProblem);
      setStage1Eval(null);
      setHintsShown(0);
      setSelectedIds([]);
      setFocusedId(null);
      setAiHighlightedIds([]);
      setStage1CardOpen(false);
      setModelingStartEmpty(startEmpty);
      setModelingAutoSolve(false);
      setHistoryEntries(
        upsertLocalHistory({
          problem: resolvedProblem,
          updatedAt: new Date().toISOString(),
        })
      );
      setScreen("modeling");
    },
    []
  );

  const handleSelectFormulasFromChat = useCallback(
    (formulaIds: string[]) => {
      const valid = Array.from(
        new Set(formulaIds.filter((id) => Boolean(FORMULA_MAP[id])))
      );
      if (valid.length === 0) return;
      setSelectedIds(valid);
      handleAiCanvasFocus(valid, "formulas");
    },
    [handleAiCanvasFocus]
  );

  const handleGenerateProblem = async (
    mode: "forward" | "reverse" | "random",
    options?: { overrideFormulaIds?: string[]; forceStartEmpty?: boolean }
  ) => {
    setErrorToast(null);
    setGeneratingMode(mode);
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

      const formulaIds =
        mode === "random"
          ? pickRandomFormulaSet()
          : mode === "forward"
            ? (options?.overrideFormulaIds ?? selectedIds)
            : [];

      const res = await fetch("/api/ai/generate-problem", {
        method: "POST",
        headers,
        body: JSON.stringify({
          mode: mode === "reverse" ? "reverse" : "forward",
          selectedFormulaIds: formulaIds,
          difficulty: "inżynierski",
          blindSelection:
            mode === "random" || Boolean(options?.forceStartEmpty),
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

      if (mode === "random") {
        setSelectedIds([]);
        setFocusedId(null);
        setStage1CardOpen(false);
        setModelingStartEmpty(true);
        setModelingAutoSolve(false);
        setScreen("modeling");
      } else if (mode === "forward") {
        setStage1CardOpen(false);
        setModelingStartEmpty(Boolean(options?.forceStartEmpty));
        setModelingAutoSolve(false);
        setScreen("modeling");
      } else {
        // In Reverse Game Mode, clear selections so user must identify formulas on the map
        setStage1CardOpen(true);
        setModelingStartEmpty(false);
        setModelingAutoSolve(false);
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
      if (options?.forceStartEmpty !== undefined) {
        throw new Error(message);
      }
    } finally {
      setGeneratingMode(null);
    }
  };

  const handleGenerateGameFromChat = async (
    formulaIds: string[],
    blindSelection = true
  ) => {
    const valid = formulaIds.filter((id) => Boolean(FORMULA_MAP[id]));
    const targetIds = valid.length > 0 ? valid : pickRandomFormulaSet();
    await handleGenerateProblem("forward", {
      overrideFormulaIds: targetIds,
      forceStartEmpty: blindSelection ?? true,
    });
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

  const handleOpenRandomCatalogProblem = async (excludeId?: string | null) => {
    setErrorToast(null);
    setGeneratingMode("random");
    try {
      const qs = new URLSearchParams({ random: "1" });
      if (excludeId) qs.set("excludeId", excludeId);

      let chosen: GeneratedProblem | null = null;
      try {
        const res = await fetch(`/api/catalog?${qs.toString()}`);
        if (res.ok) {
          const json = (await res.json()) as {
            problem?: GeneratedProblem | null;
          };
          chosen = json.problem ?? null;
        }
      } catch {
        // Fall through to local catalog fallback
      }

      if (!chosen) {
        chosen = pickCatalogProblem(
          historyEntries.map((e) => e.problem),
          excludeId
        );
      }

      if (!chosen) {
        setErrorToast(
          "Publiczny katalog zadań jest jeszcze pusty — dodaj klucz OpenRouter w Ustawieniach, aby wygenerować pierwsze zadanie."
        );
        return;
      }

      const cachedDiagram = chosen.diagram ?? loadLocalDiagram(chosen.id);
      const resolvedProblem = cachedDiagram
        ? { ...chosen, diagram: cachedDiagram }
        : chosen;

      setActiveProblem(resolvedProblem);
      setStage1Eval(null);
      setHintsShown(0);
      setSelectedIds([]);
      setFocusedId(null);
      setAiHighlightedIds([]);
      setStage1CardOpen(false);
      setModelingStartEmpty(true);
      setModelingAutoSolve(false);
      setScreen("modeling");
    } finally {
      setGeneratingMode(null);
    }
  };

  const handleSaveDiagram = useCallback(
    (problemId: string, diagram: ProblemDiagramSpec) => {
      setActiveProblem((prev) =>
        prev && prev.id === problemId ? { ...prev, diagram } : prev
      );
      setHistoryEntries((prev) => {
        const existing =
          prev.find((e) => e.problem.id === problemId)?.problem ??
          (activeProblem?.id === problemId ? activeProblem : undefined);
        return updateLocalHistoryDiagram(problemId, diagram, existing);
      });
    },
    [activeProblem]
  );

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
      <div className="fixed inset-0 h-dvh w-full overflow-hidden flex flex-col">
        <ModelingLab
          key={`${activeProblem.id}-${modelingAutoSolve ? "solved" : "work"}`}
          problem={activeProblem}
          startEmpty={modelingStartEmpty}
          autoRevealSolution={modelingAutoSolve}
          hasAiAccess={hasAiAccess}
          initialFormulaIds={
            modelingStartEmpty
              ? []
              : selectedIds.length > 0
              ? selectedIds
              : activeProblem.canonicalFormulaIds
          }
          openRouterKey={settings.openRouterKey}
          model={settings.model}
          onBackToMap={() => setScreen("atlas")}
          onSaveAttempt={handleSaveStage2}
          onSaveDiagram={handleSaveDiagram}
          generatingNewProblem={generating}
          generateError={errorToast}
          onDismissGenerateError={() => setErrorToast(null)}
          onGenerateNewProblem={() => {
            if (!hasAiAccess) {
              void handleOpenRandomCatalogProblem(activeProblem.id);
            } else if (modelingStartEmpty) {
              void handleGenerateProblem("random");
            } else if (selectedIds.length > 0) {
              void handleGenerateProblem("forward");
            } else {
              void handleGenerateProblem("forward", {
                overrideFormulaIds: pickRandomFormulaSet(),
              });
            }
          }}
        />
        <SettingsDialog
          key={
            settingsOpen
              ? `open-${settings.openRouterKey.length}-${settings.model}`
              : "closed"
          }
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          settings={settings}
          onSave={setSettings}
          serverConfig={serverConfig}
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 h-dvh w-full overflow-hidden bg-[#ECECEB] text-[#111111]">
      {/* Top Monochrome Editorial Bar (desktop only; mobile uses fixed bottom circular dock) */}
      <header className="hidden md:flex absolute top-3 left-3 right-3 z-30 flex-row items-start justify-between gap-2 pointer-events-none">
        <div
          ref={desktopLayoutMenuRef}
          className="pointer-events-auto relative flex items-center gap-2 rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] px-3 py-1.5 shadow-sm"
        >
          <span className="font-semibold text-ui px-1 whitespace-nowrap">
            Atlas fizyki
          </span>
          <span className="text-[#DCDCD9]">|</span>

          <Button
            variant="ghost"
            onClick={() => setSearchOpen(true)}
            className="h-9 w-auto px-2.5 opacity-30 hover:opacity-80 transition-opacity"
            title="Szukaj wzoru (⌘K)"
            aria-label="Szukaj wzoru"
          >
            <Search className="size-4" />
            <span>Szukaj wzoru (⌘K)</span>
          </Button>

          <span className="text-[#DCDCD9]">|</span>

          {/* Atlas Layout Switcher Dropdown + Info Toggle */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setLayoutMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] px-2.5 py-1.5 text-ui text-[#111111] hover:bg-[#ECECEB] transition-colors cursor-pointer"
              title="Zmień sposób grupowania wzorów na mapie"
              aria-expanded={layoutMenuOpen}
              aria-haspopup="menu"
            >
              {getLayoutModeIcon(layoutMode)}
              <span className="font-semibold whitespace-nowrap">
                {ATLAS_VIEWS[layoutMode].label}
              </span>
              <ChevronDown className="size-4 text-[#666664]" />
            </button>

            <button
              type="button"
              onClick={() => setShowLayoutInfo((s) => !s)}
              className={[
                "inline-flex size-8 items-center justify-center rounded-xl transition-colors cursor-pointer",
                showLayoutInfo
                  ? "bg-[#111111] text-[#FFFFFF]"
                  : "text-[#666664] hover:bg-[#F4F4F2] hover:text-[#111111]",
              ].join(" ")}
              title="Jak pogrupowane są wzory w tym widoku?"
              aria-label="Informacje o podziale mapy"
              aria-pressed={showLayoutInfo}
            >
              <Info className="size-4" />
            </button>
          </div>

          {layoutMenuOpen && (
            <div
              role="menu"
              aria-label="Wybierz układ mapy"
              className="absolute top-[calc(100%+8px)] left-0 w-[350px] rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] p-2 shadow-xl space-y-1 z-40"
            >
              {ATLAS_VIEW_LIST.map((view) => {
                const active = view.mode === layoutMode;
                return (
                  <button
                    key={view.mode}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => handleSwitchLayoutMode(view.mode)}
                    className={[
                      "w-full rounded-xl px-3.5 py-2.5 text-left flex items-start gap-3 transition-colors cursor-pointer",
                      active
                        ? "bg-[#111111] text-[#FFFFFF]"
                        : "bg-[#FFFFFF] text-[#111111] hover:bg-[#F7F7F5]",
                    ].join(" ")}
                  >
                    <span className="mt-0.5">{getLayoutModeIcon(view.mode)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ui">
                        {view.label}
                      </span>
                      <span
                        className={[
                          "block text-ui leading-snug",
                          active ? "text-[#FFFFFF]/80" : "text-[#666664]",
                        ].join(" ")}
                      >
                        {view.shortDescription}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Controls: Desktop Selection Pill + Game/Random/History/Settings */}
        <div className="flex items-center gap-2 pointer-events-auto ml-auto shrink-0">
          {!activeProblem && selectedIds.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-2xl border border-[#C5C5BF] bg-[#DFDFDC] px-2.5 py-1.5 text-[#111111] shadow-sm">
              <span className="px-1.5 text-ui whitespace-nowrap">
                Wybrano:{" "}
                <span className="font-semibold">{selectedIds.length}</span>
              </span>
              {hasAiAccess && (
                <Button
                  onClick={() => handleGenerateProblem("forward")}
                  disabled={generating}
                  className="bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85 gap-1.5 px-3"
                >
                  {generatingMode === "forward" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  <span>
                    {generatingMode === "forward"
                      ? "Generuję..."
                      : `Zadanie (${selectedIds.length})`}
                  </span>
                </Button>
              )}
              <Button
                variant="ghost"
                onClick={() => {
                  setSelectedIds([]);
                  setFocusedId(null);
                }}
                className="px-2 text-[#111111] hover:bg-[#111111]/10"
                aria-label="Wyczyść zaznaczenie"
                title="Wyczyść zaznaczenie"
              >
                <span>Wyczyść</span>
              </Button>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1.5 rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] px-2.5 py-1.5 shadow-sm">
            {hasAiAccess && (
              <Button
                size="icon"
                onClick={() => handleGenerateProblem("reverse")}
                disabled={generating}
                className="size-9 rounded-xl bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85"
                title="Generuj nowe zadanie"
                aria-label="Generuj nowe zadanie"
              >
                {generatingMode === "reverse" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Gamepad2 className="size-4" />
                )}
              </Button>
            )}

            <Button
              size="icon"
              onClick={() =>
                hasAiAccess
                  ? void handleGenerateProblem("random")
                  : void handleOpenRandomCatalogProblem()
              }
              disabled={generating}
              className="size-9 rounded-xl bg-[#DC2626] text-[#FFFFFF] hover:bg-[#B91C1C]"
              title={
                hasAiAccess
                  ? "Losowe zadanie AI (trafia do katalogu)"
                  : "Losowe zadanie z publicznego katalogu"
              }
              aria-label={
                hasAiAccess
                  ? "Losowe zadanie AI (trafia do katalogu)"
                  : "Losowe zadanie z publicznego katalogu"
              }
            >
              {generatingMode === "random" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Dices className="size-4" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setHistoryOpen(true)}
              className="size-9 rounded-xl"
              title="Historia i katalog zadań"
              aria-label="Historia i katalog zadań"
            >
              <History className="size-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSettingsOpen(true)}
              className="size-9 rounded-xl"
              title="Ustawienia OpenRouter i status bazy"
              aria-label="Ustawienia OpenRouter i status bazy"
            >
              <Settings className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Quiet Info Box explaining active map grouping */}
      {showLayoutInfo && !layoutMenuOpen && (
        <div className="hidden md:flex absolute top-[68px] left-3 z-20 max-w-md rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] px-4 py-3 shadow-sm text-ui text-[#111111] items-start gap-3">
          <Info className="size-4 shrink-0 mt-1 text-[#666664]" />
          <span className="leading-relaxed">
            <span className="font-semibold">
              {ATLAS_VIEWS[layoutMode].label}
            </span>{" "}
            — {ATLAS_VIEWS[layoutMode].infoText}
          </span>
          <button
            type="button"
            onClick={() => setShowLayoutInfo(false)}
            className="shrink-0 mt-0.5 text-[#666664] hover:text-[#111111] cursor-pointer"
            title="Ukryj opis podziału"
            aria-label="Ukryj opis podziału"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Error Toast */}
      {errorToast && (
        <div className="absolute top-[calc(env(safe-area-inset-top,0px)+12px)] md:top-20 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1.5rem)] flex items-center gap-3 rounded-xl border border-[#111111] bg-[#FFFFFF] px-4 py-2.5 shadow-md text-ui">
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
      {stage1CardOpen && activeProblem && (
        <aside className="absolute top-[calc(env(safe-area-inset-top,0px)+10px)] md:top-20 right-2 md:right-3 z-30 w-[calc(100%-1rem)] sm:w-[390px] max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-96px)] md:max-h-[calc(100vh-11rem)] flex flex-col rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] shadow-lg">
          <div className="flex items-center justify-between gap-2 border-b border-[#DCDCD9] px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <Gamepad2 className="size-4 shrink-0" />
              <span className="font-semibold truncate">
                {activeProblem.mode === "reverse"
                  ? "Etap 1: wskaż potrzebne wzory"
                  : "Zadanie z wybranych wzorów"}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMobileGameExpanded((e) => !e)}
                className="md:hidden text-[#666664] hover:text-[#111111] cursor-pointer p-1"
                title={mobileGameExpanded ? "Zwiń kartę zadania" : "Rozwiń kartę zadania"}
              >
                {mobileGameExpanded ? (
                  <ChevronUp className="size-4" />
                ) : (
                  <ChevronDown className="size-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStage1CardOpen(false);
                  setActiveProblem(null);
                  setStage1Eval(null);
                  setSelectedIds([]);
                }}
                className="text-[#666664] hover:text-[#111111] cursor-pointer p-1"
                title="Zamknij tryb gry"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          <ScrollArea
            className={`flex-1 p-4 ${
              mobileGameExpanded ? "block" : "hidden md:block"
            }`}
          >
            <div className="space-y-3 text-ui">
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
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCDCD9] bg-[#FFFFFF] px-2.5 py-1 text-ui cursor-pointer hover:bg-[#F4F4F2]"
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

              {hintsShown >= activeProblem.hints.length && (
                <Button
                  onClick={() => {
                    setModelingStartEmpty(false);
                    setModelingAutoSolve(true);
                    setScreen("modeling");
                  }}
                  className="w-full gap-1.5 bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85"
                >
                  <BookOpen className="size-4" />
                  <span>Pokaż rozwiązanie</span>
                </Button>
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
              className="w-full gap-1.5"
            >
              {evaluatingStage1 && <Loader2 className="size-4 animate-spin" />}
              <span>
                {evaluatingStage1 ? "Oceniam wybór..." : "Sprawdź wybór wzorów"}
              </span>
            </Button>
            <Button
              onClick={() => {
                setModelingStartEmpty(false);
                setModelingAutoSolve(false);
                setScreen("modeling");
              }}
              className="w-full gap-1.5"
            >
              <span>Przejdź do stołu modelowania</span>
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </aside>
      )}

      {/* Main Desktop/Mobile Canvas OR Mobile List Fallback */}
      {mobileView === "list" ? (
        <div className="md:hidden h-full pt-[calc(env(safe-area-inset-top,0px)+12px)] pb-[calc(env(safe-area-inset-bottom,0px)+96px)] px-3 overflow-y-auto overscroll-contain bg-transparent space-y-4">
          <div className="px-1 font-semibold text-ui text-[#111111]">
            Atlas fizyki
          </div>
          {/* Horizontal domain filter pills on mobile */}
          <div className="flex items-center gap-1.5 overflow-x-auto bg-transparent pb-1 -mx-3 px-3">
            <button
              type="button"
              onClick={() => setMobileDomainFilter("all")}
              className={[
                "shrink-0 rounded-xl border px-3 py-1.5 text-ui cursor-pointer transition-colors",
                mobileDomainFilter === "all"
                  ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                  : "border-[#DCDCD9] bg-[#FFFFFF] text-[#111111]",
              ].join(" ")}
            >
              Wszystkie
            </button>
            {DOMAINS.map((d) => {
              const swatch = getFormulaGradient(d.id, d.id, 1).swatchHex;
              const active = mobileDomainFilter === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setMobileDomainFilter(d.id)}
                  className={[
                    "shrink-0 inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-ui cursor-pointer transition-colors",
                    active
                      ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                      : "border-[#DCDCD9] bg-[#FFFFFF] text-[#111111]",
                  ].join(" ")}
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

          {DOMAINS.filter(
            (dom) =>
              mobileDomainFilter === "all" || dom.id === mobileDomainFilter
          ).map((dom) => {
            const list = FORMULAS.filter((f) => f.domainId === dom.id);
            const swatch = getFormulaGradient(dom.id, dom.id, 1).swatchHex;
            return (
              <section key={dom.id} className="space-y-3">
                <div className="flex items-center gap-2.5 px-1">
                  <span
                    className="size-3 rounded-full shrink-0 border border-black/15"
                    style={{ backgroundColor: swatch }}
                  />
                  <span className="font-semibold text-[#111111]">
                    {dom.name} ({list.length})
                  </span>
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
          <div className="pt-2 pb-1 text-center">
            <a
              href="https://iggy.love"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ui text-[#111111]/45 hover:text-[#111111]/85 transition-colors underline-offset-4 hover:underline"
            >
              designed by Iggy Love
            </a>
          </div>
        </div>
      ) : (
        <div className="h-full w-full">
          <AtlasCanvasContext.Provider value={atlasContextValue}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              className="light"
              onNodesChange={onNodesChange}
              onNodeClick={(_e, node) => {
                if (node.type === "formula") {
                  setAiHighlightedIds([]);
                  setFocusedId(node.id);
                  handleTogglePick(node.id);
                }
              }}
              onPaneClick={() => {
                (document.activeElement as HTMLElement | null)?.blur?.();
                setFocusedId(null);
                setAiHighlightedIds([]);
                setLayoutMenuOpen(false);
              }}
              fitView
              fitViewOptions={{ padding: 0.08 }}
              minZoom={0.08}
              maxZoom={1.7}
              panOnScroll
              panOnScrollSpeed={1.35}
              zoomOnPinch
              onlyRenderVisibleElements
              nodesConnectable={false}
              edgesReconnectable={false}
              elementsSelectable={false}
              elevateNodesOnSelect={false}
              autoPanOnNodeFocus={false}
              zoomOnDoubleClick={false}
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={40}
                size={3.2}
                color="#A8A8A2"
                bgColor="#ECECEB"
              />
            </ReactFlow>
          </AtlasCanvasContext.Provider>
        </div>
      )}

      {/* Search Modal (Cmd+K) with explicit backdrop + Esc + Close button */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Wyszukaj wzór lub wielkość fizyczną"
          onClick={() => setSearchOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/20 backdrop-blur-xs pt-20 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] p-4 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-ui">
                Wyszukaj wzór lub wielkość fizyczną
              </span>
              <Button
                variant="ghost"
                onClick={() => setSearchOpen(false)}
                className="gap-1.5 px-2.5"
              >
                <X className="size-4" />
                <span>Zamknij (Esc)</span>
              </Button>
            </div>
            <Input
              placeholder="Wpisz nazwę wzoru, dział lub zmienną (np. Bernoulli, prędkość, tarcie)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus
            />
            <ScrollArea className="h-[340px] pr-2">
              <div className="space-y-2.5">
                {filteredSearchFormulas.map((f) => {
                  const pos = ATLAS_VIEWS.domains.positions[f.id];
                  const grad = getFormulaGradient(
                    f.domainId,
                    f.id,
                    pos?.indexInDomain ?? 0
                  );
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => jumpToFormula(f.id)}
                      style={{
                        background: grad.background,
                        color: grad.ink,
                        borderColor: grad.borderColor,
                      }}
                      className="w-full rounded-xl border px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer hover:opacity-95 transition-opacity"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{f.name}</div>
                        <div style={{ color: grad.inkMuted }}>
                          {DOMAIN_MAP[f.domainId].name} · {f.subdomain}
                        </div>
                      </div>
                      <div className="shrink-0">
                        <Latex math={f.forms[f.defaultTarget].latex} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        </div>
      )}

      <SettingsDialog
        key={
          settingsOpen
            ? `open-${settings.openRouterKey.length}-${settings.model}`
            : "closed"
        }
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
        onSave={setSettings}
        serverConfig={serverConfig}
      />

      <HistorySheet
        key={historyOpen ? "history-open" : "history-closed"}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        localEntries={historyEntries}
        initialTab="history"
        onOpenProblem={(prob) => {
          const cachedDiagram = prob.diagram ?? loadLocalDiagram(prob.id);
          const resolvedProblem = cachedDiagram
            ? { ...prob, diagram: cachedDiagram }
            : prob;
          setActiveProblem(resolvedProblem);
          setStage1Eval(null);
          setHintsShown(0);
          setSelectedIds([]);
          setFocusedId(null);
          setAiHighlightedIds([]);
          setStage1CardOpen(false);
          setModelingStartEmpty(Boolean(prob.startEmpty));
          setModelingAutoSolve(false);
          setHistoryOpen(false);
          setScreen("modeling");
        }}
      />

      {aiHighlightedIds.length > 0 && (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] md:bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full border border-[#DCDCD9] bg-[#FFFFFF] px-3.5 py-1.5 shadow-sm text-ui text-[#111111]">
          <span>
            Podświetlone:{" "}
            <span className="font-semibold">{aiHighlightedIds.length}</span>
          </span>
          <button
            type="button"
            onClick={() => setAiHighlightedIds([])}
            className="inline-flex size-5 items-center justify-center rounded-full text-[#666664] hover:bg-[#F4F4F2] hover:text-[#111111] cursor-pointer"
            title="Wyczyść podświetlenie AI"
            aria-label="Wyczyść podświetlenie AI"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Mobile-only Selection Pill above the bottom circular dock */}
      {!activeProblem && selectedIds.length > 0 && (
        <div className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 rounded-full border border-[#C5C5BF] bg-[#DFDFDC] px-2.5 py-1.5 text-[#111111] shadow-md whitespace-nowrap">
          {hasAiAccess ? (
            <Button
              onClick={() => handleGenerateProblem("forward")}
              disabled={generating}
              className="h-8 rounded-full bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85 gap-1.5 px-3 text-ui"
            >
              {generatingMode === "forward" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              <span>
                {generatingMode === "forward"
                  ? "Generuję..."
                  : `Zadanie (${selectedIds.length})`}
              </span>
            </Button>
          ) : (
            <span className="px-2 text-ui font-semibold">
              Wybrano: {selectedIds.length}
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setSelectedIds([]);
              setFocusedId(null);
            }}
            className="size-8 rounded-full text-[#111111] hover:bg-[#111111]/10"
            aria-label="Wyczyść zaznaczenie"
            title="Wyczyść zaznaczenie"
          >
            <X className="size-4" />
          </Button>
        </div>
      )}

      {/* Fixed Non-Scrollable Mobile Circular Dock */}
      <nav
        aria-label="Menu mobilne"
        className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+14px)] left-1/2 -translate-x-1/2 z-40 touch-none select-none"
      >
        <div
          ref={mobileLayoutMenuRef}
          className="relative flex items-center gap-1.5 rounded-full border border-[#DCDCD9] bg-[#FFFFFF] p-1.5 shadow-[0_6px_24px_rgba(17,17,17,0.12)]"
        >
          {layoutMenuOpen && mobileView === "canvas" && (
            <div
              role="menu"
              aria-label="Wybierz układ mapy"
              className="absolute bottom-[calc(100%+10px)] left-1/2 -translate-x-1/2 w-[min(340px,calc(100vw-1.5rem))] rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] p-2 shadow-xl space-y-1 z-50 touch-auto"
            >
              {ATLAS_VIEW_LIST.map((view) => {
                const active = view.mode === layoutMode;
                return (
                  <button
                    key={view.mode}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => handleSwitchLayoutMode(view.mode)}
                    className={[
                      "w-full rounded-xl px-3 py-2 text-left flex items-start gap-3 transition-colors cursor-pointer",
                      active
                        ? "bg-[#111111] text-[#FFFFFF]"
                        : "bg-[#FFFFFF] text-[#111111] hover:bg-[#F7F7F5]",
                    ].join(" ")}
                  >
                    <span className="mt-0.5">{getLayoutModeIcon(view.mode)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ui">
                        {view.label}
                      </span>
                      <span
                        className={[
                          "block text-ui leading-snug",
                          active ? "text-[#FFFFFF]/80" : "text-[#666664]",
                        ].join(" ")}
                      >
                        {view.shortDescription}
                      </span>
                    </span>
                  </button>
                );
              })}
              <div className="border-t border-[#DCDCD9] mt-1.5 pt-2 px-2 pb-1 text-ui text-[#666664] leading-snug">
                <span className="font-semibold text-[#111111]">
                  {ATLAS_VIEWS[layoutMode].label}:
                </span>{" "}
                {ATLAS_VIEWS[layoutMode].infoText}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="size-[42px] rounded-full bg-[#F4F4F2] text-[#111111] hover:bg-[#ECECEB] inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
            title="Szukaj wzoru"
            aria-label="Szukaj wzoru"
          >
            <Search className="size-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setMobileView((v) => (v === "canvas" ? "list" : "canvas"))
            }
            className="size-[42px] rounded-full bg-[#F4F4F2] text-[#111111] hover:bg-[#ECECEB] inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
            title={
              mobileView === "canvas" ? "Przełącz na listę" : "Przełącz na mapę"
            }
            aria-label={
              mobileView === "canvas" ? "Przełącz na listę" : "Przełącz na mapę"
            }
          >
            {mobileView === "canvas" ? (
              <List className="size-4" />
            ) : (
              <LayoutGrid className="size-4" />
            )}
          </button>

          {mobileView === "canvas" && (
            <button
              type="button"
              onClick={() => setLayoutMenuOpen((o) => !o)}
              className={[
                "size-[42px] rounded-full inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation",
                layoutMenuOpen
                  ? "bg-[#111111] text-[#FFFFFF]"
                  : "bg-[#F4F4F2] text-[#111111] hover:bg-[#ECECEB]",
              ].join(" ")}
              title="Zmień sposób grupowania wzorów na mapie"
              aria-label="Zmień układ mapy"
              aria-expanded={layoutMenuOpen}
              aria-haspopup="menu"
            >
              {getLayoutModeIcon(layoutMode)}
            </button>
          )}

          {hasAiAccess && (
            <button
              type="button"
              onClick={() => handleGenerateProblem("reverse")}
              disabled={generating}
              className="size-[42px] rounded-full bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85 disabled:opacity-50 inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
              title="Generuj nowe zadanie"
              aria-label="Generuj nowe zadanie"
            >
              {generatingMode === "reverse" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Gamepad2 className="size-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              hasAiAccess
                ? void handleGenerateProblem("random")
                : void handleOpenRandomCatalogProblem()
            }
            disabled={generating}
            className="size-[42px] rounded-full bg-[#DC2626] text-[#FFFFFF] hover:bg-[#B91C1C] disabled:opacity-50 inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
            title={
              hasAiAccess
                ? "Losowe zadanie AI (trafia do katalogu)"
                : "Losowe zadanie z publicznego katalogu"
            }
            aria-label={
              hasAiAccess
                ? "Losowe zadanie AI (trafia do katalogu)"
                : "Losowe zadanie z publicznego katalogu"
            }
          >
            {generatingMode === "random" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Dices className="size-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="size-[42px] rounded-full bg-[#F4F4F2] text-[#111111] hover:bg-[#ECECEB] inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
            title="Historia i katalog zadań"
            aria-label="Historia i katalog zadań"
          >
            <History className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="size-[42px] rounded-full bg-[#F4F4F2] text-[#111111] hover:bg-[#ECECEB] inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
            title="Ustawienia OpenRouter i status bazy"
            aria-label="Ustawienia OpenRouter i status bazy"
          >
            <Settings className="size-4" />
          </button>
        </div>
      </nav>

      {hasAiAccess && (
        <AtlasAiChat
          messages={chatMessages}
          onMessagesChange={setChatMessages}
          openRouterKey={settings.openRouterKey}
          model={settings.model}
          selectedFormulaIds={selectedIds}
          focusedFormulaId={focusedId}
          onFocusCanvas={handleAiCanvasFocus}
          onOpenGameProblem={handleOpenChatProblemInGame}
          onGenerateGameFromFormulas={handleGenerateGameFromChat}
          onSelectFormulasOnCanvas={handleSelectFormulasFromChat}
          onRequireSettings={() => setSettingsOpen(true)}
        />
      )}

      <a
        href="https://iggy.love"
        target="_blank"
        rel="noopener noreferrer"
        className="hidden md:block fixed bottom-3.5 left-4 z-20 text-ui text-[#111111]/45 hover:text-[#111111]/85 transition-colors underline-offset-4 hover:underline"
      >
        designed by Iggy Love
      </a>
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
