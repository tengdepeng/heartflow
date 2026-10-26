# W2 第十批-C 修复工作单 · G2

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


## App.vue   （失败元素 38）


### .hint-key  ×38  路由:home,garden,career,seasonal,rest,time-corridor,advisors,goals,plugin-market,discipline-workshop,body,worklog,reading,study,bag,settings,relations,anchor,output
- 实测：color=rgba(32, 20, 123, 0.4)  opacity=1  祖先opacity乘积=1  底色=rgb(186, 184, 182)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .hint-key {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-xs);
  color: rgba(var(--accent-rgb), 0.4);
  font-family: monospace;
  letter-spacing: 0.5px;
  line-height: 1.4;
}
   ```

## components/NoteTemplatePanel.vue   （失败元素 27）


### .ntp-sub  ×1  路由:study
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ntp-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
  letter-spacing: 1px;
}
   ```

### .ntp-tab  ×2  路由:study
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ntp-tab {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.55);
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
   …
   .ntp-tab:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
}
   ```

### .ntp-chip  ×8  路由:study
- 实测：color=rgba(32, 20, 123, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ntp-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.55);
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-badge);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
   …
   .ntp-chip:hover {
  border-color: rgba(var(--accent-rgb), 0.3);
}
   ```

### .ntp-card-desc  ×8  路由:study
- 实测：color=rgba(32, 20, 123, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(243, 242, 244)  ratio=2.74  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ntp-card-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.45);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
   ```

### .ntp-card-meta  ×8  路由:study
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(243, 242, 244)  ratio=2.12  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ntp-card-meta {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.35);
}
   ```

## views/EmotionGarden.vue   （失败元素 25）


### .filter-pill  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=1  祖先opacity乘积=1  底色=rgb(146, 145, 145)  ratio=4.37  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .filter-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: rgba(var(--bg-card-rgb), 0.3);
  color: var(--text-dim);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md), box-shadow var(--hf-motion-md);
}
   …
   .filter-pill:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.5);
  color: rgba(var(--text-primary-rgb), 0.65);
  border-color: rgba(var(--accent-rgb), 0.12);
}
   ```

### .coping-hint  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.8  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .coping-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
  letter-spacing: 0.5px;
}
   ```

### .coping-chip  ×3  路由:garden
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(232, 230, 231)  ratio=4.18  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .coping-chip {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--text-primary-rgb), 0.6);
  font-size: var(--hf-f-xs);
  line-height: 1.4;
}
   ```

### .preview-intensity  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(232, 230, 231)  ratio=4.18  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .preview-intensity {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--text-primary-rgb), 0.6);
}
   ```

### .lod-label  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.82)  opacity=0.75  祖先opacity乘积=0.75  底色=rgb(215, 214, 210)  ratio=4.11  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lod-label {
  opacity: 0.5;
}
   …
   /* 4.35→7.11 */
[data-bg="light"] .lod-label { opacity: 0.75; }
   ```

### .lod-level  ×1  路由:garden
- 实测：color=rgba(42, 60, 48, 0.8)  opacity=1  祖先opacity乘积=1  底色=rgb(193, 201, 192)  ratio=4.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lod-level {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 0.5px;
}
   ```

### .lod-desc  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.82)  opacity=0.75  祖先opacity乘积=0.75  底色=rgb(215, 214, 210)  ratio=4.11  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lod-desc {
  opacity: 0.4;
}
   …
   /* 3.08→6.41 */
[data-bg="light"] .lod-desc { opacity: 0.75; }
   ```

### .lod-count  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.82)  opacity=0.75  祖先opacity乘积=0.75  底色=rgb(215, 214, 210)  ratio=4.11  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lod-count {
  opacity: 0.45;
  font-size: var(--hf-f-micro);
}
   …
   /* 2.39→6.55 */
[data-bg="light"] .lod-count { opacity: 0.75; }
   ```

### .trend-y-label  ×5  路由:garden
- 实测：color=rgba(31, 27, 22, 0.15)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=1.35  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .trend-y-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.15);
  text-align: right;
}
   ```

### .trend-bar-date  ×7  路由:garden
- 实测：color=rgba(31, 27, 22, 0.15)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=1.35  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .trend-bar-date {
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.15);
}
   ```

