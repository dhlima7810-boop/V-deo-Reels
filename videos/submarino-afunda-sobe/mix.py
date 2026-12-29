# Trilha própria do "Como o submarino afunda e sobe": "Sonar" — downtempo submerso em Dó dórico, 78 bpm, composta em código.
# Pad grave, baixo sub, marimba em pizzicato, sonar com eco sincronizado, chiado de água no lugar dos pratos.
# Efeitos exclusivos (sonar, bolhas, válvula, ar comprimido, jorro de água, estalo do casco, rangido de pressão, splash, sino de boia),
# todos afinados na escala e encaixados na grade de semicolcheias.
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
SR = 48000; BPM = 78; BEAT = 60 / BPM; BAR = 4 * BEAT; S16 = BEAT / 4
n = json.load(open('narracao.json')); L = {l['id']: l for l in n['lines']}; DUR = n['duration']
def S(i): return L[i]['start']
def W(i, w, k=0):
    ws = [x for x in L[i]['words'] if x['w'].lower().startswith(w)]; return (ws[k] if len(ws) > k else ws[0])['start']
q16 = lambda t: round(t / S16) * S16
qb = lambda t: round(t / BEAT) * BEAT
N = int(DUR * SR); music = np.zeros(N); sfx = np.zeros(N)
rng = np.random.default_rng(23)
def mf(m): return 440 * 2 ** ((m - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR
def add(buf, t0, sig, g=1.0):
    i = int(t0 * SR)
    if i >= len(buf) or i + len(sig) <= 0: return
    s = sig[max(0, -i):]; i = max(i, 0); e = min(len(buf), i + len(s)); buf[i:e] += s[:e - i] * g
def filt(x, kind, f, order=2):
    sos = butter(order, f, btype=kind, fs=SR, output='sos'); return sosfilt(sos, x)
noise = lambda d: rng.standard_normal(int(d * SR))
def layer(parts):
    n_ = max(int(o * SR) + len(x) for o, x in parts); out = np.zeros(n_)
    for o, x in parts: i = int(o * SR); out[i:i + len(x)] += x
    return out
# ---------------- instruments
def pad(m, d, v=.06):
    t = tt(d); f = mf(m); x = sum(np.sin(2 * np.pi * f * (1 + dt) * t + ph) for dt, ph in ((-.004, 0), (0, 1.3), (.004, 2.1))) + .4 * sum(np.sin(2 * np.pi * 2 * f * (1 + dt) * t) for dt in (-.003, .003))
    x = filt(x, 'lowpass', 900) * np.minimum(1, t / 1.2) * np.minimum(1, (d - t) / 1.2) * (1 + .15 * np.sin(2 * np.pi * .13 * t)); return x * v
def subbass(m, d=1.4, v=.6):
    t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) + .25 * np.sin(4 * np.pi * f * t) * np.exp(-t * 6)) * np.minimum(1, t * 80) * np.exp(-t * 1.6) * v
def marimba(m, d=.7, v=.2):
    t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) * np.exp(-t * 7) + .5 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 22)) * np.minimum(1, t * 400) * v
def heart(v=.55):
    t = tt(.4); return np.sin(2 * np.pi * np.cumsum(48 + 70 * np.exp(-t * 26)) / SR) * np.exp(-t * 8) * v
def shh(v=.07, d=.14):
    t = tt(d); return filt(noise(d), 'bandpass', [2500, 8000]) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2 * v
def rim(v=.18):
    t = tt(.1); return (filt(noise(.1), 'bandpass', [1200, 3200]) * np.exp(-t * 50) + .5 * np.sin(2 * np.pi * 380 * t) * np.exp(-t * 70)) * v
def echo(sig, delays, gains):
    out = np.zeros(len(sig) + int(max(delays) * SR) + 1); out[:len(sig)] += sig
    for dl, g in zip(delays, gains): i = int(dl * SR); out[i:i + len(sig)] += sig * g
    return out
def ping(m, v=.2):
    t = tt(1.4); f = mf(m); s = np.sin(2 * np.pi * f * t) * np.exp(-t * 3.2) * np.minimum(1, t * 600) + .15 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 6)
    return echo(s * v, [BEAT * .75, BEAT * 1.5, BEAT * 2.25], [.5, .28, .14])
