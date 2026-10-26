# W2 第十批-C 修复工作单 · G3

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


## components/LifeEpochPanel.vue   （失败元素 32）


### .lep-sub  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lep-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
  letter-spacing: 1px;
}
   ```

### .lep-subtitle  ×4  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.78  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lep-subtitle {
  margin: var(--hf-s-md) 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.45);
  letter-spacing: 2px;
}
   ```

### .lep-elapsed-label  ×6  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(238, 237, 241)  ratio=2.38  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lep-elapsed-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.4);
  margin-top: var(--hf-s-xxs);
}
   ```

### .lep-remaining  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lep-remaining {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.55);
}
   ```

### .lep-milestone-name  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.75)  opacity=1  祖先opacity乘积=0.55  底色=rgb(244, 242, 241)  ratio=2.48  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lep-milestone-name {
  color: rgba(var(--accent-text-rgb), 0.75);
}
   ```

### .lep-milestone-date  ×6  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=0.55  底色=rgb(244, 242, 241)  ratio=1.57  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lep-milestone-date {
  color: rgba(var(--accent-text-rgb), 0.4);
  font-size: var(--hf-f-xs);
}
   ```

### .lep-milestone-status  ×6  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.5)  opacity=1  祖先opacity乘积=0.55  底色=rgb(244, 242, 241)  ratio=1.78  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lep-milestone-status {
  margin-left: auto;
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.35);
}
   …
   .lep-milestone.passed .lep-milestone-status {
  color: rgba(var(--accent-text-rgb), 0.5);
}
   ```

### .lep-remove-label  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lep-remove-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
}
   ```

### .lep-btn--small  ×6  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=4.28  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lep-btn--small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.6);
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
   …
   .lep-btn--small:hover {
  color: rgba(var(--accent-text-rgb), 0.9);
  border-color: rgba(var(--accent-rgb), 0.3);
}
   ```

## components/BagAnalyticsPanel.vue   （失败元素 29）


### .bap-block-title  ×3  路由:bag
- 实测：color=rgba(32, 20, 123, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(242, 239, 235)  ratio=2.73  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bap-block-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--accent-text-rgb), 0.45);
  margin-bottom: var(--hf-s-sm);
}
   ```

### .bap-radar-label  ×7  路由:bag
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(242, 239, 235)  ratio=3.58  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bap-radar-label { flex: 0 0 64px; }
   ```

### .bap-radar-val  ×7  路由:bag
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(242, 239, 235)  ratio=3.58  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bap-radar-val { flex: 0 0 36px; text-align: right; }
   ```

### .bap-snap-btn  ×1  路由:bag
- 实测：color=rgba(32, 20, 123, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(238, 233, 229)  ratio=4.05  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bap-snap-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--accent-text-rgb), 0.6);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
   …
   .bap-snap-btn:hover { background: rgba(var(--accent-rgb), 0.12); }
   ```

### .bap-empty  ×1  路由:bag
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(242, 239, 235)  ratio=2.12  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bap-empty {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
  margin: 0;
  line-height: 1.6;
}
   ```

### .bap-pred-label  ×5  路由:bag
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(242, 239, 235)  ratio=3.58  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bap-pred-label { flex: 0 0 64px; }
   ```

### .bap-pred-val  ×5  路由:bag
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(242, 239, 235)  ratio=3.58  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bap-pred-val { flex: 0 0 84px; text-align: right; }
   ```

## components/CareerArchivePanel.vue   （失败元素 26）


### .cap-axis-label  ×3  路由:career
- 实测：color=rgba(62, 52, 40, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.15  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .cap-axis-label { width: 34px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); flex-shrink: 0; }
   ```

### .cap-row-count  ×23  路由:career
- 实测：color=rgba(62, 52, 40, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.78  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .cap-row-count { width: 26px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
   ```

## views/AdvisorHub.vue   （失败元素 21）


