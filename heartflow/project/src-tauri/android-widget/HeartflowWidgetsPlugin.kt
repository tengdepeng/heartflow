// ============================================================
// 心流桌面小组件 · Tauri 移动端命令插件
// 暴露 refreshWidgets 命令，供前端
//   invoke('plugin:heartflowWidgets|refreshWidgets')
// 触发原生即时刷新。仅 Android 生效；iOS 如需可加 Swift 命令（当前未实现）。
// ============================================================

package com.heartflow.app

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import app.tauri.plugin.Invoke

@TauriPlugin
class HeartflowWidgetsPlugin(private val activity: Activity) : Plugin(activity) {

    /**
     * 主屏快捷方式点进来时携带的目标房间（hf_room extra）。
     *
     * 为什么放插件而不是 MainActivity：MainActivity 在 gen/android 内（被 gitignore，
     * `tauri android init` 重生即丢）。插件源文件在 android-widget/ 受版本管理；且
     * Tauri 的 PluginManager 会把 onNewIntent 转发给每个插件（PluginManager.kt:91），
     * 故冷/热启动都能在此捕获，不依赖任何 gen/ 内自定义代码。
     * 读取即消费（takePendingRoom 置空），避免用户手动切页后被动跳回。
     */
    private var pendingRoom: String? = null

    init {
        // 冷启动：activity.intent 即快捷方式启动 intent（系统已在 onCreate 前设好），
        // 含 hf_room extra。取不到（正常启动）则为空，takePendingRoom 回 ""。
        val cold = activity.intent?.getStringExtra(ShortcutBridge.EXTRA_ROOM)
        if (!cold.isNullOrEmpty()) pendingRoom = cold
        // 冷启动即刷新一次：App 重启后 widget 不必等系统 30min 周期才拿到最新快照。
        // 失败静默（widget 尚未放置 / 服务未就绪），不阻断启动。
        runCatching { WidgetBridge.refreshAll(activity) }
        // 系统状态栏偏好原生镜像：JS 尚未启动时先恢复一次（真源仍是前端 KV）
        StatusBarBridge.apply(activity, StatusBarBridge.read(activity))
    }

    /** 从后台回前台时重放：状态栏状态 + 悬浮球启停（用户从系统授权页返回即刻生效，
     *  权限被撤销也会立即移除悬浮球，无需再切一次开关）。 */
    override fun onResume() {
        super.onResume()
        StatusBarBridge.apply(activity, StatusBarBridge.read(activity))
        val wantsFloat = AdvisorFloatBridge.read(activity)
        val permitted = AdvisorFloatBridge.canDrawOverlay(activity)
        if (wantsFloat && permitted) AdvisorFloatBridge.start(activity)
        else AdvisorFloatBridge.stop(activity)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val r = intent.getStringExtra(ShortcutBridge.EXTRA_ROOM)
        if (!r.isNullOrEmpty()) pendingRoom = r
    }

    @Command
    fun refreshWidgets(invoke: Invoke) {
        val n = runCatching { WidgetBridge.refreshAll(activity) }.getOrDefault(0)
        val ret = JSObject()
        ret.put("refreshed", n)
        invoke.resolve(ret)
    }

