import * as THREE from 'three';
import { renderer, camera } from './core.js?v=20261224g';
import { POINT_COMP } from './config.js?v=20261224g';

/* ==================== 透视点尺寸换算 ==================== */
const _dsize = new THREE.Vector2();
export function pointScale() {
  renderer.getDrawingBufferSize(_dsize);
  // 视野拉远后粒子视径 ∝ 1/dist 变小：像素换算同步放大 1.16 补偿，保树/星海读得清
  return POINT_COMP * _dsize.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5));
}

/* ==================== 粒子贴图 ==================== */
function makeDotTexture() {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0.00, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.60, 'rgba(255,255,255,0.16)');
  g.addColorStop(1.00, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
export const DOT = makeDotTexture();

/* ==================== 通用粒子材质 ==================== */
// 登记所有粒子材质，resize 时统一刷新 uPixelScale
export const allMats = [];
// 参与开场“星尘聚树”的材质，intro 统一驱动 uForm
export const formMats = [];

export function setForm(v) {
  for (const m of formMats) m.uniforms.uForm.value = v;
}

export function makeParticleMaterial({ twinkle = 0, boost = 1, hide = 0 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime:       { value: 0 },
      uMap:        { value: DOT },
      uPixelScale: { value: pointScale() },
      uTwinkle:    { value: twinkle },
      uBoost:      { value: boost },
      uForm:       { value: 1 },   // 0=星尘散落 1=归位成形
      uHide:       { value: hide }, // 1=成形前完全隐藏（彩灯/顶星/地面）
      uOn:         { value: 1 },   // 总开关，开场前整组淡入
      uSpin:       { value: 0 },   // 抵消组旋转/旋入 swirl，让散落冰晶保持满屏机位朝向
      uCenter:     { value: new THREE.Vector3(0, 7, 0) }, // 散落冰晶中心（本地坐标），呼吸缩放锚点
      uScatterScale: { value: 1 }, // 竖屏冰晶占比小→粒子同步收细，防 additive 过曝
    },
    vertexShader: /* glsl */`
      attribute float aSize;
      attribute float aPhase;
      attribute vec3  aColor;
      attribute vec3  aScatter;
      attribute float aDelay;

      uniform float uTime;
      uniform float uPixelScale;
      uniform float uTwinkle;
      uniform float uForm;
      uniform float uHide;
      uniform float uOn;
      uniform float uSpin;
      uniform vec3  uCenter;
      uniform float uScatterScale;

      varying vec3  vColor;
      varying float vAlpha;

      void main() {
        float w = 1.0;
        if (uTwinkle > 0.0) {
          w = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase * 6.2831);
          w = mix(1.0, w, uTwinkle);
        }
        // 开场：星尘自 aScatter 旋入目标位置，aDelay 让树自底向上成形
        float f = smoothstep(aDelay, aDelay + 0.30, uForm);
        float cs = cos(uSpin), sn = sin(uSpin);
        vec3 sc = aScatter;
        sc.xz = mat2(cs, -sn, sn, cs) * sc.xz;
        // 冰晶呼吸：绕晶心微缩放，散落态更有生命感
        vec3 cen = uCenter;
        cen.xz = mat2(cs, -sn, sn, cs) * cen.xz;
        sc = cen + (sc - cen) * (1.0 + 0.028 * sin(uTime * 0.85));
        // 径向追光：光波沿晶臂向外跑，冰晶闪烁成脉络
        float rr = length(vec2(length(sc.xz), sc.y - cen.y));
        float chase = 0.7 + 0.45 * sin(uTime * 2.6 - rr * 0.85);
        w = mix(w, chase, (1.0 - f) * 0.8);
        vec3 p = mix(sc, position, f);
        // 汇聚路径升级：切向卷吸 + 上拱弧，冰晶碎散后旋升注入树位
        float arc = sin(3.14159265 * f);
        vec3 tdir = normalize(vec3(-p.z, 0.0, p.x) + vec3(1e-4, 0.0, 1e-4));
        p += tdir * (arc * (0.5 + 1.5 * aPhase) * 1.15);
        p.y += arc * (0.35 + 1.5 * fract(aPhase * 7.31));
        float ang = (1.0 - f) * uTime * 0.32 + f * (1.0 - f) * 5.0;
        float ca = cos(ang), sa = sin(ang);
        p.xz = mat2(ca, -sa, sa, ca) * p.xz;
        // 散落态冰蓝带紫晕 → 飞行途中粉白热色 → 归位冷却为本色
        vec3 ice = mix(vec3(0.62, 0.86, 1.0), vec3(0.78, 0.66, 1.0), fract(aPhase * 3.7) * 0.55) * 1.25;
        vec3 fly = mix(ice, vec3(1.0, 0.72, 0.86) * 1.15, smoothstep(0.06, 0.42, f));
        vColor = mix(fly, aColor, smoothstep(0.55, 1.0, f));
        vAlpha = w * uOn * mix(1.0, f, uHide) * mix(0.6, 1.0, f);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelScale / max(-mv.z, 0.001) * (0.75 + 0.35 * w) * (1.0 + 0.45 * (1.0 - f)) * mix(uScatterScale, 1.0, f);
        gl_Position  = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap;
      uniform float uBoost;

      varying vec3  vColor;
      varying float vAlpha;

      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.02) discard;
        gl_FragColor = vec4(vColor * uBoost, tex.a * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  allMats.push(mat);
  formMats.push(mat);
  return mat;
}

export function makeGeometry(pos, col, siz, pha, scatter = null, delay = null) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor',   new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize',    new THREE.BufferAttribute(siz, 1));
  g.setAttribute('aPhase',   new THREE.BufferAttribute(pha, 1));
  g.setAttribute('aScatter', new THREE.BufferAttribute(scatter || pos.slice(), 3));
  g.setAttribute('aDelay',   new THREE.BufferAttribute(delay || new Float32Array(siz.length), 1));
  return g;
}

export function updatePointScale() {
  const s = pointScale();
  allMats.forEach(m => { m.uniforms.uPixelScale.value = s; });
}
