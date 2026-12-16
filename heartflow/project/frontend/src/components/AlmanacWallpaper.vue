<script setup lang="ts">
/**
 * 黄历壁纸大屏（对标锁屏信息图 · 默认关闭 · 零行为变化）
 * 天气背景 + 大时间 + 公历农历 + 四柱 + 节气 + 九宫盘，一屏总览。
 * 配色默认跟随全局大主题（theme）；用户手动调过日历色时用日历独立色轴，不触碰房间根变量。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { getKV, setKV } from '../engine/storage/kv'
import { useNow } from '../utils/clock'
import { baziOf } from '../modules/almanac/bazi'
import { detailOf } from '../modules/almanac/calendar'
import { todayLunar } from '../modules/almanac/lunar'
import { solarTermOf } from '../modules/almanac/solar-term'
import { qimenOf, relationTagsOf } from '../modules/almanac/qimen'
import { liurenOf } from '../modules/almanac/liuren'
import { liuyaoOf } from '../modules/almanac/liuyao'
import { useCalendarAccent } from '../modules/almanac/use-seasonal-accent'
import { WEATHER_TEMP_KEY } from '../modules/almanac/weather-source'
import { useWeather, type WeatherType } from '../modules/world-life/weather-system'

const ON_KEY = 'hf:almanac:wallpaper-on'
const on = ref(getKV<boolean>(ON_KEY, false))
watch(on, (v) => setKV(ON_KEY, v))

/** 信息密度档位（宪法第2条超级自定义：可切档、持久化、零强制；默认 standard = 现状零行为变化） */
type WallDensity = 'compact' | 'standard' | 'detail'
const DENSITY_KEY = 'hf:almanac:wallpaper-density'
const DENSITY_LABEL: Record<WallDensity, string> = { compact: '精简', standard: '标准', detail: '密集' }
const DENSITY_ORDER: WallDensity[] = ['compact', 'standard', 'detail']
const storedDensity = getKV<WallDensity>(DENSITY_KEY, 'standard')
const density = ref<WallDensity>(DENSITY_ORDER.includes(storedDensity) ? storedDensity : 'standard')
watch(density, (v) => setKV(DENSITY_KEY, v))
function cycleDensity() {
  density.value = DENSITY_ORDER[(DENSITY_ORDER.indexOf(density.value) + 1) % DENSITY_ORDER.length] ?? 'standard'
}
/** 精简档隐藏术数三盘与扩展注脚；密集档额外显示伏神与奇门关系量 */
const showDivination = computed(() => density.value !== 'compact')
const showDetail = computed(() => density.value === 'detail')


const now = useNow()
const weather = useWeather()
onMounted(() => weather.load())

const accent = useCalendarAccent(now)
const style = computed(() => ({
  '--wp-accent': accent.hex.value,
  '--wp-accent-rgb': accent.rgb.value,
  ...weather.cssOverlay.value,
}))
const bazi = computed(() => baziOf(now.value))
const lunar = computed(() => todayLunar())
const term = computed(() => solarTermOf(now.value))
const qimen = computed(() => qimenOf(now.value))
/** 大六壬天地盘 + 六爻装卦：与奇门并存，只呈现结构不判断 */
const liuren = computed(() => liurenOf(now.value))
const liuyao = computed(() => liuyaoOf(now.value))
/** 传统老黄历要素：复用 detailOf 一次取全（宜忌/冲煞/值神/建除/纳音/宿/七曜），只呈现不判断 */
const almanac = computed(() => detailOf(now.value))
/** 温度：手动/联网源写入 KV，节气推演源无温度则只显示天气名 */
const temp = computed(() => getKV<number | null>(WEATHER_TEMP_KEY, null))
const weatherText = computed(() => {
  const t = temp.value
  return t === null ? weather.weather.value.label : `${weather.weather.value.label} ${Math.round(t)}°C`
})
/** 驿马（按日支三合）：申子辰马在寅、寅午戌马在申、巳酉丑马在亥、亥卯未马在巳 */
const MA_XING: Readonly<Record<string, string>> = {
  申: '寅', 子: '寅', 辰: '寅', 寅: '申', 午: '申', 戌: '申',
  巳: '亥', 酉: '亥', 丑: '亥', 亥: '巳', 卯: '巳', 未: '巳',
}
const maXing = computed(() => MA_XING[bazi.value.day.ganzhi[1] ?? ''] ?? '—')
/** 宜忌过多时各取前 4 项，壁纸保紧凑；完整版在岁时阁黄历面板 */
const yiText = computed(() => almanac.value.yi.slice(0, 4).join(' · ') || '—')
const jiText = computed(() => almanac.value.ji.slice(0, 4).join(' · ') || '—')
const clockText = computed(() => {
  const d = now.value
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
})
const dateText = computed(() => {
  const d = now.value
  const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()] ?? '日'
  return `${d.getMonth() + 1}月${d.getDate()}日 周${week}`
})
const ganzhiText = computed(() => `${bazi.value.year.ganzhi}年 ${bazi.value.month.ganzhi}月 ${bazi.value.day.ganzhi}日`)
const weatherClass = computed(() => `wp-bg--${weather.currentWeather.value as WeatherType}`)

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.querySelector('[data-test="wallpaper-screen"]')?.requestFullscreen()
  } catch { /* 桌面 WebView 可能不支持，静默 */ }
}
</script>

