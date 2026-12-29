// 《鬼抓人》：1 對多。一位玩家當鬼——大螢幕上看不到鬼，只有被手電筒照到才現形；鬼靠自己手機上的雷達找人。
// 學生要撕下所有名牌、敲響校鐘、等校門打開逃出去。被鬼撲到會被定身，隊友可以救。學生關掉手電筒，就連自己也看不到自己。
import { Sim } from '../core/sim.js';
import { school } from '../maps/school.js';
import { clamp, damp, wrapAng, pick, shuffle, noise } from '../core/util.js';
import { Wraith } from '../core/actors.js';
import { Kit, addProp, mx, freeKit } from '../core/props.js';

// 三節課：名牌數、時間（秒）、鬼的速度、特殊規則
const RD = [{ name: '放學', items: 4, time: 300, ghost: 2.9 }, { name: '雷雨', items: 4, time: 300, ghost: 2.95, rain: true, drain: 1.25 }, { name: '點名', items: 5, time: 330, ghost: 3.05, roll: true }];
const LUNGE = { wind: 0.55, dash: 0.26, dist: 3.8, hit: 0.8, rec: 1.0, cd: 4, cdHit: 6 }, SNUFF = { r: 7.5, secs: 4.5, cd: 16 }, BURN = { need: 1.2, stun: 2.8, immune: 6, slow: 0.55 }; // 光剋鬼（被光束照住時不能撲）、熄燈剋光、摸黑和躲藏剋雷達

