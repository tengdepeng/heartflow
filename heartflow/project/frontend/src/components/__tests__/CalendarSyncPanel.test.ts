import { describe, expect, it, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const mocks = vi.hoisted(() => ({
  addSource: vi.fn(),
  createLocalCalendarEvent: vi.fn(),
  deleteSource: vi.fn(),
  fetchAll: vi.fn(),
  fetchAndMerge: vi.fn(),
  getCalendarCapabilities: vi.fn(),
  listEvents: vi.fn(),
  listSources: vi.fn(),
  updateSource: vi.fn(),
  writeEventToSource: vi.fn(),
}))

vi.mock('../../engine/calendar/api', () => mocks)

import CalendarSyncPanel from '../CalendarSyncPanel.vue'

const localSource = {
  id: 's_local',
  kind: 'local',
  name: '我的日历',
  enabled: true,
  pollIntervalMin: 0,
  syncWindowDays: 30,
  config: {},
  status: 'ok',
  lastFetchedAt: null,
  nextFetchAt: null,
  lastSuccessAt: null,
  syncToken: '',
  failCount: 0,
  lastError: '',
  createdAt: 1,
  updatedAt: 1,
}

describe('CalendarSyncPanel · 多日历同步 UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getCalendarCapabilities.mockReturnValue({
      tauriBackend: false,
      availableKinds: ['local', 'mock', 'ical'],
      defaultSyncWindow: 30,
      oauthKinds: [],
    })
    mocks.listSources.mockReturnValue([localSource])
    mocks.listEvents.mockReturnValue([])
    mocks.fetchAndMerge.mockResolvedValue({ ok: true })
    mocks.fetchAll.mockResolvedValue([])
    mocks.createLocalCalendarEvent.mockReturnValue({ uid: 'u1', title: '阅读', sourceId: 'local' })
    mocks.writeEventToSource.mockResolvedValue({ ok: true, sourceId: 's_local', status: 'synced', error: '' })
  })

  it('默认显示同步源与写入表单', async () => {
    const w = mount(CalendarSyncPanel)
    await flushPromises()
    expect(w.text()).toContain('日历同步')
    expect(w.text()).toContain('我的日历')
    expect(w.text()).toContain('新增本地事件')
  })

  it('添加本地源时调用 addSource', async () => {
    const w = mount(CalendarSyncPanel)
    await flushPromises()
    await w.find('input[aria-label="源名称"]').setValue('新源')
    const addBtn = w.findAll('button').find((b) => b.text() === '添加')
    expect(addBtn).toBeDefined()
    await addBtn?.trigger('click')
    expect(mocks.addSource).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'local',
      name: '新源',
      enabled: true,
    }))
  })

  it('写入失败时明确提示本地池未改变', async () => {
    mocks.writeEventToSource.mockResolvedValue({ ok: false, sourceId: 's_local', status: 'error', error: '测试错误' })
    const w = mount(CalendarSyncPanel)
    await flushPromises()
    await w.find('input[aria-label="事件标题"]').setValue('阅读')
    const inputs = w.findAll('input[type="datetime-local"]')
    await inputs[0].setValue('2026-12-07T09:00')
    await inputs[1].setValue('2026-12-07T10:00')
    const primaryButtons = w.findAll('.hf-btn.hf-btn--primary')
    await primaryButtons[primaryButtons.length - 1]?.trigger('click')
    await flushPromises()
    expect(w.text()).toContain('写入失败：测试错误（本地事件未改变）')
  })
})