### .cal-nav-title  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.8  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .cal-nav-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.45);
  min-width: 120px;
  text-align: center;
}
   ```

### .yp-toggle  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(186, 184, 182)  ratio=2.74  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .yp-toggle {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--bg-card-rgb), 0.3);
  color: rgba(var(--text-primary-rgb), 0.5);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
   …
   .yp-toggle:hover { background: rgba(var(--bg-card-hover-rgb), 0.5); color: var(--text-bright); }
   ```

### .yp-empty  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.15  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .yp-empty {
  text-align: center;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.35);
  margin-bottom: var(--hf-s-md);
}
   ```

## components/LightPracticePanel.vue   （失败元素 15）


### .lp-mark-done  ×1  路由:goals
- 实测：color=rgb(32, 20, 123)  opacity=1  祖先opacity乘积=1  底色=rgb(137, 135, 143)  ratio=4.09  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lp-mark-done {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb, 200, 180, 140), 0.3);
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.08);
  color: var(--accent-text, #c8b48c);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
   …
   .lp-mark-done:hover {
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.18);
  border-color: rgba(var(--accent-rgb, 200, 180, 140), 0.5);
}
   ```

### .lp-duration-chip  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.72)  opacity=1  祖先opacity乘积=1  底色=rgb(140, 139, 138)  ratio=3.31  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lp-type-chip,
.lp-duration-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-3);
  color: var(--hf-ink-strong-2);
}
   ```

### .lp-card-period  ×4  路由:goals
- 实测：color=rgba(31, 27, 22, 0.3)  opacity=1  祖先opacity乘积=1  底色=rgb(201, 200, 200)  ratio=1.81  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lp-card-period {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-white-rgb), 0.3);
  margin-bottom: var(--hf-s-xs);
}
   ```

### .lp-card-desc  ×4  路由:goals
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(201, 200, 200)  ratio=2.55  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lp-card-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.45);
  line-height: 1.5;
  margin-bottom: var(--hf-s-sm);
  min-height: 32px;
}
   ```

### .lp-type-mini  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.61)  opacity=1  祖先opacity乘积=1  底色=rgb(201, 200, 200)  ratio=3.83  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lp-type-mini,
.lp-dur-mini {
  font-size: var(--hf-f-micro);
  color: var(--hf-ink-strong-1);
}
   ```

### .lp-dur-mini  ×4  路由:goals
- 实测：color=rgba(31, 27, 22, 0.61)  opacity=1  祖先opacity乘积=1  底色=rgb(201, 200, 200)  ratio=3.83  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lp-type-mini,
.lp-dur-mini {
  font-size: var(--hf-f-micro);
  color: var(--hf-ink-strong-1);
}
   ```

## components/LanguageSettingsPanel.vue   （失败元素 14）


### .lsp-sub  ×1  路由:settings
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(249, 248, 246)  ratio=4.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lsp-sub { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); color: var(--hf-text-muted); }
   ```

### .lsp-card-native  ×3  路由:settings
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(254, 254, 254)  ratio=4.5  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lsp-card-native { font-size: var(--hf-f-xs); color: var(--hf-text-muted); }
   ```

### .lsp-h  ×2  路由:settings
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(249, 248, 246)  ratio=4.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lsp-h { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-sm); color: var(--hf-text-muted); }
   ```

### .lsp-prev-key  ×5  路由:settings
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(249, 248, 246)  ratio=4.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lsp-prev-key { color: var(--hf-text-muted); min-width: 120px; }
   ```

### .lsp-cov-n  ×3  路由:settings
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(249, 248, 246)  ratio=4.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lsp-cov-n { color: var(--hf-text-muted); min-width: 56px; text-align: right; }
   ```

## components/SeasonalHealthPanel.vue   （失败元素 12）


### .shp-tag  ×1  路由:seasonal
- 实测：color=rgb(224, 184, 138)  opacity=1  祖先opacity乘积=1  底色=rgb(225, 223, 234)  ratio=1.4  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .shp-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #e0b88a; white-space: nowrap; }
   ```

### .shp-axis-label  ×3  路由:seasonal
- 实测：color=rgba(62, 52, 40, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.15  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .shp-axis-label { width: 84px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); flex-shrink: 0; }
   ```

