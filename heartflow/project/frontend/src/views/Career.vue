<template>
  <!-- 来源：蓝图内部规格 · 业脉（P20-4 业脉视图 / 职业模拟器、P16-7 技能缺口补充与职业转型推荐），非外部 App 借鉴；借鉴台账（E:/Heartflow/借鉴分析/借鉴落地台账.md）无业脉对应外部 App 映射，L1 标注已补。 -->
  <div :class="entranceClass" ref="entranceRef" class="view-entrance career">
    <!-- 氛围背景层：业脉 - 网络脉络 -->
    <div data-enter class="career-ambient" aria-hidden="true">
      <div class="career-glow career-glow--top"></div>
      <div class="career-glow career-glow--bottom"></div>
      <!-- 网络节点 SVG -->
      <div class="career-network" aria-hidden="true">
        <svg viewBox="0 0 400 800" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" stroke-width="0.5" opacity="0.025">
            <circle cx="200" cy="100" r="3" fill="currentColor" />
            <circle cx="80" cy="250" r="2" fill="currentColor" />
            <circle cx="320" cy="250" r="2" fill="currentColor" />
            <circle cx="200" cy="400" r="2.5" fill="currentColor" />
            <circle cx="60" cy="500" r="2" fill="currentColor" />
            <circle cx="340" cy="500" r="2" fill="currentColor" />
            <circle cx="140" cy="600" r="1.5" fill="currentColor" />
            <circle cx="260" cy="600" r="1.5" fill="currentColor" />
            <circle cx="200" cy="700" r="2" fill="currentColor" />
            <line x1="200" y1="100" x2="80" y2="250" />
            <line x1="200" y1="100" x2="320" y2="250" />
            <line x1="80" y1="250" x2="200" y2="400" />
            <line x1="320" y1="250" x2="200" y2="400" />
            <line x1="200" y1="400" x2="60" y2="500" />
            <line x1="200" y1="400" x2="340" y2="500" />
            <line x1="60" y1="500" x2="140" y2="600" />
            <line x1="340" y1="500" x2="260" y2="600" />
            <line x1="140" y1="600" x2="200" y2="700" />
            <line x1="260" y1="600" x2="200" y2="700" />
          </g>
        </svg>
      </div>
      <!-- 浮动连接点 -->
      <div class="career-node career-node-1"></div>
      <div class="career-node career-node-2"></div>
      <div class="career-node career-node-3"></div>
    </div>

    <!-- 通用氛围光晕 -->
    <div data-enter class="career-atmos" aria-hidden="true">
      <div class="atmos-warm-glow"></div>
      <div class="atmos-work-light"></div>
    </div>

    <!-- Header -->
    <RoomLayout
      class="career-room-header"
      data-enter
      :title="roomData?.name"
      :subtitle="roomData?.description"
    >
      <template #breadcrumb>
        <div class="breadcrumb-row">
          <button class="breadcrumb-link" @click="nav.enterRoom('home-space')">
            <RoomGlyph class="breadcrumb-home-icon" room-id="home-space" fallback="🏠" />
            <span>家</span>
          </button>
          <span class="breadcrumb-sep">›</span>
          <span class="breadcrumb-link current">
            <RoomGlyph class="breadcrumb-icon" room-id="career" :fallback="roomData?.icon" />
            <span>{{ roomData?.name }}</span>
          </span>
        </div>
      </template>
      <template #ornament>
        <div class="career-header-ornament">
          <span class="orn-line"></span>
          <span class="orn-diamond">✦</span>
          <span class="orn-line"></span>
        </div>
      </template>
      <template #meta>
        <p class="career-kicker">从更漏 · 工作日志中生长出的关系网络</p>
      </template>

    <!-- 概览统计 -->
    <section data-enter class="career-section">
      <div class="career-overview">
        <div class="career-overview-stat">
          <span class="cos-value">{{ overview.totalContacts }}</span>
          <span class="cos-label">联系人</span>
        </div>
        <div class="career-overview-stat">
          <span class="cos-value">{{ overview.activeProjects }}</span>
          <span class="cos-label">活跃项目</span>
        </div>
        <div class="career-overview-stat">
          <span class="cos-value">{{ overview.networkScore }}<span class="cos-unit">分</span></span>
          <span class="cos-label">脉动指数</span>
        </div>
      </div>
    </section>

    <!-- 脉络图 -->
    <section data-enter class="career-section">
      <div class="section-label-row">
        <h2 class="section-label">
          <span class="section-label-icon">🕸</span>
          脉络图
        </h2>
      </div>
      <div class="career-network-canvas" ref="networkCanvasContainer">
        <canvas
          ref="canvasEl"
          :width="canvasWidth"
          :height="canvasHeight"
          @mousemove="handleCanvasHover"
          @mouseleave="handleCanvasLeave"
        ></canvas>
      </div>
      <!-- 图例 -->
      <div class="career-legend">
        <div class="career-legend-section">
          <span class="career-legend-title">圈层距离</span>
          <div class="career-legend-items">
            <span v-for="t in TIER_DEFS" :key="t.id" class="career-legend-item">
              <span class="career-legend-dot" :style="{ background: t.color }"></span>
              {{ t.icon }} {{ t.name }}
            </span>
          </div>
        </div>
        <div class="career-legend-section">
          <span class="career-legend-title">连接类型</span>
          <div class="career-legend-items">
            <span v-for="c in CONNECTION_TYPES" :key="c.type" class="career-legend-item">
              <span class="career-legend-line" :style="{ background: c.color, width: c.width * 4 + 'px' }"></span>
              {{ c.label }}
            </span>
          </div>
        </div>
        <div class="career-legend-section">
          <span class="career-legend-title">节点类型</span>
          <div class="career-legend-items">
            <span v-for="nt in NODE_TYPE_DEFS.slice(0, 6)" :key="nt.id" class="career-legend-item">
              <span class="career-legend-dot" :style="{ background: nt.color }"></span>
              {{ nt.icon }} {{ nt.name }}
            </span>
          </div>
          <div class="career-legend-items" style="margin-top: var(--hf-s-xs)">
            <span v-for="nt in NODE_TYPE_DEFS.slice(6)" :key="nt.id" class="career-legend-item">
              <span class="career-legend-dot" :style="{ background: nt.color }"></span>
              {{ nt.icon }} {{ nt.name }}
            </span>
          </div>
        </div>
      </div>
    </section>

    <!-- 人脉分层 -->
    <section data-enter class="career-section">
      <div class="section-label-row">
        <h2 class="section-label">
          <span class="section-label-icon">👥</span>
          人脉分层
        </h2>
        <button class="career-add-btn" @click="openContactForm()" title="添加联系人">＋</button>
      </div>

      <!-- 搜索筛选栏 -->
      <div class="career-search-bar">
        <input
          v-model="searchQuery"
          class="career-search-input"
          type="text"
          placeholder="搜索联系人姓名…"
        aria-label="搜索联系人姓名" />
        <div class="career-tier-filters">
          <button
            class="tier-filter-btn hf-press"
            :class="{ active: activeTierFilter === null }"
            @click="activeTierFilter = null"
          >全部</button>
          <button
            v-for="def in TIER_DEFS"
            :key="def.id"
            class="tier-filter-btn hf-press"
            :class="{ active: activeTierFilter === def.id }"
            :style="{ '--tier-filter-color': def.color }"
            @click="activeTierFilter = activeTierFilter === def.id ? null : def.id"
          >{{ def.name }}</button>
        </div>
      </div>

      <div class="career-tiers">
        <div
          v-for="tier in filteredTiers"
          :key="tier.id"
          class="tier-card"
          :style="{ '--tier-color': tier.color }"
        >
          <div class="tier-header">
            <span class="tier-icon">{{ tier.icon }}</span>
            <span class="tier-name">{{ tier.name }}</span>
            <span class="tier-count">{{ tier.contacts.length }}</span>
          </div>
          <div class="tier-desc">{{ tier.description }}</div>
          <div class="tier-contacts">
            <span
              v-for="contact in tier.contacts"
              :key="contact.id"
              class="tier-contact-tag"
              role="button"
              tabindex="0"
              :aria-label="'编辑联系人 ' + contact.name"
              @click="openContactForm(contact)"
              @keydown.enter.prevent="openContactForm(contact)"
              @keydown.space.prevent="openContactForm(contact)"
            >
              <span class="tier-contact-name">{{ contact.name }}</span>
              <span class="tier-contact-affinity" :style="{ '--affinity-pct': (contact.affinity / 10) * 100 + '%' }"></span>
            </span>
            <EmptyState v-if="tier.contacts.length === 0" icon="" title="暂无记录" :glow="false" cta-label="" />
          </div>
          <div class="tier-affinity-bar" :style="{ '--tier-avg': tier.avgAffinity + '%' }">
            <span class="tier-affinity-label">亲密度均值</span>
            <span class="tier-affinity-val">{{ tier.avgAffinityText }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 合作记录 -->
    <section class="career-section">
      <div class="section-label-row">
        <h2 class="section-label">
          <span class="section-label-icon">🤝</span>
          合作记录
        </h2>
        <button class="career-add-btn" @click="openProjectForm()" title="添加项目">＋</button>
      </div>
      <div class="career-projects">
        <div
          v-for="project in projects"
          :key="project.id"
          class="project-card hf-press hf-lift"
          :style="{ '--project-color': project.color }"
          @click="openProjectForm(project)"
         role="button" tabindex="0" @keydown.enter.self.prevent="openProjectForm(project)" @keydown.space.self.prevent="openProjectForm(project)">
          <div class="project-card-header">
            <span class="project-icon">{{ project.icon }}</span>
            <span class="project-status" :class="project.status">{{ project.statusLabel }}</span>
          </div>
          <h3 class="project-name">{{ project.name }}</h3>
          <p class="project-desc">{{ project.description }}</p>
          <div class="project-meta">
            <span class="project-date">{{ project.date }}</span>
            <span class="project-partners">{{ project.partners }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 技能图谱概览 -->
    <section data-enter class="career-section" v-if="skillSummary">
      <div class="section-label-row">
        <h2 class="section-label">
          <span class="section-label-icon">💻</span>
          技能图谱
        </h2>
      </div>
      <div class="career-overview">
        <div class="career-overview-stat">
          <span class="cos-value">{{ skillSummary.total }}</span>
          <span class="cos-label">技能总数</span>
        </div>
        <div class="career-overview-stat">
          <span class="cos-value">{{ skillSummary.coreCount }}</span>
          <span class="cos-label">核心技能</span>
        </div>
        <div class="career-overview-stat">
          <span class="cos-value">{{ skillSummary.avgScore }}<span class="cos-unit">分</span></span>
          <span class="cos-label">平均熟练度</span>
        </div>
      </div>
    </section>

    <!-- 可视化数据 · 技能雷达 + 职业路径（career/skill-path 引擎，INCR-194） -->
    <section data-enter class="career-section cvp-section">
      <CareerVisualizationPanel :skills="skillList" />
    </section>

    <!-- 职业里程碑 -->
    <section data-enter class="career-section" v-if="milestoneList.length">
      <div class="section-label-row">
        <h2 class="section-label">
          <span class="section-label-icon">🏆</span>
          职业里程碑
        </h2>
        <span class="career-milestone-progress">已达成 {{ achievedMilestoneCount }}/{{ milestoneAll.length }}</span>
      </div>
      <div class="career-timeline-simple">
        <div v-for="m in milestoneList" :key="m.id" class="career-milestone-item">
          <div class="career-milestone-dot" :style="{ background: MILESTONE_TYPE_META[m.type]?.color || '#8a9a7a' }"></div>
          <div class="career-milestone-body">
            <div class="career-milestone-header">
              <span class="career-milestone-icon">{{ MILESTONE_TYPE_META[m.type]?.icon || '📌' }}</span>
              <span class="career-milestone-title">{{ m.title }}</span>
              <span class="career-milestone-date">{{ m.date }}</span>
            </div>
            <p v-if="m.description" class="career-milestone-desc">{{ m.description }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 业脉档案（career·career-analytics：业脉健康/圈层/亲密度/角色/项目状态/洞察，INCR-168） -->
    <section data-enter class="career-section cap-section">
      <CareerArchivePanel :contacts="contacts" :projects="projects" :connections="connections" />
    </section>

    <!-- 职业模拟器 · 行动前先看一步棋（career/career-simulator 引擎，INCR-194） -->
    <section data-enter class="career-section csp-section">
      <CareerSimulatorPanel
        :skills="skillList"
        :contacts="contacts"
        :connections="connections"
        :milestones="milestoneAll"
      />
    </section>

    <!-- 转业 · 转型推荐（career/transition-recommend 引擎：技能·人脉·里程碑综合评估，INCR-227） -->
    <section data-enter class="career-section trp-section">
      <TransitionRecommendPanel
        :contacts="contacts"
        :connections="connections"
        :skills="skillList"
        :milestones="milestoneAll"
      />
    </section>

    <!-- 技能缺口档案 · 缺口分析/学习路线图/里程碑准备度（career/skill-gap-advisor 引擎，INCR-220） -->
    <section data-enter class="career-section sga-section">
      <SkillGapArchivePanel :skills="skillList" :milestones="milestoneAll" />
    </section>

    <!-- 技能缺口可视化 · 缺口热力图/矩阵/路线规划（career/skill-gap-visualization 引擎，INCR-220） -->
    <section data-enter class="career-section sgv-section">
      <SkillGapVisualizationPanel :skills="skillList" :milestones="milestoneAll" />
    </section>

    <!-- 学习路径 · 缺口拆解/路径生成/进度追踪（career/skill-path useLearningPath 引擎，INCR-269 补挂载孤儿组件，薄委托化：宿主注入技能） -->
    <section data-enter class="career-section lpp-section">
      <LearningPathPanel :skills="skillList" />
    </section>

    <!-- 成长闭环（career/career-growth-loop：业脉技能 × 经略目标 × 匠庐作品，默认关） -->
    <section data-enter class="career-section cgl-section">
      <CareerGrowthLoopPanel />
    </section>

    <!-- 影响力分析 · 网络健康度/影响力排行/中心度/传播力（career/skill-path useInfluenceAnalysis 引擎，INCR-232） -->
    <section data-enter class="career-section iap-section">
      <InfluenceAnalysisPanel :contacts="contacts" :connections="connections" />
    </section>

    <!-- 底部铭文 -->
    <footer class="career-colophon">
      <div class="colophon-ornament">
        <span class="orn-line"></span>
        <span class="orn-diamond">✦</span>
        <span class="orn-line"></span>
      </div>
      <p class="colophon-text">脉络所至 · 皆为业途</p>
    </footer>

    <!-- ============================================ -->
    <!-- 联系人表单 Modal -->
    <!-- ============================================ -->
    <Teleport to="body">
      <div v-if="contactFormVisible" class="career-modal-overlay" @click.self="closeContactForm">
        <div class="career-modal" role="dialog" aria-modal="true" :aria-label="editingContactId ? '编辑联系人' : '添加联系人'">
          <div class="career-modal-header">
            <h3 class="career-modal-title">{{ editingContactId ? '编辑联系人' : '添加联系人' }}</h3>
            <button class="career-modal-close" @click="closeContactForm" aria-label="关闭"><UiIcon name="close" /></button>
          </div>
          <div class="career-modal-body hf-stagger">
            <div class="form-group">
              <label class="form-label">姓名</label>
              <input v-model="contactForm.name" class="form-input" type="text" placeholder="联系人姓名" aria-label="联系人姓名" />
            </div>
            <div class="form-group">
              <label class="form-label">角色 / 职位</label>
              <input v-model="contactForm.role" class="form-input" type="text" placeholder="如：前端工程师" aria-label="联系人角色或职位" />
            </div>
            <div class="form-group">
              <label class="form-label">所属圈层</label>
              <div class="form-tier-select">
                <button
                  v-for="def in TIER_DEFS"
                  :key="def.id"
                  class="form-tier-option hf-press"
                  :class="{ selected: contactForm.tier === def.id }"
                  :style="{ '--tier-opt-color': def.color }"
                  @click="contactForm.tier = def.id"
                >
                  <span>{{ def.icon }}</span>
                  <span>{{ def.name }}</span>
                </button>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">节点类型</label>
              <div class="form-tier-select">
                <button
                  v-for="nt in NODE_TYPE_DEFS"
                  :key="nt.id"
                  class="form-tier-option hf-press"
                  :class="{ selected: contactForm.nodeType === nt.id }"
                  :style="{ '--tier-opt-color': nt.color }"
                  @click="contactForm.nodeType = nt.id"
                >
                  <span>{{ nt.icon }}</span>
                  <span>{{ nt.name }}</span>
                </button>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">亲密度 <span class="form-label-hint">{{ contactForm.affinity }} / 10</span></label>
              <input v-model.number="contactForm.affinity" class="form-slider" type="range" min="1" max="10" step="1" aria-label="亲密度" />
              <div class="form-slider-labels">
                <span>疏远</span>
                <span>紧密</span>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">标签 <span class="form-label-hint">用逗号分隔</span></label>
              <input v-model="contactFormTags" class="form-input" type="text" placeholder="如：技术指导, 项目管理" aria-label="联系人标签，逗号分隔" />
            </div>
            <div class="form-group">
              <label class="form-label">备注</label>
              <textarea v-model="contactForm.note" class="form-textarea" rows="3" placeholder="可选备注信息" aria-label="可选备注信息" ></textarea>
            </div>
          </div>
          <div class="career-modal-footer">
            <button class="form-btn form-btn-secondary" @click="closeContactForm">取消</button>
            <button class="form-btn form-btn-primary" @click="saveContactForm" :disabled="!contactForm.name.trim()">保存</button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- ============================================ -->
    <!-- 项目表单 Modal -->
    <!-- ============================================ -->
    <Teleport to="body">
      <div v-if="projectFormVisible" class="career-modal-overlay" @click.self="closeProjectForm">
        <div class="career-modal" role="dialog" aria-modal="true" :aria-label="editingProjectId ? '编辑项目' : '添加项目'">
          <div class="career-modal-header">
            <h3 class="career-modal-title">{{ editingProjectId ? '编辑项目' : '添加项目' }}</h3>
            <button class="career-modal-close" @click="closeProjectForm" aria-label="关闭"><UiIcon name="close" /></button>
          </div>
          <div class="career-modal-body hf-stagger">
            <div class="form-group">
              <label class="form-label">项目名称</label>
              <input v-model="projectForm.name" class="form-input" type="text" placeholder="项目名称" aria-label="项目名称" />
            </div>
            <div class="form-group">
              <label class="form-label">描述</label>
              <textarea v-model="projectForm.description" class="form-textarea" rows="3" placeholder="项目描述" aria-label="项目描述" ></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">状态</label>
              <div class="form-status-select">
                <button
                  v-for="opt in STATUS_OPTIONS"
                  :key="opt.value"
                  class="form-status-option hf-press"
                  :class="{ selected: projectForm.status === opt.value }"
                  @click="projectForm.status = opt.value"
                >{{ opt.label }}</button>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">合作者</label>
              <input v-model="projectForm.partners" class="form-input" type="text" placeholder="如：李工、王组长" aria-label="合作者" />
            </div>
            <div class="form-group">
              <label class="form-label">日期</label>
              <input v-model="projectForm.date" class="form-input" type="text" placeholder="如：2026-07" aria-label="联系日期" />
            </div>
          </div>
          <div class="career-modal-footer">
            <button class="form-btn form-btn-secondary" @click="closeProjectForm">取消</button>
            <button class="form-btn form-btn-primary" @click="saveProjectForm" :disabled="!projectForm.name.trim()">保存</button>
          </div>
        </div>
      </div>
    </Teleport>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import RoomGlyph from '../components/RoomGlyph.vue'
import { computed } from 'vue'
import { getRoom } from '../engine/room-graph'
import { useRoomNavigation } from '../composables/useRoomNavigation'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useCareer } from '../modules/career/career'
// 复用桥接层的真实达成判定（目标日期已过才算达成，不臆造 achieved 字段）
import { isMilestoneAchieved } from '../modules/career/career-bridge'
import { MILESTONE_TYPE_META } from '../modules/career/skill-map'
import { NODE_TYPE_DEFS, STATUS_OPTIONS, TIER_DEFS, CONNECTION_TYPES } from '../modules/career/career-view-data'
import { useCareerFilters } from '../modules/career/use-career-filters'
import { useCareerContactForm } from '../modules/career/use-career-contact-form'
import { useCareerProjectForm } from '../modules/career/use-career-project-form'
import { useCareerNetwork } from '../modules/career/use-career-network'
import { useCareerSkillMap } from '../modules/career/use-career-skill-map'
import RoomLayout from '../components/RoomLayout.vue'
import CareerArchivePanel from '../components/CareerArchivePanel.vue'
import CareerVisualizationPanel from '../components/CareerVisualizationPanel.vue'
import CareerSimulatorPanel from '../components/CareerSimulatorPanel.vue'
import SkillGapArchivePanel from '../components/SkillGapArchivePanel.vue'
import SkillGapVisualizationPanel from '../components/SkillGapVisualizationPanel.vue'
import LearningPathPanel from '../components/LearningPathPanel.vue'
import CareerGrowthLoopPanel from '../components/CareerGrowthLoopPanel.vue'
import TransitionRecommendPanel from '../components/TransitionRecommendPanel.vue'
import InfluenceAnalysisPanel from '../components/InfluenceAnalysisPanel.vue'
import EmptyState from '../components/EmptyState.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const nav = useRoomNavigation()

// ---- room data ----
const roomData = computed(() => getRoom('career'))

// ---- data layer (delegated to modules/career) ----
const career = useCareer()
const contacts = career.contacts
const projects = career.projects
const connections = career.connections
career.load()

// ---- view logic clusters (modules/career/use-career-*.ts) ----
const { searchQuery, activeTierFilter, filteredTiers, overview } = useCareerFilters(contacts, projects)
const {
  contactFormVisible, editingContactId, contactForm, contactFormTags,
  openContactForm, closeContactForm, saveContactForm,
} = useCareerContactForm(contacts)
const {
  projectFormVisible, editingProjectId, projectForm,
  openProjectForm, closeProjectForm, saveProjectForm,
} = useCareerProjectForm(projects)
const {
  canvasEl, networkCanvasContainer, canvasWidth, canvasHeight,
  handleCanvasHover, handleCanvasLeave,
} = useCareerNetwork(contacts, connections)
const { skillList, milestoneAll, milestoneList, skillSummary } = useCareerSkillMap()
// 真实达成统计：只陈述「目标日期已过」这一事实，不做比较/催促/内疚
const achievedMilestoneCount = computed(() => milestoneAll.value.filter(m => isMilestoneAchieved(m)).length)
</script>

<style scoped>
/* =============================================================
   Career Path — 业脉
   Theme Color: rgb(var(--hf-ink-moss-138-154-122-rgb)) | Sage green
   ============================================================= */

/* ---- CSS Variables ---- */
.career {
  --career-accent: rgb(var(--hf-ink-moss-138-154-122-rgb));
  --career-accent-rgb: 138, 154, 122;
  --career-bg: #080a09;
  --career-surface: rgba(32, 38, 30, 0.4);
  --career-surface-hover: rgba(42, 50, 38, 0.5);
  --career-border: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
  --career-border-hover: rgba(138, 154, 122, 0.2);
}

/* ---- Root ---- */
.career {
  position: relative;
  max-width: 860px;
  margin: 0 auto;
  /* 左右/顶部内边距交给 RoomLayout 统一内容区，根仅保留底部浮层避让 */
  padding: 0 0 var(--hf-bottom-safe, 100px);
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-4xl);
  background: transparent;
  overflow: hidden;
}

/* ---- Ambient Background ---- */
.career-ambient {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}

.career-glow {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
}

.career-glow--top {
  top: -15%;
  left: 50%;
  transform: translateX(-50%);
  width: 600px;
  height: 400px;
  background: radial-gradient(ellipse, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.07) 0%, transparent 70%);
}

