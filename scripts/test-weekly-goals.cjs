const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);

const {
  DEFAULT_WEEKLY_GOALS,
  getWeekBounds,
  isWithinWeek,
  validateWeeklyGoals,
  normalizeWeeklyGoalsRow,
  buildWeeklyReport,
} = require('../src/lib/weekly-goals.ts');

test('getWeekBounds handles Monday start, Sunday end, and week rollover', () => {
  const sunday = new Date(2026, 11, 20, 23, 59, 0); // Sunday Dec 20, 2026
  const sundayBounds = getWeekBounds(sunday);
  assert.equal(sundayBounds.startKey, '2026-12-14');
  assert.equal(sundayBounds.endKey, '2026-12-20');
  assert.equal(sundayBounds.label, '14/12 – 20/12');

  const monday = new Date(2026, 11, 21, 0, 1, 0); // Monday Dec 21, 2026
  const mondayBounds = getWeekBounds(monday);
  assert.equal(mondayBounds.startKey, '2026-12-21');
  assert.equal(mondayBounds.endKey, '2026-12-27');

  assert.equal(isWithinWeek(sunday.toISOString(), mondayBounds), false);
  assert.equal(isWithinWeek(monday.toISOString(), mondayBounds), true);
  assert.equal(isWithinWeek('invalid-date', mondayBounds), false);
  assert.equal(isWithinWeek(null, mondayBounds), false);
  assert.throws(() => getWeekBounds(new Date(NaN)), RangeError);
});

test('validateWeeklyGoals accepts valid values and rejects invalid ones', () => {
  assert.deepEqual(
    validateWeeklyGoals({ lessonsTarget: 3, assessmentsTarget: 2, vocabularyTarget: 15 }),
    { lessonsTarget: 3, assessmentsTarget: 2, vocabularyTarget: 15 }
  );
  assert.deepEqual(
    validateWeeklyGoals({ lessonsTarget: 0, assessmentsTarget: 0, vocabularyTarget: 0 }),
    { lessonsTarget: 0, assessmentsTarget: 0, vocabularyTarget: 0 }
  );
  for (const invalid of [
    { lessonsTarget: -1, assessmentsTarget: 2, vocabularyTarget: 10 },
    { lessonsTarget: 31, assessmentsTarget: 2, vocabularyTarget: 10 },
    { lessonsTarget: 1.5, assessmentsTarget: 2, vocabularyTarget: 10 },
    { lessonsTarget: NaN, assessmentsTarget: 2, vocabularyTarget: 10 },
    { lessonsTarget: 2, assessmentsTarget: 2, vocabularyTarget: 201 },
  ]) {
    assert.throws(() => validateWeeklyGoals(invalid), RangeError);
  }
  assert.deepEqual(normalizeWeeklyGoalsRow(null), DEFAULT_WEEKLY_GOALS);
  assert.deepEqual(normalizeWeeklyGoalsRow({ lessons_target: -5 }), DEFAULT_WEEKLY_GOALS);
});

test('empty week reports zero activity, null score delta, and lesson recommendation', () => {
  const bounds = getWeekBounds(new Date(2026, 11, 21, 12, 0, 0));
  const report = buildWeeklyReport({
    bounds,
    lessons: [],
    vocabulary: [],
    assessments: [],
    dueCount: 0,
  });

  assert.equal(report.hasAnyActivity, false);
  assert.equal(report.lessonsCompleted, 0);
  assert.equal(report.assessmentsCompleted, 0);
  assert.equal(report.vocabularyReviewed, 0);
  assert.equal(report.scoreDelta, null);
  assert.equal(report.recommendation.focus, 'lesson');
  assert.equal(report.progress.length, 3);
  assert.ok(report.progress.every((item) => item.percent === 0));
});

test('weekly report counts only in-week records and computes score delta when >= 2 assessments exist', () => {
  const bounds = getWeekBounds(new Date(2026, 11, 22, 12, 0, 0)); // 2026-12-21 .. 2026-12-27
  const insideMon = new Date(2026, 11, 21, 10, 0, 0).toISOString();
  const insideTue = new Date(2026, 11, 22, 15, 0, 0).toISOString();
  const lastWeek = new Date(2026, 11, 18, 12, 0, 0).toISOString();

  const report = buildWeeklyReport({
    bounds,
    goals: { lessonsTarget: 2, assessmentsTarget: 2, vocabularyTarget: 4 },
    lessons: [
      { lesson_id: 'b1_1', is_completed: true, completed_at: insideMon },
      { lesson_id: 'b1_1', is_completed: true, completed_at: insideTue }, // duplicate lesson_id counted once
      { lesson_id: 'b1_2', is_completed: false, completed_at: insideTue }, // incomplete ignored
      { lesson_id: 'a1_1', is_completed: true, completed_at: lastWeek }, // previous week ignored
    ],
    vocabulary: [
      { id: 'w1', word: 'hello', last_reviewed_at: insideMon },
      { id: 'w2', word: 'world', last_reviewed_at: insideTue },
      { id: 'w3', word: 'old', last_reviewed_at: lastWeek },
    ],
    assessments: [
      {
        overall_score: 6.5,
        fluency_score: 6,
        naturalness_score: 6,
        vocabulary_score: 7,
        grammar_score: 7,
        created_at: insideMon,
      },
      {
        overall_score: 8,
        fluency_score: 7,
        naturalness_score: 7,
        vocabulary_score: 9,
        grammar_score: 8,
        created_at: insideTue,
      },
    ],
    dueCount: 0,
  });

  assert.equal(report.hasAnyActivity, true);
  assert.equal(report.lessonsCompleted, 1);
  assert.equal(report.vocabularyReviewed, 2);
  assert.equal(report.assessmentsCompleted, 2);
  assert.deepEqual(report.scoreDelta, {
    scope: 'week',
    comparedCount: 2,
    overall: 1.5,
    speaking: 1,
    vocabulary: 2,
    grammar: 1,
  });
  assert.equal(report.recommendation.focus, 'conversation');
});

test('pending reviews take priority and single assessment does not fabricate delta', () => {
  const bounds = getWeekBounds(new Date(2026, 11, 22, 12, 0, 0));
  const inside = new Date(2026, 11, 22, 10, 0, 0).toISOString();
  const report = buildWeeklyReport({
    bounds,
    assessments: [
      {
        overall_score: 7,
        fluency_score: 6,
        naturalness_score: 6,
        vocabulary_score: 8,
        grammar_score: 7,
        created_at: inside,
      },
    ],
    dueCount: 5,
  });

  assert.equal(report.scoreDelta, null);
  assert.equal(report.recommendation.focus, 'review');
  assert.match(report.recommendation.reason, /5 palavras/);
});
