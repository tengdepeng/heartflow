<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance kt">
    <!-- 氛围背景层：经略阁 · 知识星轨 -->
    <div class="kt-ambient" aria-hidden="true">
      <div class="kt-glow kt-glow--top"></div>
      <div class="kt-glow kt-glow--bot"></div>
      <!-- 经略阁 SVG 装饰 -->
      <div class="kt-svg-decor" aria-hidden="true">
        <svg viewBox="0 0 600 800" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="ktCoreGlow" cx="50%" cy="35%" r="50%">
              <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.05"/>
              <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
            </radialGradient>
            <filter id="ktStarGlow">
              <feGaussianBlur stdDeviation="1.2" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            <linearGradient id="ktTowerGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.04"/>
              <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
            </linearGradient>
          </defs>

          <!-- 中心光晕 -->
          <circle cx="300" cy="240" r="250" fill="url(#ktCoreGlow)"/>

          <!-- 星座连线 -->
          <g opacity="0.03" stroke="var(--accent)" stroke-width="0.3" class="kt-constellation">
            <line x1="80" y1="120" x2="180" y2="200"/>
            <line x1="180" y1="200" x2="120" y2="320"/>
            <line x1="120" y1="320" x2="200" y2="450"/>
            <line x1="520" y1="130" x2="420" y2="210"/>
            <line x1="420" y1="210" x2="480" y2="330"/>
            <line x1="480" y1="330" x2="400" y2="460"/>
            <line x1="300" y1="80" x2="380" y2="170"/>
            <line x1="300" y1="80" x2="220" y2="170"/>
            <line x1="380" y1="170" x2="420" y2="210"/>
            <line x1="220" y1="170" x2="180" y2="200"/>
          </g>

          <!-- 星空节点 -->
          <g fill="var(--accent)" opacity="0.05" filter="url(#ktStarGlow)" class="kt-stars">
            <circle cx="80" cy="120" r="2" class="kt-star kt-star--1"/>
            <circle cx="180" cy="200" r="1.8" class="kt-star kt-star--2"/>
            <circle cx="120" cy="320" r="1.5" class="kt-star kt-star--3"/>
            <circle cx="200" cy="450" r="2.2" class="kt-star kt-star--4"/>
            <circle cx="520" cy="130" r="1.8" class="kt-star kt-star--5"/>
            <circle cx="420" cy="210" r="2" class="kt-star kt-star--6"/>
            <circle cx="480" cy="330" r="1.5" class="kt-star kt-star--7"/>
            <circle cx="400" cy="460" r="1.8" class="kt-star kt-star--8"/>
            <circle cx="300" cy="80" r="2.5" class="kt-star kt-star--9"/>
            <circle cx="380" cy="170" r="1.3" class="kt-star kt-star--10"/>
            <circle cx="220" cy="170" r="1.3" class="kt-star kt-star--11"/>
            <circle cx="100" cy="550" r="1.8" class="kt-star kt-star--12"/>
            <circle cx="500" cy="580" r="1.5" class="kt-star kt-star--13"/>
            <circle cx="300" cy="620" r="1.6" class="kt-star kt-star--14"/>
          </g>

          <!-- 知识轨道环 -->
          <g opacity="0.03" stroke="var(--accent)" stroke-width="0.4" fill="none" class="kt-orbits">
            <ellipse cx="300" cy="240" rx="140" ry="30">
              <animate attributeName="ry" values="28;32;28" dur="8s" repeatCount="indefinite"/>
            </ellipse>
            <ellipse cx="300" cy="240" rx="180" ry="40" stroke-dasharray="3,6">
              <animate attributeName="ry" values="38;42;38" dur="10s" repeatCount="indefinite"/>
              <animate attributeName="stroke-dashoffset" from="0" to="-18" dur="7s" repeatCount="indefinite"/>
            </ellipse>
            <ellipse cx="300" cy="240" rx="220" ry="55" stroke-dasharray="2,8">
              <animate attributeName="ry" values="53;57;53" dur="9s" repeatCount="indefinite"/>
            </ellipse>
          </g>

          <!-- 高塔轮廓 -->
          <g opacity="0.03" stroke="var(--accent)" stroke-width="0.5" fill="none" class="kt-tower-outline">
            <rect x="270" y="100" width="60" height="180" rx="4"/>
            <line x1="270" y1="140" x2="330" y2="140"/>
            <line x1="270" y1="180" x2="330" y2="180"/>
            <line x1="270" y1="220" x2="330" y2="220"/>
            <!-- 塔尖 -->
            <polygon points="300,70 280,100 320,100"/>
            <!-- 塔基 -->
            <rect x="250" y="275" width="100" height="12" rx="2"/>
          </g>

          <!-- 底部书页装饰 -->
          <g opacity="0.03" stroke="var(--accent)" stroke-width="0.4" fill="none" class="kt-books">
            <rect x="140" y="660" width="40" height="6" rx="1"/>
            <rect x="145" y="654" width="38" height="6" rx="1"/>
            <rect x="420" y="670" width="36" height="5" rx="1"/>
            <rect x="425" y="665" width="34" height="5" rx="1"/>
          </g>

          <!-- 灵感碎片漂浮 -->
          <g fill="var(--accent)" opacity="0.04" class="kt-inspiration-shards">
            <rect x="340" y="140" width="4" height="4" rx="0.5" class="kt-shard kt-shard--1" transform="rotate(15 342 142)"/>
            <rect x="250" y="260" width="3" height="3" rx="0.5" class="kt-shard kt-shard--2" transform="rotate(-20 251 261)"/>
            <rect x="360" y="300" width="4" height="4" rx="0.5" class="kt-shard kt-shard--3" transform="rotate(30 362 302)"/>
            <rect x="230" y="380" width="3" height="3" rx="0.5" class="kt-shard kt-shard--4" transform="rotate(-10 231 381)"/>
            <rect x="380" y="420" width="4" height="4" rx="0.5" class="kt-shard kt-shard--5" transform="rotate(25 382 422)"/>
            <rect x="260" y="500" width="3" height="3" rx="0.5" class="kt-shard kt-shard--6" transform="rotate(-15 261 501)"/>
          </g>
        </svg>
      </div>
    </div>

    <!-- 经略阁圆形轨道装饰背景层（孤儿 KnowledgeCircle 接线 · 透明环境层，位于内容之下） -->
    <div class="kt-bg-circle">
      <KnowledgeCircle :categoriesCount="6" />
    </div>

    <!-- D 批：关系图谱/知识星图/知识白板/共鸣图谱并入经略阁，顶部 hub-nav 切内嵌视图 -->
    <div class="kt-hub-nav" data-enter>
      <button v-for="v in embeddedViews" :key="v.id" type="button" class="kt-hub-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
        <span class="kt-hub-icon">{{v.icon}}</span><span>{{v.label}}</span>
      </button>
    </div>

    <div v-if="activeEmbedded" class="kt-embedded-panel" data-test="embedded-panel">
      <div class="kt-embedded-bar">
        <button type="button" class="kt-embedded-back" data-test="embedded-back" @click="setEmbedded('')">← 返回经略阁</button>
        <span class="kt-embedded-title">{{ currentEmbedded?.label }}</span>
      </div>
      <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
    </div>

    <!-- 内容层（位于背景之上，承载入场动画 data-enter）；D 批内嵌视图态隐藏主房头 -->
    <RoomLayout v-else title="经略阁" kicker="知识的高塔，由你亲手搭建" size="hero" content-first data-enter>
      <template #actions>
        <button type="button" class="kt-star-map-entry" @click="setEmbedded('star-map')">→ 知识星图</button>
        <button type="button" class="kt-port-entry" data-test="export-knowledge" @click="exportKnowledge">📤 导出知识库</button>
        <button type="button" class="kt-port-entry" data-test="import-knowledge" @click="restoreKnowledge">📥 恢复备份</button>
        <input ref="restoreInputRef" class="sr-only" type="file" accept="application/json,.json" data-test="restore-input" @change="onRestoreFile" aria-label="选择知识库备份文件" />
        <span v-if="portHint" class="kt-port-hint" data-test="port-hint">{{ portHint }}</span>
      </template>
      <template #meta>
        <!-- AI管家浮动按钮 -->
        <button
          class="kt-steward-btn hf-press"
          :class="{ active: showSteward }"
          @click="showSteward = !showSteward"
          title="AI管家"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4M12 8h.01" />
          </svg>
          <span class="steward-label">AI管家</span>
        </button>

        <!-- 概览卡片 -->
        <div class="overview-cards" :class="{ 'overview-cards--empty': !hasAnyStats }">
          <div class="overview-card">
            <span class="overview-num">{{ nodes.length }}</span>
            <span class="overview-label">知识节点</span>
          </div>
          <div class="overview-card">
            <span class="overview-num">{{ categories.length }}</span>
            <span class="overview-label">分类数</span>
          </div>
          <div class="overview-card">
            <span class="overview-num">{{ stormItems.length }}</span>
            <span class="overview-label">灵感碎片</span>
          </div>
          <div class="overview-card">
            <span class="overview-num">{{ importSources.length }}</span>
            <span class="overview-label">导入来源</span>
          </div>
          <span v-if="!hasAnyStats" class="overview-empty">尚无知识节点 · 从下方记一条开始</span>
        </div>

        <!-- 数学殿堂入口（INCR-566）：112 模型全集索引 -->
        <button class="kt-mathhall-entry hf-press" type="button" @click="goMathHall">
          <span class="kt-mh-icon">∑</span>
          <span class="kt-mh-text">
            <span class="kt-mh-title">数学殿堂</span>
            <span class="kt-mh-sub">112 模型全集索引 · 已落地公式可跳转对应房间</span>
          </span>
          <span class="kt-mh-arrow" aria-hidden="true">↗</span>
        </button>
      </template>

    <!-- 知识档案（INCR-18）档案概览/图谱形状/导入来源/温和洞察 -->
    <KnowledgeArchivePanel :nodes="nodes" :sources="importSources" />

    <!-- 人生周期·呈现（INCR-564，#85/#86/#89 通用科普式：中性常识，不绑个人、不引入年龄字段） -->
    <section data-enter class="kt-lifecycle">
      <h3 class="kt-lc-title">人生周期 · 常识镜</h3>
      <p class="kt-lc-sub">基于 80 岁寿命假设与黄金分割的数学常识，仅作呈现，不评判你身处哪个阶段。</p>

      <!-- #86 黄金分割人生三阶段 -->
      <div class="kt-lc-card">
        <div class="kt-lc-head">
          <span class="kt-lc-icon">◈</span>
          <span>黄金分割人生三阶段（#86）</span>
        </div>
        <div class="kt-lc-bar">
          <div
            v-for="s in lifeCycle.stages"
            :key="s.key"
            class="kt-lc-seg"
            :class="'kt-lc-seg--' + s.key"
            :style="{ flexGrow: s.width }"
          >
            <span class="kt-lc-seg-label">{{ s.label }}</span>
            <span class="kt-lc-seg-range">{{ s.startAge }}–{{ s.endAge }}岁</span>
          </div>
        </div>
        <p class="kt-lc-note">两个黄金拐点约在 {{ lifeCycle.goldenKnots[0] }} 岁与 {{ lifeCycle.goldenKnots[1] }} 岁。</p>
      </div>

      <!-- #85 主观时间稀释 + #89 试错成本曲线 -->
      <div class="kt-lc-grid">
        <div class="kt-lc-card">
          <div class="kt-lc-head">
            <span class="kt-lc-icon">◷</span>
            <span>主观时间稀释（#85）</span>
          </div>
          <div class="kt-lc-rows">
            <div v-for="d in lifeCycle.dilution" :key="d.age" class="kt-lc-row">
              <span class="kt-lc-row-label">{{ d.age }}岁</span>
              <div class="kt-lc-track">
                <div class="kt-lc-fill" :style="{ width: (d.coefficient / lifeCycle.maxDilution * 100) + '%' }"></div>
              </div>
              <span class="kt-lc-row-val">{{ d.coefficient }}</span>
            </div>
          </div>
          <p class="kt-lc-note">相对 18 岁，40 岁一年主观上只有约 {{ lifeCycle.dilutionRatio40 }} 的长度。</p>
        </div>

        <div class="kt-lc-card">
          <div class="kt-lc-head">
            <span class="kt-lc-icon">⚖</span>
            <span>试错成本曲线（#89）</span>
          </div>
          <div class="kt-lc-rows">
            <div v-for="t in lifeCycle.trialCost" :key="t.age" class="kt-lc-row">
              <span class="kt-lc-row-label">{{ t.age }}岁</span>
              <div class="kt-lc-track">
                <div class="kt-lc-fill kt-lc-fill--trial" :style="{ width: (t.cost / lifeCycle.trialCostMax * 100) + '%' }"></div>
              </div>
              <span class="kt-lc-row-val">{{ t.cost }}×</span>
            </div>
          </div>
          <p class="kt-lc-note">试错代价随年龄指数增长，40 岁后显著抬升。</p>
        </div>
      </div>

      <!-- 对冲提示（#95 重复日压缩 / #110 外部记忆锚定，已在留光阁 / 照片日记落地） -->
      <div class="kt-lc-hedge">
        <span class="kt-lc-hedge-icon">⤷</span>
        <span>
          时间飞逝感并非错觉：年龄倒数稀释（#85）叠加重复日压缩（#95，已在留光阁落地）。
          对冲之道——主动制造高信息密度体验，并以照片 / 日记做外部记忆锚定（#110，已在照片日记落地）。
        </span>
      </div>
    </section>

    <!-- ===== 决策认知 · 常识镜（INCR-568：#65/#66/#67/#70 通用科普式，不绑个人数据） ===== -->
    <section data-enter class="kt-cognition">
      <h3 class="kt-lc-title">决策认知 · 常识镜</h3>
      <p class="kt-lc-sub">四个决策与认知的经典数学模型。本应用无信念追踪 / 决策记录 / 能力采样 / 偏见标注的数据底座，故仅以固定示例数值演示数学形态本身，不涉及你的任何数据。</p>

      <!-- #65 贝叶斯信念更新 -->
      <div class="kt-lc-card">
        <div class="kt-lc-head">
          <span class="kt-lc-icon">⟳</span>
          <span>贝叶斯信念更新（#65）</span>
        </div>
        <div class="kt-lc-rows">
          <div v-for="b in cognition.bayes" :key="b.step" class="kt-lc-row">
            <span class="kt-lc-row-label">{{ b.step === 0 ? '先验' : b.step + '次' }}</span>
            <div class="kt-lc-track">
              <div class="kt-lc-fill" :style="{ width: pct(b.posterior) + '%' }"></div>
            </div>
            <span class="kt-lc-row-val">{{ pct(b.posterior) }}%</span>
          </div>
        </div>
        <p class="kt-lc-note">同一条证据反复出现，后验才逐步逼近确定：信念是渐进更新的，不是一次翻转。</p>
      </div>

      <!-- #66 前景理论（损失厌恶） -->
      <div class="kt-lc-card">
        <div class="kt-lc-head">
          <span class="kt-lc-icon">⚖</span>
          <span>前景理论 · 损失厌恶（#66）</span>
        </div>
        <div class="kt-lc-rows">
          <div v-for="p in cognition.prospect" :key="p.magnitude" class="kt-lc-row">
            <span class="kt-lc-row-label">{{ p.magnitude }}</span>
            <div class="kt-lc-track">
              <div class="kt-lc-fill" :style="{ width: pct(p.gain / prospectMax) + '%' }"></div>
            </div>
            <span class="kt-lc-row-val">+{{ p.gain }}</span>
          </div>
        </div>
        <p class="kt-lc-note">以 {{ prospectExample.magnitude }} 为例：收益主观值 +{{ prospectExample.gain }}，损失主观值 {{ prospectExample.loss }}——等量损失的强度是等量收益的 {{ cognition.lossAversion }} 倍，且两端都边际递减。</p>
      </div>

      <!-- #67 能力置信区间 -->
      <div class="kt-lc-card">
        <div class="kt-lc-head">
          <span class="kt-lc-icon">◎</span>
          <span>能力置信区间（#67）</span>
        </div>
        <div class="kt-lc-rows">
          <div v-for="r in cognition.ci" :key="r.n" class="kt-lc-row">
            <span class="kt-lc-row-label">n={{ r.n }}</span>
            <div class="kt-lc-track">
              <div class="kt-lc-fill" :style="{ width: pct(r.halfWidth / ciMax) + '%' }"></div>
            </div>
            <span class="kt-lc-row-val">±{{ r.halfWidth }}</span>
          </div>
        </div>
        <p class="kt-lc-note">区间半宽按 √n 收窄：样本量翻 4 倍，区间才收窄一半——想让估计精确一倍，样本要翻两番。</p>
      </div>

      <!-- #70 认知偏见叠加修正 -->
      <div class="kt-lc-card">
        <div class="kt-lc-head">
          <span class="kt-lc-icon">⊕</span>
          <span>认知偏见叠加（#70）</span>
        </div>
        <div class="kt-lc-rows">
          <div class="kt-lc-row">
            <span class="kt-lc-row-label">连乘</span>
            <div class="kt-lc-track">
              <div class="kt-lc-fill" :style="{ width: pct((cognition.bias.multiplicative - 1) / biasScale) + '%' }"></div>
            </div>
            <span class="kt-lc-row-val">×{{ cognition.bias.multiplicative }}</span>
          </div>
          <div class="kt-lc-row">
            <span class="kt-lc-row-label">相加</span>
            <div class="kt-lc-track">
              <div class="kt-lc-fill" :style="{ width: pct((cognition.bias.additive - 1) / biasScale) + '%' }"></div>
            </div>
            <span class="kt-lc-row-val">×{{ cognition.bias.additive }}</span>
          </div>
        </div>
        <p class="kt-lc-note">多个偏差同时作用时效应按连乘复合，比直觉的「相加」多放大 {{ cognition.bias.gapPct }} 个百分点。</p>
      </div>
    </section>

    <!-- 展示模式切换 -->
    <div data-enter class="kt-tabs">
      <button v-for="m in modes" :key="m.key" :class="['kt-tab', 'hf-press',{active:mode===m.key}]" @click="mode=m.key">{{m.icon}} {{m.label}}</button>
      <button class="kt-tab kt-import-tab hf-press" @click="showImportModal=true">📥 导入</button>
    </div>

    <!-- 搜索/筛选栏 -->
    <div data-enter class="kt-search-bar">
      <svg class="kt-search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <circle cx="11" cy="11" r="8" />
        <path d="M21 21l-4.35-4.35" />
      </svg>
      <input
        v-model="searchQuery"
        class="kt-search-input"
        placeholder="搜索知识节点…"
        type="text"
      aria-label="搜索知识节点" />
      <button aria-label="清空搜索"
        v-if="searchQuery"
        class="kt-search-clear"
        @click="searchQuery = ''"
      ><UiIcon name="close" /></button>
    </div>

    <!-- 各展示模式（子组件自带回 data-enter / .kt-panel 根，按 mode 条件挂载） -->
    <StarMapMode v-if="mode==='graph'" />
    <Scene3DMode v-if="mode==='3d'" />
    <OutlineMode v-if="mode==='outline'" />
    <BrainstormMode v-if="mode==='brainstorm'" />
    <TimelineMode v-if="mode==='timeline'" />
    <MapMode v-if="mode==='map'" />
    <RingMode v-if="mode==='ring'" />
    <TreeMode v-if="mode==='tree'" />
    <NetworkMode v-if="mode==='network'" />
    <GalleryMode v-if="mode==='gallery'" />
    <BookshelfMode v-if="mode==='bookshelf'" />
    <SocraticMode v-if="mode==='socratic'" />
    <ListMode v-if="mode==='list'" />
    <ImportSourcesMode v-if="mode==='import'" />
    <LettersMode v-if="mode==='letters'" />
    <TapesMode v-if="mode==='tapes'" />

    <!-- 导入弹窗 -->
    <ImportSourceModal v-if="showImportModal" @close="showImportModal=false" @import="handleImport" />

    <!-- 编辑弹窗（Teleport 到 body，内部自管 showModal） -->
    <NodeEditModal />

    <!-- 关系编辑弹窗 -->
    <RelationEditor
      v-if="showRelationEditor"
      :nodeId="editingNodeId"
      :nodeTitle="form.title"
      @close="showRelationEditor=false"
    />

    <!-- AI管家面板（内部自管 showSteward + Transition） -->
    <StewardPanel />

    <!-- 决策分析 -->
    <DecisionAnalysisPanel />

    <!-- 间隔复习 -->
    <FlashcardsPanel />

    <!-- 版本留档（INCR-260 补挂载孤儿组件：节点快照 · 变更追踪 · 回滚预览） -->
    <KnowledgeVersionPanel />

    <!-- 间隔复习（INCR-278 补挂载孤儿组件：艾宾浩斯遗忘曲线 · 到期提醒 · 熟练度追踪） -->
    <SpacedReviewPanel />

    <!-- AI管家·连接与追问（INCR-309 补挂载孤儿组件：知识串网建议 · 苏格拉底追问） -->
    <KnowledgeStewardPanel />

    <!-- 决策树（INCR-310 补挂载孤儿组件：期望值计算 · 路径分析 · 灵敏度测试） -->
    <DecisionTreePanel />

    <!-- 场景规划（INCR-311 补挂载孤儿组件：驱动因素 · What-If · 对比矩阵） -->
    <ScenarioPlannerPanel />

    <!-- 掌握度（INCR-315 补挂载孤儿组件：Khan 式知识掌握追踪 · 待加强优先 · 掌握档案） -->
    <MasteryDashboardPanel />
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import '../components/knowledge-tower/knowledge-shared.css'
import { provide, ref, computed, watch, defineAsyncComponent } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { getKV, setKV } from '../engine/storage/kv'
import { getLocalDateKey } from '../utils/time'
import { exportKnowledgePort, importKnowledgePort } from '../modules/knowledge/knowledge-port'
import { useKnowledgeTowerUi, KT_UI_KEY } from '../modules/knowledge/useKnowledgeTowerUi'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'

