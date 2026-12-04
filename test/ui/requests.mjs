// Journeys for what the page sends and what it says when a request fails: redaction before
// sending, and readable 400 and 502 messages.

import { errorMessage, redactionNotice } from '../../public/present.js';
import { analyze, chooseExample, textOf } from './harness.mjs';

const SSN = '123-45-6789';
const WITH_SSN =
  `Golden Valley Health Plan denied my MRI on November 3, 2026. My SSN is ${SSN}. I want the MRI approved.`;
// The body server.mjs sends when the decider fails: HTTP 502 naming the upstream status.
const UPSTREAM_FAILURE = { error: 'The decision model did not answer', upstreamStatus: 500 };

const visibleText = (page, selector) =>
  page.$eval(selector, (el) => (el.hidden ? null : el.textContent.replace(/\s+/g, ' ').trim()));
const buttonState = (page) => page.$eval('#analyze', (b) => ({ disabled: b.disabled, text: b.textContent }));

async function redaction({ page, ...t }) {
  await page.fill('#complaint', WITH_SSN);
  const { sent } = await analyze(page);
  t.includes('check 7: the request body has [REDACTED]', sent.text, 'My SSN is [REDACTED].');
  t.check('check 7: the request body does not have the number',
    !sent.text.includes(SSN) && !sent.text.includes(SSN.replaceAll('-', '')), `sent ${JSON.stringify(sent.text)}`);
  t.same('check 7: the redaction notice shows a count of 1', await visibleText(page, '#redaction-notice'),
    redactionNotice(1));
  t.includes('check 7: the notice names the count', await textOf(page, '#redaction-notice'), 'Removed 1 number');
}

async function emptyText(page, t, triageSent) {
  await page.fill('#complaint', '   ');
  await page.click('#analyze');
  t.same('empty text shows the readable 400 message', await visibleText(page, '#form-error'), errorMessage(400));
  t.same('empty text sends no request', triageSent.length, 0);
}

async function deciderFailure(page, t) {
  await page.route('**/api/triage', (route) =>
    route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify(UPSTREAM_FAILURE) }));
  await chooseExample(page, 'health');
  await analyze(page);
  await page.unroute('**/api/triage');
  t.same('a 502 from the decider shows the readable message', await visibleText(page, '#form-error'),
    errorMessage(502, UPSTREAM_FAILURE));
  t.same('Analyze recovers after a 502', await buttonState(page), { disabled: false, text: 'Analyze' });
  await analyze(page);
  t.same('the next answer clears the message and shows results',
    await page.$eval('#form-error', (el) => el.hidden) && await page.$eval('#results', (el) => !el.hidden), true);
}

async function readableErrors({ page, triageSent, ...t }) {
  await emptyText(page, t, triageSent);
  await deciderFailure(page, t);
}

export const REQUEST_JOURNEYS = [
  { name: 'Redaction before sending (check 7)', run: redaction },
  {
    name: 'Readable 400 and 502 messages',
    run: readableErrors,
    // The simulated 502, as the page watcher reports it; Chromium logs every HTTP error response.
    expectedProblems: (url) => [
      '/api/triage call 1 returned HTTP 502',
      '/api/triage call 1 reported mode "undefined", not "mock"',
      'console error: Failed to load resource: the server responded with a status of 502 (Bad Gateway)',
      `failed request: POST ${url}/api/triage: HTTP 502`,
    ],
  },
];
