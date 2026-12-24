import * as THREE from 'three';
import { camera, controls, treeGroup } from './core.js?v=20261224f';
import { TREE_H, RIBBON_T_MAX, boostTree, boostLight, boostGround, boostSea } from './config.js?v=20261224f';
import { DOT, setForm, formMats } from './particles.js?v=20261224f';
import { worldMats, reshapeScatter } from './world.js?v=20261224f';
import { ribbonPoint, setRibbonReveal, getRibbonMat } from './ribbon.js?v=20261224f';
import { setStarsVisible } from './stars.js?v=20261224f';
import { setOrnamentsVisible, cancelDrag } from './ornaments.js?v=20261224f';
import { spawnBurst } from './burst.js?v=20261224f';
import { state } from './state.js?v=20261224f';
import { bellNote, CHIME } from './audio.js?v=20261224f';
import { hideEnvelope } from './envelope.js?v=20261224f';
import { cancelSquishy } from './squishy.js?v=20261224f';

/* ==================== 开场电影序列 ==================== */
// 彗星描螺旋 → 顶端爆散为满屏星系 → 星系旋入聚树 → 彩带描线 → 顶星点火
// HUD“重播开场”按钮可重新播放
const TL = {
  spiral: 2.6,    // 彗星自底向上描出螺旋光轨
  scatter: 4.5,   // 顶端爆散，满屏六出冰晶浮现并停留展示
  form: 6.6,      // 星尘自底向上凝聚成树
  trace: 8.6,     // 彩带沿螺旋描线
  ignite: 8.75,   // 顶星点火
  cam: 10.8,      // 航拍运镜结束，交还控制器
  done: 11.0,
};

const TRAIL_N = 480;
const _p = new THREE.Vector3();
const _top = new THREE.Vector3();

let active = false;
let clock = 0;
let fx = {};

let trail, comet, flare;

const smooth01 = x => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const easeInOut = smooth01;
const lerp = (a, b, k) => a + (b - a) * k;

// 航拍机运镜：贴地近景跟随彗星爬升 → 爆散瞬间猛拉远全景 → 冰晶期微漂移停留 →
// 聚树缓推 → 低空掠裙摆环绕 sweep → 拉升回旋 →  crane 升高拉远 → 落位日常机位。
// 关键帧经 centripetal Catmull-Rom 样条插值（位置/注视点双轨），速度方向连续无折点；
// sweep 段叠加机身 bank 侧倾 + 全程微手持漂移，尾段渐隐保证落位零残差
const CAM_KEYS = [
  { k: 0.000, a: -0.85, r: 15.7, y: 1.7,  ly: 2.4 },
  { k: 0.100, a: -0.50, r: 20.9, y: 6.0,  ly: 8.6 },
  { k: 0.183, a: -0.18, r: 31.3, y: 8.0,  ly: 6.4 },
  { k: 0.377, a: -0.14, r: 30.6, y: 8.2,  ly: 6.3 },
  { k: 0.663, a:  0.05, r: 25.5, y: 7.2,  ly: 6.2 },
  { k: 0.789, a:  0.85, r: 19.1, y: 3.4,  ly: 7.6 },
  { k: 0.893, a:  1.55, r: 22.0, y: 6.8,  ly: 6.6 },
  { k: 0.966, a:  0.85, r: 31.3, y: 11.5, ly: 6.0 },
  { k: 1.000, a:  0.00, r: 29.0, y: 9.2,  ly: 6.2 },
];
const camPosCurve = new THREE.CatmullRomCurve3(
  CAM_KEYS.map(p => new THREE.Vector3(Math.sin(p.a) * p.r, p.y, Math.cos(p.a) * p.r)), false, 'centripetal');
const camLookCurve = new THREE.CatmullRomCurve3(
  CAM_KEYS.map(p => new THREE.Vector3(0, p.ly, 0)), false, 'centripetal');
const _cp = new THREE.Vector3(), _cl = new THREE.Vector3();

