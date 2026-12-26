# ElevenLabs take (Roger, eleven_v4, pt-BR) with word timestamps -> assets/narracao.wav + narracao.json
# One line of eleven_words.txt per roteiro line: "start end|start end|..." (seconds in the take).
# Extra silence is inserted between lines so the body lands at exactly TARGET seconds (+2 s zuum. = 60 s).
import json, re, subprocess, numpy as np, soundfile as sf
TARGET = 58.0; sr = 44100; LEAD = .2
lines = json.load(open('roteiro.json'))
tw = [[tuple(map(float, p.split())) for p in l.strip().split('|')] for l in open('assets/eleven_words.txt') if l.strip()]
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'assets/eleven.mp3', '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True, check=True).stdout
a = np.frombuffer(raw, np.float32).copy(); total = len(a) / sr
assert len(tw) == len(lines)
# cut points: midway in the pause between lines
cuts = [0.0] + [(tw[i][-1][1] + tw[i + 1][0][0]) / 2 for i in range(len(tw) - 1)] + [total]
extra = (TARGET - LEAD - total - .5) / (len(lines) - 1)
print('take', round(total, 2), 'extra gap', round(extra, 3))
assert extra >= 0
out = [np.zeros(int(LEAD * sr), np.float32)]; res = []; off = LEAD
for i, ln in enumerate(lines):
    seg = a[int(cuts[i] * sr): int(cuts[i + 1] * sr)]
    words = ln['text'].split(); assert len(words) == len(tw[i]), (ln['id'], len(words), len(tw[i]))
    shift = off - cuts[i]; wl = []
    for w, (s, e) in zip(words, tw[i]):
        c = re.sub(r'[.,:?]', '', w); wl.append({'w': c, 'start': round(s + shift, 3), 'end': round(e + shift, 3), 'hl': c.lower() in [h.lower() for h in ln['hl']]})
    res.append({'id': ln['id'], 'text': ln['text'], 'start': wl[0]['start'], 'end': wl[-1]['end'], 'words': wl})
    out.append(seg); off += len(seg) / sr
    if i < len(lines) - 1: out.append(np.zeros(int(extra * sr), np.float32)); off += int(extra * sr) / sr
pad = TARGET - off; out.append(np.zeros(int(round(pad * sr)), np.float32))
sf.write('assets/narracao.wav', np.concatenate(out), sr)
json.dump({'duration': TARGET, 'lines': res}, open('narracao.json', 'w'), ensure_ascii=False, indent=1)
for r in res: print(r['id'], r['start'], r['end'])
