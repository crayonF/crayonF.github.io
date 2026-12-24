import { SQ_EXIT_DELAY } from './config.js?v=20261224g';
import { scheduleEnvelope } from './envelope.js?v=20261224g';

/* ==================== 脆皮捏捏 · 爆浆白桃（?nbnbnb 彩蛋） ==================== */
// 完整移植 crispy-squishy-pro（vendor/crispy-squishy/，MIT）：软体黏土物理 + 蜡壳逐块裂/碎/脱落 +
// 剥壳手势 + 碎片落盘弹跳 + 二次碾碎 + 真实录音 ASMR + 陶瓷盘 + 棚拍背景，全部跑参考原代码。
// 彩蛋期以全屏 iframe 覆盖层运行参考应用，自动选中「爆浆白桃」，注入 CSS 隐藏按钮/设置栏；
// 读到参考 crackHud「全碎达成」后停留余韵 → 淡出 → 交棒信封。重置 / 重播经 cancelSquishy 移除覆盖层。
// 本模块只做编排，不重写物理；输入由 iframe 内参考应用自行处理。
// 提速：开场结束后即「隐藏预热」——display:none 的 iframe 提前完成加载/编译/PMREM/首缩略图并选好白桃
// （display:none 抑制 rAF 不抢 CPU；playing=true 停缩略图风暴），点满星星触发时直接显影，近乎零等待。

export const squishyEnabled = () => location.search.includes('nbnbnb');

/* ---------- 预加载 + 隐藏预热（?nbnbnb 首次线上提速） ---------- */
let preloaded = false;
export function preloadSquishy() {
  if (!squishyEnabled() || preloaded) return;
  preloaded = true;
  const add = (rel, href, cross) => {
    const l = document.createElement('link');
    l.rel = rel; l.href = href;
    if (cross) l.crossOrigin = 'anonymous';
    document.head.appendChild(l);
  };
  // 暖 three CDN 缓存（iframe 与父页共享 HTTP 缓存）
  ['build/three.module.js', 'examples/jsm/controls/OrbitControls.js',
    'examples/jsm/environments/RoomEnvironment.js', 'examples/jsm/objects/MarchingCubes.js']
    .forEach(p => add('modulepreload', 'https://cdn.jsdelivr.net/npm/three@0.170.0/' + p, true));
  ensureFrame();   // 隐藏 iframe 提前加载/编译/选白桃
}

const VENDOR_URL = './vendor/crispy-squishy/index.html';
// 隐藏按钮 / 设置栏，保留进度条 crackHud 与操作小手提示
const HIDE_CSS = '#back,#topright,#tools,#rightRail,#bottom,#diyDrawer,#recPill,#cleanExit,#hintTool,.title-row{display:none!important}';

let phase = 'off';            // off | warm(隐藏预热) | loading(已触发未就绪) | idle | burst | exit
let overlay = null, frame = null, doc = null, ready = false;
let label = '', pollAt = 0, exitAt = 0, burstTimer = null;

function ensureFrame() {
  if (overlay) return;
  overlay = document.createElement('div');
  overlay.id = 'sq-stage';
  overlay.classList.add('warm');          // display:none 预热，不占画面
  frame = document.createElement('iframe');
  frame.id = 'sq-frame';
  frame.src = VENDOR_URL;
  frame.setAttribute('title', '爆浆白桃捏捏');
  frame.addEventListener('load', onReady);
  overlay.appendChild(frame);
  document.body.appendChild(overlay);
  if (phase === 'off') phase = 'warm';
}

function onReady() {
  if (!frame || (phase !== 'warm' && phase !== 'loading')) return;
  doc = frame.contentDocument;
  if (!doc) { teardown(); return; }
  const st = doc.createElement('style');
  st.textContent = HIDE_CSS;
  doc.head.appendChild(st);
  const card = doc.querySelector('.card[data-toy="peach"]');
  if (card) card.click();          // enterToy(peach) → playing（停缩略图风暴）
  ready = true;
  overlay.classList.add('ready');
  if (phase === 'loading') reveal();       // 触发早于就绪：就绪即显影
}

function reveal() {
  overlay.classList.remove('warm');
  phase = 'idle';
}

function beginBurst() {
  if (phase !== 'idle') return;
  phase = 'burst';
  burstTimer = setTimeout(() => {
    burstTimer = null;
    if (phase !== 'burst') return;
    phase = 'exit'; exitAt = performance.now();
    if (overlay) overlay.classList.add('leave');
  }, SQ_EXIT_DELAY * 1000);
}

function teardown() {
  if (burstTimer) { clearTimeout(burstTimer); burstTimer = null; }
  if (overlay) { overlay.remove(); overlay = null; }
  frame = null; doc = null; ready = false; label = ''; pollAt = 0; exitAt = 0;
  phase = 'off';
}

/* ==================== 对外 API ==================== */
// 仅「已显影」才算激活：隐藏预热/未就绪期主场景照常渲染与拾取
export const squishyActive = () => phase === 'idle' || phase === 'burst' || phase === 'exit';

export function startSquishy() {
  if (phase === 'idle' || phase === 'burst' || phase === 'exit') return;
  ensureFrame();
  overlay.classList.remove('warm');   // 触发即显同色遮罩；预热已就绪则直接显影，未就绪 onReady 再显影
  if (ready) reveal();
  else phase = 'loading';
}
export function cancelSquishy() { if (squishyActive()) teardown(); }   // 隐藏预热保留，供下次触发秒开

// 输入由 iframe 内参考应用处理；以下保留接口供 interaction 安全调用（空操作）
export function pressSquishy() {}
export function releaseSquishy() {}
export function pickSquishy() { return null; }
export function hoverSquishy() { return false; }
export function crushShard() {}

// 测试钩子：跳过手动捏碎，直接走「全碎达成」交棒链路
export function debugComplete() { if (phase === 'idle') beginBurst(); }

export function updateSquishy(t, dt) {
  if (phase !== 'idle' && phase !== 'exit') return;
  const now = performance.now();   // 墙钟：参考 sim 抢占 CPU 时父页 rAF 低帧，dt 累积会失真
  if (phase === 'idle' && doc) {
    if (now - pollAt >= 250) {
      pollAt = now;
      const el = doc.getElementById('crackLabel');
      label = el ? el.textContent : '';
      if (label === '全碎达成') beginBurst();
    }
  } else if (phase === 'exit') {
    if (now - exitAt >= 500) { teardown(); scheduleEnvelope(0.6); return; }   // teardown 后覆盖层已移除，本帧即返
  }
}

export function info() {
  const m = /(\d+)%/.exec(label);
  return { phase, label, progress: m ? +m[1] : 0, frame: !!frame, ready, playing: !!(doc && doc.body.classList.contains('playing')) };
}