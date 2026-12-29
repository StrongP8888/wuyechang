// 三款遊戲共用的「人在黑暗裡走動」模擬：移動與碰撞、腳步聲、體力、憋氣、躲藏、互動、撿東西、丟東西、倒地與救人、手電筒照不照得到。
// 只算規則，不碰畫面（Node 測試也能跑）。每一款的怪物與任務寫在 games/ 裡，透過 sim.on.* 掛進來。
import { clamp, damp, angDamp, wrapAng } from './util.js';

export const R_BODY = 0.3;
export const DEF = {
  walk: 2.3, sneak: 1.15, run: 4.0, sneakAt: 0.62, // 搖桿推不到 62% 就是躡腳
  stepWalk: 3.2, stepSneak: 0, stepRun: 8.5, // 腳步聲傳多遠（公尺）；0＝沒聲音
  canRun: true, canSneak: true, canHold: true, // B：移動時跑、站著不動時憋氣
  stamina: 4.5, rest: 7, reach: 1.1, lightRange: 9.5, lightHalf: 0.46, glow: 2.0, holdSecs: 7, breathR: 2.2, breathNear: 3.2,
};

export class Sim {
  // env：{ rng, sfx(名字, 選項), fx(玩家, 種類, 字) }；world：格子地圖
  constructor(env, world, cfg = {}) {
    this.env = env; this.w = world; this.cfg = { ...DEF, ...cfg }; this.on = {}; this.ids = 1;
    this.st = { t: 0, ps: [], items: [], rings: [], shots: [], evs: [], haz: [] };
  }
  ev(k, o = {}) { o.k = k; this.st.evs.push(o); } // 事件的名字放在 k；其他欄位不要叫 k
  add(info, x, z, face = 0) {
    const p = { i: this.st.ps.length, pid: info.pid, name: info.name, col: info.col ?? this.st.ps.length, bot: !!info.bot, an: info.an || (info.an = { x: 0, y: 0, a: false, b: false }), x, z, vx: 0, vz: 0, face, sp: 0, mode: 'idle', state: 'ok', light: true, lightK: 1, bat: 1, sta: 1, tired: 0, breath: 1, hold: false, gasp: 0, brT: 0, hideIn: -1, carry: null, inv: {}, act: null, tgt: null, tgtT: 0, stepD: 0, lastNoise: -99, lastCell: -1, lock: 0, safe: 0, stat: {} };
    info.sp = p; this.st.ps.push(p); return p;
  }
  alive() { return this.st.ps.filter(p => p.state === 'ok' || p.state === 'hide'); }
  // ───────── 聲音 ─────────
  // 發出一個聲音：畫面上會盪出一圈波紋，怪物聽不聽得到由各款自己決定（on.noise）
  noise(x, z, r, kind = 'step', src = null) { if (!(r > 0)) return; const n = { id: this.ids++, x, z, r, kind, t: 0, by: src ? src.i : -1 }; this.st.rings.push(n); if (src) { src.lastNoise = this.st.t; src.loud = r; } this.on.noise?.(n, src); }
  // ───────── 手電筒 ─────────
  // (x, z) 有沒有被誰的手電筒照到。回傳那個玩家，沒有就 null
  litBy(x, z, skip = null, coneOnly = false) {
    const c = this.cfg; for (const p of this.st.ps) { if (p === skip || p.npc || p.state !== 'ok' || !p.light || p.lightK < 0.3) continue; const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > c.lightRange) continue; if (d < c.glow && !coneOnly) { if (this.w.los(p.x, p.z, x, z)) return p; continue; } if (Math.abs(wrapAng(Math.atan2(dx, dz) - p.face)) > c.lightHalf) continue; if (this.w.los(p.x, p.z, x, z)) return p; } return null;
  }
  // ───────── 互動 ─────────
  // 找出玩家面前可以互動的東西。回傳 { k, label, hold（要按住幾秒）, th／it／o, fn }
  probe(p) {
    const c = this.cfg, w = this.w; let best = null, bs = 1e9; const tryIt = (t, d) => { if (t && d < bs) { bs = d; best = t; } };
    if (!p.npc) for (const o of this.st.ps) if (o !== p && o.state === 'down' && !o.dead) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < c.reach + 0.2) tryIt(this.on.revive?.(p, o) ?? { k: 'revive', label: '救', hold: 3, o }, d - 0.6); }
    for (const it of this.st.items) { if (it.held >= 0 || it.gone || it.auto) continue; /* auto：走過去就會撿的東西，不用按 */ const d = Math.hypot(it.x - p.x, it.z - p.z); if (d < c.reach) tryIt(this.on.item?.(p, it) ?? { k: 'item', label: '撿', it }, d - 0.3); }
    const fx = Math.sin(p.face), fz = Math.cos(p.face);
    for (const th of w.things) {
      let nx, nz; if (th.wall) { const L = th.len; if (th.r === 0 || th.r === 2) { nx = clamp(p.x, th.cx + 0.15, th.cx + L - 0.15); nz = th.z; } else { nx = th.x; nz = clamp(p.z, th.cz + 0.15, th.cz + L - 0.15); } } else { nx = clamp(p.x, th.cx, th.cx + th.w); nz = clamp(p.z, th.cz, th.cz + th.d); }
      const dx = nx - p.x, dz = nz - p.z, d = Math.hypot(dx, dz); if (d > c.reach - 0.25) continue; const facing = d < 0.05 ? 1 : (dx * fx + dz * fz) / d; if (facing < -0.2) continue;
      let t = this.on.thing?.(p, th); if (t === undefined) t = th.hide && th.in.length < th.hide ? { k: 'hide', label: '躲', th } : th.search && !th.used ? { k: 'search', label: '搜', hold: 1.5, th } : null; if (t) { t.th = th; tryIt(t, d - facing * 0.3); }
    }
    return best || this.on.free?.(p) || null;
  }
  press(p, b, down) {
    if (b === 'b') { this.on.b?.(p, down); return; } if (!down) { if (p.act) { this.ev('actStop', { p: p.i }); p.act = null; } return; }
    if (p.lock > 0 || p.state === 'gone' || p.state === 'frozen') return; if (p.state === 'hide') return this.unhide(p); if (p.state === 'down') return void this.on.downA?.(p);
    const t = (p.tgt = this.probe(p)); if (!t) return void this.on.none?.(p); if (t.hold) { p.act = { t, at: 0, dur: t.hold }; this.ev('actStart', { p: p.i, what: t.k }); } else this.fire(p, t);
  }
  fire(p, t) {
    if (t.k === 'revive') { this.revive(t.o, p); } else if (t.k === 'item') { if (t.it.gone) return; if (this.on.pick?.(p, t.it) !== false) { t.it.gone = true; this.ev('pick', { p: p.i, it: t.it.id, what: t.it.k, x: t.it.x, z: t.it.z }); } }
    else if (t.k === 'hide') this.hide(p, t.th); else if (t.k === 'search') { t.th.used = true; const loot = t.th.loot; t.th.loot = null; this.ev('search', { p: p.i, th: t.th.i, loot: loot || '' }); this.on.loot?.(p, t.th, loot); }
    t.fn?.(p, t); p.tgtT = 0;
  }
  hide(p, th) { const quiet = p.mode === 'sneak' || p.mode === 'idle'; p.state = 'hide'; p.hideIn = th.i; th.in.push(p.i); p.hx = p.x; p.hz = p.z; p.x = th.x; p.z = th.z; p.vx = p.vz = 0; p.act = null; this.ev('hide', { p: p.i, th: th.i, quiet }); this.noise(th.x, th.z, quiet ? 0 : 3.5, 'thud', p); this.on.hide?.(p, th, quiet); }
  unhide(p, forced = false) { const th = this.w.things[p.hideIn]; if (!th) return; th.in = th.in.filter(i => i !== p.i); p.state = 'ok'; p.hideIn = -1; [p.x, p.z] = this.w.free(p.hx ?? p.x, p.hz ?? p.z); this.ev('unhide', { p: p.i, th: th.i, forced }); if (!forced) this.noise(p.x, p.z, 2.2, 'thud', p); }
  down(p, why = '') { if (p.state === 'down' || p.state === 'gone') return; if (p.state === 'hide') this.unhide(p, true); p.state = 'down'; p.act = null; p.vx = p.vz = 0; p.carry = null; p.stat.downs = (p.stat.downs || 0) + 1; this.ev('down', { p: p.i, why }); this.on.down?.(p, why); }
  revive(p, by = null) { if (p.state !== 'down') return; p.state = 'ok'; p.safe = 3; p.breath = 1; p.sta = 0.6; this.ev('revive', { p: p.i, by: by ? by.i : -1 }); if (by) by.stat.saves = (by.stat.saves || 0) + 1; this.on.revived?.(p, by); }
  item(k, x, z, o = {}) { const it = { id: this.ids++, k, x, z, held: -1, gone: false, ...o }; this.st.items.push(it); return it; }
  // 往面對的方向丟出去，落地會很大聲。回傳落點
  toss(p, k = 'bottle', range = 6.5, r = 11) {
    const w = this.w, dx = Math.sin(p.face), dz = Math.cos(p.face); let d = 0.4; while (d < range) { const nx = p.x + dx * (d + 0.3), nz = p.z + dz * (d + 0.3); if (w.opaque(Math.floor(nx), Math.floor(nz)) || w.tile(Math.floor(nx), Math.floor(nz)) === 0) break; d += 0.25; }
    const s = { id: this.ids++, k, x0: p.x, z0: p.z, x1: p.x + dx * d, z1: p.z + dz * d, t: 0, dur: 0.35 + d * 0.07, r, by: p.i }; this.st.shots.push(s); this.ev('toss', { p: p.i, what: k }); return s;
  }
  // ───────── 每一格 ─────────
  step(dt) {
    const st = this.st, w = this.w; st.t += dt;
    for (const p of st.ps) this.stepPlayer(p, dt);
    // 人跟人不要疊在一起
    for (let a = 0; a < st.ps.length; a++) for (let b = a + 1; b < st.ps.length; b++) { const p = st.ps[a], q = st.ps[b]; if (p.state !== 'ok' || q.state !== 'ok' || p.npc || q.npc) continue; const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d < 0.5 && d > 1e-4) { const k = ((0.5 - d) / d) * 0.5; [p.x, p.z] = w.slide(p.x - dx * k, p.z - dz * k, R_BODY); [q.x, q.z] = w.slide(q.x + dx * k, q.z + dz * k, R_BODY); } }
    for (const s of st.shots) { s.t += dt; if (s.t >= s.dur && !s.done) { s.done = true; this.ev('smash', { what: s.k, x: s.x1, z: s.z1 }); this.noise(s.x1, s.z1, s.r, 'glass', null); st.haz.push({ id: this.ids++, k: 'glass', x: s.x1, z: s.z1, r: 0.7 }); this.on.smash?.(s); } } st.shots = st.shots.filter(s => !s.done);
    for (const n of st.rings) n.t += dt; if (st.rings.length && st.rings[0].t > 1.6) st.rings = st.rings.filter(n => n.t <= 1.6);
  }
  stepPlayer(p, dt) {
    const c = this.cfg, w = this.w, st = this.st, an = p.an; p.lock = Math.max(0, p.lock - dt); p.safe = Math.max(0, p.safe - dt); p.gasp = Math.max(0, p.gasp - dt); p.tired = Math.max(0, p.tired - dt);
    let ix = an.x || 0, iy = an.y || 0, m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; m = 1; } const can = p.state === 'ok' && p.lock <= 0; if (!can) m = 0;
    // 按住的動作：搜、救、修…要站著不動按到好
    if (p.act) { const a = p.act, t = a.t, ok = an.a && m < 0.35 && can && (t.o ? t.o.state === 'down' && Math.hypot(t.o.x - p.x, t.o.z - p.z) < c.reach + 0.5 : true) && (t.it ? !t.it.gone && t.it.held < 0 : true) && (t.ok ? t.ok(p) : true); if (!ok) { p.act = null; this.ev('actStop', { p: p.i }); } else { a.at += dt; m = 0; t.tick?.(p, dt, a); if (a.at >= a.dur) { p.act = null; this.ev('actDone', { p: p.i, what: t.k }); this.fire(p, t); } } }
    // 步態
    let mode = 'idle', sp = 0; const wantRun = c.canRun && !p.noRun && an.b && m > 0.3 && p.tired <= 0 && p.sta > 0.02 && !(p.carry && p.carry.heavy);
    if (m > 0.12) { if (wantRun) { mode = 'run'; sp = c.run; } else if (c.canSneak && m < c.sneakAt) { mode = 'sneak'; sp = c.sneak * clamp(m / c.sneakAt, 0.55, 1); } else { mode = 'walk'; sp = c.walk; } if (p.carry && p.carry.heavy) sp *= 0.85; sp *= p.slow ?? 1; }
    if (mode === 'run') { p.sta -= dt / c.stamina; if (p.sta <= 0) { p.sta = 0; p.tired = 2.6; this.ev('tired', { p: p.i }); } } else p.sta = Math.min(1, p.sta + dt / c.rest);
    if (p.tired > 0 && can) { p.brT -= dt; if (p.brT <= 0) { p.brT = 0.85; this.ev('pant', { p: p.i }); this.noise(p.x, p.z, 4, 'breath', p); } }
    const tx = m > 0.12 ? (ix / m) * sp : 0, tz = m > 0.12 ? (-iy / m) * sp : 0; p.vx = damp(p.vx, tx, 14, dt); p.vz = damp(p.vz, tz, 14, dt);
    if (can) { const ox = p.x, oz = p.z; [p.x, p.z] = w.slide(p.x + p.vx * dt, p.z + p.vz * dt, R_BODY); const moved = Math.hypot(p.x - ox, p.z - oz); p.sp = moved / Math.max(dt, 1e-4); if (m > 0.12) p.face = angDamp(p.face, Math.atan2(ix, -iy), 12, dt); this.steps(p, moved, mode); } else { p.sp = 0; p.vx = p.vz = 0; }
    p.mode = p.state === 'down' ? 'down' : p.act ? 'act' : mode;
    // 憋氣：站著不動按住 B，或躲著的時候按住 B
    const holding = c.canHold && an.b && p.gasp <= 0 && (p.state === 'hide' || (p.state === 'ok' && m < 0.12));
    if (holding) { p.hold = true; p.breath -= dt / c.holdSecs; if (p.breath <= 0) { p.breath = 0; p.hold = false; p.gasp = 2.2; this.ev('gasp', { p: p.i }); this.noise(p.x, p.z, 5.5, 'breath', p); } } else { p.hold = false; p.breath = Math.min(1, p.breath + dt / (c.holdSecs * 0.55)); }
    // 怪物貼得很近時，沒憋氣的呼吸聲會被聽到
    if (c.canHold && !p.hold && (p.state === 'ok' || p.state === 'hide') && (this.on.near?.(p) ?? 99) < c.breathNear) { p.brT -= dt; if (p.brT <= 0) { p.brT = 1.15; this.ev('breath', { p: p.i }); this.noise(p.x, p.z, c.breathR, 'breath', p); } }
    p.tgtT -= dt; if (p.tgtT <= 0 && !p.act) { p.tgtT = 0.12; p.tgt = p.state === 'ok' ? this.probe(p) : null; }
  }
  steps(p, moved, mode) {
    const c = this.cfg, w = this.w, st = this.st; if (moved <= 0) return; p.stepD += moved; const stride = mode === 'run' ? 1.15 : mode === 'sneak' ? 0.55 : 0.78;
    if (p.stepD >= stride) { p.stepD = 0; const r = mode === 'run' ? c.stepRun : mode === 'sneak' ? c.stepSneak : c.stepWalk; this.ev('step', { p: p.i, mode, x: p.x, z: p.z }); this.noise(p.x, p.z, r * (p.quiet ?? 1), 'step', p); }
    // 地上的東西：碎玻璃、積水、輪椅點滴架…走太快就會出聲
    const cx = Math.floor(p.x), cz = Math.floor(p.z), cell = w.i(cx, cz); if (cell === p.lastCell) return; p.lastCell = cell;
    for (const th of w.things) { if (th.solid || th.wall || th.cx !== cx || th.cz !== cz) continue; const K = THING_NOISE[th.k]; if (!K) continue; const r = mode === 'sneak' ? K[1] : mode === 'run' ? K[0] * 1.25 : K[0]; if (r > 0 && st.t - (th.lastT ?? -9) > 1.2) { th.lastT = st.t; this.ev(K[2], { p: p.i, th: th.i, x: th.x, z: th.z }); this.noise(th.x, th.z, r, K[2], p); } }
    for (const h of st.haz) { if (Math.hypot(h.x - p.x, h.z - p.z) > h.r) continue; const r = mode === 'sneak' ? 0 : 7; if (r > 0 && st.t - (h.lastT ?? -9) > 1.2) { h.lastT = st.t; this.ev('crunch', { p: p.i, x: h.x, z: h.z }); this.noise(h.x, h.z, r, 'crunch', p); } }
  }
  // ───────── 電腦玩家：走到目標、該按的按一按 ─────────
  // goal：{ x, z, mode: sneak｜walk｜run, use: 到了要不要按 A, hold: 到了要不要按住 B, stop: 多近算到 }
  bot(p, dt, goal) {
    const an = p.an, b = (p.bt ||= { path: null, k: 0, t: 0, gx: -1, gz: -1, aT: 0 }); an.x = an.y = 0; an.b = false; b.aT -= dt; if (p.act) { an.a = true; return; } an.a = false; if (!goal || p.state === 'down' || p.state === 'gone' || p.state === 'frozen') return;
    if (p.state === 'hide') { if (goal.hide) { an.b = !!goal.hold; return; } if (b.aT <= 0) { b.aT = 0.4; this.press(p, 'a', true); } return; }
    const near = goal.stop ?? 0.45; b.t -= dt;
    if (!b.path || b.t <= 0 || Math.hypot(b.gx - goal.x, b.gz - goal.z) > 0.8) { b.path = this.w.path(p.x, p.z, goal.x, goal.z); b.k = 0; b.t = 0.6; b.gx = goal.x; b.gz = goal.z; const e = b.path?.[b.path.length - 1]; b.ex = e ? e[0] : goal.x; b.ez = e ? e[1] : goal.z; }
    const d = Math.hypot(b.ex - p.x, b.ez - p.z), match = goal.use && p.tgt && (!goal.want || goal.want(p.tgt));
    if (match) { if (b.aT <= 0) { b.aT = 0.5; an.a = true; this.press(p, 'a', true); } an.b = !!goal.hold; return; } // 面前就是要用的東西：按 A
    if (d < near) { if (goal.face != null) p.face = angDamp(p.face, goal.face, 10, dt); if (goal.use && goal.at) { const dx = goal.at[0] - p.x, dz = goal.at[1] - p.z, l = Math.hypot(dx, dz) || 1; an.x = (dx / l) * 0.5; an.y = (-dz / l) * 0.5; } else an.b = !!goal.hold; return; } // 到了但還沒對準：往它身上靠
    if (!b.path) return; while (b.k < b.path.length - 1 && Math.hypot(b.path[b.k][0] - p.x, b.path[b.k][1] - p.z) < 0.3) b.k++; const [tx, tz] = b.path[Math.min(b.k, b.path.length - 1)], dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz) || 1, mag = goal.mode === 'sneak' ? 0.5 : 1;
    an.x = (dx / l) * mag; an.y = (-dz / l) * mag; an.b = goal.mode === 'run';
  }
}
// 會自己走路的東西（怪物、鬼）：給它目標，它沿著路走過去
export class Walker {
  constructor(w, x, z, r = 0.32) { this.w = w; this.x = x; this.z = z; this.r = r; this.face = 0; this.sp = 0; this.tx = x; this.tz = z; this.path = null; this.pk = 0; this.pt = 0; this.stuck = 0; }
  aim(x, z) { if (Math.hypot(x - this.tx, z - this.tz) > 0.4) this.path = null; this.tx = x; this.tz = z; }
  // 往目標走一步。回傳到了沒（走不到也算到了）
  go(dt, speed) {
    const w = this.w; this.pt -= dt; if (!this.path || this.pt <= 0) { this.path = w.path(this.x, this.z, this.tx, this.tz, this.r); this.pk = 0; this.pt = 0.6; if (!this.path) { this.sp = 0; return true; } }
    const P = this.path; while (this.pk < P.length - 1 && Math.hypot(P[this.pk][0] - this.x, P[this.pk][1] - this.z) < 0.3) this.pk++; const [px, pz] = P[this.pk], dx = px - this.x, dz = pz - this.z, d = Math.hypot(dx, dz); if (this.pk >= P.length - 1 && d < 0.35) { this.sp = damp(this.sp, 0, 10, dt); return true; }
    this.sp = damp(this.sp, speed, 6, dt); const ox = this.x, oz = this.z; [this.x, this.z] = w.slide(this.x + (dx / d) * this.sp * dt, this.z + (dz / d) * this.sp * dt, this.r); this.face = angDamp(this.face, Math.atan2(dx, dz), 8, dt); if (Math.hypot(this.x - ox, this.z - oz) < this.sp * dt * 0.2) { this.stuck += dt; if (this.stuck > 1) { this.path = null; this.stuck = 0; } } else this.stuck = 0; return false;
  }
}
// 地上雜物的聲音：[正常走的音量, 躡腳的音量, 事件名稱]
const THING_NOISE = { glass: [7, 0, 'crunch'], puddle: [4.5, 0, 'splash'], wheelchair: [6, 0, 'rattle'], ivstand: [5.5, 0, 'rattle'], bucket: [6.5, 0, 'rattle'], stool: [5, 0, 'rattle'], ballcart: [6, 0, 'rattle'], bag: [5, 0, 'rattle'], can: [7, 0, 'rattle'], rubble: [6, 0, 'crunch'], hanger: [6, 0, 'rattle'] };
