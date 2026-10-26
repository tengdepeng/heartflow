import json, io, os, sys

d = json.load(io.open('audit/_empty2.json', encoding='utf-8'))
targets = set(sys.argv[1:])
for it in d['items']:
    base = os.path.basename(it['file'].replace('\\', '/'))
    if not targets or base in targets:
        print(base, 'L' + str(it['line']), it['kind'], '|', it['snippet'][:100])
