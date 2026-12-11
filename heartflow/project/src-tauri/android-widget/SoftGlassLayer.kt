// ============================================================
// 桌面小组件 · 柔光玻璃覆盖层（对齐 App 内 soft-glass.css）
//
// RemoteViews 不能用自定义 View/Drawable，但可以 setImageViewBitmap
// 把一张预渲染的 RGBA 图塞进 widget 布局里的覆盖层 ImageView。
// 本类把玻璃材质的三层光学语义画成一张透明底高光图：
//   1. 斜向镜面扫光（45°，环境色 → 暖白 → 透明，强度由 sheen 自适应）
//   2. 柔光斑（点击脉冲时横向扫动并提亮，桌面无指针事件故静态位为 32%）
//   3. 圆角边缘折射亮线（rim light：左上暖白强、右下环境色弱）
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
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import kotlin.math.max
import kotlin.math.min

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
     * @param pulse 操作脉冲 0..1（点击后光斑横扫提亮一瞬）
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
        // 真机系数：0.42 → 0.62 → 0.75（半透叠加太淡在深底上不可见）
        val baseAlpha = (safeSheen * SHEEN_ALPHA_FACTOR * 255).toInt().coerceIn(0, 255)

        // 关键（真机实测修正）：RemoteViews 覆盖层是「独立透明 bitmap」，最终由
        // Launcher 以 SRC_OVER 贴到卡片上——不在卡片背景图层内部。若这里再用
        // SCREEN 混合到透明底，等于「提亮透明」⇒ 输出几乎全透明，真机完全看不到柔光。
        // 正解：普通 SRC_OVER 直接画「带 alpha 的可见高光色」，不刷实底。

        // 层1：斜向镜面扫光（45° 线性渐变取代原来的顶缘一团）
        // 环境色起 → 暖白高光在 42% 处 → 右下透明，模拟玻璃的镜面反射方向性。
        val sheenPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        sheenPaint.shader = LinearGradient(
            0f, 0f, w * 0.85f, h.toFloat(),
            intArrayOf(
                Color.argb(baseAlpha, rgb[0], rgb[1], rgb[2]),
                Color.argb((baseAlpha * 0.55f).toInt().coerceIn(0, 255), 255, 246, 232),
                Color.argb(0, rgb[0], rgb[1], rgb[2]),
            ),
            floatArrayOf(0f, 0.42f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), sheenPaint)

        // 层2：柔光斑（静态 32% 位；点击脉冲时横向扫到 68% 并提亮）
        val spotAlpha = ((0.10f + safePulse * 0.16f) * 255).toInt().coerceIn(0, 255)
        val spotX = w * (0.32f + safePulse * 0.36f)
        val spotPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        spotPaint.shader = RadialGradient(
            spotX, h * 0.30f, max(w, h) * 0.42f,
            intArrayOf(
                Color.argb(spotAlpha, 255, 255, 255),
                Color.argb(0, 255, 255, 255),
            ),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), spotPaint)

        // 层3：圆角边缘折射亮线（rim light）——玻璃感最关键的缺失项。
        // 沿卡片内缘一圈渐变描边：左上暖白最亮，中段淡，右下回到环境色。
        // inset 2px 防止被卡片自身圆角裁掉；圆角按短边 12% 与实际卡片接近。
        val rimAlpha = (baseAlpha * 0.55f).toInt().coerceIn(0, 255)
        val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        rimPaint.style = Paint.Style.STROKE
        rimPaint.strokeWidth = 2.2f
        rimPaint.shader = LinearGradient(
            0f, 0f, w.toFloat(), h.toFloat(),
            intArrayOf(
                Color.argb(rimAlpha, 255, 248, 236),
                Color.argb((rimAlpha * 0.30f).toInt().coerceIn(0, 255), 255, 255, 255),
                Color.argb(rimAlpha, rgb[0], rgb[1], rgb[2]),
            ),
            floatArrayOf(0f, 0.5f, 1f),
            Shader.TileMode.CLAMP,
        )
        val inset = 2f
        val corner = min(w, h) * 0.12f
        canvas.drawRoundRect(
            RectF(inset, inset, w - inset, h - inset), corner, corner, rimPaint,
        )

        return bmp
    }
}
