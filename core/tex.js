// 程式畫的貼圖：地板、牆面、招牌字。沒有任何圖檔。每張地板貼圖代表 2 × 2 公尺，牆面貼圖代表 2 公尺寬 × 一面牆高。
import * as T from '../vendor/three-kit.js';
import { rng32 } from './util.js';

const cache = new Map();
function make(key, w, h, draw, o = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h, rng32(o.seed || key.length * 7919 + key.charCodeAt(0) * 131));
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = o.data ? T.NoColorSpace : T.SRGBColorSpace; t.anisotropy = 4; cache.set(key, t); return t;
}
const rgb = (c, k = 1) => { const n = parseInt(c.slice(1), 16); return [((n >> 16) & 255) * k, ((n >> 8) & 255) * k, (n & 255) * k]; };
const shade = (c, k) => { const [r, g, b] = rgb(c, k); return `rgb(${Math.min(255, r) | 0},${Math.min(255, g) | 0},${Math.min(255, b) | 0})`; };
// 髒污：一堆半透明的軟圓，疊出不均勻的舊感
function grime(g, w, h, r, n, col = '0,0,0', a = 0.16, size = [20, 120]) { for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, s = size[0] + r() * (size[1] - size[0]), gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(${col},${a * (0.4 + r() * 0.6)})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { g.setTransform(1, 0, 0, 1, ox, oy); g.fillRect(x - s, y - s, s * 2, s * 2); } g.setTransform(1, 0, 0, 1, 0, 0); } }
function speck(g, w, h, r, n, cols, size = [0.5, 2]) { for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; const s = size[0] + r() * (size[1] - size[0]); g.beginPath(); g.ellipse(r() * w, r() * h, s, s * (0.5 + r() * 0.7), r() * 3.14, 0, 6.3); g.fill(); } }
function cracks(g, w, h, r, n, col = 'rgba(0,0,0,.5)') { g.strokeStyle = col; g.lineWidth = 1; for (let i = 0; i < n; i++) { let x = r() * w, y = r() * h, a = r() * 6.3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14 + r() * 20; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); } }

