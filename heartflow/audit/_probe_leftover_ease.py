#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""定位 CLEAN 文件中残留裸 easing 的具体行与成因（第七波漏网之鱼诊断）"""
import os, re

ROOT = r'E:/Heartflow/heartflow'
TARGETS = [
    'components/MirrorSelf.vue', 'components/GlobalDropDrawer.vue', 'assets/popover-unify.css',
    'components/BreathOverlay.vue', 'components/DecisionWheelPanel.vue', 'components/ImmersiveReaderPanel.vue',
    'components/RadialMenuPanel.vue', 'components/ui/BaseProgress.vue', 'modules/canvas/CanvasRoom.vue',
    'modules/canvas/components/CrystalLanding.vue', 'views/EmotionGarden.vue',
]
SRC = os.path.join(ROOT, 'project/frontend/src')
KW = re.compile(r'(?<![A-Za-z0-9_-])(ease-in-out|ease-in|ease-out|ease|linear)(?![A-Za-z0-9_-])')
CB = re.compile(r'cubic-bezier\(')

for rel in TARGETS:
    p = os.path.join(SRC, rel)
    raw = open(p, encoding='utf-8', errors='replace').read()
    if rel.endswith('.vue'):
        # 标注是否落在 <style> 内
        blocks = [(m.start(), m.end(), m.group(1)) for m in re.finditer(r'<style[^>]*>(.*?)</style>', raw, re.S)]
        lines_with_style = []
        for si, (s, e, body) in enumerate(blocks):
            for ln in body.split('\n'):
                lines_with_style.append((si + 1, ln))
        hits = [(si, ln) for si, ln in lines_with_style if KW.search(ln) or CB.search(ln)]
        if not hits:
            # 可能在 <script> 或模板里
            all_lines = raw.split('\n')
            hits = [(0, ln) for ln in all_lines if KW.search(ln) or CB.search(ln)]
            print('\n### %s  ⚠️ 命中在 <style> 之外！' % rel)
            for si, ln in hits:
                print('   L: %s' % ln.strip()[:150])
            continue
        print('\n### %s  (style块 %d 个)' % (rel, len(blocks)))
        for si, ln in hits:
            print('   [style#%d] %s' % (si, ln.strip()[:150]))
    else:
        lines = raw.split('\n')
        print('\n### %s' % rel)
        for i, ln in enumerate(lines, 1):
            if KW.search(ln) or CB.search(ln):
                print('   L%d: %s' % (i, ln.strip()[:150]))
