// ============================================================
// 幕僚悬浮球 · idle 装饰层（脚下光晕呼吸 + 游走扫光）
//
// 设计口径对齐《幕僚球桌面宠物 · 设计交接规格》HANDOFF.md：
//   - 脚下光晕  scale = 1 + breath*0.03, opacity = 0.75 ± 0.18（独立层）
//   - 暖光晕明灭：0.57 → 0.93 → 0.57（文档 0.75±0.18 的中心化写法）
//   - 游走扫光：45° 亮带缓扫（保留，作为玻璃质感补充）
//
// 【幅度重定标】文档参数是为 1024×1536 立绘给的，缩到 68dp 悬浮窗后
// 不到 1px 肉眼不可见 ⇒ 本层把光晕 alpha/半径按屏幕尺度放大到可辨。
// 立绘本体的悬浮/呼吸/摇摆由 AdvisorFloatService 的 ValueAnimator 驱动。
//
// 前景 Drawable 叠加在立绘之上、不碰 background，形态热更新零冲突。
// 动画相位外部驱动（auraPhase/sheenPhase ∈ [0,1]），本类只按相位重绘。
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
    private val footPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sheenPaint = Paint(Paint.ANTI_ALIAS_FLAG)

    override fun draw(canvas: Canvas) {
        val w = bounds.width().toFloat()
        val h = bounds.height().toFloat()
        if (w <= 0f || h <= 0f) return

        // wave: 0→1→0，cos 首尾平滑（避免 linear 在 0/1 接缝处跳变）
        val wave = ((1.0 - Math.cos(auraPhase.toDouble() * 2.0 * Math.PI)) / 2.0).toFloat()
        val r = Color.red(glowArgb)
        val g = Color.green(glowArgb)
        val b = Color.blue(glowArgb)
        // 文档 opacity = 0.75 ± 0.18 → 0.57~0.93。乘 0.5 抑制糊住立绘。
        val strength = 0.57f + 0.36f * wave

        // ---- ① 主暖光晕：中心偏下，半径随呼吸 1→1.06（放大到可辨）----
        val cy = h * 0.63f
        val radius = (w * 0.52f * (1f + 0.06f * wave)).coerceAtLeast(1f)
        val baseAlpha = (Color.alpha(glowArgb) * strength * 0.5f).toInt().coerceIn(0, 255)
        auraPaint.shader = RadialGradient(
            w * 0.52f, cy, radius,
            Color.argb(baseAlpha, r, g, b),
            Color.argb(0, r, g, b),
            Shader.TileMode.CLAMP,
        )
        canvas.drawRect(0f, 0f, w, h, auraPaint)

        // ---- ② 脚下光晕（文档独立层）：底部椭圆，opacity 随呼吸 ----
        // scale = 1 + breath*0.03；opacity = 0.75 ± 0.18
        val footCy = h * 0.95f
        val footRx = (w * 0.40f * (1f + 0.03f * wave)).coerceAtLeast(1f)
        val footRy = (h * 0.16f * (1f + 0.03f * wave)).coerceAtLeast(1f)
        val footAlpha = (Color.alpha(glowArgb) * strength * 0.72f).toInt().coerceIn(0, 255)
        footPaint.shader = RadialGradient(
            w * 0.5f, footCy, footRx,
            Color.argb(footAlpha, r, g, b),
            Color.argb(0, r, g, b),
            Shader.TileMode.CLAMP,
        )
        // 椭圆：先平移到脚下中心、纵向压缩，再画圆，恢复
        canvas.save()
        canvas.translate(w * 0.5f, footCy)
        canvas.scale(1f, footRy / footRx)
        canvas.drawCircle(0f, 0f, footRx, footPaint)
        canvas.restore()

        // ---- ③ 游走扫光：45° 线性亮带，横向 -32%→+32%（玻璃质感）----
        val offset = (-0.32f + 0.64f * sheenPhase) * w
        val sheenAlpha = 28 // ≈11% 白，可见但不盖住立绘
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
