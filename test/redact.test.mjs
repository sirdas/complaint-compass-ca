import test from 'node:test';
import assert from 'node:assert/strict';
import { redact } from '../public/rules.js';

test('redact replaces an SSN and reports the count', () => {
  assert.deepEqual(redact('My SSN is 123-45-6789.'), { text: 'My SSN is [REDACTED].', count: 1 });
});

for (const [label, card] of [
  ['plain', '4111111111111111'],
  ['with spaces', '4111 1111 1111 1111'],
  ['with dashes', '4111-1111-1111-1111'],
]) {
  test(`redact replaces a 16-digit card number written ${label}`, () => {
    assert.deepEqual(redact(`Card ${card} was charged.`), { text: 'Card [REDACTED] was charged.', count: 1 });
  });
}

test('redact counts every replacement in one text', () => {
  const result = redact('SSN 123456789, card 4111 1111 1111 1111, account 000123456789012.');
  assert.equal(result.count, 3);
  assert.doesNotMatch(result.text, /\d{4}/);
});

test('redact leaves amounts, dates and phone numbers alone', () => {
  const text = 'On 2026-11-03 they charged $1,240.00; call 1-888-466-2219 or (916) 555-0100.';
  assert.deepEqual(redact(text), { text, count: 0 });
});

test('redact is idempotent', () => {
  const once = redact('123-45-6789 and 4111-1111-1111-1111').text;
  assert.deepEqual(redact(once), { text: once, count: 0 });
});
