<template>
  <section class="chp">
    <div class="chp-head">
      <div class="chp-title-wrap">
        <span class="chp-title">✒️ 自定义字库</span>
        <span class="chp-sub">把查过的、想留的字，收进自己的字库</span>
      </div>
      <span class="chp-count">{{ customChars.length }} / {{ totalChars }} 字</span>
    </div>

    <!-- 新增 -->
    <div class="chp-add">
      <div class="chp-add-row">
        <input v-model="form.char" class="chp-input chp-char" maxlength="1" placeholder="字" />
        <input v-model="form.pinyin" class="chp-input" placeholder="拼音（如 xīn）" />
        <input v-model="form.radical" class="chp-input" placeholder="部首" />
        <input v-model.number="form.strokes" class="chp-input chp-num" type="number" min="1" max="40" placeholder="笔画" />
      </div>
      <div class="chp-add-row">
        <input v-model="form.structure" class="chp-input" placeholder="构字法（如 形声）" />
        <input v-model="form.meaning" class="chp-input chp-meaning" placeholder="释义" />
        <input v-model="form.words" class="chp-input" placeholder="组词（逗号分隔）" />
      </div>
      <div class="chp-add-foot">
        <span v-if="feedback" class="chp-feedback" :class="feedback.ok ? 'is-ok' : 'is-bad'">{{ feedback.msg }}</span>
        <button class="chp-add-btn" :disabled="!canAdd" @click="add">收入字库</button>
      </div>
    </div>

    <!-- 自定义字列表 -->
    <div v-if="customChars.length" class="chp-list">
      <div v-for="c in customChars" :key="c.char" class="chp-item">
        <span class="chp-char-big">{{ c.char }}</span>
        <div class="chp-item-body">
          <div class="chp-item-head">
            <span class="chp-pinyin">{{ c.pinyin }}</span>
            <span class="chp-meta">{{ c.radical }} · {{ c.strokes }}画 · {{ c.structure }}</span>
          </div>
          <p class="chp-meaning-text">{{ c.meaning }}</p>
          <div v-if="c.words.length" class="chp-words">
            <span v-for="w in c.words" :key="w" class="chp-word">{{ w }}</span>
          </div>
        </div>
        <button class="chp-del" title="移出字库" @click="remove(c.char)"><UiIcon name="close" /></button>
      </div>
    </div>
    <p v-else class="chp-none">字库还是空的。输入一个字，收入你的字库。</p>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, onMounted } from 'vue'
import { loadHanziAll, addHanzi, removeHanzi } from '../modules/hanzi'
import type { HanziEntry } from '../modules/hanzi'

const BUILTIN = new Set<string>()

const all = ref<HanziEntry[]>([])
const customChars = ref<HanziEntry[]>([])

const form = ref({
  char: '',
  pinyin: '',
  radical: '',
  strokes: 1,
  structure: '',
  meaning: '',
  words: '',
})
const feedback = ref<{ ok: boolean; msg: string } | null>(null)

const totalChars = computed(() => all.value.length)
const canAdd = computed(() => {
  const c = form.value.char.trim()
  return c.length === 1 && form.value.meaning.trim().length > 0
})

function refresh() {
  all.value = loadHanziAll()
  customChars.value = all.value.filter(c => !BUILTIN.has(c.char))
}

function add() {
  const char = form.value.char.trim()
  if (!char || BUILTIN.has(char)) {
    feedback.value = { ok: false, msg: BUILTIN.has(char) ? '「' + char + '」已在内置字库中' : '请输入一个字' }
    return
  }
  const words = form.value.words.split(/[,，、\s]+/).filter(Boolean)
  const ok = addHanzi({
    char,
    pinyin: form.value.pinyin.trim() || char,
    noTone: form.value.pinyin.trim().toLowerCase().replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, m => 'aeiou'['āáǎà'.includes(m) ? 0 : 'ēéěè'.includes(m) ? 1 : 'īíǐì'.includes(m) ? 2 : 'ōóǒò'.includes(m) ? 3 : 4]),
    initial: '',
    radical: form.value.radical.trim() || '?',
    radicalStrokes: 0,
    strokes: Math.max(1, form.value.strokes || 1),
    structure: form.value.structure.trim() || '自定义',
    meaning: form.value.meaning.trim(),
    words,
  })
  feedback.value = ok
    ? { ok: true, msg: '「' + char + '」已收入字库' }
    : { ok: false, msg: '「' + char + '」已存在或无法添加' }
  if (ok) {
    form.value = { char: '', pinyin: '', radical: '', strokes: 1, structure: '', meaning: '', words: '' }
    refresh()
  }
}

function remove(char: string) {
  if (removeHanzi(char)) refresh()
}

onMounted(() => {
  loadHanziAll().forEach(c => BUILTIN.add(c.char))
  refresh()
})
</script>

<style scoped>
.chp {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.chp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.chp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.chp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.chp-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.53 on deep -> accent-text-rgb; light unchanged */
.chp-count { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-text-rgb), 0.85); white-space: nowrap; } /* W2: accent-rgb -> accent-text-rgb */

.chp-add { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
.chp-add-row { display: flex; gap: var(--hf-s-sm); }
.chp-input { flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: var(--hf-f-xs); font-family: inherit; outline: none; }
.chp-input:focus { border-color: rgba(var(--accent-rgb), 0.85); }
.chp-input::placeholder { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }
.chp-char { max-width: 64px; text-align: center; font-size: var(--hf-f-md); }
.chp-num { max-width: 72px; }
.chp-meaning { flex: 2; }
.chp-add-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.chp-feedback { font-size: var(--hf-f-xs); }
.chp-feedback.is-ok { color: #8ab87a; }
.chp-feedback.is-bad { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.chp-add-btn { padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.chp-add-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }
.chp-add-btn:disabled { opacity: 0.35; cursor: not-allowed; }

.chp-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.chp-item { display: flex; align-items: flex-start; gap: var(--hf-s-md); padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.chp-char-big { font-size: var(--hf-f-3xl); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); line-height: 1; flex-shrink: 0; }
.chp-item-body { flex: 1; min-width: 0; }
.chp-item-head { display: flex; align-items: baseline; gap: var(--hf-s-sm); flex-wrap: wrap; }
.chp-pinyin { font-size: var(--hf-f-sm); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.chp-meta { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); }
.chp-meaning-text { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); margin: var(--hf-s-xs) 0; line-height: 1.5; }
.chp-words { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.chp-word { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-rgb), 0.85); }
.chp-del { width: 24px; height: 24px; border-radius: 50%; border: 1px solid transparent; background: transparent; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); font-size: var(--hf-f-base); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); flex-shrink: 0; }
.chp-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1); }

.chp-none { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); text-align: center; padding: var(--hf-s-lg) 0; margin: 0; }

@media (max-width: 639px) {
  .chp { padding: var(--hf-s-md) var(--hf-s-md); }
  .chp-add-row { flex-direction: column; }
}
/* W2 dictionary 路由浅底对比度收编（深底 base 逐字节不变）。
   rgba(232,221,208,.45) 压浅白卡仅 1.12 → 深墨 0.9。 */
[data-bg="light"] .chp-none { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>