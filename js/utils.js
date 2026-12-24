import * as THREE from 'three';

/* ==================== 材质 / 几何缓存 ==================== */
// 同色同参数材质全局共享，避免重复创建
const ornMatCache = new Map();
export function stdMat(color, opts = {}) {
  const key = color + '|' + JSON.stringify(opts);
  if (!ornMatCache.has(key)) ornMatCache.set(key, new THREE.MeshStandardMaterial({ color, ...opts }));
  return ornMatCache.get(key);
}

const ornGeoCache = new Map();
export function geo(key, maker) {
  if (!ornGeoCache.has(key)) ornGeoCache.set(key, maker());
  return ornGeoCache.get(key);
}

/* ==================== 终章发光登记 ==================== */
// 材质 → 发光基准（base / emissive / phase），终章时统一呼吸发光
export const ornGlowMats = new Map();

export function registerGlow(root) {
  root.traverse(o => {
    if (o.isMesh && o.material.emissive && !ornGlowMats.has(o.material)) {
      ornGlowMats.set(o.material, {
        base: o.material.emissiveIntensity,
        emissive: o.material.emissive.clone(),
        phase: Math.random() * Math.PI * 2,
      });
    }
  });
}