# ---------------- harmony (C dorian): Cm9 - Fm9 - Bbmaj7 - Gm7
CH = [[36, 55, 58, 62, 65], [29, 53, 56, 60, 63], [34, 53, 57, 60, 64], [31, 53, 58, 62, 65]]
SCALE = [60, 62, 63, 65, 67, 69, 70, 72, 74, 75, 77, 79]
def chord_at(t): return CH[int(t // BAR) % 4]
sec = lambda a, b: (qb(S(a)), qb(S(b)) if b else DUR)
SINK = sec('s5', 's7'); DEEPR = sec('s10', 's12'); END = (qb(S('s12')), DUR); LAB = (0, qb(S('s4')))
inn = lambda t, r: r[0] <= t < r[1]
nb = int(DUR / BEAT) + 1
for b in range(nb):
    t = b * BEAT; bi = b % 4; c = chord_at(t)
    if t > 57.0: break
    if bi == 0:
        for m in c[1:]: add(music, t, pad(m, BAR + .5, .05))
        add(music, t, subbass(c[0], BAR * .95, .5))
    if bi == 2 and not inn(t, LAB): add(music, t + S16 * 2, subbass(c[0] + 7, BEAT * 1.3, .28))
    groove = t >= qb(S('s4'))
    if groove and bi in (0, 2): add(music, t, heart(.5 if bi == 0 else .35))
    if groove and bi in (1, 3): add(music, t, rim(.16))
    if groove:
        for k in range(4): add(music, t + k * S16, shh(.06 if k % 2 == 0 else .035, .12))
    if groove and (bi == 1 or bi == 3):
        tones = [m + 12 for m in c[1:]] + [c[3] + 24]
        for k in range(4): add(music, t + k * S16 * 2 * (1 if bi == 1 else 1), marimba(tones[(b + k) % len(tones)], .6, .13))
    if (inn(t, DEEPR) or inn(t, END)) and bi == 0 and (b // 4) % 2 == 0:
        for dt, m in [(0, 72), (1.5, 75), (2, 77), (3.25, 74)]: add(music, t + dt * BEAT, marimba(m + 12 * 0, 1.0, .16)); add(music, t + dt * BEAT, pad(m - 12, BEAT * 1.4, .03))
# rising tension in the sink phase and pressure drone in s10-s11
d_ = SINK[1] - SINK[0]; tr = tt(d_); add(music, SINK[0], filt(noise(d_), 'lowpass', 600) * np.linspace(0, 1, len(tr)) ** 2 * .1)
d_ = qb(S('s12')) - qb(S('s10')); tr = tt(d_); add(music, qb(S('s10')), (np.sin(2 * np.pi * mf(24) * tr) * .18 + np.sin(2 * np.pi * mf(24) * 1.5 * tr) * .08) * np.minimum(1, tr / 1.5))
add(music, 55.4, sum(pad(m, 2.6, .08) for m in [48, 55, 58, 62, 65])); add(music, 55.4, marimba(79, 2.0, .16))
# ---------------- SFX (exclusive)
def sonar(v=.3): return ping(91, v)
def bub(m, v=.22):
    t = tt(.2); f = mf(m) * (1 + 1.6 * t / .2); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / .2) ** 2 * v
def hiss(d=1.2, v=.14, lo=3000):
    t = tt(d); return filt(noise(d), 'highpass', lo) * np.minimum(1, t * 12) * np.minimum(1, (d - t) * 5) * v
def gush(d=1.8, v=.2):
    t = tt(d); x = filt(noise(d), 'bandpass', [300, 2200]) * (1 + .4 * np.sin(2 * np.pi * 9 * t)); return x * np.minimum(1, t * 6) * np.minimum(1, (d - t) * 4) * v
def squeak(v=.14, d=.7):
    t = tt(d); f = 900 + 350 * np.sin(2 * np.pi * 3 * t) + 400 * t; return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / d) * v * (.6 + .4 * np.sign(np.sin(2 * np.pi * 18 * t)))
def clank(m, v=.4):
    t = tt(.9); f = mf(m); return (np.sin(2 * np.pi * f * t) + .6 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 5) + .4 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 9)) * np.exp(-t * 4) * v * np.minimum(1, t * 800)
def thud(v=.45):
    t = tt(.5); return np.sin(2 * np.pi * np.cumsum(60 + 70 * np.exp(-t * 22)) / SR) * np.exp(-t * 8) * v
def creak(v=.16, d=1.4):
    t = tt(d); f = 110 + 40 * np.sin(2 * np.pi * 2.3 * t) - 30 * t; ph = 2 * np.pi * np.cumsum(f) / SR; x = np.sign(np.sin(ph)) * .35 + np.sin(ph); return filt(x, 'lowpass', 500) * np.sin(np.pi * t / d) * v * (1 + .5 * np.sin(2 * np.pi * 11 * t))
def splash(v=.3, d=.9):
    t = tt(d); return filt(noise(d), 'bandpass', [600, 5500]) * np.exp(-t * 4) * np.minimum(1, t * 150) * v
def bell(m, v=.22):
    t = tt(2.2); f = mf(m); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.4 * t) * np.exp(-t * 2) + .3 * np.sin(2 * np.pi * f * 4.1 * t) * np.exp(-t * 4)) * np.exp(-t * 1.5) * v
def blast(v=.3, d=1.0):
    t = tt(d); return filt(noise(d), 'bandpass', [1500, 7000]) * np.exp(-t * 3) * np.minimum(1, t * 120) * v
def whoosh(d=.5, v=.25, up=True):
    t = tt(d); x = noise(d); out = np.zeros_like(x)
    for k in range(8):
        seg = slice(k * len(x) // 8, (k + 1) * len(x) // 8); fc = 300 * 2 ** ((k if up else 7 - k) * .6); out[seg] = filt(x, 'bandpass', [fc, fc * 2.2])[seg]
    return out * np.sin(np.pi * t / d) ** 2 * v
def tick(v=.2):
    t = tt(.04); return np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 130) * v
