<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance greenhouse">
    <!-- E 批：藏象阁 / 动律之间 / 蜕变回廊并入身体温室，顶部 hub-nav 切内嵌视图 -->
    <div class="bh-hub-nav" data-enter>
      <button v-for="v in embeddedViews" :key="v.id" type="button" class="bh-hub-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
        <span class="bh-hub-icon">{{v.icon}}</span><span>{{v.label}}</span>
      </button>
    </div>

    <div v-if="activeEmbedded" class="bh-embedded-panel" data-test="embedded-panel">
      <div class="bh-embedded-bar">
        <button type="button" class="bh-embedded-back" data-test="embedded-back" @click="setEmbedded('')">← 返回身体温室</button>
        <span class="bh-embedded-title">{{ currentEmbedded?.label }}</span>
      </div>
      <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
    </div>

    <!-- 统一房间壳层；E 批内嵌视图态隐藏主房头 -->
    <RoomLayout v-else
      title="身体温室"
      kicker="身体也是需要被照顾的温室"
      size="hero"
      data-enter
    >
      <!-- 藏象阁（隐藏房间父房内链） -->
      <template #actions>
        <button type="button" class="hf-btn hf-btn--primary bh-btn-primary" @click="enterFourDiagnosis">藏象阁·四诊</button>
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

    <!-- 今日决策（#115）：只读时间轴 → 一个结论 + 可追溯驱动 + 两个动作 -->
    <TodayDecisionPanel @act="onDecisionAction" />

    <!-- 数据边界（#117）：默认全关的字段授权 + 导入/导出审计 -->
    <BodyDataPrivacyPanel />

    <!-- 数据入口（#118）：CSV 导入 + 列映射 + 批次留痕 -->
    <HealthImportPanel />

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
      <div class="log-row"><span>😴 睡眠</span><input v-model.number="sleepForm.hours" type="number" min="0" max="24" step="0.5" placeholder="小时" aria-label="昨晚睡眠小时数" class="bh-input"/><button class="hf-btn" @click="logSleep">记录</button><button class="hf-btn hf-btn--ghost" @click="sleepStageOpen = !sleepStageOpen">{{ sleepStageOpen ? '收起分期' : '分期' }}</button></div>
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
      <div class="log-row"><span>🏃 运动</span><input v-model.number="exerciseForm.minutes" type="number" min="0" step="5" placeholder="分钟" aria-label="运动分钟数" class="bh-input"/><input v-model="exerciseForm.type" placeholder="类型…" aria-label="运动类型" class="bh-input"/><button class="hf-btn" @click="logExercise">记录</button></div>
      <div class="log-row"><span>🍽 饮食</span><input v-model="mealForm.note" placeholder="吃了什么…" aria-label="饮食内容" class="bh-input" style="flex:2"/><button class="hf-btn" @click="logMeal">记录</button></div>
      <div class="log-row water-row">
        <span>💧 饮水</span>
        <input v-model.number="waterForm.ml" type="number" min="0" step="50" placeholder="ml" aria-label="饮水毫升数" class="bh-input"/>
        <button class="hf-btn" @click="logWater">记录</button>
        <button v-for="q in WATER_QUICK" :key="q" class="hf-btn" @click="quickWater(q)">+{{ q }}</button>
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
        <input v-model="cycleForm.start" type="date" aria-label="经期开始日期" class="bh-input" style="flex:1" />
        <span>持续</span>
        <input v-model.number="cycleForm.duration" type="number" min="1" max="10" aria-label="经期持续天数" class="bh-input" style="width:50px" />
        <span>天</span>
        <button class="hf-btn" @click="logCycle">记录</button>
      </div>
    </div>

    <!-- 搜索与筛选 -->
    <div data-enter class="gh-search-bar">
      <input v-model="searchQuery" class="gh-search-input" placeholder="搜索记录..." aria-label="搜索身体记录" />
      <select v-model="filterType" class="gh-filter-select" aria-label="按记录类型筛选">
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

    <!-- 长期趋势三曲线（默认关 · 统一时间窗口 · 本地私有） -->
    <WellnessTrendsPanel />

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
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { storage } from '../engine/storage'
import { useHealth } from '../resonance/bridges/health'
import { useEmotion } from '../resonance/bridges/emotion'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useHealthDashboard, useBodyGreenhouse } from '../modules/body'
import { getAllSessions } from '../modules/timer'
import { EMOTION_VALENCE } from '../modules/emotion'
import { useNotificationEngine } from '../modules/touchpoints/notification-engine'
import { useBgGuide } from '../modules/body/use-bg-guide'
import { useBgDashboard } from '../modules/body/use-bg-dashboard'
import { useBgRecovery } from '../modules/body/use-bg-recovery'
import { useBgFactors } from '../modules/body/use-bg-factors'
import { useBgPerception } from '../modules/body/use-bg-perception'
import { useBgEntryForms } from '../modules/body/use-bg-entry-forms'
import { useBgSleepVisual } from '../modules/body/use-bg-sleep-visual'
import { useBgExerciseVisual } from '../modules/body/use-bg-exercise-visual'
import { useBgMealVisual } from '../modules/body/use-bg-meal-visual'
import { useBgCycleVisual } from '../modules/body/use-bg-cycle-visual'
import { useBgEffects } from '../modules/body/use-bg-effects'
import { useBgRecentLogs } from '../modules/body/use-bg-recent-logs'
import BodyRingsPanel from '../components/BodyRingsPanel.vue'
import NutritionPanel from '../components/NutritionPanel.vue'
import MealNutritionPanel from '../components/MealNutritionPanel.vue'
import ExerciseTrackerPanel from '../components/ExerciseTrackerPanel.vue'
import WellnessTrendsPanel from '../components/WellnessTrendsPanel.vue'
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
import TodayDecisionPanel from '../components/TodayDecisionPanel.vue'
import BodyDataPrivacyPanel from '../components/BodyDataPrivacyPanel.vue'
import HealthImportPanel from '../components/HealthImportPanel.vue'
import { logAction } from '../modules/body/action-log'
import type { DecisionAction, TodayVerdict } from '../modules/body/today-decision'
import { usePerceptionStore } from '../stores/perception'
import { setFourDiagnosisFocus } from '../composables/useFourDiagnosis'
import { useRouter, useRoute } from 'vue-router'
import { getRoom } from '../engine/room-graph'
import { getKV, setKV } from '../engine/storage/kv'

