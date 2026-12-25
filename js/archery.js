import * as THREE from 'three';

const COUNT = 1000;
const SPACING = 0.62;
const START_Z = -1.55;
const RADIUS = 0.32;
const MILESTONES = [100, 200, 400, 800, 1000];
const BEST_KEY = 'nie-archery-best';

const STYLES = [
  ['键盘捏捏', 0xe7d7f2], ['苹果捏捏', 0xe23b3b], ['糖葫芦', 0xd62828], ['草莓大福', 0xfff4f6],
  ['芒果糯米糍', 0xffc44d], ['抹茶麻薯', 0x8fbf6a], ['焦糖布丁', 0xf0c36a], ['奥利奥冰淇淋', 0x3b2a28],
  ['流心烤红薯', 0xc46a32], ['酥皮菠萝包', 0xe8b85a], ['爆浆白桃', 0xffb7c5], ['脆皮捏捏', 0xf3c6d4],
  ['多层脆皮捏捏', 0xf6d7a8], ['汉堡捏捏', 0xe0a15a], ['薯条捏捏', 0xf2c14e], ['甜甜圈捏捏', 0xf4a6c1],
  ['胡萝卜捏捏', 0xf08a3a], ['热狗捏捏', 0xe7b07a], ['面包捏捏', 0xf0d2a0], ['脆皮冰激凌', 0xfff1dc],
  ['咸鸭蛋捏捏', 0xf7f1e4], ['芒果爆浆捏捏', 0xffb703], ['巧克力脆球捏捏', 0x6b3f2a], ['西瓜捏捏', 0x3f9d4a],
  ['草莓捏捏', 0xff5d73], ['苹果片捏捏', 0xf2f0c8], ['橙子柠檬片捏捏', 0xffb347], ['麦芽糖捏捏', 0xf6e2b3],
  ['粉珠捏捏', 0xff9ec4], ['蓝珠捏捏', 0x8ec5ff], ['积木捏捏', 0xff8fab], ['凡士林黄油条捏捏', 0xffe08a],
  ['碳酸小袋子捏捏', 0xd7f3ff], ['橘子气泡水捏捏', 0xffb15a], ['可乐气泡水捏捏', 0x6b3a2a], ['荔枝气泡水捏捏', 0xffe6f0],
  ['肥皂球捏捏', 0xd8f4ff], ['草莓蛋糕', 0xffd0dc], ['奶油小猫', 0xfff6ea], ['史莱姆', 0x9be7c4],
];

const canvas = document.getElementById('stage');
const scoreEl = document.getElementById('score');
const banner = document.getElementById('banner');
const flash = document.getElementById('flash');
const legend = document.getElementById('legend');
const endEl = document.getElementById('end');
const hint = document.getElementById('hint');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf8e8f5);
scene.fog = new THREE.Fog(0xf8e8f5, 22, 78);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 220);

scene.add(new THREE.HemisphereLight(0xfff7fb, 0xd7c4e4, 1.15));
const sun = new THREE.DirectionalLight(0xffffff, 1.05);
sun.position.set(4, 10, 6);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(18, COUNT * SPACING + 30),
  new THREE.MeshStandardMaterial({ color: 0xf3d7ea, roughness: 0.92 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0, START_Z - COUNT * SPACING * 0.5);
scene.add(ground);

const lane = new THREE.Mesh(
  new THREE.PlaneGeometry(1.15, COUNT * SPACING + 8),
  new THREE.MeshStandardMaterial({ color: 0xfff4fb, roughness: 0.8 })
);
lane.rotation.x = -Math.PI / 2;
lane.position.set(0, 0.01, ground.position.z);
scene.add(lane);

const squishGeo = new THREE.SphereGeometry(1, 14, 10);
const squishMat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.02 });
const squishMesh = new THREE.InstancedMesh(squishGeo, squishMat, COUNT);
squishMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(squishMesh);

const dummy = new THREE.Object3D();
const color = new THREE.Color();
const squishies = [];
for (let i = 0; i < COUNT; i++) {
  const style = STYLES[i % STYLES.length];
  const wobble = ((i * 17) % 7) * 0.012;
  squishies.push({
    x: 0,
    y: RADIUS * 0.92,
    z: START_Z - i * SPACING,
    r: RADIUS * (0.92 + ((i * 13) % 5) * 0.03),
    pierced: false,
    pop: 0,
    name: style[0],
    color: style[1],
    wobble,
  });
  color.set(style[1]);
  squishMesh.setColorAt(i, color);
}
squishMesh.instanceColor.needsUpdate = true;

