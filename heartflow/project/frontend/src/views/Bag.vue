<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance bag-view">
    <!-- 行囊氛围背景 -->
    <div data-enter class="bag-ambient" aria-hidden="true">
      <div class="bag-glow bag-glow--top"></div>
      <div class="bag-glow bag-glow--bottom"></div>
      <!-- 行囊条纹 + 指南针装饰 -->
      <div class="bag-deco" aria-hidden="true">
        <svg viewBox="0 0 400 800" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" stroke-width="0.5" opacity="0.03">
            <line x1="0" y1="60" x2="400" y2="60" />
            <line x1="0" y1="120" x2="400" y2="120" />
            <line x1="0" y1="180" x2="400" y2="180" />
            <line x1="0" y1="240" x2="400" y2="240" />
            <line x1="0" y1="300" x2="400" y2="300" />
            <line x1="0" y1="360" x2="400" y2="360" />
            <line x1="0" y1="420" x2="400" y2="420" />
            <line x1="0" y1="480" x2="400" y2="480" />
            <line x1="0" y1="540" x2="400" y2="540" />
            <line x1="0" y1="600" x2="400" y2="600" />
            <line x1="0" y1="660" x2="400" y2="660" />
            <line x1="0" y1="720" x2="400" y2="720" />
          </g>
          <!-- 指南针 -->
          <g opacity="0.025">
            <circle cx="200" cy="400" r="60" stroke="currentColor" stroke-width="1" />
            <circle cx="200" cy="400" r="40" stroke="currentColor" stroke-width="0.5" />
            <polygon points="200,340 207,390 200,400 193,390" fill="currentColor" />
            <polygon points="200,460 207,410 200,400 193,410" fill="currentColor" />
          </g>
          <!-- 行囊轮廓 -->
          <g opacity="0.02" stroke="currentColor" stroke-width="0.8">
            <path d="M140,220 Q140,180 200,180 Q260,180 260,220 L270,400 Q270,480 200,480 Q130,480 130,400 Z" fill="none" />
            <path d="M160,220 L160,180 Q160,140 200,140 Q240,140 240,180 L240,220" fill="none" />
          </g>
        </svg>
      </div>
      <div class="bag-compass-pulse"></div>
    </div>

    <!-- 通用氛围光晕 -->
    <div data-enter class="bag-atmos">
      <div class="atmos-warm-glow"></div>
    </div>

    <RoomLayout
      title="🎒 行囊"
      kicker="工作技能与工具"
      subtitle="随身携带的能力与资源，在职业旅途中不断积累与精进。"
      data-enter
    >
      <template #breadcrumb>
        <nav class="bag-breadcrumb">
          <router-link to="/home-space" class="bc-link">家</router-link>
          <span class="bc-sep">→</span>
          <router-link to="/worklog" class="bc-link">更漏</router-link>
          <span class="bc-sep">→</span>
          <span class="bc-current">行囊</span>
        </nav>
      </template>

    <!-- ===== 概览统计 ===== -->
    <section data-enter class="bag-section">
      <div class="bag-overview">
        <div class="bag-overview-stat">
          <span class="bos-value">{{ store.overview.totalItems }}</span>
          <span class="bos-label">总物品</span>
        </div>
        <div class="bag-overview-stat">
          <span class="bos-value">{{ store.overview.avgProficiency }}<span class="bos-unit">%</span></span>
          <span class="bos-label">平均熟练度</span>
        </div>
        <div class="bag-overview-stat">
          <span class="bos-value">{{ store.overview.masteredItems }}</span>
          <span class="bos-label">已精通</span>
        </div>
      </div>
    </section>

    <!-- ===== 搜索筛选 ===== -->
    <section data-enter class="bag-section">
      <div class="bag-search">
        <span class="bag-search-icon">🔍</span>
        <input
          v-model="store.searchQuery"
          type="text"
          class="bag-search-input"
          aria-label="搜索物品或标签"
          placeholder="搜索物品或标签..."
        />
        <button aria-label="清空搜索" v-if="store.searchQuery" class="bag-search-clear" @click="store.searchQuery = ''"><UiIcon name="close" /></button>
      </div>
    </section>

    <!-- ===== 物品分类网格 ===== -->
    <section data-enter class="bag-section">
      <h3 class="section-label">物品分类</h3>
      <div class="bag-categories-grid">
        <div
          v-for="cat in store.filteredCategories"
          :key="cat.id"
          class="bag-category-card hf-press hf-lift"
          :style="{ '--cat-color': cat.color }"
        >
          <div class="bcc-header">
            <span class="bcc-icon">{{ cat.icon }}</span>
            <span class="bcc-name">{{ cat.name }}</span>
          </div>
          <div
            class="bcc-proficiency"
            role="slider"
            tabindex="0"
            :aria-label="'调整' + cat.name + '熟练度'"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="cat.proficiency"
            @click="handleProficiencyClick($event, cat)"
            @keydown.enter.prevent="setProficiencyByStep(cat, cat.proficiency >= 100 ? -100 : 25)"
            @keydown.space.prevent="setProficiencyByStep(cat, cat.proficiency >= 100 ? -100 : 25)"
            @keydown.left.prevent="setProficiencyByStep(cat, -5)"
            @keydown.right.prevent="setProficiencyByStep(cat, 5)"
          >
            <div class="bcc-progress-track" title="点击调整熟练度">
              <div
                class="bcc-progress-fill"
                :style="{ width: cat.proficiency + '%' }"
              ></div>
            </div>
            <span class="bcc-progress-label">{{ cat.proficiency }}%</span>
          </div>
          <div class="bcc-items">
            <span
              v-for="item in cat.items"
              :key="item.name"
              class="bcc-tag"
              role="button"
              tabindex="0"
              :aria-label="'编辑物品 ' + item.name"
              @click="openEditModal(cat)"
              @keydown.enter="openEditModal(cat)"
            >
              {{ item.name }}
              <span class="bcc-tag-proficiency">·{{ item.proficiency }}</span>
            </span>
          </div>
          <EmptyState v-if="cat.items.length === 0" icon="📦" title="暂无记录" :glow="false" cta-label="" />
        </div>
      </div>
    </section>

    <!-- ===== 物品类别映射面板 ===== -->
    <section class="bag-section">
      <h3 class="section-label">📂 物品类别映射</h3>
      <div class="bag-cat-map">
        <div
          v-for="cat in store.categoryDistribution"
          :key="cat.value"
          class="bcm-card hf-press hf-lift"
          :style="{ '--bcm-color': cat.color, '--bcm-bg': cat.bgColor }"
        >
          <div class="bcm-header">
            <span class="bcm-icon">{{ cat.icon }}</span>
            <span class="bcm-label">{{ cat.label }}</span>
          </div>
          <div class="bcm-stats">
            <span class="bcm-count">{{ cat.itemCount }} 件</span>
            <span class="bcm-proficiency">{{ cat.proficiency }}%</span>
          </div>
          <div class="bcm-bar">
            <div class="bcm-bar-fill" :style="{ width: cat.proficiency + '%', background: cat.color }"></div>
          </div>
          <div class="bcm-growth">
            <span class="bcm-growth-icon">{{ getGrowthStage(cat.proficiency).icon }}</span>
            <span class="bcm-growth-name">{{ getGrowthStage(cat.proficiency).name }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 技能分析 ===== -->
    <section class="bag-section">
      <BagAnalyticsPanel />
    </section>

    <!-- ===== 行囊桥 · 总览（INCR-379 补挂载孤儿桥接 useBagBridge：技能概览/行囊健康度/技能雷达/成长趋势/熟练度预测/学习路径/技能推荐 聚合驾驶舱，薄委托只读呈现） ===== -->
    <section class="bag-section">
      <BagBridgePanel />
    </section>

    <!-- ===== 背包整理 ===== -->
    <section class="bag-section">
      <BagOrganizePanel />
    </section>

    <!-- ===== 物品进化（bag/evolution 引擎：进化统计/添加路径/可进化物品/进化路径，INCR-207） ===== -->
    <section class="bag-section">
      <BagEvolutionPanel />
    </section>

    <!-- ===== 成长轨迹 ===== -->
    <section class="bag-section">
      <div class="bag-section-header">
        <h3 class="section-label">成长轨迹</h3>
        <button class="bag-evo-add-btn" @click="store.showAddEvolution = true" title="添加成长轨迹">+ 添加</button>
      </div>
      <div class="bag-evolution">
        <div
          v-for="(evo, idx) in store.evolution"
          :key="idx"
          class="bag-evo-item"
          :style="{ '--evo-delay': idx * 0.08 + 's' }"
        >
          <span class="be-icon">{{ evo.icon }}</span>
          <div class="be-content">
            <span class="be-title">{{ evo.title }}</span>
            <span class="be-date">{{ evo.date }}</span>
          </div>
          <span class="be-level" :class="'be-level--' + evo.levelClass">{{ evo.levelLabel }}</span>
        </div>
        <EmptyState v-if="store.evolution.length === 0" icon="🌱" title="尚未记录成长轨迹" hint="开始使用工具和技能吧。" :glow="false" cta-label="" />
      </div>
    </section>

    <!-- ===== 外部应用启动台（INCR-300 补挂载孤儿组件 LauncherPanel：外部应用入口的增删改/分类重命名/排序/启动，消费 useLauncher(键 launcher:entries)，宿主内引擎唯一，零 props 自持读桥） ===== -->
    <section class="bag-section">
      <LauncherPanel />
    </section>

    <!-- ===== 底部导航 ===== -->
    <section class="bag-section">
      <div class="bag-footer-nav">
        <router-link to="/worklog" class="bag-nav-link hf-press">
          <span class="bnl-icon">⏳</span>
          <span class="bnl-text">返回更漏</span>
        </router-link>
        <router-link to="/home-space" class="bag-nav-link hf-press">
          <span class="bnl-icon">🏠</span>
          <span class="bnl-text">回到家的</span>
        </router-link>
        <router-link to="/craft" class="bag-nav-link hf-press">
          <span class="bnl-icon">🔧</span>
          <span class="bnl-text">匠庐</span>
        </router-link>
        <router-link to="/career" class="bag-nav-link hf-press">
          <span class="bnl-icon">🌐</span>
          <span class="bnl-text">业脉</span>
        </router-link>
      </div>
    </section>

    <!-- ===== 物品编辑模态框 ===== -->
    <div v-if="store.editingCategory" class="bag-modal-overlay" @click.self="closeModal">
      <div class="bag-modal" role="dialog" aria-modal="true" aria-label="编辑物品">
        <div class="bag-modal-header">
          <span class="bag-modal-title">
            {{ store.editingCategory.icon }} {{ store.editingCategory.name }} — 编辑物品
          </span>
          <button class="bag-modal-close" @click="closeModal" aria-label="关闭"><UiIcon name="close" /></button>
        </div>
        <div class="bag-modal-body">
          <div
            v-for="(item, idx) in store.editFormItems"
            :key="idx"
            class="bag-modal-item-row"
          >
            <div class="bmir-fields">
              <input
                v-model="item.name"
                type="text"
                class="bmir-input"
                :aria-label="`物品 ${idx + 1} 名称`"
                placeholder="物品名称"
              />
              <div class="bmir-proficiency">
                <span
                  v-for="n in 5"
                  :key="n"
                  class="bmir-star"
                  :class="{ 'bmir-star--active': n <= item.proficiency }"
                  role="button"
                  tabindex="0"
                  :aria-pressed="n <= item.proficiency"
                  :aria-label="'设置熟练度为 ' + n + '/5'"
                  @click="item.proficiency = n"
                  @keydown.enter.prevent="item.proficiency = n"
                  @keydown.space.prevent="item.proficiency = n"
                >★</span>
                <span class="bmir-star-label">{{ item.proficiency }}/5</span>
              </div>
              <input
                v-model="item.note"
                type="text"
                class="bmir-note"
                :aria-label="`物品 ${idx + 1} 备注（可选）`"
                placeholder="备注（可选）"
              />
            </div>
            <button class="bmir-remove" @click="removeItemFromEdit(idx)" title="移除物品"><UiIcon name="close" /></button>
          </div>
          <button class="bag-modal-add-item" @click="addItemToEdit">+ 添加物品</button>
        </div>
        <div class="bag-modal-footer">
          <button class="bag-modal-cancel" @click="closeModal">取消</button>
          <button class="bag-modal-save" @click="saveCategoryItems">保存</button>
        </div>
      </div>
    </div>

    <!-- ===== 添加成长轨迹模态框 ===== -->
    <div v-if="store.showAddEvolution" class="bag-modal-overlay" @click.self="store.showAddEvolution = false">
      <div class="bag-modal bag-modal--evo" role="dialog" aria-modal="true" aria-label="添加成长轨迹">
        <div class="bag-modal-header">
          <span class="bag-modal-title">🌱 添加成长轨迹</span>
          <button class="bag-modal-close" @click="store.showAddEvolution = false" aria-label="关闭"><UiIcon name="close" /></button>
        </div>
        <div class="bag-modal-body">
          <div class="bag-evo-form">
            <div class="bef-field">
              <label class="bef-label">图标</label>
              <input v-model="store.newEvoForm.icon" type="text" class="bef-input" aria-label="成长轨迹图标" placeholder="🌟" />
            </div>
            <div class="bef-field">
              <label class="bef-label">标题</label>
              <input v-model="store.newEvoForm.title" type="text" class="bef-input" aria-label="成长轨迹标题" placeholder="如：掌握 TypeScript 高级类型" />
            </div>
            <div class="bef-field">
              <label class="bef-label">日期</label>
              <input v-model="store.newEvoForm.date" type="date" class="bef-input" aria-label="成长轨迹日期" />
            </div>
            <div class="bef-field">
              <label class="bef-label">等级</label>
              <select v-model="store.newEvoForm.levelLabel" class="bef-input" aria-label="成长轨迹等级" @change="syncLevelClass">
                <option value="精通">精通</option>
                <option value="进阶">进阶</option>
                <option value="入门">入门</option>
                <option value="新增">新增</option>
              </select>
            </div>
          </div>
        </div>
        <div class="bag-modal-footer">
          <button class="bag-modal-cancel" @click="store.showAddEvolution = false">取消</button>
          <button class="bag-modal-save" :disabled="!store.newEvoForm.title" @click="addEvolution">添加</button>
        </div>
      </div>
    </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { useBagStore } from '../modules/bag'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import BagAnalyticsPanel from '../components/BagAnalyticsPanel.vue'
import BagBridgePanel from '../components/BagBridgePanel.vue'
import BagOrganizePanel from '../components/bag/BagOrganizePanel.vue'
import BagEvolutionPanel from '../components/BagEvolutionPanel.vue'
import LauncherPanel from '../components/LauncherPanel.vue'
import EmptyState from '../components/EmptyState.vue'
import RoomLayout from '../components/RoomLayout.vue'

const { entranceRef, entranceClass } = useViewEntrance()

// 使用频率演化状态（5 个生长阶段）
const GROWTH_STAGES = [
  { range: [0, 20], name: '蔓芽', icon: '🌱', color: '#8aba7a' },
  { range: [21, 40], name: '萌芽', icon: '🌿', color: '#6aba7a' },
  { range: [41, 60], name: '蕨叶', icon: '🌾', color: '#5aaa7a' },
  { range: [61, 80], name: '乔木', icon: '🌳', color: '#4a9a6a' },
  { range: [81, 100], name: '古木', icon: '🌲', color: '#3a8a5a' },
]

function getGrowthStage(proficiency: number) {
  return GROWTH_STAGES.find(s => proficiency >= s.range[0] && proficiency <= s.range[1]) || GROWTH_STAGES[0]
}

const store = useBagStore()

// 注意：状态字段（overview / filteredCategories / categoryDistribution / evolution /
// searchQuery / editingCategory / editFormItems / showAddEvolution / newEvoForm）必须
// 通过 store.xxx 在模板访问；解构会丢掉响应性（见下方 Esc 契约注释）。这里只解构动作方法。
const {
  openEditModal,
  closeModal,
  addItemToEdit,
  removeItemFromEdit,
  saveCategoryItems,
  handleProficiencyClick,
  setProficiencyByStep,
  syncLevelClass,
  addEvolution,
} = store

// Esc 关闭契约：物品编辑浮层 + 成长轨迹浮层（Esc = 放弃未保存改动）
// ⚠️ 这里必须用 store.xxx 而非解构出来的同名变量：Pinia setup store 经 reactive
// 代理，解构会**丢掉响应性**（只剩 setup 时刻的快照），读不到后续开合变化。
useEscapeDismiss(() => !!store.editingCategory, closeModal)
useBodyScrollLock(() => !!store.editingCategory)
useEscapeDismiss(() => store.showAddEvolution, () => { store.showAddEvolution = false })
useBodyScrollLock(() => store.showAddEvolution)
</script>

<style scoped>
/* =============================================================
   行囊视图 — 暖紫褐主题 (var(--accent-purple))
   ============================================================= */

/* ---- 根容器 ---- */
.bag-view {
  position: relative;
  max-width: 860px;
  margin: 0 auto;
  padding: 0 0 var(--hf-bottom-safe, 100px);
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-3xl);
  --accent: var(--accent-purple);
  --accent-rgb: 160, 124, 140;
  --text-primary: var(--text-primary);
  --text-secondary: var(--text-secondary);
  --text-muted: var(--text-secondary);
  --card-bg: var(--card-bg);
  --card-border: rgba(var(--accent-rgb), 0.08);
  --card-hover-bg: rgba(var(--bg-card-hover-rgb), 0.5);
  --card-hover-border: rgba(160, 124, 140, 0.2);
  --transition: 0.25s var(--hf-ease-base);
  background: transparent;
}

