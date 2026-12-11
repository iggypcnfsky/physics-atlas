import type { FormulaDefinition } from "@/types/physics";

const G_EARTH = 9.80665;
const G_CONST = 6.6743e-11;

export const MECHANICS_FORMULAS: FormulaDefinition[] = [
  // ==========================================
  // KINEMATYKA (10)
  // ==========================================
  {
    id: "kin-uniform",
    name: "Droga w ruchu jednostajnym",
    domainId: "kinematics",
    subdomain: "Ruch prostoliniowy",
    condition: "Stosować wyłącznie przy stałej wartości prędkości i torze prostym (a = 0).",
    defaultTarget: "s",
    coOccursWith: ["kin-accel-dist", "eng-power-vel", "flu-continuity"],
    variables: [
      { id: "s", symbolLatex: "s", name: "Przebyta droga", unitFamily: "length", defaultSI: 120, minSI: 1, maxSI: 1000, stepSI: 1 },
      { id: "v", symbolLatex: "v", name: "Prędkość ciała", unitFamily: "velocity", defaultSI: 20, minSI: 0.5, maxSI: 100, stepSI: 0.5 },
      { id: "t", symbolLatex: "t", name: "Czas trwania ruchu", unitFamily: "time", defaultSI: 6, minSI: 0.5, maxSI: 120, stepSI: 0.5 },
    ],
    forms: {
      s: {
        latex: "s = v \\cdot t",
        compute: ({ v, t }) => v * t,
      },
      v: {
        latex: "v = \\frac{s}{t}",
        compute: ({ s, t }) => (Math.abs(t) < 1e-12 ? null : s / t),
      },
      t: {
        latex: "t = \\frac{s}{v}",
        compute: ({ s, v }) => (Math.abs(v) < 1e-12 ? null : s / v),
      },
    },
  },
  {
    id: "kin-accel-vel",
    name: "Prędkość w ruchu jednostajnie zmiennym",
    domainId: "kinematics",
    subdomain: "Ruch jednostajnie zmienny",
    condition: "Ważne przy stałym przyspieszeniu wzdłuż kierunku ruchu (a = const).",
    defaultTarget: "v",
    coOccursWith: ["kin-accel-dist", "kin-no-time", "dyn-newton2", "dyn-impulse"],
    bridgeTo: "dynamics",
    variables: [
      { id: "v", symbolLatex: "v", name: "Prędkość końcowa", unitFamily: "velocity", defaultSI: 24, minSI: 0, maxSI: 120, stepSI: 0.5 },
      { id: "v0", symbolLatex: "v_0", name: "Prędkość początkowa", unitFamily: "velocity", defaultSI: 4, minSI: 0, maxSI: 80, stepSI: 0.5 },
      { id: "a", symbolLatex: "a", name: "Przyspieszenie", unitFamily: "acceleration", defaultSI: 2.5, minSI: -20, maxSI: 30, stepSI: 0.1 },
      { id: "t", symbolLatex: "t", name: "Czas ruchu", unitFamily: "time", defaultSI: 8, minSI: 0.1, maxSI: 60, stepSI: 0.2 },
    ],
    forms: {
      v: {
        latex: "v = v_0 + a t",
        compute: ({ v0, a, t }) => v0 + a * t,
      },
      v0: {
        latex: "v_0 = v - a t",
        compute: ({ v, a, t }) => v - a * t,
      },
      a: {
        latex: "a = \\frac{v - v_0}{t}",
        compute: ({ v, v0, t }) => (Math.abs(t) < 1e-12 ? null : (v - v0) / t),
      },
      t: {
        latex: "t = \\frac{v - v_0}{a}",
        compute: ({ v, v0, a }) => (Math.abs(a) < 1e-12 ? null : (v - v0) / a),
      },
    },
  },
  {
    id: "kin-accel-dist",
    name: "Droga w ruchu jednostajnie przyspieszonym",
    domainId: "kinematics",
    subdomain: "Ruch jednostajnie zmienny",
    condition: "Obowiązuje dla stałego przyspieszenia (a = const) i ruchu bez zawracania przy podawaniu drogi.",
    defaultTarget: "s",
    coOccursWith: ["kin-accel-vel", "kin-no-time", "eng-work", "dyn-newton2"],
    bridgeTo: "dynamics",
    variables: [
      { id: "s", symbolLatex: "s", name: "Przemieszczenie", unitFamily: "length", defaultSI: 45, minSI: 0, maxSI: 1000, stepSI: 1 },
      { id: "v0", symbolLatex: "v_0", name: "Prędkość początkowa", unitFamily: "velocity", defaultSI: 4, minSI: 0, maxSI: 80, stepSI: 0.5 },
      { id: "a", symbolLatex: "a", name: "Przyspieszenie", unitFamily: "acceleration", defaultSI: 2, minSI: 0.1, maxSI: 30, stepSI: 0.2 },
      { id: "t", symbolLatex: "t", name: "Czas ruchu", unitFamily: "time", defaultSI: 5, minSI: 0.2, maxSI: 60, stepSI: 0.2 },
    ],
    forms: {
      s: {
        latex: "s = v_0 t + \\frac{1}{2} a t^2",
        compute: ({ v0, a, t }) => v0 * t + 0.5 * a * t * t,
      },
      v0: {
        latex: "v_0 = \\frac{s - \\frac{1}{2} a t^2}{t}",
        compute: ({ s, a, t }) => (Math.abs(t) < 1e-12 ? null : (s - 0.5 * a * t * t) / t),
      },
      a: {
        latex: "a = \\frac{2(s - v_0 t)}{t^2}",
        compute: ({ s, v0, t }) => (Math.abs(t) < 1e-12 ? null : (2 * (s - v0 * t)) / (t * t)),
      },
      t: {
        latex: "t = \\frac{-v_0 + \\sqrt{v_0^2 + 2as}}{a}",
        compute: ({ s, v0, a }) => {
          if (Math.abs(a) < 1e-12) {
            return Math.abs(v0) < 1e-12 ? null : s / v0;
          }
          const disc = v0 * v0 + 2 * a * s;
          if (disc < 0) return null;
          const root = (-v0 + Math.sqrt(disc)) / a;
          return root >= 0 ? root : null;
        },
      },
    },
  },
  {
    id: "kin-no-time",
    name: "Związek prędkości i drogi bez czasu",
    domainId: "kinematics",
    subdomain: "Ruch jednostajnie zmienny",
    condition: "Stosować przy stałym przyspieszeniu, gdy w danych lub szukanych brakuje czasu t.",
    defaultTarget: "v",
    coOccursWith: ["kin-accel-vel", "kin-accel-dist", "eng-kinetic", "eng-work"],
    bridgeTo: "energy",
    variables: [
      { id: "v", symbolLatex: "v", name: "Prędkość końcowa", unitFamily: "velocity", defaultSI: 9, minSI: 0, maxSI: 120, stepSI: 0.5 },
      { id: "v0", symbolLatex: "v_0", name: "Prędkość początkowa", unitFamily: "velocity", defaultSI: 5, minSI: 0, maxSI: 80, stepSI: 0.5 },
      { id: "a", symbolLatex: "a", name: "Przyspieszenie", unitFamily: "acceleration", defaultSI: 2, minSI: -20, maxSI: 30, stepSI: 0.2 },
      { id: "s", symbolLatex: "s", name: "Przemieszczenie", unitFamily: "length", defaultSI: 14, minSI: 0.2, maxSI: 500, stepSI: 0.5 },
    ],
    forms: {
      v: {
        latex: "v = \\sqrt{v_0^2 + 2 a s}",
        compute: ({ v0, a, s }) => {
          const val = v0 * v0 + 2 * a * s;
          return val < 0 ? null : Math.sqrt(val);
        },
      },
      v0: {
        latex: "v_0 = \\sqrt{v^2 - 2 a s}",
        compute: ({ v, a, s }) => {
          const val = v * v - 2 * a * s;
          return val < 0 ? null : Math.sqrt(val);
        },
      },
      a: {
        latex: "a = \\frac{v^2 - v_0^2}{2 s}",
        compute: ({ v, v0, s }) => (Math.abs(s) < 1e-12 ? null : (v * v - v0 * v0) / (2 * s)),
      },
      s: {
        latex: "s = \\frac{v^2 - v_0^2}{2 a}",
        compute: ({ v, v0, a }) => (Math.abs(a) < 1e-12 ? null : (v * v - v0 * v0) / (2 * a)),
      },
    },
  },
  {
    id: "kin-free-fall",
    name: "Wysokość swobodnego spadku",
    domainId: "kinematics",
    subdomain: "Spadek swobodny",
    condition: "Brak oporu powietrza, prędkość początkowa v₀ = 0, jednorodne pole grawitacyjne g.",
    defaultTarget: "h",
    coOccursWith: ["kin-accel-dist", "eng-potential-grav", "eng-kinetic", "dyn-weight"],
    variables: [
      { id: "h", symbolLatex: "h", name: "Wysokość spadku", unitFamily: "length", defaultSI: 44.13, minSI: 0.1, maxSI: 1000, stepSI: 0.5 },
      { id: "t", symbolLatex: "t", name: "Czas spadania", unitFamily: "time", defaultSI: 3, minSI: 0.1, maxSI: 30, stepSI: 0.1 },
      { id: "g", symbolLatex: "g", name: "Przyspieszenie ziemskie", unitFamily: "acceleration", defaultSI: G_EARTH, minSI: 1, maxSI: 25, isConstant: true, constantNote: "Ziemia ≈ 9.81 m/s²" },
    ],
    forms: {
      h: {
        latex: "h = \\frac{1}{2} g t^2",
        compute: ({ g, t }) => 0.5 * g * t * t,
      },
      t: {
        latex: "t = \\sqrt{\\frac{2 h}{g}}",
        compute: ({ h, g }) => (g <= 0 || h < 0 ? null : Math.sqrt((2 * h) / g)),
      },
    },
  },
  {
    id: "kin-proj-range",
    name: "Zasięg rzutu ukośnego",
    domainId: "kinematics",
    subdomain: "Rzut ukośny",
    condition: "Rzut na poziomym terenie (y₀ = y_k), bez oporu powietrza, kąt wyrzutu α ∈ (0, 45°).",
    defaultTarget: "Z",
    coOccursWith: ["kin-proj-height", "kin-accel-dist", "eng-kinetic"],
    variables: [
      { id: "Z", symbolLatex: "Z", name: "Zasięg poziomy", unitFamily: "length", defaultSI: 34.32, minSI: 0.5, maxSI: 1000, stepSI: 0.5 },
      { id: "v0", symbolLatex: "v_0", name: "Prędkość początkowa", unitFamily: "velocity", defaultSI: 20, minSI: 1, maxSI: 150, stepSI: 0.5 },
      { id: "alpha", symbolLatex: "\\alpha", name: "Kąt wyrzutu", unitFamily: "angle", defaultSI: 0.5, minSI: 0.05, maxSI: Math.PI / 4, stepSI: 0.02 },
      { id: "g", symbolLatex: "g", name: "Przyspieszenie ziemskie", unitFamily: "acceleration", defaultSI: G_EARTH, minSI: 1, maxSI: 25, isConstant: true, constantNote: "9.81 m/s²" },
    ],
    forms: {
      Z: {
        latex: "Z = \\frac{v_0^2 \\sin(2\\alpha)}{g}",
        compute: ({ v0, alpha, g }) => (g <= 0 ? null : (v0 * v0 * Math.sin(2 * alpha)) / g),
      },
      v0: {
        latex: "v_0 = \\sqrt{\\frac{Z g}{\\sin(2\\alpha)}}",
        compute: ({ Z, alpha, g }) => {
          const s = Math.sin(2 * alpha);
          if (s <= 1e-6 || Z * g < 0) return null;
          return Math.sqrt((Z * g) / s);
        },
      },
      alpha: {
        latex: "\\alpha = \\frac{1}{2} \\arcsin\\!\\left(\\frac{Z g}{v_0^2}\\right)",
        compute: ({ Z, v0, g }) => {
          if (Math.abs(v0) < 1e-9) return null;
          const ratio = (Z * g) / (v0 * v0);
          if (ratio < -1 || ratio > 1) return null;
          return 0.5 * Math.asin(ratio);
        },
      },
    },
  },
  {
    id: "kin-proj-height",
    name: "Maksymalna wysokość rzutu ukośnego",
    domainId: "kinematics",
    subdomain: "Rzut ukośny",
    condition: "Składowa pionowa prędkości zanika w wierzchołku toru; brak oporu powietrza.",
    defaultTarget: "H",
    coOccursWith: ["kin-proj-range", "eng-potential-grav", "kin-no-time"],
    variables: [
      { id: "H", symbolLatex: "H", name: "Wysokość maksymalna", unitFamily: "length", defaultSI: 6.5, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "v0", symbolLatex: "v_0", name: "Prędkość początkowa", unitFamily: "velocity", defaultSI: 20, minSI: 1, maxSI: 150, stepSI: 0.5 },
      { id: "alpha", symbolLatex: "\\alpha", name: "Kąt wyrzutu", unitFamily: "angle", defaultSI: 0.6, minSI: 0.05, maxSI: Math.PI / 2 - 0.02, stepSI: 0.02 },
      { id: "g", symbolLatex: "g", name: "Przyspieszenie ziemskie", unitFamily: "acceleration", defaultSI: G_EARTH, minSI: 1, maxSI: 25, isConstant: true, constantNote: "9.81 m/s²" },
    ],
    forms: {
      H: {
        latex: "H = \\frac{v_0^2 \\sin^2\\alpha}{2 g}",
        compute: ({ v0, alpha, g }) => {
          if (g <= 0) return null;
          const s = Math.sin(alpha);
          return (v0 * v0 * s * s) / (2 * g);
        },
      },
      v0: {
        latex: "v_0 = \\frac{\\sqrt{2 g H}}{\\sin\\alpha}",
        compute: ({ H, alpha, g }) => {
          const s = Math.sin(alpha);
          if (Math.abs(s) < 1e-6 || H * g < 0) return null;
          return Math.sqrt(2 * g * H) / s;
        },
      },
      alpha: {
        latex: "\\alpha = \\arcsin\\!\\left(\\frac{\\sqrt{2 g H}}{v_0}\\right)",
        compute: ({ H, v0, g }) => {
          if (Math.abs(v0) < 1e-9 || H * g < 0) return null;
          const ratio = Math.sqrt(2 * g * H) / v0;
          if (ratio < 0 || ratio > 1) return null;
          return Math.asin(ratio);
        },
      },
    },
  },
  {
    id: "kin-circ-vel",
    name: "Prędkość liniowa w ruchu po okręgu",
    domainId: "kinematics",
    subdomain: "Ruch obrotowy i po okręgu",
    condition: "Związek między ruchem liniowym punktu na obwodzie a prędkością kątową.",
    defaultTarget: "v",
    coOccursWith: ["kin-centripetal-acc", "kin-period-omega", "rig-kinetic-rot", "rig-rot-power"],
    bridgeTo: "rigid-body",
    variables: [
      { id: "v", symbolLatex: "v", name: "Prędkość liniowa", unitFamily: "velocity", defaultSI: 12, minSI: 0.1, maxSI: 200, stepSI: 0.5 },
      { id: "omega", symbolLatex: "\\omega", name: "Prędkość kątowa", unitFamily: "angularVelocity", defaultSI: 4, minSI: 0.1, maxSI: 100, stepSI: 0.2 },
      { id: "r", symbolLatex: "r", name: "Promień okręgu", unitFamily: "length", defaultSI: 3, minSI: 0.05, maxSI: 50, stepSI: 0.1 },
    ],
    forms: {
      v: {
        latex: "v = \\omega r",
        compute: ({ omega, r }) => omega * r,
      },
      omega: {
        latex: "\\omega = \\frac{v}{r}",
        compute: ({ v, r }) => (Math.abs(r) < 1e-12 ? null : v / r),
      },
      r: {
        latex: "r = \\frac{v}{\\omega}",
        compute: ({ v, omega }) => (Math.abs(omega) < 1e-12 ? null : v / omega),
      },
    },
  },
  {
    id: "kin-centripetal-acc",
    name: "Przyspieszenie dośrodkowe",
    domainId: "kinematics",
    subdomain: "Ruch obrotowy i po okręgu",
    condition: "Składowa normalna przyspieszenia dla krzywizny o chwilowym promieniu r.",
    defaultTarget: "a_d",
    coOccursWith: ["dyn-centripetal-force", "kin-circ-vel", "dyn-orbital-vel"],
    bridgeTo: "dynamics",
    variables: [
      { id: "a_d", symbolLatex: "a_d", name: "Przyspieszenie dośrodkowe", unitFamily: "acceleration", defaultSI: 32, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "v", symbolLatex: "v", name: "Prędkość liniowa", unitFamily: "velocity", defaultSI: 8, minSI: 0.1, maxSI: 200, stepSI: 0.5 },
      { id: "r", symbolLatex: "r", name: "Promień okręgu", unitFamily: "length", defaultSI: 2, minSI: 0.05, maxSI: 100, stepSI: 0.1 },
    ],
    forms: {
      a_d: {
        latex: "a_d = \\frac{v^2}{r}",
        compute: ({ v, r }) => (Math.abs(r) < 1e-12 ? null : (v * v) / r),
      },
      v: {
        latex: "v = \\sqrt{a_d r}",
        compute: ({ a_d, r }) => (a_d * r < 0 ? null : Math.sqrt(a_d * r)),
      },
      r: {
        latex: "r = \\frac{v^2}{a_d}",
        compute: ({ v, a_d }) => (Math.abs(a_d) < 1e-12 ? null : (v * v) / a_d),
      },
    },
  },
  {
    id: "kin-period-omega",
    name: "Okres a prędkość kątowa",
    domainId: "kinematics",
    subdomain: "Ruch obrotowy i po okręgu",
    condition: "Obowiązuje dla ruchu jednostajnego po okręgu lub drgań harmonicznych.",
    defaultTarget: "T",
    coOccursWith: ["kin-circ-vel", "wav-omega-freq", "wav-pendulum"],
    bridgeTo: "waves-optics",
    variables: [
      { id: "T", symbolLatex: "T", name: "Okres ruchu", unitFamily: "time", defaultSI: 1.571, minSI: 0.05, maxSI: 60, stepSI: 0.05 },
      { id: "omega", symbolLatex: "\\omega", name: "Prędkość kątowa / częstość", unitFamily: "angularVelocity", defaultSI: 4, minSI: 0.1, maxSI: 100, stepSI: 0.2 },
    ],
    forms: {
      T: {
        latex: "T = \\frac{2\\pi}{\\omega}",
        compute: ({ omega }) => (Math.abs(omega) < 1e-12 ? null : (2 * Math.PI) / omega),
      },
      omega: {
        latex: "\\omega = \\frac{2\\pi}{T}",
        compute: ({ T }) => (Math.abs(T) < 1e-12 ? null : (2 * Math.PI) / T),
      },
    },
  },

  // ==========================================
  // DYNAMIKA I GRAWITACJA (10)
  // ==========================================
  {
    id: "dyn-newton2",
    name: "Druga zasada dynamiki Newtona",
    domainId: "dynamics",
    subdomain: "Zasady dynamiki",
    condition: "Układ inercjalny, stała masa ciała (m = const); F to siła wypadkowa.",
    defaultTarget: "F",
    coOccursWith: ["kin-accel-vel", "kin-accel-dist", "dyn-friction", "eng-work"],
    bridgeTo: "kinematics",
    variables: [
      { id: "F", symbolLatex: "F", name: "Siła wypadkowa", unitFamily: "force", defaultSI: 30, minSI: 0.1, maxSI: 2000, stepSI: 1 },
      { id: "m", symbolLatex: "m", name: "Masa ciała", unitFamily: "mass", defaultSI: 10, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "a", symbolLatex: "a", name: "Przyspieszenie", unitFamily: "acceleration", defaultSI: 3, minSI: 0.05, maxSI: 100, stepSI: 0.1 },
    ],
    forms: {
      F: {
        latex: "F = m \\cdot a",
        compute: ({ m, a }) => m * a,
      },
      m: {
        latex: "m = \\frac{F}{a}",
        compute: ({ F, a }) => (Math.abs(a) < 1e-12 ? null : F / a),
      },
      a: {
        latex: "a = \\frac{F}{m}",
        compute: ({ F, m }) => (Math.abs(m) < 1e-12 ? null : F / m),
      },
    },
  },
  {
    id: "dyn-weight",
    name: "Siła ciężkości",
    domainId: "dynamics",
    subdomain: "Zasady dynamiki",
    condition: "Przybliżenie jednorodnego pola grawitacyjnego blisko powierzchni planety.",
    defaultTarget: "Q",
    coOccursWith: ["dyn-friction", "eng-potential-grav", "flu-buoyancy", "kin-free-fall"],
    variables: [
      { id: "Q", symbolLatex: "Q", name: "Ciężar ciała", unitFamily: "force", defaultSI: 98.07, minSI: 0.1, maxSI: 5000, stepSI: 1 },
      { id: "m", symbolLatex: "m", name: "Masa ciała", unitFamily: "mass", defaultSI: 10, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "g", symbolLatex: "g", name: "Natężenie pola / przyspieszenie", unitFamily: "acceleration", defaultSI: G_EARTH, minSI: 0.5, maxSI: 30, stepSI: 0.1 },
    ],
    forms: {
      Q: {
        latex: "Q = m g",
        compute: ({ m, g }) => m * g,
      },
      m: {
        latex: "m = \\frac{Q}{g}",
        compute: ({ Q, g }) => (Math.abs(g) < 1e-12 ? null : Q / g),
      },
      g: {
        latex: "g = \\frac{Q}{m}",
        compute: ({ Q, m }) => (Math.abs(m) < 1e-12 ? null : Q / m),
      },
    },
  },
  {
    id: "dyn-friction",
    name: "Siła tarcia kinetycznego",
    domainId: "dynamics",
    subdomain: "Zasady dynamiki",
    condition: "Tarcie suche poślizgowe; N to siła reakcji normalnej podłoża (nie zawsze równa mg).",
    defaultTarget: "T",
    coOccursWith: ["dyn-newton2", "dyn-weight", "eng-work"],
    variables: [
      { id: "T", symbolLatex: "T", name: "Siła tarcia", unitFamily: "force", defaultSI: 25, minSI: 0, maxSI: 2000, stepSI: 0.5 },
      { id: "mu", symbolLatex: "\\mu", name: "Współczynnik tarcia", unitFamily: "none", defaultSI: 0.25, minSI: 0.01, maxSI: 1.5, stepSI: 0.01 },
      { id: "N", symbolLatex: "N", name: "Siła nacisku / reakcji", unitFamily: "force", defaultSI: 100, minSI: 1, maxSI: 5000, stepSI: 1 },
    ],
    forms: {
      T: {
        latex: "T = \\mu N",
        compute: ({ mu, N }) => mu * N,
      },
      mu: {
        latex: "\\mu = \\frac{T}{N}",
        compute: ({ T, N }) => (Math.abs(N) < 1e-12 ? null : T / N),
      },
      N: {
        latex: "N = \\frac{T}{\\mu}",
        compute: ({ T, mu }) => (Math.abs(mu) < 1e-12 ? null : T / mu),
      },
    },
  },
  {
    id: "dyn-hooke",
    name: "Prawo Hooke’a dla sprężyny",
    domainId: "dynamics",
    subdomain: "Sprężystość",
    condition: "Ważne wyłącznie w zakresie odkształceń sprężystych (poniżej granicy proporcjonalności).",
    defaultTarget: "F_s",
    coOccursWith: ["eng-potential-elastic", "wav-spring-period", "dyn-newton2"],
    bridgeTo: "energy",
    variables: [
      { id: "F_s", symbolLatex: "F_s", name: "Wartość siły sprężystości", unitFamily: "force", defaultSI: 40, minSI: 0, maxSI: 2000, stepSI: 1 },
      { id: "k", symbolLatex: "k", name: "Stała sprężystości", unitFamily: "springConstant", defaultSI: 200, minSI: 5, maxSI: 5000, stepSI: 5 },
      { id: "x", symbolLatex: "x", name: "Wydłużenie / ugięcie", unitFamily: "length", defaultSI: 0.2, minSI: 0.01, maxSI: 2, stepSI: 0.01 },
    ],
    forms: {
      F_s: {
        latex: "F_s = k x",
        compute: ({ k, x }) => k * x,
      },
      k: {
        latex: "k = \\frac{F_s}{x}",
        compute: ({ F_s, x }) => (Math.abs(x) < 1e-12 ? null : F_s / x),
      },
      x: {
        latex: "x = \\frac{F_s}{k}",
        compute: ({ F_s, k }) => (Math.abs(k) < 1e-12 ? null : F_s / k),
      },
    },
  },
  {
    id: "dyn-centripetal-force",
    name: "Siła dośrodkowa",
    domainId: "dynamics",
    subdomain: "Dynamika ruchu krzywoliniowego",
    condition: "Wypadkowa sił prostopadłych do toru utrzymująca ciało na okręgu o promieniu r.",
    defaultTarget: "F_d",
    coOccursWith: ["kin-centripetal-acc", "dyn-gravity", "em-lorentz"],
    bridgeTo: "kinematics",
    variables: [
      { id: "F_d", symbolLatex: "F_d", name: "Siła dośrodkowa", unitFamily: "force", defaultSI: 160, minSI: 0.1, maxSI: 5000, stepSI: 1 },
      { id: "m", symbolLatex: "m", name: "Masa ciała", unitFamily: "mass", defaultSI: 5, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "v", symbolLatex: "v", name: "Prędkość liniowa", unitFamily: "velocity", defaultSI: 8, minSI: 0.1, maxSI: 200, stepSI: 0.5 },
      { id: "r", symbolLatex: "r", name: "Promień toru", unitFamily: "length", defaultSI: 2, minSI: 0.1, maxSI: 100, stepSI: 0.1 },
    ],
    forms: {
      F_d: {
        latex: "F_d = \\frac{m v^2}{r}",
        compute: ({ m, v, r }) => (Math.abs(r) < 1e-12 ? null : (m * v * v) / r),
      },
      m: {
        latex: "m = \\frac{F_d r}{v^2}",
        compute: ({ F_d, r, v }) => (Math.abs(v) < 1e-12 ? null : (F_d * r) / (v * v)),
      },
      v: {
        latex: "v = \\sqrt{\\frac{F_d r}{m}}",
        compute: ({ F_d, r, m }) => (m <= 0 || F_d * r < 0 ? null : Math.sqrt((F_d * r) / m)),
      },
      r: {
        latex: "r = \\frac{m v^2}{F_d}",
        compute: ({ m, v, F_d }) => (Math.abs(F_d) < 1e-12 ? null : (m * v * v) / F_d),
      },
    },
  },
  {
    id: "dyn-gravity",
    name: "Prawo powszechnego ciążenia",
    domainId: "dynamics",
    subdomain: "Grawitacja",
    condition: "Ścisłe dla mas punktowych oraz jednorodnych kul o odległości środków r.",
    defaultTarget: "F_g",
    coOccursWith: ["dyn-grav-field", "dyn-orbital-vel", "em-coulomb"],
    variables: [
      { id: "F_g", symbolLatex: "F_g", name: "Siła grawitacji", unitFamily: "force", defaultSI: 1.668575e-7, minSI: 1e-12, maxSI: 1e3 },
      { id: "m1", symbolLatex: "m_1", name: "Masa pierwszego ciała", unitFamily: "mass", defaultSI: 100, minSI: 1, maxSI: 10000, stepSI: 1 },
      { id: "m2", symbolLatex: "m_2", name: "Masa drugiego ciała", unitFamily: "mass", defaultSI: 100, minSI: 1, maxSI: 10000, stepSI: 1 },
      { id: "r", symbolLatex: "r", name: "Odległość środków mas", unitFamily: "length", defaultSI: 2, minSI: 0.1, maxSI: 1000, stepSI: 0.1 },
      { id: "G", symbolLatex: "G", name: "Stała grawitacji", unitFamily: "none", defaultSI: G_CONST, minSI: G_CONST, maxSI: G_CONST, isConstant: true, constantNote: "6.674 × 10⁻¹¹ N·m²/kg²" },
    ],
    forms: {
      F_g: {
        latex: "F_g = G \\frac{m_1 m_2}{r^2}",
        compute: ({ G, m1, m2, r }) => (Math.abs(r) < 1e-12 ? null : (G * m1 * m2) / (r * r)),
      },
      m1: {
        latex: "m_1 = \\frac{F_g r^2}{G m_2}",
        compute: ({ F_g, r, G, m2 }) => (Math.abs(G * m2) < 1e-30 ? null : (F_g * r * r) / (G * m2)),
      },
      m2: {
        latex: "m_2 = \\frac{F_g r^2}{G m_1}",
        compute: ({ F_g, r, G, m1 }) => (Math.abs(G * m1) < 1e-30 ? null : (F_g * r * r) / (G * m1)),
      },
      r: {
        latex: "r = \\sqrt{\\frac{G m_1 m_2}{F_g}}",
        compute: ({ G, m1, m2, F_g }) => (F_g <= 0 || m1 * m2 < 0 ? null : Math.sqrt((G * m1 * m2) / F_g)),
      },
    },
  },
  {
    id: "dyn-grav-field",
    name: "Natężenie pola grawitacyjnego",
    domainId: "dynamics",
    subdomain: "Grawitacja",
    condition: "Na zewnątrz sferycznie symetrycznej masy M w odległości r od jej środka.",
    defaultTarget: "g",
    coOccursWith: ["dyn-gravity", "dyn-orbital-vel", "dyn-weight"],
    variables: [
      { id: "g", symbolLatex: "g", name: "Natężenie pola grawitacyjnego", unitFamily: "acceleration", defaultSI: 9.819, minSI: 0.1, maxSI: 100 },
      { id: "M", symbolLatex: "M", name: "Masa planety / źródła", unitFamily: "mass", defaultSI: 5.972e24, minSI: 1e20, maxSI: 2e30 },
      { id: "r", symbolLatex: "r", name: "Odległość od środka masy", unitFamily: "length", defaultSI: 6.371e6, minSI: 1e5, maxSI: 1e9 },
      { id: "G", symbolLatex: "G", name: "Stała grawitacji", unitFamily: "none", defaultSI: G_CONST, minSI: G_CONST, maxSI: G_CONST, isConstant: true, constantNote: "6.674 × 10⁻¹¹ N·m²/kg²" },
    ],
    forms: {
      g: {
        latex: "g = \\frac{G M}{r^2}",
        compute: ({ G, M, r }) => (Math.abs(r) < 1e-12 ? null : (G * M) / (r * r)),
      },
      M: {
        latex: "M = \\frac{g r^2}{G}",
        compute: ({ g, r, G }) => (G <= 0 ? null : (g * r * r) / G),
      },
      r: {
        latex: "r = \\sqrt{\\frac{G M}{g}}",
        compute: ({ G, M, g }) => (g <= 0 || M < 0 ? null : Math.sqrt((G * M) / g)),
      },
    },
  },
  {
    id: "dyn-orbital-vel",
    name: "Pierwsza prędkość kosmiczna",
    domainId: "dynamics",
    subdomain: "Grawitacja",
    condition: "Orbita kołowa o promieniu r wokół ciała centralnego o masie M (m ≪ M).",
    defaultTarget: "v_I",
    coOccursWith: ["dyn-gravity", "dyn-centripetal-force", "kin-circ-vel"],
    variables: [
      { id: "v_I", symbolLatex: "v_I", name: "Prędkość orbitalna", unitFamily: "velocity", defaultSI: 7909, minSI: 100, maxSI: 50000 },
      { id: "M", symbolLatex: "M", name: "Masa ciała centralnego", unitFamily: "mass", defaultSI: 5.972e24, minSI: 1e20, maxSI: 2e30 },
      { id: "r", symbolLatex: "r", name: "Promień orbity", unitFamily: "length", defaultSI: 6.371e6, minSI: 1e5, maxSI: 1e9 },
      { id: "G", symbolLatex: "G", name: "Stała grawitacji", unitFamily: "none", defaultSI: G_CONST, minSI: G_CONST, maxSI: G_CONST, isConstant: true, constantNote: "6.674 × 10⁻¹¹" },
    ],
    forms: {
      v_I: {
        latex: "v_I = \\sqrt{\\frac{G M}{r}}",
        compute: ({ G, M, r }) => (r <= 0 || M < 0 ? null : Math.sqrt((G * M) / r)),
      },
      M: {
        latex: "M = \\frac{v_I^2 r}{G}",
        compute: ({ v_I, r, G }) => (G <= 0 ? null : (v_I * v_I * r) / G),
      },
      r: {
        latex: "r = \\frac{G M}{v_I^2}",
        compute: ({ G, M, v_I }) => (Math.abs(v_I) < 1e-12 ? null : (G * M) / (v_I * v_I)),
      },
    },
  },
  {
    id: "dyn-momentum",
    name: "Pęd ciała",
    domainId: "dynamics",
    subdomain: "Pęd i zasada zachowania pędu",
    condition: "Mechanika nierelatywistyczna (v ≪ c); w układzie izolowanym całkowity pęd jest zachowany.",
    defaultTarget: "p",
    coOccursWith: ["dyn-impulse", "eng-kinetic-momentum", "eng-kinetic"],
    bridgeTo: "energy",
    variables: [
      { id: "p", symbolLatex: "p", name: "Pęd ciała", unitFamily: "momentum", defaultSI: 60, minSI: 0, maxSI: 5000, stepSI: 1 },
      { id: "m", symbolLatex: "m", name: "Masa ciała", unitFamily: "mass", defaultSI: 5, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "v", symbolLatex: "v", name: "Prędkość", unitFamily: "velocity", defaultSI: 12, minSI: 0, maxSI: 200, stepSI: 0.5 },
    ],
    forms: {
      p: {
        latex: "p = m v",
        compute: ({ m, v }) => m * v,
      },
      m: {
        latex: "m = \\frac{p}{v}",
        compute: ({ p, v }) => (Math.abs(v) < 1e-12 ? null : p / v),
      },
      v: {
        latex: "v = \\frac{p}{m}",
        compute: ({ p, m }) => (Math.abs(m) < 1e-12 ? null : p / m),
      },
    },
  },
  {
    id: "dyn-impulse",
    name: "Popęd siły",
    domainId: "dynamics",
    subdomain: "Pęd i zasada zachowania pędu",
    condition: "Siła F uśredniona lub stała w czasie Δt; równy przyrostowi pędu ciała (J = Δp).",
    defaultTarget: "J",
    coOccursWith: ["dyn-momentum", "dyn-newton2", "kin-accel-vel"],
    variables: [
      { id: "J", symbolLatex: "J", name: "Popęd siły (Δp)", unitFamily: "momentum", defaultSI: 45, minSI: 0, maxSI: 5000, stepSI: 1 },
      { id: "F", symbolLatex: "F", name: "Średnia siła", unitFamily: "force", defaultSI: 15, minSI: 0, maxSI: 2000, stepSI: 1 },
      { id: "dt", symbolLatex: "\\Delta t", name: "Czas działania siły", unitFamily: "time", defaultSI: 3, minSI: 0.05, maxSI: 60, stepSI: 0.1 },
    ],
    forms: {
      J: {
        latex: "J = F \\Delta t",
        compute: ({ F, dt }) => F * dt,
      },
      F: {
        latex: "F = \\frac{J}{\\Delta t}",
        compute: ({ J, dt }) => (Math.abs(dt) < 1e-12 ? null : J / dt),
      },
      dt: {
        latex: "\\Delta t = \\frac{J}{F}",
        compute: ({ J, F }) => (Math.abs(F) < 1e-12 ? null : J / F),
      },
    },
  },

  // ==========================================
  // PRACA, ENERGIA I MOC (8)
  // ==========================================
  {
    id: "eng-work",
    name: "Praca mechaniczna stałej siły",
    domainId: "energy",
    subdomain: "Praca",
    condition: "Stała siła F działająca na prostoliniowym przemieszczeniu s pod kątem α.",
    defaultTarget: "W",
    coOccursWith: ["eng-kinetic", "eng-power-work", "dyn-newton2", "rig-rot-work"],
    bridgeTo: "dynamics",
    variables: [
      { id: "W", symbolLatex: "W", name: "Praca mechaniczna", unitFamily: "energy", defaultSI: 173.2, minSI: -10000, maxSI: 10000, stepSI: 5 },
      { id: "F", symbolLatex: "F", name: "Wartość siły", unitFamily: "force", defaultSI: 20, minSI: 0.5, maxSI: 2000, stepSI: 1 },
      { id: "s", symbolLatex: "s", name: "Przemieszczenie", unitFamily: "length", defaultSI: 10, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "alpha", symbolLatex: "\\alpha", name: "Kąt między F i s", unitFamily: "angle", defaultSI: Math.PI / 6, minSI: 0, maxSI: Math.PI / 2 - 0.05, stepSI: 0.05 },
    ],
    forms: {
      W: {
        latex: "W = F s \\cos\\alpha",
        compute: ({ F, s, alpha }) => F * s * Math.cos(alpha),
      },
      F: {
        latex: "F = \\frac{W}{s \\cos\\alpha}",
        compute: ({ W, s, alpha }) => {
          const denom = s * Math.cos(alpha);
          return Math.abs(denom) < 1e-12 ? null : W / denom;
        },
      },
      s: {
        latex: "s = \\frac{W}{F \\cos\\alpha}",
        compute: ({ W, F, alpha }) => {
          const denom = F * Math.cos(alpha);
          return Math.abs(denom) < 1e-12 ? null : W / denom;
        },
      },
      alpha: {
        latex: "\\alpha = \\arccos\\!\\left(\\frac{W}{F s}\\right)",
        compute: ({ W, F, s }) => {
          const denom = F * s;
          if (Math.abs(denom) < 1e-12) return null;
          const ratio = W / denom;
          if (ratio < -1 || ratio > 1) return null;
          return Math.acos(ratio);
        },
      },
    },
  },
  {
    id: "eng-kinetic",
    name: "Energia kinetyczna ruchu postępowego",
    domainId: "energy",
    subdomain: "Energia mechaniczna",
    condition: "Ruch postępowy (bez obrotu) w zakresie prędkości nierelatywistycznych v ≪ c.",
    defaultTarget: "E_k",
    coOccursWith: ["eng-potential-grav", "eng-work", "kin-no-time", "rig-kinetic-rot"],
    bridgeTo: "kinematics",
    variables: [
      { id: "E_k", symbolLatex: "E_k", name: "Energia kinetyczna", unitFamily: "energy", defaultSI: 200, minSI: 0, maxSI: 50000, stepSI: 5 },
      { id: "m", symbolLatex: "m", name: "Masa ciała", unitFamily: "mass", defaultSI: 4, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "v", symbolLatex: "v", name: "Prędkość ciała", unitFamily: "velocity", defaultSI: 10, minSI: 0, maxSI: 200, stepSI: 0.5 },
    ],
    forms: {
      E_k: {
        latex: "E_k = \\frac{1}{2} m v^2",
        compute: ({ m, v }) => 0.5 * m * v * v,
      },
      m: {
        latex: "m = \\frac{2 E_k}{v^2}",
        compute: ({ E_k, v }) => (Math.abs(v) < 1e-12 ? null : (2 * E_k) / (v * v)),
      },
      v: {
        latex: "v = \\sqrt{\\frac{2 E_k}{m}}",
        compute: ({ E_k, m }) => (m <= 0 || E_k < 0 ? null : Math.sqrt((2 * E_k) / m)),
      },
    },
  },
  {
    id: "eng-potential-grav",
    name: "Energia potencjalna grawitacji",
    domainId: "energy",
    subdomain: "Energia mechaniczna",
    condition: "Jednorodne pole grawitacyjne (h ≪ R_Ziemi) względem wybranego poziomu odniesienia h = 0.",
    defaultTarget: "E_p",
    coOccursWith: ["eng-kinetic", "kin-free-fall", "dyn-weight", "flu-hydrostatic"],
    variables: [
      { id: "E_p", symbolLatex: "E_p", name: "Energia potencjalna", unitFamily: "energy", defaultSI: 980.665, minSI: 0, maxSI: 50000, stepSI: 5 },
      { id: "m", symbolLatex: "m", name: "Masa ciała", unitFamily: "mass", defaultSI: 10, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "h", symbolLatex: "h", name: "Wysokość", unitFamily: "length", defaultSI: 10, minSI: 0, maxSI: 500, stepSI: 0.5 },
      { id: "g", symbolLatex: "g", name: "Przyspieszenie ziemskie", unitFamily: "acceleration", defaultSI: G_EARTH, minSI: 1, maxSI: 25, isConstant: true, constantNote: "9.81 m/s²" },
    ],
    forms: {
      E_p: {
        latex: "E_p = m g h",
        compute: ({ m, g, h }) => m * g * h,
      },
      m: {
        latex: "m = \\frac{E_p}{g h}",
        compute: ({ E_p, g, h }) => (Math.abs(g * h) < 1e-12 ? null : E_p / (g * h)),
      },
      h: {
        latex: "h = \\frac{E_p}{m g}",
        compute: ({ E_p, m, g }) => (Math.abs(m * g) < 1e-12 ? null : E_p / (m * g)),
      },
    },
  },
  {
    id: "eng-potential-elastic",
    name: "Energia potencjalna sprężystości",
    domainId: "energy",
    subdomain: "Energia mechaniczna",
    condition: "Idealna sprężyna liniowa (prawo Hooke’a) odkształcona o x od położenia równowagi.",
    defaultTarget: "E_{ps}",
    coOccursWith: ["dyn-hooke", "eng-kinetic", "wav-spring-period"],
    bridgeTo: "dynamics",
    variables: [
      { id: "E_{ps}", symbolLatex: "E_{ps}", name: "Energia sprężystości", unitFamily: "energy", defaultSI: 4, minSI: 0, maxSI: 5000, stepSI: 0.5 },
      { id: "k", symbolLatex: "k", name: "Stała sprężystości", unitFamily: "springConstant", defaultSI: 200, minSI: 5, maxSI: 5000, stepSI: 5 },
      { id: "x", symbolLatex: "x", name: "Odkształcenie", unitFamily: "length", defaultSI: 0.2, minSI: 0, maxSI: 2, stepSI: 0.01 },
    ],
    forms: {
      "E_{ps}": {
        latex: "E_{ps} = \\frac{1}{2} k x^2",
        compute: ({ k, x }) => 0.5 * k * x * x,
      },
      k: {
        latex: "k = \\frac{2 E_{ps}}{x^2}",
        compute: ({ "E_{ps}": E, x }) => (Math.abs(x) < 1e-12 ? null : (2 * E) / (x * x)),
      },
      x: {
        latex: "x = \\sqrt{\\frac{2 E_{ps}}{k}}",
        compute: ({ "E_{ps}": E, k }) => (k <= 0 || E < 0 ? null : Math.sqrt((2 * E) / k)),
      },
    },
  },
  {
    id: "eng-power-work",
    name: "Moc średnia z pracy",
    domainId: "energy",
    subdomain: "Moc i sprawność",
    condition: "Moc średnia w przedziale czasu t; przy stałym tempie pracy równa mocy chwilowej.",
    defaultTarget: "P",
    coOccursWith: ["eng-work", "eng-power-vel", "eng-efficiency", "rig-rot-power"],
    variables: [
      { id: "P", symbolLatex: "P", name: "Moc urządzenia", unitFamily: "power", defaultSI: 250, minSI: 1, maxSI: 100000, stepSI: 5 },
      { id: "W", symbolLatex: "W", name: "Wykonana praca", unitFamily: "energy", defaultSI: 2500, minSI: 1, maxSI: 1000000, stepSI: 10 },
      { id: "t", symbolLatex: "t", name: "Czas pracy", unitFamily: "time", defaultSI: 10, minSI: 0.1, maxSI: 3600, stepSI: 0.5 },
    ],
    forms: {
      P: {
        latex: "P = \\frac{W}{t}",
        compute: ({ W, t }) => (Math.abs(t) < 1e-12 ? null : W / t),
      },
      W: {
        latex: "W = P t",
        compute: ({ P, t }) => P * t,
      },
      t: {
        latex: "t = \\frac{W}{P}",
        compute: ({ W, P }) => (Math.abs(P) < 1e-12 ? null : W / P),
      },
    },
  },
  {
    id: "eng-power-vel",
    name: "Moc chwilowa w ruchu postępowym",
    domainId: "energy",
    subdomain: "Moc i sprawność",
    condition: "Siła F skierowana równolegle do wektora prędkości chwilowej v.",
    defaultTarget: "P",
    coOccursWith: ["eng-power-work", "rig-rot-power", "flu-drag", "kin-uniform"],
    variables: [
      { id: "P", symbolLatex: "P", name: "Moc chwilowa", unitFamily: "power", defaultSI: 600, minSI: 1, maxSI: 100000, stepSI: 5 },
      { id: "F", symbolLatex: "F", name: "Siła napędowa", unitFamily: "force", defaultSI: 30, minSI: 0.5, maxSI: 5000, stepSI: 1 },
      { id: "v", symbolLatex: "v", name: "Prędkość chwilowa", unitFamily: "velocity", defaultSI: 20, minSI: 0.1, maxSI: 200, stepSI: 0.5 },
    ],
    forms: {
      P: {
        latex: "P = F v",
        compute: ({ F, v }) => F * v,
      },
      F: {
        latex: "F = \\frac{P}{v}",
        compute: ({ P, v }) => (Math.abs(v) < 1e-12 ? null : P / v),
      },
      v: {
        latex: "v = \\frac{P}{F}",
        compute: ({ P, F }) => (Math.abs(F) < 1e-12 ? null : P / F),
      },
    },
  },
  {
    id: "eng-efficiency",
    name: "Sprawność procesu lub maszyny",
    domainId: "energy",
    subdomain: "Moc i sprawność",
    condition: "Bezwymiarowa liczba z przedziału (0, 1]; często wyrażana w procentach (×100%).",
    defaultTarget: "eta",
    coOccursWith: ["eng-power-work", "thm-carnot", "eng-work"],
    bridgeTo: "thermodynamics",
    variables: [
      { id: "eta", symbolLatex: "\\eta", name: "Sprawność", unitFamily: "none", defaultSI: 0.8, minSI: 0.01, maxSI: 1, stepSI: 0.01 },
      { id: "W_u", symbolLatex: "W_u", name: "Praca / energia użyteczna", unitFamily: "energy", defaultSI: 800, minSI: 1, maxSI: 100000, stepSI: 10 },
      { id: "W_c", symbolLatex: "W_c", name: "Praca / energia całkowita", unitFamily: "energy", defaultSI: 1000, minSI: 1, maxSI: 100000, stepSI: 10 },
    ],
    forms: {
      eta: {
        latex: "\\eta = \\frac{W_u}{W_c}",
        compute: ({ W_u, W_c }) => (Math.abs(W_c) < 1e-12 ? null : W_u / W_c),
      },
      W_u: {
        latex: "W_u = \\eta W_c",
        compute: ({ eta, W_c }) => eta * W_c,
      },
      W_c: {
        latex: "W_c = \\frac{W_u}{\\eta}",
        compute: ({ W_u, eta }) => (Math.abs(eta) < 1e-12 ? null : W_u / eta),
      },
    },
  },
  {
    id: "eng-kinetic-momentum",
    name: "Energia kinetyczna przez pęd",
    domainId: "energy",
    subdomain: "Energia mechaniczna",
    condition: "Przydatne przy zderzeniach i rozpadach, gdy zachowany jest pęd układu.",
    defaultTarget: "E_k",
    coOccursWith: ["dyn-momentum", "eng-kinetic", "opt-photon"],
    bridgeTo: "dynamics",
    variables: [
      { id: "E_k", symbolLatex: "E_k", name: "Energia kinetyczna", unitFamily: "energy", defaultSI: 100, minSI: 0, maxSI: 50000, stepSI: 2 },
      { id: "p", symbolLatex: "p", name: "Pęd ciała", unitFamily: "momentum", defaultSI: 20, minSI: 0, maxSI: 2000, stepSI: 1 },
      { id: "m", symbolLatex: "m", name: "Masa ciała", unitFamily: "mass", defaultSI: 2, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
    ],
    forms: {
      E_k: {
        latex: "E_k = \\frac{p^2}{2 m}",
        compute: ({ p, m }) => (Math.abs(m) < 1e-12 ? null : (p * p) / (2 * m)),
      },
      p: {
        latex: "p = \\sqrt{2 m E_k}",
        compute: ({ m, E_k }) => (m * E_k < 0 ? null : Math.sqrt(2 * m * E_k)),
      },
      m: {
        latex: "m = \\frac{p^2}{2 E_k}",
        compute: ({ p, E_k }) => (Math.abs(E_k) < 1e-12 ? null : (p * p) / (2 * E_k)),
      },
    },
  },

  // ==========================================
  // BRYŁA SZTYWNA (9)
  // ==========================================
  {
    id: "rig-torque",
    name: "Moment siły",
    domainId: "rigid-body",
    subdomain: "Statyka i dynamika obrotu",
    condition: "Kąt α mierzony między ramieniem r (od osi obrotu) a wektorem siły F.",
    defaultTarget: "M",
    coOccursWith: ["rig-newton2-rot", "rig-rot-work", "rig-rot-power"],
    variables: [
      { id: "M", symbolLatex: "M", name: "Moment siły", unitFamily: "torque", defaultSI: 25, minSI: 0, maxSI: 5000, stepSI: 1 },
      { id: "r", symbolLatex: "r", name: "Ramię działania", unitFamily: "length", defaultSI: 0.5, minSI: 0.05, maxSI: 10, stepSI: 0.05 },
      { id: "F", symbolLatex: "F", name: "Siła", unitFamily: "force", defaultSI: 50, minSI: 1, maxSI: 5000, stepSI: 1 },
      { id: "alpha", symbolLatex: "\\alpha", name: "Kąt między r i F", unitFamily: "angle", defaultSI: Math.PI / 2, minSI: 0.05, maxSI: Math.PI / 2, stepSI: 0.05 },
    ],
    forms: {
      M: {
        latex: "M = r F \\sin\\alpha",
        compute: ({ r, F, alpha }) => r * F * Math.sin(alpha),
      },
      r: {
        latex: "r = \\frac{M}{F \\sin\\alpha}",
        compute: ({ M, F, alpha }) => {
          const d = F * Math.sin(alpha);
          return Math.abs(d) < 1e-12 ? null : M / d;
        },
      },
      F: {
        latex: "F = \\frac{M}{r \\sin\\alpha}",
        compute: ({ M, r, alpha }) => {
          const d = r * Math.sin(alpha);
          return Math.abs(d) < 1e-12 ? null : M / d;
        },
      },
      alpha: {
        latex: "\\alpha = \\arcsin\\!\\left(\\frac{M}{r F}\\right)",
        compute: ({ M, r, F }) => {
          const d = r * F;
          if (Math.abs(d) < 1e-12) return null;
          const ratio = M / d;
          if (ratio < -1 || ratio > 1) return null;
          return Math.asin(ratio);
        },
      },
    },
  },
  {
    id: "rig-newton2-rot",
    name: "II zasada dynamiki dla obrotu",
    domainId: "rigid-body",
    subdomain: "Statyka i dynamika obrotu",
    condition: "Bryła sztywna obracająca się wokół ustalonej osi głównej o momencie bezwładności I.",
    defaultTarget: "M",
    coOccursWith: ["rig-torque", "rig-inertia-disk", "rig-ang-momentum", "dyn-newton2"],
    variables: [
      { id: "M", symbolLatex: "M", name: "Wypadkowy moment sił", unitFamily: "torque", defaultSI: 12, minSI: 0.1, maxSI: 5000, stepSI: 0.5 },
      { id: "I", symbolLatex: "I", name: "Moment bezwładności", unitFamily: "momentOfInertia", defaultSI: 3, minSI: 0.05, maxSI: 500, stepSI: 0.1 },
      { id: "eps", symbolLatex: "\\varepsilon", name: "Przyspieszenie kątowe", unitFamily: "angularAcceleration", defaultSI: 4, minSI: 0.1, maxSI: 100, stepSI: 0.2 },
    ],
    forms: {
      M: {
        latex: "M = I \\varepsilon",
        compute: ({ I, eps }) => I * eps,
      },
      I: {
        latex: "I = \\frac{M}{\\varepsilon}",
        compute: ({ M, eps }) => (Math.abs(eps) < 1e-12 ? null : M / eps),
      },
      eps: {
        latex: "\\varepsilon = \\frac{M}{I}",
        compute: ({ M, I }) => (Math.abs(I) < 1e-12 ? null : M / I),
      },
    },
  },
  {
    id: "rig-kinetic-rot",
    name: "Energia kinetyczna ruchu obrotowego",
    domainId: "rigid-body",
    subdomain: "Energia obrotu",
    condition: "Obrót wokół osi o momencie bezwładności I; przy toczeniu dodać ½mv².",
    defaultTarget: "E_{ko}",
    coOccursWith: ["eng-kinetic", "rig-inertia-disk", "rig-inertia-sphere", "kin-circ-vel"],
    bridgeTo: "energy",
    variables: [
      { id: "E_{ko}", symbolLatex: "E_{ko}", name: "Energia kinetyczna obrotu", unitFamily: "energy", defaultSI: 24, minSI: 0, maxSI: 50000, stepSI: 1 },
      { id: "I", symbolLatex: "I", name: "Moment bezwładności", unitFamily: "momentOfInertia", defaultSI: 3, minSI: 0.05, maxSI: 500, stepSI: 0.1 },
      { id: "omega", symbolLatex: "\\omega", name: "Prędkość kątowa", unitFamily: "angularVelocity", defaultSI: 4, minSI: 0, maxSI: 100, stepSI: 0.2 },
    ],
    forms: {
      "E_{ko}": {
        latex: "E_{ko} = \\frac{1}{2} I \\omega^2",
        compute: ({ I, omega }) => 0.5 * I * omega * omega,
      },
      I: {
        latex: "I = \\frac{2 E_{ko}}{\\omega^2}",
        compute: ({ "E_{ko}": E, omega }) => (Math.abs(omega) < 1e-12 ? null : (2 * E) / (omega * omega)),
      },
      omega: {
        latex: "\\omega = \\sqrt{\\frac{2 E_{ko}}{I}}",
        compute: ({ "E_{ko}": E, I }) => (I <= 0 || E < 0 ? null : Math.sqrt((2 * E) / I)),
      },
    },
  },
  {
    id: "rig-ang-momentum",
    name: "Kręt (moment pędu)",
    domainId: "rigid-body",
    subdomain: "Zachowanie krętu",
    condition: "Przy zerowym wypadkowym momencie sił zewnętrznych (M = 0) kręt L jest zachowany.",
    defaultTarget: "L",
    coOccursWith: ["rig-newton2-rot", "rig-kinetic-rot", "rig-inertia-disk"],
    variables: [
      { id: "L", symbolLatex: "L", name: "Moment pędu (kręt)", unitFamily: "angularMomentum", defaultSI: 12, minSI: 0, maxSI: 5000, stepSI: 0.5 },
      { id: "I", symbolLatex: "I", name: "Moment bezwładności", unitFamily: "momentOfInertia", defaultSI: 3, minSI: 0.05, maxSI: 500, stepSI: 0.1 },
      { id: "omega", symbolLatex: "\\omega", name: "Prędkość kątowa", unitFamily: "angularVelocity", defaultSI: 4, minSI: 0, maxSI: 100, stepSI: 0.2 },
    ],
    forms: {
      L: {
        latex: "L = I \\omega",
        compute: ({ I, omega }) => I * omega,
      },
      I: {
        latex: "I = \\frac{L}{\\omega}",
        compute: ({ L, omega }) => (Math.abs(omega) < 1e-12 ? null : L / omega),
      },
      omega: {
        latex: "\\omega = \\frac{L}{I}",
        compute: ({ L, I }) => (Math.abs(I) < 1e-12 ? null : L / I),
      },
    },
  },
  {
    id: "rig-steiner",
    name: "Twierdzenie Steinera",
    domainId: "rigid-body",
    subdomain: "Moment bezwładności",
    condition: "Oś obrotu równoległa do osi przechodzącej przez środek masy, przesunięta o odległość d.",
    defaultTarget: "I",
    coOccursWith: ["rig-inertia-disk", "rig-inertia-sphere", "rig-newton2-rot"],
    variables: [
      { id: "I", symbolLatex: "I", name: "Moment bezwładności (nowa oś)", unitFamily: "momentOfInertia", defaultSI: 10, minSI: 0.05, maxSI: 1000, stepSI: 0.1 },
      { id: "I_0", symbolLatex: "I_0", name: "Moment względem środka masy", unitFamily: "momentOfInertia", defaultSI: 2, minSI: 0.01, maxSI: 500, stepSI: 0.1 },
      { id: "m", symbolLatex: "m", name: "Masa bryły", unitFamily: "mass", defaultSI: 2, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "d", symbolLatex: "d", name: "Odległość między osiami", unitFamily: "length", defaultSI: 2, minSI: 0, maxSI: 20, stepSI: 0.1 },
    ],
    forms: {
      I: {
        latex: "I = I_0 + m d^2",
        compute: ({ I_0, m, d }) => I_0 + m * d * d,
      },
      I_0: {
        latex: "I_0 = I - m d^2",
        compute: ({ I, m, d }) => I - m * d * d,
      },
      m: {
        latex: "m = \\frac{I - I_0}{d^2}",
        compute: ({ I, I_0, d }) => (Math.abs(d) < 1e-12 ? null : (I - I_0) / (d * d)),
      },
      d: {
        latex: "d = \\sqrt{\\frac{I - I_0}{m}}",
        compute: ({ I, I_0, m }) => (m <= 0 || I - I_0 < 0 ? null : Math.sqrt((I - I_0) / m)),
      },
    },
  },
  {
    id: "rig-inertia-disk",
    name: "Moment bezwładności walca / dysku",
    domainId: "rigid-body",
    subdomain: "Moment bezwładności",
    condition: "Jednorodny walec lub dysk o masie m i promieniu r obracający się wokół osi symetrii.",
    defaultTarget: "I",
    coOccursWith: ["rig-steiner", "rig-newton2-rot", "rig-kinetic-rot"],
    variables: [
      { id: "I", symbolLatex: "I", name: "Moment bezwładności", unitFamily: "momentOfInertia", defaultSI: 1.5, minSI: 0.01, maxSI: 500, stepSI: 0.05 },
      { id: "m", symbolLatex: "m", name: "Masa walca / dysku", unitFamily: "mass", defaultSI: 12, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "r", symbolLatex: "r", name: "Promień", unitFamily: "length", defaultSI: 0.5, minSI: 0.05, maxSI: 20, stepSI: 0.05 },
    ],
    forms: {
      I: {
        latex: "I = \\frac{1}{2} m r^2",
        compute: ({ m, r }) => 0.5 * m * r * r,
      },
      m: {
        latex: "m = \\frac{2 I}{r^2}",
        compute: ({ I, r }) => (Math.abs(r) < 1e-12 ? null : (2 * I) / (r * r)),
      },
      r: {
        latex: "r = \\sqrt{\\frac{2 I}{m}}",
        compute: ({ I, m }) => (m <= 0 || I < 0 ? null : Math.sqrt((2 * I) / m)),
      },
    },
  },
  {
    id: "rig-inertia-sphere",
    name: "Moment bezwładności pełnej kuli",
    domainId: "rigid-body",
    subdomain: "Moment bezwładności",
    condition: "Jednorodna pełna kula obracająca się wokół osi przechodzącej przez środek.",
    defaultTarget: "I",
    coOccursWith: ["rig-inertia-disk", "rig-steiner", "rig-kinetic-rot"],
    variables: [
      { id: "I", symbolLatex: "I", name: "Moment bezwładności", unitFamily: "momentOfInertia", defaultSI: 1, minSI: 0.01, maxSI: 500, stepSI: 0.05 },
      { id: "m", symbolLatex: "m", name: "Masa kuli", unitFamily: "mass", defaultSI: 10, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "r", symbolLatex: "r", name: "Promień kuli", unitFamily: "length", defaultSI: 0.5, minSI: 0.05, maxSI: 20, stepSI: 0.05 },
    ],
    forms: {
      I: {
        latex: "I = \\frac{2}{5} m r^2",
        compute: ({ m, r }) => 0.4 * m * r * r,
      },
      m: {
        latex: "m = \\frac{5 I}{2 r^2}",
        compute: ({ I, r }) => (Math.abs(r) < 1e-12 ? null : (2.5 * I) / (r * r)),
      },
      r: {
        latex: "r = \\sqrt{\\frac{5 I}{2 m}}",
        compute: ({ I, m }) => (m <= 0 || I < 0 ? null : Math.sqrt((2.5 * I) / m)),
      },
    },
  },
  {
    id: "rig-rot-work",
    name: "Praca w ruchu obrotowym",
    domainId: "rigid-body",
    subdomain: "Praca i moc obrotu",
    condition: "Stały moment siły M działający przy obrocie o kąt Δφ wyrażony w radianach.",
    defaultTarget: "W",
    coOccursWith: ["rig-torque", "rig-kinetic-rot", "eng-work"],
    bridgeTo: "energy",
    variables: [
      { id: "W", symbolLatex: "W", name: "Praca obrotu", unitFamily: "energy", defaultSI: 150, minSI: 0, maxSI: 50000, stepSI: 5 },
      { id: "M", symbolLatex: "M", name: "Moment siły", unitFamily: "torque", defaultSI: 25, minSI: 0.1, maxSI: 5000, stepSI: 1 },
      { id: "dphi", symbolLatex: "\\Delta\\varphi", name: "Kąt obrotu", unitFamily: "angle", defaultSI: 6, minSI: 0.1, maxSI: 100, stepSI: 0.2 },
    ],
    forms: {
      W: {
        latex: "W = M \\Delta\\varphi",
        compute: ({ M, dphi }) => M * dphi,
      },
      M: {
        latex: "M = \\frac{W}{\\Delta\\varphi}",
        compute: ({ W, dphi }) => (Math.abs(dphi) < 1e-12 ? null : W / dphi),
      },
      dphi: {
        latex: "\\Delta\\varphi = \\frac{W}{M}",
        compute: ({ W, M }) => (Math.abs(M) < 1e-12 ? null : W / M),
      },
    },
  },
  {
    id: "rig-rot-power",
    name: "Moc w ruchu obrotowym",
    domainId: "rigid-body",
    subdomain: "Praca i moc obrotu",
    condition: "Chwilowy moment obrotowy M na wale obracającym się z prędkością kątową ω.",
    defaultTarget: "P",
    coOccursWith: ["rig-torque", "eng-power-vel", "kin-circ-vel"],
    bridgeTo: "energy",
    variables: [
      { id: "P", symbolLatex: "P", name: "Moc mechaniczna", unitFamily: "power", defaultSI: 500, minSI: 1, maxSI: 500000, stepSI: 10 },
      { id: "M", symbolLatex: "M", name: "Moment obrotowy", unitFamily: "torque", defaultSI: 25, minSI: 0.1, maxSI: 5000, stepSI: 1 },
      { id: "omega", symbolLatex: "\\omega", name: "Prędkość kątowa", unitFamily: "angularVelocity", defaultSI: 20, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
    ],
    forms: {
      P: {
        latex: "P = M \\omega",
        compute: ({ M, omega }) => M * omega,
      },
      M: {
        latex: "M = \\frac{P}{\\omega}",
        compute: ({ P, omega }) => (Math.abs(omega) < 1e-12 ? null : P / omega),
      },
      omega: {
        latex: "\\omega = \\frac{P}{M}",
        compute: ({ P, M }) => (Math.abs(M) < 1e-12 ? null : P / M),
      },
    },
  },
];
