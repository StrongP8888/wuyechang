// 角色：玩家、聽者（《噤聲》）、鬼（《送煞》《鬼抓人》）。全部是「烤好的寫實角色」（rig.js：真人比例的身體、衣服、頭髮，51 根骨頭），
// 這裡只管動作：每一格照狀態算出每根骨頭要轉多少。每個角色的原點在腳底，正面朝 +z；face = 0 朝南（鏡頭）、π/2 朝東。
import * as T from '../vendor/three-kit.js';
import { damp, noise, lerp, clamp, sat, wrapAng } from './util.js';
import { dotTex } from './tex.js';
import { detail } from './detail.js';
import { Rig } from './rig.js';

const GEO = {}, geo = (k, f) => (GEO[k] ||= f());
const _c = new T.Color(), _e = new T.Euler(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3();
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new T.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
const cyl = (rt, rb, h, seg = 12) => new T.CylinderGeometry(rt, rb, h, seg, 1);
// 把幾個零件合併成一個幾何，顏色寫在頂點上
class Parts {
  constructor() { this.l = []; }
  add(g0, m, color) { const g = g0.index ? g0.toNonIndexed() : g0.clone(); if (m) g.applyMatrix4(m); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const n = g.attributes.position.count, col = new Float32Array(n * 3); _c.set(color); for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; } g.setAttribute('color', new T.BufferAttribute(col, 3)); this.l.push(g); g0.dispose(); return this; }
  geo() { const g = T.mergeGeometries(this.l, false); this.l.forEach(x => x.dispose()); this.l = []; return g; }
}