### .ah-overview-label  ×3  路由:advisors
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(236, 234, 233)  ratio=2.37  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ah-overview-label {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: rgba(var(--accent-text-rgb), 0.4);
}
   ```

### .a-role  ×6  路由:advisors
- 实测：color=rgba(32, 20, 123, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(239, 236, 235)  ratio=2.71  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .a-role {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.45);
}
   ```

### .a-personality  ×6  路由:advisors
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(239, 236, 235)  ratio=2.11  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .a-personality {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
}
   ```

### .a-affinity-tier  ×6  路由:advisors
- 实测：color=rgba(255, 255, 255, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(215, 213, 212)  ratio=1.15  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   /* ---- Affinity tier badge ---- */
.a-affinity-tier {
  position: absolute;
  top: 10px;
  left: 10px;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-medium);
  pointer-events: none;
}
   ```

## components/JournalPanel.vue   （失败元素 13）


### .jn-panel-sub  ×1  路由:seasonal
- 实测：color=rgba(59, 55, 43, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(166, 166, 162)  ratio=2.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .jn-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
   ```

### .jn-block-label  ×2  路由:seasonal
- 实测：color=rgba(59, 55, 43, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=3.05  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .jn-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
   ```

### .jn-stat-num  ×3  路由:seasonal
- 实测：color=rgb(201, 214, 184)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=1.01  门槛=3  纯符号=false
- 源文件现有规则：
```css
   .jn-stat-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: #c9d6b8;
}
   ```

### .jn-stat-label  ×3  路由:seasonal
- 实测：color=rgba(59, 55, 43, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=2.46  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .jn-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
   ```

### .jn-prompt-hint  ×4  路由:seasonal
- 实测：color=rgba(59, 55, 43, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=2.22  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .jn-prompt-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.45);
}
   ```

## components/LightStreakPanel.vue   （失败元素 10）


### .ls-heatmap-title  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 252, 250)  ratio=2.85  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ls-heatmap-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.45);
  letter-spacing: 0.05em;
}
   ```

### .ls-weekday  ×7  路由:goals
- 实测：color=rgba(31, 27, 22, 0.25)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 252, 250)  ratio=1.7  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ls-weekday {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-white-rgb), 0.25);
  text-align: center;
}
   ```

### .ls-milestones-title  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 252, 250)  ratio=2.85  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ls-milestones-title {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.45);
  margin-bottom: var(--hf-s-sm);
}
   ```

### .ls-empty-note  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 252, 250)  ratio=2.18  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   /* ---- 空提示 ---- */
.ls-empty-note {
  text-align: center;
  padding: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.35);
}
   ```

## components/BagEvolutionPanel.vue   （失败元素 10）


### .bep-sub  ×1  路由:bag
- 实测：color=rgba(31, 27, 22, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 252, 250)  ratio=3.82  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bep-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
   ```

### .bep-stat-label  ×3  路由:bag
- 实测：color=rgba(31, 27, 22, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(241, 241, 238)  ratio=3.72  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bep-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
   ```

