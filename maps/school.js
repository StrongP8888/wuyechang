// 《鬼抓人》的地圖：德育國小，晚上。北邊一排教室和一條長走廊，中間是中庭（有銅像和旗桿），東西兩側是行政和保健室，南邊的川堂通往校門。
import { World } from '../core/world.js';

export function school(o = {}) {
  const w = new World(46, 24, { name: '德育國小' });
  const Z = (id, o) => w.zone(id, o);
  Z('hall', { name: '走廊', floor: 'terrazzo', wall: 'school', litter: 0.08, door: '#3f6a52' }); Z('class', { name: '教室', floor: 'woodl', wall: 'school', litter: 0.12 }); Z('sci', { name: '自然教室', floor: 'check', wall: 'schoolg', litter: 0.1 });
  Z('music', { name: '音樂教室', floor: 'wood', wall: 'woodw', litter: 0.08 }); Z('wc', { name: '廁所', floor: 'tilew', wall: 'schoolt', litter: 0.03 }); Z('gear', { name: '器材室', floor: 'concrete', wall: 'bare', litter: 0.16 });
  Z('yard', { name: '中庭', floor: 'track', wall: 'school', litter: 0.2, litterKind: 'leaf', out: true }); Z('nurse', { name: '保健室', floor: 'tile', wall: 'schoolg', litter: 0.06 }); Z('lib', { name: '圖書室', floor: 'woodd', wall: 'woodw', litter: 0.14 });
  Z('office', { name: '教務處', floor: 'terrazzo', wall: 'school', litter: 0.2 }); Z('boss', { name: '校長室', floor: 'wood', wall: 'office', litter: 0.05 }); Z('gate', { name: '川堂', floor: 'terrazzor', wall: 'school', litter: 0.1 });
  Z('store', { name: '倉庫', floor: 'concrete', wall: 'bare', litter: 0.2 }); Z('art', { name: '美勞教室', floor: 'woodl', wall: 'schoolg', litter: 0.22 });

  // 北排：教室
  w.room('sci', 1, 1, 7, 5, 'sci', '自然教室'); w.room('c31', 9, 1, 7, 5, 'class', '三年一班'); w.room('c32', 17, 1, 7, 5, 'class', '三年二班'); w.room('music', 25, 1, 7, 5, 'music', '音樂教室'); w.room('wc', 33, 1, 5, 5, 'wc', '廁所'); w.room('gear', 39, 1, 6, 5, 'gear', '器材室');
  w.rect(1, 7, 44, 2, 'hall'); // 走廊
  w.room('yard', 8, 10, 30, 8, 'yard', '中庭'); w.rect(11, 9, 2, 1, 'yard').rect(21, 9, 4, 1, 'yard').rect(33, 9, 2, 1, 'yard'); // 走廊通中庭的三個開口
  w.room('nurse', 1, 10, 6, 4, 'nurse', '保健室'); w.room('lib', 1, 15, 6, 7, 'lib', '圖書室'); w.room('office', 39, 10, 6, 4, 'office', '教務處'); w.room('boss', 39, 15, 6, 4, 'boss', '校長室');
  w.room('gate', 19, 19, 8, 4, 'gate', '川堂'); w.rect(21, 18, 4, 1, 'gate'); w.room('store', 9, 19, 9, 4, 'store', '倉庫'); w.room('art', 28, 19, 10, 4, 'art', '美勞教室');
  for (const [x, z] of [[4, 6], [10, 6], [14, 6], [18, 6], [22, 6], [28, 6], [35, 6], [41, 6], [3, 9], [7, 12], [7, 17], [4, 14], [42, 9], [38, 12], [38, 16], [41, 14], [18, 20], [12, 18], [27, 20], [33, 18], [8, 2], [24, 2]]) w.door(x, z);

  const T = (k, x, z, q) => (q?.hidden || (q?.rain && !o.rain) ? null : w.thing(k, x, z, q));
  // 一般教室：黑板、講桌、一排排課桌椅（朝黑板）
  const classroom = (x, name, motto) => { T('board', x + 2, 0, { style: 'black', text: motto }); T('tdesk', x + 2, 1); for (const dz of [3, 4]) for (const dx of [0, 2, 4, 6]) T('sdesk', x + dx, 1 + dz - 1, { r: 2 }); T('locker', x + 6, 1); T('cabinet', x, 1); T('sign', x + 6, 6, { text: name, style: 'wood', wide: 0.9 }); T('clock', x + 5, 0); };
  classroom(9, '三年一班', ['禮　義　廉　恥', '值日生：３ 號　１７ 號']); classroom(17, '三年二班', ['今日事　今日畢', '放學後請勿逗留']);
  // 自然教室
  T('desk', 2, 2, { r: 2 }); T('desk', 5, 2, { r: 2 }); T('desk', 2, 4, { r: 2 }); T('desk', 5, 4, { r: 2 }); T('skeleton', 7, 1); T('shelf', 1, 1, { r: 0, hidden: true }); T('cabinet', 1, 1); T('sink', 1, 5, { r: 3 }); T('sign', 2, 6, { text: '自然教室', style: 'wood', wide: 0.9 }); T('board', 3, 0, { style: 'black', text: ['人體的構造', '骨骼　肌肉　神經'] });
  // 音樂教室
  T('piano', 26, 1); T('podium', 29, 1); for (const dx of [0, 2, 4, 6]) T('sdesk', 25 + dx, 4, { r: 2 }); T('cabinet', 31, 1); T('stool', 28, 3); T('sign', 30, 6, { text: '音樂教室', style: 'wood', wide: 0.9 }); T('board', 27, 0, { style: 'black', text: ['校　歌', '德智體群美　五育並進'] });
  // 廁所：第三間的門總是關著
  T('stall', 33, 1); T('stall', 34, 1); T('stall', 36, 1, { id: 'stall3' }); T('stall', 37, 1); T('sink', 33, 4, { r: 3 }); T('sink', 33, 5, { r: 3 }); T('bucket', 37, 5); T('puddle', 35, 3); T('puddle', 36, 4); T('sign', 34, 6, { text: '廁所', style: 'wood', wide: 0.6 });
  // 器材室
  T('shelf', 39, 1); T('shelf', 42, 1); T('ballcart', 40, 3); T('ballcart', 43, 4); T('locker', 44, 3, { r: 1 }); T('locker', 44, 5, { r: 1 }); T('bucket', 39, 5); T('sign', 42, 6, { text: '器材室', style: 'wood', wide: 0.8 });
  // 走廊：鞋櫃、置物櫃
  T('shoerack', 12, 7); T('shoerack', 20, 7); T('locker', 16, 7); T('locker', 24, 7); T('locker', 32, 7); T('locker', 8, 7); T('bench', 37, 7); T('bucket', 44, 8); T('board', 29, 9, { style: 'cork', text: ['榮譽榜'], r: 2, hidden: true });
  // 中庭：銅像、旗桿、樹、籃球架
  T('statue', 22, 13, { id: 'statue' }); T('flagpole', 23, 10); T('tree', 9, 10); T('tree', 36, 10); T('tree', 9, 17); T('tree', 36, 17); T('hoop', 36, 13, { r: 1 }); T('hoop', 9, 14, { r: 3 }); T('bench', 14, 10); T('bench', 29, 10); T('bench', 15, 17, { r: 2 }); T('bench', 29, 17, { r: 2 }); T('ballcart', 31, 14); T('bucket', 17, 13);
  for (const [x, z] of [[12, 12], [18, 15], [27, 12], [32, 16], [14, 16], [25, 15], [20, 11], [30, 11]]) T('puddle', x, z, { rain: true });
  // 保健室
  T('bed', 1, 10); T('bed', 5, 10); T('cabinet', 6, 13, { r: 2 }); T('desk', 2, 13, { r: 2 }); T('locker', 1, 13, { r: 2 }); T('sign', 2, 9, { text: '保健室', style: 'wood', wide: 0.8 });
  // 圖書室：一排排書架
  for (const z of [16, 18, 20]) { T('shelf', 1, z); T('shelf', 4, z); } T('tdesk', 2, 15, { hidden: true }); T('desk', 4, 21, { r: 2 }); T('locker', 1, 21, { r: 2 }); T('stool', 3, 15);
  // 教務處
  T('tdesk', 40, 11); T('tdesk', 43, 11); T('cabinet', 39, 10); T('cabinet', 44, 10); T('shelf', 42, 13, { r: 2 }); T('sign', 43, 9, { text: '教務處', style: 'wood', wide: 0.8 });
  // 校長室
  T('desk', 41, 16); T('wardrobe', 43, 18, { r: 2 }); T('bench', 39, 18, { r: 2 }); T('cabinet', 44, 15); T('cabinet', 39, 15); T('sign', 43, 14, { text: '校長室', style: 'wood', wide: 0.8 });
  // 川堂：校鐘、榮譽榜、校門
  T('bell', 26, 19, { id: 'bell' }); T('gate', 21, 23, { id: 'gate', dyn: true }); T('board', 19, 18, { style: 'red', text: ['榮譽榜'], hidden: true }); T('shoerack', 19, 22, { r: 2 }); T('bench', 25, 22, { r: 2 }); T('sign', 19, 18, { text: '川堂', style: 'wood', wide: 0.6 }); T('sign', 25, 18, { text: '放學了', style: 'paper', wide: 0.8 });
  // 倉庫、美勞教室
  T('shelf', 9, 19); T('shelf', 14, 19); T('locker', 9, 22, { r: 2 }); T('locker', 10, 22, { r: 2 }); T('bucket', 15, 22); T('ballcart', 13, 21); T('cabinet', 17, 22, { r: 2 }); T('sign', 13, 18, { text: '倉庫', style: 'wood', wide: 0.6 });
  T('desk', 29, 20); T('desk', 33, 20); T('desk', 31, 22, { r: 2 }); T('shelf', 36, 19); T('sink', 37, 22, { r: 1 }); T('skeleton', 28, 22); T('stool', 35, 21); T('sign', 31, 18, { text: '美勞教室', style: 'wood', wide: 0.9 });

  // 燈：晚上幾乎全暗。走廊兩支快壞的日光燈、廁所一顆燈泡、出口的綠燈、中庭的月光
  w.lamp(13, 8, { kind: 'tube', color: '#d6e6ee', range: 7, flick: 3, group: 'hall' }); w.lamp(30, 8, { kind: 'tube', color: '#d6e6ee', range: 7, flick: 2, group: 'hall' }); w.lamp(35, 3.2, { kind: 'bulb', color: '#ffd9a0', range: 5, flick: 2, power: 0.8, group: 'wc' });
  w.lamp(23, 19.1, { id: 'exitLamp', kind: 'exit', color: '#30ff80', range: 4, y: 1.46, power: 0.6, lum: 2.5, group: 'exit', pri: 1, pool: 0.05 }); w.lamp(41.5, 16.8, { kind: 'candle', color: '#ffc27a', range: 3.5, y: 0.95, power: 0.6, lum: 3, flick: 4, group: 'desk' });
  for (const [x, z] of [[14, 13.5], [23, 15], [31, 13.5]]) w.lamp(x, z, { kind: 'moon', color: '#8fb0ff', range: 9, y: 2.6, power: 0.55, lum: 2.2, group: 'moon', pool: 0.035 });

  // 出生點、鬼的出生點、名牌可能出現的地方（各在不同的房間）
  for (const [x, z] of [[21.5, 20.5], [23.5, 20.5], [22.5, 21.5], [20.5, 21.5], [24.5, 21.5], [22.5, 19.6]]) w.spot('spawn', x, z);
  for (const [x, z] of [[4.5, 3.5], [35.5, 4.5], [42, 4.5], [3.5, 17.5]]) w.spot('ghost', x, z);
  for (const [x, z, r] of [[4.5, 3.4, 'sci'], [12.5, 2.5, 'c31'], [20.5, 5.5, 'c32'], [29.5, 3.2, 'music'], [35.5, 2.4, 'wc'], [41.5, 4.6, 'gear'], [5.5, 12.4, 'nurse'], [3.5, 19.5, 'lib'], [42.5, 12.6, 'office'], [42.5, 17.4, 'boss'], [12.5, 20.6, 'store'], [34.5, 21.5, 'art']]) (w.spots.tag ||= []).push({ x, z, room: r });
  for (const [x, z] of [[4, 8], [13, 8], [23, 8], [33, 8], [43, 8], [12, 13], [22, 15.5], [33, 13], [23, 20.5], [4, 12], [3.5, 17.5], [42, 12.5], [42, 17], [13, 21], [33, 21], [4.5, 3.5], [12.5, 5], [20.5, 5], [28, 4.5], [35.5, 4], [41.5, 4]]) w.spot('patrol', x, z);
  return w.finish();
}
