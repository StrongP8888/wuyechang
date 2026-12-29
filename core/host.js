// 大螢幕主機：開房間、收手機、選片、跑每一章、把規則丟出來的事件變成聲音和畫面。
// 流程：大廳 lobby →〔字卡 card → 遊戲 play → 結算 result〕× 每一章 → 回大廳
import { HostNet, PROTO, qparam, hasq, joinUrl, netMode } from './net.js';
import { GAMES } from '../games/index.js';
import { Stage } from './stage.js';
import { GameView, PCOL, MAXP } from './scene.js';
import { Hud } from './hud.js';
import { Audio } from './audio.js';
import * as U from './util.js';
import { loadChar, unloadChar, charConfig } from './rig.js';
import { CAST } from './actors.js';

export const VERSION = '0.4.0';
const FAST = hasq('fast'), MAN = hasq('manual'), OFF = qparam('q') === 'off'; // 測試用：fast 縮短字卡；manual 時鐘由 __wyc.run(秒) 推進；q=off 不畫 3D
const $ = s => document.querySelector(s);
const S = { phase: 'load', code: '', url: '', ps: [], sel: Math.max(0, GAMES.findIndex(g => g.id === qparam('g'))), mod: null, game: null, gv: null, view: null, ch: 0, t: 0, clock: 0, seed: +(qparam('seed') || Date.now() % 2147483647), net: '', card: null, cardT: 0, res: null, padT: 0, pvT: 0, hudT: 0, lobbyKey: '', roster: [], note: 0, acc: 0, calm: qparam('calm') === '1', mode: netMode() };
const stage = OFF ? null : new Stage($('#cv'), { q: qparam('q') || undefined, keep: hasq('keep') }), audio = new Audio(), net = new HostNet();
const hud = new Hud($('#ui'), { pick: i => { if (S.phase === 'lobby') { if (S.sel === i) capAct('ok'); else select(i); } }, full: () => full(), mute: () => hud.muted(audio.mute()), bot: () => addBot(), back: () => toLobby(), bright: () => bright((S.bri + 1) % 4) });
function bright(i) { S.bri = i; stage?.bright(i); hud.bright(i); try { localStorage.setItem('wyc.bri', i); } catch (e) { /* 沒差 */ } }
if (S.calm) document.documentElement.classList.add('calm');
const humans = () => S.ps.filter(p => !p.bot && p.on), active = () => S.ps.filter(p => p.bot || p.on), cap = () => humans()[0] || null; // 隊長＝最早加入、還在線上的人
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 8), freeCol = () => { const u = new Set(S.ps.map(p => p.col)); for (let i = 0; i < MAXP; i++) if (!u.has(i)) return i; return 0; };
const blank = () => ({ an: { x: 0, y: 0, a: false, b: false }, seq: -1, na: null, nb: null, rtt: null, pad: '', padN: 0, pv: '' });
const send = (p, o) => p.link?.send(o);