// 玩家：寫實的人（真人比例、真的衣服和頭髮）。六個位子六個人，從上面看得出誰是誰靠的是髮型、衣服、和胸前那一小截螢光棒的顏色。
// 手電筒握在左手（模型 +x 那一側）。手肘、膝蓋、手指都是骨頭在帶；蹲下時用腿長反推膝蓋要彎多少，腳掌會踩平。
export const CAST = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'];
const TORCH = () => { const P = new Parts(); P.add(cyl(0.017, 0.017, 0.13, 12), M(0, -0.02, 0), '#17181a').add(cyl(0.0185, 0.0185, 0.05, 12), M(0, 0.0, 0), '#0e0f10').add(cyl(0.018, 0.028, 0.04, 14), M(0, -0.105, 0), '#1c1d20').add(cyl(0.028, 0.028, 0.022, 14), M(0, -0.136, 0), '#232528').add(cyl(0.019, 0.019, 0.01, 12), M(0, 0.05, 0), '#232528'); return P.geo(); };
export class Human {
  constructor(o = {}) {
    const i = o.i || 0, rig = (this.rig = new Rig(o.char || CAST[i % CAST.length], o.rig)), col = (this.col = o.color || '#d05040'), d = rig.dim; this.g = new T.Group(); this.g.add(rig.g); this.own = []; this.t = Math.random() * 10; this.ph = Math.random() * 6; this.seed = i * 7.3 + 1; this.fig = rig.fig;
    // 手電筒
    const metal = detail(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.7 }), { scale: 12, bump: 0.0004, rough: 0.2, dirt: 0.2 }), lens = new T.MeshBasicMaterial({ color: '#fff4d6', toneMapped: false }), tg = new T.Group(), body = new T.Mesh(geo('h3-torch', TORCH), metal), ln = new T.Mesh(geo('h3-lens', () => new T.CylinderGeometry(0.0245, 0.0245, 0.004, 14)), lens); ln.position.y = -0.1485; body.castShadow = true; tg.add(body, ln);
    rig.attach('wrist.L', tg, rig.off('wrist.L', 'finger3-1.L', 0.86).add(new T.Vector3(-0.012, 0, 0.012)), new T.Quaternion().setFromEuler(new T.Euler(-0.72, 0, 0.1))); this.lens = lens; this.ln = ln; this.own.push(metal, lens);
    // 識別色：掛在胸前的一截螢光棒（黑暗裡看得到是誰），顏色很暗，不會像玩具
    const stick = new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, roughness: 0.4 }), sg = new T.Mesh(geo('h3-stick', () => new T.CapsuleGeometry(0.008, 0.07, 3, 8)), stick), sh = rig.c.H[rig.by['upperarm01.L']], sp = rig.c.H[rig.by.spine01];
    rig.attach('spine01', sg, new T.Vector3(sh.x * 0.42, sh.y - sp.y - 0.11, 0.135), new T.Quaternion().setFromEuler(new T.Euler(0.12, 0, 0.5))); this.stick = stick; this.own.push(stick);
    if (o.hold === 'pistol') { const gm = detail(new T.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.42, metalness: 0.75 }), { scale: 14, bump: 0.0003, rough: 0.2, dirt: 0.15 }), gg = new T.Group(), sl = new T.Mesh(geo('h3-gun-s', () => new T.BoxGeometry(0.03, 0.19, 0.04)), gm), gr = new T.Mesh(geo('h3-gun-g', () => new T.BoxGeometry(0.028, 0.06, 0.1)), gm), fl = new T.Mesh(geo('h3-gun-f', () => new T.SphereGeometry(0.07, 8, 6)), new T.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0, toneMapped: false, depthWrite: false })); sl.position.set(0, -0.105, 0.035); gr.position.set(0, -0.045, -0.02); gr.rotation.x = 0.25; fl.position.set(0, -0.26, 0.035); fl.scale.set(0.7, 1.8, 0.7); sl.castShadow = true; gg.add(sl, gr, fl); rig.attach('wrist.R', gg, rig.off('wrist.R', 'finger3-1.R', 0.8), new T.Quaternion().setFromEuler(new T.Euler(0, 0, 0))); this.gun = gg; this.muzzle = fl; this.own.push(gm, fl.material); }
    this.L = { thigh: d.thigh, shin: d.shin, ankle: d.ankle, stand: d.thigh + d.shin + d.ankle }; this.k = { hip: 1, lean: 0.02, lie: 0, shT: -0.2, elT: -0.55, shF: 0.03, elF: -0.2, amp: 0, shake: 0, splay: 0.09, hx: 0, grip: 1.15, gripF: 0.35, tw: 0 }; this.a = 1; this.pose(0.001, { mode: 'idle' });
  }
  place(x, z, face) { this.g.position.set(x, 0, z); if (face != null) this.g.rotation.y = face; }
  alpha(v) { v = Math.max(0, Math.min(1, v)); this.rig.alpha(v); if (v !== this.a) { this.a = v; this.g.visible = v > 0.01; } }
  torch(v) { return this.ln.getWorldPosition(v); }
  frost(on) { this.fig.value.x = on ? 1 : 0; }
  dispose() { this.g.parent?.remove(this.g); this.rig.dispose(); for (const o of this.own) o.dispose?.(); }
  // s：{ speed 公尺／秒, mode: idle｜walk｜sneak｜run｜down｜act｜carry｜frozen｜scared｜cower（抱頭蹲下）, light 手電筒有沒有開, look 抬頭低頭, turn 轉頭 }
  pose(dt, s) {
    this.t += dt; const k = this.k, m = s.mode, sp = s.speed || 0, moving = sp > 0.15 && m !== 'down' && m !== 'frozen', on = s.light !== false, r = this.rig, L = this.L; if (m === 'frozen') { this.lens.color.setScalar(0.02); return; }
    this.ph += dt * sp * (m === 'sneak' ? 5.6 : m === 'run' ? 3.0 : 4.2);
    // hip：髖的高度（1＝站直）。shT／elT：拿手電筒那隻手的肩和肘；shF／elF：空著的那隻手
    const W = { hip: 1, lean: 0.02, lie: 0, shT: on ? -0.22 : -0.02, elT: on ? -0.6 : -0.18, shF: 0.03, elF: -0.2, amp: 0, shake: 0, splay: 0.09, hx: 0, grip: 1.15, gripF: 0.35, tw: 0 };
    if (m === 'sneak') { W.hip = 0.83; W.lean = 0.34; W.amp = 0.5; W.shF = -0.15; W.elF = -0.85; if (on) { W.shT = -0.5; W.elT = -0.55; } } else if (m === 'run') { W.lean = 0.2; W.amp = 1; W.elF = -1.25; W.hip = 0.985; W.gripF = 0.9; if (on) { W.shT = -0.3; W.elT = -0.85; } else W.elT = -1.25; } else if (m === 'walk') W.amp = 0.62;
    else if (m === 'down') { W.lie = 1; W.shT = -2.5; W.elT = -0.6; W.shF = -2.1; W.elF = -1.0; W.splay = 0.5; W.grip = 0.4; } else if (m === 'act') { W.shT = W.shF = -0.8; W.elT = W.elF = -0.85; W.lean = 0.26; W.hip = 0.95; W.gripF = 0.6; } else if (m === 'carry') { W.shT = W.shF = -0.45; W.elT = W.elF = -1.15; W.splay = 0.02; W.gripF = 0.8; }
    else if (m === 'aim') { W.shF = -1.5; W.elF = -0.06; W.gripF = 1.25; W.lean = 0.05; W.amp = 0.5; W.splay = 0.02; if (on) { W.shT = -0.55; W.elT = -0.6; } }
    else if (m === 'scared') { W.shake = 0.6; W.lean = 0.1; W.hip = 0.94; W.shF = -0.5; W.elF = -1.75; W.hx = 0.12; W.gripF = 0.7; W.splay = 0.02; } else if (m === 'cower') { W.shake = 1; W.hip = 0.6; W.lean = 0.55; W.shF = -1.5; W.elF = -2.2; W.shT = -0.7; W.elT = -1.9; W.hx = 0.4; W.splay = 0.1; W.gripF = 0.5; }
    if (!moving) W.amp = 0; for (const n in W) k[n] = damp(k[n], W[n], n === 'lie' ? 7 : 9, dt);
    const sw = Math.sin(this.ph), cw = Math.cos(this.ph), A = k.amp, run = sat((A - 0.62) / 0.38), br = Math.sin(this.t * 1.5 + this.seed), shk = k.shake * noise(this.t * 19) * 0.012, still = 1 - sat(A * 3), free = m === 'act' || m === 'carry' || m === 'aim' ? 0 : 1, kick = (this.kick = damp(this.kick || 0, 0, 14, dt)), wob = m === 'act' ? Math.sin(this.t * 7) * 0.2 : 0;
    const al = Math.acos(clamp((k.hip * L.stand - L.ankle) / (L.thigh + L.shin), 0.3, 1)), sA = A * (0.5 + run * 0.28), kA = 0.9 + run * 0.7;
    // 腿：大腿前後擺；腳往前收的那半步膝蓋彎起來。al 是為了讓髖降到要的高度，大腿要往前抬幾度
    const tR = -al - sw * sA - A * 0.08, nR = 2 * al + A * (0.1 + Math.max(0, cw) * kA), tL = -al + sw * sA - A * 0.08 - k.lie * 0.25, nL = 2 * al + A * (0.1 + Math.max(0, -cw) * kA) + k.lie * 0.5, ext = (a, b) => L.thigh * Math.cos(a) + L.shin * Math.cos(a + b);
    r.rot('upperleg01.R', tR, 0, -0.02).rot('lowerleg01.R', nR).rot('foot.R', -(tR + nR) * (1 - k.lie) + Math.max(0, -sw) * A * 0.35 + k.lie * 0.7); r.rot('upperleg01.L', tL, 0, 0.02).rot('lowerleg01.L', nL).rot('foot.L', -(tL + nL) * (1 - k.lie) + Math.max(0, sw) * A * 0.35 + k.lie * 0.7);
    const hipY = lerp(Math.max(ext(tR, nR), ext(tL, nL)) + L.ankle + run * Math.abs(sw) * 0.03, L.stand, k.lie) + br * 0.002; r.root.position.set(shk, r.rootRest.y + hipY - r.dim.hip, r.rootRest.z); r.rot('root', 0, -sw * 0.1 * A, sw * 0.025 * A + still * noise(this.t * 0.3 + this.seed) * 0.015); // 髖的高度照比較直的那條腿來算，腳才會踩在地上
    r.rot('spine05', k.lean * 0.3 + br * 0.004).rot('spine03', k.lean * 0.3, sw * 0.1 * A).rot('spine01', k.lean * 0.4 + br * 0.008, sw * 0.12 * A);
    const yaw = (this.yaw = damp(this.yaw || 0, (s.turn || 0) + still * (1 - k.lie) * noise(this.t * 0.25 + this.seed * 3) * 0.5, 5, dt)), hp = -k.lean * 0.7 + (s.look || 0) + k.hx; r.rot('neck01', hp * 0.45, yaw * 0.4).rot('head', hp * 0.55, yaw * 0.6);
    // 拿手電筒的手不跟著步伐甩（光才不會亂晃）；空的那隻手會
    r.rot('upperarm01.L', k.shT - (on ? 0 : sw * A * 0.55 * free) - k.lean * 0.6 - wob + (on ? Math.sin(this.ph * 2) * 0.02 * A + br * 0.008 : 0), 0, k.splay).rot('lowerarm01.L', k.elT - (on ? 0 : Math.max(0, -sw) * A * 0.35)).rot('wrist.L', 0, 0, 0);
    if (this.muzzle) this.muzzle.material.opacity = Math.max(0, kick * 2 - 1); r.rot('upperarm01.R', k.shF + sw * A * 0.6 * free - k.lean * 0.35 + wob - kick * 0.25, 0, -k.splay).rot('lowerarm01.R', k.elF - Math.max(0, sw) * A * 0.35 * free);
    for (let f = 2; f <= 5; f++) for (let j = 1; j <= 3; j++) { r.rot(`finger${f}-${j}.L`, 0, 0, -k.grip * (j === 1 ? 0.9 : 1)); r.rot(`finger${f}-${j}.R`, 0, 0, k.gripF * (j === 1 ? 0.8 : 1)); } for (let j = 1; j <= 3; j++) { r.rot(`finger1-${j}.L`, 0.35 * k.grip * (j > 1 ? 1 : 0.3), 0, -0.25 * k.grip); r.rot(`finger1-${j}.R`, 0.2 * k.gripF, 0, 0.15 * k.gripF); }
    r.apply(); r.g.rotation.x = k.lie * 1.5; r.g.position.set(0, k.lie * 0.14, -k.lie * 0.8); this.lens.color.setScalar(on ? 1.7 : 0.03); this.stick.emissiveIntensity = 1.6 * (1 - k.lie * 0.5);
  }
}


