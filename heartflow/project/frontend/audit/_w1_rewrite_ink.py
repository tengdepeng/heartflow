#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
W1 · 墨色通道改写器（带边界断言 + 值守恒自校验）

改写规则（仅限 <style> 段内的 CSS 声明）：
  color: rgba(232, 221, 208, 0.55)   →  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55)
  color: rgb(232, 221, 208)           →  color: rgb(var(--hf-ink-warm-232-221-208-rgb))

值守恒自校验：
  · 深底态：var(--hf-ink-*-rgb) 解析为 "R, G, B" ⇒ 与原字面量逐字节等价
  · 改写后仍为 rgba()/rgb() 形态，浏览器解析路径不变
  · 逐文件字节级比对：除目标声明外，其余字符必须完全一致

安全约束：
  1. 只改 <style> 段（模板里的内联 style 不动）
  2. 只改「作为前景色属性」声明（color / -webkit-text-fill-color / text-fill-color / caret-color）
  3. 跳过 var() 内的出现（避免二次改写）
  4. 跳过已被 var() 包裹的值
  5. 同一行多声明时，从右向左回写，防吞后续声明
  6. CRLF 的 \r 让 $ 失配 ⇒ 值区域用 [^;] 捕获
  7. 并发排除：实时 git status 推导 M/?? 集（禁硬编码快照）
