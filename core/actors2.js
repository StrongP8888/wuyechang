// 第二批六款的怪物動作：感染者（《末班車》）、假人（《別眨眼》）、坑底的東西（《坑底》），還有躺在棺木裡的往生者（《守靈》）。
// 跟 actors.js 一樣：身體是烤好的寫實角色，這裡只算每根骨頭轉多少。殺人魔、宿主、站起來之後的往生者直接用 actors.js 的 Wraith。
import * as T from '../vendor/three-kit.js';
import { damp, noise, lerp, clamp, sat } from './util.js';
import { detail } from './detail.js';
import { Body } from './actors.js';

// 感染者：平常拖著腳晃，聽到、看到人就整個人往前撲著跑；中槍會頓一下，死了往後倒
export class Shambler extends Body {
  constructor(o = {}) {
    super(o.char || 'z0', { rough: o.rough }); this.o = o; const sc = (this.sc = o.tall || 1); this.rig.g.scale.setScalar(sc); this.seed = Math.random() * 100; this.limp = (Math.random() - 0.5) * 0.6; this.tilt = (Math.random() - 0.5) * 0.8; this.armL = Math.random(); this.armR = Math.random();
    this.k = { hip: 0.95, lean: 0.2, amp: 0, jaw: 0.2, fall: 0, hit: 0, reach: 0 }; this.rig.fig.value.y = o.eyes ?? 0.3; this.pose(0.001, { state: 'idle' });
  }
  // s：{ speed, state: idle｜walk｜run｜attack｜hit｜dead }
  pose(dt, s) {
    this.t += dt; const k = this.k, r = this.rig, st = s.state, sp = s.speed || 0, dead = st === 'dead'; k.fall = damp(k.fall, dead ? 1 : 0, dead ? 6 : 20, dt); k.hit = damp(k.hit, st === 'hit' ? 1 : 0, 16, dt); if (dead && k.fall > 0.995) return;
    const run = st === 'run' || st === 'attack', W = { hip: run ? 0.9 : 0.95, lean: run ? 0.44 : 0.16, amp: sp > 0.1 ? (run ? 1 : 0.55) : 0, reach: st === 'attack' ? 1 : run ? 0.8 : s.hot ? 0.62 : 0.12, jaw: run ? 0.6 : 0.22 }; for (const n in W) k[n] = damp(k[n], W[n], 7, dt);
    this.ph += (dt * sp * (run ? 3.3 : 4.4)) / Math.sqrt(this.sc); const sw = Math.sin(this.ph), cw = Math.cos(this.ph), A = k.amp, t = this.t, n1 = noise(t * 1.3 + this.seed), n2 = noise(t * 1.9 + this.seed * 2);
    this.setRoot(this.gait(k.hip - Math.abs(this.limp) * 0.07 * (0.5 + 0.5 * sw), sw, cw, A, sat((A - 0.62) / 0.38), 0.04));
    r.rot('root', 0, -sw * 0.14 * A, sw * 0.07 * A + this.limp * 0.12); this.spine(k.lean - k.hit * 0.55 + n1 * 0.05, sw * 0.5 * A + this.limp * 0.3, this.limp * 0.25 + n2 * 0.06);
    // 手：平常垂著亂晃；追人時一高一低往前伸
    const rc = k.reach, at = st === 'attack' ? 1 : 0, aL = lerp(0.1 + n1 * 0.15, -1.25 - this.armL * 0.4, rc) - k.lean * 0.4 - sw * A * 0.25 * (1 - rc), aR = lerp(0.1 + n2 * 0.15, -1.0 - this.armR * 0.6, rc) - k.lean * 0.4 + sw * A * 0.25 * (1 - rc);
    r.rot('upperarm01.L', aL + at * Math.sin(t * 17) * 0.2 + k.hit * 0.7, 0, 0.1 + rc * 0.1 + k.hit * 0.3).rot('lowerarm01.L', lerp(-0.15, -0.55 - this.armL * 0.4, rc)).rot('wrist.L', -0.3 * rc + n1 * 0.2); r.rot('upperarm01.R', aR + at * Math.cos(t * 15) * 0.2 + k.hit * 0.5, 0, -0.1 - rc * 0.1 - k.hit * 0.3).rot('lowerarm01.R', lerp(-0.15, -0.4 - this.armR * 0.5, rc)).rot('wrist.R', -0.3 * rc + n2 * 0.2);
    this.hand('L', 0.35 + rc * 0.3, 0.3); this.hand('R', 0.35 + rc * 0.3, 0.3);
    const hx = -k.lean * 0.7 - rc * 0.15 - k.hit * 0.5; r.rot('neck01', hx * 0.45, n1 * 0.2, this.tilt * 0.5).rot('head', hx * 0.55 + n2 * 0.08, n1 * 0.25, this.tilt * 0.5 + (run ? noise(t * 13 + this.seed) * 0.2 : 0)).rot('jaw', k.jaw + (run ? Math.abs(Math.sin(t * 9)) * 0.25 : 0)); r.apply();
    r.g.rotation.x = -k.fall * 1.5; r.g.position.set(0, k.fall * 0.13 * this.sc, k.fall * 0.25); // 倒下：整個人往後躺平
  }
}

