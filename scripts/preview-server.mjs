import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apply as applyHostPlugin } from '../lib/index.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const previewDir = path.join(rootDir, 'preview-dist');
const port = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

// Mount the real Host plugin in-process so standalone preview uses the EXACT same SSE protocol!
const listeners = new Map();
const routes = [];
const mockCtx = {
  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event)?.delete(fn);
  },
  emit(event, ...args) {
    for (const fn of listeners.get(event) ?? []) fn(...args);
  },
  effect() {},
  inject(_deps, cb) {
    cb(mockCtx);
  },
  webServer: {
    register(route) {
      routes.push(route);
      return () => {
        const idx = routes.indexOf(route);
        if (idx >= 0) routes.splice(idx, 1);
      };
    },
  },
};

applyHostPlugin(mockCtx, { api: true, streamPulseIntervalMs: 60 });

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);

  // Internal test-only live event bridge (used by automated tests/CLI verification, never shown in UI)
  if (url.pathname === '/__dev/ingest-session-event' && req.method === 'POST') {
    try {
      const raw = JSON.parse(await readBody(req));
      if (raw.kind === 'session/created') {
        mockCtx.emit('session/created', raw.session);
      } else if (raw.kind === 'session/disposed') {
        mockCtx.emit('session/disposed', raw.session);
      } else if (raw.kind === 'subagent/start') {
        mockCtx.emit('subagent/start', raw.info);
      } else if (raw.kind === 'subagent/end') {
        mockCtx.emit('subagent/end', raw.info);
      } else if (raw.kind === 'agent/assistant-stream') {
        mockCtx.emit('agent/assistant-stream', raw.payload);
      } else if (raw.session && raw.rawEvent) {
        mockCtx.emit('session/event', raw.session, raw.rawEvent);
      }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
    } catch (err) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Bad payload' }));
    }
    return;
  }

  for (const route of routes) {
    const matched =
      route.kind === 'exact' ? url.pathname === route.path : url.pathname.startsWith(route.path);
    if (matched) {
      await route.handler(req, res);
      return;
    }
  }

  const rel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
  const filePath = path.resolve(previewDir, rel);
  if (!filePath.startsWith(previewDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const content = await readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Agent Foundry Live Guild listening on http://127.0.0.1:${port}`);
});
