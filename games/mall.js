// 《別眨眼》：合作「一二三木頭人」。打烊的百貨公司裡，假人只在「沒有光照到」的時候動。
// 每個人的手機上有一隻眼睛：撐太久會忍不住眨（手電筒滅一下），站著按 B 可以自己挑時間眨。大家要輪流盯著，另外的人才有空做事。
// 規則全在 make()（不碰畫面）；view() 只畫假人和鐵捲門。
import { Sim, Walker } from '../core/sim.js';
import { mall } from '../maps/mall.js';
import { clamp, damp, angDamp, wrapAng, shuffle } from '../core/util.js';
import { talk, doors, dist, nearest, useThing, lampLit, r2 } from './kit.js';
import { Mannequin } from '../core/actors2.js';
import { Kit, addProp, freeKit } from '../core/props.js';

// 每一章：多久會忍不住眨一次、假人多快、一開始幾尊會動、總共幾尊
const CH = [{ name: '打烊', eye: 12, sp: 2.9, start: 3, total: 6, wake: 14 }, { name: '停電', eye: 10.5, sp: 3.1, start: 5, total: 8, wake: 10 }, { name: '櫥窗', eye: 9.5, sp: 3.25, start: 9, total: 10, wake: 8 }];
const TALL = { mq0: 1, mq1: 1, mq2: 1, mq3: 1 };

