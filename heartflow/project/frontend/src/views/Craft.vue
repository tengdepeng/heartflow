<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance craft">
    <div data-enter class="craft-ambient" aria-hidden="true">
      <div class="craft-glow craft-glow--top"></div>
      <div class="craft-glow craft-glow--bottom"></div>
      <!-- 木纹 SVG -->
      <div class="craft-wood-grain" aria-hidden="true">
        <svg viewBox="0 0 400 800" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" stroke-width="0.5" opacity="0.03">
            <path d="M0,40 Q100,20 200,60 Q300,100 400,50" />
            <path d="M0,120 Q120,100 240,140 Q340,170 400,130" />
            <path d="M0,200 Q80,220 200,180 Q320,150 400,200" />
            <path d="M0,280 Q140,260 260,300 Q360,330 400,290" />
            <path d="M0,360 Q100,340 200,380 Q320,410 400,370" />
            <path d="M0,440 Q130,420 230,460 Q350,490 400,450" />
            <path d="M0,520 Q90,500 210,540 Q330,570 400,530" />
            <path d="M0,600 Q110,580 220,620 Q340,650 400,610" />
            <path d="M0,680 Q120,660 240,700 Q350,730 400,690" />
            <path d="M0,760 Q80,740 200,780 Q320,800 400,760" />
          </g>
        </svg>
      </div>
      <!-- 浮动工具图标 -->
      <div class="craft-tool craft-tl-1">🔨</div>
      <div class="craft-tool craft-tl-2">⚒</div>
      <div class="craft-tool craft-tl-3">🔧</div>
      <div class="craft-tool craft-tl-4">🪚</div>
      <!-- 木屑粒子 -->
      <div class="craft-sawdust craft-sd-1"></div>
      <div class="craft-sawdust craft-sd-2"></div>
      <div class="craft-sawdust craft-sd-3"></div>
      <div class="craft-sawdust craft-sd-4"></div>
      <div class="craft-sawdust craft-sd-5"></div>
    </div>

    <!-- 通用氛围光晕 -->
    <div data-enter class="craft-atmos" aria-hidden="true">
      <div class="atmos-warm-glow"></div>
      <div class="atmos-work-light"></div>
    </div>

    <!-- H 批：材质工坊并入匠庐，顶部 hub-nav 切内嵌视图 -->
    <div class="cf-hub-nav" data-enter>
      <button v-for="v in embeddedViews" :key="v.id" type="button" class="cf-hub-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
        <span class="cf-hub-icon">{{v.icon}}</span><span>{{v.label}}</span>
      </button>
    </div>

    <div v-if="activeEmbedded" class="cf-embedded-panel" data-test="embedded-panel">
      <div class="cf-embedded-bar">
        <button type="button" class="cf-embedded-back" data-test="embedded-back" @click="setEmbedded('')">← 返回匠庐</button>
        <span class="cf-embedded-title">{{ currentEmbedded?.label }}</span>
      </div>
      <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
    </div>

    <!-- 统一房间壳层：RoomLayout 提供标准化头部 + 面包屑（家 › 当前房间） -->
    <RoomLayout v-else
      :title="roomData?.name ?? ''"
      :subtitle="roomData?.description"
      kicker="从更漏 · 工作日志中锻造出的作品"
      :breadcrumb="breadcrumb"
      data-enter
      @navigate="onCrumb"
    >
      <CraftStatsOverview />
      <!-- 匠庐·桥接驾驶舱（INCR-386 补挂载孤儿桥接面板 CraftBridgePanel：useCraftBridge 聚合 craftHealth 匠庐健康度/dashboard 工坊仪表/synthesisEfficiencies 合成效率/workRecommendations 作品指引, Craft.vue 原仅 CraftStatsOverview 4 项基础统计+专项子面板, 桥接层驾驶舱聚合面零呈现, 真缺口） -->
      <CraftBridgePanel />
      <!-- 匠庐档案（craft-analytics：概览/状态/类型/进化/节律/健康/洞察/标签） -->
      <CraftArchivePanel />
      <CraftWorkbench />
      <CraftWipBench />
      <CraftExhibitionShelf />
      <CraftEvolutionTimeline />
      <!-- 材料库（craft/materials 引擎：材料种类/库存/低库存预警/添加消耗/来源标签，INCR-209） -->
      <CraftMaterialsPanel />
      <!-- 高级工坊（craft/craft-advanced 引擎：创作分析/类型分布/月度趋势/灵感追踪/版本留档，INCR-210） -->
      <CraftAdvancedPanel />
      <!-- 灵感整理剧本（inspiration-script 引擎：速记入库→节拍卡→分场剧本，借鉴 flomo/幕布/剧云；独立 KV + 开关默认开） -->
      <InspirationScriptPanel />
      <CraftScenePresets />
      <WorkFormModal />

      <!-- 底部铭文 -->
      <footer class="craft-colophon">
        <div class="colophon-ornament">
          <span class="orn-line"></span>
          <span class="orn-diamond">✦</span>
          <span class="orn-line"></span>
        </div>
        <p class="colophon-text">匠人匠心 · 成果为证</p>
      </footer>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import '../components/craft/craft-shared.css'
