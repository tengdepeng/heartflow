<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance cw">
    <RoomLayout title="造物工坊" kicker="八般造物，一处打理">
      <template #meta>
        <p class="cw-lead">主题、模板、载体、组件、插件与空间布局——你的每一份自定义，都在这里。</p>
      </template>

      <div class="cw-shell">
        <nav class="cw-nav" role="tablist" aria-label="造物分区">
          <button
            v-for="t in tabs"
            :key="t.id"
            type="button"
            role="tab"
            :aria-selected="activeTab === t.id"
            :class="['cw-tab', { 'is-on': activeTab === t.id }]"
            @click="setTab(t.id)"
          >
            <span class="cw-tab-icon" aria-hidden="true">{{ t.icon }}</span>
            <span class="cw-tab-label">{{ t.label }}</span>
          </button>
        </nav>

        <section class="cw-stage" role="tabpanel" :aria-label="currentTab?.label">
          <component :is="currentComp" :embedded="true" />
        </section>
      </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import RoomLayout from '../components/RoomLayout.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { getKV, setKV } from '../engine/storage/kv'

const { entranceClass, entranceRef } = useViewEntrance()
const route = useRoute()
const router = useRouter()

const TAB_KEY = 'hf:creation:active-tab'

// B 批：八工具合一，按 tab 懒加载，避免一次渲染 ~7900 行
const tabs = [
  { id: 'style-market', label: '主题风格', icon: '🎨', comp: defineAsyncComponent(() => import('./StyleMarket.vue')) },
  { id: 'template-market', label: '房间模板', icon: '📐', comp: defineAsyncComponent(() => import('./TemplateMarket.vue')) },
  { id: 'carrier-editor', label: '载体', icon: '🛠', comp: defineAsyncComponent(() => import('./CarrierEditor.vue')) },
  { id: 'component-market', label: '组件', icon: '🧩', comp: defineAsyncComponent(() => import('./ComponentMarket.vue')) },
  { id: 'plugin-market', label: '插件', icon: '⛓', comp: defineAsyncComponent(() => import('./PluginMarket.vue')) },
  { id: 'app-space', label: '应用空间', icon: '🗂', comp: defineAsyncComponent(() => import('./AppSpace.vue')) },
  { id: 'space-customizer', label: '空间布局', icon: '🧭', comp: defineAsyncComponent(() => import('./SpaceCustomizer.vue')) },
  { id: 'decoration-workshop', label: '装修', icon: '🏛', comp: defineAsyncComponent(() => import('./DecorationWorkshop.vue')) },
]

const isValidTab = (id: unknown): id is string => typeof id === 'string' && tabs.some((t) => t.id === id)
const initial = route.query.tab ?? getKV<string>(TAB_KEY, tabs[0].id)
const activeTab = ref(isValidTab(initial) ? initial : tabs[0].id)
const currentTab = computed(() => tabs.find((t) => t.id === activeTab.value)!)
const currentComp = computed(() => currentTab.value.comp)

function setTab(id: string) {
  activeTab.value = id
  setKV(TAB_KEY, id)
  if (route.query.tab !== id) {
    void router.replace({ path: route.path, query: { ...route.query, tab: id } })
  }
}

watch(() => route.query.tab, (v) => {
  if (isValidTab(v) && v !== activeTab.value) activeTab.value = v
})
</script>

<style scoped>
.cw { position: relative; max-width: 1180px; margin: 0 auto; padding: var(--hf-s-2xl) var(--hf-s-xl) var(--hf-s-6xl); }
.cw-lead { margin: 0; font-size: var(--hf-f-sm); color: var(--text-secondary); }

.cw-shell { display: grid; grid-template-columns: 190px minmax(0, 1fr); gap: var(--hf-s-lg); align-items: start; }
.cw-nav { position: sticky; top: var(--hf-s-md); display: flex; flex-direction: column; gap: var(--hf-s-xxs); padding: var(--hf-s-sm); border-radius: var(--hf-r-lg); background: var(--card-bg, rgba(18, 14, 11, 0.6)); border: 1px solid var(--border, rgba(255, 255, 255, 0.08)); }
.cw-tab { display: flex; align-items: center; gap: var(--hf-s-sm); width: 100%; padding: var(--hf-s-sm) var(--hf-s-md); border: 1px solid transparent; border-radius: var(--hf-r-md); background: transparent; color: var(--text-secondary); font: inherit; font-size: var(--hf-f-sm); text-align: left; cursor: pointer; transition: border-color var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base), color var(--hf-motion-md) var(--hf-ease-base); }
.cw-tab:hover { color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); background: var(--hf-overlay-white-2); }
.cw-tab.is-on { color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.12); }
.cw-tab:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.cw-tab-icon { flex: none; font-size: var(--hf-f-sm); }
.cw-tab-label { min-width: 0; }

.cw-stage { min-width: 0; min-height: 320px; }

@media (max-width: 900px) {
  .cw-shell { grid-template-columns: 1fr; }
  .cw-nav { position: static; flex-direction: row; overflow-x: auto; }
  .cw-tab { flex: none; width: auto; }
}
</style>
