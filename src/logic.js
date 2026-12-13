/** Deterministic server-authoritative combat simulation. Fixed 20 Hz tick. */
export const meta = { game: "ELEMENTAL CLASH", minPlayers: 2, maxPlayers: 2 };

const ELEMENTS = {
  inferno: { name: "INFERNO", color: "#ff5a24", accent: "#ffc247", damage: 13, skill: 22, speed: 5.0, armor: 0 },
  frost:   { name: "FROST",   color: "#65dfff", accent: "#d8fbff", damage: 11, skill: 18, speed: 4.6, armor: 2 },
  volt:    { name: "VOLT",    color: "#ffe34d", accent: "#fff8b0", damage: 12, skill: 20, speed: 5.4, armor: 0 },
  terra:   { name: "TERRA",   color: "#79c66a", accent: "#d9f5a2", damage: 14, skill: 17, speed: 4.2, armor: 5 },
  zephyr:  { name: "ZEPHYR",  color: "#55e0c2", accent: "#d5fff6", damage: 10, skill: 17, speed: 5.8, armor: 0 },
  umbra:   { name: "UMBRA",   color: "#a58aff", accent: "#e4d8ff", damage: 12, skill: 24, speed: 4.8, armor: 1 },
};

// Movement physics. The tick is fixed at 50 ms, so these are real seconds.
const DT = 0.05;
const GRAVITY = 20;          // units / s²
const JUMP_SPEED = 6.6;      // ≈ 1.1 units of lift
const GROUND_ACCEL = 30;     // how fast a fighter reaches running speed
const AIR_ACCEL = 8;         // weaker air control
const AIR_CONTROL = 0.55;
const GROUND_FRICTION = 11;
const AIR_FRICTION = 0.6;
const DASH_SPEED = 2.9;      // multiplied by the fighter's run speed
const DASH_TICKS = 18;
const JUMP_TICKS = 6;
const HEAVY_TICKS = 18;
const HEAVY_WINDUP = 12;
const LIGHT_RANGE = 2.25;
const HEAVY_RANGE = 2.6;

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const separatePair = (fighters) => {
  const [a, b] = fighters;
  if (!a || !b) return fighters;
  if (Math.abs((a.y ?? 0) - (b.y ?? 0)) > 1.3) return fighters;
  const dx = b.x - a.x, dz = b.z - a.z, distance = Math.hypot(dx, dz), gap = 1.55;
  if (distance >= gap) return fighters;
  const nx = distance > 1e-6 ? dx / distance : 1, nz = distance > 1e-6 ? dz / distance : 0;
  const correction = (gap - distance) / 2;
  return fighters.map((fighter, index) => ({
    ...fighter,
    x: clamp(fighter.x + (index ? 1 : -1) * nx * correction, -8.5, 8.5),
    z: clamp(fighter.z + (index ? 1 : -1) * nz * correction, -5.2, 5.2),
  }));
};
const makeFighter = (id, index, element) => ({
  id, element, x: index === 0 ? -3.4 : 3.4, z: 0, y: 0, vx: 0, vz: 0, vy: 0,
  hp: 100, energy: 0, facing: index === 0 ? 1 : -1,
  attackCd: 0, skillCd: 0, dashCd: 0, jumpCd: 0, heavyCd: 0, stun: 0, slow: 0, awaken: 0,
  attackPose: 0, heavyPose: 0, landing: 0, boost: 0, grounded: true,
  strike: 0, strikeHeavy: 0, guard: false,
  flash: 0, wins: 0,
});

export function setup(players) {
  const ids = players.slice(0, 2);
  return {
    tick: 0, round: 1, phase: "fight", winner: null,
    fighters: [makeFighter(ids[0], 0, "inferno"), makeFighter(ids[1], 1, "frost")],
    inputs: Object.fromEntries(ids.map((id) => [id, { mx: 0, mz: 0, guard: false, attackHeld: false, skillHeld: false, dashHeld: false, ultHeld: false, jumpHeld: false, heavyHeld: false, attackPulse: false, skillPulse: false, dashPulse: false, ultPulse: false, jumpPulse: false, heavyPulse: false }])),
    projectiles: [], effects: [],
  };
}

function safeInput(raw) {
  const n = Number.isFinite(raw) ? raw : 0;
  return clamp(n, -1, 1);
}

