import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildStyleLibrary, makeSquishBatch, makeFillMaterial } from './archery-models.js';

const COUNT = 200;
const MILESTONES = [10, 20, 40, 80, 160, 200];
const BEST_KEY_STD = 'nie-archery-200-best';
const BEST_KEY_ENDLESS = 'nie-archery-endless-best';
const MODE_KEY = 'nie-archery-mode';
const MUTE_KEY = 'nie-archery-mute';
const mobile = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;

const canvas = document.getElementById('stage');
const scoreEl = document.getElementById('score');
const scoreMaxEl = document.getElementById('scoreMax');
const tierEl = document.getElementById('tier');
const progressFill = document.getElementById('progressFill');
const progressWrap = document.getElementById('progressWrap');
const modeSwitchEl = document.getElementById('modeSwitch');
const switchModeBtn = document.getElementById('switchModeBtn');
const endGapLabel = document.getElementById('endGapLabel');
const stageGlow = document.getElementById('stageGlow');
const speedLines = document.getElementById('speedLines');
const banner = document.getElementById('banner');
const flash = document.getElementById('flash');
const legend = document.getElementById('legend');
const endEl = document.getElementById('end');
const hint = document.getElementById('hint');
const loadEl = document.getElementById('load');
const muteBtn = document.getElementById('muteBtn');
const hitPop = document.getElementById('hitPop');

// 隐私模式或存储配额不足时，本页仍能切换主题、静音和记录成绩。
const sessionSettings = new Map();
function readSetting(key) {
  if (sessionSettings.has(key)) return sessionSettings.get(key);
  try { return localStorage.getItem(key); } catch { return null; }
}
function saveSetting(key, value) {
  sessionSettings.set(key, value);
  try { localStorage.setItem(key, value); } catch { /* 仅保留本次会话 */ }
}
const THEME_KEY = 'nie-archery-theme';
let winter = readSetting(THEME_KEY) === 'christmas';
let muted = readSetting(MUTE_KEY) === '1';
let hasUserGesture = false;
function syncMuteUI() {
  const on = document.getElementById('muteIconOn');
  const off = document.getElementById('muteIconOff');
  if (on && off) {
    on.style.display = muted ? 'none' : 'block';
    off.style.display = muted ? 'block' : 'none';
  }
  muteBtn.classList.toggle('muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
}
syncMuteUI();
muteBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  hasUserGesture = true;
  muted = !muted;
  saveSetting(MUTE_KEY, muted ? '1' : '0');
  syncMuteUI();
});

const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.88;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.66;
const fogColorBase = new THREE.Color(0xebd2ef);
scene.fog = new THREE.Fog(0xebd2ef, 22, mobile ? 74 : 94);

const camera = new THREE.PerspectiveCamera(50, 1, 0.08, 220);
let isPortrait = innerWidth < innerHeight;
let steerSensitivity;
const portraitCam = { x: 0.42, y: 1.48, z: 4.55 };
const landscapeCam = { x: 1.12, y: 1.05, z: 3.45 };
function getAimCamPos() {
  return isPortrait ? portraitCam : landscapeCam;
}
const initCam = getAimCamPos();
camera.position.set(initCam.x, initCam.y, initCam.z);

const hemi = new THREE.HemisphereLight(0xfff4fb, 0xb896d6, 0.58);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff0df, 1.75);
key.position.set(-3.8, 6.8, 4.4);
scene.add(key);
scene.add(key.target);
const rim = new THREE.DirectionalLight(0xc4b0ff, 1.15);
rim.position.set(3.8, 2.8, -3.5);
scene.add(rim);
const fill = new THREE.DirectionalLight(0xffcde5, 0.28);
fill.position.set(0, 2, 6);
scene.add(fill);

// 动态天空渐变，随阶段 10/20/40/80/160/200 逐步变炫彩！
function makeSkyCanvas(stops) {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  stops.forEach(([pos, col]) => grd.addColorStop(pos, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, 8, 256);
  return c;
}
const STAGE_THEMES = {
  0:   { sky: [[0,'#ffe8f5'],[0.35,'#f2c8e8'],[0.72,'#d9c4f6'],[1,'#f3d8d4']], fog: 0xebd2ef, ground: 0xe6d0ee, rail: 0xffa6c9, railEm: 0xff5a93, railInt: 0.14, hemiTop: 0xfff4fb, rim: 0xc4b0ff, baseBloom: mobile ? 0.06 : 0.08, exp: 0.88, dark: false },
  10:  { sky: [[0,'#ffece6'],[0.35,'#ffc8d4'],[0.72,'#f7b8cc'],[1,'#ffe0c4']], fog: 0xf7cdd9, ground: 0xf1cfe0, rail: 0xff7aa8, railEm: 0xff4f88, railInt: 0.30, hemiTop: 0xfff0ea, rim: 0xffb3cc, baseBloom: 0.10, exp: 0.89, dark: false },
  20:  { sky: [[0,'#fff7dc'],[0.35,'#ffe09e'],[0.72,'#fcc48c'],[1,'#ffe8c8']], fog: 0xfae1b4, ground: 0xf0dbb4, rail: 0xffbe3d, railEm: 0xf59e0b, railInt: 0.48, hemiTop: 0xfff8df, rim: 0xffcf70, baseBloom: 0.13, exp: 0.90, dark: false },
  40:  { sky: [[0,'#dcfffb'],[0.35,'#a9f0eb'],[0.72,'#a8d4ff'],[1,'#e2f7ff']], fog: 0xc0e8f4, ground: 0xc5e4f0, rail: 0x2dd4bf, railEm: 0x0ea5e9, railInt: 0.62, hemiTop: 0xe8fffe, rim: 0x67e8f9, baseBloom: 0.16, exp: 0.90, dark: false },
  80:  { sky: [[0,'#f6d4ff'],[0.35,'#d4a2ff'],[0.72,'#98b4ff'],[1,'#ffc6ee']], fog: 0xcfb2f7, ground: 0xc5aceb, rail: 0xc084fc, railEm: 0xec4899, railInt: 0.85, hemiTop: 0xf6e6ff, rim: 0xf472b6, baseBloom: 0.21, exp: 0.91, dark: false },
  160: { sky: [[0,'#3b1866'],[0.38,'#7c2276'],[0.72,'#1e4e7a'],[1,'#4c1d5e']], fog: 0x52216b, ground: 0x3b1f54, rail: 0xff5ca8, railEm: 0x38bdf8, railInt: 1.35, hemiTop: 0xd8b4fe, rim: 0x38bdf8, baseBloom: 0.27, exp: 0.96, dark: true },
  200: { sky: [[0,'#2b124d'],[0.35,'#6b2280'],[0.70,'#b85444'],[1,'#ffd27a']], fog: 0x5b2868, ground: 0x421e54, rail: 0xffd76a, railEm: 0xffa629, railInt: 1.65, hemiTop: 0xffe8b0, rim: 0xffd76a, baseBloom: 0.34, exp: 1.00, dark: true },
};
const skyTextures = {};
for (const [k, t] of Object.entries(STAGE_THEMES)) {
  const tex = new THREE.CanvasTexture(makeSkyCanvas(t.sky));
  tex.colorSpace = THREE.SRGBColorSpace;
  skyTextures[k] = tex;
}
// 夜色、松绿、极光和薄雾沿里程碑从冷色逐渐转为金红。
const winterStages = {
  0:   ['#101b48', '#154e59', '#53d9ae', '#5e96ab'],
  10:  ['#122152', '#0e6661', '#6debb9', '#59999e'],
  20:  ['#172553', '#175969', '#ffe189', '#9aa693'],
  40:  ['#252055', '#165774', '#42ffe2', '#779ec4'],
  80:  ['#24194f', '#474a89', '#a2ffeb', '#9898d1'],
  160: ['#251742', '#793452', '#ff7685', '#bd887d'],
  200: ['#351530', '#923434', '#ffce63', '#e1ae72'],
};
function winterPattern(i) {
  const n = Math.sin(i * 189.3 + 42) * 43758.5453;
  return n - Math.floor(n);
}

// 林线和星光只绘制一次，换色时复合到同一张天空贴图，避免每次过关重建松树。
function makeForest() {
  const layer = document.createElement('canvas');
  layer.width = 2048; layer.height = 512;
  const g = layer.getContext('2d');
  g.scale(2, 2);
  for (let i = 0; i < 230; i++) {
    const x = winterPattern(i) * 1024, y = 98 + winterPattern(i + 300) * 140;
    g.fillStyle = i % 5 ? '#e4faffab' : '#fff2af';
    g.fillRect(x, y, 0.9, 0.9);
    if (i % 10 === 0) {
      g.fillRect(x - 1.5, y, 4, 0.8);
      g.fillRect(x, y - 1.5, 0.8, 4);
    }
  }
  for (let row = 0; row < 2; row++) {
    const count = row ? 58 : 128;
    for (let i = 0; i < count; i++) {
      const x = (i + winterPattern(i + 40) * 0.68) * 1024 / count;
      const h = (9 + row * 8 + winterPattern(i + 500) * (row ? 21 : 9))
        * Math.min(1, 0.36 + Math.abs(x - 485) / 85);
      const y = 255 - h;
      g.fillStyle = row ? '#0b3741' : '#22606c';
      g.fillRect(x - 1, 253, 2, 3);
      for (let tier = 0; tier < 3; tier++) {
        const w = h * (0.14 + tier * 0.06), top = y + tier * h * 0.25;
        const base = top + h * 0.48;
        g.fillStyle = row ? '#0b3741' : '#22606c';
        g.beginPath(); g.moveTo(x, top);
        g.quadraticCurveTo(x + w * 0.42, base - h * 0.15, x + w, base);
        g.lineTo(x - w, base);
        g.quadraticCurveTo(x - w * 0.42, base - h * 0.15, x, top); g.fill();
        if (!row) continue;
        g.fillStyle = '#c8e6ed';
        g.beginPath(); g.moveTo(x - w, base);
        g.lineTo(x - w * 0.72, base - 2); g.lineTo(x, base - 1);
        g.lineTo(x + w * 0.72, base - 2); g.lineTo(x + w, base); g.fill();
        if (h > 21) {
          g.fillStyle = tier === 1 ? '#ff8071' : '#ffd578';
          g.beginPath(); g.arc(x + (tier % 2 ? 1 : -1) * w * 0.3, base - 3, 0.92, 0, Math.PI * 2); g.fill();
        }
      }
    }
  }
  return layer;
}

function makeWinterSky() {
  // 只上传一次林线和极光遮罩，过关仅更新四个颜色，避免整张贴图反复上传。
  const mask = document.createElement('canvas');
  mask.width = 1024; mask.height = 256;
  const g = mask.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 256);
  // 柔和的两道极光，沿用同一条起伏曲线并逐层淡入。
  for (let band = 0; band < 2; band++) {
    g.fillStyle = band ? '#0f0' : '#f00';
    for (let i = 0; i < 16; i++) {
      const y = 195 + band * 21 - i * 2;
      g.globalAlpha = (1 - i / 16) * (band ? 0.047 : 0.027);
      g.beginPath();
      for (let x = 0; x <= 1024; x += 4) {
        const wave = Math.sin(x * 0.018 + band) * 16 + Math.sin(x * 0.041) * 6;
        g.lineTo(x, y + wave);
      }
      for (let x = 1024; x >= 0; x -= 4) {
        const wave = Math.sin(x * 0.018 + band) * 16 + Math.sin(x * 0.041) * 6;
        g.lineTo(x, y + wave + 7 + i * 2.4);
      }
      g.fill();
    }
  }
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      forest: { value: new THREE.CanvasTexture(makeForest()) },
      aurora: { value: new THREE.CanvasTexture(mask) },
      night: { value: new THREE.Color() }, pine: { value: new THREE.Color() },
      accent: { value: new THREE.Color() }, mist: { value: new THREE.Color() },
    },
    vertexShader: `
      varying vec2 skyUV;
      void main() {
        skyUV = uv * vec2(3., 4.) - vec2(1.75, 2.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 skyUV;
      uniform sampler2D forest, aurora;
      uniform vec3 night, pine, accent, mist;
      void main() {
        float t = clamp((104. - skyUV.y * 256.) / 107., 0., 1.);
        vec3 color = mix(night, pine, min(t / 0.7, 1.));
        color = mix(color, mist, max((t - 0.7) / 0.3, 0.));
        vec2 glow = texture2D(aurora, skyUV).rg;
        color = color * (1. - glow.r - glow.g) + vec3(0.396, 1., 0.867) * glow.r + accent * glow.g;
        vec4 trees = texture2D(forest, skyUV);
        color = mix(color, trees.rgb, trees.a * step(0., skyUV.y));
        gl_FragColor = sRGBTransferEOTF(vec4(color, 1.));
      }
    `,
  });
}

