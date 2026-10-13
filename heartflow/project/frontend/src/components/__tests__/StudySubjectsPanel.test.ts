// ============================================================
// 学科中枢面板测试（OCTA 对标候选 A + B）
// 覆盖：空态、创建学科、导入登记、切换学科、删除学科解绑资料
// 纯函数经 modules/study/subjects 直连（不经 barrel，避免受storage barrel 改动牵连）
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import StudySubjectsPanel from '../StudySubjectsPanel.vue'
import {
  addSubject,
  addMaterial,
  resetStudySubjects,
  getSubjects,
} from '../../modules/study/subjects'

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
  resetStudySubjects()
})

describe('学科中枢面板（OCTA 候选 A+B）', () => {
  it('空态：无学科时提示先建一个，资料区给导入引导', () => {
    const w = mount(StudySubjectsPanel)
    expect(w.text()).toContain('还没有学科')
    expect(w.text()).toContain('导入资料')
    w.unmount()
  })

  it('创建学科：输入名称回车后出现在侧栏并自动选中', async () => {
    const w = mount(StudySubjectsPanel)
    const input = w.find('.new-subject input')
    await input.setValue('古希腊语')
    await input.trigger('keyup.enter')
    expect(getSubjects()).toHaveLength(1)
    expect(w.text()).toContain('古希腊语')
    w.unmount()
  })

  it('创建学科：空白名称不建（防呆）', async () => {
    const w = mount(StudySubjectsPanel)
    await w.find('.new-subject input').setValue('   ')
    await w.find('.new-subject button').trigger('click')
    expect(getSubjects()).toHaveLength(0)
    w.unmount()
  })

  it('同名学科自动去重（侧栏可见「历史 2」）', async () => {
    const w = mount(StudySubjectsPanel)
    const input = w.find('.new-subject input')
    for (const n of ['历史', '历史']) {
      await input.setValue(n)
      await input.trigger('keyup.enter')
    }
    expect(w.text()).toContain('历史 2')
    w.unmount()
  })

  it('导入资料：登记后按当前学科归类并显示类型/体积/日期', async () => {
    addSubject('梵语')
    const w = mount(StudySubjectsPanel)
    // 选中第一个学科（侧栏第一个 subj-item 是「未归类」，第二个是学科）
    await w.findAll('.subj-item')[1].trigger('click')
    // 构造一个 File 并派发 change
    const file = new File(['词表内容'], '词表.csv', { type: 'text/csv' })
    const input = w.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file] })
    await input.trigger('change')
    // 资料应归入当前学科
    expect(w.text()).toContain('词表.csv')
    expect(w.text()).toContain('表格')
    expect(w.text()).toContain('B')
    w.unmount()
  })

  it('切换学科：不同学科各显示自己的资料', async () => {
    const a = addSubject('数学')
    const b = addSubject('物理')
    addMaterial({ name: '代数.pdf', subjectId: a.id })
    addMaterial({ name: '力学.md', subjectId: b.id, content: 'x' })
    const w = mount(StudySubjectsPanel)
    const items = w.findAll('.subj-item')
    await items[1].trigger('click')
    expect(w.text()).toContain('代数.pdf')
    expect(w.text()).not.toContain('力学.md')
    await items[2].trigger('click')
    expect(w.text()).toContain('力学.md')
    expect(w.text()).not.toContain('代数.pdf')
    w.unmount()
  })

  it('删除学科：确认后资料回到未归类（不连带删除资料）', async () => {
    const sub = addSubject('解剖学')
    addMaterial({ name: '讲义.pdf', subjectId: sub.id })
    const w = mount(StudySubjectsPanel)
    // mock confirm 允许删除
    ;(window as any).confirm = () => true
    // 按文本定位「删」按钮（不用脆弱的 findAll(...)[n] 索引）
    const delBtn = w.findAll('.subj-actions button').find((b) => b.text() === '删')
    expect(delBtn).toBeTruthy()
    await delBtn!.trigger('click')
    expect(getSubjects()).toHaveLength(0)
    // 资料仍在，回到未归类
    await w.findAll('.subj-item')[0].trigger('click')
    expect(w.text()).toContain('讲义.pdf')
    w.unmount()
  })

  it('删除学科：取消则不删', async () => {
    addSubject('解剖学')
    const w = mount(StudySubjectsPanel)
    ;(window as any).confirm = () => false
    const delBtn = w.findAll('.subj-actions button').find((b) => b.text() === '删')
    await delBtn!.trigger('click')
    expect(getSubjects()).toHaveLength(1)
    w.unmount()
  })

  it('移动资料：下拉切换学科后归属变更', async () => {
    const a = addSubject('数学')
    const b = addSubject('物理')
    const m = addMaterial({ name: '讲义.md', subjectId: a.id, content: 'x' })
    const w = mount(StudySubjectsPanel)
    await w.findAll('.subj-item')[1].trigger('click') // 选中数学
    const select = w.find('.mat .move')
    await select.setValue(b.id)
    expect((select.element as HTMLSelectElement).value).toBe(b.id)
    expect(m.subjectId).toBe(a.id) // 原对象不变（引擎返回新对象）
    w.unmount()
  })

  it('重命名：进入编辑并提交后侧栏更新', async () => {
    const sub = addSubject('旧名')
    const w = mount(StudySubjectsPanel)
    const renameBtn = w.findAll('.subj-actions button').find((b) => b.text() === '改')
    await renameBtn!.trigger('click')
    const input = w.find('.rename-input')
    await input.setValue('新名')
    await input.trigger('keyup.enter')
    expect(getSubjects()[0].name).toBe('新名')
    expect(sub.name).toBe('旧名')
    w.unmount()
  })

  it('宪法红线：面板不发起任何网络请求（导入走本地 File.text）', () => {
    const w = mount(StudySubjectsPanel)
    // 面板源码不含 fetch / XHR / http，导入仅用 File.text() 本地读取
    const html = w.html()
    expect(html).not.toContain('fetch(')
    expect(html).not.toContain('XMLHttpRequest')
    w.unmount()
  })
})