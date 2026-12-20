/* ELEMENTAL CLASH — cinematic arena renderer.
 *
 * Layered arena: snow field -> rune dais -> courtyard props -> mountains/sky.
 * Fighters are skinned humans from human-fighters.js. All pooled effects
 * are created once; the render loop only updates transforms and opacity.
 */
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from './vendor/three/three.module.js';
import { createFighter, updateFighter } from './human-fighters.js';

const ELEMENT_COLORS = [0xff6a24, 0x7fe9ff, 0xd8ff52, 0x93ff9f, 0x7fffe2, 0xb184ff];
const IDS = ['inferno', 'frost', 'volt', 'terra', 'zephyr', 'umbra'];
const GROUND_Y = -0.585;

export function createArenaRenderer(canvas) {
  const reduceFlash = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const surface = document.createElement('canvas');
  surface.id = 'enhanced-scene';
  Object.assign(surface.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none', zIndex: '1' });
  canvas.parentElement.appendChild(surface);

  const scene = new THREE.Scene();
  const fogColor = 0x1b3049;
  scene.background = new THREE.Color(0x0b1424);
  scene.fog = new THREE.Fog(fogColor, 32, 96);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 160);
  camera.position.set(0, 3.4, 13);

  const renderer = new THREE.WebGLRenderer({ canvas: surface, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const mat = (color, roughness = 0.85, metalness = 0, emissive = 0x000000, emissiveIntensity = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });

  /* --- lighting ------------------------------------------------------- */
  scene.add(new THREE.HemisphereLight(0xa8c6e8, 0x2a2230, 0.62));
  // A camera-side fill keeps armour plates and faces readable; the moon and
  // warm rim do the dramatic separation.
  const frontFill = new THREE.DirectionalLight(0xffe8d2, 0.85);
  frontFill.position.set(4, 7, 16);
  scene.add(frontFill);

  // Procedural environment map: dark sky, warm horizon. Without it, high-metal
  // materials render nearly black because there is nothing to reflect.
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envCanvas = document.createElement('canvas');
    envCanvas.width = 512; envCanvas.height = 256;
    const ex = envCanvas.getContext('2d');
    const eg = ex.createLinearGradient(0, 0, 0, 256);
    eg.addColorStop(0, '#3f5f86');
    eg.addColorStop(0.42, '#8aa3bd');
    eg.addColorStop(0.52, '#d8b394');
    eg.addColorStop(0.62, '#6a6b78');
    eg.addColorStop(1, '#1a1e28');
    ex.fillStyle = eg; ex.fillRect(0, 0, 512, 256);
    ex.fillStyle = 'rgba(255,236,205,.85)';
    ex.beginPath(); ex.ellipse(120, 118, 46, 15, 0, 0, Math.PI * 2); ex.fill();
    const envTex = new THREE.CanvasTexture(envCanvas);
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    envTex.colorSpace = THREE.SRGBColorSpace;
    scene.environment = pmrem.fromEquirectangular(envTex).texture;
    envTex.dispose();
    pmrem.dispose();
  } catch (e) { console.warn('environment map unavailable', e); }
  const moon = new THREE.DirectionalLight(0xbfe0ff, 2.35);
  moon.position.set(-9, 14, 8);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1536, 1536);
  moon.shadow.camera.left = -14; moon.shadow.camera.right = 14;
  moon.shadow.camera.top = 14; moon.shadow.camera.bottom = -14;
  moon.shadow.camera.near = 1; moon.shadow.camera.far = 42;
  moon.shadow.bias = -0.0002; moon.shadow.normalBias = 0.04;
  scene.add(moon);
  const warmRim = new THREE.DirectionalLight(0xff9a58, 0.9);
  warmRim.position.set(10, 4, -12);
  scene.add(warmRim);
  const coolFill = new THREE.DirectionalLight(0x5c9bff, 0.5);
  coolFill.position.set(-6, 3, 12);
  scene.add(coolFill);

  /* --- procedural textures ------------------------------------------- */
  const glowTex = makeGlowTexture();

  /* --- arena layers --------------------------------------------------- */
  const snowTex = makeSnowTexture(maxAniso);
  const snowMat = mat(0x93a9c1, 0.94, 0.02);
  snowMat.map = snowTex;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), snowMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND_Y - 0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  const dais = new THREE.Group();
  scene.add(dais);
  const worn = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshBasicMaterial({
    map: makeSoftPatch(), transparent: true, depthWrite: false, color: 0xa9c1d8, opacity: 0.5,
  }));
  worn.rotation.x = -Math.PI / 2;
  worn.scale.set(8.6, 5.4, 1);
  worn.position.y = GROUND_Y + 0.012;
  dais.add(worn);

  // Arena sigil: a restrained golden diagram under the fight lane.
  const sigil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: makeArenaSigil(), transparent: true, opacity: 0.42, depthWrite: false, color: 0xe3c98e,
  }));
  sigil.rotation.x = -Math.PI / 2;
  sigil.scale.set(8.2, 5.3, 1);
  sigil.position.y = GROUND_Y + 0.028;
  dais.add(sigil);

  const stone = mat(0x556575, 0.88, 0.05);
  const stoneDark = mat(0x26333f, 0.9, 0.04);
  const trimStone = mat(0x8fa6b8, 0.55, 0.24);
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.04, 0.34, 80), stone);
  platform.scale.set(9.45, 1, 6.35);
  platform.position.y = GROUND_Y - 0.15;
  platform.receiveShadow = true;
  dais.add(platform);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.026, 6, 96), trimStone);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(9.4, 6.3, 1);
  rim.position.y = GROUND_Y + 0.038;
  dais.add(rim);
  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(1, 0.011, 5, 96), mat(0x9fb7cb, 0.5, 0.3, 0x44637e, 0.3));
  rim2.rotation.x = Math.PI / 2;
  rim2.scale.set(8.55, 5.58, 1);
  rim2.position.y = GROUND_Y + 0.04;
  dais.add(rim2);

  // Six rune seals, one per element, map the arena to the roster.
  const seals = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const x = Math.cos(a) * 6.55, z = Math.sin(a) * 4.35;
    const seal = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 28), new THREE.MeshBasicMaterial({
      color: ELEMENT_COLORS[i], transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    seal.rotation.x = -Math.PI / 2;
    seal.position.set(x, GROUND_Y + 0.05, z);
    dais.add(seal);
    const glyph = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), new THREE.MeshBasicMaterial({
      map: makeRuneTexture(i), transparent: true, depthWrite: false, color: ELEMENT_COLORS[i], opacity: 0.5, blending: THREE.AdditiveBlending,
    }));
    glyph.rotation.x = -Math.PI / 2;
    glyph.position.set(x, GROUND_Y + 0.052, z);
    dais.add(glyph);
    seals.push({ seal, glyph, angle: a });
  }

  // Perimeter braziers carry the six elemental colours.
  const braziers = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + Math.PI / 6;
    const x = Math.cos(a) * 9.1, z = Math.sin(a) * 6.05;
    const g = new THREE.Group();
    g.position.set(x, GROUND_Y - 0.02, z);
    dais.add(g);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.34, 8), stoneDark);
    pedestal.position.y = 0.17;
    pedestal.castShadow = true; pedestal.receiveShadow = true;
    g.add(pedestal);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.16, 0.2, 10), trimStone);
    bowl.position.y = 0.44; g.add(bowl);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({
      color: ELEMENT_COLORS[i], emissive: ELEMENT_COLORS[i], emissiveIntensity: 2.2, roughness: 0.25, metalness: 0.1,
    }));
    crystal.position.y = 0.78; crystal.scale.y = 1.5; g.add(crystal);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: ELEMENT_COLORS[i], transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    halo.scale.set(1.5, 1.5, 1);
    halo.position.y = 0.8; g.add(halo);
    braziers.push({ crystal, halo, baseY: 0.78, seed: i * 1.7 });
  }

  addSky(scene, fogColor);
  const sceneryStart = scene.children.length;
  addMountains(scene);
  const temple = addTemple(scene, mat, stone, trimStone);
  addTrees(scene, mat);
  addWallAndPylons(scene, mat, trimStone);
  addSnowBanks(scene, mat);
  // Bake only static opaque scenery with identical materials and shadow flags.
  // Dynamic seals, braziers, particles, sprites and fighters remain independent.
  scene.updateMatrixWorld(true);
  const batches = new Map();
  for (const root of scene.children.slice(sceneryStart)) {
    root.traverse(o => {
      if (!o.isMesh || o.material.transparent || !o.geometry.index) return;
      const key = [o.material.uuid, o.castShadow, o.receiveShadow].join('/');
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(o);
    });
  }
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0];
    const geometry = mergeGeometries(meshes.map(o => o.geometry.clone().applyMatrix4(o.matrixWorld)));
    if (!geometry) continue;
    const batch = new THREE.Mesh(geometry, first.material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    scene.add(batch);
    for (const o of meshes) o.removeFromParent();
  }
  const snowfall = addSnowfall(scene, glowTex);

  // Contact shadows keep the fighters planted.
  const contactMap = makeContactTexture();
  const contacts = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.85), new THREE.MeshBasicMaterial({
      map: contactMap, transparent: true, depthWrite: false, opacity: 0.55, color: 0x1b2c3f,
    }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = GROUND_Y + 0.02;
    scene.add(m);
    return m;
  });

  function addFighterLight(color, index) {
    const light = new THREE.PointLight(color, 0, 8, 2);
    light.position.set(0, GROUND_Y + 2.2, 0.6);
    scene.add(light);
    return light;
  }
  const fighterLights = [addFighterLight(0xff6a24, 0), addFighterLight(0x7fe9ff, 1)];

  /* --- pools ---------------------------------------------------------- */
  const orbGeo = new THREE.SphereGeometry(1, 12, 9);
  const orbMats = ELEMENT_COLORS.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.92 }));
  const shells = ELEMENT_COLORS.map((c) => new THREE.MeshBasicMaterial({
    color: c, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const trails = ELEMENT_COLORS.map((c) => new THREE.MeshBasicMaterial({
    color: c, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const projectilePool = Array.from({ length: 16 }, () => {
    const group = new THREE.Group();
    const core = new THREE.Mesh(orbGeo, orbMats[0]);
    const shell = new THREE.Mesh(orbGeo, shells[0]);
    const trail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.2, 1.4, 7, 1, true), trails[0]);
    core.scale.setScalar(0.19);
    shell.scale.setScalar(0.42);
    trail.rotation.x = Math.PI / 2;
    trail.position.z = -0.5;
    trail.scale.y = 0.9;
    group.add(shell, core, trail);
    group.visible = false;
    scene.add(group);
    return { group, core, shell, trail };
  });

  const impactPool = Array.from({ length: 12 }, () => {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 6, 26), new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    ring.rotation.x = Math.PI / 2;
    flash.scale.set(1.2, 1.2, 1);
    group.add(ring, flash);
    group.visible = false;
    scene.add(group);
    return { group, ring, flash };
  });

  const sparkPool = Array.from({ length: 14 }, () => {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.055, 6, 26), new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    ring.rotation.x = Math.PI / 2;
    flash.scale.set(1.8, 1.8, 1);
    group.add(ring, flash);
    group.visible = false;
    scene.add(group);
    return { group, ring, flash, life: 0 };
  });

  const ultimatePool = Array.from({ length: 2 }, () => {
    const group = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.5, 8, 20, 1, true), new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    beam.position.y = 3.8;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    group.add(beam, ring);
    group.visible = false;
    scene.add(group);
    return { group, beam, ring };
  });

  const characters = [null, null];
  const fighterState = [{ prevFlash: 0, dashTimer: 0, prevLanding: 0 }, { prevFlash: 0, dashTimer: 0, prevLanding: 0 }];

  function setCharacter(slot, element) {
    const existing = characters[slot];
    if (existing && existing.element === element) return;
    if (existing) {
      scene.remove(existing.root);
      existing.disposed = true;
      existing.material?.dispose(); // Costume resources are shared across rigs.
    }
    const c = createFighter(element);
    characters[slot] = c;
    scene.add(c.root);
  }

  /* --- camera --------------------------------------------------------- */
  const cameraTarget = new THREE.Vector3(0, 2.4, 0);
  const desired = new THREE.Vector3();
  const look = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let initialized = false;

  function updateCamera(list, yaw, dt, aspect) {
    const a = list[0] || { x: -3.4, z: 0 };
    const b = list[1] || { x: 3.4, z: 0 };
    const midX = ((a.x ?? -3.4) + (b.x ?? 3.4)) * 0.5;
    const midZ = ((a.z ?? 0) + (b.z ?? 0)) * 0.5;
    const span = Math.hypot((b.x ?? 3.4) - (a.x ?? -3.4), (b.z ?? 0) - (a.z ?? 0));
    const portrait = aspect < 0.9;
    const fov = portrait ? 52 : 40;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const fit = (span * 0.5 + (portrait ? 0.8 : 2.0)) / (Math.tan((fov * Math.PI / 180) * 0.5) * Math.max(0.4, aspect));
    const distance = THREE.MathUtils.clamp(fit, portrait ? 12.5 : 11.2, portrait ? 30 : 18.5);
    const lift = ((a.y ?? 0) + (b.y ?? 0)) * 0.35;
    desired.set(midX + yaw * 3.2, (portrait ? 3.1 : 3.4) + span * 0.04 + lift * 0.6, midZ + distance);
    look.set(midX, (portrait ? 2.0 : 1.86) + lift, midZ - 0.2);
    if (!initialized) {
      camera.position.copy(desired);
      cameraTarget.copy(look);
      initialized = true;
    } else {
      const k = 1 - Math.exp(-5.2 * dt);
      camera.position.lerp(desired, k);
      cameraTarget.lerp(look, k);
    }
    camera.lookAt(cameraTarget);
  }

  /* --- frame ---------------------------------------------------------- */
  let elapsed = 0;
  const colorTmp = new THREE.Color();

  function render(t, list = [], projectiles = [], effects = [], yaw = 0, delta = 1 / 60) {
    const w = surface.clientWidth, h = surface.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const targetW = Math.floor(w * dpr), targetH = Math.floor(h * dpr);
    if (surface.width !== targetW || surface.height !== targetH) renderer.setSize(w, h, false);
    const aspect = w / h;
    if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
    const dt = Math.max(0, Math.min(0.05, delta));
    elapsed += dt;

    updateCamera(list, yaw, dt, aspect);

    const a = list[0], b = list[1];
    for (let i = 0; i < 2; i++) {
      const f = list[i];
      if (!f) continue;
      setCharacter(i, f.element);
      const c = characters[i];
      if (!c) continue;
      const air = Math.max(0, f.y || 0);
      c.root.position.set(f.x ?? (i ? 3.4 : -3.4), GROUND_Y + air, f.z ?? 0);
      const other = list[1 - i] || { x: (f.x ?? 0) + (f.facing || (i ? -1 : 1)), z: f.z ?? 0 };
      const dx = f.dirX ?? ((other.x ?? 0) - (f.x ?? 0));
      const dz = f.dirZ ?? ((other.z ?? 0) - (f.z ?? 0));
      if (Math.abs(dx) + Math.abs(dz) > 0.05) c.root.rotation.y = Math.atan2(dx, dz) - Math.sign(dx || 1) * (f.move ? 0 : 0.22);
      else c.root.rotation.y = (f.facing || (i ? -1 : 1)) > 0 ? Math.PI / 2 - 0.34 : -Math.PI / 2 + 0.34;
      if (!f.frozen || !c.wasFrozen) {
        // Knockback velocity moves the root, never the locomotion cycle.
        const pose = f.stun || f.blockstun ? { ...f, vx: 0, vz: 0 } : f;
        updateFighter(c, pose, elapsed, f.frozen ? 0 : dt);
      }
      c.wasFrozen = f.frozen && c.ready;
      contacts[i].position.set(c.root.position.x, GROUND_Y + 0.02, c.root.position.z);
      const spread = 1 - Math.min(0.55, air * 0.3);
      contacts[i].scale.set(spread, spread, 1);
      contacts[i].material.opacity = 0.55 * (1 - Math.min(0.74, air * 0.42));

      // Landing dust when a fighter touches back down.
      if ((f.landing || 0) > 0 && fighterState[i].prevLanding <= 0) {
        spawnImpact(c.root.position.x, GROUND_Y + 0.1, c.root.position.z, f.element, 'dash');
      }
      fighterState[i].prevLanding = f.landing || 0;

      // Element fill light follows the fighter, subtly.
      const light = fighterLights[i];
      const colorIdx = IDS.indexOf(f.element);
      const baseColor = ELEMENT_COLORS[Math.max(0, colorIdx)];
      light.color.lerp(colorTmp.set(baseColor), 1 - Math.exp(-3 * dt));
      light.position.set(c.root.position.x, GROUND_Y + 2.4 + air * 0.7, c.root.position.z + 0.9);
      const targetIntensity = (f.awaken > 0 ? 2.8 : 1.35) + (f.attackPose > 0 ? 0.9 : 0);
      light.intensity = THREE.MathUtils.lerp(light.intensity, targetIntensity, 1 - Math.exp(-6 * dt));

      // Hit sparks: fire once when flash rises.
      if (!reduceFlash && (f.flash || 0) > 0 && fighterState[i].prevFlash <= 0) {
        spawnImpact(c.root.position.x, GROUND_Y + 2.3, c.root.position.z, f.element, 'hit');
      }
      fighterState[i].prevFlash = f.flash || 0;

      // Dash dust, on a short cooldown.
      fighterState[i].dashTimer = Math.max(0, fighterState[i].dashTimer - dt);
      const speed = Math.hypot(f.vx || 0, f.vz || 0);
      if (speed > 6.4 && fighterState[i].dashTimer === 0) {
        fighterState[i].dashTimer = 0.35;
        spawnImpact(c.root.position.x, GROUND_Y + 0.14, c.root.position.z, f.element, 'dash');
      }
    }

    // Projectiles.
    for (let i = 0; i < projectilePool.length; i++) {
      const item = projectilePool[i];
      const p = projectiles[i];
      item.group.visible = Boolean(p);
      if (!p) continue;
      const idx = Math.max(0, IDS.indexOf(p.element));
      item.core.material = orbMats[idx];
      item.shell.material = shells[idx];
      item.trail.material = trails[idx];
      item.group.position.set(p.x, GROUND_Y + (p.y ?? 2.05), p.z);
      item.group.rotation.y = Math.atan2(p.vx, p.vz);
      const pulse = 1 + Math.sin(elapsed * 16 + i) * 0.1;
      item.core.scale.setScalar(0.22 * pulse);
      item.shell.scale.setScalar(0.44 * pulse);
      item.trail.scale.y = 0.8 + Math.sin(elapsed * 12 + i) * 0.1;
    }
    for (let i = projectiles.length; i < projectilePool.length; i++) projectilePool[i].group.visible = false;

    // Gameplay effects: slash bursts and ultimates.
    let impactSlot = 0;
    let ultSlot = 0;
    for (const e of effects) {
      const idx = Math.max(0, IDS.indexOf(e.element));
      if (e.kind === 'ultimate') {
        const item = ultimatePool[ultSlot++ % ultimatePool.length];
        if (!item) continue;
        const life = THREE.MathUtils.clamp((e.life ?? 24) / 24, 0, 1);
        const grow = 1 - life;
        item.group.visible = true;
        item.group.position.set(e.x, GROUND_Y, e.z);
        item.group.scale.set(grow * 2.6 + 0.4, 1, grow * 2.6 + 0.4);
        item.beam.material.color.set(ELEMENT_COLORS[idx]);
        item.ring.material.color.set(ELEMENT_COLORS[idx]);
        item.beam.material.opacity = 0.3 * life;
        item.ring.material.opacity = 0.75 * life;
        item.ring.scale.setScalar(0.7 + grow * 0.7);
      } else {
        const item = impactPool[impactSlot++ % impactPool.length];
        if (!item) continue;
        const life = THREE.MathUtils.clamp((e.life ?? 8) / 8, 0, 1);
        item.group.visible = true;
        const blocked = e.kind === 'block';
        item.group.position.set(e.x, GROUND_Y + (e.y ?? 0.14), e.z);
        item.ring.rotation.x = blocked ? 0 : Math.PI / 2;
        // A parry ring should remain readable between overlapping forearms.
        item.ring.material.depthTest = !blocked;
        item.ring.renderOrder = blocked ? 2 : 0;
        item.ring.material.color.set(blocked ? 0xcafaff : ELEMENT_COLORS[idx]);
        item.flash.material.color.set(blocked ? 0x71eaff : ELEMENT_COLORS[idx]);
        item.ring.scale.setScalar((blocked ? 1.55 : 0.4) + (1 - life) * 0.7);
        item.ring.material.opacity = life * 0.6;
        item.flash.scale.setScalar((blocked ? 1.6 : 0.5) + (1 - life) * 0.8);
        item.flash.material.opacity = reduceFlash ? 0 : life * (blocked ? 0.38 : 0.4);
      }
    }
    for (let i = 0; i < impactPool.length; i++) {
      if (i >= Math.min(impactSlot, impactPool.length)) impactPool[i].group.visible = false;
    }
    for (let i = 0; i < ultimatePool.length; i++) {
      if (i >= Math.min(ultSlot, ultimatePool.length)) ultimatePool[i].group.visible = false;
    }

    // Ambient motion.
    for (const b of braziers) {
      b.crystal.rotation.y = elapsed * 0.7 + b.seed;
      b.crystal.position.y = b.baseY + Math.sin(elapsed * 1.6 + b.seed) * 0.05;
      b.halo.material.opacity = 0.35 + Math.sin(elapsed * 2.4 + b.seed) * 0.12;
    }
    for (const s of seals) {
      s.seal.material.opacity = 0.24 + Math.sin(elapsed * 1.5 + s.angle) * 0.09;
      s.glyph.material.opacity = 0.36 + Math.sin(elapsed * 1.9 + s.angle) * 0.1;
    }
    updateSnowfall(snowfall, dt, GROUND_Y);
    updateSparks(dt);
    renderer.render(scene, camera);
  }

  function spawnImpact(x, y, z, element, kind) {
    const item = sparkPool.find((p) => p.life <= 0) || sparkPool[0];
    const idx = Math.max(0, IDS.indexOf(element));
    item.life = 1;
    item.kind = kind;
    item.group.visible = true;
    item.group.position.set(x, y, z);
    item.ring.material.color.set(ELEMENT_COLORS[idx]);
    item.flash.material.color.set(ELEMENT_COLORS[idx]);
    item.ring.scale.setScalar(kind === 'hit' ? 0.55 : 0.9);
    item.flash.scale.setScalar(kind === 'hit' ? 1.9 : 1.2);
    item.ring.material.opacity = kind === 'hit' ? 0.95 : 0.35;
    item.flash.material.opacity = kind === 'hit' ? 0.75 : 0.25;
  }

  function updateSparks(dt) {
    for (const item of sparkPool) {
      if (item.life <= 0) { if (item.group.visible) item.group.visible = false; continue; }
      item.life = Math.max(0, item.life - dt * 3.1);
      item.ring.scale.multiplyScalar(1 + dt * 3.4);
      item.ring.material.opacity = item.life * (item.kind === 'hit' ? 0.95 : 0.35);
      item.flash.material.opacity = item.life * (item.kind === 'hit' ? 0.75 : 0.25);
      item.flash.scale.setScalar((item.kind === 'hit' ? 2 : 1.2) * (0.7 + (1 - item.life) * 0.8));
      if (item.life === 0) item.group.visible = false;
    }
  }

  return { render, ready: Promise.resolve() };
}