import ImportSourceModal from '../components/ImportSourceModal.vue'
import RelationEditor from '../components/RelationEditor.vue'

import StarMapMode from '../components/knowledge-tower/StarMapMode.vue'
import Scene3DMode from '../components/knowledge-tower/Scene3DMode.vue'
import OutlineMode from '../components/knowledge-tower/OutlineMode.vue'
import BrainstormMode from '../components/knowledge-tower/BrainstormMode.vue'
import TimelineMode from '../components/knowledge-tower/TimelineMode.vue'
import MapMode from '../components/knowledge-tower/MapMode.vue'
import RingMode from '../components/knowledge-tower/RingMode.vue'
import TreeMode from '../components/knowledge-tower/TreeMode.vue'
import NetworkMode from '../components/knowledge-tower/NetworkMode.vue'
import GalleryMode from '../components/knowledge-tower/GalleryMode.vue'
import BookshelfMode from '../components/knowledge-tower/BookshelfMode.vue'
import SocraticMode from '../components/knowledge-tower/SocraticMode.vue'
import ListMode from '../components/knowledge-tower/ListMode.vue'
import ImportSourcesMode from '../components/knowledge-tower/ImportSourcesMode.vue'
import LettersMode from '../components/knowledge-tower/LettersMode.vue'
import TapesMode from '../components/knowledge-tower/TapesMode.vue'
import StewardPanel from '../components/knowledge-tower/StewardPanel.vue'
import NodeEditModal from '../components/knowledge-tower/NodeEditModal.vue'
import DecisionAnalysisPanel from '../components/DecisionAnalysisPanel.vue'
import FlashcardsPanel from '../components/FlashcardsPanel.vue'
import KnowledgeVersionPanel from '../components/knowledge-tower/KnowledgeVersionPanel.vue'
import SpacedReviewPanel from '../components/knowledge-tower/SpacedReviewPanel.vue'
import KnowledgeStewardPanel from '../components/knowledge-tower/KnowledgeStewardPanel.vue'
import DecisionTreePanel from '../components/knowledge-tower/DecisionTreePanel.vue'
import ScenarioPlannerPanel from '../components/knowledge-tower/ScenarioPlannerPanel.vue'
import MasteryDashboardPanel from '../components/MasteryDashboardPanel.vue'
import KnowledgeCircle from '../components/knowledge/KnowledgeCircle.vue'
import KnowledgeArchivePanel from '../components/KnowledgeArchivePanel.vue'
import { lifeCyclePerception } from '../modules/knowledge'
import { decisionCognition } from '../modules/knowledge'

