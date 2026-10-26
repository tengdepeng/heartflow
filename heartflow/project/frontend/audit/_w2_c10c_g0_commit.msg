W2 第十批-C（G0）：CivilizationPanel .cv-xg-coord 浅底坐标文本收编（312 处）

.cv-xg-coord 原写死 `rgba(var(--text-primary-rgb), 0.35)`：
浅底合成后 rgb(173,171,168) 对底 rgb(250,249,247) 仅 2.17:1（门槛 4.5），
本类单类即 312 处违规（seasonal 路由）。

修法（沿用第十批-A/B 模式，深底逐字节不变）：
- 基线规则 color 改为 `rgba(var(--text-primary-rgb), var(--cv-xg-coord-a, 0.35))`
  —— fallback 即原 alpha 0.35，深底合成结果逐字节相同；
- 新增浅底后代选择器覆写 `[data-bg="light"] .cv-xg-coord { --cv-xg-coord-a: 0.8; }`
  —— 浅底合成 rgb(75,71,67)，对比度 ≈8.75:1，达 WCAG AA。
  必须用后代选择器：data-bg 挂在 documentElement 上，裸选择器
  `.cv-xg-coord[data-bg="light"]` 会被 scoped 编译成永不匹配的形式。

验证：独立 WCAG 公式复算（alpha 0.35→2.18 / 0.75→7.28 / 0.80→8.75，与探针
实测 2.17 吻合）；@vue/compiler-sfc 真实编译确认覆写规则编译后仍带
[data-v-xxx] 且保留祖先 [data-bg="light"]，可真实命中；--cv-xg-coord-a 全仓
仅本文件 2 处引用、无其他定义点，无级联冲突；非浅底时 style.ts 会
removeAttribute('data-bg') ⇒ 覆写不命中 ⇒ 回退原值。

未改全局令牌、未改 :root、未改模板/脚本、未 git add 其它文件。
