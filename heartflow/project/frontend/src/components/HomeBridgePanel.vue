<template>
  <section class="hbp" data-test="home-bridge-panel" aria-label="家·桥接总览">
    <header class="hf-panel-head hbp-head">
      <div class="hbp-head-text">
        <h3 class="hf-panel-title hbp-title">🏠 家·桥接总览</h3>
        <p class="hf-panel-sub hbp-sub">健康度 · 房间热力 · 活动节律 · 装饰留痕 · 归家指引 — 一屏守望家的每个房间</p>
      </div>
      <span class="hbp-health" :class="`hbp-health--${healthKey}`" data-test="hbp-health">
        {{ health.score }} · {{ healthLabel }}
      </span>
    </header>

    <!-- 家健康度 -->
    <div class="hbp-block" data-test="hbp-health-block">
      <span class="hbp-block-label">家健康度</span>
      <div class="hbp-dims">
        <div class="hbp-dim" v-for="d in dimRows" :key="d.key" data-test="hbp-dim">
          <span class="hbp-dim-name">{{ d.label }}</span>
          <div class="hbp-dim-bar"><div class="hbp-dim-fill" :style="{ width: `${d.value}%`, background: d.color }"></div></div>
          <b class="hbp-dim-value">{{ d.value }}<i>%</i></b>
        </div>
      </div>
      <ul v-if="health.suggestions.length" class="hbp-sug-list" data-test="hbp-sug">
        <li v-for="(s, i) in health.suggestions" :key="i" class="hbp-sug-item">✦ {{ s }}</li>
      </ul>
    </div>

    <!-- 房间热力图 -->
    <div v-if="heatmapRows.length" class="hbp-block" data-test="hbp-heatmap">
      <span class="hbp-block-label">房间热力图</span>
      <div class="hbp-heat-row">
        <div v-for="r in heatmapRows" :key="r.roomId" class="hbp-heat" data-test="hbp-heat">
          <div class="hbp-heat-head">
            <span class="hbp-heat-icon" :style="{ '--hbp-heat-src': r.color }">{{ r.roomName.charAt(0) }}</span>
            <span class="hbp-heat-name">{{ r.roomName }}</span>
          </div>
          <div class="hbp-heat-metrics">
            <span class="hbp-heat-m">到访 {{ r.visitCount }}</span>
            <span class="hbp-heat-m">活力 {{ r.activityScore }}</span>
            <span class="hbp-heat-m">情绪 {{ r.moodScore }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 活动时间线 -->
    <div v-if="timelineRows.length" class="hbp-block" data-test="hbp-timeline">
      <span class="hbp-block-label">近 14 天活动节律</span>
      <div class="hbp-tl-list">
        <div v-for="t in timelineRows" :key="t.date" class="hbp-tl" data-test="hbp-tl">
          <span class="hbp-tl-date">{{ t.date.slice(5) }}</span>
          <div class="hbp-tl-bar"><div class="hbp-tl-fill" :style="{ width: tlPct(t.count) }"></div></div>
          <span class="hbp-tl-count">{{ t.count }}<i>次</i></span>
        </div>
      </div>
    </div>

    <!-- 装饰使用排行 -->
    <div v-if="decoRows.length" class="hbp-block" data-test="hbp-deco">
      <span class="hbp-block-label">装饰使用排行</span>
      <div class="hbp-deco-list">
        <div v-for="d in decoRows" :key="d.name" class="hbp-deco" data-test="hbp-deco-item">
          <span class="hbp-deco-icon">{{ d.icon }}</span>
          <span class="hbp-deco-name">{{ d.name }}</span>
          <span class="hbp-deco-type">{{ decoTypeLabel(d.type) }}</span>
          <b class="hbp-deco-count">{{ d.count }}<i>处</i></b>
        </div>
      </div>
    </div>

    <!-- 房间推荐 -->
    <div v-if="recRows.length" class="hbp-block" data-test="hbp-recs">
      <span class="hbp-block-label">归家指引</span>
      <ul class="hbp-recs-list">
        <li v-for="(r, i) in recRows" :key="`${r.roomId}-${i}`" class="hbp-recs-item" :class="`hbp-prio-${r.priority}`" data-test="hbp-recs-item">
          <span class="hbp-recs-tag" :class="`tag-${r.priority}`">{{ prioLabel(r.priority) }}</span>
          <span class="hbp-recs-icon">{{ r.roomIcon }}</span>
          <span class="hbp-recs-body">
            <b class="hbp-recs-name">{{ r.roomName }}</b>
            <span class="hbp-recs-reason">{{ r.reason }}</span>
            <span class="hbp-recs-act">建议：{{ r.suggestedActivity }} · {{ r.estimatedDuration }} 分钟</span>
          </span>
        </li>
      </ul>
    </div>

    <p v-if="emptyAll" class="hbp-empty" data-test="hbp-empty">
      家的空间还没有痕迹。进入一个房间，放下一件装饰、记录一次感受，总览将随之显影。
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useHomeBridge } from '../modules/home/home-bridge'

