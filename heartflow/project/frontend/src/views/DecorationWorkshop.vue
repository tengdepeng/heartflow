<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance decoration-workshop">
    <!-- 氛围背景 -->
    <div data-enter class="dw-ambient" aria-hidden="true">
      <div class="dw-glow dw-glow--top"></div>
      <div class="dw-glow dw-glow--bottom"></div>
    </div>

    <RoomLayout
      :headless="shellProps.embedded"
      title="殿堂装修工坊"
      kicker="雕琢殿堂的每一寸肌理"
      align="center"
      content-first
      data-enter
    >

    <!-- 概览卡片 -->
    <div class="overview-cards" :class="{ 'overview-cards--empty': !hasAnyStats }">
      <div class="overview-card">
        <span class="overview-num">{{ toolCount }}</span>
        <span class="overview-label">装修工具</span>
      </div>
      <div class="overview-card">
        <span class="overview-num">{{ scenePresetCount }}</span>
        <span class="overview-label">场景预设</span>
      </div>
      <div class="overview-card">
        <span class="overview-num">{{ interactionRuleCount }}</span>
        <span class="overview-label">交互规则</span>
      </div>
      <div class="overview-card">
        <span class="overview-num">{{ carrierCount }}</span>
        <span class="overview-label">载体</span>
      </div>
      <span v-if="!hasAnyStats" class="overview-empty">尚无装修数据 · 从下方挑一件工具开始</span>
    </div>

    <!-- 工具分类网格 -->
    <section data-enter class="dw-section">
      <h2 class="section-label">
        <span class="section-label-icon">🛠</span>
        装修工具集
      </h2>
      <div class="tool-grid">
        <div
          v-for="tool in tools"
          :key="tool.id"
          class="tool-card"
          role="button"
          tabindex="0"
          :aria-label="'打开工具 ' + tool.name"
          @click="navTo(tool.route)"
          @keydown.enter.prevent="navTo(tool.route)"
          @keydown.space.prevent="navTo(tool.route)"
        >
          <div class="tool-icon-wrap">
            <span class="tool-icon">{{ tool.icon }}</span>
          </div>
          <div class="tool-info">
            <h3 class="tool-name">{{ tool.name }}</h3>
            <p class="tool-desc">{{ tool.description }}</p>
          </div>
          <div class="tool-status">
            <span :class="['status-dot', tool.status === 'complete' ? 'dot-green' : 'dot-yellow']"></span>
            <span class="status-text">{{ tool.status === 'complete' ? '已就绪' : '完善中' }}</span>
          </div>
          <span class="tool-arrow">→</span>
        </div>
      </div>
    </section>

    <!-- 场景编排（customization·useSceneSequences/useEnvironmentTemplates，INCR-223 面板集成） -->
    <section data-enter class="dw-section">
      <h2 class="section-label">
        <span class="section-label-icon">🎬</span>
        场景编排
      </h2>
      <div class="dw-orchestration-grid">
        <SceneSequencePanel />
        <EnvironmentTemplatePanel />
      </div>
    </section>

    <!-- 载体动画与材质混合（customization·carrier-advanced，INCR-407 面板集成） -->
    <section data-enter class="dw-section">
      <h2 class="section-label">
        <span class="section-label-icon">🎭</span>
        载体动画与材质混合
      </h2>
      <CarrierAnimationPanel />
    </section>

    <!-- 装修历史 -->
    <section data-enter class="dw-section" v-if="recentHistory.length > 0">
      <h2 class="section-label">
        <span class="section-label-icon">📋</span>
        最近装修记录
      </h2>
      <div class="history-list">
        <div
          v-for="item in recentHistory"
          :key="item.id"
          class="history-item"
        >
          <span class="history-icon">{{ item.icon }}</span>
          <div class="history-body">
            <span class="history-action">{{ item.action }}</span>
            <span class="history-detail">{{ item.detail }}</span>
          </div>
          <span class="history-time">{{ formatTime(item.time) }}</span>
        </div>
      </div>
    </section>

    <!-- 快捷操作 -->
    <section data-enter class="dw-section">
      <h2 class="section-label">
        <span class="section-label-icon">⚡</span>
        快捷操作
      </h2>
      <div class="quick-actions">
        <button class="quick-btn" @click="navTo('/environment-editor')">
          <span class="quick-icon">🎨</span>
          <span class="quick-label">调整环境</span>
        </button>
        <button class="quick-btn" @click="navTo('/carrier-editor')">
          <span class="quick-icon">💎</span>
          <span class="quick-label">编辑载体</span>
        </button>
        <button class="quick-btn" @click="navTo('/scene-editor')">
          <span class="quick-icon">🏞</span>
          <span class="quick-label">编辑场景</span>
        </button>
        <button class="quick-btn" @click="navTo('/space-customizer')">
          <span class="quick-icon">📐</span>
          <span class="quick-label">定制空间</span>
        </button>
        <button class="quick-btn" @click="navTo('/style-market')">
          <span class="quick-icon">🎭</span>
          <span class="quick-label">风格市场</span>
        </button>
        <button class="quick-btn" @click="navTo('/interaction-config')">
          <span class="quick-icon">🔗</span>
          <span class="quick-label">交互配置</span>
        </button>
      </div>
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
// B 批造物工坊内嵌：true 时隐藏原房间头，由父房间提供统一头部
const shellProps = defineProps<{ embedded?: boolean }>()
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useScenes } from '../modules/scene'
import { useCarrier } from '../modules/carrier'
import { useInteractionConfigs } from '../modules/interaction'
import { useDecorationHistory } from '../modules/decoration-history'
import SceneSequencePanel from '../components/SceneSequencePanel.vue'
import EnvironmentTemplatePanel from '../components/EnvironmentTemplatePanel.vue'
import CarrierAnimationPanel from '../components/CarrierAnimationPanel.vue'
import RoomLayout from '../components/RoomLayout.vue'
import { formatDateTime as formatTime } from '../utils/time'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()

