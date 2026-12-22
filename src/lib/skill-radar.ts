import type { SkillRadarData } from "../types/profile";
import type { AssessmentScores } from "./study-plan";

export type SkillRadarKey = keyof SkillRadarData;

export const EMPTY_SKILL_RADAR: SkillRadarData = {
  speaking: null,
  vocabulary: null,
  listening: null,
  grammar: null,
  reading: null,
  writing: null,
};

export const SKILL_RADAR_LABELS: Record<SkillRadarKey, string> = {
  speaking: "Speaking",
  vocabulary: "Vocabulary",
  listening: "Listening",
  grammar: "Grammar",
  reading: "Reading",
  writing: "Writing",
};

const SKILL_KEYS: SkillRadarKey[] = [
  "speaking",
  "vocabulary",
  "listening",
  "grammar",
  "reading",
  "writing",
];

function isValidScore(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 10;
}

function toPercentage(values: number[]): number | null {
  if (values.length === 0) return null;
  const average = values.reduce((sum, score) => sum + score, 0) / values.length;
  return Math.max(0, Math.min(100, Math.round(average * 10)));
}

export function buildSkillRadar(assessments: AssessmentScores[] | null | undefined): SkillRadarData {
  const speaking: number[] = [];
  const vocabulary: number[] = [];
  const grammar: number[] = [];

  for (const row of assessments ?? []) {
    if (!row || typeof row !== "object") continue;

    const hasFluency = isValidScore(row.fluency_score);
    const hasNaturalness = isValidScore(row.naturalness_score);
    if (hasFluency && hasNaturalness) {
      speaking.push((row.fluency_score + row.naturalness_score) / 2);
    } else if (hasFluency) {
      speaking.push(row.fluency_score);
    } else if (hasNaturalness) {
      speaking.push(row.naturalness_score);
    }

    if (isValidScore(row.vocabulary_score)) {
      vocabulary.push(row.vocabulary_score);
    }
    if (isValidScore(row.grammar_score)) {
      grammar.push(row.grammar_score);
    }
  }

  return {
    speaking: toPercentage(speaking),
    vocabulary: toPercentage(vocabulary),
    listening: null,
    grammar: toPercentage(grammar),
    reading: null,
    writing: null,
  };
}

export type MeasuredSkill = {
  key: SkillRadarKey;
  label: string;
  score: number;
};

export function getRadarSummary(data: SkillRadarData): {
  measured: MeasuredSkill[];
  measuredCount: number;
  averageScore: number | null;
  strongest: MeasuredSkill | null;
  weakest: MeasuredSkill | null;
} {
  const measured: MeasuredSkill[] = [];

  for (const key of SKILL_KEYS) {
    const score = data[key];
    if (typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= 100) {
      measured.push({ key, label: SKILL_RADAR_LABELS[key], score });
    }
  }

  if (measured.length === 0) {
    return {
      measured: [],
      measuredCount: 0,
      averageScore: null,
      strongest: null,
      weakest: null,
    };
  }

  const averageScore = Math.round(
    measured.reduce((sum, item) => sum + item.score, 0) / measured.length
  );
  const sorted = [...measured].sort((a, b) => b.score - a.score);

  return {
    measured,
    measuredCount: measured.length,
    averageScore,
    strongest: sorted[0],
    weakest: sorted[sorted.length - 1],
  };
}

export function formatRadarScore(score: number | null): string {
  return score === null ? "—" : `${score}%`;
}
