# -*- coding: utf-8 -*-
"""第十九波调研：替代颜色语法形态量化（前三波只收 #RRGGBB 与 rgba() 字面量）。
形态清单：
  1. 8 位 hex #RRGGBBAA / 4 位 #RGBA
  2. hsla() / hsl(... / α)
  3. 现代 rgb(R G B / α) 空格语法
  4. color-mix() / oklch() / lab()
对每个形态：总数、可令牌化子集（基色通道命中既有 -rgb 令牌或实色令牌值）。
"""
import os, re, subprocess, sys
from collections import Counter

ROOT = r'E:/Heartflow/heartflow'
SRC = os.path.join(ROOT, 'project/frontend/src')
TOKENS_CSS = os.path.join(SRC, 'assets', 'design-tokens.css')

# ---------- 令牌值域（复用既有解析） ----------
def parse_tokens():
    src = open(TOKENS_CSS, encoding='utf-8').read()
    root_rgb, light_names, solid_root = {}, set(), {}
    scope = 'other'
    HEX = re.compile(r'#([0-9a-fA-F]{6})\b')
    for line in src.split('\n'):
        t = line.strip()
        if t.startswith('/*') or t.startswith('*'):
            continue
        sel = re.match(r'^([^{}]+?)\s*\{', line)
        if sel:
            s = sel[1].strip()
            if re.search(r'\[data-bg\s*=\s*["\']?light', s, re.I):
                scope = 'light'
            elif re.match(r'^:root\b', s):
                scope = 'root'
            else:
                scope = 'other'
            continue
        m = re.search(r'(--[a-zA-Z0-9_-]+-rgb)\s*:\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*;', line)
        if m:
            trip = (int(m.group(2)), int(m.group(3)), int(m.group(4)))
            if scope == 'root':
                root_rgb.setdefault(m.group(1), trip)
            elif scope == 'light':
                light_names.add(m.group(1))
            continue
        m2 = re.search(r'(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;', line)
        if m2 and scope == 'root':
            h = m2.group(2).lower()
            solid_root.setdefault(m2.group(1),
                                  (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)))
    return root_rgb, light_names, solid_root

ROOT_RGB, LIGHT_NAMES, SOLID_ROOT = parse_tokens()
# 值 -> 令牌名（rgb 通道）
RGB_VAL2TOK = {}
for n, v in ROOT_RGB.items():
    if n in LIGHT_NAMES:
        continue
    RGB_VAL2TOK.setdefault(v, n)
SOLID_VAL2TOK = {}
for n, v in SOLID_ROOT.items():
    SOLID_VAL2TOK.setdefault(v, n)

