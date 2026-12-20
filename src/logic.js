/** Deterministic server-authoritative combat simulation. 60 Hz combat, 20 Hz room snapshots. */
export const meta = { game: 'ELEMENTAL CLASH', minPlayers: 2, maxPlayers: 2 };

const ELEMENTS = {
  inferno: {
    name: 'INFERNO',
    color: '#ff5a24',
    accent: '#ffc247',
    damage: 13,
    skill: 22,
    speed: 5.0,
    armor: 0,
  },
  frost: { name: 'FROST', color: '#65dfff', accent: '#d8fbff', damage: 11, skill: 18, speed: 4.6, armor: 2 },
  volt: { name: 'VOLT', color: '#ffe34d', accent: '#fff8b0', damage: 12, skill: 20, speed: 5.4, armor: 0 },
  terra: { name: 'TERRA', color: '#79c66a', accent: '#d9f5a2', damage: 14, skill: 17, speed: 4.2, armor: 5 },
  zephyr: {
    name: 'ZEPHYR',
    color: '#55e0c2',
    accent: '#d5fff6',
    damage: 10,
    skill: 17,
    speed: 5.8,
    armor: 0,
  },
  umbra: { name: 'UMBRA', color: '#a58aff', accent: '#e4d8ff', damage: 12, skill: 24, speed: 4.8, armor: 1 },
};

// All timings below are simulation frames, including both ends of a cancel window.
// Light confirms into heavy. On block, the attacker can break recovery with guard.
function move(
  name,
  startup,
  active,
  recovery,
  damage,
  hitstun,
  blockstun,
  knockback,
  range,
  launch,
  stop,
  cancel = null,
) {
  return {
    name,
    level: 'mid',
    startup,
    active,
    recovery,
    damage,
    hitstun,
    blockstun,
    knockback,
    range,
    launch,
    stop,
    cancel,
  };
}
function kit(name, damage, skill, quick, power, cast, burst) {
  const guard = { block: [0, 4] };
  const moves = {
    light: move(name + ' jab', quick, 4, 10, damage, 22, 13, 3.3, 2.32, 0, 3, { hit: [0, 7], ...guard }),
    heavy: move(
      name + ' right kick',
      power,
      5,
      26,
      Math.round(damage * 1.85),
      28,
      16,
      8.6,
      2.78,
      5.2,
      6,
      guard,
    ),
    skill: move(name + ' bolt', cast, 1, 24, skill, 19, 12, 5, 0, 0, 4),
    ultimate: move(name + ' surge', burst, 7, 34, 30, 32, 20, 10, 4.2, 6, 7),
  };
  moves.light.level = 'high';
  // Shared limb profiles are offset by the fighter's speed and power.
  function add(key, label, wind, active, recovery, bonus, reach, level = 'mid', lift = 0) {
    const force = +(3 + damage * 0.15 + bonus * 0.22).toFixed(2);
    moves[key] = {
      ...move(
        name + ' ' + label,
        quick + wind,
        active,
        recovery,
        damage + bonus,
        16 + bonus + quick,
        9 + Math.floor(bonus / 2),
        force,
        reach,
        lift,
        bonus >= 5 ? 5 : 3,
        guard,
      ),
      level,
    };
  }
  add('right', 'right punch', 3, 4, 14, 3, 2.44, 'high');
  add('kick', 'left kick', 4, 4, 16, 1, 2.84);
  for (const [n, delta, reach] of [
    [1, -5, 2.15],
    [3, -3, 2.93],
    [4, -2, 2.58],
  ])
    add('low' + n, 'low ' + n, n + 1, 3, 13 + n, delta, reach, 'low');
  for (const n of [1, 2, 3, 4]) {
    const key = 'throw' + n;
    if (n <= 2) {
      add(key, 'throw ' + n, 4, 3, 22, 7 + n, 2.08, 'high', 3.6);
      Object.assign(moves[key], { breakWith: n === 1 ? 'attack' : 'right', cancel: null, blockstun: 0 });
    }
    add(
      'ws' + n,
      'rising ' + n,
      [0, 3, 7, 5, 1][n],
      4,
      13 + n,
      [0, 1, 7, 4, 0][n],
      n < 3 ? 2.48 : 2.85,
      'mid',
      n === 2 ? 4.7 : 0,
    );
    if (n > 1) add('run' + n, 'running ' + n, n + 3, 5, 17 + n, n * 2, 3.16, 'mid', n === 4 ? 5 : 0);
    for (const side of ['ssl', 'ssr'])
      add(
        side + n,
        side.toUpperCase() + ' ' + n,
        n + 1,
        4,
        12 + n,
        n,
        n < 3 ? 2.49 : 2.9,
        n === 1 ? 'high' : 'mid',
      );
  }
  return moves;
}
const MOVES = {
  inferno: kit('Ember', 13, 22, 2, 11, 2, 2),
  frost: kit('Glacier', 11, 18, 4, 12, 7, 10),
  volt: kit('Arc', 12, 20, 3, 9, 5, 8),
  terra: kit('Stone', 14, 17, 5, 13, 9, 12),
  zephyr: kit('Gale', 10, 17, 3, 8, 6, 8),
  umbra: kit('Shade', 12, 24, 4, 10, 8, 9),
};
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const DT = 1 / 60,
  GAP = 1.65;
