// ============================================================
// P1-5 · 逻辑文件树面板 UI（默认关 / 二次确认 / 真实计数）
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../../engine/storage/core'
import { storage } from '../../../engine/storage'
import LogicalFileTreePanel from '../LogicalFileTreePanel.vue'

beforeEach(() => clearAll())

describe('LogicalFileTreePanel', () => {
  it('默认关；开启后树节点与真实 KV 计数一致；批量删除需二次确认', async () => {
    storage.setKV('hf:note:content:n1', { text: '笔记一' })
    storage.setKV('hf:goal:goal:g1', { name: '目标一' })
    const w = mount(LogicalFileTreePanel)
    expect((w.find('[data-test="file-tree-toggle"]').element as HTMLInputElement).checked).toBe(false)
    expect(w.find('[data-test="file-tree-root"]').exists()).toBe(false)

    await w.find('[data-test="file-tree-toggle"]').setValue(true)
    // 含本面板开关 hf:guard:file_tree_enabled，共 3 条真实 KV
    expect(w.text()).toContain('共 3 条')
    expect(w.find('[data-test="lft-mod-note"]').exists()).toBe(true)
    expect(w.find('[data-test="lft-mod-goal"]').exists()).toBe(true)

    await w.find('[data-test="lft-mod-note"]').setValue(true)
    await w.find('[data-test="file-tree-delete"]').trigger('click')
    expect(w.find('[data-test="file-tree-confirm"]').exists()).toBe(true)
    expect(storage.getKV('hf:note:content:n1', null)).not.toBeNull()

    await w.find('[data-test="file-tree-confirm-yes"]').trigger('click')
    expect(storage.getKV('hf:note:content:n1', null)).toBeNull()
    expect(storage.getKV('hf:goal:goal:g1', null)).toEqual({ name: '目标一' })
    expect(w.text()).toContain('共 2 条')
  })
})
