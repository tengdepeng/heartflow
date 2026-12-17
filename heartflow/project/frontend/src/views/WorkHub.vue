<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance wh">
    <!-- H 批：自动化工坊并入工作中心，顶部 hub-nav 切内嵌视图（FIRST tab 保留显眼入口） -->
    <div class="wh-hub-nav" data-enter>
      <button v-for="v in embeddedViews" :key="v.id" type="button" class="wh-hub-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
        <span class="wh-hub-icon">{{v.icon}}</span><span>{{v.label}}</span>
      </button>
    </div>

    <div v-if="activeEmbedded" class="wh-embedded-panel" data-test="embedded-panel">
      <div class="wh-embedded-bar">
        <button type="button" class="wh-embedded-back" data-test="embedded-back" @click="setEmbedded('')">← 返回工作中心</button>
        <span class="wh-embedded-title">{{ currentEmbedded?.label }}</span>
      </div>
      <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
    </div>

    <!-- 装饰头 -->
    <RoomLayout v-else
      title="工作中心"
      kicker="把工作痕迹也放回自己这里"
      align="center"
      content-first
      data-enter
    >
      <!-- 自动化工坊（隐藏房间父房内链） -->
      <template #actions>
        <button type="button" class="wh-room-link" @click="setEmbedded('automation')">自动化工坊</button>
      </template>

    <!-- 概览卡片 -->
    <div class="overview-cards" :class="{ 'overview-cards--empty': !hasAnyStats }">
      <div class="overview-card">
        <span class="overview-num">{{ marks.length }}</span>
        <span class="overview-label">工痕</span>
      </div>
      <div class="overview-card">
        <span class="overview-num">{{ values.length }}</span>
        <span class="overview-label">劳酬</span>
      </div>
      <div class="overview-card">
        <span class="overview-num">{{ skills.length }}</span>
        <span class="overview-label">技能</span>
      </div>
      <span v-if="!hasAnyStats" class="overview-empty">尚无工作记录 · 从下方记一笔开始</span>
    </div>

    <!-- 统计概览行 -->
    <div class="stats-bar" :class="{ 'stats-bar--empty': !hasAnyStats }">
      <div class="stat-item">
        <span class="stat-num">{{ marks.length }}</span>
        <span class="stat-label">工痕</span>
      </div>
      <div class="stat-item">
        <span class="stat-num">{{ values.length }}</span>
        <span class="stat-label">劳酬</span>
      </div>
      <div class="stat-item">
        <span class="stat-num">{{ skills.length }}</span>
        <span class="stat-label">技能</span>
      </div>
      <div class="stat-item">
        <span class="stat-num">{{ networks.length }}</span>
        <span class="stat-label">业脉</span>
      </div>
    </div>

    <!-- 摸鱼计算机 · 下班倒计时（INCR-489） -->
    <SlackingPanel class="wh-slack" />

    <div class="tabs">
      <button v-for="t in tabs" :key="t.key" :class="['tab',{active:tab===t.key}]" @click="tab=t.key">{{t.icon}} {{t.label}}</button>
    </div>

    <!-- 工痕：身体印记 -->
    <div v-if="tab==='marks'">
      <section>
        <h3>身体印记</h3>
        <!-- 严重程度筛选 -->
        <div class="filter-row">
          <button
            v-for="s in severityOptions"
            :key="s.key"
            :class="['filter-btn',{active:severityFilter===s.key}]"
            @click="severityFilter=s.key"
          >{{ s.label }}</button>
        </div>
        <!-- 按严重程度分组展示 -->
        <div v-if="severityGroups.length > 0">
          <div v-for="sg in severityGroups" :key="sg.key" class="group-section">
            <div class="group-title">
              {{ sg.label }} <span class="group-count">{{ sg.items.length }}</span>
            </div>
            <div class="mark-map">
              <div
                v-for="m in sg.items"
                :key="m.id"
                :class="['mark-card',`sev-${m.severity}`]"
              >
                <span>{{ m.part }}</span>
                <span class="mark-desc">{{ m.desc }}</span>
                <span class="mark-date">{{ fmt(m.at) }}</span>
                <button class="wh-del" @click="removeMark(m.id)" aria-label="删除这条身体印记"><UiIcon name="close" /></button>
              </div>
            </div>
          </div>
        </div>
        <EmptyState
          v-else
          data-enter
          icon="🦴"
          title="还没有身体印记"
          hint="记录工作给身体留下的痕迹，从颈、肩、腰开始"
          :glow="false"
          cta-label=""
        />
        <!-- 添加工痕 -->
        <div class="add-row">
          <input v-model="markForm.part" placeholder="部位（颈/肩/腰…）" aria-label="身体部位" class="wh-input" />
          <input v-model="markForm.desc" placeholder="描述" aria-label="印记描述" class="wh-input" />
          <select v-model="markForm.severity" aria-label="印记严重程度" class="wh-select">
            <option value="mild">轻微</option>
            <option value="moderate">中等</option>
            <option value="severe">严重</option>
          </select>
          <button type="button" @click="addMark" class="hf-btn" aria-label="添加身体印记">+</button>
        </div>
      </section>
    </div>

    <!-- 劳酬：工作价值 -->
    <div v-if="tab==='value'">
      <section>
        <h3>工作价值</h3>
        <!-- 得失统计 -->
        <div class="value-stats">
          <div class="value-stat gain">
            <span class="value-stat-num">+{{ gainCount }}</span>
            <span class="value-stat-label">获得</span>
          </div>
          <div class="value-stat loss">
            <span class="value-stat-num">-{{ lossCount }}</span>
            <span class="value-stat-label">损失</span>
          </div>
          <div class="value-stat" :class="netGain >= 0 ? 'gain' : 'loss'">
            <span class="value-stat-num">{{ netGain >= 0 ? '+' : '' }}{{ netGain }}</span>
            <span class="value-stat-label">净收益</span>
          </div>
        </div>
        <!-- 得失类型筛选 -->
        <div class="filter-row">
          <button
            v-for="o in valueTypeOptions"
            :key="o.key"
            :class="['filter-btn',{active:valueTypeFilter===o.key}]"
            @click="valueTypeFilter=o.key"
          >{{ o.label }}</button>
        </div>
        <!-- 列表 -->
        <div v-if="filteredValues.length > 0">
          <div v-for="v in filteredValues" :key="v.id" class="val-card">
            <span :class="v.type==='gain'?'gain':'loss'">{{ v.type==='gain' ? '+' : '-' }}</span>
            <span>{{ v.text }}</span>
            <button class="wh-del" @click="removeVal(v.id)" aria-label="删除这个价值"><UiIcon name="close" /></button>
          </div>
        </div>
        <EmptyState
          v-else
          data-enter
          icon="⚖️"
          title="还没有工作价值记录"
          hint="在这份工作中你获得了什么、失去了什么？"
          :glow="false"
          cta-label=""
        />
        <!-- 添加劳酬 -->
        <div class="add-row">
          <input v-model="valForm.text" placeholder="这份工作让我学到了/失去了…" aria-label="工作价值内容" class="wh-input" style="flex:2" />
          <select v-model="valForm.type" aria-label="价值类型：获得或损失" class="wh-select">
            <option value="gain">获得</option>
            <option value="loss">损失</option>
          </select>
          <button type="button" @click="addValue" class="hf-btn" aria-label="添加价值">+</button>
        </div>
      </section>
    </div>

    <!-- 匠庐：工作成果 -->
    <div v-if="tab==='works'">
      <section>
        <h3>工作成果</h3>
        <!-- 按年份分组时间线 -->
        <div v-if="workYearGroups.length > 0">
          <div v-for="wg in workYearGroups" :key="wg.year" class="group-section">
            <div class="group-title">
              {{ wg.year }} 年 <span class="group-count">{{ wg.items.length }} 项</span>
            </div>
            <div v-for="w in wg.items" :key="w.id" class="work-card">
              <span>🏆</span>
              <div>
                <strong>{{ w.title }}</strong>
                <p>{{ w.desc }}</p>
              </div>
              <span class="work-date">{{ fmt(w.at) }}</span>
              <button class="wh-del" @click="removeWork(w.id)" aria-label="删除这项成果"><UiIcon name="close" /></button>
            </div>
          </div>
        </div>
        <EmptyState
          v-else
          data-enter
          icon="🏆"
          title="还没有工作成果"
          hint="完成的里程碑、项目、作品都可以记录在这里"
          :glow="false"
          cta-label=""
        />
        <!-- 添加成果 -->
        <div class="add-row">
          <input v-model="workForm.title" placeholder="成果名称" aria-label="工作成果名称" class="wh-input" />
          <input v-model="workForm.desc" placeholder="描述" aria-label="工作成果描述" class="wh-input" />
          <button type="button" @click="addWork" class="hf-btn" aria-label="添加成果">+</button>
        </div>
      </section>
    </div>

    <!-- 业脉：职业关系 -->
    <div v-if="tab==='network'">
      <section>
        <h3>职业关系</h3>
        <!-- 关系摘要 -->
        <div class="net-summary">
          <div v-for="rg in roleGroups" :key="rg.role" class="net-summary-item">
            <span class="net-summary-icon">{{ roleIcon(rg.role) }}</span>
            <span class="net-summary-label">{{ roleLabel(rg.role) }}</span>
            <span class="net-summary-count">{{ rg.items.length }}</span>
          </div>
        </div>
        <!-- 按角色分组展示 -->
        <div v-if="roleGroups.length > 0">
          <div v-for="rg in roleGroups" :key="rg.role" class="group-section">
            <div class="group-title">
              {{ roleIcon(rg.role) }} {{ roleLabel(rg.role) }} <span class="group-count">{{ rg.items.length }}</span>
            </div>
            <div v-for="n in rg.items" :key="n.id" :class="['net-card',`role-${n.role}`]">
              {{ roleIcon(n.role) }} {{ n.name }} · {{ roleLabel(n.role) }}
              <button class="wh-del" @click="removeNet(n.id)" aria-label="删除这段关系"><UiIcon name="close" /></button>
            </div>
          </div>
        </div>
        <EmptyState
          v-else
          data-enter
          icon="🔗"
          title="还没有职业关系"
          hint="导师、同事、上级、客户——记录你的职业网络"
          :glow="false"
          cta-label=""
        />
        <!-- 添加业脉 -->
        <div class="add-row">
          <input v-model="netForm.name" placeholder="姓名" aria-label="职业关系联系人姓名" class="wh-input" />
          <select v-model="netForm.role" aria-label="职业关系角色" class="wh-select">
            <option value="mentor">导师</option>
            <option value="peer">同事</option>
            <option value="boss">上级</option>
            <option value="client">客户</option>
          </select>
          <button type="button" @click="addNet" class="hf-btn" aria-label="添加关系">+</button>
        </div>
      </section>
    </div>

    <!-- 行囊：技能与工具 -->
    <div v-if="tab==='skills'">
      <section>
        <h3>技能与工具</h3>
        <!-- 按熟练度等级分组 -->
        <div v-if="levelGroups.length > 0">
          <div v-for="lg in levelGroups" :key="lg.level" class="group-section">
            <div class="group-title">
              {{ lg.label }} <span class="group-count">{{ lg.items.length }}</span>
            </div>
            <div v-for="s in lg.items" :key="s.id" class="skill-row">
              <span class="skill-dots">{{ '●'.repeat(s.level) }}{{ '○'.repeat(3 - s.level) }}</span>
              <span>{{ s.name }}</span>
              <button class="wh-del" @click="removeSkill(s.id)" aria-label="删除这项技能"><UiIcon name="close" /></button>
            </div>
          </div>
        </div>
        <EmptyState
          v-else
          data-enter
          icon="🎒"
          title="还没有技能记录"
          hint="记录你掌握的技能和工具，见证能力的成长"
          :glow="false"
          cta-label=""
        />
        <!-- 添加行囊 -->
        <div class="add-row">
          <input v-model="skillForm.name" placeholder="技能/工具名" aria-label="技能或工具名称" class="wh-input" />
          <select v-model="skillForm.level" aria-label="技能熟练程度" class="wh-select">
            <option value="3">熟练</option>
            <option value="2">掌握</option>
            <option value="1">学习中</option>
          </select>
          <button type="button" @click="addSkill" class="hf-btn" aria-label="添加技能">+</button>
        </div>
      </section>
    </div>

    <!-- 息壤：工作中的间歇 -->
    <div v-if="tab==='breaks'">
      <section>
        <h3>工作中的间歇</h3>
        <!-- 按类型分组 -->
        <div v-if="breakTypeGroups.length > 0">
          <div v-for="bg in breakTypeGroups" :key="bg.type" class="group-section">
            <div class="group-title">
              {{ breakTypeLabel(bg.type) }} <span class="group-count">{{ bg.items.length }}</span>
            </div>
            <div v-for="b in bg.items" :key="b.id" class="break-card">
              <span>☕</span>
              <span>{{ b.text }}</span>
              <span class="break-date">{{ fmt(b.at) }}</span>
              <button class="wh-del" @click="removeBreak(b.id)" aria-label="删除这次间歇"><UiIcon name="close" /></button>
            </div>
          </div>
        </div>
        <EmptyState
          v-else
          data-enter
          icon="☕"
          title="还没有间歇记录"
          hint="午休、茶歇、摸鱼、年假——工作间隙也是生活的一部分"
          :glow="false"
          cta-label=""
        />
        <!-- 添加息壤 -->
        <div class="add-row">
          <input v-model="breakForm.text" placeholder="午休/茶歇/摸鱼/年假…" aria-label="间歇说明" class="wh-input" />
          <select v-model="breakForm.type" aria-label="间歇类型" class="wh-select">
            <option value="lunch">午休</option>
            <option value="tea">茶歇</option>
            <option value="slack">摸鱼</option>
            <option value="vacation">年假</option>
            <option value="other">其他</option>
          </select>
          <button type="button" @click="addBreak" class="hf-btn" aria-label="添加间歇">+</button>
        </div>
      </section>
    </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getKV, setKV } from '../engine/storage/kv'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useWorkHub } from '../modules/workhub'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import SlackingPanel from '../components/SlackingPanel.vue'
