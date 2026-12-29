// 表面細節：讓「一整面同一個顏色」的材質有細細的凹凸、深淺不一的髒污、亮暗不均的反光。
// 做法是在材質的著色器裡加一小段：用一張可以無縫重複的雜訊貼圖，從三個方向貼上去（不需要模型有貼圖座標），
// 再用它去推法線（凹凸）、調粗糙度（哪裡亮哪裡霧）、壓暗顏色（髒）。佈景、牆、門、角色都共用這一套。
import * as T from '../vendor/three-kit.js';

let tex = null;
// 可無縫重複的雜訊。R：細顆粒｜G：大塊的雲狀斑｜B：一絲一絲的刮痕
function detailTex() {
  if (tex) return tex; const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  const rnd = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); }, sm = t => t * t * (3 - 2 * t);
  const layer = (nx, ny, k) => (x, y) => { const fx = (x / S) * nx, fy = (y / S) * ny, i = Math.floor(fx), j = Math.floor(fy), u = sm(fx - i), v = sm(fy - j), a = rnd(i % nx, j % ny, k), b = rnd((i + 1) % nx, j % ny, k), e = rnd(i % nx, (j + 1) % ny, k), f = rnd((i + 1) % nx, (j + 1) % ny, k); return a + (b - a) * u + (e - a) * v + (a - b - e + f) * u * v; };
  const g1 = layer(64, 64, 1), g2 = layer(128, 128, 2), c1 = layer(4, 4, 3), c2 = layer(8, 8, 4), c3 = layer(16, 16, 5), s1 = layer(6, 96, 6), s2 = layer(3, 40, 7);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; d[i] = (g1(x, y) * 0.6 + g2(x, y) * 0.4) * 255; d[i + 1] = (c1(x, y) * 0.5 + c2(x, y) * 0.3 + c3(x, y) * 0.2) * 255; d[i + 2] = (s1(x, y) * 0.6 + s2(x, y) * 0.4) * 255; d[i + 3] = 255; }
  g.putImageData(img, 0, 0); tex = new T.CanvasTexture(c); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.colorSpace = T.NoColorSpace; tex.anisotropy = 4; return tex;
}

// 幫一個標準材質加上表面細節。
// scale 每公尺重複幾次｜bump 凹凸有多深（公尺）｜rough 粗糙度上下浮動多少｜dirt 最髒的地方壓暗多少｜streak 刮痕佔凹凸的比例｜local：用物件自己的座標（會動的角色用這個，花紋才不會在身上滑）
// ro：幾何上有 ro 這個頂點屬性（0～1），粗糙度乘上它。寫實角色用：皮膚、布、頭髮、眼睛的反光不一樣，但共用一個材質
// tm：幾何上有 tm 這個頂點屬性（0～1）：是 1 的地方顏色乘上 mat.userData.tint.value（同一件袍子換顏色用）
// emiV：自發光照頂點顏色的明暗打折（數字是這個東西原本顏色的平均亮度），皺摺裡才不會也在發光
// wave：會飄的布和頭髮。幾何上要有 wv 這個頂點屬性（這個頂點飄多大）；mat.userData.wave.value 是時間
// fig：角色用。幾何上要有 glow 這個頂點屬性（這個頂點自己會亮多少）；mat.userData.fig.value = (被定身 0～1：整個人褪掉大半血色，像凍僵了, 自發光倍率, 0, 0)
export function detail(mat, o = {}) {
  const { scale = 4, bump = 0.003, rough = 0.2, dirt = 0.2, streak = 0.35, local = false, fig = false, wave = false, emiV = 0, ro = false, tm = false } = o, key = ['det', scale, bump, rough, dirt, streak, local ? 1 : 0, fig ? 1 : 0, wave ? 1 : 0, emiV ? emiV.toFixed(4) : 0, ro ? 1 : 0, tm ? 1 : 0].join('_'), prev = mat.onBeforeCompile; if (fig) mat.userData.fig = { value: new T.Vector4(0, 1, 0, 0) }; if (wave) mat.userData.wave = { value: 0 }; if (tm) mat.userData.tint = { value: new T.Color(1, 1, 1) };
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r); sh.uniforms.tDetail = { value: detailTex() }; sh.uniforms.uDet = { value: new T.Vector4(scale, bump, rough, dirt) }; if (fig) sh.uniforms.uFig = mat.userData.fig; if (wave) sh.uniforms.uWave = mat.userData.wave; if (tm) sh.uniforms.uTint = mat.userData.tint;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vDW; varying vec3 vDN;${fig ? ' attribute float glow; varying float vGlow;' : ''}${wave ? ' attribute float wv; uniform float uWave;' : ''}${ro ? ' attribute float ro; varying float vRo;' : ''}${tm ? ' attribute float tm; varying float vTm;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${fig ? 'vGlow = glow; ' : ''}${ro ? 'vRo = ro; ' : ''}${tm ? 'vTm = tm; ' : ''}${local ? 'vDW = transformed; vDN = objectNormal;' : 'vDW = (modelMatrix * vec4(transformed, 1.)).xyz; vDN = normalize(mat3(modelMatrix) * objectNormal);'}${wave ? ' transformed.x += sin(uWave + position.y * 5. + position.z * 3.) * .045 * wv; transformed.z += cos(uWave * 1.31 + position.y * 4. + position.x * 3.) * .04 * wv;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tDetail; uniform vec4 uDet; varying vec3 vDW; varying vec3 vDN;${fig ? ' uniform vec4 uFig; varying float vGlow;' : ''}${ro ? ' varying float vRo;' : ''}${tm ? ' uniform vec3 uTint; varying float vTm;' : ''}
vec3 detS(float s){ vec3 b = abs(vDN); b = b * b * b * b; b /= (b.x + b.y + b.z + 1e-5); vec3 p = vDW * s; return texture2D(tDetail, p.zy).rgb * b.x + texture2D(tDetail, p.xz).rgb * b.y + texture2D(tDetail, p.xy).rgb * b.z; }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (tm ? 'diffuseColor.rgb *= mix(vec3(1.), uTint, vTm); ' : '') + 'vec3 detF = detS(uDet.x), detC = detS(uDet.x * .19); diffuseColor.rgb *= 1. - uDet.w * smoothstep(.38, .78, detC.g) - uDet.w * .35 * (detF.r - .5);' + (fig ? ' { float fl = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(fl) * vec3(.74, .78, .84), uFig.x * .6); }' : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (ro ? 'roughnessFactor *= vRo; ' : '') + (fig ? 'roughnessFactor = mix(roughnessFactor, .9, uFig.x * .6); ' : '') + 'roughnessFactor = clamp(roughnessFactor + (detC.g - .5) * uDet.z * 1.6 + (detF.r - .5) * uDet.z * .6, .05, 1.);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + (fig ? '\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * uFig.y + vec3(.006, .009, .014) * uFig.x;' : '') + (emiV ? `\ntotalEmissiveRadiance *= clamp(dot(vColor.rgb, vec3(.3333)) / ${emiV.toFixed(4)}, 0., 1.3);` : ''))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float dh = mix(detF.r, detF.b, ${streak.toFixed(3)}) + detC.g * .6; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float fd = dot(sx, r1); if (abs(fd) > 1e-10) { vec3 gs = (dFdx(dh) * r1 + dFdy(dh) * r2) / fd * uDet.y; float gl = length(gs); if (gl > 1.2) gs *= 1.2 / gl; normal = normalize(normal - gs); } }`);
  };
  mat.customProgramCacheKey = () => key + (prev ? 'p' : ''); mat.needsUpdate = true; return mat;
}
