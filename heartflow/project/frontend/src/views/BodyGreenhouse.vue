<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance greenhouse">
    <!-- 统一房间壳层 -->
    <RoomLayout
      title="身体温室"
      kicker="身体也是需要被照顾的温室"
      data-enter
    >
      <!-- 藏象阁（隐藏房间父房内链） -->
      <template #actions>
        <button type="button" class="bh-btn" @click="navigateToRoom('body-wisdom')">藏象阁</button>
      </template>
      <template #meta>
    <!-- 统计概览行 -->
    <section data-enter class="overview-section">
      <div class="overview-grid">
        <article class="overview-card">
          <span class="ov-label">总记录数</span>
          <strong class="ov-value">{{ totalRecords }}</strong>
          <span class="ov-note">累计 {{ logs.length }} 条</span>
        </article>
        <article class="overview-card">
          <span class="ov-label">本周运动</span>
          <strong class="ov-value">{{ thisWeekExercise }}<small> 分</small></strong>
          <span class="ov-note" :class="thisWeekExercise >= 150 ? 'ov-note-good' : 'ov-note-warn'">
            {{ thisWeekExercise >= 150 ? '达标' : '距150分还差' + (150 - thisWeekExercise) + '分' }}
          </span>
        </article>
        <article class="overview-card">
          <span class="ov-label">平均睡眠</span>
          <strong class="ov-value">{{ sleepAvg }}<small> h</small></strong>
          <span class="ov-note" :class="sleepAvgNum >= 7 ? 'ov-note-good' : sleepAvgNum >= 6 ? 'ov-note-mid' : 'ov-note-warn'">
            {{ sleepAvgNum >= 7 ? '充足' : sleepAvgNum >= 6 ? '尚可' : '不足' }}
          </span>
        </article>
        <article class="overview-card">
          <span class="ov-label">饮食记录</span>
          <strong class="ov-value">{{ mealCount }}</strong>
          <span class="ov-note">{{ mealHealthyCount > 0 ? mealHealthyCount + ' 次健康' : '未记录健康饮食' }}</span>
        </article>
      </div>
    </section>
      </template>

    <!-- 健康仪表盘（来自 body 模块） -->
    <section data-enter class="gh-dashboard-section" v-if="dashboardSummary.overallScore > 0">
      <h3 class="section-title">📊 健康仪表盘</h3>
      <div class="gh-dashboard-grid">
        <div class="gh-dashboard-card">
          <span class="gh-dashboard-num" :class="scoreClass(dashboardSummary.overallScore)">{{ dashboardSummary.overallScore }}</span>
          <span class="gh-dashboard-label">综合评分</span>
        </div>
        <div class="gh-dashboard-card">
          <span class="gh-dashboard-num">{{ dashboardSummary.greenhouseHealth }}<small>%</small></span>
          <span class="gh-dashboard-label">温室健康</span>
        </div>
        <div class="gh-dashboard-card">
          <span class="gh-dashboard-num">{{ dashboardSummary.streak }}<small>天</small></span>
          <span class="gh-dashboard-label">连续记录</span>
        </div>
        <div class="gh-dashboard-card">
          <span class="gh-dashboard-num">{{ dashboardSummary.activeGoals }}</span>
          <span class="gh-dashboard-label">活跃目标</span>
        </div>
      </div>
    </section>

    <!-- P2 感知层：环境感知健康洞察（非侵入式，仅当有数据时展示） -->
    <section data-enter class="perception-context" v-if="hasPerceptionContext">
      <div class="pc-header">
        <span class="pc-icon">🌡</span>
        <span class="pc-label">环境感知</span>
      </div>
      <div class="pc-body">
        <p class="pc-hint" v-if="healthTrendHint">{{ healthTrendHint }}</p>
        <p class="pc-hint pc-time-hint">{{ timeOfDayHint }}</p>
      </div>
    </section>

    <!-- 身体↔情绪 互指（蓝图13:1106：两房间互相关联，非侵入） -->
    <transition name="bh-link-fade">
      <section v-if="showBodyEmotionLink" class="body-emotion-link" data-enter>
        <span class="bel-icon">🌿</span>
        <div class="bel-body">
          <p class="bel-line">身体和情绪常常一起起伏。今天身体有些疲惫，如果愿意，去花房放下一朵，不用解释。</p>
          <button class="bel-btn" @click="goEmotionGarden">去情绪花房</button>
        </div>
      </section>
    </transition>

    <!-- 快速记录 -->
    <section data-enter class="quick-log">
      <div class="log-row"><span>😴 睡眠</span><input v-model.number="sleepForm.hours" type="number" min="0" max="24" step="0.5" placeholder="小时" class="bh-input"/><button class="bh-btn" @click="logSleep">记录</button><button class="bh-btn bh-btn-ghost" @click="sleepStageOpen = !sleepStageOpen">{{ sleepStageOpen ? '收起分期' : '分期' }}</button></div>
      <div v-if="sleepStageOpen" class="sleep-stage-form">
        <div class="ssf-row">
          <label class="ssf-field">浅睡<input v-model.number="sleepStageForm.light" type="number" min="0" step="5" class="bh-input" aria-label="浅睡分钟"/></label>
          <label class="ssf-field">深睡<input v-model.number="sleepStageForm.deep" type="number" min="0" step="5" class="bh-input" aria-label="深睡分钟"/></label>
          <label class="ssf-field">REM<input v-model.number="sleepStageForm.rem" type="number" min="0" step="5" class="bh-input" aria-label="REM分钟"/></label>
          <label class="ssf-field">清醒<input v-model.number="sleepStageForm.awake" type="number" min="0" step="5" class="bh-input" aria-label="清醒分钟"/></label>
        </div>
        <div class="ssf-row">
          <label class="ssf-field">入睡<input v-model="sleepStageForm.bedtime" type="time" class="bh-input ssf-time" aria-label="入睡时点"/></label>
          <label class="ssf-field">起床<input v-model="sleepStageForm.wakeTime" type="time" class="bh-input ssf-time" aria-label="起床时点"/></label>
        </div>
        <p class="ssf-hint">
          分期与入睡/起床时点都可留空，填了才会出现在下方「睡眠分期与债务」里。
          <span v-if="stageMinutes > 0">当前分期合计 {{ (stageMinutes / 60).toFixed(1) }}h。</span>
        </p>
      </div>
      <div class="log-row"><span>🏃 运动</span><input v-model.number="exerciseForm.minutes" type="number" min="0" step="5" placeholder="分钟" class="bh-input"/><input v-model="exerciseForm.type" placeholder="类型…" class="bh-input"/><button class="bh-btn" @click="logExercise">记录</button></div>
      <div class="log-row"><span>🍽 饮食</span><input v-model="mealForm.note" placeholder="吃了什么…" class="bh-input" style="flex:2"/><button class="bh-btn" @click="logMeal">记录</button></div>
      <div class="log-row water-row">
        <span>💧 饮水</span>
        <input v-model.number="waterForm.ml" type="number" min="0" step="50" placeholder="ml" class="bh-input"/>
        <button class="bh-btn" @click="logWater">记录</button>
        <button v-for="q in WATER_QUICK" :key="q" class="bh-btn" @click="quickWater(q)">+{{ q }}</button>
      </div>
    </section>

    <!-- 呼吸跟随引导（纯CSS动画，可关闭，尊重减弱动效） -->
    <section data-enter class="breath-guide" v-if="breathGuideVisible">
      <div class="bg-head">
        <span class="bg-title">🌬 呼吸跟随</span>
        <button class="bg-hide" @click="breathGuideVisible = false">关闭</button>
      </div>
      <div class="bg-stage">
        <div class="bg-circle">
          <span class="bg-phase bg-phase-in">吸气</span>
          <span class="bg-phase bg-phase-out">呼气</span>
        </div>
      </div>
      <p class="bg-hint">跟随圆圈的缩放，缓缓吸气 4 秒、呼气 4 秒。需要时再来。</p>
    </section>

    <!-- 周期记录 -->
    <div data-enter v-if="cycleShowForm" class="quick-log" style="margin-bottom:var(--hf-s-sm);margin-top:-8px">
      <div class="log-row">
        <span>🌸 开始日</span>
        <input v-model="cycleForm.start" type="date" class="bh-input" style="flex:1" />
        <span>持续</span>
        <input v-model.number="cycleForm.duration" type="number" min="1" max="10" class="bh-input" style="width:50px" />
        <span>天</span>
        <button class="bh-btn" @click="logCycle">记录</button>
      </div>
    </div>

    <!-- 搜索与筛选 -->
    <div data-enter class="gh-search-bar">
      <input v-model="searchQuery" class="gh-search-input" placeholder="搜索记录..." />
      <select v-model="filterType" class="gh-filter-select">
        <option value="">全部类型</option>
        <option value="sleep">睡眠</option>
        <option value="exercise">运动</option>
        <option value="meal">饮食</option>
        <option value="symptom">症状</option>
      </select>
    </div>

    <!-- 植物卡片 -->
    <section data-enter class="plant-grid">
      <div class="plant-card" :style="sleepPlantStyle" role="button" tabindex="0" :aria-label="'查看睡眠树详情'" @click="showDetail='sleep'" @keydown.enter.prevent="showDetail='sleep'" @keydown.space.prevent="showDetail='sleep'">
        <div class="plant-visual">{{sleepPlantIcon}}</div><span class="plant-name">睡眠树</span><span class="plant-stat">{{sleepAvg}}h 均值</span>
        <div class="plant-effect" v-if="sleepEffect" :style="{color:sleepEffect.color}">{{sleepEffect.text}}</div>
      </div>
      <div class="plant-card" :style="exercisePlantStyle" role="button" tabindex="0" :aria-label="'查看运动藤详情'" @click="showDetail='exercise'" @keydown.enter.prevent="showDetail='exercise'" @keydown.space.prevent="showDetail='exercise'">
        <div class="plant-visual">{{exercisePlantIcon}}</div><span class="plant-name">运动藤</span><span class="plant-stat">{{exerciseWeek}}分/周</span>
        <div class="plant-effect" v-if="exerciseEffect" :style="{color:exerciseEffect.color}">{{exerciseEffect.text}}</div>
      </div>
      <div class="plant-card" :style="mealPlantStyle" role="button" tabindex="0" :aria-label="'查看饮食园详情'" @click="showDetail='meal'" @keydown.enter.prevent="showDetail='meal'" @keydown.space.prevent="showDetail='meal'">
        <div class="plant-visual">{{mealPlantIcon}}</div><span class="plant-name">饮食园</span><span class="plant-stat">{{mealCount}} 次记录</span>
        <div class="plant-effect" v-if="mealEffect" :style="{color:mealEffect.color}">{{mealEffect.text}}</div>
      </div>
      <div class="plant-card" :style="cyclePlantStyle" role="button" tabindex="0" :aria-label="'切换周期花记录表单'" @click="cycleShowForm=!cycleShowForm" @keydown.enter.prevent="cycleShowForm=!cycleShowForm" @keydown.space.prevent="cycleShowForm=!cycleShowForm">
        <div class="plant-visual">{{cyclePlantIcon}}</div><span class="plant-name">周期花</span><span class="plant-stat">{{cyclePhase}}</span>
        <div class="plant-effect" v-if="cycleEffect" :style="{color:cycleEffect.color}">{{cycleEffect.text}}</div>
      </div>
    </section>

    <!-- 植物关联提示 -->
    <section data-enter class="plant-connections" v-if="connectionText">
      <span>🔗 {{connectionText}}</span>
    </section>

    <!-- 周趋势总览 -->
    <section data-enter class="chart-section">
      <h3 class="section-title">周趋势总览</h3>
      <div class="chart-legend">
        <span class="legend-item">睡眠(h)</span>
        <span class="legend-item">运动(分)</span>
        <span class="legend-item">饮食(次)</span>
      </div>
    </section>

    <!-- 睡眠分析：近7天柱状图 -->
    <section data-enter class="chart-section" v-if="sleepChartData.length > 0">
      <h3 class="section-title">😴 近7天睡眠</h3>
      <div class="bar-chart">
        <div class="bar-chart-yaxis">
          <span>10h</span><span>8h</span><span>6h</span><span>4h</span><span>2h</span><span>0</span>
        </div>
        <div class="bar-chart-body">
          <div class="bar-chart-gridlines">
            <div class="grid-line" style="bottom:100%"></div>
            <div class="grid-line" style="bottom:80%"></div>
            <div class="grid-line" style="bottom:60%"></div>
            <div class="grid-line" style="bottom:40%"></div>
            <div class="grid-line" style="bottom:20%"></div>
            <div class="grid-line" style="bottom:0%"></div>
          </div>
          <div class="bar-group">
            <div v-for="(item, idx) in sleepChartData" :key="idx" class="bar-column">
              <div class="bar-wrapper">
                <div
                  class="bar-fill"
                  :class="{ 'bar-low': item.hours < 6 }"
                  :style="{ height: (item.hours / 10) * 100 + '%' }"
                  :title="item.label + ' ' + item.hours + 'h'"
                >
                  <span class="bar-value">{{ item.hours.toFixed(1) }}</span>
                </div>
              </div>
              <span class="bar-label">{{ item.dayLabel }}</span>
            </div>
          </div>
          <!-- 6小时警戒线 -->
          <div class="bar-threshold-line" style="bottom:60%">
            <span class="bar-threshold-label">6h 警戒线</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 睡眠分期与债务（INCR-586：分期堆叠条 + 7/14 日债务条 + 作息规律性） -->
    <SleepStagesPanel :logs="logs" :goal-minutes="sleepGoalMinutes" @update:goal-minutes="onSetSleepGoal" />

    <!-- 补水追踪（INCR-590：个性化参考目标 + 进度环 + 近 7 日） -->
    <HydrationPanel :metrics="bodyMetrics" :goal-override-ml="waterGoalMl" @update:goal-override-ml="onSetWaterGoal" />

    <!-- 禁食追踪（INCR-589：窗口预设 + 当前计时 + 分区 + Journal，计时中不弹窗不推送） -->
    <FastingPanel
      :sessions="fastingList"
      @start="onStartFasting"
      @end="onEndFasting"
      @update-reflection="onUpdateFastingReflection"
      @remove="onRemoveFastingSession"
    />

    <!-- 症状追踪（INCR-592：结构化症状多选 + 严重度 0-3 + 事实对照） -->
    <SymptomPanel :logs="logs" :cycle-history="cycleRecord.history" @add="onAddSymptoms" />

    <!-- 用药与补剂（INCR-591：清单 + 时点 + 依从率 + 副作用单独记录，提醒经殿堂触角） -->
    <MedicationPanel
      :items="medItems"
      :doses="medDoses"
      :side-effects="medSideEffects"
      @add-item="onAddMedicationItem"
      @remove-item="onRemoveMedicationItem"
      @toggle-item="onToggleMedicationItem"
      @log-dose="onLogDose"
      @add-side-effect="onAddSideEffect"
      @sync-reminders="onSyncMedicationReminders"
    />

    <!-- 恢复分 / 准备度（INCR-587：静息心率 + 睡眠对照，参考区间、非诊断） -->
    <RecoveryPanel
      :sleep-samples="sleepSamples"
      :resting-records="restingRecords"
      :sleep-goal-minutes="sleepGoalMinutes"
      @log-resting-hr="onLogRestingHr"
      @remove-resting-hr="onRemoveRestingHr"
    />

    <!-- 个人基线 / 偏离预警（INCR-594：滚动窗口自身对照，非医疗口径） -->
    <BaselinePanel :metrics="bodyMetrics" />

    <!-- 跨域因素关联（INCR-595：身体自评 × 睡眠/运动/饮水/专注/情绪，只读桥接、同期差异非因果） -->
    <BodyFactorsPanel :entries="factorEntries" :ratings="bodyRatings" />

    <!-- 运动分析：近4周趋势 -->
    <section class="chart-section" v-if="exerciseChartData.length > 0">
      <h3 class="section-title">🏃 近4周运动趋势</h3>
      <div class="bar-chart">
        <div class="bar-chart-yaxis">
          <span>200</span><span>150</span><span>100</span><span>50</span><span>0</span>
        </div>
        <div class="bar-chart-body">
          <div class="bar-chart-gridlines">
            <div class="grid-line" style="bottom:100%"></div>
            <div class="grid-line" style="bottom:75%"></div>
            <div class="grid-line" style="bottom:50%"></div>
            <div class="grid-line" style="bottom:25%"></div>
            <div class="grid-line" style="bottom:0%"></div>
          </div>
          <div class="bar-group">
            <div v-for="(item, idx) in exerciseChartData" :key="idx" class="bar-column">
              <div class="bar-wrapper">
                <div
                  class="bar-fill bar-fill-exercise"
                  :class="{ 'bar-achieved': item.minutes >= 150 }"
                  :style="{ height: Math.min((item.minutes / 200) * 100, 100) + '%' }"
                  :title="item.weekLabel + ' ' + item.minutes + '分'"
                >
                  <span class="bar-value">{{ item.minutes }}</span>
                </div>
              </div>
              <span class="bar-label">{{ item.weekLabel }}</span>
            </div>
          </div>
          <!-- WHO 150分钟推荐线 -->
          <div class="bar-threshold-line" style="bottom:75%">
            <span class="bar-threshold-label">WHO 150分</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 饮食记录分析 -->
    <section class="meal-section" v-if="mealLogs.length > 0">
      <h3 class="section-title">🍽 饮食记录</h3>
      <div class="meal-tags">
        <span class="meal-tag meal-tag-healthy">健康 {{ mealHealthyCount }}</span>
        <span class="meal-tag meal-tag-normal">普通 {{ mealNormalCount }}</span>
        <span class="meal-tag meal-tag-indulgent">放纵 {{ mealIndulgentCount }}</span>
      </div>
      <div class="meal-summary">
        <p class="meal-summary-text">
          最近饮食：
          <template v-for="(m, idx) in recentMeals" :key="idx">
            <span :class="'meal-type-badge meal-type-' + m.classify">{{ m.note }}</span>
            <template v-if="idx < recentMeals.length - 1"> · </template>
          </template>
        </p>
        <p class="meal-insight" v-if="mealInsightText">{{ mealInsightText }}</p>
      </div>
    </section>

    <!-- 周期历史记录 -->
    <section class="cycle-section" v-if="cycleRecord.history.length > 0">
      <h3 class="section-title">🌸 周期历史</h3>
      <div class="cycle-history-list">
        <div v-for="(c, idx) in sortedCycleHistory" :key="idx" class="cycle-history-item">
          <span class="cycle-h-date">{{ c.start }}</span>
          <span class="cycle-h-duration">{{ c.duration }} 天</span>
          <span class="cycle-h-interval" v-if="idx < sortedCycleHistory.length - 1">
            间隔 {{ cycleIntervals[idx] }} 天
          </span>
        </div>
      </div>
      <div class="cycle-insight" v-if="cycleDeviationText">
        <span>{{ cycleDeviationText }}</span>
      </div>
    </section>

    <!-- 周期预测（INCR-593：纯本地推算，非医疗口径） -->
    <section data-enter class="cycle-predict-section" v-if="cycleRecord.history.length > 0">
      <h3 class="section-title">🌸 周期预测</h3>
      <p class="cycle-disclaimer">{{ cycleDisclaimer }}</p>

      <div class="cycle-phase-row" v-if="cyclePhaseInfo.hasData">
        <span class="cycle-phase-tag" :class="'phase-' + cyclePhaseInfo.phase">
          {{ cyclePhaseInfo.label }}
        </span>
        <span class="cycle-phase-day">周期第 {{ cyclePhaseInfo.dayInCycle }} 天 · 参考周期 {{ cyclePhaseInfo.cycleLength }} 天</span>
      </div>

      <div class="cycle-predict-grid" v-if="cyclePrediction">
        <div class="cycle-predict-item">
          <span class="cp-label">下次经期（预测）</span>
          <span class="cp-value">{{ cyclePrediction.predictedStart }}</span>
          <span class="cp-sub">区间 {{ cyclePrediction.earliestStart }} ~ {{ cyclePrediction.latestStart }}</span>
          <span class="cp-sub">
            {{ cyclePrediction.daysUntil >= 0 ? '约 ' + cyclePrediction.daysUntil + ' 天后' : '预测日已过 ' + (-cyclePrediction.daysUntil) + ' 天' }}
          </span>
        </div>
        <div class="cycle-predict-item" v-if="cycleFertile">
          <span class="cp-label">易孕窗口（参考）</span>
          <span class="cp-value">{{ cycleFertile.start }} ~ {{ cycleFertile.end }}</span>
          <span class="cp-sub">排卵日约 {{ cycleFertile.ovulation }}</span>
        </div>
      </div>
    </section>

    <!-- 身体三环（P2 收口面板） -->
    <BodyRingsPanel />

    <!-- 营养计算（body 模块，原已实现但未挂载） -->
    <NutritionPanel />

    <!-- 营养分析（body/meal-nutrition 模块，饮食记录 → 营养评分） -->
    <MealNutritionPanel :logs="logs" />

    <!-- 身体数据接入（INCR-06：运动手记 · 手动录入聚合） -->
    <ExerciseTrackerPanel />

    <!-- 作息时段分析（body·chronotype，INCR-175） -->
    <ChronotypeAnalysisPanel />

    <!-- 健康目标管理（body，INCR-175） -->
    <HealthGoalsPanel />

    <!-- 健康提醒管理（body，INCR-175） -->
    <HealthRemindersPanel />

    <!-- 健康报告档案（body，需要 logs prop，INCR-178） -->
    <HealthReportPanel :logs="logs" />

    <!-- 体质调理方案（INCR-257 补挂载孤儿组件：依体质选养法·吃动息按饮四季调护） -->
    <WellnessPlanPanel />

    <!-- 近期记录 -->
    <section class="recent-logs" v-if="recentLogs.length">
      <h3 class="section-title">📜 近期记录</h3>
      <div v-for="l in recentLogs" :key="l.id" class="log-item"><span>{{l.icon}}</span><span>{{l.text}}</span><span class="log-time">{{l.time}}</span></div>
    </section>
    <EmptyState
      v-if="recentLogs.length===0"
      icon="🌱"
      title="温室还是空的"
      :glow="false"
      cta-label=""
    />
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { storage } from '../engine/storage'
import { useHealth } from '../resonance/bridges/health'
import { useEmotion } from '../resonance/bridges/emotion'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useHealthDashboard, useBodyGreenhouse, learnCycleLength, predictNextPeriod, fertileWindow, cyclePhaseAt, cycleDeviation, CYCLE_DISCLAIMER, SYMPTOM_SEVERITY_META, sleepSamplesFromLogs } from '../modules/body'
import type { MedicationItemInput, MedicationDoseInput, SideEffectInput, BodyFactorEntry, BodySelfRating, FastingPresetKey } from '../modules/body'
import { getAllSessions } from '../modules/timer'
import { EMOTION_VALENCE } from '../modules/emotion'
import { getLocalDateKey } from '../utils/time'
import { useNotificationEngine } from '../modules/touchpoints/notification-engine'
import BodyRingsPanel from '../components/BodyRingsPanel.vue'
import NutritionPanel from '../components/NutritionPanel.vue'
import MealNutritionPanel from '../components/MealNutritionPanel.vue'
import ExerciseTrackerPanel from '../components/ExerciseTrackerPanel.vue'
import SleepStagesPanel from '../components/SleepStagesPanel.vue'
import HydrationPanel from '../components/HydrationPanel.vue'
import SymptomPanel from '../components/SymptomPanel.vue'
import MedicationPanel from '../components/MedicationPanel.vue'
import RecoveryPanel from '../components/RecoveryPanel.vue'
import BaselinePanel from '../components/BaselinePanel.vue'
import BodyFactorsPanel from '../components/BodyFactorsPanel.vue'
import FastingPanel from '../components/FastingPanel.vue'
import ChronotypeAnalysisPanel from '../components/ChronotypeAnalysisPanel.vue'
import HealthGoalsPanel from '../components/HealthGoalsPanel.vue'
import HealthRemindersPanel from '../components/HealthRemindersPanel.vue'
import HealthReportPanel from '../components/HealthReportPanel.vue'
import WellnessPlanPanel from '../components/WellnessPlanPanel.vue'
import { usePerceptionStore } from '../stores/perception'
import { navigateToRoom } from '../composables/useRoomNavigation'