import {
  tabs, severityOptions, valueTypeOptions, roleIcon, roleLabel, breakTypeLabel,
} from '../modules/workhub/workhub-meta'
import { useWorkHubCrud } from '../modules/workhub/use-workhub-crud'

const { entranceRef, entranceClass } = useViewEntrance()

// H 批：原 /automation 并入本房间为内嵌视图（自动化工坊是独立产品价值，入口保留在 hub-nav 首位）
const route = useRoute()
const router = useRouter()
const EMBEDDED_KEY = 'hf:workhub:active-view'
const embeddedViews = [
  { id: 'automation', label: '自动化工坊', icon: '🪢', comp: defineAsyncComponent(() => import('./AutomationWorkshop.vue')) },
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
const tab = ref('marks')

const wh = useWorkHub()
const {
  fmt,
  marks, markForm, severityFilter, severityGroups, addMark, removeMark,
  values, valForm, gainCount, lossCount, netGain, valueTypeFilter, filteredValues, addValue, removeVal,
  workForm, workYearGroups, addWork, removeWork,
  networks, netForm, roleGroups, addNet, removeNet,
  skills, skillForm, levelGroups, addSkill, removeSkill,
  breakForm, breakTypeGroups, addBreak, removeBreak,
} = useWorkHubCrud(wh)
// 手机端把 0 值卡降为一行引导；桌面仍显示原始统计，数据口径不变
const hasAnyStats = computed(() =>
  marks.value.length > 0 || values.value.length > 0 || skills.value.length > 0,
)
</script>



<style scoped>
/* ============================================
   深夜食堂 · 暖琥珀
   WorkHub 工作中心
   ============================================ */

.wh {
  max-width: 520px;
  margin: 0 auto;
  padding: 0 0 var(--hf-bottom-safe, 80px);
  min-height: 100%;
  background: transparent;
  color: var(--text-high);
}

/* 桌面宽屏试点：窄屏保持 520px 原值，仅宽屏放宽 */
@media (min-width: 1024px) {
  .wh { max-width: var(--hf-content-width-wide, 860px); }
}

/* ---- 概览卡片 ---- */
.overview-cards {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.overview-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  transition: all var(--hf-motion-lg);
}
.overview-card:hover {
  background: var(--bg-card-hover);
  border-color: rgba(var(--accent-rgb), 0.22);
}
.overview-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
}
.overview-label {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  margin-top: var(--hf-s-xxs);
}
.overview-empty { display: none; }

