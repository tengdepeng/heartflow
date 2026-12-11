// ============================================================
// 桌面小组件 · 柔光玻璃覆盖层（对齐 App 内 soft-glass.css）
//
// RemoteViews 不能用自定义 View/Drawable，但可以 setImageViewBitmap
// 把一张预渲染的 RGBA 图塞进 widget 布局里的覆盖层 ImageView。
// 本类把 App 内 CSS 的三层柔光語义画成一张透明底高光图：
//   1. 环境色径向高光（顶缘，随房间 accent 染色，强度由 sheen 自适应）
//   2. 柔光斑（App 内跟随指针；桌面无指针事件 → 静态 50%/30% 默认位）
//   3. 操作脉冲（点击按钮后提亮一瞬，随下次快照刷新体现）
//
// 对比度纪律：覆盖层是独立半透明 bitmap（Launcher 以 SRC_OVER 贴到卡片），
// 因此直接画「带 alpha 的可见高光色」而非 SCREEN 到透明底（后者提亮透明=不可见，
// 真机实测坑）。不刷实底、不叠暗色，文字保持原样可读。
// 纯函数：输入 tint/sheen/pulse/尺寸 → 输出 Bitmap，不依赖任何 Android View，
// 便于 JVM 层单测；任何异常由调用方 catch 后跳过覆盖层（零行为变化）。
// ============================================================

package com.heartflow.app

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import kotlin.math.max

object SoftGlassLayer {
    /** 与 CSS soft-glass.css 一致的兜底色（暖琥珀）与 sheen 区间 */
    private val FALLBACK_TINT = intArrayOf(212, 165, 116)
    private const val SHEEN_ALPHA_FACTOR = 0.75f
    private const val MIN_SHEEN = 0.25f
    private const val MAX_SHEEN = 0.75f

    /**
     * 渲染柔光覆盖层。
     * @param tint 环境色 RGB（房间 accent 解析所得）；非法值回退暖琥珀
     * @param sheen 自适应通透度 0.25..0.75（亮环境低、暗环境高）
     * @param pulse 操作脉冲 0..1（点击后提亮一瞬）
     * @param w/h 像素尺寸（由 widget 覆盖层 ImageView 实测或快照尺寸）
     */
    fun render(
        tint: IntArray?,
        sheen: Float,
        pulse: Float = 0f,
        w: Int = 300,
        h: Int = 150,
    ): Bitmap? {
        if (w <= 0 || h <= 0) return null
        val rgb = if (tint != null && tint.size >= 3 &&
            tint[0] in 0..255 && tint[1] in 0..255 && tint[2] in 0..255
        ) tint else FALLBACK_TINT

        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val safeSheen = sheen.coerceIn(MIN_SHEEN, MAX_SHEEN)
        val safePulse = pulse.coerceIn(0f, 1f)

        // 关键（真机实测修正）：RemoteViews 覆盖层是「独立透明 bitmap」，最终由
        // Launcher 以 SRC_OVER 贴到卡片上——不在卡片背景图层内部。若这里再用
        // SCREEN 混合到透明底，等于「提亮透明」⇒ 输出几乎全透明，真机完全看不到柔光。
        // 正解：直接用普通 SRC_OVER 画「带 alpha 的可见高光色」，让暖色光晕本身
        // 浮现在卡片上；透明度由 sheen 控制，仍不刷实底、文字依旧可读。
        val lightPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        val cx = w / 2f
        val radius = max(w, h) * 0.62f

        // 层1：顶缘环境色高光（radial-gradient 120% 60% at 50% 0%）
        // 真机系数：0.42 → 0.62 → 0.75（按滕要求再提一档）——半透叠加太淡在深底上不可见。
        val topAlpha = (safeSheen * SHEEN_ALPHA_FACTOR * 255).toInt().coerceIn(0, 255)
        val topColors = intArrayOf(
            Color.argb(topAlpha, rgb[0], rgb[1], rgb[2]),
            Color.argb(0, rgb[0], rgb[1], rgb[2]),
        )
        lightPaint.shader = RadialGradient(
            cx, 0f, radius,
            topColors, floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), lightPaint)

        // 层2：柔光斑（白色低透明，静态 50%/30% + 脉冲提亮）
        val spotAlpha = ((0.10f + safePulse * 0.12f) * 255).toInt().coerceIn(0, 255)
        val spotColors = intArrayOf(
            Color.argb(spotAlpha, 255, 255, 255),
            Color.argb(0, 255, 255, 255),
        )
        val spotRadius = max(w, h) * 0.42f
        lightPaint.shader = RadialGradient(
            cx, h * 0.30f, spotRadius,
            spotColors, floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), lightPaint)

        return bmp
    }
}
