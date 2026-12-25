import * as THREE from 'three';
import {
  sweetPotatoShape, sweetPotatoShellGrad,
  pineappleBunShape, pineappleShellGrad,
  peachShape, peachShellGrad,
  tanghuluShape, tanghuluShellGrad,
  daifukuShape, daifukuShellGrad,
  mangoMochiShape, mangoMochiShellGrad,
  matchaShape, matchaShellGrad,
  puddingShape, puddingShellGrad,
  oreoShape, oreoShellGrad,
  redAppleShape, redAppleShellGrad,
  keyboardShape,
} from './tray-and-toys.js';

const sm01 = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const lin = (r, g, b) => [Math.pow(r / 255, 2.2), Math.pow(g / 255, 2.2), Math.pow(b / 255, 2.2)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function flatten(Y, floor, soft = 0.015) {
  const t = Y + floor;
  return -floor + 0.625 * t + 0.375 * Math.sqrt(t * t + soft);
}

function crispShape(x, y, z) {
  x *= 1.08; y *= 0.88; z *= 1.02;
  return [x, flatten(y, 0.52), z];
}

const EARS = [[-0.66, 0.75, 0], [0.66, 0.75, 0]].map(e => {
  const l = Math.hypot(...e);
  return e.map(x => x / l);
});
function bearShape(x, y, z) {
  let r = 1;
  for (const e of EARS) {
    const ex = x - e[0], ey = y - e[1], ez = z - e[2];
    r += 0.5 * Math.max(0, 1 - Math.sqrt(ex * ex + ey * ey + ez * ez * 1.6) / 0.42);
  }
  x *= r * 1.07; y *= r * 0.84; z *= r * 0.98;
  return [x, flatten(y, 0.5), z];
}

const CAKE = {
  R: 1.08, H: 0.52, P: 5, cherryW: 0.36, dollopW: 0.21,
  dollops: Array.from({ length: 6 }, (_, k) => {
    const a = (k + 0.5) / 6 * Math.PI * 2, v = [0.7 * Math.sin(a), 0.52, 0.7 * Math.cos(a)], l = Math.hypot(...v);
    return v.map(x => x / l);
  }),
};
function cakeShape(x, y, z) {
  const rho = Math.hypot(x, z);
  let r = Math.pow(Math.pow(rho / CAKE.R, CAKE.P) + Math.pow(Math.abs(y) / CAKE.H, CAKE.P), -1 / CAKE.P);
  if (y > 0) {
    const a = Math.acos(Math.min(1, y));
    if (a < CAKE.cherryW) r += 0.3 * Math.sqrt(1 - (a / CAKE.cherryW) ** 2);
    for (const d of CAKE.dollops) {
      const b = Math.acos(Math.min(1, x * d[0] + y * d[1] + z * d[2]));
      if (b < CAKE.dollopW) r += 0.2 * Math.sqrt(1 - (b / CAKE.dollopW) ** 2);
    }
  }
  return [x * r, y * r, z * r];
}

function burgerShape(x, y, z) {
  const s = y, az = Math.atan2(x, z), P = 2.6;
  const h = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), P)), 1 / P);
  const hl = Math.hypot(x, z) || 1, b = (c, w) => Math.exp(-((s - c) / w) * ((s - c) / w));
  const lt = b(-0.02, 0.075);
  const m = 1 + 0.05 * b(-0.37, 0.11) + 0.05 * b(-0.18, 0.05) + (0.06 + 0.03 * Math.sin(az * 9)) * lt
    - 0.035 * b(-0.5, 0.05) - 0.03 * b(0.12, 0.05);
  const R = 1.12 * h * m;
  let Y = (s > 0 ? 0.8 : 0.82) * s + 0.03 * Math.sin(az * 9 + 1.3) * lt;
  return [x / hl * R, flatten(Y, 0.62, 0.012), z / hl * R];
}

const FRIES = [];
{
  const hb = [0.62, 0.78, 0.66, 0.8, 0.7, 0.58], hf = [0.4, 0.5, 0.36, 0.52, 0.44, 0.38];
  for (let i = 0; i < 6; i++) {
    FRIES.push([-0.625 + 0.25 * i, -0.19, hb[i]]);
    FRIES.push([-0.625 + 0.25 * i, 0.19, hf[i]]);
  }
}
function friesShape(x, y, z) {
  const s = y, hl = Math.hypot(x, z) || 1, K = 0.88;
  let cx = x / hl, cz = z / hl;
  const k = 1 / (Math.pow(Math.pow(Math.abs(cx), 4) + Math.pow(Math.abs(cz), 4), 0.25) || 1);
  cx *= k; cz *= k;
  if (s < -0.6) { const r = Math.sqrt((s + 1) / 0.4); return [cx * r * 0.62 * K, 0, cz * r * 0.36 * K, 0, 0]; }
  if (s < 0.3) { const t = (s + 0.6) / 0.9; return [cx * (0.62 + 0.2 * t) * K, t * K, cz * (0.36 + 0.06 * t) * K, 1, t]; }
  const r = Math.sqrt((1 - s) / 0.7), X = cx * r * 0.82, Z = cz * r * 0.42;
  let h = 0, m = 0;
  for (const f of FRIES) {
    const e = Math.min((0.105 - Math.abs(X - f[0])) / 0.035, (0.15 - Math.abs(Z - f[1])) / 0.035);
    if (e > 0) { const w = e >= 1 ? 1 : e * e * (3 - 2 * e); if (w * f[2] > h) h = w * f[2]; if (w > m) m = w; }
  }
  const ed = Math.min(1, (1 - r) / 0.1), edge = ed * ed * (3 - 2 * ed);
  return [X * K, (1 + (0.04 + h) * edge) * K, Z * K, 2, m];
}

