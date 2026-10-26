# -*- coding: utf-8 -*-
"""第九批-A：给仍为 CLEAN 的 3 个目标文件插入 [data-bg="light"] 浅底收编段。

口径说明（与前八批不同，原因见给 team-lead 的汇报）：
  本批按「渲染像素真值背景」验算，而非 v5 探针的合成背景。
  v5 的 gradLightest() 跳过半透明渐变，且不计页面级压暗层 ⇒ 浅底主题下
  它把真实为 rgb(145,144,145) 的底当成 rgb(245,243,238)，系统性偏乐观。
  仲裁基准：一个本就合格的深色标题（.rp-block-title）渲染实测仅 6.58:1
  （v5 会报 ~15）⇒ 像素才是用户看到的值。

分档：
  · 真底 140~155  ⇒ 最深墨 rgb(var(--hf-ink-white-rgb))（浅底取值 rgb(31,27,22)）→ 5.3~5.5
  · 真底 116~121  ⇒ 恒白通道 rgb(var(--hf-white-rgb))（深墨会劣化，见 Letters 注释）

安全：
  · 只在 [data-bg="light"] 段内 ⇒ 深底主题逐字节不变；
  · 选择器一律带前导 `.`（裸写法是类型选择器，永不命中）；
  · 沿用文件原行尾（仓库 .gitattributes 为 `* text=auto eol=lf`）；
  · 全部走 --hf-* 令牌。
"""
import io
import os
import sys

BASE = r'E:/Heartflow/heartflow/project/frontend/src'
HEAD = '/* W2 第九批-A：浅底主题对比度收编（深底渲染逐字节不变）'

BLOCKS = {
    'components/bag/BagOrganizePanel.vue': (
        HEAD + """
   真值背景：浅底主题下本面板真实渲染底为 rgb(146,145,146)（v5 探针按页面底 245 计，
   未计入页面级压暗层 ⇒ 本段按渲染像素真值验算）。
   原 #e8ece4 / #c46a5a / #8a9a7a 在此底上仅 1.08~3.73:1；金/苔一类有色墨通道
   在该底上也只有 2.6~3.8:1 ⇒ 统一收编到最深墨 rgb(31,27,22)，得 5.38~5.45:1。 */""",
        [
            ('bop-stat-num', '统计数字', 'color: rgb(var(--hf-ink-white-rgb));', None, '1.08 → 5.45:1'),
            ('bop-rule-name', '规则名', 'color: rgb(var(--hf-ink-white-rgb));', None, '1.18 → 5.45:1'),
            ('bop-btn', '按钮基类', 'color: rgb(var(--hf-ink-white-rgb));', None, '→ 5.38:1'),
            ('bop-btn.danger', '危险按钮（原 #c46a5a）', 'color: rgb(var(--hf-ink-white-rgb));', None, '3.73 → 5.38:1'),
            ('bop-suggest-sev', '建议严重度（原 #8a9a7a）', 'color: rgb(var(--hf-ink-white-rgb));', None, '2.46 → 5.38:1'),
        ],
    ),
    'components/PhotoDiaryPanel.vue': (
        HEAD + """
   真值背景：统计格区 rgb(145,143,145) ⇒ 取最深墨 5.33:1；
   块标签/提示区 rgb(121,121,126) 属「中间灰」，深墨 4.03:1、恒白 4.33:1，
   两者均受容器亮度所限到不了 4.5 ⇒ 取不会在浅色区反而变差的深墨（与页面其余深字一致）。 */""",
        [
            ('pd-panel-sub', '面板副标题', 'color: rgb(var(--hf-ink-white-rgb));', None, '2.67 → 5.33:1'),
            ('pd-stat-num', '统计数字', 'color: rgb(var(--hf-ink-white-rgb));', None, '1.07 → 5.33:1'),
            ('pd-stat-label', '统计标签', 'color: rgb(var(--hf-ink-white-rgb));', None, '2.47 → 5.33:1'),
            ('pd-block-label', '块标签（中间灰底）', 'color: rgb(var(--hf-ink-white-rgb));', None, '1.46 → 4.03:1'),
            ('pd-hint', '提示（中间灰底）', 'color: rgb(var(--hf-ink-white-rgb));', None, '1.19 → 4.03:1'),
        ],
    ),
    'components/LettersPanel.vue': (
        HEAD + """
   真值背景：面板区 rgb(150,150,154) ⇒ 取最深墨 5.30:1；
   但 .lt-stat 卡片叠加 rgba(20,26,38,.45) 后真实底降到 rgb(118,119,121)、
   标题区为 rgb(116,117,119)，深墨只有 3.25~3.34:1 —— 比现状 3.58:1 还差 ⇒
   这两处改走恒白通道 --hf-white-rgb（4.48~4.61:1），避免越改越糟。 */""",
        [
            ('lt-panel-title', '面板标题（底 118）', 'color: rgb(var(--hf-white-rgb));', None, '3.58 → 4.52:1'),
            ('lt-panel-sub', '面板副标题（底 116）', 'color: rgb(var(--hf-white-rgb));', None, '2.66 → 4.61:1'),
            ('lt-stat-num', '统计数字（底 118，深墨会劣化 ⇒ 恒白）', 'color: rgb(var(--hf-white-rgb));', None, '3.58 → 4.48:1'),
            ('lt-stat-label', '统计标签（底 118，深墨会劣化 ⇒ 恒白）', 'color: rgb(var(--hf-white-rgb));', None, '2.45 → 4.48:1'),
            ('lt-block-label', '块标签（底 150 ⇒ 深墨）', 'color: rgb(var(--hf-ink-white-rgb));', None, '2.66 → 5.30:1'),
            ('lt-hint', '提示（底 150 ⇒ 深墨）', 'color: rgb(var(--hf-ink-white-rgb));', None, '3.28 → 5.30:1'),
        ],
    ),
}


