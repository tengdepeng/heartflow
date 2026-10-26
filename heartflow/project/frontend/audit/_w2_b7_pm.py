f = 'src/views/PluginMarket.vue'
raw = open(f, 'rb').read()
crlf = b'\r\n' in raw
data = raw.decode('utf-8').replace('\r\n', '\n')

# 1) .pm 根块注入局部色令牌
old_root = """.pm {
  max-width: 600px;
  margin: 0 auto;
  position: relative;
  background: transparent;
  min-height: 100%;
}"""
new_root = """.pm {
  max-width: 600px;
  margin: 0 auto;
  position: relative;
  background: transparent;
  min-height: 100%;
  /* W2 第七批：本页私有色板集中为局部令牌，深底值为原字面量（值守恒），
     浅底档见文末 [data-bg="light"] .pm 覆写块。 */
  --pm-warm: #ede0d4;
  --pm-experimental: #ffc107;
  --pm-danger: #e87373;
  --pm-ok: #7fd1a7;
  --pm-warn: #e8b87a;
  --pm-cool: #aeb9d4;
}"""
assert old_root in data, 'pm root not found'
data = data.replace(old_root, new_root, 1)

# 2) 15 处硬编码 color 换令牌（逐处带上下文锚点，避免误替换 background/border）
repls = [
    ("  font-size: var(--hf-f-base);\n  font-weight: var(--hf-fw-semibold);\n  color: #ede0d4;\n  margin-bottom: var(--hf-s-md);",
     "  font-size: var(--hf-f-base);\n  font-weight: var(--hf-fw-semibold);\n  color: var(--pm-warm);\n  margin-bottom: var(--hf-s-md);"),
    (".pm-tier-badge.pm-tier-experimental {\n  background: rgba(255,193,7,0.12);\n  color: #ffc107;\n}",
     ".pm-tier-badge.pm-tier-experimental {\n  background: rgba(255,193,7,0.12);\n  color: var(--pm-experimental);\n}"),
    (".pm-sandbox-tier-badge.tier-L2 { background: rgba(127,209,167,0.16); color: #7fd1a7; }",
     ".pm-sandbox-tier-badge.tier-L2 { background: rgba(127,209,167,0.16); color: var(--pm-ok); }"),
    (".pm-sandbox-tier-badge.tier-L1 { background: rgba(232,184,122,0.16); color: #e8b87a; }",
     ".pm-sandbox-tier-badge.tier-L1 { background: rgba(232,184,122,0.16); color: var(--pm-warn); }"),
    (".pm-sandbox-tier-badge.tier-L0 { background: rgba(138,154,184,0.16); color: #aeb9d4; }",
     ".pm-sandbox-tier-badge.tier-L0 { background: rgba(138,154,184,0.16); color: var(--pm-cool); }"),
    (".pm-sandbox-state.on {\n  background: rgba(127,209,167,0.14);\n  color: #7fd1a7;\n}",
     ".pm-sandbox-state.on {\n  background: rgba(127,209,167,0.14);\n  color: var(--pm-ok);\n}"),
]
for old, new in repls:
    assert old in data, 'anchor not found: ' + old[:60]
    data = data.replace(old, new, 1)

# 3) 其余 #ede0d4 / #e87373 color 行（844/884/985/1065/1136/1162/1205/1262/1343/1404）
import re
def sub_color(m):
    return 'color: var(--pm-warm);' if m.group(1) == '#ede0d4' else 'color: var(--pm-danger);'
data, n = re.subn(r'color: (#ede0d4|#e87373);', sub_color, data)
print('generic color replacements:', n)

# 4) 文末追加浅底覆写块
tail_anchor = "</style>"
light_block = """
/* ---- 浅底适配（W2 第七批）----
   私有色板深底为浅色系设计，浅底卡（--bg-surface 翻转）上不可读：
   pm-tier-badge 实测 1.23、pm-sandbox-stat-num 1.23、pm-dep-badge 2.59、
   tier-L2 徽标 1.58、pm-doc-cell 1.80（探针 v4 浅底）。
   覆写为保色相深色版（badge 底为对应色 12~20% 叠加浅卡，均按实测底计算 ≥4.5）。
   值守恒：仅新增浅底覆写，深底态取值完全不变。 */
[data-bg="light"] .pm {
  --pm-warm: rgb(64, 50, 38);
  --pm-experimental: #7d5f00;
  --pm-danger: #a03030;
  --pm-ok: #1f6b4a;
  --pm-warn: #7d5a1c;
  --pm-cool: #3f5170;
}
</style>"""
assert data.rstrip().endswith('</style>')
data = data.replace(tail_anchor, light_block.lstrip('\n'), 1) if False else data
# 上面的 replace 会替换第一个 </style>，需替换最后一个：
idx = data.rfind('</style>')
data = data[:idx] + light_block.strip('\n') + '\n' + data[idx:]

if crlf:
    data = data.replace('\n', '\r\n')
open(f, 'wb').write(data.encode('utf-8'))
print(f, 'done, crlf =', crlf)