let winterSky;
function setWinterSky(key) {
  if (!winterSky) winterSky = makeWinterSky();
  const colors = winterStages[key];
  const u = winterSky.uniforms;
  u.night.value.set(colors[0]).convertLinearToSRGB();
  u.pine.value.set(colors[1]).convertLinearToSRGB();
  u.accent.value.set(colors[2]).convertLinearToSRGB();
  u.mist.value.set(colors[3]).convertLinearToSRGB();
  return winterSky;
}

const skyMat = new THREE.MeshBasicMaterial({ map: skyTextures[0], side: THREE.BackSide, fog: false, depthWrite: false });
const sky = new THREE.Mesh(new THREE.SphereGeometry(160, 24, 14), skyMat);
scene.add(sky);

const bokehGeo = new THREE.BufferGeometry();
const bokehN = mobile ? 42 : 76;
const bokehPos = new Float32Array(bokehN * 3);
const bokehCol = new Float32Array(bokehN * 3);
for (let i = 0; i < bokehN; i++) {
  bokehPos[i * 3] = (Math.random() - 0.5) * 26;
  bokehPos[i * 3 + 1] = 1.4 + Math.random() * 8.5;
  bokehPos[i * 3 + 2] = -3 - Math.random() * 195;
  const col = new THREE.Color().setHSL(Math.random(), 0.78, 0.76);
  bokehCol[i * 3] = col.r; bokehCol[i * 3 + 1] = col.g; bokehCol[i * 3 + 2] = col.b;
}
bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
bokehGeo.setAttribute('color', new THREE.BufferAttribute(bokehCol, 3));
const bokehMat = new THREE.PointsMaterial({
  size: 0.48, vertexColors: true, transparent: true, opacity: 0.48, depthWrite: false, sizeAttenuation: true,
  blending: THREE.AdditiveBlending,
});
const bokeh = new THREE.Points(bokehGeo, bokehMat);
scene.add(bokeh);

function laneTexture(snow = false) {
  const W = 256, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = snow ? '#ecf8ff' : '#fff5ee';
  g.fillRect(0, 0, W, H);
  g.fillStyle = snow ? '#d7e9f5' : 'rgba(232, 68, 120, 0.09)';
  g.fillRect(0, 0, 14, H);
  g.fillRect(W - 14, 0, 14, H);
  g.fillStyle = snow ? '#ffe6a9' : 'rgba(232, 68, 120, 0.16)';
  g.fillRect(W * 0.5 - 3, 24, 6, H * 0.56);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, Math.round(COUNT * 0.45));
  tex.anisotropy = 4;
  return tex;
}

const library = buildStyleLibrary(mobile);
const maxRadius = Math.max(...library.map(s => s.radius));
const SPACING = Math.min(1.02, Math.max(0.78, maxRadius * 2.08));
const START_Z = -1.7;
const TRACK_LEN = COUNT * SPACING + 42;

const groundMat = new THREE.MeshStandardMaterial({ color: 0xe6d0ee, roughness: 0.88, metalness: 0.02 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(46, TRACK_LEN), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0, START_Z - COUNT * SPACING * 0.5);
scene.add(ground);

const laneTex = laneTexture();
const lane = new THREE.Mesh(
  new THREE.PlaneGeometry(2.15, TRACK_LEN - 20),
  new THREE.MeshPhysicalMaterial({ map: laneTex, roughness: 0.50, clearcoat: 0.25, clearcoatRoughness: 0.35 })
);
lane.rotation.x = -Math.PI / 2;
lane.position.set(0, 0.008, ground.position.z);
scene.add(lane);
// 让不透明近景先写深度，避免在捏捏下面重复计算整片赛道、地面与天空的着色。
lane.renderOrder = 1;
ground.renderOrder = 2;
sky.renderOrder = 3;

// 两侧护边霓虹糖果灯条（随阶段变换色彩与发光！）
const railGeo = new THREE.BoxGeometry(0.055, 0.045, TRACK_LEN - 24);
const railMat = new THREE.MeshStandardMaterial({ color: 0xffa6c9, roughness: 0.32, emissive: 0xff5a93, emissiveIntensity: 0.14 });
const rails = [];
for (const side of [-1, 1]) {
  const rail = new THREE.Mesh(railGeo, railMat);
  rail.position.set(side * 1.10, 0.022, ground.position.z);
  scene.add(rail);
  rails.push(rail);
}

// 10 / 20 / 40 / 80 / 160 / 200 发光里程碑 3D 拱门
// 一次性创建季节贴图。雪花与金色星光复用原来的散景 Points。
let winterAssets;
function makeWinterAssets() {
  const striped = document.createElement('canvas');
  striped.width = 64; striped.height = 128;
  const g = striped.getContext('2d');
  g.fillStyle = '#fff7e1'; g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#df0827';
  g.transform(1, -0.62, 0, 1, 0, 0);
  for (let y = 0; y < 192; y += 64) {
    g.fillRect(0, y, 64, 28);
    g.fillRect(0, y + 34, 64, 5);
  }
  const stripes = new THREE.CanvasTexture(striped);
  stripes.colorSpace = THREE.SRGBColorSpace;
  stripes.wrapT = THREE.RepeatWrapping;
  stripes.repeat.y = Math.round((TRACK_LEN - 24) * 1.08);
  stripes.anisotropy = 4;

  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const star = sprite.getContext('2d');
  star.translate(32, 32);
  const halo = star.createRadialGradient(0, 0, 0, 0, 0, 32);
  halo.addColorStop(0, '#ffffff'); halo.addColorStop(1, '#ffffff00');
  star.fillStyle = halo;
  star.fillRect(-32, -32, 64, 64);
  star.strokeStyle = '#fff'; star.lineCap = 'round'; star.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    star.rotate(Math.PI / 3); star.beginPath(); star.moveTo(0, 0); star.lineTo(0, 27);
    star.moveTo(-6, 21); star.lineTo(0, 15); star.lineTo(6, 21); star.stroke();
  }
  const snow = new THREE.BufferGeometry();
  const count = Math.round(bokehN * 1.5);
  const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  for (let i = 0; i < count; i++) colors.setXYZ(i, 1, i % 4 ? 1 : 0.72, i % 4 ? 1 : 0.26);
  snow.setAttribute('position', positions.setUsage(THREE.DynamicDrawUsage));
  snow.setAttribute('color', colors);
  const seeds = Array.from({ length: count }, (_, i) => ({
    x: winterPattern(i + 350) - 0.5, y: winterPattern(i + 670), depth: 3 + winterPattern(i + 910) * 15,
  }));
  const flakes = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(sprite), size: 0.19, vertexColors: true,
    transparent: true, opacity: 0.86, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  return { stripes, snow, flakes, seeds, track: laneTexture(true) };
}

function driftSnow(t) {
  const positions = winterAssets.snow.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const seed = winterAssets.seeds[i];
    const depth = seed.depth;
    const x = seed.x * camera.aspect + 0.022 * Math.sin(t + i * 0.7);
    const y = 0.46 - ((seed.y + t * (0.024 + (i % 7) * 0.005)) % 0.96);
    positions.setXYZ(i, depth * x, depth * y, -depth);
  }
  positions.needsUpdate = true;
  bokeh.position.copy(camera.position);
  bokeh.quaternion.copy(camera.quaternion);
}

const ARCH_COLORS = {
  10: 0xff7aa8,
  20: 0xfbbf24,
  40: 0x2dd4bf,
  80: 0xc084fc,
  160: 0xff4fa3,
  200: 0xffd76a,
};
const gates = [];
function makeArchLabel(text, hex, festive = false) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#' + hex.toString(16).padStart(6, '0');
  g.beginPath();
  g.roundRect(10, 12, 236, 72, 36);
  g.fill();
  g.strokeStyle = festive ? '#ffe19a' : 'rgba(255,255,255,0.94)';
  g.lineWidth = 6;
  g.stroke();
  g.fillStyle = '#fff';
  g.font = '900 44px "Fredoka", "Noto Sans SC", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 50);
  if (festive) {
    g.fillStyle = '#fff3b3';
    g.font = '28px serif';
    g.fillText('✦', 46, 50);
    g.fillText('✦', 210, 50);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
for (const m of MILESTONES) {
  const z = START_Z - (m - 1) * SPACING;
  const col = ARCH_COLORS[m];
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(1.38, 0.072, 10, 28, Math.PI),
    new THREE.MeshStandardMaterial({ color: col, roughness: 0.22, metalness: 0.24, emissive: col, emissiveIntensity: 0.55 })
  );
  arch.position.set(0, 0, z);
  scene.add(arch);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.38),
    new THREE.MeshBasicMaterial({ map: makeArchLabel(String(m), col), transparent: true })
  );
  plate.position.set(0, 1.62, z + 0.04);
  scene.add(plate);
  gates.push({ m, arch, plate, candy: plate.material.map, festive: null });
}

// 无尽模式复用拱门（300 / 400 / 500 ... 动态前移！）
const endlessArchMat = new THREE.MeshStandardMaterial({ color: 0xffd76a, roughness: 0.22, metalness: 0.25, emissive: 0xff79a5, emissiveIntensity: 0.72 });
const endlessArch = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.078, 10, 28, Math.PI), endlessArchMat);
const endlessPlateMat = new THREE.MeshBasicMaterial({ transparent: true });
const endlessPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.40), endlessPlateMat);
endlessArch.visible = false;
endlessPlate.visible = false;
scene.add(endlessArch, endlessPlate);
let nextEndlessArchIdx = 300;
function placeEndlessArch(num) {
  const z = START_Z - (num - 1) * SPACING;
  const cycle = winter ? holidayColors : [0xc084fc, 0x2dd4bf, 0xff4fa3, 0xffd76a];
  const col = cycle[Math.floor((num / 100) % cycle.length)];
  endlessArchMat.color.setHex(col);
  endlessArchMat.emissive.setHex(col);
  endlessArch.position.set(0, 0, z);
  if (endlessPlateMat.map) endlessPlateMat.map.dispose();
  endlessPlateMat.map = makeArchLabel(String(num), col, winter);
  endlessPlateMat.needsUpdate = true;
  endlessPlate.position.set(0, 1.62, z + 0.04);
  endlessArch.visible = true;
  endlessPlate.visible = true;
}

// 每个批次只提交可见前缀。固定槽位的静态对象沿用上帧数据，
// 动画或槽位更换时才合并相应的上传区间。
const dummy = new THREE.Object3D();
const frustum = new THREE.Frustum();
const viewProjection = new THREE.Matrix4();
const bounds = new THREE.Sphere();
function refreshFrustum() {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}
function intersects(x, y, z, radius) {
  bounds.center.set(x, y, z);
  bounds.radius = radius;
  return frustum.intersectsSphere(bounds);
}