const { entranceRef, entranceClass } = useViewEntrance()

/** 今日决策卡动作 → 本地打卡（同日同动作幂等，不弹窗不打扰） */
function onDecisionAction(action: DecisionAction, verdict: TodayVerdict | null) {
  logAction(action, verdict)
}

const { breathGuideVisible } = useBgGuide(storage)

const healthDashboard = useHealthDashboard()
const {
  dashboardSummary,
  showBodyEmotionLink,
  goEmotionGarden: _goEmotionGarden,
} = useBgDashboard(healthDashboard)
/**
 * 既有「去情绪花房」互指卡片：原把裸函数 navigateToRoom 交给 _goEmotionGarden，
 * 与四诊入口同构——事件触发时 useRouter inject 无组件实例 ⇒ undefined.push。
 * 改为传入「用 setup 期捕获的 router」的等价导航闭包；目的地仍由 _goEmotionGarden
 * 决定（'garden'），不改既有 dashboard 逻辑。既有同类 bug 顺手修。
 */
function goEmotionGarden() {
  _goEmotionGarden((roomId) => {
    void router.push(getRoom(roomId)?.path ?? `/${roomId}`)
  })
}

/**
 * 藏象阁·四诊直达入口（E 批合并后语义）：先设一次性跳转意图
 * （BodyWisdom onMounted 消费后定位四诊 tab），再切到身体温室内嵌的藏象视图。
 * 零网络请求、不改导航栈；四诊意图仍由子视图 onMounted 消费。
 * router 仍保留供下方「去情绪花房」跨房导航使用。
 */
const router = useRouter()

function enterFourDiagnosis(): void {
  setFourDiagnosisFocus()
  setEmbedded('body-wisdom')
}

// ---- E 批内嵌视图状态（与 C/D 批同构）----
const route = useRoute()
const EMBEDDED_KEY = 'hf:body:active-view'
const embeddedViews = [
  { id: 'body-wisdom', label: '藏象阁', icon: '☯', comp: defineAsyncComponent(() => import('./BodyWisdom.vue')) },
  { id: 'movement', label: '动律之间', icon: '🏃', comp: defineAsyncComponent(() => import('./MovementRoom.vue')) },
  { id: 'transform-gallery', label: '蜕变回廊', icon: '🦋', comp: defineAsyncComponent(() => import('./TransformGallery.vue')) },
] as const
const isValidEmbedded = (v: unknown): v is string => typeof v === 'string' && embeddedViews.some((x) => x.id === v)
// 真实路由下 query 恒在；部分测试 mock 只给 path 不给 query，故兜底空对象避免读 undefined.view。
const routeQuery = computed(() => route.query ?? ({} as Record<string, any>))
const initEmbedded = routeQuery.value.view ?? getKV<string>(EMBEDDED_KEY, '')
const activeEmbedded = ref<string>(isValidEmbedded(initEmbedded) ? initEmbedded : '')
const currentEmbedded = computed(() => embeddedViews.find((x) => x.id === activeEmbedded.value))
function setEmbedded(id: string) {
  activeEmbedded.value = id
  setKV(EMBEDDED_KEY, id)
  const query = { ...routeQuery.value }
  if (id) query.view = id; else delete query.view
  void router.replace({ path: route.path, query })
}
watch(() => routeQuery.value.view, (v) => {
  const next = isValidEmbedded(v) ? v : ''
  if (next !== activeEmbedded.value) activeEmbedded.value = next
})

