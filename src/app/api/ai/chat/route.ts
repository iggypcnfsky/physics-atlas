import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DOMAINS } from "@/data/domains";
import { FORMULA_MAP, getFormulaCatalogSummary } from "@/data/formulas";
import { ensureSchema, getDb, isDatabaseConfigured } from "@/db";
import { problems } from "@/db/schema";
import {
  callOpenRouterChatJson,
  checkServerRateLimit,
  resolveOpenRouterAuth,
} from "@/lib/openrouter";
import {
  sanitizeAtlasChatResponse,
  type RawAIChatPayload,
} from "@/lib/problem-sanitizer";

const ChatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(6000),
});

const RequestSchema = z.object({
  messages: z.array(ChatMessageSchema).min(1).max(24),
  selectedFormulaIds: z.array(z.string()).optional().default([]),
  focusedFormulaId: z.string().nullable().optional().default(null),
});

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

    const catalog = getFormulaCatalogSummary();
    const domainsSummary = DOMAINS.map(
      (d) => `- id="${d.id}" | nazwa="${d.name}" (${d.description})`
    ).join("\n");

    const selectedContext = body.selectedFormulaIds
      .map((id) => FORMULA_MAP[id])
      .filter(Boolean)
      .map((f) => `${f.id} (${f.name})`)
      .join(", ");

    const focusedFormula = body.focusedFormulaId
      ? FORMULA_MAP[body.focusedFormulaId]
      : undefined;

    const systemPrompt = `Jesteś interaktywnym mentorem i korepetytorem fizyki (Politechnika) w aplikacji „Atlas Fizyki”.
Rozmawiasz z użytkownikiem po polsku, pomagasz zrozumieć prawa fizyki, dobierać wzory z mapy oraz zamieniać własne (custom) zadania użytkownika w interaktywne zadania na Stole Modelowania.

Kontekst mapy użytkownika w tej chwili:
- Zaznaczone wzory na mapie: ${selectedContext || "brak"}
- Aktualnie podglądany wzór: ${focusedFormula ? `${focusedFormula.id} (${focusedFormula.name})` : "brak"}

Dostępne działy fizyki (focusDomainId):
${domainsSummary}

Pełny katalog wzorów (UŻYWAJ WYŁĄCZNIE DOKŁADNYCH id z tego katalogu):
${catalog}

Zwróć WYŁĄCZNIE czysty obiekt JSON o strukturze:
{
  "reply": "pomocna, konkretna odpowiedź po polsku. Możesz używać LaTeX inline $...$ oraz blokowego $$...$$. Jeśli użytkownik wkleił zadanie do przećwiczenia, podpowiedz tok rozumowania i wzory, ale NIE zdradzaj od razu ostatecznej liczby, chyba że wyraźnie prosi o gotowe rozwiązanie.",
  "highlightFormulaIds": ["id-1", "id-2"],
  "zoomTo": "formulas",
  "focusDomainId": null,
  "gameProblem": null
}

Zasady pól JSON:
1. "highlightFormulaIds": umieść dokładne id wzorów z katalogu, które omawiasz, polecasz lub które są potrzebne do zadania użytkownika (w logicznej kolejności rozwiązywania).
2. "zoomTo":
   - "formulas": gdy wskazujesz 1 lub kilka konkretnych wzorów do pokazania/przybliżenia na mapie (wtedy frontend podświetli te karty, przygasi pozostałe i płynnie przybliży kamerę).
   - "domain": gdy użytkownik pyta ogólnie o cały dział (wtedy ustaw też poprawne "focusDomainId").
   - "none": gdy odpowiedź dotyczy dalszej dyskusji i nie trzeba przesuwać kamery na mapie.
3. "gameProblem": wypełnij pełnym obiektem ZAWSZE gdy użytkownik:
   - wklei lub opisze własne zadanie z fizyki (custom zadanie / treść z liczbami lub pytaniem), LUB
   - poprosi o stworzenie/przerobienie tematu na zadanie do poćwiczenia w trybie gry.
   W przeciwnym razie ustaw "gameProblem": null.
   Struktura "gameProblem":
   {
     "title": "krótki tytuł zadania",
     "statement": "treść zadania (zachowaj treść i wszystkie dane liczbowe użytkownika; jeśli czegoś brakuje do jednoznacznego policzenia, przyjmij rozsądną wartość w SI i opisz ją jasno)",
     "difficulty": "inżynierski",
     "givenValues": [{"symbol": "m", "label": "masa ciała", "value": 5, "unit": "kg"}],
     "targetVariable": {"symbol": "E_k", "label": "energia kinetyczna", "unit": "J"},
     "expectedAnswer": 100,
     "canonicalFormulaIds": ["id-1", "id-2"],
     "alternativePaths": [],
     "hints": [
       "Wskazówka 1 naprowadzająca bez zdradzania rozwiązania",
       "Wskazówka 2 kierująca na połączenie wielkości na stole"
     ],
     "solutionSummary": "zwięzłe rozwiązanie krok po kroku z podstawieniem liczb i wynikiem końcowym",
     "solutionSteps": [
       {
         "formulaId": "id-1",
         "targetVar": "dokladne_id_zmiennej_z_katalogu",
         "inputsSI": {"inna_zmienna": 10},
         "linksFrom": [],
         "explanation": "Krok 1: krótkie wyjaśnienie po polsku."
       }
     ]
   }
WAŻNE dla "gameProblem":
- "expectedAnswer" musi być dokładnie policzone w jednostce "targetVariable.unit" (preferuj podstawowe jednostki SI).
- W "solutionSteps" wszystkie wartości w "inputsSI" podawaj w bazowych jednostkach SI (np. m/s zamiast km/h, K zamiast °C, kg zamiast g, rad zamiast °), używaj wyłącznie id zmiennych z katalogu, a wielkości przekazywane z poprzedniego kroku wpisuj do "linksFrom": [{"fromStepIndex": 0, "targetVar": "id_zmiennej_docelowej"}].`;

    const recentMessages = body.messages.slice(-16);

    const rawAi = await callOpenRouterChatJson<RawAIChatPayload>({
      apiKey: auth.apiKey,
      model: auth.model,
      systemPrompt,
      messages: recentMessages,
      temperature: 0.35,
    });

    const result = sanitizeAtlasChatResponse(rawAi, auth.model);

    if (result.gameProblem && isDatabaseConfigured()) {
      try {
        await ensureSchema();
        const db = getDb();
        if (db) {
          await db.insert(problems).values({
            id: result.gameProblem.id,
            mode: result.gameProblem.mode,
            difficulty: result.gameProblem.difficulty,
            domainIds: result.gameProblem.domainIds,
            title: result.gameProblem.title,
            statement: result.gameProblem.statement,
            givenValues: result.gameProblem.givenValues,
            targetVariable: result.gameProblem.targetVariable,
            expectedAnswer: result.gameProblem.expectedAnswer,
            canonicalFormulaIds: result.gameProblem.canonicalFormulaIds,
            alternativePaths: result.gameProblem.alternativePaths,
            hints: result.gameProblem.hints,
            solutionSummary: result.gameProblem.solutionSummary,
            solutionSteps: result.gameProblem.solutionSteps ?? null,
            modelUsed: result.gameProblem.modelUsed ?? auth.model,
          });
        }
      } catch {
        // Non-fatal DB log error for chat-created custom problems
      }
    }

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Nie udało się uzyskać odpowiedzi AI.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
