import * as T from './vendor/three/three.module.js';

// Local displacements in millimetres on a 1.8 m reference figure.
// jaw width, chin drop, nasal projection/width, brow, eye spacing/lift,
// mouth width/lift, cheek height and age-related hollowing.
const portraits = {
  inferno: [10, 4, 2, 5, 6, 3, -2, 6, -2, 4, 2],
  frost: [-15, 6, 3, -3, 1, -1, 3, -3, 1, 8, 1],
  volt: [-3, -4, -4, 2, 5, 1, 0, 2, 3, 2, 0],
  terra: [14, 11, 5, 7, 7, -1, -3, 7, -4, 9, 5],
  zephyr: [5, -3, -3, 1, 1, 3, 3, 4, 3, 5, 0],
  umbra: [-5, 8, 6, -2, 5, -2, -2, -2, -1, 8, 4],
};
const cache = new Map();
const bell = (x, w) => Math.exp(-(x * x) / (w * w));
const smooth = T.MathUtils.smoothstep;

// Copy mutable attributes. UVs and weights stay on the source.
export function sculpt(source, id, female) {
  if (cache.has(id)) return cache.get(id);
  const g = new T.BufferGeometry();
  g.setIndex(source.index);
  for (const [key, a] of Object.entries(source.attributes))
    g.setAttribute(key, key === 'position' || key === 'normal' ? a.clone() : a);
  const p = g.attributes.position;
  const [jaw, chin, nose, bridge, brow, spacing, lift, mouth, smile, cheeks, age] = portraits[id];
  const unit = female ? 1.8 / 1.68 : 1;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * unit,
      y = p.getY(i) * unit,
      z = p.getZ(i) * unit;
    const a = Math.abs(x),
      side = Math.sign(x);
    if (y > 1.49) {
      const front = smooth(z, -0.015, 0.068),
        h = y + (female ? 0.015 : 0);
      const eye = bell(h - 1.65, 0.016) * bell(a - 0.033, 0.021);
      const ridge = bell(h - 1.671, 0.015) * bell(a - 0.031, 0.032);
      const lip = bell(h - 1.58, 0.018) * bell(a, 0.034);
      const tip = bell(h - 1.622, 0.025) * bell(a, 0.015);
      const cheek = bell(h - 1.62, 0.025) * bell(a - 0.053, 0.024);
      const lower = bell(h - 1.56, 0.047);
      const k = front * 0.001;
      x +=
        k *
        (jaw * lower * smooth(a, 0, 0.05) +
          spacing * eye +
          bridge * tip * smooth(a, 0, 0.012) +
          mouth * lip * smooth(a, 0, 0.024)) *
        side;
      y +=
        k *
        (lift * eye +
          (smile + (id === 'volt' && x > 0 ? 9 : 0)) * lip * smooth(a, 0, 0.022) -
          chin * lower +
          cheeks * cheek * 0.45 -
          brow * ridge * 0.4);
      z +=
        k *
        (nose * tip +
          brow * ridge +
          cheeks * cheek -
          age * (eye * 0.6 + bell(h - 1.59, 0.024) * bell(a - 0.047, 0.018)) +
          chin * lower * 0.4);
      const scale = 1 + 0.064 * smooth(y, 1.49, 1.56);
      x *= scale;
      z *= scale;
    }
    // Contract the old shirt beneath the new anatomical surface.
    if (id === 'terra' && y > 0.97 && y < 1.5) {
      const core = (1 - smooth(a, 0.15, 0.249)) * smooth(y, 0.97, 1.05) * (1 - smooth(y, 1.39, 1.5));
      z *= 1 - 0.37 * core;
      x *= 1 - 0.2 * core;
      const biceps = bell(y - 1.254, 0.113) * smooth(a, 0.18, 0.235);
      x += side * 0.017 * biceps;
      z += 0.019 * biceps;
    }
    p.setXYZ(i, x / unit, y / unit, z / unit);
  }
  g.computeVertexNormals();
  // Cull fully concealed triangles without dropping boundary vertices or weights.
  const hidden = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) * unit,
      x = Math.abs(p.getX(i) * unit);
    hidden[i] =
      (y > 1.065 && y < 1.343 && x < 0.14) ||
      (id !== 'terra' && y > 0.178 && y < 0.407 && x < 0.224) ||
      (id !== 'terra' && y < 0.087);
  }
  const kept = [],
    idx = source.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    if (hidden[idx[i]] && hidden[idx[i + 1]] && hidden[idx[i + 2]]) continue;
    kept.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  g.setIndex(kept);
  const lean = decimate(g, unit);
  cache.set(id, lean);
  return lean;
}

