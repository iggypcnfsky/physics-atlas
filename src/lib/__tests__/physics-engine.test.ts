import { describe, expect, it } from "vitest";
import { DOMAINS, DOMAIN_MAP } from "@/data/domains";
import {
  FORMULAS,
  computeFormulaTarget,
  getDefaultSIValues,
} from "@/data/formulas";
import { contrastRatio, getFormulaGradient } from "@/lib/gradients";
import {
  ATLAS_LAYOUT,
  ATLAS_VIEW_LIST,
  CO_OCCURRENCE_LAYOUT,
} from "@/lib/layout";
import { evaluateModelingGraph } from "@/lib/modeling-engine";
import { UNIT_FAMILIES, convertFromSI, convertToSI } from "@/lib/units";
import { FORMULA_VISUALIZATIONS } from "@/lib/visualizations";
import { FORMULA_SCENE_RENDERERS } from "@/lib/visualizers";
import { selectClosestHandles } from "@/lib/edge-routing";
import { pickRandomFormulaSet } from "@/lib/random-problem";
import {
  buildArrowHeadPoints,
  buildSpringPath,
  computeDiagramViewBox,
  sanitizeDiagramSpec,
} from "@/lib/diagram-spec";
import { pickCatalogProblem } from "@/lib/catalog";
import { isEditableElement } from "@/lib/use-ios-viewport-lock";
import { RECOMMENDED_MODELS } from "@/lib/openrouter";
import {
  loadLocalDiagram,
  loadLocalHistory,
  loadLocalSettings,
  saveLocalDiagram,
  updateLocalHistoryDiagram,
  upsertLocalHistory,
} from "@/lib/storage";
import { createSentinelSplitter } from "@/lib/chat-stream";
import {
  parseInlineMarkdownMath,
  parseMarkdownBlocks,
} from "@/lib/markdown-math";
import {
  sanitizeAtlasChatActions,
  sanitizeAtlasChatResponse,
  sanitizeGeneratedProblem,
} from "@/lib/problem-sanitizer";
import { buildProblemSolution } from "@/lib/solution-builder";
import {
  getSubstitutedFormLatex,
  getSubstitutionsForVariable,
} from "@/lib/variable-substitutions";
import { FORMULA_MAP } from "@/data/formulas";
import type { GeneratedProblem, UnitFamily } from "@/types/physics";

describe("Physics Formula Catalog & Algebraic Consistency", () => {
  it("contains at least 75 unique formulas across all 8 domains", () => {
    expect(FORMULAS.length).toBeGreaterThanOrEqual(75);
    const ids = new Set(FORMULAS.map((f) => f.id));
    expect(ids.size).toBe(FORMULAS.length);

    for (const d of DOMAINS) {
      const count = FORMULAS.filter((f) => f.domainId === d.id).length;
      expect(count).toBeGreaterThanOrEqual(8);
    }
  });

  it("has valid domain, Polish metadata, and forms for every non-constant variable", () => {
    for (const f of FORMULAS) {
      expect(DOMAIN_MAP[f.domainId]).toBeDefined();
      expect(f.name.trim().length).toBeGreaterThan(3);
      expect(f.condition.trim().length).toBeGreaterThan(5);
      expect(f.forms[f.defaultTarget]).toBeDefined();

      for (const v of f.variables) {
        if (!v.isConstant) {
          const form = f.forms[v.id];
          expect(form, `${f.id} missing form for ${v.id}`).toBeDefined();
          expect(form.latex.trim().length).toBeGreaterThan(0);
        }
      }

      const viz = FORMULA_VISUALIZATIONS[f.id];
      expect(viz, `${f.id} missing visualization mapping`).toBeDefined();
      expect(viz.realWorld.trim().length).toBeGreaterThan(5);
    }
  });

  it("passes round-trip algebraic verification for every formula and every variable", () => {
    for (const f of FORMULAS) {
      const defaults = getDefaultSIValues(f);
      const computedDefault = computeFormulaTarget(f, f.defaultTarget, defaults);
      expect(
        computedDefault,
        `${f.id} failed default target ${f.defaultTarget}`
      ).not.toBeNull();
      expect(Number.isFinite(computedDefault)).toBe(true);

      const consistentValues: Record<string, number> = {
        ...defaults,
        [f.defaultTarget]: computedDefault!,
      };

      for (const v of f.variables) {
        if (v.isConstant) continue;
        const solved = computeFormulaTarget(f, v.id, consistentValues);
        expect(
          solved,
          `${f.id} failed solving for ${v.id}`
        ).not.toBeNull();

        const expected = consistentValues[v.id];
        const relErr =
          Math.abs(expected) < 1e-12
            ? Math.abs(solved! - expected)
            : Math.abs(solved! - expected) / Math.abs(expected);

        expect(
          relErr,
          `${f.id} -> ${v.id}: got ${solved}, expected ${expected}`
        ).toBeLessThan(1e-3);
      }
    }
  });
});

