import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildStyleLibrary, makeSquishMaterial, makeFillMaterial } from './archery-models.js';

const COUNT = 1000;
const MILESTONES = [100, 200, 400, 800, 1000];
const BEST_KEY = 'nie-archery-best';
const mobile = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;

const canvas = document.getElementById('stage');
const scoreEl = document.getElementById('score');
const banner = document.getElementById('banner');
const flash = document.getElementById('flash');
const legend = document.getElementById('legend');
const endEl = document.getElementById('end');
const hint = document.getElementById('hint');
const loadEl = document.getElementById('load');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1 : 1.2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.92;
scene.fog = new THREE.Fog(0xf0d4e8, 28, mobile ? 120 : 150);

const camera = new THREE.PerspectiveCamera(52, 1, 0.08, 240);
camera.position.set(innerWidth < innerHeight ? 0.42 : 1.22, innerWidth < innerHeight ? 1.32 : 0.78, innerWidth < innerHeight ? 4.55 : 3.25);

const hemi = new THREE.HemisphereLight(0xfff6fb, 0xd7c4e8, 0.55);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff1e4, 1.55);
key.position.set(-3.2, 6.4, 4.2);
key.castShadow = true;
key.shadow.mapSize.set(mobile ? 1024 : 1536, mobile ? 1024 : 1536);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -3, near: 0.5, far: 22 });
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.03;
key.shadow.radius = 4;
scene.add(key);
scene.add(key.target);
const rim = new THREE.DirectionalLight(0xd4c4ff, 1.05);
rim.position.set(3.4, 2.4, -3.2);
scene.add(rim);
const fill = new THREE.DirectionalLight(0xffd6ea, 0.35);
fill.position.set(0, 2, 6);
scene.add(fill);

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#fff7fc');
  grd.addColorStop(0.38, '#f7d7ee');
  grd.addColorStop(0.72, '#e7d4f6');
  grd.addColorStop(1, '#f6e4d4');
  g.fillStyle = grd;
  g.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(180, 24, 16),
  new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })
);
scene.add(sky);

const bokehGeo = new THREE.BufferGeometry();
const bokehN = mobile ? 28 : 46;
const bokehPos = new Float32Array(bokehN * 3);
const bokehCol = new Float32Array(bokehN * 3);
for (let i = 0; i < bokehN; i++) {
  bokehPos[i * 3] = (Math.random() - 0.5) * 28;
  bokehPos[i * 3 + 1] = 1.2 + Math.random() * 8;
  bokehPos[i * 3 + 2] = -4 - Math.random() * 70;
  const hue = 0.9 + Math.random() * 0.12;
  const col = new THREE.Color().setHSL(hue, 0.45, 0.78);
  bokehCol[i * 3] = col.r; bokehCol[i * 3 + 1] = col.g; bokehCol[i * 3 + 2] = col.b;
}
bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
bokehGeo.setAttribute('color', new THREE.BufferAttribute(bokehCol, 3));
const bokeh = new THREE.Points(bokehGeo, new THREE.PointsMaterial({
  size: 0.55, vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, sizeAttenuation: true,
}));
scene.add(bokeh);

function groundTexture() {
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(S * 0.5, S * 0.5, 20, S * 0.5, S * 0.5, S * 0.5);
  grd.addColorStop(0, '#fff8fc');
  grd.addColorStop(0.7, '#f6e7f2');
  grd.addColorStop(1, '#ead6ea');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.18)' : 'rgba(180,140,170,.06)';
    g.beginPath();
    g.arc(Math.random() * S, Math.random() * S, 0.6 + Math.random() * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 40);
  tex.anisotropy = 4;
  return tex;
}

