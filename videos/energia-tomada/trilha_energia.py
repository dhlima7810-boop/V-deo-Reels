# Trilha própria "Corrente" para o vídeo da energia: synth-pulse elétrico em Mi menor, 126 bpm, composta em código.
# Progressão Em - C - G - D; baixo pulsante em colcheias com "sidechain", arpejos de onda dente-de-serra,
# zumbido de rede (120 Hz) como textura. Efeitos exclusivos (plugue, carga do celular, água, turbina, ímãs,
# transformador, zap de 500 kV, chiado do cabo quente, tilintar de gelo, pulsos na linha, disjuntor, interruptor,
# vaivém da corrente alternada, cachoeira) afinados em Mi menor e encaixados na grade de semicolcheias.
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
SR = 48000; BPM = 126; BEAT = 60 / BPM; BAR = 4 * BEAT; S16 = BEAT / 4
n = json.load(open('narracao.json')); L = {l['id']: l for l in n['lines']}; DUR = n['duration']
def S(i): return L[i]['start']
def E(i): return L[i]['end']
def W(i, w, k=0):
    ws = [x for x in L[i]['words'] if x['w'].lower().startswith(w)]; return (ws[k] if len(ws) > k else ws[0])['start']
q16 = lambda t: round(t / S16) * S16
qb = lambda t: round(t / BEAT) * BEAT
N = int(DUR * SR); music = np.zeros(N); sfx = np.zeros(N)
rng = np.random.default_rng(11)
mf = lambda m: 440 * 2 ** ((m - 69) / 12)
tt = lambda d: np.arange(int(d * SR)) / SR
def add(buf, t0, sig, g=1.0):
    i = int(round(t0 * SR))
    if i >= len(buf) or i + len(sig) <= 0: return
    s = sig[max(0, -i):]; i = max(i, 0); e = min(len(buf), i + len(s)); buf[i:e] += s[:e - i] * g
def filt(x, kind, f, order=2): return sosfilt(butter(order, f, btype=kind, fs=SR, output='sos'), x)
noise = lambda d: rng.standard_normal(int(d * SR))
def saw(f, t): return 2 * ((f * t) % 1) - 1
# ---------------- instruments
def supersaw(m, d, v=.1, det=(0, -.08, .08, -.15, .15)):
    t = tt(d); x = sum(saw(mf(m) * 2 ** (c / 12), t + k * .013) for k, c in enumerate(det)) / len(det)
    env = np.minimum(1, t / .25) * np.minimum(1, (d - t) / .4); return filt(x, 'lowpass', 2600) * env * v
def pulse_bass(m, d=.24, v=.5):
    t = tt(d); f = mf(m); x = saw(f, t) * .6 + np.sin(2 * np.pi * f * t); env = np.exp(-t * 9) * (1 - np.exp(-t * 400))
    return filt(x, 'lowpass', 900) * env * v
def arp(m, d=.16, v=.12):
    t = tt(d); f = mf(m); x = saw(f, t) + .5 * saw(f * 2.005, t); return filt(x, 'lowpass', 3800) * np.exp(-t * 16) * (1 - np.exp(-t * 500)) * v
def kick(v=.9):
    t = tt(.4); ph = 2 * np.pi * np.cumsum(42 + 120 * np.exp(-t * 28)) / SR; return np.tanh(np.sin(ph) * 1.6) * np.exp(-t * 7) * v
def clap(v=.35):
    t = tt(.25); x = filt(noise(.25), 'bandpass', [900, 2600]); env = sum(np.exp(-np.maximum(0, t - o) * 60) * (t >= o) for o in (0, .012, .024)) / 3 + np.exp(-t * 14) * .4
    return x * env * v
def hat(v=.12, d=.05, op=False):
    t = tt(d if not op else .22); return filt(noise(len(t) / SR), 'highpass', 8000) * np.exp(-t * (80 if not op else 14)) * v
def tom(m, v=.4):
    t = tt(.45); return np.sin(2 * np.pi * np.cumsum(mf(m) * (1 + .6 * np.exp(-t * 18))) / SR) * np.exp(-t * 7) * v
def bell(m, d=1.4, v=.2):
    t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) + .45 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 3) + .2 * np.sin(2 * np.pi * f * 5.2 * t) * np.exp(-t * 6)) * np.exp(-t * 2.4) * v
