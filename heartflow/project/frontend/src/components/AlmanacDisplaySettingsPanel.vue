<script setup lang="ts">
// ============================================================
// 超级自定义 · 岁时阁 / 黄历显示项统一开关
//
// 宪法第2条（超级自定义）：这些显示项原本散落在各组件里各自一个 checkbox
//   （AlmanacCalendar 的值宿/纸纹/印章/金书体、AlmanacGlossaryPanel 的术语
//   词典、SolarTermPanel 的节气知识），用户想关掉得逐个房间找、且彼此不同步。
// 本面板把它们收进一处：默认开 / 可关 / 持久化 / 零强制（关闭只是不显示）。
//
// 实现：复用 use-almanac-prefs 的共享 ref + 落 KV，键名与消费组件既有键完全
//   一致 ⇒ **消费组件一行都不用改**（零撞车，也不动并行线程正在改的文件）。
// ⚠️ 生效时机：消费组件挂载时读一次 KV，故改动在**下一次进入对应房间**生效。
// ============================================================
import {
  useAlmanacDisplayPrefs,
  setAlmanacDisplayPref,
  type TAlmanacDisplayKey,
} from '../modules/almanac/use-almanac-prefs'
import { useSettingsPanelFold } from '../modules/settings/use-settings-panel-fold'

const prefs = useAlmanacDisplayPrefs()
// 收纳：默认收起、可展开、开合状态持久化；v-show 保住 6 项 DOM（既有测试契约不变）
const { collapsed, toggleFold } = useSettingsPanelFold('almanac-display')

const ITEMS: { key: TAlmanacDisplayKey; label: string; hint: string }[] = [
  { key: 'mansion', label: '值宿（二十八宿）', hint: '黄历日历中的值宿列；关闭后只隐去该列，干支/七曜等照常' },
  { key: 'texture', label: '纸纹质感', hint: '历面的宣纸纹理底纹（纯视觉）' },
  { key: 'seal', label: '印章标记', hint: '历面角落的朱砂印章（纯视觉）' },
  { key: 'gold', label: '金书体标题', hint: '标题改用金碧体；关闭后回退常规字重' },
  { key: 'glossary', label: '术语词典', hint: '岁时阁的术语词条面板（356 条本地词条）' },
  { key: 'solarTerm', label: '节气知识', hint: '岁时阁的二十四节气知识面板' },
]

function onToggle(key: TAlmanacDisplayKey, e: Event) {
  setAlmanacDisplayPref(key, (e.target as HTMLInputElement).checked)
}
</script>

<template>
  <div class="almanac-display-panel">
    <div class="almanac-display-head">
      <div>
        <h3 class="almanac-display-title">岁时阁 · 黄历显示项</h3>
        <p class="almanac-display-desc" v-show="!collapsed">
          集中开关黄历各显示项，一处改动全局一致。全部默认开启，可随时关闭；关闭只是不显示，不影响任何数据与其它功能。
        </p>
        <p class="almanac-display-summary" v-show="collapsed">6 项显示开关 · 点开查看</p>
      </div>
      <button
        class="almanac-display-fold"
        type="button"
        data-test="almanac-display-fold"
        :aria-expanded="!collapsed"
        aria-label="展开或收起黄历显示项"
        @click="toggleFold"
      >{{ collapsed ? '▶' : '▼' }}</button>
    </div>

    <div v-show="!collapsed" class="almanac-display-body">
    <label v-for="it in ITEMS" :key="it.key" class="almanac-display-toggle">
      <span class="almanac-display-toggle__label">
        {{ it.label }}
        <span class="almanac-display-toggle__hint">{{ it.hint }}</span>
      </span>
      <input
        type="checkbox"
        :checked="prefs[it.key].value"
        :data-test="`almanac-display-toggle-${it.key}`"
        @change="onToggle(it.key, $event)"
      />
    </label>

    <p class="almanac-display-hint">
      说明：这些项由各房间在打开时读取，因此改动会在<strong>下一次进入对应房间</strong>时生效；设置本身立即保存。
    </p>
    </div>
  </div>
</template>

<style scoped>
.almanac-display-panel {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.08));
  border-radius: var(--hf-radius-lg, 14px);
  background: var(--hf-bg-elevated, rgba(255, 255, 255, 0.03));
  padding: var(--hf-s-lg, 18px);
  margin-bottom: var(--hf-s-lg, 18px);
}
.almanac-display-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.almanac-display-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--hf-text, #f0f0f0);
}
.almanac-display-fold {
  flex: none;
  appearance: none;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 44px !important;
  width: 44px !important;
  max-width: 44px !important;
  height: 24px !important;
  min-height: 24px !important;
  max-height: 24px !important;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--hf-accent, #9cc4ff) 30%, transparent);
  background: var(--hf-accent-soft, rgba(120, 160, 220, 0.18));
  color: var(--hf-accent, #9cc4ff);
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
}
.almanac-display-fold:hover { background: color-mix(in srgb, var(--hf-accent, #9cc4ff) 22%, transparent); }
.almanac-display-fold::after { content: ''; position: absolute; inset: -10px -4px; }
.almanac-display-fold:focus-visible { outline: 2px solid var(--hf-accent, #9cc4ff); outline-offset: 2px; }
[data-bg="light"] .almanac-display-fold { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
.almanac-display-summary {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--hf-text-secondary, #d0d0d0);
}
/* 展开态紧凑化：六行说明改小一号、行距收紧，减少设置页上下滑动 */
.almanac-display-body .almanac-display-toggle { margin-top: 9px; }
.almanac-display-body .almanac-display-toggle__hint { line-height: 1.4; }
.almanac-display-body .almanac-display-hint { margin-top: 9px; }
.almanac-display-desc {
  margin: 6px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--hf-text-secondary, #d0d0d0);
}
[data-bg="light"] .almanac-display-desc,
[data-bg="light"] .almanac-display-desc strong,
[data-bg="light"] .almanac-display-summary { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅灰 2.07/灰 3.64→7.96 */
.almanac-display-toggle {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  cursor: pointer;
}
.almanac-display-toggle__label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13.5px;
  color: var(--hf-text, #f0f0f0);
}
.almanac-display-toggle__hint {
  font-size: 11.5px;
  /* W2 第46批：--hf-text-tertiary 全站未定义 ⇒ 恒用回退灰 #7a7a7a，
     该灰深底 4.32（差 0.18）、浅底 3.62，两主题皆不达标。改为显式令牌。 */
  color: var(--w2-almanac-toggle-hint-fg, rgb(165, 165, 165));
}
.almanac-display-toggle input {
  width: 18px;
  height: 18px;
  accent-color: var(--hf-accent, #9cc4ff);
  flex: none;
  cursor: pointer;
}
.almanac-display-hint {
  margin: 12px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--hf-text-tertiary, #7a7a7a);
}
.almanac-display-hint strong { color: #d0d0d0; } /* W2: deep 4.32 -> 10.78; light override below wins */
[data-bg="light"] .almanac-display-hint,
[data-bg="light"] .almanac-display-hint strong { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 灰 3.64→7.96（含 strong 内嵌） */
/* W2 第46批：.almanac-display-toggle__hint 浅底改用深灰 rgb(90,90,90)（实测 6.00）；
   深底 rgb(165,165,165)（实测 7.32）由基础规则控制 ⇒ 深浅互不影响。 */
[data-bg="light"] .almanac-display-toggle__hint {
  --w2-almanac-toggle-hint-fg: rgb(90, 90, 90);
}
</style>