    /**
     * 请求把某张原生小组件固定到系统桌面（Android 8+ 的 requestPinAppWidget）。
     * 不依赖各厂商桌面「小部件列表」是否收录本应用；系统会弹一次确认框由用户点添加。
     * key 对应 11 张卡：heartflow/anchors/countdown/focus/calendar/emotion/note/
     * quadrant/heatmap/overview/shelf。
     */
    @Command
    fun requestPinWidget(invoke: Invoke) {
        val key = invoke.getArgs().getString("key", "") ?: ""
        val cls: Class<*>? = when (key) {
            "heartflow" -> HeartflowWidgetProvider::class.java
            "anchors" -> HeartflowAnchorsWidgetProvider::class.java
            "countdown" -> HeartflowCountdownWidgetProvider::class.java
            "focus" -> HeartflowFocusWidgetProvider::class.java
            "calendar" -> HeartflowCalendarWidgetProvider::class.java
            "emotion" -> HeartflowEmotionWidgetProvider::class.java
            "note" -> HeartflowNoteWidgetProvider::class.java
            "quadrant" -> HeartflowQuadrantWidgetProvider::class.java
            "heatmap" -> HeartflowHeatmapWidgetProvider::class.java
            "overview" -> HeartflowOverviewWidgetProvider::class.java
            "shelf" -> HeartflowShelfWidgetProvider::class.java
            else -> null
        }
        val ret = JSObject()
        if (cls == null) {
            ret.put("ok", false)
            ret.put("message", "未知的小组件类型：$key")
            invoke.resolve(ret)
            return
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            ret.put("ok", false)
            ret.put("message", "当前安卓版本不支持一键添加小组件")
            invoke.resolve(ret)
            return
        }
        val mgr = AppWidgetManager.getInstance(activity)
        if (!mgr.isRequestPinAppWidgetSupported) {
            ret.put("ok", false)
            ret.put("message", "当前桌面不支持一键添加，请在桌面空白处手动添加小组件")
            invoke.resolve(ret)
            return
        }
        // 先刷新一次，确保刚固定出来的卡片立即读到最新快照
        runCatching { WidgetBridge.refreshAll(activity) }
        val ok = runCatching {
            mgr.requestPinAppWidget(ComponentName(activity, cls), null, null)
        }.getOrDefault(false)
        ret.put("ok", ok)
        if (!ok) ret.put("message", "系统未接受添加请求，请稍后重试")
        invoke.resolve(ret)
    }

    /**
     * 安卓系统状态栏显隐：前端偏好变更时下发。
     * 参数 hidden=true 隐藏（全屏沉浸），false 恢复系统状态栏。
     * 原生侧只写一份 SharedPreferences 镜像供冷启动/回前台重放，前端 KV 仍是真源。
     */
    @Command
    fun setStatusBarHidden(invoke: Invoke) {
        val hidden = invoke.getArgs().getBoolean("hidden", false)
        StatusBarBridge.write(activity, hidden)
        StatusBarBridge.apply(activity, hidden)
        val ret = JSObject()
        ret.put("ok", true)
        invoke.resolve(ret)
    }

    // ============================================================
    // 幕僚悬浮球（Android 系统级悬浮窗）：用户手动授权 + 前台服务保活。
    // 真源在前端 KV，这里只落原生镜像 + 启停服务；权限未授予时返回 needPermission，
    // 由前端引导到系统设置页，绝不静默申请或绕过用户授权。
    // ============================================================

    /** 悬浮球当前状态：enabled（偏好）/ permission（已授权）/ running（服务已在跑） */
    @Command
    fun getAdvisorFloatState(invoke: Invoke) {
        val ret = JSObject()
        ret.put("enabled", AdvisorFloatBridge.read(activity))
        ret.put("permission", AdvisorFloatBridge.canDrawOverlay(activity))
        ret.put("running", AdvisorFloatBridge.read(activity) && AdvisorFloatBridge.canDrawOverlay(activity))
        invoke.resolve(ret)
    }

    /** 打开系统「显示在其他应用上层」授权页（仅入口，授权与否由用户决定）。 */
    @Command
    fun openAdvisorFloatPermission(invoke: Invoke) {
        AdvisorFloatBridge.openPermissionSettings(activity)
        val ret = JSObject()
        ret.put("ok", true)
        invoke.resolve(ret)
    }

