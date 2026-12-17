<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance cog">
    <!-- 氛围背景层：释光阁 · 思维光轨 -->
    <div class="cog-ambient" aria-hidden="true">
      <div class="cog-glow cog-glow--top"></div>
      <div class="cog-glow cog-glow--mid"></div>
      <div class="cog-glow cog-glow--bot"></div>
      <!-- 释光阁 SVG 装饰 -->
      <div class="cog-svg-decor" aria-hidden="true">
        <svg viewBox="0 0 600 800" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="cogLightCore" cx="50%" cy="30%" r="50%">
              <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.06"/>
              <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="cogBeamGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="var(--accent)" stop-opacity="0"/>
              <stop offset="40%" stop-color="var(--accent)" stop-opacity="0.05"/>
              <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
            </linearGradient>
            <radialGradient id="cogPrismGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.08"/>
              <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
            </radialGradient>
            <filter id="cogLightBlur">
              <feGaussianBlur stdDeviation="1.5" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>

          <!-- 中心光晕 -->
          <circle cx="300" cy="200" r="240" fill="url(#cogLightCore)"/>

          <!-- 四束光：从棱镜向外发散 -->
          <g opacity="0.04" stroke="var(--accent)" stroke-width="0.6" class="cog-light-beams">
            <!-- 上光束 -->
            <line x1="300" y1="180" x2="300" y2="40" stroke-dasharray="4,8">
              <animate attributeName="stroke-dashoffset" from="0" to="-24" dur="4s" repeatCount="indefinite"/>
            </line>
            <!-- 右光束 -->
            <line x1="320" y1="200" x2="540" y2="200" stroke-dasharray="4,8">
              <animate attributeName="stroke-dashoffset" from="0" to="-24" dur="4.5s" repeatCount="indefinite"/>
            </line>
            <!-- 下光束 -->
            <line x1="300" y1="220" x2="300" y2="380" stroke-dasharray="4,8">
              <animate attributeName="stroke-dashoffset" from="0" to="-24" dur="5s" repeatCount="indefinite"/>
            </line>
            <!-- 左光束 -->
            <line x1="280" y1="200" x2="60" y2="200" stroke-dasharray="4,8">
              <animate attributeName="stroke-dashoffset" from="0" to="-24" dur="4.2s" repeatCount="indefinite"/>
            </line>
          </g>

          <!-- 棱镜 -->
          <g opacity="0.06" class="cog-prism">
            <polygon points="300,170 330,200 300,230 270,200" fill="var(--accent)" stroke="var(--accent)" stroke-width="0.5">
              <animate attributeName="opacity" values="0.04;0.08;0.04" dur="6s" repeatCount="indefinite"/>
            </polygon>
            <circle cx="300" cy="200" r="28" fill="url(#cogPrismGlow)">
              <animate attributeName="r" values="26;32;26" dur="5s" repeatCount="indefinite"/>
            </circle>
          </g>

          <!-- 思维光轨：同心圆 -->
          <g opacity="0.03" stroke="var(--accent)" stroke-width="0.4" fill="none" class="cog-thought-orbits">
            <circle cx="300" cy="200" r="80">
              <animate attributeName="r" values="78;84;78" dur="8s" repeatCount="indefinite"/>
            </circle>
            <circle cx="300" cy="200" r="120">
              <animate attributeName="r" values="118;124;118" dur="10s" repeatCount="indefinite"/>
            </circle>
            <circle cx="300" cy="200" r="160" stroke-dasharray="3,8">
              <animate attributeName="r" values="158;163;158" dur="7s" repeatCount="indefinite"/>
              <animate attributeName="stroke-dashoffset" from="0" to="-22" dur="6s" repeatCount="indefinite"/>
            </circle>
          </g>

          <!-- 漂浮光点 -->
          <g fill="var(--accent)" opacity="0.05" filter="url(#cogLightBlur)" class="cog-light-particles">
            <circle cx="120" cy="100" r="1.5" class="cog-particle cog-particle--1"/>
            <circle cx="480" cy="120" r="2" class="cog-particle cog-particle--2"/>
            <circle cx="80" cy="280" r="1.2" class="cog-particle cog-particle--3"/>
            <circle cx="520" cy="300" r="1.8" class="cog-particle cog-particle--4"/>
            <circle cx="150" cy="400" r="1.5" class="cog-particle cog-particle--5"/>
            <circle cx="450" cy="420" r="1.3" class="cog-particle cog-particle--6"/>
            <circle cx="200" cy="550" r="1.7" class="cog-particle cog-particle--7"/>
            <circle cx="400" cy="580" r="1.4" class="cog-particle cog-particle--8"/>
            <circle cx="100" cy="650" r="1.8" class="cog-particle cog-particle--9"/>
            <circle cx="500" cy="680" r="1.2" class="cog-particle cog-particle--10"/>
            <circle cx="300" cy="350" r="1.5" class="cog-particle cog-particle--11"/>
            <circle cx="250" cy="150" r="1" class="cog-particle cog-particle--12"/>
          </g>

          <!-- 素镜反射线 -->
          <g opacity="0.03" stroke="var(--accent)" stroke-width="0.3" class="cog-mirror-lines">
            <line x1="80" y1="500" x2="520" y2="500"/>
            <line x1="80" y1="520" x2="520" y2="520"/>
            <line x1="80" y1="540" x2="520" y2="540"/>
            <line x1="80" y1="560" x2="520" y2="560"/>
          </g>

          <!-- 底部光池 -->
          <ellipse cx="300" cy="540" rx="200" ry="60" fill="none" stroke="var(--accent)" stroke-width="0.3" opacity="0.04" class="cog-light-pool">
            <animate attributeName="rx" values="195;205;195" dur="9s" repeatCount="indefinite"/>
            <animate attributeName="ry" values="58;62;58" dur="9s" repeatCount="indefinite"/>
          </ellipse>
        </svg>
      </div>
    </div>

    <RoomLayout title="释光阁" kicker="释光 · 素镜 · 回看自我" size="hero" data-enter>
      <template #meta>
        <div class="cog-overview">
          <div class="cog-overview-card">
            <span class="cog-overview-num">{{ reflections.length }}</span>
            <span class="cog-overview-label">反思</span>
          </div>
          <div class="cog-overview-card">
            <span class="cog-overview-num">{{ breadth.toFixed(0) }}%</span>
            <span class="cog-overview-label">广度</span>
          </div>
          <div class="cog-overview-card">
            <span class="cog-overview-num">{{ depth.toFixed(0) }}%</span>
            <span class="cog-overview-label">深度</span>
          </div>
        </div>
      </template>

    <!-- 释光仪 -->
    <section data-enter>
      <h3>🔦 释光仪</h3>
      <p class="cog-hint">放上一件你想回看的事，从四个角度把它陈列出来。</p>
      <textarea v-model="subject" placeholder="例如：这件事在最近几次记录里反复出现…" class="cog-input" rows="2" aria-label="想回看的事件" />
      <div class="cog-light-btns">
        <button v-for="l in lights" :key="l.key" @click="activeLight=l.key" :class="['cog-light-btn',{active:activeLight===l.key}]" :style="activeLight===l.key?{borderColor:'#d4a574',background:'#d4a57422'}:{}">{{l.icon}} {{l.label}}</button>
      </div>
      <div v-if="activeLight && subject" class="cog-light-result" :style="{borderColor:currentLight?.color+'33'}">
        <p>{{ lightResponse }}</p>
      </div>
    </section>

    <!-- F4 四束光思考链：逐步展开本地规则推导 -->
    <section data-enter class="cog-reasoning-chain" v-if="lightStates.length">
      <h3>💡 四束光思考链</h3>
      <p class="cog-hint">把四束光的推导逐条摊开，看看它们各自从你的哪些记录里得出了什么。</p>
      <div class="crc-controls">
        <button class="crc-toggle" @click="expandAllChains = !expandAllChains">{{ expandAllChains ? '全部收起' : '全部展开' }}</button>
      </div>
      <div class="crc-list">
        <div v-for="st in lightStates" :key="st.key" class="crc-item">
          <button class="crc-head" @click="toggleChain(st.key)">
            <span class="crc-icon" :style="{ '--crc-src': st.color }">{{ st.icon }}</span>
            <span class="crc-label">{{ st.label }}</span>
            <span class="crc-level" :style="{ '--crc-src': st.color }">{{ st.level }} · {{ st.score }}</span>
            <span class="crc-caret">{{ openChains.has(st.key) ? '▾' : '▸' }}</span>
          </button>
          <transition name="crc-fade">
            <ul v-if="openChains.has(st.key)" class="crc-steps">
              <li v-for="(ins, i) in st.insights" :key="i" class="crc-step">
                <span class="crc-step-idx">{{ i + 1 }}</span>
                <span class="crc-step-text">{{ ins }}</span>
              </li>
            </ul>
          </transition>
        </div>
      </div>
    </section>

    <!-- 素镜 · 回看 -->
    <section data-enter>
      <h3>🪞 素镜 · 回看</h3>
      <textarea v-model="behavior" placeholder="例如：我反复刷手机，然后又停下来…" class="cog-input" rows="2" aria-label="素镜回看内容" />
      <button @click="translateB" class="cog-btn" :disabled="!behavior.trim()" style="margin-top:var(--hf-s-sm)">查看记录</button>
      <div v-if="translation" class="cog-light-result" style="border-color:rgba(var(--accent-rgb), 0.2)"><p>{{ translation }}</p></div>
    </section>

    <!-- 认知光图 -->
    <section data-enter>
      <h3>📊 认知光图</h3>
      <div class="cog-chart-grid">
        <div class="cog-mini-chart"><span>广度</span><div class="cog-mini-bar"><div :style="{width:breadth+'%',background:'#d4a574'}"/></div></div>
        <div class="cog-mini-chart"><span>深度</span><div class="cog-mini-bar"><div :style="{width:depth+'%',background:'#d4a574'}"/></div></div>
        <div class="cog-mini-chart"><span>弹性</span><div class="cog-mini-bar"><div :style="{width:flexibility+'%',background:'#d4a574'}"/></div></div>
      </div>
      <p class="cog-chart-hint">基于最近 {{ recentCount }} 条记录自动评估</p>
    </section>

    <!-- 反思笔记 -->
    <section data-enter>
      <h3>📝 反思笔记</h3>
      <div class="cog-reflection-input">
        <input v-model="reflectionTitle" placeholder="标题" class="cog-input" style="margin-bottom:var(--hf-s-xs)" aria-label="标题" />
        <textarea v-model="reflectionBody" placeholder="写下你的反思…" class="cog-input" rows="3" aria-label="写下你的反思" />
        <button @click="saveReflection" class="cog-btn" :disabled="!reflectionBody.trim()" style="margin-top:var(--hf-s-sm)">📌 保存反思</button>
      </div>
      <div v-if="reflections.length" class="cog-reflection-list">
        <div v-for="r in reflections" :key="r.id" class="cog-reflection-card">
          <div class="cog-reflection-header">
            <strong>{{ r.title || '无标题反思' }}</strong>
            <button @click="deleteReflection(r.id)" class="cog-tiny-btn" title="删除"><UiIcon name="close" /></button>
          </div>
          <p class="cog-reflection-body">{{ r.body }}</p>
          <span class="cog-reflection-date">{{ fmt(r.at) }}</span>
        </div>
      </div>
      <EmptyState v-else title="还没有反思记录" hint="从上面的释光仪开始吧" :glow="false" cta-label="" />
    </section>

    <!-- 字镜墙 / 素镜墙 双模 -->
    <section data-enter class="cog-dual-mirror">
      <h3>🪞 字镜墙 / 素镜墙</h3>
      <p class="cog-hint">在字镜墙中回看你收集的词语，在素镜墙中回看无评判的行为记录。</p>

      <!-- 模式切换 -->
      <div class="cog-mirror-toggle">
        <button
          @click="mirrorMode = 'word'"
          :class="['cog-mirror-tab', { active: mirrorMode === 'word' }]"
        >
          <span class="cog-mirror-tab-icon">字</span>
          <span class="cog-mirror-tab-label">字镜墙</span>
        </button>
        <button
          @click="mirrorMode = 'plain'"
          :class="['cog-mirror-tab', { active: mirrorMode === 'plain' }]"
        >
          <span class="cog-mirror-tab-icon">素</span>
          <span class="cog-mirror-tab-label">素镜墙</span>
        </button>
      </div>

      <!-- ===== 字镜墙 ===== -->
      <div v-if="mirrorMode === 'word'" class="cog-word-mirror">
        <!-- 词频概览 -->
        <div v-if="wordMirrorWords.length" class="cog-word-freq">
          <div class="cog-word-freq-title">词频概览</div>
          <div class="cog-word-freq-bars">
            <div
              v-for="w in wordMirrorWords.slice(0, 8)"
              :key="'freq-' + w.id"
              class="cog-word-freq-item"
            >
              <span class="cog-word-freq-word">{{ w.word }}</span>
              <div class="cog-word-freq-bar-track">
                <div
                  class="cog-word-freq-bar-fill"
                  :style="{ width: freqPercent(w.count) + '%' }"
                />
              </div>
              <span class="cog-word-freq-count">{{ w.count }}</span>
            </div>
          </div>
        </div>

        <!-- 词语卡片网格 -->
        <div v-if="wordMirrorWords.length" class="cog-word-grid">
          <div
            v-for="w in wordMirrorWords"
            :key="w.id"
            class="cog-word-card"
            :class="{ 'cog-word-card-connected': w.connections && w.connections.length }"
          >
            <div class="cog-word-card-header">
              <span class="cog-word-word">{{ w.word }}</span>
              <span class="cog-word-count-badge">{{ w.count }}次</span>
            </div>
            <div v-if="w.meaning" class="cog-word-meaning">{{ w.meaning }}</div>
            <div v-if="w.context" class="cog-word-context">{{ w.context }}</div>
            <div v-if="w.connections && w.connections.length" class="cog-word-connections">
              <span class="cog-word-conn-label">关联：</span>
              <span
                v-for="(conn, ci) in w.connections"
                :key="ci"
                class="cog-word-conn-tag"
              >{{ conn }}</span>
            </div>
            <span class="cog-word-date">{{ fmt(w.at) }}</span>
          </div>
        </div>
        <EmptyState v-else title="还没有收集的词语" hint="在反思中标记那些反复出现的词，它们会在这里聚成光墙。" :glow="false" cta-label="" />
      </div>

      <!-- ===== 素镜墙 ===== -->
      <div v-if="mirrorMode === 'plain'" class="cog-plain-mirror">
        <div v-if="wordHistory.length" class="cog-plain-list">
          <div v-for="h in wordHistory" :key="h.id" class="cog-plain-card">
            <div class="cog-plain-time-row">
              <span class="cog-plain-dot" />
              <span class="cog-plain-time">{{ fmt(h.at) }}</span>
            </div>
            <p class="cog-plain-behavior">{{ h.behavior }}</p>
          </div>
        </div>
        <EmptyState v-else title="还没有行为记录" hint="在素镜回看中留下痕迹，这里会忠实地呈现它们。" :glow="false" cta-label="" />
      </div>
    </section>

    <!-- 冥想分析（来自 cognition 模块） -->
    <section data-enter class="cog-meditation-section" v-if="meditationSummary.totalSessions > 0">
      <h3>🧘 冥想分析</h3>
      <div class="cog-meditation-grid">
        <div class="cog-med-stat">
          <span class="cog-med-num">{{ meditationSummary.totalSessions }}</span>
          <span class="cog-med-label">总次数</span>
        </div>
        <div class="cog-med-stat">
          <span class="cog-med-num">{{ meditationSummary.totalDuration }}<small>min</small></span>
          <span class="cog-med-label">总时长</span>
        </div>
        <div class="cog-med-stat">
          <span class="cog-med-num">{{ meditationSummary.currentStreak }}<small>天</small></span>
          <span class="cog-med-label">连续冥想</span>
        </div>
        <div class="cog-med-stat">
          <span class="cog-med-num">{{ meditationSummary.longestStreak }}<small>天</small></span>
          <span class="cog-med-label">最长连续</span>
        </div>
      </div>
      <div v-if="meditationSummary.avgMoodImprovement > 0" class="cog-med-mood">
        <span class="cog-med-mood-label">平均情绪改善</span>
        <span class="cog-med-mood-value" :class="meditationSummary.avgMoodImprovement > 0 ? 'positive' : 'negative'">
          {{ meditationSummary.avgMoodImprovement > 0 ? '+' : '' }}{{ meditationSummary.avgMoodImprovement.toFixed(1) }}
        </span>
      </div>
    </section>

    <!-- 冥想健康驾驶舱（chp- 桥接驾驶舱：健康度/连续追踪/洞察/情绪关联，INCR-382） -->
    <CognitionHealthPanel />

    <!-- 留光阁 · 冥想与释怀记录（归档） -->
    <section data-enter class="cog-light-records">
      <h3>🏮 留光阁记录</h3>
      <LightRecordsPanel />
    </section>

    <!-- 澄明统计（light·useClarityDashboard：冥想/释怀/趋势/最佳时段） -->
    <ClarionStatsPanel />

    <!-- 感知采集合规（INCR-254 补挂载孤儿组件：宪法第52条沉默默认 · 可配置采集项授权开关） -->
    <PerceptionCompliancePanel />

    <!-- 决策日志（Decision Journal 借鉴：只并置「当初预期」与「后来事实」，不评判） -->
    <section data-enter class="cog-decision-journal">
      <DecisionJournalPanel />
    </section>

    <!-- 10-10-10 决策标尺（三个时间尺度并置，不加权不打分） -->
    <section data-enter class="cog-ten-ten-ten">
      <TenTenTenPanel />
    </section>

    <!-- 生命之轮（维度可自定义，只呈现刻度与增减，不评判） -->
    <section data-enter class="cog-wheel-of-life">
      <WheelOfLifePanel />
    </section>
  </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, computed, onMounted, watch } from 'vue'
