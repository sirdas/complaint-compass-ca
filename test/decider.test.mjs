import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest, normalizeResponse, costUsd, decide, UpstreamError } from '../decider.mjs';
import { VERIFIED_FREE } from './fixtures.mjs';

// A real pplx-decider-v1.2 response, observed on 2026-12-04.
const VERIFIED = {
  model: 'perplexity/pplx-decider-v1.2-20261016',
  answers: {
    is_health: { type: 'noul', noul: 0.998 },
    kind: {
      type: 'choice',
      choice: 'health_plan_denial',
      probabilities: { health_plan_denial: 0.999, subscription_cancel: 0.0007 },
      confidence: 0.998,
    },
  },
  usage: { input_tokens: 158, output_tokens: 2, cost: 0.00000316 },
  provider: 'Perplexity',
};

const QUESTION_NAMES = ['issue_type', 'payment_method', 'plan_type', 'urgent_health', 'has_company', 'has_amount',
  'has_dates', 'has_what_happened', 'has_resolution', 'has_evidence'];

const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;

// The shapes pplx-decider-v1.3 accepts; it refuses a question without them.
function assertV13Shape(name, question) {
  if (question.type === 'noul') {
    assert.ok(nonEmpty(question.instructions) || question.criteria, `${name} needs instructions or criteria`);
  } else if (question.type === 'choice') {
    assert.ok(question.criteria && !Array.isArray(question.criteria) && typeof question.criteria === 'object', name);
    assert.ok(Object.values(question.criteria).every(nonEmpty), `${name} criteria need one-line descriptions`);
  } else if (question.type === 'score') {
    assert.ok(Array.isArray(question.criteria) && question.criteria.length === 2, `${name} needs [low, high]`);
  } else {
    assert.fail(`${name} has a type v1.3 does not take: ${question.type}`);
  }
}

test('buildRequest sends exactly model, state and the ten typed questions', () => {
  const body = buildRequest('Some text', 'perplexity/pplx-decider-v1.3:free');
  assert.deepEqual(Object.keys(body), ['model', 'state', 'questions']);
  assert.equal(body.model, 'perplexity/pplx-decider-v1.3:free');
  assert.equal(body.state, 'Some text');
  assert.deepEqual(Object.keys(body.questions), QUESTION_NAMES);
  for (const name of ['issue_type', 'payment_method', 'plan_type']) {
    assert.equal(body.questions[name].type, 'choice');
    assert.ok(Object.keys(body.questions[name].criteria).length >= 5);
  }
  for (const name of QUESTION_NAMES.slice(3)) {
    assert.equal(body.questions[name].type, 'noul');
    assert.ok(body.questions[name].instructions.length > 10);
  }
  assert.deepEqual(Object.keys(body.questions.issue_type.criteria), ['health_plan_denial', 'medical_debt_credit',
    'financial_company', 'card_charge_dispute', 'subscription_cancel', 'deceptive_sale', 'other']);
  for (const [name, question] of Object.entries(body.questions)) assertV13Shape(name, question);
});

test('normalizeResponse keeps the typed answers, the reported model and usage.cost', () => {
  const result = normalizeResponse(VERIFIED);
  assert.equal(result.model, 'perplexity/pplx-decider-v1.2-20261016');
  assert.deepEqual(result.answers, VERIFIED.answers);
  assert.deepEqual(result.usage, VERIFIED.usage);
  assert.equal(result.costUsd, 0.00000316);
});

test('without usage.cost the cost is input_tokens x $0.02 per million', () => {
  const result = normalizeResponse({ ...VERIFIED, usage: { input_tokens: 1512, output_tokens: 2 } });
  assert.ok(Math.abs(result.costUsd - 0.00003024) < 1e-12, String(result.costUsd));
});

test('costUsd is 0 when usage is missing', () => {
  assert.equal(costUsd(undefined), 0);
});

test('a free model costs 0, read from usage.cost or, without it, from the configured id', () => {
  const free = 'perplexity/pplx-decider-v1.3:free';
  assert.equal(normalizeResponse(VERIFIED_FREE, free).costUsd, 0);
  assert.equal(costUsd({ input_tokens: 225, output_tokens: 3 }, free), 0);
  // The ':free' suffix is read from the configured id: OpenRouter reports the free model without it.
  const reported = { ...VERIFIED_FREE, model: 'x:free', usage: { input_tokens: 1000 } };
  const paid = normalizeResponse(reported, 'perplexity/pplx-decider-v1.2');
  assert.ok(Math.abs(paid.costUsd - 0.00002) < 1e-12, String(paid.costUsd));
});

test('normalizeResponse drops fields outside the typed answer shape', () => {
  const result = normalizeResponse({
    model: 'm',
    answers: { a: { type: 'noul', noul: 0.4, extra: 1 }, b: { type: 'choice', choice: 'x', probabilities: { x: 1 },
      confidence: 1, rationale: 'no' } },
    usage: { input_tokens: 1 },
  });
  assert.deepEqual(result.answers, {
    a: { type: 'noul', noul: 0.4 },
    b: { type: 'choice', choice: 'x', probabilities: { x: 1 }, confidence: 1 },
  });
});

const jsonResponse = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

test('decide posts to OpenRouter with the bearer key and returns the normalized answer', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return jsonResponse(200, VERIFIED);
  };
  const result = await decide('text', { apiKey: 'test-key', model: 'm', fetchImpl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/alpha/decisions');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.authorization, 'Bearer test-key');
  assert.equal(JSON.parse(calls[0].init.body).state, 'text');
  assert.equal(result.costUsd, 0.00000316);
});

test('decide retries a 429 once after Retry-After, capped at 10 seconds', async () => {
  const waits = [];
  const responses = [jsonResponse(429, {}, { 'retry-after': '30' }), jsonResponse(200, VERIFIED)];
  const result = await decide('text', {
    apiKey: 'k', model: 'm', fetchImpl: async () => responses.shift(), sleep: async (ms) => waits.push(ms),
  });
  assert.deepEqual(waits, [10_000]);
  assert.equal(result.model, VERIFIED.model);
});

test('decide waits 1 second on a 429 without Retry-After and fails on a second 429', async () => {
  const waits = [];
  const fetchImpl = async () => jsonResponse(429, { error: { message: 'slow down' } });
  await assert.rejects(
    decide('text', { apiKey: 'k', model: 'm', fetchImpl, sleep: async (ms) => waits.push(ms) }),
    (err) => err instanceof UpstreamError && err.status === 429,
  );
  assert.deepEqual(waits, [1000]);
});

test('decide reports an upstream error with its status and message', async () => {
  const fetchImpl = async () => jsonResponse(400, { error: { message: 'Unknown field: foo' } });
  await assert.rejects(decide('text', { apiKey: 'k', model: 'm', fetchImpl }), (err) => {
    assert.ok(err instanceof UpstreamError);
    assert.equal(err.status, 400);
    assert.match(err.detail, /Unknown field: foo/);
    return true;
  });
});

test('decide reports a network failure as an upstream error with no status', async () => {
  const fetchImpl = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(decide('text', { apiKey: 'k', model: 'm', fetchImpl }),
    (err) => err instanceof UpstreamError && err.status === null && /fetch failed/.test(err.message));
});

test('a 200 response without answers is an upstream error, not an empty result', async () => {
  const fetchImpl = async () => jsonResponse(200, { model: 'm', usage: {} });
  await assert.rejects(decide('text', { apiKey: 'k', model: 'm', fetchImpl }),
    (err) => err instanceof UpstreamError && err.status === 200 && /no answers/.test(err.message));
});