// ───────── 連線與玩家 ─────────
net.onStatus = s => { S.net = s === 'open' || !S.code ? '' : '配對服務斷線，重連中（已經加入的手機不受影響）'; };
net.onLink = link => { let p = null; link.onMsg = m => { if (!m || typeof m !== 'object') return; if (m.t === 'hello') p = hello(link, m); else if (p && p.link === link) onMsg(p, m); }; link.onClose = () => { if (p && p.link === link) { p.on = false; p.an.x = p.an.y = 0; p.an.a = p.an.b = false; } }; };
function hello(link, m) {
  if (m.v !== PROTO) { link.send({ t: 'bye', why: 'ver' }); return null; } const pid = String(m.pid || '').slice(0, 16); let p = S.ps.find(q => !q.bot && q.pid === pid);
  if (!p) {
    if (S.ps.filter(q => !q.bot).length >= MAXP) { link.send({ t: 'bye', why: 'full' }); return null; }
    while (S.ps.length >= MAXP) { const b = S.ps.findLast(q => q.bot && !q.sp); if (!b) break; S.ps.splice(S.ps.indexOf(b), 1); } // 滿了就請還沒上場的電腦玩家讓位
    if (S.ps.length >= MAXP) { link.send({ t: 'bye', why: 'full' }); return null; }
    p = { pid, name: cleanName(m.name) || '無名氏', col: freeCol(), bot: false, on: true, link, ...blank() }; S.ps.push(p); audio.play('join');
    if (S.phase === 'play' && S.game?.join && S.roster.length < S.mod.max) { S.roster.push(p); S.game.join(p); }
  } else { p.link?.close?.(); p.link = link; p.on = true; Object.assign(p, { seq: -1, na: null, nb: null, pad: '', pv: '' }); if (m.name) p.name = cleanName(m.name) || p.name; }
  link.send({ t: 'wel', name: p.name, col: p.col, hex: PCOL[p.col].hex, v: VERSION }); return p;
}
function onMsg(p, m) {
  if (m.t === 'in') {
    if (typeof m.s === 'number') { if (m.s <= p.seq && p.seq - m.s < 5000) return; p.seq = m.s; }
    const x = +m.x || 0, y = +m.y || 0, l = Math.hypot(x, y); p.an.x = l > 1 ? x / l : x; p.an.y = l > 1 ? y / l : y; const a = !!m.a, b = !!m.b;
    // 按下的次數是累計的：就算中間掉了封包，也不會漏掉一次按鍵
    for (const [k, held, cnt] of [['a', a, m.na], ['b', b, m.nb]]) { const key = 'n' + k, was = p.an[k]; let n = 0; if (typeof cnt === 'number') { if (p[key] != null) n = (cnt - p[key] + 256) & 255; p[key] = cnt; } if (n > 4) n = 1; for (let i = 0; i < n; i++) { btn(p, k, true); if (i < n - 1 || !held) btn(p, k, false); } if (!n && was && !held) btn(p, k, false); p.an[k] = held; }
  } else if (m.t === 'tap') tap(p, String(m.b || '').slice(0, 24)); else if (m.t === 'pong') { if (typeof m.ts === 'number') p.rtt = Math.round(performance.now() - m.ts); } else if (m.t === 'cfg') { if (m.k === 'col' && S.phase === 'lobby') { const u = new Set(S.ps.filter(q => q !== p).map(q => q.col)); for (let i = 1; i <= MAXP; i++) { const c = (p.col + i) % MAXP; if (!u.has(c)) { p.col = c; break; } } send(p, { t: 'wel', name: p.name, col: p.col, hex: PCOL[p.col].hex, v: VERSION }); } }
}
function btn(p, k, down) { audio.unlock(); if (S.phase === 'play') S.game?.press(p, k, down); }
function tap(p, b) { audio.unlock(); const isCap = p === cap(); if (b === 'ok' || b === 'back' || b === 'next' || b === 'prev') { if (isCap || p.kb) capAct(b); } else if (/^sel\d$/.test(b)) { if (isCap && S.phase === 'lobby') select(+b[3]); } else if (S.phase === 'play') S.game?.tap?.(p, b); }
setInterval(() => { const ts = performance.now(); for (const p of humans()) send(p, { t: 'ping', ts, rtt: p.rtt }); }, 2000);
function addBot() { if (S.ps.length >= MAXP) return; const names = ['阿土', '小芬', '大頭', '阿妹', '眼鏡', '胖虎']; S.ps.push({ pid: 'bot' + Math.random().toString(36).slice(2, 7), name: names.find(n => !S.ps.some(p => p.name === n)) || '電腦', col: freeCol(), bot: true, on: true, link: null, ...blank() }); audio.play('join'); }
function kbPlayer() { let p = S.ps.find(q => q.kb); if (!p && S.ps.length < MAXP) { p = { pid: 'kb', name: '鍵盤', col: freeCol(), bot: false, on: true, kb: true, link: null, ...blank() }; S.ps.push(p); audio.play('join'); } return p; }

