import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyTool,
  deriveSectorKey,
  foldFoundryState,
  normalizeRawSessionEvent,
} from '../src/shared/fold.ts';

test('classifyTool and deriveSectorKey map real DSH tools including quest and job tools', () => {
  assert.deepEqual(classifyTool('mcp__github__list_prs'), {
    category: 'mcp',
    portalId: 'mcp:github',
    portalLabel: 'github',
  });
  assert.equal(classifyTool('read_file').category, 'fs_read');
  assert.equal(classifyTool('edit_file').category, 'fs_write');
  assert.equal(classifyTool('bash_exec').category, 'shell');
  assert.equal(classifyTool('web_search').category, 'web');
  assert.equal(classifyTool('todo_write').category, 'quest');
  assert.equal(classifyTool('background_job_run').category, 'job');

  assert.deepEqual(deriveSectorKey('C:\\repo\\proj\\src\\auth\\oauth.ts'), {
    key: 'src/auth',
    label: 'src/auth/',
  });
  assert.deepEqual(deriveSectorKey('tests/unit.test.ts'), {
    key: 'tests',
    label: 'tests/',
  });
});

test('normalizeRawSessionEvent parses real DSH JSON-string tool/call arguments, todo/write, team/task, and jobs', () => {
  assert.equal(normalizeRawSessionEvent('s1', { type: 'not/a/real/event', seq: 1 }, 1), null);

  // Real DSH stores `tool/call` arguments as a raw JSON string!
  const toolEv = normalizeRawSessionEvent(
    's1',
    {
      type: 'tool/call',
      seq: 7,
      time: 1700000000000,
      data: {
        turn: 1,
        step: 1,
        callId: 'call-7',
        name: 'edit_file',
        arguments: JSON.stringify({ file_path: 'src/host/index.ts', content: 'ok' }),
      },
    },
    1,
  );
  assert.ok(toolEv);
  assert.equal(toolEv.callId, 'call-7');
  assert.equal(toolEv.filePath, 'src/host/index.ts');
  assert.equal(toolEv.sectorKey, 'src/host');
  assert.equal(toolEv.toolCategory, 'fs_write');

  // Real DSH `todo/write` payload
  const todoEv = normalizeRawSessionEvent(
    's1',
    {
      type: 'todo/write',
      seq: 8,
      time: 1700000000200,
      data: {
        todos: [
          { content: '升级实时状态机', status: 'completed' },
          { content: '绑定像素工坊动画', status: 'in_progress' },
          { content: '端到端验证', status: 'pending' },
        ],
      },
    },
    2,
  );
  assert.ok(todoEv?.todoItems);
  assert.equal(todoEv.todoItems.length, 3);
  assert.equal(todoEv.todoItems[1].status, 'in_progress');

  // Real DSH `job/registered` & `job/settled`
  const jobReg = normalizeRawSessionEvent(
    's1',
    {
      type: 'job/registered',
      seq: 9,
      time: 1700000000300,
      data: { jobId: 'job-1', kind: 'shell', label: 'npm test', startedAt: 1700000000300 },
    },
    3,
  );
  assert.equal(jobReg?.jobInfo?.status, 'running');
  assert.equal(jobReg?.jobInfo?.label, 'npm test');
});

test('foldFoundryState binds live tools, subagent lifecycles, quest todos, jobs, and real context window 1:1', () => {
  const rawEvents = [
    { seq: 1, type: 'request/context', time: 1000, data: { provider: 'deepseek', model: 'deepseek-reasoner', contextWindow: 64000 } },
    { seq: 2, type: 'turn/start', time: 1010, data: { turn: 1 } },
    { seq: 3, type: 'user/message', time: 1020, data: { content: '重构实时任务引擎' } },
    {
      seq: 4,
      type: 'todo/write',
      time: 1030,
      data: {
        todos: [
          { content: '检查宿主事件总线', status: 'completed' },
          { content: '重构像素渲染器', status: 'in_progress' },
        ],
      },
    },
    {
      seq: 5,
      type: 'subagent/start',
      time: 1040,
      data: { id: 'sub-code', parentSessionId: 'sess-live', provider: '代码探索者' },
    },
    {
      seq: 6,
      type: 'tool/call',
      time: 1050,
      data: {
        agentId: 'sub-code',
        callId: 'call-read-1',
        name: 'read_file',
        arguments: JSON.stringify({ file_path: 'src/engine/pixel/world.ts' }),
      },
    },
    {
      seq: 7,
      type: 'job/registered',
      time: 1060,
      data: { jobId: 'job-build', kind: 'build', label: 'esbuild watch', startedAt: 1060 },
    },
    {
      seq: 8,
      type: 'assistant/message',
      time: 1070,
      data: {
        message: { content: '正在分析像素走廊路径' },
        usage: { inputTokens: 32000, outputTokens: 800, totalTokens: 32800 },
      },
    },
  ];

  const events = rawEvents
    .map((e, i) => normalizeRawSessionEvent('sess-live', e, i + 1))
    .filter((e) => e !== null);

  const midSnap = foldFoundryState(events, { sessionId: 'sess-live' });
  assert.equal(midSnap.isRunning, true);
  assert.equal(midSnap.bots.length, 2);
  assert.equal(midSnap.activeFlights.length, 1);
  assert.equal(midSnap.activeFlights[0].callId, 'call-read-1');
  assert.equal(midSnap.activeFlights[0].agentId, 'sub-code');
  assert.equal(midSnap.questItems.length, 2);
  assert.equal(midSnap.todoProgress?.done, 1);
  assert.equal(midSnap.jobs.length, 1);
  assert.equal(midSnap.jobs[0].status, 'running');
  assert.equal(Math.round(midSnap.compaction.contextPressure * 100), 50);

  // Settle tool, job, and subagent cleanly
  const settleEvents = [
    ...events,
    normalizeRawSessionEvent(
      'sess-live',
      { seq: 9, type: 'tool/result', time: 1100, data: { agentId: 'sub-code', message: { toolCallId: 'call-read-1', content: 'ok' } } },
      9,
    ),
    normalizeRawSessionEvent(
      'sess-live',
      { seq: 10, type: 'subagent/end', time: 1120, data: { id: 'sub-code', stopReason: 'completed' } },
      10,
    ),
    normalizeRawSessionEvent(
      'sess-live',
      { seq: 11, type: 'job/settled', time: 1130, data: { jobId: 'job-build', kind: 'build', label: 'esbuild watch', status: 'completed', finishedAt: 1130 } },
      11,
    ),
    normalizeRawSessionEvent(
      'sess-live',
      { seq: 12, type: 'turn/end', time: 1150, data: { turn: 1, reason: { kind: 'completed' } } },
      12,
    ),
  ].filter((e) => e !== null);

  const endSnap = foldFoundryState(settleEvents, { sessionId: 'sess-live' });
  assert.equal(endSnap.isRunning, false);
  assert.equal(endSnap.activeFlights.length, 0);
  const sub = endSnap.bots.find((b) => b.id === 'sub-code');
  assert.equal(sub?.exited, true);
  assert.equal(endSnap.jobs[0].status, 'completed');
});
