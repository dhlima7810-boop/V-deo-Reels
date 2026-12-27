# Trilha própria do micro-ondas: "lounge-funk de cozinha retrô" em Ré maior, 104 bpm, composta em código.
# Efeitos exclusivos (bipes do painel, zumbido, zap do magnetron, pings de metal afinados, bolhas, chiado,
# porta, ding) — todos afinados na escala e encaixados na grade de semicolcheias da música.
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
SR = 48000; BPM = 104; BEAT = 60 / BPM; BAR = 4 * BEAT; S16 = BEAT / 4
n = json.load(open('narracao.json')); L = {l['id']: l for l in n['lines']}; DUR = n['duration']
def S(i): return L[i]['start']
def W(i, w, k=0):
    ws = [x for x in L[i]['words'] if x['w'].lower().startswith(w)]; return (ws[k] if len(ws) > k else ws[0])['start']
q16 = lambda t: round(t / S16) * S16
qb = lambda t: round(t / BEAT) * BEAT
N = int(DUR * SR); music = np.zeros(N); sfx = np.zeros(N)
rng = np.random.default_rng(7)
def mf(m): return 440 * 2 ** ((m - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR
def add(buf, t0, sig, g=1.0):
    i = int(t0 * SR)
    if i >= len(buf) or i + len(sig) <= 0: return
    s = sig[max(0, -i):]; i = max(i, 0); e = min(len(buf), i + len(s)); buf[i:e] += s[:e - i] * g
def filt(x, kind, f, order=2):
    sos = butter(order, f, btype=kind, fs=SR, output='sos'); return sosfilt(sos, x)
noise = lambda d: rng.standard_normal(int(d * SR))
# ---------------- instruments
def epiano(m, d=1.6, v=.5):
    t = tt(d); f = mf(m); env = np.exp(-t * 2.2) * (1 - np.exp(-t * 300))
    s = np.sin(2 * np.pi * f * t + .8 * np.sin(2 * np.pi * f * t) * np.exp(-t * 6)) + .25 * np.sin(4 * np.pi * f * t) * np.exp(-t * 5) + .06 * np.sin(2 * np.pi * 14 * f * t) * np.exp(-t * 30)
    return s * env * v * (1 + .08 * np.sin(2 * np.pi * 5 * t))
def bass(m, d=.5, v=.7):
    t = tt(d); f = mf(m); env = np.exp(-t * 5) * (1 - np.exp(-t * 400))
    return (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) * np.exp(-t * 9)) * env * v
def kick(v=.9):
    t = tt(.35); ph = 2 * np.pi * np.cumsum(45 + 90 * np.exp(-t * 30)) / SR; return np.sin(ph) * np.exp(-t * 9) * v
def rim(v=.4):
    t = tt(.15); return (filt(noise(.15), 'bandpass', [1500, 3500]) * np.exp(-t * 40) + .5 * np.sin(2 * np.pi * 420 * t) * np.exp(-t * 60)) * v
def hat(v=.15, d=.05):
    t = tt(d); return filt(noise(d), 'highpass', 7000) * np.exp(-t * 90) * v
def shaker(v=.07):
    t = tt(.08); return filt(noise(.08), 'bandpass', [5000, 9000]) * np.sin(np.pi * np.clip(t / .08, 0, 1)) * v
def vibe(m, d=1.0, v=.3):
    t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) + .2 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 8)) * np.exp(-t * 3) * (1 + .3 * np.sin(2 * np.pi * 6 * t)) * v
def pluck(m, d=.25, v=.18):
    t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) + .3 * np.sign(np.sin(2 * np.pi * f * t)) * .3) * np.exp(-t * 18) * v
