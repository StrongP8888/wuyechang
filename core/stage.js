// 渲染核心：把場景畫成「黑暗裡只靠手電筒」的樣子。
// 流程：場景（HDR、MSAA，連深度一起存）→ 環境光遮蔽（物件貼地、牆角的陰影）→ 光暈 → 合成（景深、曝光、調色、色散、暗角、顆粒、訊號干擾、淡入淡出）→ 螢幕。
import * as T from '../vendor/three-kit.js';
import { clamp, lerp, damp, noise, sat } from './util.js';
export { T };

// dpr 最高像素比｜msaa 反鋸齒｜shadow 手電筒陰影貼圖邊長（0＝不要陰影）｜spots 幾支手電筒有陰影｜moon 月光陰影貼圖｜ao 環境光遮蔽取樣數｜dof 景深取樣數（0＝關）
export const QUALITY = {
  high: { dpr: 1.5, msaa: 4, shadow: 1024, spots: 6, moon: 2048, bloom: true, ao: 12, dof: 12 },
  mid: { dpr: 1, msaa: 2, shadow: 512, spots: 6, moon: 1024, bloom: true, ao: 8, dof: 8 },
  low: { dpr: 0.8, msaa: 0, shadow: 256, spots: 3, moon: 0, bloom: false, ao: 0, dof: 0 },
};
const ORDER = ['high', 'mid', 'low'];

// 每一款的色調：ex 曝光｜lo／hi 暗部、亮部偏色｜sat 飽和｜vig 暗角｜grain 顆粒｜ca 色散｜crush 暗部壓掉多少｜fog 空氣裡的霧（平常俯視／近景）｜amb／sky／gnd 環境光｜moon 月光（顏色、強度、方位角、高度）
// 整體是美式恐怖遊戲那種調子：顏色抽掉大半、暗部壓死、顆粒粗，只留少數幾盞有顏色的燈
export const LOOKS = {
  cold: { ex: 1.27, lo: [0.86, 1.0, 1.04], hi: [1.03, 1.0, 0.93], sat: 0.64, vig: 0.68, grain: 0.1, ca: 0.0016, bloom: 0.42, crush: 0.03, fog: [0.004, 0.045], sky: '#6f8f9c', gnd: '#12181a', hemi: 0.22, moon: ['#9fc4d8', 0.22, -35, 62], bg: '#020405' },
  warm: { ex: 1.22, lo: [1.04, 0.97, 0.91], hi: [1.06, 1.0, 0.9], sat: 0.7, vig: 0.7, grain: 0.105, ca: 0.0018, bloom: 0.48, crush: 0.03, fog: [0.004, 0.045], sky: '#8f7f9a', gnd: '#170f0c', hemi: 0.21, moon: ['#a9b8e6', 0.24, 40, 58], bg: '#040203' },
  blue: { ex: 1.27, lo: [0.9, 0.97, 1.09], hi: [1.04, 1.0, 0.92], sat: 0.66, vig: 0.68, grain: 0.1, ca: 0.0016, bloom: 0.42, crush: 0.03, fog: [0.004, 0.045], sky: '#7c93c8', gnd: '#0e1220', hemi: 0.23, moon: ['#b5c8ff', 0.3, 25, 55], bg: '#02030a' },
};

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const fsq = (fs, u, o = {}) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });

class Pipe {
  constructor(renderer, o) {
    this.r = renderer; this.o = { ...o }; this.quad = new T.FullScreenQuad();
    this.m = {
      down: fsq(`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uThr;
        vec3 S(float x, float y){ vec3 c = clamp(texture2D(tMap, vUv + uPx * vec2(x, y)).rgb, vec3(0.), vec3(16.)); if (uThr > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uThr, uThr * 2.6, l); } return c; }
        void main(){ vec3 a = S(-1., -1.) + S(1., -1.) + S(-1., 1.) + S(1., 1.), b = S(-2., 0.) + S(2., 0.) + S(0., -2.) + S(0., 2.), d = S(-2., -2.) + S(2., -2.) + S(-2., 2.) + S(2., 2.); gl_FragColor = vec4(a * .125 + b * .0625 + d * .03125 + S(0., 0.) * .125, 1.); }`,
        { tMap: { value: null }, uPx: { value: new T.Vector2() }, uThr: { value: 0 } }),
      up: fsq(`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uK;
        vec3 S(float x, float y){ return texture2D(tMap, vUv + uPx * vec2(x, y)).rgb; }
        void main(){ gl_FragColor = vec4((S(0., 0.) * 4. + (S(-1., 0.) + S(1., 0.) + S(0., -1.) + S(0., 1.)) * 2. + S(-1., -1.) + S(1., -1.) + S(-1., 1.) + S(1., 1.)) / 16. * uK, 1.); }`,
        { tMap: { value: null }, uPx: { value: new T.Vector2() }, uK: { value: 1 } }, { blending: T.AdditiveBlending, transparent: true }),
      out: fsq(`varying vec2 vUv; uniform sampler2D tMap, tBloom; uniform vec3 uLo, uHi, uFlash, uTint; uniform sampler2D tAO, tDepth; uniform float uAO, uNear, uFar, uFocus, uDofR, uDof, uDofN;
        uniform float uEx, uBloom, uVig, uSat, uGrain, uCA, uFlashA, uTintA, uFade, uGlitch, uPulse, uSeed, uTime, uAspect, uGray, uGam, uCrush;
        float viewZ(vec2 p){ float z = texture2D(tDepth, p).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
        float h1(float p){ return fract(sin(p * 91.3458 + uSeed * .37) * 47453.5453); }
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
        void main(){
          vec2 uv = vUv;
          if (uGlitch > .001) { float band = floor(uv.y * 46. + uTime * 13.), k = step(1. - uGlitch * .55, h1(band)); uv.x += (h1(band + 3.) - .5) * .09 * uGlitch * k; uv.y += (h1(floor(uTime * 24.)) - .5) * .012 * uGlitch; }
          vec2 q = uv - .5; float r2 = dot(q, q), ca = uCA * (1. + uGlitch * 6.) * (.4 + r2 * 3.2);
          vec3 c = max(vec3(texture2D(tMap, uv + q * ca).r, texture2D(tMap, uv).g, texture2D(tMap, uv - q * ca).b), 0.);
          if (uDof > 0.) { // 景深：離對焦距離越遠越糊。俯視時畫面上下緣會微微失焦，像在拍一個模型屋
            float z = viewZ(uv), coc = clamp((abs(z - uFocus) - uDofR) / (uFocus * .45 + .4), 0., 1.) * uDof;
            if (coc > .0007) { float rn = h(gl_FragCoord.xy) * 6.2832; vec3 acc = c; float n = 1.; for (int i = 0; i < 12; i++) { if (float(i) >= uDofN) break; float fi = float(i) + .5, a = rn + fi * 2.39996, rr = sqrt(fi / uDofN) * coc; acc += min(texture2D(tMap, uv + vec2(cos(a) / uAspect, sin(a)) * rr).rgb, vec3(12.)); n += 1.; } c = acc / n; }
          }
          c *= mix(1., texture2D(tAO, uv).r, uAO);
          c += texture2D(tBloom, uv).rgb * uBloom; c *= uEx; c = aces(c);
          float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat * (1. - uGray)); c *= mix(uLo, uHi, smoothstep(.03, .7, l));
          float v = length(q * vec2(1.08 * min(uAspect / 1.78, 1.2), 1.2)); c *= 1. - (uVig + uPulse * .22) * smoothstep(.26, .86, v);
          c = mix(c, c * uTint * 1.3 + uTint * .04, uTintA); c = mix(c, uFlash, uFlashA);
          c *= 1. - uFade; c = pow(max(c, 0.), vec3(1. / (2.2 * uGam))); c = max((c - uCrush) / (1. - uCrush), 0.); /* 暗部壓掉一點（在螢幕的亮度上壓，不是在線性光上：那樣會把月光下的地面整片壓成黑的） */
          float g = h(gl_FragCoord.xy) - .5, lum = dot(c, vec3(.3, .6, .1)); c += g * uGrain * (.45 + .55 * smoothstep(0., .5, lum)) * (1. - uFade); c += (h1(floor(uv.y * 320.) + floor(uTime * 30.)) - .5) * .06 * uGlitch; c += (h(gl_FragCoord.yx + 7.) - .5) / 255.;
          gl_FragColor = vec4(c, 1.);
        }`, {
        tMap: { value: null }, tBloom: { value: null }, uLo: { value: new T.Vector3(1, 1, 1) }, uHi: { value: new T.Vector3(1, 1, 1) }, uFlash: { value: new T.Vector3(1, 1, 1) }, uTint: { value: new T.Vector3(1, 0.2, 0.15) },
        uEx: { value: 1 }, uBloom: { value: 0.5 }, uVig: { value: 0.6 }, uSat: { value: 0.9 }, uGrain: { value: 0.07 }, uCA: { value: 0.0015 }, uFlashA: { value: 0 }, uTintA: { value: 0 }, uFade: { value: 0 }, uGlitch: { value: 0 }, uPulse: { value: 0 }, uSeed: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1.78 }, uGray: { value: 0 }, uGam: { value: 1 }, uCrush: { value: 0 },
        tAO: { value: null }, tDepth: { value: null }, uAO: { value: 0 }, uNear: { value: 1 }, uFar: { value: 100 }, uFocus: { value: 30 }, uDofR: { value: 5 }, uDof: { value: 0 }, uDofN: { value: 8 },
      }),
      // 環境光遮蔽：從深度還原每個點的位置和法線，看它附近有多少東西擋住。半解析度算，再順著深度糊一次
      ao: fsq(`varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 uPx, uTan; uniform float uNear, uFar, uR, uN, uK;
        float vz(vec2 p){ float z = texture2D(tDepth, p).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        vec3 P(vec2 p){ float z = vz(p); return vec3((p * 2. - 1.) * uTan * z, -z); }
        void main(){
          vec3 p = P(vUv); if (-p.z > uFar * .97) { gl_FragColor = vec4(1.); return; }
          vec3 r1 = P(vUv + vec2(uPx.x, 0.)) - p, l1 = p - P(vUv - vec2(uPx.x, 0.)), u1 = P(vUv + vec2(0., uPx.y)) - p, d1 = p - P(vUv - vec2(0., uPx.y));
          vec3 dx = abs(r1.z) < abs(l1.z) ? r1 : l1, dy = abs(u1.z) < abs(d1.z) ? u1 : d1, n = normalize(cross(dx, dy));
          float rn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, occ = 0., rad = uR / -p.z;
          for (int i = 0; i < 16; i++) { if (float(i) >= uN) break; float fi = float(i) + .5, a = rn + fi * 2.39996, rr = sqrt(fi / uN) * rad; vec3 v = P(vUv + vec2(cos(a), sin(a)) * rr / uTan * .5) - p; float d2 = dot(v, v); occ += max(0., dot(v, n) - .012 * -p.z * .08 - .01) / (d2 + .004) * smoothstep(uR * uR * 2.2, uR * uR * .5, d2); }
          gl_FragColor = vec4(vec3(clamp(1. - occ * uK * uR / uN, 0., 1.)), 1.);
        }`, { tDepth: { value: null }, uPx: { value: new T.Vector2() }, uTan: { value: new T.Vector2(1, 1) }, uNear: { value: 1 }, uFar: { value: 100 }, uR: { value: 0.55 }, uN: { value: 8 }, uK: { value: 1.1 } }),
      aoBlur: fsq(`varying vec2 vUv; uniform sampler2D tMap, tDepth; uniform vec2 uPx; uniform float uNear, uFar;
        float vz(vec2 p){ float z = texture2D(tDepth, p).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        void main(){ float zc = vz(vUv), s = 0., w = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 o = vec2(float(x), float(y)) * uPx; float k = exp(-abs(vz(vUv + o) - zc) * 40. / zc); s += texture2D(tMap, vUv + o).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.); }`,
        { tMap: { value: null }, tDepth: { value: null }, uPx: { value: new T.Vector2() }, uNear: { value: 1 }, uFar: { value: 100 } }),
    };
  }
  size(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (w === this.w && h === this.h && this.msaa === this.o.msaa) return;
    this.free(); this.w = w; this.h = h; this.msaa = this.o.msaa;
    const rt = (a, b, o = {}) => new T.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
    const depth = new T.DepthTexture(w, h); depth.type = T.UnsignedIntType; this.depth = depth; // 深度另外存成貼圖：環境光遮蔽和景深都要用
    this.main = rt(w, h, { depthBuffer: true, samples: this.o.msaa, depthTexture: depth }); this.mips = [0, 1, 2, 3, 4].map(i => rt(w / 2 ** (i + 1), h / 2 ** (i + 1)));
    this.aoA = rt(w / 2, h / 2, { type: T.UnsignedByteType }); this.aoB = rt(w / 2, h / 2, { type: T.UnsignedByteType });
  }
  free() { for (const t of [this.main, this.aoA, this.aoB, this.depth, ...(this.mips || [])]) t?.dispose(); }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.quad.render(this.r); }
  render(scene, cam) {
    const { r, m, o } = this; r.setRenderTarget(this.main); r.clear(); r.render(scene, cam);
    const tanY = Math.tan((cam.fov * Math.PI) / 360), ou = m.out.uniforms; ou.tDepth.value = this.depth; ou.uNear.value = cam.near; ou.uFar.value = cam.far;
    if (o.ao) {
      const a = m.ao.uniforms, b = m.aoBlur.uniforms; a.tDepth.value = b.tDepth.value = this.depth; a.uPx.value.set(2 / this.w, 2 / this.h); a.uTan.value.set(tanY * cam.aspect, tanY); a.uNear.value = b.uNear.value = cam.near; a.uFar.value = b.uFar.value = cam.far; a.uN.value = o.ao; a.uR.value = this.aoR ?? 0.55;
      this.pass(m.ao, this.aoA); b.tMap.value = this.aoA.texture; b.uPx.value.set(2 / this.w, 2 / this.h); this.pass(m.aoBlur, this.aoB); ou.tAO.value = this.aoB.texture; ou.uAO.value = this.aoK ?? 0.8;
    } else { ou.tAO.value = this.main.texture; ou.uAO.value = 0; }
    ou.uDof.value = o.dof ? this.dof ?? 0 : 0; ou.uDofN.value = o.dof || 1; ou.uFocus.value = this.focus ?? 30; ou.uDofR.value = this.dofR ?? 5;
    if (o.bloom) {
      const d = m.down.uniforms, u = m.up.uniforms; let src = this.main; d.uThr.value = 1.05;
      for (let i = 0; i < 5; i++) { d.tMap.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); this.pass(m.down, this.mips[i]); d.uThr.value = 0; src = this.mips[i]; }
      r.autoClear = false; for (let i = 4; i > 0; i--) { const s = this.mips[i]; u.tMap.value = s.texture; u.uPx.value.set(1 / s.width, 1 / s.height); this.pass(m.up, this.mips[i - 1]); } r.autoClear = true;
    }
    const u = m.out.uniforms; u.tMap.value = this.main.texture; u.tBloom.value = this.mips[0].texture; if (!o.bloom) u.uBloom.value = 0; u.uAspect.value = this.w / this.h; u.uSeed.value = (u.uSeed.value + 1.7) % 97;
    this.pass(m.out, null);
  }
}

