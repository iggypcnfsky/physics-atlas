import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ensureSchema, getDb, isDatabaseConfigured } from "@/db";
import { problems } from "@/db/schema";
import { sanitizeDiagramSpec } from "@/lib/diagram-spec";
import {
  callOpenRouterJson,
  checkServerRateLimit,
  resolveOpenRouterAuth,
} from "@/lib/openrouter";

const RequestSchema = z.object({
  problemId: z.string().min(1).max(200).optional(),
  title: z.string().min(1).max(300),
  statement: z.string().min(1).max(4000),
  givenValues: z
    .array(
      z.object({
        symbol: z.string(),
        label: z.string(),
        value: z.number(),
        unit: z.string(),
      })
    )
    .optional()
    .default([]),
  targetVariable: z
    .object({
      symbol: z.string(),
      label: z.string(),
      unit: z.string(),
    })
    .optional(),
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

    const systemPrompt = `Tworzysz bardzo czyste, uproszczone schematy fizyczne (w stylu podręcznika akademickiego / 3Blue1Brown) do zadań z fizyki.
Zwracasz WYŁĄCZNIE czysty obiekt JSON opisujący rysunek na układzie współrzędnych 400 × 240 (bezpieczny obszar: x od 45 do 355, y od 35 do 205; oś Y rośnie w DÓŁ).

Dostępne typy elementów w tablicy "elements" (użyj 6–16 elementów, zachowaj dużo wolnej przestrzeni i czytelność):
1. "ground": {"type":"ground","x1":45,"y1":190,"x2":355,"y2":190,"hatchSide":"below"} // hatchSide: "below" | "above" | "left" | "right"
2. "incline": {"type":"incline","x1":65,"y1":190,"x2":310,"y2":190,"x3":310,"y3":90,"angleLabel":"α = 30°"} // trójkąt równi pochyłej
3. "box": {"type":"box","x":200,"y":160,"width":52,"height":38,"rotation":0,"label":"m","fill":"soft"} // x,y = ŚRODEK prostokąta! fill: "none" | "soft" | "solid"
4. "circle": {"type":"circle","cx":200,"cy":120,"r":22,"label":"m","fill":"soft"} // kulka, koło, bloczek, elektron, ładunek
5. "spring": {"type":"spring","x1":60,"y1":130,"x2":170,"y2":130,"coils":7,"width":16,"label":"k = ?"} // sprężyna
6. "line": {"type":"line","x1":60,"y1":50,"x2":200,"y2":50,"dashed":true,"muted":true,"label":"h"} // linka, pręt, oś, wymiar, poziom odniesienia
7. "arrow": {"type":"arrow","x1":200,"y1":160,"x2":265,"y2":160,"label":"v","dashed":false,"doubleEnded":false,"emphasis":"primary"} // wektor siły/prędkości/przyspieszenia lub wymiar doubleEnded=true
8. "curve": {"type":"curve","x1":80,"y1":170,"cx":190,"cy":40,"x2":310,"y2":170,"dashed":true,"arrowEnd":true,"label":"tor ruchu"} // łuk, rzut ukośny, obrót
9. "label": {"type":"label","x":200,"y":40,"text":"tekst","align":"center","muted":false}

ZASADY RYSUNKU:
- Używaj czytelnych znaków Unicode w etykietach (np. v₀, α = 30°, E_k = ?, ω, Δx, F_g) — NIE wstawiaj surowego LaTeXa z ukośnikami (\\frac, \\alpha).
- NIE zdradzaj końcowej odpowiedzi liczbowej! Szukaną wielkość oznacz jako " = ?" lub samym symbolem.
- Dbaj o spójność geometryczną: blok na podłożu y=190 o wysokości height=36 powinien mieć środek y = 190 - 18 = 172; sprężyna przy ścianie x=50 powinna zaczynać się dokładnie w x1=50 i kończyć na brzegu masy.

Przykład 1 (oscylator poziomy):
{"caption":"Masa m na sprężynie o szukanej stałej k","elements":[{"type":"ground","x1":55,"y1":55,"x2":55,"y2":175,"hatchSide":"left"},{"type":"ground","x1":55,"y1":175,"x2":345,"y2":175,"hatchSide":"below"},{"type":"spring","x1":55,"y1":150,"x2":185,"y2":150,"coils":7,"width":16,"label":"k = ?"},{"type":"box","x":215,"y":150,"width":60,"height":46,"label":"m = 2.5 kg","fill":"soft"},{"type":"arrow","x1":215,"y1":115,"x2":280,"y2":115,"label":"x = 2 cm","doubleEnded":true,"emphasis":"secondary"}]}

Przykład 2 (ruch po równi lub rzut/obwód — użyj właściwych elementów dla kontekstu zadania):
{"caption":"Klocek zsuwa się po równi pochyłej","elements":[{"type":"incline","x1":70,"y1":195,"x2":315,"y2":195,"x3":315,"y3":90,"angleLabel":"α = 30°"},{"type":"box","x":205,"y":124,"width":46,"height":30,"rotation":-23,"label":"m","fill":"soft"},{"type":"arrow","x1":205,"y1":124,"x2":150,"y2":148,"label":"a = ?","emphasis":"primary"},{"type":"arrow","x1":205,"y1":124,"x2":205,"y2":178,"label":"mg","emphasis":"secondary"}]}

Zwróć wyłącznie czysty JSON: {"caption":"...","elements":[...]}.`;

    const givenText = body.givenValues
      .map((gv) => `${gv.symbol} (${gv.label}) = ${gv.value} ${gv.unit}`)
      .join(", ");
    const targetText = body.targetVariable
      ? `${body.targetVariable.symbol} (${body.targetVariable.label}) [${body.targetVariable.unit}]`
      : "szukana wielkość z treści";

    const userPrompt = `Narysuj uproszczony, przejrzysty schemat fizyczny dla zadania:
Tytuł: ${body.title}
Treść: ${body.statement}
Dane: ${givenText || "patrz treść"}
Szukane: ${targetText}`;

    const raw = await callOpenRouterJson<unknown>({
      apiKey: auth.apiKey,
      model: auth.model,
      systemPrompt,
      userPrompt,
      temperature: 0.25,
    });

    const diagram = sanitizeDiagramSpec(raw);

    if (body.problemId && isDatabaseConfigured()) {
      try {
        await ensureSchema();
        const db = getDb();
        if (db) {
          await db
            .update(problems)
            .set({ diagram })
            .where(eq(problems.id, body.problemId));
        }
      } catch {
        // Non-fatal: return diagram even if DB persistence fails
      }
    }

    return NextResponse.json({ diagram });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Nie udało się wygenerować schematu zadania.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
