<template>
  <section class="bbp" data-test="bag-bridge-panel" aria-label="行囊桥 · 总览">
    <header class="hf-panel-head bbp-head">
      <span class="hf-panel-title bbp-title">🎒 行囊桥 · 此刻</span>
      <span class="hf-panel-status bbp-badge" data-test="bbp-badge">共 {{ health.totalItems }} 件 · 健康 {{ health.healthScore }}</span>
    </header>

    <!-- 行囊健康度 -->
    <div class="bbp-card" data-test="bbp-health">
      <span class="bbp-card-t">🩺 行囊健康度</span>
      <div class="bbp-health-grid">
        <div class="bbp-hstat"><b data-test="bbp-hscore">{{ health.healthScore }}</b><span>健康分</span></div>
        <div class="bbp-hstat"><b>{{ health.totalItems }}</b><span>总物品</span></div>
        <div class="bbp-hstat"><b>{{ health.avgProficiency }}</b><span>平均熟练</span></div>
        <div class="bbp-hstat"><b>{{ health.masteredCount }}</b><span>精通</span></div>
      </div>
      <p v-if="health.topSkill" class="bbp-hline" data-test="bbp-hline">
        最强 <b>{{ health.topSkill.name }}</b>（{{ health.topSkill.proficiency }}）
        <template v-if="health.weakestSkill"> · 最弱 <b>{{ health.weakestSkill.name }}</b>（{{ health.weakestSkill.proficiency }}）</template>
      </p>
      <ul v-if="health.suggestions.length" class="bbp-hsug" data-test="bbp-hsug">
        <li v-for="(s, i) in health.suggestions" :key="i">{{ s }}</li>
      </ul>
    </div>

    <!-- 技能概览 -->
    <div v-if="hasContent" class="bbp-card" data-test="bbp-overview">
      <span class="bbp-card-t">🗂 技能概览</span>
      <div v-for="s in skillOverviews" :key="s.categoryType" class="bbp-skill" :data-test="`bbp-skill-${s.categoryType}`">
        <span class="bbp-skill-icon">{{ s.icon }}</span>
        <div class="bbp-skill-body">
          <div class="bbp-skill-top">
            <strong>{{ s.name }}</strong>
            <span class="bbp-skill-meta">{{ s.itemCount }} 件 · 精通 {{ s.masteredCount }} {{ directionMark(s.growthDirection) }}</span>
          </div>
          <div class="bbp-skill-bar"><div class="bbp-skill-seg" :style="{ width: pct(s.proficiency) }"></div></div>
          <span class="bbp-skill-val">{{ s.proficiency }}</span>
        </div>
      </div>
    </div>

    <!-- 技能雷达 -->
    <div v-if="hasContent" class="bbp-card" data-test="bbp-radar">
      <span class="bbp-card-t">📡 技能雷达</span>
      <div v-for="r in radar" :key="r.category" class="bbp-radar-row">
        <span class="bbp-radar-label">{{ r.label }}</span>
        <div class="bbp-radar-bar"><div class="bbp-radar-seg" :style="{ width: pct(r.proficiency) }"></div></div>
        <span class="bbp-radar-val">{{ r.proficiency }}</span>
      </div>
    </div>

    <!-- 成长趋势 -->
    <div v-if="trend.length" class="bbp-card" data-test="bbp-trend">
      <span class="bbp-card-t">📈 成长趋势 · 近 90 天</span>
      <div v-for="t in trend" :key="t.date" class="bbp-trend-row">
        <span class="bbp-trend-date">{{ t.date }}</span>
        <span class="bbp-trend-val">均 {{ t.avgProficiency }} · 新增 {{ t.newItems }} · 精通 {{ t.masteredItems }}</span>
      </div>
    </div>

    <!-- 熟练度预测 -->
    <div v-if="hasContent" class="bbp-card" data-test="bbp-predict">
      <span class="bbp-card-t">🔮 熟练度预测</span>
      <div v-for="p in predictions" :key="p.category" class="bbp-predict-row">
        <span class="bbp-predict-label">{{ p.label }}</span>
        <span class="bbp-predict-cur">{{ p.currentProficiency }}</span>
        <span class="bbp-predict-arrow">→</span>
        <span class="bbp-predict-30">{{ p.predicted30Days }}</span>
        <span class="bbp-predict-arrow">→</span>
        <span class="bbp-predict-90">{{ p.predicted90Days }}</span>
        <span v-if="p.daysTo80 !== null" class="bbp-predict-days">约 {{ p.daysTo80 }} 天达 80</span>
      </div>
    </div>

    <!-- 学习路径 -->
    <div v-if="paths.length" class="bbp-card" data-test="bbp-paths">
      <span class="bbp-card-t">🛤 进行中的学习路径</span>
      <div v-for="p in paths" :key="p.id" class="bbp-path">
        <div class="bbp-path-top">
          <strong>{{ p.name }}</strong>
          <span class="bbp-path-progress">{{ p.currentStep }}/{{ p.steps.length }} 步</span>
        </div>
        <span class="bbp-path-meta">{{ p.description }} · {{ pathTargetLabel(p.targetCategory) }}</span>
      </div>
    </div>

    <!-- 技能推荐 -->
    <div v-if="recommendations.length" class="bbp-card" data-test="bbp-recs">
      <span class="bbp-card-t">💡 技能推荐</span>
      <div v-for="(r, i) in recommendations" :key="i" class="bbp-rec">
        <span class="bbp-rec-prio" :class="`bbp-rec-prio--${r.priority}`">{{ prioLabel(r.priority) }}</span>
        <div class="bbp-rec-body">
          <strong>{{ r.title }}</strong>
          <span class="bbp-rec-desc">{{ r.description }}</span>
          <span v-if="r.expectedBenefit" class="bbp-rec-benefit">{{ r.expectedBenefit }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useBagBridge } from '../modules/bag/bag-bridge'

