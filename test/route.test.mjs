import test from 'node:test';
import assert from 'node:assert/strict';
import { route, CHANNELS, NOTES } from '../public/rules.js';

const ids = (result) => result.channels.map((c) => c.id);

test('health_plan_denial with an HMO goes to the plan, then DMHC', () => {
  const result = route({ issueType: 'health_plan_denial', planType: 'hmo_or_managed_care' });
  assert.deepEqual(ids(result), ['plan_grievance', 'dmhc_imr']);
  assert.deepEqual(result.notes, []);
});

// Some PPO plans are DMHC-regulated, so a PPO lists both regulators and says how to tell which.
test('health_plan_denial with a PPO goes to the plan, then the Department of Insurance or the DMHC', () => {
  const result = route({ issueType: 'health_plan_denial', planType: 'ppo_insurance_policy' });
  assert.deepEqual(ids(result), ['plan_grievance', 'cdi_imr', 'dmhc_imr']);
  assert.deepEqual(result.notes, [NOTES.unknownPlan]);
});

for (const planType of ['employer_self_funded', 'medicare']) {
  test(`health_plan_denial with ${planType} goes to the plan with the federal-appeal note`, () => {
    const result = route({ issueType: 'health_plan_denial', planType });
    assert.deepEqual(ids(result), ['plan_grievance']);
    assert.equal(result.notes.length, 1);
    assert.match(result.notes[0], /federal appeal process/);
    assert.match(result.notes[0], /1-888-466-2219/);
  });
}

test('health_plan_denial with an unknown plan lists both regulators and says how to tell', () => {
  const result = route({ issueType: 'health_plan_denial', planType: 'not_health_or_unknown' });
  assert.deepEqual(ids(result), ['plan_grievance', 'dmhc_imr', 'cdi_imr']);
  assert.equal(result.notes.length, 1);
  assert.match(result.notes[0], /DMHC or the Department of Insurance/);
});

test('medical_debt_credit goes to the credit dispute, then the Attorney General', () => {
  assert.deepEqual(ids(route({ issueType: 'medical_debt_credit' })), ['credit_dispute', 'ag_complaint']);
});

test('financial_company goes to DFPI, then CFPB', () => {
  assert.deepEqual(ids(route({ issueType: 'financial_company' })), ['dfpi', 'cfpb']);
});

test('card_charge_dispute goes to the card issuer, the Attorney General, then small claims', () => {
  assert.deepEqual(ids(route({ issueType: 'card_charge_dispute', paymentMethod: 'credit_card' })), [
    'card_dispute',
    'ag_complaint',
    'small_claims',
  ]);
});

for (const paymentMethod of ['credit_card', 'debit_card']) {
  test(`subscription_cancel paid by ${paymentMethod} includes the card dispute`, () => {
    assert.deepEqual(ids(route({ issueType: 'subscription_cancel', paymentMethod })), [
      'cancel_arl',
      'card_dispute',
      'ag_complaint',
      'clra_letter',
    ]);
  });

  test(`deceptive_sale paid by ${paymentMethod} includes the card dispute`, () => {
    assert.deepEqual(ids(route({ issueType: 'deceptive_sale', paymentMethod })), [
      'clra_letter',
      'card_dispute',
      'ag_complaint',
      'small_claims',
    ]);
  });
}

test('subscription_cancel paid by bank transfer leaves out the card dispute', () => {
  assert.deepEqual(ids(route({ issueType: 'subscription_cancel', paymentMethod: 'bank_transfer_or_p2p' })), [
    'cancel_arl',
    'ag_complaint',
    'clra_letter',
  ]);
});

test('deceptive_sale paid by bank transfer leaves out the card dispute', () => {
  assert.deepEqual(ids(route({ issueType: 'deceptive_sale', paymentMethod: 'bank_transfer_or_p2p' })), [
    'clra_letter',
    'ag_complaint',
    'small_claims',
  ]);
});

test('other goes to the Attorney General with a note asking for the key facts', () => {
  const result = route({ issueType: 'other' });
  assert.deepEqual(ids(result), ['ag_complaint']);
  assert.match(result.notes[0], /company, amount, dates, and what you want/);
});

test('an unrecognised issue type routes like other', () => {
  assert.deepEqual(route({ issueType: 'nonsense' }), route({ issueType: 'other' }));
});

test('every routed channel has a reason and exists in CHANNELS', () => {
  const known = new Set(CHANNELS.map((c) => c.id));
  const issueTypes = ['health_plan_denial', 'medical_debt_credit', 'financial_company', 'card_charge_dispute',
    'subscription_cancel', 'deceptive_sale', 'other'];
  for (const issueType of issueTypes) {
    for (const entry of route({ issueType, paymentMethod: 'credit_card' }).channels) {
      assert.ok(known.has(entry.id), `${issueType} routes to unknown channel ${entry.id}`);
      assert.ok(entry.reason.length > 10, `${issueType}/${entry.id} has no reason`);
    }
  }
});
