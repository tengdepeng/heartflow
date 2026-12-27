<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance rw">
    <!-- 氛围背景层：珍宝殿堂 -->
    <div data-enter class="rw-ambient" aria-hidden="true">
      <div class="rw-glow rw-glow--top"></div>
      <div class="rw-glow rw-glow--bottom"></div>
      <div class="rw-scales-svg" aria-hidden="true">
        <svg viewBox="0 0 400 600" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" stroke-width="1" opacity="0.04">
            <line x1="200" y1="160" x2="200" y2="340" />
            <path d="M160,340 L240,340 L230,360 L170,360 Z" />
            <rect x="190" y="360" width="20" height="20" rx="3" />
            <line x1="100" y1="180" x2="300" y2="180" />
            <circle cx="200" cy="175" r="6" />
            <path d="M100,180 Q80,240 80,300 Q80,310 100,310 L140,310 Q160,310 160,300 Q160,240 140,180" fill="none" />
            <line x1="100" y1="310" x2="100" y2="340" />
            <line x1="140" y1="310" x2="140" y2="340" />
            <line x1="100" y1="340" x2="140" y2="340" />
            <path d="M260,180 Q240,240 240,300 Q240,310 260,310 L300,310 Q320,310 320,300 Q320,240 300,180" fill="none" />
            <line x1="260" y1="310" x2="260" y2="340" />
            <line x1="300" y1="310" x2="300" y2="340" />
            <line x1="260" y1="340" x2="300" y2="340" />
          </g>
          <g stroke="currentColor" stroke-width="0.6" opacity="0.025">
            <line x1="120" y1="180" x2="120" y2="210" />
            <line x1="140" y1="180" x2="140" y2="210" />
            <line x1="260" y1="180" x2="260" y2="210" />
            <line x1="280" y1="180" x2="280" y2="210" />
          </g>
          <g opacity="0.03">
            <circle cx="120" cy="280" r="6" fill="currentColor" />
            <circle cx="140" cy="290" r="5" fill="currentColor" />
            <circle cx="260" cy="285" r="7" fill="currentColor" />
            <circle cx="280" cy="275" r="5" fill="currentColor" />
            <circle cx="130" cy="300" r="4" fill="currentColor" />
            <circle cx="270" cy="300" r="4" fill="currentColor" />
          </g>
          <g opacity="0.015">
            <line x1="200" y1="160" x2="200" y2="100" />
            <line x1="200" y1="160" x2="170" y2="120" />
            <line x1="200" y1="160" x2="230" y2="120" />
            <line x1="200" y1="160" x2="150" y2="140" />
            <line x1="200" y1="160" x2="250" y2="140" />
          </g>
        </svg>
      </div>
      <div class="rw-coin rw-c-1"></div>
      <div class="rw-coin rw-c-2"></div>
      <div class="rw-coin rw-c-3"></div>
      <div class="rw-coin rw-c-4"></div>
      <div class="rw-coin rw-c-5"></div>
      <div class="rw-coin rw-c-6"></div>
    </div>

    <!-- I 批：自我奖励并入劳酬，顶部 hub-nav 切内嵌视图 -->
    <div class="rw-hub-nav" data-enter>
      <button v-for="v in embeddedViews" :key="v.id" type="button" class="rw-hub-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
        <span class="rw-hub-icon">{{v.icon}}</span><span>{{v.label}}</span>
      </button>
    </div>

    <div v-if="activeEmbedded" class="rw-embedded-panel" data-test="embedded-panel">
      <div class="rw-embedded-bar">
        <button type="button" class="rw-embedded-back" data-test="embedded-back" @click="setEmbedded('')">← 返回劳酬</button>
        <span class="rw-embedded-title">{{ currentEmbedded?.label }}</span>
      </div>
      <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
    </div>

    <RoomLayout v-else title="劳酬" kicker="工作的价值回报" size="hero" data-enter>

    <!-- 光质天平 SVG（含粒子光效） -->
    <section data-enter class="rw-balance">
      <div class="rw-balance-anvil">
        <svg viewBox="0 0 300 200" fill="none" xmlns="http://www.w3.org/2000/svg" class="rw-anvil-svg">
          <defs>
            <radialGradient id="rw-glow-gold" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#e8c060" stop-opacity="0.4" />
              <stop offset="100%" stop-color="#e8c060" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="rw-glow-red" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#c08080" stop-opacity="0.4" />
              <stop offset="100%" stop-color="#c08080" stop-opacity="0" />
            </radialGradient>
          </defs>

          <!-- 收入方光晕 -->
          <circle cx="60" cy="80" r="30" fill="url(#rw-glow-gold)" :opacity="0.3 + incomeRatio * 0.5" />

          <!-- 支出方光晕 -->
          <circle cx="240" cy="80" r="30" fill="url(#rw-glow-red)" :opacity="0.3 + expenseRatio * 0.5" />

          <!-- 中心光晕 -->
          <circle cx="150" cy="100" r="25" fill="url(#rw-glow-gold)" opacity="0.3">
            <animate attributeName="opacity" values="0.2;0.4;0.2" dur="3s" repeatCount="indefinite" />
          </circle>

          <!-- 天平主体 -->
          <g :transform="`rotate(${tiltAngle}, 150, 100)`">
            <line x1="50" y1="100" x2="250" y2="100" stroke="currentColor" stroke-width="2" opacity="0.3" />
            <circle cx="150" cy="100" r="5" fill="currentColor" opacity="0.3" />
            <line x1="150" y1="100" x2="150" y2="160" stroke="currentColor" stroke-width="2" opacity="0.3" />
            <g :opacity="0.3 + incomeRatio * 0.5">
              <path d="M50,80 L70,80 L65,100 L55,100 Z" fill="currentColor" />
              <circle cx="60" cy="75" r="4" fill="#e8c060" opacity="0.5" />
            </g>
            <g :opacity="0.3 + expenseRatio * 0.5">
              <path d="M230,80 L250,80 L245,100 L235,100 Z" fill="currentColor" />
              <circle cx="240" cy="75" r="4" fill="#c08080" opacity="0.5" />
            </g>

            <!-- 收入方粒子 -->
            <g v-if="records.length > 0" class="rw-particle-group rw-pg-income">
              <circle class="rw-particle rw-p-1" cx="55" cy="65" r="2" fill="#e8c060" />
              <circle class="rw-particle rw-p-2" cx="65" cy="60" r="1.5" fill="#f0d080" />
              <circle class="rw-particle rw-p-3" cx="50" cy="55" r="1.5" fill="#e8c060" />
              <circle class="rw-particle rw-p-4" cx="60" cy="50" r="1" fill="#f0e0a0" />
              <circle class="rw-particle rw-p-5" cx="70" cy="45" r="1.2" fill="#e8c060" />
            </g>

            <!-- 支出方粒子 -->
            <g v-if="records.length > 0" class="rw-particle-group rw-pg-expense">
              <circle class="rw-particle rw-p-6" cx="235" cy="65" r="2" fill="#c08080" />
              <circle class="rw-particle rw-p-7" cx="245" cy="60" r="1.5" fill="#d0a0a0" />
              <circle class="rw-particle rw-p-8" cx="230" cy="55" r="1.5" fill="#c08080" />
              <circle class="rw-particle rw-p-9" cx="240" cy="50" r="1" fill="#d0b0b0" />
              <circle class="rw-particle rw-p-10" cx="250" cy="45" r="1.2" fill="#c08080" />
            </g>
          </g>

          <!-- 中心发光核心 -->
          <circle cx="150" cy="100" r="3" fill="#e8c060" opacity="0.8">
            <animate attributeName="opacity" values="0.4;0.8;0.4" dur="3s" repeatCount="indefinite" />
            <animate attributeName="r" values="2.5;3.5;2.5" dur="3s" repeatCount="indefinite" />
          </circle>
          <circle cx="150" cy="100" r="8" fill="#e8c060" opacity="0.15">
            <animate attributeName="r" values="6;10;6" dur="3s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.1;0.2;0.1" dur="3s" repeatCount="indefinite" />
          </circle>
        </svg>
      </div>
    </section>

    <!-- 统计概览 -->
    <section data-enter class="rw-stats">
      <div class="rw-stat">
        <span class="rw-stat-value">{{ records.length }}</span>
        <span class="rw-stat-label">记录数</span>
      </div>
      <div class="rw-stat">
        <span class="rw-stat-value">{{ thisMonthIncome }}</span>
        <span class="rw-stat-label">本月收入</span>
      </div>
      <div class="rw-stat">
        <span class="rw-stat-value">{{ thisMonthExpense }}</span>
        <span class="rw-stat-label">本月支出</span>
      </div>
      <div class="rw-stat">
        <span class="rw-stat-value rw-stat-value--net" :class="netBalanceClass">{{ netBalance }}</span>
        <span class="rw-stat-label">净结余</span>
      </div>
    </section>

    <!-- 工作生涯总结 -->
    <section data-enter class="rw-career-section" v-if="records.length">
      <h3 class="rw-section-label">📋 工作生涯总结</h3>
      <div class="rw-career-summary">
        <div class="rw-career-row">
          <span class="rw-career-label">生涯总览</span>
          <span class="rw-career-value">共 {{ records.length }} 条记录 · 收入 {{ careerStats.totalIncome }} · 支出 {{ careerStats.totalExpense }}</span>
        </div>
        <div class="rw-career-row">
          <span class="rw-career-label">收支比</span>
          <span class="rw-career-value" :class="careerStats.ratioClass">{{ careerStats.ratio }} : 1</span>
        </div>
        <div class="rw-career-row">
          <span class="rw-career-label">日均收入</span>
          <span class="rw-career-value">¥{{ careerStats.avgDailyIncome }}</span>
        </div>
        <div class="rw-career-row">
          <span class="rw-career-label">工作天数</span>
          <span class="rw-career-value">{{ careerStats.workDays }} 天</span>
        </div>
      </div>
    </section>

    <!-- 类别分布 -->
    <section data-enter class="rw-cat-section" v-if="records.length">
      <h3 class="rw-section-label">📊 类别分布</h3>
      <div class="rw-cat-grid">
        <div v-for="c in categoryStats" :key="c.label" class="rw-cat-card">
          <span class="rw-cat-icon">{{ c.icon }}</span>
          <span class="rw-cat-label">{{ c.label }}</span>
          <span class="rw-cat-value">{{ c.total }}</span>
          <div class="rw-cat-bar">
            <div class="rw-cat-bar-fill" :style="{ width: c.percent + '%', background: c.color }"></div>
          </div>
          <span class="rw-cat-count">{{ c.count }}次</span>
        </div>
      </div>
    </section>

    <!-- 月度趋势 -->
    <section data-enter class="rw-trend-section" v-if="records.length">
      <h3 class="rw-section-label">📈 月度趋势</h3>
      <div class="rw-trend-tabs">
        <button
          :class="['rw-trend-tab', 'hf-press', { active: trendType === 'income' }]"
          @click="trendType = 'income'"
        >收入</button>
        <button
          :class="['rw-trend-tab', 'hf-press', { active: trendType === 'expense' }]"
          @click="trendType = 'expense'"
        >支出</button>
        <button
          :class="['rw-trend-tab', 'hf-press', { active: trendType === 'net' }]"
          @click="trendType = 'net'"
        >净结余</button>
      </div>
      <div class="rw-trend-chart">
        <div class="rw-trend-bars">
          <div
            v-for="item in trendData"
            :key="item.month"
            class="rw-trend-bar-wrap"
            :title="`${item.month}: ${item.value}`"
          >
            <div
              class="rw-trend-bar"
              :style="{
                height: trendMax > 0 ? (item.raw / trendMax) * 100 + '%' : '0%',
                background: item.color,
              }"
            />
            <span class="rw-trend-label">{{ item.month.slice(5) }}月</span>
            <span class="rw-trend-value">{{ item.value }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 周期性收支分析（INCR：日/周/月/季/年收支节奏 + 收支对比） -->
    <PeriodicRewardPanel :records="adaptedRecords" />

    <!-- 财务分析（INCR-394 补挂载孤儿组件 FinanceAnalysisPanel：useFinanceFilter 筛选+预设 / usePeriodicAnalysis 周期 / useChartData 图表双 tab，收支记录 筛选·周期·图表看透每一笔） -->
    <FinanceAnalysisPanel :records="records" />

    <!-- 多账户与转账（记账 v2） -->
    <AccountManagerPanel :records="records" @change="accounts.load()" />

    <!-- 周期/重复记账（INCR-22）房租/工资/订阅自动出账 -->
    <RecurringPanel
      :rules="recurringRules"
      :accounts="accountList"
      @create:rule="onCreateRule"
      @update:rule="onUpdateRule"
      @remove:rule="onRemoveRule"
      @apply:rule="onApplyRule"
      @skip:rule="onSkipRule"
    />

    <!-- 预算预警（记账 v2） -->
    <BudgetAlertPanel :records="records" :transfers="transfers" />

    <!-- 预算进阶（INCR-28：总/年度预算 + 日均动态 + 滚动结余） -->
    <BudgetPanel :records="records" :transfers="transfers" />

    <!-- 记账明细（记账 v2）标签/归档/筛选/排序/分页 -->
    <RecordManagerPanel :records="records" @update:records="saveRecords" />

    <!-- 月结单（记账 v2）月度汇总 + Markdown/CSV 导出 -->
    <MonthlyStatementPanel :records="records" />

    <!-- 数据导入（记账 v2）支付宝/微信 CSV -->
    <ImportPanel @import:records="onImportRecords" />

    <!-- 自定义分类（INCR-23）增删改 / 命名 / 配色 / 图标 / 多级层级 -->
    <CustomCategoryPanel
      :categories="customCategories"
      @create="onCreateCategory"
      @update="onUpdateCategory"
      @remove="onRemoveCategory"
    />

    <!-- 自然语言快速记账（INCR-24）一段话智能解析 → 一键入账 -->
    <QuickEntryPanel
      :categories="customCategories"
      :accounts="accountList"
      @commit="onQuickCommit"
    />

    <!-- 借贷/往来（INCR-25）借出借入记录 + 还款/收债状态 + 应收应付净额 -->
    <LoanPanel
      :records="loanRecords"
      :accounts="accountList"
      @create="onLoanCreate"
      @settle="onLoanSettle"
      @remove="onLoanRemove"
    />

    <!-- 信用卡/负债（INCR-26）额度 + 已用/可用 + 还款计划 + 到期提醒 -->
    <CreditCardPanel
      :records="creditCards"
      @create="onCardCreate"
      @repay="onCardRepay"
      @plan="onCardPlan"
      @remove="onCardRemove"
    />

    <!-- 资产负债净资产（INCR-27）资产 − 负债 = 净资产 · 仪表盘 + 趋势 -->
    <NetAssetPanel
      :accounts="accountList"
      :records="records"
      :transfers="transfers"
      :cards="creditCards"
    />

    <!-- 报表可视化（INCR-29）同比环比 + 分类占比/趋势/排行榜 + 年度热力图 -->
    <ReportVisualPanel :records="records" />

    <!-- 存钱计划（INCR-30）攒钱 / 52周挑战 / 心愿 + 每笔存款记录 -->
    <SavingPlanPanel />

    <!-- 每日记账提醒（INCR-30）今日状态 + 连续打卡 + 本月活跃 + 提醒开关 -->
    <HabitReminderPanel :records="records" @focus-form="focusRecordForm" />

    <!-- 日历跨天补账（INCR-30）逐日回填 / 跨天补记 -->
    <BackfillCalendarPanel :records="records" @update:records="saveRecords" />

    <!-- 数据导出（INCR-30）Excel(.xls) / CSV -->
    <ExportPanel :records="records" :accounts="accountList" />

    <!-- 隐私锁（INCR-31 数据安全：主密码守护 + 会话锁定） -->
    <PrivacyLockPanel />

    <!-- 数据加密（INCR-31 数据安全：账本加密备份/恢复） -->
    <EncryptionPanel :records="records" @update:records="saveRecords" />

    <!-- 多币种/汇率（INCR-31 数据扩展：基准币 + 汇率换算） -->
    <CurrencyPanel />

    <!-- 投资持仓收益（INCR-31 数据扩展：市值盈亏/收益率） -->
    <InvestmentPanel />

    <!-- 添加记录 -->
    <section class="rw-form-section">
      <h3 class="rw-section-label">{{ editingRecord ? '✏ 编辑记录' : '➕ 新记录' }}</h3>
      <div class="rw-form">
        <div class="rw-form-row">
          <div class="rw-type-group">
            <button
              :class="['rw-type-btn', 'hf-press', { active: formType === 'income' }]"
              @click="formType = 'income'"
            >📥 收入</button>
            <button
              :class="['rw-type-btn', 'hf-press', { active: formType === 'expense' }]"
              @click="formType = 'expense'"
            >📤 支出</button>
          </div>
          <input v-model.number="formAmount" type="number" min="0" step="0.01" placeholder="数值" class="rw-input rw-input--num" aria-label="数值" />
        </div>
        <div class="rw-form-row">
          <select v-model="formCategory" class="rw-input rw-select" aria-label="收支类别" >
            <option value="" disabled>选择类别</option>
            <option v-for="c in formCategories" :key="c.value" :value="c.value">{{ c.icon }} {{ c.label }}</option>
          </select>
        </div>
        <div class="rw-form-row">
          <input v-model="formDesc" placeholder="备注（如：月度项目奖金）" class="rw-input" :maxlength="displayCfg.noteMaxLength" aria-label="备注（如：月度项目奖金）" />
        </div>
        <div class="rw-form-row">
          <input v-model="formDate" type="date" class="rw-input rw-input--date" :title="'记账日期（留空记今天：' + todayForHint + '）'" aria-label="记账日期" />
          <span class="rw-date-hint">留空记为今天</span>
        </div>
        <div class="rw-form-row rw-form-actions">
          <button v-if="editingRecord" class="hf-btn rw-btn--cancel" @click="cancelEdit">取消</button>
          <button class="hf-btn hf-btn--primary" @click="saveRecord" :disabled="!formValid">
            {{ editingRecord ? '更新' : '记录' }}
          </button>
        </div>
      </div>
    </section>

    <!-- 搜索与筛选 -->
    <div class="rw-filter-bar" v-if="records.length">
      <div class="rw-search-box">
        <input
          v-model="searchQuery"
          class="rw-search-input"
          placeholder="搜索备注、类别或金额…"
        aria-label="搜索备注、类别或金额" />
      </div>
      <select v-model="filterType" class="rw-filter-select" aria-label="按收支类型筛选" >
        <option value="">全部类型</option>
        <option value="income">收入</option>
        <option value="expense">支出</option>
      </select>
      <select v-model="filterCategory" class="rw-filter-select" aria-label="按收支类别筛选" >
        <option value="">全部类别</option>
        <optgroup label="收入">
          <option v-for="c in filterIncomeOptions" :key="c.value" :value="c.value">{{ c.icon }} {{ c.label }}</option>
        </optgroup>
        <optgroup label="支出">
          <option v-for="c in filterExpenseOptions" :key="c.value" :value="c.value">{{ c.icon }} {{ c.label }}</option>
        </optgroup>
      </select>
    </div>

    <!-- 记录时间线 -->
    <section class="rw-timeline-section" v-if="filteredRecords.length">
      <h3 class="rw-section-label">
        📜 记录时间线
        <span class="rw-timeline-count">{{ filteredRecords.length }} 条</span>
      </h3>
      <div class="rw-timeline">
        <div v-for="r in filteredRecords" :key="r.id" class="rw-timeline-item">
          <div class="rw-timeline-icon" :class="'rw-tl-' + r.type">{{ r.type === 'income' ? '📥' : '📤' }}</div>
          <div class="rw-timeline-card">
            <div class="rw-timeline-header">
              <span class="rw-timeline-cat">{{ categoryLabel(r.category) }}</span>
              <span class="rw-timeline-amount" :class="'rw-tl-amt--' + r.type">{{ r.type === 'income' ? '+' : '-' }}{{ r.amount }}</span>
              <span class="rw-timeline-date">{{ fmt(r.at) }}</span>
            </div>
            <p class="rw-timeline-desc" v-if="r.description">{{ r.description }}</p>
            <div class="rw-timeline-actions">
              <button class="rw-timeline-btn" @click="editRecord(r)" aria-label="编辑这条记录"><UiIcon name="edit" /></button>
              <button class="rw-timeline-btn rw-timeline-btn--del" @click="deleteRecord(r.id)" aria-label="删除这条记录"><UiIcon name="close" /></button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 预算优化面板 -->
    <section data-enter class="rw-budget-section" v-if="records.length && budgetReport">
      <h3 class="rw-section-label">📊 预算优化</h3>
      <div class="rw-budget-panel">
        <div class="rw-budget-header">
          <span class="rw-budget-score">综合评分: {{ budgetReport.overallScore }}</span>
          <span class="rw-budget-rate">执行率: {{ Math.round(budgetReport.executionRate * 100) }}%</span>
        </div>
        <p class="rw-budget-summary">{{ budgetReport.summary }}</p>

        <div class="rw-budget-allocations" v-if="budgetReport.allocations.length">
          <h4 class="rw-budget-subtitle">预算分配建议</h4>
          <div class="rw-alloc-grid">
            <div v-for="a in budgetReport.allocations" :key="a.category" class="rw-alloc-card">
              <span class="rw-alloc-label">{{ a.label }}</span>
              <span class="rw-alloc-amount">预算: &yen;{{ a.suggestedAmount }}</span>
              <span class="rw-alloc-spent">上月: &yen;{{ a.lastMonthSpent }}</span>
              <span class="rw-alloc-adj" :class="'rw-alloc-' + a.adjustment">{{ a.reason }}</span>
            </div>
          </div>
        </div>

        <div class="rw-budget-alerts" v-if="budgetReport.alerts.length">
          <h4 class="rw-budget-subtitle">超支预警</h4>
          <div v-for="alert in budgetReport.alerts" :key="alert.id" class="rw-alert-card" :class="'rw-alert-' + alert.severity">
            <span class="rw-alert-label">{{ alert.label }}</span>
            <span class="rw-alert-usage">已用 {{ Math.round(alert.usageRate * 100) }}%</span>
            <span class="rw-alert-suggestion">{{ alert.suggestion }}</span>
          </div>
        </div>

        <div class="rw-savings-strategy" v-if="budgetReport.savingsStrategy">
          <h4 class="rw-budget-subtitle">储蓄策略: {{ budgetReport.savingsStrategy.name }}</h4>
          <p class="rw-savings-desc">{{ budgetReport.savingsStrategy.description }}</p>
          <div class="rw-savings-stats">
            <span>当前储蓄率: {{ Math.round(budgetReport.savingsStrategy.currentRate * 100) }}%</span>
            <span>每月可省: &yen;{{ budgetReport.savingsStrategy.monthlySavable }}</span>
            <span>年度预计: &yen;{{ budgetReport.savingsStrategy.annualProjection }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 财务预测面板 -->
    <section data-enter class="rw-forecast-section" v-if="records.length && financeForecast">
      <h3 class="rw-section-label">🔮 财务预测</h3>
      <div class="rw-forecast-panel">
        <div class="rw-forecast-header">
          <span>预测周期: {{ financeForecast.period.start }} ~ {{ financeForecast.period.end }}</span>
          <span>置信度: {{ Math.round(financeForecast.overallConfidence * 100) }}%</span>
        </div>
        <div class="rw-forecast-trends">
          <span class="rw-forecast-trend">收入趋势: {{ trendLabel(financeForecast.incomeTrend) }}</span>
          <span class="rw-forecast-trend">支出趋势: {{ trendLabel(financeForecast.expenseTrend) }}</span>
        </div>
        <div class="rw-forecast-points">
          <div v-for="dp in financeForecast.dataPoints" :key="dp.month" class="rw-forecast-point">
            <span class="rw-fp-month">{{ dp.month.slice(5) }}月</span>
            <span class="rw-fp-income">收入 &yen;{{ dp.predictedIncome }}</span>
            <span class="rw-fp-expense">支出 &yen;{{ dp.predictedExpense }}</span>
            <span class="rw-fp-net" :class="dp.predictedNet >= 0 ? 'rw-fp-pos' : 'rw-fp-neg'">净 &yen;{{ dp.predictedNet }}</span>
          </div>
        </div>
      </div>

      <div class="rw-health-panel" v-if="financeHealth">
        <h4 class="rw-budget-subtitle">财务健康: {{ healthGradeLabel(financeHealth.grade) }} ({{ financeHealth.overallScore }}分)</h4>
        <div class="rw-health-grid">
          <div v-for="d in financeHealth.details" :key="d.dimension" class="rw-health-card" :class="'rw-health-' + d.status">
            <span class="rw-health-dim">{{ d.dimension }}</span>
            <span class="rw-health-score">{{ d.score }}</span>
            <span class="rw-health-analysis">{{ d.analysis }}</span>
          </div>
        </div>
        <div class="rw-health-findings" v-if="financeHealth.findings.length">
          <h5>关键发现</h5>
          <ul>
            <li v-for="(f, i) in financeHealth.findings" :key="i">{{ f }}</li>
          </ul>
        </div>
        <div class="rw-health-recs" v-if="financeHealth.recommendations.length">
          <h5>改进建议</h5>
          <ul>
            <li v-for="(r, i) in financeHealth.recommendations" :key="i">{{ r }}</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- 财务目标 / 投资 / 健康 / 时间线（reward·finance-goals） -->
    <FinanceGoalsPanel :records="adaptedRecords" />

    <!-- 里程碑（reward·milestones：收入/储蓄率/连续月/品类成就会员，INCR-166） -->
    <RewardMilestonePanel :bridge="rewardBridge.milestones" />

    <!-- 空状态 -->
    <EmptyState
      v-if="!records.length"
      icon="⚖️"
      title="天平静置，尚无记录。"
      hint="衡量的每一次付出与回报，都在这里沉淀"
      :glow="false"
      cta-label=""
    />
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getKV, setKV } from '../engine/storage/kv'
import { storage } from '../engine/storage'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useRewardBridge } from '../modules/reward/reward-bridge'
import { useBudgetOptimizer } from '../modules/reward/budget-optimizer'
import { useFinancialForecast } from '../modules/reward/financial-forecast'
import { useReward, type RewardRecord } from '../modules/reward/reward-list'
import FinanceGoalsPanel from '../components/FinanceGoalsPanel.vue'
import RewardMilestonePanel from '../components/RewardMilestonePanel.vue'
import PeriodicRewardPanel from '../components/PeriodicRewardPanel.vue'
import FinanceAnalysisPanel from '../components/FinanceAnalysisPanel.vue'
import AccountManagerPanel from '../components/AccountManagerPanel.vue'
import BudgetAlertPanel from '../components/BudgetAlertPanel.vue'
import BudgetPanel from '../components/BudgetPanel.vue'
import RecordManagerPanel from '../components/RecordManagerPanel.vue'
import MonthlyStatementPanel from '../components/MonthlyStatementPanel.vue'
import ImportPanel from '../components/ImportPanel.vue'
import RecurringPanel from '../components/RecurringPanel.vue'
import CustomCategoryPanel from '../components/CustomCategoryPanel.vue'
import QuickEntryPanel from '../components/QuickEntryPanel.vue'
import LoanPanel from '../components/LoanPanel.vue'
import CreditCardPanel from '../components/CreditCardPanel.vue'
import NetAssetPanel from '../components/NetAssetPanel.vue'
import ReportVisualPanel from '../components/ReportVisualPanel.vue'
import SavingPlanPanel from '../components/SavingPlanPanel.vue'
import HabitReminderPanel from '../components/HabitReminderPanel.vue'
import BackfillCalendarPanel from '../components/BackfillCalendarPanel.vue'
import ExportPanel from '../components/ExportPanel.vue'
import PrivacyLockPanel from '../components/PrivacyLockPanel.vue'
import EncryptionPanel from '../components/EncryptionPanel.vue'
import CurrencyPanel from '../components/CurrencyPanel.vue'
import InvestmentPanel from '../components/InvestmentPanel.vue'
import { fmt, trendLabel, healthGradeLabel } from './reward-composables/reward-labels'
import { useRewardForm } from './reward-composables/use-reward-form'
import { useRewardFilter } from './reward-composables/use-reward-filter'
import { useRewardCategories } from './reward-composables/use-reward-categories'
import { useRewardStats } from './reward-composables/use-reward-stats'
import { useRewardAnalysis } from './reward-composables/use-reward-analysis'
import { useRewardLedger } from './reward-composables/use-reward-ledger'

