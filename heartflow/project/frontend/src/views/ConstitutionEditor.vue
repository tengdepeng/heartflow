<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance constitution-editor-page">
    <!-- 氛围背景 -->
    <div data-enter class="ce-atmosphere">
      <div class="atmos-glow"></div>
    </div>

    <RoomLayout title="宪法编辑器" subtitle="修改弹性宪法（第3-52条）· 默认开启 · 用户可关闭" size="hero" data-enter>

    <!-- 序言 / 第1-2条（只读，锁定） -->
    <section data-enter class="ce-preamble-section">
      <div class="hf-panel-head section-header">
        <div class="section-header-icon">&#9878;</div>
        <div>
          <h2 class="hf-panel-title section-title">序言</h2>
          <span class="hf-panel-sub section-subtitle">内核级宪法 · 第1-2条 · 强制·不可关闭</span>
        </div>
      </div>
      <div class="locked-articles">
        <div
          v-for="article in lockedArticles"
          :key="article.id"
          class="locked-article-card"
        >
          <div class="locked-article-header">
            <span class="locked-article-number">第{{ article.id }}条</span>
            <span class="locked-badge">
              <span class="lock-icon">&#128274;</span>
              内核级锁定
            </span>
          </div>
          <h3 class="locked-article-title">{{ article.title }}</h3>
          <p class="locked-article-content">{{ article.description }}</p>
        </div>
      </div>
    </section>

    <!-- 弹性条款 · 第3-52条（可编辑） -->
    <section class="ce-editable-section">
      <div class="hf-panel-head section-header">
        <div class="section-header-icon">&#9776;</div>
        <div>
          <h2 class="hf-panel-title section-title">弹性条款</h2>
            <span class="hf-panel-sub section-subtitle">
              第3条 — 第52条 · 可编辑 · 可选·可关闭
            </span>
        </div>
        <div class="section-header-actions">
          <button
            class="hf-btn hf-btn--secondary"
            type="button"
            data-test="literary-titles-toggle"
            :aria-pressed="literaryTitlesVisible"
            @click="toggleLiteraryTitles"
          >{{ literaryTitlesVisible ? '隐藏文学名' : '显示文学名' }}</button>
          <button
            class="hf-btn hf-btn--primary"
            :disabled="saving"
            @click="handleSave"
          >
            <span class="stylus-icon">{{ saving ? '&#8635;' : '&#10003;' }}</span>
            <span class="stylus-label">{{ saving ? '保存中...' : '保存修改' }}</span>
          </button>
        </div>
      </div>

      <!-- 空状态提示 -->
      <EmptyState v-if="editableArticles.length === 0" icon="✏️" title="暂无条款数据" hint="请先初始化宪法数据" :glow="false" cta-label="" />

      <!-- 可编辑条款列表 -->
      <div class="articles-list">
        <div
          v-for="article in editableArticles"
          :key="article.id"
          class="article-card"
        >
          <div class="article-header">
            <span class="article-number">第{{ article.id }}条</span>
            <label class="article-title-label" :for="`article-${article.id}`">
              {{ article.title }}
            </label>
            <span v-if="literaryTitlesVisible && article.literaryTitle" class="article-literary-title">
              「{{ article.literaryTitle }}」
            </span>
            <span
              class="runtime-badge"
              :class="article.runtimeActive ? 'is-active' : 'is-declarative'"
              :title="article.runtimeActive ? '该条款的效果目标已被运行时真实消费' : '该条款当前为声明式，开关不改变运行时行为'"
            >
              {{ article.runtimeActive ? '生效中 · 接回运行时' : '声明式 · 不影响运行时' }}
            </span>
          </div>
          <textarea
            :id="`article-${article.id}`"
            class="article-textarea"
            :value="article.description"
            @input="handleArticleChange(article.id, $event)"
            rows="4"
            placeholder="输入条款内容..."
          ></textarea>
        </div>
      </div>

      <!-- 运行时生效图例 -->
      <p class="runtime-legend">
        <span class="legend-item">
          <span class="legend-dot legend-dot-active"></span>生效中 = 开关真实改变运行时
        </span>
        <span class="legend-item">
          <span class="legend-dot legend-dot-declarative"></span>声明式 = 宪法承诺，尚未接回运行时
        </span>
      </p>
    </section>

    <!-- 立法厅 · 用户条款（INCR-258 补挂载孤儿组件：条款增删改 · 修订工作流 · 冲突检测） -->
    <ClauseEditorPanel />

    <!-- 外观定制 · 设计令牌（宪法第二条超级自定义：全局 / 分组 / 房间 三层刻度） -->
    <section data-enter class="ce-design-tokens">
      <div class="hf-panel-head section-header">
        <div class="section-header-icon">&#9635;</div>
        <div>
          <h2 class="hf-panel-title section-title">外观定制</h2>
          <span class="hf-panel-sub section-subtitle">
            统一刻度 · 全局 / 分组 / 房间 三层自定义 · 即时生效
          </span>
        </div>
      </div>
      <DesignTokenPanel />
    </section>

    <!-- 底部保存栏 -->
    <footer data-enter class="ce-footer">
      <button
        class="hf-btn"
        :disabled="saving"
        @click="handleSave"
      >
        <span class="stylus-icon">{{ saving ? '&#8635;' : '&#10003;' }}</span>
        <span class="stylus-label">{{ saving ? '保存中...' : '保存全部修改' }}</span>
      </button>
    </footer>
  </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { storeToRefs } from 'pinia'