/* ---- 氛围背景层 ---- */
.bag-ambient {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}

.bag-glow {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
}

.bag-glow--top {
  top: -15%;
  left: 50%;
  transform: translateX(-50%);
  width: 600px;
  height: 400px;
  background: radial-gradient(ellipse, rgba(160, 124, 140, 0.07) 0%, transparent 70%);
}

.bag-glow--bottom {
  bottom: -10%;
  right: -10%;
  width: 350px;
  height: 350px;
  background: radial-gradient(circle, rgba(160, 124, 140, 0.04) 0%, transparent 65%);
}

.bag-deco {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 500px;
  height: 100%;
  color: var(--accent-text);
  opacity: 0.5;
}

.bag-deco svg {
  width: 100%;
  height: 100%;
}

.bag-compass-pulse {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 8px;
  height: 8px;
  margin: -4px 0 0 -4px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0;
  animation: compass-pulse 6s var(--hf-ease-in-out) infinite;
}

@keyframes compass-pulse {
  0%, 100% { opacity: 0; transform: scale(0.5); }
  25% { opacity: 0.08; }
  50% { opacity: 0.15; transform: scale(1.2); }
  75% { opacity: 0.06; }
}

/* ---- 通用氛围光晕 ---- */
.bag-atmos {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}

.atmos-warm-glow {
  position: absolute;
  top: -10%;
  left: 10%;
  width: 80%;
  height: 50%;
  background: radial-gradient(
    ellipse at 30% 40%,
    rgba(160, 124, 140, 0.06) 0%,
    transparent 60%
  );
  animation: bag-breathe 7s var(--hf-ease-in-out) infinite;
}

