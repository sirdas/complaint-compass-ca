import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  addMonths,
  cardDisputeBy,
  dmhcEligibleFrom,
  imrApplyBy,
  clraDamagesFrom,
  daysLeft,
} from '../public/rules.js';

test('addMonths clamps to the end of a shorter month', () => {
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28');
});

test('addMonths clamps to February 29 in a leap year', () => {
  assert.equal(addMonths('2027-08-31', 6), '2028-02-29');
});

test('addMonths keeps the day when the target month has it', () => {
  assert.equal(addMonths('2026-11-15', 2), '2027-01-15');
});

test('addDays crosses month and year ends', () => {
  assert.equal(addDays('2026-12-20', 15), '2027-01-04');
});

test('addDays accepts a Date and reads its calendar day', () => {
  assert.equal(addDays(new Date(2026, 10, 3), 1), '2026-11-04');
});

test('cardDisputeBy is 60 days after the statement date', () => {
  assert.equal(cardDisputeBy('2026-10-28'), '2026-12-27');
});

test('dmhcEligibleFrom is 30 days after the grievance was filed', () => {
  assert.equal(dmhcEligibleFrom('2026-11-10'), '2026-12-10');
});

test('imrApplyBy is 6 months after the plan decision', () => {
  assert.equal(imrApplyBy('2026-11-03'), '2027-05-03');
});

test('clraDamagesFrom is 30 days after the letter was sent', () => {
  assert.equal(clraDamagesFrom('2026-12-04'), '2027-01-03');
});

test('daysLeft counts whole days and goes negative once passed', () => {
  assert.equal(daysLeft('2026-12-27', '2026-12-04'), 23);
  assert.equal(daysLeft('2026-12-04', '2026-12-04'), 0);
  assert.equal(daysLeft('2026-12-01', '2026-12-04'), -3);
});

test('a deadline function given no date returns null', () => {
  assert.equal(cardDisputeBy(''), null);
  assert.equal(imrApplyBy(undefined), null);
  assert.equal(daysLeft(null, '2026-12-04'), null);
});