const library = buildStyleLibrary(mobile);
const maxRadius = Math.max(...library.map(s => s.radius));
const SPACING = Math.min(1.02, Math.max(0.78, maxRadius * 2.08));
const START_Z = -1.7;

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(16, COUNT * SPACING + 36),
  new THREE.MeshPhysicalMaterial({ map: groundTexture(), color: 0xf3e4f0, roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.22 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0, START_Z - COUNT * SPACING * 0.5);
ground.receiveShadow = true;
scene.add(ground);

const lane = new THREE.Mesh(
  new THREE.PlaneGeometry(1.35, COUNT * SPACING + 10),
  new THREE.MeshPhysicalMaterial({ color: 0xfff4ea, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 })
);
lane.rotation.x = -Math.PI / 2;
lane.position.set(0, 0.008, ground.position.z);
lane.receiveShadow = true;
scene.add(lane);

const dummy = new THREE.Object3D();
const white = new THREE.Color(0xffffff);
const fillColor = new THREE.Color();
const squishies = [];
const batches = library.map((style, styleIndex) => {
  const count = Math.ceil(COUNT / library.length) + 2;
  const hiMat = makeSquishMaterial(style.look, false);
  const loMat = makeSquishMaterial(style.look, true);
  const fillMat = makeFillMaterial(style.fill);
  const hi = new THREE.InstancedMesh(style.hi, hiMat, count);
  const lo = new THREE.InstancedMesh(style.lo, loMat, count);
  const burst = new THREE.InstancedMesh(style.lo, fillMat, count);
  for (const mesh of [hi, lo, burst]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  hi.castShadow = !mobile;
  return { style, styleIndex, hi, lo, burst, slots: [] };
});

const shadowMesh = new THREE.InstancedMesh(
  new THREE.CircleGeometry(1, 16),
  new THREE.MeshBasicMaterial({ color: 0x6a4060, transparent: true, opacity: 0.16, depthWrite: false }),
  COUNT
);
shadowMesh.frustumCulled = false;
scene.add(shadowMesh);

const extraIndex = { apple: [], ice: [], stick: [], keys: [] };
for (let i = 0; i < COUNT; i++) {
  const id = library[i % library.length].id;
  if (id === 'redapple') extraIndex.apple.push(i);
  if (id === 'ice') extraIndex.ice.push(i);
  if (id === 'tanghulu') extraIndex.stick.push(i);
  if (id === 'keyboard') extraIndex.keys.push(i);
}
const stemMesh = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.012, 0.018, 0.11, 7),
  new THREE.MeshPhysicalMaterial({ color: 0x6b4226, roughness: 0.82 }),
  Math.max(1, extraIndex.apple.length)
);
const leafMesh = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.055, 8, 6),
  new THREE.MeshPhysicalMaterial({ color: 0x3f8f3a, roughness: 0.5, clearcoat: 0.25 }),
  Math.max(1, extraIndex.apple.length)
);
const iceMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.28, 0.018, 0.06),
  new THREE.MeshPhysicalMaterial({ color: 0xe2bd88, roughness: 0.78 }),
  Math.max(1, extraIndex.ice.length)
);
const stickMesh = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6),
  new THREE.MeshPhysicalMaterial({ color: 0xc9a06a, roughness: 0.7 }),
  Math.max(1, extraIndex.stick.length)
);
const keyMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.055, 0.028, 0.048),
  new THREE.MeshPhysicalMaterial({ color: 0xe7d3f4, roughness: 0.32, clearcoat: 0.6 }),
  Math.max(1, extraIndex.keys.length * 12)
);
for (const mesh of [stemMesh, leafMesh, iceMesh, stickMesh, keyMesh]) {
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = !mobile;
  scene.add(mesh);
}
leafMesh.geometry.scale(1.15, 0.22, 0.55);

for (let i = 0; i < COUNT; i++) {
  const styleIndex = i % library.length;
  const batch = batches[styleIndex];
  const slot = batch.slots.length;
  batch.slots.push(i);
  const style = library[styleIndex];
  squishies.push({
    i, styleIndex, slot,
    x: 0,
    y: 0,
    z: START_Z - i * SPACING,
    r: style.radius,
    h: style.height,
    pierced: false,
    pop: 0,
    phase: (i * 0.73) % (Math.PI * 2),
    yaw: ((i * 17) % 7 - 3) * 0.04,
    lod: 'hi',
  });
}
for (const batch of batches) {
  batch.hi.count = batch.slots.length;
  batch.lo.count = batch.slots.length;
  batch.burst.count = batch.slots.length;
}

function hideInstance(mesh, slot) {
  dummy.position.set(0, -20, 0);
  dummy.scale.setScalar(0);
  dummy.rotation.set(0, 0, 0);
  dummy.updateMatrix();
  mesh.setMatrixAt(slot, dummy.matrix);
}

function writeSquish(s, time) {
  const batch = batches[s.styleIndex];
  const breath = s.pierced ? 0 : Math.sin(time * 2.1 + s.phase) * 0.035;
  const pop = s.pierced ? s.pop : 0;
  let sx = 1 + breath * 0.6;
  let sy = 1 - breath;
  let sz = 1 + breath * 0.6;
  if (s.pierced) {
    if (pop < 0.16) {
      const t = pop / 0.16;
      sx = sz = 1 + t * 0.28;
      sy = 1 - t * 0.5;
    } else if (pop < 0.32) {
      const t = (pop - 0.16) / 0.16;
      sx = sz = 1.28 + t * 0.12;
      sy = 0.5 + t * 0.55;
    } else {
      const t = Math.min(1, (pop - 0.32) / 0.4);
      sx = sz = 1.4 * (1 - t) + 0.55;
      sy = 1.05 * (1 - t) + 0.07;
    }
  }
  dummy.position.set(s.x, 0.01, s.z);
  dummy.rotation.set(0, s.yaw, s.pierced ? pop * 0.15 : Math.sin(time * 1.4 + s.phase) * 0.03);
  dummy.scale.set(Math.max(0.08, sx), Math.max(s.pierced ? 0.06 : 0.12, sy), Math.max(0.08, sz));
  dummy.updateMatrix();

    const near = s.z < camera.position.z + 1 && s.z > camera.position.z - 9;
  if (s.pierced && pop >= 1) {
    dummy.scale.set(0.62, 0.07, 0.62);
    dummy.position.y = 0.012;
    dummy.updateMatrix();
    hideInstance(batch.hi, s.slot);
    batch.lo.setMatrixAt(s.slot, dummy.matrix);
    hideInstance(batch.burst, s.slot);
  } else if (near) {
    batch.hi.setMatrixAt(s.slot, dummy.matrix);
    hideInstance(batch.lo, s.slot);
    hideInstance(batch.burst, s.slot);
  } else {
    hideInstance(batch.hi, s.slot);
    batch.lo.setMatrixAt(s.slot, dummy.matrix);
    hideInstance(batch.burst, s.slot);
  }

  dummy.position.set(s.x, 0.012, s.z);
  dummy.rotation.set(-Math.PI / 2, 0, 0);
  const sh = s.r * (s.pierced ? 1.25 : 1.05);
  dummy.scale.set(sh, sh * 0.72, 1);
  dummy.updateMatrix();
  shadowMesh.setMatrixAt(s.i, dummy.matrix);
  writeExtras(s);
}

