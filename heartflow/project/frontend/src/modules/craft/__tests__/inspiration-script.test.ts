// ============================================================
// 匠庐 · 灵感整理剧本引擎测试
// 覆盖：开关持久化 / 项目 CRUD / 节拍卡 / 分场 / 关联 / 导出 / 容错
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest'

const kvStore: Record<string, any> = {}
vi.mock('../../../engine/storage/kv', () => ({
  getKV: (key: string, defaultVal: any) => {
    const val = kvStore[key]
    return val !== undefined ? val : defaultVal
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
}))

import { useInspirationScript } from '../inspiration-script'

describe('useInspirationScript', () => {
  beforeEach(() => {
    Object.keys(kvStore).forEach(k => delete kvStore[k])
  })

  it('默认开启，且开关可持久化', () => {
    const s1 = useInspirationScript()
    expect(s1.enabled.value).toBe(true)
    s1.setEnabled(false)
    expect(s1.enabled.value).toBe(false)
    expect(kvStore['hf:craft:script-on']).toBe('false')

    const s2 = useInspirationScript()
    expect(s2.enabled.value).toBe(false)
    s2.toggleEnabled()
    expect(s2.enabled.value).toBe(true)
  })

  it('新建剧本并落盘，重载后从 KV 恢复', () => {
    const s1 = useInspirationScript()
    expect(s1.projectCount.value).toBe(0)
    const p = s1.createProject('  雨夜来信  ', '  一封迟到十年的信  ')
    expect(p.title).toBe('雨夜来信')
    expect(p.logline).toBe('一封迟到十年的信')
    expect(kvStore['hf:craft:script-projects']).toBeTruthy()

    const s2 = useInspirationScript()
    expect(s2.projectCount.value).toBe(1)
    expect(s2.getProject(p.id)?.title).toBe('雨夜来信')
  })

  it('项目元数据更新与删除', () => {
    const s = useInspirationScript()
    const p = s.createProject('初稿')
    expect(s.updateProjectMeta(p.id, { title: '  定稿  ', logline: '梗概' })).toBe(true)
    expect(s.getProject(p.id)?.title).toBe('定稿')
    expect(s.getProject(p.id)?.logline).toBe('梗概')
    expect(s.updateProjectMeta('no-such', { title: 'x' })).toBe(false)
    expect(s.deleteProject(p.id)).toBe(true)
    expect(s.projectCount.value).toBe(0)
    expect(s.deleteProject(p.id)).toBe(false)
  })

  it('节拍卡：新增/转化灵感/编辑/排序/删除', () => {
    const s = useInspirationScript()
    const p = s.createProject('剧本')
    expect(s.addBeat(p.id, { label: '  开端  ' })).toBe(true)
    expect(s.addBeat(p.id, { label: '', note: 'x' })).toBe(false)
    expect(s.addBeat(p.id, {
      label: '转折', note: '来信揭晓', sourceInspirationId: 'insp_1', sourceTitle: '迟到的信',
    })).toBe(true)
    expect(p.beats.length).toBe(2)
    expect(p.beats[0].label).toBe('开端')
    expect(p.beats[1].sourceTitle).toBe('迟到的信')

    expect(s.updateBeat(p.id, p.beats[0].id, { label: '  新的开端  ', note: '雨夜' })).toBe(true)
    expect(p.beats[0].label).toBe('新的开端')
    expect(p.beats[0].note).toBe('雨夜')

    const secondId = p.beats[1].id
    expect(s.moveBeat(p.id, secondId, -1)).toBe(true)
    expect(p.beats[0].label).toBe('转折')
    expect(s.moveBeat(p.id, p.beats[0].id, -1)).toBe(false)
    expect(s.moveBeat(p.id, 'no-such', 1)).toBe(false)

    expect(s.removeBeat(p.id, p.beats[0].id)).toBe(true)
    expect(p.beats.length).toBe(1)
  })

  it('删除节拍时同步清理分场里的引用', () => {
    const s = useInspirationScript()
    const p = s.createProject('剧本')
    s.addBeat(p.id, { label: '钩子' })
    const beatId = p.beats[0].id
    s.addSceneFromBeat(p.id, beatId)
    expect(p.scenes[0].beatIds).toContain(beatId)
    s.removeBeat(p.id, beatId)
    expect(p.scenes[0].beatIds).not.toContain(beatId)
  })

  it('分场：由节拍生成/新增/编辑/排序/关联节拍', () => {
    const s = useInspirationScript()
    const p = s.createProject('剧本')
    s.addBeat(p.id, { label: 'A', note: '梗概A' })
    s.addBeat(p.id, { label: 'B' })
    const beatA = p.beats[0].id

    expect(s.addSceneFromBeat(p.id, beatA)).toBe(true)
    expect(p.scenes[0].title).toBe('A')
    expect(p.scenes[0].synopsis).toBe('梗概A')
    expect(p.scenes[0].beatIds).toEqual([beatA])
    expect(s.addSceneFromBeat(p.id, 'no-such')).toBe(false)

    expect(s.addScene(p.id)).toBe(true)
    expect(p.scenes[1].title).toBe('第 2 场')
    expect(s.updateScene(p.id, p.scenes[1].id, {
      title: '  雨夜  ', time: ' 黄昏 ', location: ' 老屋 ', characters: ' 阿远 ',
      synopsis: ' 归来 ', dialogue: ' 你终于回来了 ',
    })).toBe(true)
    const scene2 = p.scenes[1]
    expect(scene2.title).toBe('雨夜')
    expect(scene2.time).toBe('黄昏')
    expect(scene2.dialogue).toBe('你终于回来了')

    // 关联/取消节拍
    expect(s.toggleSceneBeat(p.id, scene2.id, beatA)).toBe(true)
    expect(scene2.beatIds).toContain(beatA)
    expect(s.toggleSceneBeat(p.id, scene2.id, beatA)).toBe(true)
    expect(scene2.beatIds).not.toContain(beatA)

    expect(s.moveScene(p.id, scene2.id, -1)).toBe(true)
    expect(p.scenes[0].title).toBe('雨夜')
    expect(s.removeScene(p.id, p.scenes[0].id)).toBe(true)
    expect(p.scenes.length).toBe(1)
  })

  it('Markdown 导出：节拍与分场都进正文', () => {
    const s = useInspirationScript()
    const p = s.createProject('雨夜来信', '迟到十年的信')
    s.addBeat(p.id, { label: '开端', note: '雨夜启程' })
    s.addSceneFromBeat(p.id, p.beats[0].id)
    s.updateScene(p.id, p.scenes[0].id, { time: '黄昏', location: '老屋', dialogue: '你回来了' })

    const result = s.exportMarkdown(p.id)
    expect(result).not.toBeNull()
    expect(result!.content).toContain('# 雨夜来信')
    expect(result!.content).toContain('迟到十年的信')
    expect(result!.content).toContain('## 节拍卡')
    expect(result!.content).toContain('开端')
    expect(result!.content).toContain('## 分场剧本')
    expect(result!.content).toContain('时间：黄昏')
    expect(result!.content).toContain('你回来了')
    expect(result!.filename).toContain('.md')
    expect(result!.charCount).toBeGreaterThan(0)
    expect(s.exportMarkdown('no-such')).toBeNull()
  })

  it('容错：损坏数据不崩溃', () => {
    kvStore['hf:craft:script-projects'] = 'not-json{'
    const s = useInspirationScript()
    expect(s.projectCount.value).toBe(0)

    kvStore['hf:craft:script-projects'] = JSON.stringify([
      { id: 'p1', title: '残缺', beats: [{ label: '只有标题' }] },
    ])
    const s2 = useInspirationScript()
    expect(s2.projectCount.value).toBe(1)
    expect(s2.getProject('p1')?.beats[0].id).toBeTruthy()
    expect(s2.getProject('p1')?.scenes).toEqual([])
  })
})