const bridge = useBagBridge()

const health = computed(() => bridge.bagHealth.value)
const skillOverviews = computed(() => bridge.skillOverviews.value)
const radar = computed(() => bridge.radarData.value)
const trend = computed(() => bridge.growthTrendData.value)
const predictions = computed(() => bridge.predictions.value)
const paths = computed(() => bridge.activePaths.value)
const recommendations = computed(() => bridge.recommendations.value)

const hasContent = computed(() => health.value.totalItems > 0)

function pct(v: number): string {
  return `${Math.max(0, Math.min(100, v))}%`
}

function directionMark(d: string): string {
  if (d === 'up') return '↑'
  if (d === 'down') return '↓'
  return '→'
}

function prioLabel(p: string): string {
  if (p === 'high') return '优先'
  if (p === 'medium') return '建议'
  return '留意'
}

function pathTargetLabel(t: string): string {
  const map: Record<string, string> = {
    tool: '工具', language: '语言', framework: '框架', design: '设计',
    softskill: '软技能', domain: '领域', certification: '认证',
  }
  return map[t] ?? t
}
</script>

<style scoped>
.bbp {
  --bbp-line: var(--hf-overlay-white-6);
  --bbp-mut: rgba(var(--hf-white-rgb), 0.6);
  --bbp-acc: #c4a0b8;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border: 1px solid var(--bbp-line);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(196, 160, 184, 0.09), var(--hf-overlay-white-1));
}

.bbp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.bbp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
  letter-spacing: 0.02em;
}

.bbp-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  background: rgba(196, 160, 184, 0.18);
  color: var(--bbp-acc);
}

.bbp-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-md);
  border: 1px solid var(--bbp-line);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}

.bbp-card-t {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-bold);
  opacity: 0.9;
}

.bbp-health-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.bbp-hstat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-2);
}

.bbp-hstat b {
  font-size: var(--hf-f-lg);
}

.bbp-hstat span {
  font-size: var(--hf-f-xs);
  color: var(--bbp-mut);
}

.bbp-hline {
  font-size: var(--hf-f-xs);
  color: var(--bbp-mut);
}

.bbp-hsug {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin: 0;
  padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: var(--bbp-mut);
}

.bbp-skill,
.bbp-radar-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.bbp-skill-icon {
  flex: none;
  font-size: var(--hf-icon-sm);
}

.bbp-skill-body {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding-right: var(--hf-s-3xl);
}

.bbp-skill-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.bbp-skill-top strong {
  font-size: var(--hf-f-sm);
}

