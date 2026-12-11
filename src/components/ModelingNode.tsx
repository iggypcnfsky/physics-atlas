"use client";

import { createContext, memo, useContext, useEffect, useMemo, useState } from "react";
import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import {
  ArrowLeftRight,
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
import { ATLAS_LAYOUT } from "@/lib/layout";
import type { EvaluatedModelingNode } from "@/lib/modeling-engine";
import {
  getCompatibleProducerFormulas,
  getEffectiveVariableMeta,
  getSubstitutedFormLatex,
  getSubstitutionsForVariable,
} from "@/lib/variable-substitutions";
import {
  convertFromSI,
  convertToSI,
  formatPhysicsNumber,
  getUnitOptions,
} from "@/lib/units";
import type { ModelingNodeInstance } from "@/types/physics";

export type PendingLinkSource = {
  nodeId: string;
  sourceVar?: string;
  symbolLatex: string;
};

export interface ModelingCanvasContextValue {
  instancesById: Record<string, ModelingNodeInstance>;
  evaluatedById: Record<string, EvaluatedModelingNode>;
  finalNodeId: string | null;
  pendingSource: PendingLinkSource | null;
  outgoingCountsByNode: Record<string, Record<string, number>>;
  onChangeTargetVar: (instanceId: string, varId: string) => void;
  onChangeManualSI: (
    instanceId: string,
    varId: string,
    siValue: number
  ) => void;
  onDuplicate: (instanceId: string) => void;
  onRemove: (instanceId: string) => void;
  onSetFinalNode: (instanceId: string) => void;
  onStartLinkFrom: (
    instanceId: string,
    sourceVar?: string,
    symbolLatex?: string
  ) => void;
  onCompleteLinkTo: (targetInstanceId: string, targetVar: string) => void;
  onUnlinkVar: (targetInstanceId: string, targetVar: string) => void;
  onSubstituteVar: (
    instanceId: string,
    varId: string,
    substitutionId: string | null
  ) => void;
  onSpawnAndLinkFormula: (
    targetInstanceId: string,
    targetVar: string,
    sourceFormulaId: string
  ) => void;
}

export const ModelingCanvasContext =
  createContext<ModelingCanvasContextValue | null>(null);

const EMPTY_COUNTS: Record<string, number> = {};

export type ModelingNodeData = {
  instanceId: string;
};

export type ModelingFlowNode = Node<ModelingNodeData, "modelingFormula">;

function ModelingNodeComponent({ id, data }: NodeProps<ModelingFlowNode>) {
  const ctx = useContext(ModelingCanvasContext);
  const updateNodeInternals = useUpdateNodeInternals();
  const [unitIndices, setUnitIndices] = useState<Record<string, number>>({});
  const [swapMenuVar, setSwapMenuVar] = useState<string | null>(null);

  const instance = ctx?.instancesById[data.instanceId];
  const formula = instance ? FORMULA_MAP[instance.formulaId] : undefined;
  const evaluated = instance ? ctx?.evaluatedById[instance.instanceId] : undefined;
  const isFinalNode = Boolean(
    instance && ctx?.finalNodeId === instance.instanceId
  );
  const pendingSource = ctx?.pendingSource ?? null;
  const outgoingCounts =
    (instance && ctx?.outgoingCountsByNode[instance.instanceId]) ||
    EMPTY_COUNTS;
  const indexInDomain = instance
    ? (ATLAS_LAYOUT.positions[instance.formulaId]?.indexInDomain ?? 0)
    : 0;

  const subsKey = JSON.stringify(instance?.substitutions ?? null);
  const hasEvalError = Boolean(evaluated?.error);
  const targetVar = instance?.targetVar ?? "";
  const formulaId = instance?.formulaId ?? "";

  useEffect(() => {
    if (!instance) return;
    updateNodeInternals(id);
    const raf = requestAnimationFrame(() => updateNodeInternals(id));
    return () => cancelAnimationFrame(raf);
  }, [
    id,
    instance,
    formulaId,
    targetVar,
    subsKey,
    swapMenuVar,
    hasEvalError,
    updateNodeInternals,
  ]);

  const gradient = useMemo(() => {
    if (!formula) {
      return getFormulaGradient("kinematics", formulaId || "default", 0);
    }
    return getFormulaGradient(formula.domainId, formula.id, indexInDomain);
  }, [formula, formulaId, indexInDomain]);

  if (!ctx || !instance || !formula) return null;

  const displayLatex = getSubstitutedFormLatex(
    formula,
    instance.targetVar,
    instance.substitutions
  );
  const targetVarDef = formula.variables.find(
    (v) => v.id === instance.targetVar
  );
  const targetMeta = targetVarDef
    ? getEffectiveVariableMeta(
        targetVarDef,
        instance.substitutions?.[targetVarDef.id]
      )
    : null;
  const targetSubs = targetVarDef
    ? getSubstitutionsForVariable(targetVarDef)
    : [];

  const isLinkingSelf = pendingSource?.nodeId === instance.instanceId;
  const isLinkingOutput = isLinkingSelf && !pendingSource?.sourceVar;
  const canReceiveLink = Boolean(pendingSource) && !isLinkingSelf;
  const footerOutCount = outgoingCounts.out ?? 0;

  const targetUnitOptions = targetMeta
    ? getUnitOptions(targetMeta.unitFamily)
    : getUnitOptions("none");
  const targetUnitIdx = unitIndices[instance.targetVar] ?? 0;
  const targetActiveUnit =
    targetUnitOptions[targetUnitIdx % targetUnitOptions.length];
  const outputDisplayVal =
    evaluated && evaluated.outputSI !== null && targetMeta
      ? convertFromSI(
          evaluated.outputSI,
          targetMeta.unitFamily,
          targetUnitIdx
        )
      : null;

  const activeSubChips = formula.variables
    .map((v) => {
      const subId = instance.substitutions?.[v.id];
      const meta = getEffectiveVariableMeta(v, subId);
      return meta.substitution
        ? { varId: v.id, label: meta.substitution.label }
        : null;
    })
    .filter((x): x is { varId: string; label: string } => Boolean(x));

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
        "relative min-w-[380px] w-max rounded-2xl border shadow-[0_4px_16px_rgba(17,17,17,0.08)] select-none",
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
            onClick={() => ctx.onSetFinalNode(instance.instanceId)}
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
            onClick={() => ctx.onDuplicate(instance.instanceId)}
            style={{ backgroundColor: gradient.surfaceOverlay }}
            className="inline-flex size-7 items-center justify-center rounded-md cursor-pointer hover:opacity-80"
            title="Duplikuj kartę (np. dla drugiego ciała lub stanu)"
          >
            <Copy className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => ctx.onRemove(instance.instanceId)}
            style={{ backgroundColor: gradient.surfaceOverlay }}
            className="inline-flex size-7 items-center justify-center rounded-md cursor-pointer hover:opacity-80"
            title="Usuń ze stołu modelowania"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Centered LaTeX formula */}
      <div className="flex flex-col items-center justify-center px-8 py-6 text-center whitespace-nowrap overflow-visible">
        <Latex math={displayLatex} displayMode />
        {activeSubChips.length > 0 && (
          <div className="nodrag nopan mt-2 flex flex-wrap items-center justify-center gap-1.5">
            {activeSubChips.map((chip) => (
              <span
                key={chip.varId}
                style={{ backgroundColor: gradient.surfaceOverlay }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[16px]"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={() =>
                    ctx.onSubstituteVar(instance.instanceId, chip.varId, null)
                  }
                  className="cursor-pointer opacity-75 hover:opacity-100"
                  title="Przywróć oryginalną zmienną"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Target selector */}
      <div
        className="nodrag nopan border-t px-4 py-2.5 space-y-2"
        style={{ borderColor: gradient.borderColor }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[16px]" style={{ color: gradient.inkMuted }}>
            Wyjście:
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {formula.variables
              .filter((v) => !v.isConstant && Boolean(formula.forms[v.id]))
              .map((v) => {
                const active = instance.targetVar === v.id;
                const meta = getEffectiveVariableMeta(
                  v,
                  instance.substitutions?.[v.id]
                );
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSwapMenuVar(null);
                      ctx.onChangeTargetVar(instance.instanceId, v.id);
                    }}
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
                    <Latex math={meta.symbolLatex} />
                  </button>
                );
              })}
            {targetVarDef && targetSubs.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSwapMenuVar((curr) =>
                    curr === targetVarDef.id ? null : targetVarDef.id
                  )
                }
                style={{ backgroundColor: gradient.surfaceOverlay }}
                className="inline-flex size-7 items-center justify-center rounded-md cursor-pointer hover:opacity-80"
                title="Zamień wyjście na inną wielkość (np. f ↔ T ↔ ω)"
              >
                <ArrowLeftRight className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {targetVarDef && swapMenuVar === targetVarDef.id && (
          <div className="rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] p-2.5 text-[#111111] space-y-1.5 shadow-sm">
            <div className="font-semibold text-[16px]">
              Przekształć symbol w tym wzorze
            </div>
            <div className="flex flex-wrap gap-1.5">
              {targetSubs.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    ctx.onSubstituteVar(
                      instance.instanceId,
                      targetVarDef.id,
                      sub.id
                    );
                    setSwapMenuVar(null);
                  }}
                  className={[
                    "rounded-lg border px-2.5 py-1 text-[16px] cursor-pointer",
                    instance.substitutions?.[targetVarDef.id] === sub.id
                      ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                      : "border-[#DCDCD9] bg-[#F7F7F5] text-[#111111] hover:bg-[#ECECEB]",
                  ].join(" ")}
                >
                  {sub.label}
                </button>
              ))}
              {instance.substitutions?.[targetVarDef.id] && (
                <button
                  type="button"
                  onClick={() => {
                    ctx.onSubstituteVar(
                      instance.instanceId,
                      targetVarDef.id,
                      null
                    );
                    setSwapMenuVar(null);
                  }}
                  className="rounded-lg border border-[#DCDCD9] px-2.5 py-1 text-[16px] text-[#666664] hover:text-[#111111] cursor-pointer"
                >
                  Przywróć oryginał
                </button>
              )}
            </div>
          </div>
        )}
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
            const activeSubId = instance.substitutions?.[v.id];
            const meta = getEffectiveVariableMeta(v, activeSubId);
            const subs = getSubstitutionsForVariable(v);
            const producers = v.isConstant
              ? []
              : getCompatibleProducerFormulas(v, formula.id, meta.unitFamily);
            const canSwapOrSpawn =
              !v.isConstant && (subs.length > 0 || producers.length > 0);

            const options = getUnitOptions(meta.unitFamily);
            const uIdx = unitIndices[v.id] ?? 0;
            const activeOpt = options[uIdx % options.length];
            const effectiveSI =
              evaluated?.effectiveSI[v.id] ??
              instance.manualSI[v.id] ??
              meta.substitution?.defaultNewSI ??
              v.defaultSI;
            const displayVal = convertFromSI(
              effectiveSI,
              meta.unitFamily,
              uIdx
            );

            const isLinkingThisRow =
              pendingSource?.nodeId === instance.instanceId &&
              pendingSource?.sourceVar === v.id;
            const rowOutCount = outgoingCounts[v.id] ?? 0;

            return (
              <div key={v.id} className="space-y-1.5">
                <div className="relative flex items-center justify-between gap-2 text-[16px]">
                  {!v.isConstant && (
                    <>
                      <Handle
                        type="target"
                        position={Position.Left}
                        id={`in:${v.id}`}
                        style={{
                          left: -22,
                          background: wired ? "#111111" : "#FFFFFF",
                          border: "2px solid #111111",
                          width: 12,
                          height: 12,
                          zIndex: 10,
                        }}
                      />
                      <Handle
                        type="source"
                        position={Position.Right}
                        id={`out:${v.id}`}
                        style={{
                          right: -22,
                          background: "#111111",
                          border: "2px solid #FFFFFF",
                          width: 12,
                          height: 12,
                          zIndex: 10,
                        }}
                      />
                    </>
                  )}

                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold shrink-0">
                      <Latex math={meta.symbolLatex} />
                    </span>
                    <span
                      className="truncate"
                      style={{ color: gradient.inkMuted }}
                      title={meta.name}
                    >
                      {meta.name}
                    </span>
                    {canSwapOrSpawn && (
                      <button
                        type="button"
                        onClick={() =>
                          setSwapMenuVar((curr) =>
                            curr === v.id ? null : v.id
                          )
                        }
                        style={{ backgroundColor: gradient.surfaceOverlay }}
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-md cursor-pointer hover:opacity-80"
                        title="Zamień zmienną we wzorze lub podepnij inny wzór"
                      >
                        <ArrowLeftRight className="size-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {canReceiveLink && !v.isConstant && (
                      <button
                        type="button"
                        onClick={() =>
                          ctx.onCompleteLinkTo(instance.instanceId, v.id)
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
                            ctx.onUnlinkVar(instance.instanceId, v.id)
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
                              meta.unitFamily,
                              uIdx
                            );
                            ctx.onChangeManualSI(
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

                    {!v.isConstant && (
                      <button
                        type="button"
                        onClick={() =>
                          ctx.onStartLinkFrom(
                            instance.instanceId,
                            v.id,
                            meta.symbolLatex
                          )
                        }
                        style={{
                          backgroundColor: isLinkingThisRow
                            ? "#111111"
                            : gradient.surfaceOverlay,
                          color: isLinkingThisRow ? "#FFFFFF" : gradient.ink,
                        }}
                        className={[
                          "inline-flex items-center justify-center gap-1 rounded-md text-[16px] cursor-pointer shrink-0 hover:opacity-85",
                          rowOutCount > 0 && !isLinkingThisRow
                            ? "h-6 px-1.5"
                            : "size-6",
                        ].join(" ")}
                        title="Przekaż tę zmienną do innego wzoru"
                      >
                        <Link2 className="size-3.5" />
                        {rowOutCount > 0 && !isLinkingThisRow && (
                          <span className="font-semibold">{rowOutCount}</span>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {swapMenuVar === v.id && (
                  <div className="rounded-xl border border-[#DCDCD9] bg-[#FFFFFF] p-2.5 text-[#111111] space-y-2 shadow-sm">
                    {subs.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-semibold text-[16px]">
                          Przekształć symbol w tym wzorze
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {subs.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                ctx.onSubstituteVar(
                                  instance.instanceId,
                                  v.id,
                                  sub.id
                                );
                                setSwapMenuVar(null);
                              }}
                              className={[
                                "rounded-lg border px-2.5 py-1 text-[16px] cursor-pointer",
                                activeSubId === sub.id
                                  ? "border-[#111111] bg-[#111111] text-[#FFFFFF]"
                                  : "border-[#DCDCD9] bg-[#F7F7F5] text-[#111111] hover:bg-[#ECECEB]",
                              ].join(" ")}
                            >
                              {sub.label}
                            </button>
                          ))}
                          {activeSubId && (
                            <button
                              type="button"
                              onClick={() => {
                                ctx.onSubstituteVar(
                                  instance.instanceId,
                                  v.id,
                                  null
                                );
                                setSwapMenuVar(null);
                              }}
                              className="rounded-lg border border-[#DCDCD9] px-2.5 py-1 text-[16px] text-[#666664] hover:text-[#111111] cursor-pointer"
                            >
                              Przywróć oryginał
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {producers.length > 0 && (
                      <div className="space-y-1.5 border-t border-[#DCDCD9] pt-2 first:border-t-0 first:pt-0">
                        <div className="font-semibold text-[16px]">
                          Wstaw i podepnij wzór na tę zmienną
                        </div>
                        <div className="space-y-1.5">
                          {producers.map((pf) => {
                            const pfGrad = getFormulaGradient(
                              pf.domainId,
                              pf.id,
                              ATLAS_LAYOUT.positions[pf.id]?.indexInDomain ?? 0
                            );
                            return (
                              <button
                                key={pf.id}
                                type="button"
                                onClick={() => {
                                  ctx.onSpawnAndLinkFormula(
                                    instance.instanceId,
                                    v.id,
                                    pf.id
                                  );
                                  setSwapMenuVar(null);
                                }}
                                style={{
                                  background: pfGrad.background,
                                  color: pfGrad.ink,
                                  borderColor: pfGrad.borderColor,
                                }}
                                className="w-full flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[16px] cursor-pointer hover:opacity-90 transition-opacity"
                              >
                                <span className="truncate font-semibold">
                                  {pf.name}
                                </span>
                                <span className="shrink-0">
                                  <Latex math={pf.forms[pf.defaultTarget].latex} />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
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
                {targetMeta && <Latex math={targetMeta.symbolLatex} />} ={" "}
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
          onClick={() =>
            ctx.onStartLinkFrom(
              instance.instanceId,
              undefined,
              targetMeta?.symbolLatex ?? instance.targetVar
            )
          }
          style={{
            backgroundColor: isLinkingOutput
              ? "#111111"
              : gradient.surfaceOverlay,
            color: isLinkingOutput ? "#FFFFFF" : gradient.ink,
          }}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[16px] font-semibold cursor-pointer shrink-0"
          title="Połącz ten wynik ze zmienną w innym wzorze"
        >
          <Link2 className="size-3.5" />
          <span>
            {isLinkingOutput
              ? "Wybierz wejście..."
              : footerOutCount > 0
                ? `Połącz (${footerOutCount})`
                : "Połącz"}
          </span>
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
            zIndex: 10,
          }}
        />
      </div>
    </div>
  );
}

export const ModelingNode = memo(ModelingNodeComponent);
