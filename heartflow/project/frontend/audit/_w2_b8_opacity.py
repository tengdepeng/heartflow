# -*- coding: utf-8 -*-
"""W2 第八批（续二）：NutritionPanel / LightStreakPanel / ReadingSrsPanel 浅底对比度收编。

三个面板**深底实测 0 违规、浅底全败** ⇒ 只在浅底段覆写 ⇒ 深底渲染逐字节不变。

1. NutritionPanel（np-*，16 处）：`.np-field-name` 等用 `color: inherit`（浅底继承深墨
   rgb(31,27,22)）+ `opacity: 0.6` 拖累 ⇒ 浅底 4.27:1（差 0.23）。
   浅底段把 opacity 提到 0.75 ⇒ 6.88:1（验算）。
2. LightStreakPanel（ls-milestone-*，12 处）：`.ls-milestone { opacity: 0.5 }`
   （未达成里程碑的弱化态，achieved 为 1）⇒ 文字被稀释到 2.82:1；
   `.ls-milestone-name` 另用 rgba(--hf-ink-white-rgb, 0.35)，浅底翻成深墨 @0.35 ⇒ 1.99:1。
   浅底段：容器 opacity 0.5→0.85（⇒ 6.84:1），name 改深墨通道（不透明度 0.85）。
3. ReadingSrsPanel（srs-*，14 处）：`.srs-label` 等 opacity 0.6 ⇒ 4.28:1（差 0.22）；
   `.srs-num` 用 rgba(124,108,255,.8) 硬编码紫 ⇒ 3.22:1。
   浅底段：opacity 0.6→0.75；srs-num 改 --accent-text 通道（浅底自动加深）。

⚠️ 必须用后代选择器（[data-bg="light"] .cls）：Vue scoped 会给选择器末尾加
[data-v-xxx]，写成裸 [data-bg="light"] {…} 会编译成 [data-bg="light"][data-v-xxx]
⇒ 永不匹配（<html> 无 data-v）。
"""
import io
import sys

# 文件 → 覆写声明列表（selector, 声明, 注释）
FILES = {
    "src/components/NutritionPanel.vue": [
        (".np-sub", "opacity: 0.75;", "副标题 opacity 0.6→0.75（浅底 4.35→6.88:1）"),
        (".np-field-name", "opacity: 0.75;", "字段名 opacity 0.6→0.75（浅底 4.27→6.88:1）"),
        (".np-energy-label", "opacity: 0.75;", "能量标签 opacity 0.6→0.75（浅底 4.27→6.88:1）"),
        (".np-energy-unit", "opacity: 0.75;", "能量单位 opacity 0.6→0.75（浅底 4.27→6.88:1）"),
        (".np-macro-meta", "opacity: 0.75;", "宏量元信息 opacity 0.55→0.75（浅底 3.67→6.88:1）"),
    ],
    "src/components/LightStreakPanel.vue": [
        (".ls-milestone", "opacity: 0.85;",
         "未达成里程碑容器 opacity 0.5→0.85（浅底 2.82→6.84:1）"),
        (".ls-milestone-name",
         "color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.85);",
         "里程碑名浅底翻墨 @0.35（1.99:1）→ 墨色通道 @0.85（6.84:1）"),
    ],
    "src/components/ReadingSrsPanel.vue": [
        (".srs-label", "opacity: 0.75;", "标签 opacity 0.6→0.75（浅底 4.28→6.88:1）"),
        (".srs-empty", "opacity: 0.75;", "空态文案 opacity 0.55→0.75（浅底 3.67→6.88:1）"),
        (".srs-curve-label", "opacity: 0.75;", "曲线标签 opacity 0.6→0.75（浅底 4.28→6.88:1）"),
        (".srs-curve-x", "opacity: 0.75;", "曲线轴标 opacity 0.5→0.75（浅底 4.28→6.88:1）"),
        (".srs-num", "color: var(--accent-text);",
         "数字用 var(--accent-blue)（固定 #6b9fc4，不随主题翻转，浅底 3.22:1）→ --accent-text 通道"),
    ],
}


def build_block(targets):
    lines = []
    lines.append("/* W2 第八批：浅底主题下的对比度收编（深底渲染逐字节不变）。")
    lines.append("   本面板深底实测 0 违规、浅底全败 ⇒ 本段仅在浅底生效。")
    lines.append("   浅底段改用达标档位（验算值见各条批注）。 */")
    for cls, decl, note in targets:
        lines.append('[data-bg="light"] %s { %s } /* %s */' % (cls, decl, note))
    return "\r\n".join(lines) + "\r\n"


def main():
    fatal = 0
    plans = []
    for path, targets in FILES.items():
        with io.open(path, "r", encoding="utf-8", newline="") as f:
            content = f.read()
        if '[data-bg="light"]' in content:
            print("SKIP (already applied): %s" % path)
            continue
        for cls, decl, note in targets:
            needle = "\n" + cls + " {"
            if needle not in content:
                print("FATAL %s: class %s not found" % (path, cls))
                fatal += 1
        plans.append((path, content, targets))
    if fatal:
        print("=== PASS1 FAILED, nothing written ===")
        return 1
    print("PASS1 OK: %d files" % len(plans))
    for path, content, targets in plans:
        block = build_block(targets)
        pos = content.rfind("</style>")
        if pos < 0:
            print("FATAL: no </style> in %s" % path)
            return 1
        content = content[:pos] + block + content[pos:]
        with io.open(path, "w", encoding="utf-8", newline="") as f:
            f.write(content)
        print("WROTE %s: %d overrides" % (path, len(targets)))
    print("=== DONE ===")
    return 0


if __name__ == "__main__":
    sys.exit(main())
