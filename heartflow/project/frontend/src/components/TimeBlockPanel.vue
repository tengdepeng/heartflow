<template>
  <section class="tbp" :class="{ 'tbp--focus-mode': anyRunning }" aria-label="更漏 · 时间块日规划">
    <div class="hf-panel-head tbp-head">
      <span class="hf-panel-title tbp-title">🗓 时间块日规划</span>
      <span class="hf-panel-sub tbp-sub">待办排入时间轴 · 轻量自动排程</span>
    </div>

    <!-- 专注屏护横幅（INCR-424）：专注期间常驻顶部，弱化其余规划区，实时计时 -->
    <div v-if="anyRunning" class="tbp-focus-banner">
      <span class="tbp-focus-dot" aria-hidden="true"></span>
      <div class="tbp-focus-info">
        <span class="tbp-focus-kicker">专注中</span>
        <span class="tbp-focus-title">{{ focusBlockTitle }}</span>
      </div>
      <span class="tbp-focus-timer">{{ formatSeconds(focusElapsedSec) }}</span>
      <button
        type="button"
        class="hf-btn tbp-btn--focus-end"
        title="结束专注会话并标记完成"
        @click="endFocusSession"
      >结束</button>
    </div>

    <!-- 视图模式切换：日 / 周 -->
    <div class="tbp-modebar">
      <button
        type="button"
        class="tbp-mode"
        :class="{ 'tbp-mode--active': viewMode === 'day' }"
        @click="viewMode = 'day'"
      >日</button>
      <button
        type="button"
        class="tbp-mode"
        :class="{ 'tbp-mode--active': viewMode === 'week' }"
        @click="viewMode = 'week'"
      >周</button>
    </div>

    <!-- 日期导航（日模式） -->
    <div v-if="viewMode === 'day'" class="tbp-datebar">
      <button aria-label="前一天" type="button" class="tbp-nav" @click="shiftDate(-1)"><UiIcon name="previous" /></button>
      <button type="button" class="tbp-today" @click="goToday">{{ dateLabel }}</button>
      <button aria-label="后一天" type="button" class="tbp-nav" @click="shiftDate(1)"><UiIcon name="next" /></button>
    </div>

    <!-- 周导航（周模式） -->
    <div v-else class="tbp-datebar">
      <button aria-label="上一周" type="button" class="tbp-nav" @click="shiftWeek(-1)"><UiIcon name="previous" /></button>
      <button type="button" class="tbp-today" @click="goThisWeek">本周 · {{ weekRangeLabel }}</button>
      <button aria-label="下一周" type="button" class="tbp-nav" @click="shiftWeek(1)"><UiIcon name="next" /></button>
    </div>

    <!-- 新增待办 -->
    <div class="tbp-add">
      <input v-model="newTitle" class="tbp-input" placeholder="今天要做什么？（如：明天下午3点 写周报 60分钟 !高）" @keyup.enter="addTask" />
      <select v-model="newCategory" class="tbp-select">
        <option v-for="c in categoryOptions" :key="c.key" :value="c.key">{{ c.icon }} {{ c.label }}</option>
      </select>
      <input v-model.number="newEst" type="number" min="5" step="5" class="tbp-input tbp-input--num" title="预估分钟" />
      <button type="button" class="hf-btn hf-btn--primary" :disabled="!newTitle.trim()" @click="addTask">添加</button>
    </div>

    <!-- 待规划池 -->
    <div class="tbp-pool" :class="{ 'tbp-dim': anyRunning }">
      <div class="tbp-pool-head">
        <span>待规划 · {{ unscheduled.length }}</span>
        <button
          type="button"
          class="hf-btn tbp-btn--auto"
          :disabled="unscheduled.length === 0"
          @click="runAutoSchedule"
        >⚡ 自动排程</button>
      </div>

      <div v-if="unscheduled.length" class="tbp-pool-list">
        <div v-for="t in unscheduled" :key="t.id" class="tbp-task" :class="{ 'tbp-task--done': t.done }">
          <span class="tbp-task-icon">{{ WORK_CATEGORY_META[t.category].icon }}</span>
          <span class="tbp-task-title">{{ t.title }}</span>
          <span class="tbp-task-est">{{ t.estimatedMinutes }}′</span>
          <button type="button" class="tbp-task-place" title="排入下一空档" @click="placeTask(t.id)">排入</button>
          <button type="button" class="tbp-task-del" title="删除" @click="tb.removeTask(t.id)"><UiIcon name="close" /></button>
        </div>
      </div>
      <p v-else class="tbp-empty">当天的待办都已排上时间轴，或暂无待办。</p>
      <p v-if="lastScheduled !== null" class="tbp-auto-note">自动排程已放入 {{ lastScheduled }} 个时间块。</p>
    </div>

    <!-- 智能清单自动分组（默认关，纯派生视图，勾选写回原任务） -->
    <SmartListPanel :tasks="dayTasks" :blocks="dayBlocks" :today="activeDate" @toggle="tb.toggleTask" />

    <!-- 时间块模板：复用每日规划 -->
    <div class="tbp-templates" :class="{ 'tbp-dim': anyRunning }">
      <div class="tbp-templates-head">
        <span>模板 · 复用每日规划</span>
        <span v-if="lastTemplateMsg" class="tbp-auto-note">{{ lastTemplateMsg }}</span>
      </div>
      <div class="tbp-template-save">
        <input v-model="tplName" class="tbp-input tbp-input--tpl" placeholder="模板名，如：工作日" />
        <button
          type="button"
          class="hf-btn hf-btn--primary"
          :disabled="!canSaveTemplate"
          @click="saveCurrentAsTemplate"
        >另存当前日为模板</button>
      </div>
      <div v-if="tb.templates.value.length" class="tbp-template-list">
        <div v-for="tpl in tb.templates.value" :key="tpl.id" class="tbp-template">
          <div class="tbp-template-info">
            <span class="tbp-template-name">{{ tpl.name }}</span>
            <span class="tbp-template-meta">{{ tpl.tasks.length }} 任务 · {{ tpl.blocks.length }} 块</span>
          </div>
          <div class="tbp-template-actions">
            <button type="button" class="tbp-template-apply" @click="applyTpl(tpl.id)">套用到今天</button>
            <button type="button" class="tbp-template-del" title="删除模板" @click="tb.removeTemplate(tpl.id)"><UiIcon name="close" /></button>
          </div>
        </div>
      </div>
      <p v-else class="tbp-empty">还没有模板。规划好一天后，点「另存当前日为模板」，之后每天一键套用。</p>
    </div>

    <!-- 当日时间轴（日模式） -->
    <div v-if="viewMode === 'day'" class="tbp-timeline-wrap">
      <div class="tbp-timeline-head">
        <span>当日时间轴</span>
        <span class="tbp-coverage">已排 {{ Math.round(scheduledMin / 60 * 10) / 10 }}h · 覆盖率 {{ Math.round(coverage * 100) }}%</span>
        <span v-if="overlapCount > 0" class="tbp-overlap-note">⚠ {{ overlapCount }} 个时间块重叠</span>
        <button v-if="overlapCount > 0" type="button" class="hf-btn tbp-btn--auto" @click="runResolveConflicts">🧹 消除冲突</button>
      </div>
      <p v-if="lastResolvedMsg" class="tbp-auto-note">{{ lastResolvedMsg }}</p>

      <div class="tbp-timeline" ref="timelineEl" :style="{ height: timelineHeight + 'px' }" @pointerdown="onTimelinePointerDown">
        <!-- 小时网格 -->
        <div
          v-for="g in gridHours"
          :key="g.min"
          class="tbp-gridline"
          :style="{ top: ((g.min - DAY_START) * PX_PER_MIN) + 'px' }"
        >
          <span class="tbp-gridlabel">{{ g.label }}</span>
        </div>

        <!-- 时间块 -->
        <div
          v-for="b in dayBlocks"
          :key="b.id"
          class="tbp-block"
          :class="{ 'tbp-block--done': b.done, 'tbp-block--overlap': overlapIds.has(b.id), 'tbp-block--dragging': dragPreview && dragPreview.id === b.id, 'tbp-block--focusing': isBlockRunning(b) }"
          :style="dragPreview && dragPreview.id === b.id ? blockStyle(dragPreview) : blockStyle(b)"
          @pointerdown="onBlockPointerDown($event, b)"
        >
          <div class="tbp-block-bar" :style="{ background: WORK_CATEGORY_META[b.category].color }"></div>
          <div class="tbp-block-body">
            <div class="tbp-block-row">
              <span class="tbp-block-time">{{ blockTimeLabel(b) }}</span>
              <span v-if="isBlockRunning(b)" class="tbp-block-focus-tag" title="专注会话进行中">专注中</span>
              <span v-if="overlapIds.has(b.id)" class="tbp-block-warn" title="与其他时间块重叠">⚠</span>
              <span class="tbp-block-cat">{{ WORK_CATEGORY_META[b.category].icon }}</span>
            </div>
            <span class="tbp-block-title">{{ b.title }}</span>
            <span v-if="blockFocus(b)" class="tbp-block-focus" :class="focusDeltaClass(blockFocus(b)!)">
              <span class="tbp-block-focus-icon">🎯</span>
              <span class="tbp-block-focus-val">{{ formatSeconds(blockFocus(b)!.actualSec) }}/{{ blockFocus(b)!.plannedMin }}′</span>
              <span class="tbp-block-focus-delta">{{ signed(blockFocus(b)!.deltaMin) }}</span>
            </span>
          </div>
          <span v-if="blockFocus(b)" class="tbp-block-progress" :class="focusDeltaClass(blockFocus(b)!)">
            <span class="tbp-block-progress-fill" :style="{ width: focusBarPct(blockFocus(b)!) + '%' }"></span>
          </span>
          <div class="tbp-block-actions">
            <button
              type="button"
              class="tbp-block-btn tbp-block-btn--focus"
              :class="{ 'tbp-block-btn--focusing': isBlockRunning(b) }"
              :title="isBlockRunning(b) ? '结束专注会话并标记完成' : '开始专注此时间块（计时将绑定此块）'"
              :disabled="b.done || (anyRunning && !isBlockRunning(b))"
              @click="toggleFocus(b)"
            >{{ isBlockRunning(b) ? '■' : '🎯' }}</button>
            <button type="button" class="tbp-block-btn" :title="b.done ? '标记未完成（已移出更漏光仪）' : '标记完成并汇入更漏光仪'" @click="tb.toggleBlock(b.id)">
              {{ b.done ? '↺' : '✓' }}
            </button>
            <button type="button" class="tbp-block-btn" title="前移 15 分钟" @click="tb.moveBlock(b.id, b.startMin - 15)"><UiIcon name="minus" /></button>
            <button type="button" class="tbp-block-btn" title="后移 15 分钟" @click="tb.moveBlock(b.id, b.startMin + 15)"><UiIcon name="plus" /></button>
            <button type="button" class="tbp-block-btn tbp-block-btn--del" title="移除" @click="tb.removeBlock(b.id)"><UiIcon name="close" /></button>
          </div>
          <div class="tbp-block-resize" title="拖拽改变时长" @pointerdown="onResizePointerDown($event, b)"></div>
        </div>

        <p v-if="dayBlocks.length === 0" class="tbp-timeline-empty">时间轴还空着。添加待办后点「自动排程」，或下方手动建块，或在此直接拖拽框选新建时间块。</p>
        <div
          v-if="dragPreview && dragPreview.id === 'new'"
          class="tbp-block tbp-block--create"
          :style="blockStyle(dragPreview)"
        >
          <div class="tbp-block-bar" :style="{ background: WORK_CATEGORY_META[mbCategory].color }"></div>
          <div class="tbp-block-body">
            <span class="tbp-block-title">新块</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 周视图（周模式） -->
    <div v-else class="tbp-week-wrap">
      <div class="tbp-week-head">
        <span>周视图 · 拖拽块改起止 · 跨列改日期 · 底部手柄拉时长 · 空白框选新建</span>
        <span class="tbp-coverage">本周已排 {{ Math.round(weekScheduledMin / 60 * 10) / 10 }}h · 覆盖率 {{ weekCoveragePct }}%</span>
        <span v-if="overlapCount > 0" class="tbp-overlap-note">⚠ {{ overlapCount }} 个时间块重叠</span>
        <button v-if="overlapCount > 0" type="button" class="hf-btn tbp-btn--auto" @click="runResolveConflicts">🧹 消除冲突</button>
      </div>
      <p v-if="lastResolvedMsg" class="tbp-auto-note">{{ lastResolvedMsg }}</p>

      <!-- 周列头：点击切到该日，高亮今天 / 当前选中 -->
      <div class="tbp-week-colheads">
        <button
          v-for="day in weekDays"
          :key="day"
          type="button"
          class="tbp-week-colhead"
          :class="{ 'tbp-week-colhead--today': isToday(day), 'tbp-week-colhead--active': activeDate === day }"
          @click="selectDay(day)"
        >
          <span class="tbp-week-colhead-dow">周{{ weekdayLabel(day) }}</span>
          <span class="tbp-week-colhead-date">{{ day.slice(5) }}</span>
        </button>
      </div>

      <!-- 周网格：7 列，块可拖动改起止 / 跨列改日期 / 底部手柄拉时长；空白处拖拽框选新建（INCR-422） -->
      <div class="tbp-week-grid" ref="weekGridEl" :style="{ height: timelineHeight + 'px' }" @pointerdown="onWeekGridPointerDown">
        <div
          v-for="day in weekDays"
          :key="day"
          class="tbp-week-col"
          :class="{ 'tbp-week-col--today': isToday(day), 'tbp-week-col--active': activeDate === day }"
        >
          <div
            v-for="g in gridHours"
            :key="g.min"
            class="tbp-gridline"
            :style="{ top: ((g.min - DAY_START) * PX_PER_MIN) + 'px' }"
          >
            <span class="tbp-gridlabel">{{ g.label }}</span>
          </div>

          <div
            v-for="b in dayBlocksInWeek(day)"
            :key="b.id"
            class="tbp-block tbp-block--week"
            :class="{ 'tbp-block--done': b.done, 'tbp-block--overlap': overlapIds.has(b.id), 'tbp-block--focusing': isBlockRunning(b) }"
            :style="blockStyle(b)"
            @pointerdown="onBlockPointerDown($event, b)"
          >
            <div class="tbp-block-bar" :style="{ background: WORK_CATEGORY_META[b.category].color }"></div>
            <div class="tbp-block-body">
              <div class="tbp-block-row">
                <span class="tbp-block-time">{{ blockTimeLabel(b) }}</span>
                <span v-if="isBlockRunning(b)" class="tbp-block-focus-tag" title="专注会话进行中">专注中</span>
                <span v-if="overlapIds.has(b.id)" class="tbp-block-warn" title="与其他时间块重叠">⚠</span>
                <span class="tbp-block-cat">{{ WORK_CATEGORY_META[b.category].icon }}</span>
              </div>
              <span class="tbp-block-title">{{ b.title }}</span>
              <span v-if="blockFocus(b)" class="tbp-block-focus" :class="focusDeltaClass(blockFocus(b)!)">
                <span class="tbp-block-focus-icon">🎯</span>
                <span class="tbp-block-focus-val">{{ formatSeconds(blockFocus(b)!.actualSec) }}/{{ blockFocus(b)!.plannedMin }}′</span>
                <span class="tbp-block-focus-delta">{{ signed(blockFocus(b)!.deltaMin) }}</span>
              </span>
            </div>
            <span v-if="blockFocus(b)" class="tbp-block-progress" :class="focusDeltaClass(blockFocus(b)!)">
              <span class="tbp-block-progress-fill" :style="{ width: focusBarPct(blockFocus(b)!) + '%' }"></span>
            </span>
            <div class="tbp-block-resize" title="拖拽改变时长" @pointerdown="onResizePointerDown($event, b)"></div>
            <div class="tbp-block-actions">
              <button
                type="button"
                class="tbp-block-btn tbp-block-btn--focus"
                :class="{ 'tbp-block-btn--focusing': isBlockRunning(b) }"
                :title="isBlockRunning(b) ? '结束专注会话并标记完成' : '开始专注此时间块（计时将绑定此块）'"
                :disabled="b.done || (anyRunning && !isBlockRunning(b))"
                @click="toggleFocus(b)"
              >{{ isBlockRunning(b) ? '■' : '🎯' }}</button>
              <button type="button" class="tbp-block-btn" :title="b.done ? '标记未完成（已移出更漏光仪）' : '标记完成并汇入更漏光仪'" @click="tb.toggleBlock(b.id)">{{ b.done ? '↺' : '✓' }}</button>
              <button type="button" class="tbp-block-btn tbp-block-btn--del" title="移除" @click="tb.removeBlock(b.id)"><UiIcon name="close" /></button>
            </div>
            <div v-if="dragPreview && dragPreview.id === b.id" class="tbp-block-preview">
              周{{ weekdayLabel(dragPreview.date) }} {{ minutesToLabel(dragPreview.startMin) }}·{{ dragPreview.durationMin }}′
            </div>
          </div>

          <div
            v-if="dragPreview && dragPreview.id === 'new' && dragPreview.date === day"
            class="tbp-block tbp-block--week tbp-block--create"
            :style="blockStyle(dragPreview)"
          >
            <div class="tbp-block-bar" :style="{ background: WORK_CATEGORY_META[mbCategory].color }"></div>
            <div class="tbp-block-body">
              <span class="tbp-block-title">新块</span>
            </div>
          </div>
          <p v-if="dayBlocksInWeek(day).length === 0" class="tbp-week-col-empty">·</p>
        </div>
      </div>
    </div>

    <!-- 手动建块 -->
    <div class="tbp-manual" :class="{ 'tbp-dim': anyRunning }">
      <div class="tbp-manual-head">手动建块</div>
      <div class="tbp-manual-row">
        <input v-model="mbStart" class="tbp-input tbp-input--time" placeholder="09:00" />
        <input v-model.number="mbDur" type="number" min="5" step="5" class="tbp-input tbp-input--num" title="时长(分钟)" />
        <select v-model="mbCategory" class="tbp-select">
          <option v-for="c in categoryOptions" :key="c.key" :value="c.key">{{ c.icon }} {{ c.label }}</option>
        </select>
        <input v-model="mbTitle" class="tbp-input" placeholder="标题" @keyup.enter="addManualBlock" />
        <button type="button" class="hf-btn hf-btn--primary" :disabled="!mbTitle.trim()" @click="addManualBlock">建块</button>
      </div>
      <p v-if="mbError" class="tbp-form-error">{{ mbError }}</p>
    </div>

    <!-- 未完成回查 Replan（INCR-530）：未完成且已过期的时间块 → 重排/删除/移入待办池 -->
    <div class="tbp-replan" :class="{ 'tbp-dim': anyRunning }">
      <div class="tbp-replan-head">
        <span class="tbp-replan-title">🔍 未完成回查</span>
        <span class="tbp-replan-sub">
          <template v-if="replanInfo.calm">今日没有未完成的排程</template>
          <template v-else>{{ replanInfo.unfinishedCount }} 块未完成 · 共 {{ replanInfo.unfinishedMin }}′<template v-if="replanInfo.linkedTaskCount"> · {{ replanInfo.linkedTaskCount }} 块关联待办</template></template>
        </span>
      </div>
      <p v-if="replanMsg" class="tbp-replan-msg">{{ replanMsg }}</p>
      <div v-if="!replanInfo.calm" class="tbp-replan-list">
        <div v-for="item in replanItems" :key="item.block.id" class="tbp-replan-item">
          <span class="tbp-replan-time">{{ minutesToLabel(item.block.startMin) }}–{{ minutesToLabel(item.block.startMin + item.block.durationMin) }}</span>
          <span class="tbp-replan-title-cell">{{ item.block.title }}</span>
          <span class="tbp-replan-actions">
            <button type="button" class="hf-btn hf-btn--ghost" title="顺延到明日同一时刻" @click="replanTomorrow(item)">顺延</button>
            <button v-if="item.hasTask" type="button" class="hf-btn hf-btn--ghost" title="移除块并把待办顺延到明日（回到待办池）" @click="replanToPool(item)">待办池</button>
            <button type="button" class="hf-btn hf-btn--danger" title="删除该块" @click="replanDrop(item)">删除</button>
          </span>
        </div>
      </div>
    </div>

    <!-- 计划 vs 实际 复盘报表（INCR-419） -->
    <div class="tbp-report" :class="{ 'tbp-dim': anyRunning }">
      <div class="tbp-report-head">
        <span>📊 计划 vs 实际</span>
        <span class="tbp-report-scope">{{ viewMode === 'week' ? '本周' : '今日' }}</span>
      </div>
      <div class="tbp-report-cards">
        <div class="tbp-report-card">
          <span class="tbp-report-card-val">{{ planActual.plannedMin }}′</span>
          <span class="tbp-report-card-label">计划</span>
        </div>
        <div class="tbp-report-card">
          <span class="tbp-report-card-val">{{ planActual.actualMin }}′</span>
          <span class="tbp-report-card-label">实际</span>
        </div>
        <div class="tbp-report-card">
          <span class="tbp-report-card-val" :class="deltaClass()">{{ signedDelta }}</span>
          <span class="tbp-report-card-label">偏差</span>
        </div>
        <div class="tbp-report-card">
          <span class="tbp-report-card-val">{{ Math.round(planActual.completionRate * 100) }}%</span>
          <span class="tbp-report-card-label">完成率</span>
        </div>
      </div>
      <div class="tbp-report-cats" v-if="planActual.byCategory.length">
        <div v-for="row in planActual.byCategory" :key="row.category" class="tbp-report-cat">
          <span class="tbp-report-cat-name">{{ WORK_CATEGORY_META[row.category].icon }} {{ WORK_CATEGORY_META[row.category].label }}</span>
          <span class="tbp-report-cat-planned">{{ row.plannedMin }}′</span>
          <span class="tbp-report-cat-actual">{{ row.actualMin }}′</span>
          <span class="tbp-report-cat-delta" :class="deltaRowClass(row)">{{ signed(row.deltaMin) }}</span>
        </div>
      </div>
      <p v-else class="tbp-empty">还没有排程可对照。先规划时间块，之后在这里看计划与实际的偏差。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import SmartListPanel from './SmartListPanel.vue'
