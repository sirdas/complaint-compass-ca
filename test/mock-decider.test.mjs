import test from 'node:test';
import assert from 'node:assert/strict';
import { mockDecide } from '../mock-decider.mjs';
import { buildRequest } from '../decider.mjs';

test('the mock answers every question the live request asks, in the same typed shape', () => {
  const result = mockDecide('Kaiser denied my surgery.');
  const questions = buildRequest('x', 'm').questions;
  assert.deepEqual(Object.keys(result.answers), Object.keys(questions));
  for (const [name, question] of Object.entries(questions)) {
    const answer = result.answers[name];
    assert.equal(answer.type, question.type, name);
    if (question.type === 'noul') {
      assert.deepEqual(Object.keys(answer), ['type', 'noul']);
    } else {
      assert.deepEqual(Object.keys(answer), ['type', 'choice', 'probabilities', 'confidence']);
      assert.deepEqual(Object.keys(answer.probabilities), Object.keys(question.criteria));
      const total = Object.values(answer.probabilities).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(total - 1) < 0.01, `${name} sums to ${total}`);
    }
  }
  assert.equal(result.costUsd, 0);
});

test('the mock is deterministic', () => {
  const text = 'FitLoop keeps charging my debit card after I cancelled.';
  assert.deepEqual(mockDecide(text), mockDecide(text));
});

for (const text of [
  'My HMO denied the surgery my doctor says I need urgently.',
  'Blue Shield denied my chemo and this is an emergency, I need care this week.',
]) {
  test(`a health text that says care is urgent raises urgent_health: ${text}`, () => {
    assert.ok(mockDecide(text).answers.urgent_health.noul >= 0.3);
  });
}

test('urgency outside health does not raise urgent_health', () => {
  assert.ok(mockDecide('I urgently need my gym refund, this is an emergency for my budget.').answers.urgent_health
    .noul < 0.3);
});

test('a medical denial without urgency stays below the banner threshold', () => {
  assert.ok(mockDecide('My PPO denied the MRI my doctor ordered.').answers.urgent_health.noul < 0.3);
});

test('a debit card and a PPO are read as such', () => {
  const { answers } = mockDecide('My PPO insurer denied my claim and charged my Visa debit card.');
  assert.equal(answers.payment_method.choice, 'debit_card');
  assert.equal(answers.plan_type.choice, 'ppo_insurance_policy');
});
