# -*- coding: utf-8 -*-
"""W2 归因：把探针报出的违规类名反查到 (源文件, 行号, CSS 声明)。

用法: python audit/_w2_locate.py [--top N]
输出: audit/_w2_locate.json —— 按「源文件」聚合的修复候选，含并发占用标记。
"""
import json, os, re, subprocess, sys, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
GIT_TOP = 'E:/Heartflow'


def git_dirty():
    """实时推导他人并发占用的文件集（相对 src 的路径集合）。"""
    try:
        out = subprocess.run(['git', '-C', GIT_TOP, 'status', '--porcelain'],
                             capture_output=True, text=True, encoding='utf-8', timeout=60).stdout
    except Exception:
        return set()
    d = set()
    for ln in out.splitlines():
        if not ln.strip():
            continue
        p = ln[3:].strip().strip('"')
        if p.startswith('heartflow/project/frontend/src/'):
            d.add(os.path.normpath(p[len('heartflow/project/frontend/src/'):]))
    return d


def scan_css_defs():
    """扫描 src 下所有 .vue/<style> 与 .css，建立 类名 -> [(file, line, block)] 索引。"""
    idx = collections.defaultdict(list)
    files = []
    for dirpath, dirnames, filenames in os.walk(SRC):
        dirnames[:] = [x for x in dirnames if x not in ('node_modules', '.git', 'dist')]
        for fn in filenames:
            if fn.endswith('.vue') or fn.endswith('.css'):
                files.append(os.path.join(dirpath, fn))
    for fp in files:
        try:
            s = open(fp, encoding='utf-8', errors='ignore').read()
        except Exception:
            continue
        # 逐字符扫描 CSS 规则块：选择器 { ... }
        i = 0
        n = len(s)
        while i < n:
            j = s.find('{', i)
            if j < 0:
                break
            sel = s[max(s.rfind('}', 0, j) + 1, s.rfind(';', 0, j) + 1):j]
            # 找闭括号（处理嵌套）
            depth = 1
            k = j + 1
            while k < n and depth > 0:
                if s[k] == '{':
                    depth += 1
                elif s[k] == '}':
                    depth -= 1
                k += 1
            body = s[j + 1:k - 1]
            line_no = s.count('\n', 0, j) + 1
            for m in re.finditer(r'\.([A-Za-z][\w-]*)', sel):
                idx[m.group(1)].append((os.path.relpath(fp, SRC), line_no, body))
            i = k
    return idx


def main():
    data = json.load(open(os.path.join(ROOT, 'audit', '_w2_base_v3.json'), encoding='utf-8'))
    wf = [x for k, v in data.items() if k != 'career-sim' for x in v if x['wcagFail']]
    dirty = git_dirty()
    idx = scan_css_defs()

    by_cls = collections.Counter(x['cls'] for x in wf)
    out = []
    unresolved = []
    for cls, cnt in by_cls.most_common():
        cands = idx.get(cls, [])
        # 取含有 color/opacity 声明的块
        hits = []
        for rel, line, body in cands:
            if re.search(r'(^|;|\s)color\s*:', body) or re.search(r'(^|;|\s)opacity\s*:', body):
                cm = re.search(r'(?:^|;|\s)color\s*:\s*([^;]+)', body)
                om = re.search(r'(?:^|;|\s)opacity\s*:\s*([^;]+)', body)
                hits.append({
                    'file': rel, 'line': line,
                    'color': (cm.group(1).strip() if cm else None),
                    'opacity': (om.group(1).strip() if om else None),
                    'dirty': rel.replace('\\', '/') in dirty,
                })
        if not hits:
            unresolved.append({'cls': cls, 'count': cnt})
            continue
        out.append({'cls': cls, 'count': cnt, 'defs': hits})

    json.dump({'resolved': out, 'unresolved': unresolved},
              open(os.path.join(ROOT, 'audit', '_w2_locate.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=2)

    # 按文件聚合（只看 clean 文件）
    per_file = collections.defaultdict(lambda: {'n': 0, 'clss': [], 'dirty': False})
    seen = set()  # (cls, file) 去重：同类名在多文件定义时，违规数只归属一次
    for it in out:
        for d in it['defs']:
            key = (it['cls'], d['file'])
            if key in seen:
                continue
            seen.add(key)
            f = per_file[d['file']]
            f['n'] += it['count']
            f['clss'].append(it['cls'])
            f['dirty'] = f['dirty'] or d['dirty']
    clean = [(k, v) for k, v in per_file.items() if not v['dirty']]
    dirty_only = [(k, v) for k, v in per_file.items() if v['dirty']]
    clean.sort(key=lambda kv: -kv[1]['n'])

    print(f'违规 {len(wf)}  类名 {len(by_cls)}  解析到声明 {len(out)}  未解析 {len(unresolved)}')
    print(f'\n=== clean 文件（可改）top20 ===')
    for k, v in clean[:20]:
        print(f"{v['n']:5d}  {k}   ({len(set(v['clss']))} 类)")
    print(f'\n=== 他人占用（跳过）top10 ===')
    for k, v in dirty_only[:10]:
        print(f"{v['n']:5d}  {k}")
    print(f'\n未解析类名 top10: {[u["cls"] for u in unresolved[:10]]}')
    print('→ audit/_w2_locate.json')


if __name__ == '__main__':
    main()
