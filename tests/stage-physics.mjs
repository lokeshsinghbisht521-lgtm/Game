// Run under Node so the real bundled WASM can load outside the Workers sandbox.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, applyAction } from '../src/logic.js';
import { colliders, loadStagePhysics, mounts } from '../public/stage-physics.js';

const physics = await loadStagePhysics();

function limits([a, b]) {
  for (const f of [a, b]) assert.ok(Math.abs(f.x) <= 8.500001 && Math.abs(f.z) <= 5.200001 && f.y >= 0);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 1.649999);
}

test('WASM, fallback and untouched combat agree at every tick through round end', () => {
  physics.reset();
  const states = [0, 1, 2].map(() => setup(['a', 'b']));
  for (let frame = 0; frame < 5940; frame++) {
    const t = frame % 110;
    const inputs = [
      { relative: true, mx: 1, attack: t === 5 || t === 60, kick: t === 5, heavy: t === 67, skill: t === 28 },
      { relative: true, mx: frame < 100 ? -1 : 0, guard: t < 16, ssl: t === 33, jump: t === 85 },
    ];
    for (let i = 0; i < 3; i++) {
      for (const [n, id] of ['a', 'b'].entries())
        states[i] = applyAction(states[i], id, { type: 'input', input: inputs[n] });
      states[i] = applyAction(states[i], null, { type: 'tick', frames: 1 });
    }
    limits(physics.step(states[0].fighters).fighters);
    limits(colliders(states[1].fighters));
    assert.deepEqual(states[0], states[2]);
    assert.deepEqual(states[1], states[2]);
    if (states[2].phase === 'over') break;
  }
  assert.equal(states[0].phase, 'over');
});

test('both solvers keep coincident corner bodies separated and grounded', () => {
  for (const x of [-8.5, 8.5])
    for (const z of [-5.2, 5.2]) {
      const pair = [
        { x, z, y: -0.01 },
        { x, z, y: 0 },
      ];
      limits(colliders(pair));
      for (let i = 0; i < 40; i++) limits(physics.step(pair).fighters);
    }
});

test('each hanging fist responds to capsule contact and resets at rematch', () => {
  for (const [i, [x, , z]] of mounts.entries()) {
    physics.reset();
    const resting = [
      { x: 0, z: 0 },
      { x: 3, z: 0 },
    ];
    assert.ok(Math.abs(physics.step(resting).props[i].position[2] - z) < 0.001);
    let result;
    for (let j = 0; j < 28; j++) result = physics.step([{ x, z: -5.2 }, resting[0]]);
    assert.ok(Math.abs(result.props[i].position[2] - z) > 0.15);
    assert.ok(Math.abs(result.props[i].rotation[0]) > 0.01);
  }
});
