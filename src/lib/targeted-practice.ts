import type { Lesson } from "../types/curriculum";
import type { CEFRLevel, SkillRadarData } from "../types/profile";
import { getRadarSummary } from "./skill-radar";
import { lessonLevel } from "./study-plan";

export type TargetedSkill = "speaking" | "vocabulary" | "grammar";

export interface TargetedExercise {
  id: string;
  source: "curriculum" | "vocabulary";
  skill: TargetedSkill;
  level: string;
  question: string;
  contextPt: string;
  options: string[];
  correctIndex: number;
  explanationPt: string;
  vocabId?: string;
}

export interface PracticeVocabCandidate {
  id: string;
  word: string;
  translation_pt: string;
  example_sentence?: string | null;
  status?: string | null;
  cefr_level?: string | null;
  next_review_at?: string | null;
  repetition_count?: number | null;
  interval_days?: number | null;
  ease_factor?: number | null;
}

export interface PracticeAttemptRow {
  exercise_id: string;
  source: "curriculum" | "vocabulary";
  skill: TargetedSkill;
  is_correct: boolean;
  created_at?: string | null;
}

export interface AttemptStats {
  totalAttempts: number;
  correctCount: number;
  accuracyPercent: number | null;
  bySkill: Record<TargetedSkill, { attempts: number; correct: number; accuracyPercent: number | null }>;
  trendDeltaPercent: number | null;
}

function classifyLessonExerciseSkill(
  exercise: Lesson["exercises"][number],
  lesson: Lesson
): TargetedSkill {
  const haystack = `${lesson.title} ${exercise.question} ${exercise.explanationPt ?? ""}`.toLowerCase();
  if (/(vocab|palavras|colloc|express|idiom|significa|phrasal)/.test(haystack)) {
    return "vocabulary";
  }
  if (/(speaking|fala|opini|conversa|feedback|entrevista|apresenta|monólogo|cue card)/.test(haystack)) {
    return "speaking";
  }
  return "grammar";
}

function selectFocusSkill(radarData?: SkillRadarData | null): TargetedSkill | null {
  if (!radarData) return null;
  const summary = getRadarSummary(radarData);
  const weakest = summary.weakest?.key;
  if (weakest === "speaking" || weakest === "vocabulary" || weakest === "grammar") {
    return weakest;
  }
  return null;
}

function buildVocabularyExercises(
  vocabulary: PracticeVocabCandidate[],
  maxCount: number
): TargetedExercise[] {
  const valid = vocabulary.filter(
    (item) =>
      item &&
      typeof item.id === "string" &&
      typeof item.word === "string" &&
      item.word.trim().length > 0 &&
      typeof item.translation_pt === "string" &&
      item.translation_pt.trim().length > 0
  );

  // Deduplicate by lower-cased translation so distractors are always distinct
  const uniqueByTranslation = new Map<string, PracticeVocabCandidate>();
  for (const item of valid) {
    const key = item.translation_pt.trim().toLowerCase();
    if (!uniqueByTranslation.has(key)) {
      uniqueByTranslation.set(key, item);
    }
  }
  const pool = [...uniqueByTranslation.values()];
  if (pool.length < 4) return [];

  // Prioritize difficult / due / learning words
  const now = Date.now();
  const prioritized = [...pool].sort((a, b) => {
    const score = (item: PracticeVocabCandidate) => {
      let s = 0;
      if (item.status === "difficult") s += 4;
      if (item.status === "learning" || item.status === "new") s += 2;
      if (!item.next_review_at || Date.parse(item.next_review_at) <= now) s += 3;
      return s;
    };
    return score(b) - score(a);
  });

  const exercises: TargetedExercise[] = [];
  for (const target of prioritized.slice(0, maxCount)) {
    const distractors = pool
      .filter((candidate) => candidate.id !== target.id)
      .slice(0, 3)
      .map((candidate) => candidate.translation_pt.trim());

    if (distractors.length < 3) continue;

    // Deterministic rotation of the correct option based on word length + index
    const shift = (target.word.length + exercises.length) % 4;
    const options = [...distractors];
    options.splice(shift, 0, target.translation_pt.trim());

    exercises.push({
      id: `srs_${target.id}`,
      source: "vocabulary",
      skill: "vocabulary",
      level: target.cefr_level || "SRS",
      question: `Qual é o significado mais próximo de "${target.word.trim()}"?`,
      contextPt: target.example_sentence?.trim()
        ? `Exemplo do seu banco SRS: "${target.example_sentence.trim()}"`
        : "Exercício gerado a partir do seu vocabulário ativo (SRS):",
      options,
      correctIndex: shift,
      explanationPt: `"${target.word.trim()}" significa "${target.translation_pt.trim()}". Este resultado atualiza sua revisão espaçada (SRS).`,
      vocabId: target.id,
    });
  }

  return exercises;
}