import {
  useTimeBlock,
  useClepsydra,
  formatSeconds,
  WORK_CATEGORY_META,
  minutesToLabel,
  type WorkCategory,
} from '../modules/clepsydra'
import { DAY_START, PX_PER_MIN, WINDOW_MIN } from '../modules/clepsydra/tbp-window'
import { useTbpView } from '../modules/clepsydra/use-tbp-view'
import { useTbpDay } from '../modules/clepsydra/use-tbp-day'
import { useTbpDrag } from '../modules/clepsydra/use-tbp-drag'
import { useTbpFocus } from '../modules/clepsydra/use-tbp-focus'
import { useTbpReport } from '../modules/clepsydra/use-tbp-report'
import { useTbpReplan } from '../modules/clepsydra/use-tbp-replan'
import { useTbpTasks } from '../modules/clepsydra/use-tbp-tasks'
import { useTbpTemplates } from '../modules/clepsydra/use-tbp-templates'
import { useTbpTimeline } from '../modules/clepsydra/use-tbp-timeline'

const tb = useTimeBlock()
const clepsydra = useClepsydra()

const {
  activeDate,
  viewMode,
  weekDays,
  weekCoveragePct,
  weekScheduledMin,
  weekRangeLabel,
  shiftWeek,
  goThisWeek,
  selectDay,
  weekdayLabel,
  isToday,
  dayBlocksInWeek,
  dateLabel,
  shiftDate,
  goToday,
} = useTbpView(tb)

