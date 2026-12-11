import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DOMAINS } from "@/data/domains";
import { FORMULA_MAP, getFormulaCatalogSummary } from "@/data/formulas";
import { ensureSchema, getDb, isDatabaseConfigured } from "@/db";
import { problems } from "@/db/schema";
import {
  ATLAS_ACTIONS_END,
  ATLAS_ACTIONS_START,
  createSentinelSplitter,
} from "@/lib/chat-stream";
import {
  checkServerRateLimit,
  extractJsonObject,
  openOpenRouterChatStream,
  resolveOpenRouterAuth,
} from "@/lib/openrouter";
import {
  sanitizeAtlasChatActions,
  type RawAIChatActionsPayload,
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

function formatSseEvent(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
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
Rozmawiasz z użytkownikiem po polsku, pomagasz zrozumieć prawa fizyki, dobierać wzory z mapy oraz zamieniać własne (custom) lub proponowane zadania w interaktywne modele na Stole Modelowania.

Kontekst mapy użytkownika w tej chwili:
- Zaznaczone wzory na mapie: ${selectedContext || "brak"}
- Aktualnie podglądany wzór: ${focusedFormula ? `${focusedFormula.id} (${focusedFormula.name})` : "brak"}

Dostępne działy fizyki (focusDomainId):
${domainsSummary}

Pełny katalog wzorów (UŻYWAJ WYŁĄCZNIE DOKŁADNYCH id z tego katalogu):
${catalog}

FORMAT ODPOWIEDZI (BARDZO WAŻNE):
1. Najpierw napisz czytelnie odpowiedź dla użytkownika w formacie **Markdown + LaTeX**:
   - Używaj nagłówków \`###\`, wypunktowań \`-\` / \`1.\`, pogrubień \`**...**\`, krótkich cytatów \`>\` oraz wzorów LaTeX inline \`$...$\` i blokowych \`$$...$$\`.
   - Jeśli użytkownik wkleił zadanie do przećwiczenia, wskaż sens fizyczny i wzory z mapy, ale NIE zdradzaj od razu końcowej liczby, chyba że wyraźnie o nią prosi.
2. Gdy skończysz całą odpowiedź Markdown, na samym końcu dołącz DOKŁADNIE taki blok akcji (bez żadnych komentarzy po nim):
${ATLAS_ACTIONS_START}
{
  "highlightFormulaIds": ["id-1", "id-2"],
  "zoomTo": "formulas",
  "focusDomainId": null,
  "gameProblem": null,
  "actions": [
    {
      "type": "generate_game",
      "label": "Zrób zadanie w stole modelowym",
      "formulaIds": ["id-1", "id-2"],
      "blindSelection": true
    }
  ]
}
${ATLAS_ACTIONS_END}

ZASADY BLOKU AKCJI (JSON w środku ${ATLAS_ACTIONS_START}...${ATLAS_ACTIONS_END}):
- "highlightFormulaIds": tablica dokładnych id wzorów z katalogu omawianych w odpowiedzi (w logicznej kolejności).
- "zoomTo":
  - "formulas": gdy pokazujesz konkretne wzory (frontend podświetli je, wygasi resztę i płynnie przybliży kamerę).
  - "domain": gdy wskazujesz cały dział (wtedy podaj poprawne "focusDomainId").
  - "none": gdy dopytujesz/wyjaśniasz bez zmiany widoku mapy.
- "actions": maksymalnie 3–4 kontekstowe, konkretne przyciski po polsku dopasowane do Twojej propozycji w rozmowie:
  1. \`{"type":"open_game","label":"Otwórz to zadanie w trybie gry","problem":{...pełny obiekt zadania...},"startEmpty":true}\` — ZAWSZE gdy użytkownik podał własne zadanie lub od razu ułożyłeś kompletne zadanie liczbowe w rozmowie.
  2. \`{"type":"generate_game","label":"Zrób zadanie z tych wzorów w stole modelowym","formulaIds":["id-1","id-2"],"blindSelection":true}\` — gdy omawiasz wzory/zjawisko i proponujesz przećwiczenie ich w trybie gry lub gdy zachęcasz do wygenerowania nowego zadania na tych wzorach.
  3. \`{"type":"focus_formulas","label":"Przybliż te wzory na mapie","formulaIds":["id-1","id-2"]}\` lub \`{"type":"focus_domain","label":"Pokaż dział: Mechanika płynów","domainId":"fluids"}\` — nawigacja po mapie.
  4. \`{"type":"select_formulas","label":"Zaznacz te wzory do generatora","formulaIds":["id-1","id-2"]}\` — zaznaczenie wskazanych kart na mapie.
  5. \`{"type":"ask_prompt","label":"Pokaż wyprowadzenie krok po kroku","prompt":"Wyprowadź ten wzór krok po kroku."}\` — sensowna kontynuacja rozmowy (opcjonalnie).
- Gdy dodajesz "gameProblem" lub akcję "open_game", podaj w obiekcie zadania:
  {
    "title": "krótki tytuł",
    "statement": "treść zadania z danymi liczbowymi",
    "difficulty": "inżynierski",
    "givenValues": [{"symbol": "m", "label": "masa", "value": 4, "unit": "kg"}],
    "targetVariable": {"symbol": "E_k", "label": "energia kinetyczna", "unit": "J"},
    "expectedAnswer": 200,
    "canonicalFormulaIds": ["id-1", "id-2"],
    "alternativePaths": [],
    "hints": ["Wskazówka 1", "Wskazówka 2"],
    "solutionSummary": "Krótkie podsumowanie rozwiązania",
    "solutionSteps": [
      {
        "formulaId": "id-1",
        "targetVar": "dokladne_id_zmiennej",
        "inputsSI": {"inna_zmienna": 10},
        "linksFrom": [],
        "explanation": "Krok 1: wyjaśnienie."
      }
    ]
  }
  W "solutionSteps" wszystkie wartości w "inputsSI" podawaj wyłącznie w bazowych jednostkach SI, a powiązania między krokami w "linksFrom": [{"fromStepIndex": 0, "targetVar": "id_zmiennej_docelowej"}].`;

    const recentMessages = body.messages.slice(-16);

    const upstreamRes = await openOpenRouterChatStream({
      apiKey: auth.apiKey,
      model: auth.model,
      systemPrompt,
      messages: recentMessages,
      temperature: 0.35,
      signal: req.signal,
    });

    const reader = upstreamRes.body!.getReader();
    const decoder = new TextDecoder();
    const splitter = createSentinelSplitter(
      ATLAS_ACTIONS_START,
      ATLAS_ACTIONS_END
    );

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let sseLineBuffer = "";
        let sentActionStatus = false;

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            sseLineBuffer += decoder.decode(value, { stream: true });
            const lines = sseLineBuffer.split("\n");
            sseLineBuffer = lines.pop() ?? "";

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line || !line.startsWith("data:")) continue;
              const dataStr = line.slice(5).trim();
              if (dataStr === "[DONE]") continue;

              let parsed: {
                error?: { message?: string };
                choices?: { delta?: { content?: string } }[];
              };
              try {
                parsed = JSON.parse(dataStr) as typeof parsed;
              } catch {
                continue;
              }

              if (parsed.error?.message) {
                throw new Error(parsed.error.message);
              }

              const deltaContent = parsed.choices?.[0]?.delta?.content;
              if (!deltaContent) continue;

              const { visible, enteredActions } = splitter.push(deltaContent);
              if (visible) {
                controller.enqueue(
                  formatSseEvent({ type: "delta", text: visible })
                );
              }
              if (enteredActions && !sentActionStatus) {
                sentActionStatus = true;
                controller.enqueue(
                  formatSseEvent({
                    type: "status",
                    text: "Przygotowuję wzory i przyciski akcji...",
                  })
                );
              }
            }
          }

          const { visible: tailVisible, actionsRaw } = splitter.flush();
          if (tailVisible) {
            controller.enqueue(
              formatSseEvent({ type: "delta", text: tailVisible })
            );
          }

          let rawActionsPayload: RawAIChatActionsPayload = {};
          if (actionsRaw) {
            try {
              rawActionsPayload =
                extractJsonObject<RawAIChatActionsPayload>(actionsRaw);
            } catch {
              rawActionsPayload = {};
            }
          }

          const sanitizedActions = sanitizeAtlasChatActions(
            rawActionsPayload,
            auth.model
          );

          const openGameAction = sanitizedActions.actions.find(
            (a) => a.type === "open_game"
          );
          const probToPersist =
            sanitizedActions.gameProblem ??
            (openGameAction && openGameAction.type === "open_game"
              ? openGameAction.problem
              : null);

          if (probToPersist && isDatabaseConfigured()) {
            try {
              await ensureSchema();
              const db = getDb();
              if (db) {
                await db.insert(problems).values({
                  id: probToPersist.id,
                  mode: probToPersist.mode,
                  difficulty: probToPersist.difficulty,
                  domainIds: probToPersist.domainIds,
                  title: probToPersist.title,
                  statement: probToPersist.statement,
                  givenValues: probToPersist.givenValues,
                  targetVariable: probToPersist.targetVariable,
                  expectedAnswer: probToPersist.expectedAnswer,
                  canonicalFormulaIds: probToPersist.canonicalFormulaIds,
                  alternativePaths: probToPersist.alternativePaths,
                  hints: probToPersist.hints,
                  solutionSummary: probToPersist.solutionSummary,
                  solutionSteps: probToPersist.solutionSteps ?? null,
                  modelUsed: probToPersist.modelUsed ?? auth.model,
                });
              }
            } catch {
              // Non-fatal DB log error
            }
          }

          controller.enqueue(
            formatSseEvent({ type: "actions", payload: sanitizedActions })
          );
          controller.enqueue(formatSseEvent({ type: "done" }));
          controller.close();
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : "Przerwano strumieniowanie odpowiedzi AI.";
          controller.enqueue(formatSseEvent({ type: "error", message }));
          controller.close();
        } finally {
          reader.releaseLock();
        }
      },
      cancel() {
        void reader.cancel();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Nie udało się uzyskać odpowiedzi AI.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
