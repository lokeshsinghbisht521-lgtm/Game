import { sculpt, torso, hairMesh } from './fighter-sculpt.js';
import { batchCostume } from './fighter-batch.js';
import { attachAura } from './fighter-effects.js';
/* Grab3D CC0 skinned humans. See assets/README.md for provenance. */
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from './vendor/three/three.module.js';
import { GLTFLoader } from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/three/examples/jsm/utils/SkeletonUtils.js';

const SOURCES = {
  man: './assets/humans/man-rigged.glb',
  woman: './assets/humans/woman-rigged.glb',
};

const SPEC = {
  inferno: { gender: 'man', height: 1.02, bulk: 1.12 },
  frost: { gender: 'man', height: 1.03, bulk: 0.93 },
  volt: { gender: 'man', height: 1.0, bulk: 0.98 },
  terra: { gender: 'man', height: 1.06, bulk: 1.16 },
  zephyr: { gender: 'woman', height: 1.01, bulk: 0.95 },
  umbra: { gender: 'woman', height: 1.0, bulk: 0.92 },
};

const PALETTE = {
  inferno: {
    skin: 0x5e3a28,
    armor: 0x2a1216,
    plate: 0xa32c1d,
    trim: 0xe8bb63,
    cloth: 0x3c1214,
    cloth2: 0x140c0c,
    glow: 0xff5a1e,
    metal: 0x9a5f31,
    leather: 0x4a2c1d,
    hair: 0x4a2d1c,
  },
  frost: {
    skin: 0xf2d9cb,
    armor: 0x5c7d95,
    plate: 0x9fbad6,
    trim: 0x82caf3,
    cloth: 0x2c5571,
    cloth2: 0x183141,
    glow: 0x7fe9ff,
    metal: 0xd7e7f2,
    leather: 0x35506a,
    hair: 0xe4eef4,
  },
  volt: {
    skin: 0xb78160,
    armor: 0x22385e,
    plate: 0xeef2f6,
    trim: 0xf1c74f,
    cloth: 0x2b4f8f,
    cloth2: 0x17243f,
    glow: 0x4fc3ff,
    metal: 0xe8c76e,
    leather: 0x5a3c26,
    hair: 0x141114,
  },
  terra: {
    skin: 0x5c2f1c,
    armor: 0x3b5328,
    plate: 0x487533,
    trim: 0xd0ab54,
    cloth: 0x3c6630,
    cloth2: 0x22391b,
    glow: 0x8bff9a,
    metal: 0xa8833f,
    leather: 0x5c4227,
    hair: 0x2a6b3a,
  },
  zephyr: {
    skin: 0xf3ddd0,
    armor: 0x86b2af,
    plate: 0xd8efec,
    trim: 0xf2fffd,
    cloth: 0x188d86,
    cloth2: 0x24706e,
    glow: 0x7fffe2,
    metal: 0xcce9e5,
    leather: 0x3d6a68,
    hair: 0xeef4f6,
  },
  umbra: {
    skin: 0xdcc3b8,
    armor: 0x16111d,
    plate: 0x2e2438,
    trim: 0x9a75d8,
    cloth: 0x231a2e,
    cloth2: 0x0d0912,
    glow: 0xa96bff,
    metal: 0x57406e,
    leather: 0x2a2030,
    hair: 0x2a1a3a,
  },
};

/* --- asset loading ------------------------------------------------------- */

const loader = new GLTFLoader();
const sourcePromises = {};
function preload(kind) {
  if (!sourcePromises[kind]) {
    sourcePromises[kind] = new Promise((resolve, reject) => {
      loader.load(SOURCES[kind], (gltf) => resolve(gltf), undefined, reject);
    }).catch((error) => {
      console.error('fighter model failed to load:', kind, error);
      return null;
    });
  }
  return sourcePromises[kind];
}

const geoCache = new Map();
const geo = (key, make) => {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
};
const boxGeo = (w, h, d) => geo('b' + w + h + d, () => new THREE.BoxGeometry(w, h, d));
const sphGeo = (r, s = 14) =>
  geo('s' + r + s, () => new THREE.SphereGeometry(r, s, Math.max(8, Math.round(s * 0.7))));

const torGeo = (r, t, s = 26) => geo('t' + r + t + s, () => new THREE.TorusGeometry(r, t, 8, s));

const octGeo = (r) => geo('o' + r, () => new THREE.OctahedronGeometry(r, 0));

const matCache = new Map();
function mat(color, roughness = 0.8, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0) {
  const key = [color, roughness, metalness, emissive, emissiveIntensity].join('|');
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
    matCache.set(key, m);
  }
  return m;
}
function sideMat(color, roughness = 0.75, metalness = 0.08) {
  const key = 'side' + color + roughness + metalness;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
    matCache.set(key, m);
  }
  return m;
}

