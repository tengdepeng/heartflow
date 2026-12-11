// 网页端文章库本地后端单测：命令返回格式、CRUD、关联、正文、判重、降级错误
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { kvStore, clearKV } = vi.hoisted(() => {
  const kvStore = new Map<string, any>()
  return { kvStore, clearKV: () => kvStore.clear() }
})

vi.mock('../../storage/kv', () => ({
  getKV: vi.fn((key: string, defaultValue: any) => kvStore.has(key) ? kvStore.get(key) : defaultValue),
  setKV: vi.fn((key: string, value: any) => { kvStore.set(key, value) }),
}))

import { handleLibCommand } from '../local-backend'

function call(cmd: string, args?: Record<string, unknown>): any {
  const r = handleLibCommand(cmd, args)
  expect(r).not.toBeNull()
  return r
}
function data(cmd: string, args?: Record<string, unknown>): any {
  const r = call(cmd, args)
  expect(r.success).toBe(true)
  return typeof r.data === 'string' && r.data ? JSON.parse(r.data) : r.data
}

beforeEach(() => clearKV())

describe('网页端文章库本地后端', () => {
  it('首次 list_collections 自动建收件箱文集，返回 snake_case', () => {
    const cols = data('cmd_lib_list_collections')
    expect(cols).toHaveLength(1)
    expect(cols[0].id).toBe('inbox')
    expect(cols[0].kind).toBe('inbox')
    expect(cols[0].builtin).toBe(1)
    expect(cols[0].article_count).toBe(0)
  })

  it('fetch_url 降级存链接卡片：fetchStatus=failed + 明示补正文提示', () => {
    const r = data('cmd_lib_fetch_url', { url: 'https://mp.weixin.qq.com/s/abc' })
    expect(r.duplicated).toBe(false)
    expect(r.article.source_kind).toBe('wechat')
    expect(r.article.title).toContain('mp.weixin.qq.com')
    expect(r.article.fetch_status).toBe('failed')
    expect(r.article.fetch_error).toContain('粘贴正文')
    // 默认进收件箱
    const arts = data('cmd_lib_list_articles', { query: JSON.stringify({ scope: 'collection', collectionId: 'inbox' }) })
    expect(arts).toHaveLength(1)
  })

  it('同一 URL 二次抓取判重，不重复建卡', () => {
    data('cmd_lib_fetch_url', { url: 'https://mp.weixin.qq.com/s/dup' })
    const r = data('cmd_lib_fetch_url', { url: 'https://mp.weixin.qq.com/s/dup' })
    expect(r.duplicated).toBe(true)
    const arts = data('cmd_lib_list_articles', { query: JSON.stringify({ scope: 'all' }) })
    expect(arts).toHaveLength(1)
  })

  it('写正文后 fetchStatus=ok，read_markdown 能读出；正文可改可持久化', () => {
    const { article } = data('cmd_lib_fetch_url', { url: 'https://mp.weixin.qq.com/s/body' })
    const path = article.content_md_path
    expect(call('cmd_lib_read_markdown', { path }).success).toBe(false) // 未补正文时明确失败
    expect(call('cmd_lib_write_markdown', { path, content: '# 标题\n正文内容' }).success).toBe(true)
    expect(data('cmd_lib_read_markdown', { path })).toBe('# 标题\n正文内容')
    const arts = data('cmd_lib_list_articles', { query: JSON.stringify({ scope: 'all' }) })
    expect(arts[0].fetch_status).toBe('ok')
    expect(arts[0].word_count).toBeGreaterThan(0)
  })

  it('新建文集、关联文章、 detach 后剩余数正确', () => {
    const col = data('cmd_lib_create_collection', { title: '我的文集' })
    expect(col.title).toBe('我的文集')
    const { article } = data('cmd_lib_fetch_url', { url: 'https://example.com/a' })
    expect(call('cmd_lib_attach_article', { articleId: article.id, collectionId: col.id }).success).toBe(true)
    const inCol = data('cmd_lib_list_articles', { query: { scope: 'collection', collectionId: col.id } })
    expect(inCol).toHaveLength(1)
    const det = data('cmd_lib_detach_article', { articleId: article.id, collectionId: col.id })
    // 文章默认已在收件箱，detach 新文集后仍剩收件箱 1 个关联
    expect(det.remaining_collections).toBe(1)
  })

  it('search 命中标题/摘要，返回 snake_case 字段', () => {
    data('cmd_lib_add_article', { input: JSON.stringify({ sourceKind: 'note', title: '读书笔记·静读天下', excerpt: '摘录一段' }) })
    const hits = data('cmd_lib_search', { query: '静读' })
    expect(hits).toHaveLength(1)
    expect(hits[0].article_id).toBeTruthy()
    expect(hits[0].title).toContain('静读')
  })

  it('软删进回收站、恢复、彻底清除', () => {
    const { article } = data('cmd_lib_fetch_url', { url: 'https://example.com/del' })
    call('cmd_lib_delete_article', { id: article.id })
    expect(data('cmd_lib_list_articles', { query: JSON.stringify({ scope: 'all' }) })).toHaveLength(0)
    expect(data('cmd_lib_list_articles', { query: { scope: 'trash' } })).toHaveLength(1)
    call('cmd_lib_restore_article', { id: article.id })
    expect(data('cmd_lib_list_articles', { query: JSON.stringify({ scope: 'all' }) })).toHaveLength(1)
    call('cmd_lib_purge_article', { id: article.id })
    expect(data('cmd_lib_list_articles', { scope: 'trash' })).toHaveLength(0)
  })

  it('划线 CRUD 正常', () => {
    const { article } = data('cmd_lib_fetch_url', { url: 'https://example.com/ann' })
    const ann = data('cmd_lib_add_annotation', { input: JSON.stringify({ articleId: article.id, startOffset: 0, endOffset: 4, quotedText: '测试', note: '想法' }) })
    expect(ann.article_id).toBe(article.id)
    expect(data('cmd_lib_list_annotations', { articleId: article.id })).toHaveLength(1)
    call('cmd_lib_update_annotation', { id: ann.id, patch: JSON.stringify({ note: '新想法' }) })
    expect(data('cmd_lib_list_annotations', { articleId: article.id })[0].note).toBe('新想法')
    call('cmd_lib_delete_annotation', { id: ann.id })
    expect(data('cmd_lib_list_annotations', { articleId: article.id })).toHaveLength(0)
  })

  it('文件导入导出类命令明确失败（网页端无文件系统）', () => {
    for (const cmd of ['cmd_lib_export_bundle', 'cmd_lib_import_bundle', 'cmd_lib_export_markdown']) {
      const r = call(cmd)
      expect(r.success).toBe(false)
      expect(r.error).toContain('桌面端')
    }
  })

  it('未实现的命令返回 null 交给上层处理', () => {
    expect(handleLibCommand('cmd_unknown_command')).toBeNull()
  })
})
