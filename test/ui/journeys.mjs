// npm run test:ui: drives Chromium through the page's journeys (public/app.js wired to view.js and
// present.js) against a mock-mode server, and exits non-zero on any failed check or browser error.
// It covers what npm test (node --test on the pure functions and the server) cannot reach. It
// needs the dev dependencies (pnpm install) and makes no live call. Journeys run in separate
// browser contexts, as many at once as MORROW_TEST_WORKERS allows.

import { mkdtempSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchServer } from './launch-server.mjs';
import { envWithout } from '../helpers.mjs';
import { runJourney } from './harness.mjs';
import { DRAFT_JOURNEYS } from './drafts.mjs';
import { REQUEST_JOURNEYS } from './requests.mjs';
import { ROUTING_JOURNEYS } from './routing.mjs';

const JOURNEYS = [...ROUTING_JOURNEYS, ...DRAFT_JOURNEYS, ...REQUEST_JOURNEYS];

// MORROW_TEST_WORKERS when set; otherwise one fewer than the CPUs, as node --test does.
function workerCount(env = process.env) {
  const wanted = Number.parseInt(env.MORROW_TEST_WORKERS, 10) || availableParallelism() - 1;
  return Math.max(1, Math.min(JOURNEYS.length, wanted));
}

// The server runs in an empty directory, so no .env can give it a key, and the key is removed.
async function startMockServer() {
  const cwd = mkdtempSync(join(tmpdir(), 'compass-ui-'));
  const env = { ...envWithout('OPENROUTER_API_KEY'), DECIDER_MODE: 'mock' };
  const server = await launchServer({ cwd, env }).catch((err) => {
    rmSync(cwd, { recursive: true, force: true });
    throw err;
  });
  const stop = async () => {
    await server.stop();
    rmSync(cwd, { recursive: true, force: true });
  };
  const status = await (await fetch(`${server.url}/api/status`)).json();
  if (status.mode !== 'mock') {
    await stop();
    throw new Error(`the server started in ${status.mode} mode, not mock`);
  }
  return { url: server.url, stop };
}

async function runAll(browser, url, workers) {
  const reports = new Array(JOURNEYS.length);
  let next = 0;
  const worker = async () => {
    while (next < JOURNEYS.length) {
      const index = next++;
      reports[index] = await runJourney(browser, url, JOURNEYS[index]);
    }
  };
  await Promise.all(Array.from({ length: workers }, worker));
  return reports;
}

function print(reports) {
  let checks = 0;
  let failed = 0;
  for (const { name, results } of reports) {
    console.log(`\n${name}`);
    for (const { label, ok, detail } of results) {
      checks += 1;
      if (!ok) failed += 1;
      console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `\n         ${detail}` : ''}`);
    }
  }
  console.log(`\n${checks} checks in ${reports.length} journeys: ${checks - failed} passed, ${failed} failed`);
  return failed;
}

async function main() {
  const workers = workerCount();
  const server = await startMockServer();
  let browser;
  try {
    console.log(`Mock-mode server at ${server.url}; ${JOURNEYS.length} journeys in Chromium, ${workers} at a time`);
    browser = await chromium.launch();
    if (print(await runAll(browser, server.url, workers)) > 0) process.exitCode = 1;
  } finally {
    await browser?.close();
    await server.stop();
  }
}

main().catch((err) => {
  console.error(`npm run test:ui failed: ${err.message}`);
  process.exitCode = 1;
});
