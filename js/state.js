/* ==================== 全局亮度状态机 ==================== */
// glow：星星点亮进度（0→1），树 / 彩灯 / 地面 / 彩带随之提亮
// finale：点满后的终章因子，树与彩带退暗、挂件接管光芒
// ribbonPulse：点击星星时彩带闪亮；bloomSurge：点满时泛光浪涌
export const state = {
  glow: 0, glowTarget: 0,
  ribbonPulse: 0,
  bloomSurge: 0,
  finale: 0, finaleTarget: 0,
  sparkleTimer: 0,
  introLock: false,   // 开场运镜期间锁定交互
};

export function updateState(dt) {
  state.glow += (state.glowTarget - state.glow) * Math.min(1, dt * 2.2);
  state.finale += (state.finaleTarget - state.finale) * Math.min(1, dt * 1.6);
  state.ribbonPulse = Math.max(0, state.ribbonPulse - dt * 2.2);
  state.bloomSurge = Math.max(0, state.bloomSurge - dt * 0.45);
}
