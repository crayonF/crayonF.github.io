import * as THREE from 'three';
import { scene } from './core.js?v=20261224f';
import { Q, TREE_R, SEA_R, SEA_N, boostSea } from './config.js?v=20261224f';
import { pointScale } from './particles.js?v=20261224f';
import { state } from './state.js?v=20261224f';

/* ==================== 地面星海 ==================== */
// 不用光圈：整片地面铺满闪烁星粒，差速慢旋 + 径向涌浪 + 独立闪烁相位，
// 远端渐隐融入夜幕，形成"星海"而非环带。运动全在顶点着色器由 uTime 驱动
// 与树保持距离：树基外留一圈空白岸线，只余深蓝星云底色
const SEA_IN = TREE_R + 1.8;

const ICE = new THREE.Color(0.66, 0.82, 1.00);
const WHITE = new THREE.Color(0.92, 0.96, 1.00);
const BLUE = new THREE.Color(0.38, 0.58, 1.00);
const GOLD = new THREE.Color(1.00, 0.80, 0.45);
const CHAMP = new THREE.Color(1.00, 0.92, 0.74);
const ROSE = new THREE.Color(1.00, 0.58, 0.76);

let seaMat;

function pickColor(out) {
  const k = Math.random();
  if (k < 0.34) out.copy(ICE);
  else if (k < 0.55) out.copy(WHITE);
  else if (k < 0.72) out.copy(BLUE);
  else if (k < 0.86) out.copy(GOLD);
  else if (k < 0.94) out.copy(CHAMP);
  else out.copy(ROSE);
  return out;
}

export function initSea() {
  const COUNT = Math.round(SEA_N * Q);
  const pos = new Float32Array(COUNT * 3);
  const rad = new Float32Array(COUNT);
  const ang = new Float32Array(COUNT);
  const siz = new Float32Array(COUNT);
  const seed = new Float32Array(COUNT);
  const tw = new Float32Array(COUNT);
  const col = new Float32Array(COUNT * 3);
  const tmp = new THREE.Color();

  for (let i = 0; i < COUNT; i++) {
    const r = Math.sqrt(SEA_IN * SEA_IN + Math.random() * (SEA_R * SEA_R - SEA_IN * SEA_IN));
    const a = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 0.22;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(a) * r;
    rad[i] = r;
    ang[i] = a;
    siz[i] = 0.035 + Math.random() * 0.055 + (Math.random() < 0.03 ? 0.10 + Math.random() * 0.06 : 0);
    seed[i] = Math.random();
    tw[i] = 0.6 + Math.random() * 2.4;
    pickColor(tmp);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aRadius', new THREE.BufferAttribute(rad, 1));
  g.setAttribute('aAngle', new THREE.BufferAttribute(ang, 1));
  g.setAttribute('aSize', new THREE.BufferAttribute(siz, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aTw', new THREE.BufferAttribute(tw, 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));

  seaMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelScale: { value: 1 },
      uBoost: { value: 0.7 },
      uOn: { value: 1 },
      uInner: { value: SEA_IN },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      uniform float uPixelScale;
      uniform float uBoost;
      uniform float uOn;
      uniform float uInner;
      attribute float aRadius;
      attribute float aAngle;
      attribute float aSize;
      attribute float aSeed;
      attribute float aTw;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        // 差速慢旋：内圈略快，整片海缓缓流转
        float swirl = uTime * (0.015 + 0.05 / (1.0 + aRadius * 0.18));
        float ang = aAngle + swirl;
        // 径向涌浪 + 角向细波：海面的起伏
        float swell = sin(aRadius * 0.32 - uTime * 0.7 + aSeed * 2.0) * 0.14
                    + sin(ang * 3.0 + uTime * 0.4) * 0.05;
        vec3 p = vec3(cos(ang) * aRadius, position.y + swell, sin(ang) * aRadius);
        // 独立相位闪烁：平方让亮灭更"星"
        float twk = 0.5 + 0.5 * sin(uTime * aTw + aSeed * 6.2831);
        float w = 0.30 + 0.70 * twk * twk;
        float fade = (1.0 - smoothstep(20.0, 32.0, aRadius))
                   * smoothstep(uInner, uInner + 2.0, aRadius);
        vColor = aColor * uBoost;
        vAlpha = w * uOn * fade;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixelScale / max(-mv.z, 0.001) * (0.75 + 0.45 * twk);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float a = smoothstep(0.5, 0.06, d);
        float core = smoothstep(0.18, 0.0, d);
        gl_FragColor = vec4(vColor * (1.0 + core * 0.8), a * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const pts = new THREE.Points(g, seaMat);
  pts.frustumCulled = false;
  scene.add(pts);
  return seaMat;
}

export function updateSea(t) {
  seaMat.uniforms.uTime.value = t;
  seaMat.uniforms.uPixelScale.value = pointScale();
  seaMat.uniforms.uBoost.value = boostSea(state.glow, state.finale);
}
