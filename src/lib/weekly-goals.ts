import type { AssessmentScores } from "./study-plan";
import { buildSkillRadar, getRadarSummary } from "./skill-radar";

export interface WeeklyGoals {
  lessonsTarget: number;
  assessmentsTarget: number;
  vocabularyTarget: number;
}

export const DEFAULT_WEEKLY_GOALS: WeeklyGoals = {
  lessonsTarget: 2,
  assessmentsTarget: 2,
  vocabularyTarget: 10,
};

export const WEEKLY_GOAL_LIMITS = {
  lessonsTarget: { min: 0, max: 30 },
  assessmentsTarget: { min: 0, max: 30 },
  vocabularyTarget: { min: 0, max: 200 },
} as const;

export interface WeekBounds {
  start: Date;
  end: Date;
  startKey: string;
  endKey: string;
  label: string;
}

export interface LessonProgressRow {
  lesson_id: string;
  is_completed?: boolean | null;
  completed_at?: string | null;
}

export interface VocabularyActivityRow {
  id?: string | null;
  word?: string | null;
  last_reviewed_at?: string | null;
}

export interface AssessmentHistoryRow extends AssessmentScores {
  created_at?: string | null;
}

export interface WeeklyGoalProgressItem {
  key: keyof WeeklyGoals;
  label: string;
  unit: string;
  note?: string;
  completed: number;
  target: number;
  percent: number;
  href: string;
}

export interface ScoreDelta {
  scope: "week" | "recent";
  comparedCount: number;
  overall: number;
  speaking: number | null;
  vocabulary: number | null;
  grammar: number | null;
}

export interface WeeklyRecommendation {
  focus: "review" | "conversation" | "lesson" | "balanced";
  title: string;
  reason: string;
  href: string;
}

export interface WeeklyReport {
  bounds: WeekBounds;
  hasAnyActivity: boolean;
  progress: WeeklyGoalProgressItem[];
  lessonsCompleted: number;
  assessmentsCompleted: number;
  vocabularyReviewed: number;
  scoreDelta: ScoreDelta | null;
  recommendation: WeeklyRecommendation;
}