const BUTTONS = ['attack', 'right', 'kick', 'heavy', 'ssl', 'ssr', 'forward', 'skill', 'ult', 'dash', 'jump'];
const makeFighter = (id, index, element) => ({
  id,
  element,
  x: index ? 3.4 : -3.4,
  z: 0,
  y: 0,
  vx: 0,
  vz: 0,
  vy: 0,
  grounded: true,
  hp: 100,
  energy: 0,
  facing: index ? -1 : 1,
  dirX: index ? -1 : 1,
  dirZ: 0,
  guard: false,
  crouch: false,
  rise: 0,
  run: 0,
  step: 0,
  stepCd: 0,
  taps: 0,
  tapTime: 0,
  stun: 0,
  blockstun: 0,
  flash: 0,
  slow: 0,
  awaken: 0,
  landing: 0,
  boost: 0,
  dashCd: 0,
  skillCd: 0,
  attackPose: 0,
  heavyPose: 0,
  move: null,
  combo: 0,
  comboTime: 0,
  guardCancel: false,
  buffer: {},
  frozen: false,
});

export function setup(players) {
  const ids = players.slice(0, 2);
  return {
    tick: 0,
    round: 1,
    phase: 'fight',
    winner: null,
    fighters: [makeFighter(ids[0], 0, 'inferno'), makeFighter(ids[1], 1, 'frost')],
    inputs: Object.fromEntries(
      ids.map((id) => [
        id,
        {
          mx: 0,
          mz: 0,
          guard: false,
          attackHeld: false,
          skillHeld: false,
          dashHeld: false,
          ultHeld: false,
          jumpHeld: false,
          heavyHeld: false,
          attackPulse: false,
          skillPulse: false,
          dashPulse: false,
          ultPulse: false,
          jumpPulse: false,
          heavyPulse: false,
        },
      ]),
    ),
    projectiles: [],
    effects: [],
  };
}

function safeInput(raw) {
  const n = Number.isFinite(raw) ? raw : 0;
  return clamp(n, -1, 1);
}

export function validateAction(state, playerId, action) {
  if (!action || typeof action !== 'object') return { ok: false, error: 'invalid action' };
  if (!state.fighters.some((f) => f.id === playerId))
    return { ok: false, error: 'not a player in this match' };
  if (state.phase !== 'fight' && action.type !== 'select') return { ok: false, error: 'round is over' };
  if (action.type === 'select') {
    if (state.tick > 240) return { ok: false, error: 'character selection is locked' };
    if (!Object.hasOwn(ELEMENTS, action.element)) return { ok: false, error: 'unknown element' };
    return { ok: true };
  }
  if (action.type !== 'input') return { ok: false, error: 'unknown action' };
  const input = action.input;
  if (!input || typeof input !== 'object') return { ok: false, error: 'invalid input' };
  for (const key of ['mx', 'mz'])
    if (
      input[key] !== undefined &&
      (typeof input[key] !== 'number' || !Number.isFinite(input[key]) || Math.abs(input[key]) > 1)
    )
      return { ok: false, error: 'movement out of range' };
  for (const key of [...BUTTONS, 'guard', 'ultimate', 'down', 'relative'])
    if (input[key] !== undefined && typeof input[key] !== 'boolean')
      return { ok: false, error: 'invalid control state' };
  return { ok: true };
}