@keyframes bag-breathe {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}

/* ---- 面包屑 ---- */
.bag-breadcrumb {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
}

.bc-link {
  color: var(--text-secondary);
  text-decoration: none;
  transition: color var(--hf-motion-lg) var(--hf-ease-base);
  letter-spacing: 0.5px;
}

.bc-link:hover {
  color: var(--accent-text);
}

.bc-sep {
  color: var(--text-secondary);
  opacity: 0.8;
  font-size: var(--hf-f-micro);
}

.bc-current {
  color: var(--accent-text);
  opacity: 0.8;
  letter-spacing: 0.5px;
}

/* ---- 通用 section ---- */
.section-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary);
  margin: 0 0 var(--hf-s-lg);
  letter-spacing: 0.5px;
}

.bag-section {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- section 标题行（带添加按钮） ---- */
.bag-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-lg);
}

.bag-section-header .section-label {
  margin: 0;
}

/* ---- 概览统计 ---- */
.bag-overview {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
}

.bag-overview-stat {
  min-height: 90px;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.bag-overview-stat:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.bos-value {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  line-height: 1;
}

.bos-unit {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-regular);
  color: var(--text-secondary);
}

.bos-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

/* ---- 搜索栏 ---- */
.bag-search {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.bag-search:focus-within {
  border-color: rgba(160, 124, 140, 0.25);
  background: var(--card-hover-bg);
}

.bag-search-icon {
  font-size: var(--hf-icon-micro);
  opacity: 0.4;
  flex-shrink: 0;
}

.bag-search-input {
  flex: 1;
  background: none;
  border: none;
  outline: none;
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  font-family: inherit;
  letter-spacing: 0.3px;
}

.bag-search-input::placeholder {
  color: var(--text-secondary);
  opacity: 0.6;
}

.bag-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  flex-shrink: 0;
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);

  min-height: var(--hf-ctrl-mini);
}

