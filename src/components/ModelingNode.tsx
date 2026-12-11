"use client";

import { memo, useMemo, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import {
  Check,
  Copy,
  Flag,
  Link2,
  Unlink,
  X,
} from "lucide-react";
import { Latex } from "@/components/Latex";
import { FORMULA_MAP } from "@/data/formulas";
import { getFormulaGradient } from "@/lib/gradients";
import type { EvaluatedModelingNode } from "@/lib/modeling-engine";
import {
  convertFromSI,
  convertToSI,
  formatPhysicsNumber,
  getUnitOptions,
} from "@/lib/units";
import type { ModelingNodeInstance } from "@/types/physics";

export type ModelingNodeData = {
  instance: ModelingNodeInstance;
  indexInDomain: number;
  evaluated?: EvaluatedModelingNode;
  isFinalNode: boolean;
  pendingSourceNodeId: string | null;
  onChangeTargetVar: (instanceId: string, varId: string) => void;
  onChangeManualSI: (
    instanceId: string,
    varId: string,
    siValue: number
  ) => void;
  onDuplicate: (instanceId: string) => void;
  onRemove: (instanceId: string) => void;
  onSetFinalNode: (instanceId: string) => void;
  onStartLinkFrom: (instanceId: string) => void;
  onCompleteLinkTo: (targetInstanceId: string, targetVar: string) => void;
  onUnlinkVar: (targetInstanceId: string, targetVar: string) => void;
};

export type ModelingFlowNode = Node<ModelingNodeData, "modelingFormula">;

function ModelingNodeComponent({ data }: NodeProps<ModelingFlowNode>) {
  const {
    instance,
    indexInDomain,
    evaluated,
    isFinalNode,
    pendingSourceNodeId,
  } = data;

  const formula = FORMULA_MAP[instance.formulaId];
  const [unitIndices, setUnitIndices] = useState<Record<string, number>>({});

  const gradient = useMemo(() => {
    if (!formula) {
      return getFormulaGradient("kinematics", instance.formulaId, 0);
    }
    return getFormulaGradient(formula.domainId, formula.id, indexInDomain);
  }, [formula, instance.formulaId, indexInDomain]);

  if (!formula) return null;

  const activeForm =
    formula.forms[instance.targetVar] ?? formula.forms[formula.defaultTarget];
  const targetVarDef = formula.variables.find(
    (v) => v.id === instance.targetVar
  );

  const isLinkingSelf = pendingSourceNodeId === instance.instanceId;
  const canReceiveLink =
    Boolean(pendingSourceNodeId) && !isLinkingSelf;

  const targetUnitOptions = targetVarDef
    ? getUnitOptions(targetVarDef.unitFamily)
    : getUnitOptions("none");
  const targetUnitIdx = unitIndices[instance.targetVar] ?? 0;
  const targetActiveUnit =
    targetUnitOptions[targetUnitIdx % targetUnitOptions.length];
  const outputDisplayVal =
    evaluated && evaluated.outputSI !== null && targetVarDef
      ? convertFromSI(
          evaluated.outputSI,
          targetVarDef.unitFamily,
          targetUnitIdx
        )
      : null;

  const cycleUnit = (varId: string, len: number) => {
    setUnitIndices((prev) => ({
      ...prev,
      [varId]: ((prev[varId] ?? 0) + 1) % len,
    }));
  };

  return (
    <div
      style={{
        background: gradient.background,
        color: gradient.ink,
        borderColor: isFinalNode ? "#111111" : gradient.borderColor,
      }}
      className={[
        "relative min-w-[380px] w-max rounded-2xl border shadow-[0_4px_16px_rgba(17,17,17,0.08)] transition-all select-none",
        isFinalNode
          ? "ring-2 ring-[#111111] ring-offset-2 ring-offset-[#ECECEB]"
          : "",
      ].join(" ")}
    >
      {/* Header chrome */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5">
        <span className="truncate text-[16px] font-semibold">
          {formula.name}
        </span>

        <div className="nodrag nopan flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => data.onSetFinalNode(instance.instanceId)}
            style={{
              backgroundColor: isFinalNode
                ? gradient.ink
                : gradient.surfaceOverlay,
              color: isFinalNode
                ? gradient.isDark
                  ? "#111111"
                  : "#FAFAFA"
                : gradient.ink,
            }}
            className="inline-flex size-7 items-center justify-center rounded-md cursor-pointer"
            title="Oznacz jako wynik końcowy zadania"
          >
            <Flag className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => data.onDuplicate(instance.instanceId)}
            style={{ backgroundColor: gradient.surfaceOverlay }}
            className="inline-flex size-7 items-center justify-center rounded-md cursor-pointer hover:opacity-80"
            title="Duplikuj kartę (np. dla drugiego ciała lub stanu)"
          >
            <Copy className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => data.onRemove(instance.instanceId)}
            style={{ backgroundColor: gradient.surfaceOverlay }}
            className="inline-flex size-7 items-center justify-center rounded-md cursor-pointer hover:opacity-80"
            title="Usuń ze stołu modelowania"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Centered LaTeX formula */}
      <div className="flex items-center justify-center px-8 py-6 text-center whitespace-nowrap overflow-visible">
        <Latex math={activeForm.latex} displayMode />
      </div>

      {/* Target selector */}
      <div
        className="nodrag nopan border-t px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: gradient.borderColor }}
      >
        <span className="text-[16px]" style={{ color: gradient.inkMuted }}>
          Wyjście:
        </span>
        <div className="flex flex-wrap gap-1">
          {formula.variables
            .filter((v) => !v.isConstant && Boolean(formula.forms[v.id]))
            .map((v) => {
              const active = instance.targetVar === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() =>
                    data.onChangeTargetVar(instance.instanceId, v.id)
                  }
                  style={{
                    backgroundColor: active
                      ? gradient.ink
                      : gradient.surfaceOverlay,
                    color: active
                      ? gradient.isDark
                        ? "#111111"
                        : "#FAFAFA"
                      : gradient.ink,
                  }}
                  className="rounded-md px-2 py-0.5 text-[16px] font-semibold cursor-pointer"
                >
                  <Latex math={v.symbolLatex} />
                </button>
              );
            })}
        </div>
      </div>

      {/* Input rows with target handles & click-to-wire */}
      <div
        className="nodrag nopan border-t px-4 py-3 space-y-2.5"
        style={{ borderColor: gradient.borderColor }}
      >
        {formula.variables
          .filter((v) => v.id !== instance.targetVar)
          .map((v) => {
            const wired = evaluated?.wiredInputVars[v.id];
            const options = getUnitOptions(v.unitFamily);
            const uIdx = unitIndices[v.id] ?? 0;
            const activeOpt = options[uIdx % options.length];
            const effectiveSI =
              evaluated?.effectiveSI[v.id] ??
              instance.manualSI[v.id] ??
              v.defaultSI;
            const displayVal = convertFromSI(effectiveSI, v.unitFamily, uIdx);

            return (
              <div
                key={v.id}
                className="relative flex items-center justify-between gap-2 text-[16px]"
              >
                {!v.isConstant && (
                  <Handle
                    type="target"
                    position={Position.Left}
                    id={`in:${v.id}`}
                    style={{
                      left: -22,
                      background: wired ? "#111111" : "#FFFFFF",
                      border: "2px solid #111111",
                      width: 11,
                      height: 11,
                    }}
                  />
                )}

                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold shrink-0">
                    <Latex math={v.symbolLatex} />
                  </span>
                  <span
                    className="truncate"
                    style={{ color: gradient.inkMuted }}
                    title={v.name}
                  >
                    {v.name}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canReceiveLink && !v.isConstant && (
                    <button
                      type="button"
                      onClick={() =>
                        data.onCompleteLinkTo(instance.instanceId, v.id)
                      }
                      className="inline-flex items-center gap-1 rounded-md bg-[#111111] text-[#FFFFFF] px-2 py-0.5 text-[16px] cursor-pointer"
                    >
                      <Check className="size-3.5" />
                      <span>Wepnij</span>
                    </button>
                  )}

                  {wired ? (
                    <div
                      className="flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[16px]"
                      style={{ backgroundColor: gradient.surfaceOverlay }}
                    >
                      <span className="font-semibold">
                        {formatPhysicsNumber(displayVal)} {activeOpt.label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          data.onUnlinkVar(instance.instanceId, v.id)
                        }
                        className="cursor-pointer opacity-75 hover:opacity-100"
                        title="Odepnij połączenie"
                      >
                        <Unlink className="size-3.5" />
                      </button>
                    </div>
                  ) : v.isConstant ? (
                    <span
                      className="rounded-md px-2 py-0.5 text-[16px]"
                      style={{ backgroundColor: gradient.surfaceOverlay }}
                    >
                      {formatPhysicsNumber(displayVal)} {activeOpt.label}
                    </span>
                  ) : (
                    <>
                      <input
                        type="number"
                        step="any"
                        value={Number(displayVal.toPrecision(4))}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          if (!Number.isFinite(parsed)) return;
                          const nextSI = convertToSI(
                            parsed,
                            v.unitFamily,
                            uIdx
                          );
                          data.onChangeManualSI(
                            instance.instanceId,
                            v.id,
                            nextSI
                          );
                        }}
                        style={{
                          backgroundColor: gradient.surfaceOverlay,
                          borderColor: gradient.borderColor,
                          color: gradient.ink,
                        }}
                        className="w-20 rounded-md border px-2 py-0.5 text-right text-[16px] outline-none"
                      />
                      {options.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => cycleUnit(v.id, options.length)}
                          style={{ backgroundColor: gradient.surfaceOverlay }}
                          className="rounded-md px-2 py-0.5 text-[16px] font-semibold cursor-pointer"
                          title="Zmień jednostkę"
                        >
                          {activeOpt.label}
                        </button>
                      ) : (
                        <span
                          className="text-[16px]"
                          style={{ color: gradient.inkMuted }}
                        >
                          {activeOpt.label}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
      </div>

      {/* Output footer + source handle */}
      <div
        className="nodrag nopan relative border-t px-4 py-3 flex items-center justify-between gap-2 rounded-b-2xl"
        style={{
          borderColor: gradient.borderColor,
          backgroundColor: gradient.surfaceOverlay,
        }}
      >
        <div className="flex items-center gap-1.5 text-[16px] min-w-0">
          {evaluated?.error ? (
            <span className="truncate font-semibold">{evaluated.error}</span>
          ) : (
            <>
              <span>Wynik:</span>
              <span className="font-semibold">
                {targetVarDef && <Latex math={targetVarDef.symbolLatex} />} ={" "}
                {formatPhysicsNumber(outputDisplayVal)}
              </span>
              {targetUnitOptions.length > 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    cycleUnit(instance.targetVar, targetUnitOptions.length)
                  }
                  style={{
                    backgroundColor: gradient.ink,
                    color: gradient.isDark ? "#111111" : "#FAFAFA",
                  }}
                  className="rounded-md px-2 py-0.5 text-[16px] font-semibold cursor-pointer"
                >
                  {targetActiveUnit.label}
                </button>
              ) : (
                <span>{targetActiveUnit.label}</span>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => data.onStartLinkFrom(instance.instanceId)}
          style={{
            backgroundColor: isLinkingSelf
              ? "#111111"
              : gradient.surfaceOverlay,
            color: isLinkingSelf ? "#FFFFFF" : gradient.ink,
          }}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[16px] font-semibold cursor-pointer shrink-0"
          title="Połącz ten wynik ze zmienną w innym wzorze"
        >
          <Link2 className="size-3.5" />
          <span>{isLinkingSelf ? "Wybierz wejście..." : "Połącz"}</span>
        </button>

        <Handle
          type="source"
          position={Position.Right}
          id="out"
          style={{
            right: -6,
            background: "#111111",
            border: "2px solid #FFFFFF",
            width: 12,
            height: 12,
          }}
        />
      </div>
    </div>
  );
}

export const ModelingNode = memo(ModelingNodeComponent);