import { showToast } from '../modules/toast'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useConstitutionStore } from '../stores/constitution'
import { ruleHasRuntimeEffect } from '../engine/constitution-effects'
import { areLiteraryTitlesVisible, setLiteraryTitlesVisible } from '../modules/constitution/literary-titles'
import ClauseEditorPanel from '../components/ClauseEditorPanel.vue'
import DesignTokenPanel from '../components/DesignTokenPanel.vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const store = useConstitutionStore()
const { immutableRules, mutableRules } = storeToRefs(store)
const literaryTitlesVisible = ref(areLiteraryTitlesVisible())

function toggleLiteraryTitles(): void {
  literaryTitlesVisible.value = !literaryTitlesVisible.value
  setLiteraryTitlesVisible(literaryTitlesVisible.value)
}

// ============================================================
// 可编辑规则描述（本地副本，用于 textarea 双向绑定）
// ============================================================
// 以 articleNumber 为 key 存储编辑中的描述文本
const editedDescriptions = ref<Record<string, string>>({})

// 初始化编辑描述（从 mutableRules 加载）
function initEditDescriptions() {
  const map: Record<string, string> = {}
  for (const rule of mutableRules.value) {
    if (rule.articleNumber !== undefined) {
      map[String(rule.articleNumber)] = rule.description
    } else {
      map[rule.id] = rule.description
    }
  }
  editedDescriptions.value = map
}
initEditDescriptions()

// ============================================================
// 锁定的条款（不可变规则，只读）
// ============================================================
const lockedArticles = computed(() =>
  immutableRules.value.map((rule, idx) => ({
    id: idx + 1,
    title: rule.title,
    description: rule.description,
    icon: rule.icon,
  }))
)

// 可编辑的条款（按 articleNumber 排序）
const editableArticles = computed(() =>
  [...mutableRules.value]
    .sort((a, b) => (a.articleNumber ?? 999) - (b.articleNumber ?? 999))
    .map((rule) => ({
      id: rule.articleNumber ?? 0,
      ruleId: rule.id,
      title: rule.title,
      literaryTitle: rule.literaryTitle,
      description: editedDescriptions.value[rule.articleNumber !== undefined ? String(rule.articleNumber) : rule.id] ?? rule.description,
      // 宪法之实：该条款是否接回运行时（效果目标被 complianceOverride / CSS 变量真实消费）。
      // false 表示「声明式」——开关当前不改变产品行为，避免用户误以为所有开关都生效。
      runtimeActive: ruleHasRuntimeEffect(rule.id),
    }))
)

