# AGENTS.md — 圣诞树项目协作约束

粒子圣诞树互动场景（Three.js 0.160.0，经 importmap 从 unpkg CDN 引入，无构建步骤）。
部署：GitHub Pages https://crayonf.github.io/ ，**改动需用户 push 后才在线上生效**。
本地预览：项目根目录 `python3 -m http.server 8977`，自动化验证 URL 追加 `?debug=1` 暴露 `window.__xmas` 调试钩子。

## 文件地图

- `index.html` — DOM 结构（HUD / 挂件坞 / 信封层 / 垃圾桶）+ importmap + 入口引用
- `css/style.css` — 全部样式（含信封动画关键帧、坞收起、音乐按钮频谱）
- `js/` — 20 个 ES 模块，**依赖拓扑序**（后者可 import 前者，反向禁止）：
  `config → state → picking → audio → utils → core → particles → burst → starsea → aurora → world → ribbon → envelope → squishy → stars → interaction → ornaments → fx → intro → main`
- `js/main.js` — 纯编排器：init* 调用 + animate 循环 + resize + 调试钩子
- `js/config.js` — **所有可调参数集中于此**（相机/泛光/亮度公式/粒子数/BGM 等），调参只改这里
- `tests/` — 验收套件（见下）；`bestforyou.mp3` — 用户 BGM（版权录音，候选文件名之一）

| 模块 | 职责 | 模块 | 职责 |
|---|---|---|---|
| config | 可调参数 + 亮度公式 | starsea | 地面星海 |
| state | glow/finale 状态机 | aurora | 极光天幕 |
| picking | 共享 raycaster/NDC | world | 树/彩灯/顶星/地面/雪/背景星 + reshapeScatter |
| audio | 铃音 SFX + BGM 子系统 | ribbon | 螺旋彩带 + ribbonPoint |
| utils | 材质/几何缓存 + registerGlow | envelope | 终章信封类序列 |
| core | scene/camera/renderer/controls | stars | 8 颗可点星 + 终章庆祝 |
| particles | 粒子材质/贴图/pointScale | interaction | 指针分发 + 悬停 |
| burst | 爆裂粒子环形池 | ornaments | 挂件拖拽/持久化/坞收起 |
| fx | EffectComposer + UnrealBloom | intro | 开场电影序列 + 航拍样条 |
| squishy | 脆皮捏捏彩蛋（?nbnbnb）编排器：全屏 iframe 跑 vendor/crispy-squishy-pro 原代码（自动选白桃/隐按钮），读「全碎达成」交棒信封 | | |

## 硬约束（违反即回归缺陷）