describe("Gradients, Contrast & Macro-Continent Layout", () => {
  it("produces deterministic gradients with clear contrast and non-overlapping domain hues", () => {
    for (const f of FORMULAS) {
      const pos = ATLAS_LAYOUT.positions[f.id];
      expect(pos).toBeDefined();

      const g1 = getFormulaGradient(f.domainId, f.id, pos.indexInDomain);
      const g2 = getFormulaGradient(f.domainId, f.id, pos.indexInDomain);
      expect(g1.background).toBe(g2.background);
      expect(["#111111", "#FAFAFA"]).toContain(g1.ink);
      expect(g1.swatchHex).toMatch(/^#[0-9a-f]{6}$/i);
    }

    for (const d of DOMAINS) {
      const domainFormulas = FORMULAS.filter((f) => f.domainId === d.id);
      const swatches = domainFormulas.map((f) => {
        const pos = ATLAS_LAYOUT.positions[f.id];
        return getFormulaGradient(f.domainId, f.id, pos.indexInDomain);
      });
      const darkCount = swatches.filter((s) => s.isDark).length;
      expect(darkCount).toBeGreaterThanOrEqual(1);
      expect(darkCount).toBeLessThanOrEqual(domainFormulas.length - 3);
      const uniqueSwatches = new Set(swatches.map((s) => s.swatchHex));
      expect(uniqueSwatches.size).toBe(domainFormulas.length);
    }

    expect(contrastRatio(1, 0)).toBeCloseTo(21, 1);
  });

  it("places every formula in its macro-continent without exact overlaps", () => {
    const coords = new Set<string>();
    for (const f of FORMULAS) {
      const pos = ATLAS_LAYOUT.positions[f.id];
      const key = `${pos.x}:${pos.y}`;
      expect(coords.has(key)).toBe(false);
      coords.add(key);
    }
  });

  it("computes deterministic non-overlapping co-occurrence layout clustering connected formulas closer together", () => {
    const validIds = new Set(FORMULAS.map((f) => f.id));

    for (const f of FORMULAS) {
      const pos = CO_OCCURRENCE_LAYOUT.positions[f.id];
      expect(pos).toBeDefined();
      expect(Number.isFinite(pos.x)).toBe(true);
      expect(Number.isFinite(pos.y)).toBe(true);
      expect(pos.indexInDomain).toBe(ATLAS_LAYOUT.positions[f.id].indexInDomain);
    }

    expect(CO_OCCURRENCE_LAYOUT.edges.length).toBeGreaterThan(50);
    expect(CO_OCCURRENCE_LAYOUT.edges.some((e) => e.mutual)).toBe(true);

    const coPairSet = new Set<string>();
    for (const e of CO_OCCURRENCE_LAYOUT.edges) {
      expect(validIds.has(e.source)).toBe(true);
      expect(validIds.has(e.target)).toBe(true);
      const key = e.source < e.target ? `${e.source}:${e.target}` : `${e.target}:${e.source}`;
      coPairSet.add(key);
    }

    let coDistSum = 0;
    let coCount = 0;
    let nonCoDistSum = 0;
    let nonCoCount = 0;

    for (let i = 0; i < FORMULAS.length; i++) {
      for (let j = i + 1; j < FORMULAS.length; j++) {
        const idA = FORMULAS[i].id;
        const idB = FORMULAS[j].id;
        const pA = CO_OCCURRENCE_LAYOUT.positions[idA];
        const pB = CO_OCCURRENCE_LAYOUT.positions[idB];

        const dx = Math.abs(pA.x - pB.x);
        const dy = Math.abs(pA.y - pB.y);
        expect(dx >= 420 || dy >= 245, `overlap between ${idA} and ${idB} (dx=${dx}, dy=${dy})`).toBe(true);

        const dist = Math.hypot(dx, dy);
        const key = idA < idB ? `${idA}:${idB}` : `${idB}:${idA}`;
        if (coPairSet.has(key)) {
          coDistSum += dist;
          coCount++;
        } else {
          nonCoDistSum += dist;
          nonCoCount++;
        }
      }
    }

    expect(coCount).toBeGreaterThan(0);
    expect(nonCoCount).toBeGreaterThan(0);
    expect(coDistSum / coCount).toBeLessThan(nonCoDistSum / nonCoCount);
  });

  it("provides all 5 line-free Atlas grouping views with metadata and zero card overlaps", () => {
    expect(ATLAS_VIEW_LIST).toHaveLength(5);

    for (const view of ATLAS_VIEW_LIST) {
      expect(view.label.trim().length).toBeGreaterThan(2);
      expect(view.shortDescription.trim().length).toBeGreaterThan(5);
      expect(view.infoText.trim().length).toBeGreaterThan(15);

      for (const f of FORMULAS) {
        const pos = view.positions[f.id];
        expect(pos, `${view.mode} missing ${f.id}`).toBeDefined();
        expect(Number.isFinite(pos.x)).toBe(true);
        expect(Number.isFinite(pos.y)).toBe(true);
        expect(pos.indexInDomain).toBe(ATLAS_LAYOUT.positions[f.id].indexInDomain);
      }

      for (let i = 0; i < FORMULAS.length; i++) {
        for (let j = i + 1; j < FORMULAS.length; j++) {
          const pA = view.positions[FORMULAS[i].id];
          const pB = view.positions[FORMULAS[j].id];
          const dx = Math.abs(pA.x - pB.x);
          const dy = Math.abs(pA.y - pB.y);
          expect(
            dx >= 420 || dy >= 245,
            `${view.mode} overlap between ${FORMULAS[i].id} and ${FORMULAS[j].id} (dx=${dx}, dy=${dy})`
          ).toBe(true);
        }
      }
    }
  });
});

describe("Unit Conversion System", () => {
  it("round-trips every unit option across all unit families", () => {
    const sampleValue = 25;
    for (const [family, options] of Object.entries(UNIT_FAMILIES)) {
      for (let idx = 0; idx < options.length; idx++) {
        const si = convertToSI(sampleValue, family as UnitFamily, idx);
        const back = convertFromSI(si, family as UnitFamily, idx);
        expect(back).toBeCloseTo(sampleValue, 6);
      }
    }
  });
});

describe("Modeling Graph Solver", () => {
  it("propagates values across linked formula nodes in topological order", () => {
    // 1) kin-no-time: v0=0, a=2, s=16 -> v = sqrt(0 + 2*2*16) = 8 m/s
    // 2) eng-kinetic: m=5, v <- node1 (8) -> Ek = 0.5 * 5 * 64 = 160 J
    // 3) eng-power-work: W <- node2 (160), t=4 -> P = 40 W
    const result = evaluateModelingGraph(
      [
        {
          instanceId: "n1",
          formulaId: "kin-no-time",
          targetVar: "v",
          manualSI: { v0: 0, a: 2, s: 16 },
          position: { x: 0, y: 0 },
        },
        {
          instanceId: "n2",
          formulaId: "eng-kinetic",
          targetVar: "E_k",
          manualSI: { m: 5, v: 1 },
          position: { x: 400, y: 0 },
        },
        {
          instanceId: "n3",
          formulaId: "eng-power-work",
          targetVar: "P",
          manualSI: { W: 1, t: 4 },
          position: { x: 800, y: 0 },
        },
      ],
      [
        { id: "e1", sourceNodeId: "n1", targetNodeId: "n2", targetVar: "v" },
        { id: "e2", sourceNodeId: "n2", targetNodeId: "n3", targetVar: "W" },
      ]
    );

    expect(result.hasCycle).toBe(false);
    expect(result.nodes.n1.outputSI).toBeCloseTo(8, 6);
    expect(result.nodes.n2.outputSI).toBeCloseTo(160, 6);
    expect(result.nodes.n3.outputSI).toBeCloseTo(40, 6);
    expect(result.edges.e1.valueSI).toBeCloseTo(8, 6);
    expect(result.edges.e2.valueSI).toBeCloseTo(160, 6);
  });

  it("detects cycles cleanly without infinite loops", () => {
    const result = evaluateModelingGraph(
      [
        {
          instanceId: "a",
          formulaId: "dyn-newton2",
          targetVar: "F",
          manualSI: { m: 2, a: 3 },
          position: { x: 0, y: 0 },
        },
        {
          instanceId: "b",
          formulaId: "dyn-newton2",
          targetVar: "a",
          manualSI: { F: 10, m: 2 },
          position: { x: 300, y: 0 },
        },
      ],
      [
        { id: "e1", sourceNodeId: "a", targetNodeId: "b", targetVar: "F" },
        { id: "e2", sourceNodeId: "b", targetNodeId: "a", targetVar: "a" },
      ]
    );

    expect(result.hasCycle).toBe(true);
    expect(result.cycleNodeIds).toEqual(["a", "b"]);
  });

  it("exports multiple distinct variables from one node and receives multiple incoming variables on one node", () => {
    // Card 1 (kin-accel-vel): v0=0, a=2, t=5 -> v=10
    // Sends computed v (sourceVar undefined) -> Card 2 (eng-kinetic.v), m=4 -> Ek=200
    // AND sends input a (sourceVar="a") + input t (sourceVar="t") simultaneously -> Card 3 (kin-accel-dist.a & .t), v0=0 -> s=25
    const result = evaluateModelingGraph(
      [
        {
          instanceId: "k1",
          formulaId: "kin-accel-vel",
          targetVar: "v",
          manualSI: { v0: 0, a: 2, t: 5 },
          position: { x: 0, y: 0 },
        },
        {
          instanceId: "e1",
          formulaId: "eng-kinetic",
          targetVar: "E_k",
          manualSI: { m: 4, v: 1 },
          position: { x: 450, y: 0 },
        },
        {
          instanceId: "k2",
          formulaId: "kin-accel-dist",
          targetVar: "s",
          manualSI: { v0: 0, a: 99, t: 99 },
          position: { x: 450, y: 360 },
        },
      ],
      [
        { id: "edge-v", sourceNodeId: "k1", targetNodeId: "e1", targetVar: "v" },
        {
          id: "edge-a",
          sourceNodeId: "k1",
          sourceVar: "a",
          targetNodeId: "k2",
          targetVar: "a",
        },
        {
          id: "edge-t",
          sourceNodeId: "k1",
          sourceVar: "t",
          targetNodeId: "k2",
          targetVar: "t",
        },
      ]
    );

    expect(result.hasCycle).toBe(false);
    expect(result.nodes.k1.outputSI).toBeCloseTo(10, 6);
    expect(result.nodes.e1.outputSI).toBeCloseTo(200, 6);
    expect(result.nodes.k2.outputSI).toBeCloseTo(25, 6);
    expect(result.edges["edge-a"].valueSI).toBeCloseTo(2, 6);
    expect(result.edges["edge-a"].unitLabel).toBe("m/s²");
    expect(result.edges["edge-t"].valueSI).toBeCloseTo(5, 6);
    expect(result.edges["edge-t"].unitLabel).toBe("s");
    expect(result.nodes.k2.wiredInputVars.a.fromVar).toBe("a");
    expect(result.nodes.k2.wiredInputVars.t.fromVar).toBe("t");
  });

  it("supports 1-to-many fan-out and many-to-1 fan-in simultaneously", () => {
    // nMass (dyn-newton2: F=30, a=3 -> m=10) fans out to eng-kinetic.m & dyn-momentum.m
    // nVel (kin-accel-vel: v0=0, a=4, t=3 -> v=12) fans out to eng-kinetic.v & dyn-momentum.v
    const result = evaluateModelingGraph(
      [
        {
          instanceId: "nMass",
          formulaId: "dyn-newton2",
          targetVar: "m",
          manualSI: { F: 30, a: 3 },
          position: { x: 0, y: 0 },
        },
        {
          instanceId: "nVel",
          formulaId: "kin-accel-vel",
          targetVar: "v",
          manualSI: { v0: 0, a: 4, t: 3 },
          position: { x: 0, y: 300 },
        },
        {
          instanceId: "nEk",
          formulaId: "eng-kinetic",
          targetVar: "E_k",
          manualSI: { m: 1, v: 1 },
          position: { x: 450, y: 0 },
        },
        {
          instanceId: "nMom",
          formulaId: "dyn-momentum",
          targetVar: "p",
          manualSI: { m: 1, v: 1 },
          position: { x: 450, y: 300 },
        },
      ],
      [
        { id: "m-ek", sourceNodeId: "nMass", targetNodeId: "nEk", targetVar: "m" },
        { id: "v-ek", sourceNodeId: "nVel", targetNodeId: "nEk", targetVar: "v" },
        { id: "m-p", sourceNodeId: "nMass", targetNodeId: "nMom", targetVar: "m" },
        { id: "v-p", sourceNodeId: "nVel", targetNodeId: "nMom", targetVar: "v" },
      ]
    );

    expect(result.hasCycle).toBe(false);
    expect(result.nodes.nMass.outputSI).toBeCloseTo(10, 6);
    expect(result.nodes.nVel.outputSI).toBeCloseTo(12, 6);
    // Ek = 0.5 * 10 * 144 = 720 J
    expect(result.nodes.nEk.outputSI).toBeCloseTo(720, 6);
    // p = 10 * 12 = 120 kg·m/s
    expect(result.nodes.nMom.outputSI).toBeCloseTo(120, 6);
  });

  it("supports transitive pass-through of a wired input via sourceVar", () => {
    // n1 computes v=10 -> wired to n2.v -> n2 forwards its input sourceVar="v" to n3.v
    const result = evaluateModelingGraph(
      [
        {
          instanceId: "n1",
          formulaId: "kin-accel-vel",
          targetVar: "v",
          manualSI: { v0: 0, a: 2, t: 5 },
          position: { x: 0, y: 0 },
        },
        {
          instanceId: "n2",
          formulaId: "dyn-momentum",
          targetVar: "p",
          manualSI: { m: 3, v: 1 },
          position: { x: 400, y: 0 },
        },
        {
          instanceId: "n3",
          formulaId: "eng-kinetic",
          targetVar: "E_k",
          manualSI: { m: 4, v: 1 },
          position: { x: 800, y: 0 },
        },
      ],
      [
        { id: "e12", sourceNodeId: "n1", targetNodeId: "n2", targetVar: "v" },
        {
          id: "e23",
          sourceNodeId: "n2",
          sourceVar: "v",
          targetNodeId: "n3",
          targetVar: "v",
        },
      ]
    );

    expect(result.hasCycle).toBe(false);
    expect(result.nodes.n2.outputSI).toBeCloseTo(30, 6);
    expect(result.nodes.n3.outputSI).toBeCloseTo(200, 6);
    expect(result.edges.e23.valueSI).toBeCloseTo(10, 6);
  });
});

describe("Custom Formula Animations (78 unique renderers)", () => {
  it("provides 78 unique custom renderers with finite canvas geometry on desktop and mobile", () => {
    const renderers = FORMULAS.map((f) => FORMULA_SCENE_RENDERERS[f.id]);
    for (let i = 0; i < FORMULAS.length; i++) {
      expect(
        typeof renderers[i],
        `missing renderer for ${FORMULAS[i].id}`
      ).toBe("function");
    }

    const uniqueFns = new Set(renderers);
    expect(uniqueFns.size).toBe(FORMULAS.length);

    const numericChecks = new Set([
      "moveTo",
      "lineTo",
      "arc",
      "ellipse",
      "fillRect",
      "strokeRect",
      "roundRect",
      "quadraticCurveTo",
      "bezierCurveTo",
      "createLinearGradient",
      "translate",
      "rotate",
    ]);

    for (const f of FORMULAS) {
      const siValues = getDefaultSIValues(f);
      const renderer = FORMULA_SCENE_RENDERERS[f.id];

      for (const [w, h] of [
        [596, 246],
        [340, 220],
      ] as const) {
        for (const t of [0.4, 1.9]) {
          let ops = 0;
          const ctxMock = new Proxy(
            {
              strokeStyle: "#111111",
              fillStyle: "#111111",
              lineWidth: 1,
              lineCap: "round",
              lineJoin: "round",
              font: "12px serif",
              globalAlpha: 1,
              textAlign: "left",
              save: () => {},
              restore: () => {},
              beginPath: () => {
                ops++;
              },
              closePath: () => {},
              stroke: () => {
                ops++;
              },
              fill: () => {
                ops++;
              },
              setLineDash: () => {},
              clearRect: () => {},
              fillText: (_txt: string, x: number, y: number) => {
                expect(
                  Number.isFinite(x) && Number.isFinite(y),
                  `${f.id} fillText non-finite at (${x},${y})`
                ).toBe(true);
                ops++;
              },
              createLinearGradient: (
                x0: number,
                y0: number,
                x1: number,
                y1: number
              ) => {
                expect(
                  [x0, y0, x1, y1].every(Number.isFinite),
                  `${f.id} gradient non-finite`
                ).toBe(true);
                return { addColorStop: () => {} };
              },
            } as Record<string, unknown>,
            {
              get(target, prop: string) {
                if (prop in target) return target[prop];
                return (...args: unknown[]) => {
                  ops++;
                  if (numericChecks.has(prop)) {
                    for (const arg of args) {
                      if (typeof arg === "number") {
                        expect(
                          Number.isFinite(arg),
                          `${f.id}.${prop} produced non-finite number`
                        ).toBe(true);
                      }
                    }
                  }
                };
              },
            }
          ) as unknown as CanvasRenderingContext2D;

          renderer({
            ctx: ctxMock,
            w,
            h,
            t,
            siValues,
            ink: "#111111",
            inkMuted: "#555555",
            cx: w * 0.5,
            cy: h * 0.5,
            unit: Math.min(w, h),
          });

          expect(ops, `${f.id} drew too few ops (${ops})`).toBeGreaterThan(5);
        }
      }
    }
  });
});

describe("Nearest-Side Edge Routing", () => {
  it("selects the closest facing handles in all four cardinal directions and diagonals", () => {
    const src = { x: 500, y: 400, width: 380, height: 210 };

    expect(
      selectClosestHandles(src, { x: 0, y: 400, width: 380, height: 210 })
    ).toEqual({ sourceHandle: "source-left", targetHandle: "target-right" });

    expect(
      selectClosestHandles(src, { x: 1000, y: 400, width: 380, height: 210 })
    ).toEqual({ sourceHandle: "source-right", targetHandle: "target-left" });

    expect(
      selectClosestHandles(src, { x: 500, y: 800, width: 380, height: 210 })
    ).toEqual({ sourceHandle: "source-bottom", targetHandle: "target-top" });

    expect(
      selectClosestHandles(src, { x: 500, y: 50, width: 380, height: 210 })
    ).toEqual({ sourceHandle: "source-top", targetHandle: "target-bottom" });

    // Diagonal below-left must never exit right/top or enter left/bottom
    const diag = selectClosestHandles(src, {
      x: 100,
      y: 720,
      width: 380,
      height: 210,
    });
    expect(["source-left", "source-bottom"]).toContain(diag.sourceHandle);
    expect(["target-right", "target-top"]).toContain(diag.targetHandle);
  });
});

describe("Random Formula Set Sampler", () => {
  it("picks 2 or 3 unique valid connected formulas across domains", () => {
    const validIds = new Set(FORMULAS.map((f) => f.id));
    const seenDomains = new Set<string>();

    let state = 1337;
    const rng = () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };

    for (let i = 0; i < 100; i++) {
      const picked = pickRandomFormulaSet(undefined, rng);
      expect(picked.length).toBeGreaterThanOrEqual(2);
      expect(picked.length).toBeLessThanOrEqual(3);
      expect(new Set(picked).size).toBe(picked.length);
      for (const id of picked) {
        expect(validIds.has(id)).toBe(true);
        const f = FORMULAS.find((item) => item.id === id)!;
        seenDomains.add(f.domainId);
      }
    }

    expect(seenDomains.size).toBeGreaterThanOrEqual(6);
    expect(pickRandomFormulaSet(3, rng).length).toBe(3);
  });
});

