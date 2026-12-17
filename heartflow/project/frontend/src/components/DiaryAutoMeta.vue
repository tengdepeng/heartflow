<template>
  <div class="zim">
    <!-- 开关行 -->
    <div class="zim-toggle">
      <span v-if="meta" class="zim-date">{{ meta.date }} · {{ meta.weekday }}</span>
      <label class="zim-on"><input type="checkbox" :checked="enabled" @change="onToggle" /> 自动记录时令</label>
    </div>

    <!-- 时令徽章 -->
    <div v-if="meta" class="zim-bar">
      <span class="zim-chip" :style="{ borderColor: weather?.color }">
        <button v-if="!editing" class="zim-chip-btn" @click="editWeather" :title="'点击更换天气'">
          {{ weather ? weather.icon + ' ' + weather.label : '➕ 天气' }}
        </button>
        <span v-else class="zim-picker">
          <button v-for="w in WEATHER_PRESETS" :key="w.type"
            class="zim-w" :class="{ active: meta.weather === w.type }"
            :title="w.label" @click="pickWeather(w.type)">{{ w.icon }}</button>
        </span>
      </span>

      <span class="zim-chip">
        <span class="zim-branch">{{ meta.shichen }}</span>
        <span class="zim-sub">{{ meta.shichenAlias }}</span>
        <em class="zim-element">{{ meta.shichenElement }}</em>
      </span>

      <span class="zim-chip">
        <span class="zim-sub">{{ meta.solarTermIcon }}</span>
        <span class="zim-branch">{{ meta.solarTerm }}</span>
      </span>

      <span class="zim-chip zim-season">{{ meta.season }}</span>
    </div>

    <!-- 生成按钮 -->
    <button v-if="!meta" class="zim-refresh" @click="collect">此刻记一笔</button>
    <button v-else class="zim-refresh" @click="collect" title="刷新为当前时刻"><UiIcon name="rotate-right" /></button>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, onMounted } from 'vue'
import {
  useZeitgeist,
  weatherPreset,
  WEATHER_PRESETS,
  type WeatherType,
} from '../modules/zeitgeist'

const { pref, updatePref, collectNow, lastMeta } = useZeitgeist()

const meta = ref(lastMeta())
const editing = ref(false)

const enabled = computed(() => pref.value.autoCollect)
const weather = computed(() => (meta.value?.weather ? weatherPreset(meta.value.weather) : null))

function collect() {
  meta.value = collectNow()
  editing.value = false
}

function onToggle(e: Event) {
  updatePref({ autoCollect: (e.target as HTMLInputElement).checked })
}

function editWeather() {
  editing.value = true
}

function pickWeather(type: WeatherType) {
  if (meta.value) {
    meta.value = collectNow(new Date(), type)
  }
  editing.value = false
}

onMounted(() => {
  if (!meta.value) collect()
})
</script>

<style scoped>
.zim { margin-top: var(--hf-s-md); font-size: var(--hf-f-sm); }
.zim-toggle { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--hf-s-sm); }
.zim-date { opacity: 0.7; }
.zim-on { display: inline-flex; align-items: center; gap: var(--hf-s-xs); opacity: 0.8; font-size: var(--hf-f-xs); cursor: pointer; }
.zim-bar { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; align-items: center; }
.zim-chip {
  display: inline-flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-9); border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-2);
}
.zim-chip-btn { border: none; background: transparent; color: inherit; cursor: pointer; font-size: var(--hf-f-sm); }
.zim-branch { font-weight: var(--hf-fw-bold); font-size: var(--hf-f-base); }
.zim-sub { font-size: var(--hf-f-xs); opacity: 0.7; }
.zim-element { font-style: normal; font-size: var(--hf-f-xs); color: var(--w2-zim-element-fg, #a7e3c9); }
/* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
   ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
.zim-season { color: rgb(var(--hf-ink-warm-240-192-64-rgb)); }
.zim-picker { display: inline-flex; gap: var(--hf-s-xs); }
.zim-w { border: none; background: transparent; cursor: pointer; font-size: var(--hf-f-base); opacity: 0.6; }
.zim-w.active { opacity: 1; transform: scale(1.15); }
.zim-refresh { margin-top: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px dashed rgba(var(--hf-white-rgb), 0.18); background: transparent; color: inherit; cursor: pointer; font-size: var(--hf-f-xs); }
.zim-refresh:hover { background: var(--hf-overlay-white-4); }


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .zim-element { --w2-zim-element-fg: #267653; }
</style>