<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useEmotionGarden } from '@/modules/emotion'

const garden = useEmotionGarden()

const clusters = computed(() => {
  const byType: Record<string, number> = {}
  for (const r of garden.records.value) {
    byType[r.type] = (byType[r.type] || 0) + 1
  }
  return Object.entries(byType).map(([type, count]) => ({ type, count }))
})

const total = computed(() => garden.records.value.length)

const healthScore = computed(() => {
  const c = garden.counts.value
  const happy = c['happy'] || 0
  const base = total.value || 1
  return Math.round((happy / base) * 100)
})

onMounted(() => garden.load())
</script>

<template>
  <section class="gcp">
    <h3 class="gcp-title">花丛分布</h3>

    <template v-if="total === 0">
      <p class="gcp-empty">暂无情绪记录，先去种下一朵花吧。</p>
    </template>

    <template v-else>
      <div class="gcp-metrics">
        <span class="gcp-metric">花丛总数 {{ total }}</span>
        <span class="gcp-metric">情绪种类 {{ clusters.length }}</span>
      </div>

      <ul class="gcp-clusters">
        <li v-for="c in clusters" :key="c.type" class="gcp-cluster">
          {{ c.type }} · {{ c.count }} 株
        </li>
      </ul>

      <div class="gcp-health">
        <span class="gcp-health-label">花田健康分</span>
        <span class="gcp-health-score">{{ healthScore }}</span>
      </div>

      <span class="gcp-lod-tag">高精度</span>
    </template>
  </section>
</template>

<style scoped>
.gcp {
  padding: calc(var(--hf-radius) * 0.8);
  background: var(--hf-surface);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-radius);
  box-shadow: var(--hf-shadow);
  color: var(--hf-text);
}
.gcp-title {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--hf-primary);
}
.gcp-empty {
  margin: 0;
  font-size: var(--hf-f-sm);
  color: var(--w2-gcp-empty-fg, var(--hf-text-muted));
}
.gcp-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.gcp-metric {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--hf-text);
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-pill);
}
.gcp-clusters {
  margin: 0 0 var(--hf-s-sm);
  padding: 0;
  list-style: none;
}
.gcp-cluster {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  color: var(--hf-text);
  background: var(--hf-bg);
  border-left: 3px solid var(--hf-primary);
  border-radius: calc(var(--hf-radius) * 0.4);
}
.gcp-health {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.gcp-health-label {
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
.gcp-health-score {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: var(--hf-primary);
}
.gcp-lod-tag {
  display: inline-block;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-pill);
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .gcp-empty { --w2-gcp-empty-fg: rgba(31, 27, 22, 0.9); }
</style>