function make(env) {
  const ch = env.chapter | 0, C = CH[ch], w = mall(), sim = new Sim(env, w, { canHold: false, stepWalk: 2.6, stepRun: 6 }), st = sim.st, rng = env.rng, n = env.ps.length, { say, toast, fxTo } = talk(sim), TH = id => w.byId[id], cfg = sim.cfg;
  const sp0 = w.spots.spawn; env.ps.forEach((info, i) => Object.assign(sim.add(info, sp0[i % 6].x, sp0[i % 6].z, Math.PI), { eye: 0.6 + rng() * 0.4, blink: 0, near: 0 }));
  const g = (st.g = { ch, keys: 0, gave: false, hold: 0, need: n === 1 ? 22 : 30, tA: 0, tB: 0, hA: false, hB: false, power: false, placed: false, open: false, escaped: 0, taken: 0, intro: 1.2, actT: 16, doneT: 0 }); st.mq = []; st.threat = 0; st.chase = false; st.over = null; st.film = 'mall';
  const lamps = on => { for (const l of w.lamps) if (l.group === 'atrium' || l.group === 'dept' || l.group === 'staff') l.on = on; }, upP = () => st.ps.filter(p => p.state === 'ok');

  // ── 假人 ──
  const spots = shuffle(rng, w.spots.mq.filter(s => Math.hypot(s.x - 24.5, s.z - 17) > 7 && !(ch === 2 && Math.hypot(s.x - 36.5, s.z - 23.5) < 1.5))); const kN = [0.45, 0.6, 0.8, 1, 1.1, 1.2][Math.min(6, n) - 1], total = Math.max(3, Math.round(C.total * kN)), start = Math.max(1, Math.round(C.start * kN)); let picks = spots.slice(0, total); // 假人的數量照人數調
  if (ch === 2 && !picks.some(s => s.char === 'mq3')) { const k = spots.find(s => s.char === 'mq3'); if (k) picks[picks.length - 1] = k; } // 最後一章一定有一尊小的
  picks.forEach((s, i) => st.mq.push(Object.assign(new Walker(w, s.x, s.z, 0.3), { id: i + 1, char: s.char, tall: TALL[s.char], face: s.face, pose: [0, 1, 0, 6][i % 4], mir: i % 2 === 1, active: i < start, two: ch === 2 && s.char === 'mq3', state: 'still', tgt: -1, wait: 1 + rng() * 2, think: 0, moved: 0, cool: 0, ever: false, seen: false, mob: true })));
  // 有幾個人的光照著這個位置
  function watchers(x, z, skip = null) { let k = 0; for (const p of st.ps) { if (p === skip || p.state !== 'ok' || !p.light) continue; const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > cfg.lightRange) continue; if (d > cfg.glow && Math.abs(wrapAng(Math.atan2(dx, dz) - p.face)) > cfg.lightHalf + 0.05) continue; if (w.los(p.x, p.z, x, z)) k++; } return k; }
  const held = (m, skip) => watchers(m.x, m.z, skip) >= (m.two ? 2 : 1) || !!lampLit(w, m.x, m.z, 0.5), poseAt = d => (d > 6 ? 2 : d > 3.2 ? 3 : d > 1.7 ? 4 : 5);
  function wake(k = 1) { for (const m of shuffle(rng, st.mq.filter(q => !q.active))) { if (k-- <= 0) break; m.active = true; m.wait = 1; } }
  function take(m, p) {
    if (p.safe > 0) return; if (p.carry) dropCrate(p); sim.down(p, 'mq'); p.frozen = true; p.light = false; p.blink = 0; g.taken++; m.pose = 5; m.cool = 3.5; m.state = 'still'; m.sp = 0; m.tgt = -1; m.face = Math.atan2(p.x - m.x, p.z - m.z);
    sim.ev('taken', { p: p.i, x: p.x, z: p.z, mx: m.x, mz: m.z }); toast(`${p.name} 被換掉了`, 'bad');
  }
  function stepMq(m, dt) {
    m.cool = Math.max(0, m.cool - dt); const seen = (m.seen = held(m)); if (!m.active) return;
    if (seen) { if (m.state === 'move') { m.state = 'still'; m.sp = 0; const tp = st.ps[m.tgt]; if (tp) m.pose = poseAt(dist(m, tp)); sim.ev('mqStop', { x: m.x, z: m.z }); } m.wait = 0.2 + rng() * 0.15; return; }
    if (m.wait > 0) { m.wait -= dt; return; } if (m.cool > 0) return;
    m.think -= dt; if (m.think <= 0 || m.tgt < 0) { m.think = 0.8; let best = null, bd = 1e9; for (const p of st.ps) { if (p.state !== 'ok') continue; const d = dist(m, p) * (p.light ? 1 : 0.7); if (d < bd) { bd = d; best = p; } } m.tgt = best ? best.i : -1; }
    const tp = st.ps[m.tgt]; if (!tp || tp.state !== 'ok') { m.tgt = -1; m.sp = 0; return; } const d = dist(m, tp); if (d < 0.85 && w.los(m.x, m.z, tp.x, tp.z)) { take(m, tp); return; }
    if (m.state !== 'move') { m.state = 'move'; m.ever = true; sim.ev('mqMove', { x: m.x, z: m.z }); }
    m.aim(tp.x, tp.z); m.go(dt, C.sp * (m.two ? 1.12 : 1)); m.moved += m.sp * dt; if (m.moved > 0.45) { m.moved = 0; m.pose = poseAt(d); m.mir = rng() < 0.5; } m.face = Math.atan2(tp.x - m.x, tp.z - m.z); // 永遠正對著它要抓的那個人
  }

  // ── 互動 ──
  const crate = ch === 2 ? sim.item('crate', 15.5, 23.2, { fwd: 0.8 }) : null;
  function dropCrate(p) { if (!p.carry || !crate) return; crate.held = -1; [crate.x, crate.z] = w.free(p.x + Math.sin(p.face) * 0.8, p.z + Math.cos(p.face) * 0.8, 2); p.carry = null; p.slow = 1; }
  function blink(p, forced) { if (p.blink > 0 || p.state !== 'ok') return; p.blink = forced ? 0.6 : 0.35; sim.ev('blink', { p: p.i, forced: forced ? 1 : 0 }); }
  const brHold = id => ({ k: 'hold', label: '按住', hold: 9999, ok: () => !g.power, tick: () => { g['h' + id] = true; } });
  sim.on.thing = (p, th) => {
    if (th.k === 'till') return ch === 0 && !th.used ? undefined : null;
    if (th.id === 'gdesk') return ch !== 0 || g.gave ? null : g.keys >= 3 ? { k: 'give', label: '交', hold: 2, fn: () => { g.gave = true; g.doneT = 4; sim.ev('sfx', { n: 'pick', x: th.x, z: th.z }); say('警衛的椅子是空的。監視器上，每一層樓的假人都不在原來的位置。'); sim.ev('obj'); } } : { k: 'no', label: '', hint: `鑰匙還差 ${3 - g.keys} 把：在各櫃的收銀台` };
    if (th.id === 'brA' || th.id === 'brB') return ch === 1 && !g.power ? brHold(th.id === 'brA' ? 'A' : 'B') : null;
    if (th.id === 'home1') return ch === 2 && p.carry && !g.placed ? { k: 'place', label: '放回去', hold: 2.5, fn: place } : null;
    if (th.id === 'shutterSw') return ch === 2 && !g.open ? (g.placed ? { k: 'open', label: '開門', hold: 3, fn: () => { g.open = true; sim.ev('open', { x: 41, z: 24.5 }); toast('鐵捲門開了', 'good'); sim.ev('obj'); } } : { k: 'no', label: '', hint: '先把一號放回櫥窗' }) : null;
    return null; // 這一款沒有地方可以躲
  };
  sim.on.loot = (p, th, loot) => { if (loot === 'mkey') { g.keys++; p.stat.keys = (p.stat.keys || 0) + 1; sim.ev('pick', { p: p.i, what: 'mkey', x: th.x, z: th.z }); toast(`收銀台鑰匙 ${g.keys} / 3`, 'good'); wake(1); if (g.keys === 3) say('三把都找到了。交回警衛室，就可以下班了。'); sim.ev('obj'); } else sim.ev('sfx', { n: 'empty', x: th.x, z: th.z, v: 0.5 }); };
  sim.on.item = (p, it) => (it !== crate ? undefined : it.held >= 0 || g.placed ? null : { k: 'push', label: '推', it, fn: () => { crate.held = p.i; p.carry = { k: 'crate', heavy: true, pose: true }; p.slow = 0.66; fxTo(p, 'note', '推著箱子的人沒有光：要靠別人幫你看'); sim.ev('obj'); } });
  sim.on.free = p => (p.carry ? { k: 'put', label: '放下', fn: () => dropCrate(p) } : null);
  sim.on.revive = (p, o) => ({ k: 'revive', label: '救', hold: 2.6, o }); sim.on.revived = p => { p.frozen = false; p.light = true; p.eye = 1; };
  sim.on.b = (p, down) => { if (down && Math.hypot(p.an.x, p.an.y) < 0.3) blink(p, false); };
  function place(p) { g.placed = true; crate.gone = true; p.carry = null; p.slow = 1; p.stat.obj = 1; for (const m of st.mq) { m.active = false; m.state = 'still'; m.sp = 0; } const home = TH('home1'); st.mq.push(Object.assign(new Walker(w, home.x, home.z, 0.3), { id: 99, char: 'mq2', tall: 1, face: Math.PI, pose: 0, mir: false, active: false, two: false, state: 'still', seen: true, mob: true, cool: 0 })); sim.ev('placed', { x: home.x, z: home.z }); say('它站回原來的位置。其他的，都不動了。'); sim.ev('obj'); }

  // ── 開場佈置 ──
  if (ch === 0) { const tills = shuffle(rng, w.things.filter(t => t.k === 'till')); tills.forEach((t, i) => { t.loot = i < 3 ? 'mkey' : null; }); }
  if (ch === 1) lamps(false);
  if (ch === 2) { for (const l of w.lamps) if (l.group === 'dept') l.on = false; }
  const INTRO = ['打烊了。把三個收銀台的鑰匙收齊，交回警衛室。', '停電了。配電箱有兩個：員工通道一個、倉庫一個，要兩邊同時按住。', '倉庫裡那口箱子，裝的是這層樓的第一尊假人。把它推回大門的櫥窗。'][ch];
  sim.ev('obj');

  function finish(win) {
    for (const p of st.ps) if (win && p.state === 'ok') p.state = 'gone'; const lost = st.ps.filter(p => p.frozen).length;
    st.over = { win, title: win ? ['下班了', '電來了', '打烊'][ch] : '全員被換掉', sub: win ? (lost ? `有 ${lost} 個人留在櫥窗裡` : ['明天還要上班', '燈亮的時候，每一尊都換了位置', '沒有人留在裡面'][ch]) : '櫥窗裡多了幾尊新的假人', rows: st.ps.map(p => ({ name: p.name, col: p.col, cells: [p.stat.downs || 0, p.stat.saves || 0, p.stat.blinks || 0] })), head: ['被換掉', '救人', '眨眼'] }; sim.ev(win ? 'win' : 'lose');
  }

  const game = {
    sim, st, world: w,
    update(dt) {
      if (st.over) return; g.hA = g.hB = false; sim.step(dt); const up = upP();
      if (g.intro > 0 && (g.intro -= dt) <= 0) say(INTRO, '', 6);
      doors(sim, dt, [...up, ...st.mq.filter(m => m.state === 'move')], 0);
      // 眼睛：撐到底就眨；推箱子的人騰不出手拿手電筒
      for (const p of st.ps) {
        if (p.state !== 'ok') { p.light = false; continue; } if (p.blink > 0) { if ((p.blink -= dt) <= 0) p.eye = 1; } else if ((p.eye -= (dt / C.eye) * (p.near > 0.5 ? 1.25 : 1)) <= 0) { p.eye = 0; p.stat.blinks = (p.stat.blinks || 0) + 1; blink(p, true); }
        p.light = p.blink <= 0 && !p.carry; if (p.act && p.act.t.k === 'hold') { const m = Math.hypot(p.an.x, p.an.y); if (m > 0.1) p.face = angDamp(p.face, Math.atan2(p.an.x, -p.an.y), 8, dt); } // 按著配電箱的時候輕推搖桿可以轉身照別的方向
      }
      for (const m of st.mq) stepMq(m, dt);
      if (!g.placed && !g.power && !g.gave) { g.actT -= dt; if (g.actT <= 0) { g.actT = C.wake; wake(1); } }
      // 各章的進度
      if (ch === 0 && g.doneT > 0 && (g.doneT -= dt) <= 0) return finish(true);
      if (ch === 1 && !g.power) {
        if (n === 1) { if (g.hA && g.tA < g.need / 2) g.tA += dt; if (g.hB && g.tB < g.need / 2) g.tB += dt; g.hold = g.tA + g.tB; } else if (g.hA && g.hB) g.hold += dt;
        if (g.hold >= g.need) { g.power = true; lamps(true); for (const m of st.mq) { m.active = false; m.sp = 0; m.state = 'still'; m.pose = 3; m.face = Math.atan2(24 - m.x, 15 - m.z); } g.doneT = 4.5; sim.ev('power', { x: 24, z: 15 }); say('燈亮了。每一尊都換了位置，全部面向這裡。'); sim.ev('obj'); }
      }
      if (ch === 1 && g.doneT > 0 && (g.doneT -= dt) <= 0) return finish(true);
      if (ch === 2 && g.open) { for (const p of up) if (p.z > 23.9 && p.x > 38.8 && p.x < 43.2) { p.state = 'gone'; g.escaped++; p.stat.esc = 1; sim.ev('escape', { p: p.i, x: p.x, z: p.z }); } if (!st.ps.some(p => p.state === 'ok')) return finish(g.escaped > 0); }
      let thr = 0; for (const p of st.ps) { let near = 0; for (const m of st.mq) if (m.active && m.ever) near = Math.max(near, clamp(1 - dist(p, m) / 8, 0, 1)); p.near = near; if (p.state === 'ok') thr = Math.max(thr, near); } st.threat = thr; st.chase = thr > 0.75;
      if (!st.ps.some(p => p.state === 'ok')) finish(false);
    },
    press(hp, b, down) { const p = hp.sp; if (p) sim.press(p, b, down); },
    bot(hp, dt) { const p = hp.sp; if (!p) return; const goal = botGoal(p, dt); sim.bot(p, dt, goal); if (goal?.turn != null && p.act) { p.an.x = Math.sin(goal.turn) * 0.2; p.an.y = -Math.cos(goal.turn) * 0.2; } },
    pad(hp) {
      const p = hp.sp; if (!p) return { mode: 'wait', text: '下一章加入' }; if (p.state === 'gone') return { mode: 'wait', big: '逃', text: '你出去了' }; if (p.frozen) return { mode: 'play', a: '', b: '', tone: 'frozen', note: '你變成假人了：等隊友照著你、把你救回來', panel: { k: 'eye', key: 'e' } };
      const t = p.act ? p.act.t : p.tgt, mv = Math.hypot(p.an.x, p.an.y) > 0.3; return { mode: 'play', a: p.act ? '…' : t?.label || '', b: mv ? '跑' : '眨眼', tone: p.near > 0.7 ? 'danger' : '', note: t?.hint || HINT[t?.k] || (p.carry ? '推著箱子：你沒有光。按 A 可以先放下' : '手電筒照著的假人不會動。站著按 B 可以自己挑時間眨眼'), panel: { k: 'eye', key: 'e' } };
    },
    pv(hp) { const p = hp.sp; if (!p) return null; return { hb: r2(p.near || 0), eye: r2(p.frozen ? 0 : p.eye), shut: p.blink > 0 || p.frozen ? 1 : 0, lx: r2(Math.sin(p.face)), sm: p.carry ? '推著箱子：沒有光' : '' }; },
    hud() {
      const o = []; if (ch === 0) o.push({ t: `找收銀台的鑰匙（${g.keys} / 3）：女裝、童裝、男裝、寢具、珠寶`, done: g.keys >= 3, now: g.keys < 3 }, { t: '把鑰匙交回警衛室', done: g.gave, now: g.keys >= 3 });
      if (ch === 1) o.push({ t: n === 1 ? `兩個配電箱各按住一陣子（${Math.round((g.hold / g.need) * 100)}%）` : `兩個配電箱同時按住（${Math.round((g.hold / g.need) * 100)}%）：員工通道${g.hA ? ' ✓' : ''}、倉庫${g.hB ? ' ✓' : ''}`, done: g.power, now: !g.power });
      if (ch === 2) o.push({ t: '到倉庫，把箱子推到大門的櫥窗', done: g.placed, now: !g.placed }, { t: '打開鐵捲門', done: g.open, now: g.placed && !g.open }, { t: '出去', now: g.open });
      const fr = st.ps.filter(p => p.frozen).length; return { film: '別眨眼', chapter: `第${'一二三'[ch]}章　${C.name}`, obj: o, top: [{ k: '被換掉', v: `${fr} / ${st.ps.length}`, tone: fr ? 'bad' : '' }, ...(ch === 2 ? [{ k: '出去', v: `${g.escaped} / ${st.ps.length}`, tone: g.escaped ? 'good' : '' }] : [])] };
    },
    cards() { return st.ps.map(p => ({ name: p.name, col: p.col, st: p.frozen ? '假人' : p.state === 'gone' ? '出去了' : p.blink > 0 ? '眨眼' : p.carry ? '推箱子' : p.act ? '忙' : '', dim: p.state !== 'ok', bars: [{ k: '眼', v: p.frozen ? 0 : p.eye, tone: p.eye < 0.25 ? 'bad' : 'breath' }] })); },
  };

  // ── 電腦玩家 ──
  // 大原則：手上有事的人（跑腿的）只在假人貼得很近時才回頭照；其他人跟著他、負責盯
  const closest = (x, z, ok) => upP().filter(p => !ok || ok(p)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
  function botGoal(p, dt) {
    if (p.state !== 'ok') return null; const b = (p.mb ||= { stare: 0, run: 0 }); b.stare -= dt; b.run -= dt;
    const thr = nearest(st.mq.filter(m => m.active && m.ever && m.cool <= 0), p, m => dist(m, p) < 7 && w.los(p.x, p.z, m.x, m.z)), dT = thr ? dist(thr, p) : 99, covered = thr && held(thr, p), lookAt = thr && Math.atan2(thr.x - p.x, thr.z - p.z);
    if (p.eye < 0.3 && p.blink <= 0 && (!thr || dT > 4.5 || covered)) blink(p, false);
    // 這一章要做的事，和誰負責做
    let job = null, mine = false;
    if (ch === 0) { const th = g.keys < 3 ? nearest(w.things.filter(t => t.k === 'till' && !t.used).map(t => ({ t, x: t.ux, z: t.uz })), closest(24, 14) || p)?.t : TH('gdesk'); if (th) { mine = closest(th.ux, th.uz) === p; job = useThing(w, p, th, g.keys < 3 ? 'search' : 'give'); } }
    else if (ch === 1) { const A = TH('brA'), B = TH('brB'), a = closest(A.ux, A.uz), bb = closest(B.ux, B.uz, q => q !== a) || a; if (p === a && !(n === 1 && g.tA >= g.need / 2)) { mine = true; job = { ...useThing(w, p, A, 'hold'), turn: -2.2 }; } else if (p === bb && (n > 1 || g.tA >= g.need / 2)) { mine = true; job = { ...useThing(w, p, B, 'hold'), turn: 2.2 }; } else { const h = dist(p, a) < dist(p, bb) ? a : bb; job = { x: h.x + (h === a ? -1.6 : 1.6), z: h.z - 0.6, mode: 'walk', stop: 0.8 }; } }
    else if (!g.placed) { if (p.carry) { mine = true; job = useThing(w, p, TH('home1'), 'place'); } else if (crate.held < 0 && closest(crate.x, crate.z) === p) { mine = true; job = { x: crate.x, z: crate.z, mode: 'walk', use: true, want: t => t.k === 'push', stop: 0.6 }; } else { const h = st.ps[crate.held] || crate; job = { x: h.x - 1.5 + (p.i % 3) * 1.2, z: h.z + (p.i % 2 ? 1.4 : -1.4), mode: 'walk', stop: 0.8 }; } }
    else if (!g.open) { const th = TH('shutterSw'); mine = closest(th.ux, th.uz) === p; job = mine ? useThing(w, p, th, 'open') : { x: 41, z: 22.5, mode: 'walk', stop: 1 }; } else return { x: 41, z: 24.6, mode: 'run', stop: 0.1 };
    // 救人：不是跑腿的那個去
    const fz = st.ps.find(q => q.frozen && closest(q.x, q.z, o => !o.carry && (upP().length === 1 || o !== closest(job?.x ?? q.x, job?.z ?? q.z))) === p), act = fz ? { x: fz.x, z: fz.z, mode: 'walk', use: true, want: t => t.k === 'revive', stop: 0.9 } : job, busy = mine || !!fz; // 救人：不是跑腿的那個去
    if (!thr || covered) { b.st = 0; return act; } // 沒有威脅、或已經有別人照著
    if (busy && p.act && p.act.t.k === 'hold' && (dT > 1.6 || held(thr))) return { ...act, turn: lookAt }; // 按著配電箱的人：轉身用光把它定在原地，不放手
    if (b.run > 0) return { ...act, mode: 'run' };
    // 手上有事的人：貼到 2.4 公尺內才回頭照一下（照住它就停了），然後用跑的拉開。其他人：站住、一直照著它
    if ((busy ? dT < 2.4 : dT < 6.5) || b.stare > 0) {
      if (p.carry) dropCrate(p); if (p.act) { p.act = null; p.an.a = false; } b.st = (b.st || 0) + dt;
      if (busy) { if (b.stare <= 0) b.stare = 0.7; if (b.stare < 0.1) { b.run = 2.2; b.stare = 0; } } else if (b.st > 5 && (upP().length === 1 || st.ps.some(q => q.frozen))) { b.st = 0; b.run = 2.5; } // 盯太久、又沒有別人能動：先跑開再說
      return { x: p.x, z: p.z, face: lookAt, stop: 9 };
    }
    return act;
  }
  return game;
}
const HINT = { revive: '按住 A 把同伴救回來', search: '按住 A 翻收銀台', give: '按住 A 把鑰匙交出去', hold: '按住 A 不要放。輕推搖桿可以轉身，用手電筒看著門口', push: '按 A 推箱子（推的時候你沒有光）', place: '按住 A 把它放回櫥窗', open: '按住 A 開鐵捲門' };