describe("Full Step-by-Step Solution Builder", () => {
  it("builds a wired modeling graph from explicit AI solutionSteps", () => {
    const prob: GeneratedProblem = {
      id: "prob-sol-1",
      mode: "forward",
      difficulty: "inżynierski",
      domainIds: ["kinematics", "energy"],
      title: "Energia po rozpędzeniu",
      statement: "Ciało o masie 5 kg przyspiesza od zera z a = 2 m/s² na drodze 16 m.",
      givenValues: [
        { symbol: "v_0", label: "prędkość początkowa", value: 0, unit: "m/s" },
        { symbol: "a", label: "przyspieszenie", value: 2, unit: "m/s²" },
        { symbol: "s", label: "droga", value: 16, unit: "m" },
        { symbol: "m", label: "masa", value: 5, unit: "kg" },
      ],
      targetVariable: { symbol: "E_k", label: "energia kinetyczna", unit: "J" },
      expectedAnswer: 160,
      canonicalFormulaIds: ["kin-no-time", "eng-kinetic"],
      alternativePaths: [],
      hints: ["Wyznacz najpierw prędkość końcową.", "Użyj masy i prędkości do energii."],
      solutionSummary: "v = 8 m/s, Ek = 160 J",
      solutionSteps: [
        {
          formulaId: "kin-no-time",
          targetVar: "v",
          inputsSI: { v0: 0, a: 2, s: 16 },
          linksFrom: [],
          explanation: "Krok 1: Obliczamy prędkość końcową z drogi i przyspieszenia.",
        },
        {
          formulaId: "eng-kinetic",
          targetVar: "E_k",
          inputsSI: { m: 5 },
          linksFrom: [{ fromStepIndex: 0, targetVar: "v" }],
          explanation: "Krok 2: Podstawiamy prędkość z kroku 1 i masę do energii kinetycznej.",
        },
      ],
    };

    const built = buildProblemSolution(prob);
    expect(built.instances).toHaveLength(2);
    expect(built.links).toHaveLength(1);
    expect(built.links[0].targetVar).toBe("v");
    expect(built.finalNodeId).toBe(built.instances[1].instanceId);
    expect(built.steps).toHaveLength(2);
    expect(built.steps[0].outputSI).toBeCloseTo(8, 5);
    expect(built.steps[1].outputSI).toBeCloseTo(160, 5);
    expect(built.steps[1].inputs.some((i) => i.fromStepNumber === 1)).toBe(true);
  });

  it("falls back deterministically with unit conversion and automatic links when solutionSteps are absent", () => {
    const legacyProb: GeneratedProblem = {
      id: "prob-sol-legacy",
      mode: "reverse",
      difficulty: "inżynierski",
      domainIds: ["kinematics", "energy"],
      title: "Rozpędzony wózek",
      statement: "Wózek o masie 4000 g startuje ze spoczynku z a = 2 m/s² przez 5 s.",
      givenValues: [
        { symbol: "v_0", label: "prędkość początkowa", value: 0, unit: "m/s" },
        { symbol: "a", label: "przyspieszenie", value: 2, unit: "m/s²" },
        { symbol: "t", label: "czas", value: 5, unit: "s" },
        { symbol: "m", label: "masa", value: 4000, unit: "g" },
      ],
      targetVariable: { symbol: "E_k", label: "energia kinetyczna", unit: "J" },
      expectedAnswer: 200,
      canonicalFormulaIds: ["eng-kinetic", "kin-accel-vel"],
      alternativePaths: [],
      hints: ["Policz prędkość po 5 s."],
      solutionSummary: "v = 10 m/s, Ek = 200 J",
    };

    const built = buildProblemSolution(legacyProb);
    expect(built.instances).toHaveLength(2);
    // eng-kinetic depends on kin-accel-vel, so kin-accel-vel must be scheduled first!
    expect(built.instances[0].formulaId).toBe("kin-accel-vel");
    expect(built.instances[1].formulaId).toBe("eng-kinetic");
    expect(built.instances[1].manualSI.m).toBeCloseTo(4, 6);
    expect(built.links).toHaveLength(1);
    expect(built.links[0].targetVar).toBe("v");
    expect(built.steps[0].outputSI).toBeCloseTo(10, 5);
    expect(built.steps[1].outputSI).toBeCloseTo(200, 5);
  });
});

