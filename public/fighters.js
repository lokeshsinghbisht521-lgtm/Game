/* ELEMENTAL CLASH — six fighters built from the supplied roster reference.
 *
 * The reference lineup is the visual brief: Inferno (bare-headed brawler, red/black
 * plate, flame fists), Frost (long silver hair, layered ice plate), Volt (white and
 * navy combat suit, gold trim, lightning), Terra (bare-chested, green dreadlocks,
 * stone/gold armour), Zephyr (long white hair, flowing teal dress) and Umbra
 * (hooded, corset, long cape, violet flame).
 *
 * These are original low-poly models built in code, not the original meshes. All
 * six share one humanoid rig so animation and physics stay consistent. Geometry is
 * cached and shared; materials belong to one fighter instance.
 */
import * as THREE from './vendor/three/three.module.js';

export const FIGHTER_SCALE = 1.72;
export const FIGHTER_HEIGHT = 2.4 * FIGHTER_SCALE;

const cache = new Map();
const geo = (key, make) => {
  let g = cache.get(key);
  if (!g) { g = make(); cache.set(key, g); }
  return g;
};
const boxGeo = (w, h, d) => geo(`box:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
const sphGeo = (r, s = 12) => geo(`sph:${r}:${s}`, () => new THREE.SphereGeometry(r, s, Math.max(6, Math.round(s * 0.72))));
const cylGeo = (rt, rb, h, s = 10) => geo(`cyl:${rt}:${rb}:${h}:${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const coneGeo = (r, h, s = 10) => geo(`cone:${r}:${h}:${s}`, () => new THREE.ConeGeometry(r, h, s));
const torGeo = (r, t, s = 24) => geo(`tor:${r}:${t}:${s}`, () => new THREE.TorusGeometry(r, t, 6, s));
const octGeo = (r) => geo(`oct:${r}`, () => new THREE.OctahedronGeometry(r, 0));
const dodGeo = (r) => geo(`dod:${r}`, () => new THREE.DodecahedronGeometry(r, 0));

function tubeGeo(points, radius, segs = 20, radial = 5) {
  const key = `tube:${points.length}:${radius}:${points.map((p) => p.join(',')).join('|')}`;
  return geo(key, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segs, radius, radial, false));
}

const PALETTES = {
  inferno: {
    armor: 0x2a1417, plate: 0x9e2b1e, trim: 0xe8bb63, cloth: 0x3c1214, cloth2: 0x140c0c,
    glow: 0xff5a1e, eye: 0x3a2419, skin: 0x8a5b3c, hair: 0x150f0d, leather: 0x4a2c1d, metal: 0x9a5f31,
  },
  frost: {
    armor: 0x54748c, plate: 0xc6dae7, trim: 0xecf9ff, cloth: 0x2c5571, cloth2: 0x183141,
    glow: 0x7fe9ff, eye: 0x5cc7e8, skin: 0xe8cdbd, hair: 0xdfeaf2, leather: 0x35506a, metal: 0xd7e7f2,
  },
  volt: {
    armor: 0x22385e, plate: 0xeef2f6, trim: 0xf1c74f, cloth: 0x2b4f8f, cloth2: 0x17243f,
    glow: 0xd6ff4a, eye: 0x3f2a1c, skin: 0xc68d63, hair: 0x3a2418, leather: 0x5a3c26, metal: 0xe8c76e,
  },
  terra: {
    armor: 0x3b5328, plate: 0x6f8c3d, trim: 0xd0ab54, cloth: 0x3c6630, cloth2: 0x22391b,
    glow: 0x8bff9a, eye: 0x3d5b2a, skin: 0xa9714a, hair: 0x2f6b3c, leather: 0x5c4227, metal: 0xa8833f,
  },
  zephyr: {
    armor: 0x86b2af, plate: 0xd8efec, trim: 0xf2fffd, cloth: 0x3fa6a0, cloth2: 0x24706e,
    glow: 0x7fffe2, eye: 0x3f9a94, skin: 0xefd6c8, hair: 0xeef4f6, leather: 0x3d6a68, metal: 0xcce9e5,
  },
  umbra: {
    armor: 0x16111d, plate: 0x2e2438, trim: 0x9a75d8, cloth: 0x231a2e, cloth2: 0x0d0912,
    glow: 0xa96bff, eye: 0xb78cff, skin: 0xd7bcb1, hair: 0x1b1420, leather: 0x2a2030, metal: 0x57406e,
  },
};

const BODY = {
  inferno: { shoulder: 0.345, hip: 0.16, chest: 1.08, limb: 1.14, height: 1.02, width: 1.03, female: false },
  frost: { shoulder: 0.32, hip: 0.15, chest: 0.98, limb: 0.94, height: 1.02, width: 0.97, female: false },
  volt: { shoulder: 0.33, hip: 0.155, chest: 1.02, limb: 1.0, height: 1.0, width: 1.0, female: false },
  terra: { shoulder: 0.37, hip: 0.17, chest: 1.14, limb: 1.22, height: 1.04, width: 1.05, female: false },
  zephyr: { shoulder: 0.285, hip: 0.165, chest: 0.9, limb: 0.82, height: 0.99, width: 0.94, female: true },
  umbra: { shoulder: 0.295, hip: 0.16, chest: 0.94, limb: 0.86, height: 1.0, width: 0.95, female: true },
};

const GLOW = {
  inferno: 0xff5a1e, frost: 0x7fe9ff, volt: 0xd6ff4a,
  terra: 0x8bff9a, zephyr: 0x7fffe2, umbra: 0xa96bff,
};

function makeMaterials(palette) {
  const std = (color, roughness, metalness, emissive = 0x000000, emissiveIntensity = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity, envMapIntensity: 1.15 });
  const side = (color, roughness, metalness) => {
    const m = std(color, roughness, metalness);
    m.side = THREE.DoubleSide;
    return m;
  };
  return {
    skin: std(palette.skin, 0.78, 0.02),
    skinShade: std(new THREE.Color(palette.skin).multiplyScalar(0.82), 0.84, 0.02),
    hair: std(palette.hair, 0.72, 0.04),
    armor: std(palette.armor, 0.45, 0.68),
    plate: std(palette.plate, 0.58, 0.3),
    trim: std(palette.trim, 0.3, 0.85),
    cloth: std(palette.cloth, 0.94, 0.02),
    cloth2: std(palette.cloth2, 0.96, 0.02),
    leather: std(palette.leather, 0.9, 0.04),
    metal: std(palette.metal, 0.35, 0.88),
    glow: std(palette.glow, 0.25, 0.08, palette.glow, 1.7),
    eye: new THREE.MeshBasicMaterial({ color: 0xf6f1ea }),
    iris: new THREE.MeshBasicMaterial({ color: palette.eye }),
    dark: new THREE.MeshStandardMaterial({ color: 0x07080c, roughness: 0.6, metalness: 0.2 }),
    lip: new THREE.MeshStandardMaterial({ color: 0x6a3f3b, roughness: 0.9 }),
    brow: std(new THREE.Color(palette.hair).multiplyScalar(0.5).getHex(), 0.9, 0.0),
    plateSide: side(palette.plate, 0.58, 0.3),
    armorSide: side(palette.armor, 0.45, 0.68),
    metalSide: side(palette.metal, 0.35, 0.88),
    leatherSide: side(palette.leather, 0.9, 0.04),
    clothSide: new THREE.MeshStandardMaterial({ color: palette.cloth, roughness: 0.94, side: THREE.DoubleSide }),
    cloth2Side: new THREE.MeshStandardMaterial({ color: palette.cloth2, roughness: 0.96, side: THREE.DoubleSide }),
    trimSide: new THREE.MeshStandardMaterial({ color: palette.trim, roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide }),
  };
}

