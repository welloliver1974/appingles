const assert = require('node:assert/strict');

async function checkProduction({ fetchImpl = fetch, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), attempts = 3 } = {}) {
  const base = 'https://app-ingles-sable.vercel.app';
  let failed = [];
  for (let attempt = 1; attempt <= attempts; attempt++) {
    failed = [];
    for (const path of ['/api/health', '/login']) {
      try {
        const response = await fetchImpl(`${base}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(10000), cache: 'no-store' });
        assert.equal(response.status, 200);
        if (path === '/api/health') assert.equal((await response.json()).status, 'ok');
      } catch {
        failed.push(path);
      }
    }
    if (!failed.length) return;
    if (attempt < attempts) await wait(5000);
  }
  throw new Error(`Falha na verificação de produção: ${failed.join(', ')}`);
}

if (require.main === module) {
  checkProduction().then(() => console.log('Produção disponível.')).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { checkProduction };