const { entranceRef, entranceClass } = useViewEntrance()

// I 批：原 /self-reward 并入本房间为内嵌视图
const route = useRoute()
const router = useRouter()
const EMBEDDED_KEY = 'hf:reward:active-view'
const embeddedViews = [
  { id: 'self-reward', label: '自我奖励', icon: '🎁', comp: defineAsyncComponent(() => import('./SelfReward.vue')) },
] as const
const isValidEmbedded = (v: unknown): v is string => typeof v === 'string' && embeddedViews.some((x) => x.id === v)
const initEmbedded = (route.query?.view ?? getKV<string>(EMBEDDED_KEY, ''))
const activeEmbedded = ref<string>(isValidEmbedded(initEmbedded) ? initEmbedded : '')
const currentEmbedded = computed(() => embeddedViews.find((x) => x.id === activeEmbedded.value))
function setEmbedded(id: string) {
  activeEmbedded.value = id
  setKV(EMBEDDED_KEY, id)
  const query = { ...(route.query ?? {}) }
  if (id) query.view = id; else delete query.view
  void router.replace({ path: route.path, query })
}
watch(() => route.query?.view, (v) => {
  const next = isValidEmbedded(v) ? v : ''
  if (next !== activeEmbedded.value) activeEmbedded.value = next
})
const rewardBridge = useRewardBridge()
const budgetOptimizer = useBudgetOptimizer()
const forecast = useFinancialForecast()
const displayCfg = storage.getConfig().display

