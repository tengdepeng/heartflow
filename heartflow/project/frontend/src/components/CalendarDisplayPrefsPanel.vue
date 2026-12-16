<script setup lang="ts">
// ============================================================
// 时间线 · 日历显示偏好面板（INCR-503）
// 借鉴 96 APK「万年日历」显示开关矩阵：每周首日 / 固定六行 /
// 时长条 / 数字加粗 / 数字背景 / 今日徽章 / 紧凑密度。
// 全部开关即时写入 hf:calendar_prefs，右侧迷你月历实时预览。
// 纯本地、零网络。
// ============================================================
import { computed } from 'vue'
import { useCalendarPrefs } from '../modules/calendar-prefs/calendar-prefs'
import { weekHeadersFor, buildMonthGrid } from '../modules/calendar-prefs/calendar-prefs'
import { getLocalDateKey } from '../utils/time'
import { useNow } from '../utils/clock'

const { prefs, setPref, reset } = useCalendarPrefs()

const weekdays = computed(() => weekHeadersFor(prefs.value.weekStart))

const now = useNow()

const previewGrid = computed(() => {
  const d = now.value
  return buildMonthGrid(d.getFullYear(), d.getMonth(), prefs.value.weekStart, prefs.value.sixRow)
})

const todayKey = computed(() => getLocalDateKey(now.value))

function isToday(d: Date): boolean {
  return getLocalDateKey(d) === todayKey.value
}

interface ToggleItem {
  key: 'sixRow' | 'showFocusBar' | 'boldNumber' | 'numberBackground' | 'showTodayBadge' | 'compact'
  label: string
  desc: string
}

const TOGGLES: ToggleItem[] = [
  { key: 'sixRow', label: '固定六行', desc: '全月补齐 42 格，切换月份高度不跳动' },
  { key: 'showFocusBar', label: '专注时长条', desc: '每日底部显示专注时长比例条' },
  { key: 'boldNumber', label: '日期加粗', desc: '日期数字加粗显示' },
  { key: 'numberBackground', label: '数字背景', desc: '为日期数字添加底色圆点' },
  { key: 'showTodayBadge', label: '「今天」徽章', desc: '当前月份标题旁显示今天标识' },
  { key: 'compact', label: '紧凑密度', desc: '压缩行高，同屏显示更多内容' },
]
</script>

<template>
  <section class="calp-panel">
    <header class="hf-panel-head calp-head">
      <span class="calp-kicker">时间线 · 日历</span>
      <h4 class="hf-panel-title calp-title">日历显示偏好</h4>
      <p class="hf-panel-sub calp-sub">开关即时生效并记忆，右侧为实时预览</p>
    </header>

    <div class="calp-body">
      <div class="calp-controls">
        <div class="calp-field">
          <span class="calp-field-label">每周首日</span>
          <div class="calp-seg" role="group" aria-label="每周首日">
            <button
              class="calp-seg-btn"
              :class="{ 'is-active': prefs.weekStart === 0 }"
              type="button"
              @click="setPref('weekStart', 0)"
            >周日开头</button>
            <button
              class="calp-seg-btn"
              :class="{ 'is-active': prefs.weekStart === 1 }"
              type="button"
              @click="setPref('weekStart', 1)"
            >周一开头</button>
          </div>
        </div>

        <div
          v-for="t in TOGGLES"
          :key="t.key"
          class="calp-toggle"
          role="switch"
          :aria-checked="prefs[t.key]"
          :tabindex="0"
          @click="setPref(t.key, !prefs[t.key])"
          @keydown.enter.prevent="setPref(t.key, !prefs[t.key])"
          @keydown.space.prevent="setPref(t.key, !prefs[t.key])"
        >
          <div class="calp-toggle-text">
            <span class="calp-toggle-label">{{ t.label }}</span>
            <span class="calp-toggle-desc">{{ t.desc }}</span>
          </div>
          <span class="calp-switch" :class="{ 'is-on': prefs[t.key] }"><i /></span>
        </div>
      </div>

      <div class="calp-preview" :class="{ 'is-compact': prefs.compact }">
        <div class="calp-preview-head">
          <span
            v-for="(w, i) in weekdays"
            :key="w.luminary + i"
            class="calp-preview-wd"
            :aria-label="`${w.luminary} ${w.weekday}`"
            :title="`${w.luminary} ${w.weekday}`"
          >{{ w.short }}</span>
        </div>
        <div class="calp-preview-grid">
          <div
            v-for="(c, i) in previewGrid"
            :key="i"
            class="calp-preview-cell"
            :class="{ 'is-other': !c.isCurrentMonth, 'is-today': isToday(c.date) }"
          >
            <span
              class="calp-preview-num"
              :class="{ 'is-bold': prefs.boldNumber, 'is-bg': prefs.numberBackground }"
            >{{ c.date.getDate() }}</span>
            <span v-if="prefs.showFocusBar && c.isCurrentMonth && c.date.getDate() % 5 === 0" class="calp-preview-bar" />
          </div>
        </div>
      </div>
    </div>

    <div class="calp-foot">
      <span class="calp-hint">偏好仅保存在本地，不上传云端</span>
      <button class="calp-reset" type="button" @click="reset">恢复默认</button>
    </div>
  </section>
