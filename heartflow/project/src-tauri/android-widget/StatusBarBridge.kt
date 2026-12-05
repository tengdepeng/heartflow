// ============================================================
// 安卓系统状态栏显隐 · 原生桥（超级自定义本地偏好的执行端）
//
// 真源在前端 KV `ui:android-status-bar-hidden`；这里只保留一份镜像到
// SharedPreferences，用于在 WebView/JS 尚未启动时先恢复一次窗口状态。
// 关闭偏好时显式 show(statusBars)，保证零强制：用户随时可把系统状态栏叫回来。
// ============================================================

package com.heartflow.app

import android.app.Activity
import android.content.Context
import android.graphics.Color
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

object StatusBarBridge {
    private const val PREFS = "hf_native_ui"
    private const val KEY_STATUS_BAR_HIDDEN = "status_bar_hidden"

    /** 原生镜像值；缺省 false，避免旧安装用户升级后被静默改窗口。 */
    fun read(ctx: Context): Boolean =
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean(KEY_STATUS_BAR_HIDDEN, false)

    fun write(ctx: Context, hidden: Boolean) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_STATUS_BAR_HIDDEN, hidden)
            .apply()
    }

    /**
     * 应用显隐到当前窗口。
     * - 沿用 MainActivity 的 enableEdgeToEdge，不另起全屏主题，避免改动布局契约。
     * - 隐藏用 BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE：系统手势下拉可临时看到状态栏，
     *   片刻后自动收回；恢复时用 SHOW_BARS_BY_SWIPE，行为回到系统默认。
     */
    fun apply(activity: Activity, hidden: Boolean) {
        runCatching {
            val window = activity.window
            WindowCompat.setDecorFitsSystemWindows(window, false)
            window.statusBarColor = Color.TRANSPARENT
            val controller = WindowCompat.getInsetsController(window, window.decorView) ?: return
            if (hidden) {
                controller.hide(WindowInsetsCompat.Type.statusBars())
                controller.systemBarsBehavior =
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            } else {
                controller.show(WindowInsetsCompat.Type.statusBars())
                controller.systemBarsBehavior =
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_BARS_BY_SWIPE
            }
        }
    }
}
