// ============================================================
// 幕僚悬浮球 · 划掉任务后的系统级重启接收器
//
// 背景：MIUI 等 ROM 在「最近任务」划掉 App 时会立即冻结/回收进程，
// Service.onTaskRemoved 里的 Handler.postDelayed 甚至同步 startForegroundService
// 都可能随进程死亡丢失或被后台启动限制拦截（真机实测球起不来）。
// 用 AlarmManager 设系统级一次性闹钟：闹钟由 system_server 持有，进程死了照常
// 触发本 Receiver，再由它在合法时机拉起前台服务重建悬浮窗。
// 零强制：开关关 / 悬浮窗权限撤销时静默不做任何事。
// ============================================================

package com.heartflow.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class AdvisorFloatRestartReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != ACTION) return
        // 开关仍开 + 仍授权才重启，避免用户已关闭又被拉起
        if (!AdvisorFloatBridge.read(context) || !AdvisorFloatBridge.canDrawOverlay(context)) return
        AdvisorFloatBridge.start(context)
    }

    companion object {
        const val ACTION = "com.heartflow.app.ACTION_RESTART_FLOAT"
    }
}
