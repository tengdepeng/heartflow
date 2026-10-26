W2 浅底对比度 · 第九批-B：HydrationPanel / BodyGreenhouse 文本令牌收编

浅底（[data-bg="light"]）WCAG 2.1 对比度收编，仅改 CLEAN 文件（route /body）：
- HydrationPanel.vue：.hp-hint accent-blue 紫(3.22)→主题感知 --accent-text 深靛(~14:1)；
  .hp-auto-tag/.hp-days-sub/.hp-goal-unit/.hp-ring-sub opacity 0.45/0.55→0.75（2.78~3.74→~6.8:1）。
- BodyGreenhouse.vue：.log-time opacity 0.4→0.75(2.45→~6.8:1)；
  .bar-threshold-label 硬编码琥珀0.4(1.54)→--amber-text-muted(~6:1)；
  .bel-btn/.ov-note-good 浅绿 --success(1.61/1.73)→--amber-text(~13:1)；
  .gh-dashboard-label rgba(accent,0.5)(~2.5)→--amber-text-muted；.gh-dashboard-num small opacity 0.6→0.75。

口径：v5 探针（祖先 opacity 累乘 + alpha 合成 + JS deriveVars 翻转令牌，数据播种渲染条件段）实测裁定；
深底零变化（DARK 探针核对，11 处选择器均未新增/恶化失败）。
残留（需 JS/全局令牌或设计决策，留待后续）：.cycle-phase-tag(phaseColor 内联)、
.gh-dashboard-num 分数(内联 hex)、.plant-name/.plant-stat(父卡 fade opacity)、
.ov-note-warn(#c05050 硬编码)、.ov-note-mid(--warning 浅底)。
