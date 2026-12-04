// Runs one browser journey in a fresh Chromium context and records its checks. Each journey also
// checks that the page logs no console errors, page errors or failed requests, and that every
// /api/triage response is HTTP 200 in mock mode. A journey that causes a failure on purpose names
// the exact problems it expects, and the run fails if they differ in any way.

import { createHealth, settle, summarize, watchPage } from './health.mjs';

const STEP_TIMEOUT_MS = 10_000;
// en-US: a date typed into a date input reads month, day, year.
const CONTEXT = { viewport: { width: 1280, height: 800 }, locale: 'en-US' };

export const isTriage = (url) => new URL(url).pathname === '/api/triage';

// One line of text, as a reader sees it: runs of whitespace become one space.
export const squash = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

const show = (value) => JSON.stringify(value);

function recorder() {
  const results = [];
  const check = (label, ok, detail = '') => results.push({ label, ok: Boolean(ok), detail: ok ? '' : detail });
  // Passes when actual deep-equals expected; the failure shows both.
  const same = (label, actual, expected) =>
    check(label, show(actual) === show(expected), `expected ${show(expected)}, got ${show(actual)}`);
  const includes = (label, text, part) =>
    check(label, String(text ?? '').includes(part), `expected ${show(part)} in ${show(text)}`);
  return { results, check, same, includes };
}

// Clicks Analyze (or Re-check) and waits until the page has applied the answer, or shown its error,
// and returns the JSON body the page sent. The waits and the click settle together, so a request that
// never comes fails the journey rather than crashing the run.
export async function analyze(page, trigger = '#analyze') {
  const [req] = await Promise.all([
    page.waitForRequest((r) => isTriage(r.url())),
    page.waitForResponse((r) => isTriage(r.url())),
    page.click(trigger),
  ]);
  await page.waitForFunction(() => document.getElementById('analyze').getAttribute('aria-busy') === 'false');
  return { sent: req.postDataJSON() };
}

export async function chooseExample(page, exampleId) {
  await page.click(`[data-example="${exampleId}"]`);
}

export const channelIds = (page) => page.$$eval('#channels li.channel', (cards) => cards.map((c) => c.dataset.channel));

export const textOf = async (page, selector) => squash(await page.textContent(selector));

// Removes each expected problem once; what is left over, and what never happened, both fail.
function compareProblems(problems, expected) {
  const unexpected = [...problems];
  const missing = [];
  for (const problem of expected) {
    const at = unexpected.indexOf(problem);
    if (at === -1) missing.push(problem);
    else unexpected.splice(at, 1);
  }
  return { unexpected, missing };
}

function pageHealthCheck(t, health, expectedProblems) {
  const { unexpected, missing } = compareProblems(summarize(health, 'mock').problems, expectedProblems);
  const detail = [...unexpected.map((p) => `unexpected: ${p}`), ...missing.map((p) => `expected but not seen: ${p}`)];
  t.check('check 8: no console errors, page errors or failed requests, and every /api/triage answer was HTTP 200 ' +
    'in mock mode' + (expectedProblems.length ? ` (besides the ${expectedProblems.length} caused on purpose)` : ''),
  detail.length === 0, detail.join('; '));
}

async function openPage(context, url, health) {
  const page = await context.newPage();
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  watchPage(page, health);
  const triageSent = [];
  page.on('request', (req) => isTriage(req.url()) && triageSent.push(req.postDataJSON()));
  await page.goto(url);
  await page.waitForFunction(() => document.getElementById('mode-badge').dataset.mode !== 'unknown');
  return { page, triageSent };
}

// journey: { name, run({ page, url, triageSent, check, same, includes }), expectedProblems?(url) }.
// triageSent lists the body of every /api/triage request the page has made so far.
export async function runJourney(browser, url, journey) {
  const t = recorder();
  const health = createHealth();
  const context = await browser.newContext(CONTEXT);
  try {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url });
    const { page, triageSent } = await openPage(context, url, health);
    await journey.run({ ...t, page, url, triageSent });
    await page.waitForLoadState('networkidle');
  } catch (err) {
    t.check('the journey ran to its end', false, err.message.split('\n')[0]);
  } finally {
    await settle(health);
    await context.close();
  }
  pageHealthCheck(t, health, journey.expectedProblems?.(url) ?? []);
  return { name: journey.name, results: t.results };
}