/* --- environment builders --------------------------------------------- */

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function makeSnowTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#b3c4d6');
  g.addColorStop(0.45, '#8ea5bc');
  g.addColorStop(1, '#c6d3e0');
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 512);
  let seed = 3107;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 4200; i++) {
    const r = 1 + rnd() * 7;
    x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(56,92,130,.04)';
    x.beginPath();
    x.ellipse(rnd() * 512, rnd() * 512, r * 1.9, r * 0.5, rnd() * Math.PI, 0, Math.PI * 2);
    x.fill();
  }
  for (let i = 0; i < 42; i++) {
    x.strokeStyle = 'rgba(255,255,255,.05)';
    x.lineWidth = 1 + rnd() * 2;
    x.beginPath();
    const sy = rnd() * 512;
    x.moveTo(-20, sy);
    x.bezierCurveTo(140, sy - 20 + rnd() * 40, 320, sy + 18 - rnd() * 34, 540, sy - 8 + rnd() * 20);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  t.anisotropy = maxAniso;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSoftPatch() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 24, 128, 128, 128);
  g.addColorStop(0, 'rgba(208,226,240,.6)');
  g.addColorStop(0.55, 'rgba(158,184,208,.36)');
  g.addColorStop(1, 'rgba(150,176,202,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function makeArenaSigil() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d');
  x.translate(512, 512);
  x.strokeStyle = 'rgba(255,236,196,.9)';
  x.fillStyle = 'rgba(255,236,196,.9)';
  x.lineWidth = 4;
  const ring = (r, w = 3) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); };
  ring(478, 6);
  ring(438, 2);
  ring(300, 3);
  ring(214, 2);
  ring(96, 2);
  x.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    x.beginPath();
    x.moveTo(Math.cos(a) * 96, Math.sin(a) * 96);
    x.lineTo(Math.cos(a) * 438, Math.sin(a) * 438);
    x.stroke();
    const ax = Math.cos(a) * 470, ay = Math.sin(a) * 470;
    x.save(); x.translate(ax, ay); x.rotate(a + Math.PI / 2);
    x.beginPath(); x.moveTo(-9, 10); x.lineTo(9, 10); x.lineTo(0, -8); x.closePath(); x.stroke();
    x.restore();
    for (let k = 1; k < 8; k++) {
      const aa = a + k * 0.08;
      x.beginPath();
      x.moveTo(Math.cos(aa) * 300, Math.sin(aa) * 300);
      x.lineTo(Math.cos(aa) * 330, Math.sin(aa) * 330);
      x.stroke();
    }
  }
  x.lineWidth = 3;
  x.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = i * Math.PI / 3 - Math.PI / 6;
    const r = i % 2 ? 250 : 268;
    if (i === 0) x.moveTo(Math.cos(a) * 268, Math.sin(a) * 268);
    else x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  x.closePath();
  x.stroke();
  x.globalAlpha = 0.6;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    x.beginPath(); x.arc(Math.cos(a) * 384, Math.sin(a) * 384, 3.2, 0, Math.PI * 2); x.fill();
  }
  x.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function makeContactTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(10,22,36,.9)');
  g.addColorStop(0.42, 'rgba(26,45,64,.42)');
  g.addColorStop(1, 'rgba(30,50,72,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function makeRuneTexture(index) {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const x = c.getContext('2d');
  x.translate(48, 48);
  x.strokeStyle = '#ffffff';
  x.lineWidth = 4;
  x.beginPath();
  const sides = 3 + (index % 4);
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2 + index * 0.4;
    const r = 30;
    if (i === 0) x.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  x.closePath();
  x.stroke();
  x.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = index + i * 2.1;
    x.moveTo(0, 0);
    x.lineTo(Math.cos(a) * 22, Math.sin(a) * 22);
  }
  x.stroke();
  return new THREE.CanvasTexture(c);
}

