import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createHealth, settle, summarize, watchPage } from './ui/health.mjs';

const triage = (status, mode, costUsd) => ({ status, mode, costUsd });

function healthWith(overrides = {}) {
  return { ...createHealth(), ...overrides };
}

// Stands in for a Playwright page: watchPage only subscribes to these four events.
function fakePage() {
  const page = new EventEmitter();
  page.response = (url, status, body) => ({
    url: () => url,
    status: () => status,
    request: () => ({ method: () => (url.endsWith('/api/triage') ? 'POST' : 'GET') }),
    json: async () => {
      if (body === undefined) throw new Error('not JSON');
      return body;
    },
  });
  return page;
}

test('a run with every triage HTTP 200 in the expected mode and no errors passes', () => {
  const summary = summarize(healthWith({ triage: [triage(200, 'live', 0), triage(200, 'live', 0)] }), 'live');
  assert.equal(summary.ok, true);
  assert.deepEqual(summary.problems, []);
  assert.equal(summary.analyses, 2);
  assert.equal(summary.totalCostUsd, 0);
});

test('a triage that is not HTTP 200, or reports another mode, fails the run', () => {
  const health = healthWith({ triage: [triage(502, undefined, undefined), triage(200, 'mock', 0)] });
  const summary = summarize(health, 'live');
  assert.equal(summary.ok, false);
  assert.deepEqual(summary.problems, [
    '/api/triage call 1 returned HTTP 502',
    '/api/triage call 1 reported mode "undefined", not "live"',
    '/api/triage call 2 reported mode "mock", not "live"',
  ]);
});

test('console errors, page errors and failed requests each fail the run', () => {
  const summary = summarize(healthWith({
    triage: [triage(200, 'live', 0)],
    consoleErrors: ['boom'],
    pageErrors: ['TypeError: x is undefined'],
    failedRequests: ['GET http://127.0.0.1:1/missing.js: HTTP 404'],
  }), 'live');
  assert.equal(summary.ok, false);
  assert.deepEqual(summary.problems, [
    'console error: boom',
    'page error: TypeError: x is undefined',
    'failed request: GET http://127.0.0.1:1/missing.js: HTTP 404',
  ]);
});

test('a run with no analysis at all fails', () => {
  assert.deepEqual(summarize(createHealth(), 'live').problems, ['no /api/triage response was seen']);
});

test('the total cost is the sum of costUsd, and a missing costUsd is a problem', () => {
  const health = healthWith({ triage: [triage(200, 'live', 0.00001), triage(200, 'live', 0.00002)] });
  const summary = summarize(health, 'live');
  assert.ok(Math.abs(summary.totalCostUsd - 0.00003) < 1e-12);
  const missing = summarize(healthWith({ triage: [triage(200, 'live', undefined)] }), 'live');
  assert.deepEqual(missing.problems, ['/api/triage call 1 has no numeric costUsd']);
});

test('watchPage records triage bodies, console and page errors, and failed or HTTP-error requests', async () => {
  const health = createHealth();
  const page = fakePage();
  watchPage(page, health);
  page.emit('console', { type: () => 'error', text: () => 'bad thing' });
  page.emit('console', { type: () => 'log', text: () => 'fine' });
  page.emit('pageerror', new Error('kaboom'));
  page.emit('requestfailed',
    { method: () => 'GET', url: () => 'http://h/x.js', failure: () => ({ errorText: 'net::ERR_FAILED' }) });
  page.emit('response', page.response('http://h/api/triage', 200, { mode: 'live', costUsd: 0 }));
  page.emit('response', page.response('http://h/api/triage', 502, undefined));
  page.emit('response', page.response('http://h/styles.css', 404, undefined));
  page.emit('response', page.response('http://h/app.js', 200, undefined));
  await settle(health);
  assert.deepEqual(health.consoleErrors, ['bad thing']);
  assert.deepEqual(health.pageErrors, ['kaboom']);
  assert.deepEqual(health.failedRequests, [
    'GET http://h/x.js: net::ERR_FAILED',
    'POST http://h/api/triage: HTTP 502',
    'GET http://h/styles.css: HTTP 404',
  ]);
  assert.deepEqual(health.triage, [triage(200, 'live', 0), triage(502, undefined, undefined)]);
});