.career-glow--bottom {
  bottom: -10%;
  right: -10%;
  width: 350px;
  height: 350px;
  background: radial-gradient(circle, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.04) 0%, transparent 65%);
}

/* Network SVG */
.career-network {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 500px;
  height: 100%;
  color: var(--career-accent);
  opacity: 0.5;
}

.career-network svg {
  width: 100%;
  height: 100%;
}

/* Floating nodes */
.career-node {
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--career-accent);
  opacity: 0;
  animation: node-pulse 8s var(--hf-ease-in-out) infinite;
}

.career-node-1 { top: 15%; left: 25%; animation-delay: 0s; }
.career-node-2 { top: 45%; right: 20%; animation-delay: 3s; }
.career-node-3 { top: 70%; left: 30%; animation-delay: 6s; }

@keyframes node-pulse {
  0%, 100% { opacity: 0; transform: scale(0.5); }
  25% { opacity: 0.08; }
  50% { opacity: 0.15; transform: scale(1.5); }
  75% { opacity: 0.06; }
}

/* ---- Atmosphere glow ---- */
.career-atmos {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}

.atmos-warm-glow {
  position: absolute;
  top: -10%;
  left: 10%;
  width: 80%;
  height: 50%;
  background: radial-gradient(
    ellipse at 30% 40%,
    rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06) 0%,
    transparent 60%
  );
  animation: career-breathe 7s var(--hf-ease-in-out) infinite;
}