// Vertex-cluster decimation with a height-dependent cell size. It preserves
// skin weights, UVs and the face/hand density while cutting dense body
// triangles that sit under armour or at match distance.
function decimate(g, unit) {
  const p = g.attributes.position,
    n = p.count,
    idx = g.index.array;
  const cellSize = (y) => {
    const h = y * unit;
    return h > 1.47 ? 0.0026 : h > 1.25 ? 0.009 : h > 0.95 ? 0.013 : h > 0.42 ? 0.018 : 0.024;
  };
  const cells = new Map(),
    remap = new Int32Array(n),
    sums = [];
  for (let i = 0; i < n; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      c = cellSize(y);
    // Separate facial UV islands that meet at the same position.
    const uv = g.attributes.uv;
    const island = y * unit > 1.49 && uv ? Math.floor(uv.getX(i)*64) + '/' + Math.floor(uv.getY(i)*64) + ':' : '';
    const key = island + Math.round(x / c) + ',' + Math.round(y / c) + ',' + Math.round(z / c);
    let id = cells.get(key);
    if (id === undefined) {
      id = sums.length;
      cells.set(key, id);
      sums.push({ x, y, z, n: 1, rep: i });
    } else {
      const sum = sums[id];
      sum.x += x;
      sum.y += y;
      sum.z += z;
      sum.n++;
    }
    remap[i] = id;
  }
  const seen = new Set(),
    tris = [],
    used = new Map(),
    order = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = remap[idx[i]],
      b = remap[idx[i + 1]],
      c = remap[idx[i + 2]];
    if (a === b || b === c || a === c) continue;
    const lo = Math.min(a, b, c),
      hi = Math.max(a, b, c),
      mid = a + b + c - lo - hi,
      key = lo * 8000001 + mid * 4001 + hi;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const v of [a, b, c])
      if (!used.has(v)) {
        used.set(v, order.length);
        order.push(v);
      }
    tris.push(used.get(a), used.get(b), used.get(c));
  }
  const pos = new Float32Array(order.length * 3),
    uvSrc = g.attributes.uv,
    uv = uvSrc ? new Float32Array(order.length * 2) : null,
    skinIndex = new Uint16Array(order.length * 4),
    skinWeight = new Float32Array(order.length * 4);
  order.forEach((cell, i) => {
    const sum = sums[cell],
      rep = sum.rep;
    pos[i * 3] = sum.x / sum.n;
    pos[i * 3 + 1] = sum.y / sum.n;
    pos[i * 3 + 2] = sum.z / sum.n;
    if (uv) {
      uv[i * 2] = uvSrc.getX(rep);
      uv[i * 2 + 1] = uvSrc.getY(rep);
    }
    for (let k = 0; k < 4; k++) {
      skinIndex[i * 4 + k] = g.attributes.skinIndex.getComponent(rep, k);
      skinWeight[i * 4 + k] = g.attributes.skinWeight.getComponent(rep, k);
    }
  });
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  if (uv) out.setAttribute('uv', new T.BufferAttribute(uv, 2));
  out.setAttribute('skinIndex', new T.BufferAttribute(skinIndex, 4));
  out.setAttribute('skinWeight', new T.BufferAttribute(skinWeight, 4));
  out.setIndex(tris);
  out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

