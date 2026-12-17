<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance cm">
    <!-- 统一房间壳层 -->
    <RoomLayout
      :headless="shellProps.embedded"
      title="本地组件目录"
      kicker="可视化组件 · 本地配置"
      data-enter
    >
      <template #meta>
        <!-- Overview cards -->
        <div data-enter class="cm-overview">
      <div class="cm-overview-card">
        <div class="cm-overview-value">{{ totalCount }}</div>
        <div class="cm-overview-label">组件总数</div>
      </div>
      <div class="cm-overview-card">
        <div class="cm-overview-value">{{ installedCount }}</div>
        <div class="cm-overview-label">已启用</div>
      </div>
      <div class="cm-overview-card">
        <div class="cm-overview-value">{{ categories.length }}</div>
        <div class="cm-overview-label">分类数</div>
      </div>
    </div>
      </template>

    <!-- 分类筛选 -->
    <div data-enter class="cm-filter-bar">
      <button
        v-for="cat in categories"
        :key="cat.key"
        class="cm-filter-btn"
        :class="{ active: activeCategory === cat.key }"
        @click="activeCategory = cat.key"
      >
        {{ cat.icon }} {{ cat.label }}
      </button>
    </div>

    <!-- 组件网格 -->
    <div data-enter class="cm-grid">
      <EmptyState
        v-if="filteredComponents.length === 0"
        icon="🔌"
        title="该分类暂无组件"
        hint="换个分类看看，或稍后再来"
      />
      <template v-else>
      <article
        v-for="comp in filteredComponents"
        :key="comp.id"
        class="cm-card"
        :class="{ 'cm-card--active': comp.enabled }"
      >
        <!-- 组件预览 -->
        <div class="cm-preview" :style="{ '--preview-color': comp.color }">
          <svg viewBox="0 0 120 80" class="cm-preview-svg" :style="{ color: comp.color }">
            <!-- 折线图 -->
            <template v-if="comp.type === 'line'">
              <polyline points="10,65 30,40 50,55 70,20 90,35 110,15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.8" />
              <circle cx="10" cy="65" r="2.5" fill="currentColor" opacity="0.6" />
              <circle cx="30" cy="40" r="2.5" fill="currentColor" opacity="0.6" />
              <circle cx="50" cy="55" r="2.5" fill="currentColor" opacity="0.6" />
              <circle cx="70" cy="20" r="2.5" fill="currentColor" opacity="0.6" />
              <circle cx="90" cy="35" r="2.5" fill="currentColor" opacity="0.6" />
              <circle cx="110" cy="15" r="2.5" fill="currentColor" opacity="0.6" />
              <path d="M10,65 L30,40 L50,55 L70,20 L90,35 L110,15 L110,80 L10,80 Z" fill="currentColor" opacity="0.06" />
            </template>
            <!-- 柱状图 -->
            <template v-else-if="comp.type === 'bar'">
              <rect x="12" y="50" width="12" height="20" rx="2" fill="currentColor" opacity="0.7" />
              <rect x="28" y="35" width="12" height="35" rx="2" fill="currentColor" opacity="0.6" />
              <rect x="44" y="45" width="12" height="25" rx="2" fill="currentColor" opacity="0.7" />
              <rect x="60" y="20" width="12" height="50" rx="2" fill="currentColor" opacity="0.5" />
              <rect x="76" y="40" width="12" height="30" rx="2" fill="currentColor" opacity="0.7" />
              <rect x="92" y="25" width="12" height="45" rx="2" fill="currentColor" opacity="0.6" />
            </template>
            <!-- 环状图 -->
            <template v-else-if="comp.type === 'ring'">
              <circle cx="60" cy="40" r="28" fill="none" stroke="currentColor" stroke-width="8" opacity="0.15" />
              <path d="M60,12 A28,28 0 1,1 35,18" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" opacity="0.7" />
              <path d="M35,18 A28,28 0 0,1 80,15" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" opacity="0.5" />
              <circle cx="60" cy="40" r="10" fill="currentColor" opacity="0.1" />
            </template>
            <!-- 散点图 -->
            <template v-else-if="comp.type === 'scatter'">
              <circle cx="15" cy="55" r="4" fill="currentColor" opacity="0.6" />
              <circle cx="35" cy="30" r="5" fill="currentColor" opacity="0.7" />
              <circle cx="50" cy="60" r="3" fill="currentColor" opacity="0.5" />
              <circle cx="65" cy="25" r="6" fill="currentColor" opacity="0.6" />
              <circle cx="85" cy="50" r="4" fill="currentColor" opacity="0.7" />
              <circle cx="100" cy="20" r="3" fill="currentColor" opacity="0.5" />
              <circle cx="45" cy="20" r="4" fill="currentColor" opacity="0.4" />
              <circle cx="75" cy="65" r="5" fill="currentColor" opacity="0.5" />
            </template>
            <!-- 面积图 -->
            <template v-else-if="comp.type === 'area'">
              <path d="M10,60 Q30,30 50,45 T90,25 T110,20 L110,75 L10,75 Z" fill="currentColor" opacity="0.12" />
              <path d="M10,60 Q30,30 50,45 T90,25 T110,20" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.7" />
            </template>
            <!-- 热力图 -->
            <template v-else-if="comp.type === 'heatmap'">
              <rect x="10" y="15" width="22" height="18" rx="2" fill="currentColor" opacity="0.8" />
              <rect x="34" y="15" width="22" height="18" rx="2" fill="currentColor" opacity="0.4" />
              <rect x="58" y="15" width="22" height="18" rx="2" fill="currentColor" opacity="0.6" />
              <rect x="82" y="15" width="22" height="18" rx="2" fill="currentColor" opacity="0.3" />
              <rect x="10" y="36" width="22" height="18" rx="2" fill="currentColor" opacity="0.3" />
              <rect x="34" y="36" width="22" height="18" rx="2" fill="currentColor" opacity="0.7" />
              <rect x="58" y="36" width="22" height="18" rx="2" fill="currentColor" opacity="0.5" />
              <rect x="82" y="36" width="22" height="18" rx="2" fill="currentColor" opacity="0.8" />
              <rect x="10" y="57" width="22" height="18" rx="2" fill="currentColor" opacity="0.6" />
              <rect x="34" y="57" width="22" height="18" rx="2" fill="currentColor" opacity="0.4" />
              <rect x="58" y="57" width="22" height="18" rx="2" fill="currentColor" opacity="0.7" />
              <rect x="82" y="57" width="22" height="18" rx="2" fill="currentColor" opacity="0.5" />
            </template>
            <!-- 雷达图 -->
            <template v-else-if="comp.type === 'radar'">
              <polygon points="60,12 100,35 85,72 35,72 20,35" fill="none" stroke="currentColor" stroke-width="0.8" opacity="0.2" />
              <polygon points="60,18 88,38 77,65 43,65 32,38" fill="none" stroke="currentColor" stroke-width="0.5" opacity="0.15" />
              <polygon points="60,24 76,41 69,58 51,58 44,41" fill="none" stroke="currentColor" stroke-width="0.5" opacity="0.1" />
              <polygon points="60,14 92,36 80,68 40,68 28,36" fill="currentColor" opacity="0.12" />
              <polygon points="60,14 92,36 80,68 40,68 28,36" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.6" />
              <circle cx="60" cy="14" r="2" fill="currentColor" />
              <circle cx="92" cy="36" r="2" fill="currentColor" />
              <circle cx="80" cy="68" r="2" fill="currentColor" />
              <circle cx="40" cy="68" r="2" fill="currentColor" />
              <circle cx="28" cy="36" r="2" fill="currentColor" />
            </template>
            <!-- 仪表盘 -->
            <template v-else-if="comp.type === 'gauge'">
              <path d="M15,70 A45,45 0 0,1 105,70" fill="none" stroke="currentColor" stroke-width="6" opacity="0.12" stroke-linecap="round" />
              <path d="M15,70 A45,45 0 0,1 85,28" fill="none" stroke="currentColor" stroke-width="6" opacity="0.6" stroke-linecap="round" />
              <line x1="60" y1="45" x2="60" y2="70" stroke="currentColor" stroke-width="2" opacity="0.7" stroke-linecap="round" />
              <circle cx="60" cy="70" r="4" fill="currentColor" opacity="0.4" />
            </template>
            <!-- 瀑布图 -->
            <template v-else-if="comp.type === 'waterfall'">
              <rect x="12" y="30" width="12" height="40" rx="2" fill="currentColor" opacity="0.7" />
              <line x1="24" y1="30" x2="28" y2="30" stroke="currentColor" stroke-width="1" opacity="0.4" />
              <rect x="28" y="45" width="12" height="25" rx="2" fill="currentColor" opacity="0.5" />
              <line x1="40" y1="45" x2="44" y2="45" stroke="currentColor" stroke-width="1" opacity="0.4" />
              <rect x="44" y="20" width="12" height="50" rx="2" fill="currentColor" opacity="0.6" />
              <line x1="56" y1="20" x2="60" y2="20" stroke="currentColor" stroke-width="1" opacity="0.4" />
              <rect x="60" y="35" width="12" height="35" rx="2" fill="currentColor" opacity="0.5" />
              <line x1="72" y1="35" x2="76" y2="35" stroke="currentColor" stroke-width="1" opacity="0.4" />
              <rect x="76" y="15" width="12" height="55" rx="2" fill="currentColor" opacity="0.7" />
              <line x1="88" y1="15" x2="92" y2="15" stroke="currentColor" stroke-width="1" opacity="0.4" />
              <rect x="92" y="40" width="12" height="30" rx="2" fill="currentColor" opacity="0.5" />
            </template>
            <!-- 箱线图 -->
            <template v-else-if="comp.type === 'boxplot'">
              <line x1="30" y1="15" x2="30" y2="70" stroke="currentColor" stroke-width="0.8" opacity="0.3" />
              <rect x="22" y="25" width="16" height="30" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" stroke-width="1" />
              <line x1="22" y1="40" x2="38" y2="40" stroke="currentColor" stroke-width="1.2" opacity="0.6" />
              <line x1="30" y1="15" x2="30" y2="25" stroke="currentColor" stroke-width="1" opacity="0.4" />
              <line x1="30" y1="55" x2="30" y2="70" stroke="currentColor" stroke-width="1" opacity="0.4" />
              <circle cx="30" cy="12" r="2" fill="currentColor" opacity="0.5" />
              <line x1="75" y1="20" x2="75" y2="65" stroke="currentColor" stroke-width="0.8" opacity="0.3" />
              <rect x="67" y="30" width="16" height="25" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" stroke-width="1" />
              <line x1="67" y1="42" x2="83" y2="42" stroke="currentColor" stroke-width="1.2" opacity="0.6" />
              <line x1="75" y1="20" x2="75" y2="30" stroke="currentColor" stroke-width="1" opacity="0.4" />
              <line x1="75" y1="55" x2="75" y2="65" stroke="currentColor" stroke-width="1" opacity="0.4" />
            </template>
            <!-- 桑基图 -->
            <template v-else-if="comp.type === 'sankey'">
              <path d="M8,22 L38,22 L38,58 L8,58 Z" fill="currentColor" opacity="0.5" />
              <path d="M38,24 C58,24 58,14 82,14 L112,14 L112,30 L82,30 C58,30 58,36 38,36 Z" fill="currentColor" opacity="0.28" />
              <path d="M38,40 C60,40 60,52 82,52 L112,52 L112,68 L82,68 C60,68 60,56 38,56 Z" fill="currentColor" opacity="0.22" />
              <rect x="8" y="22" width="30" height="36" rx="2" fill="none" stroke="currentColor" stroke-width="0.6" opacity="0.3" />
            </template>
            <!-- 时间线 -->
            <template v-else-if="comp.type === 'timeline'">
              <line x1="10" y1="40" x2="110" y2="40" stroke="currentColor" stroke-width="1" opacity="0.3" />
              <circle cx="28" cy="40" r="3.5" fill="currentColor" opacity="0.7" />
              <circle cx="60" cy="40" r="3.5" fill="currentColor" opacity="0.5" />
              <circle cx="92" cy="40" r="3.5" fill="currentColor" opacity="0.35" />
              <rect x="20" y="20" width="16" height="9" rx="2" fill="currentColor" opacity="0.45" />
              <rect x="52" y="51" width="16" height="9" rx="2" fill="currentColor" opacity="0.32" />
              <rect x="84" y="20" width="16" height="9" rx="2" fill="currentColor" opacity="0.22" />
              <line x1="28" y1="29" x2="28" y2="36" stroke="currentColor" stroke-width="0.8" opacity="0.3" />
              <line x1="60" y1="44" x2="60" y2="51" stroke="currentColor" stroke-width="0.8" opacity="0.3" />
              <line x1="92" y1="29" x2="92" y2="36" stroke="currentColor" stroke-width="0.8" opacity="0.3" />
            </template>
            <!-- 统计卡片 -->
            <template v-else-if="comp.type === 'stats-card'">
              <rect x="18" y="18" width="84" height="44" rx="5" fill="currentColor" opacity="0.1" stroke="currentColor" stroke-width="1" />
              <rect x="26" y="26" width="30" height="5" rx="2" fill="currentColor" opacity="0.35" />
              <rect x="26" y="37" width="44" height="12" rx="2" fill="currentColor" opacity="0.62" />
              <polyline points="74,50 82,44 88,47 96,38" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.75" stroke-linecap="round" />
            </template>
            <!-- 默认：折线图 -->
            <template v-else>
              <polyline points="10,65 30,40 50,55 70,20 90,35 110,15" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.7" />
            </template>
          </svg>
        </div>
        <!-- 组件信息 -->
        <div class="cm-card-body">
          <h3 class="cm-card-name">{{ comp.name }}</h3>
          <p class="cm-card-desc">{{ comp.description }}</p>
          <div class="cm-card-tags">
            <span class="cm-tag">{{ comp.category }}</span>
            <span class="cm-tag cm-tag--meta">{{ comp.size }}</span>
          </div>
        </div>
        <!-- 操作 -->
        <div class="cm-card-actions">
          <button
            class="cm-card-btn"
            :class="{ active: comp.enabled }"
            @click="toggleComponent(comp.id)"
          >
            {{ comp.enabled ? '已启用' : '启用' }}
          </button>
          <button class="cm-card-btn cm-card-btn--config" @click="openConfig(comp.id)">
            配置
          </button>
        </div>
      </article>
      </template>
    </div>

    <!-- 配置弹窗 -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="configComp" class="cm-modal-overlay" @click.self="configComp = null">
          <div class="cm-modal-card" role="dialog" aria-modal="true" :aria-label="`配置 · ${configComp.name}`">
            <h3 class="cm-modal-title">配置 · {{ configComp.name }}</h3>
            <div class="cm-modal-config">
              <div class="cm-config-row">
                <label class="cm-config-label">组件尺寸</label>
                <select
                  :value="configComp.size"
                  @change="onSizeChange"
                  class="cm-config-select"
                aria-label="组件尺寸" >
                  <option value="small">小</option>
                  <option value="medium">中</option>
                  <option value="large">大</option>
                </select>
              </div>
              <div class="cm-config-row">
                <label class="cm-config-label">显示图例</label>
                <div class="cm-config-toggle">
                  <button
                    class="cm-toggle-btn"
                    :class="{ active: configComp.showLegend }"
                    @click="configComp.showLegend = true"
                  >是</button>
                  <button
                    class="cm-toggle-btn"
                    :class="{ active: !configComp.showLegend }"
                    @click="configComp.showLegend = false"
                  >否</button>
                </div>
              </div>
              <div class="cm-config-row">
                <label class="cm-config-label">显示网格</label>
                <div class="cm-config-toggle">
                  <button
                    class="cm-toggle-btn"
                    :class="{ active: configComp.showGrid }"
                    @click="configComp.showGrid = true"
                  >是</button>
                  <button
                    class="cm-toggle-btn"
                    :class="{ active: !configComp.showGrid }"
                    @click="configComp.showGrid = false"
                  >否</button>
                </div>
              </div>
              <div class="cm-config-row">
                <label class="cm-config-label">动画效果</label>
                <div class="cm-config-toggle">
                  <button
                    class="cm-toggle-btn"
                    :class="{ active: configComp.animated }"
                    @click="configComp.animated = true"
                  >开</button>
                  <button
                    class="cm-toggle-btn"
                    :class="{ active: !configComp.animated }"
                    @click="configComp.animated = false"
                  >关</button>
                </div>
              </div>
            </div>
            <div class="cm-modal-actions">
              <button class="cm-modal-btn cm-modal-btn--primary" @click="saveConfig()">
                完成
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
// B 批造物工坊内嵌：true 时隐藏原房间头，由父房间提供统一头部
const shellProps = defineProps<{ embedded?: boolean }>()
import { ref, computed } from 'vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useComponentMarket, type ComponentMarketItem } from '../modules/visualization'

