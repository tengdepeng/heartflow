// ============================================================
// 幕僚悬浮球 · 形象解析器
//
// 读 widget_data.json.companion，把 App 内镜我球（OrbShell.vue）的同一份
// carrier 配置投射为 Android Drawable：4 官方几何用 Path 绘制，用户导入图
// 用 Base64 dataURL 解码。缺省 / 解析失败 → null（Service 回落旧「流」字球）。
// 纯解析、无 View 依赖，便于单测；颜色/缩放/透明度由调用方消费。
// ============================================================

package com.heartflow.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.drawable.Drawable
import android.graphics.drawable.ShapeDrawable
import android.graphics.drawable.shapes.PathShape
import android.util.Base64
import androidx.core.graphics.PathParser
import org.json.JSONObject

object AdvisorFloatShape {
    /** 解析后的形象：drawable 可直接设给 View 背景；tint/glow/size/glass 供 Service 消费。 */
    data class Shape(
        val drawable: Drawable?,
        val tint: Int?,
        val glow: Float,
        val size: Float,
        val glass: Float,
        val form: String,
        /** 气质（六档），缺省 gentle；Service 据此套动效参数与色彩滤镜。 */
        val mood: String = CompanionMoodSpec.GENTLE,
    )

    /**
     * 从快照读 companion。
     * 关键：快照缺 companion（App 从未打开 / JS 尚未写入 widget_data.json）时，
     * 不再回落旧「流」字球——前端默认形态就是 portrait，原生必须对齐，
     * 否则用户装包后不开 App 直接开悬浮窗只会看到一个球（实测反馈）。
     * 只有立绘资产本身读不到时才退回 null → Service 画旧球兜底。
     */
    fun read(ctx: android.content.Context): Shape? {
        val fallback = defaultPortrait(ctx)
        return try {
            val obj = WidgetSnapshot.read(ctx).optJSONObject("companion")
                ?: return fallback
            parse(obj, ctx) ?: fallback
        } catch (_: Exception) {
            fallback
        }
    }

    /** 默认林晓满立绘形态（与前端 useAppearance.androidFloatPortrait=true 对齐） */
    fun defaultPortrait(ctx: android.content.Context): Shape? {
        val drawable = portraitDrawable(ctx) ?: return null
        return Shape(drawable, null, 0.6f, 1f, 1f, "portrait", CompanionMoodSpec.GENTLE)
    }

    /** 纯解析（单测可直接喂 JSONObject，无需 Android 上下文；portrait 需传 ctx 才能取资产） */
    fun parse(obj: JSONObject, ctx: android.content.Context? = null): Shape? {
        val form = obj.optString("form", "")
        if (form.isEmpty()) return null

        val tint = parseColor(obj.optString("tint", ""))
        val glow = (obj.optDouble("glow", 0.6).toFloat()).coerceIn(0f, 1f)
        val size = (obj.optDouble("size", 1.0).toFloat()).coerceIn(0.7f, 1.6f)
        val glass = (obj.optDouble("glass", 1.0).toFloat()).coerceIn(0.15f, 1f)

        val drawable = when (form) {
            // 净透琉璃：用 Canvas 多层渐变还原 OrbShell.vue 的玻璃质感，而非纯色圆
            "orb" -> GlassOrbDrawable(tint, glow, glass)
            "crystal" -> pathDrawable(CRYSTAL_PATH, tint)
            "flame" -> pathDrawable(FLAME_PATH, tint)
            "seed" -> pathDrawable(SEED_PATH, tint)
            "image" -> imageDrawable(obj.optString("imageData", ""))
            // 默认形态：林晓满透明立绘（随前端 public 资源打进 Android assets）
            "portrait" -> portraitDrawable(ctx)
            else -> return null // 未知形态 → 旧球兜底
        }
        return Shape(drawable, tint, glow, size, glass, form, obj.optString("mood", "").ifEmpty { CompanionMoodSpec.GENTLE })
    }