// Continuous pectoral, abdominal and oblique surface with spine skinning.
// Cross sections run from below the belt to the collar bones.
export function torso() {
  const g = new T.BufferGeometry(),
    pos = [],
    colors = [],
    index = [];
  const ring = 64;
  for (let j = 0; j <= 56; j++) {
    const y = (j / 56) * 0.49 - 0.246;
    const chest = bell(y - 0.108, 0.128);
    const width = 0.158 + 0.068 * chest + 0.024 * bell(y + 0.244, 0.059) - 0.093 * smooth(y, 0.16, 0.244);
    for (let i = 0; i < ring; i++) {
      const angle = (i / ring) * Math.PI * 2,
        x = width * Math.sin(angle),
        a = Math.abs(x),
        f = Math.cos(angle);
      const pec =
        bell(Math.max(0, Math.abs(y - 0.078) - 0.034), 0.046) *
        bell(Math.max(0, Math.abs(a - 0.095) - 0.052), 0.042);
      const abs = [-0.055, -0.126, -0.197].reduce(
        (n, h) => n + bell(y - h, 0.034) * bell(a - 0.047, 0.041),
        0,
      );
      const flank = bell(a - 0.117 + 0.15 * (y + 0.1), 0.023) * bell(y + 0.092, 0.119);
      const crease = bell(x, 0.009) * bell(y, 0.21);
      const relief = 0.049 * pec + 0.029 * abs + 0.015 * flank - 0.008 * crease;
      const depth = 0.125 + 0.029 * chest - 0.061 * smooth(y, 0.156, 0.244);
      pos.push(x, y, f * depth + Math.max(0, f) * relief);
      const tone = 0.86 + 0.15 * pec + 0.14 * abs - 0.17 * crease + 0.015 * Math.sin(i * 83 + j * 11);
      colors.push(0.36 * tone, 0.131 * tone, 0.061 * tone);
      if (j) {
        const n = j * ring + i,
          r = j * ring + ((i + 1) % ring);
        index.push(n - ring, r - ring, r, n - ring, r, n);
      }
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Hair is a fitted scalp cap plus tapered strand geometry, baked into the
// head's batch. Shape, part, length and wind follow each fighter's blueprint.
const HAIR = {
  inferno: { rx: 0.108, ry: 0.084, rz: 0.12, front: 0.98, back: 2.02, amp: 0.007, freq: [9, 11] },
  frost: { rx: 0.108, ry: 0.079, rz: 0.117, front: 1.06, back: 2.12, amp: 0.003, freq: [4, 5] },
  volt: { rx: 0.106, ry: 0.082, rz: 0.116, front: 0.94, back: 2.0, amp: 0.014, freq: [13, 6] },
  terra: { rx: 0.106, ry: 0.075, rz: 0.113, front: 1.14, back: 2.16, amp: 0.004, freq: [6, 7] },
  zephyr: { rx: 0.107, ry: 0.08, rz: 0.117, front: 1.04, back: 2.12, amp: 0.003, freq: [4, 5] },
  umbra: { rx: 0.104, ry: 0.073, rz: 0.111, front: 1.15, back: 2.02, amp: 0.003, freq: [5, 6] },
};

export function hairMesh(id, color) {
  const pos = [],
    colors = [],
    indices = [];
  const base = new T.Color(color);
  const cfg = HAIR[id] || HAIR.frost;
  const cy = 0.212,
    cz = -0.004;
  const cap = (x, y, z, l) => {
    const i = pos.length / 3;
    pos.push(x, y, z);
    colors.push(base.r * l, base.g * l, base.b * l);
    return i;
  };
  // 1. Fitted scalp cap. The polar limit is shorter at the front so the cap
  // stops on the forehead at a clean hairline.
  const NA = 22,
    NP = 7;
  for (let i = 0; i <= NA; i++) {
    const a = (i / NA) * Math.PI * 2 - Math.PI;
    const front = (1 - Math.cos(a)) / 2;
    const maxP = cfg.back + (cfg.front - cfg.back) * Math.pow(front, 1.6);
    for (let j = 0; j <= NP; j++) {
      const p = (j / NP) * maxP;
      const sp = Math.sin(p),
        cp = Math.cos(p);
      const bump = 1 + cfg.amp * Math.sin(a * cfg.freq[0] + p * 7) * Math.cos(p * cfg.freq[1] + a * 3);
      const x = cfg.rx * sp * Math.sin(a) * bump,
        y = cfg.ry * cp * bump,
        z = -cfg.rz * sp * Math.cos(a) * bump;
      cap(x, cy + y, cz + z, 0.7 + 0.32 * cp + 0.06 * Math.sin(a * 5 + j));
      if (i && j) {
        const n = i * (NP + 1) + j,
          m = n - (NP + 1);
        indices.push(m - 1, m, n, m - 1, n, n - 1);
      }
    }
  }
  function addStrand(points, radius, sides = 4, steps = 10, light = 1, taper = 3) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const frames = path.computeFrenetFrames(steps, false);
    const start = pos.length / 3;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        p = path.getPointAt(t);
      const r = radius * (1 - 0.97 * Math.pow(t, taper));
      for (let l = 0; l < sides; l++) {
        const theta = (l * 2 * Math.PI) / sides;
        const v = p
          .clone()
          .addScaledVector(frames.normals[j], r * Math.sin(theta))
          .addScaledVector(frames.binormals[j], r * Math.cos(theta));
        pos.push(v.x, v.y, v.z);
        const k = light * (0.82 + 0.2 * Math.cos(theta));
        colors.push(base.r * k, base.g * k, base.b * k);
        if (j) {
          const n = start + j * sides + l,
            m = start + j * sides + ((l + 1) % sides);
          indices.push(n - sides, m - sides, m, n - sides, m, n);
        }
      }
    }
  }
  // Point on the cap for a given azimuth and polar angle.
  function onCap(a, p) {
    const sp = Math.sin(p);
    return new T.Vector3(cfg.rx * sp * Math.sin(a), cy + cfg.ry * Math.cos(p), cz - cfg.rz * sp * Math.cos(a));
  }
  if (id === 'inferno') {
    // Short, very tight brown curls: short looping clumps over the cap.
    const count = 96;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996,
        p = Math.sqrt((i + 0.5) / count) * 1.16;
      const b = onCap(a, p);
      const n = b.clone().sub(new T.Vector3(0, cy, cz)).normalize();
      const side = new T.Vector3(-Math.sin(a), 0, Math.cos(a));
      const up = new T.Vector3(0, 1, 0);
      const pts = [];
      for (let k = 0; k < 5; k++) {
        const t = k / 4;
        pts.push(
          b.clone()
            .addScaledVector(n, 0.012 * t + 0.004)
            .addScaledVector(side, 0.013 * Math.sin(t * 5.6 + i * 1.7))
            .addScaledVector(up, 0.008 * Math.sin(t * 4.2 + i)),
        );
      }
      addStrand(pts, 0.0078 * (0.85 + 0.3 * Math.sin(i * 3.1) ** 2), 3, 4, 1.22 * (0.9 + 0.25 * Math.cos(p)), 2.2);
    }
  } else if (id === 'volt') {
    // Short spiky black hair: tapered spikes leaning forward and out.
    const count = 108;
    for (let i = 0; i < count; i++) {
      const a = ((i * 2.39996) % (Math.PI * 2)) - Math.PI,
        p = 0.46 + 0.68 * ((i * 0.618) % 1);
      const b = onCap(a, p);
      const n = b.clone().sub(new T.Vector3(0, cy, cz)).normalize();
      const len = 0.03 + 0.024 * Math.sin(i * 1.93) ** 2;
      const up = new T.Vector3(0, 0.025, 0);
      const forward = new T.Vector3(0, 0, b.z > 0 ? 0.03 : 0.012);
      addStrand(
        [b.clone(), b.clone().addScaledVector(n, len * 0.55).add(up.clone().multiplyScalar(0.4)).add(forward.clone().multiplyScalar(0.4)), b.clone().addScaledVector(n, len).add(up).add(forward)],
        0.0115,
        3,
        3,
        1.05 + 0.2 * Math.cos(p),
        1.6,
      );
    }
  } else if (id === 'terra') {
    // Thick green dreadlocks tied back from the crown, framing the face.
    for (let i = 0; i < 34; i++) {
      const side = i % 2 ? 1 : -1,
        u = (i / 2 + 0.5) / 17;
      const a = side * (1.05 + u * 1.72),
        len = 0.17 + 0.05 * Math.sin(i * 2.7);
      const front = Math.max(0, -Math.cos(a));
      const p0 = onCap(a, 0.36);
      const p1 = onCap(a, 0.95);
      const p2 = new T.Vector3(side * (0.102 + 0.045 * front + 0.012 * u), 0.12, cz - Math.cos(a) * (0.114 + 0.008 * front));
      const p3 = new T.Vector3(p2.x * 1.1 + 0.014 * Math.sin(i), -0.06, p2.z + 0.008);
      const p4 = new T.Vector3(p2.x * 1.16 + 0.022 * Math.sin(i * 1.7), -len, p2.z + 0.012 + 0.01 * Math.sin(i));
      addStrand([p0, p1, p2, p3, p4], 0.0118 * (0.9 + 0.2 * Math.abs(Math.sin(i * 1.3))), 5, 6, 1.28 + 0.1 * Math.cos(i), 6);
    }
  } else if (id === 'umbra') {
    // Dark bangs under the hood; the hood hides the rest.
    for (let i = 0; i < 28; i++) {
      const a = Math.PI + ((i + 0.5) / 28 - 0.5) * 3.0;
      const b = onCap(a, 0.86);
      const f = Math.cos(i * 2.1);
      addStrand(
        [b, new T.Vector3(b.x * 1.02, 0.222, Math.max(b.z, 0.07)), new T.Vector3(b.x * 0.98 + 0.01 * f, 0.175 + 0.03 * Math.abs(Math.sin(i)), 0.083 + 0.012 * f)],
        0.008,
        3,
        4,
        1.0,
        1.8,
      );
    }
  } else {
    // Frost and Zephyr: very long straight silver-white hair, parted near
    // the centre, falling around the face and streaming with the wind.
    const wind = id === 'zephyr',
      count = wind ? 55 : 46;
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count,
        a = (u - 0.5) * 4.95,
        sx = Math.sin(a),
        cz2 = -Math.cos(a),
        b = Math.cos(i * 23.67),
        noise = Math.sin(i * 17.17);
      const front = Math.max(0, cz2);
      const lax = 0.108 + 0.05 * front;
      const len = (wind ? 0.36 : 0.31) + (wind ? 0.1 : 0.06) * b;
      const drift = wind ? (front > 0.55 ? -0.035 : -0.13 - 0.09 * b) : -0.03 - 0.025 * b;
      const p0 = new T.Vector3(sx * 0.012, 0.283, cz2 * 0.016 - 0.004);
      const p1 = new T.Vector3(sx * 0.085, 0.258, cz2 * 0.09);
      const p2 = new T.Vector3(sx * 0.108, 0.185, cz2 * 0.113);
      const p3 = new T.Vector3(sx * lax, 0.055, cz2 * (front > 0 ? 0.088 : 0.116));
      const px = sx * (lax + 0.012) + drift * 0.35,
        pz = cz2 * 0.105 - 0.022;
      const p4 = new T.Vector3(px, -len * 0.55, pz);
      const p5 = new T.Vector3(
        sx * (lax + 0.028) + drift + (wind ? 0.03 * noise : 0),
        -len - (wind ? 0.2 : 0.09),
        pz - 0.03 + (wind ? 0.035 * Math.sin(i * 1.4) : 0.012 * b),
      );
      addStrand([p0, p1, p2, p3, p4, p5], (wind ? 0.0056 : 0.006) * (0.9 + 0.2 * Math.abs(noise)), 3, 8, 1.06 + 0.16 * b, 3.4);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