function prepareBatch(mesh, colored = false) {
  if (colored) {
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const state = mesh.userData;
  state.keys = new Int32Array(mesh.count).fill(-1);
  state.first = mesh.count;
  state.last = -1;
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
}

function claim(mesh, key, dynamic = false) {
  const slot = mesh.count++;
  const state = mesh.userData;
  if (!dynamic && state.keys[slot] === key) return -1;
  state.keys[slot] = key;
  state.first = Math.min(state.first, slot);
  state.last = slot;
  return slot;
}

function upload(attribute, first, last) {
  if (!attribute) return;
  const start = first * attribute.itemSize;
  const end = (last + 1) * attribute.itemSize;
  // 模式切换或重玩可能在下一次 render 前再次写入，保留尚未上传的部分。
  const pending = attribute.updateRanges[0];
  if (pending) {
    const oldEnd = pending.start + pending.count;
    pending.start = Math.min(pending.start, start);
    pending.count = Math.max(oldEnd, end) - pending.start;
  } else {
    attribute.addUpdateRange(start, end - start);
  }
  attribute.needsUpdate = true;
}

function finishBatch(mesh) {
  mesh.visible = mesh.count > 0;
  const state = mesh.userData;
  if (state.last < 0) return;
  upload(mesh.instanceMatrix, state.first, state.last);
  upload(mesh.instanceColor, state.first, state.last);
  upload(mesh.geometry.attributes.styleRow, state.first, state.last);
  state.first = state.keys.length;
  state.last = -1;
}

const squishies = [];
const hiMesh = prepareBatch(makeSquishBatch(library, 'hi', COUNT));
const loMesh = prepareBatch(makeSquishBatch(library, 'lo', COUNT));
const splatGeo = new THREE.SphereGeometry(0.38, 16, 8);
splatGeo.scale(1, 0.22, 1);
const burstMesh = prepareBatch(new THREE.InstancedMesh(splatGeo, makeFillMaterial(), COUNT), true);
const fillColors = library.map(style => new THREE.Color(style.fill));

const shadowMesh = new THREE.InstancedMesh(
  new THREE.CircleGeometry(1, 14),
  new THREE.MeshBasicMaterial({ color: 0x5c3664, transparent: true, opacity: 0.16, depthWrite: false }),
  COUNT
);
const extraCapacity = Math.ceil(COUNT / library.length);
const stemMesh = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.012, 0.018, 0.11, 7),
  new THREE.MeshPhysicalMaterial({ color: 0x6b4226, roughness: 0.82 }),
  extraCapacity
);
const leafMesh = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.055, 8, 6),
  new THREE.MeshPhysicalMaterial({ color: 0x3f8f3a, roughness: 0.5, clearcoat: 0.25 }),
  extraCapacity
);
const iceMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.28, 0.018, 0.06),
  new THREE.MeshPhysicalMaterial({ color: 0xe2bd88, roughness: 0.78 }),
  extraCapacity
);
const stickMesh = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6),
  new THREE.MeshPhysicalMaterial({ color: 0xc9a06a, roughness: 0.7 }),
  extraCapacity
);
const keyMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.055, 0.028, 0.048),
  new THREE.MeshPhysicalMaterial({ color: 0xe7d3f4, roughness: 0.32, clearcoat: 0.6 }),
  extraCapacity * 12
);
const targetMeshes = [shadowMesh, stemMesh, leafMesh, iceMesh, stickMesh, keyMesh];
for (const mesh of targetMeshes) prepareBatch(mesh);
targetMeshes.push(hiMesh, loMesh, burstMesh);
leafMesh.geometry.scale(1.15, 0.22, 0.55);

// 平滑有节奏的 S 型弯道：前 10 只居中友好，随后逐步拉开弧度，高速下依然肉眼可读、真手可穿满 200！
function laneOffsetForIndex(i) {
  if (i < 10) return 0;
  if (i < 20) return Math.sin((i - 10) * 0.18) * 0.14;
  if (i < 40) return Math.sin((i - 10) * 0.15) * 0.28;
  if (i < 80) return Math.sin((i - 10) * 0.13) * 0.42;
  if (i < 160) return Math.sin((i - 10) * 0.12) * 0.50;
  if (i < 200) return Math.sin((i - 10) * 0.115) * 0.56;
  // 无尽模式 200+：平滑略带节奏变化的复合 S 弯
  return Math.sin((i - 10) * 0.115) * 0.56 + Math.sin(i * 0.047) * 0.14;
}

for (let i = 0; i < COUNT; i++) {
  const styleIndex = i % library.length;
  const style = library[styleIndex];
  squishies.push({
    idx: i, styleIndex, hasExtra: !!style.extra,
    body: new THREE.Matrix4(), splat: new THREE.Matrix4(), hi: false, changed: true,
    x: laneOffsetForIndex(i),
    y: 0,
    z: START_Z - i * SPACING,
    r: style.radius,
    h: style.height,
    pierced: false,
    pop: 0,
    phase: (i * 0.73) % (Math.PI * 2),
    yaw: ((i * 17) % 7 - 3) * 0.04,
  });
}
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();

function writeSquish(s, time, arrowZ, isFlying) {
  const breath = s.pierced ? 0 : Math.sin(time * 2.2 + s.phase) * 0.04;
  const pop = s.pierced ? s.pop : 0;
  const approach = (!s.pierced && isFlying && s.z < arrowZ && arrowZ - s.z < 1.15)
    ? (1 - (arrowZ - s.z) / 1.15) : 0;
  const jitter = approach > 0 ? Math.sin(time * 52 + s.phase) * 0.03 * approach : 0;

  let sx = 1 + breath * 0.65 + approach * 0.10;
  let sy = 1 - breath - approach * 0.08;
  let sz = 1 + breath * 0.65 + approach * 0.10;
  let showBurst = false;
  let burstSX = 0, burstSY = 0, burstSZ = 0;

  if (s.pierced) {
    showBurst = true;
    if (pop < 0.16) {
      const t = pop / 0.16;
      sx = sz = 1 + t * 0.34;
      sy = 1 - t * 0.54;
      burstSX = burstSZ = 0.45 + t * 0.58;
      burstSY = 0.45 + t * 0.32;
    } else if (pop < 0.38) {
      const t = (pop - 0.16) / 0.22;
      sx = sz = 1.34 - t * 0.34;
      sy = 0.46 - t * 0.34;
      burstSX = burstSZ = 1.03 + t * 0.22;
      burstSY = 0.77 - t * 0.38;
    } else {
      const t = Math.min(1, (pop - 0.38) / 0.38);
      sx = sz = 1.0 * (1 - t) + 0.36 * t;
      sy = 0.12 * (1 - t) + 0.04 * t;
      burstSX = burstSZ = 1.25 - t * 0.12;
      burstSY = 0.39 - t * 0.14;
    }
  }

  _pos.set(s.x + jitter, 0.01, s.z);
  _euler.set(0, s.yaw, s.pierced ? pop * 0.18 : Math.sin(time * 1.4 + s.phase) * 0.025);
  _quat.setFromEuler(_euler);
  _scale.set(Math.max(0.08, sx), Math.max(s.pierced ? 0.05 : 0.12, sy), Math.max(0.08, sz));
  s.body.compose(_pos, _quat, _scale);
  s.changed = true;
  const dist = camera.position.z - s.z;
  s.hi = dist > -1.2 && dist < 12 && !(s.pierced && pop >= 0.92);
  if (showBurst) {
    _pos.set(s.x, 0.022, s.z);
    _scale.set(burstSX, Math.max(0.18, burstSY), burstSZ);
    s.splat.compose(_pos, _quat, _scale);
  }
}

function packTargets() {
  for (const mesh of targetMeshes) mesh.count = 0;
  for (const s of squishies) {
    // 包含最大压扁形变、挂件和投影，保留雾中远景的轮廓。
    if (!intersects(s.x, 0.4, s.z, 1.15)) continue;
    const mesh = s.hi ? hiMesh : loMesh;
    const slot = claim(mesh, s.idx, s.changed);
    if (slot >= 0) {
      mesh.setMatrixAt(slot, s.body);
      mesh.geometry.attributes.styleRow.setX(slot, s.styleIndex);
    }
    if (s.pierced) {
      const burst = claim(burstMesh, s.idx, s.changed);
      if (burst >= 0) {
        burstMesh.setMatrixAt(burst, s.splat);
        burstMesh.setColorAt(burst, fillColors[s.styleIndex]);
      }
    } else if (s.hasExtra) writeExtras(s);
    const shadow = claim(shadowMesh, s.pierced ? -2 - s.idx : s.idx);
    if (shadow >= 0) {
      dummy.position.set(s.x, 0.011, s.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      const sh = s.r * (s.pierced ? 1.38 : 1.04);
      dummy.scale.set(sh, sh * 0.72, 1);
      dummy.updateMatrix();
      shadowMesh.setMatrixAt(shadow, dummy.matrix);
    }
    s.changed = false;
  }
  for (const mesh of targetMeshes) finishBatch(mesh);
}

function placeExtra(mesh, key, x, y, z, scale = 1) {
  const slot = claim(mesh, key);
  if (slot < 0) return;
  dummy.position.set(x, y, z);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.setScalar(scale);
  dummy.updateMatrix();
  mesh.setMatrixAt(slot, dummy.matrix);
}

function writeExtras(s) {
  const id = library[s.styleIndex].id;
  if (id === 'redapple') {
    placeExtra(stemMesh, s.idx, s.x, s.h + 0.04, s.z);
    placeExtra(leafMesh, s.idx, s.x + 0.06, s.h + 0.05, s.z);
  } else if (id === 'ice') {
    placeExtra(iceMesh, s.idx, s.x + s.r * 0.85, s.h * 0.42, s.z);
  } else if (id === 'tanghulu') {
    placeExtra(stickMesh, s.idx, s.x, s.h + 0.06, s.z);
  } else if (id === 'keyboard') {
    const style = library[s.styleIndex];
    for (let k = 0; k < 12; k++) {
      const col = k % 4, row = Math.floor(k / 4);
      const x = s.x + (col - 1.5) * style.halfX * 0.38;
      const z = s.z + (row - 1) * style.radius * 0.42;
      placeExtra(keyMesh, s.idx * 12 + k, x, s.h + 0.03, z, 1.15);
    }
  }
}

function featherGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0.02, -0.17);
  shape.lineTo(0.16, -0.08);
  shape.quadraticCurveTo(0.18, 0.05, 0.08, 0.17);
  shape.lineTo(0.02, 0.12);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

const arrowFeathers = [];
function makeArrow() {
  const group = new THREE.Group();
  const wood = new THREE.MeshPhysicalMaterial({ color: 0xf4d6a2, roughness: 0.32, clearcoat: 0.52, clearcoatRoughness: 0.16 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 1.24, 16), wood);
  shaft.rotation.x = Math.PI / 2;
  const wrap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.043, 0.043, 0.075, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xff6f9c, roughness: 0.38, clearcoat: 0.3 })
  );
  wrap.rotation.x = Math.PI / 2;
  wrap.position.z = 0.42;
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.042, 0.095, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xf7c552, metalness: 0.88, roughness: 0.16, clearcoat: 0.4 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.z = -0.58;
  const headMat = new THREE.MeshPhysicalMaterial({
    color: 0xff3b7d, metalness: 0.82, roughness: 0.12, clearcoat: 0.7,
    emissive: 0xa0164a, emissiveIntensity: 0.4,
  });
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.54, 12), headMat);
  head.rotation.x = -Math.PI / 2;
  head.position.z = -0.87;
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.02);
  bladeShape.lineTo(0.115, 0.08);
  bladeShape.lineTo(0.02, 0.28);
  bladeShape.lineTo(0, 0.31);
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
    new THREE.ConeGeometry(0.019, 0.52, 8),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.95, roughness: 0.06 })
  );
  ridge.rotation.x = -Math.PI / 2;
  ridge.position.z = -0.89;
  const nock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.025, 0.095, 12),
    new THREE.MeshPhysicalMaterial({ color: 0xfff8f0, roughness: 0.25, clearcoat: 0.4 })
  );
  nock.rotation.x = Math.PI / 2;
  nock.position.z = 0.65;
  group.add(shaft, wrap, collar, head, ridge, nock);
  const featherGeo = featherGeometry();
  const featherMat = [
    new THREE.MeshPhysicalMaterial({ color: 0xff548d, roughness: 0.38, side: THREE.DoubleSide, clearcoat: 0.3 }),
    new THREE.MeshPhysicalMaterial({ color: 0xfff6f0, roughness: 0.42, side: THREE.DoubleSide }),
    new THREE.MeshPhysicalMaterial({ color: 0xffa8c4, roughness: 0.38, side: THREE.DoubleSide, clearcoat: 0.24 }),
  ];
  for (let i = 0; i < 3; i++) {
    const feather = new THREE.Mesh(featherGeo, featherMat[i]);
    feather.position.set(0, 0, 0.45);
    feather.rotation.z = (i / 3) * Math.PI * 2 + 0.4;
    arrowFeathers.push({ material: feather.material, candy: feather.material.color.getHex(), winter: [0xd91b3d, 0xffdb85, 0x087254][i] });
    group.add(feather);
  }
  group.scale.setScalar(mobile ? 0.92 : 1.08);
  return group;
}

const arrow = makeArrow();
scene.add(arrow);

const guideGeo = new THREE.BufferGeometry();
guideGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
guideGeo.setAttribute('lineDistance', new THREE.Float32BufferAttribute([0, 6.2], 1));
const guideMat = new THREE.LineDashedMaterial({
  color: 0xe84478, dashSize: 0.16, gapSize: 0.10, transparent: true, opacity: 0.88,
});
const guide = new THREE.Line(guideGeo, guideMat);
scene.add(guide);

const aimGlow = new THREE.PointLight(0xff7ba8, 1.15, 2.4, 2);
scene.add(aimGlow);
const aimDot = new THREE.Mesh(
  new THREE.SphereGeometry(0.04, 12, 10),
  new THREE.MeshBasicMaterial({ color: 0xff4b88 })
);
scene.add(aimDot);