/* ---- 统计概览行 ---- */
.stats-bar {
  display: flex;
  justify-content: space-around;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.45);
  border: 1px solid rgba(var(--accent-rgb), 0.10);
}
.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
}
.stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
}
.stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
}

/* ---- 房间内链按钮（隐藏房间入口） ---- */
.wh-room-link {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: transparent;
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
.wh-room-link:hover {
  background: rgba(var(--accent-rgb), 0.1);
  border-color: rgba(var(--accent-rgb), 0.35);
}

/* ---- 选项卡 ---- */
.tabs {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-xl);
  flex-wrap: wrap;
  justify-content: center;
}
.tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.10);
  background: transparent;
  color: var(--text-low);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md);
}
.tab:hover {
  color: var(--text-bright);
  border-color: rgba(var(--accent-rgb), 0.2);
}
.tab.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.28);
  color: var(--accent-text);
}

/* ---- 区块通用 ---- */
section { margin-bottom: var(--hf-s-xl); }
section h3 {
  font-size: var(--hf-f-base);
  color: rgba(var(--text-primary-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  font-weight: var(--hf-fw-medium);
}

/* ---- 筛选按钮行 ---- */
.filter-row {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.filter-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.10);
  background: transparent;
  color: var(--text-low);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.filter-btn:hover {
  color: rgba(var(--text-primary-rgb), 0.65);
  border-color: rgba(var(--accent-rgb), 0.18);
}
.filter-btn.active {
  background: rgba(var(--accent-rgb), 0.10);
  border-color: rgba(var(--accent-rgb), 0.22);
  color: var(--accent-text);
}

/* ---- 分组区块 ---- */
.group-section { margin-bottom: var(--hf-s-md); }
.group-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary);
  margin-bottom: var(--hf-s-xs);
  padding-left: var(--hf-s-xxs);
}
.group-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-left: var(--hf-s-xs);
}