const { entranceRef, entranceClass } = useViewEntrance()

// ---- F7 呼吸跟随引导：纯 CSS 动画，可关闭，尊重减弱动效 ----
const breathGuideVisible = ref(storage.getKV<boolean>('hf:greenhouse_guide', true))
watch(breathGuideVisible, (v) => storage.setKV('hf:greenhouse_guide', v))

// ---- 健康仪表盘模块集成 ----
const healthDashboard = useHealthDashboard()

const dashboardSummary = computed(() => {
  const d = healthDashboard.dashboard.value
  return {
    overallScore: d.overallScore,
    achievementRate: d.achievementRate,
    greenhouseHealth: d.greenhouseHealth,
    streak: d.streak,
    activeGoals: d.activeGoals.length,
  }
})

const health = useHealth()
const { bodyLogs: logs, thisWeekSleepAvg: sleepAvgNum, sleepGoalMinutes, waterGoalMl, medicationItems, medicationDoses, sideEffectLogs, restingHrRecords, fastingSessions } = health
// 用药 / 补剂（INCR-591）：面板以空数组兜底，避免旧数据/桩环境缺字段时渲染异常
const medItems = computed(() => medicationItems?.value ?? [])
const medDoses = computed(() => medicationDoses?.value ?? [])
const medSideEffects = computed(() => sideEffectLogs?.value ?? [])

