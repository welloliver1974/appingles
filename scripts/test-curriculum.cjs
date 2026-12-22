const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);

const { LEVEL_METADATA, CURRICULUM_LESSONS } = require('../src/lib/curriculum-data.ts');

test('every level has 6 lessons (42 total) with unique IDs and preserved legacy IDs', () => {
  const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'EXAM_PREP'];
  assert.deepEqual(Object.keys(LEVEL_METADATA).sort(), [...levels].sort());
  assert.equal(CURRICULUM_LESSONS.length, 42);

  for (const level of levels) {
    const count = CURRICULUM_LESSONS.filter((lesson) => lesson.level === level).length;
    assert.equal(count, 6, `Expected 6 lessons for ${level}, got ${count}`);
  }

  const lessonIds = CURRICULUM_LESSONS.map((l) => l.id);
  assert.equal(new Set(lessonIds).size, lessonIds.length, 'Duplicate lesson IDs found');

  for (const legacyId of ['a1_1', 'a1_2', 'a2_1', 'b1_1', 'b2_1', 'c1_1', 'c2_1', 'exam_ielts_1']) {
    assert.ok(lessonIds.includes(legacyId), `Missing preserved lesson ID: ${legacyId}`);
  }
});

test('all lessons and exercises have valid required fields and unique exercise IDs', () => {
  const exerciseIds = new Set();

  for (const lesson of CURRICULUM_LESSONS) {
    assert.ok(lesson.title.trim().length > 0);
    assert.ok(lesson.audioText.trim().length > 0);
    assert.ok(lesson.durationMinutes > 0);
    assert.ok(lesson.xpReward > 0);
    assert.ok(Array.isArray(lesson.keyVocabulary) && lesson.keyVocabulary.length > 0);
    assert.ok(Array.isArray(lesson.exercises) && lesson.exercises.length > 0);

    for (const ex of lesson.exercises) {
      assert.ok(!exerciseIds.has(ex.id), `Duplicate exercise ID: ${ex.id}`);
      exerciseIds.add(ex.id);
      assert.ok(ex.question.trim().length > 0);
      if (ex.type === 'multiple_choice' || ex.type === 'fill_blanks') {
        assert.ok(Array.isArray(ex.options) && ex.options.length >= 2, `Missing options on ${ex.id}`);
        assert.ok(ex.options.includes(ex.correctAnswer), `correctAnswer not in options for ${ex.id}`);
      }
      if (ex.type === 'dictation') {
        assert.ok(ex.audioPrompt && ex.correctAnswer, `Missing dictation prompt/answer for ${ex.id}`);
      }
    }
  }
});
