// ============================================================
// 书架卡（2×2）：静读天下借鉴清单 P3 · 默认关
// 显示最近 3 本在读的书名 + 进度百分比。
// 数据：快照 shelf 数组 [{ title, progress }]；字段缺失时显示空态。
// 前端由 ui:widget-shelf-on 门控下发，关闭时不写 shelf 字段。
// ============================================================

package com.heartflow.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

class HeartflowShelfWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            updateWidget(context, appWidgetManager, id)
        }
    }

    companion object {
        private val ROW_IDS = intArrayOf(R.id.shelf_row1, R.id.shelf_row2, R.id.shelf_row3)

        fun updateWidget(context: Context, mgr: AppWidgetManager, widgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_shelf)
            val snap = WidgetSnapshot.read(context)
            val arr = snap.optJSONArray("shelf")

            for (i in ROW_IDS.indices) {
                val text = if (arr != null && i < arr.length()) {
                    runCatching {
                        val obj = arr.getJSONObject(i)
                        val title = obj.optString("title").trim()
                        val progress = obj.optInt("progress", 0).coerceIn(0, 100)
                        if (title.isEmpty()) "" else "${i + 1}. $title · $progress%"
                    }.getOrDefault("")
                } else ""
                views.setTextViewText(ROW_IDS[i], text.ifEmpty { "—" })
            }

            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pi = PendingIntent.getActivity(
                context, 11, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            views.setOnClickPendingIntent(R.id.widget_root, pi)

            WidgetTheme.apply(views, WidgetTheme.from(context), ROW_IDS, intArrayOf())
            mgr.updateAppWidget(widgetId, views)
        }
    }
}