.atmos-work-light {
  position: absolute;
  bottom: -10%;
  right: 10%;
  width: 50%;
  height: 50%;
  background: radial-gradient(
    ellipse at center,
    rgba(var(--hf-ink-moss-138-154-122-rgb), 0.03) 0%,
    transparent 60%
  );
  animation: career-breathe 9s var(--hf-ease-in-out) infinite 2s;
}

@keyframes career-breathe {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}

/* ---- Header ---- */
.career-room-header {
  text-align: center;
  position: relative;
  z-index: var(--hf-z-raised);
}
.career-room-header :deep(.rh-main) {
  flex-direction: column;
  align-items: center;
  gap: 0;
}
.career-room-header :deep(.rh-titles) {
  align-items: center;
  gap: 0;
}

/* Breadcrumb */
.breadcrumb-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
}

.breadcrumb-link {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  text-decoration: none;
  background: none;
  border: none;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  cursor: pointer;
  font-family: inherit;
  font-size: var(--hf-f-xs);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.breadcrumb-link:hover {
  color: var(--text-primary);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
}

.breadcrumb-link.current {
  color: var(--career-accent, rgb(var(--hf-ink-moss-138-154-122-rgb)));
  cursor: default;
  pointer-events: none;
}

.breadcrumb-home-icon,
.breadcrumb-icon {
  font-size: var(--hf-icon-micro);
  line-height: 1;
}

.breadcrumb-sep {
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-base);
}

