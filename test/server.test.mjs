import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { EXAMPLES } from '../public/examples.js';
import { startServer, rawRequest, postJson, envWithout, SERVER_PATH } from './helpers.mjs';

const QUESTION_NAMES = ['issue_type', 'payment_method', 'plan_type', 'urgent_health', 'has_company', 'has_amount',
  'has_dates', 'has_what_happened', 'has_resolution', 'has_evidence'];

// A cwd with no .env file, as in a fresh checkout; the key is removed so mock mode cannot reach the live API.
test('the server in mock mode', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'compass-'));
  const env = { ...envWithout('OPENROUTER_API_KEY'), DECIDER_MODE: 'mock', PORT: '0' };
  const { child, ready } = startServer({ env, cwd });
  t.after(() => {
    child.kill();
    rmSync(cwd, { recursive: true, force: true });
  });
  const port = await ready;

  const triage = async (n) => {
    const res = await postJson(port, { text: EXAMPLES[n - 1].text });
    assert.equal(res.status, 200, res.body);
    const body = JSON.parse(res.body);
    assert.deepEqual(Object.keys(body).sort(), ['answers', 'costUsd', 'mode', 'model', 'usage']);
    assert.equal(body.mode, 'mock');
    assert.equal(body.costUsd, 0);
    assert.deepEqual(Object.keys(body.answers), QUESTION_NAMES);
    return body.answers;
  };

  await t.test('case 1 is an HMO health plan denial', async () => {
    const answers = await triage(1);
    assert.equal(answers.issue_type.type, 'choice');
    assert.equal(answers.issue_type.choice, 'health_plan_denial');
    assert.equal(answers.plan_type.choice, 'hmo_or_managed_care');
    assert.equal(answers.urgent_health.type, 'noul');
  });

  await t.test('case 2 is a subscription paid by credit card', async () => {
    const answers = await triage(2);
    assert.equal(answers.issue_type.choice, 'subscription_cancel');
    assert.equal(answers.payment_method.choice, 'credit_card');
  });

  await t.test('case 3 is a deceptive sale paid by credit card', async () => {
    const answers = await triage(3);
    assert.equal(answers.issue_type.choice, 'deceptive_sale');
    assert.equal(answers.payment_method.choice, 'credit_card');
  });

  await t.test('case 4 is medical debt, and its urgent care bill is not urgent', async () => {
    const answers = await triage(4);
    assert.equal(answers.issue_type.choice, 'medical_debt_credit');
    assert.ok(answers.urgent_health.noul < 0.3, String(answers.urgent_health.noul));
  });

  await t.test('case 5 is low confidence and missing company, amount and dates', async () => {
    const answers = await triage(5);
    assert.ok(answers.issue_type.confidence < 0.5, String(answers.issue_type.confidence));
    for (const name of ['has_company', 'has_amount', 'has_dates']) {
      assert.ok(answers[name].noul <= 0.4, `${name} ${answers[name].noul}`);
    }
  });

  await t.test('bad triage requests get 400 with a JSON error', async () => {
    const bad = [
      { body: JSON.stringify({ text: '   ' }) },
      { body: 'not json' },
      { body: undefined },
      { body: JSON.stringify({ text: 42 }) },
    ];
    for (const { body } of bad) {
      const res = await rawRequest(port, { method: 'POST', path: '/api/triage', body });
      assert.equal(res.status, 400, `${body} -> ${res.status}`);
      assert.match(res.headers['content-type'], /application\/json/);
      assert.ok(JSON.parse(res.body).error);
    }
  });

  await t.test('GET /api/status names mock mode, for the badge on first load', async () => {
    const res = await rawRequest(port, { path: '/api/status' });
    assert.equal(res.status, 200);
    assert.deepEqual(JSON.parse(res.body), { mode: 'mock', model: 'mock-keyword-rules' });
  });

  await t.test('GET /api/triage is not allowed', async () => {
    const res = await rawRequest(port, { path: '/api/triage' });
    assert.equal(res.status, 405);
  });

  await t.test('GET /rules.js serves the shared module as JavaScript', async () => {
    const res = await rawRequest(port, { path: '/rules.js' });
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /javascript/);
    assert.match(res.body, /export function route|export \{[^}]*route/);
  });

  await t.test('raw traversal paths never leave public/', async () => {
    for (const path of ['/..%2f.env', '/%2e%2e/server.mjs', '/../server.mjs', '/..%2fserver.mjs',
      '/%2e%2e%2fpackage.json', '/..%5cserver.mjs', '/.%2e/.%2e/etc/passwd']) {
      const res = await rawRequest(port, { path });
      assert.ok([400, 403, 404].includes(res.status), `${path} -> ${res.status}`);
      assert.doesNotMatch(res.body, /createServer|"scripts"|root:/, path);
    }
  });

  await t.test('a missing file is 404', async () => {
    assert.equal((await rawRequest(port, { path: '/nope.js' })).status, 404);
  });
});

