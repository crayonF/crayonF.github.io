import * as THREE from 'three';
import { scene } from './core.js?v=20261224a';
import { AURORA_INTENSITY } from './config.js?v=20261224a';

/* ==================== 极光天幕 ==================== */
// 反向球罩上的程序化极光：无缝方位角噪声 curtains + 垂直光射线 + 高空品红渐变，
// 叠一层深蓝紫星云薄雾与地平线微光，把纯黑背景抬成有层次的夜空。
// renderOrder 最先、不写不测深度， additive 叠在清屏色上，星与树其后正常叠加
const DOME_R = 170;

let auroraMat;

export function initAurora() {
  const geo = new THREE.SphereGeometry(DOME_R, 48, 32);
  auroraMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAurora: { value: AURORA_INTENSITY },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        vDir = normalize(wp - cameraPosition);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uAurora;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float az = atan(d.z, d.x);
        float el = d.y;
        // 用 (cos,sin) 圆柱坐标喂噪声，方位角绕一圈无缝
        vec2 cyl = vec2(cos(az), sin(az));
        float drift = uTime * 0.03;

        float band = fbm(cyl * 1.6 + vec2(drift, -drift * 0.6) + el * 1.5);
        float curtains = fbm(cyl * 3.6 + vec2(drift * 1.7, 0.0) + band * 1.2);
        // 28 为整数倍频，az wrap 处连续；射线更宽
        float rays = 0.6 + 0.4 * sin(az * 28.0 + band * 8.0 + uTime * 0.15);
        // 极光带整体下移贴近树梢 horizon，上下缘放宽 → 视角更低、铺得更广
        float mask = smoothstep(0.02, 0.16, el) * (1.0 - smoothstep(0.34, 0.62, el));
        // 大尺度 band 门控：留出暗隙，curtains 成弧而非整片洗白
        float shape = pow(max(curtains, 0.0), 2.6) * mask * smoothstep(0.32, 0.55, band);
        float glow = shape * (0.55 + 0.45 * rays);

        vec3 green = vec3(0.15, 0.95, 0.55);
        vec3 teal = vec3(0.10, 0.75, 0.85);
        vec3 magenta = vec3(0.75, 0.25, 0.85);
        vec3 pink = vec3(0.95, 0.45, 0.75);
        vec3 col = mix(green, teal, smoothstep(0.04, 0.26, el));
        col = mix(col, magenta, smoothstep(0.22, 0.48, el) * 0.7);
        col = mix(col, pink, (1.0 - smoothstep(0.00, 0.10, el)) * 0.5);
        vec3 aurora = col * glow * uAurora;

        // 星云薄雾：抬起纯黑，深蓝→紫随噪声过渡
        float neb = fbm(cyl * 1.3 + el * 0.8 + vec2(0.0, uTime * 0.008));
        vec3 haze = mix(vec3(0.06, 0.12, 0.30), vec3(0.22, 0.10, 0.38), neb)
                  * (0.016 + 0.03 * neb) * smoothstep(-0.05, 0.30, el);
        // 地平线微光：分开星海与夜空
        vec3 horizon = vec3(0.05, 0.10, 0.22) * exp(-abs(el - 0.02) * 9.0) * 0.32;

        gl_FragColor = vec4(aurora + haze + horizon, 1.0);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });

  const dome = new THREE.Mesh(geo, auroraMat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  return auroraMat;
}

export function updateAurora(t) {
  auroraMat.uniforms.uTime.value = t;
}

export function getAuroraMat() {
  return auroraMat;
}