function mesh(parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  m.rotation.set(...rotation);
  m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function pauldron(parent, side, mats, options = {}) {
  const group = new THREE.Group();
  group.position.set(side * 0.29, 0.375, 0);
  group.rotation.z = side * -0.22;
  parent.add(group);
  const big = options.big ? 1.2 : 1;
  mesh(group, sphGeo(0.105, 20), mats.armor, [0, 0.005, 0], [0, 0, 0], [1.12 * big, 0.86 * big, 1.08 * big]);
  mesh(group, sphGeo(0.1, 20), mats.plate, [side * 0.008, 0.03, 0], [0, 0, side * -0.08], [1.08 * big, 0.7 * big, 1.02 * big]);
  mesh(group, torGeo(0.088 * big, 0.011, 24), mats.trim, [0, -0.038, 0], [Math.PI / 2, 0, 0], [1.08, 1, 1.02]);
  if (options.spike) mesh(group, coneGeo(0.038, 0.17, 8), mats.trim, [side * 0.13, 0.09, -0.015], [0, 0, side * -0.95]);
  return group;
}

function addCape(parent, material, width, length, tattered = false) {
  const shape = new THREE.Shape();
  shape.moveTo(-width, 0);
  shape.lineTo(width, 0);
  if (tattered) {
    shape.lineTo(width * 1.1, -length * 0.55);
    shape.lineTo(width * 0.85, -length * 0.88);
    shape.lineTo(width * 0.5, -length * 0.7);
    shape.lineTo(width * 0.2, -length);
    shape.lineTo(-width * 0.12, -length * 0.82);
    shape.lineTo(-width * 0.5, -length);
    shape.lineTo(-width * 0.8, -length * 0.7);
    shape.lineTo(-width * 1.02, -length * 0.9);
  } else {
    shape.lineTo(width * 0.95, -length * 0.62);
    shape.lineTo(width * 0.5, -length);
    shape.lineTo(0, -length * 0.9);
    shape.lineTo(-width * 0.5, -length);
    shape.lineTo(-width * 0.95, -length * 0.62);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false });
  const cape = new THREE.Group();
  cape.position.set(0, 0.52, -0.18);
  parent.add(cape);
  mesh(cape, g, material, [0, 0, 0], [0.06, 0, 0]);
  return cape;
}

function coatTail(parent, side, mats, length = 0.85) {
  const g = new THREE.Group();
  g.position.set(side * 0.16, 0.02, -0.06);
  parent.add(g);
  const shape = new THREE.Shape();
  shape.moveTo(-0.12, 0);
  shape.lineTo(0.12, 0);
  shape.lineTo(0.16, -length * 0.55);
  shape.lineTo(0.06, -length);
  shape.lineTo(-0.04, -length * 0.86);
  shape.lineTo(-0.14, -length * 0.55);
  shape.closePath();
  mesh(g, new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }), mats.clothSide, [0, 0, 0]);
  return g;
}

/* --- heads and hair ---------------------------------------------------- */

function addFace(head, mats, key) {
  const female = BODY[key].female;
  const scale = female ? 1.05 : 1;
  const browTilt = female ? 0.3 : 0.22;
  for (const side of [-1, 1]) {
    // Socket, eyeball, iris and pupil.
    mesh(head, sphGeo(0.045 * scale, 14), mats.skinShade, [side * 0.053, 0.008, 0.112], [0, 0, 0], [1.12, 0.86, 0.4]);
    mesh(head, sphGeo(0.033 * scale, 18), mats.eye, [side * 0.053, 0.008, 0.128], [0, 0, 0], [1.0, 0.85, 0.5]);
    mesh(head, sphGeo(0.019 * scale, 14), mats.iris, [side * 0.053, 0.008, 0.141], [0, 0, 0], [1, 1, 0.45]);
    mesh(head, sphGeo(0.0105 * scale, 10), mats.dark, [side * 0.053, 0.008, 0.149]);
    // Upper lid gives the eye a real shape.
    mesh(head, sphGeo(0.036 * scale, 14), mats.skin, [side * 0.053, 0.025, 0.121], [0.14, 0, 0], [1.02, 0.4, 0.58]);
    // Brow, angled down toward the nose.
    mesh(head, sphGeo(0.026 * scale, 10), mats.brow, [side * 0.055, 0.052, 0.13], [0, 0, side * browTilt], [1.75, 0.26, 0.5]);
    mesh(head, sphGeo(0.05, 12), mats.skin, [side * 0.056, 0.07, 0.1], [0, 0, side * browTilt], [1.12, 0.26, 0.4]);
  }
  // Nose bridge, tip and nostrils.
  mesh(head, cylGeo(0.009, 0.021, 0.08, 10), mats.skin, [0, 0.012, 0.132], [-0.18, 0, 0], [1, 1, 0.85]);
  mesh(head, sphGeo(0.023, 14), mats.skin, [0, -0.036, 0.141], [0, 0, 0], [1.16, 0.82, 0.95]);
  for (const side of [-1, 1]) {
    mesh(head, sphGeo(0.009, 8), mats.skinShade, [side * 0.02, -0.042, 0.137], [0, 0, 0], [1, 0.7, 0.7]);
    mesh(head, sphGeo(0.01, 8), mats.skin, [side * 0.019, -0.032, 0.139], [0, 0, 0], [1, 0.6, 0.75]);
  }
  // Mouth: philtrum, lips and a dark line so it reads from far away.
  mesh(head, sphGeo(0.015, 8), mats.skinShade, [0, -0.056, 0.137], [0, 0, 0], [1.1, 0.5, 0.5]);
  mesh(head, sphGeo(0.022, 12), mats.lip, [0, -0.076, 0.134], [0.1, 0, 0], [1.65, 0.24, 0.4]);
  mesh(head, sphGeo(0.023, 12), mats.lip, [0, -0.092, 0.131], [-0.1, 0, 0], [1.45, 0.28, 0.42]);
  mesh(head, sphGeo(0.026, 10), mats.dark, [0, -0.085, 0.132], [0, 0, 0], [1.5, 0.055, 0.2]);
  for (const side of [-1, 1]) mesh(head, sphGeo(0.011, 8), mats.skinShade, [side * 0.045, -0.083, 0.126], [0, 0, 0], [1, 0.7, 0.5]);
  // Jaw line and chin.
  mesh(head, sphGeo(0.085, 14), mats.skinShade, [0, -0.078, 0.05], [0, 0, 0], [0.96, 0.52, 0.82]);
  mesh(head, sphGeo(0.045, 12), mats.skin, [0, -0.116, 0.07], [0, 0, 0], [1.2, 0.7, 0.8]);
  if (key === 'inferno') {
    for (let i = 0; i < 7; i++) {
      const a = -1.05 + i * 0.35;
      mesh(head, sphGeo(0.028, 8), mats.hair, [Math.sin(a) * 0.095, -0.104 - Math.cos(a) * 0.028, 0.055 + Math.cos(a) * 0.07], [0, 0, 0], [1.05, 0.9, 0.85]);
    }
    mesh(head, sphGeo(0.026, 8), mats.hair, [0, -0.061, 0.128], [0, 0, 0], [1.45, 0.4, 0.5]);
  }
  if (key === 'terra') {
    for (const side of [-1, 1]) mesh(head, sphGeo(0.024, 8), mats.hair, [side * 0.06, -0.098, 0.096], [0, 0, 0], [1, 0.9, 0.7]);
    mesh(head, sphGeo(0.028, 8), mats.hair, [0, -0.062, 0.131], [0, 0, 0], [1.25, 0.32, 0.45]);
  }
}

