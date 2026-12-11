import { connection, NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/db";
import {
  DEFAULT_OPENROUTER_MODEL,
  RECOMMENDED_MODELS,
} from "@/lib/openrouter";

export async function GET() {
  await connection();
  return NextResponse.json({
    hasServerKey: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    hasDatabase: isDatabaseConfigured(),
    defaultModel:
      process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL,
    recommendedModels: RECOMMENDED_MODELS,
  });
}