const lockRing = new THREE.Mesh(
  new THREE.RingGeometry(0.42, 0.54, 32),
  new THREE.MeshBasicMaterial({ color: 0xe84478, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
);
lockRing.rotation.x = -Math.PI / 2;
lockRing.material.forceSinglePass = true;
lockRing.position.set(0, 0.028, START_Z);
scene.add(lockRing);

// 体积感 3D 箭尾拖尾飘带（颜色和宽度随阶段 10→20→40→80→160→200 爆发升级！）
const TRAIL_SEG = 28;
const trailGeo = new THREE.BufferGeometry();
const trailVerts = new Float32Array(TRAIL_SEG * 2 * 3);
const trailIdx = [];
for (let i = 0; i < TRAIL_SEG - 1; i++) {
  const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
  trailIdx.push(a, b, c, b, d, c);
}
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailVerts, 3));
trailGeo.setIndex(trailIdx);
const trailMat = new THREE.MeshBasicMaterial({
  color: 0xff8ab6, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const trailMesh = new THREE.Mesh(trailGeo, trailMat);
trailMesh.frustumCulled = false;
scene.add(trailMesh);
const trailPts = Array.from({ length: TRAIL_SEG }, () => new THREE.Vector3());
let trailHead = 0;
let trailLength = 0;
const glow = new THREE.PointLight(0xffd27a, 0, 4.2, 2);
scene.add(glow);

const SHARD_N = mobile ? 200 : 300;
const DROP_N = mobile ? 240 : 360;
const shardMesh = new THREE.InstancedMesh(
  new THREE.OctahedronGeometry(0.068, 0),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.08, flatShading: true }),
  SHARD_N
);
const dropMesh = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.044, 7, 5),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, metalness: 0.05, transparent: true, opacity: 0.94 }),
  DROP_N
);
prepareBatch(shardMesh, true);
prepareBatch(dropMesh, true);
const shards = Array.from({ length: SHARD_N }, () => ({ color: new THREE.Color(), life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, sx: 0, sy: 0, sz: 0, scale: 1 }));
const drops = Array.from({ length: DROP_N }, () => ({ color: new THREE.Color(), life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, scale: 1 }));
let shardCursor = 0;
let dropCursor = 0;
const tint = new THREE.Color();

const hitRings = Array.from({ length: 10 }, () => {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.30, 26),
    new THREE.MeshBasicMaterial({ color: 0xfff7ef, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.material.forceSinglePass = true;
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, life: 0 };
});
const hitFlashes = Array.from({ length: 6 }, () => {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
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
  const boost = score >= 160 ? 1.6 : score >= 80 ? 1.35 : score >= 40 ? 1.15 : 1.0;
  const shardCount = Math.round((mobile ? 6 : 9) * boost);
  const dropCount = Math.round((mobile ? 8 : 12) * boost);
  for (let n = 0; n < shardCount; n++) {
    const i = shardCursor++ % SHARD_N;
    const bit = shards[i];
    const side = n % 2 === 0 ? 1 : -1;
    bit.life = bit.max = 0.58 + Math.random() * 0.28;
    bit.x = s.x + side * (0.08 + Math.random() * 0.16);
    bit.y = Math.max(0.14, s.h * 0.45);
    bit.z = s.z + (Math.random() - 0.5) * 0.18;
    bit.vx = side * (1.8 + Math.random() * 2.8) * (0.9 + boost * 0.15);
    bit.vy = 2.0 + Math.random() * 2.6;
    bit.vz = (Math.random() - 0.5) * 2.2 - 0.7;
    bit.rx = Math.random() * 6; bit.ry = Math.random() * 6; bit.rz = Math.random() * 6;
    bit.sx = (Math.random() - 0.5) * 12; bit.sy = (Math.random() - 0.5) * 12; bit.sz = (Math.random() - 0.5) * 12;
    bit.scale = 0.85 + Math.random() * 0.72;
    bit.color.set(score >= 80 && n % 3 === 0 ? tint.setHSL(Math.random(), 0.9, 0.66).getHex() : skin);
  }
  for (let n = 0; n < dropCount; n++) {
    const i = dropCursor++ % DROP_N;
    const bit = drops[i];
    const side = Math.random() < 0.5 ? -1 : 1;
    bit.life = bit.max = 0.42 + Math.random() * 0.28;
    bit.x = s.x; bit.y = Math.max(0.16, s.h * 0.5); bit.z = s.z;
    bit.vx = side * (0.9 + Math.random() * 2.9);
    bit.vy = 1.6 + Math.random() * 2.9;
    bit.vz = (Math.random() - 0.5) * 2.4 - 0.5;
    bit.scale = 0.75 + Math.random() * 1.05;
    bit.color.set(score >= 160 && n % 3 === 0 ? tint.setHSL(Math.random(), 0.95, 0.70).getHex() : fill);
  }
  const ringSlot = hitRings[ringCursor++ % hitRings.length];
  ringSlot.life = 0.30;
  ringSlot.mesh.visible = true;
  ringSlot.mesh.position.set(s.x, 0.045, s.z);
  ringSlot.mesh.scale.setScalar(0.68);
  ringSlot.mesh.material.opacity = 0.92;
  ringSlot.mesh.material.color.set(score >= 80 ? tint.setHSL((score * 0.07) % 1, 0.9, 0.66) : fill);

  const flashSlot = hitFlashes[flashCursor++ % hitFlashes.length];
  flashSlot.life = 0.14;
  flashSlot.mesh.visible = true;
  flashSlot.mesh.position.set(s.x, Math.max(0.22, s.h * 0.52), s.z);
  flashSlot.mesh.scale.setScalar(0.58 + (boost - 1) * 0.4);
  flashSlot.mesh.material.opacity = 0.78;
  flashSlot.mesh.material.color.set(fill);
}

function updateHitFx(dt) {
  shardMesh.count = dropMesh.count = 0;
  for (let i = 0; i < SHARD_N; i++) {
    const bit = shards[i];
    if (bit.life <= 0) continue;
    bit.life -= dt;
    bit.vy -= 8.2 * dt;
    bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.z += bit.vz * dt;
    bit.rx += bit.sx * dt; bit.ry += bit.sy * dt; bit.rz += bit.sz * dt;
    if (bit.y < 0.03) { bit.y = 0.03; bit.vy *= -0.32; bit.vx *= 0.72; bit.vz *= 0.72; }
    if (bit.life <= 0 || !intersects(bit.x, bit.y, bit.z, 0.14)) continue;
    const fade = Math.min(1, bit.life / 0.18);
    dummy.position.set(bit.x, bit.y, bit.z);
    dummy.rotation.set(bit.rx, bit.ry, bit.rz);
    dummy.scale.set(bit.scale * fade * 1.15, bit.scale * fade * 0.62, bit.scale * fade);
    dummy.updateMatrix();
    const slot = claim(shardMesh, i, true);
    shardMesh.setMatrixAt(slot, dummy.matrix);
    shardMesh.setColorAt(slot, bit.color);
  }
  for (let i = 0; i < DROP_N; i++) {
    const bit = drops[i];
    if (bit.life <= 0) continue;
    bit.life -= dt;
    bit.vy -= 8.6 * dt;
    bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.z += bit.vz * dt;
    if (bit.life <= 0 || bit.y < -0.05) { bit.life = 0; continue; }
    if (!intersects(bit.x, bit.y, bit.z, 0.09)) continue;
    const fade = Math.min(1, bit.life / 0.14);
    dummy.position.set(bit.x, bit.y, bit.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(bit.scale * fade);
    dummy.updateMatrix();
    const slot = claim(dropMesh, i, true);
    dropMesh.setMatrixAt(slot, dummy.matrix);
    dropMesh.setColorAt(slot, bit.color);
  }
  finishBatch(shardMesh);
  finishBatch(dropMesh);
  for (const slot of hitRings) {
    if (slot.life <= 0) continue;
    slot.life -= dt;
    const t = 1 - Math.max(0, slot.life) / 0.30;
    slot.mesh.scale.setScalar(0.68 + t * 2.5);
    slot.mesh.material.opacity = Math.max(0, slot.life / 0.30) * 0.88;
    if (slot.life <= 0) slot.mesh.visible = false;
  }
  for (const slot of hitFlashes) {
    if (slot.life <= 0) continue;
    slot.life -= dt;
    const t = 1 - Math.max(0, slot.life) / 0.14;
    slot.mesh.scale.setScalar(0.58 + t * 1.9);
    slot.mesh.material.opacity = Math.max(0, slot.life / 0.14) * 0.72;
    if (slot.life <= 0) slot.mesh.visible = false;
  }
}

function clearHitFx() {
  for (const bit of shards) bit.life = 0;
  for (const bit of drops) bit.life = 0;
  shardMesh.count = dropMesh.count = 0;
  shardMesh.visible = dropMesh.visible = false;
  for (const slot of hitRings) { slot.life = 0; slot.mesh.visible = false; }
  for (const slot of hitFlashes) { slot.life = 0; slot.mesh.visible = false; }
}

const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.4, 0.72, 48),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
);
ring.rotation.x = -Math.PI / 2;
ring.material.forceSinglePass = true;
scene.add(ring);
const ring2 = new THREE.Mesh(
  new THREE.RingGeometry(0.28, 0.48, 48),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
);
ring2.rotation.x = -Math.PI / 2;
ring2.material.forceSinglePass = true;
scene.add(ring2);

let currentStageKey = 0;
let baseBloom = STAGE_THEMES[0].baseBloom;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), baseBloom, 0.36, 0.96);
composer.addPass(bloom);
// 仍用原五级模糊和合成纹理，在色调映射前完成相同的 SRC_ALPHA + ONE
// 叠加，省去一次全分辨率 HDR 读写。三个 pass 均无需交换主场景纹理。
const output = new OutputPass();
output.needsSwap = false;
bloom.blendMaterial.visible = false;
for (const target of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) {
  target.depthBuffer = false;
}
output.uniforms.tBloom = { value: bloom.renderTargetsHorizontal[0].texture };
output.material.fragmentShader = output.material.fragmentShader
  .replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; uniform sampler2D tBloom;')
  .replace('gl_FragColor = texture2D( tDiffuse, vUv );', `
    vec4 glowSample = texture2D(tBloom, vUv);
    gl_FragColor = texture2D(tDiffuse, vUv) + glowSample * glowSample.a;
  `);
composer.addPass(output);

function applyStageTheme(keyNum) {
  const th = STAGE_THEMES[keyNum];
  currentStageKey = keyNum;
  sky.material = winter ? setWinterSky(keyNum) : skyMat;
  skyMat.map = skyTextures[keyNum];
  if (winter) scene.fog.color.set(winterStages[keyNum][3]);
  else scene.fog.color.setHex(th.fog);
  groundMat.color.setHex(winter ? 0x99bdd1 : th.ground);
  railMat.color.setHex(winter ? 0xffffff : th.rail);
  railMat.emissive.setHex(winter ? 0xffe5ac : th.railEm);
  railMat.emissiveIntensity = winter ? 0.18 + th.railInt * 0.36 : th.railInt;
  hemi.color.setHex(th.hemiTop);
  rim.color.setHex(th.rim);
  baseBloom = th.baseBloom;
  renderer.toneMappingExposure = th.exp;
  scoreEl.classList.toggle('dark-stage', th.dark);
  scoreMaxEl.classList.toggle('dark-stage', th.dark);
  document.getElementById('hud').classList.toggle('dark-stage', th.dark);
  stageGlow.className = keyNum > 0 ? `s${keyNum}` : '';
}

