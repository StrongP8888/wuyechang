// 手機搖桿：加入房間 → 左邊搖桿、右邊 A／B 兩顆鍵，中間是「只有你看得到」的私人畫面（心跳、聲音、儀器讀數、鬼的雷達…）。
// 主機用 {t:'pad', mode, …} 告訴手機現在顯示什麼：lobby 大廳｜card 字卡｜play 遊戲中｜wait 等待；{t:'pv', …} 是每秒更新好幾次的私人讀數；{t:'fx', k, text} 是震動、閃光、提示。
// 手機送出 {t:'in', s 序號, x, y 搖桿, a／b 是否按住, na／nb 累計按了幾次}：每一筆都是完整狀態，掉封包也不怕。
import { PadNet, PROTO, cleanCode, qparam, netMode } from './net.js';
import { h, on, store } from './dom.js';
import { PANELS } from './panels.js';

const NICK = '阿明 小華 阿嬤 大頭 眼鏡 小芬 阿土 胖虎 阿妹 班長 學弟 學姊 阿伯 老王 小黑 阿花 麻糬 豆花 米香 芋圓'.split(' ');
const S = { view: 'join', pid: qparam('pid') || store.get('pid') || Math.random().toString(36).slice(2, 10), name: store.get('name') || NICK[Math.floor(Math.random() * NICK.length)], code: cleanCode(location.hash), link: null, me: null, pad: { mode: 'join' }, pv: {}, padN: 0, key: '', rtt: null, tries: 0, last: 0, left: false, wake: null, x: 0, y: 0, a: false, b: false, na: 0, nb: 0, seq: 0, sent: '', sentT: 0, buzz: store.get('buzz', '1') === '1', lefty: store.get('lefty') === '1', snd: store.get('snd', '1') === '1', navT: 0, hbT: 0 };
if (!qparam('pid')) store.set('pid', S.pid);
const app = document.getElementById('app'), B = (cls, kids, f) => { const b = on(h('button' + cls, kids), f); b.type = 'button'; return b; };
const who = h('div.who'), netEl = h('span.net'), gear = B('.gear', '設定', () => settings()), main = h('div'), flash = h('div'), toastEl = h('div'), edge = h('div'), P = h('div', h('div.top', who, netEl, gear), main, edge, flash, toastEl); P.id = 'pad'; main.id = 'main'; flash.id = 'flash'; toastEl.id = 'toast'; edge.id = 'edge'; app.replaceChildren(P);
const send = o => S.link?.send(o), r2 = v => Math.round(v * 100) / 100, buzz = p => { if (!S.buzz) return; try { navigator.vibrate?.(p); } catch (e) { /* iPhone 不支援震動 */ } };