// ---- 恢复分（INCR-587）：睡眠样本由身体日志映射，静息心率来自本机打卡 ----
const sleepSamples = computed(() => sleepSamplesFromLogs(logs?.value ?? []))
const restingRecords = computed(() => restingHrRecords?.value ?? [])
function onLogRestingHr(payload: { bpm: number; hrv?: number }) {
  health.logRestingHr?.(payload)
}
function onRemoveRestingHr(id: string) {
  health.removeRestingHr?.(id)
}

// ---- 禁食追踪（INCR-589）：窗口预设 + 计时 + Journal，计时中不弹窗不推送 ----
const fastingList = computed(() => fastingSessions?.value ?? [])
function onStartFasting(payload: { presetKey: FastingPresetKey; plannedHours: number }) {
  health.startFasting?.(payload)
}
function onEndFasting(payload: { id: string; reflection?: string }) {
  health.endFasting?.(payload.id, payload.reflection)
}
function onUpdateFastingReflection(payload: { id: string; reflection: string }) {
  health.updateFastingReflection?.(payload.id, payload.reflection)
}
function onRemoveFastingSession(id: string) {
  health.removeFastingSession?.(id)
}

// ---- 补水追踪（INCR-590：复用 greenhouse 的 water 指标链路） ----
const greenhouse = useBodyGreenhouse()
const bodyMetrics = greenhouse.metrics

// ---- 跨域因素关联（INCR-595）：只读桥接 body / emotion / timer，按本地日键聚合 ----
// 情绪经共振桥 useEmotion 取数（避免 body → emotion 形成循环依赖），专注经 timer 模块只读。
const emotionBridge = useEmotion()

function clampSelfScore(v: number): number {
  return Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0))
}

