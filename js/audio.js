import { BGM_CANDIDATES, BGM_VOL } from './config.js?v=20261224a';

/* ==================== 合成音效 ==================== */
// WebAudio 合成铃音 / 挂件音效，默认开启，顶部静音按钮一键全局静音
let audioCtx = null, masterGain = null, muted = false;

export function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = muted ? 0 : 0.5;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

export function bellNote(freq, when = 0, vol = 0.3) {
  if (!audioCtx || muted) return;
  const t0 = audioCtx.currentTime + when;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
  g.connect(masterGain);
  const o1 = audioCtx.createOscillator();
  o1.type = 'sine'; o1.frequency.value = freq;
  const o2 = audioCtx.createOscillator();
  o2.type = 'sine'; o2.frequency.value = freq * 2.01;
  const g2 = audioCtx.createGain(); g2.gain.value = 0.35;
  o1.connect(g); o2.connect(g2); g2.connect(g);
  o1.start(t0); o2.start(t0);
  o1.stop(t0 + 1.5); o2.stop(t0 + 1.5);
}

export const CHIME = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5];
export function playChime(idx) {
  ensureAudio();
  bellNote(CHIME[idx % CHIME.length], 0, 0.28);
}

export function ornSound(kind) {
  ensureAudio();
  if (!audioCtx || muted) return;
  if (kind === 'pick') bellNote(1318.5, 0, 0.07);
  else if (kind === 'place') { bellNote(1567.98, 0, 0.1); bellNote(2093, 0.04, 0.07); }
  else if (kind === 'random') [0, 2, 4].forEach((n, k) => bellNote(CHIME[n] * 2, k * 0.07, 0.08));
  else if (kind === 'trash') {
    const t0 = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(320, t0);
    o.frequency.exponentialRampToValueAtTime(70, t0 + 0.28);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.16, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
    o.connect(g); g.connect(masterGain);
    o.start(t0); o.stop(t0 + 0.32);
  }
}

/* 碎壳 / 爆浆噪声冲击：白噪声 → 带通（可扫频）→ 包络，供脆皮捏捏 ASMR 用 */
let noiseBuf = null;
export function noiseHit(vol = 0.2, dur = 0.12, freq = 2200, sweepTo = 0) {
  if (!audioCtx || muted) return;
  if (!noiseBuf) {
    noiseBuf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 0.5), audioCtx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = audioCtx.currentTime;
  const src = audioCtx.createBufferSource(); src.buffer = noiseBuf;
  const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.9;
  if (sweepTo) bp.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t0 + dur);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(bp); bp.connect(g); g.connect(masterGain);
  src.start(t0); src.stop(t0 + dur + 0.02);
}

export function initMuteButton() {
  const muteBtn = document.getElementById('mute-btn');
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.5;
    if (bgmEl) bgmEl.volume = muted ? 0 : bgmLevel;
    document.getElementById('ico-on').style.display = muted ? 'none' : '';
    document.getElementById('ico-off').style.display = muted ? '' : 'none';
    muteBtn.title = muted ? '开启声音' : '关闭声音';
  });
}
/* ==================== 背景音乐 ==================== */
// 源优先级：?bgm= URL > 同目录候选曲目（bgm.mp3 / bestforyou.mp3 / 最好的都给你.mp3）> 用户经音乐按钮选择的本地文件。
// 版权录音不能随项目分发：把《最好的都给你》存为 index.html 同目录上述任一文件名。
// **BGM 走原生 media element 直出，不接入 WebAudio 图**：移动端重负载下 MediaElementSource
// 依赖音频线程与主线程握手，易卡顿/首触不出声；原生播放管线独立缓冲，淡入/静音改用 volume  tween。
// 页面打开即尝试播放（preload=auto 先缓冲）：策略允许时直接出声；被拦截时 armed 待触发，
// 任意首次轻触/按键立即 play()（无需等 AudioContext resume）。
// 目录无音频文件时：移除音乐按钮与选曲器，不播放任何替代音乐（铃音音效保留）。
let bgmEl = null, bgmKind = 'none', bgmName = '';
let bgmPlaying = false, bgmStarted = false, bgmURL = null;
let bgmLevel = 0, bgmFadeTimer = null;
let armed = false, armHandler = null, finishAt = 0;
const musicBtn = document.getElementById('music-btn');
const musicFile = document.getElementById('music-file');

