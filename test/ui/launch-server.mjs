// Starts the app's server.mjs as a child process on a free port, so the browser check needs no
// server running already. The child inherits env and so decides its own mode: live when
// OPENROUTER_API_KEY is set, as with `npm start`.

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const SERVER_PATH = fileURLToPath(new URL('../../server.mjs', import.meta.url));
const READY = /listening on http:\/\/localhost:(\d+)/;
const START_TIMEOUT_MS = 15_000;

function stopper(child) {
  return async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill('SIGTERM');
    await exited;
  };
}

// onLog receives each line the server prints: its start line and one line per request.
export function launchServer({ env = process.env, cwd = process.cwd(), onLog = () => {} } = {}) {
  const child = spawn(process.execPath, [SERVER_PATH],
    { env: { ...env, PORT: '0' }, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  let buffered = '';
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`The server did not start within ${START_TIMEOUT_MS / 1000} s. ${stderr}`.trim()));
    }, START_TIMEOUT_MS);
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.stdout.on('data', (chunk) => {
      const lines = (buffered + chunk).split('\n');
      buffered = lines.pop();
      for (const line of lines) {
        onLog(line);
        const port = Number(line.match(READY)?.[1]);
        if (!port) continue;
        clearTimeout(timer);
        resolve({ port, url: `http://127.0.0.1:${port}`, stop: stopper(child) });
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`The server exited (code ${code}) before it was ready. ${stderr}`.trim()));
    });
  });
}
