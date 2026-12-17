// 小游戏界面层：首页（双行标题 + 状态栏 + 29只捏捏解锁卡片）、游玩页（工具/手感道具 + 实时解压金币进度）、
// 以及图鉴成就、金币解锁、游戏设置、工具说明等弹窗；所有数据纯本地持久化保存。
import * as THREE from 'three';
import { el, click, wake, touch as gameTouch, hidden, setVibrate, diag, window as win, innerWidth as W0, innerHeight as H0 } from './shim.js';

const VERSION = '0.7.0', SHOW_DIAG = false;
const SAVE_KEY = 'nie-save-v1';
const HINT_KEYS = ['rot', 'tool', 'holdF', 'holdS'];

// 初始免费开放 10 只（覆盖 4 大分类与全部核心物理手感），其余 19 只分 20 / 40 / 60 金币免费解锁
const FREE_TOYS = ['crisp', 'burger', 'donut', 'berry', 'malt', 'bead', 'fizz', 'fizzO', 'cat', 'slime'];
const PRICES = {
  layer: 20, fries: 20, bread: 20, brick: 20, fizzC: 20, cake: 20, melon: 20,
  carrot: 40, hotdog: 40, ice: 40, egg: 40, apple: 40, pearl: 40, fizzL: 40,
  mango: 60, choco: 60, citrus: 60, butter: 60, soap: 60,
};

// 3 套免费背景主题（同时应用于首页与 3D 游玩场景背景）
const THEMES = {
  pink: { name: '樱花粉', bg: ['#fdeef6', '#f7e3f2', '#e3dcff'], ink: '#5a3d5c', sub: 'rgba(90,61,92,0.76)', accent: '#e0527a', soft: '#ffeaf2', dot: '#f39ab6' },
  mint: { name: '薄荷绿', bg: ['#ebf9f3', '#dff5ec', '#d7ecfa'], ink: '#31574d', sub: 'rgba(49,87,77,0.76)', accent: '#2c9b74', soft: '#dff7ee', dot: '#73cda9' },
  sky:  { name: '晴空蓝', bg: ['#edf5ff', '#e2efff', '#e8e2ff'], ink: '#3c4b6e', sub: 'rgba(60,75,110,0.76)', accent: '#4a7ce0', soft: '#e5f0ff', dot: '#8fb4f5' },
};
const THEME_IDS = ['pink', 'mint', 'sky'];