// 地板。回傳 { map, bump, rough }
const FLOORS = {
  // 方塊地磚：n 每邊幾塊、a／b 兩種磚色（一樣就是單色）、grout 縫色
  tile: (o = {}) => { const { n = 4, a = '#8a9b92', b = '#7f9088', grout = '#3c4744', dirt = 0.2, key = 'tile' } = o; return {
    map: make('f-' + key, 512, 512, (g, w, h, r) => { const s = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = shade((i + j) & 1 ? a : b, 0.9 + r() * 0.2); g.fillRect(i * s, j * s, s, s); } grime(g, w, h, r, 46, '20,26,22', dirt, [30, 150]); speck(g, w, h, r, 500, ['rgba(0,0,0,.14)', 'rgba(255,255,255,.06)'], [0.5, 1.6]); g.fillStyle = grout; for (let i = 0; i <= n; i++) { g.fillRect(i * s - 1.5, 0, 3, h); g.fillRect(0, i * s - 1.5, w, 3); } g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.2; for (let i = 0; i < 16; i++) { const x = r() * w, y = r() * h, l = 20 + r() * 60, an = r() * 6.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); } }),
    bump: make('fb-' + key, 256, 256, (g, w, h, r) => { g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, w, h); speck(g, w, h, r, 900, ['rgba(255,255,255,.12)', 'rgba(0,0,0,.12)'], [0.5, 1.5]); const s = w / n; g.fillStyle = '#303030'; for (let i = 0; i <= n; i++) { g.fillRect(i * s - 1.5, 0, 3, h); g.fillRect(0, i * s - 1.5, w, 3); } }, { data: true }), rough: o.rough ?? 0.42, bs: 0.035 }; },
  // 磨石子：台灣老學校、老房子的地板
  terrazzo: (o = {}) => { const { base = '#7d8480', key = 'terrazzo' } = o; return {
    map: make('f-' + key, 512, 512, (g, w, h, r) => { g.fillStyle = base; g.fillRect(0, 0, w, h); speck(g, w, h, r, 5200, ['#d9d6c8', '#2b2e2c', '#a8a08a', '#6b4b3a', '#cfc9b0', '#3f4a48', '#b9b4a2'], [0.8, 3.4]); grime(g, w, h, r, 34, '10,14,12', 0.2, [30, 140]); g.fillStyle = '#8f7a3e'; for (let i = 0; i <= 2; i++) { g.fillRect(i * 256 - 1, 0, 2.5, h); g.fillRect(0, i * 256 - 1, w, 2.5); } }),
    bump: make('fb-' + key, 128, 128, (g, w, h, r) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); speck(g, w, h, r, 700, ['rgba(255,255,255,.1)', 'rgba(0,0,0,.1)'], [0.5, 1.5]); }, { data: true }), rough: 0.3, bs: 0.012 }; },
  // 木地板：長條木板
  wood: (o = {}) => { const { a = '#5a3d28', key = 'wood', pw = 32 } = o; return {
    map: make('f-' + key, 512, 512, (g, w, h, r) => { for (let y = 0, j = 0; y < h; y += pw, j++) { let x = -r() * 200; while (x < w) { const l = 160 + r() * 220; g.fillStyle = shade(a, 0.78 + r() * 0.4); g.fillRect(x, y, l, pw); g.strokeStyle = 'rgba(20,10,4,.22)'; g.lineWidth = 1; for (let k = 0; k < 5; k++) { const yy = y + 3 + r() * (pw - 6); g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + l * 0.3, yy + (r() - 0.5) * 6, x + l * 0.6, yy + (r() - 0.5) * 6, x + l, yy + (r() - 0.5) * 4); g.stroke(); } g.fillStyle = 'rgba(8,4,2,.75)'; g.fillRect(x + l - 1, y, 2, pw); x += l; } g.fillStyle = 'rgba(8,4,2,.75)'; g.fillRect(0, y - 1, w, 2); } grime(g, w, h, r, 30, '6,3,2', 0.22, [30, 130]); }),
    bump: make('fb-' + key, 256, 256, (g, w, h, r) => { g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, w, h); const p = pw / 2; g.fillStyle = '#202020'; for (let y = 0; y < h; y += p) g.fillRect(0, y - 1, w, 2); speck(g, w, h, r, 500, ['rgba(0,0,0,.1)'], [0.5, 6]); }, { data: true }), rough: o.rough ?? 0.55, bs: 0.03 }; },
  // 水泥：斑駁、有裂痕
  concrete: (o = {}) => { const { base = '#5d605c', key = 'concrete' } = o; return {
    map: make('f-' + key, 512, 512, (g, w, h, r) => { g.fillStyle = base; g.fillRect(0, 0, w, h); grime(g, w, h, r, 70, '0,0,0', 0.2, [40, 190]); grime(g, w, h, r, 40, '255,255,255', 0.07, [30, 120]); speck(g, w, h, r, 2600, ['rgba(0,0,0,.2)', 'rgba(255,255,255,.08)'], [0.4, 1.6]); cracks(g, w, h, r, 5); }),
    bump: make('fb-' + key, 256, 256, (g, w, h, r) => { g.fillStyle = '#909090'; g.fillRect(0, 0, w, h); speck(g, w, h, r, 2200, ['rgba(255,255,255,.14)', 'rgba(0,0,0,.16)'], [0.5, 2.5]); cracks(g, w, h, r, 4, 'rgba(0,0,0,.8)'); }, { data: true }), rough: 0.85, bs: 0.03 }; },
  // 紅磚地：三合院的埕
  brick: (o = {}) => { const { a = '#8c4a34', key = 'brick' } = o; return {
    map: make('f-' + key, 512, 512, (g, w, h, r) => { g.fillStyle = '#4a4038'; g.fillRect(0, 0, w, h); const bw = 64, bh = 32; for (let j = 0; j < h / bh; j++) for (let i = -1; i < w / bw + 1; i++) { g.fillStyle = shade(a, 0.7 + r() * 0.55); g.fillRect(i * bw + (j & 1 ? bw / 2 : 0) + 1.5, j * bh + 1.5, bw - 3, bh - 3); } grime(g, w, h, r, 40, '12,30,12', 0.24, [30, 110]); grime(g, w, h, r, 40, '0,0,0', 0.2, [30, 150]); speck(g, w, h, r, 1500, ['rgba(0,0,0,.2)', 'rgba(255,220,200,.08)'], [0.5, 1.8]); }),
    bump: make('fb-' + key, 256, 256, (g, w, h, r) => { g.fillStyle = '#202020'; g.fillRect(0, 0, w, h); const bw = 32, bh = 16; for (let j = 0; j < h / bh; j++) for (let i = -1; i < w / bw + 1; i++) { g.fillStyle = shade('#b0b0b0', 0.8 + r() * 0.3); g.fillRect(i * bw + (j & 1 ? bw / 2 : 0) + 1, j * bh + 1, bw - 2, bh - 2); } }, { data: true }), rough: 0.8, bs: 0.045 }; },
  // 泥土地、草地
  dirt: (o = {}) => { const { base = '#3d352b', key = 'dirt', tuft = null } = o; return {
    map: make('f-' + key, 512, 512, (g, w, h, r) => { g.fillStyle = base; g.fillRect(0, 0, w, h); grime(g, w, h, r, 80, '0,0,0', 0.22, [30, 160]); grime(g, w, h, r, 50, '120,100,70', 0.1, [20, 100]); speck(g, w, h, r, 3600, ['rgba(0,0,0,.25)', 'rgba(160,140,110,.14)', 'rgba(90,80,60,.3)'], [0.6, 2.8]); if (tuft) { g.strokeStyle = tuft; g.lineWidth = 1.3; for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h; g.globalAlpha = 0.3 + r() * 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 5, y - 3 - r() * 7); g.stroke(); } g.globalAlpha = 1; } }),
    bump: make('fb-' + key, 256, 256, (g, w, h, r) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); speck(g, w, h, r, 2600, ['rgba(255,255,255,.2)', 'rgba(0,0,0,.2)'], [0.6, 3.5]); }, { data: true }), rough: 0.95, bs: 0.05 }; },
};
// 各區域用哪一種地板
export const FLOOR_STYLE = {
  tile: () => FLOORS.tile(), tilew: () => FLOORS.tile({ n: 8, a: '#b9c2bd', b: '#b2bcb6', grout: '#59625f', key: 'tilew', rough: 0.3 }), tileg: () => FLOORS.tile({ n: 4, a: '#6f8b80', b: '#5f7a70', grout: '#2e3a36', key: 'tileg', dirt: 0.26 }),
  tiled: () => FLOORS.tile({ n: 4, a: '#4d5557', b: '#444b4d', grout: '#1c2021', key: 'tiled', dirt: 0.3, rough: 0.34 }), check: () => FLOORS.tile({ n: 4, a: '#9aa39c', b: '#3f4a48', grout: '#2a302e', key: 'check', dirt: 0.22 }),
  terrazzo: () => FLOORS.terrazzo(), terrazzor: () => FLOORS.terrazzo({ base: '#7a5a52', key: 'terrazzor' }), wood: () => FLOORS.wood(), woodd: () => FLOORS.wood({ a: '#3c2618', key: 'woodd' }), woodl: () => FLOORS.wood({ a: '#7a5a38', key: 'woodl', rough: 0.45 }),
  concrete: () => FLOORS.concrete(), brick: () => FLOORS.brick(), claytile: () => FLOORS.tile({ n: 6, a: '#8f5038', b: '#84462f', grout: '#3a2a22', key: 'clay', dirt: 0.3, rough: 0.7 }),
  dirt: () => FLOORS.dirt(), grass: () => FLOORS.dirt({ base: '#27321f', key: 'grass', tuft: '#4d6a34' }), track: () => FLOORS.concrete({ base: '#6a3a30', key: 'track' }),
  // 第二批六張地圖
  train: () => FLOORS.concrete({ base: '#3b424a', key: 'train' }), plat: () => FLOORS.terrazzo({ base: '#8b8d86', key: 'plat' }), metro: () => FLOORS.tile({ n: 3, a: '#a9aba3', b: '#a2a49c', grout: '#55584f', key: 'metro', dirt: 0.24, rough: 0.4 }),
  mall: () => FLOORS.tile({ n: 2, a: '#c5c0b4', b: '#bdb8ac', grout: '#7a766c', key: 'mall', dirt: 0.14, rough: 0.22 }), carpet: () => FLOORS.concrete({ base: '#4a2f33', key: 'carpet' }), carpetb: () => FLOORS.concrete({ base: '#2f3a4a', key: 'carpetb' }),
  lino: () => FLOORS.tile({ n: 5, a: '#7c8f8a', b: '#74867f', grout: '#4d5a56', key: 'lino', dirt: 0.2 }), snow: () => FLOORS.dirt({ base: '#aab4bd', key: 'snow' }), rock: () => FLOORS.dirt({ base: '#35332f', key: 'rock' }), gravel: () => FLOORS.dirt({ base: '#4a4843', key: 'gravel' }),
  marbled: () => FLOORS.terrazzo({ base: '#5b5f63', key: 'marbled' }), plank: () => FLOORS.wood({ a: '#4a3a2a', key: 'plank', pw: 48 }),
};