function make(env) {
  const rd = env.chapter | 0, R = RD[rd], w = school({ rain: !!R.rain }), sim = new Sim(env, w, { canHold: false, stepWalk: 3, stepRun: 7.5, run: 3.9, stamina: 4, rest: 7 }), st = sim.st, rng = env.rng;
  // 誰當鬼：有兩個以上的真人就輪流；只有一個真人時，第二節換他當鬼；都沒有（測試）就照順序
  const hum = env.ps.filter(p => !p.bot), gInfo = hum.length >= 2 ? hum[rd % hum.length] : hum.length === 1 ? (rd === 1 ? hum[0] : env.ps.find(p => p.bot) || hum[0]) : env.ps[rd % env.ps.length];
  const gs0 = pick(rng, w.spots.ghost), sp = w.spots.spawn; let k = 0, ghost = null; const kids = [];
  for (const info of env.ps) { if (info === gInfo) { ghost = sim.add(info, gs0.x, gs0.z, 0); Object.assign(ghost, { npc: true, light: false, quiet: 0, slow: R.ghost / 2.3, role: 'ghost', noRun: true }); } else { const s = sp[k++ % sp.length], p = sim.add(info, s.x, s.z, Math.PI); p.role = 'kid'; p.vis = 1; kids.push(p); } }
  const g = (st.g = { rd, t: R.time, items: R.items, got: 0, bell: 0, gateT: 0, open: false, escaped: 0, freezes: 0, gs: 'roam', gt: 0, cdA: 1.5, cdB: 6, burn: 0, immune: 0, vis: 0, flash: 0, boltT: 14, rollT: 25, marked: -1, markT: 0, pings: [], lampT: 0, dir: 0, hitN: 0, splash: 0, ghost: ghost.i, intro: 1 });
  st.threat = 0; st.chase = false; st.over = null; st.film = 'tag'; st.ghost = ghost;
  const say = (text, who = '') => sim.ev('sub', { text, who }), toast = (text, tone = '') => sim.ev('toast', { text, tone }), fxTo = (p, kind, text) => sim.ev('padfx', { p: p.i, kind, text });
  for (const s of shuffle(rng, w.spots.tag).slice(0, R.items)) sim.item('nametag', s.x, s.z, { float: true, room: w.byId[s.room].name, big: 2 });
  const bell = w.byId.bell, GZ = p => p.x > 20.3 && p.x < 24.7 && p.z > 21.3, active = () => kids.filter(p => p.state === 'ok' || p.state === 'hide');

  // ── 學生的互動 ──
  sim.on.item = (p, it) => (p.npc ? null : { k: 'item', label: '撕', hold: 2.2, it, tick(q, dt, a) { if (!a.pinged) { a.pinged = true; sim.ev('rip', { x: it.x, z: it.z }); if (!ghost.bot) fxTo(ghost, 'note', `有人在撕名牌：${it.room}`); g.pings.push({ x: it.x, z: it.z, t: st.t + 2 }); } } });
  sim.on.pick = (p, it) => { g.got++; p.stat.items = (p.stat.items || 0) + 1; toast(`名牌 ${g.got} / ${g.items}`, 'good'); if (g.got >= g.items) say('名牌都撕下來了。去川堂敲鐘，校門才會開。'); sim.ev('obj'); return true; };
  sim.on.thing = (p, th) => { if (p.npc) return null; if (th.id === 'bell') return g.bell ? null : g.got >= g.items ? { k: 'ring', label: '敲', hold: 2, fn: ringBell } : { k: 'no', label: '', hint: `還有 ${g.items - g.got} 張名牌沒撕` }; if (th.search) return null; return undefined; };
  sim.on.revive = (p, o) => ({ k: 'revive', label: '救', hold: 2, o });
  sim.on.revived = (p, by) => { p.frozen = false; p.safe = 3; p.light = false; sim.ev('thaw', { p: p.i }); };
  sim.on.free = p => (p.npc ? null : { k: 'light', label: p.light ? '關燈' : '開燈', fn: () => light(p, !p.light) });
  sim.on.noise = (nz, src) => { if (src && !src.npc && nz.r >= 2.5) g.pings.push({ x: nz.x, z: nz.z, t: st.t + 1.4 }); };
  function light(p, on) { if (on && (p.dark > 0 || p.bat < 0.12)) { fxTo(p, 'note', p.dark > 0 ? '手電筒被弄熄了，等一下' : '沒電了，關著會慢慢回充'); return; } p.light = on; sim.ev('sfx', { n: 'ui', x: p.x, z: p.z, p: on ? 1.4 : 0.8, v: 0.5 }); }
  function ringBell(p) { g.bell = 1; g.gateT = 20; p.stat.bell = 1; sim.ev('bell', { x: bell.x, z: bell.z }); st.rings.push({ id: sim.ids++, x: bell.x, z: bell.z, r: 26, kind: 'bell', t: 0, by: -1 }); for (const q of kids) q.reveal = 3; say('鐘響了。校門二十秒後打開——鬼也聽到了。'); sim.ev('obj'); }
  function freeze(p) { if (p.state === 'hide') sim.unhide(p, true); if (p.state !== 'ok') return; sim.down(p, 'ghost'); p.frozen = true; p.light = false; g.freezes++; g.hitN++; ghost.stat.freezes = (ghost.stat.freezes || 0) + 1; sim.ev('freeze', { p: p.i, x: p.x, z: p.z }); toast(`${p.name} 被定身了`, 'bad'); }

  // ── 鬼的兩顆鍵：A 撲、B 熄燈 ──
  function ghostBtn(b, down) {
    if (!down || st.over || g.gs !== 'roam') return;
    if (b === 'a' && g.cdA <= 0 && g.burn > 0.12) { if (!ghost.bot) fxTo(ghost, 'note', '被光照住，撲不出去'); return; }
    if (b === 'a' && g.cdA <= 0) { g.gs = 'wind'; g.gt = LUNGE.wind; g.dir = ghost.face; g.hitN = 0; ghost.lock = LUNGE.wind + LUNGE.dash + 0.1; sim.ev('wind', { x: ghost.x, z: ghost.z }); }
    else if (b === 'b' && g.cdB <= 0) { g.cdB = SNUFF.cd; let n = 0; for (const p of kids) if (p.state === 'ok' && Math.hypot(p.x - ghost.x, p.z - ghost.z) < SNUFF.r) { p.dark = SNUFF.secs; if (p.light) n++; p.light = false; fxTo(p, 'cold', '手電筒熄了！'); } for (const l of w.lamps) if (l.group !== 'moon' && Math.hypot(l.x - ghost.x, l.z - ghost.z) < 9) { l.offT = 7; l.on = false; } sim.ev('snuff', { x: ghost.x, z: ghost.z, n }); }
  }
  const lampLit = (x, z) => { for (const l of w.lamps) if ((l.lv || 0) > 0.35 && l.group !== 'moon' && Math.hypot(l.x - x, l.z - z) < l.range * 0.5 && w.los(l.x, l.z, x, z)) return true; return false; };

  function stepGhost(dt) {
    g.cdA = Math.max(0, g.cdA - dt); g.cdB = Math.max(0, g.cdB - dt); g.immune = Math.max(0, g.immune - dt); g.gt -= dt; const base = R.ghost / 2.3;
    if (g.gs === 'wind') { ghost.face = g.dir; if (g.gt <= 0) { g.gs = 'dash'; g.gt = LUNGE.dash; sim.ev('lunge', { x: ghost.x, z: ghost.z }); } }
    else if (g.gs === 'dash') {
      const v = LUNGE.dist / LUNGE.dash, n = 4; for (let i = 0; i < n; i++) { [ghost.x, ghost.z] = w.slide(ghost.x + Math.sin(g.dir) * v * dt / n, ghost.z + Math.cos(g.dir) * v * dt / n, 0.3); for (const p of kids) if (p.state === 'ok' && p.safe <= 0 && Math.hypot(p.x - ghost.x, p.z - ghost.z) < LUNGE.hit && w.los(ghost.x, ghost.z, p.x, p.z)) freeze(p); for (const th of w.things) if (th.hide && th.in.length && Math.hypot(th.x - ghost.x, th.z - ghost.z) < 1.15) { sim.ev('slam', { x: th.x, z: th.z }); for (const i2 of [...th.in]) freeze(st.ps[i2]); } }
      if (g.gt <= 0) { g.gs = 'rec'; g.gt = g.hitN ? 0.5 : LUNGE.rec; ghost.lock = g.gt; }
    } else if (g.gs === 'rec') { if (g.gt <= 0) { g.gs = 'roam'; g.cdA = g.hitN ? LUNGE.cdHit : LUNGE.cd; } } // 抓到人之後要等比較久才能再撲：留時間給同學來救
    else if (g.gs === 'stun') { ghost.lock = 0.2; if (g.gt <= 0) g.gs = 'roam'; }
    // 被手電筒的光束照到：現形、變慢，照久了會暈
    const by = g.gs === 'stun' || g.immune > 0 ? null : sim.litBy(ghost.x, ghost.z, null, true); if (by) { g.burn += dt; ghost.slow = base * BURN.slow; if (g.burn >= BURN.need && (g.gs === 'roam' || g.gs === 'rec')) { g.gs = 'stun'; g.gt = BURN.stun; g.immune = BURN.immune; g.burn = 0; by.stat.stuns = (by.stat.stuns || 0) + 1; sim.ev('stun', { x: ghost.x, z: ghost.z, p: by.i }); fxTo(ghost, 'hit', '被光照暈了'); } } else { g.burn = Math.max(0, g.burn - dt * 0.7); ghost.slow = base; }
    // 雨天：鬼踩過中庭的積水會濺起水花
    if (R.rain && ghost.sp > 0.5 && w.zoneAt(ghost.x, ghost.z).out) { g.splash += ghost.sp * dt; if (g.splash > 1.1) { g.splash = 0; st.rings.push({ id: sim.ids++, x: ghost.x, z: ghost.z, r: 1.3, kind: 'splash', t: 0, by: -1 }); sim.ev('sfx', { n: 'splash', x: ghost.x, z: ghost.z, v: 0.5 }); } }
    g.vis = g.gs !== 'roam' || g.flash > 0 || sim.litBy(ghost.x, ghost.z) || lampLit(ghost.x, ghost.z) ? 1 : 0;
  }
  function finish() {
    const left = kids.filter(p => p.state !== 'gone').length, pts = p => (p.npc ? left * 2 + (p.stat.freezes || 0) : (p.stat.esc ? 3 : 0) + (p.stat.items || 0) + (p.stat.saves || 0) + (p.stat.stuns || 0)), bank = env.bank || {};
    const rows = st.ps.map(p => { const v = pts(p), key = p.pid || p.name; bank[key] = (bank[key] || 0) + v; return { name: p.name, col: p.col, cells: [p.npc ? '鬼' : p.stat.esc ? '逃出' : p.frozen ? '定身' : '沒逃出', v, bank[key]], tot: bank[key] }; }), top = Math.max(...rows.map(r => r.tot)); for (const r of rows) r.best = r.tot === top;
    st.over = { win: g.escaped > 0, title: g.escaped ? `${g.escaped} 人逃出校門` : '全員留校', sub: rd === 2 ? `三節課結束：${rows.filter(r => r.best).map(r => r.name).join('、')} 最高分` : `這一節的鬼是 ${ghost.name}，抓到 ${g.freezes} 次`, rows, head: ['結果', '這一節', '累計'] }; sim.ev(g.escaped ? 'win' : 'lose');
  }

  const game = {
    sim, st, world: w,
    update(dt) {
      if (st.over) return; sim.step(dt); g.t -= dt; g.flash = Math.max(0, g.flash - dt);
      if (g.intro > 0) { g.intro -= dt; if (g.intro <= 0) say(['放學了。你們之中有一個人，不是人。', '下雨了。閃電的時候，什麼都看得見。', '廣播在點名。被叫到名字的人，藏不住。'][rd]); }
      w.stepDoors(dt, [...kids.filter(p => p.state === 'ok'), ...(g.gs === 'stun' ? [] : [ghost])], (kd, d, by) => { if (kd === 'doorOpen') { sim.ev('door', { x: d.x, z: d.z, quiet: by.npc || by.mode === 'sneak' }); if (!by.npc && by.mode !== 'sneak') sim.noise(d.x, d.z, 3.5, 'door', by); } else sim.ev('doorShut', { x: d.x, z: d.z }); });
      stepGhost(dt);
      // 學生：電池、被弄熄、看不看得見
      let thr = 0; for (const p of kids) {
        p.dark = Math.max(0, (p.dark || 0) - dt); p.reveal = Math.max(0, (p.reveal || 0) - dt); if (p.light) { p.bat = Math.max(0, p.bat - (dt / 75) * (R.drain || 1)); if (p.bat <= 0) { p.light = false; fxTo(p, 'note', '手電筒沒電了'); } } else p.bat = Math.min(1, p.bat + dt / 50);
        const d = Math.hypot(p.x - ghost.x, p.z - ghost.z), cold = clamp(1 - d / 7, 0, 1); p.cold = cold; p.near = cold; p.lightK = d < 4.5 ? 0.45 + 0.55 * (noise(st.t * 15 + p.i * 5) > 0 ? 1 : 0.2) : 1; if (p.state === 'ok' || p.state === 'hide') thr = Math.max(thr, cold);
        p.vis = p.frozen || g.flash > 0 || p.reveal > 0 || g.marked === p.i || (p.light && p.lightK > 0.3) || sim.litBy(p.x, p.z, p) || lampLit(p.x, p.z) ? 1 : 0; p.mark = g.marked === p.i ? '點名' : '';
        if (g.open && p.state === 'ok' && GZ(p)) { p.state = 'gone'; g.escaped++; p.stat.esc = 1; sim.ev('escape', { p: p.i, x: p.x, z: p.z }); toast(`${p.name} 逃出去了`, 'good'); sim.ev('obj'); }
      }
      st.threat = g.gs === 'wind' || g.gs === 'dash' ? 1 : thr; st.chase = thr > 0.55 || g.gs !== 'roam';
      for (const l of w.lamps) if (l.offT > 0) { l.offT -= dt; if (l.offT <= 0) l.on = true; }
      if (g.bell && !g.open) { g.gateT -= dt; if (g.gateT <= 0) { g.open = true; sim.ev('gateOpen', { x: 22.5, z: 22.5 }); toast('校門開了：快跑', 'good'); sim.ev('obj'); w.byId.exitLamp && (w.byId.exitLamp.power = 1.6); } }
      if (R.rain) { g.boltT -= dt; if (g.boltT <= 0) { g.boltT = 15 + rng() * 14; g.flash = 0.6; sim.ev('thunder'); } }
      if (R.roll) { g.markT -= dt; if (g.markT <= 0) g.marked = -1; g.rollT -= dt; if (g.rollT <= 0) { g.rollT = 36 + rng() * 8; const a = active(); if (a.length) { const p = pick(rng, a); g.marked = p.i; g.markT = 6; sim.ev('roll', { p: p.i, name: p.name }); fxTo(p, 'hit', '你被點名了！全校都看得到你'); } } }
      g.pings = g.pings.filter(q => q.t > st.t);
      if (!active().length || g.t <= 0) finish();
    },
    press(p, b, down) { const q = p.sp; if (!q) return; if (q.npc) ghostBtn(b, down); else sim.press(q, b, down); },
    bot(p, dt) { const q = p.sp; if (!q) return; if (q.npc) botGhost(q, dt); else sim.bot(q, dt, botKid(q)); },
    pad(p) {
      const q = p.sp; if (!q) return { mode: 'wait', text: '下一節加入' };
      if (q.npc) return { mode: 'play', a: g.gs === 'roam' && g.cdA <= 0 && g.burn <= 0.12 ? '撲' : '', b: g.cdB <= 0 && g.gs === 'roam' ? '熄燈' : '', tone: 'ghost', note: g.gs === 'stun' ? '被光照暈了…' : g.burn > 0.2 ? '被手電筒照到了！會變慢，照太久會暈' : '你是鬼。大螢幕上看不到你——看這張地圖找人', panel: { k: 'radar', key: 'r' + rd, W: w.W, H: w.H, rows: radarRows } };
      if (q.state === 'gone') return { mode: 'wait', big: '逃', text: '你逃出校門了' }; if (q.frozen) return { mode: 'play', a: '', b: '', tone: 'frozen', note: '被定身了：等同學來救你', panel: { k: 'torch' } };
      if (q.state === 'hide') return { mode: 'play', a: '出來', b: '', tone: 'hide', note: '躲好了。鬼撲到這裡還是會被抓', panel: { k: 'torch' } };
      const t = q.act ? q.act.t : q.tgt; return { mode: 'play', a: q.act ? '…' : t?.label || '', b: '跑', tone: q.cold > 0.6 ? 'danger' : '', note: t?.hint || (t && t.k !== 'light' ? HINT[t.k] : '') || (q.dark > 0 ? '手電筒被鬼弄熄了' : q.cold > 0.6 ? '好冷——它就在旁邊' : q.light ? '光束照到鬼，鬼會現形變慢，照久了會暈' : '關著燈，大螢幕上連你自己都看不到你'), panel: { k: 'torch' } };
    },
    pv(p) {
      const q = p.sp; if (!q) return null; if (!q.npc) return { hb: +(q.cold || 0).toFixed(2), cold: +(q.cold || 0).toFixed(2), bat: +q.bat.toFixed(2), light: q.light ? 1 : 0, dark: q.dark > 0 ? 1 : 0, sta: +q.sta.toFixed(2), gait: q.mode, vis: q.vis };
      const bl = []; for (const k of kids) { if (k.state === 'gone') continue; const d = Math.hypot(k.x - q.x, k.z - q.z), ty = k.frozen ? 3 : k.state === 'hide' ? (d < 2.6 ? 2 : 0) : k.vis ? 1 : d < 3.6 ? 2 : 0; if (ty) bl.push([+k.x.toFixed(1), +k.z.toFixed(1), ty]); } for (const pg of g.pings) bl.push([+pg.x.toFixed(1), +pg.z.toFixed(1), 4]); for (const it of st.items) if (!it.gone) bl.push([it.x, it.z, 5]);
      return { x: +q.x.toFixed(2), z: +q.z.toFixed(2), f: +q.face.toFixed(2), bl, ca: +Math.min(1, g.cdA / LUNGE.cd).toFixed(2), cb: +(g.cdB / SNUFF.cd).toFixed(2), burn: +(g.burn / BURN.need).toFixed(2), vis: g.vis, bell: g.bell ? (g.open ? 2 : 1) : 0 };
    },
    hud() { const mm = Math.max(0, Math.ceil(g.t)), o = [{ t: `撕下名牌（${g.got} / ${g.items}）${g.got < g.items ? '：' + st.items.filter(i => !i.gone).map(i => i.room).join('、') : ''}`, done: g.got >= g.items, now: g.got < g.items }, { t: '到川堂敲響校鐘', done: !!g.bell, now: g.got >= g.items && !g.bell }, { t: g.bell && !g.open ? `校門還要 ${Math.ceil(g.gateT)} 秒才開` : '校門打開後，從川堂逃出去', done: false, now: !!g.bell }]; return { film: '鬼抓人', chapter: `第${'一二三'[rd]}節　${R.name}`, obj: o, top: [{ k: '天亮倒數', v: `${(mm / 60) | 0}:${String(mm % 60).padStart(2, '0')}`, tone: mm < 60 ? 'bad' : '' }, { k: '逃出', v: `${g.escaped} / ${kids.length}`, tone: g.escaped ? 'good' : '' }] }; },
    cards() { return st.ps.map(p => (p.npc ? { name: p.name, col: p.col, st: '鬼', dim: false, bars: [] } : { name: p.name, col: p.col, st: p.state === 'gone' ? '逃出' : p.frozen ? '定身' : p.state === 'hide' ? '躲藏中' : p.dark > 0 ? '燈被弄熄' : p.light ? '' : '摸黑', dim: p.frozen || p.state === 'gone', bars: [{ k: '電', v: p.bat, tone: p.bat < 0.2 ? 'bad' : 'bat' }, { k: '體力', v: p.sta, tone: 'sta' }] })); },
  };
  const radarRows = Array.from({ length: w.H }, (_, cz) => Array.from({ length: w.W }, (_, cx) => (w.tile(cx, cz) === 2 ? '1' : w.tile(cx, cz) === 0 ? '2' : w.bk[w.i(cx, cz)] === 2 ? '3' : '0')).join(''));

  // ── 電腦學生 ──
  function botKid(p) {
    if (p.frozen || p.state === 'gone') return null; const d = Math.hypot(ghost.x - p.x, ghost.z - p.z), know = g.vis || d < 5.5, setL = on => { if (p.light !== on && !(on && (p.dark > 0 || p.bat < 0.2))) p.light = on; };
    if (p.state === 'hide') return know && d < 7 ? { x: p.x, z: p.z, hide: true } : { x: p.x, z: p.z };
    if (p.dark > 0 && d < 10 && g.gs !== 'stun') { const s = w.spots.patrol.reduce((b2, q) => (Math.hypot(q.x - ghost.x, q.z - ghost.z) - Math.hypot(q.x - p.x, q.z - p.z) * 0.7 > Math.hypot(b2.x - ghost.x, b2.z - ghost.z) - Math.hypot(b2.x - p.x, b2.z - p.z) * 0.7 ? q : b2)); return { x: s.x, z: s.z, mode: 'run', stop: 1 }; } // 燈被弄熄：先跑再說
    if (know && d < 2.8 && g.gs !== 'stun') { setL(true); const a = Math.atan2(p.x - ghost.x, p.z - ghost.z) + (p.i % 2 ? 0.5 : -0.5), [fx, fz] = w.free(p.x + Math.sin(a) * 6, p.z + Math.cos(a) * 6, 4); return { x: fx, z: fz, mode: 'run' }; }
    if (know && d < 8.5 && g.gs !== 'stun' && w.los(p.x, p.z, ghost.x, ghost.z) && p.bat > 0.15 && !(p.dark > 0)) { setL(true); return { x: p.x, z: p.z, face: Math.atan2(ghost.x - p.x, ghost.z - p.z), stop: 9 }; } // 站住，用光照它
    const fr = kids.find(q => q.frozen && Math.hypot(q.x - ghost.x, q.z - ghost.z) > 5 && (q.i + p.i) % 2 === 0) || (active().length <= 1 ? kids.find(q => q.frozen && Math.hypot(q.x - ghost.x, q.z - ghost.z) > 4) : null); if (fr) { setL(true); return { x: fr.x, z: fr.z, mode: 'walk', use: true, want: t => t.k === 'revive', stop: 0.9 }; }
    if (g.got < g.items) { const left = st.items.filter(it => !it.gone).sort((u, v) => Math.hypot(u.x - p.x, u.z - p.z) - Math.hypot(v.x - p.x, v.z - p.z)), mine = kids.indexOf(p), best = left[Math.min(left.length - 1, mine % Math.max(1, Math.min(left.length, 3)))]; setL(true); return best ? { x: best.x, z: best.z, mode: 'walk', use: true, want: t => t.k === 'item', stop: 0.5 } : null; } // 大家分頭去撕，不要擠在同一張
    if (!g.bell) { setL(true); const [ax, az] = w.approach(bell, p.x, p.z); return { x: ax, z: az, at: [bell.x, bell.z], mode: 'walk', use: true, want: t => t.k === 'ring', stop: 0.3 }; }
    if (!g.open) { setL(false); return { x: 20.5 + (p.i % 4), z: 20.6, mode: 'sneak', stop: 0.6 }; } setL(true); return { x: 22.5, z: 22.2, mode: 'run', stop: 0.2 };
  }
  // ── 電腦鬼：往看得到、聽得到的人靠過去，夠近就撲；被照就熄燈 ──
  function botGhost(q, dt) {
    const b = (q.gb ||= { tgt: null, t: 0, aim: 0, spot: null, rest: 0, n: 0 }); b.t -= dt; b.rest -= dt; if (g.gs !== 'roam') { q.an.x = q.an.y = 0; return; } if (g.freezes > b.n) { b.n = g.freezes; b.rest = 7; b.tgt = null; b.spot = w.spots.patrol.reduce((u, v) => (Math.hypot(v.x - q.x, v.z - q.z) > Math.hypot(u.x - q.x, u.z - q.z) ? v : u)); } // 抓到一個之後先晃去別的地方
    if (g.burn > 0.7 && g.cdB <= 0) ghostBtn('b', true);
    if (b.t <= 0 && b.rest <= 0) { b.t = 0.35; let best = null, bd = 1e9; for (const k of kids) { if (k.state !== 'ok' || k.frozen) continue; const d = Math.hypot(k.x - q.x, k.z - q.z); if (!(k.vis || d < 3.6 || g.pings.some(pg => Math.hypot(pg.x - k.x, pg.z - k.z) < 2))) continue; if (d < bd) { bd = d; best = k; } } b.tgt = best; if (!best && (!b.spot || Math.hypot(b.spot.x - q.x, b.spot.z - q.z) < 1.5)) { const items = st.items.filter(i => !i.gone); b.spot = g.bell ? { x: 22.5, z: 20.5 } : rng() < 0.6 && items.length ? pick(rng, items) : pick(rng, w.spots.patrol); } }
    const t = b.rest > 0 ? null : b.tgt; if (t) { const d = Math.hypot(t.x - q.x, t.z - q.z), ang = Math.atan2(t.x - q.x, t.z - q.z); if (d < 3.4 && g.cdA <= 0 && w.los(q.x, q.z, t.x, t.z)) { b.aim += dt; q.an.x = Math.sin(ang) * 0.4; q.an.y = -Math.cos(ang) * 0.4; if (b.aim > 0.6 && Math.abs(wrapAng(ang - q.face)) < 0.3) { b.aim = 0; ghostBtn('a', true); } return; } b.aim = 0; sim.bot(q, dt, { x: t.x, z: t.z, mode: 'walk', stop: 0.6 }); } else if (b.spot) sim.bot(q, dt, { x: b.spot.x, z: b.spot.z, mode: 'walk', stop: 1.2 });
  }
  return game;
}
const HINT = { item: '按住 A 把名牌撕下來（鬼會知道你在哪一間）', revive: '按住 A 把同學救回來', ring: '按住 A 敲鐘', hide: '按 A 躲進去' };

