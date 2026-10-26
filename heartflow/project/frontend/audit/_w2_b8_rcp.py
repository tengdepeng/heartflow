# -*- coding: utf-8 -*-
"""W2 第八批：ReadingChallengesPanel 浅底对比度收编。

根因：本面板底**随主题自适应**（.rcp-panel 用半透明渐变叠在页面底上，浅底主题下
面板底实测 rgb(231,239,236)），但内部文字**硬编码深底专用浅色**（#e8e0d4 / #a89e90 /
#d8ccb8 / #8a9a7a / #7dd3fc / #c46a5a）⇒ 浅底主题下浅字压浅底，全部不达标
（浅底实测 1.39~2.66:1）。

修法（保深底逐字节不变）：在浅底段用**后代选择器**覆写为对应墨色通道的深墨值。
墨色通道（--hf-ink-*-rgb）在 design-tokens.css 的浅底段已被翻转为同色相深墨，
浅底对比度 10.29~12.90:1（实测验算），且深底下该段不生效 ⇒ 渲染逐字节不变。

⚠️ 必须用**后代选择器**（[data-bg="light"] .cls）：Vue scoped 会给选择器末尾加
[data-v-xxx]，写成裸 [data-bg="light"] {…} 会编译成 [data-bg="light"][data-v-xxx]
⇒ 永不匹配（<html> 无 data-v）。
"""
import io
import sys

PATH = "src/components/ReadingChallengesPanel.vue"

# (原色, 深底值, 墨色通道令牌, 浅底深墨值, 目标类)
INK = {
    "#e8e0d4": ("hf-ink-warm-232-221-208-rgb", "62, 52, 40"),
    "#a89e90": ("hf-ink-warm-200-180-160-rgb", "59, 51, 43"),
    "#d8ccb8": ("hf-ink-warm-232-213-192-rgb", "66, 52, 36"),
    "#8a9a7a": ("hf-ink-moss-138-154-122-rgb", "51, 55, 47"),
    "#7dd3fc": ("hf-ink-azure-200-232-240-rgb", "33, 62, 69"),
    "#c46a5a": ("hf-ink-warm-196-106-90-rgb", "128, 58, 46"),
}
# 目标类 → 原色
TARGETS = [
    (".rcp-title", "#e8e0d4"),
    (".rcp-sub", "#a89e90"),
    (".rcp-block-title", "#d8ccb8"),
    (".rcp-cell span", "#a89e90"),
    (".rcp-cell b", "#7dd3fc"),
    (".rcp-type-btn", "#a89e90"),
    (".rcp-challenge-name", "#e8e0d4"),
    (".rcp-challenge-status", "#8a9a7a"),
    (".rcp-challenge-pct", "#7dd3fc"),
    (".rcp-challenge-desc", "#a89e90"),
    (".rcp-challenge-meta", "#a89e90"),
    (".rcp-challenge-reward", "#8a9a7a"),
    (".rcp-inc", "#7dd3fc"),
    (".rcp-finish", "#8a9a7a"),
    (".rcp-del", "#c46a5a"),
]


def build_block():
    lines = []
    lines.append("/* W2 第八批：浅底主题下的对比度收编（深底渲染逐字节不变）。")
    lines.append("   本面板底随主题自适应（浅底实测 bg rgb(231,239,236)），但文字硬编码")
    lines.append("   深底专用浅色 ⇒ 浅底浅字压浅底（1.39~2.66:1，全不达标）。")
    lines.append("   浅底段改用对应墨色通道的深墨值（浅底实测 10.29~12.90:1）。 */")
    for cls, orig in TARGETS:
        token, light = INK[orig]
        lines.append('[data-bg="light"] %s { color: rgb(var(--%s)); }' % (cls, token))
    lines.append("/* 青色/砖色类令牌：%s / %s（深底值与原硬编码色同族，浅底翻为深墨） */"
                 % (INK["#7dd3fc"][0], INK["#c46a5a"][0]))
    return "\r\n".join(lines) + "\r\n"


def main():
    with io.open(PATH, "r", encoding="utf-8", newline="") as f:
        content = f.read()

    # 幂等：已存在则不重复追加
    if '[data-bg="light"] .rcp-title' in content:
        print("ALREADY APPLIED")
        return 0

    # 校验所有目标类的原色确实存在于文件中（避免类名写错导致静默无效）
    missing = []
    for cls, orig in TARGETS:
        # 找 `.cls {` ... `color: orig` 的样式块
        idx = content.find("\n." + cls.strip()[1:] + " {")
        if idx < 0:
            idx = content.find("\n" + cls + " {")
        if idx < 0:
            missing.append((cls, orig, "class-not-found"))
            continue
        block = content[idx: idx + 600]
        if orig not in block:
            missing.append((cls, orig, "color-not-found"))
    if missing:
        print("FATAL: target/color mismatch:")
        for m in missing:
            print("  ", m)
        print("=== NOTHING WRITTEN ===")
        return 1
    print("PASS1 OK: all %d targets verified" % len(TARGETS))

    block = build_block()
    # 追加到 </style> 之前
    marker = "</style>"
    pos = content.rfind(marker)
    if pos < 0:
        print("FATAL: no </style>")
        return 1
    content = content[:pos] + block + content[pos:]

    with io.open(PATH, "w", encoding="utf-8", newline="") as f:
        f.write(content)
    print("WROTE %s: %d light-mode overrides" % (PATH, len(TARGETS)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
