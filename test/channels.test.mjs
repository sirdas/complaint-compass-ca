import test from 'node:test';
import assert from 'node:assert/strict';
import { CHANNELS, TEMPLATES, DEADLINES } from '../public/rules.js';

const TEMPLATE_IDS = ['imr_summary', 'dfpi_cfpb', 'card_dispute_letter', 'ag_complaint', 'clra_letter',
  'credit_dispute_letter', 'cancel_request'];
const DEADLINE_FNS = ['cardDisputeBy', 'dmhcEligibleFrom', 'imrApplyBy', 'clraDamagesFrom'];
const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

test('CHANNELS lists the eleven channels once each', () => {
  assert.deepEqual(CHANNELS.map((c) => c.id).sort(), ['ag_complaint', 'cancel_arl', 'card_dispute', 'cdi_imr',
    'cfpb', 'clra_letter', 'credit_dispute', 'dfpi', 'dmhc_imr', 'plan_grievance', 'small_claims']);
});

test('every channel names one of the seven templates', () => {
  for (const channel of CHANNELS) {
    assert.ok(TEMPLATE_IDS.includes(channel.templateId), `${channel.id}: ${channel.templateId}`);
  }
});

test('every channel deadline names one of the deadline functions and its input date', () => {
  for (const channel of CHANNELS.filter((c) => c.deadline)) {
    assert.ok(DEADLINE_FNS.includes(channel.deadline.fn), `${channel.id}: ${channel.deadline.fn}`);
    assert.equal(typeof DEADLINES[channel.deadline.fn], 'function');
    assert.ok(channel.deadline.input, `${channel.id} has no input date`);
    assert.ok(channel.deadline.label, `${channel.id} has no input label`);
  }
});

test('channel deadlines follow their rules', () => {
  const fnOf = Object.fromEntries(CHANNELS.map((c) => [c.id, c.deadline?.fn ?? null]));
  assert.deepEqual(fnOf, {
    plan_grievance: 'dmhcEligibleFrom', dmhc_imr: 'imrApplyBy', cdi_imr: 'imrApplyBy', dfpi: null, cfpb: null,
    card_dispute: 'cardDisputeBy', cancel_arl: null, ag_complaint: null, clra_letter: 'clraDamagesFrom',
    small_claims: null, credit_dispute: null,
  });
});

test('every channel has a name, what it can do and a prerequisite line', () => {
  for (const channel of CHANNELS) {
    for (const field of ['name', 'canDo', 'prereq']) {
      assert.ok(channel[field], `${channel.id} has no ${field}`);
    }
  }
});

test('TEMPLATES holds exactly the seven templates', () => {
  assert.deepEqual(Object.keys(TEMPLATES).sort(), [...TEMPLATE_IDS].sort());
});

for (const id of TEMPLATE_IDS) {
  test(`${id} with empty facts renders 120 to 250 words with bracketed blanks`, () => {
    const text = TEMPLATES[id]({});
    const words = wordCount(text);
    assert.ok(words >= 120 && words <= 250, `${id} has ${words} words`);
    assert.match(text, /\[[^\]]+\]/);
    assert.doesNotMatch(text, /undefined|null/);
  });
}

test('a template fills the facts it is given', () => {
  const text = TEMPLATES.clra_letter({ name: 'Dana Ruiz', company: 'Coastline Furniture', amount: '$1,240',
    dates: ['2026-10-20'], story: 'The sofa frame is particleboard.', resolution: 'a full refund' });
  for (const fact of ['Dana Ruiz', 'Coastline Furniture', '$1,240', '2026-10-20', 'particleboard', 'a full refund']) {
    assert.ok(text.includes(fact), `missing ${fact}`);
  }
  assert.doesNotMatch(text, /\[Company\]/);
});