const reward = useReward()
const records = reward.records
function saveRecords(list: RewardRecord[]) {
  reward.save(list)
}

// ---- 表单新增/编辑/删除/滚动定位 ----
const form = useRewardForm({ records: () => records.value, saveRecords, entranceRef })
const {
  formType, formCategory, formAmount, formDesc, formDate, editingRecord,
  todayForHint, formValid, saveRecord, editRecord, focusRecordForm, cancelEdit, deleteRecord,
} = form

// ---- 搜索筛选与月度趋势 ----
const filter = useRewardFilter({ records: () => records.value })
const {
  searchQuery, filterType, filterCategory, trendType,
  filteredRecords, trendData, trendMax, categoryLabel,
} = filter

// ---- 自定义分类 ----
const categories = useRewardCategories({ formType: () => formType.value })
const {
  customCategories, formCategories, filterIncomeOptions, filterExpenseOptions,
  onCreateCategory, onUpdateCategory, onRemoveCategory,
} = categories

// ---- 统计聚合 ----
const stats = useRewardStats({ records: () => records.value })
const {
  netBalance, netBalanceClass,
  incomeRatio, expenseRatio, tiltAngle,
  careerStats, thisMonthIncome, thisMonthExpense, categoryStats,
} = stats

// ---- 分析适配（bridge 同步 + 预算/预测/健康）----
const analysis = useRewardAnalysis({
  records: () => records.value, rewardBridge, budgetOptimizer, forecast,
})
const { adaptedRecords, budgetReport, financeForecast, financeHealth } = analysis