const {
  dayTasks,
  dayBlocks,
  unscheduled,
  scheduledMin,
  coverage,
  overlapIds,
  overlapCount,
} = useTbpDay(tb, activeDate, WINDOW_MIN)

const {
  runningBlockId,
  anyRunning,
  isBlockRunning,
  toggleFocus,
  focusElapsedSec,
  focusBlockTitle,
  endFocusSession,
} = useTbpFocus(tb, clepsydra)

const {
  planActual,
  blockFocus,
  focusDeltaClass,
  focusBarPct,
  signed,
  signedDelta,
  deltaClass,
  deltaRowClass,
} = useTbpReport(tb, clepsydra, { viewMode, weekDays, activeDate })

const {
  replanItems,
  replanInfo,
  replanMsg,
  replanTomorrow,
  replanDrop,
  replanToPool,
} = useTbpReplan(tb, activeDate)

const {
  newTitle,
  newCategory,
  newEst,
  addTask,
  lastScheduled,
  runAutoSchedule,
  lastResolvedMsg,
  runResolveConflicts,
  mbError,
  mbStart,
  mbDur,
  mbCategory,
  mbTitle,
  placeTask,
  addManualBlock,
} = useTbpTasks(tb, { activeDate, viewMode, weekDays, dayTasks, dayBlocks })

