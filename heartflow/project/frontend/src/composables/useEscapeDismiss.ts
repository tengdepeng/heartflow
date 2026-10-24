// ============================================================
// 浮层「Esc 关闭」契约 —— 单一事实源
// ------------------------------------------------------------
// 背景：项目已有 components/ui/BaseModal.vue 实现了 Esc 关闭，但它自带一套
// 遮罩/面板外观；既有浮层各有各的外观（29 处手写遮罩）⇒ 直接换壳会破版，
// 违反值守恒。于是「Esc 关闭」这个行为被复制成 N 份手写监听，多数根本没写
// ⇒ 键盘用户打开浮层后无法用 Esc 退出。
//
// 本 composable 只抽出**行为层**，不碰任何视觉，可按需接入既有浮层。
//
// 契约四条：
//   ① 只有「打开中」的浮层才响应 Esc —— 关闭态不得劫持全局 Esc
//      （BaseModal 原实现无论开合都会 emit('update:modelValue', false)，属缺陷）
//   ② 嵌套时只有最上层响应（栈顶判定），避免一次 Esc 连关多层
//   ③ 一次 Esc 只触发一次关闭动作 —— 全局只挂**一个** document 监听
//      （若每个浮层各挂一个监听，则 N 个浮层会把同一次 Esc 处理 N 次）
//   ④ 卸载时出栈；最后一个浮层卸载后移除监听，不泄漏
//
// 用法：useEscapeDismiss(() => props.open, () => emit('close'))
// ============================================================
import { onBeforeUnmount, onMounted } from 'vue'

interface DismissEntry {
  /** 该浮层此刻是否打开 */
  isOpen: () => boolean
  /** 关闭动作 */
  dismiss: () => void
}

/** 已挂载浮层栈（后进＝上层） */
const stack: DismissEntry[] = []

/** 全局只挂一个监听，避免同一次 Esc 被处理多次 */
let listening = false

function onGlobalKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  // 从栈顶往下找第一个「打开中」的浮层 —— 只有它响应本次 Esc
  for (let i = stack.length - 1; i >= 0; i--) {
    if (!stack[i].isOpen()) continue
    e.preventDefault()
    stack[i].dismiss()
    return
  }
}

function attach() {
  if (listening) return
  document.addEventListener('keydown', onGlobalKey)
  listening = true
}

function detach() {
  if (listening && stack.length === 0) {
    document.removeEventListener('keydown', onGlobalKey)
    listening = false
  }
}

/**
 * 让当前浮层响应 Esc 关闭。
 * @param isOpen    返回该浮层当前是否打开（关闭态不响应）
 * @param onDismiss 关闭动作（通常是 emit('close') 或改 ref）
 */
export function useEscapeDismiss(isOpen: () => boolean, onDismiss: () => void): void {
  const entry: DismissEntry = { isOpen, dismiss: onDismiss }

  onMounted(() => {
    stack.push(entry)
    attach()
  })

  onBeforeUnmount(() => {
    const i = stack.indexOf(entry)
    if (i >= 0) stack.splice(i, 1)
    detach()
  })
}
