# -*- coding: utf-8 -*-
"""第九批收口：MIXED 文件（我方 + 并行执行体「第九批-A」同文件）用 hunk 级暂存。
做法：以 HEAD 版本为基底，只应用我方编辑，写回索引（update-index），
      绕开 CRLF 补丁匹配问题，且不碰工作区里他人的改动。
"""
import subprocess, io, os, sys

REPO = 'E:/Heartflow'
RELPREFIX = 'heartflow/project/frontend/'
INK = 'rgb(var(--hf-ink-%s-rgb))'

MIXED = {
    'src/components/LettersPanel.vue': [
        (135, '#dce4f0', INK % 'azure-220-228-240'),
        (139, '#8a97ad', INK % 'azure-138-151-173'),
        (145, '#8a97ad', INK % 'azure-138-151-173'),
        (164, '#dce4f0', INK % 'azure-220-228-240'),
        (169, '#8a97ad', INK % 'azure-138-151-173'),
        (280, '#7a879c', INK % 'azure-122-135-156'),
    ],
    'src/components/PhotoDiaryPanel.vue': [
        (1665, '#8a97ad', INK % 'azure-138-151-173'),
        (1671, '#8a97ad', INK % 'azure-138-151-173'),
        (1696, '#dce4f0', INK % 'azure-220-228-240'),
        (1701, '#8a97ad', INK % 'azure-138-151-173'),
        (1945, '#7a879c', INK % 'azure-122-135-156'),
    ],
    'src/components/bag/BagOrganizePanel.vue': [
        (221, 'var(--text, #e8ece4)', INK % 'warm-232-236-228'),
        (263, '#c46a5a', INK % 'warm-196-106-90'),
        (296, 'var(--text, #e8ece4)', INK % 'warm-232-236-228'),
        (336, '#8a9a7a', INK % 'moss-138-154-122'),
    ],
}


def git(args, **kw):
    return subprocess.run(['git', '-C', REPO] + args, capture_output=True, **kw)


fail = 0
for rel, edits in MIXED.items():
    g = RELPREFIX + rel
    r = git(['show', 'HEAD:' + g])
    if r.returncode != 0:
        print('FAIL show', g, r.stderr.decode()[:200])
        fail += 1
        continue
    lines = r.stdout.decode('utf-8').split('\n')
    for ln, old, new in edits:
        i = ln - 1
        if i >= len(lines) or old not in lines[i]:
            print('MISS %s:%d old=%r actual=%r' % (rel, ln, old, lines[i] if i < len(lines) else '<EOF>'))
            fail += 1
            continue
        lines[i] = lines[i].replace(old, new)
    content = '\n'.join(lines)
    tmp = os.path.join(os.environ.get('TEMP', '/tmp'), '_w2_b9_' + os.path.basename(rel))
    with io.open(tmp, 'w', encoding='utf-8', newline='') as f:
        f.write(content)
    h = git(['hash-object', '-w', '--path', g, '--', tmp])
    if h.returncode != 0:
        print('FAIL hash-object', rel, h.stderr.decode()[:200])
        fail += 1
        continue
    sha = h.stdout.decode().strip()
    u = git(['update-index', '--cacheinfo', '100644,%s,%s' % (sha, g)])
    if u.returncode != 0:
        print('FAIL update-index', rel, u.stderr.decode()[:200])
        fail += 1
        continue
    print('STAGED(hunk) %s  sha=%s  edits=%d' % (rel, sha[:10], len(edits)))

sys.exit(1 if fail else 0)
