// 聲音：全部即時合成，沒有音檔。恐怖遊戲一半靠聲音，所以分四層：
//   環境（低頻嗡鳴＋每張地圖自己的遠處怪聲）、緊張（怪物越近越尖的不協和弦）、追逐（鼓點）、單發音效（腳步、門、玻璃、尖叫…）
// 音樂插槽：music/tracks.json 裡填了檔名的插槽（例如 Suno 做的曲子）會自動取代程式合成的那一層，沒填就用合成的。
export const SLOTS = ['lobby', 'hush.calm', 'hush.chase', 'songsha.calm', 'songsha.hunt', 'songsha.ritual', 'tag.calm', 'tag.chase', 'metro.calm', 'metro.horde', 'mall.calm', 'mall.near', 'mole.calm', 'mole.dark', 'vigil.calm', 'vigil.rise', 'mine.calm', 'mine.chase', 'camp.calm', 'camp.chase', 'win', 'lose'];

export class Audio {
  constructor() { this.ctx = null; this.muted = false; this.vol = 0.9; this.tracks = {}; this.bed = null; this.tn = 0; this.ch = 0; this.cur = { slot: null, el: null, gain: null }; this.rand = Math.random; this.evT = 4; this.hbT = 0; this.hb = 0; this.t = 0; this.last = {}; }
  // 要在點擊或按鍵事件裡呼叫（瀏覽器規定）
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume?.(); return; }
    try {
      const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return; const ctx = (this.ctx = new C()), out = (this.out = ctx.createGain()), comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2; out.gain.value = this.muted ? 0 : this.vol; out.connect(comp).connect(ctx.destination);
      this.dry = ctx.createGain(); this.dry.connect(out); this.wet = ctx.createGain(); this.wet.gain.value = 0.5; const conv = ctx.createConvolver(); conv.buffer = this.impulse(3.2); this.wet.connect(conv).connect(out);
      this.white = this.noiseBuf(2, 0); this.brown = this.noiseBuf(3, 1); this.layers(); if (this.pendBed) this.amb(this.pendBed); if (this.pendSlot) this.music(this.pendSlot);
    } catch (e) { this.ctx = null; }
  }
  async load(base = 'music/') { try { const r = await fetch(base + 'tracks.json'); if (r.ok) { const j = await r.json(); for (const k of SLOTS) if (typeof j[k] === 'string' && j[k]) this.tracks[k] = /^https?:/.test(j[k]) ? j[k] : base + j[k]; } } catch (e) { /* 沒有清單就全部用合成的 */ } }
  mute(b) { this.muted = b ?? !this.muted; if (this.out) this.out.gain.setTargetAtTime(this.muted ? 0 : this.vol, this.ctx.currentTime, 0.05); if (this.cur.el) this.cur.el.muted = this.muted; return this.muted; }
  noiseBuf(secs, brown) { const ctx = this.ctx, b = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; } return b; }
  impulse(secs) { const ctx = this.ctx, n = ctx.sampleRate * secs, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.6 * (i < 600 ? i / 600 : 1); } return b; }
  // ───────── 合成的基本零件 ─────────
  bus(x = 0, rev = 0.25) { const ctx = this.ctx, g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) { p.pan.value = Math.max(-1, Math.min(1, x)); g.connect(p); p.connect(this.dry); if (rev > 0) { const w = ctx.createGain(); w.gain.value = rev; p.connect(w).connect(this.wet); } } else g.connect(this.dry); return g; }
  env(g, t, a, d, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(dst, t, f, dur, o = {}) { const ctx = this.ctx, os = ctx.createOscillator(), g = ctx.createGain(); os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t); if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + dur); if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib; lg.gain.value = f * (o.vd || 0.03); l.connect(lg).connect(os.frequency); l.start(t); l.stop(t + dur + 0.1); } this.env(g, t, o.a ?? 0.005, dur, o.v ?? 0.3); os.connect(g).connect(dst); os.start(t); os.stop(t + dur + (o.a ?? 0.005) + 0.05); return os; }
  nz(dst, t, dur, o = {}) { const ctx = this.ctx, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = o.brown ? this.brown : this.white; s.loop = true; f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 1000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur); f.Q.value = o.q ?? 1; this.env(g, t, o.a ?? 0.004, dur, o.v ?? 0.3); s.connect(f).connect(g).connect(dst); s.start(t, Math.random() * 1.5); s.stop(t + dur + (o.a ?? 0.004) + 0.05); }
  // ───────── 單發音效 ─────────
  // o：{ x 左右（-1～1）, v 音量倍率, p 音高倍率, d 延遲幾秒 }
  play(name, o = {}) {
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running') return; const now = ctx.currentTime; if (name in GAP && now - (this.last[name] || 0) < GAP[name]) return; this.last[name] = now;
    const fn = SFX[name]; if (!fn) return; const v = o.v ?? 1, p = o.p ?? 1, t = now + (o.d || 0) + 0.005, R = REV[name] ?? 0.3, b = this.bus(o.x || 0, R); b.gain.value = v; try { fn(this, b, t, p, o); } catch (e) { /* 合成失敗不能讓遊戲停下來 */ }
    setTimeout(() => { try { b.disconnect(); } catch (e) { /* 已經斷了 */ } }, ((o.d || 0) + 6) * 1000);
  }
  // ───────── 持續的層 ─────────
  layers() {
    const ctx = this.ctx, mk = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(this.dry); const w = ctx.createGain(); w.gain.value = 0.35; g.connect(w).connect(this.wet); return g; };
    const L = (this.L = { drone: mk(0), air: mk(0), hum: mk(0), tense: mk(0), chase: mk(0), rain: mk(0) }), osc = (dst, type, f, v, det = 0) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det; g.gain.value = v; o.connect(g).connect(dst); o.start(); return o; };
    // 低頻嗡鳴：幾個頻率很近的音互相拍動
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 170; dl.connect(L.drone); this.dFilt = dl; for (const [f, v, d] of [[38, 0.5, 0], [38, 0.42, 14], [57.2, 0.2, -9], [76.4, 0.1, 6]]) osc(dl, 'sawtooth', f, v, d); const lf = osc(ctx.createGain(), 'sine', 0.07, 1), lg = ctx.createGain(); lg.gain.value = 60; lf.connect(lg).connect(dl.frequency);
    const loop = (buf, type, f, q, dst) => { const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(); s.buffer = buf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl).connect(dst); s.start(); return fl; };
    this.airF = loop(this.brown, 'lowpass', 420, 0.4, L.air); this.rainF = loop(this.white, 'highpass', 2400, 0.3, L.rain);
    for (const [f, v] of [[100, 0.3], [200, 0.12], [300, 0.07], [50, 0.2]]) osc(L.hum, 'sine', f, v);
    // 緊張：擠在一起的高音，音量由 tension() 控制
    const tf = ctx.createBiquadFilter(); tf.type = 'bandpass'; tf.frequency.value = 1300; tf.Q.value = 0.6; const tg = ctx.createGain(); tg.gain.value = 1; tf.connect(tg).connect(L.tense); const trem = osc(ctx.createGain(), 'sine', 6.3, 1), trg = ctx.createGain(); trg.gain.value = 0.35; trem.connect(trg).connect(tg.gain); for (const [f, d] of [[466, 0], [494, 7], [932, -11], [988, 5], [1397, 9], [1480, -6]]) osc(tf, 'sawtooth', f, 0.12, d);
    this.chaseAt = 0;
  }
  // 換場地的環境音：hospital｜house｜school｜lobby｜null
  amb(kind) { this.pendBed = kind; this.bed = kind; if (!this.ctx) return; const t = this.ctx.currentTime, L = this.L, B = BEDS[kind] || BEDS.none, has = !!this.cur.el; L.drone.gain.setTargetAtTime(B.drone * (has ? 0.35 : 1), t, 1.5); L.air.gain.setTargetAtTime(B.air, t, 1.5); L.hum.gain.setTargetAtTime(B.hum, t, 1.5); L.rain.gain.setTargetAtTime(B.rain || 0, t, 1.5); this.evT = 3; }
  rain(v) { if (this.ctx) this.L.rain.gain.setTargetAtTime(v, this.ctx.currentTime, 1); }
  tension(v) { this.tn = Math.max(0, Math.min(1, v)); }
  chase(v) { this.ch = v ? 1 : 0; }
  heart(v) { this.hb = v; } // 0 = 不跳；0～1 = 越大越快
  // 換音樂插槽：有檔案就播檔案（淡入淡出），沒有就維持合成的環境音
  music(slot) {
    this.pendSlot = slot; if (!this.ctx || slot === this.cur.slot) return; const ctx = this.ctx, t = ctx.currentTime, old = this.cur; if (old.el) { old.gain.gain.setTargetAtTime(0, t, 0.6); const e = old.el; setTimeout(() => { e.pause(); e.src = ''; }, 2600); } this.cur = { slot, el: null, gain: null };
    const url = this.tracks[slot]; if (url) { try { const el = new window.Audio(url); el.loop = slot !== 'win' && slot !== 'lose'; el.crossOrigin = 'anonymous'; el.muted = this.muted; const src = ctx.createMediaElementSource(el), g = ctx.createGain(); g.gain.value = 0; src.connect(g).connect(this.out); g.gain.setTargetAtTime(0.55, t, 1.2); el.play().catch(() => {}); el.onerror = () => { if (this.cur.el === el) { this.cur.el = null; this.amb(this.bed); } }; this.cur.el = el; this.cur.gain = g; } catch (e) { /* 播不了就用合成的 */ } }
    this.amb(this.bed);
  }
  // 每一格呼叫：推動緊張層、心跳、追逐鼓點、遠處的怪聲
  update(dt) {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime, L = this.L; this.t += dt; const real = this.cur.el && (this.cur.slot || '').match(/chase|hunt|horde|near|dark|rise/);
    L.tense.gain.setTargetAtTime(this.tn * this.tn * (real ? 0.03 : 0.085), t, 0.25); this.dFilt.frequency.setTargetAtTime(150 + this.tn * 260, t, 0.5);
    if (this.hb > 0) { this.hbT -= dt; if (this.hbT <= 0) { const bpm = 56 + this.hb * 84; this.hbT = 60 / bpm; this.play('heart', { v: 0.5 + this.hb * 0.6 }); } }
    if (this.ch && !real) { if (t >= this.chaseAt) { const step = 0.19; this.chaseAt = Math.max(t, this.chaseAt) + step; const k = Math.round(this.chaseAt / step) % 8; this.play(k % 4 === 0 ? 'drumLo' : k % 2 ? 'drumTick' : 'drumMid', { v: 0.75 }); } }
    this.evT -= dt; if (this.evT <= 0) { const B = BEDS[this.bed]; if (B && B.ev.length) { const e = B.ev[(Math.random() * B.ev.length) | 0]; this.play(e, { x: Math.random() * 1.6 - 0.8, v: 0.2 + Math.random() * 0.25, p: 0.8 + Math.random() * 0.4 }); } this.evT = 5 + Math.random() * 11 - this.tn * 3; }
  }
}
// 同一種聲音最短要隔多久（避免一格播十次）
const GAP = { shot: 0.05, flesh: 0.05, zgroan: 0.25, scrape: 0.2, pickaxe: 0.1, step: 0.06, stepSoft: 0.06, stepRun: 0.06, heart: 0.3, door: 0.12, click: 0.05, breath: 0.4, drumLo: 0.05, drumMid: 0.05, drumTick: 0.05, static: 0.2, flick: 0.08, tick: 0.2 };
const REV = { shot: 0.6, zscream: 0.7, zgroan: 0.5, scrape: 0.6, bowl: 0.9, pickaxe: 0.8, blast: 0.9, scream: 0.8, whistle: 0.8, meow: 0.5, step: 0.2, stepSoft: 0.2, stepRun: 0.25, heart: 0, sting: 0.5, shriek: 0.7, bell: 0.8, drip: 0.9, clank: 0.9, creak: 0.7, knock: 0.7, farKnock: 0.9, piano: 0.8, chime: 0.9, whisper: 0.8, giggle: 0.8, thunder: 0.6, ui: 0.05, ok: 0.05, back: 0.05, join: 0.1, drumLo: 0.15, drumMid: 0.15, drumTick: 0.1, static: 0.1 };
const BEDS = {
  none: { drone: 0, air: 0, hum: 0, ev: [] }, lobby: { drone: 0.1, air: 0.06, hum: 0.012, ev: ['creak', 'farKnock', 'projector'] },
  hospital: { drone: 0.16, air: 0.07, hum: 0.03, ev: ['drip', 'clank', 'creak', 'farKnock', 'flick', 'drip', 'moan'] },
  house: { drone: 0.13, air: 0.12, hum: 0, ev: ['creak', 'chime', 'drip', 'wind', 'wind', 'farKnock', 'creak'] },
  school: { drone: 0.14, air: 0.09, hum: 0.014, ev: ['creak', 'piano', 'drip', 'farKnock', 'tick', 'wind', 'clank'] },
  metro: { drone: 0.17, air: 0.08, hum: 0.035, ev: ['clank', 'drip', 'flick', 'rumble', 'farKnock', 'zgroan', 'creak'] }, mall: { drone: 0.12, air: 0.05, hum: 0.03, ev: ['creak', 'scrape', 'tick', 'flick', 'farKnock', 'clank'] },
  outpost: { drone: 0.12, air: 0.2, hum: 0.02, ev: ['wind', 'wind', 'creak', 'clank', 'static', 'farKnock', 'wind'] }, parlor: { drone: 0.15, air: 0.06, hum: 0.02, ev: ['creak', 'tick', 'drip', 'farKnock', 'chime', 'wind', 'moan'] },
  mine: { drone: 0.2, air: 0.1, hum: 0, ev: ['drip', 'drip', 'rumble', 'creak', 'clank', 'drip', 'farKnock'] }, camp: { drone: 0.1, air: 0.16, hum: 0, rain: 0, ev: ['wind', 'creak', 'cricket', 'cricket', 'owl', 'wind', 'farKnock'] },
};
const R = () => Math.random();
// 每個音效：(A 音訊引擎, b 輸出, t 開始時間, p 音高倍率)
const SFX = {
  // 第二批六款
  shot: (A, b, t, p) => { A.nz(b, t, 0.09, { type: 'highpass', f: 900 * p, v: 0.95, q: 0.4 }); A.nz(b, t, 0.28, { type: 'lowpass', f: 1500 * p, to: 240, v: 0.6, brown: 1 }); A.tone(b, t, 170 * p, 0.14, { to: 48, v: 0.7 }); A.nz(b, t + 0.05, 0.55, { f: 520, q: 0.4, v: 0.12 }); },
  dry: (A, b, t) => { A.nz(b, t, 0.025, { type: 'highpass', f: 3200, v: 0.4, q: 3 }); A.tone(b, t, 1100, 0.03, { v: 0.12, type: 'square' }); },
  reload: (A, b, t, p) => { for (const [d, f] of [[0, 2100], [0.16, 1500], [0.42, 2700]]) { A.nz(b, t + d, 0.03, { type: 'highpass', f: f * p, v: 0.35, q: 3 }); A.tone(b, t + d, f * 0.3 * p, 0.04, { v: 0.1, type: 'square' }); } },
  flesh: (A, b, t, p) => { A.nz(b, t, 0.09, { type: 'lowpass', f: 700 * p, v: 0.7, brown: 1 }); A.nz(b, t + 0.01, 0.06, { f: 1800 * p, q: 2, v: 0.2 }); A.tone(b, t, 90 * p, 0.09, { to: 50, v: 0.35 }); },
  zgroan: (A, b, t, p) => { A.tone(b, t, 96 * p, 0.9, { type: 'sawtooth', to: 70 * p, vib: 23, vd: 0.12, v: 0.2, a: 0.12 }); A.nz(b, t, 0.9, { f: 560 * p, q: 3, v: 0.16, a: 0.15 }); A.nz(b, t + 0.1, 0.7, { f: 1250 * p, q: 5, v: 0.07, a: 0.2 }); },
  zscream: (A, b, t, p) => { for (const [f, v] of [[410, 0.2], [650, 0.16], [980, 0.12], [1490, 0.08]]) A.tone(b, t, f * p, 1.5, { type: 'sawtooth', to: f * p * 1.35, vib: 41, vd: 0.08, v, a: 0.05 }); A.nz(b, t, 1.5, { f: 2100, to: 3600, q: 1.5, v: 0.32, a: 0.05 }); },
  scrape: (A, b, t, p) => { A.nz(b, t, 0.5, { f: 2400 * p, to: 1500 * p, q: 7, v: 0.2, a: 0.03 }); A.nz(b, t, 0.5, { type: 'lowpass', f: 300, v: 0.18, a: 0.03, brown: 1 }); A.tone(b, t + 0.03, 1320 * p, 0.3, { to: 1180 * p, v: 0.03, type: 'triangle' }); },
  crack: (A, b, t, p) => { A.nz(b, t, 0.04, { type: 'highpass', f: 2500 * p, v: 0.6, q: 2 }); A.tone(b, t, 2200 * p, 0.08, { to: 900, v: 0.1, type: 'triangle' }); A.nz(b, t + 0.03, 0.2, { f: 900, q: 1, v: 0.12 }); },
  meow: (A, b, t, p) => { A.tone(b, t, 620 * p, 0.5, { type: 'sawtooth', to: 380 * p, vib: 7, vd: 0.04, v: 0.1, a: 0.08 }); A.tone(b, t, 1240 * p, 0.5, { type: 'triangle', to: 760 * p, v: 0.05, a: 0.08 }); A.nz(b, t, 0.5, { f: 1700, q: 4, v: 0.04, a: 0.1 }); },
  hiss: (A, b, t, p) => { A.nz(b, t, 0.7, { type: 'highpass', f: 3600 * p, v: 0.3, a: 0.04 }); A.nz(b, t, 0.7, { f: 1900 * p, q: 3, v: 0.16, a: 0.05 }); },
  bowl: (A, b, t, p) => { for (const [k, v, d] of [[1, 0.35, 4.5], [2.71, 0.14, 3.2], [5.2, 0.06, 1.8]]) A.tone(b, t, 196 * p * k, d, { v, a: 0.008, vib: 3, vd: 0.004 }); A.nz(b, t, 0.04, { f: 1500, v: 0.12, q: 1 }); },
  pickaxe: (A, b, t, p) => { A.nz(b, t, 0.05, { type: 'highpass', f: 2800 * p, v: 0.5, q: 2 }); A.tone(b, t, 1750 * p, 0.25, { to: 1500 * p, v: 0.09, type: 'triangle' }); A.nz(b, t, 0.12, { type: 'lowpass', f: 400, v: 0.4, brown: 1 }); A.nz(b, t + 0.08, 0.25, { f: 2400, q: 2, v: 0.07 }); },
  blast: (A, b, t) => { A.nz(b, t, 0.25, { type: 'lowpass', f: 3000, to: 200, v: 1.1 }); A.tone(b, t, 90, 1.2, { to: 26, v: 1.0 }); A.nz(b, t + 0.05, 2.6, { type: 'lowpass', f: 180, v: 0.7, a: 0.1, brown: 1 }); A.nz(b, t + 0.3, 1.6, { f: 900, q: 0.5, v: 0.14, a: 0.2 }); },
  engine: (A, b, t, p) => { for (let i = 0; i < 7; i++) A.tone(b, t + i * 0.13, 62 * p + i * 2, 0.11, { type: 'sawtooth', v: 0.22, to: 50 }); A.nz(b, t, 1.0, { type: 'lowpass', f: 300, v: 0.3, a: 0.1, brown: 1 }); },
  crank: (A, b, t, p) => { for (let i = 0; i < 3; i++) { A.nz(b, t + i * 0.12, 0.04, { f: 1300 * p, q: 5, v: 0.3 }); A.tone(b, t + i * 0.12, 240 * p, 0.05, { v: 0.1, type: 'square' }); } },
  whistle: (A, b, t, p) => { A.tone(b, t, 2350 * p, 1.5, { v: 0.11, a: 0.05, vib: 27, vd: 0.015, type: 'triangle' }); A.tone(b, t, 2390 * p, 1.5, { v: 0.07, a: 0.05, type: 'sine' }); A.nz(b, t, 1.5, { f: 4200, q: 2, v: 0.05, a: 0.05 }); },
  scream: (A, b, t, p) => { for (const [f, v] of [[520, 0.2], [1040, 0.14], [1570, 0.09]]) A.tone(b, t, f * p, 1.1, { type: 'sawtooth', to: f * p * 0.72, vib: 9, vd: 0.05, v, a: 0.04 }); A.nz(b, t, 1.1, { f: 1900, q: 2, v: 0.14, a: 0.04 }); },
  drag: (A, b, t) => A.nz(b, t, 0.9, { type: 'lowpass', f: 420, v: 0.34, a: 0.15, brown: 1 }),
  cricket: (A, b, t) => { for (let i = 0; i < 5; i++) A.tone(b, t + i * 0.09, 4300 + Math.random() * 200, 0.04, { v: 0.012, type: 'triangle' }); },
  owl: (A, b, t) => { A.tone(b, t, 380, 0.35, { v: 0.04, a: 0.08, to: 340 }); A.tone(b, t + 0.5, 360, 0.6, { v: 0.045, a: 0.1, to: 300 }); },
  splashBig: (A, b, t) => { A.nz(b, t, 0.5, { f: 1200, to: 500, q: 0.8, v: 0.5, a: 0.02 }); A.nz(b, t, 0.3, { type: 'lowpass', f: 300, v: 0.5, brown: 1 }); },
  step: (A, b, t, p) => { A.nz(b, t, 0.07, { type: 'lowpass', f: 520 * p, v: 0.16, brown: 1 }); A.tone(b, t, 90 * p, 0.06, { v: 0.1 }); },
  stepSoft: (A, b, t, p) => A.nz(b, t, 0.05, { type: 'lowpass', f: 300 * p, v: 0.05, brown: 1 }),
  stepRun: (A, b, t, p) => { A.nz(b, t, 0.08, { type: 'lowpass', f: 900 * p, v: 0.3, brown: 1 }); A.tone(b, t, 80 * p, 0.08, { v: 0.2 }); },
  crunch: (A, b, t) => { for (let i = 0; i < 5; i++) A.nz(b, t + i * 0.035 + R() * 0.02, 0.05, { type: 'highpass', f: 3200 + R() * 3000, v: 0.3, q: 2 }); },
  splash: (A, b, t) => A.nz(b, t, 0.3, { f: 1800, to: 500, v: 0.28, q: 0.7 }),
  rattle: (A, b, t) => { for (let i = 0; i < 7; i++) { A.tone(b, t + i * 0.05 + R() * 0.03, 900 + R() * 2400, 0.09, { type: 'square', v: 0.05 }); A.nz(b, t + i * 0.05, 0.04, { f: 4200, v: 0.12, q: 3 }); } },
  thud: (A, b, t, p) => { A.tone(b, t, 110 * p, 0.16, { to: 55, v: 0.4 }); A.nz(b, t, 0.08, { type: 'lowpass', f: 900, v: 0.25 }); A.tone(b, t, 740, 0.05, { type: 'square', v: 0.03 }); },
  door: (A, b, t, p) => { A.tone(b, t, 310 * p, 0.42, { type: 'sawtooth', to: 470 * p, vib: 23, vd: 0.06, v: 0.045, a: 0.05 }); A.nz(b, t, 0.4, { f: 1200, q: 6, v: 0.04, a: 0.05 }); },
  doorQuiet: (A, b, t, p) => A.tone(b, t, 290 * p, 0.3, { type: 'sawtooth', to: 350 * p, vib: 17, vd: 0.04, v: 0.014, a: 0.08 }),
  doorShut: (A, b, t) => { A.tone(b, t, 95, 0.12, { to: 50, v: 0.26 }); A.nz(b, t, 0.05, { type: 'lowpass', f: 1400, v: 0.12 }); },
  slam: (A, b, t) => { A.tone(b, t, 120, 0.3, { to: 40, v: 0.9 }); A.nz(b, t, 0.18, { type: 'lowpass', f: 2600, v: 0.7 }); A.nz(b, t + 0.02, 0.5, { f: 300, v: 0.25, q: 0.5 }); },
  glass: (A, b, t) => { A.nz(b, t, 0.1, { type: 'highpass', f: 2500, v: 0.7 }); for (let i = 0; i < 9; i++) A.tone(b, t + R() * 0.25, 2200 + R() * 5200, 0.18 + R() * 0.3, { v: 0.07 }); A.nz(b, t + 0.08, 0.5, { type: 'highpass', f: 6000, v: 0.14 }); },
  toss: (A, b, t) => A.nz(b, t, 0.22, { f: 700, to: 1700, v: 0.1, q: 1.2, a: 0.05 }),
  click: (A, b, t, p) => { for (let i = 0; i < 3; i++) { A.tone(b, t + i * 0.085, 1250 * p, 0.03, { type: 'square', v: 0.11, a: 0.001 }); A.nz(b, t + i * 0.085, 0.02, { f: 2600 * p, q: 9, v: 0.2, a: 0.001 }); } },
  clicks: (A, b, t, p) => { for (let i = 0; i < 9; i++) { const u = t + i * 0.05 - i * i * 0.0012; A.tone(b, u, (1200 + i * 60) * p, 0.025, { type: 'square', v: 0.12, a: 0.001 }); A.nz(b, u, 0.02, { f: 2800, q: 9, v: 0.2, a: 0.001 }); } },
  growl: (A, b, t) => { A.tone(b, t, 62, 1.1, { type: 'sawtooth', to: 44, vib: 31, vd: 0.2, v: 0.4, a: 0.1 }); A.nz(b, t, 1.1, { type: 'lowpass', f: 420, v: 0.28, a: 0.12, brown: 1 }); },
  shriek: (A, b, t, p) => { for (const [f, v] of [[620, 0.16], [933, 0.13], [1244, 0.1], [1870, 0.06]]) A.tone(b, t, f * p, 0.95, { type: 'sawtooth', to: f * p * 1.9, vib: 37, vd: 0.05, v, a: 0.03 }); A.nz(b, t, 0.95, { f: 2600, to: 5200, q: 1.2, v: 0.3, a: 0.03 }); },
  sting: (A, b, t) => { for (const f of [116, 123, 174, 185, 233, 370, 392, 740]) A.tone(b, t, f, 1.5, { type: 'sawtooth', v: 0.09, a: 0.006 }); A.tone(b, t, 70, 1.4, { to: 28, v: 0.8, a: 0.004 }); A.nz(b, t, 0.3, { type: 'lowpass', f: 4000, v: 0.6, a: 0.003 }); },
  stingSoft: (A, b, t) => { for (const f of [220, 233, 311, 466]) A.tone(b, t, f, 1.9, { type: 'triangle', v: 0.09, a: 0.5 }); },
  heart: (A, b, t) => { A.tone(b, t, 58, 0.11, { to: 40, v: 0.5, a: 0.008 }); A.tone(b, t + 0.14, 50, 0.13, { to: 36, v: 0.36, a: 0.008 }); },
  breath: (A, b, t) => { A.nz(b, t, 0.35, { f: 900, to: 1500, q: 0.8, v: 0.05, a: 0.15 }); A.nz(b, t + 0.5, 0.4, { f: 1300, to: 700, q: 0.8, v: 0.04, a: 0.12 }); },
  gasp: (A, b, t) => { A.nz(b, t, 0.5, { f: 1500, to: 2600, q: 1.5, v: 0.3, a: 0.06 }); A.tone(b, t, 310, 0.3, { type: 'triangle', to: 520, v: 0.06, a: 0.05 }); },
  pant: (A, b, t) => { A.nz(b, t, 0.2, { f: 1300, to: 2000, q: 1, v: 0.13, a: 0.06 }); A.nz(b, t + 0.3, 0.24, { f: 1700, to: 900, q: 1, v: 0.1, a: 0.06 }); },
  pick: (A, b, t) => { A.tone(b, t, 880, 0.12, { type: 'triangle', v: 0.14 }); A.tone(b, t + 0.07, 1318, 0.22, { type: 'triangle', v: 0.12 }); },
  search: (A, b, t) => { for (let i = 0; i < 4; i++) A.nz(b, t + i * 0.1, 0.09, { f: 2200 + R() * 1500, q: 1.2, v: 0.07 }); },
  empty: (A, b, t) => A.tone(b, t, 196, 0.2, { type: 'triangle', to: 147, v: 0.08 }),
  fuse: (A, b, t) => { A.tone(b, t, 1600, 0.03, { type: 'square', v: 0.12 }); A.tone(b, t + 0.05, 140, 0.1, { v: 0.3 }); },
  power: (A, b, t) => { A.tone(b, t, 60, 0.3, { to: 38, v: 0.8 }); A.nz(b, t, 0.12, { type: 'lowpass', f: 3000, v: 0.5 }); A.tone(b, t + 0.2, 50, 2.6, { type: 'sawtooth', to: 100, v: 0.14, a: 0.6 }); for (let i = 0; i < 6; i++) A.nz(b, t + 0.3 + i * 0.13 + R() * 0.08, 0.04, { type: 'highpass', f: 5200, v: 0.25 }); },
  flick: (A, b, t) => { for (let i = 0; i < 3; i++) A.nz(b, t + i * 0.07 + R() * 0.04, 0.03, { type: 'highpass', f: 6200, v: 0.08 }); A.tone(b, t, 100, 0.26, { type: 'sawtooth', v: 0.02 }); },
  blackout: (A, b, t) => { A.tone(b, t, 220, 0.9, { type: 'sawtooth', to: 30, v: 0.3, a: 0.01 }); A.nz(b, t, 0.06, { type: 'highpass', f: 4200, v: 0.4 }); },
  ding: (A, b, t) => { for (const [f, v] of [[1320, 0.2], [2640, 0.08], [3960, 0.03]]) A.tone(b, t, f, 1.5, { v }); for (const [f, v] of [[1056, 0.16], [2112, 0.06]]) A.tone(b, t + 0.45, f, 1.8, { v }); },
  rumble: (A, b, t) => A.nz(b, t, 2.4, { type: 'lowpass', f: 130, v: 0.5, a: 0.8, brown: 1 }),
  tape: (A, b, t) => { A.tone(b, t, 900, 0.03, { type: 'square', v: 0.1 }); A.nz(b, t + 0.04, 1.2, { type: 'highpass', f: 5200, v: 0.04, a: 0.1 }); A.tone(b, t + 0.04, 420, 0.4, { type: 'triangle', to: 440, v: 0.03, a: 0.1 }); },
  bell: (A, b, t, p) => { for (const [k, v, d] of [[1, 0.4, 3.2], [2.02, 0.22, 2.4], [2.76, 0.16, 1.9], [4.07, 0.1, 1.4], [5.43, 0.07, 1], [0.5, 0.25, 3.4]]) A.tone(b, t, 262 * p * k, d, { v, a: 0.004 }); A.nz(b, t, 0.05, { f: 2600, v: 0.2, q: 1 }); },
  alarm: (A, b, t) => { for (let i = 0; i < 4; i++) { A.tone(b, t + i * 0.26, 980, 0.12, { type: 'square', v: 0.14 }); A.tone(b, t + i * 0.26 + 0.13, 740, 0.12, { type: 'square', v: 0.14 }); } },
  ring: (A, b, t) => { for (let i = 0; i < 2; i++) for (let k = 0; k < 12; k++) A.tone(b, t + i * 0.9 + k * 0.045, k % 2 ? 1480 : 1245, 0.04, { type: 'square', v: 0.09 }); },
  note: (A, b, t, p) => { A.tone(b, t, 523 * p, 0.9, { type: 'sine', v: 0.2, a: 0.002 }); A.tone(b, t, 1046 * p, 0.5, { type: 'triangle', v: 0.06, a: 0.002 }); A.tone(b, t, 2093 * p, 0.2, { v: 0.03, a: 0.002 }); },
  wind1: (A, b, t) => { for (let i = 0; i < 3; i++) A.nz(b, t + i * 0.11, 0.05, { f: 3000, q: 4, v: 0.1 }); },
  piano: (A, b, t, p) => { const f = [220, 233, 261.6, 311, 329.6][(R() * 5) | 0] * p; for (const [k, v] of [[1, 0.2], [2.01, 0.08], [3.02, 0.04]]) A.tone(b, t, f * k, 2.4, { type: 'triangle', v, a: 0.004 }); },
  chime: (A, b, t) => { for (let i = 0; i < 3; i++) A.tone(b, t + i * (0.2 + R() * 0.3), [1318, 1568, 1760, 2093, 2349][(R() * 5) | 0], 2.2, { v: 0.05, a: 0.003 }); },
  drip: (A, b, t) => { A.tone(b, t, 1500 + R() * 600, 0.06, { to: 700, v: 0.14, a: 0.002 }); A.tone(b, t + 0.03, 2400, 0.04, { v: 0.05 }); },
  clank: (A, b, t) => { for (const f of [431, 1127, 1764, 2630]) A.tone(b, t, f * (0.9 + R() * 0.2), 1.1, { v: 0.06, a: 0.002 }); A.nz(b, t, 0.03, { f: 3000, v: 0.12 }); },
  creak: (A, b, t, p) => A.tone(b, t, 170 * p, 1.1, { type: 'sawtooth', to: 240 * p, vib: 11, vd: 0.09, v: 0.03, a: 0.3 }),
  knock: (A, b, t) => { for (let i = 0; i < 3; i++) { A.tone(b, t + i * 0.22, 130, 0.1, { to: 70, v: 0.5 }); A.nz(b, t + i * 0.22, 0.04, { type: 'lowpass', f: 1200, v: 0.25 }); } },
  farKnock: (A, b, t) => { for (let i = 0; i < 2 + ((R() * 3) | 0); i++) A.tone(b, t + i * 0.3, 95, 0.12, { to: 60, v: 0.2 }); },
  moan: (A, b, t) => A.tone(b, t, 130, 2.4, { type: 'triangle', to: 104, vib: 4.5, vd: 0.03, v: 0.035, a: 0.9 }),
  wind: (A, b, t) => A.nz(b, t, 4.5, { f: 380, to: 620, q: 2.5, v: 0.12, a: 2 }),
  projector: (A, b, t) => { for (let i = 0; i < 16; i++) A.nz(b, t + i * 0.06, 0.02, { f: 1800, q: 3, v: 0.03 }); },
  tick: (A, b, t) => { A.tone(b, t, 2100, 0.015, { type: 'square', v: 0.03 }); A.tone(b, t + 1, 1700, 0.015, { type: 'square', v: 0.03 }); },
  static: (A, b, t) => { A.nz(b, t, 0.8, { type: 'highpass', f: 1800, v: 0.1, a: 0.02 }); A.tone(b, t, 60, 0.8, { type: 'square', v: 0.012, a: 0.02 }); },
  whisper: (A, b, t, p) => { for (let i = 0; i < 5; i++) A.nz(b, t + i * 0.19 + R() * 0.05, 0.13, { f: (900 + R() * 1700) * p, q: 3.5, v: 0.11, a: 0.04 }); },
  giggle: (A, b, t) => { for (let i = 0; i < 6; i++) A.tone(b, t + i * 0.1, 880 + i * 70 + R() * 60, 0.07, { type: 'triangle', vib: 30, vd: 0.05, v: 0.08 }); },
  thunder: (A, b, t) => { A.nz(b, t, 0.12, { type: 'highpass', f: 1400, v: 0.6 }); A.nz(b, t + 0.05, 3.6, { type: 'lowpass', f: 190, v: 0.9, a: 0.1, brown: 1 }); },
  blocks: (A, b, t) => { for (const d of [0, 0.07 + R() * 0.07, 0.25, 0.3]) { A.tone(b, t + d, 760 + R() * 240, 0.05, { type: 'triangle', v: 0.2, a: 0.001 }); A.nz(b, t + d, 0.02, { f: 2600, q: 4, v: 0.18, a: 0.001 }); } },
  fire: (A, b, t) => A.nz(b, t, 0.9, { f: 500, to: 1800, q: 0.6, v: 0.22, a: 0.2 }),
  burn: (A, b, t) => { A.nz(b, t, 0.7, { type: 'highpass', f: 2200, v: 0.2, a: 0.05 }); A.tone(b, t, 200, 0.5, { type: 'sawtooth', to: 80, v: 0.07 }); },
  freeze: (A, b, t) => { for (let i = 0; i < 8; i++) A.tone(b, t + i * 0.03, 2600 - i * 180 + R() * 200, 0.2, { v: 0.07, a: 0.002 }); A.nz(b, t, 0.4, { type: 'highpass', f: 5000, v: 0.15 }); },
  thaw: (A, b, t) => { for (let i = 0; i < 5; i++) A.tone(b, t + i * 0.05, 660 + i * 165, 0.22, { type: 'triangle', v: 0.1 }); },
  lunge: (A, b, t) => { A.nz(b, t, 0.3, { f: 500, to: 3200, q: 1, v: 0.4, a: 0.02 }); A.tone(b, t, 180, 0.3, { type: 'sawtooth', to: 520, v: 0.16 }); },
  win: (A, b, t) => { for (const [i, f] of [[0, 220], [0, 277], [0, 330], [0.5, 440], [1.0, 554]]) A.tone(b, t + i, f, 3.2, { type: 'triangle', v: 0.1, a: 0.3 }); },
  lose: (A, b, t) => { for (const f of [110, 116.5, 164.8]) A.tone(b, t, f, 3.4, { type: 'sawtooth', to: f * 0.5, v: 0.14, a: 0.05 }); A.tone(b, t, 55, 3, { to: 27, v: 0.6 }); },
  drumLo: (A, b, t) => { A.tone(b, t, 86, 0.16, { to: 42, v: 0.6, a: 0.003 }); A.nz(b, t, 0.04, { type: 'lowpass', f: 700, v: 0.25 }); },
  drumMid: (A, b, t) => A.tone(b, t, 130, 0.1, { to: 70, v: 0.3, a: 0.003 }),
  drumTick: (A, b, t) => A.nz(b, t, 0.025, { type: 'highpass', f: 5200, v: 0.1 }),
  ui: (A, b, t, p) => A.tone(b, t, 520 * p, 0.05, { type: 'triangle', v: 0.1 }),
  ok: (A, b, t) => { A.tone(b, t, 330, 0.1, { type: 'triangle', v: 0.14 }); A.tone(b, t + 0.07, 196, 0.3, { type: 'triangle', v: 0.12 }); },
  back: (A, b, t) => A.tone(b, t, 196, 0.14, { type: 'triangle', to: 147, v: 0.1 }),
  join: (A, b, t) => { A.tone(b, t, 392, 0.1, { type: 'triangle', v: 0.1 }); A.tone(b, t + 0.09, 466, 0.2, { type: 'triangle', v: 0.1 }); },
  card: (A, b, t) => { A.tone(b, t, 49, 2.6, { type: 'sawtooth', v: 0.22, a: 0.4 }); A.tone(b, t, 51.5, 2.6, { type: 'sawtooth', v: 0.2, a: 0.4 }); A.nz(b, t, 0.5, { type: 'lowpass', f: 200, v: 0.5, a: 0.01, brown: 1 }); },
};