// ───────── 怪物共用的身體：腿怎麼走、手指怎麼彎、淡入淡出 ─────────
export class Body {
  constructor(name, o) { const r = (this.rig = new Rig(name, o)), d = r.dim; this.g = new T.Group(); this.g.add(r.g); this.own = []; this.fx = []; this.t = Math.random() * 10; this.ph = Math.random() * 6; this.a = 1; this.L = { thigh: d.thigh, shin: d.shin, ankle: d.ankle, stand: d.thigh + d.shin + d.ankle }; }
  place(x, z, face) { this.g.position.x = x; this.g.position.z = z; if (face != null) this.g.rotation.y = face; }
  // 只藏模型，不藏身上的燈：燈的數量一變，所有材質都要重新編譯
  alpha(v) { v = sat(v); this.rig.alpha(v); if (v === this.a) return; this.a = v; for (const c of this.g.children) if (!c.isLight) c.visible = v > 0.01; for (const m of this.fx) m.opacity = m.userData.o * v; }
  dispose() { this.g.parent?.remove(this.g); this.rig.dispose(); for (const o of [...this.own, ...this.fx]) o.dispose?.(); }
  // 腿：髖降到站直時的幾成（hip）、步伐擺多大（A）。腳掌踩平。回傳髖離地多高
  gait(hip, sw, cw, A, run = 0, wide = 0.02) {
    const r = this.rig, L = this.L, al = Math.acos(clamp((hip * L.stand - L.ankle) / (L.thigh + L.shin), 0.22, 1)), sA = A * (0.5 + run * 0.28), kA = 0.9 + run * 0.7, ext = (a, b) => L.thigh * Math.cos(a) + L.shin * Math.cos(a + b);
    const tR = -al - sw * sA - A * 0.08, nR = 2 * al + A * (0.1 + Math.max(0, cw) * kA), tL = -al + sw * sA - A * 0.08, nL = 2 * al + A * (0.1 + Math.max(0, -cw) * kA);
    r.rot('upperleg01.R', tR, 0, -wide).rot('lowerleg01.R', nR).rot('foot.R', -(tR + nR) + Math.max(0, -sw) * A * 0.35); r.rot('upperleg01.L', tL, 0, wide).rot('lowerleg01.L', nL).rot('foot.L', -(tL + nL) + Math.max(0, sw) * A * 0.35);
    return Math.max(ext(tR, nR), ext(tL, nL)) + L.ankle + run * Math.abs(sw) * 0.03;
  }
  // 一隻手的手指：curl 彎多少（0 張開～1.3 握拳），wig：每根手指各自抽動多少
  hand(s, curl, wig = 0) { const r = this.rig, k = s === 'L' ? -1 : 1, t = this.t; for (let f = 2; f <= 5; f++) { const c = curl + (wig ? noise(t * 2.3 + f * 3.1 + (k > 0 ? 9 : 0)) * wig : 0); for (let j = 1; j <= 3; j++) r.rot(`finger${f}-${j}.${s}`, 0, 0, k * c * (j === 1 ? 0.8 : 1)); } for (let j = 1; j <= 3; j++) r.rot(`finger1-${j}.${s}`, 0.3 * curl * (j > 1 ? 1 : 0.3), 0, k * 0.2 * curl); }
  spine(lean, twist = 0, side = 0) { this.rig.rot('spine05', lean * 0.3, twist * 0.2, side * 0.3).rot('spine03', lean * 0.3, twist * 0.4, side * 0.3).rot('spine01', lean * 0.4, twist * 0.4, side * 0.4); }
  setRoot(hipY, x = 0, z = 0) { const r = this.rig; r.root.position.set(x, r.rootRest.y + hipY - r.dim.hip, r.rootRest.z + z); }
}