function placeExtra(mesh, slot, x, y, z, sx, sy, sz, hide) {
  if (hide) {
    dummy.position.set(0, -20, 0);
    dummy.scale.setScalar(0);
    dummy.rotation.set(0, 0, 0);
  } else {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sx, sy, sz);
  }
  dummy.updateMatrix();
  mesh.setMatrixAt(slot, dummy.matrix);
}

function writeExtras(s) {
  const hide = s.pierced;
  const id = library[s.styleIndex].id;
  if (id === 'redapple') {
    const slot = extraIndex.apple.indexOf(s.i);
    placeExtra(stemMesh, slot, s.x, s.h + 0.04, s.z, 1, 1, 1, hide);
    placeExtra(leafMesh, slot, s.x + 0.06, s.h + 0.05, s.z, 1, 1, 1, hide);
  } else if (id === 'ice') {
    const slot = extraIndex.ice.indexOf(s.i);
    placeExtra(iceMesh, slot, s.x + s.r * 0.85, s.h * 0.42, s.z, 1, 1, 1, hide);
  } else if (id === 'tanghulu') {
    const slot = extraIndex.stick.indexOf(s.i);
    placeExtra(stickMesh, slot, s.x, s.h + 0.06, s.z, 1, 1, 1, hide);
  } else if (id === 'keyboard') {
    const slot = extraIndex.keys.indexOf(s.i);
    const style = library[s.styleIndex];
    for (let k = 0; k < 12; k++) {
      const col = k % 4, row = Math.floor(k / 4);
      const x = s.x + (col - 1.5) * style.halfX * 0.38;
      const z = s.z + (row - 1) * style.radius * 0.42;
      placeExtra(keyMesh, slot * 12 + k, x, s.h + 0.03, z, hide ? 0 : 1.15, hide ? 0 : 1.15, hide ? 0 : 1.15, hide);
    }
  }
}

function markBatches() {
  for (const batch of batches) {
    batch.hi.instanceMatrix.needsUpdate = true;
    batch.lo.instanceMatrix.needsUpdate = true;
    batch.burst.instanceMatrix.needsUpdate = true;
  }
  shadowMesh.instanceMatrix.needsUpdate = true;
  stemMesh.instanceMatrix.needsUpdate = true;
  leafMesh.instanceMatrix.needsUpdate = true;
  iceMesh.instanceMatrix.needsUpdate = true;
  stickMesh.instanceMatrix.needsUpdate = true;
  keyMesh.instanceMatrix.needsUpdate = true;
}

function featherGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0.02, -0.17);
  shape.lineTo(0.15, -0.08);
  shape.quadraticCurveTo(0.17, 0.04, 0.08, 0.16);
  shape.lineTo(0.02, 0.12);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

function makeArrow() {
  const group = new THREE.Group();
  const wood = new THREE.MeshPhysicalMaterial({ color: 0xf3d7a4, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.18 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 1.22, 16), wood);
  shaft.rotation.x = Math.PI / 2;
  const wrap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.07, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xff8fb0, roughness: 0.4, clearcoat: 0.25 })
  );
  wrap.rotation.x = Math.PI / 2;
  wrap.position.z = 0.42;
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.04, 0.09, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xf2c56d, metalness: 0.86, roughness: 0.18, clearcoat: 0.35 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.z = -0.58;
  const headMat = new THREE.MeshPhysicalMaterial({
    color: 0xff4f8c, metalness: 0.84, roughness: 0.13, clearcoat: 0.62,
    emissive: 0x8a1848, emissiveIntensity: 0.26,
  });
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.52, 10), headMat);
  head.rotation.x = -Math.PI / 2;
  head.position.z = -0.86;
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.02);
  bladeShape.lineTo(0.11, 0.08);
  bladeShape.lineTo(0.02, 0.28);
  bladeShape.lineTo(0, 0.3);
  bladeShape.closePath();
  const bladeGeo = new THREE.ShapeGeometry(bladeShape);
  bladeGeo.rotateX(-Math.PI / 2);
  bladeGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(bladeGeo, headMat);
    blade.position.z = -0.62;
    blade.rotation.z = (i / 3) * Math.PI * 2;
    group.add(blade);
  }
  const ridge = new THREE.Mesh(
    new THREE.ConeGeometry(0.018, 0.5, 8),
    new THREE.MeshPhysicalMaterial({ color: 0xfff4f8, metalness: 0.95, roughness: 0.08 })
  );
  ridge.rotation.x = -Math.PI / 2;
  ridge.position.z = -0.88;
  const nock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.024, 0.09, 12),
    new THREE.MeshPhysicalMaterial({ color: 0xfff8f0, roughness: 0.28, clearcoat: 0.4 })
  );
  nock.rotation.x = Math.PI / 2;
  nock.position.z = 0.64;
  group.add(shaft, wrap, collar, head, ridge, nock);
  const featherGeo = featherGeometry();
  const featherMat = [
    new THREE.MeshPhysicalMaterial({ color: 0xff6f9c, roughness: 0.42, side: THREE.DoubleSide, clearcoat: 0.28 }),
    new THREE.MeshPhysicalMaterial({ color: 0xfff4ea, roughness: 0.46, side: THREE.DoubleSide }),
    new THREE.MeshPhysicalMaterial({ color: 0xffb7cc, roughness: 0.42, side: THREE.DoubleSide, clearcoat: 0.22 }),
  ];
  for (let i = 0; i < 3; i++) {
    const feather = new THREE.Mesh(featherGeo, featherMat[i]);
    feather.position.set(0, 0, 0.44);
    feather.rotation.z = (i / 3) * Math.PI * 2 + 0.4;
    group.add(feather);
  }
  group.scale.setScalar(mobile ? 0.88 : 1.06);
  return group;
}

