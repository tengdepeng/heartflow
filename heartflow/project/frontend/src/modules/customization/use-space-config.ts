import { ref, computed } from 'vue'
import type { DimensionConfig } from './types'
import {
  getPresetById,
  getSpaceConfigs, getActiveConfig, setActiveConfigId,
  createSpaceConfig, deleteSpaceConfig, duplicateSpaceConfig, updateSpaceConfig,
} from './index'
import { useLayoutTemplates, LAYOUT_TYPE_META } from './index'
import { dimLabel } from './space-view-meta'

export interface SpaceConfigDeps {
  recordActivity: (type: string, detail: string, id?: string) => void
  layoutTemplates: ReturnType<typeof useLayoutTemplates>
}

/** 空间配置 · 布局模板与维度编辑（从 SpaceCustomizer.vue 抽出） */
export function useSpaceConfig(deps: SpaceConfigDeps) {
  // 空间布局模板库（原孤儿：有数据与坐标但无 UI；2026-12-02 接可见切换 + 真实预览）
  const layoutTemplates = deps.layoutTemplates
  const allLayouts = computed(() => layoutTemplates.getAllLayouts())
  const layoutTypeMeta = LAYOUT_TYPE_META
  const activeLayoutId = ref(layoutTemplates.getActiveLayout().id)
  const activeLayoutPositions = computed(() => layoutTemplates.getActiveLayout().roomPositions)
  const activeLayoutName = computed(() => layoutTemplates.getActiveLayout().name)
  function setActiveLayout(id: string) {
    layoutTemplates.setActiveLayout(id)
    activeLayoutId.value = id
  }

  const spaceConfigs = ref(getSpaceConfigs())
  const activeConfig = ref(getActiveConfig())
  const editingConfigId = ref<string | null>(null)

  const editingConfig = computed(() => {
    if (!editingConfigId.value) return null
    return spaceConfigs.value.find(c => c.id === editingConfigId.value) ?? null
  })

  function refresh() {
    spaceConfigs.value = getSpaceConfigs()
    activeConfig.value = getActiveConfig()
  }

  // ---- 配置操作 ----
  function applyPresetTemplate(presetId: string) {
    const preset = getPresetById(presetId)
    if (!preset) return
    const config = createSpaceConfig({
      name: preset.name,
      description: preset.description,
      presetId: preset.id,
      dimensions: JSON.parse(JSON.stringify(preset.dimensions)),
    })
    setActiveConfigId(config.id)
    refresh()
  }

  function createNewConfig() {
    const name = prompt('输入配置名称：')
    if (!name) return
    const config = createSpaceConfig({ name, description: '', presetId: '', dimensions: [] })
    setActiveConfigId(config.id)
    refresh()
  }

  function activateConfig(id: string) {
    setActiveConfigId(id)
    refresh()
  }

  function duplicateConfig(id: string) {
    duplicateSpaceConfig(id)
    refresh()
  }

  function deleteConfig(id: string) {
    deleteSpaceConfig(id)
    if (editingConfigId.value === id) editingConfigId.value = null
    refresh()
  }

  // ---- 维度编辑 ----
  function startEditing(id: string) {
    editingConfigId.value = id
  }

  function stopEditing() {
    editingConfigId.value = null
  }

  /** 获取指定维度的配置对象 */
  function getDimension(dim: string): DimensionConfig | undefined {
    if (!editingConfig.value) return undefined
    return editingConfig.value.dimensions.find(d => d.dimension === dim)
  }

  /** 获取维度选项值 */
  function getDimOption(dim: string, key: string, def: any): any {
    const d = getDimension(dim)
    if (!d || !d.options) return def
    return d.options[key] ?? def
  }

  /** 设置维度选项值 */
  function setDimOption(dim: string, key: string, value: any) {
    if (!editingConfig.value) return
    const cfg = editingConfig.value
    let d = cfg.dimensions.find(dd => dd.dimension === dim)
    if (!d) {
      d = {
        dimension: dim as any,
        label: dimLabel(dim),
        icon: '',
        options: {},
      }
      cfg.dimensions.push(d)
    }
    if (!d.options) d.options = {}
    d.options[key] = value
  }

  function toggleRoom(roomKey: string) {
    const rooms: string[] = getDimOption('structure', 'rooms', [])
    const idx = rooms.indexOf(roomKey)
    if (idx >= 0) rooms.splice(idx, 1)
    else rooms.push(roomKey)
    setDimOption('structure', 'rooms', [...rooms])
  }

  function toggleFeature(featKey: string) {
    const enabled: string[] = getDimOption('features', 'enabled', [])
    const idx = enabled.indexOf(featKey)
    if (idx >= 0) enabled.splice(idx, 1)
    else enabled.push(featKey)
    setDimOption('features', 'enabled', [...enabled])
  }

  function toggleScene(sceneKey: string) {
    const presets: string[] = getDimOption('scene', 'presets', [])
    const idx = presets.indexOf(sceneKey)
    if (idx >= 0) presets.splice(idx, 1)
    else presets.push(sceneKey)
    setDimOption('scene', 'presets', [...presets])
  }

  function saveDimensionChanges() {
    if (!editingConfig.value) return
    const cfg = editingConfig.value
    updateSpaceConfig(cfg.id, {
      dimensions: JSON.parse(JSON.stringify(cfg.dimensions)),
    })
    deps.recordActivity('dimension_edited', `编辑了「${cfg.name}」的维度配置`, cfg.id)
    stopEditing()
    refresh()
  }

  return {
    layoutTemplates, allLayouts, layoutTypeMeta, activeLayoutId,
    activeLayoutPositions, activeLayoutName, setActiveLayout,
    spaceConfigs, activeConfig, editingConfigId, editingConfig, refresh,
    applyPresetTemplate, createNewConfig, activateConfig, duplicateConfig, deleteConfig,
    startEditing, stopEditing, getDimension, getDimOption, setDimOption,
    toggleRoom, toggleFeature, toggleScene, saveDimensionChanges,
  }
}