// 這一款特有的畫面：鬼、會打開的校門、閃電
function view(V, game) {
  const st = game.st, g = st.g, w = game.world, ghost = new Wraith({ char: 'stalker', glow: '#8ea2ff', aura: 0.1, lamp: 1.3 }); V.scene.g.add(ghost.g); ghost.alpha(0); let a = 0, gx = 0;
  const kit = new Kit(), th = w.byId.gate; addProp(kit, th, V.scene.map.thingM(th)); const gate = kit.build(V.scene.mats); V.scene.g.add(gate);
  return {
    sync: () => ({ vis: p => (p.npc ? 0 : p.vis ?? 1), ringK: 1 }),
    update(dt) { const q = st.ghost; a = damp(a, g.vis, g.vis ? 16 : 2.2, dt); ghost.alpha(a); ghost.place(q.x, q.z, q.face); ghost.pose(dt, { eye: V.stage.cam.position, speed: q.sp, state: g.gs === 'wind' ? 'hunt' : g.gs === 'dash' ? 'lunge' : g.gs === 'stun' ? 'stun' : 'roam' }); gx = damp(gx, g.open ? 2.5 : 0, 2.5, dt); gate.position.x = gx; },
    tags(list) { const q = st.ghost; if (a > 0.3) { const [x, y] = V.stage.project(q.x, 2.2, q.z); list.push({ id: 'ghost', x, y, name: g.gs === 'stun' ? '暈' : '鬼', col: '#b673ff', cls: 'ghosty', a }); } for (const it of st.items) { if (it.gone || !(game.sim.litBy(it.x, it.z) || g.flash > 0)) continue; const [x, y] = V.stage.project(it.x, 0.9, it.z); list.push({ id: 'it' + it.id, x, y, name: '名牌', col: '#e8e2d2', a: 0.9 }); } },
    onEv(e, H) {
      if (e.k === 'wind') { H.P('shriek', { p: 1.25, v: 0.7 }); H.stage?.glitch(0.5); } else if (e.k === 'lunge') { H.P('lunge'); H.stage?.dir.shake(0.4); } else if (e.k === 'freeze') { H.killcam?.(e.x, e.z, 0.85, st.ghost.x, st.ghost.z); H.P('freeze'); H.hud.scare('mask'); H.fxTo(e.p, 'scare', '被抓到了：定身'); H.stage?.flash(0.35, [0.5, 0.75, 1]); H.stage?.dir.shake(0.6); }
      else if (e.k === 'thaw') H.P('thaw'); else if (e.k === 'stun') { H.P('burn'); H.stage?.flash(0.3, [1, 0.95, 0.8]); } else if (e.k === 'snuff') { H.audio.play('blackout'); H.stage?.glitch(0.6); } else if (e.k === 'bell') { H.P('bell'); H.P('bell', { d: 1.1, p: 1 }); H.stage?.dir.shake(0.3); }
      else if (e.k === 'gateOpen') { H.P('rumble'); H.P('ding', { d: 0.6 }); } else if (e.k === 'escape') H.P('pick', { p: 1.3 }); else if (e.k === 'thunder') { H.audio.play('thunder'); H.stage?.flash(0.95, [0.8, 0.86, 1]); } else if (e.k === 'roll') { H.audio.play('alarm', { v: 0.5 }); H.hud.toast(`廣播：三年二班 ${e.name}，請立刻到教務處`, 'bad'); } else if (e.k === 'rip') H.P('search');
    },
    dispose() { ghost.dispose(); freeKit(gate); },
  };
}

