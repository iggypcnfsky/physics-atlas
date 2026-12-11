import type { ProblemDiagramSpec } from "@/lib/diagram-spec";

export type DomainId =
  | "kinematics"
  | "dynamics"
  | "energy"
  | "rigid-body"
  | "fluids"
  | "thermodynamics"
  | "waves-optics"
  | "electromagnetism";

export type UnitFamily =
  | "length"
  | "velocity"
  | "acceleration"
  | "time"
  | "mass"
  | "force"
  | "energy"
  | "power"
  | "pressure"
  | "temperature"
  | "angle"
  | "angularVelocity"
  | "angularAcceleration"
  | "momentOfInertia"
  | "torque"
  | "angularMomentum"
  | "momentum"
  | "frequency"
  | "area"
  | "volume"
  | "density"
  | "viscosity"
  | "specificHeat"
  | "latentHeat"
  | "entropy"
  | "heatFlux"
  | "thermalConductivity"
  | "springConstant"
  | "soundIntensity"
  | "soundLevel"
  | "amountOfSubstance"
  | "charge"
  | "current"
  | "voltage"
  | "resistance"
  | "resistivity"
  | "capacitance"
  | "electricField"
  | "magneticField"
  | "magneticFlux"
  | "none";

export interface FormulaVariable {
  id: string;
  symbolLatex: string;
  name: string;
  unitFamily: UnitFamily;
  defaultSI: number;
  minSI: number;
  maxSI: number;
  stepSI?: number;
  isConstant?: boolean;
  constantNote?: string;
}

export interface FormulaForm {
  latex: string;
  /** Given SI values for all non-target variables, returns SI value for target or null if invalid. */
  compute: (siValues: Record<string, number>) => number | null;
}

export interface FormulaDefinition {
  id: string;
  name: string;
  domainId: DomainId;
  subdomain: string;
  condition: string;
  defaultTarget: string;
  variables: FormulaVariable[];
  forms: Record<string, FormulaForm>;
  coOccursWith: string[];
  bridgeTo?: DomainId;
}

export interface DomainDefinition {
  id: DomainId;
  name: string;
  description: string;
  hueStart: number;
  hueEnd: number;
  center: { x: number; y: number };
}

export interface GradientStyle {
  background: string;
  ink: "#111111" | "#FAFAFA";
  inkMuted: string;
  surfaceOverlay: string;
  borderColor: string;
  isDark: boolean;
  swatchHex: string;
}

export interface SolutionStepBlueprint {
  formulaId: string;
  targetVar: string;
  inputsSI: Record<string, number>;
  linksFrom?: { fromStepIndex: number; targetVar: string }[];
  explanation: string;
}

export interface GeneratedProblem {
  id: string;
  mode: "forward" | "reverse";
  difficulty: "podstawowy" | "inżynierski" | "wyzwanie";
  domainIds: DomainId[];
  title: string;
  statement: string;
  givenValues: {
    symbol: string;
    label: string;
    value: number;
    unit: string;
  }[];
  targetVariable: {
    symbol: string;
    label: string;
    unit: string;
  };
  expectedAnswer: number;
  canonicalFormulaIds: string[];
  alternativePaths: string[][];
  hints: string[];
  solutionSummary: string;
  solutionSteps?: SolutionStepBlueprint[];
  diagram?: ProblemDiagramSpec | null;
  isPublic?: boolean;
  startEmpty?: boolean;
  modelUsed?: string;
  createdAt?: string;
}

export interface Stage1Evaluation {
  verdict: "exact" | "alternative" | "partial" | "incorrect";
  score: number;
  matchedIds: string[];
  missingIds: string[];
  extraIds: string[];
  feedback: string;
  acceptedPathIds: string[];
}

export interface Stage2Evaluation {
  isCorrect: boolean;
  relativeErrorPct: number | null;
  expectedAnswer: number;
  submittedSI: number | null;
  feedback: string;
}

export interface ModelingNodeInstance {
  instanceId: string;
  formulaId: string;
  targetVar: string;
  /** Manual SI values keyed by variable id */
  manualSI: Record<string, number>;
  /** Optional in-card bijective symbol substitutions keyed by original variable id */
  substitutions?: Record<string, string>;
  position: { x: number; y: number };
}

export interface VariableLink {
  id: string;
  sourceNodeId: string;
  sourceVar?: string;
  targetNodeId: string;
  targetVar: string;
}
