// Live decider: one request to OpenRouter's Decisions endpoint per analysis.
// Plain fetch, so nothing is sent beyond the request itself.

import { CHOICE_QUESTIONS, NOUL_QUESTIONS } from './public/questions.js';

export const DECISIONS_URL = 'https://openrouter.ai/api/alpha/decisions';
export const DEFAULT_MODEL = 'perplexity/pplx-decider-v1.3:free';

const USD_PER_INPUT_TOKEN = 0.02 / 1_000_000;
const DEFAULT_RETRY_MS = 1_000;
const MAX_RETRY_MS = 10_000;
const TIMEOUT_MS = 30_000;
const MAX_DETAIL_CHARS = 500;

export class UpstreamError extends Error {
  // status is the upstream HTTP status, or null when no response arrived.
  constructor(message, { status = null, detail } = {}) {
    super(message);
    this.name = 'UpstreamError';
    this.status = status;
    this.detail = detail;
  }
}

function buildQuestions() {
  const questions = {};
  for (const [name, { instructions, options }] of Object.entries(CHOICE_QUESTIONS)) {
    const criteria = Object.fromEntries(Object.entries(options).map(([id, option]) => [id, option.description]));
    questions[name] = { type: 'choice', instructions, criteria };
  }
  for (const [name, instructions] of Object.entries(NOUL_QUESTIONS)) {
    questions[name] = { type: 'noul', instructions };
  }
  return questions;
}

// The endpoint rejects unknown top-level fields, so the body is exactly these three.
export function buildRequest(text, model) {
  return { model, state: text, questions: buildQuestions() };
}

// usage.cost wins whenever it is a number, 0 included. Without it, a configured ':free' model is
// free; the upstream reports that model without the suffix, so only the configured id can tell.
export function costUsd(usage, model = '') {
  if (typeof usage?.cost === 'number') return usage.cost;
  if (String(model).endsWith(':free')) return 0;
  return (usage?.input_tokens ?? 0) * USD_PER_INPUT_TOKEN;
}

function normalizeAnswer(answer) {
  if (answer?.type === 'noul') return { type: 'noul', noul: answer.noul };
  if (answer?.type === 'choice') {
    const { choice, probabilities, confidence } = answer;
    return { type: 'choice', choice, probabilities, confidence };
  }
  return answer;
}

// model is the configured id, used only to price a response that lacks usage.cost.
export function normalizeResponse(json, model) {
  const answers = Object.fromEntries(
    Object.entries(json.answers).map(([name, answer]) => [name, normalizeAnswer(answer)]),
  );
  const usage = json.usage ?? {};
  return { model: json.model ?? null, answers, usage, costUsd: costUsd(usage, model) };
}

// Retry-After is seconds or an HTTP date; wait at most 10 s, and 1 s when it is absent.
export function retryDelayMs(header, now = Date.now()) {
  if (!header) return DEFAULT_RETRY_MS;
  const seconds = Number(header);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - now;
  if (!Number.isFinite(ms)) return DEFAULT_RETRY_MS;
  return Math.min(Math.max(ms, 0), MAX_RETRY_MS);
}

async function errorDetail(res) {
  const body = await res.text().catch(() => '');
  let detail = body;
  try {
    const json = JSON.parse(body);
    detail = json?.error?.message ?? json?.error ?? json?.message ?? body;
  } catch {
    // not JSON: keep the raw text
  }
  return String(detail).slice(0, MAX_DETAIL_CHARS) || undefined;
}

async function send(fetchImpl, init) {
  try {
    return await fetchImpl(DECISIONS_URL, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    throw new UpstreamError(`Decider request failed: ${err.message}`, { status: null });
  }
}

async function readAnswers(res, model) {
  const json = await res.json().catch(() => null);
  if (!json || typeof json.answers !== 'object' || json.answers === null) {
    throw new UpstreamError('Decider response had no answers', { status: res.status });
  }
  return normalizeResponse(json, model);
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function decide(text, { apiKey, model, fetchImpl = fetch, sleep = delay }) {
  const init = {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify(buildRequest(text, model)),
  };
  let res = await send(fetchImpl, init);
  if (res.status === 429) {
    await res.body?.cancel();
    await sleep(retryDelayMs(res.headers.get('retry-after')));
    res = await send(fetchImpl, init);
  }
  if (!res.ok) {
    throw new UpstreamError(`Decider returned HTTP ${res.status}`, { status: res.status, detail: await errorDetail(res) });
  }
  return readAnswers(res, model);
}
