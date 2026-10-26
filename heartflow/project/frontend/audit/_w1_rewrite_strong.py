#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
W1 第四批 · 强档白叠加前景收编器

改写规则（仅限 <style> 段内的 color 类声明）：
  color: var(--hf-overlay-white-10)  →  color: var(--hf-ink-strong-1)
  color: var(--hf-overlay-white-11)  →  color: var(--hf-ink-strong-2)
  color: var(--hf-overlay-white-12)  →  color: var(--hf-ink-strong-3)
  color: var(--text-muted, var(--hf-overlay-white-10))  →  var(--text-muted, var(--hf-ink-strong-1))
  （fallback 形态：只替换 fallback 部分，保留首选令牌）

值守恒自校验：把 --hf-ink-strong-N 还原回 --hf-overlay-white-M，必须与原文逐字节相等。

安全约束：
  1. 只改 color / -webkit-text-fill-color / text-fill-color 声明
  2. 背景 / 边框 / 其它属性中的 --hf-overlay-white-10..12 **不动**（语义不同）
  3. 并发排除：实时 git status 推导 M/?? 集（禁硬编码快照）
  4. git 路径一律 toplevel 相对，且 git 命令在 toplevel 执行
"""
import os, re, sys, subprocess, collections

TOP = subprocess.run(['git', 'rev-parse', '--show-toplevel'],
                     capture_output=True, text=True).stdout.strip()
DRY = '--apply' not in sys.argv

# 强档白叠加 → 前景专用令牌
MAP = {10: 1, 11: 2, 12: 3}
# 另加：纯白通道（--hf-white-rgb）的前景用法 → 前景专用纯白通道
WHITE_MAP = {'--hf-white-rgb': '--hf-ink-white-rgb'}
FG_PROPS = ('color', '-webkit-text-fill-color', 'text-fill-color', 'caret-color')


def git(*args):
    return subprocess.run(['git', '-C', TOP] + list(args),
                          capture_output=True, text=True).stdout


# 我方本轮的改写标记（出现在 diff 新增行里）—— 用于区分「我方已改」与「他人并发」
OUR_MARKERS = ('--hf-ink-strong-', '--hf-ink-white-rgb', '--hf-ink-')

def is_ours_only(rel):
    """该文件的未提交 diff 是否**只含我方标记**（是 ⇒ 非他人并发，可继续改）"""
    d = git('diff', '-U0', '--', rel)
    added = [l for l in d.splitlines() if l.startswith('+') and not l.startswith('+++')]
    removed = [l for l in d.splitlines() if l.startswith('-') and not l.startswith('---')]
    if not added and not removed:
        return True
    # 所有新增行都含我方标记，且所有删除行都是对应旧字面量（纯替换特征）
    if not all(any(mk in l for mk in OUR_MARKERS) for l in added):
        return False
    if not all(('rgba(' in l or 'rgb(' in l or 'var(' in l) for l in removed):
        return False
    return True

def dirty_set():
    d = set()
    for line in git('status', '--porcelain').splitlines():
        if not line.strip():
            continue
        p = line[3:].strip().strip('"')
        if '->' in p:
            p = p.split('->')[-1].strip()
        if line[:2].strip() in ('M', '??', 'A', 'AM', 'MM'):
            rel = p.replace(os.sep, '/')
            # 我方已改（diff 只含我方标记）⇒ 不算他人并发
            if rel.endswith('.vue') and is_ours_only(rel):
                continue
            d.add(rel)
    return d


def main():
    dirty = dirty_set()
    files = git('ls-files', '--', 'heartflow/project/frontend/src').splitlines()
    files = [f for f in files if f.endswith('.vue')]

    changed = []
    skipped_concurrent = []
    total_repl = 0
    total_files = 0

    for rel in files:
        if rel in dirty:
            skipped_concurrent.append(rel)
            continue
        p = os.path.join(TOP, rel)
        if not os.path.exists(p):
            continue
        src = open(p, encoding='utf-8', newline='').read()
        m = re.search(r'<style[^>]*>(.*?)</style>', src, re.S)
        if not m:
            continue
        css = m.group(1)

        repls = []
        for dm in re.finditer(r'([a-z-]+)\s*:\s*([^;{}]+);', css):
            prop = dm.group(1).strip()
            if prop not in FG_PROPS:
                continue
            val = dm.group(2)
            for rm in re.finditer(r'var\(--hf-overlay-white-(1[012])\)', val):
                n = int(rm.group(1))
                s = dm.start(2) + rm.start()
                e = dm.start(2) + rm.end()
                repls.append((s, e, f'var(--hf-ink-strong-{MAP[n]})', rm.group(0)))
            # 纯白通道的前景用法
            for src_tok, dst_tok in WHITE_MAP.items():
                for rm in re.finditer(r'var\(' + re.escape(src_tok) + r'\)', val):
                    s = dm.start(2) + rm.start()
                    e = dm.start(2) + rm.end()
                    repls.append((s, e, f'var({dst_tok})', rm.group(0)))

        if not repls:
            continue
        total_files += 1
        # 从右向左回写
        repls.sort(key=lambda x: -x[0])
        new_css = css
        for s, e, new, old in repls:
            new_css = new_css[:s] + new + new_css[e:]
        # 逐处值守恒自校验：还原必须与原文逐字节相等
        ok = True
        for s, e, new, old in repls:
            # new 形如 var(--hf-ink-strong-1) 或 var(--hf-ink-white-rgb)；反查对应 old
            m2 = re.fullmatch(r'var\(--hf-ink-strong-(\d)\)', new)
            if m2:
                back = 'var(--hf-overlay-white-%s)' % {1: '10', 2: '11', 3: '12'}[int(m2.group(1))]
            else:
                m3 = re.fullmatch(r'var\((--hf-ink-white-rgb)\)', new)
                if not m3:
                    ok = False
                    print(f'  ✗ 自校验无法反查: {rel}  new={new!r} old={old!r}')
                    break
                back = 'var(--hf-white-rgb)'
            if back != old:
                ok = False
                print(f'  ✗ 值守恒失败: {rel}  期望 {old!r} 实得 {back!r}')
                break
        if not ok:
            continue
        n = len(repls)
        total_repl += n
        new_src = src[:m.start(1)] + new_css + src[m.end(1):]
        changed.append((rel, n))
        if not DRY:
            open(p, 'w', encoding='utf-8', newline='').write(new_src)

    print('=' * 68)
    print(f'{"DRY-RUN" if DRY else "APPLY"} · W1 第四批 强档前景收编')
    print('=' * 68)
    print(f'扫描 .vue: {len(files)}  并发跳过: {len(skipped_concurrent)}')
    print(f'实际改写文件: {len(changed)}  替换点: {total_repl}')
    if changed:
        print('\n改写文件:')
        for rel, n in changed:
            print(f'  {n:3d} 处  {rel}')


if __name__ == '__main__':
    main()
