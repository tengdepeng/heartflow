<script setup lang="ts">
// ============================================================
// 超级自定义 · 今日历面（跨房联动）总开关
//
// 一处开关管住全部跨房接入点：首页 / 根脉之庭 / 时间回廊 /
// 藏象阁 / 岁时阁 的「今日历面」卡，以及镜我面板顶栏的一行时序。
// 组件级门控 —— 各房间不各设 checkbox，故此处关闭即全局生效。
// ============================================================
import { useAlmanacDayCardEnabled, setAlmanacDayCardEnabled } from '../modules/almanac/use-almanac-prefs'

const enabled = useAlmanacDayCardEnabled()

function onToggle(e: Event) {
  setAlmanacDayCardEnabled((e.target as HTMLInputElement).checked)
}
</script>

<template>
  <div class="almanac-day-panel">
    <div class="almanac-day-head">
      <div>
        <h3 class="almanac-day-title">今日历面（跨房联动）</h3>
        <p class="almanac-day-desc">
          各房间的「今日七曜 · 值宿」小卡：首页、根脉之庭、时间回廊、藏象阁、岁时阁，以及镜我面板顶栏的一行时序。
          数据全部来自本地历法引擎，不联网、不外传。
        </p>
      </div>
      <span class="almanac-day-badge">{{ enabled ? '已开启' : '已关闭' }}</span>
    </div>

    <label class="almanac-day-toggle">
      <span class="almanac-day-toggle__label">
        显示今日历面
        <span class="almanac-day-toggle__hint">关闭后所有房间都不再显示这一片，其余功能与数据不受影响</span>
      </span>
      <input type="checkbox" :checked="enabled" data-test="almanac-day-toggle" @change="onToggle" />
    </label>

    <p class="almanac-day-hint">
      只呈现历法事实（当日七曜与值宿名），不作吉凶判断。卡内「两派对照」可展开查看两派宿值排布规则的差异。
    </p>
  </div>
</template>

<style scoped>
.almanac-day-panel {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.08));
  border-radius: var(--hf-radius-lg, 14px);
  background: var(--hf-bg-elevated, rgba(255, 255, 255, 0.03));
  padding: var(--hf-s-lg, 18px);
  margin-bottom: var(--hf-s-lg, 18px);
}
.almanac-day-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.almanac-day-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--hf-text, #f0f0f0);
}
.almanac-day-desc {
  margin: 6px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--hf-text-secondary, #aaaaaa);
}
.almanac-day-badge {
  flex: none;
  font-size: 11px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--hf-accent-soft, rgba(120, 160, 220, 0.18));
  color: var(--hf-accent, #9cc4ff);
  white-space: nowrap;
}
.almanac-day-toggle {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  cursor: pointer;
}
.almanac-day-toggle__label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13.5px;
  color: var(--hf-text, #f0f0f0);
}
.almanac-day-toggle__hint {
  font-size: 11.5px;
  color: var(--hf-text-tertiary, #888888); /* W2: fallback #7a7a7a 4.32 on deep -> #888888; light override below */
}
.almanac-day-toggle input {
  width: 18px;
  height: 18px;
  accent-color: var(--hf-accent, #9cc4ff);
  flex: none;
  cursor: pointer;
}
.almanac-day-hint {
  margin: 12px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--hf-text-tertiary, #888888); /* W2: fallback #7a7a7a 4.32 -> #888888; light override below */
}
[data-bg="light"] .almanac-day-badge { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅蓝徽章 1.36→7.11 */
[data-bg="light"] .almanac-day-toggle__hint,
[data-bg="light"] .almanac-day-hint { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 灰 3.64→7.96 */
</style>
