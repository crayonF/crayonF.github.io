import * as THREE from 'three';
import { scene, treeGroup, camera } from './core.js?v=20261224a';
import { TREE_H, TREE_R, Q, treeSkirt, SNOW_N, SNOW_RANGE, SNOW_TOP, SNOW_SIZE, SNOW_OPACITY,
  BG_STAR_SIZE, BG_STAR_OPACITY, N_TREE, N_SPIRAL, N_EXTRA, N_TOPSTAR, N_GROUND, N_BGSTARS,
  boostTree, boostLight, boostGround } from './config.js?v=20261224a';
import { DOT, makeParticleMaterial, makeGeometry } from './particles.js?v=20261224a';
import { state } from './state.js?v=20261224a';
import { initSea, updateSea } from './starsea.js?v=20261224a';
import { initAurora, updateAurora } from './aurora.js?v=20261224a';

/* ==================== 粒子世界 ==================== */
// 树主体 / 螺旋彩灯 / 顶部星星 / 地面光晕 / 飘雪 / 背景星空
let treeMat, lightMat, starMat, groundMat;
// 开场 intro 需要单独驱动各组亮度 / 淡入
export const worldMats = {};
let snowGeo, snowPos;
let treeGeo, lightGeo;
let scatterSpin0 = 0;
const _sv = new THREE.Vector3();
const _sd = new THREE.Vector3();
const SNOW_COUNT = Math.round(SNOW_N * Q);
const snowSpeeds = new Float32Array(SNOW_COUNT);

// 开场星尘云：初始占位散落位置，replay 时按爆散机位重塑为满屏旋涡星系
function dustCloud(out, i) {
  const u = Math.random() * 2 - 1;
  const a = Math.random() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  const r = 3.5 + Math.pow(Math.random(), 0.7) * 5.5;
  out[i * 3]     = Math.cos(a) * s * r;
  out[i * 3 + 1] = 6.8 + u * r * 0.62;
  out[i * 3 + 2] = Math.sin(a) * s * r;
}