import { usePersistedView } from '../modules/customization/room-layout-prefs'
import { storage, trackStorage } from '../engine/storage'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useMeditationAnalytics, evaluateFourLights, LIGHT_META, LIGHT_ORDER, type FourLightsInput, useCognitionReflections } from '../modules/cognition'
import LightRecordsPanel from '../components/LightRecordsPanel.vue'
import ClarionStatsPanel from '../components/ClarionStatsPanel.vue'
import PerceptionCompliancePanel from '../components/PerceptionCompliancePanel.vue'
import CognitionHealthPanel from '../components/CognitionHealthPanel.vue'
import DecisionJournalPanel from '../components/DecisionJournalPanel.vue'
import TenTenTenPanel from '../components/TenTenTenPanel.vue'
import WheelOfLifePanel from '../components/WheelOfLifePanel.vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'

const { entranceRef, entranceClass } = useViewEntrance()

// ---- 冥想分析模块集成 ----
const meditation = useMeditationAnalytics()

const meditationSummary = computed(() => {
  const s = meditation.stats.value
  const st = meditation.streak.value
  return {
    totalSessions: s.totalSessions,
    totalDuration: s.totalDuration,
    currentStreak: st.currentStreak,
    longestStreak: st.longestStreak,
    avgMoodImprovement: s.averageMoodImprovement,
  }
})

