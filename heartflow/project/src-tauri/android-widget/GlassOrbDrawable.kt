// ============================================================
// 幕僚悬浮球 · 净透琉璃 Drawable
//
// 用 Canvas 多层渐变近似 App 内 OrbShell.vue 的玻璃质感：
//   净透内芯 / 下缘焦散 / 上缘锐高光 / 厚边环 / 外柔光晕。
// 仅用于 form=orb；crystal/flame/seed/image 仍走各自绘制。
// 无 Android View 依赖，可单测 setBounds+draw 不抛异常。
// ============================================================

package com.heartflow.app

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.drawable.Drawable
import kotlin.math.min

class GlassOrbDrawable(
    private val tint: Int?,
    private val glow: Float,
    private val glass: Float,
) : Drawable() {

    private val corePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1.6f
        color = Color.argb(90, 255, 255, 255)
    }
    private val specPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val causticPaint = Paint(Paint.ANTI_ALIAS_FLAG)

    /**
     * 单圆心径向渐变。用 6 参数 int[] 构造（RadialGradient 的 9 参数版在
     * compileSdk 36 有 long[] 重载，Kotlin 会误匹配导致 IntArray/LongArray 类型错）。
     */
    private fun radial(cx: Float, cy: Float, radius: Float, colors: IntArray, stops: FloatArray): RadialGradient =
        RadialGradient(cx, cy, radius, colors, stops, Shader.TileMode.CLAMP)

    override fun draw(canvas: Canvas) {
        val b = bounds
        val w = b.width().toFloat()
        val h = b.height().toFloat()
        if (w <= 0f || h <= 0f) return
        val cx = b.left + w / 2f
        val cy = b.top + h / 2f
        val r = min(w, h) / 2f

        // 外柔光晕：溢出球外的径向衰减（rgba(accent or tint, 0.1+0.3*glow)）
        val haloColor = tint ?: Color.parseColor("#d4a55a")
        val haloA = (0.1f + 0.32f * glow).coerceIn(0f, 1f)
        val hr = Color.red(haloColor)
        val hg = Color.green(haloColor)
        val hb = Color.blue(haloColor)
        val haloColors: IntArray = intArrayOf(
            Color.argb((haloA * 255).toInt(), hr, hg, hb),
            Color.argb(0, hr, hg, hb),
        )
        haloPaint.shader = radial(cx, cy, r * 1.45f, haloColors, floatArrayOf(0f, 1f))
        canvas.drawCircle(cx, cy, r * 1.45f, haloPaint)

        // 净透内芯：中心亮、边缘透，整体 alpha 随 glass（默认 1）
        val coreA = (glass * 255).toInt().coerceIn(40, 255)
        val baseTint = tint ?: Color.parseColor("#d8dce8")
        val coreColors: IntArray = intArrayOf(
            Color.argb((coreA * 0.42f).toInt(), 255, 255, 255),
            Color.argb((coreA * 0.24f).toInt(), Color.red(baseTint), Color.green(baseTint), Color.blue(baseTint)),
            Color.argb((coreA * 0.14f).toInt(), 120, 135, 170),
        )
        corePaint.shader = radial(cx - r * 0.15f, cy - r * 0.2f, r, coreColors, floatArrayOf(0f, 0.55f, 1f))
        canvas.drawCircle(cx, cy, r, corePaint)

        // 下缘焦散：底部汇聚白光（screen 加光）
        val causticColors: IntArray = intArrayOf(Color.argb(150, 255, 255, 255), Color.argb(0, 255, 255, 255))
        causticPaint.shader = radial(cx, cy + r * 0.82f, r * 0.9f, causticColors, floatArrayOf(0f, 1f))
        val path = android.graphics.Path().apply { addCircle(cx, cy, r, android.graphics.Path.Direction.CW) }
        canvas.save()
        canvas.clipPath(path)
        canvas.drawRect(b.left.toFloat(), cy, b.right.toFloat(), b.bottom.toFloat(), causticPaint)
        canvas.restore()

        // 上缘锐高光：左上小椭圆
        val specColors: IntArray = intArrayOf(Color.argb(210, 255, 255, 255), Color.argb(0, 255, 255, 255))
        specPaint.shader = radial(cx - r * 0.36f, cy - r * 0.48f, r * 0.55f, specColors, floatArrayOf(0f, 1f))
        canvas.save()
        canvas.clipPath(path)
        canvas.drawRect(b.left.toFloat(), b.top.toFloat(), b.right.toFloat(), cy, specPaint)
        canvas.restore()

        // 厚边环：利落珠缘
        canvas.drawCircle(cx, cy, r - rimPaint.strokeWidth / 2f, rimPaint)
    }

    override fun setAlpha(alpha: Int) {
        corePaint.alpha = alpha
        haloPaint.alpha = alpha
        rimPaint.alpha = alpha
        specPaint.alpha = alpha
        causticPaint.alpha = alpha
        invalidateSelf()
    }

    override fun setColorFilter(colorFilter: ColorFilter?) {
        corePaint.colorFilter = colorFilter
        haloPaint.colorFilter = colorFilter
        rimPaint.colorFilter = colorFilter
        specPaint.colorFilter = colorFilter
        causticPaint.colorFilter = colorFilter
        invalidateSelf()
    }

    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}
