import * as THREE from 'three';
import { treeGroup } from './core.js?v=20261224f';
import { TREE_H, TREE_R, Q, RIBBON_TURNS, RIBBON_T_MAX } from './config.js?v=20261224f';
import { state } from './state.js?v=20261224f';

/* ==================== 螺旋彩带 ==================== */
const _rp = new THREE.Vector3();
export function ribbonPoint(t, target) {
  // 平滑圆锥螺旋：不随层叠枝裙剖面起伏，避免节点扭曲
  const y = 0.35 + t * (TREE_H - 1.2);
  const maxR = TREE_R * Math.pow(1 - t, 0.9);
  const a = t * Math.PI * 2 * RIBBON_TURNS + Math.PI * 0.35;
  const r = maxR * 1.045 + 0.07;
  return target.set(Math.cos(a) * r, y, Math.sin(a) * r);
}

let ribbonMat;
export function setRibbonReveal(v) { ribbonMat.uniforms.uReveal.value = v; }
export function getRibbonMat() { return ribbonMat; }

function buildRibbon() {
  const SEG = Math.round(360 * Q) + 60;
  const pos = new Float32Array((SEG + 1) * 2 * 3);
  const uv  = new Float32Array((SEG + 1) * 2 * 2);
  const idx = [];

  const c0 = new THREE.Vector3(), c1 = new THREE.Vector3();
  const tan = new THREE.Vector3(), rad = new THREE.Vector3(), side = new THREE.Vector3();

  for (let i = 0; i <= SEG; i++) {
    const t = (i / SEG) * RIBBON_T_MAX;
    ribbonPoint(t, c0);
    ribbonPoint(Math.min(t + 0.002, 1), c1);
    tan.subVectors(c1, c0).normalize();
    rad.set(c0.x, 0, c0.z).normalize();
    side.crossVectors(tan, rad).normalize();

    const w = 0.46 * (1 - t * 0.45);   // 彩带宽度，向上渐窄
    const k = i * 2;
    pos[k * 3]     = c0.x - side.x * w * 0.5;
    pos[k * 3 + 1] = c0.y - side.y * w * 0.5;
    pos[k * 3 + 2] = c0.z - side.z * w * 0.5;
    pos[(k + 1) * 3]     = c0.x + side.x * w * 0.5;
    pos[(k + 1) * 3 + 1] = c0.y + side.y * w * 0.5;
    pos[(k + 1) * 3 + 2] = c0.z + side.z * w * 0.5;

    uv[k * 2] = t * RIBBON_TURNS;       uv[k * 2 + 1] = 0;
    uv[(k + 1) * 2] = t * RIBBON_TURNS; uv[(k + 1) * 2 + 1] = 1;

    if (i < SEG) {
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 0.22 },
      uReveal: { value: 1 },   // 开场沿彩带逐段描线 0→1
      uMaxU: { value: RIBBON_T_MAX * RIBBON_TURNS },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 nrm = normalize(vec3(position.x, 0.0, position.z) + vec3(0.0001));
        vec3 p = position + nrm * sin(uv.x * 26.0 - uTime * 2.2) * 0.028;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uGlow;
      uniform float uReveal;
      uniform float uMaxU;
      varying vec2 vUv;
      void main() {
        float cut = uReveal * uMaxU;
        if (vUv.x > cut) discard;
        vec3 crimson = vec3(0.34, 0.045, 0.10);
        vec3 gold    = vec3(0.72, 0.55, 0.24);
        // 红金相间的斜纹
        float stripe = smoothstep(0.3, 0.7, 0.5 + 0.5 * sin((vUv.x * 3.0 + vUv.y * 0.6) * 6.2831));
        vec3 base = mix(crimson, gold, stripe * 0.8);
        // 沿彩带流动的高光
        float sheen = pow(0.5 + 0.5 * sin(vUv.x * 6.2831 * 2.0 - uTime * 1.7), 6.0);
        // 两侧金色描边
        float edge = smoothstep(0.14, 0.0, min(vUv.y, 1.0 - vUv.y));
        vec3 col = base * (0.42 + 0.38 * sheen)
                 + gold * edge * 0.5
                 + vec3(0.9, 0.8, 0.6) * sheen * 0.22;
        // 描线阶段的炽亮前锋（active 为 GLSL 保留字，不可用作变量名）
        float tracing = 1.0 - smoothstep(0.995, 1.0, uReveal);
        float lead = smoothstep(cut - 0.5, cut, vUv.x) * tracing;
        col += vec3(1.0, 0.75, 0.88) * lead * 1.6;
        gl_FragColor = vec4(col * uGlow, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  treeGroup.add(mesh);
  return mat;
}

export function initRibbon() {
  ribbonMat = buildRibbon();
}

export function updateRibbon(t) {
  ribbonMat.uniforms.uTime.value = t;
  // 未点亮时也保留可见的缎面底色与流动高光，避免彩带“消失”
  ribbonMat.uniforms.uGlow.value = Math.min(1.35,
    (0.5 + 0.6 * state.glow) * (1 - 0.45 * state.finale) + state.ribbonPulse * 0.55);
}