def sparkle(v=.16): return layer([(i * S16, marimba(m, .5, v)) for i, m in enumerate([86, 91, 94])])
C = []
C += [(.2, bub(74, .2)), (W('s1', 'submarino'), sonar(.22)), (W('s1', 'toneladas'), thud(.4)), (W('s1', 'desce'), whoosh(.5, .2, False)), (W('s1', 'sobe'), whoosh(.5, .2, True)), (W('s1', 'sobe') + .5, splash(.2, .7))]
C += [(W('s2', 'água'), gush(1.4, .12)), (W('s2', 'empurra'), bub(79, .26)), (W('s2', 'cima'), bub(86, .24)), (W('s2', 'empuxo'), clank(79, .28)), (W('s2', 'empuxo') + S16 * 2, sparkle(.16))]
C += [(W('s3', 'pesa'), thud(.3)), (W('s3', 'afunda'), thud(.55)), (W('s3', 'afunda') + .1, gush(.8, .12)), (W('s3', 'pesa', 1), bub(81, .2)), (W('s3', 'flutua'), bub(88, .3)), (W('s3', 'flutua') + S16 * 2, sparkle(.14))]
C += [(S('s4') + .1, tick(.3)), (W('s4', 'casco'), clank(55, .32)), (W('s4', 'tanques'), clank(60, .3)), (W('s4', 'lastro'), sonar(.2)), (W('s4', 'vazios'), hiss(.8, .06, 5000)), (W('s4', 'ar'), bub(86, .2))]
C += [(W('s5', 'abre'), squeak(.16, .8)), (W('s5', 'válvulas'), clank(48, .3)), (W('s5', 'ar'), blast(.3, 1.4)), (W('s5', 'água'), gush(1.9, .24)), (W('s5', 'entra'), bub(70, .3))]
C += [(W('s6', 'pesa'), creak(.16, 1.6)), (W('s6', 'começa'), thud(.35)), (W('s6', 'afundar'), whoosh(.9, .16, False)), (W('s6', 'afundar') + .2, sonar(.18))]
C += [(W('s7', 'igual'), tick(.4)), (W('s7', 'empuxo'), clank(72, .3)), (W('s7', 'para'), thud(.22)), (W('s7', 'parado'), sonar(.22)), (W('s7', 'meio'), bub(84, .2))]
C += [(W('s8', 'subir'), squeak(.14, .6)), (W('s8', 'comprimido'), blast(.34, 1.3)), (W('s8', 'tanques'), clank(53, .3)), (W('s8', 'empurra'), gush(1.6, .2)), (W('s8', 'fora'), bub(79, .26))]
C += [(W('s9', 'leve'), bub(88, .26)), (W('s9', 'empuxo'), clank(79, .3)), (W('s9', 'vence'), whoosh(.8, .18, True)), (W('s9', 'sobe'), splash(.34, 1.0)), (W('s9', 'sobe') + .15, bell(88, .16))]
for k in range(10): C.append((W('s10', 'cada') + .0 + k * .36 + .6, tick(.26)))
C += [(W('s10', 'aperta'), creak(.2, 1.6)), (W('s10', 'atmosfera'), clank(43, .36)), (W('s10', 'atmosfera') + S16, sonar(.2))]
C += [(W('s11', 'casco'), clank(48, .36)), (W('s11', 'aço'), clank(60, .4)), (W('s11', 'grosso'), thud(.5)), (W('s11', 'amassar'), creak(.18, 1.2))]
C += [(S('s12') + .2, tick(.4)), (W('s12', 'nada'), bub(76, .2)), (W('s12', 'troca'), squeak(.12, .5)), (W('s12', 'ar'), blast(.2, .6)), (W('s12', 'água'), gush(.9, .16)), (W('s12', 'peso'), bell(91, .22)), (W('s12', 'peso') + S16 * 2, sparkle(.18))]
for nm in ['s4', 's7', 's10', 's12']: C.append((S(nm) - .4, whoosh(.55, .22, True)))
for nm in ['s2', 's3', 's5', 's6', 's8', 's9', 's11']: C.append((S(nm) - .3, whoosh(.4, .16, False)))
for t0, sig in C: add(sfx, max(0, q16(t0)), sig)
# ---------------- mix
voice, vsr = sf.read('assets/narracao.wav')
voice = np.interp(np.arange(N) / SR, np.arange(len(voice)) / vsr, voice)[:N]
env = filt(np.abs(voice), 'lowpass', 6); env = env / (env.max() + 1e-9)
duck = 1 - .55 * np.clip(env * 3, 0, 1)
tail = np.ones(N); tail[int(57.4 * SR):] = np.linspace(1, 0, N - int(57.4 * SR))
mix = voice * 1.0 + music * .3 * duck * tail + sfx * .9 * tail
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
sf.write('out/mix.wav', np.stack([mix, mix], 1).astype(np.float32), SR)
print('ok', len(C), 'sfx; bpm', BPM)