# ---------------- harmony: Dmaj7 - Bm7 - Em7 - A7 (I-vi-ii-V)
CH = [[50, 62, 66, 69, 73], [47, 62, 66, 69, 71], [52, 62, 67, 71, 74], [45, 61, 64, 67, 71]]
SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86]  # D major pentatonic-ish
def chord_at(t): return CH[int(t // BAR) % 4]
sec = lambda a, b: (qb(S(a)), qb(S(b)) if b else DUR)
INTRO, BUILD, MOL, HEAT, MID, BREAK, END = (0, qb(S('s3'))), sec('s3', 's5'), sec('s5', 's7'), sec('s7', 's8'), sec('s8', 's10'), sec('s10', 's12'), (qb(S('s12')), DUR)
inn = lambda t, r: r[0] <= t < r[1]
nb = int(DUR / BEAT) + 1
for b in range(nb):
    t = b * BEAT; bi = b % 4; c = chord_at(t)
    if t > 57.0: break
    full = any(inn(t, r) for r in (MOL, HEAT, MID, END)); drums = full or inn(t, BUILD)
    # e-piano: chord stabs (beat 1 and the "and" of 2), sustained pads in break
    if bi == 0: [add(music, t, epiano(m, 2.2 if inn(t, BREAK) else 1.4, .16)) for m in c[1:]]
    if bi == 1 and not inn(t, BREAK) and not inn(t, INTRO): [add(music, t + BEAT / 2, epiano(m, .6, .1)) for m in c[1:]]
    # bass
    if drums or inn(t, BREAK):
        r = c[0]; pat = {0: (r, 0), 1: (r + 7, .5), 2: (r + 12, 0), 3: (r + 7, .5)} if not inn(t, BREAK) else {0: (r, 0)}
        if bi in pat: add(music, t + pat[bi][1] * BEAT, bass(pat[bi][0] - 12 + 12, .45 if not inn(t, BREAK) else 1.5, .55))
    # drums
    if drums:
        if bi in (0, 2): add(music, t, kick(.8))
        if bi == 2 and full: add(music, t + .75 * BEAT, kick(.45))
        if bi in (1, 3): add(music, t, rim(.32))
        for k in range(2): add(music, t + k * BEAT / 2 + (.04 if k else 0), hat(.12 if k else .08))
        if inn(t, HEAT): [add(music, t + k * S16, hat(.06, .03)) for k in range(4)]
    elif inn(t, INTRO) and bi == 0: add(music, t, kick(.45))
    for k in range(4): add(music, t + k * S16, shaker(.05 if k % 2 else .035))
    # "spinning molecules" arpeggio (16ths) in s5-s7
    if inn(t, MOL) or inn(t, HEAT):
        tones = [m + 12 for m in c[1:]]
        for k in range(4): add(music, t + k * S16, pluck(tones[(b * 4 + k) % len(tones)], .22, .09 + (.04 if inn(t, HEAT) else 0)))
    # vibes melody: short motif on bars in MID and END
    if (inn(t, MID) or inn(t, END)) and bi == 0 and (b // 4) % 2 == 0:
        for j, (dt, m) in enumerate([(0, 74), (.5, 76), (1, 78), (2, 81), (2.75, 78)]): add(music, t + dt * BEAT, vibe(m + (0 if c[0] != 47 else -3), .9, .14))
# drum fills into the big sections
for start in (MOL[0], END[0]):
    for k in range(4): add(music, start - BEAT + k * S16, rim(.18 + k * .05))
# heat riser (filtered noise sweep) during s7
d = HEAT[1] - HEAT[0]; tr = tt(d); rs = noise(d) * np.linspace(0, 1, len(tr)) ** 2
rs = filt(rs, 'bandpass', [800, 6000]) * .12; add(music, HEAT[0], rs)
# microwave hum pad (the oven is "on") in kitchen + cavity scenes
def hum(d, v=.05):
    t = tt(d); x = sum(np.sin(2 * np.pi * 120 * k * t) / k for k in range(1, 7)); x = filt(x, 'lowpass', 700) * v
    fade = np.minimum(1, np.minimum(t / .4, (d - t) / .4)); return x * fade * (1 + .2 * np.sin(2 * np.pi * .5 * t))
add(music, 0, hum(qb(S('s5')))); add(music, qb(S('s12')), hum(1.0, .04))
# final chord + resolve
add(music, 55.4, sum(epiano(m, 2.6, .14) for m in [62, 66, 69, 73, 78]))
# ---------------- SFX (exclusive to this video), pitched + on the 16th grid
def beep(f=2000, d=.09, v=.25):
    t = tt(d); return np.sign(np.sin(2 * np.pi * f * t)) * .5 * np.exp(-t * 8) * v
def ding(v=.5):
    t = tt(2.4); f = mf(86); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 2) + .25 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 4)) * np.exp(-t * 1.6) * v
def zap(v=.35):
    t = tt(.55); f = 90 + 500 * t; saw = 2 * ((np.cumsum(f) / SR) % 1) - 1; return filt(saw + .4 * noise(.55), 'bandpass', [200, 3000]) * np.minimum(1, t * 20) * np.exp(-t * 3) * v
def ping(m, v=.22):
    t = tt(.6); f = mf(m); return (np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * f * 2.4 * t)) * np.exp(-t * 7) * v
def bloop(m, v=.3):
    t = tt(.16); f = mf(m) * (1 + 1.2 * t / .16); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / .16) * v
def layer(parts):
    n = max(int(o * SR) + len(x) for o, x in parts); out = np.zeros(n)
    for o, x in parts: i = int(o * SR); out[i:i + len(x)] += x
    return out
