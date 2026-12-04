// Health checks for a browser run: watches each page for console errors, page errors and
// failed requests, and records every /api/triage response. summarize() turns that into the
// run's verdict, its analysis count and its total API cost.

export const createHealth = () => ({ triage: [], consoleErrors: [], pageErrors: [], failedRequests: [], pending: [] });

const isTriage = (url) => new URL(url).pathname === '/api/triage';

async function onResponse(health, res) {
  const status = res.status();
  if (status >= 400) health.failedRequests.push(`${res.request().method()} ${res.url()}: HTTP ${status}`);
  if (!isTriage(res.url())) return;
  const body = await res.json().catch(() => null);
  health.triage.push({ status, mode: body?.mode, costUsd: body?.costUsd });
}

// page is a Playwright Page. A request still running when its context closes is reported as
// failed, so close a page only once it is idle.
export function watchPage(page, health) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') health.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => health.pageErrors.push(err.message));
  page.on('requestfailed', (req) => {
    health.failedRequests.push(`${req.method()} ${req.url()}: ${req.failure()?.errorText ?? 'failed'}`);
  });
  page.on('response', (res) => health.pending.push(onResponse(health, res)));
}

// Waits until every response seen so far has been read.
export async function settle(health) {
  await Promise.all(health.pending);
}

function triageProblems(triage, expectedMode) {
  if (!triage.length) return ['no /api/triage response was seen'];
  return triage.flatMap(({ status, mode, costUsd }, i) => [
    status !== 200 && `/api/triage call ${i + 1} returned HTTP ${status}`,
    mode !== expectedMode && `/api/triage call ${i + 1} reported mode "${mode}", not "${expectedMode}"`,
    status === 200 && !Number.isFinite(costUsd) && `/api/triage call ${i + 1} has no numeric costUsd`,
  ]).filter(Boolean);
}

export function summarize(health, expectedMode) {
  const problems = [
    ...triageProblems(health.triage, expectedMode),
    ...health.consoleErrors.map((text) => `console error: ${text}`),
    ...health.pageErrors.map((text) => `page error: ${text}`),
    ...health.failedRequests.map((text) => `failed request: ${text}`),
  ];
  const totalCostUsd = health.triage.reduce((sum, { costUsd }) => sum + (Number.isFinite(costUsd) ? costUsd : 0), 0);
  return {
    ok: problems.length === 0,
    problems,
    analyses: health.triage.length,
    triageOk: health.triage.filter(({ status, mode }) => status === 200 && mode === expectedMode).length,
    consoleErrors: health.consoleErrors.length,
    pageErrors: health.pageErrors.length,
    failedRequests: health.failedRequests.length,
    totalCostUsd,
  };
}
