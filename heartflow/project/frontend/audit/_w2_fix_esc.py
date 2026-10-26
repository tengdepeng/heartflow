import re
BS = b'\x08'      # 退格符（heredoc 转义事故产物）
REPL = b'\b'     # 目标：反斜杠 + b
for f in ['audit/probe_light_v4.mjs', 'audit/probe_deep_v4.mjs']:
    data = open(f, 'rb').read()
    n = data.replace(BS, REPL)
    bad = re.findall(rb'[\x00-\x08\x0b\x0c\x0e-\x1f]', n)
    open(f, 'wb').write(n)
    print(f, 'replaced:', data != n, 'ctrl remaining:', len(bad))
    for l in n.decode('utf-8').split('\n'):
        if 'hexRe =' in l:
            print('   ', repr(l))
