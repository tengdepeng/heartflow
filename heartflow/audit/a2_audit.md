# A2 宪法接线审计（实测）

- 扫描文件数：3052
- 总目标（EFFECT_CONSUMER_MAP）：50
- declared（诚实声明式）：13
- 运行时真实门控（isTargetActive 命中）：18
- 消费但走 css-var/composable/override（无直接 isTargetActive）：19
- 遗漏门控（map 外 isTargetActive）：<target> (1), xxx (2)

| target | map.consumed | mechanism | isTargetActive命中 | 复核结论 |
| --- | --- | --- | --- | --- |
| ui:particle-density | true | composable | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| ui:animate-speed | true | css-var | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| ui:breathing-speed | true | css-var | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| ui:silence | true | css-var | 2 | ✓ module-gate 实测接线（2 处） |
| ui:empty-space | true | css-var | 2 | ✓ module-gate 实测接线（2 处） |
| scene:transition | true | css-var | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| scene:night-dim | true | css-var | 1 | ✓ module-gate 实测接线（1 处） |
| scene:sabbath | true | css-var | 1 | ✓ module-gate 实测接线（1 处） |
| scene:preset | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| advisor:enabled | true | compliance-override | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| advisor:forbidden-patterns | true | compliance-override | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| advisor:comparative | true | compliance-override | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| advisor:personification | true | compliance-override | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| advisor:long-dormancy | true | composable | 1 | ✓ module-gate 实测接线（1 处） |
| timer:auto-start | true | compliance-override | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| timer:pause-interval | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| haptic:feedback | true | compliance-override | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| ui:notification | true | compliance-override | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| gesture:enable | true | composable | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| gesture:haptic | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| focus:auto-start | true | module-gate | 1 | ✓ module-gate 实测接线（1 处） |
| focus:interrupt | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| focus:return | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| data:auto-archive | true | module-gate | 3 | ✓ module-gate 实测接线（3 处） |
| data:cleanup | true | module-gate | 2 | ✓ module-gate 实测接线（2 处） |
| data:unfinished | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| behavior:tracking | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| behavior:reminder | true | module-gate | 1 | ✓ module-gate 实测接线（1 处） |
| emotion:visualization | true | composable | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| emotion:neutral | true | composable | 1 | ✓ module-gate 实测接线（1 处） |
| almanac:neutral | true | composable | 6 | ✓ module-gate 实测接线（6 处） |
| relation:auto-analyze | true | composable | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| relation:unbounded | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| note:auto-categorize | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| note:fragment | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| stats:comparison | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| stats:show-panel | true | composable | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| time:solar-clock | true | composable | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| time:solar-timeline | true | module-gate | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| time:solar-rebucket | true | module-gate | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| time:solar-shichen | true | module-gate | 0 | consumed 但无 isTargetActive → 走 css-var/composable/override（引擎注入，非直接门控），需另行核验引擎写入 |
| sanctuary:enable | true | declared | 1 | ⚠️ 标 declared 却找到 isTargetActive 调用，应复核 |
| sanctuary:auto-exit | true | declared | 0 | declared：无 isTargetActive（与声明一致） |
| share:local-only | true | module-gate | 1 | ✓ module-gate 实测接线（1 处） |
| seed:inherit | true | module-gate | 1 | ✓ module-gate 实测接线（1 处） |
| seed:scope | true | module-gate | 1 | ✓ module-gate 实测接线（1 处） |
| seed:revoke | true | module-gate | 1 | ✓ module-gate 实测接线（1 处） |
| perception:enabled | true | module-gate | 1 | ✓ module-gate 实测接线（1 处） |
| advisor:restraint | true | module-gate | 1 | ✓ module-gate 实测接线（1 处） |
| data:forget | true | module-gate | 1 | ✓ module-gate 实测接线（1 处） |

## map 外 isTargetActive 调用（若有，说明接线未登记）
- <target> (1)
- xxx (2)