// 這一款特有的畫面：假人（只會換姿勢，不會「動」）、鐵捲門
function view(V, game) {
  const st = game.st, g = st.g, w = game.world, figs = new Map(); let shY = 0;
  const kit = new Kit(), th = w.byId.shutter; addProp(kit, th, V.scene.map.thingM(th)); const sh = kit.build(V.scene.mats); V.scene.g.add(sh);
  return {
    sync: () => ({ ringK: 0.5 }),
    update(dt) {
      for (const m of st.mq) { let f = figs.get(m.id); if (!f) { f = new Mannequin({ char: m.char, tall: m.tall, pose: m.pose }); V.scene.g.add(f.g); figs.set(m.id, f); } f.place(m.x, m.z, m.face); f.set(m.pose, m.mir); }
      shY = damp(shY, g.open ? 1.35 : 0, 2.5, dt); sh.position.y = shY;
    },
    onEv(e, H) {
      if (e.k === 'mqMove') H.P('scrape', { p: 0.85 + Math.random() * 0.4, v: 0.7 }); else if (e.k === 'mqStop') H.P('crack', { v: 0.35, p: 0.8 + Math.random() * 0.3 });
      else if (e.k === 'taken') { H.killcam?.(e.x, e.z, 1.0, e.mx, e.mz); H.P('crack', { v: 1.2 }); H.audio.play('sting'); H.hud.scare('mq'); H.fxTo(e.p, 'scare', '你被換掉了'); H.stage?.glitch(0.8); H.stage?.dir.shake(0.6); }
      else if (e.k === 'blink') { if (e.forced) H.fxTo(e.p, 'note', '忍不住眨了'); } else if (e.k === 'placed') { H.audio.play('stingSoft'); H.P('bell', { p: 0.7, v: 0.6 }); H.stage?.flash(0.4, [0.9, 0.95, 1]); }
      else if (e.k === 'open') { H.P('rumble'); H.P('ding', { d: 0.5 }); } else if (e.k === 'escape') H.P('pick', { p: 1.3 });
    },
    dispose() { for (const f of figs.values()) f.dispose(); freeKit(sh); },
  };
}