### .shp-season-label  ×4  路由:seasonal
- 实测：color=rgba(62, 52, 40, 0.65)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=4.11  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .shp-season-label { width: 18px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65); }
   ```

### .shp-season-count  ×4  路由:seasonal
- 实测：color=rgba(62, 52, 40, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.78  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .shp-season-count { width: 44px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
   ```

## components/WorklogBridgePanel.vue   （失败元素 10）


### .wbp-sub  ×1  路由:worklog
- 实测：color=rgba(255, 255, 255, 0.95)  opacity=0.85  祖先opacity乘积=0.85  底色=rgb(245, 243, 238)  ratio=1.09  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .wbp-sub {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  opacity: 0.55;
}
   …
   /* 恒白通道：--hf-white-rgb 浅底段未重定义 */
[data-bg="light"] .wbp-sub { opacity: 0.85; }
   ```

### .wbp-badge-label  ×1  路由:worklog
- 实测：color=rgba(255, 255, 255, 0.95)  opacity=0.85  祖先opacity乘积=0.85  底色=rgb(239, 237, 235)  ratio=1.13  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .wbp-badge-label { font-size: var(--hf-f-xs); opacity: 0.85; }
   …
   /* 深底实测 1.18 → 渲染像素口径 ≈5.2 */
[data-bg="light"] .wbp-badge-label { opacity: 0.85; }
   ```

### .wbp-block-label  ×1  路由:worklog
- 实测：color=rgba(255, 255, 255, 0.95)  opacity=0.85  祖先opacity乘积=0.85  底色=rgb(245, 243, 238)  ratio=1.09  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .wbp-block-label {
  display: inline-block;
  font-size: var(--hf-f-micro);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  opacity: 0.55;
  margin-bottom: var(--hf-s-sm);
}
   …
   /* 1.25 → ≈5.2 */
[data-bg="light"] .wbp-block-label { opacity: 0.85; }
   ```

### .wbp-cell-label  ×6  路由:worklog
- 实测：color=rgba(255, 255, 255, 0.95)  opacity=0.85  祖先opacity乘积=0.85  底色=rgb(242, 240, 236)  ratio=1.11  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .wbp-cell-label {
  font-size: var(--hf-f-micro);
  opacity: 0.6;
}
   …
   /* 1.18 → ≈5.2 */
[data-bg="light"] .wbp-cell-label { opacity: 0.85; }
   ```

### .wbp-empty  ×1  路由:worklog
- 实测：color=rgba(255, 255, 255, 0.95)  opacity=0.85  祖先opacity乘积=0.85  底色=rgb(245, 243, 238)  ratio=1.09  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .wbp-empty { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); opacity: 0.55; line-height: 1.6; }
   …
   /* 1.19 → ≈5.2 */
[data-bg="light"] .wbp-empty { opacity: 0.85; }
   ```

## views/DailyAnchor.vue   （失败元素 9）


### .anchor-desc  ×1  路由:anchor
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.8  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .anchor-desc {
  max-width: 560px;
  font-size: var(--hf-f-sm);
  line-height: 1.8;
  color: rgba(var(--text-primary-rgb), 0.45);
  text-shadow: 0 0 6px rgba(var(--accent-rgb), 0.04);
}
   …
   .anchor-desc { font-size: var(--hf-f-xs); }
   ```

### .pool-hint  ×1  路由:anchor
- 实测：color=rgba(32, 20, 123, 0.18)  opacity=1  祖先opacity乘积=1  底色=rgb(196, 194, 191)  ratio=1.39  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .pool-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.18);
  font-style: italic;
  text-shadow: 0 0 8px rgba(var(--accent-rgb), 0.04);
}
   ```

### .quick-pill  ×4  路由:anchor
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(186, 184, 182)  ratio=2.44  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .quick-pill {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: rgba(var(--bg-card-rgb), 0.3);
  color: rgba(var(--text-primary-rgb), 0.45);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg);
}
   …
   .quick-pill:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.5);
  color: var(--text-bright);
  border-color: rgba(var(--accent-rgb), 0.12);
}
   ```