const arrow = makeArrow();
scene.add(arrow);

const guideGeo = new THREE.BufferGeometry();
guideGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
const guide = new THREE.Line(guideGeo, new THREE.LineDashedMaterial({
  color: 0xe24d7c, dashSize: 0.11, gapSize: 0.09, transparent: true, opacity: 0.78,
}));
scene.add(guide);
const aimGlow = new THREE.PointLight(0xff8fb4, 1.15, 2.2, 2);
scene.add(aimGlow);
const aimDot = new THREE.Mesh(
  new THREE.SphereGeometry(0.035, 12, 10),
  new THREE.MeshBasicMaterial({ color: 0xff6f9c, transparent: true, opacity: 0.9 })
);
scene.add(aimDot);

const trailGeo = new THREE.BufferGeometry();
const trailPos = new Float32Array(36 * 3);
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffe7a8, transparent: true, opacity: 0.0 }));
scene.add(trail);
const trailPts = [];
const glow = new THREE.PointLight(0xffd27a, 0, 3.2, 2);
scene.add(glow);

const SHARD_N = mobile ? 160 : 240;
const DROP_N = mobile ? 180 : 280;
const shardMesh = new THREE.InstancedMesh(
  new THREE.TetrahedronGeometry(0.11, 0),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.02, flatShading: true }),
  SHARD_N
);
const dropMesh = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.05, 6, 5),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.02, transparent: true, opacity: 0.94 }),
  DROP_N
);
for (const mesh of [shardMesh, dropMesh]) {
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3);
  scene.add(mesh);
}
const shards = Array.from({ length: SHARD_N }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, sx: 0, sy: 0, sz: 0, scale: 1 }));
const drops = Array.from({ length: DROP_N }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, scale: 1 }));
let shardCursor = 0;
let dropCursor = 0;
const tint = new THREE.Color();

function hidePool(mesh, i) {
  dummy.position.set(0, -30, 0);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.setScalar(0);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}
for (let i = 0; i < SHARD_N; i++) hidePool(shardMesh, i);
for (let i = 0; i < DROP_N; i++) hidePool(dropMesh, i);

const hitRings = Array.from({ length: 7 }, () => {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.3, 22),
    new THREE.MeshBasicMaterial({ color: 0xfff7ef, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, life: 0 };
});
const hitFlashes = Array.from({ length: 5 }, () => {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0, depthWrite: false })
  );
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, life: 0 };
});
let ringCursor = 0;
let flashCursor = 0;

function spawnHitFx(s) {
  const style = library[s.styleIndex];
  const skin = style.skin;
  const fill = style.fill;
  const shardCount = mobile ? 5 : 7;
  const dropCount = mobile ? 7 : 10;
  for (let n = 0; n < shardCount; n++) {
    const i = shardCursor++ % SHARD_N;
    const bit = shards[i];
    const ang = (n / shardCount) * Math.PI * 2 + Math.random() * 0.4;
    bit.life = bit.max = 0.55 + Math.random() * 0.28;
    bit.x = s.x + Math.cos(ang) * s.r * 0.25;
    bit.y = s.h * 0.45;
    bit.z = s.z + Math.sin(ang) * s.r * 0.25;
    bit.vx = Math.cos(ang) * (1.6 + Math.random() * 1.8);
    bit.vy = 1.8 + Math.random() * 2.4;
    bit.vz = Math.sin(ang) * (1.6 + Math.random() * 1.8);
    bit.rx = Math.random() * 6; bit.ry = Math.random() * 6; bit.rz = Math.random() * 6;
    bit.sx = (Math.random() - 0.5) * 10;
    bit.sy = (Math.random() - 0.5) * 10;
    bit.sz = (Math.random() - 0.5) * 10;
    bit.scale = 0.95 + Math.random() * 0.85;
    tint.set(skin);
    shardMesh.setColorAt(i, tint);
  }
  for (let n = 0; n < dropCount; n++) {
    const i = dropCursor++ % DROP_N;
    const bit = drops[i];
    const ang = Math.random() * Math.PI * 2;
    bit.life = bit.max = 0.38 + Math.random() * 0.28;
    bit.x = s.x; bit.y = s.h * 0.5; bit.z = s.z;
    bit.vx = Math.cos(ang) * (0.8 + Math.random() * 2.2);
    bit.vy = 1.4 + Math.random() * 2.8;
    bit.vz = Math.sin(ang) * (0.8 + Math.random() * 2.2);
    bit.scale = 0.8 + Math.random() * 1.05;
    tint.set(fill);
    dropMesh.setColorAt(i, tint);
  }
  if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
  if (dropMesh.instanceColor) dropMesh.instanceColor.needsUpdate = true;

  const ringSlot = hitRings[ringCursor++ % hitRings.length];
  ringSlot.life = 0.28;
  ringSlot.mesh.visible = true;
  ringSlot.mesh.position.set(s.x, 0.05, s.z);
  ringSlot.mesh.scale.setScalar(0.7);
  ringSlot.mesh.material.opacity = 0.95;
  ringSlot.mesh.material.color.set(fill);

  const flashSlot = hitFlashes[flashCursor++ % hitFlashes.length];
  flashSlot.life = 0.12;
  flashSlot.mesh.visible = true;
  flashSlot.mesh.position.set(s.x, s.h * 0.55, s.z);
  flashSlot.mesh.scale.setScalar(0.6);
  flashSlot.mesh.material.opacity = 0.85;
  flashSlot.mesh.material.color.set(fill);
}