// ───────── 聽者：瞎的，只聽得到。皮包骨的老病人，手和脖子長得不像話，眼睛上纏著滲血的繃帶，只剩一條病人褲 ─────────
// 平常駝著背、兩隻長手往前摸著走，頭左右慢慢轉著聽；聽到聲音整個人站直定住、頭歪向一邊；追人的時候壓低身體、張著嘴、兩手往前抓著衝
export class Listener extends Body {
  constructor() { super('listener', {}); this.k = { hip: 0.9, lean: 0.42, sh: -0.75, el: -0.55, spread: 0.22, head: 0.1, tilt: 0, jaw: 0.12, grip: 0.4, amp: 0, feel: 1, shake: 0, asym: 0 }; this.yaw = 0; this.pose(0.001, { state: 'patrol' }); }
  // s：{ speed, state: patrol｜alert｜investigate｜lured｜hunt｜search｜stun｜lull｜grab }
  pose(dt, s) {
    this.t += dt; const k = this.k, st = s.state, sp = s.speed || 0, hunt = st === 'hunt', t = this.t, r = this.rig; this.ph += dt * (sp > 0.1 ? (hunt ? 2.4 + sp * 1.1 : 1.3 + sp * 2.2) : 0);
    const W = { hip: 0.9, lean: 0.42, sh: -0.75, el: -0.55, spread: 0.22, head: 0.1, tilt: 0, jaw: 0.12, grip: 0.4, amp: 0.5, feel: 1, shake: 0, asym: 0 };
    if (hunt) Object.assign(W, { hip: 0.72, lean: 0.8, sh: -1.2, el: -0.5, spread: 0.16, head: -0.6, jaw: 0.62, grip: 0.55, amp: 1, feel: 0, asym: 0.3 });
    else if (st === 'alert') Object.assign(W, { hip: 0.985, lean: 0.02, sh: -0.18, el: -1.4, spread: 0.3, head: -0.12, tilt: 0.52, jaw: 0.03, grip: 0.12, amp: 0, feel: 0 });
    else if (st === 'investigate' || st === 'lured') Object.assign(W, { hip: 0.8, lean: 0.6, sh: -0.95, el: -0.45, jaw: 0.22, amp: 0.62, head: -0.15 });
    else if (st === 'search') Object.assign(W, { hip: 0.6, lean: 0.88, sh: -0.95, el: -0.6, spread: 0.4, head: -0.35, jaw: 0.4, grip: 0.62, feel: 2.6, amp: 0.5 });
    else if (st === 'grab') Object.assign(W, { hip: 0.74, lean: 0.74, sh: -1.2, el: -0.75, spread: 0.2, head: -0.55, jaw: 0.7, grip: 0.7, feel: 0, amp: 0, asym: 0.45 });
    else if (st === 'stun') Object.assign(W, { hip: 0.86, lean: -0.2, sh: -2.6, el: -2.15, spread: 0.32, head: -0.3, jaw: 0.66, grip: 0.7, amp: 0, feel: 0, shake: 1 });
    else if (st === 'lull') Object.assign(W, { hip: 0.42, lean: 0.52, sh: -0.12, el: -0.22, spread: 0.08, head: 0.55, jaw: 0.07, grip: 0.2, amp: 0, feel: 0 });
    if (sp < 0.1) W.amp = 0; for (const n in W) k[n] = damp(k[n], W[n], hunt || st === 'alert' || st === 'stun' ? 9 : 4, dt);
    const sw = Math.sin(this.ph), cw = Math.cos(this.ph), A = k.amp, run = sat((A - 0.6) / 0.4), shk = k.shake * noise(t * 17) * 0.02, tw = noise(t * 5) * 0.02 + k.shake * noise(t * 13) * 0.12;
    const hipY = this.gait(k.hip, sw, cw, A, run, 0.035 + (1 - k.hip) * 0.12); this.setRoot(hipY + Math.sin(t * 1.3) * 0.004, shk); r.rot('root', 0, -sw * 0.12 * A, sw * 0.04 * A + tw * 0.4); this.spine(k.lean + Math.sin(t * 1.3) * 0.012, sw * 0.5 * A, tw);
    // 手：平常往前伸、左右慢慢掃著摸路；追人時一前一後地抓
    const f = Math.min(1, k.feel), fs = k.feel || 1, sL = Math.sin(t * 0.75 * fs) * 0.3 * f, sR = Math.sin(t * 0.75 * fs + 2.1) * 0.3 * f, a0 = k.sh - k.lean * 0.45, cl = hunt ? 0.55 : 0;
    r.rot('upperarm01.L', a0 - k.asym * 0.5 - sw * cl * A + noise(t * 1.3) * 0.07, 0, k.spread + sL).rot('lowerarm01.L', k.el + k.asym * 0.45 + noise(t * 2 + 3) * 0.12 - Math.max(0, cw) * cl * 0.5).rot('wrist.L', noise(t * 3.1) * 0.35 - 0.25 * f, 0, 0);
    r.rot('upperarm01.R', a0 + k.asym * 0.45 + sw * cl * A + noise(t * 1.1 + 5) * 0.07, 0, -(k.spread + sR + k.asym * 0.2)).rot('lowerarm01.R', k.el - k.asym * 0.5 + noise(t * 2.3 + 9) * 0.12 - Math.max(0, -cw) * cl * 0.5).rot('wrist.R', noise(t * 2.7 + 7) * 0.35 - 0.25 * f, 0, 0); this.hand('L', k.grip, 0.3); this.hand('R', k.grip, 0.3);
    // 頭：平常左右慢慢轉著聽；聽到聲音時歪向一邊停住；追人時抬起來對著前面
    const yaw = (this.yaw = damp(this.yaw, hunt ? noise(t * 9) * 0.18 : st === 'alert' || st === 'lull' ? 0 : Math.sin(t * 0.9) * 0.7 + noise(t * 3) * 0.15, 6, dt)), hx = k.head - k.lean * 0.35 + (st === 'lull' ? Math.sin(t * 0.8) * 0.05 : 0);
    r.rot('neck01', hx * 0.45, yaw * 0.45, k.tilt * 0.4 + noise(t * 0.7) * 0.05).rot('head', hx * 0.55, yaw * 0.55, k.tilt * 0.6 + noise(t * 0.7) * 0.07).rot('jaw', k.jaw + noise(t * 6) * 0.03 * (1 + k.shake * 3)); r.apply();
  }
}