### .scale-tab  ×3  路由:anchor
- 实测：color=rgba(31, 27, 22, 0.25)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=1.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .scale-tab {
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.25);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-xl);
  position: relative;
}
   …
   .scale-tab:hover {
  color: var(--text-medium);
  border-color: rgba(var(--accent-rgb), 0.12);
}
   ```

## components/RestFocusLinkPanel.vue   （失败元素 8）


### .rfl-sub  ×1  路由:rest
- 实测：color=rgb(216, 232, 216)  opacity=0.65  祖先opacity乘积=0.65  底色=rgb(95, 92, 87)  ratio=3.23  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rfl-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
}
   ```

### .rfl-badge  ×1  路由:rest
- 实测：color=rgb(196, 106, 90)  opacity=1  祖先opacity乘积=1  底色=rgb(54, 31, 24)  ratio=4.06  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rfl-badge {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(138, 154, 122, 0.22);
  color: #8a9a7a;
}
   ```

### .rfl-hint  ×2  路由:rest
- 实测：color=rgb(216, 232, 216)  opacity=0.6  祖先opacity乘积=0.6  底色=rgb(106, 103, 99)  ratio=2.64  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rfl-hint {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  margin-bottom: var(--hf-s-sm);
}
   ```

### .rfl-field-label  ×3  路由:rest
- 实测：color=rgb(216, 232, 216)  opacity=0.65  祖先opacity乘积=0.65  底色=rgb(95, 92, 87)  ratio=3.23  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rfl-field-label {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
}
   ```

### .rfl-empty  ×1  路由:rest
- 实测：color=rgb(216, 232, 216)  opacity=0.6  祖先opacity乘积=0.6  底色=rgb(106, 103, 99)  ratio=2.64  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rfl-empty {
  font-size: var(--hf-f-sm);
  opacity: 0.6;
  padding: var(--hf-s-sm) 0;
}
   ```

## components/BaziPanel.vue   （失败元素 7）


### .bz-pillar-nayin  ×4  路由:seasonal
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(246, 245, 243)  ratio=2.81  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bz-pillar-nayin {
  margin: 1px 0 0;
  font-size: 10px;
  color: rgba(var(--text-primary-rgb), 0.45);
}
   ```

### .bz-note  ×3  路由:seasonal
- 实测：color=rgba(31, 27, 22, 0.42)  opacity=1  祖先opacity乘积=1  底色=rgb(250, 249, 247)  ratio=2.61  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bz-note {
  margin: 0 0 3px;
  font-size: 10px;
  line-height: 1.6;
  color: rgba(var(--text-primary-rgb), 0.42);
}
   ```

## components/VersionHistoryPanel.vue   （失败元素 7）


### .vhp-subtitle  ×1  路由:study
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(156, 155, 154)  ratio=2.21  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .vhp-subtitle {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
}
   ```

### .vhp-stat-label  ×4  路由:study
- 实测：color=rgba(31, 27, 22, 0.45)  opacity=1  祖先opacity乘积=1  底色=rgb(154, 155, 151)  ratio=2.2  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .vhp-stat-label {
  display: block;
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.45);
}
   ```

### .vhp-block-label  ×1  路由:study
- 实测：color=rgba(31, 27, 22, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(156, 155, 154)  ratio=2.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .vhp-block-label {
  display: block;
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.5);
}
   …
   .vhp-versions-head .vhp-block-label {
  margin-bottom: 0;
}
   ```

### .vhp-config-toggle  ×1  路由:study
- 实测：color=rgba(31, 27, 22, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(156, 155, 154)  ratio=2.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .vhp-config-toggle {
  padding: var(--hf-s-xs) 0;
  border: none;
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.5);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
   …
   .vhp-config-toggle:hover {
  color: #8a9a7a;
}
   ```

## views/Career.vue   （失败元素 6）


### .project-status  ×6  路由:career
- 实测：color=rgb(138, 184, 122)  opacity=1  祖先opacity乘积=1  底色=rgb(235, 241, 231)  ratio=1.99  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .project-status {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  letter-spacing: 0.5px;
  font-weight: var(--hf-fw-medium);
  flex-shrink: 0;
}
   …
   .project-status.active {
  background: rgba(138, 184, 122, 0.15);
  color: #8ab87a;
}
   ```

## components/LightMilestoneTrail.vue   （失败元素 6）


### .lmt-sub  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=1  祖先opacity乘积=1  底色=rgb(146, 145, 145)  ratio=4.37  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lmt-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
   ```

