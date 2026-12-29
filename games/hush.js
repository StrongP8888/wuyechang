// 《噤聲》：合作潛行逃生。怪物「聽者」看不見，只聽得到。
// 規則全在 make()（不碰畫面，Node 也能跑）；view() 只負責這一款特有的畫面（聽者、電梯的光）。
import { Sim } from '../core/sim.js';
import { hospital } from '../maps/hospital.js';
import { clamp, damp, angDamp, pick, shuffle, noise } from '../core/util.js';
import { Listener } from '../core/actors.js';

// 每一章的聽者：巡邏、循聲、追獵的速度，耳朵多靈，搜索時會不會順手拉開旁邊的櫃子
const CH = [
  { name: '停電', mon: { patrol: 1.2, inv: 2.2, hunt: 4.1, hear: 1.0, check: 0, click: 3.6 } },
  { name: '夜班', mon: { patrol: 1.45, inv: 2.55, hunt: 4.3, hear: 1.15, check: 0.2, click: 3.2 } },
  { name: '安魂曲', mon: { patrol: 1.65, inv: 2.85, hunt: 4.4, hear: 1.2, check: 0.25, click: 2.8 } },
];
const LOUD = new Set(['glass', 'alarm', 'bell', 'knock', 'music', 'rattle', 'crunch']);

