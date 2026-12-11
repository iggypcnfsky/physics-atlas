import type { DomainDefinition, DomainId } from "@/types/physics";

export const DOMAINS: DomainDefinition[] = [
  {
    id: "kinematics",
    name: "Kinematyka",
    description: "Opis ruchu w czasie i przestrzeni bez analizy sił.",
    hueStart: 22,
    hueEnd: 36,
    center: { x: 0, y: 0 },
  },
  {
    id: "dynamics",
    name: "Dynamika i grawitacja",
    description: "Siły, pęd, tarcie, sprężystość i oddziaływania grawitacyjne.",
    hueStart: 350,
    hueEnd: 8,
    center: { x: 2400, y: 0 },
  },
  {
    id: "energy",
    name: "Praca, energia i moc",
    description: "Bilans energetyczny, sprawność i tempo wykonywania pracy.",
    hueStart: 46,
    hueEnd: 58,
    center: { x: 4800, y: 0 },
  },
  {
    id: "rigid-body",
    name: "Bryła sztywna",
    description: "Ruch obrotowy, moment bezwładności, moment siły i kręt.",
    hueStart: 132,
    hueEnd: 152,
    center: { x: 7200, y: 0 },
  },
  {
    id: "waves-optics",
    name: "Drgania, fale i optyka",
    description: "Ruch harmoniczny, akustyka, załamanie światła, soczewki i fotony.",
    hueStart: 268,
    hueEnd: 288,
    center: { x: 0, y: 1900 },
  },
  {
    id: "fluids",
    name: "Mechanika płynów",
    description: "Hydrostatyka, prawo Pascala, wypór, ciągłość strugi i Bernoulli.",
    hueStart: 188,
    hueEnd: 205,
    center: { x: 2400, y: 1900 },
  },
  {
    id: "thermodynamics",
    name: "Termodynamika",
    description: "Gaz doskonały, ciepło, przemiany termodynamiczne, entropia i przewodnictwo.",
    hueStart: 220,
    hueEnd: 238,
    center: { x: 4800, y: 1900 },
  },
  {
    id: "electromagnetism",
    name: "Elektryczność i magnetyzm",
    description: "Elektrostatyka, obwody prądu stałego, pole magnetyczne i indukcja.",
    hueStart: 314,
    hueEnd: 334,
    center: { x: 7200, y: 1900 },
  },
];

export const DOMAIN_MAP: Record<DomainId, DomainDefinition> = Object.fromEntries(
  DOMAINS.map((d) => [d.id, d])
) as Record<DomainId, DomainDefinition>;
