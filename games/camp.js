// 《活口》：各自逃生。湖邊營地來了一個殺人的（電腦控制）。車修得好、船也發得動，但位子不夠所有人坐——零件要大家分頭找才湊得齊，最後誰上車各憑本事。
// 可以把人推倒（搶他手上的零件、或讓他替你擋一下）。逃出去的分數最高，撐到天亮也有分，三個晚上累計。
// 規則全在 make()（不碰畫面）；view() 畫殺人魔、車和船。
import { Sim, Walker } from '../core/sim.js';
import { camp } from '../maps/camp.js';
import { clamp, damp, wrapAng, pick, shuffle } from '../core/util.js';
import { talk, doors, sees, dist, nearest, useThing, fleeSpot, hideSpot, bankRows, push, mmss, r2 } from './kit.js';
import { Wraith } from '../core/actors.js';
import { blade } from '../core/actors2.js';
import { Fall } from '../core/weather.js';
import { Kit, addProp, freeKit } from '../core/props.js';

const PART = { gas: '汽油', cbatt: '電瓶', carkey: '車鑰匙', plug: '火星塞', fuse: '保險絲' }, SHORT = { gas: '油', cbatt: '電', carkey: '匙', plug: '塞', fuse: '絲' };
// 每一夜：天亮前多久、他走多快（追人時）、有哪些出路（每條：要哪些零件、幾個位子）
const CH = [
  { name: '第一夜', T: 280, sp: 3.0, exits: n => ({ car: { need: ['gas', 'cbatt', 'carkey'], seats: Math.max(1, Math.ceil(n / 2)) }, phone: { need: ['fuse'], seats: 99 } }) },
  { name: '暴雨', T: 280, sp: 3.2, rain: true, exits: n => ({ car: { need: ['gas', 'cbatt', 'carkey'], seats: Math.max(1, Math.floor(n / 3)) }, boat: { need: ['gas', 'plug'], seats: 2 } }) },
  { name: '最後一個位子', T: 260, sp: 3.4, exits: n => ({ car: { need: ['gas', 'cbatt', 'carkey'], seats: n >= 5 ? 2 : 1 } }) },
];
const XN = { car: '車', boat: '船', phone: '電話' };