.bbp-skill-meta {
  font-size: var(--hf-f-xs);
  color: var(--bbp-mut);
}

.bbp-skill-bar,
.bbp-radar-bar {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-6);
  overflow: hidden;
}

.bbp-skill-seg,
.bbp-radar-seg {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, #c4a0b8, rgb(var(--hf-ink-warm-232-192-96-rgb)));
}

.bbp-skill-val,
.bbp-radar-val {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  font-size: var(--hf-f-xs);
  color: var(--bbp-mut);
}

.bbp-radar-row {
  position: relative;
}

.bbp-radar-row .bbp-radar-label {
  flex: none;
  width: 56px;
  font-size: var(--hf-f-xs);
}

.bbp-radar-row .bbp-radar-bar {
  flex: 1;
}

.bbp-radar-row .bbp-radar-val {
  position: static;
  transform: none;
  width: 24px;
  text-align: right;
}

.bbp-trend-row,
.bbp-predict-row,
.bbp-path {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.bbp-trend-date,
.bbp-predict-label,
.bbp-path-meta {
  color: var(--bbp-mut);
}

.bbp-predict-row {
  justify-content: flex-start;
}

.bbp-predict-label {
  flex: none;
  width: 56px;
}

.bbp-predict-cur,
.bbp-predict-30,
.bbp-predict-90 {
  min-width: 26px;
  text-align: center;
}

.bbp-predict-arrow {
  color: var(--bbp-mut);
}

.bbp-predict-days {
  margin-left: auto;
  color: var(--bbp-acc);
}

.bbp-path {
  flex-direction: column;
  align-items: stretch;
}

.bbp-path-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.bbp-path-progress {
  font-size: var(--hf-f-xs);
  color: var(--bbp-acc);
}

.bbp-rec {
  display: flex;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) 0;
  border-top: 1px solid var(--bbp-line);
}

.bbp-rec-prio {
  flex: none;
  align-self: flex-start;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
}

/* W2 第七批：三个优先级徽标色原为深底设计字面量，浅底徽章底（深色 20% 叠浅卡）
   上不可读（medium 实测 1.51:1）。改用 W1  ink 通道（深底值逐字节相等、值守恒；
   浅底为保色相深色版）：#e8c060→warm-232-192-96、#c46a5a→warm-196-106-90、
   #8a9a7a→moss-138-154-122。 */
.bbp-rec-prio--high { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2); color: rgba(var(--hf-ink-warm-196-106-90-rgb), 1); }
.bbp-rec-prio--medium { background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.18); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 1); }
.bbp-rec-prio--low { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2); color: rgba(var(--hf-ink-moss-138-154-122-rgb), 1); }

.bbp-rec-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.bbp-rec-body strong {
  font-size: var(--hf-f-sm);
}

.bbp-rec-desc,
.bbp-rec-benefit {
  font-size: var(--hf-f-xs);
  color: var(--bbp-mut);
}

/* ---- 浅底适配（W1 第四批 + W2 第七批补 --bbp-mut）----
   组件私有色板不随全局令牌翻转 ⇒ 浅底上仍是深底/浅字。
   本块按语义给出浅底档：深底面板底→浅色面板底、浅色文字→深墨、
   强调色→保色相深色、装饰辉光→减弱、边框→深墨弱边框。
   ⚠️ 必须用**后代选择器**（[data-bg="light"] .root）：
      scoped 会给选择器末尾加 [data-v-xxx]，写成裸 [data-bg="light"] {…}
      会编译成 [data-bg="light"][data-v-xxx] ⇒ 永不匹配（<html> 无 data-v）。
   值守恒：仅新增浅底覆写块，深底态取值完全不变。 */
[data-bg="light"] .bbp {
  --bbp-acc: #6b4a58;
  /* W2 第七批：--bbp-mut 原是白 60%（--hf-white-rgb 浅底恒 255），.bbp-card 用
     --bg-surface 翻转令牌 ⇒ 浅底卡实测 rgb(250,249,247)，白字 1.05:1。
     覆写为暖墨 0.7（浅底卡实测 ≈5.8:1）；深底态不动。 */
  --bbp-mut: rgba(31, 27, 22, 0.7);
}
</style>