</template>

<style scoped>
.calp-panel {
  padding: var(--hf-s-md) var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--bg-card-rgb), 0.45);
}

.calp-head { margin-bottom: var(--hf-s-md); }
.calp-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.14em; color: rgba(var(--accent-rgb), 0.85); }
.calp-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--accent); letter-spacing: 1px; }
.calp-sub { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.42); }

.calp-body {
  display: grid;
  grid-template-columns: 1fr minmax(180px, 220px);
  gap: var(--hf-s-lg);
  align-items: start;
}

.calp-controls { display: flex; flex-direction: column; gap: var(--hf-s-sm); }

.calp-field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.12);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.calp-field-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-primary); }

.calp-seg {
  display: flex;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xxs);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.2);
}
.calp-seg-btn {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.6);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.calp-seg-btn.is-active {
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent);
  font-weight: var(--hf-fw-semibold);
}

.calp-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(0, 0, 0, 0.12);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  cursor: pointer;
  transition: border-color var(--hf-motion-md), background var(--hf-motion-md);
}
.calp-toggle:hover { border-color: rgba(var(--accent-rgb), 0.28); }
.calp-toggle:focus-visible { outline: 2px solid rgba(var(--accent-rgb), 0.4); outline-offset: 1px; }

.calp-toggle-text { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.calp-toggle-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-primary); }
.calp-toggle-desc { font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.42); }

.calp-switch {
  flex-shrink: 0;
  width: 34px;
  height: 18px;
  border-radius: var(--hf-r-sm);
  background: rgba(var(--text-primary-rgb), 0.16);
  position: relative;
  transition: background var(--hf-motion-md);
}
.calp-switch i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: rgb(var(--hf-ink-gray-255-255-255-rgb));
  transition: transform var(--hf-motion-md);
}
.calp-switch.is-on { background: rgba(var(--accent-rgb), 0.7); }
.calp-switch.is-on i { transform: translateX(16px); }

.calp-preview {
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(0, 0, 0, 0.14);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}

.calp-preview-head {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  margin-bottom: var(--hf-s-xs);
}
.calp-preview-wd { text-align: center; font-size: var(--hf-f-micro); color: rgba(var(--text-primary-rgb), 0.4); }

.calp-preview-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xxs);
}
.calp-preview-cell {
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xxs);
  border-radius: var(--hf-r-xs);
}
.calp-preview.is-compact .calp-preview-cell { aspect-ratio: 1.6; }
.calp-preview-cell.is-other { opacity: 0.22; }
.calp-preview-cell.is-today { background: rgba(var(--accent-rgb), 0.1); }

.calp-preview-num {
  font-size: var(--hf-f-micro);
  line-height: 1;
  color: rgba(var(--text-primary-rgb), 0.7);
  width: 14px;
  height: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}
.calp-preview-num.is-bold { font-weight: var(--hf-fw-bold); }
.calp-preview-num.is-bg { background: rgba(var(--accent-rgb), 0.16); }
.calp-preview-cell.is-today .calp-preview-num { color: var(--accent); font-weight: var(--hf-fw-bold); }

.calp-preview-bar {
  width: 60%;
  height: 2px;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, var(--accent), rgba(var(--accent-rgb), 0.4));
}

.calp-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}
.calp-hint { font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.4); }
.calp-reset {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--text-primary-rgb), 0.8);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.calp-reset:hover { border-color: rgba(var(--accent-rgb), 0.34); }

@media (max-width: 520px) {
  .calp-body { grid-template-columns: 1fr; }
}
</style>