### .bep-dist-count  ×5  路由:bag
- 实测：color=rgba(31, 27, 22, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 246, 243)  ratio=3.76  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bep-dist-count {
  width: 18px;
  text-align: right;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
   ```

### .bep-empty  ×1  路由:bag
- 实测：color=rgba(31, 27, 22, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 246, 243)  ratio=3.76  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bep-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
   ```

## components/OutputAdvancedPanel.vue   （失败元素 9）


### .oa-panel-sub  ×1  路由:output
- 实测：color=rgba(59, 55, 43, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(166, 166, 162)  ratio=2.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .oa-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
   ```

### .oa-block-label  ×3  路由:output
- 实测：color=rgba(59, 55, 43, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=3.05  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .oa-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
   ```

### .oa-chip  ×1  路由:output
- 实测：color=rgba(59, 55, 43, 0.7)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=3.83  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .oa-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(139, 155, 122, 0.25);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
   …
   .oa-chip.on {
  background: rgba(138, 154, 122, 0.25);
  border-color: rgba(138, 154, 122, 0.6);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
   ```

### .oa-sep  ×3  路由:output
- 实测：color=rgba(59, 55, 43, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=2.22  门槛=3  纯符号=true
- 源文件现有规则：
```css
   .oa-sep {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.45);
}
   ```

### .oa-hint  ×1  路由:output
- 实测：color=rgba(59, 55, 43, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=2.22  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .oa-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.45);
  margin: var(--hf-s-xs) 0 0;
}
   ```

## components/LightVeinPanel.vue   （失败元素 8）


### .lvp-sub  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=1  祖先opacity乘积=1  底色=rgb(146, 145, 145)  ratio=4.37  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lvp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
   ```

### .lvp-tier-name  ×3  路由:goals
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=1  祖先opacity乘积=1  底色=rgb(140, 139, 143)  ratio=4.1  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lvp-tier-name {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
   ```

### .lvp-tier-pct  ×3  路由:goals
- 实测：color=rgb(32, 20, 123)  opacity=1  祖先opacity乘积=1  底色=rgb(140, 139, 143)  ratio=4.28  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lvp-tier-pct {
  font-size: var(--hf-f-micro);
  color: var(--accent-text);
}
   ```

### .lvp-empty  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.84)  opacity=1  祖先opacity乘积=1  底色=rgb(146, 145, 145)  ratio=4.3  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lvp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
  margin-top: var(--hf-s-sm);
  text-align: center;
}
   ```

## views/Rest.vue   （失败元素 7）


### .rest-season-badge  ×1  路由:rest
- 实测：color=rgb(32, 20, 123)  opacity=1  祖先opacity乘积=1  底色=rgb(28, 19, 11)  ratio=1.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rest-season-badge {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-micro);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.08);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  letter-spacing: 1px;
  transition: all calc(var(--hf-motion-2xl) + var(--hf-motion-xs)) var(--hf-ease-base);
}
   ```

### .ros-unit  ×1  路由:rest
- 实测：color=rgb(216, 232, 216)  opacity=0.5  祖先opacity乘积=0.5  底色=rgb(110, 110, 104)  ratio=2.18  门槛=3  纯符号=true
- 源文件现有规则：
```css
   .ros-unit {
  font-size: var(--hf-f-base);
  opacity: 0.5;
  margin-left: var(--hf-s-xxs);
}
   ```

### .rpc-icon  ×3  路由:rest
- 实测：color=rgb(31, 27, 22)  opacity=0.8  祖先opacity乘积=0.8  底色=rgb(51, 52, 45)  ratio=1.29  门槛=3  纯符号=true
- 源文件现有规则：
```css
   .rpc-icon {
  font-size: var(--hf-icon-md);
  opacity: 0.8;
}
   ```

### .reminder-empty  ×1  路由:rest
- 实测：color=rgba(62, 52, 40, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(14, 10, 6)  ratio=1.18  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .reminder-empty {
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45);
  padding: var(--hf-s-md); text-align: center; font-style: italic;
}
   ```

### .hf-btn-add  ×1  路由:rest
- 实测：color=rgb(32, 20, 123)  opacity=1  祖先opacity乘积=1  底色=rgb(41, 28, 15)  ratio=1.15  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .hf-btn-add {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb, 212,165,116), 0.15);
  border: 1px solid rgba(var(--accent-rgb, 212,165,116), 0.3);
  color: var(--accent-text, #d4a574); font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold);
  font-family: inherit; cursor: pointer; transition: all var(--hf-motion-sm);
}
   …
   .hf-btn-add:hover {
  background: rgba(var(--accent-rgb, 212,165,116), 0.25);
  border-color: rgba(var(--accent-rgb, 212,165,116), 0.5);
}
   ```

## components/OutputStatsPanel.vue   （失败元素 7）


### .ost-panel-sub  ×1  路由:output
- 实测：color=rgba(59, 55, 43, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(166, 166, 162)  ratio=2.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ost-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
}
   ```

