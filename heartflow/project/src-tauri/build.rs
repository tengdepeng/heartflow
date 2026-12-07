fn main() {
    // 心流自研 Android 插件 heartflowWidgets 是 inline plugin（Kotlin @Command，
    // 无独立 crate ⇒ 默认没有 ACL 权限清单）。Tauri 2 对 plugin:* 命令 fail-closed：
    // 不在这里声明，前端 invoke 会被 "not allowed by ACL" 拒绝（悬浮球/用机记录
    // 等按钮可点但原生永不执行）。commands 写 Kotlin 侧原始 camelCase 函数名，
    // tauri-build 自动生成 allow-<slug> 权限；capabilities/default.json 引用 default 集。
    let attrs = tauri_build::Attributes::new().plugin(
        "heartflowWidgets",
        tauri_build::InlinedPlugin::new()
            .commands(&[
                "refreshWidgets",
                "setStatusBarHidden",
                "getAdvisorFloatState",
                "openAdvisorFloatPermission",
                "setAdvisorFloat",
                "enumSystemApps",
                "createLauncherShortcut",
                "removeLauncherShortcut",
                "listLauncherShortcuts",
                "takePendingRoom",
                "takeWidgetActions",
                "getUsageStatsState",
                "openUsageStatsPermission",
                "readUsageStats",
                "setUsageStats",
            ])
            .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands),
    );
    tauri_build::try_build(attrs).expect("tauri-build failed");
}
