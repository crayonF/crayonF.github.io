import * as THREE from 'three';
import { scene, treeGroup, camera, controls } from './core.js?v=20261224f';
import { TREE_R, treeSkirt } from './config.js?v=20261224f';
import { raycaster, pointerNDC, setPointer } from './picking.js?v=20261224f';
import { state } from './state.js?v=20261224f';
import { ensureAudio, ornSound } from './audio.js?v=20261224f';
import { spawnBurst } from './burst.js?v=20261224f';
import { stdMat, geo, ornGlowMats, registerGlow } from './utils.js?v=20261224f';
import { bindDrag } from './interaction.js?v=20261224f';

/* ==================== 自由挂件系统 ==================== */
const ornaments = [];
const ORN_STORE_KEY = 'xmas-ornaments-v1';
const BAUBLE_COLORS = [0xff2d55, 0xffd166, 0x3ff0ff, 0xff77e9, 0x7cff6b];
const GIFT_COLORS   = [0xd64550, 0x2f9e63, 0x3b6fd4, 0xb45fd6];

const goldMat = stdMat(0xd9a441, { metalness: 0.85, roughness: 0.3, emissive: 0x5c3d14, emissiveIntensity: 0.3 });
const coalMat = stdMat(0x1a1a22, { roughness: 0.6 });

function makeCaneTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff7f0'; ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#e63946'; ctx.lineWidth = 14;
  for (let i = -2; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(i * 24, 0); ctx.lineTo(i * 24 + 32, 64); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}
const caneTex = makeCaneTexture();

