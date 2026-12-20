import * as T from './vendor/three/three.module.js';

// Pooled, procedural elemental sprites. One texture and one material per kind
// and colour are shared by every fighter instance, so a cost is a handful of
// additive quads and no extra draw state.
const textures = new Map();
function texture(kind) {
  if (textures.has(kind)) return textures.get(kind);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  if (kind === 'flame') {
    for (let i = 0; i < 23; i++) {
      const px = 64 + 40 * Math.sin(i * 23),
        h = 34 + 76 * (1 - Math.abs(px - 64) / 56) * (0.8 + 0.2 * Math.cos(i * 3)),
        w = 9 + 9 * Math.sin(i) ** 2,
        g = x.createLinearGradient(0, 122, 0, 122 - h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.22, 'rgba(255,255,255,.55)');
      g.addColorStop(0.5, 'rgba(255,255,255,.72)');
      g.addColorStop(1, 'rgba(255,255,255,.05)');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(px - w, 118);
      x.bezierCurveTo(px - 28, 84, px + 20, 112 - h * 0.7, px + 10 * Math.sin(i), 118 - h);
      x.bezierCurveTo(px + 26, 92 - h * 0.6, px + 4, 76, px + w, 116);
      x.fill();
    }
  } else if (kind === 'mist') {
    const g = x.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,.55)');
    g.addColorStop(0.45, 'rgba(255,255,255,.2)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  } else if (kind === 'arc') {
    x.strokeStyle = '#fff';
    x.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      x.lineWidth = 3 - (i % 2);
      x.beginPath();
      let px = 64 + 6 * Math.sin(i * 7),
        py = 12;
      x.moveTo(px, py);
      for (let j = 1; j <= 8; j++) {
        px += (j % 2 ? 1 : -1) * (8 + 6 * Math.sin(i * 3 + j));
        py += 13;
        x.lineTo(px, py);
      }
      x.stroke();
    }
  } else if (kind === 'gust') {
    x.strokeStyle = '#fff';
    x.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      x.lineWidth = 4 - i * 0.5;
      x.beginPath();
      x.ellipse(64, 64, 18 + i * 9, 38 - i * 4, 0.4 + i * 0.16, 0.2, Math.PI * 1.55);
      x.stroke();
    }
  } else {
    // Earth: a cracked shock ring.
    x.strokeStyle = '#fff';
    for (let i = 0; i < 9; i++) {
      x.lineWidth = 3;
      x.beginPath();
      const a = i * 0.7;
      x.arc(64, 64, 36 + 6 * Math.sin(i * 3), a, a + 0.6);
      x.stroke();
    }
  }
  const t = new T.CanvasTexture(c);
  textures.set(kind, t);
  return t;
}

const materials = new Map();
function spriteMat(kind, color) {
  const key = kind + '|' + color;
  if (!materials.has(key)) {
    materials.set(
      key,
      new T.SpriteMaterial({
        map: texture(kind),
        color,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
  }
  return materials.get(key);
}

const LOOK = {
  inferno: { kind: 'flame', core: 0xffc247, tint: 0xff5a1e, size: [0.3, 0.47] },
  frost: { kind: 'mist', core: 0xd8f6ff, tint: 0x8fe4ff, size: [0.34, 0.34] },
  volt: { kind: 'arc', core: 0xc6f0ff, tint: 0x4fc3ff, size: [0.42, 0.5] },
  terra: { kind: 'earth', core: 0xd9e9a8, tint: 0x7fbf63, size: [0.34, 0.34] },
  zephyr: { kind: 'gust', core: 0xd6fff8, tint: 0x64e6d2, size: [0.46, 0.46] },
  umbra: { kind: 'flame', core: 0xe7b8ff, tint: 0x9a52ff, size: [0.3, 0.47] },
};

// 0 = full detail, 1 = fewer trails and cores, 2 = hand auras only, 3 = off.
let quality = 0;
export function setEffectQuality(q) {
  quality = q;
}

function sprite(kind, color, sx, sy) {
  const s = new T.Sprite(spriteMat(kind, color));
  s.center.set(0.5, 0.32);
  s.scale.set(sx, sy, 1);
  return s;
}

// Called once per fighter instance after the costume is batched.
export function attachAura(f) {
  const look = LOOK[f.element];
  if (!look) return;
  const { kind, tint, core, size } = look;
  const [sx, sy] = size;
  const hands = [];
  for (const wrist of f.fx) {
    const outer = sprite(kind, tint, sx, sy);
    wrist.add(outer);
    const inner = kind === 'flame' ? sprite(kind, core, sx * 0.56, sy * 0.58) : null;
    if (inner) wrist.add(inner);
    hands.push([outer, inner]);
  }
  const trail = Array.from({ length: 7 }, () => {
    const s = sprite(kind, tint, sx * 0.9, sy * 0.9);
    s.visible = false;
    f.root.add(s);
    return s;
  });
  const ringMat = new T.MeshBasicMaterial({
    color: tint,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const pulse = new T.Mesh(new T.RingGeometry(0.62, 1, 40), ringMat);
  pulse.rotation.x = -Math.PI / 2;
  pulse.position.y = 0.04;
  pulse.visible = false;
  f.root.add(pulse);
  const point = new T.Vector3();
  let life = 0;
  f.animateAura = (state, t, dt, limb, power) => {
    const on = quality < 3;
    // Punch trails: sample the striking wrist through the active frames.
    // Lower quality levels keep fewer trail sprites alive.
    const trailCount = quality <= 0 ? trail.length : quality === 1 ? 3 : 0;
    for (let i = trail.length - 1; i >= 0; i--) {
      const s = trail[i];
      if (i && i < trailCount) {
        s.position.copy(trail[i - 1].position);
        s.visible = trail[i - 1].visible;
      } else if (i === 0 && trailCount > 0) {
        s.visible = power > 0.34 && (limb === 1 || limb === 2) && !state.grabbed;
        if (s.visible) {
          s.position.copy(f.root.worldToLocal(f.fx[limb === 2 ? 1 : 0].getWorldPosition(point)));
        }
      } else {
        s.visible = false;
      }
      if (i) s.scale.setScalar(0.55 - i * 0.06);
    }
    for (let i = 0; i < hands.length; i++) {
      const [outer, inner] = hands[i];
      outer.visible = on;
      if (inner) inner.visible = on && quality <= 1;
      if (!on) continue;
      const flick = 1 + 0.08 * Math.sin(24 * t + i * 2.1);
      outer.scale.set(sx * flick, sy * (2 - flick), 1);
      outer.material.rotation = 0.4 * Math.sin(9 * t + i * 3);
      if (inner) inner.scale.set(sx * 0.56 * flick, sy * 0.58 * (2 - flick), 1);
    }
    const key = state.move?.key;
    const active = state.move?.phase === 'active';
    if (active && (key === 'ultimate' || (f.element === 'terra' && (key === 'heavy' || key === 'run2')))) {
      life = f.element === 'terra' ? 0.42 : 0.62;
    }
    life = Math.max(0, life - dt);
    pulse.visible = on && life > 0;
    if (pulse.visible) {
      pulse.scale.setScalar(f.element === 'terra' ? 5.4 - 9 * life : 4.5 - 6 * life);
      ringMat.opacity = Math.min(1, life * 1.6);
    }
  };
}