// 视图级 UI 实例（每挂载实例全新状态），经 provide 下发，子面板 inject 共享同一实例。
const ui = useKnowledgeTowerUi()
provide(KT_UI_KEY, ui)
const { entranceRef, entranceClass } = useViewEntrance()

// 决策认知 · 常识镜（INCR-568）：#65/#66/#67/#70 无个人数据底座，
// 一律以固定示例数值演示数学形态本身，不采集、不推断、不评判。
const cognition = decisionCognition()
const pct = (v: number): number => Math.round(v * 100)
const prospectMax = Math.max(...cognition.prospect.map((p) => p.gain))
const ciMax = Math.max(...cognition.ci.map((r) => r.halfWidth))
const prospectExample = cognition.prospect.find((p) => p.magnitude === 100) ?? cognition.prospect[0]
const biasScale = Math.max(cognition.bias.multiplicative - 1, cognition.bias.additive - 1) || 1

// 数学殿堂入口（INCR-566）：跳转至 112 模型全集索引
const router = useRouter(); const route = useRoute()

// D 批：原 /knowledge-graph /star-map /knowledge-boards /association-graph 并入本房间为内嵌视图
const EMBEDDED_KEY = 'hf:knowledge:active-view'
const embeddedViews = [
  { id: 'graph', label: '关系图谱', icon: '🕸', comp: defineAsyncComponent(() => import('./KnowledgeGraph.vue')) },
  { id: 'star-map', label: '知识星图', icon: '✦', comp: defineAsyncComponent(() => import('./StarMapView.vue')) },
  { id: 'boards', label: '知识白板', icon: '▦', comp: defineAsyncComponent(() => import('./KnowledgeBoards.vue')) },
  { id: 'association', label: '共鸣图谱', icon: '⌁', comp: defineAsyncComponent(() => import('./AssociationGraph.vue')) },
  { id: 'multi-view', label: '知识多视图', icon: '▤', comp: defineAsyncComponent(() => import('./KnowledgeViewsPanel.vue')) },
] as const
const isValidEmbedded = (v: unknown): v is string => typeof v === 'string' && embeddedViews.some((x) => x.id === v)
const initEmbedded = route.query.view ?? getKV<string>(EMBEDDED_KEY, '')
const activeEmbedded = ref<string>(isValidEmbedded(initEmbedded) ? initEmbedded : '')
const currentEmbedded = computed(() => embeddedViews.find((x) => x.id === activeEmbedded.value))
function setEmbedded(id: string) {
  activeEmbedded.value = id
  setKV(EMBEDDED_KEY, id)
  const query = { ...route.query }
  if (id) query.view = id; else delete query.view
  void router.replace({ path: route.path, query })
}
watch(() => route.query.view, (v) => {
  const next = isValidEmbedded(v) ? v : ''
  if (next !== activeEmbedded.value) activeEmbedded.value = next
})
function goMathHall() {
  router.push('/math-hall')
}

