const test = require('node:test');
const assert = require('node:assert/strict');
const { checkProduction } = require('./check-production.cjs');

test('production check retries transient failures', async () => {
  let calls = 0;
  let waits = 0;
  await checkProduction({
    fetchImpl: async (url) => {
      calls++;
      return { status: calls === 1 ? 503 : 200, json: async () => ({ status: 'ok' }) };
    },
    wait: async () => { waits++; },
  });
  assert.equal(calls, 4);
  assert.equal(waits, 1);
});

test('production check fails when health response is invalid', async () => {
  await assert.rejects(checkProduction({
    attempts: 2,
    fetchImpl: async () => ({ status: 200, json: async () => ({ status: 'down' }) }),
    wait: async () => {},
  }), /\/api\/health/);
});