const DONUT = { a: 0.42, Rc: 0.72, u0: 0.1, u1: 0.9, A: Math.PI * 1.5 + 0.6 };
function donutAlpha(u) { return -Math.PI / 2 + (u - DONUT.u0) / (DONUT.u1 - DONUT.u0) * DONUT.A; }
function donutShape(x, y, z) {
  const { a, Rc, u0, u1 } = DONUT, u = (y + 1) / 2, hl = Math.hypot(x, z) || 1, az = Math.atan2(x, z);
  let r, Y;
  if (u < u0) { r = Rc * Math.sqrt(u / u0); Y = 0; }
  else if (u < u1) { const al = donutAlpha(u); r = Rc + a * Math.cos(al); Y = a + a * Math.sin(al); }
  else { const al = donutAlpha(u1), t = (1 - u) / (1 - u1); r = (Rc + a * Math.cos(al)) * Math.sqrt(t); Y = 0.15 + (a + a * Math.sin(al) - 0.15) * t; }
  r *= 1 + 0.02 * Math.sin(az * 3 + 0.7);
  return [x / hl * r, Y * 0.92, z / hl * r];
}

function carrotRaw(x, y, z) {
  const u = (x + 1) / 2, hl = Math.hypot(y, z) || 1, cy = y / hl, cz = z / hl, ang = Math.atan2(y, z), K = 1.15;
  let X, r, part, t;
  if (u < 0.2) {
    t = u / 0.2; X = -1.72 + 0.57 * t; part = 1;
    r = (0.07 + 0.2 * Math.sin(Math.PI * Math.pow(t, 0.7) * 0.93)) * (1 + 0.22 * Math.cos(3 * ang) * Math.sin(Math.PI * t)) * Math.sqrt(Math.min(1, t / 0.08));
  } else {
    t = (u - 0.2) / 0.8; X = -1.15 + 2.3 * t; part = 0;
    const k = Math.min(1, t / 0.1);
    r = (0.114 * (1 - k) + 0.46 * (1 - 0.8 * t) * Math.sqrt(k * (2 - k))) * (1 + 0.015 * Math.sin(X * 14)) * Math.sqrt(Math.min(1, (1 - t) / 0.05));
  }
  return [X * K, (r * cy + r) * K, r * cz * K, part, X, ang];
}
let carrotOff = null;
function carrotShape(x, y, z) {
  if (!carrotOff) {
    let sx = 0, sz = 0, n = 0;
    for (let i = 0; i < 80; i++) {
      const yy = 1 - (i + 0.5) / 80 * 2, rr = Math.sqrt(Math.max(0, 1 - yy * yy)), a = i * 2.39996323;
      const q = carrotRaw(rr * Math.cos(a), yy, rr * Math.sin(a));
      sx += q[0]; sz += q[2]; n++;
    }
    carrotOff = [sx / n, sz / n];
  }
  const q = carrotRaw(x, y, z);
  q[0] -= carrotOff[0]; q[2] -= carrotOff[1];
  return q;
}

function ellRay(cz, cy, oy, A, B) {
  if (A <= 1e-6) return 0;
  const a = cz * cz / (A * A) + cy * cy / (B * B), b = 2 * oy * cy / (B * B), c = oy * oy / (B * B) - 1;
  return (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
}
function hotdogShape(x, y, z) {
  const X = 1.4 * x, hl = Math.hypot(y, z) || 1, cy = y / hl, cz = z / hl, ax = Math.abs(X);
  const fb = ax < 1.27 ? Math.pow(1 - Math.pow(ax / 1.27, 3), 1 / 3) : 0, fs = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 3)), 1 / 3);
  const lipA = (Math.acos(Math.max(-1, Math.min(1, cy))) - 0.8) / 0.3;
  const rb = ellRay(cz, cy, 0.35 * fb, 0.76 * fb, 0.62 * fb) * (1 + 0.5 * Math.exp(-lipA * lipA)), rs = ellRay(cz, cy, -0.27 * fs, 0.34 * fs, 0.34 * fs);
  const rho = Math.max(rb, rs), Y0 = 0.35 + rho * cy;
  return [X, flatten(Y0, 0.52, 0.01), rho * cz, rs >= rb ? 1 : 0, Y0, cy];
}