export function buildTargetedExercises(input: {
  level?: CEFRLevel | string;
  radarData?: SkillRadarData | null;
  vocabulary?: PracticeVocabCandidate[] | null;
  lessons: Lesson[];
  limit?: number;
}): { focusSkill: TargetedSkill | null; exercises: TargetedExercise[] } {
  const limit = Math.max(1, Math.min(10, Math.floor(input.limit ?? 5)));
  const focusSkill = selectFocusSkill(input.radarData);
  const targetLevel = lessonLevel(input.level);
  const results: TargetedExercise[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (exercise: TargetedExercise) => {
    if (results.length >= limit || seenIds.has(exercise.id)) return;
    seenIds.add(exercise.id);
    results.push(exercise);
  };

  // 1. Add real SRS vocabulary exercises (more when vocabulary is the focus skill)
  const vocabLimit = focusSkill === "vocabulary" ? Math.min(3, limit) : 2;
  const vocabExercises = buildVocabularyExercises(input.vocabulary ?? [], vocabLimit);
  if (focusSkill === "vocabulary") {
    for (const ex of vocabExercises) pushUnique(ex);
  }

  // 2. Collect verified curriculum multiple-choice / fill-blanks exercises
  const curriculumCandidates: Array<{ exercise: TargetedExercise; priority: number }> = [];
  for (const lesson of input.lessons) {
    for (const ex of lesson.exercises) {
      if (ex.type !== "multiple_choice" && ex.type !== "fill_blanks") continue;
      if (!ex.options || ex.options.length < 2 || !ex.correctAnswer) continue;
      const correctIndex = ex.options.indexOf(ex.correctAnswer);
      if (correctIndex === -1) continue;

      const skill = classifyLessonExerciseSkill(ex, lesson);
      let priority = 0;
      if (lesson.level === targetLevel) priority += 4;
      if (focusSkill && skill === focusSkill) priority += 3;

      curriculumCandidates.push({
        priority,
        exercise: {
          id: `curr_${ex.id}`,
          source: "curriculum",
          skill,
          level: lesson.level,
          question: ex.question,
          contextPt: `Lição ${lesson.level}: ${lesson.title}`,
          options: ex.options,
          correctIndex,
          explanationPt: ex.explanationPt || `Resposta correta: "${ex.correctAnswer}".`,
        },
      });
    }
  }

  curriculumCandidates.sort((a, b) => b.priority - a.priority || a.exercise.id.localeCompare(b.exercise.id));

  for (const item of curriculumCandidates) {
    pushUnique(item.exercise);
    if (results.length >= limit) break;
  }

  // 3. If vocabulary wasn't prioritized first, still weave in SRS exercises if space remains
  if (focusSkill !== "vocabulary") {
    for (const ex of vocabExercises) pushUnique(ex);
  }

  return { focusSkill, exercises: results };
}

export function calculateAttemptStats(attempts: PracticeAttemptRow[] | null | undefined): AttemptStats {
  const valid = (attempts ?? []).filter(
    (row) =>
      row &&
      typeof row.is_correct === "boolean" &&
      (row.skill === "speaking" || row.skill === "vocabulary" || row.skill === "grammar")
  );

  const bySkill: AttemptStats["bySkill"] = {
    speaking: { attempts: 0, correct: 0, accuracyPercent: null },
    vocabulary: { attempts: 0, correct: 0, accuracyPercent: null },
    grammar: { attempts: 0, correct: 0, accuracyPercent: null },
  };

  let correctCount = 0;
  for (const row of valid) {
    bySkill[row.skill].attempts += 1;
    if (row.is_correct) {
      bySkill[row.skill].correct += 1;
      correctCount += 1;
    }
  }

  for (const skill of ["speaking", "vocabulary", "grammar"] as const) {
    const bucket = bySkill[skill];
    bucket.accuracyPercent =
      bucket.attempts > 0 ? Math.round((bucket.correct / bucket.attempts) * 100) : null;
  }

  let trendDeltaPercent: number | null = null;
  const timed = valid
    .filter((row) => !!row.created_at && !Number.isNaN(Date.parse(row.created_at)))
    .sort((a, b) => Date.parse(a.created_at!) - Date.parse(b.created_at!));

  if (timed.length >= 4) {
    const half = Math.floor(timed.length / 2);
    const earlier = timed.slice(0, half);
    const recent = timed.slice(half);
    const earlierAcc = (earlier.filter((r) => r.is_correct).length / earlier.length) * 100;
    const recentAcc = (recent.filter((r) => r.is_correct).length / recent.length) * 100;
    trendDeltaPercent = Math.round(recentAcc - earlierAcc);
  }

  return {
    totalAttempts: valid.length,
    correctCount,
    accuracyPercent: valid.length > 0 ? Math.round((correctCount / valid.length) * 100) : null,
    bySkill,
    trendDeltaPercent,
  };
}