const bridge = useHomeBridge()

const health = computed(() => bridge.homeHealth.value)
const heatmapRows = computed(() => bridge.roomHeatmap.value)
const timelineRows = computed(() => bridge.activityTimeline.value)
const decoRows = computed(() => bridge.decorationUsageRanking.value)
const recRows = computed(() => bridge.roomRecommendations.value)

const DIM_META: { key: keyof typeof health.value; label: string; color: string }[] = [
  { key: 'roomCoverage', label: '房间覆盖', color: '#8a9a7a' },
  { key: 'decorationRate', label: '装饰完成', color: '#d0b269' },
  { key: 'interactionActivity', label: '交互活跃', color: '#6b9fc4' },
  { key: 'atmosphereDiversity', label: '氛围多样', color: '#c46a5a' },
  { key: 'moodHealth', label: '情绪健康', color: '#a479b0' },
]

const dimRows = computed(() =>
  DIM_META.map(d => ({ key: d.key, label: d.label, color: d.color, value: Number(health.value[d.key]) || 0 }))
)

const healthKey = computed(() => {
  const s = health.value.score
  return s >= 80 ? 'flourish' : s >= 60 ? 'stable' : s >= 40 ? 'growing' : s >= 20 ? 'sprout' : 'idle'
})

const healthLabel = computed(() => {
  const s = health.value.score
  return s >= 80 ? '丰盈' : s >= 60 ? '安稳' : s >= 40 ? '生长' : s >= 20 ? '萌芽' : '待启'
})

const maxTimeline = computed(() => Math.max(1, ...timelineRows.value.map(t => t.count)))

const emptyAll = computed(() =>
  health.value.score === 0 &&
  heatmapRows.value.length === 0 &&
  timelineRows.value.length === 0 &&
  decoRows.value.length === 0 &&
  recRows.value.length === 0
)

const PRIO_LABEL: Record<string, string> = { high: '高', medium: '中', low: '低' }
function prioLabel(p: string): string { return PRIO_LABEL[p] ?? p }

const DECO_TYPE_LABEL: Record<string, string> = {
  light: '光', plant: '植', furniture: '具', ornament: '饰', craft: '手',
}
function decoTypeLabel(t: string): string { return DECO_TYPE_LABEL[t] ?? t }

function tlPct(count: number): string {
  return `${Math.max(3, Math.round((count / maxTimeline.value) * 100))}%`
}
</script>

