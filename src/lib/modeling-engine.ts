import { computeFormulaTarget, getFormulaById } from "@/data/formulas";
import { getBaseSIUnitLabel } from "@/lib/units";
import { getSubstitutionById } from "@/lib/variable-substitutions";
import type { ModelingNodeInstance, VariableLink } from "@/types/physics";

export interface EvaluatedModelingNode {
  instanceId: string;
  formulaId: string;
  targetVar: string;
  effectiveSI: Record<string, number>;
  wiredInputVars: Record<
    string,
    {
      fromNodeId: string;
      fromFormulaName: string;
      fromVar?: string;
      valueSI: number;
    }
  >;
  outputSI: number | null;
  outputUnit: string;
  inCycle: boolean;
  error: string | null;
}

export interface EvaluatedModelingEdge {
  id: string;
  sourceNodeId: string;
  sourceVar?: string;
  targetNodeId: string;
  targetVar: string;
  valueSI: number | null;
  unitLabel: string;
}

export interface ModelingGraphEvaluation {
  nodes: Record<string, EvaluatedModelingNode>;
  edges: Record<string, EvaluatedModelingEdge>;
  hasCycle: boolean;
  cycleNodeIds: string[];
}

export function evaluateModelingGraph(
  instances: ModelingNodeInstance[],
  links: VariableLink[]
): ModelingGraphEvaluation {
  const instanceMap = new Map(instances.map((n) => [n.instanceId, n]));
  const adj = new Map<string, VariableLink[]>();
  const inDegree = new Map<string, number>();

  for (const inst of instances) {
    adj.set(inst.instanceId, []);
    inDegree.set(inst.instanceId, 0);
  }

  const validLinks = links.filter(
    (l) =>
      instanceMap.has(l.sourceNodeId) &&
      instanceMap.has(l.targetNodeId) &&
      l.sourceNodeId !== l.targetNodeId
  );

  for (const link of validLinks) {
    adj.get(link.sourceNodeId)?.push(link);
    inDegree.set(link.targetNodeId, (inDegree.get(link.targetNodeId) ?? 0) + 1);
  }

  // Kahn's topological sort
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const order: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    order.push(curr);
    for (const edge of adj.get(curr) ?? []) {
      const nextDeg = (inDegree.get(edge.targetNodeId) ?? 0) - 1;
      inDegree.set(edge.targetNodeId, nextDeg);
      if (nextDeg === 0) {
        queue.push(edge.targetNodeId);
      }
    }
  }

  const visitedSet = new Set(order);
  const cycleNodeIds = instances
    .map((n) => n.instanceId)
    .filter((id) => !visitedSet.has(id));
  const hasCycle = cycleNodeIds.length > 0;

  const evalNodes: Record<string, EvaluatedModelingNode> = {};
  const evalEdges: Record<string, EvaluatedModelingEdge> = {};

  // Pre-seed every node with its manual values, constants & substituted defaults
  for (const inst of instances) {
    const formula = getFormulaById(inst.formulaId);
    const effectiveSI: Record<string, number> = { ...inst.manualSI };
    if (formula) {
      for (const v of formula.variables) {
        if (effectiveSI[v.id] === undefined) {
          const sub = getSubstitutionById(inst.substitutions?.[v.id]);
          effectiveSI[v.id] =
            sub && sub.fromUnitFamily === v.unitFamily
              ? sub.defaultNewSI
              : v.defaultSI;
        }
        if (v.isConstant) {
          effectiveSI[v.id] = v.defaultSI;
        }
      }
    }
    const targetVariable = formula?.variables.find(
      (v) => v.id === inst.targetVar
    );
    const targetSub = targetVariable
      ? getSubstitutionById(inst.substitutions?.[inst.targetVar])
      : undefined;
    const outputUnitFamily =
      targetSub && targetVariable && targetSub.fromUnitFamily === targetVariable.unitFamily
        ? targetSub.newUnitFamily
        : targetVariable?.unitFamily;
    evalNodes[inst.instanceId] = {
      instanceId: inst.instanceId,
      formulaId: inst.formulaId,
      targetVar: inst.targetVar,
      effectiveSI,
      wiredInputVars: {},
      outputSI: null,
      outputUnit: outputUnitFamily
        ? getBaseSIUnitLabel(outputUnitFamily)
        : "—",
      inCycle: cycleNodeIds.includes(inst.instanceId),
      error: cycleNodeIds.includes(inst.instanceId)
        ? "Wykryto pętlę połączeń między wzorami"
        : null,
    };
  }

  // Evaluate in topological order and propagate outputs along outgoing edges
  for (const nodeId of order) {
    const inst = instanceMap.get(nodeId)!;
    const formula = getFormulaById(inst.formulaId);
    const evalNode = evalNodes[nodeId];

    if (!formula) {
      evalNode.error = "Nieznany wzór";
      continue;
    }

    const rawInputsForFormula: Record<string, number> = {
      ...evalNode.effectiveSI,
    };
    let subError: string | null = null;
    for (const v of formula.variables) {
      if (v.id === inst.targetVar || v.isConstant) continue;
      const sub = getSubstitutionById(inst.substitutions?.[v.id]);
      if (sub && sub.fromUnitFamily === v.unitFamily) {
        const converted = sub.toOriginalSI(evalNode.effectiveSI[v.id]);
        if (converted === null || !Number.isFinite(converted)) {
          subError = "Nieprawidłowa wartość po podstawieniu (np. dzielenie przez zero)";
          break;
        }
        rawInputsForFormula[v.id] = converted;
      }
    }

    let output = subError
      ? null
      : computeFormulaTarget(formula, inst.targetVar, rawInputsForFormula);
    if (output !== null) {
      const targetVarDef = formula.variables.find(
        (v) => v.id === inst.targetVar
      );
      const targetSub = targetVarDef
        ? getSubstitutionById(inst.substitutions?.[inst.targetVar])
        : undefined;
      if (targetSub && targetVarDef && targetSub.fromUnitFamily === targetVarDef.unitFamily) {
        const transformed = targetSub.fromOriginalSI(output);
        output =
          transformed !== null && Number.isFinite(transformed)
            ? transformed
            : null;
      }
    }

    evalNode.outputSI = output;
    if (output === null) {
      evalNode.error =
        subError ?? "Nieprawidłowe wartości wejściowe (np. dzielenie przez zero)";
    }

    const outgoing = adj.get(nodeId) ?? [];
    for (const edge of outgoing) {
      const effectiveSourceVar = edge.sourceVar ?? inst.targetVar;
      const usesComputedOutput =
        !edge.sourceVar || edge.sourceVar === inst.targetVar;

      let edgeVal: number | null;
      let sourceEdgeUnitLabel: string;

      if (usesComputedOutput) {
        edgeVal = output;
        sourceEdgeUnitLabel = evalNode.outputUnit;
      } else {
        const rawVal = evalNode.effectiveSI[effectiveSourceVar];
        edgeVal = Number.isFinite(rawVal) ? rawVal : null;
        const sourceVarDef = formula.variables.find(
          (v) => v.id === effectiveSourceVar
        );
        const sourceSub = sourceVarDef
          ? getSubstitutionById(inst.substitutions?.[effectiveSourceVar])
          : undefined;
        const sourceUnitFamily =
          sourceSub &&
          sourceVarDef &&
          sourceSub.fromUnitFamily === sourceVarDef.unitFamily
            ? sourceSub.newUnitFamily
            : sourceVarDef?.unitFamily;
        sourceEdgeUnitLabel = sourceUnitFamily
          ? getBaseSIUnitLabel(sourceUnitFamily)
          : "—";
      }

      const targetEval = evalNodes[edge.targetNodeId];
      const targetInst = instanceMap.get(edge.targetNodeId);
      const targetFormula = targetInst
        ? getFormulaById(targetInst.formulaId)
        : undefined;
      const targetVarDef = targetFormula?.variables.find(
        (v) => v.id === edge.targetVar
      );
      const targetInputSub = targetVarDef
        ? getSubstitutionById(targetInst?.substitutions?.[edge.targetVar])
        : undefined;
      const targetEdgeFamily =
        targetInputSub &&
        targetVarDef &&
        targetInputSub.fromUnitFamily === targetVarDef.unitFamily
          ? targetInputSub.newUnitFamily
          : targetVarDef?.unitFamily;

      evalEdges[edge.id] = {
        id: edge.id,
        sourceNodeId: edge.sourceNodeId,
        sourceVar: effectiveSourceVar,
        targetNodeId: edge.targetNodeId,
        targetVar: edge.targetVar,
        valueSI: edgeVal,
        unitLabel: targetEdgeFamily
          ? getBaseSIUnitLabel(targetEdgeFamily)
          : sourceEdgeUnitLabel,
      };

      if (edgeVal !== null && targetEval && edge.targetVar !== targetEval.targetVar) {
        targetEval.effectiveSI[edge.targetVar] = edgeVal;
        targetEval.wiredInputVars[edge.targetVar] = {
          fromNodeId: nodeId,
          fromFormulaName: formula.name,
          fromVar: effectiveSourceVar,
          valueSI: edgeVal,
        };
      }
    }
  }

  // Ensure cycle edges are represented in evalEdges too
  for (const edge of validLinks) {
    if (!evalEdges[edge.id]) {
      evalEdges[edge.id] = {
        id: edge.id,
        sourceNodeId: edge.sourceNodeId,
        sourceVar: edge.sourceVar ?? instanceMap.get(edge.sourceNodeId)?.targetVar,
        targetNodeId: edge.targetNodeId,
        targetVar: edge.targetVar,
        valueSI: null,
        unitLabel: evalNodes[edge.sourceNodeId]?.outputUnit ?? "—",
      };
    }
  }

  return {
    nodes: evalNodes,
    edges: evalEdges,
    hasCycle,
    cycleNodeIds,
  };
}