.career-header-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-md) 0;
}

.orn-line {
  display: block;
  width: 60px;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25),
    transparent
  );
}

.orn-diamond {
  font-size: var(--hf-f-micro);
  color: var(--career-accent, rgb(var(--hf-ink-moss-138-154-122-rgb)));
  opacity: 0.85;
}

.career-room-header :deep(.rh-title) {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-semibold);
  font-family: var(--font-heading-zh);
  letter-spacing: 3px;
  color: var(--text-primary);
  margin: 0;
}

.career-room-header :deep(.rh-subtitle) {
  font-size: var(--hf-f-base);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: var(--hf-s-sm) 0 var(--hf-s-xs);
  letter-spacing: 1px;
}

.career-kicker {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  margin: 0;
  letter-spacing: 0.5px;
}

/* ---- Section ---- */
.career-section {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- Section label row ---- */
.section-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-lg);
}

.section-label-row .section-label {
  margin-bottom: 0;
}
/* 里程碑真实达成统计：纯事实陈述，视觉上从属于标题 */
.career-milestone-progress {
  font-size: var(--hf-f-sm);
  color: var(--text-muted, rgba(var(--accent-text-rgb), 0.7));
  white-space: nowrap;
}

.section-label {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: 0 0 var(--hf-s-lg);
  letter-spacing: 0.5px;
}