/** 各因素按记录时间的原始条目（睡眠/运动/饮水/专注/情绪），交由纯函数引擎按日聚合 */
const factorEntries = computed<BodyFactorEntry[]>(() => {
  const out: BodyFactorEntry[] = []
  // 睡眠 / 运动：身体日志
  for (const l of logs?.value ?? []) {
    if (l.type === 'sleep') {
      const hours = Number(l.value?.hours)
      if (Number.isFinite(hours) && hours > 0) out.push({ factor: 'sleep', at: l.at, amount: Math.round(hours * 60) })
    } else if (l.type === 'exercise') {
      const min = Number(l.value?.minutes)
      if (Number.isFinite(min) && min > 0) out.push({ factor: 'exercise', at: l.at, amount: min })
    }
  }
  // 饮水：water 指标
  for (const m of bodyMetrics?.value ?? []) {
    if (m.type === 'water') {
      const ml = Number(m.value)
      if (Number.isFinite(ml) && ml > 0) out.push({ factor: 'water', at: m.timestamp, amount: ml })
    }
  }
  // 专注：计时器已完成会话
  for (const s of getAllSessions()) {
    if (s.status !== 'completed' || !s.completedAt) continue
    const min = Math.round((s.elapsed || 0) / 60000)
    if (min > 0) out.push({ factor: 'focus', at: s.completedAt, amount: min })
  }
  // 情绪：情绪花房记录（价态）
  for (const r of emotionBridge.records?.value ?? []) {
    out.push({ factor: 'emotion', at: r.createdAt, amount: EMOTION_VALENCE[r.type] ?? 0 })
  }
  return out
})

/** 当日身体自评 0-100：由当天「精力」(1-5→×20) 与「心情」(0-10→×10) 指标归一化后取均值 */
const bodyRatings = computed<BodySelfRating[]>(() => {
  const byDay = new Map<string, number[]>()
  for (const m of bodyMetrics?.value ?? []) {
    let score: number | null = null
    if (m.type === 'energy') score = clampSelfScore(m.value * 20)
    else if (m.type === 'mood') score = clampSelfScore(m.value * 10)
    if (score === null || !m.date) continue
    const arr = byDay.get(m.date) ?? []
    arr.push(score)
    byDay.set(m.date, arr)
  }
  const out: BodySelfRating[] = []
  for (const [date, arr] of byDay) {
    out.push({ date, score: Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * 10) / 10 })
  }
  return out
})

// 蓝图13:1106 身体温室↔情绪花房 互指：身体疲惫（温室健康<60% 或连续记录中断）时，
// 以非侵入的温和卡片引向情绪花房，不评判、不催促。
const showBodyEmotionLink = computed(
  () => dashboardSummary.value.greenhouseHealth < 60 || dashboardSummary.value.streak === 0,
)
function goEmotionGarden() { navigateToRoom('garden') }

// ---- P2 感知层：环境感知健康洞察 ----
const perceptionStore = usePerceptionStore()
const perceptionEnv = computed(() => perceptionStore.environment)

/** 感知层健康趋势摘要（脱敏） */
const healthTrendHint = computed(() => {
  const hs = perceptionEnv.value.healthSummary
  if (!hs || !hs.lastSynced) return null
  const parts: string[] = []
  if (hs.stepsTrend === 'more') parts.push('今日步数多于昨日')
  else if (hs.stepsTrend === 'less') parts.push('今日步数少于昨日')
  if (hs.sleepTrend === 'longer') parts.push('睡眠时间比昨日长')
  else if (hs.sleepTrend === 'shorter') parts.push('睡眠时间比昨日短')
  if (hs.heartRateTrend === 'lower') parts.push('心率趋于平稳')
  else if (hs.heartRateTrend === 'higher') parts.push('心率略有升高')
  if (parts.length === 0) return null
  return parts.join('；')
})

/** 感知层时段上下文 */
const timeOfDayHint = computed(() => {
  const tod = perceptionEnv.value.timeOfDay
  switch (tod) {
    case 'morning': return '晨间是身体苏醒的黄金时间，一杯温水 + 轻柔拉伸'
    case 'afternoon': return '午后血糖波动，短暂散步有助于恢复精力'
    case 'evening': return '晚间运动应安排在睡前2小时以上'
    case 'night': return '深夜了，身体需要安静下来准备入睡'
    default: return null
  }
})

/** 是否有感知数据可展示 */
const hasPerceptionContext = computed(() =>
  healthTrendHint.value !== null || perceptionEnv.value.ambientLight !== null
)
function addLog(type: string, value: Record<string, any>) { health.addBodyLog(type as any, value) }

const sleepForm = ref({ hours: 7 })
// 可选分期录入（INCR-586）：留空则仅记录时长，保持存量行为不变
const sleepStageOpen = ref(false)
const sleepStageForm = ref({ light: 0, deep: 0, rem: 0, awake: 0, bedtime: '', wakeTime: '' })
const stageMinutes = computed(() =>
  (sleepStageForm.value.light || 0) + (sleepStageForm.value.deep || 0) +
  (sleepStageForm.value.rem || 0) + (sleepStageForm.value.awake || 0),
)
const exerciseForm = ref({ minutes: 30, type: '' })
const mealForm = ref({ note: '' })
// 补水快速记录（INCR-590）：默认 250ml，另提供 200/300/500 一键档
const waterForm = ref({ ml: 250 })
const WATER_QUICK = [200, 300, 500] as const
const showDetail = ref('')
const cycleShowForm = ref(false)
// ⚠️ 周期起始日按本地日历日（date input 的值即用户所在时区的日期）
const cycleForm = ref({ start: getLocalDateKey(), duration: 5 })

function logSleep() {
  const hours = sleepForm.value.hours
  if (!(hours > 0)) return
  const f = sleepStageForm.value
  const stages = { light: f.light || 0, deep: f.deep || 0, rem: f.rem || 0, awake: f.awake || 0 }
  const total = stages.light + stages.deep + stages.rem + stages.awake
  const payload: { hours: number; stages?: typeof stages; bedtime?: string; wakeTime?: string } = { hours }
  if (total > 0) payload.stages = stages
  if (f.bedtime) payload.bedtime = f.bedtime
  if (f.wakeTime) payload.wakeTime = f.wakeTime
  if (health.addSleepLog) health.addSleepLog(payload)
  else addLog('sleep', payload)
  sleepForm.value.hours = 7
  sleepStageForm.value = { light: 0, deep: 0, rem: 0, awake: 0, bedtime: '', wakeTime: '' }
}

function onSetSleepGoal(minutes: number) { health.setSleepGoal?.(minutes) }
function logExercise() {
  if (exerciseForm.value.minutes > 0) { addLog('exercise', { minutes: exerciseForm.value.minutes, type: exerciseForm.value.type || '运动' }); exerciseForm.value.minutes = 30; exerciseForm.value.type = '' }
}
function logMeal() {
  if (mealForm.value.note.trim()) { addLog('meal', { note: mealForm.value.note }); mealForm.value.note = '' }
}
function logWater() {
  const ml = Number(waterForm.value.ml)
  if (ml > 0) greenhouse.addMetric('water', Math.round(ml))
}
function quickWater(ml: number) {
  greenhouse.addMetric('water', ml)
}
function onSetWaterGoal(ml: number) { health.setWaterGoal?.(ml) }

// ---- 症状记录（INCR-592）：多选症状共用同一严重度，逐条落库 ----
function onAddSymptoms(payload: { names: string[]; severity: number }) {
  const names = Array.isArray(payload?.names) ? payload.names : []
  for (const name of names) {
    const n = typeof name === 'string' ? name.trim() : ''
    if (!n) continue
    if (health.addSymptomLog) health.addSymptomLog({ name: n, severity: payload.severity })
    else addLog('symptom', { name: n, severity: payload.severity })
  }
}

// ---- 用药 / 补剂（INCR-591）：条目 / 服药 / 副作用分离，提醒经殿堂触角 ----
const notificationEngine = useNotificationEngine()

function onAddMedicationItem(payload: MedicationItemInput) {
  health.addMedicationItem?.(payload)
}
function onRemoveMedicationItem(id: string) {
  health.removeMedicationItem?.(id)
}
function onToggleMedicationItem(id: string) {
  health.toggleMedicationItem?.(id)
}
function onLogDose(payload: { itemId: string; slot: string; skipped: boolean }) {
  if (!payload?.itemId) return
  const input: MedicationDoseInput = {
    itemId: payload.itemId,
    slot: payload.slot || undefined,
    skipped: !!payload.skipped,
  }
  health.logMedicationDose?.(input)
}
function onAddSideEffect(payload: { names: string[]; severity: number; itemId?: string }) {
  const names = Array.isArray(payload?.names) ? payload.names : []
  for (const name of names) {
    const n = typeof name === 'string' ? name.trim() : ''
    if (!n) continue
    const input: SideEffectInput = { name: n, severity: payload.severity, itemId: payload.itemId }
    health.addSideEffectLog?.(input)
  }
}

/** 用药提醒经殿堂触角（不弹窗）：尊重静默时段，逐条落入通知列表 */
function onSyncMedicationReminders(slots: { itemId: string; name: string; slot: string }[]) {
  if (!Array.isArray(slots) || slots.length === 0) return
  if (notificationEngine.isInQuietHours()) return
  for (const s of slots) {
    notificationEngine.send('reminder', '用药提醒', `${s.name}${s.slot ? ' · ' + s.slot : ''} 到记录时间了`, {
      icon: '💊',
      channel: 'widget',
      roomId: 'body-greenhouse',
      metadata: { itemId: s.itemId, slot: s.slot },
    })
  }
}

const cycleRecord = computed(() => health.cycleData.value)
function logCycle() {
  const v = cycleForm.value; if (!v.start) return
  health.logCycle(v.start, v.duration || 5)
  cycleShowForm.value = false
}