// ---- 工具定义 ----
interface DecorationTool {
  id: string
  name: string
  icon: string
  description: string
  route: string
  status: 'complete' | 'wip'
  category: string
}

const tools: DecorationTool[] = [
  {
    id: 'environment',
    name: '环境编辑器',
    icon: '🎨',
    description: '调整全局环境参数：背景氛围、光色、密度、字体、过渡动画',
    route: '/environment-editor',
    status: 'complete',
    category: '基础',
  },
  {
    id: 'carrier',
    name: '载体编辑器',
    icon: '💎',
    description: '设计玉珠载体形态：圆球、结晶、火焰、种子，配光效与色彩',
    route: '/carrier-editor',
    status: 'complete',
    category: '基础',
  },
  {
    id: 'scene',
    name: '场景编辑器',
    icon: '🏞',
    description: '编排家空间的内部场景：门厅、卧室、厨房等区域可视化布局',
    route: '/scene-editor',
    status: 'complete',
    category: '空间',
  },
  {
    id: 'space-customizer',
    name: '空间定制器',
    icon: '📐',
    description: '自定义空间维度配置：布局、主题、交互行为、视觉风格',
    route: '/space-customizer',
    status: 'complete',
    category: '空间',
  },
  {
    id: 'interaction',
    name: '交互配置',
    icon: '🔗',
    description: '配置元素交互规则：手势绑定、点击行为、拖拽、悬停效果',
    route: '/interaction-config',
    status: 'wip',
    category: '交互',
  },
  {
    id: 'material',
    name: '材质工坊',
    icon: '🧱',
    description: '管理材质类型与预设：玻璃、金属、木质、石材、布艺等',
    route: '/material-workshop',
    status: 'complete',
    category: '材质',
  },
  {
    id: 'component',
    name: '组件市场',
    icon: '🧩',
    description: '浏览和安装可复用 UI 组件：卡片、面板、导航、表单等',
    route: '/component-market',
    status: 'complete',
    category: '组件',
  },
  {
    id: 'style',
    name: '风格市场',
    icon: '🎭',
    description: '浏览和切换风格包：暖琥珀、深夜食堂、水墨禅意等',
    route: '/style-market',
    status: 'complete',
    category: '风格',
  },
  {
    id: 'template',
    name: '模板市场',
    icon: '📋',
    description: '浏览和套用页面模板：仪表盘、笔记页、相册、时间线等',
    route: '/template-market',
    status: 'complete',
    category: '模板',
  },
]

const toolCount = computed(() => tools.length)
// 手机端零值统计降为一行引导；桌面仍显示原始统计，数据口径不变
const hasAnyStats = computed(() => toolCount.value > 0 || scenePresetCount.value > 0)

// ---- 响应式数据源（共享模块级 ref，编辑器修改后即时反映） ----
const { scenes, load: loadScenes } = useScenes()
const { carriers, load: loadCarriers } = useCarrier()
const { configs: interactionConfigs, load: loadInteractionConfigs } = useInteractionConfigs()

const scenePresetCount = computed(() => scenes.value.length)
const carrierCount = computed(() => (carriers.value?.length ?? 0))
const interactionRuleCount = computed(() =>
  interactionConfigs.value.reduce((sum, c) => sum + (c.rules?.length || 0), 0),
)

