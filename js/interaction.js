import { renderer, camera } from './core.js?v=20261224a';
import { raycaster, pointerNDC, setPointer } from './picking.js?v=20261224a';
import { ensureAudio } from './audio.js?v=20261224a';
import { starHitMeshes, pickStar, lightStar } from './stars.js?v=20261224a';
import { state } from './state.js?v=20261224a';

/* ==================== 点击 / 悬停交互 ==================== */
// 挂件拖拽 API 由 ornaments 模块注入，避免循环依赖
let dragApi = null;
export function bindDrag(api) { dragApi = api; }
const dragging = () => !!dragApi && dragApi.isDragging();

let hoveredStar = null;
let downX = 0, downY = 0, downT = 0;

export function initInteraction() {
  renderer.domElement.addEventListener('pointerdown', e => {
    if (state.introLock) return;   // 开场运镜期间不响应场景交互
    ensureAudio();
    const orn = dragApi && dragApi.pickOrnament(e.clientX, e.clientY);
    if (orn) { dragApi.startDrag(orn, e, false); return; }
    downX = e.clientX; downY = e.clientY; downT = performance.now();
  });
  renderer.domElement.addEventListener('pointerup', e => {
    if (state.introLock) return;
    if (dragging()) return;   // 挂件拖拽由 window 层处理
    const dx = e.clientX - downX, dy = e.clientY - downY;
    if (dx * dx + dy * dy < 64 && performance.now() - downT < 600) {
      const star = pickStar(e.clientX, e.clientY);
      if (star) lightStar(star);
    }
  });
  addEventListener('pointermove', e => {
    if (dragging()) { dragApi.updateDrag(e); return; }
    if (e.pointerType === 'touch') return;
    setPointer(e.clientX, e.clientY);
  });
  addEventListener('pointerup', e => { if (dragging()) dragApi.endDrag(e); });
  addEventListener('pointercancel', e => { if (dragging()) dragApi.endDrag(e, true); });
}

export function updateHover() {
  if (dragging() || state.introLock) return hoveredStar;
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(starHitMeshes, false);
  const star = hits.length ? hits[0].object.userData.star : null;
  if (star !== hoveredStar) {
    hoveredStar = star;
    renderer.domElement.style.cursor = star ? 'pointer' : '';
  }
  return hoveredStar;
}
