import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const SERVER_PATH = fileURLToPath(new URL('../server.mjs', import.meta.url));

// The key may be set in the shell; a spawned test server must never inherit it.
export function envWithout(...names) {
  const env = { ...process.env };
  for (const name of [...names, 'DECIDER_MODE', 'DECIDER_MODEL', 'PORT']) delete env[name];
  return env;
}

// args defaults to running server.mjs itself; a test can pass node flags and a script instead.
export function startServer({ env, cwd, args = [SERVER_PATH] }) {
  const child = spawn(process.execPath, args, { env, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  const output = { stdout: '', stderr: '' };
  child.stderr.on('data', (chunk) => (output.stderr += chunk));
  const ready = new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => {
      output.stdout += chunk;
      const match = output.stdout.match(/listening on http:\/\/localhost:(\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.on('exit', (code) => reject(new Error(`server exited ${code}: ${output.stderr}`)));
  });
  return { child, output, ready };
}

// node:http sends the path exactly as given, unlike fetch, which normalises dot segments.
export function rawRequest(port, { method = 'GET', path, body, headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

export const postJson = (port, value) =>
  rawRequest(port, { method: 'POST', path: '/api/triage', body: JSON.stringify(value),
    headers: { 'content-type': 'application/json' } });