# ---------- 并发排除 ----------
raw = subprocess.run(['git', 'status', '--porcelain'], cwd='E:/Heartflow',
                     capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
SKIP = set()
for line in raw.split('\n'):
    if len(line) < 4:
        continue
    code, p = line[:2], line[3:].strip().strip('"')
    if code.strip():
        SKIP.add(p)

def iter_files():
    for dp, dn, fns in os.walk(SRC):
        dn[:] = [d for d in dn if d != 'node_modules' and not d.startswith('.') and d != '__tests__']
        for fn in fns:
            if not fn.endswith(('.vue', '.css', '.ts')):
                continue
            p = os.path.join(dp, fn)
            rp = 'heartflow/' + os.path.relpath(p, ROOT).replace(os.sep, '/')
            if rp in SKIP or os.path.basename(p) == 'design-tokens.css':
                continue
            yield p, os.path.relpath(p, SRC).replace(os.sep, '/')

def strip_css(text, is_vue):
    if is_vue:
        text = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', text, re.S))
    return re.sub(r'/\*.*?\*/', '', text, flags=re.S)

# ---------- 形态正则 ----------
HEX8 = re.compile(r'#([0-9a-fA-F]{8})\b')           # #RRGGBBAA
HEX4 = re.compile(r'#([0-9a-fA-F]{4})\b')           # #RGBA
HSL_A = re.compile(r'hsla\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*,\s*([\d.]+)\s*\)', re.I)
HSL_SLASH = re.compile(r'hsl\(\s*[\d.]+(?:deg|rad|turn)?\s+[\d.]+%\s+[\d.]+%\s*/\s*[\d.]+\s*\)', re.I)
RGB_SLASH = re.compile(r'rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*/\s*([\d.]+%?)\s*\)', re.I)
COLORMIX = re.compile(r'color-mix\(', re.I)
OKLCH = re.compile(r'(?:oklch|oklab|lch|lab)\(', re.I)

counts = Counter()
conv = Counter()   # 可令牌化（基色命中令牌值域）
samples = {}
detail_files = {}

def note(kind, rel, line, convertible, snippet=''):
    counts[kind] += 1
    if convertible:
        conv[kind] += 1
    detail_files.setdefault(kind, set()).add(rel)
    samples.setdefault(kind, []).append((rel, line, snippet[:100]))

def hsl_to_rgb(h, s, l):
    h = (h % 360) / 360.0
    s, l = s / 100.0, l / 100.0
    if s == 0:
        v = round(l * 255)
        return (v, v, v)
    def hue2rgb(p, q, t):
        if t < 0: t += 1
        if t > 1: t -= 1
        if t < 1/6: return p + (q - p) * 6 * t
        if t < 1/2: return q
        if t < 2/3: return p + (q - p) * (2/3 - t) * 6
        return p
    q = l * (1 + s) if l < 0.5 else l + s - l * s
    p = 2 * l - q
    return (round(hue2rgb(p, q, h + 1/3) * 255), round(hue2rgb(p, q, h) * 255), round(hue2rgb(p, q, h - 1/3) * 255))

for p, rel in iter_files():
    is_vue = p.endswith('.vue')
    text = open(p, encoding='utf-8', errors='replace').read()
    css = strip_css(text, is_vue)
    for i, ln in enumerate(css.split('\n'), 1):
        for m in HEX8.finditer(ln):
            hx = m.group(1)
            r, g, b = int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16)
            conv_hit = (r, g, b) in RGB_VAL2TOK or (r, g, b) in SOLID_VAL2TOK
            note('hex8', rel, i, conv_hit, m.group(0))
        for m in HEX4.finditer(ln):
            hx = m.group(1)
            r, g, b = int(hx[0]*2, 16), int(hx[1]*2, 16), int(hx[2]*2, 16)
            conv_hit = (r, g, b) in RGB_VAL2TOK or (r, g, b) in SOLID_VAL2TOK
            note('hex4', rel, i, conv_hit, m.group(0))
        for m in HSL_A.finditer(ln):
            rgb = hsl_to_rgb(float(m.group(1)), float(m.group(2)), float(m.group(3)))
            # hsla 的基色即便命中令牌，色相合成后通常不等（舍入差）——标记即可
            note('hsla', rel, i, False, m.group(0))
        if HSL_SLASH.search(ln):
            note('hsl_slash', rel, i, False, HSL_SLASH.search(ln).group(0))
        for m in RGB_SLASH.finditer(ln):
            rgb = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
            conv_hit = rgb in RGB_VAL2TOK
            note('rgb_slash', rel, i, conv_hit, m.group(0))
        for m in COLORMIX.finditer(ln):
            note('colormix', rel, i, False, ln.strip()[:90])
        for m in OKLCH.finditer(ln):
            note('oklch', rel, i, False, m.group(0))

print('=== 替代颜色语法形态量化（clean 文件，他人并发已排除）===')
for kind in ['hex8', 'hex4', 'hsla', 'hsl_slash', 'rgb_slash', 'colormix', 'oklch']:
    n = counts[kind]
    if not n:
        continue
    c = conv[kind]
    print('%-10s 共 %-4d 处 / %d 文件  可令牌化(基色命中既有令牌): %d' %
          (kind, n, len(detail_files[kind]), c))
    for rel, line, snip in samples[kind][:4]:
        print('    %s:%d  %s' % (rel, line, snip))
    if len(samples[kind]) > 4:
        print('    ... 另 %d 处' % (len(samples[kind]) - 4))
if not counts:
    print('（无——前三波的字面量收编已覆盖全部颜色书写形态）')