// 鏡頭：從南邊斜上方往下看。frame(x0, z0, x1, z1) 把一塊地面框進畫面，其他都自動算
const _t = new T.Vector3(), _u = new T.Vector3(), _fc = new T.Color();
// 飄在空氣裡的灰塵：近景時才看得到。一團點在鏡頭看的地方附近繞，飄出去的從另一邊補進來
class Dust {
  constructor(n = 420) {
    const p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); s[i] = Math.random(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('aS', new T.BufferAttribute(s, 1));
    this.u = { uC: { value: new T.Vector3() }, uBox: { value: new T.Vector3(11, 3.2, 11) }, uT: { value: 0 }, uPx: { value: 20 }, uCol: { value: new T.Color('#8a9aa8') }, uA: { value: 0 } };
    this.m = new T.Points(g, new T.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
      vertexShader: 'attribute float aS; uniform vec3 uC, uBox; uniform float uT, uPx; varying float vA; void main(){ vec3 p = position; p.y += uT * .011 * (aS - .35); p.x += sin(uT * .21 + position.z * 20.) * .012; p.z += cos(uT * .17 + position.x * 17.) * .012; p = fract(p - uC / uBox + .5) - .5; vec3 e = 1. - smoothstep(.36, .5, abs(p)); vec4 mv = viewMatrix * vec4(p * uBox + uC, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * (.4 + aS) / max(.35, -mv.z); vA = e.x * e.y * e.z * smoothstep(.25, 1.1, -mv.z) * (.35 + .65 * aS); }',
      fragmentShader: 'uniform vec3 uCol; uniform float uA; varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uCol * smoothstep(.5, .08, d) * vA * uA, 1.); }' }));
    this.m.frustumCulled = false; this.m.renderOrder = 5;
  }
}