// ───────── 流程 ─────────
function select(i) { const n = GAMES.length; S.sel = ((i % n) + n) % n; audio.play('ui', { p: 1 + S.sel * 0.12 }); }
function capAct(a) {
  audio.unlock();
  if (S.phase === 'lobby') { if (a === 'next') select(S.sel + 1); else if (a === 'prev') select(S.sel - 1); else if (a === 'ok') { if (!active().length) { S.note = S.clock + 2.5; return; } audio.play('ok'); startFilm(S.sel, +(qparam('ch') || 0)); } }
  else if (S.phase === 'card') { if (a === 'ok' && S.cardT > (FAST ? 0.1 : 1.2)) beginPlay(); else if (a === 'back') toLobby(); }
  else if (S.phase === 'result') { if (S.t < (FAST ? 0.1 : 1.5)) return; if (a === 'ok') { audio.play('ok'); const r = S.res; if (r.next === 'lobby') toLobby(); else startFilm(S.sel, r.next === 'retry' ? S.ch : S.ch + 1); } else if (a === 'back') toLobby(); }
}
// 角色檔：玩家那六個開機就讀；怪物是選到哪一部才讀那一部的（換片時把別部的丟掉，省顯示卡記憶體）。
// 回傳 true＝這一部的角色都在了；false＝正在讀。呼叫之前要先把用到舊角色的畫面清掉
let charsFor = '', charJob = null;
function needChars(mod) {
  if (!stage || charsFor === mod.id) return true; if (charJob?.id === mod.id) return false; const job = (charJob = { id: mod.id }), keep = new Set([...CAST, ...(mod.chars || [])]); charsFor = '';
  for (const g of GAMES) for (const c of g.chars || []) if (!keep.has(c)) unloadChar(c);
  Promise.all((mod.chars || []).map(loadChar)).then(() => { if (charJob === job) { charsFor = mod.id; charJob = null; } }).catch(e => { console.error(e); if (charJob === job) charJob = null; hud.toast('角色檔沒載到，請檢查網路後再試', 'bad'); });
  return false;
}
function clearGame() { S.show?.dispose?.(); S.show = null; S.view?.dispose?.(); S.gv?.dispose(); S.view = S.gv = S.game = null; S.freeze = 0; if (stage) { stage.dir.release(0.01, true); stage.shotDof = stage.shotDofR = undefined; stage.shotLight = 0; } for (const p of S.ps) p.sp = null; hud.tags([]); hud.result(null); }
function toLobby() { if (S.phase === 'lobby') return; clearGame(); S.ps = S.ps.filter(p => p.on || p.bot); S.phase = 'lobby'; S.lobbyKey = ''; S.res = null; hud.title(null); hud.mode('lobby'); audio.amb('lobby'); audio.music('lobby'); audio.tension(0); audio.chase(0); audio.heart(0); if (stage) { stage.fx.fear = 0; stage.fx.gray = 0; stage.tint(0); stage.fade(0, 1); } }
function startFilm(i, ch) {
  const mod = GAMES[i]; clearGame(); if (!needChars(mod)) { S.pendFilm = [i, ch]; S.lobbyKey = ''; return; } S.pendFilm = null; S.mod = mod; S.ch = U.clamp(ch | 0, 0, mod.chapters.length - 1); let ros = active().slice(0, mod.max); const need = (mod.fill ?? mod.min) - ros.length; for (let k = 0; k < need; k++) { addBot(); } ros = active().slice(0, mod.max); S.roster = ros;
  const env = { ps: ros, chapter: S.ch, round: S.ch, rng: U.rng32(S.seed + S.ch * 7919 + i * 131 + ((S.tries = (S.tries || 0) + 1) * 17)), opts: {}, calm: S.calm, bank: S.ch === 0 ? (S.bank = {}) : (S.bank ||= {}) }; /* bank：跨章節累計的分數（鬼抓人三節課用） */ S.game = mod.make(env);
  if (stage) { stage.dir.zoom = 1; stage.look(mod.look, mod.lookOver?.(S.ch) || {}); S.gv = new GameView(stage, S.game.world, mod.scene || {}); S.view = mod.view({ stage, scene: S.gv, hud, world: S.game.world, audio }, S.game); stage.fx.fade = 1; stage.fade(0.25, 2); }
  const c = mod.chapters[S.ch]; S.phase = 'card'; S.cardT = 0; S.t = 0; S.acc = 0; S.noteI = 0; S.mus = 0; S.musT = 0; hud.mode('game'); hud.title({ over: `${mod.en}　${['一', '二', '三'][S.ch] ? '第' + ['一', '二', '三'][S.ch] + (mod.unit || '章') : ''}`, title: c.name, sub: c.sub, lines: S.ch === 0 ? mod.how : c.lines || [], foot: '隊長按 A 開始', tone: 'veil' });
  audio.amb(mod.amb); audio.music(mod.music[0]); audio.play('card'); audio.tension(0); audio.chase(0); refreshHud(true);
}
function beginPlay() { S.phase = 'play'; S.t = 0; for (const p of S.ps) p.pv = ''; /* 手機換到遊戲畫面時會把讀數清掉：這裡也忘掉上次送過什麼，第一筆才一定會送出去（不然數值跟上一章結束時一樣的話，手機會空著等到有變化） */ hud.title(null); stage?.fade(0, 1.2); stage?.dir.release(FAST ? 0.01 : 2.2); audio.play('ok'); }
// 開場運鏡：字卡後面是貼近隊伍、慢慢繞的鏡頭；按開始才拉高成平常的俯視
function introShot() { const m = S.gv?.mid; if (!m || FAST) return; const a = 0.55 + Math.sin(S.cardT * 0.22) * 0.4, R = 6.4; stage.shotDof = 0.004; stage.shotDofR = 2.2; stage.shotLight = 0; stage.dir.shot([m.x + Math.sin(a) * R, 3.9, m.z + Math.cos(a) * R], [m.x, 0.95, m.z], 30, { cut: S.cardT < 0.1 }); }
// 抓到人的特寫：時間停一下，鏡頭貼過去看，再放開。有給怪物的位置（mx, mz）就從被抓的人肩膀後面拍過去，看得到怪物的臉；鏡頭會卡進牆裡的話換一邊、再不行就用高一點的俯角
function killcam(x, z, secs = 1.15, mx, mz) {
  if (!stage || S.calm || FAST || S.clock < (S.kcT || 0) || S.phase !== 'play') return; S.kcT = S.clock + 9; S.freeze = secs; S.kcOut = false; stage.shotDof = 0.006; stage.shotDofR = 1.4; stage.shotLight = 3.2; const w = S.game.world;
  if (mx != null) { let dx = x - mx, dz = z - mz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; for (const [d, s] of [[1.9, 0.85], [1.9, -0.85], [1.4, 0.7], [1.4, -0.7], [1.0, 0.5]]) { const px = x + dx * d - dz * s, pz = z + dz * d + dx * s; if (w.opaque(Math.floor(px), Math.floor(pz)) || w.opaque(Math.floor((px + x) / 2), Math.floor((pz + z) / 2))) continue; stage.dir.shot([px, 1.85, pz], [(x + mx) / 2, 1.38, (z + mz) / 2], 42, { secs: 0.16 }); return; } }
  stage.dir.shot([x + 1.15, 3.4, z + 3.9], [x, 1.1, z - 0.3], 34, { secs: 0.16 });
}
function endChapter() {
  const o = S.game.st.over, mod = S.mod, last = S.ch >= mod.chapters.length - 1, next = o.win || mod.always ? (last ? 'lobby' : 'next') : 'retry'; S.phase = 'result'; S.t = 0; S.res = { ...o, next };
  hud.result({ win: o.win, over: `${mod.name}　第${['一', '二', '三'][S.ch]}${mod.unit || '章'}　${mod.chapters[S.ch].name}`, title: o.title, sub: o.sub, head: o.head, rows: (o.rows || []).map(r => ({ ...r, hex: PCOL[r.col % 6].hex })), foot: next === 'next' ? '隊長按 A 進下一' + (mod.unit || '章') : next === 'retry' ? '隊長按 A 再試一次　按 B 回大廳' : '劇終　隊長按 A 回大廳' });
  audio.tension(0); audio.chase(0); audio.heart(0); audio.music(o.win ? 'win' : 'lose'); if (stage) { stage.fx.gray = o.win ? 0 : 0.8; stage.fade(0.35, 1.5); }
}