// ---- 账本（账户/周期/借贷/卡片/导入/快捷记账）----
const ledger = useRewardLedger({ records: () => records.value, saveRecords })
const {
  accounts, transfers, recurringRules, loanRecords, accountList, creditCards,
  onCreateRule, onUpdateRule, onRemoveRule, onApplyRule, onSkipRule,
  onQuickCommit,
  onLoanCreate, onLoanSettle, onLoanRemove,
  onCardCreate, onCardRepay, onCardPlan, onCardRemove,
  onImportRecords,
} = ledger
</script>

<style scoped>
/* =========================================================
   Treasure Hall / Scales of Value Theme — 劳酬 (Reward)
   Color: rgb(var(--hf-ink-warm-232-192-96-rgb)) | Golden amber
   ========================================================= */
:root { --rw-accent: rgb(var(--hf-ink-warm-232-192-96-rgb)); --rw-bg: #0d0b09; }

/* ---- Root ---- */
.rw {
  max-width: 640px; margin: 0 auto;
  background: transparent;
  position: relative; overflow: hidden;
}

/* Desktop content width customization: narrow screens keep original 640px, wide screens follow user setting */
@media (min-width: 1024px) {
  .rw { max-width: var(--hf-content-width-wide, 860px); }
}

/* ---- Ambient ---- */
.rw-ambient {
  position: absolute; inset: 0; pointer-events: none; z-index: var(--hf-z-base); overflow: hidden;
}
.rw-glow {
  position: absolute; border-radius: 50%; pointer-events: none;
}
.rw-glow--top {
  top: -10%; left: 50%; transform: translateX(-50%);
  width: 600px; height: 500px;
  background: radial-gradient(ellipse, rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08) 0%, transparent 70%);
}
.rw-glow--bottom {
  bottom: -10%; right: -10%;
  width: 400px; height: 400px;
  background: radial-gradient(circle, rgba(var(--hf-ink-warm-232-192-96-rgb), 0.05) 0%, transparent 70%);
}
.rw-scales-svg {
  position: absolute; bottom: 5%; left: 50%; transform: translateX(-50%);
  width: 100%; max-width: 400px; height: 70%;
  color: var(--rw-accent); opacity: 0.6;
}
.rw-scales-svg svg { width: 100%; height: 100%; }

