// 7D 原型（reading-3d.html）从 Vue 主壳进入时的统一入口构造：
// - 显式素页入口传 plain: true；
// - 显式 3D 入口传 plain: false（无 WebGL 时 reading-3d 仍会强制降级为素页，plain=0 不能绕过）；
// - 院落里未显式指定时沿用用户在 3D 深房里保存的素页偏好 hf:longhall:plain-access。
export const LONGHALL_PLAIN_PREF_KEY = 'hf:longhall:plain-access'

export function readLonghallPlainPref(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(LONGHALL_PLAIN_PREF_KEY) === '1'
  } catch {
    return false
  }
}

export function buildReading3DHref(
  path = 'reading-3d.html',
  opts: { plain?: boolean; locationHref?: string } = {},
): string {
  const base = opts.locationHref
    ?? (typeof window !== 'undefined' ? window.location.href : 'http://localhost/')
  const url = new URL(path, base)
  if (opts.plain === true) url.searchParams.set('plain', '1')
  else if (opts.plain === false) url.searchParams.set('plain', '0')
  else if (readLonghallPlainPref()) url.searchParams.set('plain', '1')
  return url.href
}