// 一塊不規則的斑（剝落的漆、污漬的輪廓）：繞一圈、半徑亂跳的多邊形
function blob(g, x, y, R, r, n = 14, jag = 0.45) { g.beginPath(); const a0 = r() * 6.3; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283, rr = R * (1 - jag + r() * jag * 2); if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8); } g.closePath(); }
// 牆面：下半截油漆、上半截白牆是台灣老醫院、老學校的樣子。v = 0 是牆腳。一張貼圖代表 4 公尺寬，舊得很徹底：漆一塊一塊地掉、牆腳和天花板邊長霉、釘子和管線下面拖著鏽水
function wallTex(key, o) {
  const { top = '#c9cdbf', low = '#6f9c8b', band = 0.55, line = '#2d4a40', brick = 0, panel = 0, tiles = 0, dirty = 0.22, peel = 1, under = '#6b665a' } = o;
  return make('w-' + key, 1024, 256, (g, w, h, r) => {
    g.fillStyle = top; g.fillRect(0, 0, w, h); const y0 = h * (1 - band);
    if (tiles) { const s = 32; for (let j = 0; j < h / s; j++) for (let i = 0; i < w / s; i++) { g.fillStyle = shade(top, 0.86 + r() * 0.2); g.fillRect(i * s + 1, j * s + 1, s - 2, s - 2); if (r() < 0.05) { g.fillStyle = 'rgba(30,34,30,.75)'; g.fillRect(i * s + 1, j * s + 1, s - 2, s - 2); } } g.fillStyle = 'rgba(30,38,34,.75)'; for (let i = 0; i <= w / s; i++) g.fillRect(i * s - 1, 0, 2, h); for (let j = 0; j <= h / s; j++) g.fillRect(0, j * s - 1, w, 2); }
    if (band > 0 && !brick && !panel) { g.fillStyle = low; g.fillRect(0, y0, w, h - y0); g.fillStyle = line; g.fillRect(0, y0 - 3, w, 6); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, y0 + 6, w, 10); }
    if (brick) { g.fillStyle = '#4a4038'; g.fillRect(0, y0, w, h - y0); const bw = 64, bh = 22; for (let j = 0; j * bh < h - y0 + bh; j++) for (let i = -1; i < w / bw + 1; i++) { g.fillStyle = shade(low, 0.6 + r() * 0.55); g.fillRect(i * bw + (j & 1 ? bw / 2 : 0) + 1.5, y0 + j * bh + 1.5, bw - 3, bh - 3); } g.fillStyle = top; for (let i = 0; i < 52; i++) { const x = r() * w; g.beginPath(); g.ellipse(x, y0 + r() * 12, 20 + r() * 50, 6 + r() * 16, 0, 0, 6.3); g.fill(); } }
    if (panel) { g.fillStyle = low; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 64) { g.fillStyle = shade(low, 0.75 + r() * 0.4); g.fillRect(x + 2, 0, 60, h); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x, 0, 2, h); } g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, h * 0.62, w, 5); }
    grime(g, w, h, r, 90, '18,22,16', dirty, [20, 100]); grime(g, w, h, r, 40, '60,40,20', dirty * 0.8, [20, 90]);
    // 剝落的漆：露出底下的灰泥。上緣一道亮邊（翹起來的漆皮）、下緣一道影子
    if (peel && !brick && !panel && !tiles) for (let i = 0; i < 22 * peel; i++) { const x = r() * w, y = r() < 0.6 ? h * (0.45 + r() * 0.5) : r() * h * 0.5, R = 8 + r() * r() * 46; for (const ox of [0, w, -w]) { g.save(); g.translate(ox, 0); blob(g, x, y + 1.5, R, r); g.fillStyle = 'rgba(0,0,0,.4)'; g.fill(); blob(g, x, y - 1.2, R, r); g.fillStyle = 'rgba(255,255,250,.3)'; g.fill(); blob(g, x, y, R * 0.97, r); g.fillStyle = shade(under, 0.75 + r() * 0.4); g.fill(); g.clip(); g.fillStyle = 'rgba(0,0,0,.16)'; for (let k = 0; k < 14; k++) g.fillRect(x - R + r() * R * 2, y - R + r() * R * 2, 2 + r() * 5, 1 + r() * 3); g.restore(); } }
    if ((brick || panel) && peel) for (let i = 0; i < 10; i++) { const x = r() * w, y = r() * h, R = 10 + r() * 30; blob(g, x, y, R, r); g.fillStyle = 'rgba(0,0,0,.28)'; g.fill(); }
    // 霉：牆腳、天花板邊、和幾處滲水的地方，密密的小黑點
    const mould = (cx, cy, R, n) => { for (let k = 0; k < n; k++) { const a = r() * 6.3, d = R * Math.sqrt(r()) * (0.4 + r() * 0.6), x = cx + Math.cos(a) * d * 1.6, y = cy + Math.sin(a) * d * 0.7; g.fillStyle = `rgba(${14 + r() * 16 | 0},${22 + r() * 16 | 0},${12 + r() * 10 | 0},${0.25 + r() * 0.5})`; g.beginPath(); g.arc(x, y, 0.6 + r() * 2.2, 0, 6.3); g.fill(); } };
    for (let i = 0; i < 18; i++) { const x = r() * w, top2 = r() < 0.35; mould(x, top2 ? 6 + r() * 18 : h - 14 - r() * 40, 26 + r() * 40, 260); mould(x + w, top2 ? 6 : h - 20, 30, 120); mould(x - w, top2 ? 6 : h - 20, 30, 120); } grime(g, w, h, r, 26, '10,18,8', dirty * 1.3, [16, 60]);
    for (let i = 0; i < 30; i++) { const x = r() * w, y = r() * h * 0.5, l = 40 + r() * 190, rust = r() < 0.4, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, rust ? `rgba(86,44,18,${0.25 + r() * 0.3})` : `rgba(26,30,20,${0.14 + r() * 0.26})`); gr.addColorStop(1, 'rgba(30,34,24,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + r() * (rust ? 5 : 12), l); if (rust) { g.fillStyle = 'rgba(30,20,12,.8)'; g.fillRect(x, y - 2, 4, 4); } } // 從上面流下來的水痕、釘子拖下來的鏽
    const gr = g.createLinearGradient(0, h - 60, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.62)'); g.fillStyle = gr; g.fillRect(0, h - 60, w, 60); g.fillStyle = 'rgba(12,14,12,.8)'; g.fillRect(0, h - 12, w, 12); // 牆腳的積垢和踢腳板
    const g2 = g.createLinearGradient(0, 0, 0, 30); g2.addColorStop(0, 'rgba(0,0,0,.4)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = g2; g.fillRect(0, 0, w, 30);
    cracks(g, w, h, r, 7, 'rgba(0,0,0,.34)');
  });
}
export const WALL_STYLE = {
  hosp: () => wallTex('hosp', {}), hospw: () => wallTex('hospw', { top: '#c4cac4', low: '#9fb3ae', line: '#5b6f6a' }), hospt: () => wallTex('hospt', { top: '#aeb8b4', band: 0, tiles: 1 }), steel: () => wallTex('steel', { top: '#6e777a', low: '#586063', line: '#2a2f31', band: 0.4, dirty: 0.3 }),
  bare: () => wallTex('bare', { top: '#6a6c66', band: 0, dirty: 0.34 }), office: () => wallTex('office', { top: '#b8ad98', low: '#4a2f20', panel: 1, band: 1 }),
  school: () => wallTex('school', { top: '#cfcbb8', low: '#7ea7a4', line: '#33504e' }), schoolg: () => wallTex('schoolg', { top: '#cfcbb8', low: '#8aa37a', line: '#3a4f30' }), schoolt: () => wallTex('schoolt', { top: '#b5bdb8', band: 0, tiles: 1 }),
  house: () => wallTex('house', { top: '#b9b3a3', low: '#8c4a34', brick: 1, band: 0.42, dirty: 0.3 }), brickw: () => wallTex('brickw', { top: '#8c4a34', low: '#8c4a34', brick: 1, band: 1, dirty: 0.3 }), plaster: () => wallTex('plaster', { top: '#aaa392', band: 0, dirty: 0.36 }), woodw: () => wallTex('woodw', { top: '#3a271b', low: '#3a271b', panel: 1, band: 1 }),
  metro: () => wallTex('metro', { top: '#bfc3bc', low: '#2f5d8a', line: '#1c3550', band: 0.28, dirty: 0.2 }), train: () => wallTex('train', { top: '#9aa3a8', low: '#6f7a80', line: '#3b4347', band: 0.45, dirty: 0.2, peel: 0.2 }),
  mall: () => wallTex('mall', { top: '#cfcac0', low: '#3a3632', line: '#8a7a50', band: 0.18, dirty: 0.14, peel: 0.3 }), outpost: () => wallTex('outpost', { top: '#9aa59c', low: '#56655c', line: '#2f3a34', band: 0.5, dirty: 0.3 }),
  parlor: () => wallTex('parlor', { top: '#c5c1b5', low: '#6d6258', line: '#3a332c', band: 0.4, dirty: 0.2, peel: 0.5 }), rock: () => wallTex('rock', { top: '#3a3833', band: 0, dirty: 0.5, peel: 0 }),
  timber: () => wallTex('timber', { top: '#4a3524', low: '#4a3524', panel: 1, band: 1 }), forest: () => wallTex('forest', { top: '#1c2619', band: 0, dirty: 0.5, peel: 0 }),
};
export const EXTERIOR = () => wallTex('ext', { top: '#3d403c', band: 0, dirty: 0.4 });

