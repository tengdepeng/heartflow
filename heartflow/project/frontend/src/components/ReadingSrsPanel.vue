<template>
  <section class="srs-panel">
    <h4 class="hf-panel-title srs-title">🧠 间隔重复 · 三选一回顾</h4>
    <p class="srs-hint">按艾宾浩斯曲线复习笔记年轮。遇到即回顾，不强制连续打卡。</p>

    <!-- 统计 -->
    <div class="srs-stats">
      <div class="srs-stat"><span class="srs-num">{{ stats.total }}</span><span class="srs-label">年轮</span></div>
      <div class="srs-stat"><span class="srs-num">{{ stats.dueForReview }}</span><span class="srs-label">待复习</span></div>
      <div class="srs-stat"><span class="srs-num">{{ stats.forgotten }}</span><span class="srs-label">已遗忘</span></div>
      <div class="srs-stat"><span class="srs-num">{{ stats.reunited }}</span><span class="srs-label">重逢</span></div>
      <div class="srs-stat"><span class="srs-num">{{ avgRingsText }}</span><span class="srs-label">均层</span></div>
    </div>

    <!-- 记忆光泽曲线 -->
    <div class="srs-curve" v-if="memoryCurve.length">
      <span class="srs-curve-label">记忆光泽曲线（按掌握度分布）</span>
      <div class="srs-curve-bars">
        <div v-for="pt in memoryCurve" :key="pt.level" class="srs-curve-col">
          <span class="srs-curve-bar" :style="{ height: barHeight(pt.count) }"></span>
          <span class="srs-curve-x">{{ pt.level }}</span>
        </div>
      </div>
    </div>

    <!-- 复习队列 -->
    <div class="srs-queue">
      <div v-for="item in reviewQueue" :key="item.noteId" class="srs-item">
        <div class="srs-item-main">
          <span class="srs-item-title">{{ item.title || '（无标题笔记）' }}</span>
          <span v-if="item.forgotten" class="hf-panel-status srs-badge srs-badge-forget">已遗忘</span>
          <span class="srs-item-meta">
            层 {{ item.rings }} ·
            {{ item.daysUntil <= 0 ? '逾期 ' + -item.daysUntil + ' 天' : '还有 ' + item.daysUntil + ' 天' }}
          </span>
        </div>
        <div class="srs-item-actions">
          <button
            v-for="g in grades"
            :key="g"
            :class="['srs-grade-btn', 'g-' + g]"
            @click="onReview(item.noteId, g)"
          >{{ SRS_GRADE_LABELS[g] }}</button>
        </div>
      </div>
      <div v-if="reviewQueue.length === 0" class="srs-empty">暂无待复习的年轮。把笔记纳入复习即可开始。</div>
    </div>

    <!-- 纳入复习 -->
    <div class="srs-enroll">
      <input v-model="enrollId" class="srs-input" placeholder="输入笔记 ID 纳入复习" @keydown.enter.prevent="onEnroll" />
      <button class="hf-btn" @click="onEnroll">纳入复习</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  useReadingSrs,
  SRS_GRADE_LABELS,
  type SrsGrade,
} from '../modules/reading/srs'

const { reviewQueue, stats, memoryCurve, review, ensureRing } = useReadingSrs()

const grades: SrsGrade[] = ['know', 'fuzzy', 'forget']
const enrollId = ref('')

const avgRingsText = computed(() => stats.value.avgRings.toFixed(1))

function onReview(noteId: string, grade: SrsGrade) {
  review(noteId, grade)
}

function onEnroll() {
  const id = enrollId.value.trim()
  if (id) {
    ensureRing(id)
    enrollId.value = ''
  }
}

function barHeight(count: number): string {
  const max = Math.max(1, ...memoryCurve.value.map(p => p.count))
  return `${(count / max) * 100}%`
}
</script>

