import re, os

SRC = 'project/frontend/src'
TIERS = {100:'xs',150:'sm',200:'md',250:'lg',300:'xl',400:'2xl',600:'3xl'}
OFFSETS = {50:('xs',-50),120:('sm',-30),140:('sm',-10),160:('sm',10),180:('md',-20),
220:('lg',-30),240:('md',40),260:('lg',10),280:('xl',-20),320:('xl',20),350:('xl',50),
420:('2xl',20),450:('2xl',50),500:('2xl',100),550:('3xl',-50),700:('3xl',100),800:('3xl',200)}

def var_spans(text):
    spans=[]; re_var=re.compile(r'var\(')
    for m in re_var.finditer(text):
        depth=1; j=m.end()
        while j<len(text) and depth>0:
            if text[j]=='(':depth+=1
            elif text[j]==')':depth-=1
            j+=1
        if depth==0: spans.append((m.start(),j))
    return spans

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

def rewrite_value(text):
    spans=var_spans(text); out=''; last=0; hits=[]
    for a,b in spans:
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
files=[]
for root,dirs,fs_ in os.walk(SRC):
    dirs[:]=[d for d in dirs if d!='node_modules' and not d.startswith('.')]
    for f in fs_:
        if f.endswith(('.vue','.css')): files.append(os.path.join(root,f))

TM_RE=re.compile(r'(?:^|[;{\s])((?:-webkit-)?transition)\s*:\s*')
total=0; by_expr={}; samples=[]
for f in files:
    rel=os.path.relpath(f,SRC).replace(os.sep,'/')
    if rel in SKIP: continue
    text=open(f,encoding='utf8').read()
    is_vue=f.endswith('.vue')
    lines=text.split('\n'); in_style=False
    for i,line in enumerate(lines):
        if is_vue:
            if re.search(r'<style[^>]*>',line): in_style=True; continue
            if re.search(r'</style>',line): in_style=False; continue
        elif not f.endswith('.css'): continue
        m=TM_RE.search(line)
        if not m: continue
        vs=m.end(); value=line[vs:]
        if not in_style and is_vue:
            js=re.match(r"\s*(['\"])([^'\"\n]*)\1",value)
            if js:
                _,hits=rewrite_value(js.group(2))
                for h in hits:
                    total+=1; by_expr[h[1]]=by_expr.get(h[1],0)+1
                    if len(samples)<14: samples.append((rel,i+1,line.strip()[:110]))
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
            total+=1; by_expr[h[1]]=by_expr.get(h[1],0)+1
            if len(samples)<14: samples.append((rel,i+1,line.strip()[:110]))

print('total: %d' % total)
print('by expr:')
for k,v in sorted(by_expr.items(),key=lambda x:-x[1]): print('  %s x%d' % (k,v))
print('samples:')
for s in samples: print('  %s:%d  %s' % s)