function addSky(scene, fogColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const x = canvas.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#050b1a');
  g.addColorStop(0.42, '#112845');
  g.addColorStop(0.72, '#3a5068');
  g.addColorStop(1, '#735b57');
  x.fillStyle = g;
  x.fillRect(0, 0, 1024, 512);
  let seed = 883;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // Aurora-like veils behind the mountains.
  for (let i = 0; i < 5; i++) {
    const cx = 180 + rnd() * 700, cy = 130 + rnd() * 120;
    const rg = x.createRadialGradient(cx, cy, 10, cx, cy, 180 + rnd() * 120);
    rg.addColorStop(0, i % 2 ? 'rgba(60,150,190,.13)' : 'rgba(120,90,190,.09)');
    rg.addColorStop(1, 'rgba(60,110,170,0)');
    x.fillStyle = rg;
    x.fillRect(cx - 300, cy - 300, 600, 600);
  }
  for (let i = 0; i < 180; i++) {
    const sx = rnd() * 1024, sy = rnd() * 320, r = 0.4 + rnd() * 1.5;
    x.fillStyle = `rgba(226,242,255,${0.12 + rnd() * 0.4})`;
    x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 20), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.set(0, 6, -10);
  scene.add(sky);

  const moonGroup = new THREE.Group();
  moonGroup.position.set(-7, 11, -58);
  scene.add(moonGroup);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(5.4, 48), new THREE.MeshBasicMaterial({
    map: makeGlowTexture(), color: 0xa6dcff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  moonGroup.add(halo);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 64), new THREE.MeshBasicMaterial({ color: 0xeaf4ff, fog: false }));
  moonGroup.add(disc);
  const crater = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), new THREE.MeshBasicMaterial({ color: 0xc4d8ea, transparent: true, opacity: 0.5, fog: false }));
  crater.position.set(0.5, 0.4, 0.01);
  moonGroup.add(crater);
}

