const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { buildStudyPlan, lessonLevel, assessmentRow } = require('../src/lib/study-plan.ts');

const lessons = [
  { id: 'b1_1', level: 'B1', unit: 1, title: 'Primeira', durationMinutes: 12 },
  { id: 'b1_2', level: 'B1', unit: 2, title: 'Segunda', durationMinutes: 10 },
  { id: 'a1_1', level: 'A1', unit: 1, title: 'Básica', durationMinutes: 8 },
];

test('plan prioritizes due reviews and the next unfinished lesson within budget', () => {
  const plan = buildStudyPlan({ level: 'B1+', minutes: 20, dueCount: 3, lessons, completed: ['b1_1'] });
  assert.equal(lessonLevel('B1+'), 'B1');
  assert.equal(plan[0].kind, 'review');
  assert.equal(plan[0].href, '/vocabulary?review=due');
  assert.equal(plan[1].href, '/learn?level=B1&lesson=b1_2');
  assert.ok(plan.reduce((sum, step) => sum + step.minutes, 0) <= 20);
});

test('weak fluency prioritizes conversation and avoids duplicate activities', () => {
  const scores = { overall_score: 6, fluency_score: 3, vocabulary_score: 8, grammar_score: 7, naturalness_score: 6 };
  const plan = buildStudyPlan({ level: 'B1', minutes: 30, dueCount: 12, lessons, completed: [], scores });
  assert.equal(plan[1].kind, 'conversation');
  assert.equal(new Set(plan.map((step) => step.kind)).size, plan.length);
  assert.ok(plan.reduce((sum, step) => sum + step.minutes, 0) <= 30);
});

test('assessment storage includes scores only', () => {
  const row = assessmentRow('owner', { cefrLevel: 'B1', overallScore: 7, fluencyScore: 6, vocabularyScore: 8,
    grammarScore: 7, naturalnessScore: 6, feedbackPt: 'private transcript' });
  assert.equal(row.user_id, 'owner');
  assert.equal(row.fluency_score, 6);
  assert.doesNotMatch(JSON.stringify(row), /private transcript/);
});

test('grammar and vocabulary scores select the corresponding practice', () => {
  const scores = { overall_score: 7, fluency_score: 8, vocabulary_score: 8, grammar_score: 4, naturalness_score: 8 };
  const input = { level: 'B1', minutes: 30, dueCount: 0, lessons, completed: [] };
  const grammar = buildStudyPlan({ ...input, scores });
  assert.equal(grammar[0].kind, 'lesson');
  assert.match(grammar[0].reason, /gramática/);
  const vocabulary = buildStudyPlan({ ...input, scores: { ...scores, grammar_score: 8, vocabulary_score: 3 } });
  assert.equal(vocabulary[0].kind, 'review');
  assert.match(vocabulary[0].reason, /menor nota/);
});

test('completed lessons and invalid scores do not create false recommendations', () => {
  const plan = buildStudyPlan({ level: 'B1', minutes: 20, dueCount: 0, lessons, completed: ['b1_1', 'b1_2'],
    scores: { overall_score: 8, fluency_score: NaN, vocabulary_score: 0, grammar_score: 11, naturalness_score: Infinity } });
  assert.ok(plan.every((step) => step.kind !== 'lesson' && step.kind !== 'review'));
});
