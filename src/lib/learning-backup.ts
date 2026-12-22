type RecordValue = Record<string, unknown>;
const levels = ["A1", "A2", "B1", "B1+", "B2", "C1", "C2"];
const parts = ["noun", "verb", "phrasal_verb", "adjective", "adverb", "connector", "idiom"];
const statuses = ["new", "learning", "reviewing", "active", "mastered", "difficult"];

function record(value: unknown): RecordValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Registro inválido no backup.");
  return value as RecordValue;
}
function text(value: unknown, max: number, required = false): string | null {
  if (value == null || value === "") {
    if (required) throw new Error("Campo obrigatório ausente no backup.");
    return null;
  }
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new Error("Texto inválido no backup.");
  return value.trim();
}
function choice(value: unknown, allowed: string[], fallback: string) {
  if (value == null || value === "") return fallback;
  if (typeof value !== "string" || !allowed.includes(value)) throw new Error("Categoria inválida no backup.");
  return value;
}
function number(value: unknown, fallback: number, min: number, max: number, integer = true) {
  if (value == null) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) throw new Error("Número inválido no backup.");
  return value;
}
function date(value: unknown) {
  const result = text(value, 64);
  if (result && Number.isNaN(Date.parse(result))) throw new Error("Data inválida no backup.");
  return result;
}

export function normalizeLearningBackup(input: unknown) {
  const b = record(input);
  if (!["1.0.0", "2.0.0"].includes(String(b.version)) || !Array.isArray(b.vocabulary) || b.vocabulary.length > 2000 ||
      (b.lessons != null && (!Array.isArray(b.lessons) || b.lessons.length > 2000)) ||
      (b.assessments != null && (!Array.isArray(b.assessments) || b.assessments.length > 2000))) throw new Error("Versão ou tamanho de backup inválido.");
  const p = b.profile ? record(b.profile) : b.user ? record(b.user) : null;
  const profile = p ? {
    full_name: text(p.full_name ?? p.fullName, 200),
    cefr_level: (p.cefr_level ?? p.cefrLevel) == null ? null : choice(p.cefr_level ?? p.cefrLevel, levels, "B1+"),
    target_level: p.target_level == null ? null : choice(p.target_level, levels, "B2"),
    daily_goal_minutes: p.daily_goal_minutes == null ? null : number(p.daily_goal_minutes, 20, 1, 1440),
    preferred_persona: p.preferred_persona == null ? null : choice(p.preferred_persona, ["sarah", "marcus"], "sarah"),
    xp_points: p.xp_points == null ? null : number(p.xp_points, 0, 0, 100000000),
    streak_days: p.streak_days == null ? null : number(p.streak_days, 0, 0, 100000),
    last_activity_date: date(p.last_activity_date),
  } : null;
  const vocabulary = b.vocabulary.map((value) => {
    const v = record(value);
    return {
      word: text(v.word, 300, true), translation_pt: text(v.translation_pt ?? v.translationPt, 2000, true),
      phonetic_ipa: text(v.phonetic_ipa ?? v.phoneticIpa, 300), definition_en: text(v.definition_en ?? v.definitionEn, 4000),
      example_sentence: text(v.example_sentence ?? v.exampleSentence, 4000), context_note: text(v.context_note ?? v.contextNote, 4000),
      part_of_speech: choice(v.part_of_speech ?? v.partOfSpeech, parts, "noun"),
      cefr_level: choice(v.cefr_level ?? v.cefrLevel, levels, "B1"), status: choice(v.status, statuses, "learning"),
      repetition_count: number(v.repetition_count ?? v.repetitionCount, 0, 0, 100000),
      interval_days: number(v.interval_days ?? v.intervalDays, 0, 0, 100000),
      ease_factor: number(v.ease_factor ?? v.easeFactor, 2.5, 1.3, 100, false),
      retrieval_score: number(v.retrieval_score, 50, 0, 100),
      last_reviewed_at: date(v.last_reviewed_at ?? v.lastReviewedAt),
      next_review_at: date(v.next_review_at ?? v.next_review_date ?? v.nextReviewDate ?? v.nextReviewAt),
    };
  });
  const lessons = ((b.lessons || []) as unknown[]).map((value) => {
    const l = record(value);
    if (l.is_completed != null && typeof l.is_completed !== "boolean") throw new Error("Lição inválida no backup.");
    return { lesson_id: text(l.lesson_id, 200, true), level_category: text(l.level_category, 80) || "B1",
      is_completed: l.is_completed ?? true, xp_earned: number(l.xp_earned, 50, 0, 100000), completed_at: date(l.completed_at) };
  });
  const assessments = ((b.assessments || []) as unknown[]).map((value) => {
    const a = record(value);
    const requiredScore = (score: unknown) => {
      if (score == null) throw new Error("Nota ausente no backup.");
      return number(score, 1, 1, 10, false);
    };
    const createdAt = date(a.created_at);
    if (!createdAt) throw new Error("Data de avaliação ausente no backup.");
    return { cefr_level: choice(a.cefr_level, levels, "B1"), overall_score: requiredScore(a.overall_score),
      fluency_score: requiredScore(a.fluency_score), vocabulary_score: requiredScore(a.vocabulary_score),
      grammar_score: requiredScore(a.grammar_score), naturalness_score: requiredScore(a.naturalness_score), created_at: createdAt };
  });
  const wg = b.weeklyGoals != null ? record(b.weeklyGoals) : null;
  const weeklyGoals = wg ? {
    lessons_target: number(wg.lessons_target ?? wg.lessonsTarget, 2, 0, 30),
    assessments_target: number(wg.assessments_target ?? wg.assessmentsTarget, 2, 0, 30),
    vocabulary_target: number(wg.vocabulary_target ?? wg.vocabularyTarget, 10, 0, 200),
  } : null;
  return { profile, vocabulary, lessons, assessments, ...(weeklyGoals ? { weeklyGoals } : {}) };
}
