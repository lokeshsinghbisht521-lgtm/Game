import { mounts, pebbles } from './stage-physics.js';
import * as T from './vendor/three/three.module.js';
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

// The render floor is offset from the match and physics origin.
export function courtyard(scene, ground, anisotropy) {
  const rigs = [];
  const loader = new T.TextureLoader(),
    V = T.Vector3,
    pi = Math.PI;
  let seed = 53;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function texture(name, repeats = 1) {
    const t = loader.load('./assets/' + name + '.webp');
    t.colorSpace = T.SRGBColorSpace;
    if (repeats > 1) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.setScalar(repeats);
      t.anisotropy = Math.min(8, anisotropy);
    }
    return t;
  }
  scene.background = texture('summit');
  const rock = texture('granite'),
    slabs = texture('slabs', 6);
  const standard = (color, map = null) => new T.MeshStandardMaterial({ color, map, roughness: 0.86 });
  const granite = standard(0xbfc6c2, rock),
    stone = standard(0x848989, rock),
    trim = standard(0xc19956),
    wood = standard(0x581e19),
    bark = standard(0x2f2222),
    iron = standard(0x262029),
    tile = standard(0x233447);
  const lit = new T.MeshBasicMaterial({ color: 0xffc36a });
  const foliage = (name) =>
    new T.MeshBasicMaterial({ map: texture(name), alphaTest: 0.49, toneMapped: false });
  const pine = foliage('fir'),
    maple = foliage('scarlet');
  const root = new T.Group();
  root.position.y = ground;
  scene.add(root);
  function part(parent, g, m, x, y, z) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  const box = (p, m, x, y, z, w, h, d) => part(p, new T.BoxGeometry(w, h, d), m, x, y, z);
  function beam(p, m, a, b, r, tip = r) {
    const u = new V(...a),
      v = new V(...b),
      mid = u.clone().lerp(v, 0.5);
    const o = part(p, new T.CylinderGeometry(tip, r, u.distanceTo(v), 9), m, ...mid.toArray());
    o.quaternion.setFromUnitVectors(new V(0, 1, 0), v.sub(u).normalize());
    return o;
  }
  const floor = part(root, new T.PlaneGeometry(42, 42), standard(0xf3e7d0, slabs), 0, 0, 0);
  floor.rotation.x = -pi / 2;
  floor.receiveShadow = true;
  // Inlaid concentric rings and compass marks.
  for (const radius of [4.6, 4.75, 5.04]) {
    const o = part(
      root,
      new T.RingGeometry(radius, radius + 0.037, 100),
      radius === 4.75 ? trim : stone,
      0,
      0.007,
      0,
    );
    o.rotation.x = -pi / 2;
  }
  for (let i = 0; i < 60; i++) {
    const a = (i * pi) / 30;
    box(
      root,
      i % 5 ? stone : trim,
      4.9 * Math.sin(a),
      0.006,
      4.9 * Math.cos(a),
      0.047,
      0.006,
      i % 5 ? 0.09 : 0.22,
    ).rotation.y = a;
  }
  // Balustrade, gate and curved tiled eaves.
  const gate = new T.Group();
  root.add(gate);
  gate.scale.set(0.78, 0.68, 1);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = s * (3.2 + 1.55 * i);
      box(root, stone, x, 0.28, -8.6, 0.32, 1.28, 0.4);
      box(root, granite, x, 1, -8.6, 0.49, 0.15, 0.56);
      box(root, stone, x, 0.76, -8.6, 1.58, 0.12, 0.22);
      box(root, stone, x, 0.26, -8.6, 1.58, 0.17, 0.22);
      if (i % 3 === 0) box(root, lit, x, 1.14, -8.6, 0.23, 0.2, 0.23);
    }
    for (const x of [2.27, 4.1])
      for (const z of [-15, -17]) {
        beam(gate, wood, [s * x, 0, z], [s * x, 4.42, z], 0.24);
        for (const y of [0.12, 0.39, 3.65, 4.04])
          box(gate, y > 0.5 ? trim : stone, s * x, y, z, 0.62, 0.17, 0.62);
      }
    for (const x of [2.82, 3.57]) {
      box(gate, iron, s * x, 3.23, -14.95, 0.057, 1.43, 0.052);
      part(gate, new T.CylinderGeometry(0.19, 0.19, 0.49, 10), lit, s * x, 2.75, -14.95);
    }
  }
  for (let i = 0; i < 5; i++)
    box(gate, granite, 0, 0.055 + i * 0.108, -11.4 - i * 0.57, 7.6 - i * 0.23, 0.12, 0.61);
  for (const y of [3.55, 4, 4.32]) box(gate, wood, 0, y, -15, 10, 0.24, 0.46);
  box(gate, iron, 0, 3.87, -14.68, 1.65, 0.76, 0.15);
  const emblem = part(gate, new T.TorusGeometry(0.245, 0.044, 6, 12), trim, 0, 3.88, -14.55);
  emblem.rotation.z = pi / 4;
  for (const [height, w] of [
    [4.4, 5.8],
    [5.85, 3.85],
  ]) {
    const eave = (x, t) => height + Math.pow(Math.abs(x) / w, 4) * 0.77 + (1 - t) ** 2 * 1.38;
    for (const side of [-1, 1]) {
      const vertices = [],
        indices = [];
      for (let j = 0; j <= 6; j++)
        for (let i = 0; i <= 48; i++) {
          const x = (i / 24 - 1) * w,
            t = j / 6,
            k = j * 49 + i;
          vertices.push(x * (0.76 + t * 0.24), eave(x, t), -16 + side * t * 2.67);
          if (i && j) indices.push(k - 50, k - 49, k, k - 50, k, k - 1);
          if (i % 2 === 0 && j > 0) {
            const a = vertices.slice((k - 49) * 3, (k - 49) * 3 + 3),
              b = vertices.slice(-3);
            beam(gate, stone, a, b, 0.042);
          }
          if (i && j === 6) beam(gate, trim, vertices.slice(-6, -3), vertices.slice(-3), 0.07);
        }
      const roof = new T.BufferGeometry();
      roof.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      roof.setIndex(indices);
      roof.computeVertexNormals();
      tile.side = T.DoubleSide;
      part(gate, roof, tile, 0, 0, 0);
    }
    box(gate, iron, 0, height + 1.4, -16, w * 1.7, 0.19, 0.36);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 57; i++) {
      const x = s * (7.8 + random() * 38),
        h = 5 + random() * 6;
      const o = part(root, new T.PlaneGeometry(h * 0.55, h), pine, x, h * 0.46, -18 - random() * 22);
      o.rotation.y = -s * random() * 0.55;
    }
    // Branching maple silhouettes with overlapping sprays of individually drawn leaves.
    for (let tree = 0; tree < 4; tree++) {
      const x = s * (11.6 + tree * 4.7),
        z = -9.55 - tree * 1.6; // Leave clearance for the suspended fists.
      const base = [x, 0, z],
        fork = [x + s * 0.52, 2.86, z - 0.3];
      beam(root, bark, base, fork, 0.54, 0.33);
      for (let i = 0; i < 13; i++) {
        const dx = random() * 9 - 4.5,
          mid = [x + dx * 0.54, 3.34 + random(), z + random() - 0.4];
        const tip = [x + dx, 4.4 + random() * 3.6 - Math.abs(dx) * 0.44, z + random() * 2 - 1];
        beam(root, bark, fork, mid, 0.16, 0.085);
        beam(root, bark, mid, tip, 0.1, 0.026);
        for (let j = 0; j < 4; j++) {
          const w = 2.2 + random() * 2.3;
          const o = part(
            root,
            new T.PlaneGeometry(w, w * 0.58),
            maple,
            tip[0] + random() * 2 - 1,
            tip[1] + random() * 1.6 - 0.8,
            tip[2] + random() - 0.5,
          );
          o.rotation.set(random() * 0.4, random() * 0.92 - 0.46, random() * 0.62 - 0.31);
        }
      }
    }
    // Chiselled blocks with bevelled edges form a clenched stone hand.
    const hand = new T.Group();
    const pivot = new T.Group(),
      chains = new T.Group();
    const mount = new V(...mounts[rigs.length]);
    rigs.push({ pivot, chains, mount, s });
    pivot.add(hand);
    scene.add(pivot, chains);
    hand.rotation.set(-0.22, -s * 0.42, -s * 0.24);
    function carve(x, y, z, w, h, d, rotation = 0) {
      const o = part(hand, new T.BoxGeometry(w, h, d, 5, 5, 5), granite, s * x, y, z),
        v = new V();
      const a = o.geometry.attributes.position;
      const inner = new V(w / 2 - 0.109, h / 2 - 0.109, d / 2 - 0.109);
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i);
        const center = v.clone().clamp(inner.clone().negate(), inner);
        v.sub(center).setLength(0.109).add(center);
        a.setXYZ(i, v.x, v.y, v.z);
      }
      o.geometry.computeVertexNormals();
      o.rotation.z = s * rotation;
    }
    carve(0, -0.64, 0, 1.5, 1.55, 1.38);
    carve(0, 0.28, 0, 2.24, 1.53, 1.49);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.573,
        y = 0.91 - Math.abs(i - 1) * 0.107;
      carve(x, y, 0.29, 0.56, 0.86, 1.44, -0.045 * i);
      carve(x, y - 0.42, 0.83, 0.56, 0.67, 0.61);
    }
    carve(-0.79, -0.04, 0.86, 1.42, 0.65, 0.72, 0.46);
    carve(-1.06, 0.22, 0.52, 0.63, 0.84, 0.87, 0.26);
    for (const y of [-1, -1.27]) part(hand, new T.CylinderGeometry(1, 1, 0.22, 12), iron, 0, y, 0);
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 17; j++) {
        const t = j / 16;
        const link = part(
          chains,
          new T.TorusGeometry(0.228, 0.054, 6, 12),
          iron,
          s * (7.61 + t * 5.9),
          3.62 + sign * 3.3 * t - 1.28 * t,
          -6.39 + t * 0.1,
        );
        link.scale.x = 1.45;
        link.rotation.z = s * Math.atan((sign * 3.3 - 1.28) / 5.9);
        link.rotateX(j % 2 ? 1.05 : -0.16);
      }
    }
  }
  // Sunlight through the canopy, behind the playable lane.
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 28; i++) {
    const x = random() * 195,
      w = random() * 42 + 9;
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, 'rgba(255,231,171,.068)');
    gradient.addColorStop(1, 'rgba(255,220,165,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x, 0, w, 512);
  }
  const rays = part(
    root,
    new T.PlaneGeometry(4, 12),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    2.4,
    5.6,
    -5.3,
  );
  rays.rotation.z = -0.48;
  // Flatten static draw calls by material, preserving the combat camera.
  function batch(group, parent) {
    group.updateMatrixWorld(true);
    const batches = new Map();
    group.traverse((o) => {
      if (!o.isMesh || o === floor || o === rays) return;
      const m = o.material;
      if (!batches.has(m)) batches.set(m, []);
      if (!m.map) o.geometry.deleteAttribute('uv');
      batches.get(m).push(o.geometry.applyMatrix4(o.matrixWorld));
    });
    if (group === parent) group.clear();
    for (const [material, parts] of batches) parent.add(new T.Mesh(mergeGeometries(parts), material));
  }
  batch(root, scene);
  for (const { pivot, chains } of rigs) {
    batch(pivot, pivot);
    batch(chains, chains);
    chains.matrixAutoUpdate = false;
  }
  const wrist = new V(),
    delta = new V();
  const chip = new T.DodecahedronGeometry(1);
  const stones = pebbles.map(() => {
    const mesh = new T.Mesh(chip, stone);
    mesh.scale.set(0.15, 0.09, 0.11);
    scene.add(mesh);
    return mesh;
  });
  const previous = [];
  function swing(props) {
    stones.forEach((mesh, i) => {
      const pose = props?.[mounts.length + i];
      if (previous[i + 2] === pose && mesh.userData.placed) return;
      previous[i + 2] = pose;
      mesh.userData.placed = true;
      mesh.position.fromArray(pose?.position ?? pebbles[i]);
      mesh.position.y += ground;
      if (pose) mesh.quaternion.fromArray(pose.rotation);
      else mesh.quaternion.identity();
    });
    rigs.forEach(({ pivot, chains, mount, s }, i) => {
      const pose = props?.[i];
      if (previous[i] === pose && pivot.userData.placed) return;
      previous[i] = pose;
      pivot.userData.placed = true;
      if (pose) {
        pivot.position.fromArray(pose.position);
        pivot.quaternion.fromArray(pose.rotation);
      } else {
        pivot.position.copy(mount);
        pivot.quaternion.identity();
      }
      // Shear the batched links linearly from full wrist motion to zero at the anchors.
      wrist.set(0.21 * s, -0.98, 0.31);
      delta.copy(wrist).applyQuaternion(pivot.quaternion).sub(wrist).add(pivot.position).sub(mount);
      const k = -s / 5.9,
        offset = 13.51 / 5.9;
      chains.matrix.set(
        1 + k * delta.x,
        0,
        0,
        offset * delta.x,
        k * delta.y,
        1,
        0,
        ground + offset * delta.y,
        k * delta.z,
        0,
        1,
        offset * delta.z,
        0,
        0,
        0,
        1,
      );
      chains.matrixWorldNeedsUpdate = true;
      pivot.position.y += ground;
    });
  }
  scene.attach(rays);
  scene.attach(floor);
  root.removeFromParent();
  const leaf = new T.Shape();
  leaf.moveTo(-0.09, 0);
  leaf.lineTo(-0.02, 0.04);
  leaf.lineTo(0.007, 0.026);
  leaf.lineTo(0.09, 0);
  leaf.lineTo(0, -0.04);
  leaf.closePath();
  const petals = new T.InstancedMesh(
    new T.ShapeGeometry(leaf),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    650,
  );
  scene.add(petals);
  const pose = new T.Object3D();
  const seeds = [];
  for (let i = 0; i < 650; i++) {
    const x = random() * 26 - 13,
      z = random() * 16 - 9;
    seeds.push([x, random() * 10, z]);
    pose.position.set(x, ground + 0.015, z);
    pose.rotation.set(-pi / 2, 0, random() * pi);
    pose.scale.setScalar(0.4 + random() * 1.12);
    pose.updateMatrix();
    petals.setMatrixAt(i, pose.matrix);
    petals.setColorAt(i, new T.Color([0xb61910, 0xe33614, 0x8d1120, 0xf66618][i % 4]));
  }
  petals.frustumCulled = false;
  const drift = { lastT: -1, lastStep: 1 };
  return (t, props, step = 1) => {
    swing(props);
    // Low quality levels refresh the falling petals every second or third frame.
    if (step > 1 && drift.lastStep === step && t - drift.lastT < (step - 1) / 60) return;
    drift.lastT = t;
    drift.lastStep = step;
    for (let i = 0; i < 106; i++) {
      const [x, y, z] = seeds[i];
      pose.position.set(x + Math.sin(t * 0.67 + i) * 1.13, ground + ((y + 10 - ((t * 0.76) % 10)) % 10), z);
      pose.rotation.set(t * 2 + i, i + t * 0.8, t * 2.4 + i);
      pose.scale.setScalar(0.91 + Math.sin(i) * 0.38);
      pose.updateMatrix();
      petals.setMatrixAt(i, pose.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  };
}