// ───────── 手機自己的聲音：心跳、提示音、收音機雜訊、耳語（從你手上的手機傳出來，只有你聽得到）─────────
let ac = null, nbuf = null;
const snd = {
  ok: () => ac && ac.state === 'running' && S.snd,
  tone(f, d = 0.12, v = 0.25, type = 'triangle', to = 0, at = 0) { if (!snd.ok()) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.05); },
  noise(d = 0.3, v = 0.2, f = 1800, q = 1, to = 0, at = 0) { if (!snd.ok()) return; if (!nbuf) { nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = nbuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; } const t = ac.currentTime + at, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nbuf; s.loop = true; fl.type = 'bandpass'; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + d); fl.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(fl).connect(g).connect(ac.destination); s.start(t, Math.random() * 0.8); s.stop(t + d + 0.05); },
  heart(v) { snd.tone(60, 0.1, 0.5 * v, 'sine', 40); snd.tone(52, 0.12, 0.38 * v, 'sine', 36, 0.15); },
  blip: (...fs) => fs.forEach((f, i) => snd.tone(f, 0.13, 0.22, 'triangle', 0, i * 0.09)),
  static: (d = 0.8) => snd.noise(d, 0.22, 2600, 0.4),
  whisper() { for (let i = 0; i < 5; i++) snd.noise(0.14, 0.3, 900 + Math.random() * 1600, 3.5, 0, i * 0.19 + Math.random() * 0.05); },
  scare() { for (const f of [620, 933, 1244]) snd.tone(f, 0.8, 0.2, 'sawtooth', f * 1.9); snd.noise(0.8, 0.4, 2600, 1.2, 5200); snd.tone(70, 0.9, 0.6, 'sine', 30); },
  clack() { snd.tone(820, 0.05, 0.3, 'triangle'); snd.noise(0.03, 0.3, 2600, 4); snd.tone(760, 0.05, 0.3, 'triangle', 0, 0.09); snd.noise(0.03, 0.3, 2600, 4, 0, 0.09); },
};
async function awake() { try { if (navigator.wakeLock && !S.wake && netMode() !== 'room') { S.wake = await navigator.wakeLock.request('screen'); S.wake.addEventListener('release', () => { S.wake = null; }); } } catch (e) { /* 拿不到就算了，頂多螢幕會自己暗 */ } }
function arm() { try { ac ??= new (globalThis.AudioContext || globalThis.webkitAudioContext)(); ac.resume?.(); } catch (e) { /* 沒聲音也能玩 */ } awake(); } // 要在點擊事件裡呼叫

// ───────── 回饋：閃一下、震一下、跳一行字 ─────────
function pop(k, text) { // hit 壞事｜good 好事｜note 一行字｜buzz 輕震｜scare 被抓到｜cold 鬼在旁邊｜whisper 耳語｜static 雜訊｜clack 擲筊
  if (k === 'buzz') return buzz(25); if (k === 'whisper') { snd.whisper(); buzz([20, 60, 20, 60, 20]); } else if (k === 'static') snd.static(); else if (k === 'clack') { snd.clack(); buzz([15, 70, 15]); }
  if (k === 'scare') { P.classList.add('scare'); setTimeout(() => P.classList.remove('scare'), 900); buzz([400, 60, 300]); snd.scare(); }
  if (k === 'hit' || k === 'good' || k === 'scare' || k === 'cold') { flash.className = k; flash.getAnimations().forEach(a => a.cancel()); flash.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: k === 'scare' ? 900 : 480, easing: 'ease-out' }); }
  if (k === 'hit') { buzz([80, 40, 80]); snd.blip(240, 170); } else if (k === 'good') { buzz(40); snd.blip(660, 990); } else if (k === 'note') buzz(18); else if (k === 'cold') { buzz([30, 50, 30, 50, 120]); snd.noise(0.6, 0.12, 700, 2, 300); }
  if (text) { toastEl.textContent = text; toastEl.className = k; toastEl.getAnimations().forEach(a => a.cancel()); toastEl.animate([{ transform: 'translate(-50%, 40%)', opacity: 0 }, { transform: 'translate(-50%, 0)', opacity: 1, offset: 0.12 }, { transform: 'translate(-50%, 0)', opacity: 1, offset: 0.82 }, { transform: 'translate(-50%, -30%)', opacity: 0 }], { duration: 2800, easing: 'ease-out' }); }
}
// 心跳：怪物越近跳越快。能震動就震，不能震就用聲音和畫面邊緣的紅光
setInterval(() => { const hb = S.view === 'play' && S.pad.mode === 'play' ? S.pv.hb || 0 : 0; edge.style.opacity = hb > 0.3 ? String(Math.min(1, (hb - 0.3) * 1.6)) : '0'; if (hb < 0.35) { S.hbT = 0; return; } S.hbT -= 0.1; if (S.hbT > 0) return; S.hbT = 60 / (58 + hb * 90); buzz([28, 100, 22]); snd.heart(0.4 + hb * 0.6); edge.getAnimations().forEach(a => a.cancel()); edge.animate([{ filter: 'brightness(2.2)' }, { filter: 'brightness(1)' }], { duration: 300 }); }, 100);

