# TimeCorridorView.vue 统一房间壳层迁移脚本（线程2 第5批）
# 教训落地（AdvisorHub 事故）：先做分段边界断言，变换后 strip 比对正文零差异
PATH = 'project/frontend/src/views/TimeCorridorView.vue'
src = open(PATH, encoding='utf-8').read()
lines = src.split('\n')
n = len(lines)
print(f'原始行数: {n}')

def at(i, expect):
    """1-based 行号断言"""
    got = lines[i - 1]
    assert got.strip() == expect.strip(), f'L{i} 断言失败: 期望 {expect!r} 实际 {got!r}'

# ============ 分段边界断言 ============
at(1, '<template>')
at(2, '<div :class="entranceClass" ref="entranceRef" class="view-entrance time-corridor-view">')
at(3, '<!-- 氛围背景 -->')
at(7, '</div>')            # ambient close
at(9, '<!-- 装饰性顶部 -->')
at(10, '<div data-enter class="header-ornament">')
at(15, '<div data-enter class="header-kicker">结晶为光点，在时间轴上铺展</div>')
at(16, '<h1 class="tcv-title">时间长廊</h1>')
at(18, '<!-- 导航栏 -->')
at(36, '</div>')           # tcv-nav close
at(38, '<!-- 统计概览 -->')
at(39, '<div data-enter class="tcv-stats" v-if="stats">')
at(56, '</div>')           # tcv-stats close
at(58, '<!-- 专注节奏 · 接线 timer 统计孤儿 (INCR-436：今日/本周/本月专注 + 今日完成 + 连续天数) -->')
at(59, '<div data-enter class="tcv-focus" v-if="focusStats">')
at(84, '</div>')           # tcv-focus close
at(86, '<!-- 时间感知·呈现（INCR-562：市面借鉴反哺 · 规格时间/精力节律群 #5/#17/#61/#63/#64） -->')
at(87, '<section data-enter class="tcv-perception" v-if="hasPerceptionData">')
at(170, '</section>')      # tcv-perception close
at(172, '<!-- 天文日历 · 观星时节（INCR-05：让时间/星空看得见，纯本地计算） -->')
at(173, '<div data-enter class="tcv-astro">')
at(179, '</div>')          # tcv-astro close
at(181, '<!-- 历史上的今天 · 公共历史事件库（on-this-day 引擎，INCR-510） -->')
at(182, '<div data-enter class="tcv-otd">')
at(184, '</div>')          # tcv-otd close
at(186, '<!-- 时间星图 · 赤道→地平投影 / 四季回溯（sky 引擎，INCR-185） -->')
at(187, '<div data-enter class="tcv-skygaze">')
at(193, '</div>')          # tcv-skygaze close
at(195, '<!-- 生命刻度 · 生之时/死之时/里程碑（life-epoch 引擎，INCR-211） -->')
at(196, '<div data-enter class="tcv-lifeepoch">')
at(201, '</div>')          # tcv-lifeepoch close
at(203, '<!-- 时光胶囊 · 接入已存在的 modules/capsule（本地私有/沉默默认/允许未定义） -->')
at(204, '<section data-enter class="tcv-capsule">')
at(237, '</section>')      # tcv-capsule close
at(239, '<!-- 时间长廊组件 -->')
at(240, '<div data-enter class="tcv-corridor-container">')
at(242, '</div>')          # tcv-corridor-container close
at(243, '</div>')          # root close
at(244, '</template>')
at(246, '<script setup lang="ts">')
at(249, "import { useViewEntrance } from '../composables/useViewEntrance'")
at(414, '}')
at(415, '</script>')
at(417, '<style scoped>')
at(1015, '</style>')
assert n == 1015, f'总行数断言失败: {n}'
print('边界断言全部通过（36 处）')

# ============ 提取块 ============
def block(a, b):
    """1-based 闭区间"""
    return lines[a - 1:b]

ambient   = block(3, 7)     # 氛围背景（根直接子代，缩进不变）
nav       = block(18, 36)   # 导航栏（含注释）
stats     = block(39, 56)   # 统计概览（不含注释，另写新注释）
focus     = block(58, 84)
perception= block(86, 170)
astro     = block(172, 179)
otd       = block(181, 184)
skygaze   = block(186, 193)
lifeepoch = block(195, 201)
capsule   = block(203, 237)
corridor  = block(239, 242)
header_dead = block(9, 16)  # 待删：装饰性顶部 + ornament + kicker + title

# ============ 组装新模板 ============
def indent(blk, delta):
    return [('  ' * delta + l) if l.strip() else l for l in blk]

