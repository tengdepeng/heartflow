# W2 第十批-C 修复工作单 · G1

> 通用规则（务必逐条遵守）：

> 1. **只改本工作单列出的文件**，不要碰任何其他文件（其余为并发脏文件，严禁触碰）。

> 2. **只改浅底**：深底必须逐字节不变。

> 3. 修法二选一：

>    (a) 元素自带 `opacity: X`（X < 0.75）且文字色是继承/深墨 ⇒ **不动 color，只加浅底覆写**：

>        ```css
[data-bg="light"] .cls { opacity: 0.75; }
```

>        （基线 `opacity` 保持原值不动，深底不变；浅底提到 0.75）

>    (b) 规则里写死了偏浅的 `color` ⇒ 改用组件级令牌 + 浅底后代选择器翻深：

>        ```css
.cls { color: var(--<前缀>-<类名>-fg, <原色>); }
[data-bg="light"] .cls { --<前缀>-<类名>-fg: <深色>; }
```

>        （fallback 就是原色 ⇒ 深底逐字节不变）

> 4. **浅底覆写必须用后代选择器** `[data-bg="light"] .cls`（裸选择器会被编译成 `[data-v-xxx]` 永不匹配）。

> 5. 令牌前缀用类名本身避免冲突，例如 `.tlp-chip-x` ⇒ `--tlp-chip-x-fg`。

> 6. **不要改全局令牌**（design-tokens.css / stores/style.ts 已在第十批-B 收编，勿动）。

> 7. 不要改 `:root`（深底）值，不要改深底专属规则，不要删改现有注释语义。

> 8. 若某类的实际规则与本单描述**不一致**（例如颜色已不是所列值），**不要猜**：跳过该类并在最终报告里列出。

> 9. **不要 git add / 不要 commit**，只改文件；提交由主理人统一执行。

> 10. 改完自查：`grep -n "data-bg=\"light\"" <file>` 应能看到你新增的覆写块。


## views/PluginMarket.vue   （失败元素 117）


### .pm-overview-label  ×4  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.68)  opacity=1  祖先opacity乘积=1  底色=rgb(232, 230, 231)  ratio=4.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-overview-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.68);
  font-weight: var(--hf-fw-regular);
  position: relative;
}
   …
   .pm-overview-label {
    font-size: var(--hf-f-micro);
  }
   ```

### .pm-section-count  ×4  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.68)  opacity=1  祖先opacity乘积=1  底色=rgb(228, 225, 229)  ratio=4.06  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-section-count {
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.68);
  background: rgba(var(--accent-rgb), 0.08);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
}
   ```

### .pm-plugin-version  ×16  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(250, 249, 247)  ratio=3.6  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-plugin-version {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.6);
  font-weight: var(--hf-fw-regular);
}
   …
   .pm-plugin-version {
    font-size: var(--hf-f-micro);
  }
   ```

### .pm-plugin-author  ×10  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(250, 249, 247)  ratio=3.6  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-plugin-author {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.6);
  margin-bottom: var(--hf-s-xs);
}
   …
   .pm-plugin-author {
    font-size: var(--hf-f-micro);
  }
   ```

### .pm-sandbox-stat-label  ×4  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(250, 249, 247)  ratio=3.6  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-sandbox-stat-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.6);
}
   ```

### .pm-sandbox-desc  ×7  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.62)  opacity=1  祖先opacity乘积=1  底色=rgb(250, 249, 247)  ratio=3.8  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-sandbox-desc {
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.62);
}
   ```

### .pm-chip-count  ×8  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(244, 241, 236)  ratio=3.1  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-chip-count {
  font-size: var(--hf-f-micro);
  padding: 0 var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(237,224,212,0.08);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.55);
}
   …
   .pm-chip.active .pm-chip-count {
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-text);
}
   ```

### .pm-market-stat  ×18  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(250, 249, 247)  ratio=3.6  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-market-stat {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.6);
  font-family: var(--font-mono, 'SF Mono', 'Fira Code', monospace);
}
   …
   .pm-market-stat {
    font-size: var(--hf-f-micro);
  }
   ```