function breadShape(x, y, z) {
  const X = 1.2 * x, f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 4)), 0.25), hl = Math.hypot(y, z) || 1, cy = y / hl, cz = z / hl;
  const base = 1 / (Math.pow(Math.pow(Math.abs(cz), 4) + Math.pow(Math.abs(cy), 4), 0.25) || 1);
  const hump = 0.5 + 0.5 * Math.cos(X * Math.PI * 2 / 0.8), top = sm01(cy / 0.6), ov = Math.exp(-((cy - 0.45) / 0.25) * ((cy - 0.45) / 0.25));
  return [X, 0.58 * base * cy * f * (1 + (0.18 + 0.16 * hump) * top), 0.62 * base * cz * f * (1 + 0.14 * ov), cy, hump];
}

function iceShape(x, y, z) {
  const T = 0.34, w = 1 - Math.abs(y), hl = Math.hypot(x, z) || 1, cx = x / hl, cz = z / hl;
  const rho = 1 / (Math.pow(Math.pow(Math.abs(cx), 4) + Math.pow(Math.abs(cz) / 0.56, 4), 0.25) || 1), e = 0.22;
  let r, Y;
  if (w < 0.78) { r = (rho - e) * Math.sqrt(w / 0.78); Y = T; }
  else if (w < 0.9) { const th = (w - 0.78) / 0.12 * Math.PI / 2; r = rho - e + e * Math.sin(th); Y = T - e + e * Math.cos(th); }
  else { r = rho; Y = (T - e) * (1 - w) / 0.1; }
  return [cx * r, y < 0 ? -Y : Y, cz * r];
}

function eggShape(x, y, z) {
  const k = 1 - 0.17 * x;
  x *= 1.3; y *= 0.95 * k; z *= 0.95 * k;
  return [x, flatten(y, 0.5), z];
}
function mangoShape(x, y, z) {
  const k = 1 - 0.14 * x;
  const X = 1.28 * x, Z = 0.8 * k * z;
  let Y = 0.9 * k * y - 0.1 * x * x + 0.04;
  return [X, flatten(Y, 0.52), Z];
}
function mangoGrad(x, y, z) {
  const t = Math.min(1, Math.max(0, (x + 1.3) / 2.6)), n = 0.04 * Math.sin(x * 9 + z * 7) * Math.sin(y * 8 + x * 3);
  const green = [0.45, 0.68, 0.2], lime = [0.76, 0.82, 0.22], gold = [1.0, 0.8, 0.16], orange = [1.0, 0.6, 0.14], red = [0.93, 0.33, 0.22];
  let c = t < 0.3 ? mix(green, lime, sm01(t / 0.3)) : t < 0.6 ? mix(lime, gold, sm01((t - 0.3) / 0.3)) : mix(gold, orange, sm01((t - 0.6) / 0.4));
  c = mix(c, red, 0.6 * sm01((t - 0.35) / 0.3) * sm01((y - 0.45) / 0.5) * sm01((z + 0.25) / 0.6));
  return c.map(v => Math.pow(Math.min(1, Math.max(0, v + n)), 2.2));
}
function chocoShape(x, y, z) {
  const n = Math.sin(x * 7 + 1.3) * Math.sin(y * 7 + 0.4) * Math.sin(z * 7 + 2.1) + 0.5 * Math.sin(x * 13) * Math.sin(y * 11 + 1) * Math.sin(z * 12 + 2);
  const R = 0.92 * (1 + 0.075 * sm01(n * 1.7 + 0.25));
  return [x * R, flatten(y * R, 0.74), z * R];
}
function maltShape(x, y, z) {
  const k = 0.738 / (Math.pow(Math.pow(x, 6) + Math.pow(y, 6) + Math.pow(z, 6), 1 / 6) || 1);
  return [x * k, y * k, z * k];
}
function butterShape(x, y, z) {
  const k = 1 / (Math.pow(Math.pow(x, 6) + Math.pow(y, 6) + Math.pow(z, 6), 1 / 6) || 1);
  return [1.2 * x * k, 0.46 * y * k, 0.46 * z * k];
}
function beadShape(x, y, z) {
  return [x * 0.9, flatten(y * 0.9, 0.74), z * 0.9];
}
function fizzRho(cx, cz) {
  const R = 1.3, Z0 = 0.52, dc = -Z0 * cz, t1 = dc + Math.sqrt(dc * dc - Z0 * Z0 + R * R);
  const t2 = cz < -1e-4 ? Z0 / -cz : 1e3;
  return Math.pow(Math.pow(t1, -8) + Math.pow(t2, -8), -1 / 8);
}
function fizzShape(x, y, z) {
  const hl = Math.hypot(x, z) || 1, cx = x / hl, cz = z / hl, rho = fizzRho(cx, cz);
  const r = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), 2.4)), 1 / 2.4);
  return [cx * r * rho, 0.3 * Math.sign(y) * Math.pow(Math.abs(y), 0.8), cz * r * rho];
}
function soapShape(x, y, z) {
  const hl = Math.hypot(x, z) || 1;
  let cx = x / hl, cz = z / hl;
  const k = 1 / (Math.pow(Math.pow(Math.abs(cx), 3) + Math.pow(Math.abs(cz), 3), 1 / 3) || 1);
  cx *= k; cz *= k;
  const r = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), 2.4)), 1 / 2.4);
  return [cx * r * 1.36, 0.46 * y, cz * r * 1.02];
}

