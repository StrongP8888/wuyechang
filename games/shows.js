// 大廳的 3D 近景：每一部片一小段會循環的戲。鏡頭放在場景裡面、跟人一樣高，看得到角色的細節。
// 每一段回傳 { st 給畫面用的假玩家狀態, focus 鏡頭附近（決定開哪幾盞燈）, update(dt), dispose() }
import * as T from '../vendor/three-kit.js';
import { Listener, Wraith, Human } from '../core/actors.js';
import { Shambler, Mannequin, Crawler, layCorpse, blade } from '../core/actors2.js';
import { damp, noise, lerp, smooth } from '../core/util.js';

const BLANK = () => ({ ps: [], items: [], shots: [], rings: [], haz: [] });
// 假玩家：只是站在那裡拿著手電筒，讓畫面裡有真的光和影子
const actor = (i, col, x, z, face, o = {}) => ({ i, col, name: '', x, z, face, sp: 0, mode: 'idle', state: 'ok', light: true, lightK: 1, breath: 1, hold: false, frozen: false, scared: false, ...o });
// 整場的燈：記住原本的樣子，之後可以一口氣全關、再全開
function lampset(w, set) { for (const l of w.lamps) set(l); const on0 = w.lamps.map(l => l.on); return dark => w.lamps.forEach((l, i) => { l.on = dark ? false : on0[i]; }); }
function light(scene, color, k, range, x, y, z) { const l = new T.PointLight(color, k, range, 1.6); l.position.set(x, y, z); l.userData.k = k; scene.g.add(l); return l; }

