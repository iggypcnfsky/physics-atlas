import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

let poolInstance: Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function getDb() {
  if (!isDatabaseConfigured()) return null;
  if (!poolInstance) {
    poolInstance = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
    });
  }
  return drizzle(poolInstance, { schema });
}

export async function ensureSchema(): Promise<void> {
  if (!isDatabaseConfigured()) return;
  if (!poolInstance) {
    getDb();
  }
  if (!poolInstance) return;

  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await poolInstance!.query(`
        CREATE TABLE IF NOT EXISTS problems (
          id TEXT PRIMARY KEY,
          mode TEXT NOT NULL,
          difficulty TEXT NOT NULL,
          domain_ids JSONB NOT NULL,
          title TEXT NOT NULL,
          statement TEXT NOT NULL,
          given_values JSONB NOT NULL,
          target_variable JSONB NOT NULL,
          expected_answer DOUBLE PRECISION NOT NULL,
          canonical_formula_ids JSONB NOT NULL,
          alternative_paths JSONB NOT NULL,
          hints JSONB NOT NULL,
          solution_summary TEXT NOT NULL,
          solution_steps JSONB,
          diagram JSONB,
          is_public BOOLEAN NOT NULL DEFAULT TRUE,
          start_empty BOOLEAN NOT NULL DEFAULT FALSE,
          model_used TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await poolInstance!.query(`
        ALTER TABLE problems ADD COLUMN IF NOT EXISTS solution_steps JSONB;
      `);
      await poolInstance!.query(`
        ALTER TABLE problems ADD COLUMN IF NOT EXISTS diagram JSONB;
      `);
      await poolInstance!.query(`
        ALTER TABLE problems ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE;
      `);
      await poolInstance!.query(`
        ALTER TABLE problems ADD COLUMN IF NOT EXISTS start_empty BOOLEAN NOT NULL DEFAULT FALSE;
      `);
      await poolInstance!.query(`
        CREATE TABLE IF NOT EXISTS attempts (
          id TEXT PRIMARY KEY,
          problem_id TEXT NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
          selected_formula_ids JSONB NOT NULL,
          stage1_verdict TEXT NOT NULL,
          stage1_score INTEGER NOT NULL,
          stage1_feedback TEXT NOT NULL,
          modeling_graph JSONB,
          submitted_value DOUBLE PRECISION,
          submitted_unit TEXT,
          is_correct BOOLEAN,
          stage2_feedback TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }

  return schemaReadyPromise;
}
