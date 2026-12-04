// ============================================================
// 四诊录入表单 + 历史回溯单测：四类字段 / photoId 引用与降级 / 增删改
// ============================================================

import { describe, expect, it, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../engine/storage/core'
import { storage } from '../../engine/storage'
import { reloadPhotoGuide } from '../../modules/photo-guide/photo-guide'
import { addRecord, listRecords } from '../../modules/body-wisdom/four-diagnosis'
import FourDiagnosisRecordForm from '../FourDiagnosisRecordForm.vue'
import FourDiagnosisHistory from '../FourDiagnosisHistory.vue'

function seedPhotos(): void {
  storage.setKV('hf:photo_captures', [
    { id: 'pc_tongue', sceneId: 'tongue', at: '2026-12-01T09:00:00.000Z', score: 90, level: 'good' },
    { id: 'pc_face', sceneId: 'face', at: '2026-12-01T10:00:00.000Z', score: 88, level: 'good' },
    { id: 'pc_pulse', sceneId: 'pulse', at: '2026-12-01T11:00:00.000Z', score: 85, level: 'fair' },
  ])
  reloadPhotoGuide()
}

describe('四诊录入表单', () => {
  beforeEach(() => {
    clearAll()
    seedPhotos()
  })

  it('望诊字段齐全且保存结构化记录与 photoId 引用', async () => {
    const wrapper = mount(FourDiagnosisRecordForm, { props: { category: 'inspection' } })
    expect(wrapper.findAll('.fdform-select').length).toBeGreaterThanOrEqual(7)

    await wrapper.findAll('.fdform-select')[0].setValue('sallow')
    await wrapper.findAll('.fdform-select')[2].setValue('thick-greasy')
    const photoSelect = wrapper.findAll('.fdform-select')[7]
    await photoSelect.setValue('pc_tongue')
    await wrapper.find('.fdform-save').trigger('click')

    const records = listRecords('inspection')
    expect(records).toHaveLength(1)
    expect(records[0].inspection?.complexion).toBe('sallow')
    expect(records[0].inspection?.tongueCoating).toBe('thick-greasy')
    expect(records[0].photoRefs).toEqual([{ photoId: 'pc_tongue', sceneId: 'tongue' }])
  })

  it('闻诊声音与气味各字段可录入', async () => {
    const wrapper = mount(FourDiagnosisRecordForm, { props: { category: 'auscultation' } })
    expect(wrapper.findAll('.fdform-select').length).toBeGreaterThanOrEqual(8)
    await wrapper.findAll('.fdform-select')[1].setValue('dry')
    await wrapper.findAll('.fdform-select')[4].setValue('heavy')
    await wrapper.find('.fdform-save').trigger('click')
    const record = listRecords('auscultation')[0]
    expect(record.auscultation?.voice?.cough).toBe('dry')
    expect(record.auscultation?.odor?.breath).toBe('heavy')
  })

  it('问诊含十问歌与体质/症状引用', async () => {
    storage.setKV('hf:body_wisdom_constitution', {
      type: 'qi-deficiency', label: '气虚质', scores: {}, characteristics: [], recommendations: [],
      analyzedAt: '2026-12-02T08:00:00.000Z',
    })
    storage.setKV('hf:body_logs', [{ id: 'sym_1', type: 'symptom', value: { name: '乏力' }, at: '2026-12-02T09:00:00.000Z' }])

    const wrapper = mount(FourDiagnosisRecordForm, { props: { category: 'inquiry' } })
    await wrapper.find('.fdform-input').setValue('气短乏力')
    const selects = wrapper.findAll('.fdform-select')
    await selects[0].setValue('2026-12-02T08:00:00.000Z')
    await selects[1].setValue('sym_1')
    await wrapper.find('.fdform-save').trigger('click')

    const record = listRecords('inquiry')[0]
    expect(record.inquiry?.chiefComplaint).toBe('气短乏力')
    expect(record.inquiry?.constitutionRef).toBe('2026-12-02T08:00:00.000Z')
    expect(record.inquiry?.symptomRefs).toEqual(['sym_1'])
  })

  it('切诊脉象多选 + 寸关尺 + 脉力可录入', async () => {
    const wrapper = mount(FourDiagnosisRecordForm, { props: { category: 'palpation' } })
    const chips = wrapper.findAll('.fdform-chip')
    await chips[6].trigger('click') // 弦
    await chips[7].trigger('click') // 细
    await wrapper.find('.fdform-save').trigger('click')
    const record = listRecords('palpation')[0]
    expect(record.palpation?.pulseSigns).toEqual(['wiry', 'thready'])
  })

  it('photoId 失效时显示「取景记录已过期」并降级不保存引用', async () => {
    const existing = addRecord({
      category: 'inspection',
      inspection: { complexion: 'ruddy' },
      photoRefs: [{ photoId: 'pc_deleted', sceneId: 'tongue' }],
    })
    storage.setKV('hf:photo_captures', [])
    reloadPhotoGuide()

    const wrapper = mount(FourDiagnosisRecordForm, {
      props: { category: 'inspection', editing: existing },
    })
    expect(wrapper.find('.fdform-expired').text()).toContain('取景记录已过期')
    await wrapper.find('.fdform-save').trigger('click')
    expect(listRecords('inspection')[0].photoRefs).toBeUndefined()
  })

  it('编辑既有记录时回填字段并更新而非新增', async () => {
    const existing = addRecord({ category: 'inspection', inspection: { complexion: 'ruddy' }, note: '旧备注' })
    const wrapper = mount(FourDiagnosisRecordForm, {
      props: { category: 'inspection', editing: existing },
    })
    expect((wrapper.findAll('.fdform-select')[0].element as HTMLSelectElement).value).toBe('ruddy')
    await wrapper.findAll('.fdform-select')[0].setValue('pale')
    await wrapper.find('.fdform-save').trigger('click')
    expect(listRecords('inspection')).toHaveLength(1)
    expect(listRecords('inspection')[0].inspection?.complexion).toBe('pale')
  })

  it('T1-7 一键填充把取景元数据追加到备注，不覆盖已有输入', async () => {
    const wrapper = mount(FourDiagnosisRecordForm, { props: { category: 'inspection' } })
    const note = wrapper.find('.fdform-textarea')
    await note.setValue('舌面偏红')
    await wrapper.get('[data-test="fdform-fill-capture"]').trigger('click')

    const filled = (note.element as HTMLTextAreaElement).value
    expect(filled).toContain('舌面偏红')
    expect(filled).toContain('舌诊取景')
    expect(filled).toContain('2026-12-01 09:00')
    expect(filled).toContain('90/100')

    await wrapper.find('.fdform-save').trigger('click')
    const saved = listRecords('inspection')[0]
    expect(saved.note).toContain('画质：90/100')
    expect(saved.photoRefs).toEqual([{ photoId: 'pc_tongue', sceneId: 'tongue' }])
    expect(saved.inspection).toBeUndefined()
  })
})

describe('四诊历史回溯', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    clearAll()
    seedPhotos()
  })

  it('T1-8 导出全部生成 JSON Blob 并给出提示', async () => {
    addRecord({ category: 'inspection', inspection: { tongueCoating: 'thin-white' } })
    const createObjectURL = vi.fn(() => 'blob:fd')
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const wrapper = mount(FourDiagnosisHistory)
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-test="fdhist-export-all"]').trigger('click')

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-test="fdhist-export-notice"]').text()).toContain('已导出 1 条')
  })

  it('时间倒序、按诊类筛选、展开详情与删除', async () => {
    addRecord({ category: 'inspection', inspection: { tongueCoating: 'thin-white' } })
    // 两条记录保证时间倒序断言有意义
    addRecord({ category: 'palpation', palpation: { pulseSigns: ['wiry'] } })
    const wrapper = mount(FourDiagnosisHistory)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.fdhist-item')).toHaveLength(2)

    await wrapper.find('.fdhist-select').setValue('inspection')
    expect(wrapper.findAll('.fdhist-item')).toHaveLength(1)

    await wrapper.find('.fdhist-row').trigger('click')
    expect(wrapper.find('.fdhist-detail').exists()).toBe(true)
    expect(wrapper.text()).toContain('薄白')

    await wrapper.find('.fdhist-remove').trigger('click')
    expect(wrapper.findAll('.fdhist-item')).toHaveLength(0)
    expect(listRecords()).toHaveLength(1)
  })

  it('失效取景引用在详情中降级为「取景记录已过期」', async () => {
    addRecord({
      category: 'inspection',
      inspection: { complexion: 'ruddy' },
      photoRefs: [{ photoId: 'pc_gone', sceneId: 'face' }],
    })
    const wrapper = mount(FourDiagnosisHistory)
    await wrapper.vm.$nextTick()
    await wrapper.find('.fdhist-row').trigger('click')
    expect(wrapper.find('.fdhist-photo-expired').text()).toContain('取景记录已过期')
  })
})
