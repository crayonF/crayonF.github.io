/* ==================== 可调参数 ==================== */
export const TREE_H = 13;      // 树高
export const VIEW_DIST = 29;   // 日常机位半径（整体视野拉远后的落位）
export const VIEW_Y = 9.2;     // 日常机位高度
export const TREE_R = 4.4;     // 底部半径

export const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
export const Q = isMobile ? 0.5 : 1;   // 移动端降低粒子量

export const RIBBON_TURNS = 3;      // 彩带缠绕圈数
export const RIBBON_T_MAX = 0.82;   // 彩带覆盖到树高的比例

export const TREE_TIERS = 9;        // 层叠枝裙层数

// 层叠枝裙轮廓：t 为整体高度 0..1，s 为径向 0..1（1 = 裙边）
// 每层自层底外张、向上内收，裙边下垂；层间形成凹口 → 波浪层叠轮廓
// 树粒子 / 彩灯 / 彩带 / 挂件 / 拾取罩共用此剖面，保证形状一致
export function treeSkirt(t, s) {
  const k = Math.min(TREE_TIERS - 1, Math.floor(t * TREE_TIERS));
  const u = t * TREE_TIERS - k;
  const tierH = TREE_H / TREE_TIERS;
  const baseR = TREE_R * Math.pow(1 - k / TREE_TIERS, 0.9);
  const r = baseR * (1 - 0.62 * Math.pow(u, 1.5)) * s;
  const y = Math.max(0.02, (k + u) * tierH - 0.55 * tierH * s * s * (1 - u * 0.55));
  return [r, y];
}

/* ==================== 相机 / 渲染 ==================== */
export const FOV = 45;          // 垂直视场角：勿改！pointScale 与散相 uScatterScale 联动，改则粒子变形
export const EXPOSURE = 1.25;   // ACES 色调映射曝光
export const DPR_CAP = 2;       // 像素比上限：移动端也保 2（1.5 在高 DPI 手机上发糊），负载靠 Q 与半分辨率泛光控
export const CTRL_MIN_DIST = 14;    // OrbitControls 最近距离
export const CTRL_MAX_DIST = 54;    // OrbitControls 最远距离
export const CTRL_MIN_POLAR = Math.PI * 0.12; // 俯角上限
export const CTRL_MAX_POLAR = Math.PI * 0.56; // 仰角上限
export const CTRL_TARGET = [0, 6.2, 0];       // 日常注视点

/* ==================== 后期泛光 ==================== */
export const BLOOM_STRENGTH = 0.6;  // 基础强度；终章浪涌另加 state.bloomSurge
export const BLOOM_RADIUS = 0.38;   // 收 tight 光晕，减手机上的糊感
export const BLOOM_THRESHOLD = 0.2;

/* ==================== 夜空 / 星海 / 飘雪 ==================== */
export const AURORA_INTENSITY = 0.62; // 极光亮度（uAurora）
export const SEA_R = 32;        // 星海外半径
export const SEA_N = 12000;     // 星海粒子数（×Q）
export const SNOW_N = 700;      // 飘雪数量（×Q）
export const SNOW_RANGE = 34;   // 飘雪横向半宽
export const SNOW_TOP = 34;     // 飘雪顶部高度
export const SNOW_SIZE = 0.19;  // 雪花点尺寸
export const SNOW_OPACITY = 0.7;
export const BG_STAR_SIZE = 0.3;    // 背景星点尺寸
export const BG_STAR_OPACITY = 0.7;
export const POINT_COMP = 1.16; // 视野拉远后粒子视径 ∝1/dist 变小，像素换算同步补偿

/* ==================== 粒子数量（×Q） ==================== */
export const N_TREE = 16000;    // 树体
export const N_SPIRAL = 300;    // 螺旋彩灯
export const N_EXTRA = 220;     // 表面随机装饰灯
export const N_TOPSTAR = 340;   // 顶星
export const N_GROUND = 2600;   // 地面光晕
export const N_BGSTARS = 1400;  // 背景星空

/* ==================== 日常亮度公式 ==================== */
// world 每帧与 intro 落定 lerp 目标共用：两处必须同式，只改这里
// g = state.glow（点亮进度），f = state.finale（终章退暗因子）
export function boostTree(g, f)   { return (0.52 + 0.78 * g) * (1 - 0.38 * f); }
export function boostLight(g, f)  { return (0.7 + 1.5 * g) * (1 - 0.32 * f); }
export function boostGround(g, f) { return (0.55 + 0.7 * g) * (1 - 0.25 * f); }
export function boostSea(g, f)    { return (0.95 + 0.6 * g) * (1 - 0.2 * f); }

/* ==================== 背景音乐 ==================== */
// 版权录音不能随项目分发：把歌曲存为 index.html 同目录下列任一文件名
export const BGM_CANDIDATES = ['./bgm.mp3', './bestforyou.mp3', './最好的都给你.mp3'];
export const BGM_VOL = 0.9;     // 淡入后的 BGM 目标音量

/* ==================== 脆皮捏捏（?nbnbnb 彩蛋） ==================== */
// 完整移植 crispy-squishy-pro（vendor/crispy-squishy/）：软体物理/蜡壳/ASMR/陶瓷盘/背景均跑参考原代码，
// 本处仅保留编排参数；造型/手感/托盘等调参在 vendor 源内。
export const SQ_EXIT_DELAY = 1.4;  // 「全碎达成」后余韵停留，再淡出交棒信封

