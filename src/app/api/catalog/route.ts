import { connection, NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { ensureSchema, getDb, isDatabaseConfigured } from "@/db";
import { problems } from "@/db/schema";
import { pickCatalogProblem } from "@/lib/catalog";
import type { DomainId, GeneratedProblem } from "@/types/physics";

export async function GET(req: NextRequest) {
  await connection();
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      source: "local",
      totalCount: 0,
      problems: [],
      problem: null,
    });
  }

  try {
    await ensureSchema();
    const db = getDb();
    if (!db) {
      return NextResponse.json({
        source: "local",
        totalCount: 0,
        problems: [],
        problem: null,
      });
    }

    const domainParam = req.nextUrl.searchParams.get("domain")?.trim() || "";
    const randomParam = req.nextUrl.searchParams.get("random")?.trim() || "";
    const excludeId = req.nextUrl.searchParams.get("excludeId")?.trim() || "";

    const rows = await db
      .select()
      .from(problems)
      .where(eq(problems.isPublic, true))
      .orderBy(desc(problems.createdAt))
      .limit(100);

    const typedRows = rows as unknown as GeneratedProblem[];
    const filtered = domainParam
      ? typedRows.filter((p) => p.domainIds.includes(domainParam as DomainId))
      : typedRows;

    if (randomParam === "1" || randomParam === "true") {
      return NextResponse.json({
        source: "postgres",
        totalCount: filtered.length,
        problem: pickCatalogProblem(filtered, excludeId),
      });
    }

    return NextResponse.json({
      source: "postgres",
      totalCount: filtered.length,
      problems: filtered,
    });
  } catch (err) {
    return NextResponse.json(
      {
        source: "local",
        totalCount: 0,
        problems: [],
        problem: null,
        warning:
          err instanceof Error
            ? err.message
            : "Nie udało się pobrać katalogu zadań.",
      },
      { status: 200 }
    );
  }
}