function addHair(head, mats, key) {
  const hair = new THREE.Group();
  head.add(hair);
  if (key === 'inferno') {
    // Short, tight curls.
    mesh(hair, sphGeo(0.16, 14), mats.hair, [0, 0.118, -0.062], [0, 0, 0], [1.02, 0.66, 0.9]);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.1, r = 0.055;
      mesh(hair, sphGeo(r, 8), mats.hair,
        [Math.cos(a) * 0.11, 0.162 + (i % 3) * 0.018, -0.055 + Math.sin(a) * 0.09],
        [0, 0, 0], [1, 0.9, 1]);
    }
    for (const side of [-1, 1]) mesh(hair, boxGeo(0.035, 0.1, 0.05), mats.hair, [side * 0.14, 0.05, 0.05], [0, 0, side * 0.1]);
  } else if (key === 'frost') {
    // Long straight silver hair, centre part, kept behind the face.
    mesh(hair, sphGeo(0.17, 12), mats.hair, [0, 0.08, -0.085], [0, 0, 0], [1.02, 0.74, 0.86]);
    mesh(hair, sphGeo(0.15, 10), mats.hair, [0, -0.12, -0.11], [0, 0, 0], [1.0, 1.1, 0.7]);
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const k = i % 3;
      mesh(hair, coneGeo(0.055, 0.62 + k * 0.1, 6), mats.hair,
        [side * (0.1 + k * 0.035), -0.22 - k * 0.05, -0.1 + k * 0.04],
        [0.14, 0, side * (0.08 + k * 0.06)]);
    }
    mesh(hair, coneGeo(0.055, 0.34, 5), mats.hair, [-0.09, 0.07, 0.085], [0.2, 0, -0.5]);
    // Silver hair that falls forward over the shoulders, visible from the front.
    for (const side of [-1, 1]) {
      mesh(hair, cylGeo(0.045, 0.02, 0.62, 6), mats.hair, [side * 0.14, -0.24, 0.045], [0.05, 0, side * 0.1]);
      mesh(hair, coneGeo(0.04, 0.22, 5), mats.hair, [side * 0.15, -0.54, 0.05], [Math.PI, 0, side * 0.08]);
    }
    mesh(hair, torGeo(0.05, 0.01, 12), mats.metal, [0.12, 0.0, 0.06], [0, 0.3, 0]);
  } else if (key === 'volt') {
    mesh(hair, sphGeo(0.163, 14), mats.hair, [0, 0.108, -0.058], [0, 0, 0], [1.03, 0.7, 0.92]);
    for (let i = 0; i < 5; i++) {
      const a = -0.55 + i * 0.27;
      mesh(hair, coneGeo(0.055, 0.2 + (i % 2) * 0.07, 5), mats.hair,
        [Math.sin(a) * 0.11, 0.15, 0.08 + Math.cos(a) * 0.03], [0.9, 0, Math.sin(a) * 0.8]);
    }
    mesh(hair, coneGeo(0.055, 0.2, 5), mats.hair, [0.13, 0.1, -0.06], [0.2, 0, 0.7]);
  } else if (key === 'terra') {
    // Long green dreadlocks with gold beads.
    mesh(hair, sphGeo(0.152, 14), mats.hair, [0, 0.112, -0.062], [0, 0, 0], [1.02, 0.66, 0.9]);
    for (let i = 0; i < 11; i++) {
      const side = i < 6 ? -1 : 1;
      const k = i % 6;
      const x = side * (0.115 + k * 0.016);
      const z = -0.08 + (k - 2.5) * 0.042;
      mesh(hair, cylGeo(0.03, 0.018, 0.52 + k * 0.06, 7), mats.hair,
        [x, -0.15 - k * 0.035, z], [0.08, 0, side * (0.12 + k * 0.03)]);
      mesh(hair, sphGeo(0.032, 8), mats.hair, [x, -0.02 - k * 0.01, z], [0, 0, 0], [1, 1.15, 1]);
      if (k === 2) mesh(hair, torGeo(0.032, 0.009, 10), mats.trim, [x, -0.3, z], [Math.PI / 2, 0, 0]);
    }
    mesh(hair, torGeo(0.148, 0.012), mats.trim, [0, 0.118, 0.005], [Math.PI / 2.2, 0, 0]);
  } else if (key === 'zephyr') {
    // Long, flowing white hair with a side sweep.
    mesh(hair, sphGeo(0.168, 12), mats.hair, [0, 0.085, -0.08], [0, 0, 0], [1.0, 0.72, 0.88]);
    mesh(hair, sphGeo(0.14, 10), mats.hair, [0.03, -0.12, -0.12], [0, 0, 0], [1.0, 1.1, 0.7]);
    for (let i = 0; i < 7; i++) {
      const side = i < 4 ? -1 : 1;
      const k = i % 4;
      mesh(hair, coneGeo(0.05, 0.7 + k * 0.08, 6), mats.hair,
        [side * (0.1 + k * 0.03), -0.26 - k * 0.04, -0.08 + k * 0.03],
        [0.1, 0, side * (0.06 + k * 0.05)]);
    }
    mesh(hair, coneGeo(0.055, 0.38, 5), mats.hair, [0.11, 0.07, 0.08], [0.25, 0, 0.55]);
    for (const side of [-1, 1]) {
      mesh(hair, cylGeo(0.05, 0.022, 0.7, 6), mats.hair, [side * 0.135, -0.27, 0.04], [0.04, 0, side * 0.07]);
    }
    mesh(hair, octGeo(0.04), mats.metal, [-0.13, 0.06, 0.04], [0, 0, 0.4]);
  } else if (key === 'umbra') {
    // Long black hair, one braid over the shoulder.
    mesh(hair, sphGeo(0.165, 10), mats.hair, [0, 0.08, -0.075], [0, 0, 0], [1.02, 0.72, 0.9]);
    mesh(hair, sphGeo(0.13, 8), mats.hair, [0, -0.14, -0.12], [0, 0, 0], [0.95, 1.2, 0.65]);
    for (let i = 0; i < 5; i++) {
      mesh(hair, coneGeo(0.045, 0.6 + i * 0.05, 5), mats.hair, [0.05 + i * 0.008, -0.28, -0.1], [0.1, 0, 0.04]);
    }
    mesh(hair, cylGeo(0.028, 0.018, 0.55, 6), mats.hair, [0.17, -0.25, 0.08], [0.15, 0, -0.18]);
    mesh(hair, torGeo(0.03, 0.008, 10), mats.trim, [0.19, -0.42, 0.1], [Math.PI / 2, 0, 0]);
  }
  return hair;
}

function addHood(head, mats) {
  const hood = new THREE.Group();
  head.add(hood);
  const shape = new THREE.Shape();
  shape.moveTo(-0.23, 0.06);
  shape.quadraticCurveTo(-0.3, 0.3, 0, 0.38);
  shape.quadraticCurveTo(0.3, 0.3, 0.23, 0.06);
  shape.lineTo(0.18, -0.24);
  shape.lineTo(-0.18, -0.24);
  shape.closePath();
  const outer = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: false }), mats.clothSide);
  outer.position.set(0, 0.02, -0.13);
  outer.castShadow = true;
  hood.add(outer);
  const peak = mesh(hood, coneGeo(0.2, 0.4, 7), mats.cloth2, [0, 0.22, -0.18], [0.9, 0, 0], [1.0, 1.0, 1.3]);
  peak.castShadow = true;
  return hood;
}

/* --- elemental hands --------------------------------------------------- */

function addHandFx(hand, mats, key) {
  const g = new THREE.Group();
  g.name = 'hand-fx';
  hand.add(g);
  g.position.set(0, -0.02, 0.03);
  const glowColor = GLOW[key];
  const additive = (opacity) => new THREE.MeshBasicMaterial({
    color: glowColor, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  if (key === 'inferno') {
    for (let i = 0; i < 3; i++) {
      mesh(g, coneGeo(0.055 - i * 0.01, 0.18 + i * 0.06, 6), additive(0.55 - i * 0.1), [(i - 1) * 0.03, 0.08 + i * 0.02, 0.01], [0.15 * (i - 1), 0, 0.1 * (i - 1)]);
    }
    mesh(g, sphGeo(0.055, 8), mats.glow, [0, 0.02, 0.01]);
  } else if (key === 'frost') {
    for (let i = 0; i < 3; i++) {
      mesh(g, octGeo(0.055), additive(0.7), [(i - 1) * 0.06, 0.04 + (i % 2) * 0.03, 0.04], [0, 0, (i - 1) * 0.4], [0.6, 1.3, 0.6]);
    }
    mesh(g, sphGeo(0.04, 8), mats.glow, [0, 0.02, 0.02]);
  } else if (key === 'volt') {
    for (let i = 0; i < 3; i++) {
      mesh(g, boxGeo(0.015, 0.18, 0.012), additive(0.9), [(i - 1) * 0.05, 0.08, 0.01], [0, 0, (i - 1) * 0.6]);
    }
    mesh(g, sphGeo(0.045, 8), mats.glow, [0, 0.03, 0.01]);
  } else if (key === 'terra') {
    for (let i = 0; i < 3; i++) {
      mesh(g, dodGeo(0.045), mats.glow, [(i - 1) * 0.05, 0.05 + (i % 2) * 0.04, 0.02], [i, i, 0], [1, 0.7, 1]);
    }
    mesh(g, octGeo(0.045), additive(0.5), [0, 0.02, 0.01]);
  } else if (key === 'zephyr') {
    for (let i = 0; i < 2; i++) {
      mesh(g, torGeo(0.07 + i * 0.03, 0.009, 16), additive(0.55), [0, 0.02, 0.02], [1.2, 0.3, 0]);
    }
    mesh(g, sphGeo(0.035, 8), mats.glow, [0, 0.02, 0.02]);
  } else {
    mesh(g, sphGeo(0.06, 8), additive(0.5), [0, 0.02, 0.01]);
    for (let i = 0; i < 3; i++) {
      mesh(g, coneGeo(0.04, 0.16, 5), additive(0.45), [(i - 1) * 0.04, 0.08, 0.01], [0, 0, (i - 1) * 0.3]);
    }
  }
  return g;
}

/* --- effects ----------------------------------------------------------- */

function addEffects(root, mats, element) {
  const fx = new THREE.Group();
  root.add(fx);
  const glowColor = GLOW[element];
  const additive = (opacity) => new THREE.MeshBasicMaterial({
    color: glowColor, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.58, 40), additive(0.38));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  fx.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.3, 32), additive(0.3));
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.y = 1.32;
  fx.add(ring2);
  const motes = [];
  const moteMat = additive(0.8);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(i % 2 ? octGeo(0.04) : sphGeo(0.03, 8), moteMat);
    fx.add(m);
    motes.push(m);
  }
  const wisps = [];
  const wispMat = additive(0.26);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(coneGeo(0.05, 0.22, 6), wispMat);
    fx.add(s);
    wisps.push(s);
  }
  const slashMat = new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const slash = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.44, 26, 1, -0.1, Math.PI * 0.9), slashMat);
  slash.position.set(-0.34, 1.34, 0.36);
  slash.rotation.set(0.1, -0.8, 0.1);
  slash.visible = false;
  fx.add(slash);
  const heavy = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.9, 30, 1, -0.15, Math.PI * 1.1), slashMat.clone());
  heavy.position.set(0, 1.25, 0.3);
  heavy.rotation.set(0.2, -0.25, 0);
  heavy.visible = false;
  fx.add(heavy);
  const guardMat = additive(0.2);
  const guard = new THREE.Mesh(new THREE.CircleGeometry(0.74, 6), guardMat);
  guard.position.set(0, 1.36, 0.6);
  guard.visible = false;
  fx.add(guard);
  const awaken = new THREE.Group();
  awaken.visible = false;
  fx.add(awaken);
  for (let i = 0; i < 2; i++) {
    const t = new THREE.Mesh(torGeo(0.7 + i * 0.24, 0.02, 40), additive(0.55));
    t.rotation.x = Math.PI / 2;
    t.position.y = 0.35 + i * 0.75;
    awaken.add(t);
  }
  const auraLight = new THREE.PointLight(glowColor, 0.0, 4.5, 2);
  auraLight.position.set(0, 1.4, 0.3);
  fx.add(auraLight);
  return { fx, ring, ring2, motes, wisps, slash, heavy, guard, awaken, auraLight };
}