/* Floating coin particles */
.rw-coin {
  position: absolute; width: 6px; height: 6px; border-radius: 50%;
  background: var(--rw-accent); opacity: 0;
}
.rw-c-1 { left: 20%; top: 25%; animation: float-coin 13s var(--hf-ease-in-out) infinite; }
.rw-c-2 { left: 50%; top: 15%; animation: float-coin 15s var(--hf-ease-in-out) infinite 4s; }
.rw-c-3 { left: 75%; top: 30%; animation: float-coin 14s var(--hf-ease-in-out) infinite 7s; }
.rw-c-4 { left: 30%; top: 50%; animation: float-coin 12s var(--hf-ease-in-out) infinite 2s; }
.rw-c-5 { left: 60%; top: 55%; animation: float-coin 16s var(--hf-ease-in-out) infinite 5s; }
.rw-c-6 { left: 85%; top: 40%; animation: float-coin 11s var(--hf-ease-in-out) infinite 8s; }
@keyframes float-coin {
  0%, 100% { transform: translateY(0) scale(0) rotate(0deg); opacity: 0; }
  20% { opacity: 0.1; }
  50% { transform: translateY(-90px) scale(1.2) rotate(180deg); opacity: 0.18; }
  70% { opacity: 0.06; }
}

/* ---- Balance ---- */
.rw-balance {
  display: flex; align-items: center; justify-content: center; gap: var(--hf-s-xl);
  margin-bottom: var(--hf-s-xl); position: relative; z-index: var(--hf-z-raised);
}
.rw-balance-side {
  text-align: center; padding: var(--hf-s-lg) var(--hf-s-2xl);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.04); border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08); flex: 1;
}
.rw-balance-icon { display: block; font-size: var(--hf-icon-sm); margin-bottom: var(--hf-s-xs); }
.rw-balance-value {
  display: block; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-semibold); color: var(--rw-accent);
}
.rw-balance--right .rw-balance-value { color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.6); }
.rw-balance-label { display: block; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.55); margin-top: var(--hf-s-xxs); }
.rw-balance-divider {
  display: flex; align-items: center; justify-content: center;
}
.rw-balance-vs { font-size: var(--hf-f-base); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.2); font-weight: var(--hf-fw-light); }

