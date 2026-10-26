import re, sys

def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def lum(rgb):
    r, g, b = [lin(x) for x in rgb]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b

def ratio(fg, bg):
    a, b = lum(fg) + 0.05, lum(bg) + 0.05
    return round(max(a, b) / min(a, b), 2)

# 待建/待调通道： 名称 -> (深底值, 候选浅底值, [(标签, 目标底)])
CH = {
    'azure-220-228-240': ((220, 228, 240), [(27, 36, 54)], [
        ('lt-stat-num', (144, 145, 148)),
        ('pd-stat-num', (237, 235, 230)),
        ('lt-panel-title', (245, 243, 238)),
    ]),
    'azure-138-151-173': ((138, 151, 173), [(31, 39, 52)], [
        ('lt-stat-label', (144, 145, 148)),
        ('pd-stat-label', (237, 235, 230)),
        ('lt-block-label', (245, 243, 238)),
    ]),
    'azure-122-135-156': ((122, 135, 156), [(74, 84, 100)], [
        ('pd-hint', (245, 243, 239)),
        ('lt-hint', (245, 243, 238)),
    ]),
    'moss-201-214-184': ((201, 214, 184), [(63, 74, 48)], [
        ('ost-stat-num', (211, 211, 208)),
        ('os-stat-num', (254, 254, 253)),
    ]),
    'warm-216-204-184': ((216, 204, 184), [(90, 79, 63)], [
        ('ahp-block-title', (245, 243, 238)),
    ]),
    'warm-232-236-228': ((232, 236, 228), [(47, 51, 44)], [
        ('bop-stat-num', (244, 243, 242)),
        ('bop-rule-name', (254, 254, 253)),
    ]),
    # 已有通道，浅底值待核验/调深
    'moss-138-154-122(既有)': ((138, 154, 122), [(51, 55, 47)], [
        ('vhp-stat-num', (154, 155, 151)),
        ('opp-planet-chip', (254, 254, 253)),
        ('bop-suggest-sev', (231, 234, 227)),
    ]),
    'warm-196-106-90(既有)': ((196, 106, 90), [(128, 58, 46)], [
        ('bop-btn', (254, 254, 253)),
    ]),
}

print(f"{'通道':<28}{'浅底值':<18}{'目标':<20}{'深底ratio':>10}{'浅底ratio':>10}  判定")
for name, (dark, cands, targets) in CH.items():
    for cand in cands:
        for tname, bg in targets:
            rd = ratio(dark, bg)
            rl = ratio(cand, bg)
            ok = 'OK' if rl >= 4.5 else ('薄' if rl >= 4.4 else 'FAIL')
            print(f"{name:<28}{str(cand):<18}{tname:<20}{rd:>10}{rl:>10}  {ok}")
        print()
