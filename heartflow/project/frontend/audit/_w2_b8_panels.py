# -*- coding: utf-8 -*-
"""W2 第八批（续）：AquariumPanel / DriftBottlePanel / TapesPanel 浅底对比度收编。

根因（同 ReadingChallengesPanel）：面板底**随主题自适应**，但文字**硬编码深底专用浅色**
⇒ 浅底主题下浅字压浅底（实测 1.0~2.66:1，全不达标）。这四个面板深底实测 **0 违规**
⇒ 本批只在浅底段覆写 ⇒ 深底渲染逐字节不变。

修法：浅底段用**墨色通道令牌的深墨值**（design-tokens.css 浅底段已把通道翻为同色相深墨，
浅底实测 7.86~13.51:1）。⚠️ 必须用后代选择器（[data-bg="light"] .cls）：
Vue scoped 会给选择器末尾加 [data-v-xxx]，写成裸 [data-bg="light"] {…}
会编译成 [data-bg="light"][data-v-xxx] ⇒ 永不匹配（<html> 无 data-v）。
"""
import io
import sys

# 每文件：目标类 → 墨色通道令牌
FILES = {
    "src/components/AquariumPanel.vue": [
        # 标题/正文：近白浅青 → azure-236-238-252（浅底深墨 rgb(31,36,71)）
        (".aq-title", "hf-ink-azure-236-238-252-rgb"),
        (".aq-species-btn", "hf-ink-azure-236-238-252-rgb"),
        (".aq-stat-num", "hf-ink-azure-236-238-252-rgb"),
        (".aq-btn", "hf-ink-azure-226-232-240-rgb"),
        # 次级文字：浅蓝 → azure-200-232-240（浅底深墨 rgb(33,62,69)）
        (".aq-count", "hf-ink-azure-200-232-240-rgb"),
        (".aq-empty", "hf-ink-azure-200-232-240-rgb"),
        (".aq-stat-label", "hf-ink-azure-200-232-240-rgb"),
        # kicker：深青 #5aa9c9 → azure-122-138-184（浅底 rgb(60,74,113)，7.86:1）
        (".aq-kicker", "hf-ink-azure-122-138-184-rgb"),
    ],
    "src/components/DriftBottlePanel.vue": [
        (".db-title", "hf-ink-azure-236-238-252-rgb"),
        (".db-mood", "hf-ink-azure-236-238-252-rgb"),
        (".db-stat-num", "hf-ink-azure-236-238-252-rgb"),
        (".db-btn", "hf-ink-azure-226-232-240-rgb"),
        (".db-count", "hf-ink-azure-200-232-240-rgb"),
        (".db-empty", "hf-ink-azure-200-232-240-rgb"),
        (".db-stat-label", "hf-ink-azure-200-232-240-rgb"),
        (".db-kicker", "hf-ink-azure-122-138-184-rgb"),
    ],
    "src/components/TapesPanel.vue": [
        # 磁带面板偏蓝灰：标题/数字 → azure-236-238-252（浅底深墨 rgb(31,36,71)）
        (".tp-panel-title", "hf-ink-azure-236-238-252-rgb"),
        (".tp-stat-num", "hf-ink-azure-236-238-252-rgb"),
        # 次级：azure-200-232-240
        (".tp-panel-sub", "hf-ink-azure-200-232-240-rgb"),
        (".tp-stat-label", "hf-ink-azure-200-232-240-rgb"),
        (".tp-block-label", "hf-ink-azure-200-232-240-rgb"),
        (".tp-hint", "hf-ink-azure-122-138-184-rgb"),
    ],
}


def build_block(path, targets):
    lines = []
    lines.append("/* W2 第八批：浅底主题下的对比度收编（深底渲染逐字节不变）。")
    lines.append("   本面板底随主题自适应，但文字硬编码深底专用浅色 ⇒ 浅底浅字压浅底")
    lines.append("   （实测 1.0~2.66:1，全不达标；深底实测 0 违规）。")
    lines.append("   浅底段改用墨色通道的深墨值（浅底实测 7.86~13.51:1）。 */")
    for cls, token in targets:
        lines.append('[data-bg="light"] %s { color: rgb(var(--%s)); }' % (cls, token))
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
        for cls, token in targets:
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
        block = build_block(path, targets)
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
