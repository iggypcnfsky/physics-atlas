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
import type { Stage2Evaluation } from "@/types/physics";

const RequestSchema = z.object({
  problemId: z.string(),
  statement: z.string(),
  expectedAnswer: z.number(),
  targetUnit: z.string(),
  submittedValue: z.number(),
  submittedUnit: z.string().optional().default("SI"),
  nodes: z.array(
    z.object({
      instanceId: z.string(),
      formulaId: z.string(),
      targetVar: z.string(),
      manualSI: z.record(z.string(), z.number()),
    })
  ),
  links: z.array(
    z.object({
      id: z.string(),
      sourceNodeId: z.string(),
      sourceVar: z.string().optional(),
      targetNodeId: z.string(),
      targetVar: z.string(),
    })
  ),
});

export async function POST(req: NextRequest) {
  try {
    const body = RequestSchema.parse(await req.json());

    const expected = body.expectedAnswer;
    const submitted = body.submittedValue;
    const denom = Math.max(Math.abs(expected), 1e-12);
    const relError = Math.abs(submitted - expected) / denom;
    const isCorrect =
      Math.abs(expected) < 1e-12
        ? Math.abs(submitted) < 1e-6
        : relError <= 0.025;

    const relativeErrorPct = Number((relError * 100).toFixed(2));

    let feedback = isCorrect
      ? `Poprawny wynik i spójny model (błąd względny ${relativeErrorPct}%).`
      : `Wynik ${submitted} różni się od oczekiwanego ${expected} (${body.targetUnit}). Sprawdź jednostki wejściowe oraz połączenia zmiennych między nodami.`;

    const auth = resolveOpenRouterAuth(req);
    if (auth.apiKey && (!auth.usingServerKey || checkServerRateLimit(req))) {
      try {
        const graphSummary = body.nodes
          .map((n) => {
            const f = FORMULA_MAP[n.formulaId];
            return `- Node ${n.instanceId}: ${f?.name ?? n.formulaId}, wylicza=${n.targetVar}, wejścia=${JSON.stringify(n.manualSI)}`;
          })
          .join("\n");
        const linkSummary = body.links
          .map((l) =>
            l.sourceVar
              ? `- ${l.sourceNodeId}.${l.sourceVar} -> ${l.targetNodeId}.${l.targetVar}`
              : `- ${l.sourceNodeId} -> ${l.targetNodeId}.${l.targetVar}`
          )
          .join("\n");

        const aiCritique = await callOpenRouterJson<{ feedback: string }>({
          apiKey: auth.apiKey,
          model: auth.model,
          temperature: 0.25,
          systemPrompt: `Jesteś mentorem z fizyki. Oceń krótko (max 3 zdania po polsku) poprawność modelu obliczeniowego zbudowanego przez studenta oraz podpowiedz, jeśli jest błąd koncepcyjny lub jednostkowy. Zwróć JSON: { "feedback": "..." }.`,
          userPrompt: `Zadanie: ${body.statement}
Oczekiwana odpowiedź: ${expected} ${body.targetUnit}
Przesłana wartość: ${submitted} (${body.submittedUnit}), czy mieści się w tolerancji 2.5%: ${isCorrect ? "TAK" : "NIE"}
Nody studenta:
${graphSummary}
Połączenia:
${linkSummary || "(brak połączeń między nodami)"}`,
        });

        if (aiCritique.feedback) {
          feedback = aiCritique.feedback;
        }
      } catch {
        // Keep deterministic numeric feedback if AI call fails
      }
    }

    const evaluation: Stage2Evaluation = {
      isCorrect,
      relativeErrorPct,
      expectedAnswer: expected,
      submittedSI: submitted,
      feedback,
    };

    if (isDatabaseConfigured()) {
      try {
        await ensureSchema();
        const db = getDb();
        if (db) {
          await db.insert(attempts).values({
            id: `att2-${crypto.randomUUID().slice(0, 12)}`,
            problemId: body.problemId,
            selectedFormulaIds: body.nodes.map((n) => n.formulaId),
            stage1Verdict: "modeled",
            stage1Score: 100,
            stage1Feedback: "Etap modelowania",
            modelingGraph: {
              nodes: body.nodes.map((n) => ({
                ...n,
                position: { x: 0, y: 0 },
              })),
              links: body.links,
            },
            submittedValue: submitted,
            submittedUnit: body.submittedUnit,
            isCorrect,
            stage2Feedback: feedback,
          });
        }
      } catch {
        // Non-fatal DB log error
      }
    }

    return NextResponse.json({ evaluation });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Błąd podczas oceny modelu.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
