<template>
  <section class="dtp" aria-label="对话模板">
    <div class="hf-panel-head dtp-head">
      <span class="hf-panel-title dtp-title">🗣️ 对话模板</span>
      <span class="hf-panel-sub dtp-sub">模板 · 推荐 · 使用</span>
    </div>

    <!-- 意图学习统计（回收自 mirror/ 陈旧副本：useIntentFeedbackLearning 学习进度） -->
    <div v-if="learningStats.totalFeedback > 0" class="dtp-learn">
      <span class="dtp-learn-item">已学习 {{ learningStats.totalFeedback }} 条反馈</span>
      <span class="dtp-learn-item">修正率 {{ Math.round(learningStats.correctionRate * 100) }}%</span>
      <span class="dtp-learn-item">覆盖 {{ learningStats.intentCount }} 类意图</span>
    </div>

    <!-- 推荐模板（基于时段/星期） -->
    <div v-if="recommended.length" class="dtp-block">
      <div class="dtp-block-title">此刻推荐</div>
      <div class="dtp-rec-list">
        <button
          v-for="t in recommended"
          :key="t.id"
          class="dtp-rec"
          @click="useTemplate(t.type)"
        >
          <span class="dtp-rec-icon">{{ t.icon }}</span>
          <span class="dtp-rec-name">{{ t.name }}</span>
          <span class="dtp-rec-arrow">→</span>
        </button>
      </div>
    </div>

    <!-- 模板列表（点击卡片展开详情，回收自 mirror/ 陈旧副本的 .dtp-detail） -->
    <div class="dtp-block">
      <div class="dtp-block-title">全部模板</div>
      <div v-if="templates.length" class="dtp-list">
        <div v-for="t in templates" :key="t.id" class="dtp-tpl">
          <div class="dtp-tpl-head" @click="openTemplate(t)" role="button" tabindex="0" @keydown.enter.self.prevent="openTemplate(t)" @keydown.space.self.prevent="openTemplate(t)">
            <span class="dtp-tpl-icon">{{ t.icon }}</span>
            <span class="dtp-tpl-name">{{ t.name }}</span>
            <span class="dtp-tpl-count">使用 {{ t.usageCount }} 次</span>
          </div>
          <p class="dtp-tpl-desc">{{ t.description }}</p>
          <div v-if="t.expectedIntents.length" class="dtp-tpl-intents">
            <span v-for="intent in t.expectedIntents" :key="intent" class="dtp-intent">
              {{ intentLabel(intent) }}
            </span>
          </div>
          <div class="dtp-tpl-actions">
            <button class="hf-btn" @click.stop="useTemplate(t.type)">使用此模板</button>
          </div>
        </div>
      </div>
      <p v-else class="dtp-empty">暂无模板。</p>
    </div>

    <!-- 模板详情（点击卡片展开：展示提示词 + 意图 + ✓使用，回收自 mirror/ 影子版） -->
    <div v-if="active" class="dtp-detail">
      <div class="dtp-detail-head">
        <span class="dtp-detail-icon">{{ active.icon }}</span>
        <div class="dtp-detail-info">
          <span class="dtp-detail-name">{{ active.name }}</span>
          <span class="dtp-detail-desc">{{ active.description }}</span>
        </div>
        <button class="dtp-close" @click="active = null" title="收起"><UiIcon name="close" /></button>
      </div>
      <div class="dtp-prompts">
        <p v-for="(p, i) in active.prompts" :key="i" class="dtp-prompt">
          <span class="dtp-prompt-idx">{{ i + 1 }}</span>{{ p }}
        </p>
      </div>
      <div class="dtp-detail-foot">
        <span v-if="active.expectedIntents.length" class="dtp-intents">
          <span v-for="it in active.expectedIntents" :key="it" class="dtp-intent">{{ intentLabel(it) }}</span>
        </span>
        <button class="dtp-use" @click="useTemplate(active.type)">✓ 使用此模板</button>
      </div>
    </div>

    <!-- 热门模板 -->
    <div v-if="popular.length" class="dtp-block">
      <div class="dtp-block-title">热门模板</div>
      <div class="dtp-pop-list">
        <div v-for="(t, i) in popular" :key="t.id" class="dtp-pop">
          <span class="dtp-pop-rank">{{ i + 1 }}</span>
          <span class="dtp-pop-icon">{{ t.icon }}</span>
          <span class="dtp-pop-name">{{ t.name }}</span>
          <span class="dtp-pop-count">{{ t.usageCount }} 次</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref } from 'vue'
