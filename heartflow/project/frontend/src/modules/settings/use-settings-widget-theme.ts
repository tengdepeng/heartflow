import { ref } from 'vue'
import type { NativeWidgetThemePatch } from '../desktop-widget/theme'

export interface IWidgetAccentPreset {
  id: string
  label: string
  value: string
}

export interface IWidgetThemeDeps {
  accentPresets: IWidgetAccentPreset[]
  readPatch: () => NativeWidgetThemePatch
  writePatch: (patch: NativeWidgetThemePatch) => void
  clearPatch: () => void
  pushSnapshot: () => void
}

export function useSettingsWidgetTheme(deps: IWidgetThemeDeps) {
  const nativeWidgetBgPresets = [
    { label: '深墨', value: '#181e30' },
    { label: '暖夜', value: '#2a2118' },
    { label: '青灰', value: '#1d2b2e' },
    { label: '象牙', value: '#f2ede4' },
  ]
  const nativeWidgetAccentPresets = deps.accentPresets
  const nativeWidgetPatch = ref<NativeWidgetThemePatch>(deps.readPatch())

  function setNativeWidgetTheme(patch: NativeWidgetThemePatch) {
    deps.writePatch({ ...nativeWidgetPatch.value, ...patch })
    nativeWidgetPatch.value = deps.readPatch()
    deps.pushSnapshot()
  }

  function resetNativeWidgetTheme() {
    deps.clearPatch()
    nativeWidgetPatch.value = {}
    deps.pushSnapshot()
  }

  return {
    nativeWidgetBgPresets,
    nativeWidgetAccentPresets,
    nativeWidgetPatch,
    setNativeWidgetTheme,
    resetNativeWidgetTheme,
  }
}
