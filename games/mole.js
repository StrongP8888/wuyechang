// 《內鬼》：推理背叛。高山測候所，暴風雪封山。隊員裡有一個已經不是人——只有他自己的手機知道。
// 隊員：做完各自的工作，把求救訊號發出去。宿主：站著按 B 讓整座測候所停電（大螢幕全黑，只有他的手機有地圖），在黑暗裡靠近人按 A。
// 看到屍體按 A 回報 → 回值班室開會 → 手機投票，把一個人趕進暴風雪。宿主全被趕出去，或訊號發出去：人贏。只剩一個人，或天線被吹斷：它贏。
// 三個晚上：第二夜可以驗血，第三夜它會傳染。分數累計。
// 規則全在 make()（不碰畫面）；view() 畫停電、雪、血、被趕出去的那一刻。
import * as T from '../vendor/three-kit.js';
import { Sim } from '../core/sim.js';
import { outpost } from '../maps/outpost.js';
import { clamp, damp, pick, shuffle } from '../core/util.js';
import { talk, doors, dist, nearest, useThing, bankRows, mmss, r2, lampLit, radarRows } from './kit.js';
import { Wraith } from '../core/actors.js';
import { Kit, addProp, freeKit } from '../core/props.js';
import { Fall } from '../core/weather.js';

// 工作：[名稱, 在哪裡, 要按住幾秒]
const JOBS = { tStove: ['煮雪水', '廚房', 6], tRadio: ['校正無線電', '無線電室', 7], tGauge: ['抄氣壓計', '儀器室', 5], tMed: ['清點藥品', '醫務室', 6], tStore: ['搬補給', '倉庫', 6], tGen: ['加機油', '發電機房', 6.5], tCold: ['檢查樣本櫃', '冷藏庫', 5], tFuel: ['轉油閥', '油料間', 6], tMast: ['天線除冰', '觀測坪', 7], tYard: ['清雪量計', '觀測坪', 5], tHeat: ['修暖爐', '寢室', 6] };
// 每一夜：暴風雪多久後把天線吹斷、每人幾件工作、一次停電多久、停電要等多久才能再來、動手要等多久
const CH = [
  { name: '斷訊', T: 300, per: 4, dark: 12, cd: 40, kcd: 20 },
  { name: '驗血', T: 320, per: 4, dark: 12, cd: 38, kcd: 18, blood: true },
  { name: '感染', T: 330, per: 4, dark: 12, cd: 36, kcd: 16, infect: true, storm: true },
];
const INTRO = ['出去修天線的人回來了。但回來的，不是他。', '冷藏庫有每個人的血樣，醫務室可以驗。試劑不夠驗所有人。', '暴風雪最大的一夜。它不想再殺人了——它想要同伴。'];
const alive = p => p.state === 'ok', RED = { x: 34.5, z: 20.5 }, COLD = { x: 37, z: 12.5 };

