// 寫實角色：讀「烤好的角色檔」（tools/mh/bake.py 用 MakeHuman 的 CC0 素材做的），變成有骨架、會動的網格。
// 一個角色檔＝一個合併好的網格（皮膚、衣服、鞋、頭髮…）＋一張拼好的貼圖＋ 51 根骨頭。同一個角色檔可以生出很多個身體，共用幾何和貼圖。
//
// 擺姿勢的方式：每根骨頭給一個「在模型座標裡的轉動」（x 是左右軸：正的往後倒／彎膝蓋；y 是轉身；z 是往旁邊倒），
// 而且是從「標準站姿」算起——手臂垂在身體兩側、拇指朝前、腿直直往下。素材原本的姿勢是雙手張開的，這裡會自動換算。
import * as T from '../vendor/three-kit.js';
import { detail } from './detail.js';

const CACHE = new Map(), DOWN = new T.Vector3(0, -1, 0), _v = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler();
let BASE = new URL('../assets/chars/', import.meta.url).href, TEXMAX = 2048; // 照這支程式自己的位置去找，頁面放在哪一層都找得到
// 作品頁版（tools/artifact.mjs）會把這一行改成 true：角色檔改包成 .js（裡面是 base64）。因為作品頁把 .bin 當成「下載檔」，拿公開連結進來的人抓不到
const PACKED = false;
async function bytes(name) {
  if (PACKED) { const s = (await import(BASE + name + '.bin.js')).default, bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  const res = await fetch(BASE + name + '.bin'); if (!res.ok) throw new Error('讀不到角色 ' + name); return res.arrayBuffer();
}
export function charConfig(o) { if (o.base) BASE = o.base; if (o.tex) TEXMAX = o.tex; }

function texture(url, srgb) {
  return new Promise((ok, no) => new T.TextureLoader().load(url, t => {
    if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.flipY = true;
    const im = t.image; if (im && im.width > TEXMAX) { const c = document.createElement('canvas'); c.width = c.height = TEXMAX; c.getContext('2d').drawImage(im, 0, 0, TEXMAX, TEXMAX); t.image = c; } // 低畫質：貼圖縮小，省顯示卡記憶體
    ok(t);
  }, undefined, () => no(new Error('讀不到貼圖 ' + url))));
}

// 讀一個角色檔。回傳的東西會留在快取裡，之後 new Rig(name) 直接用
export async function loadChar(name) {
  if (CACHE.has(name)) return CACHE.get(name);
  const job = (async () => {
    const buf = await bytes(name), dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x31435957) throw new Error('角色檔格式不對 ' + name); const hl = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), o0 = 8 + hl;
    const A = { '<f4': Float32Array, '|i1': Int8Array, '<u2': Uint16Array, '|u1': Uint8Array, '<u4': Uint32Array }, arr = k => { const [off, len, dt] = head.bufs[k], C = A[dt]; return new C(buf, o0 + off, len / C.BYTES_PER_ELEMENT); };
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(arr('pos'), 3)); g.setAttribute('normal', new T.BufferAttribute(arr('nrm'), 3, true)); g.setAttribute('uv', new T.BufferAttribute(arr('uv'), 2, true));
    g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(arr('si')), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(arr('sw'), 4, true)); g.setAttribute('ro', new T.BufferAttribute(arr('ro'), 1, true)); g.setIndex(new T.BufferAttribute(arr('idx'), 1)); const n = head.v, opt = k => g.setAttribute(k, new T.BufferAttribute(head.bufs[k] ? arr(k) : new Uint8Array(n), 1, true)); opt('tm'); opt('glow');
    head.groups.forEach(([s, c], i) => { if (c) g.addGroup(s, c, i); }); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.6;
    const [map, alpha, normal] = await Promise.all([texture(BASE + name + '.jpg', true), texture(BASE + name + '_a.png'), texture(BASE + name + '_n.jpg')]);
    // 每根骨頭的「標準站姿」修正：把素材裡張開的手、微開的腿，轉成垂下來的
    const B = head.bones, idx = Object.fromEntries(B.map((b, i) => [b.n, i])), H = B.map(b => new T.Vector3(...b.h)), F = B.map(() => new T.Quaternion()), dir = (a, b) => _v.copy(H[idx[b]]).sub(H[idx[a]]).normalize().clone();
    for (const s of 'LR') {
      const up = idx[`upperarm01.${s}`], lo = idx[`lowerarm01.${s}`], wr = idx[`wrist.${s}`], f1 = new T.Quaternion().setFromUnitVectors(dir(`upperarm01.${s}`, `lowerarm01.${s}`), DOWN), f2 = new T.Quaternion().setFromUnitVectors(dir(`lowerarm01.${s}`, `wrist.${s}`).applyQuaternion(f1), DOWN).multiply(f1), f3 = new T.Quaternion().setFromUnitVectors(dir(`wrist.${s}`, `finger3-1.${s}`).applyQuaternion(f2), DOWN).multiply(f2);
      const th = dir(`wrist.${s}`, `finger1-2.${s}`).applyQuaternion(f3), roll = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.atan2(th.x, th.z)); // 繞著手臂轉到拇指朝前
      F[up].copy(roll).multiply(f1); F[lo].copy(roll).multiply(f2); F[wr].copy(roll).multiply(f3); for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) F[idx[`finger${f}-${j}.${s}`]].copy(F[wr]);
      const g1 = new T.Quaternion().setFromUnitVectors(dir(`upperleg01.${s}`, `lowerleg01.${s}`), DOWN), g2 = new T.Quaternion().setFromUnitVectors(dir(`lowerleg01.${s}`, `foot.${s}`).applyQuaternion(g1), DOWN).multiply(g1);
      F[idx[`upperleg01.${s}`]].copy(g1); F[idx[`lowerleg01.${s}`]].copy(g2); F[idx[`foot.${s}`]].copy(g2);
    }
    const d = (a, b) => H[idx[a]].distanceTo(H[idx[b]]), dim = { thigh: d('upperleg01.L', 'lowerleg01.L'), shin: d('lowerleg01.L', 'foot.L'), ankle: H[idx['foot.L']].y, hip: H[idx['upperleg01.L']].y, hipX: H[idx['upperleg01.L']].x, root: H[0].y, upper: d('upperarm01.L', 'lowerarm01.L'), fore: d('lowerarm01.L', 'wrist.L'), hand: d('wrist.L', 'finger3-1.L'), height: head.height, shoulder: H[idx['upperarm01.L']].y, eye: H[idx.head].y + 0.06 };
    return { name, head, g, map, alpha, normal, B, idx, H, F, dim };
  })();
  CACHE.set(name, job); const c = await job; CACHE.set(name, c); return c;
}
// 把一個角色從記憶體（和顯示卡）拿掉。要先把用到它的 Rig 都 dispose 掉
export function unloadChar(name) { const c = CACHE.get(name); if (!c) return; CACHE.delete(name); Promise.resolve(c).then(x => { x.g.dispose(); x.map.dispose(); x.alpha.dispose(); x.normal.dispose(); }).catch(() => {}); }
export const charLoaded = name => { const c = CACHE.get(name); return !!c && !c.then; };
export const loadChars = names => Promise.all(names.map(loadChar));