describe("In-Card Variable Substitutions", () => {
  it("solves the spring-isolator frequency task via f->T and T->omega substitutions and blocks mismatched unitFamilies", () => {
    // Safety check: force T in dyn-friction must never match time-period T substitutions
    const frictionT = FORMULA_MAP["dyn-friction"].variables.find((v) => v.id === "T")!;
    expect(getSubstitutionsForVariable(frictionT)).toEqual([]);

    // Temperature T in thermodynamics must never match time-period T substitutions
    const gasT = FORMULA_MAP["thm-ideal-gas"].variables.find((v) => v.id === "T")!;
    expect(getSubstitutionsForVariable(gasT)).toEqual([]);

    // Period T in wav-spring-period CAN swap to f or omega
    const springT = FORMULA_MAP["wav-spring-period"].variables.find((v) => v.id === "T")!;
    expect(getSubstitutionsForVariable(springT).map((s) => s.id)).toEqual([
      "T->f",
      "T->omega",
    ]);

    // Case 1: wav-omega-freq solved for f->1/T with omega = 6*pi gives T = 1/3 s
    const latexOmegaForT = getSubstitutedFormLatex(
      FORMULA_MAP["wav-omega-freq"],
      "f",
      { f: "f->T" }
    );
    expect(latexOmegaForT).toContain("T =");

    const singleEval = evaluateModelingGraph(
      [
        {
          instanceId: "n0",
          formulaId: "wav-omega-freq",
          targetVar: "f",
          manualSI: { omega: 6 * Math.PI },
          substitutions: { f: "f->T" },
          position: { x: 0, y: 0 },
        },
      ],
      []
    );
    expect(singleEval.nodes.n0.outputSI).toBeCloseTo(1 / 3, 6);
    expect(singleEval.nodes.n0.outputUnit).toBe("s");

    // Case 2: Exact screenshot problem: m = 2.5 kg, f = 3 Hz, x = 0.02 m
    // wav-omega-freq (omega = 2*pi*3 = 6*pi) -> wav-spring-period (T substituted with T->omega, target k) -> eng-potential-elastic (target E_ps)
    const chainEval = evaluateModelingGraph(
      [
        {
          instanceId: "w1",
          formulaId: "wav-omega-freq",
          targetVar: "omega",
          manualSI: { f: 3 },
          position: { x: 0, y: 0 },
        },
        {
          instanceId: "w2",
          formulaId: "wav-spring-period",
          targetVar: "k",
          manualSI: { m: 2.5 },
          substitutions: { T: "T->omega" },
          position: { x: 420, y: 0 },
        },
        {
          instanceId: "w3",
          formulaId: "eng-potential-elastic",
          targetVar: "E_ps",
          manualSI: { x: 0.02 },
          position: { x: 840, y: 0 },
        },
      ],
      [
        { id: "e1", sourceNodeId: "w1", targetNodeId: "w2", targetVar: "T" },
        { id: "e2", sourceNodeId: "w2", targetNodeId: "w3", targetVar: "k" },
      ]
    );

    const expectedK = 2.5 * (6 * Math.PI) ** 2; // 888.264... N/m
    const expectedEps = 0.5 * expectedK * 0.02 * 0.02; // 0.177653 J
    expect(chainEval.nodes.w2.outputSI).toBeCloseTo(expectedK, 3);
    expect(chainEval.nodes.w3.outputSI).toBeCloseTo(expectedEps, 5);
    expect(chainEval.edges.e1.unitLabel).toBe("rad/s");
  });
});

