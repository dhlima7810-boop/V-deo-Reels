# Narração: ElevenLabs "Roger - Laid-Back, Casual, Resonant" (eleven_v4, pt-BR), uma tomada do roteiro inteiro
# (assets/eleven.mp3, 61.5 s). Acelera 6 % (atempo, sem mudar o tom), corta nas pausas entre as linhas,
# reespaça para o corpo dar 58.0 s exatos (+2 s zuum. = 60 s). Tempo das palavras: proporcional às sílabas
# dentro de cada trecho falado (as pausas internas medidas viram âncoras).
import json, re, subprocess, numpy as np, soundfile as sf
TARGET = 58.0; SR = 24000; LEAD = .2; TEMPO = 1.06; TAIL = .7
CUTS = [4.88, 11.5, 17.5, 22.8, 30.28, 34.28, 39.3, 44.48, 50.29, 54.47]   # pausas entre linhas na tomada original
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'assets/eleven.mp3', '-af', f'atempo={TEMPO}', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
a = np.frombuffer(raw, np.float32).copy(); total = len(a) / SR
lines = json.load(open('roteiro.json'))
def syl(w): return max(1, len(re.findall(r'[aeiouáéíóúâêôãõày]+', w.lower())))
bounds = [0] + [c / TEMPO for c in CUTS] + [total]
segs = []
for k in range(len(lines)):
    seg = a[int(bounds[k] * SR):int(bounds[k + 1] * SR)]
    idx = np.where(np.abs(seg) > .01)[0]; seg = seg[max(0, idx[0] - 200): idx[-1] + 900].copy()
    f = 200; seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f); segs.append(seg)
speech = sum(len(s) for s in segs) / SR
gap = (TARGET - LEAD - TAIL - speech) / (len(lines) - 1)
print(f'take {total:.2f}s  speech {speech:.2f}s  gap {gap:.3f}s'); assert gap >= .22
def runs(seg):  # spoken runs inside a line (split on internal pauses > .22 s)
    env = np.convolve(np.abs(seg) > .012, np.ones(240) / 240, 'same') > .02
    out, on, s0, quiet = [], False, 0, 0
    for i in range(0, len(env), 120):
        if env[i] and not on: on, s0 = True, i
        if not env[i] and on:
            quiet += 120
            if quiet > .22 * SR: out.append((s0, i - quiet)); on = False; quiet = 0
        elif env[i]: quiet = 0
    if on: out.append((s0, len(env)))
    return [(s / SR, e / SR) for s, e in out]
out = [np.zeros(int(LEAD * SR), np.float32)]; t = LEAD; res = []
for k, ln in enumerate(lines):
    seg = segs[k]; dur = len(seg) / SR; words = ln['text'].split()
    rs = runs(seg); chunks = re.split(r'(?<=[.:?])\s+', ln['text'])  # phrase chunks match internal pauses when counts agree
    if len(rs) != len(chunks): rs = [(rs[0][0], rs[-1][1])]; chunks = [ln['text']]
    wl = []
    for (r0, r1), ch in zip(rs, chunks):
        ws = ch.split(); w = [syl(x) + (.8 if re.search(r'[,]$', x) else 0) for x in ws]; tot = sum(w); cur = t + r0
        for word, ww in zip(ws, w):
            d = (r1 - r0) * ww / tot; c = re.sub(r'[.,:?]', '', word)
            wl.append({'w': c, 'start': round(cur, 3), 'end': round(cur + d, 3), 'hl': c.lower() in [h.lower() for h in ln['hl']]}); cur += d
    res.append({'id': ln['id'], 'text': ln['text'], 'start': wl[0]['start'], 'end': wl[-1]['end'], 'words': wl})
    out.append(seg); t += dur
    if k < len(lines) - 1: n = int(round(gap * SR)); out.append(np.zeros(n, np.float32)); t += n / SR
out.append(np.zeros(int(round((TARGET - t) * SR)), np.float32))
sf.write('assets/narracao.wav', np.concatenate(out), SR)
json.dump({'duration': TARGET, 'lines': res}, open('narracao.json', 'w'), ensure_ascii=False, indent=1)
for r in res: print(r['id'], r['start'], r['end'], len(r['words']))
