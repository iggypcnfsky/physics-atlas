import { connection, NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { ensureSchema, getDb, isDatabaseConfigured } from "@/db";
import { attempts, problems } from "@/db/schema";

export async function GET() {
  await connection();
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      source: "local",
      problems: [],
      attempts: [],
      domainStats: {},
    });
  }

  try {
    await ensureSchema();
    const db = getDb();
    if (!db) {
      return NextResponse.json({
        source: "local",
        problems: [],
        attempts: [],
        domainStats: {},
      });
    }

    const recentProblems = await db
      .select()
      .from(problems)
      .orderBy(desc(problems.createdAt))
      .limit(100);

    const recentAttempts = await db
      .select()
      .from(attempts)
      .orderBy(desc(attempts.createdAt))
      .limit(50);

    const problemDomainMap = new Map(
      recentProblems.map((p) => [p.id, p.domainIds])
    );

    const domainStats: Record<
      string,
      { total: number; passed: number }
    > = {};

    for (const att of recentAttempts) {
      const domains = problemDomainMap.get(att.problemId) ?? [];
      for (const d of domains) {
        if (!domainStats[d]) domainStats[d] = { total: 0, passed: 0 };
        domainStats[d].total += 1;
        if (att.isCorrect || att.stage1Score >= 80) {
          domainStats[d].passed += 1;
        }
      }
    }

    return NextResponse.json({
      source: "postgres",
      problems: recentProblems,
      attempts: recentAttempts,
      domainStats,
    });
  } catch (err) {
    return NextResponse.json(
      {
        source: "local",
        problems: [],
        attempts: [],
        domainStats: {},
        warning:
          err instanceof Error
            ? err.message
            : "Nie udało się połączyć z bazą danych.",
      },
      { status: 200 }
    );
  }
}
