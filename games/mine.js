// 《坑底》：合作搬運撤離。廢礦坑裡挖礦湊業績，哨音響之前回到籠子上去。
// 坑裡的東西只待在黑的地方：被光照到牠就退，光一移開牠就從你背後過來。礦石要用扛的，扛著的人騰不出手拿燈——要靠隊友照著走，或是沿路放礦燈。
// 規則全在 make()（不碰畫面）；view() 畫牠們、落盤、炸藥的火光。
import * as T from '../vendor/three-kit.js';
import { Sim, Walker } from '../core/sim.js';
import { mine } from '../maps/mine.js';
import { clamp, damp, wrapAng, shuffle } from '../core/util.js';
import { talk, doors, dist, nearest, useThing, lampLit, mmss, r2 } from './kit.js';
import { Crawler } from '../core/actors2.js';
import { Kit, addProp, freeKit } from '../core/props.js';

// 每一班：多長（秒）、業績、手電筒撐多久、牠們有幾隻、多快、礦燈箱裡有幾盞
const CH = [
  { name: '一坑', T: 210, quota: n => 3 + Math.round(1.6 * n), bat: 110, crawl: n => 2 + (n >> 1), sp: 2.5, lant: n => 3 + n },
  { name: '落盤', T: 260, quota: n => 4 + Math.round(2.5 * n), bat: 95, crawl: n => 3 + (n >> 1), sp: 2.7, lant: n => 3 + n },
  { name: '坑底', T: 300, quota: n => 6 + Math.round(3.5 * n), bat: 85, crawl: n => (n === 1 ? 3 : 4 + n), sp: 2.9, lant: n => 4 + n },
];
const LANT_LIFE = 80, GOLD = 3;