const bow = new THREE.Group();
const bowMat = new THREE.MeshStandardMaterial({ color: 0xc9844a, roughness: 0.55 });
const limb = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 8, 24, Math.PI), bowMat);
limb.rotation.z = Math.PI / 2;
limb.rotation.y = Math.PI / 2;
bow.add(limb);
const stringMat = new THREE.LineBasicMaterial({ color: 0xfff7ea });
const stringGeo = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 0.72, 0),
  new THREE.Vector3(0, 0, 0.28),
  new THREE.Vector3(0, -0.72, 0),
]);
bow.add(new THREE.Line(stringGeo, stringMat));
bow.scale.setScalar(0.58);
bow.position.set(0, 0.34, 1.55);
scene.add(bow);

const arrow = new THREE.Group();
const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 8), new THREE.MeshStandardMaterial({ color: 0xfff1cf, roughness: 0.35, emissive: 0x6a4a18, emissiveIntensity: 0.25 }));
shaft.rotation.x = Math.PI / 2;
const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), new THREE.MeshStandardMaterial({ color: 0xffd36a, metalness: 0.35, roughness: 0.28, emissive: 0x8a5a10, emissiveIntensity: 0.35 }));
head.rotation.x = -Math.PI / 2;
head.position.z = -0.78;
const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 6), new THREE.MeshStandardMaterial({ color: 0xff8fab }));
fletch.rotation.x = Math.PI / 2;
fletch.position.z = 0.62;
arrow.add(shaft, head, fletch);
arrow.visible = false;
scene.add(arrow);

const trailGeo = new THREE.BufferGeometry();
const trailPos = new Float32Array(48 * 3);
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0 }));
scene.add(trail);
const trailPts = [];

const PCOUNT = 180;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(PCOUNT * 3);
const pCol = new Float32Array(PCOUNT * 3);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.12, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
scene.add(particles);
const bits = Array.from({ length: PCOUNT }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));

const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.4, 0.62, 40),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide })
);
ring.rotation.x = -Math.PI / 2;
scene.add(ring);

const sounds = {
  pop: new Audio('sounds/pop.mp3'),
  crack: new Audio('sounds/crack1.mp3'),
  squish: new Audio('sounds/squish.mp3'),
  shatter: new Audio('sounds/shatter.mp3'),
};
let lastSound = 0;
function playPop() {
  const now = performance.now();
  if (now - lastSound < 36) return;
  lastSound = now;
  const src = Math.random() < 0.5 ? sounds.pop : sounds.crack;
  const node = src.cloneNode();
  node.volume = 0.42;
  node.playbackRate = 0.92 + Math.random() * 0.28;
  node.play().catch(() => {});
}
function playBig() {
  const node = sounds.shatter.cloneNode();
  node.volume = 0.5;
  node.play().catch(() => {});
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

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 56 : 48;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

function writeInstance(i) {
  const s = squishies[i];
  const burst = s.pierced ? Math.max(0.18, 1 - s.pop * 0.72) : 1;
  dummy.position.set(s.x, s.pierced ? s.y * (1 - s.pop * 0.35) : s.y, s.z);
  dummy.scale.set(
    s.r * (s.pierced ? 1.18 : 1) * burst,
    s.r * (s.pierced ? 0.42 : 0.86) * burst,
    s.r * (s.pierced ? 1.18 : 1) * burst
  );
  dummy.rotation.set(0, s.wobble, 0);
  dummy.updateMatrix();
  squishMesh.setMatrixAt(i, dummy.matrix);
}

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
  arrow.visible = false;
  trail.material.opacity = 0;
  trailPts.length = 0;
  banner.classList.remove('on');
  legend.classList.remove('on');
  endEl.classList.remove('on');
  flash.style.opacity = '0';
  flashTimer = 0;
  document.getElementById('confetti').classList.remove('on');
  hint.style.display = '';
  scoreEl.textContent = '0';
  for (let i = 0; i < COUNT; i++) {
    squishies[i].pierced = false;
    squishies[i].pop = 0;
    writeInstance(i);
  }
  squishMesh.instanceMatrix.needsUpdate = true;
  for (const bit of bits) bit.life = 0;
}
resetRun();

function burst(s) {
  let spawned = 0;
  color.set(s.color);
  for (const bit of bits) {
    if (bit.life > 0) continue;
    bit.life = 0.45 + Math.random() * 0.25;
    bit.x = s.x; bit.y = s.y; bit.z = s.z;
    bit.vx = (Math.random() - 0.5) * 2.4;
    bit.vy = 1.2 + Math.random() * 2.2;
    bit.vz = (Math.random() - 0.5) * 2.4;
    bit.r = color.r; bit.g = color.g; bit.b = color.b;
    if (++spawned >= 6) break;
  }
}

