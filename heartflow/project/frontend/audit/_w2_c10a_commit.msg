W2 第十批-A：ClassicalVerticalPanel 浅底副文本对比度收编

cv-panel-sub / cv-block-label / cv-hint 硬编码浅 slate（#8a97ad / #7a879c）
在深底高对比，但浅底落浅卡（页面底 #f5f3ee, lum≈0.90）不足 4.5:1
（实测 2.66 / 2.66 / 3.28），探针判失败。

修复：改用组件级令牌 var(--cv-*, 原hex) + 浅底后代选择器翻深
[data-bg="light"] .cv-* { --cv-*: #5a6678 }（lum≈0.13，浅底实测 ≈5.3:1）。
深底逐字节不变（fallback 即原 hex），不触碰全局令牌与共享模块。

v5 探针真机验收：/reading 路由 cv-* 三项 wcagFail 由 4 例降为 0，
整体浅底违规 683 → 679；深底未改动。