function updateHitFx(dt) {
  for (let i = 0; i < SHARD_N; i++) {
    const bit = shards[i];
    if (bit.life <= 0) continue;
    bit.life -= dt;
    bit.vy -= 7.5 * dt;
    bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.z += bit.vz * dt;
    bit.rx += bit.sx * dt; bit.ry += bit.sy * dt; bit.rz += bit.sz * dt;
    if (bit.y < 0.03) { bit.y = 0.03; bit.vy *= -0.28; bit.vx *= 0.72; bit.vz *= 0.72; }
    if (bit.life <= 0) { hidePool(shardMesh, i); continue; }
    const fade = Math.min(1, bit.life / 0.18);
    dummy.position.set(bit.x, bit.y, bit.z);
    dummy.rotation.set(bit.rx, bit.ry, bit.rz);
    dummy.scale.setScalar(bit.scale * fade);
    dummy.updateMatrix();
    shardMesh.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < DROP_N; i++) {
    const bit = drops[i];
    if (bit.life <= 0) continue;
    bit.life -= dt;
    bit.vy -= 8.2 * dt;
    bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.z += bit.vz * dt;
    if (bit.life <= 0 || bit.y < -0.05) { bit.life = 0; hidePool(dropMesh, i); continue; }
    const fade = Math.min(1, bit.life / 0.14);
    dummy.position.set(bit.x, bit.y, bit.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(bit.scale * fade);
    dummy.updateMatrix();
    dropMesh.setMatrixAt(i, dummy.matrix);
  }
  shardMesh.instanceMatrix.needsUpdate = true;
  dropMesh.instanceMatrix.needsUpdate = true;
  for (const slot of hitRings) {
    if (slot.life <= 0) continue;
    slot.life -= dt;
    const t = 1 - Math.max(0, slot.life) / 0.28;
    slot.mesh.scale.setScalar(0.7 + t * 2.4);
    slot.mesh.material.opacity = Math.max(0, slot.life / 0.28) * 0.9;
    if (slot.life <= 0) slot.mesh.visible = false;
  }
  for (const slot of hitFlashes) {
    if (slot.life <= 0) continue;
    slot.life -= dt;
    const t = 1 - Math.max(0, slot.life) / 0.12;
    slot.mesh.scale.setScalar(0.6 + t * 1.8);
    slot.mesh.material.opacity = Math.max(0, slot.life / 0.12) * 0.8;
    if (slot.life <= 0) slot.mesh.visible = false;
  }
}

function clearHitFx() {
  for (let i = 0; i < SHARD_N; i++) { shards[i].life = 0; hidePool(shardMesh, i); }
  for (let i = 0; i < DROP_N; i++) { drops[i].life = 0; hidePool(dropMesh, i); }
  shardMesh.instanceMatrix.needsUpdate = true;
  dropMesh.instanceMatrix.needsUpdate = true;
  for (const slot of hitRings) { slot.life = 0; slot.mesh.visible = false; }
  for (const slot of hitFlashes) { slot.life = 0; slot.mesh.visible = false; }
}

const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.35, 0.58, 48),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
);
ring.rotation.x = -Math.PI / 2;
scene.add(ring);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), mobile ? 0.12 : 0.18, 0.4, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const sounds = {
  pop: new Audio('sounds/pop.mp3'),
  crack: new Audio('sounds/crack1.mp3'),
  squish: new Audio('sounds/squish.mp3'),
  shatter: new Audio('sounds/shatter.mp3'),
};
const hitAudio = { ctx: null, bufs: {}, last: 0, loading: false };
function hitContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!hitAudio.ctx) hitAudio.ctx = playWhoosh.ctx || new Ctx();
  playWhoosh.ctx = hitAudio.ctx;
  if (hitAudio.ctx.state === 'suspended') hitAudio.ctx.resume().catch(() => {});
  return hitAudio.ctx;
}
function loadHitSounds() {
  const SND = window.NIE_SOUNDS;
  const ctx = hitContext();
  if (!SND || !ctx || hitAudio.loading) return;
  hitAudio.loading = true;
  for (const name of ['crack1', 'crack2', 'pop', 'squish', 'slime']) {
    SND.load(name).then(ab => ctx.decodeAudioData(ab.slice(0))).then(buf => { hitAudio.bufs[name] = buf; }).catch(() => {});
  }
}
function playGrain(name, vol, pitch, maxDur) {
  const ctx = hitAudio.ctx;
  const buf = hitAudio.bufs[name];
  const SND = window.NIE_SOUNDS;
  if (!ctx || !buf || !SND) return false;
  const marks = SND.meta[name].on;
  if (!marks.length) return false;
  const mark = marks[(Math.random() * marks.length) | 0];
  const dur = Math.min(mark[1], maxDur);
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buf;
  src.playbackRate.value = pitch;
  const t = ctx.currentTime;
  const amp = vol / Math.max(0.08, mark[2]);
  gain.gain.setValueAtTime(amp, t);
  gain.gain.setValueAtTime(amp, t + dur / pitch * 0.65);
  gain.gain.linearRampToValueAtTime(0.0001, t + dur / pitch);
  src.connect(gain).connect(ctx.destination);
  src.start(t, mark[0], dur + 0.02);
  return true;
}
function playHit(combo) {
  const now = performance.now();
  if (now - hitAudio.last < 46) return;
  hitAudio.last = now;
  hitContext();
  const rise = Math.min(0.42, combo * 0.0035);
  const pitch = 0.94 + rise + Math.random() * 0.1;
  const crunch = Math.random() < 0.5 ? 'crack1' : 'crack2';
  const played = playGrain(crunch, 0.34, pitch, 0.14) && playGrain(Math.random() < 0.5 ? 'squish' : 'slime', 0.22, pitch * 0.96, 0.16);
  if (!played) {
    const src = Math.random() < 0.5 ? sounds.pop : sounds.crack;
    const node = src.cloneNode();
    node.volume = 0.4;
    node.playbackRate = pitch;
    node.play().catch(() => {});
  }
}
function playBig() {
  const node = sounds.shatter.cloneNode();
  node.volume = 0.5;
  node.play().catch(() => {});
}
let lastVibe = 0;
const hitPop = document.getElementById('hitPop');
function popScore(combo) {
  scoreEl.textContent = String(combo);
  scoreEl.classList.remove('bump');
  void scoreEl.offsetWidth;
  scoreEl.classList.add('bump');
  hitPop.textContent = combo >= 10 && combo % 10 === 0 ? '连击 ' + combo : '+1';
  hitPop.classList.remove('on');
  void hitPop.offsetWidth;
  hitPop.classList.add('on');
}

