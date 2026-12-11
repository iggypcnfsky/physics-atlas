import { computeFormulaTarget, getFormulaById } from "@/data/formulas";
import { getBaseSIUnitLabel } from "@/lib/units";
import type { ModelingNodeInstance, VariableLink } from "@/types/physics";

export interface EvaluatedModelingNode {
  instanceId: string;
  formulaId: string;
  targetVar: string;
  effectiveSI: Record<string, number>;
  wiredInputVars: Record<
    string,
    { fromNodeId: string; fromFormulaName: string; valueSI: number }
  >;
  outputSI: number | null;
  outputUnit: string;
  inCycle: boolean;
  error: string | null;
}

export interface EvaluatedModelingEdge {
  id: string;
  sourceNodeId: string;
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

  // Pre-seed every node with its manual values & constants
  for (const inst of instances) {
    const formula = getFormulaById(inst.formulaId);
    const effectiveSI: Record<string, number> = { ...inst.manualSI };
    if (formula) {
      for (const v of formula.variables) {
        if (effectiveSI[v.id] === undefined) {
          effectiveSI[v.id] = v.defaultSI;
        }
        if (v.isConstant) {
          effectiveSI[v.id] = v.defaultSI;
        }
      }
    }
    const targetVariable = formula?.variables.find(
      (v) => v.id === inst.targetVar
    );
    evalNodes[inst.instanceId] = {
      instanceId: inst.instanceId,
      formulaId: inst.formulaId,
      targetVar: inst.targetVar,
      effectiveSI,
      wiredInputVars: {},
      outputSI: null,
      outputUnit: targetVariable
        ? getBaseSIUnitLabel(targetVariable.unitFamily)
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

    const output = computeFormulaTarget(
      formula,
      inst.targetVar,
      evalNode.effectiveSI
    );
    evalNode.outputSI = output;
    if (output === null) {
      evalNode.error = "Nieprawidłowe wartości wejściowe (np. dzielenie przez zero)";
    }

    const outgoing = adj.get(nodeId) ?? [];
    for (const edge of outgoing) {
      const targetEval = evalNodes[edge.targetNodeId];
      const targetInst = instanceMap.get(edge.targetNodeId);
      const targetFormula = targetInst
        ? getFormulaById(targetInst.formulaId)
        : undefined;
      const targetVarDef = targetFormula?.variables.find(
        (v) => v.id === edge.targetVar
      );

      evalEdges[edge.id] = {
        id: edge.id,
        sourceNodeId: edge.sourceNodeId,
        targetNodeId: edge.targetNodeId,
        targetVar: edge.targetVar,
        valueSI: output,
        unitLabel: targetVarDef
          ? getBaseSIUnitLabel(targetVarDef.unitFamily)
          : evalNode.outputUnit,
      };

      if (output !== null && targetEval && edge.targetVar !== targetEval.targetVar) {
        targetEval.effectiveSI[edge.targetVar] = output;
        targetEval.wiredInputVars[edge.targetVar] = {
          fromNodeId: nodeId,
          fromFormulaName: formula.name,
          valueSI: output,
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