const STK = { n: 6, H: 0.17, R: 0.76 };
function stackLayer(k, az) {
  return [STK.R * (1 + 0.075 * Math.sin(2 * az + k * 1.7) + 0.045 * Math.sin(3 * az + k * 2.9 + 1) + 0.02 * Math.sin(5 * az + k)),
    0.07 * Math.sin(k * 2.3 + 0.4), 0.07 * Math.cos(k * 1.9 + 1), 0.028 * Math.sin(2 * az + k * 1.1) + 0.014 * Math.sin(3 * az + k * 2)];
}
function stackShape(x, y, z) {
  const { n, H } = STK, az = Math.atan2(x, z), hl = Math.hypot(x, z) || 1, cx = x / hl, cz = z / hl, E = 0.84;
  if (y > E || y < -E) {
    const top = y > 0, k = top ? n - 1 : 0, L = stackLayer(k, az), q = Math.sqrt((1 - Math.abs(y)) / (1 - E)), rad = L[0] * 0.6 * q;
    return [cx * rad + L[1], (top ? n * H + 0.012 * (1 - q * q) : -0.012 * (1 - q * q)) + L[3] * q, cz * rad + L[2], k, top ? 1 : -1];
  }
  const u = (y + E) / (2 * E) * n, k = Math.min(n - 1, Math.floor(u)), t = (u - k) * 2 - 1, L = stackLayer(k, az);
  const rad = L[0] * (0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - t * t)));
  return [cx * rad + L[1], (k + 0.5 + t * 0.5) * H + L[3], cz * rad + L[2], k, t];
}

const MELON = { a: 0.8, R: 1.5, phi: 0.62, T: 0.27, e: 0.12, seeds: [] };
for (const [d, as] of [[0.52, [-0.2, 0.2]], [0.82, [-0.36, 0, 0.36]], [1.1, [-0.44, -0.15, 0.15, 0.44]]]) {
  for (const th of as) MELON.seeds.push([d * Math.sin(th), MELON.a - d * Math.cos(th), Math.sin(th), -Math.cos(th)]);
}
function melonShape(x, y, z) {
  const { a, R, phi, T, e } = MELON, w = 1 - Math.abs(z), hl = Math.hypot(x, y) || 1, cx = x / hl, cy = y / hl;
  const nd = Math.abs(cx) * Math.cos(phi) + cy * Math.sin(phi), da = cy * a;
  const arc = da + Math.sqrt(da * da + R * R - a * a), side = nd > 1e-4 ? a * Math.sin(phi) / nd : 1e9;
  const rho = Math.pow(Math.pow(arc, -10) + Math.pow(side, -10), -0.1);
  let r, Z;
  if (w < 0.5) { r = (rho - e) * Math.sqrt(w / 0.5); Z = T; }
  else if (w < 0.62) { const th = (w - 0.5) / 0.12 * Math.PI / 2; r = rho - e + e * Math.sin(th); Z = T - e + e * Math.cos(th); }
  else { r = rho; Z = (T - e) * (1 - w) / 0.38; }
  const px = cx * r, py = cy * r;
  return [px, flatten(py, 0.55, 0.01), z < 0 ? -Z : Z, px, py, w < 0.56 ? 1 : 0];
}

const BERRY = [];
for (let i = 0; i < 90; i++) {
  const y = 1 - (i + 0.5) / 90 * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996323;
  BERRY.push(r * Math.cos(a), y, r * Math.sin(a));
}
function berryShape(x, y, z) {
  const az = Math.atan2(x, z), th = Math.acos(Math.max(-1, Math.min(1, y))), K = 0.8;
  const leaf = sm01((0.3 + 0.48 * Math.pow(0.5 + 0.5 * Math.cos(5 * az), 1.3) - th) / 0.07);
  let best = -1;
  if (leaf < 1) for (let i = 0; i < BERRY.length; i += 3) {
    const d = x * BERRY[i] + y * BERRY[i + 1] + z * BERRY[i + 2];
    if (d > best) best = d;
  }
  const sd = Math.acos(Math.min(1, best)), dim = (1 - leaf) * Math.exp(-sd * sd / 0.0032);
  const R = 0.98 * (0.6 + 0.4 * sm01((y + 1.05) / 1.25)) * (1 - 0.035 * dim) * (1 + 0.04 * leaf);
  let Y = y * (1.15 - 0.2 * y) + 0.035 * leaf + 0.2 * sm01((0.15 - th) / 0.13);
  return [x * R * K, flatten(Y, 1.22, 0.012) * K, z * R * K, leaf, sd, th, az];
}

