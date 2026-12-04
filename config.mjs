// Reads the server's settings from the environment (see .env.example).

import { DEFAULT_MODEL } from './decider.mjs';

const MODES = ['live', 'mock'];

function parsePort(value) {
  if (value === undefined || value === '') return 3000;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be a port number, not "${value}".`);
  }
  return port;
}

// Live is the default when OPENROUTER_API_KEY is set and mock otherwise. An explicit
// DECIDER_MODE=live with no key fails instead of quietly falling back to mock.
export function resolveConfig(env) {
  const apiKey = env.OPENROUTER_API_KEY || '';
  const requested = env.DECIDER_MODE || '';
  if (requested && !MODES.includes(requested)) {
    throw new Error(`DECIDER_MODE must be "live" or "mock", not "${requested}".`);
  }
  if (requested === 'live' && !apiKey) {
    throw new Error('DECIDER_MODE=live needs OPENROUTER_API_KEY, which is not set. Set it, or use DECIDER_MODE=mock.');
  }
  const mode = requested || (apiKey ? 'live' : 'mock');
  return {
    mode,
    apiKey: mode === 'live' ? apiKey : null,
    model: env.DECIDER_MODEL || DEFAULT_MODEL,
    port: parsePort(env.PORT),
  };
}