// ------------------------------------------------------------------
// 立体声 ASMR 爆裂音效引擎（8 条实拍采样 + 压缩限幅 + 左右声像 + 按款式分音色 + 阶段递进叠加！）
// ------------------------------------------------------------------
const ALL_SOUND_NAMES = ['crack1', 'crack2', 'fizz', 'pop', 'shatter', 'slime', 'soap', 'squish'];
const sounds = {
  pop: new Audio('sounds/pop.mp3'),
  crack: new Audio('sounds/crack1.mp3'),
  squish: new Audio('sounds/squish.mp3'),
  shatter: new Audio('sounds/shatter.mp3'),
};
const hitAudio = { ctx: null, bus: null, bufs: {}, last: 0, loading: false };
function hitContext() {
  if (muted) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!hitAudio.ctx) {
    hitAudio.ctx = playWhoosh.ctx || new Ctx();
    playWhoosh.ctx = hitAudio.ctx;
  }
  const ctx = hitAudio.ctx;
  if (!hitAudio.bus) {
    // 软压缩母线 + 空气感高频提亮：高密度连爆依然饱满通透不破音！
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;
    const air = ctx.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 4200;
    air.gain.value = 3.2;
    const master = ctx.createGain();
    master.gain.value = 0.92;
    air.connect(comp).connect(master).connect(ctx.destination);
    hitAudio.bus = air;
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
function connectOut(ctx, node, panVal = 0) {
  const dest = hitAudio.bus || ctx.destination;
  if (ctx.createStereoPanner) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.82, Math.min(0.82, panVal));
    node.connect(pan).connect(dest);
  } else {
    node.connect(dest);
  }
}
function loadHitSounds() {
  if (muted) return;
  const SND = window.NIE_SOUNDS;
  const ctx = hitContext();
  if (!SND || !ctx || hitAudio.loading) return;
  hitAudio.loading = true;
  for (const name of ALL_SOUND_NAMES) {
    SND.load(name).then(ab => ctx.decodeAudioData(ab.slice(0))).then(buf => { hitAudio.bufs[name] = buf; }).catch(() => {});
  }
}
function playGrain(name, vol, pitch, maxDur, panVal = 0) {
  if (muted) return false;
  const ctx = hitAudio.ctx;
  const buf = hitAudio.bufs[name];
  const SND = window.NIE_SOUNDS;
  if (!ctx || !buf || !SND || !SND.meta[name]) return false;
  const marks = SND.meta[name].on;
  let start = 0, dur = 0.14, peak = 0.5;
  if (marks && marks.length) {
    const mark = marks[(Math.random() * marks.length) | 0];
    start = mark[0];
    dur = Math.min(mark[1], maxDur);
    peak = Math.max(0.10, mark[2]);
  } else {
    // 修复 fizz 等无瞬态标记采样：随机截取中段并做平滑淡入淡出！
    dur = Math.min(maxDur, Math.max(0.08, buf.duration - 0.6));
    start = 0.25 + Math.random() * Math.max(0.1, buf.duration - dur - 0.55);
    peak = 0.34;
  }
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buf;
  src.playbackRate.value = Math.max(0.45, Math.min(2.6, pitch));
  const t = ctx.currentTime;
  const amp = Math.min(0.68, vol / peak);
  const playLen = Math.max(0.03, dur / src.playbackRate.value);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(amp, t + Math.min(0.012, playLen * 0.2));
  gain.gain.setValueAtTime(amp, t + playLen * 0.62);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + playLen + 0.02);
  src.connect(gain);
  connectOut(ctx, gain, panVal);
  src.start(t, start, dur + 0.03);
  return true;
}