/* volume 淡入淡出：定时器驱动（不依赖 rAF，主线程渲染忙时仍能推进）；bgmLevel 记录未静音电平 */
function bgmFade(to, sec) {
  if (bgmFadeTimer) { clearInterval(bgmFadeTimer); bgmFadeTimer = null; }
  const from = bgmLevel;
  bgmLevel = to;
  if (!bgmEl) return;
  if (sec <= 0) { bgmEl.volume = muted ? 0 : to; return; }
  const t0 = performance.now();
  bgmFadeTimer = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / (sec * 1000));
    const v = from + (to - from) * k;
    bgmLevel = v;
    if (bgmEl) bgmEl.volume = muted ? 0 : v;
    if (k >= 1) { clearInterval(bgmFadeTimer); bgmFadeTimer = null; }
  }, 50);
}
function bgmUI() {
  if (!musicBtn.isConnected) return;
  musicBtn.classList.toggle('playing', bgmPlaying && !armed);
  musicBtn.classList.toggle('paused', bgmKind === 'track' && !bgmPlaying && !armed);
  musicBtn.classList.toggle('armed', armed);
  musicBtn.title = armed
    ? `《${bgmName}》已就绪 · 浏览器自动播放限制，轻触页面立即播放`
    : bgmPlaying ? `正在播放：${bgmName} · 单击暂停/播放 · 双击换曲` : `已暂停：${bgmName} · 单击播放 · 双击换曲`;
  musicBtn.setAttribute('aria-label', musicBtn.title);
}
function armGesture() {
  if (armHandler) return;
  armHandler = () => { ensureAudio(); finishAutoplay(); };
  ['pointerdown', 'keydown', 'touchend'].forEach(ev => document.addEventListener(ev, armHandler, true));
}
function disarmGesture() {
  if (!armHandler) return;
  ['pointerdown', 'keydown', 'touchend'].forEach(ev => document.removeEventListener(ev, armHandler, true));
  armHandler = null;
}
function armPending() {
  armed = true; armGesture(); bgmUI();
}
/* 首次手势后直接 play()：不依赖 AudioContext 状态，移动端首触即出声 */
function finishAutoplay() {
  if (!armed) return;
  if (!bgmEl) { armed = false; disarmGesture(); bgmUI(); return; }
  bgmEl.muted = false;
  bgmEl.volume = muted ? 0 : bgmLevel;
  bgmEl.play().then(() => {
    bgmPlaying = true; armed = false; disarmGesture(); finishAt = performance.now();
    bgmFade(BGM_VOL, 1.2); bgmUI();
  }).catch(() => {});
}
/* 打开即播链：未静音直 play → 被拒则静音起播（策略允许）→ 程序化解除静音。
   已在播放的媒体改静音态不会重新触发自动播放策略，故多数引擎无需任何触摸即出声 */
function mutedAutoplay() {
  if (!bgmEl) return;
  bgmEl.muted = true;
  bgmEl.volume = 0; bgmLevel = 0;
  let retried = false;
  const start = () => {
    if (!bgmEl || bgmPlaying) return;
    bgmEl.play().then(() => {
      bgmPlaying = true; armed = false; disarmGesture(); bgmUI();
      tryUnmute();
    }).catch(err => {
      // 部分引擎在媒体未就绪时连静音起播也拒：等 canplay / 短延迟再试一次
      if (!retried && err && err.name === 'NotAllowedError') { retried = true; setTimeout(start, 400); }
      else armPending();
    });
  };
  if (bgmEl.readyState >= 2) start();
  else {
    bgmEl.addEventListener('canplay', start, { once: true });
    setTimeout(() => { if (!bgmPlaying && !armed) start(); }, 1500);
  }
}
function tryUnmute() {
  if (!bgmEl || !bgmEl.muted) return;
  bgmEl.muted = false;
  bgmEl.volume = muted ? 0 : bgmLevel;
  bgmFade(BGM_VOL, 1.2);
  // 个别引擎（Safari）无手势解除静音会暂停：300ms 后若暂停则回退静音播放 + armed，首触恢复
  setTimeout(() => {
    if (!bgmEl) return;
    if (bgmEl.paused && !document.hidden) {
      bgmEl.muted = true;
      bgmEl.play().catch(() => {});
      armPending();
    } else { armed = false; disarmGesture(); bgmUI(); }
  }, 300);
}
/* iOS 微信内置浏览器（WKWebView）连静音起播也拒绝；WeixinJSBridge 回调内调用 play()
   被微信豁免（H5 页面自动播放的标准通道）。桥未就绪时等 WeixinJSBridgeReady 事件。 */