.section-label-icon {
  font-size: var(--hf-icon-sm);
  line-height: 1;
  opacity: 0.7;
}

/* ---- Add button ---- */
.career-add-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--career-border);
  background: var(--career-surface);
  color: var(--career-accent);
  font-size: var(--hf-f-md);
  line-height: 1;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  font-family: inherit;
  padding: 0;
}

.career-add-btn:hover {
  background: var(--career-surface-hover);
  border-color: var(--career-border-hover);
  color: var(--text-primary);
  transform: scale(1.1);
}

/* ---- Search bar ---- */
.career-search-bar {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.career-search-input {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--career-border);
  background: var(--career-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  box-sizing: border-box;
}

.career-search-input::placeholder {
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.career-search-input:focus {
  border-color: var(--career-border-hover);
  background: var(--career-surface-hover);
}

.career-tier-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.tier-filter-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--career-border);
  background: var(--career-surface);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  letter-spacing: 0.3px;
}

.tier-filter-btn:hover {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--career-border-hover);
}

.tier-filter-btn.active {
  color: var(--tier-filter-color, var(--career-accent));
  border-color: var(--tier-filter-color, var(--career-accent));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}

/* ---- Overview Stats ---- */
.career-overview {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
}

.career-overview-stat {
  min-height: 90px;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--career-surface);
  border: 1px solid var(--career-border);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.career-overview-stat:hover {
  background: var(--career-surface-hover);
  border-color: var(--career-border-hover);
}