const { entranceRef, entranceClass } = useViewEntrance()

// INCR-435：改接真实组件注册表。此前 categories / components 均为视图内
// 硬编码的假数据——引擎 13 个内置组件里的 sankey / timeline / stats-card
// 从未露面，启用态与配置弹窗的改动也只写本地 ref，刷新即丢。
const market = useComponentMarket()
const { categories, totalCount, installedCount } = market

const activeCategory = ref('all')


// ---- 计算属性 ----
const filteredComponents = computed(() => market.listByCategory(activeCategory.value))

// ---- 方法 ----
/** 启用/停用：写注册表 + 落盘 */
function toggleComponent(id: string) {
  market.toggle(id)
}

const configComp = ref<ComponentMarketItem | null>(null)

// Esc 关闭契约：配置弹窗打开时才响应（Esc = 放弃未保存的快照）
useEscapeDismiss(() => !!configComp.value, () => { configComp.value = null })
useBodyScrollLock(() => !!configComp.value)

function openConfig(id: string) {
  // 取快照副本编辑，未保存前不污染注册表
  const comp = market.find(id)
  if (comp) configComp.value = { ...comp }
}

/** 尺寸下拉变更：把原生 string 收敛为联合类型后写入快照 */
function onSizeChange(e: Event) {
  const v = (e.target as HTMLSelectElement).value
  if (configComp.value) configComp.value.size = v as ComponentMarketItem['size']
}