### .pm-perm-badge  ×18  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.68)  opacity=1  祖先opacity乘积=1  底色=rgb(237, 235, 239)  ratio=4.25  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-perm-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.68);
  font-family: var(--font-mono, 'SF Mono', 'Fira Code', monospace);
}
   …
   .pm-perm-badge {
    font-size: var(--hf-f-micro);
    padding: var(--hf-s-xxs) var(--hf-s-xs);
  }
   ```

### .pm-dep-badge  ×1  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.62)  opacity=1  祖先opacity乘积=1  底色=rgb(239, 238, 240)  ratio=3.66  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-dep-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb),0.62);
}
   …
   .pm-dep-badge.pm-dep-missing {
  background: rgba(232,115,115,0.08);
  border-color: rgba(232,115,115,0.28);
  color: var(--pm-danger);
}
   ```

### .pm-docs-toggle  ×1  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.48)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.62  门槛=3  纯符号=true
- 源文件现有规则：
```css
   .pm-docs-toggle {
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.48);
  font-size: var(--hf-f-lg);
  transition: transform var(--hf-motion-lg) var(--hf-ease-base);
  display: inline-block;
}
   …
   .pm-docs-toggle.open {
  transform: rotate(180deg);
}
   ```

### .pm-doc-lead  ×2  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 242, 237)  ratio=3.53  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-doc-lead {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.6);
}
   ```

### .pm-doc-tier-desc  ×3  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.62)  opacity=1  祖先opacity乘积=1  底色=rgb(238, 237, 234)  ratio=3.64  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-doc-tier-desc {
  margin: var(--hf-s-xs) 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.62);
}
   ```

### .pm-doc-tier-meta  ×3  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.48)  opacity=1  祖先opacity乘积=1  底色=rgb(238, 237, 234)  ratio=2.58  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-doc-tier-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.48);
}
   ```

### .pm-doc-api-desc  ×8  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 242, 236)  ratio=3.52  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-doc-api-desc {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.6);
}
   ```

### .pm-doc-live-no  ×5  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(244, 240, 235)  ratio=3.09  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-doc-live-no {
  flex: 0 0 22px;
  height: 22px;
  border-radius: var(--hf-r-xs);
  background: rgba(237, 224, 212, 0.08);
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.55);
  font-size: var(--hf-f-xs);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
   ```

### .pm-doc-live-desc  ×5  路由:plugin-market
- 实测：color=rgba(64, 50, 38, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 242, 236)  ratio=3.52  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pm-doc-live-desc {
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: rgba(var(--hf-ink-warm-237-224-212-rgb), 0.6);
}
   ```

## views/TimeCorridorView.vue   （失败元素 13）


### .tcv-stat-label  ×4  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tcv-stat-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.35);
  letter-spacing: 1px;
}
   ```

### .tcv-focus-head  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=4.28  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tcv-focus-head {
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.6);
  letter-spacing: 2px;
  margin-bottom: var(--hf-s-sm);
}
   ```

### .tcv-focus-label  ×5  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(254, 254, 253)  ratio=2.15  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tcv-focus-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.35);
  letter-spacing: 1px;
}
   ```

### .tcv-capsule-count  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.44  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tcv-capsule-count {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.4);
}
   ```

### .tcv-capsule-go  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tcv-capsule-go {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.55);
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
   …
   .tcv-capsule-go:hover {
  color: rgba(var(--accent-text-rgb), 0.85);
  border-color: rgba(var(--accent-rgb), 0.3);
}
   ```

### .tcv-capsule-empty  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tcv-capsule-empty {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
  margin: 0 0 var(--hf-s-sm);
}
   ```

## components/TimeLogPanel.vue   （失败元素 10）


### .tlp-sub  ×1  路由:worklog
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tlp-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
  letter-spacing: 1px;
}
   ```

### .tlp-ghost  ×2  路由:worklog
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tlp-ghost,
.tlp-primary,
.tlp-x,
.tlp-chip-x {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.55);
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}
   …
   .tlp-ghost:hover,
.tlp-x:hover,
.tlp-chip-x:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}
   ```

### .tlp-empty  ×1  路由:worklog
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.44  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tlp-empty {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.4);
}
   ```

### .tlp-chip-x  ×6  路由:worklog
- 实测：color=rgba(157, 145, 244, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=1.64  门槛=3  纯符号=true
- 源文件现有规则：
```css
   .tlp-ghost,
