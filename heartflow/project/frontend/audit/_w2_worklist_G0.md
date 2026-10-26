# W2 第十批-C 修复工作单 · G0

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


## components/CivilizationPanel.vue   （失败元素 312）


### .cv-xg-coord  ×312  路由:seasonal
- 实测：color=rgba(31, 27, 22, 0.35)  opacity=1  祖先opacity乘积=1  底色=rgb(250, 249, 247)  ratio=2.17  门槛=4.5  纯符号=false
- 源文件现有规则：
```css
   .cv-xg-coord { font-size: var(--hf-f-micro); color: rgba(var(--text-primary-rgb), 0.35); }
   ```

---
本工作单失败元素合计：312