const {
  dragPreview,
  weekGridEl,
  timelineEl,
  onBlockPointerDown,
  onResizePointerDown,
  onTimelinePointerDown,
  onWeekGridPointerDown,
} = useTbpDrag(tb, { viewMode, activeDate, weekDays, mbCategory })

const {
  tplName,
  lastTemplateMsg,
  canSaveTemplate,
  saveCurrentAsTemplate,
  applyTpl,
} = useTbpTemplates(tb, activeDate)

const {
  timelineHeight,
  gridHours,
  blockStyle,
  blockTimeLabel,
} = useTbpTimeline(anyRunning, runningBlockId)

const categoryOptions = (Object.keys(WORK_CATEGORY_META) as WorkCategory[]).map(k => ({
  key: k,
  label: WORK_CATEGORY_META[k].label,
  icon: WORK_CATEGORY_META[k].icon,
  color: WORK_CATEGORY_META[k].color,
}))
</script>

<style scoped>
.tbp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  backdrop-filter: blur(10px);
}
.tbp-head { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.tbp-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); letter-spacing: 1px; color: var(--text-primary); }
.tbp-sub { font-size: var(--hf-f-xs); color: var(--w2-tbp-sub-fg, var(--text-secondary)); }

.tbp-datebar { display: flex; align-items: center; justify-content: center; gap: var(--hf-s-sm); }
.tbp-nav {
  width: 30px; height: 30px; border-radius: var(--hf-r-sm); cursor: pointer; font-size: var(--hf-f-md);
  border: 1px solid rgba(var(--accent-rgb), 0.15); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-secondary);
}
.tbp-nav:hover { background: rgba(var(--accent-rgb), 0.12); color: var(--text-primary); }
.tbp-today {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); cursor: pointer; font-size: var(--hf-f-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15); background: rgba(var(--accent-rgb), 0.08); color: var(--w2-tbp-today-fg, var(--accent));
}
.tbp-today:hover { background: rgba(var(--accent-rgb), 0.16); }