.tlp-primary,
.tlp-x,
.tlp-chip-x {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.55);
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}
   …
   .tlp-ghost:hover,
.tlp-x:hover,
.tlp-chip-x:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}
   ```

## components/ObservationPlanPanel.vue   （失败元素 9）


### .opp-summary  ×1  路由:time-corridor
- 实测：color=rgba(64, 55, 38, 0.65)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=4.02  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .opp-summary { margin: 0 0 var(--hf-s-md); font-size: var(--hf-f-xs); line-height: 1.7; color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.65); }
   ```

### .opp-block-title  ×2  路由:time-corridor
- 实测：color=rgba(64, 55, 38, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.74  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .opp-block-title { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.5); }
   ```

### .opp-phase-tip  ×3  路由:time-corridor
- 实测：color=rgba(64, 55, 38, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(254, 254, 253)  ratio=2.45  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .opp-phase-tip { margin: 0; font-size: var(--hf-f-xs); line-height: 1.6; color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.45); }
   ```

### .opp-best-meta  ×3  路由:time-corridor
- 实测：color=rgba(64, 55, 38, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(254, 254, 253)  ratio=2.45  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .opp-best-meta { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-200-rgb), 0.45); }
   ```

## components/AlmanacGlossaryPanel.vue   （失败元素 8）


### .agp-chip-num  ×8  路由:seasonal
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=0.6  祖先opacity乘积=0.6  底色=rgb(249, 248, 245)  ratio=3.36  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .agp-chip-num {
  opacity: 0.6;
  font-size: 0.6875rem;
}
   ```

## components/SyncCenterPanel.vue   （失败元素 8）


### .syc-sub  ×1  路由:settings
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(249, 248, 246)  ratio=4.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .syc-sub { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); color: var(--hf-text-muted); }
   ```

### .syc-tab  ×3  路由:settings
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(249, 248, 246)  ratio=4.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .syc-tab {
  background: transparent; border: 1px solid var(--hf-border);
  color: var(--hf-text-muted); border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); cursor: pointer;
}
   ```

### .syc-stat-l  ×3  路由:settings
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(254, 254, 254)  ratio=4.5  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .syc-stat-l { font-size: var(--hf-f-xs); color: var(--hf-text-muted); }
   ```

### .syc-empty  ×1  路由:settings
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(249, 248, 246)  ratio=4.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .syc-empty { font-size: var(--hf-f-xs); color: var(--hf-text-muted); text-align: center; padding: var(--hf-s-md); }
   ```

## components/AdvisorRestraintPanel.vue   （失败元素 7）


### .arp-status-text  ×1  路由:advisors
- 实测：color=rgb(52, 211, 153)  opacity=1  祖先opacity乘积=1  底色=rgb(230, 240, 231)  ratio=1.65  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .arp-status-text {
  font-weight: var(--hf-fw-medium);
}
   ```

### .arp-action-desc  ×3  路由:advisors
- 实测：color=rgba(32, 20, 123, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(239, 236, 235)  ratio=2.71  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .arp-action-desc {
  flex: 1 1 auto;
  font-size: var(--hf-f-xs);
  line-height: 1.4;
  color: rgba(var(--accent-text-rgb), 0.45);
}
   ```

