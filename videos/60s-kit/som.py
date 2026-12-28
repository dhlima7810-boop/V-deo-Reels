# Ferramentas de síntese da série "60 segundos sem": relógio, filtros, camadas e mixagem final.
# Cada episódio tem a própria trilha e os próprios efeitos; aqui ficam só as peças comuns (tempo, soma, vinheta, mix).
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000; TOT = 60.0; N = int(TOT * SR)
n = json.load(open('narracao.json')); L = {l['id']: l for l in n['lines']}; IDS = [l['id'] for l in n['lines']]; DUR = n['duration']
S = lambda i: L[i]['start']; E = lambda i: L[i]['end']
def T(i): k = IDS.index(i); return 0 if k == 0 else (E(IDS[k - 1]) + S(i)) / 2
def W(i, w, k=0):
    ws = [x for x in L[i]['words'] if x['w'].lower().startswith(w)]; return (ws[k] if len(ws) > k else ws[0])['start']
rng = np.random.default_rng(11)
mf = lambda m: 440 * 2 ** ((np.asarray(m, float) - 69) / 12)
tt = lambda d: np.arange(int(d * SR)) / SR
noise = lambda d: rng.standard_normal(int(d * SR))
osc = lambda f, d: np.sin(2 * np.pi * np.cumsum(np.broadcast_to(f, int(d * SR))) / SR)
def filt(x, kind, f, order=2): return sosfilt(butter(order, f, btype=kind, fs=SR, output='sos'), x)
def add(buf, t0, sig, g=1.0, pan=0.0):  # buf = (N,2)
    i = int(round(t0 * SR)); a = max(-i, 0); s = sig[a:]; i = max(i, 0); e = min(len(buf), i + len(s))
    if e <= i: return
    th = (pan + 1) * np.pi / 4; buf[i:e, 0] += s[:e - i] * g * np.cos(th) * 1.414; buf[i:e, 1] += s[:e - i] * g * np.sin(th) * 1.414
def layer(parts):
    m = max(int(o * SR) + len(x) for o, x in parts); out = np.zeros(m)
    for o, x in parts: i = int(o * SR); out[i:i + len(x)] += x
    return out
def sweep(d, f0, f1, v, q=1.6):  # noise with a moving band
    x = noise(d); out = np.zeros_like(x); K = 24; w = len(x) // K + 1
    for k in range(K + 1):
        c = k * len(x) / K; idx = np.arange(max(0, int(c - w)), min(len(x), int(c + w)))
        if len(idx) == 0: continue
        fc = f0 * (f1 / f0) ** (k / K); y = filt(x[max(0, idx[0] - 2000):idx[-1] + 1], 'bandpass', [fc / q, min(fc * q, 22000)])[-len(idx):]
        out[idx] += y * np.clip(1 - np.abs(idx - c) / w, 0, 1)
    return out * v
def reverb(x, d=2.2, mix=.25, lp=5000, seed=5):
    r = np.random.default_rng(seed); t = tt(d); out = np.zeros_like(x)
    for c in (0, 1): ir = filt(r.standard_normal(len(t)), 'lowpass', lp) * np.exp(-t * 6 / d); ir /= np.sqrt((ir ** 2).sum()); out[:, c] = fftconvolve(x[:, c], ir)[:len(x)]
    return x + out * mix
def tick(hi=True, v=.2):
    t = tt(.045); f = 3800 if hi else 2600; return (filt(noise(.045), 'bandpass', [f * .7, f * 1.4]) * .6 + np.sin(2 * np.pi * f * t) * .5) * np.exp(-t * 160) * v
def clack(v=.7):
    t = tt(.4); c = filt(noise(.4), 'bandpass', [1500, 6000]) * np.exp(-t * 60) * v + np.sin(2 * np.pi * 180 * t) * np.exp(-t * 50) * v * .6
    return layer([(0, c), (0, osc(60 + 60 * np.exp(-t * 20), .4) * np.exp(-t * 10) * v * .8), (.02, filt(noise(.3), 'lowpass', 3000) * np.exp(-tt(.3) * 14) * v * .5)])
def finish(music, sfx, end_cues, gm=.24, gs=.8):
    # over the zuum. closing: clock ticks 58.0 / 59.0, tocks between, CLACK at 59.75 (the thing comes back)
    for t0, s in [(58.0, tick(True, .45)), (58.5, tick(False, .3)), (59.0, tick(True, .5)), (59.5, tick(False, .35)), (59.75, clack(.75))] + end_cues: add(sfx, t0, s)
    v, vs = sf.read('assets/narracao.wav'); v = np.interp(np.arange(N) / SR, np.arange(len(v)) / vs, v); v[int(DUR * SR):] = 0
    env = filt(np.abs(v), 'lowpass', 6); env /= env.max() + 1e-9; duck = 1 - .5 * np.clip(env * 3, 0, 1)
    x = v[:, None] + music * gm * duck[:, None] + sfx * gs * (1 - .25 * np.clip(env * 3, 0, 1))[:, None]; x = (np.tanh(x * 1.1) / np.tanh(1.1)).astype(np.float32); c = int(DUR * SR)
    rms = lambda y: round(float(20 * np.log10(np.sqrt((y ** 2).mean()) + 1e-9)), 1)
    print('rms dB  voz', rms(v[:c]), ' trilha', rms((music * gm * duck[:, None])[:c]), ' efeitos', rms((sfx * gs)[:c]), ' pico', round(float(np.abs(x).max()), 2))
    sf.write('out/mix_body.wav', x[:c], SR); sf.write('out/mix_end.wav', x[c:], SR)
