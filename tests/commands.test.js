import { it, expect } from 'vitest';
import { setup, applyAction, validateAction } from '../src/logic.js';

function duel(element = 'inferno') {
  const s = setup(['a', 'b']);
  s.fighters[0].x = -0.9;
  s.fighters[1].x = 0.9;
  s.fighters[0].element = element;
  return s;
}
function play(s, n, a, b) {
  for (const [id, input] of [
    ['a', a],
    ['b', b],
  ])
    if (input) s = applyAction(s, id, { type: 'input', input });
  while (n--) s = applyAction(s, null, { type: 'tick', frames: 1 });
  return s;
}
const buttons = ['attack', 'right', 'kick', 'heavy'];
const press = (n) => ({ [buttons[n - 1]]: true });
for (const n of [1, 2]) {
  const chord = { ...press(n), ...press(n + 2) };
  it('throw ' + n + ' beats guard, breaks only on a matching edge and misses jump', () => {
    const held = play(duel(), 7, chord, { guard: true });
    expect(held.fighters[1].grabbed).toBe('throw' + n);
    expect(play(held, 24, {}, press(3 - n)).fighters[1].hp).toBeLessThan(100);
    expect(play(play(held, 13), 12, {}, press(n)).fighters[1].hp).toBe(100);
    expect(play(play(held, 14), 12, {}, press(n)).fighters[1].hp).toBeLessThan(100);
    expect(play(duel(), 32, chord, { jump: true }).fighters[1].hp).toBe(100);
    expect(play(play(duel(), 2, press(n)), 7, chord).fighters[0].grabbing).toBe('throw' + n);
  });
}
it('low pokes beat standing guard, miss duck and meet low guard', () => {
  for (const n of [1, 3, 4]) {
    const low = { down: true, ...press(n) };
    expect(play(duel(), 8, low, { guard: true }).fighters[1].stun).toBeGreaterThan(0);
    expect(play(duel(), 8, low, { down: true }).fighters[1].hp).toBe(100);
    expect(play(duel(), 8, low, { down: true, guard: true }).fighters[1].blockstun).toBeGreaterThan(0);
  }
  expect(play(duel(), 10, press(1), { down: true }).fighters[1].hp).toBe(100);
  expect(play(duel(), 10, press(3), { down: true, guard: true }).fighters[1].stun).toBeGreaterThan(0);
});
it('maps every rising button and expires the window', () => {
  const s = play(duel(), 5, { down: true });
  for (let n = 1; n <= 4; n++) expect(play(s, 1, press(n)).fighters[0].move.key).toBe('ws' + n);
  expect(play(play(s, 12, {}), 1, press(1)).fighters[0].move.key).toBe('light');
  const low = play(duel(), 21, { down: true, attack: true });
  expect(play(play(low, 6, {}), 1, press(2)).fighters[0].move.key).toBe('ws2');
});
it('requires three distinct forward taps and consumes run on attack', () => {
  let s = setup(['a', 'b']);
  for (let i = 0; i < 2; i++) s = play(play(s, 2, { mx: 1 }), 2, {});
  expect(play(s, 6, { mx: 1 }).fighters[0].vx).toBeGreaterThan(6);
  for (const n of [2, 3, 4])
    expect(play(s, 1, { mx: 1, ...press(n) }).fighters[0]).toMatchObject({
      run: 0,
      move: { key: 'run' + n },
    });
  expect(play(duel(), 10, { mx: 1 }).fighters[0].run).toBe(0);
});
it('slips straight attacks either way and maps all eight step attacks', () => {
  for (const side of ['ssl', 'ssr']) {
    const s = play(duel(), 6, { [side]: true }, press(1));
    expect(s.fighters[0].hp).toBe(100);
    expect(Math.sign(s.fighters[0].z)).toBe(side === 'ssl' ? -1 : 1);
    for (let n = 1; n <= 4; n++) expect(play(s, 1, press(n)).fighters[0].move.key).toBe(side + n);
  }
});
it('confirms jab into 2, 3 or 4 on all six fighters', () => {
  for (const id of ['inferno', 'frost', 'volt', 'terra', 'zephyr', 'umbra']) {
    let s = play(duel(id), 1, press(1));
    while (!s.hitstop && s.tick < 6) s = play(s, 1);
    for (const n of [2, 3, 4]) expect(play(s, 18, press(n)).fighters[0].combo).toBe(2);
  }
});
it('validates new wire controls', () => {
  for (const k of ['ssl', 'ssr', 'down', 'right', 'kick'])
    expect(validateAction(duel(), 'a', { type: 'input', input: { [k]: 1 } }).ok).toBe(false);
});