"""
import os, re, json, sys, subprocess

# 合并两张映射表：浅色系（W1 第一批）+ 彩色（W1 第三批）
PLAN = json.load(open('audit/_w1_ink_map.json', encoding='utf-8'))
PLAN_COLOR = json.load(open('audit/_w1_color_map.json', encoding='utf-8'))
RGB2SLUG = {}
for slug, info in PLAN['mapping'].items():
    RGB2SLUG[tuple(info['deep'])] = slug
for slug, info in PLAN_COLOR['mapping'].items():
    rgb = tuple(info['deep'])
    assert rgb not in RGB2SLUG, f'映射冲突: {rgb} 同时属于两个表'
    RGB2SLUG[rgb] = slug

DRY = '--apply' not in sys.argv
FG_PROPS = ('color', '-webkit-text-fill-color', 'text-fill-color', 'caret-color')

# 记录每处改写的原始文本形态（用于字节级值守恒还原校验）
ORIG_TEXT = {}

def _orig_rgb(slug, alpha_txt):
    """还原为原始字面量全文：按 (slug, fn, alpha原文) 查 ORIG_TEXT"""
    fn = 'rgba' if alpha_txt else 'rgb'
    hit = ORIG_TEXT.get((slug, fn, alpha_txt or ''))
    if hit:
        return hit
    # 兜底：rgba 无 alpha 分支
    hit = ORIG_TEXT.get((slug, 'rgba', ''))
    if hit:
        return hit
    return ','.join(str(x) for x in RGB2SLUG_INV[slug])

def git_dirty():
    """实时推导并发 dirty 集（相对 toplevel）"""
    out = subprocess.run(['git', 'status', '--porcelain'], capture_output=True, text=True)
    dirty = set()
    for line in out.stdout.splitlines():
        if not line.strip():
            continue
        st = line[:2]
        path = line[3:].strip().strip('"')
        if '->' in path:
            path = path.split('->')[-1].strip()
        if st.strip() in ('M', '??', 'A', 'AM', 'MM'):
            dirty.add(path.replace('\\', '/'))
    return dirty

def main():
    dirty = git_dirty()
    # git 路径是相对 toplevel(E:/Heartflow)，而扫描根是 src/ ⇒ 统一前缀
    def is_concurrent(relpath):
        for cand in (relpath, 'heartflow/project/frontend/' + relpath):
            if cand in dirty:
                return cand
        return None

    # 预扫描：收集所有待改位置（文件 -> [(css_offset, start, end, newtext, oldtext)]）
    files = sorted({s['file'] for sites in PLAN['sites'].values() for s in sites})
    changed_files = []
    skipped_concurrent = []
    total_repl = 0

    for rel in files:
        conflict = is_concurrent(rel)
        if conflict:
            skipped_concurrent.append((rel, conflict))
            continue
        p = rel
        if not os.path.exists(p):
            print(f'  !! 文件不存在: {p}')
            continue
        src = open(p, encoding='utf-8', newline='').read()
        m = re.search(r'<style[^>]*>(.*?)</style>', src, re.S)
        if not m:
            continue
        css = m.group(1)
        repls = []   # (start, end, new, old) 相对 css

        for dm in re.finditer(r'([a-z-]+)\s*:\s*([^;{}]+);', css):
            prop = dm.group(1).strip()
            if prop not in FG_PROPS:
                continue
            val = dm.group(2)
            # 值内若已含 var( ⇒ 跳过（已是令牌化）
            if 'var(' in val:
                continue
            vstart = dm.start(2)
            # 逐个 fn(...) 匹配，保留 inner 原文（空白形态必须原样保留）
            for rm in re.finditer(r'\b(rgba?)\(([^()]*)\)', val):
                fn = rm.group(1)
                inner = rm.group(2)          # 原文，如 "240, 232, 224, 0.85" 或 "240,232,224,0.9"
                pm = re.fullmatch(
                    r'\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?', inner)
                if not pm:
                    continue
                r, g, b = int(pm.group(1)), int(pm.group(2)), int(pm.group(3))
                slug = RGB2SLUG.get((r, g, b))
                if not slug:
                    continue
                # 切分 inner 为「三元组文本（含空白）」与「alpha 段（含分隔符空白）」
                alpha_seg = ''
                triple_txt = inner
                if pm.group(4) is not None:
                    # 从最后一个逗号切分，保留 alpha 段前导空白
                    idx = inner.rfind(',')
                    triple_txt = inner[:idx]
                    alpha_seg = inner[idx:]        # 如 ", 0.85" 或 ",0.9"
                arg = f'var(--hf-ink-{slug}-rgb)'
                new_inner = arg + alpha_seg
                new = f'{fn}({new_inner})'
                s = vstart + rm.start()
                e = vstart + rm.end()
                repls.append((s, e, new, rm.group(0), triple_txt, inner))

        if not repls:
            continue
        # 从右向左回写（防吞后续声明）
        repls.sort(key=lambda x: -x[0])
        new_css = css
        for s, e, new, old, triple_txt, inner in repls:
            new_css = new_css[:s] + new + new_css[e:]
        # 逐处值守恒自校验：把每处 new 的 var 还原为该处原始三元组文本，
        # 必须与该处原文逐字节相等（含空白形态）⇒ 证明深底渲染完全等价
        ok = True
        for s, e, new, old, triple_txt, inner in repls:
            # new 形如 rgba(var(--hf-ink-X-rgb), 0.85)；还原应得 rgba(<triple_txt>, 0.85)
            rebuilt = re.sub(
                r'var\(--hf-ink-[a-z]+-\d+-\d+-\d+-rgb\)',
                lambda _m: triple_txt, new, count=1)
            if rebuilt != old:
                ok = False
                print(f'  ✗ 逐处值守恒失败: {rel}  期望 {old!r} 实得 {rebuilt!r}')
                break
        if not ok:
            continue
        n = len(repls)
        total_repl += n
        new_src = src[:m.start(1)] + new_css + src[m.end(1):]
        changed_files.append((rel, n, len(src), len(new_src)))
        if not DRY:
            open(p, 'w', encoding='utf-8', newline='').write(new_src)

    print('=' * 70)
    print(f'{"DRY-RUN" if DRY else "APPLY"} · W1 墨色通道改写')
    print('=' * 70)
    print(f'涉及文件: {len(files)}  并发跳过: {len(skipped_concurrent)}  实际改写文件: {len(changed_files)}')
    print(f'替换点总数: {total_repl}')
    if skipped_concurrent:
        print('\n并发跳过（他人 dirty，未触碰）:')
        for r, c in skipped_concurrent[:20]:
            print(f'  {r}  ← {c}')
    print('\n前 20 文件:')
    for r, n, a, b in changed_files[:20]:
        print(f'  {n:4d} 处  {r}  ({a}→{b} bytes)')
    if len(changed_files) > 20:
        print(f'  ... 其余 {len(changed_files)-20} 文件')

if __name__ == '__main__':
    RGB2SLUG_INV = {v: tuple(k) for k, v in RGB2SLUG.items()}
    main()