<style scoped>
.hbp {
  /* W2 第十九批：原代码 color: var(--ink, #2b2f36)，但 --ink 全仓从未定义，
     故两主题均回落 #2b2f36；深底下继承文字成「深底深字」（实测 rgb(43,47,54)，
     对深卡底仅 1.3~2.5:1）。修复策略（值守恒优先）：
     ① 根保留原字面量 #2b2f36 ⇒ 浅底逐字节不变（仍是原 #2b2f36）；
     ② 仅深底下由 html:not([data-bg="light"]) .hbp 覆写为 --text-primary（亮暖白），
        浅底不匹配 ⇒ 浅底零影响。
     ★ 不能写成 var(--text-primary, #2b2f36)：浅底 --text-primary 解析为 #1f1b16，
        会偏离原 #2b2f36 ⇒ 违反值守恒。 */
  color: #2b2f36;
  font-family: var(--hf-font, inherit);
}
.hbp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-sm);
}
.hbp-title { margin: 0; font-size: 1.1rem; font-weight: var(--hf-fw-bold); letter-spacing: 0.02em; }
/* W2 第十九批 · 深底对比度收口（浅底逐字节不变）。
   根因：本组件是「浅底设计」——文字靠祖先 opacity 稀释（0.55~0.82）表达弱化层级，
   卡片底用半透明白 rgba(var(--hf-white-rgb), 0.5)。深底下白卡叠深底合成中灰
   rgb(133,133,135)，深色文字压上去仅 1.15~3.63:1（实测 83 处违规）。
   修法（沿用 W2 组件级令牌 + 祖先 opacity 稀释改底色范式）：
   ① 每个稀释点改消费 --w2-hbp-*-fg，fallback 保留原 opacity 效果 ⇒ 深底惰性时不变；
   ② 深底下由 [data-bg="light"] 的对偶块（:root 深底段）把 opacity 归 1 并给不透明色，
      同时把白卡底换成深色卡底（rgba(255,255,255,0.06)，项目既有 --bg-card 语义）。
   浅底段无需覆写 ⇒ 浅底渲染逐字节不变。 */