### .ost-block-label  ×1  路由:output
- 实测：color=rgba(59, 55, 43, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=3.05  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ost-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.05em;
}
   ```

### .ost-stat-label  ×4  路由:output
- 实测：color=rgba(59, 55, 43, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(211, 211, 208)  ratio=2.46  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ost-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
   ```

### .ost-hint  ×1  路由:output
- 实测：color=rgba(59, 55, 43, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(166, 166, 162)  ratio=2.08  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ost-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5);
}
   ```

## components/OnThisDayPanel.vue   （失败元素 6）


### .otd-date  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .otd-date { font-size: var(--hf-f-xs); color: var(--text-bright); font-variant-numeric: tabular-nums; }
   …
   [data-bg="light"] .otd-date { color: rgba(var(--accent-rgb), 0.55); }
   ```

### .otd-chip  ×5  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=4.28  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   [data-bg="light"] .otd-chip { color: rgba(var(--accent-text-rgb), 0.6); }
   …
   [data-bg="light"] .otd-chip.is-active { color: var(--accent); }
   ```

## components/MarkdownExportPanel.vue   （失败元素 6）


### .mdx-sub  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .mdx-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
  letter-spacing: 1px;
}
   ```

### .mdx-subtitle  ×2  路由:study
- 实测：color=rgba(32, 20, 123, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.78  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .mdx-subtitle {
  margin: var(--hf-s-md) 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.45);
  letter-spacing: 2px;
}
   ```

### .mdx-empty  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .mdx-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
}
   ```

### .mdx-fmt  ×2  路由:study
- 实测：color=rgba(32, 20, 123, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=4.28  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .mdx-fmt {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.6);
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
   …
   .mdx-fmt:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
}
   ```

## components/SymptomPanel.vue   （失败元素 5）


### .sp-sev  ×1  路由:body
- 实测：color=rgb(90, 184, 160)  opacity=1  祖先opacity乘积=1  底色=rgb(233, 232, 229)  ratio=1.94  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .sp-sev {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-9);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: border-color var(--hf-motion-md), color var(--hf-motion-md);
}
   …
   .sp-sev.is-on { background: var(--hf-overlay-white-4); font-weight: var(--hf-fw-semibold); }
   ```

### .sp-selected  ×1  路由:body
- 实测：color=rgb(31, 27, 22)  opacity=0.42  祖先opacity乘积=0.42  底色=rgb(244, 243, 239)  ratio=2.58  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .sp-selected {
  flex: 1;
  min-width: 0;
  font-size: var(--hf-f-xs);
  opacity: 0.72;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
   …
   @media (max-width: 639px) {
  .sp-selected { white-space: normal; }
   ```

### .sp-corr-insufficient  ×2  路由:body
- 实测：color=rgb(31, 27, 22)  opacity=0.45  祖先opacity乘积=0.45  底色=rgb(244, 243, 239)  ratio=2.8  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .sp-corr-insufficient { opacity: 0.45; font-size: var(--hf-f-xs); }
   ```

### .sp-corr-hint  ×1  路由:body
- 实测：color=rgb(31, 27, 22)  opacity=0.5  祖先opacity乘积=0.5  底色=rgb(244, 243, 239)  ratio=3.23  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .sp-corr-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.5;
}
   ```

## components/DispatchPanel.vue   （失败元素 3）


### .dsp-badge  ×1  路由:advisors
- 实测：color=rgb(138, 154, 122)  opacity=1  祖先opacity乘积=1  底色=rgb(221, 223, 212)  ratio=2.24  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .dsp-badge {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(138, 154, 122, 0.22);
  color: #8a9a7a;
}
   ```

### .dsp-hint  ×1  路由:advisors
- 实测：color=rgb(31, 27, 22)  opacity=0.6  祖先opacity乘积=0.6  底色=rgb(245, 243, 238)  ratio=4.35  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .dsp-hint {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  margin-bottom: var(--hf-s-sm);
}
   ```

### .dsp-empty  ×1  路由:advisors
- 实测：color=rgb(31, 27, 22)  opacity=0.6  祖先opacity乘积=0.6  底色=rgb(245, 243, 238)  ratio=4.35  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .dsp-empty {
  font-size: var(--hf-f-sm);
  opacity: 0.6;
  padding: var(--hf-s-sm) 0;
}
   ```

## views/LightPavilion.vue   （失败元素 3）


### .lp-btn  ×1  路由:goals
- 实测：color=rgb(32, 20, 123)  opacity=1  祖先opacity乘积=1  底色=rgb(135, 133, 142)  ratio=3.97  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lp-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
   …
   .lp-btn:hover {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.3);
}
   ```

### .section-count  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=1  祖先opacity乘积=1  底色=rgb(137, 135, 143)  ratio=3.95  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .section-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  background: rgba(var(--accent-rgb), 0.08);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
}
   ```