### .arp-action-state  ×3  路由:advisors
- 实测：color=rgb(52, 211, 153)  opacity=1  祖先opacity乘积=1  底色=rgb(216, 233, 225)  ratio=1.53  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .arp-action-state {
  flex: 0 0 auto;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
}
   …
   .arp-action-state {
  color: var(--success, #5ab8a0);
  background: rgba(var(--success-rgb, 90, 184, 160), 0.12);
}
   ```

## components/OutputSnapshotsPanel.vue   （失败元素 7）


### .os-panel-sub  ×1  路由:output
- 实测：color=rgba(59, 55, 43, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(166, 166, 162)  ratio=2.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .os-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
   ```

### .os-block-label  ×2  路由:output
- 实测：color=rgba(59, 55, 43, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=3.05  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .os-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
   ```

### .os-stat-label  ×3  路由:output
- 实测：color=rgba(59, 55, 43, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=2.46  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .os-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
   ```

### .os-hint  ×1  路由:output
- 实测：color=rgba(59, 55, 43, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=2.46  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .os-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
  margin-top: var(--hf-s-sm);
}
   ```

## components/LettersPanel.vue   （失败元素 6）


### .lt-stat-num  ×3  路由:study
- 实测：color=rgb(255, 255, 255)  opacity=1  祖先opacity乘积=1  底色=rgb(144, 145, 148)  ratio=3.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lt-stat-num {
  display: block;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
   …
   /* 面板副标题（浅底 180）：白 2.05 → 深墨 8.16:1 ✅ */
[data-bg="light"] .lt-stat-num { color: rgb(var(--hf-white-rgb)); }
   ```

### .lt-stat-label  ×3  路由:study
- 实测：color=rgb(255, 255, 255)  opacity=1  祖先opacity乘积=1  底色=rgb(144, 145, 148)  ratio=3.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lt-stat-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-top: var(--hf-s-xxs);
}
   …
   /* 统计数字（深卡 108）：恒白 4.92:1 ✅ 保留 */
[data-bg="light"] .lt-stat-label { color: rgb(var(--hf-white-rgb)); }
   ```

## components/EmptyState.vue   （失败元素 4）


### .hf-empty__icon  ×3  路由:rest,discipline-workshop
- 实测：color=rgb(31, 27, 22)  opacity=0.55  祖先opacity乘积=0.55  底色=rgb(156, 153, 150)  ratio=2.67  门槛=3  纯符号=true
- 源文件现有规则：
```css
   .hf-empty__icon {
  font-size: var(--hf-f-6xl);
  line-height: 1;
  opacity: 0.55;
}
   ```

### .hf-empty__title  ×1  路由:rest
- 实测：color=rgba(31, 27, 22, 0.9)  opacity=1  祖先opacity乘积=1  底色=rgb(135, 133, 131)  ratio=4.09  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .hf-empty__title {
  font-size: var(--hf-f-base);
  /* 主文案上提一档（α0.55 → α0.7），与下方引导语拉开清晰层级 */
  color: var(--text-bright);
  margin: 0 0 var(--spacing-xs);
}
   ```

## views/Study.vue   （失败元素 4）


### .tag-cloud-title  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.44  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tag-cloud-title {
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--accent-text-rgb), 0.4);
}
   ```

### .tag-cloud-hide  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tag-cloud-hide {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.35);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
   …
   .tag-cloud-hide:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.2);
}
   ```

### .tag-cloud-empty  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.3)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=1.9  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tag-cloud-empty {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.3);
  margin: 0;
}
   ```

### .climate-empty  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.44  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .climate-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.4);
}
   ```

## components/FastingPanel.vue   （失败元素 3）


### .fast-hint  ×1  路由:body
- 实测：color=rgb(200, 162, 74)  opacity=1  祖先opacity乘积=1  底色=rgb(236, 234, 229)  ratio=2.01  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .fast-hint { font-size: var(--hf-f-xs); color: #c8a24a; }
   ```

### .fast-preset-desc  ×1  路由:body
- 实测：color=rgb(31, 27, 22)  opacity=0.55  祖先opacity乘积=0.55  底色=rgb(244, 243, 239)  ratio=3.74  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .fast-preset-desc { margin: 0 0 var(--hf-s-md); font-size: var(--hf-f-xs); opacity: 0.55; }
   ```

### .fast-empty  ×1  路由:body
- 实测：color=rgb(31, 27, 22)  opacity=0.55  祖先opacity乘积=0.55  底色=rgb(240, 238, 233)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .fast-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}
   ```

## components/FeynmanPanel.vue   （失败元素 3）


### .fyn-sub  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .fyn-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
  letter-spacing: 1px;
}
   ```

### .fyn-toggle  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .fyn-toggle,
.fyn-ghost,
.fyn-primary,
.fyn-del,
.fyn-x,
.fyn-mark {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.55);
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}
   …
   .fyn-toggle:hover,
.fyn-ghost:hover,
.fyn-del:hover,
.fyn-x:hover,
.fyn-mark:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}
   ```

### .fyn-empty  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.44  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .fyn-empty {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.4);
}
   ```

## components/DeskSpaces.vue   （失败元素 2）


### .ds-new-plus  ×1  路由:home
- 实测：color=rgb(138, 148, 173)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.74  门槛=3  纯符号=true
- 源文件现有规则：
```css
   .ds-new-plus { font-size: var(--hf-f-lg); line-height: 1; }
   ```

