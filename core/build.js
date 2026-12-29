// 把格子地圖蓋成 3D：地板、牆（切到 1.5 公尺高，像打開屋頂的模型屋）、門、佈景、燈。
// 牆另外有一份看不見、比較高的「擋光牆」，手電筒的光才不會越過矮牆照進隔壁。
import * as T from '../vendor/three-kit.js';
import { VOID, FLOOR, WALL, DOOR } from './world.js';
import { FLOOR_STYLE, WALL_STYLE, EXTERIOR, signTex, dotTex, decalAtlas, DECAL } from './tex.js';
import { Kit, kitMats, addProp, mx } from './props.js';
import './props2.js';
import { rng32, noise, hash, damp, clamp } from './util.js';
import { detail } from './detail.js';

export const WALL_H = 1.5, PROXY_H = 3.4;
const LAMP_POOL = 10;

// 一片一片的四邊形累積成一個網格
class Quads {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  // 四個角照逆時針給（從正面看）
  add(a, b, c, d, nx, ny, nz, uv) { const k = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); for (let j = 0; j < 4; j++) this.n.push(nx, ny, nz); this.u.push(...uv); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; }
  get empty() { return !this.i.length; }
}

export class MapView {
  constructor(stage, world, o = {}) {
    this.stage = stage; this.w = world; this.g = new T.Group(); this.g.name = 'map'; stage.scene.add(this.g); this.mats = kitMats(); this.own = []; this.t = 0;
    this.H = o.wallH || WALL_H; this.tall = this.H > 2; // 遊戲中牆切到 1.5 公尺（從上面看得進去）；大廳的近景展示用整面牆加天花板
    this.floors(); this.walls(o); this.trims(o); this.props(); this.doorsInit(o); this.lampsInit(); this.litter(o); this.decals(o);
    stage.moonOver(0, 0, world.W, world.H);
  }
  keep(x) { this.own.push(x); return x; }
  floors() {
    const w = this.w, by = new Map();
    for (let cz = 0; cz < w.H; cz++) for (let cx = 0; cx < w.W; cx++) { const i = w.i(cx, cz), t = w.t[i]; if (t !== FLOOR && t !== DOOR) continue; const z = w.zones[w.zn[i]], k = z.floor || 'tile'; let q = by.get(k); if (!q) by.set(k, (q = new Quads())); const s = 0.5; q.add([cx, 0, cz + 1], [cx + 1, 0, cz + 1], [cx + 1, 0, cz], [cx, 0, cz], 0, 1, 0, [cx * s, (cz + 1) * s, (cx + 1) * s, (cz + 1) * s, (cx + 1) * s, cz * s, cx * s, cz * s]); }
    for (const [k, q] of by) { const f = (FLOOR_STYLE[k] || FLOOR_STYLE.tile)(), m = this.keep(detail(new T.MeshStandardMaterial({ map: f.map, bumpMap: f.bump, bumpScale: f.bs * 60, roughness: f.rough, metalness: 0 }), { scale: 2.2, bump: 0.0008, rough: 0.32, dirt: 0.14 })), mesh = new T.Mesh(this.keep(q.geo()), m); /* 粗糙度不均：有些地方像濕的、反光特別亮 */ mesh.receiveShadow = true; mesh.name = 'floor-' + k; this.g.add(mesh); }
  }
  walls(o) {
    const w = this.w, H = this.H, PH = Math.max(PROXY_H, H), side = new Map(), cap = new Quads(), edge = new Quads(), ceil = new Quads(), prox = new Quads(), q = k => { let v = side.get(k); if (!v) side.set(k, (v = new Quads())); return v; };
    const tile = (x, z) => w.tile(x, z), styleOf = (x, z) => w.zones[w.zn[w.i(x, z)]].wall || 'plain';
    for (let cz = 0; cz < w.H; cz++) for (let cx = 0; cx < w.W; cx++) {
      if (w.t[w.i(cx, cz)] !== WALL) continue; cap.add([cx, H, cz + 1], [cx + 1, H, cz + 1], [cx + 1, H, cz], [cx, H, cz], 0, 1, 0, [0, 0, 1, 0, 1, 1, 0, 1]);
      // 四個面：南（+z）、北（-z）、東（+x）、西（-x）。旁邊是地板才畫；最外圈只畫朝鏡頭的南面
      const faces = [[0, 1, [cx, 0, cz + 1], [cx + 1, 0, cz + 1], [cx + 1, H, cz + 1], [cx, H, cz + 1], cx, cx + 1], [0, -1, [cx + 1, 0, cz], [cx, 0, cz], [cx, H, cz], [cx + 1, H, cz], cx + 1, cx], [1, 0, [cx + 1, 0, cz + 1], [cx + 1, 0, cz], [cx + 1, H, cz], [cx + 1, H, cz + 1], cz + 1, cz], [-1, 0, [cx, 0, cz], [cx, 0, cz + 1], [cx, H, cz + 1], [cx, H, cz], cz, cz + 1]];
      for (const [dx, dz, a, b, c, d, u0, u1] of faces) {
        const n = tile(cx + dx, cz + dz); if (n === WALL) continue; if (n === FLOOR) (this.faces ||= []).push([cx + 0.5 + dx * 0.5, cz + 0.5 + dz * 0.5, dx, dz, cx + dx, cz + dz]); const k = PH / H, up = p => [p[0], p[1] ? PH : 0, p[2]];
        if (!this.tall && n !== VOID) { const e = 0.07, y = H + 0.002, ax = c[0], az = c[2], bx = d[0], bz = d[2]; edge.add([ax, y, az], [bx, y, bz], [bx - dx * e, y, bz - dz * e], [ax - dx * e, y, az - dz * e], 0, 1, 0, [0, 0, 1, 0, 1, 1, 0, 1]); } // 牆頂靠房間那一側的亮邊：黑暗裡也看得出房間的輪廓
        prox.add(up(a), up(b), up(c), up(d), dx, 0, dz, [0, 0, 1, 0, 1, k, 0, k]);
        if (n === VOID) { if (dz === 1) q('ext').add(a, b, c, d, dx, 0, dz, [u0 * 0.25, 0, u1 * 0.25, 0, u1 * 0.25, 1, u0 * 0.25, 1]); continue; }
        const uo = dx ? 0.37 : 0; q(styleOf(cx + dx, cz + dz)).add(a, b, c, d, dx, 0, dz, [u0 * 0.25 + uo, 0, u1 * 0.25 + uo, 0, u1 * 0.25 + uo, 1, u0 * 0.25 + uo, 1]); // 東西向的牆貼圖錯開，轉角兩邊才不會長一樣
      }
    }
    for (const [k, v] of side) { const tex = k === 'ext' ? EXTERIOR() : (WALL_STYLE[k] || WALL_STYLE.bare)(), m = this.keep(detail(new T.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1.4, roughness: 0.72, metalness: 0 }), { scale: 3, bump: 0.004, rough: 0.22, dirt: 0.1 })), mesh = new T.Mesh(this.keep(v.geo()), m); mesh.receiveShadow = true; mesh.castShadow = true; mesh.name = 'wall-' + k; this.g.add(mesh); }
    const capM = this.keep(new T.MeshStandardMaterial({ color: o.cap || '#090a0a', roughness: 1, metalness: 0 })), capMesh = new T.Mesh(this.keep(cap.geo()), capM); capMesh.name = 'caps'; this.g.add(capMesh);
    if (!edge.empty) { const em = new T.Mesh(this.keep(edge.geo()), this.keep(new T.MeshStandardMaterial({ color: o.capEdge || '#34383a', roughness: 0.8 }))); em.name = 'cap-edge'; em.receiveShadow = true; this.g.add(em); }
    if (this.tall) { // 天花板：只蓋室內
      for (let cz = 0; cz < w.H; cz++) for (let cx = 0; cx < w.W; cx++) { const i = w.i(cx, cz), t = w.t[i]; if ((t !== FLOOR && t !== DOOR) || w.zones[w.zn[i]].out || w.zones[w.zn[i]].sky) continue; /* out：戶外（牆朝這一側的那一面也不畫）；sky：只是沒有天花板 */ ceil.add([cx, H, cz], [cx + 1, H, cz], [cx + 1, H, cz + 1], [cx, H, cz + 1], 0, -1, 0, [cx * 0.5, cz * 0.5, cx * 0.5 + 0.5, cz * 0.5, cx * 0.5 + 0.5, cz * 0.5 + 0.5, cx * 0.5, cz * 0.5 + 0.5]); }
      if (!ceil.empty) { const cm = new T.Mesh(this.keep(ceil.geo()), this.keep(detail(new T.MeshStandardMaterial({ color: o.ceil || '#55584f', roughness: 0.95, side: T.DoubleSide }), { scale: 1.6, bump: 0.004, rough: 0.1, dirt: 0.45 }))); cm.name = 'ceiling'; cm.receiveShadow = true; cm.castShadow = true; this.g.add(cm); }
    }
    this.proxM = this.keep(new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); const pm = new T.Mesh(this.keep(prox.geo()), this.proxM); pm.castShadow = true; pm.name = 'proxy'; pm.renderOrder = -5; this.g.add(pm);
  }
  // 收邊：踢腳板（每一面室內牆的牆腳）、門框（門洞兩側的框，高牆時門上面還要補一段牆）
  trims(o) {
    const w = this.w, kit = new Kit(), SK = { hosp: '#2f463d', hospw: '#4c5a56', hospt: '#39433f', steel: '#262b2d', bare: '#2b2c29', office: '#23150e', school: '#2b4341', schoolg: '#31432a', schoolt: '#39433f', house: '#321a13', brickw: '#321a13', plaster: '#39352d', woodw: '#1f130c' };
    for (let cz = 0; cz < w.H; cz++) for (let cx = 0; cx < w.W; cx++) {
      if (w.t[w.i(cx, cz)] !== WALL) continue;
      for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const nx = cx + dx, nz = cz + dz; if (!w.inb(nx, nz)) continue; const t = w.t[w.i(nx, nz)]; if (t !== FLOOR) continue; const z = w.zones[w.zn[w.i(nx, nz)]]; if (z.out) continue; const col = SK[z.wall] || '#2b2c29';
        kit.add('matte', new T.BoxGeometry(dx ? 0.03 : 1, 0.11, dx ? 1 : 0.03), mx(cx + 0.5 + dx * 0.515, 0.055, cz + 0.5 + dz * 0.515), col); kit.add('matte', new T.BoxGeometry(dx ? 0.018 : 1, 0.018, dx ? 1 : 0.018), mx(cx + 0.5 + dx * 0.509, 0.118, cz + 0.5 + dz * 0.509), col); }
    }
    const DH = this.tall ? 2.04 : 1.44;
    for (const d of w.doors) { const z = w.zones[w.zn[w.i(d.cx, d.cz)]], col = d.frame || z.frame || '#2a2622', h = d.ax === 'h';
      for (const s of [0.03, 0.97]) { const nx = d.cx + (h ? (s < 0.5 ? -1 : 1) : 0), nz = d.cz + (h ? 0 : s < 0.5 ? -1 : 1); if (w.inb(nx, nz) && w.t[w.i(nx, nz)] === DOOR) continue; kit.add('matte', new T.BoxGeometry(h ? 0.06 : 1.02, DH, h ? 1.02 : 0.06), mx(d.cx + (h ? s : 0.5), DH / 2, d.cz + (h ? 0.5 : s)), col); } // 雙開門中間不要立柱
      kit.add('matte', new T.BoxGeometry(h ? 1 : 1.02, 0.012, h ? 1.02 : 1), mx(d.cx + 0.5, 0.006, d.cz + 0.5), '#1c1a18'); // 門檻
      if (this.tall) { kit.add('matte', new T.BoxGeometry(h ? 1 : 1.02, 0.08, h ? 1.02 : 1), mx(d.cx + 0.5, DH + 0.04, d.cz + 0.5), col); kit.add('matte', new T.BoxGeometry(1, this.H - DH - 0.08, 1), mx(d.cx + 0.5, (this.H + DH + 0.08) / 2, d.cz + 0.5), '#8a8c84'); }
    }
    const grp = kit.build(this.mats); grp.name = 'trims'; this.g.add(grp);
  }
  // 掛在牆上的東西要放在哪一面：r = 0 南面、1 西面、2 北面、3 東面
  wallM(th) { const { cx, cz, r } = th, half = th.len / 2; return r === 0 ? mx(cx + half, 0, cz + 1.001, 0) : r === 2 ? mx(cx + half, 0, cz - 0.001, Math.PI) : r === 1 ? mx(cx - 0.001, 0, cz + half, -Math.PI / 2) : mx(cx + 1.001, 0, cz + half, Math.PI / 2); }
  thingM(th) { return th.wall ? this.wallM(th) : mx(th.x, 0, th.z, (-th.r * Math.PI) / 2); }
  props() {
    const kit = new Kit();
    for (const th of this.w.things) { if (th.hidden || th.dyn) continue; /* dyn：會動的東西（例如校門），由那一款的 view 自己畫 */ const M = this.thingM(th); if (th.k === 'sign' || th.k === 'board' || th.k === 'couplet') this.signMesh(th, M); else addProp(kit, th, M); }
    const grp = kit.build(this.mats); grp.name = 'props'; this.g.add(grp); this.propsG = grp;
  }
  signMesh(th, M) {
    let tex, W = 0.9, Hh = 0.32, y = 1.2, frame = null;
    if (th.k === 'couplet') { W = 0.3; Hh = 1.3; y = 0.8; tex = signTex('cp' + th.text + (th.style || ''), 96, 416, { bg: th.style === 'white' ? '#d2cec2' : '#8f1f16', fg: th.style === 'white' ? '#1a2238' : '#e2b84a', lines: [th.text], vertical: true, seed: th.i + 5 }); }
    else if (th.k === 'board') { W = th.len - 0.3; Hh = 0.95; y = 0.95; const st = th.style || 'black'; tex = signTex('bd' + th.i + st, 768, 256, st === 'black' ? { bg: '#1f3a2e', fg: 'rgba(225,230,215,.82)', lines: th.text || [], size: 0.34, border: '#6a4a30', deco: chalk, seed: th.i + 3 } : st === 'red' ? { bg: '#7a1a14', fg: '#e6c05a', lines: th.text || [], size: 0.5, border: '#c59b3c', seed: th.i + 3 } : { bg: '#7a6248', fg: '#2a2018', lines: th.text || [], size: 0.3, border: '#3a2a1c', deco: notes, seed: th.i + 3 }); frame = '#3a2a1c'; }
    else { const st = th.style || 'plate'; W = th.wide || 0.9; Hh = th.tall || 0.3; y = th.y || 1.22; tex = signTex('sg' + th.text + st, 384, Math.round((384 * Hh) / W), st === 'plate' ? { bg: '#1d4638', fg: '#e6ece2', lines: [th.text], size: 0.5, border: '#c9d2c4' } : st === 'wood' ? { bg: '#3a271b', fg: '#d8c7a0', lines: [th.text], size: 0.5, border: '#1c120c' } : st === 'red' ? { bg: '#8f1f16', fg: '#e2b84a', lines: [th.text], size: 0.52 } : st === 'dark' ? { bg: '#15181c', fg: '#e8ecee', lines: [th.text], size: 0.5, font: 'sans' } : st === 'blue' ? { bg: '#173a6a', fg: '#eef2f6', lines: [th.text], size: 0.5, font: 'sans' } : st === 'yellow' ? { bg: '#c9a21a', fg: '#141414', lines: [th.text], size: 0.5, font: 'sans' } : { bg: '#c9c2ab', fg: '#b3271d', lines: [th.text], size: 0.5, border: '#b3271d' }); }
    const m = new T.Mesh(this.keep(new T.PlaneGeometry(W, Hh)), this.keep(new T.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: th.glow ?? 0.03 }))); m.applyMatrix4(new T.Matrix4().multiplyMatrices(M, mx(0, y, 0.02))); m.receiveShadow = true; m.name = 'sign'; this.g.add(m);
    if (frame) { const f = new T.Mesh(this.keep(new T.BoxGeometry(W + 0.1, Hh + 0.1, 0.03)), this.keep(new T.MeshStandardMaterial({ color: frame, roughness: 0.8 }))); f.applyMatrix4(new T.Matrix4().multiplyMatrices(M, mx(0, y, 0))); this.g.add(f); }
  }
  doorsInit(o) {
    this.doors = []; const DH = this.tall ? 2.0 : 1.42, col = o.door || '#8a7a5e', geo = this.keep(new T.RoundedBoxGeometry(0.9, DH, 0.055, 1, 0.012)), pgeo = this.keep(new T.BoxGeometry(0.98, PROXY_H, 0.05)), kgeo = this.keep(new T.BoxGeometry(0.28, 0.5, 0.065)), lgeo = this.keep(new T.BoxGeometry(0.07, 0.07, 0.03)), pg = this.keep(new T.BoxGeometry(0.7, 0.34, 0.066)), hg = this.keep(new T.CylinderGeometry(0.018, 0.018, 0.14, 8)), plate = this.keep(new T.BoxGeometry(0.05, 0.2, 0.068));
    for (const d of this.w.doors) {
      const z = this.w.zones[this.w.zn[this.w.i(d.cx, d.cz)]], piv = new T.Group(), c = d.color || z.door || col, mat = this.keep(detail(new T.MeshStandardMaterial({ color: c, roughness: 0.6 }), { scale: 5, bump: 0.003, rough: 0.2, dirt: 0.3, streak: 0.7 })), panel = new T.Mesh(geo, mat), win = new T.Mesh(kgeo, this.keep(new T.MeshStandardMaterial({ color: '#0c1416', roughness: 0.15 }))), prox = new T.Mesh(pgeo, this.proxM), led = new T.Mesh(lgeo, this.keep(new T.MeshBasicMaterial({ color: '#ff2a1a', toneMapped: false })));
      panel.position.set(0.48, DH / 2, 0); win.position.set(0.48, DH - 0.36, 0); prox.position.set(0.5, PROXY_H / 2, 0); led.position.set(0.84, 0.95, 0.05); panel.castShadow = panel.receiveShadow = true; prox.castShadow = true; piv.add(panel, win, prox, led);
      // 門板上的細節：下半截的凹板、把手和門鎖的金屬片
      const low = new T.Mesh(pg, mat); low.position.set(0.48, 0.34, 0); low.scale.set(1, 1.3, 1); const hd = new T.Mesh(hg, this.mats.metal); hd.rotation.x = Math.PI / 2; hd.position.set(0.86, 0.78, 0); const pl = new T.Mesh(plate, this.mats.metal); pl.position.set(0.86, 0.78, 0); piv.add(low, hd, pl);
      if (d.ax === 'h') piv.position.set(d.cx, 0, d.cz + 0.5); else { piv.position.set(d.cx + 0.5, 0, d.cz); piv.rotation.y = -Math.PI / 2; } this.g.add(piv); this.doors.push({ d, piv, base: piv.rotation.y, led, a: -1 });
    }
  }
  lampsInit() {
    this.lamps = []; this.pool = []; const dot = dotTex();
    for (let i = 0; i < LAMP_POOL; i++) { const l = new T.PointLight('#ffffff', 0, 8, 1.5); l.position.set(0, -50, 0); this.g.add(l); this.pool.push(l); }
    for (const l of this.w.lamps) {
      const c = new T.Color(l.color), lum = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; c.lerp(new T.Color(lum, lum * 0.98, lum * 0.9), l.kind === 'red' || l.kind === 'lantern' ? 0.12 : 0.3); /* 燈的顏色抽掉一些：髒掉的日光燈，不是霓虹燈 */ const mat = this.keep(new T.MeshBasicMaterial({ color: c, toneMapped: false })), g = new T.Group(); g.position.set(l.x, 0, l.z); let fix = null;
      const wire = (x, y0, y1) => { const m = new T.Mesh(this.keep(new T.CylinderGeometry(0.006, 0.006, y1 - y0, 4)), this.mats.metal); m.position.set(x, (y0 + y1) / 2, 0); g.add(m); };
      if (l.kind === 'tube') { fix = new T.Mesh(this.keep(new T.BoxGeometry(1.2, 0.05, 0.1)), mat); fix.position.y = l.y; if (l.rot) fix.rotation.y = Math.PI / 2; const hs = new T.Mesh(this.keep(new T.BoxGeometry(1.3, 0.04, 0.2)), this.mats.metal); hs.position.y = l.y + 0.05; if (l.rot) hs.rotation.y = Math.PI / 2; g.add(hs); }
      else if (l.kind === 'bulb') { fix = new T.Mesh(this.keep(new T.SphereGeometry(0.06, 10, 8)), mat); fix.position.y = l.y; wire(0, l.y + 0.05, l.y + 1.2); }
      else if (l.kind === 'red') { fix = new T.Mesh(this.keep(new T.BoxGeometry(0.22, 0.1, 0.1)), mat); fix.position.y = l.y; }
      else if (l.kind === 'lantern') { fix = new T.Mesh(this.keep(new T.SphereGeometry(0.2, 12, 10)), mat); fix.scale.set(1, 1.15, 1); fix.position.y = l.y; wire(0, l.y + 0.2, l.y + 1.3); for (const s of [-1, 1]) { const cap = new T.Mesh(this.keep(new T.CylinderGeometry(0.09, 0.09, 0.04, 10)), this.mats.metal); cap.position.y = l.y + s * 0.22; g.add(cap); } }
      else if (l.kind === 'candle') { fix = new T.Mesh(this.keep(new T.SphereGeometry(0.03, 6, 5)), mat); fix.position.y = l.y; }
      else if (l.kind === 'exit') { fix = new T.Mesh(this.keep(new T.BoxGeometry(0.4, 0.14, 0.06)), mat); fix.position.y = l.y; }
      if (fix) g.add(fix);
      const pm = this.keep(new T.MeshBasicMaterial({ map: dot, color: c, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })), pl = new T.Mesh(this.keep(new T.PlaneGeometry(1, 1)), pm); pl.rotation.x = -Math.PI / 2; pl.position.y = 0.03; pl.scale.setScalar(l.range * 1.1); pl.renderOrder = 2; g.add(pl);
      this.g.add(g); this.lamps.push({ l, g, mat, pm, c, lv: l.on ? 1 : 0, seed: l.i * 13.7 + 1 });
    }
  }
  // 地上的小雜物：紙張、落葉、碎屑。純裝飾，讓地板不會太乾淨
  litter(o) {
    const w = this.w, r = rng32(977), kit = new Kit(), pal = { paper: ['#b9b4a2', '#a9a28f', '#c4bfad'], leaf: ['#4a3a20', '#5a4a26', '#3a4a22'], dust: ['#2a2a26', '#34322c'] };
    for (let cz = 0; cz < w.H; cz++) for (let cx = 0; cx < w.W; cx++) { const i = w.i(cx, cz); if (w.t[i] !== FLOOR || w.bk[i]) continue; const z = w.zones[w.zn[i]], n = z.litter ?? 0.12; if (r() > n) continue; const kind = z.litterKind || 'paper', cols = pal[kind], k = 1 + ((r() * 3) | 0); for (let j = 0; j < k; j++) { const g = kind === 'leaf' ? new T.CircleGeometry(0.05 + r() * 0.05, 5) : new T.PlaneGeometry(0.16 + r() * 0.12, 0.22 + r() * 0.1); kit.add('matte', g, mx(cx + 0.15 + r() * 0.7, 0.006 + r() * 0.004, cz + 0.15 + r() * 0.7, r() * 6.3, -Math.PI / 2), cols[(r() * cols.length) | 0]); } }
    const grp = kit.build(this.mats, { cast: false }); grp.name = 'litter'; this.g.add(grp);
  }
  // 髒東西（每一處都不一樣）：地上的血灘和拖行的血痕、牆上的血手印、霉斑、水漬、抓痕。哪一張地圖多髒、髒什麼，看區域的牆是哪一種
  decals(o) {
    const w = this.w, r = rng32(1543 + w.W * 31 + w.H), wet = new Quads(), dry = new Quads(), H = Math.min(this.H, 1.46), uv = (k, flip) => { const u0 = (k % 4) / 4, v1 = 1 - ((k / 4) | 0) / 2, u1 = u0 + 0.25, v0 = v1 - 0.5; return flip ? [u1, v0, u0, v0, u0, v1, u1, v1] : [u0, v0, u1, v0, u1, v1, u0, v1]; };
    const KIND = { hosp: [1, 0.7, 0.5], hospw: [0.8, 0.6, 0.5], hospt: [1, 1, 0.6], steel: [1.2, 0.5, 0.3], bare: [0.5, 1, 0.8], office: [0.4, 0.3, 0.3], school: [0.22, 0.7, 0.8], schoolg: [0.25, 0.8, 0.8], schoolt: [0.5, 1.1, 0.7], house: [0.12, 0.9, 0.7], brickw: [0.1, 1, 0.5], plaster: [0.2, 1.1, 0.9], woodw: [0.12, 0.5, 0.3] }, K = { ...KIND, ...(o.grime || {}) }, amt = o.gore ?? 1;
    // 地上
    const flat = (Q, k, x, z, sx, sz, rot, y) => { const c = Math.cos(rot), s = Math.sin(rot), P = (a, b) => [x + a * c - b * s, y, z + a * s + b * c]; Q.add(P(-sx, sz), P(sx, sz), P(sx, -sz), P(-sx, -sz), 0, 1, 0, uv(k, r() < 0.5)); };
    for (let cz = 0; cz < w.H; cz++) for (let cx = 0; cx < w.W; cx++) { const i = w.i(cx, cz); if (w.t[i] !== FLOOR) continue; const z = w.zones[w.zn[i]], [gore, damp_] = K[z.wall] || [0.3, 0.6, 0.5], x = cx + 0.2 + r() * 0.6, zz = cz + 0.2 + r() * 0.6, v = r();
      if (z.out) { if (v < 0.03) flat(dry, DECAL.leak, x, zz, 0.6 + r() * 0.6, 0.6 + r() * 0.6, r() * 6.3, 0.004); continue; }
      if (v < 0.022 * gore * amt) flat(wet, DECAL.pool, x, zz, 0.45 + r() * 0.5, 0.45 + r() * 0.5, r() * 6.3, 0.0045);
      else if (v < 0.04 * gore * amt) { const free = (dx, dz) => { let n = 0; for (let k = 1; k <= 3; k++) { if (w.tile(cx + dx * k, cz + dz * k) !== FLOOR) break; n++; } return n; }, ex = free(1, 0), wx = free(-1, 0), sz = free(0, 1), nz = free(0, -1), best = Math.max(ex, wx, sz, nz); if (best >= 2) { const rot = best === ex ? 0 : best === wx ? Math.PI : best === sz ? Math.PI / 2 : -Math.PI / 2, L = 0.9 + best * 0.35; flat(wet, DECAL.drag, cx + 0.5 + Math.cos(rot) * (L - 0.5), cz + 0.5 + Math.sin(rot) * (L - 0.5), L, 0.5 + r() * 0.2, rot + (r() - 0.5) * 0.2, 0.005); } }
      else if (v < 0.04 * gore * amt + 0.03 * damp_) flat(dry, DECAL.leak, x, zz, 0.5 + r() * 0.7, 0.5 + r() * 0.7, r() * 6.3, 0.004);
      else if (v < 0.04 * gore * amt + 0.05 * damp_) flat(dry, DECAL.mould, x, zz, 0.4 + r() * 0.5, 0.4 + r() * 0.5, r() * 6.3, 0.004);
    }
    // 牆上
    const up = (Q, k, f, y, hw, hh, off) => { const [fx, fz, dx, dz] = f, tx = dz, tz = -dx, e = 0.006, cx = fx + dx * e + tx * off, cz = fz + dz * e + tz * off, y0 = Math.max(0.01, y - hh), y1 = Math.min(H - 0.01, y + hh), U = uv(k, false), vv = (yy, a, b) => a + (b - a) * ((yy - (y - hh)) / (2 * hh)); Q.add([cx - tx * hw, y0, cz - tz * hw], [cx + tx * hw, y0, cz + tz * hw], [cx + tx * hw, y1, cz + tz * hw], [cx - tx * hw, y1, cz - tz * hw], dx, 0, dz, [U[0], vv(y0, U[1], U[5]), U[2], vv(y0, U[1], U[5]), U[2], vv(y1, U[1], U[5]), U[0], vv(y1, U[1], U[5])]); };
    for (const f of this.faces || []) { const z = w.zones[w.zn[w.i(f[4], f[5])]]; if (z.out) continue; const [gore, damp_, wear] = K[z.wall] || [0.3, 0.6, 0.5], v = r();
      if (v < 0.03 * gore * amt) up(wet, DECAL.hand, f, 0.95 + r() * 0.2, 0.42, 0.42, (r() - 0.5) * 0.1); else if (v < 0.05 * gore * amt) up(wet, DECAL.splat, f, 0.75 + r() * 0.3, 0.5, 0.5, 0);
      else if (v < 0.05 * gore * amt + 0.1 * damp_) up(dry, DECAL.mould, f, r() < 0.7 ? 0.3 : H - 0.25, 0.5, 0.42, 0); else if (v < 0.05 * gore * amt + 0.16 * damp_) up(dry, DECAL.leak, f, 0.5 + r() * 0.6, 0.5, 0.55, 0);
      else if (v < 0.05 * gore * amt + 0.16 * damp_ + 0.025 * wear) up(dry, DECAL.scratch, f, 0.85 + r() * 0.25, 0.3, 0.4, 0); else if (z.soot && v > 0.9) up(dry, DECAL.soot, f, 0.8, 0.5, 0.7, 0);
    }
    const tex = decalAtlas(), base = { map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, metalness: 0 };
    for (const [Q, rough, n] of [[wet, 0.3, 'decal-wet'], [dry, 0.95, 'decal-dry']]) if (!Q.empty) { const m = new T.Mesh(this.keep(Q.geo()), this.keep(new T.MeshStandardMaterial({ ...base, roughness: rough }))); m.receiveShadow = true; m.name = n; m.renderOrder = 1; this.g.add(m); }
  }
  // 每一格更新：門的角度、燈的閃爍、把有限的幾盞真光源分給最亮的燈
  update(dt, focus) {
    this.t += dt; const t = this.t;
    for (const D of this.doors) { const a = D.d.open; if (a !== D.a) { D.a = a; D.piv.rotation.y = D.base + a * 1.75; } D.led.visible = !!D.d.locked; }
    const act = [];
    for (const L of this.lamps) {
      const l = L.l; let want = l.on ? l.power : 0; if (l.mov) L.g.position.set(l.x, 0, l.z); // mov：會被搬來搬去的燈（礦燈）
      if (want > 0 && l.flick) { const n = noise(t * (l.flick === 1 ? 7 : 13) + L.seed), h = hash(Math.floor(t * 16) + L.seed); if (l.flick === 1) want *= 0.9 + n * 0.1; else if (l.flick === 2) want *= n > 0.55 && h > 0.4 ? 0.12 : 0.85 + n * 0.15; else if (l.flick === 3) want *= n > 0.35 && h > 0.55 ? 1 : 0.04; else if (l.flick === 4) want *= 0.72 + noise(t * 9 + L.seed) * 0.2 + noise(t * 23 + L.seed) * 0.08; }
      L.lv = l.flick >= 2 ? want : damp(L.lv, want, 10, dt); l.lv = L.lv; const k = L.lv; L.mat.color.copy(L.c).multiplyScalar(0.02 + k * (l.glow ?? 2.4)); L.pm.color.copy(L.c).multiplyScalar(k * (l.pool ?? 0.1)); L.pm.visible = k > 0.01;
      if (k > 0.02) act.push(L);
    }
    if (focus) act.sort((a, b) => (b.l.pri || 0) - (a.l.pri || 0) || Math.hypot(a.l.x - focus.x, a.l.z - focus.z) - Math.hypot(b.l.x - focus.x, b.l.z - focus.z));
    for (let i = 0; i < this.pool.length; i++) { const p = this.pool[i], L = act[i]; if (L) { p.position.set(L.l.x, Math.min(L.l.y, 2.0) - 0.15, L.l.z); p.color.copy(L.c); p.intensity = L.lv * L.l.power * (L.l.lum ?? 7); p.distance = L.l.range; } else p.intensity = 0; }
  }
  dispose() { this.stage.scene.remove(this.g); for (const x of this.own) x.dispose?.(); for (const m of Object.values(this.mats)) m.dispose(); this.g.traverse(o => { if (o.isMesh && o.name.startsWith('kit-')) o.geometry.dispose(); }); }
}
// 黑板上的粉筆痕、佈告欄上的紙
function chalk(g, W, H, r) { g.strokeStyle = 'rgba(220,225,210,.12)'; g.lineWidth = 2; for (let i = 0; i < 30; i++) { const x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 160, y + (r() - 0.5) * 30); g.stroke(); } g.fillStyle = 'rgba(220,225,210,.05)'; for (let i = 0; i < 6; i++) g.fillRect(r() * W, r() * H, 80 + r() * 200, 30 + r() * 60); }
function notes(g, W, H, r) { for (let i = 0; i < 9; i++) { g.save(); g.translate(40 + r() * (W - 120), 30 + r() * (H - 100)); g.rotate((r() - 0.5) * 0.3); g.fillStyle = ['#d8d2bd', '#cfc8a8', '#c9cfc0', '#d9c9c0'][(r() * 4) | 0]; g.fillRect(0, 0, 60 + r() * 50, 70 + r() * 40); g.fillStyle = 'rgba(40,30,20,.5)'; for (let k = 0; k < 5; k++) g.fillRect(8, 12 + k * 12, 30 + r() * 40, 3); g.restore(); } }
