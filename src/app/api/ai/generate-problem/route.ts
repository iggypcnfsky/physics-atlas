import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FORMULA_MAP, getFormulaCatalogSummary } from "@/data/formulas";
import { DOMAINS } from "@/data/domains";
import { ensureSchema, getDb, isDatabaseConfigured } from "@/db";
import { problems } from "@/db/schema";
import {
  callOpenRouterJson,
  checkServerRateLimit,
  resolveOpenRouterAuth,
} from "@/lib/openrouter";
import type {
  DomainId,
  GeneratedProblem,
  SolutionStepBlueprint,
} from "@/types/physics";

const RequestSchema = z.object({
  mode: z.enum(["forward", "reverse"]),
  selectedFormulaIds: z.array(z.string()).optional().default([]),
  difficulty: z
    .enum(["podstawowy", "inżynierski", "wyzwanie"])
    .optional()
    .default("inżynierski"),
  domainFilter: z.string().optional(),
  blindSelection: z.boolean().optional().default(false),
});

interface AIProblemPayload {
  title: string;
  statement: string;
  givenValues: { symbol: string; label: string; value: number; unit: string }[];
  targetVariable: { symbol: string; label: string; unit: string };
  expectedAnswer: number;
  canonicalFormulaIds: string[];
  alternativePaths: string[][];
  hints: string[];
  solutionSummary: string;
  solutionSteps?: SolutionStepBlueprint[];
}