// 满屏六出冰晶雪花：以爆散时刻机位反投影铺满视口（六主臂+±60° 枝晶+六角核+_tip 星芒+疏晕），
// 写入 treeGroup 本地坐标；uSpin 每帧抵消组旋转与 swirl，保持冰晶朝向屏幕
export function reshapeScatter() {
  camera.updateMatrixWorld(true);
  const th0 = treeGroup.rotation.y;
  scatterSpin0 = th0;
  const c0 = Math.cos(-th0), s0 = Math.sin(-th0);
  const aspect = Math.min(2, Math.max(0.4, camera.aspect));
  // 竖屏按宽适配、横屏按高适配：保证六臂完整入画且屏幕各向同性
  const S = 0.95 * Math.min(1, aspect);
  const kx = S / aspect;
  const ARM = Math.PI / 3, LEN = 1.0;
  // 晶心：机位正前方深度 33 处的本地坐标，供呼吸缩放锚定
  _sd.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const cx = camera.position.x + _sd.x * 33;
  const cy = camera.position.y + _sd.y * 33;
  const cz = camera.position.z + _sd.z * 33;
  const ucx = c0 * cx + s0 * cz, ucz = -s0 * cx + c0 * cz;
  for (const geo of [treeGeo, lightGeo]) {
    const attr = geo.attributes.aScatter;
    const arr = attr.array;
    for (let i = 0; i < attr.count; i++) {
      let nx, ny;
      const m = Math.random();
      if (m < 0.52) {
        // 主臂脊线：密度向臂尖渐疏，随机落入 ±60° 侧枝
        const base = Math.floor(Math.random() * 6) * ARM + Math.PI / 6;
        const t = Math.pow(Math.random(), 0.8);
        let bx = Math.cos(base) * t * LEN;
        let by = Math.sin(base) * t * LEN;
        if (t > 0.18 && Math.random() < 0.42) {
          const station = Math.floor(t * 5) / 5 + 0.1;
          const ba = base + (Math.random() < 0.5 ? 1 : -1) * ARM;
          const bl = (1.0 - station) * 0.42 * Math.pow(Math.random(), 0.7);
          bx = Math.cos(base) * station * LEN + Math.cos(ba) * bl;
          by = Math.sin(base) * station * LEN + Math.sin(ba) * bl;
        }
        const j = 0.016 + 0.02 * (1 - t);
        nx = (bx + (Math.random() - 0.5) * j) * kx;
        ny = (by + (Math.random() - 0.5) * j) * S;
      } else if (m < 0.62) {
        // 六角核板
        const th = Math.random() * Math.PI * 2;
        const rad = 0.10 + Math.pow(Math.random(), 0.6) * 0.10;
        const hex = Math.cos(Math.PI / 6) / Math.cos((th % ARM) - Math.PI / 6);
        nx = Math.cos(th) * rad * hex * kx;
        ny = Math.sin(th) * rad * hex * S;
      } else if (m < 0.80) {
        // 臂尖与枝节星芒团
        const base = Math.floor(Math.random() * 6) * ARM + Math.PI / 6;
        const station = Math.random() < 0.5 ? 1.0 : (Math.floor(Math.random() * 4) + 1) / 5;
        const g = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.06;
        nx = (Math.cos(base) * station * LEN + g()) * kx;
        ny = (Math.sin(base) * station * LEN + g()) * S;
      } else {
        nx = (Math.random() * 2 - 1) * 1.25;
        ny = (Math.random() * 2 - 1) * 1.15;
      }
      _sv.set(nx, ny, 0.5).unproject(camera);
      _sd.copy(_sv).sub(camera.position).normalize();
      const d = 20 + Math.random() * 26;
      const px = camera.position.x + _sd.x * d;
      const py = camera.position.y + _sd.y * d;
      const pz = camera.position.z + _sd.z * d;
      arr[i * 3]     = c0 * px + s0 * pz;
      arr[i * 3 + 1] = py;
      arr[i * 3 + 2] = -s0 * px + c0 * pz;
    }
    attr.needsUpdate = true;
  }
  for (const mat of [treeMat, lightMat]) {
    if (mat) {
      mat.uniforms.uCenter.value.set(ucx, cy, ucz);
      mat.uniforms.uScatterScale.value = Math.max(0.5, S);
    }
  }
}

function buildTree() {
  const COUNT = Math.round(N_TREE * Q);
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const siz = new Float32Array(COUNT);
  const pha = new Float32Array(COUNT);
  const sca = new Float32Array(COUNT * 3);
  const dly = new Float32Array(COUNT);

  const cDeep  = new THREE.Color(0x08240f);
  const cMid   = new THREE.Color(0x1f9e52);
  const cLight = new THREE.Color(0x9dffc9);
  const cSnow  = new THREE.Color(0xe8fbff);
  const tmp = new THREE.Color();

  for (let i = 0; i < COUNT; i++) {
    // 高度分布：偏向底部，视觉更有分量
    const t = 1 - Math.pow(1 - Math.random(), 0.75);

    // 表面偏向：多数粒子聚在裙边形成蓬松亮边，其余填内膛
    const rr  = Math.random() < 0.65
      ? 0.82 + 0.18 * Math.pow(Math.random(), 0.7)
      : 0.35 + 0.5 * Math.sqrt(Math.random());
    const ang = Math.random() * Math.PI * 2;
    const [sr, sy] = treeSkirt(t, rr);
    const r   = sr + Math.sin(ang * 2.0 + t * 15.0) * 0.06 * sr;
    // 蓬松感：裙边粒子外喷下垂，形成波浪枝尖
    const tuft = rr > 0.8 ? Math.random() * 0.5 : 0;

    pos[i * 3]     = Math.cos(ang) * (r + tuft);
    pos[i * 3 + 1] = sy + (Math.random() - 0.5) * 0.32 - tuft * 0.8;
    pos[i * 3 + 2] = Math.sin(ang) * (r + tuft);

    // 颜色：底部深绿 → 顶部亮青，外层再提亮
    tmp.copy(cDeep).lerp(cMid, Math.min(1, t * 0.9 + 0.18));
    tmp.lerp(cLight, Math.pow(rr, 2.2) * 0.62);
    if (rr > 0.72 && Math.random() < 0.05) tmp.lerp(cSnow, 0.8); // 少量积雪

    col[i * 3]     = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;

    siz[i] = 0.035 + Math.random() * 0.05 + (Math.random() < 0.015 ? 0.08 : 0);
    pha[i] = Math.random();
    dustCloud(sca, i);
    dly[i] = 0.02 + t * 0.42 + Math.random() * 0.14;   // 自底向上成形
  }

  const mat = makeParticleMaterial({ twinkle: 0.25, boost: 1.0 });
  treeGeo = makeGeometry(pos, col, siz, pha, sca, dly);
  const pts = new THREE.Points(treeGeo, mat);
  pts.frustumCulled = false;
  treeGroup.add(pts);
  return mat;
}

