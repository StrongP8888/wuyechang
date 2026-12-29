// 《末班車》：合作射擊求生。捷運末班車停在站裡，車上的乘客都不對勁了。
// 每個人一把手槍：按住 A 開槍（槍口會自己對準最近的），站著按 B 換彈匣。打得死，但槍聲會把遠處的也引過來，子彈也不夠全部打完。
// 規則全在 make()（不碰畫面，Node 也能跑）；view() 只畫這一款特有的東西（感染者、槍口的火光、鐵捲門）。
import * as T from '../vendor/three-kit.js';
import { Sim, Walker } from '../core/sim.js';
import { metro } from '../maps/metro.js';
import { clamp, damp, angDamp, wrapAng, pick } from '../core/util.js';
import { talk, doors, sees, dist, nearest, useThing, hurt, push, r2 } from './kit.js';
import { Shambler } from '../core/actors2.js';
import { Kit, addProp, freeKit } from '../core/props.js';

const GUN = { mag: 8, rate: 0.3, range: 9.5, reload: 1.5, cone: 0.62, noise: 15, max: 48 }, NEEDS = [38, 38, 46, 52, 58, 62, 66]; // NEEDS：鐵捲門的開關總共要按住幾秒（照人數）
// 感染者的種類：速度、血量、咬一口多痛、用哪個身體、多高
const KIND = { walk: { sp: 1.9, hp: 2, dmg: 1, char: 'z0', tall: 1 }, run: { sp: 3.5, hp: 1, dmg: 1, char: 'z1', tall: 1 }, brute: { sp: 2.5, hp: 9, dmg: 2, char: 'z2', tall: 1.16 }, scream: { sp: 2.0, hp: 1, dmg: 1, char: 'z1', tall: 1.05 } };
const CH = ['末班車', '月台', '死守'];

