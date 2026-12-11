// ============================================================
// 系统小组件共享配色适配器
// 数据源：widget_data.json.theme（前端三级级联解析后写入）
// 降级：字段缺失 / 非法色值时回退到原有硬编码深底冷灰，兼容旧包体。
// ============================================================

package com.heartflow.app

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.os.Build
import android.widget.RemoteViews
import org.json.JSONObject

object WidgetTheme {
    /**
     * bgAlpha：桌面卡片背景透明度（0-255）。
     * 默认 0.74——小组件规范源 widget_bg.xml 原本是 #F2（95%）半透明，
     * 但 applyBackground 用 Color.parseColor(#RRGGBB) 把 alpha 冲成 255，
     * 导致真机上半屏整块不透明、用户自定义壁纸被盖住（12-10 截图反馈）。
     * 保留默认半透明，同时尊重前端小组件「透明」滑块下发的 alpha。
     */
    data class Colors(
        val bg: Int,
        val text: Int,
        val accent: Int,
        val bgAlpha: Int = DEFAULT_BG_ALPHA,
    )

    /** 与改版前布局里的硬编码值一致：深蓝黑底 + 冷灰蓝正文 + 品牌琥珀 */
    val DEFAULT = Colors(
        Color.parseColor("#181e30"),
        Color.parseColor("#e8e8ed"),
        Color.parseColor("#d4a15a"),
    )

    const val DEFAULT_BG_ALPHA = 188

    /** 读取快照主题；任何异常都返回 DEFAULT，保证小组件永不崩 */
    fun from(context: Context): Colors {
        val obj: JSONObject? = try {
            WidgetSnapshot.read(context).optJSONObject("theme")
        } catch (_: Exception) {
            null
        }
        if (obj == null) return DEFAULT

        fun parse(key: String, fallback: Int): Int = try {
            val raw = obj.optString(key, "")
            if (raw.isEmpty()) fallback else Color.parseColor(raw)
        } catch (_: Exception) {
            fallback
        }
        // alpha 可为 0..1 浮点或 0..255 整数；脏值回退默认半透明。
        // 1.0 / 255 是用户显式选的「不透明」，照办；缺省才用默认透出壁纸。
        fun alphaOf(key: String): Int? {
            val raw = obj.opt(key) ?: return null
            val value = when (raw) {
                is Number -> raw.toFloat()
                is String -> raw.toFloatOrNull() ?: return null
                else -> return null
            }
            if (value.isNaN()) return null
            val scaled = if (value in 0f..1f) value * 255f else value
            return scaled.toInt().coerceIn(64, 255)
        }

        return Colors(
            bg = parse("bg", DEFAULT.bg),
            text = parse("text", DEFAULT.text),
            accent = parse("accent", DEFAULT.accent),
            bgAlpha = alphaOf("alpha") ?: alphaOf("bgAlpha") ?: DEFAULT_BG_ALPHA,
        )
    }

    /** 根容器上色：API 31+ 用 tint 保留 shape 圆角；低版本退回纯色背景（降级可接受） */
    fun applyBackground(views: RemoteViews, bg: Int, alpha: Int = DEFAULT_BG_ALPHA) {
        // Color.parseColor 产出的 #RRGGBB alpha 恒 255，必须显式合成 alpha，
        // 否则 widget_bg.xml 的 #F2 半透明会被 tint 覆盖，壁纸彻底不可见。
        val tinted = Color.argb(
            alpha.coerceIn(0, 255),
            Color.red(bg), Color.green(bg), Color.blue(bg),
        )
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                views.setColorStateList(
                    R.id.widget_root,
                    "setBackgroundTintList",
                    ColorStateList.valueOf(tinted),
                )
            } else {
                views.setInt(R.id.widget_root, "setBackgroundColor", tinted)
            }
        } catch (_: Exception) {
            // 某些厂商 ROM 的 RemoteViews 反射受限：保留布局默认色即可
        }
    }

    /** 统一上色：正文 id 用 text，强调 id 用 accent */
    fun apply(
        views: RemoteViews,
        colors: Colors,
        textIds: IntArray = intArrayOf(),
        accentIds: IntArray = intArrayOf(),
    ) {
        applyBackground(views, colors.bg, colors.bgAlpha)
        for (id in textIds) {
            try { views.setTextColor(id, colors.text) } catch (_: Exception) {}
        }
        for (id in accentIds) {
            try { views.setTextColor(id, colors.accent) } catch (_: Exception) {}
        }
    }

    /**
     * 进度条上色：已完成段用 accent，轨道用 accent 的低透明度混色，
     * 使浅色/深色主题下都与卡片同调。API 31+ 用 setColorStateList 反射上色；
     * 低版本 / 厂商 ROM 反射受限时保留布局里的默认色（降级安全，小组件不崩）。
     */
    fun applyProgressBar(views: RemoteViews, barId: Int, accent: Int) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
        try {
            val track = Color.argb(48, Color.red(accent), Color.green(accent), Color.blue(accent))
            views.setColorStateList(barId, "setProgressTintList", ColorStateList.valueOf(accent))
            views.setColorStateList(barId, "setProgressBackgroundTintList", ColorStateList.valueOf(track))
        } catch (_: Exception) {
            // 保留 layout 默认进度条色
        }
    }
}
