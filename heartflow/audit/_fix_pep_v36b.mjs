/**
 * W2 对比度整改 · 单文件簇第 36 批(扩单) codemod
 * 目标文件: heartflow/project/frontend/src/components/PluginEcosystemPanel.vue
 *
 * 策略: 该文件为硬编码浅色半透明卡(.pep/.pep-stat/.pep-recs-item), 深底模式下卡面合成后
 *       实测 rgb(211,214,213)(L=0.675) 比浅底合成 rgb(247,249,247) 更暗, 因此深色文字只要
 *       在深底中灰卡上 >=4.5:1, 浅底必然达标 => 统一压深 base color, 不需要 [data-bg="light"] 覆写。
 *
 * 用法(cwd 必须为 /e/Heartflow/heartflow):
 *   node project/frontend/audit/_fix_pep_v36b.mjs
 *
 * 说明: 每个替换项(old -> new)均为完整行/完整片段, 保证唯一; 脚本断言命中次数 === 1,
 *       命中异常立即 throw, 不做任何容错或自适应调整。全部通过后才一次性写回。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 目标路径由脚本自身位置推导(<repo>/heartflow/audit/ 的上级), 不依赖进程 cwd。
const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..')
const TARGET = path.resolve(
  REPO,
  'project/frontend/src/components/PluginEcosystemPanel.vue'
)

/** @type {Array<{ id: string, old: string, new: string }>} */
const REPLACEMENTS = []

// A. 模板绑定修复: recoType() 返回中文 => 生成 "tag-安全" 这类中文类名, 与 CSS 的英文
//    .tag-security/.tag-performance/.tag-maintenance/.tag-discovery/.tag-usage 零匹配,
//    导致该 span 无 color/background, 继承全局暖白 rgb(232,232,237) 压浅卡仅 1.07:1。
//    改用原始英文 r.type 恢复分类色(仅影响类名, 显示文本仍走 recoLabel(r.type))。
REPLACEMENTS.push({
  id: 'A-L129-recs-tag-binding',
  old: '          <span class="pep-recs-tag" :class="`tag-${recoType(r.type)}`">{{ recoLabel(r.type) }}</span>',
  new: '          <span class="pep-recs-tag" :class="`tag-${r.type}`">{{ recoLabel(r.type) }}</span>',
})

// B. style 块顶部总注释
const STYLE_HEADER_COMMENT = [
  '/* W2 对比度收编：本组件是硬编码浅色卡（.pep/.pep-stat/.pep-recs-item 均为半透明浅底），两主题合成背景都亮，',
  '   但深底模式叠深色 app-shell 后卡片合成底反而更暗，实测 rgb(211,214,213)(L=0.675)，浅底为 rgb(247,249,247)。',
  '   故深色文字只需在「深底中灰卡」上 ≥4.5:1，浅底必然更佳，无需 [data-bg="light"] 覆写。',
  '   本批 15 类由原中浅色统一压深；其中 health--warning/--critical、chip--warn、guard.is-on、cat-count',
  '   探针当前未采到（受数据与开关状态控制），但与同源类同底，数学上必然不达标，故一并预防性收编。',
  '   另修 L129 绑定 bug：tag 类名原用 recoType() 生成中文（如 tag-安全），匹配不到 CSS 的英文 .tag-*，',
  '   导致该标签无 color/background、继承暖白压浅卡仅 1.07:1；改用原始英文 r.type 恢复分类色。 */',
].join('\n')

REPLACEMENTS.push({
  id: 'B-style-header-comment',
  old: '<style scoped>\n.pep {',
  new: '<style scoped>\n' + STYLE_HEADER_COMMENT + '\n.pep {',
})

/**
 * 注册一条 CSS 单行替换。
 * @param {string} id 可读标识
 * @param {string} line 完整行原文, 结尾不带换行
 * @param {string} nextLine 完整行新文, 结尾不带换行
 */
function pushLine(id, line, nextLine) {
  REPLACEMENTS.push({ id, old: line, new: nextLine })
}

