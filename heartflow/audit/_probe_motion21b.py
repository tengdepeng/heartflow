import re, os

SRC = 'project/frontend/src'
TIERS = {100:'xs',150:'sm',200:'md',250:'lg',300:'xl',400:'2xl',600:'3xl'}
OFFSETS = {50:('xs',-50),120:('sm',-30),140:('sm',-10),160:('sm',10),180:('md',-20),
220:('lg',-30),240:('md',40),260:('lg',10),280:('xl',-20),320:('xl',20),350:('xl',50),
420:('2xl',20),450:('2xl',50),500:('2xl',100),550:('3xl',-50),700:('3xl',100),800:('3xl',200)}

DUR_RE=re.compile(r'(-?\d*\.?\d+)(ms|s)\b')
def to_ms(num,unit):
    n=float(num)
    return round(n*1000) if unit=='s' else round(n)

def map_ms(ms):
    if ms>=1000: return None
    if ms in TIERS: return 'var(--hf-motion-%s)' % TIERS[ms]
    if ms in OFFSETS:
        k,d=OFFSETS[ms]; sign=' - ' if d<0 else ' + '
        return 'calc(var(--hf-motion-%s)%s%dms)' % (k,sign,abs(d))
    return None

def spans_of(text, opener, closer):
    """bracket-aware spans of opener..closer; ALL parens balanced (var(...) too)."""
    spans=[]; i=0
    while True:
        s=text.find(opener,i)
        if s<0: break
        depth=1; j=s+len(opener)
        while j<len(text) and depth>0:
            c=text[j]
            if c=='(' or c=='[': depth+=1; j+=1
            elif c==')' or c==']': depth-=1; j+=1
            else: j+=1
        if depth==0: spans.append((s,j))
        else: break
        i=j
    return spans

def protected_calc_spans(text):
    """calc(...) spans that contain var(  -> hand-written/prior-wave compositions."""
    out=[]
    for a,b in spans_of(text,'calc(',')'):
        if 'var(' in text[a:b]: out.append((a,b))
    return out

def var_spans(text):
    return spans_of(text,'var(',')')

def rewrite_value(text):
    """returns (new_text, hits). Protects var(...) spans AND calc(...)-with-var spans."""
    prot=[]
    for a,b in var_spans(text): prot.append((a,b))
    for a,b in protected_calc_spans(text): prot.append((a,b))
    prot.sort()
    # merge overlaps
    merged=[]
    for a,b in prot:
        if merged and a<=merged[-1][1]: merged[-1]=(merged[-1][0],max(merged[-1][1],b))
        else: merged.append((a,b))
    out=''; last=0; hits=[]
    for a,b in merged:
        chunk=text[last:a]; cl=0; co=''
        for m in DUR_RE.finditer(chunk):
            ms=to_ms(m.group(1),m.group(2)); expr=map_ms(ms)
            if expr is None: continue
            co+=chunk[cl:m.start()]+expr; cl=m.end(); hits.append((m.group(0),expr))
        out+=co+chunk[cl:]+text[a:b]; last=b
    tail=text[last:]; cl=0; to=''
    for m in DUR_RE.finditer(tail):
        ms=to_ms(m.group(1),m.group(2)); expr=map_ms(ms)
        if expr is None: continue
        to+=tail[cl:m.start()]+expr; cl=m.end(); hits.append((m.group(0),expr))
    return to+tail[cl:], hits

SKIP={'views/SeasonalRituals.vue','components/ClauseEditorPanel.vue','components/Astrolabe.vue','components/CrystalDetail.vue'}
def all_files():
    files=[]
    for root,dirs,fs_ in os.walk(SRC):
        dirs[:]=[d for d in dirs if d!='node_modules' and not d.startswith('.')]
        for f in fs_:
            if f.endswith(('.vue','.css','.ts')): files.append(os.path.join(root,f))
    return files

TM_RE=re.compile(r'(?:^|[;{\s])((?:-webkit-)?transition)\s*:\s*')
TD_RE=re.compile(r'(?:^|[;{\s])((?:-webkit-)?transition-(?:duration|delay))\s*:\s*')
AN_RE=re.compile(r'(?:^|[;{\s])((?:-webkit-)?animation)\s*:\s*')
AD_RE=re.compile(r'(?:^|[;{\s])((?:-webkit-)?animation-(?:duration|delay))\s*:\s*')

def scan(pattern, label):
    total=0; by_expr={}; samples=[]; files_hit=set()
    for f in all_files():
        rel=os.path.relpath(f,SRC).replace(os.sep,'/')
        if rel in SKIP: continue
        if not f.endswith(('.vue','.css')): continue
        text=open(f,encoding='utf8').read()
        is_vue=f.endswith('.vue')
        lines=text.split('\n'); in_style=False
        for i,line in enumerate(lines):
            if is_vue:
                if re.search(r'<style[^>]*>',line): in_style=True; continue
                if re.search(r'</style>',line): in_style=False; continue
            elif not f.endswith('.css'): continue
            m=pattern.search(line)
            if not m: continue
            vs=m.end(); value=line[vs:]
            if not in_style and is_vue:
                js=re.match(r"\s*(['\"])([^'\"\n]*)\1",value)
                if js:
                    _,hits=rewrite_value(js.group(2))
                    for h in hits:
                        total+=1; by_expr[h[1]]=by_expr.get(h[1],0)+1; files_hit.add(rel)
                        if len(samples)<8: samples.append((rel,i+1,line.strip()[:100]))
                    continue
                continue
            decl=value
            if ';' not in decl:
                for j in range(i+1,min(i+9,len(lines))):
                    decl+='\n'+lines[j]
                    if ';' in lines[j]: break
            semi=decl.find(';'); vp=decl[:semi] if semi>=0 else decl
            _,hits=rewrite_value(vp)
            for h in hits:
                total+=1; by_expr[h[1]]=by_expr.get(h[1],0)+1; files_hit.add(rel)
                if len(samples)<8: samples.append((rel,i+1,line.strip()[:100]))
    print('=== %s: %d hits / %d files ===' % (label,total,len(files_hit)))
    for k,v in sorted(by_expr.items(),key=lambda x:-x[1]): print('   %s x%d' % (k,v))
    for s in samples: print('   %s:%d  %s' % s)

def scan_ts():
    total=0; samples=[]
    for f in all_files():
        if not f.endswith('.ts'): continue
        rel=os.path.relpath(f,SRC).replace(os.sep,'/')
        text=open(f,encoding='utf8').read()
        for m in re.finditer(r"transition[^'\"]*['\"]([^'\"]*)['\"]", text):
            inner=m.group(1)
            _,hits=rewrite_value(inner)
            if hits:
                total+=len(hits)
                if len(samples)<10: samples.append((rel,inner[:90]))
    print('=== .ts transition strings: %d hits ===' % total)
    for s in samples: print('   %s  %s' % s)

scan(TM_RE,'transition shorthand (protected)')
scan(TD_RE,'transition-duration/delay long form')
scan(AN_RE,'animation shorthand')
scan(AD_RE,'animation-duration/delay long form')
scan_ts()