const reflectionsStore = useCognitionReflections()
const reflections = reflectionsStore.items
const reflectionTitle = ref('')
const reflectionBody = ref('')

const lights = LIGHT_ORDER.map((k) => ({ key: k, ...LIGHT_META[k] }))
const activeLight = ref('')
const subject = ref('')
const currentLight = computed(() => lights.find((l) => l.key === activeLight.value))

// ---- 四束光本地规则引擎（确定性、无随机） ----
const fourLightsInput = computed<FourLightsInput>(() => {
  const sessions = recentSessions.value
  const tagVariety = new Set(sessions.flatMap((s) => s.tags || [])).size
  const modeVariety = new Set(sessions.map((s) => s.mode)).size
  const avgDurMin = sessions.length
    ? sessions.reduce((a, s) => a + (s.elapsed || 0), 0) / sessions.length / 60000
    : 0
  const now = Date.now()
  const recentRefl = reflections.value.filter(
    (r) => now - new Date(r.at).getTime() < 30 * 86400000,
  ).length
  return {
    reflectionCount: reflections.value.length,
    reflectionRecentCount: recentRefl,
    meditationSessions: meditationSummary.value.totalSessions,
    meditationStreak: meditationSummary.value.currentStreak,
    focusSessions: sessions.length,
    focusTagVariety: tagVariety,
    focusModeVariety: modeVariety,
    avgFocusDurationMin: avgDurMin,
    wordMirrorCount: wordMirrorWords.value.length,
    wordHistoryCount: wordHistory.value.length,
  }
})
const lightStates = computed(() => evaluateFourLights(fourLightsInput.value))
const currentLightState = computed(() => lightStates.value.find((s) => s.key === activeLight.value))