/* ---- Stats ---- */
.rw-stats {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.rw-stat {
  text-align: center; padding: var(--hf-s-md) var(--hf-s-sm);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.04); border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08);
}
.rw-stat-value { display: block; font-size: var(--hf-f-lg); font-weight: var(--hf-fw-semibold); color: var(--rw-accent); }
.rw-stat-value--pos { color: #80c080; }
.rw-stat-value--neg { color: #c08080; }
.rw-stat-label { display: block; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.7); margin-top: var(--hf-s-xs); }

/* ---- Section label ---- */
.rw-section-label {
  font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.6);
  letter-spacing: 1px; margin-bottom: var(--hf-s-md);
  display: flex; align-items: center; gap: var(--hf-s-sm);
}

/* ---- Category section ---- */
.rw-cat-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.rw-cat-grid {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-sm);
}
.rw-cat-card {
  padding: var(--hf-s-md); border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.06);
  display: flex; flex-direction: column; gap: var(--hf-s-xs);
}
.rw-cat-icon { font-size: var(--hf-icon-sm); }
.rw-cat-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); }
.rw-cat-value { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--rw-accent); }
.rw-cat-bar {
  height: 4px; border-radius: var(--hf-r-hair); background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.06); overflow: hidden;
}
.rw-cat-bar-fill { height: 100%; border-radius: var(--hf-r-hair); transition: width var(--hf-motion-2xl) var(--hf-ease-base); }
.rw-cat-count { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); }

/* ---- Form ---- */
.rw-form-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.rw-form {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08);
  border-radius: var(--hf-r-lg); padding: var(--hf-s-lg);
}
.rw-form-row {
  display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm);
}
.rw-form-row:last-child { margin-bottom: 0; }
.rw-input {
  flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); font-size: var(--hf-f-sm); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.12);
  border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); color: rgba(var(--text-primary-rgb), 0.85);
  outline: none; font-family: inherit;
}
.rw-input:focus { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.3); }
.rw-input::placeholder { color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.2); }
.rw-input--num { width: 80px; flex: none; text-align: center; }
.rw-input--date { flex: none; width: 150px; color-scheme: dark; }
.rw-date-hint { font-size: var(--hf-f-xs); color: var(--w2-rw-date-hint-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.9)); white-space: nowrap; }
.rw-select { appearance: none; cursor: pointer; }
.rw-select option { background: #0d0b09; color: rgba(var(--text-primary-rgb), 0.85); }

.rw-type-group {
  display: flex; gap: var(--hf-s-xs);
}
.rw-type-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.1);
  background: transparent; color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.3); font-size: var(--hf-f-xs); cursor: pointer;
  transition: all var(--hf-motion-md); font-family: inherit;
}
.rw-type-btn.active {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.12); color: var(--rw-accent); border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25);
}
.rw-type-btn:hover { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25); }

.rw-form-actions { justify-content: flex-end; gap: var(--hf-s-sm); }
.rw-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); font-size: var(--hf-f-sm); cursor: pointer;
  border: 1px solid transparent; font-family: inherit; transition: all var(--hf-motion-md);
}
.rw-btn--primary {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.15); color: var(--rw-accent); border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25);
}
.rw-btn--primary:hover:not(:disabled) { background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25); }
.rw-btn--primary:disabled { opacity: 0.3; cursor: not-allowed; }
.rw-btn--cancel {
  background: transparent; color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.4); border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.1);
}
.rw-btn--cancel:hover { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25); }

