// 《送煞》的地圖：一座三合院古厝。北邊是正身（正廳居中，兩側是房間和灶腳），東西兩條護龍，中間是紅磚鋪的埕，南邊是圍牆和門樓，牆外有竹林。
import { World } from '../core/world.js';

export function house() {
  const w = new World(44, 24, { name: '柯家古厝' });
  const Z = (id, o) => w.zone(id, o);
  Z('hall', { name: '正廳', floor: 'claytile', wall: 'house', litter: 0.04, door: '#4a2a1c', soot: true }); Z('room', { name: '房間', floor: 'woodd', wall: 'plaster', litter: 0.06 }); Z('kitchen', { name: '灶腳', floor: 'concrete', wall: 'brickw', litter: 0.1, soot: true });
  Z('study', { name: '書房', floor: 'woodd', wall: 'woodw', litter: 0.22 }); Z('porch', { name: '簷廊', floor: 'claytile', wall: 'house', litter: 0.12, litterKind: 'leaf', out: true }); Z('yard', { name: '埕', floor: 'brick', wall: 'house', litter: 0.2, litterKind: 'leaf', out: true });
  Z('store', { name: '柴房', floor: 'dirt', wall: 'brickw', litter: 0.16 }); Z('barn', { name: '穀倉', floor: 'dirt', wall: 'plaster', litter: 0.2 }); Z('guest', { name: '客房', floor: 'woodd', wall: 'plaster', litter: 0.06 }); Z('paper', { name: '糊紙間', floor: 'concrete', wall: 'plaster', litter: 0.4 });
  Z('front', { name: '門口', floor: 'dirt', wall: 'brickw', litter: 0.3, litterKind: 'leaf', out: true }); Z('grove', { name: '竹林', floor: 'grass', wall: 'brickw', litter: 0.4, litterKind: 'leaf', out: true });

  // 正身
  w.room('kitchen', 1, 1, 7, 5, 'kitchen', '灶腳'); w.room('bed1', 9, 1, 7, 5, 'room', '大房'); w.room('hall', 17, 1, 10, 5, 'hall', '正廳'); w.room('bed2', 28, 1, 7, 5, 'room', '二房'); w.room('study', 36, 1, 7, 5, 'study', '書房');
  w.rect(1, 7, 42, 2, 'porch'); w.room('yard', 9, 9, 26, 11, 'yard', '埕');
  // 護龍
  w.room('store', 1, 10, 7, 4, 'store', '柴房'); w.room('barn', 1, 15, 7, 5, 'barn', '穀倉'); w.room('guest', 36, 10, 7, 4, 'guest', '客房'); w.room('paper', 36, 15, 7, 5, 'paper', '糊紙間');
  // 圍牆外
  w.rect(21, 20, 2, 1, 'front'); w.room('front', 14, 21, 16, 2, 'front', '門口'); w.room('grove', 1, 21, 13, 2, 'grove', '竹林'); w.rect(30, 21, 13, 2, 'front');
  for (const [x, z] of [[4, 6], [12, 6], [21, 6], [22, 6], [31, 6], [39, 6], [8, 3], [16, 3], [27, 3], [35, 3], [4, 9], [39, 9], [8, 12], [8, 17], [4, 14], [35, 12], [35, 17], [39, 14]]) w.door(x, z);

  const T = (k, x, z, q) => (q?.hidden ? null : w.thing(k, x, z, q));
  // 正廳：神桌、祖先畫像、對聯、八仙桌
  T('altar', 20, 1, { id: 'altar' }); T('board', 20, 0, { style: 'red', text: ['祖　德　流　芳'] }); T('couplet', 19, 0, { text: '忠厚傳家久' }); T('couplet', 23, 0, { text: '詩書繼世長' }); T('table8', 21, 3, { id: 'table' }); T('stool', 20, 3); T('stool', 23, 4); T('bench', 17, 4, { r: 3 }); T('bench', 26, 4, { r: 1 }); T('jar', 17, 1); T('jar', 26, 1); T('couplet', 20, 6, { text: '出入平安', hidden: true });
  // 灶腳
  T('stove', 1, 1, { id: 'stove' }); T('jar', 4, 1); T('jar', 5, 1); T('cabinet', 7, 1); T('table8', 2, 3); T('stool', 4, 4); T('bucket', 6, 5); T('jar', 1, 5);
  // 大房、二房
  T('canopy', 9, 1); T('wardrobe', 13, 1); T('chest', 15, 1); T('desk', 13, 5, { r: 2 }); T('stool', 11, 4); T('mirror', 12, 0);
  T('canopy', 33, 1); T('wardrobe', 29, 1); T('chest', 28, 1); T('desk', 29, 5, { r: 2 }); T('stool', 32, 4); T('mirror', 31, 0);
  // 書房
  T('shelf', 37, 1); T('shelf', 40, 1); T('desk', 39, 3); T('chest', 42, 5); T('stool', 39, 4); T('couplet', 36, 0, { text: '書中有路' }); T('couplet', 42, 0, { text: '學海無涯' });
  // 簷廊
  T('bench', 10, 7); T('jar', 18, 7); T('jar', 25, 7); T('bench', 32, 7); T('stool', 14, 8); T('bucket', 29, 8); T('rack', 2, 7); T('jar', 42, 7);
  // 柴房、穀倉
  T('shelf', 1, 10); T('jar', 5, 10); T('jar', 6, 10); T('chest', 7, 10); T('bucket', 2, 12); T('chest', 1, 13, { r: 2 }); T('stool', 5, 12);
  T('mill', 3, 17); T('jar', 1, 15); T('jar', 2, 15); T('jar', 7, 15); T('rack', 5, 19, { r: 2 }); T('chest', 1, 19, { r: 2 }); T('bucket', 6, 17); T('wardrobe', 3, 15, { hidden: true });
  // 客房、糊紙間（一屋子的紙紮人）
  T('canopy', 41, 10); T('wardrobe', 37, 10); T('desk', 37, 13, { r: 2 }); T('chest', 36, 10); T('stool', 40, 12);
  T('effigy', 37, 16, { col: '#d94f86' }); T('effigy', 40, 15, { col: '#3f86c4' }); T('effigy', 41, 17, { col: '#4fa868' }); T('effigy', 42, 18, { col: '#d9a23a', r: 1 }); T('effigy', 37, 19, { col: '#3f86c4', r: 2 }); T('desk', 39, 19, { r: 2 }); T('chest', 42, 15); T('wardrobe', 36, 18, { r: 3 });
  // 埕：古井、三個火盆（開壇用）、石磨、曬衣架、水缸
  T('well', 12, 14, { id: 'well' }); T('brazier', 15, 11, { id: 'b0' }); T('brazier', 28, 11, { id: 'b1' }); T('brazier', 21, 17, { id: 'b2' }); T('mill', 31, 17); T('rack', 25, 14); T('rack', 17, 16, { r: 1 }); T('jar', 9, 10); T('jar', 34, 10); T('jar', 9, 19); T('tree', 33, 18); T('stool', 19, 13); T('bucket', 14, 16); T('bench', 23, 9, { hidden: true });
  // 門口與竹林
  T('toolbox', 24, 21, { id: 'toolbox' }); T('tree', 38, 21); T('tree', 16, 22); T('jar', 30, 22); for (const [x, z] of [[1, 21], [3, 22], [5, 21], [7, 22], [9, 21], [11, 22], [13, 21]]) T('bamboo', x, z); T('couplet', 20, 20, { text: '風調雨順' }); T('couplet', 23, 20, { text: '國泰民安' }); T('sign', 21, 19, { hidden: true });

  // 燈：簷廊的紅燈籠、神桌的蠟燭、灶裡的餘火、埕上的月光、門口的燈籠
  for (const [x, z] of [[12.5, 8.4], [21.5, 8.6], [30.5, 8.4]]) w.lamp(x, z, { kind: 'lantern', color: '#ff3a22', range: 6, y: 2.0, power: 0.8, lum: 4.5, flick: 4, group: 'lantern', pri: 1, pool: 0.07 });
  w.lamp(20.7, 1.6, { kind: 'candle', color: '#ffb060', range: 5, y: 1.45, power: 0.9, lum: 5, flick: 4, group: 'altar', pri: 2 }); w.lamp(22.3, 1.6, { kind: 'candle', color: '#ffb060', range: 5, y: 1.45, power: 0.9, lum: 5, flick: 4, group: 'altar', pri: 2 });
  w.lamp(2, 1.9, { kind: 'candle', color: '#ff7a30', range: 3.5, y: 0.5, power: 0.5, lum: 3, flick: 4, group: 'stove' }); w.lamp(22, 20.6, { kind: 'lantern', color: '#ff3a22', range: 5, y: 1.9, power: 0.7, lum: 4, flick: 4, group: 'gate', pri: 1, pool: 0.07 });
  for (const [x, z] of [[14, 13], [22, 14], [30, 14]]) w.lamp(x, z, { kind: 'moon', color: '#9db4ff', range: 9, y: 2.6, power: 0.5, lum: 2, group: 'moon', pool: 0.03 });
  for (const id of ['b0', 'b1', 'b2']) { const b = w.byId[id]; w.lamp(b.x, b.z, { id: 'L' + id, kind: 'candle', color: '#ff8a30', range: 6.5, y: 0.9, power: 1, lum: 6, flick: 4, on: false, group: 'brazier', pri: 3, pool: 0.12 }); }

  for (const [x, z] of [[21.5, 21.6], [22.5, 22.3], [20.5, 22.3], [23.4, 21.6], [19.6, 21.7], [22.5, 21.2]]) w.spot('spawn', x, z);
  for (const [x, z] of [[4.5, 21.6], [6.5, 21.5], [8.5, 22.4], [10.5, 21.6]]) w.spot('grove', x, z);
  for (const [x, z] of [[21.5, 13], [12, 11], [30, 12], [16, 18], [27, 18], [21.5, 8], [6, 8], [37, 8], [20.5, 5.2]]) w.spot('patrol', x, z);
  return w.finish();
}
