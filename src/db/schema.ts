import {
  pgTable,
  text,
  doublePrecision,
  boolean,
  integer,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import type { ProblemDiagramSpec } from "@/lib/diagram-spec";
import type {
  DomainId,
  ModelingNodeInstance,
  SolutionStepBlueprint,
  VariableLink,
} from "@/types/physics";

export const problems = pgTable("problems", {
  id: text("id").primaryKey(),
  mode: text("mode").notNull(), // "forward" | "reverse"
  difficulty: text("difficulty").notNull(),
  domainIds: jsonb("domain_ids").$type<DomainId[]>().notNull(),
  title: text("title").notNull(),
  statement: text("statement").notNull(),
  givenValues: jsonb("given_values")
    .$type<{ symbol: string; label: string; value: number; unit: string }[]>()
    .notNull(),
  targetVariable: jsonb("target_variable")
    .$type<{ symbol: string; label: string; unit: string }>()
    .notNull(),
  expectedAnswer: doublePrecision("expected_answer").notNull(),
  canonicalFormulaIds: jsonb("canonical_formula_ids")
    .$type<string[]>()
    .notNull(),
  alternativePaths: jsonb("alternative_paths")
    .$type<string[][]>()
    .notNull(),
  hints: jsonb("hints").$type<string[]>().notNull(),
  solutionSummary: text("solution_summary").notNull(),
  solutionSteps: jsonb("solution_steps").$type<SolutionStepBlueprint[] | null>(),
  diagram: jsonb("diagram").$type<ProblemDiagramSpec | null>(),
  isPublic: boolean("is_public").notNull().default(true),
  startEmpty: boolean("start_empty").notNull().default(false),
  modelUsed: text("model_used").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const attempts = pgTable("attempts", {
  id: text("id").primaryKey(),
  problemId: text("problem_id")
    .notNull()
    .references(() => problems.id, { onDelete: "cascade" }),
  selectedFormulaIds: jsonb("selected_formula_ids")
    .$type<string[]>()
    .notNull(),
  stage1Verdict: text("stage1_verdict").notNull(),
  stage1Score: integer("stage1_score").notNull(),
  stage1Feedback: text("stage1_feedback").notNull(),
  modelingGraph: jsonb("modeling_graph").$type<{
    nodes: ModelingNodeInstance[];
    links: VariableLink[];
  } | null>(),
  submittedValue: doublePrecision("submitted_value"),
  submittedUnit: text("submitted_unit"),
  isCorrect: boolean("is_correct"),
  stage2Feedback: text("stage2_feedback"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
