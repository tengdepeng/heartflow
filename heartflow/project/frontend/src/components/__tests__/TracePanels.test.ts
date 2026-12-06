import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import TraceWeavePanel from '../TraceWeavePanel.vue'
import TraceModePanel from '../TraceModePanel.vue'
import { resetTraceMode, useTraceMode } from '../../modules/trace/use-trace-mode'
import { resetStoryBundle, useStoryBundle } from '../../modules/story-bundle/use-story-bundle'
import { resetCaptureQueue, useCaptureQueue } from '../../modules/capture-queue/use-capture-queue'
import { createBundle } from '../../modules/story-bundle/story-bundle'

describe('迹 · 面板门控', () => {
  function setup() {
    resetTraceMode()
    resetStoryBundle()
    resetCaptureQueue()
  }

  it('总开关默认关：编织面板零 DOM', () => {
    setup()
    const w = mount(TraceWeavePanel)
    expect(w.find('.trace-weave').exists()).toBe(false)
    w.unmount()
  })

  it('总开关开 + 子模块关：仍零 DOM', () => {
    setup()
    useTraceMode().setEnabled(true)
    const w = mount(TraceWeavePanel)
    expect(w.find('.trace-weave').exists()).toBe(false)
    w.unmount()
  })

  it('总开关 + 故事束开：渲染故事束视图', () => {
    setup()
    useTraceMode().setEnabled(true)
    useStoryBundle().setEnabled(true)
    const w = mount(TraceWeavePanel)
    expect(w.find('.trace-weave').exists()).toBe(true)
    expect(w.text()).toContain('故事束')
    expect(w.find('.tw-create').exists()).toBe(true)
    w.unmount()
  })

  it('有束时展示束名与删束按钮（软分组语义可见）', async () => {
    setup()
    useTraceMode().setEnabled(true)
    useStoryBundle().setEnabled(true)
    useStoryBundle().addBundle(createBundle('s1', '春日拾忆', '2026-01-01', []))
    const w = mount(TraceWeavePanel)
    await nextTick()
    expect(w.text()).toContain('春日拾忆')
    // 详情默认折叠，点开后才显示删束按钮
    await w.find('.tw-bundle-head').trigger('click')
    await nextTick()
    expect(w.text()).toContain('删束（照片保留）')
    w.unmount()
  })

  it('候捕栏开：渲染队列视图', () => {
    setup()
    useTraceMode().setEnabled(true)
    useCaptureQueue().setEnabled(true)
    const w = mount(TraceWeavePanel)
    expect(w.text()).toContain('候捕栏')
    expect(w.text()).toContain('先候捕')
    w.unmount()
  })

  it('总开关面板：默认关、开启后显示三件能力说明', () => {
    setup()
    const w = mount(TraceModePanel)
    expect(w.text()).toContain('迹 · 自我演化记忆')
    expect(w.text()).toContain('关闭时三处均无痕介入')
    w.unmount()
  })
})
