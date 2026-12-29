// 《送煞》：合作調查驅邪。每個人的手機就是一樣儀器（羅盤、溫度計、收音機、香、筊），讀數只有自己看得到，要用喊的告訴隊友。
// 查出古厝裡是哪一種鬼 → 到正廳神桌前定名 → 在埕上守住三個火盆開壇送走。血量是肩上的三把火。
import { Sim, Walker } from '../core/sim.js';
import { house } from '../maps/house.js';
import { clamp, damp, wrapAng, pick, shuffle, noise } from '../core/util.js';
import { Wraith } from '../core/actors.js';
import * as T from '../vendor/three-kit.js';

// 五種跡象：C 羅盤亂轉｜T 冷到結霜｜R 收音機有回應｜X 香燒成兩短一長｜J 連三個聖筊。每種鬼有其中三種
export const EV = { C: ['羅盤', '羅盤亂轉'], T: ['溫度計', '冷到結霜'], R: ['收音機', '收音機有回應'], X: ['香', '兩短一長'], J: ['筊', '連三聖筊'] };
export const GHOSTS = {
  water: { name: '水鬼', ev: 'TRX', quirk: '走過的地方留下水漬', look: { char: 'ghostf', tint: '#3f5558', rough: 0.62, color: '#bcd0d0', tall: 1.06, glow: '#6fa3b8' } },
  hungry: { name: '餓鬼', ev: 'CXJ', quirk: '神桌上的供品會不見', look: { char: 'gaunt', tall: 1.04, glow: '#a09a70' } },
  mosin: { name: '魔神仔', ev: 'CRJ', quirk: '會笑；碰到人就把人帶去竹林', look: { char: 'gaunt', tall: 0.62, color: '#8a8f78', crouch: 0.62, glow: '#8fae78', eyes: 1.1 } },
  paper: { name: '紙人', ev: 'TCX', quirk: '被手電筒照著就不動', look: { char: 'effigy', glow: '#c8a0a8', aura: 0.07 } },
  lonely: { name: '孤魂', ev: 'TRJ', quirk: '專找落單的人', look: { char: 'ghostf', tint: '#cfcabb', shy: true, tall: 1.06, glow: '#c8d4e0' } },
  fierce: { name: '凶煞', ev: 'CRX', quirk: '發作時所有的燈一起熄', look: { char: 'ghostf', tint: '#7a1512', tall: 1.2, glow: '#c84030', aura: 0.15, eyes: 0.9 } },
};
const IDS = Object.keys(GHOSTS), ROOMS = ['kitchen', 'bed1', 'bed2', 'study', 'store', 'barn', 'guest', 'paper'];
// 三夜：第一次起煞幾秒後、之後隔多久、一次多久、鬼的速度、多久鬧一次、會不會換房間、藏起幾種跡象
const NIGHT = [{ name: '頭夜', first: 80, every: 66, dur: 17, speed: 2.75, ev: 15 }, { name: '二夜', first: 58, every: 52, dur: 21, speed: 2.9, ev: 12, move: 105 }, { name: '尾夜', first: 46, every: 44, dur: 24, speed: 3.05, ev: 9.5, hide: 1 }];
const SAY = ['出……去……', '還……我……', '好……冷……', '在……你……後面……', '誰……', '不……要……走……'];