.tbp-add { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.tbp-input, .tbp-select {
  padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); font-size: var(--hf-f-xs); color: var(--text-primary);
  border: 1px solid rgba(var(--accent-rgb), 0.12); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); outline: none;
}
.tbp-input { flex: 1; min-width: 140px; }
.tbp-input--num { flex: 0 0 64px; }
.tbp-input--time { flex: 0 0 72px; }
.tbp-select { flex: 0 0 auto; cursor: pointer; }

.tbp-pool { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.tbp-pool-head { display: flex; align-items: center; justify-content: space-between; font-size: var(--hf-f-xs); color: var(--text-secondary); letter-spacing: 1px; }
.tbp-pool-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.tbp-task {
  display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
}
.tbp-task--done { opacity: 0.5; }
.tbp-task-icon { font-size: var(--hf-icon-sm); }
.tbp-task-title { flex: 1; font-size: var(--hf-f-sm); color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tbp-task-est { font-size: var(--hf-f-xs); color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.tbp-task-place {
  padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); font-size: var(--hf-f-xs); cursor: pointer;
  border: 1px solid rgba(var(--accent-rgb), 0.25); background: rgba(var(--accent-rgb), 0.1); color: var(--accent);
}
.tbp-task-place:hover { background: rgba(var(--accent-rgb), 0.2); }
.tbp-task-del {
  width: 22px; height: 22px; border-radius: var(--hf-r-xs); border: none; background: transparent;
  color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.6); cursor: pointer; font-size: var(--hf-f-sm);
}
.tbp-task-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

.tbp-empty, .tbp-timeline-empty { font-size: var(--hf-f-xs); color: var(--w2-tbp-empty-fg, var(--text-secondary)); text-align: center; padding: var(--hf-s-sm) 0; }
.tbp-auto-note { font-size: var(--hf-f-xs); color: var(--accent); text-align: center; }

.tbp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); font-size: var(--hf-f-xs); cursor: pointer;
  border: 1px solid rgba(var(--accent-rgb), 0.15); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-secondary);
}
.tbp-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.12); color: var(--text-primary); }
.tbp-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.tbp-btn--primary { background: rgba(var(--accent-rgb), 0.14); color: var(--accent); border-color: rgba(var(--accent-rgb), 0.3); }
.tbp-btn--auto { color: var(--accent); border-color: rgba(var(--accent-rgb), 0.3); }