describe("AI Chat & Problem Sanitizer", () => {
  it("sanitizes generated problems by filtering invalid formulas and out-of-bounds step links", () => {
    const prob = sanitizeGeneratedProblem(
      {
        title: "Zadanie własne",
        statement: "Wózek o masie 4 kg przyspiesza z a = 2 m/s² przez 5 s ze spoczynku.",
        givenValues: [
          { symbol: "m", label: "masa", value: 4, unit: "kg" },
          { symbol: "a", label: "przyspieszenie", value: 2, unit: "m/s²" },
          { symbol: "t", label: "czas", value: 5, unit: "s" },
          { symbol: "x", label: "bad", value: Number.NaN, unit: "m" },
        ],
        targetVariable: { symbol: "E_k", label: "energia kinetyczna", unit: "J" },
        expectedAnswer: 200,
        canonicalFormulaIds: ["nonexistent-id", "kin-accel-vel", "eng-kinetic"],
        alternativePaths: [["bogus-1"], ["kin-accel-vel", "bogus-2"]],
        hints: ["Policz prędkość końcową.", "", "Oblicz energię kinetyczną."],
        solutionSteps: [
          {
            formulaId: "kin-accel-vel",
            targetVar: "v",
            inputsSI: { v0: 0, a: 2, t: 5, bad: Number.POSITIVE_INFINITY },
            linksFrom: [],
            explanation: "Prędkość końcowa.",
          },
          {
            formulaId: "eng-kinetic",
            targetVar: "E_k",
            inputsSI: { m: 4 },
            linksFrom: [
              { fromStepIndex: 0, targetVar: "v" },
              { fromStepIndex: 5, targetVar: "m" }, // invalid future index
              { fromStepIndex: 0, targetVar: "E_k" }, // cannot target own targetVar
            ],
            explanation: "Energia kinetyczna.",
          },
        ],
      },
      {
        mode: "forward",
        difficulty: "inżynierski",
        modelUsed: "test-model",
      }
    );

    expect(prob.canonicalFormulaIds).toEqual(["kin-accel-vel", "eng-kinetic"]);
    expect(prob.alternativePaths).toEqual([["kin-accel-vel"]]);
    expect(prob.givenValues).toHaveLength(3);
    expect(prob.hints).toEqual([
      "Policz prędkość końcową.",
      "Oblicz energię kinetyczną.",
    ]);
    expect(prob.solutionSteps).toHaveLength(2);
    expect(prob.solutionSteps?.[0].inputsSI).toEqual({ v0: 0, a: 2, t: 5 });
    expect(prob.solutionSteps?.[1].linksFrom).toEqual([
      { fromStepIndex: 0, targetVar: "v" },
    ]);
  });

  it("sanitizes chat responses, auto-seeds highlights from gameProblem, and builds a playable game setup", () => {
    const res = sanitizeAtlasChatResponse(
      {
        reply: "Użyj zasady zachowania prędkości z przyspieszenia oraz energii kinetycznej.",
        highlightFormulaIds: ["unknown-formula", "kin-accel-vel"],
        focusDomainId: "invalid-domain",
        gameProblem: {
          title: "Rozpędzanie wózka",
          statement: "Oblicz energię kinetyczną wózka o masie 4 kg po 5 s przy a = 2 m/s².",
          givenValues: [
            { symbol: "m", label: "masa", value: 4, unit: "kg" },
            { symbol: "a", label: "przyspieszenie", value: 2, unit: "m/s²" },
            { symbol: "t", label: "czas", value: 5, unit: "s" },
          ],
          targetVariable: { symbol: "E_k", label: "energia kinetyczna", unit: "J" },
          expectedAnswer: 200,
          canonicalFormulaIds: ["kin-accel-vel", "eng-kinetic"],
          hints: ["Najpierw wyznacz v.", "Następnie oblicz E_k."],
          solutionSteps: [
            {
              formulaId: "kin-accel-vel",
              targetVar: "v",
              inputsSI: { v0: 0, a: 2, t: 5 },
              linksFrom: [],
              explanation: "Wyznaczamy prędkość.",
            },
            {
              formulaId: "eng-kinetic",
              targetVar: "E_k",
              inputsSI: { m: 4 },
              linksFrom: [{ fromStepIndex: 0, targetVar: "v" }],
              explanation: "Wyznaczamy energię.",
            },
          ],
        },
      },
      "deepseek/deepseek-v4.1-flash-1017"
    );

    expect(res.highlightFormulaIds).toEqual(["kin-accel-vel"]);
    expect(res.zoomTo).toBe("formulas");
    expect(res.focusDomainId).toBeUndefined();
    expect(res.gameProblem).not.toBeNull();

    const built = buildProblemSolution(res.gameProblem!);
    expect(built.steps).toHaveLength(2);
    expect(built.steps[1].outputSI).toBeCloseTo(200, 5);

    // Auto-seed highlights from gameProblem when highlightFormulaIds is omitted/invalid
    const seeded = sanitizeAtlasChatResponse(
      {
        reply: "Gotowe.",
        highlightFormulaIds: ["bad-id"],
        gameProblem: {
          statement: "Test.",
          expectedAnswer: 200,
          canonicalFormulaIds: ["kin-accel-vel", "eng-kinetic"],
        },
      },
      "test-model"
    );
    expect(seeded.highlightFormulaIds).toEqual(["kin-accel-vel", "eng-kinetic"]);
    expect(seeded.zoomTo).toBe("formulas");
  });

  it("splits streamed SSE chunks around <<<ATLAS_ACTIONS>>> across 1-char boundaries without breaking physics inequalities", () => {
    const sample =
      "Dla $v \\ll c$ oraz $x < 5$ otrzymujemy wynik.\n<<<ATLAS_ACTIONS>>>\n{\"zoomTo\":\"formulas\"}\n<<<END_ATLAS_ACTIONS>>>";
    const splitter = createSentinelSplitter();
    let visible = "";
    let sawActions = false;

    for (const ch of sample) {
      const res = splitter.push(ch);
      visible += res.visible;
      if (res.enteredActions) sawActions = true;
    }
    const tail = splitter.flush();
    visible += tail.visible;

    expect(sawActions).toBe(true);
    expect(visible).toBe("Dla $v \\ll c$ oraz $x < 5$ otrzymujemy wynik.\n");
    expect(visible).not.toContain("<<<");
    expect(tail.actionsRaw).toBe('{"zoomTo":"formulas"}');
  });

  it("parses Markdown blocks and inline LaTeX safely while preserving math underscores", () => {
    const md = `### Analiza ruchu

1. Pierwsze równanie to **prędkość końcowa** $v_0 = a_1 * t_1$.
2. Energia kinetyczna wyraża się wzorem:

$$
E_k = \\frac{1}{2} m v^2
$$

- Użyj \`SI\` dla wszystkich wielkości
> Pamiętaj o sprawdzeniu jednostek *przed* podstawieniem.`;

    const blocks = parseMarkdownBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual([
      "heading",
      "ol",
      "math",
      "ul",
      "blockquote",
    ]);
    expect(blocks[1]).toMatchObject({ type: "ol", start: 1 });
    if (blocks[1].type === "ol") {
      expect(blocks[1].items).toHaveLength(2);
    }

    const tokens = parseInlineMarkdownMath(
      "**Prędkość** $v_0 = a_1 * t_1$ w układzie `SI` jest *kluczowa*."
    );
    expect(tokens).toEqual([
      { type: "bold", value: "Prędkość" },
      { type: "text", value: " " },
      { type: "math", value: "v_0 = a_1 * t_1" },
      { type: "text", value: " w układzie " },
      { type: "code", value: "SI" },
      { type: "text", value: " jest " },
      { type: "italic", value: "kluczowa" },
      { type: "text", value: "." },
    ]);
  });

  it("sanitizes all custom AI action button variants and prepends open_game for gameProblem", () => {
    const result = sanitizeAtlasChatActions(
      {
        highlightFormulaIds: ["kin-accel-vel", "eng-kinetic", "fake-id"],
        focusDomainId: "fluids",
        gameProblem: {
          title: "Zadanie własne",
          statement: "Ciało o masie 2 kg przyspiesza z a = 3 m/s² przez 4 s.",
          expectedAnswer: 144,
          canonicalFormulaIds: ["kin-accel-vel", "eng-kinetic"],
        },
        actions: [
          {
            type: "generate_game",
            label: "Zrób zadanie w stole modelowym",
            formulaIds: ["kin-accel-vel", "bad-formula"],
            blindSelection: true,
          },
          {
            type: "focus_formulas",
            label: "Przybliż wzory",
            formulaIds: ["eng-kinetic"],
          },
          {
            type: "focus_domain",
            label: "Pokaż płyny",
            domainId: "fluids",
          },
          {
            type: "select_formulas",
            label: "Zaznacz do generatora",
            formulaIds: ["kin-accel-vel", "eng-kinetic"],
          },
        ],
      },
      "deepseek/deepseek-v4.1-flash-1017"
    );

    expect(result.highlightFormulaIds).toEqual(["kin-accel-vel", "eng-kinetic"]);
    expect(result.actions).toHaveLength(4);
    expect(result.actions[0].type).toBe("open_game");
    expect(result.actions[1]).toEqual({
      type: "generate_game",
      label: "Zrób zadanie w stole modelowym",
      formulaIds: ["kin-accel-vel"],
      blindSelection: true,
    });
    expect(result.actions[2].type).toBe("focus_formulas");
    expect(result.actions[3].type).toBe("focus_domain");
  });
});