import { computed, ref, watch, defineAsyncComponent, provide } from 'vue'
import { useCraftUi, CRAFT_UI_KEY } from '../modules/craft/useCraftUi'
import { useRoute, useRouter } from 'vue-router'
import { getKV, setKV } from '../engine/storage/kv'
import RoomLayout from '../components/RoomLayout.vue'
import type { BreadcrumbItem } from '../components/RoomHeader.vue'
import CraftStatsOverview from '../components/craft/CraftStatsOverview.vue'
import CraftBridgePanel from '../components/CraftBridgePanel.vue'
import CraftArchivePanel from '../components/CraftArchivePanel.vue'
import CraftWorkbench from '../components/craft/CraftWorkbench.vue'
import CraftWipBench from '../components/craft/CraftWipBench.vue'
import CraftMaterialsPanel from '../components/craft/CraftMaterialsPanel.vue'
import CraftAdvancedPanel from '../components/craft/CraftAdvancedPanel.vue'
import InspirationScriptPanel from '../components/craft/InspirationScriptPanel.vue'
import CraftExhibitionShelf from '../components/craft/CraftExhibitionShelf.vue'
import CraftEvolutionTimeline from '../components/craft/CraftEvolutionTimeline.vue'
import CraftScenePresets from '../components/craft/CraftScenePresets.vue'
import WorkFormModal from '../components/craft/WorkFormModal.vue'

const ui = useCraftUi()

// H 批：原 /material-workshop 并入本房间为内嵌视图
const route = useRoute()
const router = useRouter()
const EMBEDDED_KEY = 'hf:craft:active-view'
const embeddedViews = [
  { id: 'material-workshop', label: '材质工坊', icon: '◈', comp: defineAsyncComponent(() => import('./MaterialWorkshop.vue')) },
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
provide(CRAFT_UI_KEY, ui)
const { entranceRef, entranceClass, nav, roomData } = ui

const breadcrumb = computed<BreadcrumbItem[]>(() => [
  { label: '家', icon: '🏠', to: 'home-space', roomId: 'home-space' },
  { label: roomData.value?.name ?? '', icon: roomData.value?.icon, roomId: roomData.value?.id },
])

function onCrumb(item: BreadcrumbItem) {
  if (item.to) nav.enterRoom(item.to)
}
</script>

<!-- craft-shared.css 改由下方 script 全局 import 一次；子组件各自 <style scoped src> 会把同一份共享样式编译 N 份带独立 data-v 的副本。 -->


<style scoped>
/* H 批：内嵌视图 hub-nav + embedded-panel */
.cf-hub-nav { display: flex; justify-content: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); flex-wrap: wrap; }
.cf-hub-btn { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); border: 1px solid rgba(var(--accent-rgb), 0.1); color: rgba(var(--accent-text-rgb), 0.85); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.cf-hub-btn:hover { border-color: rgba(var(--accent-rgb), 0.25); color: var(--accent-text); }
.cf-hub-btn.is-on { color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.12); }
.cf-hub-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.cf-hub-icon { font-size: var(--hf-icon-sm); }
.cf-embedded-panel { padding: var(--hf-s-lg) var(--hf-s-xl); margin: var(--hf-s-md) 0; border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.12); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); min-height: 320px; }
.cf-embedded-bar { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.cf-embedded-back { padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); color: var(--accent-text); font: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.cf-embedded-back:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.cf-embedded-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
