<template>
  <section class="fyn" aria-label="费曼技巧">
    <div class="fyn-head">
      <div class="fyn-titles">
        <span class="fyn-title">◍ 费曼技巧</span>
        <span class="fyn-sub">讲一遍 · 卡住的地方就是盲区</span>
      </div>
      <button type="button" class="fyn-toggle" :class="{ active: composing }" @click="composing = !composing">
        {{ composing ? '收起' : '讲一个' }}
      </button>
    </div>

    <form v-if="composing" class="fyn-form" @submit.prevent="submit">
      <label class="fyn-field">
        <span>概念</span>
        <input v-model="concept" type="text" placeholder="你要弄懂的是什么" />
      </label>
      <label class="fyn-field">
        <span>用自己的话讲一遍</span>
        <textarea v-model="explanation" rows="4" placeholder="就像讲给一个完全不懂的人听"></textarea>
      </label>
      <p v-if="error" class="fyn-error">{{ error }}</p>
      <div class="fyn-actions">
        <button type="submit" class="fyn-primary">记下</button>
        <button type="button" class="fyn-ghost" @click="cancel">取消</button>
      </div>
    </form>

    <div v-if="items.length" class="fyn-list">
      <article v-for="n in items" :key="n.id" class="fyn-item">
        <div class="fyn-item-head">
          <span class="fyn-concept">{{ n.concept }}</span>
          <span class="fyn-time">{{ fmt(n.at) }}</span>
          <button type="button" class="fyn-del" @click="onRemove(n.id)">
            {{ pendingRemove === n.id ? '确认删除' : '删除' }}
          </button>
        </div>

        <p class="fyn-expl">{{ n.explanation }}</p>

        <div class="fyn-stuck">
          <div class="fyn-stuck-head">
            <span class="fyn-key">卡点</span>
            <span v-if="n.stuck.length" class="fyn-count">
              {{ n.stuck.filter((s) => s.resolved).length }} / {{ n.stuck.length }} 已回补
            </span>
          </div>
          <ul v-if="n.stuck.length" class="fyn-stuck-list">
            <li v-for="s in n.stuck" :key="s.id" :class="{ resolved: s.resolved }">
              <button
                type="button"
                class="fyn-mark"
                :aria-label="s.resolved ? '标为未回补' : '标为已回补'"
                @click="toggleStuck(n.id, s.id)"
              >{{ s.resolved ? '✓' : '○' }}</button>
              <span class="fyn-stuck-text">{{ s.text }}</span>
              <button type="button" class="fyn-x" :aria-label="`删除卡点：${s.text}`" @click="removeStuck(n.id, s.id)">×</button>
            </li>
          </ul>
          <p v-else class="fyn-none">暂未标记卡点</p>

          <div class="fyn-add-stuck">
            <input
              v-model="stuckText[n.id]"
              type="text"
              placeholder="讲不下去的地方…"
              @keyup.enter="onAddStuck(n.id)"
            />
            <button type="button" class="fyn-ghost" @click="onAddStuck(n.id)" aria-label="添加一个讲不下去的点">+</button>
          </div>
        </div>

        <label class="fyn-field fyn-simplified">
          <span>回补之后，再简单讲一遍</span>
          <textarea
            rows="2"
            :value="n.simplified"
            placeholder="比上面更短、更直白的那一版"
            @change="onSimplified(n.id, $event)"
          ></textarea>
        </label>
      </article>
    </div>
    <p v-else class="fyn-empty">还没有讲过。弄懂一样东西最快的方式，是试着把它讲明白。</p>

    <details v-if="items.length" class="fyn-review">
      <summary>回看（只计数，不评判）</summary>
      <div class="fyn-review-body">
        <p class="fyn-line">
          共 {{ summary.notes }} 个概念 · 卡点 {{ summary.stuckTotal }} 个（已回补 {{ summary.stuckResolved }} 个）
        </p>
        <p class="fyn-line">其中 {{ summary.simplifiedCount }} 个概念写过更简版本</p>
      </div>
    </details>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useFeynman } from '../modules/study/feynman'

const { items, summary, load, add, addStuck, toggleStuck, removeStuck, setSimplified, remove } = useFeynman()

onMounted(load)

const composing = ref(false)
const concept = ref('')
const explanation = ref('')
const error = ref('')
const stuckText = ref<Record<string, string>>({})
const pendingRemove = ref('')

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** 本地时刻呈现（不用 toISOString，避免 UTC 跨日错位） */
function fmt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function submit(): void {
  const res = add(concept.value, explanation.value)
  if (!res.ok) {
    error.value = res.error
    return
  }
  error.value = ''
  concept.value = ''
  explanation.value = ''
  composing.value = false
}