export async function POST(req: NextRequest) {
  try {
    const body = RequestSchema.parse(await req.json());
    const auth = resolveOpenRouterAuth(req);

    if (!auth.apiKey) {
      return NextResponse.json(
        {
          error:
            "Brak klucza OpenRouter — dodaj własny klucz w Ustawieniach (prawy górny róg).",
        },
        { status: 400 }
      );
    }

    if (auth.usingServerKey && !checkServerRateLimit(req)) {
      return NextResponse.json(
        {
          error:
            "Przekroczono limit darmowych zapytań serwerowych. Wpisz własny klucz OpenRouter w Ustawieniach.",
        },
        { status: 429 }
      );
    }

    const validSelected = body.selectedFormulaIds.filter(
      (id) => Boolean(FORMULA_MAP[id])
    );

    if (body.mode === "forward" && validSelected.length === 0) {
      return NextResponse.json(
        { error: "Zaznacz przynajmniej jeden wzór na mapie przed wygenerowaniem zadania." },
        { status: 400 }
      );
    }

    const catalog = getFormulaCatalogSummary();
    const validDomainIds = new Set(DOMAINS.map((d) => d.id));
    const filteredDomain =
      body.domainFilter && validDomainIds.has(body.domainFilter as DomainId)
        ? body.domainFilter
        : null;

    const systemPrompt = `Jesteś wykładowcą fizyki i inżynierii (Politechnika). Tworzysz realistyczne, spójne numerycznie zadania z fizyki po polsku.
Zawsze używaj WYŁĄCZNIE identyfikatorów wzorów (id) z poniższego katalogu.
Upewnij się, że expectedAnswer jest wyliczone dokładnie w jednostce podanej w targetVariable.unit i w układzie spójnym z danymi wejściowymi (preferuj jednostki SI w expectedAnswer, a jeśli w treści używasz km/h lub °C, podaj targetVariable.unit w SI np. m/s, K, J, N, Pa).
Zwróć wyłącznie czysty JSON o strukturze:
{
  "title": "krótki tytuł zadania",
  "statement": "pełna treść zadania po polsku z realistycznym kontekstem technicznym/życiowym i danymi liczbowymi",
  "givenValues": [{"symbol": "v_0", "label": "prędkość początkowa", "value": 10, "unit": "m/s"}],
  "targetVariable": {"symbol": "s", "label": "droga hamowania", "unit": "m"},
  "expectedAnswer": 25.0,
  "canonicalFormulaIds": ["id-1", "id-2"],
  "alternativePaths": [["id-3"]],
  "hints": ["wskazówka 1 bez zdradzania pełnego rozwiązania", "wskazówka 2 kierująca na modelowanie"],
  "solutionSummary": "zwięzłe rozwiązanie krok po kroku z podstawieniem liczb i wynikiem końcowym",
  "solutionSteps": [
    {
      "formulaId": "id-1",
      "targetVar": "nazwa_zmiennej_wyznaczanej_z_katalogu",
      "inputsSI": {"inna_zmienna": 10},
      "linksFrom": [],
      "explanation": "Krok 1: Krótkie wyjaśnienie po polsku co i z jakich danych obliczamy."
    },
    {
      "formulaId": "id-2",
      "targetVar": "szukana_zmienna_koncowa",
      "inputsSI": {"druga_zmienna": 5},
      "linksFrom": [{"fromStepIndex": 0, "targetVar": "zmienna_przekazana_z_kroku_0"}],
      "explanation": "Krok 2: Przekazujemy wynik z kroku 1 i obliczamy wynik końcowy."
    }
  ]
}
WAŻNE dla solutionSteps: używaj wyłącznie dokładnych id wzorów i id zmiennych z katalogu, wszystkie wartości w inputsSI muszą być liczbami w układzie SI (np. m/s zamiast km/h, K zamiast °C, kg zamiast g, rad zamiast stopni). Jeśli zmienna jest przekazana przez linksFrom z wcześniejszego kroku (indeks 0..N-1), podaj jej targetVar w linksFrom.
Upewnij się też, że canonicalFormulaIds tworzy zamknięty łańcuch zmiennych wraz ze wzorami pomostowymi (np. jeśli przechodzisz z f przez ω do T, dodaj także kin-period-omega).`;

    const selectedDetail = validSelected
      .map((id) => {
        const f = FORMULA_MAP[id];
        return `- ${f.id}: ${f.name} (${f.forms[f.defaultTarget].latex})`;
      })
      .join("\n");

    const userPrompt =
      body.mode === "forward"
        ? `Tryb: ${body.blindSelection ? "RANDOM CHALLENGE (zadanie z nieujawnionymi wzorami — użytkownik sam musi odgadnąć potrzebne równania)" : "FORWARD (zadanie na podstawie wybranych wzorów)"}.
Poziom trudności: ${body.difficulty}.
Zadanie MUSI wymagać połączenia poniższych wzorów w logiczny model obliczeniowy:
${selectedDetail}
${
  body.blindSelection
    ? "\nBARDZO WAŻNE: W treści zadania (statement) NIE podawaj nazw wzorów, praw fizycznych ani równań — opisz wyłącznie sytuację fizyczną i dane liczbowe tak, aby użytkownik sam rozkminił, jakich wzorów użyć. W polu hints przygotuj 2–3 stopniowe wskazówki naprowadzające."
    : ""
}

Pełny katalog dostępnych wzorów (dla alternativePaths):
${catalog}`
        : `Tryb: REVERSE GAME MODE (zadanie do odgadnięcia i zamodelowania z mapy).
Poziom trudności: ${body.difficulty}.
${
  filteredDomain
    ? `Skup się przede wszystkim na dziale "${filteredDomain}" (możesz połączyć z 1 wzorem z sąsiedniego działu na poziomie inżynierskim/wyzwanie).`
    : "Wybierz ciekawy, realistyczny problem łączący 2–3 wzory (lub 1–2 na poziomie podstawowym) z katalogu."
}
W treści zadania NIE podawaj nazw wzorów ani podpowiedzi których równań użyć — opisuj wyłącznie sytuację fizyczną i dane liczbowe.

Pełny katalog dostępnych wzorów:
${catalog}`;

    const aiData = await callOpenRouterJson<AIProblemPayload>({
      apiKey: auth.apiKey,
      model: auth.model,
      systemPrompt,
      userPrompt,
      temperature: 0.45,
    });

    const canonical = (aiData.canonicalFormulaIds ?? []).filter(
      (id) => Boolean(FORMULA_MAP[id])
    );
    const finalCanonical =
      canonical.length > 0
        ? canonical
        : validSelected.length > 0
        ? validSelected
        : ["kin-accel-vel", "dyn-newton2"];

    const cleanAlternatives = (aiData.alternativePaths ?? [])
      .map((path) => path.filter((id) => Boolean(FORMULA_MAP[id])))
      .filter((path) => path.length > 0);

    const sanitizedSteps: SolutionStepBlueprint[] = [];
    if (Array.isArray(aiData.solutionSteps)) {
      for (let idx = 0; idx < aiData.solutionSteps.length; idx++) {
        const raw = aiData.solutionSteps[idx];
        if (!raw || typeof raw.formulaId !== "string") continue;
        const formula = FORMULA_MAP[raw.formulaId];
        if (!formula) continue;
        const targetVar =
          typeof raw.targetVar === "string" && formula.forms[raw.targetVar]
            ? raw.targetVar
            : formula.defaultTarget;

        const inputsSI: Record<string, number> = {};
        if (raw.inputsSI && typeof raw.inputsSI === "object") {
          for (const [k, v] of Object.entries(raw.inputsSI)) {
            if (typeof v === "number" && Number.isFinite(v)) {
              inputsSI[k] = v;
            }
          }
        }

        const linksFrom: { fromStepIndex: number; targetVar: string }[] = [];
        if (Array.isArray(raw.linksFrom)) {
          for (const lf of raw.linksFrom) {
            if (
              lf &&
              typeof lf.fromStepIndex === "number" &&
              Number.isInteger(lf.fromStepIndex) &&
              lf.fromStepIndex >= 0 &&
              lf.fromStepIndex < sanitizedSteps.length &&
              typeof lf.targetVar === "string" &&
              formula.variables.some((v) => v.id === lf.targetVar) &&
              lf.targetVar !== targetVar
            ) {
              linksFrom.push({
                fromStepIndex: lf.fromStepIndex,
                targetVar: lf.targetVar,
              });
            }
          }
        }

        sanitizedSteps.push({
          formulaId: formula.id,
          targetVar,
          inputsSI,
          linksFrom,
          explanation:
            typeof raw.explanation === "string" && raw.explanation.trim()
              ? raw.explanation.trim()
              : `Wyznacz ${targetVar} ze wzoru „${formula.name}”.`,
        });
      }
    }

    const domainIds = Array.from(
      new Set(
        finalCanonical
          .map((id) => FORMULA_MAP[id]?.domainId)
          .filter((d): d is DomainId => Boolean(d))
      )
    );

    const problemRecord: GeneratedProblem = {
      id: `prob-${crypto.randomUUID().slice(0, 12)}`,
      mode: body.mode,
      difficulty: body.difficulty,
      domainIds,
      title: aiData.title || "Zadanie z fizyki",
      statement: aiData.statement,
      givenValues: Array.isArray(aiData.givenValues) ? aiData.givenValues : [],
      targetVariable: aiData.targetVariable ?? {
        symbol: "x",
        label: "Szukana wartość",
        unit: "SI",
      },
      expectedAnswer: Number(aiData.expectedAnswer) || 0,
      canonicalFormulaIds: finalCanonical,
      alternativePaths: cleanAlternatives,
      hints: Array.isArray(aiData.hints) ? aiData.hints : [],
      solutionSummary: aiData.solutionSummary || "",
      solutionSteps: sanitizedSteps.length > 0 ? sanitizedSteps : undefined,
      modelUsed: auth.model,
      createdAt: new Date().toISOString(),
    };

    if (isDatabaseConfigured()) {
      await ensureSchema();
      const db = getDb();
      if (db) {
        await db.insert(problems).values({
          id: problemRecord.id,
          mode: problemRecord.mode,
          difficulty: problemRecord.difficulty,
          domainIds: problemRecord.domainIds,
          title: problemRecord.title,
          statement: problemRecord.statement,
          givenValues: problemRecord.givenValues,
          targetVariable: problemRecord.targetVariable,
          expectedAnswer: problemRecord.expectedAnswer,
          canonicalFormulaIds: problemRecord.canonicalFormulaIds,
          alternativePaths: problemRecord.alternativePaths,
          hints: problemRecord.hints,
          solutionSummary: problemRecord.solutionSummary,
          solutionSteps: problemRecord.solutionSteps ?? null,
          modelUsed: problemRecord.modelUsed ?? auth.model,
        });
      }
    }

    return NextResponse.json({ problem: problemRecord });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Nie udało się wygenerować zadania.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