function make(env) {
  const ch = env.chapter | 0, C = CH[ch], w = camp(), sim = new Sim(env, w, { canHold: false, stepWalk: 3, stepRun: 7.5 }), st = sim.st, rng = env.rng, n = env.ps.length, { say, toast, fxTo } = talk(sim), TH = id => w.byId[id];
  const sp0 = w.spots.spawn; env.ps.forEach((info, i) => Object.assign(sim.add(info, sp0[i % 6].x, sp0[i % 6].z, Math.PI), { hp: 2, part: null, shoveT: 3, clue: '' }));
  const X = C.exits(n), g = (st.g = { ch, t: 0, T: C.T, escaped: 0, dead: 0, police: 0, called: false, intro: 1.2, exits: X }); for (const k in X) Object.assign(X[k], { has: [], gone: false, th: TH(k), crank: 0 });
  if (C.rain) { sim.cfg.stepWalk *= 0.55; sim.cfg.stepRun *= 0.7; g.boltT = 12 + rng() * 8; } /* 雨聲蓋住腳步聲 */
  st.threat = 0; st.chase = false; st.over = null; st.film = 'camp'; const up = () => st.ps.filter(p => p.state === 'ok' || p.state === 'hide');
  // 零件：每條出路各一份（汽油兩邊都要的話就兩桶），散在營地各處
  const need = Object.values(X).flatMap(x => x.need), spots = shuffle(rng, w.spots.part); need.forEach((k, i) => { const s = spots[i % spots.length]; sim.item(k, s.x + (rng() - 0.5) * 0.4, s.z + (rng() - 0.5) * 0.4, { where: s.name, big: 1.5 }); });
  { const its = shuffle(rng, st.items.slice()); st.ps.forEach((p, i) => { const it = its[i % its.length]; p.clue = `你記得：${PART[it.k]}在${it.where}`; }); } // 每個人只知道一樣東西在哪裡
  const ks0 = pick(rng, w.spots.killer), K = (st.mon = Object.assign(new Walker(w, ks0.x, ks0.z, 0.32), { state: 'patrol', t: 0, tgt: -1, look: null, wait: 2, think: 0, swing: 0, sawHide: -1, mob: true, wp: null, seenT: 0 }));
  const spaces = x => x.seats, missing = x => x.need.filter(k => !x.has.includes(k)), ready = x => !x.gone && missing(x).length === 0;

  // ── 他 ──
  function hit(p) {
    K.wait = 1.8; K.tgt = -1; K.look = null; if (p.state === 'hide') sim.unhide(p, true); if (p.part) drop(p); p.hp--; p.safe = 2.5; sim.ev('slash', { p: p.i, x: p.x, z: p.z, mx: K.x, mz: K.z, dead: p.hp <= 0 });
    if (p.hp <= 0) { sim.down(p, 'kill'); p.dead = true; p.mark = '死了'; g.dead++; toast(`${p.name} 被殺了`, 'bad'); } else { p.hurt = true; p.slow = 0.86; push(w, p, Math.atan2(p.x - K.x, p.z - K.z), 0.8); fxTo(p, 'hit', '被砍到了：再一下就沒命'); }
  }
  function stepK(dt) {
    K.t += dt; if (K.wait > 0) { K.wait -= dt; K.sp = damp(K.sp, 0, 8, dt); return; }
    K.think -= dt; if (K.think <= 0) { K.think = 0.25; let best = null, bd = 1e9; for (const p of st.ps) { if (p.state !== 'ok') continue; const d = dist(K, p); if (d < bd && (sees(w, K, p, p.light ? 15 : 7, 1.05) || (d < 2.6 && w.los(K.x, K.z, p.x, p.z)))) { bd = d; best = p; } } if (best) { if (K.tgt < 0) { sim.ev('spot', { p: best.i, x: K.x, z: K.z }); } K.tgt = best.i; K.look = { x: best.x, z: best.z, t: st.t }; K.state = 'chase'; } else if (K.tgt >= 0) K.tgt = -1; }
    const tp = K.tgt >= 0 ? st.ps[K.tgt] : null;
    if (K.swing > 0) { K.sp = damp(K.sp, 0, 10, dt); if ((K.swing -= dt) <= 0) { const v = st.ps[K.swingAt]; if (v && (v.state === 'ok') && v.safe <= 0 && dist(K, v) < 1.5 && w.los(K.x, K.z, v.x, v.z)) hit(v); else K.wait = 0.5; } return; }
    if (tp && tp.state === 'ok') { const d = dist(K, tp); if (d < 1.05 && w.los(K.x, K.z, tp.x, tp.z)) { K.swing = 0.42; K.swingAt = tp.i; K.face = Math.atan2(tp.x - K.x, tp.z - K.z); sim.ev('swing', { x: K.x, z: K.z }); return; } K.aim(tp.x, tp.z); K.go(dt, C.sp); return; }
    if (K.look && st.t - K.look.t < 9) { K.aim(K.look.x, K.look.z); if (K.go(dt, C.sp * 0.85)) { const hs = w.things.find(th => th.hide && th.in.length && th.i === K.sawHide && Math.hypot(th.x - K.x, th.z - K.z) < 2.4); K.look = null; K.sawHide = -1; if (hs) { sim.ev('rip', { th: hs.i, x: hs.x, z: hs.z }); return hit(st.ps[hs.in[0]]); } K.wait = 1.2; K.state = 'patrol'; } return; }
    // 巡：在出路和有人的地方之間繞
    K.state = 'patrol'; if (!K.wp || K.go(dt, 1.7)) { const al = up(), q = al.length && rng() < 0.55 ? pick(rng, al) : null, c = w.spots.patrol.filter(s => !q || Math.hypot(s.x - q.x, s.z - q.z) < 14); K.wp = pick(rng, c.length ? c : w.spots.patrol); K.aim(K.wp.x, K.wp.z); K.wait = 0.6 + rng(); }
  }
  sim.on.noise = (nz, src) => { if (nz.r < 5 || K.tgt >= 0 || K.wait > 0 || K.swing > 0) return; if (Math.hypot(K.x - nz.x, K.z - nz.z) < nz.r * 1.5) { K.look = { x: nz.x, z: nz.z, t: st.t }; K.state = 'chase'; } };
  sim.on.hide = (p, th) => { if (dist(K, p) < 10 && w.los(K.x, K.z, p.hx ?? p.x, p.hz ?? p.z) && Math.abs(wrapAng(Math.atan2(p.x - K.x, p.z - K.z) - K.face)) < 1.3) { K.sawHide = th.i; K.look = { x: th.ux, z: th.uz, t: st.t }; } };

  // ── 互動 ──
  function drop(p) { if (!p.part) return; const [x, z] = w.free(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5, 2); sim.item(p.part, x, z, { big: 1.5, where: '地上' }); p.part = null; }
  function leave(k, x, starter) {
    const zone = x.th, near = st.ps.filter(p => p.state === 'ok' && Math.hypot(p.x - zone.x, p.z - zone.z) < 3.2).sort((a, b) => (a === starter ? -1 : b === starter ? 1 : dist(a, zone) - dist(b, zone))), on = near.slice(0, spaces(x)); x.gone = true;
    for (const p of on) { p.state = 'gone'; p.stat.esc = k; p.stat.order = ++g.escaped; } sim.ev('leave', { what: k, x: zone.x, z: zone.z, n: on.length }); toast(`${XN[k]}開走了：${on.map(p => p.name).join('、')}`, 'good'); for (const p of near.slice(spaces(x))) fxTo(p, 'hit', '位子滿了：你被留下來了'); sim.ev('obj');
  }
  const install = (p, k, x) => ({ k: 'install', label: '裝上', hold: 2.4, fn: () => { x.has.push(p.part); p.part = null; p.stat.parts = (p.stat.parts || 0) + 1; sim.ev('install', { x: x.th.x, z: x.th.z }); toast(`${XN[k]}裝上了${PART[x.has[x.has.length - 1]]}${ready(x) ? (k === 'phone' ? '：可以報警了' : '：可以發動了') : ''}`, 'good'); sim.ev('obj'); } });
  sim.on.thing = (p, th) => {
    for (const k of ['car', 'boat']) { const x = X[k]; if (!x || x.th !== th || x.gone) continue; if (p.part && missing(x).includes(p.part)) return install(p, k, x); if (ready(x)) return { k: 'start', label: '發動', hold: 5.5, tick: (q, dt, a) => { if ((a.nt = (a.nt || 0) - dt) <= 0) { a.nt = 1; sim.ev('crank', { x: th.x, z: th.z }); sim.noise(th.x, th.z, 17, 'engine', q); } }, fn: () => leave(k, x, p) }; return { k: 'no', label: '', hint: `${XN[k]}還缺：${missing(x).map(m => PART[m]).join('、')}（${x.seats} 個位子）` }; }
    if (th.id === 'fusebox' && X.phone && !X.phone.has.length) return p.part === 'fuse' ? install(p, 'phone', X.phone) : { k: 'no', label: '', hint: '電話線的保險絲燒掉了' };
    if (th.id === 'phone' && X.phone) return g.called ? null : X.phone.has.length ? { k: 'call', label: '報警', hold: 6, fn: () => { g.called = true; g.police = 70; p.stat.call = 1; say('電話通了。警察說，七十秒到停車場。'); sim.ev('obj'); } } : { k: 'no', label: '', hint: '電話不通：先把保險絲裝回旁邊的盒子' };
    return th.search ? null : undefined; // 能躲的地方照預設
  };
  sim.on.item = (p, it) => (PART[it.k] ? (p.part ? { k: 'no', label: '', hint: '手上已經有東西了（先按 A 放下）' } : { k: 'item', label: '拿', it }) : undefined);
  sim.on.pick = (p, it) => { if (!PART[it.k]) return true; p.part = it.k; fxTo(p, 'good', `拿到${PART[it.k]}`); return true; };
  // 沒有對著東西的時候：旁邊有人就是「推」，不然手上有零件就是「放下」
  sim.on.free = p => { const v = st.ps.find(q => q !== p && q.state === 'ok' && dist(p, q) < 1.25 && Math.abs(wrapAng(Math.atan2(q.x - p.x, q.z - p.z) - p.face)) < 1.0); if (v && p.shoveT <= 0) return { k: 'shove', label: '推', fn: () => { p.shoveT = 12; p.stat.shoves = (p.stat.shoves || 0) + 1; v.lock = 1.5; v.fell = 1.5; if (v.part) drop(v); push(w, v, Math.atan2(v.x - p.x, v.z - p.z), 0.9); sim.ev('shove', { p: p.i, v: v.i, x: v.x, z: v.z }); sim.noise(v.x, v.z, 6, 'thud', v); fxTo(v, 'hit', `${p.name} 把你推倒了`); } }; return p.part ? { k: 'put', label: '放下', fn: () => drop(p) } : null; };
  sim.on.b = (p, down) => { if (down && p.state === 'ok' && Math.hypot(p.an.x, p.an.y) < 0.3) { p.light = !p.light; sim.ev('sfx', { n: 'ui', x: p.x, z: p.z, p: p.light ? 1.4 : 0.8, v: 0.5 }); } };
  const INTRO = ['營地裡有別人。車修得好——但位子不夠所有人坐。', '下雨了，電話不通。車只剩一點位子，碼頭還有一條船。', '天快亮了。只剩那台車，只剩一個位子。'][ch];
  sim.ev('obj');

  function finish() {
    const rows = bankRows(env, st.ps, p => (p.stat.esc ? 5 + (p.stat.order === 1 ? 1 : 0) : p.dead ? 0 : 2) + (p.stat.parts || 0), p => (p.stat.esc ? `坐${XN[p.stat.esc] === '電話' ? '警車' : XN[p.stat.esc]}走了` : p.dead ? '死了' : '撐到天亮')), alive = st.ps.filter(p => !p.dead).length;
    st.over = { win: alive > 0, title: alive ? `${alive} 個活口` : '沒有活口', sub: ch === 2 ? `三個晚上：${rows.filter(r => r.best).map(r => r.name).join('、')} 分數最高` : `${g.escaped} 個人逃出營地，${g.dead} 個人沒有`, rows, head: ['結果', '這一夜', '累計'] }; sim.ev(alive ? 'win' : 'lose');
  }

  const game = {
    sim, st, world: w,
    update(dt) {
      if (st.over) return; sim.step(dt); g.t += dt; if (g.intro > 0 && (g.intro -= dt) <= 0) say(INTRO, '', 6);
      doors(sim, dt, [...st.ps.filter(p => p.state === 'ok'), K], 3.5);
      for (const p of st.ps) { p.shoveT = Math.max(0, p.shoveT - dt); if (p.fell > 0) p.fell -= dt; p.scared = p.fell > 0; }
      stepK(dt);
      // 暴雨：打雷的那一瞬間，站在外面的人他都看得見
      if (C.rain && (g.boltT -= dt) <= 0) { g.boltT = 17 + rng() * 14; sim.ev('thunder'); if (K.tgt < 0 && K.wait <= 0 && K.swing <= 0) { const v = nearest(st.ps, K, p => p.state === 'ok' && w.roomAt(p.x, p.z) == null && dist(K, p) < 20 && w.los(K.x, K.z, p.x, p.z)); if (v) { K.look = { x: v.x, z: v.z, t: st.t }; K.state = 'chase'; fxTo(v, 'cold', '閃電：他看到你了'); } } }
      if (g.police > 0 && (g.police -= dt) <= 0) { const gate = TH('gate'), on = st.ps.filter(p => p.state === 'ok' && w.roomAt(p.x, p.z) == null && Math.hypot(p.x - gate.x, p.z - gate.z) < 9); for (const p of on) { p.state = 'gone'; p.stat.esc = 'phone'; p.stat.order = ++g.escaped; } X.phone.gone = true; sim.ev('police', { x: gate.x, z: gate.z, n: on.length }); toast(on.length ? `警車到了：${on.map(p => p.name).join('、')} 上車` : '警車到了，停車場沒有人', on.length ? 'good' : 'bad'); sim.ev('obj'); }
      let thr = 0; for (const p of st.ps) { p.near = clamp(1 - dist(K, p) / 12, 0, 1) * (K.tgt === p.i ? 1 : 0.7); if (p.state === 'ok' || p.state === 'hide') thr = Math.max(thr, p.near); } st.threat = thr; st.chase = K.tgt >= 0;
      if (g.t >= g.T || !up().length) finish();
    },
    press(hp, b, down) { const p = hp.sp; if (p) sim.press(p, b, down); },
    bot(hp, dt) { const p = hp.sp; if (p) sim.bot(p, dt, botGoal(p)); },
    pad(hp) {
      const p = hp.sp; if (!p) return { mode: 'wait', text: '下一夜加入' }; if (p.state === 'gone') return { mode: 'wait', big: '逃', text: '你逃出去了' }; if (p.dead) return { mode: 'wait', big: '歿', text: '你沒有撐過這一夜' }; const P = { k: 'stat', key: 'c' };
      if (p.state === 'hide') return { mode: 'play', a: '出來', b: '', tone: p.near > 0.6 ? 'danger' : 'hide', note: '躲好了。他要是看到你躲進來，會過來翻', panel: P };
      const t = p.act ? p.act.t : p.tgt, mv = Math.hypot(p.an.x, p.an.y) > 0.3; return { mode: 'play', a: p.act ? '…' : t?.label || '', b: mv ? '跑' : p.light ? '關燈' : '開燈', tone: p.near > 0.7 ? 'danger' : '', note: t?.hint || HINT[t?.k] || (g.t < 25 ? p.clue : p.part ? `拿著${PART[p.part]}：裝到車上或船上` : p.light ? '開著手電筒，他從很遠就看得到你' : '關著燈走，他要很近才看得到'), inv: p.part ? PART[p.part] : '', panel: P };
    },
    pv(hp) { const p = hp.sp; if (!p) return null; return { hb: r2(p.near || 0), big: p.part ? SHORT[p.part] : p.light ? '亮' : '暗', sm: p.part ? `拿著${PART[p.part]}` : p.hurt ? '受傷了' : p.shoveT > 0 ? `推：${Math.ceil(p.shoveT)} 秒後` : '可以推人', tone: p.light ? 'on' : '', pips: [2, p.hp], bars: [['體力', r2(p.sta), 'sta']] }; },
    hud() {
      const o = []; for (const k in X) { const x = X[k]; if (k === 'phone') { o.push({ t: g.called ? (x.gone ? '警車來過了' : `警車 ${Math.ceil(g.police)} 秒後到停車場：人人都能上`) : x.has.length ? '電話通了：到管理室報警' : '管理室的電話：缺保險絲', done: x.gone, now: !x.gone }); continue; } o.push({ t: x.gone ? `${XN[k]}開走了` : `${XN[k]}（${x.seats} 個位子）：${x.need.map((m, i) => PART[m] + (x.has.includes(m) ? ' ✓' : ' ✗')).join('　')}${ready(x) ? '　→ 可以發動' : ''}`, done: x.gone, now: !x.gone }); }
      return { film: '活口', chapter: `${C.name}`, obj: o, top: [{ k: '天亮', v: mmss(g.T - g.t), tone: g.T - g.t < 45 ? 'good' : '' }, { k: '逃出', v: g.escaped, tone: g.escaped ? 'good' : '' }, { k: '死了', v: g.dead, tone: g.dead ? 'bad' : '' }] };
    },
    cards() { return st.ps.map(p => ({ name: p.name, col: p.col, st: p.dead ? '死了' : p.state === 'gone' ? '逃出' : p.state === 'hide' ? '躲著' : p.part ? `拿著${PART[p.part]}` : p.hurt ? '受傷' : '', dim: p.dead || p.state === 'gone', bars: [{ k: '命', v: p.hp / 2, tone: p.hp < 2 ? 'bad' : 'sta' }, { k: '體力', v: p.sta, tone: 'sta' }] })); },
  };

  // ── 電腦玩家：被追就跑或躲；不然去找零件、裝上去、發動 ──
  function botGoal(p) {
    if (p.state === 'hide') return dist(K, p) < 9 ? { x: p.x, z: p.z, hide: true } : { x: p.x, z: p.z }; if (p.state !== 'ok') return null; const dk = dist(K, p), seen = K.tgt === p.i || (dk < 9 && w.los(p.x, p.z, K.x, K.z));
    if (seen && dk < 8) { const h = K.tgt !== p.i && hideSpot(w, p, K, 5); if (h) { const [ax, az] = w.approach(h, p.x, p.z); return { x: ax, z: az, at: [h.x, h.z], mode: 'run', use: true, want: t => t.k === 'hide', stop: 0.3 }; } const s = fleeSpot(w.spots.patrol, p, K); return { x: s.x, z: s.z, mode: p.sta > 0.15 ? 'run' : 'walk', stop: 1 }; }
    if (p.light && dk < 16) p.light = false; else if (!p.light && dk > 20) p.light = true;
    const xs = Object.entries(X).filter(([k, x]) => !x.gone && k !== 'phone'), rdy = xs.find(([, x]) => ready(x)); if (rdy) { const th = rdy[1].th, mine = st.ps.filter(q => q.state === 'ok').sort((a, b) => dist(a, th) - dist(b, th))[0] === p; return mine ? useThing(w, p, th, 'start', 'run') : { x: th.x + (p.i % 2 ? 1.6 : -1.6), z: th.z + 1.2 - (p.i % 3) * 1.2, mode: 'run', stop: 0.6 }; }
    if (g.called && g.police > 0 && g.police < 40) { const gt = TH('gate'); return { x: gt.x - 2 + (p.i % 4), z: gt.z - 2.2, mode: 'walk', stop: 1 }; }
    if (p.part) { const t = xs.find(([, x]) => missing(x).includes(p.part)); if (t) return useThing(w, p, t[1].th, 'install'); if (p.part === 'fuse' && X.phone && !X.phone.has.length) return useThing(w, p, TH('fusebox'), 'install'); drop(p); }
    if (X.phone && X.phone.has.length && !g.called && st.ps.filter(q => q.state === 'ok').sort((a, b) => dist(a, TH('phone')) - dist(b, TH('phone')))[0] === p) return useThing(w, p, TH('phone'), 'call');
    const want = new Set(xs.flatMap(([, x]) => missing(x)).concat(X.phone && !X.phone.has.length ? ['fuse'] : [])), it = nearest(st.items.filter(i => !i.gone && want.has(i.k) && !st.ps.some(q => q !== p && q.part == null && q.state === 'ok' && q.bot && dist(q, i) < dist(p, i) - 0.5)), p);
    if (it) return { x: it.x, z: it.z, mode: 'walk', use: true, want: t => t.k === 'item', stop: 0.5 };
    const car = (xs[0] || [])[1]; return car ? { x: car.th.x + (p.i % 2 ? 2 : -2), z: car.th.z + 2.6, mode: 'walk', stop: 1 } : { x: 24.5, z: 16, mode: 'walk', stop: 1.5 };
  }
  return game;
}
const HINT = { item: '按 A 拿起來（一次只能拿一樣）', install: '按住 A 裝上去', start: '按住 A 發動：很吵，他會過來。發動的那一刻站在旁邊的人才上得了車', call: '按住 A 打電話報警', shove: '按 A 把他推倒（他手上的東西會掉）', put: '按 A 放下', hide: '按 A 躲進去' };