export const SHOWS = {
  // 《噤聲》：走廊。它從遠處一路摸過來、停下來聽——燈一閃，已經貼到躲著的人面前
  hush({ stage, scene, world: w }) {
    const mon = new Listener(), kid = new Human({ color: '#e8493f', i: 0 }); scene.g.add(mon.g, kid.g); kid.place(10.75, 7.8, Math.PI / 2 - 0.25); stage.look('cold', { ex: 1.55 });
    const dark = lampset(w, l => { if (l.group === 'main') { l.on = l.z < 9; l.power = 1; l.flick = l.x < 20 ? 2 : 3; } else if (l.group === 'emer') l.power = 0.45; }), L = [light(scene, '#cfe6ee', 5.5, 7, 11.6, 2.45, 6.9), light(scene, '#cfe6ee', 4, 6, 9.3, 2.3, 7.6)], under = light(scene, '#d8e6e0', 0, 3.2, 11.25, 0.75, 7.05);
    let t = 0, ly = 1.5, lx = 16, first = true; stage.shotDof = 0.0045; stage.shotDofR = 1.3;
    return {
      st: BLANK(), focus: { x: 14, z: 7 },
      update(dt) {
        t = (t + dt) % 17.5; let x = 0, state = 'patrol', sp = 0, off = false, show = 1, fear = 0, wantY = 1.5;
        if (t < 9) { x = 26 - t * 1.05; sp = 1.05; } else if (t < 11.6) { x = 16.55; state = 'alert'; wantY = 1.9; fear = 0.5; } else if (t < 11.95) { x = 16.55; state = 'alert'; off = true; wantY = 1.9; }
        else if (t < 13.8) { x = 12.3; state = 'grab'; wantY = 1.32; fear = 1; } else if (t < 14.4) { x = 12.3; state = 'grab'; off = true; wantY = 1.32; } else { x = 26; show = 0; }
        dark(off); for (const l of L) l.intensity = off ? 0 : l.userData.k * (0.8 + noise(t * 13 + l.position.x) * 0.2); under.intensity = state === 'grab' && !off ? 1.5 : 0; mon.alpha(show); mon.place(x, 7.02, -Math.PI / 2); mon.pose(dt, { speed: sp, state });
        kid.pose(dt, { mode: fear > 0.8 ? 'cower' : 'sneak', speed: 0, light: false, turn: fear ? 0 : noise(t * 0.4) * 0.5 });
        ly = damp(ly, wantY, state === 'grab' ? 30 : 2.5, dt); lx = damp(lx, show ? (state === 'grab' ? x - 0.5 : x) : 17, state === 'grab' ? 30 : 2, dt); const sway = Math.sin(t * 0.36) * 0.1;
        stage.dir.shot([8.55 + sway, 1.04 + Math.sin(t * 0.5) * 0.03, 7.32], [lx, ly * 0.92, 6.62], 36, { cut: first }); first = false; stage.fx.fear = damp(stage.fx.fear, fear * 0.6, 3, dt);
      },
      dispose() { mon.dispose(); kid.dispose(); for (const l of [...L, under]) scene.g.remove(l); },
    };
  },
  // 《送煞》：從埕上看正廳。穿嫁衣的背對著站在神桌前——然後頭慢慢轉過來；燈籠一暗，人已經站在門口
  songsha({ stage, scene, world: w }) {
    const ghost = new Wraith({ char: 'ghostf', tint: '#7a1512', tall: 1.2, glow: '#c84030', aura: 0.15, eyes: 0.9, lamp: 1.2 }); scene.g.add(ghost.g);
    for (const D of scene.map.doors) if (D.d.cz === 6 && (D.d.cx === 21 || D.d.cx === 22)) { D.d.open = 1; if (D.d.cx === 22) D.piv.visible = false; }
    const dark = lampset(w, l => { if (l.group === 'brazier') l.on = false; }), pl = actor(0, 2, 20.25, 10.35, 2.9), st = BLANK(); st.ps.push(pl);
    let t = 0, first = true, lz = 3.4; stage.shotDof = 0.0045; stage.shotDofR = 1.6;
    return {
      st, focus: { x: 21.5, z: 7 },
      update(dt) {
        t = (t + dt) % 16.5; let z = 3.3, face = Math.PI, state = 'roam', off = false, show = 1, fear = 0;
        if (t < 6) { /* 背對著 */ } else if (t < 9.4) { state = 'hunt'; fear = 0.6; } else if (t < 9.8) { state = 'hunt'; off = true; } else if (t < 12.3) { z = 6.95; face = 0; state = 'hunt'; fear = 1; } else if (t < 12.9) { z = 6.95; face = 0; state = 'hunt'; off = true; } else show = 0;
        dark(off); ghost.alpha(show); ghost.place(z > 6 ? 21.95 : 21.5, z, face); ghost.pose(dt, { speed: 0, state, eye: stage.cam.position }); // 站到門口時往旁邊半步，才不會被屋簷下的燈籠擋住臉
        pl.light = !off; pl.lightK = off ? 0 : fear > 0.9 ? 0.55 + noise(t * 17) * 0.45 : 1; pl.scared = fear > 0.5; pl.face = 2.9 + noise(t * 0.3) * (show ? 0.03 : 0.5);
        lz = damp(lz, show ? z : 5, z > 6 ? 30 : 2, dt); const sway = Math.sin(t * 0.3) * 0.14;
        stage.dir.shot([22.75 + sway, 1.3, 12.6], [20.9, 1.5, lz], 33, { cut: first }); first = false; stage.fx.fear = damp(stage.fx.fear, fear * 0.6, 3, dt);
      },
      dispose() { ghost.dispose(); },
    };
  },
  // 《鬼抓人》：夜裡的教室。戴面具的站在黑板前——一個同學已經被定在走道上；牠回頭、衝過來
  tag({ stage, scene, world: w }) {
    const ghost = new Wraith({ char: 'stalker', glow: '#8ea2ff', aura: 0.1, lamp: 1.3 }), ice = new Human({ color: '#3f8cff', i: 1 }), kid = new Human({ color: '#f1c232', i: 2 }); scene.g.add(ghost.g, ice.g, kid.g);
    ice.place(12.4, 2.95, 0.35); for (let i = 0; i < 24; i++) ice.pose(1 / 30, { mode: 'run', speed: 3.4, light: false }); ice.frost(true); kid.place(14.45, 4.6, Math.PI + 0.4);
    const dark = lampset(w, l => { if (l.group === 'hall') { l.power = 0.5; l.flick = 2; } }), L = [light(scene, '#8fb0ff', 7, 9, 9.7, 2.5, 3.4), light(scene, '#b9c8ff', 2.2, 6, 14.6, 2.2, 1.6)];
    let t = 0, first = true, gx = 12.9, gz = 1.75; stage.shotDof = 0.0045; stage.shotDofR = 1.3;
    return {
      st: BLANK(), focus: { x: 12, z: 5 },
      update(dt) {
        t = (t + dt) % 13.5; let state = 'roam', off = false, show = 1, fear = 0, x = 12.9, z = 1.75, face = Math.PI;
        if (t < 5.2) { /* 面對黑板 */ } else if (t < 7.2) { state = 'hunt'; face = 0.15; fear = 0.6; } else if (t < 7.7) { const u = smooth(7.2, 7.62, t); state = 'lunge'; face = 0.15; x = lerp(12.9, 13.3, u); z = lerp(1.75, 3.75, u); fear = 1; } else if (t < 8.3) { state = 'lunge'; face = 0.15; x = 13.3; z = 3.75; off = t > 7.95; } else show = 0;
        dark(off); for (const l of L) l.intensity = off ? 0 : l.userData.k; gx = x; gz = z; ghost.alpha(show); ghost.place(gx, gz, face); ghost.pose(dt, { speed: state === 'lunge' ? 6 : 0, state, eye: stage.cam.position });
        kid.pose(dt, { mode: 'sneak', speed: 0, light: false, turn: noise(t * 0.5) * 0.4 }); const sway = Math.sin(t * 0.33) * 0.1;
        stage.dir.shot([13.55 + sway, 1.02, 5.62], [11.6 + (gz - 1.75) * 0.6, 1.4, show ? Math.max(gz, 1.75) : 1.75], 38, { cut: first }); first = false; stage.fx.fear = damp(stage.fx.fear, fear * 0.6, 3, dt);
      },
      dispose() { ghost.dispose(); ice.dispose(); kid.dispose(); for (const l of L) scene.g.remove(l); },
    };
  },
  // 《末班車》：車廂。走道那一頭有個人背對著站著——他轉過來；燈一閃，不只他一個；再一閃，已經到面前
  metro({ stage, scene, world: w }) {
    const Z = [new Shambler({ char: 'z0' }), new Shambler({ char: 'z1' }), new Shambler({ char: 'z2' })]; for (const z of Z) scene.g.add(z.g); stage.look('cold', { ex: 1.5 });
    const dark = lampset(w, l => { if (l.group === 'train') { l.power = 0.8; l.flick = 3; } else l.on = false; }), pl = actor(0, 0, 3.0, 1.95, Math.PI / 2 + 0.08), st = BLANK(); st.ps.push(pl);
    let t = 0, first = true, lx = 10; stage.shotDof = 0.0045; stage.shotDofR = 1.6;
    return {
      st, focus: { x: 7, z: 2.5 },
      update(dt) {
        t = (t + dt) % 15; let off = false, fear = 0; const E = Math.PI / 2, P = [[11.2, 2.3, E, 'idle', 0, 1], [12.4, 1.9, -E, 'idle', 0, 0], [12.2, 2.9, -E, 'idle', 0, 0]]; // x, z, 面向, 狀態, 速度, 看不看得到
        if (t < 5.2) { /* 背對著 */ } else if (t < 7.6) { P[0][2] = E - smooth(5.2, 7.2, t) * Math.PI; fear = 0.5; } else if (t < 8) { P[0][2] = -E; off = true; }
        else if (t < 10.6) { const u = t - 8; P[0] = [8.2 - u * 0.5, 2.4, -E, 'walk', 0.6, 1]; P[1] = [10.4 - u * 0.45, 1.9, -E, 'walk', 0.55, 1]; P[2] = [11.7 - u * 0.5, 2.9, -E, 'walk', 0.6, 1]; fear = 0.7; } else if (t < 11) { off = true; P[0][5] = 0; }
        else if (t < 12.8) { const u = t - 11; P[0] = [4.75 - u * 0.12, 2.42, -E, 'attack', 0.3, 1]; P[1] = [6.5 - u * 0.5, 1.95, -E, 'run', 2, 1]; P[2] = [7.8 - u * 0.6, 2.9, -E, 'run', 2, 1]; fear = 1; } else if (t < 13.4) { off = true; P[0][5] = 0; } else P[0][5] = 0;
        dark(off); pl.light = !off; pl.lightK = off ? 0 : fear > 0.9 ? 0.55 + noise(t * 17) * 0.45 : 1; pl.scared = fear > 0.9;
        Z.forEach((z, i) => { const q = P[i]; z.alpha(q[5]); z.place(q[0], q[1], q[2]); z.pose(dt, { state: q[3], speed: q[4] }); });
        lx = damp(lx, P[0][5] ? P[0][0] : 9, fear === 1 ? 30 : 2.5, dt); const sway = Math.sin(t * 0.33) * 0.06;
        stage.dir.shot([1.75, 1.46 + Math.sin(t * 0.5) * 0.02, 3.02 + sway], [Math.max(lx, 4.4), 1.3, 2.35], 40, { cut: first }); first = false; stage.fx.fear = damp(stage.fx.fear, fear * 0.6, 3, dt);
      },
      dispose() { for (const z of Z) z.dispose(); },
    };
  },
  // 《別眨眼》：賣場走道上的假人。每眨一次眼，它們就換一個姿勢、近一點
  mall({ stage, scene, world: w }) {
    const M = [new Mannequin({ char: 'mq0' }), new Mannequin({ char: 'mq1' }), new Mannequin({ char: 'mq3' }), new Mannequin({ char: 'mq2' })]; for (const m of M) scene.g.add(m.g); stage.look('warm', { ex: 1.5 });
    const dark = lampset(w, l => { if (l.group === 'dept') { l.power = 0.55; l.flick = 2; } else if (l.group !== 'atrium') l.on = false; }), pl = actor(0, 1, 20.3, 4.65, -Math.PI / 2), st = BLANK(); st.ps.push(pl); const E = Math.PI / 2;
    // 每眨一次眼換一拍：每一尊 [x, z, 面向, 姿勢, 左右相反]
    const BEAT = [
      [[10.6, 4.3, 0, 0, false], [12.4, 5.3, 0.3, 1, false], [9.2, 5.1, -0.2, 0, true], [13.8, 4.15, 0, 1, true]],
      [[12.6, 4.5, -E, 6, false], [14.2, 5.25, E, 2, false], [11.2, 4.2, E, 2, true], [15.0, 4.1, -E, 6, true]],
      [[15.3, 4.6, E, 3, false], [16.2, 5.3, E, 4, false], [14.1, 4.15, E, 3, true], [16.6, 4.0, E, 2, false]],
      [[18.15, 4.68, E, 5, false], [17.5, 5.35, E - 0.15, 4, true], [17.0, 4.05, E + 0.2, 4, false], [16.6, 4.75, E, 3, true]],
    ], CUT = [4, 6.6, 9, 11.2];
    let t = 0, first = true; stage.shotDof = 0.0045; stage.shotDofR = 1.5;
    return {
      st, focus: { x: 16, z: 4.6 },
      update(dt) {
        t = (t + dt) % 14; const k = CUT.filter(c => t >= c).length, off = CUT.some(c => t >= c - 0.02 && t < c + 0.17), fear = k === 3 ? 1 : k === 2 ? 0.6 : k === 1 ? 0.3 : 0;
        M.forEach((m, i) => { const b = BEAT[k]?.[i]; m.alpha(b ? 1 : 0); if (b) { m.place(b[0], b[1], b[2]); m.set(b[3], b[4]); } });
        dark(off); pl.light = !off; pl.lightK = off ? 0 : k === 3 ? 0.3 + noise(t * 17) * 0.12 : k === 2 ? 0.5 : 0.8; const sway = Math.sin(t * 0.3) * 0.05;
        stage.dir.shot([19.45, 1.5 + Math.sin(t * 0.5) * 0.02, 4.85 + sway], [k === 3 ? 18.1 : 13.5, k === 3 ? 1.55 : 1.25, 4.62], 40, { cut: first }); first = false; stage.fx.fear = damp(stage.fx.fear, fear * 0.6, 3, dt);
      },
      dispose() { for (const m of M) m.dispose(); },
    };
  },
  // 《守靈》：靈堂。腳尾燈越來越暗——棺木裡的人慢慢坐起來；燈一滅，棺木空了
  vigil({ stage, scene, world: w }) {
    const cof = w.byId.coffin, cz = new Wraith({ char: 'corpse', glow: '#b8c4d0', aura: 0.04, lamp: 0.9, eyes: 0.7 }); scene.g.add(cz.g); cz.aura.visible = false; stage.look('warm', { ex: 1.55 });
    const dark = lampset(w, l => { if (l.group === 'main') { l.power = 0.3; l.flick = 2; } else if (l.group !== 'foot' && l.group !== 'inc') l.on = false; }), foot = w.byId.footLamp, L = [light(scene, '#ffc890', 2.3, 6.5, 16.5, 1.9, 4.4), light(scene, '#9fb0c8', 1.5, 5, 17.2, 1.8, 2.3)];
    let t = 0, first = true, ly = 0.9; stage.shotDof = 0.0045; stage.shotDofR = 1.6;
    return {
      st: BLANK(), focus: { x: 18.5, z: 5 },
      update(dt) {
        t = (t + dt) % 16; let off = false, fear = 0, wantY = 0.85; const lie = t < 12.2 || t >= 15.4, u = lie && t < 12.2 ? smooth(6.5, 9.8, t) : 0;
        if (lie) { cz.alpha(1); cz.place(cof.x, cof.z + 0.74, 0); layCorpse(cz, u, 0.57); cz.rig.fig.value.y = u > 0.5 ? 0.7 : 0; cz.lamp.intensity = 0; fear = u * 0.8; wantY = 0.85 + u * 0.5; }
        else if (t < 12.7) { off = true; cz.alpha(0); } else if (t < 14.8) { cz.alpha(1); cz.rig.g.rotation.x = 0; cz.rig.g.position.set(0, 0, 0); cz.place(16.95, 4.5, -1.0); cz.pose(dt, { state: 'hunt', speed: 0, eye: stage.cam.position }); fear = 1; wantY = 1.2; } else { off = true; cz.alpha(0); }
        dark(off); if (foot) foot.power = off ? 0 : 1 - u * 0.75; for (const l of L) l.intensity = off ? 0 : l.userData.k * (lie ? 1 - u * 0.25 : 1.2) * (0.85 + noise(t * 9) * 0.15);
        ly = damp(ly, wantY, lie ? 2 : 30, dt); const sway = Math.sin(t * 0.3) * 0.08, near = !lie && t >= 12.7 && t < 14.8;
        stage.dir.shot([15.9, 1.42, 5.15 + sway], near ? [16.95, ly, 4.5] : [18.5, ly * 0.92, 3.0], 38, { cut: first }); first = false; stage.fx.fear = damp(stage.fx.fear, fear * 0.6, 3, dt);
      },
      dispose() { cz.dispose(); for (const l of L) scene.g.remove(l); },
    };
  },
  // 《坑底》：坑道。礦燈照得到的地方什麼都沒有；燈光的邊緣，有東西趴在那裡等
  mine({ stage, scene, world: w }) {
    const C = [new Crawler(), new Crawler({ tall: 0.94 })]; for (const c of C) scene.g.add(c.g); stage.look('warm', { ex: 1.5 });
    const dark = lampset(w, l => { l.on = false; }), pl = actor(0, 3, 15.9, 5.45, Math.PI / 2), st = BLANK(), L = [light(scene, '#ffb463', 2.6, 7, 19.2, 0.42, 4.85)]; st.ps.push(pl);
    let t = 0, first = true, lx = 22; stage.shotDof = 0.0045; stage.shotDofR = 1.6;
    return {
      st, focus: { x: 19, z: 5 },
      update(dt) {
        t = (t + dt) % 14; let off = false, fear = 0, lamp = 1; const W = -Math.PI / 2, P = [[25.6, 5.4, W, 'lurk', 0, 1], [21.6, 4.6, W, 'lurk', 0, 0]];
        if (t < 4.5) { /* 蹲在光的邊緣 */ } else if (t < 6.5) { P[0] = [25.6 - (t - 4.5) * 1.3, 5.4, W, 'crawl', 1.3, 1]; fear = 0.4; } else if (t < 6.9) { off = true; P[0][5] = 0; }
        else if (t < 9.3) { P[0] = [21.2, 5.5, W, 'lurk', 0, 1]; P[1] = [22.3, 4.7, W + 0.3, 'lurk', 0, 1]; fear = 0.7; lamp = 1 - smooth(6.9, 9.3, t) * 0.7; } else if (t < 9.7) { off = true; P[0][5] = 0; }
        else if (t < 11.3) { P[0] = [18.75 - (t - 9.7) * 0.2, 5.3, W, 'pounce', 2, 1]; P[1] = [20.4, 4.7, W + 0.2, 'crawl', 1.6, 1]; fear = 1; lamp = 0.45; } else if (t < 12) { off = true; P[0][5] = 0; } else P[0][5] = 0;
        dark(off); pl.light = !off; pl.lightK = off ? 0 : fear > 0.9 ? 0.3 + noise(t * 17) * 0.15 : 0.8; for (const l of L) l.intensity = off ? 0 : l.userData.k * lamp * (0.8 + noise(t * 11) * 0.2);
        C.forEach((c, i) => { const q = P[i]; c.alpha(q[5]); c.place(q[0], q[1], q[2]); c.pose(dt, { state: q[3], speed: q[4] }); });
        lx = damp(lx, P[0][5] ? P[0][0] : 21, fear === 1 ? 30 : 2.5, dt); const sway = Math.sin(t * 0.33) * 0.05;
        stage.dir.shot([17.0, 0.95 + Math.sin(t * 0.5) * 0.02, 5.2 + sway], [Math.max(lx, 18.6), 0.6, 5.25], 44, { cut: first }); first = false; stage.fx.fear = damp(stage.fx.fear, fear * 0.6, 3, dt);
      },
      dispose() { for (const c of C) c.dispose(); for (const l of L) scene.g.remove(l); },
    };
  },
  // 《活口》：營火。火光外面的樹林裡站著一個人——火一暗，他近了一點；再一暗，就在火的另一邊
  camp({ stage, scene, world: w }) {
    const kz = new Wraith({ char: 'slasher', glow: '#c8b8a0', aura: 0, lamp: 0, eyes: 0 }), bl = blade(kz.rig), kid = new Human({ color: '#f1c232', i: 2 }); scene.g.add(kz.g, kid.g); kz.aura.visible = false; stage.look('blue', { ex: 1.5, moon: ['#b5c8ff', 0.7, 25, 55], hemi: 0.3 });
    const dark = lampset(w, l => { if (l.group !== 'fire' && l.group !== 'moon') l.on = false; }), L = [light(scene, '#ff8a3a', 5, 10, 24.5, 0.7, 13.5), light(scene, '#8fa8d8', 1.3, 7, 26.3, 2.6, 10.2)]; kid.place(23.3, 14.45, Math.PI - 0.75);
    let t = 0, first = true, lz = 9; stage.shotDof = 0.0045; stage.shotDofR = 1.8;
    return {
      st: BLANK(), focus: { x: 24.5, z: 13 },
      update(dt) {
        t = (t + dt) % 15; let off = false, fear = 0, show = 1, x = 25.9, z = 9.6, state = 'roam';
        if (t < 5) { /* 遠遠站著 */ } else if (t < 5.35) off = true; else if (t < 8.6) { x = 25.4; z = 11.2; fear = 0.5; } else if (t < 8.95) off = true; else if (t < 11.4) { x = 24.95; z = 12.5; state = 'hunt'; fear = 1; } else if (t < 12) off = true; else show = 0;
        dark(off); for (const l of L) l.intensity = off ? 0.25 : l.userData.k * (0.75 + noise(t * 9) * 0.25); kz.alpha(show); kz.place(x, z, 0); kz.pose(dt, { speed: 0, state, eye: stage.cam.position });
        kid.alpha(t >= 12 ? 0 : 1); kid.pose(dt, { mode: fear > 0.9 ? 'cower' : 'idle', speed: 0, light: false, turn: fear ? 0 : noise(t * 0.4) * 0.4 });
        lz = damp(lz, show ? z : 12, fear === 1 ? 30 : 2, dt); const sway = Math.sin(t * 0.3) * 0.1;
        stage.dir.shot([23.75 + sway, 1.15, 17.0], [24.9, 1.3, Math.min(lz, 12.6)], 38, { cut: first }); first = false; stage.fx.fear = damp(stage.fx.fear, fear * 0.6, 3, dt);
      },
      dispose() { bl.dispose(); kz.dispose(); kid.dispose(); for (const l of L) scene.g.remove(l); },
    };
  },
  // 《內鬼》：值班室開會。停電幾秒鐘——燈回來的時候，少了一個人，多了一個東西；再停一次電，四個人又好好站在那裡
  mole({ stage, scene, world: w }) {
    const COL = ['#e8493f', '#3f8cff', '#f1c232', '#3fc46e'], SEAT = [[17.3, 11.5], [20.7, 11.5], [16.2, 12.9], [20.8, 14.1]], H = COL.map((c, i) => new Human({ color: c, i })), thing = new Wraith({ char: 'host', glow: '#c9b8a8', aura: 0, lamp: 0.8, eyes: 0 }); scene.g.add(thing.g, ...H.map(h => h.g)); thing.aura.visible = false; stage.look('cold', { ex: 1.5 });
    const face = ([x, z]) => Math.atan2(19 - x, 13 - z), dark = lampset(w, l => { if (l.group !== 'main') l.on = false; else { l.power = 0.7; l.flick = 2; } }), red = light(scene, '#ff3a28', 0, 6, 19, 2.2, 12.8);
    let t = 0, first = true; stage.shotDof = 0.0045; stage.shotDofR = 1.6;
    return {
      st: BLANK(), focus: { x: 19, z: 12.5 },
      update(dt) {
        t = (t + dt) % 15; let off = false, fear = 0, bad = false;
        if (t < 5) { /* 四個人 */ } else if (t < 5.22) off = true; else if (t < 7.8) fear = 0.3; else if (t < 9) off = true; else if (t < 11.6) { bad = true; fear = 1; } else if (t < 12.2) off = true;
        dark(off); red.intensity = off && t > 7.8 && t < 9 ? 0.9 : 0;
        H.forEach((h, i) => { const s = SEAT[i]; h.place(s[0], s[1], face(s)); if (bad && i === 1) { h.alpha(0); return; } h.alpha(1); h.pose(dt, { mode: bad ? (i === 3 ? 'down' : 'cower') : 'idle', speed: 0, light: false, turn: bad ? 0 : noise(t * 0.4 + i * 3) * 0.5 }); });
        thing.alpha(bad ? 1 : 0); thing.place(20.55, 11.6, face([20.55, 11.6]) + 0.5); thing.pose(dt, { speed: 0, state: 'hunt', eye: stage.cam.position });
        const sway = Math.sin(t * 0.3) * 0.08; stage.dir.shot([23.2 + sway, 1.52, 14.2], bad ? [20.3, 1.45, 11.9] : [18.9, 1.25, 12.4], 42, { cut: first }); first = false; stage.fx.fear = damp(stage.fx.fear, fear * 0.6, 3, dt);
      },
      dispose() { thing.dispose(); for (const h of H) h.dispose(); scene.g.remove(red); },
    };
  },
};
