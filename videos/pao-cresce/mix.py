# Trilha própria do "Como o pão cresce": "padaria de manhã" — jazz-folk com suingue em Fá maior, 92 bpm, composta em código.
# Violão pizzicato, contrabaixo acústico, vassourinha, clarinete e carrilhão. Efeitos exclusivos do vídeo
# (farinha, água, peneira, ronco, gotas, barriga roncando, bolhas, estalo, elástico, balão, termostato, crosta, ding),
# todos afinados na escala e encaixados na grade de semicolcheias da música.
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
SR = 48000; BPM = 92; BEAT = 60 / BPM; BAR = 4 * BEAT; S16 = BEAT / 4
n = json.load(open('narracao.json')); L = {l['id']: l for l in n['lines']}; DUR = n['duration']
def S(i): return L[i]['start']
def E(i): return L[i]['end']
def W(i, w, k=0):
    ws = [x for x in L[i]['words'] if x['w'].lower().startswith(w)]; return (ws[k] if len(ws) > k else ws[0])['start']
q16 = lambda t: round(t / S16) * S16
qb = lambda t: round(t / BEAT) * BEAT
N = int(DUR * SR); music = np.zeros(N); sfx = np.zeros(N)
rng = np.random.default_rng(11)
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
def guitar(m, d=1.0, v=.3):
    t = tt(d); f = mf(m); s = sum(np.sin(2 * np.pi * f * h * t + .3 * h) / h * np.exp(-t * (3.2 + h * 1.5)) for h in range(1, 9))
    return s * v * (1 - np.exp(-t * 600))
def dbass(m, d=.6, v=.7):
    t = tt(d); f = mf(m); env = np.exp(-t * 4.5) * (1 - np.exp(-t * 300))
    return (np.sin(2 * np.pi * f * t) + .45 * np.sin(4 * np.pi * f * t) * np.exp(-t * 7) + .15 * np.sin(6 * np.pi * f * t) * np.exp(-t * 12)) * env * v + filt(noise(d), 'bandpass', [900, 2400]) * np.exp(-t * 80) * .04
def clar(m, d=.8, v=.2):
    t = tt(d); f = mf(m); vib = 1 + .006 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t * 3)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    s = np.sin(ph) + .38 * np.sin(3 * ph) + .17 * np.sin(5 * ph) + .06 * np.sin(7 * ph)
    return s * np.minimum(1, t / .06) * np.minimum(1, (d - t) / .12) * v
def bell(m, d=1.2, v=.2):
    t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 3) + .25 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 6)) * np.exp(-t * 2.2) * v
def kick(v=.5):
    t = tt(.3); return np.sin(2 * np.pi * np.cumsum(55 + 70 * np.exp(-t * 28)) / SR) * np.exp(-t * 11) * v
def brush(v=.12, d=.12):
    t = tt(d); return filt(noise(d), 'bandpass', [3000, 9000]) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .6 * v
def snap(v=.22):
    t = tt(.12); return (filt(noise(.12), 'bandpass', [1800, 5500]) * np.exp(-t * 45) + .4 * np.sin(2 * np.pi * 330 * t) * np.exp(-t * 60)) * v