/* --- body assembly ----------------------------------------------------- */

/* --- anatomy helpers --------------------------------------------------- */

function limb(parent, height, rTop, rBot, mat, y = 0, segs = 16) {
  const g = geo('limb:' + height + ':' + rTop + ':' + rBot + ':' + segs, () => new THREE.CylinderGeometry(rTop, rBot, height, segs, 1, false));
  return mesh(parent, g, mat, [0, y - height / 2, 0]);
}

function lathe(parent, profile, mat, radial = 26) {
  const key = 'lathe:' + radial + ':' + profile.map((p) => p.join(',')).join('|');
  const g = geo(key, () => new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), radial));
  return mesh(parent, g, mat, [0, 0, 0]);
}

function curvedPlate(parent, mats, opts) {
  const { radius, height, arc, mat = 'plate', y = 0, z = 0, xScale = 1, zScale = 0.8, rotY = 0, tilt = 0, rTop } = opts;
  const top = rTop === undefined ? radius : rTop;
  const key = 'cplate:' + radius + ':' + top + ':' + height + ':' + arc;
  const g = geo(key, () => new THREE.CylinderGeometry(top, radius, height, 28, 1, true, -arc / 2, arc));
  return mesh(parent, g, mats[mat + 'Side'] || mats[mat], [0, y, z], [tilt, rotY, 0], [xScale, 1, zScale]);
}

function arcBand(parent, radius, tube, mat, y = 0, zScale = 0.8, scale = 1) {
  return mesh(parent, torGeo(radius, tube, 32), mat, [0, y, 0], [Math.PI / 2, 0, 0], [scale, 1, zScale]);
}

function buildHand(hand, spec, mats, side) {
  const s = spec.limb;
  mesh(hand, sphGeo(0.047 * s, 14), mats.skin, [0, -0.004, 0], [0, 0, 0], [0.86, 1.0, 0.64]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0225 * s;
    const len = (0.07 - Math.abs(i - 1.2) * 0.008) * s;
    mesh(hand, cylGeo(0.0105 * s, 0.0085 * s, len, 7), mats.skin, [x, -0.036 * s - len * 0.5, 0.004], [0.16, 0, 0]);
    mesh(hand, sphGeo(0.0105 * s, 8), mats.skin, [x, -0.038 * s - len, 0.013], [0, 0, 0], [1, 0.9, 1.15]);
  }
  mesh(hand, cylGeo(0.0125 * s, 0.0105 * s, 0.05 * s, 7), mats.skin, [side * 0.04 * s, -0.016 * s, 0.012], [0.3, 0, side * -0.95]);
  mesh(hand, sphGeo(0.0125 * s, 8), mats.skin, [side * 0.055 * s, -0.038 * s, 0.028]);
}

