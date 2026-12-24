import * as THREE from 'three';
import { spawnBurst } from './burst.js?v=20261224g';
import { ensureAudio, bellNote, CHIME } from './audio.js?v=20261224g';

/* ==================== 终章祝福信封 ==================== */
// 星星全部点亮后：信封飘入 → 落定 → 翻盖开封 → 信纸升起展开「圣诞快乐」
// 全部阶段由 #env-layer 的类驱动：on(飘入) → open(翻盖) → rise(升信) → full(展信) → leave(飘走)
const layer = document.getElementById('env-layer');
const closeBtn = document.getElementById('env-close');
// 信纸标题：?sssyyy 时改为专属祝词（固定文案，非通用 ?msg= 参数）
const LETTER_TITLE = location.search.includes('sssyyy') ? '圣诞快乐宋妍公主' : location.search.includes('nbnbnb') ? '圣诞快乐11老师' : '圣诞快乐';
function applyLetterTitle() {
  const t = layer.querySelector('.letter-title');
  t.innerHTML = [...LETTER_TITLE].map(c => `<span>${c}</span>`).join('');
  layer.classList.toggle('long-title', LETTER_TITLE.length > 4);
}
const timers = [];
let shown = false;

const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
function clearTimers() { timers.forEach(clearTimeout); timers.length = 0; }

// 终章庆祝后延迟飘入，留出星光爆发的余韵
export function scheduleEnvelope(delaySec = 1.7) {
  clearTimers();
  later(showEnvelope, delaySec * 1000);
}

export function showEnvelope() {
  if (shown) return;
  shown = true;
  clearTimers();
  layer.classList.remove('leave', 'prewarm', 'open', 'rise', 'full');
  layer.classList.add('on');
  layer.setAttribute('aria-hidden', 'false');
  later(() => {                       // 落定轻铃
    ensureAudio();
    bellNote(CHIME[5], 0, 0.16);
    bellNote(CHIME[7], 0.1, 0.12);
  }, 1150);
  later(() => layer.classList.add('open'), 1500);
  later(() => bellNote(CHIME[4], 0, 0.14), 1650);   // 开封
  later(() => layer.classList.add('rise'), 2150);
  later(() => {                       // 展信：金字逐字浮现 + 星屑礼花
    layer.classList.add('full');
    spawnBurst(new THREE.Vector3(0, 7.6, 5), new THREE.Color(0xffe9a8), 120, 1.3);
    [0, 2, 4, 5, 7].forEach((n, k) => bellNote(CHIME[n], 0.09 * k, 0.2));
    closeBtn.focus?.({ preventScroll: true });
  }, 3050);
}

// fly=true 飘走收尾；false 立即隐藏（重置 / 重播开场）
export function hideEnvelope(fly = false) {
  clearTimers();
  const off = () => layer.classList.remove('on', 'open', 'rise', 'full', 'leave', 'prewarm');
  if (!shown) { off(); return; }
  shown = false;
  layer.setAttribute('aria-hidden', 'true');
  if (fly) {
    layer.classList.add('leave');
    later(off, 750);
  } else off();
}

export function initEnvelope() {
  applyLetterTitle();
  closeBtn.addEventListener('click', () => hideEnvelope(true));
  addEventListener('keydown', e => { if (e.key === 'Escape' && shown) hideEnvelope(true); });
  // 预热合成路径：开场轻载期以极低 opacity 真跑一遍信封全阶段合成（屏外/opacity 0 会被合成器裁剪），
  // 把遮罩层与渐变的一次性光栅开销从终章奖励时刻移走；
  // 独立定时器：不受 clearTimers 影响（initIntro 同步 hideEnvelope 会清掉受管定时器）
  setTimeout(() => {
    if (shown) return;
    layer.classList.add('on', 'open', 'rise', 'full', 'prewarm');
    setTimeout(() => { if (!shown) layer.classList.add('leave'); }, 1100);  // 飘走合成变体也预热
    setTimeout(() => {
      if (!shown) layer.classList.remove('on', 'open', 'rise', 'full', 'leave', 'prewarm');
      else layer.classList.remove('prewarm');
    }, 2100);
  }, 250);
}
