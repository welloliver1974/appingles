const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (mod, filename) => {
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
const { calculateSM2, isDueForReview } = require('../src/lib/srs.ts');
const { getDailyChallenge } = require('../src/lib/daily-challenge.ts');
const { parseEvaluationReport } = require('../src/lib/ai/evaluation-report.ts');
const { readChatStream } = require('../src/lib/ai/chat-stream.ts');
const { startSpeechRecognition, playPronunciation } = require('../src/lib/audio.ts');

test('SRS advances intervals and adjusts ease, then resets on failure', () => {
  let card;
  for (const interval of [1, 3, 7, 20]) {
    card = calculateSM2(card, 4);
    assert.equal(card.intervalDays, interval);
    assert.ok(Date.parse(card.nextReviewDate) > Date.parse(card.lastReviewedDate));
  }
  const failed = calculateSM2(card, 1);
  assert.equal(failed.repetitionCount, 0);
  assert.equal(failed.intervalDays, 1);
  assert.ok(failed.easeFactor < card.easeFactor);
  const minimum = calculateSM2({ ...card, easeFactor: 1.3 }, 1);
  assert.equal(minimum.easeFactor, 1.3);
  assert.throws(() => calculateSM2({ ...card, easeFactor: NaN }, 3), RangeError);
  assert.throws(() => calculateSM2(card, 0), RangeError);
});

test('invalid or missing review dates are due', () => {
  assert.equal(isDueForReview('invalid'), true);
  assert.equal(isDueForReview(''), true);
  assert.equal(isDueForReview('2000-01-01T00:00:00Z'), true);
  assert.equal(isDueForReview('9999-01-01T00:00:00Z'), false);
});

test('daily challenges are stable by calendar date and cover all levels', () => {
  for (const level of ['A1', 'A2', 'B1', 'B1+', 'B2', 'C1', 'C2']) {
    const morning = getDailyChallenge(level, new Date(2026, 2, 8, 1));
    const evening = getDailyChallenge(level, new Date(2026, 2, 8, 23));
    assert.deepEqual(morning, evening);
    assert.equal(morning.level, level);
    assert.ok(morning.title && morning.targetCount > 0 && morning.xpReward > 0);
    assert.notEqual(morning.id, getDailyChallenge(level, new Date(2026, 2, 9)).id);
  }
  assert.equal(getDailyChallenge('unknown', new Date(2026, 0, 1)).level, 'B1+');
  assert.equal(getDailyChallenge('A1', new Date(2024, 1, 29)).dateKey, '2024-02-29');
  assert.throws(() => getDailyChallenge('A1', new Date(NaN)), RangeError);
});

test('evaluation requires complete bounded scores and valid nested fields', () => {
  const report = {
    cefrLevel: 'B1+', overallScore: 8, fluencyScore: 7, vocabularyScore: 8, grammarScore: 7,
    naturalnessScore: 8, confidenceScore: 7, feedbackPt: 'Bom trabalho.', strengths: ['Clareza'],
    improvements: [], sentenceCorrections: [{ original: 'I go', suggested: 'I went', explanationPt: 'Passado.' }],
    vocabularyToSave: [{ word: 'go', phoneticIpa: '/ɡoʊ/', translationPt: 'ir', exampleEn: 'I go home.' }],
  };
  assert.deepEqual(parseEvaluationReport(JSON.stringify(report)), report);
  for (const change of [{ cefrLevel: 'D1' }, { overallScore: 11 }, { grammarScore: '7' },
    { sentenceCorrections: [{}] }, { vocabularyToSave: [null] }, { strengths: 'bad' }]) {
    assert.throws(() => parseEvaluationReport(JSON.stringify({ ...report, ...change })));
  }
  assert.throws(() => parseEvaluationReport('{'));
});

test('chat stream handles split events and detects interrupted responses', async () => {
  const stream = chunks => new ReadableStream({ start(controller) {
    for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
    controller.close();
  } });
  const collect = async body => { let result = ''; for await (const chunk of readChatStream(body)) result += chunk; return result; };
  assert.equal(await collect(stream(['data: {"con', 'tent":"Hi"}\n\n', 'data: [DONE]\n\n'])), 'Hi');
  await assert.rejects(collect(stream(['data: {"content":"Hi"}\n\n'])), /interrompida/);
  await assert.rejects(collect(stream(['data: {"error":"provider"}\n\n'])), /Falha/);
});

test('speech handles unavailable microphone, denial and disposal', () => {
  const errors = [];
  const callbacks = { onResult: () => {}, onError: error => errors.push(error), onEnd: () => {} };
  global.window = {};
  try {
    assert.equal(playPronunciation('Hello'), undefined);
    assert.equal(startSpeechRecognition('en-US', callbacks), null);
    let instance;
    const capture = value => { instance = value; };
    window.SpeechRecognition = class {
      constructor() { capture(this); }
      start() {}
      stop() { this.stopped = true; }
      abort() { this.aborted = true; }
    };
    const recognition = startSpeechRecognition('en-US', callbacks);
    instance.onerror({ error: 'not-allowed' });
    assert.deepEqual(errors.slice(-1), ['not-allowed']);
    recognition.dispose();
    assert.equal(instance.aborted, true);
    assert.equal(instance.onresult, null);
    assert.equal(instance.onerror, null);
  } finally { delete global.window; }
});