function addMountains(scene) {
  const layers = [
    { z: -46, color: 0x16273f, y: 3.4, pts: [[-56, -4], [-40, 3], [-29, 0], [-17, 9], [-8, 2], [1, 11], [11, 4], [22, 9], [33, 2], [45, 7], [58, -4]] },
    { z: -36, color: 0x223a54, y: 2.8, pts: [[-52, -5], [-40, 1], [-30, -1], [-19, 6], [-9, 0], [-2, 7], [6, 1], [16, 8], [26, 0], [37, 5], [50, -5]] },
    { z: -26, color: 0x35516b, y: 2.1, pts: [[-42, -6], [-28, -1], [-19, 3], [-10, -1], [0, 5], [9, -1], [19, 4], [29, -1], [41, -6]] },
  ];
  for (let k = 0; k < layers.length; k++) {
    const layer = layers[k];
    const shape = new THREE.Shape();
    shape.moveTo(layer.pts[0][0], layer.pts[0][1]);
    for (let i = 1; i < layer.pts.length; i++) shape.lineTo(layer.pts[i][0], layer.pts[i][1]);
    shape.lineTo(58, -14);
    shape.lineTo(-56, -14);
    shape.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: layer.color, side: THREE.DoubleSide }));
    m.position.set(0, layer.y, layer.z);
    scene.add(m);
    if (k < 2) {
      for (let i = 1; i < layer.pts.length - 1; i += 3) {
        const [px, py] = layer.pts[i];
        if (py < 3) continue;
        const capShape = new THREE.Shape();
        capShape.moveTo(px - 2.2, py - 1.1);
        capShape.lineTo(px, py + 0.2);
        capShape.lineTo(px + 2.3, py - 1.0);
        capShape.closePath();
        const cap = new THREE.Mesh(new THREE.ShapeGeometry(capShape), new THREE.MeshBasicMaterial({ color: k === 0 ? 0x8aa4bc : 0xb3c4d2, transparent: true, opacity: 0.5 }));
        cap.position.set(0, layer.y - 0.02, layer.z + 0.02);
        scene.add(cap);
      }
    }
  }
}

