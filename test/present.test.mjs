import test from 'node:test';
import assert from 'node:assert/strict';
import { mockDecide } from '../mock-decider.mjs';
import { EXAMPLES } from '../public/examples.js';
import { CHANNELS } from '../public/rules.js';
import {
  PASSED_MESSAGE,
  badgeText,
  checklist,
  chooserOptions,
  costLine,
  countdown,
  deadlineView,
  draftFileName,
  draftText,
  errorMessage,
  formatCost,
  formatDateLabel,
  isUrgent,
  issueState,
  keepDraft,
  mergeFacts,
  nextFacts,
  plan,
  prefillFrom,
  rankLabel,
  redactionNotice,
  topIssues,
} from '../public/present.js';

const answersFor = (id) => mockDecide(EXAMPLES.find((e) => e.id === id).text).answers;
const channel = (id) => CHANNELS.find((c) => c.id === id);

test('the badge names the free model, another model, mock mode and an unknown status', () => {
  assert.equal(badgeText({ mode: 'live', model: 'perplexity/pplx-decider-v1.3:free' }),
    'Live · pplx-decider-v1.3 (free until December 10, 2026) via OpenRouter');
  assert.equal(badgeText({ mode: 'live', model: 'perplexity/pplx-decider-v9:free' }),
    'Live · pplx-decider-v9 (free) via OpenRouter');
  assert.equal(badgeText({ mode: 'live', model: 'perplexity/pplx-decider-v1.2' }),
    'Live · pplx-decider-v1.2 via OpenRouter');
  assert.equal(badgeText({ mode: 'mock', model: 'mock-keyword-rules' }), 'Mock mode');
  assert.equal(badgeText(null), 'Mode unknown');
});

test('cost shows $0.00 for nothing and two significant digits otherwise', () => {
  assert.equal(formatCost(0), '$0.00');
  assert.equal(formatCost(undefined), '$0.00');
  assert.equal(formatCost(0.00001854), '$0.000019');
  assert.equal(formatCost(0.00003), '$0.000030');
  assert.equal(formatCost(0.0000001), '$0.00000010');
  assert.equal(formatCost(1.5), '$1.50');
  assert.equal(costLine({ costUsd: 0.00003024, usage: { input_tokens: 1512 } }),
    'Analysis cost: $0.000030 · 1,512 tokens');
  assert.equal(costLine({ costUsd: 0, usage: { input_tokens: 0, cost: 0 } }), 'Analysis cost: $0.00 · 0 tokens');
});

test('the urgent banner shows from urgent_health 0.3', () => {
  assert.equal(isUrgent({ urgent_health: { noul: 0.3 } }), true);
  assert.equal(isUrgent({ urgent_health: { noul: 0.29 } }), false);
  assert.equal(isUrgent(answersFor('health')), false);
  assert.equal(isUrgent(mockDecide('My HMO denied my MRI and I need care urgently.').answers), true);
});

test('a confident issue routes itself; a vague one waits for a pick from its top 3', () => {
  assert.deepEqual(issueState(answersFor('health'), null).issueType, 'health_plan_denial');
  const vague = answersFor('vague');
  const state = issueState(vague, null);
  assert.equal(state.issueType, null);
  assert.equal(state.needsPick, true);
  assert.ok(state.confidence < 0.5);
  assert.deepEqual(chooserOptions('top', vague), ['subscription_cancel', 'other', 'health_plan_denial']);
  assert.equal(chooserOptions('all', vague).length, 7);
  assert.deepEqual(chooserOptions(null, vague), []);
  assert.deepEqual(issueState(vague, 'subscription_cancel').issueType, 'subscription_cancel');
});

test('topIssues breaks ties in issue-type order and tolerates missing probabilities', () => {
  assert.deepEqual(topIssues({ other: 0.5, deceptive_sale: 0.5 }, 2), ['deceptive_sale', 'other']);
  assert.deepEqual(topIssues(undefined), ['health_plan_denial', 'medical_debt_credit', 'financial_company']);
});

test('the checklist marks present, missing and unclear items, with hints for the last two', () => {
  const items = checklist(answersFor('vague'));
  const byKey = Object.fromEntries(items.map((item) => [item.key, item]));
  for (const key of ['has_company', 'has_amount', 'has_dates']) {
    assert.equal(byKey[key].symbol, '✗', key);
    assert.ok(byKey[key].hint, key);
  }
  const mixed = checklist({ has_company: { noul: 0.9 }, has_amount: { noul: 0.5 } });
  assert.equal(mixed[0].symbol, '✓');
  assert.equal(mixed[0].hint, null);
  assert.equal(mixed[1].symbol, '?');
  assert.ok(mixed[1].hint);
  assert.equal(mixed[2].status, 'unclear');
});

test('plan ranks the channels for each example case', () => {
  const ids = (id) => {
    const answers = answersFor(id);
    return plan(issueState(answers, null).issueType, answers).channels.map((c) => c.channel.id);
  };
  assert.deepEqual(ids('health'), ['plan_grievance', 'dmhc_imr']);
  assert.deepEqual(ids('subscription'), ['cancel_arl', 'card_dispute', 'ag_complaint', 'clra_letter']);
  assert.deepEqual(ids('deceptive'), ['clra_letter', 'card_dispute', 'ag_complaint', 'small_claims']);
  assert.deepEqual(ids('medical-debt'), ['credit_dispute', 'ag_complaint']);
  const picked = plan('subscription_cancel', answersFor('vague'));
  assert.deepEqual(picked.channels.map((c) => c.channel.id), ['cancel_arl', 'ag_complaint', 'clra_letter']);
  assert.ok(picked.channels.every((c) => c.reason));
  assert.equal(plan('other', {}).notes.length, 1);
  assert.equal(rankLabel(0), '1. Start here');
  assert.equal(rankLabel(2), '3. Then');
});