def grid_hum(d, v=.04):
    t = tt(d); x = sum(np.sin(2 * np.pi * 120 * k * t) / k ** 1.3 for k in range(1, 9)); return filt(x, 'lowpass', 900) * np.minimum(1, np.minimum(t / .5, (d - t) / .5)) * v
# ---------------- harmony: Em - C - G - D
CH = [[40, 64, 67, 71], [36, 64, 67, 72], [43, 62, 67, 71], [38, 62, 66, 69]]
chord = lambda t: CH[int(t // BAR) % 4]
T_CACH = W('s11', 'cachoeira') - .15
INTRO = (0, qb(S('s2')))
WATER = (qb(S('s2')), qb(T_GIRA := W('s3', 'gira') - .12))
MACH = (qb(T_GIRA), qb(S('s5')))
RISE = (qb(S('s5')), qb(W('s6', 'quinhentos')))
LINE = (qb(W('s6', 'quinhentos')), qb(S('s8')))
SUB = (qb(S('s8')), qb(S('s10')))
FIO = (qb(S('s10')), qb(S('s11')))
END = (qb(S('s11')), DUR)
inn = lambda t, r: r[0] <= t < r[1]
for b in range(int(DUR / BEAT) + 1):
    t = b * BEAT; bi = b % 4; c = chord(t)
    if t > 57.2: break
    # pads: every bar
    if bi == 0: [add(music, t, supersaw(m, BAR + .3, .05 if inn(t, INTRO) else .07)) for m in c[1:]]
    # pulsing bass (8ths) from WATER on, except INTRO
    if not inn(t, INTRO):
        half = inn(t, SUB)
        for k in range(2 if not half else 1):
            add(music, t + k * BEAT / 2, pulse_bass(c[0] + (12 if k else 0), .22, .42 if not half else .36))
    # drums
    if inn(t, INTRO):
        if bi in (0, 2) and t > 1.0: add(music, t, kick(.35))
        for k in range(4): add(music, t + k * S16, hat(.04 if k % 2 else .025))
    elif inn(t, WATER):
        add(music, t, kick(.7)); [add(music, t + k * S16, tom(c[0] + 24 - k * 2, .12)) for k in range(4) if bi == 3]
        add(music, t + BEAT / 2, hat(.09))
    elif inn(t, MACH) or inn(t, LINE) or inn(t, END):
        add(music, t, kick(.82)); add(music, t + BEAT / 2, hat(.1, .2, True) * .6)
        if bi in (1, 3): add(music, t, clap(.33))
        for k in range(4): add(music, t + k * S16, hat(.07 if k % 2 else .05))
    elif inn(t, RISE):
        add(music, t, kick(.6 + .3 * (t - RISE[0]) / max(.1, RISE[1] - RISE[0])))
        for k in range(4): add(music, t + k * S16, hat(.04 + .05 * (t - RISE[0]) / max(.1, RISE[1] - RISE[0])))
    elif inn(t, SUB):
        if bi == 0: add(music, t, kick(.6))
        if bi == 2: add(music, t, clap(.25))
        add(music, t + BEAT / 2, hat(.05))
    elif inn(t, FIO):
        add(music, t, kick(.7)); [add(music, t + k * S16, hat(.06)) for k in range(4)]
    # arps: machine (mechanical 16ths) + line + fio (accelerating = alternating current)
    if inn(t, MACH) or inn(t, LINE) or inn(t, END):
        tones = [m + 12 for m in c[1:]] + [c[1] + 24]
        for k in range(4): add(music, t + k * S16, arp(tones[(b * 4 + k) % len(tones)], .15, .07 if inn(t, LINE) else .06))
    if inn(t, FIO):
        tones = [c[1] + 12, c[1] + 24]
        for k in range(4): add(music, t + k * S16, arp(tones[k % 2], .1, .07))
    # lead motif in LINE and END (bars alternating)
    if (inn(t, LINE) or inn(t, END)) and bi == 0 and (b // 4) % 2 == 0:
        for dt, m in [(0, 76), (.75, 79), (1.5, 83), (2, 81), (3, 79)]: add(music, t + dt * BEAT, bell(m - (0 if c[0] != 36 else 0), 1.2, .09))
# riser into the 500 kV hit
d = RISE[1] - RISE[0]; tr = tt(d); rs = noise(d) * np.linspace(0, 1, len(tr)) ** 2.2
add(music, RISE[0], filt(rs, 'bandpass', [600, 7000]) * .14)
add(music, RISE[0], np.sin(2 * np.pi * np.cumsum(mf(40) * 2 ** (2 * tr / d)) / SR) * np.linspace(0, 1, len(tr)) ** 2 * .1)
# grid hum bed under the indoor / night scenes
add(music, 0, grid_hum(INTRO[1], .03)); add(music, SUB[0], grid_hum(SUB[1] - SUB[0], .035))
# drum fills
for st in (WATER[0], MACH[0], LINE[0], END[0]):
    for k in range(4): add(music, st - BEAT + k * S16, tom(52 - k * 3, .14 + k * .04))
# final resolve (G major add9) + bell
add(music, 56.0, sum(supersaw(m, 2.2, .06) for m in [55, 59, 62, 69])); add(music, 56.0, bell(83, 2.0, .16))
# ---------------- SFX (exclusive to this video), on the 16th grid
def click(v=.4, f=(2500, 7000)):
    t = tt(.05); return filt(noise(.05), 'bandpass', list(f)) * np.exp(-t * 140) * v
def plug(v=.5): a = np.zeros(int(.1 * SR)); c1 = click(v, (1500, 5000)); c2 = click(v * .7, (800, 3000)); a[:len(c1)] += c1; o = int(.03 * SR); a[o:o + len(c2)] += c2; return a
def chime(v=.3): return np.concatenate([bell(76, .5, v)[:int(S16 * SR)], bell(83, 1.0, v)])
def crackle(d=.5, v=.25):
    t = tt(d); x = noise(d) * (rng.random(len(t)) > .985) * 4; return filt(x, 'bandpass', [1500, 9000]) * np.exp(-t * 3) * v
def rush(d=2.0, v=.25, up=False):
    t = tt(d); x = filt(noise(d), 'lowpass', 1800) + .4 * filt(noise(d), 'bandpass', [2000, 5000])
    env = np.minimum(1, t / .3) * np.minimum(1, (d - t) / .6); return x * env * v
def whirr(d=2.0, v=.2):
    t = tt(d); f = mf(40) * (1 + 2.5 * np.minimum(1, t / d) ** .7); x = np.sign(np.sin(2 * np.pi * np.cumsum(f * 4) / SR)) * .3 + np.sin(2 * np.pi * np.cumsum(f) / SR)
    return filt(x, 'lowpass', 1400) * np.minimum(1, t / .2) * np.minimum(1, (d - t) / .3) * v
def tick(m, v=.12):
    t = tt(.09); return np.sin(2 * np.pi * mf(m) * t) * np.exp(-t * 45) * v
def zap_hv(v=.45):
    t = tt(.9); f = 2000 * np.exp(-t * 6) + 60; x = saw(1, np.cumsum(f) / SR) * .5 + filt(noise(.9), 'highpass', 2500) * np.exp(-t * 5)
    y = np.tanh(x * 2) * np.exp(-t * 3.5) * v; k = kick(.6) * .7; y[:len(k)] += k; return y
def sizzle(d=2.5, v=.14):
    t = tt(d); x = filt(noise(d), 'highpass', 3500) * (rng.random(len(t)) > .6); return x * np.minimum(1, t * 3) * np.minimum(1, (d - t) * 3) * v
def layer(*parts):
    n = max(int(o * SR) + len(x) for o, x in parts); out = np.zeros(n)
    for o, x in parts: i = int(o * SR); out[i:i + len(x)] += x
    return out
def ting(v=.22): return layer((0, bell(95, .9, v)), (S16, bell(100, .8, v * .7)))
def zip_(m, v=.16):
    t = tt(.25); f = mf(m) * 2 ** (t * 6); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / .25) * v
def thunk(v=.45):
    t = tt(.35); x = np.sin(2 * np.pi * np.cumsum(55 + 80 * np.exp(-t * 30)) / SR) * np.exp(-t * 12); c = click(.6, (900, 3000)); x[:len(c)] += c; return x * v
def wobble(d, v=.12):
    t = tt(d); ph = np.cumsum(2 * np.pi * (1.0 + 3.2 * t / d) * 1) / SR  # AC back-and-forth, speeding up
    x = sum(np.sin(2 * np.pi * mf(m) * t) for m in (52, 59, 64)) / 3; return x * (.5 + .5 * np.sin(np.cumsum(2 * np.pi * (2 + 10 * t / d)) / SR)) * np.minimum(1, t / .3) * np.minimum(1, (d - t) / .3) * v
def whoosh(d=.45, v=.2, up=True):
    t = tt(d); x = noise(d); out = np.zeros_like(x)
    for k in range(8):
        seg = slice(k * len(x) // 8, (k + 1) * len(x) // 8); fc = 350 * 2 ** ((k if up else 7 - k) * .6); out[seg] = filt(x, 'bandpass', [fc, fc * 2.2])[seg]
    return out * np.sin(np.pi * t / d) ** 2 * v
C = []
C += [(.25, plug(.45)), (W('s1', 'carregador') + .1, chime(.22)), (W('s1', 'energia'), zip_(64, .12)), (W('s1', 'longe') - .2, whoosh(.6, .2))]
C += [(S('s2'), kick(.8)), (S('s2') + .1, rush(3.6, .16)), (W('s2', 'metade'), bell(83, .8, .16)), (W('s2', 'hidrel'), tom(47, .3))]
C += [(W('s3', 'despenca'), rush(1.2, .26)), (T_GIRA + .1, whirr(2.4, .2)), (W('s3', 'turbina'), thunk(.35))]
pole_t0 = W('s4', 'ímãs') - .2
for k in range(int((S('s5') - pole_t0) / S16)): C.append((pole_t0 + k * S16, tick([64, 71, 67, 76][k % 4], .07 + .03 * (k % 4 == 0))))
C += [(W('s4', 'gerador'), thunk(.3)), (W('s4', 'cobre'), bell(88, .6, .14)), (W('s4', 'eletricidade') - .3, crackle(.8, .3)), (W('s4', 'eletricidade'), chime(.18))]
C += [(W('s5', 'quilômetros'), zip_(59, .12)), (W('s5', 'truque'), tick(83, .2)), (W('s5', 'truque') + S16, tick(88, .2))]
C += [(W('s6', 'transformador'), grid_hum(2.2, .12)), (W('s6', 'sobe'), zip_(52, .15)), (W('s6', 'quinhentos'), zap_hv(.5)), (W('s6', 'quinhentos') + .2, crackle(1.0, .25))]
C += [(W('s7', 'baixa', 0), ting(.18)), (W('s7', 'corrente', 1), sizzle(2.0, .14)), (W('s7', 'menos', 0), ting(.2))]
for k in range(6): C.append((W('s7', 'assim') + k * BEAT / 2, zip_(64 + [0, 3, 7, 12, 7, 3][k], .1)))
C += [(W('s8', 'subesta'), thunk(.45)), (W('s8', 'baixa'), whoosh(.6, .14, False)), (W('s8', 'baixa') + .5, crackle(.5, .18))]
C += [(W('s9', 'poste'), tick(71, .15)), (W('s9', 'cilindro'), grid_hum(1.0, .1)), (W('s9', 'duzentos'), click(.5)), (W('s9', 'duzentos') + S16, chime(.16))]
C += [(W('s10', 'corrente'), wobble(S('s11') - W('s10', 'corrente') - .2, .13)), (W('s10', 'segundo'), bell(88, .7, .16))]
C += [(S('s11') - .2, whoosh(.5, .2)), (W('s11', 'celular'), chime(.24)), (T_CACH, rush(3.2, .24)), (W('s11', 'cachoeira'), bell(76, 1.6, .18))]
for nm_t in [T_GIRA, S('s5'), S('s8'), S('s9')]: C.append((nm_t - .3, whoosh(.4, .16, False)))
for nm_t in [S('s2'), S('s10'), S('s11')]: C.append((nm_t - .4, whoosh(.55, .2, True)))
for t0, sig in C: add(sfx, max(0, q16(t0)), sig)
# ---------------- mix: duck music under the voice, normalise
voice, vsr = sf.read('assets/narracao.wav'); voice = np.interp(np.arange(N) / SR, np.arange(len(voice)) / vsr, voice)[:N]
env = filt(np.abs(voice), 'lowpass', 6); env = env / (env.max() + 1e-9)
duck = 1 - .55 * np.clip(env * 3, 0, 1)
tail = np.ones(N); tail[int(57.4 * SR):] = np.linspace(1, 0, N - int(57.4 * SR))
mix = voice * 1.0 + music * .22 * duck * tail + sfx * .85 * tail
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
sf.write('out/mix.wav', np.stack([mix, mix], 1).astype(np.float32), SR)
print('ok', len(C), 'sfx; bpm', BPM, 'peak music', np.abs(music).max(), 'sfx', np.abs(sfx).max())