function buildLights() {
  const SPIRAL = Math.round(N_SPIRAL * Q);
  const EXTRA  = Math.round(N_EXTRA * Q);
  const COUNT  = SPIRAL + EXTRA;

  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const siz = new Float32Array(COUNT);
  const pha = new Float32Array(COUNT);
  const sca = new Float32Array(COUNT * 3);
  const dly = new Float32Array(COUNT);

  const palette = [
    new THREE.Color(0xff2d55), // 红
    new THREE.Color(0xffd166), // 金
    new THREE.Color(0x3ff0ff), // 青
    new THREE.Color(0xff77e9), // 粉
    new THREE.Color(0xffffff), // 白
    new THREE.Color(0x7cff6b), // 绿
  ];
  const c = new THREE.Color();
  const TURNS = 9;

  for (let i = 0; i < COUNT; i++) {
    let x, y, z;

    if (i < SPIRAL) {
      // 沿平滑圆锥螺旋上升：不随层叠剖面起伏，避免线条节点扭曲
      const t = i / (SPIRAL - 1);
      y = 0.25 + t * (TREE_H - 0.6);
      const maxR = TREE_R * Math.pow(1 - t, 0.9);
      const a = t * Math.PI * 2 * TURNS;
      const r = maxR * (0.98 + Math.random() * 0.06);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    } else {
      // 表面随机装饰
      const t = 1 - Math.pow(1 - Math.random(), 0.7);
      const [sr, sy] = treeSkirt(t, 0.85 + Math.random() * 0.2);
      y = sy;
      const a = Math.random() * Math.PI * 2;
      const r = sr;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }

    pos[i * 3]     = x;
    pos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.18;
    pos[i * 3 + 2] = z;

    c.copy(palette[i % palette.length]);
    c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;

    siz[i] = (i < SPIRAL ? 0.065 : 0.045) + Math.random() * 0.06;
    pha[i] = Math.random();
    dustCloud(sca, i);
    dly[i] = 0.55 + Math.random() * 0.12;   // 树成形尾声才亮起
  }

  const mat = makeParticleMaterial({ twinkle: 1.0, boost: 1.9, hide: 1 });
  lightGeo = makeGeometry(pos, col, siz, pha, sca, dly);
  const pts = new THREE.Points(lightGeo, mat);
  pts.frustumCulled = false;
  treeGroup.add(pts);
  return mat;
}