.bag-search-clear:hover {
  color: var(--text-primary);
  background: rgba(160, 124, 140, 0.12);
}

/* ---- 物品分类网格 ---- */
.bag-categories-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
}

.bag-category-card {
  padding: var(--hf-s-xl) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  position: relative;
  overflow: hidden;
}

.bag-category-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--cat-color, var(--accent)), transparent);
  opacity: 0.3;
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}

.bag-category-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
  transform: translateY(-2px);
}

.bag-category-card:hover::before {
  opacity: 0.6;
}

.bcc-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.bcc-icon {
  font-size: var(--hf-icon-lg);
  line-height: 1;
  flex-shrink: 0;
}

.bcc-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

/* ---- 熟练度进度条 ---- */
.bcc-proficiency {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  cursor: pointer;
}

.bcc-proficiency:focus-visible {
  outline: 2px solid rgba(160, 124, 140, 0.6);
  outline-offset: 2px;
  border-radius: var(--hf-r-xs);
}

.bcc-progress-track {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--text-primary-rgb), 0.08);
  overflow: hidden;
  position: relative;
}

.bcc-progress-track:hover {
  background: rgba(var(--text-primary-rgb), 0.12);
}

.bcc-progress-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(160, 124, 140, 0.4), var(--accent));
  transition: width var(--hf-motion-3xl) var(--hf-ease-base);
  pointer-events: none;
}

