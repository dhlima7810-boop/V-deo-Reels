# ElevenLabs take (Roger, eleven_v4, pt-BR) of the whole script -> assets/narracao.wav + narracao.json
# No per-word timestamps in this take: words are timed by syllable weight inside each line (cuts measured on pauses).
import json, re, subprocess, numpy as np, soundfile as sf
TARGET = 58.0; sr = 44100; LEAD = .2
CUTS = [4.94, 9.65, 14.14, 18.5, 23.35, 27.2, 32.16, 36.95, 40.96, 46.45, 49.72]
lines = json.load(open('roteiro.json'))
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'assets/eleven.mp3', '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True, check=True).stdout
a = np.frombuffer(raw, np.float32).copy(); total = len(a) / sr
def syl(w): return max(1, len(re.findall(r'[aeiouáéíóúâêôãõà]+', w.lower())))
cuts = [0.0] + CUTS + [total]
extra = (TARGET - LEAD - total - .5) / (len(lines) - 1)
print('take', round(total, 2), 'extra gap', round(extra, 3)); assert extra >= 0
out = [np.zeros(int(LEAD * sr), np.float32)]; res = []; off = LEAD
for i, ln in enumerate(lines):
    seg = a[int(cuts[i] * sr): int(cuts[i + 1] * sr)]
    e = np.abs(seg); idx = np.where(e > .012)[0]; s0, s1 = idx[0] / sr, idx[-1] / sr   # speech extent inside the segment
    words = ln['text'].split(); w = [syl(x) + (1.1 if re.search(r'[.,:?]$', x) else 0) for x in words]; tot = sum(w)
    cur = off + s0; wl = []; span = s1 - s0
    for word, ww in zip(words, w):
        d = span * ww / tot; c = re.sub(r'[.,:?]', '', word)
        wl.append({'w': c, 'start': round(cur, 3), 'end': round(cur + d, 3), 'hl': c.lower() in [h.lower() for h in ln['hl']]}); cur += d
    res.append({'id': ln['id'], 'text': ln['text'], 'start': wl[0]['start'], 'end': wl[-1]['end'], 'words': wl})
    out.append(seg); off += len(seg) / sr
    if i < len(lines) - 1: out.append(np.zeros(int(extra * sr), np.float32)); off += int(extra * sr) / sr
pad = TARGET - off; out.append(np.zeros(int(round(pad * sr)), np.float32))
sf.write('assets/narracao.wav', np.concatenate(out), sr)
json.dump({'duration': TARGET, 'lines': res}, open('narracao.json', 'w'), ensure_ascii=False, indent=1)
for r in res: print(r['id'], r['start'], r['end'])
