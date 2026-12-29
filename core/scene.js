// 一場遊戲的 3D 畫面：地圖、玩家、手電筒（真的光和影子）、聲波、地上的東西。讀 sim 的狀態畫出來，自己不決定任何規則。
import * as T from '../vendor/three-kit.js';
import { MapView } from './build.js';
import { Human } from './actors.js';
import { Kit, kitMats, mx } from './props.js';
import { dotTex } from './tex.js';
import { damp, clamp, sat, noise, lerp } from './util.js';

export const MAXP = 6;
// 玩家色：外套、腳下的圈、名牌
export const PCOL = [{ hex: '#e8493f', name: '紅' }, { hex: '#3f8cff', name: '藍' }, { hex: '#f1c232', name: '黃' }, { hex: '#3fc46e', name: '綠' }, { hex: '#b673ff', name: '紫' }, { hex: '#ff8c3f', name: '橘' }];
// 聲波的顏色與亮度
const RING = { step: ['#8fb0bb', 0.3], breath: ['#8fb0bb', 0.22], thud: ['#b9d0d6', 0.5], door: ['#b9d0d6', 0.42], crunch: ['#e4f2f4', 0.8], splash: ['#9fd0e8', 0.6], rattle: ['#e4f2f4', 0.75], glass: ['#ffffff', 1], click: ['#b8ff8a', 0.75], alarm: ['#ff5a3c', 1], bell: ['#ffd27a', 0.95], knock: ['#e4f2f4', 0.8], music: ['#ffd9a0', 0.6], voice: ['#d0b8ff', 0.6], roar: ['#ff4030', 1] };

const _v = new T.Vector3();
const CONE_VS = 'varying float vA; varying vec3 vN; varying vec3 vV; void main(){ vA = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
const CONE_FS = 'varying float vA; varying vec3 vN; varying vec3 vV; uniform vec3 uC; uniform float uK; void main(){ float rim = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.), 1.4); float a = rim * pow(clamp(vA, 0., 1.), 1.6) * uK; gl_FragColor = vec4(uC * a, 1.); }';