// 果汁气泡 / 机械键帽 / 爆裂瞬态合成层
function playBubblePop(freqStart, freqEnd, dur, vol, panVal = 0) {
  if (muted) return;
  const ctx = hitContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freqStart, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(50, freqEnd), t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  connectOut(ctx, gain, panVal);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

// 晶莹合成泛音（随连穿阶梯抬升！）
function playChimeNote(freq, delay, dur, vol, type = 'triangle', panVal = 0) {
  if (muted) return;
  const ctx = hitContext();
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + (winter ? 0.005 : 0.012));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (winter) {
    // 仅修饰原泛音的起音和高频，不增加声源、音符或改变旋律。
    const bell = ctx.createBiquadFilter();
    bell.type = 'highshelf';
    bell.frequency.value = 2300;
    bell.gain.value = 3;
    osc.connect(bell).connect(gain);
  } else {
    osc.connect(gain);
  }
  connectOut(ctx, gain, panVal);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function playSubImpact(delay = 0, vol = 0.24) {
  if (muted) return;
  const ctx = hitContext();
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(165, t);
  osc.frequency.exponentialRampToValueAtTime(42, t + 0.20);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  osc.connect(gain);
  connectOut(ctx, gain, 0);
  osc.start(t);
  osc.stop(t + 0.24);
}

function playNoiseBurst(dur, freq, vol, panVal = 0) {
  if (muted) return;
  const ctx = hitContext();
  if (!ctx) return;
  const len = Math.max(128, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.frequency.value = freq;
  flt.Q.value = 1.4;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(flt).connect(g);
  connectOut(ctx, g, panVal);
  src.start();
}

const HARD_STYLES = new Set(['tanghulu', 'ice', 'choco', 'malt', 'egg']);
const FIZZY_STYLES = new Set(['fizz', 'fizzO', 'fizzC', 'fizzL', 'soap']);
const CREAMY_STYLES = new Set(['daifuku', 'mangomochi', 'matcha', 'pudding', 'slime', 'oreo', 'butter']);
const FRUIT_STYLES = new Set(['redapple', 'peach', 'mango', 'melon', 'berry', 'apple', 'citrus', 'sweetpotato', 'carrot']);

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
function playHit(combo, styleId = '', worldX = 0) {
  if (muted) return;
  const now = performance.now();
  if (now - hitAudio.last < 30) return;
  hitAudio.last = now;
  hitContext();
  const pan = Math.max(-0.78, Math.min(0.78, worldX * 1.15 + (Math.random() - 0.5) * 0.24));
  const rise = Math.min(0.68, combo * 0.0036);
  const pitch = 0.92 + rise + (Math.random() - 0.5) * 0.14;

  // 1. 按捏捏款式触发专属主爆裂质感！
  let played = false;
  if (styleId === 'keyboard') {
    const p1 = playGrain('pop', 0.30, 1.38 + Math.random() * 0.22, 0.06, pan);
    playNoiseBurst(0.032, 2400 + Math.random() * 900, 0.16, pan);
    playChimeNote(1180 + (combo % 5) * 140, 0.014, 0.045, 0.05, 'square', pan);
    played = p1;
  } else if (HARD_STYLES.has(styleId)) {
    const p1 = playGrain('shatter', 0.36, pitch * 1.08, 0.14, pan);
    const p2 = playGrain(Math.random() < 0.5 ? 'crack1' : 'crack2', 0.26, pitch * 1.14, 0.11, -pan * 0.45);
    playChimeNote(1650 + Math.random() * 680, 0, 0.08, 0.045, 'triangle', pan);
    played = p1 || p2;
  } else if (FIZZY_STYLES.has(styleId)) {
    const p1 = playGrain('pop', 0.34, pitch * 1.04, 0.08, pan);
    playGrain(styleId === 'soap' ? 'soap' : 'fizz', 0.24, 1.0 + Math.random() * 0.3, 0.16, pan);
    playBubblePop(420 + Math.random() * 140, 980 + Math.random() * 320, 0.075, 0.09, pan);
    played = p1;
  } else if (CREAMY_STYLES.has(styleId)) {
    const p1 = playGrain('slime', 0.32, pitch * 0.90, 0.16, pan);
    const p2 = playGrain('squish', 0.28, pitch * 0.88, 0.15, -pan * 0.4);
    playBubblePop(290 + Math.random() * 90, 120, 0.095, 0.11, pan);
    played = p1 || p2;
  } else if (FRUIT_STYLES.has(styleId)) {
    const p1 = playGrain('crack1', 0.28, pitch * 1.04, 0.11, pan);
    const p2 = playGrain('squish', 0.24, pitch * 0.98, 0.13, pan);
    playBubblePop(340 + Math.random() * 110, 720 + Math.random() * 200, 0.07, 0.08, -pan * 0.35);
    played = p1 || p2;
  } else {
    const p1 = playGrain(Math.random() < 0.5 ? 'crack1' : 'crack2', 0.32, pitch, 0.13, pan);
    const p2 = playGrain(Math.random() < 0.5 ? 'squish' : 'slime', 0.24, pitch * 0.95, 0.14, -pan * 0.3);
    played = p1 || p2;
  }

  // 每一击都带轻微低频物理冲击感，打击瞬间扎实不单薄！
  playBubblePop(180 + Math.min(90, combo * 0.4), 68, 0.055, 0.075, 0);

  // 2. 随阶段 10 / 20 / 40 / 80 / 160 循序渐进叠加层次！
  if (combo >= 10) playGrain('pop', 0.18, pitch * 1.08, 0.07, -pan * 0.5);
  if (combo >= 20) playGrain('shatter', 0.15, pitch * 1.24, 0.09, pan * 0.8);
  if (combo >= 40) {
    playGrain('fizz', 0.16, 1.12 + Math.random() * 0.25, 0.12, -pan * 0.7);
    if (combo % 4 === 0) playSubImpact(0, 0.10);
  }
  if (combo >= 80) playChimeNote(PENTA[combo % PENTA.length], 0, 0.12, 0.062, 'sine', pan * 0.65);
  if (combo >= 160) {
    playChimeNote(PENTA[(combo + 2) % PENTA.length] * 1.5, 0.014, 0.15, 0.055, 'triangle', -pan * 0.7);
    playNoiseBurst(0.045, 5600, 0.05, pan);
  }

  if (!played) {
    const src = Math.random() < 0.5 ? sounds.pop : sounds.crack;
    const node = src.cloneNode();
    node.volume = 0.38;
    node.playbackRate = pitch;
    node.play().catch(() => {});
  }
}

function playMilestoneAudio(n) {
  if (muted) return;
  const s = sounds.shatter.cloneNode();
  s.volume = n >= 160 ? 0.52 : n >= 40 ? 0.42 : 0.28;
  s.playbackRate = n >= 160 ? 1.18 : 1.0;
  s.play().catch(() => {});
  playNoiseBurst(0.28, n >= 80 ? 3200 : 1800, n >= 160 ? 0.22 : 0.12, 0);

  if (n === 10) {
    [523.25, 659.25].forEach((f, i) => playChimeNote(f, i * 0.07, 0.30, 0.11, 'triangle', i ? 0.3 : -0.3));
  } else if (n === 20) {
    [587.33, 739.99, 880.0].forEach((f, i) => playChimeNote(f, i * 0.06, 0.34, 0.12, 'triangle', (i - 1) * 0.35));
    playSubImpact(0, 0.18);
  } else if (n === 40) {
    [659.25, 830.61, 987.77, 1318.5].forEach((f, i) => playChimeNote(f, i * 0.05, 0.40, 0.12, 'triangle', (i - 1.5) * 0.28));
    playSubImpact(0, 0.24);
    playGrain('fizz', 0.30, 1.15, 0.36, 0);
  } else if (n === 80) {
    [523.25, 659.25, 783.99, 987.77, 1318.5].forEach((f, i) => playChimeNote(f, i * 0.045, 0.50, 0.13, i % 2 ? 'sine' : 'triangle', (i - 2) * 0.26));
    playSubImpact(0, 0.30);
    playChimeNote(1567.98, 0.16, 0.55, 0.10, 'sine', 0.45);
    playGrain('shatter', 0.32, 1.28, 0.28, -0.35);
  } else if (n === 160) {
    [587.33, 783.99, 987.77, 1174.66, 1567.98, 1975.5].forEach((f, i) => playChimeNote(f, i * 0.038, 0.62, 0.14, 'triangle', (i - 2.5) * 0.22));
    playSubImpact(0, 0.36);
    playSubImpact(0.16, 0.24);
    playGrain('fizz', 0.36, 1.25, 0.48, 0);
    playGrain('shatter', 0.38, 1.35, 0.34, 0.3);
  } else if (n === 200) {
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => playChimeNote(f, i * 0.052, 0.98, 0.15, i >= 4 ? 'sine' : 'triangle', (i - 3) * 0.2));
    playSubImpact(0, 0.40);
    playSubImpact(0.20, 0.30);
    playGrain('shatter', 0.42, 1.15, 0.42, -0.4);
    playGrain('fizz', 0.38, 1.18, 0.65, 0.4);
  }
}

function vibe(pattern) {
  if (hasUserGesture && navigator.vibrate) {
    try { navigator.vibrate(pattern); } catch {}
  }
}

let lastVibe = 0;
function getTierInfo(sc) {
  if (sc >= 200) return { label: '传说满贯', cls: 't200' };
  if (sc >= 160) return { label: '霓虹极光', cls: 't160' };
  if (sc >= 80)  return { label: '幻彩风暴', cls: 't80' };
  if (sc >= 40)  return { label: '疾风翠青', cls: 't40' };
  if (sc >= 20)  return { label: '黄金箭雨', cls: 't20' };
  if (sc >= 10)  return { label: '蜜桃初爆', cls: 't10' };
  if (sc >= 1)   return { label: '破壳连击', cls: '' };
  return { label: '瞄准中', cls: '' };
}

function updateTierUI(sc) {
  if (sc <= 1 || MILESTONES.includes(sc) || (mode === 'endless' && sc % 100 === 0)) {
    const info = getTierInfo(sc);
    tierEl.textContent = mode === 'endless' && sc >= 200 ? `无尽狂飙 · ${Math.floor(sc / 100) * 100}+` : info.label;
    tierEl.className = info.cls;
  }
  const fraction = mode === 'endless' && sc >= 200 ? (sc % 100) / 100 : sc / COUNT;
  progressFill.style.transform = `scaleX(${Math.min(1, fraction)})`;
}

// 复用动画时间线，连击时直接回到起点，不读 offsetWidth 强制同步布局。
const bumpEase = 'cubic-bezier(.2, 1.5, .3, 1)';
const scoreBump = new Animation(new KeyframeEffect(scoreEl, [
  { transform: 'scale(1)', easing: bumpEase },
  { transform: 'scale(1.22)', offset: 0.4, easing: bumpEase },
  { transform: 'scale(1)' },
], 180));
const popAnimation = new Animation(new KeyframeEffect(hitPop, [
  { opacity: 0, transform: 'translate(-50%, 8px) scale(.68)', easing: 'ease-out' },
  { opacity: 1, transform: 'translate(-50%, -6px) scale(1.18)', offset: 0.32, easing: 'ease-out' },
  { opacity: 0, transform: 'translate(-50%, -22px) scale(.96)' },
], { duration: 300, fill: 'forwards' }));
const bannerAnimation = new Animation(new KeyframeEffect(banner, [
  { opacity: 0, transform: 'translate(-50%, -36%) scale(.7)' },
  { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
], { duration: 380, easing: 'cubic-bezier(.2, 1.3, .3, 1)', fill: 'forwards' }));

function replay(animation) {
  animation.currentTime = 0;
  animation.play();
}

function popScore(combo) {
  scoreEl.textContent = String(combo);
  updateTierUI(combo);
  const label = combo >= 10 && combo % 10 === 0 ? `连爆 ${combo}` : '+1';
  if (hitPop.textContent !== label) hitPop.textContent = label;
  replay(scoreBump);
  replay(popAnimation);
}

let mode = readSetting(MODE_KEY) === 'endless' ? 'endless' : 'standard';
function getBestForMode(m = mode) {
  return Number(readSetting(m === 'endless' ? BEST_KEY_ENDLESS : BEST_KEY_STD) || 0);
}
function saveBestForMode(val, m = mode) {
  saveSetting(m === 'endless' ? BEST_KEY_ENDLESS : BEST_KEY_STD, String(val));
}
function syncModeUI() {
  modeSwitchEl.querySelectorAll('.mode-btn').forEach(btn => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  scoreMaxEl.textContent = mode === 'endless' ? '∞' : '/ 200';
  progressWrap.querySelectorAll('.tick').forEach(el => {
    el.style.display = mode === 'endless' ? 'none' : '';
  });
  switchModeBtn.textContent = mode === 'endless' ? '切换到标准 200' : '挑战无尽模式 ∞';
}
let headIdx = COUNT;

let phase = 'aim';
let score = 0;
let best = getBestForMode();
let aimT = 0;
let bowAngle = 0;
let sweetSpot = false;
let flightT = 0;
let outroTimer = 0;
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
let arrowSpeed = 22;
let targetArrowX = 0;
let manualSteerActive = false;
let steerVelX = 0;
let steering = false;
let steerLastX = 0;
const keysHeld = { left: false, right: false };
let bannerTimer = 0;
let ringLife = 0;
let ring2Life = 0;
let flashTimer = 0;
let lineOpacity = 0;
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
  arrow.position.set(0, mobile ? 0.36 : 0.42, mobile ? 1.72 : 1.24);
  arrow.rotation.set(0, -angle, 0);
  const dir = aimDirection(angle, arrowDir);
  arrow.updateMatrixWorld();
  aimTip.set(0, 0, -1.16);
  arrow.localToWorld(aimTip);
  aimEnd.copy(aimTip).addScaledVector(dir, 6.2);
  const pos = guide.geometry.attributes.position;
  pos.setXYZ(0, aimTip.x, aimTip.y, aimTip.z);
  pos.setXYZ(1, aimEnd.x, aimEnd.y, aimEnd.z);
  pos.needsUpdate = true;
  guide.visible = true;

  // 收紧甜区：必须更精准才绿灯！
  sweetSpot = Math.abs(angle) <= 0.032;
  guideMat.color.setHex(sweetSpot ? 0x10b981 : 0xe84478);
  aimDot.material.color.setHex(sweetSpot ? 0x10b981 : 0xff4b88);
  aimGlow.color.setHex(sweetSpot ? 0x34d399 : 0xff7ba8);
  aimGlow.position.copy(aimTip);
  aimGlow.intensity = sweetSpot ? 1.75 : 1.15;
  aimDot.position.copy(aimTip);
  aimDot.visible = true;

  lockRing.visible = true;
  lockRing.position.set(0, 0.026, START_Z);
  lockRing.material.color.setHex(sweetSpot ? 0x10b981 : 0xe84478);
  lockRing.material.opacity = sweetSpot ? 0.92 : 0.46;
  const s = sweetSpot ? 1.14 + Math.sin(performance.now() * 0.018) * 0.06 : 0.95;
  lockRing.scale.setScalar(s);

  const label = sweetSpot ? '正中靶心！快射！' : '对准中线射出，飞行中左右拖动微调';
  if (hint.textContent === label) return;
  hint.classList.toggle('locked', sweetSpot);
  hint.classList.remove('steer');
  hint.textContent = label;
}

function playWhoosh() {
  if (muted) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = playWhoosh.ctx || (playWhoosh.ctx = new Ctx());
  const dur = 0.24;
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

function updateTrailRibbon() {
  trailPts[trailHead].copy(arrowPos);
  trailHead = (trailHead + 1) % TRAIL_SEG;
  trailLength = Math.min(trailLength + 1, TRAIL_SEG);
  if (trailLength < 2) { trailMat.opacity = 0; return; }
  const attr = trailGeo.attributes.position;
  const baseWidth = score >= 160 ? 0.30 : score >= 80 ? 0.24 : score >= 40 ? 0.20 : score >= 20 ? 0.17 : score >= 10 ? 0.15 : 0.11;
  for (let i = 0; i < TRAIL_SEG; i++) {
    const idx = Math.max(0, Math.min(trailLength - 1, Math.round((i / (TRAIL_SEG - 1)) * (trailLength - 1))));
    const p = trailPts[(trailHead + TRAIL_SEG - trailLength + idx) % TRAIL_SEG];
    const t = i / (TRAIL_SEG - 1);
    const halfW = baseWidth * t;
    attr.setXYZ(i * 2, p.x - halfW, p.y, p.z);
    attr.setXYZ(i * 2 + 1, p.x + halfW, p.y, p.z);
  }
  attr.needsUpdate = true;
  if (winter) {
    trailMat.color.setHex(0xffffff);
    trailMat.opacity = score >= 160 ? 0.9 : score >= 80 ? 0.8 : score >= 40 ? 0.7 : score >= 10 ? 0.6 : 0.47;
  } else if (score >= 80) {
    trailMat.color.setHSL((performance.now() * (score >= 160 ? 0.0022 : 0.0012)) % 1, 0.95, 0.65);
    trailMat.opacity = score >= 160 ? 0.88 : 0.76;
  } else if (score >= 40) {
    trailMat.color.setHex(0x2dd4bf);
    trailMat.opacity = 0.68;
  } else if (score >= 20) {
    trailMat.color.setHex(0xffd24a);
    trailMat.opacity = 0.64;
  } else if (score >= 10) {
    trailMat.color.setHex(0xff8fab);
    trailMat.opacity = 0.56;
  } else {
    trailMat.color.setHex(0xffa6c4);
    trailMat.opacity = 0.38;
  }
}

function resize() {
  const w = innerWidth, h = innerHeight;
  isPortrait = w < h;
  steerSensitivity = Math.max(0.0045, 1.8 / Math.max(320, w));
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.setSize(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5)));
  camera.aspect = w / h;
  camera.fov = w < h ? 52 : 45;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const themeSwitch = document.getElementById('themeSwitch');
const aimControls = document.getElementById('aimControls');
const holidayColors = [0xe82c45, 0xffbd43, 0x0ebb83];
const trailColors = new THREE.BufferAttribute(new Float32Array(TRAIL_SEG * 6), 3);
for (let i = 0; i < TRAIL_SEG; i++) {
  const color = new THREE.Color(holidayColors[Math.floor(i / 3) % 3]);
  for (let j = 0; j < 2; j++) trailColors.setXYZ(i * 2 + j, color.r, color.g, color.b);
}
trailGeo.setAttribute('color', trailColors);

function syncTheme() {
  document.body.classList.toggle('winter', winter);
  for (const button of themeSwitch.children) {
    button.setAttribute('aria-pressed', String(button.dataset.theme === (winter ? 'christmas' : 'candy')));
  }
  if (winter && !winterAssets) winterAssets = makeWinterAssets();
  const stripes = winter ? winterAssets.stripes : null;
  if (railMat.map !== stripes) {
    railMat.map = railMat.emissiveMap = stripes;
    railMat.needsUpdate = true;
  }
  lane.material.map = winter ? winterAssets.track : laneTex;
  lane.material.emissive.setHex(winter ? 0x101c24 : 0);
  bokeh.geometry = winter ? winterAssets.snow : bokehGeo;
  bokeh.material = winter ? winterAssets.flakes : bokehMat;
  bokeh.frustumCulled = !winter;
  bokeh.position.set(0, 0, 0);
  bokeh.quaternion.identity();
  trailMat.vertexColors = winter;
  trailMat.needsUpdate = true;
  for (const [i, gate] of gates.entries()) {
    const col = winter ? holidayColors[i % 3] : ARCH_COLORS[gate.m];
    gate.arch.material.color.setHex(col);
    gate.arch.material.emissive.setHex(col);
    if (winter && !gate.festive) gate.festive = makeArchLabel(gate.m, col, true);
    gate.plate.material.map = winter ? gate.festive : gate.candy;
  }
  for (const feather of arrowFeathers) {
    feather.material.color.setHex(winter ? feather.winter : feather.candy);
  }
}

themeSwitch.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || phase !== 'aim') return;
  event.stopPropagation();
  if (event.detail) button.blur();
  const next = button.dataset.theme === 'christmas';
  if (winter === next) return;
  winter = next;
  saveSetting(THEME_KEY, winter ? 'christmas' : 'candy');
  syncTheme();
  applyStageTheme(0);
  bloom.strength = baseBloom;
  if (mode === 'endless') placeEndlessArch(300);
});

function setMode(nextMode) {
  if (nextMode !== 'standard' && nextMode !== 'endless') return;
  mode = nextMode;
  saveSetting(MODE_KEY, mode);
  best = getBestForMode(mode);
  syncModeUI();
  resetRun();
}

function resetRun() {
  phase = 'aim';
  score = 0;
  best = getBestForMode(mode);
  aimT = 0;
  flightT = 0;
  outroTimer = 0;
  timeScale = 1;
  slowMo = 0;
  shake = 0;
  zoomPulse = 0;
  perfect = false;
  nextIndex = 0;
  headIdx = COUNT;
  ended = false;
  steerVelX = 0;
  targetArrowX = 0;
  manualSteerActive = false;
  steering = false;
  hitMilestones.length = 0;
  trailHead = trailLength = 0;
  trailMat.opacity = 0;
  lineOpacity = 0;
  speedLines.style.opacity = '0';
  glow.intensity = 0;
  applyStageTheme(0);
  syncModeUI();
  aimControls.classList.remove('hide');
  aimControls.inert = false;
  // 复位赛道位置与所有捏捏环形缓冲
  const baseZ = START_Z - COUNT * SPACING * 0.5;
  ground.position.z = baseZ;
  lane.position.z = baseZ;
  for (const r of rails) r.position.z = baseZ;
  lane.material.map.offset.y = 0;
  for (let i = 0; i < COUNT; i++) {
    const s = squishies[i];
    s.idx = i;
    s.x = laneOffsetForIndex(i);
    s.z = START_Z - i * SPACING;
    s.pierced = false;
    s.pop = 0;
  }
  if (mode === 'endless') {
    nextEndlessArchIdx = 300;
    placeEndlessArch(300);
  } else {
    endlessArch.visible = false;
    endlessPlate.visible = false;
  }
  // 复位漂浮粒子位置到初始赛道前方
  const bPos = bokehGeo.attributes.position;
  for (let i = 0; i < bokehN; i++) bPos.setZ(i, -3 - Math.random() * 195);
  bPos.needsUpdate = true;

  placeAimArrow(0);
  clearHitFx();
  popAnimation.cancel();
  scoreBump.cancel();
  bannerAnimation.cancel();
  legend.classList.remove('on');
  endEl.classList.remove('on');
  flash.style.opacity = '0';
  flashTimer = 0;
  ringLife = 0; ring.material.opacity = 0;
  ring2Life = 0; ring2.material.opacity = 0;
  document.getElementById('confetti').classList.remove('on');
  hint.style.display = '';
  scoreEl.textContent = '0';
  updateTierUI(0);
  bloom.strength = baseBloom;
  // 切换模式或重开时立刻把镜头复位到起点，避免从远处飞回！
  const aimCamNow = getAimCamPos();
  camera.position.set(aimCamNow.x, aimCamNow.y, aimCamNow.z);
  camera.fov = isPortrait ? 52 : 45;
  camera.updateProjectionMatrix();
  camera.lookAt(0, 0.32, -3.2);
  arrowPos.copy(arrow.position);
  for (let i = 0; i < COUNT; i++) writeSquish(squishies[i], 0, 0, false);
  for (const mesh of targetMeshes) mesh.userData.keys.fill(-1);
  refreshFrustum();
  packTargets();
}
syncTheme();
resetRun();

