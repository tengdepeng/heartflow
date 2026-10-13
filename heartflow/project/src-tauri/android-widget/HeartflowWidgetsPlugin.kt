// ============================================================
// 心流桌面小组件 · Tauri 移动端命令插件
// 暴露 refreshWidgets 命令，供前端
//   invoke('plugin:heartflowWidgets|refreshWidgets')
// 触发原生即时刷新。仅 Android 生效；iOS 如需可加 Swift 命令（当前未实现）。
// ============================================================

package com.heartflow.app

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import app.tauri.plugin.Invoke

@TauriPlugin
class HeartflowWidgetsPlugin(private val activity: Activity) : Plugin(activity) {

    init {
        // 冷启动即刷新一次：App 重启后 widget 不必等系统 30min 周期才拿到最新快照。
        // 失败静默（widget 尚未放置 / 服务未就绪），不阻断启动。
        runCatching { WidgetBridge.refreshAll(activity) }
    }

    @Command
    fun refreshWidgets(invoke: Invoke) {
        val n = runCatching { WidgetBridge.refreshAll(activity) }.getOrDefault(0)
        val ret = JSObject()
        ret.put("refreshed", n)
        invoke.resolve(ret)
    }

    /**
     * 枚举系统已安装应用（供「桌面收纳空间」收纳安卓端 App 图标）。
     * 路线：PackageManager 查 CATEGORY_LAUNCHER 的已安装应用，去重按包名，
     * 回传 [{ id:"sys:<pkg>", name:<label>, exec:<pkg> }]。
     * 失败（无包管理器）静默回空数组，不阻断收纳面板。
     */
    @Command
    fun enumSystemApps(invoke: Invoke) {
        val arr = JSArray()
        runCatching {
            val pm = activity.packageManager
            val intent = Intent(Intent.ACTION_MAIN, null).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            val resolve = pm.queryIntentActivities(intent, 0)
            val seen = mutableSetOf<String>()
            for (ri in resolve) {
                val pkg = ri.activityInfo.packageName
                if (!seen.add(pkg)) continue
                val label = ri.loadLabel(pm).toString()
                val obj = JSObject()
                obj.put("id", "sys:$pkg")
                obj.put("name", label)
                obj.put("exec", pkg)
                arr.put(obj)
            }
        }
        invoke.resolveObject(arr)
    }

    // ============================================================
    // 主屏快捷方式（ShortcutManager）：把房间做成 launcher 图标，点击直达。
    // 与上面的桌面小组件（AppWidgetProvider）是两套独立机制。
    //
    // ⚠️ 取参方式：Tauri 的 Invoke **没有** getString/getBoolean 方法，
    //    只有 getArgs(): JSObject，故一切取参走 invoke.getArgs().getString(k, null)。
    // ============================================================

    /** 创建一枚主屏快捷方式。iconPngB64 为 PNG 的 base64（可空 → 用应用图标）。 */
    @Command
    fun createLauncherShortcut(invoke: Invoke) {
        val args = invoke.getArgs()
        val room = args.getString("room", "") ?: ""
        val label = args.getString("label", "") ?: ""
        val icon = args.getString("iconPngB64", null)
        val ok = ShortcutBridge.create(activity, room, label, icon)
        val ret = JSObject()
        ret.put("ok", ok)
        if (!ok) ret.put("message", "创建主屏快捷方式失败（系统可能不支持动态快捷方式）")
        invoke.resolve(ret)
    }

    /** 删除一枚主屏快捷方式（按房间路由反推 id）。 */
    @Command
    fun removeLauncherShortcut(invoke: Invoke) {
        val room = invoke.getArgs().getString("room", "") ?: ""
        val ok = ShortcutBridge.remove(activity, room)
        val ret = JSObject()
        ret.put("ok", ok)
        invoke.resolve(ret)
    }

    /** 列出本应用创建的主屏快捷方式：[{ room, name }] */
    @Command
    fun listLauncherShortcuts(invoke: Invoke) {
        val arr = JSArray()
        for ((room, label) in ShortcutBridge.list(activity)) {
            val obj = JSObject()
            obj.put("room", room)
            obj.put("name", label)
            arr.put(obj)
        }
        invoke.resolveObject(arr)
    }

    /**
     * 取走 MainActivity.pendingRoom（读即清）。
     *
     * 前端在 onMounted 调一次即可拿到「从哪枚主屏快捷方式进来的」；
     * 用一次性消费避免用户手动切页后又被动跳回去。
     */
    @Command
    fun takePendingRoom(invoke: Invoke) {
        val ret = JSObject()
        ret.put("room", MainActivity.pendingRoom ?: "")
        MainActivity.pendingRoom = null
        invoke.resolve(ret)
    }
}
