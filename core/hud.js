// 大螢幕的介面：大廳（選片）、遊戲中（目標、玩家卡、名牌、字幕）、章節字卡、驚嚇畫面、結算。只管畫，不決定任何事。
/* global qrcode */
import { h, on, svg } from './dom.js';
import { FACES, preloadFaces } from './faces.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));


export class Hud {
  constructor(root, cb = {}) {
    this.root = root; this.cb = cb; this.k = {}; this.tagEls = new Map();
    this.lobbyEl = h('section.lobby'); this.gameEl = h('section.game'); this.tagsEl = h('div.tags'); this.cardEl = h('section.title'); this.resEl = h('section.result'); this.scareEl = h('div.scare'); this.toastEl = h('div.toast'); this.subEl = h('div.sub'); this.sysEl = h('div.sys'); this.barEl = h('div.bar');
    this.objEl = h('div.obj'); this.topEl = h('div.top'); this.cardsEl = h('div.cards'); this.roomEl = h('div.room'); this.gameEl.append(this.objEl, this.topEl, this.roomEl, this.cardsEl);
    root.append(this.tagsEl, this.gameEl, this.subEl, this.toastEl, this.lobbyEl, this.resEl, this.cardEl, this.scareEl, this.sysEl, this.barEl); this.mode('load');
    const B = (t, fn, tip) => { const b = on(h('button', t), fn); b.type = 'button'; b.title = tip; return b; }; this.barEl.append(B('全螢幕', () => cb.full?.(), 'F'), (this.muteB = B('靜音', () => cb.mute?.(), 'M')), (this.briB = B('亮度', () => cb.bright?.(), 'B')), B('加電腦', () => cb.bot?.(), 'D'), B('回大廳', () => cb.back?.(), 'Esc'));
    let tm = 0; addEventListener('pointermove', () => { this.barEl.classList.add('on'); clearTimeout(tm); tm = setTimeout(() => this.barEl.classList.remove('on'), 2500); });
  }
  mode(m) { this.root.dataset.mode = m; }
  sys(t) { if (this.k.sys !== t) { this.k.sys = t; this.sysEl.textContent = t || ''; this.sysEl.hidden = !t; } }
  muted(b) { this.muteB.textContent = b ? '開聲音' : '靜音'; }
  bright(i) { this.briB.textContent = '亮度 ' + ['暗', '標準', '亮', '最亮'][i]; }
  // ───────── 大廳 ─────────
  // S：{ code, url, films, sel, ps: [{ name, col, on, bot, cap }], cap, note, warn, net }
  lobby(S) {
    const key = JSON.stringify([S.code, S.url, S.sel, S.ps.map(p => [p.name, p.col, p.on, p.bot, p.cap]), S.note, S.net, S.films.length, S.room, S.sound]); if (key === this.k.lobby) return; this.k.lobby = key;
    const f = S.films[S.sel], seats = []; for (let i = 0; i < S.max; i++) { const p = S.ps[i]; seats.push(p ? h('li' + (p.on || p.bot ? '' : '.off'), h('i.dot'), h('b', p.name), h('small', p.bot ? '電腦' : p.cap ? '隊長' : p.on ? '' : '斷線')) : h('li.empty', h('i.dot'), h('span', '空位'))); if (p) seats[i].style.setProperty('--pc', p.hex); }
    const qr = h('div.qr'); if (S.url && typeof qrcode === 'function') { try { const q = qrcode(0, 'M'); q.addData(S.url); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { qr.textContent = 'QR'; } }
    const posters = S.films.map((m, i) => { const p = on(h('button.poster' + (i === S.sel ? '.on' : ''), h('div.art'), h('div.pt', h('small', m.en), h('b', m.name), h('span', m.tag)), h('div.pm', h('span', `${m.min}–${m.max} 人`), h('span', m.kind))), () => this.cb.pick?.(i)); p.type = 'button'; p.style.setProperty('--hue', m.hue); p.firstChild.innerHTML = m.art; return p; });
    const how = h('div.how', h('h3', f.name, h('small', f.en)), h('p.pitch', f.pitch), h('ol', f.how.map(t => h('li', t))), h('div.chap', f.chapters.map((c, i) => h('span', h('i', ['一', '二', '三'][i]), c.name))));
    this.lobbyEl.replaceChildren(
      h('header', h('div.logo', h('small', 'MIDNIGHT SHOW'), h('h1', '午夜場'), h('p', `手機當搖桿的多人連線恐怖遊戲．${['', '一', '兩', '三', '四', '五', '六', '七', '八', '九', '十'][S.films.length] || S.films.length}片連映`)), h('div.joinbox', qr, h('div.jt', h('span', '手機掃這裡加入，或開同一個網址輸入房號'), h('div.code', [...(S.code || '····')].map(c => h('b', c))), S.net ? h('small', S.net) : S.room ? h('div.rm', h('span', '手機要先登入有權限的 Claude 帳號'), document.createElement('claude-share')) : h('small', S.urlShow || '')))), // 作品頁的房間只收登入的人；旁邊放平台自己的分享鈕（沒開放時它會自己藏起來）
      h('div.mid', h('div.posters' + (S.films.length > 3 ? '.many' : ''), posters), how),
      h('footer', h('ul.seats', seats), h('div.go', h('b', S.note), h('small', S.sound ? S.warn || '' : '點一下這個畫面，才會有聲音'))));
  }
  // ───────── 遊戲中 ─────────
  // o：{ film, chapter, obj: [{ t, done, now }], top: [{ k, v, tone }], code }
  game(o) {
    const key = JSON.stringify(o); if (key === this.k.game) return; this.k.game = key;
    this.objEl.replaceChildren(h('div.film', h('b', o.film), h('span', o.chapter)), h('ul', (o.obj || []).map(x => h('li' + (x.done ? '.done' : x.now ? '.now' : ''), h('i'), h('span', x.t)))));
    this.topEl.replaceChildren(...(o.top || []).map(x => h('div.stat' + (x.tone ? '.' + x.tone : ''), h('small', x.k), h('b', String(x.v)))));
    this.roomEl.replaceChildren(h('small', '手機加入'), h('b', o.code || ''));
  }
  // ps：[{ name, hex, st 狀態字, bars: [{ k, v 0～1, tone }], dim }]
  cards(ps) {
    const key = JSON.stringify(ps.map(p => [p.name, p.hex, p.st, p.dim, p.bars.map(b => [b.k, Math.round(b.v * 20), b.tone])])); if (key === this.k.cards) return; this.k.cards = key;
    this.cardsEl.replaceChildren(...ps.map(p => { const e = h('div.pc' + (p.dim ? '.dim' : ''), h('i.dot'), h('div', h('b', p.name), h('small', p.st || '')), h('div.bars', p.bars.map(b => { const x = h('i.bar' + (b.tone ? '.' + b.tone : ''), h('i')); x.firstChild.style.width = Math.round(b.v * 100) + '%'; x.title = b.k; return x; }))); e.style.setProperty('--pc', p.hex); return e; }));
  }
  // 名牌與頭上的小圖示。tags：[{ id, x, y, name, col, st, prog, breath, hold, a, mark, flames, cls }]
  tags(list) {
    const seen = new Set();
    for (const t of list) {
      let e = this.tagEls.get(t.id); if (!e) { e = { el: h('div.tag'), nm: h('b'), ring: h('i.ring'), br: h('i.br', h('i')), mk: h('i.mk'), fl: h('i.fl') }; e.el.append(e.fl, e.mk, e.ring, e.nm, e.br); this.tagsEl.append(e.el); this.tagEls.set(t.id, e); }
      seen.add(t.id); e.el.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px) translate(-50%, -100%)`; e.el.style.opacity = t.a ?? 1; const k = [t.name, t.col, t.st, t.mark, t.flames, t.cls, t.hold].join('|');
      if (e.k !== k) { e.k = k; e.nm.textContent = t.name || ''; e.el.style.setProperty('--pc', t.col || '#fff'); e.el.className = 'tag ' + (t.st || '') + (t.cls ? ' ' + t.cls : '') + (t.hold ? ' hold' : ''); e.mk.textContent = t.mark || (t.st === 'down' ? '倒地' : t.st === 'hide' ? '躲' : t.st === 'frozen' ? '定身' : ''); e.fl.replaceChildren(...Array.from({ length: Math.max(0, t.flames) }, () => h('i'))); e.fl.hidden = !(t.flames >= 0); }
      const pr = t.prog >= 0 ? Math.round(t.prog * 100) : -1; if (e.pr !== pr) { e.pr = pr; e.ring.hidden = pr < 0; e.ring.style.setProperty('--v', pr + '%'); } const br = t.breath >= 0 ? Math.round(t.breath * 100) : -1; if (e.bv !== br) { e.bv = br; e.br.hidden = br < 0; e.br.firstChild.style.width = br + '%'; e.br.classList.toggle('low', br < 30); }
    }
    for (const [id, e] of this.tagEls) if (!seen.has(id)) { e.el.remove(); this.tagEls.delete(id); }
  }
  toast(text, tone = '') { const e = this.toastEl; e.textContent = text; e.className = 'toast on ' + tone; e.getAnimations().forEach(a => a.cancel()); e.animate([{ opacity: 0, transform: 'translate(-50%, 12px)' }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.12 }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%, -8px)' }], { duration: 3200, easing: 'ease-out', fill: 'forwards' }); }
  // 字幕：一個字一個字打出來
  sub(text, secs = 4.5, who = '') { clearInterval(this.subTm); clearTimeout(this.subOff); const e = this.subEl, w = h('small', who), s = h('span'); e.replaceChildren(who ? w : '', s); e.classList.add('on'); const cs = [...text]; let i = 0; this.subTm = setInterval(() => { s.textContent = cs.slice(0, ++i).join(''); if (i >= cs.length) clearInterval(this.subTm); }, 38); this.subOff = setTimeout(() => e.classList.remove('on'), secs * 1000 + cs.length * 38); }
  // 章節字卡。o：{ over 上面的小字, title, sub, lines: [說明], tone }
  title(o) { if (!o) { this.cardEl.classList.remove('on'); return; } this.cardEl.className = 'title on ' + (o.tone || ''); this.cardEl.replaceChildren(h('div.inner', h('small', o.over || ''), h('h2', o.title), h('p', o.sub || ''), h('ul', (o.lines || []).map(l => h('li', l))), o.foot ? h('div.foot', o.foot) : '')); }
  // 驚嚇畫面。kind：face｜mask｜g-水鬼之類（那隻怪物的臉整張衝過來，見 faces.js）、red｜flash｜dark（只閃一下顏色）。臉 9 秒內不重複出現，太常出現就不嚇人了
  preload() { this.faces ||= preloadFaces(); }
  scare(kind = 'face') {
    const e = this.scareEl, now = performance.now(); let face = FACES[kind]; if (face && now - (this.faceT || -1e9) < 9000) { face = null; kind = 'red'; } if (face) this.faceT = now;
    e.className = 'scare on ' + (face ? 'face' : kind); if (face) e.innerHTML = face; else e.textContent = ''; e.getAnimations().forEach(a => a.cancel());
    e.animate(face ? [{ opacity: 0, transform: 'scale(.55) rotate(-2deg)' }, { opacity: 1, transform: 'scale(1.15) rotate(1deg)', offset: 0.1 }, { opacity: 1, transform: 'scale(1.3) rotate(-1deg) translateX(-1%)', offset: 0.3 }, { opacity: 0.95, transform: 'scale(1.5) rotate(1.5deg) translateX(1%)', offset: 0.62 }, { opacity: 0, transform: 'scale(2.1)' }] : [{ opacity: 0.9 }, { opacity: 0 }], { duration: face ? 720 : 380, easing: 'ease-out', fill: 'forwards' });
  }
  // 結算。o：{ win, title, sub, rows: [{ name, hex, cells: [字] }], head: [欄名], foot }
  result(o) {
    if (!o) { this.resEl.classList.remove('on'); return; } this.resEl.className = 'result on ' + (o.win ? 'win' : 'lose');
    const tb = h('table', h('thead', h('tr', h('th', ''), (o.head || []).map(x => h('th', x)))), h('tbody', (o.rows || []).map(r => { const tr = h('tr' + (r.best ? '.best' : ''), h('td', h('i.dot'), r.name), r.cells.map(c => h('td', String(c)))); tr.style.setProperty('--pc', r.hex); return tr; })));
    this.resEl.replaceChildren(h('div.inner', h('small', o.over || ''), h('h2', o.title), h('p', o.sub || ''), tb, h('div.foot', o.foot || '')));
  }
}
export { esc };