describe("AI Problem Schematic Spec & Geometry", () => {
  it("sanitizes all 9 diagram primitives, clamps bounds, and rejects invalid/empty diagrams", () => {
    const spec = sanitizeDiagramSpec({
      caption: "   Oscylator oraz równia pochyła   ",
      elements: [
        { type: "ground", x1: -200, y1: 190, x2: 700, y2: 190, hatchSide: "below" },
        { type: "incline", x1: 65, y1: 190, x2: 310, y2: 190, x3: 310, y3: 90, angleLabel: "α = 30°" },
        { type: "box", x: 200, y: 150, width: 52, height: 36, rotation: -15, label: "m = 2 kg", fill: "soft" },
        { type: "circle", cx: 310, cy: 85, r: 16, label: "bloczek", fill: "none" },
        { type: "spring", x1: 50, y1: 140, x2: 170, y2: 140, coils: 8, width: 16, label: "k = ?" },
        { type: "line", x1: 50, y1: 60, x2: 200, y2: 60, dashed: true, muted: true, label: "h" },
        { type: "arrow", x1: 200, y1: 150, x2: 270, y2: 150, label: "F = ?", emphasis: "primary" },
        { type: "curve", x1: 80, y1: 170, cx: 190, cy: 50, x2: 300, y2: 170, dashed: true, arrowEnd: true, label: "tor" },
        { type: "label", x: 200, y: 30, text: "Układ odniesienia", align: "center", muted: true },
        { type: "unknown-shape", x: 10 },
        { type: "box", x: Number.NaN, y: 50 },
      ],
    });

    expect(spec.caption).toBe("Oscylator oraz równia pochyła");
    expect(spec.elements).toHaveLength(9);
    expect(spec.elements[0]).toMatchObject({ type: "ground", x1: -40, x2: 480 });
    expect(() => sanitizeDiagramSpec({ elements: [] })).toThrow();
    expect(() => sanitizeDiagramSpec(null)).toThrow();
  });

  it("builds valid SVG spring paths, arrow heads, and padded diagram viewBox bounds", () => {
    const springD = buildSpringPath(60, 120, 180, 120, 6, 16);
    expect(springD.startsWith("M 60.0 120.0")).toBe(true);
    expect(springD.endsWith("L 180.0 120.0")).toBe(true);

    const arrowPts = buildArrowHeadPoints(200, 100, 140, 100, 10, 6);
    expect(arrowPts.split(" ")).toHaveLength(3);
    expect(arrowPts.startsWith("200.0,100.0")).toBe(true);

    const vb = computeDiagramViewBox({
      caption: "Klocek",
      width: 400,
      height: 240,
      elements: [
        { type: "ground", x1: 60, y1: 180, x2: 340, y2: 180, hatchSide: "below" },
        { type: "box", x: 200, y: 160, width: 50, height: 40, label: "m" },
      ],
    });
    expect(vb.width).toBeGreaterThanOrEqual(260);
    expect(vb.height).toBeGreaterThanOrEqual(150);
    expect(vb.x).toBeLessThan(60);
    expect(vb.y).toBeLessThan(140);
  });

  it("persists diagrams in local storage and preserves them across history upserts", () => {
    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    };

    try {
      const sampleDiagram = sanitizeDiagramSpec({
        caption: "Klocek na sprężynie",
        elements: [
          { type: "ground", x1: 45, y1: 185, x2: 355, y2: 185, hatchSide: "below" },
          { type: "box", x: 200, y: 165, width: 50, height: 40, label: "m" },
        ],
      });

      const baseProblem: GeneratedProblem = {
        id: "prob-diagram-persist-1",
        mode: "forward",
        difficulty: "inżynierski",
        domainIds: ["kinematics"],
        title: "Zadanie testowe",
        statement: "Oblicz prędkość.",
        givenValues: [{ symbol: "a", label: "Przyspieszenie", value: 2, unit: "m/s²" }],
        targetVariable: { symbol: "v", label: "Prędkość", unit: "m/s" },
        expectedAnswer: 10,
        canonicalFormulaIds: ["kin-accel-vel"],
        alternativePaths: [],
        hints: [],
        solutionSummary: "v = at",
      };

      upsertLocalHistory({
        problem: baseProblem,
        updatedAt: new Date().toISOString(),
      });

      saveLocalDiagram(baseProblem.id, sampleDiagram);
      expect(loadLocalDiagram(baseProblem.id)?.elements).toHaveLength(2);

      updateLocalHistoryDiagram(baseProblem.id, sampleDiagram, baseProblem);
      // Subsequent upsert without diagram (e.g. saving Stage 2 result) must retain saved diagram
      upsertLocalHistory({
        problem: baseProblem,
        stage2: {
          isCorrect: true,
          relativeErrorPct: 0,
          expectedAnswer: 10,
          submittedSI: 10,
          feedback: "Dobrze",
        },
        updatedAt: new Date().toISOString(),
      });

      const saved = loadLocalHistory().find((e) => e.problem.id === baseProblem.id);
      expect(saved?.problem.diagram?.elements).toHaveLength(2);
      expect(saved?.stage2?.isCorrect).toBe(true);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });
});

