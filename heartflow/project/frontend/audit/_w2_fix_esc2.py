BS = bytes([8])
REPL = bytes([92, 98])   # \ b
for f in ['audit/probe_light_v4.mjs', 'audit/probe_deep_v4.mjs']:
    data = open(f, 'rb').read()
    cnt = data.count(BS)
    n = data.replace(BS, REPL)
    open(f, 'wb').write(n)
    chk = open(f, 'rb').read()
    print(f, 'count:', cnt, 'after has BS:', BS in chk, 'has REPL:', REPL in chk)