function addTemple(scene, mat, stone, trimStone) {
  const group = new THREE.Group();
  group.position.set(5.4, GROUND_Y, -17);
  scene.add(group);
  const dark = mat(0x415064, 0.86, 0.06);
  const red = mat(0x74343a, 0.78, 0.02);
  const gold = mat(0xb9884a, 0.45, 0.6, 0x2a1505, 0.1);
  const lantern = mat(0xffb258, 0.3, 0.05, 0xff8b31, 1.8);
  const box = (w, h, d, x, y, z, material) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    o.position.set(x, y, z);
    o.castShadow = true; o.receiveShadow = true;
    group.add(o);
    return o;
  };
  box(5.2, 0.6, 3, 0, 0.3, 0, stone);
  box(3.4, 0.2, 2.3, 0, 0.74, 0, trimStone);
  box(2.8, 0.9, 1.9, 0, 1.3, -0.2, dark);
  for (const x of [-1.3, 1.3]) for (const z of [-0.8, 0.8]) box(0.2, 2.4, 0.2, x, 1.85, z, red);
  box(3.7, 0.26, 0.24, 0, 2.9, -0.86, gold);
  for (const x of [-1.7, 1.7]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2, 0.16), red);
    brace.position.set(x, 2.1, 0);
    brace.rotation.z = x < 0 ? -0.22 : 0.22;
    group.add(brace);
  }
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-3, 0);
  roofShape.quadraticCurveTo(-2, 0.75, 0, 0.62);
  roofShape.quadraticCurveTo(2, 0.75, 3, 0);
  roofShape.lineTo(2.7, -0.2);
  roofShape.quadraticCurveTo(1.6, 0.3, 0, 0.28);
  roofShape.quadraticCurveTo(-1.6, 0.3, -2.7, -0.2);
  roofShape.closePath();
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(roofShape, { depth: 2.8, bevelEnabled: true, bevelSegments: 1, bevelSize: 0.06, bevelThickness: 0.06 }), dark);
  roof.position.set(0, 3.14, -1.4);
  roof.castShadow = true;
  group.add(roof);
  for (const x of [-2.4, 2.4]) {
    box(0.28, 0.55, 0.26, x, 1.25, 1.2, lantern);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(), color: 0xffb258, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(1.4, 1.4, 1);
    glow.position.set(x, 1.35, 1.25);
    group.add(glow);
  }
  return group;
}