/** 保存配置改动（此前「完成」按钮只关闭弹窗，改动从未回流） */
function saveConfig() {
  const c = configComp.value
  if (!c) return
  market.update(c.id, {
    size: c.size,
    showLegend: c.showLegend,
    showGrid: c.showGrid,
    animated: c.animated,
  })
  configComp.value = null
}
</script>

<style scoped>
/* =========================================================
   Component Market — Warm Amber Theme
   All classes use cm- prefix.
   ========================================================= */

/* === Base Container === */
.cm {
  position: relative;
  max-width: 720px;
  margin: 0 auto;
  background: transparent;
  color: var(--text-primary);
  isolation: isolate;
  min-height: 100%;
}

/* Desktop content width customization: narrow screens keep original 720px, wide screens follow user setting */
@media (min-width: 1024px) {
  .cm { max-width: var(--hf-content-width-wide, 860px); }
}

.cm :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* Ambient glow */
.cm::before {
  content: '';
  position: fixed;
  top: -30%;
  left: 50%;
  translate: -50% 0;
  width: 700px;
  height: 700px;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.07) 0%, transparent 65%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.cm::after {
  content: '';
  position: fixed;
  bottom: -25%;
  right: -15%;
  width: 500px;
  height: 500px;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.04) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}


/* === Overview Cards === */
.cm-overview {
  display: flex;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}