// ───────── 鬼 ─────────
// o：{ char 用哪個身體：ghostf 長髮女鬼｜gaunt 皮包骨（餓鬼；縮小就是魔神仔）｜effigy 紙紮人｜stalker 戴面具的黑西裝,
//      tint 袍子的顏色, color 整個人染色, rough 粗糙度倍率（濕的調低）, tall 幾倍高, shy 頭髮蓋住臉、從頭到尾不露臉, glow 腳下那圈微光的顏色, aura 微光多亮, lamp 起煞時身上的光多亮, eyes 起煞時眼睛的反光多亮 }
// 女鬼和紙人是飄的（腳尖垂著、離地一點點）；皮包骨和面具人是用走的。起煞時頭會抬起來轉向鏡頭，動作一格一格地跳
const KIND = { ghostf: { float: true }, effigy: { float: true, stiff: true }, gaunt: { low: true }, stalker: { upright: true }, slasher: { upright: true }, corpse: { upright: true }, host: { low: true }, crawler: { low: true } };
export class Wraith extends Body {
  constructor(o = {}) {
    const name = o.char || 'ghostf'; super(name, { tint: o.tint, color: o.color, rough: o.rough, extra: !!o.shy }); this.o = o; this.kind = KIND[name] || {}; const sc = (this.sc = o.tall || 1), glow = o.glow || '#9fb4c8'; this.rig.g.scale.setScalar(sc); this.H = this.rig.dim.height * sc;
    // 腳下那一圈微光：讓人在全黑裡也看得出祂在哪。很暗，只是地上一點冷光
    const au = new T.MeshBasicMaterial({ map: dotTex(), color: new T.Color(glow).multiplyScalar(o.aura ?? 0.1), transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }); au.userData.o = 1; this.fx.push(au); this.aura = new T.Mesh(geo('w-aura', () => new T.PlaneGeometry(1, 1)), au); this.aura.rotation.x = -Math.PI / 2; this.aura.position.y = 0.035; this.aura.scale.setScalar(2.1 * sc); this.aura.renderOrder = 3; this.g.add(this.aura);
    this.lamp = new T.PointLight(glow, 0, 5.5, 1.6); this.lamp.position.set(0, 0.6 * this.H, 0.95); this.g.add(this.lamp); this.hot = 0; this.yaw = 0;
    const K = this.kind; this.base = K.float ? { y: K.stiff ? 0.015 : 0.1, lean: 0.03, sh: K.stiff ? 0 : 0.04, el: K.stiff ? -0.05 : -0.14, spread: K.stiff ? 0.2 : 0.05, look: K.stiff ? 1 : 0, jaw: 0, grip: 0.3, tilt: 0, asym: 0 } : K.upright ? { hip: 1, lean: 0.02, sh: 0.03, el: -0.14, spread: 0.07, look: 0.7, jaw: 0, grip: 0.35, tilt: 0, amp: 0.55 } : { hip: o.crouch ?? 0.82, lean: 0.4, sh: -0.25, el: -0.6, spread: 0.14, look: 0.25, jaw: 0.2, grip: 0.45, tilt: 0, amp: 0.6, asym: 0 }; if (K.upright) this.base.asym = 0;
    this.k = { ...this.base, amp: 0 }; this.pose(0.001, { state: 'roam' });
  }
  // s：{ speed, state: roam｜hunt｜lunge｜stun｜still, eye 鏡頭的位置（有給就真的看向鏡頭） }
  pose(dt, s) {
    this.t += dt; const k = this.k, o = this.o, K = this.kind, st = s.state, still = st === 'still', hot = st === 'hunt' || st === 'lunge', r = this.rig, sp = s.speed || 0, W = { ...this.base };
    if (K.float) { if (st === 'hunt') Object.assign(W, K.stiff ? { sh: -1.35, el: -0.05, spread: 0.1, tilt: 0.42 } : { y: 0.16, lean: 0.24, sh: -0.75, el: -0.95, spread: 0.26, look: o.shy ? 0 : 1, jaw: 0.55, grip: 0.55, asym: 0.5 }); else if (st === 'lunge') Object.assign(W, K.stiff ? { lean: 0.3, sh: -1.5, el: 0, spread: 0.05, tilt: -0.45 } : { y: 0.05, lean: 0.55, sh: -1.3, el: -0.7, spread: 0.34, look: o.shy ? 0 : 1, jaw: 0.85, grip: 0.6, asym: 0.25 }); else if (st === 'stun') Object.assign(W, { lean: -0.35, sh: -2.45, el: -2.0, spread: 0.25, look: K.stiff ? 1 : 0.15, jaw: 0.35 }); }
    else if (K.upright) { if (st === 'hunt') Object.assign(W, { hip: 0.9, lean: 0.16, sh: -0.2, el: -0.75, tilt: 0.4, look: 1, grip: 0.9 }); else if (st === 'lunge') Object.assign(W, { hip: 0.84, lean: 0.5, sh: -1.45, el: -0.25, look: 1, grip: 0.15, amp: 1 }); else if (st === 'stun') Object.assign(W, { hip: 0.9, lean: -0.22, sh: -2.3, el: -2.05, spread: 0.3, look: 0.2, amp: 0 }); }
    else { if (st === 'hunt') Object.assign(W, { hip: W.hip - 0.1, lean: 0.62, sh: -0.9, el: -0.8, spread: 0.24, look: 1, jaw: 0.7, grip: 0.6, amp: 1, asym: 0.35 }); else if (st === 'lunge') Object.assign(W, { hip: W.hip - 0.2, lean: 0.85, sh: -1.35, el: -0.55, spread: 0.3, look: 1, jaw: 0.9, grip: 0.65, amp: 1, asym: 0.2 }); else if (st === 'stun') Object.assign(W, { lean: -0.2, sh: -2.5, el: -2.1, spread: 0.3, look: 0.1, jaw: 0.5, amp: 0 }); }
    this.hot = damp(this.hot, hot || still ? 1 : 0, 5, dt); this.lamp.intensity = this.a * this.hot * (o.lamp ?? 1.6) * (still ? 1 : 0.8 + noise(this.t * 11) * 0.2); r.fig.value.y = (o.eyes ?? 0.5) * this.hot;
    this.aura.material.color.set(o.glow || '#9fb4c8').multiplyScalar((o.aura ?? 0.1) * (0.8 + this.hot * (1.2 + noise(this.t * 9) * 0.4)) * this.a);
    if (still) return; if (!K.float && sp < 0.1) W.amp = 0; for (const n in W) k[n] = damp(k[n], W[n], K.stiff ? 14 : 8, dt);
    const t = hot && !K.stiff ? Math.floor(this.t * 12) / 12 : this.t, soft = K.stiff ? 0 : 1, sc = this.sc, jit = hot ? noise(t * 31) * 0.03 * soft : 0; // 起煞時動作一格一格跳，像壞掉的影片
    if (K.float) {
      const bob = Math.sin(t * 1.6) * 0.035 * soft, sway = Math.sin(t * 0.9) * 0.04 * soft; r.g.position.set(jit, (k.y + bob) * sc, 0); r.root.position.copy(r.rootRest); r.rot('root', k.lean * 0.35, 0, sway + (hot ? noise(t * 17) * 0.05 * soft : 0)); this.spine(k.lean * 0.65, 0, sway * 0.5);
      const lag = -k.lean * 0.5 + Math.sin(t * 1.6 + 1) * 0.03 * soft, sw2 = Math.sin(t * 1.1) * 0.03 * soft; for (const [sd, z] of [['L', 1], ['R', -1]]) r.rot(`upperleg01.${sd}`, lag + 0.04 + z * sw2, 0, z * 0.015).rot(`lowerleg01.${sd}`, K.stiff ? 0 : 0.14 - z * sw2).rot(`foot.${sd}`, K.stiff ? 0 : 0.8 + z * 0.06);
    } else {
      this.ph += dt * sp * (K.upright ? 3.6 : 4.6) / Math.sqrt(sc); const sw = Math.sin(this.ph), cw = Math.cos(this.ph), A = k.amp, run = sat((A - 0.62) / 0.38), hipY = this.gait(k.hip, sw, cw, A, run, K.upright ? 0.02 : 0.05); r.g.position.set(jit, 0, 0); this.setRoot(hipY + Math.sin(this.t * 1.4) * 0.003);
      r.rot('root', 0, -sw * 0.1 * A, sw * 0.03 * A + (hot ? noise(t * 17) * 0.04 : 0)); this.spine(k.lean + Math.sin(this.t * 1.4) * 0.01, sw * 0.5 * A, K.upright ? 0 : noise(t * 0.8) * 0.06);
    }
    // 手
    const a0 = k.sh - k.lean * (K.float ? 0.5 : 0.4), wob = K.float || K.upright ? 0 : 0.5, sw = K.float ? 0 : Math.sin(this.ph) * k.amp * (K.upright ? 0.3 : 0.4), reach = K.upright && st === 'lunge' ? 1 : 0;
    const as = k.asym || 0, bend = K.float || K.low ? -0.55 * sat(-k.sh) : 0;
    r.rot('upperarm01.L', (reach ? 0.25 : a0 - as * 0.55) - sw + noise(t * 1.7) * 0.12 * soft * (K.upright ? 0.2 : 1), 0, k.spread).rot('lowerarm01.L', (reach ? -0.5 : k.el + as * 0.5) + noise(t * 2.1 + 3) * 0.1 * soft * (K.upright ? 0.2 : 1)).rot('wrist.L', bend + noise(t * 4) * 0.3 * soft * (K.upright ? 0 : 1), 0, 0);
    r.rot('upperarm01.R', a0 + as * 0.5 + sw + noise(t * 1.9 + 4) * 0.12 * soft * (K.upright ? 0.2 : 1), 0, -k.spread - as * 0.15).rot('lowerarm01.R', k.el - as * 0.45 + noise(t * 2.4 + 8) * 0.1 * soft * (K.upright ? 0.2 : 1)).rot('wrist.R', bend + noise(t * 4.4 + 2) * 0.3 * soft * (K.upright ? 0 : 1), 0, 0); this.hand('L', reach ? 1.1 : k.grip, K.stiff || K.upright ? 0 : 0.3 + wob * 0.2); this.hand('R', k.grip, K.stiff || K.upright ? 0 : 0.3 + wob * 0.2);
    // 頭：低著（頭髮蓋住臉）→ 抬起來轉向鏡頭
    let toCam = wrapAng(-this.g.rotation.y), up = 0.1; if (s.eye) { const dx = s.eye.x - this.g.position.x, dz = s.eye.z - this.g.position.z; toCam = wrapAng(Math.atan2(dx, dz) - this.g.rotation.y); up = clamp(Math.atan2(s.eye.y - r.dim.eye * sc - (k.y || 0), Math.hypot(dx, dz)), -0.5, 0.9); }
    const lim = 1.45, yawT = K.stiff ? 0 : clamp(toCam, -lim, lim) * k.look + noise(t * 0.6) * 0.3 * (1 - k.look) * soft, yaw = (this.yaw = damp(this.yaw, yawT, hot ? 16 : 3, dt)), bow = K.float ? (o.shy ? 0.62 : 0.5) : K.upright ? 0.06 : 0.3;
    const lk = K.stiff ? 0 : k.look, hx = lerp(bow - k.lean * 0.4, -up * (Math.abs(toCam) < 1.7 ? 1 : 0.2) - k.lean * (K.float ? 0.6 : 0.9), lk), hz = k.tilt + (hot ? noise(t * 23) * 0.25 * soft * (K.upright ? 0.15 : 1) : noise(t * 0.5) * 0.06 * soft);
    r.rot('neck01', hx * 0.45, yaw * 0.4, hz * 0.4).rot('head', hx * 0.55, yaw * 0.6, hz * 0.6).rot('jaw', k.jaw + (hot ? noise(t * 14) * 0.08 * soft : 0)); r.apply();
  }
}
