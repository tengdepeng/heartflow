<template>
  <div class="anchor-page view-entrance" :class="entranceClass">
    <AnchorCelebration :effect="celebration.activeEffect.value" />

    <IntentBoundaryHint :intent="writingIntent" />

    <div class="anchor-ambient">
      <div class="anchor-glow-left" />
      <div class="anchor-glow-right" />
      <div class="anchor-spotlight" />
      <div class="anchor-desk-glow" />
      <div class="anchor-dust-particles" />
    </div>

    <RoomLayout
      class="anchor-room-header"
      content-first
      data-enter
      size="hero"
      kicker="今日安放台"
      title="逐日心锚"
      :subtitle="`${todayLabel} · ${scalePeriodLabel} ${pendingCount} 个停留中 · 连续锚定 ${currentStreak} 天`"
    >
      <template #ornament>
        <div class="header-ornament">
          <span class="orn-line" />
          <span class="orn-diamond">✦</span>
          <span class="orn-line" />
        </div>
      </template>
      <template #meta>
        <p class="anchor-desc">先把脑子里的悬念放在这里，再看看今天想安放什么。没有完成也没关系，它们只是暂时停留。</p>
        <div class="anchor-overview">
          <article v-for="item in overviewCards" :key="item.label" class="overview-card">
            <span class="ov-label">{{ item.label }}</span>
            <strong class="ov-value">{{ item.value }}</strong>
            <span class="ov-note">{{ item.note }}</span>
          </article>
        </div>
      </template>

    <!-- 快速输入：主行动紧随标题/说明，避免被统计与共鸣卡片埋到半屏之外 -->
    <div class="anchor-input-row">
      <input v-model="newText" class="anchor-input" placeholder="想记下一件什么…" @keyup.enter="captureToPool" aria-label="想记下一件什么" />
      <button class="btn-add" @click="captureToPool">入池</button>
    </div>

    <div class="anchor-quickbar">
      <button v-for="preset in quickPresets" :key="preset" class="quick-pill" @click="newText = preset">{{ preset }}</button>
    </div>

    <!-- 跨房间共鸣联动（接收其他房间的光痕，过滤本房回声） -->
    <section v-if="externalFeed.length > 0" data-enter class="cross-room-strip">
      <div class="crs-head">
        <span class="crs-icon">🌗</span>
        <span class="crs-title">其他房间的光痕</span>
        <span class="crs-count">{{ externalFeed.length }}</span>
      </div>
      <ul class="crs-list">
        <li v-for="s in externalFeed" :key="s.room + '-' + s.ts" class="crs-item">
          <span class="crs-room">{{ roomLabel(s.room) }}</span>
          <span class="crs-signal">{{ s.label }}</span>
          <span v-if="s.detail" class="crs-detail">{{ s.detail }}</span>
        </li>
      </ul>
      <p v-if="externalClimate.rooms.length" class="crs-summary">{{ summarizeClimate(externalClimate) }}</p>
    </section>

    <!-- 锚点池 -->
    <div class="anchor-pool" data-enter :class="{ 'has-items': poolItems.length > 0 }">
      <div class="pool-surface">
        <span v-if="poolItems.length === 0" class="pool-hint">把此刻浮着的念头轻轻放进这里…</span>
        <div v-for="a in poolItems" :key="a.id" class="pool-item">
          <span class="pool-dot" :style="{ background: PRIORITY_COLORS[a.priority] }" />
          <span class="pool-text">{{ a.text }}</span>
          <div class="pool-item-actions">
            <button class="pool-item-btn" @click="placePoolItem(a.id, 'must')">必锚</button>
            <button class="pool-item-btn" @click="placePoolItem(a.id, 'can')">可锚</button>
            <button class="pool-item-btn" @click="placePoolItem(a.id, 'float')">浮锚</button>
            <button class="pool-item-btn pool-item-btn--ghost" @click="anchor.remove(a.id)">移除</button>
          </div>
        </div>
      </div>
      <div class="pool-actions" v-if="poolItems.length > 0">
        <button class="pool-btn must" @click="anchorAll('must')">都放到必锚</button>
        <button class="pool-btn can" @click="anchorAll('can')">都放到可锚</button>
        <button class="pool-btn float" @click="anchorAll('float')">都放到浮锚</button>
      </div>
    </div>

    <!-- 尺度切换 -->
    <div class="scale-tabs">
      <button v-for="s in scales" :key="s.key" :class="['scale-tab', 'hf-press', { active: scale === s.key }]" @click="scale = s.key">{{ s.label }}</button>
      <button
        :class="['scale-tab', 'hf-press', { active: showReview }]"
        @click="showReview = !showReview"
      >📊 回顾</button>
      <button
        :class="['scale-tab', 'hf-press', { active: batchMode }]"
        @click="toggleBatchMode()"
      >📋 批量</button>
    </div>

    <!-- ===== 回顾面板 ===== -->
    <section v-if="showReview" data-enter class="review-panel">
      <div class="review-header">
        <h3 class="section-label">锚点回顾</h3>
        <div class="review-period-tabs">
          <button
            v-for="p in reviewPeriods"
            :key="p.key"
            :class="['review-period-btn', { active: reviewPeriod === p.key }]"
            @click="reviewPeriod = p.key"
          >{{ p.icon }} {{ p.label }}</button>
        </div>
      </div>

      <div class="review-body" v-if="reviewData.totalAnchors > 0">
        <!-- 概览卡片 -->
        <div class="review-stats">
          <div class="review-stat-card">
            <span class="rs-label">总锚点</span>
            <strong class="rs-value">{{ reviewData.totalAnchors }}</strong>
          </div>
          <div class="review-stat-card">
            <span class="rs-label">已完成</span>
            <strong class="rs-value">{{ reviewData.completedCount }}</strong>
          </div>
          <div class="review-stat-card">
            <span class="rs-label">完成率</span>
            <strong class="rs-value rs-value--accent">{{ reviewData.completionRate }}%</strong>
          </div>
          <div class="review-stat-card">
            <span class="rs-label">漂移</span>
            <strong class="rs-value">{{ reviewData.totalDrifts }} 次</strong>
          </div>
          <div class="review-stat-card">
            <span class="rs-label">日均</span>
            <strong class="rs-value">{{ reviewData.avgDailyAnchors }}</strong>
          </div>
          <div class="review-stat-card">
            <span class="rs-label">连续</span>
            <strong class="rs-value">{{ anchorReview.getStreakStats(anchor.anchors ? anchor.anchors.value : []).currentStreak }} 天</strong>
          </div>
        </div>

        <!-- 优先级完成率 -->
        <div class="review-priority-rates">
          <div class="rpr-item">
            <span class="rpr-dot" style="background: #f0c040"></span>
            <span class="rpr-label">必锚</span>
            <div class="rpr-bar-track">
              <div class="rpr-bar-fill" :style="{ width: reviewData.mustCompletionRate + '%', background: '#f0c040' }"></div>
            </div>
            <span class="rpr-value">{{ reviewData.mustCompletionRate }}%</span>
          </div>
          <div class="rpr-item">
            <span class="rpr-dot" style="background: #80b8d0"></span>
            <span class="rpr-label">可锚</span>
            <div class="rpr-bar-track">
              <div class="rpr-bar-fill" :style="{ width: reviewData.canCompletionRate + '%', background: '#80b8d0' }"></div>
            </div>
            <span class="rpr-value">{{ reviewData.canCompletionRate }}%</span>
          </div>
          <div class="rpr-item">
            <span class="rpr-dot" style="background: rgba(255,255,255,0.3)"></span>
            <span class="rpr-label">浮锚</span>
            <div class="rpr-bar-track">
              <div class="rpr-bar-fill" :style="{ width: reviewData.floatCompletionRate + '%', background: 'rgba(255,255,255,0.3)' }"></div>
            </div>
            <span class="rpr-value">{{ reviewData.floatCompletionRate }}%</span>
          </div>
        </div>

        <!-- 优先分布 & 最高产日 -->
        <div class="review-subgrid">
          <div class="review-subcard">
            <span class="rsc-label">优先级分布</span>
            <div class="rsc-donut">
              <span class="rsc-donut-item">🔴 {{ reviewData.priorityDistribution.must }}</span>
              <span class="rsc-donut-item">🔵 {{ reviewData.priorityDistribution.can }}</span>
              <span class="rsc-donut-item">⚪ {{ reviewData.priorityDistribution.float }}</span>
            </div>
          </div>
          <div class="review-subcard" v-if="reviewData.mostProductiveDay.date">
            <span class="rsc-label">最高产日</span>
            <div class="rsc-highlight">
              <strong class="rsc-highlight-date">{{ reviewData.mostProductiveDay.date }}</strong>
              <span class="rsc-highlight-count">{{ reviewData.mostProductiveDay.count }} 个锚点</span>
            </div>
          </div>
          <div class="review-subcard">
            <span class="rsc-label">完成时间</span>
          <div class="rsc-donut">
            <span class="rsc-donut-item">平均 {{ reviewData.avgCompletionTime }} 分钟</span>
            <span class="rsc-donut-item">最快 {{ reviewData.fastestCompletion }} 分钟</span>
          </div>
        </div>
      </div>

      <!-- 标签趋势 · 近7天 -->
      <div class="review-visual" v-if="tagTrend.length > 0" data-enter>
        <span class="rsc-label">标签趋势 · 近7天</span>
        <div class="tt-list">
          <div v-for="t in tagTrend" :key="t.tag" class="tt-row">
            <span class="tt-tag">#{{ t.tag }}</span>
            <div class="tt-track"><div class="tt-fill" :style="{ width: (t.count / tagTrendMax * 100) + '%' }" /></div>
            <span class="tt-count">{{ t.count }}</span>
          </div>
        </div>
      </div>

      <!-- 时间图景 · 热力图 -->
      <div class="review-visual" v-if="heatCells.length > 0" data-enter>
        <span class="rsc-label">时间图景 · {{ scalePeriodLabel }}锚点密度</span>
        <div class="heat-grid" :class="{ 'heat-grid--year': scale === 'year' }">
          <div
            v-for="c in heatCells"
            :key="c.key"
            class="heat-cell"
            :style="heatStyle(c.count)"
            :title="`${c.label}：${c.count} 个锚点`"
          >
            <span v-if="c.count > 0" class="heat-count">{{ c.count }}</span>
            <span class="heat-label">{{ c.label }}</span>
          </div>
        </div>
      </div>

      <!-- 改进建议 -->
        <div class="review-suggestions" v-if="reviewData.suggestions.length > 0">
          <span class="rs-label">改进建议</span>
          <ul class="rs-list">
            <li v-for="(s, i) in reviewData.suggestions" :key="i">{{ s }}</li>
          </ul>
        </div>
      </div>

      <EmptyState v-else icon="📊" :title="(reviewPeriods.find(p => p.key === reviewPeriod)?.label ?? '') + '暂无锚点数据'" :glow="false" cta-label="" />
    </section>

    <!-- ===== 批量管理工具栏 ===== -->
    <div v-if="batchMode" data-enter class="batch-toolbar">
      <div class="batch-header">
        <span class="batch-title">批量操作</span>
        <span class="batch-count" v-if="selectedCount > 0">已选 {{ selectedCount }} 项</span>
        <span class="batch-count batch-count--empty" v-else>点击锚点进行选择</span>
        <button class="batch-select-all" @click="anchorBatch.selectAll(anchor.anchors ? anchor.anchors.value : [], { pendingOnly: scale === 'day' ? undefined : undefined })">全选</button>
        <button class="batch-close" @click="toggleBatchMode()">&times;</button>
      </div>

      <div class="batch-actions" v-if="selectedCount > 0">
        <button
          v-for="(label, op) in BATCH_OPERATION_LABELS"
          :key="op"
          class="batch-action-btn"
          :class="{ 'batch-action-btn--danger': op === 'delete' }"
          @click="executeBatch(op as BatchOperationType)"
        >
          <span class="ba-icon">{{ BATCH_OPERATION_ICONS[op as BatchOperationType] }}</span>
          {{ label }}
        </button>
      </div>

      <!-- 批量标签输入 -->
      <div class="batch-inputs" v-if="selectedCount > 0">
        <input
          v-model="batchTagInput"
          class="batch-input"
          placeholder="标签名（用于添加/移除标签）"
        aria-label="标签名（用于添加/移除标签）" />
        <input
          v-model="batchCategoryInput"
          class="batch-input"
          placeholder="分类名（用于设置分类）"
        aria-label="分类名（用于设置分类）" />
      </div>

      <!-- 删除确认 -->
      <div v-if="batchConfirmDelete" class="batch-confirm">
        <span class="batch-confirm-text">⚠️ 确定要删除 {{ selectedCount }} 个锚点吗？此操作不可撤销。</span>
        <button class="batch-confirm-btn" @click="executeBatch('delete')">确认删除</button>
        <button class="batch-cancel-btn" @click="batchConfirmDelete = false">取消</button>
      </div>

      <!-- 操作结果 -->
      <div v-if="batchResult" class="batch-result" :class="{ 'batch-result--error': batchResult.failureCount > 0 }">
        <span v-if="batchResult.success">✅ 操作成功，共处理 {{ batchResult.successCount }} 个锚点</span>
        <span v-else>⚠️ 部分操作失败：成功 {{ batchResult.successCount }}，失败 {{ batchResult.failureCount }}</span>
        <ul v-if="batchResult.errors.length > 0" class="batch-result-errors">
          <li v-for="(e, i) in batchResult.errors.slice(0, 3)" :key="i">{{ e }}</li>
        </ul>
      </div>
    </div>

    <!-- 年度统计 -->
    <section data-enter class="year-stats" v-if="scale === 'year'">
      <div class="section-label">年度统计</div>
      <div class="year-stats-grid">
        <div class="year-stat-card">
          <span class="year-stat-label">总锚点数</span>
          <strong class="year-stat-value">{{ yearStats.total }}</strong>
        </div>
        <div class="year-stat-card">
          <span class="year-stat-label">已完成</span>
          <strong class="year-stat-value">{{ yearStats.done }}</strong>
        </div>
        <div class="year-stat-card">
          <span class="year-stat-label">完成率</span>
          <strong class="year-stat-value">{{ yearStats.rate }}</strong>
        </div>
      </div>
    </section>

    <!-- 光丝串联 -->
    <section data-enter v-if="scale === 'year' && lightThreadDoneAnchors.length >= 2" class="light-thread-section">
      <div class="section-label">光丝串联 · 已连接 {{ lightThreadDoneAnchors.length }} 个锚点</div>
      <div class="light-thread-container">
        <AnchorLightThread :anchors="scopedAnchors" :width="600" :height="120" />
      </div>
    </section>

    <!-- 待完成 -->
    <section data-enter class="anchor-section" v-if="pending.length > 0">
      <div class="section-label">{{ scaleSectionLabel }}</div>
      <div class="anchor-list">
        <template v-if="scale === 'day'">
          <TransitionGroup name="anchor-drift">
            <div v-for="a in pending" :key="a.id" class="anchor-card hf-press hf-lift" :class="`prio-${a.priority}`">
              <span v-if="batchMode" class="batch-checkbox" @click.stop="anchorBatch.toggleSelection(a.id)" role="checkbox" :aria-checked="anchorBatch.selection.value.selectedIds.has(a.id)" tabindex="0" @keydown.enter.self.prevent.stop="anchorBatch.toggleSelection(a.id)" @keydown.space.self.prevent.stop="anchorBatch.toggleSelection(a.id)">
                <span class="batch-checkbox-mark" v-if="anchorBatch.selection.value.selectedIds.has(a.id)">✓</span>
              </span>
              <span class="anchor-priority-dot" :style="{ background: PRIORITY_COLORS[a.priority] }" />
              <div class="anchor-main" role="button" tabindex="0" :aria-label="'展开或收起 ' + a.text + ' 的关联事项'" :aria-expanded="anchorRelatedOpen(a.id)" @click.stop="toggleRelated(a.id)" @keydown.enter.prevent="toggleRelated(a.id)" @keydown.space.prevent="toggleRelated(a.id)">
                <span class="anchor-text">{{ a.text }}</span>
                <div class="anchor-meta-row">
                  <span class="anchor-priority-label">{{ priorityLabel(a.priority) }}</span>
                  <span class="anchor-drift-badge" v-if="a.driftCount > 0" :title="`已漂移${a.driftCount}次`">自动漂移 {{ a.driftCount }} 次</span>
                </div>
              </div>
              <div class="anchor-actions">
                <button class="anchor-action anchor-action--done" @click.stop="onMarkDone(a.id)">完成</button>
                <button class="anchor-action anchor-action--secondary" @click.stop="anchor.postponeToTomorrow(a.id)">推迟</button>
                <button class="anchor-action anchor-action--secondary" @click.stop="anchor.returnToPool(a.id)">放回池子</button>
                <button class="anchor-action anchor-action--journal" @click.stop="toggleJournal(a.id)">手札</button>
              </div>
              <button aria-label="删除心锚" class="anchor-del" @click.stop="anchor.remove(a.id)"><UiIcon name="close" /></button>
            </div>
          </TransitionGroup>
        </template>
        <template v-else>
          <div v-for="group in groupedPending" :key="group.date" class="anchor-group">
            <div class="anchor-group-title">{{ formatGroupTitle(group.date) }}</div>
            <TransitionGroup name="anchor-drift">
              <div v-for="a in group.items" :key="a.id" class="anchor-card hf-press hf-lift" :class="`prio-${a.priority}`">
                <span v-if="batchMode" class="batch-checkbox" @click.stop="anchorBatch.toggleSelection(a.id)" role="checkbox" :aria-checked="anchorBatch.selection.value.selectedIds.has(a.id)" tabindex="0" @keydown.enter.self.prevent.stop="anchorBatch.toggleSelection(a.id)" @keydown.space.self.prevent.stop="anchorBatch.toggleSelection(a.id)">
                  <span class="batch-checkbox-mark" v-if="anchorBatch.selection.value.selectedIds.has(a.id)">✓</span>
                </span>
                <span class="anchor-priority-dot" :style="{ background: PRIORITY_COLORS[a.priority] }" />
              <div class="anchor-main" role="button" tabindex="0" :aria-label="'展开或收起 ' + a.text + ' 的关联事项'" :aria-expanded="anchorRelatedOpen(a.id)" @click.stop="toggleRelated(a.id)" @keydown.enter.prevent="toggleRelated(a.id)" @keydown.space.prevent="toggleRelated(a.id)">
                <span class="anchor-text">{{ a.text }}</span>
                <div class="anchor-meta-row">
                  <span class="anchor-priority-label">{{ priorityLabel(a.priority) }}</span>
                  <span v-if="a.dueTime" class="anchor-target-time">{{ a.dueTime }}</span>
                  <span class="anchor-drift-badge" v-if="a.driftCount > 0" :title="`已漂移${a.driftCount}次`">自动漂移 {{ a.driftCount }} 次</span>
                </div>
              </div>
              <div class="anchor-actions">
                <button class="anchor-action anchor-action--done" @click.stop="onMarkDone(a.id)">完成</button>
                <button class="anchor-action anchor-action--secondary" @click.stop="anchor.postponeToTomorrow(a.id)">推迟</button>
                <button class="anchor-action anchor-action--secondary" @click.stop="anchor.returnToPool(a.id)">放回池子</button>
                <button class="anchor-action anchor-action--journal" @click.stop="toggleJournal(a.id)">手札</button>
              </div>
                <button aria-label="删除心锚" class="anchor-del" @click.stop="anchor.remove(a.id)"><UiIcon name="close" /></button>
              </div>
            </TransitionGroup>
          </div>
        </template>
      </div>
    </section>

    <!-- 已完成 -->
    <section class="anchor-section done-section" v-if="done.length > 0">
      <div class="section-label">{{ scaleDoneLabel }} · {{ done.length }}</div>
      <div class="anchor-list">
        <template v-if="scale === 'day'">
          <div v-for="a in done" :key="a.id" class="anchor-card done-card hf-press hf-lift">
            <span v-if="batchMode" class="batch-checkbox" @click.stop="anchorBatch.toggleSelection(a.id)" role="checkbox" :aria-checked="anchorBatch.selection.value.selectedIds.has(a.id)" tabindex="0" @keydown.enter.self.prevent.stop="anchorBatch.toggleSelection(a.id)" @keydown.space.self.prevent.stop="anchorBatch.toggleSelection(a.id)">
              <span class="batch-checkbox-mark" v-if="anchorBatch.selection.value.selectedIds.has(a.id)">✓</span>
            </span>
            <span class="anchor-done-mark">⚓</span>
            <div class="anchor-main" role="button" tabindex="0" :aria-label="'展开或收起 ' + a.text + ' 的关联事项'" :aria-expanded="anchorRelatedOpen(a.id)" @click.stop="toggleRelated(a.id)" @keydown.enter.prevent="toggleRelated(a.id)" @keydown.space.prevent="toggleRelated(a.id)">
              <span class="anchor-text done-text">{{ a.text }}</span>
              <div class="anchor-meta-row">
                <span class="anchor-done-time">{{ doneTime(a.doneAt) }} 已锚定</span>
              </div>
            </div>
            <div class="anchor-actions">
              <button class="anchor-action anchor-action--secondary" @click="anchor.markUndone(a.id)">恢复</button>
              <button class="anchor-action anchor-action--secondary" @click="anchor.returnToPool(a.id)">放回池子</button>
              <button class="anchor-action anchor-action--journal" @click.stop="toggleJournal(a.id)">手札</button>
            </div>
            <button aria-label="删除心锚" class="anchor-del" @click.stop="anchor.remove(a.id)"><UiIcon name="close" /></button>
          </div>
        </template>
        <template v-else>
          <div v-for="group in groupedDone" :key="group.date" class="anchor-group">
            <div class="anchor-group-title">{{ formatGroupTitle(group.date) }}</div>
            <div v-for="a in group.items" :key="a.id" class="anchor-card done-card hf-press hf-lift">
              <span v-if="batchMode" class="batch-checkbox" @click.stop="anchorBatch.toggleSelection(a.id)" role="checkbox" :aria-checked="anchorBatch.selection.value.selectedIds.has(a.id)" tabindex="0" @keydown.enter.self.prevent.stop="anchorBatch.toggleSelection(a.id)" @keydown.space.self.prevent.stop="anchorBatch.toggleSelection(a.id)">
                <span class="batch-checkbox-mark" v-if="anchorBatch.selection.value.selectedIds.has(a.id)">✓</span>
              </span>
              <span class="anchor-done-mark">⚓</span>
            <div class="anchor-main" role="button" tabindex="0" :aria-label="'展开或收起 ' + a.text + ' 的关联事项'" :aria-expanded="anchorRelatedOpen(a.id)" @click.stop="toggleRelated(a.id)" @keydown.enter.prevent="toggleRelated(a.id)" @keydown.space.prevent="toggleRelated(a.id)">
              <span class="anchor-text done-text">{{ a.text }}</span>
              <div class="anchor-meta-row">
                <span class="anchor-done-time">{{ groupedDoneTimeLabel(a.doneAt) }}</span>
                <span v-if="a.dueTime" class="anchor-done-due">原定 {{ a.dueTime }}</span>
              </div>
            </div>
            <div class="anchor-actions">
              <button class="anchor-action anchor-action--secondary" @click="anchor.markUndone(a.id)">恢复</button>
              <button class="anchor-action anchor-action--secondary" @click="anchor.returnToPool(a.id)">放回池子</button>
              <button class="anchor-action anchor-action--journal" @click.stop="toggleJournal(a.id)">手札</button>
            </div>
              <button aria-label="删除心锚" class="anchor-del" @click.stop="anchor.remove(a.id)"><UiIcon name="close" /></button>
            </div>
          </div>
        </template>
      </div>
    </section>

    <!-- 手札日记 -->
    <div v-if="selectedJournalAnchorId" class="journal-section">
      <div class="journal-header">
        <span class="journal-label">手札</span>
        <span class="journal-anchor-text">{{ activeJournalAnchorText }}</span>
        <button class="journal-close" @click="selectedJournalAnchorId = null">&times;</button>
      </div>
      <textarea v-model="journalDraft" class="journal-textarea" placeholder="写下与这个锚点相关的思绪…" rows="4" aria-label="写下与这个锚点相关的思绪" ></textarea>
      <div class="journal-location-row">
        <label class="journal-location-label" for="journal-place">关联地点</label>
        <select id="journal-place" v-model="journalLocationId" class="journal-location-select">
          <option value="">不关联</option>
          <option v-for="p in journalPlaces" :key="p.id" :value="p.id">{{ p.name }}{{ p.city ? ` · ${p.city}` : '' }}</option>
        </select>
      </div>
      <div class="journal-actions">
        <button class="journal-save-btn" @click="saveJournal">保存手札</button>
        <span v-if="journalSavedHint" class="journal-saved-hint">{{ journalSavedHint }}</span>
      </div>
    </div>

    <!-- 关联心锚 · 聚类可视化（P18-4） -->
    <section v-if="relatedAnchors.length > 0" data-enter class="related-section">
      <div class="section-label">关联心锚 · 与「{{ relatedAnchorText }}」</div>
      <div class="related-list">
        <div v-for="r in relatedAnchors" :key="r.anchor.id" class="related-card" :class="`prio-${r.anchor.priority}`">
          <span class="anchor-priority-dot" :style="{ background: PRIORITY_COLORS[r.anchor.priority] }" />
          <span class="related-text">{{ r.anchor.text }}</span>
          <span class="related-reason">{{ r.reason }}</span>
        </div>
      </div>
    </section>

    <!-- 空状态 -->
    <EmptyState v-if="scopedAnchors.length === 0" icon="⚓" :title="scalePeriodLabel + '还没有锚点'" hint="可以先在这里放下一件事，再决定何时安放" :glow="true" cta-label="" />

    <!-- 心愿锚 -->
    <WishAnchorPanel />

    <!-- 照片日记（传入有心锚的日期，用于日期强绑定与快速跳转） -->
    <PhotoDiaryPanel :anchor-dates="anchorDatesWithItems" @send-to-journal="onSendPhotoToJournal" />

    <!-- 迹 · 编织（故事束 + 候捕栏，双开关默认关；复用 PhotoEntry 原子） -->
    <TraceWeavePanel />

    <!-- 智能提醒 -->
    <SmartReminderPanel :anchors="anchor.allAnchors.value" />

    <!-- 日历导出 -->
    <CalendarExportPanel :anchors="anchor.allAnchors.value" />

    <!-- 时间流 · 尺度视图（INCR-01 逐日心锚时间流） -->
    <AnchorTimeScalePanel :anchors="anchor.allAnchors.value" />

    <!-- 手札档案 · 日记/复盘/洞见/感恩 + 光丝连接 + 年尺度摘要（anchor/anchor-journal 引擎，INCR-273 补挂载孤儿组件，薄委托化：宿主注入锚点） -->
    <AnchorJournalPanel :anchors="anchor.allAnchors.value" />

    <!-- ============================================================ -->
    <!-- 手札回溯（INCR-378 补挂载孤儿引擎 anchor-journals 查询纯函数 + anchor-journal-templates：那年今日/心情分布/组合检索/书写脚手架，薄委托） -->
    <!-- ============================================================ -->
    <AnchorJournalRetroPanel :journals="retroJournals" />

    <!-- 光丝串联（INCR-412 补挂载孤儿引擎 anchor-threads：锚点间光丝 · 锚点↔留光阁联动 · 完成推进预览 · 锚点池倒入预览，薄委托） -->
    <AnchorThreadsPanel :anchors="anchor.allAnchors.value" />

    <!-- 时令元数据（INCR-256 补挂载孤儿组件：时辰·节气·季节·天气采集） -->
    <ZeitgeistPanel />

    <!-- 隐私锁（复用劳酬同源 usePrivacyLock：跨房间共享会话锁，本地加密不上云；逐日心锚传房间名） -->
    <PrivacyLockPanel module-label="心锚日记" />
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { computed, ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useNow } from '../utils/clock'
import { useMap } from '../modules/map'
import { useAnchor, useAnchorReview, useAnchorBatch, BATCH_OPERATION_LABELS, BATCH_OPERATION_ICONS } from '../modules/anchor'
import type { BatchOperationType } from '../modules/anchor'
import { PRIORITY_COLORS } from '../modules/anchor/types'
import { useDailyAnchorBatch } from '../modules/anchor/use-daily-anchor-batch'
import { useDailyAnchorJournal } from '../modules/anchor/use-daily-anchor-journal'
import { formatGroupTitle } from '../modules/anchor/daily-anchor-date'
import { useDailyAnchorVisuals } from '../modules/anchor/use-daily-anchor-visuals'
import { useDailyAnchorRelated } from '../modules/anchor/use-daily-anchor-related'
import { useDailyAnchorOverview } from '../modules/anchor/use-daily-anchor-overview'
import { useDailyAnchorScope } from '../modules/anchor/use-daily-anchor-scope'
import { useDailyAnchorFeedback } from '../modules/anchor/use-daily-anchor-feedback'
import { useDailyAnchorPool } from '../modules/anchor/use-daily-anchor-pool'
import { useDailyAnchorResonance } from '../modules/anchor/use-daily-anchor-resonance'
import AnchorLightThread from '../components/AnchorLightThread.vue'
import AnchorCelebration from '../components/AnchorCelebration.vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useRoomResonance } from '../modules/room-resonance'
import { useCelebration } from '../modules/anchor/celebration'
import { useAnchorClustering } from '../modules/anchor/anchor-cluster'
import WishAnchorPanel from '../components/WishAnchorPanel.vue'
import PhotoDiaryPanel from '../components/PhotoDiaryPanel.vue'
import TraceWeavePanel from '../components/TraceWeavePanel.vue'
import { usePhotoDiary } from '../modules/anchor/photo-diary'
import SmartReminderPanel from '../components/SmartReminderPanel.vue'
import CalendarExportPanel from '../components/CalendarExportPanel.vue'
import AnchorTimeScalePanel from '../components/AnchorTimeScalePanel.vue'
import AnchorJournalPanel from '../components/AnchorJournalPanel.vue'
import AnchorJournalRetroPanel from '../components/AnchorJournalRetroPanel.vue'
import AnchorThreadsPanel from '../components/AnchorThreadsPanel.vue'
import ZeitgeistPanel from '../components/ZeitgeistPanel.vue'
import PrivacyLockPanel from '../components/PrivacyLockPanel.vue'
import IntentBoundaryHint from '../components/IntentBoundaryHint.vue'
import { readIntentFromQuery } from '../modules/writing-intent'