.cm-overview-card {
  flex: 1;
  padding: var(--hf-s-lg) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  text-align: center;
  transition: border-color var(--hf-motion-lg) var(--hf-ease-base), background var(--hf-motion-lg) var(--hf-ease-base);
}
.cm-overview-card:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  background: var(--hf-overlay-white-2);
}
.cm-overview-value {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-light);
  color: var(--accent-text, var(--accent));
  line-height: 1.2;
  margin-bottom: var(--hf-s-xs);
}
.cm-overview-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
  letter-spacing: 1px;
}

/* === Filter Bar === */
.cm-filter-bar {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
  flex-wrap: wrap;
}
.cm-filter-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-surface);
  color: rgba(var(--text-primary-rgb), 0.6);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.cm-filter-btn:hover {
  background: var(--hf-overlay-white-4);
  color: var(--text-primary);
}
.cm-filter-btn.active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--text-primary);
}

/* === Component Grid === */
.cm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: var(--hf-s-md);
  position: relative;
  z-index: var(--hf-z-raised);
}

/* === Component Card === */
.cm-card {
  display: flex;
  flex-direction: column;
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  overflow: hidden;
  transition: border-color var(--hf-motion-lg) var(--hf-ease-base), background var(--hf-motion-lg) var(--hf-ease-base);
}
.cm-card:hover {
  background: var(--hf-overlay-white-2);
  border-color: rgba(var(--accent-rgb), 0.15);
}
.cm-card--active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.06);
}