/* ---- Timeline ---- */
.rw-timeline-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.rw-timeline-count { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); font-weight: var(--hf-fw-regular); }
.rw-timeline {
  display: flex; flex-direction: column; gap: var(--hf-s-sm);
}
.rw-timeline-item {
  display: flex; gap: var(--hf-s-md); align-items: flex-start;
}
.rw-timeline-icon {
  width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  font-size: var(--hf-icon-micro); margin-top: var(--hf-s-xxs);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.1);
}
.rw-tl-income { background: rgba(128,192,128,0.08); border-color: rgba(128,192,128,0.15); }
.rw-tl-expense { background: rgba(192,128,128,0.08); border-color: rgba(192,128,128,0.15); }
.rw-timeline-card {
  flex: 1; background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.06);
  border-radius: var(--hf-r-md); padding: var(--hf-s-sm) var(--hf-s-md);
}
.rw-timeline-header {
  display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap;
}
.rw-timeline-cat { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: var(--rw-accent); }
.rw-timeline-amount { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.rw-tl-amt--income { color: #80c080; }
.rw-tl-amt--expense { color: #c08080; }
.rw-timeline-date {
  margin-left: auto; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5);
}
.rw-timeline-desc { font-size: var(--hf-f-sm); color: var(--text-secondary); line-height: 1.5; margin: var(--hf-s-xs) 0 0; }
.rw-timeline-actions {
  display: flex; gap: var(--hf-s-xs); margin-top: var(--hf-s-xs); justify-content: flex-end;
}
.rw-timeline-btn {
  width: 24px; height: 24px; border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08);
  background: transparent; color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); font-size: var(--hf-f-xs); cursor: pointer;
  display: flex; align-items: center; justify-content: center; transition: all var(--hf-motion-md);
}
.rw-timeline-btn:hover { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25); color: var(--rw-accent); }
.rw-timeline-btn--del:hover { border-color: rgba(var(--danger-rgb), .3); color: var(--danger); }

/* ---- Trend section ---- */
.rw-trend-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.rw-trend-tabs {
  display: flex; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md);
}
.rw-trend-tab {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.1);
  background: transparent; color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.3); font-size: var(--hf-f-xs); cursor: pointer;
  transition: all var(--hf-motion-md); font-family: inherit;
}
.rw-trend-tab.active {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.12); color: var(--rw-accent); border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25);
}
.rw-trend-tab:hover { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25); }
.rw-trend-chart {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.06);
  border-radius: var(--hf-r-md); padding: var(--hf-s-lg);
}
.rw-trend-bars {
  display: flex; align-items: flex-end; gap: var(--hf-s-sm); height: 120px;
}
.rw-trend-bar-wrap {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); height: 100%; justify-content: flex-end;
}
.rw-trend-bar {
  width: 100%; max-width: 40px; border-radius: var(--hf-r-xs) var(--hf-r-xs) 0 0; transition: height var(--hf-motion-2xl) var(--hf-ease-base); min-height: 4px;
}
.rw-trend-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); }
.rw-trend-value { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); }

/* ---- Filter bar ---- */
.rw-filter-bar {
  display: flex; gap: var(--hf-s-sm); align-items: center; margin-bottom: var(--hf-s-lg); position: relative; z-index: var(--hf-z-raised); flex-wrap: wrap;
}
.rw-search-box { flex: 1; min-width: 140px; }
.rw-search-input {
  width: 100%; padding: var(--hf-s-xs) var(--hf-s-md); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.1);
  border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-xs); font-family: inherit; outline: none; box-sizing: border-box;
}
.rw-search-input:focus { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25); }
.rw-search-input::placeholder { color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.2); }
.rw-filter-select {
  padding: var(--hf-s-xs) var(--hf-s-sm); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.1); border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); color: var(--text-bright); font-size: var(--hf-f-xs);
  font-family: inherit; outline: none; cursor: pointer; appearance: none;
}
.rw-filter-select:focus { border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25); }
.rw-filter-select option { background: #0d0b09; color: rgba(var(--text-primary-rgb), 0.85); }

/* ---- Budget Optimization ---- */
.rw-budget-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.rw-budget-panel {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08);
  border-radius: var(--hf-r-lg); padding: var(--hf-s-lg) var(--hf-s-lg);
  display: flex; flex-direction: column; gap: var(--hf-s-md);
}
.rw-budget-header {
  display: flex; justify-content: space-between; align-items: center;
}
.rw-budget-score {
  font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--rw-accent);
}
.rw-budget-rate {
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5);
}
.rw-budget-summary {
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); line-height: 1.6; margin: 0;
}
.rw-budget-subtitle {
  font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.6);
  margin: 0 0 var(--hf-s-sm) 0;
}
.rw-budget-allocations {
  margin-top: var(--hf-s-xs);
}
.rw-alloc-grid {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-sm);
}
.rw-alloc-card {
  padding: var(--hf-s-sm); border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.06);
  display: flex; flex-direction: column; gap: var(--hf-s-xxs);
}
.rw-alloc-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: var(--rw-accent); }
.rw-alloc-amount { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: #80c080; }
.rw-alloc-spent { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.4); }
.rw-alloc-adj { font-size: var(--hf-f-micro); line-height: 1.4; }
.rw-alloc-increase { color: #c08080; }
.rw-alloc-decrease { color: #80c080; }
.rw-alloc-maintain { color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); }

.rw-budget-alerts {
  margin-top: var(--hf-s-xs);
}
.rw-alert-card {
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); margin-bottom: var(--hf-s-xs);
  display: flex; flex-direction: column; gap: var(--hf-s-xxs);
  border: 1px solid transparent;
}
.rw-alert-info { background: rgba(128,160,192,0.06); border-color: rgba(128,160,192,0.12); }
.rw-alert-warning { background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.06); border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.15); }
.rw-alert-critical { background: rgba(192,128,128,0.06); border-color: rgba(192,128,128,0.15); }
.rw-alert-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: var(--rw-accent); }
.rw-alert-usage { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); }
.rw-alert-suggestion { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.4); }

.rw-savings-strategy {
  margin-top: var(--hf-s-xs);
}
.rw-savings-desc {
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); line-height: 1.6; margin: 0 0 var(--hf-s-sm);
}
.rw-savings-stats {
  display: flex; gap: var(--hf-s-lg); flex-wrap: wrap;
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5);
}