function buildOrnament(type, colorIdx = -1) {
  const g = new THREE.Group();
  let groundY = 0.3;
  const ci = colorIdx >= 0 ? colorIdx : Math.floor(Math.random() * 5);

  if (type === 'bauble') {
    const col = BAUBLE_COLORS[ci % BAUBLE_COLORS.length];
    const body = new THREE.Mesh(geo('b-sphere', () => new THREE.SphereGeometry(0.28, 24, 18)),
      stdMat(col, { metalness: 0.6, roughness: 0.22, emissive: col, emissiveIntensity: 0.1 }));
    const cap = new THREE.Mesh(geo('b-cap', () => new THREE.CylinderGeometry(0.07, 0.09, 0.08, 12)), goldMat);
    cap.position.y = 0.3;
    const hook = new THREE.Mesh(geo('b-hook', () => new THREE.TorusGeometry(0.045, 0.012, 8, 16)), goldMat);
    hook.position.y = 0.37;
    g.add(body, cap, hook);
    groundY = 0.28;
  } else if (type === 'gift') {
    const col = GIFT_COLORS[ci % GIFT_COLORS.length];
    const box = new THREE.Mesh(geo('g-box', () => new THREE.BoxGeometry(0.4, 0.34, 0.4)),
      stdMat(col, { roughness: 0.45, emissive: col, emissiveIntensity: 0.08 }));
    const band1 = new THREE.Mesh(geo('g-band1', () => new THREE.BoxGeometry(0.42, 0.35, 0.09)), goldMat);
    const band2 = new THREE.Mesh(geo('g-band2', () => new THREE.BoxGeometry(0.09, 0.35, 0.42)), goldMat);
    const bow1 = new THREE.Mesh(geo('g-bow', () => new THREE.SphereGeometry(0.06, 10, 8)), goldMat);
    bow1.scale.set(1.3, 0.6, 0.7); bow1.position.set(-0.07, 0.2, 0);
    const bow2 = bow1.clone(); bow2.position.x = 0.07;
    const knot = new THREE.Mesh(geo('g-knot', () => new THREE.SphereGeometry(0.04, 10, 8)), goldMat);
    knot.position.y = 0.2;
    g.add(box, band1, band2, bow1, bow2, knot);
    groundY = 0.17;
  } else if (type === 'bell') {
    const profile = [[0.001, 0.36], [0.05, 0.35], [0.09, 0.3], [0.11, 0.22], [0.15, 0.12], [0.2, 0.04], [0.23, 0], [0.2, -0.01]]
      .map(p => new THREE.Vector2(p[0], p[1]));
    const body = new THREE.Mesh(geo('bell-body', () => new THREE.LatheGeometry(profile, 24)), goldMat);
    const clapper = new THREE.Mesh(geo('bell-clap', () => new THREE.SphereGeometry(0.05, 10, 8)),
      stdMat(0x8a5a20, { metalness: 0.7, roughness: 0.4 }));
    clapper.position.y = -0.03;
    const loop = new THREE.Mesh(geo('bell-loop', () => new THREE.TorusGeometry(0.04, 0.012, 8, 16)), goldMat);
    loop.position.y = 0.39;
    g.add(body, clapper, loop);
    groundY = 0.02;
  } else if (type === 'cane') {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.3, 0), new THREE.Vector3(0, 0.55, 0),
      new THREE.Vector3(0.03, 0.68, 0), new THREE.Vector3(0.13, 0.75, 0),
      new THREE.Vector3(0.23, 0.71, 0), new THREE.Vector3(0.26, 0.6, 0),
    ]);
    const body = new THREE.Mesh(geo('cane-tube', () => new THREE.TubeGeometry(curve, 40, 0.055, 10)),
      stdMat(0xffffff, { map: caneTex, roughness: 0.35, emissive: 0x331111, emissiveIntensity: 0.25 }));
    g.add(body);
    groundY = 0.06;
  } else if (type === 'flake') {
    const ice = stdMat(0xbfe8ff, { metalness: 0.3, roughness: 0.2, emissive: 0x9fd8ff, emissiveIntensity: 0.3 });
    const barGeo = geo('f-bar', () => new THREE.BoxGeometry(0.62, 0.055, 0.03));
    const tipGeo = geo('f-tip', () => new THREE.BoxGeometry(0.15, 0.04, 0.03));
    for (let k = 0; k < 3; k++) {
      const bar = new THREE.Mesh(barGeo, ice);
      bar.rotation.z = k * Math.PI / 3;
      g.add(bar);
    }
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      for (const s of [-0.7, 0.7]) {
        const tip = new THREE.Mesh(tipGeo, ice);
        tip.position.set(Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0);
        tip.rotation.z = a + s;
        g.add(tip);
      }
    }
    groundY = 0.31;
  } else if (type === 'snowman') {
    const snow = stdMat(0xf4f8ff, { roughness: 0.55, emissive: 0x3a4a66, emissiveIntensity: 0.25 });
    const bottom = new THREE.Mesh(geo('sm-b', () => new THREE.SphereGeometry(0.26, 20, 16)), snow);
    bottom.position.y = 0.26;
    const head = new THREE.Mesh(geo('sm-h', () => new THREE.SphereGeometry(0.18, 20, 16)), snow);
    head.position.y = 0.62;
    const eyeGeo = geo('sm-eye', () => new THREE.SphereGeometry(0.02, 8, 6));
    const eyeL = new THREE.Mesh(eyeGeo, coalMat); eyeL.position.set(-0.06, 0.67, 0.16);
    const eyeR = new THREE.Mesh(eyeGeo, coalMat); eyeR.position.set(0.06, 0.67, 0.16);
    const nose = new THREE.Mesh(geo('sm-nose', () => new THREE.ConeGeometry(0.035, 0.15, 10)),
      stdMat(0xff8c42, { roughness: 0.5, emissive: 0x662200, emissiveIntensity: 0.2 }));
    nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.62, 0.22);
    const brim = new THREE.Mesh(geo('sm-brim', () => new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16)), coalMat);
    brim.position.y = 0.77;
    const hat = new THREE.Mesh(geo('sm-hat', () => new THREE.CylinderGeometry(0.12, 0.13, 0.16, 16)), coalMat);
    hat.position.y = 0.85;
    const scarf = new THREE.Mesh(geo('sm-scarf', () => new THREE.TorusGeometry(0.13, 0.035, 8, 20)),
      stdMat(0xe63946, { roughness: 0.6, emissive: 0x441111, emissiveIntensity: 0.3 }));
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.5;
    const btnGeo = geo('sm-btn', () => new THREE.SphereGeometry(0.025, 8, 6));
    const btn1 = new THREE.Mesh(btnGeo, coalMat); btn1.position.set(0, 0.3, 0.25);
    const btn2 = new THREE.Mesh(btnGeo, coalMat); btn2.position.set(0, 0.42, 0.22);
    g.add(bottom, head, eyeL, eyeR, nose, brim, hat, scarf, btn1, btn2);
    groundY = 0;
  }

  g.userData = { isOrnament: true, type, groundY, colorIdx: ci };
  // 登记材质，终章时统一呼吸发光
  registerGlow(g);
  return g;
}

