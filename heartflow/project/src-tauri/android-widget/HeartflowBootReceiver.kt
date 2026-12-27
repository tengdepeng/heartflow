// ============================================================
// 开机自启接收器（零强制）
//
// 借鉴源：夜间模式 / OpenWrite「开机自启守护」（台账 R1）。
// 仅做两件事，且都以用户已有选择为前提：
//   1) 用户主动开启过悬浮球（AdvisorFloatBridge.read=true）且仍持有悬浮窗授权
//      → 重启后恢复前台服务，重新出现悬浮球；未开启时不做任何事。
//   2) 刷新 11 张原生小组件快照，避免重启后首屏空白等系统 30 分钟周期。
// 不申请任何额外权限（仅 RECEIVE_BOOT_COMPLETED），不拉起 Activity，不联网。
// ============================================================

package com.heartflow.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class HeartflowBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action !in HANDLED_ACTIONS) return
        // 1) 小组件快照刷新（失败静默，不阻断开机流程）
        runCatching { WidgetBridge.refreshAll(context) }
        // 2) 仅恢复用户已开启的悬浮球；开关关或授权被撤销时静默跳过
        if (AdvisorFloatBridge.read(context) && AdvisorFloatBridge.canDrawOverlay(context)) {
            AdvisorFloatBridge.start(context)
        }
    }

    companion object {
        private val HANDLED_ACTIONS = setOf(
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            "android.intent.action.QUICKBOOT_POWERON",
        )
    }
}