/* ---- Financial Forecast ---- */
.rw-forecast-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.rw-forecast-panel {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08);
  border-radius: var(--hf-r-lg); padding: var(--hf-s-lg) var(--hf-s-lg);
  display: flex; flex-direction: column; gap: var(--hf-s-md);
}
.rw-forecast-header {
  display: flex; justify-content: space-between; align-items: center;
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5);
}
.rw-forecast-trends {
  display: flex; gap: var(--hf-s-lg);
}
.rw-forecast-trend {
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5);
  padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.04); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08);
}
.rw-forecast-points {
  display: flex; gap: var(--hf-s-sm);
}
.rw-forecast-point {
  flex: 1; text-align: center; padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.06);
  display: flex; flex-direction: column; gap: var(--hf-s-xxs);
}
.rw-fp-month { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: var(--rw-accent); }
.rw-fp-income { font-size: var(--hf-f-xs); color: #80c080; }
.rw-fp-expense { font-size: var(--hf-f-xs); color: #c08080; }
.rw-fp-net { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); }
.rw-fp-pos { color: #80c080; }
.rw-fp-neg { color: #c08080; }

/* ---- Finance Health ---- */
.rw-health-panel {
  margin-top: var(--hf-s-md);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08);
  border-radius: var(--hf-r-lg); padding: var(--hf-s-lg) var(--hf-s-lg);
}
.rw-health-grid {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}
.rw-health-card {
  padding: var(--hf-s-sm); border-radius: var(--hf-r-md);
  border: 1px solid transparent;
  display: flex; flex-direction: column; gap: var(--hf-s-xxs);
}
.rw-health-good { background: rgba(128,192,128,0.06); border-color: rgba(128,192,128,0.12); }
.rw-health-warning { background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.06); border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.15); }
.rw-health-danger { background: rgba(192,128,128,0.06); border-color: rgba(192,128,128,0.15); }
.rw-health-dim { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: var(--rw-accent); }
.rw-health-score { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-semibold); color: var(--rw-accent); }
.rw-health-analysis { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.4); line-height: 1.4; }
.rw-health-findings, .rw-health-recs {
  margin-top: var(--hf-s-sm);
}
.rw-health-findings h5, .rw-health-recs h5 {
  font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); margin: 0 0 var(--hf-s-xs);
}
.rw-health-findings ul, .rw-health-recs ul {
  margin: 0; padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.4); line-height: 1.7;
}
.rw-health-findings ul li, .rw-health-recs ul li { margin-bottom: var(--hf-s-xxs); }


/* ---- Balance SVG ---- */
.rw-balance-anvil {
  display: flex; justify-content: center; align-items: center;
  padding: var(--hf-s-md) 0; margin-bottom: var(--hf-s-sm); position: relative; z-index: var(--hf-z-raised);
}
.rw-anvil-svg {
  width: 100%; max-width: 260px; height: auto;
  color: var(--rw-accent);
}

/* ---- Balance particles ---- */
.rw-particle-group {
  opacity: 0.6;
}
.rw-pg-income .rw-particle {
  animation: particle-float-gold 3s var(--hf-ease-in-out) infinite;
}
.rw-pg-expense .rw-particle {
  animation: particle-float-red 3.5s var(--hf-ease-in-out) infinite;
}
.rw-p-1 { animation-delay: 0s; }
.rw-p-2 { animation-delay: var(--hf-motion-2xl); }
.rw-p-3 { animation-delay: calc(var(--hf-motion-3xl) + 200ms); }
.rw-p-4 { animation-delay: 1.2s; }
.rw-p-5 { animation-delay: 1.6s; }
.rw-p-6 { animation-delay: var(--hf-motion-md); }
.rw-p-7 { animation-delay: var(--hf-motion-3xl); }
.rw-p-8 { animation-delay: 1.0s; }
.rw-p-9 { animation-delay: 1.4s; }
.rw-p-10 { animation-delay: 1.8s; }

@keyframes particle-float-gold {
  0%, 100% {
    transform: translate(0, 0) scale(1);
    opacity: 0.6;
  }
  25% {
    transform: translate(-3px, -8px) scale(1.2);
    opacity: 0.9;
  }
  50% {
    transform: translate(2px, -14px) scale(0.8);
    opacity: 0.4;
  }
  75% {
    transform: translate(-2px, -6px) scale(1.1);
    opacity: 0.7;
  }
}
@keyframes particle-float-red {
  0%, 100% {
    transform: translate(0, 0) scale(1);
    opacity: 0.5;
  }
  25% {
    transform: translate(3px, -7px) scale(1.1);
    opacity: 0.8;
  }
  50% {
    transform: translate(-2px, -12px) scale(0.7);
    opacity: 0.3;
  }
  75% {
    transform: translate(2px, -5px) scale(1);
    opacity: 0.6;
  }
}

/* ---- Career section ---- */
.rw-career-section {
  margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised);
}
.rw-career-summary {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.03); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08);
  border-radius: var(--hf-r-lg); padding: var(--hf-s-lg) var(--hf-s-lg);
  display: flex; flex-direction: column; gap: var(--hf-s-sm);
}
.rw-career-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: var(--hf-s-xs) 0; border-bottom: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.04);
}
.rw-career-row:last-child { border-bottom: none; }
.rw-career-label {
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5);
}
.rw-career-value {
  font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--rw-accent);
}
.rw-career-pos { color: #80c080; }
.rw-career-neg { color: #c08080; }

/* ---- Responsive ---- */
@media (max-width: 639px) {
  .rw-balance { gap: var(--hf-s-sm); }
  .rw-balance-side { padding: var(--hf-s-md) var(--hf-s-lg); }
  .rw-stats { grid-template-columns: repeat(2, 1fr); }
  .rw-cat-grid { grid-template-columns: 1fr; }
  .rw-form-row { flex-direction: column; align-items: stretch; }
  .rw-type-group { justify-content: center; }
  .rw-filter-bar { flex-direction: column; align-items: stretch; }
  .rw-filter-select { width: 100%; }
  .rw-trend-bars { height: 100px; }
}
:deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}

/* W2 reward B 类：这两项实测浅底 rgb(244,241,232)/rgb(245,241,234)，暖金 0.5 → 深金 #7a5916。
   scope map 误挂 EmptyState.vue，grep 唯一真源在此文件，深底 base 不动。 */
[data-bg="light"] .rw-stat-label,
[data-bg="light"] .rw-date-hint { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }


/* I 批：内嵌视图 hub-nav + embedded-panel */
.rw-hub-nav { display: flex; justify-content: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); flex-wrap: wrap; }
.rw-hub-btn { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); border: 1px solid rgba(var(--accent-rgb), 0.1); color: rgba(var(--accent-text-rgb), 0.85); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.rw-hub-btn:hover { border-color: rgba(var(--accent-rgb), 0.25); color: var(--accent-text); }
.rw-hub-btn.is-on { color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.12); }
.rw-hub-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.rw-hub-icon { font-size: var(--hf-icon-sm); }
.rw-embedded-panel { padding: var(--hf-s-lg) var(--hf-s-xl); margin: var(--hf-s-md) 0; border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.12); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); min-height: 320px; }
.rw-embedded-bar { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.rw-embedded-back { padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); color: var(--accent-text); font: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.rw-embedded-back:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.rw-embedded-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>