let phase = 'aim';
let score = 0;
let best = Number(localStorage.getItem(BEST_KEY) || 0);
let aimT = 0;
let bowAngle = 0;
let flightT = 0;
let timeScale = 1;
let slowMo = 0;
let shake = 0;
let zoomPulse = 0;
let perfect = false;
let nextIndex = 0;
let ended = false;
const hitMilestones = [];
const arrowPos = new THREE.Vector3();
const arrowDir = new THREE.Vector3(0, 0, -1);
let arrowSpeed = 16;
let bannerTimer = 0;
let ringLife = 0;
let flashTimer = 0;
let fps = 60;
let fpsFrames = 0;
let fpsClock = performance.now();

function aimDirection(angle, out) {
  return out.set(Math.sin(angle), 0, -Math.cos(angle)).normalize();
}

const aimTip = new THREE.Vector3();
const aimEnd = new THREE.Vector3();
function placeAimArrow(angle) {
  arrow.visible = true;
  arrow.position.set(0, mobile ? 0.34 : 0.4, mobile ? 1.72 : 1.22);
  arrow.rotation.set(0, -angle, 0);
  const dir = aimDirection(angle, arrowDir);
  arrow.updateMatrixWorld();
  aimTip.set(0, 0, -1.14);
  arrow.localToWorld(aimTip);
  aimEnd.copy(aimTip).addScaledVector(dir, 1.55);
  const pos = guide.geometry.attributes.position;
  pos.setXYZ(0, aimTip.x, aimTip.y, aimTip.z);
  pos.setXYZ(1, aimEnd.x, aimEnd.y, aimEnd.z);
  pos.needsUpdate = true;
  guide.computeLineDistances();
  guide.visible = true;
  aimGlow.position.copy(aimTip);
  aimGlow.intensity = 1.15;
  aimDot.position.copy(aimTip);
  aimDot.visible = true;
}

function playWhoosh() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = playWhoosh.ctx || (playWhoosh.ctx = new Ctx());
  const dur = 0.26;
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / data.length;
    data[i] = (Math.random() * 2 - 1) * (1 - t) * (1 - t);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1400, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.setSize(Math.round(w * 0.55), Math.round(h * 0.55));
  camera.aspect = w / h;
  camera.fov = w < h ? 54 : 46;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

function resetRun() {
  phase = 'aim';
  score = 0;
  aimT = 0;
  flightT = 0;
  timeScale = 1;
  slowMo = 0;
  shake = 0;
  zoomPulse = 0;
  perfect = false;
  nextIndex = 0;
  ended = false;
  hitMilestones.length = 0;
  trail.material.opacity = 0;
  trailPts.length = 0;
  glow.intensity = 0;
  placeAimArrow(0);
  clearHitFx();
  hitPop.classList.remove('on');
  scoreEl.classList.remove('bump');
  banner.classList.remove('on');
  legend.classList.remove('on');
  endEl.classList.remove('on');
  flash.style.opacity = '0';
  flashTimer = 0;
  document.getElementById('confetti').classList.remove('on');
  hint.style.display = '';
  scoreEl.textContent = '0';
  bloom.strength = mobile ? 0.12 : 0.18;
  for (const s of squishies) { s.pierced = false; s.pop = 0; }
}
resetRun();


function showBanner(level, title, sub) {
  banner.dataset.level = String(level);
  banner.querySelector('b').textContent = title;
  banner.querySelector('span').textContent = sub;
  banner.classList.remove('on');
  void banner.offsetWidth;
  banner.classList.add('on');
  bannerTimer = level === 1000 ? 2.8 : 1.7;
}

