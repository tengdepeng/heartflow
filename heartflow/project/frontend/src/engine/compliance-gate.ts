// ============================================================
// 宪法合规硬门控 · 单一真源
// 蓝图宪法第5条「按需开启 / 无推送」：禁止 OS 级主动推送（浏览器/桌面通知）。
//
// 此前门控只内联在 push-channel 组合式内部，导致 useDesktopTouchpoints /
// rest/notification-bridge / engine/automation 三处直连 new Notification 绕过
// 宪法。本模块把「是否禁止 OS 通知」抽成唯一函数，所有 OS 通知发射点必须
// 经过它，确保第5条端到端 fail-closed。
//
// 语义（与历史实现保持一致，不扩大范围）：
//   - 读取 useConfigStore().config.complianceOverride.notificationBlocked
//   - true  => 禁止（宪法第5条启用）
//   - false => 放行
//   - 读取异常 => 返回 false（防御性 fail-open，运行期 config 必在，极少触发）
// ============================================================

import { useConfigStore } from '../stores/config'

/**
 * 宪法第5条硬门控：OS 级主动推送是否应被禁止。
 * 所有浏览器/桌面原生通知发射点（push-channel、桌面触角、息壤提醒、
 * 自动化 notify 动作）在 `new Notification` 之前必须调用本函数，
 * blocked 时直接 return，确保端到端 fail-closed。
 */
export function isOsNotificationBlocked(): boolean {
  try {
    const override = useConfigStore().config?.complianceOverride
    return !!override?.notificationBlocked
  } catch {
    return false
  }
}

/**
 * 宪法第1条硬门控：外部链接（openUrl / openExternal / system browser）
 * 是否应被阻断。默认 true（fail-closed）——开箱零外链。
 * 必须由用户在宪法页面显式开启 allowExternalLinks = true 才能放行。
 *
 * 纯本地 deep-link / Ctrl+Shift+H / 文件拖入 / 全局快捷键 不受此门控影响。
 */
export function isExternalLinkBlocked(): boolean {
  try {
    const override = useConfigStore().config?.complianceOverride
    // 默认 false → 但 allowExternalLinks 也默认 false → 被阻断
    return !override?.allowExternalLinks
  } catch {
    return true
  }
}

/**
 * 弹性宪法（默认启用）：文案中立性检测是否启用。
 *
 * 覆盖 gentleFacts / 旅程 prompt / 引擎输出文案中的：
 *   评价词（好/坏/改善/提升/更…了/放松/紧张）
 *   因果词（导致/因为/降低/帮助/影响/造成）
 *   命令式（应该/必须/你需要/一定要/请你）
 *
 * 对应 complianceOverride.forbiddenPatterns 字段：
 *   - 字段语义是"用户关闭了检测" → true = 检测被关闭
 *   - 规则是否启用 = !override.forbiddenPatterns
 *
 * 默认规则开启（温和文案）。用户在宪法编辑器关闭后，所有引擎层的正则
 * 闸门会被跳过——让超级自定义生效。
 *
 * 配置读取异常 → fail-open（不拦），运行期 config 必在，极少触发。
 */
export function isForbiddenPatternsEnabled(): boolean {
  try {
    const override = useConfigStore().config?.complianceOverride
    // 用户显式关闭检测（forbiddenPatterns=true）→ 规则关闭 → 返回 false
    return !(override?.forbiddenPatterns ?? false)
  } catch {
    return false // fail-open
  }
}