export function createFighter(element) {
  const key = PALETTES[element] ? element : 'inferno';
  const spec = BODY[key];
  const mats = makeMaterials(PALETTES[key]);
  const root = new THREE.Group();
  root.name = 'fighter-' + key;
  root.scale.setScalar(FIGHTER_SCALE);
  const body = new THREE.Group();
  body.scale.set(spec.width, spec.height, spec.width);
  root.add(body);

  /* --- pelvis --------------------------------------------------------- */
  const hips = new THREE.Group();
  hips.position.y = 1.0;
  body.add(hips);
  mesh(hips, sphGeo(0.185, 20), mats.cloth2, [0, -0.025, 0], [0, 0, 0], [1.16, 0.9, 0.92]);
  mesh(hips, sphGeo(0.16, 18), mats.cloth2, [0, -0.1, -0.005], [0, 0, 0], [1.08, 0.76, 0.94]);
  for (const side of [-1, 1]) mesh(hips, sphGeo(0.088, 12), mats.cloth2, [side * 0.068, -0.115, -0.085], [0, 0, 0], [1.05, 0.86, 0.86]);

  /* --- legs ----------------------------------------------------------- */
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * spec.hip * 1.32, -0.01, 0);
    hips.add(leg);
    mesh(leg, sphGeo(0.112 * spec.limb, 16), mats.cloth, [0, -0.015, 0], [0, 0, 0], [1.06, 0.96, 1.0]);
    limb(leg, 0.45, 0.097 * spec.limb, 0.066 * spec.limb, mats.cloth, -0.05, 18);

    const knee = new THREE.Group();
    knee.position.set(0, -0.47, 0);
    leg.add(knee);
    const kneeMesh = mesh(knee, sphGeo(0.07 * spec.limb, 12), mats.cloth2, [0, 0, 0.012], [0, 0, 0], [1, 0.95, 1.04]);
    limb(knee, 0.4, 0.07 * spec.limb, 0.045 * spec.limb, mats.cloth, -0.03, 14);
    mesh(knee, sphGeo(0.062 * spec.limb, 14), mats.cloth, [0, -0.15, -0.014], [0, 0, 0], [1.02, 1.45, 0.96]);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.44, 0);
    knee.add(ankle);
    mesh(ankle, sphGeo(0.045 * spec.limb, 10), mats.cloth2, [0, 0, 0]);

    // Base foot: a rounded shoe, never a box.
    mesh(ankle, sphGeo(0.082, 14), mats.armor, [0, -0.02, 0.045], [0, 0, 0], [0.92, 0.58, 1.6]);
    mesh(ankle, sphGeo(0.058, 12), mats.armor, [0, -0.038, 0.128], [0, 0, 0], [0.96, 0.42, 0.7]);
    mesh(ankle, sphGeo(0.078, 12), mats.cloth2, [0, -0.062, 0.02], [0, 0, 0], [1.02, 0.2, 1.66]);

    legs.push({ leg, knee, ankle, kneeMesh, side });
  }

  /* --- per-fighter leg armour ----------------------------------------- */
  for (const { knee, ankle, side } of legs) {
    const kx = spec.limb;
    if (key === 'inferno') {
      curvedPlate(knee, mats, { radius: 0.075 * kx, height: 0.17, arc: 1.7, mat: 'plate', y: -0.13, z: 0.012, xScale: kx, zScale: 1.05 });
      arcBand(knee, 0.07 * kx, 0.011, mats.trim, -0.045, 1.0, kx);
      mesh(knee, octGeo(0.032), mats.trim, [0, -0.12, 0.085], [0, 0, Math.PI / 4], [1, 1.3, 0.5]);
      mesh(ankle, sphGeo(0.07, 12), mats.armor, [0, -0.03, 0.04], [0, 0, 0], [1.02, 0.66, 1.62]);
      arcBand(ankle, 0.066, 0.012, mats.trim, 0.005, 1.35);
    } else if (key === 'frost') {
      curvedPlate(knee, mats, { radius: 0.074 * kx, height: 0.22, arc: 1.9, mat: 'plate', y: -0.13, z: 0.01, xScale: kx, zScale: 1.05 });
      curvedPlate(knee, mats, { radius: 0.08 * kx, height: 0.07, arc: 1.5, mat: 'metal', y: -0.015, z: 0.015, xScale: kx, zScale: 1.05 });
      arcBand(knee, 0.072 * kx, 0.011, mats.metal, -0.245, 1.0, kx);
      mesh(ankle, sphGeo(0.07, 12), mats.plate, [0, -0.03, 0.045], [0, 0, 0], [1.0, 0.6, 1.68]);
      arcBand(ankle, 0.068, 0.011, mats.metal, 0.002, 1.4);
    } else if (key === 'volt') {
      curvedPlate(knee, mats, { radius: 0.085 * kx, height: 0.1, arc: 1.9, mat: 'plate', y: 0.0, z: 0.01, xScale: kx, zScale: 1.12 });
      arcBand(knee, 0.082 * kx, 0.011, mats.trim, 0.012, 1.14, kx);
      mesh(knee, cylGeo(0.062 * kx, 0.05 * kx, 0.2, 10), mats.armor, [0, -0.2, 0], [0, 0, 0]);
      mesh(knee, sphGeo(0.05, 10), mats.trim, [0, -0.3, 0.01], [0, 0, 0], [1, 0.7, 1.1]);
      mesh(ankle, sphGeo(0.075, 14), mats.plate, [0, -0.025, 0.045], [0, 0, 0], [1.0, 0.6, 1.62]);
      mesh(ankle, sphGeo(0.078, 12), mats.plate, [0, -0.06, 0.035], [0, 0, 0], [1.03, 0.24, 1.7]);
      mesh(ankle, sphGeo(0.06, 10), mats.trim, [0, -0.048, 0.02], [0, 0, 0], [1.04, 0.1, 1.2]);
    } else if (key === 'terra') {
      mesh(knee, cylGeo(0.075 * kx, 0.062 * kx, 0.2, 10), mats.leather, [0, -0.13, 0], [0, 0, 0]);
      arcBand(knee, 0.075 * kx, 0.012, mats.trim, -0.06, 1.0, kx);
      arcBand(knee, 0.07 * kx, 0.012, mats.trim, -0.2, 1.0, kx);
      curvedPlate(knee, mats, { radius: 0.082 * kx, height: 0.12, arc: 1.6, mat: 'plate', y: 0.0, z: 0.012, xScale: kx, zScale: 1.1 });
      mesh(ankle, sphGeo(0.072, 12), mats.leather, [0, -0.035, 0.05], [0, 0, 0], [1.0, 0.5, 1.7]);
      mesh(ankle, sphGeo(0.06, 10), mats.leather, [0, -0.042, 0.13], [0, 0, 0], [0.98, 0.36, 0.66]);
    } else if (key === 'zephyr') {
      curvedPlate(knee, mats, { radius: 0.066 * kx, height: 0.2, arc: 1.9, mat: 'metal', y: -0.12, z: 0.01, xScale: kx, zScale: 1.1 });
      arcBand(knee, 0.064 * kx, 0.01, mats.trim, -0.012, 1.1, kx);
      mesh(knee, cylGeo(0.055 * kx, 0.044 * kx, 0.16, 10), mats.plate, [0, -0.3, 0], [0, 0, 0]);
      mesh(ankle, sphGeo(0.068, 12), mats.metal, [0, -0.025, 0.045], [0, 0, 0], [0.98, 0.56, 1.7]);
      mesh(ankle, sphGeo(0.055, 10), mats.plate, [0, -0.04, 0.125], [0, 0, 0], [0.98, 0.36, 0.68]);
    } else {
      curvedPlate(knee, mats, { radius: 0.068 * kx, height: 0.19, arc: 1.8, mat: 'armor', y: -0.11, z: 0.012, xScale: kx, zScale: 1.08 });
      arcBand(knee, 0.066 * kx, 0.009, mats.trim, -0.005, 1.1, kx);
      mesh(knee, cylGeo(0.054 * kx, 0.044 * kx, 0.14, 10), mats.armor, [0, -0.32, 0], [0, 0, 0]);
      mesh(ankle, sphGeo(0.072, 12), mats.armor, [0, -0.03, 0.045], [0, 0, 0], [0.96, 0.56, 1.72]);
      arcBand(ankle, 0.062, 0.009, mats.trim, -0.01, 1.4);
    }
  }

  /* --- torso ---------------------------------------------------------- */
  const torso = new THREE.Group();
  torso.position.y = 1.14;
  body.add(torso);
  const bare = key === 'terra' || key === 'inferno';
  const torsoMesh = lathe(torso, [
    [0.146, -0.17], [0.157, -0.1], [0.149, -0.015], [0.164, 0.075],
    [0.19, 0.18], [0.204, 0.27], [0.198, 0.35], [0.155, 0.425], [0.095, 0.47],
  ], bare ? mats.skin : mats.cloth, 30);
  torsoMesh.scale.set(spec.chest, 1, 0.72);
  // Shoulder girdle blends the chest into both arms instead of leaving a gap.
  mesh(torso, sphGeo(0.19, 20), bare ? mats.skin : mats.cloth, [0, 0.35, -0.005], [0, 0, 0], [1.18 * spec.chest, 0.34, 0.62]);
  for (const side of [-1, 1]) mesh(torso, sphGeo(0.078, 16), bare ? mats.skin : mats.cloth, [side * 0.235, 0.33, 0], [0, 0, side * 0.35], [1.05, 0.85, 0.95]);

  if (bare) {
    for (const side of [-1, 1]) mesh(torso, sphGeo(0.092, 14), mats.skin, [side * 0.068, 0.295, 0.072], [0, 0, side * 0.09], [1.06, 0.76, 0.6]);
    for (let row = 0; row < 3; row++) for (const side of [-1, 1]) {
      mesh(torso, sphGeo(0.038, 10), mats.skinShade, [side * 0.043, 0.09 - row * 0.062, 0.116 - row * 0.01], [0, 0, 0], [1, 0.78, 0.34]);
    }
  } else {
    arcBand(torso, 0.155, 0.012, mats.trim, 0.0, 0.74, spec.chest);
  }

  /* --- neck and head -------------------------------------------------- */
  const neck = new THREE.Group();
  neck.position.set(0, 0.5, 0);
  torso.add(neck);
  limb(neck, 0.13, 0.062, 0.078, mats.skin, 0.06, 14);
  mesh(neck, sphGeo(0.072, 12), mats.skin, [0, -0.005, 0], [0, 0, 0], [1, 0.7, 1]);

  const head = new THREE.Group();
  head.position.set(0, 0.185, 0.006);
  neck.add(head);
  mesh(head, sphGeo(0.15, 22), mats.skin, [0, 0, 0], [0, 0, 0], [0.95, 1.04, 0.97]);
  mesh(head, sphGeo(0.132, 18), mats.skin, [0, -0.05, 0.014], [0, 0, 0], [0.9, 0.8, 0.93]);
  mesh(head, sphGeo(0.05, 12), mats.skin, [0, -0.112, 0.076], [0, 0, 0], [1.15, 0.85, 0.9]);
  for (const side of [-1, 1]) {
    mesh(head, sphGeo(0.05, 12), mats.skin, [side * 0.086, -0.018, 0.072], [0, 0, side * -0.2], [0.9, 0.72, 0.8]);
    mesh(head, sphGeo(0.034, 10), mats.skinShade, [side * 0.142, 0.002, -0.008], [0, 0.2, side * 0.25], [0.5, 1, 0.85]);
  }
  mesh(head, sphGeo(0.042, 12), mats.skinShade, [0, -0.128, 0.115], [0, 0, 0], [1.5, 0.45, 0.5]);
  addFace(head, mats, key);
  const hair = addHair(head, mats, key);
  let hood = null;
  if (key === 'umbra') hood = addHood(head, mats);

  /* --- arms ----------------------------------------------------------- */
  const arms = [];
  const sleeves = key !== 'inferno' && key !== 'terra';
  const armMat = sleeves ? mats.cloth : mats.skin;
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * spec.shoulder * 0.94, 0.4, 0);
    torso.add(arm);
    mesh(arm, sphGeo(0.082 * spec.limb, 14), armMat, [side * 0.004, 0.004, 0], [0, 0, 0], [1.06, 0.96, 1.0]);
    limb(arm, 0.33, 0.069 * spec.limb, 0.054 * spec.limb, armMat, -0.035, 16);
    mesh(arm, sphGeo(0.058 * spec.limb, 14), armMat, [0, -0.17, 0.004], [0, 0, 0], [1.02, 1.5, 0.98]);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.345, 0);
    arm.add(elbow);
    mesh(elbow, sphGeo(0.051 * spec.limb, 12), armMat, [0, 0, 0], [0, 0, 0], [1, 0.94, 1]);
    limb(elbow, 0.29, 0.055 * spec.limb, 0.04 * spec.limb, armMat, -0.025, 14);
    mesh(elbow, sphGeo(0.05 * spec.limb, 12), armMat, [0, -0.13, 0.002], [0, 0, 0], [1.04, 1.35, 0.96]);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.305, 0.004);
    elbow.add(wrist);
    mesh(wrist, sphGeo(0.037 * spec.limb, 10), mats.skin, [0, 0, 0], [0, 0, 0], [1, 0.8, 1]);
    const hand = new THREE.Group();
    hand.position.set(0, -0.03, 0.006);
    wrist.add(hand);
    buildHand(hand, spec, mats, side);
    arms.push({ arm, elbow, wrist, hand, side });

    if (key === 'inferno') {
      curvedPlate(elbow, mats, { radius: 0.062 * spec.limb, height: 0.15, arc: 2.1, mat: 'plate', y: -0.2, z: 0.008, xScale: spec.limb, zScale: 1 });
      arcBand(elbow, 0.06 * spec.limb, 0.01, mats.trim, -0.13, 1, spec.limb);
      arcBand(elbow, 0.056 * spec.limb, 0.01, mats.trim, -0.27, 1, spec.limb);
    } else if (key === 'terra') {
      mesh(elbow, cylGeo(0.066 * spec.limb, 0.055 * spec.limb, 0.16, 10), mats.trim, [0, -0.21, 0], [0, 0, 0]);
      for (let i = 0; i < 2; i++) arcBand(elbow, 0.066 * spec.limb, 0.009, mats.metal, -0.16 - i * 0.065, 1, spec.limb);
    } else if (key === 'volt') {
      mesh(elbow, cylGeo(0.059 * spec.limb, 0.048 * spec.limb, 0.13, 10), mats.trim, [0, -0.235, 0], [0, 0, 0]);
      mesh(elbow, boxGeo(0.018, 0.16, 0.014), mats.glow, [side * 0.052, -0.155, 0.015]);
    } else if (key === 'frost') {
      mesh(elbow, cylGeo(0.06 * spec.limb, 0.05 * spec.limb, 0.16, 10), mats.plate, [0, -0.205, 0], [0, 0, 0]);
      arcBand(elbow, 0.062 * spec.limb, 0.011, mats.metal, -0.13, 1, spec.limb);
    } else if (key === 'zephyr') {
      mesh(elbow, cylGeo(0.05 * spec.limb, 0.042 * spec.limb, 0.11, 10), mats.metal, [0, -0.245, 0], [0, 0, 0]);
      mesh(elbow, tubeGeo([[0, 0.01, -0.03], [side * 0.1, -0.1, -0.1], [side * 0.16, -0.42, -0.14]], 0.016, 16), mats.clothSide, [0, 0, 0]);
    } else {
      mesh(elbow, cylGeo(0.054 * spec.limb, 0.044 * spec.limb, 0.15, 10), mats.armor, [0, -0.22, 0], [0, 0, 0]);
      arcBand(elbow, 0.054 * spec.limb, 0.009, mats.trim, -0.15, 1, spec.limb);
    }
    addHandFx(hand, mats, key);
  }

  const cloth = [];
  let cape = null;
  const addCoat = (side, len) => { const c = coatTail(torso, side, mats, len); cloth.push(c); return c; };

  /* --- costumes ------------------------------------------------------- */
  const chestR = 0.206 * spec.chest;

  if (key === 'inferno') {
    curvedPlate(torso, mats, { radius: chestR * 1.02, height: 0.37, arc: 2.3, mat: 'armor', y: 0.245, z: -0.008, zScale: 0.76, rTop: chestR * 0.88 });
    curvedPlate(torso, mats, { radius: chestR * 1.04, height: 0.3, arc: 2.15, mat: 'plate', y: 0.27, z: -0.006, zScale: 0.78, rTop: chestR * 0.9 });
    curvedPlate(torso, mats, { radius: chestR * 1.02, height: 0.11, arc: 1.8, mat: 'plate', y: 0.085, z: -0.006, zScale: 0.78, rTop: chestR * 0.99 });
    curvedPlate(torso, mats, { radius: chestR * 1.05, height: 0.04, arc: 2.2, mat: 'trim', y: 0.405, z: -0.006, zScale: 0.76, rTop: chestR * 0.92 });
    arcBand(torso, chestR * 0.72, 0.012, mats.trim, 0.155, 0.78);
    mesh(torso, octGeo(0.05), mats.trim, [0, 0.38, chestR * 0.72], [0, 0, Math.PI / 4], [0.8, 1.2, 0.35]);
    mesh(torso, octGeo(0.03), mats.glow, [0, 0.38, chestR * 0.72 + 0.018], [0, 0, Math.PI / 4], [0.8, 1.1, 0.3]);
    pauldron(torso, -1, mats, { big: true, spike: true });
    pauldron(torso, 1, mats, {});
    mesh(hips, cylGeo(0.19, 0.2, 0.09, 18), mats.cloth, [0, 0.1, 0]);
    arcBand(hips, 0.192, 0.014, mats.trim, 0.1, 0.9);
    const sash = new THREE.Shape();
    sash.moveTo(-0.1, 0.06); sash.lineTo(0.1, 0.06); sash.lineTo(0.14, -0.58); sash.lineTo(0.02, -0.7); sash.lineTo(-0.12, -0.58); sash.closePath();
    cloth.push(mesh(hips, new THREE.ExtrudeGeometry(sash, { depth: 0.014, bevelEnabled: false }), mats.clothSide, [0.06, 0.05, 0.16], [0, 0, 0.08]));
    mesh(hips, octGeo(0.034), mats.trim, [0, 0.1, 0.185], [0, 0, 0], [0.8, 0.8, 0.4]);
  }

  if (key === 'frost') {
    curvedPlate(torso, mats, { radius: chestR * 1.02, height: 0.4, arc: 2.45, mat: 'plate', y: 0.25, z: -0.007, zScale: 0.77, rTop: chestR * 0.88 });
    curvedPlate(torso, mats, { radius: chestR * 1.02, height: 0.12, arc: 1.8, mat: 'plate', y: 0.085, z: -0.007, zScale: 0.78, rTop: chestR * 0.99 });
    curvedPlate(torso, mats, { radius: chestR * 1.03, height: 0.035, arc: 2.3, mat: 'metal', y: 0.415, z: -0.006, zScale: 0.77, rTop: chestR * 0.9 });
    curvedPlate(torso, mats, { radius: chestR + 0.004, height: 0.1, arc: 1.2, mat: 'metal', y: 0.34, z: -0.005, zScale: 0.8 });
    mesh(torso, octGeo(0.045), mats.glow, [0, 0.35, chestR * 0.78], [0, 0, Math.PI / 4], [0.75, 1.15, 0.32]);
    curvedPlate(torso, mats, { radius: 0.13, height: 0.16, arc: 2.6, mat: 'plate', y: 0.47, z: -0.004, zScale: 0.85 });
    arcBand(torso, 0.135, 0.013, mats.metal, 0.55, 0.8);
    for (const side of [-1, 1]) {
      pauldron(torso, side, mats, {});
      mesh(torso, octGeo(0.055), mats.glow, [side * 0.25, 0.5, 0.035], [0, 0, side * 0.34], [0.55, 1.25, 0.4]);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.36;
      curvedPlate(hips, mats, { radius: 0.185, height: 0.34, arc: 0.5, mat: i % 2 ? 'metal' : 'plate', y: -0.2, z: 0.0, rotY: a, zScale: 0.95 });
    }
    arcBand(hips, 0.186, 0.016, mats.trim, 0.03, 0.9);
    addCoat(-1, 0.95);
    addCoat(1, 0.95);
    cape = addCape(torso, mats.clothSide, 0.3, 0.75, false);
  }

  if (key === 'volt') {
    curvedPlate(torso, mats, { radius: chestR * 1.02, height: 0.38, arc: 2.4, mat: 'plate', y: 0.26, z: -0.007, zScale: 0.76, rTop: chestR * 0.9 });
    curvedPlate(torso, mats, { radius: chestR * 1.02, height: 0.12, arc: 1.8, mat: 'plate', y: 0.095, z: -0.007, zScale: 0.78, rTop: chestR * 0.99 });
    curvedPlate(torso, mats, { radius: chestR * 1.04, height: 0.045, arc: 2.1, mat: 'trim', y: 0.315, z: -0.006, zScale: 0.77, rTop: chestR * 0.94 });
    curvedPlate(torso, mats, { radius: chestR + 0.003, height: 0.055, arc: 1.55, mat: 'trim', y: 0.17, z: -0.005, zScale: 0.78 });
    for (const side of [-1, 1]) {
      mesh(torso, cylGeo(0.014, 0.014, 0.24, 8), mats.trim, [side * 0.085, 0.3, chestR * 0.76], [0.05, 0, side * 0.3]);
      pauldron(torso, side, mats, {});
    }
    arcBand(hips, 0.19, 0.026, mats.leather, 0.05, 0.88);
    for (const side of [-1, 1]) mesh(hips, sphGeo(0.048, 10), mats.leather, [side * 0.17, 0.03, 0.12], [0, 0, 0], [1, 1.15, 0.7]);
    mesh(hips, boxGeo(0.045, 0.036, 0.018), mats.trim, [0, 0.05, 0.175]);
  }

  if (key === 'terra') {
    for (const side of [-1, 1]) {
      mesh(torso, tubeGeo([[side * 0.16, 0.44, 0.075], [side * 0.115, 0.3, 0.125], [side * 0.06, 0.14, 0.135]], 0.02, 18), mats.leather, [0, 0, 0]);
    }
    mesh(torso, octGeo(0.055), mats.metal, [0, 0.27, 0.135], [0, 0, 0], [1, 1, 0.5]);
    pauldron(torso, 1, mats, { big: true });
    pauldron(torso, -1, mats, {});
    for (const side of [-1, 1]) mesh(torso, cylGeo(0.055, 0.05, 0.14, 10), mats.metal, [side * 0.27, 0.44, 0], [0, 0, side * 0.5]);
    arcBand(hips, 0.19, 0.025, mats.trim, 0.05, 0.9);
    mesh(hips, octGeo(0.055), mats.glow, [0, 0.05, 0.17], [0, 0, 0], [1, 1.2, 0.6]);
    for (let i = -1; i <= 1; i++) {
      curvedPlate(hips, mats, { radius: 0.175, height: 0.34, arc: 0.66, mat: i ? 'cloth' : 'plate', y: -0.2, z: 0.0, rotY: i * 0.34, zScale: 0.98 });
    }
    cloth.push(addCape(torso, mats.clothSide, 0.28, 0.62, true));
  }

  if (key === 'zephyr') {
    curvedPlate(torso, mats, { radius: chestR * 1.01, height: 0.38, arc: 2.35, mat: 'cloth', y: 0.25, z: -0.006, zScale: 0.75, rTop: chestR * 0.92 });
    curvedPlate(torso, mats, { radius: chestR * 1.01, height: 0.12, arc: 1.8, mat: 'cloth', y: 0.085, z: -0.006, zScale: 0.78, rTop: chestR * 0.99 });
    curvedPlate(torso, mats, { radius: chestR + 0.004, height: 0.09, arc: 1.5, mat: 'plate', y: 0.35, z: -0.004, zScale: 0.79 });
    mesh(torso, octGeo(0.04), mats.glow, [0, 0.17, chestR * 0.75], [0, 0, 0], [0.75, 1.15, 0.3]);
    for (const side of [-1, 1]) pauldron(torso, side, mats, {});
    arcBand(hips, 0.19, 0.022, mats.trim, 0.05, 0.9);
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.32;
      const panel = new THREE.Group();
      panel.position.set(Math.sin(a) * 0.17, 0, Math.cos(a) * 0.12);
      panel.rotation.y = a * 0.5;
      hips.add(panel);
      const shape = new THREE.Shape();
      shape.moveTo(-0.09, 0); shape.lineTo(0.09, 0);
      shape.lineTo(0.12 + (i % 2) * 0.03, -0.62); shape.lineTo(0.02, -0.76 - (i % 2) * 0.08);
      shape.lineTo(-0.1, -0.6); shape.closePath();
      mesh(panel, new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }), mats.clothSide, [0, 0, 0]);
      cloth.push(panel);
    }
    for (const side of [-1, 1]) {
      mesh(torso, tubeGeo([[side * 0.2, 0.02, -0.1], [side * 0.36, -0.16, -0.24], [side * 0.3, -0.48, -0.3], [side * 0.42, -0.7, -0.2]], 0.028, 20), mats.clothSide, [0, 0, 0]);
    }
    cape = addCape(torso, mats.clothSide, 0.26, 0.55, false);
  }

  if (key === 'umbra') {
    curvedPlate(torso, mats, { radius: chestR * 1.02, height: 0.4, arc: 2.3, mat: 'armor', y: 0.24, z: -0.007, zScale: 0.75, rTop: chestR * 0.9 });
    curvedPlate(torso, mats, { radius: chestR * 1.02, height: 0.12, arc: 1.7, mat: 'armor', y: 0.075, z: -0.007, zScale: 0.77, rTop: chestR * 0.99 });
    curvedPlate(torso, mats, { radius: chestR + 0.004, height: 0.05, arc: 1.6, mat: 'trim', y: 0.16, z: -0.004, zScale: 0.77 });
    mesh(torso, octGeo(0.045), mats.glow, [0, 0.33, chestR * 0.76], [0, 0, 0], [0.8, 1.2, 0.32]);
    for (const side of [-1, 1]) {
      mesh(torso, cylGeo(0.012, 0.012, 0.2, 7), mats.trim, [side * 0.055, 0.26, chestR * 0.74], [0, 0, side * 0.35]);
      mesh(torso, sphGeo(0.075, 12), mats.armor, [side * 0.29, 0.44, 0], [0, 0, side * 0.42], [1.05, 0.52, 0.95]);
      mesh(torso, coneGeo(0.06, 0.14, 8), mats.armor, [side * 0.31, 0.5, -0.01], [0, 0, side * 0.7]);
    }
    arcBand(hips, 0.19, 0.024, mats.leather, 0.05, 0.9);
    mesh(hips, boxGeo(0.055, 0.05, 0.018), mats.trim, [0, 0.05, 0.17]);
    for (let i = -1; i <= 1; i++) {
      curvedPlate(hips, mats, { radius: 0.178, height: 0.38, arc: 0.62, mat: 'cloth2', y: -0.22, z: 0.0, rotY: i * 0.3, zScale: 0.98 });
    }
    cape = addCape(torso, mats.clothSide, 0.42, 1.35, true);
    arcBand(torso, 0.128, 0.014, mats.trim, 0.49, 0.82);
  }

  const effects = addEffects(root, mats, key);
  return {
    element: key, root, body, torso, hips, head, hair, hood, neck,
    arms, legs, cape, cloth, mats, effects,
    phase: 0,
  };
}

