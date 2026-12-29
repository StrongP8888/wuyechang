// 《守靈》的地圖：鄉下的小殯儀館，晚上。正中間是靈堂（棺木、腳尾燈、供桌），兩側各一條走道：西邊是冰存室和化妝室，東邊是辦公室和配電室；南邊一條長廊，再過去是家屬休息室、放金爐的中庭、廁所。對外有三扇門：中庭的大門、長廊兩頭的側門和後門。
import { World } from '../core/world.js';

export function parlor() {
  const w = new World(36, 20, { name: '懷恩堂' }), Z = (id, o) => w.zone(id, o), T = (k, x, z, o) => w.thing(k, x, z, o);
  Z('hall', { name: '靈堂', floor: 'marbled', wall: 'parlor', litter: 0.04 }); Z('cor', { name: '走道', floor: 'terrazzo', wall: 'parlor', litter: 0.06, door: '#4a3a30' }); Z('cold', { name: '冰存室', floor: 'tilew', wall: 'hospt', litter: 0.03 }); Z('prep', { name: '化妝室', floor: 'tile', wall: 'hospw', litter: 0.05 });
  Z('office', { name: '辦公室', floor: 'wood', wall: 'office', litter: 0.1 }); Z('power', { name: '配電室', floor: 'concrete', wall: 'bare', litter: 0.16 }); Z('lounge', { name: '家屬休息室', floor: 'woodl', wall: 'parlor', litter: 0.1 }); Z('yard', { name: '中庭', floor: 'concrete', wall: 'parlor', litter: 0.2, litterKind: 'leaf', sky: true }); Z('wc', { name: '廁所', floor: 'tilew', wall: 'hospt', litter: 0.03 });

  w.room('hall', 12, 1, 13, 9, 'hall', '靈堂'); w.rect(9, 1, 2, 10, 'cor').rect(26, 1, 2, 10, 'cor').rect(1, 11, 34, 2, 'cor'); w.door(11, 5); w.door(25, 5); w.door(18, 10);
  w.room('cold', 1, 1, 7, 5, 'cold', '冰存室'); w.door(8, 3); w.room('prep', 1, 7, 7, 3, 'prep', '化妝室'); w.door(8, 8); w.room('office', 29, 1, 6, 5, 'office', '辦公室'); w.door(28, 3); w.room('power', 29, 7, 6, 3, 'power', '配電室'); w.door(28, 8);
  w.room('lounge', 1, 14, 9, 5, 'lounge', '家屬休息室'); w.door(5, 13); w.room('yard', 12, 14, 13, 5, 'yard', '中庭'); w.rect(17, 13, 3, 1, 'yard'); w.room('wc', 27, 14, 7, 5, 'wc', '廁所'); w.door(30, 13);

  // 靈堂：棺木頭朝北，腳邊一盞腳尾燈，再過來是供桌（香爐、遺照），旁邊一口磬
  T('coffin', 18, 2, { id: 'coffin' }); T('footlamp', 18, 4, { id: 'lamp' }); T('altar', 17, 5, { id: 'altar' }); T('bowlstand', 21, 5, { id: 'bowl' }); T('photo', 15, 5); for (const [x, z] of [[13, 1], [14, 1], [22, 1], [23, 1], [12, 3], [24, 3]]) T('wreath', x, z, { r: x < 14 && z === 3 ? 3 : x > 22 && z === 3 ? 1 : 0 });
  for (const x of [13, 14, 15, 21, 22, 23]) { T('stool', x, 7); T('stool', x, 8); } T('couplet', 16, 0, { text: '音容宛在', style: 'white' }); T('couplet', 20, 0, { text: '駕鶴西歸', style: 'white' }); T('sign', 18, 0, { text: '奠', style: 'dark', wide: 0.5, tall: 0.5, y: 1.15 });
  // 冰存室、化妝室
  for (const x of [1, 2, 3, 4]) T('morgue', x, 1, x === 3 ? { id: 'drawer' } : {}); T('gurney', 6, 2); T('bucket', 1, 5); T('puddle', 4, 4); T('optable', 3, 7, { r: 1 }); T('cabinet', 1, 7); T('sink', 7, 9, { r: 1 }); T('gurney', 5, 7, { r: 1 }); T('ivstand', 2, 9);
  // 辦公室：燈油放在櫃子裡；配電室
  T('desk', 30, 1); T('cabinet', 34, 1, { id: 'oilbox' }); T('cabinet', 33, 1); T('locker', 34, 5, { r: 2 }); T('phone', 29, 0, { id: 'phone' }); T('stool', 31, 3); T('clock', 32, 0);
  T('generator', 30, 7); T('fusebox', 35, 8, { id: 'breaker', r: 1 }); T('toolbox', 29, 9); T('shelf', 33, 9, { r: 2 });
  // 長廊：長椅、花圈、對外的兩扇門
  T('bench', 3, 11); T('bench', 13, 12, { r: 2 }); T('bench', 22, 12, { r: 2 }); T('wreath', 11, 11); T('wreath', 24, 11); T('vending', 32, 11); T('bucket', 16, 11);
  T('xdoor', 0, 11, { id: 'dSide', r: 3, dyn: true, name: '側門' }); T('xdoor', 35, 12, { id: 'dBack', r: 1, dyn: true, name: '後門' });
  for (const [x, z, t, r, wd] of [[10, 0, '冰存室', 0, 0.8], [14, 10, '靈堂', 2, 0.6], [26, 0, '辦公室', 0, 0.8], [3, 13, '家屬休息室', 0, 1.1], [29, 13, '廁所', 0, 0.6], [26, 10, '配電室', 2, 0.8]]) T('sign', x, z, { text: t, style: 'dark', r, wide: wd });
  // 家屬休息室：可以躲的地方在這裡
  T('sofa', 1, 14); T('sofa', 4, 18, { r: 2 }); T('table8', 6, 15); T('wardrobe', 8, 17, { r: 1 }); T('vending', 9, 14, { r: 1 }); T('stool', 2, 16); T('bed', 1, 17);
  // 中庭：金爐、大門
  T('burner', 13, 15); T('xdoor', 18, 19, { id: 'dFront', r: 2, dyn: true, name: '大門' }); T('tree', 24, 14); T('tree', 12, 18); T('bench', 21, 18, { r: 2 }); T('bucket', 15, 15); T('wreath', 16, 18, { r: 2 }); T('wreath', 20, 14);
  // 廁所
  for (const x of [27, 28]) T('stall', x, 14); T('sink', 33, 15, { r: 1 }); T('sink', 33, 16, { r: 1 }); T('bucket', 27, 18); T('puddle', 30, 16);

  // 燈：靈堂兩盞、長廊兩盞是接在總開關上的（會跳電）；腳尾燈和香是規則在管的
  w.lamp(15.5, 5.5, { kind: 'tube', color: '#e6e0d0', range: 7, flick: 1, group: 'main', power: 0.75 }); w.lamp(21.5, 5.5, { kind: 'tube', color: '#e6e0d0', range: 7, flick: 2, group: 'main', power: 0.75 }); w.lamp(8, 12, { kind: 'tube', color: '#d8dcd0', range: 7, flick: 2, group: 'main', power: 0.65 }); w.lamp(27, 12, { kind: 'tube', color: '#d8dcd0', range: 7, flick: 3, group: 'main', power: 0.65 });
  w.lamp(18.5, 4.5, { id: 'footLamp', kind: 'candle', color: '#ffc27a', range: 4.5, y: 0.26, power: 1, lum: 4, flick: 4, group: 'foot', pri: 2 }); w.lamp(18.5, 5.3, { id: 'incLamp', kind: 'candle', color: '#ff5a2a', range: 2.2, y: 1.12, power: 0.5, lum: 2, flick: 1, group: 'inc', pri: 1 });
  w.lamp(31.5, 3, { kind: 'bulb', color: '#ffd9a0', range: 5, flick: 1, power: 0.7, group: 'room' }); w.lamp(5, 16, { kind: 'bulb', color: '#ffe2b8', range: 5.5, flick: 2, power: 0.7, group: 'room' }); w.lamp(13.5, 15.6, { kind: 'candle', color: '#ff7a30', range: 4, y: 0.5, power: 0.7, lum: 3, flick: 4, group: 'burner' }); w.lamp(4, 3.4, { kind: 'tube', color: '#bfe0ff', range: 5, flick: 3, power: 0.5, group: 'cold' });

  for (const [x, z] of [[3.5, 15.5], [4.5, 16.5], [5.5, 15.5], [3.5, 17.2], [6.5, 17.5], [5.5, 14.6]]) w.spot('spawn', x, z);
  for (const [x, z] of [[12.5, 16.5], [24.5, 17.5], [22.5, 14.5], [14.5, 18.5]]) w.spot('cat', x, z);
  for (const [x, z] of [[18.5, 7.5], [10, 5], [27, 5], [10, 11.5], [18, 11.5], [27, 11.5], [5, 16], [18, 16], [30, 16.5], [4, 3.5], [4, 8.5], [31.5, 3.5], [31.5, 8.5], [14, 3.5], [23, 3.5]]) w.spot('patrol', x, z);
  return w.finish();
}