### .ds-new-text  ×1  路由:home
- 实测：color=rgb(138, 148, 173)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.74  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ds-new-text { font-size: var(--hf-f-xs); }
   ```

## components/CoordinatorSettingsPanel.vue   （失败元素 2）


### .csp-current-label  ×1  路由:advisors
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(251, 250, 248)  ratio=4.45  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .csp-current-label { color: var(--hf-text-muted); }
   ```

### .csp-current-role  ×1  路由:advisors
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(251, 250, 248)  ratio=4.45  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .csp-current-role { font-size: var(--hf-f-xs); color: var(--hf-text-muted); margin-left: var(--hf-s-xs); }
   ```

## components/BaselinePanel.vue   （失败元素 2）


### .bln-hint  ×1  路由:body
- 实测：color=rgb(200, 162, 74)  opacity=1  祖先opacity乘积=1  底色=rgb(236, 234, 229)  ratio=2.01  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bln-hint { font-size: var(--hf-f-xs); color: #c8a24a; }
   ```

### .bln-empty  ×1  路由:body
- 实测：color=rgb(31, 27, 22)  opacity=0.55  祖先opacity乘积=0.55  底色=rgb(240, 238, 233)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bln-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}
   ```

## components/MindMapPanel.vue   （失败元素 2）


### .mm-panel-sub  ×1  路由:study
- 实测：color=rgba(31, 27, 22, 0.82)  opacity=1  祖先opacity乘积=1  底色=rgb(148, 148, 148)  ratio=4.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .mm-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
   ```

### .mm-empty  ×1  路由:study
- 实测：color=rgba(31, 27, 22, 0.82)  opacity=1  祖先opacity乘积=1  底色=rgb(148, 148, 148)  ratio=4.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .mm-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  text-align: center;
  padding: var(--hf-s-md) 0;
}
   ```

## components/CalendarExportPanel.vue   （失败元素 2）


### .ce-panel-sub  ×1  路由:anchor
- 实测：color=rgb(138, 151, 173)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.66  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ce-panel-sub {
  font-size: var(--hf-f-xs);
  color: #8a97ad;
}
   ```

### .ce-block-label  ×1  路由:anchor
- 实测：color=rgb(138, 151, 173)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.66  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ce-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: #8a97ad;
  margin-bottom: var(--hf-s-sm);
}
   ```

## components/TimeCorridor.vue   （失败元素 1）


### .click-hint  ×1  路由:time-corridor
- 实测：color=rgba(31, 27, 22, 0.15)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=1.36  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .click-hint {
  position: absolute;
  bottom: var(--hf-s-sm);
  left: 50%;
  transform: translateX(-50%);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.15);
  pointer-events: none;
  white-space: nowrap;
}
   ```

## components/BreathOverlay.vue   （失败元素 1）


### .breath-phase-label  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=0.5  祖先opacity乘积=0.5  底色=rgb(194, 192, 190)  ratio=2.36  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .breath-phase-label {
  position: absolute;
  bottom: -28px;
  font-size: 0.7rem;
  color: var(--text-muted, rgba(var(--hf-ink-white-rgb), 0.45));
  letter-spacing: 0.15em;
  text-transform: uppercase;
  font-weight: var(--hf-fw-medium);
  white-space: nowrap;
}
   …
   .breath-phase-label.idle-label {
  opacity: 0.5;
}
   ```

## components/HydrationPanel.vue   （失败元素 1）


### .hp-empty  ×1  路由:body
- 实测：color=rgb(31, 27, 22)  opacity=0.55  祖先opacity乘积=0.55  底色=rgb(244, 243, 239)  ratio=3.74  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .hp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}
   ```

## components/ReadingSrsPanel.vue   （失败元素 1）


### .srs-btn  ×1  路由:reading
- 实测：color=rgb(207, 224, 255)  opacity=1  祖先opacity乘积=1  底色=rgb(217, 226, 230)  ratio=1.02  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .srs-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: none;
  background: rgba(107, 159, 196, 0.2);
  color: #cfe0ff;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
   …
   .srs-btn:hover { background: rgba(107, 159, 196, 0.32); }
   ```

---
本工作单失败元素合计：213
