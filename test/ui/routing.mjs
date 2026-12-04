// Journeys for the example chips, Analyze and its busy state, the ranked channels, the
// low-confidence chooser and its picks, Re-check, and the urgent banner.

import { EXAMPLES } from '../../public/examples.js';
import { COMPLETENESS_HINTS, COMPLETENESS_LABELS, URGENT_MESSAGE } from '../../public/rules.js';
import { analyze, channelIds, chooseExample, squash, textOf } from './harness.mjs';

const ROUTES = {
  health: ['plan_grievance', 'dmhc_imr'],
  subscription: ['cancel_arl', 'card_dispute', 'ag_complaint', 'clra_letter'],
  deceptive: ['clra_letter', 'card_dispute', 'ag_complaint', 'small_claims'],
  'medical-debt': ['credit_dispute', 'ag_complaint'],
};
// The vague case reports no payment method, so a Subscription pick lists no card dispute.
const SUBSCRIPTION_PICKED = ['cancel_arl', 'ag_complaint', 'clra_letter'];
const RESULT_HEADINGS = ['issue-title', 'check-title', 'facts-title', 'channels-title'];
const COST = /^Analysis cost: \$0\.00 · \d[\d,]* tokens$/;
const URGENT_TEXT = 'My HMO denied my MRI and I need care urgently.';

const pickIssue = (page, issueType) => page.click(`[data-action="pick-issue"][data-issue="${issueType}"]`);
const draftOpenFor = (page) => page.$eval('#draft', (slot) => slot.querySelector('#draft-text') !== null);

async function routedCase(page, t, example) {
  await analyze(page);
  t.same(`check 1: "${example.label}" renders the issue card, checklist, key facts and channels in order`,
    await page.$$eval('#results h2', (headings) => headings.map((h) => h.id)), RESULT_HEADINGS);
  t.same(`check 1: "${example.label}" ranks the channels`, await channelIds(page), ROUTES[example.id]);
  const cost = await textOf(page, '#cost');
  t.check(`check 8: "${example.label}" shows the cost readout at $0.00`, COST.test(cost),
    `got ${JSON.stringify(cost)}`);
}

async function chipsAndRouting({ page, triageSent, ...t }) {
  t.same('check 8: the badge reads "Mock mode" on first load', await textOf(page, '#mode-badge'), 'Mock mode');
  t.same('check 8: loading the page sent no /api/triage request', triageSent.length, 0);
  for (const example of EXAMPLES) {
    await chooseExample(page, example.id);
    t.same(`check 1: the "${example.label}" chip fills the textarea`, await page.inputValue('#complaint'),
      example.text);
    if (ROUTES[example.id]) await routedCase(page, t, example);
  }
}

// While the request is held: reads the busy state, tries a second submit, then lets the request go.
async function busyWhileHeld(page, release) {
  try {
    await page.waitForFunction(() => document.getElementById('analyze').disabled);
    const busy = await page.$eval('#analyze', (b) => ({ busy: b.getAttribute('aria-busy'), text: b.textContent }));
    await page.$eval('#triage-form', (form) => form.requestSubmit());
    return busy;
  } finally {
    release();
  }
}

async function busyState({ page, triageSent, ...t }) {
  await chooseExample(page, 'health');
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route('**/api/triage', async (route) => {
    await held;
    await route.continue();
  });
  const [busy] = await Promise.all([busyWhileHeld(page, release), analyze(page)]);
  await page.unroute('**/api/triage');
  t.same('Analyze shows its busy state while the request runs', busy, { busy: 'true', text: 'Analyzing…' });
  t.same('a second submit while busy sends no second request', triageSent.length, 1);
  const idle = await page.$eval('#analyze', (b) => ({ disabled: b.disabled, text: b.textContent }));
  t.same('Analyze recovers after the answer', idle, { disabled: false, text: 'Analyze' });
}

async function missingItem(page, key) {
  return page.$$eval('#checklist li.check', (items, label) => {
    const item = items.find((li) => li.querySelector('strong')?.textContent === label);
    return item && { missing: item.classList.contains('check-missing'),
      symbol: item.querySelector('.check-mark').textContent, hint: item.querySelector('.hint')?.textContent };
  }, COMPLETENESS_LABELS[key]);
}

async function vagueChooser(page, t) {
  await chooseExample(page, 'vague');
  await analyze(page);
  t.same('check 2: the vague case opens "Which fits best?" with three options',
    await page.$$eval('#issue fieldset.chooser [data-action="pick-issue"]', (b) => b.length), 3);
  t.same('check 2: no channel cards show before a pick', await channelIds(page), []);
  for (const key of ['has_company', 'has_amount', 'has_dates']) {
    t.same(`check 2: the checklist marks ${COMPLETENESS_LABELS[key]} ✗ with its hint`, await missingItem(page, key),
      { missing: true, symbol: '✗', hint: COMPLETENESS_HINTS[key] });
  }
  await pickIssue(page, 'subscription_cancel');
  t.same('check 2: picking Subscription shows the subscription channels', await channelIds(page), SUBSCRIPTION_PICKED);
}

// Review focus 1: Re-check keeps a typed key fact and the pick.
async function recheckKeeps(page, t) {
  await page.fill('#fact-company', 'Typed Gym LLC');
  await page.focus('#complaint');
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' It is FitLoop Gym. They charged me $49.99 on November 1, 2026.');
  const { sent } = await analyze(page, '[data-action="recheck"]');
  t.includes('Re-check sends the edited text', sent.text, 'FitLoop Gym');
  t.same('Re-check keeps the Company the user typed', await page.inputValue('#fact-company'), 'Typed Gym LLC');
  t.same('Re-check keeps the pick and its channels', await channelIds(page), SUBSCRIPTION_PICKED);
}

// Review focus 2: a re-route keeps a draft whose channel is still listed and closes one that is not.
async function rerouteDraft(page, t) {
  await page.click('[data-action="draft"][data-channel="ag_complaint"]');
  await page.click('[data-action="change-issue"]');
  await pickIssue(page, 'medical_debt_credit');
  t.check('a re-route keeps the open draft when its channel is still listed', await draftOpenFor(page));
  await page.click('[data-action="change-issue"]');
  await pickIssue(page, 'health_plan_denial');
  t.same('a re-route closes the draft when its channel is no longer listed', await draftOpenFor(page), false);
}

async function chooserAndPicks({ page, ...t }) {
  await vagueChooser(page, t);
  await recheckKeeps(page, t);
  await rerouteDraft(page, t);
}

async function urgentBanner({ page, ...t }) {
  await page.fill('#complaint', URGENT_TEXT);
  await analyze(page);
  t.same('check 3: an urgent health text shows the urgent banner',
    squash(await page.$eval('#urgent', (slot) => slot.querySelector('[role="alert"]')?.textContent)), URGENT_MESSAGE);
  await chooseExample(page, 'health');
  await analyze(page);
  t.same('check 3: the health case shows no urgent banner', await page.$eval('#urgent', (slot) => slot.innerHTML), '');
}

export const ROUTING_JOURNEYS = [
  { name: 'Example chips, Analyze and the ranked channels (checks 1 and 8)', run: chipsAndRouting },
  { name: 'Analyze busy state', run: busyState },
  { name: 'Low-confidence chooser, picks and Re-check (check 2)', run: chooserAndPicks },
  { name: 'Urgent banner (check 3)', run: urgentBanner },
];
