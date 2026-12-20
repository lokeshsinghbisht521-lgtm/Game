/* ELEMENTAL CLASH — cinematic arena renderer.
 *
 * Maple courtyard, combat lighting and effects.
 * Fighters are skinned humans from human-fighters.js. All pooled effects
 * are created once; the render loop only updates transforms and opacity.
 */
import { courtyard } from './courtyard.js';
import * as THREE from './vendor/three/three.module.js';
import { createFighter, updateFighter } from './human-fighters.js';
import { setEffectQuality } from './fighter-effects.js';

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
  const fogColor = 0x9bb2c4;
  scene.background = new THREE.Color(0x0b1424);
  scene.fog = new THREE.Fog(fogColor, 17, 60);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 160);
  camera.position.set(0, 3.4, 13);

  const renderer = new THREE.WebGLRenderer({ canvas: surface, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Adaptive quality ladder. Each level lowers resolution, shadow work and
  // aura sprite counts; the render loop picks the level from measured frame
  // time so weak integrated GPUs hold their frame rate.
  const QUALITY = [
    { name: 'high', dpr: 1.25, shadow: 1024, extent: 11, every: 1, aura: 0, petals: 1 },
    { name: 'high-', dpr: 0.9, shadow: 768, extent: 10, every: 1, aura: 0, petals: 1 },
    { name: 'balanced', dpr: 0.8, shadow: 512, extent: 9, every: 1, aura: 1, petals: 1 },
    { name: 'balanced-', dpr: 0.72, shadow: 512, extent: 9, every: 2, aura: 1, petals: 2 },
    { name: 'performance', dpr: 0.62, shadow: 384, extent: 8.5, every: 2, aura: 2, petals: 2 },
    { name: 'low', dpr: 0.55, shadow: 256, extent: 8.5, every: 3, aura: 2, petals: 3 },
  ];
  const params = new URLSearchParams(location.search);
  const auraOff = params.get('aura') === 'off';
  const forced = params.get('quality');
  let forcedLevel = forced === 'auto' || forced === null ? -1 : Math.max(0, Math.min(QUALITY.length - 1, Number(forced) || 0));
  let qualityLevel = forcedLevel >= 0 ? forcedLevel : 0;
  let shadowFrame = 0;

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  /* --- lighting ------------------------------------------------------- */
  scene.add(new THREE.HemisphereLight(0xa8c6e8, 0x655453, 1.1));
  // A camera-side fill keeps armour plates and faces readable; the sun and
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
  const sun = new THREE.DirectionalLight(0xbfe0ff, 2.35);
  sun.position.set(-9, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.camera.left = -14; sun.shadow.camera.right = 14;
  sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 36;
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const warmRim = new THREE.DirectionalLight(0xffba77, 2);
  warmRim.position.set(10, 4, -12);
  scene.add(warmRim);
  const coolFill = new THREE.DirectionalLight(0x5c9bff, 0.5);
  coolFill.position.set(-6, 3, 12);
  scene.add(coolFill);

  /* --- procedural textures ------------------------------------------- */
  const glowTex = makeGlowTexture();

  const driftPetals = courtyard(scene, GROUND_Y, maxAniso);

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

  function setCharacter(slot, element, variant = 0) {
    const existing = characters[slot];
    if (existing && existing.element === element && existing.variant === (variant ? 1 : 0)) return;
    if (existing) {
      scene.remove(existing.root);
      existing.disposed = true;
      existing.material?.dispose(); // Costume resources are shared across rigs.
    }
    const c = createFighter(element, variant);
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

  function applyQuality(level) {
    qualityLevel = level;
    const q = QUALITY[level];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    if (sun.shadow.mapSize.x !== q.shadow) {
      sun.shadow.mapSize.set(q.shadow, q.shadow);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -q.extent;
    cam.right = cam.top = q.extent;
    cam.updateProjectionMatrix();
    renderer.shadowMap.autoUpdate = q.every === 1;
    setEffectQuality(auraOff ? 3 : q.aura);
    surface.dataset.quality = q.name;
  }
  applyQuality(qualityLevel);
  let qualityTime = 0,
    qualityFrames = 0,
    goodWindows = 0,
    qualityCooldown = 0,
    probeWindows = 0,
    probePause = 0,
    lastNow = 0;
  function autoQuality() {
    if (forcedLevel >= 0) return;
    const now = performance.now();
    const real = lastNow ? (now - lastNow) / 1000 : 1 / 60;
    lastNow = now;
    qualityTime += Math.min(0.5, real);
    qualityFrames++;
    // Short probing windows at first so a slow GPU reaches its level quickly.
    if (qualityTime < (probeWindows < 5 ? 0.55 : 1.1)) return;
    const fps = qualityFrames / (qualityTime - probePause);
    probePause = 0;
    probeWindows++;
    qualityTime = 0;
    qualityFrames = 0;
    if (qualityCooldown > 0) qualityCooldown--;
    // Drop fast when below target. Climb back only with clear headroom for a
    // long steady run, so two neighbouring levels do not flip back and forth.
    if (fps < 55 && qualityLevel < QUALITY.length - 1) {
      applyQuality(qualityLevel + 1);
      goodWindows = 0;
      qualityCooldown = 5;
      probePause = 0;
    } else if (fps > 62 && qualityLevel > 0 && qualityCooldown === 0) {
      goodWindows += fps > 90 ? 3 : 1;
      if (goodWindows >= 6) {
        applyQuality(qualityLevel - 1);
        goodWindows = 0;
        qualityCooldown = 5;
        probePause = 0;
      }
    } else goodWindows = 0;
  }

  /* --- frame ---------------------------------------------------------- */
  let elapsed = 0;
  const colorTmp = new THREE.Color();

  function render(t, list = [], projectiles = [], effects = [], yaw = 0, delta = 1 / 60, props) {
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
      setCharacter(i, f.element, f.variant);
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

    const q = QUALITY[qualityLevel];
    driftPetals(elapsed, props, q.petals);
    updateSparks(dt);
    // Throttled shadow refresh on the lower levels: the sun is static, only
    // the two fighters move.
    if (q.every > 1) renderer.shadowMap.needsUpdate = ++shadowFrame % q.every === 0;
    renderer.render(scene, camera);
    autoQuality();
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

  return { render, ready: Promise.resolve(), resetFrameClock() { lastNow = 0; }, setQuality(value) {
    forcedLevel = value === 'auto' ? -1 : Number(value);
    lastNow = qualityTime = qualityFrames = goodWindows = qualityCooldown = probeWindows = probePause = 0;
    if (forcedLevel >= 0) applyQuality(forcedLevel);
  }};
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