// 拾取用隐形圆锥（随树旋转）与地面平面
let treePickCone;
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

// 放置指示环
let placeRing;

let trashEl, dragTipEl, ornCountEl, ornItems;
let dragState = null;

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();

// 开场期间隐藏挂件，描线完成后恢复
export function setOrnamentsVisible(v) {
  for (const m of ornaments) m.visible = v;
}

// 重播开场前取消进行中的拖拽，避免状态残留
export function cancelDrag() {
  if (dragState) endDrag(null, true);
}

function updateOrnCount() { ornCountEl.textContent = ornaments.length; }

function pickOrnament(clientX, clientY) {
  if (!ornaments.length) return null;
  setPointer(clientX, clientY);
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(ornaments, true);
  if (!hits.length) return null;
  let obj = hits[0].object;
  while (obj && !obj.userData.isOrnament) obj = obj.parent;
  return obj;
}

function startDrag(mesh, e, isNew) {
  mesh.getWorldPosition(_v1);
  mesh.getWorldQuaternion(_q1);
  const origin = { parent: mesh.parent, position: mesh.position.clone(), quaternion: mesh.quaternion.clone() };
  scene.add(mesh);
  mesh.position.copy(_v1);
  mesh.quaternion.copy(_q1);
  dragState = { mesh, isNew, origin, drop: null, overTrash: false };
  controls.enabled = false;
  document.body.classList.add('dragging');
  trashEl.classList.add('active');
  dragTipEl.classList.add('show');
  ornSound('pick');
  updateDrag(e);
}

function overTrashXY(x, y) {
  const r = trashEl.getBoundingClientRect();
  return x > r.left - 12 && x < r.right + 12 && y > r.top - 12 && y < r.bottom + 12;
}

function updateDrag(e) {
  const st = dragState;
  if (!st) return;
  setPointer(e.clientX, e.clientY);
  raycaster.setFromCamera(pointerNDC, camera);

  st.overTrash = overTrashXY(e.clientX, e.clientY);
  trashEl.classList.toggle('hot', st.overTrash);
  if (st.overTrash) {
    placeRing.visible = false;
    st.mesh.scale.setScalar(0.7);
    st.drop = null;
    return;
  }
  st.mesh.scale.setScalar(1.06);

  const coneHits = raycaster.intersectObject(treePickCone, false);
  const hasGround = raycaster.ray.intersectPlane(groundPlane, _v2) !== null;
  const groundDist = hasGround ? camera.position.distanceTo(_v2) : Infinity;
  const coneHit = coneHits.length && coneHits[0].point.y > 0.25 ? coneHits[0] : null;

  if (coneHit && coneHit.distance < groundDist) {
    // 贴在树表面：换算到树局部坐标，沿径向向外偏移
    const local = treeGroup.worldToLocal(coneHit.point.clone());
    const radial = _v3.set(local.x, 0, local.z).normalize();
    const anchor = local.clone().addScaledVector(radial, 0.22);
    const worldAnchor = treeGroup.localToWorld(anchor.clone());
    const worldRad = radial.clone().applyQuaternion(treeGroup.quaternion);
    st.mesh.position.copy(worldAnchor).addScaledVector(worldRad, 0.1);
    st.mesh.rotation.set(0, Math.atan2(worldRad.x, worldRad.z), 0);
    placeRing.position.copy(worldAnchor).addScaledVector(worldRad, 0.04);
    placeRing.lookAt(placeRing.position.clone().add(worldRad));
    placeRing.visible = true;
    st.drop = { mode: 'tree', local: anchor, radial: radial.clone() };
  } else if (hasGround) {
    // 放在地面：限制在光晕范围内
    const rr = Math.hypot(_v2.x, _v2.z);
    const maxR = TREE_R * 2.9;
    if (rr > maxR) { _v2.x *= maxR / rr; _v2.z *= maxR / rr; }
    const gy = st.mesh.userData.groundY;
    st.mesh.position.set(_v2.x, gy + 0.12, _v2.z);
    st.mesh.rotation.set(0, st.mesh.rotation.y, 0);
    placeRing.position.set(_v2.x, 0.03, _v2.z);
    placeRing.rotation.set(-Math.PI / 2, 0, 0);
    placeRing.visible = true;
    st.drop = { mode: 'ground', pos: new THREE.Vector3(_v2.x, gy, _v2.z) };
  } else {
    placeRing.visible = false;
    st.drop = null;
  }
}