// A made-up key: the test asks only for /api/status, which never reaches the decider.
test('with a key and DECIDER_MODEL unset, the server reports live mode and the free model', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'compass-'));
  const env = { ...envWithout('OPENROUTER_API_KEY'), OPENROUTER_API_KEY: 'not-a-real-key', PORT: '0' };
  const { child, output, ready } = startServer({ env, cwd });
  t.after(() => {
    child.kill();
    rmSync(cwd, { recursive: true, force: true });
  });
  const port = await ready;
  const res = await rawRequest(port, { path: '/api/status' });
  assert.deepEqual(JSON.parse(res.body), { mode: 'live', model: 'perplexity/pplx-decider-v1.3:free' });
  assert.match(output.stdout, /\(live, perplexity\/pplx-decider-v1\.3:free\)/);
});

test('DECIDER_MODE=live without OPENROUTER_API_KEY stops at startup and names the variable', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'compass-'));
  const env = { ...envWithout('OPENROUTER_API_KEY'), DECIDER_MODE: 'live', PORT: '0' };
  const child = spawn(process.execPath, [SERVER_PATH], { env, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk) => (stderr += chunk));
  const [code] = await once(child, 'exit');
  rmSync(cwd, { recursive: true, force: true });
  assert.notEqual(code, 0);
  assert.match(stderr, /OPENROUTER_API_KEY/);
});

// Vercel imports server.mjs and serves its default export, with the settings in the environment;
// it never runs the file directly, so the module must not start its own server.
test('the default export serves the app the way Vercel calls it', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'compass-'));
  const env = { ...envWithout('OPENROUTER_API_KEY'), DECIDER_MODE: 'mock' };
  const host = `import http from 'node:http';
    const { default: handler } = await import(${JSON.stringify(pathToFileURL(SERVER_PATH).href)});
    if (typeof handler !== 'function') throw new Error('server.mjs has no default export function');
    const server = http.createServer(handler).listen(0, '127.0.0.1',
      () => console.log('listening on http://localhost:' + server.address().port));`;
  const { child, ready } = startServer({ env, cwd, args: ['--input-type=module', '-e', host] });
  t.after(() => {
    child.kill();
    rmSync(cwd, { recursive: true, force: true });
  });
  const port = await ready;
  const status = await rawRequest(port, { path: '/api/status' });
  assert.deepEqual(JSON.parse(status.body), { mode: 'mock', model: 'mock-keyword-rules' });
  const triage = await postJson(port, { text: EXAMPLES[0].text });
  assert.equal(triage.status, 200, triage.body);
  assert.equal(JSON.parse(triage.body).answers.issue_type.choice, 'health_plan_denial');
  const page = await rawRequest(port, { path: '/' });
  assert.equal(page.status, 200);
  assert.match(page.headers['content-type'], /text\/html/);
});
