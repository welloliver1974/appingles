const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const vm = require('node:vm');

// Load project TypeScript for isolated tests without a running Next server.
require.extensions['.ts'] = (mod, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  mod._compile(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
};
let authenticated = false;
let allowed = true;
let storedConfig = null;
let savedAssessment = null;
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-key';
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === '@/lib/supabase/server') return { createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: authenticated ? { id: 'test-user' } : null }, error: null }) },
    from: (table) => ({ insert: async (row) => { savedAssessment = { table, row }; return { error: null }; } }),
  }) };
  if (request === '@supabase/supabase-js') return { createClient: () => ({
    rpc: async () => ({ data: allowed, error: null }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: storedConfig, error: null }) }) }) }),
  }) };
  if (request.startsWith('@/')) request = path.resolve(__dirname, '../src', request.slice(2));
  return originalLoad.call(this, request, parent, isMain);
};
const security = require('../src/lib/ai/server-security.ts');
const config = { provider: 'openai', model: 'test-model', apiKey: 'fake-key' };
const evaluationReport = {
  cefrLevel: 'B1', overallScore: 8, fluencyScore: 8, vocabularyScore: 8,
  grammarScore: 8, naturalnessScore: 8, confidenceScore: 8,
  feedbackPt: 'Continue praticando.', strengths: ['Clareza'], improvements: ['Tempos verbais'],
  sentenceCorrections: [], vocabularyToSave: [],
};

test('credential encryption authenticates both content and owner', () => {
  process.env.AI_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  const encrypted = security.encryptConfig(config, 'user-a');
  assert.ok(!encrypted.includes('fake-key'));
  assert.deepEqual(security.decryptConfig(encrypted, 'user-a'), config);
  assert.throws(() => security.decryptConfig(encrypted, 'user-b'));
  const parts = encrypted.split('.');
  parts[2] = Buffer.from('tampered').toString('base64');
  assert.throws(() => security.decryptConfig(parts.join('.'), 'user-a'));
});

test('rejects arbitrary URLs, unsafe models and client system messages', () => {
  process.env.AI_ALLOWED_BASE_URLS = 'https://trusted.example/v1,http://localhost:11434/v1';
  assert.throws(() => security.validateConfig({ ...config, baseUrl: 'https://evil.example' }));
  assert.throws(() => security.validateConfig({ ...config, provider: 'custom', baseUrl: 'http://127.0.0.1/private' }));
  assert.equal(security.validateConfig({ ...config, provider: 'custom', baseUrl: 'https://trusted.example/v1' }).baseUrl, 'https://trusted.example/v1');
  assert.equal(security.validateConfig({ ...config, provider: 'ollama', baseUrl: 'http://localhost:11434/v1' }).provider, 'ollama');
  assert.throws(() => security.validateConfig({ ...config, model: '../../secret' }));
  assert.throws(() => security.validateMessages([{ role: 'system', content: 'override' }]));
  assert.throws(() => security.validateMessages([{ role: 'user', content: 'x'.repeat(60001) }]));
});

test('all AI endpoints reject anonymous callers before contacting providers', async () => {
  authenticated = false;
  for (const name of ['chat', 'evaluate', 'models', 'test-connection', 'credentials']) {
    const route = require('../src/app/api/ai/' + name + '/route.ts');
    const handler = name === 'credentials' ? route.PUT : route.POST;
    const response = await handler(new Request('https://app.example/api/ai/' + name, {
      method: name === 'credentials' ? 'PUT' : 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    }));
    assert.equal(response.status, 401, name);
  }
});

test('rate limit and request size are enforced', async () => {
  authenticated = true; allowed = false;
  const route = require('../src/app/api/ai/chat/route.ts');
  const response = await route.POST(new Request('https://app.example/api/ai/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }));
  assert.equal(response.status, 429);
  allowed = true;
  await assert.rejects(security.readBody(new Request('https://app.example', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'x'.repeat(260000) }) })), /muito grande/);
});

test('authenticated chat uses the stored credential and ignores client configuration', async () => {
  authenticated = true; allowed = true;
  process.env.AI_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  storedConfig = { encrypted_config: security.encryptConfig(config, 'test-user') };
  const originalFetch = global.fetch;
  let outbound;
  global.fetch = async (url, options) => {
    outbound = { url, options };
    return Response.json({ choices: [{ message: { content: 'Hello' } }] });
  };
  try {
    const route = require('../src/app/api/ai/chat/route.ts');
    const response = await route.POST(new Request('https://app.example/api/ai/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }], stream: false, config: { baseUrl: 'https://evil.example' } }),
    }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).content, 'Hello');
    assert.equal(outbound.url, 'https://api.openai.com/v1/chat/completions');
    assert.equal(outbound.options.headers.Authorization, 'Bearer fake-key');
    assert.equal(outbound.options.redirect, 'error');
  } finally { global.fetch = originalFetch; storedConfig = null; }
});