const searchQuery = ref('')
const filterType = ref('')

// ---- 统计概览 ----
const totalRecords = computed(() => logs.value.length)
const thisWeekExercise = health.thisWeekExerciseMinutes

// ---- 睡眠 ----
const sleepAvg = computed(() => {
  const v = sleepAvgNum.value; return v > 0 ? v.toFixed(1) : '--'
})

/** 睡眠柱状图：近7天，每天取平均值 */
const sleepChartData = computed(() => {
  const sleepLogs = logs.value.filter(l => l.type === 'sleep')
  if (!sleepLogs.length) return []
  const days: { label: string; dayLabel: string; hours: number; count: number }[] = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now); d.setDate(now.getDate() - i)
    // ⚠️ 分桶键按本地日历日；sleepLogs.at 是 UTC ISO 串，两侧都不可切前 10 位取 UTC 日。
    const dateStr = getLocalDateKey(d)
    const dayLogs = sleepLogs.filter(l => l.at && getLocalDateKey(new Date(l.at)) === dateStr)
    const total = dayLogs.reduce((a, l) => a + (l.value.hours || 0), 0)
    const avg = dayLogs.length > 0 ? total / dayLogs.length : 0
    const dayLabels = ['日', '一', '二', '三', '四', '五', '六']
    days.push({
      label: dateStr,
      dayLabel: dayLabels[d.getDay()],
      hours: avg,
      count: dayLogs.length,
    })
  }
  return days
})

const sleepPlantIcon = computed(() => {
  const a = sleepAvgNum.value; if (a <= 0) return '🌱'
  if (a >= 7.5) return '🌳'; if (a >= 6) return '🌿'; return '🍂'
})
const sleepPlantStyle = computed(() => {
  const a = sleepAvgNum.value
  return { opacity: a <= 0 ? 0.75 : 0.75 + Math.min(a / 10, 0.25), filter: a > 0 && a < 5 ? 'saturate(0.5)' : 'none' }
})

// ---- 运动 ----
const recentExercise = computed(() => logs.value.filter(l => l.type === 'exercise').slice(0, 30))
const exerciseWeek = computed(() => recentExercise.value.reduce((a, l) => a + (l.value.minutes || 0), 0))

/** 近4周运动趋势：按 ISO 周分组 */
const exerciseChartData = computed(() => {
  const exLogs = logs.value.filter(l => l.type === 'exercise')
  if (!exLogs.length) return []
  function getWeekNumber(d: Date): number {
    const temp = new Date(d.valueOf())
    const dayNum = (d.getDay() + 6) % 7
    temp.setDate(temp.getDate() - dayNum + 3)
    const firstThursday = temp.valueOf()
    temp.setMonth(0, 1)
    if (temp.getDay() !== 4) { temp.setMonth(0, 1 + ((4 - temp.getDay()) + 7) % 7) }
    return 1 + Math.ceil((firstThursday - temp.valueOf()) / 604800000)
  }
  const now = new Date()
  const currentWeek = getWeekNumber(now)
  const currentYear = now.getFullYear()
  const weeks: { weekKey: string; weekLabel: string; minutes: number }[] = []
  for (let i = 3; i >= 0; i--) {
    const targetWeek = currentWeek - i
    const weekKey = `${currentYear}-W${String(targetWeek).padStart(2, '0')}`
    const weekLogs = exLogs.filter(l => {
      const d = new Date(l.at)
      return getWeekNumber(d) === targetWeek && d.getFullYear() === currentYear
    })
    const total = weekLogs.reduce((a, l) => a + (l.value.minutes || 0), 0)
    weeks.push({ weekKey, weekLabel: `W${targetWeek}`, minutes: total })
  }
  return weeks
})

const exercisePlantIcon = computed(() => {
  const w = exerciseWeek.value
  if (w >= 150) return '🌿'; if (w >= 60) return '🌱'; return '🪴'
})
const exercisePlantStyle = computed(() => ({ opacity: 0.75 + Math.min(exerciseWeek.value / 300, 0.25) }))

// ---- 饮食 ----
const mealLogs = computed(() => logs.value.filter(l => l.type === 'meal'))
const mealCount = computed(() => mealLogs.value.length)

/** 饮食类型分类 */
function classifyMeal(note: string): 'healthy' | 'normal' | 'indulgent' {
  const h = ['沙拉', '蔬菜', '水果', '鸡胸肉', '鱼', '全麦', '燕麦', '坚果', '牛油果', '藜麦', '羽衣甘蓝', '蛋白', '轻食', '水煮', '蒸', '清炒']
  const ind = ['炸鸡', '汉堡', '披萨', '奶茶', '蛋糕', '烧烤', '火锅', '油炸', '薯条', '可乐', '冰淇淋', '巧克力', '辣条', '泡面', '外卖']
  const lower = note.toLowerCase()
  for (const kw of ind) { if (lower.includes(kw)) return 'indulgent' }
  for (const kw of h) { if (lower.includes(kw)) return 'healthy' }
  return 'normal'
}

const mealHealthyCount = computed(() => mealLogs.value.filter(l => classifyMeal(l.value.note || '') === 'healthy').length)
const mealNormalCount = computed(() => mealLogs.value.filter(l => classifyMeal(l.value.note || '') === 'normal').length)
const mealIndulgentCount = computed(() => mealLogs.value.filter(l => classifyMeal(l.value.note || '') === 'indulgent').length)

const recentMeals = computed(() =>
  mealLogs.value.slice(0, 5).map(l => ({ note: l.value.note || '', classify: classifyMeal(l.value.note || '') }))
)

const mealInsightText = computed(() => {
  const h = mealHealthyCount.value; const ind = mealIndulgentCount.value; const total = mealCount.value
  if (total === 0) return ''
  const hPct = Math.round((h / total) * 100)
  const indPct = Math.round((ind / total) * 100)
  if (hPct >= 60) return '饮食结构以健康食材为主，继续保持'
  if (indPct >= 50) return '放纵饮食占比较高，可以尝试加入更多蔬果'
  if (hPct >= 30) return '饮食搭配比较均衡'
  return '可以多记录一些健康饮食选择'
})

const mealPlantIcon = computed(() => {
  const c = mealCount.value
  if (c > 20) return '🌻'; if (c > 5) return '🌱'; return '🪴'
})
const mealPlantStyle = computed(() => ({ opacity: 0.75 + Math.min(mealCount.value / 40, 0.25) }))

// ---- 周期 ----
// 周期预测（INCR-593）：以本地日历日推算，纯函数引擎，非医疗口径
const cycleStats = computed(() => learnCycleLength(cycleRecord.value.history))
const cyclePrediction = computed(() => predictNextPeriod(cycleRecord.value.history, getLocalDateKey()))
const cycleFertile = computed(() => cyclePrediction.value ? fertileWindow(cyclePrediction.value.predictedStart) : null)
const cyclePhaseInfo = computed(() => cyclePhaseAt(getLocalDateKey(), cycleRecord.value.history, cycleStats.value))
const cycleDeviationText = computed(() => cycleDeviation(cycleStats.value))
const cycleDisclaimer = CYCLE_DISCLAIMER
function scoreClass(s: number) {
  return s >= 80 ? 'score-good' : s >= 60 ? 'score-info' : s >= 40 ? 'score-ok' : 'score-poor'
}
const lastCycleDuration = computed(() => {
  const h = cycleRecord.value.history
  if (!h.length) return cycleRecord.value.lastDuration || 5
  const sorted = [...h].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
  return sorted[sorted.length - 1].duration || 5
})

const cyclePlantIcon = computed(() => {
  const info = cyclePhaseInfo.value
  if (!info.hasData || info.phase === 'unknown') return '🌸'
  if (info.phase === 'menstrual') return '🌺'
  if (info.phase === 'ovulation') return '🌷'
  return '🌸'
})
const cyclePhase = computed(() => {
  const info = cyclePhaseInfo.value
  if (!info.hasData || info.phase === 'unknown') return '待记录'
  if (info.phase === 'menstrual') return `第${info.dayInCycle}/${lastCycleDuration.value}天`
  return info.label
})
const cyclePlantStyle = computed(() => {
  if (!cycleRecord.value.lastStart) return { opacity: 0.75 }
  return { opacity: 0.75 }
})

const sortedCycleHistory = computed(() => {
  return [...cycleRecord.value.history].sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime())
})

const cycleIntervals = computed(() => {
  const h = sortedCycleHistory.value
  const intervals: number[] = []
  for (let i = 0; i < h.length - 1; i++) {
    const curr = new Date(h[i].start).getTime()
    const next = new Date(h[i + 1].start).getTime()
    const diff = Math.round((curr - next) / 86400000)
    intervals.push(diff)
  }
  return intervals
})

const cycleEffect = computed(() => {
  const s = cycleStats.value
  if (s && s.sampleCount >= 2 && s.isRegular) return { text: '🌸 周期规律', color: '#34d399' }
  return null
})