function make(env) {
  const ch = env.chapter | 0, C = CH[ch], w = mine(), sim = new Sim(env, w, { canHold: false, stepWalk: 3, stepRun: 7 }), st = sim.st, rng = env.rng, n = env.ps.length, { say, toast, fxTo } = talk(sim), TH = id => w.byId[id], cfg = sim.cfg;
  const sp0 = w.spots.spawn; env.ps.forEach((info, i) => { const p = sim.add(info, sp0[i % 6].x, sp0[i % 6].z, Math.PI / 2); p.inv.lantern = 1; p.inv.gold = 0; });
  const g = (st.g = { ch, t: 0, T: C.T * (n === 1 ? 1.3 : 1), quota: n === 1 ? Math.max(3, C.quota(1) - 1 - ch) : C.quota(n) /* 一個人下坑：少挖一點 */, got: 0, whistle: false, leaveT: 0, lantLeft: C.lant(n), dyn: 0, fuse: 0, lost: 0, escaped: 0, intro: 1.2, said: false }); st.crawl = []; st.threat = 0; st.chase = false; st.over = null; st.film = 'mine';
  const pool = w.lamps.filter(l => l.group === 'lant'), upP = () => st.ps.filter(p => p.state === 'ok'), hop = TH('hopper'), fall = TH('fall');
  const clearFall = id => { const t = TH(id); if (t.gone) return; t.gone = true; for (let cz = t.cz; cz < t.cz + t.d; cz++) for (let cx = t.cx; cx < t.cx + t.w; cx++) w.bk[w.i(cx, cz)] = 0; };
  if (ch === 2) for (const id of ['fall', 'fall2', 'fall3']) clearFall(id);
  for (const t of w.things) if (t.k === 'vein') { const r = w.roomAt(t.ux, t.uz)?.id, up = r === 's1' || r === 's2'; t.ore = ch === 0 ? 3 : ch === 1 ? (up ? 1 : 3) : up ? 0 : 2; } // 上面兩坑越挖越少，後面兩班要往下走
  const open = th => { const r = w.roomAt(th.ux ?? th.x, th.uz ?? th.z)?.id; return r === 's1' || r === 's2' || (r === 's3' && fall.gone) || (r === 'pit' && ch === 2) || !r; }; // 這個地方現在走得到嗎

  // ── 光 ──
  function watchers(x, z, skip = null) { let k = 0; for (const p of st.ps) { if (p === skip || p.state !== 'ok' || !p.light) continue; const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > cfg.lightRange) continue; if (d > cfg.glow && Math.abs(wrapAng(Math.atan2(dx, dz) - p.face)) > cfg.lightHalf + 0.05) continue; if (w.los(p.x, p.z, x, z)) k++; } return k; }
  const lit = (x, z) => watchers(x, z) > 0 || !!lampLit(w, x, z, 0.6);
  function placeLant(p) { const L = pool.find(l => !l.used); if (!L || !(p.inv.lantern > 0)) return false; p.inv.lantern--; const [x, z] = w.free(p.x + Math.sin(p.face) * 0.55, p.z + Math.cos(p.face) * 0.55, 2), it = sim.item('lantern', x, z, { life: LANT_LIFE, lamp: L, big: 1.6 }); L.x = x; L.z = z; L.on = true; L.used = true; L.power = 0.95; sim.ev('sfx', { n: 'fire', x, z, p: 1.5, v: 0.5 }); return it; }
  const retire = it => { it.gone = true; if (it.lamp) { it.lamp.on = false; it.lamp.used = false; } };

  // ── 牠們 ──
  const denList = () => w.spots.den.filter(d => d.ch === 0 || (d.ch === 1 && (fall.gone || ch === 2)) || (d.ch === 2 && ch === 2)); // 現在走得到的暗角
  { const ds = shuffle(rng, denList()); for (let i = 0; i < C.crawl(n); i++) { const d = ds[i % ds.length]; st.crawl.push(Object.assign(new Walker(w, d.x, d.z, 0.3), { id: i + 1, state: 'lurk', t: 0, wait: 6 + rng() * 8, tgt: -1, den: d, drag: -1, mob: true, hold: 0, frenzy: 0 })); } }
  function flee(m) { m.state = 'flee'; m.t = 0; m.tgt = -1; const ds = denList().filter(d => !lit(d.x, d.z) && dist(d, m) > 5).sort((a, b) => dist(a, m) - dist(b, m)), d = ds[Math.min(ds.length - 1, Math.floor(rng() * 3))] || m.den; /* 最近的三個暗角裡隨便挑一個，才不會全部擠在一起 */ m.den = d; m.aim(d.x, d.z); m.path = null; }
  function pickTarget(m) { let best = null, bs = 1e9; for (const p of st.ps) { if (p.state !== 'ok') continue; const d = dist(m, p); if (d > 26) continue; const sc = d * (p.light ? 1 : 0.55) * (lampLit(w, p.x, p.z, 0.6) ? 2.6 : 1) * (w.roomAt(p.x, p.z)?.id === 'cage' ? 4 : 1) * (0.7 + rng() * 0.6); if (sc < bs) { bs = sc; best = p; } } m.tgt = best && bs < 30 ? best.i : -1; }
  function grab(m, p) { sim.down(p, 'crawl'); p.dragged = true; m.state = 'drag'; m.drag = p.i; m.t = 0; const ds = denList().sort((a, b) => dist(b, p) - dist(a, p)); m.den = ds.find(d => dist(d, p) > 8 && !!w.path(m.x, m.z, d.x, d.z)) || ds[0]; m.path = null; sim.ev('grab', { p: p.i, x: p.x, z: p.z, mx: m.x, mz: m.z }); toast(`${p.name} 被拖走了：用光照牠`, 'bad'); }
  function stepCrawl(m, dt) {
    m.t += dt; m.frenzy = Math.max(0, m.frenzy - dt); const L = lit(m.x, m.z);
    if (m.state === 'drag') {
      const v = st.ps[m.drag]; if (!v || v.state !== 'down') { m.state = 'lurk'; m.wait = 2; m.drag = -1; return; } if (L) { m.drag = -1; v.dragged = false; flee(m); sim.ev('cDrop', { x: m.x, z: m.z, p: v.i }); return; }
      m.aim(m.den.x, m.den.z); const done = m.go(dt, 1.0); [v.x, v.z] = w.slide(m.x - Math.sin(m.face) * 0.7, m.z - Math.cos(m.face) * 0.7, 0.25); v.face = m.face;
      if (done || m.t > 16) { v.state = 'gone'; v.dragged = false; v.lostIn = true; g.lost++; m.drag = -1; m.state = 'lurk'; m.wait = 8; sim.ev('taken', { p: v.i, x: v.x, z: v.z }); toast(`${v.name} 被拖進去了`, 'bad'); } return;
    }
    if (m.state === 'flee') { if (m.go(dt, 4.6) || m.t > 3.5) { m.state = 'lurk'; m.wait = 2.5 + rng() * 3.5; m.sp = 0; } return; }
    if (L && m.state !== 'pounce') { flee(m); sim.ev('cHiss', { x: m.x, z: m.z }); return; }
    if (m.state === 'lurk') { m.sp = damp(m.sp, 0, 8, dt); if ((m.wait -= dt) <= 0) { pickTarget(m); if (m.tgt >= 0) { m.state = 'stalk'; m.t = 0; m.hold = 0; } else m.wait = 2; } return; }
    if (m.state === 'pounce') { m.sp = 0; if (m.t > 0.38) { const p = st.ps[m.tgt]; if (p && p.state === 'ok' && p.safe <= 0 && dist(m, p) < 1.5 && !L) grab(m, p); else { m.state = 'lurk'; m.wait = 1.5; } } return; }
    const p = st.ps[m.tgt]; if (!p || p.state !== 'ok' || m.t > 24) { m.state = 'lurk'; m.wait = 2 + rng() * 2; m.tgt = -1; return; }
    const d = dist(m, p); if (d < 1.15 && w.los(m.x, m.z, p.x, p.z)) { m.state = 'pounce'; m.t = 0; m.face = Math.atan2(p.x - m.x, p.z - m.z); sim.ev('cPounce', { x: m.x, z: m.z }); return; }
    let ax = p.x, az = p.z; if (d > 3 && p.light) { const bx = p.x - Math.sin(p.face) * 2.2, bz = p.z - Math.cos(p.face) * 2.2; if (w.pass(Math.floor(bx), Math.floor(bz))) { ax = bx; az = bz; } } // 他拿著燈：繞到他背後
    m.aim(ax, az); const ox = m.x, oz = m.z; m.go(dt, C.sp * (m.frenzy > 0 ? 1.25 : 1)); if (lit(m.x, m.z)) { m.x = ox; m.z = oz; m.sp = 0; if ((m.hold += dt) > 4) { m.state = 'lurk'; m.wait = 1.5 + rng() * 2; } } else m.hold = 0; // 下一步是亮的：停在光圈外面等
  }
  sim.on.noise = (nz, src) => { if (!src || nz.r < 5) return; for (const m of st.crawl) if (m.state === 'lurk' && Math.hypot(m.x - nz.x, m.z - nz.z) < nz.r * 1.7) { m.tgt = src.i; m.state = 'stalk'; m.t = 0; m.hold = 0; } };

  // ── 互動 ──
  function deposit(p) { let v = 0; if (p.carry?.k === 'ore') { p.carry.it.gone = true; p.carry = null; v += 1; } v += (p.inv.gold || 0) * GOLD; p.inv.gold = 0; if (!v) return; g.got += v; p.stat.ore = (p.stat.ore || 0) + v; sim.ev('dump', { x: hop.x, z: hop.z }); toast(`交礦 ${g.got} / ${g.quota}`, 'good'); if (g.got >= g.quota && !g.said) { g.said = true; say('業績夠了。到籠子那邊搖鈴就能上去——或是再多挖一點。'); } sim.ev('obj'); }
  function whistle(early) { if (g.whistle) return; g.whistle = true; g.leaveT = early ? 15 : 30; sim.ev('whistle'); say(early ? '鈴響了。籠子十五秒後上去。' : '收工的哨音。籠子三十秒後上去，不等人。'); sim.ev('obj'); }
  sim.on.thing = (p, th) => {
    if (th.k === 'vein' || th.k === 'goldvein') {
      if (!(th.ore > 0) || p.carry) return null; const gold = th.k === 'goldvein'; if (gold && (p.inv.gold || 0) >= 2) return { k: 'no', label: '', hint: '口袋裝不下了：先回去交' };
      return { k: 'mine', label: '挖', hold: gold ? 3.4 : 2.6, tick: (q, dt, a) => { if ((a.nt = (a.nt || 0) - dt) <= 0) { a.nt = 0.75; sim.ev('pick2', { x: th.x, z: th.z }); sim.noise(th.ux, th.uz, 9, 'pickaxe', q); } }, fn: () => { if (!(th.ore > 0)) return; th.ore--; p.stat.mined = (p.stat.mined || 0) + 1; if (gold) { p.inv.gold = (p.inv.gold || 0) + 1; fxTo(p, 'good', '金塊：放進口袋'); } else sim.item('ore', p.x, p.z, { big: 1.5 }); } };
    }
    if (th.id === 'hopper') return p.carry?.k === 'ore' || p.inv.gold ? { k: 'dump', label: '交礦', hold: 0.8, fn: () => deposit(p) } : null;
    if (th.id === 'charger') return p.bat < 0.9 ? { k: 'charge', label: '充電', hold: 1.6, fn: () => { p.bat = 1; sim.ev('sfx', { n: 'power', x: th.x, z: th.z, v: 0.4 }); fxTo(p, 'good', '電池充飽了'); } } : null;
    if (th.id === 'lampbox') return g.lantLeft > 0 && (p.inv.lantern || 0) < 2 ? { k: 'lant', label: '拿燈', hold: 0.6, fn: () => { g.lantLeft--; p.inv.lantern = (p.inv.lantern || 0) + 1; sim.ev('pick', { p: p.i, what: 'lantern', x: th.x, z: th.z }); } } : null;
    if (th.id === 'cage') return g.got >= g.quota && !g.whistle ? { k: 'bell', label: '搖鈴', hold: 2, fn: () => whistle(true) } : null;
    if (th.id === 'dynbox') return ch === 1 && !fall.gone && g.dyn === 0 ? { k: 'dyn', label: '拿炸藥', hold: 1, fn: () => { p.inv.dyn = 1; g.dyn = 1; sim.ev('pick', { p: p.i, what: 'dynamite', x: th.x, z: th.z }); say('炸藥拿到了。斜坑的落盤在主坑道最裡面往下。'); sim.ev('obj'); } } : null;
    if (th.id === 'fall') return ch !== 1 || th.gone || g.dyn === 2 ? null : p.inv.dyn ? { k: 'set', label: '裝炸藥', hold: 3, fn: () => { p.inv.dyn = 0; g.dyn = 2; g.fuse = 8; p.stat.blast = 1; toast('引線點著了：八秒，離遠一點', 'bad'); sim.ev('obj'); } } : { k: 'no', label: '', hint: '要炸藥才開得了。炸藥庫在主坑道最裡面' };
    return null;
  };
  sim.on.item = (p, it) => (it.k === 'ore' ? (p.carry ? null : undefined) : it.k === 'lantern' ? ((p.inv.lantern || 0) < 2 ? { k: 'item', label: '收燈', it } : null) : undefined);
  sim.on.pick = (p, it) => { if (it.k === 'ore') { if (p.carry) return false; p.carry = { k: 'ore', heavy: true, pose: true, it }; it.held = p.i; return false; } if (it.k === 'lantern') { retire(it); p.inv.lantern = (p.inv.lantern || 0) + 1; return false; } return true; };
  sim.on.free = p => (p.carry ? { k: 'put', label: '放下', fn: () => { const it = p.carry.it; it.held = -1; it.x = p.x + Math.sin(p.face) * 0.5; it.z = p.z + Math.cos(p.face) * 0.5; p.carry = null; } } : p.inv.lantern > 0 && pool.some(l => !l.used) ? { k: 'lamp', label: '放燈', fn: () => placeLant(p) } : null);
  sim.on.downA = p => { if (!p.dragged) return; const m = st.crawl.find(q => q.drag === p.i); if (!m) return; p.strug = (p.strug || 0) + 1; sim.ev('sfx', { n: 'thud', x: p.x, z: p.z, v: 0.5, p: 1.3 }); if (p.strug >= 8 + (p.grabs || 0) * 4) { p.strug = 0; p.grabs = (p.grabs || 0) + 1; p.dragged = false; m.drag = -1; flee(m); sim.revive(p); p.bat = Math.max(0, p.bat - 0.15); sim.ev('cDrop', { x: m.x, z: m.z, p: p.i }); fxTo(p, 'good', '掙脫了'); } };
  sim.on.revive = (p, o) => (o.dragged ? { k: 'no', label: '', hint: '先用光把牠趕走' } : { k: 'revive', label: '救', hold: 2.5, o });
  const INTRO = ['昇福坑封了三十年。一坑、二坑的礦還在——哨音響之前，交夠了就上去。', '上面的礦挖得差不多了。斜坑被落盤堵住，炸開它，下面還有。', '最底下那一層，整面牆都在發亮。牠們就住在那裡。'][ch];
  sim.ev('obj');

  function finish() {
    const win = g.got >= g.quota && g.escaped > 0; st.over = { win, title: win ? `${g.escaped} 個人上來了` : g.escaped ? '業績不夠' : '沒有人上來', sub: win ? (g.lost ? `有 ${g.lost} 個人留在坑裡` : `交了 ${g.got}，業績 ${g.quota}`) : g.escaped ? `只交了 ${g.got}，要 ${g.quota}` : '昇福坑又多了幾個礦工', rows: st.ps.map(p => ({ name: p.name, col: p.col, cells: [p.stat.ore || 0, p.stat.downs || 0, p.stat.saves || 0, p.stat.esc ? '上來了' : p.lostIn ? '被拖走' : '沒上來'] })), head: ['交礦', '被撲倒', '救人', '結果'] }; sim.ev(win ? 'win' : 'lose');
  }

  const game = {
    sim, st, world: w,
    update(dt) {
      if (st.over) return; sim.step(dt); const up = upP(); g.t += dt;
      if (g.intro > 0 && (g.intro -= dt) <= 0) say(INTRO, '', 6.5);
      doors(sim, dt, up, 3);
      // 手電筒：扛著礦的人沒有手拿；電池會用完
      for (const p of st.ps) { if (p.state !== 'ok') { p.light = false; continue; } p.light = p.bat > 0 && !p.carry; if (p.light && (p.bat -= dt / C.bat) <= 0) { p.bat = 0; fxTo(p, 'hit', '手電筒沒電了：回籠子間充'); } }
      for (const it of st.items) { if (it.gone) continue; if (it.k === 'ore' && it.held >= 0 && st.ps[it.held].carry?.it !== it) { const h = st.ps[it.held]; it.held = -1; it.x = h.x; it.z = h.z; } if (it.k === 'lantern') { it.life -= dt; it.lamp.power = 0.95 * Math.min(1, it.life / 12); if (it.life <= 0) { retire(it); sim.ev('lantOut', { x: it.x, z: it.z }); } } }
      for (const m of st.crawl) stepCrawl(m, dt);
      // 炸藥
      if (g.fuse > 0) { const was = Math.ceil(g.fuse); g.fuse -= dt; if (Math.ceil(g.fuse) !== was) sim.ev('sfx', { n: 'tick', x: fall.x, z: fall.z, v: 1.5 }); if (g.fuse <= 0) { clearFall('fall'); for (const p of up) if (dist(p, fall) < 4.5) sim.down(p, 'blast'); for (const m of st.crawl) { m.frenzy = 14; if (m.state === 'lurk') m.wait = Math.min(m.wait, 1); } sim.ev('blast', { x: fall.x, z: fall.z }); say('炸開了。整座山都聽到了。'); sim.ev('obj'); } }
      // 收工
      if (!g.whistle && g.t >= g.T) whistle(false);
      if (g.whistle && (g.leaveT -= dt) <= 0) { for (const p of st.ps) if (p.state === 'ok' && w.roomAt(p.x, p.z)?.id === 'cage') { p.state = 'gone'; p.stat.esc = 1; g.escaped++; } sim.ev('leave'); return finish(); }
      let thr = 0; for (const p of st.ps) { let near = 0; for (const m of st.crawl) near = Math.max(near, clamp(1 - dist(p, m) / 9, 0, 1) * (m.state === 'lurk' ? 0.5 : 1)); p.near = near; if (p.state === 'ok') thr = Math.max(thr, near); } st.threat = thr; st.chase = st.crawl.some(m => m.state === 'drag' || m.state === 'pounce') || g.fuse > 0;
      if (!st.ps.some(p => p.state === 'ok' || p.dragged)) finish(); /* 被拖著的人還能掙扎，不算完 */
    },
    press(hp, b, down) { const p = hp.sp; if (p) sim.press(p, b, down); },
    bot(hp, dt) { const p = hp.sp; if (!p) return; if (p.dragged && (p.strT = (p.strT || 0) - dt) <= 0) { p.strT = 0.4; sim.press(p, 'a', true); } sim.bot(p, dt, botGoal(p)); },
    pad(hp) {
      const p = hp.sp; if (!p) return { mode: 'wait', text: '下一班加入' }; if (p.state === 'gone') return { mode: 'wait', big: p.lostIn ? '…' : '上', text: p.lostIn ? '你被拖進坑裡了' : '你上去了' }; const P = { k: 'stat', key: 'm' };
      if (p.state === 'down') return { mode: 'play', a: p.dragged ? '掙扎' : '', b: '', tone: 'down', note: p.dragged ? '牠在拖你：一直按 A 掙扎，喊隊友用光照牠！' : '倒地了：等隊友來救', panel: P };
      const t = p.act ? p.act.t : p.tgt; return { mode: 'play', a: p.act ? '…' : t?.label || '', b: '跑', tone: p.near > 0.7 ? 'danger' : '', note: t?.hint || HINT[t?.k] || (p.carry ? '扛著礦：你沒有光，也跑不動' : p.bat <= 0 ? '手電筒沒電了' : '牠們怕光。背後沒人幫你照的時候，牠就從背後來'), inv: [p.inv.lantern ? `礦燈 ×${p.inv.lantern}` : '', p.inv.gold ? `金塊 ×${p.inv.gold}` : '', p.inv.dyn ? '炸藥' : ''].filter(Boolean).join('　'), panel: P };
    },
    pv(hp) { const p = hp.sp; if (!p) return null; return { hb: r2(p.near || 0), big: p.carry ? '礦' : Math.round(p.bat * 100), sm: p.carry ? '扛著：沒有光' : p.light ? '電池' : '沒電了', tone: p.light ? 'on' : 'bad', bars: [['電池', r2(p.bat), 'bat'], ['體力', r2(p.sta), 'sta']] }; },
    hud() {
      const o = [{ t: `挖礦交到籠子間的礦斗（${g.got} / ${g.quota}）${ch ? '：金塊一個算三' : ''}`, done: g.got >= g.quota, now: g.got < g.quota }];
      if (ch === 1 && !fall.gone) o.unshift({ t: g.dyn === 0 ? '到炸藥庫拿炸藥' : g.dyn === 1 ? '把炸藥裝到斜坑的落盤上' : `引線：${Math.ceil(g.fuse)} 秒，離遠一點`, now: true });
      o.push({ t: g.whistle ? `籠子 ${Math.ceil(g.leaveT)} 秒後上去：回籠子間` : g.got >= g.quota ? '到籠子搖鈴就能上去' : '哨音響了就回籠子間，籠子不等人', now: g.whistle || g.got >= g.quota });
      return { film: '坑底', chapter: `第${'一二三'[ch]}班　${C.name}`, obj: o, top: [{ k: '業績', v: `${g.got} / ${g.quota}`, tone: g.got >= g.quota ? 'good' : '' }, { k: g.whistle ? '籠子' : '收工', v: mmss(g.whistle ? g.leaveT : g.T - g.t), tone: g.whistle || g.T - g.t < 45 ? 'bad' : '' }, { k: '礦燈箱', v: g.lantLeft }] };
    },
    cards() { return st.ps.map(p => ({ name: p.name, col: p.col, st: p.lostIn ? '被拖走' : p.state === 'gone' ? '上去了' : p.dragged ? '被拖著' : p.state === 'down' ? '倒地' : p.carry ? '扛著礦' : p.bat <= 0 ? '沒電' : p.act ? '忙' : '', dim: p.state !== 'ok', bars: [{ k: '電', v: p.bat, tone: p.bat < 0.2 ? 'bad' : 'bat' }, { k: '體力', v: p.sta, tone: 'sta' }] })); },
  };

  // ── 電腦玩家 ──
  const closest = (o, ok) => upP().filter(p => !ok || ok(p)).sort((a, b) => dist(a, o) - dist(b, o))[0], cageAt = p => ({ x: 4 + (p.i % 3) * 1.4, z: 3.6 + (p.i % 2) * 1.3, mode: 'run', stop: 0.6 });
  function botGoal(p) {
    if (p.state !== 'ok') return null; const left = g.T - g.t, home = dist(p, hop) / 2.1 + 6, hasLight = q => q.light;
    const dr = st.crawl.find(m => m.state === 'drag'); if (dr && p.light && closest(dr, hasLight) === p) return dist(dr, p) < 6.5 && w.los(p.x, p.z, dr.x, dr.z) ? { x: p.x, z: p.z, face: Math.atan2(dr.x - p.x, dr.z - p.z), stop: 9 } : { x: dr.x, z: dr.z, mode: 'run', stop: 3 };
    const dn = st.ps.find(q => q.state === 'down' && !q.dragged); if (dn && !p.carry && closest(dn, q => !q.carry) === p) return { x: dn.x, z: dn.z, mode: 'run', use: true, want: t => t.k === 'revive', stop: 0.9 };
    if (g.whistle) { if (p.carry || p.inv.gold) { if (g.leaveT > home) return useThing(w, p, hop, 'dump'); } return cageAt(p); }
    if (g.fuse > 0 && dist(p, fall) < 7) return { x: 30, z: 4.5, mode: 'run', stop: 1 };
    if (p.carry?.k === 'ore' || (p.inv.gold || 0) >= 2 || (p.inv.gold && left < home + 25)) return useThing(w, p, hop, 'dump');
    if (g.got >= g.quota) return closest(TH('cage')) === p ? useThing(w, p, TH('cage'), 'bell') : cageAt(p); if (left < home + 4) return cageAt(p);
    if (p.bat < 0.22) return useThing(w, p, TH('charger'), 'charge');
    const thr = p.light && nearest(st.crawl.filter(m => m.state === 'stalk' || m.state === 'pounce'), p, m => dist(m, p) < 4.5 && w.los(p.x, p.z, m.x, m.z)); if (thr && !p.act) return { x: p.x, z: p.z, face: Math.atan2(thr.x - p.x, thr.z - p.z), stop: 9 };
    if (ch === 1 && !fall.gone) { if (g.dyn === 0 && closest(TH('dynbox')) === p) return useThing(w, p, TH('dynbox'), 'dyn'); if (p.inv.dyn) return useThing(w, p, fall, 'set'); }
    if ((p.inv.lantern || 0) < 1 && g.lantLeft > 0 && w.roomAt(p.x, p.z)?.id === 'cage') return useThing(w, p, TH('lampbox'), 'lant');
    const loose = nearest(st.items.filter(i => i.k === 'ore' && !i.gone && i.held < 0), p, i => dist(i, p) < 9); if (loose) return { x: loose.x, z: loose.z, mode: 'walk', use: true, want: t => t.k === 'item', stop: 0.5 };
    // 挑一條礦脈就挖到它沒了為止（用實際要走的路程來比，不然隔著一道牆的會被當成最近的）
    const ok = t => t && t.ore > 0 && open(t) && !(t.k === 'goldvein' && (p.inv.gold || 0) >= 2); let v = ok(w.things[p.vi]) ? w.things[p.vi] : null;
    if (!v) { let bs = 1e9; for (const t of w.things) { if ((t.k !== 'vein' && t.k !== 'goldvein') || !ok(t)) continue; const sc = (w.pathLen(p.x, p.z, t.ux, t.uz) + ((t.i * 7 + p.i * 5) % 7)) / (t.k === 'goldvein' ? 2.5 : 1); if (sc < bs) { bs = sc; v = t; } } p.vi = v ? v.i : -1; }
    if (!v) return p.inv.gold ? useThing(w, p, hop, 'dump') : cageAt(p);
    if (Math.hypot(v.ux - p.x, v.uz - p.z) < 3 && p.inv.lantern > 0 && !lampLit(w, v.ux, v.uz, 0.6)) placeLant(p); // 到了礦脈旁邊：先放一盞燈
    return useThing(w, p, v, 'mine');
  }
  return game;
}
const HINT = { mine: '按住 A 挖（很吵，牠們聽得到）', item: '按 A 扛起來', dump: '按住 A 把礦倒進礦斗', charge: '按住 A 換一顆電池', lant: '按住 A 拿一盞礦燈（最多帶兩盞）', lamp: '按 A 把礦燈放在地上：亮的地方牠們不敢進來', bell: '按住 A 搖鈴，叫籠子下來', dyn: '按住 A 拿炸藥', set: '按住 A 裝炸藥', revive: '按住 A 把人拉起來', put: '按 A 把礦放下' };

