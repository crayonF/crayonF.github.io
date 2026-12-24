/* ==================== 入口编排 ==================== */
// 各功能模块职责：
//   config      可调参数            core        场景 / 相机 / 渲染器 / 控制器
//   state       全局亮度状态机      picking     共享射线拾取
//   particles   粒子材质与贴图      utils       材质 / 几何缓存与发光登记
//   audio       WebAudio 合成音效   burst       爆裂粒子池
//   world       树 / 彩灯 / 顶星 / 地面 / 雪 / 背景星
//   ribbon      螺旋彩带            stars       可点击星星与终章庆祝
//   ornaments   挂件系统            interaction 点击 / 悬停 / 拖拽分发
//   fx          后期泛光            intro       开场电影序列
//   starsea     地面星海            aurora      极光天幕
//   envelope    终章祝福信封      squishy     脆皮捏捏彩蛋（?nbnbnb）
import { camera, renderer, controls } from './core.js?v=20261224g';
import { updatePointScale } from './particles.js?v=20261224g';
import { state, updateState } from './state.js?v=20261224g';
import { initWorld, updateWorld } from './world.js?v=20261224g';
import { initRibbon, updateRibbon } from './ribbon.js?v=20261224g';
import { initStars, updateStars } from './stars.js?v=20261224g';
import { initFX, updateFX, resizeFX, renderFX } from './fx.js?v=20261224g';
import { initOrnaments, updateOrnaments } from './ornaments.js?v=20261224g';
import { initInteraction, updateHover } from './interaction.js?v=20261224g';
import { initMuteButton, initMusicButton } from './audio.js?v=20261224g';
import { updateBursts } from './burst.js?v=20261224g';
import { initIntro, updateIntro } from './intro.js?v=20261224g';
import { initEnvelope } from './envelope.js?v=20261224g';
import { updateSquishy, squishyActive, preloadSquishy } from './squishy.js?v=20261224g';

/* ==================== 初始化 ==================== */
initWorld();
initRibbon();
initStars();
initFX();
initOrnaments();
initInteraction();
initMuteButton();
initMusicButton();
initEnvelope();
initIntro();

/* ==================== 自适应 ==================== */
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  resizeFX(innerWidth, innerHeight);
  updatePointScale();
});

/* ==================== 动画循环 ==================== */
let elapsed = 0;
let last = performance.now();
let sqPreloaded = false;

function animate(now) {
  requestAnimationFrame(animate);

  const raw = (now - last) / 1000;
  const dt = Math.min(raw, 0.05);
  last = now;
  elapsed += dt;
  const t = elapsed;

  updateState(dt);          // 亮度 / 终章 / 脉冲平滑
  updateWorld(t, dt);       // 树与彩灯提亮、自转、飘雪
  updateRibbon(t);          // 彩带流动与闪亮
  updateIntro(t, Math.min(raw, 0.12));  // 开场时钟低帧率下仍贴近真实时间
  if (!state.introLock && !sqPreloaded) { sqPreloaded = true; preloadSquishy(); }   // 开场结束后暖捏捏缓存（?nbnbnb 才生效）
  updateOrnaments(t, dt);   // 挂件终章呼吸发光与星火
  const hoveredStar = updateHover();
  updateStars(t, dt, hoveredStar);  // 星星自旋 / 悬停 / 点亮发光
  updateSquishy(t, dt);     // 脆皮捏捏（?nbnbnb 彩蛋，未激活即返）
  updateBursts(dt);         // 爆裂粒子
  updateFX();               // 泛光浪涌

  // 开场航拍期间跳过控制器：其距离/极角 clamp 与 lookAt(target) 会覆写样条机位/注视点/bank
  if (!state.introLock) controls.update();
  if (!squishyActive()) renderFX();   // 捏捏覆盖期 iframe 自绘，跳过本场景渲染省 CPU
}
requestAnimationFrame(animate);

/* ---------- 调试钩子（仅 ?debug=1） ---------- */
if (new URLSearchParams(location.search).has('debug')) {
  const [core, stateMod, stars, intro, envelope, ornaments, world, particles, fx, audio, squishy] = await Promise.all([
    import('./core.js?v=20261224g'),
    import('./state.js?v=20261224g'),
    import('./stars.js?v=20261224g'),
    import('./intro.js?v=20261224g'),
    import('./envelope.js?v=20261224g'),
    import('./ornaments.js?v=20261224g'),
    import('./world.js?v=20261224g'),
    import('./particles.js?v=20261224g'),
    import('./fx.js?v=20261224g'),
    import('./audio.js?v=20261224g'),
    import('./squishy.js?v=20261224g'),
  ]);
  window.__xmas = { core, state: stateMod.state, stars, intro,
    envelope, ornaments, world, particles, fx, audio, squishy };
}