// 海報：大廳那段 3D 近景的劇照（怎麼重拍寫在 tools/posters.md）
const ART = `<img alt="" src="${new URL('../assets/posters/tag.jpg', import.meta.url).href}">`;

export default {
  id: 'tag', chars: ['stalker'], name: '鬼抓人', en: 'TAG', tag: '小時候玩的，這次是真的', kind: '1 對多對抗', unit: '節', min: 2, fill: 4, max: 6, hue: 232, look: 'blue', amb: 'school', music: ['tag.calm', 'tag.chase'], art: ART, always: true,
  pitch: '畢業二十年的同學會，約在早就廢校的母校。校門鎖上之後才發現：你們之中有一個人不是人——他在大螢幕上是隱形的，只有手電筒照到才會現形；而關掉手電筒的人，連自己也看不到自己。',
  how: ['一個人當鬼，手機上有私人地圖。A 是撲（抓到會定身），B 是把附近的燈全部弄熄。', '其他人：A 開關手電筒、撕名牌、救人，B 是跑。光束照住鬼，鬼就撲不出來，照久了還會暈。', '撕完名牌 → 到川堂敲鐘 → 校門打開就逃。三節課輪流當鬼，分數累計。'],
  chapters: [{ name: '放學', sub: '撕下四張名牌，敲鐘，逃出校門' }, { name: '雷雨', sub: '閃電的瞬間，什麼都看得見', lines: ['下雨了：鬼踩過中庭的積水會濺起水花。', '每隔一陣子打雷，那一瞬間所有人和鬼都會現形。'] }, { name: '點名', sub: '被廣播叫到名字的人，藏不住', lines: ['名牌變成五張。', '廣播會點名：被叫到的人有六秒鐘全校都看得到。'] }],
  map: school, make, view, scene: { frame: 'full', glow: 0.9 },
};
