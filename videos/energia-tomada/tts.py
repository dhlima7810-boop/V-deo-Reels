# Narration: ElevenLabs voice "Roger - Laid-Back, Casual, Resonant" (eleven_v4), one take of the whole script
# roger.wav = roger.mp3 with atempo=1.03 (fits 58 s body)
# saved as assets/roger.wav. Split at the measured pause between lines, re-space with GAP and pad to TARGET.
import json, re, numpy as np, soundfile as sf
TARGET = 58.0; GAP = 0.45; LEAD = 0.15
CUTS = [5.73, 9.63, 13.5, 18.64, 22.91, 27.03, 34.58, 37.98, 44.54, 50.1]  # pause starts (s) after each line (after atempo 1.03)
a, sr = sf.read('assets/roger.wav'); a = a.astype(np.float32)
lines = json.load(open('roteiro.json'))
def syl(w): return max(1, len(re.findall(r'[aeiouáéíóúâêôãõà]+', w.lower())))
bounds = [0] + [c + .08 for c in CUTS] + [len(a) / sr]
out = [np.zeros(int(LEAD * sr), np.float32)]; t = LEAD; res = []
for k, ln in enumerate(lines):
    seg = a[int(bounds[k] * sr):int(bounds[k + 1] * sr)]
    idx = np.where(np.abs(seg) > .012)[0]; seg = seg[max(0, idx[0] - 240): idx[-1] + 600]
    fade = min(240, len(seg) // 4); seg[:fade] *= np.linspace(0, 1, fade); seg[-fade:] *= np.linspace(1, 0, fade)
    dur = len(seg) / sr; words = ln['text'].split()
    w = [syl(x) + (1.3 if re.search(r'[.,:?;]$', x) else 0) for x in words]; tot = sum(w); cur = t; wl = []
    for word, ww in zip(words, w):
        d = dur * ww / tot; c = re.sub(r'[.,:?;]', '', word)
        wl.append({'w': c, 'start': round(cur, 3), 'end': round(cur + d, 3), 'hl': c.lower() in [h.lower() for h in ln['hl']]}); cur += d
    res.append({'id': ln['id'], 'text': ln['text'], 'start': round(t, 3), 'end': round(t + dur, 3), 'words': wl})
    out.append(seg); t += dur
    if k < len(lines) - 1: out.append(np.zeros(int(GAP * sr), np.float32)); t += GAP
pad = TARGET - t; assert pad >= .3, f'narration too long: {t:.2f}s'
out.append(np.zeros(int(round(pad * sr)), np.float32)); t = TARGET
sf.write('assets/narracao.wav', np.concatenate(out), sr)
json.dump({'duration': round(t, 3), 'lines': res}, open('narracao.json', 'w'), ensure_ascii=False, indent=1)
for r in res: print(r['id'], r['start'], r['end'])
print('speech ends', res[-1]['end'])