<template>
  <section class="wallpaper-wrap" data-test="wallpaper-panel">
    <header class="hf-panel-head wpp-head">
      <h3 class="hf-panel-title wpp-title">黄历壁纸</h3>
      <div class="wpp-actions">
        <label class="wpp-toggle">
          <input v-model="on" type="checkbox" data-test="wpaper-toggle" />
          <span>启用</span>
        </label>
        <button v-if="on" type="button" class="hf-btn" data-test="wpaper-density" @click="cycleDensity" :title="'信息密度：' + DENSITY_LABEL[density] + '（点击切换）'">密度·{{ DENSITY_LABEL[density] }}</button>
        <button v-if="on" type="button" class="hf-btn" data-test="wpaper-full" @click="toggleFullscreen">全屏</button>
      </div>
    </header>

    <div v-if="on" class="wpp-screen" :class="weatherClass" :style="style" data-test="wallpaper-screen">
      <div class="wpp-sky" aria-hidden="true">
        <span v-for="i in 18" :key="i" class="wpp-drop" :style="{ left: (i * 37 % 100) + '%', animationDelay: (i % 6) + 's' }"></span>
      </div>

      <header class="wpp-top">
        <span class="wpp-date">{{ dateText }}</span>
        <span class="wpp-lunar">{{ lunar ? `农历 ${lunar.monthName}${lunar.dayName}` : '' }}</span>
      </header>

      <div class="wpp-clock" data-test="wpaper-clock">{{ clockText }}</div>

      <div class="wpp-cond" data-test="wpaper-weather">
        <span class="wpp-wicon">{{ weather.weather.value.icon }}</span>
        <span>{{ weatherText }}</span>
      </div>

      <div class="wpp-ganzhi">{{ ganzhiText }}</div>

      <div class="wpp-mid">
        <div class="wpp-pillars" data-test="wpaper-pillars">
          <div v-for="p in ([['年', bazi.year.ganzhi], ['月', bazi.month.ganzhi], ['日', bazi.day.ganzhi], ['时', bazi.hour.ganzhi]] as Array<[string, string]>)" :key="p[0]" class="wpp-pillar">
            <small>{{ p[0] }}</small><b>{{ p[1] }}</b>
          </div>
        </div>
        <div class="wpp-term" data-test="wpaper-term">
          <small>节气</small><b>{{ term?.name ?? '—' }}</b>
        </div>
      </div>

      <!-- 六爻装卦：六亲 / 纳甲 / 六神 / 世应，从上到下六爻 -->
      <div v-if="showDivination" class="wpp-liuyao" data-test="wpaper-liuyao">
        <div class="wpp-sec-title">六爻 · {{ liuyao.benGua }} → {{ liuyao.bianGua }} <span class="wpp-sec-meta">{{ liuyao.palace }}宫·{{ liuyao.palaceType }} · 第{{ liuyao.movingAt }}爻动</span></div>
        <div class="wpp-yao-list">
          <div
            v-for="y in [...liuyao.yao].reverse()" :key="y.n"
            class="wpp-yao" :class="{ 'is-moving': y.moving, 'is-world': y.world, 'is-response': y.response }"
          >
            <span class="wpp-yao-sym">{{ y.yang ? '▬▬▬' : '▬ ▬' }}</span>
            <span class="wpp-yao-sixqin">{{ y.sixQin }}</span>
            <span class="wpp-yao-na">{{ y.naJia }}</span>
            <span class="wpp-yao-god">{{ y.sixGod }}</span>
            <span v-if="y.world" class="wpp-yao-mark">世</span>
            <span v-else-if="y.response" class="wpp-yao-mark">应</span>
          </div>
        </div>
        <div v-if="showDetail" class="wpp-fushen" data-test="wpaper-fushen">
          <span v-if="liuyao.hiddenSpirits.length" class="wpp-fushen-label">伏神</span>
          <span v-for="h in liuyao.hiddenSpirits" :key="h.sixQin" class="wpp-fushen-item" :title="`伏${h.position}爻·飞神${h.flyingGod}·${h.naJia}`">{{ h.sixQin }}<small>伏{{ h.position }}</small></span>
          <span v-if="!liuyao.hiddenSpirits.length" class="wpp-fushen-none">六亲俱全·无伏神</span>
        </div>
      </div>

      <!-- 大六壬天地盘：月将加时，十二天将围成圈，中心为课式 -->
      <div v-if="showDivination" class="wpp-liuren" data-test="wpaper-liuren">
        <div class="wpp-sec-title">大六壬 · {{ liuren.monthGod }}将加{{ liuren.hourBranch }}时 <span class="wpp-sec-meta">{{ liuren.dayNight }}贵 · 旬空{{ liuren.emptyBranches.join('') }}</span></div>
        <div class="wpp-liuren-grid">
          <div
            v-for="p in liuren.palaces" :key="p.earth"
            class="wpp-palace" :class="{ 'is-noble': p.general === '贵人' }"
            :title="`${p.earth}宫 · 天盘${p.heaven} · ${p.general}`"
          >
            <span class="wpp-palace-god">{{ p.general }}</span>
            <span class="wpp-palace-heaven">{{ p.heaven }}</span>
            <span class="wpp-palace-earth">{{ p.earth }}</span>
          </div>
          <div class="wpp-liuren-core">
            <span class="wpp-core-label">三传</span>
            <span class="wpp-core-passes">{{ liuren.threePasses.join(' → ') }}</span>
            <span class="wpp-core-method">{{ liuren.passMethod }}<em v-if="liuren.passStatus === 'partial'" class="wpp-core-partial" title="该课体取传细则简化，三传仅供参考，非完整排盘">·细则简化</em></span>
          </div>
        </div>
        <div class="wpp-liuren-foot">
          <span v-for="c in liuren.courses" :key="c.n">{{ c.n }}课 {{ c.lower }}上{{ c.god }}</span>
        </div>
      </div>

      <div v-if="showDivination" class="wpp-qimen" data-test="wpaper-qimen">
        <div class="wpp-qimen-title">奇门 · {{ qimen.mode }}{{ qimen.ju }}局·{{ qimen.yuan }} <span class="wpp-sec-meta">值符{{ qimen.zhiFu }} · 值使{{ qimen.zhiShi }}</span></div>
        <div class="wpp-grid">
          <div
            v-for="c in qimen.cells" :key="c.n" class="wpp-cell"
            :class="{ mid: c.n === 5, 'is-zhifu': c.god === '值符', 'is-zhishi': c.gate === qimen.zhiShi }"
            :style="{ gridRow: c.row, gridColumn: c.col }"
            :data-test="'wpaper-cell-' + c.n" :data-palace="c.name"
          >
            <span class="wpp-cell-top">
              <span class="wpp-cell-palace">{{ c.name }}</span>
              <span class="wpp-cell-god">{{ c.god || '中' }}</span>
            </span>
            <span class="wpp-cell-stem">{{ c.heavenStem }}<small>{{ c.earthStem }}</small></span>
            <span class="wpp-cell-sub" :class="{ 'is-key': c.gate === qimen.zhiShi }">{{ c.star }}{{ c.gate ? ' · ' + c.gate : '' }}</span>
            <span v-if="showDetail && relationTagsOf(c.relations).length" class="wpp-cell-rel" :title="relationTagsOf(c.relations).join(' · ')">{{ relationTagsOf(c.relations).join('/') }}</span>
          </div>
        </div>
        <div class="wpp-qimen-foot" data-test="wpaper-qimen-foot">
          <span>旬首 {{ qimen.xunShou }}</span>
          <span>空亡 {{ qimen.xunkong.branches.join('') }}</span>
          <span>驿马 {{ qimen.yima?.branch ?? maXing }}</span>
          <span v-if="showDetail" class="wpp-rel-note" data-test="wpaper-relations">关系量只标客观宫位生克，不判吉凶</span>
        </div>
      </div>

      <div class="wpp-almanac" data-test="wpaper-almanac">
        <div class="wpp-yiji">
          <span class="wpp-yi"><b>宜</b>{{ yiText }}</span>
          <span class="wpp-ji"><b>忌</b>{{ jiText }}</span>
        </div>
        <div class="wpp-fields">
          <span>{{ almanac.chong }}{{ almanac.sha }}</span>
          <span>{{ almanac.god }}·{{ almanac.track }}</span>
          <span>{{ almanac.building }}日</span>
          <span>纳音 {{ almanac.nayin }}</span>
          <span>{{ almanac.mansion }}</span>
          <span>{{ almanac.luminary }}曜{{ almanac.luminaryPlanet ? '·' + almanac.luminaryPlanet : '' }}</span>
          <span>八卦 {{ liuyao.upper }}上{{ liuyao.lower }}下</span>
          <span>六壬 {{ liuren.passMethod }}</span>
        </div>
        <div class="wpp-disclaimer">传统说法与民俗口径，只作参照，不作吉凶判断与行动建议</div>
      </div>
    </div>
    <p v-else class="wpp-off" data-test="wpaper-off">一屏总览：天气 · 时间 · 四柱 · 节气 · 九宫盘。配色默认跟随大主题，调过日历色则跟随日历。</p>
  </section>
