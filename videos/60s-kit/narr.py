# Roger (ElevenLabs eleven_v4) one take -> split at line boundaries using word timestamps,
# re-space lines with equal extra gaps so the body is exactly TARGET seconds.
import json, re, numpy as np, soundfile as sf
TARGET = 58.0; LEAD = 0.12; TAIL = 0.55
a, sr = sf.read('assets/roger.wav'); a = a.astype(np.float32)
lines = json.load(open('roteiro.json'))
W = [[tuple(map(float, p.split())) for p in ln.split('|')] for ln in open('assets/eleven_words.txt').read().strip().split('\n')]
assert len(W) == len(lines)
for ln, w in zip(lines, W): assert len(ln['text'].split()) == len(w), (ln['id'], len(ln['text'].split()), len(w))
# each line keeps its own span plus a short margin (never past the midpoint of the pause), so unused takes between lines are dropped
M = .22
span = []
for k in range(len(W)):
    a0 = 0 if k == 0 else max(W[k][0][0] - M, (W[k - 1][-1][1] + W[k][0][0]) / 2)
    b0 = len(a) / sr if k == len(W) - 1 else min(W[k][-1][1] + M, (W[k][-1][1] + W[k + 1][0][0]) / 2)
    span.append((a0, b0))
speech = sum(b - c for c, b in span)
extra = (TARGET - LEAD - TAIL - speech) / (len(W) - 1); assert extra > 0, extra
out = [np.zeros(int(LEAD * sr), np.float32)]; t = LEAD; res = []
for k, ln in enumerate(lines):
    seg = a[int(span[k][0] * sr):int(span[k][1] * sr)].copy(); f = 400; seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)
    off = t - span[k][0]; hl = [h.lower() for h in ln['hl']]
    words = [{'w': re.sub(r'[.,:?!]', '', x), 'start': round(s + off, 3), 'end': round(e + off, 3)} for x, (s, e) in zip(ln['text'].split(), W[k])]
    for wd in words: wd['hl'] = wd['w'].lower() in hl
    res.append({'id': ln['id'], 'text': ln['text'], 'start': words[0]['start'], 'end': words[-1]['end'], 'words': words})
    out.append(seg); t += len(seg) / sr
    if k < len(lines) - 1: out.append(np.zeros(int(round(extra * sr)), np.float32)); t += round(extra * sr) / sr
n = int(round(TARGET * sr)); full = np.concatenate(out); full = np.pad(full, (0, max(0, n - len(full))))[:n]
sf.write('assets/narracao.wav', full, sr)
json.dump({'duration': TARGET, 'lines': res}, open('narracao.json', 'w'), ensure_ascii=False, indent=0)
for r in res: print(r['id'], r['start'], r['end'])
print('extra gap', round(extra, 3))
