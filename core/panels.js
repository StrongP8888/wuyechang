// 手機中間那一塊「只有你看得到」的畫面。每一種面板：PANELS[名字](box, ctx) → { set(panel, m) 主機說面板內容變了, pv(v, m) 每秒好幾次的讀數 }
// ctx：{ send(訊息), buzz(震動), snd 手機的聲音, pop(種類, 字), S 手機狀態 }
import { h, on } from './dom.js';

const bar = (label, cls) => { const fill = h('i'), e = h('div.bar.' + cls, h('small', label), h('span', fill)); return { e, set(v) { const k = Math.round(v * 50); if (k !== e.k) { e.k = k; fill.style.width = k * 2 + '%'; e.classList.toggle('low', v < 0.25); } } }; };
const GAIT = { idle: ['靜', '沒有聲音'], sneak: ['輕', '躡腳．沒有聲音'], walk: ['走', '有腳步聲'], run: ['跑', '很吵！'], down: ['倒', ''], act: ['忙', ''] };

export const PANELS = {
  // 《噤聲》：你現在多吵、體力、還能憋多久
  meters(box) {
    const big = h('b'), sm = h('small'), ring = h('i.wave'), gait = h('div.gait', ring, big, sm), sta = bar('體力', 'sta'), br = bar('氣', 'br'); box.replaceChildren(gait, h('div.bars', sta.e, br.e)); let lastNz = 0;
    return { pv(v) { const g = GAIT[v.gait] || GAIT.idle; if (gait.k !== v.gait + (v.hold ? 'h' : '')) { gait.k = v.gait + (v.hold ? 'h' : ''); big.textContent = v.hold ? '憋' : g[0]; sm.textContent = v.hold ? '憋氣中' : g[1]; gait.dataset.g = v.hold ? 'hold' : v.gait || 'idle'; } sta.set(v.sta ?? 1); br.set(v.br ?? 1); br.e.classList.toggle('on', !!v.hold); if (v.nz > 0 && v.nz !== lastNz) { ring.getAnimations().forEach(a => a.cancel()); ring.animate([{ transform: 'scale(.5)', opacity: 0.2 + v.nz * 0.8 }, { transform: `scale(${1 + v.nz * 1.6})`, opacity: 0 }], { duration: 600, easing: 'ease-out' }); } lastNz = v.nz; } };
  },
  // 《鬼抓人》學生：手電筒、電池、身邊有多冷（鬼越近越冷）
  torch(box) {
    const big = h('b'), sm = h('small'), lamp = h('div.lamp', big, sm), bat = bar('電池', 'bat'), sta = bar('體力', 'sta'), frost = h('div.frost'); box.replaceChildren(frost, lamp, h('div.bars', bat.e, sta.e));
    return { pv(v) { const k = (v.dark ? 'd' : v.light ? 'on' : 'off') + (v.vis ? 'v' : ''); if (lamp.k !== k) { lamp.k = k; lamp.dataset.s = v.dark ? 'dark' : v.light ? 'on' : 'off'; big.textContent = v.dark ? '熄' : v.light ? '亮' : '暗'; sm.textContent = v.dark ? '被弄熄了' : v.light ? '大家都看得到你' : v.vis ? '有光照到你' : '沒有人看得到你'; } bat.set(v.bat ?? 1); sta.set(v.sta ?? 1); frost.style.opacity = String(Math.min(1, (v.cold || 0) * 1.3)); } };
  },
  // 《鬼抓人》的鬼：私人地圖。紫色箭頭是你；黃點是看得到的學生，虛圈是感覺到的寒氣，圓波是聲音，白菱形是名牌
  radar(box) {
    const cv = h('canvas'), burn = bar('灼', 'burn'); box.replaceChildren(cv, h('div.bars', burn.e)); const g = cv.getContext('2d'); let map = null, P = null, t0 = performance.now();
    const bake = () => { if (!P?.rows) return; const s = 8, c = document.createElement('canvas'); c.width = P.W * s; c.height = P.H * s; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); P.rows.forEach((row, z) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === '2') continue; x.fillStyle = ch === '1' ? '#3a3060' : ch === '3' ? '#241e3c' : '#100d1c'; x.fillRect(i * s, z * s, s, s); } }); map = c; };
    const draw = v => {
      const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), W = Math.max(10, Math.round(r.width * d)), H = Math.max(10, Math.round(r.height * d)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } g.clearRect(0, 0, W, H); if (!map || !P) return; const s = Math.min(W / P.W, H / P.H), ox = (W - P.W * s) / 2, oy = (H - P.H * s) / 2, X = x => ox + x * s, Z = z => oy + z * s, t = (performance.now() - t0) / 1000;
      g.imageSmoothingEnabled = false; g.drawImage(map, ox, oy, P.W * s, P.H * s);
      for (const [x, z, ty] of v.bl || []) { g.beginPath(); if (ty === 1) { g.fillStyle = '#ffd24a'; g.arc(X(x), Z(z), s * 0.55, 0, 7); g.fill(); } else if (ty === 2) { g.strokeStyle = 'rgba(160,220,255,.8)'; g.lineWidth = d; g.setLineDash([3 * d, 3 * d]); g.arc(X(x), Z(z), s * (0.8 + 0.25 * Math.sin(t * 5)), 0, 7); g.stroke(); g.setLineDash([]); } else if (ty === 3) { g.fillStyle = '#7fd6ff'; g.fillRect(X(x) - s * 0.45, Z(z) - s * 0.45, s * 0.9, s * 0.9); } else if (ty === 4) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = d; g.arc(X(x), Z(z), s * (0.5 + ((t * 1.5) % 1) * 1.6), 0, 7); g.stroke(); } else { g.fillStyle = '#f1ebdb'; g.moveTo(X(x), Z(z) - s * 0.6); g.lineTo(X(x) + s * 0.45, Z(z)); g.lineTo(X(x), Z(z) + s * 0.6); g.lineTo(X(x) - s * 0.45, Z(z)); g.fill(); } }
      if (v.x != null) { g.save(); g.translate(X(v.x), Z(v.z)); g.rotate(-(v.f || 0)); g.fillStyle = v.vis ? '#ff5a3c' : '#c08cff'; g.shadowColor = g.fillStyle; g.shadowBlur = 8 * d; g.beginPath(); g.moveTo(0, s * 1.1); g.lineTo(s * 0.65, -s * 0.7); g.lineTo(0, -s * 0.3); g.lineTo(-s * 0.65, -s * 0.7); g.closePath(); g.fill(); g.restore(); }
    };
    return { set(p) { if (p.key !== P?.key) { P = p; bake(); } }, pv(v) { burn.e.hidden = v.burn == null; burn.set(1 - Math.min(1, v.burn || 0)); burn.e.classList.toggle('low', (v.burn || 0) > 0.5); box.classList.toggle('seen', !!v.vis); draw(v); } };
  },
  // 《送煞》：手上的儀器。上面一排是你帶的儀器（點一下或按 B 換），中間是讀數，出現跡象時會跳出「回報」
  tool(box, ctx) {
    const NAME = { C: '羅盤', T: '溫度', R: '收音機', X: '香', J: '筊', W: '符' }, tabs = h('div.tabs'), fl = h('div.fl3'), view = h('div.inst'), rep = on(h('button.report', '回報'), () => { ctx.send({ t: 'tap', b: 'report' }); ctx.buzz(30); }); rep.type = 'button'; rep.hidden = true; box.replaceChildren(h('div.thead', fl, tabs), view, rep); let P = {}, E = {}, flN = -1, spinA = 0, lastBlk = '';
    const build = t => { E = {};
      if (t === 'C') { E.nd = h('i.needle'); view.replaceChildren(h('div.compass', h('i.n', '北'), E.nd), (E.tx = h('small', ''))); }
      else if (t === 'T') { E.num = h('b', '--'); view.replaceChildren(h('div.thermo', E.num, h('span', '°C')), (E.tx = h('small', ''))); }
      else if (t === 'R') { E.bars = Array.from({ length: 16 }, () => h('i')); E.say = h('b.say', ''); view.replaceChildren(h('div.radio', E.bars), E.say, (E.tx = h('small', '按 A 問話'))); }
      else if (t === 'X') { E.st = [0, 1, 2].map(() => h('i', h('i'))); view.replaceChildren(h('div.sticks', E.st), (E.tx = h('small', '按 A 插香'))); }
      else if (t === 'J') { E.a = h('i.blk'); E.b = h('i.blk'); E.dots = [0, 1, 2].map(() => h('i')); view.replaceChildren(h('div.blocks', E.a, E.b), h('div.streak', E.dots), (E.tx = h('small', '按 A 擲筊'))); }
      else if (t === 'W') { view.replaceChildren(h('div.ward', '敕令'), (E.tx = h('small', ''))); } else view.replaceChildren(h('small', ''));
    };
    return {
      set(p) { const k = p.tool + '|' + (p.tools || []).join(''); if (k !== P.k) { tabs.replaceChildren(...(p.tools || []).map((t, i) => { const b = on(h('button' + (t === p.tool ? '.on' : ''), NAME[t] || ''), () => { ctx.send({ t: 'tap', b: 'tool:' + i }); ctx.buzz(8); }); b.type = 'button'; return b; })); build(p.tool); } P = { ...p, k }; rep.hidden = !p.found; rep.textContent = p.found ? '回報：' + p.found : '回報'; },
      pv(v) {
        if (v.fl !== flN && v.fl != null) { flN = v.fl; fl.replaceChildren(...[0, 1, 2].map(i => h('i' + (i < v.fl ? '.on' : '')))); } const t = P.tool;
        if (t === 'C' && E.nd) { E.nd.style.transform = `rotate(${v.cmp || 0}rad)`; view.classList.toggle('alarm', !!v.spin); E.tx.textContent = v.spin ? '亂轉！' : '指針會偏向祂'; }
        else if (t === 'T' && E.num) { const c = v.tmp ?? 25; E.num.textContent = c.toFixed(1); view.dataset.cold = c < 5 ? '2' : c < 16 ? '1' : '0'; E.tx.textContent = c < 5 ? '結霜了！' : c < 16 ? '這裡特別冷' : '正常'; }
        else if (t === 'R' && E.bars) { const st = v.rad?.[0] || 0; for (const b of E.bars) b.style.height = (st === 1 ? 20 + Math.random() * 80 : st === 2 ? 30 + Math.random() * 70 : 8 + Math.random() * 12) + '%'; E.say.textContent = st >= 2 ? v.rad[1] : ''; view.classList.toggle('alarm', st === 2); E.tx.textContent = st === 1 ? '……沙沙沙……' : st === 2 ? '有回應！' : st === 3 ? '沒有回應' : '按 A 問話'; }
        else if (t === 'X' && E.st) { const a = v.inc || [1, 1, 1, 0]; E.st.forEach((e, i) => { e.style.height = Math.round(a[i] * 100) + '%'; e.classList.toggle('lit', a[3] === 1); }); view.classList.toggle('alarm', a[3] === 3); E.tx.textContent = a[3] === 1 ? '燒著……別離開這一間' : a[3] === 3 ? '兩短一長！' : a[3] === 2 ? '三支一樣長' : '按 A 插香'; }
        else if (t === 'J' && E.a) { const b = v.blk || [0, '', 0], k = b.join(); if (k !== lastBlk) { lastBlk = k; const r = b[1]; E.a.className = 'blk ' + (b[0] === 1 ? 'spin' : r === 'S' || r === 'X' ? 'flat' : r === 'Y' ? 'round' : ''); E.b.className = 'blk ' + (b[0] === 1 ? 'spin' : r === 'X' ? 'flat' : r === 'S' || r === 'Y' ? 'round' : ''); E.dots.forEach((d, i) => d.classList.toggle('on', i < b[2])); view.classList.toggle('alarm', b[2] >= 3); E.tx.textContent = b[0] === 1 ? '……' : r === 'S' ? `聖筊（連 ${b[2]} 個）` : r === 'X' ? '笑筊：再擲' : r === 'Y' ? '陰筊：再擲' : '按 A 擲筊'; } }
        else if (t === 'W' && E.tx) E.tx.textContent = v.ward ? '還有一張：按 A 貼在地上' : '用完了';
      },
    };
  },
  // 《送煞》定名：六種鬼，選一種
  vote(box, ctx) {
    const list = h('div.votes'), ev = h('small.evl'); box.replaceChildren(ev, list); let key = '', btns = [];
    return { set(p) { if (p.key !== key) { key = p.key; ev.textContent = p.head ?? (p.evid ? '已經回報：' + p.evid : '還沒有回報任何跡象'); btns = (p.list || []).map(([id, name, evs, quirk, ok]) => { const b = on(h('button' + (ok ? '.ok' : ''), h('b', name), h('span', evs), h('small', quirk)), () => { ctx.send({ t: 'tap', b: 'vote:' + id }); ctx.buzz(20); }); b.type = 'button'; b.dataset.id = id; return b; }); list.replaceChildren(...btns); } for (const b of btns) b.classList.toggle('on', b.dataset.id === p.mine); } };
  },
  // 通用：一個大字、一行小字、幾格血、幾條量表。內容全部由讀數給：{ big, sm, tone, pips: [總共幾格, 亮幾格], bars: [[名稱, 0～1, 樣式]] }
  stat(box) {
    const big = h('b'), sm = h('small'), pips = h('div.pips'), hd = h('div.lamp.stat', big, sm), bars = h('div.bars'); box.replaceChildren(hd, pips, bars); let B = [], key = '', pk = '';
    return { pv(v) {
      const bt = String(v.big ?? ''); if (big.textContent !== bt) { big.textContent = bt; big.style.fontSize = [...bt].length > 2 ? '1.5rem' : ''; } if (sm.textContent !== (v.sm || '')) sm.textContent = v.sm || ''; hd.dataset.s = v.tone === 'bad' ? 'dark' : v.tone === 'on' ? 'on' : 'off'; hd.dataset.t = v.tone || '';
      const k = (v.bars || []).map(b => b[0] + (b[2] || '')).join('|'); if (k !== key) { key = k; B = (v.bars || []).map(b => bar(b[0], b[2] || 'sta')); bars.replaceChildren(...B.map(b => b.e)); } (v.bars || []).forEach((b, i) => B[i].set(b[1]));
      const p = v.pips ? v.pips.join() : ''; if (p !== pk) { pk = p; pips.replaceChildren(...(v.pips ? Array.from({ length: v.pips[0] }, (_, i) => h('i' + (i < v.pips[1] ? '.on' : ''))) : [])); }
    } };
  },
  // 《別眨眼》：一隻眼睛。v.eye 是還能撐多久不眨（0～1），v.shut 是現在閉著。閉眼的時候整個手機畫面也黑一下
  eye(box) {
    const cv = h('canvas'), sm = h('small.eyet', ''), bat = bar('眼', 'br'); box.replaceChildren(cv, sm, h('div.bars', bat.e)); const g = cv.getContext('2d'); let lid = 0, last = performance.now();
    return { pv(v) {
      const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), W = Math.max(10, Math.round(r.width * d)), H = Math.max(10, Math.round(r.height * d)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } const now = performance.now(), dt = Math.min(0.2, (now - last) / 1000); last = now;
      const want = v.shut ? 1 : Math.max(0, 0.55 - (v.eye ?? 1) * 1.4); lid += (want - lid) * Math.min(1, dt * (v.shut ? 30 : 8)); const cx = W / 2, cy = H / 2, rx = Math.min(W * 0.44, H * 0.95), ry = rx * 0.5 * (1 - lid); g.clearRect(0, 0, W, H);
      g.save(); g.beginPath(); g.moveTo(cx - rx, cy); g.quadraticCurveTo(cx, cy - ry * 2, cx + rx, cy); g.quadraticCurveTo(cx, cy + ry * 2, cx - rx, cy); g.closePath(); g.fillStyle = '#d9d3c4'; g.fill(); g.clip();
      const red = 1 - (v.eye ?? 1); g.strokeStyle = `rgba(170,30,20,${red * 0.8})`; g.lineWidth = d; for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3; g.beginPath(); g.moveTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * rx * 0.5); g.quadraticCurveTo(cx + Math.cos(a + 0.4) * rx * 0.6, cy + Math.sin(a + 0.4) * rx * 0.3, cx + Math.cos(a) * rx * 0.3, cy + Math.sin(a) * rx * 0.15); g.stroke(); }
      const px = cx + (v.lx || 0) * rx * 0.3, ir = rx * 0.3; g.beginPath(); g.arc(px, cy, ir, 0, 7); g.fillStyle = '#4a3a26'; g.fill(); g.beginPath(); g.arc(px, cy, ir * (0.42 + (v.hb || 0) * 0.3), 0, 7); g.fillStyle = '#050505'; g.fill(); g.beginPath(); g.arc(px - ir * 0.3, cy - ir * 0.3, ir * 0.13, 0, 7); g.fillStyle = 'rgba(255,255,255,.8)'; g.fill(); g.restore();
      g.strokeStyle = '#8a8474'; g.lineWidth = 2 * d; g.beginPath(); g.moveTo(cx - rx, cy); g.quadraticCurveTo(cx, cy - ry * 2, cx + rx, cy); g.quadraticCurveTo(cx, cy + ry * 2, cx - rx, cy); g.stroke();
      bat.set(v.eye ?? 1); sm.textContent = v.shut ? '……' : (v.eye ?? 1) < 0.25 ? '快撐不住了' : v.sm || ''; document.body.classList.toggle('blink', !!v.shut);
    } };
  },
  // 《內鬼》：你的身分和你要做的事。內鬼的那一支手機還會多一張只有他看得到的地圖（停電的時候）
  tasks(box) {
    const role = h('b.role'), list = h('div.tasks'), foot = h('small'); box.replaceChildren(role, list, foot); let key = '';
    return { set(p) { if (p.key === key) return; key = p.key; role.textContent = p.role || ''; role.dataset.t = p.tone || ''; list.replaceChildren(...(p.list || []).map(([name, where, done]) => h('div' + (done ? '.done' : ''), h('i', done ? '✓' : ''), h('span', name), h('small', where)))); foot.textContent = p.foot || ''; }, pv() {} };
  },
};