.tbp-timeline-wrap { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.tbp-timeline-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: var(--text-secondary); letter-spacing: 1px; }
.tbp-coverage { color: var(--accent); font-variant-numeric: tabular-nums; }
.tbp-overlap-note { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); font-variant-numeric: tabular-nums; }

.tbp-timeline {
  position: relative; width: 100%;
  border-radius: var(--hf-r-md); overflow: hidden;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
}
.tbp-gridline {
  position: absolute; left: 0; right: 0; height: 0;
  border-top: 1px dashed rgba(var(--accent-rgb), 0.08);
}
.tbp-gridlabel {
  position: absolute; left: 6px; top: 1px; font-size: var(--hf-f-micro); color: var(--w2-tbp-gridlabel-fg, var(--accent-text));
  font-variant-numeric: tabular-nums;
}
.tbp-block {
  position: absolute; left: 46px; right: 8px; display: flex; align-items: stretch; gap: var(--hf-s-xs);
  border-radius:var(--hf-r-sm); padding: var(--hf-s-xxs) var(--hf-s-xs) var(--hf-s-xxs) 0; overflow: hidden; touch-action: none;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07);
}
.tbp-block-bar { width: 4px; border-radius: var(--hf-r-xs); flex-shrink: 0; }
.tbp-block-body { flex: 1; display: flex; flex-direction: column; justify-content: center; min-width: 0; }
.tbp-block-row { display: flex; align-items: center; gap: var(--hf-s-xs); }
.tbp-block-time { font-size: var(--hf-f-micro); color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.tbp-block-cat { font-size: var(--hf-f-xs); }
.tbp-block-title {
  font-size: var(--hf-f-xs); color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.tbp-block-actions { display: flex; flex-direction: column; gap: var(--hf-s-xxs); justify-content: center; }
.tbp-block-btn {
  width: 20px; height: 18px; border-radius: var(--hf-r-xs); border: none; cursor: pointer; font-size: var(--hf-f-xs);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); color: var(--text-secondary);
}
.tbp-block-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); color: var(--text-primary); }
.tbp-block-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.tbp-block-btn--del:hover { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.25); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.tbp-block-btn--focus { color: rgba(var(--accent-rgb), 0.85); }
.tbp-block-btn--focus:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.22); color: var(--accent); }
.tbp-block-btn--focusing { color: rgb(var(--hf-ink-gray-255-255-255-rgb)); background: rgba(var(--accent-rgb), 0.85); }

.tbp-block-focus-tag {
  font-size: var(--hf-f-micro); color: rgb(var(--hf-ink-gray-255-255-255-rgb)); background: rgba(var(--accent-rgb), 0.8);
  padding: 0 var(--hf-s-xs); border-radius: var(--hf-r-xs); flex-shrink: 0; letter-spacing: 0.5px;
}

/* 块侧专注实况徽标（INCR-426）：实际专注/计划 + 偏差色 */
.tbp-block-focus {
  display: inline-flex; align-items: center; gap: var(--hf-s-xxs); margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-micro); line-height: 1.4; font-variant-numeric: tabular-nums;
  padding: 0 var(--hf-s-xs); border-radius: var(--hf-r-xs); flex-shrink: 0; max-width: 100%;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.tbp-block-focus--over { color: #8fc99a; background: rgba(143, 201, 154, 0.16); }
.tbp-block-focus--under { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.16); }
.tbp-block-focus--even { color: var(--accent); background: rgba(var(--accent-rgb), 0.16); }
.tbp-block-focus-icon { font-size: var(--hf-f-micro); line-height: 1; }
.tbp-block-focus-val { font-weight: var(--hf-fw-semibold); }
.tbp-block-focus-delta { font-weight: var(--hf-fw-semibold); }