### .section-add-btn  ×1  路由:goals
- 实测：color=rgb(32, 20, 123)  opacity=1  祖先opacity乘积=1  底色=rgb(137, 135, 143)  ratio=4.09  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .section-add-btn {
  margin-left: auto;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
   …
   .section-add-btn:hover {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.25);
}
   ```

## components/TaskDecomposerPanel.vue   （失败元素 3）


### .tdp-badge  ×1  路由:worklog
- 实测：color=rgb(138, 154, 122)  opacity=1  祖先opacity乘积=1  底色=rgb(221, 223, 212)  ratio=2.24  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tdp-badge {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(138, 154, 122, 0.22);
  color: #8a9a7a;
}
   ```

### .tdp-hint  ×1  路由:worklog
- 实测：color=rgb(31, 27, 22)  opacity=0.6  祖先opacity乘积=0.6  底色=rgb(245, 243, 238)  ratio=4.35  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tdp-hint {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  margin-bottom: var(--hf-s-sm);
}
   ```

### .tdp-empty  ×1  路由:worklog
- 实测：color=rgb(31, 27, 22)  opacity=0.6  祖先opacity乘积=0.6  底色=rgb(245, 243, 238)  ratio=4.35  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .tdp-empty {
  font-size: var(--hf-f-sm);
  opacity: 0.6;
  padding: var(--hf-s-sm) 0;
}
   ```

## components/AnchorThreadsPanel.vue   （失败元素 3）


