// ============================================================
// 今日总览卡（2×2）：一张卡聚合全天四项真实数据
//   - 专注：timer（进行中显示倒计时，否则状态文案）
//   - 心锚：anchors 进行中数量
//   - 心情：emotion.todayCount（今日心情条数）
//   - 待办：quadrant.total（四象限未完成合计）
// 数据全部来自既有快照，不新增下发字段、不联网。
// 点击整卡拉起 App（对齐其余 9 张卡的交互口径）。
// ============================================================

package com.heartflow.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

class HeartflowOverviewWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            updateWidget(context, appWidgetManager, id)
        }
    }

    companion object {
        fun updateWidget(context: Context, mgr: AppWidgetManager, widgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_overview)
            val snap = WidgetSnapshot.read(context)

            // 专注：进行中显示倒计时，否则沿用 timer.status
            val timer = snap.optJSONObject("timer")
            val running = timer?.optBoolean("running", false) ?: false
            val clock = timer?.optString("clock")?.ifEmpty { null }
            val status = timer?.optString("status")?.ifEmpty { null }
                ?: snap.optString("timerStatus").ifEmpty { null }
            val focus = if (running && !clock.isNullOrEmpty()) "⏳ $clock"
                else (status ?: "🔒 等待开始")
            views.setTextViewText(R.id.overview_focus, focus)

            // 心锚进行中数量（anchors 明细数组）
            val anchors = snap.optJSONArray("anchors")
            val anchorCount = anchors?.length() ?: 0
            views.setTextViewText(R.id.overview_anchor, "$anchorCount 项进行中")

            // 今日心情条数
            val emotion = snap.optJSONObject("emotion")
            val moodCount = emotion?.optInt("todayCount", 0) ?: 0
            views.setTextViewText(R.id.overview_mood, "今日 $moodCount 条")

            // 四象限待推进合计
            val quadrant = snap.optJSONObject("quadrant")
            val todoCount = quadrant?.optInt("total", 0) ?: 0
            views.setTextViewText(R.id.overview_todo, "$todoCount 件待推进")

            // 点击整卡拉起 App（requestCode 90，避开其余卡的 1..50）
            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pi = PendingIntent.getActivity(
                context, 90, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            views.setOnClickPendingIntent(R.id.widget_root, pi)

            WidgetTheme.apply(
                views, WidgetTheme.from(context),
                intArrayOf(
                    R.id.overview_focus, R.id.overview_anchor,
                    R.id.overview_mood, R.id.overview_todo,
                ),
                intArrayOf(R.id.overview_title),
            )
            mgr.updateAppWidget(widgetId, views)
        }
    }
}
