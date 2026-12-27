// ============================================================
// 伪装模式 UI 链路测试（一本日记 · P0-1）
// 开关默认关 → 连续错误密码触发 → 无害界面零真实文本 → 正确主密码退出
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../engine/storage/core'
import { decoyActive, useDecoyMode } from '../../modules/reward/decoy-mode'
import { setSessionLocked, usePrivacyLock } from '../../modules/reward/privacy-lock'
import PrivacyLockPanel from '../PrivacyLockPanel.vue'
import DecoyModeOverlay from '../DecoyModeOverlay.vue'

beforeEach(() => {
  clearAll()
  setSessionLocked(false)
  decoyActive.value = false
})

describe('伪装模式 UI', () => {
  it('开关默认关；连续 3 次错误密码切入空白日历；错误退出密码无效，正确主密码退出', async () => {
    const panel = mount(PrivacyLockPanel, { props: { moduleLabel: '心锚日记' } })
    // 首次设置主密码
    await panel.find('input[placeholder="设置主密码"]').setValue('master')
    await panel.find('button').trigger('submit')
    expect(panel.find('[data-test="decoy-toggle"]').exists()).toBe(true)
    expect((panel.find('[data-test="decoy-toggle"]').element as HTMLInputElement).checked).toBe(false)

    // 启用伪装模式，选计算器后改回日历
    await panel.find('[data-test="decoy-toggle"]').setValue(true)
    expect(useDecoyMode().config.value.enabled).toBe(true)
    await panel.find('[data-test="decoy-view-calculator"]').trigger('click')
    expect(useDecoyMode().config.value.view).toBe('calculator')
    await panel.find('[data-test="decoy-view-calendar"]').trigger('click')
    expect(useDecoyMode().config.value.view).toBe('calendar')

    // 锁定后连续 3 次错误密码
    usePrivacyLock().lock(true)
    await panel.vm.$nextTick()
    const unlockForm = panel.find('.pl-lockform')
    for (let i = 0; i < 3; i++) {
      await unlockForm.find('input').setValue(`wrong${i}`)
      await unlockForm.trigger('submit')
    }
    expect(decoyActive.value).toBe(true)

    const overlay = mount(DecoyModeOverlay)
    expect(overlay.find('[data-test="decoy-calendar"]').exists()).toBe(true)
    expect(overlay.text()).not.toContain('心锚日记')
    expect(overlay.text()).not.toContain('一字未改')
    // 错误退出密码留在无害界面
    await overlay.find('[data-test="decoy-exit-open"]').trigger('click')
    await overlay.find('[data-test="decoy-exit-pwd"]').setValue('nope')
    await overlay.find('[data-test="decoy-exit-submit"]').trigger('submit')
    expect(decoyActive.value).toBe(true)
    expect(overlay.find('[data-test="decoy-exit-err"]').exists()).toBe(true)
    // 正确主密码退出，隐私锁重新上锁
    await overlay.find('[data-test="decoy-exit-pwd"]').setValue('master')
    await overlay.find('[data-test="decoy-exit-submit"]').trigger('submit')
    expect(decoyActive.value).toBe(false)
    expect(usePrivacyLock().locked.value).toBe(true)
  })

  it('紧急避让一键切入计算器视图且四则运算可用', async () => {
    usePrivacyLock().setup('master')
    const decoy = useDecoyMode()
    decoy.setEnabled(true)
    decoy.setView('calculator')
    decoy.setTitle('备忘')
    expect(decoy.emergencyExit()).toBe(true)
    expect(decoyActive.value).toBe(true)
    const overlay = mount(DecoyModeOverlay)
    expect(overlay.find('[data-test="decoy-calculator"]').exists()).toBe(true)
    expect(overlay.find('.dmo-title').text()).toBe('备忘')
    for (const k of ['7', '*', '6', '=']) {
      await overlay.findAll('.dmo-key').find(b => b.text() === k)!.trigger('click')
    }
    expect(overlay.find('[data-test="decoy-display"]').text()).toBe('42')
  })
})
