<script setup lang="ts">
/**
 * 天气面板 · 三源（手动 / 节气推演 / 联网）
 * 前两源纯本地；联网源默认关闭，须用户主动开启，UI 明示与宪法第1条冲突。
 * 复用 world-life/weather-system 的 8 种天气与氛围色，零重复事实源。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { getKV, setKV } from '../engine/storage/kv'
import { useNow } from '../utils/clock'
import { useWeather, type WeatherType } from '../modules/world-life/weather-system'
import {
  fetchLiveWeather, readWeatherSource, seasonalWeatherOf, setWeatherSource,
  WEATHER_LIVE_ON_KEY, WEATHER_LOCATION_KEY, WEATHER_TEMP_KEY,
  type WeatherSource,
} from '../modules/almanac/weather-source'

const PANEL_KEY = 'hf:almanac:weather-panel-on'
const panelOn = ref(getKV<boolean>(PANEL_KEY, false))
const source = ref<WeatherSource>(readWeatherSource())
const liveOn = ref(getKV<boolean>(WEATHER_LIVE_ON_KEY, false))
const location = ref(getKV<string>(WEATHER_LOCATION_KEY, ''))
const temp = ref<number | null>(getKV<number | null>(WEATHER_TEMP_KEY, null))
const status = ref('')

const w = useWeather()
onMounted(() => w.load())
watch(panelOn, (v) => setKV(PANEL_KEY, v))
watch(source, (v) => setWeatherSource(v))
watch(liveOn, (v) => setKV(WEATHER_LIVE_ON_KEY, v))
watch(location, (v) => setKV(WEATHER_LOCATION_KEY, v))
watch(temp, (v) => setKV(WEATHER_TEMP_KEY, v))

const now = useNow()
const seasonal = computed(() => seasonalWeatherOf(now.value))

function chooseManual(type: WeatherType) {
  w.setWeather(type)
  source.value = 'manual'
  status.value = `已手动选择「${w.weather.value.label}」`
}
function adoptSeasonal() {
  w.setWeather(seasonal.value.type)
  source.value = 'seasonal'
  status.value = `已采用 ${seasonal.value.label}`
}
async function fetchLive() {
  if (!liveOn.value) { status.value = '请先开启联网源（会与本地私有内核冲突）'; return }
  const parts = location.value.split(/[,，\s]+/).map(Number)
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) {
    status.value = '请输入「纬度,经度」，如 39.9,116.4'
    return
  }
  status.value = '正在获取…'
  const result = await fetchLiveWeather(parts[0]!, parts[1]!)
  if (!result) { status.value = '获取失败（离线或接口不可用），已保留原天气'; return }
  w.setWeather(result.type)
  temp.value = Math.round(result.temp)
  source.value = 'live'
  status.value = `已获取实时天气 ${result.temp.toFixed(1)}°C`
}
</script>

<template>
  <section class="weather-panel" data-test="weather-panel">
    <header class="hf-panel-head wp-head">
      <h3 class="hf-panel-title wp-title">天气</h3>
      <label class="wp-toggle">
        <input v-model="panelOn" type="checkbox" data-test="wp-toggle" />
        <span>启用天气</span>
      </label>
    </header>

    <template v-if="panelOn">
      <div class="wp-current" :style="w.cssOverlay.value" data-test="wp-current">
        <span class="wp-icon">{{ w.weather.value.icon }}</span>
        <span class="wp-label">{{ w.weather.value.label }}</span>
        <span v-if="temp !== null" class="wp-temp">{{ temp }}°C</span>
      </div>

      <div class="wp-seg" role="group" aria-label="天气来源">
        <button
          v-for="s in (['manual', 'seasonal', 'live'] as WeatherSource[])" :key="s" type="button"
          class="wp-seg-btn" :class="{ 'is-on': source === s }"
          :data-test="'wp-src-' + s" :aria-pressed="source === s"
          @click="source = s"
        >{{ s === 'manual' ? '手动' : s === 'seasonal' ? '节气推演' : '联网实时' }}</button>
      </div>

      <div v-if="source === 'manual'" class="wp-body" data-test="wp-manual">
        <div class="wp-chips">
          <button
            v-for="t in w.allWeatherTypes" :key="t.type" type="button"
            class="wp-chip" :class="{ 'is-on': w.currentWeather.value === t.type }"
            :data-test="'wp-weather-' + t.type" @click="chooseManual(t.type)"
          >{{ t.icon }} {{ t.label }}</button>
        </div>
        <label class="wp-field">温度 <input v-model.number="temp" type="number" step="1" placeholder="选填" data-test="wp-temp-input" /> °C</label>
      </div>

      <div v-else-if="source === 'seasonal'" class="wp-body" data-test="wp-seasonal">
        <p class="wp-hint">按当前节气给出常见天气，仅作气候参考，不是实时观测。</p>
        <div class="wp-season-row">
          <span class="wp-season-name">{{ seasonal.label }}</span>
          <button type="button" class="hf-btn" data-test="wp-adopt" @click="adoptSeasonal">采用</button>
        </div>
      </div>

      <div v-else class="wp-body" data-test="wp-live">
        <p class="wp-warn" data-test="wp-warn">⚠ 联网实时天气会向公开气象接口发出请求，与宪法第 1 条「本地私有」冲突。默认关闭，开启即为你主动破例；不上传任何本地数据。</p>
        <label class="wp-toggle">
          <input v-model="liveOn" type="checkbox" data-test="wp-live-toggle" />
          <span>我确认开启联网天气</span>
        </label>
        <div class="wp-live-row">
          <input v-model="location" type="text" placeholder="纬度,经度（如 39.9,116.4）" data-test="wp-location" />
          <button type="button" class="hf-btn" data-test="wp-fetch" @click="fetchLive">获取</button>
        </div>
      </div>

      <p v-if="status" class="hf-panel-status wp-status" data-test="wp-status">{{ status }}</p>
    </template>
    <p v-else class="wp-off" data-test="wp-off">天气可手动选、按节气推演；联网实时默认关闭。</p>
  </section>
</template>

<style scoped>
.weather-panel {
  padding: var(--hf-s-lg);
  border: 1px solid var(--card-border, var(--border-color, rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.14)));
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  color: var(--text-primary);
}
.wp-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.wp-title { margin: 0; font-size: 15px; font-weight: 600; color: var(--sr-accent-text, var(--text-primary)); }
.wp-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
.wp-toggle input { accent-color: var(--sr-accent, var(--accent)); }
.wp-off { margin: 10px 0 0; font-size: 11px; color: var(--text-secondary); }
.wp-current {
  display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap;
  margin: 12px 0; padding: 10px 12px; border-radius: var(--hf-r-md, 10px);
  background: var(--weather-overlay, rgba(var(--sr-accent-rgb, var(--accent-rgb)), 0.06));
  border: 1px solid var(--card-border, var(--border-color));
}
.wp-icon { font-size: 20px; }
.wp-label { font-size: 13px; }
.wp-temp { font-size: 18px; font-weight: 600; color: var(--sr-accent-text, var(--accent-text)); }
.wp-seg { display: inline-flex; gap: 4px; flex-wrap: wrap; }
.wp-seg-btn, .wp-btn {
  padding: 3px 12px; font-size: 11px; cursor: pointer;
  border: 1px solid var(--border-color); border-radius: var(--hf-r-pill, 999px);
  background: transparent; color: var(--text-secondary);
}
.wp-seg-btn.is-on { border-color: var(--sr-accent, var(--accent)); color: var(--sr-accent-text, var(--accent-text)); }
.wp-body { margin-top: 10px; }
.wp-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.wp-chip {
  padding: 3px 10px; font-size: 11px; cursor: pointer;
  border: 1px solid var(--border-color); border-radius: var(--hf-r-pill, 999px);
  background: transparent; color: var(--text-secondary);
}
.wp-chip.is-on { border-color: var(--sr-accent, var(--accent)); color: var(--sr-accent-text, var(--accent-text)); }
.wp-field, .wp-live-row { display: flex; align-items: center; gap: 8px; margin-top: 10px; font-size: 11px; color: var(--text-secondary); flex-wrap: wrap; }
.wp-field input, .wp-live-row input {
  padding: 4px 8px; font-size: 11px; color: var(--text-primary);
  background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 6px;
  max-width: 220px;
}
.wp-hint, .wp-warn { margin: 0 0 8px; font-size: 11px; line-height: 1.6; color: var(--text-secondary); }
.wp-warn { color: var(--sr-accent-text, var(--text-primary)); }
.wp-season-row, .wp-live-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.wp-season-name { font-size: 12px; }
.wp-status { margin: 10px 0 0; font-size: 11px; color: var(--text-secondary); }
</style>