.bcc-progress-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  flex-shrink: 0;
  min-width: 32px;
  text-align: right;
  pointer-events: none;
}

/* ---- 物品标签 ---- */
.bcc-items {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.bcc-tag {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  background: rgba(160, 124, 140, 0.08);
  border: 1px solid rgba(160, 124, 140, 0.1);
  line-height: 1.4;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}

.bcc-tag:hover {
  color: var(--text-primary);
  background: rgba(160, 124, 140, 0.15);
  border-color: rgba(160, 124, 140, 0.2);
}
.bcc-tag:focus-visible {
  outline: 2px solid rgba(160, 124, 140, 0.6);
  outline-offset: 1px;
}

.bcc-tag-proficiency {
  font-size: var(--hf-f-micro);
  /* W2：熟练度小字「·4」。原 opacity 0.5 把 --accent-text 稀释到 opTotal 0.5，
     探针实测深底 2.62:1 / 浅底 3.11:1；提至 0.9 后合成色仍保 accent 语义，
     双主题 ≥5.8（深底）/ ≥10.6（浅底），弱化层级由 micro 字号本身承担。 */
  opacity: 0.9;
  color: var(--accent-text);
}


/* ---- 成长轨迹 ---- */
.bag-evolution {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.bag-evo-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  animation: evo-fade-in calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base) both;
  animation-delay: var(--evo-delay, 0s);
}