function make(env) {
  const nt = env.chapter | 0, N = NIGHT[nt], w = house(), sim = new Sim(env, w, { canRun: false, canHold: false, stepWalk: 0, stepSneak: 0 }), st = sim.st, rng = env.rng, n = env.ps.length;
  const pool = IDS.filter(id => !(env.bank?.used || []).includes(id)), type = env.opts?.ghost || pick(rng, pool.length ? pool : IDS), G = GHOSTS[type]; if (env.bank) (env.bank.used ||= []).push(type);
  const g = (st.g = { nt, type, room: pick(rng, ROOMS), hideEv: N.hide ? pick(rng, [...G.ev]) : '', phase: 'find', evid: {}, roomKnown: false, anger: 0, huntT: 0, evT: N.ev * 0.7, moved: false, t: 0, offer: 3, strikes: 0, named: '', voteT: 0, prog: 0, wrongT: 0, fuel: [0.7, 0.7, 0.7], wards: [], puddles: [], lampsOff: 0, vis: 0, glimpse: 0, still: false, hits: 0, intro: 1.2 });
  st.threat = 0; st.chase = false; st.over = null; st.film = 'songsha';
  const has = L => G.ev.includes(L) && L !== g.hideEv, need = N.hide ? 2 : 3, say = (text, who = '') => sim.ev('sub', { text, who }), toast = (text, tone = '') => sim.ev('toast', { text, tone }), fxTo = (p, kind, text) => sim.ev('padfx', { p: p.i, kind, text });
  const per = n <= 1 ? 5 : n === 2 ? 3 : n <= 4 ? 2 : 1, LET = 'CTRXJ';
  env.ps.forEach((info, i) => { const s = w.spots.spawn[i % 6], p = sim.add(info, s.x, s.z, Math.PI); Object.assign(p, { flames: 3, tools: [...Array.from({ length: per }, (_, j) => LET[(i * per + j) % 5]), 'W'], ti: 0, found: '', temp: 25, cSpin: 0, cmp: 0, ask: 0, radio: [0, ''], inc: null, incS: [1, 1, 1, 0], blk: [0, '', 0], blkT: 0, ward: 1, relit: false, vote: '', dark: 0 }); });
  const R0 = w.byId[g.room], gh = new Walker(w, R0.cx, R0.cz, 0.3); st.ghost = gh; gh.state = 'roam'; gh.wait = 1; gh.tgt = null; gh.retT = 0; gh.blockT = 0;
  const altar = w.byId.altar, BZ = ['b0', 'b1', 'b2'].map(id => w.byId[id]), room = () => w.byId[g.room], inRoom = p => w.roomAt(p.x, p.z)?.id === g.room, alive = () => sim.alive(), tool = p => p.tools[p.ti];
  const drain = n <= 1 ? 0.018 : n === 2 ? 0.03 : n === 3 ? 0.044 : 0.055, ritK = n <= 1 ? 0.94 : n === 2 ? 1.03 : 1.12, rageK = n <= 1 ? 0.14 : n === 2 ? 0.22 : 0.3; // 人越少：火盆燒得越慢、開壇時祂也沒那麼兇

  // ── 互動：神桌（招魂、點火、定名）、火盆（添火）、躲藏（只有起煞時）──
  sim.on.thing = (p, th) => {
    if (th.id === 'altar') { if (g.phase === 'ritual') return p.paper >= 3 ? { k: 'no', label: '', hint: '金紙拿滿了：去火盆燒' } : { k: 'paper', label: '拿', hold: 0.6, fn: () => { p.paper = 3; sim.ev('sfx', { n: 'search', x: p.x, z: p.z, v: 0.5 }); } }; if (g.phase !== 'find') return null; if (st.ps.some(q => q.state === 'down')) return { k: 'call', label: '招魂', hold: 3, fn: () => { for (const q of st.ps) if (q.state === 'down') { sim.revive(q, p); q.flames = 1; q.x = altar.x + (q.i % 3) - 1; q.z = altar.z + 1.6; } sim.ev('relight', { x: altar.x, z: altar.z }); toast('魂叫回來了', 'good'); } }; if (p.flames < 3 && !p.relit) return { k: 'relight', label: '點火', hold: 2.5, fn: () => { p.flames = 3; p.relit = true; sim.ev('relight', { x: p.x, z: p.z }); fxTo(p, 'good', '三把火點回來了（每夜一次）'); } }; return { k: 'name', label: '定名', hold: 1.5, fn: openVote }; }
    if (th.k === 'brazier') return g.phase !== 'ritual' ? null : p.paper > 0 ? { k: 'feed', label: '燒', hold: 0.7, fn: () => { const i = BZ.indexOf(th); p.paper--; g.fuel[i] = Math.min(1, g.fuel[i] + 0.36); p.stat.feed = (p.stat.feed || 0) + 1; sim.ev('sfx', { n: 'fire', x: th.x, z: th.z, v: 0.5 }); } } : { k: 'no', label: '', hint: '金紙燒完了：回正廳神桌拿' };
    if (th.hide) return gh.state === 'hunt' || gh.state === 'ritual' ? undefined : null; if (th.search) return null; return undefined;
  };
  sim.on.revive = () => false; // 失魂的人要到神桌前招魂，不能直接拉起來
  // 沒有對著東西時，A 是用手上的儀器
  sim.on.free = p => { const t = tool(p); if (g.phase === 'vote') return null; if (t === 'R') return p.ask > 0 ? null : { k: 'ask', label: '問', fn: () => { p.ask = 2.3; p.radio = [1, '']; fxTo(p, 'static'); } }; if (t === 'X') return { k: 'inc', label: '插香', fn: () => plant(p) }; if (t === 'J') return p.blkT > 0 ? null : { k: 'blk', label: '擲', fn: () => { p.blkT = 1.5; p.blk = [1, '', p.blk[2]]; fxTo(p, 'clack'); } }; if (t === 'W') return p.ward > 0 ? { k: 'ward', label: '貼符', fn: () => { p.ward--; g.wards.push({ id: sim.ids++, x: p.x, z: p.z, r: 1.5, t: 13 }); sim.ev('ward', { x: p.x, z: p.z }); } } : null; return null; };
  sim.on.b = (p, down) => { if (down && p.state === 'ok' && g.phase !== 'vote') { p.ti = (p.ti + 1) % p.tools.length; sim.ev('padfx', { p: p.i, kind: 'buzz' }); } };
  function plant(p) { if (p.inc?.it) p.inc.it.gone = true; const it = sim.item('incense', p.x + Math.sin(p.face) * 0.4, p.z + Math.cos(p.face) * 0.4, { big: 1.6 }); p.inc = { x: it.x, z: it.z, t: 0, near: 0, it }; p.incS = [1, 1, 1, 1]; sim.ev('sfx', { n: 'fire', x: it.x, z: it.z, v: 0.3 }); }
  function found(p, L) { if (g.evid[L] || p.found === L) return; p.found = L; fxTo(p, 'good', `${EV[L][1]}！按「回報」告訴大家`); }
  function report(p) { const L = p.found; if (!L) return; p.found = ''; if (g.evid[L]) return; g.evid[L] = p.name; p.stat.ev = (p.stat.ev || 0) + 1; g.roomKnown = true; toast(`${p.name} 回報：${EV[L][1]}`, 'good'); sim.ev('sfx', { n: 'pick' }); sim.ev('obj'); const c = cands(); if (Object.keys(g.evid).length >= need) say(c.length === 1 ? `跡象齊了。到正廳神桌前定名：${GHOSTS[c[0]].name}。` : `跡象齊了，但還有 ${c.length} 種可能。看祂的習性，再到神桌前定名。`); }
  const cands = () => IDS.filter(id => Object.keys(g.evid).every(L => GHOSTS[id].ev.includes(L)));
  function openVote(p) { if (g.phase !== 'find') return; g.phase = 'vote'; g.voteT = 18; for (const q of st.ps) q.vote = ''; sim.ev('sfx', { n: 'bell', v: 0.5, p: 1.6 }); toast('定名：每個人在手機上選', ''); sim.ev('obj'); }
  function closeVote() { const cnt = {}; for (const q of alive()) if (q.vote) cnt[q.vote] = (cnt[q.vote] || 0) + 1; const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; if (!top) { g.phase = 'find'; toast('沒有人選，定名取消'); sim.ev('obj'); return; } g.named = top[0]; startRitual(); }
  function startRitual() { g.phase = 'ritual'; g.prog = 0; g.wrongT = 0; g.fuel = [0.75, 0.75, 0.75]; for (const id of ['Lb0', 'Lb1', 'Lb2']) w.byId[id].on = true; for (const q of st.ps) q.paper = 3; dim(true); gh.state = 'ritual'; gh.x = room().cx; gh.z = room().cz; gh.path = null; g.vis = 1; sim.ev('ritual', { name: GHOSTS[g.named].name }); say(`開壇——送「${GHOSTS[g.named].name}」。到埕上燒金紙，守住三個火盆。`); sim.ev('obj'); }
  function wrong() { g.strikes++; g.phase = 'find'; gh.state = 'roam'; dim(false); g.vis = 0; g.anger = 0.5; g.named = ''; for (const id of ['Lb0', 'Lb1', 'Lb2']) w.byId[id].on = false; sim.ev('wrong'); if (g.strikes >= 2) return finish(false, '名字又錯了'); say('火盆自己熄了。祂不認這個名字——再查一次。'); sim.ev('obj'); }
  const indoor = l => l.group !== 'moon' && l.group !== 'brazier'; function black(off) { for (const l of w.lamps) if (indoor(l)) l.on = !off; } /* 凶煞的全黑 */ function dim(on) { for (const l of w.lamps) if (indoor(l)) { l.f0 ??= l.flick || 0; l.flick = on ? 3 : l.f0; } } // 起煞：每一盞燈都變成快壞掉的樣子，忽明忽滅
  function hit(p) {
    p.flames--; p.safe = 3; g.hits++; p.stat.hit = (p.stat.hit || 0) + 1; sim.ev('ghostHit', { p: p.i, x: p.x, z: p.z, left: p.flames });
    if (type === 'mosin' && p.flames > 0) { const s = pick(rng, w.spots.grove); p.x = s.x; p.z = s.z; sim.ev('taken', { p: p.i }); fxTo(p, 'scare', '你被帶到竹林了'); } else fxTo(p, 'scare', p.flames > 0 ? `肩上的火熄了一把（剩 ${p.flames}）` : '三把火全熄：失魂了');
    if (p.flames <= 0) { if (n <= 1 && !g.blessed) { g.blessed = true; p.flames = 1; p.safe = 6; p.lock = 1.6; [p.x, p.z] = w.free(altar.x, altar.z + 1.6); sim.ev('relight', { x: p.x, z: p.z }); toast('祖先保佑：你在神桌前醒過來（只有這一次）', 'good'); fxTo(p, 'good', '祖先保佑：只剩一把火'); } else { sim.down(p, 'soul'); toast(n <= 1 ? '三把火全熄了' : `${p.name} 失魂了：到神桌前招魂`, 'bad'); } }
    for (let k = 0; k < 12; k++) { const a = rng() * 6.28, d = 6 + rng() * 3, [fx, fz] = w.free(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 4); if (Math.hypot(fx - p.x, fz - p.z) > 4.5) { gh.x = fx; gh.z = fz; gh.path = null; break; } } gh.retT = 1.2;
  }
  // ── 鬼 ──
  function stepGhost(dt) {
    const al = alive().filter(p => p.state === 'ok'), R = room(); g.glimpse = Math.max(0, g.glimpse - dt); gh.retT -= dt; g.still = false;
    if (gh.state === 'roam') {
      if (gh.wait > 0) { gh.wait -= dt; gh.sp = damp(gh.sp, 0, 6, dt); if (gh.wait <= 0) gh.aim(R.x + 0.5 + rng() * (R.w - 1), R.z + 0.5 + rng() * (R.h - 1)); } else if (gh.go(dt, 0.8)) gh.wait = 1.5 + rng() * 3;
      g.anger += (dt / N.first) * (g.t < N.first ? 1 : N.first / N.every) * (al.some(inRoom) ? 1.5 : 1) * (n <= 1 ? 0.8 : 1); g.evT -= dt; if (g.evT <= 0) { g.evT = N.ev * (0.7 + rng() * 0.6); haunt(al); } if (g.anger >= 1 && al.length) startHunt(); g.vis = g.glimpse > 0 ? 1 : 0;
    } else {
      const rit = gh.state === 'ritual'; if (!rit) { g.huntT -= dt; if (type === 'lonely' && al.length > 1 && al.every(p => al.some(q => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 4.5))) g.huntT -= dt; if (g.huntT <= 0) return endHunt(); }
      g.vis = 1; if (type === 'paper' && sim.litBy(gh.x, gh.z, null, true)) { g.still = true; gh.sp = 0; return; } // 紙人：被光照著就不動
      if (gh.retT <= 0 || !gh.tgt || gh.tgt.state !== 'ok') { { gh.retT = 1; let best = null, bs = 1e9; for (const p of al) { if (p.safe > 0) continue; let sc = Math.hypot(p.x - gh.x, p.z - gh.z); if (type === 'lonely') sc -= Math.min(12, ...al.filter(q => q !== p).map(q => Math.hypot(q.x - p.x, q.z - p.z)), 12) * 1.5; if (rit && BZ.some(b => Math.hypot(b.x - p.x, b.z - p.z) < 2)) sc -= 4; if (g.wards.some(wd => Math.hypot(wd.x - p.x, wd.z - p.z) < wd.r) || (rit && BZ.some((b, i) => g.fuel[i] > 0.5 && Math.hypot(b.x - p.x, b.z - p.z) < 1.5))) sc += 30; if (sc < bs) { bs = sc; best = p; } } gh.tgt = best; } }
      const t = gh.tgt; if (!t) { gh.sp = damp(gh.sp, 0, 6, dt); gh.rage = 0; return; } const see = w.los(gh.x, gh.z, t.x, t.z); gh.rage = see ? Math.min(1, (gh.rage || 0) + dt / 3.5) : Math.max(0, (gh.rage || 0) - dt / 1.5); /* 看得到人就越追越快；躲到牆後、門後它就慢下來 */ gh.aim(t.x, t.z); const ox = gh.x, oz = gh.z; gh.go(dt, N.speed * (type === 'fierce' ? 1.06 : 1) * (rit ? ritK : 1) * (1 + gh.rage * rageK));
      const safe = rit ? [...g.wards, ...BZ.filter((b, i) => g.fuel[i] > 0.5).map(b => ({ x: b.x, z: b.z, r: 1.75 }))] : g.wards; for (const wd of safe) if (Math.hypot(gh.x - wd.x, gh.z - wd.z) < wd.r + 0.3) { gh.x = ox; gh.z = oz; gh.sp = 0; gh.blockT += dt; const bi = BZ.findIndex(b => b.x === wd.x && b.z === wd.z); if (bi >= 0) g.fuel[bi] = Math.max(0, g.fuel[bi] - dt * 0.09); /* 祂貼在火盆外面時，那一盆的火會被煞氣壓下去 */ if (gh.blockT > 3) { gh.blockT = 0; gh.tgt = null; gh.retT = 0; } } // 符圈、燒得旺的火盆：祂靠不過來
      if (t.safe <= 0 && Math.hypot(t.x - gh.x, t.z - gh.z) < 0.85 && w.los(gh.x, gh.z, t.x, t.z)) { if (rit) { let bi = 0, bd = 1e9; BZ.forEach((b, i) => { const d = Math.hypot(b.x - t.x, b.z - t.z); if (d < bd) { bd = d; bi = i; } }); if (bd < 2.5) g.fuel[bi] = Math.max(0, g.fuel[bi] - 0.45); } hit(t); gh.tgt = null; }
    }
  }
  // 平常的鬧：敲、耳語、關門、熄燈，加上每種鬼自己的習性
  function haunt(al) {
    const near = al.filter(p => Math.hypot(p.x - gh.x, p.z - gh.z) < 9).sort((a, b) => Math.hypot(a.x - gh.x, a.z - gh.z) - Math.hypot(b.x - gh.x, b.z - gh.z)), p = near[0], r = rng();
    if (type === 'water') g.puddles.push({ id: sim.ids++, x: gh.x, z: gh.z }); if (type === 'hungry' && g.offer > 0 && rng() < 0.5) { g.offer--; sim.ev('offer', { left: g.offer }); toast('神桌上的供品少了一樣'); } if (type === 'mosin' && rng() < 0.6) sim.ev('sfx', { n: 'giggle', x: gh.x, z: gh.z });
    if (type === 'fierce' && rng() < 0.45) { g.lampsOff = 5; black(true); for (const q of al) q.dark = 5; sim.ev('blackout'); toast('所有的燈同時熄了', 'bad'); return; }
    if (type === 'lonely') { const lone = al.filter(q => al.every(o => o === q || Math.hypot(o.x - q.x, o.z - q.z) > 6))[0]; if (lone) { fxTo(lone, 'whisper', '（有人在你耳邊說話）'); return; } }
    if (!p) { sim.ev('sfx', { n: 'knock', x: gh.x, z: gh.z, v: 0.6 }); return; }
    if (r < 0.25) { fxTo(p, 'whisper', '（有人在你耳邊說話）'); } else if (r < 0.5) { let bd = 1e9, door = null; for (const d of w.doors) { const dd = Math.hypot(d.x - p.x, d.z - p.z); if (dd < bd) { bd = dd; door = d; } } if (door && bd < 7) { w.slam(door, 2.5); sim.ev('slam', { x: door.x, z: door.z }); } } else if (r < 0.7) { let bd = 1e9, lamp = null; for (const l of w.lamps) { if (!l.on || l.group === 'moon') continue; const dd = Math.hypot(l.x - p.x, l.z - p.z); if (dd < bd) { bd = dd; lamp = l; } } if (lamp) { lamp.on = false; lamp.offT = 12; sim.ev('sfx', { n: 'flick', x: lamp.x, z: lamp.z }); } }
    else if (r < 0.85 && w.los(gh.x, gh.z, p.x, p.z)) { g.glimpse = 0.7; sim.ev('glimpse', { x: gh.x, z: gh.z }); } else sim.ev('sfx', { n: 'knock', x: gh.x, z: gh.z });
  }
  function startHunt() { gh.state = 'hunt'; g.huntT = N.dur * (n <= 1 ? 0.7 : 1); gh.rage = 0; g.anger = 0; gh.tgt = null; gh.retT = 0; dim(true); sim.ev('huntStart', { x: gh.x, z: gh.z }); toast('起煞了：跑、躲、或站進符圈', 'bad'); for (const p of st.ps) if (!p.bot) fxTo(p, 'cold', ''); }
  function endHunt() { gh.state = 'roam'; g.vis = 0; gh.x = room().cx; gh.z = room().cz; gh.path = null; gh.wait = 2; dim(false); sim.ev('huntEnd'); for (const p of st.ps) if (p.state === 'hide') sim.unhide(p); }
  function finish(win, why = '') { st.over = { win, title: win ? (nt === 2 ? '三夜平安' : '送走了') : why || '全員失魂', sub: win ? `是「${G.name}」：${G.quirk}` : `祂是「${G.name}」`, rows: st.ps.map(p => ({ name: p.name, col: p.col, cells: [p.stat.ev || 0, p.stat.hit || 0, (p.stat.feed || 0) + ' 張'] })), head: ['回報跡象', '被熄火', '燒金紙'] }; sim.ev(win ? 'win' : 'lose'); if (win) sim.ev('banish', { x: gh.x, z: gh.z }); }

  const game = {
    sim, st, world: w,
    update(dt) {
      if (st.over) return; sim.step(dt); g.t += dt; const al = alive();
      if (g.intro > 0) { g.intro -= dt; if (g.intro <= 0) say(['這間厝不乾淨。先查出祂在哪一間、是哪一種，才送得走。', '第二夜。祂知道你們來了，不會一直待在同一間。', '最後一夜。祂會藏起一種跡象——要看祂的習性來分辨。'][nt]); }
      w.stepDoors(dt, [...al.filter(p => p.state === 'ok'), ...(gh.state === 'roam' ? [] : [gh])], (k, d) => sim.ev(k === 'doorOpen' ? 'door' : 'doorShut', { x: d.x, z: d.z, quiet: false }));
      stepGhost(dt); if (st.over) return;
      for (const l of w.lamps) if (l.offT > 0) { l.offT -= dt; if (l.offT <= 0 && g.lampsOff <= 0) l.on = true; } if (g.lampsOff > 0) { g.lampsOff -= dt; if (g.lampsOff <= 0) black(false); }
      g.wards = g.wards.filter(wd => (wd.t -= dt) > 0); if (N.move && !g.moved && g.t > N.move && g.phase === 'find' && gh.state === 'roam') { g.moved = true; g.room = pick(rng, ROOMS.filter(r => r !== g.room)); g.roomKnown = false; gh.x = room().cx; gh.z = room().cz; gh.path = null; say('……那股寒氣散了。祂換地方了。'); sim.ev('obj'); }
      // 每個人手上的儀器
      const hot = gh.state !== 'roam'; let thr = 0;
      for (const p of st.ps) {
        const dg = Math.hypot(p.x - gh.x, p.z - gh.z), inR = inRoom(p), t = tool(p), ok = p.state === 'ok'; p.dark = Math.max(0, p.dark - dt); p.lightK = p.dark > 0 ? 0 : hot ? 0.35 + 0.5 * (noise(st.t * 13 + p.i * 7) > 0 ? 1 : 0.2) : dg < 4 ? 0.7 + 0.3 * (noise(st.t * 11 + p.i * 3) > -0.3 ? 1 : 0.3) : 1; p.slow = hot ? 1.42 : 1; p.near = hot ? clamp(1 - dg / 12, 0, 1) : clamp(0.55 - dg / 14, 0, 0.5); p.scared = hot && dg < 6 && p.mode === 'idle'; if (ok || p.state === 'hide') thr = Math.max(thr, p.near);
        const tt = inR ? (has('T') ? 1.5 : 13) : 25.5; p.temp = damp(p.temp, tt + noise(st.t * 0.7 + p.i * 9) * 0.6, inR ? 0.42 : 0.9, dt); if (ok && t === 'T') { if (p.temp < 16 && !g.roomKnown && inR) { g.roomKnown = true; toast(`${p.name} 發現：${room().name}特別冷`, 'good'); sim.ev('obj'); } if (p.temp < 5) found(p, 'T'); }
        const spin = ok && t === 'C' && has('C') && dg < 4.3 && !hot; p.cSpin = spin ? p.cSpin + dt : Math.max(0, p.cSpin - dt * 2); p.spin = spin; const k = clamp(1 - dg / 10, 0, 1); p.cmp = spin ? p.cmp + dt * 14 : damp(p.cmp, wrapAng(Math.atan2(gh.x - p.x, -(gh.z - p.z))) * k + noise(st.t * 2 + p.i) * 0.12, 4, dt); if (p.cSpin > 1.8) found(p, 'C');
        if (p.ask > 0) { p.ask -= dt; if (p.ask <= 0) { const yes = has('R') && dg < 6.5 && rng() < 0.8 && ok; p.radio = yes ? [2, pick(rng, SAY)] : [3, '……']; if (yes) { fxTo(p, 'whisper'); found(p, 'R'); } p.radioT = 3.5; } } else if (p.radioT > 0) { p.radioT -= dt; if (p.radioT <= 0) p.radio = [0, '']; }
        if (p.inc) { const c = p.inc; c.t += dt; if (Math.hypot(c.x - gh.x, c.z - gh.z) < 3.6 || w.roomAt(c.x, c.z)?.id === g.room) c.near += dt; const u = Math.min(1, c.t / 17), bad = has('X') && c.near > c.t * 0.55; p.incS = [1 - u * (bad ? 0.95 : 0.6), 1 - u * (bad ? 0.9 : 0.58), 1 - u * (bad ? 0.3 : 0.62), 1]; if (c.t >= 17) { p.incS[3] = bad ? 3 : 2; c.it.gone = true; p.inc = null; if (bad) found(p, 'X'); else fxTo(p, 'note', '三支香一樣長：沒事'); } }
        if (p.blkT > 0) { p.blkT -= dt; if (p.blkT <= 0) { const pr = has('J') && dg < 6.5 ? 0.8 : 0.5; let res = rng() < pr ? 'S' : rng() < 0.5 ? 'X' : 'Y'; if (res === 'S' && !(has('J') && dg < 6.5) && p.blk[2] >= 2) res = 'X'; const streak = res === 'S' ? p.blk[2] + 1 : 0; p.blk = [2, res, streak]; fxTo(p, 'clack'); if (streak >= 3) found(p, 'J'); } }
      }
      st.threat = hot ? Math.max(0.7, thr) : thr; st.chase = hot; st.music = g.phase === 'ritual' ? 2 : hot ? 1 : 0;
      if (g.phase === 'vote') { g.voteT -= dt; if (g.voteT <= 0 || (al.length && al.every(p => p.vote || p.bot && (p.vote = botVote())))) closeVote(); }
      if (g.phase === 'ritual') { const right = g.named === type; let lit = 0; for (let i = 0; i < 3; i++) { g.fuel[i] = Math.max(0, g.fuel[i] - dt * drain); const L = w.byId['Lb' + i]; L.power = 0.25 + g.fuel[i]; L.on = g.fuel[i] > 0.02; if (g.fuel[i] > 0.02) lit++; } if (lit === 3) g.prog += (dt / 42) * (right ? 1 : g.prog < 0.3 ? 1 : 0); else g.prog = Math.max(0, g.prog - dt * 0.03 * (3 - lit)); if (!right) { g.wrongT += dt; if (g.wrongT > 15) wrong(); } if (g.prog >= 1) finish(true); if (lit === 0 && !st.over && g.phase === 'ritual') { g.outT = (g.outT || 0) + dt; if (g.outT > 4) wrong(); } else g.outT = 0; }
      if (!al.length && !st.over) finish(false);
    },
    press(p, b, down) { const q = p.sp; if (q) sim.press(q, b, down); },
    tap(p, b) { const q = p.sp; if (!q) return; if (b === 'report') report(q); else if (b.startsWith('vote:') && g.phase === 'vote' && GHOSTS[b.slice(5)]) { q.vote = b.slice(5); sim.ev('sfx', { n: 'ui' }); } else if (b.startsWith('tool:')) { const i = +b.slice(5); if (i >= 0 && i < q.tools.length) q.ti = i; } },
    bot(p, dt) { const q = p.sp; if (q) sim.bot(q, dt, botGoal(q, dt)); },
    join(info) { const s = w.spots.spawn[st.ps.length % 6], p = sim.add(info, s.x, s.z, Math.PI); Object.assign(p, { flames: 3, tools: ['C', 'T', 'W'], ti: 0, found: '', temp: 25, cSpin: 0, cmp: 0, ask: 0, radio: [0, ''], inc: null, incS: [1, 1, 1, 0], blk: [0, '', 0], blkT: 0, ward: 1, relit: false, vote: '', dark: 0 }); },
    pad(p) {
      const q = p.sp; if (!q) return { mode: 'wait', text: '下一夜加入' }; if (q.state === 'down') return { mode: 'play', a: '', b: '', tone: 'down', note: '失魂了：等隊友到正廳神桌前招魂', panel: { k: 'tool', key: 'down', tool: '', tools: [] } };
      if (g.phase === 'vote') return { mode: 'play', a: '', b: '', note: `定名：選一種（${Math.ceil(g.voteT)} 秒）`, panel: { k: 'vote', key: 'v' + Object.keys(g.evid).join(''), list: IDS.map(id => [id, GHOSTS[id].name, [...GHOSTS[id].ev].map(L => EV[L][0]).join('・'), GHOSTS[id].quirk, cands().includes(id) ? 1 : 0]), mine: q.vote, evid: Object.keys(g.evid).map(L => EV[L][0]).join('、') } };
      if (q.state === 'hide') return { mode: 'play', a: '出來', b: '', tone: 'hide', note: '躲好了，等煞氣過去', panel: { k: 'tool', key: 'hide', tool: '', tools: [] } };
      const t = q.act ? q.act.t : q.tgt, tl = tool(q), hot = gh.state !== 'roam'; return { mode: 'play', a: q.act ? '…' : t?.label || '', b: '換', tone: hot && q.near > 0.5 ? 'danger' : '', note: t?.hint || (t && HINT[t.k] && !['ask', 'inc', 'blk', 'ward'].includes(t.k) ? HINT[t.k] : hot ? (g.phase === 'ritual' ? '在火盆邊按住 A 燒金紙。火旺的火盆旁邊是安全的' : '起煞了：離祂遠一點，或躲進衣櫃、桌下') : TIP[tl]), inv: g.phase === 'ritual' ? '金紙 ×' + (q.paper || 0) : '', panel: { k: 'tool', key: tl + q.tools.join(''), tool: tl, tools: q.tools, found: q.found ? EV[q.found][1] : '' } };
    },
    pv(p) { const q = p.sp; if (!q) return null; const t = tool(q), o = { hb: +(q.near || 0).toFixed(2), fl: q.flames, found: q.found }; if (t === 'C') { o.cmp = +q.cmp.toFixed(2); o.spin = q.spin ? 1 : 0; } else if (t === 'T') o.tmp = +q.temp.toFixed(1); else if (t === 'R') o.rad = q.radio; else if (t === 'X') o.inc = q.incS.map(v => +v.toFixed(2)); else if (t === 'J') o.blk = [q.blkT > 0 ? 1 : q.blk[0], q.blk[1], q.blk[2]]; else if (t === 'W') o.ward = q.ward; return o; },
    hud() {
      const ne = Object.keys(g.evid).length, c = cands(), o = [{ t: g.roomKnown ? `祂在：${room().name}` : '找出祂在哪一間（溫度計會變冷、羅盤會偏過去）', done: g.roomKnown, now: !g.roomKnown }, { t: `蒐集跡象（${ne} / ${need}）${ne ? '：' + Object.keys(g.evid).map(L => EV[L][1]).join('、') : ''}`, done: ne >= need, now: g.roomKnown && ne < need }, { t: ne ? `可能是：${c.map(id => GHOSTS[id].name).join('、')}` : '到正廳神桌前定名', done: g.phase === 'ritual', now: ne >= need && g.phase !== 'ritual' }, { t: g.phase === 'ritual' ? `開壇送「${GHOSTS[g.named].name}」：燒金紙，守住三個火盆` : '開壇：在埕上燒金紙，守住三個火盆', now: g.phase === 'ritual' }];
      const top = [{ k: '名字錯了', v: `${g.strikes} / 2`, tone: g.strikes ? 'bad' : '' }]; if (g.phase === 'ritual') top.unshift({ k: '送煞', v: Math.round(g.prog * 100) + '%', tone: 'good big' }); else if (g.phase === 'vote') top.unshift({ k: '定名', v: Math.ceil(g.voteT), tone: 'big' }); else top.unshift({ k: '煞氣', v: gh.state === 'hunt' ? '起煞' : Math.round(g.anger * 100) + '%', tone: g.anger > 0.75 || gh.state === 'hunt' ? 'bad' : '' });
      return { film: '送煞', chapter: `${N.name}`, obj: o, top };
    },
    cards() { return st.ps.map(p => ({ name: p.name, col: p.col, st: p.state === 'down' ? '失魂' : p.state === 'hide' ? '躲藏中' : p.found ? '有發現！' : p.tools.filter(L => L !== 'W').map(L => EV[L][0]).join('・'), dim: p.state === 'down', bars: [{ k: '火', v: p.flames / 3, tone: p.flames <= 1 ? 'bad' : 'bat' }] })); },
  };
  const botVote = () => (rng() < 0.75 ? type : pick(rng, cands()));
  // 電腦玩家：到祂在的房間，把手上的儀器輪流用一遍；起煞就跑；開壇就各守一個火盆
  function botGoal(p, dt) {
    const b = (p.sb ||= { t: 0, fled: null }), dg = Math.hypot(p.x - gh.x, p.z - gh.z), R = room(); if (p.found) report(p);
    if (st.ps.some(q => q.state === 'down') && gh.state === 'roam' && g.phase === 'find' && (p.i === alive()[0]?.i)) { const [ax, az] = w.approach(altar, p.x, p.z); return { x: ax, z: az, at: [altar.x, altar.z], mode: 'walk', use: true, want: t => t.k === 'call', stop: 0.3 }; }
    if (g.phase === 'ritual') { if (b.bz == null || g.fuel[b.bz] > 0.93) { const taken = st.ps.filter(q => q !== p && q.sb && q.state === 'ok').map(q => q.sb.bz), order = [0, 1, 2].sort((u, v) => g.fuel[u] - g.fuel[v]); b.bz = order.find(i => !taken.includes(i)) ?? order[0]; } const tb = BZ[b.bz]; if (dg < 2.2 && p.safe <= 0) { const a = Math.atan2(p.x - gh.x, p.z - gh.z), [fx, fz] = w.free(p.x + Math.sin(a) * 4, p.z + Math.cos(a) * 4, 3); return { x: fx, z: fz, mode: 'walk' }; } if (!(p.paper > 0)) { const [cx, cz] = w.approach(altar, p.x, p.z); return { x: cx, z: cz, at: [altar.x, altar.z], mode: 'walk', use: true, want: t => t.k === 'paper', stop: 0.3 }; } const [ax, az] = w.approach(tb, p.x, p.z); return { x: ax, z: az, at: [tb.x, tb.z], mode: 'walk', use: true, want: t => t.k === 'feed', stop: 0.3 }; }
    if (gh.state === 'hunt') { const inW = g.wards.find(wd => Math.hypot(wd.x - p.x, wd.z - p.z) < wd.r - 0.2 && wd.t > 0.6); if (inW) return { x: p.x, z: p.z }; if (dg < 4.2 && p.ward > 0 && p.safe <= 0) { p.ti = p.tools.indexOf('W'); if (p.bt && p.bt.aT <= 0 && p.tgt?.k === 'ward') { p.bt.aT = 0.5; sim.press(p, 'a', true); } return { x: p.x, z: p.z }; } if (dg < 9) { const s = w.spots.patrol.reduce((u, v) => (Math.hypot(v.x - gh.x, v.z - gh.z) - Math.hypot(v.x - p.x, v.z - p.z) * 0.5 > Math.hypot(u.x - gh.x, u.z - gh.z) - Math.hypot(u.x - p.x, u.z - p.z) * 0.5 ? v : u)); return { x: s.x, z: s.z, mode: 'walk', stop: 1 }; } return { x: p.x, z: p.z }; }
    if (g.phase === 'vote') { if (!p.vote) p.vote = botVote(); return { x: p.x, z: p.z }; } if (p.flames <= 1 && !p.relit && g.phase === 'find') { const [ax, az] = w.approach(altar, p.x, p.z); return { x: ax, z: az, at: [altar.x, altar.z], mode: 'walk', use: true, want: t => t.k === 'relight', stop: 0.3 }; }
    if (Object.keys(g.evid).length >= need) { const [ax, az] = w.approach(altar, p.x, p.z); return { x: ax, z: az, at: [altar.x, altar.z], mode: 'walk', use: true, want: t => t.k === 'name', stop: 0.3 }; }
    // 在祂的房間裡，把還沒確認的儀器一樣一樣試
    const todo = p.tools.filter(L => L !== 'W' && !g.evid[L] && !(p.tried || (p.tried = {}))[L]); if (!inRoom(p)) return { x: R.cx + ((p.i % 3) - 1) * 0.8, z: R.cz + ((p.i % 2) - 0.5), mode: 'walk', stop: 0.8 };
    if (todo.length) { const L = todo[0]; p.ti = p.tools.indexOf(L); b.t += dt; const lim = { C: 9, T: 9, R: 14, X: 19, J: 16 }[L]; if (b.t > lim) { p.tried[L] = 1; b.t = 0; } if ((L === 'R' || L === 'J' || (L === 'X' && !p.inc && b.t < 1)) && p.tgt && ['ask', 'blk', 'inc'].includes(p.tgt.k)) { if (p.bt && p.bt.aT <= 0) { p.bt.aT = 0.6; sim.press(p, 'a', true); } } if (L === 'C') return { x: gh.x, z: gh.z, mode: 'sneak', stop: 2.5 }; return { x: p.x, z: p.z }; }
    p.tried = {}; return { x: R.cx, z: R.cz, mode: 'walk', stop: 1.2 };
  }
  return game;
}
const HINT = { paper: '按住 A 拿金紙', call: '按住 A 招魂：把失魂的隊友叫回來', relight: '按住 A 把三把火點回來（每夜一次）', name: '按住 A 開始定名（大家在手機上選）', feed: '按住 A 燒一張金紙', hide: '按 A 躲進去' };
const TIP = { C: '羅盤：指針會偏向祂；在祂身邊「亂轉」才算跡象', T: '溫度計：祂在的房間特別冷；掉到 5 度以下才算跡象', R: '收音機：在祂附近按 A 問話，有回應才算跡象', X: '香：按 A 插在祂的房間裡，等它燒完看長短', J: '筊：在祂附近按 A 擲筊，連三個聖筊才算跡象', W: '符：按 A 貼在地上，祂進不了這一圈（每夜一張）' };

