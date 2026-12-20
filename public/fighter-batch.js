import * as T from './vendor/three/three.module.js';

// One weighted costume per rig. Keep independently moving cloth and magic
// out of this batch. Bind coordinates are those of the original skin.
const batches = new Map();
const finish = new T.MeshStandardMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  roughness: 0.51,
  metalness: 0.19,
});
export function batchCostume(f, skin) {
  const { model, fx, tails, element, variant } = f;
  const batchKey = element + (variant ? ':variant' : '');
  model.updateMatrixWorld(true);
  const parts = [];
  const dynamic = new Set([...fx, ...tails]);
  model.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    let bone = o.parent;
    while (bone && !bone.isBone) {
      if (dynamic.has(bone)) return;
      bone = bone.parent;
    }
    if (bone) parts.push([o, bone]);
  });
  let g = batches.get(batchKey);
  if (!g) {
    const pos = [],
      colors = [],
      indices = [],
      weights = [],
      joints = [],
      normals = [];
    // The GLB armature has a 0.01 root scale. Recover rest coordinates from inverse binds.
    const bones = skin.skeleton.bones;
    const spine = bones.indexOf(f.bones.Spine01);
    const lower = bones.indexOf(f.bones.Spine02);
    const upper = bones.indexOf(f.bones.Spine);
    for (const [mesh, bone] of parts) {
      const local = skin.skeleton.boneInverses[bones.indexOf(bone)]
        .clone()
        .invert()
        .multiply(bone.matrixWorld.clone().invert())
        .multiply(mesh.matrixWorld);
      const normal = new T.Matrix3().getNormalMatrix(local);
      const { position: p, color, normal: n } = mesh.geometry.attributes;
      const offset = pos.length / 3,
        joint = bones.indexOf(bone);
      const v = new T.Vector3();
      const paint = mesh.material.color
        .clone()
        .add(mesh.material.emissive.clone().multiplyScalar(mesh.material.emissiveIntensity));
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(local);
        pos.push(v.x, v.y, v.z);
        if (joint === spine) {
          const blend = T.MathUtils.clamp(
            (v.y - (element === 'umbra' || element === 'zephyr' ? 1.166 : 1.235)) / 0.13,
            -1,
            1,
          );
          joints.push(joint, blend > 0 ? upper : lower, 0, 0);
          weights.push(1 - Math.abs(blend), Math.abs(blend), 0, 0);
        } else {
          joints.push(joint, 0, 0, 0);
          weights.push(1, 0, 0, 0);
        }
        v.fromBufferAttribute(n, i).applyNormalMatrix(normal);
        normals.push(v.x, v.y, v.z);
        if (color) colors.push(color.getX(i), color.getY(i), color.getZ(i));
        else colors.push(paint.r, paint.g, paint.b);
      }
      const index = mesh.geometry.index;
      for (let i = 0; i < (index?.count ?? p.count); i++) indices.push(offset + (index ? index.getX(i) : i));
    }
    g = new T.BufferGeometry();
    for (const [name, data] of Object.entries({
      position: pos,
      color: colors,
      normal: normals,
      skinWeight: weights,
    }))
      g.setAttribute(name, new T.Float32BufferAttribute(data, name === 'skinWeight' ? 4 : 3));
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
    g.setIndex(indices);
    batches.set(batchKey, g);
  }
  for (const [mesh] of parts) mesh.removeFromParent();
  const costume = new T.SkinnedMesh(g, finish);
  costume.bind(skin.skeleton, skin.bindMatrix);
  costume.castShadow = true;
  costume.frustumCulled = false;
  costume.position.copy(skin.position);
  costume.quaternion.copy(skin.quaternion);
  costume.scale.copy(skin.scale);
  skin.parent.add(costume);
}
