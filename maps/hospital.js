// 《噤聲》的地圖：安和療養院 B 棟三樓。兩條橫向走廊＋四條直向走廊圍成好幾個圈（被追的時候有路可繞），房間在外圈和中間。
import { World } from '../core/world.js';

export function hospital() {
  const w = new World(46, 23, { name: '安和療養院 B 棟三樓' });
  const Z = (id, o) => w.zone(id, o);
  Z('hall', { name: '走廊', floor: 'tileg', wall: 'hosp', litter: 0.16, door: '#8d8a72' }); Z('lobby', { name: '電梯廳', floor: 'terrazzo', wall: 'hosp', litter: 0.1 }); Z('ward', { name: '病房', floor: 'tile', wall: 'hospw', litter: 0.1 });
  Z('op', { name: '手術室', floor: 'tilew', wall: 'hospt', litter: 0.05 }); Z('pharm', { name: '藥局', floor: 'check', wall: 'hospw', litter: 0.14 }); Z('morgue', { name: '太平間', floor: 'tiled', wall: 'steel', litter: 0.03 });
  Z('store', { name: '被服室', floor: 'concrete', wall: 'bare', litter: 0.18 }); Z('nurse', { name: '護理站', floor: 'tile', wall: 'hosp', litter: 0.2 }); Z('rec', { name: '病歷室', floor: 'woodd', wall: 'office', litter: 0.3 });
  Z('gen', { name: '機房', floor: 'concrete', wall: 'bare', litter: 0.1 }); Z('lounge', { name: '日光室', floor: 'terrazzo', wall: 'hosp', litter: 0.14 }); Z('wc', { name: '廁所', floor: 'tilew', wall: 'hospt', litter: 0.04 });
  Z('stair', { name: '樓梯間', floor: 'concrete', wall: 'bare', litter: 0.08 }); Z('office', { name: '院長室', floor: 'wood', wall: 'office', litter: 0.12 }); Z('treat', { name: '治療室', floor: 'tilew', wall: 'hospw', litter: 0.08 });

  // 走廊
  w.rect(1, 6, 44, 2, 'hall').rect(1, 14, 44, 2, 'hall'); for (const x of [1, 12, 26, 37]) w.rect(x, 6, 2, 10, 'hall');
  // 北排
  w.room('lobby', 1, 1, 6, 4, 'lobby', '電梯廳'); w.room('w301', 8, 1, 6, 4, 'ward', '301 病房'); w.room('w302', 15, 1, 6, 4, 'ward', '302 病房'); w.room('op', 22, 1, 8, 4, 'op', '手術室'); w.room('pharm', 31, 1, 6, 4, 'pharm', '藥局'); w.room('morgue', 38, 1, 7, 4, 'morgue', '太平間');
  // 中間
  w.room('store', 4, 9, 7, 4, 'store', '被服室'); w.room('nurse', 15, 9, 10, 4, 'nurse', '護理站'); w.room('rec', 29, 9, 7, 4, 'rec', '病歷室'); w.room('gen', 40, 9, 5, 4, 'gen', '機房');
  // 南排
  w.room('w303', 1, 17, 6, 5, 'ward', '303 病房'); w.room('w304', 8, 17, 6, 5, 'ward', '304 病房'); w.room('lounge', 15, 17, 6, 5, 'lounge', '日光室'); w.room('wc', 22, 17, 5, 5, 'wc', '廁所'); w.room('stair', 28, 17, 4, 5, 'stair', '樓梯間'); w.room('office', 33, 17, 6, 5, 'office', '院長室'); w.room('treat', 40, 17, 5, 5, 'treat', '治療室');
  // 沒有門的開口
  w.rect(3, 5, 2, 1, 'lobby'); w.rect(15, 8, 10, 1, 'hall'); w.rect(15, 13, 10, 1, 'hall'); w.rect(17, 16, 2, 1, 'lounge'); // 護理站四周是開放的，用櫃檯圍起來
  // 門
  for (const [x, z, id] of [[10, 5], [17, 5], [25, 5], [26, 5], [33, 5], [41, 5, 'dMorgue'], [14, 3], [30, 2], [7, 8], [7, 13], [14, 11], [25, 11], [32, 8], [32, 13], [39, 11, 'dGen'], [3, 16], [10, 16], [7, 19], [24, 16], [42, 16]]) w.door(x, z, id ? { id } : {});
  w.door(29, 16, { id: 'dStair', locked: true, color: '#5a5f58' }); w.door(35, 16, { id: 'dOffice', locked: true, color: '#4a2f20' });

  const T = (k, x, z, o) => (o?.hidden ? null : w.thing(k, x, z, o));
  // 電梯廳
  T('elevator', 3, 0, { id: 'lift' }); T('sign', 1, 0, { text: '三樓', style: 'plate', wide: 0.6 }); T('bench', 1, 1); T('vending', 6, 1, { id: 'vend' }); T('sign', 5, 0, { text: '夜間請保持安靜', style: 'paper', wide: 1.0, tall: 0.26 }); T('wheelchair', 6, 4);
  // 病房
  const ward = (x, z, n, flip) => { T('bed', x, z); T('bed', x + 3, z); T('bed', x + 5, z); T('cabinet', x + 1, z); T('locker', flip ? x : x + 5, z + (w.byId['w' + n].h - 1), { r: 2 }); T('sign', x + (z > 10 ? 1 : 2), z - 1, { text: n + ' 病房', wide: 0.8 }); };
  ward(8, 1, 301, false); ward(15, 1, 302, true); ward(1, 17, 303, true); ward(8, 17, 304, false);
  T('ivstand', 12, 3); T('wheelchair', 9, 4); T('ivstand', 19, 3); T('bucket', 16, 3); T('ivstand', 10, 20); T('wheelchair', 5, 20); T('glass', 3, 20); T('puddle', 12, 21);
  // 手術室
  T('optable', 25, 2, { r: 1 }); T('shelf', 22, 1); T('cabinet', 29, 1); T('gurney', 28, 3); T('bucket', 23, 3); T('sink', 22, 4, { r: 3 }); T('ivstand', 27, 1); T('sign', 24, 0, { text: '手術室', wide: 0.8 });
  // 藥局
  T('shelf', 31, 1); T('shelf', 34, 1); T('shelf', 32, 3); T('cabinet', 36, 1); T('counter', 36, 3); T('counter', 36, 4); T('sign', 33, 0, { text: '藥局', wide: 0.6 }); T('glass', 34, 4);
  // 太平間
  for (let x = 38; x <= 44; x++) T('morgue', x, 1, x === 41 ? { id: 'crypt' } : {}); T('gurney', 39, 3, { r: 1 }); T('gurney', 43, 3); T('puddle', 41, 3);
  // 被服室
  T('shelf', 4, 9); T('shelf', 8, 9); T('cabinet', 10, 9); T('shelf', 5, 11); T('locker', 4, 12, { r: 2 }); T('bucket', 9, 12); T('locker', 10, 12, { r: 2 });
  // 護理站（中間的櫃檯圍成一圈）
  for (const x of [15, 16, 17, 18, 21, 22, 23, 24]) { T('counter', x, 9, { r: 2 }); T('counter', x, 12); } T('desk', 16, 10, { id: 'nurseDesk' }); T('desk', 22, 11, { id: 'console', r: 2 }); T('cabinet', 15, 10, { r: 3 }); T('cabinet', 24, 10, { r: 1 });
  // 病歷室
  T('shelf', 29, 9); T('shelf', 33, 9); T('cabinet', 35, 9); T('shelf', 30, 11); T('shelf', 34, 11); T('desk', 29, 12, { r: 2 }); T('sign', 31, 8, { text: '病歷室', wide: 0.8, hidden: true });
  // 機房
  T('generator', 42, 9, { id: 'gen' }); T('fusebox', 41, 8, { id: 'fuse' }); T('cabinet', 44, 9); T('bucket', 41, 12); T('locker', 44, 12, { r: 2 });
  // 日光室
  T('bench', 15, 17); T('vending', 20, 17); T('desk', 16, 19, { r: 0 }); T('bench', 19, 21, { r: 2 }); T('wheelchair', 20, 20); T('locker', 15, 21, { r: 2 }); T('sign', 18, 16, { text: '日光室', wide: 0.8, hidden: true });
  // 廁所
  T('stall', 22, 17); T('stall', 23, 17); T('stall', 25, 17); T('stall', 26, 17); T('sink', 22, 20, { r: 3 }); T('sink', 22, 21, { r: 3 }); T('bucket', 26, 21); T('puddle', 24, 19); T('puddle', 25, 20); T('mirror', 21, 20, { r: 3, hidden: true });
  // 樓梯間（第二、三章的出口）
  T('stairs', 30, 18, { id: 'steps' }); T('locker', 28, 21, { r: 2 });
  // 院長室
  T('desk', 35, 19, { id: 'bossDesk' }); T('shelf', 33, 17); T('shelf', 37, 17); T('bench', 33, 21, { r: 2 }); T('cabinet', 38, 21, { r: 2, id: 'safe' }); T('clock', 36, 16, { hidden: true }); T('wardrobe', 37, 21, { r: 2, hidden: true });
  // 治療室
  T('gurney', 41, 18); T('shelf', 43, 17); T('cabinet', 40, 17); T('locker', 44, 21, { r: 2 }); T('wheelchair', 43, 20); T('ivstand', 42, 19);
  // 走廊上的東西：擋路的推床、會發出聲音的雜物
  T('gurney', 9, 7, { r: 1 }); T('wheelchair', 21, 6); T('ivstand', 16, 7); T('glass', 30, 6); T('glass', 31, 7); T('bucket', 44, 6); T('bench', 40, 14); T('glass', 5, 15); T('glass', 22, 14); T('puddle', 34, 15); T('gurney', 26, 9); T('ivstand', 2, 11); T('wheelchair', 38, 12); T('glass', 13, 10); T('bench', 4, 14, { hidden: true });
  T('sign', 40, 0, { text: '太平間', wide: 0.8 }); T('sign', 42, 8, { text: '機房', wide: 0.6 }); T('sign', 34, 16, { text: '院長室', wide: 0.8, hidden: true }); T('sign', 5, 8, { text: '被服室', wide: 0.8 }); T('sign', 30, 8, { text: '病歷室', wide: 0.8 });
  T('board', 8, 8, { style: 'cork', text: ['值班表'] }); T('board', 33, 13, { style: 'cork', text: ['探病時間'] }); T('clock', 20, 5, { hidden: true });

  // 燈。停電時只剩紅色的緊急照明和販賣機；修好電之後走廊的日光燈才會亮（一半是壞的）
  const tube = (x, z, o) => w.lamp(x, z, { kind: 'tube', color: '#cfe6ee', range: 8, on: false, group: 'main', ...o });
  for (const [x, f] of [[6, 2], [17, 0], [28, 3], [34, 2], [43, 0]]) tube(x, 7, { flick: f }); for (const [x, f] of [[6, 0], [16, 3], [23, 2], [33, 0], [42, 2]]) tube(x, 15, { flick: f });
  tube(20, 11, { flick: 1, rot: 1 }); tube(26, 3, { flick: 2, color: '#e6f2f0' }); tube(42, 3, { flick: 3, color: '#b8d8e6' }); tube(4, 3, { flick: 1 }); tube(36, 19, { flick: 1, color: '#f0dcb0' }); tube(42, 11, { flick: 2 });
  for (const [x, z] of [[2, 6.2], [13, 6.2], [27, 6.2], [38, 6.2], [2, 15.8], [13, 15.8], [27, 15.8], [38, 15.8]]) w.lamp(x, z, { kind: 'red', color: '#ff2a18', range: 5.5, y: 1.42, power: 0.75, flick: 1, lum: 5, group: 'emer', pri: 1, pool: 0.07 });
  w.lamp(6.3, 1.8, { kind: 'screen', color: '#8fe0f0', range: 4.5, y: 1.2, power: 0.7, flick: 1, lum: 3.5, group: 'vend', pri: 2 }); w.lamp(20.3, 17.8, { kind: 'screen', color: '#8fe0f0', range: 4.5, y: 1.2, power: 0.7, flick: 2, lum: 3.5, group: 'vend', pri: 2 });
  w.lamp(30, 16.9, { kind: 'exit', color: '#30ff80', range: 3.5, y: 1.46, power: 0.6, lum: 2.5, group: 'exit', pri: 1, pool: 0.05 });

  // 出生點、怪物的巡邏點
  for (const [x, z] of [[2.5, 2.5], [3.5, 3.5], [4.5, 2.5], [5.5, 3.5], [2.5, 3.8], [4.5, 3.8]]) w.spot('spawn', x, z);
  w.spot('monster', 41.5, 3.5);
  for (const [x, z] of [[2, 7], [13, 7], [20, 7], [27, 7], [38, 7], [44, 7], [2, 15], [13, 15], [20, 15], [27, 15], [38, 15], [44, 15], [2, 11], [13, 11], [27, 11], [38, 11], [20, 10.5], [11, 3], [18, 3], [26, 3.5], [33.5, 4], [41, 3.5], [7.5, 11], [32, 10.5], [41, 11], [4, 19.5], [11, 19.5], [18, 19.5], [24, 19], [42, 19.5], [4, 3]]) w.spot('patrol', x, z);
  return w.finish();
}