/* === Preview === */
.cm-preview {
  padding: var(--hf-s-lg);
  background: var(--hf-overlay-black-7);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.06);
  display: flex;
  align-items: center;
  justify-content: center;
}
.cm-preview-svg {
  width: 100%;
  height: 80px;
  max-width: 200px;
}

/* === Card Body === */
.cm-card-body {
  padding: var(--hf-s-lg);
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cm-card-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  margin: 0;
}
.cm-card-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  margin: 0;
  line-height: 1.5;
}

/* === Tags === */
.cm-card-tags {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.cm-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-micro);
  color: var(--text-medium);
  background: var(--hf-overlay-white-2);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.cm-tag--meta {
  color: rgba(var(--accent-text-rgb), 0.85);
  border-color: rgba(var(--accent-rgb), 0.12);
}

/* === Card Actions === */
.cm-card-actions {
  display: flex;
  gap: var(--hf-s-sm);
  padding: 0 var(--hf-s-lg) var(--hf-s-lg);
}
.cm-card-btn {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.cm-card-btn:hover {
  background: var(--hf-overlay-white-4);
  border-color: rgba(var(--accent-rgb), 0.25);
}
.cm-card-btn.active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--text-primary);
}
.cm-card-btn--config {
  border-color: rgba(var(--accent-rgb), 0.08);
  color: rgba(var(--text-primary-rgb), 0.6);
}
[data-bg="light"] .cm-card-btn--config {
  color: rgba(var(--text-primary-rgb), 0.9);
}
.cm-card-btn--config:hover {
  color: var(--text-primary);
}

