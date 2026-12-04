import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchServer } from './ui/launch-server.mjs';
import { envWithout } from './helpers.mjs';

// A cwd with no .env file; the key is removed so the server cannot reach the live API.
function mockEnv(t, extra = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'compass-demo-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return { cwd, env: { ...envWithout('OPENROUTER_API_KEY'), DECIDER_MODE: 'mock', ...extra } };
}

test('launchServer starts the app on a free port, reports its log, and stops it', async (t) => {
  const lines = [];
  const server = await launchServer({ ...mockEnv(t, { PORT: '3' }), onLog: (line) => lines.push(line) });
  t.after(() => server.stop());
  assert.match(server.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.notEqual(server.port, 3);
  const res = await fetch(`${server.url}/api/status`);
  assert.deepEqual(await res.json(), { mode: 'mock', model: 'mock-keyword-rules' });
  await server.stop();
  assert.ok(lines.some((line) => line.startsWith('Complaint Compass CA listening on')), lines.join('\n'));
  assert.ok(lines.some((line) => /^GET \/api\/status 200 \d+ms$/.test(line)), lines.join('\n'));
  await assert.rejects(fetch(`${server.url}/api/status`));
});

test('launchServer rejects with the server message when the server cannot start', async (t) => {
  await assert.rejects(launchServer(mockEnv(t, { DECIDER_MODE: 'bogus' })), /DECIDER_MODE must be "live" or "mock"/);
});