export class Director {
  constructor() {
    this.cam = new T.PerspectiveCamera(26, 16 / 9, 2, 260); this.pitch = (61 * Math.PI) / 180; this.c = new T.Vector3(20, 0, 12); this.L = 50; this.want = { x: 20, z: 12, L: 50 }; this.sh = 0; this.t = 0; this.k = 1.6; this.hand = 1; this.roll = 0; this.zoom = 1; this.top = 0.07; this.bot = 0.13;
    // 自由鏡頭（大廳的近景展示、開場運鏡、抓到人的特寫）：w 是混合比例，0＝平常的俯視、1＝完全照 pos／look 擺
    this.fr = { pos: new T.Vector3(), look: new T.Vector3(), fov: 30, w: 0, to: 0, k: 1 }; this.focus = 50; this._p = new T.Vector3(); this._l = new T.Vector3();
  }
  // 切到自由鏡頭。cut＝直接切過去；不然用 secs 秒滑過去
  shot(pos, look, fov = 30, o = {}) { const f = this.fr; f.pos.set(...pos); f.look.set(...look); f.fov = fov; f.to = 1; f.k = 1 / Math.max(0.01, o.secs ?? 1); if (o.cut) f.w = 1; }
  release(secs = 1.6, cut = false) { const f = this.fr; f.to = 0; f.k = 1 / Math.max(0.01, secs); if (cut) f.w = 0; }
  // 算出要多遠才框得住。top／bot：畫面上下要留給介面的比例
  fit(x0, z0, x1, z1) {
    const c = this.cam, vf = (c.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * c.aspect), sp = Math.sin(this.pitch), cp = Math.cos(this.pitch), xh = (x1 - x0) / 2, zh = (z1 - z0) / 2 + 0.8;
    const use = 1 - this.top - this.bot, L1 = xh / Math.tan(hf) + zh * cp, L2 = (zh * sp) / (Math.tan(vf) * use); const L = Math.max(L1, L2) * 1.04;
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 + ((this.bot - this.top) * L * Math.tan(vf)) / sp, L };
  }
  frame(x0, z0, x1, z1, cut = false) { this.want = this.fit(x0, z0, x1, z1); if (cut) { this.c.set(this.want.x, 0, this.want.z); this.L = this.want.L; } }
  shake(v) { this.sh = Math.max(this.sh, v); }
  update(dt) {
    this.t += dt; const k = 1 - Math.exp(-this.k * dt), w = this.want; this.c.x += (w.x - this.c.x) * k; this.c.z += (w.z - this.c.z) * k; this.L += (w.L - this.L) * k; this.sh = damp(this.sh, 0, 5, dt); const f = this.fr; f.w += clamp(f.to - f.w, -dt * f.k, dt * f.k); this.apply();
  }
  apply() {
    const c = this.cam, t = this.t, n = this.hand * 0.05, s = this.sh * 0.5, L = this.L / this.zoom, sp = Math.sin(this.pitch), cp = Math.cos(this.pitch);
    const P = this._p.set(this.c.x + noise(t * 0.31) * n * 2 + noise(t * 23) * s, L * sp + noise(t * 0.27 + 9) * n + noise(t * 29 + 5) * s * 0.6, this.c.z + L * cp + noise(t * 0.23 + 21) * n), G = this._l.set(this.c.x + noise(t * 0.19 + 3) * n, 0, this.c.z + noise(t * 0.17 + 7) * n);
    let near = Math.max(1, L - 40), far = L + 60, fov = 26; const f = this.fr;
    if (f.w > 0.0005) { const e = f.w * f.w * (3 - 2 * f.w), hs = this.hand * 0.012, sk = s * 0.12; P.lerp(_t.copy(f.pos).add(_u.set(noise(t * 0.4) * hs + noise(t * 23) * sk, noise(t * 0.33 + 9) * hs + noise(t * 29) * sk, noise(t * 0.29 + 4) * hs)), e); G.lerp(_t.copy(f.look).add(_u.set(noise(t * 0.21 + 3) * hs, noise(t * 0.26 + 7) * hs, 0)), e); fov = lerp(26, f.fov, e); near = lerp(near, 0.12, Math.min(1, e * 4)); far = lerp(far, 150, e); }
    c.position.copy(P); c.up.set(Math.sin(this.roll), Math.cos(this.roll), 0); c.lookAt(G); c.near = near; c.far = far; if (c.fov !== fov) c.fov = fov; c.updateProjectionMatrix(); this.focus = P.distanceTo(G); this.e = f.w;
  }
}

