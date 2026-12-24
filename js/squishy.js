import { state } from './state.js?v=20261224f';
import { SQ_EXIT_DELAY } from './config.js?v=20261224f';
import { scheduleEnvelope } from './envelope.js?v=20261224f';

/* ==================== 脆皮捏捏 · 爆浆白桃（?nbnbnb 彩蛋） ==================== */
// 完整移植 crispy-squishy-pro（vendor/crispy-squishy/，MIT）：软体黏土物理 + 蜡壳逐块裂/碎/脱落 +
// 剥壳手势 + 碎片落盘弹跳 + 二次碾碎 + 真实录音 ASMR + 陶瓷盘 + 棚拍背景，全部跑参考原代码。
// 彩蛋期以全屏 iframe 覆盖层运行参考应用，自动选中「爆浆白桃」，注入 CSS 隐藏按钮/设置栏；
// 读到参考 crackHud「全碎达成」后停留余韵 → 淡出 → 交棒信封。重置 / 重播经 cancelSquishy 移除覆盖层。
// 本模块只做编排，不重写物理；输入由 iframe 内参考应用自行处理。

export const squishyEnabled = () => location.search.includes('nbnbnb');

const VENDOR_URL = './vendor/crispy-squishy/index.html';
// 隐藏按钮 / 设置栏，保留进度条 crackHud 与操作小手提示
const HIDE_CSS = '#back,#topright,#tools,#rightRail,#bottom,#diyDrawer,#recPill,#cleanExit,#hintTool,.title-row{display:none!important}';

let phase = 'off';            // off | loading | idle | burst | exit
let overlay = null, frame = null, doc = null;
let label = '', pollAt = 0, exitAt = 0, burstTimer = null;

function onReady() {
  if (phase !== 'loading' || !frame) return;
  doc = frame.contentDocument;
  if (!doc) { teardown(); return; }
  const st = doc.createElement('style');
  st.textContent = HIDE_CSS;
  doc.head.appendChild(st);
  const card = doc.querySelector('.card[data-toy="peach"]');
  if (card) card.click();          // enterToy(peach) → playing
  if (overlay) overlay.classList.add('ready');   // 进入 playing 后才显影，遮住加载期首页列表闪帧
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
  frame = null; doc = null; label = ''; pollAt = 0; exitAt = 0;
  phase = 'off';
}

/* ==================== 对外 API ==================== */
export const squishyActive = () => phase !== 'off';

export function startSquishy() {
  if (phase !== 'off') return;
  phase = 'loading';
  overlay = document.createElement('div');
  overlay.id = 'sq-stage';
  frame = document.createElement('iframe');
  frame.id = 'sq-frame';
  frame.src = VENDOR_URL;
  frame.setAttribute('title', '爆浆白桃捏捏');
  frame.addEventListener('load', onReady);
  overlay.appendChild(frame);
  document.body.appendChild(overlay);
}
export function cancelSquishy() { if (phase !== 'off') teardown(); }

// 输入由 iframe 内参考应用处理；以下保留接口供 interaction 安全调用（空操作）
export function pressSquishy() {}
export function releaseSquishy() {}
export function pickSquishy() { return null; }
export function hoverSquishy() { return false; }
export function crushShard() {}

// 测试钩子：跳过手动捏碎，直接走「全碎达成」交棒链路
export function debugComplete() { if (phase === 'idle') beginBurst(); }

export function updateSquishy(t, dt) {
  if (phase === 'off') return;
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
  return { phase, label, progress: m ? +m[1] : 0, frame: !!frame, playing: !!(doc && doc.body.classList.contains('playing')) };
}