function make(env) {
  const w = hospital(), sim = new Sim(env, w, {}), st = sim.st, ch = env.chapter | 0, C = CH[ch].mon, rng = env.rng, n = env.ps.length;
  const g = (st.g = { ch, phase: 0, fuses: 0, power: ch > 0, lift: 0, liftT: 0, board: 0, charms: n <= 1 ? 3 : n === 2 ? 2 : 1, cards: 0, key: false, desk: false, box: 0, lull: 0, bellT: 30, consoleT: 0, rooms: [], blackT: 40, black: 0, tape: false });
  st.threat = 0; st.chase = false; st.over = null; st.film = 'hush';
  const T = id => w.byId[id], say = (text, who = '') => sim.ev('sub', { text, who }), toast = (text, tone = '') => sim.ev('toast', { text, tone }), lamps = (grp, on) => { for (const l of w.lamps) if (l.group === grp) l.on = on; };
  const liftLamp = w.lamp(4, 1.2, { kind: 'screen', color: '#ffe2b0', range: 7, y: 1.6, power: 1.3, lum: 7, on: false, group: 'lift', pri: 3 });

  // ── 開場佈置 ──
  const spawnAt = ch === 2 ? [[29.5, 18.5], [28.5, 19.5], [29.5, 20.5], [28.5, 17.6], [29.5, 19.5], [28.5, 20.6]] : w.spots.spawn.map(s => [s.x, s.z]);
  env.ps.forEach((p, i) => sim.add(p, spawnAt[i % 6][0], spawnAt[i % 6][1], ch === 2 ? Math.PI : 0));
  const monAt = ch === 0 ? [41.5, 3.5] : ch === 1 ? [42, 11] : [11, 3.2];
  const mon = (st.mon = { x: monAt[0], z: monAt[1], face: 0, sp: 0, state: 'patrol', t: 0, tx: 0, tz: 0, path: null, pk: 0, pt: 0, clickT: 2, flash: 0, vis: 0, sus: 0, last: null, wait: 1, next: null, calm: 0, checked: -9, pts: 0, stuck: 0 });
  const roomOf = th => w.roomAt(th.x, th.z)?.id || '', s0 = w.spots.spawn[0], canReach = th => { const [ax, az] = w.approach(th, s0.x, s0.z); return !!w.path(s0.x, s0.z, ax, az); }, boxes = shuffle(rng, w.things.filter(th => th.search && !['nurseDesk', 'bossDesk', 'safe', 'console'].includes(th.id) && (ch === 2 || canReach(th)))); // 前兩章院長室跟樓梯間鎖著：任務道具只放在走得到的地方
  const place = (loot, count, ok) => { const used = new Set(); let k = 0; for (const th of boxes) { if (k >= count) break; if (th.loot) continue; const r = roomOf(th); if (used.has(r) || (ok && !ok(th, r))) continue; used.add(r); th.loot = loot; th.room = r; k++; } return [...used]; };
  if (ch === 0) { place('fuse', 3, (th, r) => r && r !== 'lobby' && r !== 'gen'); lamps('main', false); }
  if (ch === 1) { g.rooms = place('card', 3, (th, r) => ['w301', 'w302', 'w303', 'w304', 'pharm', 'treat', 'op', 'store'].includes(r)).map(r => w.byId[r].name); for (const l of w.lamps) if (l.group === 'main') l.on = l.flick >= 2 || l.i % 3 === 0; }
  if (ch === 2) { lamps('main', false); T('dOffice').locked = false; T('dStair').locked = false; g.key = true; }
  let nb = 0; for (const th of boxes) { if (th.loot) continue; if (nb < 6 + n && rng() < 0.6) { th.loot = 'bottle'; nb++; } }
  const tapeBox = boxes.find(th => !th.loot); if (tapeBox) tapeBox.loot = 'tape';
  for (const [x, z] of [[33.5, 4.3], [8.5, 11.5], [24.5, 10.5]]) sim.item('bottle', x, z);
  sim.ev('obj');
  const INTRO = [['電梯到了三樓就不動了。燈也滅了。', '先找保險絲，把機房的電接回去。'], ['電梯門再打開，還是三樓。', '樓梯間鎖著。總鑰匙在院長室。'], ['樓梯往下的鐵門焊死了。', '錄音帶裡說：它聽到那個音樂盒，就會睡著。']][ch];
  g.introT = 1.2;

  // ── 互動 ──
  sim.on.thing = (p, th) => {
    if (th.id === 'fuse') return ch === 0 && !g.power ? (g.fuses >= 3 ? { k: 'fix', label: '裝', hold: 3, fn: powerOn } : { k: 'no', label: '', hint: `還差 ${3 - g.fuses} 個保險絲` }) : null;
    if (th.id === 'lift') return (ch === 0 && g.power) || (ch === 2 && g.box === 2) ? (g.lift === 0 ? { k: 'call', label: '按', hold: 1, fn: callLift } : null) : ch === 1 ? null : { k: 'no', label: '', hint: ch === 0 ? '沒電，電梯不會動' : '先讓它睡著' };
    if (th.id === 'nurseDesk' && ch === 1 && !g.desk) return { k: 'read', label: '查', hold: 2, fn: () => { g.desk = true; say(`值班表：門卡撕成三份，放在${g.rooms.join('、')}。`); sim.ev('obj'); } };
    if (th.id === 'console' && ch >= 1) return g.consoleT <= 0 ? { k: 'bell', label: '鈴', hold: 0.8, fn: p2 => ringFar(p2) } : { k: 'no', label: '', hint: '呼叫鈴還在充電' };
    if (th.id === 'bossDesk' && ch === 1 && !g.key) return { k: 'search', label: '搜', hold: 2, fn: () => { g.key = true; T('dStair').locked = false; sim.ev('pick', { p: p.i, what: 'key', x: th.x, z: th.z }); toast('拿到總鑰匙：樓梯間可以開了', 'good'); sim.ev('obj'); } };
    if (th.id === 'safe' && ch === 2 && g.box === 0) return { k: 'box', label: '拿', hold: 2.5, fn: p2 => takeBox(p2) };
    if (th.id === 'crypt' && ch === 2 && g.box === 1 && p.carry?.k === 'musicbox') return { k: 'place', label: '放', hold: 2, fn: p2 => placeBox(p2) };
    if (th.id === 'steps') return null;
    return undefined; // 其他照預設：能躲的躲、能搜的搜
  };
  sim.on.loot = (p, th, loot) => {
    if (loot === 'fuse') { g.fuses++; sim.ev('pick', { p: p.i, what: 'fuse', x: th.x, z: th.z }); toast(`保險絲 ${g.fuses} / 3`, 'good'); if (g.fuses === 3) say('三個都齊了。機房在最右邊。'); sim.ev('obj'); }
    else if (loot === 'card') { g.cards++; sim.ev('pick', { p: p.i, what: 'card', x: th.x, z: th.z }); toast(`門卡碎片 ${g.cards} / 3`, 'good'); if (g.cards === 3) { T('dOffice').locked = false; say('門卡拼起來了。院長室可以開了。'); } sim.ev('obj'); }
    else if (loot === 'bottle') { if ((p.inv.bottle || 0) < 2) { p.inv.bottle = (p.inv.bottle || 0) + 1; sim.ev('pick', { p: p.i, what: 'bottle', x: th.x, z: th.z }); sim.ev('padfx', { p: p.i, kind: 'good', text: '藥瓶：按 A 丟出去引開它' }); } else { sim.item('bottle', p.x, p.z); sim.ev('padfx', { p: p.i, kind: 'note', text: '拿不下了，放在地上' }); } }
    else if (loot === 'tape') { g.tape = true; sim.ev('sfx', { n: 'tape', x: th.x, z: th.z }); say(['「……第七床的病人聽力異常地好。他說整棟樓的心跳他都聽得到。」', '「……我們把他的眼睛蒙起來做實驗。後來，他就不需要眼睛了。」', '「……只有那個音樂盒能讓他安靜。那是他女兒的。」'][ch], '錄音帶'); }
    else sim.ev('sfx', { n: 'empty', x: th.x, z: th.z, v: 0.5 });
    sim.noise(th.x, th.z, p.mode === 'sneak' ? 0 : 2.4, 'thud', p);
  };
  sim.on.pick = (p, it) => { if (it.k === 'bottle') { if ((p.inv.bottle || 0) >= 2) { sim.ev('padfx', { p: p.i, kind: 'note', text: '最多拿兩瓶' }); return false; } p.inv.bottle = (p.inv.bottle || 0) + 1; return true; } if (it.k === 'musicbox') { if (g.box !== 1 || p.carry) return false; p.carry = { k: 'musicbox', pose: true, heavy: true }; it.held = p.i; g.boxIt = it; return false; } return true; };
  sim.on.item = (p, it) => (it.k === 'musicbox' && it.held >= 0 ? null : undefined);
  sim.on.free = p => (p.carry?.k === 'musicbox' ? { k: 'put', label: '放下', fn: () => dropBox(p) } : (p.inv.bottle || 0) > 0 ? { k: 'throw', label: '丟', fn: () => { p.inv.bottle--; p.stat.throws = (p.stat.throws || 0) + 1; sim.toss(p, 'bottle'); } } : null);
  sim.on.downA = p => { if (st.t - (p.knockT ?? -9) < 1.5) return; p.knockT = st.t; sim.ev('sfx', { n: 'knock', x: p.x, z: p.z }); sim.noise(p.x, p.z, 8, 'knock', p); };
  sim.on.near = p => (mon.state === 'lull' || mon.state === 'stun' ? 99 : Math.hypot(mon.x - p.x, mon.z - p.z));
  sim.on.hide = (p, th, quiet) => { if (!quiet) mon.knows = { th: th.i, t: st.t }; };

  function powerOn(p) { g.power = true; g.phase = 2; lamps('main', true); g.flashT = 1.5; sim.ev('power', { x: T('gen').x, z: T('gen').z }); sim.noise(T('gen').x, T('gen').z + 1, 17, 'alarm', null); say('電來了。它也聽到了。回電梯！'); sim.ev('obj'); p.stat.fix = 1; }
  function callLift() { g.lift = 1; g.liftT = ch === 0 ? 22 : 12; sim.ev('sfx', { n: 'rumble', x: 4, z: 1 }); toast(`電梯要 ${g.liftT} 秒才到`, ''); sim.ev('obj'); }
  function ringFar(p) { const ws = ['w301', 'w302', 'w303', 'w304'].map(id => w.byId[id]); let best = ws[0], bd = -1; for (const r of ws) { let d = 1e9; for (const q of sim.alive()) d = Math.min(d, Math.hypot(q.x - r.cx, q.z - r.cz)); if (d > bd) { bd = d; best = r; } } ring(best); g.consoleT = 26; sim.ev('padfx', { p: p.i, kind: 'good', text: `${best.name}的鈴響了` }); }
  function ring(r) { sim.ev('ring', { x: r.cx, z: r.cz, name: r.name }); sim.noise(r.cx, r.cz, 14, 'bell', null); }
  function takeBox(p) { g.box = 1; const it = sim.item('musicbox', p.x, p.z, { big: 1.8 }); it.held = p.i; g.boxIt = it; p.carry = { k: 'musicbox', pose: true, heavy: true }; say('拿到了。走路它會響，只有躡腳才不會。'); sim.ev('obj'); mon.calm = 0; }
  function dropBox(p) { const it = g.boxIt; if (!it) return; it.held = -1; it.x = p.x + Math.sin(p.face) * 0.5; it.z = p.z + Math.cos(p.face) * 0.5; p.carry = null; g.boxPlay = 9; sim.ev('padfx', { p: p.i, kind: 'note', text: '音樂盒放下了，它會響一陣子' }); }
  function placeBox(p) { g.box = 2; const it = g.boxIt; it.held = -1; it.x = T('crypt').x; it.z = T('crypt').z + 0.75; it.float = true; p.carry = null; g.lull = 0; mon.state = 'lured'; mon.path = null; say('音樂響了。它來了——別擋它的路。'); sim.ev('obj'); sim.ev('lure'); }

  // ── 聽者：聽 ──
  sim.on.noise = (nz, src) => {
    if (nz.kind === 'click') return; const R = nz.r * C.hear * (mon.calm > 0 ? 0.6 : 1), d = w.sound(nz.x, nz.z, R + 0.5)(mon.x, mon.z); if (!(d <= R)) return;
    if (mon.state === 'stun' || mon.state === 'grab' || mon.state === 'lured') return; if (mon.state === 'lull') { if (d < R * 0.45 && nz.kind !== 'music') wake(nz); return; }
    const loud = LOUD.has(nz.kind); mon.last = { x: nz.x, z: nz.z, by: nz.by, t: st.t }; mon.sus += src ? (1 - d / R) * 1.3 + 0.4 : 0.25; if (src) src.stat.heard = (src.stat.heard || 0) + 1;
    if (mon.state === 'hunt') { if (src || loud) aim(nz.x, nz.z); mon.t = 0; return; }
    const hunt = src && (d < 4.4 || mon.sus >= 2.3) && nz.kind !== 'knock'; if (mon.state !== 'alert') { mon.state = 'alert'; mon.t = 0; sim.ev('alert', { x: mon.x, z: mon.z, hunt }); } mon.next = hunt ? 'hunt' : mon.next === 'hunt' ? 'hunt' : 'investigate'; aim(nz.x, nz.z); mon.face = Math.atan2(nz.x - mon.x, nz.z - mon.z);
  };
  const aim = (x, z) => { mon.tx = x; mon.tz = z; mon.path = null; };
  function wake(nz) { mon.state = 'hunt'; mon.t = 0; aim(nz.x, nz.z); g.lull = -1; sim.ev('wake', { x: mon.x, z: mon.z }); toast('它醒了', 'bad'); }
  function go(dt, speed) { // 沿著路走向目標。回傳到了沒
    mon.pt -= dt; if (!mon.path || mon.pt <= 0) { mon.path = w.path(mon.x, mon.z, mon.tx, mon.tz, 0.32); mon.pk = 0; mon.pt = 0.7; if (!mon.path) return true; }
    const P = mon.path; while (mon.pk < P.length - 1 && Math.hypot(P[mon.pk][0] - mon.x, P[mon.pk][1] - mon.z) < 0.3) mon.pk++; const [px, pz] = P[mon.pk], dx = px - mon.x, dz = pz - mon.z, d = Math.hypot(dx, dz); if (mon.pk >= P.length - 1 && d < 0.35) { mon.sp = damp(mon.sp, 0, 10, dt); return true; }
    mon.sp = damp(mon.sp, speed, 5, dt); const ox = mon.x, oz = mon.z; [mon.x, mon.z] = w.slide(mon.x + (dx / d) * mon.sp * dt, mon.z + (dz / d) * mon.sp * dt, 0.32); mon.face = angDamp(mon.face, Math.atan2(dx, dz), 8, dt); if (Math.hypot(mon.x - ox, mon.z - oz) < mon.sp * dt * 0.2) { mon.stuck += dt; if (mon.stuck > 1.2) { mon.path = null; mon.stuck = 0; } } else mon.stuck = 0; return false;
  }
  function patrolNext() { // 下一個巡邏點：偏好離某個玩家不遠也不近的地方，這樣它會一直在大家附近晃
    const al = sim.alive(), spots = w.spots.patrol; let best = null, bs = -1e9; const q = al.length ? pick(rng, al) : null;
    for (const s of spots) { const dm = Math.hypot(s.x - mon.x, s.z - mon.z); if (dm < 6) continue; let sc = rng() * 8; if (q) { const dq = Math.hypot(s.x - q.x, s.z - q.z), want = mon.calm > 0 ? 22 : ch === 0 ? 11 : 8; sc -= Math.abs(dq - want); if (mon.calm > 0 && dq < 12) sc -= 30; } if (sc > bs) { bs = sc; best = s; } }
    if (best) aim(best.x, best.z);
  }
  function caught(p) {
    mon.face = Math.atan2(p.x - mon.x, p.z - mon.z); sim.ev('caught', { p: p.i, x: p.x, z: p.z, mx: mon.x, mz: mon.z }); const last = sim.alive().filter(q => q !== p).length === 0;
    if (g.charms > 0 && last) { g.charms--; mon.state = 'stun'; mon.t = 0; p.safe = 5; p.lock = 0.8; sim.ev('charm', { p: p.i, left: g.charms }); toast(`護身符燒掉了（剩 ${g.charms} 張）`, 'bad'); sim.ev('obj'); }
    else { if (p.carry?.k === 'musicbox') dropBox(p); sim.down(p, 'mon'); mon.state = 'grab'; mon.t = 0; mon.calm = 9; }
  }
  function stepMon(dt) {
    const al = sim.alive(); mon.t += dt; mon.sus = Math.max(0, mon.sus - dt * 0.5); mon.calm = Math.max(0, mon.calm - dt); mon.flash = Math.max(0, mon.flash - dt); const s = mon.state;
    if (s === 'patrol') { if (mon.wait > 0) { mon.wait -= dt; mon.sp = damp(mon.sp, 0, 8, dt); if (mon.wait <= 0) patrolNext(); } else if (go(dt, C.patrol)) mon.wait = 1.2 + rng() * 2; }
    else if (s === 'alert') { mon.sp = damp(mon.sp, 0, 12, dt); if (mon.t > (mon.next === 'hunt' ? 0.45 : 0.8)) { mon.state = mon.next || 'investigate'; mon.next = null; mon.t = 0; if (mon.state === 'hunt') sim.ev('hunt', { x: mon.x, z: mon.z }); } }
    else if (s === 'investigate') { if (go(dt, C.inv)) { mon.state = 'search'; mon.t = 0; mon.pts = 0; mon.wait = 0.8; } }
    else if (s === 'hunt') { const arrived = go(dt, C.hunt * (g.box === 1 ? 1.04 : 1)); if (arrived && mon.t > 1.1) { mon.state = 'search'; mon.t = 0; mon.pts = 0; mon.wait = 0.5; } else if (mon.t > 7) { mon.state = 'search'; mon.t = 0; mon.pts = 0; mon.wait = 0.5; } }
    else if (s === 'search') {
      if (mon.wait > 0) { mon.wait -= dt; mon.sp = damp(mon.sp, 0, 8, dt); if (mon.wait <= 0) {
        // 聽到聲音是從哪個櫃子傳出來的，就去拉開它；章節越後面，越會順手檢查旁邊的
        const hs = w.things.filter(th => th.hide && Math.hypot(th.x - mon.x, th.z - mon.z) < 2.6), known = mon.knows && st.t - mon.knows.t < 8 ? w.things[mon.knows.th] : null, lastHs = mon.last && st.t - mon.last.t < 7 ? hs.find(th => Math.hypot(th.x - mon.last.x, th.z - mon.last.z) < 1.3) : null;
        const tgt = (known && hs.includes(known) ? known : null) || lastHs || (hs.length && rng() < C.check && st.t - mon.checked > 12 ? pick(rng, hs) : null);
        if (tgt) { mon.checked = st.t; mon.knows = null; sim.ev('rip', { th: tgt.i, x: tgt.x, z: tgt.z }); mon.face = Math.atan2(tgt.x - mon.x, tgt.z - mon.z); const vic = tgt.in.map(i => st.ps[i]); if (vic.length) { for (const p of vic) { sim.unhide(p, true); caught(p); } return; } mon.wait = 1.4; mon.pts++; }
        else if (mon.pts++ < 2) { const a = rng() * 6.28, r = 1.2 + rng() * 2.2, [fx, fz] = w.free(mon.x + Math.cos(a) * r, mon.z + Math.sin(a) * r, 3); aim(fx, fz); } else { mon.state = 'patrol'; mon.wait = 0.5; }
      } } else if (go(dt, C.patrol * 1.2)) mon.wait = 0.9 + rng() * 0.8;
    }
    else if (s === 'stun') { mon.sp = 0; if (mon.t > 4.2) { mon.state = 'patrol'; mon.wait = 0.3; mon.calm = 7; } }
    else if (s === 'grab') { mon.sp = 0; if (mon.t > 1.8) { mon.state = 'patrol'; mon.wait = 0.2; } }
    else if (s === 'lured') { const c = T('crypt'); mon.tx = c.x; mon.tz = c.z + 1.2; if (go(dt, C.inv)) { mon.state = 'lull'; mon.t = 0; g.lull = 50; sim.ev('lull', { x: mon.x, z: mon.z }); say('它睡著了。音樂停之前，所有人回電梯。'); sim.ev('obj'); } }
    else if (s === 'lull') { mon.sp = 0; }
    // 抓人：追獵或搜索時，碰到就抓；平常巡邏時，要撞個正著、或你剛好出聲才會被抓
    if (s !== 'stun' && s !== 'grab' && s !== 'lull' && s !== 'alert') for (const p of al) { if (p.state !== 'ok' || p.safe > 0) continue; const d = Math.hypot(p.x - mon.x, p.z - mon.z), hot = s === 'hunt' || s === 'search', loud = st.t - p.lastNoise < 1.0; if (d < (hot ? 0.9 : loud ? 0.95 : 0.5) && w.los(mon.x, mon.z, p.x, p.z)) { caught(p); break; } }
    // 喀、喀、喀：它用聲音「看」。聲波會讓它現形一下
    mon.clickT -= dt; if (mon.clickT <= 0 && s !== 'lull' && s !== 'stun') { const fast = s === 'hunt'; mon.clickT = fast ? 0.62 : s === 'investigate' || s === 'search' || s === 'lured' ? 1.5 : C.click * (0.8 + rng() * 0.4); mon.flash = 0.4; st.rings.push({ id: sim.ids++, x: mon.x, z: mon.z, r: fast ? 4 : 6.5, kind: 'click', t: 0, by: -2 }); sim.ev('click', { x: mon.x, z: mon.z, fast }); }
    // 看不看得到：被手電筒照到、站在亮著的燈下、貼得很近、或剛發出喀聲
    let vis = mon.flash > 0 || s === 'grab' || s === 'stun' || !!sim.litBy(mon.x, mon.z); if (!vis) for (const p of al) if (Math.hypot(p.x - mon.x, p.z - mon.z) < 2.4 && w.los(p.x, p.z, mon.x, mon.z)) { vis = true; break; } if (!vis) for (const l of w.lamps) if ((l.lv || 0) > 0.35 && Math.hypot(l.x - mon.x, l.z - mon.z) < l.range * 0.55 && w.los(l.x, l.z, mon.x, mon.z)) { vis = true; break; } mon.vis = vis ? 1 : 0;
  }

  const game = {
    sim, st, world: w, mod: null,
    update(dt) {
      if (st.over) return; sim.step(dt); const al = sim.alive();
      if (g.introT > 0) { g.introT -= dt; if (g.introT <= 0) { say(INTRO[0]); g.intro2 = 5.5; } } if (g.intro2 > 0) { g.intro2 -= dt; if (g.intro2 <= 0) say(INTRO[1]); }
      w.stepDoors(dt, [...al.filter(p => p.state === 'ok'), mon], (k, d, by) => { if (k === 'doorOpen') { if (by === mon) sim.ev('doorMon', { x: d.x, z: d.z }); else { const quiet = by.mode === 'sneak'; sim.ev('door', { x: d.x, z: d.z, quiet }); sim.noise(d.x, d.z, quiet ? 0 : by.mode === 'run' ? 6.5 : 4.5, 'door', by); } } else if (k === 'doorShut') sim.ev('doorShut', { x: d.x, z: d.z }); });
      stepMon(dt);
      // 手電筒：它靠近時會閃
      let thr = 0; for (const p of st.ps) { const d = Math.hypot(p.x - mon.x, p.z - mon.z), near = mon.state === 'lull' ? 0 : clamp(1 - d / 13, 0, 1); p.near = near; p.lightK = d < 5.5 && mon.state !== 'lull' ? 0.5 + 0.5 * (noise(st.t * 14 + p.i * 7) > 0.1 ? 1 : 0.15) : 1; p.scared = near > 0.72 && p.state === 'ok' && p.mode === 'idle'; if (p.state === 'ok' || p.state === 'hide') thr = Math.max(thr, near); if (p.carry?.k === 'musicbox' && p.sp > 0.2 && p.mode !== 'sneak') { p.mbT = (p.mbT || 0) - dt; if (p.mbT <= 0) { p.mbT = 0.5; sim.ev('note', { x: p.x, z: p.z }); sim.noise(p.x, p.z, p.mode === 'run' ? 10 : 5.5, 'music', p); } } }
      st.threat = mon.state === 'hunt' ? Math.max(0.85, thr) : mon.state === 'lull' ? 0.1 : thr * (mon.state === 'patrol' ? 0.75 : 1); st.chase = mon.state === 'hunt';
      if (g.boxPlay > 0 && g.boxIt && g.boxIt.held < 0 && g.box === 1) { g.boxPlay -= dt; g.mbT = (g.mbT || 0) - dt; if (g.mbT <= 0) { g.mbT = 0.55; sim.ev('note', { x: g.boxIt.x, z: g.boxIt.z }); sim.noise(g.boxIt.x, g.boxIt.z, 9, 'music', null); } }
      if (g.box === 2 && g.lull >= 0) { g.mbT = (g.mbT || 0) - dt; if (g.mbT <= 0) { g.mbT = 0.6; sim.ev('note', { x: g.boxIt.x, z: g.boxIt.z, soft: mon.state === 'lull' }); } if (mon.state === 'lull') { g.lull -= dt; if (g.lull <= 0) wake({ x: mon.x, z: mon.z }); } }
      // 燈
      if (g.flashT > 0) { g.flashT -= dt; if (g.flashT <= 0) { for (const l of w.lamps) if (l.group === 'main') l.on = l.flick >= 2 || l.i % 2 === 0; } }
      if (ch === 1) { g.bellT -= dt; if (g.bellT <= 0) { g.bellT = 34 + rng() * 22; ring(w.byId[pick(rng, ['w301', 'w302', 'w303', 'w304'])]); } g.consoleT = Math.max(0, g.consoleT - dt); g.blackT -= dt; if (g.blackT <= 0) { g.blackT = 55 + rng() * 30; g.black = 7; lamps('main', false); sim.ev('blackout'); } if (g.black > 0) { g.black -= dt; if (g.black <= 0) for (const l of w.lamps) if (l.group === 'main') l.on = l.flick >= 2 || l.i % 3 === 0; } }
      if (ch === 2) g.consoleT = Math.max(0, g.consoleT - dt);
      // 電梯
      if (g.lift === 1) { g.liftT -= dt; if (g.liftT <= 0) { g.lift = 2; liftLamp.on = true; sim.ev('ding', { x: 4, z: 1.2 }); sim.noise(4, 1.5, 14, 'bell', null); toast('電梯到了：所有人進電梯', 'good'); sim.ev('obj'); } }
      const inLift = p => p.state === 'ok' && p.x > 2.3 && p.x < 5.7 && p.z < 2.5, inStair = p => p.state === 'ok' && w.roomAt(p.x, p.z)?.id === 'stair';
      const zone = g.lift === 2 ? inLift : ch === 1 && g.key ? inStair : null;
      if (zone) { const up = al.filter(p => p.state === 'ok' || p.state === 'hide'), ins = up.filter(zone); st.wait = up.length - ins.length; if (up.length && ins.length === up.length) { g.board += dt; if (g.board > (ch === 1 ? 1.2 : 2.2)) finish(true); } else g.board = 0; }
      if (!al.length && !st.over) finish(false);
    },
    press(p, b, down) { const q = p.sp; if (q) sim.press(q, b, down); },
    bot(p, dt) { const q = p.sp; if (q) sim.bot(q, dt, botGoal(q)); },
    join(info) { const s = spawnAt[st.ps.length % 6]; sim.add(info, s[0], s[1], 0); },
    pad(p) {
      const q = p.sp; if (!q) return { mode: 'wait', text: '下一章加入' }; if (q.state === 'gone') return { mode: 'wait', big: '逃', text: '你逃出去了' };
      if (q.state === 'down') return { mode: 'play', a: '敲', b: '', tone: 'down', note: '倒地了：等隊友來救。按 A 敲地板可以把它引過來' };
      if (q.state === 'hide') return { mode: 'play', a: '出來', b: '憋氣', tone: q.near > 0.6 ? 'danger' : 'hide', note: q.near > 0.6 ? '它就在外面——按住 B 憋氣' : '躲好了。它靠近時按住 B 憋氣' };
      const t = q.act ? q.act.t : q.tgt, mv = Math.hypot(q.an.x, q.an.y) > 0.12; return { mode: 'play', a: q.act ? '…' : t?.label || '', b: mv ? '跑' : '憋氣', tone: q.near > 0.7 ? 'danger' : '', note: t?.hint || (t ? HINT[t.k] : '') || (q.carry ? '拿著音樂盒：走路會響，輕推搖桿躡腳才不會' : q.near > 0.7 ? '它很近。別動，按住 B 憋氣' : '輕推搖桿是躡腳，沒有聲音'), inv: q.inv.bottle ? '藥瓶 ×' + q.inv.bottle : '' };
    },
    pv(p) { const q = p.sp; if (!q) return null; return { hb: +(q.near || 0).toFixed(2), sta: +q.sta.toFixed(2), br: +q.breath.toFixed(2), hold: q.hold ? 1 : 0, nz: st.t - q.lastNoise < 0.6 ? +Math.min(1, (q.loud || 0) / 9).toFixed(2) : 0, gait: q.mode }; },
    hud() {
      const o = [], top = [{ k: '護身符', v: g.charms, tone: g.charms ? '' : 'bad' }];
      if (ch === 0) { o.push({ t: `找到保險絲（${g.fuses} / 3）：翻櫃子、抽屜`, done: g.fuses >= 3, now: g.fuses < 3 }, { t: '到機房把保險絲裝回配電箱', done: g.power, now: g.fuses >= 3 && !g.power }, { t: g.lift === 1 ? `電梯還要 ${Math.ceil(g.liftT)} 秒：躲好` : g.lift === 2 ? `所有人進電梯${st.wait ? `（還差 ${st.wait} 人）` : ''}` : '回電梯廳按電梯', now: g.power }); }
      if (ch === 1) { o.push({ t: '到護理站查值班表', done: g.desk, now: !g.desk }, { t: `找門卡碎片（${g.cards} / 3）${g.desk ? '：' + g.rooms.join('、') : ''}`, done: g.cards >= 3, now: g.desk && g.cards < 3 }, { t: '進院長室，從辦公桌拿總鑰匙', done: g.key, now: g.cards >= 3 && !g.key }, { t: `所有人到樓梯間${g.key && st.wait ? `（還差 ${st.wait} 人）` : ''}`, now: g.key }); top.push({ k: '呼叫鈴', v: g.consoleT > 0 ? Math.ceil(g.consoleT) + ' 秒' : '可用', tone: g.consoleT > 0 ? '' : 'good' }); }
      if (ch === 2) { o.push({ t: '到院長室，從保險櫃拿音樂盒', done: g.box >= 1, now: g.box === 0 }, { t: '把音樂盒送進太平間的 13 號冰櫃', done: g.box >= 2, now: g.box === 1 }, { t: mon.state === 'lull' ? (g.lift === 1 ? `電梯還要 ${Math.ceil(g.liftT)} 秒` : g.lift === 2 ? `所有人進電梯${st.wait ? `（還差 ${st.wait} 人）` : ''}` : '趁它睡著，回電梯廳按電梯') : '等它睡著，再回電梯', now: g.box === 2 }); if (mon.state === 'lull') top.push({ k: '音樂還剩', v: Math.ceil(g.lull) + ' 秒', tone: g.lull < 15 ? 'bad' : 'good' }); }
      return { film: '噤聲', chapter: `第${'一二三'[ch]}章　${CH[ch].name}`, obj: o, top };
    },
    cards() { return st.ps.map(p => ({ name: p.name, col: p.col, st: p.state === 'down' ? '倒地' : p.state === 'hide' ? (p.hold ? '憋氣中' : '躲藏中') : p.state === 'gone' ? '逃脫' : p.act ? '忙' : p.carry ? '拿著音樂盒' : p.mode === 'run' ? '奔跑' : p.mode === 'sneak' ? '躡腳' : p.tired > 0 ? '喘' : '', dim: p.state === 'down' || p.state === 'gone', bars: [{ k: '體力', v: p.sta, tone: p.tired > 0 ? 'bad' : 'sta' }, { k: '氣', v: p.breath, tone: p.breath < 0.3 ? 'bad' : 'breath' }] })); },
  };
  function finish(win) { const lost = st.ps.filter(p => p.state === 'down').length; st.over = { win, title: win ? (ch === 2 ? '逃出來了' : '過關') : '全員倒下', sub: win ? (lost ? `有 ${lost} 個人沒有跟上` : '沒有人被留下') : '它聽到你們了', rows: st.ps.map(p => ({ name: p.name, col: p.col, cells: [p.stat.heard || 0, p.stat.downs || 0, p.stat.saves || 0, p.stat.throws || 0] })), head: ['被聽見', '倒地', '救人', '丟瓶子'] }; for (const p of st.ps) if (win && p.state === 'ok') p.state = 'gone'; sim.ev(win ? 'win' : 'lose'); }
  // 電腦玩家：朝目前的目標走；它靠近就躲或憋氣
  function botGoal(p) {
    const dm = Math.hypot(mon.x - p.x, mon.z - p.z), hot = mon.state === 'hunt' || mon.state === 'search' || mon.state === 'investigate';
    if (p.state === 'hide') return dm < 9 && mon.state !== 'lull' ? { x: p.x, z: p.z, hide: true, hold: dm < 3.4 } : { x: p.x, z: p.z };
    if (mon.state !== 'lull' && mon.state !== 'stun') {
      if (dm < 5.2 && !hot) { // 它巡邏走過來：躡腳讓開它要走的路，讓開了就站著憋氣
        const P = [[mon.x, mon.z], ...(mon.path ? mon.path.slice(mon.pk, mon.pk + 8) : [])], dPath = (x, z) => { let best = Math.hypot(x - mon.x, z - mon.z), len = 0; for (let i = 0; i + 1 < P.length && len < 9; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1, t = clamp(((x - ax) * vx + (z - az) * vz) / L2, 0, 1); best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t)); len += Math.sqrt(L2); } return best; };
        if (dPath(p.x, p.z) > 1.6) return { x: p.x, z: p.z, hold: dm < 3.4 }; let bx = p.x, bz = p.z, bs = dPath(p.x, p.z); for (let k = 0; k < 8; k++) { const a = k * 0.7854, x = p.x + Math.sin(a) * 2.4, z = p.z + Math.cos(a) * 2.4; if (!w.pass(Math.floor(x), Math.floor(z)) || !w.clear(p.x, p.z, x, z)) continue; const sc = dPath(x, z); if (sc > bs + 0.2) { bs = sc; bx = x; bz = z; } }
        return bx === p.x && bz === p.z ? { x: p.x, z: p.z, hold: dm < 3.4 } : { x: bx, z: bz, mode: 'sneak', stop: 0.25 };
      } if (hot && dm < 8) { let best = null, bd = 1e9; for (const th of w.things) { if (!th.hide || th.in.length >= th.hide) continue; const d = Math.hypot(th.ux - p.x, th.uz - p.z); if (d < bd && Math.hypot(th.x - mon.x, th.z - mon.z) > d) { bd = d; best = th; } } if (best && bd < 9) { const [ax, az] = w.approach(best, p.x, p.z); return { x: ax, z: az, at: [best.x, best.z], mode: dm < 4 ? 'run' : 'sneak', use: true, want: t => t.k === 'hide', stop: 0.3 }; } } }
    const mode = dm < (mon.state === 'lull' ? 6 : 10) ? 'sneak' : 'walk', use = (th, k) => { const [ax, az] = w.approach(th, p.x, p.z); return { x: ax, z: az, at: [th.x, th.z], mode, use: true, want: t => t.k === k, stop: 0.3 }; }, nearBox = () => { let best = null, bd = 1e9; for (const th of w.things) { if (!th.search || th.used || th.id) continue; const rm = roomOf(th); if ((rm === 'office' && T('dOffice').locked) || rm === 'stair') continue; const d = Math.hypot(th.ux - p.x, th.uz - p.z) + ((th.i * 7 + p.i * 13) % 9); if (d < bd) { bd = d; best = th; } } return best; };
    const dn = st.ps.find(q => q.state === 'down' && Math.hypot(q.x - mon.x, q.z - mon.z) > 6 && (q.i + p.i) % 2 === 0 || (q.state === 'down' && sim.alive().length === 1)); if (dn && (Math.hypot(dn.x - mon.x, dn.z - mon.z) > 7 || mon.state === 'lull') && !hot) return { x: dn.x, z: dn.z, mode, use: true, want: t => t.k === 'revive', stop: 0.9 };
    if (g.lift === 2) return { x: 3 + (p.i % 3), z: 1.6, mode: 'walk' }; if (ch === 1 && g.key) return { x: 28.8, z: 18.2 + (p.i % 3) * 0.8, mode };
    if (ch === 0) { if (!g.power) { if (g.fuses < 3) { const b = nearBox(); return b ? use(b, 'search') : null; } return use(T('fuse'), 'fix'); } if (g.lift === 0) return use(T('lift'), 'call'); return { x: 2.5 + (p.i % 3), z: 3.2, mode: 'sneak' }; }
    if (ch === 1) { if (!g.desk) return use(T('nurseDesk'), 'read'); if (g.cards < 3) { const b = nearBox(); return b ? use(b, 'search') : null; } return use(T('bossDesk'), 'search'); }
    const wait = () => { const s = w.spots.spawn[p.i % 6]; return { x: s.x, z: s.z + 1.5, mode: 'sneak', stop: 1 }; }, first = (x, z) => sim.alive().filter(q => q.state === 'ok').sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] === p; // 第三章：一個人去拿、去送，其他人到電梯廳等（也順便把它引開）
    if (g.box === 0) { const sf = T('safe'); return first(sf.x, sf.z) ? use(sf, 'box') : wait(); }
    if (g.box === 1) { const it = g.boxIt; if (it.held === p.i) return { ...use(T('crypt'), 'place'), mode: 'sneak' }; if (it.held < 0 && first(it.x, it.z)) return Math.hypot(it.x - mon.x, it.z - mon.z) > 7 ? { x: it.x, z: it.z, mode: 'sneak', use: true, want: t => t.k === 'item', stop: 0.6 } : { x: p.x, z: p.z, hold: dm < 3.4 }; return wait(); }
    if (mon.state === 'lured') return wait(); if (g.lift === 0) return use(T('lift'), 'call'); return { x: 2.5 + (p.i % 3), z: 3.2, mode: 'walk' };
  }
  return game;
}
const HINT = { search: '按住 A 翻找', hide: '按 A 躲進去', revive: '按住 A 把隊友救起來', fix: '按住 A 把保險絲裝回去', call: '按住 A 叫電梯', read: '按住 A 查值班表', bell: '按住 A：讓最遠的病房響鈴，把它引過去', box: '按住 A 拿音樂盒', place: '按住 A 把音樂盒放進去', throw: '按 A 丟藥瓶：落地很大聲，可以引開它', put: '按 A 放下音樂盒（放下後還會響一陣子）', item: '按 A 撿起來' };