export function applyAction(state, playerId, action) {
  if (action?.type === 'tick') return step(state, action.frames === 1 ? 1 : 3);
  if (action?.type === 'select') {
    return {
      ...state,
      fighters: state.fighters.map((f) => (f.id === playerId ? { ...f, element: action.element } : f)),
    };
  }
  const prev = state.inputs[playerId] ?? {};
  const raw = action.input ?? {};
  const nextInput = {
    ...prev,
    mx: safeInput(raw.mx ?? 0),
    mz: safeInput(raw.mz ?? 0),
    guard: Boolean(raw.guard),
    down: Boolean(raw.down),
    relative: Boolean(raw.relative),
  };
  const facing = state.fighters.find((f) => f.id === playerId).facing;
  for (const k of BUTTONS) {
    const held = k === 'forward' ? nextInput.mx * facing > 0.5 : Boolean(raw[k === 'ult' ? 'ultimate' : k]);
    nextInput[k + 'Held'] = held;
    nextInput[k + 'Pulse'] = !!prev[k + 'Pulse'] || (held && !prev[k + 'Held']);
  }
  return { ...state, inputs: { ...state.inputs, [playerId]: nextInput } };
}

// Keep the room's 50 ms messages and 99-second clock. Local play advances
// a single substep. Neither wall time nor rendering drives move phases.
function step(state, frames) {
  let s = state;
  for (let i = 0; i < frames && s.phase === 'fight'; i++) s = advance(s);
  return s;
}