function sliceStack(o) {
  const n = STK.n, E = 0.84, H = o.H;
  const layer = (k, az) => [o.R[k % 2] * (1 + o.wob * (0.075 * Math.sin(2 * az + k * 1.7) + 0.045 * Math.sin(3 * az + k * 2.9 + 1)) + o.lobe * Math.cos(5 * az + k * 1.3)),
    o.off * Math.sin(k * 2.3 + 0.4), o.off * Math.cos(k * 1.9 + 1), o.wob * (0.028 * Math.sin(2 * az + k * 1.1) + 0.014 * Math.sin(3 * az + k * 2))];
  return (x, y, z) => {
    const az = Math.atan2(x, z), hl = Math.hypot(x, z) || 1, cx = x / hl, cz = z / hl;
    if (y > E || y < -E) {
      const top = y > 0, k = top ? n - 1 : 0, L = layer(k, az), q = Math.sqrt((1 - Math.abs(y)) / (1 - E)), rad = L[0] * 0.6 * q;
      return [cx * rad + L[1], (top ? n * H + 0.012 * (1 - q * q) : -0.012 * (1 - q * q)) + L[3] * q, cz * rad + L[2], k, top ? 1 : -1, 0.6 * q, az];
    }
    const u = (y + E) / (2 * E) * n, k = Math.min(n - 1, Math.floor(u)), t = (u - k) * 2 - 1, L = layer(k, az), b = 0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - t * t));
    return [cx * L[0] * b + L[1], (k + 0.5 + t * 0.5) * H + L[3], cz * L[0] * b + L[2], k, t, b, az];
  };
}
const appleSliceShape = sliceStack({ H: 0.18, R: [0.8, 0.77], wob: 0.5, lobe: 0.012, off: 0.06 });
const citrusShape = sliceStack({ H: 0.15, R: [0.74, 0.8], wob: 0.3, lobe: 0, off: 0.07 });

function slimeShape(x, y, z) {
  const n = 1 + 0.04 * Math.sin(x * 6 + z * 5) * Math.cos(y * 5);
  return [x * 1.05 * n, flatten(y * 0.72 * n, 0.42), z * 1.05 * n];
}

const BURGER = { patty: -0.28, cheese: -0.08, lettuce: 0.08 };