// ---- F4 四束光思考链：逐步展开本地推导 ----
const openChains = ref<Set<string>>(new Set())
const expandAllChains = ref(false)
function toggleChain(key: string) {
  const s = new Set(openChains.value)
  if (s.has(key)) s.delete(key)
  else s.add(key)
  openChains.value = s
}
watch(expandAllChains, (all) => {
  openChains.value = all ? new Set(LIGHT_ORDER) : new Set()
})

const lightResponse = computed(() => {
  const st = currentLightState.value
  if (!st) return ''
  const head = subject.value.trim() ? `就「${subject.value.trim()}」而言，` : ''
  const tail = st.insights[0] || ''
  return `${st.label}（${st.level} · ${st.score}）：${head}${tail}`
})

const behavior = ref('')
const translation = ref('')
const translations = [
  '这段记录里，还可以继续写下当时的动作、停顿或一句话。',
  '这里留下了一次切换或停顿的痕迹。',
  '可以把当下最明显的感受、念头或动作继续补在这里。',
  '这段停留可以继续补下身体反应、念头变化或注意力切换。',
  '这个片段里，真正重要的可能不是"做了什么"，而是"停下来之前"你在想什么。',
  '你注意到自己停了一下——这个停顿里可能藏着什么信息。',
]
function hashStr(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}
function translateB() {
  // 确定性：同一段行为文字始终给出同一句回看，避免随机抖动
  translation.value = translations[hashStr(behavior.value) % translations.length]
}

