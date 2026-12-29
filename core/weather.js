// 雨和雪：在一個方盒子裡往下掉的點，掉到地上的從上面補回來。只是畫面，規則不看它。
import * as T from '../vendor/three-kit.js';

export class Fall {
  // o：{ box: [x0, z0, x1, z1] 下在哪一塊, top 從多高掉下來, n 幾顆, speed 每秒掉幾公尺, size 大小, col 顏色, a 亮度, sway 左右飄多遠（公尺）, slant: [x, z] 被風吹斜多少, streak 拉成細長的雨絲（1 是圓點） }
  constructor(o) {
    const { box, top = 5, n = 900, speed = 9, size = 1, col = '#aebccc', a = 0.5, sway = 0.1, slant = [0, 0], streak = 1 } = o, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); s[i] = Math.random(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('aS', new T.BufferAttribute(s, 1)); this.size = size * streak; this.a = a;
    this.u = { uMin: { value: new T.Vector3(box[0], 0, box[1]) }, uBox: { value: new T.Vector3(box[2] - box[0], top, box[3] - box[1]) }, uT: { value: 0 }, uV: { value: speed / top }, uPx: { value: 20 }, uCol: { value: new T.Color(col) }, uA: { value: a }, uSway: { value: sway }, uSlX: { value: slant[0] }, uSlZ: { value: slant[1] }, uStreak: { value: streak } };
    this.m = new T.Points(g, new T.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
      vertexShader: 'attribute float aS; uniform vec3 uMin, uBox; uniform float uT, uV, uPx, uSway, uSlX, uSlZ; varying float vA; void main(){ vec3 p = position; p.y = fract(p.y - uT * uV * (.7 + .6 * aS)); vec3 q = uMin + p * uBox; float f = (1. - p.y) * uBox.y; q.x += sin(uT * (.6 + aS) + position.z * 31.) * uSway + uSlX * f; q.z += cos(uT * (.5 + aS * .7) + position.x * 27.) * uSway + uSlZ * f; vec4 mv = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * (.5 + aS) / max(.35, -mv.z); vA = smoothstep(0., .06, p.y) * smoothstep(1., .9, p.y) * (.4 + .6 * aS); }',
      fragmentShader: 'uniform vec3 uCol; uniform float uA, uStreak; varying float vA; void main(){ vec2 c = (gl_PointCoord - .5) * vec2(uStreak, 1.); float d = length(c); gl_FragColor = vec4(uCol * smoothstep(.5, .1, d) * vA * uA, 1.); }' }));
    this.m.frustumCulled = false; this.m.renderOrder = 5;
  }
  update(stage, k = 1) { this.u.uT.value = stage.t; this.u.uPx.value = stage.pipe.h * 0.014 * this.size; this.u.uA.value = this.a * k; }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); }
}