function buildStar() {
  const COUNT = Math.round(N_TOPSTAR * Q);
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const siz = new Float32Array(COUNT);
  const pha = new Float32Array(COUNT);
  const sca = new Float32Array(COUNT * 3);
  const dly = new Float32Array(COUNT);

  // 五角星轮廓顶点（10 个，外 5 内 5）
  const verts = [];
  const outerR = 1.0, innerR = 0.42;
  for (let k = 0; k < 10; k++) {
    const rad = k % 2 === 0 ? outerR : innerR;
    const ang = -Math.PI / 2 + (k / 10) * Math.PI * 2;
    verts.push([Math.cos(ang) * rad, Math.sin(ang) * rad]);
  }

  const gold  = new THREE.Color(0xffe9a8);
  const warm  = new THREE.Color(0xffc247);
  const white = new THREE.Color(0xffffff);
  const c = new THREE.Color();

  const topY = TREE_H + 0.55;

  for (let i = 0; i < COUNT; i++) {
    let px = 0, py = 0, pz = 0;

    if (i < COUNT * 0.55) {
      // 第一枚五角星：XY 平面
      const e = Math.floor(Math.random() * 10);
      const a = verts[e], b = verts[(e + 1) % 10];
      const u = Math.random();
      px = a[0] + (b[0] - a[0]) * u + (Math.random() - 0.5) * 0.09;
      py = a[1] + (b[1] - a[1]) * u + (Math.random() - 0.5) * 0.09;
      pz = (Math.random() - 0.5) * 0.12;
    } else if (i < COUNT * 0.9) {
      // 第二枚五角星：ZY 平面（立体感）
      const e = Math.floor(Math.random() * 10);
      const a = verts[e], b = verts[(e + 1) % 10];
      const u = Math.random();
      pz = a[0] + (b[0] - a[0]) * u + (Math.random() - 0.5) * 0.09;
      py = a[1] + (b[1] - a[1]) * u + (Math.random() - 0.5) * 0.09;
      px = (Math.random() - 0.5) * 0.12;
    } else {
      // 中心高亮核
      const r = Math.pow(Math.random(), 2) * 0.28;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      px = r * Math.sin(ph) * Math.cos(th);
      py = r * Math.cos(ph);
      pz = r * Math.sin(ph) * Math.sin(th);
    }

    const S = 0.78; // 星星整体缩放
    pos[i * 3]     = px * S;
    pos[i * 3 + 1] = topY + py * S;
    pos[i * 3 + 2] = pz * S;

    c.copy(gold).lerp(white, Math.random() * 0.5);
    if (Math.random() < 0.15) c.lerp(warm, 0.8);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;

    siz[i] = 0.05 + Math.random() * 0.07;
    pha[i] = Math.random();
    // 顶星：从四周向中心 implode
    sca[i * 3]     = pos[i * 3]     + (Math.random() - 0.5) * 7;
    sca[i * 3 + 1] = pos[i * 3 + 1] + (Math.random() - 0.5) * 7;
    sca[i * 3 + 2] = pos[i * 3 + 2] + (Math.random() - 0.5) * 7;
    dly[i] = 0.6 + Math.random() * 0.1;
  }

  const mat = makeParticleMaterial({ twinkle: 0.7, boost: 2.3, hide: 1 });
  const pts = new THREE.Points(makeGeometry(pos, col, siz, pha, sca, dly), mat);
  pts.frustumCulled = false;
  treeGroup.add(pts);
  return mat;
}

function buildGround() {
  const COUNT = Math.round(N_GROUND * Q);
  const pos = new Float32Array(COUNT * 3);
  const col = new Float32Array(COUNT * 3);
  const siz = new Float32Array(COUNT);
  const pha = new Float32Array(COUNT);
  const dly = new Float32Array(COUNT);

  const cCore = new THREE.Color(0x1a3a70);
  const cWarm = new THREE.Color(0x2b2158);
  const cEdge = new THREE.Color(0x060b1c);
  const tmp = new THREE.Color();
  const R = TREE_R * 2.4;

  for (let i = 0; i < COUNT; i++) {
    const rr = Math.pow(Math.random(), 0.55);
    const r  = rr * R;
    const a  = Math.random() * Math.PI * 2;

    pos[i * 3]     = Math.cos(a) * r;
    pos[i * 3 + 1] = -0.05 + (Math.random() - 0.5) * 0.35 * (1 - rr * 0.7);
    pos[i * 3 + 2] = Math.sin(a) * r;

    tmp.copy(cCore).lerp(cWarm, Math.min(1, rr * 1.6));
    tmp.lerp(cEdge, Math.max(0, (rr - 0.45) / 0.55));
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;

    siz[i] = 0.03 + Math.random() * 0.05;
    pha[i] = Math.random();
    dly[i] = Math.random() * 0.1;   // 地面光晕最先浮现
  }

  const mat = makeParticleMaterial({ twinkle: 0.4, boost: 1.0, hide: 1 });
  const pts = new THREE.Points(makeGeometry(pos, col, siz, pha, null, dly), mat);
  pts.frustumCulled = false;
  treeGroup.add(pts);
  return mat;
}

