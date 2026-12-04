import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import net from 'node:net';
import { createServer, deciderFor } from '../server.mjs';
import { UpstreamError } from '../decider.mjs';
import { resolveConfig } from '../config.mjs';
import { postJson, rawRequest } from './helpers.mjs';
import { VERIFIED_FREE } from './fixtures.mjs';

const ANSWER = { model: 'fake-model', answers: {}, usage: { input_tokens: 10 }, costUsd: 0.0000002 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The line is written when the server closes the response, which can be after the client has read it.
async function waitForLines(lines, count) {
  for (let i = 0; i < 100 && lines.length < count; i += 1) await sleep(10);
}

async function listen(options) {
  const lines = [];
  const server = createServer({ mode: 'live', model: 'configured', log: (line) => lines.push(line), ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, port: server.address().port, lines };
}

test('the server forwards redacted text capped at 8,000 characters', async (t) => {
  const seen = [];
  const { server, port } = await listen({ decide: async (text) => (seen.push(text), ANSWER) });
  t.after(() => server.close());
  const text = `SSN 123-45-6789, card 4111 1111 1111 1111. ${'x'.repeat(9000)}`;
  const res = await postJson(port, { text });
  assert.equal(res.status, 200);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].startsWith('SSN [REDACTED], card [REDACTED]. x'));
  assert.equal(seen[0].length, 8000);
  assert.deepEqual(JSON.parse(res.body), { mode: 'live', ...ANSWER, model: 'configured' });
});

test('GET /api/status reports the mode and configured model without calling the decider', async (t) => {
  let calls = 0;
  const { server, port } = await listen({ decide: async () => (calls += 1, ANSWER) });
  t.after(() => server.close());
  const res = await rawRequest(port, { path: '/api/status' });
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), { mode: 'live', model: 'configured' });
  assert.equal(calls, 0);
  assert.equal((await rawRequest(port, { method: 'POST', path: '/api/status' })).status, 405);
});

test('with DECIDER_MODEL unset, live triage reports the configured free model and costs 0', async (t) => {
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push(JSON.parse(init.body).model);
    return new Response(JSON.stringify(VERIFIED_FREE), { status: 200 });
  };
  const config = resolveConfig({ OPENROUTER_API_KEY: 'test-key' });
  const { server, port } = await listen(deciderFor(config, { fetchImpl }));
  t.after(() => server.close());
  const res = await postJson(port, { text: 'My HMO denied my MRI.' });
  assert.equal(res.status, 200, res.body);
  const body = JSON.parse(res.body);
  assert.equal(body.mode, 'live');
  assert.equal(body.model, 'perplexity/pplx-decider-v1.3:free');
  assert.equal(body.costUsd, 0);
  assert.deepEqual(sent, ['perplexity/pplx-decider-v1.3:free']);
  const status = JSON.parse((await rawRequest(port, { path: '/api/status' })).body);
  assert.deepEqual(status, { mode: 'live', model: 'perplexity/pplx-decider-v1.3:free' });
});

test('a free model without usage.cost still costs 0 at /api/triage', async (t) => {
  const reply = { ...VERIFIED_FREE, usage: { input_tokens: 225, output_tokens: 3 } };
  const fetchImpl = async () => new Response(JSON.stringify(reply), { status: 200 });
  const config = resolveConfig({ OPENROUTER_API_KEY: 'test-key' });
  const { server, port } = await listen(deciderFor(config, { fetchImpl }));
  t.after(() => server.close());
  assert.equal(JSON.parse((await postJson(port, { text: 'x' })).body).costUsd, 0);
});

test('an upstream error returns 502 naming its status, and the server keeps serving', async (t) => {
  let calls = 0;
  const decide = async () => {
    calls += 1;
    if (calls === 1) throw new UpstreamError('Decider returned HTTP 503', { status: 503, detail: 'busy' });
    if (calls === 2) throw new UpstreamError('Decider request failed: fetch failed', { status: null });
    return ANSWER;
  };
  const { server, port } = await listen({ decide });
  t.after(() => server.close());

  const first = await postJson(port, { text: 'hello' });
  assert.equal(first.status, 502);
  assert.deepEqual(JSON.parse(first.body), { error: 'Decider returned HTTP 503', upstreamStatus: 503, detail: 'busy' });

  const second = await postJson(port, { text: 'hello' });
  assert.equal(second.status, 502);
  assert.equal(JSON.parse(second.body).upstreamStatus, null);

  assert.equal((await postJson(port, { text: 'hello' })).status, 200);
});

test('an unexpected decider failure returns 500 with a JSON error', async (t) => {
  const { server, port } = await listen({ decide: async () => { throw new Error('boom'); } });
  t.after(() => server.close());
  const res = await postJson(port, { text: 'hello' });
  assert.equal(res.status, 500);
  assert.ok(JSON.parse(res.body).error);
});

test('a body over the size limit is refused with 413', async (t) => {
  const { server, port } = await listen({ decide: async () => ANSWER });
  t.after(() => server.close());
  const res = await postJson(port, { text: 'y'.repeat(300_000) });
  assert.equal(res.status, 413);
});

test('each request logs one line of method, path, status and latency, and no body', async (t) => {
  const { server, port, lines } = await listen({ decide: async () => ANSWER });
  t.after(() => server.close());
  await postJson(port, { text: 'secret story 123-45-6789' });
  await rawRequest(port, { path: '/rules.js?q=private' });
  await waitForLines(lines, 2);
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^POST \/api\/triage 200 \d+ms$/);
  assert.match(lines[1], /^GET \/rules\.js 200 \d+ms$/);
  assert.doesNotMatch(lines.join('\n'), /secret|6789|private/);
});

test('a request the client abandons before any response logs aborted in place of the status', async (t) => {
  let calls = 0;
  const { server, port, lines } = await listen({ decide: async () => (calls += 1, ANSWER) });
  t.after(() => server.close());
  const socket = net.connect(port, '127.0.0.1');
  await once(socket, 'connect');
  // 12 of the 1,000 promised body bytes, so the server is still reading when the client goes away.
  socket.write('POST /api/triage HTTP/1.1\r\nHost: 127.0.0.1\r\ncontent-type: application/json\r\n'
    + 'Content-Length: 1000\r\n\r\n{"text":"hi"');
  await sleep(100);
  socket.destroy();
  await waitForLines(lines, 1);
  await sleep(50); // long enough for a second line to show up, if one were written
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^POST \/api\/triage aborted \d+ms$/);
  assert.equal(calls, 0);
});
