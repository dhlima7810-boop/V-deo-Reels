# Troca só a fala 10 ("quase quarenta metros", que é o valor certo do altímetro naquele instante) dentro da narração já montada.
import json, numpy as np, soundfile as sf, subprocess
subprocess.run('ffmpeg -v error -y -i assets/roger_s10.mp3 -ar 44100 -ac 1 out/s10.wav', shell=True, check=True)
x, sr = sf.read('out/s10.wav'); v, vs = sf.read('assets/narracao.wav'); assert sr == vs, (sr, vs)
n = json.load(open('narracao.json')); l = next(q for q in n['lines'] if q['id'] == 's10'); prev, nxt = [q for q in n['lines'] if q['id'] in ('s9', 's11')]
on = np.where(np.abs(x) > .02 * np.abs(x).max())[0]; a, b = max(0, on[0] - int(.04 * sr)), min(len(x), on[-1] + int(.12 * sr)); x = x[a:b].copy(); d = len(x) / sr; print('dur', d, 'vaga', l['start'], l['end'])
i0, i1 = int((prev['end'] + .1) * sr), int((nxt['start'] - .1) * sr); old = v[i0:i1]; r = lambda y: np.sqrt((y[np.abs(y) > .02] ** 2).mean()); x *= r(old) / r(x)
f = int(.01 * sr); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
v[i0:i1] = 0; s = int(l['start'] * sr); v[s:s + len(x)] = x; sf.write('assets/narracao.wav', v, sr)
ws = [('Quase', 0, .32), ('quarenta', .4, .88), ('metros', .96, 1.72), ('A', 1.92, 2), ('praia', 2.08, 2.24), ('lá', 2.32, 2.4), ('embaixo', 2.48, 2.88), ('parece', 3, 3.2), ('maquete', 3.28, 4.1)]
off = l['start'] - a / sr
for w, (t, p, q) in zip(l['words'], ws): w['w'] = t; w['start'] = round(max(l['start'], off + p), 3); w['end'] = round(off + q, 3)
l['end'] = round(l['start'] + d, 3); l['text'] = 'Quase quarenta metros. A praia lá embaixo parece maquete.'; json.dump(n, open('narracao.json', 'w'), ensure_ascii=False, indent=1); print(l)