### .atl-sub  ×1  路由:anchor
- 实测：color=rgba(32, 20, 123, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.78  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .atl-sub { font-size: var(--hf-f-xs); color: var(--text-bright); }
   …
   [data-bg="light"] .atl-sub { color: rgba(var(--accent-rgb), 0.45); }
   ```

### .atl-tag  ×1  路由:anchor
- 实测：color=rgb(185, 176, 232)  opacity=1  祖先opacity乘积=1  底色=rgb(225, 223, 234)  ratio=1.53  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .atl-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #b9b0e8; white-space: nowrap; }
   ```

### .atl-empty  ×1  路由:anchor
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.44  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   [data-bg="light"] .atl-empty { color: rgba(var(--accent-rgb), 0.4); }
   …
   .atl-empty {
  font-size: var(--hf-f-xs); color: var(--text-bright); padding: var(--hf-s-lg) 0 var(--hf-s-sm); text-align: center;
}
   ```

## components/SleepStagesPanel.vue   （失败元素 2）


### .sp-win-btn  ×1  路由:body
- 实测：color=rgb(207, 224, 255)  opacity=1  祖先opacity乘积=1  底色=rgb(215, 226, 232)  ratio=1.01  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .sp-win-btn {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-8);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
   …
   .sp-win-btn.on {
  background: rgba(107, 159, 196, 0.22);
  border-color: rgba(107, 159, 196, 0.45);
  color: #cfe0ff;
}
   ```

### .sp-goal-unit  ×1  路由:body
- 实测：color=rgb(31, 27, 22)  opacity=0.55  祖先opacity乘积=0.55  底色=rgb(244, 243, 239)  ratio=3.74  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .sp-goal-unit { opacity: 0.55; }
   ```

## components/ReadingHabitsPanel.vue   （失败元素 2）


### .rhp-panel-sub  ×1  路由:reading
- 实测：color=rgba(31, 27, 22, 0.82)  opacity=1  祖先opacity乘积=1  底色=rgb(148, 148, 148)  ratio=4.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rhp-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
   ```

### .rhp-btn  ×1  路由:reading
- 实测：color=rgb(184, 196, 160)  opacity=1  祖先opacity乘积=1  底色=rgb(190, 193, 187)  ratio=1.01  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rhp-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-6);
  background: var(--hf-overlay-white-3);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}
   …
   .rhp-btn:hover { background: rgba(var(--hf-white-rgb), 0.09); }
   ```

## views/Settings.vue   （失败元素 2）


### .bg-preview__badge  ×1  路由:settings
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=1  祖先opacity乘积=1  底色=rgb(77, 75, 72)  ratio=1.81  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bg-preview__badge {
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 48px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--bg-primary-rgb), 0.72);
  border: 1px solid rgba(138, 138, 138, 0.12);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  backdrop-filter: blur(8px);
}
   ```

### .bg-meta  ×1  路由:settings
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=0.7  祖先opacity乘积=0.7  底色=rgb(242, 240, 235)  ratio=4.25  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bg-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  margin: 0;
  opacity: 0.7;
}
   ```

## components/DiaryAutoMeta.vue   （失败元素 1）


### .zim-element  ×1  路由:seasonal
- 实测：color=rgb(167, 227, 201)  opacity=1  祖先opacity乘积=1  底色=rgb(236, 234, 229)  ratio=1.21  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .zim-element { font-style: normal; font-size: var(--hf-f-xs); color: #a7e3c9; }
   ```

## components/MoonAtlasPanel.vue   （失败元素 1）


### .mna-chip  ×1  路由:time-corridor
- 实测：color=rgb(138, 180, 255)  opacity=1  祖先opacity乘积=1  底色=rgb(232, 235, 240)  ratio=1.75  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .mna-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-xs); border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: var(--hf-r-pill); background: transparent; color: inherit; cursor: pointer; transition: all calc(var(--hf-motion-sm) + 10ms);
}
   …
   .mna-chip.is-active { border-color: #8ab4ff; color: #8ab4ff; background: rgba(138, 180, 255, 0.12); }
   ```

## components/FeatureSearchPanel.vue   （失败元素 1）


### .fs-hint  ×1  路由:advisors
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(251, 250, 248)  ratio=4.45  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .fs-hint {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
   ```

## views/BodyGreenhouse.vue   （失败元素 1）


### .bg-hide  ×1  路由:body
- 实测：color=rgba(32, 20, 123, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=3.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bg-hide {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.5);
  font-family: inherit;
  cursor: pointer;
  transition: color var(--hf-motion-md), border-color var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
   …
   .bg-hide:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.4);
}
   ```

## components/ReadingDashboardPanel.vue   （失败元素 1）


### .rdp-sub  ×1  路由:reading
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.44  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rdp-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.4);
  letter-spacing: 1px;
}
   ```

## components/PhotoRitualCard.vue   （失败元素 1）


### .pd-ritual-text  ×1  路由:anchor
- 实测：color=rgb(154, 149, 142)  opacity=1  祖先opacity乘积=1  底色=rgb(250, 249, 247)  ratio=2.83  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pd-ritual-text {
  margin: 0;
  font-size: var(--hf-f-sm);
  color: var(--hf-f-muted, #9a958e);
  line-height: 1.6;
}
   ```

---
本工作单失败元素合计：213