function buildSnow() {
  snowGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(SNOW_COUNT * 3);
  for (let i = 0; i < SNOW_COUNT; i++) {
    pos[i * 3]     = (Math.random() - 0.5) * SNOW_RANGE * 2;
    pos[i * 3 + 1] = Math.random() * SNOW_TOP;
    pos[i * 3 + 2] = (Math.random() - 0.5) * SNOW_RANGE * 2;
    snowSpeeds[i]  = 0.6 + Math.random() * 1.6;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snowPos = snowGeo.attributes.position;

  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    size: SNOW_SIZE,
    map: DOT,
    color: 0xcfe9ff,
    transparent: true,
    opacity: SNOW_OPACITY,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  }));
  snow.frustumCulled = false;
  scene.add(snow);
}

function buildBackgroundStars() {
  const COUNT = Math.round(N_BGSTARS * Q);
  const pos = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const r  = 60 + Math.random() * 90;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3]     = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.6 + 10;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({
    size: BG_STAR_SIZE,
    map: DOT,
    color: 0xbcd4ff,
    transparent: true,
    opacity: BG_STAR_OPACITY,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  }));
  stars.frustumCulled = false;
  scene.add(stars);
}

export function initWorld() {
  treeMat = buildTree();
  lightMat = buildLights();
  starMat = buildStar();
  groundMat = buildGround();
  worldMats.tree = treeMat;
  worldMats.light = lightMat;
  worldMats.star = starMat;
  worldMats.ground = groundMat;
  worldMats.sea = initSea();
  initAurora();
  buildSnow();
  buildBackgroundStars();
}

export function updateWorld(t, dt) {
  // 时间 uniform
  treeMat.uniforms.uTime.value  = t;
  lightMat.uniforms.uTime.value = t;
  starMat.uniforms.uTime.value  = t;
  // 散落冰晶保持满屏朝向：抵消 swirl 与树组自转
  const spin = -(t * 0.32) - (treeGroup.rotation.y - scatterSpin0);
  treeMat.uniforms.uSpin.value  = spin;
  lightMat.uniforms.uSpin.value = spin;

  // 亮度随点亮进度提升；点满后进入终章：树与彩带退暗
  treeMat.uniforms.uBoost.value   = boostTree(state.glow, state.finale);
  lightMat.uniforms.uBoost.value  = boostLight(state.glow, state.finale);
  groundMat.uniforms.uBoost.value = boostGround(state.glow, state.finale);
  updateSea(t);
  updateAurora(t);

  // 树缓慢自转
  treeGroup.rotation.y = t * 0.14;

  // 雪花下落 + 横向摆动
  for (let i = 0; i < SNOW_COUNT; i++) {
    let y = snowPos.getY(i) - snowSpeeds[i] * dt;
    if (y < -2) {
      y = SNOW_TOP;
      snowPos.setX(i, (Math.random() - 0.5) * SNOW_RANGE * 2);
      snowPos.setZ(i, (Math.random() - 0.5) * SNOW_RANGE * 2);
    }
    snowPos.setY(i, y);
    snowPos.setX(i, snowPos.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.35);
  }
  snowPos.needsUpdate = true;
}