// ============================================================
// 状态
// ============================================================
const saving = ref(false)

// ============================================================
// 事件处理
// ============================================================
function handleArticleChange(articleNumber: number, event: Event) {
  const target = event.target as HTMLTextAreaElement
  editedDescriptions.value[String(articleNumber)] = target.value
}

async function handleSave() {
  saving.value = true
  try {
    for (const rule of mutableRules.value) {
      const key = rule.articleNumber !== undefined ? String(rule.articleNumber) : rule.id
      const newDesc = editedDescriptions.value[key]
      if (newDesc !== undefined && newDesc !== rule.description) {
        store.updateRule(rule.id, { description: newDesc })
      }
    }
    showToast('宪法修改已保存', 'success')
  } catch {
    showToast('保存失败，请重试', 'error')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
/* ============================================================
   ConstitutionEditor — 暖色暗色主题
   ============================================================ */

.constitution-editor-page {
  max-width: 840px;
  margin: 0 auto;
  position: relative;
  min-height: 100%;
}

:deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- 氛围背景 ---- */
.ce-atmosphere {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.atmos-glow {
  position: absolute;
  top: -20%;
  left: 15%;
  width: 70%;
  height: 60%;
  background: radial-gradient(
    ellipse at center,
    rgba(var(--accent-rgb), 0.06) 0%,
    transparent 65%
  );
  animation: breathe 6s var(--hf-ease-in-out) infinite;
}


/* ---- 通用 section ---- */
.section-header {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.section-header-icon {
  font-size: var(--hf-icon-md);
  color: var(--accent-text);
  opacity: 0.6;
  margin-top: var(--hf-s-xxs);
}

.section-title {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  font-family: var(--font-heading-zh);
  letter-spacing: 1px;
}

.section-subtitle {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  display: block;
  margin-top: var(--hf-s-xs);
}

.section-header-actions {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
  margin-left: auto;
}

/* ---- 锁定条款（第1-2条） ---- */
.ce-preamble-section {
  margin-bottom: var(--hf-s-5xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.locked-articles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-xl);
}

.locked-article-card {
  position: relative;
  padding: var(--hf-s-2xl) var(--hf-s-2xl) var(--hf-s-2xl);
  border-radius: var(--radius-lg);
  background: linear-gradient(
    160deg,
    rgba(var(--bg-card-rgb), 0.5) 0%,
    rgba(var(--bg-panel-rgb), 0.7) 100%
  );
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  overflow: hidden;
}

.locked-article-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(180, 160, 140, 0.4),
    transparent
  );
  opacity: 0.3;
}

.locked-article-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.locked-article-number {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  opacity: 0.75;
  letter-spacing: 2px;
  font-family: var(--font-heading-zh);
}

.locked-badge {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(180, 160, 140, 0.08);
  color: var(--text-secondary);
  letter-spacing: 1px;
  opacity: 0.6;
}

.lock-icon {
  font-size: var(--hf-f-micro);
}

.locked-article-title {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  margin-bottom: var(--hf-s-sm);
  font-family: var(--font-heading-zh);
}

.locked-article-content {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: var(--text-secondary);
  opacity: 0.85;
}

/* ---- 可编辑条款 ---- */
.ce-editable-section {
  margin-bottom: var(--hf-s-5xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.articles-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

.article-card {
  padding: var(--hf-s-xl) var(--hf-s-2xl);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.3);
  border: 1px solid var(--border-color);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.article-card:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.4);
  border-color: rgba(var(--accent-rgb), 0.15);
}

.article-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.article-number {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  white-space: nowrap;
  font-family: var(--font-heading-zh);
  min-width: 65px;
}

.article-title-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  cursor: default;
}

.article-literary-title {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  font-family: var(--font-heading-zh);
  white-space: nowrap;
}

/* ---- 运行时生效徽标 ---- */
.runtime-badge {
  margin-left: auto;
  flex-shrink: 0;
  font-size: var(--hf-f-micro);
  line-height: 1;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  letter-spacing: 0.5px;
  white-space: nowrap;
  border: 1px solid transparent;
  align-self: center;
}

.runtime-badge.is-active {
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.25);
}

