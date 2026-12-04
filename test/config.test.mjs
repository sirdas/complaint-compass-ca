import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveConfig } from '../config.mjs';

test('live is the default when OPENROUTER_API_KEY is set', () => {
  const config = resolveConfig({ OPENROUTER_API_KEY: 'test-key' });
  assert.equal(config.mode, 'live');
  assert.equal(config.apiKey, 'test-key');
  assert.equal(config.model, 'perplexity/pplx-decider-v1.3:free');
  assert.equal(config.port, 3000);
});

test('mock is the default when OPENROUTER_API_KEY is missing or empty', () => {
  assert.equal(resolveConfig({}).mode, 'mock');
  assert.equal(resolveConfig({ OPENROUTER_API_KEY: '', DECIDER_MODE: '' }).mode, 'mock');
});

test('DECIDER_MODE=mock overrides a present key', () => {
  assert.equal(resolveConfig({ OPENROUTER_API_KEY: 'test-key', DECIDER_MODE: 'mock' }).mode, 'mock');
});

test('DECIDER_MODE=live without a key fails and names the missing variable', () => {
  assert.throws(() => resolveConfig({ DECIDER_MODE: 'live' }), /OPENROUTER_API_KEY/);
});

test('an unknown DECIDER_MODE fails rather than guessing', () => {
  assert.throws(() => resolveConfig({ DECIDER_MODE: 'live|mock' }), /DECIDER_MODE/);
});

test('DECIDER_MODEL and PORT are read from the environment', () => {
  const config = resolveConfig({ DECIDER_MODEL: 'perplexity/pplx-decider-v1.2', PORT: '0' });
  assert.equal(config.model, 'perplexity/pplx-decider-v1.2');
  assert.equal(config.port, 0);
});

test('a PORT that is not a port number fails', () => {
  assert.throws(() => resolveConfig({ PORT: 'eighty' }), /PORT/);
});