/* --- animation --------------------------------------------------------- */

const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => 1 - Math.pow(1 - k, 3);

export function updateFighter(character, state, t, dt) {
  const { arms, legs, torso, head, cape, cloth, effects } = character;
  const element = character.element;
  const attackPose = Math.max(0, state.attackPose || 0);
  const heavyPose = Math.max(0, state.heavyPose || 0);
  const moving = Math.hypot(state.vx || 0, state.vz || 0);
  const walk = Math.min(1, moving / 4.2);
  const awake = (state.awaken || 0) > 0;
  const guarding = Boolean(state.guard);
  const air = (state.y || 0) > 0.04;
  const rising = (state.vy || 0) > 0.5;
  const landing = Math.max(0, state.landing || 0);
  character.phase += dt * (4.6 + walk * 5.6);
  const phase = character.phase;
  const breathe = Math.sin(t * 2.2 + (element.length % 5)) * 0.012;
  const stride = Math.sin(phase) * 0.52 * walk;
  const wide = element === 'inferno' || element === 'terra' ? 0.1 : element === 'umbra' ? 0.055 : 0.035;

  character.body.position.y = breathe + Math.abs(Math.sin(phase)) * 0.035 * walk + (awake ? 0.05 + Math.sin(t * 3) * 0.02 : 0) - landing * 0.018;
  character.body.rotation.z = Math.sin(phase) * 0.02 * walk;
  character.body.rotation.x = element === 'umbra' ? 0.04 : 0;

  if (air) {
    legs[0].leg.rotation.x = rising ? 0.55 : 0.2;
    legs[1].leg.rotation.x = rising ? -0.35 : -0.1;
    legs[0].knee.rotation.x = 1.0;
    legs[1].knee.rotation.x = 0.7;
    legs[0].leg.rotation.z = 0.12;
    legs[1].leg.rotation.z = -0.12;
  } else {
    legs[0].leg.rotation.x = stride;
    legs[1].leg.rotation.x = -stride;
    legs[0].leg.rotation.z = wide;
    legs[1].leg.rotation.z = -wide;
    const crouch = element === 'inferno' || element === 'terra' ? 0.1 : 0.06;
    legs[0].knee.rotation.x = crouch + Math.max(0, -stride) * 0.7;
    legs[1].knee.rotation.x = crouch + Math.max(0, stride) * 0.7;
    character.body.position.y -= crouch * 0.08;
  }

  const lean = element === 'umbra' ? 0.06 : element === 'inferno' || element === 'terra' ? 0.03 : 0.005;
  torso.rotation.set(lean + walk * 0.05, Math.sin(phase) * 0.05 * walk, 0);
  head.rotation.set(element === 'umbra' ? -0.06 : 0, Math.sin(t * 0.6) * 0.05, 0);
  arms[0].arm.rotation.set(-0.14 - Math.sin(phase) * 0.3 * walk, -0.1, 0.26);
  arms[0].elbow.rotation.x = -0.55;
  arms[1].arm.rotation.set(-0.04 + Math.sin(phase) * 0.34 * walk, 0.05, -0.14);
  arms[1].elbow.rotation.x = -0.38;
  if (air) {
    arms[0].arm.rotation.set(-0.9, -0.2, 0.55);
    arms[1].arm.rotation.set(-0.75, 0.2, -0.5);
    arms[0].elbow.rotation.x = -0.9;
    arms[1].elbow.rotation.x = -0.8;
  }

  let slash = 0;
  let heavySlash = 0;
  if (guarding) {
    arms[0].arm.rotation.set(-1.25, -0.25, 0.6);
    arms[0].elbow.rotation.x = -1.65;
    arms[1].arm.rotation.set(-1.05, 0.2, -0.5);
    arms[1].elbow.rotation.x = -1.45;
    torso.rotation.x = -0.12;
    character.body.position.y -= 0.06;
    effects.guard.visible = true;
    effects.guard.material.opacity = 0.14 + Math.sin(t * 7) * 0.03;
  } else effects.guard.visible = false;

  if (attackPose > 0) {
    const p = 1 - Math.min(1, attackPose / 7);
    const wind = ease(Math.min(1, p / 0.3));
    const cut = ease(Math.max(0, (p - 0.28) / 0.55));
    arms[0].arm.rotation.set(lerp(-0.1, -1.5, wind) + cut * 2.1, lerp(-0.1, 0.4, wind), lerp(0.26, 0.85, wind) - cut * 0.9);
    arms[0].elbow.rotation.x = lerp(-0.55, -0.9, wind) + cut * 0.25;
    arms[1].arm.rotation.set(-0.1, -0.2, -0.2);
    arms[1].elbow.rotation.x = -0.5;
    torso.rotation.y = lerp(0, -0.35, wind) + cut * 0.8;
    torso.rotation.x = 0.02 + wind * 0.1 - cut * 0.08;
    slash = Math.max(0, Math.sin(Math.min(1, p * 1.25) * Math.PI));
  }
  if (heavyPose > 0) {
    const p = 1 - Math.min(1, heavyPose / 12);
    const wind = ease(Math.min(1, p / 0.45));
    const slam = ease(Math.max(0, (p - 0.45) / 0.4));
    arms[0].arm.rotation.set(lerp(-0.2, -2.7, wind) + slam * 3.4, -0.15, 0.5);
    arms[1].arm.rotation.set(lerp(-0.1, -2.5, wind) + slam * 3.2, 0.15, -0.45);
    arms[0].elbow.rotation.x = lerp(-0.5, -0.2, wind);
    arms[1].elbow.rotation.x = lerp(-0.4, -0.2, wind);
    torso.rotation.x = 0.02 - wind * 0.22 + slam * 0.32;
    torso.rotation.y = 0;
    character.body.position.y -= slam * 0.06;
    heavySlash = Math.max(0, Math.sin(Math.min(1, p * 1.15) * Math.PI));
  }

  if ((state.flash || 0) > 0) {
    character.body.rotation.x = -0.14 * Math.min(1, state.flash / 5);
    character.body.position.z = -0.04;
  } else character.body.position.z = 0;

  if (cape) cape.rotation.x = 0.16 + Math.sin(t * 1.5) * 0.06 + walk * 0.2 + (air ? 0.25 : 0);
  cloth.forEach((c, i) => {
    c.rotation.x = Math.sin(t * 1.4 + i) * 0.05 + walk * 0.12 + (air ? 0.18 : 0);
    c.rotation.z = Math.sin(t * 1.1 + i * 0.7) * 0.04;
  });

  effects.ring.rotation.z = t * 0.5;
  effects.ring.material.opacity = 0.14 + (awake ? 0.18 : 0) + Math.sin(t * 3) * 0.03;
  effects.ring2.rotation.z = -t * 0.8;
  effects.ring2.position.y = 1.32 + Math.sin(t * 2.3) * 0.03;
  effects.ring2.material.opacity = 0.16 + (awake ? 0.16 : 0);
  effects.motes.forEach((mote, i) => {
    const a = t * (0.7 + i * 0.06) + i * (Math.PI * 2 / 6);
    const radius = 0.55 + (i % 3) * 0.08;
    mote.position.set(Math.cos(a) * radius, 0.7 + Math.sin(a * 1.7 + i) * 0.5 + (awake ? 0.2 : 0), Math.sin(a) * radius * 0.62);
    mote.rotation.y = a; mote.rotation.x = a * 0.7;
    mote.scale.setScalar(0.7 + Math.sin(t * 2 + i) * 0.15);
  });
  effects.wisps.forEach((wisp, i) => {
    const a = t * 1.2 + i * 2.1;
    if (element === 'inferno') {
      wisp.position.set(Math.cos(a) * 0.14 + (i - 1) * 0.14, 0.1 + Math.abs(Math.sin(a)) * 0.2, Math.sin(a) * 0.1);
      wisp.scale.set(1, 1 + Math.sin(t * 9 + i) * 0.2, 1);
      wisp.material.opacity = 0.28;
    } else if (element === 'zephyr') {
      wisp.position.set(Math.cos(a) * 0.4, 0.85 + Math.sin(a) * 0.45, -0.22);
      wisp.scale.set(1.5, 0.45, 0.45);
      wisp.material.opacity = 0.18;
    } else if (element === 'umbra') {
      wisp.position.set(Math.cos(a) * 0.34, 0.32 + Math.sin(a * 1.3) * 0.36, Math.sin(a) * 0.24);
      wisp.scale.setScalar(0.8 + Math.sin(t + i) * 0.2);
      wisp.material.opacity = 0.28;
    } else {
      wisp.position.set(Math.cos(a) * 0.22, 0.45 + i * 0.32 + Math.sin(a) * 0.14, Math.sin(a) * 0.15);
      wisp.scale.set(0.7, 0.8 + Math.sin(t * 1.6 + i) * 0.2, 0.7);
      wisp.material.opacity = 0.14;
    }
    wisp.rotation.y = a;
  });
  effects.slash.visible = slash > 0.02;
  if (slash > 0.02) {
    effects.slash.material.opacity = 0.2 + slash * 0.32;
    effects.slash.scale.setScalar(0.8 + slash * 0.22);
    effects.slash.rotation.z = 0.36 - slash * 0.55;
    effects.slash.rotation.y = -0.7 - slash * 0.35;
  }
  effects.heavy.visible = heavySlash > 0.02;
  if (heavySlash > 0.02) {
    effects.heavy.material.opacity = 0.25 + heavySlash * 0.35;
    effects.heavy.scale.setScalar(0.8 + heavySlash * 0.45);
    effects.heavy.rotation.z = 0.4 - heavySlash * 0.8;
  }
  effects.awaken.visible = awake;
  if (awake) {
    effects.awaken.children.forEach((ring, i) => {
      ring.rotation.z = t * (i ? -1.1 : 0.7);
      ring.scale.setScalar(1 + Math.sin(t * 2.4 + i) * 0.06);
      ring.material.opacity = 0.35 + Math.sin(t * 3 + i) * 0.12;
    });
  }
  effects.auraLight.intensity = lerp(effects.auraLight.intensity, awake ? 2.2 : guarding ? 0.45 : 0.14, 1 - Math.exp(-6 * dt));

  // Hand auras pulse with the element; fingers stay still.
  character.arms.forEach((arm, i) => {
    arm.hand.children.forEach((child) => {
      if (child.name !== 'hand-fx') return;
      child.children.forEach((fx, j) => {
        fx.rotation.z += dt * (0.8 + i * 0.2);
        fx.rotation.y = Math.sin(t * 3 + j) * 0.4;
      });
    });
  });
}
