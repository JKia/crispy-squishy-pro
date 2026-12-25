import * as THREE from 'three';

const sm01 = x => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

// ───────────────────────── 托盘材质（视觉 + 物理弹跳 + 碰撞声学） ─────────────────────────
export const TRAY_PRESETS = {
  ceramic: {
    id: 'ceramic',
    label: '陶瓷盘',
    restitution: 0.44,
    friction: 0.78,
    roughness: 0.24,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    metalness: 0.02,
    color: 0xfef8ff,
  },
  wood: {
    id: 'wood',
    label: '胡桃木',
    restitution: 0.34,
    friction: 0.72,
    roughness: 0.58,
    clearcoat: 0.22,
    clearcoatRoughness: 0.45,
    metalness: 0.0,
    color: 0xffffff,
  },
  silicone: {
    id: 'silicone',
    label: '硅胶垫',
    restitution: 0.16,
    friction: 0.52,
    roughness: 0.74,
    clearcoat: 0.04,
    clearcoatRoughness: 0.7,
    metalness: 0.0,
    color: 0xffffff,
  },
};

const _trayTexCache = {};

export function getTrayTextures(kind) {
  if (_trayTexCache[kind]) return _trayTexCache[kind];
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');

  const bcv = document.createElement('canvas');
  bcv.width = bcv.height = S;
  const bg = bcv.getContext('2d');

  let seed = kind === 'wood' ? 19 : kind === 'silicone' ? 37 : 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  if (kind === 'ceramic') {
    const gr = g.createRadialGradient(S * 0.5, S * 0.5, S * 0.05, S * 0.5, S * 0.5, S * 0.5);
    gr.addColorStop(0, '#fffcff');
    gr.addColorStop(0.74, '#f8f0f9');
    gr.addColorStop(0.88, '#efe3f3');
    gr.addColorStop(0.95, '#fbf4fc');
    gr.addColorStop(1, '#e6d6ec');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);

    // 窑变细微釉点
    for (let i = 0; i < 650; i++) {
      g.fillStyle = rnd() < 0.65 ? 'rgba(180,150,190,0.06)' : 'rgba(255,255,255,0.22)';
      g.beginPath();
      g.arc(rnd() * S, rnd() * S, 0.7 + rnd() * 1.4, 0, Math.PI * 2);
      g.fill();
    }
    // 淡淡的拉坯同心圆与描金细边
    g.strokeStyle = 'rgba(218,195,160,0.38)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(S * 0.5, S * 0.5, S * 0.455, 0, Math.PI * 2);
    g.stroke();

    bg.fillStyle = '#808080';
    bg.fillRect(0, 0, S, S);
    for (let r = 20; r < S * 0.48; r += 7) {
      bg.strokeStyle = r % 14 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
      bg.lineWidth = 2;
      bg.beginPath();
      bg.arc(S * 0.5, S * 0.5, r, 0, Math.PI * 2);
      bg.stroke();
    }
  } else if (kind === 'wood') {
    g.fillStyle = '#8d5d3b';
    g.fillRect(0, 0, S, S);
    bg.fillStyle = '#808080';
    bg.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y++) {
      const wave = Math.sin(y * 0.045) * 14 + Math.sin(y * 0.013) * 26;
      const v = Math.sin((y + wave) * 0.16) * 0.5 + 0.5;
      const r = Math.round(112 + v * 46 + (rnd() - 0.5) * 8);
      const grn = Math.round(72 + v * 32 + (rnd() - 0.5) * 6);
      const b = Math.round(45 + v * 22 + (rnd() - 0.5) * 5);
      g.fillStyle = `rgb(${r},${grn},${b})`;
      g.fillRect(0, y, S, 1.5);

      const bv = Math.round(115 + v * 32);
      bg.fillStyle = `rgb(${bv},${bv},${bv})`;
      bg.fillRect(0, y, S, 1.5);
    }
    // 细木纤维
    for (let i = 0; i < 900; i++) {
      const x = rnd() * S, y = rnd() * S, len = 18 + rnd() * 65;
      g.strokeStyle = rnd() < 0.5 ? 'rgba(65,36,18,0.16)' : 'rgba(205,155,105,0.12)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + len, y + (rnd() - 0.5) * 3);
      g.stroke();
    }
    // 边缘微暗倒角
    const vg = g.createRadialGradient(S * 0.5, S * 0.5, S * 0.36, S * 0.5, S * 0.5, S * 0.5);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(42,22,10,0.28)');
    g.fillStyle = vg;
    g.fillRect(0, 0, S, S);
  } else {
    // 奶油硅胶防滑垫：柔和粉紫 + 细腻磨砂与防滑微凸点
    const gr = g.createRadialGradient(S * 0.5, S * 0.5, S * 0.04, S * 0.5, S * 0.5, S * 0.5);
    gr.addColorStop(0, '#f4e6f7');
    gr.addColorStop(0.85, '#ead8f2');
    gr.addColorStop(1, '#dfd0ea');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);

    bg.fillStyle = '#787878';
    bg.fillRect(0, 0, S, S);
    const step = 16;
    for (let y = step / 2; y < S; y += step) {
      for (let x = step / 2; x < S; x += step) {
        const dx = x - S * 0.5, dy = y - S * 0.5;
        if (dx * dx + dy * dy > (S * 0.44) ** 2) continue;
        g.fillStyle = 'rgba(255,255,255,0.34)';
        g.beginPath();
        g.arc(x, y, 2.2, 0, Math.PI * 2);
        g.fill();
        bg.fillStyle = '#b4b4b4';
        bg.beginPath();
        bg.arc(x, y, 2.6, 0, Math.PI * 2);
        bg.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(bcv);
  bumpMap.anisotropy = 4;

  _trayTexCache[kind] = { map, bumpMap, preset: TRAY_PRESETS[kind] };
  return _trayTexCache[kind];
}

// ───────────────────────── 新增 3 款爆款脆皮造型与贴图 ─────────────────────────

// 1) 流心烤红薯：微微弯曲的长椭球 + 烤焦微皱表皮
export function sweetPotatoShape(x, y, z) {
  const taper = 1 - 0.12 * x * x;
  const X = x * 1.48;
  let Y = y * 0.74 * taper + 0.14 * (x * x - 0.35);
  const Z = z * 0.78 * taper;
  const wrinkle = 1 + 0.025 * Math.sin(x * 16 + z * 9) * Math.cos(y * 12);
  const t = Y + 0.46;
  Y = -0.46 + 0.625 * t + 0.375 * Math.sqrt(t * t + 0.015);
  return [X * wrinkle, Y, Z * wrinkle];
}

export function sweetPotatoShellGrad(x, y, z) {
  // 红薯脆蜡皮：紫红焦糖色渐变
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  const top = sm01((y - 0.15) / 0.75);
  const end = sm01(Math.abs(x) / 1.4);
  const n = 0.05 * Math.sin(x * 11 + z * 9) * Math.cos(y * 10);
  const r = 0.56 - 0.14 * top - 0.1 * end + n;
  const g = 0.23 - 0.07 * top - 0.04 * end + n * 0.5;
  const b = 0.28 - 0.06 * top + 0.02 * end + n * 0.4;
  return lin([r, g, b]);
}

export function makeSweetPotatoTex(bakeTex) {
  return bakeTex(256, 73, (dx, dy, dz) => {
    const core = 0.5 + 0.5 * Math.sin(dx * 10 + dy * 7) * Math.cos(dz * 9 + dx * 5);
    // 金黄蜜薯肉
    return [248 - 10 * core, 184 - 18 * core, 52 - 14 * core];
  });
}

// 2) 酥皮菠萝包：蓬松圆包 + 经典菱格菠萝酥纹
export function pineappleBunShape(x, y, z) {
  let r = 1.0;
  if (y > -0.1) {
    // 顶部经典菱格鼓纹
    const u = (x + z) * 5.2;
    const v = (x - z) * 5.2;
    const grid = Math.abs(Math.sin(u)) * Math.abs(Math.sin(v));
    const cap = sm01((y + 0.05) / 0.45);
    r += 0.055 * cap * Math.pow(grid, 0.55);
  }
  const X = x * 1.14 * r;
  let Y = y * 0.84 * r;
  const Z = z * 1.14 * r;
  const t = Y + 0.48;
  Y = -0.48 + 0.625 * t + 0.375 * Math.sqrt(t * t + 0.016);
  return [X, Y, Z];
}

export function pineappleShellGrad(x, y, z) {
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  const u = (x + z) * 5.2, v = (x - z) * 5.2;
  const groove = 1 - sm01(Math.min(Math.abs(Math.sin(u)), Math.abs(Math.sin(v))) * 4.0);
  const top = sm01((y - 0.2) / 0.7);
  // 金黄酥皮 + 浅色菱格缝
  const r = 0.96 - 0.06 * top + 0.04 * groove;
  const g = 0.72 - 0.14 * top + 0.16 * groove;
  const b = 0.32 - 0.10 * top + 0.22 * groove;
  return lin([r, g, b]);
}

export function makePineappleTex(bakeTex) {
  return bakeTex(256, 79, (dx, dy, dz) => {
    const k = 0.5 + 0.5 * Math.sin(dx * 12 + dz * 8) * Math.sin(dy * 10);
    // 奶黄软面包芯
    return [255 - 6 * k, 232 - 12 * k, 168 - 16 * k];
  });
}

// 3) 爆浆白桃：带桃沟与微尖桃顶的可爱水蜜桃
export function peachShape(x, y, z) {
  // 桃顶微尖
  const tip = y > 0.25 ? 0.18 * Math.pow((y - 0.25) / 0.75, 1.6) : 0;
  // 正面桃沟（沿 z > 0, x ≈ 0 的柔和凹槽）
  const cleft = z > 0 ? 0.11 * Math.exp(-(x * x) / 0.045) * sm01(z * 2.2) * (1 - Math.abs(y) * 0.5) : 0;
  const r = 1.0 + tip - cleft;
  const X = x * 1.08 * r;
  let Y = y * 0.96 * r;
  const Z = z * 1.02 * r;
  const t = Y + 0.54;
  Y = -0.54 + 0.625 * t + 0.375 * Math.sqrt(t * t + 0.015);
  return [X, Y, Z];
}

export function peachShellGrad(x, y, z) {
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  // 底部奶白 → 顶部娇嫩蜜桃粉
  const blush = sm01((y - 0.25) / 0.85) * 0.85 + sm01((z + 0.2) / 1.2) * 0.15;
  const r = 1.0;
  const g = 0.94 - 0.38 * blush;
  const b = 0.90 - 0.32 * blush;
  return lin([r, g, b]);
}

export function makePeachTex(bakeTex) {
  return bakeTex(256, 83, (dx, dy, dz) => {
    const blush = sm01((dy + 0.2) / 1.0);
    const v = 0.5 + 0.5 * Math.sin(dx * 9 + dz * 9);
    return [255, 224 - 46 * blush - 8 * v, 214 - 42 * blush - 8 * v];
  });
}

// ───────────────────────── 新增 6 款甜点脆皮造型与贴图 ─────────────────────────
const flattenBase = (Y, floor, soft = 0.015) => {
  const t = Y + floor;
  return -floor + 0.625 * t + 0.375 * Math.sqrt(t * t + soft);
};

// 4) 糖葫芦：圆鼓鼓的山楂球，顶上一小截果蒂，外裹亮晶晶的糖壳
export function tanghuluShape(x, y, z) {
  const stem = y > 0.7 ? 0.09 * sm01((y - 0.7) / 0.3) : 0;
  const R = 1.0 + stem;
  const X = x * 0.98 * R;
  let Y = y * 1.0 * R;
  const Z = z * 0.98 * R;
  Y = flattenBase(Y, 0.52);
  return [X, Y, Z];
}

export function tanghuluShellGrad(x, y, z) {
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  const drip = sm01((0.42 - y) / 0.55);
  const shine = 0.06 * Math.sin(x * 8 + z * 6) * Math.cos(y * 7);
  const r = 0.92 - 0.1 * drip + shine;
  const g = 0.16 - 0.06 * drip + shine * 0.4;
  const b = 0.12 - 0.04 * drip + shine * 0.3;
  return lin([r, g, b]);
}

export function makeTanghuluTex(bakeTex) {
  return bakeTex(256, 89, (dx, dy, dz) => {
    const core = 0.5 + 0.5 * Math.sin(dx * 11 + dy * 8) * Math.cos(dz * 9);
    return [214 - 18 * core, 42 - 10 * core, 48 - 8 * core];
  });
}

// 5) 草莓大福：圆润压扁的白团子，隐约透出里面的草莓
export function daifukuShape(x, y, z) {
  const X = x * 1.06;
  let Y = y * 0.94;
  const Z = z * 1.06;
  Y = flattenBase(Y, 0.52, 0.016);
  return [X, Y, Z];
}

export function daifukuShellGrad(x, y, z) {
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  const blush = sm01((y - 0.35) / 0.9) * 0.22 + sm01((z + 0.15) / 1.1) * 0.08;
  const dust = 0.03 * Math.sin(x * 13 + z * 11);
  return lin([0.98 - 0.04 * blush + dust, 0.96 - 0.18 * blush + dust, 0.94 - 0.16 * blush + dust]);
}

export function makeDaifukuTex(bakeTex) {
  return bakeTex(256, 97, (dx, dy, dz) => {
    const berry = sm01((0.55 - Math.hypot(dx, dy * 0.7, dz)) / 0.55);
    const v = 0.5 + 0.5 * Math.sin(dx * 10 + dz * 8);
    return [255 - 8 * v, 236 - 70 * berry - 10 * v, 232 - 78 * berry - 8 * v];
  });
}

// 6) 芒果糯米糍：略长的糯米团，椰蓉白壳里裹着芒果
export function mangoMochiShape(x, y, z) {
  const X = x * 1.34;
  let Y = y * 0.72;
  const Z = z * 0.9;
  const dust = 1 + 0.028 * Math.sin(x * 18 + z * 14) * Math.cos(y * 16);
  Y = flattenBase(Y, 0.44, 0.016);
  return [X * dust, Y, Z * dust];
}

export function mangoMochiShellGrad(x, y, z) {
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  const flake = 0.055 * Math.sin(x * 21 + z * 17) * Math.cos(y * 15);
  const warm = sm01((y - 0.2) / 0.9) * 0.1;
  return lin([1.0 + flake, 0.93 - 0.08 * warm + flake, 0.72 - 0.12 * warm + flake * 0.5]);
}

export function makeMangoMochiTex(bakeTex) {
  return bakeTex(256, 101, (dx, dy, dz) => {
    const mango = sm01((0.62 - Math.hypot(dx * 0.85, dy, dz)) / 0.5);
    const v = 0.5 + 0.5 * Math.sin(dx * 9 + dy * 7);
    return [255 - 4 * v, 248 - 52 * mango - 8 * v, 230 - 150 * mango - 10 * v];
  });
}

// 7) 抹茶麻薯：扁圆麻薯，表面微微起伏，抹茶绿外壳
export function matchaShape(x, y, z) {
  const n = 1 + 0.022 * Math.sin(x * 9 + z * 7) * Math.cos(y * 8);
  const X = x * 1.16 * n;
  let Y = y * 0.7 * n;
  const Z = z * 1.16 * n;
  Y = flattenBase(Y, 0.44, 0.016);
  return [X, Y, Z];
}

export function matchaShellGrad(x, y, z) {
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  const powder = 0.05 * Math.sin(x * 14 + z * 12) * Math.cos(y * 11);
  const top = sm01((y - 0.25) / 0.8);
  return lin([0.42 - 0.06 * top + powder, 0.62 - 0.08 * top + powder, 0.32 - 0.04 * top + powder * 0.5]);
}

export function makeMatchaTex(bakeTex) {
  return bakeTex(256, 103, (dx, dy, dz) => {
    const bean = sm01((0.5 - Math.hypot(dx, dy * 0.8, dz)) / 0.5);
    const v = 0.5 + 0.5 * Math.sin(dx * 8 + dz * 9);
    return [168 - 70 * bean - 8 * v, 196 - 110 * bean - 10 * v, 92 - 48 * bean - 6 * v];
  });
}

// 8) 焦糖布丁：上窄下宽的经典布丁圆顶，顶上浇一层焦糖
export function puddingShape(x, y, z) {
  const flare = 1.12 - 0.22 * sm01((y + 0.15) / 1.05);
  const X = x * flare;
  let Y = y * 0.8;
  const Z = z * flare;
  Y = flattenBase(Y, 0.5, 0.016);
  return [X, Y, Z];
}

export function puddingShellGrad(x, y, z) {
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  const caramel = sm01((y - 0.55) / 0.55);
  const drip = caramel * (0.12 + 0.1 * Math.max(0, Math.sin(Math.atan2(x, z) * 5)));
  const r = 0.98 - 0.42 * caramel - 0.08 * drip;
  const g = 0.9 - 0.52 * caramel - 0.1 * drip;
  const b = 0.72 - 0.5 * caramel - 0.08 * drip;
  return lin([r, g, b]);
}

export function makePuddingTex(bakeTex) {
  return bakeTex(256, 107, (dx, dy, dz) => {
    const v = 0.5 + 0.5 * Math.sin(dx * 8 + dy * 6) * Math.cos(dz * 7);
    return [255 - 6 * v, 232 - 14 * v, 168 - 18 * v];
  });
}

// 9) 奥利奥冰淇淋：圆球冰淇淋，外壳是深色饼干碎，和长条脆皮冰激凌区分开
export function oreoShape(x, y, z) {
  const n = Math.sin(x * 11 + 0.4) * Math.sin(y * 9) * Math.sin(z * 10 + 1.2)
    + 0.45 * Math.sin(x * 17) * Math.sin(y * 15 + 1) * Math.sin(z * 16);
  const R = 1.02 * (1 + 0.05 * sm01(n * 1.6 + 0.22));
  const X = x * R;
  let Y = y * 0.96 * R;
  const Z = z * R;
  Y = flattenBase(Y, 0.54);
  return [X, Y, Z];
}

export function oreoShellGrad(x, y, z) {
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  const crumb = 0.5 + 0.5 * Math.sin(x * 19 + z * 15) * Math.cos(y * 17 + x * 6);
  const cream = crumb > 0.82 ? 0.55 : 0;
  const base = 0.14 + 0.06 * crumb;
  return lin([base + 0.72 * cream, base + 0.7 * cream, base + 0.66 * cream]);
}

export function makeOreoTex(bakeTex) {
  return bakeTex(256, 109, (dx, dy, dz) => {
    const crumb = 0.5 + 0.5 * Math.sin(dx * 16 + dz * 13) * Math.sin(dy * 14);
    if (crumb > 0.78) return [42, 32, 30];
    const v = 0.5 + 0.5 * Math.sin(dx * 9 + dy * 7);
    return [246 - 8 * v, 242 - 8 * v, 236 - 10 * v];
  });
}

// 10) 苹果捏捏：整颗苹果，肩宽底收，顶上果窝、底下萼洼
export function redAppleShape(x, y, z) {
  const hl = Math.hypot(x, z) || 1e-4;
  const az = Math.atan2(x, z);
  const lat = Math.max(-1, Math.min(1, y));
  const t = (lat + 1) / 2;                         // 0 底部 → 1 顶部
  // 苹果侧面：底部收、肩部最宽、顶部再收进果窝
  let R = 0.46 + 0.66 * Math.sin(Math.PI * Math.pow(t, 1.05));
  R *= 1 + 0.03 * Math.cos(5 * az + 0.3);
  const well = sm01((lat - 0.28) / 0.72) * Math.exp(-(x * x + z * z) / 0.07);
  R *= 1 - 0.22 * well;
  const calyx = sm01((-lat - 0.48) / 0.52) * Math.exp(-(x * x + z * z) / 0.045);
  const sepal = calyx * Math.pow(Math.max(0, Math.cos(5 * az)), 2.4);
  R *= 1 - 0.08 * calyx + 0.05 * sepal;
  let Y = lat * 1.2 - 0.28 * well + 0.08 * calyx - 0.025 * sepal;
  Y = flattenBase(Y, 0.62, 0.014);
  return [(x / hl) * R, Y, (z / hl) * R];
}

export function redAppleShellGrad(x, y, z) {
  const lin = c => c.map(v => Math.pow(Math.max(0.01, Math.min(1, v)), 2.2));
  const az = Math.atan2(x, z);
  const stripe = 0.5 + 0.5 * Math.sin(az * 16 + y * 2.4);
  const fine = 0.5 + 0.5 * Math.sin(az * 37 - y * 5.5);
  const shade = sm01((0.15 - z) / 1.1);
  const blush = sm01((y - 0.15) / 0.9);
  const bottom = sm01((0.55 - y) / 0.7);
  // 深红 → 红，底部和背光面带黄绿斑
  let r = 0.78 - 0.1 * blush + 0.08 * stripe + 0.18 * bottom;
  let g = 0.1 + 0.06 * stripe + 0.28 * bottom * (0.45 + 0.55 * shade) + 0.04 * fine;
  let b = 0.08 + 0.03 * stripe + 0.06 * bottom;
  const speck = Math.sin(x * 53.1 + z * 29.7) * Math.sin(y * 47.3 + x * 17.9);
  if (speck > 0.9) { r = Math.min(1, r + 0.22); g = Math.min(1, g + 0.18); b = Math.min(1, b + 0.1); }
  const well = sm01((y - 0.95) / 0.35) * Math.exp(-(x * x + z * z) / 0.08);
  r -= 0.18 * well; g -= 0.04 * well;
  return lin([r, g, b]);
}

export function makeRedAppleTex(bakeTex) {
  return bakeTex(512, 151, (dx, dy, dz) => {
    const v = 0.5 + 0.5 * Math.sin(dx * 11 + dy * 8) * Math.cos(dz * 9);
    const r = Math.hypot(dx, dz);
    const core = sm01((0.26 - r) / 0.26) * sm01((0.42 - Math.abs(dy)) / 0.42);
    // 乳白果肉，中心只留很淡的果核暗示，避免透过果皮看见深色籽
    return [250 - 8 * v - 10 * core, 242 - 10 * v - 16 * core, 214 - 12 * v - 28 * core];
  });
}

// 11) 键盘捏捏：圆角小键盘机身，键帽另外做成可按下的小块
export function keyboardShape(x, y, z) {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  const m = Math.max(ax, ay, az) || 1;
  let X = x / m, Y = y / m, Z = z / m;
  const round = 0.16;
  X = X * (1 - round) + x * round;
  Y = Y * (1 - round) + y * round;
  Z = Z * (1 - round) + z * round;
  X *= 1.48;
  Z *= 1.08;
  Y *= 0.46;
  // 顶面压平，做成可以摆键帽的键盘面板
  if (Y > 0.18) Y = 0.18 + (Y - 0.18) * 0.22;
  Y = flattenBase(Y, 0.34, 0.01);
  return [X, Y, Z];
}

export function makeKeyboardTex(bakeTex) {
  return bakeTex(256, 181, (dx, dy, dz) => {
    const v = 0.5 + 0.5 * Math.sin(dx * 8 + dz * 6);
    if (dy > 0.28) return [232 - 5 * v, 220 - 5 * v, 236 - 4 * v];
    return [246 - 4 * v, 234 - 4 * v, 242 - 3 * v];
  });
}

// ───────────────────────── DIY 工坊自定义配方工厂 ─────────────────────────
export const DIY_DEFAULTS = {
  shape: 'crisp',        // crisp | sweetpotato | pineapple | peach | tanghulu | daifuku | mangomochi | matcha | pudding | oreo | redapple | keyboard | egg | donut
  coreColor: '#ff96b2',  // 内芯主色
  marbleColor: '#fff0c8',// 混色副色（选大理石时生效）
  coreStyle: 'marble',   // solid | marble | burst
  juiceColor: '#ff9d24', // 爆浆流心色
  waxColor: '#fffaf5',   // 蜡壳色
  waxLayers: 2,          // 1 薄脆 | 2 标准 | 3 厚壳
  waxClear: 0.35,        // 0 不透明 ~ 0.85 晶透冰壳
  topping: 'sprinkles',  // none | sprinkles | nuts | gold
};

export function makeCustomClayTex(coreHex, marbleHex, isMarble) {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = coreHex;
  g.fillRect(0, 0, S, S);

  let seed = 41;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  if (isMarble) {
    // 柔和奶油大理石条纹
    for (let i = 0; i < 16; i++) {
      g.strokeStyle = marbleHex;
      g.globalAlpha = 0.42 + rnd() * 0.35;
      g.lineWidth = 14 + rnd() * 28;
      g.lineCap = 'round';
      g.beginPath();
      const y0 = rnd() * S;
      g.moveTo(-20, y0);
      g.bezierCurveTo(S * 0.33, y0 + (rnd() - 0.5) * 180, S * 0.66, y0 + (rnd() - 0.5) * 180, S + 20, y0 + (rnd() - 0.5) * 120);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  for (let k = 0; k < 4200; k++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(60,30,50,0.05)';
    g.beginPath();
    g.arc(rnd() * S, rnd() * S, 1 + rnd() * 2.2, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