function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatShortDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}`;
}

function isValidScore(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 10;
}

function assertGoalValue(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`Meta inválida para ${label}. Use um número inteiro entre ${min} e ${max}.`);
  }
  return value;
}

export function validateWeeklyGoals(input: Partial<WeeklyGoals>): WeeklyGoals {
  return {
    lessonsTarget: assertGoalValue(
      input.lessonsTarget,
      WEEKLY_GOAL_LIMITS.lessonsTarget.min,
      WEEKLY_GOAL_LIMITS.lessonsTarget.max,
      "lições"
    ),
    assessmentsTarget: assertGoalValue(
      input.assessmentsTarget,
      WEEKLY_GOAL_LIMITS.assessmentsTarget.min,
      WEEKLY_GOAL_LIMITS.assessmentsTarget.max,
      "avaliações"
    ),
    vocabularyTarget: assertGoalValue(
      input.vocabularyTarget,
      WEEKLY_GOAL_LIMITS.vocabularyTarget.min,
      WEEKLY_GOAL_LIMITS.vocabularyTarget.max,
      "palavras revisadas"
    ),
  };
}

export function normalizeWeeklyGoalsRow(row: {
  lessons_target?: number | null;
  assessments_target?: number | null;
  vocabulary_target?: number | null;
} | null | undefined): WeeklyGoals {
  if (!row) return { ...DEFAULT_WEEKLY_GOALS };
  try {
    return validateWeeklyGoals({
      lessonsTarget: row.lessons_target ?? DEFAULT_WEEKLY_GOALS.lessonsTarget,
      assessmentsTarget: row.assessments_target ?? DEFAULT_WEEKLY_GOALS.assessmentsTarget,
      vocabularyTarget: row.vocabulary_target ?? DEFAULT_WEEKLY_GOALS.vocabularyTarget,
    });
  } catch {
    return { ...DEFAULT_WEEKLY_GOALS };
  }
}

export function getWeekBounds(referenceDate: Date = new Date()): WeekBounds {
  if (!(referenceDate instanceof Date) || Number.isNaN(referenceDate.getTime())) {
    throw new RangeError("Data de referência inválida.");
  }

  const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const day = start.getDay(); // 0 = Sunday, 1 = Monday...
  const mondayOffset = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + mondayOffset);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);

  return {
    start,
    end,
    startKey: formatDateKey(start),
    endKey: formatDateKey(end),
    label: `${formatShortDate(start)} – ${formatShortDate(end)}`,
  };
}

export function isWithinWeek(isoDate: string | null | undefined, bounds: WeekBounds): boolean {
  if (!isoDate || typeof isoDate !== "string") return false;
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return false;
  return timestamp >= bounds.start.getTime() && timestamp <= bounds.end.getTime();
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function speakingScoreFromRow(row: AssessmentHistoryRow): number | null {
  const hasFluency = isValidScore(row.fluency_score);
  const hasNaturalness = isValidScore(row.naturalness_score);
  if (hasFluency && hasNaturalness) return (row.fluency_score + row.naturalness_score) / 2;
  if (hasFluency) return row.fluency_score;
  if (hasNaturalness) return row.naturalness_score;
  return null;
}

function computeScoreDelta(
  allAssessments: AssessmentHistoryRow[],
  weekAssessments: AssessmentHistoryRow[]
): ScoreDelta | null {
  const validWeek = weekAssessments
    .filter((row) => isValidScore(row.overall_score) && !!row.created_at && !Number.isNaN(Date.parse(row.created_at)))
    .sort((a, b) => Date.parse(a.created_at!) - Date.parse(b.created_at!));

  const validAll = allAssessments
    .filter((row) => isValidScore(row.overall_score) && !!row.created_at && !Number.isNaN(Date.parse(row.created_at)))
    .sort((a, b) => Date.parse(a.created_at!) - Date.parse(b.created_at!));

  const usingWeek = validWeek.length >= 2;
  const pool = usingWeek ? validWeek : validAll;
  if (pool.length < 2) return null;

  const first = usingWeek ? pool[0] : pool[pool.length - 2];
  const last = pool[pool.length - 1];

  const firstSpeaking = speakingScoreFromRow(first);
  const lastSpeaking = speakingScoreFromRow(last);

  return {
    scope: usingWeek ? "week" : "recent",
    comparedCount: pool.length,
    overall: roundOneDecimal(last.overall_score - first.overall_score),
    speaking:
      firstSpeaking !== null && lastSpeaking !== null
        ? roundOneDecimal(lastSpeaking - firstSpeaking)
        : null,
    vocabulary:
      isValidScore(first.vocabulary_score) && isValidScore(last.vocabulary_score)
        ? roundOneDecimal(last.vocabulary_score - first.vocabulary_score)
        : null,
    grammar:
      isValidScore(first.grammar_score) && isValidScore(last.grammar_score)
        ? roundOneDecimal(last.grammar_score - first.grammar_score)
        : null,
  };
}

function computePercent(completed: number, target: number): number {
  if (target <= 0) return completed > 0 ? 100 : 0;
  return Math.min(100, Math.round((completed / target) * 100));
}

function buildWeeklyRecommendation(input: {
  dueCount: number;
  recentAssessments: AssessmentHistoryRow[];
  lessonsCompleted: number;
  goals: WeeklyGoals;
}): WeeklyRecommendation {
  const dueCount = Math.max(0, Number.isFinite(input.dueCount) ? Math.floor(input.dueCount) : 0);
  if (dueCount >= 3) {
    return {
      focus: "review",
      title: "Priorize suas revisões de vocabulário",
      reason: `Você tem ${dueCount} palavras pendentes de revisão no SRS.`,
      href: "/vocabulary?review=due",
    };
  }

  const radarSummary = getRadarSummary(buildSkillRadar(input.recentAssessments.slice(0, 5)));
  if (radarSummary.weakest) {
    if (radarSummary.weakest.key === "grammar") {
      return {
        focus: "lesson",
        title: "Reforce gramática nesta semana",
        reason: `Gramática foi a menor média medida recentemente (${radarSummary.weakest.score}%).`,
        href: "/learn",
      };
    }
    if (radarSummary.weakest.key === "vocabulary") {
      return {
        focus: "review",
        title: "Amplie seu vocabulário ativo",
        reason: `Vocabulário foi a menor média medida recentemente (${radarSummary.weakest.score}%).`,
        href: "/vocabulary",
      };
    }
    return {
      focus: "conversation",
      title: "Pratique conversação guiada",
      reason: `Speaking foi a menor média medida recentemente (${radarSummary.weakest.score}%).`,
      href: "/talk",
    };
  }

  if (input.lessonsCompleted < input.goals.lessonsTarget) {
    return {
      focus: "lesson",
      title: "Avance na sua trilha de lições",
      reason: "Você ainda não possui avaliações nesta semana — concluir uma lição é um ótimo começo.",
      href: "/learn",
    };
  }

  return {
    focus: "balanced",
    title: "Faça uma conversa avaliada",
    reason: "Finalize uma sessão em /talk para gerar notas reais de fala, vocabulário e gramática.",
    href: "/talk",
  };
}

export function buildWeeklyReport(input: {
  goals?: WeeklyGoals;
  bounds: WeekBounds;
  lessons?: LessonProgressRow[] | null;
  vocabulary?: VocabularyActivityRow[] | null;
  assessments?: AssessmentHistoryRow[] | null;
  dueCount?: number;
}): WeeklyReport {
  const goals = input.goals ?? DEFAULT_WEEKLY_GOALS;
  const lessons = input.lessons ?? [];
  const vocabulary = input.vocabulary ?? [];
  const assessments = input.assessments ?? [];

  const completedLessonIds = new Set<string>();
  for (const row of lessons) {
    if (!row || row.is_completed !== true || !row.lesson_id) continue;
    if (isWithinWeek(row.completed_at, input.bounds)) {
      completedLessonIds.add(row.lesson_id);
    }
  }

  const reviewedVocabIds = new Set<string>();
  for (const row of vocabulary) {
    if (!row || !isWithinWeek(row.last_reviewed_at, input.bounds)) continue;
    const key = row.id || row.word || row.last_reviewed_at!;
    reviewedVocabIds.add(key);
  }

  const weekAssessments = assessments.filter(
    (row) => row && isWithinWeek(row.created_at, input.bounds)
  );

  const lessonsCompleted = completedLessonIds.size;
  const assessmentsCompleted = weekAssessments.length;
  const vocabularyReviewed = reviewedVocabIds.size;

  const progress: WeeklyGoalProgressItem[] = [
    {
      key: "lessonsTarget",
      label: "Lições finalizadas",
      unit: "lições",
      completed: lessonsCompleted,
      target: goals.lessonsTarget,
      percent: computePercent(lessonsCompleted, goals.lessonsTarget),
      href: "/learn",
    },
    {
      key: "assessmentsTarget",
      label: "Conversas avaliadas",
      unit: "avaliações",
      completed: assessmentsCompleted,
      target: goals.assessmentsTarget,
      percent: computePercent(assessmentsCompleted, goals.assessmentsTarget),
      href: "/talk",
    },
    {
      key: "vocabularyTarget",
      label: "Palavras revisadas",
      unit: "palavras",
      note: "Conta palavras distintas cuja última revisão ocorreu nesta semana.",
      completed: vocabularyReviewed,
      target: goals.vocabularyTarget,
      percent: computePercent(vocabularyReviewed, goals.vocabularyTarget),
      href: "/vocabulary?review=due",
    },
  ];

  const sortedRecent = [...assessments]
    .filter((row) => row && !!row.created_at && !Number.isNaN(Date.parse(row.created_at)))
    .sort((a, b) => Date.parse(b.created_at!) - Date.parse(a.created_at!));

  return {
    bounds: input.bounds,
    hasAnyActivity: lessonsCompleted > 0 || assessmentsCompleted > 0 || vocabularyReviewed > 0,
    progress,
    lessonsCompleted,
    assessmentsCompleted,
    vocabularyReviewed,
    scoreDelta: computeScoreDelta(assessments, weekAssessments),
    recommendation: buildWeeklyRecommendation({
      dueCount: input.dueCount ?? 0,
      recentAssessments: sortedRecent,
      lessonsCompleted,
      goals,
    }),
  };
}