function colorOf(id, x, y, z, q) {
  const n = 0.04 * Math.sin(x * 11 + z * 8);
  switch (id) {
    case 'keyboard': return y > 0.28 ? lin(232, 220, 236) : lin(246, 234, 242);
    case 'redapple': return redAppleShellGrad(q[0], q[1], q[2]);
    case 'tanghulu': return tanghuluShellGrad(q[0], q[1], q[2]);
    case 'daifuku': return daifukuShellGrad(q[0], q[1], q[2]);
    case 'mangomochi': return mangoMochiShellGrad(q[0], q[1], q[2]);
    case 'matcha': return matchaShellGrad(q[0], q[1], q[2]);
    case 'pudding': return puddingShellGrad(q[0], q[1], q[2]);
    case 'oreo': return oreoShellGrad(q[0], q[1], q[2]);
    case 'sweetpotato': return sweetPotatoShellGrad(q[0], q[1], q[2]);
    case 'pineapple': return pineappleShellGrad(q[0], q[1], q[2]);
    case 'peach': return peachShellGrad(q[0], q[1], q[2]);
    case 'mango': return mangoGrad(q[0], q[1], q[2]);
    case 'burger': {
      const s = y, az = Math.atan2(x, z);
      if (s > BURGER.lettuce) return mix(lin(246, 214, 150), lin(205, 128, 52), sm01((s - 0.2) / 0.55));
      if (s > BURGER.cheese) return lin(122, 196, 66);
      if (s > BURGER.patty) return lin(255, 200, 40);
      if (s > -0.48) return lin(104, 56, 34);
      return lin(214, 150, 78);
    }
    case 'fries': {
      if (q[3] === 2) return lin(190 + 65 * q[4], 128 + 84 * q[4], 36 + 56 * q[4]);
      if (q[3] === 1 && q[4] > 0.56 && q[4] < 0.7) return lin(255, 244, 232);
      return lin(228, 52, 44);
    }
    case 'donut': {
      const lu = (y + 1) / 2, al = donutAlpha(lu), az = Math.atan2(x, z);
      const lo = 0.1 + 0.24 * Math.sin(az * 5), hi = Math.PI + 0.3;
      if (lu >= DONUT.u0 && lu < DONUT.u1 && al > lo && al < hi) return lin(255, 138, 178);
      if (lu >= DONUT.u1) return lin(196, 140, 78);
      return lin(236, 184, 112);
    }
    case 'carrot': {
      if (q[3] === 1) return lin(78, 158, 52);
      if (Math.sin(q[4] * 14) > 0.9) return lin(212, 98, 22);
      return lin(246, 130, 36);
    }
    case 'hotdog': {
      if (q[3] === 1) return lin(194, 70, 44);
      if (q[4] > 0.5) return lin(248, 220, 168);
      return lin(214, 150, 84);
    }
    case 'bread': {
      const k = sm01((q[3] - 0.05) / 0.5);
      return lin(238 - 44 * k, 184 - 74 * k, 106 - 62 * k);
    }
    case 'ice': return y > 0.15 ? lin(92, 48, 28) : lin(255, 236, 214);
    case 'egg': return lin(227, 241, 234);
    case 'choco': return lin(128, 82, 50);
    case 'malt': return lin(168, 214, 255);
    case 'butter': return lin(255, 214, 70);
    case 'bead': return lin(255, 158, 196);
    case 'pearl': return lin(142, 197, 255);
    case 'brick': return lin(255, 143, 171);
    case 'fizz': return lin(90, 176, 255);
    case 'fizzO': return lin(255, 176, 70);
    case 'fizzC': return lin(92, 42, 28);
    case 'fizzL': return lin(255, 214, 230);
    case 'soap': return lin(255, 220, 232);
    case 'layer': {
      const cols = [[255, 205, 220], [255, 224, 190], [255, 243, 184], [206, 240, 196], [196, 232, 250], [214, 206, 255]];
      const c = cols[q[3] % cols.length], k = 1 - 0.22 * Math.pow(Math.abs(q[4]), 6);
      return lin(c[0] * k, c[1] * k, c[2] * k);
    }
    case 'melon': {
      const d = Math.hypot(q[3], q[4] - MELON.a);
      if (d > MELON.R - 0.13) return Math.sin(q[3] * 15) > 0.25 ? lin(30, 104, 50) : lin(86, 172, 72);
      if (d > MELON.R - 0.23) return lin(226, 242, 196);
      return lin(240, 70, 82);
    }
    case 'berry': {
      if (q[3] > 0.5) return lin(70, 150, 58);
      if (q[4] < 0.034) return lin(252, 224, 120);
      return lin(228, 48, 62);
    }
    case 'apple': {
      const rho = q[5], sh = 1 - 0.18 * Math.pow(Math.abs(q[4]), 6);
      if (rho > 0.93) return q[3] % 2 ? lin(208, 34, 44) : lin(146, 198, 58);
      if (rho < 0.28) return lin(244, 228, 170);
      return lin(255 * sh, 245 * sh, 212 * sh);
    }
    case 'citrus': {
      const rho = q[5], or = q[3] % 2;
      if (rho > 0.93) return or ? lin(255, 142, 26) : lin(255, 218, 52);
      if (rho > 0.85 || rho < 0.06) return lin(255, 247, 224);
      return or ? lin(255, 166, 44) : lin(255, 232, 104);
    }
    case 'cake': {
      if (y > 0.55 && Math.hypot(x, z) < 0.28) return lin(214, 42, 64);
      if (y > 0.28) return lin(255, 236, 242);
      return lin(255, 196, 176);
    }
    case 'cat': return lin(255, 246, 234);
    case 'crisp': return lin(243, 168, 188);
    case 'slime': return lin(120, 220, 186);
    default: return lin(243, 198, 212);
  }
}

const FILL = {
  keyboard: 0xf3e6f6, redapple: 0xfff1c4, tanghulu: 0xd42a38, daifuku: 0xff6b8a, mangomochi: 0xffb024,
  matcha: 0x6b2e28, pudding: 0xf0c56a, oreo: 0xf4efe6, sweetpotato: 0xe88b12, pineapple: 0xf6d48a,
  peach: 0xff8fab, mango: 0xff9418, burger: 0xf0c36a, fries: 0xf2c14e, donut: 0xffd0dc, carrot: 0xf08a3a,
  hotdog: 0xe7b07a, bread: 0xf0d2a0, ice: 0xfff1dc, egg: 0xffe08a, choco: 0x5b3319, malt: 0xd7f0ff,
  butter: 0xffe08a, bead: 0xff9ec4, pearl: 0x8ec5ff, brick: 0xff8fab, fizz: 0xd7f3ff, fizzO: 0xffb15a,
  fizzC: 0x6b3a2a, fizzL: 0xffe6f0, soap: 0xd8f4ff, layer: 0xf6d7a8, melon: 0xff5d73, berry: 0xff5d73,
  apple: 0xf2f0c8, citrus: 0xffb347, cake: 0xffd0dc, cat: 0xfff6ea, crisp: 0xffd0dc, slime: 0x9be7c4,
};

