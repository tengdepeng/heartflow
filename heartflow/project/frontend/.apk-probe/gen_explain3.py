# -*- coding: utf-8 -*-
"""按 key 结构重新分离 explain-data.ts 的胎神表与神煞表。

原生成器用「正则粗匹配」分类，导致 312 条神煞名被塞进 TAISHEN_EXPLAIN。
本脚本改用**结构化拼 key**来精确识别胎神条目（位置 + 内/外 + 方位）。
"""
import io
import re
import json

data = json.loads(io.open('.apk-probe/explain_all.json', encoding='utf-8').read())

LOCS = ['占大门', '厨灶厕', '房床厕', '房床栖', '房床炉', '房床碓', '房床门',
        '碓磨厕', '碓磨床', '碓磨栖', '碓磨炉', '碓磨门',
        '仓库厕', '仓库床', '仓库栖', '仓库炉', '仓库碓', '仓库门',
        '占房床', '占碓磨', '占门厕', '占门床', '占门炉', '占门碓',
        '厨灶床', '厨灶栖', '厨灶炉', '厨灶碓', '厨灶门', '门鸡栖']
DIRS = ['东北', '正东', '东南', '正南', '西南', '正西', '西北', '正北',
        '东', '南', '西', '北']
INNERS = ['外', '房内', '门内', '内']

taishen = []
for loc in LOCS:
    for inner in INNERS:
        for d in DIRS:
            k = loc + inner + d
            if k in data:
                taishen.append(k)
print('胎神条目（结构化匹配）:', len(taishen))
print('样例:', taishen[:6])

BUIJIAN_DAY = set(['建日', '除日', '满日', '平日', '定日', '执日',
                   '破日', '危日', '成日', '收日', '开日', '闭日'])
GODS = set(['青龙', '明堂', '天刑', '朱雀', '金匮', '天德',
            '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈'])
NAYIN = set(['海中金', '炉中火', '大林木', '路旁土', '剑锋金', '山头火',
             '涧下水', '城头土', '白蜡金', '杨柳木', '泉中水', '屋上土',
             '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木',
             '壁上土', '金箔金', '覆灯火', '天河水', '大驿土', '钗钏金',
             '桑柘木', '大溪水', '沙中土', '天上火', '石榴木', '大海水'])
S28 = re.compile(r'(' + '|'.join([
    '角木蛟', '亢金龙', '氐土貉', '房日兔', '心月狐', '尾火虎', '箕水豹',
    '斗木獬', '牛金牛', '女土蝠', '虚日鼠', '危月燕', '室火猪', '壁水貐',
    '奎木狼', '娄金狗', '胃土雉', '昴日鸡', '毕月乌', '觜火猴', '参水猿',
    '井木犴', '鬼金羊', '柳土獐', '星日马', '张月鹿', '翼火蛇', '轸水蚓',
]) + ')宿星$')
PENGZU = re.compile(r'^[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]不')

shensha = []
for k, v in data.items():
    if k in taishen or k in BUIJIAN_DAY or k in GODS or k in NAYIN:
        continue
    if S28.match(k) or PENGZU.match(k):
        continue
    # 以位置名开头的一律归胎神（即使尾串未精确匹配）
    if any(k.startswith(loc) for loc in LOCS):
        continue
    if v and (v.startswith('宜') or v.startswith('忌') or v.startswith('不宜')):
        continue
    shensha.append(k)
print('神煞条目:', len(shensha))


def esc(v):
    s = (v or '').replace('\\', '\\\\').replace("'", "\\'")
    return s.replace('\n', ' ').replace('\r', '').strip()


head = io.open('src/modules/almanac/explain-data.head.ts', encoding='utf-8').read()

out = [head.rstrip('\n')]

out.append('')
out.append('/**')
out.append(' * 胎神方位（本地静态表 · 零联网）')
out.append(' *')
out.append(' * ⚠️ 数据来源与性质：整理自第三方 App「万年日历」')
out.append(' *    (package wnl.cn.chuantong, v2.0.00) 的 assets/CalendarDB.db')
out.append(' *    → tb_almanac_explain 表。为**民俗口径的转述**，非古籍原文，')
out.append(' *    不同地区说法不一。仅作「传统说法是什么」的呈现，不作判断依据。')
out.append(' *')
out.append(' * key 结构：`<所在位置><内|外><方位>`，')
out.append(' *   如「厨灶厕房内南」= 厨房与厕所之内的南面。')
out.append(' * 胎神按日干支 60 日轮转，本表覆盖 %d 条方位组合。' % len(taishen))
out.append(' */')
out.append('export const TAISHEN_EXPLAIN: Record<string, string> = {')
for k in sorted(taishen):
    out.append("  '%s': '%s'," % (k, esc(data.get(k))))
out.append('}')
out.append('')
out.append('/**')
out.append(' * 神煞释义（本地静态表 · 零联网）')
out.append(' *')
out.append(' * ⚠️ 同上：民俗口径转述，非古籍原文。仅作呈现，不作判断依据。')
out.append(' *')
out.append(' * 范围：建星/三合/六合/三阴/孤辰/九空/七符/五墓/五富/五离/了戾/')
out.append(' * 月破/月厌/驿马/天喜/天医/月德/时德/天赦/四击/杨公忌 等 %d 条。' % len(shensha))
out.append(' */')
out.append('export const SHENSHA_EXPLAIN: Record<string, string> = {')
for k in sorted(shensha):
    out.append("  '%s': '%s'," % (k.replace("'", "\\'"), esc(data.get(k))))
out.append('}')
out.append('')
out.append('/** 二十八宿（按宿序排列，索引 0 = 角木蛟） */')
out.append('export const TWENTY_EIGHT_MANSIONS: readonly string[] = [')
S28LIST = ['角木蛟', '亢金龙', '氐土貉', '房日兔', '心月狐', '尾火虎', '箕水豹',
           '斗木獬', '牛金牛', '女土蝠', '虚日鼠', '危月燕', '室火猪', '壁水貐',
           '奎木狼', '娄金狗', '胃土雉', '昴日鸡', '毕月乌', '觜火猴', '参水猿',
           '井木犴', '鬼金羊', '柳土獐', '星日马', '张月鹿', '翼火蛇', '轸水蚓']
out.append('  ' + ', '.join("'%s'" % s for s in S28LIST) + ',')
out.append(']')
out.append('')
out.append("/** 三垣（与二十八宿合称三垣二十八宿） */")
out.append("export const THREE_ENCLOSURES: readonly string[] = ['紫微垣', '太微垣', '天市垣']")

io.open('src/modules/almanac/explain-data.ts', 'w', encoding='utf-8', newline='').write('\n'.join(out))
print('explain-data.ts 已重生成')