// 這一款特有的畫面：鬼、水漬、符圈、火盆的火
function view(V, game) {
  const st = game.st, g = st.g, w = game.world, ghost = new Wraith(GHOSTS[g.type].look); V.scene.g.add(ghost.g); ghost.alpha(0); let a = 0; const grab = { x: 0, z: 0, t: 0 }, marks = new Map(), ringG = new T.RingGeometry(0.9, 1, 40), discG = new T.CircleGeometry(1, 20), own = [ringG, discG];
  const flames = ['b0', 'b1', 'b2'].map(id => { const b = w.byId[id], m = new T.Mesh(new T.ConeGeometry(0.22, 0.7, 7), new T.MeshBasicMaterial({ color: new T.Color(3, 1.1, 0.25), toneMapped: false, transparent: true, opacity: 0.9 })); m.position.set(b.x, 0.95, b.z); m.visible = false; V.scene.g.add(m); own.push(m.geometry, m.material); return m; });
  const mark = (id, mk) => { let m = marks.get(id); if (!m) { m = mk(); V.scene.g.add(m); marks.set(id, m); } m.userData.seen = true; return m; };
  return {
    update(dt) {
      const q = st.ghost; a = damp(a, g.vis, g.vis ? 10 : 3, dt); if (grab.t > 0) { grab.t -= dt; ghost.alpha(1); ghost.place(grab.x, grab.z, 0); ghost.pose(dt, { eye: V.stage.cam.position, speed: 0, state: 'lunge' }); } /* 熄掉最後一把火的那一下：特寫裡祂就貼在人背後（規則上祂已經退開了） */
      else { ghost.alpha(a * (g.glimpse > 0 && q.state === 'roam' ? 0.7 : 1)); ghost.place(q.x, q.z, q.face); ghost.pose(dt, { eye: V.stage.cam.position, speed: q.sp, state: g.still ? 'still' : q.state === 'roam' ? 'roam' : 'hunt' }); }
      for (const m of marks.values()) m.userData.seen = false;
      for (const pd of g.puddles) mark('p' + pd.id, () => { const m = new T.Mesh(discG, V.scene.mats.wet); m.rotation.x = -Math.PI / 2; m.position.set(pd.x, 0.012, pd.z); m.scale.set(0.5, 0.36, 1); return m; });
      for (const wd of g.wards) { const m = mark('w' + wd.id, () => { const mm = new T.Mesh(ringG, new T.MeshBasicMaterial({ color: new T.Color(2.4, 1.7, 0.4), transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false })); mm.rotation.x = -Math.PI / 2; mm.position.set(wd.x, 0.04, wd.z); mm.scale.setScalar(wd.r); own.push(mm.material); return mm; }); m.material.opacity = Math.min(0.9, wd.t / 3) * (0.75 + 0.25 * Math.sin(st.t * 9)); }
      for (const [id, m] of marks) if (!m.userData.seen) { V.scene.g.remove(m); marks.delete(id); }
      flames.forEach((m, i) => { const f = g.phase === 'ritual' ? g.fuel[i] : 0; m.visible = f > 0.02; m.scale.set(0.6 + f * 0.9, (0.5 + f * 1.3) * (0.9 + 0.2 * Math.sin(st.t * 17 + i * 2)), 0.6 + f * 0.9); });
    },
    tags(list) { const q = st.ghost; if (a > 0.4 && q.state !== 'roam') { const [x, y] = V.stage.project(q.x, 2.2, q.z); list.push({ id: 'ghost', x, y, name: g.still ? '不動' : '煞', col: '#ff5a3c', cls: 'note', a }); } if (g.phase === 'ritual') ['b0', 'b1', 'b2'].forEach((id, i) => { const b = w.byId[id], [x, y] = V.stage.project(b.x, 1.9, b.z); list.push({ id, x, y, name: g.fuel[i] > 0.02 ? '火盆' : '熄了', col: g.fuel[i] > 0.3 ? '#ffb060' : '#ff5a3c', breath: g.fuel[i], a: 1 }); }); },
    onEv(e, H) {
      if (e.k === 'huntStart') { H.audio.play('sting'); H.P('growl'); H.stage?.glitch(0.9); H.stage?.dir.shake(0.6); H.stage?.flash(0.4, [0.6, 0.05, 0.03]); } else if (e.k === 'huntEnd') H.audio.play('stingSoft'); else if (e.k === 'ghostHit') { if (e.left <= 0 && H.killcam) { grab.x = e.x; grab.z = e.z - 0.8; grab.t = 1.2; H.killcam(e.x, e.z, 1.2, grab.x, grab.z); } H.P('shriek', { p: 0.85 }); H.hud.scare(e.left <= 0 ? 'g-' + g.type : 'red'); /* 三把火全熄的那一下，才整張臉衝出來 */ H.stage?.dir.shake(0.8); H.stage?.glitch(0.8); }
      else if (e.k === 'glimpse') { H.P('stingSoft'); H.stage?.glitch(0.4); } else if (e.k === 'taken') H.P('giggle'); else if (e.k === 'ward') H.P('burn', { v: 0.6 }); else if (e.k === 'relight') H.P('fire'); else if (e.k === 'ritual') { H.audio.play('bell', { p: 0.6 }); H.audio.play('sting', { v: 0.6 }); H.stage?.dir.shake(0.4); }
      else if (e.k === 'wrong') { H.audio.play('blackout'); H.audio.play('lose', { v: 0.5 }); H.stage?.glitch(1); } else if (e.k === 'banish') { H.P('fire'); H.audio.play('bell', { p: 0.8 }); H.stage?.flash(0.8, [1, 0.85, 0.5]); }
    },
    dispose() { ghost.dispose(); for (const m of marks.values()) V.scene.g.remove(m); for (const m of flames) V.scene.g.remove(m); for (const x of own) x.dispose?.(); },
  };
}