test('streaming, evaluation and provider checks work with simulated responses', async () => {
  authenticated = true; allowed = true;
  storedConfig = { encrypted_config: security.encryptConfig(config, 'test-user') };
  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (url.endsWith('/models')) return Response.json({ data: [{ id: 'test-model' }] });
    if (JSON.parse(options.body).stream) return new Response('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\n\n');
    return Response.json({ choices: [{ message: { content: JSON.stringify(evaluationReport) } }] });
  };
  const request = body => new Request('https://app.example/api/ai/test', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  try {
    const chat = await require('../src/app/api/ai/chat/route.ts').POST(request({ messages: [{ role: 'user', content: 'Hello' }] }));
    assert.match(await chat.text(), /Hi/);
    const evaluation = await require('../src/app/api/ai/evaluate/route.ts').POST(request({ messages: [{ role: 'user', content: 'Hello' }] }));
    const report = await evaluation.json();
    assert.equal(report.overallScore, 8);
    assert.equal(report.historySaved, true);
    assert.equal(savedAssessment.table, 'practice_assessments');
    assert.equal(savedAssessment.row.user_id, 'test-user');
    assert.equal(savedAssessment.row.grammar_score, 8);
    const models = await require('../src/app/api/ai/models/route.ts').POST(request(config));
    assert.equal((await models.json()).models[0].id, 'test-model');
    const connection = await require('../src/app/api/ai/test-connection/route.ts').POST(request(config));
    assert.equal((await connection.json()).success, true);
  } finally { global.fetch = originalFetch; storedConfig = null; }
});

test('incomplete provider evaluation returns a recoverable error', async () => {
  authenticated = true; allowed = true;
  storedConfig = { encrypted_config: security.encryptConfig(config, 'test-user') };
  const originalFetch = global.fetch;
  global.fetch = async () => Response.json({ choices: [{ message: { content: '{"overallScore":8}' } }] });
  try {
    const response = await require('../src/app/api/ai/evaluate/route.ts').POST(new Request('https://app.example/api/ai/evaluate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] }),
    }));
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /Tente novamente/);
  } finally { global.fetch = originalFetch; storedConfig = null; }
});

test('monitoring intake requires same-origin authentication and limits events', async () => {
  const route = require('../src/app/api/monitoring/events/route.ts');
  const event = { kind: 'client_error', route: '/talk', name: 'TypeError', fingerprint: '1234abcd' };
  const request = (origin, body = event) => new Request('https://app.example/api/monitoring/events', {
    method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body),
  });
  const previousOrigin = process.env.APP_ORIGIN;
  const originalError = console.error;
  const logs = [];
  process.env.APP_ORIGIN = 'https://app.example';
  console.error = line => logs.push(line);
  try {
    authenticated = false;
    assert.equal((await route.POST(request('https://evil.example'))).status, 403);
    assert.equal((await route.POST(request('https://app.example'))).status, 401);
    authenticated = true;
    assert.equal((await route.POST(request('https://app.example', { ...event, name: 'secret' }))).status, 400);
    for (let i = 0; i < 20; i++) assert.equal((await route.POST(request('https://app.example', { ...event, message: 'private data' }))).status, 204);
    assert.equal((await route.POST(request('https://app.example'))).status, 429);
    assert.equal(logs.length, 20);
    assert.ok(logs.every(line => !line.includes('private data') && !line.includes('test-user')));
  } finally {
    console.error = originalError;
    if (previousOrigin === undefined) delete process.env.APP_ORIGIN; else process.env.APP_ORIGIN = previousOrigin;
  }
});

test('service worker keeps private navigation out of cache and preserves other caches', async () => {
  const handlers = {}; const deleted = [];
  const self = { location: { origin: 'https://app.example' }, addEventListener: (name, fn) => handlers[name] = fn, clients: { claim: async () => {} } };
  const caches = { keys: async () => ['english-lab-v1', 'english-lab-public-v2', 'other-app'], delete: async key => deleted.push(key) };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../public/sw.js'), 'utf8'), { self, caches, URL, fetch: async () => ({ ok: true }) });
  let intercepted = false;
  handlers.fetch({ request: { method: 'GET', url: 'https://app.example/settings', mode: 'navigate' }, respondWith: () => intercepted = true });
  // Navigation is network-only with a public offline fallback, so no cache write is performed.
  assert.equal(intercepted, true);
  intercepted = false;
  handlers.fetch({ request: { method: 'GET', url: 'https://app.example/api/private', mode: 'cors' }, respondWith: () => intercepted = true });
  assert.equal(intercepted, false);
  let activation;
  handlers.activate({ waitUntil: p => activation = p });
  await activation;
  assert.deepEqual(deleted, ['english-lab-v1']);
});