def detect_eol(raw: bytes) -> str:
    crlf = raw.count(b'\r\n')
    lf = raw.count(b'\n') - crlf
    return '\r\n' if crlf > 0 and lf == 0 else '\n'


def norm_sel(sel: str) -> str:
    """补前导 `.`：裸类名会被解析成类型选择器而永不命中。"""
    s = sel.strip()
    if s.startswith('.') or s.startswith('[') or s.startswith('#'):
        return s
    return '.' + s


def build_lines(eol: str, header: str, rows) -> list:
    out = ['', header]
    for sel, note, color_decl, opacity, effect in rows:
        decls = []
        if color_decl:
            decls.append(color_decl)
        if opacity:
            decls.append('opacity: %s;' % opacity)
        body = ' '.join(decls)
        out.append('[data-bg="light"] %s { %s } /* %s：%s */' % (norm_sel(sel), body, note, effect))
    return out


def main() -> int:
    changed = []
    for rel, (header, rows) in BLOCKS.items():
        path = os.path.join(BASE, rel)
        with io.open(path, 'rb') as f:
            raw = f.read()
        text = raw.decode('utf-8')
        if '[data-bg="light"]' in text:
            print('SKIP（他人已写入浅底段，按铁律 #8 不碰）: %s' % rel)
            continue
        eol = detect_eol(raw)
        idx = text.rfind('</style>')
        if idx < 0:
            print('!! 未找到 </style>：%s' % rel)
            continue
        lines = build_lines(eol, header, rows)
        block = eol.join(lines) + eol
        new = text[:idx] + block + text[idx:]
        with io.open(path, 'wb') as f:
            f.write(new.encode('utf-8'))
        changed.append((rel, len(lines)))
        print('OK %-42s 插入 %d 行（行尾 %s）' % (rel, len(lines), 'CRLF' if eol == '\r\n' else 'LF'))
    print('\n共修改 %d 个文件' % len(changed))
    return 0


if __name__ == '__main__':
    sys.exit(main())