// 有字的牌子：門牌、標語、春聯、黑板。回傳貼圖；lines 是一行一行的字
export function signTex(key, w, h, o) {
  const { bg = '#1f4a3c', fg = '#e9efe6', lines = [], font = 'serif', vertical = false, border = null, size = 0.5, deco = null } = o;
  return make('s-' + key, w, h, (g, W, H, r) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H); if (border) { g.strokeStyle = border; g.lineWidth = Math.max(3, H * 0.04); g.strokeRect(g.lineWidth, g.lineWidth, W - g.lineWidth * 2, H - g.lineWidth * 2); }
    deco?.(g, W, H, r); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const fam = font === 'serif' ? '"WYC Serif", "Noto Serif TC", "Songti TC", serif' : '"Noto Sans TC", "PingFang TC", sans-serif';
    if (vertical) { const chars = [...lines.join('')], s = Math.min(W * 0.78, (H * 0.92) / chars.length); g.font = `900 ${s}px ${fam}`; chars.forEach((ch, i) => g.fillText(ch, W / 2, H * 0.04 + s * (i + 0.5) + (H * 0.92 - s * chars.length) / 2)); }
    else { const n = lines.length, s = Math.min((H * size * 1.6) / n, (W * 0.92) / Math.max(1, ...lines.map(l => [...l].length * 1.02))); g.font = `900 ${s}px ${fam}`; lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (n - 1) / 2) * s * 1.2)); }
    grime(g, W, H, r, 10, '0,0,0', 0.25, [10, 60]);
  }, { seed: o.seed });
}
// 柔邊圓點：光暈、灰塵、鬼火用
export const dotTex = () => make('dot', 64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });

