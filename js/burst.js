import * as THREE from 'three';
import { scene } from './core.js?v=20261224b';
import { DOT, pointScale, allMats } from './particles.js?v=20261224b';

/* ==================== 星星爆裂粒子 ==================== */
// 环形复用的粒子池：CPU 更新位置 / 透明度，GPU 只负责绘制
const BURST_MAX = 900;
const burstPos   = new Float32Array(BURST_MAX * 3);
const burstCol   = new Float32Array(BURST_MAX * 3);
const burstSize  = new Float32Array(BURST_MAX);
const burstAlpha = new Float32Array(BURST_MAX);
const burstVel   = new Float32Array(BURST_MAX * 3);
const burstLife  = new Float32Array(BURST_MAX);
const burstMax   = new Float32Array(BURST_MAX);
let burstHead = 0;

const burstGeo = new THREE.BufferGeometry();
burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
burstGeo.setAttribute('aColor',   new THREE.BufferAttribute(burstCol, 3));
burstGeo.setAttribute('aSize',    new THREE.BufferAttribute(burstSize, 1));
burstGeo.setAttribute('aAlpha',   new THREE.BufferAttribute(burstAlpha, 1));

const burstMat = new THREE.ShaderMaterial({
  uniforms: {
    uMap: { value: DOT },
    uPixelScale: { value: pointScale() },
  },
  vertexShader: /* glsl */`
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3  aColor;
    uniform float uPixelScale;
    varying vec3  vColor;
    varying float vAlpha;
    void main() {
      vColor = aColor;
      vAlpha = aAlpha;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * uPixelScale / max(-mv.z, 0.001);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D uMap;
    varying vec3  vColor;
    varying float vAlpha;
    void main() {
      if (vAlpha < 0.01) discard;
      vec4 tex = texture2D(uMap, gl_PointCoord);
      if (tex.a < 0.02) discard;
      gl_FragColor = vec4(vColor * 2.2, tex.a * vAlpha);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
allMats.push(burstMat);

const burstPoints = new THREE.Points(burstGeo, burstMat);
burstPoints.frustumCulled = false;
scene.add(burstPoints);

const _bc = new THREE.Color();
const _white = new THREE.Color(0xffffff);
export function spawnBurst(worldPos, color, count = 70, power = 1) {
  for (let n = 0; n < count; n++) {
    const i = burstHead = (burstHead + 1) % BURST_MAX;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    const sp = (1.2 + Math.random() * 3.2) * power;
    burstVel[i * 3]     = Math.sin(ph) * Math.cos(th) * sp;
    burstVel[i * 3 + 1] = Math.cos(ph) * sp + 0.8 * power;
    burstVel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * sp;
    burstPos[i * 3]     = worldPos.x + (Math.random() - 0.5) * 0.15;
    burstPos[i * 3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.15;
    burstPos[i * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.15;
    _bc.copy(color).lerp(_white, Math.random() * 0.6);
    burstCol[i * 3] = _bc.r; burstCol[i * 3 + 1] = _bc.g; burstCol[i * 3 + 2] = _bc.b;
    burstSize[i] = 0.05 + Math.random() * 0.1;
    burstMax[i] = burstLife[i] = 0.7 + Math.random() * 0.9;
    burstAlpha[i] = 1;
  }
}

export function updateBursts(dt) {
  let any = false;
  for (let i = 0; i < BURST_MAX; i++) {
    if (burstLife[i] <= 0) continue;
    any = true;
    burstLife[i] -= dt;
    if (burstLife[i] <= 0) { burstAlpha[i] = 0; continue; }
    const drag = 1 - 1.7 * dt;
    burstVel[i * 3]     *= drag;
    burstVel[i * 3 + 1]  = burstVel[i * 3 + 1] * drag - 2.4 * dt;
    burstVel[i * 3 + 2] *= drag;
    burstPos[i * 3]     += burstVel[i * 3] * dt;
    burstPos[i * 3 + 1] += burstVel[i * 3 + 1] * dt;
    burstPos[i * 3 + 2] += burstVel[i * 3 + 2] * dt;
    const k = burstLife[i] / burstMax[i];
    burstAlpha[i] = k * k;
  }
  if (any) {
    burstGeo.attributes.position.needsUpdate = true;
    burstGeo.attributes.aAlpha.needsUpdate = true;
    burstGeo.attributes.aColor.needsUpdate = true;
    burstGeo.attributes.aSize.needsUpdate = true;
  }
}