</template>

<style scoped>
.wallpaper-wrap { padding: var(--hf-s-lg); border: 1px solid var(--card-border, var(--border-color)); border-radius: var(--hf-r-lg); background: var(--bg-surface); color: var(--text-primary); }
.wpp-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.wpp-title { margin: 0; font-size: calc(15px * var(--hf-font-scale, 1)); font-weight: 600; color: var(--sr-accent-text, var(--text-primary)); }
.wpp-actions { display: flex; align-items: center; gap: 10px; }
.wpp-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: calc(12px * var(--hf-font-scale, 1)); cursor: pointer; }
.wpp-toggle input { accent-color: var(--sr-accent, var(--accent)); }
.wpp-btn { padding: 3px 12px; font-size: calc(11px * var(--hf-font-scale, 1)); cursor: pointer; border: 1px solid var(--border-color); border-radius: var(--hf-r-pill, 999px); background: transparent; color: var(--text-secondary); }
.wpp-off { margin: 10px 0 0; font-size: calc(11px * var(--hf-font-scale, 1)); color: var(--text-secondary); }

.wpp-screen {
  position: relative; overflow: hidden; margin-top: 12px; padding: 22px;
  min-height: 560px; border-radius: 18px; color: #f2ede6;
  background: radial-gradient(ellipse at 20% 0%, rgba(var(--wp-accent-rgb), 0.28) 0%, transparent 55%),
              linear-gradient(165deg, #232a38 0%, #151a26 55%, #10131c 100%);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
}
.wpp-screen.wp-bg--rain, .wpp-screen.wp-bg--thunderstorm {
  background: radial-gradient(ellipse at 20% 0%, rgba(var(--wp-accent-rgb), 0.22) 0%, transparent 55%),
              linear-gradient(165deg, #1b2836 0%, #121a26 55%, #0d1119 100%);
}
.wpp-screen.wp-bg--clear {
  background: radial-gradient(ellipse at 20% 0%, rgba(var(--wp-accent-rgb), 0.34) 0%, transparent 55%),
              linear-gradient(165deg, #2a2d3a 0%, #191b26 55%, #11131b 100%);
}
.wpp-sky { position: absolute; inset: 0; pointer-events: none; }
.wpp-drop { position: absolute; top: -12%; width: 1px; height: 46px; background: linear-gradient(to bottom, transparent, rgba(210, 225, 245, 0.28)); animation: wpaper-fall 11s var(--hf-ease-linear) infinite; }
@keyframes wpaper-fall { 0% { transform: translateY(-10%); opacity: 0; } 20% { opacity: 0.7; } 100% { transform: translateY(2400%); opacity: 0; } }
.wpp-screen.wp-bg--clear .wpp-drop, .wpp-screen.wp-bg--partly-cloudy .wpp-drop { display: none; }

.wpp-top { position: relative; display: flex; justify-content: space-between; gap: 12px; font-size: calc(12px * var(--hf-font-scale, 1)); opacity: 0.86; }
.wpp-clock { position: relative; margin: 18px 0 6px; font-size: clamp(52px, 12vw, 104px); font-weight: 300; line-height: 0.95; letter-spacing: -3px; }
.wpp-cond { position: relative; display: flex; align-items: center; gap: 8px; font-size: calc(13px * var(--hf-font-scale, 1)); opacity: 0.9; }
.wpp-wicon { font-size: calc(18px * var(--hf-font-scale, 1)); }
.wpp-ganzhi { position: relative; margin-top: 6px; font-size: calc(11px * var(--hf-font-scale, 1)); opacity: 0.7; letter-spacing: 1px; }
.wpp-mid { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin: 22px 0 16px; }
.wpp-pillars, .wpp-term { display: flex; gap: 10px; flex-wrap: wrap; }
.wpp-pillars > div, .wpp-term { display: flex; flex-direction: column; align-items: center; gap: 2px; }
.wpp-pillars small, .wpp-term small { font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.6; }
.wpp-pillars b, .wpp-term b { font-size: calc(13px * var(--hf-font-scale, 1)); font-weight: 500; }
/* 六爻装卦：竖排六行，动爻高亮 */
.wpp-liuyao { position: relative; margin: 16px 0; }
.wpp-sec-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: calc(11px * var(--hf-font-scale, 1)); font-weight: 600; color: var(--wp-accent); margin-bottom: 7px; }
.wpp-sec-meta { font-size: calc(10px * var(--hf-font-scale, 1)); font-weight: 400; opacity: 0.65; }
.wpp-yao-list { display: grid; gap: 2px; }
.wpp-yao { display: grid; grid-template-columns: 48px 40px 44px 1fr auto; align-items: center; gap: 6px; padding: 2px 6px 2px 0; font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.82; border-bottom: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); }
.wpp-yao-sym { letter-spacing: -1px; opacity: 0.7; }
.wpp-yao-sixqin { color: var(--wp-accent); }
.wpp-yao-na { opacity: 0.9; }
.wpp-yao-god { opacity: 0.6; }
/* 伏神（密集档）：本卦六亲不全时自本宫纯卦取，一亲一伏 */
.wpp-fushen { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin-top: 6px; font-size: calc(10px * var(--hf-font-scale, 1)); }
.wpp-fushen-label { color: var(--wp-accent); font-weight: 600; }
.wpp-fushen-item { opacity: 0.82; }
.wpp-fushen-item small { font-size: calc(11px * var(--hf-font-scale, 1)); opacity: 0.6; margin-left: 2px; }
.wpp-fushen-none { opacity: 0.5; }
.wpp-yao-mark { font-size: calc(10px * var(--hf-font-scale, 1)); padding: 0 3px; border: 1px solid var(--wp-accent); border-radius: 3px; }
.wpp-yao.is-moving { opacity: 1; background: rgba(var(--wp-accent-rgb), 0.10); }
.wpp-yao.is-moving .wpp-yao-sym { color: var(--wp-accent); }
.wpp-yao.is-world .wpp-yao-mark { background: var(--wp-accent); color: #10131c; }

/* 大六壬天地盘：4×4 网格，中宫为三传核心 */
.wpp-liuren { position: relative; margin: 16px 0; }
.wpp-liuren-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
.wpp-palace { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; min-height: 46px; padding: 3px; border: 1px solid rgba(var(--wp-accent-rgb), 0.2); border-radius: 6px; background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.03); }
.wpp-palace.is-noble { border-color: var(--wp-accent); background: rgba(var(--wp-accent-rgb), 0.14); }
.wpp-palace-god { font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.7; }
.wpp-palace-heaven { font-size: calc(15px * var(--hf-font-scale, 1)); font-weight: 600; color: var(--wp-accent); line-height: 1.05; }
.wpp-palace-earth { font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.62; }
.wpp-liuren-core { grid-column: 1 / -1; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 5px 8px; border: 1px solid rgba(var(--wp-accent-rgb), 0.32); border-radius: 6px; background: rgba(var(--wp-accent-rgb), 0.10); }
.wpp-core-label { font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.65; }
.wpp-core-passes { font-size: calc(13px * var(--hf-font-scale, 1)); font-weight: 600; letter-spacing: 2px; color: var(--wp-accent); }
.wpp-core-method { font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.6; }
.wpp-core-partial { font-style: normal; margin-left: 4px; padding: 0 3px; border: 1px solid rgba(var(--wp-accent-rgb), 0.45); border-radius: 3px; color: var(--wp-accent); opacity: 0.9; }
.wpp-liuren-foot { display: flex; flex-wrap: wrap; gap: 3px 10px; margin-top: 6px; font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.62; }

.wpp-qimen { position: relative; }
.wpp-qimen-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: calc(11px * var(--hf-font-scale, 1)); font-weight: 600; color: var(--wp-accent); opacity: 0.9; margin-bottom: 8px; }
.wpp-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; max-width: 560px; }
.wpp-cell {
  display: flex; flex-direction: column; align-items: center; gap: 1px;
  min-height: 68px; padding: 5px; border-radius: 8px;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.045); border: 1px solid rgba(var(--wp-accent-rgb), 0.18);
}
.wpp-cell.mid { background: rgba(var(--wp-accent-rgb), 0.12); }
.wpp-cell.is-zhifu { border-color: var(--wp-accent); background: rgba(var(--wp-accent-rgb), 0.16); }
.wpp-cell.is-zhishi { border-style: dashed; border-color: var(--wp-accent); }
.wpp-cell-top { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; width: 100%; }
.wpp-cell-palace { font-size: calc(10px * var(--hf-font-scale, 1)); font-weight: 600; color: var(--wp-accent); }
.wpp-cell-god { font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.65; }
.wpp-cell-stem { font-size: calc(18px * var(--hf-font-scale, 1)); font-weight: 600; color: var(--wp-accent); line-height: 1.1; }
.wpp-cell-stem small { font-size: calc(11px * var(--hf-font-scale, 1)); font-weight: 400; opacity: 0.6; margin-left: 3px; }
.wpp-cell-sub { font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.72; text-align: center; }
.wpp-cell-sub.is-key { font-weight: 700; opacity: 0.95; }
/* 关系量角标（密集档）：门迫/门制/空亡/驿马/入墓/击刑/伏吟，只标客观事实 */
.wpp-cell-rel { font-size: calc(11px * var(--hf-font-scale, 1)); line-height: 1.15; text-align: center; color: var(--wp-accent); opacity: 0.85; }
.wpp-qimen-foot { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 7px; font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.7; }
.wpp-rel-note { flex-basis: 100%; opacity: 0.55; font-size: calc(11px * var(--hf-font-scale, 1)); }