function showBanner(level, title, sub) {
  banner.dataset.level = String(level);
  banner.querySelector('b').textContent = title;
  banner.querySelector('span').textContent = sub;
  banner.classList.add('on');
  bannerTimer = level === 1000 ? 2.8 : 1.6;
}

function triggerMilestone(n) {
  if (hitMilestones.includes(n)) return;
  hitMilestones.push(n);
  navigator.vibrate?.(n >= 800 ? [18, 40, 28, 40, 40] : 24);
  playBig();
  if (n === 100) {
    shake = 0.7;
    flash.style.background = 'rgba(255, 214, 120, .45)';
    flash.style.opacity = '1';
    flashTimer = 0.45;
    showBanner(100, '连穿 100！', '箭还在往前冲');
  } else if (n === 200) {
    slowMo = 1.15;
    trail.material.opacity = 1;
    trail.material.color.set(0xffd15a);
    flash.style.background = 'rgba(255, 196, 64, .38)';
    flash.style.opacity = '1';
    flashTimer = 0.55;
    showBanner(200, '金色轨迹', '慢下来，看清楚这一箭');
  } else if (n === 400) {
    shake = 0.45;
    flash.style.background = 'rgba(255, 120, 180, .32)';
    flash.style.opacity = '1';
    flashTimer = 0.5;
    spawnConfetti();
    for (let k = 0; k < 40; k++) {
      const bit = bits.find(b => b.life <= 0);
      if (!bit) break;
      bit.life = 1.1;
      bit.x = arrowPos.x; bit.y = 1.2; bit.z = arrowPos.z;
      bit.vx = (Math.random() - 0.5) * 6;
      bit.vy = 2 + Math.random() * 5;
      bit.vz = (Math.random() - 0.5) * 6;
      bit.r = Math.random(); bit.g = Math.random(); bit.b = Math.random();
    }
    showBanner(400, '彩带爆开', '四百只，场面开始热闹了');
  } else if (n === 800) {
    zoomPulse = 1.3;
    ringLife = 1.1;
    ring.position.set(arrowPos.x, 0.08, arrowPos.z);
    ring.scale.setScalar(1);
    ring.material.opacity = 0.95;
    flash.style.background = 'linear-gradient(120deg, rgba(255,120,200,.45), rgba(120,210,255,.4), rgba(255,230,120,.4))';
    flash.style.opacity = '1';
    flashTimer = 0.7;
    showBanner(800, '彩虹冲击', '八百只，整条队伍都在震');
  } else if (n === 1000) {
    shake = 0.9;
    zoomPulse = 1.4;
    legend.classList.add('on');
    flash.style.background = 'rgba(255, 220, 120, .5)';
    flash.style.opacity = '1';
    flashTimer = 1.2;
    showBanner(1000, 'PERFECT 1000', '一千只捏捏，一箭贯穿');
  }
}

function spawnConfetti() {
  const layer = document.getElementById('confetti');
  layer.innerHTML = '';
  for (let i = 0; i < 36; i++) {
    const bit = document.createElement('i');
    bit.style.left = Math.random() * 100 + '%';
    bit.style.background = `hsl(${Math.random() * 360}, 85%, 62%)`;
    bit.style.animationDelay = Math.random() * 0.25 + 's';
    layer.appendChild(bit);
  }
  layer.classList.add('on');
  setTimeout(() => layer.classList.remove('on'), 1400);
}

function pierce(i) {
  const s = squishies[i];
  if (s.pierced) return;
  s.pierced = true;
  s.pop = 0.001;
  score++;
  scoreEl.textContent = String(score);
  burst(s);
  playPop();
  if (score % 8 === 0) navigator.vibrate?.(8);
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
  arrowDir.set(Math.sin(angle), 0, -Math.cos(angle)).normalize();
  arrowPos.set(0, 0.48, 0.85);
  arrowSpeed = 15;
  flightT = 0;
  nextIndex = 0;
  phase = 'fly';
  arrow.visible = true;
  arrow.position.copy(arrowPos);
  camera.position.set(0, 1.35, arrowPos.z + 3.3);
  hint.style.display = 'none';
  navigator.vibrate?.(12);
  sounds.squish.cloneNode().play().catch(() => {});
}

