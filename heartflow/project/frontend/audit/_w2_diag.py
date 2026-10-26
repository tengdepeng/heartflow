BS = b'\x08'
print('BS repr:', repr(BS), 'len:', len(BS), 'bytes:', list(BS))
data = open('audit/probe_light_v4.mjs', 'rb').read()
i = data.find(b'hexRe')
seg = data[i:i+50]
print('file seg:', list(seg))
print('has 0x08:', b'\x08' in data)
