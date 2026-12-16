<template>
  <section class="hmr">
    <header class="hf-panel-head hmr-head">
      <h3 class="hf-panel-title hmr-title">⏰ 健康提醒</h3>
      <p class="hf-panel-sub hmr-sub">提醒 · 节律 · 护身</p>
    </header>

    <!-- 三格统计 -->
    <div class="hmr-stats">
      <div class="hmr-stat">
        <span class="hmr-stat-num">{{ stats.enabled }}</span>
        <span class="hmr-stat-label">生效提醒</span>
      </div>
      <div class="hmr-stat">
        <span class="hmr-stat-num">{{ stats.todayTriggered }}</span>
        <span class="hmr-stat-label">今日触发</span>
      </div>
      <div class="hmr-stat">
        <span class="hmr-stat-num">{{ stats.activeNow }}</span>
        <span class="hmr-stat-label">此刻生效</span>
      </div>
    </div>

    <!-- 重置今日计数 -->
    <div class="hmr-toolbar">
      <button class="hmr-reset" @click="reset">🔄 重置今日计数</button>
    </div>

    <!-- 空态 -->
    <div class="hmr-empty" v-if="reminders.length === 0">
      <span>⏰</span>
      <p>暂无健康提醒。初始化后，喝水/活动/拉伸/护眼等提醒会出现在这里。</p>
    </div>

    <!-- 提醒列表 -->
    <div class="hmr-list" v-else>
      <article v-for="r in reminders" :key="r.id" class="hmr-item" :class="{ off: !r.enabled }">
        <div class="hmr-item-head">
          <span class="hmr-item-icon">{{ TYPE_META[r.type]?.icon }}</span>
          <div class="hmr-item-main">
            <span class="hmr-item-title">{{ r.title }}</span>
            <span class="hmr-item-type">{{ TYPE_META[r.type]?.label }}</span>
          </div>
          <button
            class="hmr-toggle"
            :class="{ on: r.enabled }"
            @click="toggle(r.id)"
          >{{ r.enabled ? '启用' : '停用' }}</button>
        </div>
        <p class="hmr-item-msg">{{ r.message }}</p>
        <div class="hmr-item-meta">
          <span>每 {{ r.intervalMinutes }} 分钟</span>
          <span>{{ r.activeHours.start }}–{{ r.activeHours.end }}</span>
          <span>{{ formatDays(r.activeDays) }}</span>
        </div>
        <div class="hmr-item-foot">
          <span class="hmr-item-count">今日触发 <b>{{ r.todayCount }}</b> 次</span>
          <span class="hmr-item-last" v-if="r.lastRemindedAt">上次 {{ shortTime(r.lastRemindedAt) }}</span>
          <button class="hmr-fire" @click="fire(r.id)">🔔 触发一次</button>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useHealthReminders } from '../modules/body/health-dashboard'
import type { HealthReminder } from '../modules/body/health-dashboard'

const {
  reminders,
  initReminders,
  toggleReminder,
  recordReminderSent,
  resetDailyCounts,
  getEnabledReminders,
} = useHealthReminders()

const TYPE_META: Record<HealthReminder['type'], { label: string; icon: string }> = {
  water: { label: '喝水', icon: '💧' },
  move: { label: '活动', icon: '🚶' },
  stretch: { label: '拉伸', icon: '🧘' },
  eye_rest: { label: '护眼', icon: '👀' },
  posture: { label: '姿势', icon: '💪' },
  medication: { label: '用药', icon: '💊' },
  custom: { label: '自定义', icon: '📌' },
}

const WEEKDAY_LABEL = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const stats = computed(() => {
  const enabled = reminders.value.filter((r) => r.enabled).length
  const todayTriggered = reminders.value.reduce((sum, r) => sum + r.todayCount, 0)
  const activeNow = getEnabledReminders().length
  return { enabled, todayTriggered, activeNow }
})

onMounted(() => initReminders())

function toggle(id: string) { toggleReminder(id) }
function fire(id: string) { recordReminderSent(id) }
function reset() { resetDailyCounts() }

function formatDays(days: number[]): string {
  if (days.length === 7) return '每日'
  return days.map((d) => WEEKDAY_LABEL[d]).join('·')
}

function shortTime(iso: string): string {
  const d = new Date(iso)
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
}
</script>

<style scoped>
.hmr {
  margin: var(--hf-s-md) 0;
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: linear-gradient(160deg, rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08), rgba(107, 159, 196, 0.05));
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25);
  border-radius: var(--hf-r-lg);
}
.hmr-head { margin-bottom: var(--hf-s-sm); }
/* W2 第七批：.hmr 面板底为近透明渐变（8%/5%）⇒ 标题实际落在页面底上（深态实测
   bg ≈ rgb(13,13,17)）。原 #1a1a2e 深字深态仅 1.16:1（探针因⏰ emoji 整元素跳过
   而未报——探针盲区，已手算复核）。改主题翻转令牌：深态 #e8e0d8 实测 14.5 /
   浅态 #1f1b16 实测 15.1。 */
.hmr-title { margin: 0 0 var(--hf-s-xs); font-size: var(--hf-f-base); color: var(--text-primary); }
/* W2 第七批：副标题同在页面底上。原 #7a8a9a 浅态 2.92 不达标，#36485c 深态 2.11
   不达标——半程修复两头落空。改 --text-bright：design-tokens 的 secondary/medium 档
   基线（4.9/4.6）以卡片底 #1e1b16 为参照，落到更深的页面底上会跌破 4.5
   （medium 深态仅 4.66、secondary 浅态 4.44）；bright 档深态 7.39 / 浅态 9.01，
   与 SoundscapePanel .scp-volume-label 的「主通道 0.7」等价但取令牌形式。 */