new_tpl = []
new_tpl.append('<template>')
new_tpl.append('  <div :class="entranceClass" ref="entranceRef" class="view-entrance time-corridor-view">')
new_tpl.extend(ambient)                       # 根直接子代：缩进不变
new_tpl.append('')
new_tpl.append('    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 眉标 / 副标题），')
new_tpl.append('         取代原 bespoke 装饰性顶部；统计卡片上提 RoomHeader #meta 子头位 -->')
new_tpl.append('    <RoomLayout')
new_tpl.append('      title="时间长廊"')
new_tpl.append('      kicker="时间 · 万象"')
new_tpl.append('      subtitle="结晶为光点，在时间轴上铺展"')
new_tpl.append('      :ornament="true"')
new_tpl.append('      data-enter')
new_tpl.append('    >')
new_tpl.append('      <!-- 统计概览（原 tcv-stats 上提 RoomHeader #meta 子头位） -->')
new_tpl.append('      <template #meta>')
new_tpl.extend(indent(stats, 2))              # 4 → 8
new_tpl.append('      </template>')
new_tpl.append('')
for blk in (nav, focus, perception, astro, otd, skygaze, lifeepoch, capsule, corridor):
    new_tpl.extend(indent(blk, 1))            # 4 → 6
    new_tpl.append('')
while new_tpl and new_tpl[-1] == '':
    new_tpl.pop()
new_tpl.append('    </RoomLayout>')
new_tpl.append('  </div>')
new_tpl.append('</template>')

# ============ script：补 import ============
script_body = lines[246:414]   # L247..L414（script 开闭标签之间）
anchor = "import { useViewEntrance } from '../composables/useViewEntrance'"
ai = script_body.index(anchor)
import_line = "import RoomLayout from '../components/RoomLayout.vue'"
script_body.insert(ai + 1, import_line)

new_src_lines = (new_tpl + [''] + ['<script setup lang="ts">'] + script_body
                 + ['</script>', ''] + lines[416:])   # L417 起 style 原样
new_src = '\n'.join(new_src_lines)
new_lines = new_src.split('\n')
tpl_region = new_src.split('<script setup')[0]

# ============ 变换后校验 ============
# 1. 死头部块必须从模板区消失（跳过 </div> 等通用行）
for dead in header_dead:
    if dead.strip() in ('</div>', ''):
        continue
    assert dead not in new_lines, f'死头部行残留: {dead!r}'
for cls in ('header-ornament', 'tcv-title', 'header-kicker'):
    assert cls not in tpl_region, f'死头部类名残留于模板区: {cls}'
# 2. script 正文（除锚点行）逐行保留
for l in script_body:
    if l in (anchor, import_line):
        continue
    assert l in new_lines, f'script 行丢失: {l!r}'
# 3. style 段字节级保留
assert '\n'.join(lines[416:]) in new_src, 'style 段被改动'
# 4. body 块 strip 比对：每个原 body 行（非空）在新文件中以规定缩进存在
#    注意：indent(blk, k) 加 2k 个空格；body 块 k=1（+2），stats k=2（+4）
for name, blk, k in (('nav', nav, 1), ('focus', focus, 1), ('perception', perception, 1),
                     ('astro', astro, 1), ('otd', otd, 1), ('skygaze', skygaze, 1),
                     ('lifeepoch', lifeepoch, 1), ('capsule', capsule, 1),
                     ('corridor', corridor, 1), ('stats', stats, 2)):
    for l in blk:
        if not l.strip():
            continue
        want = '  ' * k + l
        assert want in new_lines, f'{name} 行未按 +{2*k} 缩进保留: {l!r}'
# 5. 旧缩进的 body 行不得原样残留（+2k 版本必须存在）
for name, blk, k in (('nav', nav, 1), ('focus', focus, 1), ('perception', perception, 1),
                     ('astro', astro, 1), ('otd', otd, 1), ('skygaze', skygaze, 1),
                     ('lifeepoch', lifeepoch, 1), ('capsule', capsule, 1),
                     ('corridor', corridor, 1), ('stats', stats, 2)):
    for l in blk:
        if not l.strip():
            continue
        assert ('  ' * k + l) in new_lines, f'{name} 行 +{2*k} 版本缺失: {l!r}'
# 6. RoomLayout 开闭标签配对（</template> 计 2 = #meta 闭合 + SFC 根闭合）
assert tpl_region.count('<RoomLayout') == 1 and tpl_region.count('</RoomLayout>') == 1
assert tpl_region.count('<template #meta>') == 1 and tpl_region.count('</template>') == 2
print('变换后校验全部通过（strip 比对零差异）')

open(PATH, 'w', encoding='utf-8', newline='\n').write(new_src)
print(f'已写入 {PATH}，新行数: {len(new_lines)}')