const health = useHealth()
const { bodyLogs: logs, thisWeekSleepAvg: sleepAvgNum, sleepGoalMinutes, waterGoalMl } = health
const cycleRecord = computed(() => health.cycleData.value)
const { medItems, medDoses, medSideEffects } = {
  medItems: computed(() => health.medicationItems?.value ?? []),
  medDoses: computed(() => health.medicationDoses?.value ?? []),
  medSideEffects: computed(() => health.sideEffectLogs?.value ?? []),
}
const {
  sleepSamples, restingRecords, onLogRestingHr, onRemoveRestingHr,
  fastingList, onStartFasting, onEndFasting, onUpdateFastingReflection, onRemoveFastingSession,
} = useBgRecovery(health, {
  bodyLogs: logs,
  restingHrRecords: health.restingHrRecords,
  fastingSessions: health.fastingSessions,
})

const greenhouse = useBodyGreenhouse()
const bodyMetrics = greenhouse.metrics
const emotionBridge = useEmotion()
const { factorEntries, bodyRatings } = useBgFactors(
  logs, bodyMetrics, emotionBridge, () => getAllSessions(), EMOTION_VALENCE,
)

const perceptionStore = usePerceptionStore()
const perceptionEnv = computed(() => perceptionStore.environment)
const { healthTrendHint, timeOfDayHint, hasPerceptionContext } = useBgPerception(perceptionEnv)

const notificationEngine = useNotificationEngine()
const f = useBgEntryForms(health, greenhouse, notificationEngine)
const {
  sleepForm, sleepStageOpen, sleepStageForm, stageMinutes,
  exerciseForm, mealForm, waterForm, WATER_QUICK, cycleShowForm, cycleForm,
  logSleep, onSetSleepGoal, logExercise, logMeal, logWater, quickWater, onSetWaterGoal,
  onAddSymptoms, onAddMedicationItem, onRemoveMedicationItem, onToggleMedicationItem,
  onLogDose, onAddSideEffect, onSyncMedicationReminders, logCycle,
} = f
const showDetail = ref('')

const totalRecords = computed(() => logs.value.length)
const thisWeekExercise = health.thisWeekExerciseMinutes

const { sleepAvg, sleepChartData, sleepPlantIcon, sleepPlantStyle } = useBgSleepVisual(logs, sleepAvgNum)
const { exerciseWeek, exerciseChartData, exercisePlantIcon, exercisePlantStyle } = useBgExerciseVisual(logs)
const {
  mealLogs, mealCount, mealHealthyCount, mealNormalCount, mealIndulgentCount,
  recentMeals, mealInsightText, mealPlantIcon, mealPlantStyle,
} = useBgMealVisual(logs)
const {
  cyclePrediction, cycleFertile, cyclePhaseInfo, cycleDeviationText, cycleDisclaimer,
  scoreClass, cyclePlantIcon, cyclePhase, cyclePlantStyle,
  sortedCycleHistory, cycleIntervals, cycleEffect,
} = useBgCycleVisual(cycleRecord)
const { sleepEffect, exerciseEffect, mealEffect, connectionText } = useBgEffects(
  sleepAvgNum, exerciseWeek, mealHealthyCount, mealCount,
)

const searchQuery = ref('')
const filterType = ref('')
const { recentLogs } = useBgRecentLogs(logs, searchQuery, filterType)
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
/* 藏象阁·四诊：父房显式入口，强化可见性（不改变导航行为/隐藏房状态） */
.bh-btn-primary {
  border-color: rgba(var(--accent-rgb), 0.75);
  background: rgba(var(--accent-rgb), 0.22);
  font-weight: 600;
}
.bh-btn-primary:hover {
  background: rgba(var(--accent-rgb), 0.32);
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
.bar-threshold-line { position: absolute; left: 0; right: 0; height: 0; border-top: 1px dashed rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4); z-index: var(--hf-z-raised); }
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
.meal-tag-indulgent { background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12); color: var(--warning); border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2); }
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
    min-height: var(--hf-card-min-h, 56px);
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

/* E 批：身体温室内嵌视图 hub-nav（与经略阁/时间长廊同款令牌风格） */
.bh-hub-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 14px;
}
.bh-hub-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--line, rgba(122, 184, 122, 0.35));
  border-radius: 999px;
  background: var(--bg-surface, rgba(255, 255, 255, 0.04));
  color: var(--text-main, var(--text, inherit));
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
  transition: background var(--hf-motion-fast, 160ms) var(--hf-ease-base), border-color var(--hf-motion-fast, 160ms) var(--hf-ease-base);
}
.bh-hub-btn:hover,
.bh-hub-btn.is-on {
  border-color: var(--accent, #7ab87a);
  background: var(--accent-soft, rgba(122, 184, 122, 0.14));
}
.bh-hub-icon { font-size: 1.05rem; line-height: 1; }
.bh-embedded-panel { margin-top: 4px; }
.bh-embedded-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.bh-embedded-back {
  padding: 5px 10px;
  border: 1px solid var(--line, rgba(122, 184, 122, 0.35));
  border-radius: 8px;
  background: transparent;
  color: var(--text-main, var(--text, inherit));
  font: inherit;
  cursor: pointer;
}
.bh-embedded-title {
  font-weight: 600;
  color: var(--accent-text, var(--accent, inherit));
}
</style>