export function startUI({ title, subtitle, sections, canvas2d, loadImage, dpr, menu, safeBottom = 0 }) {
  const { renderer, scene } = win.__r, W = W0, H = H0, s = Math.min(dpr, 2);
  const allToys = []; for (const sec of sections) for (const t of sec.toys) allToys.push(t);
  const totalToys = allToys.length;

  const cv = canvas2d(); cv.width = Math.round(W * s); cv.height = Math.round(H * s);
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter;
  const geo = new THREE.PlaneGeometry(2, 2); { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
  const quad = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  quad.frustumCulled = false;
  const uiScene = new THREE.Scene(); uiScene.add(quad);
  const uiCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // ── 本地存档（设置、金币、图鉴解锁、成就进度全部自动保存） ──
  function defaultSave() {
    return {
      coins: 30,
      totalEarned: 30,
      unlocked: FREE_TOYS.slice(),
      played: {},
      toolsUsed: ['poke'],
      feelChanged: false,
      squeezeRounds: 0,
      claimed: [],
      sound: true,
      vibrate: true,
      hints: true,
      theme: 'pink',
    };
  }
  function loadSave() {
    const def = defaultSave();
    try {
      const raw = wx.getStorageSync(SAVE_KEY);
      if (raw) {
        const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (p && typeof p === 'object') {
          Object.assign(def, p);
          if (!Array.isArray(def.unlocked)) def.unlocked = FREE_TOYS.slice();
          for (const id of FREE_TOYS) if (!def.unlocked.includes(id)) def.unlocked.push(id);
          if (!def.played || typeof def.played !== 'object') def.played = {};
          if (!Array.isArray(def.toolsUsed) || !def.toolsUsed.length) def.toolsUsed = ['poke'];
          if (!Array.isArray(def.claimed)) def.claimed = [];
          if (!THEMES[def.theme]) def.theme = 'pink';
          def.coins = Math.max(0, Number(def.coins) || 0);
          def.totalEarned = Math.max(def.coins, Number(def.totalEarned) || 0);
          def.squeezeRounds = Math.max(0, Number(def.squeezeRounds) || 0);
        }
      }
    } catch (e) {}
    return def;
  }
  let save = loadSave();
  function persist() { try { wx.setStorageSync(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

  const toyPrice = id => PRICES[id] || 0;
  const isUnlocked = id => save.unlocked.includes(id) || toyPrice(id) === 0;
  const ACHIEVEMENTS = [
    { id: 'first_play',   title: '初次解压',   desc: '完成 1 次捏捏解压积蓄',       reward: 20, cur: () => save.squeezeRounds, max: 1 },
    { id: 'first_unlock', title: '收藏起步',   desc: '使用金币解锁 1 只新捏捏',     reward: 20, cur: () => Math.max(0, save.unlocked.length - FREE_TOYS.length), max: 1 },
    { id: 'try_feel',     title: '手感探索家', desc: '切换体验 1 次材质手感',       reward: 20, cur: () => save.feelChanged ? 1 : 0, max: 1 },
    { id: 'all_tools',    title: '手势达人',   desc: '使用过戳、捏、压全部 3 种工具', reward: 30, cur: () => save.toolsUsed.length, max: 3 },
    { id: 'squeeze_10',   title: '轻松一刻',   desc: '累计完成 10 次解压积蓄',      reward: 30, cur: () => save.squeezeRounds, max: 10 },
    { id: 'collect_15',   title: '捏捏收藏家', desc: '图鉴收集达到 15 只捏捏',      reward: 40, cur: () => save.unlocked.length, max: 15 },
    { id: 'squeeze_30',   title: '超级解压王', desc: '累计完成 30 次解压积蓄',      reward: 50, cur: () => save.squeezeRounds, max: 30 },
    { id: 'collect_29',   title: '全图鉴大师', desc: '收集解锁全部 29 只捏捏',      reward: 60, cur: () => save.unlocked.length, max: totalToys },
  ];
  const achReady = a => !save.claimed.includes(a.id) && a.cur() >= a.max;
  const readyCount = () => ACHIEVEMENTS.filter(achReady).length;

  // ── 主题同步到 3D 场景背景 ──
  let bgTex = null;
  function curTheme() { return THEMES[save.theme] || THEMES.pink; }
  function applyTheme(id) {
    save.theme = THEMES[id] ? id : 'pink';
    const th = curTheme();
    const b = canvas2d(); b.width = 4; b.height = 256;
    const c = b.getContext('2d'), gr = c.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, th.bg[0]); gr.addColorStop(0.45, th.bg[1]); gr.addColorStop(1, th.bg[2]);
    c.fillStyle = gr; c.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(b); t.colorSpace = THREE.SRGBColorSpace;
    if (bgTex) bgTex.dispose();
    bgTex = t; scene.background = t;
  }
  function setHintStorage(on) {
    const val = on ? '0' : '3';
    for (const k of HINT_KEYS) { try { wx.setStorageSync('nie-hint2-' + k, val); } catch (e) {} }
  }
  // 启动时将本地设置同步至底层引擎
  applyTheme(save.theme);
  setVibrate(save.vibrate);
  if (!save.sound) click('sound');
  if (!save.hints) setHintStorage(false);

  const st = {
    mode: 'home', scroll: 0, vel: 0, max: 0,
    tool: 'poke', feel: 'bouncy', showFeel: false, toy: '', name: '',
    modal: null, modalToy: null, modalRect: null, achScroll: 0, achMax: 0,
    meter: 0, lastMeterDraw: 0, coinPop: null, toast: null,
    dirty: true, hits: [],
  };
  const imgs = {};
  for (const t of allToys) loadImage('thumbs/' + t.toy + '.png', im => { imgs[t.toy] = im; st.dirty = true; });
  const navTop = menu ? menu.top : 28, navH = menu ? menu.height : 32;

  function showToast(msg, ms = 1800) { st.toast = { msg, until: Date.now() + ms }; st.dirty = true; }

  // ── 2D 绘图与矢量图标工具 ──
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function glass(x, y, w, h, r, fill) {
    g.save(); g.shadowColor = 'rgba(130,85,140,0.14)'; g.shadowBlur = 14 * s; g.shadowOffsetY = 4 * s;
    rr(x, y, w, h, r); g.fillStyle = fill || 'rgba(255,255,255,0.78)'; g.fill(); g.restore();
  }
  function text(t, x, y, px, color, align, bold) {
    g.font = (bold ? 'bold ' : '') + px + 'px sans-serif';
    g.fillStyle = color; g.textAlign = align || 'center'; g.textBaseline = 'middle';
    g.fillText(String(t), x, y);
  }
  function drawCoin(cx, cy, r) {
    g.save();
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = '#ffcf48'; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = '#e09a14'; g.stroke();
    g.beginPath(); g.arc(cx, cy, r * 0.68, 0, Math.PI * 2); g.strokeStyle = '#f5b72b'; g.lineWidth = 1; g.stroke();
    // 居中五角星（避免使用货币符号，契合免费虚拟金币定位）
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 === 0 ? r * 0.48 : r * 0.21;
      if (i === 0) g.moveTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2);
      else g.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2);
    }
    g.closePath(); g.fillStyle = '#c47900'; g.fill();
    g.restore();
  }
  function drawLock(cx, cy, sz, color) {
    g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 1.5;
    g.beginPath(); g.arc(cx, cy - sz * 0.25, sz * 0.34, Math.PI, 0); g.stroke();
    rr(cx - sz * 0.48, cy - sz * 0.22, sz * 0.96, sz * 0.72, 2); g.fill();
    g.restore();
  }
  function drawGear(cx, cy, r, color) {
    g.save(); g.translate(cx, cy); g.strokeStyle = color; g.lineWidth = 1.7;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      g.beginPath(); g.moveTo(Math.cos(a) * (r * 0.65), Math.sin(a) * (r * 0.65));
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke();
    }
    g.beginPath(); g.arc(0, 0, r * 0.62, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, r * 0.24, 0, Math.PI * 2); g.fillStyle = color; g.fill();
    g.restore();
  }
  function drawBook(cx, cy, sz, color) {
    g.save(); g.strokeStyle = color; g.lineWidth = 1.5; g.lineJoin = 'round';
    rr(cx - sz * 0.55, cy - sz * 0.52, sz * 1.1, sz * 1.04, 2.5); g.stroke();
    g.beginPath(); g.moveTo(cx - sz * 0.2, cy - sz * 0.52); g.lineTo(cx - sz * 0.2, cy + sz * 0.52); g.stroke();
    g.restore();
  }
  function drawTrophy(cx, cy, sz, color) {
    g.save(); g.strokeStyle = color; g.lineWidth = 1.45; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(cx - sz * 0.36, cy - sz * 0.44); g.lineTo(cx + sz * 0.36, cy - sz * 0.44);
    g.lineTo(cx + sz * 0.26, cy + sz * 0.08); g.quadraticCurveTo(cx, cy + sz * 0.25, cx - sz * 0.26, cy + sz * 0.08);
    g.closePath(); g.stroke();
    g.beginPath(); g.arc(cx - sz * 0.36, cy - sz * 0.22, sz * 0.18, Math.PI * 0.55, Math.PI * 1.45); g.stroke();
    g.beginPath(); g.arc(cx + sz * 0.36, cy - sz * 0.22, sz * 0.18, -Math.PI * 0.45, Math.PI * 0.45); g.stroke();
    g.beginPath(); g.moveTo(cx, cy + sz * 0.19); g.lineTo(cx, cy + sz * 0.46);
    g.moveTo(cx - sz * 0.28, cy + sz * 0.46); g.lineTo(cx + sz * 0.28, cy + sz * 0.46); g.stroke();
    g.restore();
  }

  // ── 首页绘制 ──
  function drawHome() {
    const th = curTheme();
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, th.bg[0]); gr.addColorStop(0.5, th.bg[1]); gr.addColorStop(1, th.bg[2]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    st.hits = [];

    let y = navTop + navH + 22 - st.scroll;
    text(title, W / 2, y, 28, th.ink, 'center', true);
    if (subtitle) { y += 27; text(subtitle, W / 2, y, 15, th.sub, 'center', true); }
    y += 22;

    // 首页顶部状态栏：金币 | 图鉴 | 成就 | 设置
    const barX = 14, barW = W - 28, barH = 42;
    glass(barX, y, barW, barH, 21, 'rgba(255,255,255,0.82)');
    const setW = 38, gapB = 6, innerW = barW - 12 - setW - gapB * 3;
    const wCoin = Math.round(innerW * 0.27), wDex = Math.round(innerW * 0.41), wAch = innerW - wCoin - wDex;
    const py = y + 5, ph = barH - 10;

    // 金币胶囊
    let bx = barX + 6;
    rr(bx, py, wCoin, ph, 16); g.fillStyle = '#fff5da'; g.fill();
    g.font = 'bold 13px sans-serif'; const cwT = g.measureText(String(save.coins)).width;
    const cx0 = bx + (wCoin - (16 + 6 + cwT)) / 2;
    drawCoin(cx0 + 8, py + ph / 2, 8);
    text(save.coins, cx0 + 22, py + ph / 2 + 0.5, 13, '#a96800', 'left', true);

    // 图鉴胶囊
    bx += wCoin + gapB;
    rr(bx, py, wDex, ph, 16); g.fillStyle = th.soft; g.fill();
    const dexLabel = '图鉴 ' + save.unlocked.length + '/' + totalToys;
    g.font = 'bold 12px sans-serif'; const dwT = g.measureText(dexLabel).width;
    const dx0 = bx + (wDex - (13 + 5 + dwT)) / 2;
    drawBook(dx0 + 6.5, py + ph / 2, 11.5, th.ink);
    text(dexLabel, dx0 + 18, py + ph / 2 + 0.5, 12, th.ink, 'left', true);
    st.hits.push({ x: bx, y: py, w: wDex, h: ph, id: 'open-dex' });

    // 成就胶囊（有可领奖励时显示红点）
    bx += wDex + gapB;
    rr(bx, py, wAch, ph, 16); g.fillStyle = th.soft; g.fill();
    g.font = 'bold 12px sans-serif'; const awT = g.measureText('成就').width;
    const ax0 = bx + (wAch - (13 + 5 + awT)) / 2;
    drawTrophy(ax0 + 6.5, py + ph / 2, 12, th.accent);
    text('成就', ax0 + 18, py + ph / 2 + 0.5, 12, th.ink, 'left', true);
    const rc = readyCount();
    if (rc > 0) {
      g.beginPath(); g.arc(bx + wAch - 10, py + 9, 5, 0, Math.PI * 2); g.fillStyle = '#ff4d6d'; g.fill();
    }
    st.hits.push({ x: bx, y: py, w: wAch, h: ph, id: 'open-ach' });

    // 设置按钮
    bx += wAch + gapB;
    rr(bx, py, setW, ph, 16); g.fillStyle = 'rgba(255,255,255,0.95)'; g.fill();
    drawGear(bx + setW / 2, py + ph / 2, 8.5, th.ink);
    st.hits.push({ x: bx, y: py, w: setW, h: ph, id: 'open-settings' });

    y += barH + (SHOW_DIAG ? 14 : 6);
    if (SHOW_DIAG) {
      const sn = win.__nie && win.__nie.sfx.started ? win.__nie.sfx.samples.length : '-', b = v => v ? 'Y' : 'N';
      text('v' + VERSION + ' gl' + (diag.ver || '?') + ' f' + b(diag.cbf) + 'h' + b(diag.cbh) + ' hf' + b(diag.hf) + '(' + (diag.px || '-') + ') ms' + b(diag.ms), W / 2, y, 10, '#8a6f8c');
      text((diag.ldr ? 'LDR' : 'HDR') + ' T' + (diag.ldrT ? '8' : '16') + '(' + (diag.px2 || '-') + ')' + (diag.force ? '[' + diag.force + ']' : '') + ' env' + (diag.env === undefined ? '-' : diag.env) + ' snd' + sn, W / 2, y + 13, 10, '#8a6f8c');
      y += 24;
    }

    const pad = 14, gap = 12, cw = (W - pad * 2 - gap) / 2, ch = cw + 36;
    for (const sec of sections) {
      y += 24; text(sec.title, W / 2, y, 17, th.ink, 'center', true); y += 24;
      sec.toys.forEach((t, i) => {
        const x = pad + (i % 2) * (cw + gap), cy = y + Math.floor(i / 2) * (ch + gap);
        if (cy + ch < 0 || cy > H) return;
        const unlocked = isUnlocked(t.toy), price = toyPrice(t.toy);
        glass(x, cy, cw, ch, 20);
        rr(x + 8, cy + 8, cw - 16, cw - 16, 16); g.fillStyle = 'rgba(255,255,255,0.58)'; g.fill();
        const im = imgs[t.toy]; if (im) g.drawImage(im, x + 8, cy + 8, cw - 16, cw - 16);

        if (!unlocked) {
          // 柔和浅雾层保持缩略图清晰可见，右上角标注金币解锁价
          rr(x + 8, cy + 8, cw - 16, cw - 16, 16); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fill();
          const pw = 58, px = x + cw - pw - 12, py2 = cy + 12;
          rr(px, py2, pw, 22, 11); g.fillStyle = 'rgba(255,246,220,0.95)'; g.fill();
          g.strokeStyle = 'rgba(224,154,20,0.35)'; g.lineWidth = 1; g.stroke();
          drawLock(px + 13, py2 + 11, 8.5, '#b97100');
          text(price, px + 36, py2 + 11.5, 11.5, '#a86500', 'center', true);
        }

        text(t.name, x + cw / 2, cy + cw + 10, 13, unlocked ? th.ink : th.sub, 'center', true);
        st.hits.push({ x, y: cy, w: cw, h: ch, toy: t });
      });
      y += Math.ceil(sec.toys.length / 2) * (ch + gap);
    }
    st.max = Math.max(0, y + st.scroll + 30 - H);
  }

  // ── 游玩页绘制 ──
  function drawPlay() {
    const th = curTheme();
    g.clearRect(0, 0, W, H); st.hits = [];
    const btn = (x, y, w, h, r, id, on) => { glass(x, y, w, h, r, on ? '#ffffff' : undefined); st.hits.push({ x, y, w, h, id }); };

    // 第一行（与右上微信胶囊对齐）：返回 + 捏捏名称
    g.font = '13px sans-serif'; const bw = g.measureText('‹ 全部捏捏').width + 26;
    btn(12, navTop, bw, navH, navH / 2, 'back'); text('‹ 全部捏捏', 12 + bw / 2, navTop + navH / 2, 13, th.ink);
    text(st.name, 12 + bw + 10, navTop + navH / 2, 16, th.ink, 'left', true);

    // 第二行左侧：金币与实时解压进度条；右侧：音效 + 玩法说明
    const ry = navTop + navH + 10;
    const coinW = 148;
    glass(12, ry, coinW, 34, 17, 'rgba(255,255,255,0.82)');
    drawCoin(29, ry + 17, 8.5);
    text(save.coins, 43, ry + 17.5, 13, '#a96800', 'left', true);
    const barX = 84, barW = 62, barY = ry + 13, barH = 8;
    rr(barX, barY, barW, barH, 4); g.fillStyle = 'rgba(130,90,140,0.14)'; g.fill();
    const fillW = Math.max(barH, Math.round(barW * Math.min(1, st.meter)));
    if (st.meter > 0.01) { rr(barX, barY, fillW, barH, 4); g.fillStyle = th.accent; g.fill(); }

    if (st.coinPop && Date.now() < st.coinPop.until) {
      const p = 1 - (st.coinPop.until - Date.now()) / 1200;
      g.save(); g.globalAlpha = Math.max(0, 1 - Math.max(0, p - 0.5) * 2);
      rr(22, ry + 40 - p * 12, 86, 22, 11); g.fillStyle = '#fff5da'; g.fill();
      text(st.coinPop.text, 65, ry + 51 - p * 12, 11.5, '#b86f00', 'center', true);
      g.restore();
    }

    const hx = W - 12 - 34, sx = hx - 8 - 34;
    btn(hx, ry, 34, 34, 17, 'help'); text('?', hx + 17, ry + 17.5, 15, th.ink, 'center', true);
    btn(sx, ry, 34, 34, 17, 'sound'); text(save.sound ? '🔊' : '🔇', sx + 17, ry + 18, 16, th.ink);

    // 底部：手势道具栏 + 材质手感调节栏
    const tools = [['poke', '👆', '戳'], ['pinch', '🤏', '捏'], ['palm', '✋', '压']], tw = 68, thH = 58, tx = W / 2 - (tw * 3 + 12) / 2, ty = H - thH - 12 - Math.max(22, safeBottom);
    glass(tx, ty, tw * 3 + 12, thH + 12, 24);
    tools.forEach((t, i) => {
      const x = tx + 6 + i * tw, on = st.tool === t[0];
      if (on) { rr(x + 2, ty + 6, tw - 4, thH, 18); g.fillStyle = '#fff'; g.fill(); }
      text(t[1], x + tw / 2, ty + 26, 22, th.ink); text(t[2], x + tw / 2, ty + 50, 11, on ? th.accent : th.ink, 'center', on);
      st.hits.push({ x, y: ty, w: tw, h: thH + 12, id: 'tool-' + t[0] });
    });
    if (st.showFeel) {
      const feels = [['bouncy', 'Q弹硅胶'], ['slow', '奶油感'], ['water', '水感']], fw = 84, fx = W / 2 - fw * 1.5 - 4, fy = ty - 52;
      glass(fx, fy, fw * 3 + 8, 40, 20);
      feels.forEach((f, i) => {
        const x = fx + 4 + i * fw, on = st.feel === f[0];
        if (on) { rr(x, fy + 4, fw, 32, 16); g.fillStyle = '#fff'; g.fill(); }
        text(f[1], x + fw / 2, fy + 20, 13, on ? th.accent : th.ink, 'center', on);
        st.hits.push({ x, y: fy, w: fw, h: 40, id: 'feel-' + f[0] });
      });
    }
  }

  // ── 弹窗层绘制（金币解锁 / 图鉴与成就 / 游戏设置 / 道具说明） ──
  function drawModal() {
    if (!st.modal) { st.modalRect = null; return; }
    const th = curTheme();
    g.fillStyle = 'rgba(42,26,48,0.42)'; g.fillRect(0, 0, W, H);
    st.hits = [];

    if (st.modal === 'unlock' && st.modalToy) {
      const t = st.modalToy, price = toyPrice(t.toy), can = save.coins >= price;
      const mw = Math.min(W - 44, 316), mh = 326, mx = (W - mw) / 2, my = (H - mh) / 2;
      st.modalRect = { x: mx, y: my, w: mw, h: mh };
      glass(mx, my, mw, mh, 26, '#ffffff');
      text('解锁新捏捏', W / 2, my + 30, 18, th.ink, 'center', true);

      // 缩略图预览（圆角裁剪）
      const imgS = 104, ix = W / 2 - imgS / 2, iy = my + 54;
      rr(ix, iy, imgS, imgS, 20); g.fillStyle = th.soft; g.fill();
      if (imgs[t.toy]) {
        g.save(); rr(ix + 4, iy + 4, imgS - 8, imgS - 8, 16); g.clip();
        g.drawImage(imgs[t.toy], ix + 4, iy + 4, imgS - 8, imgS - 8);
        g.restore();
      }

      text(t.name, W / 2, iy + imgS + 22, 16, th.ink, 'center', true);

      // 消耗与当前余额
      const pillW = 148, pillX = W / 2 - pillW / 2, pillY = iy + imgS + 42;
      rr(pillX, pillY, pillW, 30, 15); g.fillStyle = '#fff5da'; g.fill();
      drawCoin(pillX + 24, pillY + 15, 8);
      text('消耗 ' + price + ' 金币', pillX + 38, pillY + 15.5, 13, '#a96800', 'left', true);

      text(can ? ('当前持有：' + save.coins + ' 金币（永久解锁）') : ('金币不足，还差 ' + (price - save.coins) + ' 金币'), W / 2, pillY + 48, 12, can ? th.sub : '#d64560');

      const by = my + mh - 56, bh = 40;
      if (can) {
        const bw = (mw - 48) / 2;
        rr(mx + 18, by, bw, bh, 20); g.fillStyle = th.soft; g.fill();
        text('再想想', mx + 18 + bw / 2, by + bh / 2, 14, th.ink, 'center', true);
        st.hits.push({ x: mx + 18, y: by, w: bw, h: bh, id: 'modal-close' });

        rr(mx + 30 + bw, by, bw, bh, 20); g.fillStyle = th.accent; g.fill();
        text('确认解锁', mx + 30 + bw + bw / 2, by + bh / 2, 14, '#ffffff', 'center', true);
        st.hits.push({ x: mx + 30 + bw, y: by, w: bw, h: bh, id: 'unlock-ok' });
      } else {
        rr(mx + 24, by, mw - 48, bh, 20); g.fillStyle = th.accent; g.fill();
        text('去捏捏赚金币', W / 2, by + bh / 2, 14, '#ffffff', 'center', true);
        st.hits.push({ x: mx + 24, y: by, w: mw - 48, h: bh, id: 'modal-close' });
      }
      return;
    }

    if (st.modal === 'dex' || st.modal === 'ach') {
      const mw = Math.min(W - 28, 344), mh = Math.min(H - 96, st.modal === 'dex' ? 480 : 528), mx = (W - mw) / 2, my = (H - mh) / 2;
      st.modalRect = { x: mx, y: my, w: mw, h: mh };
      glass(mx, my, mw, mh, 26, '#ffffff');

      // 顶部标签栏：图鉴 | 成就 + 关闭
      const tabY = my + 16, tabW = (mw - 76) / 2, tabH = 34;
      rr(mx + 16, tabY, tabW * 2 + 6, tabH, 17); g.fillStyle = th.soft; g.fill();
      const tabs = [['dex', '捏捏图鉴'], ['ach', '解压成就']];
      tabs.forEach((tb, i) => {
        const tx = mx + 19 + i * tabW, on = st.modal === tb[0];
        if (on) { rr(tx, tabY + 3, tabW, tabH - 6, 14); g.fillStyle = '#ffffff'; g.fill(); }
        text(tb[1], tx + tabW / 2, tabY + tabH / 2, 13, on ? th.accent : th.ink, 'center', true);
        if (tb[0] === 'ach' && readyCount() > 0) {
          g.beginPath(); g.arc(tx + tabW - 14, tabY + 10, 4.5, 0, Math.PI * 2); g.fillStyle = '#ff4d6d'; g.fill();
        }
        st.hits.push({ x: tx, y: tabY, w: tabW, h: tabH, id: 'tab-' + tb[0] });
      });
      rr(mx + mw - 46, tabY, 32, 32, 16); g.fillStyle = th.soft; g.fill();
      text('✕', mx + mw - 30, tabY + 16.5, 14, th.ink, 'center', true);
      st.hits.push({ x: mx + mw - 48, y: tabY - 2, w: 36, h: 36, id: 'modal-close' });

      const topY = tabY + tabH + 16;
      if (st.modal === 'dex') {
        // 图鉴总览卡
        const cardX = mx + 16, cardW = mw - 32;
        rr(cardX, topY, cardW, 92, 18); g.fillStyle = th.soft; g.fill();
        text('已收集 ' + save.unlocked.length + ' / ' + totalToys + ' 只捏捏', cardX + 16, topY + 24, 15, th.ink, 'left', true);
        const pct = Math.round(save.unlocked.length / totalToys * 100);
        text(pct + '%', cardX + cardW - 16, topY + 24, 15, th.accent, 'right', true);
        rr(cardX + 16, topY + 42, cardW - 32, 10, 5); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
        rr(cardX + 16, topY + 42, Math.max(10, Math.round((cardW - 32) * save.unlocked.length / totalToys)), 10, 5); g.fillStyle = th.accent; g.fill();
        const playedN = Object.keys(save.played).length;
        text('已把玩 ' + playedN + ' 只  ·  累计解压 ' + save.squeezeRounds + ' 次  ·  持有 ' + save.coins + ' 金币', cardX + cardW / 2, topY + 72, 11.5, th.sub);

        // 4 大分类收集进度
        let cy = topY + 104;
        for (const sec of sections) {
          const got = sec.toys.filter(t => isUnlocked(t.toy)).length, tot = sec.toys.length;
          rr(cardX, cy, cardW, 54, 15); g.fillStyle = '#faf8fc'; g.fill();
          g.strokeStyle = 'rgba(130,90,140,0.1)'; g.lineWidth = 1; g.stroke();
          text(sec.title, cardX + 14, cy + 19, 14, th.ink, 'left', true);
          text(got + ' / ' + tot, cardX + cardW - 14, cy + 19, 13, th.accent, 'right', true);
          rr(cardX + 14, cy + 34, cardW - 28, 8, 4); g.fillStyle = 'rgba(130,90,140,0.12)'; g.fill();
          if (got > 0) { rr(cardX + 14, cy + 34, Math.max(8, Math.round((cardW - 28) * got / tot)), 8, 4); g.fillStyle = th.dot; g.fill(); }
          cy += 62;
        }
        text('把玩捏捏与完成成就均可免费获得金币解锁图鉴', W / 2, my + mh - 18, 11, th.sub);
      } else {
        // 成就列表（支持上下滑动）
        const listX = mx + 14, listW = mw - 28, listY = topY, listH = mh - (topY - my) - 18;
        const rowH = 62, gapR = 10, contentH = ACHIEVEMENTS.length * (rowH + gapR) - gapR;
        st.achMax = Math.max(0, contentH - listH);
        st.achScroll = Math.max(0, Math.min(st.achMax, st.achScroll));

        g.save();
        g.beginPath(); g.rect(listX - 2, listY, listW + 4, listH); g.clip();
        ACHIEVEMENTS.forEach((a, i) => {
          const ry = listY + i * (rowH + gapR) - st.achScroll;
          if (ry + rowH < listY || ry > listY + listH) return;
          const claimed = save.claimed.includes(a.id), cur = Math.min(a.max, a.cur()), ready = !claimed && cur >= a.max;
          rr(listX, ry, listW, rowH, 16); g.fillStyle = ready ? '#fff8e8' : '#faf8fc'; g.fill();
          g.strokeStyle = ready ? 'rgba(224,154,20,0.4)' : 'rgba(130,90,140,0.1)'; g.lineWidth = 1; g.stroke();

          text(a.title, listX + 14, ry + 20, 14, th.ink, 'left', true);
          text(a.desc + '（' + cur + '/' + a.max + '）', listX + 14, ry + 42, 11, th.sub, 'left');

          const bw = 74, bh = 30, bx = listX + listW - bw - 10, by = ry + (rowH - bh) / 2;
          if (claimed) {
            rr(bx, by, bw, bh, 15); g.fillStyle = 'rgba(130,90,140,0.1)'; g.fill();
            text('已领取', bx + bw / 2, by + bh / 2, 11.5, th.sub, 'center', true);
          } else if (ready) {
            rr(bx, by, bw, bh, 15); g.fillStyle = th.accent; g.fill();
            text('领 +' + a.reward, bx + bw / 2, by + bh / 2, 12, '#ffffff', 'center', true);
            if (by >= listY - 8 && by + bh <= listY + listH + 8) {
              st.hits.push({ x: bx, y: by, w: bw, h: bh, id: 'claim-' + a.id });
            }
          } else {
            rr(bx, by, bw, bh, 15); g.fillStyle = '#fff5da'; g.fill();
            drawCoin(bx + 18, by + bh / 2, 6.5);
            text('+' + a.reward, bx + 31, by + bh / 2 + 0.5, 11.5, '#a96800', 'left', true);
          }
        });
        g.restore();
      }
      return;
    }

    if (st.modal === 'settings') {
      const mw = Math.min(W - 32, 336), mh = 368, mx = (W - mw) / 2, my = (H - mh) / 2;
      st.modalRect = { x: mx, y: my, w: mw, h: mh };
      glass(mx, my, mw, mh, 26, '#ffffff');
      text('游戏设置', W / 2, my + 30, 18, th.ink, 'center', true);
      rr(mx + mw - 46, my + 14, 32, 32, 16); g.fillStyle = th.soft; g.fill();
      text('✕', mx + mw - 30, my + 30.5, 14, th.ink, 'center', true);
      st.hits.push({ x: mx + mw - 48, y: my + 12, w: 36, h: 36, id: 'modal-close' });

      const rx = mx + 18, rw = mw - 36;
      const drawToggleRow = (y, label, on, id) => {
        rr(rx, y, rw, 46, 15); g.fillStyle = '#faf8fc'; g.fill();
        text(label, rx + 16, y + 23.5, 14, th.ink, 'left', true);
        const sw = 50, sh = 26, sx = rx + rw - sw - 12, sy = y + 10;
        rr(sx, sy, sw, sh, 13); g.fillStyle = on ? th.accent : 'rgba(130,90,140,0.22)'; g.fill();
        g.beginPath(); g.arc(on ? sx + sw - 13 : sx + 13, sy + 13, 9.5, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
        st.hits.push({ x: rx, y, w: rw, h: 46, id });
      };

      drawToggleRow(my + 60, '游戏音效', save.sound, 'set-sound');
      drawToggleRow(my + 114, '触感震动', save.vibrate, 'set-vibrate');
      drawToggleRow(my + 168, '操作引导', save.hints, 'set-hints');

      // 背景主题选择
      const ty = my + 222;
      rr(rx, ty, rw, 74, 15); g.fillStyle = '#faf8fc'; g.fill();
      text('背景主题', rx + 16, ty + 20, 14, th.ink, 'left', true);
      const tw = (rw - 32 - 16) / 3;
      THEME_IDS.forEach((tid, i) => {
        const tInfo = THEMES[tid], tx = rx + 16 + i * (tw + 8), by = ty + 37, on = save.theme === tid;
        rr(tx, by, tw, 28, 14); g.fillStyle = tInfo.bg[1]; g.fill();
        g.lineWidth = on ? 2 : 1; g.strokeStyle = on ? tInfo.accent : 'rgba(130,90,140,0.16)'; g.stroke();
        text(tInfo.name, tx + tw / 2, by + 14.5, 12, tInfo.ink, 'center', on);
        st.hits.push({ x: tx, y: by, w: tw, h: 28, id: 'set-theme-' + tid });
      });

      // 开始新游戏按钮
      const resetY = my + 308;
      rr(rx, resetY, rw, 40, 20); g.fillStyle = th.soft; g.fill();
      text('开始新游戏', W / 2, resetY + 20.5, 13.5, th.accent, 'center', true);
      st.hits.push({ x: rx, y: resetY, w: rw, h: 40, id: 'set-reset' });
      return;
    }

    if (st.modal === 'help') {
      const mw = Math.min(W - 36, 330), mh = 296, mx = (W - mw) / 2, my = (H - mh) / 2;
      st.modalRect = { x: mx, y: my, w: mw, h: mh };
      glass(mx, my, mw, mh, 26, '#ffffff');
      text('捏捏解压指南', W / 2, my + 30, 17, th.ink, 'center', true);

      const items = [
        ['👆 戳 / 🤏 捏 / ✋ 压', '点穴、揪脸、铁砂掌，三种手法随便切'],
        ['软硬手感任选', 'Q弹、奶油还是水感？想盘啥脾气你说了算'],
        ['解压攒金币', '使劲揉满进度条就掉金币，解锁更多新捏捏'],
      ];
      let y = my + 58;
      for (const [k, v] of items) {
        rr(mx + 16, y, mw - 32, 52, 14); g.fillStyle = '#faf8fc'; g.fill();
        text(k, mx + 28, y + 17, 13, th.accent, 'left', true);
        const maxC = Math.floor((mw - 56) / 11.5);
        if (v.length <= maxC) {
          text(v, mx + 28, y + 36, 11.5, th.sub, 'left');
        } else {
          text(v.slice(0, maxC), mx + 28, y + 32, 10.8, th.sub, 'left');
          text(v.slice(maxC), mx + 28, y + 45, 10.8, th.sub, 'left');
        }
        y += 58;
      }
      const by = my + mh - 52;
      rr(mx + 44, by, mw - 88, 36, 18); g.fillStyle = th.accent; g.fill();
      text('开捏！', W / 2, by + 18.5, 14, '#ffffff', 'center', true);
      st.hits.push({ x: mx + 44, y: by, w: mw - 88, h: 36, id: 'modal-close' });
    }
  }

  function drawToast() {
    if (!st.toast || Date.now() >= st.toast.until) return;
    g.font = 'bold 13px sans-serif';
    const tw = Math.min(W - 40, g.measureText(st.toast.msg).width + 32), tx = (W - tw) / 2, ty = navTop + navH + 56;
    rr(tx, ty, tw, 34, 17); g.fillStyle = 'rgba(65,42,72,0.88)'; g.fill();
    text(st.toast.msg, W / 2, ty + 17.5, 13, '#ffffff', 'center', true);
  }

  function redraw() {
    g.setTransform(s, 0, 0, s, 0, 0);
    if (st.mode === 'home') drawHome(); else drawPlay();
    drawModal();
    drawToast();
    tex.needsUpdate = true; st.dirty = false;
  }
  const hit = (x, y) => st.hits.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);

  function enter(t) {
    wake(); click('card-' + t.toy);
    st.mode = 'play'; st.toy = t.toy; st.name = t.name; st.modal = null; st.modalToy = null;
    st.showFeel = el('feel').style.display !== 'none';
    save.played[t.toy] = (save.played[t.toy] || 0) + 1;
    persist();
    st.dirty = true;
  }

  function toggleSound() {
    save.sound = !save.sound;
    click('sound');
    persist();
    st.dirty = true;
  }

  function press(id) {
    if (id === 'back') { click('back'); st.mode = 'home'; st.modal = null; st.coinPop = null; }
    else if (id === 'sound') { toggleSound(); return; }
    else if (id === 'help') { st.modal = 'help'; }
    else if (id === 'open-dex') { st.modal = 'dex'; }
    else if (id === 'open-ach') { st.modal = 'ach'; st.achScroll = 0; }
    else if (id === 'open-settings') { st.modal = 'settings'; }
    else if (id === 'modal-close') { st.modal = null; st.modalToy = null; }
    else if (id === 'tab-dex') { st.modal = 'dex'; }
    else if (id === 'tab-ach') { st.modal = 'ach'; st.achScroll = 0; }
    else if (id === 'unlock-ok' && st.modalToy) {
      const t = st.modalToy, price = toyPrice(t.toy);
      if (save.coins >= price && !isUnlocked(t.toy)) {
        save.coins -= price;
        save.unlocked.push(t.toy);
        persist();
        st.modal = null; st.modalToy = null;
        showToast('已解锁「' + t.name + '」，点击即可把玩', 2000);
      }
    } else if (id.startsWith('claim-')) {
      const aid = id.slice(6), a = ACHIEVEMENTS.find(x => x.id === aid);
      if (a && achReady(a)) {
        save.claimed.push(a.id);
        save.coins += a.reward;
        save.totalEarned += a.reward;
        persist();
        showToast('领取成就「' + a.title + '」 +' + a.reward + ' 金币', 1800);
      }
    } else if (id === 'set-sound') { toggleSound(); return; }
    else if (id === 'set-vibrate') { save.vibrate = !save.vibrate; setVibrate(save.vibrate); persist(); }
    else if (id === 'set-hints') { save.hints = !save.hints; setHintStorage(save.hints); persist(); showToast(save.hints ? '已重新开启操作引导' : '已关闭操作引导', 1400); }
    else if (id.startsWith('set-theme-')) { applyTheme(id.slice(10)); persist(); }
    else if (id === 'set-reset') {
      try {
        wx.showModal({
          title: '开始新游戏',
          content: '将重置金币、已解锁图鉴与成就进度，重新开始体验，确定吗？',
          confirmText: '确认开始',
          success: res => {
            if (!res.confirm) return;
            const prevSound = save.sound;
            save = defaultSave();
            if (prevSound !== save.sound) click('sound');
            setVibrate(save.vibrate);
            setHintStorage(true);
            applyTheme(save.theme);
            st.meter = 0; st.lastMeterDraw = 0; st.modal = null;
            persist();
            showToast('已开始新游戏', 1600);
          },
        });
      } catch (e) {}
    } else if (id.startsWith('tool-')) {
      const t = id.slice(5); click(id); st.tool = t;
      if (!save.toolsUsed.includes(t)) { save.toolsUsed.push(t); persist(); }
    } else if (id.startsWith('feel-')) {
      const f = id.slice(5); click(id); st.feel = f;
      if (!save.feelChanged) { save.feelChanged = true; persist(); }
    } else click(id);
    st.dirty = true;
  }

  // ── 触摸事件分发 ──
  let drag = null, modalDrag = null; const uiTouch = new Map();
  function onTouch(type, e) {
    for (const t of e.changedTouches || []) {
      const x = t.clientX ?? t.x ?? t.pageX, y = t.clientY ?? t.y ?? t.pageY, id = t.identifier || 0;

      // 弹窗打开时独占触摸（支持成就列表滚动与点击遮罩关闭）
      if (st.modal) {
        if (type === 'touchstart') {
          if (!modalDrag) modalDrag = { id, y, y0: y, moved: false, h: hit(x, y) };
        } else if (modalDrag && modalDrag.id === id) {
          if (type === 'touchmove') {
            if (st.modal === 'ach' && Math.abs(y - modalDrag.y0) > 6) {
              modalDrag.moved = true;
              st.achScroll = Math.max(0, Math.min(st.achMax, st.achScroll - (y - modalDrag.y)));
              modalDrag.y = y; st.dirty = true;
            }
          } else {
            const d = modalDrag; modalDrag = null;
            if (type === 'touchend' && !d.moved) {
              const curH = hit(x, y);
              if (curH && d.h && curH.id === d.h.id) press(curH.id);
              else if (st.modalRect && (x < st.modalRect.x || x > st.modalRect.x + st.modalRect.w || y < st.modalRect.y || y > st.modalRect.y + st.modalRect.h)) {
                press('modal-close');
              }
            }
          }
        }
        continue;
      }

      if (st.mode === 'home') {
        if (type === 'touchstart') { if (!drag) { drag = { id, y, y0: y, x0: x, t: Date.now(), moved: false, ly: y, lt: Date.now() }; st.vel = 0; } }
        else if (drag && drag.id === id) {
          if (type === 'touchmove') {
            if (Math.abs(y - drag.y0) > 8) drag.moved = true;
            const now = Date.now(); st.scroll = Math.max(0, Math.min(st.max, st.scroll - (y - drag.y)));
            if (now > drag.lt) st.vel = 0.6 * st.vel + 0.4 * (drag.ly - y) / (now - drag.lt) * 16;
            drag.ly = y; drag.lt = now; drag.y = y; st.dirty = true;
          } else {
            const d = drag; drag = null;
            if (type === 'touchend' && !d.moved && Date.now() - d.t < 600) {
              st.vel = 0; const h = hit(x, y);
              if (h && h.id) press(h.id);
              else if (h && h.toy) {
                if (isUnlocked(h.toy.toy)) {
                  try { enter(h.toy); } catch (err) { console.error(err); wx.showModal({ title: '打开失败', content: String(err && err.message || err), showCancel: false }); }
                } else {
                  st.modal = 'unlock'; st.modalToy = h.toy; st.dirty = true;
                }
              }
            } else if (Date.now() - d.lt > 80) st.vel = 0;
          }
        }
        continue;
      }

      if (type === 'touchstart') { const h = hit(x, y); if (h) { uiTouch.set(id, h); continue; } }
      else if (uiTouch.has(id)) {
        if (type !== 'touchmove') { const h = uiTouch.get(id); uiTouch.delete(id); if (type === 'touchend' && hit(x, y) === h) press(h.id); }
        continue;
      }
      lastTouchAt = Date.now();
      gameTouch({ type, changedTouches: [t] });
    }
  }

  // ── 操作提示小手（与网页版共用 window.__hint） ──
  const sprite = (w, h, draw) => {
    const c = canvas2d(); c.width = w * 2; c.height = h * 2; const x = c.getContext('2d'); x.scale(2, 2); draw(x);
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
    const ge = new THREE.PlaneGeometry(1, 1); { const uv = ge.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
    const m = new THREE.Mesh(ge, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    m.frustumCulled = false; m.renderOrder = 1; m.visible = false; m.userData = { w, h }; uiScene.add(m); return m;
  };
  const line = x => { x.strokeStyle = 'rgba(91,70,96,0.5)'; x.lineWidth = 3.5; x.lineCap = x.lineJoin = 'round'; };
  const TW = 68, TH = 58, TX = W / 2 - (TW * 3 + 12) / 2, TY = H - TH - 12 - Math.max(22, safeBottom);
  const hs = {
    arc: sprite(200, 90, x => { line(x); x.beginPath(); x.moveTo(30, 26); x.quadraticCurveTo(100, 60, 170, 26); x.moveTo(34.9, 34.7); x.lineTo(30, 26); x.lineTo(39.9, 24.4); x.moveTo(165.1, 34.7); x.lineTo(170, 26); x.lineTo(160.1, 24.4); x.stroke(); }),
    ring: sprite(80, 80, x => { line(x); x.beginPath(); x.arc(40, 40, 34, 0, 6.2832); x.stroke(); }),
    hand: sprite(48, 48, x => { x.font = '36px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('👆', 24, 26); }),
    pinch: sprite(48, 48, x => { x.font = '36px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🤏', 24, 26); }),
    down: sprite(48, 48, x => { x.font = '36px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('👇', 24, 26); }),
    span: sprite(TW * 2 + 20, 20, x => { const w = TW * 2; line(x); x.beginPath(); x.moveTo(10, 10); x.lineTo(10 + w, 10); x.moveTo(16, 4); x.lineTo(10, 10); x.lineTo(16, 16); x.moveTo(4 + w, 4); x.lineTo(10 + w, 10); x.lineTo(4 + w, 16); x.stroke(); }),
  };
  const put = (m, cx, cy, k, op) => { m.position.set(cx / W * 2 - 1, 1 - cy / H * 2, 0); m.scale.set(m.userData.w * k / W * 2, m.userData.h * k / H * 2, 1); m.material.opacity = op; m.visible = op > 0.01; };
  let hk = '', ht = 0, lastFrameAt = Date.now(), lastPopDraw = 0, lastTouchAt = 0;

  function drawHint() {
    const h = win.__hint, k = save.hints && !st.modal && st.mode === 'play' && h ? h.kind : '', now = Date.now();
    if (k !== hk) { hk = k; ht = now; }
    for (const n in hs) hs[n].visible = false;
    if (!k) return;
    const T = (now - ht) / 1000, a = Math.min(1, T / 0.4);
    if (k === 'rot') {
      const cy = TY - 52 - 62, u = 0.5 - 0.5 * Math.cos(Math.PI * T / 1.5), v = 1 - u;
      put(hs.arc, W / 2, cy, 1, a);
      put(hs.hand, W / 2 - 100 + v * v * 34 + 2 * v * u * 100 + u * u * 166 + 2, cy - 45 + v * v * 28 + 2 * v * u * 60 + u * u * 28 + 17, 1, 0.85 * a);
    } else if (k === 'tool') {
      const u = 0.5 - 0.5 * Math.cos(T * 2.1), x0 = TX + 6 + TW / 2;
      put(hs.span, x0 + TW, TY - 14, 1, a); put(hs.down, x0 + u * TW * 2, TY - 14 - 20, 1, 0.85 * a);
    } else {
      const ph = (T % 1.2) / 1.2;
      put(hs.ring, h.x, h.y, 1.3 - 0.9 * ph, a * Math.min(1, ph / 0.3));
      if (k === 'holdS') put(hs.pinch, h.x, h.y, 1, 0.85 * a); else put(hs.hand, h.x + 2, h.y + 17, 1, 0.85 * a);
      if (h.tool) { const i = ['poke', 'pinch', 'palm'].indexOf(h.tool); put(hs.down, TX + 6 + i * TW + TW / 2, TY - 24 - 5 * Math.sin(T * 6), 1, 0.85 * a); }
    }
  }

  function afterFrame() {
    const now = Date.now(), dt = Math.min(0.05, Math.max(0, (now - lastFrameAt) / 1000));
    lastFrameAt = now;

    if (st.mode === 'home' && !st.modal && !drag && Math.abs(st.vel) > 0.05) {
      st.scroll = Math.max(0, Math.min(st.max, st.scroll + st.vel)); st.vel *= 0.95;
      if (st.scroll <= 0 || st.scroll >= st.max) st.vel = 0; st.dirty = true;
    }

    // 游玩时根据真实捏揉活跃度累积解压条并免费产出金币（仅响应真实触摸后的形变）
    if (st.mode === 'play' && !st.modal && win.__nie) {
      const nie = win.__nie, active = nie.fingers && nie.fingers.length > 0, act = nie.activity || 0;
      if (active || (act > 0.06 && now - lastTouchAt < 1800)) {
        st.meter += Math.min(0.28, (active ? 0.095 : 0) + act * 0.45) * dt;
        if (st.meter >= 1) {
          st.meter -= 1;
          save.coins += 10; save.totalEarned += 10; save.squeezeRounds += 1;
          persist();
          st.coinPop = { text: '+10 金币', until: now + 1200 };
          st.dirty = true; st.lastMeterDraw = st.meter;
        } else if (Math.abs(st.meter - st.lastMeterDraw) >= 0.03) {
          st.dirty = true; st.lastMeterDraw = st.meter;
        }
      }
    }

    if (st.toast && now >= st.toast.until) { st.toast = null; st.dirty = true; }
    if (st.coinPop) {
      if (now >= st.coinPop.until) { st.coinPop = null; st.dirty = true; }
      else if (now - lastPopDraw > 70) { lastPopDraw = now; st.dirty = true; }
    }

    if (st.dirty) redraw();
    drawHint();
    renderer.autoClear = st.mode === 'home';
    renderer.render(uiScene, uiCam);
    renderer.autoClear = true;
  }

  // 供调试/测试与自动化验证使用
  const api = {
    onTouch, afterFrame, hidden, state: st,
    get save() { return save; },
    openModal(m, toyId) {
      if (m === 'unlock') { st.modalToy = allToys.find(x => x.toy === toyId) || allToys.find(x => !isUnlocked(x.toy)); st.modal = st.modalToy ? 'unlock' : null; }
      else { st.modal = m || null; st.modalToy = null; st.achScroll = 0; }
      st.dirty = true;
    },
    press,
    enterToy(id) { const t = allToys.find(x => x.toy === id); if (t) enter(t); },
  };
  win.__ui = api;
  if (typeof GameGlobal !== 'undefined') GameGlobal.__ui = api;
  return api;
}
