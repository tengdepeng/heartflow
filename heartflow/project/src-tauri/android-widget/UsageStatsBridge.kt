// ============================================================
// 用机记录 · Android 使用情况访问权桥接（滕 2026-12-06 授权翻案）
//
// 背景：早期蓝图（2026-08-10 APK 设计哲学）明确「只追踪专注、不追踪分心，
// 不采纳 USAGE_STATS」。本轮用户显式授权推翻，改为本地采集真实 App 前台时长。
// 宪法红线仍守：① 本地私有——数据只落应用私有 filesDir，绝不联网/上报；
// ② 超级自定义——默认关、用户手动授权、可随时关闭并清空，零强制。
//
// 权限特性：PACKAGE_USAGE_STATS 是 signature|privileged 级，运行时 requestPermissions
// 无效，必须引导用户到系统「使用情况访问权」设置页手动开启（与悬浮窗同口径）。
// ============================================================

package com.heartflow.app

import android.app.AppOpsManager
import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject

object UsageStatsBridge {
    const val PREFS_NAME = "hf_native_ui"
    const val KEY_ON = "usage_stats_on"

    /** 偏好镜像（真源在前端 KV）；缺省 false —— 老用户升级不被静默开启。 */
    fun read(ctx: Context): Boolean =
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_ON, false)

    fun write(ctx: Context, on: Boolean) {
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putBoolean(KEY_ON, on).apply()
    }

    /**
     * 权限判定：优先 AppOps（API 21+，最准），失败回落到「queryUsageStats 非空」。
     * 注意：即便 Manifest 声明权限，未在系统设置授权时 query 返回空列表。
     */
    fun granted(ctx: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return false
        return try {
            val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ops.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    ctx.packageName,
                )
            } else {
                @Suppress("DEPRECATION")
                ops.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    ctx.packageName,
                )
            }
            mode == AppOpsManager.MODE_ALLOWED
        } catch (_: Exception) {
            // AppOps 不可用（部分 ROM）→ 用实际能否读到数据兜底
            try {
                readDaily(ctx, System.currentTimeMillis()).length() > 0
            } catch (_: Exception) {
                false
            }
        }
    }

    /** 拉起系统「使用情况访问权」设置页（仅入口，用户决定）。 */
    fun openPermissionSettings(ctx: Context) {
        runCatching {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            } else {
                Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            ctx.startActivity(intent)
        }
    }

    /**
     * 读「当日」各 App 前台时长（毫秒），按包名降序。
     * 纯数据：不含应用名/图标（由前端 PackageManager 枚举映射，隐私最小化）。
     * 过滤本应用自身（避免把 Heartflow 自己算进"别人偷用"）。
     */
    fun readDaily(ctx: Context, nowMs: Long): JSONArray {
        val usm = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return JSONArray()
        val start = startOfDay(nowMs)
        val stats: List<UsageStats> = try {
            usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, nowMs) ?: emptyList()
        } catch (_: Exception) {
            emptyList()
        }
        val self = ctx.packageName
        return toJson(stats, self)
    }

    /** 本地日历日零点（UTC+8 由调用方 nowMs 的时区语义决定；这里按默认时区） */
    fun startOfDay(nowMs: Long): Long {
        val cal = java.util.Calendar.getInstance()
        cal.timeInMillis = nowMs
        cal.set(java.util.Calendar.HOUR_OF_DAY, 0)
        cal.set(java.util.Calendar.MINUTE, 0)
        cal.set(java.util.Calendar.SECOND, 0)
        cal.set(java.util.Calendar.MILLISECOND, 0)
        return cal.timeInMillis
    }

    /**
     * 纯解析（单测可直接喂假数据，无需 Android 环境）：
     * 过滤自身/零时长/非法包名，按 totalTimeInForeground 降序，至多 limit 条。
     */
    fun toJson(stats: List<UsageStats>, selfPkg: String, limit: Int = 50): JSONArray {
        val arr = JSONArray()
        stats.asSequence()
            .filter { it.packageName != selfPkg }
            .filter { it.packageName?.isNotBlank() == true }
            .map { it.packageName to it.totalTimeInForeground }
            .filter { it.second > 0 }
            .groupBy({ it.first }, { it.second })
            .map { (pkg, times) -> pkg to times.sum() }
            .sortedByDescending { it.second }
            .take(limit)
            .forEach { (pkg, ms) ->
                val o = JSONObject()
                o.put("package", pkg)
                o.put("minutes", Math.round(ms / 60000.0 * 10) / 10.0)
                arr.put(o)
            }
        return arr
    }
}
