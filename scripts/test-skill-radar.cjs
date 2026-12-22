const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);

const {
  EMPTY_SKILL_RADAR,
  buildSkillRadar,
  getRadarSummary,
  formatRadarScore,
} = require('../src/lib/skill-radar.ts');

test('empty or missing assessments keep all skills unmeasured', () => {
  assert.deepEqual(buildSkillRadar(null), EMPTY_SKILL_RADAR);
  assert.deepEqual(buildSkillRadar(undefined), EMPTY_SKILL_RADAR);
  assert.deepEqual(buildSkillRadar([]), EMPTY_SKILL_RADAR);

  const summary = getRadarSummary(EMPTY_SKILL_RADAR);
  assert.equal(summary.measuredCount, 0);
  assert.equal(summary.averageScore, null);
  assert.equal(summary.strongest, null);
  assert.equal(summary.weakest, null);
  assert.equal(formatRadarScore(null), '—');
});

test('single assessment computes speaking, vocabulary, and grammar while leaving unmeasured skills null', () => {
  const radar = buildSkillRadar([
    {
      overall_score: 7,
      fluency_score: 6,
      naturalness_score: 8,
      vocabulary_score: 7,
      grammar_score: 5,
    },
  ]);

  assert.deepEqual(radar, {
    speaking: 70,
    vocabulary: 70,
    listening: null,
    grammar: 50,
    reading: null,
    writing: null,
  });
  assert.equal(formatRadarScore(radar.speaking), '70%');

  const summary = getRadarSummary(radar);
  assert.equal(summary.measuredCount, 3);
  assert.equal(summary.averageScore, 63);
  assert.equal(summary.weakest.key, 'grammar');
  assert.equal(summary.weakest.score, 50);
  assert.ok(['speaking', 'vocabulary'].includes(summary.strongest.key));
});

test('multiple assessments average valid scores and ignore invalid entries', () => {
  const radar = buildSkillRadar([
    {
      overall_score: 8,
      fluency_score: 8,
      naturalness_score: 6,
      vocabulary_score: 9,
      grammar_score: 7,
    },
    {
      overall_score: 6,
      fluency_score: 4,
      naturalness_score: NaN,
      vocabulary_score: 5,
      grammar_score: 9,
    },
    {
      overall_score: 10,
      fluency_score: 0,
      naturalness_score: 11,
      vocabulary_score: Infinity,
      grammar_score: -2,
    },
    null,
  ]);

  assert.deepEqual(radar, {
    speaking: 55, // avg of 7 (row1) and 4 (row2) => 5.5 => 55%
    vocabulary: 70, // avg of 9 and 5 => 7 => 70%
    listening: null,
    grammar: 80, // avg of 7 and 9 => 8 => 80%
    reading: null,
    writing: null,
  });

  const summary = getRadarSummary(radar);
  assert.equal(summary.strongest.key, 'grammar');
  assert.equal(summary.weakest.key, 'speaking');
});