function showBanner(level, title, sub) {
  banner.dataset.level = String(level);
  banner.querySelector('b').textContent = title;
  banner.querySelector('span').textContent = sub;
  replay(bannerAnimation);
  bannerTimer = level === 200 ? 2.6 : 1.45;
}

function spawnConfetti(count = 32, palette = null) {
  const layer = document.getElementById('confetti');
  if (winter) palette = ['#ff344d', '#ffdf82', '#18b795', '#ffffff'];
  const bits = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const bit = document.createElement('i');
    bit.style.left = Math.random() * 100 + '%';
    bit.style.background = palette ? palette[i % palette.length] : `hsl(${Math.random() * 360}, 90%, 64%)`;
    bit.style.animationDelay = Math.random() * 0.25 + 's';
    bits.appendChild(bit);
  }
  layer.replaceChildren(bits);
  layer.classList.add('on');
  setTimeout(() => layer.classList.remove('on'), 1600);
}

function triggerMilestone(n) {
  if (hitMilestones.includes(n)) return;
  hitMilestones.push(n);
  vibe(n >= 160 ? [18, 35, 28, 35, 42] : 22);
  playMilestoneAudio(n);
  if (n <= 200) applyStageTheme(n);

  if (n === 10) {
    shake = 0.28;
    bloom.strength = 0.20;
    glow.color.setHex(0xff8fab); glow.intensity = 1.8;
    ringLife = 0.65; ring.position.set(arrowPos.x, 0.08, arrowPos.z); ring.scale.setScalar(0.8); ring.material.color.setHex(0xff8fab);
    flash.style.background = 'radial-gradient(circle, rgba(255, 143, 171, .30), transparent 72%)';
    flash.style.opacity = '1'; flashTimer = 0.28;
    showBanner(10, '蜜桃初爆 10!', '左右拖动，追上弯曲队伍');
  } else if (n === 20) {
    shake = 0.36;
    bloom.strength = 0.25;
    glow.color.setHex(0xffd24a); glow.intensity = 2.2;
    ringLife = 0.78; ring.position.set(arrowPos.x, 0.08, arrowPos.z); ring.scale.setScalar(0.9); ring.material.color.setHex(0xfbbf24);
    spawnConfetti(20, ['#fde047', '#fbbf24', '#ff9f43', '#fff4cc']);
    flash.style.background = 'radial-gradient(circle, rgba(255, 210, 74, .32), transparent 72%)';
    flash.style.opacity = '1'; flashTimer = 0.34;
    showBanner(20, '黄金箭雨 20!', '拖尾镀金，清脆连响');
  } else if (n === 40) {
    shake = 0.44;
    bloom.strength = 0.30;
    zoomPulse = 0.65;
    glow.color.setHex(0x2dd4bf); glow.intensity = 2.6;
    ringLife = 0.90; ring.position.set(arrowPos.x, 0.08, arrowPos.z); ring.scale.setScalar(1.0); ring.material.color.setHex(0x2dd4bf);
    spawnConfetti(30, ['#2dd4bf', '#38bdf8', '#fde047', '#ffffff']);
    flash.style.background = 'radial-gradient(circle, rgba(45, 212, 191, .32), transparent 70%)';
    flash.style.opacity = '1'; flashTimer = 0.38;
    showBanner(40, '疾风翠青 40!', '音色升级，弯道加速！');
  } else if (n === 80) {
    shake = 0.56;
    bloom.strength = 0.36;
    zoomPulse = 0.95;
    slowMo = 0.26;
    glow.color.setHex(0xc084fc); glow.intensity = 3.0;
    ringLife = 1.05; ring.position.set(arrowPos.x, 0.08, arrowPos.z); ring.scale.setScalar(1.0); ring.material.color.setHex(0xf472b6);
    ring2Life = 0.85; ring2.position.set(arrowPos.x, 0.14, arrowPos.z); ring2.scale.setScalar(0.6); ring2.material.color.setHex(0x38bdf8);
    spawnConfetti(42);
    flash.style.background = 'linear-gradient(120deg, rgba(244,114,182,.32), rgba(167,139,250,.32), rgba(56,189,248,.30))';
    flash.style.opacity = '1'; flashTimer = 0.48;
    showBanner(80, '幻彩风暴 80!', '虹光拖尾 + 晶莹泛音！');
  } else if (n === 160) {
    shake = 0.72;
    bloom.strength = 0.44;
    zoomPulse = 1.25;
    slowMo = 0.36;
    glow.color.setHex(0xff5ca8); glow.intensity = 3.5;
    ringLife = 1.2; ring.position.set(arrowPos.x, 0.08, arrowPos.z); ring.scale.setScalar(1.1); ring.material.color.setHex(0xff5ca8);
    ring2Life = 1.05; ring2.position.set(arrowPos.x, 0.16, arrowPos.z); ring2.scale.setScalar(0.7); ring2.material.color.setHex(0x38bdf8);
    spawnConfetti(58);
    flash.style.background = 'linear-gradient(120deg, rgba(255,61,141,.38), rgba(251,191,36,.32), rgba(56,189,248,.34))';
    flash.style.opacity = '1'; flashTimer = 0.62;
    showBanner(160, '霓虹极光 160!', '最后四十只，冲刺满贯！');
  } else if (n === 200) {
    shake = 0.85;
    bloom.strength = 0.50;
    zoomPulse = 1.4;
    ringLife = 1.4; ring.position.set(arrowPos.x, 0.08, arrowPos.z); ring.scale.setScalar(1.2); ring.material.color.setHex(0xffd76a);
    ring2Life = 1.2; ring2.position.set(arrowPos.x, 0.2, arrowPos.z); ring2.scale.setScalar(0.8); ring2.material.color.setHex(0xff79a5);
    spawnConfetti(80);
    flash.style.background = 'radial-gradient(circle, rgba(255, 220, 120, .48), rgba(42, 18, 64, .22))';
    flash.style.opacity = '1'; flashTimer = 1.1;
    if (mode === 'standard') {
      legend.classList.add('on');
      hint.style.display = 'none';
      bannerAnimation.cancel();
    } else {
      showBanner(200, '破两百！无尽狂飙', '继续穿下去，挑战更高纪录！');
    }
  } else if (n > 200 && n % 100 === 0) {
    const cycleTheme = [80, 160, 200][((n / 100) | 0) % 3];
    applyStageTheme(cycleTheme);
    playMilestoneAudio(160);
    shake = 0.72;
    bloom.strength = 0.44;
    zoomPulse = 1.15;
    ringLife = 1.15; ring.position.set(arrowPos.x, 0.08, arrowPos.z); ring.scale.setScalar(1.1); ring.material.color.setHSL((n * 0.13) % 1, 0.95, 0.65);
    spawnConfetti(56);
    flash.style.background = 'radial-gradient(circle, rgba(255, 160, 230, .34), transparent 72%)';
    flash.style.opacity = '1'; flashTimer = 0.55;
    showBanner(200, `连爆 ${n}!`, '无尽极速，势不可挡！');
    nextEndlessArchIdx = n + 100;
    placeEndlessArch(nextEndlessArchIdx);
  }
  if (winter) {
    glow.color.setHex(0xffce72);
    ring.material.color.setHex(0xffdb91);
    ring2.material.color.setHex(0x7dffcb);
  }
}

function pierce(slotIdx) {
  const s = squishies[slotIdx];
  if (s.pierced) return;
  s.pierced = true;
  s.pop = 0.001;
  score++;
  popScore(score);
  spawnHitFx(s);
  playHit(score, library[s.styleIndex].id, s.x);
  shake = Math.min(0.9, Math.max(shake, 0.14 + Math.min(0.45, score / 160)));
  const now = performance.now();
  if (now - lastVibe > 64) {
    lastVibe = now;
    vibe(score >= 80 ? 16 : 10);
  }
  if (MILESTONES.includes(score) || (mode === 'endless' && score > 200 && score % 100 === 0)) {
    triggerMilestone(score);
  }
}

function finishRun() {
  if (ended) return;
  ended = true;
  phase = 'end';
  lineOpacity = 0;
  speedLines.style.opacity = '0';
  aimControls.classList.add('hide');
  aimControls.inert = true;
  if (score > best) {
    best = score;
    saveBestForMode(best, mode);
  }
  const tier = getTierInfo(score);
  if (mode === 'endless') {
    document.getElementById('endTier').textContent = '无尽模式';
    document.getElementById('endScore').textContent = String(score);
    document.getElementById('endBest').textContent = '无尽最佳 ' + best;
    endGapLabel.textContent = '距离下个百关';
    const nextHundred = (Math.floor(score / 100) + 1) * 100;
    document.getElementById('endGap').textContent = `${nextHundred - score} 只`;
  } else {
    document.getElementById('endTier').textContent = score >= COUNT ? '传说满贯' : tier.label;
    document.getElementById('endScore').textContent = String(score);
    document.getElementById('endBest').textContent = '标准最佳 ' + best + (score >= COUNT ? ' · 完美贯穿！' : '');
    endGapLabel.textContent = '距满贯还差';
    document.getElementById('endGap').textContent = score >= COUNT ? '已满贯' : `${COUNT - score} 只`;
  }
  const maxMile = hitMilestones.length ? Math.max(...hitMilestones) : 0;
  document.getElementById('endMile').textContent = maxMile ? `${maxMile}` : '无';
  endEl.classList.add('on');
  hint.style.display = 'none';
}

function fire(forcePerfect) {
  if (phase !== 'aim') return;
  perfect = !!forcePerfect;
  // 去掉大范围自动吸附！只有极微小的 ±0.015 rad 手感缓冲，考验真准度！
  const angle = perfect ? 0 : (Math.abs(bowAngle) <= 0.015 ? 0 : bowAngle);
  aimDirection(angle, arrowDir);
  arrowPos.copy(arrow.position);
  arrowSpeed = 22;
  steerVelX = 0;
  targetArrowX = 0;
  manualSteerActive = false;
  flightT = 0;
  outroTimer = 0;
  nextIndex = 0;
  phase = 'fly';
  arrow.visible = true;
  guide.visible = false;
  lockRing.visible = false;
  aimGlow.intensity = 0;
  aimDot.visible = false;
  glow.intensity = 1.45;
  glow.position.copy(arrowPos);
  hint.classList.remove('locked');
  hint.classList.add('steer');
  hint.textContent = '左右拖动 / ← → 键控箭穿弯！';
  hint.style.display = '';
  aimControls.classList.add('hide');
  aimControls.inert = true;
  vibe(14);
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
  // 保证窄体款式（胡萝卜/键盘/黄油条）也有公平、所见即所得的命中宽度！
  return Math.hypot(s.x - px, s.z - pz) <= Math.max(0.34, s.r * 1.12);
}