export function validateAction(state, playerId, action) {
  if (!action || typeof action !== "object") return { ok: false, error: "invalid action" };
  if (!state.fighters.some((f) => f.id === playerId)) return { ok: false, error: "not a player in this match" };
  if (state.phase !== "fight" && action.type !== "select") return { ok: false, error: "round is over" };
  if (action.type === "select") {
    if (state.tick > 240) return { ok: false, error: "character selection is locked" };
    if (!Object.hasOwn(ELEMENTS, action.element)) return { ok: false, error: "unknown element" };
    return { ok: true };
  }
  if (action.type !== "input") return { ok: false, error: "unknown action" };
  const input = action.input;
  if (!input || typeof input !== "object") return { ok: false, error: "invalid input" };
  for (const key of ["mx", "mz"]) if (input[key] !== undefined && (typeof input[key] !== "number" || !Number.isFinite(input[key]) || Math.abs(input[key]) > 1)) return { ok: false, error: "movement out of range" };
  for (const key of ["attack", "skill", "dash", "guard", "ultimate", "jump", "heavy"]) if (input[key] !== undefined && typeof input[key] !== "boolean") return { ok: false, error: "invalid control state" };
  return { ok: true };
}

export function applyAction(state, playerId, action) {
  if (action?.type === "tick") return step(state);
  if (action?.type === "select") {
    return { ...state, fighters: state.fighters.map((f) => f.id === playerId ? { ...f, element: action.element } : f) };
  }
  const prev = state.inputs[playerId] ?? {};
  const raw = action.input ?? {};
  const nextInput = {
    ...prev,
    mx: safeInput(raw.mx ?? 0), mz: safeInput(raw.mz ?? 0),
    guard: Boolean(raw.guard),
    attackHeld: Boolean(raw.attack),
    skillHeld: Boolean(raw.skill), dashHeld: Boolean(raw.dash), ultHeld: Boolean(raw.ultimate),
    jumpHeld: Boolean(raw.jump), heavyHeld: Boolean(raw.heavy),
    // Preserve one-shot edges until the next authoritative tick consumes them.
    // A fast key tap can send keydown + keyup before the next 50 ms alarm.
    attackPulse: Boolean(raw.attack) && !prev.attackHeld || Boolean(prev.attackPulse),
    skillPulse: Boolean(raw.skill) && !prev.skillHeld || Boolean(prev.skillPulse),
    dashPulse: Boolean(raw.dash) && !prev.dashHeld || Boolean(prev.dashPulse),
    ultPulse: Boolean(raw.ultimate) && !prev.ultHeld || Boolean(prev.ultPulse),
    jumpPulse: Boolean(raw.jump) && !prev.jumpHeld || Boolean(prev.jumpPulse),
    heavyPulse: Boolean(raw.heavy) && !prev.heavyHeld || Boolean(prev.heavyPulse),
  };
  return { ...state, inputs: { ...state.inputs, [playerId]: nextInput } };
}