# ---------------- harmony Fmaj7 - Dm7 - Gm7 - C7
CH = [[41, 57, 60, 64, 69], [38, 57, 60, 65, 69], [43, 58, 62, 65, 69], [36, 58, 60, 64, 67]]
SCALE = [65, 67, 69, 70, 72, 74, 76, 77, 79, 81, 84]  # F major / mixolydian-ish
def chord_at(t): return CH[int(t // BAR) % 4]
sec = lambda a, b: (qb(S(a)), qb(S(b)) if b else DUR)
INTRO = (0, qb(S('s3'))); BUILD = sec('s3', 's5'); MID = sec('s5', 's7'); NETS = sec('s7', 's9'); OVEN = sec('s9', 's12'); END = (qb(S('s12')), DUR)
inn = lambda t, r: r[0] <= t < r[1]
swing = lambda k: S16 * 2 * (2 / 3) * 1.0 if k else 0  # off-beat 8th delayed (triplet feel)
nb = int(DUR / BEAT) + 1
for b in range(nb):
    t = b * BEAT; bi = b % 4; c = chord_at(t)
    if t > 57.0: break
    band = not inn(t, INTRO); groove = inn(t, MID) or inn(t, NETS) or inn(t, OVEN) or inn(t, END)
    # guitar pizzicato chord on beat 1 and the swung "and" of 3
    if bi == 0: [add(music, t + j * .012, guitar(m, 1.6, .075)) for j, m in enumerate(c[1:])]
    if bi == 2 and band: [add(music, t + swing(1) + j * .01, guitar(m, .5, .06)) for j, m in enumerate(c[1:])]
    # walking-ish bass
    if band or bi in (0, 2):
        r = c[0]; walk = {0: r, 1: r + 7, 2: r + 12 - 5 if r > 40 else r + 7, 3: r + 2}
        add(music, t, dbass(walk[bi] + (12 if r < 40 else 0), .5, .5 if groove else .4))
    # percussion: brush on every beat, snaps on 2 and 4 in the groove, soft kick on 1/3
    add(music, t, brush(.10)); add(music, t + swing(1), brush(.06, .08))
    if groove and bi in (1, 3): add(music, t, snap(.2))
    if band and bi in (0, 2): add(music, t, kick(.42 if groove else .28))
    # clarinet melody (2-bar phrase every 4 bars) in the groove
    if groove and bi == 0 and (b // 4) % 2 == 0:
        notes = [(0, 77, 1), (1, 79, .5), (1.67, 81, .5), (2, 84, 1.5), (3.5, 81, .5)] if not (b // 4) % 4 else [(0, 81, 1), (1, 79, .5), (1.67, 77, .5), (2, 74, 2)]
        for dt, m, dd in notes: add(music, t + dt * BEAT, clar(m, dd * BEAT * .95, .17))
    # carrilhão answers in the oven/end
    if (inn(t, OVEN) or inn(t, END)) and bi == 2 and (b // 4) % 2 == 1: [add(music, t + k * S16 * 2, bell(m, 1.0, .09)) for k, m in enumerate([81, 84, 88])]
# warm pad under the intro
def pad(m, d, v=.05):
    t = tt(d); f = mf(m); x = sum(np.sin(2 * np.pi * f * k * t + k) / k for k in (1, 2, 3)) * np.minimum(1, t / .8) * np.minimum(1, (d - t) / .8); return x * v
for k, m in enumerate([53, 57, 60, 64]): add(music, 0, pad(m, qb(S('s3')) , .05))
# oven heat riser (filtered noise) before the crust and a final sustained chord
d = qb(S('s11')) - qb(S('s10')); tr = tt(d); rs = filt(noise(d), 'bandpass', [600, 5000]) * np.linspace(0, 1, len(tr)) ** 2 * .1; add(music, qb(S('s10')), rs)
add(music, 55.4, sum(guitar(m, 2.8, .09) for m in [53, 57, 60, 64, 69])); add(music, 55.4, bell(88, 2.4, .09))
# ---------------- SFX (exclusive to this video), pitched + on the 16th grid
def poof(v=.3, d=.35):
    t = tt(d); return filt(noise(d), 'lowpass', 1800) * np.exp(-t * 11) * v * (1 - np.exp(-t * 300))
def pour(d=1.2, v=.18):
    t = tt(d); x = filt(noise(d), 'bandpass', [900, 3200]) * (1 + .5 * np.sin(2 * np.pi * 23 * t)); return x * np.minimum(1, t * 8) * np.minimum(1, (d - t) * 8) * v
def sift(d=.9, v=.1):
    t = tt(d); return filt(noise(d), 'highpass', 4500) * (rng.random(len(t)) > .6) * np.minimum(1, t * 10) * np.minimum(1, (d - t) * 5) * v
def snore(v=.12, d=1.3):
    t = tt(d); f = 85 + 12 * np.sin(2 * np.pi * .8 * t); ph = 2 * np.pi * np.cumsum(f) / SR; x = (np.sin(ph) + .5 * np.sin(2 * ph) + .3 * np.sin(3 * ph)) * (np.sin(np.pi * t / d) ** 2); return filt(x, 'lowpass', 600) * v
def plop(m, v=.3):
    t = tt(.22); f = mf(m) * (1 + 1.4 * np.exp(-t * 28)); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 18) * v
def growl(v=.3, d=.8):
    t = tt(d); f = 70 + 25 * np.sin(2 * np.pi * 7 * t); ph = 2 * np.pi * np.cumsum(f) / SR; x = np.sign(np.sin(ph)) * .4 + np.sin(ph); return filt(x, 'lowpass', 400) * np.sin(np.pi * t / d) * v * (1 + .5 * np.sin(2 * np.pi * 13 * t))
def crack(v=.4):
    t = tt(.18); return (filt(noise(.18), 'highpass', 1500) * np.exp(-t * 40) + .5 * np.sin(2 * np.pi * 180 * t) * np.exp(-t * 30)) * v
def sugar(v=.16): return layer([(i * S16, bell(m, .5, v)) for i, m in enumerate([93, 96, 100, 105])])
def bubble(m, v=.22):
    t = tt(.2); f = mf(m) * (1 + 1.5 * t / .2); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / .2) ** 2 * v
def pop(v=.3):
    t = tt(.07); return (np.sin(2 * np.pi * 900 * t) * np.exp(-t * 60) + filt(noise(.07), 'highpass', 3000) * np.exp(-t * 80) * .5) * v
def lock(v=.35):
    t = tt(.25); return (filt(noise(.25), 'bandpass', [2500, 6000]) * np.exp(-t * 90) + np.sin(2 * np.pi * 1400 * t) * np.exp(-t * 40) * .5 + np.sin(2 * np.pi * 700 * np.maximum(t - .1, 0)) * (t > .1) * np.exp(-(t - .1) * 50) * .4) * v
def squish(v=.3):
    t = tt(.3); f = 180 - 90 * t / .3; return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 12) + filt(noise(.3), 'lowpass', 1200) * np.exp(-t * 25) * .4) * v
def twang(m, v=.3):
    t = tt(.9); f = mf(m) * (1 + .12 * np.exp(-t * 9)); ph = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(ph) + .5 * np.sin(2 * ph) + .25 * np.sin(3 * ph)) * np.exp(-t * 4) * v