function addTrees(scene, mat) {
  const trunk = new THREE.CylinderGeometry(0.13, 0.3, 1, 7);
  const foliage = new THREE.ConeGeometry(1, 1, 7);
  const trunkM = mat(0x2b3a40, 0.94);
  const leafM = [mat(0x14383b, 0.96), mat(0x19454a, 0.96)];
  const snowM = mat(0xcbdceb, 0.94);
  const trees = [[-14.5, -15, 9], [14.8, -15, 8], [-17.5, -21, 10], [18.2, -22, 9], [-9.6, -25, 7], [10.6, -27, 7]];
  for (const [x, z, height] of trees) {
    const group = new THREE.Group();
    group.position.set(x, GROUND_Y, z);
    group.scale.setScalar(height / 7.5);
    scene.add(group);
    const stem = new THREE.Mesh(trunk, trunkM);
    stem.position.y = 3.2;
    stem.scale.set(1, 6.4, 1);
    stem.castShadow = true;
    group.add(stem);
    for (let j = 0; j < 4; j++) {
      const y = 1 + j * 1.02;
      const r = 2.1 - j * 0.36;
      const h = 2.3;
      const green = new THREE.Mesh(foliage, leafM[j % 2]);
      green.position.set(0, y + h * 0.4, 0);
      green.scale.set(r, h, r);
      green.castShadow = true;
      group.add(green);
      const cap = new THREE.Mesh(foliage, snowM);
      cap.position.set(0, y + h * 0.55, 0);
      cap.scale.set(r * 0.8, h * 0.62, r * 0.8);
      cap.castShadow = true;
      group.add(cap);
    }
  }
}

