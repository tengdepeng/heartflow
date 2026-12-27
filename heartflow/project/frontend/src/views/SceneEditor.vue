<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance se">
    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 副标题 / 眉标） -->
    <RoomLayout :headless="shellProps.embedded"
      title="场景编辑器"
      kicker="调整空间的氛围和场景参数"
      :ornament="true"
      data-enter
    >
      <!-- 场景列表 -->
      <section data-enter class="se-section">
        <div class="se-section-header">
          <h3 class="se-section-title">场景列表 ({{ scenes.length }})</h3>
          <button class="hf-btn" @click="addScene">+ 新建场景</button>
        </div>
        <EmptyState
          v-if="scenes.length === 0"
          icon="🎬"
          title="还没有场景"
          hint="新建一个来定义空间氛围"
          :glow="false"
          cta-label=""
        />
        <div v-else class="se-scene-list">
          <div
            v-for="scene in scenes"
            :key="scene.id"
            class="se-scene-card"
            :class="{ active: editingSceneId === scene.id }"
            :style="{ borderLeftColor: scene.atmosphereColor || '#d4a574' }"
            role="button"
            tabindex="0"
            :aria-pressed="editingSceneId === scene.id"
            :aria-label="'编辑场景 ' + scene.name"
            @click="selectScene(scene.id)"
            @keydown.enter.prevent="selectScene(scene.id)"
            @keydown.space.prevent="selectScene(scene.id)"
          >
            <div class="se-scene-header">
              <span class="se-scene-name">{{ scene.name }}</span>
              <span class="se-scene-color" :style="{ background: scene.atmosphereColor || '#d4a574' }"></span>
            </div>
            <p class="se-scene-desc" v-if="scene.description">{{ scene.description }}</p>
          </div>
        </div>
      </section>

      <!-- 编辑面板 -->
      <section class="se-section" v-if="editingScene">
        <h3 class="se-section-title">编辑：{{ editingScene.name }}</h3>
        <div class="se-edit-form">
          <div class="se-field">
            <label class="se-label">场景名称</label>
            <input v-model="editForm.name" class="se-input" aria-label="场景名称" />
          </div>
          <div class="se-field">
            <label class="se-label">描述</label>
            <textarea v-model="editForm.description" class="se-textarea" rows="2" aria-label="场景描述" ></textarea>
          </div>
          <div class="se-field">
            <label class="se-label">氛围光色</label>
            <div class="se-color-row">
              <input v-model="editForm.atmosphereColor" type="color" class="se-color-picker" aria-label="氛围光色" />
              <span class="se-color-value">{{ editForm.atmosphereColor }}</span>
            </div>
          </div>
          <div class="se-field">
            <label class="se-label">过渡动画</label>
            <select v-model="editForm.transition" class="se-select" aria-label="过渡动画" >
              <option value="fade">淡入淡出</option>
              <option value="slide">滑动</option>
              <option value="dissolve">溶解</option>
              <option value="none">无</option>
            </select>
          </div>
          <div class="se-actions">
            <button class="hf-btn primary" @click="saveScene">保存</button>
            <button class="hf-btn danger" @click="removeScene">删除场景</button>
          </div>
        </div>
      </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { ref, reactive, computed, onMounted } from 'vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useScenes } from '../modules/scene'
import { recordDecorationHistory } from '../modules/decoration-history'

const { entranceRef, entranceClass } = useViewEntrance()
const { scenes, load, save } = useScenes()
const editingSceneId = ref<string | null>(null)
const editingScene = computed(() => scenes.value.find(s => s.id === editingSceneId.value) || null)

onMounted(load)

const editForm = reactive({
  name: '',
  description: '',
  atmosphereColor: '#d4a574',
  transition: 'fade',
})

function saveScenes() {
  save()
}

function selectScene(id: string) {
  editingSceneId.value = id
  const scene = scenes.value.find(s => s.id === id)
  if (scene) {
    editForm.name = scene.name
    editForm.description = scene.description || ''
    editForm.atmosphereColor = scene.atmosphereColor || '#d4a574'
    editForm.transition = scene.transition || 'fade'
  }
}

