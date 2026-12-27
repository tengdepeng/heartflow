// ============================================================
// storageVersion 兼容入口
// ------------------------------------------------------------
// 老测试普遍只 mock `engine/storage` 门面，不提供 storageVersion 导出；
// 直接具名导入会在模块求值期抛错，整片视图测试假红。
// 这里从 core 读取真实 ref；core 被部分 mock 时回退到本地 ref，
// 保证「有就订阅、没有也不炸」。生产路径仍然拿到同一个 core ref。
// ============================================================

import { ref, type Ref } from 'vue'
import * as core from './core'

const fallback = ref(0)

export const storageVersion: Ref<number> =
  (core as { storageVersion?: Ref<number> }).storageVersion ?? fallback