1. **animate 顺序**：updateState → updateWorld → updateRibbon → updateIntro → updateOrnaments → updateHover → updateStars → updateSquishy → updateBursts → updateFX → controls.update → renderFX。updateIntro 必须在 world/ribbon 之后（它每帧接管 uBoost/uGlow），且收 `Math.min(raw, 0.12)` 而非 clamp 后的 dt。renderFX 包 `if (!squishyActive())`（捏捏覆盖期 iframe 自绘，跳过本场景渲染省 CPU）。
2. **controls.update 必须包 `if (!state.introLock)`**：OrbitControls.update 不受 enabled=false 抑制，每帧 clamp + lookAt(target) 会覆写开场样条机位/注视点/bank。交还帧先 `camAt(1)` 精确落位再 enabled + update。
3. **不改 FOV**：pointScale（POINT_COMP=1.16）与散相 uScatterScale=max(0.5,S)、S=0.95*min(1,aspect) 联动；改 fov/aspect 须同步核查 reshapeScatter 的 S/kx。
4. **亮度公式只在 config.boost\*(g,f)**：world 每帧与 intro 落定 lerp 目标共用，两处必须同式。sea 不在 formMats，intro 单独驱动其 uOn/uBoost。
5. **信封时序**：on → open(1.5s) → rise(2.15s) → full(3.05s) → leave(0.75s)。预热用**独立 setTimeout(250)**（initIntro 同步 replayIntro→hideEnvelope→clearTimers 会吞掉受管定时器）；预热必须屏上且 opacity≥.01（屏外/≈0 被合成器裁剪）；`body.intro-playing #env-layer:not(.prewarm)` 豁免；showEnvelope 重置全部阶段类，hideEnvelope 清理列表含 prewarm。信纸初始 `translateY(0) scale(.94)`（底边≤98% 收在信封内，未开封不露底；勿改回正 translateY 使底边超 100%）。
6. **悬停停浮规则必须 `:not(.leave)`**：否则点击收下祝福时 envOut 整段冻结。信封合成禁祖先 filter/group opacity（逐帧重光栅）。
7. **CSS 覆盖顺序**：坞的 transform/padding/radius 过渡规则必须写在开场 opacity 规则之后（同特异性后覆盖）。坞收起=纯观赏模式：右下角圆形开关、隐藏挂件数、body.hud-off 同步隐去 HUD 两角（visibility 延迟 .7s）。
8. **开场**：introLock 屏蔽拾取/悬停；replayIntro 先 cancelDrag + hideEnvelope(false)；TL.done(11.0) 必须 > TL.cam(10.8)；CAM_KEYS 9 帧双样条落位 = VIEW_DIST/VIEW_Y（config）；竖屏 camAt 近景拉远、落位衰减到 1。
9. **粒子默认态**：uForm/uReveal 默认 1（非开场行为不变）；彩带未点亮 uGlow 保底 0.5 不消失；新增发光物体须 registerGlow 登记。
10. **BGM 走原生 media element 直出，不接 WebAudio 图**（移动端 MediaElementSource 易卡顿/首触不出声）。源优先级 `?bgm=` > 同目录候选（config.BGM_CANDIDATES）> 双击选曲器。淡入/静音用 volume tween（setInterval 驱动，不依赖 rAF）。策略拦截 → armed → 首触**同步 play()** 不等 AudioContext。**iOS 微信（MicroMessenger UA）连静音起播也拒：走 WeixinJSBridge.invoke('getNetworkType') 回调内 play() 的豁免通道（桥未就绪等 WeixinJSBridgeReady，2.5s 未就绪回退常规链）；微信内 visibilitychange 回页重播同样走桥**。目录无音频 → noMusic() 移除按钮，**不放任何替代/原创音乐**。
11. **用户偏好**：无常驻面板/toast/字幕/跳过按钮；信纸 `?msg=` 自定义参数已被拒绝，勿重加。`?sssyyy` 固定专属祝词「圣诞快乐宋妍公主」允许（envelope.applyLetterTitle 重建 span + long-title 类收缩字号/顺延逐字延迟），非通用 msg 参数。
12. **GLSL 保留字**（如 `active`）不可作变量名，否则着色器静默编译失败。
13. **移动端**：DPR 保 2（DPR_CAP）、bloom 半屏分辨率、Q=0.5 降粒子量。
14. **依赖解环**：ornaments ↔ interaction 的双向需求经 `bindDrag()` 反向注入，不得互相 import。
15. **缓存击穿**：本地资源引用带 `?v=` 版本号，改动后全量递增（当前 20261224g），否则预览 webview 用旧缓存。vendor/ 参考源不带 ?v=（整目录随 commit 更新）。
16. **脆皮捏捏＝完整移植不发挥**：仅 `location.search.includes('nbnbnb')` 时点满星星后 startSquishy，否则原路 scheduleEnvelope(1.7)。squishy.js 只做编排：全屏 `#sq-stage` iframe 加载 `vendor/crispy-squishy/index.html`（参考原代码：软体物理/蜡壳裂碎脱/剥壳/碎片落盘/二次碾碎/录音 ASMR/陶瓷盘/棚拍背景），onload 注入 HIDE_CSS 隐按钮设置栏（保留 crackHud 进度与小手提示）并 click `.card[data-toy="peach"]` 自动选白桃；轮询 iframe `#crackLabel`＝「全碎达成」→ burst 余韵 SQ_EXIT_DELAY → exit 淡出 0.5s → teardown 移除覆盖层 + scheduleEnvelope(0.6)。**计时用墙钟 performance.now**（参考 sim 抢占 CPU 使父页 rAF 低帧，dt 累积失真）。press/pick/hover/crush 为空操作（输入归 iframe）；重置/重播经 cancelSquishy 移除覆盖层。加载期 `#sq-frame` opacity 0 + `#sq-stage` 同色 radial-gradient 遮住参考首页列表闪帧，onReady 选定白桃后加 `.ready` 才显影。**首次提速**：开场结束后 main 调 preloadSquishy（仅 ?nbnbnb）：注入 three@0.170 modulepreload 暖 CDN + 建 `display:none` 隐藏预热 iframe（`#sq-stage.warm`，提前加载/编译/PMREM/首缩略图并选白桃；display:none 抑制 rAF 不抢 CPU、playing=true 停缩略图风暴），触发即显影（实测 trigger→idle 9.4s→0.7s）；squishyActive 仅计已显影期（warm/loading 期主场景照常渲染/拾取）；cancelSquishy 仅拆已显影覆盖层，隐藏预热保留供下次秒开。不得手写简化物理替代参考源。

## 验收（每次改动后必跑）

```bash
# 静态：语法 + import/export 符号解析 + 跨模块残留扫描
for f in js/*.js; do node --check --input-type=module < "$f"; done
python3 tests/impcheck.py

# 运行时：先起服务，再跑无头回归（Playwright 需 Node 18+，本机 nvm 有 v22.22.3）
python3 -m http.server 8977 &        # 项目根目录
cd tests && npm install              # 首次；chromium 二进制已在 Playwright 缓存
node verify.mjs                      # 35 断言：开场/信封/信纸收底/悬停冻结/坞收起/sssyyy 祝词/移动端 + 帧探针
node squishyverify.mjs               # 23 断言：门控/预加载/隐藏预热/iframe vendor/触发即显影/自动选白桃/隐按钮/留进度/真实捏压/全碎交棒/重置重播/移动满屏
node bgmverify.mjs                   # 35 断言：打开即播/策略兜底/微信桥豁免/无文件降级/移动端
```

- 截图落在 `tests/shots/`（gitignore）；软件渲染 SwiftShader 整体低帧率属基线，尖峰断言用离群检测（max<900 || max<p95*2.5），偶发 stall 误报先复跑甄别。
- 断言等待一律 waitForFunction 轮询状态类/uniform，不用固定 sleep 标定相位。
- 改动前先 grep 磁盘确认真实基线（工作区可能被用户回滚/外部覆写）；改完 grep + curl 双核对。
- 小步 git 提交，每步一条说明；**不要主动 commit/push，除非用户明确要求**。