test("a 'by' countdown turns red at 7 days and says Passed once negative", () => {
  assert.deepEqual(countdown('by', 8), { text: '8 days left', tone: 'normal' });
  assert.deepEqual(countdown('by', 7), { text: '7 days left', tone: 'urgent' });
  assert.deepEqual(countdown('by', 1), { text: '1 day left', tone: 'urgent' });
  assert.deepEqual(countdown('by', 0), { text: 'Today is the last day', tone: 'urgent' });
  assert.deepEqual(countdown('by', -1), { text: PASSED_MESSAGE, tone: 'urgent' });
});

test("a 'from' countdown counts down to the day the step opens and is never red or Passed", () => {
  assert.deepEqual(countdown('from', 3), { text: 'Opens in 3 days', tone: 'wait' });
  assert.deepEqual(countdown('from', 1), { text: 'Opens in 1 day', tone: 'wait' });
  for (const days of [0, -1, -400]) assert.equal(countdown('from', days).tone, 'open');
  assert.equal(countdown('from', null), null);
});

test('deadlineView computes the date from the input and shows nothing for a cleared input', () => {
  const dmhc = channel('dmhc_imr').deadline;
  assert.deepEqual(deadlineView(dmhc, '2026-11-20', '2026-12-04'),
    { label: 'Apply by', date: '2027-05-20', countdown: { text: '167 days left', tone: 'normal' } });
  assert.equal(deadlineView(dmhc, '2026-06-01', '2026-12-04').countdown.text, PASSED_MESSAGE);
  assert.equal(deadlineView(dmhc, '', '2026-12-04'), null);
  assert.equal(deadlineView(dmhc, 'not a date', '2026-12-04'), null);
  assert.equal(deadlineView(null, '2026-11-20', '2026-12-04'), null);
  const grievance = deadlineView(channel('plan_grievance').deadline, '2026-10-01', '2026-12-04');
  assert.deepEqual(grievance.countdown, { text: 'Open now: you can take this step', tone: 'open' });
});

test('re-checking keeps the facts the user typed and refreshes the ones they left alone', () => {
  const first = prefillFrom({ company: 'Acme', amount: '$5', dates: [] });
  const typed = { ...first, name: 'Ana', amount: '$7' };
  const next = prefillFrom({ company: 'FitLoop Gym', amount: '$49.99', dates: [] });
  assert.deepEqual(mergeFacts(typed, first, next),
    { name: 'Ana', company: 'FitLoop Gym', amount: '$7', resolution: '' });
  assert.deepEqual(mergeFacts(undefined, undefined, next), next);
  assert.deepEqual(prefillFrom({ company: null, amount: null }), { name: '', company: '', amount: '', resolution: '' });
});

test('a new analysis keeps only the name, since the other facts belong to the case', () => {
  const first = prefillFrom({ company: 'FitLoop Gym', amount: '$49.99' });
  const typed = { name: 'Ana', company: 'Typed Co', amount: '$7', resolution: 'A refund' };
  const next = prefillFrom({ company: 'Golden Valley Health Plan', amount: null });
  assert.deepEqual(nextFacts('analyze', typed, first, next),
    { name: 'Ana', company: 'Golden Valley Health Plan', amount: '', resolution: '' });
  assert.deepEqual(nextFacts('recheck', typed, first, next), typed);
});

test('the IMR draft names the company, the dates and the redacted story', () => {
  const text = draftText(channel('dmhc_imr'), { name: 'Ana', company: 'Golden Valley Health Plan' },
    ['2026-11-03'], 'My SSN is [REDACTED].');
  assert.match(text, /Golden Valley Health Plan/);
  assert.match(text, /2026-11-03/);
  assert.match(text, /\[REDACTED\]/);
  assert.equal(draftFileName(channel('dmhc_imr')), 'complaint-compass-dmhc-imr.txt');
});

test('keepDraft closes a draft whose channel is no longer listed', () => {
  const draft = { channelId: 'dmhc_imr', text: 'x', edited: true };
  assert.equal(keepDraft(draft, ['plan_grievance', 'dmhc_imr']), draft);
  assert.equal(keepDraft(draft, ['cancel_arl']), null);
  assert.equal(keepDraft(null, ['cancel_arl']), null);
});

test('the redaction notice shows the count, and nothing when no number was removed', () => {
  assert.equal(redactionNotice(0), '');
  assert.match(redactionNotice(1), /^Removed 1 number that/);
  assert.match(redactionNotice(2), /^Removed 2 numbers that/);
});

test('date chips read as short dates', () => {
  assert.equal(formatDateLabel('2026-11-03'), 'Nov 3, 2026');
  assert.equal(formatDateLabel('garbage'), 'garbage');
});

test('failed analyses read as sentences for empty text, a decider failure and anything else', () => {
  assert.match(errorMessage(400, { error: 'text must be a non-empty string' }), /Describe what happened/);
  assert.match(errorMessage(413), /too long/);
  assert.match(errorMessage(502, { error: 'Decider returned HTTP 503', upstreamStatus: 503 }), /HTTP 503/);
  assert.match(errorMessage(502, { upstreamStatus: null }), /could not be reached/);
  assert.match(errorMessage(502, { upstreamStatus: 429 }), /busy/);
  assert.match(errorMessage(500, null), /HTTP 500/);
});
