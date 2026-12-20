import { expect, it } from 'vitest';
import { setup, applyAction } from '../src/logic.js';

const tap = (s, input, id = 'a') => applyAction(s, id, { type: 'input', input });
function frames(state, count = 1) {
  for (let i = 0; i < count; i++) state = applyAction(state, 'server', { type: 'tick', frames: 1 });
  return state;
}
function close() {
  const s = setup(['a', 'b']);
  s.fighters[0].x = -0.9;
  s.fighters[1].x = 0.9;
  return s;
}

it("keeps the room's three substeps identical to local play and connects once", () => {
  const s = tap(close(), { attack: true });
  expect(frames(s, 2).fighters[1].hp).toBe(100);
  const active = frames(s, 3);
  expect(active).toEqual(applyAction(s, 'server', { type: 'tick' }));
  expect(active.fighters[0].move.phase).toBe('active');
  expect(active.fighters[1].hp).toBe(89);
  expect(frames(active, 3).fighters).toEqual(active.fighters.map((f) => ({ ...f, frozen: false })));
  const recovery = frames(active, 9);
  expect(recovery.fighters[0].move.phase).toBe('recovery');
  expect(recovery.fighters[1].hp).toBe(89);
  expect(s.fighters[1].hp).toBe(100);
});
it('trades lethal active frames without player order deciding the winner', () => {
  let s = close();
  for (const f of s.fighters) {
    f.element = 'inferno';
    f.hp = 1;
  }
  s = frames(tap(tap(s, { attack: true }), { attack: true }, 'b'), 3);
  expect(s.fighters.map((f) => f.hp)).toEqual([0, 0]);
  expect(s.draw).toBe(true);
});
it('buffers a hit-confirm through hitstop and launches the second hit', () => {
  let s = frames(tap(close(), { attack: true }), 3);
  s = frames(tap(s, { heavy: true }), 15);
  expect(s.fighters[0].combo).toBe(2);
  expect(s.fighters[1].vy).toBeGreaterThan(0);
  expect(frames(s, 35).fighters[0].combo).toBe(0);
});
it('permits a guard cancel on block, prevents a launch and locks the defender', () => {
  let s = frames(tap(tap(close(), { guard: true }, 'b'), { heavy: true }), 12);
  expect(s.fighters[1].blockstun).toBe(16);
  s = frames(tap(tap(s, { guard: true }), { attack: true }, 'b'), 3);
  expect(s.fighters[0]).toMatchObject({ guard: true, move: null, guardCancel: true });
  expect(s.fighters[1]).toMatchObject({ guard: true, move: null, vy: 0, stun: 0 });
});
it('keeps pushboxes apart against a corner and tracks a sidestep', () => {
  let s = close();
  for (const f of s.fighters) {
    f.x = 8.5;
    f.z = 5.2;
  }
  s = frames(tap(s, { dash: true, mx: 1 }), 30);
  const [a, b] = s.fighters;
  expect(b.x).toBeLessThanOrEqual(8.5);
  expect(b.x - a.x).toBeGreaterThanOrEqual(1.64999);
  s = frames(tap(close(), { mz: 1 }), 30);
  s = frames(tap(s, { mx: 1 }), 40);
  expect(s.fighters.map((f) => f.facing)).toEqual([-1, 1]);
});