const ART = `<img alt="" src="${new URL('../assets/posters/mall.jpg', import.meta.url).href}">`;
export default {
  id: 'mall', chars: ['mq0', 'mq1', 'mq2', 'mq3'], name: '別眨眼', en: "DON'T BLINK", tag: '你看著的時候，它不會動', kind: '合作．盯著它', unit: '章', min: 1, max: 6, hue: 38, look: 'warm', amb: 'mall', music: ['mall.calm', 'mall.near'], art: ART,
  pitch: '百貨公司打烊之後，三樓的假人會換位置。手電筒照著的時候它們一動也不動；光一移開，再照回來，它已經在你背後，手舉在你臉的高度。而每個人的眼睛，都有撐不住要眨的時候。',
  how: ['手電筒（或亮著的燈）照到的假人不會動。沒照到的，會朝最近的人走過來。', '手機上那隻眼睛撐到底，你會忍不住眨眼，手電筒滅 0.6 秒。站著按 B 可以自己挑時間眨。', '被碰到就變成假人。隊友用光照著你、按住 A 可以救回來。'],
  chapters: [{ name: '打烊', sub: '收齊三把收銀台鑰匙，交回警衛室' }, { name: '停電', sub: '兩個配電箱，要兩邊同時按住', lines: ['整層樓的燈都滅了，只剩你們的手電筒。', '配電箱一個在員工通道、一個在倉庫：要分頭去，兩邊同時按住。', '按著配電箱的時候輕推搖桿可以轉身，用光守住門口。'] }, { name: '櫥窗', sub: '把第一尊假人推回它原本站的地方', lines: ['推箱子的人騰不出手拿手電筒：他是瞎的，要靠其他人盯。', '童裝部那一尊小的，要兩道光同時照著才停得住。', '它站回櫥窗，其他的才會停。然後開門出去。'] }],
  map: mall, make, view, scene: { frame: 'team' },
};
