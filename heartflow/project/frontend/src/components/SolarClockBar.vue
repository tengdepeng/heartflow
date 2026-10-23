<!--
  真太阳时 · 共享时钟条（跨房间常驻）

  形态①（time:solar-clock）：在各房间显示「钟表时 vs 真太阳时」双读数与差值。

  宪法落法（重要）：
  · **弹性条款·默认关闭**（stores/constitution.ts 的 elastic-solar-time 默认
    enabled:false）⇒ 关闭时本组件根节点不渲染（返回空串），
    房间界面与本组件加入前**逐字节一致**（零行为变化）。
  · 内核第1条【本地私有】：经纬度只存本机；定位须用户主动点击才发生。
  · 内核第2条【超级自定义】：位置可手动设定 / 清除 / 定位，不强制。
  · 只呈现时间读数，不评价用户的作息对错（只呈现不评判）。
-->
<template>
  <div v-if="visible" class="scb" data-test="solar-clock-bar">
    <span class="scb-item scb-clock" data-test="scb-clock">
      <span class="scb-k">钟表</span>
      <b class="scb-v">{{ clockText }}</b>
    </span>
    <span class="scb-item scb-solar" data-test="scb-solar">
      <span class="scb-k">真太阳</span>
      <b class="scb-v">{{ trueSolarClock }}</b>
    </span>
    <span class="scb-item scb-offset" data-test="scb-offset" :title="offsetTitle">
      <span class="scb-k">差</span>
      <b class="scb-v">{{ offsetText }}</b>
    </span>
    <span v-if="shichen" class="scb-item scb-shichen" data-test="scb-shichen">
      <span class="scb-k">时辰</span>
      <b class="scb-v">{{ shichen.label }}</b>
    </span>
    <span v-if="!hasLocation" class="scb-item scb-fallback" data-test="scb-fallback" title="未设定位置：按时区中央经线计算，仅含均时差">
      <span class="scb-k">口径</span>
      <b class="scb-v">未设位置</b>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useSolarTime } from '../modules/solar-time/use-solar-time'
import { useNow } from '../utils/clock'

/**
 * @param roomName 该房间名（仅用于未来「读数入时间线」时标记来源，不影响显示）
 */
const props = withDefaults(defineProps<{ roomName?: string }>(), { roomName: '' })

const now = useNow()
const {
  clockActive,
  shichen,
  trueSolarClock,
  offsetText,
  offsetTextHM,
  reading,
  hasLocation,
} = useSolarTime()

/** 只有形态①开启才渲染 —— 关闭时零 DOM、零行为变化 */
const visible = computed(() => clockActive.value)

const clockText = computed(() =>
  `${String(now.value.getHours()).padStart(2, '0')}:${String(now.value.getMinutes()).padStart(2, '0')}`,
)

/** 差值溯源 tooltip：把经度时差与均时差分开说明（只呈现，不评判） */
const offsetTitle = computed(() => {
  const r = reading.value
  if (!r) return ''
  const lng = `经度时差 ${Math.round(r.longitudeOffsetMin)} 分（地理经度与时区中央经线之差）`
  const eq = `均时差 ${Math.round(r.eqTimeMin)} 分（地球轨道偏心率与黄赤交角）`
  const fb = hasLocation.value ? '' : '；未设定位置，按时区中央经线计算'
  return `${lng}；${eq}${fb}`
})
/** props 仅作占位（当前形态不需要显示房间名，但保留接口以便读数入时间线时复用） */
void props.roomName
void offsetTextHM
</script>

<style scoped>
.scb {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  align-items: center;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--glass-border, rgba(var(--accent-rgb), 0.18));
  border-radius: var(--glass-radius, 14px);
  background: var(--glass-bg, rgba(20, 18, 16, 0.6));
}
.scb-item { display: inline-flex; align-items: baseline; gap: var(--hf-s-xxs); }
.scb-k {
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.5);
  letter-spacing: 0.04em;
}
.scb-v {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary, #e8e0d8);
  font-variant-numeric: tabular-nums;
}
.scb-solar .scb-v { color: var(--accent, #d4a574); }
.scb-offset .scb-v { font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.75); }
.scb-fallback .scb-v { font-weight: var(--hf-fw-regular); color: rgba(var(--text-primary-rgb), 0.45); }
</style>