// 這一款特有的畫面：牠們（只有被光照到才看得見）、三處落盤、爆炸的閃光
function view(V, game) {
  const st = game.st, g = st.g, w = game.world, figs = st.crawl.map(m => { const f = new Crawler({ tall: 0.96 + (m.id % 3) * 0.04 }); V.scene.g.add(f.g); return f; }), bl = new T.PointLight('#ffb060', 0, 14, 1.4); V.scene.g.add(bl); let blT = 0;
  const falls = ['fall', 'fall2', 'fall3'].map(id => { const th = w.byId[id], kit = new Kit(); addProp(kit, th, V.scene.map.thingM(th)); const m = kit.build(V.scene.mats); V.scene.g.add(m); return { th, m }; });
  return {
    update(dt) {
      st.crawl.forEach((m, i) => { const f = figs[i]; f.place(m.x, m.z, m.state === 'drag' ? m.face + Math.PI : m.face); f.pose(dt, { speed: m.sp, state: m.state === 'lurk' ? 'lurk' : m.state === 'pounce' ? 'pounce' : m.state === 'drag' ? 'drag' : m.state === 'flee' && m.t < 0.45 ? 'hiss' : 'crawl' }); });
      for (const f of falls) f.m.visible = !f.th.gone; blT = Math.max(0, blT - dt); bl.intensity = blT > 0 ? 60 * blT : 0;
    },
    onEv(e, H) {
      if (e.k === 'pick2') H.P('pickaxe', { p: 0.9 + Math.random() * 0.2 }); else if (e.k === 'dump') { H.P('rattle'); H.P('thud', { d: 0.1 }); } else if (e.k === 'cHiss') H.P('hiss', { p: 0.9 + Math.random() * 0.3 }); else if (e.k === 'cPounce') H.P('growl', { p: 1.7, v: 0.8 });
      else if (e.k === 'grab') { H.killcam?.(e.x, e.z, 0.95, e.mx, e.mz); H.P('scream'); H.audio.play('sting'); H.hud.scare('crawl'); H.fxTo(e.p, 'scare', '被拖走了：喊人用光照牠'); H.stage?.glitch(0.8); H.stage?.dir.shake(0.6); }
      else if (e.k === 'cDrop') { H.P('hiss', { v: 1.3 }); H.fxTo(e.p, 'good', '牠放手了'); } else if (e.k === 'taken') { H.audio.play('sting'); H.P('scream', { p: 0.8, v: 0.7 }); H.hud.scare('dark'); }
      else if (e.k === 'whistle') H.P('whistle'); else if (e.k === 'lantOut') H.P('flick'); else if (e.k === 'leave') H.P('rumble');
      else if (e.k === 'blast') { H.P('blast'); bl.position.set(e.x, 1.2, e.z); blT = 0.5; H.stage?.flash(1, [1, 0.85, 0.6]); H.stage?.dir.shake(1.6); H.stage?.glitch(0.6); }
    },
    dispose() { for (const f of figs) f.dispose(); for (const f of falls) freeKit(f.m); V.scene.g.remove(bl); },
  };
}