function make(env) {
  const ch = env.chapter | 0, w = metro(), sim = new Sim(env, w, { canHold: false, stepWalk: 3.2, stepRun: 7 }), st = sim.st, rng = env.rng, n = env.ps.length, { say, toast, fxTo } = talk(sim), TH = id => w.byId[id];
  const sp0 = w.spots[['spawn', 'spawnP', 'spawnE'][ch]]; env.ps.forEach((info, i) => Object.assign(sim.add(info, sp0[i % 6].x, sp0[i % 6].z, ch === 0 ? Math.PI / 2 : ch === 1 ? Math.PI : 0), { hp: 3, mag: GUN.mag, ammo: 24, gear: 'pistol', fireT: 0, rl: 0, autoRl: 0, firing: false, aimA: 0 }));
  const g = (st.g = { ch, need: NEEDS[Math.min(6, n)], kills: 0, spawnT: 7, released: false, power: ch !== 1, key: false, sw: 0, open: false, escaped: 0, board: 0, intro: 1.2, waveN: 0, doneT: 0 }); st.mobs = []; st.threat = 0; st.chase = false; st.over = null; st.film = 'metro'; let mid = 1;
  const NEED = g.need, lamps = (grp, on) => { for (const l of w.lamps) if (grp.includes(l.group)) l.on = on; }, live = () => st.mobs.filter(m => m.state !== 'dead'), danger = (o, r) => st.mobs.some(m => m.state !== 'dead' && Math.hypot(m.x - o.x, m.z - o.z) < r);
  const jams = () => w.doors.filter(d => d.gang && d.locked), upP = () => st.ps.filter(p => p.state === 'ok');

  // ── 感染者 ──
  function spawn(kind, x, z, o = {}) { const K = KIND[kind], m = Object.assign(new Walker(w, x, z, 0.3), { id: mid++, kind, char: K.char, tall: K.tall, hp: K.hp + (kind === 'brute' ? n * 2 : 0), state: 'idle', t: 0, tgt: -1, lost: 0, think: rng() * 0.3, goal: null, dead: 0, mob: true, yell: kind === 'scream', wait: 1, ...o }); m.face = rng() * 6.28; st.mobs.push(m); return m; }
  function spawnFar(kind) { // 從玩家看不到、夠遠的地方冒出來，朝某個人的位置走
    const al = st.ps.filter(p => p.state === 'ok' || p.state === 'down'), c = w.spots.zin.filter(s => al.every(p => Math.hypot(p.x - s.x, p.z - s.z) > 10 && !w.los(p.x, p.z, s.x, s.z))); if (!c.length || !al.length) return null;
    const s = pick(rng, c), t = pick(rng, al), m = spawn(kind, s.x + rng() - 0.5, s.z + rng() - 0.5, { state: 'chase' }); [m.x, m.z] = w.free(m.x, m.z); m.goal = { x: t.x, z: t.z }; return m;
  }
  function horde(k, mix = 0.35, brute = 0) { const room = 9 + Math.round(n * 1.5) - live().length; k = Math.min(Math.round(k), Math.max(brute, room)); for (let i = 0; i < k; i++) spawnFar(i < brute ? 'brute' : rng() < mix ? 'run' : rng() < 0.1 ? 'scream' : 'walk'); g.waveN++; sim.ev('wave', { n: g.waveN }); }
  function notice(m) { let best = null, bd = 1e9; for (const p of st.ps) { if (p.state !== 'ok') continue; const d = dist(m, p); if (d > 11) continue; if ((d < 2.2 || (d < (p.light ? 9.5 : 5) && sees(w, m, p, 11, m.state === 'idle' ? 1.3 : 3.2))) && d < bd) { bd = d; best = p; } } return best; }
  function bite(m, p) { const K = KIND[m.kind]; if (!hurt(sim, p, K.dmg, 'bite')) return; const a = Math.atan2(p.x - m.x, p.z - m.z); if (m.kind === 'brute') { push(w, p, a, 0.9); p.lock = 0.3; } sim.ev('bite', { p: p.i, x: p.x, z: p.z, mx: m.x, mz: m.z, down: p.state === 'down' }); if (p.state === 'down') { p.firing = false; toast(`${p.name} 倒下了`, 'bad'); m.tgt = -1; } }
  function stepMob(m, dt) {
    m.t += dt; const K = KIND[m.kind]; if (m.state === 'dead') { m.dead += dt; m.sp = 0; return; }
    if (m.state === 'stag') { m.sp = damp(m.sp, 0, 12, dt); if (m.t > m.stagT) { m.state = 'chase'; m.t = 0; } return; }
    if (m.state === 'yell') { m.sp = 0; if (m.t > 1.5) { m.state = 'chase'; m.t = 0; } return; }
    m.think -= dt; if (m.think <= 0) {
      m.think = 0.25 + rng() * 0.1; const p = notice(m);
      if (p) { if (m.tgt < 0) { sim.ev('zgroan', { x: m.x, z: m.z }); if (m.yell) { m.yell = false; m.state = 'yell'; m.t = 0; m.tgt = p.i; m.face = Math.atan2(p.x - m.x, p.z - m.z); sim.ev('zscream', { x: m.x, z: m.z }); if (st.t - (g.yellT ?? -99) > 18) { g.yellT = st.t; horde(2 + n / 3, 0.5); } return; } } m.tgt = p.i; m.lost = 0; if (m.state === 'idle' || m.state === 'wander') { m.state = 'chase'; m.t = 0; } }
      else if (m.tgt >= 0 && (m.lost += 0.3) > 5) m.tgt = -1;
    }
    let tp = m.tgt >= 0 ? st.ps[m.tgt] : null; if (tp && tp.state !== 'ok') { m.tgt = -1; tp = null; }
    if (m.state === 'attack') { m.sp = damp(m.sp, 0, 10, dt); if (tp) m.face = angDamp(m.face, Math.atan2(tp.x - m.x, tp.z - m.z), 10, dt); if (!m.hitDone && m.t > 0.42) { m.hitDone = true; if (tp && dist(m, tp) < 1.3 && w.los(m.x, m.z, tp.x, tp.z)) bite(m, tp); } if (m.t > 0.95) { m.state = 'chase'; m.t = 0; } return; }
    if (m.state === 'chase') {
      if (tp) { const d = dist(m, tp); if (d < 1.0 && w.los(m.x, m.z, tp.x, tp.z)) { m.state = 'attack'; m.t = 0; m.hitDone = false; sim.ev('zatk', { x: m.x, z: m.z }); return; } m.aim(tp.x, tp.z); m.go(dt, K.sp * (m.kind === 'walk' && d < 4 ? 1.3 : 1)); }
      else if (m.goal) { m.aim(m.goal.x, m.goal.z); if (m.go(dt, K.sp * 0.85)) m.goal = null; } else { m.state = 'wander'; m.t = 0; m.wait = 1 + rng() * 2; }
      return;
    }
    if (m.state === 'wander') { if (m.wait > 0) { m.wait -= dt; m.sp = damp(m.sp, 0, 8, dt); if (m.wait <= 0) { const s = pick(rng, w.spots.patrol); m.aim(s.x, s.z); } } else if (m.go(dt, 0.9)) m.wait = 2 + rng() * 4; } else m.sp = 0;
  }
  sim.on.noise = (nz, src) => { // 聲音：聽得到的都會往那邊去
    if (nz.r < 4) return; const dS = w.sound(nz.x, nz.z, nz.r + 0.5); for (const m of st.mobs) { if (m.state === 'dead' || m.state === 'attack' || m.state === 'stag' || m.state === 'yell' || (m.tgt >= 0 && m.lost < 1)) continue; if (dS(m.x, m.z) <= nz.r) { m.goal = { x: nz.x, z: nz.z }; if (m.state === 'idle' || m.state === 'wander') { m.state = 'chase'; m.t = 0; } } }
  };

  // ── 槍 ──
  function target(p) { let best = null, bs = 1e9; const a0 = p.firing ? p.aimA : p.face; for (const m of st.mobs) { if (m.state === 'dead') continue; const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz); if (d > GUN.range) continue; const off = Math.abs(wrapAng(Math.atan2(dx, dz) - a0)); if (off > (d < 2.6 ? 1.6 : GUN.cone) || !w.los(p.x, p.z, m.x, m.z)) continue; const sc = d + off * 3; if (sc < bs) { bs = sc; best = m; } } return best; }
  function damage(m, k, by) {
    m.hp -= k; if (m.hp <= 0) { m.state = 'dead'; m.t = 0; m.dead = 0; m.sp = 0; g.kills++; if (by) by.stat.kills = (by.stat.kills || 0) + 1; sim.ev('zdie', { x: m.x, z: m.z }); return; }
    if (m.kind !== 'brute' || rng() < 0.25) { m.state = 'stag'; m.t = 0; m.stagT = m.kind === 'brute' ? 0.25 : 0.42; } if (by) { m.tgt = by.i; m.lost = 0; } sim.ev('zhit', { x: m.x, z: m.z });
  }
  function reload(p) { if (p.rl > 0 || p.mag >= GUN.mag || p.ammo <= 0 || p.state !== 'ok') return; p.rl = GUN.reload; sim.ev('reload', { p: p.i, x: p.x, z: p.z }); }
  function shove(p) { if (p.fireT > 0) return; p.fireT = 0.7; if (p.sta < 0.28) { fxTo(p, 'note', '沒力氣推了'); return; } p.sta -= 0.28; let any = false; for (const m of st.mobs) { if (m.state === 'dead') continue; const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz) || 1; if (d < 1.5 && Math.abs(wrapAng(Math.atan2(dx, dz) - p.face)) < 1.2) { any = true; push(w, m, Math.atan2(dx, dz), 0.9); m.path = null; if (m.kind !== 'brute') { m.state = 'stag'; m.t = 0; m.stagT = 0.9; } } } sim.ev('shove', { p: p.i, x: p.x, z: p.z, hit: any }); }
  function shoot(p) {
    if (p.rl > 0 || p.fireT > 0) return; if (p.mag <= 0) { if (p.ammo > 0) reload(p); else shove(p); return; }
    p.mag--; p.fireT = GUN.rate; p.stat.shots = (p.stat.shots || 0) + 1; const m = target(p); let hit = false, tx = p.x + Math.sin(p.aimA) * 8, tz = p.z + Math.cos(p.aimA) * 8;
    if (m) { p.aimA = Math.atan2(m.x - p.x, m.z - p.z); hit = rng() < clamp(1.05 - dist(p, m) * 0.05, 0.55, 0.97); tx = m.x; tz = m.z; if (hit) { p.stat.hit = (p.stat.hit || 0) + 1; damage(m, rng() < 0.18 ? 2 : 1, p); } }
    sim.ev('shot', { p: p.i, x: p.x, z: p.z, tx, tz, hit }); sim.noise(p.x, p.z, GUN.noise, 'shot', p); if (p.mag <= 0 && p.ammo > 0) p.autoRl = 0.25;
  }

  // ── 互動 ──
  const jamNear = p => w.doors.find(d => d.gang && d.locked && Math.hypot(d.x - p.x, d.z - p.z) < 1.45 && Math.abs(wrapAng(Math.atan2(d.x - p.x, d.z - p.z) - p.face)) < 1.3);
  sim.on.thing = (p, th) => {
    if (th.id === 'cabDesk') return ch === 0 && !g.released ? { k: 'release', label: '拉', hold: 3, fn: release } : null;
    if (th.id === 'breaker') return ch === 1 && !g.power ? { k: 'fix', label: '扳', hold: 4, fn: powerOn } : null;
    if (th.id === 'keyDesk') return ch !== 1 || g.key ? null : g.power ? { k: 'search', label: '搜', hold: 2.2, fn: takeKey } : { k: 'no', label: '', hint: '太暗了什麼都找不到：先去機房把電打開' };
    if (th.id === 'shutterSw') return ch === 1 ? (g.key ? { k: 'key', label: '插', hold: 2, fn: () => { g.sw = 0.001; g.doneT = 1.4; sim.ev('sfx', { n: 'rumble', x: th.x, z: th.z }); say('鐵捲門動了。很慢。'); } } : { k: 'no', label: '', hint: '鐵捲門鎖著。鑰匙在站務室' }) : ch === 2 && !g.open ? { k: 'hold', label: '按住', hold: 9999, ok: () => !g.open, tick: (q, dt) => { g.sw = Math.min(NEED, g.sw + dt); q.stat.held = (q.stat.held || 0) + dt; } } : null;
    if (th.hide) return null; return th.search && !th.used && !danger(p, 4.5) ? undefined : null;
  };
  sim.on.loot = (p, th, loot) => { if (loot === 'ammo') { p.ammo = Math.min(GUN.max, p.ammo + 12); sim.ev('pick', { p: p.i, what: 'ammo', x: th.x, z: th.z }); fxTo(p, 'good', '子彈 +12'); } else if (loot === 'medkit') { if (p.hp < 3) { p.hp = 3; sim.ev('pick', { p: p.i, what: 'medkit', x: th.x, z: th.z }); fxTo(p, 'good', '包紮好了'); } else sim.item('medkit', p.x, p.z, { auto: true }); } else sim.ev('sfx', { n: 'empty', x: th.x, z: th.z, v: 0.5 }); };
  sim.on.revive = (p, o) => ({ k: 'revive', label: '救', hold: 2.6, o }); sim.on.revived = p => { p.hp = 2; };
  sim.on.free = p => { const d = jamNear(p); if (d) return { k: 'pry', label: '撬', hold: 2.4, ok: () => d.locked, tick: (q, dt, a) => { a.nt = (a.nt || 0) - dt; if (a.nt <= 0) { a.nt = 0.7; sim.ev('sfx', { n: 'clank', x: d.x, z: d.z }); sim.noise(d.x, d.z, 9, 'door', q); } }, fn: () => { d.locked = false; sim.ev('pry', { x: d.x, z: d.z }); sim.noise(d.x, d.z, 12, 'door', p); sim.ev('obj'); } }; return { k: 'fire', label: p.mag > 0 ? '開槍' : p.ammo > 0 ? '換彈' : '推', fn: () => { p.firing = true; p.aimA = p.face; shoot(p); } }; };
  sim.on.b = (p, down) => { if (down && Math.hypot(p.an.x, p.an.y) < 0.3) reload(p); };

  function release(p) { g.released = true; for (const d of w.doors) if (d.train) d.locked = false; lamps(['plat'], true); sim.ev('release', { x: 60, z: 2 }); sim.noise(60, 2, 26, 'alarm', null); for (let i = 0; i < 3 + n; i++) { const s = w.spots.patrol[i % 4]; spawn(i % 3 === 2 ? 'run' : 'walk', s.x + rng(), s.z + rng() - 0.5, { state: 'chase', goal: { x: 50, z: 6.5 } }); } say('車門開了。月台上也有。所有人下車。'); sim.ev('obj'); p.stat.obj = 1; }
  function powerOn(p) { g.power = true; lamps(['plat', 'conc', 'shop', 'wc', 'mech', 'exit'], true); sim.ev('power', { x: 19, z: 18.5 }); sim.noise(15, 13, 30, 'alarm', null); horde(3 + n * 0.75, 0.4); say('電來了。整個站都聽到了。'); sim.ev('obj'); p.stat.obj = 1; }
  function takeKey(p) { g.key = true; sim.ev('pick', { p: p.i, what: 'key', x: p.x, z: p.z }); toast('拿到鐵捲門的鑰匙：一號出口', 'good'); horde(2 + n * 0.75, 0.5); sim.ev('obj'); p.stat.obj = 1; }

  // ── 開場佈置 ──
  const loot = () => { for (const th of w.things) if (th.search && !th.id) { const r = rng(); th.loot = r < 0.5 ? 'ammo' : r < 0.7 ? 'medkit' : null; } };
  if (ch === 0) {
    for (const d of w.doors) if (d.gang) d.locked = true; lamps(['plat', 'conc', 'shop', 'wc', 'mech'], false);
    const cars = [[['walk', 12.5]], [['walk', 19], ['walk', 23], ['walk', 26.5], ...(n > 2 ? [['walk', 21], ['run', 27.5]] : [])], [['walk', 33], ['run', 37.5], ['walk', 40], ['walk', 35.5], ...(n > 2 ? [['walk', 39], ['run', 41.5]] : [])], [['walk', 46.5], ['scream', 51], ['run', 54], ['walk', 49], ['walk', 52.5], ...(n > 2 ? [['run', 55.5], ['walk', 47.5]] : [])]];
    for (const car of cars) for (const [k, x] of car) spawn(k, x, 1.8 + rng() * 1.6);
    sim.item('ammo', 22.5, 3.4, { auto: true }); sim.item('ammo', 38.5, 3.4, { auto: true }); sim.item('medkit', 41.5, 2.4, { auto: true }); sim.item('ammo', 52.5, 3.4, { auto: true });
  } else if (ch === 1) {
    for (const d of w.doors) if (d.train) d.locked = false; lamps(['plat', 'conc', 'shop', 'wc', 'mech', 'exit'], false); loot();
    for (let i = 0; i < 4 + n; i++) { const s = w.spots.patrol[(i * 3 + 1) % w.spots.patrol.length]; spawn(i % 4 === 3 ? 'run' : 'walk', s.x + rng() - 0.5, s.z + rng() - 0.5, { state: 'wander', wait: rng() * 3 }); }
    for (const [x, z] of [[44.5, 11.5], [20.5, 11.5], [8.5, 14.5], [13.5, 19.5], [36.5, 6.5]]) sim.item('ammo', x, z, { auto: true }); sim.item('medkit', 24.5, 12.5, { auto: true }); sim.item('medkit', 7.5, 19.5, { auto: true });
  } else { for (const d of w.doors) if (d.train) d.locked = false; loot(); for (const [x, z] of [[45.5, 17.6], [50.5, 17.6], [44.6, 18.5], [51.3, 17.6], [47.5, 14.5], [40.5, 12.5]]) sim.item('ammo', x, z, { auto: true }); sim.item('medkit', 44.6, 19.4, { auto: true }); sim.item('medkit', 51.3, 20.4, { auto: true }); g.spawnT = 5; }
  const INTRO = ['末班車停在站裡，門沒有開。後面那節車廂的人，沒有一個在動。', '月台上沒有站務員，出口的鐵捲門拉下來了。', '鐵捲門的馬達很慢。要有人一直按著開關。'][ch];
  sim.ev('obj');

  function finish(win) {
    const lost = st.ps.filter(p => p.state === 'down').length; for (const p of st.ps) if (win && p.state === 'ok') p.state = 'gone';
    st.over = { win, title: win ? ['下車了', '鐵捲門動了', `${g.escaped} 個人逃出車站`][ch] : '全員倒下', sub: win ? (lost && ch === 2 ? `有 ${lost} 個人沒有跟上` : `擊倒了 ${g.kills} 個`) : '末班車上又多了幾個乘客', rows: st.ps.map(p => ({ name: p.name, col: p.col, cells: [p.stat.kills || 0, p.stat.shots ? Math.round((100 * (p.stat.hit || 0)) / p.stat.shots) + '%' : '-', p.stat.downs || 0, p.stat.saves || 0] })), head: ['擊倒', '命中', '倒地', '救人'] }; sim.ev(win ? 'win' : 'lose');
  }

  const game = {
    sim, st, world: w,
    update(dt) {
      if (st.over) return; sim.step(dt); const up = upP();
      if (g.intro > 0 && (g.intro -= dt) <= 0) say(INTRO, '', 5);
      doors(sim, dt, [...up, ...live()], 3.5);
      for (const p of st.ps) {
        p.fireT = Math.max(0, p.fireT - dt); if (p.rl > 0 && (p.rl -= dt) <= 0) { const k = Math.min(GUN.mag - p.mag, p.ammo); p.mag += k; p.ammo -= k; sim.ev('sfx', { n: 'reload', x: p.x, z: p.z, p: 1.3, v: 0.6 }); } if (p.autoRl > 0 && (p.autoRl -= dt) <= 0) reload(p);
        if (p.firing && (!p.an.a || p.state !== 'ok' || p.act)) p.firing = false; if (p.firing) { const m = target(p); if (m) p.aimA = Math.atan2(m.x - p.x, m.z - p.z); p.face = p.aimA; shoot(p); } p.aim = p.state === 'ok' && !p.act && (p.firing || p.fireT > 0.1); p.slow = p.firing ? 0.72 : 1;
      }
      for (const it of st.items) { if (it.gone || !it.auto) continue; for (const p of up) { if (Math.hypot(p.x - it.x, p.z - it.z) > 0.75) continue; if (it.k === 'ammo' && p.ammo < GUN.max) { p.ammo = Math.min(GUN.max, p.ammo + 12); it.gone = true; fxTo(p, 'good', '子彈 +12'); } else if (it.k === 'medkit' && p.hp < 3) { p.hp = 3; it.gone = true; fxTo(p, 'good', '包紮好了'); } if (it.gone) { sim.ev('pick', { p: p.i, what: it.k, x: it.x, z: it.z }); break; } } }
      for (const m of st.mobs) stepMob(m, dt);
      const L = live(); for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const p = L[a], q = L[b], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d < 0.55 && d > 1e-4) { const k = ((0.55 - d) / d) * 0.5; [p.x, p.z] = w.slide(p.x - dx * k, p.z - dz * k, 0.3); [q.x, q.z] = w.slide(q.x + dx * k, q.z + dz * k, 0.3); } }
      if (st.mobs.length > 10) st.mobs = st.mobs.filter(m => !(m.state === 'dead' && m.dead > 8));
      // 各章的進度
      if (ch === 0 && g.released) { const on = up.filter(p => p.z > 5 && p.z < 9); st.wait = up.length - on.length; if (up.length && !st.wait) { if ((g.board += dt) > 2.2) return finish(true); } else g.board = 0; }
      if (ch >= 1 && (ch === 2 || g.power)) { g.spawnT -= dt; if (g.spawnT <= 0) { g.spawnT = (ch === 2 ? 5.5 : 9) + rng() * 4 - Math.min(2, n * 0.4); if (L.length < (ch === 2 ? 6 : 4) + n) { spawnFar(rng() < (ch === 2 ? 0.35 : 0.2) ? 'run' : 'walk'); if (rng() < 0.35) spawnFar('walk'); } } }
      if (ch === 1 && g.doneT > 0 && (g.doneT -= dt) <= 0) return finish(true);
      if (ch === 2) {
        const q = g.sw / NEED, stage = q >= 0.75 ? 3 : q >= 0.5 ? 2 : q >= 0.25 ? 1 : 0; if (g.sw > 0 && g.stage !== stage) { g.stage = stage; horde([2, 3, 4, 5][stage] * (n === 1 ? 0.4 : 1) + n, [0.3, 0.6, 0.4, 0.6][stage], stage === 2 ? (n >= 2) + (n >= 4) : stage === 3 ? 1 + (n >= 3) + (n >= 5) : 0); if (stage) toast(['', '跑得快的來了', '有一個特別大隻', '全部都來了'][stage], 'bad'); }
        if (!g.open && g.sw >= NEED) { g.open = true; sim.ev('open', { x: 48, z: 20.5 }); toast('鐵捲門開了：快出去', 'good'); say('門開了。跑。'); sim.ev('obj'); }
        if (g.open) for (const p of up) if (p.z > 19.9 && p.x > 45.9 && p.x < 50.1) { p.state = 'gone'; g.escaped++; p.stat.esc = 1; sim.ev('escape', { p: p.i, x: p.x, z: p.z }); toast(`${p.name} 出去了`, 'good'); }
      }
      // 緊張度：有多近、是不是衝著你來
      let thr = 0, chase = false; for (const p of st.ps) { let near = 0; for (const m of L) { near = Math.max(near, clamp(1 - dist(p, m) / 10, 0, 1) * (m.tgt >= 0 ? 1 : 0.6)); if (m.tgt === p.i) chase = true; } p.near = near; if (p.state === 'ok') thr = Math.max(thr, near); } st.threat = thr; st.chase = chase && thr > 0.3;
      if (!st.ps.some(p => p.state === 'ok')) finish(ch === 2 && g.escaped > 0);
    },
    press(hp, b, down) { const p = hp.sp; if (p) sim.press(p, b, down); },
    bot(hp, dt) { const p = hp.sp; if (!p) return; const goal = botGoal(p); sim.bot(p, dt, goal); botFight(p, goal); },
    pad(hp) {
      const p = hp.sp; if (!p) return { mode: 'wait', text: '下一章加入' }; if (p.state === 'gone') return { mode: 'wait', big: '逃', text: '你逃出車站了' }; if (p.state === 'down') return { mode: 'play', a: '', b: '', tone: 'down', note: '倒地了：等隊友來救', panel: { k: 'stat', key: 'gun' } };
      const t = p.act ? p.act.t : p.tgt, mv = Math.hypot(p.an.x, p.an.y) > 0.3; return { mode: 'play', a: p.act ? '…' : t?.label || '', b: mv ? '跑' : '換彈', tone: p.near > 0.75 ? 'danger' : '', note: t?.hint || HINT[t?.k] || (p.rl > 0 ? '換彈匣中…' : p.mag === 0 && p.ammo === 0 ? '沒子彈了：A 改成把牠們推開' : '按住 A 開槍，槍口會自己對準最近的。槍聲會把遠處的也引過來'), panel: { k: 'stat', key: 'gun' } };
    },
    pv(hp) { const p = hp.sp; if (!p) return null; return { hb: r2(p.near || 0), big: p.rl > 0 ? '…' : String(p.mag), sm: p.rl > 0 ? '換彈匣' : `備彈 ${p.ammo}`, tone: p.mag === 0 ? 'bad' : '', pips: [3, p.hp], bars: [['體力', r2(p.sta), 'sta']] }; },
    hud() {
      const o = [], j = jams().length; if (ch === 0) o.push({ t: `往車頭走：撬開車廂之間的門（${4 - j} / 4）`, done: !j, now: !!j }, { t: '到駕駛室拉下緊急開門', done: g.released, now: !j && !g.released }, { t: `所有人下車到月台${g.released && st.wait ? `（還差 ${st.wait} 人）` : ''}`, now: g.released });
      if (ch === 1) o.push({ t: '到機房把總開關扳上去', done: g.power, now: !g.power }, { t: '到站務室，從辦公桌找出鐵捲門的鑰匙', done: g.key, now: g.power && !g.key }, { t: '到一號出口，把鑰匙插進鐵捲門的開關', done: g.sw > 0, now: g.key });
      if (ch === 2) o.push({ t: `有人要一直按住鐵捲門的開關（${Math.round((g.sw / NEED) * 100)}%）`, done: g.open, now: !g.open }, { t: '其他人守住出口', done: g.open, now: !g.open }, { t: '門一開就出去', now: g.open });
      return { film: '末班車', chapter: `第${'一二三'[ch]}章　${CH[ch]}`, obj: o, top: [{ k: '擊倒', v: g.kills }, { k: '還在動的', v: live().length, tone: live().length > 6 ? 'bad' : '' }, ...(ch === 2 ? [{ k: '逃出', v: `${g.escaped} / ${st.ps.length}`, tone: g.escaped ? 'good' : '' }] : [])] };
    },
    cards() { return st.ps.map(p => ({ name: p.name, col: p.col, st: p.state === 'down' ? '倒地' : p.state === 'gone' ? '逃出' : p.rl > 0 ? '換彈' : p.mag === 0 && p.ammo === 0 ? '沒子彈' : p.act ? '忙' : '', dim: p.state !== 'ok', bars: [{ k: '血', v: p.hp / 3, tone: p.hp <= 1 ? 'bad' : 'sta' }, { k: '彈', v: (p.mag + p.ammo) / (GUN.mag + GUN.max), tone: 'bat' }] })); },
  };

  // ── 電腦玩家 ──
  const closest = (x, z) => upP().sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
  function botGoal(p) {
    if (p.state !== 'ok') return null; const dng = danger(p, 6), dn = st.ps.find(q => q.state === 'down' && !danger(q, 3.5) && closest(q.x, q.z) === p); if (dn && !dng) return { x: dn.x, z: dn.z, mode: 'walk', use: true, want: t => t.k === 'revive', stop: 0.9 };
    if (!dng && (p.hp < 3 || p.ammo < 16)) { const it = nearest(st.items.filter(i => !i.gone && (i.k === 'medkit' ? p.hp < 3 : p.ammo < 36)), p, i => dist(i, p) < 12); if (it) return { x: it.x, z: it.z, mode: 'walk', stop: 0.3 }; }
    if (!dng && p.ammo < 8) { const bx = nearest(w.things.filter(t => t.search && !t.used && !t.id), p, t => Math.hypot(t.ux - p.x, t.uz - p.z) < 16); if (bx) return useThing(w, p, bx, 'search'); }
    const obj = (th, kind) => (closest(th.ux, th.uz) === p ? useThing(w, p, th, kind) : { x: th.ux + ((p.i % 3) - 1) * 1.4, z: th.uz + (th.uz > 16 ? -1.6 : 1.6) - (p.i % 2) * 0.8, mode: 'walk', stop: 0.7 });
    if (ch === 0) {
      if (g.released) return { x: 49 + (p.i % 4) * 1.2, z: 6.4 + (p.i % 2), mode: 'walk', stop: 0.5 }; const d = jams().sort((a, b) => a.x - b.x)[0];
      if (!d) return obj(TH('cabDesk'), 'release'); if (closest(d.x, d.z) === p) return { x: d.x - 1.0, z: d.z, mode: 'walk', use: true, want: t => t.k === 'pry', face: Math.PI / 2, stop: 0.3 }; return { x: d.x - 2.4 - (p.i % 3) * 0.9, z: 2.0 + (p.i % 2) * 1.1, mode: 'walk', stop: 0.5, face: Math.PI / 2 };
    }
    if (ch === 1) return !g.power ? obj(TH('breaker'), 'fix') : !g.key ? obj(TH('keyDesk'), 'search') : obj(TH('shutterSw'), 'key');
    if (g.open) return { x: 48, z: 20.6, mode: 'run', stop: 0.1, rush: 1 }; const sw = TH('shutterSw'); if (closest(sw.ux, sw.uz) === p) return useThing(w, p, sw, 'hold'); const s = [[46.5, 17.7], [48.6, 17.7], [45.5, 18.7], [49.6, 18.9], [47.5, 18.4]][p.i % 5]; return { x: s[0], z: s[1], mode: 'walk', stop: 0.5, face: Math.PI };
  }
  // 電腦玩家開槍：看得到就站定打，太近就邊退邊打；正在按開關的人，等牠貼到身上才放手
  function botFight(p, goal) {
    if (p.state !== 'ok' || (p.act && p.act.t.k !== 'hold' && p.act.t.k !== 'pry')) return; let th = null, bd = goal?.rush ? 2.2 : goal?.use ? 4.2 : 8.5; /* 手上有事要做的人，等牠靠近才回頭打 */ for (const m of st.mobs) { if (m.state === 'dead') continue; const d = dist(p, m); if (d < bd && w.los(p.x, p.z, m.x, m.z)) { bd = d; th = m; } } if (!th) return;
    if (p.act) { if (bd > 2.2) return; p.an.a = false; p.act = null; } if (p.mag <= 0 && p.ammo <= 0 && (bd > 1.4 || p.sta < 0.3)) return; if (p.rl > 0) { const a = Math.atan2(th.x - p.x, th.z - p.z); if (bd < 4) { p.an.x = -Math.sin(a); p.an.y = Math.cos(a); p.an.b = true; } return; }
    const a = Math.atan2(th.x - p.x, th.z - p.z); p.an.b = false; if (bd < 3) { p.an.x = -Math.sin(a) * 0.9; p.an.y = Math.cos(a) * 0.9; } else p.an.x = p.an.y = 0; if (!p.firing) { p.firing = true; p.aimA = a; } p.an.a = true;
  }
  return game;
}
const HINT = { revive: '按住 A 把隊友拉起來', pry: '按住 A 把門撬開（很吵）', release: '按住 A 拉下緊急開門', fix: '按住 A 把總開關扳上去', search: '按住 A 翻找', key: '按住 A 把鑰匙插進去', hold: '按住 A 不要放：放手門就停', fire: '' };

