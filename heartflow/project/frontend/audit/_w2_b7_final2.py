# -*- coding: utf-8 -*-
"""W2 第七批收尾·补丁：hmr-sub / hmr-empty / wl-stat-label 由 --text-medium 改 --text-bright。
依据：design-tokens.css 自述的 secondary/medium 档基线（4.9/4.6）以卡片底 #1e1b16 为参照，
落到更深的页面底/浅态 alpha 上会跌破 4.5（medium 深态 4.66、secondary 浅态 4.44）；
bright 档深态 7.39 / 浅态 9.01，与 SoundscapePanel .scp-volume-label 的「主通道 0.7」等价。"""
import io
import sys

EDITS = [
    (
        "src/components/HealthRemindersPanel.vue",
        [
            (
                "/* W2 第七批：副标题同在页面底上。原 #7a8a9a 浅态 2.92 不达标，#36485c 深态 2.11\n"
                "   不达标——半程修复两头落空。改 --text-medium（深态 rgba(232,224,216,0.53) 实测 4.66 /\n"
                "   浅态 rgba(31,27,22,0.75) 实测 7.11；--text-secondary 浅态 alpha 0.6 实算仅 4.44 故不取）。 */\n"
                ".hmr-sub { margin: 0; font-size: var(--hf-f-xs); color: var(--text-medium); }",
                "/* W2 第七批：副标题同在页面底上。原 #7a8a9a 浅态 2.92 不达标，#36485c 深态 2.11\n"
                "   不达标——半程修复两头落空。改 --text-bright：design-tokens 的 secondary/medium 档\n"
                "   基线（4.9/4.6）以卡片底 #1e1b16 为参照，落到更深的页面底上会跌破 4.5\n"
                "   （medium 深态仅 4.66、secondary 浅态 4.44）；bright 档深态 7.39 / 浅态 9.01，\n"
                "   与 SoundscapePanel .scp-volume-label 的「主通道 0.7」等价但取令牌形式。 */\n"
                ".hmr-sub { margin: 0; font-size: var(--hf-f-xs); color: var(--text-bright); }",
                "hmr-sub-bright",
            ),
            (
                "/* W2 第七批：空态文案同在页面底上（外层 div 有子元素被探针跳过；内层 <p> 无 emoji，\n"
                "   若渲染即为实测叶节点——v-if 空态当前数据态未渲染故未报，已手算复核）。\n"
                "   原 #8a9a7a 浅态不达标、加深版 #3a4434 深态 1.85 不达标。改 --text-medium（4.66/7.11）。 */\n"
                ".hmr-empty { padding: var(--hf-s-xl); text-align: center; color: var(--text-medium); font-size: var(--hf-f-sm); }",
                "/* W2 第七批：空态文案同在页面底上（外层 div 有子元素被探针跳过；内层 <p> 无 emoji，\n"
                "   若渲染即为实测叶节点——v-if 空态当前数据态未渲染故未报，已手算复核）。\n"
                "   原 #8a9a7a 浅态不达标、加深版 #3a4434 深态 1.85 不达标。改 --text-bright\n"
                "   （深态 7.39 / 浅态 9.01，选档理由同 hmr-sub 批注）。 */\n"
                ".hmr-empty { padding: var(--hf-s-xl); text-align: center; color: var(--text-bright); font-size: var(--hf-f-sm); }",
                "hmr-empty-bright",
            ),
        ],
    ),
    (
        "src/views/WorkLog.vue",
        [
            (
                "/* W2 第七批：原 rgba(var(--accent-rgb),0.5) 探针报 4.4 同为高估（alpha 被丢弃），\n"
                "   真实深态仅 ~1.98。改 --text-medium（深态卡底实测 4.66 / 浅态卡上 7.39；\n"
                "   --text-secondary 浅态 alpha 0.6 实算仅 4.44 故不取，同 hmr-sub 批注）。 */\n"
                ".wl-stat-label { font-size: var(--hf-f-xs); color: var(--text-medium); margin-top: var(--hf-s-xs); }",
                "/* W2 第七批：原 rgba(var(--accent-rgb),0.5) 探针报 4.4 同为高估（alpha 被丢弃），\n"
                "   真实深态仅 ~1.98。改 --text-bright（深态卡底实测 7.24 / 浅态卡上 9.01；\n"
                "   secondary 档浅态 alpha 0.6 实算仅 4.44 故不取，选档理由同 hmr-sub 批注）。 */\n"
                ".wl-stat-label { font-size: var(--hf-f-xs); color: var(--text-bright); margin-top: var(--hf-s-xs); }",
                "wl-stat-label-bright",
            ),
        ],
    ),
]


def main():
    fatal = 0
    for path, edits in EDITS:
        with io.open(path, "r", encoding="utf-8", newline="") as f:
            content = f.read()
        for old, _new, tag in edits:
            n = content.count(old)
            if n != 1:
                print("FATAL %s [%s]: expected 1 occurrence, found %d" % (path, tag, n))
                fatal += 1
    if fatal:
        print("=== PASS1 FAILED, nothing written ===")
        sys.exit(1)
    print("PASS1 OK")
    for path, edits in EDITS:
        with io.open(path, "r", encoding="utf-8", newline="") as f:
            content = f.read()
        for old, new, tag in edits:
            content = content.replace(old, new)
        with io.open(path, "w", encoding="utf-8", newline="") as f:
            f.write(content)
        print("WROTE %s: %d edits" % (path, len(edits)))
    print("=== DONE ===")


if __name__ == "__main__":
    main()