// 海報：大廳那段 3D 近景的劇照（怎麼重拍寫在 tools/posters.md）
const ART = `<img alt="" src="${new URL('../assets/posters/songsha.jpg', import.meta.url).href}">`;

export default {
  id: 'songsha', chars: ['ghostf', 'gaunt', 'effigy'], name: '送煞', en: 'SONG SHA', tag: '查出祂的名字，才送得走', kind: '合作調查', unit: '夜', min: 1, max: 6, hue: 8, look: 'warm', amb: 'house', music: ['songsha.calm', 'songsha.hunt', 'songsha.ritual'], art: ART,
  pitch: '一座沒人敢住的三合院。你們每個人的手機，就是一樣抓鬼的儀器——讀數只有自己看得到。查出祂在哪一間、是哪一種，叫出祂的名字，才能開壇送走。',
  how: ['B 換儀器，A 使用。羅盤、溫度計、收音機、香、筊，各自會出現一種「跡象」；手機出現跡象就按「回報」。', '六種鬼各有三種跡象。蒐集夠了，到正廳神桌前按住 A 定名，大家在手機上投票。', '起煞時祂會現形追人：跑、躲、或貼符；被碰到會熄掉肩上一把火，三把全熄就失魂。定名後到埕上燒金紙，守住三個火盆。'],
  chapters: [{ name: '頭夜', sub: '三種跡象都查得到' }, { name: '二夜', sub: '祂會換房間', lines: ['祂不會一直待在同一間：寒氣散了，就要重新找。', '起煞更頻繁。'] }, { name: '尾夜', sub: '祂藏起了一種跡象', lines: ['只查得到兩種跡象，會剩下兩三種可能。', '看祂的習性分辨：水漬、供品、笑聲、怕光、找落單的、熄燈。'] }],
  map: house, make, view, scene: { frame: 'team' },
};
