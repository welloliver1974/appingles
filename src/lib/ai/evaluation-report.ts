import type { EvaluationReport } from "@/types/conversation";

const levels = new Set(["A1", "A2", "B1", "B1+", "B2", "C1", "C2"]);
const scores = ["overallScore", "fluencyScore", "vocabularyScore", "grammarScore", "naturalnessScore", "confidenceScore"] as const;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 4000;
}

function list(value: unknown, valid: (item: unknown) => boolean): boolean {
  return Array.isArray(value) && value.length <= 30 && value.every(valid);
}

function fields(value: unknown, keys: string[]): boolean {
  return record(value) && keys.every((key) => text(value[key]));
}

export function parseEvaluationReport(content: string): EvaluationReport {
  if (content.length > 100000) throw new Error("Invalid evaluation");
  const value: unknown = JSON.parse(content);
  if (!record(value) || typeof value.cefrLevel !== "string" || !levels.has(value.cefrLevel) ||
    !scores.every((key) => typeof value[key] === "number" && Number.isFinite(value[key]) && value[key] >= 1 && value[key] <= 10) ||
    !text(value.feedbackPt) || !list(value.strengths, text) || !list(value.improvements, text) ||
    !list(value.sentenceCorrections, (item) => fields(item, ["original", "suggested", "explanationPt"])) ||
    !list(value.vocabularyToSave, (item) => fields(item, ["word", "phoneticIpa", "translationPt", "exampleEn"]))) {
    throw new Error("Invalid evaluation");
  }
  return value as unknown as EvaluationReport;
}