function removeOrnament(mesh) {
  mesh.parent && mesh.parent.remove(mesh);
  const i = ornaments.indexOf(mesh);
  if (i >= 0) ornaments.splice(i, 1);
}

function endDrag(e, cancelled = false) {
  const st = dragState;
  dragState = null;
  controls.enabled = true;
  placeRing.visible = false;
  document.body.classList.remove('dragging');
  trashEl.classList.remove('active', 'hot');
  dragTipEl.classList.remove('show');
  st.mesh.scale.setScalar(1);

  if (st.overTrash && !cancelled) {
    removeOrnament(st.mesh);
    ornSound('trash');
  } else if (st.drop && !cancelled) {
    const m = st.mesh;
    if (st.drop.mode === 'tree') {
      treeGroup.add(m);
      m.position.copy(st.drop.local);
      m.rotation.set(0, Math.atan2(st.drop.radial.x, st.drop.radial.z), (Math.random() - 0.5) * 0.24);
      m.userData.mode = 'tree';
    } else {
      scene.add(m);
      m.position.copy(st.drop.pos);
      m.rotation.set(0, Math.random() * Math.PI * 2, 0);
      m.userData.mode = 'ground';
    }
    if (st.isNew) ornaments.push(m);
    m.getWorldPosition(_v1);
    spawnBurst(_v1, new THREE.Color(0xffe9a8), 20, 0.5);
    ornSound('place');
  } else if (st.isNew) {
    scene.remove(st.mesh);   // 新挂件未找到落点，直接取消
  } else {
    // 已有挂件拖拽取消：回到原位
    st.origin.parent.add(st.mesh);
    st.mesh.position.copy(st.origin.position);
    st.mesh.quaternion.copy(st.origin.quaternion);
  }
  updateOrnCount();
  saveOrnaments();
}

function attachRandomOrnament(type) {
  const kind = type || ornItems[Math.floor(Math.random() * ornItems.length)].dataset.type;
  const m = buildOrnament(kind);
  const t = 0.06 + Math.random() * 0.82;
  const a = Math.random() * Math.PI * 2;
  const [sr, sy] = treeSkirt(t, 1.0);
  const radial = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const local = radial.clone().multiplyScalar(sr + 0.22);
  local.y = sy + 0.1;
  treeGroup.add(m);
  m.position.copy(local);
  m.rotation.set(0, Math.atan2(radial.x, radial.z), (Math.random() - 0.5) * 0.24);
  m.userData.mode = 'tree';
  ornaments.push(m);
  return m;
}