function camAt(k) {
  const kk = Math.min(1, Math.max(0, k));
  let i = 0;
  while (i < CAM_KEYS.length - 2 && kk > CAM_KEYS[i + 1].k) i++;
  const f = Math.min(1, Math.max(0, (kk - CAM_KEYS[i].k) / (CAM_KEYS[i + 1].k - CAM_KEYS[i].k)));
  const u = (i + f) / (CAM_KEYS.length - 1);
  camPosCurve.getPoint(u, _cp);
  camLookCurve.getPoint(u, _cl);
  // 竖屏水平视野窄：近景段按 aspect 拉远防贴脸，随进度衰减到 1 保证落位与日常机位一致
  if (camera.aspect < 1) {
    const pf = 1 + (Math.min(2.2, 1 / camera.aspect) - 1) * 0.55;
    const back = Math.pow(1 - kk, 0.7);
    const rr = Math.hypot(_cp.x, _cp.z) * (1 + (pf - 1) * back);
    const aa = Math.atan2(_cp.x, _cp.z);
    _cp.x = Math.sin(aa) * rr;
    _cp.z = Math.cos(aa) * rr;
  }
  const c = kk * TL.cam;
  const tail = 1 - kk;
  _cl.x += 0.10 * Math.sin(c * 0.9) * tail;
  _cl.z += 0.08 * Math.cos(c * 0.63) * tail;
  camera.position.copy(_cp);
  camera.lookAt(_cl);
  const bank = 0.09 * Math.sin(Math.PI * smooth01((c - 6.6) / 3.0)) + 0.012 * Math.sin(c * 0.7) * tail;
  camera.rotateZ(bank);
}