// 假人：不會「動」，只會在沒人看的時候換成另一個姿勢。每個姿勢是一組固定的關節角度
const MPOSE = [
  { sh: [0.05, 0.05], sp: [0.12, 0.12], el: [-0.25, -0.25], lean: 0, twist: 0, head: [0, 0, 0], step: 0 }, // 0 展示：站得直直的
  { sh: [0.1, -0.55], sp: [0.15, 0.5], el: [-0.2, -1.7], lean: 0, twist: 0.15, head: [0, 0.3, 0.1], step: 0 }, // 1 展示：一手叉腰
  { sh: [-0.3, 0.2], sp: [0.1, 0.1], el: [-0.5, -0.3], lean: 0.08, twist: -0.3, head: [0.05, -0.5, 0], step: 0.4 }, // 2 走到一半
  { sh: [-1.0, -0.2], sp: [0.1, 0.1], el: [-0.4, -0.5], lean: 0.18, twist: 0.2, head: [-0.1, 0, 0.25], step: -0.45 }, // 3 伸出一隻手
  { sh: [-1.35, -1.25], sp: [0.2, 0.2], el: [-0.25, -0.35], lean: 0.3, twist: 0, head: [-0.2, 0, -0.3], step: 0.55 }, // 4 兩手往前抓
  { sh: [-1.7, -1.55], sp: [0.35, 0.3], el: [-0.9, -0.8], lean: 0.42, twist: 0.1, head: [-0.3, 0, 0.5], step: 0.65, hip: 0.92, grip: 0.7 }, // 5 貼到臉上了：兩手舉到頭的高度
  { sh: [0.25, 0.25], sp: [0.05, 0.05], el: [-0.1, -0.1], lean: -0.04, twist: 0, head: [0.1, 1.25, 0], step: 0 }, // 6 背對著，只有頭轉過來
];
export class Mannequin extends Body {
  constructor(o = {}) { super(o.char || 'mq0', {}); this.sc = o.tall || 1; this.rig.g.scale.setScalar(this.sc); this.i = -1; this.set(o.pose || 0); }
  set(i, mirror = false) {
    if (i === this.i && mirror === this.m) return; this.i = i; this.m = mirror; const P = MPOSE[i] || MPOSE[0], r = this.rig, sg = mirror ? -1 : 1, L = this.L, st = P.step || 0, hip = P.hip || 1 - Math.abs(st) * 0.05, al = Math.acos(clamp((hip * L.stand - L.ankle) / (L.thigh + L.shin), 0.22, 1));
    const legs = [[-al - st * 0.55, 2 * al + Math.max(0, -st) * 0.5], [-al + st * 0.55, 2 * al + Math.max(0, st) * 0.5]], ext = (a, b) => L.thigh * Math.cos(a) + L.shin * Math.cos(a + b);
    ['L', 'R'].forEach((s, n) => { const q = mirror ? 1 - n : n, [th, kn] = legs[q]; r.rot(`upperleg01.${s}`, th, 0, s === 'L' ? 0.03 : -0.03).rot(`lowerleg01.${s}`, kn).rot(`foot.${s}`, -(th + kn)); r.rot(`upperarm01.${s}`, P.sh[q], 0, (s === 'L' ? 1 : -1) * P.sp[q]).rot(`lowerarm01.${s}`, P.el[q]).rot(`wrist.${s}`, 0, 0, 0); this.hand(s, P.grip ?? 0.25, 0); });
    this.setRoot(Math.max(ext(...legs[0]), ext(...legs[1])) + L.ankle); r.rot('root', 0, 0, 0); this.spine(P.lean, P.twist * sg, 0); r.rot('neck01', P.head[0] * 0.45, P.head[1] * sg * 0.4, P.head[2] * sg * 0.4).rot('head', P.head[0] * 0.55, P.head[1] * sg * 0.6, P.head[2] * sg * 0.6).rot('jaw', 0); r.apply();
  }
  pose() {}
}

