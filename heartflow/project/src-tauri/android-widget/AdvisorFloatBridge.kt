// ============================================================
// 幕僚悬浮球 · 原生桥（状态读取 + 系统悬浮窗权限判定）
//
// 真源在前端 KV `ui:advisor-float-on`；此处只保存一份 SharedPreferences 镜像，
// 供 Foreground Service 在 JS 未运行时也能决定「是否继续显示悬浮球」。
// 状态文本复用小组件快照 widget_data.json（App 已实时写入，零新通道）：
//   timer.running / timer.status → 球上的一行实时状态。
// 关闭偏好时显式 stopService，保证零强制：用户随时可把悬浮球关掉。
// ============================================================

package com.heartflow.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat

object AdvisorFloatBridge {
    const val PREFS_NAME = "hf_native_ui"
    const val KEY_X = "advisor_float_x"
    const val KEY_Y = "advisor_float_y"
    private const val KEY_FLOAT_ON = "advisor_float_on"

    /** 原生镜像值；缺省 false —— 旧安装用户升级后不会被静默加上悬浮球。 */
    fun read(ctx: Context): Boolean =
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_FLOAT_ON, false)

    /** 真源在前端，这里只写镜像；启停服务由插件命令显式调用，避免桥自身产生副作用。 */
    fun write(ctx: Context, on: Boolean) {
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putBoolean(KEY_FLOAT_ON, on).apply()
    }

    /** 上次拖拽位置（未存过返回 null，由 Service 用屏幕右侧默认值）。 */
    fun savedPosition(ctx: Context): Pair<Int, Int>? {
        val p = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!p.contains(KEY_X) || !p.contains(KEY_Y)) return null
        return p.getInt(KEY_X, 0) to p.getInt(KEY_Y, 0)
    }

    /** 系统「显示在其他应用上层」权限（API 23+ 需用户手动授权，不能静默获取）。 */
    fun canDrawOverlay(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx)

    /** 拉起系统授权页；调用方负责在用户返回后重新检查 canDrawOverlay。 */
    fun openPermissionSettings(ctx: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        runCatching {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${ctx.packageName}"),
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ctx.startActivity(intent)
        }
    }

    /** 球上状态：优先读 timer.status，缺失时给静态兜底（永不空白）。 */
    fun statusText(ctx: Context): String = try {
        WidgetSnapshot.read(ctx).optJSONObject("timer")
            ?.optString("status", "")?.takeIf { it.isNotBlank() }
            ?: "心流 · 静候"
    } catch (_: Exception) {
        "心流 · 静候"
    }

    /**
     * 常驻状态条三行（超级自定义 · ui:persistent-hud-on 由前端门控下发）。
     * 快照有 hud 对象且任一非空 → 返回三行；否则返回 null，悬浮球维持旧版单行状态。
     * 纯读本地 widget_data.json，不联网、不写存储。
     */
    fun hudLines(ctx: Context): List<String>? {
        return try {
            val hud = WidgetSnapshot.read(ctx).optJSONObject("hud") ?: return null
            val lines = listOf(
                hud.optString("focus", "").trim(),
                hud.optString("anchor", "").trim(),
                hud.optString("emotion", "").trim(),
            )
            if (lines.any { it.isNotEmpty() }) lines else null
        } catch (_: Exception) {
            null
        }
    }

    fun start(ctx: Context) {
        runCatching {
            ContextCompat.startForegroundService(ctx, Intent(ctx, AdvisorFloatService::class.java))
        }
    }

    fun stop(ctx: Context) {
        runCatching { ctx.stopService(Intent(ctx, AdvisorFloatService::class.java)) }
    }
}
