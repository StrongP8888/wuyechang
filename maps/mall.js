// 《別眨眼》的地圖：「遠東崇光」百貨的三樓，打烊之後。北邊一排是女裝、童裝、男裝，中間是寢具、電扶梯中庭、珠寶，南邊一排是試衣間、倉庫、警衛室、員工通道和大門的櫥窗。
import { World } from '../core/world.js';

export function mall() {
  const w = new World(48, 26, { name: '百貨三樓' }), Z = (id, o) => w.zone(id, o), T = (k, x, z, o) => w.thing(k, x, z, o);
  Z('ladies', { name: '女裝', floor: 'carpet', wall: 'mall', litter: 0.05 }); Z('kids', { name: '童裝', floor: 'carpetb', wall: 'mall', litter: 0.08 }); Z('mens', { name: '男裝', floor: 'woodd', wall: 'mall', litter: 0.05 }); Z('aisle', { name: '走道', floor: 'mall', wall: 'mall', litter: 0.03 });
  Z('home', { name: '寢具', floor: 'woodl', wall: 'mall', litter: 0.04 }); Z('atrium', { name: '中庭', floor: 'mall', wall: 'mall', litter: 0.03 }); Z('jewel', { name: '珠寶', floor: 'carpet', wall: 'mall', litter: 0.02 });
  Z('fit', { name: '試衣間', floor: 'carpet', wall: 'timber', litter: 0.06 }); Z('stock', { name: '倉庫', floor: 'concrete', wall: 'bare', litter: 0.2 }); Z('guard', { name: '警衛室', floor: 'tile', wall: 'office', litter: 0.1 }); Z('staff', { name: '員工通道', floor: 'concrete', wall: 'bare', litter: 0.14 }); Z('front', { name: '大門', floor: 'mall', wall: 'mall', litter: 0.04 });

  w.room('ladies', 1, 1, 16, 8, 'ladies', '女裝'); w.room('kids', 18, 1, 12, 8, 'kids', '童裝'); w.room('mens', 31, 1, 16, 8, 'mens', '男裝'); w.rect(17, 4, 1, 2, 'aisle').rect(30, 4, 1, 2, 'aisle');
  w.rect(1, 9, 46, 2, 'aisle'); w.room('home', 1, 11, 12, 7, 'home', '寢具'); w.room('atrium', 14, 11, 20, 7, 'atrium', '中庭'); w.room('jewel', 35, 11, 12, 7, 'jewel', '珠寶'); w.rect(13, 14, 1, 1, 'aisle').rect(34, 14, 1, 1, 'aisle'); w.rect(1, 18, 46, 2, 'aisle');
  w.room('fit', 1, 21, 8, 4, 'fit', '試衣間'); w.door(4, 20); w.room('stock', 10, 21, 10, 4, 'stock', '倉庫'); w.door(14, 20, { id: 'dStock' }); w.room('guard', 21, 21, 6, 4, 'guard', '警衛室'); w.door(23, 20); w.room('staff', 28, 21, 6, 4, 'staff', '員工通道'); w.door(30, 20, { id: 'dStaff' });
  w.room('front', 35, 21, 12, 4, 'front', '大門'); w.rect(39, 20, 4, 1, 'front');

  // 女裝
  T('display', 1, 1); T('display', 4, 1); T('display', 13, 1); for (const [x, z] of [[3, 3], [7, 3], [11, 3], [3, 6], [8, 6], [12, 6]]) T('clothes', x, z); T('till', 14, 7, { r: 2 }); T('mirror', 8, 0); T('mirror', 11, 0); for (const [x, z] of [[7, 1], [10, 1], [16, 2], [1, 4]]) T('plinth', x, z); T('sign', 15, 0, { text: '女裝', style: 'dark', wide: 0.6 });
  // 童裝
  T('display', 18, 1); T('display', 28, 1); for (const [x, z] of [[20, 3], [24, 3], [21, 6], [25, 6]]) T('clothes', x, z); T('till', 26, 8, { r: 2 }); T('ballcart', 19, 6); for (const [x, z] of [[22, 1], [25, 1]]) T('plinth', x, z); T('sign', 20, 0, { text: '童裝', style: 'dark', wide: 0.6 });
  // 男裝
  T('display', 31, 1); T('display', 44, 1); for (const [x, z] of [[33, 3], [37, 3], [41, 3], [34, 6], [39, 6], [43, 6]]) T('clothes', x, z); T('till', 32, 8, { r: 2 }); T('mirror', 38, 0); for (const [x, z] of [[36, 1], [40, 1], [46, 5]]) T('plinth', x, z); T('sign', 42, 0, { text: '男裝', style: 'dark', wide: 0.6 });
  // 寢具
  T('bed', 2, 12); T('bed', 5, 12); T('sofa', 8, 12); T('sofa', 8, 16, { r: 2 }); T('display', 1, 17, { r: 2 }); T('till', 4, 16, { r: 2 }); T('plinth', 11, 15); T('sign', 13, 12, { text: '寢具', style: 'dark', r: 1, wide: 0.6 });
  // 中庭：電扶梯、服務台
  T('escalator', 22, 12); T('escalator', 25, 12); T('counter', 17, 14); T('counter', 18, 14); T('bench', 15, 12); T('bench', 30, 12); T('pillar', 20, 16); T('pillar', 28, 16); for (const [x, z] of [[16, 17], [32, 17], [29, 11]]) T('plinth', x, z); T('bin', 21, 11);
  // 珠寶
  for (const [x, z] of [[36, 12], [39, 12], [42, 12], [36, 15], [40, 15]]) T('jewelcase', x, z); T('till', 44, 16, { r: 2 }); T('plinth', 46, 11); T('plinth', 35, 17); T('sign', 34, 12, { text: '珠寶鐘錶', style: 'dark', r: 3, wide: 0.9 });
  // 走道
  T('bench', 9, 10, { r: 2 }); T('bench', 38, 9); T('bin', 12, 9); T('bin', 33, 19); T('bench', 20, 19, { r: 2 }); T('plinth', 2, 18); T('plinth', 45, 19);
  for (const [x, t, wd] of [[3, '試衣間', 0.8], [12, '倉庫　員工專用', 1.2], [22, '警衛室', 0.8], [28, '員工通道', 0.9], [36, '大門', 0.6]]) T('sign', x, 20, { text: t, style: 'dark', r: 2, wide: wd });
  // 試衣間
  for (const x of [1, 2, 6, 7, 8]) T('booth', x, 21); T('mirror', 3, 25, { r: 2 }); T('mirror', 6, 25, { r: 2 }); T('bench', 2, 24, { r: 2 }); T('plinth', 5, 23);
  // 倉庫
  T('shelf', 10, 21); T('shelf', 17, 21); T('carton', 10, 24); T('carton', 11, 24); T('carton', 19, 23); T('carton', 12, 23); T('locker', 19, 24, { r: 2 });
  // 警衛室
  T('console', 24, 21, { id: 'cctv' }); T('desk', 21, 24, { r: 2, id: 'gdesk' }); T('locker', 26, 23, { r: 1 }); T('stool', 25, 23);
  // 員工通道：配電箱、貨梯
  T('fusebox', 34, 22, { id: 'brA', r: 1 }); T('elevator', 29, 25, { id: 'lift', r: 2 }); T('carton', 33, 24); T('carton', 28, 21); T('bucket', 28, 24);
  T('fusebox', 9, 23, { id: 'brB', r: 3 }); // 倉庫西牆上的另一個配電箱
  // 大門：櫥窗、鐵捲門
  T('shutter', 39, 25, { id: 'shutter', r: 2, dyn: true }); T('panel', 47, 22, { id: 'shutterSw', r: 1 }); T('window', 36, 25, { r: 2 }); T('window', 44, 25, { r: 2 }); T('plinth', 36, 23, { id: 'home1' }); T('plinth', 37, 24); T('plinth', 45, 23); T('plinth', 44, 24); T('bench', 35, 21);

  // 燈：打烊後只留幾盞。中庭兩盞、各區一盞小的
  w.lamp(18, 14.5, { kind: 'tube', color: '#e8e4d8', range: 7.5, flick: 1, group: 'atrium', power: 0.8 }); w.lamp(30, 14.5, { kind: 'tube', color: '#e8e4d8', range: 7.5, flick: 2, group: 'atrium', power: 0.8 });
  w.lamp(8.5, 4.5, { kind: 'bulb', color: '#ffd9a0', range: 5.5, flick: 1, power: 0.7, group: 'dept' }); w.lamp(24, 4.5, { kind: 'bulb', color: '#ffe2c0', range: 5.5, flick: 2, power: 0.7, group: 'dept' }); w.lamp(39, 4.5, { kind: 'bulb', color: '#ffd9a0', range: 5.5, flick: 3, power: 0.7, group: 'dept' });
  w.lamp(41, 14, { kind: 'bulb', color: '#fff0d0', range: 5, flick: 1, power: 0.6, group: 'dept' }); w.lamp(6, 14.5, { kind: 'bulb', color: '#ffd9a0', range: 5, flick: 2, power: 0.6, group: 'dept' });
  w.lamp(41, 21.2, { id: 'exitLamp', kind: 'exit', color: '#30ff80', range: 4, y: 1.44, power: 0.6, lum: 2.4, group: 'exit', pri: 1, pool: 0.05 }); w.lamp(24, 22.5, { kind: 'screen', color: '#9fc8e0', range: 4.5, y: 1.2, power: 0.8, lum: 5, group: 'guard' }); w.lamp(31, 22.6, { kind: 'bulb', color: '#ffd9a0', range: 4.5, flick: 3, power: 0.6, group: 'staff' });

  for (const [x, z] of [[23.5, 16.6], [24.5, 16.6], [25.5, 16.6], [22.5, 17.4], [26.5, 17.4], [24.5, 17.5]]) w.spot('spawn', x, z);
  // 假人站的地方（都在展示台上）：[x, z, 朝哪邊, 哪一種身體]
  for (const [x, z, f, c] of [[7.5, 1.5, 0, 'mq0'], [10.5, 1.5, 0, 'mq0'], [16.5, 2.5, -1.57, 'mq0'], [1.5, 4.5, 1.57, 'mq0'], [22.5, 1.5, 0, 'mq3'], [25.5, 1.5, 0, 'mq3'], [36.5, 1.5, 0, 'mq1'], [40.5, 1.5, 0, 'mq1'], [46.5, 5.5, -1.57, 'mq1'], [11.5, 15.5, 3.14, 'mq0'], [16.5, 17.5, 3.14, 'mq2'], [32.5, 17.5, 3.14, 'mq2'], [29.5, 11.5, 0, 'mq1'], [46.5, 11.5, -1.57, 'mq0'], [35.5, 17.5, 1.57, 'mq2'], [2.5, 18.5, 0, 'mq1'], [45.5, 19.5, -1.57, 'mq0'], [5.5, 23.5, 3.14, 'mq0'], [37.5, 24.5, 3.14, 'mq0'], [45.5, 23.5, 3.14, 'mq1'], [44.5, 24.5, 3.14, 'mq3']]) (w.spots.mq ||= []).push({ x, z, face: f, char: c });
  for (const [x, z] of [[8, 9.5], [24, 9.5], [40, 9.5], [8, 18.5], [24, 18.5], [40, 18.5], [8, 5], [24, 5], [39, 5], [6, 14], [24, 15], [41, 14], [4.5, 22.5], [15, 22.5], [24, 23], [31, 22.5], [41, 22.5]]) w.spot('patrol', x, z);
  return w.finish();
}