    /**
     * 设置悬浮球开关。on=true 且无权限时返回 needPermission=true、不启服务；
     * on=false 立即停服务移除悬浮球（零强制）。
     */
    @Command
    fun setAdvisorFloat(invoke: Invoke) {
        val on = invoke.getArgs().getBoolean("on", false)
        AdvisorFloatBridge.write(activity, on)
        val permitted = AdvisorFloatBridge.canDrawOverlay(activity)
        if (on && permitted) AdvisorFloatBridge.start(activity)
        else AdvisorFloatBridge.stop(activity)
        val ret = JSObject()
        ret.put("ok", true)
        ret.put("needPermission", on && !permitted)
        ret.put("running", on && permitted)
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
     * 取走 pendingRoom（读即清）。
     *
     * 前端在 onMounted 调一次即可拿到「从哪枚主屏快捷方式进来的」；
     * 用一次性消费避免用户手动切页后又被动跳回去。房间的捕获见本类 init / onNewIntent。
     */
    @Command
    fun takePendingRoom(invoke: Invoke) {
        val ret = JSObject()
        ret.put("room", pendingRoom ?: "")
        pendingRoom = null
        invoke.resolve(ret)
    }

    /**
     * 取走桌面小组件交互按钮积攒的动作队列（读即清）。
     * 前端在 App 可见时轮询本命令，按 action 分派到对应 store（专注/情绪/心锚等），
     * 不打断用户当前页面。App 未运行时动作留在队列，下次可见时兑现。
     * 返回 JSArray：[{ action, arg, ts }]。
     */
    @Command
    fun takeWidgetActions(invoke: Invoke) {
        invoke.resolveObject(WidgetActionStore.takeAll(activity))
    }

    // ============================================================
    // 用机记录（UsageStats · 滕 2026-12-06 授权翻案）
    // 权限为系统级「使用情况访问权」，只能由用户在系统设置手动授予；
    // 插件只提供入口与数据读取，默认关、可随时清空，数据仅在本地。
    // ============================================================

    /** 状态：enabled（偏好）/ permission（系统授权）/ running（二者皆真） */
    @Command
    fun getUsageStatsState(invoke: Invoke) {
        val on = UsageStatsBridge.read(activity)
        val permitted = UsageStatsBridge.granted(activity)
        val ret = JSObject()
        ret.put("enabled", on)
        ret.put("permission", permitted)
        ret.put("running", on && permitted)
        invoke.resolve(ret)
    }

    /** 拉起系统「使用情况访问权」设置页（仅入口） */
    @Command
    fun openUsageStatsPermission(invoke: Invoke) {
        UsageStatsBridge.openPermissionSettings(activity)
        val ret = JSObject()
        ret.put("ok", true)
        invoke.resolve(ret)
    }

    /**
     * 读当日各 App 前台时长。未开偏好或无权限 → 空数组（零强制、不越权预读）。
     * 返回 JSArray：[{ package, minutes }]（分钟，1 位小数；不含应用名，前端本地映射）。
     */
    @Command
    fun readUsageStats(invoke: Invoke) {
        val on = UsageStatsBridge.read(activity)
        val permitted = UsageStatsBridge.granted(activity)
        val arr = if (on && permitted) {
            UsageStatsBridge.readDaily(activity, System.currentTimeMillis())
        } else {
            org.json.JSONArray()
        }
        val ret = JSObject()
        ret.put("items", arr)
        ret.put("permission", permitted)
        invoke.resolve(ret)
    }

    /** 设置开关；on=true 且无权限返回 needPermission=true 由前端引导授权页。 */
    @Command
    fun setUsageStats(invoke: Invoke) {
        val on = invoke.getArgs().getBoolean("on", false)
        UsageStatsBridge.write(activity, on)
        val permitted = UsageStatsBridge.granted(activity)
        val ret = JSObject()
        ret.put("ok", true)
        ret.put("needPermission", on && !permitted)
        ret.put("running", on && permitted)
        invoke.resolve(ret)
    }

    /**
     * 请系统把「心流」下拉快捷开关加入控制中心（Android 13+ 原生引导弹窗）。
     * 低版本无该 API，返回 ok=false + 引导文案（用户可在下拉面板编辑里手动添加）。
     */
    @Command
    fun requestAddQuickTile(invoke: Invoke) {
        val ret = JSObject()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            ret.put("ok", false)
            ret.put("message", "当前系统不支持一键添加，请下拉控制中心点「编辑」手动添加「心流」")
            invoke.resolve(ret)
            return
        }
        runCatching {
            val sbm = activity.getSystemService(android.app.StatusBarManager::class.java)
            if (sbm == null) {
                ret.put("ok", false)
                ret.put("message", "系统未提供快捷开关服务，请手动添加")
                invoke.resolve(ret)
                return
            }
            val comp = ComponentName(activity, HeartflowTileService::class.java)
            val icon = android.graphics.drawable.Icon.createWithResource(activity, R.drawable.ic_tile_heartflow)
            sbm.requestAddTileService(comp, "心流", icon, activity.mainExecutor) { result ->
                val added = result == android.app.StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED ||
                    result == android.app.StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED
                val out = JSObject()
                out.put("ok", added)
                out.put("alreadyAdded", result == android.app.StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED)
                if (!added) out.put("message", "未添加到控制中心，可下拉面板点「编辑」手动添加")
                runCatching { invoke.resolve(out) }
            }
        }.onFailure { e ->
            ret.put("ok", false)
            ret.put("message", "唤起系统添加入口失败：" + (e.message ?: "未知原因"))
            runCatching { invoke.resolve(ret) }
        }
    }
}