// 這一款特有的畫面：感染者、槍口的火光和彈道、會往上捲的鐵捲門
function view(V, game) {
  const LITE = (V.stage.Q?.shadow ?? 1024) <= 256; // 低畫質：一大群感染者不投影子，三角形少一半
  const st = game.st, g = st.g, w = game.world, figs = new Map(), fl = new T.PointLight('#ffd9a0', 0, 8, 1.5); V.scene.g.add(fl); let flT = 0, trT = 0, shY = 0;
  const trM = new T.MeshBasicMaterial({ color: '#ffe6b0', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), trG = new T.BoxGeometry(0.014, 0.014, 1), tr = new T.Mesh(trG, trM); tr.visible = false; V.scene.g.add(tr);
  const kit = new Kit(), th = w.byId.shutter; addProp(kit, th, V.scene.map.thingM(th)); const sh = kit.build(V.scene.mats); V.scene.g.add(sh);
  const POSE = { dead: 'dead', stag: 'hit', attack: 'attack', yell: 'attack', idle: 'idle', wander: 'walk' };
  return {
    sync: () => ({ ringK: 0.3 }), // 槍聲的聲波很大一圈，畫淡一點
    update(dt) {
      for (const m of st.mobs) { let f = figs.get(m.id); if (!f) { f = new Shambler({ char: m.char, tall: m.tall }); if (LITE) f.rig.mesh.castShadow = false; V.scene.g.add(f.g); figs.set(m.id, f); f.seen = 0; } f.live = true; f.place(m.x, m.z, m.face); f.pose(dt, { speed: m.sp, state: POSE[m.state] || (m.sp > 2.6 ? 'run' : 'walk'), hot: m.state === 'chase' }); if (m.state === 'dead' && m.dead > 6) f.alpha(1 - (m.dead - 6) / 2); }
      for (const [id, f] of figs) { if (!f.live) { f.dispose(); figs.delete(id); } f.live = false; }
      flT = Math.max(0, flT - dt); fl.intensity = flT > 0 ? 30 * (flT / 0.07) : 0; trT = Math.max(0, trT - dt); trM.opacity = trT > 0 ? 0.85 * (trT / 0.07) : 0; tr.visible = trT > 0;
      shY = damp(shY, g.ch === 2 ? (g.sw / g.need) * 1.25 + (g.open ? 0.6 : 0) : g.sw > 0 ? 0.06 : 0, 3, dt); sh.position.y = shY;
    },
    onEv(e, H) {
      if (e.k === 'shot') { H.P('shot', { p: 0.94 + Math.random() * 0.12 }); const a = Math.atan2(e.tx - e.x, e.tz - e.z), x0 = e.x + Math.sin(a) * 0.7, z0 = e.z + Math.cos(a) * 0.7, len = Math.max(0.5, Math.hypot(e.tx - x0, e.tz - z0)); fl.position.set(x0, 1.35, z0); flT = 0.07; tr.position.set((x0 + e.tx) / 2, 1.3, (z0 + e.tz) / 2); tr.rotation.y = a; tr.scale.z = len; trT = 0.07; const f = V.scene.figs[e.p]; if (f) f.kick = 1; H.stage?.dir.shake(0.07); }
      else if (e.k === 'zhit') H.P('flesh', { p: 0.9 + Math.random() * 0.3 }); else if (e.k === 'zdie') { H.P('flesh', { p: 0.7 }); H.P('thud', { d: 0.25, v: 0.7 }); } else if (e.k === 'zgroan') H.P('zgroan', { p: 0.85 + Math.random() * 0.4 }); else if (e.k === 'zatk') H.P('zgroan', { p: 1.4, v: 0.8 });
      else if (e.k === 'zscream') { H.P('zscream'); H.stage?.glitch(0.5); H.hud.toast('尖叫的那一個，把其他的都叫來了', 'bad'); } else if (e.k === 'wave') H.audio.play('stingSoft');
      else if (e.k === 'hurt') { H.P('flesh', { p: 0.8, v: 1.3 }); H.fxTo(e.p, 'hit', e.hp > 0 ? `被咬了（還能撐 ${e.hp} 下）` : ''); H.stage?.flash(0.22, [0.6, 0.05, 0.03]); H.stage?.dir.shake(0.35); }
      else if (e.k === 'bite' && e.down) { H.killcam?.(e.x, e.z, 0.95, e.mx, e.mz); H.P('zscream', { p: 0.8 }); H.audio.play('sting'); H.hud.scare('zed'); H.fxTo(e.p, 'scare', '被撲倒了'); H.stage?.glitch(0.8); }
      else if (e.k === 'reload') H.P('reload'); else if (e.k === 'shove') H.P('thud', { p: 1.3, v: e.hit ? 1 : 0.4 }); else if (e.k === 'pry') { H.P('slam'); H.stage?.dir.shake(0.4); }
      else if (e.k === 'release') { H.P('power'); H.audio.play('alarm', { v: 0.6 }); H.stage?.flash(0.5, [1, 0.5, 0.4]); } else if (e.k === 'open') { H.P('rumble'); H.P('ding', { d: 0.5 }); } else if (e.k === 'escape') H.P('pick', { p: 1.3 });
    },
    dispose() { for (const f of figs.values()) f.dispose(); V.scene.g.remove(fl, tr); freeKit(sh); trM.dispose(); trG.dispose(); },
  };
}

const ART = `<img alt="" src="${new URL('../assets/posters/metro.jpg', import.meta.url).href}">`;
export default {
  id: 'metro', chars: ['z0', 'z1', 'z2'], name: '末班車', en: 'LAST TRAIN', tag: '這班車上，還活著的只剩你們', kind: '合作射擊求生', unit: '章', min: 1, max: 6, hue: 205, look: 'cold', amb: 'metro', music: ['metro.calm', 'metro.horde'], art: ART,
  pitch: '捷運末班車進了站，門卻沒有開。後面幾節車廂的乘客一個一個站了起來。每個人身上只有一把手槍、三十幾發子彈——打得死，但每開一槍，整個車站的都會朝槍聲走過來。',
  how: ['按住 A 開槍，槍口會自己對準最近的那一個；可以邊退邊打。站著不動按 B 換彈匣。', '被咬三下就倒地，隊友按住 A 可以拉起來。地上的子彈和急救包走過去就會撿。', '槍聲很吵。沒子彈的時候 A 會變成把牠們推開。'],
  chapters: [{ name: '末班車', sub: '從最後一節車廂打到駕駛室，把車門打開' }, { name: '月台', sub: '接回電、找到鑰匙、走到出口', lines: ['整個站是黑的：先去機房把總開關扳上去。', '電一來，全站的都會醒。', '有一種會尖叫的：牠一叫，就會來一整群。先打牠。'] }, { name: '死守', sub: '鐵捲門升起來之前，守住出口', lines: ['鐵捲門的開關要有人一直按住，放手就停。', '按開關的人不能開槍：其他人要護著他。', '門一開就跑。沒站起來的人，會被留在裡面。'] }],
  map: metro, make, view, scene: { frame: 'team' },
};