// ---- 植物关联分析 ----
const sleepEffect = computed(() => {
  const a = sleepAvgNum.value
  if (a <= 0) return null
  if (a < 5) return { text: '🍂 睡眠不足', color: '#c05050' }
  if (a < 6.5) return { text: '🌿 需要更多休息', color: '#f0c040' }
  return { text: '🌳 状态良好', color: '#34d399' }
})
const exerciseEffect = computed(() => {
  const w = exerciseWeek.value
  if (w < 30) return { text: '🪴 运动偏少', color: '#f0c040' }
  if (w >= 150) return { text: '🌿 活力充沛', color: '#34d399' }
  return null
})
const mealEffect = computed(() => {
  const h = mealHealthyCount.value; const total = mealCount.value
  if (total === 0) return null
  const pct = Math.round((h / total) * 100)
  if (pct >= 60) return { text: '🥗 饮食健康', color: '#34d399' }
  if (pct <= 20 && total > 3) return { text: '🍕 偏重口味', color: '#f0c040' }
  return null
})

const connectionText = computed(() => {
  const parts: string[] = []
  const s = sleepAvgNum.value; const e = exerciseWeek.value
  const mHealthy = mealHealthyCount.value; const mTotal = mealCount.value
  if (!isNaN(s) && s < 6 && e < 30) parts.push('睡眠不足可能影响了运动意愿')
  if (!isNaN(s) && s < 5 && mTotal < 5) parts.push('睡眠和饮食都需要关注')
  if (!isNaN(s) && s >= 7 && e >= 100) parts.push('睡眠充足，运动活跃——身体在良性循环')
  if (!isNaN(s) && s >= 7 && mHealthy > 0 && mHealthy >= mTotal * 0.5) parts.push('良好睡眠 + 健康饮食，身体状态正在改善')
  if (e >= 100 && mTotal > 0 && mHealthy >= mTotal * 0.4) parts.push('运动配合健康饮食，效果最佳')
  if (!isNaN(s) && s >= 7 && e >= 150) parts.push('运动量达标且睡眠充足——这是理想的身体节奏')
  if (e >= 60 && !isNaN(s) && s >= 6.5) parts.push('运动后睡眠质量有所提升，身心在正向循环')
  if (mTotal > 0 && mHealthy >= mTotal * 0.6 && !isNaN(s) && s >= 7) parts.push('饮食和睡眠都很好，身体能量管理优秀')
  return parts[0] || ''
})

// ---- 近期记录 ----
const recentLogs = computed(() =>
  logs.value
    .filter(l => {
      if (filterType.value && l.type !== filterType.value) return false
      if (searchQuery.value) {
        const q = searchQuery.value.toLowerCase()
        if (l.type === 'sleep' && !String(l.value.hours).includes(q)) return false
        if (l.type === 'exercise' && !(l.value.type || '').toLowerCase().includes(q) && !String(l.value.minutes).includes(q)) return false
        if (l.type === 'meal' && !(l.value.note || '').toLowerCase().includes(q)) return false
        if (l.type === 'symptom' && !(l.value.name || '').toLowerCase().includes(q)) return false
      }
      return true
    })
    .slice(0, 10).map(l => {
      const d = new Date(l.at)
      const time = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      if (l.type === 'sleep') return { id: l.id, icon: '😴', text: `睡眠 ${l.value.hours}h`, time }
      if (l.type === 'exercise') return { id: l.id, icon: '🏃', text: `${l.value.type || '运动'} ${l.value.minutes}分钟`, time }
      if (l.type === 'symptom') return { id: l.id, icon: '🩺', text: `症状 ${l.value.name} · ${SYMPTOM_SEVERITY_META[(l.value.severity ?? 0) as 0 | 1 | 2 | 3]?.label ?? ''}`, time }
      return { id: l.id, icon: '🍽', text: l.value.note, time }
    })
)
</script>

<style scoped>
/* ===== 深夜食堂 · 暖琥珀主题 ===== */
:root {
  --amber-accent: var(--accent);
  --amber-text: var(--text-high);
  --amber-text-secondary: var(--text-secondary);
  --amber-text-muted: var(--text-secondary);
  --amber-border: rgba(var(--accent-rgb), 0.12);
  --amber-card-bg: var(--bg-card);
  --amber-card-hover: var(--bg-card-hover);
  --amber-bg-start: var(--bg-primary);
  --amber-bg-mid1: var(--bg-deep);
  --amber-bg-mid2: var(--bg-surface-alt);
  --amber-bg-end: var(--bg-deepest);
}

.greenhouse {
  max-width: 500px;
  margin: 0 auto;
  min-height: 100%;
  overflow-y: auto;
  background: transparent;
  color: var(--amber-text);
}

/* 桌面宽屏试点：窄屏保持 500px 原值，仅宽屏放宽 */
@media (min-width: 1024px) {
  .greenhouse { max-width: var(--hf-content-width-wide, 860px); }
}

.greenhouse :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}


.section-title {
  font-size: var(--hf-f-base);
  color: var(--amber-text-secondary);
  margin-bottom: var(--hf-s-sm);
}

/* ===== 统计概览 ===== */
.overview-section { margin-bottom: var(--hf-s-xl); }
.overview-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm); }
.overview-card {
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-lg);
  background: var(--amber-card-bg);
  border: 1px solid var(--amber-border);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  text-align: center;
  transition: background var(--hf-motion-xl), border-color var(--hf-motion-xl);
}
.overview-card:hover {
  background: var(--amber-card-hover);
  border-color: rgba(var(--accent-rgb), 0.2);
}
.ov-label { font-size: var(--hf-f-micro); color: var(--amber-text-muted); }
.ov-value { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-medium); color: var(--amber-text); }
.ov-value small { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-regular); opacity: 0.6; }
.ov-note { font-size: var(--hf-f-micro); color: var(--amber-text-muted); }
.ov-note-good { color: var(--amber-text); } /* 浅底 var(--success) 浅绿 1.73 → 主题感知深墨 ~13:1（绿语义让位于可读，全局 --success 浅底翻转另议） */
.ov-note-mid { color: var(--amber-text-muted); } /* 浅底 --warning 偏亮 → 主题感知深墨 ~6:1 */
.ov-note-warn { color: var(--note-danger, #d06868); } /* 深底红(原值)，浅底深红~5:1 */
[data-bg="light"] .ov-note-warn { --note-danger: #a83232; }

/* ===== 快速记录 (bh- 前缀) ===== */
.quick-log {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--amber-card-bg);
  border: 1px solid var(--amber-border);
}
.log-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  color: var(--amber-text-secondary);
}
.log-row span { min-width: 60px;
}
.bh-input {
  width: 70px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--amber-border);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--text-primary-rgb), 0.03);
  color: var(--amber-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-lg);
}
.bh-input:focus {
  border-color: rgba(var(--accent-rgb), 0.35);
}
.bh-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-lg), border-color var(--hf-motion-lg);
}
.bh-btn:hover {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.85);
}
.bh-btn-ghost {
  border-color: var(--amber-border);
  background: transparent;
  color: var(--amber-text-muted);
}
.bh-btn-ghost:hover {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--amber-text-secondary);
}

/* ===== 补水快速记录（INCR-590，按钮较多，允许换行） ===== */
.water-row { flex-wrap: wrap; }

/* ===== 睡眠分期录入（INCR-586，可留空） ===== */
.sleep-stage-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px dashed rgba(var(--accent-rgb), 0.14);
}
.ssf-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm) var(--hf-s-md);
}
.ssf-field {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--amber-text-secondary);
}
.ssf-time { width: 88px; }
.ssf-hint {
  margin: 0;
  font-size: var(--hf-f-micro);
  line-height: 1.6;
  color: var(--amber-text-muted);
}

/* ===== 植物卡片 ===== */
.plant-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-lg); }
.plant-card {
  text-align: center;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--amber-card-bg);
  border: 1px solid var(--amber-border);
  transition: all var(--hf-motion-xl);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  cursor: pointer;
}
.plant-card:hover {
  background: var(--amber-card-hover);
  border-color: rgba(var(--accent-rgb), 0.25);
  box-shadow: 0 2px 16px rgba(var(--accent-rgb), 0.06);
}
.plant-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  background: var(--amber-card-hover);
}
.plant-visual { font-size: var(--hf-f-4xl); }
.plant-name { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: var(--amber-text); }
.plant-stat { font-size: var(--hf-f-xs); color: var(--amber-text-muted); }
.plant-effect { font-size: var(--hf-f-micro); margin-top: var(--hf-s-xxs); }

/* ===== 植物关联 ===== */
.plant-connections {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  font-size: var(--hf-f-xs);
  color: var(--amber-text-secondary);
  margin-bottom: var(--hf-s-lg);
}

