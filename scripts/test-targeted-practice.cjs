const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);

const { buildTargetedExercises, calculateAttemptStats } = require('../src/lib/targeted-practice.ts');
const { CURRICULUM_LESSONS } = require('../src/lib/curriculum-data.ts');

test('builds deterministic targeted exercises prioritizing weakest measured skill and level', () => {
  const result = buildTargetedExercises({
    level: 'B1+',
    radarData: { speaking: 80, vocabulary: 85, listening: null, grammar: 50, reading: null, writing: null },
    lessons: CURRICULUM_LESSONS,
    vocabulary: [],
    limit: 5,
  });

  assert.equal(result.focusSkill, 'grammar');
  assert.equal(result.exercises.length, 5);
  assert.equal(new Set(result.exercises.map((e) => e.id)).size, 5);
  for (const ex of result.exercises) {
    assert.ok(ex.options.length >= 2);
    assert.ok(ex.correctIndex >= 0 && ex.correctIndex < ex.options.length);
  }
});

test('generates SRS vocabulary exercises when user has >= 4 distinct words and prioritizes vocabulary weakness', () => {
  const vocabulary = [
    { id: 'v1', word: 'Trade-off', translation_pt: 'Compromisso técnico', status: 'difficult' },
    { id: 'v2', word: 'Bottleneck', translation_pt: 'Gargalo', status: 'learning' },
    { id: 'v3', word: 'Outage', translation_pt: 'Indisponibilidade', status: 'learning' },
    { id: 'v4', word: 'Milestone', translation_pt: 'Marco de entrega', status: 'mastered' },
  ];

  const result = buildTargetedExercises({
    level: 'B2',
    radarData: { speaking: 80, vocabulary: 45, listening: null, grammar: 75, reading: null, writing: null },
    lessons: CURRICULUM_LESSONS,
    vocabulary,
    limit: 5,
  });

  assert.equal(result.focusSkill, 'vocabulary');
  assert.ok(result.exercises.some((ex) => ex.source === 'vocabulary' && ex.vocabId === 'v1'));
  for (const ex of result.exercises) {
    if (ex.source === 'vocabulary') {
      assert.equal(new Set(ex.options).size, 4);
      assert.ok(ex.correctIndex >= 0 && ex.correctIndex < 4);
    }
  }
});

test('handles empty attempts and computes per-skill accuracy and trend delta accurately', () => {
  const empty = calculateAttemptStats([]);
  assert.equal(empty.totalAttempts, 0);
  assert.equal(empty.accuracyPercent, null);
  assert.equal(empty.trendDeltaPercent, null);

  const stats = calculateAttemptStats([
    { exercise_id: 'e1', source: 'curriculum', skill: 'grammar', is_correct: false, created_at: '2026-12-20T10:00:00Z' },
    { exercise_id: 'e2', source: 'curriculum', skill: 'grammar', is_correct: false, created_at: '2026-12-20T11:00:00Z' },
    { exercise_id: 'e3', source: 'vocabulary', skill: 'vocabulary', is_correct: true, created_at: '2026-12-21T10:00:00Z' },
    { exercise_id: 'e4', source: 'curriculum', skill: 'grammar', is_correct: true, created_at: '2026-12-21T11:00:00Z' },
  ]);

  assert.equal(stats.totalAttempts, 4);
  assert.equal(stats.correctCount, 2);
  assert.equal(stats.accuracyPercent, 50);
  assert.equal(stats.bySkill.grammar.accuracyPercent, 33);
  assert.equal(stats.bySkill.vocabulary.accuracyPercent, 100);
  assert.equal(stats.bySkill.speaking.accuracyPercent, null);
  assert.equal(stats.trendDeltaPercent, 100); // earlier 0% -> recent 100%
});
