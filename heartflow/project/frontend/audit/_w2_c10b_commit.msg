W2 第十批-B：弱化文字令牌浅底 alpha 上调（令牌层一次性收编 2883 处违规）

起因：v5c 修正探针 alpha 合成口径（颜色自身 alpha × 祖先 opacity）后，暴露出
浅底「深墨 0.6 alpha 压浅卡」的真实对比度仅 3.47:1（< 4.5）——此前探针把颜色
按全强度比，误判为达标。浅底真实违规由 683 暴露为 4617。

根因：浅底弱化文字令牌 alpha 整体偏低（--text-secondary/--text-muted 0.6、
--text-faint 0.55、--text-dim/--text-low 0.7、--text-medium 0.75），而全站
2400+ 处消费这些令牌（--text-secondary 单项即 1199 处作 color 用；
background/border 用途合计仅 12 处）。

修法：令牌层统一上调浅底 alpha —— --text-secondary/--text-muted 0.85、
--text-dim 0.84、--text-low 0.82、--text-faint 0.80、--text-medium 0.88、
--text-bright 0.90、--text-high 0.95；并补齐 CSS 浅底段此前缺失的
--text-secondary（此前浅底下会回退 :root 的浅墨值）。
三处翻转同步：design-tokens.css [data-bg="light"] 段 + stores/style.ts LIGHT_FLIP。

取值依据：最不利浅底（侧栏 rgb(186,184,182)，lum≈0.481）上 alpha ≥ 0.80 时
合成后 lum ≤ 0.042 ⇒ ≥ 5.0:1，留足余量；并保持
high > bright > medium > secondary ≥ muted > dim > low > faint 的原有层次序。

效果（v5c 口径真机）：浅底违规 4617 → 1734（-62%），19 个路由全部下降
（home 132→13、discipline-workshop 147→6、rest 150→27、goals 230→83、
reading 182→28）；NavTreeNode.vue 的 855 处一次性清零。
深底零变化：:root 值不动 + LIGHT_FLIP 仅浅底生效。深底探针 1764/1766/1761
三跑差异经 diff 确认为过渡动画元素的测量噪声（同一份代码），非回归。

附：探针口径修正于 audit/probe_light_v5.mjs 与 probe_deep_v5.mjs ——
eff 改为按 (color.a × opTotal) 合成后再比，修正两处高估：
① opTotal < 1 时覆盖掉颜色自身 alpha；② opTotal ≥ 1 分支直接用 cp 而 ratio()
忽略 alpha。探针/报告按仓库惯例不入库（audit/ 仅 5 个脚本被追踪）。