function piece(parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  m.rotation.set(...rotation);
  m.scale.set(...scale);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// Paint in bind space so fabric boundaries deform with the skin.
function suit(source, id, c, female) {
  const m = source.clone();
  m.metalness = 0;
  m.roughness = 0.73;
  m.customProgramCacheKey = () => id;
  m.onBeforeCompile = (shader) => {
    for (const key of ['skin', 'cloth', 'cloth2', 'plate', 'leather', 'hair']) {
      shader.uniforms[key] = { value: new THREE.Color(c[key]) };
    }
    shader.vertexShader =
      'varying vec3 rest;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrest = position * ' + (female ? '1.07143' : '1.0') + ';',
      );
    shader.fragmentShader =
      `
      varying vec3 rest;
      uniform vec3 skin, cloth, cloth2, plate, leather, hair;
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float y=rest.y, x=abs(rest.x);
      vec3 base=diffuseColor.rgb;
      float l=dot(base,vec3(.3,.6,.1));
      bool arm=x>.19+max(0.,1.28-y)*.21;
      vec3 tint=cloth2;
      if(y>1.49 || (y>1.42 && x<.09)) {
        diffuseColor.rgb=base*skin*vec3(1.35,1.65,1.85);
        float eye=exp(-pow(abs(x-.033)/.016,2.)-pow(abs(y-${female ? '1.632' : '1.648'})/.008,2.));
        diffuseColor.rgb+=vec3(.065,.058,.048)*eye;
        ${id === 'umbra' ? 'diffuseColor.rgb*=vec3(.36,.31,.5);' : ''}
        ${id === 'terra' ? 'diffuseColor.rgb*=1.+.063*sin(780.*y)*smoothstep(.046,.076,x);' : ''}
        ${
          ['zephyr', 'frost', 'terra', 'inferno', 'volt', 'umbra'].includes(id)
            ? `
          if(y>1.725 || (y>1.57 && (rest.z<.04 || x>.084) && l<.07))
            diffuseColor.rgb=hair*(.46+5.*l);`
            : ''
        }
        ${
          id === 'inferno' || id === 'terra'
            ? `
          float jaw = 1.564 + .71*x + .001*sin(x*1381.);
          if(y>1.535 && y<jaw && rest.z>.055)
            ${id === 'terra' ? 'diffuseColor.rgb=mix(vec3(.07,.2,.085),diffuseColor.rgb,smoothstep(jaw-.012,jaw,y));' : 'diffuseColor.rgb*=mix(.16,1.,smoothstep(jaw-.011,jaw,y));'}
        `
            : ''
        }
      } else {
        if(y<.172) tint=${id === 'volt' ? 'leather' : 'plate'};
        else if(y<.5) tint=${id === 'umbra' ? 'cloth2' : 'plate'};
        else if(!arm && y<1. && y>.5) tint=${id === 'frost' ? 'plate' : 'cloth2'};
        else if(arm && y>.77) tint=${id === 'volt' ? '(y<1.01?leather:cloth2)' : id === 'zephyr' || id === 'terra' ? 'skin' : 'cloth'};
        else if(y>1.) tint=${id === 'terra' ? 'skin' : 'cloth'};
        diffuseColor.rgb=tint*(.62+1.7*l);
        ${id === 'terra' || id === 'zephyr' ? 'if(arm && y>.77 && y<1.34) diffuseColor.rgb=base*skin*1.6;' : ''}
        ${id === 'terra' ? 'if(y<.5 || (arm && y>1.0)) diffuseColor.rgb=skin*(.82+.35*l);' : ''}
      }
    `,
      );
  };
  return m;
}

const V = THREE.Vector3;
function strand(parent, material, coords, radius) {
  const path = new THREE.CatmullRomCurve3(coords.map((p) => new V(...p)));
  return piece(
    parent,
    geo(JSON.stringify([coords, radius]), () => new THREE.TubeGeometry(path, 6, radius, 4)),
    material,
  );
}