// trackStorage() 必须写在 getter 内：loadSchema 不碰任何 ref，
// 不建立依赖边则 computed 永久缓存（回顾列表不刷新且零报错）。
const recentSessions = computed(() => {
  trackStorage()
  return storage.getSessions().filter((s) => s.status === 'completed')
})
const recentCount = computed(() => Math.min(recentSessions.value.length, 20))
const breadth = computed(() =>
  clampInt(20 + fourLightsInput.value.focusTagVariety * 10 + wordMirrorWords.value.length * 3),
)
const depth = computed(() =>
  clampInt(15 + fourLightsInput.value.avgFocusDurationMin * 2 + fourLightsInput.value.reflectionRecentCount * 4),
)
const flexibility = computed(() =>
  clampInt(20 + fourLightsInput.value.focusModeVariety * 18 + fourLightsInput.value.meditationSessions * 1.5),
)

function saveReflection() {
  if (!reflectionBody.value.trim()) return
  reflections.value.unshift({
    id: `ref${Date.now()}${Math.random().toString(36).slice(2, 5)}`,
    title: reflectionTitle.value.trim(),
    body: reflectionBody.value.trim(),
    at: new Date().toISOString(),
  })
  reflections.value = reflections.value.slice(0, 30)
  reflectionsStore.save()
  reflectionTitle.value = ''
  reflectionBody.value = ''
}

function deleteReflection(id: string) {
  reflections.value = reflections.value.filter(r => r.id !== id)
  reflectionsStore.save()
}

// ===== 字镜墙 / 素镜墙 双模 =====
const mirrorMode = usePersistedView<'word' | 'plain'>('cognitionHall', 'word')

interface WordMirrorEntry {
  id: string
  word: string
  meaning: string
  context: string
  count: number
  connections: string[]
  at: string
}
const wordMirrorWords = ref<WordMirrorEntry[]>([])

interface WordHistoryEntry {
  id: string
  behavior: string
  at: string
}
const wordHistory = ref<WordHistoryEntry[]>([])

const maxWordCount = computed(() => {
  if (!wordMirrorWords.value.length) return 1
  return Math.max(...wordMirrorWords.value.map(w => w.count), 1)
})

function freqPercent(count: number): number {
  return Math.round((count / maxWordCount.value) * 100)
}

function loadWordMirror() {
  try {
    wordMirrorWords.value = storage.getKV<WordMirrorEntry[]>('hf:word_mirror', [])
  } catch {
    wordMirrorWords.value = []
  }
}

function loadWordHistory() {
  try {
    wordHistory.value = storage.getKV<WordHistoryEntry[]>('hf:word_history', [])
    // 按时间倒序排列
    wordHistory.value.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
  } catch {
    wordHistory.value = []
  }
}

function clampInt(n: number): number {
  if (!isFinite(n)) return 0
  return Math.max(0, Math.min(100, Math.round(n)))
}