const { historyItems: recentHistory, load: loadHistory } = useDecorationHistory()

onMounted(() => {
  loadScenes()
  loadCarriers()
  loadInteractionConfigs()
  loadHistory()
})

// ---- 导航 ----
function navTo(path: string) {
  router.push(path)
}

// ---- 工具函数 ----
</script>

<style scoped>
/* =============================================
   殿堂装修工坊 · 统一入口
   雕琢殿堂的每一寸肌理
   ============================================= */

.decoration-workshop {
  position: relative;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0 0 var(--hf-s-5xl);
  background: transparent;
}

.decoration-workshop :deep(.room-layout__body) {
  padding: 0;
  gap: 0;
}

.decoration-workshop::before,
.decoration-workshop::after {
  content: '';
  position: absolute;
  top: 0;
  width: 40%;
  height: 100%;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.decoration-workshop::before {
  left: 0;
  background: radial-gradient(ellipse 600px 80% at 0% 50%, rgba(var(--accent-rgb), 0.05) 0%, transparent 70%);
}

.decoration-workshop::after {
  right: 0;
  background: radial-gradient(ellipse 600px 80% at 100% 50%, rgba(var(--accent-rgb), 0.05) 0%, transparent 70%);
}

/* ---- 氛围背景 ---- */
.dw-ambient {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.dw-glow {
  position: absolute;
  width: 600px;
  height: 600px;
  border-radius: 50%;
  filter: blur(150px);
  opacity: 0.06;
}

.dw-glow--top {
  top: -200px;
  left: -100px;
  background: var(--accent);
}

.dw-glow--bottom {
  bottom: -200px;
  right: -100px;
  background: var(--accent);
}


/* ---- 概览卡片 ---- */
.overview-cards {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-xl) var(--hf-s-3xl) 0;
}

.overview-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  min-width: 80px;
}

.overview-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.overview-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

/* ---- 内容区 ---- */
.dw-section {
  position: relative;
  z-index: var(--hf-z-raised);
  padding: var(--hf-s-xl) var(--hf-s-3xl) 0;
}

.section-label {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
  margin-bottom: var(--hf-s-md);
  font-weight: var(--hf-fw-medium);
}

.section-label-icon {
  font-size: var(--hf-icon-sm);
}

/* ---- 工具网格 ---- */
.tool-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: var(--hf-s-md);
}

.tool-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  cursor: pointer;
  transition: all var(--hf-motion-lg);
}

.tool-card:hover {
  transform: translateY(-2px);
  border-color: rgba(var(--accent-rgb), 0.15);
  box-shadow: var(--hf-shadow-sm);
}

.tool-icon-wrap {
  width: 40px;
  height: 40px;
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tool-icon {
  font-size: var(--hf-icon-md);
}

.tool-info {
  flex: 1;
  min-width: 0;
}

.tool-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-bottom: var(--hf-s-xxs);
}

.tool-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.tool-status {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.dot-green { background: var(--success); }
.dot-yellow { background: var(--warning); }

.status-text {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.tool-arrow {
  font-size: var(--hf-f-md);
  color: rgba(var(--accent-text-rgb), 0.85);
  flex-shrink: 0;
}

/* ---- 场景编排 ---- */
.dw-orchestration-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: var(--hf-s-md);
}

/* ---- 装修历史 ---- */
.history-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.history-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.04);
}

.history-icon {
  font-size: var(--hf-icon-sm);
  flex-shrink: 0;
}

.history-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.history-action {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.history-detail {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.history-time {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
  flex-shrink: 0;
}

/* ---- 快捷操作 ---- */
.quick-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}

.quick-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--accent-rgb), 0.05);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.quick-btn:hover {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text);
}

.quick-icon {
  font-size: var(--hf-icon-sm);
}

.quick-label {
  font-size: var(--hf-f-sm);
}

/* ---- 响应式 ---- */
@media (max-width: 768px) {
  .tool-grid {
    grid-template-columns: 1fr;
  }
  .dw-orchestration-grid {
    grid-template-columns: 1fr;
  }
  .overview-cards {
    flex-wrap: wrap;
  }
}

/* 手机首屏 IA：零值统计降为一行引导（桌面零变化） */
.overview-empty { display: none; }
@media (max-width: 639px) {
  .overview-cards--empty .overview-card,
  .pm-overview-cards--empty .pm-overview-card,
  .sr-stats-row--empty .sr-stat-card { display: none; }
  .overview-empty {
    display: block;
    width: 100%;
    text-align: center;
    font-size: var(--hf-f-xs);
    color: var(--accent-text);
  }
}
</style>