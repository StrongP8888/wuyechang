// 《坑底》的地圖：廢棄的「昇福坑」。左上角是坑口的籠子間（交礦、充電、領礦燈），往右是主坑道，底下接一坑和二坑；最右邊是炸藥庫和一條往下的斜坑。斜坑被落盤堵住，炸開之後才到得了三坑；再往右下是坑底。
import { World } from '../core/world.js';

export function mine() {
  const w = new World(52, 28, { name: '昇福坑' }), Z = (id, o) => w.zone(id, o), T = (k, x, z, o) => w.thing(k, x, z, o);
  Z('cage', { name: '籠子間', floor: 'concrete', wall: 'timber', litter: 0.2 }); Z('drift', { name: '主坑道', floor: 'gravel', wall: 'rock', litter: 0.22 }); Z('s1', { name: '一坑', floor: 'rock', wall: 'rock', litter: 0.3 }); Z('s2', { name: '二坑', floor: 'rock', wall: 'rock', litter: 0.3 });
  Z('mag', { name: '炸藥庫', floor: 'concrete', wall: 'bare', litter: 0.1 }); Z('inc', { name: '斜坑', floor: 'gravel', wall: 'rock', litter: 0.3 }); Z('s3', { name: '三坑', floor: 'rock', wall: 'rock', litter: 0.34 }); Z('wet', { name: '積水坑道', floor: 'dirt', wall: 'rock', litter: 0.2 }); Z('pit', { name: '坑底', floor: 'rock', wall: 'rock', litter: 0.4 });

  w.room('cage', 2, 2, 8, 5, 'cage', '籠子間'); w.rect(10, 4, 30, 2, 'drift'); w.room('s1', 14, 8, 9, 6, 's1', '一坑'); w.rect(17, 6, 2, 2, 's1'); w.room('s2', 27, 8, 10, 7, 's2', '二坑'); w.rect(31, 6, 2, 2, 's2');
  w.room('mag', 41, 2, 6, 4, 'mag', '炸藥庫'); w.door(40, 4, { id: 'dMag' }); w.rect(38, 6, 2, 12, 'inc'); w.room('s3', 26, 18, 12, 7, 's3', '三坑'); w.rect(36, 16, 2, 2, 'inc');
  w.rect(12, 15, 14, 2, 'wet'); w.rect(17, 14, 2, 1, 'wet'); w.rect(24, 17, 2, 2, 'wet'); w.room('pit', 42, 18, 8, 8, 'pit', '坑底'); w.rect(38, 21, 4, 2, 'pit');

  // 籠子間：籠子（升降機）、礦斗、充電架、礦燈箱
  T('elevator', 3, 1, { id: 'cage' }); T('hopper', 7, 2, { id: 'hopper' }); T('charger', 1, 4, { id: 'charger', r: 3 }); T('lampbox', 2, 6, { id: 'lampbox' }); T('barrel', 9, 6); T('toolbox', 5, 6); T('sign', 6, 1, { text: '昇福坑　出坑先點名', style: 'wood', wide: 1.5 });
  // 主坑道：軌道、礦車、支架
  for (const x of [11, 15, 20, 24, 29, 34]) T('rail', x, 5); T('cart', 13, 4, { r: 1 }); T('cart', 26, 4, { r: 1 }); for (const x of [16, 22, 28, 36]) T('timber', x, 4); T('rubble', 21, 5); T('rubble', 33, 4);
  // 一坑、二坑：礦脈在岩壁上
  for (const [x, z, r] of [[15, 7, 0], [21, 7, 0], [13, 11, 3], [23, 10, 1], [16, 14, 2]]) T('vein', x, z, { r, ore: 3 }); T('timber', 18, 10); T('rubble', 15, 12); T('rubble', 20, 9); T('cart', 21, 12); T('nest', 22, 13);
  for (const [x, z, r] of [[28, 7, 0], [35, 7, 0], [26, 11, 3], [37, 12, 1], [30, 15, 2], [34, 15, 2]]) T('vein', x, z, { r, ore: 3 }); T('timber', 30, 11); T('timber', 34, 10); T('rubble', 28, 13); T('rubble', 36, 9); T('barrel', 27, 8); T('nest', 36, 14);
  // 炸藥庫
  T('dynbox', 46, 2, { id: 'dynbox' }); T('dynbox', 45, 2); T('shelf', 42, 5, { r: 2 }); T('barrel', 41, 2); T('sign', 43, 1, { text: '火藥　嚴禁煙火', style: 'red', wide: 1.2 });
  // 斜坑：中段被落盤堵住
  T('rockfall', 38, 13, { id: 'fall', dyn: true }); T('rockfall', 17, 14, { id: 'fall2', dyn: true }); T('rockfall', 40, 21, { id: 'fall3', r: 1, dyn: true }); // 三處落盤：斜坑（第二班炸開）、積水坑道口和坑底入口（第三班才通） T('timber', 38, 8); T('rubble', 39, 10); T('rubble', 38, 11); T('rubble', 39, 15);
  // 三坑：礦多，也有金
  for (const [x, z, r] of [[27, 17, 0], [33, 17, 0], [25, 21, 3], [29, 25, 2], [35, 25, 2]]) T('vein', x, z, { r, ore: 3 }); for (const [x, z, r] of [[25, 23, 3], [31, 25, 2]]) T('goldvein', x, z, { r, ore: 2 }); T('timber', 30, 21); T('timber', 34, 20); T('rubble', 28, 22); T('rubble', 33, 23); T('nest', 27, 24); T('nest', 36, 23); T('cart', 32, 19, { r: 1 });
  // 積水坑道
  for (const [x, z] of [[13, 15], [16, 16], [19, 15], [22, 16], [24, 15], [25, 18]]) T('puddle', x, z); T('timber', 21, 15); T('rubble', 14, 16);
  // 坑底：牠們的窩，整面都是金
  for (const [x, z, r] of [[43, 17, 0], [47, 17, 0], [50, 20, 1], [50, 23, 1], [45, 26, 2], [48, 26, 2]]) T('goldvein', x, z, { r, ore: 2 }); for (const [x, z] of [[43, 19], [48, 19], [46, 22], [43, 24], [49, 25], [45, 20]]) T('nest', x, z); T('rubble', 44, 22); T('rubble', 47, 24); T('timber', 46, 24);

  // 燈：只有籠子間有電。坑裡全黑
  w.lamp(5.5, 4, { kind: 'bulb', color: '#ffd9a0', range: 7.5, flick: 1, power: 0.9, group: 'cage' }); w.lamp(9, 5.2, { kind: 'bulb', color: '#ffd9a0', range: 5, flick: 2, power: 0.7, group: 'cage' }); w.lamp(43.5, 3.5, { kind: 'red', color: '#ff5a40', range: 4.5, y: 1.4, power: 0.6, lum: 4, group: 'mag' });
  for (let i = 0; i < 10; i++) w.lamp(-20, -20, { id: 'lant' + i, kind: 'none', color: '#ffc27a', range: 6, y: 0.3, power: 0.95, lum: 5, flick: 4, on: false, group: 'lant', pri: 1, mov: true, pool: 0.07 }); // 礦燈：先備好十盞，放到地上才亮

  for (const [x, z] of [[4.5, 3.6], [5.5, 4.4], [6.5, 3.6], [3.5, 4.6], [7.5, 4.6], [5.5, 5.4]]) w.spot('spawn', x, z);
  // 牠們待的地方：每一區的暗角。[x, z, 哪一章開始有（0 起）]
  for (const [x, z, c] of [[20.5, 12.5, 0], [15.5, 9.5, 0], [35.5, 13.5, 0], [28.5, 9.5, 0], [38.5, 9.5, 0], [27.5, 23.5, 1], [36.5, 22.5, 1], [31.5, 20.5, 1], [13.5, 15.5, 1], [38.5, 16.5, 1], [44.5, 19.5, 2], [48.5, 24.5, 2], [46.5, 22.5, 2], [43.5, 24.5, 2]]) (w.spots.den ||= []).push({ x, z, ch: c });
  for (const [x, z] of [[12, 4.5], [20, 4.5], [30, 4.5], [38, 5], [18, 10.5], [32, 11], [38.5, 10], [32, 21], [20, 15.5], [46, 22], [39.5, 21.5]]) w.spot('patrol', x, z);
  return w.finish();
}
