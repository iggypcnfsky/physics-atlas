"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  EdgeLabelRenderer,
  ReactFlow,
  getBezierPath,
  useNodesState,
  type Connection,
  type Edge,
  type EdgeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Dices,
  FileText,
  Gamepad2,
  Layers,
  Lightbulb,
  ListOrdered,
  Loader2,
  Maximize2,
  PenTool,
  Plus,
  RefreshCw,
  Send,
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
import { Latex } from "@/components/Latex";
import { ProblemDiagram } from "@/components/ProblemDiagram";
import {
  ModelingCanvasContext,
  ModelingNode,
  type ModelingCanvasContextValue,
  type ModelingFlowNode,
  type PendingLinkSource,
} from "@/components/ModelingNode";
import { DOMAIN_MAP } from "@/data/domains";
import { FORMULAS, FORMULA_MAP, getDefaultSIValues } from "@/data/formulas";
import type { ProblemDiagramSpec } from "@/lib/diagram-spec";
import { getFormulaGradient } from "@/lib/gradients";
import { ATLAS_LAYOUT } from "@/lib/layout";
import { evaluateModelingGraph } from "@/lib/modeling-engine";
import {
  buildProblemSolution,
  type BuiltSolution,
} from "@/lib/solution-builder";
import { loadLocalDiagram, saveLocalDiagram } from "@/lib/storage";
import {
  getEffectiveVariableMeta,
  getSubstitutionById,
} from "@/lib/variable-substitutions";
import { formatPhysicsNumber } from "@/lib/units";
import type {
  GeneratedProblem,
  ModelingNodeInstance,
  Stage2Evaluation,
  VariableLink,
} from "@/types/physics";

type ModelingEdgeData = {
  symbolLatex: string;
  valueText: string;
  curvature: number;
  labelOffsetX: number;
  onDelete: (edgeId: string) => void;
};

type ModelingFlowEdge = Edge<ModelingEdgeData, "modelingEdge">;

function ModelingEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<ModelingFlowEdge>) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: data?.curvature ?? 0.25,
  });

  return (
    <>
      <path
        id={id}
        d={edgePath}
        fill="none"
        stroke="#111111"
        strokeWidth={2}
        strokeDasharray="6 4"
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX + (data?.labelOffsetX ?? 0)}px, ${labelY}px)`,
            pointerEvents: "all",
          }}
          className="nodrag nopan flex items-center gap-1.5 rounded-full border border-[#DCDCD9] bg-[#FFFFFF] px-3 py-1 text-ui text-[#111111] shadow-sm"
        >
          <span className="flex items-center gap-1">
            {data?.symbolLatex && <Latex math={data.symbolLatex} />}
            <span>{data?.valueText}</span>
          </span>
          <button
            type="button"
            onClick={() => data?.onDelete(id)}
            className="text-[#666664] hover:text-[#111111] cursor-pointer"
            title="Usuń połączenie"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { modelingFormula: ModelingNode };
const edgeTypes = { modelingEdge: ModelingEdgeComponent };
const FIT_VIEW_OPTIONS = { padding: 0.25 };

function toFlowNode(inst: ModelingNodeInstance): ModelingFlowNode {
  return {
    id: inst.instanceId,
    type: "modelingFormula",
    position: inst.position,
    data: { instanceId: inst.instanceId },
  };
}

interface ModelingLabProps {
  problem: GeneratedProblem;
  initialFormulaIds: string[];
  startEmpty?: boolean;
  autoRevealSolution?: boolean;
  hasAiAccess?: boolean;
  openRouterKey: string;
  model: string;
  onBackToMap: () => void;
  onSaveAttempt: (evalResult: Stage2Evaluation) => void;
  onSaveDiagram?: (problemId: string, diagram: ProblemDiagramSpec) => void;
  onGenerateNewProblem?: () => void;
  generatingNewProblem?: boolean;
  generateError?: string | null;
  onDismissGenerateError?: () => void;
}

export function ModelingLab({
  problem,
  initialFormulaIds,
  startEmpty = false,
  autoRevealSolution = false,
  hasAiAccess = true,
  openRouterKey,
  model,
  onBackToMap,
  onSaveAttempt,
  onSaveDiagram,
  onGenerateNewProblem,
  generatingNewProblem = false,
  generateError = null,
  onDismissGenerateError,
}: ModelingLabProps) {
  const rfInstanceRef = useRef<ReactFlowInstance<
    ModelingFlowNode,
    ModelingFlowEdge
  > | null>(null);

  const [initialState] = useState(() => {
    if (autoRevealSolution) {
      const built = buildProblemSolution(problem);
      return {
        revealedSolution: built as BuiltSolution | null,
        instances: built.instances,
        flowNodes: built.instances.map(toFlowNode),
        links: built.links,
        finalNodeId: built.finalNodeId,
      };
    }
    if (startEmpty) {
      return {
        revealedSolution: null as BuiltSolution | null,
        instances: [] as ModelingNodeInstance[],
        flowNodes: [] as ModelingFlowNode[],
        links: [] as VariableLink[],
        finalNodeId: null as string | null,
      };
    }
    const seedIds =
      initialFormulaIds.length > 0
        ? initialFormulaIds
        : problem.canonicalFormulaIds.slice(0, 2);

    const seededInstances: ModelingNodeInstance[] = seedIds
      .filter((id) => Boolean(FORMULA_MAP[id]))
      .map((formulaId, idx) => {
        const f = FORMULA_MAP[formulaId];
        return {
          instanceId: `mod-${idx}-${formulaId}`,
          formulaId,
          targetVar: f.defaultTarget,
          manualSI: getDefaultSIValues(f),
          position: {
            x: 80 + (idx % 2) * 440,
            y: 80 + Math.floor(idx / 2) * 430,
          },
        };
      });

    return {
      revealedSolution: null as BuiltSolution | null,
      instances: seededInstances,
      flowNodes: seededInstances.map(toFlowNode),
      links: [] as VariableLink[],
      finalNodeId:
        seededInstances[seededInstances.length - 1]?.instanceId ?? null,
    };
  });

  const [revealedSolution, setRevealedSolution] = useState<BuiltSolution | null>(
    initialState.revealedSolution
  );
  const [instances, setInstances] = useState<ModelingNodeInstance[]>(
    initialState.instances
  );
  const [flowNodes, setFlowNodes, onFlowNodesChange] =
    useNodesState<ModelingFlowNode>(initialState.flowNodes);
  const [links, setLinks] = useState<VariableLink[]>(initialState.links);
  const [finalNodeId, setFinalNodeId] = useState<string | null>(
    initialState.finalNodeId
  );
  const [pendingSource, setPendingSource] = useState<PendingLinkSource | null>(
    null
  );

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [hintsShown, setHintsShown] = useState(() =>
    autoRevealSolution ? problem.hints.length : 0
  );
  const [formulaHintsShown, setFormulaHintsShown] = useState(() =>
    autoRevealSolution ? problem.canonicalFormulaIds.length : 0
  );
  const [orderHintShown, setOrderHintShown] = useState(autoRevealSolution);
  const [showSolution, setShowSolution] = useState(autoRevealSolution);
  const [manualAnswer, setManualAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [evaluation, setEvaluation] = useState<Stage2Evaluation | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diagram, setDiagram] = useState<ProblemDiagramSpec | null>(
    () => problem.diagram ?? loadLocalDiagram(problem.id)
  );
  const [diagramVisible, setDiagramVisible] = useState(true);
  const [diagramModalOpen, setDiagramModalOpen] = useState(false);
  const [generatingDiagram, setGeneratingDiagram] = useState(false);
  const [diagramError, setDiagramError] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"problem" | "canvas">(() =>
    startEmpty || autoRevealSolution ? "problem" : "canvas"
  );

  const handleGenerateDiagram = async () => {
    if (generatingDiagram) return;
    setDiagramError(null);
    setGeneratingDiagram(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (openRouterKey) headers["x-openrouter-key"] = openRouterKey;
      if (model) headers["x-openrouter-model"] = model;

      const res = await fetch("/api/ai/generate-diagram", {
        method: "POST",
        headers,
        body: JSON.stringify({
          problemId: problem.id,
          title: problem.title,
          statement: problem.statement,
          givenValues: problem.givenValues,
          targetVariable: problem.targetVariable,
        }),
      });
      const json = (await res.json()) as {
        diagram?: ProblemDiagramSpec;
        error?: string;
      };
      if (!res.ok || !json.diagram) {
        throw new Error(json.error || "Nie udało się narysować schematu.");
      }
      setDiagram(json.diagram);
      setDiagramVisible(true);
      saveLocalDiagram(problem.id, json.diagram);
      onSaveDiagram?.(problem.id, json.diagram);
    } catch (err) {
      setDiagramError(
        err instanceof Error ? err.message : "Błąd generowania schematu."
      );
    } finally {
      setGeneratingDiagram(false);
    }
  };

  const evaluationGraph = useMemo(
    () => evaluateModelingGraph(instances, links),
    [instances, links]
  );

  const finalNodeOutput = finalNodeId
    ? evaluationGraph.nodes[finalNodeId]?.outputSI ?? null
    : null;

  const handleInit = useCallback(
    (inst: ReactFlowInstance<ModelingFlowNode, ModelingFlowEdge>) => {
      rfInstanceRef.current = inst;
    },
    []
  );

  const handleChangeTargetVar = useCallback(
    (instanceId: string, varId: string) => {
      setInstances((prev) =>
        prev.map((inst) =>
          inst.instanceId === instanceId ? { ...inst, targetVar: varId } : inst
        )
      );
      // Remove any incoming link targeting the newly selected target variable
      setLinks((prev) =>
        prev.filter(
          (l) => !(l.targetNodeId === instanceId && l.targetVar === varId)
        )
      );
      setPendingSource((curr) => (curr?.nodeId === instanceId ? null : curr));
    },
    []
  );

  const handleChangeManualSI = useCallback(
    (instanceId: string, varId: string, siValue: number) => {
      setInstances((prev) =>
        prev.map((inst) =>
          inst.instanceId === instanceId
            ? {
                ...inst,
                manualSI: { ...inst.manualSI, [varId]: siValue },
              }
            : inst
        )
      );
    },
    []
  );

  const handleDuplicate = useCallback(
    (instanceId: string) => {
      const src = instances.find((i) => i.instanceId === instanceId);
      if (!src) return;
      const livePos =
        rfInstanceRef.current?.getNode(instanceId)?.position ?? src.position;
      const newId = `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nextInst: ModelingNodeInstance = {
        ...src,
        instanceId: newId,
        manualSI: { ...src.manualSI },
        substitutions: src.substitutions ? { ...src.substitutions } : undefined,
        position: { x: livePos.x + 40, y: livePos.y + 40 },
      };
      setInstances((prev) => [...prev, nextInst]);
      setFlowNodes((prev) => [...prev, toFlowNode(nextInst)]);
    },
    [instances, setFlowNodes]
  );

  const handleRemove = useCallback(
    (instanceId: string) => {
      setInstances((prev) => prev.filter((i) => i.instanceId !== instanceId));
      setFlowNodes((prev) => prev.filter((n) => n.id !== instanceId));
      setLinks((prev) =>
        prev.filter(
          (l) => l.sourceNodeId !== instanceId && l.targetNodeId !== instanceId
        )
      );
      setFinalNodeId((curr) => (curr === instanceId ? null : curr));
      setPendingSource((curr) => (curr?.nodeId === instanceId ? null : curr));
    },
    [setFlowNodes]
  );

  const handleStartLinkFrom = useCallback(
    (instanceId: string, sourceVar?: string, symbolLatex?: string) => {
      setPendingSource((curr) => {
        if (
          curr &&
          curr.nodeId === instanceId &&
          (curr.sourceVar ?? undefined) === (sourceVar ?? undefined)
        ) {
          return null;
        }
        return {
          nodeId: instanceId,
          sourceVar,
          symbolLatex: symbolLatex ?? sourceVar ?? "",
        };
      });
    },
    []
  );

  const createLink = useCallback(
    (
      sourceNodeId: string,
      targetNodeId: string,
      targetVar: string,
      sourceVar?: string
    ) => {
      if (sourceNodeId === targetNodeId) return;
      setLinks((prev) => {
        const filtered = prev.filter(
          (l) => !(l.targetNodeId === targetNodeId && l.targetVar === targetVar)
        );
        return [
          ...filtered,
          {
            id: `edge-${sourceNodeId}-${sourceVar ?? "out"}-${targetNodeId}-${targetVar}`,
            sourceNodeId,
            ...(sourceVar ? { sourceVar } : {}),
            targetNodeId,
            targetVar,
          },
        ];
      });
    },
    []
  );

  const handleCompleteLinkTo = useCallback(
    (targetInstanceId: string, targetVar: string) => {
      if (!pendingSource) return;
      createLink(
        pendingSource.nodeId,
        targetInstanceId,
        targetVar,
        pendingSource.sourceVar
      );
      setPendingSource(null);
    },
    [pendingSource, createLink]
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (
        !connection.source ||
        !connection.target ||
        !connection.targetHandle ||
        !connection.targetHandle.startsWith("in:")
      ) {
        return;
      }
      const targetVar = connection.targetHandle.slice(3);
      const sourceVar = connection.sourceHandle?.startsWith("out:")
        ? connection.sourceHandle.slice(4)
        : undefined;
      createLink(connection.source, connection.target, targetVar, sourceVar);
    },
    [createLink]
  );

  const handleUnlinkVar = useCallback(
    (targetInstanceId: string, targetVar: string) => {
      setLinks((prev) =>
        prev.filter(
          (l) => !(l.targetNodeId === targetInstanceId && l.targetVar === targetVar)
        )
      );
    },
    []
  );

  const handleDeleteEdge = useCallback((edgeId: string) => {
    setLinks((prev) => prev.filter((l) => l.id !== edgeId));
  }, []);

  const canonicalFormulas = useMemo(
    () =>
      problem.canonicalFormulaIds
        .map((id) => FORMULA_MAP[id])
        .filter((f): f is NonNullable<typeof f> => Boolean(f)),
    [problem.canonicalFormulaIds]
  );

  const solutionOrderSteps = useMemo(
    () => buildProblemSolution(problem).steps,
    [problem]
  );

  const handleSubstituteVar = useCallback(
    (instanceId: string, varId: string, substitutionId: string | null) => {
      setInstances((prev) =>
        prev.map((inst) => {
          if (inst.instanceId !== instanceId) return inst;
          const formula = FORMULA_MAP[inst.formulaId];
          const varDef = formula?.variables.find((v) => v.id === varId);
          const oldSub = getSubstitutionById(inst.substitutions?.[varId]);
          const newSub = getSubstitutionById(substitutionId ?? undefined);

          const nextSubs = { ...(inst.substitutions ?? {}) };
          if (substitutionId && newSub) {
            nextSubs[varId] = substitutionId;
          } else {
            delete nextSubs[varId];
          }

          const nextManual = { ...inst.manualSI };
          const currentVal = nextManual[varId];
          if (varDef && Number.isFinite(currentVal)) {
            const baseSI =
              oldSub && oldSub.fromUnitFamily === varDef.unitFamily
                ? oldSub.toOriginalSI(currentVal)
                : currentVal;
            if (baseSI !== null && Number.isFinite(baseSI)) {
              const converted =
                newSub && newSub.fromUnitFamily === varDef.unitFamily
                  ? newSub.fromOriginalSI(baseSI)
                  : baseSI;
              nextManual[varId] =
                converted !== null && Number.isFinite(converted)
                  ? converted
                  : newSub?.defaultNewSI ?? varDef.defaultSI;
            } else {
              nextManual[varId] = newSub?.defaultNewSI ?? varDef.defaultSI;
            }
          }

          return {
            ...inst,
            manualSI: nextManual,
            substitutions:
              Object.keys(nextSubs).length > 0 ? nextSubs : undefined,
          };
        })
      );
    },
    []
  );

  const handleSpawnAndLinkFormula = useCallback(
    (targetInstanceId: string, targetVar: string, sourceFormulaId: string) => {
      const srcFormula = FORMULA_MAP[sourceFormulaId];
      if (!srcFormula) return;

      const tgtInst = instances.find((i) => i.instanceId === targetInstanceId);
      const tgtFormula = tgtInst ? FORMULA_MAP[tgtInst.formulaId] : undefined;
      const tgtVarDef = tgtFormula?.variables.find((v) => v.id === targetVar);
      const tgtSub = tgtVarDef
        ? getSubstitutionById(tgtInst?.substitutions?.[targetVar])
        : undefined;
      const targetFamily =
        tgtSub && tgtVarDef && tgtSub.fromUnitFamily === tgtVarDef.unitFamily
          ? tgtSub.newUnitFamily
          : tgtVarDef?.unitFamily;

      const exactMatch = srcFormula.variables.find(
        (v) =>
          !v.isConstant &&
          v.id === targetVar &&
          Boolean(srcFormula.forms[v.id])
      );
      const familyMatch = targetFamily
        ? srcFormula.variables.find(
            (v) =>
              !v.isConstant &&
              v.unitFamily === targetFamily &&
              Boolean(srcFormula.forms[v.id])
          )
        : undefined;
      const chosenTargetVar =
        exactMatch?.id ?? familyMatch?.id ?? srcFormula.defaultTarget;

      const newId = `mod-${crypto.randomUUID().slice(0, 8)}`;
      const basePos =
        rfInstanceRef.current?.getNode(targetInstanceId)?.position ??
        tgtInst?.position ?? { x: 460, y: 120 };
      const nextInst: ModelingNodeInstance = {
        instanceId: newId,
        formulaId: sourceFormulaId,
        targetVar: chosenTargetVar,
        manualSI: getDefaultSIValues(srcFormula),
        position: {
          x: Math.max(20, basePos.x - 430),
          y: basePos.y + ((instances.length % 2) === 0 ? 0 : 40),
        },
      };

      setInstances((prev) => [...prev, nextInst]);
      setFlowNodes((prev) => [...prev, toFlowNode(nextInst)]);
      createLink(newId, targetInstanceId, targetVar);
      setTimeout(() => {
        rfInstanceRef.current?.fitView({ duration: 300, padding: 0.22 });
      }, 50);
    },
    [instances, createLink, setFlowNodes]
  );

  const handleAddFormula = useCallback(
    (formulaId: string) => {
      const f = FORMULA_MAP[formulaId];
      if (!f) return;
      const newId = `mod-${crypto.randomUUID().slice(0, 8)}`;
      const nextInst: ModelingNodeInstance = {
        instanceId: newId,
        formulaId,
        targetVar: f.defaultTarget,
        manualSI: getDefaultSIValues(f),
        position: {
          x: 120 + (instances.length % 3) * 380,
          y: 120 + Math.floor(instances.length / 3) * 320,
        },
      };
      setInstances((prev) => [...prev, nextInst]);
      setFlowNodes((prev) => [...prev, toFlowNode(nextInst)]);
      setFinalNodeId((curr) => curr ?? newId);
      setPickerOpen(false);
      setPickerQuery("");
    },
    [instances.length, setFlowNodes]
  );

  const handleLoadCanonical = () => {
    const nextInstances = problem.canonicalFormulaIds
      .filter((id) => Boolean(FORMULA_MAP[id]))
      .map((formulaId, idx) => {
        const f = FORMULA_MAP[formulaId];
        return {
          instanceId: `canon-${idx}-${formulaId}`,
          formulaId,
          targetVar: f.defaultTarget,
          manualSI: getDefaultSIValues(f),
          position: {
            x: 80 + (idx % 2) * 440,
            y: 80 + Math.floor(idx / 2) * 430,
          },
        };
      });
    setInstances(nextInstances);
    setFlowNodes(nextInstances.map(toFlowNode));
    setLinks([]);
    setFinalNodeId(nextInstances[nextInstances.length - 1]?.instanceId ?? null);
  };

  const handleAddAllNeededFormulas = () => {
    const presentIds = new Set(instances.map((i) => i.formulaId));
    const missing = canonicalFormulas.filter((f) => !presentIds.has(f.id));
    if (missing.length === 0) return;

    const startIdx = instances.length;
    const added = missing.map((f, offset) => {
      const idx = startIdx + offset;
      return {
        instanceId: `mod-${crypto.randomUUID().slice(0, 6)}-${f.id}`,
        formulaId: f.id,
        targetVar: f.defaultTarget,
        manualSI: getDefaultSIValues(f),
        position: {
          x: 80 + (idx % 2) * 440,
          y: 80 + Math.floor(idx / 2) * 430,
        },
      };
    });
    const merged = [...instances, ...added];
    setInstances(merged);
    setFlowNodes((prev) => [...prev, ...added.map(toFlowNode)]);
    if (!finalNodeId) {
      setFinalNodeId(merged[merged.length - 1]?.instanceId ?? null);
    }
    setTimeout(() => {
      rfInstanceRef.current?.fitView({ duration: 350, padding: 0.22 });
    }, 60);
  };

  const handleApplyFullSolution = () => {
    const built = buildProblemSolution(problem);
    setInstances(built.instances);
    setFlowNodes(built.instances.map(toFlowNode));
    setLinks(built.links);
    setFinalNodeId(built.finalNodeId);
    setRevealedSolution(built);
    setShowSolution(true);
    setFormulaHintsShown(canonicalFormulas.length);
    setTimeout(() => {
      rfInstanceRef.current?.fitView({ duration: 350, padding: 0.22 });
    }, 60);
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    const parsedManual = parseFloat(manualAnswer);
    const valueToSubmit = Number.isFinite(parsedManual)
      ? parsedManual
      : finalNodeOutput;

    if (valueToSubmit === null || !Number.isFinite(valueToSubmit)) {
      setErrorMsg(
        "Wskaż wynik końcowy na jednym z nodów (ikona flagi) lub wpisz wynik liczbowy."
      );
      return;
    }

    setSubmitting(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (openRouterKey) headers["x-openrouter-key"] = openRouterKey;
      if (model) headers["x-openrouter-model"] = model;

      const res = await fetch("/api/ai/evaluate-model", {
        method: "POST",
        headers,
        body: JSON.stringify({
          problemId: problem.id,
          statement: problem.statement,
          expectedAnswer: problem.expectedAnswer,
          targetUnit: problem.targetVariable.unit,
          submittedValue: valueToSubmit,
          submittedUnit: problem.targetVariable.unit,
          nodes: instances.map((inst) => ({
            instanceId: inst.instanceId,
            formulaId: inst.formulaId,
            targetVar: inst.targetVar,
            manualSI: evaluationGraph.nodes[inst.instanceId]?.effectiveSI ?? inst.manualSI,
          })),
          links,
        }),
      });
      const json = (await res.json()) as {
        evaluation?: Stage2Evaluation;
        error?: string;
      };
      if (!res.ok || !json.evaluation) {
        throw new Error(json.error || "Nie udało się ocenić rozwiązania.");
      }
      setEvaluation(json.evaluation);
      onSaveAttempt(json.evaluation);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Błąd sprawdzania rozwiązania."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const outgoingCountsByNode = useMemo(() => {
    const instMap = new Map(instances.map((i) => [i.instanceId, i]));
    const counts: Record<string, Record<string, number>> = {};
    for (const link of links) {
      const srcInst = instMap.get(link.sourceNodeId);
      const key =
        !link.sourceVar || link.sourceVar === srcInst?.targetVar
          ? "out"
          : link.sourceVar;
      counts[link.sourceNodeId] ??= {};
      counts[link.sourceNodeId][key] =
        (counts[link.sourceNodeId][key] ?? 0) + 1;
    }
    return counts;
  }, [links, instances]);

  const instancesById = useMemo(
    () => Object.fromEntries(instances.map((inst) => [inst.instanceId, inst])),
    [instances]
  );

  const modelingContextValue: ModelingCanvasContextValue = useMemo(
    () => ({
      instancesById,
      evaluatedById: evaluationGraph.nodes,
      finalNodeId,
      pendingSource,
      outgoingCountsByNode,
      onChangeTargetVar: handleChangeTargetVar,
      onChangeManualSI: handleChangeManualSI,
      onDuplicate: handleDuplicate,
      onRemove: handleRemove,
      onSetFinalNode: setFinalNodeId,
      onStartLinkFrom: handleStartLinkFrom,
      onCompleteLinkTo: handleCompleteLinkTo,
      onUnlinkVar: handleUnlinkVar,
      onSubstituteVar: handleSubstituteVar,
      onSpawnAndLinkFormula: handleSpawnAndLinkFormula,
    }),
    [
      instancesById,
      evaluationGraph.nodes,
      finalNodeId,
      pendingSource,
      outgoingCountsByNode,
      handleChangeTargetVar,
      handleChangeManualSI,
      handleDuplicate,
      handleRemove,
      handleStartLinkFrom,
      handleCompleteLinkTo,
      handleUnlinkVar,
      handleSubstituteVar,
      handleSpawnAndLinkFormula,
    ]
  );

  const flowEdges: ModelingFlowEdge[] = useMemo(() => {
    const instMap = new Map(instances.map((i) => [i.instanceId, i]));
    const pairTotals = new Map<string, number>();
    for (const link of links) {
      const pairKey = `${link.sourceNodeId}->${link.targetNodeId}`;
      pairTotals.set(pairKey, (pairTotals.get(pairKey) ?? 0) + 1);
    }
    const pairSeen = new Map<string, number>();

    return links.map((link) => {
      const pairKey = `${link.sourceNodeId}->${link.targetNodeId}`;
      const parallelIndex = pairSeen.get(pairKey) ?? 0;
      pairSeen.set(pairKey, parallelIndex + 1);
      const parallelCount = pairTotals.get(pairKey) ?? 1;
      const spread = parallelIndex - (parallelCount - 1) / 2;
      const curvature = 0.25 + spread * 0.12;
      const labelOffsetX = spread * 44;

      const evalEdge = evaluationGraph.edges[link.id];
      const sourceInst = instMap.get(link.sourceNodeId);
      const sourceFormula = sourceInst
        ? FORMULA_MAP[sourceInst.formulaId]
        : undefined;
      const effectiveSourceVar = link.sourceVar ?? sourceInst?.targetVar;
      const isOutputSource =
        !link.sourceVar || link.sourceVar === sourceInst?.targetVar;
      const sourceVarDef = effectiveSourceVar
        ? sourceFormula?.variables.find((v) => v.id === effectiveSourceVar)
        : undefined;
      const sourceSymbolLatex = sourceVarDef
        ? getEffectiveVariableMeta(
            sourceVarDef,
            sourceInst?.substitutions?.[sourceVarDef.id]
          ).symbolLatex
        : effectiveSourceVar ?? "";

      const targetInst = instMap.get(link.targetNodeId);
      const targetFormula = targetInst
        ? FORMULA_MAP[targetInst.formulaId]
        : undefined;
      const targetVarDef = targetFormula?.variables.find(
        (v) => v.id === link.targetVar
      );
      const targetSymbolLatex = targetVarDef
        ? getEffectiveVariableMeta(
            targetVarDef,
            targetInst?.substitutions?.[link.targetVar]
          ).symbolLatex
        : link.targetVar;

      const symbolLatex =
        sourceSymbolLatex && sourceSymbolLatex !== targetSymbolLatex
          ? `${sourceSymbolLatex} \\to ${targetSymbolLatex}`
          : targetSymbolLatex;
      const valueText =
        evalEdge?.valueSI !== null && evalEdge?.valueSI !== undefined
          ? `= ${formatPhysicsNumber(evalEdge.valueSI)} ${evalEdge.unitLabel}`
          : "= ?";

      return {
        id: link.id,
        type: "modelingEdge",
        source: link.sourceNodeId,
        sourceHandle: isOutputSource ? "out" : `out:${link.sourceVar}`,
        target: link.targetNodeId,
        targetHandle: `in:${link.targetVar}`,
        data: {
          symbolLatex,
          valueText,
          curvature,
          labelOffsetX,
          onDelete: handleDeleteEdge,
        },
      };
    });
  }, [links, evaluationGraph.edges, instances, handleDeleteEdge]);

  const filteredPickerFormulas = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return FORMULAS;
    return FORMULAS.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.subdomain.toLowerCase().includes(q) ||
        DOMAIN_MAP[f.domainId].name.toLowerCase().includes(q)
    );
  }, [pickerQuery]);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col md:flex-row overflow-hidden bg-[#ECECEB]">
      {generateError && (
        <div className="absolute top-[calc(env(safe-area-inset-top,0px)+12px)] md:top-16 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1.5rem)] flex items-center gap-3 rounded-xl border border-[#111111] bg-[#FFFFFF] px-4 py-2.5 shadow-md text-ui">
          <span>{generateError}</span>
          {onDismissGenerateError && (
            <button
              type="button"
              onClick={onDismissGenerateError}
              className="cursor-pointer text-[#666664] hover:text-[#111111]"
              aria-label="Zamknij komunikat"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      )}

      {/* Left Monochrome Problem & Verification Sidebar */}
      <aside
        className={[
          "z-20 w-full md:w-[430px] shrink-0 border-b md:border-b-0 md:border-r border-[#DCDCD9] bg-[#FFFFFF] flex-col flex-1 min-h-0 overflow-hidden md:flex-initial md:h-full",
          mobileTab === "problem" ? "flex" : "hidden md:flex",
        ].join(" ")}
      >
        <div className="hidden md:flex shrink-0 items-center justify-between gap-2 border-b border-[#DCDCD9] px-6 py-4">
          <Button variant="ghost" onClick={onBackToMap} className="gap-1.5 px-2">
            <ArrowLeft className="size-4" />
            <span>Wróć na mapę</span>
          </Button>
          <span className="font-semibold text-ui">Stół modelowania</span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pt-[calc(env(safe-area-inset-top,0px)+16px)] pb-[calc(env(safe-area-inset-bottom,0px)+96px)] px-4 md:px-6 md:py-6">
          <div className="space-y-5 md:space-y-7 pb-8 text-ui">
            {/* AI Schematic Trigger + Diagram Display right above problem statement */}
            {(diagram || hasAiAccess) && (
              <div className="space-y-3">
                {!diagram ? (
                  <Button
                    variant="outline"
                    onClick={() => void handleGenerateDiagram()}
                    disabled={generatingDiagram}
                    className="w-full justify-center gap-2 bg-[#F7F7F5] border-[#DCDCD9] text-[#111111] hover:bg-[#ECECEB]"
                  >
                    {generatingDiagram ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <PenTool className="size-4" />
                    )}
                    <span>
                      {generatingDiagram
                        ? "Rysuję schemat zadania..."
                        : "Narysuj schemat zadania (AI)"}
                    </span>
                  </Button>
                ) : !diagramVisible ? (
                  <Button
                    variant="outline"
                    onClick={() => setDiagramVisible(true)}
                    className="w-full justify-center gap-2 bg-[#F7F7F5] border-[#DCDCD9] text-[#111111] hover:bg-[#ECECEB]"
                  >
                    <PenTool className="size-4" />
                    <span>Pokaż schemat zadania</span>
                  </Button>
                ) : (
                  <div className="rounded-2xl border border-[#DCDCD9] bg-[#F7F7F5] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-[#111111]">
                        <PenTool className="size-4 shrink-0" />
                        <span>Schemat zadania</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDiagramModalOpen(true)}
                          className="inline-flex size-7 items-center justify-center rounded-lg text-[#666664] hover:bg-[#ECECEB] hover:text-[#111111] cursor-pointer"
                          title="Powiększ schemat"
                          aria-label="Powiększ schemat na pełny ekran"
                        >
                          <Maximize2 className="size-4" />
                        </button>
                        {hasAiAccess && (
                          <button
                            type="button"
                            onClick={() => void handleGenerateDiagram()}
                            disabled={generatingDiagram}
                            className="inline-flex size-7 items-center justify-center rounded-lg text-[#666664] hover:bg-[#ECECEB] hover:text-[#111111] cursor-pointer"
                            title="Narysuj nowy schemat"
                            aria-label="Narysuj nowy schemat"
                          >
                            <RefreshCw
                              className={`size-4 ${
                                generatingDiagram ? "animate-spin" : ""
                              }`}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDiagramVisible(false)}
                          className="inline-flex size-7 items-center justify-center rounded-lg text-[#666664] hover:bg-[#ECECEB] hover:text-[#111111] cursor-pointer"
                          title="Ukryj schemat"
                          aria-label="Ukryj schemat"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDiagramModalOpen(true)}
                      className="w-full rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] p-3 text-left cursor-zoom-in hover:border-[#111111]/40 transition-colors"
                      title="Kliknij, aby powiększyć schemat"
                      aria-label="Powiększ schemat zadania"
                    >
                      <ProblemDiagram spec={diagram} />
                    </button>
                  </div>
                )}

                {diagramError && (
                  <div className="rounded-xl border border-[#111111] bg-[#FFFFFF] p-3 text-ui text-[#111111] flex items-center justify-between gap-2">
                    <span>{diagramError}</span>
                    <button
                      type="button"
                      onClick={() => setDiagramError(null)}
                      className="text-[#666664] hover:text-[#111111] cursor-pointer shrink-0"
                      aria-label="Zamknij błąd schematu"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3">
              <div className="font-semibold text-[#111111]">
                {problem.title}
              </div>
              <p className="text-[#111111]/85 leading-[1.75]">
                {problem.statement}
              </p>
            </div>

            {problem.givenValues.length > 0 && (
              <div className="rounded-2xl border border-[#DCDCD9] bg-[#F7F7F5] p-5 space-y-3">
                <div className="font-semibold text-[#111111]">Dane z treści:</div>
                {problem.givenValues.map((gv, i) => (
                  <div key={i} className="flex items-center justify-between gap-2">
                    <span className="text-[#666664]">
                      <Latex math={gv.symbol} /> · {gv.label}
                    </span>
                    <span className="font-semibold">
                      {gv.value} {gv.unit}
                    </span>
                  </div>
                ))}
                <div className="mt-1 border-t border-[#DCDCD9] pt-3 flex items-center justify-between gap-2">
                  <span className="text-[#666664]">
                    Szukane: <Latex math={problem.targetVariable.symbol} />
                  </span>
                  <span className="font-semibold">
                    [{problem.targetVariable.unit}]
                  </span>
                </div>
              </div>
            )}

            {/* Hints, All-Formulas & Formula-Order Helpers */}
            <div className="flex flex-wrap gap-2.5 pt-1">
              {problem.hints.length > 0 && hintsShown < problem.hints.length && (
                <Button
                  variant="outline"
                  onClick={() => setHintsShown((c) => c + 1)}
                  className="gap-1.5"
                >
                  <Lightbulb className="size-4" />
                  <span>Wskazówka ({hintsShown}/{problem.hints.length})</span>
                </Button>
              )}
              {canonicalFormulas.length > 0 &&
                formulaHintsShown < canonicalFormulas.length && (
                  <Button
                    variant="outline"
                    onClick={() => setFormulaHintsShown((c) => c + 1)}
                    className="gap-1.5"
                  >
                    <Sparkles className="size-4" />
                    <span>
                      Podpowiedź wzoru ({formulaHintsShown}/{canonicalFormulas.length})
                    </span>
                  </Button>
                )}
              {canonicalFormulas.some(
                (f) => !instances.some((inst) => inst.formulaId === f.id)
              ) && (
                <Button
                  variant="outline"
                  onClick={handleAddAllNeededFormulas}
                  className="gap-1.5"
                >
                  <Layers className="size-4" />
                  <span>Wstaw wszystkie potrzebne wzory</span>
                </Button>
              )}
              {solutionOrderSteps.length > 1 && !orderHintShown && (
                <Button
                  variant="outline"
                  onClick={() => setOrderHintShown(true)}
                  className="gap-1.5"
                >
                  <ListOrdered className="size-4" />
                  <span>Pokaż kolejność wzorów</span>
                </Button>
              )}
              {hintsShown >= problem.hints.length && (
                <Button
                  onClick={handleApplyFullSolution}
                  className="gap-1.5 bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85"
                >
                  <BookOpen className="size-4" />
                  <span>
                    {revealedSolution
                      ? "Przeładuj rozwiązanie na stół"
                      : "Pokaż rozwiązanie"}
                  </span>
                </Button>
              )}
            </div>

            {(hintsShown > 0 || formulaHintsShown > 0 || orderHintShown) && (
              <div className="space-y-5 rounded-2xl border border-[#DCDCD9] bg-[#F7F7F5] p-5">
                {hintsShown > 0 && (
                  <div className="space-y-3">
                    {problem.hints.slice(0, hintsShown).map((hint, idx) => (
                      <p key={idx} className="text-[#111111] leading-relaxed">
                        {idx + 1}. {hint}
                      </p>
                    ))}
                  </div>
                )}

                {orderHintShown && solutionOrderSteps.length > 0 && (
                  <div className="space-y-3 border-t border-[#DCDCD9] pt-4 first:border-t-0 first:pt-0">
                    <div className="font-semibold text-[#111111]">
                      Kolejność użycia wzorów:
                    </div>
                    <div className="space-y-2">
                      {solutionOrderSteps.map((step) => {
                        const swatch = getFormulaGradient(
                          step.domainId,
                          step.formulaId,
                          ATLAS_LAYOUT.positions[step.formulaId]?.indexInDomain ??
                            0
                        ).swatchHex;
                        return (
                          <div
                            key={step.instanceId}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[#DCDCD9] bg-[#FFFFFF] px-3.5 py-2.5"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="size-2.5 rounded-full shrink-0 border border-black/15"
                                style={{ backgroundColor: swatch }}
                              />
                              <span className="truncate">
                                {step.stepNumber}. {step.formulaName}
                              </span>
                            </span>
                            <span className="shrink-0 text-[#666664]">
                              → <Latex math={step.targetSymbolLatex} />
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {formulaHintsShown > 0 && (
                  <div className="space-y-3 border-t border-[#DCDCD9] pt-4 first:border-t-0 first:pt-0">
                    <div className="font-semibold text-[#111111]">
                      Potrzebne wzory (podpowiedzi):
                    </div>
                    <div className="space-y-3">
                      {canonicalFormulas
                        .slice(0, formulaHintsShown)
                        .map((f) => {
                          const pos = ATLAS_LAYOUT.positions[f.id];
                          const grad = getFormulaGradient(
                            f.domainId,
                            f.id,
                            pos?.indexInDomain ?? 0
                          );
                          const alreadyOnDesk = instances.some(
                            (inst) => inst.formulaId === f.id
                          );
                          return (
                            <div
                              key={f.id}
                              style={{
                                background: grad.background,
                                color: grad.ink,
                                borderColor: grad.borderColor,
                              }}
                              className="flex items-center justify-between gap-2 rounded-xl border px-4 py-3"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-semibold">
                                  {f.name}
                                </div>
                                <div className="mt-0.5">
                                  <Latex
                                    math={f.forms[f.defaultTarget].latex}
                                  />
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleAddFormula(f.id)}
                                style={{
                                  backgroundColor: grad.surfaceOverlay,
                                  color: grad.ink,
                                }}
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-ui cursor-pointer hover:opacity-85"
                              >
                                {alreadyOnDesk ? (
                                  <>
                                    <CheckCircle2 className="size-4" />
                                    <span>Na stole</span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="size-4" />
                                    <span>Dodaj na stół</span>
                                  </>
                                )}
                              </button>
                            </div>
                          );
                        })}
                    </div>

                    {(!startEmpty ||
                      formulaHintsShown >= canonicalFormulas.length) &&
                      canonicalFormulas.some(
                        (f) => !instances.some((inst) => inst.formulaId === f.id)
                      ) && (
                        <Button
                          variant="outline"
                          onClick={handleLoadCanonical}
                          className="w-full gap-1.5"
                        >
                          <Sparkles className="size-4" />
                          <span>Dodaj wszystkie na stół</span>
                        </Button>
                      )}
                  </div>
                )}
              </div>
            )}

            {revealedSolution && (
              <div className="rounded-2xl border border-[#111111] bg-[#FFFFFF] p-5 space-y-4">
                <div className="flex items-center gap-2 font-semibold text-[#111111]">
                  <BookOpen className="size-4 shrink-0" />
                  <span>Rozwiązanie krok po kroku</span>
                </div>

                <div className="space-y-4">
                  {revealedSolution.steps.map((step) => {
                    const swatch = getFormulaGradient(
                      step.domainId,
                      step.formulaId,
                      ATLAS_LAYOUT.positions[step.formulaId]?.indexInDomain ?? 0
                    ).swatchHex;
                    return (
                      <div
                        key={step.instanceId}
                        className="rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] p-4 space-y-3"
                      >
                        <div className="flex items-center gap-2 font-semibold text-[#111111]">
                          <span
                            className="size-2.5 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: swatch }}
                          />
                          <span>
                            Krok {step.stepNumber} · {step.formulaName}
                          </span>
                        </div>

                        <div className="rounded-lg bg-[#FFFFFF] px-3 py-2 text-center border border-[#DCDCD9]">
                          <Latex math={step.latex} />
                        </div>

                        <p className="text-[#111111]/85 leading-relaxed">
                          {step.explanation}
                        </p>

                        {step.inputs.length > 0 && (
                          <div className="space-y-2 border-t border-[#DCDCD9] pt-3">
                            {step.inputs.map((inp) => (
                              <div
                                key={inp.varId}
                                className="flex items-center justify-between gap-2 text-[#666664]"
                              >
                                <span className="truncate">
                                  <Latex math={inp.symbolLatex} /> · {inp.label}
                                </span>
                                <span className="shrink-0 font-semibold text-[#111111]">
                                  {inp.fromStepNumber
                                    ? `← krok ${inp.fromStepNumber} (${inp.valueText})`
                                    : inp.valueText}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="rounded-lg bg-[#111111] px-3 py-2 text-[#FFFFFF] flex items-center justify-between gap-2">
                          <span>Wynik kroku:</span>
                          <span className="font-semibold">
                            <Latex math={step.targetSymbolLatex} /> ={" "}
                            {step.outputText}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[#DCDCD9] pt-4 space-y-2">
                  <div className="font-semibold text-[#111111]">
                    Oczekiwany wynik: {problem.expectedAnswer}{" "}
                    {problem.targetVariable.unit}
                  </div>
                  {problem.solutionSummary && (
                    <p className="text-[#666664] leading-relaxed">
                      {problem.solutionSummary}
                    </p>
                  )}
                </div>

                <Button
                  variant="outline"
                  onClick={() => setMobileTab("canvas")}
                  className="md:hidden w-full"
                >
                  Zobacz połączone wzory na stole
                </Button>
              </div>
            )}

            {/* Final answer check */}
            <div className="rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Twój wynik końcowy</span>
                <span className="text-[#666664]">
                  {problem.targetVariable.unit}
                </span>
              </div>

              <div className="rounded-lg bg-[#F4F4F2] px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-[#666664]">Z wybranej karty (flaga):</span>
                <span className="font-semibold">
                  {finalNodeOutput !== null
                    ? `${formatPhysicsNumber(finalNodeOutput)} ${problem.targetVariable.unit}`
                    : "nie wybrano"}
                </span>
              </div>

              <Input
                type="number"
                inputMode="decimal"
                step="any"
                placeholder={`Lub wpisz ręcznie (${problem.targetVariable.unit})`}
                value={manualAnswer}
                onChange={(e) => setManualAnswer(e.target.value)}
              />

              <Button
                onClick={handleSubmit}
                disabled={submitting}
                className="w-full gap-1.5"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                <span>
                  {submitting ? "Sprawdzanie modelu..." : "Sprawdź model i wynik"}
                </span>
              </Button>

              {errorMsg && (
                <div className="rounded-lg border border-[#DCDCD9] bg-[#F4F4F2] p-3 text-[#111111]">
                  {errorMsg}
                </div>
              )}

              {evaluation && (
                <div className="rounded-xl border border-[#111111] bg-[#F6F6F5] p-4 space-y-3">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="size-4 shrink-0" />
                    <span>
                      {evaluation.isCorrect
                        ? "Model i wynik poprawne"
                        : `Rozbieżność (${evaluation.relativeErrorPct ?? "?"}%)`}
                    </span>
                  </div>
                  <p className="text-[#111111]">{evaluation.feedback}</p>
                  <button
                    type="button"
                    onClick={() => setShowSolution((s) => !s)}
                    className="underline text-[#111111] cursor-pointer"
                  >
                    {showSolution
                      ? "Ukryj pełne rozwiązanie"
                      : "Pokaż pełne rozwiązanie i wartość oczekiwaną"}
                  </button>
                  {showSolution && (
                    <div className="border-t border-[#DCDCD9] pt-2 space-y-1">
                      <div className="font-semibold">
                        Oczekiwany wynik: {evaluation.expectedAnswer}{" "}
                        {problem.targetVariable.unit}
                      </div>
                      <p className="text-[#666664]">{problem.solutionSummary}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Right Interactive Modeling Canvas */}
      <div
        className={[
          "relative flex-1 min-h-0 h-full",
          mobileTab === "canvas" ? "block" : "hidden md:block",
        ].join(" ")}
      >
        <div className="hidden md:flex absolute top-3 left-3 right-3 z-10 flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] px-3 py-1.5 shadow-sm text-ui">
              <span>
                Karty na stole:{" "}
                <span className="font-semibold">{instances.length}</span>
              </span>
              <span className="text-[#DCDCD9]">|</span>
              <span>
                Połączenia: <span className="font-semibold">{links.length}</span>
              </span>
            </div>

            {pendingSource && (
              <div className="flex items-center gap-2 rounded-xl border border-[#111111] bg-[#111111] px-3 py-1.5 shadow-sm text-ui text-[#FFFFFF]">
                <span>Łączenie:</span>
                {pendingSource.symbolLatex && (
                  <span className="font-semibold">
                    <Latex math={pendingSource.symbolLatex} />
                  </span>
                )}
                <span>→ kliknij «Wepnij»</span>
                <button
                  type="button"
                  onClick={() => setPendingSource(null)}
                  className="ml-1 inline-flex size-5 items-center justify-center rounded-md hover:bg-[#FFFFFF]/20 cursor-pointer"
                  title="Anuluj łączenie"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setPickerOpen(true)}
              className="gap-1.5 bg-[#FFFFFF] border-[#DCDCD9] text-[#111111] hover:bg-[#F4F4F2] shadow-sm"
            >
              <Plus className="size-4" />
              <span>Dodaj wzór na stół</span>
            </Button>

            {onGenerateNewProblem && (
              <Button
                onClick={onGenerateNewProblem}
                disabled={generatingNewProblem}
                className={
                  startEmpty || !hasAiAccess
                    ? "gap-1.5 bg-[#DC2626] text-[#FFFFFF] hover:bg-[#B91C1C] shadow-sm"
                    : "gap-1.5 bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85 shadow-sm"
                }
                title={
                  hasAiAccess
                    ? "Wygeneruj nowe zadanie"
                    : "Losuj inne zadanie z katalogu"
                }
              >
                {generatingNewProblem ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : startEmpty || !hasAiAccess ? (
                  <Dices className="size-4" />
                ) : (
                  <Gamepad2 className="size-4" />
                )}
                <span>
                  {generatingNewProblem ? "Generuję..." : "Nowe zadanie"}
                </span>
              </Button>
            )}
          </div>
        </div>

        {instances.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6 pb-24 md:p-6">
            <div className="pointer-events-auto max-w-md rounded-2xl border border-[#DCDCD9] bg-[#FFFFFF] p-6 text-center shadow-sm space-y-3">
              <div className="font-semibold text-ui text-[#111111]">
                Pusty stół modelowania
              </div>
              <p className="text-ui text-[#666664] leading-relaxed">
                Rozkmiń z treści zadania, jakich wzorów potrzebujesz i dodaj je na
                stół. Jeśli utkniesz, odkryj wskazówkę lub podpowiedź wzoru po
                lewej.
              </p>
              <Button
                onClick={() => setPickerOpen(true)}
                className="gap-1.5"
              >
                <Plus className="size-4" />
                <span>Dodaj wzór na stół</span>
              </Button>
            </div>
          </div>
        )}

        <ModelingCanvasContext.Provider value={modelingContextValue}>
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            className="light"
            onInit={handleInit}
            onNodesChange={onFlowNodesChange}
            onConnect={handleConnect}
            onPaneClick={() => {
              (document.activeElement as HTMLElement | null)?.blur?.();
            }}
            connectionRadius={32}
            fitView
            fitViewOptions={FIT_VIEW_OPTIONS}
            minZoom={0.35}
            maxZoom={1.6}
            panOnScrollSpeed={1.35}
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
        </ModelingCanvasContext.Provider>
      </div>

      {/* Mobile-only pending link status pill above bottom circular dock */}
      {pendingSource && (
        <div className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+76px)] left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full border border-[#111111] bg-[#111111] px-3.5 py-1.5 shadow-md text-ui text-[#FFFFFF] whitespace-nowrap">
          <span>Łączenie:</span>
          {pendingSource.symbolLatex && (
            <span className="font-semibold">
              <Latex math={pendingSource.symbolLatex} />
            </span>
          )}
          <span>→ kliknij «Wepnij»</span>
          <button
            type="button"
            onClick={() => setPendingSource(null)}
            className="ml-0.5 inline-flex size-5 items-center justify-center rounded-full hover:bg-[#FFFFFF]/20 cursor-pointer"
            title="Anuluj łączenie"
            aria-label="Anuluj łączenie"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Fixed Non-Scrollable Mobile Bottom Circular Dock */}
      <nav
        aria-label="Menu stołu modelowania"
        className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+14px)] left-1/2 -translate-x-1/2 z-40 touch-none select-none"
      >
        <div className="flex items-center gap-2 rounded-full border border-[#DCDCD9] bg-[#FFFFFF] p-1.5 shadow-[0_6px_24px_rgba(17,17,17,0.12)]">
          <button
            type="button"
            onClick={onBackToMap}
            className="size-[44px] rounded-full bg-[#F4F4F2] text-[#111111] hover:bg-[#ECECEB] inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
            title="Wróć na mapę"
            aria-label="Wróć na mapę"
          >
            <ArrowLeft className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("problem")}
            aria-pressed={mobileTab === "problem"}
            className={[
              "size-[44px] rounded-full inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation",
              mobileTab === "problem"
                ? "bg-[#111111] text-[#FFFFFF]"
                : "bg-[#F4F4F2] text-[#111111] hover:bg-[#ECECEB]",
            ].join(" ")}
            title="Treść zadania"
            aria-label="Treść zadania"
          >
            <FileText className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("canvas")}
            aria-pressed={mobileTab === "canvas"}
            className={[
              "relative size-[44px] rounded-full inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation",
              mobileTab === "canvas"
                ? "bg-[#111111] text-[#FFFFFF]"
                : "bg-[#F4F4F2] text-[#111111] hover:bg-[#ECECEB]",
            ].join(" ")}
            title="Stół modelowania"
            aria-label="Stół modelowania"
          >
            <Layers className="size-4" />
            {instances.length > 0 && (
              <span
                className={[
                  "absolute top-1.5 right-1.5 size-2 rounded-full",
                  mobileTab === "canvas"
                    ? "bg-[#FFFFFF]"
                    : "bg-[#111111]",
                ].join(" ")}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileTab("canvas");
              setPickerOpen(true);
            }}
            className="size-[44px] rounded-full bg-[#F4F4F2] text-[#111111] hover:bg-[#ECECEB] inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
            title="Dodaj wzór na stół"
            aria-label="Dodaj wzór na stół"
          >
            <Plus className="size-4" />
          </button>

          {onGenerateNewProblem && (
            <button
              type="button"
              onClick={onGenerateNewProblem}
              disabled={generatingNewProblem}
              className={[
                "size-[44px] rounded-full inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation disabled:opacity-50",
                startEmpty || !hasAiAccess
                  ? "bg-[#DC2626] text-[#FFFFFF] hover:bg-[#B91C1C]"
                  : "bg-[#111111] text-[#FFFFFF] hover:bg-[#111111]/85",
              ].join(" ")}
              title={
                hasAiAccess ? "Nowe zadanie" : "Losuj inne zadanie z katalogu"
              }
              aria-label={
                hasAiAccess ? "Nowe zadanie" : "Losuj inne zadanie z katalogu"
              }
            >
              {generatingNewProblem ? (
                <Loader2 className="size-4 animate-spin" />
              ) : startEmpty || !hasAiAccess ? (
                <Dices className="size-4" />
              ) : (
                <Gamepad2 className="size-4" />
              )}
            </button>
          )}
        </div>
      </nav>

      {/* Add Formula Modal */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Dodaj wzór na stół modelowania</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Szukaj po nazwie wzoru lub dziale..."
            value={pickerQuery}
            onChange={(e) => setPickerQuery(e.target.value)}
            autoFocus
          />
          <ScrollArea className="h-[340px] pr-2">
            <div className="space-y-2.5">
              {filteredPickerFormulas.map((f) => {
                const pos = ATLAS_LAYOUT.positions[f.id];
                const grad = getFormulaGradient(
                  f.domainId,
                  f.id,
                  pos?.indexInDomain ?? 0
                );
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleAddFormula(f.id)}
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
                        {DOMAIN_MAP[f.domainId].name}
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
        </DialogContent>
      </Dialog>

      {/* Fullscreen Schematic Modal */}
      <Dialog
        open={diagramModalOpen && Boolean(diagram)}
        onOpenChange={setDiagramModalOpen}
      >
        <DialogContent
          showCloseButton={false}
          className="w-[95vw] max-w-[95vw] sm:max-w-[95vw] h-[90vh] flex flex-col p-6 gap-4 bg-[#FFFFFF] border border-[#DCDCD9]"
        >
          <DialogHeader className="shrink-0 flex-row items-center justify-between gap-3">
            <DialogTitle className="flex items-center gap-2 text-ui font-semibold text-[#111111]">
              <PenTool className="size-4 shrink-0" />
              <span>Schemat zadania</span>
            </DialogTitle>
            <div className="flex items-center gap-1">
              {hasAiAccess && (
                <button
                  type="button"
                  onClick={() => void handleGenerateDiagram()}
                  disabled={generatingDiagram}
                  className="inline-flex size-8 items-center justify-center rounded-lg text-[#666664] hover:bg-[#ECECEB] hover:text-[#111111] cursor-pointer"
                  title="Narysuj nowy schemat"
                  aria-label="Narysuj nowy schemat"
                >
                  <RefreshCw
                    className={`size-4 ${
                      generatingDiagram ? "animate-spin" : ""
                    }`}
                  />
                </button>
              )}
              <button
                type="button"
                onClick={() => setDiagramModalOpen(false)}
                className="inline-flex size-8 items-center justify-center rounded-lg text-[#666664] hover:bg-[#ECECEB] hover:text-[#111111] cursor-pointer"
                title="Zamknij"
                aria-label="Zamknij pełny ekran"
              >
                <X className="size-4" />
              </button>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 rounded-xl border border-[#DCDCD9] bg-[#F7F7F5] p-6 flex items-center justify-center overflow-hidden">
            <div className="w-full h-full rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] p-6 flex items-center justify-center overflow-hidden">
              {diagram && (
                <ProblemDiagram
                  spec={diagram}
                  className="w-full h-full max-w-full max-h-full block select-none"
                />
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