// 地上撿得到的東西長什麼樣
const ITEM = {
  fuse: (b, c) => { c('gloss', '#c8d8d0', 0.035, 0.16, 0, 0.12, 0, 8, 0.035, 0, 0, 1.57); c('metal', '#b08d3e', 0.04, 0.04, -0.08, 0.12, 0, 8, 0.04, 0, 0, 1.57); c('metal', '#b08d3e', 0.04, 0.04, 0.08, 0.12, 0, 8, 0.04, 0, 0, 1.57); },
  bottle: (b, c) => { c('gloss', '#6a3a1e', 0.045, 0.16, 0, 0.1, 0, 8); c('gloss', '#6a3a1e', 0.02, 0.07, 0, 0.215, 0, 6); b('matte', '#d8d2bd', 0.075, 0.06, 0.02, 0, 0.1, 0.035); },
  tape: b => { b('matte', '#22242a', 0.2, 0.03, 0.13, 0, 0.1, 0); b('matte', '#d8d2bd', 0.14, 0.032, 0.05, 0, 0.1, -0.02); },
  key: (b, c) => { c('metal', '#c9a94a', 0.045, 0.012, 0, 0.1, -0.05, 10); b('metal', '#c9a94a', 0.02, 0.012, 0.14, 0, 0.1, 0.05); b('metal', '#c9a94a', 0.05, 0.012, 0.02, 0.02, 0.1, 0.1); },
  card: b => { b('gloss', '#e8e4d8', 0.16, 0.01, 0.1, 0, 0.1, 0); b('matte', '#b3271d', 0.16, 0.012, 0.03, 0, 0.1, -0.03); },
  musicbox: (b, c) => { b('gloss', '#5a2a1e', 0.22, 0.12, 0.16, 0, 0.12, 0); b('metal', '#c9a94a', 0.24, 0.02, 0.18, 0, 0.19, 0); c('metal', '#c9a94a', 0.01, 0.1, 0.13, 0.12, 0, 6, 0.01, 0, 0, 1.57); c('gloss', '#e8e4d8', 0.03, 0.05, 0, 0.23, 0, 8); },
  nametag: b => { b('gloss', '#e8e4d8', 0.2, 0.01, 0.07, 0, 0.1, 0); b('matte', '#1d3a8a', 0.2, 0.012, 0.02, 0, 0.1, -0.025); },
  battery: (b, c) => { c('metal', '#2a8a4a', 0.03, 0.12, 0, 0.1, 0, 8, 0.03, 0, 0, 1.57); c('metal', '#c9a94a', 0.015, 0.02, 0.07, 0.1, 0, 6, 0.015, 0, 0, 1.57); },
  charm: b => { b('matte', '#e2c02e', 0.1, 0.006, 0.26, 0, 0.1, 0); b('matte', '#a3271f', 0.05, 0.008, 0.18, 0, 0.1, 0); },
  incense: (b, c) => { c('metal', '#b08d3e', 0.09, 0.08, 0, 0.04, 0, 10, 0.11); for (const x of [-0.03, 0, 0.03]) { c('matte', '#7a3020', 0.005, 0.3, x, 0.23, 0, 4); b('glow', [2.4, 0.6, 0.15], 0.012, 0.012, 0.012, x, 0.385, 0); } },
  ward: b => { b('matte', '#e2c02e', 0.14, 0.004, 0.34, 0, 0.012, 0); b('matte', '#a3271f', 0.07, 0.006, 0.26, 0, 0.012, 0); },
  // 第二批六款
  ammo: (b, c) => { b('matte', '#3f4a34', 0.2, 0.09, 0.13, 0, 0.055, 0); b('matte', '#c9b06a', 0.18, 0.012, 0.05, 0, 0.105, 0); for (const x of [-0.06, -0.02, 0.02, 0.06]) c('metal', '#c9a94a', 0.012, 0.03, x, 0.12, 0.03, 6); },
  medkit: b => { b('gloss', '#d8d6cc', 0.24, 0.1, 0.17, 0, 0.06, 0); b('gloss', '#b3271d', 0.1, 0.012, 0.035, 0, 0.115, 0); b('gloss', '#b3271d', 0.035, 0.012, 0.1, 0, 0.115, 0); b('matte', '#2a2c2e', 0.08, 0.02, 0.02, 0, 0.12, 0.09); },
  crate: (b, c) => { b('matte', '#6a4a2c', 0.78, 1.5, 0.62, 0, 0.9, 0); for (const y of [0.3, 0.9, 1.5]) b('matte', '#4a321c', 0.82, 0.07, 0.66, 0, y, 0); b('matte', '#d8d2bd', 0.3, 0.2, 0.01, 0, 1.15, 0.32); b('matte', '#a3271f', 0.22, 0.05, 0.012, 0, 1.15, 0.325); b('metal', '#4d5558', 0.7, 0.04, 0.5, 0, 0.13, 0.02); for (const x of [-0.33, 0.33]) { c('matte', '#16181a', 0.11, 0.05, x, 0.11, -0.26, 10, 0.11, 0, 0, 1.57); b('metal', '#4d5558', 0.03, 1.5, 0.03, x, 0.85, -0.34); } b('metal', '#4d5558', 0.7, 0.03, 0.03, 0, 1.6, -0.34); },
  oil: (b, c) => { c('gloss', '#8a6a1e', 0.045, 0.17, 0, 0.1, 0, 8); c('gloss', '#8a6a1e', 0.016, 0.06, 0, 0.215, 0, 6); b('matte', '#a3271f', 0.07, 0.07, 0.02, 0, 0.1, 0.04); },
  ore: (b, c) => { b('matte', '#55524c', 0.2, 0.14, 0.17, 0, 0.08, 0); b('matte', '#6a665e', 0.13, 0.11, 0.12, 0.08, 0.14, 0.05); b('matte', '#45423e', 0.12, 0.1, 0.1, -0.08, 0.12, -0.05); b('metal', '#c9a94a', 0.03, 0.03, 0.03, 0.03, 0.16, 0.06); b('metal', '#c9a94a', 0.025, 0.02, 0.025, -0.05, 0.13, 0.04); },
  gold: (b, c) => { b('metal', '#c9a94a', 0.11, 0.07, 0.09, 0, 0.05, 0); b('metal', '#d8b85a', 0.07, 0.05, 0.06, 0.04, 0.09, 0.02); b('glow', [0.5, 0.4, 0.12], 0.02, 0.02, 0.02, -0.02, 0.1, 0.03); },
  lantern: (b, c) => { c('metal', '#3a3d3a', 0.07, 0.03, 0, 0.02, 0, 10); c('glow', [2.6, 1.7, 0.7], 0.045, 0.11, 0, 0.1, 0, 8); c('metal', '#3a3d3a', 0.065, 0.03, 0, 0.17, 0, 10, 0.03); for (const a of [0, 2.1, 4.2]) c('metal', '#3a3d3a', 0.006, 0.12, Math.sin(a) * 0.055, 0.1, Math.cos(a) * 0.055, 4); },
  dynamite: (b, c) => { for (const [x, y] of [[-0.035, 0.05], [0.035, 0.05], [0, 0.11]]) c('matte', '#a3271f', 0.03, 0.24, x, y, 0, 8, 0.03, 0, 0, 1.57); b('matte', '#1c1c1c', 0.03, 0.14, 0.11, 0, 0.07, 0); c('matte', '#d8d2bd', 0.004, 0.1, 0.12, 0.14, 0, 4, 0.004, 0, 0, 0.6); },
  gas: (b, c) => { b('gloss', '#a3271f', 0.3, 0.36, 0.16, 0, 0.2, 0); b('gloss', '#8a2018', 0.2, 0.03, 0.05, -0.02, 0.4, 0); c('matte', '#16181a', 0.03, 0.06, 0.1, 0.41, 0, 8); },
  cbatt: (b, c) => { b('matte', '#1c1e22', 0.28, 0.2, 0.18, 0, 0.11, 0); b('matte', '#b3271d', 0.26, 0.03, 0.16, 0, 0.22, 0); for (const x of [-0.08, 0.08]) c('metal', '#8a9296', 0.018, 0.04, x, 0.25, 0, 6); },
  carkey: (b, c) => { c('metal', '#8a9296', 0.03, 0.01, 0, 0.1, -0.03, 8); b('metal', '#8a9296', 0.015, 0.01, 0.1, 0, 0.1, 0.04); b('matte', '#1c1e22', 0.06, 0.02, 0.06, 0, 0.1, -0.05); b('gloss', '#a3271f', 0.05, 0.005, 0.03, 0.05, 0.1, -0.07); },
  plug: (b, c) => { c('gloss', '#e8e4d8', 0.02, 0.09, 0, 0.1, 0, 8, 0.02, 0, 0, 1.57); c('metal', '#8a9296', 0.028, 0.03, 0.03, 0.1, 0, 6, 0.028, 0, 0, 1.57); c('metal', '#8a9296', 0.01, 0.05, 0.07, 0.1, 0, 5, 0.01, 0, 0, 1.57); },
  mkey: (b, c) => { c('metal', '#8a9296', 0.05, 0.012, 0, 0.1, -0.05, 10); b('metal', '#8a9296', 0.02, 0.012, 0.14, 0, 0.1, 0.05); b('gloss', '#2f5d8a', 0.09, 0.014, 0.06, 0, 0.1, -0.1); },
  sample: (b, c) => { c('gloss', '#c8d8d0', 0.02, 0.12, 0, 0.1, 0, 8, 0.02, 0, 0, 1.57); c('gloss', '#7a1512', 0.018, 0.07, -0.02, 0.1, 0, 8, 0.018, 0, 0, 1.57); },
};

