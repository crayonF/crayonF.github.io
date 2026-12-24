import * as THREE from 'three';

/* ==================== 拾取工具 ==================== */
// 全局共享的射线与指针 NDC，供星星 / 挂件 / 悬停共用
export const raycaster = new THREE.Raycaster();
export const pointerNDC = new THREE.Vector2(-2, -2);

export function setPointer(clientX, clientY) {
  pointerNDC.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
}