function face(f, target) {
  const x = target.x - f.x,
    z = target.z - f.z,
    length = Math.hypot(x, z);
  if (length > 1e-6) {
    f.dirX = x / length;
    f.dirZ = z / length;
  }
  if (Math.abs(x) > 0.001) f.facing = Math.sign(x);
}
function wall(f) {
  for (const [axis, bound] of [
    ['x', 8.5],
    ['z', 5.2],
  ]) {
    if (Math.abs(f[axis]) >= bound) {
      f[axis] = clamp(f[axis], -bound, bound);
      if (f[axis] * f['v' + axis] > 0) f['v' + axis] = 0;
    }
  }
}
// Resolve the pair along its contact normal. Transfer any correction lost
// against a wall to the free player, even when both are in a corner.
function separate(a, b) {
  const x = b.x - a.x,
    z = b.z - a.z,
    d = Math.hypot(x, z);
  if (d >= GAP) return;
  const nx = d ? x / d : 1,
    nz = d ? z / d : 0;
  for (const [key, n, bound] of [
    ['x', nx, 8.5],
    ['z', nz, 5.2],
  ]) {
    const half = (n * GAP) / 2,
      mid = clamp((a[key] + b[key]) / 2, -bound + Math.abs(half), bound - Math.abs(half));
    a[key] = mid - half;
    b[key] = mid + half;
  }
  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (closing > 0) {
    a.vx -= (nx * closing) / 2;
    a.vz -= (nz * closing) / 2;
    b.vx += (nx * closing) / 2;
    b.vz += (nz * closing) / 2;
  }
  wall(a);
  wall(b);
}
function start(f, key) {
  f.run = f.step = f.rise = 0;
  f.crouch = key.startsWith('low');
  f.move = {
    name: MOVES[f.element][key].name,
    energyBefore: f.energy,
    key,
    element: f.element,
    age: 0,
    connected: false,
    contact: null,
  };
  f.boost = 0;
  f.guard = false;
  if (key === 'skill') {
    f.energy -= 18;
    f.skillCd = 225;
  } else if (key === 'ultimate') {
    f.energy = 0;
    f.awaken = 240;
  } else f.energy = Math.min(100, f.energy + (key === 'light' ? 8 : 10));
  delete f.buffer[key === 'light' ? 'attack' : key === 'ultimate' ? 'ult' : key];
}
const limbs = ['attack', 'right', 'kick', 'heavy'];
function strike(f) {
  const buf = f.buffer;
  for (const [a, b, key] of [
    ['attack', 'kick', 'throw1'],
    ['right', 'heavy', 'throw2'],
  ]) {
    if (f.grounded && buf[a] && buf[b]) {
      delete buf[a];
      delete buf[b];
      return key;
    }
  }
  const n = limbs.findIndex((k) => buf[k]) + 1;
  if (!n) return null;
  delete buf[limbs[n - 1]];
  if (f.step) return (f.side < 0 ? 'ssl' : 'ssr') + n;
  if (f.run && n > 1) return 'run' + n;
  if (f.crouch && n !== 2) return 'low' + n;
  if (f.rise) return 'ws' + n;
  return ['', 'light', 'right', 'kick', 'heavy'][n];
}
function movement(f, input) {
  const buf = f.buffer;
  if (f.crouch && !input.down) f.rise = 10;
  f.crouch = input.down && f.grounded;
  if (f.crouch || input.guard || !f.grounded) {
    f.run = f.step = f.taps = 0;
    if (f.crouch) f.rise = 0;
    return;
  }
  if (buf.forward) {
    f.taps = f.tapTime ? f.taps + 1 : 1;
    f.tapTime = 15;
    delete buf.forward;
    if (f.taps === 3) {
      f.run = 54;
      f.taps = 0;
      f.step = f.boost = 0;
    }
  }
  if (input.mx * f.dirX + input.mz * f.dirZ < 0) f.run = f.taps = 0;
  if (!f.stepCd && (buf.ssl || buf.ssr)) {
    f.side = buf.ssl ? -1 : 1;
    f.step = 13;
    f.evade = 9; // Finish the slip even if the counterattack starts early.
    f.stepCd = 26;
    f.run = f.boost = 0;
    f.stepX = -f.dirZ * f.side;
    f.stepZ = f.dirX * f.side;
    delete buf.ssl;
    delete buf.ssr;
  }
}
function controls(f, input) {
  const buf = f.buffer;
  const m = f.move;
  // Chord forgiveness without delaying the first jab.
  const mate = { light: 'kick', kick: 'attack', right: 'heavy', heavy: 'right' }[m?.key];
  if (f.grounded && mate && buf[mate] && m.age <= 2 && !m.connected) {
    delete buf[mate];
    f.energy = m.energyBefore;
    start(f, mate === 'kick' || mate === 'attack' ? 'throw1' : 'throw2');
  } else if (m) {
    const spec = MOVES[m.element][m.key];
    const window = spec.cancel?.[m.contact];
    // Frame zero is the first actionable frame after impact freeze.
    const since = m.contact ? m.age - m.contactAge - 1 : -1;
    if (window && since >= window[0] && since <= window[1]) {
      if (m.contact === 'hit') {
        const next = ['heavy', 'right', 'kick'].find((k) => buf[k]);
        if (next) start(f, next);
      }
      if (m.contact === 'block' && f.grounded && input.guard && !f.guardCancel) {
        f.move = null;
        f.guardCancel = true;
        f.guard = true;
      }
    }
  }
  if (!input.guard) f.guardCancel = false;
  if (!f.move && !f.stun && !f.blockstun) {
    movement(f, input);
    f.guard = !!input.guard && f.grounded;
    if (!f.guard) {
      if (buf.jump && f.grounded) {
        f.run = f.step = 0;
        f.crouch = false;
        f.vy = 6.6;
        f.grounded = false;
        delete buf.jump;
      }
      if (buf.ult && f.energy >= 100) start(f, 'ultimate');
      else if (buf.skill && !f.skillCd && f.energy >= 18) start(f, 'skill');
      else if (limbs.some((k) => buf[k])) start(f, strike(f));
      else if (buf.dash && !f.dashCd && f.grounded) {
        const length = Math.hypot(input.mx, input.mz);
        const speed = ELEMENTS[f.element].speed * 2.9;
        f.vx = (length ? input.mx / length : f.dirX) * speed;
        f.vz = (length ? input.mz / length : f.dirZ) * speed;
        f.boost = 10;
        f.dashCd = 54;
        f.energy = Math.min(100, f.energy + 5);
        delete buf.dash;
      }
    }
  }
  for (const k of BUTTONS) if (buf[k] && --buf[k] === 0) delete buf[k];
}
// Keyboard and touch follow the duel axis. Analog world inputs remain valid.
function aligned(f, input) {
  if (!input.relative) return input;
  const speed = input.mx * f.facing;
  return { ...input, mx: f.dirX * speed, mz: f.dirZ * speed };
}
function travel(f, input) {
  const length = Math.hypot(input.mx, input.mz);
  if (f.stun || f.blockstun) {
    const drag = f.grounded ? 0.87 : 0.955;
    f.vx *= drag;
    f.vz *= drag;
  } else if (f.step) {
    f.vx = 7 * f.stepX;
    f.vz = 7 * f.stepZ;
  } else if (f.run) {
    const speed = ELEMENTS[f.element].speed * 2.15;
    f.vx += (f.dirX * speed - f.vx) * 0.28;
    f.vz += (f.dirZ * speed - f.vz) * 0.28;
  } else if (!f.boost) {
    const speed = ELEMENTS[f.element].speed * (f.slow ? 0.58 : 1) * (f.awaken ? 1.18 : 1);
    const scale = f.guard || f.move || f.crouch ? 0 : speed / Math.max(1, length);
    const rate = f.move || f.guard ? 28 : f.grounded ? (length ? 30 : 11) : length ? 4.4 : 0.6;
    const mix = 1 - Math.exp(-rate * DT);
    f.vx += (input.mx * scale - f.vx) * mix;
    f.vz += (input.mz * scale - f.vz) * mix;
  }
  if (!f.grounded) {
    f.vy -= 20 * DT;
    f.y += f.vy * DT;
    if (f.y <= 0) {
      f.y = f.vy = 0;
      f.grounded = true;
      f.landing = 0.22;
    }
  }
  f.x += f.vx * DT;
  f.z += f.vz * DT;
  wall(f);
  for (const k of [
    'step',
    'stepCd',
    'evade',
    'run',
    'rise',
    'tapTime',
    'stun',
    'blockstun',
    'boost',
    'dashCd',
    'skillCd',
    'slow',
    'awaken',
    'comboTime',
  ])
    if (f[k] > 0) f[k]--;
  if (!f.comboTime) f.combo = 0;
  f.flash = Math.max(0, f.flash - DT);
  f.landing = Math.max(0, f.landing - DT);
}

