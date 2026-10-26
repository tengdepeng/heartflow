#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
浮层 Esc 契约第二批猎手：找出「有可点击遮罩/关闭按钮的真浮层，但未接入 useEscapeDismiss」的文件。

判定口径（保守，宁缺毋滥）：
  1. 文件中存在 class 名含 overlay / mask / backdrop / scrim 的元素
  2. 且该元素（或同文件中的关闭按钮）带 @click 关闭语义（emit('close') / v-model 置 false / .value=false）
  3. 且文件未出现 useEscapeDismiss
排除：抽屉常驻面板（无遮罩）、纯装饰层。
输出区分 dirty（他人并发在途，禁止触碰）与 clean。
"""
import os
import re
import subprocess
import json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # frontend
SRC = os.path.join(ROOT, 'src')

OVERLAY_RE = re.compile(r'class="[^"]*(?:overlay|mask|backdrop|scrim)[^"]*"', re.I)
CLOSE_RE = re.compile(
    r"emit\(\s*['\"](?:close|update:open|update:modelValue|update:show|update:visible)['\"]"
    r"|@click=\"[^\"]*(?:close|show\w*\s*=\s*false|open\w*\s*=\s*false|visible\w*\s*=\s*false|isOpen\s*=\s*false)"
    r"|\.value\s*=\s*false",
)


def git_dirty():
    """脏文件集合（含他人并发在途）。绝对路径，按 git toplevel 解析，忌双前缀。"""
    try:
        top = subprocess.run(['git', 'rev-parse', '--show-toplevel'], cwd=ROOT,
                             capture_output=True, text=True, check=True).stdout.strip()
        out = subprocess.run(['git', 'status', '--porcelain'], cwd=top,
                             capture_output=True, text=True, check=True).stdout
    except Exception:
        return set()
    dirty = set()
    for line in out.splitlines():
        if len(line) < 4:
            continue
        p = line[3:].strip().strip('"')
        dirty.add(os.path.normpath(os.path.join(top, p)))
    return dirty


def main():
    dirty = git_dirty()
    hits = []
    for dirpath, _dirs, files in os.walk(SRC):
        for fn in files:
            if not fn.endswith('.vue'):
                continue
            fp = os.path.join(dirpath, fn)
            try:
                with open(fp, 'r', encoding='utf-8') as f:
                    txt = f.read()
            except Exception:
                continue
            if 'useEscapeDismiss' in txt:
                continue
            ov = OVERLAY_RE.findall(txt)
            if not ov:
                continue
            if not CLOSE_RE.search(txt):
                continue
            hits.append({
                'file': os.path.relpath(fp, ROOT).replace('\\', '/'),
                'overlay': len(ov),
                'lines': txt.count('\n') + 1,
                'state': 'dirty' if os.path.normpath(fp) in dirty else 'clean',
            })
    hits.sort(key=lambda h: (h['state'] != 'clean', -h['lines']))
    clean = [h for h in hits if h['state'] == 'clean']
    dirty_h = [h for h in hits if h['state'] == 'dirty']
    print(json.dumps({'clean_count': len(clean), 'dirty_count': len(dirty_h),
                      'clean': clean, 'dirty': [h['file'] for h in dirty_h]},
                     ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
