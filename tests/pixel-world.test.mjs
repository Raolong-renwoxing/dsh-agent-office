import assert from 'node:assert/strict';
import test from 'node:test';
import { getPixelGuildPalette, ROLE_COSTUMES } from '../src/engine/pixel/palette.ts';
import {
  computePixelRoomLayout,
  homePointForBot,
  resolvePixelStationPoint,
  shortActionBubble,
  updateActorBehavior,
} from '../src/engine/pixel/world.ts';
import { foldFoundryState, normalizeRawSessionEvent } from '../src/shared/fold.ts';

function buildLiveEvents(rawList) {
  return rawList
    .map((e, i) => normalizeRawSessionEvent('sess-px', e, i + 1))
    .filter((e) => e !== null);
}

test('pixel guild palettes and 5 role costumes are defined cleanly for dark and light themes', () => {
  const dark = getPixelGuildPalette('dark');
  const light = getPixelGuildPalette('light');
  assert.equal(dark.theme, 'dark');
  assert.equal(light.theme, 'light');
  assert.notEqual(dark.floorA, light.floorA);
  assert.equal(ROLE_COSTUMES.length, 5);
});

test('computePixelRoomLayout keeps all stations, desks, guild door, and server rack inside room bounds', () => {
  const events = buildLiveEvents([
    { seq: 1, type: 'turn/start', time: 1000, data: {} },
    { seq: 2, type: 'subagent/start', time: 1010, data: { id: 'sub-1', provider: '探索者' } },
    { seq: 3, type: 'subagent/start', time: 1020, data: { id: 'sub-2', provider: '锻造师' } },
    {
      seq: 4,
      type: 'tool/call',
      time: 1030,
      data: { callId: 'c1', name: 'edit_file', arguments: JSON.stringify({ file_path: 'src/ui/FoundryView.tsx' }) },
    },
    {
      seq: 5,
      type: 'tool/call',
      time: 1040,
      data: { agentId: 'sub-1', callId: 'c2', name: 'bash_exec', arguments: JSON.stringify({ command: 'node --test' }) },
    },
    {
      seq: 6,
      type: 'tool/call',
      time: 1050,
      data: { agentId: 'sub-2', callId: 'c3', name: 'mcp__github__list_prs', arguments: '{}' },
    },
  ]);

  const snap = foldFoundryState(events, { sessionId: 'sess-px' });
  const layout = computePixelRoomLayout(snap);
  assert.equal(layout.width, 640);
  assert.equal(layout.height, 408);
  assert.ok(layout.bookshelves.length >= 1);
  assert.ok(layout.stations.length >= 2);
  assert.equal(layout.subDesks.length, 2);

  for (const box of [
    layout.cortexDesk,
    layout.coffeeMachine,
    layout.serverRack,
    layout.securityGate,
    layout.compactorPress,
    layout.guildDoor,
    layout.gymZone.matRect,
    layout.gymZone.treadmill,
    layout.gymZone.barbellRack,
    layout.gymZone.dumbbellRack,
    layout.basketballCourt.courtRect,
    ...layout.bookshelves,
    ...layout.stations,
    ...layout.subDesks,
  ]) {
    assert.ok(box.x >= 0 && box.x + box.w <= layout.width, `box out of X bounds: ${JSON.stringify(box)}`);
    assert.ok(box.y >= layout.wallHeight && box.y + box.h <= layout.height, `box out of Y bounds: ${JSON.stringify(box)}`);
  }
});

test('updateActorBehavior locks actor at target station while callId is in-flight and exits subagent through guildDoor', () => {
  const events = buildLiveEvents([
    { seq: 1, type: 'turn/start', time: 1000, data: {} },
    { seq: 2, type: 'subagent/start', time: 1010, data: { id: 'sub-1', provider: '探索者' } },
    {
      seq: 3,
      type: 'tool/call',
      time: 1020,
      data: { agentId: 'sub-1', callId: 'c-lock', name: 'read_file', arguments: JSON.stringify({ file_path: 'src/shared/fold.ts' }) },
    },
  ]);

  const snap = foldFoundryState(events, { sessionId: 'sess-px' });
  const layout = computePixelRoomLayout(snap);
  const subBot = snap.bots.find((b) => b.id === 'sub-1');
  assert.ok(subBot);

  const home = homePointForBot(layout, subBot);
  const actor = {
    id: subBot.id,
    label: subBot.label,
    roleIndex: 1,
    isMain: false,
    x: home.x,
    y: home.y,
    targetX: home.x,
    targetY: home.y,
    facingLeft: false,
    yaw: 0,
    pose: 'idle',
    animTime: 0,
    speechTimer: 0,
    idleActivity: 'desk',
    idleTimer: 0,
    idleGoalX: home.x,
    idleGoalY: home.y,
    caffeineTimer: 0,
  };

  const dest = resolvePixelStationPoint(layout, subBot.activeTools[0]);
  assert.equal(shortActionBubble(subBot.activeTools[0]), '查阅 fold.ts');

  // Step 4 seconds -> actor stays strictly locked at bookshelf working until tool/result arrives
  for (let i = 0; i < 80; i += 1) {
    updateActorBehavior(actor, subBot, layout, 0.05, i * 0.05);
  }
  assert.ok(Math.hypot(actor.x - dest.x, actor.y - dest.y) <= 3);
  assert.equal(actor.pose, 'work');

  // Now end the subagent -> actor hands off scroll at cortexDesk, then walks out guildDoor (`exitStage === 'gone'`)
  const endedSnap = foldFoundryState(
    [
      ...events,
      ...buildLiveEvents([
        { seq: 4, type: 'tool/result', time: 1100, data: { agentId: 'sub-1', message: { toolCallId: 'c-lock', content: 'ok' } } },
        { seq: 5, type: 'subagent/end', time: 1120, data: { id: 'sub-1', stopReason: 'completed' } },
      ]),
    ],
    { sessionId: 'sess-px' },
  );
  const exitedBot = endedSnap.bots.find((b) => b.id === 'sub-1');
  assert.equal(exitedBot?.exited, true);

  for (let i = 0; i < 160; i += 1) {
    updateActorBehavior(actor, exitedBot, layout, 0.05, i * 0.05);
  }
  assert.equal(actor.exitStage, 'gone');
});