const LOOK = {
  redapple: { roughness: 0.28, clearcoat: 0.92, clearcoatRoughness: 0.08, gloss: true },
  tanghulu: { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 },
  daifuku: { roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.28 },
  malt: { roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 },
  butter: { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 },
  fizz: { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 },
  fizzO: { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 },
  fizzC: { roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 },
  fizzL: { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 },
  slime: { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 },
  keyboard: { roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.28 },
  pudding: { roughness: 0.16, clearcoat: 0.9, clearcoatRoughness: 0.08 },
};

export const STYLE_DEFS = [
  { id: 'keyboard', name: '键盘捏捏', shape: keyboardShape, extra: 'keys' },
  { id: 'redapple', name: '苹果捏捏', shape: redAppleShape, extra: 'apple' },
  { id: 'tanghulu', name: '糖葫芦', shape: tanghuluShape, extra: 'stick' },
  { id: 'daifuku', name: '草莓大福', shape: daifukuShape },
  { id: 'mangomochi', name: '芒果糯米糍', shape: mangoMochiShape },
  { id: 'matcha', name: '抹茶麻薯', shape: matchaShape },
  { id: 'pudding', name: '焦糖布丁', shape: puddingShape },
  { id: 'oreo', name: '奥利奥冰淇淋', shape: oreoShape },
  { id: 'sweetpotato', name: '流心烤红薯', shape: sweetPotatoShape },
  { id: 'pineapple', name: '酥皮菠萝包', shape: pineappleBunShape },
  { id: 'peach', name: '爆浆白桃', shape: peachShape },
  { id: 'crisp', name: '脆皮捏捏', shape: crispShape },
  { id: 'layer', name: '多层脆皮捏捏', shape: stackShape },
  { id: 'burger', name: '汉堡捏捏', shape: burgerShape },
  { id: 'fries', name: '薯条捏捏', shape: friesShape },
  { id: 'donut', name: '甜甜圈捏捏', shape: donutShape },
  { id: 'carrot', name: '胡萝卜捏捏', shape: carrotShape },
  { id: 'hotdog', name: '热狗捏捏', shape: hotdogShape },
  { id: 'bread', name: '面包捏捏', shape: breadShape },
  { id: 'ice', name: '脆皮冰激凌', shape: iceShape, extra: 'ice' },
  { id: 'egg', name: '咸鸭蛋捏捏', shape: eggShape },
  { id: 'mango', name: '芒果爆浆捏捏', shape: mangoShape },
  { id: 'choco', name: '巧克力脆球捏捏', shape: chocoShape },
  { id: 'melon', name: '西瓜捏捏', shape: melonShape },
  { id: 'berry', name: '草莓捏捏', shape: berryShape },
  { id: 'apple', name: '苹果片捏捏', shape: appleSliceShape },
  { id: 'citrus', name: '橙子柠檬片捏捏', shape: citrusShape },
  { id: 'malt', name: '麦芽糖捏捏', shape: maltShape },
  { id: 'pearl', name: '粉珠捏捏', shape: beadShape },
  { id: 'bead', name: '蓝珠捏捏', shape: beadShape },
  { id: 'brick', name: '积木捏捏', shape: beadShape },
  { id: 'butter', name: '凡士林黄油条捏捏', shape: butterShape },
  { id: 'fizz', name: '碳酸小袋子捏捏', shape: fizzShape },
  { id: 'fizzO', name: '橘子气泡水捏捏', shape: fizzShape },
  { id: 'fizzC', name: '可乐气泡水捏捏', shape: fizzShape },
  { id: 'fizzL', name: '荔枝气泡水捏捏', shape: fizzShape },
  { id: 'soap', name: '肥皂球捏捏', shape: soapShape },
  { id: 'cake', name: '草莓蛋糕', shape: cakeShape },
  { id: 'cat', name: '奶油小猫', shape: bearShape },
  { id: 'slime', name: '史莱姆', shape: slimeShape },
];

function bake(shape, id, segW, segH) {
  const geo = new THREE.SphereGeometry(1, segW, segH);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const raw = new Float32Array(pos.count * 3);
  let minY = Infinity, maxY = -Infinity, maxX = 0, maxZ = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const q = shape(x, y, z);
    raw[i * 3] = q[0]; raw[i * 3 + 1] = q[1]; raw[i * 3 + 2] = q[2];
    minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]);
    maxX = Math.max(maxX, Math.abs(q[0])); maxZ = Math.max(maxZ, Math.abs(q[2]));
    const c = colorOf(id, x, y, z, q);
    cols[i * 3] = c[0]; cols[i * 3 + 1] = c[1]; cols[i * 3 + 2] = c[2];
  }
  const extent = Math.max(maxX * 2, maxZ * 2, maxY - minY, 0.4);
  const scale = 0.92 / extent;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, raw[i * 3] * scale, (raw[i * 3 + 1] - minY) * scale, raw[i * 3 + 2] * scale);
  }
  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return {
    geo,
    scale,
    height: (maxY - minY) * scale,
    radius: Math.max(0.2, maxZ * scale),
    halfX: maxX * scale,
  };
}