<style scoped>
.srs-panel {
  margin-top: var(--hf-s-lg);
  padding-top: var(--hf-s-md);
  border-top: 1px dashed var(--hf-overlay-white-8);
}
.srs-hint {
  margin: var(--hf-s-xs) 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  opacity: 0.62;
  line-height: 1.5;
}
.srs-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-lg);
}
.srs-stat {
  flex: 1;
  min-width: 64px;
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.srs-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  /* W2 第二十七批：--accent-blue 是 deriveVars 派生的装饰令牌（alpha 0.8 写死、随用户强调色漂移），
     深底实测 3.48:1 不达标 ⇒ 改用文字通道 --accent-text（深底提亮至 AA，浅底经 deepenForLight 翻深）。
     浅底已有 [data-bg="light"] .srs-num { color: var(--accent-text) } ⇒ 浅底像素零变化。 */
  color: var(--accent-text);
}
.srs-label {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.srs-curve {
  margin-bottom: var(--hf-s-lg);
}
.srs-curve-label {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.srs-curve-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 70px;
  margin-top: var(--hf-s-xs);
}
.srs-curve-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
  justify-content: flex-end;
  gap: var(--hf-s-xs);
}
.srs-curve-bar {
  width: 70%;
  min-height: 3px;
  border-radius: var(--hf-r-xs) var(--hf-r-xs) 0 0;
  background: linear-gradient(180deg, var(--accent-cyan), var(--accent-blue));
}
.srs-curve-x {
  font-size: var(--hf-f-micro);
  opacity: 0.6;
}
.srs-queue {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}
.srs-item {
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}
.srs-item-main {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.srs-item-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
}
.srs-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
}
.srs-badge-forget {
  background: rgba(var(--error-rgb), 0.18);
  color: #ff9a9a;
}
.srs-item-meta {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.srs-item-actions {
  display: flex;
  gap: var(--hf-s-xs);
}
.srs-grade-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: none;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  color: var(--hf-white);
}
.srs-grade-btn.g-know { background: rgba(var(--success-rgb), .28); }
.srs-grade-btn.g-fuzzy { background: rgba(var(--accent-rgb), .28); }
.srs-grade-btn.g-forget { background: rgba(var(--error-rgb), 0.28); }
.srs-grade-btn:hover { filter: brightness(1.2); }
.srs-empty {
  font-size: var(--hf-f-sm);
  opacity: 0.55;
  padding: var(--hf-s-md);
  text-align: center;
  border: 1px dashed var(--hf-overlay-white-8);
  border-radius: var(--hf-r-md);
}
.srs-enroll {
  display: flex;
  gap: var(--hf-s-sm);
}
.srs-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-sm);
}
.srs-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: none;
  background: rgba(var(--accent-rgb), .2);
  color: var(--w2-srs-btn-fg, #cfe0ff);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.srs-btn:hover { background: rgba(var(--accent-rgb), .32); }
/* W2 第八批：浅底主题下的对比度收编（深底渲染逐字节不变）。
   本面板深底实测 0 违规、浅底全败 ⇒ 本段仅在浅底生效。
   浅底段改用达标档位（验算值见各条批注）。 */
[data-bg="light"] .srs-label { opacity: 0.75; } /* 标签 opacity 0.6→0.75（浅底 4.28→6.88:1） */
[data-bg="light"] .srs-empty { opacity: 0.75; } /* 空态文案 opacity 0.55→0.75（浅底 3.67→6.88:1） */
[data-bg="light"] .srs-curve-label { opacity: 0.75; } /* 曲线标签 opacity 0.6→0.75（浅底 4.28→6.88:1） */
[data-bg="light"] .srs-curve-x { opacity: 0.75; } /* 曲线轴标 opacity 0.5→0.75（浅底 4.28→6.88:1） */
[data-bg="light"] .srs-num { color: var(--accent-text); } /* 数字用 var(--accent-blue)（固定 #6b9fc4，不随主题翻转，浅底 3.22:1）→ --accent-text 通道 */


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .srs-btn { --w2-srs-btn-fg: #2f5fc0; }
</style>
