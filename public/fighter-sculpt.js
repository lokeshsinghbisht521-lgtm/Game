import * as T from './vendor/three/three.module.js';

// Local displacements in millimetres on a 1.8 m reference figure.
// jaw width, chin drop, nasal projection/width, brow, eye spacing/lift,
// mouth width/lift, cheek height and age-related hollowing.
const portraits = {
  inferno: [10, 4, 2, 5, 6, 3, -2, 6, -2, 4, 2],
  frost: [-8, 9, 7, -3, 2, -2, 4, -3, 1, 6, 1],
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
          smile * lip * smooth(a, 0, 0.022) -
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
      (y > 0.178 && y < 0.407 && x < 0.224) ||
      (id !== 'terra' && y < 0.087);
  }
  const kept = [],
    idx = source.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    if (hidden[idx[i]] && hidden[idx[i + 1]] && hidden[idx[i + 2]]) continue;
    kept.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  g.setIndex(kept);
  cache.set(id, g);
  return g;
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

// Tapered bundles with varied strand widths and highlights. Each bundle
// is baked into the head's batch, never a separate per-strand draw.
export function hairMesh(id, color) {
  const pos = [],
    colors = [],
    indices = [];
  const frost = id === 'frost',
    wind = id === 'zephyr',
    earth = id === 'terra',
    hood = id === 'umbra',
    short = id === 'inferno' || id === 'volt';
  const base = new T.Color(color);
  const count = short ? 108 : earth ? 32 : hood ? 48 : 112;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count,
      a = (u - 0.5) * (hood ? 5.06 : 4.78),
      s = Math.sin(a),
      c = -Math.cos(a);
    const noise = Math.sin(i * 17.17),
      b = Math.cos(i * 23.67);
    const radius = short ? Math.sqrt(u) * 0.096 : 0;
    const x = short ? radius * Math.sin(2.4 * i) : s * 0.107,
      z = short ? radius * Math.cos(2.4 * i) : c * 0.115;
    const curl = id === 'inferno';
    const len = earth
      ? 0.29 + 0.091 * b
      : wind
        ? 0.31 + 0.125 * b
        : hood
          ? 0.094 + 0.055 * b
          : 0.221 + 0.069 * b;
    const points = short
      ? [
          [x, 0.231 - u * 0.045, z],
          [x - 0.013, 0.263 - u * 0.048, z + 0.013],
          [x + 0.004, 0.276 - u * 0.046 + noise * 0.009, z + 0.026],
          [x + 0.022, 0.265 - u * 0.04, z + 0.037],
        ]
      : [
          [s * (frost ? 0.006 : 0.035), 0.269 + 0.008 * b, c * 0.061],
          [x * 0.82, 0.235 + noise * 0.011, z * 0.83],
          [x * 1.06, 0.134, z * 1.14],
          [x * 1.18 + 0.009 * b, 0.032, z * 1.24 - 0.012],
          [x * (wind ? 1.82 : 1.28) + 0.02 * noise, -len * 0.54, z * 1.39 - 0.045],
          [x * (wind ? 2.95 : earth ? 2.32 : 1.65) + 0.035 * b, -len, z * 1.5 - 0.097],
        ];
    if (id === 'volt') {
      points.splice(
        0,
        4,
        [x, 0.229 - u * 0.027 + noise * 0.004, z * 0.82],
        [x + 0.008, 0.25 - u * 0.033, z + 0.009],
        [x - 0.021, 0.262 - u * 0.032, z + 0.004],
        [x - 0.028, 0.249 - u * 0.037 + 0.009 * b, z - 0.027],
      );
    }
    if (!short && !hood && i % 4 === 0) {
      const side = i % 8 === 0 ? 1 : -1;
      const start = (i / count) * 0.08;
      points.splice(
        0,
        points.length,
        [side * 0.006, 0.269, 0.062 - start],
        [side * 0.043, 0.252 + 0.017 * b, 0.099 - start * 0.5],
        [side * 0.094, 0.212 + 0.012 * noise, 0.106 - start * 0.65],
        [side * 0.11, 0.131, 0.105 - start],
        [side * (0.117 + 0.024 * b), -0.021, 0.11 - start],
        [side * (wind ? 0.242 : 0.168), -len, 0.078 - start],
      );
    }
    if (wind)
      for (let j = 0; j < points.length; j++) {
        const t = j / (points.length - 1);
        // Let the trailing locks stream left while framing the right eye.
        const drift = points[j][0] > 0 && points[j][2] > 0 ? 0.037 : 0.162 + 0.062 * b;
        points[j][0] -= t * t * drift;
        points[j][1] += 0.053 * Math.sin(t * 6 + noise) * t;
      }
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const steps = short ? 8 : 13,
      sides = earth ? 7 : 4;
    const frames = path.computeFrenetFrames(steps, false);
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        p = path.getPointAt(t);
      if (curl) {
        p.x += 0.009 * Math.sin(t * 10 + i);
        p.z += 0.01 * Math.cos(t * 10 + i);
      } else if (!short) p.x += 0.012 * Math.sin(t * 9 + b) * t;
      const r =
        (earth ? 0.013 : short ? 0.0045 : 0.0049) * (1 + 0.22 * noise) * (1 - 0.97 * t ** (earth ? 10 : 3));
      const start = pos.length / 3;
      for (let l = 0; l < sides; l++) {
        const theta = (l * 2 * Math.PI) / sides + (earth ? j * 0.47 : 0);
        const v = p
          .clone()
          .addScaledVector(frames.normals[j], r * Math.sin(theta))
          .addScaledVector(frames.binormals[j], r * Math.cos(theta));
        pos.push(...v.toArray());
        const light = (0.79 + 0.31 * b + 0.16 * Math.cos(theta)) * (earth ? 1.65 : curl ? 3 : 1);
        colors.push(base.r * light, base.g * light, base.b * light);
        if (j) {
          const n = start + l,
            m = start + ((l + 1) % sides);
          indices.push(n - sides, m - sides, m, n - sides, m, n);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