const { entranceClass } = useViewEntrance()
const route = useRoute()

// 只有从「想写点什么」选了记录一路才显示边界；无参 / 非法参数一律不显示。
const writingIntent = computed(() => {
  const id = readIntentFromQuery(route.query)
  return id === 'record' ? id : null
})
const { places: journalPlaces, load: loadJournalPlaces } = useMap()

const anchor = useAnchor()
const anchorReview = useAnchorReview()
const anchorBatch = useAnchorBatch()
const celebration = useCelebration()
const clustering = useAnchorClustering()

// ---- 完成庆祝 / 照片日期绑定 / 回顾面板（→ composable，逻辑零变化） ----
const {
  onMarkDone,
  anchorDatesWithItems,
  showReview,
  reviewPeriod,
  reviewData,
  reviewPeriods,
} = useDailyAnchorFeedback(anchor, celebration, anchorReview)
onMounted(() => {
  anchor.load(); anchor.driftPending(); emitAnchorResonanceSignal()
  loadJournalPlaces()
  // G1：从地图室「此地的手札」跳入时，按 ?journal=<anchorId> 打开对应手札
  const jid = route.query.journal
  if (typeof jid === 'string' && jid) toggleJournal(jid)
})


// ---- 关联心锚聚类（→ composable，逻辑零变化） ----
const {
  relatedAnchorId,
  relatedAnchors,
  toggleRelated,
  anchorRelatedOpen,
} = useDailyAnchorRelated(anchor, clustering)

