import type { CEFRLevel } from "../types/profile";
import type { Lesson, LevelCategory } from "../types/curriculum";

export type AssessmentScores = { overall_score: number; fluency_score: number; vocabulary_score: number; grammar_score: number; naturalness_score: number };
export type StudyStep = { kind: "review" | "lesson" | "conversation" | "listening"; title: string; reason: string; minutes: number; href: string };
const levels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export function lessonLevel(level: unknown): Exclude<LevelCategory, "EXAM_PREP"> {
  if (level === "B1+") return "B1";
  return levels.find((item) => item === level) ?? "B1";
}

export function assessmentRow(userId: string, report: { cefrLevel: CEFRLevel; overallScore: number; fluencyScore: number; vocabularyScore: number; grammarScore: number; naturalnessScore: number }) {
  return { user_id: userId, cefr_level: report.cefrLevel, overall_score: report.overallScore,
    fluency_score: report.fluencyScore, vocabulary_score: report.vocabularyScore,
    grammar_score: report.grammarScore, naturalness_score: report.naturalnessScore };
}

export function buildStudyPlan(input: { level: unknown; minutes: number; dueCount: number; lessons: Lesson[]; completed: string[]; scores?: AssessmentScores | null }): StudyStep[] {
  const budget = Number.isFinite(input.minutes) ? Math.max(5, Math.min(60, Math.floor(input.minutes))) : 20;
  let remaining = budget;
  const steps: StudyStep[] = [];
  function add(step: StudyStep) {
    if (step.minutes <= remaining && !steps.some((s) => s.kind === step.kind)) {
      steps.push(step);
      remaining -= step.minutes;
    }
  }
  const level = lessonLevel(input.level);
  const next = input.lessons.filter((l) => l.level === level && !input.completed.includes(l.id))
    .sort((a, b) => a.unit - b.unit || a.id.localeCompare(b.id))[0];
  const lesson: StudyStep | null = next ? { kind: "lesson", title: next.title, reason: "Próxima lição da sua trilha", minutes: next.durationMinutes,
    href: `/learn?level=${level}&lesson=${encodeURIComponent(next.id)}` } : null;
  if (input.dueCount > 0) add({ kind: "review", title: "Revisar vocabulário", reason: `${input.dueCount} palavras aguardam revisão`, minutes: Math.min(5, Math.max(2, Math.ceil(input.dueCount / 3))), href: "/vocabulary?review=due" });
  const scores = input.scores;
  const weak = scores ? ([ ["grammar", scores.grammar_score], ["vocabulary", scores.vocabulary_score], ["fluency", scores.fluency_score], ["naturalness", scores.naturalness_score] ] as const)
    .filter(([, score]) => typeof score === "number" && Number.isFinite(score) && score >= 1 && score <= 10)
    .sort((a, b) => a[1] - b[1])[0]?.[0] : undefined;
  if (weak === "grammar" && lesson) add({ ...lesson, reason: "Reforce a gramática indicada na última avaliação" });
  if (weak === "vocabulary") add({ kind: "review", title: "Praticar vocabulário", reason: "Vocabulário foi a menor nota na última avaliação", minutes: 5, href: "/vocabulary" });
  if (weak === "fluency" || weak === "naturalness") add({ kind: "conversation", title: "Praticar conversação", reason: "Reforce a fluência e a naturalidade", minutes: 5, href: "/talk" });
  if (lesson) add(lesson);
  if (remaining >= 5) add({ kind: "conversation", title: "Praticar conversação", reason: "Use o inglês em uma conversa guiada", minutes: Math.min(10, remaining), href: "/talk" });
  if (remaining >= 3) add({ kind: "listening", title: "Treinar escuta", reason: "Pratique compreensão com ditado", minutes: Math.min(5, remaining), href: "/progress?tab=listening" });
  return steps;
}