.cos-value {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  line-height: 1;
}

.cos-unit {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-regular);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.cos-label {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  letter-spacing: 0.5px;
}

/* ---- Network Canvas ---- */
.career-network-canvas {
  position: relative;
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
  border-radius: var(--hf-r-lg);
  overflow: hidden;
  background: rgba(8, 10, 9, 0.3);
  border: 1px solid var(--career-border);
  transition: border-color var(--hf-motion-lg) var(--hf-ease-base);
}

.career-network-canvas:hover {
  border-color: var(--career-border-hover);
}

.career-network-canvas canvas {
  display: block;
  width: 100%;
  height: auto;
}

/* ---- Legend ---- */
.career-legend {
  display: flex;
  gap: var(--hf-s-2xl);
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--career-surface);
  border: 1px solid var(--career-border);
  flex-wrap: wrap;
}

.career-legend-section {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  flex: 1;
  min-width: 180px;
}

.career-legend-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  letter-spacing: 0.5px;
}

.career-legend-items {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.career-legend-item {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.05);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06);
  line-height: 1.4;
}

.career-legend-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.career-legend-line {
  height: 2px;
  border-radius: var(--hf-r-hair);
  flex-shrink: 0;
}

/* ---- Contact Tiers ---- */
.career-tiers {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-md);
}

.tier-card {
  padding: var(--hf-s-xl) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--career-surface);
  border: 1px solid var(--career-border);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  position: relative;
  overflow: hidden;
}

.tier-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--tier-color, var(--career-accent)), transparent);
  opacity: 0.3;
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}

.tier-card:hover {
  background: var(--career-surface-hover);
  border-color: var(--career-border-hover);
  transform: translateY(-2px);
}

.tier-card:hover::before {
  opacity: 0.6;
}

.tier-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.tier-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
  flex-shrink: 0;
}

.tier-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  letter-spacing: 0.5px;
  flex: 1;
}

.tier-count {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-variant-numeric: tabular-nums;
}

.tier-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  line-height: 1.5;
}

.tier-contacts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.tier-contact-tag {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  line-height: 1.4;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  cursor: pointer;
}

.tier-contact-tag:hover {
  color: var(--text-primary);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
}

.tier-contact-name {
  flex-shrink: 0;
}

.tier-contact-affinity {
  display: inline-block;
  width: 28px;
  height: 3px;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  position: relative;
  overflow: hidden;
  flex-shrink: 0;
}

.tier-contact-affinity::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  width: var(--affinity-pct);
  background: var(--career-accent);
  border-radius: var(--hf-r-hair);
}

.tier-affinity-bar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
  padding-top: var(--hf-s-sm);
  border-top: 1px solid var(--career-border);
}

.tier-affinity-label {
  font-size: var(--hf-f-micro);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  letter-spacing: 0.3px;
}

.tier-affinity-val {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-variant-numeric: tabular-nums;
}

/* ---- Projects Grid ---- */
.career-projects {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-md);
}

.project-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--career-surface);
  border: 1px solid var(--career-border);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  position: relative;
  overflow: hidden;
  cursor: pointer;
}

.project-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at 20% 30%,
    rgba(var(--career-accent-rgb), 0.03) 0%,
    transparent 60%
  );
  pointer-events: none;
}

.project-card:hover {
  background: var(--career-surface-hover);
  border-color: var(--career-border-hover);
  transform: translateY(-3px);
}

.project-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.project-icon {
  font-size: var(--hf-icon-lg);
  line-height: 1;
  opacity: 0.7;
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}

.project-card:hover .project-icon {
  opacity: 1;
}

.project-status {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  letter-spacing: 0.5px;
  font-weight: var(--hf-fw-medium);
  flex-shrink: 0;
}