// ───────── 規則丟出來的事件 → 聲音、畫面、手機 ─────────
const MELODY = [1, 1.19, 1.5, 1.335, 1.19, 1, 0.89, 1, 1.19, 1.5, 1.78, 1.5, 1.335, 1.19, 1.335, 1]; // 音樂盒：自己寫的一小段旋律
function pan(e) { const st = S.game.st, x = e.x ?? st.ps[e.p]?.x, z = e.z ?? st.ps[e.p]?.z; if (x == null || !stage) return 0; const [sx] = stage.project(x, 0.5, z); return U.clamp((sx / stage.cssW) * 2 - 1, -1, 1) * 0.85; }
function handle(e) {
  const x = () => pan(e), P = (n, o = {}) => audio.play(n, { x: x(), ...o }), fxTo = (i, kind, text) => { const hp = S.roster.find(q => q.sp && q.sp.i === i); if (hp) send(hp, { t: 'fx', k: kind, text }); };
  switch (e.k) {
    case 'step': P(e.mode === 'run' ? 'stepRun' : e.mode === 'sneak' ? 'stepSoft' : 'step', { p: 0.9 + Math.random() * 0.2 }); break;
    case 'crunch': case 'splash': case 'rattle': P(e.k); fxTo(e.p, 'buzz'); break;
    case 'door': P(e.quiet ? 'doorQuiet' : 'door', { p: 0.9 + Math.random() * 0.25 }); break; case 'doorMon': P('door', { p: 0.62, v: 1.6 }); break; case 'doorShut': P('doorShut', { v: 0.7 }); break; case 'slam': P('slam'); stage?.dir.shake(0.3); break;
    case 'hide': P('thud', { v: e.quiet ? 0.3 : 0.9 }); break; case 'unhide': P('thud', { v: 0.5, p: 1.2 }); break; case 'rip': P('slam'); stage?.dir.shake(0.5); break;
    case 'actStart': if (e.what === 'search' || e.what === 'box' || e.what === 'read') P('search', { v: 0.7 }); break; case 'pick': P('pick'); break; case 'toss': P('toss'); break; case 'smash': P('glass'); stage?.dir.shake(0.25); break;
    case 'gasp': P('gasp'); fxTo(e.p, 'hit', '憋不住了！'); break; case 'pant': P('pant'); break; case 'breath': P('breath', { v: 0.8 }); break; case 'tired': fxTo(e.p, 'note', '喘不過氣，跑不動了'); break;
    case 'down': P('thud', { p: 0.7 }); fxTo(e.p, 'hit', '倒地了'); break; case 'revive': P('thaw'); fxTo(e.p, 'good', '被救起來了'); break;
    case 'click': P(e.fast ? 'clicks' : 'click', { v: e.fast ? 1 : 0.8, p: 0.92 + Math.random() * 0.16 }); break; case 'alert': P('clicks', { v: 1.2 }); stage?.glitch(0.3); break; case 'hunt': P('growl'); stage?.glitch(0.5); stage?.dir.shake(0.3); break;
    case 'caught': killcam(e.x, e.z, 1.15, e.mx, e.mz); P('shriek'); audio.play('sting'); hud.scare('face'); if (stage) { stage.dir.shake(1); stage.glitch(1); stage.flash(0.5, [0.7, 0.05, 0.03]); } fxTo(e.p, 'scare', '它抓到你了'); break;
    case 'charm': P('burn'); stage?.flash(0.7, [1, 0.9, 0.6]); fxTo(e.p, 'good', '護身符替你擋了一次，快跑'); break;
    case 'power': P('power'); stage?.flash(0.85); stage?.dir.shake(0.4); break; case 'blackout': audio.play('blackout'); stage?.glitch(0.7); break; case 'ding': P('ding'); break; case 'ring': P('ring'); hud.toast(`${e.name}的呼叫鈴響了`); break;
    case 'note': P('note', { p: MELODY[S.noteI++ % MELODY.length], v: e.soft ? 0.5 : 0.9 }); break; case 'lull': audio.play('stingSoft'); break; case 'lure': audio.play('stingSoft'); break; case 'wake': audio.play('sting'); P('shriek', { p: 0.7 }); stage?.glitch(1); stage?.dir.shake(0.8); break;
    case 'win': case 'lose': break;
    case 'toast': hud.toast(e.text, e.tone); break; case 'sub': hud.sub(e.text, e.secs || 4.5, e.who || ''); break; case 'obj': S.hudT = 0; break;
    case 'sfx': audio.play(e.n, { x: e.x != null ? x() : 0, v: e.v, p: e.p }); break; case 'padfx': fxTo(e.p, e.kind, e.text); break;
    case 'scare': hud.scare(e.kind || 'face'); break; case 'shake': stage?.dir.shake(e.v); break; case 'flash': stage?.flash(e.v, e.c); break; case 'glitch': stage?.glitch(e.v); break;
    default: break;
  }
  S.view?.onEv?.(e, { P, fxTo, hud, stage, audio, killcam });
}