function triggerMilestone(n) {
  if (hitMilestones.includes(n)) return;
  hitMilestones.push(n);
  navigator.vibrate?.(n >= 800 ? [18, 40, 28, 40, 40] : 24);
  playBig();
  if (n === 100) {
    shake = 0.55;
    bloom.strength = 0.7;
    flash.style.background = 'radial-gradient(circle, rgba(255, 214, 120, .5), transparent 70%)';
    flash.style.opacity = '1';
    flashTimer = 0.45;
    showBanner(100, '连穿 100！', '箭还在往前冲');
  } else if (n === 200) {
    slowMo = 1.15;
    trail.material.opacity = 1;
    trail.material.color.set(0xffd15a);
    glow.intensity = 2.4;
    bloom.strength = 0.95;
    flash.style.background = 'radial-gradient(circle, rgba(255, 196, 64, .42), transparent 72%)';
    flash.style.opacity = '1';
    flashTimer = 0.55;
    showBanner(200, '金色轨迹', '慢下来，看清楚这一箭');
  } else if (n === 400) {
    shake = 0.4;
    bloom.strength = 1.05;
    flash.style.background = 'radial-gradient(circle, rgba(255, 120, 180, .36), transparent 70%)';
    flash.style.opacity = '1';
    flashTimer = 0.5;
    spawnConfetti();
    showBanner(400, '彩带爆开', '四百只，场面开始热闹了');
  } else if (n === 800) {
    zoomPulse = 1.25;
    ringLife = 1.15;
    ring.position.set(arrowPos.x, 0.08, arrowPos.z);
    ring.scale.setScalar(1);
    ring.material.opacity = 0.95;
    bloom.strength = 1.2;
    flash.style.background = 'linear-gradient(120deg, rgba(255,120,200,.4), rgba(120,210,255,.36), rgba(255,230,120,.36))';
    flash.style.opacity = '1';
    flashTimer = 0.7;
    showBanner(800, '彩虹冲击', '八百只，整条队伍都在震');
  } else if (n === 1000) {
    shake = 0.7;
    zoomPulse = 1.35;
    bloom.strength = 1.45;
    legend.classList.add('on');
    flash.style.background = 'radial-gradient(circle, rgba(255, 220, 120, .55), rgba(42, 18, 64, .2))';
    flash.style.opacity = '1';
    flashTimer = 1.2;
    showBanner(1000, 'PERFECT 1000', '一千只捏捏，一箭贯穿');
  }
}

function spawnConfetti() {
  const layer = document.getElementById('confetti');
  layer.innerHTML = '';
  for (let i = 0; i < 42; i++) {
    const bit = document.createElement('i');
    bit.style.left = Math.random() * 100 + '%';
    bit.style.background = `hsl(${Math.random() * 360}, 85%, 64%)`;
    bit.style.animationDelay = Math.random() * 0.25 + 's';
    layer.appendChild(bit);
  }
  layer.classList.add('on');
  setTimeout(() => layer.classList.remove('on'), 1500);
}

function pierce(i) {
  const s = squishies[i];
  if (s.pierced) return;
  s.pierced = true;
  s.pop = 0.001;
  score++;
  popScore(score);
  spawnHitFx(s);
  playHit(score);
  shake = Math.min(1.15, Math.max(shake, 0.2 + Math.min(0.5, score / 160)));
  const now = performance.now();
  if (now - lastVibe > 64) {
    lastVibe = now;
    navigator.vibrate?.(score > 40 ? 14 : 10);
  }
  if (MILESTONES.includes(score)) triggerMilestone(score);
}

function finishRun() {
  if (ended) return;
  ended = true;
  phase = 'end';
  if (score > best) {
    best = score;
    localStorage.setItem(BEST_KEY, String(best));
  }
  document.getElementById('endScore').textContent = String(score);
  document.getElementById('endBest').textContent = '最佳 ' + best + (score >= 1000 ? ' · 完美贯穿' : '');
  endEl.classList.add('on');
  hint.style.display = 'none';
}

function fire(forcePerfect) {
  if (phase !== 'aim') return;
  perfect = !!forcePerfect;
  const angle = perfect ? 0 : bowAngle;
  aimDirection(angle, arrowDir);
  arrowPos.copy(arrow.position);
  arrowSpeed = 15;
  flightT = 0;
  nextIndex = 0;
  phase = 'fly';
  arrow.visible = true;
  guide.visible = false;
  aimGlow.intensity = 0;
  aimDot.visible = false;
  glow.intensity = 1.3;
  glow.position.copy(arrowPos);
  camera.position.set(0.16, 1.92, arrowPos.z + 4.25);
  hint.style.display = 'none';
  navigator.vibrate?.(12);
  hitContext();
  loadHitSounds();
  playWhoosh();
}