@keyframes evo-fade-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.bag-evo-item:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
  transform: translateX(4px);
}

.be-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
  flex-shrink: 0;
  opacity: 0.7;
}

.be-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.be-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  letter-spacing: 0.3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.be-date {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.be-level {
  flex-shrink: 0;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 0.3px;
}

.be-level--master {
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.12);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.2);
}

.be-level--advanced {
  color: #8ab87a;
  background: rgba(138, 184, 122, 0.12);
  border: 1px solid rgba(138, 184, 122, 0.2);
}

.be-level--beginner {
  color: #8a9ab8;
  background: rgba(138, 154, 184, 0.12);
  border: 1px solid rgba(138, 154, 184, 0.2);
}

.be-level--new {
  color: var(--accent-text);
  background: rgba(160, 124, 140, 0.12);
  border: 1px solid rgba(160, 124, 140, 0.2);
}

/* ---- 添加成长轨迹按钮 ---- */
.bag-evo-add-btn {
  flex-shrink: 0;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  background: rgba(160, 124, 140, 0.1);
  border: 1px solid rgba(160, 124, 140, 0.15);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  font-family: inherit;
  letter-spacing: 0.3px;
}

.bag-evo-add-btn:hover {
  color: var(--text-primary);
  background: rgba(160, 124, 140, 0.2);
  border-color: rgba(160, 124, 140, 0.3);
}


/* ---- 底部导航 ---- */
.bag-footer-nav {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.bag-nav-link {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-lg) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  text-decoration: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  cursor: pointer;
}

.bag-nav-link:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
  transform: translateY(-2px);
}

.bnl-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
  opacity: 0.7;
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}

.bag-nav-link:hover .bnl-icon {
  opacity: 1;
}

.bnl-text {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary);
  letter-spacing: 0.3px;
  transition: color var(--hf-motion-lg) var(--hf-ease-base);
}

.bag-nav-link:hover .bnl-text {
  color: var(--text-primary);
}

/* =============================================================
   模态框
   ============================================================= */

/* ---- 模态框遮罩 ---- */
.bag-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-dialog);
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(6, 4, 5, 0.7);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  animation: modal-fade-in var(--hf-motion-md) var(--hf-ease-base);
}

@keyframes modal-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* ---- 模态框卡片 ---- */
.bag-modal {
  width: 90%;
  max-width: 520px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  border-radius: var(--hf-r-badge);
  background: rgba(var(--bg-panel-rgb), 0.95);
  border: 1px solid rgba(160, 124, 140, 0.15);
  box-shadow: var(--hf-shadow-2xl);
  animation: modal-slide-up var(--hf-motion-lg) var(--hf-ease-base);
}

@keyframes modal-slide-up {
  from { opacity: 0; transform: translateY(20px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.bag-modal--evo {
  max-width: 440px;
}

.bag-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-md);
  border-bottom: 1px solid rgba(160, 124, 140, 0.08);
}

.bag-modal-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.bag-modal-close {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: 1px solid rgba(160, 124, 140, 0.1);
  border-radius: var(--hf-r-sm);
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.bag-modal-close:hover {
  color: var(--text-primary);
  background: rgba(160, 124, 140, 0.12);
  border-color: rgba(160, 124, 140, 0.2);
}

.bag-modal-body {
  flex: 1;
  overflow-y: auto;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.bag-modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-xl) var(--hf-s-lg);
  border-top: 1px solid rgba(160, 124, 140, 0.08);
}

/* ---- 模态框内物品行 ---- */
.bag-modal-item-row {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(160, 124, 140, 0.08);
}

.bmir-fields {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  min-width: 0;
}

.bmir-input {
  width: 100%;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(160, 124, 140, 0.1);
  background: rgba(6, 4, 5, 0.4);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-lg) var(--hf-ease-base);
  box-sizing: border-box;
}

.bmir-input:focus {
  border-color: rgba(160, 124, 140, 0.3);
}

.bmir-input::placeholder {
  color: var(--text-secondary);
  opacity: 0.5;
}