function segmentHits(ax, az, bx, bz, s) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  let t = ((s.x - ax) * dx + (s.z - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = ax + dx * t, pz = az + dz * t;
  const dist = Math.hypot(s.x - px, s.z - pz);
  return dist <= s.r * 1.18;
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

  trailPts.push(arrowPos.clone());
  if (trailPts.length > 48) trailPts.shift();
  for (let i = 0; i < 48; i++) {
    const p = trailPts[Math.max(0, trailPts.length - 48 + i)] || arrowPos;
    trailPos[i * 3] = p.x; trailPos[i * 3 + 1] = p.y; trailPos[i * 3 + 2] = p.z;
  }
  trailGeo.attributes.position.needsUpdate = true;

  let missed = false;
  while (nextIndex < COUNT) {
    const s = squishies[nextIndex];
    if (s.z > prevZ + 0.35) { nextIndex++; continue; }
    if (s.z < arrowPos.z - 0.45) break;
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
  if (missed || Math.abs(arrowPos.x) > 1.45 || arrowPos.z < START_Z - COUNT * SPACING - 2) finishRun();
}

function updateCamera(dt) {
  const flying = phase === 'fly' || phase === 'end' || phase === 'celebrate';
  const aimCam = new THREE.Vector3(0, 1.42, 3.55);
  const flyCam = new THREE.Vector3(arrowPos.x * 0.15, 1.28 + zoomPulse * 0.3, arrowPos.z + 3.15);
  const target = flying ? flyCam : aimCam;
  camera.position.lerp(target, flying ? 1 : 1 - Math.exp(-4.2 * dt));
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake * 0.6;
    shake = Math.max(0, shake - dt * 1.4);
  }
  const lookZ = flying ? arrowPos.z - 1.4 : -2.8;
  camera.lookAt(flying ? arrowPos.x * 0.2 : 0, 0.34, lookZ);
  zoomPulse = Math.max(0, zoomPulse - dt * 0.8);
}

let last = performance.now();
function frame(now) {
  const raw = Math.min(0.033, (now - last) / 1000);
  last = now;
  let dt = raw * timeScale;
  if (slowMo > 0) {
    dt *= 0.38;
    slowMo -= raw;
  }
  if (phase === 'aim') {
    aimT += raw;
    const omega = 1.55 + Math.min(0.7, aimT * 0.035);
    bowAngle = Math.sin(aimT * omega) * 0.30;
    bow.rotation.y = bowAngle;
  }
  if (phase === 'fly') updateFlight(dt);

  let dirty = false;
  for (let i = 0; i < COUNT; i++) {
    const s = squishies[i];
    if (s.pierced && s.pop < 1) {
      s.pop = Math.min(1, s.pop + dt * 4.5);
      writeInstance(i);
      dirty = true;
    }
  }
  if (dirty) squishMesh.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < PCOUNT; i++) {
    const bit = bits[i];
    if (bit.life > 0) {
      bit.life -= dt;
      bit.vy -= 6 * dt;
      bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.z += bit.vz * dt;
    }
    const alive = bit.life > 0;
    pPos[i * 3] = alive ? bit.x : 0;
    pPos[i * 3 + 1] = alive ? bit.y : -10;
    pPos[i * 3 + 2] = alive ? bit.z : 0;
    pCol[i * 3] = bit.r || 1; pCol[i * 3 + 1] = bit.g || 0.7; pCol[i * 3 + 2] = bit.b || 0.8;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;

  if (ringLife > 0) {
    ringLife -= dt;
    const k = 1 + (0.8 - ringLife) * 8;
    ring.scale.setScalar(k);
    ring.material.opacity = Math.max(0, ringLife);
    const hue = (performance.now() / 400) % 1;
    ring.material.color.setHSL(hue, 0.85, 0.62);
  }

  if (bannerTimer > 0) {
    bannerTimer -= raw;
    if (bannerTimer <= 0) banner.classList.remove('on');
  }
  if (flashTimer > 0) {
    flashTimer -= raw;
    if (flashTimer <= 0) flash.style.opacity = '0';
  }
  if (legend.classList.contains('on') && phase === 'end') {
    // keep the celebration visible until retry
  }

  updateCamera(raw);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function onTap(e) {
  if (e.target.closest && e.target.closest('#back, #end, button, a')) return;
  if (phase === 'aim') fire(false);
}
canvas.addEventListener('pointerdown', onTap);
document.getElementById('retry').onclick = () => resetRun();

window.__archery = {
  get score() { return score; },
  get phase() { return phase; },
  get milestones() { return hitMilestones.slice(); },
  get count() { return COUNT; },
  get bowAngle() { return bowAngle; },
  perfectShot() { fire(true); },
  setTimeScale(v) { timeScale = v; },
  styleCount: STYLES.length,
};
window.__archeryReady = true;