function fmt(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

onMounted(() => { reflectionsStore.load(); loadWordMirror(); loadWordHistory() })
</script>

<style scoped>
.cog {
  --cog-text: #f0e6d8;
  --cog-text-secondary: #c4b8a8;
  --cog-text-muted: #8a7e72;
  --cog-accent: var(--accent);
  --cog-accent-text: var(--accent-text);
  --cog-bg-card: var(--card-bg);
  --cog-border-card: rgba(var(--accent-rgb), 0.08);
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  min-height: 100%;
  background: transparent;
  color: var(--cog-text);
  font-family: inherit;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .cog { max-width: var(--hf-content-width-wide, 860px); }
}

:deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}
/* 氛围背景层 */
.cog-ambient {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}
.cog-glow {
  position: absolute;
  pointer-events: none;
}
.cog-glow--top {
  top: -80px;
  left: 50%;
  transform: translateX(-50%);
  width: 400px;
  height: 250px;
  background: radial-gradient(ellipse at center, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
}
.cog-glow--mid {
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 350px;
  height: 350px;
  background: radial-gradient(circle at center, rgba(var(--accent-rgb), 0.04) 0%, transparent 70%);
}
.cog-glow--bot {
  bottom: -80px;
  left: 50%;
  transform: translateX(-50%);
  width: 450px;
  height: 200px;
  background: radial-gradient(ellipse at center, rgba(var(--accent-rgb), 0.04) 0%, transparent 70%);
}

/* SVG 装饰层 */
.cog-svg-decor {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.cog-svg-decor svg {
  width: 100%;
  max-width: 600px;
  height: 100%;
  max-height: 100dvh;
  opacity: 0.7;
}

/* 光点浮动 */
.cog-particle {
  animation: cog-particle-float 6s var(--hf-ease-in-out) infinite;
}
.cog-particle--1 { animation-delay: 0s; }
.cog-particle--2 { animation-delay: -0.5s; }
.cog-particle--3 { animation-delay: -1s; }
.cog-particle--4 { animation-delay: -1.5s; }
.cog-particle--5 { animation-delay: -2s; }
.cog-particle--6 { animation-delay: -2.5s; }
.cog-particle--7 { animation-delay: -3s; }
.cog-particle--8 { animation-delay: -3.5s; }
.cog-particle--9 { animation-delay: -4s; }
.cog-particle--10 { animation-delay: -4.5s; }
.cog-particle--11 { animation-delay: -1.2s; }
.cog-particle--12 { animation-delay: -2.8s; }
@keyframes cog-particle-float {
  0%, 100% { transform: translateY(0); opacity: 0.05; }
  50% { transform: translateY(-12px); opacity: 0.1; }
}

/* 素镜反射线呼吸 */
.cog-mirror-lines {
  animation: mirror-breathe 5s var(--hf-ease-in-out) infinite;
}
@keyframes mirror-breathe {
  0%, 100% { opacity: 0.02; }
  50% { opacity: 0.05; }
}

.cog > * {
  position: relative;
  z-index: var(--hf-z-raised);
}
.cog-overview {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl);
}
.cog-overview-card {
  flex: 1;
  text-align: center;
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--cog-bg-card);
  border: 1px solid var(--cog-border-card);
}
.cog-overview-num {
  display: block;
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-medium);
  color: var(--cog-accent-text);
  line-height: 1.2;
}
.cog-overview-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--w2-cog-overview-label-fg, var(--cog-text-secondary));
  margin-top: var(--hf-s-xs);
}
section {
  margin-bottom: var(--hf-s-2xl);
}
section h3 {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--cog-text-secondary);
  margin-bottom: var(--hf-s-sm);
  opacity: 0.85;
}
.cog-hint {
  font-size: var(--hf-f-xs);
  color: var(--cog-text-muted);
  margin-bottom: var(--hf-s-sm);
}
.cog-input {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--cog-border-card);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.25);
  color: var(--cog-text);
  font-family: inherit;
  font-size: var(--hf-f-base);
  outline: none;
  resize: vertical;
  line-height: 1.6;
  box-sizing: border-box;
}
.cog-input:focus {
  border-color: rgba(var(--accent-rgb), 0.3);
}
.cog-light-btns {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}
.cog-light-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--cog-text-muted);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.cog-light-btn:hover {
  color: var(--cog-accent-text);
  border-color: rgba(var(--accent-rgb), 0.25);
}
.cog-light-btn.active {
  border-color: var(--cog-accent);
  background: rgba(var(--accent-rgb), 0.13);
  color: var(--cog-accent-text);
}
.cog-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--cog-accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md);
}
.cog-btn:hover {
  background: rgba(var(--accent-rgb), 0.18);
}
.cog-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.cog-light-result {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid;
  background: rgba(var(--bg-card-rgb), 0.3);
  margin-top: var(--hf-s-sm);
}
.cog-light-result p {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  margin: 0;
  color: var(--cog-text-secondary);
}
.cog-chart-grid {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}
.cog-mini-chart {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.cog-mini-chart span {
  width: 40px;
  color: var(--cog-text-muted);
}
.cog-mini-bar {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--bg-card-rgb), 0.5);
  overflow: hidden;
}
.cog-mini-bar div {
  height: 100%;
  border-radius: var(--hf-r-xs);
  transition: width calc(var(--hf-motion-2xl) + 100ms);
}
.cog-chart-hint {
  font-size: var(--hf-f-xs);
  color: var(--cog-text-muted);
  margin-top: var(--hf-s-xs);
}
.cog-reflection-input {
  margin-bottom: var(--hf-s-lg);
}
.cog-reflection-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cog-reflection-card {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--cog-bg-card);
  border: 1px solid var(--cog-border-card);
  border-left: 2px solid rgba(var(--accent-rgb), 0.25);
}
.cog-reflection-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-xs);
}
.cog-reflection-header strong {
  font-size: var(--hf-f-sm);
  color: var(--cog-text);
}
.cog-tiny-btn {
  width: 22px;
  height: 22px;
  border-radius: var(--hf-r-xs);
  border: none;
  background: transparent;
  color: var(--cog-text-muted);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
  min-width: 24px;
}
.cog-tiny-btn:hover {
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--cog-accent-text);
}
.cog-reflection-body {
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--cog-text-secondary);
  margin: 0;
}
.cog-reflection-date {
  font-size: var(--hf-f-xs);
  color: var(--cog-text-muted);
  margin-top: var(--hf-s-xs);
  display: block;
}