/* ---- 熟练度星级 ---- */
.bmir-proficiency {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.bmir-star {
  font-size: var(--hf-f-md);
  color: rgba(var(--text-primary-rgb), 0.12);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  line-height: 1;
}

.bmir-star:hover {
  transform: scale(1.2);
}

.bmir-star:focus-visible {
  outline: 2px solid rgba(160, 124, 140, 0.6);
  outline-offset: 1px;
  border-radius: var(--hf-r-hair);
}

.bmir-star--active {
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  text-shadow: 0 0 6px rgba(232, 192, 96, 0.3);
}

.bmir-star-label {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  margin-left: var(--hf-s-xs);
}

/* ---- 备注输入 ---- */
.bmir-note {
  width: 100%;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(160, 124, 140, 0.08);
  background: rgba(6, 4, 5, 0.3);
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-lg) var(--hf-ease-base);
  box-sizing: border-box;
}

.bmir-note:focus {
  border-color: rgba(160, 124, 140, 0.2);
}

.bmir-note::placeholder {
  color: var(--text-secondary);
  opacity: 0.4;
}

/* ---- 移除物品按钮 ---- */
.bmir-remove {
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: 1px solid rgba(160, 124, 140, 0.1);
  border-radius: var(--hf-r-xs);
  color: rgba(var(--text-primary-rgb), 0.25);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  margin-top: var(--hf-s-xxs);
}

.bmir-remove:hover {
  color: #e05050;
  border-color: rgba(224, 80, 80, 0.3);
  background: rgba(224, 80, 80, 0.08);
}

/* ---- 添加物品按钮 ---- */
.bag-modal-add-item {
  width: 100%;
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px dashed rgba(160, 124, 140, 0.15);
  background: rgba(160, 124, 140, 0.04);
  color: var(--text-secondary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  letter-spacing: 0.3px;
}

.bag-modal-add-item:hover {
  color: var(--accent-text);
  border-color: rgba(160, 124, 140, 0.25);
  background: rgba(160, 124, 140, 0.08);
}

/* ---- 模态框按钮 ---- */
.bag-modal-cancel {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(160, 124, 140, 0.1);
  background: rgba(160, 124, 140, 0.06);
  color: var(--text-secondary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  letter-spacing: 0.3px;
}

.bag-modal-cancel:hover {
  color: var(--text-secondary);
  background: rgba(160, 124, 140, 0.12);
}

.bag-modal-save {
  padding: var(--hf-s-sm) var(--hf-s-2xl);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(160, 124, 140, 0.2);
  background: rgba(160, 124, 140, 0.15);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  letter-spacing: 0.3px;
}

.bag-modal-save:hover {
  background: rgba(160, 124, 140, 0.25);
  border-color: rgba(160, 124, 140, 0.35);
}

.bag-modal-save:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* ---- 成长轨迹表单 ---- */
.bag-evo-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.bef-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.bef-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.3px;
}

.bef-input {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(160, 124, 140, 0.1);
  background: rgba(6, 4, 5, 0.4);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-lg) var(--hf-ease-base);
  box-sizing: border-box;
}

.bef-input:focus {
  border-color: rgba(160, 124, 140, 0.3);
}

.bef-input::placeholder {
  color: var(--text-secondary);
  opacity: 0.5;
}

select.bef-input {
  cursor: pointer;
  appearance: auto;
}

/* =============================================================
   响应式
   ============================================================= */

/* ---- 平板端 (max-width: 860px) ---- */
@media (max-width: 860px) {
  .bag-view {
    padding: 0 0 var(--hf-bottom-safe, 100px);
    gap: var(--hf-s-2xl);
  }

  /* 分类网格：2列 */
  .bag-categories-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  /* 概览：3列保持 */
  .bag-overview {
    grid-template-columns: repeat(3, 1fr);
    gap: var(--hf-s-sm);
  }

  .bag-overview-stat {
    min-height: 80px;
    padding: var(--hf-s-md);
  }

  .bos-value {
    font-size: var(--hf-f-xl);
  }

  /* 底部导航：2列 */
  .bag-footer-nav {
    grid-template-columns: repeat(2, 1fr);
  }

  /* 模态框 */
  .bag-modal {
    max-width: 480px;
  }
}

