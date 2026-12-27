<template>
  <section class="cgl-panel" aria-label="成长闭环">
    <div class="hf-panel-head cgl-head">
      <div class="cgl-head-left">
        <span class="hf-panel-title cgl-title">成长闭环</span>
        <span class="hf-panel-sub cgl-sub">业脉技能 · 经略目标 · 匠庐作品，三房呼应</span>
      </div>
      <button
        class="cgl-toggle"
        :class="{ 'cgl-toggle--on': loop.enabled.value }"
        role="switch"
        :aria-checked="loop.enabled.value ? 'true' : 'false'"
        @click="onToggle"
      >{{ loop.enabled.value ? '已开启' : '已关闭' }}</button>
    </div>

    <p v-if="!loop.enabled.value" class="cgl-off-hint">
      开启后关联技能、目标与作品，呈现已存在的呼应和待补的缺口。默认关闭，不影响原有功能。
    </p>

    <template v-else>
      <div class="cgl-action">
        <button class="hf-btn" @click="onRefresh">重新分析</button>
        <span class="cgl-tip">只呈现本地数据的语义关联，不替你做职业判断</span>
      </div>

      <template v-if="loop.summary.value">
        <div class="cgl-overall">
          <span class="cgl-overall-value">{{ loop.summary.value.alignment }}</span>
          <span class="cgl-overall-label">目标-技能对齐度</span>
          <span class="cgl-overall-sum">{{ loop.summary.value.summary }}</span>
        </div>

        <div class="cgl-counts">
          <span>技能 {{ loop.summary.value.counts.skills }}</span>
          <span>目标 {{ loop.summary.value.counts.goals }}</span>
          <span>作品 {{ loop.summary.value.counts.works }}</span>
          <span>里程碑 {{ loop.summary.value.counts.milestones }}</span>
        </div>

        <div class="cgl-block">
          <h3 class="cgl-block-title">目标 ↔ 技能对齐</h3>
          <div v-for="a in loop.summary.value.aligned" :key="a.id" class="cgl-row">
            <div class="cgl-row-body">
              <span class="cgl-row-title">{{ a.title }}</span>
              <p class="cgl-row-detail">{{ a.detail }}</p>
            </div>
            <router-link :to="a.to" class="cgl-link">查看 →</router-link>
          </div>
          <p v-if="!loop.summary.value.aligned.length" class="cgl-none">暂无对齐记录</p>
        </div>

        <div class="cgl-block">
          <h3 class="cgl-block-title">待补缺口</h3>
          <div v-for="g in loop.summary.value.gaps" :key="g.id" class="cgl-row">
            <div class="cgl-row-body">
              <span class="cgl-row-title">{{ g.title }}</span>
              <p class="cgl-row-detail">{{ g.detail }}</p>
            </div>
            <router-link :to="g.to" class="cgl-link">去目标 →</router-link>
          </div>
          <p v-if="!loop.summary.value.gaps.length" class="cgl-none">暂无缺口</p>
        </div>

        <div class="cgl-block">
          <h3 class="cgl-block-title">真实产出证据</h3>
          <div v-for="e in loop.summary.value.evidence" :key="e.id" class="cgl-row">
            <div class="cgl-row-body">
              <span class="cgl-row-title">{{ e.title }}</span>
              <p class="cgl-row-detail">{{ e.detail }}</p>
            </div>
            <router-link :to="e.to" class="cgl-link">前往 →</router-link>
          </div>
          <p v-if="!loop.summary.value.evidence.length" class="cgl-none">暂无关联作品或里程碑</p>
        </div>
      </template>
      <p v-else class="cgl-empty">暂无分析结果，点「重新分析」生成。</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useCareerGrowthLoop } from '../modules/career/career-growth-loop'

const loop = useCareerGrowthLoop()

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
.cgl-panel {
  border: 1px solid var(--color-border-tertiary);
  border-radius: var(--border-radius-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin: 20px 0;
  background: var(--color-background-secondary);
}
.cgl-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.cgl-head-left { display: flex; flex-direction: column; gap: 3px; }
.cgl-title { font-size: 15px; font-weight: 500; color: var(--color-text-primary); }
.cgl-sub { font-size: 12px; color: var(--color-text-secondary); }
.cgl-toggle {
  border: 1px solid var(--color-border-secondary); border-radius: 999px; background: transparent;
  color: var(--color-text-secondary); font-size: 12px; padding: 5px 14px;
  cursor: pointer; white-space: nowrap;
}
.cgl-toggle--on { border-color: var(--color-text-success); color: var(--color-text-success); }
.cgl-off-hint { font-size: 13px; color: var(--color-text-secondary); line-height: 1.6; margin: 14px 0 0; }
.cgl-action { display: flex; align-items: center; gap: 12px; margin: 16px 0; flex-wrap: wrap; }
.cgl-btn {
  border: 1px solid var(--color-border-secondary); border-radius: var(--border-radius-md);
  background: transparent; color: var(--color-text-primary); font-size: 13px;
  padding: 6px 16px; cursor: pointer;
}
.cgl-tip { font-size: 11px; color: var(--color-text-tertiary); }
.cgl-overall { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; padding: 12px 0; border-top: 1px solid var(--color-border-tertiary); }
.cgl-overall-value { font-size: 28px; font-weight: 500; color: var(--color-text-primary); line-height: 1; }
.cgl-overall-label { font-size: 12px; color: var(--color-text-secondary); }
.cgl-overall-sum { font-size: 13px; color: var(--color-text-primary); margin-left: auto; }
.cgl-counts { display: flex; gap: 16px; flex-wrap: wrap; font-size: 12px; color: var(--color-text-secondary); margin: 4px 0 16px; }
.cgl-block { margin-top: 16px; }
.cgl-block-title { font-size: 14px; font-weight: 500; color: var(--color-text-primary); margin: 0 0 10px; }
.cgl-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--color-border-tertiary); }
.cgl-row-body { flex: 1; display: flex; flex-direction: column; gap: 4px; }
.cgl-row-title { font-size: 13px; color: var(--color-text-primary); }
.cgl-row-detail { font-size: 12px; color: var(--color-text-secondary); margin: 0; line-height: 1.5; }
.cgl-link { font-size: 12px; color: var(--color-text-info); text-decoration: none; white-space: nowrap; }
.cgl-link:hover { text-decoration: underline; }
.cgl-none { font-size: 12px; color: var(--color-text-tertiary); margin: 6px 0; }
.cgl-empty { font-size: 13px; color: var(--color-text-secondary); margin: 16px 0 0; }
@media (max-width: 640px) { .cgl-overall-sum { margin-left: 0; width: 100%; } }
</style>
