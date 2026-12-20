const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { makeMonitoringEvent, monitoringRoute, parseClientEvent } = require('../src/lib/monitoring/events.ts');
const { GET } = require('../src/app/api/health/route.ts');

test('monitoring drops messages, query strings and unrecognized paths', () => {
  const event = makeMonitoringEvent('client_error', '/talk?token=secret', new TypeError('private message'));
  assert.equal(event.route, '/talk');
  assert.equal(event.name, 'TypeError');
  assert.match(event.fingerprint, /^[a-f0-9]{8}$/);
  assert.doesNotMatch(JSON.stringify(event), /secret|private message/);
  assert.equal(monitoringRoute('/users/private-id'), 'other');
  assert.equal(parseClientEvent({ ...event, kind: 'server_request' }), null);
  assert.deepEqual(parseClientEvent({ ...event, extra: 'private' }), event);
});

test('health reports liveness without configuration', async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
