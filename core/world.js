// 格子地圖：一格 1 公尺。規則用的東西都在這裡（碰撞、視線、尋路、聲音怎麼繞過牆、門），不碰畫面，Node 測試也能跑。
// 座標：x 往右、z 往下（畫面下方＝南＝鏡頭這一側）。格子 (cx, cz) 佔 [cx, cx+1) × [cz, cz+1)。
import { clamp } from './util.js';

export const VOID = 0, FLOOR = 1, WALL = 2, DOOR = 3;
const SQ2 = Math.SQRT2;

// 佈景物件的規則面：w × d 是佔幾格（r = 0 時，x 方向 × z 方向），solid：0 不擋路｜1 矮的（擋路，不擋視線）｜2 高的（擋路也擋視線）
// hide 可以躲幾個人｜search 可以翻找｜rattle 走路撞到會發出多大的聲音（公尺）｜wall 掛在牆上、不佔格子
export const KINDS = {
  // 療養院
  bed: { w: 1, d: 2, solid: 1, hide: 1 }, locker: { w: 1, d: 1, solid: 2, hide: 1 }, cabinet: { w: 1, d: 1, solid: 2, search: 1 }, shelf: { w: 2, d: 1, solid: 2, search: 1 },
  desk: { w: 2, d: 1, solid: 1, search: 1 }, counter: { w: 1, d: 1, solid: 1 }, gurney: { w: 1, d: 2, solid: 1 }, optable: { w: 1, d: 2, solid: 1 }, morgue: { w: 1, d: 1, solid: 2 },
  generator: { w: 2, d: 1, solid: 2 }, bench: { w: 2, d: 1, solid: 1 }, vending: { w: 1, d: 1, solid: 2 }, sink: { w: 1, d: 1, solid: 1 }, stall: { w: 1, d: 1, solid: 2, hide: 1 },
  wheelchair: { w: 1, d: 1, solid: 0, rattle: 6 }, ivstand: { w: 1, d: 1, solid: 0, rattle: 5 }, bucket: { w: 1, d: 1, solid: 0, rattle: 6 }, glass: { w: 1, d: 1, solid: 0, crunch: 7 }, puddle: { w: 1, d: 1, solid: 0, splash: 4.5 },
  fusebox: { w: 1, d: 1, wall: 1 }, phone: { w: 1, d: 1, wall: 1 }, sign: { w: 1, d: 1, wall: 1 }, board: { w: 3, d: 1, wall: 1 }, window: { w: 2, d: 1, wall: 1 }, elevator: { w: 2, d: 1, wall: 1 }, exit: { w: 2, d: 1, wall: 1 }, clock: { w: 1, d: 1, wall: 1 }, couplet: { w: 1, d: 1, wall: 1 }, mirror: { w: 1, d: 1, wall: 1 },
  // 古厝
  altar: { w: 3, d: 1, solid: 1 }, table8: { w: 2, d: 2, solid: 1, hide: 2 }, canopy: { w: 2, d: 2, solid: 2, hide: 1 }, wardrobe: { w: 2, d: 1, solid: 2, hide: 1 }, chest: { w: 1, d: 1, solid: 1, search: 1 },
  stove: { w: 2, d: 1, solid: 1 }, jar: { w: 1, d: 1, solid: 1 }, well: { w: 2, d: 2, solid: 1 }, mill: { w: 1, d: 1, solid: 1 }, bamboo: { w: 1, d: 1, solid: 2 }, effigy: { w: 1, d: 1, solid: 1 }, brazier: { w: 1, d: 1, solid: 1 },
  rack: { w: 2, d: 1, solid: 1 }, tree: { w: 1, d: 1, solid: 2 }, stool: { w: 1, d: 1, solid: 0, rattle: 5 }, toolbox: { w: 1, d: 1, solid: 1 },
  // 學校
  sdesk: { w: 1, d: 1, solid: 1 }, tdesk: { w: 2, d: 1, solid: 1, hide: 1 }, podium: { w: 1, d: 1, solid: 1 }, piano: { w: 2, d: 1, solid: 2 }, statue: { w: 1, d: 1, solid: 2 }, bell: { w: 1, d: 1, solid: 1 },
  stairs: { w: 2, d: 3, solid: 1 }, shoerack: { w: 2, d: 1, solid: 1 }, skeleton: { w: 1, d: 1, solid: 2 }, flagpole: { w: 1, d: 1, solid: 2 }, gate: { w: 3, d: 1, wall: 1 }, ballcart: { w: 1, d: 1, solid: 0, rattle: 6 }, hoop: { w: 1, d: 1, solid: 2 },
  // 捷運站（《末班車》）
  seat: { w: 3, d: 1, solid: 1 }, pillar: { w: 1, d: 1, solid: 2 }, turnstile: { w: 1, d: 1, solid: 1 }, bin: { w: 1, d: 1, solid: 1 }, console: { w: 2, d: 1, solid: 1 }, body: { w: 1, d: 2, solid: 0 }, bag: { w: 1, d: 1, solid: 0, rattle: 5 },
  shutter: { w: 4, d: 1, wall: 1 }, panel: { w: 1, d: 1, wall: 1 }, ad: { w: 2, d: 1, wall: 1 },
  // 百貨公司（《別眨眼》）
  clothes: { w: 2, d: 1, solid: 1 }, display: { w: 2, d: 1, solid: 2 }, plinth: { w: 1, d: 1, solid: 0 }, till: { w: 2, d: 1, solid: 1, search: 1 }, escalator: { w: 2, d: 4, solid: 1 }, booth: { w: 1, d: 1, solid: 2 }, jewelcase: { w: 2, d: 1, solid: 1 }, sofa: { w: 2, d: 1, solid: 1 }, carton: { w: 1, d: 1, solid: 1 },
  // 殯儀館（《守靈》）
  coffin: { w: 1, d: 2, solid: 1 }, footlamp: { w: 1, d: 1, solid: 0 }, wreath: { w: 1, d: 1, solid: 1 }, bowlstand: { w: 1, d: 1, solid: 1 }, photo: { w: 1, d: 1, solid: 1 }, xdoor: { w: 1, d: 1, wall: 1 }, burner: { w: 1, d: 1, solid: 1 },
  // 礦坑（《坑底》）
  vein: { w: 1, d: 1, wall: 1 }, goldvein: { w: 1, d: 1, wall: 1 }, rockfall: { w: 2, d: 1, solid: 2 }, hopper: { w: 2, d: 1, solid: 1 }, timber: { w: 1, d: 1, solid: 2 }, cart: { w: 1, d: 2, solid: 1 }, rail: { w: 4, d: 1, solid: 0 }, lampbox: { w: 1, d: 1, solid: 1 }, charger: { w: 1, d: 1, wall: 1 }, rubble: { w: 1, d: 1, solid: 0, crunch: 6 }, barrel: { w: 1, d: 1, solid: 1 }, dynbox: { w: 1, d: 1, solid: 1 }, nest: { w: 1, d: 1, solid: 0 },
  // 湖邊營地（《活口》）
  car: { w: 2, d: 4, solid: 1 }, boat: { w: 2, d: 3, solid: 1 }, water: { w: 4, d: 1, solid: 1 }, campfire: { w: 1, d: 1, solid: 1 }, logseat: { w: 2, d: 1, solid: 1 }, woodpile: { w: 2, d: 1, solid: 1 }, tent: { w: 2, d: 2, solid: 2, hide: 1 }, can: { w: 1, d: 1, solid: 0, rattle: 7 }, pine: { w: 1, d: 1, solid: 2 },
  // 高山測候所（《內鬼》）
  radio: { w: 2, d: 1, solid: 1 }, bunk: { w: 1, d: 2, solid: 1 }, mast: { w: 1, d: 1, solid: 2 }, gauge: { w: 1, d: 1, solid: 1 }, snowpile: { w: 1, d: 1, solid: 1 }, heater: { w: 1, d: 1, solid: 1 }, table: { w: 2, d: 2, solid: 1 }, fueltank: { w: 2, d: 1, solid: 2 }, medbed: { w: 1, d: 2, solid: 1 },
};

