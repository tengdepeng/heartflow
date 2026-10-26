W2 浅底对比度 · route /body 语义色深色化 + 父卡淡态收编（第九批-B 残留）

浅底（[data-bg="light"]）残留收编，仅改 CLEAN 文件 BodyGreenhouse.vue：
- 健康分语义色：gh-dashboard-num 内联 4 档 hex → 组件内 CSS 变量 + [data-bg="light"] 深版覆写
  （绿#137a3a page:4.89 / 蓝#1e4078 10.2 / 琥珀#8a5209 5.75 / 红#b91c1c 6.47，均≥4.5；
  深底靠 var 回退原 hex 逐字节守恒）。
- 周期阶段色：cycle-phase-tag 内联 phaseColor → 组件内 5 档 --phase-color + [data-bg="light"] 深版
  （经期#a23a59 6.39 / 卵泡#1e4078 10.2 / 排卵#6b5415 6.52 / 黄体#4a3d8a 9.03 / 待记录#5a5f68 6.42）；
  不碰共享 CYCLE_PHASE_META（symptom.ts 仍用原值，零回归）。
- ov-note-mid：--warning 浅底偏亮 → --amber-text-muted(~6:1)；ov-note-warn：#c05050 → --note-danger(深红#a83232 5.39)。
- 父卡淡态：sleepPlantStyle/exercisePlantStyle/mealPlantStyle/cyclePlantStyle opacity 下限 0.5~0.7→0.75，
  保留「数据完整度」视觉提示且 plant-name/plant-stat 浅底≥6.8:1。

口径：静态 WCAG 用真实浅底令牌底（页#f5f3ee / 卡≈rgba(255,255,255,.65)叠≈#fbf8f4）按 v5 gamma 实测；
vue-tsc 对本文件 0 错误。深底零变化（全部改动用 [data-bg="light"] 后代选择器，默认主题回退原值）。
删除已无用 phaseColor computed 与 CYCLE_PHASE_META 引用（避免未用导入告警）。
