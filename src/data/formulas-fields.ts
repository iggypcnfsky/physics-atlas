import type { FormulaDefinition } from "@/types/physics";

const G_EARTH = 9.80665;
const R_GAS = 8.31446;
const K_BOLTZMANN = 1.380649e-23;
const H_PLANCK = 6.62607e-34;
const K_COULOMB = 8.98755e9;
const I0_SOUND = 1e-12;

export const FIELDS_FORMULAS: FormulaDefinition[] = [
  // ==========================================
  // MECHANIKA PŁYNÓW (10)
  // ==========================================
  {
    id: "flu-density",
    name: "Gęstość substancji",
    domainId: "fluids",
    subdomain: "Własności płynów",
    condition: "Średnia gęstość jednorodnego ośrodka o masie m i objętości V.",
    defaultTarget: "rho",
    coOccursWith: ["flu-hydrostatic", "flu-buoyancy", "flu-bernoulli"],
    variables: [
      { id: "rho", symbolLatex: "\\rho", name: "Gęstość płynu / ciała", unitFamily: "density", defaultSI: 1000, minSI: 0.1, maxSI: 25000, stepSI: 10 },
      { id: "m", symbolLatex: "m", name: "Masa próbki", unitFamily: "mass", defaultSI: 2, minSI: 0.01, maxSI: 5000, stepSI: 0.1 },
      { id: "V", symbolLatex: "V", name: "Objętość", unitFamily: "volume", defaultSI: 0.002, minSI: 0.0001, maxSI: 10, stepSI: 0.0005 },
    ],
    forms: {
      rho: {
        latex: "\\rho = \\frac{m}{V}",
        compute: ({ m, V }) => (Math.abs(V) < 1e-12 ? null : m / V),
      },
      m: {
        latex: "m = \\rho V",
        compute: ({ rho, V }) => rho * V,
      },
      V: {
        latex: "V = \\frac{m}{\\rho}",
        compute: ({ m, rho }) => (Math.abs(rho) < 1e-12 ? null : m / rho),
      },
    },
  },
  {
    id: "flu-pressure",
    name: "Definicja ciśnienia",
    domainId: "fluids",
    subdomain: "Hydrostatyka",
    condition: "Siła F działająca prostopadle i równomiernie na powierzchnię S.",
    defaultTarget: "p",
    coOccursWith: ["flu-pascal", "flu-hydrostatic", "thm-ideal-gas", "thm-isobaric-work"],
    bridgeTo: "thermodynamics",
    variables: [
      { id: "p", symbolLatex: "p", name: "Ciśnienie", unitFamily: "pressure", defaultSI: 50000, minSI: 10, maxSI: 10000000, stepSI: 100 },
      { id: "F", symbolLatex: "F", name: "Siła parcia", unitFamily: "force", defaultSI: 1000, minSI: 1, maxSI: 100000, stepSI: 10 },
      { id: "S", symbolLatex: "S", name: "Pole powierzchni", unitFamily: "area", defaultSI: 0.02, minSI: 0.0001, maxSI: 10, stepSI: 0.001 },
    ],
    forms: {
      p: {
        latex: "p = \\frac{F}{S}",
        compute: ({ F, S }) => (Math.abs(S) < 1e-12 ? null : F / S),
      },
      F: {
        latex: "F = p S",
        compute: ({ p, S }) => p * S,
      },
      S: {
        latex: "S = \\frac{F}{p}",
        compute: ({ F, p }) => (Math.abs(p) < 1e-12 ? null : F / p),
      },
    },
  },
  {
    id: "flu-hydrostatic",
    name: "Ciśnienie hydrostatyczne",
    domainId: "fluids",
    subdomain: "Hydrostatyka",
    condition: "Płyn nieściśliwy w spoczynku (ρ = const); do ciśnienia całkowitego dodać p_atm.",
    defaultTarget: "p_h",
    coOccursWith: ["flu-density", "flu-pressure", "flu-buoyancy", "flu-bernoulli"],
    variables: [
      { id: "p_h", symbolLatex: "p_h", name: "Ciśnienie hydrostatyczne", unitFamily: "pressure", defaultSI: 49033.25, minSI: 10, maxSI: 10000000, stepSI: 100 },
      { id: "rho", symbolLatex: "\\rho", name: "Gęstość cieczy", unitFamily: "density", defaultSI: 1000, minSI: 500, maxSI: 15000, stepSI: 10 },
      { id: "h", symbolLatex: "h", name: "Głębokość zanurzenia", unitFamily: "length", defaultSI: 5, minSI: 0.05, maxSI: 1000, stepSI: 0.1 },
      { id: "g", symbolLatex: "g", name: "Przyspieszenie ziemskie", unitFamily: "acceleration", defaultSI: G_EARTH, minSI: 1, maxSI: 25, isConstant: true, constantNote: "9.81 m/s²" },
    ],
    forms: {
      p_h: {
        latex: "p_h = \\rho g h",
        compute: ({ rho, g, h }) => rho * g * h,
      },
      rho: {
        latex: "\\rho = \\frac{p_h}{g h}",
        compute: ({ p_h, g, h }) => (Math.abs(g * h) < 1e-12 ? null : p_h / (g * h)),
      },
      h: {
        latex: "h = \\frac{p_h}{\\rho g}",
        compute: ({ p_h, rho, g }) => (Math.abs(rho * g) < 1e-12 ? null : p_h / (rho * g)),
      },
    },
  },
  {
    id: "flu-pascal",
    name: "Przekładnia prasy hydraulicznej",
    domainId: "fluids",
    subdomain: "Hydrostatyka",
    condition: "Prawo Pascala przy tłokach na tym samym poziomie i płynie nieściśliwym.",
    defaultTarget: "F_2",
    coOccursWith: ["flu-pressure", "flu-hydrostatic"],
    variables: [
      { id: "F_2", symbolLatex: "F_2", name: "Siła na dużym tłoku", unitFamily: "force", defaultSI: 2000, minSI: 1, maxSI: 100000, stepSI: 10 },
      { id: "F_1", symbolLatex: "F_1", name: "Siła na małym tłoku", unitFamily: "force", defaultSI: 100, minSI: 1, maxSI: 10000, stepSI: 5 },
      { id: "S_1", symbolLatex: "S_1", name: "Powierzchnia małego tłoka", unitFamily: "area", defaultSI: 0.01, minSI: 0.0005, maxSI: 1, stepSI: 0.001 },
      { id: "S_2", symbolLatex: "S_2", name: "Powierzchnia dużego tłoka", unitFamily: "area", defaultSI: 0.2, minSI: 0.001, maxSI: 5, stepSI: 0.01 },
    ],
    forms: {
      F_2: {
        latex: "F_2 = F_1 \\frac{S_2}{S_1}",
        compute: ({ F_1, S_2, S_1 }) => (Math.abs(S_1) < 1e-12 ? null : F_1 * (S_2 / S_1)),
      },
      F_1: {
        latex: "F_1 = F_2 \\frac{S_1}{S_2}",
        compute: ({ F_2, S_1, S_2 }) => (Math.abs(S_2) < 1e-12 ? null : F_2 * (S_1 / S_2)),
      },
      S_2: {
        latex: "S_2 = S_1 \\frac{F_2}{F_1}",
        compute: ({ S_1, F_2, F_1 }) => (Math.abs(F_1) < 1e-12 ? null : S_1 * (F_2 / F_1)),
      },
      S_1: {
        latex: "S_1 = S_2 \\frac{F_1}{F_2}",
        compute: ({ S_2, F_1, F_2 }) => (Math.abs(F_2) < 1e-12 ? null : S_2 * (F_1 / F_2)),
      },
    },
  },
  {
    id: "flu-buoyancy",
    name: "Siła wyporu Archimedesa",
    domainId: "fluids",
    subdomain: "Hydrostatyka",
    condition: "V oznacza wyłącznie zanurzoną część objętości ciała w płynie o gęstości ρ.",
    defaultTarget: "F_w",
    coOccursWith: ["flu-density", "flu-hydrostatic", "dyn-weight"],
    bridgeTo: "dynamics",
    variables: [
      { id: "F_w", symbolLatex: "F_w", name: "Siła wyporu", unitFamily: "force", defaultSI: 490.33, minSI: 0.1, maxSI: 100000, stepSI: 5 },
      { id: "rho", symbolLatex: "\\rho", name: "Gęstość płynu", unitFamily: "density", defaultSI: 1000, minSI: 1, maxSI: 15000, stepSI: 10 },
      { id: "V", symbolLatex: "V", name: "Objętość zanurzona", unitFamily: "volume", defaultSI: 0.05, minSI: 0.0001, maxSI: 100, stepSI: 0.005 },
      { id: "g", symbolLatex: "g", name: "Przyspieszenie ziemskie", unitFamily: "acceleration", defaultSI: G_EARTH, minSI: 1, maxSI: 25, isConstant: true, constantNote: "9.81 m/s²" },
    ],
    forms: {
      F_w: {
        latex: "F_w = \\rho g V",
        compute: ({ rho, g, V }) => rho * g * V,
      },
      rho: {
        latex: "\\rho = \\frac{F_w}{g V}",
        compute: ({ F_w, g, V }) => (Math.abs(g * V) < 1e-12 ? null : F_w / (g * V)),
      },
      V: {
        latex: "V = \\frac{F_w}{\\rho g}",
        compute: ({ F_w, rho, g }) => (Math.abs(rho * g) < 1e-12 ? null : F_w / (rho * g)),
      },
    },
  },
  {
    id: "flu-continuity",
    name: "Równanie ciągłości strugi",
    domainId: "fluids",
    subdomain: "Hydrodynamika",
    condition: "Przepływ ustalony płynu nieściśliwego (ρ = const) w przewodzie bez odpływów.",
    defaultTarget: "v_2",
    coOccursWith: ["flu-bernoulli", "flu-dynamic-press", "flu-reynolds"],
    variables: [
      { id: "v_2", symbolLatex: "v_2", name: "Prędkość w przekroju 2", unitFamily: "velocity", defaultSI: 8, minSI: 0.05, maxSI: 100, stepSI: 0.2 },
      { id: "v_1", symbolLatex: "v_1", name: "Prędkość w przekroju 1", unitFamily: "velocity", defaultSI: 2, minSI: 0.05, maxSI: 100, stepSI: 0.2 },
      { id: "S_1", symbolLatex: "S_1", name: "Pole przekroju 1", unitFamily: "area", defaultSI: 0.04, minSI: 0.0005, maxSI: 5, stepSI: 0.002 },
      { id: "S_2", symbolLatex: "S_2", name: "Pole przekroju 2", unitFamily: "area", defaultSI: 0.01, minSI: 0.0005, maxSI: 5, stepSI: 0.001 },
    ],
    forms: {
      v_2: {
        latex: "v_2 = v_1 \\frac{S_1}{S_2}",
        compute: ({ v_1, S_1, S_2 }) => (Math.abs(S_2) < 1e-12 ? null : v_1 * (S_1 / S_2)),
      },
      v_1: {
        latex: "v_1 = v_2 \\frac{S_2}{S_1}",
        compute: ({ v_2, S_2, S_1 }) => (Math.abs(S_1) < 1e-12 ? null : v_2 * (S_2 / S_1)),
      },
      S_1: {
        latex: "S_1 = S_2 \\frac{v_2}{v_1}",
        compute: ({ S_2, v_2, v_1 }) => (Math.abs(v_1) < 1e-12 ? null : S_2 * (v_2 / v_1)),
      },
      S_2: {
        latex: "S_2 = S_1 \\frac{v_1}{v_2}",
        compute: ({ S_1, v_1, v_2 }) => (Math.abs(v_2) < 1e-12 ? null : S_1 * (v_1 / v_2)),
      },
    },
  },
  {
    id: "flu-dynamic-press",
    name: "Ciśnienie dynamiczne",
    domainId: "fluids",
    subdomain: "Hydrodynamika",
    condition: "Składnik kinetyczny w rurce Pitota i równaniu Bernoulliego przy przepływie nieściśliwym.",
    defaultTarget: "p_d",
    coOccursWith: ["flu-bernoulli", "flu-drag", "eng-kinetic"],
    variables: [
      { id: "p_d", symbolLatex: "p_d", name: "Ciśnienie dynamiczne", unitFamily: "pressure", defaultSI: 8000, minSI: 0, maxSI: 500000, stepSI: 50 },
      { id: "rho", symbolLatex: "\\rho", name: "Gęstość płynu", unitFamily: "density", defaultSI: 1000, minSI: 0.5, maxSI: 15000, stepSI: 10 },
      { id: "v", symbolLatex: "v", name: "Prędkość przepływu", unitFamily: "velocity", defaultSI: 4, minSI: 0, maxSI: 200, stepSI: 0.2 },
    ],
    forms: {
      p_d: {
        latex: "p_d = \\frac{1}{2} \\rho v^2",
        compute: ({ rho, v }) => 0.5 * rho * v * v,
      },
      rho: {
        latex: "\\rho = \\frac{2 p_d}{v^2}",
        compute: ({ p_d, v }) => (Math.abs(v) < 1e-12 ? null : (2 * p_d) / (v * v)),
      },
      v: {
        latex: "v = \\sqrt{\\frac{2 p_d}{\\rho}}",
        compute: ({ p_d, rho }) => (rho <= 0 || p_d < 0 ? null : Math.sqrt((2 * p_d) / rho)),
      },
    },
  },
  {
    id: "flu-bernoulli",
    name: "Równanie Bernoulliego",
    domainId: "fluids",
    subdomain: "Hydrodynamika",
    condition: "Płyn idealny (bez lepkości), nieściśliwy, przepływ ustalony wzdłuż linii prądu.",
    defaultTarget: "p_0",
    coOccursWith: ["flu-continuity", "flu-dynamic-press", "flu-hydrostatic", "eng-kinetic"],
    bridgeTo: "energy",
    variables: [
      { id: "p_0", symbolLatex: "p_0", name: "Ciśnienie całkowite", unitFamily: "pressure", defaultSI: 128938.3, minSI: 1000, maxSI: 1000000, stepSI: 200 },
      { id: "p", symbolLatex: "p", name: "Ciśnienie statyczne", unitFamily: "pressure", defaultSI: 101325, minSI: 0, maxSI: 500000, stepSI: 200 },
      { id: "rho", symbolLatex: "\\rho", name: "Gęstość płynu", unitFamily: "density", defaultSI: 1000, minSI: 1, maxSI: 15000, stepSI: 10 },
      { id: "v", symbolLatex: "v", name: "Prędkość płynu", unitFamily: "velocity", defaultSI: 4, minSI: 0, maxSI: 100, stepSI: 0.2 },
      { id: "h", symbolLatex: "h", name: "Wysokość niwelacyjna", unitFamily: "length", defaultSI: 2, minSI: 0, maxSI: 100, stepSI: 0.2 },
      { id: "g", symbolLatex: "g", name: "Przyspieszenie ziemskie", unitFamily: "acceleration", defaultSI: G_EARTH, minSI: 1, maxSI: 25, isConstant: true, constantNote: "9.81 m/s²" },
    ],
    forms: {
      p_0: {
        latex: "p_0 = p + \\frac{1}{2}\\rho v^2 + \\rho g h",
        compute: ({ p, rho, v, g, h }) => p + 0.5 * rho * v * v + rho * g * h,
      },
      p: {
        latex: "p = p_0 - \\frac{1}{2}\\rho v^2 - \\rho g h",
        compute: ({ p_0, rho, v, g, h }) => p_0 - 0.5 * rho * v * v - rho * g * h,
      },
      rho: {
        latex: "\\rho = \\frac{p_0 - p}{\\frac{1}{2}v^2 + g h}",
        compute: ({ p_0, p, v, g, h }) => {
          const d = 0.5 * v * v + g * h;
          return Math.abs(d) < 1e-12 ? null : (p_0 - p) / d;
        },
      },
      v: {
        latex: "v = \\sqrt{\\frac{2(p_0 - p)}{\\rho} - 2 g h}",
        compute: ({ p_0, p, rho, g, h }) => {
          if (rho <= 0) return null;
          const inside = (2 * (p_0 - p)) / rho - 2 * g * h;
          return inside < 0 ? null : Math.sqrt(inside);
        },
      },
      h: {
        latex: "h = \\frac{p_0 - p - \\frac{1}{2}\\rho v^2}{\\rho g}",
        compute: ({ p_0, p, rho, v, g }) =>
          Math.abs(rho * g) < 1e-12 ? null : (p_0 - p - 0.5 * rho * v * v) / (rho * g),
      },
    },
  },
  {
    id: "flu-reynolds",
    name: "Liczba Reynoldsa",
    domainId: "fluids",
    subdomain: "Przepływy lepkie",
    condition: "Kryterium przejścia laminarno-burzliwego (w rurze Re < 2300 oznacza przepływ laminarny).",
    defaultTarget: "Re",
    coOccursWith: ["flu-continuity", "flu-drag"],
    variables: [
      { id: "Re", symbolLatex: "Re", name: "Liczba Reynoldsa", unitFamily: "none", defaultSI: 50000, minSI: 1, maxSI: 1e7, stepSI: 500 },
      { id: "rho", symbolLatex: "\\rho", name: "Gęstość płynu", unitFamily: "density", defaultSI: 1000, minSI: 0.5, maxSI: 15000, stepSI: 10 },
      { id: "v", symbolLatex: "v", name: "Prędkość przepływu", unitFamily: "velocity", defaultSI: 1, minSI: 0.01, maxSI: 100, stepSI: 0.1 },
      { id: "D", symbolLatex: "D", name: "Wymiar charakterystyczny", unitFamily: "length", defaultSI: 0.05, minSI: 0.001, maxSI: 10, stepSI: 0.005 },
      { id: "mu", symbolLatex: "\\mu", name: "Lepkość dynamiczna", unitFamily: "viscosity", defaultSI: 0.001, minSI: 1e-5, maxSI: 10, stepSI: 0.0005 },
    ],
    forms: {
      Re: {
        latex: "Re = \\frac{\\rho v D}{\\mu}",
        compute: ({ rho, v, D, mu }) => (Math.abs(mu) < 1e-12 ? null : (rho * v * D) / mu),
      },
      rho: {
        latex: "\\rho = \\frac{Re \\cdot \\mu}{v D}",
        compute: ({ Re, mu, v, D }) => (Math.abs(v * D) < 1e-12 ? null : (Re * mu) / (v * D)),
      },
      v: {
        latex: "v = \\frac{Re \\cdot \\mu}{\\rho D}",
        compute: ({ Re, mu, rho, D }) => (Math.abs(rho * D) < 1e-12 ? null : (Re * mu) / (rho * D)),
      },
      D: {
        latex: "D = \\frac{Re \\cdot \\mu}{\\rho v}",
        compute: ({ Re, mu, rho, v }) => (Math.abs(rho * v) < 1e-12 ? null : (Re * mu) / (rho * v)),
      },
      mu: {
        latex: "\\mu = \\frac{\\rho v D}{Re}",
        compute: ({ rho, v, D, Re }) => (Math.abs(Re) < 1e-12 ? null : (rho * v * D) / Re),
      },
    },
  },
  {
    id: "flu-drag",
    name: "Siła oporu aerodynamicznego",
    domainId: "fluids",
    subdomain: "Przepływy lepkie",
    condition: "Duże liczby Reynoldsa (opór kwadratowy); S to pole przekroju czołowego ciała.",
    defaultTarget: "F_D",
    coOccursWith: ["flu-dynamic-press", "eng-power-vel", "dyn-newton2"],
    variables: [
      { id: "F_D", symbolLatex: "F_D", name: "Siła oporu", unitFamily: "force", defaultSI: 120, minSI: 0, maxSI: 50000, stepSI: 5 },
      { id: "C_D", symbolLatex: "C_D", name: "Współczynnik oporu", unitFamily: "none", defaultSI: 0.3, minSI: 0.04, maxSI: 2.2, stepSI: 0.02 },
      { id: "rho", symbolLatex: "\\rho", name: "Gęstość ośrodka", unitFamily: "density", defaultSI: 1.225, minSI: 0.1, maxSI: 2000, stepSI: 0.1 },
      { id: "S", symbolLatex: "S", name: "Powierzchnia czołowa", unitFamily: "area", defaultSI: 2, minSI: 0.01, maxSI: 100, stepSI: 0.1 },
      { id: "v", symbolLatex: "v", name: "Prędkość względem płynu", unitFamily: "velocity", defaultSI: 18.08, minSI: 0.5, maxSI: 300, stepSI: 0.5 },
    ],
    forms: {
      F_D: {
        latex: "F_D = \\frac{1}{2} C_D \\rho S v^2",
        compute: ({ C_D, rho, S, v }) => 0.5 * C_D * rho * S * v * v,
      },
      C_D: {
        latex: "C_D = \\frac{2 F_D}{\\rho S v^2}",
        compute: ({ F_D, rho, S, v }) => {
          const d = rho * S * v * v;
          return Math.abs(d) < 1e-12 ? null : (2 * F_D) / d;
        },
      },
      rho: {
        latex: "\\rho = \\frac{2 F_D}{C_D S v^2}",
        compute: ({ F_D, C_D, S, v }) => {
          const d = C_D * S * v * v;
          return Math.abs(d) < 1e-12 ? null : (2 * F_D) / d;
        },
      },
      S: {
        latex: "S = \\frac{2 F_D}{C_D \\rho v^2}",
        compute: ({ F_D, C_D, rho, v }) => {
          const d = C_D * rho * v * v;
          return Math.abs(d) < 1e-12 ? null : (2 * F_D) / d;
        },
      },
      v: {
        latex: "v = \\sqrt{\\frac{2 F_D}{C_D \\rho S}}",
        compute: ({ F_D, C_D, rho, S }) => {
          const d = C_D * rho * S;
          return d <= 0 || F_D < 0 ? null : Math.sqrt((2 * F_D) / d);
        },
      },
    },
  },

  // ==========================================
  // TERMODYNAMIKA (9)
  // ==========================================
  {
    id: "thm-ideal-gas",
    name: "Równanie stanu gazu doskonałego",
    domainId: "thermodynamics",
    subdomain: "Gazy doskonałe",
    condition: "Model gazu doskonałego (niskie ciśnienie, brak oddziaływań międzycząsteczkowych).",
    defaultTarget: "p",
    coOccursWith: ["thm-isobaric-work", "thm-first-law", "thm-kinetic-temp", "flu-pressure"],
    bridgeTo: "fluids",
    variables: [
      { id: "p", symbolLatex: "p", name: "Ciśnienie gazu", unitFamily: "pressure", defaultSI: 101325, minSI: 1000, maxSI: 1e7, stepSI: 500 },
      { id: "V", symbolLatex: "V", name: "Objętość gazu", unitFamily: "volume", defaultSI: 0.0244, minSI: 0.001, maxSI: 10, stepSI: 0.001 },
      { id: "n", symbolLatex: "n", name: "Liczba moli", unitFamily: "amountOfSubstance", defaultSI: 1, minSI: 0.05, maxSI: 100, stepSI: 0.1 },
      { id: "T", symbolLatex: "T", name: "Temperatura bezwzględna", unitFamily: "temperature", defaultSI: 298.15, minSI: 50, maxSI: 2000, stepSI: 1 },
      { id: "R", symbolLatex: "R", name: "Stała gazowa", unitFamily: "none", defaultSI: R_GAS, minSI: R_GAS, maxSI: R_GAS, isConstant: true, constantNote: "8.314 J/(mol·K)" },
    ],
    forms: {
      p: {
        latex: "p = \\frac{n R T}{V}",
        compute: ({ n, R, T, V }) => (Math.abs(V) < 1e-12 ? null : (n * R * T) / V),
      },
      V: {
        latex: "V = \\frac{n R T}{p}",
        compute: ({ n, R, T, p }) => (Math.abs(p) < 1e-12 ? null : (n * R * T) / p),
      },
      n: {
        latex: "n = \\frac{p V}{R T}",
        compute: ({ p, V, R, T }) => (Math.abs(R * T) < 1e-12 ? null : (p * V) / (R * T)),
      },
      T: {
        latex: "T = \\frac{p V}{n R}",
        compute: ({ p, V, n, R }) => (Math.abs(n * R) < 1e-12 ? null : (p * V) / (n * R)),
      },
    },
  },
  {
    id: "thm-specific-heat",
    name: "Ciepło właściwe (bilans cieplny)",
    domainId: "thermodynamics",
    subdomain: "Kalorymetria",
    condition: "Stosować bez przemian fazowych w zakresie, gdzie ciepło właściwe c jest stałe.",
    defaultTarget: "Q",
    coOccursWith: ["thm-phase-heat", "thm-first-law", "eng-power-work", "em-power-i2r"],
    variables: [
      { id: "Q", symbolLatex: "Q", name: "Wymienione ciepło", unitFamily: "energy", defaultSI: 41860, minSI: 10, maxSI: 1e7, stepSI: 100 },
      { id: "m", symbolLatex: "m", name: "Masa substancji", unitFamily: "mass", defaultSI: 1, minSI: 0.05, maxSI: 500, stepSI: 0.1 },
      { id: "c", symbolLatex: "c", name: "Ciepło właściwe", unitFamily: "specificHeat", defaultSI: 4186, minSI: 100, maxSI: 10000, stepSI: 50 },
      { id: "dT", symbolLatex: "\\Delta T", name: "Przyrost temperatury", unitFamily: "none", defaultSI: 10, minSI: 0.5, maxSI: 500, stepSI: 0.5 },
    ],
    forms: {
      Q: {
        latex: "Q = m c \\Delta T",
        compute: ({ m, c, dT }) => m * c * dT,
      },
      m: {
        latex: "m = \\frac{Q}{c \\Delta T}",
        compute: ({ Q, c, dT }) => (Math.abs(c * dT) < 1e-12 ? null : Q / (c * dT)),
      },
      c: {
        latex: "c = \\frac{Q}{m \\Delta T}",
        compute: ({ Q, m, dT }) => (Math.abs(m * dT) < 1e-12 ? null : Q / (m * dT)),
      },
      dT: {
        latex: "\\Delta T = \\frac{Q}{m c}",
        compute: ({ Q, m, c }) => (Math.abs(m * c) < 1e-12 ? null : Q / (m * c)),
      },
    },
  },
  {
    id: "thm-phase-heat",
    name: "Ciepło przemiany fazowej",
    domainId: "thermodynamics",
    subdomain: "Kalorymetria",
    condition: "Topnienie lub parowanie w stałej temperaturze przemiany (T = const).",
    defaultTarget: "Q",
    coOccursWith: ["thm-specific-heat", "thm-entropy"],
    variables: [
      { id: "Q", symbolLatex: "Q", name: "Ciepło przemiany", unitFamily: "energy", defaultSI: 334000, minSI: 100, maxSI: 1e8, stepSI: 500 },
      { id: "m", symbolLatex: "m", name: "Masa substancji", unitFamily: "mass", defaultSI: 1, minSI: 0.01, maxSI: 500, stepSI: 0.1 },
      { id: "L", symbolLatex: "L", name: "Ciepło topnienia / parowania", unitFamily: "latentHeat", defaultSI: 334000, minSI: 1000, maxSI: 3e6, stepSI: 1000 },
    ],
    forms: {
      Q: {
        latex: "Q = m L",
        compute: ({ m, L }) => m * L,
      },
      m: {
        latex: "m = \\frac{Q}{L}",
        compute: ({ Q, L }) => (Math.abs(L) < 1e-12 ? null : Q / L),
      },
      L: {
        latex: "L = \\frac{Q}{m}",
        compute: ({ Q, m }) => (Math.abs(m) < 1e-12 ? null : Q / m),
      },
    },
  },
  {
    id: "thm-first-law",
    name: "Pierwsza zasada termodynamiki",
    domainId: "thermodynamics",
    subdomain: "Zasady termodynamiki",
    condition: "Konwencja: W > 0 oznacza pracę wykonaną NAD układem, Q > 0 to ciepło pobrane.",
    defaultTarget: "dU",
    coOccursWith: ["thm-isobaric-work", "thm-specific-heat", "thm-ideal-gas"],
    variables: [
      { id: "dU", symbolLatex: "\\Delta U", name: "Zmiana energii wewnętrznej", unitFamily: "energy", defaultSI: 1500, minSI: -50000, maxSI: 50000, stepSI: 50 },
      { id: "Q", symbolLatex: "Q", name: "Ciepło dostarczone", unitFamily: "energy", defaultSI: 2000, minSI: -50000, maxSI: 50000, stepSI: 50 },
      { id: "W", symbolLatex: "W", name: "Praca nad układem", unitFamily: "energy", defaultSI: -500, minSI: -50000, maxSI: 50000, stepSI: 50 },
    ],
    forms: {
      dU: {
        latex: "\\Delta U = Q + W",
        compute: ({ Q, W }) => Q + W,
      },
      Q: {
        latex: "Q = \\Delta U - W",
        compute: ({ dU, W }) => dU - W,
      },
      W: {
        latex: "W = \\Delta U - Q",
        compute: ({ dU, Q }) => dU - Q,
      },
    },
  },
  {
    id: "thm-isobaric-work",
    name: "Praca w przemianie izobarycznej",
    domainId: "thermodynamics",
    subdomain: "Zasady termodynamiki",
    condition: "Przemiana quasi-statyczna przy stałym ciśnieniu zewnętrznym (p = const).",
    defaultTarget: "W",
    coOccursWith: ["thm-ideal-gas", "thm-first-law", "flu-pressure"],
    variables: [
      { id: "W", symbolLatex: "W", name: "Praca objętościowa gazu", unitFamily: "energy", defaultSI: 2000, minSI: -100000, maxSI: 100000, stepSI: 50 },
      { id: "p", symbolLatex: "p", name: "Ciśnienie gazu", unitFamily: "pressure", defaultSI: 100000, minSI: 1000, maxSI: 1e7, stepSI: 500 },
      { id: "dV", symbolLatex: "\\Delta V", name: "Zmiana objętości", unitFamily: "volume", defaultSI: 0.02, minSI: -2, maxSI: 2, stepSI: 0.002 },
    ],
    forms: {
      W: {
        latex: "W = p \\Delta V",
        compute: ({ p, dV }) => p * dV,
      },
      p: {
        latex: "p = \\frac{W}{\\Delta V}",
        compute: ({ W, dV }) => (Math.abs(dV) < 1e-12 ? null : W / dV),
      },
      dV: {
        latex: "\\Delta V = \\frac{W}{p}",
        compute: ({ W, p }) => (Math.abs(p) < 1e-12 ? null : W / p),
      },
    },
  },
  {
    id: "thm-kinetic-temp",
    name: "Średnia energia cząsteczki gazu",
    domainId: "thermodynamics",
    subdomain: "Teoria kinetyczno-molekularna",
    condition: "Gaz jednoatomowy (3 stopnie swobody); T musi być w skali Kelwina.",
    defaultTarget: "E_{sr}",
    coOccursWith: ["thm-ideal-gas", "eng-kinetic"],
    variables: [
      { id: "E_{sr}", symbolLatex: "E_{\\text{śr}}", name: "Średnia energia translacji", unitFamily: "energy", defaultSI: 6.213e-21, minSI: 1e-22, maxSI: 1e-18 },
      { id: "T", symbolLatex: "T", name: "Temperatura bezwzględna", unitFamily: "temperature", defaultSI: 300, minSI: 10, maxSI: 5000, stepSI: 5 },
      { id: "k_B", symbolLatex: "k_B", name: "Stała Boltzmanna", unitFamily: "none", defaultSI: K_BOLTZMANN, minSI: K_BOLTZMANN, maxSI: K_BOLTZMANN, isConstant: true, constantNote: "1.381 × 10⁻²³ J/K" },
    ],
    forms: {
      "E_{sr}": {
        latex: "E_{\\text{śr}} = \\frac{3}{2} k_B T",
        compute: ({ k_B, T }) => 1.5 * k_B * T,
      },
      T: {
        latex: "T = \\frac{2 E_{\\text{śr}}}{3 k_B}",
        compute: ({ "E_{sr}": E, k_B }) => (k_B <= 0 ? null : (2 * E) / (3 * k_B)),
      },
    },
  },
  {
    id: "thm-carnot",
    name: "Maksymalna sprawność cyklu Carnota",
    domainId: "thermodynamics",
    subdomain: "Silniki cieplne",
    condition: "Idealny odwracalny silnik pracujący między temperaturami T₁ > T₂ (obowiązkowo w kelwinach).",
    defaultTarget: "eta_C",
    coOccursWith: ["eng-efficiency", "thm-entropy", "thm-first-law"],
    bridgeTo: "energy",
    variables: [
      { id: "eta_C", symbolLatex: "\\eta_C", name: "Sprawność Carnota", unitFamily: "none", defaultSI: 0.5, minSI: 0.01, maxSI: 0.99 },
      { id: "T_1", symbolLatex: "T_1", name: "Temperatura grzejnika", unitFamily: "temperature", defaultSI: 600, minSI: 200, maxSI: 3000, stepSI: 10 },
      { id: "T_2", symbolLatex: "T_2", name: "Temperatura chłodnicy", unitFamily: "temperature", defaultSI: 300, minSI: 50, maxSI: 1000, stepSI: 10 },
    ],
    forms: {
      eta_C: {
        latex: "\\eta_C = 1 - \\frac{T_2}{T_1}",
        compute: ({ T_1, T_2 }) => (Math.abs(T_1) < 1e-12 ? null : 1 - T_2 / T_1),
      },
      T_2: {
        latex: "T_2 = T_1 (1 - \\eta_C)",
        compute: ({ T_1, eta_C }) => T_1 * (1 - eta_C),
      },
      T_1: {
        latex: "T_1 = \\frac{T_2}{1 - \\eta_C}",
        compute: ({ T_2, eta_C }) => (Math.abs(1 - eta_C) < 1e-12 ? null : T_2 / (1 - eta_C)),
      },
    },
  },
  {
    id: "thm-entropy",
    name: "Przyrost entropii w przemianie izotermicznej",
    domainId: "thermodynamics",
    subdomain: "Zasady termodynamiki",
    condition: "Odwracalna wymiana ciepła Q przy stałej temperaturze bezwzględnej T.",
    defaultTarget: "dS",
    coOccursWith: ["thm-carnot", "thm-phase-heat", "thm-first-law"],
    variables: [
      { id: "dS", symbolLatex: "\\Delta S", name: "Przyrost entropii", unitFamily: "entropy", defaultSI: 100, minSI: -10000, maxSI: 10000, stepSI: 5 },
      { id: "Q", symbolLatex: "Q", name: "Wymienione ciepło", unitFamily: "energy", defaultSI: 30000, minSI: -1000000, maxSI: 1000000, stepSI: 500 },
      { id: "T", symbolLatex: "T", name: "Temperatura bezwzględna", unitFamily: "temperature", defaultSI: 300, minSI: 10, maxSI: 3000, stepSI: 5 },
    ],
    forms: {
      dS: {
        latex: "\\Delta S = \\frac{Q}{T}",
        compute: ({ Q, T }) => (Math.abs(T) < 1e-12 ? null : Q / T),
      },
      Q: {
        latex: "Q = T \\Delta S",
        compute: ({ T, dS }) => T * dS,
      },
      T: {
        latex: "T = \\frac{Q}{\\Delta S}",
        compute: ({ Q, dS }) => (Math.abs(dS) < 1e-12 ? null : Q / dS),
      },
    },
  },
  {
    id: "thm-fourier",
    name: "Prawo przewodnictwa cieplnego Fouriera",
    domainId: "thermodynamics",
    subdomain: "Wymiana ciepła",
    condition: "Ustalony jednowymiarowy przepływ ciepła przez płaską przegrodę o grubości d.",
    defaultTarget: "Phi",
    coOccursWith: ["thm-specific-heat", "eng-power-work"],
    variables: [
      { id: "Phi", symbolLatex: "\\Phi", name: "Strumień ciepła (moc)", unitFamily: "heatFlux", defaultSI: 400, minSI: 1, maxSI: 100000, stepSI: 10 },
      { id: "lambda", symbolLatex: "\\lambda", name: "Przewodność cieplna", unitFamily: "thermalConductivity", defaultSI: 0.8, minSI: 0.02, maxSI: 400, stepSI: 0.05 },
      { id: "S", symbolLatex: "S", name: "Pole powierzchni przegrody", unitFamily: "area", defaultSI: 5, minSI: 0.01, maxSI: 500, stepSI: 0.2 },
      { id: "dT", symbolLatex: "\\Delta T", name: "Różnica temperatur", unitFamily: "none", defaultSI: 20, minSI: 0.5, maxSI: 500, stepSI: 1 },
      { id: "d", symbolLatex: "d", name: "Grubość przegrody", unitFamily: "length", defaultSI: 0.2, minSI: 0.005, maxSI: 2, stepSI: 0.01 },
    ],
    forms: {
      Phi: {
        latex: "\\Phi = \\lambda S \\frac{\\Delta T}{d}",
        compute: ({ lambda, S, dT, d }) => (Math.abs(d) < 1e-12 ? null : (lambda * S * dT) / d),
      },
      lambda: {
        latex: "\\lambda = \\frac{\\Phi d}{S \\Delta T}",
        compute: ({ Phi, d, S, dT }) => (Math.abs(S * dT) < 1e-12 ? null : (Phi * d) / (S * dT)),
      },
      S: {
        latex: "S = \\frac{\\Phi d}{\\lambda \\Delta T}",
        compute: ({ Phi, d, lambda, dT }) =>
          Math.abs(lambda * dT) < 1e-12 ? null : (Phi * d) / (lambda * dT),
      },
      dT: {
        latex: "\\Delta T = \\frac{\\Phi d}{\\lambda S}",
        compute: ({ Phi, d, lambda, S }) =>
          Math.abs(lambda * S) < 1e-12 ? null : (Phi * d) / (lambda * S),
      },
      d: {
        latex: "d = \\frac{\\lambda S \\Delta T}{\\Phi}",
        compute: ({ lambda, S, dT, Phi }) =>
          Math.abs(Phi) < 1e-12 ? null : (lambda * S * dT) / Phi,
      },
    },
  },

  // ==========================================
  // DRGANIA, FALE I OPTYKA (10)
  // ==========================================
  {
    id: "wav-pendulum",
    name: "Okres wahadła matematycznego",
    domainId: "waves-optics",
    subdomain: "Drgania",
    condition: "Ważne dla małych kątów wychylenia (sin α ≈ α) i nici bez masy.",
    defaultTarget: "T",
    coOccursWith: ["wav-spring-period", "wav-omega-freq", "kin-period-omega"],
    variables: [
      { id: "T", symbolLatex: "T", name: "Okres drgań", unitFamily: "time", defaultSI: 2.006, minSI: 0.1, maxSI: 30, stepSI: 0.05 },
      { id: "l", symbolLatex: "l", name: "Długość wahadła", unitFamily: "length", defaultSI: 1, minSI: 0.05, maxSI: 50, stepSI: 0.05 },
      { id: "g", symbolLatex: "g", name: "Przyspieszenie ziemskie", unitFamily: "acceleration", defaultSI: G_EARTH, minSI: 1, maxSI: 25, isConstant: true, constantNote: "9.81 m/s²" },
    ],
    forms: {
      T: {
        latex: "T = 2\\pi \\sqrt{\\frac{l}{g}}",
        compute: ({ l, g }) => (g <= 0 || l < 0 ? null : 2 * Math.PI * Math.sqrt(l / g)),
      },
      l: {
        latex: "l = g \\left(\\frac{T}{2\\pi}\\right)^2",
        compute: ({ g, T }) => g * Math.pow(T / (2 * Math.PI), 2),
      },
    },
  },
  {
    id: "wav-spring-period",
    name: "Okres oscylatora sprężynowego",
    domainId: "waves-optics",
    subdomain: "Drgania",
    condition: "Drgania harmoniczne bez tłumienia, pomijalna masa samej sprężyny.",
    defaultTarget: "T",
    coOccursWith: ["dyn-hooke", "eng-potential-elastic", "wav-omega-freq"],
    bridgeTo: "dynamics",
    variables: [
      { id: "T", symbolLatex: "T", name: "Okres drgań", unitFamily: "time", defaultSI: 0.6283, minSI: 0.05, maxSI: 30, stepSI: 0.05 },
      { id: "m", symbolLatex: "m", name: "Masa obciążnika", unitFamily: "mass", defaultSI: 2, minSI: 0.05, maxSI: 200, stepSI: 0.1 },
      { id: "k", symbolLatex: "k", name: "Stała sprężystości", unitFamily: "springConstant", defaultSI: 200, minSI: 5, maxSI: 5000, stepSI: 5 },
    ],
    forms: {
      T: {
        latex: "T = 2\\pi \\sqrt{\\frac{m}{k}}",
        compute: ({ m, k }) => (k <= 0 || m < 0 ? null : 2 * Math.PI * Math.sqrt(m / k)),
      },
      m: {
        latex: "m = k \\left(\\frac{T}{2\\pi}\\right)^2",
        compute: ({ k, T }) => k * Math.pow(T / (2 * Math.PI), 2),
      },
      k: {
        latex: "k = m \\left(\\frac{2\\pi}{T}\\right)^2",
        compute: ({ m, T }) => (Math.abs(T) < 1e-12 ? null : m * Math.pow((2 * Math.PI) / T, 2)),
      },
    },
  },
  {
    id: "wav-speed",
    name: "Prędkość fali",
    domainId: "waves-optics",
    subdomain: "Fale",
    condition: "Związek uniwersalny dla fal mechanicznych i elektromagnetycznych w ośrodku.",
    defaultTarget: "v",
    coOccursWith: ["wav-omega-freq", "opt-photon", "opt-snell"],
    variables: [
      { id: "v", symbolLatex: "v", name: "Prędkość fazowa fali", unitFamily: "velocity", defaultSI: 340, minSI: 1, maxSI: 3e8, stepSI: 5 },
      { id: "lambda", symbolLatex: "\\lambda", name: "Długość fali", unitFamily: "length", defaultSI: 0.85, minSI: 1e-9, maxSI: 1000, stepSI: 0.05 },
      { id: "f", symbolLatex: "f", name: "Częstotliwość", unitFamily: "frequency", defaultSI: 400, minSI: 1, maxSI: 1e15, stepSI: 10 },
    ],
    forms: {
      v: {
        latex: "v = \\lambda f",
        compute: ({ lambda, f }) => lambda * f,
      },
      lambda: {
        latex: "\\lambda = \\frac{v}{f}",
        compute: ({ v, f }) => (Math.abs(f) < 1e-12 ? null : v / f),
      },
      f: {
        latex: "f = \\frac{v}{\\lambda}",
        compute: ({ v, lambda }) => (Math.abs(lambda) < 1e-12 ? null : v / lambda),
      },
    },
  },
  {
    id: "wav-omega-freq",
    name: "Częstość kołowa a częstotliwość",
    domainId: "waves-optics",
    subdomain: "Drgania",
    condition: "Związek częstości kołowej ω (rad/s) z częstotliwością f (Hz) i okresem 1/f.",
    defaultTarget: "omega",
    coOccursWith: ["kin-period-omega", "wav-shm-vmax", "wav-speed"],
    bridgeTo: "kinematics",
    variables: [
      { id: "omega", symbolLatex: "\\omega", name: "Częstość kołowa", unitFamily: "angularVelocity", defaultSI: 62.83, minSI: 0.1, maxSI: 1000, stepSI: 0.5 },
      { id: "f", symbolLatex: "f", name: "Częstotliwość", unitFamily: "frequency", defaultSI: 10, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
    ],
    forms: {
      omega: {
        latex: "\\omega = 2\\pi f",
        compute: ({ f }) => 2 * Math.PI * f,
      },
      f: {
        latex: "f = \\frac{\\omega}{2\\pi}",
        compute: ({ omega }) => omega / (2 * Math.PI),
      },
    },
  },
  {
    id: "wav-shm-vmax",
    name: "Maksymalna prędkość w ruchu harmonicznym",
    domainId: "waves-optics",
    subdomain: "Drgania",
    condition: "Występuje w położeniu równowagi podczas drgań harmonicznych o amplitudzie A.",
    defaultTarget: "v_{\\max}",
    coOccursWith: ["wav-omega-freq", "kin-circ-vel", "eng-kinetic"],
    variables: [
      { id: "v_{\\max}", symbolLatex: "v_{\\max}", name: "Prędkość maksymalna", unitFamily: "velocity", defaultSI: 3, minSI: 0.01, maxSI: 100, stepSI: 0.1 },
      { id: "omega", symbolLatex: "\\omega", name: "Częstość kołowa", unitFamily: "angularVelocity", defaultSI: 15, minSI: 0.1, maxSI: 500, stepSI: 0.5 },
      { id: "A", symbolLatex: "A", name: "Amplituda drgań", unitFamily: "length", defaultSI: 0.2, minSI: 0.005, maxSI: 5, stepSI: 0.01 },
    ],
    forms: {
      "v_{\\max}": {
        latex: "v_{\\max} = \\omega A",
        compute: ({ omega, A }) => omega * A,
      },
      omega: {
        latex: "\\omega = \\frac{v_{\\max}}{A}",
        compute: ({ "v_{\\max}": vMax, A }) => (Math.abs(A) < 1e-12 ? null : vMax / A),
      },
      A: {
        latex: "A = \\frac{v_{\\max}}{\\omega}",
        compute: ({ "v_{\\max}": vMax, omega }) => (Math.abs(omega) < 1e-12 ? null : vMax / omega),
      },
    },
  },
  {
    id: "wav-sound-level",
    name: "Poziom natężenia dźwięku",
    domainId: "waves-optics",
    subdomain: "Akustyka",
    condition: "Skala logarytmiczna względem progu słyszalności I₀ = 10⁻¹² W/m².",
    defaultTarget: "L",
    coOccursWith: ["wav-speed"],
    variables: [
      { id: "L", symbolLatex: "L", name: "Poziom natężenia dźwięku", unitFamily: "soundLevel", defaultSI: 70, minSI: 0, maxSI: 140, stepSI: 1 },
      { id: "I", symbolLatex: "I", name: "Natężenie dźwięku", unitFamily: "soundIntensity", defaultSI: 1e-5, minSI: 1e-12, maxSI: 10 },
      { id: "I_0", symbolLatex: "I_0", name: "Próg słyszalności", unitFamily: "soundIntensity", defaultSI: I0_SOUND, minSI: I0_SOUND, maxSI: I0_SOUND, isConstant: true, constantNote: "10⁻¹² W/m²" },
    ],
    forms: {
      L: {
        latex: "L = 10 \\log_{10}\\!\\left(\\frac{I}{I_0}\\right)",
        compute: ({ I, I_0 }) => (I <= 0 || I_0 <= 0 ? null : 10 * Math.log10(I / I_0)),
      },
      I: {
        latex: "I = I_0 \\cdot 10^{L/10}",
        compute: ({ I_0, L }) => I_0 * Math.pow(10, L / 10),
      },
    },
  },
  {
    id: "opt-snell",
    name: "Prawo załamania światła (Snelliusa)",
    domainId: "waves-optics",
    subdomain: "Optyka geometryczna",
    condition: "Granica dwóch jednorodnych ośrodków izotropowych; uwaga na kąt graniczny całkowitego odbicia.",
    defaultTarget: "beta",
    coOccursWith: ["wav-speed", "opt-lens"],
    variables: [
      { id: "n_1", symbolLatex: "n_1", name: "Współczynnik załamania 1", unitFamily: "none", defaultSI: 1, minSI: 1, maxSI: 3, stepSI: 0.05 },
      { id: "alpha", symbolLatex: "\\alpha", name: "Kąt padania", unitFamily: "angle", defaultSI: 0.5, minSI: 0.02, maxSI: Math.PI / 2 - 0.02, stepSI: 0.02 },
      { id: "n_2", symbolLatex: "n_2", name: "Współczynnik załamania 2", unitFamily: "none", defaultSI: 1.5, minSI: 1, maxSI: 3, stepSI: 0.05 },
      { id: "beta", symbolLatex: "\\beta", name: "Kąt załamania", unitFamily: "angle", defaultSI: 0.325, minSI: 0.02, maxSI: Math.PI / 2 - 0.02, stepSI: 0.02 },
    ],
    forms: {
      beta: {
        latex: "\\beta = \\arcsin\\!\\left(\\frac{n_1}{n_2}\\sin\\alpha\\right)",
        compute: ({ n_1, n_2, alpha }) => {
          if (Math.abs(n_2) < 1e-12) return null;
          const ratio = (n_1 / n_2) * Math.sin(alpha);
          if (ratio < -1 || ratio > 1) return null;
          return Math.asin(ratio);
        },
      },
      alpha: {
        latex: "\\alpha = \\arcsin\\!\\left(\\frac{n_2}{n_1}\\sin\\beta\\right)",
        compute: ({ n_1, n_2, beta }) => {
          if (Math.abs(n_1) < 1e-12) return null;
          const ratio = (n_2 / n_1) * Math.sin(beta);
          if (ratio < -1 || ratio > 1) return null;
          return Math.asin(ratio);
        },
      },
      n_1: {
        latex: "n_1 = n_2 \\frac{\\sin\\beta}{\\sin\\alpha}",
        compute: ({ n_2, beta, alpha }) => {
          const s = Math.sin(alpha);
          return Math.abs(s) < 1e-12 ? null : (n_2 * Math.sin(beta)) / s;
        },
      },
      n_2: {
        latex: "n_2 = n_1 \\frac{\\sin\\alpha}{\\sin\\beta}",
        compute: ({ n_1, alpha, beta }) => {
          const s = Math.sin(beta);
          return Math.abs(s) < 1e-12 ? null : (n_1 * Math.sin(alpha)) / s;
        },
      },
    },
  },
  {
    id: "opt-lens",
    name: "Równanie cienkiej soczewki",
    domainId: "waves-optics",
    subdomain: "Optyka geometryczna",
    condition: "Przybliżenie przyosiowe i cienka soczewka; f > 0 dla skupiającej, y < 0 dla obrazu pozornego.",
    defaultTarget: "f",
    coOccursWith: ["opt-magnification", "opt-snell"],
    variables: [
      { id: "f", symbolLatex: "f", name: "Ogniskowa soczewki", unitFamily: "length", defaultSI: 0.2, minSI: 0.02, maxSI: 5, stepSI: 0.02 },
      { id: "x", symbolLatex: "x", name: "Odległość przedmiotu", unitFamily: "length", defaultSI: 0.6, minSI: 0.05, maxSI: 10, stepSI: 0.05 },
      { id: "y", symbolLatex: "y", name: "Odległość obrazu", unitFamily: "length", defaultSI: 0.3, minSI: 0.05, maxSI: 10, stepSI: 0.05 },
    ],
    forms: {
      f: {
        latex: "\\frac{1}{f} = \\frac{1}{x} + \\frac{1}{y}",
        compute: ({ x, y }) => (Math.abs(x + y) < 1e-12 ? null : (x * y) / (x + y)),
      },
      x: {
        latex: "x = \\frac{f y}{y - f}",
        compute: ({ f, y }) => (Math.abs(y - f) < 1e-12 ? null : (f * y) / (y - f)),
      },
      y: {
        latex: "y = \\frac{f x}{x - f}",
        compute: ({ f, x }) => (Math.abs(x - f) < 1e-12 ? null : (f * x) / (x - f)),
      },
    },
  },
  {
    id: "opt-magnification",
    name: "Powiększenie liniowe soczewki",
    domainId: "waves-optics",
    subdomain: "Optyka geometryczna",
    condition: "Stosunek wysokości obrazu do przedmiotu równy stosunkowi ich odległości od soczewki.",
    defaultTarget: "p",
    coOccursWith: ["opt-lens"],
    variables: [
      { id: "p", symbolLatex: "p", name: "Powiększenie liniowe", unitFamily: "none", defaultSI: 0.5, minSI: 0.05, maxSI: 20, stepSI: 0.1 },
      { id: "y", symbolLatex: "y", name: "Odległość obrazu", unitFamily: "length", defaultSI: 0.3, minSI: 0.02, maxSI: 10, stepSI: 0.05 },
      { id: "x", symbolLatex: "x", name: "Odległość przedmiotu", unitFamily: "length", defaultSI: 0.6, minSI: 0.02, maxSI: 10, stepSI: 0.05 },
    ],
    forms: {
      p: {
        latex: "p = \\frac{y}{x}",
        compute: ({ y, x }) => (Math.abs(x) < 1e-12 ? null : y / x),
      },
      y: {
        latex: "y = p x",
        compute: ({ p, x }) => p * x,
      },
      x: {
        latex: "x = \\frac{y}{p}",
        compute: ({ y, p }) => (Math.abs(p) < 1e-12 ? null : y / p),
      },
    },
  },
  {
    id: "opt-photon",
    name: "Energia fotonu",
    domainId: "waves-optics",
    subdomain: "Optyka kwantowa",
    condition: "Kwant promieniowania elektromagnetycznego o częstotliwości f.",
    defaultTarget: "E",
    coOccursWith: ["wav-speed", "em-voltage-work"],
    bridgeTo: "electromagnetism",
    variables: [
      { id: "E", symbolLatex: "E", name: "Energia fotonu", unitFamily: "energy", defaultSI: 3.313e-19, minSI: 1e-22, maxSI: 1e-15 },
      { id: "f", symbolLatex: "f", name: "Częstotliwość fali", unitFamily: "frequency", defaultSI: 5e14, minSI: 1e9, maxSI: 1e19 },
      { id: "h", symbolLatex: "h", name: "Stała Plancka", unitFamily: "none", defaultSI: H_PLANCK, minSI: H_PLANCK, maxSI: H_PLANCK, isConstant: true, constantNote: "6.626 × 10⁻³⁴ J·s" },
    ],
    forms: {
      E: {
        latex: "E = h f",
        compute: ({ h, f }) => h * f,
      },
      f: {
        latex: "f = \\frac{E}{h}",
        compute: ({ E, h }) => (Math.abs(h) < 1e-45 ? null : E / h),
      },
    },
  },

  // ==========================================
  // ELEKTRYCZNOŚĆ I MAGNETYZM (12)
  // ==========================================
  {
    id: "em-coulomb",
    name: "Prawo Coulomba",
    domainId: "electromagnetism",
    subdomain: "Elektrostatyka",
    condition: "Ładunki punktowe w próżni lub powietrzu w odległości r.",
    defaultTarget: "F_e",
    coOccursWith: ["em-e-field", "dyn-gravity", "em-voltage-work"],
    variables: [
      { id: "F_e", symbolLatex: "F_e", name: "Siła elektrostatyczna", unitFamily: "force", defaultSI: 0.0898755, minSI: 1e-9, maxSI: 1000 },
      { id: "q_1", symbolLatex: "q_1", name: "Pierwszy ładunek", unitFamily: "charge", defaultSI: 1e-6, minSI: 1e-9, maxSI: 1e-2 },
      { id: "q_2", symbolLatex: "q_2", name: "Drugi ładunek", unitFamily: "charge", defaultSI: 1e-6, minSI: 1e-9, maxSI: 1e-2 },
      { id: "r", symbolLatex: "r", name: "Odległość ładunków", unitFamily: "length", defaultSI: 0.1, minSI: 0.005, maxSI: 10, stepSI: 0.01 },
      { id: "k_e", symbolLatex: "k_e", name: "Stała Coulomba", unitFamily: "none", defaultSI: K_COULOMB, minSI: K_COULOMB, maxSI: K_COULOMB, isConstant: true, constantNote: "8.988 × 10⁹ N·m²/C²" },
    ],
    forms: {
      F_e: {
        latex: "F_e = k_e \\frac{q_1 q_2}{r^2}",
        compute: ({ k_e, q_1, q_2, r }) =>
          Math.abs(r) < 1e-12 ? null : (k_e * q_1 * q_2) / (r * r),
      },
      q_1: {
        latex: "q_1 = \\frac{F_e r^2}{k_e q_2}",
        compute: ({ F_e, r, k_e, q_2 }) =>
          Math.abs(k_e * q_2) < 1e-18 ? null : (F_e * r * r) / (k_e * q_2),
      },
      q_2: {
        latex: "q_2 = \\frac{F_e r^2}{k_e q_1}",
        compute: ({ F_e, r, k_e, q_1 }) =>
          Math.abs(k_e * q_1) < 1e-18 ? null : (F_e * r * r) / (k_e * q_1),
      },
      r: {
        latex: "r = \\sqrt{\\frac{k_e q_1 q_2}{F_e}}",
        compute: ({ k_e, q_1, q_2, F_e }) =>
          F_e <= 0 || q_1 * q_2 < 0 ? null : Math.sqrt((k_e * q_1 * q_2) / F_e),
      },
    },
  },
  {
    id: "em-e-field",
    name: "Natężenie pola elektrycznego",
    domainId: "electromagnetism",
    subdomain: "Elektrostatyka",
    condition: "Definicja natężenia pola E poprzez siłę działającą na ładunek próbny q.",
    defaultTarget: "E",
    coOccursWith: ["em-coulomb", "em-voltage-work", "em-lorentz"],
    variables: [
      { id: "E", symbolLatex: "E", name: "Natężenie pola E", unitFamily: "electricField", defaultSI: 5000, minSI: 1, maxSI: 1e7, stepSI: 50 },
      { id: "F", symbolLatex: "F", name: "Siła elektryczna", unitFamily: "force", defaultSI: 0.01, minSI: 1e-6, maxSI: 1000 },
      { id: "q", symbolLatex: "q", name: "Ładunek próbny", unitFamily: "charge", defaultSI: 2e-6, minSI: 1e-9, maxSI: 1e-2 },
    ],
    forms: {
      E: {
        latex: "E = \\frac{F}{q}",
        compute: ({ F, q }) => (Math.abs(q) < 1e-18 ? null : F / q),
      },
      F: {
        latex: "F = q E",
        compute: ({ q, E }) => q * E,
      },
      q: {
        latex: "q = \\frac{F}{E}",
        compute: ({ F, E }) => (Math.abs(E) < 1e-12 ? null : F / E),
      },
    },
  },
  {
    id: "em-voltage-work",
    name: "Napięcie elektryczne a praca",
    domainId: "electromagnetism",
    subdomain: "Elektrostatyka",
    condition: "Praca sił pola przy przeniesieniu ładunku q między dwoma punktami o różnicy potencjałów U.",
    defaultTarget: "U",
    coOccursWith: ["em-e-field", "em-capacitance", "eng-kinetic", "opt-photon"],
    bridgeTo: "energy",
    variables: [
      { id: "U", symbolLatex: "U", name: "Napięcie elektryczne", unitFamily: "voltage", defaultSI: 12, minSI: 0.1, maxSI: 100000, stepSI: 0.5 },
      { id: "W", symbolLatex: "W", name: "Wykonana praca", unitFamily: "energy", defaultSI: 24, minSI: 1e-6, maxSI: 100000 },
      { id: "q", symbolLatex: "q", name: "Przeniesiony ładunek", unitFamily: "charge", defaultSI: 2, minSI: 1e-9, maxSI: 1000 },
    ],
    forms: {
      U: {
        latex: "U = \\frac{W}{q}",
        compute: ({ W, q }) => (Math.abs(q) < 1e-18 ? null : W / q),
      },
      W: {
        latex: "W = q U",
        compute: ({ q, U }) => q * U,
      },
      q: {
        latex: "q = \\frac{W}{U}",
        compute: ({ W, U }) => (Math.abs(U) < 1e-12 ? null : W / U),
      },
    },
  },
  {
    id: "em-ohm",
    name: "Prawo Ohma",
    domainId: "electromagnetism",
    subdomain: "Obwody prądu stałego",
    condition: "Element liniowy (rezystor omowy) w stałej temperaturze.",
    defaultTarget: "U",
    coOccursWith: ["em-resistance-wire", "em-power-ui", "em-power-i2r"],
    variables: [
      { id: "U", symbolLatex: "U", name: "Napięcie na oporniku", unitFamily: "voltage", defaultSI: 12, minSI: 0.1, maxSI: 1000, stepSI: 0.5 },
      { id: "I", symbolLatex: "I", name: "Natężenie prądu", unitFamily: "current", defaultSI: 2, minSI: 0.01, maxSI: 100, stepSI: 0.1 },
      { id: "R", symbolLatex: "R", name: "Opór elektryczny", unitFamily: "resistance", defaultSI: 6, minSI: 0.1, maxSI: 10000, stepSI: 0.5 },
    ],
    forms: {
      U: {
        latex: "U = I R",
        compute: ({ I, R }) => I * R,
      },
      I: {
        latex: "I = \\frac{U}{R}",
        compute: ({ U, R }) => (Math.abs(R) < 1e-12 ? null : U / R),
      },
      R: {
        latex: "R = \\frac{U}{I}",
        compute: ({ U, I }) => (Math.abs(I) < 1e-12 ? null : U / I),
      },
    },
  },
  {
    id: "em-resistance-wire",
    name: "Opór przewodnika",
    domainId: "electromagnetism",
    subdomain: "Obwody prądu stałego",
    condition: "Jednorodny przewód o stałym przekroju S i oporze właściwym ρₑ.",
    defaultTarget: "R",
    coOccursWith: ["em-ohm", "em-power-i2r"],
    variables: [
      { id: "R", symbolLatex: "R", name: "Opór przewodnika", unitFamily: "resistance", defaultSI: 0.085, minSI: 1e-4, maxSI: 1000 },
      { id: "rho_e", symbolLatex: "\\rho_e", name: "Opór właściwy materiału", unitFamily: "resistivity", defaultSI: 1.7e-8, minSI: 1e-9, maxSI: 1e-3 },
      { id: "l", symbolLatex: "l", name: "Długość przewodu", unitFamily: "length", defaultSI: 10, minSI: 0.05, maxSI: 1000, stepSI: 0.5 },
      { id: "S", symbolLatex: "S", name: "Pole przekroju", unitFamily: "area", defaultSI: 2e-6, minSI: 1e-8, maxSI: 0.01 },
    ],
    forms: {
      R: {
        latex: "R = \\rho_e \\frac{l}{S}",
        compute: ({ rho_e, l, S }) => (Math.abs(S) < 1e-15 ? null : (rho_e * l) / S),
      },
      rho_e: {
        latex: "\\rho_e = \\frac{R S}{l}",
        compute: ({ R, S, l }) => (Math.abs(l) < 1e-12 ? null : (R * S) / l),
      },
      l: {
        latex: "l = \\frac{R S}{\\rho_e}",
        compute: ({ R, S, rho_e }) => (Math.abs(rho_e) < 1e-15 ? null : (R * S) / rho_e),
      },
      S: {
        latex: "S = \\frac{\\rho_e l}{R}",
        compute: ({ rho_e, l, R }) => (Math.abs(R) < 1e-12 ? null : (rho_e * l) / R),
      },
    },
  },
  {
    id: "em-power-ui",
    name: "Moc prądu elektrycznego",
    domainId: "electromagnetism",
    subdomain: "Moc i energia obwodu",
    condition: "Moc prądu stałego (lub moc czynna w obwodzie czysto rezystancyjnym).",
    defaultTarget: "P",
    coOccursWith: ["em-ohm", "em-power-i2r", "eng-power-work"],
    bridgeTo: "energy",
    variables: [
      { id: "P", symbolLatex: "P", name: "Moc elektryczna", unitFamily: "power", defaultSI: 24, minSI: 0.01, maxSI: 100000, stepSI: 1 },
      { id: "U", symbolLatex: "U", name: "Napięcie", unitFamily: "voltage", defaultSI: 12, minSI: 0.1, maxSI: 1000, stepSI: 0.5 },
      { id: "I", symbolLatex: "I", name: "Natężenie prądu", unitFamily: "current", defaultSI: 2, minSI: 0.01, maxSI: 200, stepSI: 0.1 },
    ],
    forms: {
      P: {
        latex: "P = U I",
        compute: ({ U, I }) => U * I,
      },
      U: {
        latex: "U = \\frac{P}{I}",
        compute: ({ P, I }) => (Math.abs(I) < 1e-12 ? null : P / I),
      },
      I: {
        latex: "I = \\frac{P}{U}",
        compute: ({ P, U }) => (Math.abs(U) < 1e-12 ? null : P / U),
      },
    },
  },
  {
    id: "em-power-i2r",
    name: "Moc strat cieplnych (Joule’a–Lenza)",
    domainId: "electromagnetism",
    subdomain: "Moc i energia obwodu",
    condition: "Ciepło wydzielane w jednostce czasu na oporniku R; Q = P·t.",
    defaultTarget: "P",
    coOccursWith: ["em-ohm", "em-power-ui", "thm-specific-heat"],
    bridgeTo: "thermodynamics",
    variables: [
      { id: "P", symbolLatex: "P", name: "Moc strat cieplnych", unitFamily: "power", defaultSI: 24, minSI: 0.01, maxSI: 100000, stepSI: 1 },
      { id: "I", symbolLatex: "I", name: "Natężenie prądu", unitFamily: "current", defaultSI: 2, minSI: 0.01, maxSI: 200, stepSI: 0.1 },
      { id: "R", symbolLatex: "R", name: "Opór elektryczny", unitFamily: "resistance", defaultSI: 6, minSI: 0.1, maxSI: 10000, stepSI: 0.5 },
    ],
    forms: {
      P: {
        latex: "P = I^2 R",
        compute: ({ I, R }) => I * I * R,
      },
      I: {
        latex: "I = \\sqrt{\\frac{P}{R}}",
        compute: ({ P, R }) => (R <= 0 || P < 0 ? null : Math.sqrt(P / R)),
      },
      R: {
        latex: "R = \\frac{P}{I^2}",
        compute: ({ P, I }) => (Math.abs(I) < 1e-12 ? null : P / (I * I)),
      },
    },
  },
  {
    id: "em-capacitance",
    name: "Pojemność kondensatora",
    domainId: "electromagnetism",
    subdomain: "Kondensatory",
    condition: "Definicja pojemności: stosunek zgromadzonego ładunku q do napięcia U między okładkami.",
    defaultTarget: "C",
    coOccursWith: ["em-cap-energy", "em-voltage-work"],
    variables: [
      { id: "C", symbolLatex: "C", name: "Pojemność", unitFamily: "capacitance", defaultSI: 0.0005, minSI: 1e-9, maxSI: 1 },
      { id: "q", symbolLatex: "q", name: "Ładunek elektryczny", unitFamily: "charge", defaultSI: 0.006, minSI: 1e-9, maxSI: 10 },
      { id: "U", symbolLatex: "U", name: "Napięcie", unitFamily: "voltage", defaultSI: 12, minSI: 0.1, maxSI: 10000, stepSI: 0.5 },
    ],
    forms: {
      C: {
        latex: "C = \\frac{q}{U}",
        compute: ({ q, U }) => (Math.abs(U) < 1e-12 ? null : q / U),
      },
      q: {
        latex: "q = C U",
        compute: ({ C, U }) => C * U,
      },
      U: {
        latex: "U = \\frac{q}{C}",
        compute: ({ q, C }) => (Math.abs(C) < 1e-15 ? null : q / C),
      },
    },
  },
  {
    id: "em-cap-energy",
    name: "Energia naładowanego kondensatora",
    domainId: "electromagnetism",
    subdomain: "Kondensatory",
    condition: "Energia pola elektrycznego zgromadzona w kondensatorze o pojemności C.",
    defaultTarget: "E_C",
    coOccursWith: ["em-capacitance", "em-voltage-work"],
    variables: [
      { id: "E_C", symbolLatex: "E_C", name: "Energia kondensatora", unitFamily: "energy", defaultSI: 0.036, minSI: 1e-9, maxSI: 10000 },
      { id: "C", symbolLatex: "C", name: "Pojemność", unitFamily: "capacitance", defaultSI: 0.0005, minSI: 1e-9, maxSI: 1 },
      { id: "U", symbolLatex: "U", name: "Napięcie", unitFamily: "voltage", defaultSI: 12, minSI: 0.1, maxSI: 10000, stepSI: 0.5 },
    ],
    forms: {
      E_C: {
        latex: "E_C = \\frac{1}{2} C U^2",
        compute: ({ C, U }) => 0.5 * C * U * U,
      },
      C: {
        latex: "C = \\frac{2 E_C}{U^2}",
        compute: ({ E_C, U }) => (Math.abs(U) < 1e-12 ? null : (2 * E_C) / (U * U)),
      },
      U: {
        latex: "U = \\sqrt{\\frac{2 E_C}{C}}",
        compute: ({ E_C, C }) => (C <= 0 || E_C < 0 ? null : Math.sqrt((2 * E_C) / C)),
      },
    },
  },
  {
    id: "em-lorentz",
    name: "Siła Lorentza (składowa magnetyczna)",
    domainId: "electromagnetism",
    subdomain: "Magnetyzm i indukcja",
    condition: "Ładunek q w ruchu z prędkością v pod kątem α do linii indukcji B; nie wykonuje pracy.",
    defaultTarget: "F_L",
    coOccursWith: ["dyn-centripetal-force", "em-ampere", "em-e-field"],
    bridgeTo: "dynamics",
    variables: [
      { id: "F_L", symbolLatex: "F_L", name: "Siła Lorentza", unitFamily: "force", defaultSI: 0.05, minSI: 0, maxSI: 1000 },
      { id: "q", symbolLatex: "q", name: "Ładunek", unitFamily: "charge", defaultSI: 0.001, minSI: 1e-9, maxSI: 10 },
      { id: "v", symbolLatex: "v", name: "Prędkość ładunku", unitFamily: "velocity", defaultSI: 100, minSI: 0.1, maxSI: 1e6 },
      { id: "B", symbolLatex: "B", name: "Indukcja magnetyczna", unitFamily: "magneticField", defaultSI: 0.5, minSI: 0.001, maxSI: 20, stepSI: 0.05 },
      { id: "alpha", symbolLatex: "\\alpha", name: "Kąt między v i B", unitFamily: "angle", defaultSI: Math.PI / 2, minSI: 0.05, maxSI: Math.PI / 2, stepSI: 0.05 },
    ],
    forms: {
      F_L: {
        latex: "F_L = q v B \\sin\\alpha",
        compute: ({ q, v, B, alpha }) => q * v * B * Math.sin(alpha),
      },
      q: {
        latex: "q = \\frac{F_L}{v B \\sin\\alpha}",
        compute: ({ F_L, v, B, alpha }) => {
          const d = v * B * Math.sin(alpha);
          return Math.abs(d) < 1e-15 ? null : F_L / d;
        },
      },
      v: {
        latex: "v = \\frac{F_L}{q B \\sin\\alpha}",
        compute: ({ F_L, q, B, alpha }) => {
          const d = q * B * Math.sin(alpha);
          return Math.abs(d) < 1e-15 ? null : F_L / d;
        },
      },
      B: {
        latex: "B = \\frac{F_L}{q v \\sin\\alpha}",
        compute: ({ F_L, q, v, alpha }) => {
          const d = q * v * Math.sin(alpha);
          return Math.abs(d) < 1e-15 ? null : F_L / d;
        },
      },
      alpha: {
        latex: "\\alpha = \\arcsin\\!\\left(\\frac{F_L}{q v B}\\right)",
        compute: ({ F_L, q, v, B }) => {
          const d = q * v * B;
          if (Math.abs(d) < 1e-15) return null;
          const ratio = F_L / d;
          if (ratio < -1 || ratio > 1) return null;
          return Math.asin(ratio);
        },
      },
    },
  },
  {
    id: "em-ampere",
    name: "Siła elektrodynamiczna (Ampère’a)",
    domainId: "electromagnetism",
    subdomain: "Magnetyzm i indukcja",
    condition: "Prostoliniowy przewodnik o długości l z prądem I w jednorodnym polu B.",
    defaultTarget: "F_B",
    coOccursWith: ["em-lorentz", "em-flux", "em-ohm"],
    variables: [
      { id: "F_B", symbolLatex: "F_B", name: "Siła elektrodynamiczna", unitFamily: "force", defaultSI: 1.5, minSI: 0, maxSI: 1000, stepSI: 0.1 },
      { id: "B", symbolLatex: "B", name: "Indukcja magnetyczna", unitFamily: "magneticField", defaultSI: 0.5, minSI: 0.001, maxSI: 20, stepSI: 0.05 },
      { id: "I", symbolLatex: "I", name: "Natężenie prądu", unitFamily: "current", defaultSI: 3, minSI: 0.01, maxSI: 500, stepSI: 0.1 },
      { id: "l", symbolLatex: "l", name: "Długość odcinka w polu", unitFamily: "length", defaultSI: 1, minSI: 0.01, maxSI: 50, stepSI: 0.05 },
      { id: "alpha", symbolLatex: "\\alpha", name: "Kąt między prądem i B", unitFamily: "angle", defaultSI: Math.PI / 2, minSI: 0.05, maxSI: Math.PI / 2, stepSI: 0.05 },
    ],
    forms: {
      F_B: {
        latex: "F_B = B I l \\sin\\alpha",
        compute: ({ B, I, l, alpha }) => B * I * l * Math.sin(alpha),
      },
      B: {
        latex: "B = \\frac{F_B}{I l \\sin\\alpha}",
        compute: ({ F_B, I, l, alpha }) => {
          const d = I * l * Math.sin(alpha);
          return Math.abs(d) < 1e-12 ? null : F_B / d;
        },
      },
      I: {
        latex: "I = \\frac{F_B}{B l \\sin\\alpha}",
        compute: ({ F_B, B, l, alpha }) => {
          const d = B * l * Math.sin(alpha);
          return Math.abs(d) < 1e-12 ? null : F_B / d;
        },
      },
      l: {
        latex: "l = \\frac{F_B}{B I \\sin\\alpha}",
        compute: ({ F_B, B, I, alpha }) => {
          const d = B * I * Math.sin(alpha);
          return Math.abs(d) < 1e-12 ? null : F_B / d;
        },
      },
      alpha: {
        latex: "\\alpha = \\arcsin\\!\\left(\\frac{F_B}{B I l}\\right)",
        compute: ({ F_B, B, I, l }) => {
          const d = B * I * l;
          if (Math.abs(d) < 1e-12) return null;
          const ratio = F_B / d;
          if (ratio < -1 || ratio > 1) return null;
          return Math.asin(ratio);
        },
      },
    },
  },
  {
    id: "em-flux",
    name: "Strumień indukcji magnetycznej",
    domainId: "electromagnetism",
    subdomain: "Magnetyzm i indukcja",
    condition: "Pole jednorodne B przechodzące przez płaską powierzchnię S; α to kąt między B a normalną.",
    defaultTarget: "Phi_B",
    coOccursWith: ["em-ampere", "em-lorentz"],
    variables: [
      { id: "Phi_B", symbolLatex: "\\Phi_B", name: "Strumień magnetyczny", unitFamily: "magneticFlux", defaultSI: 0.0866, minSI: 0, maxSI: 100 },
      { id: "B", symbolLatex: "B", name: "Indukcja magnetyczna", unitFamily: "magneticField", defaultSI: 0.5, minSI: 0.001, maxSI: 20, stepSI: 0.05 },
      { id: "S", symbolLatex: "S", name: "Pole powierzchni", unitFamily: "area", defaultSI: 0.2, minSI: 0.001, maxSI: 50, stepSI: 0.01 },
      { id: "alpha", symbolLatex: "\\alpha", name: "Kąt z normalną do S", unitFamily: "angle", defaultSI: Math.PI / 6, minSI: 0, maxSI: Math.PI / 2 - 0.05, stepSI: 0.05 },
    ],
    forms: {
      Phi_B: {
        latex: "\\Phi_B = B S \\cos\\alpha",
        compute: ({ B, S, alpha }) => B * S * Math.cos(alpha),
      },
      B: {
        latex: "B = \\frac{\\Phi_B}{S \\cos\\alpha}",
        compute: ({ Phi_B, S, alpha }) => {
          const d = S * Math.cos(alpha);
          return Math.abs(d) < 1e-12 ? null : Phi_B / d;
        },
      },
      S: {
        latex: "S = \\frac{\\Phi_B}{B \\cos\\alpha}",
        compute: ({ Phi_B, B, alpha }) => {
          const d = B * Math.cos(alpha);
          return Math.abs(d) < 1e-12 ? null : Phi_B / d;
        },
      },
      alpha: {
        latex: "\\alpha = \\arccos\\!\\left(\\frac{\\Phi_B}{B S}\\right)",
        compute: ({ Phi_B, B, S }) => {
          const d = B * S;
          if (Math.abs(d) < 1e-12) return null;
          const ratio = Phi_B / d;
          if (ratio < -1 || ratio > 1) return null;
          return Math.acos(ratio);
        },
      },
    },
  },
];