function make(env) {
  const ch = env.chapter | 0, C = CH[ch], w = outpost(), sim = new Sim(env, w, { canHold: false, stepWalk: 3, stepRun: 7 }), st = sim.st, rng = env.rng, n = env.ps.length, { say, toast, fxTo } = talk(sim), TH = id => w.byId[id], rows = radarRows(w);
  const sp = w.spots.spawn; env.ps.forEach((info, i) => Object.assign(sim.add(info, sp[i % 6].x, sp[i % 6].z, Math.PI), { role: 'crew', light: false, jobs: [], smp: -1, meetN: 1, sus: {}, kills: 0, vote: '', near: 0 }));
  // 誰是宿主：隨機，但三個晚上盡量不重複（記在累計分數旁邊）
  const keyOf = p => p.pid || p.name, past = env.bank ? (env.bank._hosts ||= []) : []; let cand = st.ps.filter(p => !past.includes(keyOf(p))); if (!cand.length) cand = st.ps; const h0 = pick(rng, cand); h0.role = 'host'; past.push(keyOf(h0));
  const ids = Object.keys(JOBS), deal = p => { p.jobs = shuffle(rng, ids.slice()).slice(0, C.per).map(id => ({ id, done: false })); }; st.ps.forEach(deal);
  const g = (st.g = { ch, t: 0, phase: 'play', dark: 0, darkN: 0, cdB: 26, kcd: 12, killed: false, snap: [], need: Math.max(1, n - 1) * C.per, done: 0, dead: 0, ejected: 0, meetN: 0, mt: 0, ot: 0, out: -1, kits: C.blood ? 2 : 0, tests: [], infected: false, stormT: 50 + rng() * 20, intro: 1.2, newBody: [] });
  st.threat = 0; st.chase = false; st.over = null; st.film = 'mole';
  if (C.blood) { const S = [[35.5, 11.6], [36.6, 11.6], [37.7, 11.6], [35.5, 13.5], [36.6, 13.5], [35.5, 12.55]]; st.ps.forEach((p, i) => sim.item('sample', S[i % 6][0], S[i % 6][1], { who: p.i, float: true, big: 1.3 })); }
  const hosts = () => st.ps.filter(p => p.role === 'host' && alive(p)), crew = () => st.ps.filter(p => p.role === 'crew' && alive(p)), MAIN = w.lamps.filter(l => l.group === 'main'), undone = p => p.jobs.filter(j => !j.done).length;
  const safeLit = q => !!lampLit(w, q.x, q.z, 0.62), nearBody = p => st.ps.find(q => q.body && dist(p, q) < 1.5 && w.los(p.x, p.z, q.x, q.z));
  // 死了或被趕出去的人，沒做完的工作分給還在的人
  function handOver(p) { const left = p.jobs.filter(j => !j.done); p.jobs = p.jobs.filter(j => j.done); for (const j of left) { const c = crew().filter(q => q !== p).sort((a, b) => undone(a) - undone(b))[0]; if (!c) return; c.jobs.push({ id: j.id, done: false }); fxTo(c, 'note', `多了一件工作：${JOBS[j.id][0]}`); } }
  function dropSmp(p) { if (p.smp < 0) return; const [x, z] = w.free(p.x + Math.sin(p.face) * 0.4, p.z + Math.cos(p.face) * 0.4, 2); sim.item('sample', x, z, { who: p.smp, float: true, big: 1.3 }); p.smp = -1; }

  // ── 停電 ──
  function blackout(secs) { if (g.dark > 0 || g.phase !== 'play') return false; g.dark = secs; g.killed = false; g.darkN++; g.newBody = []; g.snap = st.ps.map(p => [p.x, p.z]); for (const l of MAIN) l.on = false; sim.ev('blackout'); for (const p of st.ps) if (alive(p)) fxTo(p, 'cold', p.role === 'host' ? '停電了：看你手機上的地圖' : '停電了'); return true; }
  // 電來了。電腦玩家會懷疑離屍體近的人
  function power() { g.dark = 0; g.cdB = C.cd * (n >= 6 ? 0.8 : 1); for (const l of MAIN) l.on = true; sim.ev('power'); for (const b of g.newBody) for (const q of st.ps) { if (!alive(q)) continue; const s = clamp(1.7 - dist(q, b) / 4.5, 0, 1.7); if (s > 0) for (const o of st.ps) if (o.bot && o !== q) o.sus[q.i] = (o.sus[q.i] || 0) + s * (0.5 + rng()); } g.newBody = []; }
  // 宿主面前有沒有可以下手的人（要全黑：紅燈和冷藏庫的備用燈底下不行）
  function victim(p) { if (g.dark <= 0 || g.killed || g.kcd > 0 || g.phase !== 'play' || safeLit(p)) return null; let b = null, bd = 1.35; for (const q of st.ps) { if (q === p || !alive(q) || q.role === 'host') continue; const d = dist(p, q); if (d < bd && w.los(p.x, p.z, q.x, q.z) && !safeLit(q)) { bd = d; b = q; } } return b; }
  function kill(p, v) {
    g.killed = true; g.kcd = C.kcd; p.kills++; p.lock = 0.6;
    if (C.infect && n >= 5 && !g.infected) { g.infected = true; v.role = 'host'; v.turned = true; g.need -= undone(v); /* 他沒做完的工作不用做了 */ deal(v); g.kcd = 18; v.lock = 1.2; sim.ev('infect', { p: v.i, x: v.x, z: v.z }); fxTo(v, 'scare', '有東西鑽進你的身體。你現在也是宿主了：別讓人發現'); fxTo(p, 'good', `${v.name} 被你感染了：現在有兩個宿主`); return; }
    if (v.smp >= 0) dropSmp(v); sim.down(v, 'kill'); v.dead = true; v.body = true; v.mark = '屍體'; v.deadAt = g.t; g.dead++; handOver(v); g.newBody.push({ x: v.x, z: v.z }); for (const o of st.ps) { if (!o.bot) continue; for (const q of st.ps) { if (q === v || q === o || !alive(q)) continue; const d = Math.hypot(g.snap[q.i][0] - g.snap[v.i][0], g.snap[q.i][1] - g.snap[v.i][1]); o.sus[q.i] = (o.sus[q.i] || 0) + clamp(1.3 - d / 9, 0, 1.3) * (0.5 + rng() * 0.9); } } sim.ev('kill', { p: v.i, x: v.x, z: v.z }); fxTo(v, 'scare', '有東西從後面抓住了你');
  }

  // ── 開會、投票 ──
  function meeting(by, body) {
    if (g.phase !== 'play' || st.over) return; if (g.dark > 0) power(); g.phase = 'meet'; g.mt = 36; g.meetN++; g.kcd = Math.max(g.kcd, 10); g.cdB = Math.max(g.cdB, 18);
    for (const b of st.ps) if (b.body) { b.body = false; b.state = 'gone'; } // 屍體抬走了
    let k = 0; for (const p of st.ps) { if (!alive(p)) continue; const s = w.spots.seat[k++ % 6]; p.x = s.x; p.z = s.z; p.face = Math.atan2(19 - s.x, 13 - s.z); p.vx = p.vz = 0; p.act = null; p.vote = ''; p.vt = 4 + rng() * 9; }
    by.stat.calls = (by.stat.calls || 0) + 1; sim.ev('meet', { by: by.i, body: body ? body.i : -1 }); say(body ? `${by.name} 發現了 ${body.name} 的屍體。` : `${by.name} 把大家叫回值班室。`, '', 5); sim.ev('obj');
  }
  function botVote(p) { const h = p.role === 'host'; let best = null, bs = h ? 0.6 : 1.0; for (const q of st.ps) { if (q === p || !alive(q) || (h && q.role === 'host')) continue; const s = (p.sus[q.i] || 0) + (h ? rng() * 0.4 : 0); if (s > bs) { bs = s; best = q; } } return best ? 'p' + best.i : 'skip'; }
  function tally() {
    const al = st.ps.filter(alive), cnt = {}; for (const p of al) { const v = p.vote || 'skip'; cnt[v] = (cnt[v] || 0) + 1; }
    const ord = Object.entries(cnt).sort((a, b) => b[1] - a[1]), top = ord[0], tie = ord.length > 1 && ord[1][1] === top[1], out = top && top[0] !== 'skip' && !tie ? st.ps[+top[0].slice(1)] : null, line = ord.map(([k, v]) => `${k === 'skip' ? '跳過' : st.ps[+k.slice(1)].name} ${v} 票`).join('、'); g.phase = 'out'; g.ot = 5; g.out = out ? out.i : -1;
    if (out) { const was = out.role === 'host'; for (const p of al) if (p.vote === 'p' + out.i && p.role === 'crew' && was) p.stat.hit = (p.stat.hit || 0) + 1; dropSmp(out); out.state = 'gone'; out.out = true; g.ejected++; if (!was) handOver(out); sim.ev('eject', { p: out.i, host: was }); say(`${line}。${out.name} 被趕進暴風雪——${was ? '門關上之前，他的臉裂開了。' : '他是人。'}`, '', 6.5); for (const o of st.ps) if (o.bot) for (const k in o.sus) o.sus[k] *= 0.4; }
    else { sim.ev('noeject'); say(`${line}。${tie ? '票數一樣，' : ''}沒有人被趕出去。`, '', 5); }
    sim.ev('obj');
  }
  function test(p) { const q = st.ps[p.smp]; p.smp = -1; g.kits--; const bad = q.role === 'host'; g.tests.push([q.i, bad]); p.stat.tests = (p.stat.tests || 0) + 1; sim.ev('test', { p: q.i, bad }); say(bad ? `驗血：${q.name} 的血，自己從試管裡爬了出來。` : `驗血：${q.name} 是人。`, '', 6); toast(`驗血：${q.name} ${bad ? '不是人' : '是人'}`, bad ? 'bad' : 'good'); for (const o of st.ps) if (o.bot) o.sus[q.i] = bad ? 99 : -99; sim.ev('obj'); }

  // ── 互動 ──
  sim.on.thing = (p, th) => {
    if (g.phase !== 'play') return null;
    if (th.id === 'breaker') return g.dark > 0 ? { k: 'fix', label: '復電', hold: 2.2, fn: () => { if (g.dark <= 0) return; p.stat.fix = (p.stat.fix || 0) + 1; power(); toast(`${p.name} 把電閘推回去了`, 'good'); } } : null;
    if (g.dark > 0) return null;
    if (th.id === 'meet') return p.meetN > 0 && g.t > 15 ? { k: 'meet', label: '集合', hold: 2, hint: '按住 A：把所有人叫回來開會（每人一次）', fn: () => { p.meetN--; meeting(p, null); } } : null;
    if (th.id === 'test' && C.blood) return p.smp < 0 ? { k: 'no', label: '', hint: g.kits > 0 ? '驗血：先到冷藏庫拿一支血樣過來' : '試劑用完了' } : g.kits > 0 ? { k: 'test', label: '驗血', hold: 7, hint: `按住 A：驗 ${st.ps[p.smp].name} 的血`, ok: () => g.dark <= 0 && p.smp >= 0, fn: () => test(p) } : { k: 'no', label: '', hint: '試劑用完了' };
    const J = JOBS[th.id]; if (!J) return null; const j = p.jobs.find(x => x.id === th.id && !x.done); if (!j) return null;
    return { k: 'job', label: '做事', hold: J[2], hint: `${J[0]}：按住 A`, ok: () => g.dark <= 0 && g.phase === 'play', fn: () => { j.done = true; if (p.role === 'host') { if (p.jobs.every(x => x.done)) deal(p); return; } g.done++; p.stat.jobs = (p.stat.jobs || 0) + 1; sim.ev('job', { p: p.i, x: th.x, z: th.z }); sim.ev('obj'); } };
  };
  sim.on.item = (p, it) => (it.k !== 'sample' ? undefined : g.phase !== 'play' || g.dark > 0 ? null : p.smp >= 0 ? { k: 'no', label: '', hint: '手上已經有一支血樣了' } : { k: 'item', label: '拿', it, hint: `${st.ps[it.who].name} 的血樣` });
  sim.on.pick = (p, it) => { if (it.k !== 'sample') return true; p.smp = it.who; fxTo(p, 'good', `拿了 ${st.ps[it.who].name} 的血樣`); return true; };
  sim.on.free = p => (g.phase === 'play' && p.smp >= 0 && g.dark <= 0 ? { k: 'put', label: '放下', fn: () => dropSmp(p) } : null);
  sim.on.b = (p, down) => { if (!down || p.role !== 'host' || !alive(p) || g.phase !== 'play' || g.dark > 0 || Math.hypot(p.an.x, p.an.y) > 0.3) return; if (g.cdB > 0) return fxTo(p, 'note', `還要 ${Math.ceil(g.cdB)} 秒才能再停電`); blackout(C.dark); };
  sim.ev('obj');

  function check() { const H = hosts().length, N = crew().length; if (!H) finish('crew', '它被趕出去了'); else if (N <= 1) finish('host', '只剩一個人了。其他的都是它'); else if (g.done >= g.need) finish('crew', '求救訊號發出去了，直升機天亮就到'); else if (g.t >= C.T) finish('host', '暴風雪把天線吹斷了。沒有人會來'); }
  function finish(side, why) {
    const who = st.ps.filter(p => p.role === 'host').map(p => p.name).join('、');
    const rows = bankRows(env, st.ps, p => { const h = p.role === 'host', won = (side === 'host') === h; return (won ? (h ? (p.turned ? 3 : 5) : alive(p) ? 3 : 2) : 0) + (h ? p.kills : (p.stat.hit || 0) + ((p.stat.jobs || 0) >= C.per ? 1 : 0)); }, p => (p.role === 'host' ? (p.turned ? '被感染' : '宿主') : '隊員') + '．' + (p.out ? '被趕出去' : p.dead ? '死了' : '活著'));
    st.over = { win: side === 'crew', title: side === 'crew' ? '人贏了' : '它贏了', sub: ch === 2 ? `${why}。三個晚上：${rows.filter(r => r.best).map(r => r.name).join('、')} 分數最高` : `${why}。這一夜的宿主是 ${who}`, rows, head: ['身分', '這一夜', '累計'] }; sim.ev(side === 'crew' ? 'win' : 'lose');
  }

  const game = {
    sim, st, world: w,
    update(dt) {
      if (st.over) return; sim.step(dt); if (g.intro > 0 && (g.intro -= dt) <= 0) say(INTRO[ch], '', 6.5);
      doors(sim, dt, st.ps.filter(alive), 3);
      if (g.phase === 'meet') { g.mt -= dt; let all = true; for (const p of st.ps) { if (!alive(p)) continue; p.lock = 0.3; if (p.bot && !p.vote && (p.vt -= dt) <= 0) { p.vote = botVote(p); sim.ev('obj'); } if (!p.vote) all = false; } if (all || g.mt <= 0) tally(); return; }
      if (g.phase === 'out') { for (const p of st.ps) if (alive(p)) p.lock = 0.3; if ((g.ot -= dt) <= 0) { g.phase = 'play'; g.out = -1; sim.ev('obj'); check(); } return; }
      g.t += dt; g.cdB = Math.max(0, g.cdB - dt); g.kcd = Math.max(0, g.kcd - dt);
      if (g.dark > 0) { g.dark -= dt; if (g.dark <= 0) power(); }
      if (C.storm && g.dark <= 0 && (g.stormT -= dt) <= 0) { g.stormT = 46 + rng() * 24; sim.ev('storm'); blackout(6); }
      const hs = hosts(); for (const p of st.ps) { if (!alive(p)) continue; if (p.smp === p.i) for (const o of st.ps) if (o.bot && o !== p) o.sus[p.i] = (o.sus[p.i] || 0) + dt * 0.06; /* 一直拿著自己的血樣：大家會起疑 */ let dh = 99; for (const h of hs) if (h !== p) dh = Math.min(dh, dist(h, p)); p.near = g.dark > 0 && p.role !== 'host' ? clamp(1 - dh / 6, 0, 1) : 0; }
      st.threat = g.dark > 0 ? 0.8 : clamp(g.dead * 0.12 + (C.T - g.t < 60 ? 0.3 : 0), 0, 0.5); st.chase = g.dark > 0;
      check();
    },
    press(hp, b, down) {
      const p = hp.sp; if (!p || st.over || g.phase !== 'play') return;
      if (b === 'a' && down && alive(p)) { if (p.role === 'host') { const v = victim(p); if (v) return kill(p, v); } if (g.dark <= 0) { const bd = nearBody(p); if (bd) return meeting(p, bd); } }
      sim.press(p, b, down);
    },
    tap(hp, b) { const p = hp.sp; if (!p || g.phase !== 'meet' || !alive(p) || !b.startsWith('vote:')) return; const id = b.slice(5), q = /^p\d$/.test(id) ? st.ps[+id[1]] : null; if (id === 'skip' || (q && alive(q) && q !== p)) { p.vote = id; sim.ev('sfx', { n: 'ui', x: p.x, z: p.z, p: 1.2, v: 0.5 }); sim.ev('obj'); } },
    bot(hp, dt) {
      const p = hp.sp; if (!p) return; if (g.phase !== 'play' || !alive(p)) { p.an.x = p.an.y = 0; p.an.a = p.an.b = false; return; }
      const gl = p.role === 'host' ? botHost(p, dt) : botCrew(p, dt); if (gl?.report && g.dark <= 0 && dist(p, gl.report) < 1.3) return meeting(p, gl.report); sim.bot(p, dt, gl);
    },
    pad(hp) {
      const p = hp.sp; if (!p) return { mode: 'wait', text: '下一夜加入' }; if (p.out) return { mode: 'wait', big: '逐', text: '你被趕進暴風雪了。不要說話' }; if (p.dead) return { mode: 'wait', big: '歿', text: '你死了。不要說話' };
      const host = p.role === 'host', mv = Math.hypot(p.an.x, p.an.y) > 0.3, pct = Math.round((g.done / g.need) * 100);
      if (g.phase !== 'play') { const list = st.ps.filter(q => alive(q) && q !== p).map(q => ['p' + q.i, q.name, '', '', false]); list.push(['skip', '跳過', '', '這一次不趕人', false]); return { mode: 'play', a: '', b: '', note: g.phase === 'meet' ? `誰不是人？（${Math.ceil(g.mt)} 秒）` : '……', panel: { k: 'vote', key: 'm' + g.meetN + '.' + list.length, head: '投票：票最多的人會被趕出去（平手或「跳過」最多就不趕）', list, mine: p.vote } }; }
      const dark = g.dark > 0; if (host && dark) return { mode: 'play', a: victim(p) ? '動手' : '', b: mv ? '跑' : '', tone: 'ghost', note: g.killed ? '這一次停電已經動過手了。趁黑離開' : g.kcd > 0 ? `還要 ${Math.ceil(g.kcd)} 秒才能動手` : safeLit(p) ? '你站在燈下：這裡不能動手' : '地圖上的黃點是人。摸過去，貼近了按 A', panel: { k: 'radar', key: 'mole' + ch, W: w.W, H: w.H, rows } };
      const t = p.act ? p.act.t : p.tgt, bd = !dark && nearBody(p), next = p.jobs.find(j => !j.done);
      return { mode: 'play', a: p.act ? '…' : bd ? '回報' : t?.label || '', b: mv ? '跑' : host && g.cdB <= 0 ? '停電' : '', tone: dark ? 'danger' : '', inv: p.smp >= 0 ? `${st.ps[p.smp].name}的血樣` : '',
        note: dark ? '停電了。腳步聲大家都看得到——紅燈底下它不敢動手' : bd ? `按 A 回報：${bd.name} 的屍體` : t?.hint || (host ? (g.cdB > 0 ? `${Math.ceil(g.cdB)} 秒後可以停電。先裝忙` : '站著不動按 B：停電') : next ? `去${JOBS[next.id][1]}：${JOBS[next.id][0]}` : '你的工作做完了。盯著別人'),
        panel: { k: 'tasks', key: `${ch}${host ? 'h' : 'c'}${p.jobs.map(j => j.id + (j.done ? 1 : 0)).join()}${host ? '' : pct}`, role: host ? '你是宿主' : '你是隊員', tone: host ? 'bad' : '', list: p.jobs.map(j => [JOBS[j.id][0], JOBS[j.id][1], j.done]), foot: host ? '這些事做了也沒用，只是裝個樣子。別被發現' : `求救訊號 ${pct}%` } };
    },
    pv(hp) { const p = hp.sp; if (!p) return null; if (p.role === 'host' && g.dark > 0 && g.phase === 'play' && alive(p)) return { x: r2(p.x), z: r2(p.z), f: r2(p.face), vis: 0, bl: st.ps.filter(q => q !== p && alive(q)).map(q => [+q.x.toFixed(1), +q.z.toFixed(1), q.role === 'host' ? 3 : 1]) }; return { hb: r2(p.near || 0) }; },
    hud() {
      const pct = Math.round((g.done / g.need) * 100), al = st.ps.filter(alive), o = [];
      if (g.phase === 'meet') o.push({ t: `開會：誰不是人？　已經投票 ${al.filter(p => p.vote).length} / ${al.length}（${Math.ceil(g.mt)} 秒）`, now: true });
      else { o.push({ t: `做完各自手機上的工作，把求救訊號發出去：${pct}%`, done: pct >= 100, now: true }); if (C.blood) o.push({ t: g.kits > 0 ? `驗血（還能驗 ${g.kits} 次）：到冷藏庫拿血樣 → 醫務室` : '驗血的試劑用完了', done: g.kits <= 0, now: g.kits > 0 }); for (const [i, bad] of g.tests) o.push({ t: `驗血結果：${st.ps[i].name}${bad ? ' 不是人' : ' 是人'}`, done: !bad, now: bad }); o.push({ t: '看到屍體：走過去按 A 回報。值班室的桌子可以叫大家集合（每人一次）', done: false, now: false }); }
      return { film: '內鬼', chapter: `第${'一二三'[ch]}夜　${C.name}`, obj: o, top: [{ k: '求救訊號', v: pct + '%', tone: 'good' }, { k: '天線還能撐', v: mmss(C.T - g.t), tone: C.T - g.t < 60 ? 'bad' : '' }, { k: '還在的人', v: al.length + (g.dark > 0 ? st.ps.filter(p => p.body).length : 0) }] };
    },
    cards() { return st.ps.map(p => ({ name: p.name, col: p.col, st: p.out ? '被趕出去' : p.body && g.dark > 0 ? '' /* 電來之前沒有人知道 */ : p.dead ? '死了' : g.phase === 'meet' ? (p.vote ? '投了' : '還沒投') : p.smp >= 0 ? `拿著${st.ps[p.smp].name}的血` : '', dim: !!(p.out || (p.dead && !(p.body && g.dark > 0))), bars: [] })); },
  };

  // ── 電腦隊員：做工作；停電時有人不動、有人往紅燈走、有人去推電閘；看到屍體就回報 ──
  const stop = (p, id) => { const th = TH(id); return { x: th.ux ?? th.x, z: th.uz ?? th.z }; };
  function botCrew(p, dt) {
    const b = (p.cb ||= { spot: null, t: 0 });
    if (g.dark > 0) { const m = (p.i + g.darkN) % 3; if (m === 0) return null; if (m === 1) { const s = dist(p, RED) < dist(p, COLD) + 4 ? RED : COLD; return { x: s.x - 0.8, z: s.z + 0.6, mode: 'walk', stop: 1.2 }; } return useThing(w, p, TH('breaker'), 'fix'); }
    const body = st.ps.find(q => q.body && ((dist(p, q) < 11 && w.los(p.x, p.z, q.x, q.z)) || g.t - q.deadAt > 16)); if (body) return { x: body.x, z: body.z, mode: 'run', stop: 0.8, report: body };
    if (p.meetN > 0 && g.t > 15 && st.ps.some(q => alive(q) && q !== p && (p.sus[q.i] || 0) > 5)) return useThing(w, p, TH('meet'), 'meet', 'run');
    if (C.blood && g.kits > 0) {
      if (p.smp >= 0) return useThing(w, p, TH('test'), 'test');
      if (st.ps.find(q => q.bot && q.role === 'crew' && alive(q)) === p && (undone(p) <= 1 || g.t > 45) && !st.ps.some(q => alive(q) && q.smp >= 0)) { const tested = new Set(g.tests.map(t => t[0])), c = st.items.filter(it => !it.gone && it.k === 'sample' && it.who !== p.i && !tested.has(it.who) && alive(st.ps[it.who])).sort((u, v) => (p.sus[v.who] || 0) - (p.sus[u.who] || 0))[0]; if (c) return { x: c.x, z: c.z, mode: 'walk', use: true, want: t => t.k === 'item', stop: 0.5 }; }
    }
    const j = nearest(p.jobs.filter(x => !x.done).map(x => ({ id: x.id, ...stop(p, x.id) })), p); if (j) return useThing(w, p, TH(j.id), 'job');
    if ((b.t -= dt) <= 0 || !b.spot) { b.t = 6 + rng() * 6; b.spot = pick(rng, w.spots.patrol); } return { x: b.spot.x, z: b.spot.z, mode: 'walk', stop: 1.2 };
  }
  // ── 電腦宿主：平常裝忙；有人落單就停電，摸過去動手，然後趁黑離開 ──
  function botHost(p, dt) {
    const b = (p.hb ||= { wait: 0, away: null }), cr = crew();
    if (g.dark > 0) {
      if (!g.killed && g.kcd <= 0) { const v = victim(p); if (v) { kill(p, v); return null; } const q = nearest(cr, p, c => !safeLit(c)); if (q) return { x: q.x, z: q.z, mode: 'walk', stop: 0.4 }; }
      if (!b.away || dist(b.away, p) < 1.5) { const far = w.spots.patrol.filter(s => !g.newBody.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 7)); b.away = pick(rng, far.length ? far : w.spots.patrol); } return { x: b.away.x, z: b.away.z, mode: 'walk', stop: 1 };
    }
    b.away = null;
    if (g.cdB <= 0 && g.kcd <= 2) { b.wait += dt; const v = nearest(cr, p), d = v ? w.pathLen(p.x, p.z, v.x, v.z) : 99, lone = v && !cr.some(q => q !== v && dist(q, v) < 4.5); if (v && d < 12 && (lone || b.wait > 14)) { b.wait = 0; blackout(C.dark); return null; } if (v && d >= 12) return { x: v.x, z: v.z, mode: 'walk', stop: 3 }; }
    const j = nearest(p.jobs.filter(x => !x.done).map(x => ({ id: x.id, ...stop(p, x.id) })), p); return j ? useThing(w, p, TH(j.id), 'job') : null;
  }
  return game;
}