describe("Public Catalog & DeepSeek-Only Settings", () => {
  it("picks catalog problems cleanly and excludes the active problem when possible", () => {
    const mkProblem = (id: string): GeneratedProblem => ({
      id,
      mode: "forward",
      difficulty: "inżynierski",
      domainIds: ["kinematics"],
      title: `Zadanie ${id}`,
      statement: "Treść",
      givenValues: [],
      targetVariable: { symbol: "v", label: "Prędkość", unit: "m/s" },
      expectedAnswer: 10,
      canonicalFormulaIds: ["kin-accel-vel"],
      alternativePaths: [],
      hints: [],
      solutionSummary: "v = at",
      isPublic: true,
      startEmpty: true,
    });

    expect(pickCatalogProblem([])).toBeNull();
    expect(pickCatalogProblem([mkProblem("p1")], "p1")?.id).toBe("p1");
    for (let i = 0; i < 10; i++) {
      expect(pickCatalogProblem([mkProblem("p1"), mkProblem("p2")], "p1")?.id).toBe("p2");
    }
  });

  it("exposes only DeepSeek as recommended model and migrates legacy non-DeepSeek settings", () => {
    expect(RECOMMENDED_MODELS).toHaveLength(1);
    expect(RECOMMENDED_MODELS[0].id).toBe("deepseek/deepseek-v4.1-flash-1017");

    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      },
    };

    try {
      for (const oldModel of [
        "google/gemini-2.5-flash",
        "anthropic/claude-sonnet-4",
        "openai/gpt-4o-mini",
      ]) {
        store.set(
          "physics_atlas_settings_v1",
          JSON.stringify({ openRouterKey: "sk-or-test", model: oldModel })
        );
        const loaded = loadLocalSettings();
        expect(loaded.model).toBe("deepseek/deepseek-v4.1-flash-1017");
        expect(loaded.openRouterKey).toBe("sk-or-test");
      }
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it("identifies editable DOM elements accurately for iOS viewport lock", () => {
    const mockEl = (
      tagName: string,
      attrs: Record<string, string | null> = {}
    ) =>
      ({
        tagName,
        getAttribute: (name: string) => attrs[name] ?? null,
      }) as unknown as Element;

    expect(isEditableElement(null)).toBe(false);
    expect(isEditableElement(mockEl("DIV"))).toBe(false);
    expect(isEditableElement(mockEl("TEXTAREA"))).toBe(true);
    expect(isEditableElement(mockEl("SELECT"))).toBe(true);
    expect(isEditableElement(mockEl("INPUT", { type: "number" }))).toBe(true);
    expect(isEditableElement(mockEl("INPUT", { type: "text" }))).toBe(true);
    expect(isEditableElement(mockEl("INPUT", { type: "range" }))).toBe(false);
    expect(isEditableElement(mockEl("INPUT", { type: "checkbox" }))).toBe(false);
    expect(isEditableElement(mockEl("DIV", { contenteditable: "true" }))).toBe(
      true
    );
  });
});