// 布局持久化：刷新后挂件仍在原处
function saveOrnaments() {
  try {
    localStorage.setItem(ORN_STORE_KEY, JSON.stringify(ornaments.map(m => ({
      t: m.userData.type, m: m.userData.mode, c: m.userData.colorIdx,
      p: m.position.toArray(), q: m.quaternion.toArray(),
    }))));
  } catch (err) { /* 隐私模式等场景下静默降级 */ }
}
function loadOrnaments() {
  try {
    const data = JSON.parse(localStorage.getItem(ORN_STORE_KEY) || '[]');
    data.forEach(d => {
      const m = buildOrnament(d.t, d.c);
      m.position.fromArray(d.p);
      m.quaternion.fromArray(d.q);
      m.userData.mode = d.m;
      (d.m === 'tree' ? treeGroup : scene).add(m);
      ornaments.push(m);
    });
  } catch (err) { /* 数据损坏时忽略 */ }
  updateOrnCount();
}

export function initOrnaments() {
  // 拾取罩：与枝裙剖面一致的旋转面，拖拽上树落点贴合层叠轮廓
  const profile = [];
  for (let i = 0; i <= 96; i++) {
    const [pr, py] = treeSkirt(i / 96, 1.0);
    profile.push(new THREE.Vector2(Math.max(pr, 0.02), py));
  }
  treePickCone = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 48),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  treeGroup.add(treePickCone);

  placeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.4, 40),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  placeRing.visible = false;
  scene.add(placeRing);

  trashEl = document.getElementById('trash-zone');
  dragTipEl = document.getElementById('drag-tip');
  ornCountEl = document.getElementById('orn-count');

  // 工具坞：点击即随机挂到树上
  ornItems = Array.from(document.querySelectorAll('.orn-item'));
  ornItems.forEach(btn => {
    btn.addEventListener('click', () => {
      ensureAudio();
      const m = attachRandomOrnament(btn.dataset.type);
      m.updateWorldMatrix(true, false);
      m.getWorldPosition(_v1);
      spawnBurst(_v1, new THREE.Color(0xffe9a8), 24, 0.6);
      ornSound('place');
      updateOrnCount();
      saveOrnaments();
    });
  });

  document.getElementById('random-btn').addEventListener('click', () => {
    ensureAudio();
    for (let k = 0; k < 10; k++) attachRandomOrnament();
    ornSound('random');
    updateOrnCount();
    saveOrnaments();
  });

  document.getElementById('clear-btn').addEventListener('click', () => {
    if (!ornaments.length) return;
    ensureAudio();
    ornaments.slice().forEach(removeOrnament);
    ornSound('trash');
    updateOrnCount();
    saveOrnaments();
  });

  // 工具坞收起 / 展开
  const dock = document.getElementById('orn-dock');
  const dockToggle = document.getElementById('dock-toggle');
  dockToggle.addEventListener('click', () => {
    const collapsed = dock.classList.toggle('collapsed');
    document.body.classList.toggle('hud-off', collapsed);
    document.getElementById('hud').setAttribute('aria-hidden', String(collapsed));
    dockToggle.setAttribute('aria-expanded', String(!collapsed));
    dockToggle.title = collapsed ? '展开挂件坞' : '收起挂件坞';
    dockToggle.setAttribute('aria-label', dockToggle.title);
  });

  loadOrnaments();

  // 注入拖拽 API 给交互层，避免循环依赖
  bindDrag({
    pickOrnament, startDrag, updateDrag, endDrag,
    isDragging: () => !!dragState,
  });
}

export function updateOrnaments(t, dt) {
  // 终章：每个挂件柔和呼吸发光，并不时溅出小簇星火
  ornGlowMats.forEach((info, mat) => {
    mat.emissiveIntensity = info.base + state.finale * (0.55 + 0.18 * Math.sin(t * 2.4 + info.phase));
    mat.emissive.copy(info.emissive).lerp(mat.color, state.finale * 0.5);
  });
  if (state.finale > 0.8 && ornaments.length) {
    state.sparkleTimer -= dt;
    if (state.sparkleTimer <= 0) {
      state.sparkleTimer = 0.35;
      ornaments[Math.floor(Math.random() * ornaments.length)].getWorldPosition(_v1);
      spawnBurst(_v1, new THREE.Color(0xffe9a8), 6, 0.35);
    }
  }
}
