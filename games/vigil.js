// 《守靈》：合作守夜。靈堂裡有幾條守則：腳尾燈不能滅、香不能斷、門要閂好、貓不能靠近棺木。每一條都會自己壞掉，同時顧不過來的時候「煞氣」就往上漲——漲滿，她就坐起來了。
// 她起來之後要把壞掉的守則全部補回來，再敲磬請她回去。撐到天亮。
// 規則全在 make()（不碰畫面）；view() 畫往生者、三扇對外的門、貓。
import * as T from '../vendor/three-kit.js';
import { Sim, Walker } from '../core/sim.js';
import { parlor } from '../maps/parlor.js';
import { clamp, damp, pick } from '../core/util.js';
import { talk, doors, sees, dist, useThing, fleeSpot, hideSpot, r2 } from './kit.js';
import { Wraith } from '../core/actors.js';
import { layCorpse } from '../core/actors2.js';

// 每一夜：多長（秒）、燈和香各撐多久、門多久被吹開一次、貓、跳電、叫名字多久來一次、子時在整夜的幾成（頭七才有）、她走多快
const CH = [
  { name: '第一夜', T: 200, lamp: 62, inc: 46, door: [18, 30], cat: null, trip: null, call: null, zi: 0, sp: 1.7 },
  { name: '第三夜', T: 250, lamp: 56, inc: 42, door: [17, 28], cat: [32, 48], trip: [50, 80], call: null, zi: 0, sp: 2.0 },
  { name: '頭七', T: 300, lamp: 50, inc: 38, door: [15, 25], cat: [28, 42], trip: [45, 75], call: [26, 40], zi: 0.45, sp: 2.2 },
];
const NAME = { lamp: '腳尾燈', inc: '香', cat: '貓', power: '電' }, DOOR_T = 14, pct = v => Math.round(v * 100) + '%';