function updateFlight(dt) {
  flightT += dt;
  // 极速飙升曲线：无尽模式 200+ 维持极速狂飙！
  const targetMax = mode === 'endless' && score >= 200
    ? Math.min(50, 44 + Math.floor((score - 200) / 200) * 2)
    : score >= 160 ? 44 : score >= 80 ? 38 : score >= 40 ? 33 : score >= 20 ? 29 : score >= 10 ? 26 : 23;
  arrowSpeed += (targetMax - arrowSpeed) * Math.min(1, dt * 3.4);
  const prevX = arrowPos.x, prevZ = arrowPos.z;

  if (perfect) {
    const slot = nextIndex % COUNT;
    const target = squishies[slot];
    const desiredX = target ? target.x : 0;
    arrowPos.x += (desiredX - arrowPos.x) * Math.min(1, dt * 42);
    arrowDir.set((desiredX - arrowPos.x) * 0.35, 0, -1).normalize();
    arrowPos.z -= arrowSpeed * dt;
  } else {
    // 键盘左右控箭直接移动目标横坐标，松手即停、绝不残留歪斜偏航！
    const keySteer = (keysHeld.right ? 1 : 0) - (keysHeld.left ? 1 : 0);
    if (keySteer !== 0) {
      if (!manualSteerActive) { manualSteerActive = true; targetArrowX = arrowPos.x; }
      targetArrowX = Math.max(-1.05, Math.min(1.05, targetArrowX + keySteer * 3.8 * dt));
    }

    if (manualSteerActive) {
      const dxFollow = targetArrowX - arrowPos.x;
      const moveX = dxFollow * Math.min(1, dt * 18);
      arrowPos.x += moveX;
      arrowPos.z -= arrowSpeed * dt;
      // 视觉上略微侧倾朝向弯道方向，但绝不永久歪斜！
      const bankX = Math.max(-0.36, Math.min(0.36, dxFollow * 1.1));
      arrowDir.set(bankX, 0, -1).normalize();
    } else {
      // 射出后若未拖动，严格沿初始射出角度直飞（瞄准歪了依然会飞出赛道！）
      arrowPos.x += arrowDir.x * arrowSpeed * dt;
      arrowPos.z += arrowDir.z * arrowSpeed * dt;
    }
  }

  arrow.position.copy(arrowPos);
  arrow.lookAt(arrowPos.x + arrowDir.x, arrowPos.y, arrowPos.z + arrowDir.z);
  glow.position.copy(arrowPos);

  updateTrailRibbon();

  const lineTarget = score >= 160 ? 0.80 : score >= 80 ? 0.64 : score >= 40 ? 0.48 : score >= 20 ? 0.34 : 0.16;
  if (lineTarget !== lineOpacity) {
    lineOpacity = lineTarget;
    speedLines.style.opacity = String(lineTarget);
  }

  let missed = false;
  const limit = mode === 'endless' ? Infinity : COUNT;
  while (nextIndex < limit) {
    const slot = nextIndex % COUNT;
    const s = squishies[slot];
    if (s.z > prevZ + 0.4) { nextIndex++; continue; }
    if (s.z < arrowPos.z - 0.5) break;
    if (segmentHits(prevX, prevZ, arrowPos.x, arrowPos.z, s)) {
      pierce(slot);
      nextIndex++;
    } else if (arrowPos.z < s.z - s.r) {
      missed = true;
      break;
    } else break;
  }
  if (mode === 'standard' && nextIndex >= COUNT && score >= COUNT) {
    triggerMilestone(200);
    phase = 'celebrate';
    outroTimer = 1.6;
    return;
  }
  if (missed || Math.abs(arrowPos.x) > 1.85 || (mode === 'standard' && arrowPos.z < START_Z - COUNT * SPACING - 2)) {
    phase = 'outro';
    outroTimer = 0.52;
    hint.style.display = 'none';
  }
}

function updateCamera(dt) {
  const flying = phase === 'fly' || phase === 'outro' || phase === 'end' || phase === 'celebrate';
  const aimCam = getAimCamPos();
  if (flying) {
    const tx = arrowPos.x * 0.45 + (isPortrait ? 0.26 : 0.48);
    const ty = (isPortrait ? 2.18 : 1.92) + zoomPulse * 0.14;
    const tz = arrowPos.z + (isPortrait ? 4.85 : 4.25);
    camera.position.x += (tx - camera.position.x) * Math.min(1, dt * 8);
    camera.position.y += (ty - camera.position.y) * Math.min(1, dt * 8);
    camera.position.z += (tz - camera.position.z) * Math.min(1, dt * 10);
    const fovBoost = score >= 160 ? 10.5 : score >= 80 ? 7.5 : score >= 40 ? 5 : score >= 20 ? 3 : 1.5;
    const targetFov = (isPortrait ? 52 : 45) + fovBoost;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5.5);
      camera.updateProjectionMatrix();
    }
  } else {
    camera.position.x += (aimCam.x - camera.position.x) * (1 - Math.exp(-4.8 * dt));
    camera.position.y += (aimCam.y - camera.position.y) * (1 - Math.exp(-4.8 * dt));
    camera.position.z += (aimCam.z - camera.position.z) * (1 - Math.exp(-4.8 * dt));
    const baseFov = isPortrait ? 52 : 45;
    if (Math.abs(camera.fov - baseFov) > 0.05) {
      camera.fov += (baseFov - camera.fov) * Math.min(1, dt * 5);
      camera.updateProjectionMatrix();
    }
  }
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake * 0.095;
    camera.position.y += (Math.random() - 0.5) * shake * 0.065;
    shake = Math.max(0, shake - dt * 2.6);
  }
  const lookZ = flying ? arrowPos.z - 2.65 : -3.2;
  camera.lookAt(flying ? arrowPos.x * 0.35 : 0.0, flying ? 0.20 : 0.32, lookZ);
  zoomPulse = Math.max(0, zoomPulse - dt * 0.85);
  key.position.set(camera.position.x - 3.8, 6.8, camera.position.z + 2.4);
  key.target.position.set(camera.position.x, 0.2, camera.position.z - 5);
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
    dt *= 0.44;
    slowMo -= raw;
  }
  if (phase === 'aim') {
    aimT += raw;
    // 更带感的摆动节奏与幅度（随等待微加速）
    const omega = 2.75 + Math.min(1.05, aimT * 0.07);
    bowAngle = Math.sin(aimT * omega) * 0.34;
    placeAimArrow(bowAngle);
  } else if (phase === 'fly') {
    updateFlight(dt);
  } else if (phase === 'outro' || phase === 'celebrate') {
    arrowPos.addScaledVector(arrowDir, arrowSpeed * dt * (phase === 'outro' ? 0.72 : 0.30));
    arrow.position.copy(arrowPos);
    updateTrailRibbon();
    outroTimer -= raw;
    if (outroTimer <= 0) finishRun();
  }

  const t = now / 1000;
  const isFlying = phase === 'fly';
  // 无尽模式无缝传送带：镜头后方的捏捏循环搬运到前方！
  if (mode === 'endless' && isFlying) {
    const trackCenterZ = camera.position.z - 68;
    ground.position.z = trackCenterZ;
    lane.position.z = trackCenterZ;
    for (const r of rails) r.position.z = trackCenterZ;
    lane.material.map.offset.y = -(trackCenterZ * (lane.material.map.repeat.y / (TRACK_LEN - 20)));
    const bPos = bokehGeo.attributes.position;
    let bDirty = false;
    for (let i = 0; i < bokehN; i++) {
      if (bPos.getZ(i) > camera.position.z + 6) {
        bPos.setZ(i, camera.position.z - 45 - Math.random() * 140);
        bDirty = true;
      }
    }
    if (bDirty) bPos.needsUpdate = true;

    for (let i = 0; i < COUNT; i++) {
      const s = squishies[i];
      if (s.z > camera.position.z + 7) {
        const newIdx = headIdx++;
        s.idx = newIdx;
        s.z = START_Z - newIdx * SPACING;
        s.x = laneOffsetForIndex(newIdx);
        s.pierced = false;
        s.pop = 0;
        writeSquish(s, t, arrowPos.z, isFlying);
      }
    }
  }
  for (let i = 0; i < COUNT; i++) {
    const s = squishies[i];
    if (s.pierced && s.pop < 1) s.pop = Math.min(1, s.pop + dt * 5.0);
    const dist = camera.position.z - s.z;
    if ((dist > -3 && dist < 34) || (s.pierced && s.pop < 1)) {
      writeSquish(s, t, arrowPos.z, isFlying);
    }
  }
  updateCamera(raw);
  refreshFrustum();
  packTargets();
  updateHitFx(dt);

  if (ringLife > 0) {
    ringLife -= dt;
    ring.scale.setScalar(1 + (1.2 - ringLife) * 7.8);
    ring.material.opacity = Math.max(0, ringLife);
    if (!winter && currentStageKey >= 80) ring.material.color.setHSL((now / 320) % 1, 0.92, 0.65);
  } else { ring.material.opacity = 0; }
  if (ring2Life > 0) {
    ring2Life -= dt;
    ring2.scale.setScalar(0.6 + (1.0 - ring2Life) * 6.5);
    ring2.material.opacity = Math.max(0, ring2Life);
  } else { ring2.material.opacity = 0; }

  if (bannerTimer > 0) {
    bannerTimer -= raw;
    if (bannerTimer <= 0) bannerAnimation.cancel();
  }
  if (flashTimer > 0) {
    flashTimer -= raw;
    if (flashTimer <= 0) flash.style.opacity = '0';
  }
  bloom.strength += (baseBloom - bloom.strength) * Math.min(1, raw * 1.45);
  if (winter) {
    driftSnow(t);
    if (currentStageKey >= 80) railMat.emissive.setHSL((now * 0.0002) % 1, 0.32, 0.82);
  } else if (currentStageKey >= 80) {
    railMat.emissive.setHSL((now * 0.0014) % 1, 0.95, 0.62);
  }

  ring.visible = ring.material.opacity > 0;
  ring2.visible = ring2.material.opacity > 0;
  trailMesh.visible = trailMat.opacity > 0;
  composer.render();
  requestAnimationFrame(frame);
}

// 交互：瞄准时点屏幕发射；飞行中按住左右拖动控箭！
function onPointerDown(e) {
  if (e.target.closest && e.target.closest('#back, #muteBtn, #end, button, a')) return;
  hasUserGesture = true;
  hitContext();
  loadHitSounds();
  if (phase === 'aim') {
    fire(false);
    steering = true;
    steerLastX = e.clientX;
  } else if (phase === 'fly') {
    steering = true;
    steerLastX = e.clientX;
  }
}
function onPointerMove(e) {
  if (!steering || phase !== 'fly' || perfect) return;
  const dx = e.clientX - steerLastX;
  steerLastX = e.clientX;
  if (Math.abs(dx) < 0.5) return;
  if (!manualSteerActive) {
    manualSteerActive = true;
    targetArrowX = arrowPos.x;
  }
  targetArrowX = Math.max(-1.05, Math.min(1.05, targetArrowX + dx * steerSensitivity));
}
function onPointerUp() { steering = false; }

canvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);
document.getElementById('retry').onclick = () => {
  hasUserGesture = true;
  resetRun();
};
switchModeBtn.onclick = () => {
  hasUserGesture = true;
  setMode(mode === 'endless' ? 'standard' : 'endless');
};
modeSwitchEl.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    hasUserGesture = true;
    setMode(btn.dataset.mode);
  });
});
window.addEventListener('keydown', (e) => {
  if (phase === 'aim' && e.target instanceof Element && themeSwitch.contains(e.target)) return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysHeld.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keysHeld.right = true;
  if (e.code === 'Space' || e.code === 'Enter') {
    hasUserGesture = true;
    if (phase === 'aim') { e.preventDefault(); fire(false); }
    else if (phase === 'end') { e.preventDefault(); resetRun(); }
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysHeld.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keysHeld.right = false;
});

// 用与主场景相同的 HDR 目标预编译，包括首击前不可见的爆浆与粒子。
renderer.setRenderTarget(composer.readBuffer);
renderer.compile(scene, camera);
renderer.setRenderTarget(null);
if (loadEl) loadEl.remove();

window.__archery = {
  get mode() { return mode; },
  get theme() { return winter ? 'christmas' : 'candy'; },
  setMode(m) { setMode(m); },
  get score() { return score; },
  get phase() { return phase; },
  get milestones() { return hitMilestones.slice(); },
  get stageKey() { return currentStageKey; },
  get count() { return mode === 'endless' ? Infinity : COUNT; },
  get bowAngle() { return bowAngle; },
  get sweetSpot() { return sweetSpot; },
  get muted() { return muted; },
  get fps() { return fps; },
  get spacing() { return SPACING; },
  get arrowX() { return arrowPos.x; },
  get nextTargetX() { return squishies[nextIndex % COUNT]?.x ?? 0; },
  perfectShot() { hasUserGesture = true; fire(true); },
  setTimeScale(v) { timeScale = v; },
  styleCount: library.length,
};
window.__archeryDebug = () => {
  return {
    cam: camera.position.toArray(),
    stageKey: currentStageKey,
    visibleHi: hiMesh.count, visibleLo: loMesh.count, visibleBurst: burstMesh.count,
    arrow: arrow.position.toArray(),
    bloomStrength: bloom.strength,
  };
};
window.__archeryReady = true;
requestAnimationFrame(frame);
