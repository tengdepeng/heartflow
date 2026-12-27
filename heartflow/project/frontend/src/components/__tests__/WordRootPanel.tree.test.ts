// WordRootPanel 词根树：点词根看族、分析后自动跟族、点树上的词回填拆解
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import WordRootPanel from '../WordRootPanel.vue'

const clickChip = (wrapper: any, text: string) => {
  const chip = wrapper.findAll('.wroot-root-chip').find((b: any) => b.text().includes(text))
  expect(chip, `词根入口应有「${text}」`).toBeTruthy()
  return chip.trigger('click')
}

describe('WordRootPanel · 词根树', () => {
  it('初始即给出可点的词根入口，未拆解时不显示树干', async () => {
    const w = mount(WordRootPanel)
    expect(w.findAll('.wroot-root-chip').length).toBeGreaterThan(5)
    expect(w.find('.wroot-trunk').exists()).toBe(false)
    expect(w.text()).toContain('看它带出的同族词')
  })

  it('点词根 chip → 显示该词根的树干与三枝（前缀/后缀/前后缀）', async () => {
    const w = mount(WordRootPanel)
    await clickChip(w, 'port')
    expect(w.find('.wroot-trunk').text()).toContain('port')
    expect(w.find('.wroot-trunk').text()).toContain('搬运')
    const labels = w.findAll('.wroot-branch-label').map((e) => e.text())
    expect(labels.join('|')).toContain('加前缀')
    expect(labels.join('|')).toContain('加后缀')
    expect(labels.join('|')).toContain('前缀 + 后缀')
    // export 属于「加前缀」枝，且被切成 ex + port 两段
    const ex = w.findAll('.wroot-word').find((b) => b.text() === 'export')
    expect(ex).toBeTruthy()
    expect(ex!.findAll('.seg-prefix').map((e) => e.text())).toEqual(['ex'])
    expect(ex!.findAll('.seg-root').map((e) => e.text())).toEqual(['port'])
  })

  it('输入 export 拆解后，词根树自动跟到 port 族', async () => {
    const w = mount(WordRootPanel)
    await w.find('.wroot-input').setValue('export')
    await w.find('.wroot-input').trigger('keyup.enter')
    expect(w.find('.wroot-trunk').text()).toContain('port')
    expect(w.findAll('.wroot-word').map((b) => b.text())).toEqual(expect.arrayContaining(['portable', 'report']))
  })

  it('点树上的派生词 → 回填输入框并重新拆解，树跟随该词的词根', async () => {
    const w = mount(WordRootPanel)
    await clickChip(w, 'ject')
    const inject = w.findAll('.wroot-word').find((b) => b.text() === 'inject')
    expect(inject).toBeTruthy()
    await inject!.trigger('click')
    expect((w.find('.wroot-input').element as HTMLInputElement).value).toBe('inject')
    expect(w.find('.wroot-segments').text()).toContain('inject')
    expect(w.find('.wroot-trunk').text()).toContain('ject')
  })

  it('拆不出词根的输入：树保持上一状态（不炸、不空转）', async () => {
    const w = mount(WordRootPanel)
    await w.find('.wroot-input').setValue('zzzz')
    await w.find('.wroot-input').trigger('keyup.enter')
    expect(w.find('.wroot-trunk').exists()).toBe(false)
    expect(w.text()).toContain('看它带出的同族词')
  })
})
