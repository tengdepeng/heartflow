// 劳酬房纯展示映射函数：无依赖，可独立测试
export function fmt(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export function trendLabel(trend: string): string {
  const map: Record<string, string> = { rising: '上升', falling: '下降', stable: '稳定' }
  return map[trend] || trend
}

export function healthGradeLabel(grade: string): string {
  const map: Record<string, string> = { excellent: '优秀', good: '良好', fair: '一般', poor: '较差' }
  return map[grade] || grade
}
