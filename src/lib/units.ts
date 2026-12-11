import type { UnitFamily } from "@/types/physics";

export interface UnitOption {
  label: string;
  toSI: (value: number) => number;
  fromSI: (siValue: number) => number;
}

const linear = (label: string, factorToSI: number): UnitOption => ({
  label,
  toSI: (v) => v * factorToSI,
  fromSI: (si) => si / factorToSI,
});

export const UNIT_FAMILIES: Record<UnitFamily, UnitOption[]> = {
  none: [linear("—", 1)],
  length: [
    linear("m", 1),
    linear("cm", 0.01),
    linear("mm", 0.001),
    linear("km", 1000),
  ],
  velocity: [
    linear("m/s", 1),
    linear("km/h", 1 / 3.6),
    linear("kn", 0.514444),
  ],
  acceleration: [linear("m/s²", 1), linear("g₀", 9.80665)],
  time: [linear("s", 1), linear("min", 60), linear("h", 3600)],
  mass: [linear("kg", 1), linear("g", 0.001), linear("t", 1000)],
  force: [linear("N", 1), linear("kN", 1000), linear("MN", 1e6)],
  energy: [
    linear("J", 1),
    linear("kJ", 1000),
    linear("MJ", 1e6),
    linear("Wh", 3600),
    linear("eV", 1.602176634e-19),
  ],
  power: [linear("W", 1), linear("kW", 1000), linear("MW", 1e6)],
  pressure: [
    linear("Pa", 1),
    linear("kPa", 1000),
    linear("hPa", 100),
    linear("MPa", 1e6),
    linear("bar", 1e5),
  ],
  temperature: [
    linear("K", 1),
    {
      label: "°C",
      toSI: (c) => c + 273.15,
      fromSI: (k) => k - 273.15,
    },
  ],
  angle: [
    linear("rad", 1),
    {
      label: "°",
      toSI: (deg) => (deg * Math.PI) / 180,
      fromSI: (rad) => (rad * 180) / Math.PI,
    },
  ],
  angularVelocity: [
    linear("rad/s", 1),
    linear("obr/min", (2 * Math.PI) / 60),
  ],
  angularAcceleration: [linear("rad/s²", 1)],
  momentOfInertia: [linear("kg·m²", 1)],
  torque: [linear("N·m", 1), linear("kN·m", 1000)],
  angularMomentum: [linear("kg·m²/s", 1)],
  momentum: [linear("kg·m/s", 1)],
  frequency: [
    linear("Hz", 1),
    linear("kHz", 1000),
    linear("MHz", 1e6),
  ],
  area: [linear("m²", 1), linear("cm²", 1e-4), linear("mm²", 1e-6)],
  volume: [
    linear("m³", 1),
    linear("dm³ (L)", 1e-3),
    linear("cm³", 1e-6),
  ],
  density: [linear("kg/m³", 1), linear("g/cm³", 1000)],
  viscosity: [linear("Pa·s", 1), linear("mPa·s", 1e-3)],
  specificHeat: [
    linear("J/(kg·K)", 1),
    linear("kJ/(kg·K)", 1000),
  ],
  latentHeat: [linear("J/kg", 1), linear("kJ/kg", 1000)],
  entropy: [linear("J/K", 1), linear("kJ/K", 1000)],
  heatFlux: [linear("W", 1), linear("kW", 1000)],
  thermalConductivity: [linear("W/(m·K)", 1)],
  springConstant: [linear("N/m", 1), linear("kN/m", 1000)],
  soundIntensity: [linear("W/m²", 1)],
  soundLevel: [linear("dB", 1)],
  amountOfSubstance: [linear("mol", 1)],
  charge: [
    linear("C", 1),
    linear("mC", 1e-3),
    linear("μC", 1e-6),
  ],
  current: [linear("A", 1), linear("mA", 1e-3), linear("kA", 1000)],
  voltage: [linear("V", 1), linear("mV", 1e-3), linear("kV", 1000)],
  resistance: [
    linear("Ω", 1),
    linear("kΩ", 1000),
    linear("MΩ", 1e6),
  ],
  resistivity: [linear("Ω·m", 1)],
  capacitance: [
    linear("F", 1),
    linear("mF", 1e-3),
    linear("μF", 1e-6),
    linear("nF", 1e-9),
  ],
  electricField: [linear("N/C", 1), linear("kV/m", 1000)],
  magneticField: [linear("T", 1), linear("mT", 1e-3)],
  magneticFlux: [linear("Wb", 1), linear("mWb", 1e-3)],
};

export function getUnitOptions(family: UnitFamily): UnitOption[] {
  return UNIT_FAMILIES[family] ?? UNIT_FAMILIES.none;
}

export function getBaseSIUnitLabel(family: UnitFamily): string {
  return getUnitOptions(family)[0].label;
}

export function convertToSI(
  value: number,
  family: UnitFamily,
  unitIndex: number
): number {
  const options = getUnitOptions(family);
  const opt = options[unitIndex % options.length] ?? options[0];
  return opt.toSI(value);
}

export function convertFromSI(
  siValue: number,
  family: UnitFamily,
  unitIndex: number
): number {
  const options = getUnitOptions(family);
  const opt = options[unitIndex % options.length] ?? options[0];
  return opt.fromSI(siValue);
}

export function convertValueByLabelToSI(
  value: number,
  family: UnitFamily,
  label: string
): number | null {
  const options = getUnitOptions(family);
  const match = options.find(
    (u) => u.label.toLowerCase() === label.trim().toLowerCase()
  );
  if (!match) return null;
  return match.toSI(value);
}

export function formatPhysicsNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (Math.abs(value) < 1e-12) {
    return "0";
  }
  const abs = Math.abs(value);
  if (abs >= 1e5 || abs < 1e-3) {
    const exp = Math.floor(Math.log10(abs));
    const mantissa = value / Math.pow(10, exp);
    const rounded = Number(mantissa.toPrecision(3));
    return `${rounded} × 10^${exp}`;
  }
  if (abs >= 100) {
    return String(Number(value.toFixed(2)));
  }
  if (abs >= 1) {
    return String(Number(value.toPrecision(4)));
  }
  return String(Number(value.toPrecision(3)));
}

export function formatLatexNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "?";
  }
  if (Math.abs(value) < 1e-12) return "0";
  const abs = Math.abs(value);
  if (abs >= 1e5 || abs < 1e-3) {
    const exp = Math.floor(Math.log10(abs));
    const mantissa = Number((value / Math.pow(10, exp)).toPrecision(3));
    return `${mantissa}\\cdot 10^{${exp}}`;
  }
  return String(Number(value.toPrecision(3)));
}
