W2 第十批-C（G0 补）：CivilizationPanel .cv-note / .cv-btn--danger 浅底收编

承接 11167884，工程师在 G0 工作中额外发现同文件另两类未纳入工作单的对比度问题，
经复核属实，一并收编：

- .cv-note：同 .cv-xg-coord 的写死 alpha 弱化文字（rgba(var(--text-primary-rgb), 0.4)）
  ⇒ 改为 var(--cv-note-a, 0.4)，浅底覆写 0.8（≈8.7:1）。
- .cv-btn--danger：#e06c8a 是深底用玫瑰色，浅底落浅卡仅 ≈2.84:1
  ⇒ 改为 var(--cv-btn-danger-fg, #e06c8a)，浅底覆写 #a23a59
  （与第九批-B 经期阶段色同值，浅底实测 ≈5.8:1，保留语义不换色相）。

两处 fallback 均为原值 ⇒ 深底逐字节不变；覆写用后代选择器
[data-bg="light"] .cls。已用 @vue/compiler-sfc 真实编译验证：
三条覆写规则编译后均为 [data-bg="light"] .cls[data-v-xxx] 形式，可真实命中。

未改全局令牌、未改 :root、未改模板/脚本。