// 這一款特有的畫面：殺人魔（手上一把刀）、車、船
function view(V, game) {
  const st = game.st, g = st.g, w = game.world, K = st.mon, rain = CH[g.ch].rain ? new Fall({ box: [1, 1, 49, 27], top: 7, n: 3400, speed: 17, size: 1.5, col: '#a9bbd0', a: 0.6, sway: 0.02, slant: [0.12, 0.05], streak: 2.8 }) : null, kz = new Wraith({ char: 'slasher', glow: '#c8b8a0', aura: 0, lamp: 0, eyes: 0 }); V.scene.g.add(kz.g); kz.aura.visible = false; const bl = blade(kz.rig); if (rain) { V.scene.g.add(rain.m); V.audio.rain(0.5); }
  const dyn = ['car', 'boat'].map(id => { const th = w.byId[id], kit = new Kit(); addProp(kit, th, V.scene.map.thingM(th)); const m = kit.build(V.scene.mats); V.scene.g.add(m); return { id, m, off: 0 }; });
  return {
    sync: () => ({ ringK: 0.5 }),
    update(dt) {
      rain?.update(V.stage); kz.place(K.x, K.z, K.face); kz.pose(dt, { eye: V.stage.cam.position, speed: K.sp, state: K.swing > 0 ? 'lunge' : K.tgt >= 0 ? 'hunt' : 'roam' });
      for (const d of dyn) { const x = g.exits[d.id]; if (x?.gone) { d.off += dt * (2 + d.off * 2.5); if (d.id === 'car') d.m.position.z = d.off; else d.m.position.x = d.off; d.m.visible = d.off < 14; } }
    },
    onEv(e, H) {
      if (e.k === 'spot') { H.audio.play('stingSoft'); H.fxTo(e.p, 'cold', '他看到你了'); } else if (e.k === 'swing') H.P('lunge');
      else if (e.k === 'slash') { H.P('flesh', { v: 1.4 }); H.stage?.flash(0.3, [0.6, 0.04, 0.03]); H.stage?.dir.shake(0.6); if (e.dead) { H.killcam?.(e.x, e.z, 1.05, e.mx, e.mz); H.P('scream'); H.audio.play('sting'); H.hud.scare('slasher'); H.fxTo(e.p, 'scare', '你沒有撐過這一夜'); H.stage?.glitch(0.9); } }
      else if (e.k === 'shove') H.P('thud', { p: 1.2 }); else if (e.k === 'install') { H.P('clank'); H.P('pick', { d: 0.15 }); } else if (e.k === 'crank') H.P('engine', { p: 0.9 + Math.random() * 0.2 });
      else if (e.k === 'leave') { H.P('engine', { p: 1.5, v: 1.3 }); H.P('rumble', { d: 0.3 }); } else if (e.k === 'police') { H.audio.play('alarm', { v: 0.5 }); H.stage?.flash(0.4, [0.5, 0.6, 1]); } else if (e.k === 'thunder') { H.audio.play('thunder'); H.stage?.flash(0.9, [0.8, 0.86, 1]); }
    },
    dispose() { if (rain) { V.scene.g.remove(rain.m); rain.dispose(); V.audio.rain(0); } bl.dispose(); kz.dispose(); for (const d of dyn) freeKit(d.m); },
  };
}