// C. CSS color 压深(逐行, 均为文件中的完整行, 命中唯一)
pushLine(
  'C01-pep-sub',
  '.pep-sub { margin: 0; font-size: var(--hf-f-xs); color: #7a8f98; }',
  '.pep-sub { margin: 0; font-size: var(--hf-f-xs); color: #344850; }'
)
pushLine(
  'C02-pep-health',
  '.pep-health { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-bold); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-device); background: #dfeef0; color: #2f7a88; }',
  '.pep-health { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-bold); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-device); background: #dfeef0; color: #286a78; }'
)
pushLine(
  'C03-pep-health--warning',
  '.pep-health--warning { background: #f7e8c8; color: #b07a1f; }',
  '.pep-health--warning { background: #f7e8c8; color: #7a5010; }'
)
pushLine(
  'C04-pep-health--critical',
  '.pep-health--critical { background: #f3d3cb; color: #b04a2f; }',
  '.pep-health--critical { background: #f3d3cb; color: #8a2e18; }'
)
pushLine(
  'C05-pep-block-label',
  '.pep-block-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); letter-spacing: 2px; color: #3f8fa0; text-transform: uppercase; }',
  '.pep-block-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); letter-spacing: 2px; color: #1f5260; text-transform: uppercase; }'
)
pushLine(
  'C06-pep-chip',
  '.pep-chip { background: rgba(120, 180, 200, 0.14); border: 1px solid rgba(96, 150, 160, 0.2); border-radius: var(--hf-r-device); padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); color: #2f6a78; }',
  '.pep-chip { background: rgba(120, 180, 200, 0.14); border: 1px solid rgba(96, 150, 160, 0.2); border-radius: var(--hf-r-device); padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); color: #1f5260; }'
)
pushLine(
  'C07-pep-chip--warn',
  '.pep-chip--warn { background: rgba(200, 140, 60, 0.16); border-color: rgba(190, 130, 50, 0.3); color: #a06a20; }',
  '.pep-chip--warn { background: rgba(200, 140, 60, 0.16); border-color: rgba(190, 130, 50, 0.3); color: #6b4210; }'
)
pushLine(
  'C08-pep-cat-name',
  '.pep-cat-name { color: #52707c; }',
  '.pep-cat-name { color: #344850; }'
)
pushLine(
  'C09-pep-cat-count',
  '.pep-cat-count { text-align: right; color: #52707c; font-weight: var(--hf-fw-semibold); }',
  '.pep-cat-count { text-align: right; color: #344850; font-weight: var(--hf-fw-semibold); }'
)
pushLine(
  'C10-pep-guard-is-on',
  '.pep-guard.is-on { color: #2f8a5a; }',
  '.pep-guard.is-on { color: #1a5c38; }'
)
pushLine(
  'C11-pep-guard-is-off',
  '.pep-guard.is-off { color: #b04a2f; }',
  '.pep-guard.is-off { color: #8a2e18; }'
)
pushLine(
  'C12-pep-perm-count',
  '.pep-perm-count { color: #9b8b80; }',
  '.pep-perm-count { color: #5a4a3e; }'
)
pushLine(
  'C13-tag-security',
  '.tag-security { background: #f3d3cb; color: #b04a2f; }',
  '.tag-security { background: #f3d3cb; color: #8a2e18; }'
)
pushLine(
  'C14-tag-performance',
  '.tag-performance { background: #f7e8c8; color: #b07a1f; }',
  '.tag-performance { background: #f7e8c8; color: #7a5010; }'
)
pushLine(
  'C15-tag-discovery',
  '.tag-discovery { background: #e4efe0; color: #2f7a4a; }',
  '.tag-discovery { background: #e4efe0; color: #1e5c32; }'
)
pushLine(
  'C16-pep-recs-desc',
  '.pep-recs-desc { color: #7a868c; }',
  '.pep-recs-desc { color: #344850; }'
)

function main() {
  const src = fs.readFileSync(TARGET, 'utf8')
  let out = src
  let changed = 0

  for (const item of REPLACEMENTS) {
    const hits = out.split(item.old).length - 1
    if (hits !== 1) {
      throw new Error(
        `[${item.id}] 命中次数 = ${hits} (期望 1)，终止。old=\n${item.old}`
      )
    }
    out = out.replace(item.old, item.new)
    changed += 1
    console.log(`OK  ${item.id}  (hits=1)`)
  }

  if (out === src) {
    throw new Error('未产生任何改动，终止。')
  }

  fs.writeFileSync(TARGET, out, 'utf8')
  console.log(`\n全部 ${changed} 项替换通过并写回: ${TARGET}`)
}

main()
