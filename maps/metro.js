// 《末班車》的地圖：捷運「崙頂站」，末班車停在月台邊。最上面一排是列車（四節車廂＋駕駛室），中間是月台，往下是穿堂層和一排小房間（站務室、機房、廁所、超商、出口、備品室）。
import { World } from '../core/world.js';

export function metro() {
  const w = new World(64, 22, { name: '崙頂站' }), Z = (id, o) => w.zone(id, o), T = (k, x, z, o) => w.thing(k, x, z, o);
  Z('car', { name: '車廂', floor: 'train', wall: 'train', litter: 0.2, door: '#8a9296' }); Z('plat', { name: '月台', floor: 'plat', wall: 'metro', litter: 0.12 }); Z('conc', { name: '穿堂層', floor: 'metro', wall: 'metro', litter: 0.1 });
  Z('office', { name: '站務室', floor: 'tile', wall: 'office', litter: 0.14 }); Z('mech', { name: '機房', floor: 'concrete', wall: 'bare', litter: 0.2 }); Z('wc', { name: '廁所', floor: 'tilew', wall: 'hospt', litter: 0.05 }); Z('shop', { name: '超商', floor: 'tile', wall: 'metro', litter: 0.3 }); Z('exit', { name: '一號出口', floor: 'plat', wall: 'metro', litter: 0.2 });

  // 列車：四節車廂，車廂之間有貫通門；每節兩扇車門開向月台（沒電的時候打不開）
  const cars = [2, 16, 30, 44];
  cars.forEach((x0, k) => { w.room('car' + k, x0, 1, 13, 3, 'car', `${['一', '二', '三', '四'][k]}號車廂`); w.door(x0 + 13, 2, { id: 'g' + k, gang: 1 }); for (const dx of [3, 9]) w.door(x0 + dx, 4, { locked: true, train: 1 }); });
  w.room('cab', 58, 1, 4, 3, 'car', '駕駛室');
  w.room('plat', 1, 5, 62, 4, 'plat', '月台'); w.rect(10, 9, 2, 1, 'plat').rect(31, 9, 2, 1, 'plat').rect(52, 9, 2, 1, 'plat');
  w.room('conc', 1, 10, 62, 6, 'conc', '穿堂層');
  w.room('office', 1, 17, 9, 4, 'office', '站務室'); w.door(5, 16); w.room('mech', 11, 17, 8, 4, 'mech', '機房'); w.door(15, 16); w.room('wc', 20, 17, 7, 4, 'wc', '廁所'); w.door(23, 16);
  w.room('shop', 28, 17, 11, 4, 'shop', '超商'); w.door(33, 16); w.room('exit', 44, 17, 8, 4, 'exit', '一號出口'); w.rect(47, 16, 2, 1, 'exit'); w.room('store', 54, 17, 8, 4, 'mech', '備品室'); w.door(58, 16);

  // 車廂裡：靠北一排座椅，地上有行李和沒人收的東西
  cars.forEach((x0, k) => { for (const dx of [0, 5, 10]) T('seat', x0 + dx, 1); T('window', x0 + 1, 0); T('window', x0 + 6, 0); T('window', x0 + 10, 0); T('ad', x0 + 5, 4, { r: 2 }); T('bag', x0 + 8, 3 - (k & 1)); if (k) T('body', x0 + 7 + (k & 1), 2, { r: 1 }); T('sign', x0 + 12, 0, { text: `${k + 1} 車`, style: 'dark', wide: 0.5 }); });
  T('bag', 12, 2); T('bag', 39, 3); T('bag', 52, 1 + 1);
  T('console', 59, 1, { id: 'cabDesk' }); T('window', 60, 0); T('sign', 58, 0, { text: '駕駛室', style: 'dark', wide: 0.7 });
  // 月台：柱子、長椅、販賣機、垃圾桶、站名牌
  for (const x of [7, 19, 27, 39, 47, 59]) T('pillar', x, 7); for (const x of [14, 34, 54]) T('bench', x, 8, { r: 2 }); T('vending', 23, 8, { r: 2 }); T('vending', 43, 8, { r: 2 }); for (const x of [5, 29, 50]) T('bin', x, 8);
  for (const [x, t] of [[3, '崙頂'], [20, '往 南勢角'], [37, '崙頂'], [57, '末班車 00:12']]) T('sign', x, 9, { text: t, style: 'blue', r: 2, wide: 1.4, glow: 0.25 }); T('ad', 15, 9, { r: 2 }); T('ad', 45, 9, { r: 2 }); T('body', 25, 6); T('body', 41, 5, { r: 1 }); T('bag', 33, 6); T('bag', 9, 6); T('bag', 56, 6);
  // 穿堂層：驗票閘門、售票機、詢問處、柱子
  for (const x of [26, 28, 30, 34, 36]) T('turnstile', x, 12); T('counter', 38, 12); T('counter', 39, 12); T('vending', 18, 10); T('vending', 19, 10); T('vending', 44, 10); for (const [x, z] of [[14, 13], [24, 14], [42, 13], [56, 13]]) T('pillar', x, z);
  T('bench', 4, 10); T('bench', 58, 10); T('bin', 8, 15); T('bin', 41, 15); T('bag', 21, 13); T('bag', 47, 12); T('body', 32, 14, { r: 1 }); T('body', 10, 12); T('ad', 25, 9); T('ad', 38, 9); T('ad', 58, 9);
  // 門牌掛在穿堂層的南牆上、面朝北
  for (const [x, t, wd] of [[3, '站務室', 0.8], [13, '機房　閒人勿進', 1.2], [21, '廁所', 0.6], [30, '超商', 0.6], [45, '出口 1　崙頂街', 1.3], [56, '備品室', 0.8]]) T('sign', x, 16, { text: t, style: 'dark', r: 2, wide: wd });
  // 站務室
  T('desk', 2, 17, { id: 'keyDesk' }); T('desk', 6, 17); T('cabinet', 1, 20, { r: 2 }); T('cabinet', 2, 20, { r: 2 }); T('locker', 9, 19, { r: 1 }); T('locker', 9, 20, { r: 1 }); T('stool', 4, 19);
  // 機房
  T('generator', 11, 17); T('generator', 17, 17); T('fusebox', 19, 18, { id: 'breaker', r: 1 }); T('shelf', 11, 20, { r: 2 }); T('toolbox', 14, 20); T('bucket', 17, 20);
  // 廁所
  for (const x of [20, 21, 22]) T('stall', x, 17); T('sink', 26, 18, { r: 1 }); T('sink', 26, 19, { r: 1 }); T('bucket', 25, 20); T('puddle', 23, 19); T('puddle', 24, 20);
  // 超商
  T('shelf', 28, 17); T('shelf', 31, 19); T('shelf', 34, 19); T('counter', 37, 19); T('counter', 38, 19); T('vending', 38, 17); T('vending', 37, 17); T('cabinet', 28, 20, { r: 2 }); T('glass', 32, 18); T('glass', 35, 18); T('bag', 30, 20);
  // 出口：鐵捲門和它的開關
  T('shutter', 46, 21, { id: 'shutter', r: 2, dyn: true }); T('panel', 52, 19, { id: 'shutterSw', r: 1 }); T('bin', 44, 20); T('body', 50, 17);
  // 備品室
  T('shelf', 54, 17); T('shelf', 59, 17); T('locker', 61, 19, { r: 1 }); T('locker', 61, 20, { r: 1 }); T('cabinet', 54, 20, { r: 2 }); T('toolbox', 56, 20); T('bucket', 61, 17);

  // 燈：車廂的日光燈一閃一閃，月台只剩緊急照明，穿堂層幾盞還亮著
  cars.forEach((x0, k) => { w.lamp(x0 + 3.5, 2.5, { kind: 'tube', color: '#d8e8f0', range: 6, flick: [2, 3, 2, 3][k], group: 'train', power: 0.9 }); w.lamp(x0 + 9.5, 2.5, { kind: 'tube', color: '#d8e8f0', range: 6, flick: [3, 2, 3, 2][k], group: 'train', power: 0.9 }); });
  w.lamp(60, 2.5, { kind: 'red', color: '#ff5a40', range: 4.5, y: 1.4, power: 0.7, lum: 4, group: 'cab' });
  for (const x of [8, 24, 40, 56]) w.lamp(x + 0.5, 6.6, { kind: 'tube', color: '#cfe0e8', range: 8, flick: x === 24 ? 3 : 1, group: 'plat', power: 0.7, rot: 0 });
  for (const x of [12, 32, 52]) w.lamp(x + 0.5, 13, { kind: 'tube', color: '#d6e2e6', range: 8, flick: x === 32 ? 2 : 1, group: 'conc', power: 0.75 });
  w.lamp(47.5, 19.2, { id: 'exitLamp', kind: 'exit', color: '#30ff80', range: 4.5, y: 1.44, power: 0.6, lum: 2.6, group: 'exit', pri: 1, pool: 0.05 }); w.lamp(14.5, 18.6, { kind: 'bulb', color: '#ffd9a0', range: 5, flick: 2, power: 0.8, group: 'mech' }); w.lamp(33, 18.6, { kind: 'tube', color: '#e8f0ff', range: 6, flick: 3, power: 0.8, group: 'shop' }); w.lamp(23, 18.5, { kind: 'bulb', color: '#ffe2b8', range: 4.5, flick: 2, power: 0.7, group: 'wc' });

  // 出生點：第一章在最後一節車廂；之後在月台、在出口
  for (const [x, z] of [[4.5, 2.5], [5.5, 3.3], [6.5, 2.5], [3.5, 3.3], [7.5, 3.3], [8.5, 2.5]]) w.spot('spawn', x, z);
  for (const [x, z] of [[52.5, 6.5], [53.5, 7.5], [51.5, 7.5], [54.5, 6.5], [50.5, 6.5], [55.5, 7.5]]) w.spot('spawnP', x, z);
  for (const [x, z] of [[46.5, 18.5], [48.5, 18.5], [47.5, 19.4], [45.5, 19.4], [49.5, 19.4], [50.5, 18.5]]) w.spot('spawnE', x, z);
  // 感染者從哪裡冒出來：車廂深處、月台兩頭、穿堂層兩頭、廁所、超商
  for (const [x, z] of [[20.5, 2.5], [34.5, 2.5], [48.5, 2.5], [2.5, 6.5], [61.5, 6.5], [2.5, 13], [61.5, 13], [21.5, 19.5], [29.5, 18.5], [59.5, 19.5], [16.5, 19.5], [3.5, 19]]) w.spot('zin', x, z);
  for (const [x, z] of [[6, 6.5], [18, 6.5], [30, 6.5], [42, 6.5], [56, 6.5], [8, 13], [20, 12], [32, 11], [46, 13], [58, 14], [5, 18.5], [14, 19], [24, 19], [33, 18.5], [48, 18.5], [58, 19]]) w.spot('patrol', x, z);
  return w.finish();
}
