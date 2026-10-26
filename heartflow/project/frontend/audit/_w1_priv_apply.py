#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
W1 第四批 · 组件私有色板浅底覆写（12 文件 / 30 处）

⚠️ **scoped 作用域陷阱（关键）**：
   Vue scoped 会给选择器**末尾**加 [data-v-xxx]。若写成
       [data-bg="light"] { --x: ...; }
   编译后为 [data-bg="light"][data-v-xxx] ⇒ 要求元素**自身**同时有
   data-bg=light 和 data-v-xxx ⇒ <html> 没有 data-v ⇒ **规则永不匹配**。
   正确写法是**后代选择器**（与项目既有唯一正确示例 DirectionCompass 一致）：
       [data-bg="light"] .career { --x: ...; }
   编译后为 [data-bg="light"] .career[data-v-xxx] ⇒ 匹配 <html data-bg=light>
   下的组件根元素 ✓

按语义分类给出浅底档：
  A 深底面板底（--*-bg）        → 浅色面板底
  B 浅色文字（--*-text / warm）→ 深墨文字
  C 强调色（--*-accent）        → 保色相深色
  D 边框 / 线（--*-line/border）→ 深墨弱边框
  E 装饰辉光（glow / aura）    → 浅底减弱
"""
import os, re, sys, subprocess

TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'],
                     capture_output=True, text=True).stdout.strip()

def git(*a):
    return subprocess.run(['git', '-C', TOP] + list(a), capture_output=True, text=True).stdout

# ============ 方案：文件 → (根选择器, {变量: 浅底值}) ============
PLAN = {
    # A 深底面板底 → 浅色面板底
    'src/views/Career.vue': ('.career', {
        '--career-bg': 'rgba(255, 255, 255, 0.55)',
        '--career-surface': 'rgba(255, 255, 255, 0.72)',
        '--career-surface-hover': 'rgba(255, 255, 255, 0.88)',
        # C 强调色 → 保色相深色（#8a9a7a 的 L=0.28 口径深版）
        '--career-accent': '#4c5742',
        # D 边框 → 深墨弱边框
        '--career-border': 'rgba(31, 27, 22, 0.10)',
        '--career-border-hover': 'rgba(31, 27, 22, 0.22)',
    }),
    'src/views/MaterialWorkshop.vue': ('.material-workshop', {
        '--mw-bg': 'rgba(255, 255, 255, 0.55)',
    }),
    'src/views/RoomManager.vue': ('.rm-room-manager', {
        '--rm-bg': 'rgba(255, 255, 255, 0.55)',
    }),
    'src/views/Settings.vue': ('.settings', {
        '--st-bg': 'rgba(255, 255, 255, 0.55)',
    }),
    # B 浅色文字 → 深墨文字
    'src/views/CognitionHall.vue': ('.cog', {
        '--cog-text': '#1f1b16',
        '--cog-text-secondary': 'rgba(31, 27, 22, 0.62)',
        '--cog-text-muted': 'rgba(31, 27, 22, 0.45)',
    }),
    'src/components/BagBridgePanel.vue': ('.bbp', {
        '--bbp-acc': '#6b4a58',            # #c4a0b8 深版
    }),
    'src/components/OrbShell.vue': ('.ms-orb.skin-moon', {
        '--orb-tint': 'rgba(120, 96, 64, 0.30)',
    }),
    'src/components/ShichenYiJiPanel.vue': ('.sx', {
        '--sx-line': 'rgba(31, 27, 22, 0.14)',
        '--sx-line2': 'rgba(31, 27, 22, 0.18)',
    }),
}

OUR = ('--hf-ink-strong-', '--hf-ink-white-rgb', '--hf-ink-')


def is_ours_only(rel):
    d = git('diff', '-U0', '--', rel)
    added = [l for l in d.splitlines() if l.startswith('+') and not l.startswith('+++')]
    removed = [l for l in d.splitlines() if l.startswith('-') and not l.startswith('---')]
    if not added and not removed:
        return True
    if not all(any(mk in l for mk in OUR) for l in added):
        return False
    return all(('rgba(' in l or 'rgb(' in l or 'var(' in l or ':' in l) for l in removed)


def main():
    DRY = '--apply' not in sys.argv
    dirty = set()
    for line in git('status', '--porcelain').splitlines():
        if not line.strip():
            continue
        p = line[3:].strip().strip('"')
        if '->' in p:
            p = p.split('->')[-1].strip()
        if line[:2].strip() in ('M', '??', 'A', 'AM', 'MM'):
            rel = p.replace(os.sep, '/')
            if rel.endswith('.vue') and is_ours_only(rel):
                continue
            dirty.add(rel)

    changed = []
    skipped = []
    for rel, (root_sel, overwrites) in sorted(PLAN.items()):
        toplevel_rel = 'heartflow/project/frontend/' + rel
        if toplevel_rel in dirty:
            skipped.append(rel)
            continue
        p = os.path.join(TOP, toplevel_rel)
        if not os.path.exists(p):
            print(f'  !! 不存在: {rel}')
            continue
        src = open(p, encoding='utf-8', newline='').read()
        m = re.search(r'(<style[^>]*>)(.*?)(</style>)', src, re.S)
        if not m:
            print(f'  !! 无 style 段: {rel}')
            continue
        css = m.group(2)
        # 校验：根选择器块存在，且变量在其中定义
        root_block = None
        for bm_ in re.finditer(r'([^{}]+)\{([^{}]*)\}', css):
            # ⚠️ 子串匹配：选择器块前面常带注释（如 /* ---- CSS Variables ---- */ .career {），
            #    精确相等会漏判。复合选择器（.ms-orb.skin-moon）也需子串命中。
            if root_sel in bm_.group(1):
                root_block = bm_
                break
        if not root_block:
            print(f'  !! 未找到根选择器 {root_sel}: {rel}')
            continue
        defined = {v for v in overwrites if re.search(re.escape(v) + r'\s*:\s*[^;{}]+;', root_block.group(2))}
        missing = [v for v in overwrites if v not in defined]
        if not defined:
            print(f'  !! 根块内未定义任何目标变量: {rel} {list(overwrites)}')
            continue
        # 已存在的浅底覆写？若有则跳过（避免重复）
        if re.search(r'\[data-bg=["\']light["\']\]\s*' + re.escape(root_sel), css):
            print(f'  !! 已有浅底覆写，跳过: {rel}')
            continue
        lines = [f'  {v}: {overwrites[v]};' for v in overwrites if v in defined]
        block_text = (
            "\n/* ---- 浅底适配（W1 第四批）----\n"
            "   组件私有色板不随全局令牌翻转 ⇒ 浅底上仍是深底/浅字。\n"
            "   本块按语义给出浅底档：深底面板底→浅色面板底、浅色文字→深墨、\n"
            "   强调色→保色相深色、装饰辉光→减弱、边框→深墨弱边框。\n"
            "   ⚠️ 必须用**后代选择器**（[data-bg=\"light\"] .root）：\n"
            "      scoped 会给选择器末尾加 [data-v-xxx]，写成裸 [data-bg=\"light\"] {…}\n"
            "      会编译成 [data-bg=\"light\"][data-v-xxx] ⇒ 永不匹配（<html> 无 data-v）。\n"
            "   值守恒：仅新增浅底覆写块，深底态取值完全不变。 */\n"
            f'[data-bg="light"] {root_sel} {{\n' + "\n".join(lines) + "\n}\n"
        )
        new_css = css.rstrip() + "\n" + block_text
        new_src = src[:m.start(2)] + new_css + src[m.end(2):]
        changed.append((rel, len(defined), missing))
        if not DRY:
            open(p, 'w', encoding='utf-8', newline='').write(new_src)

    print('=' * 70)
    print(f'{"DRY-RUN" if DRY else "APPLY"} · W1 第四批 私有色板浅底覆写（后代选择器版）')
    print('=' * 70)
    print('注：DailyAnchor / Reward / Scar 的私有色板定义在 scoped 的 :root 块里，')
    print('    而 Vue scoped 会把 :root 编译成 :root[data-v-xxx] ⇒ **该定义从不生效**')
    print('    （实测 --rw-accent 等在 :root 上取到空值）。修它会改变深底行为（违值守恒），')
    print('    故列入独立待办，不在本批处理。')
    print(f'目标文件: {len(PLAN)}  并发跳过: {len(skipped)}  处理: {len(changed)}')
    for rel, n, miss in changed:
        print(f'  {rel}  应用 {n} 个变量' + (f'  ⚠️未在根块找到: {miss}' if miss else ''))
    if skipped:
        print('\n并发跳过:')
        for s in skipped:
            print('  ', s)


if __name__ == '__main__':
    main()