.hbp-sub { margin: var(--hf-s-xxs) 0 0; font-size: 0.78rem; color: var(--w2-hbp-sub-fg, inherit); opacity: var(--w2-hbp-sub-op, 0.66); }
.hbp-health {
  font-size: 0.8rem; font-weight: var(--hf-fw-semibold); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-10); border: 1px solid var(--hf-overlay-black-1);
}
.hbp-health--flourish { color: #4a6b4a; }
.hbp-health--stable { color: #7a6236; }
.hbp-health--growing { color: #4f6d90; }
.hbp-health--sprout { color: #9c5b4d; }
.hbp-health--idle { color: #7a7f88; }
.hbp-block {
  border: 1px solid var(--hf-overlay-black-1); border-radius: var(--hf-r-md); padding: var(--hf-s-md) var(--hf-s-md);
  background: rgba(var(--hf-white-rgb), 0.34); margin-top: var(--hf-s-sm);
}
.hbp-block-label {
  display: block; font-size: 0.72rem; font-weight: var(--hf-fw-bold); letter-spacing: 0.08em;
  opacity: var(--w2-hbp-block-label-op, 0.62); margin-bottom: var(--hf-s-sm); text-transform: uppercase;
  color: var(--w2-hbp-block-label-fg, inherit);
}
.hbp-dims { display: grid; grid-template-columns: repeat(5, 1fr); gap: var(--hf-s-sm); }
.hbp-dim { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.hbp-dim-name { font-size: 0.72rem; opacity: var(--w2-hbp-dim-name-op, 0.78); color: var(--w2-hbp-dim-name-fg, inherit); }
.hbp-dim-bar { height: 6px; border-radius: var(--hf-r-hair); background: rgba(var(--hf-black-rgb), 0.07); overflow: hidden; }
.hbp-dim-fill { height: 100%; border-radius: var(--hf-r-hair); }
.hbp-dim-value { font-size: 0.82rem; } .hbp-dim-value i { font-style: normal; opacity: var(--w2-hbp-unit-op, 0.55); font-size: 0.62rem; color: var(--w2-hbp-unit-fg, inherit); }
.hbp-sug-list { margin: var(--hf-s-sm) 0 0; padding: 0; list-style: none; }
.hbp-sug-item { font-size: 0.78rem; padding: var(--hf-s-xxs) 0; opacity: var(--w2-hbp-sug-item-op, 0.82); color: var(--w2-hbp-sug-item-fg, inherit); }
.hbp-heat-row { display: grid; grid-template-columns: repeat(auto-fill, minmax(126px, 1fr)); gap: var(--hf-s-sm); }
.hbp-heat { border: 1px solid rgba(var(--hf-black-rgb), 0.05); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); background: var(--w2-hbp-heat-bg, rgba(var(--hf-white-rgb), 0.5)); }
.hbp-heat-head { display: flex; align-items: center; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-xs); }
.hbp-heat-icon { width: 20px; height: 20px; border-radius: var(--hf-r-xs); display: grid; place-items: center; font-size: 0.7rem; color: var(--hf-white); background: var(--hbp-heat-src, var(--hf-white)); }
.hbp-heat-name { font-size: 0.8rem; font-weight: var(--hf-fw-semibold); }
.hbp-heat-metrics { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); }
.hbp-heat-m { font-size: 0.7rem; opacity: var(--w2-hbp-heat-m-op, 0.7); color: var(--w2-hbp-heat-m-fg, inherit); }
.hbp-tl-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.hbp-tl { display: flex; align-items: center; gap: var(--hf-s-sm); }
.hbp-tl-date { flex: 0 0 34px; font-size: 0.7rem; opacity: var(--w2-hbp-tl-date-op, 0.72); color: var(--w2-hbp-tl-date-fg, inherit); }
.hbp-tl-bar { flex: 1; height: 8px; border-radius: var(--hf-r-xs); background: rgba(var(--hf-black-rgb), 0.07); overflow: hidden; }
.hbp-tl-fill { height: 100%; border-radius: var(--hf-r-xs); background: var(--accent-blue); }
.hbp-tl-count { flex: 0 0 42px; text-align: right; font-size: 0.78rem; } .hbp-tl-count i { font-style: normal; opacity: var(--w2-hbp-unit-op, 0.55); font-size: 0.62rem; color: var(--w2-hbp-unit-fg, inherit); }
.hbp-deco-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.hbp-deco { display: flex; align-items: center; gap: var(--hf-s-sm); }
.hbp-deco-icon { width: 20px; text-align: center; }
.hbp-deco-name { flex: 1; font-size: 0.82rem; font-weight: var(--hf-fw-semibold); }
.hbp-deco-type { font-size: 0.7rem; opacity: var(--w2-hbp-deco-type-op, 0.6); color: var(--w2-hbp-deco-type-fg, inherit); }
.hbp-deco-count { font-size: 0.78rem; } .hbp-deco-count i { font-style: normal; opacity: var(--w2-hbp-unit-op, 0.55); font-size: 0.62rem; color: var(--w2-hbp-unit-fg, inherit); }
.hbp-recs-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.hbp-recs-item {
  display: flex; align-items: flex-start; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md); background: rgba(var(--hf-white-rgb), 0.45); border-left: 3px solid transparent;
}
.hbp-recs-item.hbp-prio-high { border-left-color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.hbp-recs-item.hbp-prio-medium { border-left-color: #d0b269; }
.hbp-recs-item.hbp-prio-low { border-left-color: #9aa0ab; }
.hbp-recs-tag { font-size: 0.66rem; font-weight: var(--hf-fw-bold); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: var(--hf-overlay-black-1); }
.hbp-recs-tag.tag-high { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); color: var(--hf-white); }
.hbp-recs-tag.tag-medium { background: #d0b269; color: var(--hf-white); }
.hbp-recs-tag.tag-low { background: var(--hf-overlay-black-10); color: var(--hf-white); }
.hbp-recs-icon { font-size: 1.05rem; }
.hbp-recs-body { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.hbp-recs-name { font-size: 0.84rem; }
.hbp-recs-reason { font-size: 0.74rem; opacity: var(--w2-hbp-recs-reason-op, 0.78); color: var(--w2-hbp-recs-reason-fg, inherit); }
.hbp-recs-act { font-size: 0.7rem; opacity: var(--w2-hbp-recs-act-op, 0.6); color: var(--w2-hbp-recs-act-fg, inherit); }
.hbp-empty { font-size: 0.8rem; opacity: var(--w2-hbp-empty-op, 0.66); color: var(--w2-hbp-empty-fg, inherit); padding: var(--hf-s-sm) 0 var(--hf-s-xs); }
@media (max-width: 639px) {
  .hbp-dims { grid-template-columns: repeat(2, 1fr); }
}

/* ---- W2 第十九批 · 深底对比度收口（浅底逐字节不变）----
   根因：本组件是「浅底设计」——文字靠祖先 opacity 稀释（0.55~0.82）表达弱化层级，
   卡片底用半透明白 rgba(var(--hf-white-rgb), 0.5)。深底下白卡叠深底合成中灰
   rgb(133,133,135)，深色文字压上去仅 1.15~3.63:1（实测 83 处违规）。
   修法（沿用 W2 组件级令牌 + 祖先 opacity 稀释改底色范式）：
   ① 上方各稀释点已改为消费 --w2-hbp-*-fg / --w2-hbp-*-op，fallback 保留原 opacity
      与原 color（inherit）⇒ 浅底渲染逐字节不变；
   ② 本块在深底下把 opacity 归 1 并改用**不透明颜色令牌**表达层级，
      同时把白卡底换成项目既有 --bg-card 语义（rgba(255,255,255,0.06)）。
   取值依据：深卡底 rgb(25,25,29) 上，暖白 alpha 1.0 → 13.43:1，
              0.85 → 9.96:1，0.75 → 8.01:1，均远超门槛 4.5 且保留层级差。
   ★ 深底限定用 html:not([data-bg="light"]) 前缀（而非 :global）：
     Vue scoped 编译后为 html:not([data-bg="light"]) .hbp-x[data-v-xxx] ——
     html 部分保持全局、scope 属性落在组件类上 ⇒ 既限定深底又保住 scoped 隔离，
     浅底（html[data-bg="light"]）不匹配 ⇒ 浅底零影响。 */
html:not([data-bg="light"]) .hbp { color: var(--text-primary); }
html:not([data-bg="light"]) .hbp-heat { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); }

/* 主文字层：opacity 归 1，颜色用不透明暖白 */
html:not([data-bg="light"]) .hbp-sub { --w2-hbp-sub-op: 1; --w2-hbp-sub-fg: rgba(232, 224, 216, 0.85); }
html:not([data-bg="light"]) .hbp-block-label { --w2-hbp-block-label-op: 1; --w2-hbp-block-label-fg: rgba(232, 224, 216, 0.85); }
html:not([data-bg="light"]) .hbp-dim-name { --w2-hbp-dim-name-op: 1; --w2-hbp-dim-name-fg: rgba(232, 224, 216, 0.85); }
html:not([data-bg="light"]) .hbp-sug-item { --w2-hbp-sug-item-op: 1; --w2-hbp-sug-item-fg: rgba(232, 224, 216, 0.85); }
html:not([data-bg="light"]) .hbp-heat-m { --w2-hbp-heat-m-op: 1; --w2-hbp-heat-m-fg: rgba(232, 224, 216, 0.85); }
html:not([data-bg="light"]) .hbp-tl-date { --w2-hbp-tl-date-op: 1; --w2-hbp-tl-date-fg: rgba(232, 224, 216, 0.85); }
html:not([data-bg="light"]) .hbp-recs-reason { --w2-hbp-recs-reason-op: 1; --w2-hbp-recs-reason-fg: rgba(232, 224, 216, 0.85); }
html:not([data-bg="light"]) .hbp-recs-act { --w2-hbp-recs-act-op: 1; --w2-hbp-recs-act-fg: rgba(232, 224, 216, 0.75); }
html:not([data-bg="light"]) .hbp-deco-type { --w2-hbp-deco-type-op: 1; --w2-hbp-deco-type-fg: rgba(232, 224, 216, 0.75); }
html:not([data-bg="light"]) .hbp-empty { --w2-hbp-empty-op: 1; --w2-hbp-empty-fg: rgba(232, 224, 216, 0.85); }

/* 单位后缀层（原 opacity 0.55，最弱） */
html:not([data-bg="light"]) .hbp-dim-value i,
html:not([data-bg="light"]) .hbp-tl-count i,
html:not([data-bg="light"]) .hbp-deco-count i { --w2-hbp-unit-op: 1; --w2-hbp-unit-fg: rgba(232, 224, 216, 0.75); }

/* 进度条轨道：深底下 rgba(black,0.07) 几乎不可见 ⇒ 改用半透明白（与卡底同族） */
html:not([data-bg="light"]) .hbp-dim-bar,
html:not([data-bg="light"]) .hbp-tl-bar { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); }

/* 第二十一批 · 收口第19批遗漏的容器背景（home-space 深底实测：block/recs 仍半透明白→中灰/浅灰，
   致内部文字对比崩塌）。仅动深底，浅底逐字节不变。 */
html:not([data-bg="light"]) .hbp-block { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
html:not([data-bg="light"]) .hbp-recs-item {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
}
/* recs-tag 标签：深底改用更深的优先级色背景（backgroundColor 改变，主探针可识别），白字达标 */
html:not([data-bg="light"]) .hbp-recs-tag.tag-high { background: #a8503f; }
html:not([data-bg="light"]) .hbp-recs-tag.tag-medium { background: #8a6a1f; }
html:not([data-bg="light"]) .hbp-recs-tag.tag-low { background: #3f444c; }
/* heat-icon 首字母块：深底用 !important 暗底覆盖 inline 房间色（backgroundColor 改变，主探针可识别），白字达标 */
html:not([data-bg="light"]) .hbp-heat-icon { background: rgba(0, 0, 0, 0.4) !important; }
/* 健康药丸：深底背景原为浅透明白（叠深底=中灰），致文字对比崩塌 ⇒ 改深卡底 */
html:not([data-bg="light"]) .hbp-health { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); }
/* 健康状态色：深底提亮版（原色在深卡底仅 ~1.3:1） */
html:not([data-bg="light"]) .hbp-health--flourish { color: #8fbf8f; }
html:not([data-bg="light"]) .hbp-health--stable { color: #dcbb6a; }
html:not([data-bg="light"]) .hbp-health--growing { color: #93b8dc; }
html:not([data-bg="light"]) .hbp-health--sprout { color: #dd9889; }
html:not([data-bg="light"]) .hbp-health--idle { color: #aeb4bc; }


/* 第55批 A4 浅底：heat-icon 内联房间色是中亮彩色，白字 2.32~4.00 不足；黑字对最暗色 rgb(106,90,74) 上限仅 3.16 物理无解。
   根治：inline 只传 CSS 变量，浅底用 color-mix 把房间色浅化到 30%（探针读 backgroundColor 可见），文字翻深墨。深底仍由既有 !important 暗底覆盖，值守恒。 */
[data-bg="light"] .hbp-heat-icon { background: color-mix(in srgb, var(--hbp-heat-src, #888) 30%, white); color: #17130d; }
/* recs-tag 白字压中亮优先级色不足 ⇒ 浅底翻深墨；深墨 α 弱文字提 α */
[data-bg="light"] .hbp-recs-tag { color: #17130d; }
[data-bg="light"] .hbp-recs-act { --w2-hbp-recs-act-op: 1; --w2-hbp-recs-act-fg: rgba(43,47,54,0.92); }
[data-bg="light"] .hbp-block-label { --w2-hbp-block-label-op: 1; --w2-hbp-block-label-fg: rgba(43,47,54,0.92); }
[data-bg="light"] .hbp-sub { --w2-hbp-sub-op: 1; --w2-hbp-sub-fg: rgba(43,47,54,0.92); }
[data-bg="light"] .hbp-health { color: #3a4050; }
</style>