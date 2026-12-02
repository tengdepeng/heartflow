import { computed, reactive, ref, type Ref, type ComputedRef } from 'vue'
import { useRouter } from 'vue-router'
import { storage } from '../../engine/storage'
import {
  advisorCarrierStageOf, carrierGlyph,
  type AdvisorProfile, type AdvisorRole, type AdvisorPersonality, type AdvisorCarrier,
} from '../../types'
import { useAdvisor } from '../../resonance/bridges/advisor'
import { ROLE_OPTIONS, PERSONALITY_OPTIONS, AFFINITY_BG, AFFINITY_TEXT } from './advisor-meta'

const LEGACY_ADVISORS_KEY = 'hf:advisors'
interface LegacyAdvisor {
  id: string; name: string; role?: string; personality?: string; icon?: string
  color?: string; rhythm?: string; scene?: string; dormant?: boolean; createdAt?: string
}
const PERSONALITY_FROM_CN: Record<string, AdvisorPersonality> = {
  '沉稳': 'steady', '活泼': 'lively', '严谨': 'rigorous', '直觉': 'intuitive', '关怀': 'caring',
}

export interface TAdvisorCrudDeps {
  advisor: ReturnType<typeof useAdvisor>
  advisors: ComputedRef<AdvisorProfile[]>
  showModal: Ref<boolean>
  chatAdvisorId: Ref<string>
}

/** 幕僚档案：迁移 / 展示映射 / 派生 / 创建编辑沉睡删除 */
export function useAdvisorCrud(deps: TAdvisorCrudDeps) {
  const { advisor, showModal, chatAdvisorId } = deps
  const $router = useRouter()
  const advisors = deps.advisors
  const maxAdvisors = 5
  const isPreset = (id: string) => id.startsWith('preset-')
  const userAdvisors = computed(() => advisors.value.filter(a => !isPreset(a.id)))

  function chatWithSelectedAdvisor() {
    const id = chatAdvisorId.value || advisors.value[0]?.id
    if (!id) return
    void $router.push({ name: 'advisor-chat', params: { id } })
  }

  function migrateLegacyAdvisors() {
    const legacy = storage.getKV<LegacyAdvisor[]>(LEGACY_ADVISORS_KEY, [])
    if (!legacy.length) return
    for (const f of legacy) {
      if (advisor.advisors.some(a => a.id === f.id)) continue
      advisor.addAdvisorProfile({
        id: f.id,
        name: f.name || '无名幕僚',
        role: (f.role as AdvisorRole) || 'guardian',
        personality: PERSONALITY_FROM_CN[f.personality ?? ''] ?? 'steady',
        state: f.dormant ? 'slumber' : 'awake',
        affinity: 0, level: 1, totalInteractions: 0,
        createdAt: f.createdAt || new Date().toISOString(),
        lastActiveAt: null, unlocked: true,
        customColorScheme: f.color
          ? { primary: f.color, secondary: f.color, aura: f.color, text: '#ffffff' }
          : undefined,
        carrier: { kind: 'official-geometry', geometry: 'orb' },
      })
    }
    storage.setKV(LEGACY_ADVISORS_KEY, [])
  }

  function roleLabel(r: AdvisorRole): string {
    return ROLE_OPTIONS.find(o => o.value === r)?.label ?? r
  }
  function personalityLabel(p: AdvisorPersonality): string {
    return PERSONALITY_OPTIONS.find(o => o.value === p)?.label ?? p
  }
  function glyphOf(a: AdvisorProfile): string {
    return carrierGlyph(a.carrier, advisorCarrierStageOf(a)) ?? '✦'
  }
  function affinityTierLabel(id: string): string {
    return advisor.getAffinityTier(id)?.title ?? '--'
  }
  function affinityTierStyle(id: string): Record<string, string> {
    const tier = advisor.getAffinityTier(id)
    const idx = tier?.index ?? 0
    return { background: AFFINITY_BG[idx] ?? AFFINITY_BG[0], '--a-affinity-tier-src': AFFINITY_TEXT[idx] ?? AFFINITY_TEXT[0] }
  }

  const form = reactive<{
    name: string; role: AdvisorRole; personality: AdvisorPersonality
    carrier: AdvisorCarrier | undefined; color: string; derivedFrom: string
  }>({ name: '', role: 'guardian', personality: 'steady', carrier: undefined, color: '', derivedFrom: '' })
  const editing = ref(false)
  const editingId = ref('')

  function openCreate() {
    editing.value = false; editingId.value = ''
    form.name = ''; form.role = 'guardian'; form.personality = 'steady'
    form.carrier = undefined; form.color = ''; form.derivedFrom = ''
    showModal.value = true
  }
  function deriveFromPreset(preset: AdvisorProfile) {
    editing.value = false; editingId.value = ''
    form.name = `${preset.name}的变体`
    form.role = preset.role; form.personality = preset.personality
    form.carrier = preset.carrier ? (JSON.parse(JSON.stringify(preset.carrier)) as AdvisorCarrier) : undefined
    form.color = preset.customColorScheme?.primary ?? ''
    form.derivedFrom = preset.id
    showModal.value = true
  }
  function presetName(presetId: string): string {
    return advisor.advisors.find(a => a.id === presetId)?.name ?? '预设'
  }
  function editAdvisor(a: AdvisorProfile) {
    editing.value = true; editingId.value = a.id; chatAdvisorId.value = a.id
    form.name = a.name; form.role = a.role; form.personality = a.personality
    form.carrier = a.carrier ? (JSON.parse(JSON.stringify(a.carrier)) as AdvisorCarrier) : undefined
    form.color = a.customColorScheme?.primary ?? ''
    showModal.value = true
  }
  function saveAdvisor() {
    if (!form.name.trim()) return
    const colorScheme = form.color
      ? { primary: form.color, secondary: form.color, aura: form.color, text: '#ffffff' }
      : undefined
    if (editing.value) {
      advisor.updateAdvisorProfile(editingId.value, {
        name: form.name.trim(), role: form.role, personality: form.personality,
        carrier: form.carrier, customColorScheme: colorScheme,
      })
    } else {
      advisor.addAdvisorProfile({
        id: `adv${Date.now()}`, name: form.name.trim(), role: form.role, personality: form.personality,
        state: 'awake', affinity: 0, level: 1, totalInteractions: 0,
        createdAt: new Date().toISOString(), lastActiveAt: null, unlocked: true,
        customColorScheme: colorScheme, carrier: form.carrier,
        derivedFrom: form.derivedFrom || undefined,
      })
    }
    showModal.value = false
  }
  function toggleDormant(id: string) {
    const a = advisor.advisors.find(x => x.id === id)
    if (!a) return
    advisor.updateAdvisorProfile(id, { state: a.state === 'slumber' ? 'awake' : 'slumber' })
  }
  function removeAdvisor(id: string) {
    if (isPreset(id)) return
    advisor.removeAdvisorProfile(id)
  }

  return {
    maxAdvisors, isPreset, userAdvisors, chatWithSelectedAdvisor, migrateLegacyAdvisors,
    roleLabel, personalityLabel, glyphOf, affinityTierLabel, affinityTierStyle,
    form, editing, editingId, openCreate, deriveFromPreset, presetName, editAdvisor,
    saveAdvisor, toggleDormant, removeAdvisor,
  }
}
