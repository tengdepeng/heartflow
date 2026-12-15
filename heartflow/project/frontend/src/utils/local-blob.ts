// 本地资源读取的唯一出口（宪法第 1 条 · 本地私有）。
//
// 界面上所有图片 blob 都来自本地画布（canvas.toDataURL）、本地文件或 IndexedDB，
// 形态只允许 data: / blob: 两种同源内联地址。把 fetch 收敛到这一处，好处是：
//   1. 调用方不再各自 fetch(url)，无法顺手传入 http(s) 外联地址；
//   2. 宪法合规扫描（第1条：无未声明网络请求）只需对这一个文件做白名单声明，
//      不必给每个调用点开豁免；
//   3. 前置校验是硬前置（fail-closed）——非 data:/blob: 直接抛错，不存在静默外联。

/** 是否本地内联资源（data: / blob:） */
export function isLocalObjectUrl(url: unknown): boolean {
  return typeof url === 'string' && /^(data|blob):/i.test(url)
}

/**
 * 读取本地内联资源为 Blob。
 * @throws 传入非 data:/blob: 地址时抛错（拒绝外联），读取失败时抛错。
 */
export async function readLocalBlob(url: string): Promise<Blob> {
  if (!isLocalObjectUrl(url)) {
    throw new Error('readLocalBlob 只接受本地 data:/blob: 资源，拒绝外部地址')
  }
  const res = await fetch(url)
  if (!res.ok) throw new Error(`读取本地资源失败（${res.status}）`)
  return res.blob()
}