function skinOf(id, shape) {
  const q = shape(0.16, 0.32, 0.1);
  const c = colorOf(id, 0.16, 0.32, 0.1, q);
  const enc = v => Math.round(Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2) * 255);
  return (enc(c[0]) << 16) | (enc(c[1]) << 8) | enc(c[2]);
}

export function buildStyleLibrary(mobile) {
  const hiW = mobile ? 12 : 16, hiH = mobile ? 9 : 12;
  const loW = mobile ? 7 : 8, loH = mobile ? 5 : 6;
  return STYLE_DEFS.map(def => {
    const hi = bake(def.shape, def.id, hiW, hiH);
    const lo = bake(def.shape, def.id, loW, loH);
    const look = LOOK[def.id] || { roughness: 0.34, clearcoat: 0.72, clearcoatRoughness: 0.18 };
    return {
      ...def,
      hi: hi.geo,
      lo: lo.geo,
      radius: hi.radius,
      height: hi.height,
      halfX: hi.halfX,
      fill: FILL[def.id] || 0xffd0dc,
      skin: skinOf(def.id, def.shape),
      look,
    };
  });
}

// 每档 LOD 的所有款式共用球面拓扑。每行保存一款的原始顶点、法线、颜色
// 和材质参数，用 WebGL2 顶点取样合批，不依赖 WEBGL_multi_draw。
export function makeSquishBatch(library, level, capacity) {
  const geometry = library[0][level];
  const width = geometry.attributes.position.count * 3 + 1;
  const data = new Float32Array(width * library.length * 4);
  const simple = level === 'lo';
  library.forEach((style, row) => {
    const { position, normal, color } = style[level].attributes;
    const look = style.look;
    let dst = row * width * 4;
    data[dst++] = simple ? Math.min(0.55, look.roughness + 0.08) : look.roughness;
    data[dst++] = look.clearcoat;
    data[dst++] = look.clearcoatRoughness;
    data[dst++] = look.gloss ? 0.18 : 0.28;
    for (let i = 0; i < position.count; i++) {
      data[dst] = position.getX(i); data[dst + 1] = position.getY(i); data[dst + 2] = position.getZ(i);
      data[dst + 4] = normal.getX(i); data[dst + 5] = normal.getY(i); data[dst + 6] = normal.getZ(i);
      data[dst + 8] = color.getX(i); data[dst + 9] = color.getY(i); data[dst + 10] = color.getZ(i);
      dst += 12;
    }
  });
  const atlas = new THREE.DataTexture(data, width, library.length, THREE.RGBAFormat, THREE.FloatType);
  atlas.needsUpdate = true;
  const rows = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  geometry.setAttribute('styleRow', rows.setUsage(THREE.DynamicDrawUsage));

  const material = simple
    ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.04, envMapIntensity: 0.9 })
    : new THREE.MeshPhysicalMaterial({
        vertexColors: true, clearcoat: 1, sheen: 1,
        sheenColor: new THREE.Color(0xfff4ea), envMapIntensity: 1.05,
      });
  material.onBeforeCompile = shader => {
    shader.uniforms.styleAtlas = { value: atlas };
    shader.vertexShader = `
      uniform highp sampler2D styleAtlas;
      attribute float styleRow;
      flat varying vec4 vLook;
    ` + shader.vertexShader
      .replace('#include <color_vertex>', `
        ivec2 vertex = ivec2(1 + 3 * gl_VertexID, int(styleRow));
        vLook = texelFetch(styleAtlas, ivec2(0, vertex.y), 0);
        vColor = texelFetch(styleAtlas, vertex + ivec2(2, 0), 0).rgb;
      `)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = texelFetch(styleAtlas, vertex + ivec2(1, 0), 0).xyz;')
      .replace('#include <begin_vertex>', 'vec3 transformed = texelFetch(styleAtlas, vertex, 0).xyz;');
    shader.fragmentShader = 'flat varying vec4 vLook;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;')
      .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment
        .replace('material.clearcoat = clearcoat;', 'material.clearcoat = vLook.y;')
        .replace('material.clearcoatRoughness = clearcoatRoughness;', 'material.clearcoatRoughness = vLook.z;')
        .replace('material.sheenColor = sheenColor;', 'material.sheenColor = sheenColor * vLook.w;'));
  };
  return new THREE.InstancedMesh(geometry, material, capacity);
}

export function makeFillMaterial() {
  const material = new THREE.MeshPhysicalMaterial({
    roughness: 0.28,
    clearcoat: 0.7,
    clearcoatRoughness: 0.16,
    sheen: 0.4,
    sheenColor: new THREE.Color(0xffffff),
  });
  // 爆浆的漫反射和绒光均跟随实例填充色。
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\nmaterial.sheenColor *= vColor.rgb;');
  };
  return material;
}