import { useDialogueTemplates, useIntentFeedbackLearning } from '../modules/mirror/dialogue-persistence'
import { INTENT_INFO } from '../modules/mirror/intents'
import type { DialogueTemplate, DialogueTemplateType } from '../modules/mirror/dialogue-persistence'

const { templates, getRecommendedTemplates, recordUsage, popularTemplates } = useDialogueTemplates()
const learn = useIntentFeedbackLearning()

const recommended = computed(() => getRecommendedTemplates())
const popular = computed(() => popularTemplates.value)
const learningStats = computed(() => learn.learningStats.value)

const active = ref<DialogueTemplate | null>(null)

function intentLabel(intent: string): string {
  return INTENT_INFO[intent as keyof typeof INTENT_INFO]?.label ?? intent
}

function openTemplate(t: DialogueTemplate): void {
  active.value = t
}

function useTemplate(type: DialogueTemplateType): void {
  recordUsage(type)
  active.value = null
}
</script>

<style scoped>
.dtp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
  width: 100%;
  max-width: 520px;
}

.dtp-head {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: var(--hf-s-sm);
}
.dtp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.dtp-sub {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--text-low);
}

.dtp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dtp-block-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 2px;
  color: var(--text-medium);
  text-align: center;
}

/* 推荐 */
.dtp-rec-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dtp-rec {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(196, 160, 184, 0.1);
  border: 1px solid rgba(196, 160, 184, 0.18);
  cursor: pointer;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}
.dtp-rec:hover {
  background: rgba(196, 160, 184, 0.18);
}
.dtp-rec-icon {
  font-size: var(--hf-icon-sm);
}
.dtp-rec-name {
  flex: 1;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  text-align: left;
}
.dtp-rec-arrow {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-rose-196-160-184-rgb), 0.7);
}

/* 模板列表 */
.dtp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dtp-tpl {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dtp-tpl-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  cursor: pointer;
}
.dtp-tpl-icon {
  font-size: var(--hf-icon-sm);
}
.dtp-tpl-name {
  flex: 1;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
}
.dtp-tpl-count {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}
.dtp-tpl-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
}
.dtp-tpl-intents {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.dtp-intent {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  color: rgba(var(--accent-text-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.1);
}
/* 模板详情（回收自 mirror/ 影子版） */
.dtp-detail {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(196, 160, 184, 0.06);
  border: 1px solid rgba(196, 160, 184, 0.18);
}
.dtp-detail-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.dtp-detail-icon {
  font-size: var(--hf-icon-md);
}
.dtp-detail-info {
  flex: 1;
  min-width: 0;
}
.dtp-detail-name {
  display: block;
  font-size: var(--hf-f-base);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.dtp-detail-desc {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.dtp-close {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1px solid var(--hf-overlay-white-8);
  background: transparent;
  color: rgba(232, 236, 246, 0.6);
  font-size: var(--hf-f-base);
  cursor: pointer;
  flex-shrink: 0;
}
.dtp-close:hover {
  color: var(--hf-white);
  border-color: rgba(var(--hf-white-rgb), 0.3);
}
.dtp-prompts {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}
.dtp-prompt {
  margin: 0;
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
}
.dtp-prompt-idx {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: rgba(196, 160, 184, 0.14);
  color: rgba(var(--hf-ink-rose-196-160-184-rgb), 0.9);
  font-size: var(--hf-f-micro);
  display: flex;
  align-items: center;
  justify-content: center;
}
.dtp-detail-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.dtp-intents {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.dtp-use {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(196, 160, 184, 0.3);
  background: rgba(196, 160, 184, 0.14);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}
.dtp-use:hover {
  background: rgba(196, 160, 184, 0.22);
  border-color: rgba(196, 160, 184, 0.45);
}
.dtp-tpl-actions {
  display: flex;
  justify-content: flex-end;
}
.dtp-btn {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), .25);
  background: rgba(var(--accent-rgb), .12);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  cursor: pointer;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}
.dtp-btn:hover {
  background: rgba(var(--accent-rgb), .22);
}
.dtp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  text-align: center;
  line-height: 1.6;
}

/* 热门 */
.dtp-pop-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.dtp-pop {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.dtp-pop-rank {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-low);
  width: 16px;
  text-align: center;
}
.dtp-pop-icon {
  font-size: var(--hf-icon-micro);
}
.dtp-pop-name {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82);
}
.dtp-pop-count {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}

/* W2 A4 第74批：浅底中灰卡 dtp-title 擦线（4.39:1）。
   深底 base 一字不改；浅底仅把标题 α 从 0.92 提到 1.0，
   纯深靛压 rgb(148) 中灰卡 ≈4.75:1 达标。 */
[data-bg="light"] .dtp-title { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
</style>
