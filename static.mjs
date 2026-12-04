// Serves files from public/ and nothing else. The raw request path is decoded
// before it is split, so an encoded slash or dot (/..%2f.env, /%2e%2e/x) is
// seen as the traversal it is; dot segments and dotfiles are refused outright.

import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

// Returns { file } relative to root, or { status } when the path is refused.
export function resolveStaticPath(rawUrl) {
  const rawPath = rawUrl.split(/[?#]/)[0];
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return { status: 400 };
  const segments = decoded.split('/').filter(Boolean);
  if (segments.some((segment) => segment.startsWith('.'))) return { status: 404 };
  return { file: segments.length ? segments.join('/') : 'index.html' };
}

function inside(root, file) {
  return file.startsWith(root + path.sep);
}

// Resolves symlinks too, so a link inside public/ cannot point outside it.
async function findFile(root, relative) {
  const realRoot = await realpath(root);
  const candidate = path.resolve(realRoot, relative);
  if (!inside(realRoot, candidate)) return null;
  try {
    const real = await realpath(candidate);
    const info = await stat(real);
    return inside(realRoot, real) && info.isFile() ? { real, size: info.size } : null;
  } catch {
    return null;
  }
}

export async function serveStatic(req, res, root, sendJson) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Method not allowed' }, { allow: 'GET, HEAD' });
  }
  const resolved = resolveStaticPath(req.url);
  if (resolved.status) return sendJson(res, resolved.status, { error: 'Not found' });
  const found = await findFile(root, resolved.file);
  if (!found) return sendJson(res, 404, { error: 'Not found' });
  res.writeHead(200, {
    'content-type': TYPES[path.extname(found.real)] ?? 'application/octet-stream',
    'content-length': found.size,
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(found.real).on('error', () => res.destroy()).pipe(res);
}