.hmr-sub { margin: 0; font-size: var(--hf-f-xs); color: var(--text-bright); }
.hmr-stats { display: flex; gap: var(--hf-s-sm); margin: var(--hf-s-sm) 0; }
.hmr-stat {
  flex: 1; padding: var(--hf-s-sm); text-align: center; background: var(--hf-overlay-white-12);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2); border-radius: var(--hf-r-md);
}
/* W2 第七批：--hf-overlay-white-12 实为 rgba(255,255,255,0.7) ⇒ 恒浅卡（深态实测
   bg 182 / 浅态 252）。原中明度色系对比不足（stat-num 1.58 / stat-label 1.48 /
   item-type 1.61 / toggle 2.06，浅态亦 2.92~4.06），收敛为加深版，双态均 ≥4.5
   （stat-num 为大字 20px，按 3:1 档 ≥3.7）。 */
.hmr-stat-num { display: block; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-bold); color: #6b4f0c; }
.hmr-stat-label { font-size: var(--hf-f-xs); color: #3a4434; }
.hmr-toolbar { margin: var(--hf-s-sm) 0; }
/* W2 第七批：重置按钮同在页面底上（不在恒浅卡内）。原 #b08a2a 浅态 2.92 不达标；
   加深版 #523b06 深态 1.80 不达标（探针因🔄 emoji 跳过未报）。改 --text-primary
   双主题翻转（深态 14.5 / 浅态 15.1），暖金意图由边框 rgba(240,192,64,0.4) 保留。 */
.hmr-reset {
  padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  border-radius: var(--hf-r-pill); background: transparent; color: var(--text-primary); cursor: pointer;
}
.hmr-reset:hover { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.1); }
/* W2 第七批：空态文案同在页面底上（外层 div 有子元素被探针跳过；内层 <p> 无 emoji，
   若渲染即为实测叶节点——v-if 空态当前数据态未渲染故未报，已手算复核）。
   原 #8a9a7a 浅态不达标、加深版 #3a4434 深态 1.85 不达标。改 --text-bright
   （深态 7.39 / 浅态 9.01，选档理由同 hmr-sub 批注）。 */
.hmr-empty { padding: var(--hf-s-xl); text-align: center; color: var(--text-bright); font-size: var(--hf-f-sm); }
.hmr-empty span { display: block; font-size: var(--hf-f-3xl); margin-bottom: var(--hf-s-xs); }
.hmr-empty p { margin: 0; line-height: 1.6; }
.hmr-item {
  margin: var(--hf-s-sm) 0; padding: var(--hf-s-sm) var(--hf-s-md); background: var(--hf-overlay-white-12);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2); border-radius: var(--hf-r-md);
}
/* W2 第七批：off 态 opacity 稀释与「恒浅卡 + 深墨字」范式根本冲突——卡底
   rgba(255,255,255,0.7) 叠深页得 rgb(182)，元素 opacity α 把整卡拖向深页：0.85 时
   实测卡底 166，item-type 3.25 / toggle 3.02 仍败（α=0.97 时 toggle 也仅 4.38，
   任何保留 opacity 的方案都不行）。⇒ 删除 opacity，改 filter: saturate(0.55)：
   去饱和保 luminance（对比度数学不变），实测 item-type 5.27 / toggle 5.03 /
   item-title 4.88 全过；停用态仍有褪色视觉区分。 */
.hmr-item.off { filter: saturate(0.55); }
.hmr-item-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.hmr-item-icon { font-size: var(--hf-icon-sm); }
.hmr-item-main { display: flex; align-items: center; gap: var(--hf-s-sm); flex: 1; }
.hmr-item-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: #1a1a2e; }
.hmr-item-type {
  font-size: var(--hf-f-xs); color: #523b06; background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill);
}
.hmr-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  border-radius: var(--hf-r-pill); background: transparent; color: #7a2818; cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.hmr-toggle.on { border-color: rgba(90, 184, 160, 0.4); color: #124a30; }
.hmr-item-msg { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: #33455a; }
.hmr-item-meta { display: flex; gap: var(--hf-s-md); flex-wrap: wrap; margin-top: var(--hf-s-xs); font-size: var(--hf-f-xs); color: #3a4434; }
.hmr-item-foot { display: flex; align-items: center; gap: var(--hf-s-md); margin-top: var(--hf-s-sm); font-size: var(--hf-f-xs); color: #3a4434; }
.hmr-item-count b { color: #523b06; }
/* W2 第七批：触发按钮同在恒浅卡内。原 #3d7ea6 中蓝深态 2.16 / 浅态 4.29 双态不达标
   （探针因🔔 emoji 整元素跳过未报——探针盲区，已手算复核）。改深蓝 #1a4762：
   深态卡底 182 实测 4.84 / 浅态 252 实测 9.60；蓝相意图由边框 rgba(107,159,196,0.4) 保留。 */
.hmr-fire {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  margin-left: auto; padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); border: 1px solid rgba(107, 159, 196, 0.4);
  border-radius: var(--hf-r-pill); background: transparent; color: #1a4762; cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.hmr-fire:hover { background: rgba(107, 159, 196, 0.1); }
</style>
