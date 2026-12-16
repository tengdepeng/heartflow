<template>
  <section class="dmo-archive" aria-label="意象之镜">
    <!-- 空态（无梦境） -->
    <template v-if="!hasData">
      <div class="hf-panel-head dmo-head">
        <span class="hf-panel-title dmo-title">🪞 意象之镜</span>
        <span class="hf-panel-status dmo-badge dmo-badge-neutral">梦镜未启</span>
      </div>
      <p class="dmo-empty">
        梦乡还空着。记下第一场梦，意象会在这面镜子里显影——水、飞、坠落，都是心绪的倒影。
      </p>
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="hf-panel-head dmo-head">
        <span class="hf-panel-title dmo-title">🪞 意象之镜</span>
        <span class="hf-panel-status dmo-badge dmo-badge-gold">{{ omenCount }} 意象</span>
      </div>

      <!-- 高频意象 -->
      <div class="dmo-block" v-if="freq.length">
        <h3 class="dmo-block-title">高频意象</h3>
        <div class="dmo-omen-chips">
          <span v-for="f in freq" :key="f.omen.id" class="dmo-omen-chip">
            {{ f.omen.emoji }} {{ f.omen.name }}<b>{{ f.count }}</b>
          </span>
        </div>
      </div>

      <!-- 意象回响（近期梦境） -->
      <div class="dmo-block" v-if="echoes.length">
        <h3 class="dmo-block-title">意象回响</h3>
        <div v-for="e in echoes" :key="e.dream.id" class="dmo-echo">
          <div class="dmo-echo-head">
            <span class="dmo-echo-title">{{ e.dream.title || '无题之梦' }}</span>
            <span class="dmo-echo-mood">{{ moodLabel(e.dream.mood) }}</span>
          </div>
          <p class="dmo-echo-prefix">{{ e.prefix }}</p>
          <div class="dmo-echo-omens">
            <span v-for="h in e.hits" :key="h.omen.id" class="dmo-echo-omen">{{ h.omen.emoji }} {{ h.omen.name }}</span>
          </div>
          <p v-for="h in e.hits" :key="h.omen.id" class="dmo-echo-line">
            {{ omenLine(h) }}
            <em class="dmo-echo-prompt">{{ h.omen.prompt }}</em>
          </p>
        </div>
      </div>

      <!-- 温和观照 -->
      <ul v-if="insights.length" class="dmo-insights">
        <li v-for="ins in insights" :key="ins" class="dmo-insight">
          <span class="dmo-insight-mark">✦</span>
          <span class="dmo-insight-text">{{ ins }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useDreamNookStore } from '../stores/dreamNook'
import { omenFrequency, omensOfDream, omenEchoPrefix, omenLine } from '../modules/dream'

const store = useDreamNookStore()

const dreams = computed(() => store.dreams)
const hasData = computed(() => dreams.value.length > 0)

const freq = computed(() => omenFrequency(dreams.value, 5))

const echoes = computed(() =>
  [...dreams.value]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 3)
    .map(dream => ({ dream, hits: omensOfDream(dream), prefix: omenEchoPrefix(dream.mood) }))
    .filter(e => e.hits.length > 0),
)

const omenCount = computed(() => {
  const set = new Set<string>()
  for (const d of dreams.value) {
    for (const h of omensOfDream(d)) set.add(h.omen.id)
  }
  return set.size
})

const insights = computed(() => {
  const list: string[] = []
  if (freq.value.length) {
    const top = freq.value[0]
    list.push(`「${top.omen.name}」是梦里最常显影的意象（${top.count} 次）——它或许在替你反复说同一句话。`)
  } else {
    list.push('这些梦尚未显影出清晰的意象——它们或许更想以情绪的方式被你记住。')
  }
  const multi = echoes.value.find(e => e.hits.length > 1)
  if (multi) {
    list.push(`有一场梦同时映出 ${multi.hits.length} 个意象——它们之间或许藏着隐秘的关联。`)
  }
  if (echoes.value[0]) {
    list.push(echoes.value[0].prefix)
  }
  return list.slice(0, 4)
})

function moodLabel(mood: string): string {
  return store.moodLabel(mood)
}
</script>

<style scoped>
.dmo-archive {
  display: block;
  width: 100%;
  max-width: 640px;
}
.dmo-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.dmo-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  letter-spacing: 0.02em;
}
.dmo-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid;
}
.dmo-badge-gold {
  color: var(--accent-warm, #f0c040);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
}
.dmo-badge-neutral {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--border-light, #3a332a);
  background: transparent;
}
.dmo-empty {
  font-size: var(--hf-f-base);
  line-height: 1.7;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.dmo-block {
  margin-top: var(--hf-s-lg);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-light, #3a332a);
}
.dmo-block-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.06em;
}
.dmo-omen-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.dmo-omen-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  background: color-mix(in srgb, var(--bg-card, #241f18) 55%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.dmo-omen-chip b {
  color: var(--warning);
  font-weight: var(--hf-fw-semibold);
}
.dmo-echo {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 45%, transparent);
  border: 1px solid var(--border-light, #3a332a);
  margin-bottom: var(--hf-s-sm);
}
.dmo-echo-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-xs);
}
.dmo-echo-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.dmo-echo-mood {
  font-size: var(--hf-f-base);
}
.dmo-echo-prefix {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: 0 0 var(--hf-s-xs);
}
.dmo-echo-omens {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-xs);
}
.dmo-echo-omen {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  background: color-mix(in srgb, rgb(var(--hf-ink-moss-138-154-122-rgb)) 10%, transparent);
  border: 1px solid color-mix(in srgb, rgb(var(--hf-ink-moss-138-154-122-rgb)) 35%, transparent);
}
.dmo-echo-line {
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: var(--hf-s-xs) 0 0;
}
.dmo-echo-prompt {
  display: block;
  margin-top: var(--hf-s-xxs);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  font-style: normal;
}
.dmo-insights {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 40%, transparent);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  list-style: none;
}
.dmo-insight {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-primary);
}
.dmo-insight-mark {
  color: var(--warning);
  flex-shrink: 0;
}
</style>
