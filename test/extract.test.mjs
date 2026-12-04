import test from 'node:test';
import assert from 'node:assert/strict';
import { extractFacts } from '../public/rules.js';
import { EXAMPLES } from '../public/examples.js';

const TODAY = '2026-12-04';
const caseText = (n) => EXAMPLES[n - 1].text;

const expected = [
  { company: 'Golden Valley Health Plan', amount: null, dates: ['2026-11-03', '2026-11-10'] },
  { company: 'FitLoop Gym', amount: '$49.99', dates: ['2026-10-02', '2026-11-01'] },
  { company: 'Coastline Furniture', amount: '$1,240', dates: ['2026-10-20', '2026-10-28'] },
  { company: 'Apex Recovery Group', amount: '$380', dates: ['2026-11-15'] },
  { company: null, amount: null, dates: [] },
];

expected.forEach((facts, i) => {
  test(`extractFacts reads example case ${i + 1}`, () => {
    assert.deepEqual(extractFacts(caseText(i + 1), TODAY), facts);
  });
});

test('a date without a year near New Year takes the latest such date not after today', () => {
  assert.deepEqual(extractFacts('They charged me on December 20.', '2027-01-05').dates, ['2026-12-20']);
});

test('a date without a year takes a year written elsewhere in the text', () => {
  assert.deepEqual(extractFacts('Billed March 3, 2025 and again April 3.', TODAY).dates, ['2025-03-03', '2025-04-03']);
});

test('numeric and abbreviated dates are read too', () => {
  assert.deepEqual(extractFacts('Charged 11/03/2026, then Nov. 5th, then 2026-11-20.', TODAY).dates,
    ['2026-11-03', '2026-11-05', '2026-11-20']);
});

test('impossible dates are skipped and repeats are listed once', () => {
  assert.deepEqual(extractFacts('February 30, 2026 then March 1, 2026 and March 1, 2026.', TODAY).dates,
    ['2026-03-01']);
});

test('a lone capitalised company after a verb is found, a card brand is not', () => {
  assert.equal(extractFacts('I paid Comcast with my Visa card.', TODAY).company, 'Comcast');
  assert.equal(extractFacts('I paid with my Visa card in California.', TODAY).company, null);
});