### .lmt-empty  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.84)  opacity=1  祖先opacity乘积=1  底色=rgb(146, 145, 145)  ratio=4.3  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lmt-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-dim);
  margin: var(--hf-s-xs) 0 var(--hf-s-md);
}
   ```

### .lmt-group-label  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.85)  opacity=1  祖先opacity乘积=1  底色=rgb(146, 145, 145)  ratio=4.37  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lmt-group-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-bottom: var(--hf-s-sm);
  letter-spacing: 0.5px;
}
   ```

### .lmt-btn  ×2  路由:goals
- 实测：color=rgb(32, 20, 123)  opacity=1  祖先opacity乘积=1  底色=rgb(135, 133, 142)  ratio=3.97  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lmt-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
   …
   .lmt-btn:hover {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.3);
}
   ```

### .lmt-empty-sm  ×1  路由:goals
- 实测：color=rgba(31, 27, 22, 0.8)  opacity=1  祖先opacity乘积=1  底色=rgb(146, 145, 145)  ratio=4.01  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lmt-empty-sm {
  font-size: var(--hf-f-xs);
  color: var(--text-faint);
}
   ```

## components/SolarTermPanel.vue   （失败元素 5）


### .stp-chip-num  ×5  路由:seasonal
- 实测：color=rgb(32, 20, 123)  opacity=0.6  祖先opacity乘积=0.6  底色=rgb(236, 234, 237)  ratio=4.06  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .stp-chip-num {
  opacity: 0.6;
  font-size: 0.6875rem;
}
   ```

## components/LifeGridPanel.vue   （失败元素 3）


### .lgrid-sub  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=2.14  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lgrid-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
  letter-spacing: 1px;
}
   ```

### .lgrid-hint  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.5)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=3.19  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lgrid-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.5);
}
   ```

### .lgrid-summary  ×1  路由:time-corridor
- 实测：color=rgba(32, 20, 123, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 251, 249)  ratio=4.28  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lgrid-summary {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.6);
}
   ```

## components/MeditationAudioPanel.vue   （失败元素 3）


### .cat-tab  ×3  路由:goals
- 实测：color=rgb(79, 70, 229)  opacity=1  祖先opacity乘积=1  底色=rgb(70, 66, 81)  ratio=1.54  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .cat-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  font-size: var(--hf-f-xs);
  border: 1px solid var(--hf-overlay-black-1);
  background: rgba(var(--hf-white-rgb), 0.6);
  color: #6b7280;
  cursor: pointer;
}
   …
   .cat-tab.active {
  background: rgba(99, 102, 241, 0.15);
  border-color: rgba(99,102,241,0.3);
  color: #4f46e5;
}
   ```

## components/BodyRingsPanel.vue   （失败元素 3）


### .ring-btn  ×2  路由:body
- 实测：color=rgb(207, 224, 255)  opacity=1  祖先opacity乘积=1  底色=rgb(213, 221, 223)  ratio=1.04  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ring-btn {
  flex: 1;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: none;
  background: rgba(107, 159, 196, 0.18);
  color: #cfe0ff;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
   …
   .ring-btn:hover {
  background: rgba(107, 159, 196, 0.3);
}
   ```

### .feeling-btn  ×1  路由:body
- 实测：color=rgb(255, 255, 255)  opacity=1  祖先opacity乘积=1  底色=rgb(236, 234, 229)  ratio=1.2  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .feeling-btn {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-2);
  color: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
   …
   .feeling-btn.active {
  background: linear-gradient(135deg, var(--accent-blue), var(--accent-cyan));
  border-color: transparent;
  color: var(--hf-white);
  font-weight: var(--hf-fw-semibold);
}
   ```

## views/Bag.vue   （失败元素 3）


### .be-level  ×3  路由:bag
- 实测：color=rgb(232, 192, 96)  opacity=1  祖先opacity乘积=1  底色=rgb(243, 237, 221)  ratio=1.48  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .be-level {
  flex-shrink: 0;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 0.3px;
}
   …
   .be-level {
    font-size: var(--hf-f-micro);
    padding: var(--hf-s-xxs) var(--hf-s-sm);
  }
   ```

## components/SpecialPlanArchivePanel.vue   （失败元素 2）