// 坑底的東西：四肢著地爬。lurk 蹲著不動｜crawl 爬｜pounce 撲｜drag 拖著人倒退｜hiss 被光照到，抬起上半身擋光
export class Crawler extends Body {
  constructor(o = {}) { super(o.char || 'crawler', { rough: o.rough }); this.sc = o.tall || 1; this.rig.g.scale.setScalar(this.sc); this.seed = Math.random() * 50; this.k = { amp: 0, jaw: 0.2, rear: 0 }; this.rig.fig.value.y = 0; this.pose(0.001, { state: 'lurk' }); }
  pose(dt, s) {
    this.t += dt; const k = this.k, r = this.rig, st = s.state, sp = s.speed || 0, t = this.t, L = this.L;
    const W = { amp: sp > 0.1 ? 1 : 0, jaw: st === 'pounce' || st === 'hiss' ? 0.9 : 0.25, rear: st === 'hiss' ? 1 : st === 'pounce' ? 0.5 : st === 'drag' ? 0.35 : 0 }; for (const n in W) k[n] = damp(k[n], W[n], 9, dt);
    this.ph += dt * sp * 5.2; const sw = Math.sin(this.ph), cw = Math.cos(this.ph), A = k.amp, n1 = noise(t * 2 + this.seed), rear = k.rear, lean = lerp(1.2, 0.5, rear), hip = lerp(0.46, 0.62, rear), al = Math.acos(clamp((hip * L.stand - L.ankle) / (L.thigh + L.shin), 0.2, 1)), pel = lean * 0.5;
    // 骨盆往前壓、膝蓋彎很深往外開；大腿要多抬一點，把骨盆的前傾補回來
    const tR = -al - pel - sw * 0.4 * A, nR = 2 * al + Math.max(0, cw) * 0.5 * A, tL = -al - pel + sw * 0.4 * A, nL = 2 * al + Math.max(0, -cw) * 0.5 * A;
    r.rot('upperleg01.R', tR, 0, -0.4).rot('lowerleg01.R', nR).rot('foot.R', -(tR + nR) - pel); r.rot('upperleg01.L', tL, 0, 0.4).rot('lowerleg01.L', nL).rot('foot.L', -(tL + nL) - pel);
    this.setRoot(hip * L.stand + Math.abs(sw) * 0.02 * A); r.rot('root', pel, -sw * 0.12 * A, sw * 0.05 * A); this.spine(lean - pel + n1 * 0.04, sw * 0.4 * A, 0);
    // 手：往下撐在地上，跟對側的腳一起往前
    const up = rear * 0.9, aL = -lean - 0.2 + sw * 0.45 * A, aR = -lean - 0.2 - sw * 0.45 * A;
    r.rot('upperarm01.L', aL - up, 0, 0.3 + rear * 0.3).rot('lowerarm01.L', -0.3 - Math.max(0, -cw) * 0.5 * A - up * 0.8).rot('wrist.L', 0, 0, 0); r.rot('upperarm01.R', aR - up * 0.7, 0, -0.3 - rear * 0.3).rot('lowerarm01.R', -0.3 - Math.max(0, cw) * 0.5 * A - up * 0.8).rot('wrist.R', 0, 0, 0); this.hand('L', 0.55, 0.4); this.hand('R', 0.55, 0.4);
    // 身體朝下，頭要往後仰才看得到前面
    r.rot('neck01', -lean * 0.45, n1 * 0.3, 0).rot('head', -lean * 0.4 + noise(t * 7 + this.seed) * 0.1, n1 * 0.4, noise(t * 3 + this.seed) * 0.3).rot('jaw', k.jaw); r.apply();
  }
}

// 躺在棺木裡的往生者（用 Wraith 建的）：u = 0 平躺、雙手疊在胸前；1 = 上半身坐起來，頭歪向一邊。h 是躺的高度
export function layCorpse(w, u, h) {
  const r = w.rig, hip = r.dim.hip * (w.sc || 1), e = u * u * (3 - 2 * u); r.rest(); r.g.rotation.x = (-Math.PI / 2) * (1 - e); r.g.position.set(0, h - hip * e, -hip * e);
  for (const s of 'LR') r.rot(`upperleg01.${s}`, (-Math.PI / 2) * e, 0, 0).rot(`upperarm01.${s}`, -0.25 + 0.2 * e, 0, s === 'L' ? -0.12 : 0.12).rot(`lowerarm01.${s}`, -1.75 + 1.4 * e);
  r.rot('neck01', 0.1 * e).rot('head', 0.2 * e, 0, 0.35 * e).rot('jaw', 0.3 * e); r.apply();
}
// 掛在右手上的刀（殺人魔）
export function blade(rig) {
  const m = detail(new T.MeshStandardMaterial({ color: '#8d9296', roughness: 0.34, metalness: 0.85 }), { scale: 16, bump: 0.0004, rough: 0.3, dirt: 0.5, streak: 1 }), hm = new T.MeshStandardMaterial({ color: '#2a1c12', roughness: 0.8 }), g = new T.Group();
  const bl = new T.Mesh(new T.BoxGeometry(0.008, 0.46, 0.07), m), tip = new T.Mesh(new T.BoxGeometry(0.008, 0.1, 0.05), m), hd = new T.Mesh(new T.CylinderGeometry(0.018, 0.02, 0.15, 8), hm); bl.position.set(0, -0.36, 0.02); tip.position.set(0, -0.62, 0.035); tip.rotation.x = -0.35; hd.position.set(0, -0.07, 0); bl.castShadow = true; g.add(bl, tip, hd);
  rig.attach('wrist.R', g, rig.off('wrist.R', 'finger3-1.R', 0.8), new T.Quaternion().setFromEuler(new T.Euler(0.5, 0, 0))); return { g, dispose() { m.dispose(); hm.dispose(); bl.geometry.dispose(); tip.geometry.dispose(); hd.geometry.dispose(); } };
}