function addWallAndPylons(scene, mat, trimStone) {
  const wall = mat(0x3b4a5c, 0.92);
  const trim = mat(0x5b6d80, 0.8, 0.08);
  const broken = new THREE.Group();
  broken.position.set(-13, GROUND_Y, -14);
  scene.add(broken);
  const add = (w, h, d, x, y, z, material, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.castShadow = true; m.receiveShadow = true;
    broken.add(m);
  };
  add(7.4, 1.2, 1, 0, 0.6, 0, wall);
  for (const side of [-1, 1]) {
    add(0.76, 4.4, 0.9, side * 3.4, 2.2, 0, trim);
    add(0.9, 0.3, 1.05, side * 3.4, 4.42, 0, trimStone);
  }
  add(1.2, 0.4, 1.05, 3.4, 4.7, 0, wall, -0.12);
  add(3.2, 0.7, 0.8, 0, 2.2, 0, trim, 0.03);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    const x = Math.cos(a) * 12, z = Math.sin(a) * 8 - 12;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2 + (i % 2), 0.55), wall);
    pylon.position.set(x, GROUND_Y + 1.2, z);
    pylon.rotation.y = -a;
    pylon.castShadow = true;
    scene.add(pylon);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.7, 4), trim);
    cap.position.set(x, GROUND_Y + 2.4 + (i % 2), z);
    cap.rotation.y = Math.PI / 4;
    scene.add(cap);
  }
}

