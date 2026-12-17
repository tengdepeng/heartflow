<template>
  <div
    class="rwp"
    :class="{ 'rwp-empty': !result.matched }"
    :style="popupStyle"
    role="dialog"
    aria-label="谷子典查词"
  >
    <div class="rwp-head">
      <span class="rwp-query">{{ query }}</span>
      <button class="rwp-close" type="button" title="关闭" @click="$emit('close')"><UiIcon name="close" /></button>
    </div>

    <div class="rwp-body">
      <!-- 汉字信息（CJK 查字） -->
      <div v-if="result.hanzi.length" class="rwp-sec">
        <div v-for="h in result.hanzi" :key="h.char" class="rwp-hanzi">
          <div class="rwp-hanzi-char">{{ h.char }}</div>
          <div class="rwp-hanzi-meta">
            <span class="rwp-py">{{ h.pinyin }}</span>
            <span class="rwp-tag">部 {{ h.radical }} · {{ h.strokes }} 画 · {{ h.structure }}</span>
          </div>
          <div class="rwp-meaning">{{ h.meaning }}</div>
          <div v-if="h.words.length" class="rwp-words">组词：{{ h.words.join('、') }}</div>
        </div>
      </div>

      <!-- 西文词根拆解 -->
      <div v-if="result.wordRoots.length" class="rwp-sec">
        <div class="rwp-sec-title">词根拆解</div>
        <ul class="rwp-roots">
          <li v-for="(r, i) in result.wordRoots" :key="i">{{ r }}</li>
        </ul>
      </div>

      <!-- 个人词库命中 -->
      <div v-if="result.personal.length" class="rwp-sec">
        <div class="rwp-sec-title">我的词库</div>
        <div v-for="p in result.personal" :key="p.id" class="rwp-personal">
          <span class="rwp-personal-word">{{ p.word }}</span>
          <span class="rwp-personal-def">{{ p.definition }}</span>
          <span v-if="p.category" class="rwp-personal-cat">{{ p.category }}</span>
        </div>
      </div>

      <!-- 未匹配（本地谷子典暂无释义） -->
      <div v-if="!result.matched" class="rwp-empty-msg">
        本地谷子典暂无「{{ query }}」的释义。
      </div>
    </div>

    <div class="rwp-foot">
      <button
        class="rwp-add"
        type="button"
        :disabled="alreadyInPersonal || justAdded"
        :title="alreadyInPersonal ? '已在词库' : '收录到本地谷子典'"
        @click="addToGuzidian"
      >{{ justAdded ? '已加入词库' : alreadyInPersonal ? '已在词库' : '加入谷子典' }}</button>
      <span class="rwp-source">本地离线 · {{ GUZIDIAN_NAME }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref, watch } from 'vue'
import { lookupGuzidian, GUZIDIAN_NAME, type GuzidianResult } from '../modules/guzidian'
import { loadHanziAll } from '../modules/hanzi/hanzi-data'
import { useDictionaryStore } from '../stores/dictionary'

const props = withDefaults(
  defineProps<{
    /** 待查词（选中的字 / 词 / 短语） */
    query: string
    /** 视口坐标：左上角 x（px） */
    x: number
    /** 视口坐标：左上角 y（px） */
    y: number
  }>(),
  { query: '', x: 0, y: 0 },
)

// 仅模板使用 $emit('close')，声明事件类型即可（无需赋值）
defineEmits<{
  (e: 'close'): void
}>()

const dict = useDictionaryStore()
const justAdded = ref(false)

// 统一查词（本地离线，绝不联网）：注入本地汉字库 + 个人词库
const result = computed<GuzidianResult>(() =>
  lookupGuzidian(props.query, { hanziDb: loadHanziAll(), personal: dict.entries }),
)

const alreadyInPersonal = computed(() =>
  result.value.personal.some((p) => p.word.toLowerCase() === props.query.toLowerCase()),
)

const firstMeaning = computed(() => result.value.hanzi[0]?.meaning ?? '')

const popupStyle = computed(() => ({ top: `${props.y}px`, left: `${props.x}px` }))

// 查询词变化时重置「已加入」态
watch(
  () => props.query,
  () => {
    justAdded.value = false
  },
)

/** 一键收录到本地谷子典（未收录时可用；有释义取首义，否则占位待补） */
function addToGuzidian(): void {
  if (!props.query || alreadyInPersonal.value) return
  const def = firstMeaning.value || '（查无本地释义，已收录待补）'
  dict.addFromLookup(props.query, def, { source: GUZIDIAN_NAME })
  justAdded.value = true
}
</script>

<style scoped>
.rwp {
  position: fixed;
  z-index: var(--hf-z-panel);
  width: 260px;
  max-width: 78vw;
  max-height: 62vh;
  display: flex;
  flex-direction: column;
  border-radius: var(--hf-r-md);
  border: 1px solid color-mix(in srgb, var(--ird-accent, #c46a5a) 36%, transparent);
  background: var(--ird-bg, #f7f4ec);
  color: var(--ird-text, #2f2a24);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
  overflow: hidden;
  font-family: inherit;
  animation: rwp-in calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-out);
}

@keyframes rwp-in {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

.rwp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-bottom: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 12%, transparent);
}

.rwp-query {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rwp-close {
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--ird-muted, #8a8375);
  font-size: var(--hf-f-md);
  line-height: 1;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}

.rwp-close:hover {
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 14%, transparent);
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.rwp-body {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  overflow-y: auto;
}

.rwp-sec + .rwp-sec {
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-sm);
  border-top: 1px dashed color-mix(in srgb, var(--ird-text, #2f2a24) 14%, transparent);
}

.rwp-sec-title {
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
  margin-bottom: var(--hf-s-xs);
  letter-spacing: 0.3px;
}

.rwp-hanzi {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.rwp-hanzi-char {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: var(--ird-text, #2f2a24);
}

.rwp-hanzi-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
}

.rwp-py {
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.rwp-meaning {
  font-size: var(--hf-f-sm);
  line-height: 1.5;
  color: var(--ird-text, #2f2a24);
}

.rwp-words {
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
}

.rwp-roots {
  margin: 0;
  padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--ird-text, #2f2a24);
}

.rwp-personal {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
}

.rwp-personal-word {
  font-weight: var(--hf-fw-semibold);
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.rwp-personal-def {
  color: var(--ird-text, #2f2a24);
}

.rwp-personal-cat {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 12%, transparent);
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.rwp-empty-msg {
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
  line-height: 1.6;
}

.rwp-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-top: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 12%, transparent);
}

.rwp-add {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid color-mix(in srgb, var(--ird-accent, #c46a5a) 44%, transparent);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.rwp-add:hover:not(:disabled) {
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 14%, transparent);
}

.rwp-add:disabled {
  opacity: 0.4;
  cursor: default;
}

.rwp-source {
  font-size: var(--hf-f-micro);
  color: var(--ird-muted, #8a8375);
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .rwp { animation: none; }
}
</style>
