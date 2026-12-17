<template>
  <section class="rdn-panel" aria-label="年度阅读叙事">
    <div class="hf-panel-head rdn-head">
      <div class="rdn-head-main">
        <span class="hf-panel-title rdn-title">✨ 年度叙事</span>
        <span class="hf-panel-sub rdn-sub">把这一年的阅读讲成一段故事</span>
      </div>
      <div class="rdn-year">
        <button class="rdn-year-btn" type="button" aria-label="上一年" @click="shiftYear(-1)"><UiIcon name="previous" /></button>
        <span class="rdn-year-val">{{ viewYear }}</span>
        <button class="rdn-year-btn" type="button" aria-label="下一年" :disabled="viewYear >= thisYear" @click="shiftYear(1)"><UiIcon name="next" /></button>
      </div>
    </div>

    <p v-if="!narrative.hasData" class="rdn-empty">
      {{ viewYear }} 年还没有阅读记录，翻开一本书，明年的故事就有了开头。
    </p>

    <template v-else>
      <!-- 封面卡 -->
      <div class="rdn-cover">
        <span class="rdn-cover-year">{{ narrative.year }}</span>
        <h3 class="rdn-cover-headline">{{ narrative.headline }}</h3>
        <p class="rdn-cover-overview">{{ narrative.overview }}</p>
      </div>

      <!-- 阅读人格 -->
      <div class="rdn-block">
        <h4 class="rdn-block-title">阅读人格</h4>
        <div class="rdn-persona">
          <span v-for="p in narrative.persona" :key="p.key" class="rdn-persona-chip"
            :title="p.detail">
            <b>{{ p.label }}</b>
            <i>{{ p.detail }}</i>
          </span>
        </div>
      </div>

      <!-- 分季 era -->
      <div class="rdn-block">
        <h4 class="rdn-block-title">分季</h4>
        <div v-if="narrative.eras.length" class="rdn-eras">
          <article v-for="e in narrative.eras" :key="e.id" class="rdn-era">
            <span class="rdn-era-season">{{ e.season }}</span>
            <span class="rdn-era-months">{{ e.months }}</span>
            <p class="rdn-era-highlight">{{ e.highlight }}</p>
            <div class="rdn-era-stats">
              <span>{{ e.minutes }} 分</span>
              <span>{{ e.books }} 本</span>
            </div>
          </article>
        </div>
        <p v-else class="rdn-empty-hint">本年暂无分季数据</p>
      </div>

      <!-- 叙事弧 -->
      <div class="rdn-block">
        <h4 class="rdn-block-title">叙事</h4>
        <ul class="rdn-highlights">
          <li v-for="(h, i) in narrative.highlights" :key="i">{{ h }}</li>
        </ul>
        <p class="rdn-discovery">{{ narrative.discovery }}</p>
      </div>

      <div class="rdn-foot">
        <button class="hf-btn" type="button" @click="onCopy">复制叙事</button>
        <span v-if="copied" class="rdn-copied">已复制到剪贴板</span>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref } from 'vue'
import { useReadingNarrative, buildNarrativeMarkdown } from '../modules/reading'

const { viewYear, narrative, setYear } = useReadingNarrative()
const thisYear = new Date().getFullYear()
const copied = ref(false)

function shiftYear(delta: number) {
  const next = viewYear.value + delta
  if (next > thisYear) return
  if (next < 1970) return
  setYear(next)
}

async function onCopy() {
  const text = buildNarrativeMarkdown(narrative.value)
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      fallbackCopy(text)
    }
    copied.value = true
  } catch {
    fallbackCopy(text)
    copied.value = true
  }
}

function fallbackCopy(text: string) {
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  } catch {
    /* 剪贴板不可用时静默降级 */
  }
}
</script>

<style scoped>
.rdn-panel {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-bottom: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
}

.rdn-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
}

.rdn-head-main {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.rdn-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
  letter-spacing: 1px;
}

.rdn-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.rdn-year {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.rdn-year-btn {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--accent-rgb), 0.05);
  color: var(--accent-text);
  font-size: var(--hf-f-base);
  line-height: 1;
  cursor: pointer;
}

.rdn-year-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.rdn-year-val {
  font-size: var(--hf-f-sm);
  color: var(--accent-text);
  letter-spacing: 1px;
  min-width: 34px;
  text-align: center;
}

.rdn-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  letter-spacing: 0.5px;
}

.rdn-cover {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xl) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.1), rgba(var(--accent-rgb), 0.02));
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  overflow: hidden;
}

.rdn-cover-year {
  position: absolute;
  top: -12px;
  right: 6px;
  font-size: 64px;
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--accent-text-rgb), 0.07);
  line-height: 1;
  pointer-events: none;
}

.rdn-cover-headline {
  margin: 0;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 1px;
}

.rdn-cover-overview {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.7;
}

.rdn-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding-top: var(--hf-s-md);
  border-top: 1px solid rgba(var(--accent-rgb), 0.06);
}

.rdn-block-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 1px;
}

.rdn-persona {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}

.rdn-persona-chip {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
}

.rdn-persona-chip b {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 0.5px;
}

.rdn-persona-chip i {
  font-size: var(--hf-f-micro);
  font-style: normal;
  color: var(--text-low);
}

.rdn-eras {
  display: flex;
  gap: var(--hf-s-sm);
  overflow-x: auto;
  padding-bottom: var(--hf-s-xs);
}

.rdn-era {
  flex: 0 0 150px;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.rdn-era-season {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
}

.rdn-era-months {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  letter-spacing: 0.5px;
}

.rdn-era-highlight {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.6;
}

.rdn-era-stats {
  display: flex;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.rdn-highlights {
  margin: 0;
  padding-left: var(--hf-s-lg);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.rdn-highlights li {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.6;
}

.rdn-discovery {
  margin: 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.06);
  border-left: 2px solid rgba(var(--accent-rgb), 0.4);
  line-height: 1.7;
}

.rdn-empty-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.rdn-foot {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.rdn-btn {
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  cursor: pointer;
}

.rdn-copied {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

@media (max-width: 480px) {
  .rdn-panel {
    padding: var(--hf-s-md) var(--hf-s-md);
  }

  .rdn-cover-headline {
    font-size: var(--hf-f-md);
  }
}
</style>
