import * as THREE from 'three';
import { treeGroup, camera } from './core.js?v=20261224g';
import { TREE_H, RIBBON_T_MAX } from './config.js?v=20261224g';
import { ribbonPoint } from './ribbon.js?v=20261224g';
import { raycaster, pointerNDC, setPointer } from './picking.js?v=20261224g';
import { state } from './state.js?v=20261224g';
import { ensureAudio, bellNote, playChime, CHIME } from './audio.js?v=20261224g';
import { spawnBurst } from './burst.js?v=20261224g';
import { scheduleEnvelope, hideEnvelope } from './envelope.js?v=20261224g';
import { squishyEnabled, startSquishy, cancelSquishy } from './squishy.js?v=20261224g';

/* ==================== 彩带上的可点击星星 ==================== */
export const ribbonStars = [];
export const starHitMeshes = [];
let celebrated = false;

// 开场期间隐藏彩带星星，描线完成后恢复
export function setStarsVisible(v) {
  for (const s of ribbonStars) s.visible = v;
}

const _rp = new THREE.Vector3();
const _wp = new THREE.Vector3();
const litNumEl = document.getElementById('lit-num');

function makeStarGeometry() {
  const shape = new THREE.Shape();
  const outer = 0.34, inner = 0.145;
  for (let k = 0; k < 10; k++) {
    const r = k % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    k === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07, bevelEnabled: true, bevelThickness: 0.025,
    bevelSize: 0.025, bevelSegments: 2, steps: 1,
  });
  g.center();
  return g;
}

function updateCounter() {
  const lit = ribbonStars.filter(s => s.userData.lit).length;
  litNumEl.textContent = lit;
  state.glowTarget = lit / ribbonStars.length;
}

export function lightStar(star) {
  const u = star.userData;
  const first = !u.lit;
  u.lit = true;
  u.pulse = 1;
  state.ribbonPulse = 1;
  star.getWorldPosition(_wp);
  spawnBurst(_wp, u.color, first ? 80 : 40, first ? 1 : 0.7);
  playChime(u.idx);
  updateCounter();

  if (!celebrated && ribbonStars.every(s => s.userData.lit)) {
    celebrated = true;
    state.bloomSurge = 0.9;
    state.finaleTarget = 1;
    ensureAudio();
    [0, 2, 4, 5, 7].forEach((n, k) => bellNote(CHIME[n], 0.12 * k + 0.15, 0.24));
    ribbonStars.forEach((s, k) => {
      setTimeout(() => {
        s.getWorldPosition(_wp);
        spawnBurst(_wp, s.userData.color, 36, 1.1);
        s.userData.pulse = 1;
      }, k * 70);
    });
    setTimeout(() => {
      spawnBurst(new THREE.Vector3(0, TREE_H + 0.6, 0), new THREE.Color(0xffe9a8), 160, 1.6);
    }, ribbonStars.length * 70 + 150);
    if (squishyEnabled()) startSquishy(); else scheduleEnvelope(1.7);   // 星光余韵后信封飘入（?nbnbnb 先插脆皮捏捏）
  }
}

export function pickStar(clientX, clientY) {
  setPointer(clientX, clientY);
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(starHitMeshes, false);
  return hits.length ? hits[0].object.userData.star : null;
}

export function initStars() {
  const geo = makeStarGeometry();
  const hitGeo = new THREE.SphereGeometry(0.55, 8, 8);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const palette = [0xffd166, 0xff5d7a, 0xffd166, 0x7ce8ff, 0xffa94d, 0xffd166, 0xff5d7a, 0xffd166];
  const N = 8;
  const outward = new THREE.Vector3();

  for (let i = 0; i < N; i++) {
    const t = 0.05 + (i / (N - 1)) * (RIBBON_T_MAX - 0.1);
    ribbonPoint(t, _rp);
    const color = new THREE.Color(palette[i % palette.length]);
    const mat = new THREE.MeshStandardMaterial({
      color: color.clone().multiplyScalar(0.3), emissive: color, emissiveIntensity: 0.06,
      metalness: 0.55, roughness: 0.3,
    });
    const star = new THREE.Mesh(geo, mat);
    outward.set(_rp.x, 0, _rp.z).normalize();
    star.position.copy(_rp).addScaledVector(outward, 0.14);
    star.lookAt(star.position.x + outward.x, star.position.y, star.position.z + outward.z);
    star.rotateZ((Math.random() - 0.5) * 0.5);

    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.userData.star = star;
    star.add(hit);
    starHitMeshes.push(hit);

    star.userData = {
      idx: i, lit: false, pulse: 0, hover: 0,
      spin: (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.3),
      color,
    };
    treeGroup.add(star);
    ribbonStars.push(star);
  }
  document.getElementById('total-num').textContent = ribbonStars.length;
  updateCounter();

  document.getElementById('reset-btn').addEventListener('click', () => {
    ribbonStars.forEach(s => { s.userData.lit = false; s.userData.pulse = 0; });
    celebrated = false;
    state.finaleTarget = 0;
    cancelSquishy();
    hideEnvelope(false);
    updateCounter();
  });
}

export function updateStars(t, dt, hoveredStar) {
  for (const s of ribbonStars) {
    const u = s.userData;
    u.pulse = Math.max(0, u.pulse - dt * 1.6);
    u.hover += ((s === hoveredStar ? 1 : 0) - u.hover) * Math.min(1, dt * 10);
    const base = u.lit
      ? 1.15 + 0.35 * Math.sin(t * 2.2 + u.idx * 1.7)
      : 0.06 + 0.04 * Math.sin(t * 1.5 + u.idx * 2.3);
    s.material.emissiveIntensity = base + u.pulse * 4.5 + u.hover * 0.8;
    const sc = 1 + u.hover * 0.2 + u.pulse * 0.45;
    s.scale.setScalar(sc);
    s.rotateZ(u.spin * (u.lit ? 2.2 : 1) * dt);
  }
}