.runtime-badge.is-declarative {
  color: var(--w2-runtime-badge-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.85));
  background: rgba(var(--bg-card-rgb), 0.4);
  border-color: var(--border-color);
  opacity: 0.8;
}

/* ---- 图例 ---- */
.runtime-legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-lg);
  margin: -8px 0 var(--hf-s-2xl);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}

.legend-dot-active {
  background: var(--accent);
  box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.15);
}

.legend-dot-declarative {
  background: var(--border-color);
  box-shadow: 0 0 0 3px rgba(var(--bg-card-rgb), 0.4);
}

.article-textarea {
  font-family: inherit;
  font-size: var(--hf-f-base);
  width: 100%;
  padding: var(--hf-s-md) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  color: var(--text-primary);
  outline: none;
  resize: vertical;
  min-height: 80px;
  line-height: 1.7;
  transition: border-color var(--hf-motion-md) var(--hf-ease-base);
  box-sizing: border-box;
}

.article-textarea:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(var(--accent-rgb), 0.06);
}

.article-textarea::placeholder {
  color: var(--text-secondary);
  opacity: 0.5;
}

/* ---- 按钮样式 ---- */
.stylus-btn {
  font-size: var(--hf-f-sm);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  font-family: inherit;
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  background: transparent;
  color: var(--text-secondary);
}

.stylus-btn:hover {
  background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-primary);
  border-color: rgba(var(--accent-rgb), 0.2);
}

.stylus-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.stylus-btn-primary {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.2);
}

.stylus-btn-primary:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.35);
}

.stylus-btn-secondary {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
}

.stylus-icon {
  font-size: var(--hf-icon-sm);
  font-weight: var(--hf-fw-light);
}

/* ---- 外观定制 · 设计令牌 ---- */
.ce-design-tokens {
  margin-bottom: var(--hf-s-5xl);
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

/* ---- 底部保存栏 ---- */
.ce-footer {
  display: flex;
  justify-content: center;
  padding: var(--hf-s-3xl) 0 0;
  position: relative;
  z-index: var(--hf-z-raised);
}

.stylus-btn-save {
  font-size: var(--hf-f-base);
  padding: var(--hf-s-md) var(--hf-s-5xl);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  font-family: inherit;
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-sm);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}

.stylus-btn-save:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.2);
  border-color: rgba(var(--accent-rgb), 0.85);
  box-shadow: 0 0 20px rgba(var(--accent-rgb), 0.08);
}

.stylus-btn-save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* ---- 动画 ---- */
@keyframes breathe {
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.8; }
}

/* ---- 响应式 ---- */

@media (max-width: 639px) {
  .locked-articles {
    grid-template-columns: 1fr;
  }

  .section-header {
    flex-direction: column;
    gap: var(--hf-s-md);
  }

  .section-header-actions {
    margin-left: 0;
  }
}

@media (max-width: 480px) {
  .locked-articles {
    grid-template-columns: 1fr;
  }
}

/* ---- 入场动画 ---- */
.view-entrance .enter-from {
  opacity: 0;
  transform: translateY(16px);
}

.view-entrance .enter-to {
  opacity: 1;
  transform: translateY(0);
  transition: opacity calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-out), transform calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-out);
}
/* W2 第44批：.runtime-badge.is-declarative 浅底翻卡片底色（--bg-elevated 近白），
   消除 rgba(var(--bg-card-rgb),0.4) 未翻转导致的中灰块；文字改深墨 rgba(31,27,22,0.85)。 */
[data-bg="light"] .runtime-badge.is-declarative {
  --w2-runtime-badge-fg: rgba(31, 27, 22, 0.85);
  background: var(--bg-elevated);
}
</style>