function cancel(): void {
  composing.value = false
  error.value = ''
}

function onAddStuck(id: string): void {
  const res = addStuck(id, stuckText.value[id] ?? '')
  if (!res.ok) {
    error.value = res.error
    return
  }
  error.value = ''
  stuckText.value[id] = ''
}

function onSimplified(id: string, e: Event): void {
  setSimplified(id, (e.target as HTMLTextAreaElement).value)
}

function onRemove(id: string): void {
  if (pendingRemove.value !== id) {
    pendingRemove.value = id
    return
  }
  remove(id)
  pendingRemove.value = ''
}
</script>

<style scoped>
.fyn {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.fyn-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.fyn-titles {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.fyn-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.7);
  letter-spacing: 2px;
}

.fyn-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-fyn-sub-fg, rgba(var(--accent-text-rgb), 0.35));
  letter-spacing: 1px;
}

.fyn-toggle,
.fyn-ghost,
.fyn-primary,
.fyn-del,
.fyn-x,
.fyn-mark {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: var(--w2-fyn-toggle-fg, rgba(var(--accent-text-rgb), 0.55));
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.fyn-toggle:hover,
.fyn-ghost:hover,
.fyn-del:hover,
.fyn-x:hover,
.fyn-mark:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.fyn-toggle.active {
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
}

.fyn-primary {
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text);
}

.fyn-x,
.fyn-mark {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  line-height: 1;
}

.fyn-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}

.fyn-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.fyn-field > span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.5);
  letter-spacing: 1px;
}

.fyn-field input,
.fyn-field textarea,
.fyn-add-stuck input {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e4dc);
  font-family: inherit;
  resize: vertical;
}

.fyn-error {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: #d98a7a;
}

.fyn-actions {
  display: flex;
  gap: var(--hf-s-sm);
}

.fyn-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
  max-height: 52vh;
  overflow-y: auto;
}

.fyn-item {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-black-rgb), 0.14);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}

.fyn-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.4);
}

.fyn-concept {
  font-size: var(--hf-f-sm);
  color: var(--accent-text);
}

.fyn-del {
  margin-left: auto;
}

.fyn-expl {
  margin: var(--hf-s-xs) 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: rgba(var(--text-rgb, 232, 228, 220), 0.78);
  white-space: pre-wrap;
  word-break: break-word;
}

.fyn-stuck {
  padding: var(--hf-s-sm) 0;
  border-top: 1px dashed rgba(var(--accent-rgb), 0.12);
}

.fyn-stuck-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.fyn-key {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: rgba(var(--accent-text-rgb), 0.5);
}

.fyn-count,
.fyn-none {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
}

.fyn-stuck-list {
  margin: var(--hf-s-xs) 0;
  padding: 0;
  list-style: none;
}

.fyn-stuck-list li {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-xs) 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
}

.fyn-stuck-list li.resolved .fyn-stuck-text {
  color: rgba(var(--accent-text-rgb), 0.45);
  text-decoration: line-through;
  text-decoration-color: rgba(var(--accent-rgb), 0.3);
}

.fyn-stuck-text {
  flex: 1 1 auto;
  word-break: break-word;
}

.fyn-add-stuck {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}

.fyn-add-stuck input {
  flex: 1 1 auto;
  min-width: 0;
}

.fyn-simplified {
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-sm);
  border-top: 1px dashed rgba(var(--accent-rgb), 0.12);
}

.fyn-empty {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--w2-fyn-empty-fg, rgba(var(--accent-text-rgb), 0.4));
}

.fyn-review {
  margin-top: var(--hf-s-md);
}

.fyn-review summary {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.5);
  cursor: pointer;
  letter-spacing: 1px;
}

.fyn-review-body {
  margin-top: var(--hf-s-sm);
}

.fyn-line {
  margin: var(--hf-s-xxs) 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-rgb, 232, 228, 220), 0.75);
}

@media (prefers-reduced-motion: reduce) {
  .fyn-toggle,
  .fyn-ghost,
  .fyn-primary,
  .fyn-del,
  .fyn-x,
  .fyn-mark {
    transition: none;
  }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .fyn-sub { --w2-fyn-sub-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .fyn-toggle { --w2-fyn-toggle-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .fyn-empty { --w2-fyn-empty-fg: rgba(32, 20, 123, 0.9); }
</style>