// ───────── 手機畫面 ─────────
function padOf(p) {
  const isCap = p === cap(), base = { cap: isCap, film: S.mod?.id || '', col: p.col };
  if (S.phase === 'lobby') return { ...base, mode: 'lobby', sel: S.sel, films: GAMES.map(g => [g.name, g.tag]), capName: cap()?.name || '' };
  if (S.phase === 'card') return { ...base, mode: 'card', title: S.mod.chapters[S.ch].name, text: S.mod.chapters[S.ch].sub, btn: '開始' };
  if (S.phase === 'result') return { ...base, mode: 'card', title: S.res.title, text: S.res.sub, btn: S.res.next === 'next' ? '下一' + (S.mod.unit || '章') : S.res.next === 'retry' ? '再試一次' : '回大廳', back: S.res.next === 'retry' ? '回大廳' : '' };
  return { ...base, ...(S.game.pad(p) || { mode: 'wait', text: '看大螢幕' }) };
}
function refreshPads(dt) {
  S.padT -= dt; S.pvT -= dt; const doPad = S.padT <= 0, doPv = S.pvT <= 0 && S.phase === 'play'; if (doPad) S.padT = 0.1; if (S.pvT <= 0) S.pvT = 0.125;
  for (const p of humans()) { if (!p.link) continue; if (doPad) { const o = padOf(p), k = JSON.stringify(o); if (k !== p.pad) { p.pad = k; if (o.mode !== p.padMode) { p.padMode = o.mode; p.pv = ''; } /* 手機換畫面時會把讀數清掉：下一筆讀數要重送，就算數值沒變 */ send(p, { t: 'pad', n: ++p.padN, ...o }); } } if (doPv) { const v = S.game.pv?.(p); if (v) { const k = JSON.stringify(v); if (k !== p.pv) { p.pv = k; send(p, { t: 'pv', ...v }); } } } }
}
function refreshHud(force) {
  if (S.phase === 'lobby') { const c = cap(), mod = GAMES[S.sel], n = active().length; hud.lobby({ code: S.code, url: S.url, urlShow: S.url.replace(/^https?:\/\//, ''), net: S.net, room: S.mode === 'room', sound: audio.ctx?.state === 'running', films: GAMES, sel: S.sel, max: MAXP, ps: S.ps.map(p => ({ name: p.name, col: p.col, hex: PCOL[p.col].hex, on: p.on, bot: p.bot, cap: p === c })), note: !n ? (S.clock < S.note ? '至少要有一個人加入' : '拿手機掃 QR Code 加入') : c ? `隊長 ${c.name}：左右選片，按 A 開演` : '按 Enter 開演', warn: `可以 ${mod.min}–${mod.max} 人玩${n < (mod.fill ?? mod.min) ? '，人不夠會補電腦' : ''}．含閃爍畫面與突然的巨響` }); return; }
  if (!S.game) return; S.hudT -= force ? 99 : 0; hud.game({ ...S.game.hud(), code: S.code }); hud.cards(S.game.cards().map(c => ({ ...c, hex: PCOL[c.col % 6].hex })));
}

// ───────── 每一格 ─────────
function tick(dt) {
  S.clock += dt; S.t += dt; audio.update(dt);
  if (S.phase === 'lobby') { lobbyScene(dt); refreshHud(); }
  else if (S.game) {
    const g = S.game, st = g.st;
    if (S.phase === 'card') { S.cardT += dt; if (stage) introShot(); if (FAST && S.cardT > 0.3) beginPlay(); else if (!cap() && S.cardT > 6) beginPlay(); }
    if (S.freeze > 0) { S.freeze -= dt; if (S.freeze < 0.3 && !S.kcOut) { S.kcOut = true; stage?.dir.release(0.55); } } // 特寫中：規則不往下跑，只有畫面在動
    else if (S.phase === 'play') { S.acc = Math.min(S.acc + dt, 0.1); const h = 1 / 60; while (S.acc >= h) { S.acc -= h; for (const p of S.roster) if (p.bot || (!p.on && !p.kb)) g.bot(p, h); g.update(h); if (st.evs.length) { const evs = st.evs.splice(0); for (const e of evs) handle(e); } if (st.over) { endChapter(); break; } } }
    const thr = S.phase === 'play' ? st.threat || 0 : 0; audio.tension(thr); audio.chase(S.phase === 'play' && st.chase); audio.heart(thr > 0.4 ? thr : 0);
    // 音樂插槽：被追的那一刻立刻切到追逐曲；平靜下來要連續 4 秒才切回去，免得一直來回切
    if (S.phase === 'play') { const want = Math.min(st.music ?? (st.chase ? 1 : 0), S.mod.music.length - 1); if (want !== S.mus) { S.musT = want > S.mus ? 9 : S.musT + dt; if (S.musT > 4) { S.mus = want; S.musT = 0; audio.music(S.mod.music[want]); } } else S.musT = 0; }
    if (S.gv) { stage.fx.fear = U.damp(stage.fx.fear, thr, 3, dt); stage.fx.pulse = thr > 0.4 ? Math.max(0, Math.sin(S.clock * (5 + thr * 6))) * thr : 0; S.gv.sync(st, dt, { ...(S.view?.sync?.() || {}), still: S.freeze > 0 }); S.view?.update(dt); const tags = S.gv.tags; S.view?.tags?.(tags); hud.tags(S.phase === 'card' ? [] : tags); }
    S.hudT -= dt; if (S.hudT <= 0) { S.hudT = 0.2; refreshHud(); }
  }
  refreshPads(dt); hud.sys(S.net);
}
// 大廳背後：選到哪一部，就演那一部的一小段 3D 近景（鏡頭在場景裡、跟人一樣高）。牆和天花板在這裡是完整的，遊戲中才切開
function lobbyScene(dt) {
  if (!stage) return; const mod = GAMES[S.sel], key = mod.id;
  if (S.lobbyKey !== key) {
    if (!S.lobbyAt) { S.lobbyAt = S.clock + (S.lobbyKey ? 0.4 : 0); stage.fade(1, 0.35); } if (S.clock < S.lobbyAt) return; if (S.show || S.gv) { S.show?.dispose?.(); S.show = null; S.gv?.dispose(); S.gv = null; stage.dir.release(0.01, true); }
    if (S.pendFilm) { if (needChars(GAMES[S.pendFilm[0]])) startFilm(...S.pendFilm); return; } if (!needChars(mod)) return; /* 這一部的怪物還在讀：先黑著 */ S.lobbyAt = 0; S.lobbyKey = key; stage.look(mod.look); const w = mod.map(); mod.lobbyLamps?.(w);
    S.gv = new GameView(stage, w, { frame: 'full', map: { ...(mod.scene?.map || {}), wallH: 3.2 } }); S.show = mod.showcase?.({ stage, scene: S.gv, world: w }) || null; S.lobbySt = S.show?.st || { ps: [], items: [], shots: [], rings: [], haz: [] }; stage.fx.fade = 1; stage.fade(0, 1.4); stage.dir.zoom = S.show ? 1 : 1.18;
  }
  if (S.gv) { stage.dir.hand = 3; S.show?.update(dt); S.gv.sync(S.lobbySt, dt, { focus: S.show?.focus }); }
}
function full() { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); } catch (e) { /* 有些環境不給全螢幕 */ } }

// ───────── 鍵盤（大螢幕這台電腦也可以直接下場：WASD／方向鍵移動，J 是 A 鍵，K 是 B 鍵）─────────
const keys = new Set();
addEventListener('keydown', e => {
  if (e.repeat) return; audio.unlock(); const k = e.key.toLowerCase(); keys.add(k);
  if (k === 'f') return full(); if (k === 'm') return hud.muted(audio.mute()); if (k === 'b') return bright((S.bri + 1) % 4); if (k === 'escape') return toLobby(); if (k === 'p') { S.fps = !S.fps; return; }
  if (S.phase === 'lobby') { if (k === 'arrowright') capAct('next'); else if (k === 'arrowleft') capAct('prev'); else if (k === 'enter' || k === ' ') { if (!active().length) kbPlayer(); capAct('ok'); } else if (k === 'd') addBot(); else if (k === 'j' || k === 'w' || k === 'a' || k === 's') kbPlayer(); else if (k === 'backspace') { const b = S.ps.findLast(p => p.bot); if (b) S.ps.splice(S.ps.indexOf(b), 1); } return; }
  if (k === 'enter') return capAct('ok'); if (k === 'backspace') return capAct('back'); const p = S.ps.find(q => q.kb); if (!p) return; if (k === 'j' || k === ' ') { p.an.a = true; btn(p, 'a', true); if (S.phase !== 'play') capAct('ok'); } else if (k === 'k' || k === 'shift') { p.an.b = true; btn(p, 'b', true); }
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); const p = S.ps.find(q => q.kb); if (!p) return; if (k === 'j' || k === ' ') { p.an.a = false; btn(p, 'a', false); } else if (k === 'k' || k === 'shift') { p.an.b = false; btn(p, 'b', false); } });
function kbInput() { const p = S.ps.find(q => q.kb); if (!p) return; const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0), y = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), l = Math.hypot(x, y) || 1, m = keys.has('control') || keys.has('c') ? 0.5 : 1; p.an.x = (x / l) * m; p.an.y = (y / l) * m; } // 按住 Ctrl 或 C 是躡腳
addEventListener('pointerdown', () => audio.unlock());