/* ---- 移动端 (max-width: 640px) ---- */
@media (max-width: 639px) {
  .bag-view {
    padding: 0 0 var(--hf-bottom-safe, 90px);
    gap: var(--hf-s-2xl);
  }

  .bag-breadcrumb {
    font-size: var(--hf-f-xs);
    gap: var(--hf-s-xs);
    flex-wrap: wrap;
  }

  /* 分类网格：1列 */
  .bag-categories-grid {
    grid-template-columns: 1fr;
  }

  .bag-category-card {
    padding: var(--hf-s-lg) var(--hf-s-md);
  }

  .bcc-icon {
    font-size: var(--hf-icon-md);
  }

  .bcc-name {
    font-size: var(--hf-f-base);
  }

  /* 概览：3列紧凑 */
  .bag-overview {
    grid-template-columns: repeat(3, 1fr);
    gap: var(--hf-s-sm);
  }

  .bag-overview-stat {
    min-height: 64px;
    padding: var(--hf-s-sm) var(--hf-s-md);
    border-radius: var(--hf-r-md);
    gap: var(--hf-s-xs);
  }

  .bos-value {
    font-size: var(--hf-f-lg);
  }

  .bos-unit {
    font-size: var(--hf-f-sm);
  }

  .bos-label {
    font-size: var(--hf-f-micro);
  }

  /* 成长轨迹紧凑 */
  .bag-evo-item {
    padding: var(--hf-s-sm) var(--hf-s-md);
    border-radius: var(--hf-r-md);
    gap: var(--hf-s-sm);
  }

  .bag-evo-item:hover {
    transform: none;
  }

  .be-icon {
    font-size: var(--hf-icon-sm);
  }

  .be-title {
    font-size: var(--hf-f-xs);
  }

  .be-date {
    font-size: var(--hf-f-micro);
  }

  .be-level {
    font-size: var(--hf-f-micro);
    padding: var(--hf-s-xxs) var(--hf-s-sm);
  }

  /* 底部导航：2列紧凑 */
  .bag-footer-nav {
    grid-template-columns: repeat(2, 1fr);
    gap: var(--hf-s-sm);
  }

  .bag-nav-link {
    padding: var(--hf-s-md) var(--hf-s-sm);
    border-radius: var(--hf-r-md);
  }

  .bag-nav-link:hover {
    transform: none;
  }

  .bnl-icon {
    font-size: var(--hf-icon-sm);
  }

  .bnl-text {
    font-size: var(--hf-f-xs);
  }

  /* 模态框适应移动端 */
  .bag-modal {
    max-width: 100%;
    width: 94%;
    max-height: 85vh;
    border-radius: var(--hf-r-lg);
  }

  .bag-modal-header {
    padding: var(--hf-s-md) var(--hf-s-lg) var(--hf-s-sm);
  }

  .bag-modal-body {
    padding: var(--hf-s-md) var(--hf-s-lg);
  }

  .bag-modal-footer {
    padding: var(--hf-s-sm) var(--hf-s-lg) var(--hf-s-md);
  }

  .bag-modal-item-row {
    padding: var(--hf-s-sm) var(--hf-s-sm);
  }
}

/* =============================================================
   物品类别映射面板
   ============================================================= */
.bag-cat-map {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
}

.bcm-card {
  padding: var(--hf-s-lg) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  position: relative;
  overflow: hidden;
}

.bcm-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--bcm-color, var(--accent)), transparent);
  opacity: 0.3;
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}

.bcm-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
  transform: translateY(-2px);
}

.bcm-card:hover::before {
  opacity: 0.6;
}

.bcm-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.bcm-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
  flex-shrink: 0;
}

.bcm-label {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.bcm-stats {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.bcm-count {
  opacity: 0.7;
}

/* W2 第七批：opacity 0.8 把 --accent-text 稀释（浅底实测 2.09），已去除；弱化层级由
   fw-medium 与字号承担（同 bcc-tag-proficiency 先例）。
   ⚠ 原批注「双态 ≥5.8 / ≥10.6」失实：--bcm-color 是行内类别数据色（7 色），覆盖
   fallback 后浅底实测仅 1.56~2.60（深态各类别色够亮故过）。
   ⇒ 浅底覆写：无 color-mix 支持时统一深墨；有支持时按 45% 混比压深（最浅两类
   #e8c060 混后实测 4.89、#a0c0d0 5.23，其余 5.8+；均按实测底 rgb(245,243,238) 计算）。
   值守恒：仅新增浅底覆写，深底态逐字节不变。 */
.bcm-proficiency {
  color: var(--bcm-color, var(--accent-text));
  font-weight: var(--hf-fw-medium);
}
[data-bg="light"] .bcm-proficiency { color: var(--text-primary); }
@supports (color: color-mix(in srgb, red 50%, blue)) {
  [data-bg="light"] .bcm-proficiency { color: color-mix(in srgb, var(--bcm-color, var(--accent-text)) 45%, #241f16); }
}

.bcm-bar {
  height: 4px;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--text-primary-rgb), 0.06);
  overflow: hidden;
}

.bcm-bar-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  transition: width var(--hf-motion-3xl) var(--hf-ease-base);
}

.bcm-growth {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.bcm-growth-icon {
  font-size: var(--hf-icon-micro);
  line-height: 1;
}

.bcm-growth-name {
  opacity: 0.7;
  letter-spacing: 0.3px;
}

/* 响应式 */
@media (max-width: 860px) {
  .bag-cat-map {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 639px) {
  .bag-cat-map {
    grid-template-columns: 1fr;
  }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .be-level { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); } /* #876514 实测 4.31~4.49 卡门槛，压深到 #7a5916=5.14~5.36 */
</style>