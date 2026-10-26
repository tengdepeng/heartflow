// 开发期一次性脚本：用香港天文台官方 CSV 逐日校验 LUNAR_INFO 查表法。
// 运行：node .lunar-src/verify-lunar.mjs
import fs from 'node:fs'
import path from 'node:path'

const BASE = import.meta.dirname
const src = fs.readFileSync(path.join(BASE, 'calendar.js'), 'utf8')
const m = src.match(/lunarInfo\s*:\s*\[(.*?)\]/s)
const LUNAR_INFO = [...m[1].matchAll(/0x([0-9a-fA-F]+)/g)].map((x) => parseInt(x[1], 16))
console.log('LUNAR_INFO 项数:', LUNAR_INFO.length)

const leapMonth = (y) => LUNAR_INFO[y - 1900] & 0xf
const leapDays = (y) => (leapMonth(y) ? ((LUNAR_INFO[y - 1900] & 0x10000) ? 30 : 29) : 0)
const monthDays = (y, mth) => ((LUNAR_INFO[y - 1900] & (0x10000 >> mth)) ? 30 : 29)
const yearDays = (y) => {
  let sum = 348
  for (let i = 0x8000; i > 0x8; i >>= 1) sum += (LUNAR_INFO[y - 1900] & i) ? 1 : 0
  return sum + leapDays(y)
}

function daysBetween(y1, m1, d1, y2, m2, d2) {
  const toDays = (y, m, d) => Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(1900, 0, 1)) / 86400000)
  return toDays(y2, m2, d2) - toDays(y1, m1, d1)
}

function solar2lunar(y, m, d) {
  let offset = daysBetween(1900, 1, 31, y, m, d)
  let lYear = 1900
  let temp = 0
  for (; lYear < y && offset > 0; lYear++) {
    temp = yearDays(lYear)
    offset -= temp
  }
  if (offset < 0) { offset += temp; lYear-- }
  const leap = leapMonth(lYear)
  let isLeap = false
  let lMonth = 1
  for (; lMonth < 13 && offset > 0; lMonth++) {
    if (leap > 0 && lMonth === leap + 1 && isLeap === false) {
      lMonth--
      isLeap = true
      temp = leapDays(lYear)
    } else {
      temp = monthDays(lYear, lMonth)
    }
    if (isLeap === true && lMonth === leap + 1) isLeap = false
    offset -= temp
  }
  if (offset === 0 && leap > 0 && lMonth === leap + 1) {
    if (isLeap) isLeap = false
    else { isLeap = true; lMonth-- }
  }
  if (offset < 0) { offset += temp; lMonth-- }
  return { lYear, lMonth, lDay: offset + 1, isLeap }
}

/** HKO 的「农历月」字段：正月/十一月/十二月/闰四月 …；闰月前缀「闰」 */
function hkoMonthToIndex(label) {
  const isLeap = label.startsWith('闰')
  const t = isLeap ? label.slice(1) : label
  const map = { 正: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
    十: 10, 十一: 11, 十二: 12, 冬: 11, 腊: 12, 冬月: 11, 臘月: 12 }
  return { month: map[t], isLeap }
}

const NUM = ['日','一','二','三','四','五','六','七','八','九','十']
function cnDayName(d) {
  if (d === 10) return '初十'
  if (d === 20) return '二十'
  if (d === 30) return '三十'
  const tens = ['初','十','廿','卅'][Math.floor(d / 10)] || '初'
  const units = NUM[d % 10] || '十'
  return tens + units
}

let checked = 0
let fail = 0
const failures = []
for (const f of fs.readdirSync(BASE).filter((x) => /^hko_\d{4}\.csv$/.test(x))) {
  const year = Number(f.match(/\d{4}/)[0])
  const lines = fs.readFileSync(path.join(BASE, f), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/)
  for (const line of lines.slice(1)) {
    const parts = line.split(',')
    if (parts.length < 5) continue
    const [gd, , , lunarMonthLabel, lunarDayLabel] = parts
    // HKO 日期格式形如 1-Jan-24（另有 1-Jan-2024 变体）
    const MON = { Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12 }
    const gmatch = gd.match(/(\d+)-([A-Za-z]{3})-(\d{2,4})/)
    if (!gmatch) continue
    const dd = Number(gmatch[1])
    const mm = MON[gmatch[2]]
    const yy = gmatch[3].length === 2 ? 2000 + Number(gmatch[3]) : Number(gmatch[3])
    const r = solar2lunar(yy, mm, dd)
    const want = hkoMonthToIndex(lunarMonthLabel)
    const wantDay = Number(lunarDayLabel.replace(/[^\d]/g, '').slice(0, 2)) || lunarDayLabel
    checked++
    const CN_M = ['正','二','三','四','五','六','七','八','九','十','十一','十二']
    const wantLabel = (r.isLeap ? '闰' : '') + CN_M[r.lMonth - 1] + '月'
    const labelOk = lunarMonthLabel === wantLabel || lunarMonthLabel === (wantLabel === '十二月' ? '腊月' : wantLabel)
    const okMonth = labelOk
    const okDay = cnDayName(r.lDay) === lunarDayLabel
    if (!okMonth || !okDay) {
      fail++
      if (failures.length < 12) failures.push(`${gd}: 算得 ${r.isLeap ? '闰' : ''}${r.lMonth}月${cnDayName(r.lDay)} / HKO ${lunarMonthLabel}${lunarDayLabel}`)
    }
  }
}
console.log(`\n逐日校验: ${checked} 天，失败 ${fail} 天`)
if (failures.length) console.log(failures.join('\n'))

// 春节表交叉校验（rili15.com 2019-2035）
const SPRING = [[2019,2,5],[2020,1,25],[2021,2,12],[2022,2,1],[2023,1,22],[2024,2,10],[2025,1,29],[2026,2,17],[2027,2,6],[2028,1,26],[2029,2,13],[2030,2,3],[2031,1,23],[2032,2,11],[2033,1,31],[2034,2,19],[2035,2,8]]
let sfail = 0
console.log('\n春节（正月初一）校验:')
for (const [y, m, d] of SPRING) {
  const r = solar2lunar(y, m, d)
  const ok = r.lMonth === 1 && r.lDay === 1 && !r.isLeap
  if (!ok) { sfail++; console.log(`  ✗ ${y}-${m}-${d} → ${r.lMonth}月${cnDayName(r.lDay)}`) }
}
console.log(sfail === 0 ? `  ✓ ${SPRING.length} 个春节全部正确` : `  ✗ ${sfail} 个错误`)