/* ---- 输入与按钮 ---- */
.add-row {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.wh-input {
  flex: 1;
  min-width: 80px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.wh-input:focus { border-color: rgba(var(--accent-rgb), 0.35); }
.wh-input::placeholder { color: rgba(var(--text-primary-rgb), 0.25); }

.wh-select {
  padding: var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.wh-select:focus { border-color: rgba(var(--accent-rgb), 0.35); }

.wh-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
.wh-btn:hover {
  background: rgba(var(--accent-rgb), 0.15);
  border-color: rgba(var(--accent-rgb), 0.35);
}

.wh-del {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.15);
  cursor: pointer;
  opacity: 0;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-md);
}
*:hover > .wh-del { opacity: 1; }
.wh-del:hover { color: #e06c6c; }

/* ---- 卡片通用 ---- */
.mark-card,
.val-card,
.work-card,
.net-card,
.skill-row,
.break-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  transition: all var(--hf-motion-md);
}
.mark-card:hover,
.val-card:hover,
.work-card:hover,
.net-card:hover,
.skill-row:hover,
.break-card:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.65);
  border-color: rgba(var(--accent-rgb), 0.14);
}

.mark-desc { flex: 1; color: var(--text-secondary); }
.mark-date { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.work-card strong { font-size: var(--hf-f-sm); display: block; }
.work-card p { font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.45); margin: var(--hf-s-xxs) 0 0; }
.work-date { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.break-date { font-size: var(--hf-f-xs); color: var(--text-secondary); margin-left: auto; }
.skill-dots { letter-spacing: 2px; color: var(--accent); }
.gain { color: var(--success); }
.loss { color: #d98c7a; }

/* ---- 劳酬得失统计 ---- */
.value-stats {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.value-stat {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.value-stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
}
.value-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
}

/* ---- 业脉关系摘要 ---- */
.net-summary {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
  flex-wrap: wrap;
}
.net-summary-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  font-size: var(--hf-f-xs);
}
.net-summary-icon { font-size: var(--hf-icon-micro); }
.net-summary-label { color: var(--text-secondary); }
.net-summary-count {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
}

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

@media (max-width: 860px) {
  .wh { padding: 0 0 var(--hf-s-6xl); }
  .overview-cards { gap: var(--hf-s-xs); }
  .overview-card { min-width: 0; }
  .tabs { overflow-x: auto; flex-wrap: nowrap; justify-content: flex-start; -webkit-overflow-scrolling: touch; }
  .tabs::-webkit-scrollbar { display: none; }
}

@media (max-width: 639px) {
  .wh { padding: 0 0 var(--hf-s-5xl); }
  .overview-cards { flex-direction: column; gap: var(--hf-s-xs); }
  .overview-cards--empty .overview-card { display: none; }
  .overview-empty {
    display: block;
    width: 100%;
    text-align: center;
    font-size: var(--hf-f-xs);
    color: var(--accent-text);
  }
  /* 0 值时重复统计行与引导文案矛盾，手机端一并隐藏（桌面保留原始数据） */
  .stats-bar--empty { display: none; }
  /* 手机端把核心行动（摸鱼计算机）提到所有统计卡之前，首屏即可见 */
  .wh :deep(.wh-slack) { order: -1; }
  .tab { font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-sm); }
  .add-row { flex-direction: column; }
  .add-row .wh-btn { width: 100%; }
  .add-row .wh-input { width: 100%; }
  .add-row .wh-select { width: 100%; }
}

/* ---- 空状态（已迁共享 EmptyState，原 .wh-empty/.wh-empty-icon/.wh-empty-title/.wh-empty-hint 死 CSS 删除） ---- */
/* W2 E�stat-label -pa� rgb(156,155,154)� �0.6 � 2.97 � �
 */
[data-bg="light"] .stat-label { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.95); }

/* H 批：内嵌视图 hub-nav + embedded-panel */
.wh-hub-nav { display: flex; justify-content: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); flex-wrap: wrap; }
.wh-hub-btn { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); border: 1px solid rgba(var(--accent-rgb), 0.1); color: rgba(var(--accent-text-rgb), 0.85); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.wh-hub-btn:hover { border-color: rgba(var(--accent-rgb), 0.25); color: var(--accent-text); }
.wh-hub-btn.is-on { color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.12); }
.wh-hub-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.wh-hub-icon { font-size: var(--hf-icon-sm); }
.wh-embedded-panel { padding: var(--hf-s-lg) var(--hf-s-xl); margin: var(--hf-s-md) 0; border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.12); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); min-height: 320px; }
.wh-embedded-bar { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.wh-embedded-back { padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); color: var(--accent-text); font: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.wh-embedded-back:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.wh-embedded-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>