/* === 字镜墙 / 素镜墙 双模 === */
.cog-dual-mirror {
  margin-top: var(--hf-s-xs);
}

/* 模式切换 */
.cog-mirror-toggle {
  display: flex;
  gap: 0;
  margin-bottom: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  overflow: hidden;
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: rgba(var(--bg-card-rgb), 0.25);
}
.cog-mirror-tab {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) 0;
  border: none;
  background: transparent;
  color: var(--cog-text-muted);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg);
  position: relative;
}
.cog-mirror-tab:first-child {
  border-right: 1px solid rgba(var(--accent-rgb), 0.08);
}
.cog-mirror-tab.active {
  background: rgba(var(--accent-rgb), 0.13);
  color: var(--cog-accent-text);
}
.cog-mirror-tab:hover:not(.active) {
  color: var(--cog-text-secondary);
}
.cog-mirror-tab-icon {
  font-size: var(--hf-icon-micro);
  font-weight: var(--hf-fw-medium);
}
.cog-mirror-tab-label {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
}

/* ===== 字镜墙 ===== */

/* 词频概览 */
.cog-word-freq {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--cog-bg-card);
  border: 1px solid var(--cog-border-card);
  margin-bottom: var(--hf-s-md);
}
.cog-word-freq-title {
  font-size: var(--hf-f-xs);
  color: var(--cog-text-muted);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 1px;
}
.cog-word-freq-bars {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cog-word-freq-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cog-word-freq-word {
  width: 56px;
  font-size: var(--hf-f-xs);
  color: var(--cog-text-secondary);
  text-align: right;
  flex-shrink: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cog-word-freq-bar-track {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--bg-card-rgb), 0.5);
  overflow: hidden;
}
.cog-word-freq-bar-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.5), var(--cog-accent));
  transition: width var(--hf-motion-3xl) var(--hf-ease-base);
  min-width: 4px;
}
.cog-word-freq-count {
  width: 24px;
  font-size: var(--hf-f-xs);
  color: var(--cog-text-muted);
  text-align: left;
  flex-shrink: 0;
}

/* 词语卡片网格 */
.cog-word-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: var(--hf-s-sm);
}
.cog-word-card {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--cog-bg-card);
  border: 1px solid var(--cog-border-card);
  transition: border-color var(--hf-motion-lg), box-shadow var(--hf-motion-lg);
  position: relative;
}
.cog-word-card-connected {
  border-left: 2px solid rgba(var(--accent-rgb), 0.3);
}
.cog-word-card:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  box-shadow: 0 0 20px rgba(var(--accent-rgb), 0.04);
}
.cog-word-card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-xs);
}
.cog-word-word {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--cog-accent-text);
  letter-spacing: 1px;
}
.cog-word-count-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--cog-accent-text);
}
.cog-word-meaning {
  font-size: var(--hf-f-xs);
  color: var(--cog-text-secondary);
  line-height: 1.5;
  margin-bottom: var(--hf-s-xs);
}
.cog-word-context {
  font-size: var(--hf-f-xs);
  color: var(--cog-text-muted);
  line-height: 1.5;
  margin-bottom: var(--hf-s-xs);
  font-style: italic;
}
.cog-word-connections {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-xs);
}
.cog-word-conn-label {
  font-size: var(--hf-f-micro);
  color: var(--cog-text-muted);
}
.cog-word-conn-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(124, 92, 252, 0.1);
  color: rgba(124, 92, 252, 0.8);
  border: 1px solid rgba(124, 92, 252, 0.15);
}
.cog-word-date {
  font-size: var(--hf-f-micro);
  color: var(--cog-text-muted);
  opacity: 0.6;
}

/* ===== 素镜墙 ===== */
.cog-plain-mirror {
  position: relative;
}
.cog-plain-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.cog-plain-card {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--cog-bg-card);
  border: 1px solid var(--cog-border-card);
  transition: border-color var(--hf-motion-md);
}
.cog-plain-card:hover {
  border-color: rgba(var(--accent-rgb), 0.12);
}
.cog-plain-time-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}
.cog-plain-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.4);
  flex-shrink: 0;
}
.cog-plain-time {
  font-size: var(--hf-f-xs);
  color: var(--cog-text-muted);
  opacity: 0.7;
}
.cog-plain-behavior {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: var(--cog-text-secondary);
  margin: 0;
  padding-left: var(--hf-s-md);
}

/* === 响应式：双模镜像 === */
@media (max-width: 639px) {
  .cog-word-grid {
    grid-template-columns: 1fr;
  }
  .cog-mirror-tab {
    padding: var(--hf-s-sm) 0;
  }
}