/* ===== 图表通用 ===== */
.chart-section {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--amber-card-bg);
  border: 1px solid var(--amber-border);
}
.bar-chart { display: flex; gap: var(--hf-s-xs); height: 160px; position: relative; }
.bar-chart-yaxis {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: 28px;
  flex-shrink: 0;
  font-size: var(--hf-f-micro);
  color: var(--amber-text-muted);
  text-align: right;
  padding-right: var(--hf-s-xs);
  padding-bottom: var(--hf-s-xl);
}
.bar-chart-body { flex: 1; position: relative; display: flex; align-items: flex-end; }
.bar-chart-gridlines { position: absolute; inset: 0; bottom: var(--hf-s-xl); }
.grid-line { position: absolute; left: 0; right: 0; height: 0; border-top: 1px dashed rgba(var(--accent-rgb), 0.05); }
.bar-group { display: flex; align-items: flex-end; gap: var(--hf-s-xs); height: 100%; width: 100%; padding-bottom: var(--hf-s-xl); position: relative; z-index: calc(var(--hf-z-raised) + 1); }
.bar-column { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; }
.bar-wrapper { flex: 1; width: 100%; display: flex; align-items: flex-end; justify-content: center; }
.bar-fill {
  width: 60%;
  max-width: 28px;
  min-height: 2px;
  border-radius: var(--hf-r-xs) var(--hf-r-xs) 0 0;
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.7), rgba(var(--accent-rgb), 0.3));
  transition: height var(--hf-motion-2xl);
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: center;
}
.bar-fill.bar-low {
  background: linear-gradient(180deg, rgba(192,80,80,0.7), rgba(192,80,80,0.3));
}
.bar-fill-exercise {
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.7), rgba(var(--accent-rgb), 0.3));
}
.bar-fill-exercise.bar-achieved {
  background: linear-gradient(180deg, rgba(var(--success-rgb), 0.9), rgba(var(--success-rgb), 0.5));
}
.bar-value { position: absolute; top: -16px; font-size: var(--hf-f-micro); color: var(--amber-text-muted); white-space: nowrap; }
.bar-label { font-size: var(--hf-f-micro); color: var(--amber-text-muted); margin-top: var(--hf-s-xs); }
.bar-threshold-line { position: absolute; left: 0; right: 0; height: 0; border-top: 1px dashed rgba(240,192,64,0.4); z-index: var(--hf-z-raised); }
.bar-threshold-label { position: absolute; right: 0; top: -14px; font-size: var(--hf-f-micro); color: var(--amber-text-muted); white-space: nowrap; } /* 浅底 硬编码琥珀 0.4 → 1.54 → 主题感知深墨 ~6:1 */

/* ===== 饮食记录 ===== */
.meal-section {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--amber-card-bg);
  border: 1px solid var(--amber-border);
}
.meal-tags { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.meal-tag { padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-badge); font-size: var(--hf-f-xs); }
.meal-tag-healthy { background: rgba(var(--success-rgb), 0.12); color: var(--success); border: 1px solid rgba(var(--success-rgb), 0.2); }
.meal-tag-normal { background: rgba(var(--text-primary-rgb), 0.04); color: var(--amber-text-secondary); border: 1px solid var(--amber-border); }
.meal-tag-indulgent { background: rgba(240,192,64,0.12); color: var(--warning); border: 1px solid rgba(240,192,64,0.2); }
.meal-summary-text { font-size: var(--hf-f-xs); line-height: 1.7; color: var(--amber-text-secondary); }
.meal-type-badge { display: inline; }
.meal-type-healthy { color: var(--success); }
.meal-type-normal { color: var(--amber-text-secondary); }
.meal-type-indulgent { color: var(--warning); }
.meal-insight { font-size: var(--hf-f-xs); color: var(--amber-text-muted); margin-top: var(--hf-s-xs); padding-top: var(--hf-s-xs); border-top: 1px solid rgba(var(--accent-rgb), 0.06); }

/* ===== 周期历史 ===== */
.cycle-section {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--amber-card-bg);
  border: 1px solid var(--amber-border);
}
.cycle-history-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.cycle-history-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) 0;
  border-bottom: 1px solid var(--amber-border);
  font-size: var(--hf-f-xs);
}
.cycle-history-item:last-child { border-bottom: none; }
.cycle-h-date { color: var(--amber-text-secondary); min-width: 80px;
}
.cycle-h-duration { color: var(--amber-text-muted); }
.cycle-h-interval { margin-left: auto; font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); }
.cycle-insight { margin-top: var(--hf-s-sm); padding-top: var(--hf-s-sm); border-top: 1px solid rgba(var(--accent-rgb), 0.06); font-size: var(--hf-f-xs); color: rgba(var(--success-rgb), 0.6); }