    /** 形态签名（Service tick 检测用户在 App 内换形态 → 桌面球热更新） */
    fun signatureOf(ctx: android.content.Context): String {
        val obj = WidgetSnapshot.read(ctx).optJSONObject("companion") ?: return ""
        val form = obj.optString("form", "")
        return listOf(
            form,
            obj.optString("tint", ""),
            obj.optString("glow", ""),
            obj.optString("size", ""),
            obj.optString("glass", ""),
            obj.optString("mood", ""),
            if (form == "image") imageFingerprint(obj.optString("imageData", "")) else "",
        ).joinToString("|")
    }

    /** 与前端 companion.ts 同算法：长度 + 首尾/中段采样，避免全文比较又能识别同长度换图 */
    private fun imageFingerprint(data: String): String {
        if (data.isEmpty()) return "0"
        val n = data.length
        return "$n:${data[0].code}:${data[n / 2].code}:${data[n - 1].code}"
    }

    private fun parseColor(raw: String): Int? = try {
        if (raw.isEmpty()) null else Color.parseColor(raw)
    } catch (_: Exception) {
        null
    }

    /** 官方几何：SVG viewBox 100×100 的 path 等比映射到 100×100 画布 */
    private fun pathDrawable(pathData: String, tint: Int?): Drawable {
        val c = tint ?: Color.parseColor("#d4a15a")
        return ShapeDrawable(PathShape(PathParser.createPathFromPathData(pathData), 100f, 100f)).apply {
            paint.color = c
            paint.strokeWidth = 1.6f
            paint.style = android.graphics.Paint.Style.FILL
            paint.isAntiAlias = true
        }
    }

    /**
     * 默认立绘：从 Android assets 读前端 public/companion 打进来的 PNG。
     * Tauri 把 Vite 产物放进 assets/assets/，故真实路径是 assets/assets/companion/linxiaoman.png；
     * 保留单层路径兼容旧打包布局。两者都取不到才回落旧球。
     */
    private fun portraitDrawable(ctx: android.content.Context?): Drawable? {
        if (ctx == null) return null
        // APK 内 zip 路径 assets/companion/linxiaoman.png 的 asset name 是 companion/linxiaoman.png
        // （assets/ 是 zip 前缀，不属于 asset 路径）。三种写法都试，兼容历史打包布局。
        for (path in arrayOf("companion/linxiaoman.png", "assets/companion/linxiaoman.png", "assets/assets/companion/linxiaoman.png")) {
            val bmp = try {
                ctx.assets.open(path).use { BitmapFactory.decodeStream(it) }
            } catch (_: Exception) {
                null
            }
            if (bmp != null) return android.graphics.drawable.BitmapDrawable(bmp)
        }
        return null
    }

    /** 用户导入图：dataURL 去头后 Base64 解码；失败返回 null → Service 回落旧球 */
    private fun imageDrawable(dataUrl: String): Drawable? {
        if (dataUrl.isEmpty()) return null
        val b64 = if (dataUrl.startsWith("data:")) {
            val comma = dataUrl.indexOf(',')
            if (comma < 0) return null
            dataUrl.substring(comma + 1)
        } else dataUrl
        val bytes = try {
            Base64.decode(b64, Base64.DEFAULT)
        } catch (_: Exception) {
            return null
        }
        val bitmap: Bitmap = try {
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
        } catch (_: Exception) {
            return null
        }
        return android.graphics.drawable.BitmapDrawable(bitmap)
    }

    /** 与 OrbShell.vue 的 SVG path 一字不差（玉珠无 path，走 orbDrawable） */
    private const val CRYSTAL_PATH = "M50 16 L76 40 L64 78 L36 78 L24 40 Z"
    private const val FLAME_PATH = "M50 14 C68 40 84 56 50 88 C16 56 32 40 50 14 Z"
    private const val SEED_PATH = "M50 14 C74 36 74 66 50 88 C26 66 26 36 50 14 Z"
}
