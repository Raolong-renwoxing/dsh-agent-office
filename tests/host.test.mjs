import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { apply } from '../lib/index.js';

function createMockHost() {
  const routes = [];
  const listeners = new Map();
  const effects = [];
  let rejectStatus = undefined;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    for (const r of routes) {
      if (
        (r.kind === 'exact' && url.pathname === r.path) ||
        (r.kind === 'prefix' && url.pathname.startsWith(r.path))
      ) {
        await r.handler(req, res);
        return;
      }
    }
    res.writeHead(404);
    res.end('Not found');
  });

  const ctx = {
    webServer: {
      register(route) {
        routes.push(route);
        return () => {
          const idx = routes.indexOf(route);
          if (idx >= 0) routes.splice(idx, 1);
        };
      },
    },
    connection: {
      requestRejection() {
        return rejectStatus;
      },
    },
    on(event, fn) {
      const arr = listeners.get(event) || [];
      arr.push(fn);
      listeners.set(event, arr);
      return () => {
        const idx = arr.indexOf(fn);
        if (idx >= 0) arr.splice(idx, 1);
      };
    },
    emit(event, ...args) {
      for (const fn of listeners.get(event) || []) fn(...args);
    },
    effect(fn) {
      const cleanup = fn();
      if (typeof cleanup === 'function') effects.push(cleanup);
    },
    inject(_deps, fn) {
      fn(ctx);
    },
    get(key) {
      return ctx[key];
    },
    setReject(status) {
      rejectStatus = status;
    },
    disposeAll() {
      while (effects.length) {
        const fn = effects.pop();
        fn();
      }
    },
  };

  return { ctx, server, routes };
}

test('Live-only Host aggregates parent + child subagent tree over SSE, removes cold replay, and enforces auth', async () => {
  const { ctx, server, routes } = createMockHost();
  apply(ctx, { streamPulseIntervalMs: 30 });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Health endpoint reports v2 live-only mode
    const healthRes = await fetch(`${base}/agent-foundry/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.mode, 'live-only');

    // 2. Cold historical replay route no longer exists (404)
    const oldReplay = await fetch(`${base}/agent-foundry/sessions/hist-1/events`);
    assert.equal(oldReplay.status, 404);

    // 3. Emit live root session + child subagent session linked via `parentSession`
    const rootSession = { id: 'root-1', header: { title: '主任务会话', cwd: 'E:/dsh_web_plugin' } };
    const childSession = {
      id: 'child-1',
      header: { origin: 'subagent', parentSession: 'root-1', agentPreset: '架构探索员' },
    };
    ctx.emit('session/created', rootSession);
    ctx.emit('session/created', childSession);

    // 4. Child session tool call merges into root-1's live SSE stream with `agentId = child-1`!
    const abort = new AbortController();
    const sseRes = await fetch(`${base}/agent-foundry/stream?sessionId=root-1`, { signal: abort.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let collected = '';

    const readUntil = async (needle) => {
      const deadline = Date.now() + 2500;
      while (!collected.includes(needle) && Date.now() < deadline) {
        const { value, done } = await reader.read();
        if (done) break;
        collected += decoder.decode(value, { stream: true });
      }
      assert.ok(collected.includes(needle), `Missing SSE payload containing "${needle}". Got:\n${collected}`);
    };

    await readUntil('"type":"init"');
    assert.ok(collected.includes('"type":"subagent/start"'));

    ctx.emit('session/event', childSession, {
      seq: 1,
      type: 'tool/call',
      time: Date.now(),
      data: {
        callId: 'c-sub-1',
        name: 'read_file',
        arguments: JSON.stringify({ file_path: 'src/host/index.ts' }),
      },
    });
    await readUntil('"callId":"c-sub-1"');
    assert.ok(collected.includes('"agentId":"child-1"'));
    assert.ok(collected.includes('"filePath":"src/host/index.ts"'));

    // Child stream pulse also attributes cleanly to root-1 with agentId = child-1
    ctx.emit('agent/assistant-stream', {
      agent: { id: 'child-1', session: childSession },
      frame: { type: 'chunk', chunk: { delta: '正在阅读宿主源码' } },
    });
    await readUntil('"type":"pulse"');

    // Only root top-level session appears in /sessions list, with live bot & tool counts
    const sessRes = await fetch(`${base}/agent-foundry/sessions`);
    const sessJson = await sessRes.json();
    assert.equal(sessJson.sessions.length, 1);
    assert.equal(sessJson.sessions[0].id, 'root-1');
    assert.equal(sessJson.sessions[0].activeBotCount, 2);
    assert.equal(sessJson.sessions[0].activeToolCount, 1);

    abort.abort();

    // 5. Auth guard via connection.requestRejection
    ctx.setReject(401);
    const unauth = await fetch(`${base}/agent-foundry/health`);
    assert.equal(unauth.status, 401);
    ctx.setReject(undefined);

    // 6. Clean disposal removes routes
    ctx.disposeAll();
    assert.equal(routes.length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
