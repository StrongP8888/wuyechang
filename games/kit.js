// 第二批六款共用的規則小工具。只算規則，不碰畫面（Node 測試也能跑）。
import { wrapAng, clamp } from '../core/util.js';

// 字幕、跳出來的一行字、只給某一支手機的提示
export function talk(sim) { return { say: (text, who = '', secs) => sim.ev('sub', { text, who, secs }), toast: (text, tone = '') => sim.ev('toast', { text, tone }), fxTo: (p, kind, text) => sim.ev('padfx', { p: p.i, kind, text }) }; }
// 這個位置有沒有被「開著的燈」照到。規則只看燈有沒有開，不看畫面上閃不閃
export function lampLit(w, x, z, k = 0.55) { for (const l of w.lamps) if (l.on && l.power > 0 && Math.hypot(l.x - x, l.z - z) < l.range * k && w.los(l.x, l.z, x, z)) return l; return null; }
// 門：有人靠近就開，走路開門有聲音（躡腳和怪物沒有）
export function doors(sim, dt, movers, loud = 3.5) {
  sim.w.stepDoors(dt, movers, (k, d, by) => { if (k === 'doorOpen') { const quiet = !!by.mob || by.npc || by.mode === 'sneak'; sim.ev(by.mob ? 'doorMon' : 'door', { x: d.x, z: d.z, quiet }); if (!quiet && loud > 0) sim.noise(d.x, d.z, by.mode === 'run' ? loud * 1.5 : loud, 'door', by); } else sim.ev('doorShut', { x: d.x, z: d.z }); });
}
// m 看不看得到 p：在視角裡、夠近、中間沒東西擋
export function sees(w, m, p, range, half = 3.2) { const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz); return d < range && (half >= 3.14 || d < 0.9 || Math.abs(wrapAng(Math.atan2(dx, dz) - m.face)) < half) && w.los(m.x, m.z, p.x, p.z); }
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const mmss = t => { t = Math.max(0, Math.ceil(t)); return `${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`; };
export function nearest(list, o, ok) { let b = null, bd = 1e9; for (const q of list) { if (ok && !ok(q)) continue; const d = Math.hypot(q.x - o.x, q.z - o.z); if (d < bd) { bd = d; b = q; } } return b; }
// 電腦玩家：走到一個物件旁邊去用它（kind 是互動的種類）
export function useThing(w, p, th, kind, mode = 'walk') { const [ax, az] = w.approach(th, p.x, p.z); return { x: ax, z: az, at: [th.x, th.z], mode, use: true, want: t => t.k === kind, stop: 0.3 }; }
// 逃：挑一個離威脅遠、自己又不用繞太遠的點
export function fleeSpot(spots, p, from) { let b = null, bs = -1e9; for (const s of spots) { const sc = Math.hypot(s.x - from.x, s.z - from.z) - Math.hypot(s.x - p.x, s.z - p.z) * 0.6; if (sc > bs) { bs = sc; b = s; } } return b; }
// 最近的、還有位子的躲藏點（離威脅比離自己遠的才算）
export function hideSpot(w, p, from, max = 9) { let b = null, bd = max; for (const th of w.things) { if (!th.hide || th.in.length >= th.hide) continue; const d = Math.hypot(th.ux - p.x, th.uz - p.z); if (d < bd && (!from || Math.hypot(th.x - from.x, th.z - from.z) > d)) { bd = d; b = th; } } return b; }
// 血量：受傷、倒地。o：{ max }
export function hurt(sim, p, n = 1, why = '') { if (p.state !== 'ok' && p.state !== 'hide') return false; if (p.safe > 0) return false; p.hp = Math.max(0, (p.hp ?? 3) - n); p.safe = 0.9; p.stat.hits = (p.stat.hits || 0) + 1; sim.ev('hurt', { p: p.i, x: p.x, z: p.z, hp: p.hp }); if (p.hp <= 0) sim.down(p, why); return true; }
// 跨章節累計的分數表（輪流當壞人、各自逃生的那幾款用）。pts(p) 這一章幾分、cell(p) 結果那一格的字
export function bankRows(env, ps, pts, cell) {
  const bank = env.bank || {}, rows = ps.map(p => { const v = pts(p), key = p.pid || p.name; bank[key] = (bank[key] || 0) + v; return { name: p.name, col: p.col, cells: [cell(p), v, bank[key]], tot: bank[key] }; }), top = Math.max(...rows.map(r => r.tot)); for (const r of rows) r.best = r.tot === top; return rows;
}
// 小地圖的底圖（手機上的私人地圖用）
export function radarRows(w) { return Array.from({ length: w.H }, (_, cz) => Array.from({ length: w.W }, (_, cx) => (w.tile(cx, cz) === 2 ? '1' : w.tile(cx, cz) === 0 ? '2' : w.bk[w.i(cx, cz)] === 2 ? '3' : '0')).join('')); }
// 把人或怪物推開一段距離：一小步一小步推，才不會穿到牆的另一邊
export function push(w, o, a, d, r = 0.3) { const n = Math.ceil(d / 0.15); for (let i = 0; i < n; i++) [o.x, o.z] = w.slide(o.x + (Math.sin(a) * d) / n, o.z + (Math.cos(a) * d) / n, r); }
export const r2 = v => +v.toFixed(2);
export { clamp };
