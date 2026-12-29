// 建立介面元素的小工具：大螢幕和手機共用。
// h('div.a.b', 子元素…)：字串會變成文字節點（不會被當成 HTML），null／false 會略過。
export const h = (sel, ...kids) => {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
};
export const on = (e, fn) => { e.addEventListener('click', fn); return e; };
export const svg = (s, cls = '') => { const e = h('i.ic' + (cls ? '.' + cls : '')); e.innerHTML = s; return e; }; // 只餵自己寫的圖示字串
export const store = (ns => ({
  get(k, d = '') { try { return localStorage.getItem(ns + k) ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(ns + k, v); } catch (e) { /* 無痕模式存不了也沒關係 */ } },
}))('wyc.');
