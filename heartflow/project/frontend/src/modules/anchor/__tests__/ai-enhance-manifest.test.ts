import { describe, it, expect } from 'vitest'
import {
  parseManifest, resolveReadyState, canUse, supportsCapability, stateMessage,
  isGenerativeCapability, type AiEnhanceManifest,
} from '../ai-enhance-manifest'

const SHA_A = 'a'.repeat(64)
const SHA_B = 'b'.repeat(64)
const validManifest: AiEnhanceManifest = {
  schema: 1, name: 'LaMa 离线消除包', version: '1.0.0', runtime: 'onnxruntime-web',
  capabilities: ['inpaint', 'outpaint'],
  files: [{ path: 'lama.onnx', sha256: SHA_A, bytes: 1024 }],
  license: 'Apache-2.0',
}

describe('AI 增强模型包 manifest 契约 + 状态机', () => {
  describe('parseManifest（fail-closed）', () => {
    it('合法 manifest 通过', () => {
      expect(parseManifest(validManifest)).toEqual(validManifest)
    })
    it('schema 非 1 拒绝', () => {
      expect(parseManifest({ ...validManifest, schema: 2 })).toBeNull()
    })
    it('未知 runtime 拒绝（不执行任意脚本）', () => {
      expect(parseManifest({ ...validManifest, runtime: 'eval-js' })).toBeNull()
    })
    it('未知能力拒绝', () => {
      expect(parseManifest({ ...validManifest, capabilities: ['magic-heal'] })).toBeNull()
    })
    it('校验和非 64 位 hex 拒绝', () => {
      expect(parseManifest({ ...validManifest, files: [{ path: 'm.onnx', sha256: 'abc' }] })).toBeNull()
    })
    it('缺 license 拒绝（许可必须如实展示）', () => {
      expect(parseManifest({ ...validManifest, license: '' })).toBeNull()
    })
  })

  describe('resolveReadyState（三条失败路径 + 成功）', () => {
    it('未安装：manifest 缺失', () => {
      expect(resolveReadyState(null)).toBe('not-installed')
      expect(resolveReadyState('')).toBe('not-installed')
    })
    it('manifest 非法 JSON → manifest-invalid', () => {
      expect(resolveReadyState('{bad json')).toBe('manifest-invalid')
    })
    it('manifest 结构非法 → manifest-invalid', () => {
      expect(resolveReadyState(JSON.stringify({ ...validManifest, schema: 99 }))).toBe('manifest-invalid')
    })
    it('文件缺失 → file-missing', () => {
      expect(resolveReadyState(JSON.stringify(validManifest), {})).toBe('file-missing')
      expect(resolveReadyState(JSON.stringify(validManifest), { 'lama.onnx': null })).toBe('file-missing')
    })
    it('校验和不符 → checksum-mismatch（拒绝加载）', () => {
      expect(resolveReadyState(JSON.stringify(validManifest), { 'lama.onnx': SHA_B })).toBe('checksum-mismatch')
    })
    it('校验和一致（大小写不敏感）→ ready', () => {
      expect(resolveReadyState(JSON.stringify(validManifest), { 'lama.onnx': SHA_A.toUpperCase() })).toBe('ready')
    })
  })

  describe('能力门控 + 文案', () => {
    it('只有 ready 且 manifest 声明支持才可用', () => {
      const m = parseManifest(validManifest)
      expect(canUse('ready', m, 'inpaint')).toBe(true)
      expect(canUse('ready', m, 'deglare')).toBe(false) // manifest 未声明去反光
      expect(canUse('checksum-mismatch', m, 'inpaint')).toBe(false)
      expect(canUse('ready', null, 'inpaint')).toBe(false)
    })
    it('未知能力字串不识别', () => {
      expect(isGenerativeCapability('inpaint')).toBe(true)
      expect(isGenerativeCapability('foo')).toBe(false)
    })
    it('每条状态都有面向用户的说明，失败态明确「原图未改动」', () => {
      for (const s of ['not-installed', 'manifest-invalid', 'file-missing', 'checksum-mismatch', 'ready'] as const) {
        expect(stateMessage(s).length).toBeGreaterThan(8)
      }
      expect(stateMessage('checksum-mismatch')).toContain('原图未改动')
      expect(stateMessage('file-missing')).toContain('原图未改动')
      expect(supportsCapability(validManifest, 'outpaint')).toBe(true)
    })
  })
})
