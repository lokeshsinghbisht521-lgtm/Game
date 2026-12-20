// Render-only bodies. Never write solver results back into a match or network input.
const radius = 0.825,
  halfHeight = 1.92,
  dt = 1 / 60;
const clamp = (x, r) => Math.max(-r, Math.min(r, x));
export const pebbles = [
  [-2, 0.1, 0.32],
  [2.6, 0.1, -0.38],
];
export const mounts = [-1, 1].map((side) => [side * 7.4, 4.6, -6.7]);

// Hard limits also handle interpolation, teleports and solver penetration slop.
export function colliders(fighters) {
  const [a, b] = fighters.map((f) => ({
    ...f,
    x: clamp(f.x, 8.5),
    z: clamp(f.z, 5.2),
    y: Math.max(0, f.y || 0),
  }));
  const dx = b.x - a.x,
    dz = b.z - a.z,
    d = Math.hypot(dx, dz);
  if (d < 2 * radius) {
    for (const [axis, n, bound] of [
      ['x', d ? dx / d : 1, 8.5],
      ['z', d ? dz / d : 0, 5.2],
    ]) {
      const offset = n * radius,
        mid = clamp((a[axis] + b[axis]) / 2, bound - Math.abs(offset));
      a[axis] = mid - offset;
      b[axis] = mid + offset;
    }
  }
  return [a, b];
}

let loading;
export function loadStagePhysics() {
  return (loading ??= import('./vendor/jolt/jolt-physics.wasm.js')
    .then((m) => m.default())
    .then(createWorld));
}

function createWorld(J) {
  const settings = new J.JoltSettings();
  settings.mMaxBodies = 32;
  settings.mMaxBodyPairs = 128;
  settings.mMaxContactConstraints = 64;
  settings.mMaxWorkerThreads = 0;
  const fixed = 0,
    player = 1,
    prop = 2,
    stone = 3;
  const pairs = new J.ObjectLayerPairFilterTable(4);
  pairs.EnableCollision(fixed, player);
  pairs.EnableCollision(player, player);
  pairs.EnableCollision(player, prop);
  pairs.EnableCollision(fixed, stone);
  pairs.EnableCollision(player, stone);
  // The fists hang outside the playable walls and must be free to swing through the boundary.
  const layers = new J.BroadPhaseLayerInterfaceTable(4, 2);
  for (let i = 0; i < 4; i++) {
    const layer = new J.BroadPhaseLayer(i === fixed ? 0 : 1);
    layers.MapObjectToBroadPhaseLayer(i, layer);
    J.destroy(layer);
  }
  settings.mObjectLayerPairFilter = pairs;
  settings.mBroadPhaseLayerInterface = layers;
  settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(layers, 2, pairs, 4);
  const world = new J.JoltInterface(settings);
  J.destroy(settings);
  const system = world.GetPhysicsSystem(),
    bodies = system.GetBodyInterface();
  const pos = new J.RVec3(),
    v = new J.Vec3(),
    identity = new J.Quat(0, 0, 0, 1),
    wake = J.EActivation_Activate;
  function body(layer, shape, x, y, z) {
    pos.Set(x, y, z);
    const cfg = new J.BodyCreationSettings(
      shape,
      pos,
      identity,
      layer === fixed ? J.EMotionType_Static : J.EMotionType_Dynamic,
      layer,
    );
    cfg.mFriction = layer === player ? 0 : 0.65;
    if (layer === stone) {
      cfg.mLinearDamping = 1.4;
      cfg.mAngularDamping = 2;
    }
    if (layer === player) {
      cfg.mAllowedDOFs = J.EAllowedDOFs_TranslationX | J.EAllowedDOFs_TranslationZ;
      cfg.mLinearDamping = cfg.mGravityFactor = 0;
    }
    if (layer === prop) {
      cfg.mAngularDamping = 0.55;
      cfg.mLinearDamping = 0.35;
    }
    const result = bodies.CreateBody(cfg);
    J.destroy(cfg);
    bodies.AddBody(result.GetID(), layer === fixed ? J.EActivation_DontActivate : wake);
    return result;
  }
  function box(x, y, z) {
    v.Set(x, y, z);
    return new J.BoxShape(v, 0.02);
  }
  const floor = body(fixed, box(12, 0.5, 9), 0, -0.5, 0);
  for (const s of [-1, 1]) {
    body(fixed, box(0.5, 5, 7), s * (8.5 + radius + 0.5), 4, 0);
    body(fixed, box(11, 5, 0.5), 0, 4, s * (5.2 + radius + 0.5));
  }
  const capsule = new J.CapsuleShape(halfHeight - radius, radius);
  const players = [-1, 1].map((s) => body(player, capsule, s * 3.4, halfHeight, 0));
  const fists = mounts.map(([x, y, z]) => {
    const shape = box(1.16, 1.47, 1.14);
    shape.SetDensity(180);
    const fist = body(prop, shape, x, y, z);
    const joint = new J.PointConstraintSettings();
    pos.Set(x, y + 3, z);
    joint.mSpace = J.EConstraintSpace_WorldSpace;
    joint.mPoint1 = pos;
    joint.mPoint2 = pos;
    system.AddConstraint(joint.Create(floor, fist));
    J.destroy(joint);
    return fist;
  });
  const chip = box(0.12, 0.075, 0.09);
  chip.SetDensity(80);
  const stones = pebbles.map((xyz) => body(stone, chip, ...xyz));
  const propsInWorld = [...fists, ...stones],
    origins = [...mounts, ...pebbles];
  const poses = [];
  function reset() {
    poses.length = 0;
    v.Set(0, 0, 0);
    propsInWorld.forEach((f, i) => {
      pos.Set(...origins[i]);
      bodies.SetPositionAndRotation(f.GetID(), pos, identity, wake);
      bodies.SetLinearAndAngularVelocity(f.GetID(), v, v);
    });
  }
  function step(targets) {
    for (let i = 0; i < 2; i++) {
      const f = targets[i],
        body = players[i],
        p = body.GetPosition();
      // Rebase a new match or a corrected snapshot instead of sweeping through the arena.
      const snap = Math.hypot(f.x - p.GetX(), f.z - p.GetZ()) > 0.65;
      const x = snap ? f.x : p.GetX(),
        z = snap ? f.z : p.GetZ();
      pos.Set(x, halfHeight + Math.max(0, f.y || 0), z);
      bodies.SetPosition(body.GetID(), pos, wake);
      v.Set((f.x - x) / dt, 0, (f.z - z) / dt);
      bodies.SetLinearVelocity(body.GetID(), v);
    }
    world.Step(dt, 1);
    const fighters = colliders(
      targets.map((f, i) => {
        const p = players[i].GetPosition();
        // Bound visual displacement so a prop cannot move a hitbox or pull a fighter off its mark.
        return { y: f.y, x: f.x + clamp(p.GetX() - f.x, 0.09), z: f.z + clamp(p.GetZ() - f.z, 0.09) };
      }),
    );
    const props = propsInWorld.map((body, i) => {
      if (poses[i] && !body.IsActive()) return poses[i];
      const p = body.GetPosition(),
        q = body.GetRotation();
      return (poses[i] = {
        position: [p.GetX(), p.GetY(), p.GetZ()],
        rotation: [q.GetX(), q.GetY(), q.GetZ(), q.GetW()],
      });
    });
    if (
      !props.every((p) => [...p.position, ...p.rotation].every(Number.isFinite)) ||
      !fighters.every((f) => Number.isFinite(f.x + f.z))
    )
      throw Error('Invalid physics transform');
    return { fighters, props };
  }
  return { step, reset };
}