const isWechat = /MicroMessenger/i.test(navigator.userAgent);
function wechatBridge(cb) {
  const invoke = () => { try { window.WeixinJSBridge.invoke('getNetworkType', {}, cb); } catch (e) { cb(); } };
  if (window.WeixinJSBridge && window.WeixinJSBridge.invoke) invoke();
  else document.addEventListener('WeixinJSBridgeReady', invoke, { once: true });
}
function wechatAutoplay() {
  const go = () => {
    if (!bgmEl || bgmPlaying) return;
    bgmEl.muted = false;
    bgmEl.volume = muted ? 0 : bgmLevel;
    bgmEl.play().then(() => {
      bgmPlaying = true; armed = false; disarmGesture();
      bgmFade(BGM_VOL, 1.2); bgmUI();
    }).catch(() => mutedAutoplay());
  };
  wechatBridge(go);
  // 桥始终未就绪（异常环境）2.5s 后走常规链；桥晚到时 go 仍可救回 armed 态
  setTimeout(() => { if (!bgmPlaying && !armed) mutedAutoplay(); }, 2500);
}
function stopBgmSources() {
  if (bgmFadeTimer) { clearInterval(bgmFadeTimer); bgmFadeTimer = null; }
  if (bgmEl) { bgmEl.onerror = null; bgmEl.pause(); bgmEl.removeAttribute('src'); bgmEl.load(); bgmEl = null; }
  if (bgmURL) { URL.revokeObjectURL(bgmURL); bgmURL = null; }
}
/* 目录无可用音频：移除音乐按钮与选曲器，不留任何替代音乐 */
function noMusic() {
  stopBgmSources();
  bgmKind = 'none'; bgmName = ''; bgmPlaying = false; armed = false;
  disarmGesture();
  musicBtn.remove();
  musicFile.remove();
}
function playTrack(url, name, objectURL) {
  stopBgmSources();
  armed = false;
  musicBtn.hidden = false;
  bgmURL = objectURL ? url : null;
  bgmEl = new Audio();
  bgmEl.loop = true;
  bgmEl.preload = 'auto';
  bgmEl.onerror = () => noMusic();
  bgmEl.src = url;
  bgmEl.volume = 0;
  bgmLevel = 0;
  bgmKind = 'track'; bgmName = name;
  bgmEl.play().then(() => {
    bgmPlaying = true;
    armed = false; disarmGesture();
    bgmFade(BGM_VOL, 2.5); bgmUI();
  }).catch(err => {
    if (err && err.name === 'NotAllowedError') { if (isWechat) wechatAutoplay(); else mutedAutoplay(); }
    else noMusic();
  });
  bgmUI();
}
function trackTitle(url) {
  if (/bestforyou|最好的都给你/.test(url)) return '余佳运 · 最好的都给你';
  let n = url.split('/').pop() || '本地曲目';
  try { n = decodeURIComponent(n); } catch (e) {}
  return n.replace(/\.[^.]+$/, '');
}
function startBgm() {
  if (bgmStarted) return;
  bgmStarted = true;
  const param = new URLSearchParams(location.search).get('bgm');
  if (param) {
    playTrack(param, param.startsWith('data:') ? '内置曲目' : trackTitle(param), false);
    return;
  }
  (function probe(i) {
    if (i >= BGM_CANDIDATES.length) { noMusic(); return; }
    const url = BGM_CANDIDATES[i];
    fetch(url, { method: 'HEAD' })
      .then(r => { if (r.ok) playTrack(url, trackTitle(url), false); else probe(i + 1); })
      .catch(() => probe(i + 1));
  })(0);
}
export function bgmInfo() {
  return { kind: bgmKind, playing: bgmPlaying, name: bgmName, muted, loop: bgmEl ? bgmEl.loop : null, time: bgmEl ? bgmEl.currentTime : null, armed, volume: bgmEl ? bgmEl.volume : null, elMuted: bgmEl ? bgmEl.muted : null };
}
export function initMusicButton() {
  musicBtn.addEventListener('click', () => {
    const wasArmed = armed;
    ensureAudio();
    if (wasArmed || performance.now() - finishAt < 500) { bgmUI(); return; }
    if (bgmKind === 'track' && bgmEl) {
      if (bgmPlaying) { bgmEl.pause(); bgmPlaying = false; }
      else { bgmEl.play().catch(() => {}); bgmPlaying = true; bgmFade(BGM_VOL, 0.8); }
      bgmUI();
    } else musicFile.click();
  });
  musicBtn.addEventListener('dblclick', () => { ensureAudio(); musicFile.click(); });
  musicFile.addEventListener('change', () => {
    const f = musicFile.files && musicFile.files[0];
    musicFile.value = '';
    if (!f) return;
    ensureAudio();
    playTrack(URL.createObjectURL(f), trackTitle(f.name), true);
  });
  document.addEventListener('visibilitychange', () => {
    if (!bgmPlaying || bgmKind !== 'track' || !bgmEl) return;
    if (document.hidden) bgmEl.pause();
    else {
      // 微信内回页重播同样可能被策略拦截，走桥回调豁免通道
      const resume = () => { if (!bgmEl) return; bgmEl.play().catch(() => {}); if (bgmEl.muted) tryUnmute(); };
      if (isWechat) wechatBridge(resume); else resume();
    }
  });
  // 回焦再给一次无手势解除静音的机会
  addEventListener('focus', () => { if (bgmEl && bgmEl.muted && bgmPlaying) tryUnmute(); });
  bgmUI();
  startBgm();
}
