// Complaint Compass CA server: static files from public/ plus POST /api/triage.
// Stateless: it writes nothing to disk and logs one line per request (method,
// path, status, latency), never bodies, headers or the key. A request the client
// abandons before its response finishes logs 'aborted' where the status would be.

import http from 'node:http';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { redact } from './public/rules.js';
import { decide as liveDecide, UpstreamError } from './decider.mjs';
import { mockDecide, MOCK_MODEL } from './mock-decider.mjs';
import { resolveConfig } from './config.mjs';
import { serveStatic } from './static.mjs';

const PUBLIC_DIR = fileURLToPath(new URL('./public/', import.meta.url));
const MAX_BODY_BYTES = 100_000;
const MAX_TEXT_CHARS = 8_000;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, value, headers = {}) {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(body);
}

// Reads to the end even past the limit, so the client sees the 413 instead of a reset.
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > MAX_BODY_BYTES) reject(new HttpError(413, 'Request body is too large'));
      else resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

function parseText(body) {
  if (!body.trim()) throw new HttpError(400, 'Send JSON like {"text": "what happened"}');
  let value;
  try {
    value = JSON.parse(body);
  } catch {
    throw new HttpError(400, 'Request body must be JSON');
  }
  if (typeof value?.text !== 'string' || !value.text.trim()) {
    throw new HttpError(400, 'text must be a non-empty string');
  }
  return value.text;
}

// The page reads this on load to show the mode badge; it never calls the decider.
function handleStatus(req, res, { mode, model }) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Use GET' }, { allow: 'GET' });
  return sendJson(res, 200, { mode, model });
}

// model is the configured id, not the one the upstream reports: OpenRouter drops ':free' from it.
async function handleTriage(req, res, { mode, model, decide }) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Use POST' }, { allow: 'POST' });
  const text = parseText(await readBody(req));
  // Redact before capping, so the cap cannot cut a number short of the redaction pattern.
  const forwarded = redact(text).text.slice(0, MAX_TEXT_CHARS);
  try {
    const { answers, usage, costUsd } = await decide(forwarded);
    sendJson(res, 200, { mode, model, answers, usage, costUsd });
  } catch (err) {
    if (!(err instanceof UpstreamError)) throw err;
    const detail = err.detail ? { detail: err.detail } : {};
    sendJson(res, 502, { error: err.message, upstreamStatus: err.status, ...detail });
  }
}

function route(req, res, options) {
  const pathname = req.url.split('?')[0];
  if (pathname === '/api/triage') return handleTriage(req, res, options);
  if (pathname === '/api/status') return handleStatus(req, res, options);
  if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' });
  return serveStatic(req, res, options.publicDir, sendJson);
}

function fail(res, err) {
  if (res.headersSent) return res.destroy();
  if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
  return sendJson(res, 500, { error: 'Internal server error' });
}

// options: { mode, model, decide(text) -> { answers, usage, costUsd }, log?, publicDir? }
export function createHandler({ log = console.log, publicDir = PUBLIC_DIR, ...options }) {
  return (req, res) => {
    const started = performance.now();
    // statusCode reads 200 until writeHead runs, so an abandoned request would otherwise log a success.
    res.on('close', () => {
      const status = res.writableFinished ? res.statusCode : 'aborted';
      log(`${req.method} ${req.url.split('?')[0]} ${status} ${Math.round(performance.now() - started)}ms`);
    });
    Promise.resolve(route(req, res, { ...options, publicDir })).catch((err) => fail(res, err));
  };
}

export const createServer = (options) => http.createServer(createHandler(options));

// A local .env is optional: turns and CI pass settings through the environment, which wins.
function loadDotEnv() {
  const file = path.resolve(process.cwd(), '.env');
  if (!existsSync(file)) return;
  if (typeof process.loadEnvFile === 'function') process.loadEnvFile(file);
  else console.warn('Skipping .env: this Node version cannot load it (needs 20.12 or later).');
}

// fetchImpl reaches the live decider, so a test can stand in for OpenRouter.
export function deciderFor(config, { fetchImpl } = {}) {
  if (config.mode !== 'live') return { mode: config.mode, model: MOCK_MODEL, decide: async (text) => mockDecide(text) };
  const options = { apiKey: config.apiKey, model: config.model, fetchImpl };
  return { mode: 'live', model: config.model, decide: (text) => liveDecide(text, options) };
}

// Vercel imports this module and calls the default export for each request, with the settings in
// the project's environment variables. It never runs the file directly, so main() does not run there.
let deployed;
export default function handler(req, res) {
  deployed ??= createHandler(deciderFor(resolveConfig(process.env)));
  return deployed(req, res);
}

function main() {
  loadDotEnv();
  let config;
  try {
    config = resolveConfig(process.env);
  } catch (err) {
    console.error(`Complaint Compass CA cannot start: ${err.message}`);
    process.exit(1);
  }
  const server = createServer(deciderFor(config));
  // Loopback only: this process holds the API key and should not be a proxy for the network.
  server.listen(config.port, '127.0.0.1', () => {
    const model = config.mode === 'live' ? config.model : 'mock keyword rules';
    console.log(`Complaint Compass CA listening on http://localhost:${server.address().port} (${config.mode}, ${model})`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