function buildComet() {
  const pos = new Float32Array(TRAIL_N * 3);
  for (let i = 0; i < TRAIL_N; i++) {
    ribbonPoint((i / (TRAIL_N - 1)) * RIBBON_T_MAX, _p);
    pos[i * 3] = _p.x; pos[i * 3 + 1] = _p.y; pos[i * 3 + 2] = _p.z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  trail = new THREE.Line(g, new THREE.LineBasicMaterial({
    color: 0xffc9e2, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  trail.geometry.setDrawRange(0, 0);
  trail.frustumCulled = false;
  treeGroup.add(trail);

  comet = new THREE.Sprite(new THREE.SpriteMaterial({
    map: DOT, color: 0xffe3f9, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  comet.scale.setScalar(2.2);
  // 横向镜头光斑
  flare = new THREE.Sprite(new THREE.SpriteMaterial({
    map: DOT, color: 0xff9ecb, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  flare.scale.set(7, 0.18, 1);
  comet.visible = flare.visible = false;
  treeGroup.add(comet, flare);
}

export function replayIntro() {
  cancelDrag();
  cancelSquishy();
  hideEnvelope(false);
  active = true;
  clock = 0;
  fx = {};

  setForm(0);
  worldMats.tree.uniforms.uOn.value = 0;
  worldMats.ground.uniforms.uOn.value = 0;
  worldMats.sea.uniforms.uOn.value = 0;
  worldMats.light.uniforms.uOn.value = 1;
  worldMats.star.uniforms.uOn.value = 1;
  setRibbonReveal(0);
  setStarsVisible(false);
  setOrnamentsVisible(false);

  trail.visible = true;
  trail.material.opacity = 0.95;
  trail.geometry.setDrawRange(0, 0);
  comet.visible = flare.visible = true;

  document.body.classList.add('intro-playing');
  state.introLock = true;
  controls.enabled = false;
  // 以爆散时刻机位铺满屏冰晶，再回到起幅机位
  camAt(easeInOut((TL.spiral + 0.35) / TL.cam));
  reshapeScatter();
  camAt(0);
  bellNote(CHIME[2], 0, 0.1);
}

export function skipIntro() {
  if (!active) return;
  setForm(1);
  for (const m of formMats) m.uniforms.uOn.value = 1;
  worldMats.sea.uniforms.uOn.value = 1;
  setRibbonReveal(1);
  setStarsVisible(true);
  setOrnamentsVisible(true);
  comet.visible = flare.visible = false;
  trail.visible = false;
  camAt(1);
  controls.enabled = true;
  controls.update();
  state.introLock = false;
  document.body.classList.remove('intro-playing');
  active = false;
}

export function initIntro() {
  document.getElementById('replay-btn').addEventListener('click', replayIntro);
  buildComet();
  replayIntro();
}

export function updateIntro(t, dt) {
  if (!active) return;
  clock += dt;
  const c = clock;

  if (c < TL.cam) camAt(easeInOut(c / TL.cam));

  // ---- 阶段一：彗星描螺旋 ----
  if (c < TL.spiral) {
    const p = easeInOut(c / TL.spiral);
    ribbonPoint(p * RIBBON_T_MAX, _p);
    comet.position.copy(_p);
    flare.position.copy(_p);
    comet.scale.setScalar(1.9 + 0.5 * Math.sin(c * 18));
    flare.scale.set(6.5 + 2 * Math.sin(c * 9), 0.16, 1);
    trail.geometry.setDrawRange(0, Math.max(2, Math.floor(p * TRAIL_N)));
  } else if (!fx.scatter) {
    // ---- 阶段二：顶端爆散为星尘 ----
    fx.scatter = true;
    comet.visible = flare.visible = false;
    ribbonPoint(RIBBON_T_MAX, _top);
    treeGroup.localToWorld(_top);
    spawnBurst(_top, new THREE.Color(0xffd7ec), 180, 1.5);
    state.bloomSurge = Math.max(state.bloomSurge, 0.8);
    bellNote(1567.98, 0, 0.14);
    bellNote(2093, 0.06, 0.1);
  }

  // 星尘云与地面光晕淡入
  const on = smooth01((c - TL.spiral) / 0.5);
  worldMats.tree.uniforms.uOn.value = on;
  worldMats.ground.uniforms.uOn.value = on;
  worldMats.sea.uniforms.uOn.value = on;

  // 开场螺旋光轨在爆散后速淡，把舞台干净地留给冰晶
  if (fx.scatter && c < TL.form) {
    const fo = 1 - smooth01((c - TL.spiral) / 0.9);
    trail.material.opacity = 0.95 * fo;
    trail.visible = fo > 0.02;
  }

  // ---- 阶段三：星尘旋入聚树 ----
  const formP = c < TL.scatter ? 0 : easeInOut((c - TL.scatter) / (TL.form - TL.scatter));
  if (c >= TL.scatter && c < TL.form) setForm(formP);
  else if (c >= TL.form && !fx.formed) {
    fx.formed = true;
    setForm(1);
    [0, 2, 4].forEach((n, k) => bellNote(CHIME[n], k * 0.09, 0.16));
  }

  // 开场期间接管亮度：星尘炽亮 → 落定后交还日常公式
  if (c < TL.cam) {
    const settle = smooth01((c - TL.form) / 2.5);
    const g = state.glow, f = state.finale;
    const w = worldMats;
    w.tree.uniforms.uBoost.value   = lerp(1.05, boostTree(g, f), settle);
    w.light.uniforms.uBoost.value  = lerp(1.9 * smooth01((formP - 0.55) / 0.35), boostLight(g, f), settle);
    w.star.uniforms.uBoost.value   = lerp(2.3 * smooth01((formP - 0.6) / 0.35), 2.3, settle);
    w.ground.uniforms.uBoost.value = lerp(0.9 * on, boostGround(g, f), settle);
    w.sea.uniforms.uBoost.value    = lerp(1.2 * on, boostSea(g, f), settle);
  }

  // ---- 阶段四：彩带描线 ----
  if (c >= TL.form && c < TL.trace) {
    const p = easeInOut((c - TL.form) / (TL.trace - TL.form));
    setRibbonReveal(p);
    ribbonPoint(p * RIBBON_T_MAX, _p);
    comet.position.copy(_p);
    flare.position.copy(_p);
    comet.scale.setScalar(1.6 + 0.3 * Math.sin(c * 16));
    flare.scale.set(5, 0.14, 1);
    trail.material.opacity = 0.95 * (1 - p);
    const rm = getRibbonMat();
    rm.uniforms.uGlow.value = Math.max(rm.uniforms.uGlow.value, 1.05);
  } else if (c >= TL.trace && !fx.traced) {
    fx.traced = true;
    setRibbonReveal(1);
    comet.visible = flare.visible = false;
    trail.visible = false;
    setStarsVisible(true);
    setOrnamentsVisible(true);
    [0, 2, 4, 5].forEach((n, k) => bellNote(CHIME[n], k * 0.07, 0.12));
  }

  // ---- 阶段五：顶星点火 ----
  if (c >= TL.ignite && !fx.ignite) {
    fx.ignite = true;
    spawnBurst(_top.set(0, TREE_H + 0.6, 0), new THREE.Color(0xffe9a8), 160, 1.6);
    state.bloomSurge = Math.max(state.bloomSurge, 0.9);
    [0, 2, 4, 5, 7].forEach((n, k) => bellNote(CHIME[n], 0.1 + k * 0.1, 0.2));
  }

  // ---- 收尾：交还交互与 HUD ----
  if (c >= TL.cam && !fx.handoff) {
    fx.handoff = true;
    camAt(1); // 落位零残差：最后一帧样条值与日常机位精确对齐后再交还
    controls.enabled = true;
    controls.update();
    state.introLock = false;
    document.body.classList.remove('intro-playing');
  }
  if (c >= TL.done) active = false;
}