export class Rig {
  // o：{ tint 袍子換成什麼顏色（只影響烤的時候標成「可換色」的部位）, color 整個人染色, rough 粗糙度倍率（濕的就調低）, glow 眼睛自己亮多少, extra 要不要開「額外那一組」（蓋住臉的頭髮）, detail 表面細節參數 }
  constructor(name, o = {}) {
    const c = CACHE.get(name); if (!c || c.then) throw new Error('角色還沒讀好：' + name); this.c = c; this.dim = c.dim; this.name = name;
    this.bones = c.B.map(b => { const bn = new T.Bone(); bn.name = b.n; return bn; }); c.B.forEach((b, i) => { const p = b.p; if (p >= 0) { this.bones[p].add(this.bones[i]); this.bones[i].position.copy(c.H[i]).sub(c.H[p]); } else this.bones[i].position.copy(c.H[i]); });
    this.D = c.B.map(() => new T.Quaternion()); this.by = c.idx; this.root = this.bones[0]; this.rootRest = c.H[0].clone();
    const inv = c.H.map(h => new T.Matrix4().makeTranslation(-h.x, -h.y, -h.z)), sk = new T.Skeleton(this.bones, inv), d = { scale: 9, bump: 0.0009, rough: 0.12, dirt: 0.12, local: true, fig: true, ro: true, tm: true, ...(o.detail || {}) };
    // 三組材質：不透明的（皮膚、衣服）、鏤空的（頭髮、睫毛、破掉的布邊）、可以整組關掉的那一組。全部都當成「可以半透明」，淡入淡出時不用換著色器
    const base = { map: c.map, normalMap: c.normal, normalScale: new T.Vector2(0.9, 0.9), roughness: o.rough ?? 1, metalness: 0, side: T.DoubleSide, transparent: true, color: o.color || '#ffffff' }, cut = () => detail(new T.MeshStandardMaterial({ ...base, alphaMap: c.alpha, alphaTest: 0.3 }), { ...d, bump: 0.0005 });
    this.mats = [detail(new T.MeshStandardMaterial(base), d), cut()]; if (c.head.groups[2]?.[1]) { this.mats.push(cut()); this.mats[2].visible = !!o.extra; }
    this.fig = this.mats[0].userData.fig; this.tint = this.mats[0].userData.tint; for (const m of this.mats) { m.userData.o = 1; m.userData.fig = this.fig; m.userData.tint = this.tint; } if (o.tint) this.tint.value.set(o.tint); this.fig.value.y = o.glow ?? 0;
    this.mesh = new T.SkinnedMesh(c.g, this.mats); this.mesh.add(this.root); this.mesh.bind(sk, new T.Matrix4()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.boundingSphere = new T.Sphere(new T.Vector3(0, c.dim.height * 0.5, 0), c.dim.height * 0.95); /* 自己給一顆夠大的包圍球：不在畫面（或那盞燈的影子範圍）裡的角色就不用畫，六支手電筒各畫一次影子時差很多 */
    this.g = new T.Group(); this.g.add(this.mesh); this.a = 1; this.rest(); this.apply();
  }
  bone(n) { return this.bones[this.by[n]]; }
  // 一根骨頭從標準站姿轉多少（模型座標：x 左右軸、y 上下軸、z 前後軸）
  rot(n, x = 0, y = 0, z = 0, order = 'XYZ') { const i = this.by[n]; if (i != null) this.D[i].setFromEuler(_e.set(x, y, z, order)); return this; }
  quat(n, q) { const i = this.by[n]; if (i != null) this.D[i].copy(q); return this; }
  rest() { for (const d of this.D) d.identity(); this.root.position.copy(this.rootRest); return this; }
  // 把上面設的轉動算成骨頭真正的旋轉
  apply() { const F = this.c.F, B = this.c.B; for (let i = 0; i < B.length; i++) { const p = B[i].p; if (p >= 0) this.bones[i].quaternion.copy(_q.copy(F[p]).invert()).multiply(this.D[i]).multiply(F[i]); else this.bones[i].quaternion.copy(this.D[i]).multiply(F[i]); } return this; }
  // 掛一個東西在骨頭上（手電筒、面具）。pos／quat 用「標準站姿下的模型方向」寫，這裡換算成骨頭自己的座標
  attach(n, obj, pos, quat) { const i = this.by[n], fi = _q.copy(this.c.F[i]).invert(); if (pos) obj.position.copy(pos).applyQuaternion(fi); obj.quaternion.copy(fi).multiply(quat || new T.Quaternion()); this.bones[i].add(obj); return obj; }
  // 骨頭在標準站姿下、相對於某根骨頭的位置（例：手掌心相對於手腕）
  off(from, to, k = 1) { return this.c.H[this.by[to]].clone().sub(this.c.H[this.by[from]]).multiplyScalar(k).applyQuaternion(this.c.F[this.by[from]]); }
  extra(on) { if (this.mats[2]) this.mats[2].visible = !!on; }
  alpha(v) { v = Math.max(0, Math.min(1, v)); if (v === this.a) return; this.a = v; this.mesh.visible = v > 0.01; this.mesh.castShadow = v > 0.5; this.mats.forEach((m, i) => { m.opacity = v; m.depthWrite = v > 0.5; if (i) m.alphaTest = Math.max(0.01, 0.3 * v); }); }
  dispose() { this.g.parent?.remove(this.g); for (const m of this.mats) m.dispose(); this.mesh.skeleton.dispose(); }
}