.project-status.active {
  background: rgba(138, 184, 122, 0.15);
  color: var(--w2-project-status-fg, #8ab87a);
}

.project-status.completed {
  background: rgba(var(--success-light-rgb), 0.12);
  color: var(--w2-project-completed-fg, var(--success-light));
}

.project-status.paused {
  background: rgba(138, 154, 168, 0.12);
  color: var(--w2-project-paused-fg, #8a9aa8);
}

.project-status.planning {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.12);
  color: var(--w2-project-planning-fg, #e8c060);
}

.project-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  margin: 0;
  letter-spacing: 0.3px;
}

.project-desc {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.project-meta {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.project-partners {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
}

/* ---- Colophon ---- */
.career-colophon {
  text-align: center;
  position: relative;
  z-index: var(--hf-z-raised);
  margin-top: var(--hf-s-sm);
}

/* ---- Career Milestone Timeline ---- */
.career-timeline-simple {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.career-milestone-item {
  display: flex;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) 0;
  position: relative;
}

.career-milestone-item:not(:last-child)::after {
  content: '';
  position: absolute;
  left: 5px;
  top: var(--hf-s-3xl);
  bottom: -2px;
  width: 1px;
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}

.career-milestone-dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  flex-shrink: 0;
  margin-top: var(--hf-s-xs);
  box-shadow: 0 0 6px rgba(138, 154, 122, 0.15);
}

.career-milestone-body {
  flex: 1;
  min-width: 0;
}

.career-milestone-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.career-milestone-icon {
  font-size: var(--hf-icon-micro);
  flex-shrink: 0;
}

.career-milestone-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}

.career-milestone-date {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  margin-left: auto;
}

.career-milestone-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: var(--hf-s-xs) 0 0;
  line-height: 1.5;
}

.colophon-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-md) 0;
}

.colophon-text {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  letter-spacing: 2px;
  font-style: italic;
  margin: 0;
}

/* ============================================================
   Modal Overlay
   ============================================================ */

.career-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-dialog);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hf-overlay-black-13);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  animation: modal-fade-in var(--hf-motion-md) var(--hf-ease-base);
}

@keyframes modal-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.career-modal {
  width: 90%;
  max-width: 480px;
  max-height: 85vh;
  overflow-y: auto;
  background: #0e110e;
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  border-radius: var(--hf-r-badge);
  box-shadow: var(--hf-shadow-2xl);
  animation: modal-slide-up var(--hf-motion-lg) var(--hf-ease-base);
}

@keyframes modal-slide-up {
  from { opacity: 0; transform: translateY(20px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.career-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hf-s-xl) var(--hf-s-2xl) 0;
}

.career-modal-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  margin: 0;
  letter-spacing: 0.5px;
}

.career-modal-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--career-border);
  background: var(--career-surface);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  font-family: inherit;
  padding: 0;
  line-height: 1;
}

.career-modal-close:hover {
  color: var(--text-primary);
  background: var(--career-surface-hover);
  border-color: var(--career-border-hover);
}

.career-modal-body {
  padding: var(--hf-s-xl) var(--hf-s-2xl);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

.career-modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
  padding: 0 var(--hf-s-2xl) var(--hf-s-xl);
}

/* ---- Form Elements ---- */
.form-group {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.form-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  letter-spacing: 0.3px;
}

.form-label-hint {
  font-weight: var(--hf-fw-regular);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-xs);
}

.form-input {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--career-border);
  background: rgba(8, 10, 9, 0.6);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  box-sizing: border-box;
}

.form-input::placeholder {
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.form-input:focus {
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  background: rgba(12, 16, 12, 0.6);
}

.form-textarea {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--career-border);
  background: rgba(8, 10, 9, 0.6);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  resize: vertical;
  box-sizing: border-box;
  min-height: 60px;
}

.form-textarea::placeholder {
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.form-textarea:focus {
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  background: rgba(12, 16, 12, 0.6);
}

/* ---- Slider ---- */
.form-slider {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 4px;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  outline: none;
  cursor: pointer;
}

.form-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--career-accent);
  border: 2px solid rgba(8, 10, 9, 0.8);
  cursor: pointer;
  transition: transform var(--hf-motion-sm) var(--hf-ease-base);
}

.form-slider::-webkit-slider-thumb:hover {
  transform: scale(1.2);
}

.form-slider::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--career-accent);
  border: 2px solid rgba(8, 10, 9, 0.8);
  cursor: pointer;
}

.form-slider-labels {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-micro);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  margin-top: var(--hf-s-xxs);
}

/* ---- Tier Select (inline buttons) ---- */
.form-tier-select {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.form-tier-option {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--career-border);
  background: rgba(8, 10, 9, 0.6);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.form-tier-option:hover {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--career-border-hover);
}

.form-tier-option.selected {
  color: var(--tier-opt-color, var(--career-accent));
  border-color: var(--tier-opt-color, var(--career-accent));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}

/* ---- Status Select (inline buttons) ---- */
.form-status-select {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.form-status-option {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--career-border);
  background: rgba(8, 10, 9, 0.6);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.form-status-option:hover {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--career-border-hover);
}

.form-status-option.selected {
  color: var(--career-accent);
  border-color: var(--career-accent);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}

/* ---- Form Buttons ---- */
.form-btn {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  border: 1px solid var(--career-border);
  letter-spacing: 0.3px;
}

.form-btn-secondary {
  background: var(--career-surface);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.form-btn-secondary:hover {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  background: var(--career-surface-hover);
  border-color: var(--career-border-hover);
}

.form-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  color: var(--career-accent);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
}

.form-btn-primary:hover:not(:disabled) {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
}

.form-btn-primary:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

/* =============================================================
   Responsive — Tablet ( <= 860px )
   ============================================================= */