// ---- 跨房间共鸣联动（→ composable，逻辑零变化） ----
const resonance = useRoomResonance()
const diary = usePhotoDiary()
const {
  emitAnchorResonanceSignal,
  externalFeed,
  externalClimate,
  roomLabel,
  summarizeClimate,
} = useDailyAnchorResonance(anchor, resonance, diary)


type Scale = 'day' | 'week' | 'month' | 'year'
const scale = ref<Scale>('day')
const scales: { key: Scale; label: string }[] = [{ key: 'day', label: '日' }, { key: 'week', label: '周' }, { key: 'month', label: '月' }, { key: 'year', label: '年' }]


// ---- 深度可视化（标签趋势 + 热力图 → composable，逻辑零变化） ----
const {
  tagTrend,
  tagTrendMax,
  heatCells,
  heatStyle,
} = useDailyAnchorVisuals(anchor, scale)

// ---- 批量管理（原内联状态机 → composable，逻辑零变化） ----
const {
  batchMode,
  batchTagInput,
  batchCategoryInput,
  batchConfirmDelete,
  batchResult,
  selectedCount,
  toggleBatchMode,
  executeBatch,
} = useDailyAnchorBatch(anchor, anchorBatch)

// ---- 手札日记（Journal → composable，逻辑零变化） ----
const {
  retroJournals,
  selectedJournalAnchorId,
  journalDraft,
  journalSavedHint,
  journalLocationId,
  activeJournalAnchorText,
  relatedAnchorText,
  toggleJournal,
  saveJournal,
  onSendPhotoToJournal,
} = useDailyAnchorJournal(
  anchor,
  () => relatedAnchorId.value,
  () => scopedAnchors.value,
)

// ---- 范围锚点 / 年度统计 / 分组（→ composable，逻辑零变化） ----
const {
  scopedAnchors,
  yearStats,
  lightThreadDoneAnchors,
  pending,
  done,
  groupedPending,
  groupedDone,
} = useDailyAnchorScope(anchor, scale)

// ---- 锚点池输入 / 投放 / 优先级标签（→ composable，逻辑零变化） ----
const {
  newText,
  poolItems,
  captureToPool,
  anchorAll,
  placePoolItem,
  priorityLabel,
  quickPresets,
} = useDailyAnchorPool(anchor)

const now = useNow()

// ---- 顶部概览 / 尺度标签 / 完成时刻（→ composable，逻辑零变化） ----
const {
  todayLabel,
  pendingCount,
  currentStreak,
  scalePeriodLabel,
  scaleSectionLabel,
  scaleDoneLabel,
  overviewCards,
  doneTime,
  groupedDoneTimeLabel,
} = useDailyAnchorOverview(anchor, anchorReview, scale, now, poolItems, pending, done)
</script>

<style scoped src="./DailyAnchor.css"></style>