export class GameView {
  // o：{ map: 傳給 MapView 的選項, spot: 手電筒顏色／亮度, glow: 玩家身邊的微光亮度, frame: 'team' 鏡頭跟著人｜'full' 固定看整張圖 }
  constructor(stage, world, o = {}) {
    this.stage = stage; this.w = world; this.o = { frame: 'team', spot: 55, glow: 1.1, ...o }; this.map = new MapView(stage, world, o.map); this.g = new T.Group(); this.g.name = 'game'; stage.scene.add(this.g); this.own = []; this.mats = kitMats(); this.t = 0;
    this.figs = []; this.rigs = []; this.ringPool = []; this.items = new Map(); this.shots = new Map(); this.haz = new Map(); this.tags = []; this.proto = {};
    const Q = stage.Q, coneG = this.keep(new T.CylinderGeometry(0.03, 1, 1, 20, 1, true)); coneG.translate(0, -0.5, 0); coneG.rotateX(Math.PI / 2); // 尖端在原點、往 -z 張開；uv.y：1 在尖端
    for (let i = 0; i < MAXP; i++) {
      const spot = new T.SpotLight('#ffe9c6', 0, 13, 0.5, 0.6, 1.15), tgt = new T.Object3D(); spot.target = tgt; spot.castShadow = i < Q.spots && Q.shadow > 0; if (spot.castShadow) { const s = spot.shadow; s.mapSize.setScalar(Q.shadow); s.camera.near = 0.25; s.camera.far = 13; s.bias = -0.0025; s.normalBias = 0.02; s.radius = 2.5; s.autoUpdate = false; }
      const glow = new T.PointLight('#ffe2b8', 0, 3.4, 1.4), cone = new T.Mesh(coneG, this.keep(new T.ShaderMaterial({ vertexShader: CONE_VS, fragmentShader: CONE_FS, uniforms: { uC: { value: new T.Color('#ffe9c6') }, uK: { value: 0 } }, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }))); cone.visible = false; cone.renderOrder = 3;
      const ring = new T.Mesh(this.ringG || (this.ringG = this.keep(new T.RingGeometry(0.4, 0.432, 40))), this.keep(new T.MeshBasicMaterial({ color: PCOL[i % 6].hex, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }))); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.visible = false; ring.renderOrder = 2;
      this.g.add(spot, tgt, glow, cone, ring); this.rigs.push({ spot, tgt, glow, cone, ring, k: 0, len: 4 });
    }
    this.full = stage.dir.fit(0, 0, world.W, world.H); stage.dir.frame(0, 0, world.W, world.H, true);
    stage.onQuality = q => this.rigs.forEach((r, i) => { const s = r.spot.shadow, on = i < q.spots && q.shadow > 0; r.spot.castShadow = on; if (on) { s.mapSize.setScalar(q.shadow); s.camera.near = 0.25; s.camera.far = 13; s.bias = -0.0025; s.normalBias = 0.02; s.radius = 2.5; s.autoUpdate = false; } s.map?.dispose(); s.map = null; }); // 畫質被自動調降時，手電筒的陰影跟著變小、變少
  }
  keep(x) { this.own.push(x); return x; }
  itemMesh(k) {
    if (!this.proto[k]) { const kit = new Kit(), fn = ITEM[k] || ITEM.card, add = (key, geo, m, col) => kit.add(key, geo, m, col), b = (key, col, w, h, d, x, y, z) => add(key, new T.BoxGeometry(w, h, d), mx(x, y, z), col), c = (key, col, r, h, x, y, z, seg = 8, rt = r, rx = 0, ry = 0, rz = 0) => add(key, new T.CylinderGeometry(rt, r, h, seg), mx(x, y, z, ry, rx, rz), col); fn(b, c); this.proto[k] = kit.build(this.mats); }
    const g = this.proto[k].clone(); return g;
  }
  ringMesh() { let r = this.ringPool.find(x => !x.busy); if (!r) { if (this.ringPool.length >= 40) return null; const m = new T.Mesh(this.waveG || (this.waveG = this.keep(new T.RingGeometry(0.966, 1, 96))), this.keep(new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }))); m.rotation.x = -Math.PI / 2; m.position.y = 0.06; m.renderOrder = 4; this.g.add(m); r = { m, busy: false }; this.ringPool.push(r); } r.busy = true; r.m.visible = true; return r; }
  // 每一格：照 sim 的狀態更新所有東西。o：{ vis(p) 這個玩家現在畫面上看不看得到（0～1）, still 時間暫停中（特寫時人不要原地踏步）, focus 開哪附近的燈 }
  sync(st, dt, o = {}) {
    this.t += dt; const stage = this.stage, vis = o.vis || (() => 1), tags = (this.tags = []); let n = 0, cx = 0, cz = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    while (this.figs.length < st.ps.length) { const p = st.ps[this.figs.length], f = p.npc ? null : new Human({ color: PCOL[p.col % 6].hex, i: p.i, hold: p.gear }); if (f) this.g.add(f.g); this.figs.push(f); }
    for (const p of st.ps) {
      if (p.npc) { const r = this.rigs[p.i % MAXP]; r.spot.intensity = 0; r.spot.visible = r.glow.visible = false; r.glow.intensity = 0; r.cone.visible = false; r.ring.visible = false; continue; } // 這個「玩家」不是人（例如鬼）：長相由那一款自己畫
      const f = this.figs[p.i], rig = this.rigs[p.i % MAXP], shown = p.state !== 'gone' && p.state !== 'hide', a = shown ? vis(p) : 0; f.va = damp(f.va ?? a, a, 9, dt); f.alpha(f.va); f.place(p.x, p.z, p.face); f.frost(!!p.frozen);
      f.pose(dt, { speed: o.still ? 0 : p.sp, mode: p.frozen ? 'frozen' : p.state === 'down' ? (o.still ? 'cower' : 'down') : p.act ? 'act' : p.carry?.pose ? 'carry' : p.scared ? 'scared' : p.aim ? 'aim' : p.mode, light: p.light && p.lightK > 0.2 });
      // 手電筒
      const on = shown && p.state === 'ok' && p.light ? clamp(p.lightK, 0, 1.3) : 0; rig.k = damp(rig.k, on, 18, dt); const k = rig.k * (0.92 + noise(this.t * 7 + p.i * 9) * 0.08), fx = Math.sin(p.face), fz = Math.cos(p.face), tp = f.torch(_v), hy = tp.y; let hx = tp.x, hz = tp.z; for (let q = 0; q < 4 && this.w.opaque(Math.floor(hx), Math.floor(hz)); q++) { hx = p.x + (hx - p.x) * 0.55; hz = p.z + (hz - p.z) * 0.55; } // 光從手上那支手電筒的鏡片打出去：人蹲下、跑起來，光也跟著低、跟著晃。人貼著牆時把光源拉回來，不然會照到牆的另一邊
      rig.spot.position.set(hx, hy, hz); rig.tgt.position.set(hx + fx * 5, 0.05, hz + fz * 5); rig.spot.intensity = this.o.spot * k; rig.spot.visible = rig.glow.visible = true; if (rig.spot.castShadow) rig.spot.shadow.needsUpdate = k > 0.01; // 燈關掉時只把亮度歸零，不動 visible：燈的數量一變，顯示卡要重新編譯材質，畫面會卡一下
      rig.glow.position.set(p.x + fx * 0.3, 2.3, p.z + fz * 0.3); /* 在頭頂斜前方：放在身體裡會把耳朵從裡面照亮 */ rig.glow.intensity = shown ? this.o.glow * (0.25 + 0.75 * sat(rig.k)) * f.va * (p.state === 'down' ? 0.5 : 1) : 0;
      let len = 1.2; while (len < 5 && !this.w.opaque(Math.floor(hx + fx * (len + 0.4)), Math.floor(hz + fz * (len + 0.4)))) len += 0.4; rig.len = damp(rig.len, len, 12, dt); rig.cone.visible = k > 0.02; rig.cone.position.set(hx, hy, hz); rig.cone.rotation.set(-0.24, p.face + Math.PI, 0, 'YXZ'); rig.cone.scale.set(rig.len * 0.5, rig.len * 0.5, rig.len); rig.cone.material.uniforms.uK.value = 0.085 * k;
      rig.ring.visible = f.va > 0.3 && shown; rig.ring.position.x = p.x; rig.ring.position.z = p.z; rig.ring.material.opacity = 0.42 * f.va * (p.state === 'down' ? 0.5 + 0.4 * Math.sin(this.t * 6) : 1);
      // 名牌
      const hid = p.state === 'hide', th = hid ? this.w.things[p.hideIn] : null, tx = th ? th.x : p.x, tz = th ? th.z : p.z;
      if (p.state !== 'gone' && (hid || f.va > 0.25)) { const [sx, sy] = stage.project(tx, hid ? 2.1 : p.state === 'down' ? 0.9 : 2.05, tz); tags.push({ id: 'p' + p.i, x: sx, y: sy, name: p.name, col: PCOL[p.col % 6].hex, st: hid ? 'hide' : p.frozen ? 'frozen' : p.state, prog: p.act ? p.act.at / p.act.dur : -1, breath: p.hold || p.breath < 0.98 ? p.breath : -1, hold: p.hold, a: hid ? 1 : f.va, mark: p.mark || '', flames: p.flames ?? -1 }); }
      if (p.state !== 'gone' && (o.frameAll || f.va > 0.3 || hid)) { n++; x0 = Math.min(x0, tx); x1 = Math.max(x1, tx); z0 = Math.min(z0, tz); z1 = Math.max(z1, tz); cx += tx; cz += tz; }
    }
    for (let i = st.ps.length; i < MAXP; i++) { const r = this.rigs[i]; r.spot.intensity = 0; r.spot.visible = r.glow.visible = false; r.glow.intensity = 0; r.cone.visible = false; r.ring.visible = false; } // 沒有人用的手電筒整個關掉，省顯示卡
    // 地上的東西
    for (const it of st.items) { let m = this.items.get(it.id); if (it.gone) { if (m) { this.g.remove(m); this.items.delete(it.id); } continue; } if (!m) { m = this.itemMesh(it.k); this.g.add(m); this.items.set(it.id, m); m.userData.s = it.id * 1.7; } const held = it.held >= 0 ? st.ps[it.held] : null; if (held) { m.position.set(held.x + Math.sin(held.face) * (it.fwd ?? 0.32), it.fwd ? 0 : 0.95, held.z + Math.cos(held.face) * (it.fwd ?? 0.32)); /* fwd：推在前面的大東西（箱子），放在地上 */ m.rotation.y = held.face; m.visible = (this.figs[held.i]?.va ?? 1) > 0.3; } else { m.position.set(it.x, 0.02 + (it.float ? 0.25 + Math.sin(this.t * 2 + m.userData.s) * 0.05 : 0), it.z); m.rotation.y = m.userData.s + (it.float ? this.t * 0.8 : 0); m.visible = !it.hid; } m.scale.setScalar(it.big || 1.5); }
    for (const [id, m] of this.items) if (!st.items.some(it => it.id === id)) { this.g.remove(m); this.items.delete(id); }
    // 丟出去的瓶子
    for (const s of st.shots) { let m = this.shots.get(s.id); if (!m) { m = this.itemMesh(s.k); m.scale.setScalar(1.5); this.g.add(m); this.shots.set(s.id, m); } const u = sat(s.t / s.dur); m.position.set(lerp(s.x0, s.x1, u), 1.2 + Math.sin(u * Math.PI) * 1.1 - u * 1.15, lerp(s.z0, s.z1, u)); m.rotation.set(u * 9, u * 4, 0); }
    for (const [id, m] of this.shots) if (!st.shots.some(s => s.id === id)) { this.g.remove(m); this.shots.delete(id); }
    for (const h of st.haz) if (!this.haz.has(h.id)) { const kit = new Kit(); for (let i = 0; i < 22; i++) kit.add('gloss', new T.CircleGeometry(0.03 + Math.random() * 0.06, 3), mx((Math.random() - 0.5) * 1.1, 0.012, (Math.random() - 0.5) * 1.1, Math.random() * 6.3, -Math.PI / 2), '#b9d8dc'); const m = kit.build(this.mats, { cast: false }); m.position.set(h.x, 0, h.z); this.g.add(m); this.haz.set(h.id, m); }
    // 聲波
    for (const r of this.ringPool) r.seen = false;
    for (const nz of st.rings) { let r = this.ringPool.find(x => x.busy && x.id === nz.id); if (!r) { if (nz.t > 0.1) continue; r = this.ringMesh(); if (!r) continue; r.id = nz.id; } r.seen = true; const [col, kk] = RING[nz.kind] || RING.step, u = sat(nz.t / 1.1), e = 1 - (1 - u) ** 2.2; r.m.position.x = nz.x; r.m.position.z = nz.z; r.m.scale.setScalar(Math.max(0.2, nz.r * e)); r.m.material.color.set(col); r.m.material.opacity = kk * 0.7 * (1 - u) ** 1.5 * (o.ringK ?? 1); }
    for (const r of this.ringPool) if (r.busy && !r.seen) { r.busy = false; r.m.visible = false; r.id = -1; }
    // 鏡頭
    if (this.o.frame === 'full' || !n) stage.dir.want = this.full; else { const pad = o.pad ?? 6, minW = o.minW ?? 18.5, w = this.w; let a = x0 - pad, b = x1 + pad, c = z0 - pad * 0.8, d = z1 + pad * 0.62; if (b - a < minW) { const m = (a + b) / 2; a = m - minW / 2; b = m + minW / 2; } if (a < -1) { b += -1 - a; a = -1; } if (b > w.W + 1) { a -= b - w.W - 1; b = w.W + 1; } a = Math.max(a, -1); c = Math.max(c, -1.5); d = Math.min(d, w.H + 1.5); const f = stage.dir.fit(a, c, b, d); stage.dir.want = f.L > this.full.L ? this.full : f; }
    this.map.update(dt, o.focus || (n ? { x: cx / n, z: cz / n } : { x: this.w.W / 2, z: this.w.H / 2 })); this.mid = n ? { x: cx / n, z: cz / n } : null;
  }
  dispose() {
    this.stage.onQuality = null; this.map.dispose(); this.stage.scene.remove(this.g); for (const f of this.figs) f?.dispose(); for (const x of this.own) x.dispose?.(); for (const m of Object.values(this.mats)) m.dispose();
    for (const r of this.rigs) r.spot.dispose(); /* 手電筒的陰影貼圖：不丟的話每換一部片就多佔幾張 */ for (const k in this.proto) this.proto[k].traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  }
}
