import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FORMULA_MAP } from "@/data/formulas";
import { ensureSchema, getDb, isDatabaseConfigured } from "@/db";
import { attempts } from "@/db/schema";
import {
  callOpenRouterJson,
  checkServerRateLimit,
  resolveOpenRouterAuth,
} from "@/lib/openrouter";
import type { Stage1Evaluation } from "@/types/physics";

const RequestSchema = z.object({
  problemId: z.string(),
  statement: z.string(),
  selectedFormulaIds: z.array(z.string()),
  canonicalFormulaIds: z.array(z.string()),
  alternativePaths: z.array(z.array(z.string())).optional().default([]),
});

function setEquals(a: string[], b: string[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  if (sa.size !== sb.size) return false;
  for (const item of sa) {
    if (!sb.has(item)) return false;
  }
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const body = RequestSchema.parse(await req.json());
    const selected = Array.from(
      new Set(body.selectedFormulaIds.filter((id) => Boolean(FORMULA_MAP[id])))
    );
    const canonical = Array.from(
      new Set(body.canonicalFormulaIds.filter((id) => Boolean(FORMULA_MAP[id])))
    );

    let evaluation: Stage1Evaluation;

    if (selected.length === 0) {
      evaluation = {
        verdict: "incorrect",
        score: 0,
        matchedIds: [],
        missingIds: canonical,
        extraIds: [],
        feedback: "Nie zaznaczono żadnych wzorów na mapie.",
        acceptedPathIds: canonical,
      };
    } else if (setEquals(selected, canonical)) {
      evaluation = {
        verdict: "exact",
        score: 100,
        matchedIds: selected,
        missingIds: [],
        extraIds: [],
        feedback:
          "Świetnie — wybrano dokładnie kanoniczny zestaw wzorów potrzebny do rozwiązania zadania.",
        acceptedPathIds: canonical,
      };
    } else {
      const matchedAlt = body.alternativePaths.find((alt) =>
        setEquals(selected, alt)
      );

      if (matchedAlt) {
        evaluation = {
          verdict: "alternative",
          score: 100,
          matchedIds: selected,
          missingIds: [],
          extraIds: [],
          feedback:
            "Alternatywna poprawna ścieżka! Ten zestaw wzorów pozwala w pełni rozwiązać problem inną metodą.",
          acceptedPathIds: matchedAlt,
        };
      } else {
        // Check with OpenRouter if key is available (for unseen valid alternative paths or nuanced feedback)
        const auth = resolveOpenRouterAuth(req);
        let aiResult: {
          isValidAlternative?: boolean;
          feedback?: string;
        } | null = null;

        if (
          auth.apiKey &&
          (!auth.usingServerKey || checkServerRateLimit(req))
        ) {
          try {
            const describe = (ids: string[]) =>
              ids
                .map((id) => {
                  const f = FORMULA_MAP[id];
                  return `${f.id} (${f.name}: ${f.forms[f.defaultTarget].latex})`;
                })
                .join("; ");

            aiResult = await callOpenRouterJson<{
              isValidAlternative: boolean;
              feedback: string;
            }>({
              apiKey: auth.apiKey,
              model: auth.model,
              temperature: 0.2,
              systemPrompt: `Oceniasz dobór wzorów fizycznych do zadania (po polsku, krótko i rzeczowo, max 2 zdania).
Zwróć JSON: { "isValidAlternative": boolean, "feedback": "..." }.`,
              userPrompt: `Treść zadania: ${body.statement}
Wzory kanoniczne: ${describe(canonical)}
Wzory wybrane przez studenta: ${describe(selected)}
Czy wybrane wzory pozwalają poprawnie rozwiązać zadanie (np. podejście energetyczne zamiast kinematyki)? Jeśli nie, podpowiedz czego brakuje lub co jest zbędne bez podawania gotowych ID.`,
            });
          } catch {
            aiResult = null;
          }
        }

        if (aiResult?.isValidAlternative) {
          evaluation = {
            verdict: "alternative",
            score: 100,
            matchedIds: selected,
            missingIds: [],
            extraIds: [],
            feedback:
              aiResult.feedback ||
              "Poprawna alternatywna ścieżka modelowania — przejdź do połączenia zmiennych.",
            acceptedPathIds: selected,
          };
        } else {
          const canonSet = new Set(canonical);
          const selSet = new Set(selected);
          const matchedIds = selected.filter((id) => canonSet.has(id));
          const missingIds = canonical.filter((id) => !selSet.has(id));
          const extraIds = selected.filter((id) => !canonSet.has(id));
          const ratio =
            canonical.length > 0
              ? (matchedIds.length - extraIds.length * 0.25) / canonical.length
              : 0;
          const score = Math.max(0, Math.min(95, Math.round(ratio * 100)));

          evaluation = {
            verdict: matchedIds.length > 0 ? "partial" : "incorrect",
            score,
            matchedIds,
            missingIds,
            extraIds,
            feedback:
              aiResult?.feedback ||
              (matchedIds.length > 0
                ? `Trafiono ${matchedIds.length} z ${canonical.length} wzorów kanonicznych. Sprawdź brakujące ogniwa lub zbędne karty.`
                : "Wybrane wzory nie prowadzą jeszcze do rozwiązania tego zadania — spróbuj przyjrzeć się danym i szukanej wielkości."),
            acceptedPathIds: canonical,
          };
        }
      }
    }

    if (isDatabaseConfigured()) {
      try {
        await ensureSchema();
        const db = getDb();
        if (db) {
          await db.insert(attempts).values({
            id: `att-${crypto.randomUUID().slice(0, 12)}`,
            problemId: body.problemId,
            selectedFormulaIds: selected,
            stage1Verdict: evaluation.verdict,
            stage1Score: evaluation.score,
            stage1Feedback: evaluation.feedback,
          });
        }
      } catch {
        // Non-fatal if problemId wasn't stored in Postgres (e.g. created offline)
      }
    }

    return NextResponse.json({ evaluation });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Błąd podczas oceny doboru wzorów.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