function make(env) {
  const ch = env.chapter | 0, C = CH[ch], w = parlor(), sim = new Sim(env, w, { canHold: false, stepWalk: 2.8, stepRun: 6.5 }), st = sim.st, rng = env.rng, n = env.ps.length, { say, toast, fxTo } = talk(sim), TH = id => w.byId[id];
  const sp0 = w.spots.spawn; env.ps.forEach((info, i) => sim.add(info, sp0[i % 6].x, sp0[i % 6].z, 0));
  const kN = [1.8, 1.35, 1.15, 1, 0.9, 0.8][Math.min(6, n) - 1], slow = n === 1 ? 1.35 : 1, iv = r => (r[0] + rng() * (r[1] - r[0])) * kN; // 人越多，事情來得越密；一個人守的時候燈和香也燒得慢一點
  const g = (st.g = { ch, charm: n === 1 ? 2 : n === 2 ? 1 : 0, t: 0, T: C.T, lamp: 1, inc: 0.9, sha: 0.08, power: true, risen: false, laid: 0, zi: C.zi ? 0 : 2, calm: 10, bowlCd: 0, nDoor: iv(C.door) * 0.6, nCat: C.cat ? iv(C.cat) : 1e9, nTrip: C.trip ? iv(C.trip) : 1e9, nCall: C.call ? iv(C.call) : 1e9, call: null, intro: 1.2, fixes: 0, wLamp: false, wInc: false, risenT: 0 });
  const D = (st.doors = ['dFront', 'dSide', 'dBack'].map(id => ({ id, th: TH(id), name: TH(id).name, open: false, t: 0 }))); st.cat = null; st.threat = 0; st.chase = false; st.over = null; st.film = 'vigil';
  const cof = TH('coffin'), home = { x: cof.x, z: cof.z + 0.74 }, side = { x: cof.x + 0.95, z: cof.z + 0.3 }, fl = TH('footLamp'), il = TH('incLamp'), lampsMain = on => { for (const l of w.lamps) if (l.group === 'main') l.on = on; };
  const mon = (st.mon = Object.assign(new Walker(w, home.x, home.z, 0.3), { state: 'lie', u: 0, t: 0, tgt: -1, look: null, mob: true, think: 0, face: 0, noLay: 0, wait: 0, sawHide: -1, sat: false, wp: null }));
  // 現在哪幾條守則是壞的
  const bad = () => { const b = []; if (g.lamp <= 0) b.push('lamp'); if (g.inc <= 0) b.push('inc'); for (const d of D) if (d.open) b.push(d.id); if (st.cat) b.push('cat'); if (!g.power) b.push('power'); return b; }, names = b => b.map(k => NAME[k] || D.find(d => d.id === k)?.name).join('、');
  const done = (p, text) => { p.stat.fix = (p.stat.fix || 0) + 1; g.fixes++; toast(text, 'good'); sim.ev('obj'); };

  // ── 她 ──
  function rise(why) { if (g.risen) { if (why === 'zi') mon.noLay = 25; return; } g.risen = true; g.risenT = 0; g.sha = 1; mon.state = 'rise'; mon.t = 0; mon.noLay = why === 'zi' ? 25 : 5; mon.look = null; mon.tgt = -1; sim.ev('rise', { x: home.x, z: home.z, why }); say(why === 'cat' ? '貓跳過去了。' : why === 'zi' ? '子時到了。她回來看看。' : '守則破了。她起來了。'); sim.ev('obj'); }
  function strike(p) {
    if (g.charm > 0 && !st.ps.some(q => q !== p && (q.state === 'ok' || q.state === 'hide'))) { g.charm--; mon.wait = 4.5; mon.tgt = -1; mon.look = null; p.safe = 6; if (p.state === 'hide') sim.unhide(p, true); sim.ev('charm', { p: p.i, left: g.charm }); toast(`平安符燒掉了（剩 ${g.charm} 張）`, 'bad'); return; } // 只剩最後一個人的時候，平安符替他擋一次
    if (p.state === 'hide') sim.unhide(p, true); sim.down(p, 'sha'); mon.tgt = -1; mon.look = null; mon.wait = 1.6; mon.face = Math.atan2(p.x - mon.x, p.z - mon.z); sim.ev('struck', { p: p.i, x: p.x, z: p.z, mx: mon.x, mz: mon.z }); toast(`${p.name} 被煞到了`, 'bad'); }
  function stepMon(dt) {
    mon.t += dt; const s = mon.state;
    if (s === 'lie') { mon.sp = 0; mon.u = damp(mon.u, g.sha > 0.8 ? 1 : g.sha > 0.55 ? 0.2 : 0, g.sha > 0.8 ? 9 : 3, dt); if (g.sha > 0.8 && !mon.sat) { mon.sat = true; sim.ev('sit', { x: home.x, z: home.z }); toast('她坐起來了', 'bad'); } if (g.sha < 0.7) mon.sat = false; if (g.sha >= 1) rise('rule'); return; }
    if (s === 'rise') { mon.u = damp(mon.u, 1, 9, dt); if (mon.t > 1.7) { mon.state = 'hunt'; mon.x = side.x; mon.z = side.z; mon.face = 0; mon.path = null; mon.t = 0; sim.ev('up', { x: mon.x, z: mon.z }); } return; }
    if (s === 'back') { mon.aim(side.x, side.z); if (mon.go(dt, C.sp * 0.9) || mon.t > 16) { mon.state = 'lay'; mon.t = 0; mon.x = home.x; mon.z = home.z; mon.face = 0; mon.sp = 0; mon.u = 1; sim.ev('up', { x: mon.x, z: mon.z }); } return; }
    if (s === 'lay') { mon.u = damp(mon.u, 0, 4, dt); if (mon.t > 1.6) { mon.state = 'lie'; mon.u = 0; g.risen = false; g.sha = 0.3; g.calm = 10; mon.sat = false; g.laid++; sim.ev('laid'); say('她躺回去了。天還沒亮。'); sim.ev('obj'); } return; }
    // 起來了：看得到誰就走向誰；看不到，就去最後看到人的地方，再不然到處找
    g.risenT += dt; mon.noLay = Math.max(0, mon.noLay - dt); if (mon.wait > 0) { mon.wait -= dt; mon.sp = damp(mon.sp, 0, 8, dt); return; }
    mon.think -= dt; if (mon.think <= 0) { mon.think = 0.3; let best = null, bd = 1e9; for (const p of st.ps) { if (p.state !== 'ok') continue; const d = dist(mon, p); if (d < bd && (sees(w, mon, p, 10, 1.4) || (d < 3.2 && w.los(mon.x, mon.z, p.x, p.z)))) { bd = d; best = p; } } if (best) { mon.tgt = best.i; mon.look = { x: best.x, z: best.z, t: st.t }; } else mon.tgt = -1; }
    const tp = mon.tgt >= 0 ? st.ps[mon.tgt] : null;
    if (tp && tp.state === 'ok') { if (dist(mon, tp) < 0.85 && tp.safe <= 0 && w.los(mon.x, mon.z, tp.x, tp.z)) return strike(tp); mon.aim(tp.x, tp.z); mon.go(dt, C.sp); return; }
    if (mon.look && st.t - mon.look.t < 8) { mon.aim(mon.look.x, mon.look.z); if (mon.go(dt, C.sp * 0.85)) { const hs = w.things.find(th => th.hide && th.in.length && th.i === mon.sawHide && Math.hypot(th.x - mon.x, th.z - mon.z) < 2.2); mon.look = null; mon.sawHide = -1; if (hs) { sim.ev('rip', { th: hs.i, x: hs.x, z: hs.z }); return strike(st.ps[hs.in[0]]); } } return; }
    // 起來太久沒人理她：開始一個一個翻躲人的地方
    if (g.risenT > 25 && !mon.wp) { const hs = w.things.filter(th => th.hide && th.in.length); if (hs.length) { const t = hs.sort((a, b) => dist(a, mon) - dist(b, mon))[0]; mon.look = { x: t.ux, z: t.uz, t: st.t }; mon.sawHide = t.i; return; } }
    if (!mon.wp || mon.go(dt, C.sp * 0.65)) { mon.wp = pick(rng, w.spots.patrol); mon.aim(mon.wp.x, mon.wp.z); }
  }
  sim.on.hide = (p, th) => { if (g.risen && mon.state === 'hunt' && dist(mon, p) < 9 && w.los(mon.x, mon.z, p.hx ?? p.x, p.hz ?? p.z)) { mon.sawHide = th.i; mon.look = { x: th.ux, z: th.uz, t: st.t }; } };
  function ring(p) {
    const bw = TH('bowl'); sim.ev('bowl', { x: bw.x, z: bw.z });
    if (!g.risen || mon.state !== 'hunt') { if (!g.risen && g.bowlCd <= 0) { g.bowlCd = 40; g.sha = Math.max(0.05, g.sha - 0.2); fxTo(p, 'good', '磬聲讓靈堂靜了一點'); } return; }
    const b = bad(); if (b.length) { fxTo(p, 'hit', '守則還沒補齊：' + names(b)); mon.look = { x: p.x, z: p.z, t: st.t }; return; } if (mon.noLay > 0) { fxTo(p, 'hit', '她還不肯走'); mon.look = { x: p.x, z: p.z, t: st.t }; return; }
    mon.state = 'back'; mon.t = 0; mon.tgt = -1; mon.path = null; p.stat.fix = (p.stat.fix || 0) + 1; toast('磬響了：她往回走', 'good'); sim.ev('obj');
  }

  // ── 互動 ──
  sim.on.thing = (p, th) => {
    if (th.id === 'oilbox') return p.inv.oil ? null : { k: 'oil', label: '拿油', hold: 0.8, fn: () => { p.inv.oil = 1; sim.ev('pick', { p: p.i, what: 'oil', x: th.x, z: th.z }); } };
    if (th.id === 'lamp') return g.lamp > 0.85 ? null : p.inv.oil ? { k: 'fill', label: '添油', hold: 1.8, fn: () => { g.lamp = 1; g.wLamp = false; p.inv.oil = 0; sim.ev('sfx', { n: 'fire', x: th.x, z: th.z }); done(p, '腳尾燈添滿了'); } } : { k: 'no', label: '', hint: '燈油在辦公室的櫃子裡' };
    if (th.id === 'altar') return g.inc > 0.85 ? null : { k: 'incense', label: '上香', hold: 2.4, fn: () => { g.inc = 1; g.wInc = false; sim.ev('sfx', { n: 'fire', x: th.x, z: th.z, p: 1.4, v: 0.6 }); done(p, '香續上了'); } };
    if (th.id === 'breaker') return g.power ? null : { k: 'fix', label: '復電', hold: 2, fn: () => { g.power = true; lampsMain(true); sim.ev('power', { x: th.x, z: th.z }); done(p, '電來了'); } };
    if (th.id === 'bowl') return { k: 'bowl', label: '敲磬', hold: 1.4, fn: () => ring(p) };
    const d = D.find(q => q.th === th); if (d) return d.open ? { k: 'latch', label: '閂門', hold: 1.5, fn: () => { d.open = false; d.t = 0; sim.ev('xshut', { id: d.id, x: th.x, z: th.z }); done(p, `${d.name}閂上了`); } } : null;
    return th.search ? null : undefined; // 能躲的地方照預設
  };
  const INTRO = ['守靈的規矩：腳尾燈不能滅，香不能斷，門要閂好。撐到天亮。', '第三夜。貓不能靠近棺木——跳過去，她就起來了。', '頭七。子時她會回來看看。有人叫你的名字，不要回頭。'][ch];
  sim.ev('obj');

  function finish(win) {
    const lost = st.ps.filter(p => p.state === 'down').length; for (const p of st.ps) if (win && (p.state === 'ok' || p.state === 'hide')) p.state = 'gone';
    st.over = { win, title: win ? '天亮了' : '全員被煞到', sub: win ? (g.laid ? `她起來過 ${g.laid} 次` : '她一整夜都沒有動') + (lost ? `，有 ${lost} 個人沒撐到天亮` : '') : '靈堂裡又多了幾個要守的', rows: st.ps.map(p => ({ name: p.name, col: p.col, cells: [p.stat.fix || 0, p.stat.downs || 0, p.stat.saves || 0] })), head: ['補守則', '被煞到', '救人'] }; sim.ev(win ? 'win' : 'lose');
  }

  const game = {
    sim, st, world: w,
    update(dt) {
      if (st.over) return; sim.step(dt); const up = st.ps.filter(p => p.state === 'ok'); g.t += dt; g.calm = Math.max(0, g.calm - dt); g.bowlCd = Math.max(0, g.bowlCd - dt);
      if (g.intro > 0 && (g.intro -= dt) <= 0) say(INTRO, '', 6.5);
      doors(sim, dt, [...up, ...(mon.state === 'hunt' || mon.state === 'back' ? [mon] : []), ...(st.cat ? [st.cat] : [])], 0);
      // 守則自己會壞：燈油燒完、香燒完
      const k = g.power ? 1 : 1.4; g.lamp = Math.max(0, g.lamp - (dt / C.lamp / slow) * k); g.inc = Math.max(0, g.inc - (dt / C.inc / slow) * k); fl.on = g.lamp > 0; fl.power = 0.35 + 0.65 * g.lamp; il.on = g.inc > 0;
      if (g.lamp < 0.25 && !g.wLamp) { g.wLamp = true; toast('腳尾燈快滅了', 'bad'); sim.ev('obj'); } if (g.inc < 0.25 && !g.wInc) { g.wInc = true; toast('香快燒完了', 'bad'); sim.ev('obj'); }
      // 開著的門：外面的東西越來越近，進來了就把燈和香都吹熄
      for (const d of D) if (d.open && (d.t += dt) > DOOR_T) { d.open = false; d.t = 0; g.lamp = 0; g.inc = 0; g.sha = Math.min(1, g.sha + 0.15); sim.ev('intrude', { id: d.id, x: d.th.x, z: d.th.z }); toast(`有東西從${d.name}進來過：燈和香都滅了`, 'bad'); sim.ev('obj'); }
      // 貓：往棺木走，有人靠近就跑
      const c = st.cat; if (c) { c.t += dt; if (c.state === 'in') { if (up.some(p => dist(p, c) < 1.5)) { c.state = 'flee'; const s = w.spots.cat.slice().sort((a, b) => dist(a, c) - dist(b, c))[0]; c.aim(s.x, s.z); sim.ev('catFlee', { x: c.x, z: c.z }); toast('貓被趕跑了', 'good'); sim.ev('obj'); } else { c.aim(cof.x - 0.95, cof.z); if (c.go(dt, 1.45)) { c.state = 'flee'; c.aim(w.spots.cat[0].x, w.spots.cat[0].z); sim.ev('catJump', { x: c.x, z: c.z }); rise('cat'); } } } else if (c.go(dt, 4.2) || c.t > 40) st.cat = null; }
      // 煞氣
      if (!g.risen) { const b = bad(); let r = 0; if (g.lamp <= 0) r += 0.03; if (g.inc <= 0) r += 0.03; r += D.filter(d => d.open).length * 0.012; if (!g.power) r += 0.008; if (st.cat) r += 0.006; g.sha = clamp(g.sha + (b.length ? r : -0.006) * dt, 0.05, 1); }
      // 接下來會出什麼事
      if (!g.risen && g.calm <= 0) {
        if ((g.nDoor -= dt) <= 0) { g.nDoor = iv(C.door); const cl = D.filter(d => !d.open); if (cl.length) { const d = pick(rng, cl); d.open = true; d.t = 0; sim.ev('xopen', { id: d.id, x: d.th.x, z: d.th.z }); toast(`${d.name}被風吹開了`, 'bad'); sim.ev('obj'); } }
        if ((g.nCat -= dt) <= 0) { g.nCat = iv(C.cat); if (!st.cat) { const s = pick(rng, w.spots.cat); st.cat = Object.assign(new Walker(w, s.x, s.z, 0.2), { state: 'in', t: 0, mob: true }); sim.ev('cat', { x: s.x, z: s.z }); toast('有貓跑進來了', 'bad'); sim.ev('obj'); } }
        if ((g.nTrip -= dt) <= 0) { g.nTrip = iv(C.trip); if (g.power) { g.power = false; lampsMain(false); sim.ev('blackout'); toast('跳電了', 'bad'); sim.ev('obj'); } }
        if ((g.nCall -= dt) <= 0) { g.nCall = iv(C.call); if (up.length && !g.call) { const p = pick(rng, up); g.call = { p: p.i, t: 5 }; sim.ev('called', { p: p.i }); fxTo(p, 'whisper', '有人在叫你的名字——不要回頭'); } }
      }
      if (g.call && (g.call.t -= dt) <= 0) { fxTo(st.ps[g.call.p], 'good', '聲音停了'); g.call = null; }
      if (g.zi < 1 && g.t > g.T * C.zi) { g.zi = 1; rise('zi'); }
      stepMon(dt);
      let thr = 0; for (const p of st.ps) { p.near = g.risen && mon.state !== 'lay' ? clamp(1 - dist(mon, p) / 10, 0, 1) : g.sha * 0.45; if (p.state === 'ok' || p.state === 'hide') thr = Math.max(thr, p.near); } st.threat = Math.max(thr, g.sha * 0.6); st.chase = g.risen && mon.state === 'hunt'; st.music = g.risen ? 1 : 0;
      if (g.t >= g.T) return finish(true); if (!st.ps.some(p => p.state === 'ok' || p.state === 'hide')) finish(false);
    },
    press(hp, b, down) { const p = hp.sp; if (!p) return; if (b === 'a' && down && g.call && g.call.p === p.i) { g.call = null; g.sha = Math.min(1, g.sha + 0.3); if (g.risen) mon.look = { x: p.x, z: p.z, t: st.t }; sim.ev('answered', { p: p.i }); toast(`${p.name} 回頭了`, 'bad'); return; } sim.press(p, b, down); },
    bot(hp, dt) { const p = hp.sp; if (p) sim.bot(p, dt, botGoal(p)); },
    pad(hp) {
      const p = hp.sp; if (!p) return { mode: 'wait', text: '下一夜加入' }; if (p.state === 'gone') return { mode: 'wait', big: '曉', text: '天亮了' }; const P = { k: 'stat', key: 'v' };
      if (p.state === 'down') return { mode: 'play', a: '', b: '', tone: 'down', note: '被煞到了：等人來扶你', panel: P }; if (p.state === 'hide') return { mode: 'play', a: '出來', b: '', tone: 'hide', note: '躲好了。她要是看到你躲進來，會過來翻', panel: P };
      if (g.call && g.call.p === p.i) return { mode: 'play', a: '回頭', b: '跑', tone: 'danger', note: '有人在叫你的名字。不要回頭——現在不要按 A', panel: P };
      const t = p.act ? p.act.t : p.tgt; return { mode: 'play', a: p.act ? '…' : t?.label || '', b: '跑', tone: p.near > 0.7 ? 'danger' : '', note: t?.hint || HINT[t?.k] || (g.risen ? '她起來了：把壞掉的守則補齊，再到靈堂敲磬' : '看大螢幕左上角：哪一條守則快壞了，就去補'), inv: p.inv.oil ? '燈油' : '', panel: P };
    },
    pv(hp) { const p = hp.sp; if (!p) return null; return { hb: r2(p.near || 0), big: g.call && g.call.p === p.i ? '噓' : p.inv.oil ? '油' : g.risen ? '煞' : '守', sm: g.risen ? '她起來了' : p.inv.oil ? '手上有燈油' : '', tone: g.risen || (g.call && g.call.p === p.i) ? 'bad' : p.inv.oil ? 'on' : '', bars: [['燈', r2(g.lamp), 'bat'], ['香', r2(g.inc), 'sta'], ['煞', r2(g.sha), 'burn']] }; },
    hud() {
      const b = bad(), o = [], m = (23 * 60 + (g.t / g.T) * 360) % 1440, hh = Math.floor(m / 60), mm = Math.floor(m % 60);
      if (g.risen) o.push({ t: b.length ? `她起來了：先把守則補齊（${names(b)}）` : mon.noLay > 0 ? '她起來了：躲好，等她願意走' : mon.state === 'hunt' ? '守則齊了：到靈堂敲磬，請她回去' : '她往回走了', now: true });
      else { o.push({ t: '腳尾燈不能滅（燈油在辦公室的櫃子）', now: g.lamp < 0.3 }, { t: '香不能斷（靈堂的供桌）', now: g.inc < 0.3 }); for (const d of D) if (d.open) o.push({ t: `${d.name}開了：去閂上（${Math.ceil(DOOR_T - d.t)} 秒）`, now: true }); if (st.cat) o.push({ t: '有貓：別讓牠靠近棺木', now: true }); if (!g.power) o.push({ t: '跳電了：配電室的總開關', now: true }); }
      return { film: '守靈', chapter: `${C.name}　${['子', '丑', '寅'][Math.min(2, Math.floor((g.t / g.T) * 3))]}時`, obj: o, top: [{ k: '時間', v: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` }, { k: '燈', v: pct(g.lamp), tone: g.lamp < 0.25 ? 'bad' : '' }, { k: '香', v: pct(g.inc), tone: g.inc < 0.25 ? 'bad' : '' }, { k: '煞氣', v: pct(g.sha), tone: g.sha > 0.55 ? 'bad' : '' }, ...(g.charm ? [{ k: '平安符', v: g.charm }] : [])] };
    },
    cards() { return st.ps.map(p => ({ name: p.name, col: p.col, st: p.state === 'down' ? '被煞到' : p.state === 'hide' ? '躲著' : g.call && g.call.p === p.i ? '被叫名字' : p.inv.oil ? '拿著燈油' : p.act ? '忙' : '', dim: p.state === 'down', bars: [{ k: '體力', v: p.sta, tone: 'sta' }] })); },
  };

  // ── 電腦玩家：哪一條最急就去補哪一條，一件事只派一個人 ──
  function jobs() {
    if (g.jT === st.t) return g.jobs; g.jT = st.t; const J = [], own = (g.own ||= {}), add = (pri, at, goal, pref, key) => J.push({ pri, at, goal, pref, key, who: null }), lt = TH('lamp'), box = TH('oilbox'), al = TH('altar'), br = TH('breaker'), bw = TH('bowl');
    if (g.lamp < 0.42) add(1.3 - g.lamp, st.ps.some(p => p.state === 'ok' && p.inv.oil) ? lt : box, p => (p.inv.oil ? useThing(w, p, lt, 'fill') : useThing(w, p, box, 'oil')), p => (p.inv.oil ? -30 : 0), 'lamp');
    if (g.inc < 0.36) add(1.2 - g.inc, al, p => useThing(w, p, al, 'incense'), null, 'inc'); for (const d of D) if (d.open) add(0.9 + d.t / DOOR_T, { x: d.th.ux, z: d.th.uz }, p => useThing(w, p, d.th, 'latch'), null, d.id);
    if (st.cat && st.cat.state === 'in') add(1.7, st.cat, () => ({ x: st.cat.x, z: st.cat.z, mode: 'run', stop: 0.9 }), null, 'cat'); if (!g.power) add(0.8, { x: br.ux, z: br.uz }, p => useThing(w, p, br, 'fix'), null, 'power');
    if (g.risen && mon.state === 'hunt' && !bad().length && mon.noLay <= 0) add(2, bw, p => useThing(w, p, bw, 'bowl'), null, 'bowl');
    J.sort((a, b) => b.pri - a.pri); const free = st.ps.filter(p => p.state === 'ok' && !(g.call && g.call.p === p.i)); for (const j of J) { if (!free.length) break; let bi = 0, bd = 1e9; free.forEach((p, i) => { const d = Math.hypot(p.x - j.at.x, p.z - j.at.z) + (j.pref ? j.pref(p) : 0) - (own[j.key] === p.i ? 5 : 0); if (d < bd) { bd = d; bi = i; } }); j.who = free.splice(bi, 1)[0]; own[j.key] = j.who.i; }
    return (g.jobs = J);
  }
  function botGoal(p) {
    if (p.state === 'hide') return g.risen && mon.state === 'hunt' && dist(mon, p) < 8 && !jobs().some(j => j.who === p) ? { x: p.x, z: p.z, hide: true } : { x: p.x, z: p.z };
    if (p.state !== 'ok') return null; if (g.call && g.call.p === p.i) return { x: p.x, z: p.z, stop: 9 }; const hunt = g.risen && mon.state === 'hunt', dm = dist(mon, p);
    if (hunt && (dm < 3.6 || (dm < 5.5 && mon.tgt === p.i))) { const s = fleeSpot(w.spots.patrol, p, mon); return { x: s.x, z: s.z, mode: 'run', stop: 1 }; }
    const j = jobs().find(q => q.who === p); if (j) return { ...j.goal(p), mode: hunt || j.pri > 1.2 ? 'run' : 'walk' };
    const dn = st.ps.find(q => q.state === 'down' && (!hunt || dist(mon, q) > 5)); if (dn && st.ps.filter(o => o.state === 'ok' && !jobs().some(q => q.who === o)).sort((a, b) => dist(a, dn) - dist(b, dn))[0] === p) return { x: dn.x, z: dn.z, mode: 'walk', use: true, want: t => t.k === 'revive', stop: 0.9 };
    if (hunt && dm < 7) { const h = hideSpot(w, p, mon, 8); if (h) { const [ax, az] = w.approach(h, p.x, p.z); return { x: ax, z: az, at: [h.x, h.z], mode: 'run', use: true, want: t => t.k === 'hide', stop: 0.3 }; } }
    return { x: 14.5 + (p.i % 3) * 3.4, z: 7.4 + (p.i % 2) * 1.1, mode: 'walk', stop: 0.8 };
  }
  return game;
}
const HINT = { oil: '按住 A 拿一瓶燈油', fill: '按住 A 把油添進腳尾燈', incense: '按住 A 上香', fix: '按住 A 把總開關扳回去', bowl: '按住 A 敲磬', latch: '按住 A 把門閂上', revive: '按住 A 把人扶起來', hide: '按 A 躲進去' };

// 這一款特有的畫面：往生者（躺著、坐起來、走）、三扇門的門扇、貓
function view(V, game) {
  const st = game.st, g = st.g, w = game.world, mon = st.mon, cof = w.byId.coffin, cz = new Wraith({ char: 'corpse', glow: '#b8c4d0', aura: 0.04, lamp: 0.9, eyes: 0.7 }); V.scene.g.add(cz.g); cz.aura.visible = false;
  const own = [], leafM = new T.MeshStandardMaterial({ color: '#4a3a30', roughness: 0.7 }), leafG = new T.BoxGeometry(0.94, 1.44, 0.05); leafG.translate(0.47, 0.72, 0); own.push(leafM, leafG);
  const leaves = st.doors.map(d => { const G = new T.Group(), piv = new T.Group(), m = new T.Mesh(leafG, leafM); m.castShadow = true; piv.position.set(-0.47, 0, 0.04); piv.add(m); G.add(piv); G.applyMatrix4(V.scene.map.thingM(d.th)); V.scene.g.add(G); return { d, G, piv, a: 0 }; });
  // 貓：幾個黑色的形狀拼的，眼睛會反光
  const catM = new T.MeshStandardMaterial({ color: '#0d0d0f', roughness: 0.6 }), eyeM = new T.MeshBasicMaterial({ color: '#c8e060', toneMapped: false }), cat = new T.Group(), part = (geo, m, x, y, z, rx = 0) => { const e = new T.Mesh(geo, m); e.position.set(x, y, z); e.rotation.x = rx; e.castShadow = true; cat.add(e); own.push(geo); return e; }; own.push(catM, eyeM);
  part(new T.CapsuleGeometry(0.075, 0.26, 3, 8), catM, 0, 0.19, 0, Math.PI / 2); part(new T.SphereGeometry(0.075, 10, 8), catM, 0, 0.27, 0.2); for (const x of [-0.045, 0.045]) { part(new T.ConeGeometry(0.025, 0.06, 4), catM, x, 0.35, 0.2); part(new T.SphereGeometry(0.012, 6, 4), eyeM, x * 0.7, 0.285, 0.265); } const tail = part(new T.CylinderGeometry(0.012, 0.018, 0.3, 5), catM, 0, 0.3, -0.24, -0.6); const legs = [[-0.05, 0.12], [0.05, 0.12], [-0.05, -0.12], [0.05, -0.12]].map(([x, z]) => part(new T.CylinderGeometry(0.016, 0.014, 0.16, 5), catM, x, 0.08, z)); cat.visible = false; V.scene.g.add(cat); let ct = 0;
  return {
    update(dt) {
      const s = mon.state, inBox = s === 'lie' || s === 'rise' || s === 'lay';
      if (inBox) { cz.place(cof.x, cof.z + 0.74, 0); layCorpse(cz, mon.u, 0.57); cz.lamp.intensity = 0; cz.rig.fig.value.y = mon.u > 0.5 ? 0.7 : 0; }
      else { cz.rig.g.rotation.x = 0; cz.place(mon.x, mon.z, mon.face); cz.pose(dt, { eye: V.stage.cam.position, speed: mon.sp, state: s === 'back' ? 'roam' : mon.tgt >= 0 ? 'hunt' : mon.wait > 0 ? 'lunge' : 'roam' }); }
      for (const L of leaves) { L.a = damp(L.a, L.d.open ? 1 : 0, L.d.open ? 5 : 12, dt); L.piv.rotation.y = -L.a * (1.25 + Math.sin(V.scene.t * 2.3 + L.G.position.x) * 0.12 * L.a); }
      const c = st.cat; cat.visible = !!c; if (c) { ct += dt * c.sp * 9; cat.position.set(c.x, 0, c.z); cat.rotation.y = c.face; legs.forEach((l, i) => { l.rotation.x = Math.sin(ct + (i % 3 ? 3.14 : 0)) * 0.6 * Math.min(1, c.sp); }); tail.rotation.x = -0.6 + Math.sin(V.scene.t * 3) * 0.2; }
    },
    tags(list) { for (const d of st.doors) if (d.open) { const [x, y] = V.stage.project(d.th.x, 1.7, d.th.z); list.push({ id: 'xd' + d.id, x, y, name: `${d.name}開了`, col: '#ff7a5c', a: 0.95 }); } if (st.cat) { const [x, y] = V.stage.project(st.cat.x, 0.7, st.cat.z); list.push({ id: 'cat', x, y, name: '貓', col: '#c8e060', a: 0.9 }); } },
    onEv(e, H) {
      if (e.k === 'xopen') { H.P('door', { p: 0.6, v: 1.3 }); H.P('wind', { v: 1.2 }); } else if (e.k === 'xshut') H.P('doorShut'); else if (e.k === 'intrude') { H.P('slam'); H.audio.play('blackout'); H.stage?.glitch(0.9); H.stage?.dir.shake(0.6); H.hud.scare('dark'); }
      else if (e.k === 'cat') H.P('meow'); else if (e.k === 'catFlee') H.P('hiss'); else if (e.k === 'catJump') { H.P('meow', { p: 0.6, v: 1.4 }); H.audio.play('sting'); }
      else if (e.k === 'sit') { H.audio.play('stingSoft'); H.P('creak', { v: 1.6 }); H.stage?.dir.shake(0.25); } else if (e.k === 'rise') { H.audio.play('sting'); H.P('shriek', { p: 0.6, v: 0.8 }); H.stage?.glitch(1); H.hud.scare('corpse'); H.stage?.dir.shake(0.7); }
      else if (e.k === 'up') { H.stage?.glitch(0.6); H.stage?.flash(0.25, [0.6, 0.7, 0.8]); } else if (e.k === 'struck') { H.killcam?.(e.x, e.z, 1.05, e.mx, e.mz); H.P('shriek', { p: 0.7 }); H.audio.play('sting'); H.hud.scare('corpse'); H.fxTo(e.p, 'scare', '被煞到了'); H.stage?.dir.shake(0.8); H.stage?.glitch(0.9); }
      else if (e.k === 'bowl') H.P('bowl'); else if (e.k === 'laid') { H.P('bowl', { p: 0.75 }); H.audio.play('stingSoft'); } else if (e.k === 'answered') { H.P('whisper', { v: 1.5 }); H.stage?.glitch(0.6); } else if (e.k === 'called') H.P('whisper', { v: 0.7 });
    },
    dispose() { cz.dispose(); for (const L of leaves) V.scene.g.remove(L.G); V.scene.g.remove(cat); for (const o of own) o.dispose(); },
  };
}

const ART = `<img alt="" src="${new URL('../assets/posters/vigil.jpg', import.meta.url).href}">`;
export default {
  id: 'vigil', chars: ['corpse'], name: '守靈', en: 'THE WAKE', tag: '燈不能滅，香不能斷，貓不能過', kind: '合作．守夜', unit: '夜', min: 1, max: 6, hue: 215, look: 'warm', amb: 'parlor', music: ['vigil.calm', 'vigil.rise'], art: ART,
  pitch: '鄉下的殯儀館，阿嬤的靈堂，輪到你們守夜。規矩只有幾條：腳尾燈不能滅、香不能斷、門要閂好、貓不能靠近棺木。每一條都很簡單——直到三件事同時發生。顧不過來的時候，棺木裡會有聲音。',
  how: ['左上角是現在要顧的守則，右上角是燈、香和「煞氣」。哪一條快壞了就去補：按住 A。', '燈油在辦公室的櫃子裡，一次拿一瓶。門被吹開要去閂，放著不管，外面的東西會進來。', '煞氣滿了她會起來。把壞掉的守則全部補齊，再到靈堂敲磬，她才肯躺回去。'],
  chapters: [{ name: '第一夜', sub: '顧好燈、香、三扇門，撐到天亮' }, { name: '第三夜', sub: '多了一隻貓，還會跳電', lines: ['貓會往棺木走：有人靠近牠就跑。讓牠跳過去，她會立刻起來。', '跳電的時候，燈和香燒得特別快。總開關在配電室。', '她起來的時候可以躲——但她要是看到你躲進去，會過來翻。'] }, { name: '頭七', sub: '子時，她會回來看看', lines: ['子時一到她一定會起來，而且要過一陣子才肯走。', '有人叫你的名字：手機會告訴你。那幾秒鐘，不要按 A。', '天亮前，守則一條都不能放。'] }],
  map: parlor, make, view, scene: { frame: 'full', glow: 1.0 },
};
