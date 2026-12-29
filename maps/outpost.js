// 《內鬼》的地圖：「北峰測候所」，暴風雪的夜裡。三排房間夾著兩條走廊：北排是寢室、廚房、無線電室、儀器室、醫務室；中排是倉庫、值班室（開會的地方）、發電機房、冷藏庫；南排是油料間、玄關、觀測坪（戶外）。
import { World } from '../core/world.js';

export function outpost() {
  const w = new World(41, 24, { name: '北峰測候所' }), Z = (id, o) => w.zone(id, o), T = (k, x, z, o) => w.thing(k, x, z, o);
  Z('cor', { name: '走廊', floor: 'lino', wall: 'outpost', litter: 0.06, door: '#56655c' }); Z('bunk', { name: '寢室', floor: 'woodd', wall: 'outpost', litter: 0.12 }); Z('kitchen', { name: '廚房', floor: 'tile', wall: 'outpost', litter: 0.1 }); Z('radio', { name: '無線電室', floor: 'lino', wall: 'outpost', litter: 0.08 });
  Z('lab', { name: '儀器室', floor: 'lino', wall: 'outpost', litter: 0.06 }); Z('med', { name: '醫務室', floor: 'tilew', wall: 'hospw', litter: 0.04 }); Z('store', { name: '倉庫', floor: 'concrete', wall: 'bare', litter: 0.2 }); Z('duty', { name: '值班室', floor: 'woodl', wall: 'outpost', litter: 0.1 });
  Z('gen', { name: '發電機房', floor: 'concrete', wall: 'bare', litter: 0.14 }); Z('cold', { name: '冷藏庫', floor: 'tilew', wall: 'steel', litter: 0.02 }); Z('fuel', { name: '油料間', floor: 'concrete', wall: 'bare', litter: 0.16 }); Z('foyer', { name: '玄關', floor: 'lino', wall: 'outpost', litter: 0.14 }); Z('yard', { name: '觀測坪', floor: 'snow', wall: 'outpost', litter: 0, sky: true });

  w.room('bunk', 2, 1, 8, 5, 'bunk', '寢室'); w.room('kitchen', 11, 1, 7, 5, 'kitchen', '廚房'); w.room('radio', 19, 1, 7, 5, 'radio', '無線電室'); w.room('lab', 27, 1, 6, 5, 'lab', '儀器室'); w.room('med', 34, 1, 5, 5, 'med', '醫務室'); for (const x of [6, 14, 22, 30, 36]) w.door(x, 6);
  w.rect(2, 7, 37, 2, 'cor'); w.rect(2, 16, 37, 2, 'cor'); w.rect(10, 9, 2, 7, 'cor'); w.rect(26, 9, 2, 7, 'cor');
  w.room('store', 2, 10, 7, 5, 'store', '倉庫'); w.door(5, 9); w.room('duty', 13, 10, 12, 5, 'duty', '值班室'); w.door(18, 9); w.door(18, 15); w.room('gen', 29, 10, 5, 5, 'gen', '發電機房'); w.door(31, 9); w.room('cold', 35, 10, 4, 5, 'cold', '冷藏庫'); w.door(37, 15);
  w.room('fuel', 2, 19, 8, 4, 'fuel', '油料間'); w.door(6, 18); w.room('foyer', 14, 19, 8, 4, 'foyer', '玄關'); w.door(18, 18); w.room('yard', 24, 19, 15, 4, 'yard', '觀測坪'); w.door(31, 18);

  // 北排
  T('bunk', 2, 1); T('bunk', 4, 1); T('bunk', 8, 1); T('heater', 9, 5, { id: 'tHeat' }); T('locker', 2, 5, { r: 2 }); T('stool', 6, 4);
  T('stove', 11, 1, { id: 'tStove' }); T('counter', 14, 1); T('counter', 15, 1); T('sink', 17, 2, { r: 1 }); T('table8', 12, 3); T('cabinet', 17, 5, { r: 1 });
  T('radio', 21, 1, { id: 'tRadio' }); T('cabinet', 25, 1); T('stool', 22, 3); T('desk', 19, 5, { r: 2 });
  T('gauge', 28, 2, { id: 'tGauge' }); T('desk', 30, 1); T('shelf', 27, 5, { r: 2 }); T('cabinet', 32, 4, { r: 1 }); T('clock', 29, 0);
  T('medbed', 34, 1, { id: 'test' }); T('cabinet', 38, 1, { id: 'tMed' }); T('cabinet', 38, 2, { r: 1 }); T('sink', 34, 5, { r: 3 }); T('ivstand', 36, 2);
  // 中排
  T('shelf', 2, 10, { id: 'tStore' }); T('shelf', 7, 10); T('carton', 8, 12); T('carton', 2, 14); T('carton', 3, 14); T('barrel', 8, 14);
  T('table', 18, 12, { id: 'meet' }); for (const [x, z] of [[17, 11], [20, 11], [17, 14], [20, 14], [16, 12], [21, 13]]) T('stool', x, z); T('desk', 13, 10); T('cabinet', 24, 10); T('heater', 24, 14); T('board', 15, 9, { style: 'black', text: ['值班表', '兩人一組　不要落單'] }); T('clock', 22, 9);
  T('generator', 29, 10, { id: 'tGen' }); T('generator', 32, 13, { r: 1 }); T('fusebox', 34, 12, { id: 'breaker', r: 1 }); T('toolbox', 29, 14); T('barrel', 33, 10);
  T('morgue', 35, 10, { id: 'tCold' }); T('morgue', 36, 10); T('morgue', 38, 10); T('gurney', 38, 12);
  // 南排
  T('fueltank', 2, 19, { id: 'tFuel' }); T('fueltank', 7, 19); T('barrel', 9, 19); T('barrel', 9, 22); T('toolbox', 2, 22); T('shelf', 4, 22, { r: 2 });
  T('xdoor', 18, 23, { id: 'dOut', r: 2, dyn: true }); T('locker', 14, 19); T('locker', 15, 19); T('bench', 20, 22, { r: 2 }); T('bucket', 21, 19); T('sign', 16, 23, { text: '出門先繫安全索', style: 'yellow', r: 2, wide: 1.1 });
  T('mast', 34, 20, { id: 'tMast' }); T('gauge', 27, 21, { id: 'tYard' }); T('snowpile', 24, 19); T('snowpile', 38, 22); T('snowpile', 30, 22); T('snowpile', 37, 19); T('barrel', 25, 22);
  for (const [x, z, t, r, wd] of [[4, 6, '寢室', 2, 0.6], [12, 6, '廚房', 2, 0.6], [20, 6, '無線電室', 2, 0.9], [28, 6, '儀器室', 2, 0.8], [34, 6, '醫務室', 2, 0.8], [3, 9, '倉庫', 0, 0.6], [16, 9, '值班室', 0, 0.8], [29, 9, '發電機房', 0, 0.9], [35, 15, '冷藏庫', 2, 0.8], [4, 18, '油料間', 0, 0.8], [16, 18, '玄關', 0, 0.6], [28, 18, '觀測坪', 0, 0.8]]) T('sign', x, z, { text: t, style: 'dark', r, wide: wd });

  // 燈：全部接在發電機上（內鬼會讓它跳掉）。觀測坪只有一盞紅色的障礙燈
  for (const [x, z, r] of [[6, 3, 6], [14.5, 3, 5.5], [22.5, 3, 5.5], [30, 3, 5.5], [36.5, 3, 5], [8, 8, 7], [20, 8, 7], [32, 8, 7], [5.5, 12.5, 5.5], [16, 12.5, 6], [22, 12.5, 6], [31.5, 12.5, 5], [8, 17, 7], [20, 17, 7], [32, 17, 7], [6, 21, 5.5], [18, 21, 5.5]]) w.lamp(x, z, { kind: 'tube', color: '#dfe6da', range: r, flick: (x * 7 + z) % 5 === 0 ? 2 : 1, group: 'main', power: 0.75 });
  w.lamp(34.5, 20.5, { kind: 'red', color: '#ff4a30', range: 6, y: 1.45, power: 0.7, lum: 4, group: 'mast' }); w.lamp(37, 12.5, { kind: 'tube', color: '#bfe0ff', range: 4.5, flick: 3, power: 0.5, group: 'cold' });
  for (const [x, z] of [[18.5, 20.5], [17.5, 21.5], [19.5, 21.5], [16.5, 20.5], [20.5, 20.5], [18.5, 21.8]]) w.spot('spawn', x, z);
  for (const [x, z] of [[17.3, 11.5], [20.7, 11.5], [17.3, 14.2], [20.7, 14.2], [16.2, 12.9], [21.8, 12.9]]) w.spot('seat', x, z);
  for (const [x, z] of [[6, 8], [20, 8], [32, 8], [6, 17], [20, 17], [32, 17], [11, 12], [27, 12], [6, 3.5], [14, 3.5], [22, 3.5], [30, 3.5], [36, 3.5], [5, 12.5], [31, 12.5], [37, 13], [6, 21], [31, 21]]) w.spot('patrol', x, z);
  return w.finish();
}