// ───────── 搖桿與按鍵 ─────────
// 搖桿是「浮動」的：手指按在哪裡，那裡就是中心。推一點點是躡腳，所以畫了一圈內圈標出躡腳的範圍
function stick() {
  const base = h('i.base', h('i.inner')), knob = h('i.knob'), zone = h('div.stick', h('span.hintS', '搖桿'), base, knob); let id = null, ox = 0, oy = 0, R = 60;
  const put = (x, y) => { let dx = x - ox, dy = y - oy; const d = Math.hypot(dx, dy); if (d > R) { ox += (dx / d) * (d - R); oy += (dy / d) * (d - R); dx = x - ox; dy = y - oy; } const m = Math.min(1, Math.hypot(dx, dy) / R), k = m < 0.12 ? 0 : ((m - 0.12) / 0.88) / (m || 1); S.x = (dx / R) * k; S.y = (-dy / R) * k; const r = zone.getBoundingClientRect(); base.style.transform = `translate(${ox - r.left}px,${oy - r.top}px)`; knob.style.transform = `translate(${ox - r.left + dx}px,${oy - r.top + dy}px)`; zone.classList.toggle('soft', m > 0.12 && Math.hypot(S.x, S.y) < 0.62); }; // 手指拉太遠，中心會跟著被拖過去
  const end = e => { if (e.pointerId !== id) return; id = null; S.x = S.y = 0; zone.classList.remove('on', 'soft'); flush(); };
  zone.addEventListener('pointerdown', e => { if (id != null) return; e.preventDefault(); arm(); id = e.pointerId; try { zone.setPointerCapture(id); } catch (x) { /* 沒差 */ } const r = zone.getBoundingClientRect(); R = Math.max(46, Math.min(r.width, r.height) * 0.32); ox = Math.min(r.right - R * 0.6, Math.max(r.left + R * 0.6, e.clientX)); oy = Math.min(r.bottom - R * 0.6, Math.max(r.top + R * 0.6, e.clientY)); base.style.setProperty('--r', R + 'px'); zone.classList.add('on'); put(e.clientX, e.clientY); });
  zone.addEventListener('pointermove', e => { if (e.pointerId === id) { e.preventDefault(); put(e.clientX, e.clientY); } }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, end); return zone;
}
function btn(cls, kids, down, up) { const b = h('button.' + cls, kids); b.type = 'button'; let id = null; const end = e => { if (e.pointerId !== id) return; id = null; b.classList.remove('on'); up?.(); }; b.addEventListener('pointerdown', e => { e.preventDefault(); arm(); if (id != null) return; id = e.pointerId; try { b.setPointerCapture(id); } catch (x) { /* 沒差 */ } b.classList.add('on'); down(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, end); return b; }
const pressA = () => { buzz(12); S.na = (S.na + 1) & 255; S.a = true; flush(); }, pressB = () => { buzz(12); S.nb = (S.nb + 1) & 255; S.b = true; flush(); };
function flush() { if (!S.link) return; const s = `${r2(S.x)},${r2(S.y)},${S.a ? 1 : 0},${S.b ? 1 : 0},${S.na},${S.nb}`, t = performance.now(); if (s === S.sent && t - S.sentT < 250) return; S.sent = s; S.sentT = t; send({ t: 'in', s: ++S.seq, x: r2(S.x), y: r2(S.y), a: S.a ? 1 : 0, b: S.b ? 1 : 0, na: S.na, nb: S.nb }); }
setInterval(() => { if (S.view !== 'play' || !S.link) return; if (S.pad.mode === 'lobby' && S.pad.cap) { const t = performance.now(); if (Math.abs(S.x) > 0.6) { if (t > S.navT) { S.navT = t + (S.navT ? 300 : 450); send({ t: 'tap', b: S.x > 0 ? 'next' : 'prev' }); buzz(8); } } else S.navT = 0; } flush(); }, 33); // 一秒 30 次；沒變化就不送（每 0.25 秒送一次保持連線）

// ───────── 畫面 ─────────
function view(v) { S.view = v; P.dataset.view = v; S.key = ''; who.hidden = v !== 'play'; if (v !== 'play') { delete P.dataset.mode; delete P.dataset.tone; delete P.dataset.film; } }
const tip = s => { const t = main.querySelector('.tip'); if (t) t.textContent = s || ''; };
function join(msg = '') {
  view('join'); let code = S.code; const box = h('div.code'), nm = h('input'); nm.id = 'name'; nm.maxLength = 8; nm.value = S.name; nm.autocomplete = 'off'; nm.enterKeyHint = 'done'; nm.setAttribute('aria-label', '名字');
  const type = () => { const i = h('input'); i.id = 'code'; i.maxLength = 4; i.placeholder = 'ABCD'; i.autocapitalize = 'characters'; i.autocomplete = 'off'; i.value = code.length === 4 ? '' : code; i.setAttribute('aria-label', '房號'); i.addEventListener('input', () => { code = i.value = cleanCode(i.value); if (code.length === 4) i.blur(); }); box.replaceChildren(i); return i; };
  if (code.length === 4) box.append(h('div.tiles', [...code].map(c => h('b', c))), B('.sm', '改', () => type().focus())); else type();
  const go = B('.big', '入場', async () => { if (go.disabled) return; if (code.length !== 4) return tip('請輸入大螢幕上的 4 個英文字'); go.disabled = true; S.code = code; S.name = nm.value.trim().slice(0, 8) || S.name; store.set('name', S.name); tip('連線中'); arm(); document.activeElement?.blur?.(); S.left = false; S.tries = 0; await connect(true); go.disabled = false; });
  main.replaceChildren(h('div.form', h('small', 'MIDNIGHT SHOW'), h('h1', '午夜場'), h('label', h('span', '名字'), h('div.name', nm, B('.sm', '換一個', () => { nm.value = NICK[Math.floor(Math.random() * NICK.length)]; }))), h('label', h('span', '房號'), box), go, h('div.tip', msg || (code.length === 4 ? '' : '先用電腦或電視打開同一個網址當大螢幕，再輸入上面的房號')), h('p.warn', '這是恐怖遊戲：會有突然的巨響、閃爍畫面，手機也會震動。')));
}
function settings() {
  const seg = (title, opts, cur, fn) => { const s = h('div.seg'), bs = opts.map(([v, t]) => B(v === cur ? '.on' : '', t, () => { bs.forEach(b => b.classList.remove('on')); bs[opts.findIndex(o => o[0] === v)].classList.add('on'); fn(v); })); s.append(...bs); return h('div.rowS', h('span', title), s); }, close = () => sh.remove();
  const sh = h('div.sheet', h('div', h('h2', '設定'), seg('震動', [['1', '開'], ['0', '關']], S.buzz ? '1' : '0', v => { S.buzz = v === '1'; store.set('buzz', v); buzz(30); }), seg('手機的聲音', [['1', '開'], ['0', '關']], S.snd ? '1' : '0', v => { S.snd = v === '1'; store.set('snd', v); }), seg('搖桿位置', [['0', '左手'], ['1', '右手']], S.lefty ? '1' : '0', v => { S.lefty = v === '1'; store.set('lefty', v); P.classList.toggle('lefty', S.lefty); }), h('p', S.rtt != null ? `連線延遲約 ${S.rtt} 毫秒` : ''), h('div.two', B('', '全螢幕', () => { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); } catch (e) { /* iPhone 沒有 */ } close(); }), S.link ? B('', '離開房間', () => { close(); leave(''); }) : null), B('.big', '好了', close)));
  sh.addEventListener('click', e => { if (e.target === sh) close(); }); P.append(sh);
}
let els = null, panel = null; // 遊戲畫面的元素：結構沒變就只換字
function draw() {
  const m = S.pad, me = S.me || {}, mode = m.mode, pk = m.panel?.k || 'meters', k = [mode, me.name, me.hex, m.cap, m.film, mode === 'play' ? pk + (m.panel?.key || '') : '', mode === 'lobby' ? m.films?.length : '', mode === 'card' ? [m.title, m.text, m.btn, m.back].join() : '', mode === 'wait' ? [m.big, m.text].join() : ''].join('|');
  P.dataset.mode = mode; P.dataset.tone = m.tone || ''; P.dataset.film = m.film || ''; P.classList.toggle('lefty', S.lefty); if (me.hex) P.style.setProperty('--pc', me.hex);
  if (k !== S.key) { S.key = k; els = {}; panel = null; build(m, me, pk); }
  if (mode === 'play') { const E = els; setBtn(E.a, m.a); setBtn(E.b, m.b); if (m.note !== E.noteK) { E.noteK = m.note; E.note.textContent = m.note || ''; } if (m.inv !== E.invK) { E.invK = m.inv; E.inv.textContent = m.inv || ''; E.inv.hidden = !m.inv; } panel?.set?.(m.panel || {}, m); panel?.pv?.(S.pv, m); }
  else if (mode === 'lobby') { els.items.forEach((b, i) => b.classList.toggle('on', i === m.sel)); els.start.hidden = !m.cap; els.note.textContent = m.cap ? '你是隊長：點一部片，按「開演」' : m.capName ? `等隊長 ${m.capName} 選片` : '等待中'; }
}
const setBtn = (b, label) => { if (b.k === label) return; b.k = label; b.firstChild.textContent = label === '…' ? '' : label || ''; b.classList.toggle('off', !label); b.classList.toggle('busy', label === '…'); b.classList.toggle('long', (label || '').length > 2); };
function build(m, me, pk) {
  const mode = m.mode; who.replaceChildren(h('i.dot'), h('b', me.name || ''));
  if (mode === 'play') {
    const a = btn('a', h('span', ''), pressA, () => { S.a = false; flush(); }), b = btn('b', h('span', ''), pressB, () => { S.b = false; flush(); }), note = h('div.note'), inv = h('div.inv'), box = h('div.panel'); Object.assign(els, { a, b, note, inv }); const mk = PANELS[pk] || PANELS.meters; panel = mk(box, { send, buzz, snd, pop, S }); P.dataset.panel = pk;
    main.replaceChildren(stick(), h('div.mid', note, box, inv), h('div.btns', b, a));
  } else if (mode === 'lobby') {
    const items = (m.films || []).map(([name, tag], i) => B('.gi', [h('b', name), h('small', tag)], () => { if (S.pad.cap) { send({ t: 'tap', b: 'sel' + i }); buzz(10); } })), start = B('.big.start', '開演', () => { send({ t: 'tap', b: 'ok' }); buzz(20); }), note = h('div.line'); Object.assign(els, { items, start, note });
    main.replaceChildren(h('div.hud', h('div.me', h('i.dot.lg'), h('b', me.name || ''), B('.sm', '換顏色', () => { send({ t: 'cfg', k: 'col' }); buzz(8); })), note, h('div.list', items), start));
  } else if (mode === 'card') main.replaceChildren(h('div.card', h('h2', m.title || ''), h('p', m.text || ''), m.cap ? h('div.two', m.back ? B('', m.back, () => { send({ t: 'tap', b: 'back' }); buzz(10); }) : null, B('.big', m.btn || '繼續', () => { send({ t: 'tap', b: 'ok' }); buzz(20); })) : h('div.line', '看大螢幕，等隊長')));
  else main.replaceChildren(h('div.card', h('div.wait', m.big || '等'), h('div.line', m.text || '看大螢幕')));
}

