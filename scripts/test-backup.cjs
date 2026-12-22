const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const { normalizeLearningBackup } = require('../src/lib/learning-backup.ts');
const { safeNextPath } = require('../src/lib/safe-next.ts');

test('normalizes legacy backups and strips ownership and secrets', () => {
  const backup = normalizeLearningBackup({ version: '1.0.0', profile: { full_name: 'Ana', ai_api_key: 'secret' }, vocabulary: [
    { id: 'other', user_id: 'other', word: 'Hello', translationPt: 'Olá', nextReviewDate: '2026-12-20T00:00:00Z' },
  ] });
  assert.equal(backup.profile.full_name, 'Ana');
  assert.equal(backup.profile.cefr_level, null);
  assert.equal(backup.vocabulary[0].translation_pt, 'Olá');
  assert.equal(backup.vocabulary[0].next_review_at, '2026-12-20T00:00:00Z');
  assert.ok(!JSON.stringify(backup).includes('secret'));
  assert.ok(!('user_id' in backup.vocabulary[0]));
});
test('rejects invalid backups before any database operation', () => {
  for (const input of [null, {}, { version: '2.0.0', vocabulary: [{ word: 'x' }] },
    { version: '2.0.0', vocabulary: [{ word: 'x', translation_pt: 'y', status: 'invalid' }] }]) {
    assert.throws(() => normalizeLearningBackup(input));
  }
});

test('backs up assessment scores without accepting ownership or invalid grades', () => {
  const assessment = { user_id: 'other', cefr_level: 'B1', overall_score: 8, fluency_score: 7,
    vocabulary_score: 8, grammar_score: 6.5, naturalness_score: 8, created_at: '2026-12-20T00:00:00Z' };
  const backup = normalizeLearningBackup({ version: '2.0.0', vocabulary: [], assessments: [assessment] });
  assert.equal(backup.assessments[0].grammar_score, 6.5);
  assert.ok(!('user_id' in backup.assessments[0]));
  assert.throws(() => normalizeLearningBackup({ version: '2.0.0', vocabulary: [], assessments: [{ ...assessment, grammar_score: 11 }] }));
});
test('normalizes optional weeklyGoals and rejects out-of-range targets', () => {
  const backup = normalizeLearningBackup({
    version: '2.0.0',
    vocabulary: [],
    weeklyGoals: { user_id: 'other', lessons_target: 3, assessments_target: 2, vocabulary_target: 15 },
  });
  assert.deepEqual(backup.weeklyGoals, { lessons_target: 3, assessments_target: 2, vocabulary_target: 15 });
  assert.throws(() => normalizeLearningBackup({
    version: '2.0.0',
    vocabulary: [],
    weeklyGoals: { lessons_target: 99, assessments_target: 2, vocabulary_target: 15 },
  }));
});
test('only permits internal redirect paths', () => {
  for (const value of ['https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example']) assert.equal(safeNextPath(value), '/dashboard');
  assert.equal(safeNextPath('/test?onboarding=true'), '/test?onboarding=true');
});