def sparkle(v=.18): return layer([(i * S16, vibe(m, .6, v)) for i, m in enumerate([81, 86, 90])])
def sizzle(d=1.6, v=.16):
    t = tt(d); x = filt(noise(d), 'highpass', 3000) * (rng.random(len(t)) > .7); return filt(x, 'lowpass', 9000) * np.minimum(1, t * 4) * np.exp(-t * 1.2) * v
def wheee(v=.2):
    t = tt(.7); f = mf(69) * 2 ** (t * 1.5); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / .7) * v
def whoosh(d=.5, v=.25, up=True):
    t = tt(d); x = noise(d); out = np.zeros_like(x)
    for k in range(8):
        seg = slice(k * len(x) // 8, (k + 1) * len(x) // 8); fc = 400 * 2 ** ((k if up else 7 - k) * .6); out[seg] = filt(x, 'bandpass', [fc, fc * 2.2])[seg]
    return out * np.sin(np.pi * t / d) ** 2 * v
def click(v=.35):
    t = tt(.06); return filt(noise(.06), 'bandpass', [2000, 6000]) * np.exp(-t * 120) * v
def thud(v=.4):
    t = tt(.4); return np.sin(2 * np.pi * np.cumsum(70 + 60 * np.exp(-t * 20)) / SR) * np.exp(-t * 10) * v
def shimmer(v=.15): return layer([(i * S16 / 2, vibe(m, .8, v)) for i, m in enumerate([86, 90, 93, 98])])
C = []
C += [(0.0, beep(2093)), (S16 * 2, beep(2093)), (S16 * 4, beep(2637, .14))]           # panel beeps (C7/E7 on the grid)
C += [(W('s1', 'fogo'), sizzle(.6, .1)), (W('s1', 'nenhum'), thud(.3)), (W('s1', 'como'), bloop(74))]
C += [(W('s2', 'magnetron'), zap())]
for k in range(6): C.append((S('s3') + .4 + k * BEAT / 2, ping(SCALE[(k * 2) % 7] + 12, .16)))  # waves bouncing on metal
C += [(W('s3', 'metal'), ping(86, .25)), (W('s4', 'água'), bloop(78, .35))]
for k in range(5): C.append((S('s4') + 1.0 + k * BEAT / 2, bloop(SCALE[k % 5] + 12, .16)))     # bubbles rising
C += [(W('s5', 'ímã'), thud(.25)), (W('s5', 'mais'), bloop(81)), (W('s5', 'menos'), bloop(74)), (W('s5', 'mais') - 2 * BEAT, sparkle())]
C += [(W('s6', 'bilhões'), sparkle(.2)), (W('s6', 'giram'), wheee(.15))]
C += [(W('s7', 'esfregam'), sizzle(2.4, .14)), (W('s7', 'calor'), thud(.35))]
C += [(W('s8', 'gira'), wheee()), (W('s8', 'forte'), bloop(81, .25)), (W('s8', 'some'), ping(62, .2))]
C += [(W('s9', 'centímetros'), click(.3)), (W('s9', 'meio'), ping(93, .18))]
C += [(W('s10', 'telinha'), click(.4)), (W('s10', 'furos'), click(.3))]
C += [(W('s11', 'luz'), shimmer()), (W('s11', 'presa'), thud(.4))]
C += [(S('s12') + .2, click(.5)), (W('s12', 'ou'), ding(.45)), (W('s12', 'dançar'), sparkle(.22))]
for nm in ['s3', 's5', 's12']: C.append((S(nm) - .4, whoosh(.55, .22, True)))                    # dives
for nm in ['s6', 's7', 's8', 's9', 's10']: C.append((S(nm) - .3, whoosh(.4, .16, False)))          # whips
for t0, sig in C: add(sfx, max(0, q16(t0)), sig)
# ---------------- mix: duck music under the voice, normalise
voice, vsr = sf.read('assets/narracao.wav'); assert vsr == 24000
voice = np.interp(np.arange(N) / SR, np.arange(len(voice)) / vsr, voice)[:N]
env = filt(np.abs(voice), 'lowpass', 6); env = env / (env.max() + 1e-9)
duck = 1 - .55 * np.clip(env * 3, 0, 1)
tail = np.ones(N); tail[int(57.4 * SR):] = np.linspace(1, 0, N - int(57.4 * SR))
mix = voice * 1.0 + music * .24 * duck * tail + sfx * .9 * tail
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
sf.write('out/mix2.wav', np.stack([mix, mix], 1).astype(np.float32), SR)
print('ok', len(C), 'sfx; bpm', BPM)
