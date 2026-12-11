"use client";

import { memo, useMemo, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Check, Info, Play, RotateCcw, SlidersHorizontal, Eye } from "lucide-react";
import { useAtlasCanvas } from "@/components/AtlasCanvasContext";
import { FormulaVisualizer } from "@/components/FormulaVisualizer";
import { Latex } from "@/components/Latex";
import { DOMAIN_MAP } from "@/data/domains";
import {
  computeFormulaTarget,
  getDefaultSIValues,
} from "@/data/formulas";
import { getFormulaGradient } from "@/lib/gradients";
import {
  convertFromSI,
  convertToSI,
  formatLatexNumber,
  formatPhysicsNumber,
  getUnitOptions,
} from "@/lib/units";
import type { FormulaDefinition } from "@/types/physics";

export type FormulaNodeData = {
  formula: FormulaDefinition;
  indexInDomain: number;
};

export type FormulaFlowNode = Node<FormulaNodeData, "formula">;

interface FormulaCardBodyProps {
  formula: FormulaDefinition;
  indexInDomain: number;
  isPicked: boolean;
  isHighlighted?: boolean;
  dimmed?: boolean;
  onTogglePick: (formulaId: string) => void;
  onFocusFormula?: (formulaId: string | null) => void;
  onExpandChange?: (formulaId: string, expanded: boolean) => void;
  compactMobile?: boolean;
}