// ───────── 開機 ─────────
function resize() { stage?.fit(innerWidth, innerHeight); }
addEventListener('resize', resize); resize();
let last = performance.now(), frames = 0, fpsT = 0;
function frame(now) {
  requestAnimationFrame(frame); const gap = now - last; let dt = Math.min(0.1, gap / 1000); last = now; if (MAN) dt = 0; kbInput(); if (dt > 0) tick(dt);
  if (stage && !S.hold) { stage.step(dt); stage.draw(); if (dt > 0 && document.visibilityState === 'visible') stage.meter(gap); } // 用「兩格之間隔多久」來量：顯示卡撐不住時（低於大約 40 格）自動降解析度、再降畫質
  if (S.fps) { frames++; fpsT += dt; if (fpsT > 1) { hud.sys(`${frames} fps　${stage?.q}　×${stage?.scale.toFixed(2)}`); frames = 0; fpsT = 0; } }
}
async function boot() {
  await audio.load();
  if (stage) { // 角色檔（寫實的人和怪物）：開機時讀玩家和第一部片的怪物，其他的選到才讀。低畫質時貼圖縮小
    const names = [...new Set([...CAST, ...(GAMES[S.sel].chars || [])])], tip = $('#load p'); charsFor = GAMES[S.sel].id; let n = 0; if (stage.q === 'low') charConfig({ tex: 1024 });
    try { await Promise.all(names.map(async c => { await loadChar(c); if (tip) tip.textContent = `載入角色 ${++n} / ${names.length}`; })); } catch (e) { console.error(e); if (tip) tip.textContent = '角色檔沒載到，請檢查網路後重新整理'; throw e; }
  } try { S.code = await net.open(qparam('code') || (() => { try { return sessionStorage.getItem('wyc.code'); } catch (e) { return ''; } })() || ''); try { sessionStorage.setItem('wyc.code', S.code); } catch (e) { /* 沒差 */ } S.url = joinUrl(S.code); } catch (e) { S.net = S.mode === 'room' ? '這個頁面連不上多人房間：請確認已登入 Claude，或改用 GitHub Pages 版' : '連不上配對服務，手機暫時加不進來（可以先按 J 用鍵盤玩）'; console.warn('net', e); }
  for (let i = 0; i < +(qparam('bots') || 0); i++) addBot(); if (hasq('kb')) kbPlayer(); bright(U.clamp(+(qparam('bri') ?? (() => { try { return localStorage.getItem('wyc.bri'); } catch (e) { return null; } })() ?? 1) | 0, 0, 3));
  if (stage) hud.preload(); S.phase = 'lobby'; hud.mode('lobby'); audio.amb('lobby'); audio.music('lobby'); $('#load')?.classList.add('off'); setTimeout(() => $('#load')?.remove(), 1200);
  if (hasq('auto')) startFilm(S.sel, +(qparam('ch') || 0)); requestAnimationFrame(frame);
}
window.__wyc = { S, GAMES, stage, audio, hud, tick, capAct, addBot, startFilm, toLobby, /* 測試用：film(第幾部, 第幾章) 會先回大廳、把那一部的角色讀好再開演 */ async film(i, ch = 0) { toLobby(); S.sel = i; await new Promise(ok => { const go = () => (needChars(GAMES[i]) ? ok() : setTimeout(go, 40)); go(); }); startFilm(i, ch); }, run(secs, step = 1 / 60) { for (let t = 0; t < secs - 1e-9; t += step) { tick(step); if (stage) stage.step(step); } }, draw() { stage?.draw(); } };
boot();