function segmentHits(ax, az, bx, bz, s) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  let t = ((s.x - ax) * dx + (s.z - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = ax + dx * t, pz = az + dz * t;
  return Math.hypot(s.x - px, s.z - pz) <= s.r * 1.12;
}

function updateFlight(dt) {
  flightT += dt;
  arrowSpeed = Math.min(34, arrowSpeed + dt * 7);
  const prevX = arrowPos.x, prevZ = arrowPos.z;
  arrowPos.addScaledVector(arrowDir, arrowSpeed * dt);
  if (!perfect) {
    const drift = Math.sin(flightT * 2.4) * 0.18 + Math.sin(flightT * 0.7) * 0.05;
    arrowPos.x += drift * dt;
  }
  arrow.position.copy(arrowPos);
  arrow.lookAt(arrowPos.x + arrowDir.x, arrowPos.y, arrowPos.z + arrowDir.z);
  glow.position.copy(arrowPos);

  trailPts.push(arrowPos.clone());
  if (trailPts.length > 36) trailPts.shift();
  for (let i = 0; i < 36; i++) {
    const p = trailPts[Math.max(0, trailPts.length - 36 + i)] || arrowPos;
    trailPos[i * 3] = p.x; trailPos[i * 3 + 1] = p.y; trailPos[i * 3 + 2] = p.z;
  }
  trailGeo.attributes.position.needsUpdate = true;
  if (trail.material.opacity < 0.55) trail.material.opacity = 0.55;

  let missed = false;
  while (nextIndex < COUNT) {
    const s = squishies[nextIndex];
    if (s.z > prevZ + 0.4) { nextIndex++; continue; }
    if (s.z < arrowPos.z - 0.5) break;
    if (segmentHits(prevX, prevZ, arrowPos.x, arrowPos.z, s)) {
      pierce(nextIndex);
      nextIndex++;
    } else if (arrowPos.z < s.z - s.r) {
      missed = true;
      break;
    } else break;
  }
  if (nextIndex >= COUNT && score >= COUNT) {
    triggerMilestone(1000);
    phase = 'celebrate';
    setTimeout(finishRun, 1600);
    return;
  }
  if (missed || Math.abs(arrowPos.x) > 1.55 || arrowPos.z < START_Z - COUNT * SPACING - 2) finishRun();
}

function updateCamera(dt) {
  const flying = phase === 'fly' || phase === 'end' || phase === 'celebrate';
  const aimCam = new THREE.Vector3(innerWidth < innerHeight ? 0.42 : 1.22, innerWidth < innerHeight ? 1.32 : 0.78, innerWidth < innerHeight ? 4.55 : 3.25);
  if (flying) {
    camera.position.set(arrowPos.x * 0.1 + 0.18, 1.92 + zoomPulse * 0.16, arrowPos.z + 4.25);
  } else {
    camera.position.lerp(aimCam, 1 - Math.exp(-4.2 * dt));
  }
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake * 0.11;
    camera.position.y += (Math.random() - 0.5) * shake * 0.07;
    shake = Math.max(0, shake - dt * 2.4);
  }
  const lookZ = flying ? arrowPos.z - 0.15 : -2.0;
  camera.lookAt(flying ? arrowPos.x * 0.08 : 0.02, flying ? 0.22 : 0.36, lookZ);
  zoomPulse = Math.max(0, zoomPulse - dt * 0.8);
  key.position.set(camera.position.x - 3.2, 6.4, camera.position.z + 2.2);
  key.target.position.set(camera.position.x, 0.2, camera.position.z - 4);
  key.target.updateMatrixWorld();
  sky.position.copy(camera.position);
}

let last = performance.now();
function frame(now) {
  const raw = Math.min(0.033, (now - last) / 1000);
  last = now;
  fpsFrames++;
  if (now - fpsClock > 500) {
    fps = fpsFrames * 1000 / (now - fpsClock);
    fpsFrames = 0;
    fpsClock = now;
  }
  let dt = raw * timeScale;
  if (slowMo > 0) {
    dt *= 0.38;
    slowMo -= raw;
  }
  if (phase === 'aim') {
    aimT += raw;
    const omega = 1.55 + Math.min(0.7, aimT * 0.035);
    bowAngle = Math.sin(aimT * omega) * 0.30;
    placeAimArrow(bowAngle);
  }
  if (phase === 'fly') updateFlight(dt);

  const t = now / 1000;
  for (let i = 0; i < COUNT; i++) {
    const s = squishies[i];
    if (s.pierced && s.pop < 1) s.pop = Math.min(1, s.pop + dt * 3.8);
    const near = s.z < camera.position.z + 2 && s.z > camera.position.z - 22;
    if (near || (s.pierced && s.pop < 1) || i < 8) writeSquish(s, t);
  }
  markBatches();
  updateHitFx(dt);

  if (ringLife > 0) {
    ringLife -= dt;
    ring.scale.setScalar(1 + (1.15 - ringLife) * 8);
    ring.material.opacity = Math.max(0, ringLife);
    ring.material.color.setHSL((now / 400) % 1, 0.85, 0.62);
  }
  if (bannerTimer > 0) {
    bannerTimer -= raw;
    if (bannerTimer <= 0) banner.classList.remove('on');
  }
  if (flashTimer > 0) {
    flashTimer -= raw;
    if (flashTimer <= 0) flash.style.opacity = '0';
  }
  bloom.strength += ((mobile ? 0.12 : 0.18) - bloom.strength) * Math.min(1, raw * 0.8);

  updateCamera(raw);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function onTap(e) {
  if (e.target.closest && e.target.closest('#back, #end, button, a')) return;
  if (phase === 'aim') fire(false);
}
canvas.addEventListener('pointerdown', onTap);
document.getElementById('retry').onclick = () => resetRun();

for (let i = 0; i < COUNT; i++) writeSquish(squishies[i], 0);
markBatches();
if (loadEl) loadEl.remove();

window.__archery = {
  get score() { return score; },
  get phase() { return phase; },
  get milestones() { return hitMilestones.slice(); },
  get count() { return COUNT; },
  get bowAngle() { return bowAngle; },
  get fps() { return fps; },
  get draw() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pr: renderer.getPixelRatio() }; },
  get spacing() { return SPACING; },
  perfectShot() { fire(true); },
  setTimeScale(v) { timeScale = v; },
  styleCount: library.length,
};
window.__archeryDebug = () => {
  const s = squishies[0];
  const batch = batches[0];
  const m = new THREE.Matrix4();
  batch.hi.getMatrixAt(0, m);
  const p = new THREE.Vector3().setFromMatrixPosition(m);
  return {
    cam: camera.position.toArray(),
    first: { z: s.z, r: s.r, h: s.h, style: library[0].id },
    hiPos: p.toArray(),
    hiCount: batch.hi.count,
    children: scene.children.length,
    arrow: arrow.position.toArray(),
  };
};
window.__archeryReady = true;
requestAnimationFrame(frame);