.wpp-almanac {
  position: relative; margin-top: 14px; padding: 10px 12px;
  border: 1px solid rgba(var(--wp-accent-rgb), 0.22); border-radius: 10px;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.03);
}
.wpp-yiji { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: calc(11px * var(--hf-font-scale, 1)); line-height: 1.5; }
.wpp-yiji > span { display: block; min-width: 0; }
.wpp-yiji b { display: inline-block; margin-right: 5px; padding: 0 4px; border-radius: 4px; font-size: calc(10px * var(--hf-font-scale, 1)); }
.wpp-yi b { background: rgba(var(--wp-accent-rgb), 0.28); }
.wpp-ji b { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14); }
.wpp-fields { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 8px; font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.8; }
.wpp-disclaimer { margin-top: 8px; font-size: calc(10px * var(--hf-font-scale, 1)); opacity: 0.55; }
@media (max-width: 560px) { .wpp-yiji { grid-template-columns: 1fr; } }

/* 全屏投屏：竖屏锁屏图版式——内容收窄成海报列居中，氛围底铺满，字号随视口等比放大。
   横屏 16:9 下中央保留约 1:2 竖版信息列，两侧由渐变背景自然延伸，避免内容挤在左上角。 */
.wpp-screen:fullscreen {
  display: flex; flex-direction: column; align-items: center;
  justify-content: flex-start; gap: 0;
  padding: 4vh 4vw; border-radius: 0; overflow: auto;
}
.wpp-screen:fullscreen > *:not(.wpp-sky) {
  width: min(100%, 560px); flex: 0 0 auto;
}
.wpp-screen:fullscreen .wpp-clock { font-size: clamp(80px, 14vh, 180px); }
.wpp-screen:fullscreen .wpp-top { font-size: clamp(14px, 2.2vh, 24px); }
.wpp-screen:fullscreen .wpp-cond { font-size: clamp(15px, 2.4vh, 26px); }
.wpp-screen:fullscreen .wpp-wicon { font-size: clamp(20px, 3.4vh, 38px); }
.wpp-screen:fullscreen .wpp-ganzhi { font-size: clamp(13px, 2vh, 22px); }
.wpp-screen:fullscreen .wpp-pillars b, .wpp-screen:fullscreen .wpp-term b { font-size: clamp(15px, 2.4vh, 26px); }
.wpp-screen:fullscreen .wpp-pillars small, .wpp-screen:fullscreen .wpp-term small { font-size: clamp(11px, 1.7vh, 18px); }
.wpp-screen:fullscreen .wpp-sec-title { font-size: clamp(13px, 2vh, 22px); }
.wpp-screen:fullscreen .wpp-sec-meta { font-size: clamp(11px, 1.7vh, 18px); }
.wpp-screen:fullscreen .wpp-yao { font-size: clamp(12px, 1.9vh, 21px); grid-template-columns: 68px 56px 62px 1fr auto; }
.wpp-screen:fullscreen .wpp-yao span { white-space: nowrap; }
.wpp-screen:fullscreen .wpp-yao-mark { font-size: clamp(11px, 1.7vh, 18px); }
.wpp-screen:fullscreen .wpp-palace-god, .wpp-screen:fullscreen .wpp-palace-earth,
.wpp-screen:fullscreen .wpp-core-label, .wpp-screen:fullscreen .wpp-core-method,
.wpp-screen:fullscreen .wpp-liuren-foot, .wpp-screen:fullscreen .wpp-cell-palace,
.wpp-screen:fullscreen .wpp-cell-god, .wpp-screen:fullscreen .wpp-cell-sub,
.wpp-screen:fullscreen .wpp-qimen-foot { font-size: clamp(11px, 1.6vh, 17px); }
.wpp-screen:fullscreen .wpp-palace-heaven { font-size: clamp(20px, 3vh, 32px); }
.wpp-screen:fullscreen .wpp-core-passes { font-size: clamp(17px, 2.6vh, 28px); }
.wpp-screen:fullscreen .wpp-cell-stem { font-size: clamp(24px, 3.6vh, 40px); }
.wpp-screen:fullscreen .wpp-yiji { font-size: clamp(13px, 2vh, 22px); }
.wpp-screen:fullscreen .wpp-fields { font-size: clamp(11px, 1.7vh, 18px); }
.wpp-screen:fullscreen .wpp-disclaimer { font-size: clamp(11px, 1.6vh, 17px); }
</style>
