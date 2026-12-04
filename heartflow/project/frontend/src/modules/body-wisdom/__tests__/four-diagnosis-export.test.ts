// ============================================================
// T1-8：四诊导出只含已记录事实 + 免责声明，零诊断结论
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  DIFFERENTIATION_DISCLAIMER,
  buildFourDiagnosisExport,
  buildFourDiagnosisPrintHtml,
} from '../four-diagnosis'
import type { FourDiagnosisRecord } from '../four-diagnosis'

function record(): FourDiagnosisRecord {
  return {
    id: 'fd_1',
    category: 'inspection',
    recordedAt: '2026-12-03T09:00:00.000Z',
    inspection: { tongueCoating: 'yellow-greasy', tongueBody: 'red' },
    photoRefs: [{ photoId: 'pc_1', sceneId: 'tongue' }],
    note: '舌面偏红 <测试>',
  }
}

describe('四诊本地导出', () => {
  it('JSON 含 schema/免责声明/全部记录，且不写辨证结论', () => {
    const payload = buildFourDiagnosisExport([record()])
    expect(payload.schemaVersion).toBe(1)
    expect(payload.key).toBe('hf:body_wisdom_four_diagnosis')
    expect(payload.count).toBe(1)
    expect(payload.records[0].note).toBe('舌面偏红 <测试>')
    expect(payload.disclaimer).toBe(DIFFERENTIATION_DISCLAIMER)
    const text = JSON.stringify(payload)
    expect(text).not.toContain('湿热倾向')
    expect(text).not.toContain('处方')
  })

  it('打印 HTML 把枚举值翻成中文并转义用户输入', () => {
    const html = buildFourDiagnosisPrintHtml([record()])
    expect(html).toContain('望诊记录')
    expect(html).toContain('黄腻')
    expect(html).toContain('红')
    expect(html).toContain('舌诊')
    expect(html).toContain('舌面偏红 &lt;测试&gt;')
    expect(html).toContain(DIFFERENTIATION_DISCLAIMER)
    expect(html).not.toContain('http://')
    expect(html).not.toContain('https://')
  })
})