def inflate(d=1.2, v=.25):
    t = tt(d); f = 220 * 2 ** (t / d * 2); ph = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(ph) + .5 * filt(noise(d), 'bandpass', [1000, 3000])) * np.minimum(1, t * 6) * np.minimum(1, (d - t) * 6) * v * .6
def tick(v=.2):
    t = tt(.04); return np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 120) * v
def ding(v=.45):
    t = tt(2.4); f = mf(88); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 2) + .25 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 4)) * np.exp(-t * 1.6) * v
def sizzle(d=2.0, v=.16):
    t = tt(d); x = filt(noise(d), 'highpass', 3500) * (rng.random(len(t)) > .65); return filt(x, 'lowpass', 9500) * np.minimum(1, t * 5) * np.minimum(1, (d - t) * 3) * v
def whoosh(d=.5, v=.25, up=True):
    t = tt(d); x = noise(d); out = np.zeros_like(x)
    for k in range(8):
        seg = slice(k * len(x) // 8, (k + 1) * len(x) // 8); fc = 400 * 2 ** ((k if up else 7 - k) * .6); out[seg] = filt(x, 'bandpass', [fc, fc * 2.2])[seg]
    return out * np.sin(np.pi * t / d) ** 2 * v
def tada(v=.2): return layer([(i * S16 * 2, bell(m, 1.0, v)) for i, m in enumerate([77, 81, 84, 89])])
C = []
C += [(.4, poof(.25)), (W('s1', 'farinha') - .1, poof(.32)), (W('s1', 'farinha'), sift(1.4, .1)), (W('s1', 'água') - .05, pour(1.3, .2)), (W('s1', 'pozinho'), sift(.9, .12)), (W('s1', 'massa') + .1, squish(.3)), (W('s1', 'dobra'), twang(65, .3))]
C += [(W('s2', 'fermento'), tick(.3)), (W('s2', 'milhões'), sugar(.12)), (W('s2', 'leveduras'), bubble(84, .2))]
C += [(S('s3') + .2, snore(.12, 1.4)), (W('s3', 'água') - .02, plop(81, .28)), (W('s3', 'morna'), plop(77, .24)), (W('s3', 'acordam'), bubble(79, .28)), (W('s3', 'fome'), growl(.32, .85))]
C += [(W('s4', 'açúcar'), tick(.3)), (W('s4', 'esconde') - .3, crack(.4)), (W('s4', 'esconde'), sugar(.2))]
for k in range(6): C.append((S('s4') + 1.9 + k * S16 * 2, bell(SCALE[(k * 2) % 8] + 12, .35, .11)))
C += [(W('s5', 'elas'), squish(.22)), (W('s5', 'soltam'), bubble(74, .3)), (W('s5', 'gás'), bubble(81, .26)), (W('s5', 'carbônico'), bubble(86, .28))]
C += [(W('s6', 'solto'), pop(.3)), (W('s6', 'não'), pop(.25)), (W('s6', 'crescer'), pop(.3)), (W('s6', 'ele') + .2, tick(.3)), (W('s6', 'preso'), lock(.4))]
C += [(W('s7', 'sova'), squish(.35)), (W('s7', 'sova') + 1.0 * 1, squish(.3)), (W('s7', 'proteínas'), sugar(.14)), (W('s7', 'glúten'), twang(72, .3)), (W('s7', 'rede'), twang(79, .3)), (W('s7', 'elástica'), twang(84, .26))]
C += [(W('s8', 'gás'), inflate(1.6, .26)), (W('s8', 'estica'), twang(60, .3)), (W('s8', 'balão'), pop(.4)), (W('s8', 'infla'), inflate(1.2, .2))]
C += [(W('s9', 'forno'), tick(.3)), (W('s9', 'calor'), sizzle(1.4, .1)), (W('s9', 'expandir'), inflate(1.2, .18))]
C += [(W('s10', 'sessenta'), ding(.3)), (W('s10', 'morrem'), bubble(60, .3)), (W('s10', 'firma'), crack(.45))]
C += [(W('s11', 'superfície'), tick(.25)), (W('s11', 'reagem'), sizzle(2.4, .18)), (W('s11', 'crosta'), crack(.35)), (W('s11', 'dourada'), sugar(.2))]
C += [(S('s12') + .2, tick(.4)), (W('s12', 'pão'), tada(.18)), (W('s12', 'comem'), pop(.25)), (W('s12', 'segura'), lock(.3)), (W('s12', 'gás') + .1, ding(.4))]
for nm in ['s3', 's7', 's12']: C.append((S(nm) - .4, whoosh(.55, .22, True)))                    # dives
for nm in ['s4', 's5', 's6', 's9', 's11']: C.append((S(nm) - .3, whoosh(.4, .16, False)))          # whips
for t0, sig in C: add(sfx, max(0, q16(t0)), sig)
# ---------------- mix: duck music under the voice
voice, vsr = sf.read('assets/narracao.wav')
voice = np.interp(np.arange(N) / SR, np.arange(len(voice)) / vsr, voice)[:N]
env = filt(np.abs(voice), 'lowpass', 6); env = env / (env.max() + 1e-9)
duck = 1 - .55 * np.clip(env * 3, 0, 1)
tail = np.ones(N); tail[int(57.4 * SR):] = np.linspace(1, 0, N - int(57.4 * SR))
mix = voice * 1.0 + music * .3 * duck * tail + sfx * .9 * tail
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
sf.write('out/mix.wav', np.stack([mix, mix], 1).astype(np.float32), SR)
print('ok', len(C), 'sfx; bpm', BPM)
