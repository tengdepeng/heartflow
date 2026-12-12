// ============================================================
// 幕僚悬浮球 · idle 装饰层（暖光晕呼吸 + 游走扫光）
//
// 设计口径对齐前端 OrbShell.vue：
//   - ms-glow-pulse  5.4s  opacity 0.62↔1   暖光晕明灭
//   - ms-aura-breathe 7s   scale  1↔1.04    光晕轻微涨缩
//   - ms-orb-sheen-sweep 9s translateX ±32% 45° 亮带缓扫
// 安卓悬浮窗是 WindowManager 里的透明 View，不能直接用前端 CSS，
// 故做成 glyph TextView 的 foreground Drawable：叠加在立绘之上、
// 不碰 background（立绘/几何/流字），形态热更新 applyShape 零冲突。
//
// 动画相位由外部 ValueAnimator 驱动（auraPhase/sheenPhase ∈ [0,1]），
// 本类只按相位重绘、不持有 animator，生命周期由 Service 统一管理。
// ============================================================

package com.heartflow.app

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.drawable.Drawable

class FloatIdleDrawable(
    // 暖琥珀光晕色；取自前端 --accent 暖色，偏橙不刺眼
    private var glowArgb: Int = Color.argb(255, 212, 165, 102),
) : Drawable() {
    /** 形态热更新时同步光晕色（用户换色调 → 光晕跟随）。 */
    fun setGlowColor(argb: Int) { glowArgb = argb; invalidateSelf() }

    /** 光晕呼吸相位 0..1：0=最暗最小，0.5=最亮最大，1=回暗。 */
    var auraPhase: Float = 0f
        set(value) { field = value; invalidateSelf() }

    /** 扫光相位 0..1：亮带从 -32% 平移到 +32%。 */
    var sheenPhase: Float = 0f
        set(value) { field = value; invalidateSelf() }

    private val auraPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sheenPaint = Paint(Paint.ANTI_ALIAS_FLAG)

    override fun draw(canvas: Canvas) {
        val w = bounds.width().toFloat()
        val h = bounds.height().toFloat()
        if (w <= 0f || h <= 0f) return

        // ---- 暖光晕：中心偏下（对齐前端 at 52% 63%），半径随呼吸 1.00→1.04 ----
        // wave: 0→1→0，用 cos 保证首尾平滑（避免 linear 在 0/1 接缝处跳变）
        val wave = ((1.0 - Math.cos(auraPhase.toDouble() * 2.0 * Math.PI)) / 2.0).toFloat()
        val breath = 1f + 0.04f * wave
        val cx = w * 0.52f
        val cy = h * 0.63f
        val radius = (w * 0.46f * breath).coerceAtLeast(1f)
        // alpha 0.62→1，对齐 ms-glow-pulse；光晕色本身取 26% 环境强度，只加光不糊立绘
        val strength = 0.62f + 0.38f * wave
        val baseAlpha = (Color.alpha(glowArgb) * 0.26f * strength).toInt().coerceIn(0, 255)
        val r = Color.red(glowArgb)
        val g = Color.green(glowArgb)
        val b = Color.blue(glowArgb)
        auraPaint.shader = RadialGradient(
            cx, cy, radius,
            Color.argb(baseAlpha, r, g, b),
            Color.argb(0, r, g, b),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w, h, auraPaint)

        // ---- 游走扫光：45° 线性亮带，横向 -32%→+32%，克制（对齐 --hf-overlay-white-9）----
        val offset = (-0.32f + 0.64f * sheenPhase) * w
        val sheenAlpha = 24 // ≈9% 白，仅玻璃水头，不盖住立绘
        sheenPaint.shader = LinearGradient(
            offset - w * 0.22f, 0f,
            offset + w * 0.22f, h,
            intArrayOf(Color.TRANSPARENT, Color.argb(sheenAlpha, 255, 255, 255), Color.TRANSPARENT),
            floatArrayOf(0f, 0.5f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w, h, sheenPaint)
    }

    override fun setAlpha(alpha: Int) { /* 相位控制透明度，忽略外部 alpha */ }
    override fun setColorFilter(colorFilter: ColorFilter?) { /* 固定暖色，忽略 */ }
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}