// Elliptical sections, with a lowered front point for overlapping armour.
function shell(parent, material, rows, arc = Math.PI * 2) {
  const cloth = parent.userData.cloth;
  const breast = rows[0][0] === -0.022;
  const geometry = geo(JSON.stringify([rows, arc, cloth]), () => {
    const vertices = [],
      indices = [];
    rows.forEach(([y, w, d, drop = 0], j) => {
      for (let i = 0; i <= 14; i++) {
        const a = arc * (i / 14 - 0.5);
        const fold = cloth ? 0.014 * Math.cos(a * 14) * Math.min(1, Math.abs(y) * 4) : 0;
        const sin = Math.sin(a),
          cos = Math.cos(a);
        const ridge = breast
          ? 0.023 * Math.cos(5 * a) * Math.max(cos, 0) * Math.sin((j * Math.PI) / (rows.length - 1))
          : 0;
        vertices.push(
          (w + fold) * sin,
          y - drop * (1 - Math.abs(sin)) + fold * 0.6,
          (d + fold) * cos + ridge,
        );
        const n = j * 15 + i;
        if (i && j) indices.push(n - 16, n - 15, n, n - 16, n, n - 1);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  });
  return piece(parent, geometry, material);
}

const halos = new Map();
function aura(color) {
  if (!halos.has(color)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d'),
      gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.43, '#ffffff66');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    halos.set(
      color,
      new THREE.SpriteMaterial({
        color,
        map: new THREE.CanvasTexture(canvas),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
  }
  return halos.get(color);
}

function dress(f) {
  const { bones, element: id, model } = f,
    c = PALETTE[id];
  const female = SPEC[id].gender === 'woman',
    earth = id === 'terra',
    ice = id === 'frost',
    wind = id === 'zephyr',
    shadow = id === 'umbra',
    bolt = id === 'volt',
    fire = id === 'inferno';
  const trim = sideMat(c.trim, 0.28, 0.44),
    metal = sideMat(c.plate, 0.32, 0.38),
    dark = sideMat(c.armor, 0.5, 0.26),
    fabric = sideMat(ice ? 0xf3f8fc : fire ? 0xa91f17 : c.cloth),
    glow = mat(c.glow, 0.4, 0, c.glow, 1.8),
    red = sideMat(0xb2261a, 0.34, 0.3),
    silver = sideMat(0xdfeaf4, 0.26, 0.62),
    leather = sideMat(c.leather, 0.82, 0.04);
  // Convert metre-based costume coordinates into each joint's local bind frame.
  model.updateMatrixWorld(true);
  function anchor(name, x = 0, y = 0, z = 0) {
    const g = new THREE.Group(),
      b = bones[name];
    b.getWorldPosition(g.position);
    g.scale.setScalar(female ? 0.934 : 1);
    g.position.addScaledVector(new V(x, y, z), g.scale.x);
    b.attach(g);
    return g;
  }
  const body = anchor('Spine01', 0, 0, 0.019),
    belt = anchor('Hips', 0, 0.012, 0.02);
  if (female) body.scale.x *= 0.88;
  for (let i = 0; i < 3; i++) {
    const y = -0.19 + i * 0.061,
      w = 0.178 + i * 0.009;
    if (!earth) {
      shell(body, shadow ? dark : fire ? (i === 2 ? red : dark) : i === 2 ? metal : wind ? fabric : dark, [
        [y, w, 0.143, 0.038],
        [y + 0.085, w + 0.005, 0.15, 0.028],
      ]);
      shell(body, trim, [
        [y, w + 0.002, 0.145, 0.038],
        [y + 0.008, w + 0.002, 0.146, 0.038],
      ]);
    }
  }
  if (!earth) {
    shell(body, wind ? fabric : fire ? dark : metal, [
      [-0.022, 0.201, 0.158, 0.066],
      [0.023, 0.218, 0.172, 0.047],
      [0.078, 0.233, 0.181, 0.025],
      [0.126, 0.226, 0.17, 0.011],
      [0.165, 0.218, 0.151],
      [0.222, 0.095, 0.106],
    ]);
    shell(body, trim, [
      [-0.024, 0.204, 0.161, 0.066],
      [-0.01, 0.211, 0.167, 0.066],
    ]);
    if (fire) {
      // Gold filigree scrolls, glowing chest flame and recessed vents.
      for (const s of [-1, 1]) {
        strand(body, trim, [[s * 0.02, 0.05, 0.193], [s * 0.075, 0.06, 0.181], [s * 0.13, 0.1, 0.152], [s * 0.165, 0.13, 0.12]], 0.007);
        strand(body, trim, [[s * 0.03, 0.03, 0.195], [s * 0.09, 0.005, 0.178], [s * 0.15, 0.025, 0.14]], 0.006);
        strand(body, glow, [[s * 0.02, 0.045, 0.198], [s * 0.06, 0.075, 0.19], [s * 0.1, 0.1, 0.168], [s * 0.128, 0.142, 0.14]], 0.008);
        for (let v = 0; v < 3; v++)
          piece(body, boxGeo(0.042, 0.012, 0.018), mat(0x0a0607), [s * (0.158 + (v % 2) * 0.012), 0.02 - v * 0.026, 0.142 - v * 0.006], [0.1, s * 0.62, 0]);
      }
      // Large glowing flame crest at the sternum.
      piece(body, octGeo(0.085), glow, [0, 0.07, 0.196], [0, 0, 0], [0.62, 1.35, 0.38]);
      piece(body, octGeo(0.042), glow, [0, 0.13, 0.186], [0, 0, 0], [0.62, 1.5, 0.3]);
      for (const s of [-1, 1]) {
        piece(body, octGeo(0.04), trim, [s * 0.045, 0.055, 0.199], [0, 0, s * -0.6], [0.6, 1.5, 0.34]);
        piece(body, octGeo(0.026), glow, [s * 0.05, 0.052, 0.203], [0, 0, s * -0.6], [0.6, 1.4, 0.28]);
      }
    }
    if (ice) {
      // High collar and silver filigree scrolls.
      shell(body, metal, [
        [0.15, 0.1, 0.1],
        [0.2, 0.118, 0.112],
        [0.236, 0.116, 0.108],
      ], 3.4);
      shell(body, silver, [
        [0.222, 0.121, 0.113],
        [0.238, 0.118, 0.11],
      ], 3.4);
      for (const s of [-1, 1]) {
        strand(body, silver, [[s * 0.02, 0.095, 0.192], [s * 0.07, 0.112, 0.176], [s * 0.105, 0.148, 0.138], [s * 0.165, 0.16, 0.092]], 0.006);
        strand(body, silver, [[s * 0.035, 0.07, 0.192], [s * 0.085, 0.055, 0.174], [s * 0.135, 0.078, 0.146], [s * 0.18, 0.06, 0.094]], 0.0055);
        strand(body, silver, [[s * 0.03, 0.045, 0.192], [s * 0.06, 0.02, 0.188], [s * 0.1, 0.01, 0.166], [s * 0.15, -0.01, 0.13]], 0.005);
        piece(body, octGeo(0.024), glow, [s * 0.075, 0.11, 0.186], [0, 0, s * 0.4], [0.7, 1.4, 0.4]);
      }
      // Ice crystal pendant at the collar.
      piece(body, octGeo(0.05), trim, [0, 0.135, 0.19], [0, 0, 0], [0.55, 1.5, 0.4]);
      piece(body, octGeo(0.038), glow, [0, 0.135, 0.196], [0, 0, 0], [0.5, 1.6, 0.35]);
    }
    if (bolt) {
      // Gold scroll trim and glowing electric-blue amplifier nodes.
      for (const s of [-1, 1]) {
        strand(body, trim, [[s * 0.02, 0.1, 0.188], [s * 0.08, 0.095, 0.172], [s * 0.14, 0.13, 0.13]], 0.008);
        piece(body, octGeo(0.032), glow, [s * 0.078, 0.105, 0.178], [0, 0, s * 0.3], [0.8, 1.35, 0.45]);
        piece(body, octGeo(0.02), mat(0xffffff, 0.3, 0, 0xd8f3ff, 2.2), [s * 0.078, 0.105, 0.186], [0, 0, s * 0.3], [0.6, 1.2, 0.3]);
      }
      piece(body, octGeo(0.034), trim, [0, 0.14, 0.176], [0, 0, Math.PI / 4], [0.8, 1.2, 0.4]);
      piece(body, octGeo(0.02), glow, [0, 0.14, 0.186], [0, 0, Math.PI / 4], [0.8, 1.2, 0.3]);
    }
  }
  if (earth) {
    shell(belt, leather, [
      [-0.078, 0.212, 0.166],
      [0.068, 0.2, 0.154],
    ]);
    for (const y of [-0.08, 0.06])
      shell(belt, trim, [
        [y, 0.214, 0.168],
        [y + 0.014, 0.214, 0.168],
      ]);
    const stone = mat(0x8d9289, 0.82, 0.08);
    for (const a of [-1.15, -0.58, 0.58, 1.15])
      piece(belt, octGeo(0.042), stone, [Math.sin(a) * 0.19, -0.004, Math.cos(a) * 0.158], [0, 0, 0], [0.95, 1.15, 0.38]);
  } else {
    shell(belt, dark, [
      [-0.045, 0.205, 0.159],
      [0.05, 0.196, 0.15],
    ]);
    for (const y of [-0.04, 0.043])
      shell(belt, trim, [
        [y, 0.206, 0.161],
        [y + 0.009, 0.206, 0.161],
      ]);
  }
  function gem(g, y, z, r) {
    piece(g, octGeo(r), trim, [0, y, z], [0, 0, 0], [0.78, 1.2, 0.5]);
    piece(g, octGeo(r * 0.66), glow, [0, y, z + r * 0.31], [0, 0, 0], [0.75, 1.25, 0.5]);
  }
  gem(belt, 0, 0.164, earth ? 0.086 : 0.05);
  if (earth) {
    strand(
      body,
      trim,
      [
        [-0.137, 0.212, 0.064],
        [-0.123, 0.125, 0.146],
        [0, 0.041, 0.199],
        [0.124, 0.125, 0.146],
        [0.137, 0.212, 0.064],
      ],
      0.009,
    );
  }
  if (!earth) gem(body, 0.054, 0.181, 0.045);
  for (const s of [-1, 1]) {
    const side = s === 1 ? 'Left' : 'Right';
    strand(
      body,
      earth ? dark : trim,
      [
        [s * 0.138, 0.207, 0.075],
        [s * 0.11, 0.142, 0.151],
        [s * 0.07, 0.075, 0.18],
        [0, 0.024, 0.189],
      ],
      earth ? 0.014 : 0.009,
    );
    if (!earth) {
      // Raised seams curve around each half of the breastplate.
      for (let n = 0; n < 2; n++) {
        const dy = n * 0.036;
        strand(
          body,
          n ? dark : trim,
          [
            [s * 0.188, 0.128 - dy, 0.104],
            [s * 0.153, 0.095 - dy, 0.133],
            [s * 0.117, 0.062 - dy, 0.15],
            [s * 0.082, 0.036 - dy, 0.17],
            [s * 0.034, 0.014 - dy, 0.19],
          ],
          n ? 0.004 : 0.005,
        );
      }
    }
    const shoulder = anchor(side + 'Arm');
    // Terra carries one massive pauldron on the LEFT shoulder only.
    for (let i = 0; i < (ice || fire ? 2 : 1) && !(earth && s === -1); i++) {
      const g = new THREE.Group();
      shoulder.add(g);
      g.position.set(s * i * 0.034, -i * 0.064, 0.017);
      g.rotation.z = -s * (ice ? 0.62 : earth ? 0.42 : 0.24);
      if (fire) {
        g.scale.set(1.2, 1.16, 1.2);
        shell(g, red, [
          [-0.046, 0.152, 0.168],
          [0.005, 0.154, 0.162],
          [0.056, 0.136, 0.154],
          [0.094, 0.088, 0.108],
          [0.12, 0.014, 0.019],
        ]);
        // Thick ornate gold rim and ridge.
        shell(g, trim, [
          [-0.05, 0.155, 0.171],
          [-0.016, 0.157, 0.172],
        ]);
        for (const d of [-1, 1])
          strand(g, trim, [[d * 0.09, 0.05, 0.085], [d * 0.05, 0.075, 0.132], [0, 0.086, 0.15]], 0.009);
        shell(g, dark, [
          [0.078, 0.1, 0.12],
          [0.108, 0.05, 0.066],
        ]);
      } else if (earth) {
        g.scale.set(1.34, 1.3, 1.34);
        g.position.z = 0.006;
        shell(g, metal, [
          [-0.046, 0.152, 0.168],
          [0.005, 0.154, 0.162],
          [0.056, 0.136, 0.154],
          [0.094, 0.088, 0.108],
          [0.12, 0.014, 0.019],
        ]);
        shell(g, trim, [
          [-0.05, 0.155, 0.171],
          [-0.022, 0.157, 0.172],
        ]);
        // Gold vine and leaf inlay across the green stone.
        for (const d of [-1, 1]) {
          strand(g, trim, [[d * 0.11, 0.01, 0.1], [d * 0.07, 0.05, 0.14], [0, 0.072, 0.156], [0, 0.1, 0.09]], 0.009);
          piece(g, octGeo(0.03), trim, [d * 0.075, 0.032, 0.13], [0, 0, d * 0.5], [0.6, 1.3, 0.5]);
        }
      } else {
        if (ice) g.scale.set(0.84, 0.8, 0.84);
        if (wind) { g.scale.set(0.64, 0.6, 0.72); g.rotation.x = -0.52; g.position.z = -0.028; g.position.y = -0.014; }
        shell(g, fire ? dark : wind ? sideMat(0xb4ced6, 0.28, 0.55) : metal, [
          [-0.043, 0.139, 0.154],
          [0.005, 0.141, 0.149],
          [0.051, 0.126, 0.143],
          [0.088, 0.082, 0.102],
          [ice ? 0.145 : 0.116, 0.014, 0.019],
        ]);
        shell(g, wind ? sideMat(0x8fb6c2, 0.3, 0.5) : trim, [
          [-0.046, 0.142, 0.156],
          [wind ? -0.032 : -0.029, 0.143, 0.158],
        ]);
        if (ice) strand(g, silver, [[-0.09, 0.03, 0.1], [0, 0.065, 0.146], [0.09, 0.03, 0.1]], 0.007);
        if (bolt) piece(g, octGeo(0.028), glow, [s * 0.05, 0.02, 0.128], [0, 0, 0], [1, 1.2, 0.5]);
      }
    }
    strand(
      body,
      trim,
      [
        [s * 0.193, 0.118, 0.106],
        [s * 0.131, 0.066, 0.154],
        [s * 0.09, 0.019, 0.17],
        [s * 0.022, -0.048, 0.167],
      ],
      0.005,
    );
    if (shadow)
      strand(
        body,
        dark,
        [
          [s * 0.172, 0.15, 0.118],
          [0, 0.05, 0.193],
          [-s * 0.15, -0.125, 0.128],
        ],
        0.018,
      );
    if (shadow && s === 1) {
      // Silver corset lacing across the black tooled leather.
      for (let k = 0; k < 5; k++) {
        const y = 0.128 - k * 0.034;
        strand(body, silver, [[-0.05, y, 0.186], [0, y - 0.014, 0.194], [0.05, y - 0.02, 0.176]], 0.0045);
        strand(body, silver, [[0.05, y, 0.186], [0, y - 0.014, 0.194], [-0.05, y - 0.02, 0.176]], 0.0045);
      }
      for (const y of [-0.03, 0.06, 0.148]) piece(body, boxGeo(0.042, 0.022, 0.014), silver, [0, y, 0.192]);
    }
    if (bolt || shadow) {
      piece(belt, boxGeo(0.088, 0.05, 0.061), dark, [s * 0.134, 0.032, 0.13], [0, s * 0.54, 0]);
      piece(belt, octGeo(0.012), trim, [s * 0.149, 0.016, 0.163]);
    }
    if (bolt || shadow)
      piece(belt, boxGeo(0.085, 0.102, 0.055), bolt ? trim : mat(c.leather), [s * 0.134, 0, 0.128], [0, s * 0.54, 0]);
    if (bolt) piece(belt, boxGeo(0.07, 0.036, 0.02), mat(0xb8892e, 0.36, 0.55), [s * 0.134, 0.032, 0.156], [0, s * 0.54, 0]);
    const cuff = anchor(side + 'ForeArm', s * 0.076, -0.1, 0.049);
    cuff.quaternion.multiply(
      new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), new V(-s * 0.15, 0.18, -0.1).normalize()),
    );
    if (fire) cuff.scale.multiplyScalar(1.14);
    if (shadow) cuff.scale.multiplyScalar(0.94);
    shell(cuff, bolt ? dark : metal, [
      [-0.115, 0.055, 0.055],
      [0.07, 0.084, 0.083],
      [0.11, 0.087, 0.085, 0.02],
    ]);
    if (fire) {
      for (const d of [-1, 1])
        strand(cuff, glow, [[d * 0.03, -0.105, 0.056], [d * 0.052, -0.01, 0.086], [d * 0.04, 0.068, 0.09]], 0.005);
      piece(cuff, octGeo(0.026), glow, [0, 0.07, 0.088], [0, 0, 0], [1, 1.3, 0.4]);
    }
    if (bolt) {
      piece(cuff, octGeo(0.022), glow, [0, 0.02, 0.082], [0, 0, 0], [1, 1.4, 0.5]);
      strand(cuff, glow, [[-0.04, 0.0, 0.076], [0, 0.045, 0.086], [0.045, 0.005, 0.076]], 0.005);
    }
    if (ice) strand(cuff, silver, [[-0.07, -0.04, 0.045], [0, 0.01, 0.09], [0.07, 0.05, 0.05], [0, 0.085, 0.086]], 0.006);
    for (const y of [-0.103, 0.077])
      shell(cuff, trim, [
        [y, y < 0 ? 0.061 : 0.089, y < 0 ? 0.061 : 0.089],
        [y + 0.014, y < 0 ? 0.061 : 0.089, y < 0 ? 0.061 : 0.089],
      ]);
    if (earth && s === 1) {
      const upper = anchor(side + 'Arm', s * 0.045, -0.1, 0.005);
      upper.rotateZ(s * 0.42);
      shell(upper, trim, [
        [-0.028, 0.086, 0.09],
        [0.012, 0.093, 0.092],
      ]);
    }
    const shin = anchor(side + 'Leg', s * 0.01, -0.2, -0.02);
    if (earth) {
      // Bare legs: only leather straps and a gold vine band at the ankle.
      shell(shin, leather, [
        [-0.204, 0.067, 0.079],
        [-0.15, 0.075, 0.087],
      ]);
      for (const y of [-0.2, -0.165])
        shell(shin, trim, [
          [y, 0.07, 0.082],
          [y + 0.01, 0.073, 0.085],
        ]);
      strand(shin, trim, [[-0.05, -0.18, 0.07], [0, -0.155, 0.098], [0.05, -0.18, 0.07], [0, -0.205, 0.07], [-0.05, -0.18, 0.07]], 0.005);
    } else {
      shell(shin, shadow ? dark : metal, [
        [-0.206, 0.076, 0.09],
        [-0.05, 0.089, 0.103],
        [0.12, 0.101, 0.11],
        [0.18, 0.095, 0.114, -0.043],
      ]);
      shell(shin, trim, [
        [0.157, 0.1, 0.116, -0.043],
        [0.176, 0.099, 0.117, -0.043],
      ]);
      for (const direction of [-1, 1]) {
        strand(
          shin,
          trim,
          [
            [0, -0.143, 0.095],
            [direction * 0.048, 0.021, 0.096],
            [direction * 0.073, 0.14, 0.081],
          ],
          0.005,
        );
      }
      if (bolt) {
        piece(shin, octGeo(0.028), glow, [0, -0.08, 0.1], [0, 0, 0], [0.9, 1.4, 0.4]);
        piece(shin, octGeo(0.018), glow, [0, 0.03, 0.104], [0, 0, 0], [0.9, 1.4, 0.4]);
      } else gem(shin, 0.131, 0.113, 0.031);
    }
    const foot = anchor(side + 'Foot', 0, -0.1, 0.066);
    if (earth) {
      for (const z of [0.018, 0.086])
        strand(
          foot,
          mat(c.leather),
          [
            [-0.065, 0, z],
            [0, 0.065, z],
            [0.065, 0, z],
          ],
          0.015,
        );
      strand(
        foot,
        trim,
        [
          [0, 0.03, 0.132],
          [0, 0.07, 0.066],
          [0, 0.097, 0],
        ],
        0.009,
      );
    } else
      piece(
        foot,
        sphGeo(0.092),
        bolt ? metal : dark,
        [0, 0.044, 0],
        [0, s * 0.28, 0],
        [0.93, 0.7, 1.71],
      );
    piece(foot, sphGeo(0.1), bolt ? trim : dark, [0, 0, 0], [0, s * 0.28, 0], [0.83, 0.29, 1.6]);
    if (!bolt && !earth) {
      if (s === 1 && (fire || ice)) {
        const panel = anchor('Hips', 0, -0.02, 0.11);
        panel.userData.cloth = true;
        panel.userData.rest = panel.quaternion.clone();
        f.tails.push(panel);
        const end = ice ? -0.56 : -0.34;
        shell(
          panel,
          ice ? metal : dark,
          [
            [end, 0.31, ice ? 0.254 : 0.215, 0.078],
            [-0.09, 0.244, 0.176],
            [-0.02, 0.195, 0.077],
          ],
          0.78,
        );
        shell(
          panel,
          trim,
          [
            [end, 0.312, ice ? 0.257 : 0.218, 0.078],
            [end + 0.014, 0.311, ice ? 0.257 : 0.218, 0.078],
          ],
          0.78,
        );
      }
      const skirt = anchor('Hips', 0, 0, 0.018);
      skirt.userData.cloth = true;
      skirt.rotation.y = s * (shadow || wind ? 1.65 : 1.05);
      const length = ice ? 0.52 : wind || shadow ? 0.65 : 0.32;
      shell(
        skirt,
        fabric,
        [
          [-length, 0.347, ice ? 0.292 : 0.258, 0.095],
          [-0.135, 0.268, ice ? 0.243 : 0.208, 0.03],
          [-0.021, 0.207, 0.158],
        ],
        1.66,
      );
      shell(
        skirt,
        trim,
        [
          [-length, 0.35, ice ? 0.295 : 0.26, 0.095],
          [0.014 - length, 0.348, ice ? 0.295 : 0.261, 0.095],
        ],
        1.66,
      );
      skirt.userData.rest = skirt.quaternion.clone();
      f.tails.push(skirt);
    }
    if (ice || shadow || wind) {
      const cape = anchor('Spine', s * 0.08, 0, -0.095);
      cape.userData.cloth = true;
      cape.rotation.y = Math.PI + s * 0.41;
      shell(
        cape,
        fabric,
        [
          [wind ? -1.16 : shadow ? -1.04 : -0.63, 0.33, 0.255, 0.1],
          [-0.3, 0.224, 0.133],
          [0.055, 0.126, 0.028],
        ],
        wind ? 0.51 : 1.85,
      );
      // Frost: white cape outside, ice-blue lining inside.
      if (ice)
        shell(
          cape,
          sideMat(0xa9d4ef, 0.6, 0.05),
          [
            [-0.635, 0.316, 0.246, 0.1],
            [-0.3, 0.212, 0.126],
            [0.055, 0.118, 0.022],
          ],
          1.72,
        );
      cape.userData.rest = cape.quaternion.clone();
      f.tails.push(cape);
    }
    const hand = anchor(side + 'Hand', s * 0.034, -0.047, 0.017);
    hand.userData.size = hand.scale.x;
    f.fx.push(hand);
    const halo = new THREE.Sprite(aura(c.glow));
    halo.scale.setScalar(0.36);
    hand.add(halo);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3,
        x = 0.076 * Math.cos(a),
        z = 0.081 * Math.sin(a);
      if (fire || shadow) {
        strand(
          hand,
          i % 2 ? glow : mat(c.glow),
          [
            [x, -0.069, z],
            [x * 1.27, 0.024, z],
            [x * 0.77, 0.113, z],
            [x * 1.22, 0.171 + 0.042 * Math.sin(i), z],
          ],
          0.014,
        );
      } else if (wind || earth) {
        if (i < 3)
          piece(hand, torGeo(0.12 + i * 0.014, 0.004), glow, [0, (i - 1) * 0.052, 0], [1.14, i * 0.38, 0]);
      } else if (bolt) {
        strand(
          hand,
          glow,
          [
            [x, -0.06, z],
            [x * 1.4, 0.05, z],
            [x * 0.7, 0.09, z],
            [x * 1.25, 0.21, z],
          ],
          0.004,
        );
      } else
        piece(
          hand,
          octGeo(0.042),
          i % 2 ? glow : metal,
          [x, 0.035, z],
          [z * 5, 0, -x * 5],
          [0.64, ice ? 2.25 : 3.4, 0.67],
        );
    }
  }
  if (earth) {
    for (let i = -3; i <= 3; i++) {
      const leaf = anchor('Hips', 0, -0.033, 0.026);
      leaf.rotation.y = i * 0.48;
      leaf.userData.cloth = true;
      const h = -0.35 + 0.043 * Math.abs(i);
      shell(
        leaf,
        i % 2 ? dark : fabric,
        [
          [h, 0.33, 0.315, 0.095],
          [-0.147, 0.31, 0.267, 0.027],
          [-0.01, 0.21, 0.17],
        ],
        0.48,
      );
      strand(
        leaf,
        trim,
        [
          [0, 0, 0.184],
          [0, -0.176, 0.273],
          [0, h - 0.09, 0.317],
        ],
        0.004,
      );
      leaf.userData.rest = leaf.quaternion.clone();
      f.tails.push(leaf);
    }
    const rune = mat(0x154028);
    strand(
      belt,
      rune,
      [
        [-0.026, 0, 0.226],
        [0, 0.044, 0.231],
        [0.026, 0, 0.226],
        [0, -0.04, 0.231],
        [-0.026, 0, 0.226],
      ],
      0.006,
    );
  }
  if (wind) {
    for (const s of [-1, 1]) {
      const scarf = anchor('Spine', s * 0.125, -0.11, -0.085);
      scarf.userData.cloth = true;
      scarf.rotation.y = s * 0.52;
      const rows = [];
      for (let i = 24; i >= 0; i--) {
        const t = i / 24;
        rows.push([
          0.022 - 0.8 * t,
          0.066 + 0.03 * Math.sin(Math.PI * t),
          0.03 + 0.38 * t + 0.085 * Math.sin(t * 7.5),
          0.034 * t,
        ]);
      }
      shell(scarf, sideMat(0x8fe6dd, 0.72, 0.04), rows, 0.72);
      scarf.userData.rest = scarf.quaternion.clone();
      f.tails.push(scarf);
    }
  }
  const head = anchor('Head', 0, 0, 0.016);
  if (bolt) {
    for (const s of [-1, 1])
      piece(head, sphGeo(0.013, 10), mat(c.trim, 0.24, 0.7), [s * 0.09, -0.012, 0.012]);
  }
  if (shadow) {
    const hood = sideMat(0x3b1c57);
    shell(
      head,
      hood,
      [
        [-0.105, 0.196, 0.172],
        [0.04, 0.164, 0.16],
        [0.16, 0.152, 0.158],
        [0.24, 0.122, 0.14],
        [0.288, 0.072, 0.1],
        [0.312, 0.02, 0.03],
      ],
      4.7,
    ).rotation.y = Math.PI;
    // The front brim overhangs the brow so the face sits in shadow.
    shell(head, hood, [
      [0.222, 0.126, 0.15, 0.012],
      [0.268, 0.106, 0.146, 0.006],
      [0.302, 0.056, 0.1],
      [0.315, 0.012, 0.03],
    ], 2.3);
    for (const s of [-1, 1]) {
      strand(
        head,
        hood,
        [
          [s * 0.132, -0.07, 0.08],
          [s * 0.118, 0.09, 0.118],
          [s * 0.088, 0.212, 0.118],
          [0, 0.276, 0.082],
        ],
        0.013,
      );
      // Violet trim along the hood opening.
      strand(
        head,
        mat(c.trim, 0.42, 0.18),
        [
          [s * 0.14, -0.068, 0.084],
          [s * 0.126, 0.092, 0.123],
          [s * 0.096, 0.214, 0.123],
          [0, 0.281, 0.086],
        ],
        0.006,
      );
    }
  }

  if (earth) {
    // Full green beard along the jaw and cheeks.
    for (let i = -14; i <= 14; i++) {
      const a = i * 0.09;
      strand(head, mat(0x1f5530), [
        [0.09 * Math.sin(a), 0.03, 0.068 * Math.cos(a) + 0.002],
        [0.096 * Math.sin(a), 0.006, 0.076 * Math.cos(a) + 0.004],
        [0.074 * Math.sin(a), -0.016, 0.07 * Math.cos(a) + 0.006],
      ], 0.0115);
      if (Math.abs(i) < 10)
        strand(head, mat(0x2a6b3a), [
          [0.064 * Math.sin(a), -0.006, 0.08 * Math.cos(a) + 0.004],
          [0.042 * Math.sin(a), -0.02, 0.08 * Math.cos(a) + 0.004],
          [0.026 * Math.sin(a), -0.036, 0.068 * Math.cos(a) + 0.004],
        ], 0.0105);
    }
  }
  // Hair is merged into the head batch and does not cast a second shadow pass.
  piece(
    head,
    geo('hair-' + id, () => hairMesh(id, c.hair)),
    mat(c.hair),
  ).castShadow = false;
  if (earth) piece(body, geo('torso', torso), mat(c.skin));
  if (earth) {
    for (let i = -10; i <= 10; i++) {
      const a = i * 0.13;
      strand(
        head,
        mat(0x261912),
        [
          [0.077 * Math.sin(a), 0.046 + 0.035 * Math.abs(a), 0.085 * Math.cos(a)],
          [0.075 * Math.sin(a), 0.012, 0.096 * Math.cos(a)],
          [0.047 * Math.sin(a), -0.048 + 0.027 * Math.abs(a) + 0.004 * Math.sin(i * 9), 0.085 * Math.cos(a)],
        ],
        0.007,
      );
    }
  }
}

export function createFighter(element) {
  if (!Object.hasOwn(SPEC, element)) element = 'inferno';
  const spec = SPEC[element];
  const f = { element, root: new THREE.Group(), bones: {}, fx: [], tails: [], ready: false, fall: 0 };
  preload(spec.gender).then((asset) => {
    if (!asset || f.disposed) return;
    const model = (f.model = cloneSkinned(asset.scene));
    model.traverse((o) => {
      if (o.isBone) f.bones[o.name] = o;
      if (o.isMesh) {
        f.skin = o;
        o.geometry = sculpt(o.geometry, element, spec.gender === 'woman');
        o.material = f.material = suit(o.material, element, PALETTE[element], spec.gender === 'woman');
        o.frustumCulled = false;
        o.castShadow = true;
      }
    });
    dress(f);
    batchCostume(f, f.skin);
    attachAura(f);
    // Batch the remaining magic strands by wrist and material.
    const groups = new Map();
    model.traverse((o) => {
      if (!o.isMesh || !f.fx.includes(o.parent)) return;
      const key = o.parent.uuid + o.material.uuid;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    });
    for (const locks of groups.values()) {
      if (locks.length < 2) continue;
      const parent = locks[0].parent;
      const merged = geo(element + locks.map((o) => o.geometry.uuid).join(), () =>
        mergeGeometries(
          locks.map((o) => {
            o.updateMatrix();
            return o.geometry.clone().applyMatrix4(o.matrix);
          }),
        ),
      );
      parent.remove(...locks);
      piece(parent, merged, locks[0].material).castShadow = false;
    }
    const scale = (4.1 * spec.height) / (spec.gender === 'woman' ? 1.68 : 1.8);
    model.scale.set(scale * spec.bulk, scale, scale);
    f.root.add(model);
    f.rest = Object.values(f.bones).map((b) => [b, b.quaternion.clone()]);
    f.mixer = new THREE.AnimationMixer(model);
    for (const clip of asset.animations) f[clip.name] = f.mixer.clipAction(clip).play();
    f.ready = true;
  });
  return f;
}

// Rotate around the character's axes, independent of each bone's local roll.
const axis = new V(),
  q = new THREE.Quaternion(),
  parentQ = new THREE.Quaternion();
function turn(b, x, y, z) {
  b.parent.getWorldQuaternion(parentQ);
  axis.set(x, y, z);
  const angle = axis.length();
  if (!angle) return;
  axis.normalize().applyQuaternion(parentQ.invert());
  b.quaternion.premultiply(q.setFromAxisAngle(axis, angle));
}

const STYLE = { terra: 0.88, volt: 1.08, zephyr: 1.12, umbra: 1.04, frost: 0.96, inferno: 1 };
export function updateFighter(f, state, t, dt) {
  if (!f.ready) return;
  const { bones: b, model } = f;
  const speed = Math.hypot(state.vx || 0, state.vz || 0),
    air = state.y > 0.04,
    ko = state.hp <= 0;
  const move = air || ko ? 0 : Math.min(1, speed / 1.8),
    run = THREE.MathUtils.clamp((speed - 4) / 3, 0, 1);
  const hit = (ko ? 1 - f.fall : 1) * Math.min(1, (state.flash || 0) / (state.flash < 1 ? 0.3 : 5)),
    guard = Boolean(state.guard) && !ko;
  const key = state.move?.key || '';
  const power = ko
    ? 0
    : Math.sin(
        Math.PI * 0.5 * Math.min(1, Math.max((state.attackPose || 0) / 3.5, (state.heavyPose || 0) / 6)),
      );
  const limb =
    { light: 1, right: 2, kick: 3, heavy: 4, ultimate: 2, skill: 1 }[key] || Number(key.slice(-1)) || 0;
  const kick = limb >= 3 ? power : 0;
  const reach = STYLE[f.element];
  const grab = state.grabbing || state.grabbed;
  const grip = grab ? Math.min(1, state.gripAge / 14) : 0;
  const twist = grab ? (grab === 'throw1' ? 1 : -1) * grip : 0;
  const grabber = state.grabbing ? 1 : 0,
    victim = state.grabbed ? 1 : 0;
  const low = key.startsWith('low'),
    rising = key.startsWith('ws');
  const crouch = state.crouch ? 1 : rising ? 1 - power : 0;
  const jab = limb === 1 && !grab ? power : 0,
    heavy = limb === 2 && !grab ? power : 0;
  const slip = key.startsWith('ss') ? state.side * power : state.step ? state.side * 0.7 : 0;
  for (const [bone, rest] of f.rest) bone.quaternion.copy(rest);
  f.walk.setEffectiveWeight(move * (1 - run));
  f.run.setEffectiveWeight(move * run);
  f.mixer.update(dt);
  // Preserve unchanged clip tracks for the mixer before applying pose offsets.
  for (const [bone, rest] of f.rest) rest.copy(bone.quaternion);
  f.fall = ko ? Math.min(1, f.fall + dt * 3) : 0;
  model.rotation.x = -1.52 * THREE.MathUtils.smoothstep(f.fall, 0, 1);
  model.position.y = 0.46 * f.fall - 0.56 * crouch + 0.25 * victim * grip - 0.14 * grabber * grip;
  model.rotation.z = 0.13 * slip + 0.44 * victim * twist;
  // Work in model space while applying the overlays.
  const yaw = f.root.rotation.y;
  f.root.rotation.y = 0;
  turn(
    b.Spine02,
    0.04 +
      0.028 * Math.sin(t * 3) +
      0.22 * heavy -
      0.23 * hit +
      0.15 * run +
      0.36 * crouch -
      0.21 * kick +
      0.4 * victim * grip +
      0.21 * grabber -
      0.1 * rising * power +
      0.21 * key.startsWith('run') * power,
    -0.36 * jab + 0.46 * heavy + 0.42 * twist + 0.23 * slip + (limb === 3 ? -0.32 : 0.32) * kick,
    0,
  );
  turn(b.Head, 0.11 * guard - 0.16 * hit, 0.055 * Math.sin(t * 1.4), 0);
  for (const s of [-1, 1]) {
    const side = s === 1 ? 'Left' : 'Right',
      punch = grabber ? 0.78 : victim ? 0.36 : s === 1 ? jab : heavy;
    const extension = limb === (s === 1 ? 3 : 4) ? kick : 0;
    const stance = (1 - move * 0.85) * (1 - f.fall);
    const bend = guard ? 1.88 : 1.01 + s * 0.21 + 0.06 * Math.sin(3 * t);
    turn(
      b[side + 'Arm'],
      -0.22 * stance - 0.56 * guard - 1.32 * punch * reach + (low ? 0.4 : rising ? -0.06 : 0) * punch,
      -s * (grab ? 0.12 : 0.5) * punch,
      -s * 0.28 * stance,
    );
    turn(
      b[side + 'ForeArm'],
      -bend * stance + (s === 1 ? 1.24 : 0.94) * punch,
      -s * 0.4 * stance,
      -s * 0.31 * stance,
    );
    turn(
      b[side + 'UpLeg'],
      air
        ? s === 1
          ? -1.17
          : -0.36
        : s * 0.14 * stance - 0.78 * crouch - (low ? 0.34 : 1.6) * extension * reach - 0.36 * victim * grip,
      0,
      s * 0.107 * stance + 0.21 * slip,
    );
    turn(
      b[side + 'Leg'],
      air ? 0.86 : 0.09 * stance + 1.48 * crouch * (1 - extension) + 0.38 * victim * grip,
      0,
      0,
    );
  }
  f.root.rotation.y = yaw;
  f.material.emissive.setRGB(hit * 0.6, hit * 0.18, hit * 0.1);
  for (const g of f.fx) {
    g.visible = !ko;
    // Keep rising effects upright even when the wrist turns.
    g.parent.getWorldQuaternion(g.quaternion).invert();
    g.rotateY(t * 3);
    g.scale.setScalar(g.userData.size * (1 + 0.09 * Math.sin(11 * t) + (state.awaken > 0 ? 0.44 : 0)));
  }
  f.tails.forEach((g, i) => {
    g.quaternion.copy(g.userData.rest);
    g.rotateX(-0.035 - 0.043 * Math.sin(3 * t + i * 0.4) - move * 0.13);
  });
  f.animateAura?.(state, t, dt, limb, power);
}
