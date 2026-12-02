import { ref } from 'vue'
import * as api from '../../../engine/library/api'

interface IArticleShelfBundleCtx {
  refreshCollections: () => Promise<void>
}

export function useArticleShelfBundle(ctx: IArticleShelfBundleCtx) {
  // ───────────────── 导入 / 导出（T08） ─────────────────
  const bundleBusy = ref(false)
  const bundleMsg = ref('')
  const bundleErr = ref('')

  // ───────────────── Obsidian 兼容 Markdown 导出（T10） ─────────────────
  const mdBusy = ref(false)
  const mdMsg = ref('')
  const mdErr = ref('')

  /** 让用户选一个目标文件夹；取消或对话框不可用返回 null */
  async function pickTargetDir(): Promise<string | null> {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const p = await open({ directory: true, multiple: false })
      return typeof p === 'string' && p ? p : null
    } catch (e) {
      console.error('[library] 打开文件夹对话框失败:', e)
      return null
    }
  }

  /**
   * 导出为 Obsidian 兼容 Markdown。
   * 后端直接写到用户选定的目录（不经 fs 插件，规避 scope 授权）；
   * 导出内容为每篇文章一篇 .md（含 YAML frontmatter + 离线图 + 划线）+ 一个 MOC 索引。
   */
  async function doExportMarkdown(): Promise<void> {
    if (mdBusy.value) return
    mdBusy.value = true
    mdMsg.value = ''
    mdErr.value = ''
    try {
      const dir = await pickTargetDir()
      if (!dir) {
        mdMsg.value = '已取消导出'
        return
      }
      const r = await api.exportMarkdown(dir, 'all')
      if (!r.success || !r.data) {
        mdErr.value = r.error ?? '导出失败'
        return
      }
      const d = r.data
      mdMsg.value =
        `已导出 ${d.notesWritten} 篇笔记（共 ${d.articlesExported} 篇）、${d.assetsCopied} 张离线图到 ${d.targetDir}；` +
        `用 Obsidian 打开该目录即可，索引见「藏书阁导出索引.md」`
    } catch (e) {
      mdErr.value = e instanceof Error ? e.message : String(e)
    } finally {
      mdBusy.value = false
    }
  }

  /** 让用户选保存位置；返回路径，取消或对话框不可用返回 null */
  async function pickSavePath(defaultName: string): Promise<string | null> {
    try {
      // 函数内 dynamic import —— 顶层 import 会让 vitest happy-dom 加载崩
      const { save } = await import('@tauri-apps/plugin-dialog')
      const p = await save({
        defaultPath: defaultName,
        filters: [{ name: 'Zip 打包', extensions: ['zip'] }],
      })
      return typeof p === 'string' && p ? p : null
    } catch (e) {
      console.error('[library] 打开保存对话框失败:', e)
      return null
    }
  }

  /** 让用户选要导入的 zip；取消或对话框不可用返回 null */
  async function pickOpenPath(): Promise<string | null> {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const p = await open({
        multiple: false,
        filters: [{ name: 'Zip 打包', extensions: ['zip'] }],
      })
      return typeof p === 'string' && p ? p : null
    } catch (e) {
      console.error('[library] 打开文件对话框失败:', e)
      return null
    }
  }

  /**
   * 导出书库。
   * 优先让用户选保存位置——后端直接写到该路径（不经 fs 插件，规避 scope 授权）；
   * 对话框不可用时退回后端默认路径，并把路径明说出来，不静默失败。
   */
  async function doExport(): Promise<void> {
    if (bundleBusy.value) return
    bundleBusy.value = true
    bundleMsg.value = ''
    bundleErr.value = ''
    try {
      const chosen = await pickSavePath(`library-export-${Date.now()}.zip`)
      const r = await api.exportBundle(chosen ?? undefined)
      if (!r.success || !r.data) {
        bundleErr.value = r.error ?? '导出失败'
        return
      }
      bundleMsg.value = chosen
        ? `已导出到 ${r.data}`
        : `已导出到 ${r.data}（未能打开保存对话框，请自行拷贝该文件）`
    } finally {
      bundleBusy.value = false
    }
  }

  /** 导入书库（merge：已存在的文章跳过，不产生副本） */
  async function doImport(): Promise<void> {
    if (bundleBusy.value) return
    bundleBusy.value = true
    bundleMsg.value = ''
    bundleErr.value = ''
    try {
      const chosen = await pickOpenPath()
      if (!chosen) {
        bundleMsg.value = '已取消导入'
        return
      }
      const r = await api.importBundle(chosen, 'merge')
      if (!r.success || !r.data) {
        bundleErr.value = r.error ?? '导入失败'
        return
      }
      const d = r.data
      bundleMsg.value = `导入完成：新增 ${d.articlesAdded} 篇，跳过 ${d.articlesSkipped} 篇，正文 ${d.bodyFiles} 个，离线图 ${d.assetFiles} 张`
      await ctx.refreshCollections()
    } finally {
      bundleBusy.value = false
    }
  }

  return {
    bundleBusy,
    bundleMsg,
    bundleErr,
    mdBusy,
    mdMsg,
    mdErr,
    doExportMarkdown,
    doExport,
    doImport,
  }
}