/* === Modal === */
.cm-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-dialog);
  background: var(--hf-overlay-black-13);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-2xl);
}
.cm-modal-card {
  width: 100%;
  max-width: 420px;
  background: var(--bg-panel);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-2xl);
  max-height: 86vh;
  overflow-y: auto;
  box-shadow: 0 24px 48px rgba(0,0,0,0.4);
}
.cm-modal-title {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-regular);
  color: var(--text-primary);
  margin: 0 0 var(--hf-s-2xl);
  letter-spacing: 1px;
}
.cm-modal-config {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  margin-bottom: var(--hf-s-2xl);
}
.cm-config-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-lg);
}
.cm-config-label {
  font-size: var(--hf-f-sm);
  color: rgba(var(--text-primary-rgb), 0.6);
}
.cm-config-select {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  min-width: 80px;
}
.cm-config-toggle {
  display: flex;
  gap: var(--hf-s-xs);
}
.cm-toggle-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: var(--hf-overlay-white-1);
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.cm-toggle-btn.active {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--text-primary);
}
.cm-modal-actions {
  display: flex;
  justify-content: flex-end;
}
.cm-modal-btn {
  padding: var(--hf-s-sm) var(--hf-s-2xl);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.cm-modal-btn--primary {
  border: 1px solid var(--accent, #d4a574);
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--text-primary);
}
.cm-modal-btn--primary:hover {
  background: rgba(var(--accent-rgb), 0.25);
}

/* === Modal Transition === */
.modal-enter-active, .modal-leave-active {
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}
.modal-enter-from, .modal-leave-to {
  opacity: 0;
}
.modal-enter-active .cm-modal-card {
  animation: modal-in var(--hf-motion-lg) var(--hf-ease-base);
}
.modal-leave-active .cm-modal-card {
  animation: modal-in var(--hf-motion-md) var(--hf-ease-base) reverse;
}
@keyframes modal-in {
  from { transform: scale(0.96) translateY(8px); opacity: 0; }
  to { transform: scale(1) translateY(0); opacity: 1; }
}

/* === Responsive === */
@media (max-width: 860px) {
  .cm { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .cm-grid { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  .cm-title { font-size: var(--hf-f-2xl); }
}
@media (max-width: 639px) {
  .cm { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .cm-grid { grid-template-columns: 1fr; }
  .cm-card-actions { flex-direction: column; }
  .cm-card-btn { width: 100%; }
}
/* W2: cm-overview-label alpha 0.6 -> 0.75 for contrast */
[data-bg="light"] .cm-overview-label { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.75); }
</style>