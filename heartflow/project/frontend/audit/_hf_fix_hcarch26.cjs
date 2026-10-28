/**
 * W2 第26批：HealthArchivePanel.vue 卡片翻浅 + 卡内文字双主题收口
 *
 * 根因：.bw 树的 --card-bg: var(--card-bg) 自引用 → guaranteed-invalid
 *       ⇒ .hcarch 的 var(--card-bg, rgba(15,13,20,0.6)) 恒用 fallback 深色半透明
 *       ⇒ 浅底下叠浅页面(247,246,242) 合成中灰块 rgb(107,105,107)
 *       ⇒ 卡内文字（深墨/弱化/写死亮色）全面崩（暗字在中灰上无解：需 L>=0.841）
 *
 * 对策（深底 base 零改动，全部限定 [data-bg="light"]）：
 *   ① 卡片翻浅（与 design-tokens 浅底 --card-bg 同值 0.65，与全站卡片一致）
 *   ② hcarch-sub 紫 0.45 → --accent-text 强调文字通道（深底 1.88 亦不达标，必须修 base）
 *   ③ hcarch-empty alpha 0.5 → 0.72（深底实测 4.45 临界不达标，双主题都修）
 *   ④ 卡内低 alpha 弱化文字（<0.72）浅底提至 0.72
 *   ⑤ 写死亮色（#b9d8b0 / #d8b89a）浅底翻深（卡片翻浅后亮色压浅卡必崩）
 *   ⑥ 深色遮罩圆（.hcarch-overall::before）内文字字面亮化（深圆内深墨必崩）
 */
const fs = require('fs');

const FILE = 'src/components/HealthArchivePanel.vue';
let src = fs.readFileSync(FILE, 'utf8');
const hits = [];

function replaceOnce(from, to, tag) {
  if (!src.includes(from)) {
    hits.push('MISS  ' + tag);
    return;
  }
  src = src.replace(from, to);
  hits.push('OK    ' + tag);
}

// ② hcarch-sub: 紫 0.45 → 强调文字通道（随用户强调色联动，符合超级自定义）
replaceOnce(
  '.hcarch-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.45); }',
  '.hcarch-sub { font-size: var(--hf-f-xs); color: var(--accent-text, rgba(var(--accent-rgb), 0.85)); }',
  'hcarch-sub -> --accent-text'
);

// ③ hcarch-empty: 0.5 → 0.72（深底 4.45 不达标，双主题都提升）
replaceOnce(
  '.hcarch-empty { font-size: var(--hf-f-xs); line-height: 1.7; color: rgba(var(--hf-ink-azure-226-232-240-rgb), 0.5); }',
  '.hcarch-empty { font-size: var(--hf-f-xs); line-height: 1.7; color: rgba(var(--hf-ink-azure-226-232-240-rgb), 0.72); }',
  'hcarch-empty alpha 0.5 -> 0.72'
);

// ①④⑤⑥ 浅底块（必须落在 </style> 之内，否则编译丢弃）
const LIGHT_BLOCK = `
/* W2 第26批：.hcarch 卡片在浅底被 .bw 的 --card-bg 自引用架空 → 恒用 base fallback
   rgba(15,13,20,0.6)（深色半透明）叠浅底页面 → 合成中灰块 rgb(107,105,107)，
   卡内文字全面崩；中灰块上暗字无解（需近白 L>=0.841 才达 4.5），故翻卡片底色。
   深底 base 逐字节零改动，以下全部限定 [data-bg="light"]。 */
[data-bg="light"] .hcarch {
  background: rgba(255, 255, 255, 0.65);
}
[data-bg="light"] .hcarch-date,
[data-bg="light"] .hcarch-dim-label,
[data-bg="light"] .hcarch-weak-title,
[data-bg="light"] .hcarch-moods-title,
[data-bg="light"] .hcarch-mood-name,
[data-bg="light"] .hcarch-mood-organ,
[data-bg="light"] .hcarch-mood-count,
[data-bg="light"] .hcarch-advice li,
[data-bg="light"] .hcarch-history summary,
[data-bg="light"] .hcarch-history-date {
  color: rgba(var(--hf-ink-azure-226-232-240-rgb), 0.72);
}
[data-bg="light"] .hcarch-gen { color: #3e5c33; }
[data-bg="light"] .hcarch-weak-chip { color: #6b5014; }
[data-bg="light"] .hcarch-advice li.high b { color: #6b5014; }
[data-bg="light"] .hcarch-overall-label { color: rgba(226, 232, 240, 0.75); }
</style>`;

replaceOnce('</style>', LIGHT_BLOCK, 'insert light block before </style>');

fs.writeFileSync(FILE, src);
console.log(hits.join('\n'));