function addSnowBanks(scene, mat) {
  const snow = mat(0xd2e0ec, 0.96);
  const rock = mat(0x586a7a, 0.9);
  for (const [x, z, s] of [[-12.4, 4.5, 1.7], [12.8, 5, 1.9], [-10.2, 7.4, 1.1], [10.5, 7.6, 1.2], [-14, 1.5, 1.4]]) {
    const bank = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 9), snow);
    bank.position.set(x, GROUND_Y + 0.2, z);
    bank.scale.set(s, 0.5, s * 0.75);
    bank.receiveShadow = true; bank.castShadow = true;
    scene.add(bank);
    for (let i = 0; i < 2; i++) {
      const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), rock);
      pebble.position.set(x + (i ? -0.5 : 0.44), GROUND_Y + 0.14, z + (i ? 0.15 : -0.2));
      pebble.scale.set(1, 0.6, 0.85);
      pebble.castShadow = true;
      scene.add(pebble);
    }
  }
}

function addSnowfall(scene, glowTex) {
  const count = 170;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count * 3);
  let seed = 7821;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() - 0.5) * 38;
    positions[i * 3 + 1] = rand() * 18;
    positions[i * 3 + 2] = -16 + rand() * 24;
    speeds[i * 3] = (rand() - 0.5) * 0.32;
    speeds[i * 3 + 1] = 0.28 + rand() * 0.5;
    speeds[i * 3 + 2] = (rand() - 0.5) * 0.14;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geom, new THREE.PointsMaterial({
    color: 0xeaf5ff, size: 0.07, map: glowTex, transparent: true, opacity: 0.6, depthWrite: false, sizeAttenuation: true,
    blending: THREE.AdditiveBlending,
  }));
  scene.add(points);
  return { positions, speeds, geom, count, rand };
}

function updateSnowfall(snow, dt, groundY) {
  const { positions, speeds, geom, count, rand } = snow;
  for (let i = 0; i < count; i++) {
    const n = i * 3;
    positions[n] += speeds[n] * dt + Math.sin((positions[n + 1] + i) * 0.5) * 0.001;
    positions[n + 1] -= speeds[n + 1] * dt;
    positions[n + 2] += speeds[n + 2] * dt;
    if (positions[n + 1] < groundY + 0.2) {
      positions[n] = (rand() - 0.5) * 38;
      positions[n + 1] = 9 + rand() * 9;
      positions[n + 2] = -16 + rand() * 24;
    }
  }
  geom.attributes.position.needsUpdate = true;
}