/* 块顶专注进度条（INCR-426）：实际/计划占比，偏差着色；绝对定位不挤占块内布局 */
.tbp-block-progress {
  position: absolute; left: 0; right: 0; top: 0; height: 3px;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); overflow: hidden;
  border-radius: var(--hf-r-sm) var(--hf-r-sm) 0 0; pointer-events: none;
}
.tbp-block-progress-fill { display: block; height: 100%; transition: width var(--hf-motion-xl) var(--hf-ease-base); }
.tbp-block-focus--over .tbp-block-progress-fill { background: #8fc99a; }
.tbp-block-focus--under .tbp-block-progress-fill { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.tbp-block-focus--even .tbp-block-progress-fill { background: var(--accent); }

.tbp-block--focusing {
  border-color: rgba(var(--accent-rgb), 0.9);
  animation: tbp-focus-pulse 1.6s var(--hf-ease-in-out) infinite;
}
@keyframes tbp-focus-pulse {
  0%, 100% { opacity: 0.82; }
  50% { opacity: 1; }
}

.tbp-manual { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.tbp-manual-head { font-size: var(--hf-f-xs); color: var(--w2-tbp-manual-head-fg, var(--text-secondary)); letter-spacing: 1px; }
.tbp-manual-row { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.tbp-form-error { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

/* INCR-530 · 未完成回查 */
.tbp-replan { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--accent-rgb), 0.12); }
.tbp-replan-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--hf-s-sm); }
.tbp-replan-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-primary); }
.tbp-replan-sub { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.tbp-replan-msg { margin: 0; font-size: var(--hf-f-xs); color: var(--accent); }
.tbp-replan-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.tbp-replan-item { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); }
.tbp-replan-time { flex: 0 0 auto; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.tbp-replan-title-cell { flex: 1; min-width: 0; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tbp-replan-actions { flex: 0 0 auto; display: flex; gap: var(--hf-s-xs); }
.tbp-btn--ghost { background: transparent; color: var(--text-secondary); border-color: rgba(var(--accent-rgb), 0.25); }
.tbp-btn--ghost:hover { background: rgba(var(--accent-rgb), 0.1); color: var(--accent); }
.tbp-btn--danger { background: transparent; color: rgb(var(--hf-ink-warm-196-106-90-rgb)); border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35); }
.tbp-btn--danger:hover { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12); color: var(--danger); }
.tbp-report { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--accent-rgb), 0.12); }
.tbp-report-head { display: flex; align-items: center; justify-content: space-between; font-size: var(--hf-f-sm); color: var(--text-primary); letter-spacing: 1px; }
.tbp-report-scope { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.tbp-report-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm); }
.tbp-report-card { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-sm); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.tbp-report-card-val { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); color: var(--text-primary); font-variant-numeric: tabular-nums; }
.tbp-report-card-label { font-size: var(--hf-f-micro); color: var(--text-secondary); letter-spacing: 1px; }
.tbp-report-val--over { color: #8fc99a; }
.tbp-report-val--under { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.tbp-report-val--even { color: var(--text-secondary); }
.tbp-report-cats { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.tbp-report-cat { display: grid; grid-template-columns: 1fr auto auto auto; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); }
.tbp-report-cat-name { font-size: var(--hf-f-xs); color: var(--text-primary); }
.tbp-report-cat-planned { font-size: var(--hf-f-xs); color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.tbp-report-cat-actual { font-size: var(--hf-f-xs); color: var(--text-primary); font-variant-numeric: tabular-nums; }
.tbp-report-cat-delta { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); font-variant-numeric: tabular-nums; }
.tbp-report-cat-delta--over { color: #8fc99a; }
.tbp-report-cat-delta--under { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.tbp-report-cat-delta--even { color: var(--text-secondary); }

.tbp-templates { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.tbp-templates-head { display: flex; align-items: center; justify-content: space-between; font-size: var(--hf-f-xs); color: var(--text-secondary); letter-spacing: 1px; }
.tbp-template-save { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.tbp-input--tpl { flex: 1; min-width: 140px; }
.tbp-template-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.tbp-template {
  display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
}
.tbp-template-info { display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; }
.tbp-template-name { font-size: var(--hf-f-sm); color: var(--text-primary); }
.tbp-template-meta { font-size: var(--hf-f-micro); color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.tbp-template-actions { display: flex; align-items: center; gap: var(--hf-s-xs); flex-shrink: 0; }
.tbp-template-apply {
  padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); font-size: var(--hf-f-xs); cursor: pointer;
  border: 1px solid rgba(var(--accent-rgb), 0.25); background: rgba(var(--accent-rgb), 0.1); color: var(--accent);
}
.tbp-template-apply:hover { background: rgba(var(--accent-rgb), 0.2); }
.tbp-template-del {
  width: 22px; height: 22px; border-radius: var(--hf-r-xs); border: none; background: transparent;
  color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.6); cursor: pointer; font-size: var(--hf-f-sm);
}
.tbp-template-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

.tbp-modebar { display: flex; gap: var(--hf-s-xs); justify-content: center; }
.tbp-mode {
  padding: var(--hf-s-xs) var(--hf-s-xl); border-radius: var(--hf-r-pill); cursor: pointer; font-size: var(--hf-f-sm); letter-spacing: 1px;
  border: 1px solid rgba(var(--accent-rgb), 0.15); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--w2-tbp-mode-fg, var(--text-secondary));
}
.tbp-mode--active { background: rgba(var(--accent-rgb), 0.16); color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.35); }

.tbp-week-wrap { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.tbp-week-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: var(--text-secondary); letter-spacing: 1px; }
.tbp-week-colheads { display: flex; }
.tbp-week-colhead {
  flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs);
  padding: var(--hf-s-xs) 0; cursor: pointer; font-size: var(--hf-f-xs); color: var(--text-secondary);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); border-right: none; background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
}
.tbp-week-colhead:last-child { border-right: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.tbp-week-colhead--today { color: var(--accent); }
.tbp-week-colhead--active { background: rgba(var(--accent-rgb), 0.14); color: var(--text-primary); }
.tbp-week-colhead-dow { font-weight: var(--hf-fw-semibold); }
.tbp-week-colhead-date { font-size: var(--hf-f-micro); font-variant-numeric: tabular-nums; opacity: 0.8; }

.tbp-week-grid {
  display: flex; width: 100%; border-radius: var(--hf-r-md); overflow: hidden;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
}
.tbp-week-col { position: relative; flex: 1; min-width: 0; border-right: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); }
.tbp-week-col:last-child { border-right: none; }
.tbp-week-col--today { background: rgba(var(--accent-rgb), 0.04); }

.tbp-block--week { left: 3px; right: 3px; cursor: grab; touch-action: none; }
.tbp-block--week:active { cursor: grabbing; }
.tbp-block--overlap {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.85);
  box-shadow: 0 0 0 1px rgba(196, 106, 90, 0.45), 0 0 10px rgba(196, 106, 90, 0.25);
}
.tbp-block-warn { font-size: var(--hf-f-micro); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); margin-left: var(--hf-s-xxs); flex-shrink: 0; }
.tbp-block-resize {
  position: absolute; left: 0; right: 0; bottom: 0; height: 9px; cursor: ns-resize; touch-action: none;
  border-radius: 0 0 var(--hf-r-sm) var(--hf-r-sm); background: linear-gradient(to top, rgba(var(--accent-rgb), 0.45), transparent);
}
.tbp-block--create {
  border-color: rgba(var(--accent-rgb), 0.85);
  border-style: dashed;
  background: rgba(var(--accent-rgb), 0.12);
  pointer-events: none;
}
.tbp-block-preview {
  position: absolute; top: -16px; left: 0; right: 0; font-size: var(--hf-f-micro); text-align: center;
  color: var(--accent); background: rgba(0, 0, 0, 0.65); border-radius: var(--hf-r-xs); padding: var(--hf-s-xxs) 0;
  font-variant-numeric: tabular-nums; pointer-events: none; white-space: nowrap; overflow: hidden;
}
.tbp-week-col-empty { position: absolute; top: 50%; left: 0; right: 0; text-align: center; color: rgba(var(--accent-rgb), 0.22); font-size: var(--hf-f-micro); transform: translateY(-50%); }

