<template>
  <section class="sel-panel" aria-label="回响闭环">
    <div class="hf-panel-head sel-head">
      <div class="sel-head-left">
        <span class="hf-panel-title sel-title">回响闭环</span>
        <span class="hf-panel-sub sel-sub">锻炉印记 · 更漏日志 · 留光目标，三房呼应</span>
      </div>
      <button
        class="sel-toggle"
        :class="{ 'sel-toggle--on': loop.enabled.value }"
        role="switch"
        :aria-checked="loop.enabled.value ? 'true' : 'false'"
        @click="onToggle"
      >{{ loop.enabled.value ? '已开启' : '已关闭' }}</button>
    </div>

    <p v-if="!loop.enabled.value" class="sel-off-hint">
      开启后呈现印记、日志基调与未达成目标之间的本地关联。默认关闭，不影响原有功能。
    </p>

    <template v-else>
      <div class="sel-action">
        <button class="hf-btn" @click="onRefresh">重新分析</button>
        <span class="sel-tip">只呈现本地数据的关联提示，不做心理判断</span>
      </div>

      <template v-if="loop.summary.value">
        <div class="sel-overall">
          <span class="sel-overall-value">{{ loop.summary.value.overall }}</span>
          <span class="sel-overall-label">三房关联度</span>
          <span class="sel-overall-sum">{{ loop.summary.value.summary }}</span>
        </div>

        <div class="sel-dims">
          <div
            v-for="d in loop.summary.value.dimensions"
            :key="d.key"
            class="sel-dim"
            :class="'sel-dim--' + d.level"
          >
            <div class="sel-dim-top">
              <span class="sel-dim-label">{{ d.label }}</span>
              <span class="sel-dim-score">{{ d.score }}</span>
            </div>
            <div class="sel-dim-bar"><span class="sel-dim-fill" :style="{ width: d.score + '%' }"></span></div>
            <p class="sel-dim-detail">{{ d.detail }}</p>
          </div>
        </div>

        <div class="sel-block">
          <h3 class="sel-block-title">印记 ↔ 日志 ↔ 目标</h3>
          <div v-for="l in loop.summary.value.links" :key="l.id" class="sel-row">
            <div class="sel-row-body">
              <span class="sel-row-title">{{ l.markText }} → {{ l.goalTitle }}</span>
              <p class="sel-row-detail">{{ l.worklogText }}（{{ l.worklogMood }}）· {{ l.reason }}</p>
            </div>
            <router-link :to="l.to" class="sel-link">去目标 →</router-link>
          </div>
          <p v-if="!loop.summary.value.links.length" class="sel-none">暂无三房呼应，先记一条日志或目标试试</p>
        </div>
      </template>
      <p v-else class="sel-empty">暂无分析结果，点「重新分析」生成。</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useScarEchoLoop } from '../modules/scar/scar-echo-loop'

const loop = useScarEchoLoop()

function onToggle(): void {
  loop.toggleEnabled()
  if (loop.enabled.value) loop.refresh()
}

function onRefresh(): void {
  loop.refresh()
}

onMounted(() => {
  if (loop.enabled.value) loop.refresh()
})
</script>

<style scoped>
.sel-panel {
  border: 1px solid var(--color-border-tertiary);
  border-radius: var(--border-radius-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin: 20px 0;
  background: var(--color-background-secondary);
}
.sel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.sel-head-left { display: flex; flex-direction: column; gap: 3px; }
.sel-title { font-size: 15px; font-weight: 500; color: var(--color-text-primary); }
.sel-sub { font-size: 12px; color: var(--color-text-secondary); }
.sel-toggle {
  border: 1px solid var(--color-border-secondary); border-radius: 999px; background: transparent;
  color: var(--color-text-secondary); font-size: 12px; padding: 5px 14px;
  cursor: pointer; white-space: nowrap;
}
.sel-toggle--on { border-color: var(--color-text-success); color: var(--color-text-success); }
.sel-off-hint { font-size: 13px; color: var(--color-text-secondary); line-height: 1.6; margin: 14px 0 0; }
.sel-action { display: flex; align-items: center; gap: 12px; margin: 16px 0; flex-wrap: wrap; }
.sel-btn {
  border: 1px solid var(--color-border-secondary); border-radius: var(--border-radius-md);
  background: transparent; color: var(--color-text-primary); font-size: 13px;
  padding: 6px 16px; cursor: pointer;
}
.sel-tip { font-size: 11px; color: var(--color-text-tertiary); }
.sel-overall { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; padding: 12px 0; border-top: 1px solid var(--color-border-tertiary); }
.sel-overall-value { font-size: 28px; font-weight: 500; color: var(--color-text-primary); line-height: 1; }
.sel-overall-label { font-size: 12px; color: var(--color-text-secondary); }
.sel-overall-sum { font-size: 13px; color: var(--color-text-primary); margin-left: auto; }
.sel-dims { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 8px 0 18px; }
.sel-dim { border: 1px solid var(--color-border-tertiary); border-radius: var(--border-radius-md); padding: 12px; }
.sel-dim-top { display: flex; justify-content: space-between; align-items: center; }
.sel-dim-label { font-size: 13px; color: var(--color-text-primary); }
.sel-dim-score { font-size: 15px; font-weight: 500; color: var(--color-text-secondary); }
.sel-dim--low .sel-dim-score { color: var(--color-text-danger); }
.sel-dim-bar { height: 5px; border-radius: 3px; background: var(--color-background-tertiary); margin: 8px 0; overflow: hidden; }
.sel-dim-fill { display: block; height: 100%; border-radius: 3px; background: var(--color-text-success); }
.sel-dim--low .sel-dim-fill { background: var(--color-text-danger); }
.sel-dim--medium .sel-dim-fill { background: var(--color-text-warning); }
.sel-dim-detail { font-size: 12px; color: var(--color-text-secondary); line-height: 1.5; margin: 0; }
.sel-block-title { font-size: 14px; font-weight: 500; color: var(--color-text-primary); margin: 0 0 10px; }
.sel-row { display: flex; gap: 12px; padding: 12px 0; border-top: 1px solid var(--color-border-tertiary); }
.sel-row-body { flex: 1; display: flex; flex-direction: column; gap: 4px; }
.sel-row-title { font-size: 13px; font-weight: 500; color: var(--color-text-primary); }
.sel-row-detail { font-size: 12px; color: var(--color-text-secondary); margin: 0; line-height: 1.5; }
.sel-link { font-size: 12px; color: var(--accent-text); white-space: nowrap; align-self: center; }
.sel-none, .sel-empty { font-size: 12px; color: var(--color-text-secondary); margin: 10px 0 0; }

@media (max-width: 640px) {
  .sel-dims { grid-template-columns: 1fr; }
  .sel-overall-sum { margin-left: 0; width: 100%; }
}
</style>