const ART = `<img alt="" src="${new URL('../assets/posters/camp.jpg', import.meta.url).href}">`;
export default {
  id: 'camp', chars: ['slasher'], name: '活口', en: 'LAST SEAT', tag: '車修得好，位子不夠', kind: '各自逃生', unit: '夜', min: 2, fill: 4, max: 6, hue: 150, look: 'blue', amb: 'camp', music: ['camp.calm', 'camp.chase'], art: ART, always: true,
  pitch: '湖邊的營地，半夜來了一個頭上套著麻布袋的人。那台車修得好——可是要三樣零件，一個人找不齊；而位子，不夠所有人坐。要合作才走得了，但最後只有站在車邊的人上得去。',
  how: ['找零件（一次拿一樣）裝到車上。齊了按住 A 發動——引擎聲會把他引過來。', '發動的那一刻站在車邊的人才上得了車，位子有限。逃出去 5 分、撐到天亮 2 分。', '對著人按 A 可以把他推倒（東西會掉）。站著按 B 關手電筒，他就要很近才看得到你。'],
  chapters: [{ name: '第一夜', sub: '車的位子只夠一半的人。電話修好可以報警' }, { name: '暴雨', sub: '電話不通了。車的位子更少，碼頭還有一條船', lines: ['車的位子更少了；船只坐得下兩個人，要汽油和火星塞。', '雨聲會蓋住腳步聲。但打雷的那一瞬間，站在外面的人他都看得見。', '他走得比上一夜快。'] }, { name: '最後一個位子', sub: '只剩那台車，只剩一個位子', lines: ['只有一條出路，位子只有一個（五個人以上兩個）。', '零件還是要三樣：沒有人能自己湊齊。', '撐到天亮也算活口——如果你撐得到。'] }],
  map: camp, make, view, scene: { frame: 'team', glow: 0.9 }, lookOver: ch => ({ moon: ['#b5c8ff', ch === 1 ? 0.55 : 0.85, 25, 55], hemi: ch === 1 ? 0.3 : 0.36 }),
};