// 這一款特有的畫面：停電時只看得到燈下的人、觀測坪的雪、血、被趕出去的那一刻
function view(V, game) {
  const st = game.st, g = st.g, w = game.world, S = V.scene, pools = []; let thing = null, tT = 0, doorT = 0, doorK = 0;
  const snow = new Fall({ box: [24, 19, 39, 23], top: 4.5, n: 700, speed: 2.4, size: 1.5, col: '#cfd8e2', a: 0.42, sway: 0.35, slant: [0.5, 0.1] }); S.g.add(snow.m);
  const th = w.byId.dOut, kit = new Kit(); addProp(kit, th, S.map.thingM(th)); const door = kit.build(S.mats); S.g.add(door);
  const blood = (x, z) => { const m = new T.Mesh(new T.CircleGeometry(0.5 + Math.random() * 0.25, 20), new T.MeshStandardMaterial({ color: '#2a0405', roughness: 0.16, metalness: 0.1 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.014, z); m.scale.set(1, 0.75 + Math.random() * 0.4, 1); S.g.add(m); pools.push(m); };
  return {
    sync: () => ({ vis: p => (g.dark > 0 && g.phase === 'play' ? (lampLit(w, p.x, p.z, 0.75) ? 1 : 0) : 1), ringK: g.dark > 0 ? 1.3 : 0.45, pad: 3.2, minW: 15 }),
    update(dt) { S.o.frame = g.phase === 'play' ? 'full' : 'team'; /* 開會的時候鏡頭推到值班室 */ snow.update(V.stage); doorT -= dt; doorK = damp(doorK, doorT > 0 ? 1 : 0, 4, dt); door.position.x = doorK * 1.25; if (thing) { thing.pose(dt, { eye: V.stage.cam.position, speed: 0, state: 'hunt' }); if ((tT -= dt) <= 0) { S.g.remove(thing.g); thing.dispose(); thing = null; } } },
    onEv(e, H) {
      if (e.k === 'kill') { H.P('flesh', { v: 1.3 }); H.P('scream', { p: 0.9, v: 0.9 }); H.stage?.dir.shake(0.35); blood(e.x, e.z); }
      else if (e.k === 'infect') H.P('hiss', { v: 0.55 });
      else if (e.k === 'meet') { H.audio.play('alarm', { v: 0.45 }); H.stage?.flash(0.3); }
      else if (e.k === 'eject') { doorT = 3.2; H.P('slam'); H.audio.play('wind', { v: 1.4 }); H.stage?.flash(0.35, [0.8, 0.88, 1]); if (e.host) { thing = new Wraith({ char: 'host', glow: '#c9b8a8', aura: 0, lamp: 0.8, eyes: 0 }); thing.aura.visible = false; S.g.add(thing.g); thing.place(18.5, 21.4, 0.5); tT = 4.4; H.audio.play('sting'); H.hud.scare('host'); H.stage?.glitch(0.9); H.stage?.dir.shake(0.7); } else H.audio.play('stingSoft'); }
      else if (e.k === 'noeject') H.P('thud', { v: 0.6 }); else if (e.k === 'job') H.P('ding', { v: 0.45 });
      else if (e.k === 'test') { if (e.bad) { H.audio.play('sting'); H.stage?.glitch(0.6); H.stage?.flash(0.3, [0.7, 0.05, 0.04]); } else H.P('ding'); }
      else if (e.k === 'storm') { H.audio.play('wind', { v: 1.6 }); H.stage?.dir.shake(0.4); }
    },
    dispose() { S.g.remove(snow.m); snow.dispose(); freeKit(door); for (const m of pools) { S.g.remove(m); m.geometry.dispose(); m.material.dispose(); } if (thing) { S.g.remove(thing.g); thing.dispose(); } },
  };
}

const ART = `<img alt="" src="${new URL('../assets/posters/mole.jpg', import.meta.url).href}">`;
export default {
  id: 'mole', chars: ['host'], name: '內鬼', en: 'ONE OF US', tag: '我們之中，有一個不是人', kind: '推理背叛', unit: '夜', min: 3, fill: 5, max: 6, hue: 200, look: 'cold', amb: 'outpost', music: ['mole.calm', 'mole.dark'], art: ART, always: true,
  pitch: '海拔三千八的測候所，暴風雪把路封了。出去修天線的人回來了——但回來的那個已經不是他。它長得跟大家一樣、做一樣的事，只有它自己的手機知道。',
  how: ['身分和工作只出現在自己的手機上。隊員把工作做完，求救訊號到 100% 就贏。', '宿主站著按 B 讓整座測候所停電：大螢幕全黑，只有他的手機有地圖。黑暗裡貼近人按 A。', '看到屍體按 A 回報，回值班室用手機投票趕一個人出去。趕對就贏，趕錯少一個人。'],
  chapters: [{ name: '斷訊', sub: '把求救訊號發出去，或是把它找出來' }, { name: '驗血', sub: '冷藏庫有每個人的血樣——但試劑不夠驗所有人', lines: ['到冷藏庫拿一支血樣（一次一支），帶到醫務室驗。結果所有人都看得到。', '試劑只有兩份：驗誰的？', '一直拿著自己血樣不放的人，很可疑。'] }, { name: '感染', sub: '它第一次得手，不是殺人', lines: ['暴風雪會讓電自己跳掉。', '五個人以上：宿主第一次在黑暗裡得手，那個人不會死，會變成第二個宿主。', '兩個都要趕出去——或是搶在天線斷掉之前把訊號發出去。'] }],
  map: outpost, make, view, scene: { frame: 'full', glow: 1.0 },
};