@media (max-width: 860px) {
  .career {
    padding: 0 0 var(--hf-bottom-safe, 100px);
    gap: var(--hf-s-3xl);
  }

  .career-tiers {
    gap: var(--hf-s-sm);
  }

  .tier-card {
    padding: var(--hf-s-lg);
  }

  .career-projects {
    gap: var(--hf-s-sm);
  }

  .project-card {
    padding: var(--hf-s-lg);
  }

  .career-room-header :deep(.rh-title) {
    font-size: var(--hf-f-2xl);
  }

  .career-header-ornament {
    gap: var(--hf-s-sm);
  }

  .orn-line {
    width: 40px;
  }

  .career-modal {
    max-width: 420px;
  }
}

/* =============================================================
   Responsive — Mobile ( <= 640px )
   ============================================================= */
@media (max-width: 639px) {
  .career {
    padding: 0 0 var(--hf-bottom-safe, 90px);
    gap: var(--hf-s-2xl);
  }

  .career-room-header {
    padding-top: var(--hf-s-4xl);
  }

  .career-room-header :deep(.rh-title) {
    font-size: var(--hf-f-xl);
    letter-spacing: 2px;
  }

  .career-room-header :deep(.rh-subtitle) {
    font-size: var(--hf-f-xs);
  }

  .career-kicker {
    font-size: var(--hf-f-micro);
  }

  .career-header-ornament {
    gap: var(--hf-s-xs);
  }

  .orn-line {
    width: 28px;
  }

  .orn-diamond {
    font-size: var(--hf-f-micro);
  }

  .breadcrumb-row {
    font-size: var(--hf-f-xs);
  }

  .breadcrumb-link {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xxs) var(--hf-s-xs);
  }

  /* Tiers: single column */
  .career-tiers {
    grid-template-columns: 1fr;
    gap: var(--hf-s-sm);
  }

  .tier-card {
    padding: var(--hf-s-md);
    border-radius: var(--hf-r-md);
  }

  .tier-card:hover {
    transform: none;
  }

  .tier-icon {
    font-size: var(--hf-icon-sm);
  }

  .tier-name {
    font-size: var(--hf-f-sm);
  }

  /* Projects: single column */
  .career-projects {
    grid-template-columns: 1fr;
    gap: var(--hf-s-sm);
  }

  .project-card {
    padding: var(--hf-s-md);
    border-radius: var(--hf-r-md);
  }

  .project-card:hover {
    transform: none;
  }

  .project-icon {
    font-size: var(--hf-icon-md);
  }

  .project-name {
    font-size: var(--hf-f-base);
  }

  .project-desc {
    font-size: var(--hf-f-xs);
  }

  .project-meta {
    font-size: var(--hf-f-micro);
  }

  /* Overview compact */
  .career-overview {
    gap: var(--hf-s-sm);
  }

  .career-overview-stat {
    min-height: 64px;
    padding: var(--hf-s-sm) var(--hf-s-md);
    border-radius: var(--hf-r-md);
    gap: var(--hf-s-xs);
  }

  .cos-value {
    font-size: var(--hf-f-lg);
  }

  .cos-unit {
    font-size: var(--hf-f-sm);
  }

  .cos-label {
    font-size: var(--hf-f-micro);
  }

  /* Colophon */
  .career-colophon {
    margin-top: var(--hf-s-xs);
  }

  .colophon-text {
    font-size: var(--hf-f-xs);
  }

  /* Modal full width on mobile */
  .career-modal {
    width: 95%;
    max-width: 100%;
    border-radius: var(--hf-r-lg);
  }

  .career-modal-header {
    padding: var(--hf-s-lg) var(--hf-s-lg) 0;
  }

  .career-modal-body {
    padding: var(--hf-s-lg) var(--hf-s-lg);
    gap: var(--hf-s-md);
  }

  .career-modal-footer {
    padding: 0 var(--hf-s-lg) var(--hf-s-lg);
  }

  /* Search bar */
  .career-search-input {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-sm) var(--hf-s-md);
  }

  .tier-filter-btn {
    font-size: var(--hf-f-micro);
    padding: var(--hf-s-xs) var(--hf-s-sm);
  }
}

/* ---- 浅底适配（W1 第四批）----
   组件私有色板不随全局令牌翻转 ⇒ 浅底上仍是深底/浅字。
   本块按语义给出浅底档：深底面板底→浅色面板底、浅色文字→深墨、
   强调色→保色相深色、装饰辉光→减弱、边框→深墨弱边框。
   ⚠️ 必须用**后代选择器**（[data-bg="light"] .root）：
      scoped 会给选择器末尾加 [data-v-xxx]，写成裸 [data-bg="light"] {…}
      会编译成 [data-bg="light"][data-v-xxx] ⇒ 永不匹配（<html> 无 data-v）。
   值守恒：仅新增浅底覆写块，深底态取值完全不变。 */
[data-bg="light"] .career {
  --career-bg: rgba(255, 255, 255, 0.55);
  --career-surface: rgba(255, 255, 255, 0.72);
  --career-surface-hover: rgba(255, 255, 255, 0.88);
  --career-accent: #4c5742;
  --career-border: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.10);
  --career-border-hover: rgba(31, 27, 22, 0.22);
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .project-status { --w2-project-status-fg: #3c6b34; }
/* 浅底：三态亮色 2.09/2.53/1.58 ⇒ 压深保色相 5.69/6.75/5.62；深底 fallback 不动 */
[data-bg="light"] .project-status.completed { --w2-project-completed-fg: #2d6b3a; }
[data-bg="light"] .project-status.paused { --w2-project-paused-fg: #52525c; }
[data-bg="light"] .project-status.planning { --w2-project-planning-fg: #7a5916; }
/* 浅底：orn-diamond glyph op0.4 仅 1.89 ⇒ 0.85 抬到 4.82（need3） */
[data-bg="light"] .orn-diamond { opacity: 0.85; }
</style>