function addScene() {
  const scene = {
    id: `scn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: '新场景',
    description: '',
    atmosphereColor: '#d4a574',
    transition: 'fade',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  scenes.value.push(scene)
  saveScenes()
  selectScene(scene.id)
  recordDecorationHistory('🏞', '新建场景', `创建了场景「${scene.name}」`)
}

function saveScene() {
  const idx = scenes.value.findIndex(s => s.id === editingSceneId.value)
  if (idx === -1) return
  const oldName = scenes.value[idx].name
  scenes.value[idx] = {
    ...scenes.value[idx],
    name: editForm.name,
    description: editForm.description,
    atmosphereColor: editForm.atmosphereColor,
    transition: editForm.transition,
    updatedAt: new Date().toISOString(),
  }
  saveScenes()
  recordDecorationHistory('🏞', '编辑场景', `修改了场景「${oldName}」→「${editForm.name}」`)
}

function removeScene() {
  if (!editingSceneId.value) return
  const removed = scenes.value.find(s => s.id === editingSceneId.value)
  scenes.value = scenes.value.filter(s => s.id !== editingSceneId.value)
  editingSceneId.value = null
  saveScenes()
  if (removed) {
    recordDecorationHistory('🗑', '删除场景', `删除了场景「${removed.name}」`)
  }
}
</script>

<style scoped>
.se {
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  padding: 0;
  min-height: 100%;
  overflow-y: auto;
  background: transparent;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .se { max-width: var(--hf-content-width-wide, 860px); }
}
.se-section { margin-bottom: var(--hf-s-2xl); }
.se-section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--hf-s-sm); }
.se-section-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.8); margin: 0; }
/* 已迁共享 EmptyState */
.se-scene-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.se-scene-card { padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--card-bg); border: 1px solid rgba(var(--accent-rgb), 0.08); border-left: 3px solid rgba(var(--accent-rgb), 0.3); cursor: pointer; transition: all var(--hf-motion-md); }
.se-scene-card:hover { background: rgba(var(--bg-card-hover-rgb), 0.6); }
.se-scene-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.se-scene-card.active { background: rgba(var(--accent-rgb), 0.08); }
.se-scene-header { display: flex; align-items: center; gap: var(--hf-s-sm); }
.se-scene-name { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: rgba(var(--text-primary-rgb), 0.8); flex: 1; }
.se-scene-color { width: 14px; height: 14px; border-radius: 50%; flex-shrink: 0; }
.se-scene-desc { font-size: var(--hf-f-xs); color: var(--text-low); margin: var(--hf-s-xs) 0 0; }
.se-edit-form { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.se-field { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.se-label { font-size: var(--hf-f-xs); color: var(--text-medium); }
.se-input, .se-textarea, .se-select { padding: var(--hf-s-sm) var(--hf-s-sm); border: 1px solid rgba(var(--accent-rgb), 0.12); border-radius: var(--hf-r-sm); background: rgba(var(--bg-card-rgb), 0.5); color: var(--text-high); font-family: inherit; font-size: var(--hf-f-sm); outline: none; }
.se-color-row { display: flex; align-items: center; gap: var(--hf-s-sm); }
.se-color-picker { width: 36px; height: 36px; border: none; border-radius: var(--hf-r-xs); cursor: pointer; background: transparent; }
.se-color-value { font-size: var(--hf-f-xs); color: var(--text-dim); font-family: monospace; }
.se-actions { display: flex; gap: var(--hf-s-sm); }
.se-btn { padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.2); background: rgba(var(--accent-rgb), 0.08); color: var(--accent); font-family: inherit; font-size: var(--hf-f-sm); cursor: pointer; transition: all var(--hf-motion-md); }
.se-btn:hover { background: rgba(var(--accent-rgb), 0.15); }
.se-btn.primary { background: rgba(var(--accent-rgb), 0.12); }
.se-btn.danger { color: rgba(var(--danger-rgb), .7); border-color: rgba(var(--danger-rgb), .2); }
.se-btn.danger:hover { background: rgba(var(--danger-rgb), .1); }
</style>