/* 专注期间屏护（INCR-424） */
.tbp--focus-mode {
  border-color: rgba(var(--accent-rgb), 0.35);
  box-shadow: 0 0 0 1px rgba(var(--accent-rgb), 0.18), 0 8px 30px rgba(0, 0, 0, 0.35);
  transition: border-color var(--hf-motion-2xl) var(--hf-ease-base), box-shadow var(--hf-motion-2xl) var(--hf-ease-base);
}
/* 规划区弱化：降透明度 + 灰度 + 轻微模糊，并屏蔽交互（屏护） */
.tbp-dim {
  opacity: 0.32;
  filter: grayscale(0.55) blur(0.4px);
  pointer-events: none;
  user-select: none;
  transition: opacity var(--hf-motion-2xl) var(--hf-ease-base), filter var(--hf-motion-2xl) var(--hf-ease-base);
}
.tbp-focus-banner {
  display: flex; align-items: center; gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg); border-radius: var(--hf-r-lg);
  background: rgba(var(--accent-rgb), 0.12);
  border: 1px solid rgba(var(--accent-rgb), 0.4);
  box-shadow: 0 0 18px rgba(var(--accent-rgb), 0.22);
}
.tbp-focus-dot {
  width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0;
  background: var(--accent);
  animation: tbp-focus-dot-pulse 1.4s var(--hf-ease-in-out) infinite;
}
@keyframes tbp-focus-dot-pulse {
  0%, 100% { transform: scale(1); opacity: 0.85; }
  50% { transform: scale(1.25); opacity: 1; }
}
.tbp-focus-info { display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; flex: 1; }
.tbp-focus-kicker { font-size: var(--hf-f-micro); letter-spacing: 2px; color: var(--accent); font-weight: var(--hf-fw-semibold); }
.tbp-focus-title {
  font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--text-primary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.tbp-focus-timer {
  font-size: var(--hf-f-xl); font-weight: var(--hf-fw-bold); color: var(--accent);
  font-variant-numeric: tabular-nums; letter-spacing: 1px; flex-shrink: 0;
}
.tbp-btn--focus-end {
  flex-shrink: 0; color: rgb(var(--hf-ink-gray-255-255-255-rgb));
  background: rgba(var(--accent-rgb), 0.85);
  border-color: rgba(var(--accent-rgb), 0.9);
}
.tbp-btn--focus-end:hover:not(:disabled) { background: var(--accent); }


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .tbp-sub { --w2-tbp-sub-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .tbp-mode { --w2-tbp-mode-fg: rgb(11,7,41); }
[data-bg="light"] .tbp-today { --w2-tbp-today-fg: rgb(22, 13, 83); }
[data-bg="light"] .tbp-empty { --w2-tbp-empty-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .tbp-gridlabel { --w2-tbp-gridlabel-fg: rgba(32, 20, 123, 1.00); }
[data-bg="light"] .tbp-manual-head { --w2-tbp-manual-head-fg: rgba(31, 27, 22, 1.00); }
/* 第61批：accent 变体绕过令牌 ⇒ 补浅底深靛覆写 */
[data-bg="light"] .tbp-mode--active, [data-bg="light"] .tbp-btn--primary, [data-bg="light"] .tbp-coverage { color: rgb(11,7,41); }
/* 第73批：3 个 head 无类 span 继承 --text-secondary α0.85 压 rgb148 仅 4.49 ⇒ α→1.0（深墨全不透明） */
[data-bg="light"] .tbp-pool-head > span:not([class]),
[data-bg="light"] .tbp-templates-head > span:not([class]),
[data-bg="light"] .tbp-timeline-head > span:not([class]) { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); }
</style>