function step(state) {
  if (state.phase !== "fight") return { ...state, tick: state.tick + 1 };
  const inputs = { ...state.inputs };
  let projectiles = state.projectiles.map((p) => ({ ...p, x: p.x + p.vx * DT, z: p.z + p.vz * DT, life: p.life - 1 }));
  const effects = state.effects.map((e) => ({ ...e, life: e.life - 1 })).filter((e) => e.life > 0);
  let fighters = state.fighters.map((fighter) => {
    const input = inputs[fighter.id] ?? {};
    const spec = ELEMENTS[fighter.element] ?? ELEMENTS.inferno;
    const f = { ...fighter };
    f.attackCd = Math.max(0, f.attackCd - 1);
    f.skillCd = Math.max(0, f.skillCd - 1);
    f.dashCd = Math.max(0, f.dashCd - 1);
    f.jumpCd = Math.max(0, (f.jumpCd ?? 0) - 1);
    f.heavyCd = Math.max(0, (f.heavyCd ?? 0) - 1);
    f.stun = Math.max(0, f.stun - 1);
    f.slow = Math.max(0, f.slow - 1);
    f.awaken = Math.max(0, f.awaken - 1);
    f.attackPose = Math.max(0, f.attackPose - 1);
    f.heavyPose = Math.max(0, (f.heavyPose ?? 0) - 1);
    f.landing = Math.max(0, (f.landing ?? 0) - DT);
    f.boost = Math.max(0, (f.boost ?? 0) - DT);
    f.flash = Math.max(0, f.flash - 1);
    f.guard = Boolean(input.guard);
    f.y = Math.max(0, f.y ?? 0);
    f.vy = f.vy ?? 0;
    f.strike = 0;
    f.strikeHeavy = 0;
    f.grounded = f.y <= 0.0001;

    const dirX = input.mx ?? 0, dirZ = input.mz ?? 0;
    const mag = Math.hypot(dirX, dirZ);
    const moving = mag > 0.02;
    const nx = moving ? dirX / mag : 0;
    const nz = moving ? dirZ / mag : 0;
    if (moving) f.facing = dirX >= 0 ? 1 : -1;

    const commit = (f.heavyPose ?? 0) > 0 ? 0.42 : 1;
    const speed = spec.speed * (fighter.element === "zephyr" ? 1.08 : 1) * (f.slow > 0 ? 0.58 : 1) * (f.awaken > 0 ? 1.18 : 1) * commit;

    if (f.stun === 0) {
      if (input.dashPulse && f.dashCd === 0) {
        // Dash is an impulse: it holds its momentum briefly before accel takes over.
        f.vx = (moving ? nx : f.facing) * speed * DASH_SPEED;
        f.vz = (moving ? nz : 0) * speed * DASH_SPEED;
        f.boost = 0.24;
        f.dashCd = DASH_TICKS;
        f.energy = clamp(f.energy + 5, 0, 100);
      } else if (f.boost <= 0) {
        if (moving) {
          const k = 1 - Math.exp(-(f.grounded ? GROUND_ACCEL : AIR_ACCEL * AIR_CONTROL) * DT);
          f.vx += (nx * speed - f.vx) * k;
          f.vz += (nz * speed - f.vz) * k;
        } else {
          const k = Math.exp(-(f.grounded ? GROUND_FRICTION : AIR_FRICTION) * DT);
          f.vx *= k; f.vz *= k;
        }
      }
      if (input.jumpPulse && f.grounded && f.jumpCd === 0 && (f.heavyPose ?? 0) === 0) {
        f.vy = JUMP_SPEED;
        f.grounded = false;
        f.jumpCd = JUMP_TICKS;
        f.energy = clamp(f.energy + 4, 0, 100);
      }
    } else {
      // Stunned fighters keep sliding to a stop instead of teleporting.
      f.vx *= f.grounded ? 0.88 : 0.97;
      f.vz *= f.grounded ? 0.88 : 0.97;
    }

    // Heavy strike: slow wind-up, big damage and a launch. Use it in the air to slam down.
    if (input.heavyPulse && f.heavyCd === 0 && f.stun === 0) {
      f.heavyCd = HEAVY_TICKS;
      f.heavyPose = HEAVY_WINDUP;
      f.strike = spec.damage * 1.85 * (f.awaken > 0 ? 1.25 : 1);
      f.strikeHeavy = 1;
      f.energy = clamp(f.energy + 10, 0, 100);
      if (!f.grounded) { f.vy = -13; f.boost = 0.3; }
    }
    if (input.attackPulse && f.attackCd === 0 && f.stun === 0) {
      f.attackCd = 14; f.attackPose = 7;
      f.strike = spec.damage * (f.awaken > 0 ? 1.25 : 1);
      f.energy = clamp(f.energy + 8, 0, 100);
      effects.push({ kind: "slash", x: f.x + f.facing * 1.1, z: f.z, element: f.element, life: 8 });
    }
    if (input.skillPulse && f.skillCd === 0 && f.energy >= 18) {
      f.skillCd = 75; f.energy -= 18;
      const target = state.fighters.find((other) => other.id !== f.id);
      const dx = target.x - f.x, dz = target.z - f.z, length = Math.hypot(dx, dz) || 1;
      projectiles.push({ owner: f.id, element: f.element, x: f.x, z: f.z, vx: dx / length * 11, vz: dz / length * 11, life: 34, damage: spec.skill });
    }
    if (input.ultPulse && f.energy >= 100) {
      f.energy = 0; f.awaken = 80;
      effects.push({ kind: "ultimate", owner: f.id, x: f.x, z: f.z, element: f.element, life: 24 });
    }

    // Gravity, jump arc and landing recovery.
    if (!f.grounded) {
      f.vy -= GRAVITY * DT;
      f.y += f.vy * DT;
      if (f.y <= 0) {
        const impactSpeed = f.vy;
        f.y = 0; f.vy = 0; f.grounded = true; f.landing = 0.22;
        if (impactSpeed < -9) f.stun = Math.max(f.stun, 7);
      }
    }

    // Momentum moves the body; walls stop it cleanly.
    f.x += f.vx * DT;
    f.z += f.vz * DT;
    if (f.x < -8.5 || f.x > 8.5) { f.x = clamp(f.x, -8.5, 8.5); f.vx *= -0.18; }
    if (f.z < -5.2 || f.z > 5.2) { f.z = clamp(f.z, -5.2, 5.2); f.vz *= -0.18; }

    inputs[f.id] = { ...input, attackPulse: false, skillPulse: false, dashPulse: false, ultPulse: false, jumpPulse: false, heavyPulse: false };
    return f;
  });
  fighters = separatePair(fighters);

  const umbraOwners = new Set();
  fighters = fighters.map((target) => {
    let damage = 0, heavyHit = false, pushX = 0, pushZ = 0;
    for (const attacker of fighters) {
      if (attacker.id === target.id || !attacker.strike) continue;
      const reach = attacker.strikeHeavy ? HEAVY_RANGE : LIGHT_RANGE;
      const flat = Math.hypot(attacker.x - target.x, attacker.z - target.z);
      if (flat > reach || Math.abs((attacker.y ?? 0) - (target.y ?? 0)) > 1.5) continue;
      damage += attacker.strike;
      if (attacker.strikeHeavy) heavyHit = true;
      const length = flat || 1;
      pushX += (target.x - attacker.x) / length;
      pushZ += (target.z - attacker.z) / length;
    }
    const projectileHits = projectiles.filter((p) => p.owner !== target.id && p.life > 0 && Math.hypot(p.x - target.x, p.z - target.z) < 0.85 && (target.y ?? 0) < 1.2);
    let slow = target.slow;
    if (projectileHits.length) {
      for (const p of projectileHits) { damage += p.damage; p.life = 0; if (p.element === "frost") slow = 20; if (p.element === "umbra") umbraOwners.add(p.owner); }
    }
    const ultimate = effects.find((e) => e.kind === "ultimate" && e.life === 24 && e.owner !== target.id && Math.hypot(e.x - target.x, e.z - target.z) < 4.2);
    if (ultimate) damage += 30;
    if (!damage) return target;

    const armor = (ELEMENTS[target.element] ?? ELEMENTS.inferno).armor;
    const guarding = target.guard && !heavyHit;
    if (target.guard) damage *= heavyHit ? 0.45 : 0.28;
    damage = Math.max(1, Math.round(damage - armor));
    const force = target.guard ? 0.28 : 1;
    const launch = heavyHit && !target.guard ? 5.2 : 0;
    return {
      ...target,
      hp: clamp(target.hp - damage, 0, 100),
      stun: guarding ? 0 : heavyHit ? 9 : 5,
      slow, flash: 5,
      vx: target.vx + pushX * (heavyHit ? 9.5 : 5.5) * force,
      vz: target.vz + pushZ * (heavyHit ? 9.5 : 5.5) * force,
      vy: launch ? Math.max(target.vy ?? 0, launch) : (target.vy ?? 0),
      y: launch ? Math.max(target.y ?? 0, 0.02) : (target.y ?? 0),
      grounded: launch ? false : target.grounded,
      boost: Math.max(target.boost ?? 0, heavyHit ? 0.3 : 0.16),
      energy: clamp(target.energy + (target.guard ? 2 : 5) - (projectileHits.some((p) => p.element === "umbra") ? 8 : 0), 0, 100),
    };
  });
  fighters = fighters.map((f) => umbraOwners.has(f.id) ? { ...f, energy: clamp(f.energy + 8, 0, 100) } : f);
  projectiles = projectiles.filter((p) => p.life > 0);
  const defeated = fighters.find((f) => f.hp <= 0);
  const next = { ...state, tick: state.tick + 1, fighters, inputs, projectiles, effects };
  if (defeated) {
    const winner = fighters.find((f) => f.id !== defeated.id);
    return { ...next, phase: "over", winner: winner?.id ?? null, draw: false };
  }
  if (next.tick >= 1980) {
    const [a, b] = fighters;
    const winner = a.hp === b.hp ? null : a.hp > b.hp ? a.id : b.id;
    return { ...next, phase: "over", winner, draw: winner === null };
  }
  return next;
}

export function isGameOver(state) {
  return state.phase === "over" ? { over: true, winner: state.winner, draw: Boolean(state.draw) } : { over: false };
}

export function viewFor(state, playerId) {
  return { tick: state.tick, phase: state.phase, winner: state.winner, draw: Boolean(state.draw), fighters: state.fighters, projectiles: state.projectiles, effects: state.effects, yourId: playerId };
}
