// 《活口》的地圖：「碧湖」露營區，晚上。一圈木圍籬裡面是一片林間空地：北邊一排三間小木屋、餐廳、管理室；中間是營火；西南是工具間和公廁；正南是伸進湖裡的碼頭；東南是停車場。到處都是樹和帳篷，可以擋視線、可以躲。
import { World } from '../core/world.js';

export function camp() {
  const w = new World(50, 28, { name: '碧湖營地' }), Z = (id, o) => w.zone(id, o), T = (k, x, z, o) => w.thing(k, x, z, o);
  Z('ground', { name: '營地', floor: 'grass', wall: 'timber', litter: 0.3, litterKind: 'leaf', sky: true }); Z('cabin', { name: '小木屋', floor: 'plank', wall: 'timber', litter: 0.12, door: '#4a3524' }); Z('mess', { name: '餐廳', floor: 'woodl', wall: 'timber', litter: 0.16, door: '#4a3524' });
  Z('office', { name: '管理室', floor: 'wood', wall: 'timber', litter: 0.1, door: '#4a3524' }); Z('shed', { name: '工具間', floor: 'concrete', wall: 'bare', litter: 0.2 }); Z('wc', { name: '公廁', floor: 'tilew', wall: 'hospt', litter: 0.05 }); Z('lot', { name: '停車場', floor: 'gravel', wall: 'timber', litter: 0.1, sky: true }); Z('dock', { name: '碼頭', floor: 'plank', wall: 'timber', litter: 0.02, sky: true }); Z('lake', { name: '湖', floor: 'tiled', wall: 'timber', litter: 0, sky: true });

  w.rect(1, 1, 48, 21, 'ground'); w.rect(1, 22, 19, 5, 'ground'); w.rect(32, 22, 17, 5, 'ground'); w.rect(20, 22, 12, 5, 'lake'); w.rect(24, 22, 4, 4, 'dock'); w.rect(38, 17, 10, 9, 'lot');
  // 房子：先填成實心，再把裡面挖空、開門
  const house = (id, x, z, bw, bh, zone, name, doors) => { w.wall(x - 1, z - 1, bw + 2, bh + 2); w.room(id, x, z, bw, bh, zone, name); for (const [dx, dz] of doors) w.door(dx, dz); };
  house('cabA', 4, 3, 5, 4, 'cabin', '一號小屋', [[6, 7]]); house('cabB', 12, 3, 5, 4, 'cabin', '二號小屋', [[14, 7]]); house('cabC', 20, 3, 5, 4, 'cabin', '三號小屋', [[22, 7]]);
  house('mess', 29, 3, 10, 5, 'mess', '餐廳', [[33, 8], [28, 5]]); house('office', 43, 3, 5, 4, 'office', '管理室', [[45, 7]]); house('shed', 4, 17, 5, 4, 'shed', '工具間', [[9, 19]]); house('wc', 13, 22, 4, 3, 'wc', '公廁', [[14, 21]]);

  // 小木屋：上下舖可以躲、衣櫃可以躲
  for (const [x, k] of [[4, 0], [12, 1], [20, 2]]) { T('bed', x, 3); T('bed', x + 4, 3); T('wardrobe', x + 3, 6, { r: 2 }); T('stool', x + 1, 5); T('sign', x + 3, 7, { text: `${k + 1} 號`, style: 'wood', wide: 0.5 }); }
  // 餐廳
  T('table8', 30, 4); T('table8', 34, 4); T('counter', 38, 3); T('counter', 38, 4); T('stove', 37, 7, { r: 2 }); T('cabinet', 38, 6, { r: 1 }); T('stool', 32, 6); T('stool', 36, 6); T('bucket', 30, 7); T('sign', 34, 8, { text: '餐廳', style: 'wood', wide: 0.6 });
  // 管理室：電話、保險絲盒
  T('desk', 43, 3, { id: 'odesk' }); T('phone', 46, 2, { id: 'phone' }); T('fusebox', 48, 5, { id: 'fusebox', r: 1 }); T('locker', 47, 6, { r: 2 }); T('cabinet', 43, 6, { r: 2 }); T('sign', 46, 7, { text: '管理室', style: 'wood', wide: 0.8 });
  // 工具間、公廁
  T('generator', 4, 17); T('shelf', 7, 17); T('locker', 4, 20, { r: 2 }); T('toolbox', 6, 20); T('barrel', 8, 20); T('stall', 13, 22); T('stall', 16, 22); T('sink', 16, 24, { r: 1 }); T('puddle', 14, 23);
  // 營火、帳篷、野餐桌
  T('campfire', 24, 13, { id: 'fire' }); T('logseat', 22, 12, { r: 1 }); T('logseat', 26, 12, { r: 1 }); T('logseat', 23, 15); T('tent', 14, 11); T('tent', 31, 14); T('tent', 10, 15); T('table8', 17, 14); T('table8', 34, 11); T('woodpile', 11, 9); T('woodpile', 40, 9); T('barrel', 27, 9); T('can', 20, 11); T('can', 29, 16); T('can', 12, 18); T('can', 36, 13); T('bucket', 22, 16);
  // 樹：擋視線
  for (const [x, z] of [[2, 9], [3, 12], [7, 10], [9, 13], [16, 9], [18, 11], [19, 17], [12, 20], [2, 24], [6, 24], [18, 24], [10, 25], [27, 11], [29, 12], [36, 16], [33, 18], [30, 19], [34, 23], [36, 25], [41, 12], [44, 10], [46, 13], [47, 16], [38, 10], [25, 18], [21, 19], [15, 17], [2, 16], [10, 2], [18, 2], [26, 2], [41, 2], [27, 6], [41, 6], [1, 1], [48, 1], [48, 20], [32, 26]]) T('pine', x, z);
  // 湖：水是走不過去的；船繫在碼頭邊
  for (let z = 22; z <= 26; z++) { T('water', 20, z); T('water', 28, z); } T('water', 24, 26); T('boat', 28, 22, { id: 'boat', dyn: true });
  // 停車場：車、出口的柵門
  T('car', 42, 19, { id: 'car', dyn: true }); T('gate', 43, 27, { id: 'gate', r: 2 }); T('barrel', 39, 25); T('sign', 40, 27, { text: '碧湖營地　下山 12 公里', style: 'wood', r: 2, wide: 1.6 });

  // 燈：營火、餐廳門口一盞、管理室一盞、碼頭一盞。其他全黑
  for (const [x, z] of [[9, 11], [17, 13], [32, 14], [42, 13], [10, 21], [26, 24], [36, 23], [46, 22], [24, 9], [44, 9]]) w.lamp(x, z, { kind: 'moon', color: '#8fb0ff', range: 10, y: 2.6, power: 0.5, lum: 2.2, group: 'moon', pool: 0.035 });
  w.lamp(24.5, 13.5, { kind: 'candle', color: '#ff8a3a', range: 7.5, y: 0.5, power: 1, lum: 5, flick: 4, group: 'fire', pri: 2 }); w.lamp(33.5, 9.2, { kind: 'bulb', color: '#ffd9a0', range: 5, flick: 2, power: 0.7, group: 'out' }); w.lamp(45.5, 4.6, { kind: 'bulb', color: '#ffd9a0', range: 4.5, flick: 1, power: 0.7, group: 'room' }); w.lamp(25.5, 22.6, { kind: 'bulb', color: '#cfe0e8', range: 4.5, flick: 3, power: 0.6, group: 'out' }); w.lamp(34, 5.5, { kind: 'bulb', color: '#ffe2b8', range: 5.5, flick: 2, power: 0.6, group: 'room' });

  for (const [x, z] of [[23.5, 11.5], [25.5, 11.5], [22.5, 14.5], [26.5, 14.5], [24.5, 15.6], [24.5, 10.8]]) w.spot('spawn', x, z);
  // 零件可能在哪裡
  for (const [x, z, n] of [[6.5, 5.5, '一號小屋'], [14.5, 5.5, '二號小屋'], [22.5, 5.5, '三號小屋'], [32.5, 6.5, '餐廳'], [45.5, 5.5, '管理室'], [6.5, 19.2, '工具間'], [15.2, 23.6, '公廁'], [25.5, 24.5, '碼頭'], [12.5, 13.4, '帳篷旁邊'], [33.2, 16.4, '帳篷旁邊'], [40.5, 23.5, '停車場'], [4.5, 13.5, '樹林裡'], [45.5, 14.5, '樹林裡']]) (w.spots.part ||= []).push({ x, z, name: n });
  for (const [x, z] of [[6, 9], [14, 9], [22, 9], [33, 10], [45, 9], [11, 19], [15, 19.5], [25, 20], [42, 16], [24, 15.5], [5, 14], [36, 20], [18, 21], [30, 9], [46, 22], [40, 14]]) w.spot('patrol', x, z);
  for (const [x, z] of [[2.5, 2.5], [47.5, 25.5], [2.5, 25.5], [47.5, 10.5]]) w.spot('killer', x, z);
  return w.finish();
}