// 小型最小堆（尋路、聲音擴散用）
class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) { const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val); while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop(), n = k.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = lk; v[i] = lv; } return top; }
}

export class World {
  constructor(W, H, o = {}) {
    this.W = W; this.H = H; const N = W * H; this.N = N; this.name = o.name || '';
    this.t = new Uint8Array(N); // 地形
    this.zn = new Uint8Array(N); // 區域編號（地板材質、房間名）
    this.bk = new Uint8Array(N); // 物件擋路：0｜1 矮｜2 高
    this.dr = new Int16Array(N).fill(-1); // 這格是哪一扇門
    this.zones = [{ id: '', name: '', floor: 'none' }]; this.rooms = []; this.doors = []; this.things = []; this.lamps = []; this.spots = {}; this.byId = {};
    this._g = new Float32Array(N); this._from = new Int32Array(N); this._mark = new Uint32Array(N); this._stamp = 0; this._snd = new Float32Array(N); this._smark = new Uint32Array(N); this._sstamp = 0;
  }
  i(cx, cz) { return cz * this.W + cx; }
  inb(cx, cz) { return cx >= 0 && cz >= 0 && cx < this.W && cz < this.H; }

  // ───────── 蓋地圖 ─────────
  zone(id, o = {}) { let k = this.zones.findIndex(z => z.id === id); if (k < 0) { k = this.zones.length; this.zones.push({ id, name: '', floor: 'tile', wall: 'plain', out: false, ...o }); } else Object.assign(this.zones[k], o); return k; }
  // 挖一塊地板。zone 是區域 id
  rect(x, z, w, h, zone) { const k = this.zone(zone); for (let cz = z; cz < z + h; cz++) for (let cx = x; cx < x + w; cx++) if (this.inb(cx, cz)) { const i = this.i(cx, cz); this.t[i] = FLOOR; this.zn[i] = k; } return this; }
  // 房間＝一塊有名字的地板。之後可以用 room(id) 拿到它的範圍
  room(id, x, z, w, h, zone, name = '') { this.rect(x, z, w, h, zone); const r = { id, x, z, w, h, zone, name, cx: x + w / 2, cz: z + h / 2 }; this.rooms.push(r); this.byId[id] = r; return r; }
  wall(x, z, w = 1, h = 1) { for (let cz = z; cz < z + h; cz++) for (let cx = x; cx < x + w; cx++) if (this.inb(cx, cz)) { const i = this.i(cx, cz); this.t[i] = WALL; this.zn[i] = 0; } return this; }
  door(x, z, o = {}) { const i = this.i(x, z); this.t[i] = DOOR; const d = { i: this.doors.length, cx: x, cz: z, x: x + 0.5, z: z + 0.5, ax: 'h', open: 0, want: 0, hold: 0, locked: false, jam: 0, ...o }; this.dr[i] = d.i; this.doors.push(d); if (d.id) this.byId[d.id] = d; return d; }
  // 放一個物件。x、z 是它佔的範圍的左上角那一格；r 是轉幾個 90 度（0 正面朝南、1 朝西、2 朝北、3 朝東）
  thing(k, x, z, o = {}) {
    const K = KINDS[k]; if (!K) throw new Error('沒有這種物件：' + k); const r = (o.r || 0) & 3, w = r & 1 ? K.d : K.w, d = r & 1 ? K.w : K.d;
    const th = { i: this.things.length, k, cx: x, cz: z, w, d, r, x: x + w / 2, z: z + d / 2, solid: K.solid || 0, hide: K.hide || 0, search: K.search || 0, wall: K.wall || 0, in: [], loot: null, used: false, ...o, r };
    if (K.wall) { const len = r & 1 ? d : w; th.len = len; if (r === 0) { th.x = x + len / 2; th.z = z + 1; th.ux = th.x; th.uz = th.z + 0.5; } else if (r === 2) { th.x = x + len / 2; th.z = z; th.ux = th.x; th.uz = th.z - 0.5; } else if (r === 1) { th.x = x; th.z = z + len / 2; th.ux = th.x - 0.5; th.uz = th.z; } else { th.x = x + 1; th.z = z + len / 2; th.ux = th.x + 0.5; th.uz = th.z; } } else { th.ux = th.x; th.uz = th.z; } // ux／uz：人要站在哪附近才用得到它
    this.things.push(th); if (th.id) this.byId[th.id] = th; return th;
  }
  lamp(x, z, o = {}) { const l = { i: this.lamps.length, x, z, y: 2.3, color: '#cfe8ff', power: 1, range: 7, kind: 'tube', on: true, flick: 0, ...o }; this.lamps.push(l); if (l.id) this.byId[l.id] = l; return l; }
  spot(name, x, z) { (this.spots[name] ||= []).push({ x, z }); return this; }
  // 全部放完之後呼叫：補上牆、算門的方向、登記物件擋路
  finish() {
    const { W, H, t } = this;
    for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) { if (t[this.i(cx, cz)] !== VOID) continue; let near = false; for (let dz = -1; dz <= 1 && !near; dz++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, z = cz + dz; if (this.inb(x, z)) { const v = t[this.i(x, z)]; if (v === FLOOR || v === DOOR) { near = true; break; } } } if (near) t[this.i(cx, cz)] = WALL; }
    const tile = (x, z) => (this.inb(x, z) ? t[this.i(x, z)] : VOID);
    const open = v => v === FLOOR || v === DOOR; for (const d of this.doors) { d.ax = open(tile(d.cx, d.cz - 1)) && open(tile(d.cx, d.cz + 1)) && !(tile(d.cx, d.cz - 1) === DOOR) ? 'h' : 'v'; const [ax, az] = d.ax === 'h' ? [0, 1] : [1, 0], a = this.i(d.cx - ax, d.cz - az), b = this.i(d.cx + ax, d.cz + az); this.zn[this.i(d.cx, d.cz)] = this.zn[a] || this.zn[b]; d.za = this.zn[a]; d.zb = this.zn[b]; }
    for (const th of this.things) { if (th.wall) continue; for (let cz = th.cz; cz < th.cz + th.d; cz++) for (let cx = th.cx; cx < th.cx + th.w; cx++) { if (!this.inb(cx, cz)) throw new Error(`${th.k} 放到地圖外了 (${cx},${cz})`); const i = this.i(cx, cz); if (th.solid) { if (t[i] !== FLOOR) throw new Error(`${th.k} 放在不是地板的地方 (${cx},${cz})`); this.bk[i] = Math.max(this.bk[i], th.solid); } } }
    this.rm = new Int8Array(this.N).fill(-1); this.rooms.forEach((r, k) => { for (let cz = r.z; cz < r.z + r.h; cz++) for (let cx = r.x; cx < r.x + r.w; cx++) this.rm[this.i(cx, cz)] = k; });
    return this;
  }

  // ───────── 查詢 ─────────
  tile(cx, cz) { return this.inb(cx, cz) ? this.t[this.i(cx, cz)] : VOID; }
  zoneAt(x, z) { const cx = Math.floor(x), cz = Math.floor(z); return this.inb(cx, cz) ? this.zones[this.zn[this.i(cx, cz)]] : this.zones[0]; }
  roomAt(x, z) { const cx = Math.floor(x), cz = Math.floor(z); if (!this.inb(cx, cz)) return null; const k = this.rm[this.i(cx, cz)]; return k < 0 ? null : this.rooms[k]; }
  doorAt(cx, cz) { if (!this.inb(cx, cz)) return null; const k = this.dr[this.i(cx, cz)]; return k < 0 ? null : this.doors[k]; }
  // 走路會不會被擋：牆、物件、還沒開的門
  solid(cx, cz) { if (!this.inb(cx, cz)) return true; const i = this.i(cx, cz), v = this.t[i]; if (v === VOID || v === WALL) return true; if (this.bk[i]) return true; if (v === DOOR) { const d = this.doors[this.dr[i]]; return d.open < 0.55; } return false; }
  // 規劃路線時能不能走：沒鎖的門當作能走（走到就會開）
  pass(cx, cz) { if (!this.inb(cx, cz)) return false; const i = this.i(cx, cz), v = this.t[i]; if (v === VOID || v === WALL || this.bk[i]) return false; if (v === DOOR) { const d = this.doors[this.dr[i]]; return !d.locked; } return true; }
  // 擋不擋視線（手電筒照不照得到、看不看得見）
  opaque(cx, cz) { if (!this.inb(cx, cz)) return true; const i = this.i(cx, cz), v = this.t[i]; if (v === VOID || v === WALL) return true; if (this.bk[i] === 2) return true; if (v === DOOR) return this.doors[this.dr[i]].open < 0.5; return false; }
  // 兩點之間有沒有被擋住（起點和終點那一格不算）
  los(x0, z0, x1, z1) {
    let cx = Math.floor(x0), cz = Math.floor(z0); const ex = Math.floor(x1), ez = Math.floor(z1), dx = x1 - x0, dz = z1 - z0, sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx === 0 ? Infinity : Math.abs(1 / dx), tdz = dz === 0 ? Infinity : Math.abs(1 / dz); let tx = dx === 0 ? Infinity : (dx > 0 ? cx + 1 - x0 : x0 - cx) * tdx, tz = dz === 0 ? Infinity : (dz > 0 ? cz + 1 - z0 : z0 - cz) * tdz;
    for (let n = 0; n < 200; n++) { if (cx === ex && cz === ez) return true; if (tx < tz) { cx += sx; tx += tdx; } else { cz += sz; tz += tdz; } if (cx === ex && cz === ez) return true; if (this.opaque(cx, cz)) return false; }
    return false;
  }
  // 圓（人）有沒有卡到東西。plan = true 時把沒鎖的門當成空的
  hits(x, z, r, plan = false) { const a = Math.floor(x - r), b = Math.floor(x + r), c = Math.floor(z - r), d = Math.floor(z + r); for (let cz = c; cz <= d; cz++) for (let cx = a; cx <= b; cx++) { if (plan ? this.pass(cx, cz) : !this.solid(cx, cz)) continue; const px = clamp(x, cx, cx + 1), pz = clamp(z, cz, cz + 1); if ((x - px) ** 2 + (z - pz) ** 2 < r * r - 1e-6) return true; } return false; }
  // 把圓推出牆外（沿著牆滑）。回傳 [x, z]
  slide(x, z, r) {
    for (let it = 0; it < 3; it++) {
      let moved = false; const a = Math.floor(x - r), b = Math.floor(x + r), c = Math.floor(z - r), d = Math.floor(z + r);
      for (let cz = c; cz <= d; cz++) for (let cx = a; cx <= b; cx++) {
        if (!this.solid(cx, cz)) continue; const px = clamp(x, cx, cx + 1), pz = clamp(z, cz, cz + 1), dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue; moved = true;
        if (d2 > 1e-9) { const dd = Math.sqrt(d2), k = (r - dd) / dd; x += dx * k; z += dz * k; } else { const l = x - cx, rr = cx + 1 - x, tt = z - cz, bb = cz + 1 - z, m = Math.min(l, rr, tt, bb); if (m === l) x = cx - r; else if (m === rr) x = cx + 1 + r; else if (m === tt) z = cz - r; else z = cz + 1 + r; }
      }
      if (!moved) break;
    }
    return [x, z];
  }
  // 直線走得過去嗎（半徑 r 的人）
  clear(x0, z0, x1, z1, r = 0.3) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.22)); for (let k = 1; k <= n; k++) { const f = k / n; if (this.hits(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, r, true)) return false; } return true; }
  // 離 (x, z) 最近、可以站的格子中心
  free(x, z, max = 6) { const cx = Math.floor(x), cz = Math.floor(z); if (this.pass(cx, cz)) return [x, z]; let best = null, bd = 1e9; for (let r = 1; r <= max && !best; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const a = cx + dx, b = cz + dz; if (!this.pass(a, b)) continue; const d = Math.hypot(a + 0.5 - x, b + 0.5 - z); if (d < bd) { bd = d; best = [a + 0.5, b + 0.5]; } } return best || [x, z]; }

  // 要用某個物件時該站哪裡：它四周能站的格子裡，離 (fx, fz) 最近的那一格
  approach(th, fx, fz) { if (th.wall) return [th.ux, th.uz]; let best = null, bd = 1e9; const tryC = (cx, cz) => { if (!this.pass(cx, cz)) return; const d = Math.hypot(cx + 0.5 - fx, cz + 0.5 - fz); if (d < bd) { bd = d; best = [cx + 0.5, cz + 0.5]; } }; for (let cx = th.cx; cx < th.cx + th.w; cx++) { tryC(cx, th.cz - 1); tryC(cx, th.cz + th.d); } for (let cz = th.cz; cz < th.cz + th.d; cz++) { tryC(th.cx - 1, cz); tryC(th.cx + th.w, cz); } return best || [th.ux, th.uz]; }
  // ───────── 尋路（A*，八方向，不切牆角）─────────
  // 回傳一串要經過的點 [[x, z], …]（不含起點，最後一點是終點）；走不到回傳 null
  path(sx, sz, tx, tz, r = 0.3) {
    const W = this.W, [fx, fz] = this.free(tx, tz), s = this.i(clamp(Math.floor(sx), 0, W - 1), clamp(Math.floor(sz), 0, this.H - 1)), g = this.i(Math.floor(fx), Math.floor(fz)); if (s === g) return [[fx, fz]];
    const G = this._g, from = this._from, mark = this._mark, st = ++this._stamp, open = new Heap(), gx = g % W, gz = (g / W) | 0, hh = i => { const dx = Math.abs((i % W) - gx), dz = Math.abs(((i / W) | 0) - gz); return dx + dz + (SQ2 - 2) * Math.min(dx, dz); };
    G[s] = 0; from[s] = -1; mark[s] = st; open.push(hh(s), s); let found = false, guard = 0;
    while (open.size && guard++ < 20000) {
      const c = open.pop(); if (c === g) { found = true; break; } const cx = c % W, cz = (c / W) | 0, gc = G[c];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const nx = cx + dx, nz = cz + dz; if (!this.pass(nx, nz)) continue; if (dx && dz && (!this.pass(cx + dx, cz) || !this.pass(cx, cz + dz))) continue;
        const n = nz * W + nx, ng = gc + (dx && dz ? SQ2 : 1) + (this.t[n] === DOOR ? 0.6 : 0); if (mark[n] === st && G[n] <= ng) continue; mark[n] = st; G[n] = ng; from[n] = c; open.push(ng + hh(n), n);
      }
    }
    if (!found) return null; const cells = []; for (let c = g; c !== s && c >= 0; c = from[c]) cells.push(c); cells.reverse(); const pts = cells.map(c => [(c % W) + 0.5, ((c / W) | 0) + 0.5]); pts[pts.length - 1] = [fx, fz];
    const out = []; let ax = sx, az = sz, k = 0; while (k < pts.length) { let j = k; for (let q = Math.min(pts.length - 1, k + 14); q > k; q--) if (this.clear(ax, az, pts[q][0], pts[q][1], r)) { j = q; break; } out.push(pts[j]); [ax, az] = pts[j]; k = j + 1; } // 拉直：看得到、走得過去的點就直接走過去
    return out;
  }
  pathLen(sx, sz, tx, tz) { const p = this.path(sx, sz, tx, tz); if (!p) return Infinity; let d = 0, ax = sx, az = sz; for (const [x, z] of p) { d += Math.hypot(x - ax, z - az); ax = x; az = z; } return d; }

  // ───────── 聲音：沿著走得通的路擴散，關著的門會悶掉一些 ─────────
  // 回傳 d(x, z)：聲音從 (x, z) 傳到那裡要走多遠；超過 maxR 或被牆隔死是 Infinity。下一次呼叫 sound() 之前有效
  sound(x, z, maxR) {
    const W = this.W, S = this._snd, mark = this._smark, st = ++this._sstamp, cx0 = clamp(Math.floor(x), 0, W - 1), cz0 = clamp(Math.floor(z), 0, this.H - 1), s = this.i(cx0, cz0), open = new Heap(); S[s] = 0; mark[s] = st; open.push(0, s);
    while (open.size) {
      const c = open.pop(), gc = S[c]; if (gc > maxR) break; const cx = c % W, cz = (c / W) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const nx = cx + dx, nz = cz + dz; if (!this.inb(nx, nz)) continue; const n = nz * W + nx, v = this.t[n]; if (v === VOID || v === WALL) continue;
        if (dx && dz) { const a = this.t[cz * W + nx], b = this.t[nz * W + cx]; if (a === WALL || a === VOID || b === WALL || b === VOID) continue; }
        let ng = gc + (dx && dz ? SQ2 : 1); if (v === DOOR) ng += 3.2 * (1 - this.doors[this.dr[n]].open); if (ng > maxR) continue; if (mark[n] === st && S[n] <= ng) continue; mark[n] = st; S[n] = ng; open.push(ng, n);
      }
    }
    return (px, pz) => { const a = Math.floor(px), b = Math.floor(pz); if (!this.inb(a, b)) return Infinity; const n = this.i(a, b); if (mark[n] !== st) return Infinity; return Math.max(S[n], Math.hypot(px - x, pz - z)); };
  }

  // ───────── 門：有人靠近就開，沒人了過一下自己關 ─────────
  // movers：[{x, z}]；emit(名字, 門, 誰) 會收到 doorOpen／doorShut
  stepDoors(dt, movers, emit) {
    for (const d of this.doors) {
      if (d.jam > 0) { d.jam -= dt; d.want = 0; } else if (!d.locked) { let by = null; for (const m of movers) { if (Math.abs(m.x - d.x) < 1.2 && Math.abs(m.z - d.z) < 1.2 && Math.hypot(m.x - d.x, m.z - d.z) < 1.15) { by = m; break; } } if (by) { if (d.want === 0) { d.want = 1; emit?.('doorOpen', d, by); } d.hold = 1.3; } else if (d.want === 1) { d.hold -= dt; if (d.hold <= 0) d.want = 0; } }
      const was = d.open; d.open = d.want > d.open ? Math.min(1, d.open + dt * 4.2) : Math.max(0, d.open - dt * 2.4); if (was > 0 && d.open === 0) emit?.('doorShut', d, null);
    }
  }
  slam(d, secs = 0) { d.want = 0; d.open = Math.min(d.open, 0.02); d.jam = secs; }

  // ───────── 檢查與除錯 ─────────
  // 從 (x, z) 出發，所有地板都走得到嗎？回傳走不到的格子數
  unreachable(x, z, keys = true) { const W = this.W, seen = new Uint8Array(this.N), q = [this.i(Math.floor(x), Math.floor(z))]; seen[q[0]] = 1; const ok = (cx, cz) => { if (!this.inb(cx, cz)) return false; const i = this.i(cx, cz), v = this.t[i]; return (v === FLOOR || v === DOOR) && !this.bk[i] && (keys || v !== DOOR || !this.doors[this.dr[i]].locked); }; while (q.length) { const c = q.pop(), cx = c % W, cz = (c / W) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, nz = cz + dz; if (ok(nx, nz)) { const n = this.i(nx, nz); if (!seen[n]) { seen[n] = 1; q.push(n); } } } } const bad = []; for (let i = 0; i < this.N; i++) if ((this.t[i] === FLOOR || this.t[i] === DOOR) && !this.bk[i] && !seen[i]) bad.push([i % W, (i / W) | 0]); return bad; }
  toString() { let s = ''; for (let cz = 0; cz < this.H; cz++) { for (let cx = 0; cx < this.W; cx++) { const i = this.i(cx, cz), v = this.t[i]; s += v === WALL ? '#' : v === DOOR ? '+' : v === VOID ? ' ' : this.bk[i] === 2 ? 'H' : this.bk[i] === 1 ? 'o' : '.'; } s += '\n'; } return s; }
}