/* ===== 周期预测（INCR-593） ===== */
.cycle-predict-section {
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--amber-card-bg);
  border: 1px solid var(--amber-border);
}
.cycle-disclaimer {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--amber-text-muted);
  opacity: 0.7;
}
.cycle-phase-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
  flex-wrap: wrap;
}
.cycle-phase-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid currentColor;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--phase-color, currentColor);
}
.cycle-phase-tag.phase-menstrual { --phase-color: #e06c8a; } /* 深底(原值)，浅底深粉~5:1 */
.cycle-phase-tag.phase-follicular { --phase-color: #6b9fc4; } /* 深底(原值)，浅底深蓝~6:1 */
.cycle-phase-tag.phase-ovulation { --phase-color: #c8a24a; } /* 深底(原值)，浅底深琥珀~5:1 */
.cycle-phase-tag.phase-luteal { --phase-color: #8a7bd6; } /* 深底(原值)，浅底深紫~5:1 */
.cycle-phase-tag.phase-unknown { --phase-color: #8a8f98; } /* 深底(原值)，浅底深灰~5:1 */
[data-bg="light"] .cycle-phase-tag.phase-menstrual { --phase-color: #a23a59; }
[data-bg="light"] .cycle-phase-tag.phase-follicular { --phase-color: #1e4078; }
[data-bg="light"] .cycle-phase-tag.phase-ovulation { --phase-color: #6b5415; }
[data-bg="light"] .cycle-phase-tag.phase-luteal { --phase-color: #4a3d8a; }
[data-bg="light"] .cycle-phase-tag.phase-unknown { --phase-color: #5a5f68; }
.cycle-phase-day { font-size: var(--hf-f-xs); color: var(--amber-text-muted); }
.cycle-predict-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hf-s-sm);
}
.cycle-predict-item {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.cp-label { font-size: var(--hf-f-xs); color: var(--amber-text-muted); }
.cp-value { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--amber-text-secondary); }
.cp-sub { font-size: var(--hf-f-xs); color: var(--amber-text-muted); opacity: 0.8; }

/* ===== 近期记录 ===== */
.recent-logs { margin-bottom: var(--hf-s-lg); }
.recent-logs h3 { font-size: var(--hf-f-base); margin-bottom: var(--hf-s-sm); color: var(--amber-text-secondary); }
.log-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.06);
  font-size: var(--hf-f-sm);
  color: var(--amber-text-secondary);
}
.log-item span:first-child { font-size: var(--hf-f-md); }
.log-time { margin-left: auto; font-size: var(--hf-f-xs); opacity: 0.75; } /* 浅底 op0.4→0.75：2.45→~6.8:1 */

/* ---- 响应式 ---- */
@media (max-width: 639px) {
  .greenhouse {
    padding: var(--hf-s-2xl) var(--hf-s-lg) 80px;
  }

  .gh-title {
    font-size: var(--hf-f-xl);
    letter-spacing: 3px;
  }

  .gh-kicker {
    font-size: var(--hf-f-micro);
    letter-spacing: 2px;
  }

  .header-ornament {
    gap: var(--hf-s-sm);
    margin-bottom: var(--hf-s-sm);
  }

  .orn-line {
    width: 36px;
  }

  .section-title {
    font-size: var(--hf-f-sm);
  }

  .overview-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: var(--hf-s-xs);
  }

  .overview-card {
    padding: var(--hf-s-sm) var(--hf-s-sm);
    border-radius: var(--hf-r-md);
  }

  .ov-value {
    font-size: var(--hf-f-lg);
  }

  .ov-label {
    font-size: var(--hf-f-micro);
  }

  .ov-note {
    display: none;
  }

  .quick-log {
    padding: var(--hf-s-md);
  }

  .log-row {
    flex-wrap: wrap;
    gap: var(--hf-s-xs);
  }

  .log-row span {
    min-width: 50px;
    font-size: var(--hf-f-xs);
  }

  .bh-input {
    width: 56px;
    padding: var(--hf-s-xs) var(--hf-s-xs);
    font-size: var(--hf-f-xs);
  }

  .bh-btn {
    padding: var(--hf-s-xs) var(--hf-s-sm);
    font-size: var(--hf-f-xs);
  }

  .plant-grid {
    grid-template-columns: 1fr;
    gap: var(--hf-s-sm);
  }

  .plant-card {
    padding: var(--hf-s-md);
    flex-direction: row;
    align-items: center;
    gap: var(--hf-s-sm);
    text-align: left;
    min-height: 48px;
}

  .plant-visual {
    font-size: var(--hf-f-2xl);
    flex-shrink: 0;
  }

  .plant-name {
    font-size: var(--hf-f-xs);
  }

  .plant-stat {
    font-size: var(--hf-f-micro);
    margin-left: auto;
  }

  .plant-effect {
    display: none;
  }

  .chart-section {
    padding: var(--hf-s-md);
  }

  .bar-chart {
    height: 120px;
  }

  .bar-chart-yaxis {
    width: 20px;
    font-size: var(--hf-f-micro);
  }

  .bar-label {
    font-size: var(--hf-f-micro);
  }

  .bar-value {
    font-size: var(--hf-f-micro);
    top: -12px;
  }

  .meal-section {
    padding: var(--hf-s-md);
  }

  .meal-tags {
    gap: var(--hf-s-xs);
    flex-wrap: wrap;
  }

  .meal-tag {
    font-size: var(--hf-f-micro);
  }

  .meal-summary-text {
    font-size: var(--hf-f-xs);
  }

  .meal-insight {
    font-size: var(--hf-f-micro);
  }

  .cycle-section {
    padding: var(--hf-s-md);
  }

  .cycle-history-item {
    gap: var(--hf-s-xs);
    font-size: var(--hf-f-xs);
  }

  .cycle-h-date {
    min-width: 64px;
}

  .cycle-h-interval {
    display: none;
  }

  .cycle-predict-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 480px) {
  .greenhouse {
    padding: var(--hf-s-2xl) var(--hf-s-md) 80px;
  }

  .gh-title {
    font-size: var(--hf-f-xl);
  }

  .header-ornament {
    gap: var(--hf-s-xs);
  }

  .orn-line {
    width: 24px;
  }

  .orn-diamond {
    font-size: var(--hf-f-micro);
  }

  .overview-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: var(--hf-s-xs);
  }

  .overview-card {
    padding: var(--hf-s-sm) var(--hf-s-xs);
    min-height: 56px;
}

  .ov-value {
    font-size: var(--hf-f-md);
  }

  .ov-label {
    font-size: var(--hf-f-micro);
  }

  .log-row {
    gap: var(--hf-s-xs);
  }

  .log-row span {
    min-width: 40px;
    font-size: var(--hf-f-xs);
  }

  .bh-input {
    width: 48px;
    padding: var(--hf-s-xxs) var(--hf-s-xs);
    font-size: var(--hf-f-micro);
  }

  .plant-card {
    padding: var(--hf-s-sm);
    min-height: 40px;
}

  .plant-visual {
    font-size: var(--hf-f-xl);
  }

  .plant-name {
    font-size: var(--hf-f-xs);
  }

  .plant-stat {
    font-size: var(--hf-f-micro);
  }

  .chart-section {
    padding: var(--hf-s-sm);
  }

  .bar-chart {
    height: 100px;
  }

  .bar-label {
    font-size: var(--hf-f-micro);
  }
}

/* ===== F7 呼吸跟随引导 ===== */
.breath-guide {
  margin-bottom: var(--hf-s-xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--amber-card-bg);
  border: 1px solid var(--amber-border);
  text-align: center;
}
.bg-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-md);
}
.bg-title {
  font-size: var(--hf-f-sm);
  color: var(--amber-text-secondary);
}
.bg-hide {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: transparent;
  color: var(--w2-bg-hide-fg, rgba(var(--accent-text-rgb), 0.85));
  font-family: inherit;
  cursor: pointer;
  transition: color var(--hf-motion-md), border-color var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.bg-hide:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
}
.bg-stage {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 160px;
}
.bg-circle {
  width: 92px;
  height: 92px;
  border-radius: 50%;
  background: radial-gradient(circle at 32% 30%, rgba(var(--accent-rgb), 0.38), rgba(var(--accent-rgb), 0.12));
  border: 1px solid rgba(var(--accent-rgb), 0.32);
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  animation: breathe 8s var(--hf-ease-in-out) infinite;
}
.bg-phase {
  position: absolute;
  font-size: var(--hf-f-sm);
  color: var(--accent-text);
  letter-spacing: 2px;
  opacity: 0;
}
.bg-phase-in { animation: phase-in 8s var(--hf-ease-in-out) infinite; }
.bg-phase-out { animation: phase-out 8s var(--hf-ease-in-out) infinite; }
.bg-hint {
  font-size: var(--hf-f-xs);
  color: var(--amber-text-muted);
  margin: var(--hf-s-sm) 0 0;
  line-height: 1.6;
}
@keyframes breathe {
  0%   { transform: scale(0.62); }
  50%  { transform: scale(1); }
  100% { transform: scale(0.62); }
}
@keyframes phase-in {
  0%   { opacity: 1; }
  45%  { opacity: 1; }
  50%  { opacity: 0; }
  95%  { opacity: 0; }
  100% { opacity: 1; }
}
@keyframes phase-out {
  0%   { opacity: 0; }
  50%  { opacity: 0; }
  55%  { opacity: 1; }
  95%  { opacity: 1; }
  100% { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .bg-circle, .bg-phase-in, .bg-phase-out { animation: none; }
  .bg-phase-in { opacity: 1; }
  .bg-phase-out { opacity: 0; }
  .bg-circle { transform: scale(0.85); }
}

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .greenhouse { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .overview-grid { gap: var(--hf-s-sm); }
  .overview-card { padding: var(--hf-s-md) var(--hf-s-sm); }
  .plant-grid { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .greenhouse { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .overview-grid { flex-direction: column; }
  .section-title { font-size: var(--hf-f-xs); }
}

.gh-search-bar {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}
.gh-search-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--amber-border);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--text-primary-rgb), 0.03);
  color: var(--amber-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.gh-search-input:focus {
  border-color: rgba(var(--accent-rgb), 0.35);
}
.gh-filter-select {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--amber-border);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--text-primary-rgb), 0.03);
  color: var(--amber-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  cursor: pointer;
}
.gh-filter-select:focus {
  border-color: rgba(var(--accent-rgb), 0.35);
}
.chart-legend {
  display: flex;
  gap: var(--hf-s-lg);
  margin-bottom: var(--hf-s-sm);
}
.legend-item {
  font-size: var(--hf-f-xs);
  color: var(--amber-text-muted);
}

/* ===== 健康仪表盘（模块集成） ===== */
.gh-dashboard-section { margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised); }
.gh-dashboard-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm); }
.gh-dashboard-card { padding: var(--hf-s-md) var(--hf-s-sm); border-radius: var(--hf-r-md); background: var(--card-bg); border: 1px solid rgba(var(--accent-rgb), 0.08); text-align: center; }
.gh-dashboard-num { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-medium); color: var(--accent); display: block; }
.gh-dashboard-num small { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-regular); opacity: 0.75; margin-left: var(--hf-s-xxs); } /* 浅底 op0.6→0.75：~4.2→~6.8:1（仪表盘分段未渲染故分析裁定） */
.gh-dashboard-num.score-good { color: var(--gh-score-good, #34d399); } /* 深底绿(原值)，浅底深绿~5:1 */
.gh-dashboard-num.score-info { color: var(--gh-score-info, #6b9fc4); } /* 深底蓝(原值)，浅底深蓝~6:1 */
.gh-dashboard-num.score-ok   { color: var(--gh-score-ok,   #f59e0b); } /* 深底琥珀(原值)，浅底深琥珀~5:1 */
.gh-dashboard-num.score-poor { color: var(--gh-score-poor, #ef4444); } /* 深底红(原值)，浅底深红~5:1 */
[data-bg="light"] .gh-dashboard-num.score-good { --gh-score-good: #137a3a; }
[data-bg="light"] .gh-dashboard-num.score-info { --gh-score-info: #1e4078; }
[data-bg="light"] .gh-dashboard-num.score-ok   { --gh-score-ok:   #8a5209; }
[data-bg="light"] .gh-dashboard-num.score-poor { --gh-score-poor: #b91c1c; }
.gh-dashboard-label { font-size: var(--hf-f-micro); color: var(--amber-text-muted); margin-top: var(--hf-s-xxs); display: block; } /* 浅底 rgba(accent,0.5) → ~2.5:1 → 主题感知深墨 ~6:1（仪表盘分段未渲染故分析裁定） */

@media (max-width: 639px) {
  .gh-dashboard-grid { grid-template-columns: repeat(2, 1fr); }
}

/* ===== P2 感知层：环境感知卡片 ===== */
.perception-context {
  margin-bottom: var(--hf-s-xl);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
}

.perception-context:hover {
  background: rgba(var(--accent-rgb), 0.06);
  border-color: rgba(var(--accent-rgb), 0.14);
}

/* ---- 身体↔情绪 互指（蓝图13:1106，非侵入） ---- */
.body-emotion-link {
  display: flex;
  gap: var(--hf-s-md);
  align-items: flex-start;
  margin-bottom: var(--hf-s-xl);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: linear-gradient(180deg, rgba(var(--success-rgb), 0.06), rgba(var(--success-rgb), 0.02));
  border: 1px solid rgba(var(--success-rgb), 0.16);
}
.bel-icon { font-size: var(--hf-icon-md); line-height: 1.4; }
.bel-body { flex: 1; }
.bel-line {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: rgba(var(--text-primary-rgb), 0.7);
  margin: 0 0 var(--hf-s-sm);
}
.bel-btn {
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--success-rgb), 0.3);
  background: rgba(var(--success-rgb), 0.12);
  color: var(--amber-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.bel-btn:hover { background: rgba(var(--success-rgb), 0.2); }
.bh-link-fade-enter-active, .bh-link-fade-leave-active { transition: opacity var(--hf-motion-3xl) var(--hf-ease-base); }
.bh-link-fade-enter-from, .bh-link-fade-leave-to { opacity: 0; }

.pc-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.pc-icon {
  font-size: var(--hf-icon-micro);
  opacity: 0.6;
}

.pc-label {
  font-size: var(--hf-f-xs);
  color: var(--amber-text-muted);
  letter-spacing: 1px;
  text-transform: uppercase;
}

.pc-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.pc-hint {
  font-size: var(--hf-f-xs);
  color: var(--amber-text-secondary);
  line-height: 1.6;
  margin: 0;
}

.pc-time-hint {
  font-size: var(--hf-f-xs);
  color: var(--amber-text-muted);
  font-style: italic;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .bg-hide { --w2-bg-hide-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .ov-value small { opacity: 0.8; } /* 0.6 稀释 4.35→6.01（分/h 单位） */
/* 注：.bg-phase 是 phase-in/out 呼吸动画中间态（opacity 0→1→0），非静态对比度缺陷，探针假阳性豁免 */
</style>