// ───────── 連線 ─────────
const why = e => { const t = e?.type || ''; if (t === 'peer-unavailable') return '找不到這個房號，看一下大螢幕再輸入'; if (t === 'no-room') return '這個頁面連不上多人房間，請確認已登入 Claude'; if (t === 'browser-incompatible') return '這個瀏覽器不支援，請改用 Safari 或 Chrome'; if (['timeout', 'network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(t)) return '連不上配對服務，檢查網路後再按一次'; return `連線失敗（${t || e?.message || '不明原因'}）`; };
async function connect(first) {
  netEl.textContent = '連線中'; if (first) tip('連線中');
  try {
    const link = await new PadNet().connect(S.code); if (S.left) return link.close(); S.link = link; S.tries = 0; S.last = Date.now(); S.sent = ''; S.padN = 0; link.onMsg = onMsg; link.onClose = lost; link.send({ t: 'hello', v: PROTO, pid: S.pid, name: S.name }); netEl.textContent = '';
    try { sessionStorage.setItem('wyc.room', S.code); } catch (e) { /* 沒差 */ } if (first) { S.pad = { mode: 'wait', big: '等', text: '連上了，請看大螢幕' }; view('play'); draw(); try { history.replaceState(null, '', location.pathname + location.search + '#' + S.code); } catch (e) { /* 不重要 */ } }
  } catch (e) { if (first) { netEl.textContent = ''; tip(why(e)); } else retry(); }
}
function lost() { S.link = null; if (S.left) return; netEl.textContent = '斷線，重連中'; retry(); }
function retry() { if (S.left) return; if (++S.tries > 40) { S.left = true; return join('連不回房間，請重新加入'); } setTimeout(() => connect(false), 1500); }
function leave(msg) { S.left = true; try { sessionStorage.removeItem('wyc.room'); } catch (e) { /* 沒差 */ } const l = S.link; S.link = null; if (l) { l.onClose = null; l.close(); } join(msg); }
function onMsg(m) {
  if (!m) return; S.last = Date.now();
  if (m.t === 'ping') { send({ t: 'pong', ts: m.ts }); if (m.rtt != null) { S.rtt = m.rtt; netEl.textContent = m.rtt < 150 ? '' : m.rtt < 300 ? '連線普通' : '連線慢'; } }
  else if (m.t === 'wel') { S.me = m; S.name = m.name; if (S.view === 'play') draw(); }
  else if (m.t === 'pad') { if (m.n <= S.padN && S.padN - m.n < 1000) return; S.padN = m.n; const was = S.pad.mode; S.pad = m; if (m.mode !== was) { S.x = S.y = 0; S.a = S.b = false; S.navT = 0; S.pv = {}; } if (S.view === 'play') draw(); }
  else if (m.t === 'pv') { S.pv = m; if (S.view === 'play' && S.pad.mode === 'play') panel?.pv?.(m, S.pad); }
  else if (m.t === 'fx') pop(m.k, m.text);
  else if (m.t === 'bye') leave(m.why === 'full' ? '房間滿了（最多 6 人）' : m.why === 'ver' ? '版本不同，請大螢幕和手機都重新整理' : '已離開房間');
}
setInterval(() => { if (S.link && Date.now() - S.last > 8000) { const l = S.link; l.onClose = null; l.close(); lost(); } }, 2000); // 主機太久沒消息就當作斷線，自己重連
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') awake(); else { S.x = S.y = 0; S.a = S.b = false; flush(); } });
addEventListener('hashchange', () => { const c = cleanCode(location.hash); if (c.length === 4 && c !== S.code) { S.code = c; leave(''); } });
for (const n of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(n, e => e.preventDefault());
window.__pad = { S, pop, pressA, pressB, flush, stickTo(x, y) { S.x = x; S.y = y; flush(); }, hold(k, v) { if (v) (k === 'a' ? pressA : pressB)(); else { S[k] = false; flush(); } } }; join();
// 玩到一半不小心重新整理：同一個分頁、同一個房號就直接連回去
try { if (S.code.length === 4 && sessionStorage.getItem('wyc.room') === S.code) { tip('連回房間中'); S.left = false; S.tries = 0; connect(true); } } catch (e) { /* 沒差 */ }