// 這一款特有的畫面：聽者
function view(V, game) {
  const st = game.st, mon = new Listener(); V.scene.g.add(mon.g); mon.alpha(0); let a = 0;
  return {
    update(dt) { const m = st.mon; a = damp(a, m.vis, m.vis ? 14 : 3.5, dt); mon.alpha(a); mon.place(m.x, m.z, m.face); mon.pose(dt, { speed: m.sp, state: m.state }); },
    tags(list) { const m = st.mon; if (m.state === 'lull') { const [x, y] = V.stage.project(m.x, 1.6, m.z); list.push({ id: 'mon', x, y, name: '睡著了', col: '#9fd0e8', cls: 'ghosty', a: 1 }); } },
    dispose() { mon.dispose(); },
  };
}

// 海報：大廳那段 3D 近景的劇照（怎麼重拍寫在 tools/posters.md）
const ART = `<img alt="" src="${new URL('../assets/posters/hush.jpg', import.meta.url).href}">`;

export default {
  id: 'hush', chars: ['listener'], name: '噤聲', en: 'HUSH', tag: '它看不見，但它聽得到', kind: '合作潛行', min: 1, max: 6, hue: 168, look: 'cold', amb: 'hospital', music: ['hush.calm', 'hush.chase'], art: ART,
  pitch: '廢棄的療養院三樓，停電、電梯卡住。有個東西在走廊上，它的眼睛纏著繃帶，什麼都看不見——你們發出的每一個聲音，都會在黑暗裡盪出一圈波紋，而它正順著波紋走過來。',
  how: ['輕推搖桿是躡腳（沒有聲音）；推到底是走路；按住 B 是跑，很吵。', '它經過身邊時站著別動，按住 B 憋氣。躲進櫃子、床底也一樣要憋氣。', '撿到藥瓶按 A 丟出去，玻璃碎掉的聲音會把它引開。倒地的人要隊友按住 A 救。'],
  chapters: [{ name: '停電', sub: '找到三個保險絲，把電接回去' }, { name: '夜班', sub: '拼回門卡，拿到總鑰匙' }, { name: '安魂曲', sub: '用音樂盒讓它睡著，然後離開' }],
  map: hospital, make, view, scene: { frame: 'team' },
};