// 知识库独立携带：只补不覆盖的导出/恢复（全量备份仍走数据资产房）
const restoreInputRef = ref<HTMLInputElement | null>(null)
const portHint = ref('')
function exportKnowledge() {
  try {
    const json = exportKnowledgePort()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `heartflow-knowledge-${getLocalDateKey()}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    portHint.value = '知识库已导出'
  } catch {
    portHint.value = '导出失败，请重试'
  }
}
function restoreKnowledge() {
  portHint.value = ''
  restoreInputRef.value?.click()
}
async function onRestoreFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const text = await file.text()
    const result = importKnowledgePort(text)
    if (!result.ok) {
      portHint.value = `恢复失败：${result.error}`
      return
    }
    portHint.value = result.addedKeys.length
      ? `已补入 ${result.addedKeys.length} 个知识域（${result.addedRecords} 条），刷新后可见`
      : '备份内容已存在，无需重复补入'
  } catch {
    portHint.value = '读取文件失败，请重试'
  }
}

// 骨架自身仅需驱动 chrome（头部/概览/标签/搜索）与三个独立弹窗的编排。
const {
  showSteward,
  nodes,
  categories,
  stormItems,
  importSources,
  modes,
  mode,
  searchQuery,
  showImportModal,
  handleImport,
  showRelationEditor,
  editingNodeId,
  form,
} = ui
// 手机端零值统计降为一行引导；桌面仍显示原始统计，数据口径不变
const hasAnyStats = computed(() => nodes.value.length > 0 || stormItems.value.length > 0)

// 人生周期·呈现（INCR-564，#85/#86/#89 通用科普式）：消费固定数学常量，
// 仅作中性常识呈现，不绑个人、不引入年龄/生日采集字段。
const lifeCycle = lifeCyclePerception()
</script>

<!-- knowledge-shared.css 改由下方 script 全局 import 一次；子组件各自 <style scoped src> 会把同一份 53KB 样式编译 N 份带独立 data-v 的副本。 -->

<style scoped>
/* 氛围背景层 */
.kt-ambient {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}
.kt-glow {
  position: absolute;
  pointer-events: none;
}
.kt-glow--top {
  top: -120px;
  left: 50%;
  transform: translateX(-50%);
  width: 500px;
  height: 300px;
  background: radial-gradient(ellipse at center, rgba(var(--accent-rgb), 0.05) 0%, transparent 70%);
}
.kt-glow--bot {
  bottom: -120px;
  left: 50%;
  transform: translateX(-50%);
  width: 450px;
  height: 280px;
  background: radial-gradient(ellipse at center, rgba(var(--accent-rgb), 0.04) 0%, transparent 70%);
}

/* SVG 装饰层 */
.kt-svg-decor {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.kt-svg-decor svg {
  width: 100%;
  max-width: 600px;
  height: 100%;
  max-height: 100dvh;
  opacity: 0.6;
}

/* 星空闪烁 */
.kt-star {
  animation: kt-star-twinkle 4s var(--hf-ease-in-out) infinite;
}
.kt-star--1 { animation-delay: 0s; }
.kt-star--2 { animation-delay: -0.3s; }
.kt-star--3 { animation-delay: -0.7s; }
.kt-star--4 { animation-delay: -1.1s; }
.kt-star--5 { animation-delay: -1.5s; }
.kt-star--6 { animation-delay: -0.5s; }
.kt-star--7 { animation-delay: -0.9s; }
.kt-star--8 { animation-delay: -1.3s; }
.kt-star--9 { animation-delay: -0.2s; }
.kt-star--10 { animation-delay: -1.7s; }
.kt-star--11 { animation-delay: -1.9s; }
.kt-star--12 { animation-delay: -2.5s; }
.kt-star--13 { animation-delay: -2.8s; }
.kt-star--14 { animation-delay: -3.2s; }
@keyframes kt-star-twinkle {
  0%, 100% { opacity: 0.03; transform: scale(1); }
  50% { opacity: 0.1; transform: scale(1.6); }
}

/* 星座连线呼吸 */
.kt-constellation {
  animation: kt-const-breathe 6s var(--hf-ease-in-out) infinite;
}
@keyframes kt-const-breathe {
  0%, 100% { opacity: 0.02; }
  50% { opacity: 0.05; }
}

/* 灵感碎片漂浮 */
.kt-shard {
  animation: kt-shard-float 7s var(--hf-ease-in-out) infinite;
}
.kt-shard--1 { animation-delay: 0s; }
.kt-shard--2 { animation-delay: -1.5s; }
.kt-shard--3 { animation-delay: -3s; }
.kt-shard--4 { animation-delay: -4.5s; }
.kt-shard--5 { animation-delay: -2s; }
.kt-shard--6 { animation-delay: -5s; }
@keyframes kt-shard-float {
  0%, 100% { transform: translateY(0); opacity: 0.03; }
  50% { transform: translateY(-8px); opacity: 0.07; }
}

/* 孤儿 KnowledgeCircle 接线：经略阁圆形轨道装饰作透明环境背景层 */
.kt-bg-circle {
  position: absolute;
  inset: 0;
  z-index: var(--hf-z-base);
  pointer-events: none;
  opacity: 0.5;
}
:deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}
/* ---- 顶部直达知识星图入口（父房引导，两 C 档仍默认隐藏） ---- */
.kt-star-map-entry {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--accent-text);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.kt-star-map-entry:hover {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.35);
}
/* ---- 知识库独立导出/恢复入口 ---- */
.kt-port-entry {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--accent-text);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.kt-port-entry:hover {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.35);
}
.kt-port-hint {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}

/* D 批：内嵌视图 hub-nav + embedded-panel */
.kt-hub-nav { display: flex; justify-content: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); flex-wrap: wrap; }
.kt-hub-btn { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); border: 1px solid rgba(var(--accent-rgb), 0.1); color: rgba(var(--accent-text-rgb), 0.85); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.kt-hub-btn:hover { border-color: rgba(var(--accent-rgb), 0.25); color: var(--accent-text); }
.kt-hub-btn.is-on { color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.12); }
.kt-hub-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.kt-hub-icon { font-size: var(--hf-icon-sm); }
.kt-embedded-panel { padding: var(--hf-s-lg) var(--hf-s-xl); margin: var(--hf-s-md) 0; border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.12); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); min-height: 320px; }
.kt-embedded-bar { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.kt-embedded-back { padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); color: var(--accent-text); font: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.kt-embedded-back:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.kt-embedded-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.kt-embedded-title { font-size: var(--hf-f-sm); color: var(--text-secondary); }
@media (max-width: 639px) { .kt-hub-nav { gap: var(--hf-s-xxs); } .kt-hub-btn { padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-micro); } .kt-embedded-panel { padding: var(--hf-s-sm); } }

/* 手机首屏 IA：零值统计降为一行引导（桌面零变化） */
.overview-empty { display: none; }
@media (max-width: 639px) {
  .overview-cards--empty .overview-card,
  .asm-overview-cards--empty .asm-overview-card,
  .stats-row--empty .stat-card,
  .stats-row--empty .stat-item { display: none; }
  .overview-empty {
    display: block;
    width: 100%;
    text-align: center;
    font-size: var(--hf-f-xs);
    color: var(--accent-text);
  }
}

/* ---- 视觉增强层（12-12）：深底专属 · 只加装饰，不碰文字色令牌。
       偏平根因：环境光 α0.04~0.05、内嵌卡边框 α0.12 太淡 ⇒ 经略阁/图谱空态发闷。
       门控 html:not([data-bg="light"])（scoped 下带 [data-v] 仍命中）⇒ 浅底零改动。
       纯静态渐变/阴影，无新 keyframes、不动画 backdrop-filter、不刷实底。 ---- */
html:not([data-bg="light"]) .kt-glow--top {
  background: radial-gradient(ellipse at center, rgba(var(--accent-rgb), 0.11) 0%, transparent 70%);
}
html:not([data-bg="light"]) .kt-glow--bot {
  background: radial-gradient(ellipse at center, rgba(90, 184, 160, 0.07) 0%, transparent 70%);
}
html:not([data-bg="light"]) .kt-bg-circle {
  border-color: rgba(var(--accent-rgb), 0.14);
}
html:not([data-bg="light"]) .kt-embedded-panel {
  border-color: rgba(var(--accent-rgb), 0.2);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.16), inset 0 1px 0 rgba(var(--accent-rgb), 0.08);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.05), var(--bg-card, rgba(var(--bg-card-rgb), 0.6)) 55%);
}
html:not([data-bg="light"]) .kt-embedded-back {
  box-shadow: inset 0 1px 0 rgba(var(--accent-rgb), 0.08);
}
html:not([data-bg="light"]) .kt-hub-btn {
  box-shadow: inset 0 1px 0 rgba(var(--accent-rgb), 0.05);
}
</style>
