<script setup lang="ts">
/**
 * 迹 · 个人同期回望（挂进 /timeline 时间线枢纽）
 * 与 on-this-day 公共历史事件库不同：这里只呈现用户自己的记忆。
 * 双门控：总开关 ui:trace-mode + 本模块开关；全关零 DOM。
 */
import { computed, onMounted, ref } from 'vue'
import { useTraceMode } from '../modules/trace/use-trace-mode'
import { useRecall } from '../modules/recall/recall'
import { anniversaryGroups, pickRandomWithContext } from '../modules/anniversary-recall/anniversary-recall'
import { getLocalDateKey } from '../utils/time'

const trace = useTraceMode()
const recall = useRecall()
const enabled = computed(() => trace.enabled.value)

const years = ref(5)
const mode = ref<'anniversary' | 'roam'>('anniversary')

onMounted(() => recall.refresh())

const groups = computed(() => anniversaryGroups(recall.memories.value, getLocalDateKey(), years.value, 1))
const roam = computed(() => pickRandomWithContext(recall.memories.value, Date.now() % 100000, 3, 1))
</script>

<template>
  <section v-if="enabled" class="anniv-panel" aria-label="个人同期回望">
    <header class="ap-head">
      <div>
        <h2>同期回望</h2>
        <p>只呈现你自己的记忆，不评判、不打分</p>
      </div>
      <div class="ap-modes">
        <button :class="['ap-mode', { active: mode === 'anniversary' }]" @click="mode = 'anniversary'">那年今日</button>
        <button :class="['ap-mode', { active: mode === 'roam' }]" @click="mode = 'roam'">随机拾忆</button>
      </div>
    </header>

    <template v-if="mode === 'anniversary'">
      <div class="ap-years">
        <label for="ap-year-range">回看年限</label>
        <input id="ap-year-range" v-model.number="years" type="range" min="1" max="10" />
        <span>{{ years }} 年</span>
      </div>
      <div v-if="!groups.length" class="ap-empty">这些年今天还没有留下记忆。空白也是可以的。</div>
      <div v-else class="ap-groups">
        <article v-for="g in groups" :key="g.monthDay + g.yearsAgo" class="ap-group">
          <h3>{{ g.yearsAgo }} 年前 · {{ g.monthDay }}</h3>
          <ul>
            <li v-for="m in g.memories" :key="m.key" class="ap-memory">
              <img v-if="m.kind === 'photo' && m.thumb" :src="m.thumb" alt="" class="ap-thumb" />
              <div class="ap-meta">
                <span class="ap-date">{{ m.date }}</span>
                <span class="ap-text">{{ m.text || m.title || '一张照片' }}</span>
                <span v-if="m.note" class="ap-note">{{ m.note }}</span>
              </div>
            </li>
          </ul>
        </article>
      </div>
    </template>

    <template v-else>
      <div v-if="!roam.length" class="ap-empty">还没有可以拾起的记忆。</div>
      <ul v-else class="ap-groups">
        <li v-for="m in roam" :key="m.key" class="ap-memory">
          <img v-if="m.kind === 'photo' && m.thumb" :src="m.thumb" alt="" class="ap-thumb" />
          <div class="ap-meta">
            <span class="ap-date">{{ m.date }}</span>
            <span class="ap-text">{{ m.text || m.title || '一张照片' }}</span>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.anniv-panel { padding: var(--hf-s-lg, 20px); border: 1px solid var(--hf-line, var(--border)); border-radius: var(--hf-r-lg); background: var(--hf-surface-1, var(--card)); color: var(--foreground); }
.ap-head { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.ap-head h2 { margin: 0; font-size: 16px; font-weight: 500; }
.ap-head p { margin: 3px 0 0; font-size: 12px; color: var(--muted-foreground); }
.ap-modes { display: flex; gap: 6px; }
.ap-mode { padding: 6px 12px; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: var(--muted-foreground); font-size: 12px; cursor: pointer; }
.ap-mode.active { border-color: var(--accent); color: var(--accent); }
.ap-years { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; font-size: 12px; color: var(--muted-foreground); }
.ap-years input { flex: 1; max-width: 220px; accent-color: var(--accent); }
.ap-empty { padding: 24px; border: 1px dashed var(--border); border-radius: 10px; text-align: center; font-size: 12px; color: var(--muted-foreground); }
.ap-groups { display: flex; flex-direction: column; gap: 14px; }
.ap-group { border: 1px solid var(--border); border-radius: 10px; padding: 12px; }
.ap-group h3 { margin: 0 0 10px; font-size: 13px; font-weight: 500; color: var(--accent); }
.ap-group ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.ap-memory { display: flex; align-items: flex-start; gap: 10px; font-size: 12px; }
.ap-thumb { width: 48px; height: 48px; object-fit: cover; border-radius: 6px; flex: 0 0 auto; }
.ap-meta { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.ap-date { color: var(--muted-foreground); font-variant-numeric: tabular-nums; }
.ap-text { overflow: hidden; text-overflow: ellipsis; }
.ap-note { color: var(--muted-foreground); }
@media (max-width: 520px) { .ap-head { flex-direction: column; align-items: flex-start; } }
</style>
