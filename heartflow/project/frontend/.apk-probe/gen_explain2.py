# -*- coding: utf-8 -*-
"""生成神煞释义数据表（shensha-data.ts）。"""
import json, io, re

data = json.load(io.open('.apk-probe/explain_all.json', encoding='utf-8'))

GODS = ['青龙','明堂','天刑','朱雀','金匮','天德','白虎','玉堂','天牢','玄武','司命','勾陈']
NAYIN = ['海中金','炉中火','大林木','路旁土','剑锋金','山头火','涧下水','城头土','白蜡金','杨柳木',
 '泉中水','屋上土','霹雳火','松柏木','长流水','沙中金','山下火','平地木','壁上土','金箔金',
 '覆灯火','天河水','大驿土','钗钏金','桑柘木','大溪水','沙中土','天上火','石榴木','大海水']
S28 = ['角木蛟','亢金龙','氐土貉','房日兔','心月狐','尾火虎','箕水豹','斗木獬','牛金牛','女土蝠',
 '虚日鼠','危月燕','室火猪','壁水貐','奎木狼','娄金狗','胃土雉','昴日鸡','毕月乌','觜火猴',
 '参水猿','井木犴','鬼金羊','柳土獐','星日马','张月鹿','翼火蛇','轸水蚓']
BUILD = ['建','除','满','平','定','执','破','危','成','收','开','闭']
TAISHEN = [k for k in data if re.match(
    r'(仓库|厨灶|占门|占房|占碓|碓磨|房床|门鸡|门床|门炉|门厕|门碓|占大门|厨灶厕|房床厕|碓磨厕|'
    r'碓磨床|碓磨栖|碓磨炉|碓磨门|房床栖|房床炉|房床碓|房床门)(外|房内|门内)', k)]
PENGZU = [k for k in data if re.match(r'^[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]不', k)]

excluded = set(GODS) | set(NAYIN) | set(S28) | set(BUILD) | set(TAISHEN) | set(PENGZU)
SHENSHA = sorted(k for k in data
                 if k not in excluded
                 and (data.get(k) or '').strip()
                 and not k.endswith('宿星'))

# 值日空亡相关（藏头/值日）
KONGWANG = [k for k in SHENSHA if k in ('七符', '七鸟', '六蛇', '八龙', '八专', '九坎', '九焦', '九空', '九虎')]


def ts(v):
    s = (v or '').replace('\r', '').replace('\n', ' ').strip()
    return s.replace('\\', '\\\\').replace("'", "\\'")


def emit_dict(out, name, doc, keys, lookup):
    out.append('/** %s */' % doc)
    out.append('export const %s: Record<string, string> = {' % name)
    for k in keys:
        out.append("  '%s': '%s'," % (k, ts(lookup(k))))
    out.append('}\n')


out = []
out.append('''// ============================================================
// 黄历释义数据（本地静态表 · 零联网）
//
// 数据来源与性质（必须如实标注，不得当权威考据）：
//   本表整理自第三方 App「万年日历」(package wnl.cn.chuantong, v2.0.00) 的
//   assets/CalendarDB.db -> tb_almanac_explain 表，为**民俗口径的转述**，
//   非古籍原文，不同流派/地区说法不一。仅作「传统说法是什么」的呈现，
//   不作为判断依据（宪法第 3 条：只呈现，不评判）。
//
// 分层：
//   建除十二值(12) · 黄黑道十二神(12) · 纳音(30) · 二十八宿星名与星诀(28)
//   彭祖百忌(22) · 胎神方位(23) · 神煞杂项(%d)
// ============================================================
''' % len(SHENSHA))

emit_dict(out, 'BUILDING_EXPLAIN', '建除十二值释义（key：建/除/满/平/定/执/破/危/成/收/开/闭）',
         BUILD, lambda b: data.get(b + '日', ''))
emit_dict(out, 'GOD_EXPLAIN', '黄黑道十二神释义', GODS, lambda g: data.get(g, ''))
emit_dict(out, 'NAYIN_EXPLAIN', '纳音释义（30 组，传统命理口诀式转述）', NAYIN, lambda n: data.get(n, ''))
emit_dict(out, 'MANSION_VERSE', '二十八宿星诀（各宿七言口诀，传统星占文本）', S28,
          lambda s: data.get(s + '宿星', ''))
emit_dict(out, 'PENGZU_HAIJI', '彭祖百忌（按日干支，key 形如「甲不开仓财物耗散」）',
         sorted(PENGZU), lambda k: data.get(k, ''))
emit_dict(out, 'TAISHEN_EXPLAIN', '胎神方位释义', sorted(TAISHEN), lambda k: data.get(k, ''))
emit_dict(out, 'SHENSHA_EXPLAIN', '神煞释义（含三合/六合/月破/月厌/空亡/九星等各类神煞）',
         SHENSHA, lambda k: data.get(k, ''))

out.append('/** 二十八宿（按宿序排列，索引 0 = 角木蛟） */')
out.append('export const TWENTY_EIGHT_MANSIONS: readonly string[] = [')
out.append('  ' + ', '.join("'%s'" % s for s in S28) + ',')
out.append(']\n')

out.append('/** 三垣（紫微垣 / 太微垣 / 天市垣，与二十八宿合称「三垣二十八宿」） */')
out.append("export const THREE_ENCLOSURES: readonly string[] = ['紫微垣', '太微垣', '天市垣']")

body = '\n'.join(out)
io.open('src/modules/almanac/explain-data.ts', 'w', encoding='utf-8', newline='').write(body)
print('生成 explain-data.ts: %d 字符' % len(body))
print('建除%d · 十二神%d · 纳音%d · 二十八宿%d · 彭祖%d · 胎神%d · 神煞%d'
      % (len(BUILD), len(GODS), len(NAYIN), len(S28), len(PENGZU), len(TAISHEN), len(SHENSHA)))
print('空亡相关:', KONGWANG)
print('神煞样例:', SHENSHA[:18])