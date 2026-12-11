import { ref } from 'vue'
import * as api from '../../../engine/library/api'

interface IArticleShelfCaptureCtx {
  refreshCollections: () => Promise<void>
  /** 采集后同步刷新文章列表，让新收藏立即出现在书架计数/标签页（桌面端同理） */
  refreshAllArticles?: () => Promise<void>
}

export function useArticleShelfCapture(ctx: IArticleShelfCaptureCtx) {
  // ───────────────── 采集入口（粘贴链接抓取） ─────────────────
  const captureUrl = ref('')
  const capturing = ref(false)
  const captureMsg = ref('')
  const captureErr = ref('')

  async function doCapture(): Promise<void> {
    const url = captureUrl.value.trim()
    if (!url || capturing.value) return
    capturing.value = true
    captureMsg.value = ''
    captureErr.value = ''
    const r = await api.fetchUrl(url)
    capturing.value = false
    if (!r.success) {
      captureErr.value = r.error ?? '抓取失败'
      return
    }
    captureUrl.value = ''
    captureMsg.value = r.data?.duplicated ? '已收藏过这篇，正文已更新' : '已存入收件箱'
    await ctx.refreshCollections()
    if (ctx.refreshAllArticles) await ctx.refreshAllArticles()
  }

  // ───────────────── 剪贴板一键采集（对标浏览器扩展的本地替代） ─────────────────
  const clipMsg = ref('')

  async function pasteFromClipboard(): Promise<void> {
    clipMsg.value = ''
    try {
      const text = await navigator.clipboard.readText()
      const m = text.match(/https?:\/\/\S+/)
      if (!m) {
        clipMsg.value = '剪贴板里没有找到链接'
        return
      }
      captureUrl.value = m[0]
      clipMsg.value = '已从剪贴板取到链接，回车即可收藏'
    } catch {
      clipMsg.value = '读取剪贴板失败（可能未授权），请手动粘贴链接'
    }
  }

  return {
    captureUrl,
    capturing,
    captureMsg,
    captureErr,
    doCapture,
    clipMsg,
    pasteFromClipboard,
  }
}