function FormulaCardBodyInner({
  formula,
  indexInDomain,
  isPicked,
  isHighlighted = false,
  dimmed = false,
  onTogglePick,
  onExpandChange,
  compactMobile = false,
}: FormulaCardBodyProps) {
  const [showCallouts, setShowCallouts] = useState(false);
  const [showViz, setShowViz] = useState(false);
  const [showSim, setShowSim] = useState(false);
  const [showSubstituted, setShowSubstituted] = useState(false);
  const [targetVar, setTargetVar] = useState(formula.defaultTarget);
  const [siValues, setSiValues] = useState<Record<string, number>>(() =>
    getDefaultSIValues(formula)
  );
  const [unitIndices, setUnitIndices] = useState<Record<string, number>>({});

  const gradient = useMemo(
    () => getFormulaGradient(formula.domainId, formula.id, indexInDomain),
    [formula.domainId, formula.id, indexInDomain]
  );

  const domain = DOMAIN_MAP[formula.domainId];
  const activeForm =
    formula.forms[targetVar] ?? formula.forms[formula.defaultTarget];
  const computedSI = useMemo(
    () => computeFormulaTarget(formula, targetVar, siValues),
    [formula, targetVar, siValues]
  );

  const isExpanded = showCallouts || showViz || showSim;

  const toggleCallouts = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !showCallouts;
    setShowCallouts(next);
    onExpandChange?.(formula.id, next || showViz || showSim);
  };

  const toggleViz = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !showViz;
    setShowViz(next);
    onExpandChange?.(formula.id, showCallouts || next || showSim);
  };

  const toggleSim = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !showSim;
    setShowSim(next);
    onExpandChange?.(formula.id, showCallouts || showViz || next);
  };

  const cycleUnit = (varId: string, familyLen: number) => {
    setUnitIndices((prev) => ({
      ...prev,
      [varId]: ((prev[varId] ?? 0) + 1) % familyLen,
    }));
  };

  const handleReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    setTargetVar(formula.defaultTarget);
    setSiValues(getDefaultSIValues(formula));
    setUnitIndices({});
  };

  const targetVarDef = formula.variables.find((v) => v.id === targetVar);
  const targetUnitIndex = unitIndices[targetVar] ?? 0;
  const targetDisplayValue =
    computedSI !== null && targetVarDef
      ? convertFromSI(computedSI, targetVarDef.unitFamily, targetUnitIndex)
      : null;
  const targetUnitLabel = targetVarDef
    ? getUnitOptions(targetVarDef.unitFamily)[
        targetUnitIndex % getUnitOptions(targetVarDef.unitFamily).length
      ].label
    : "—";

  const substitutedSummaryLatex =
    showSubstituted && targetVarDef
      ? `${targetVarDef.symbolLatex} = ${formatLatexNumber(computedSI)} \\quad \\left(${formula.variables
          .filter((v) => v.id !== targetVar)
          .map((v) => `${v.symbolLatex} = ${formatLatexNumber(siValues[v.id])}`)
          .join(",\\; ")}\\right)`
      : null;

  return (
    <div
      onClick={(e) => {
        if (!compactMobile) return;
        if ((e.target as HTMLElement).closest(".nodrag")) return;
        onTogglePick(formula.id);
      }}
      style={{
        background: gradient.background,
        color: gradient.ink,
        borderColor: isPicked ? "#111111" : gradient.borderColor,
      }}
      className={[
        "group relative rounded-2xl border transition-opacity duration-150 select-none",
        compactMobile ? "cursor-pointer" : "cursor-grab active:cursor-grabbing",
        compactMobile
          ? "w-full"
          : isExpanded
          ? "min-w-[440px] w-max max-w-[640px]"
          : "min-w-[340px] w-max",
        isExpanded ? "min-h-[210px]" : compactMobile ? "min-h-[172px]" : "min-h-[205px]",
        isPicked
          ? "ring-2 ring-[#111111] ring-offset-2 ring-offset-[#ECECEB] shadow-md"
          : isHighlighted
          ? "ring-1 ring-[#111111]/60 shadow-sm"
          : "shadow-[0_2px_10px_rgba(17,17,17,0.06)] hover:shadow-[0_6px_20px_rgba(17,17,17,0.1)]",
        dimmed
          ? "opacity-[0.18] hover:opacity-55"
          : "opacity-100",
      ].join(" ")}
    >
      {/* Top chrome: quiet title on hover/active + three corner toggles */}
      <div className="flex items-start justify-between gap-2 px-4 sm:px-5 pt-4">
        <div className="min-w-0 flex-1">
          <div
            className={[
              "flex items-center gap-2 transition-opacity duration-150",
              isExpanded || isPicked || isHighlighted || compactMobile
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100",
            ].join(" ")}
          >
            {isPicked && (
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#111111] text-[#FFFFFF]">
                <Check className="size-3.5" />
              </span>
            )}
            <span
              className="truncate text-[16px] font-semibold"
              style={{ color: gradient.ink }}
              title={`${domain.name} — ${formula.name}`}
            >
              {formula.name}
            </span>
          </div>
        </div>

        <div
          className="nodrag nopan flex shrink-0 items-center gap-1"
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={toggleCallouts}
            aria-label="Objaśnienie zmiennych i warunków"
            aria-pressed={showCallouts}
            style={{
              backgroundColor: showCallouts
                ? gradient.ink
                : gradient.surfaceOverlay,
              color: showCallouts
                ? gradient.isDark
                  ? "#111111"
                  : "#FAFAFA"
                : gradient.ink,
            }}
            className="inline-flex size-9 sm:size-8 items-center justify-center rounded-lg transition-colors cursor-pointer"
            title="Objaśnienie zmiennych (call-outy)"
          >
            <Info className="size-4" />
          </button>
          <button
            type="button"
            onClick={toggleViz}
            aria-label="Wizualizacja zjawiska"
            aria-pressed={showViz}
            style={{
              backgroundColor: showViz
                ? gradient.ink
                : gradient.surfaceOverlay,
              color: showViz
                ? gradient.isDark
                  ? "#111111"
                  : "#FAFAFA"
                : gradient.ink,
            }}
            className="inline-flex size-9 sm:size-8 items-center justify-center rounded-lg transition-colors cursor-pointer"
            title="Animacja i zastosowanie w praktyce"
          >
            <Play className="size-4" />
          </button>
          <button
            type="button"
            onClick={toggleSim}
            aria-label="Symulacja i podstawianie liczb"
            aria-pressed={showSim}
            style={{
              backgroundColor: showSim ? gradient.ink : gradient.surfaceOverlay,
              color: showSim
                ? gradient.isDark
                  ? "#111111"
                  : "#FAFAFA"
                : gradient.ink,
            }}
            className="inline-flex size-9 sm:size-8 items-center justify-center rounded-lg transition-colors cursor-pointer"
            title="Podstaw liczby i symuluj"
          >
            <SlidersHorizontal className="size-4" />
          </button>
        </div>
      </div>

      {/* Centered LaTeX formula with generous negative space */}
      <div
        className={[
          "flex flex-col items-center justify-center text-center",
          compactMobile
            ? "px-4 py-8 formula-display-mobile"
            : isExpanded
            ? "px-9 py-8"
            : "px-11 py-12",
        ].join(" ")}
      >
        <div className="max-w-full whitespace-nowrap overflow-visible py-2">
          <Latex math={activeForm.latex} displayMode />
        </div>
        {substitutedSummaryLatex && (
          <div
            className="mt-2 rounded-lg px-3 py-1 text-[16px]"
            style={{
              backgroundColor: gradient.surfaceOverlay,
              color: gradient.ink,
            }}
          >
            <Latex math={substitutedSummaryLatex} />
          </div>
        )}
      </div>

      {/* Expanded Live Physical Visualization inside the card */}
      {showViz && (
        <FormulaVisualizer
          formulaId={formula.id}
          siValues={siValues}
          ink={gradient.ink}
          inkMuted={gradient.inkMuted}
          surfaceOverlay={gradient.surfaceOverlay}
          borderColor={gradient.borderColor}
        />
      )}

      {/* Expanded Call-outs inside the card */}
      {showCallouts && (
        <div
          className="nodrag nopan border-t px-5 py-4 space-y-3"
          style={{ borderColor: gradient.borderColor }}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-[16px]" style={{ color: gradient.inkMuted }}>
            {domain.name} · {formula.subdomain}
          </div>
          <div className="space-y-2">
            {formula.variables.map((v) => {
              const baseUnit = getUnitOptions(v.unitFamily)[0].label;
              return (
                <div
                  key={v.id}
                  className="flex items-baseline justify-between gap-3 text-[16px]"
                >
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span className="font-semibold shrink-0">
                      <Latex math={v.symbolLatex} />
                    </span>
                    <span className="truncate">{v.name}</span>
                  </div>
                  <span
                    className="shrink-0 text-[16px]"
                    style={{ color: gradient.inkMuted }}
                  >
                    {v.constantNote ?? baseUnit}
                  </span>
                </div>
              );
            })}
          </div>
          <div
            className="rounded-lg px-3 py-2 text-[16px]"
            style={{
              backgroundColor: gradient.surfaceOverlay,
              color: gradient.ink,
            }}
          >
            <span className="font-semibold">Warunek: </span>
            {formula.condition}
          </div>
        </div>
      )}

      {/* Expanded Live Simulation inside the card */}
      {showSim && (
        <div
          className="nodrag nopan border-t px-5 py-4 space-y-4"
          style={{ borderColor: gradient.borderColor }}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Variable selector to rearrange the formula */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[16px]" style={{ color: gradient.inkMuted }}>
              Wyznacz zmienną:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {formula.variables
                .filter((v) => !v.isConstant && Boolean(formula.forms[v.id]))
                .map((v) => {
                  const active = targetVar === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setTargetVar(v.id)}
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
                      className="rounded-md px-2.5 py-1 text-[16px] font-semibold transition-colors cursor-pointer"
                    >
                      <Latex math={v.symbolLatex} />
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Input variables sliders + numeric boxes + clickable unit labels */}
          <div className="space-y-3">
            {formula.variables
              .filter((v) => v.id !== targetVar)
              .map((v) => {
                const options = getUnitOptions(v.unitFamily);
                const uIdx = unitIndices[v.id] ?? 0;
                const activeOpt = options[uIdx % options.length];
                const currentSI = siValues[v.id] ?? v.defaultSI;
                const displayVal = convertFromSI(
                  currentSI,
                  v.unitFamily,
                  uIdx
                );
                const sliderMin = convertFromSI(v.minSI, v.unitFamily, uIdx);
                const sliderMax = convertFromSI(v.maxSI, v.unitFamily, uIdx);
                const step =
                  v.stepSI !== undefined
                    ? Math.max(
                        1e-6,
                        Math.abs(
                          convertFromSI(v.minSI + v.stepSI, v.unitFamily, uIdx) -
                            sliderMin
                        )
                      )
                    : Math.max(1e-6, Math.abs(sliderMax - sliderMin) / 100);

                return (
                  <div key={v.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[16px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold">
                          <Latex math={v.symbolLatex} />
                        </span>
                        <span
                          className="truncate"
                          style={{ color: gradient.inkMuted }}
                        >
                          {v.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {v.isConstant ? (
                          <span
                            className="px-2 py-0.5 rounded-md text-[16px]"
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
                                setSiValues((prev) => ({
                                  ...prev,
                                  [v.id]: nextSI,
                                }));
                              }}
                              style={{
                                backgroundColor: gradient.surfaceOverlay,
                                borderColor: gradient.borderColor,
                                color: gradient.ink,
                              }}
                              className="w-24 rounded-md border px-2 py-0.5 text-right text-[16px] outline-none"
                            />
                            {options.length > 1 ? (
                              <button
                                type="button"
                                onClick={() => cycleUnit(v.id, options.length)}
                                style={{
                                  backgroundColor: gradient.surfaceOverlay,
                                  color: gradient.ink,
                                }}
                                className="rounded-md px-2 py-0.5 text-[16px] font-semibold cursor-pointer hover:opacity-80"
                                title="Kliknij, aby zmienić jednostkę"
                              >
                                {activeOpt.label}
                              </button>
                            ) : (
                              <span
                                className="px-1.5 text-[16px]"
                                style={{ color: gradient.inkMuted }}
                              >
                                {activeOpt.label}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {!v.isConstant && Number.isFinite(sliderMin) && Number.isFinite(sliderMax) && sliderMax > sliderMin && (
                      <input
                        type="range"
                        min={sliderMin}
                        max={sliderMax}
                        step={step}
                        value={Math.min(
                          sliderMax,
                          Math.max(sliderMin, displayVal)
                        )}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          if (!Number.isFinite(parsed)) return;
                          const nextSI = convertToSI(
                            parsed,
                            v.unitFamily,
                            uIdx
                          );
                          setSiValues((prev) => ({ ...prev, [v.id]: nextSI }));
                        }}
                        style={{
                          backgroundColor: gradient.borderColor,
                          color: gradient.ink,
                        }}
                        className="atlas-range w-full"
                      />
                    )}
                  </div>
                );
              })}
          </div>

          {/* Computed target output + reset + substitution preview */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5"
            style={{ backgroundColor: gradient.surfaceOverlay }}
          >
            <div className="flex items-center gap-2 text-[16px]">
              <span>Wynik:</span>
              <span className="font-semibold">
                {targetVarDef && <Latex math={targetVarDef.symbolLatex} />} ={" "}
                {formatPhysicsNumber(targetDisplayValue)}
              </span>
              {targetVarDef &&
              getUnitOptions(targetVarDef.unitFamily).length > 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    cycleUnit(
                      targetVar,
                      getUnitOptions(targetVarDef.unitFamily).length
                    )
                  }
                  style={{
                    backgroundColor: gradient.ink,
                    color: gradient.isDark ? "#111111" : "#FAFAFA",
                  }}
                  className="rounded-md px-2 py-0.5 text-[16px] font-semibold cursor-pointer"
                  title="Kliknij, aby przeliczyć jednostkę wyniku"
                >
                  {targetUnitLabel}
                </button>
              ) : (
                <span>{targetUnitLabel}</span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowSubstituted((s) => !s)}
                style={{
                  backgroundColor: showSubstituted
                    ? gradient.ink
                    : "transparent",
                  color: showSubstituted
                    ? gradient.isDark
                      ? "#111111"
                      : "#FAFAFA"
                    : gradient.ink,
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[16px] cursor-pointer"
                title="Pokaż podstawione liczby"
              >
                <Eye className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[16px] cursor-pointer hover:opacity-75"
                title="Przywróć domyślne wartości"
              >
                <RotateCcw className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const FormulaCardBody = memo(FormulaCardBodyInner);

function FormulaNodeComponent({ data }: NodeProps<FormulaFlowNode>) {
  const {
    selectedIds,
    focusedId,
    highlightedNeighborSet,
    aiHighlightedIds,
    onTogglePick,
    onExpandChange,
  } = useAtlasCanvas();

  const isPicked = selectedIds.includes(data.formula.id);
  const isAiHighlighted = aiHighlightedIds.includes(data.formula.id);
  const isHighlighted =
    isAiHighlighted || highlightedNeighborSet.has(data.formula.id);
  const hasFocus = Boolean(focusedId) || aiHighlightedIds.length > 0;
  const isGhost = hasFocus && !isHighlighted && !isPicked;

  return (
    <div className="relative pointer-events-auto">
      <Handle id="target-top" type="target" position={Position.Top} className="!opacity-0 !pointer-events-none !size-2" />
      <Handle id="source-top" type="source" position={Position.Top} className="!opacity-0 !pointer-events-none !size-2" />
      <Handle id="target-right" type="target" position={Position.Right} className="!opacity-0 !pointer-events-none !size-2" />
      <Handle id="source-right" type="source" position={Position.Right} className="!opacity-0 !pointer-events-none !size-2" />
      <Handle id="target-bottom" type="target" position={Position.Bottom} className="!opacity-0 !pointer-events-none !size-2" />
      <Handle id="source-bottom" type="source" position={Position.Bottom} className="!opacity-0 !pointer-events-none !size-2" />
      <Handle id="target-left" type="target" position={Position.Left} className="!opacity-0 !pointer-events-none !size-2" />
      <Handle id="source-left" type="source" position={Position.Left} className="!opacity-0 !pointer-events-none !size-2" />
      <FormulaCardBody
        formula={data.formula}
        indexInDomain={data.indexInDomain}
        isPicked={isPicked}
        isHighlighted={isHighlighted}
        dimmed={isGhost}
        onTogglePick={onTogglePick}
        onExpandChange={onExpandChange}
      />
    </div>
  );
}

export const FormulaNode = memo(FormulaNodeComponent);
