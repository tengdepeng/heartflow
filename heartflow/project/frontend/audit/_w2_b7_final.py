# -*- coding: utf-8 -*-
"""W2 第七批收尾：26 处对比度修复（8 文件）。
两遍式：先校验每个 old string 全库唯一命中，再原子落盘。
行尾策略：newline='' 原样保留（8 文件均已验为 LF）。"""
import io
import sys

EDITS = [
    # ============ 1. HealthRemindersPanel.vue（6 处） ============
    ("src/components/HealthRemindersPanel.vue", [
        (
            ".hmr-title { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-base); color: #1a1a2e; }",
            "/* W2 第七批：.hmr 面板底为近透明渐变（8%/5%）⇒ 标题实际落在页面底上（深态实测\n"
            "   bg ≈ rgb(13,13,17)）。原 #1a1a2e 深字深态仅 1.16:1（探针因⏰ emoji 整元素跳过\n"
            "   而未报——探针盲区，已手算复核）。改主题翻转令牌：深态 #e8e0d8 实测 14.5 /\n"
            "   浅态 #1f1b16 实测 15.1。 */\n"
            ".hmr-title { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-base); color: var(--text-primary); }",
            "hmr-title",
        ),
        (
            ".hmr-sub { margin: 0; font-size: var(--hf-f-xs); color: #36485c; }",
            "/* W2 第七批：副标题同在页面底上。原 #7a8a9a 浅态 2.92 不达标，#36485c 深态 2.11\n"
            "   不达标——半程修复两头落空。改 --text-medium（深态 rgba(232,224,216,0.53) 实测 4.66 /\n"
            "   浅态 rgba(31,27,22,0.75) 实测 7.11；--text-secondary 浅态 alpha 0.6 实算仅 4.44 故不取）。 */\n"
            ".hmr-sub { margin: 0; font-size: var(--hf-f-xs); color: var(--text-medium); }",
            "hmr-sub",
        ),
        (
            ".hmr-reset {\n"
            "  padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); border: 1px solid rgba(240, 192, 64, 0.4);\n"
            "  border-radius: var(--hf-r-pill); background: transparent; color: #523b06; cursor: pointer;\n"
            "}",
            "/* W2 第七批：重置按钮同在页面底上（不在恒浅卡内）。原 #b08a2a 浅态 2.92 不达标；\n"
            "   加深版 #523b06 深态 1.80 不达标（探针因🔄 emoji 跳过未报）。改 --text-primary\n"
            "   双主题翻转（深态 14.5 / 浅态 15.1），暖金意图由边框 rgba(240,192,64,0.4) 保留。 */\n"
            ".hmr-reset {\n"
            "  padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); border: 1px solid rgba(240, 192, 64, 0.4);\n"
            "  border-radius: var(--hf-r-pill); background: transparent; color: var(--text-primary); cursor: pointer;\n"
            "}",
            "hmr-reset",
        ),
        (
            ".hmr-empty { padding: var(--hf-s-xl); text-align: center; color: #3a4434; font-size: var(--hf-f-sm); }",
            "/* W2 第七批：空态文案同在页面底上（外层 div 有子元素被探针跳过；内层 <p> 无 emoji，\n"
            "   若渲染即为实测叶节点——v-if 空态当前数据态未渲染故未报，已手算复核）。\n"
            "   原 #8a9a7a 浅态不达标、加深版 #3a4434 深态 1.85 不达标。改 --text-medium（4.66/7.11）。 */\n"
            ".hmr-empty { padding: var(--hf-s-xl); text-align: center; color: var(--text-medium); font-size: var(--hf-f-sm); }",
            "hmr-empty",
        ),
        (
            "/* W2 第七批：off 态 0.55 会同时稀释卡底与标题（实测标题 1.93），提至 0.85。 */\n"
            ".hmr-item.off { opacity: 0.85; }",
            "/* W2 第七批：off 态 opacity 稀释与「恒浅卡 + 深墨字」范式根本冲突——卡底\n"
            "   rgba(255,255,255,0.7) 叠深页得 rgb(182)，元素 opacity α 把整卡拖向深页：0.85 时\n"
            "   实测卡底 166，item-type 3.25 / toggle 3.02 仍败（α=0.97 时 toggle 也仅 4.38，\n"
            "   任何保留 opacity 的方案都不行）。⇒ 删除 opacity，改 filter: saturate(0.55)：\n"
            "   去饱和保 luminance（对比度数学不变），实测 item-type 5.27 / toggle 5.03 /\n"
            "   item-title 4.88 全过；停用态仍有褪色视觉区分。 */\n"
            ".hmr-item.off { filter: saturate(0.55); }",
            "hmr-item-off",
        ),
        (
            ".hmr-fire {\n"
            "  display: inline-flex;",
            "/* W2 第七批：触发按钮同在恒浅卡内。原 #3d7ea6 中蓝深态 2.16 / 浅态 4.29 双态不达标\n"
            "   （探针因🔔 emoji 整元素跳过未报——探针盲区，已手算复核）。改深蓝 #1a4762：\n"
            "   深态卡底 182 实测 4.84 / 浅态 252 实测 9.60；蓝相意图由边框 rgba(107,159,196,0.4) 保留。 */\n"
            ".hmr-fire {\n"
            "  display: inline-flex;",
            "hmr-fire-comment",
        ),
        (
            "  border-radius: var(--hf-r-pill); background: transparent; color: #3d7ea6; cursor: pointer;",
            "  border-radius: var(--hf-r-pill); background: transparent; color: #1a4762; cursor: pointer;",
            "hmr-fire-color",
        ),
    ]),
    # ============ 2. OutputAdvancedPanel.vue（1 处） ============
    ("src/components/OutputAdvancedPanel.vue", [
        (
            ".oa-btn:disabled {\n"
            "  opacity: 0.8;\n"
            "  cursor: not-allowed;\n"
            "}",
            "/* W2 第七批：disabled 的 opacity 稀释按钮文字（浅底实测 4.39 < 4.5：深墨字被拖向浅底）。\n"
            "   0.8→0.85 后实测 4.88（其余 disabled 亦由 4.64 提到 ~4.9）；停用语义由 cursor + 边框保留。 */\n"
            ".oa-btn:disabled {\n"
            "  opacity: 0.85;\n"
            "  cursor: not-allowed;\n"
            "}",
            "oa-btn-disabled",
        ),
    ]),
    # ============ 3. Bag.vue（1 处规则改写 + 浅底覆写） ============
    ("src/views/Bag.vue", [
        (
            ".bcm-proficiency {\n"
            "  /* W2 第七批：opacity 0.8 把 --accent-text 稀释（浅底实测 2.09），去除后\n"
            "     双态 ≥5.8 / ≥10.6；弱化层级由 fw-medium 与字号承担（同 bcc-tag-proficiency 先例）。 */\n"
            "  color: var(--bcm-color, var(--accent-text));\n"
            "  font-weight: var(--hf-fw-medium);\n"
            "}",
            "/* W2 第七批：opacity 0.8 把 --accent-text 稀释（浅底实测 2.09），已去除；弱化层级由\n"
            "   fw-medium 与字号承担（同 bcc-tag-proficiency 先例）。\n"
            "   ⚠ 原批注「双态 ≥5.8 / ≥10.6」失实：--bcm-color 是行内类别数据色（7 色），覆盖\n"
            "   fallback 后浅底实测仅 1.56~2.60（深态各类别色够亮故过）。\n"
            "   ⇒ 浅底覆写：无 color-mix 支持时统一深墨；有支持时按 45% 混比压深（最浅两类\n"
            "   #e8c060 混后实测 4.89、#a0c0d0 5.23，其余 5.8+；均按实测底 rgb(245,243,238) 计算）。\n"
            "   值守恒：仅新增浅底覆写，深底态逐字节不变。 */\n"
            ".bcm-proficiency {\n"
            "  color: var(--bcm-color, var(--accent-text));\n"
            "  font-weight: var(--hf-fw-medium);\n"
            "}\n"
            "[data-bg=\"light\"] .bcm-proficiency { color: var(--text-primary); }\n"
            "@supports (color: color-mix(in srgb, red 50%, blue)) {\n"
            "  [data-bg=\"light\"] .bcm-proficiency { color: color-mix(in srgb, var(--bcm-color, var(--accent-text)) 45%, #241f16); }\n"
            "}",
            "bcm-proficiency",
        ),
    ]),
    # ============ 4. LightGardenPanel.vue（10 处） ============
    ("src/components/LightGardenPanel.vue", [
        (
            ".panel-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); margin: 0 0 var(--hf-s-xs); }",
            "/* W2 第七批：.garden-panel 是 var(--glass-bg) 恒深玻璃（浅底不翻转，实测 rgb(65,60,53)）。\n"
            "   标题原无 color ⇒ 浅态继承 --text-primary #1f1b16 深字，实测 1.57。按 b6 恒深玻璃\n"
            "   范式改白 alpha 0.92（浅态实测 9.2；深态由 ~13 变为 13.7，仍过）。 */\n"
            ".panel-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); margin: 0 0 var(--hf-s-xs); color: rgba(var(--hf-white-rgb), 0.92); }",
            "panel-title",
        ),
        (
            ".gs-label {\n"
            "  display: block;\n"
            "  font-size: var(--hf-f-micro);\n"
            "  color: #9ca3af;\n"
            "  margin-top: var(--hf-s-xxs);\n"
            "}",
            "/* W2 第七批：.gs-item 是 rgba(255,255,255,0.6) 恒浅 chip（深态实测 166 / 浅态 179）。\n"
            "   原 #9ca3af 双态 1.02 / 1.19。改深墨 #1f2937（深态实测 5.86 / 浅态 6.80）。 */\n"
            ".gs-label {\n"
            "  display: block;\n"
            "  font-size: var(--hf-f-micro);\n"
            "  color: #1f2937;\n"
            "  margin-top: var(--hf-s-xxs);\n"
            "}",
            "gs-label",
        ),
        (
            ".ring-text {\n"
            "  position: absolute;\n"
            "  inset: 0;\n"
            "  display: flex;\n"
            "  align-items: center;\n"
            "  justify-content: center;\n"
            "  font-size: var(--hf-f-micro);\n"
            "  color: #6366f1;\n"
            "  font-weight: var(--hf-fw-medium);\n"
            "}",
            "/* W2 第七批：进度环文字在恒深玻璃上（深态实测 rgb(32,27,22) / 浅态 rgb(65,60,53)）。\n"
            "   原 #6366f1 双态 3.81 / 2.45。改浅靛 #a5b4fc（深态实测 8.58 / 浅态 5.47），\n"
            "   与环形 stroke #6366f1 同色系仅提明度（无对应令牌，硬编码同恒深玻璃先例）。 */\n"
            ".ring-text {\n"
            "  position: absolute;\n"
            "  inset: 0;\n"
            "  display: flex;\n"
            "  align-items: center;\n"
            "  justify-content: center;\n"
            "  font-size: var(--hf-f-micro);\n"
            "  color: #a5b4fc;\n"
            "  font-weight: var(--hf-fw-medium);\n"
            "}",
            "ring-text",
        ),
        (
            ".canopy-badge {\n"
            "  display: flex;\n"
            "  flex-direction: column;\n"
            "  align-items: center;\n"
            "  justify-content: center;\n"
            "  font-size: var(--hf-f-micro);\n"
            "  color: #10b981;\n"
            "  gap: var(--hf-s-xxs);\n"
            "}",
            "/* W2 第七批：徽标在恒深玻璃上。原 #10b981 浅态实测 4.27（探针因子元素跳过未报，\n"
            "   已手算复核）。--success #34d399 双主题同值不翻转（浅态 5.69 / 深态 8.93），\n"
            "   与已完成态绿同源。 */\n"
            ".canopy-badge {\n"
            "  display: flex;\n"
            "  flex-direction: column;\n"
            "  align-items: center;\n"
            "  justify-content: center;\n"
            "  font-size: var(--hf-f-micro);\n"
            "  color: var(--success);\n"
            "  gap: var(--hf-s-xxs);\n"
            "}",
            "canopy-badge",
        ),
        (
            ".stage-label { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: #1f2937; }",
            "/* W2 第七批：stage-info 条带底 = rgba(99,102,241,0.06) 叠恒深玻璃 ⇒ 恒深条带\n"
            "   （深态实测 rgb(36,32,35) / 浅态 rgb(67,62,64)），条带内文字须恒浅。\n"
            "   原 #1f2937 深墨双态 1.10 / 1.41（设计缺陷：给恒深条带配了深字）。\n"
            "   本组 label/hint/arrow/next/canopy-mark 统一改白 alpha（或亮绿），逐条实测见各批注。 */\n"
            ".stage-label { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-white-rgb), 0.92); }",
            "stage-label",
        ),
        (
            ".stage-hint { font-size: var(--hf-f-xs); color: #6b7280; margin-top: var(--hf-s-xxs); }",
            ".stage-hint { font-size: var(--hf-f-xs); color: rgba(var(--hf-white-rgb), 0.72); margin-top: var(--hf-s-xxs); } /* 白 0.72：深态 9.0 / 浅态 6.4 */",
            "stage-hint",
        ),
        (
            ".stage-arrow { color: #9ca3af; font-size: var(--hf-f-base); }",
            ".stage-arrow { color: rgba(var(--hf-white-rgb), 0.6); font-size: var(--hf-f-base); } /* → 为字形（need 3）：白 0.6 深态 6.4 / 浅态 4.6 */",
            "stage-arrow",
        ),
        (
            ".stage-next { font-size: var(--hf-f-xs); color: #6b7280; }",
            ".stage-next { font-size: var(--hf-f-xs); color: rgba(var(--hf-white-rgb), 0.72); } /* 含 emoji 探针跳过（手算复核）：白 0.72 深态 9.0 / 浅态 6.4 */",
            "stage-next",
        ),
        (
            ".stage-canopy-mark {\n"
            "  font-size: var(--hf-f-xs);\n"
            "  color: #047857;\n"
            "  background: rgba(16, 185, 129, 0.15);\n"
            "  padding: var(--hf-s-xxs) var(--hf-s-sm);\n"
            "  border-radius: var(--hf-r-md);\n"
            "}",
            "/* 同在恒深条带（v-else 全成熟态才渲染，探针当前数据态未报，已手算复核）。\n"
            "   原 #047857 深绿双态 2.31 / 1.56。--success #34d399 在 15% 绿底上浅态仅 4.44 不够亮，\n"
            "   改亮绿 #4ade80（浅态 4.90 / 深态 7.28，按混色底 rgb(59,81,74)/rgb(33,55,49) 实算）。 */\n"
            ".stage-canopy-mark {\n"
            "  font-size: var(--hf-f-xs);\n"
            "  color: #4ade80;\n"
            "  background: rgba(16, 185, 129, 0.15);\n"
            "  padding: var(--hf-s-xxs) var(--hf-s-sm);\n"
            "  border-radius: var(--hf-r-md);\n"
            "}",
            "stage-canopy-mark",
        ),
        (
            ".ladder-step.future {\n"
            "  opacity: 0.7;\n"
            "}\n"
            ".ladder-icon { font-size: var(--hf-icon-sm); }\n"
            "/* .garden-panel 是 var(--glass-bg) 恒深玻璃（浅底不翻转）：#6b7280 双态实测\n"
            "   3.13 / 2.06，叠 future 的 0.35 后 1.49 / 1.30。按 b6 恒深玻璃范式改白 alpha\n"
            "   （深底 8.60 / 浅底 5.63）；future 透明度 0.35→0.70 后标签仍有 4.98。 */\n"
            ".ladder-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-white-rgb), 0.72); margin-top: var(--hf-s-xxs); }",
            "/* W2 第七批：future 态原 opacity 0.7 稀释标签（浅态实测 3.28：白字被拖向浅页），\n"
            "   与 hmr off 态同根因——opacity 稀释与「恒深玻璃 + 白字」范式冲突。\n"
            "   ⇒ 删除 opacity，视觉降级改由「标签白 0.72→0.60 + 图标 opacity 0.6」承担\n"
            "   （future 标签白 0.60 实测：深态 6.91 / 浅态 5.11）。\n"
            "   ⚠ 原批注「future 0.70 后标签仍有 4.98」失实（浅态实测 3.28）。 */\n"
            ".ladder-step.future .ladder-label { color: rgba(var(--hf-white-rgb), 0.6); }\n"
            ".ladder-step.future .ladder-icon { opacity: 0.6; }\n"
            ".ladder-icon { font-size: var(--hf-icon-sm); }\n"
            "/* .garden-panel 是 var(--glass-bg) 恒深玻璃（浅底不翻转）：#6b7280 双态实测\n"
            "   3.13 / 2.06，叠 future 的 0.35 后 1.49 / 1.30。按 b6 恒深玻璃范式改白 alpha\n"
            "   （深底 8.60 / 浅底 5.63）。 */\n"
            ".ladder-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-white-rgb), 0.72); margin-top: var(--hf-s-xxs); }",
            "ladder-future",
        ),
    ]),
    # ============ 5. CareerArchivePanel.vue（2 处） ============
    ("src/components/CareerArchivePanel.vue", [
        (
            ".cap-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.45); }",
            "/* W2 第七批：原 rgba(var(--accent-rgb),0.45) 探针报 4.4 但为高估——探针丢弃字色\n"
            "   alpha，真实深态仅 1.88（0.45 稀释把强调色拖向卡底）。改 --accent-text（运行时按\n"
            "   主题重算：深态提亮版 rgb(157,145,244) 实测 6.55 / 浅态加深版 rgb(32,20,123) 实测 14.0）。 */\n"
            ".cap-sub { font-size: var(--hf-f-xs); color: var(--accent-text); }",
            "cap-sub",
        ),
        (
            ".cap-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #e0b88a; white-space: nowrap; }",
            ".cap-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #e0b88a; white-space: nowrap; }\n"
            "/* W2 第七批：tag 底 = accent 12% 叠卡（浅态实测 rgb(225,223,234)），#e0b88a 浅态 1.40。\n"
            "   深态卡底暗（实测 8.3）不动；浅态覆写为 --text-primary（实测 13.0）。 */\n"
            "[data-bg=\"light\"] .cap-tag { color: var(--text-primary); }",
            "cap-tag",
        ),
    ]),
    # ============ 6. SoundscapePanel.vue（2 处） ============
    ("src/components/SoundscapePanel.vue", [
        (
            ".scp-item.active .scp-item-name {\n"
            "  color: var(--warning);\n"
            "}",
            "/* W2 第七批：active 项名原用 --warning（#f0c040 不随浅底翻转），浅态实测 1.59。\n"
            "   改暖金 ink 通道 rgb(var(--hf-ink-warm-240-192-64-rgb))：深态 = #f0c040 逐字节值守恒，\n"
            "   浅态翻为保色相深版 rgb(132,105,31)（实测 4.88）。 */\n"
            ".scp-item.active .scp-item-name {\n"
            "  color: rgb(var(--hf-ink-warm-240-192-64-rgb));\n"
            "}",
            "scp-item-name",
        ),
        (
            ".scp-volume-value {\n"
            "  font-size: var(--hf-f-sm);\n"
            "  font-weight: var(--hf-fw-semibold);\n"
            "  color: var(--warning);\n"
            "}",
            "/* W2 第七批：同 scp-item-name——--warning 不随浅底翻转（浅态实测 1.59）。\n"
            "   改暖金 ink 通道：深态逐字节值守恒，浅态 rgb(132,105,31) 实测 4.95。 */\n"
            ".scp-volume-value {\n"
            "  font-size: var(--hf-f-sm);\n"
            "  font-weight: var(--hf-fw-semibold);\n"
            "  color: rgb(var(--hf-ink-warm-240-192-64-rgb));\n"
            "}",
            "scp-volume-value",
        ),
    ]),
    # ============ 7. WorkLog.vue（2 处） ============
    ("src/views/WorkLog.vue", [
        (
            ".wl-stat-value { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-medium); color: var(--accent); line-height: 1.2; }",
            "/* W2 第七批：原 var(--accent) 深态实测 4.42（差 0.08 惜败）。改 --accent-text\n"
            "   （运行时提亮版 rgb(157,145,244) 实测 6.55；浅态为加深版 rgb(32,20,123) 不受影响）。 */\n"
            ".wl-stat-value { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-medium); color: var(--accent-text); line-height: 1.2; }",
            "wl-stat-value",
        ),
        (
            ".wl-stat-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.5); margin-top: var(--hf-s-xs); }",
            "/* W2 第七批：原 rgba(var(--accent-rgb),0.5) 探针报 4.4 同为高估（alpha 被丢弃），\n"
            "   真实深态仅 ~1.98。改 --text-medium（深态卡底实测 4.66 / 浅态卡上 7.39；\n"
            "   --text-secondary 浅态 alpha 0.6 实算仅 4.44 故不取，同 hmr-sub 批注）。 */\n"
            ".wl-stat-label { font-size: var(--hf-f-xs); color: var(--text-medium); margin-top: var(--hf-s-xs); }",
            "wl-stat-label",
        ),
    ]),
    # ============ 8. PluginMarket.vue（3 处） ============
    ("src/views/PluginMarket.vue", [
        (
            ".pm-btn-guard:disabled {\n"
            "  opacity: 0.55;\n"
            "  cursor: not-allowed;\n"
            "}",
            "/* W2 第七批：disabled 的 opacity 0.55 把按钮文字稀释过半（深态实测 2.92 / 浅态 3.47）。\n"
            "   0.55→0.85 后深态 5.29 / 浅态 8.2（探针模型实算）；停用语义由 cursor + 边框保留。 */\n"
            ".pm-btn-guard:disabled {\n"
            "  opacity: 0.85;\n"
            "  cursor: not-allowed;\n"
            "}",
            "pm-btn-guard",
        ),
        (
            ".pm-doc-row.pm-doc-head {\n"
            "  font-size: var(--hf-f-xs);\n"
            "  font-weight: var(--hf-fw-semibold);\n"
            "  color: rgba(200, 180, 150, 0.55);\n"
            "  text-transform: uppercase;\n"
            "  letter-spacing: 0.05em;\n"
            "  background: rgba(237, 224, 212, 0.04);\n"
            "}",
            ".pm-doc-row.pm-doc-head {\n"
            "  font-size: var(--hf-f-xs);\n"
            "  font-weight: var(--hf-fw-semibold);\n"
            "  color: rgba(200, 180, 150, 0.55);\n"
            "  text-transform: uppercase;\n"
            "  letter-spacing: 0.05em;\n"
            "  background: rgba(237, 224, 212, 0.04);\n"
            "}\n"
            "/* W2 第七批补：表头行原字面量 rgba(200,180,150,0.55) 不随主题翻转，浅态实测 1.80\n"
            "   （探针 v4：8 个 pm-doc-cell 继承该色报 1.80）——下方浅底覆写块此前未覆盖它（非变量）。\n"
            "   覆写为 --pm-warm 浅底深色版 rgb(64,50,38)（实测 ~9.8）；深底态取值不变（值守恒）。 */\n"
            "[data-bg=\"light\"] .pm-doc-row.pm-doc-head { color: var(--pm-warm); }",
            "pm-doc-head",
        ),
        (
            "/* ---- 浅底适配（W2 第七批）----\n"
            "   私有色板深底为浅色系设计，浅底卡（--bg-surface 翻转）上不可读：\n"
            "   pm-tier-badge 实测 1.23、pm-sandbox-stat-num 1.23、pm-dep-badge 2.59、\n"
            "   tier-L2 徽标 1.58、pm-doc-cell 1.80（探针 v4 浅底）。\n"
            "   覆写为保色相深色版（badge 底为对应色 12~20% 叠加浅卡，均按实测底计算 ≥4.5）。\n"
            "   值守恒：仅新增浅底覆写，深底态取值完全不变。 */",
            "/* ---- 浅底适配（W2 第七批）----\n"
            "   私有色板深底为浅色系设计，浅底卡（--bg-surface 翻转）上不可读：\n"
            "   pm-tier-badge 实测 1.23、pm-sandbox-stat-num 1.23、pm-dep-badge 2.59、\n"
            "   tier-L2 徽标 1.58（探针 v4 浅底）。\n"
            "   覆写为保色相深色版（badge 底为对应色 12~20% 叠加浅卡，均按实测底计算 ≥4.5）。\n"
            "   值守恒：仅新增浅底覆写，深底态取值完全不变。\n"
            "   注：pm-doc-cell（表头行继承色）1.80 不属本块——其色为字面量非变量，\n"
            "       由 .pm-doc-row.pm-doc-head 规则后的专项覆写修复。 */",
            "pm-light-comment",
        ),
    ]),
]


def main():
    # ---- Pass 1: 全量校验（不落盘） ----
    fatal = 0
    for path, edits in EDITS:
        try:
            with io.open(path, "r", encoding="utf-8", newline="") as f:
                content = f.read()
        except IOError as e:
            print("FATAL cannot read %s: %s" % (path, e))
            fatal += 1
            continue
        for old, _new, tag in edits:
            n = content.count(old)
            if n != 1:
                print("FATAL %s [%s]: expected 1 occurrence, found %d" % (path, tag, n))
                fatal += 1
    if fatal:
        print("=== PASS1 FAILED: %d problem(s), nothing written ===" % fatal)
        sys.exit(1)
    print("PASS1 OK: all %d old-strings uniquely matched" % sum(len(e) for _, e in EDITS))

    # ---- Pass 2: 应用并落盘 ----
    for path, edits in EDITS:
        with io.open(path, "r", encoding="utf-8", newline="") as f:
            content = f.read()
        for old, new, tag in edits:
            content = content.replace(old, new)
        with io.open(path, "w", encoding="utf-8", newline="") as f:
            f.write(content)
        print("WROTE %s: %d edits" % (path, len(edits)))
    print("=== PASS2 DONE ===")


if __name__ == "__main__":
    main()