### .spp-title  ×1  路由:goals
- 实测：color=rgb(230, 216, 196)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=1.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .spp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #e6d8c4;
}
   ```

### .spp-badge  ×1  路由:goals
- 实测：color=rgb(168, 176, 160)  opacity=1  祖先opacity乘积=1  底色=rgb(233, 233, 232)  ratio=1.85  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .spp-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(232, 192, 96, 0.16);
  color: #e8c060;
  border: 1px solid rgba(232, 192, 96, 0.3);
}
   ```

## components/BodyFactorsPanel.vue   （失败元素 2）


### .bf-hint  ×1  路由:body
- 实测：color=rgb(200, 162, 74)  opacity=1  祖先opacity乘积=1  底色=rgb(236, 234, 229)  ratio=2.01  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bf-hint { font-size: var(--hf-f-xs); color: #c8a24a; }
   ```

### .bf-empty  ×1  路由:body
- 实测：color=rgb(31, 27, 22)  opacity=0.55  祖先opacity乘积=0.55  底色=rgb(240, 238, 233)  ratio=3.69  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .bf-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.55;
}
   ```

## components/LauncherPanel.vue   （失败元素 2）


### .lcp-sub  ×1  路由:bag
- 实测：color=rgba(31, 27, 22, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 252, 250)  ratio=3.82  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lcp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
   ```

### .lcp-empty  ×1  路由:bag
- 实测：color=rgba(31, 27, 22, 0.55)  opacity=1  祖先opacity乘积=1  底色=rgb(252, 252, 250)  ratio=3.82  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .lcp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  padding: var(--hf-s-lg) 0;
  text-align: center;
}
   ```

## components/FlowerClusterArchivePanel.vue   （失败元素 1）


### .gcp-empty  ×1  路由:garden
- 实测：color=rgba(31, 27, 22, 0.6)  opacity=1  祖先opacity乘积=1  底色=rgb(251, 250, 248)  ratio=4.45  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .gcp-empty {
  margin: 0;
  font-size: var(--hf-f-sm);
  color: var(--hf-text-muted);
}
   ```

## components/RestQualityPanel.vue   （失败元素 1）


### .rqp-freq-badge  ×1  路由:rest
- 实测：color=rgb(196, 106, 90)  opacity=1  祖先opacity乘积=1  底色=rgb(43, 25, 19)  ratio=4.43  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .rqp-freq-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(138, 154, 122, 0.14);
  color: #c8ccb8;
  border: 1px solid rgba(138, 154, 122, 0.3);
}
   ```

## components/CommandDecomposePanel.vue   （失败元素 1）


### .cdp-badge  ×1  路由:advisors
- 实测：color=rgb(138, 154, 122)  opacity=1  祖先opacity乘积=1  底色=rgb(224, 225, 215)  ratio=2.28  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .cdp-badge { font-size: 0.7rem; font-weight: var(--hf-fw-semibold); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(138, 154, 122, 0.2); color: #8a9a7a; }
   ```

## components/GoalGrowthArchivePanel.vue   （失败元素 1）


### .ggap-badge  ×1  路由:goals
- 实测：color=rgb(160, 155, 145)  opacity=1  祖先opacity乘积=1  底色=rgb(233, 231, 226)  ratio=2.24  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ggap-badge {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  background: rgba(196, 106, 90, 0.18);
  border: 1px solid rgba(196, 106, 90, 0.5);
  color: #d98c7a;
  font-size: var(--hf-f-xs);
}
   ```

## components/WorklogExportPanel.vue   （失败元素 1）


### .we-panel-sub  ×1  路由:worklog
- 实测：color=rgba(31, 27, 22, 0.82)  opacity=1  祖先opacity乘积=1  底色=rgb(148, 148, 148)  ratio=4.26  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .we-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
   ```

## components/AnniversaryHealthPanel.vue   （失败元素 1）


### .ahp-sub  ×1  路由:relations
- 实测：color=rgb(168, 158, 144)  opacity=1  祖先opacity乘积=1  底色=rgb(245, 243, 238)  ratio=2.38  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .ahp-sub {
  font-size: var(--hf-f-xs);
  color: #a89e90;
}
   ```

---
本工作单失败元素合计：213