/* === F4 四束光思考链 === */
.cog-reasoning-chain { margin-bottom: var(--hf-s-2xl); }
.crc-controls { display: flex; justify-content: flex-end; margin-bottom: var(--hf-s-sm); }
.crc-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.crc-toggle:hover { color: var(--cog-accent-text); border-color: rgba(var(--accent-rgb), 0.85); }
.crc-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.crc-item {
  border-radius: var(--hf-r-md);
  background: var(--cog-bg-card);
  border: 1px solid var(--cog-border-card);
  overflow: hidden;
}
.crc-head {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-md);
  background: transparent;
  border: none;
  cursor: pointer;
  font-family: inherit;
  text-align: left;
}
.crc-icon { font-size: var(--hf-icon-micro); color: var(--w2-crc-icon-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.9)); }
.crc-label { flex: 1; font-size: var(--hf-f-sm); color: var(--cog-text); font-weight: var(--hf-fw-medium); }
.crc-level { font-size: var(--hf-f-xs); opacity: 0.85; color: var(--w2-crc-level-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.9)); }
.crc-caret { font-size: var(--hf-f-xs); opacity: 0.8; color: var(--cog-text-muted); } /* W2: 0.4 deep glyph 1.74->3.48 (need 3); light override 0.9 unchanged */
.crc-steps { list-style: none; margin: 0; padding: var(--hf-s-xs) var(--hf-s-md) var(--hf-s-md); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.crc-step { display: flex; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); line-height: 1.6; color: var(--cog-text-secondary); }
.crc-step-idx {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--cog-accent-text);
  font-size: var(--hf-f-micro);
  display: flex;
  align-items: center;
  justify-content: center;
}
.crc-fade-enter-active, .crc-fade-leave-active { transition: opacity var(--hf-motion-lg) var(--hf-ease-base); }
.crc-fade-enter-from, .crc-fade-leave-to { opacity: 0; }

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .cog-overview { gap: var(--hf-s-sm); }
  .cog-overview-card { padding: var(--hf-s-md) var(--hf-s-sm); }
  .cog-chart-grid { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .cog-overview { flex-direction: column; }
  section h3 { font-size: var(--hf-f-xs); }
}

@media (max-width: 480px) {
  .cog-overview { flex-direction: column; gap: var(--hf-s-xs); }
}
/* ===== 冥想分析（模块集成） ===== */
.cog-meditation-section { margin-bottom: var(--hf-s-2xl); position: relative; z-index: var(--hf-z-raised); }
.cog-meditation-section h3 { font-size: var(--hf-f-base); font-weight: var(--hf-fw-regular); color: rgba(var(--accent-rgb), 0.85); letter-spacing: 1px; margin-bottom: var(--hf-s-sm); }
.cog-meditation-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm); }
.cog-med-stat { padding: var(--hf-s-md) var(--hf-s-sm); border-radius: var(--hf-r-md); background: var(--card-bg); border: 1px solid rgba(var(--accent-rgb), 0.08); text-align: center; }
.cog-med-num { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-medium); color: var(--accent); display: block; }
.cog-med-num small { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-regular); opacity: 0.6; margin-left: var(--hf-s-xxs); }
.cog-med-label { font-size: var(--hf-f-micro); color: rgba(var(--accent-rgb), 0.85); margin-top: var(--hf-s-xxs); display: block; }
.cog-med-mood { margin-top: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.04); display: flex; justify-content: space-between; align-items: center; }
.cog-med-mood-label { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); }
.cog-med-mood-value { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); }
.cog-med-mood-value.positive { color: var(--success); }
.cog-med-mood-value.negative { color: var(--error); }

@media (max-width: 639px) {
  .cog-meditation-grid { grid-template-columns: repeat(2, 1fr); }
}

/* ---- 浅底适配（W1 第四批）----
   组件私有色板不随全局令牌翻转 ⇒ 浅底上仍是深底/浅字。
   本块按语义给出浅底档：深底面板底→浅色面板底、浅色文字→深墨、
   强调色→保色相深色、装饰辉光→减弱、边框→深墨弱边框。
   ⚠️ 必须用**后代选择器**（[data-bg="light"] .root）：
      scoped 会给选择器末尾加 [data-v-xxx]，写成裸 [data-bg="light"] {…}
      会编译成 [data-bg="light"][data-v-xxx] ⇒ 永不匹配（<html> 无 data-v）。
   值守恒：仅新增浅底覆写块，深底态取值完全不变。 */
[data-bg="light"] .cog {
  --cog-text: #1f1b16;
  --cog-text-secondary: rgba(31, 27, 22, 0.62);
  --cog-text-muted: rgba(62, 52, 40, 0.9); /* W2 cognition：0.45 实测 2.8 → 深墨 0.9 = 8.6 */
  --w2-cog-overview-label-fg: rgba(62, 52, 40, 0.9); /* 深底 overview-label 换 secondary 令牌后，浅底锁回原深墨值 */
}
[data-bg="light"] .crc-icon,
[data-bg="light"] .crc-level { color: #6b4710; } /* 内联 st.color 金 rgb(240,192,64) 浅底 1.5 → 深金保语义 */
[data-bg="light"] .crc-caret { opacity: 0.9; } /* 0.4 稀释 × muted 0.45 过低 → 提 opacity */
</style>