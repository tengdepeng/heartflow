# EmotionGarden.vue 统一房间壳层迁移脚本（线程2 第6批）
# 结构：RoomHeader（无默认槽，全部内容塞 #meta）→ RoomLayout（#meta 仅留概览+统计，
#       其余进默认槽）；CSS 头部类改 :deep 重定向 + 壳层抬升/伸缩链/居中零 gap 规则
PATH = 'project/frontend/src/views/EmotionGarden.vue'
src = open(PATH, encoding='utf-8').read()
lines = src.split('\n')
n = len(lines)
print(f'原始行数: {n}')

def at(i, expect):
    got = lines[i - 1]
    assert got.strip() == expect.strip(), f'L{i} 断言失败: 期望 {expect!r} 实际 {got!r}'

# ============ 分段边界断言 ============
at(1, '<template>')
at(2, '<div ref="entranceRef" class="view-entrance emotion-garden" :class="[entranceClass, ambientClass]">')
at(89, '<RoomHeader')
at(90, 'class="garden-room-header"')
at(110, '<template #meta>')
at(111, '<div class="garden-overview">')
at(117, '</div>')                       # overview close
at(119, '<!-- 安全岛光路（蓝图心理安全机制：持续低落时温和引向圣所，不弹窗不推送） -->')
at(129, '</transition>')                # safety-path close
at(131, '<!-- 关怀提示：连续负面情绪时温和浮现 -->')
at(141, '</transition>')                # emotion-care close
at(143, '<!-- INCR-554：思维陷阱温和提示（保存备注后检测，仅提供换视角，不评判不评分） -->')
at(159, '</transition>')                # thinking-traps close
at(161, '<!-- 统计概览 -->')
at(162, '<section class="stats-section">')
at(181, '</section>')                   # stats-section close
at(183, '<!-- 花园状态面板（接线 useEmotionBridge · 图鉴/健康度/季节/品种，任务①体验闭环） -->')
at(184, '<GardenHealthPanel />')
at(460, '</div>')                       # env-status close
at(461, '</template>')                  # 旧 #meta close（待删）
at(462, '</RoomHeader>')
at(463, '')
at(464, '<!-- 灵犀标记 -->')
at(855, '</template>')
at(857, '<script setup lang="ts">')
at(917, "import RoomHeader from '../components/RoomHeader.vue'")
at(1558, '</script>')
at(1560, '<style scoped>')
at(3988, '</style>')
assert n == 3988, f'总行数断言失败: {n}'   # 3988 行，文件无尾随换行（wc -l 计 3987）
print('边界断言全部通过（32 处）')

# ============ 提取块 ============
def block(a, b):
    return lines[a - 1:b]

A_overview = block(111, 117)   # 概览卡片
B_alerts   = block(119, 159)   # 安全岛/关怀/思维陷阱（迁往默认槽）
C_stats    = block(161, 181)   # 统计概览（留 #meta）
D_rest     = block(183, 460)   # 面板/筛选/选择器/输入/环境/状态（迁往默认槽）

# ============ 组装新模板 ============
new_tpl = []
new_tpl.extend(lines[0:88])            # L1..L88（template 根 + 氛围背景 + RoomHeader 开标签前）
new_tpl.append('    <RoomLayout')      # L89 替换
new_tpl.extend(lines[89:109])          # L90..L109（attrs + #ornament/#kicker/#title 槽 + 概览注释）
new_tpl.append('      <template #meta>')
new_tpl.extend(A_overview)
new_tpl.append('')
new_tpl.extend(C_stats)
new_tpl.append('      </template>')    # #meta 提前闭合（仅概览+统计）
new_tpl.append('')
new_tpl.extend(B_alerts)               # 安全岛/关怀/陷阱 → 默认槽首位
new_tpl.append('')
new_tpl.extend(D_rest)                 # 其余内容 → 默认槽
new_tpl.append('    </RoomLayout>')    # 替换 </RoomHeader>
new_tpl.extend(lines[462:855])         # L463..L855（灵犀标记/garden-floor/</template>）
assert new_tpl[-1] == '</template>'
# script：import 替换（L857 开标签，L858..L1557 正文，L1558 闭标签）
script_body = ['<script setup lang="ts">'] + lines[857:1557] + ['</script>']
old_import = "import RoomHeader from '../components/RoomHeader.vue'"
new_import = "import RoomLayout from '../components/RoomLayout.vue'"
assert old_import in script_body and new_import not in script_body
script_body[script_body.index(old_import)] = new_import

new_src_lines = new_tpl + [''] + script_body + [''] + lines[1559:]   # L1560 起 style 原样
new_src = '\n'.join(new_src_lines)
new_lines = new_src.split('\n')
tpl_region = new_src.split('<script setup')[0]

# ============ 变换后校验 ============
# 1. 标签配对
assert tpl_region.count('<RoomLayout') == 1 and tpl_region.count('</RoomLayout>') == 1
assert '<RoomHeader' not in tpl_region and '</RoomHeader>' not in tpl_region
# </template> = #ornament/#kicker/#title/#meta 四槽 + L672 v-for 模板 + SFC 根 = 6
assert tpl_region.count('</template>') == 6, tpl_region.count('</template>')
# 2. script 正文除 import 行逐行保留
for l in script_body:
    if l in (old_import, new_import):
        continue
    assert l in new_lines, f'script 行丢失: {l!r}'
# 3. style 段字节级保留
assert '\n'.join(lines[1559:]) in new_src, 'style 段被改动'
# 4. 四大块 strip 比对：原样保留（缩进不变，仅位置移动）
for name, blk in (('overview', A_overview), ('alerts', B_alerts), ('stats', C_stats), ('rest', D_rest)):
    for l in blk:
        if not l.strip():
            continue
        assert l in new_lines, f'{name} 行丢失: {l!r}'
# 5. overview/stats 在 #meta 内；alerts/rest 在默认槽（#meta 闭合之后）
meta_start = new_lines.index('      <template #meta>')
meta_end = meta_start + new_lines[meta_start:].index('      </template>')
meta_body = new_lines[meta_start + 1:meta_end]
assert any('garden-overview' in l for l in meta_body)
assert any('stats-section' in l for l in meta_body)
assert not any('safety-path' in l for l in meta_body)
assert not any('GardenHealthPanel' in l for l in meta_body)
after_meta = new_lines[meta_end:]
assert any('safety-path' in l for l in after_meta)
assert any('GardenHealthPanel' in l for l in after_meta)
# 默认槽内容顺序：alerts 在 rest 之前
first_alert = next(i for i, l in enumerate(new_lines) if 'safety-path' in l)
first_rest = next(i for i, l in enumerate(new_lines) if 'GardenHealthPanel' in l)
assert first_alert < first_rest, 'alerts 未排在 rest 之前'
print('变换后校验全部通过（strip 比对零差异 + 槽位分组正确）')

open(PATH, 'w', encoding='utf-8', newline='\n').write(new_src)
print(f'已写入 {PATH}，新行数: {len(new_lines)}')