// An oriented active box versus a moving vertical hurt capsule. Body
// pushboxes stay solid at every jump height; crossing requires a sidestep.
function hurt(f) {
  return {
    x: f.x,
    z: f.z,
    bottom: f.y + 0.16,
    top: f.y + (f.crouch ? 2.35 : f.guard ? 3.22 : 3.84),
    radius: 0.49,
  };
}
function overlaps(box, body) {
  const dx = body.x - box.x,
    dz = body.z - box.z;
  const along = dx * box.nx + dz * box.nz,
    across = dx * box.nz - dz * box.nx;
  return (
    along >= -body.radius &&
    along <= box.length + body.radius &&
    Math.abs(across) <= box.width + body.radius &&
    box.low <= body.top &&
    box.high >= body.bottom
  );
}
function attack(f, target, shots, effects, hits) {
  f.attackPose = f.heavyPose = 0;
  const m = f.move;
  if (!m) return;
  const spec = MOVES[m.element][m.key],
    t = m.age - spec.startup;
  const heavy = m.key === 'heavy' || m.key === 'ultimate';
  m.phase = t < 0 ? 'startup' : t < spec.active ? 'active' : 'recovery';
  const progress =
    t < 0
      ? (m.age + 1) / (spec.startup + 1)
      : t < spec.active
        ? 1
        : 1 - (t - spec.active + 1) / spec.recovery;
  f[heavy ? 'heavyPose' : 'attackPose'] = (heavy ? 6 : 3.5) * progress;
  if (m.phase !== 'active' || m.connected) return;
  const nx = f.dirX,
    nz = f.dirZ;
  if (m.key === 'skill') {
    shots.push({
      owner: f.id,
      element: m.element,
      x: f.x + nx * 0.7,
      z: f.z + nz * 0.7,
      y: f.y + 1.95,
      vx: nx * 11,
      vz: nz * 11,
      life: 102,
    });
    m.connected = true;
    return;
  }
  const burst = m.key === 'ultimate';
  if (burst && t === 0)
    effects.push({ kind: 'ultimate', owner: f.id, x: f.x, z: f.z, element: f.element, life: 24 });
  if (spec.breakWith && (!target.grounded || target.crouch || !f.grounded)) return;
  if (!burst && target.evade > 0 && target.evade <= 7) return;
  if (target.crouch && (spec.level === 'high' || (spec.level === 'low' && !target.guard))) return;
  const blocked = !spec.breakWith && target.guard && (spec.level === 'low' ? target.crouch : !target.crouch);
  const box = {
    x: f.x,
    z: f.z,
    nx,
    nz,
    length: spec.range - 0.49,
    width: burst ? 2.2 : heavy ? 0.62 : 0.39,
    low: f.y + (spec.level === 'low' ? 0.16 : heavy ? 0.66 : 1.75),
    high: f.y + (spec.level === 'low' ? 0.68 : heavy ? 3.12 : 2.63),
  };
  if (overlaps(box, hurt(target))) {
    m.connected = true;
    m.contact = blocked ? 'block' : 'hit';
    m.contactAge = m.age;
    hits.push({ f, target, spec, key: m.key, nx, nz, blocked, element: m.element });
  }
}
function projectile(p, f, target, hits) {
  const dx = p.vx * DT,
    dz = p.vz * DT;
  const box = {
    x: p.x,
    z: p.z,
    nx: p.vx / 11,
    nz: p.vz / 11,
    length: 11 * DT,
    width: 0.24,
    low: p.y - 0.24,
    high: p.y + 0.24,
  };
  p.x += dx;
  p.z += dz;
  p.life--;
  if (!(target.evade > 0 && target.evade <= 7) && overlaps(box, hurt(target))) {
    hits.push({
      f,
      target,
      spec: MOVES[p.element].skill,
      key: 'skill',
      nx: box.nx,
      nz: box.nz,
      blocked: target.guard && !target.crouch,
      element: p.element,
    });
    return false;
  }
  return p.life > 0 && Math.abs(p.x) < 9 && Math.abs(p.z) < 5.7;
}
function impact({ f, target, spec, key, nx, nz, blocked, element }, effects, frame) {
  const damage = spec.damage * (key !== 'ultimate' && f.awaken ? 1.25 : 1);
  const chip = blocked ? (spec.launch ? 0.45 : 0.28) : 1;
  target.hp = Math.max(
    0,
    target.hp - Math.max(1, Math.round(damage * chip - ELEMENTS[target.element].armor)),
  );
  target.energy = Math.min(100, target.energy + (blocked ? 2 : 5));
  target.boost = target.step = target.run = target.evade = 0;
  const force = spec.knockback * (blocked ? 0.28 : 1);
  target.vx = nx * force;
  target.vz = nz * force;
  if (blocked) {
    target.blockstun = Math.max(target.blockstun, spec.blockstun);
  } else {
    target.move = null;
    target.attackPose = target.heavyPose = 0;
    target.guard = target.crouch = false;
    target.stun = Math.max(target.stun, spec.hitstun);
    target.flash = 0.22;
    if (spec.launch) {
      target.vy = spec.launch;
      target.grounded = false;
    }
    f.combo = f.comboTime ? f.combo + 1 : 1;
    f.comboTime = 26;
    if (key === 'skill' && element === 'frost') target.slow = 90;
    if (key === 'skill' && element === 'umbra') {
      const drain = Math.min(8, target.energy);
      target.energy -= drain;
      f.energy = Math.min(100, f.energy + drain);
    }
  }
  effects.push({
    kind: blocked ? 'block' : 'hit',
    frame,
    element,
    x: target.x - nx * 0.55,
    z: target.z - nz * 0.55,
    y: target.y + (spec.level === 'low' ? 0.55 : 2.2),
    life: 8,
    strong: !!spec.launch,
  });
  return blocked ? 2 : spec.stop;
}
// A grab owns both poses until a fresh matching edge or the release frame.
function hold(f, target, key) {
  f.grabbing = key;
  target.grabbed = key;
  target.move = null;
  for (const body of [f, target]) {
    body.vx = body.vz = body.run = body.step = body.boost = body.gripAge = 0;
    body.guard = body.crouch = false;
    body.buffer = {};
    body.attackPose = body.heavyPose = 0;
  }
}
function resolveGrip(f, target, effects, frame) {
  const key = f.grabbing,
    spec = MOVES[f.move.element][key];
  target.gripAge = ++f.gripAge;
  const broken = f.gripAge <= 14 && !!target.buffer[spec.breakWith];
  target.buffer = {};
  f.buffer = {};
  if (!broken && f.gripAge < 22) return 0;
  f.grabbing = target.grabbed = null;
  if (broken) {
    f.move = null;
    f.stun = 9;
    target.stun = 5;
    f.vx = -4 * f.dirX;
    f.vz = -4 * f.dirZ;
    target.vx = -f.vx;
    target.vz = -f.vz;
    effects.push({
      kind: 'block',
      element: target.element,
      x: target.x,
      z: target.z,
      y: 2.4,
      life: 8,
      frame,
    });
    return 2;
  }
  f.move.age = spec.startup + spec.active;
  f.move.phase = 'recovery';
  return impact(
    { f, target, key, spec, nx: f.dirX, nz: f.dirZ, blocked: false, element: f.move.element },
    effects,
    frame,
  );
}
function advance(state) {
  const inputs = Object.create(null),
    effects = state.effects.map((e) => ({ ...e, life: e.life - 1 / 3 })).filter((e) => e.life > 0);
  const frame = state.tick * 3 + (state.subTick || 0) + 1;
  const fighters = state.fighters.map((old) => {
    const f = { ...old, move: old.move ? { ...old.move } : null, buffer: { ...old.buffer } };
    const input = (inputs[f.id] = { ...state.inputs[f.id] });
    for (const k of BUTTONS) {
      if (input[k + 'Pulse']) f.buffer[k] = 6;
      input[k + 'Pulse'] = false;
    }
    return f;
  });
  const [a, b] = fighters;
  let shots = state.projectiles.map((p) => ({ ...p })),
    stop = state.hitstop || 0;
  if (stop) stop--;
  else if (a.grabbing || b.grabbing)
    stop = resolveGrip(a.grabbing ? a : b, a.grabbing ? b : a, effects, frame);
  else {
    for (const [f, other] of [
      [a, b],
      [b, a],
    ]) {
      if (!f.move) face(f, other);
      const input = inputs[f.id];
      controls(f, aligned(f, input));
    }
    for (const f of fighters) travel(f, aligned(f, inputs[f.id]));
    separate(a, b);
    for (const [f, other] of [
      [a, b],
      [b, a],
    ])
      if (!f.move || !f.move.age || f.move.phase === 'recovery') face(f, other);
    // Gather before applying: a same-frame interrupt never erases the other hit.
    const hits = [];
    attack(a, b, shots, effects, hits);
    attack(b, a, shots, effects, hits);
    shots = shots.filter((p) => projectile(p, p.owner === a.id ? a : b, p.owner === a.id ? b : a, hits));
    for (const hit of hits) {
      if (hit.spec.breakWith) {
        if (hits.length === 1) hold(hit.f, hit.target, hit.key);
      } else stop = Math.max(stop, impact(hit, effects, frame));
    }
    for (const f of fighters) {
      if (!f.move || f.grabbing) continue;
      const spec = MOVES[f.move.element][f.move.key];
      if (++f.move.age >= spec.startup + spec.active + spec.recovery) {
        if (f.move.key.startsWith('low')) f.crouch = true;
        f.move = null;
        face(f, f === a ? b : a);
      }
    }
  }
  for (const f of fighters) f.frozen = stop > 0;
  const next = {
    ...state,
    inputs,
    fighters,
    effects,
    projectiles: shots,
    tick: Math.floor(frame / 3),
    subTick: frame % 3,
    hitstop: stop,
  };
  if (!a.hp || !b.hp || frame >= 5940) {
    next.phase = 'over';
    next.draw = a.hp === b.hp;
    next.winner = next.draw ? null : a.hp > b.hp ? a.id : b.id;
    for (const f of fighters) f.frozen = false;
  }
  return next;
}
export function isGameOver(state) {
  return state.phase === 'over'
    ? { over: true, winner: state.winner, draw: Boolean(state.draw) }
    : { over: false };
}

export function viewFor(state, playerId) {
  return {
    tick: state.tick,
    phase: state.phase,
    winner: state.winner,
    draw: Boolean(state.draw),
    fighters: state.fighters,
    projectiles: state.projectiles,
    effects: state.effects,
    yourId: playerId,
  };
}