export class Stage {
  constructor(canvas, o = {}) {
    const r = (this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!o.keep }));
    r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false; r.setClearColor(0x000000, 1);
    this.q = ORDER.includes(o.q) ? o.q : 'high'; this.lock = !!o.q; this.scale = 1; this.Q = QUALITY[this.q];
    this.scene = new T.Scene(); this.pipe = new Pipe(r, this.Q); this.dir = new Director(); this.cam = this.dir.cam;
    this.hemi = new T.HemisphereLight('#8090a0', '#101010', 0.15); this.moon = new T.DirectionalLight('#a0c0e0', 0.2); this.moon.castShadow = this.Q.moon > 0; if (this.Q.moon) { const s = this.moon.shadow; s.mapSize.setScalar(this.Q.moon); s.bias = -0.0006; s.normalBias = 0.03; s.radius = 2; s.autoUpdate = false; s.needsUpdate = true; }
    this.scene.add(this.hemi, this.moon, this.moon.target); this.dust = new Dust(); this.scene.add(this.dust.m); this.scene.fog = new T.FogExp2(0x000000, 0.01); this.key = new T.PointLight('#e9eef2', 0, 7, 1.5); this.scene.add(this.key); this.shotLight = 0; /* 特寫時從鏡頭旁邊打的一盞補光，平常是暗的 */
    this.fx = { flash: 0, tint: 0, fade: 1, fadeTo: 0, fadeK: 2, glitch: 0, pulse: 0, fear: 0, gray: 0 }; this.t = 0; this.ft = []; this.look('cold'); this.cssW = 1280; this.cssH = 720;
    this._v = new T.Vector3();
  }
  look(name, over = {}) { // 換一款的色調與環境光
    const p = (this.lk = { ...LOOKS[name], ...over }), u = this.pipe.m.out.uniforms; u.uLo.value.set(...p.lo); u.uHi.value.set(...p.hi); u.uEx.value = p.ex * (this.gain || 1); u.uSat.value = p.sat; u.uVig.value = p.vig; u.uGrain.value = p.grain; u.uCA.value = p.ca; u.uBloom.value = p.bloom; u.uCrush.value = p.crush ?? 0; this.scene.fog.color.set(p.bg).lerp(_fc.set(p.sky), 0.1);
    this.hemi.color.set(p.sky); this.hemi.groundColor.set(p.gnd); this.hemi.intensity = p.hemi; this.dust?.u.uCol.value.set(p.sky).multiplyScalar(0.9); this.moon.color.set(p.moon[0]); this.moon.intensity = p.moon[1]; this.moonDir = [p.moon[2], p.moon[3]]; this.r.setClearColor(new T.Color(p.bg), 1);
  }
  // 亮度：0 暗（電影院）、1 標準、2 亮、3 很亮（白天的客廳）。暗部一起拉起來，不只是整體變亮
  bright(i) { const B = [[0.88, 0.94], [1, 1], [1.22, 1.13], [1.5, 1.28]][i] || [1, 1]; this.gain = B[0]; const u = this.pipe.m.out.uniforms; u.uEx.value = this.lk.ex * B[0]; u.uGam.value = B[1]; }
  // 月光陰影要涵蓋的範圍（整張地圖）。地圖建好、或場景裡不會動的東西變了之後呼叫
  moonOver(x0, z0, x1, z1) {
    const [azd, eld] = this.moonDir, az = (azd * Math.PI) / 180, el = (eld * Math.PI) / 180, d = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = Math.hypot(x1 - x0, z1 - z0) / 2 + 3;
    this.moon.target.position.set(cx, 0, cz); this.moon.position.set(cx, 0, cz).addScaledVector(d, 80); this.moon.target.updateMatrixWorld(); const c = this.moon.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 20; c.far = 140; c.updateProjectionMatrix(); this.moon.shadow.needsUpdate = true;
  }
  restill() { if (this.Q.moon) this.moon.shadow.needsUpdate = true; }
  setQ(q) { this.q = q; this.Q = QUALITY[q]; Object.assign(this.pipe.o, this.Q); const m = this.moon, s = m.shadow; m.castShadow = this.Q.moon > 0; if (this.Q.moon) { s.mapSize.setScalar(this.Q.moon); s.needsUpdate = true; } s.map?.dispose(); s.map = null; this.onQuality?.(this.Q); this.fit(this.cssW, this.cssH); }
  fit(w, h) {
    this.cssW = w; this.cssH = h; const d = Math.min(globalThis.devicePixelRatio || 1, this.Q.dpr) * this.scale, px = w * h * d * d, cap = 2.6e6, k = px > cap ? Math.sqrt(cap / px) : 1; // 4K 電視也不要真的畫到 4K
    this.r.setPixelRatio(d * k); this.r.setSize(w, h, false); this.pipe.size(w * d * k, h * d * k); const a = w / h; if (Math.abs(this.cam.aspect - a) > 1e-4) { this.cam.aspect = a; this.cam.updateProjectionMatrix(); }
  }
  // 特效
  flash(v = 0.8, c = [1, 1, 1]) { this.fx.flash = v; this.pipe.m.out.uniforms.uFlash.value.set(...c); }
  tint(v, c = [1, 0.16, 0.12]) { this.fx.tint = v; this.pipe.m.out.uniforms.uTint.value.set(...c); }
  fade(to, secs = 0.8) { this.fx.fadeTo = to; this.fx.fadeK = 1 / Math.max(0.01, secs); }
  glitch(v) { this.fx.glitch = Math.max(this.fx.glitch, v); }
  step(dt) {
    this.t += dt; const u = this.pipe.m.out.uniforms, f = this.fx; f.flash = damp(f.flash, 0, 7, dt); u.uFlashA.value = f.flash; u.uTintA.value = damp(u.uTintA.value, f.tint, 6, dt); f.glitch = damp(f.glitch, 0, 3.5, dt); u.uGlitch.value = f.glitch;
    f.fade += clamp(f.fadeTo - f.fade, -dt * f.fadeK, dt * f.fadeK); u.uFade.value = f.fade; u.uTime.value = this.t; u.uPulse.value = f.pulse; u.uGray.value = damp(u.uGray.value, f.gray, 3, dt);
    u.uCA.value = this.lk.ca * (1 + f.fear * 2.5); u.uVig.value = this.lk.vig + f.fear * 0.12; this.dir.update(dt);
  }
  draw() {
    // 景深：平常俯視整個畫面都是清楚的（不要那種拍模型屋的移軸感）；自由鏡頭（近景）時對焦在被看的東西上，遠處才糊。霧：近景時濃一點，走廊盡頭才會沉進黑裡
    const e = this.dir.e || 0, P = this.pipe, fg = this.lk.fog || [0.01, 0.04]; P.focus = this.dir.focus; P.dofR = lerp(this.dir.focus * 0.1, this.shotDofR ?? 1.2, e); P.dof = lerp(0, this.shotDof ?? 0.007, e) * (this.dofK ?? 1); this.scene.fog.density = lerp(fg[0], fg[1], e); this.key.intensity = (this.shotLight || 0) * e * e; if (this.key.intensity > 0) this.key.position.copy(this.cam.position).add(this._v.set(0.25, -0.45, 0)); P.aoR = lerp(0.55, 0.4, e); P.aoK = this.aoK ?? 0.8;
    const du = this.dust.u; du.uA.value = e * (this.Q.dof ? 0.26 : 0); this.dust.m.visible = du.uA.value > 0.01; if (this.dust.m.visible) { du.uT.value = this.t; du.uC.value.copy(this.dir._l); du.uPx.value = this.pipe.h * 0.014; } // 灰塵只在近景出現
    this.r.info.reset(); this.pipe.render(this.scene, this.cam);
  }
  // 世界座標 → 畫面上的 CSS 像素（給名牌、提示用）。回傳 [x, y, 在不在鏡頭前]
  project(x, y, z) { const v = this._v.set(x, y, z).project(this.cam); return [(v.x * 0.5 + 0.5) * this.cssW, (-v.y * 0.5 + 0.5) * this.cssH, v.z < 1]; }
  // 量最近的畫面時間，太慢就自動降（先降解析度，再降畫質）
  meter(ms) {
    if (this.lock) return; const a = this.ft; a.push(ms); if (a.length < 90) return; const s = [...a].sort((x, y) => x - y), md = s[45]; a.length = 0;
    // 上一次降了之後有沒有變快？沒有的話，是螢幕本身的更新率就這麼低（例如 30Hz 的電視），降了也沒用：改回來，以後不再試
    if (this.tried) { const t = this.tried; this.tried = null; if (md > t.md * 0.92) { this.scale = t.scale; if (t.q !== this.q) this.setQ(t.q); this.fit(this.cssW, this.cssH); this.lock = true; return; } }
    if (md > 24) { const before = { md, scale: this.scale, q: this.q }; if (this.scale > 0.74) this.scale *= 0.86; else { const i = ORDER.indexOf(this.q); if (i < 2) { this.scale = 1; this.setQ(ORDER[i + 1]); } else if (this.scale > 0.5) this.scale *= 0.86; else return; } this.tried = before; this.fit(this.cssW, this.cssH); }
  }
}
