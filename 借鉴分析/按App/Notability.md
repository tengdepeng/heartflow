# Notability（手写笔记）

> **所属大类**：第2类 · 笔记 / 写作 / 知识沉淀
> **对应房间**：模块九·思绪书房 / 模块三十三·书签与入口架
> **宪法兼容**：手写与录音同步本地化；拒绝云同步。

## 核心功能
iPad 手写笔记应用，支持手写、录音同步、PDF 标注与多笔记管理，以「录音 + 手写回放」著称。

## 抄作业借鉴点
1. 手写笔迹 —— 思绪书房「手写模式」
2. 录音同步回放 —— 笔记与音频时间轴绑定
3. PDF 标注 —— 书签入口架「PDF 标注」

## 落地要点（对应房间）
- **模块九·思绪书房**：手写模式、录音同步回放（笔记 + 音频时间轴）。
- **模块三十三·书签与入口架**：PDF 标注。


## Heartflow 回流

本 App 的借鉴点已被 Heartflow 落地为 K19，明细见 `借鉴分析/借鉴落地台账.md`：

- `K19` 录音文字打点与回放同步高亮 → modules/audio-note/mark-sync.ts + components/AudioNotePanel.vue（复用 AudioMark.label 附文字、timeupdate 同步高亮；不做实时语音转写，Web Speech API 出网）（已上盘）
- `K28` 录音文字打点 → 笔记草稿出口 → modules/audio-note/mark-sync.ts + components/AudioNotePanel.vue（已上盘）