// 貼在牆上、地上的髒東西（每一處都不一樣，不像貼圖會重複）：血、霉、水漬、抓痕、燻黑。一張大圖 4 × 2 格，每格 512
// 0 一灘乾掉的血｜1 拖行的血痕（往 +x 拖）｜2 牆上的血手印｜3 噴濺｜4 霉斑｜5 水漬｜6 抓痕｜7 燻黑
export const DECAL = { pool: 0, drag: 1, hand: 2, splat: 3, mould: 4, leak: 5, scratch: 6, soot: 7 };
export const decalAtlas = () => make('decals', 2048, 1024, (g, W, H, r) => {
  const S = 512, cell = (i, f) => { g.save(); g.translate((i % 4) * S, ((i / 4) | 0) * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); f(); g.restore(); }, B = (a, k = 1) => `rgba(${(34 + r() * 26) * k | 0},${(3 + r() * 5) * k | 0},${(3 + r() * 4) * k | 0},${a})`;
  const soft = (x, y, R, rgb, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.55, `rgba(${rgb},${a * 0.7})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); };
  cell(0, () => { for (let k = 0; k < 26; k++) { const a = r() * 6.3, d = r() * 70; blob(g, 256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 50 + r() * 70, r, 16, 0.3); g.fillStyle = B(0.55); g.fill(); } for (let k = 0; k < 8; k++) { blob(g, 256 + (r() - 0.5) * 90, 256 + (r() - 0.5) * 90, 40 + r() * 50, r, 14, 0.3); g.fillStyle = 'rgba(12,1,1,.5)'; g.fill(); } for (let k = 0; k < 70; k++) { const a = r() * 6.3, d = 120 + r() * r() * 120; g.fillStyle = B(0.5 + r() * 0.4); g.beginPath(); g.ellipse(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 1.5 + r() * 7, 1.5 + r() * 5, a, 0, 6.3); g.fill(); } });
  cell(1, () => { for (let k = 0; k < 12; k++) { blob(g, 70 + r() * 40, 256 + (r() - 0.5) * 70, 30 + r() * 40, r, 14, 0.3); g.fillStyle = B(0.5); g.fill(); } for (let k = 0; k < 46; k++) { let x = 60 + r() * 60, y = 256 + (r() - 0.5) * 150; const wd = 3 + r() * r() * 30, len = 200 + r() * 240, a0 = 0.2 + r() * 0.5, dy = (r() - 0.5) * 0.5; g.lineCap = 'round'; for (let q = 0; q < 24; q++) { const nx = x + len / 24, ny = y + dy * 8 + Math.sin(q * 0.5 + k) * 2.5, al = a0 * (1 - q / 24) ** 1.4 * (r() < 0.12 ? 0.2 : 1); g.strokeStyle = B(al); g.lineWidth = wd * (1 - q / 40); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; } } });
  cell(2, () => { const hand = (x, y, rot, a) => { g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = B(a); g.beginPath(); g.ellipse(0, 0, 30, 36, 0, 0, 6.3); g.fill(); for (const [fx, fl, fa] of [[-26, 44, -0.28], [-10, 56, -0.08], [6, 60, 0.05], [21, 52, 0.2]]) { g.save(); g.translate(fx, -30); g.rotate(fa); g.beginPath(); g.ellipse(0, -fl / 2, 7, fl / 2, 0, 0, 6.3); g.fill(); g.restore(); } g.save(); g.translate(34, 4); g.rotate(1.1); g.beginPath(); g.ellipse(0, -18, 8, 24, 0, 0, 6.3); g.fill(); g.restore(); g.restore(); };
    hand(170, 150, -0.2, 0.8); hand(330, 190, 0.25, 0.7); for (const [hx, hy] of [[170, 150], [330, 190]]) for (let k = 0; k < 9; k++) { const x = hx - 34 + r() * 68, l = 120 + r() * 200, gr = g.createLinearGradient(0, hy, 0, hy + l); gr.addColorStop(0, B(0.6)); gr.addColorStop(1, B(0)); g.fillStyle = gr; g.fillRect(x, hy - 10, 4 + r() * 12, l); } for (let k = 0; k < 40; k++) { g.fillStyle = B(0.6); g.beginPath(); g.arc(90 + r() * 330, 70 + r() * 250, 1 + r() * 4, 0, 6.3); g.fill(); } });
  cell(3, () => { for (let k = 0; k < 420; k++) { const a = -1.9 + (r() - 0.5) * 2.2, d = 20 + r() * r() * 230, x = 256 + Math.cos(a) * d, y = 330 + Math.sin(a) * d * 0.9, s = (1.5 + r() * 9) * (1 - d / 330); g.fillStyle = B(0.5 + r() * 0.45); g.beginPath(); g.ellipse(x, y, Math.max(0.8, s * 0.6), Math.max(1, s * 1.6), a + 1.57, 0, 6.3); g.fill(); if (s > 5 && r() < 0.5) { const l = 30 + r() * 110, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, B(0.7)); gr.addColorStop(1, B(0)); g.fillStyle = gr; g.fillRect(x - 1.5, y, 3, l); } } for (let k = 0; k < 10; k++) { blob(g, 256 + (r() - 0.5) * 80, 330 + (r() - 0.5) * 50, 16 + r() * 26, r, 12, 0.35); g.fillStyle = B(0.55); g.fill(); } });
  cell(4, () => { for (let k = 0; k < 40; k++) soft(256 + (r() - 0.5) * 300, 256 + (r() - 0.5) * 300, 40 + r() * 80, '14,22,10', 0.1 + r() * 0.12); for (let k = 0; k < 5200; k++) { const a = r() * 6.3, d = 210 * Math.sqrt(r()) * (0.3 + r() * 0.7), x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d; g.fillStyle = `rgba(${8 + r() * 14 | 0},${16 + r() * 16 | 0},${8 + r() * 8 | 0},${(0.3 + r() * 0.6) * (1 - d / 240)})`; g.beginPath(); g.arc(x, y, 0.7 + r() * 3, 0, 6.3); g.fill(); } });
  cell(5, () => { for (let q = 0; q < 4; q++) { const R = 200 - q * 42, x = 256 + (r() - 0.5) * 30, y = 250 + (r() - 0.5) * 30; blob(g, x, y, R, r, 22, 0.16); g.fillStyle = `rgba(74,54,26,${0.1 + q * 0.03})`; g.fill(); g.strokeStyle = `rgba(48,32,14,${0.3 + r() * 0.2})`; g.lineWidth = 2 + r() * 3; g.stroke(); } for (let k = 0; k < 12; k++) { const x = 130 + r() * 250, l = 60 + r() * 130, gr = g.createLinearGradient(0, 380, 0, 380 + l); gr.addColorStop(0, 'rgba(60,42,20,.35)'); gr.addColorStop(1, 'rgba(60,42,20,0)'); g.fillStyle = gr; g.fillRect(x, 370, 3 + r() * 9, l); } });
  cell(6, () => { for (let k = 0; k < 5; k++) { let x = 120 + k * 58 + r() * 14, y = 60 + r() * 40; const len = 300 + r() * 90, sl = 0.22 + r() * 0.08; for (let q = 0; q < 40; q++) { const t = q / 40, wd = (5 + r() * 2) * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.06)), nx = x + sl * len / 40 + Math.sin(q * 0.4 + k) * 0.6, ny = y + len / 40; g.lineCap = 'round'; g.strokeStyle = 'rgba(8,6,5,.85)'; g.lineWidth = wd + 3; g.beginPath(); g.moveTo(x + 1.5, y + 1); g.lineTo(nx + 1.5, ny + 1); g.stroke(); g.strokeStyle = `rgba(${150 + r() * 40 | 0},${140 + r() * 40 | 0},${120 + r() * 30 | 0},.8)`; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; } } });
  cell(7, () => { for (let k = 0; k < 60; k++) { const y = 480 - r() * r() * 420, x = 256 + (r() - 0.5) * (60 + (480 - y) * 0.5); soft(x, y, 30 + r() * 70, '6,6,5', 0.1 + r() * 0.14); } });
}, { seed: 4242 });