const ART = `<img alt="" src="${new URL('../assets/posters/mine.jpg', import.meta.url).href}">`;
export default {
  id: 'mine', chars: ['crawler'], name: '坑底', en: 'THE PIT', tag: '牠們不敢進到光裡', kind: '合作．搬運撤離', unit: '班', min: 1, max: 6, hue: 28, look: 'warm', amb: 'mine', music: ['mine.calm', 'mine.chase'], art: ART,
  pitch: '封了三十年的礦坑，礦還在，裡面的東西也還在。牠們沒見過光，光照得到的地方不敢進來——可是扛著礦石的人，騰不出手拿燈。哨音一響，籠子就上去，不等人。',
  how: ['對著礦脈按住 A 挖，礦石扛回籠子間的礦斗。扛著的人沒有光，也不能跑。', '牠們怕光，照到就退；沒被照到的人會被撲倒拖走——用光照牠，牠才放手。', '礦燈可以放在地上（空手按 A），亮的那一圈牠們進不來。手電筒沒電要回籠子間充。'],
  chapters: [{ name: '一坑', sub: '交夠礦，哨音響之前回到籠子' }, { name: '落盤', sub: '炸開斜坑，下面才有金', lines: ['上面兩坑的礦不夠交了。', '到炸藥庫拿炸藥，裝在斜坑的落盤上：引線八秒，離遠一點。', '下面有金礦：金塊放口袋，一個算三。'] }, { name: '坑底', sub: '最底下那一層，是牠們的窩', lines: ['業績要靠坑底的金礦才交得出來。', '牠們比上面多很多。', '路很遠：算好時間，哨音響了還在下面的人上不來。'] }],
  map: mine, make, view, scene: { frame: 'team', glow: 1.0 },
};
