# Trilha e efeitos exclusivos do vídeo do avião (não reutilizar em outros vídeos).
# Música própria: "Céu aberto", 100 BPM, Ré lídio (clima de voo, espaço, ar).
# Cada efeito sonoro é encaixado na grade de semicolcheias da música (0,15 s).
import json
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 48000
BPM = 100.0
BEAT = 60 / BPM
SIX = BEAT / 4                       # semicolcheia
n = json.load(open('narracao.json'))
L = {l['id']: l for l in n['lines']}
DUR = n['duration']                  # 58.0
N = int(DUR * SR) + SR
rng = np.random.default_rng(1903)    # seed do voo


def W(i, w, k=0):
    ws = [x for x in L[i]['words'] if x['w'].lower().startswith(w)]
    return (ws[k] if len(ws) > k else ws[0])['start']


def q(t):                            # encaixa na grade da música
    return round(t / SIX) * SIX


def S(i): return L[i]['start']


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)


def tt(d): return np.arange(int(d * SR)) / SR


def env(d, a=.01, r=.3, shape=1.0):
    t = tt(d)
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / max(r, 1e-4))
    return e ** shape


def mtof(m): return 440 * 2 ** ((m - 69) / 12)


musL = np.zeros(N); musR = np.zeros(N); sfxL = np.zeros(N); sfxR = np.zeros(N)


def add(bufL, bufR, t0, x, g=1.0, pan=0.0):
    i = int(t0 * SR)
    if i < 0: x = x[-i:]; i = 0
    j = min(N, i + len(x)); x = x[:j - i]
    bufL[i:j] += x * g * np.sqrt((1 - pan) / 2) * 1.414
    bufR[i:j] += x * g * np.sqrt((1 + pan) / 2) * 1.414


def M(t0, x, g=1.0, pan=0.0): add(musL, musR, t0, x, g, pan)
def X(t0, x, g=1.0, pan=0.0): add(sfxL, sfxR, q(t0), x, g, pan)


# ------------------------------------------------------------------ MÚSICA
# progressão (2 compassos cada): Dmaj7 - Bm7 - Gmaj7(#11) - Asus4/A
CH = [[50, 54, 57, 61, 64], [47, 50, 54, 57, 62], [43, 47, 50, 54, 61], [45, 50, 52, 57, 64]]
BAR = 4 * BEAT
nbars = int(np.ceil(DUR / BAR)) + 1
sec = lambda t: ('intro' if t < S('s2') else 'pulse' if t < S('s3') else 'tunel' if t < S('s8') else
                 'carro' if t < S('s9') else 'decola' if t < S('s10') else 'cruzeiro' if t < S('s11') else
                 'pouso' if t < S('s12') else 'final')


def pad_note(f, d):
    t = tt(d); x = np.zeros_like(t)
    for det in (-.08, 0, .07):     # saw desafinado, suave
        ph = (t * f * (1 + det / 100 * 12)) % 1
        x += 2 * ph - 1
    x = lp(x, 1500) * (.85 + .15 * np.sin(t * .7))
    a = np.minimum(1, t / 1.2) * np.minimum(1, (d - t) / 1.0)
    return x * a * .06


for b in range(0, nbars, 2):
    t0 = b * BAR; c = CH[(b // 2) % 4]; s = sec(t0 + .01)
    g = {'intro': .9, 'pulse': .8, 'tunel': .55, 'carro': .7, 'decola': .9, 'cruzeiro': .8, 'pouso': .65, 'final': 1.1}[s]
    for k, m in enumerate(c):
        M(t0, pad_note(mtof(m + 12 if k > 2 else m), 2 * BAR + 1.0), g, pan=(k - 2) * .25)
    # baixo sub (fundamental)
    tb = tt(2 * BAR); fb = mtof(c[0] - 12)
    if s not in ('intro',):
        bass = np.sin(2 * np.pi * fb * tb) * .12 * np.minimum(1, tb / .05) * np.minimum(1, (2 * BAR - tb) / .2)
        M(t0, bass, {'final': .7}.get(s, 1.0))


def bell(f, d=1.6, g=1.0):
    t = tt(d)
    x = np.sin(2 * np.pi * f * t + 1.4 * np.sin(2 * np.pi * f * 3.5 * t) * np.exp(-t * 4))
    return x * np.exp(-t * 3) * np.minimum(1, t / .004) * .14 * g


def pluck(f, d=.5):
    t = tt(d); x = np.zeros_like(t)
    for h in range(1, 7): x += np.sin(2 * np.pi * f * h * t) / h * np.exp(-t * (6 + h * 3))
    return x * np.minimum(1, t / .002) * .1


# arpejo em semicolcheias/colcheias, padrão por seção
ARP = [0, 2, 3, 4, 3, 2, 1, 2]
nb = int(DUR / BEAT) + 1
for i in range(nb * 4):
    t0 = i * SIX; s = sec(t0)
    if t0 >= DUR - .3: break
    c = CH[int(t0 // (2 * BAR)) % 4]
    if s == 'intro':
        if i % 8 == 0: M(t0, bell(mtof(c[ARP[(i // 8) % 8] % 5] + 24), 2.2), .7, pan=np.sin(i) * .5)
    elif s in ('pulse', 'carro', 'cruzeiro'):
        if i % 2 == 0: M(t0, pluck(mtof(c[ARP[(i // 2) % 8] % 5] + 12)), .9, pan=.35 * np.sin(i * .7))
    elif s == 'tunel':        # textura "laboratório": semicolcheias abafadas
        M(t0, lp(pluck(mtof(c[ARP[i % 8] % 5] + 12), .35), 1800), .75 if i % 4 == 0 else .45, pan=.5 * np.sin(i * 1.3))
    elif s == 'decola':
        M(t0, pluck(mtof(c[ARP[i % 8] % 5] + 12 + (12 if i % 8 == 7 else 0))), 1.0, pan=.4 * np.sin(i * .9))
    elif s == 'pouso':
        if i % 4 == 0: M(t0, pluck(mtof(c[ARP[(i // 4) % 8] % 5] + 12), .8), .8)
    elif s == 'final':
        if i % 8 == 0: M(t0, bell(mtof(c[ARP[(i // 8) % 8] % 5] + 24), 2.5), .9, pan=np.sin(i) * .4)


# bateria leve (bumbo eletrônico macio, shaker de vento, palmas)
def kick(g=1.0):
    t = tt(.4); f = 48 + 90 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * .5 * g


def shaker():
    return hp(rng.standard_normal(int(.06 * SR)), 6000) * env(.06, .005, .02) * .05


def clap():
    x = bp(rng.standard_normal(int(.25 * SR)), 900, 3000) * env(.25, .002, .07)
    return x * .18


for i in range(nb * 4):
    t0 = i * SIX; s = sec(t0)
    if t0 >= DUR - .2: break
    beat, sub = divmod(i, 4)
    if s == 'pulse':
        if sub == 0 and beat % 2 == 0: M(t0, kick(.7))
        if sub == 2: M(t0, shaker(), 1.0, .3)
    elif s == 'tunel':
        if sub == 0 and beat % 4 == 0: M(t0, kick(.6))
        if sub in (1, 3): M(t0, shaker(), .6, -.3)
    elif s == 'carro':
        if sub == 0 and beat % 2 == 0: M(t0, kick(.7))
        if sub == 0 and beat % 2 == 1: M(t0, clap(), .8)
        M(t0, shaker(), .5 + .4 * (sub == 2), .4 * np.sin(i))
    elif s == 'decola':
        if sub == 0: M(t0, kick(1.0))
        if sub == 0 and beat % 2 == 1: M(t0, clap(), 1.0)
        M(t0, shaker(), .9, .3 * np.sin(i * 1.7))
    elif s == 'cruzeiro':
        if sub == 0 and beat % 2 == 0: M(t0, kick(.8))
        if sub == 0 and beat % 2 == 1: M(t0, clap(), .7)
        if sub == 2: M(t0, shaker(), .8)
    elif s == 'pouso':
        if sub == 0 and beat % 4 == 0: M(t0, kick(.6))


# rufo de tom subindo até a decolagem (termina no tempo de "hora")
th = q(W('s9', 'hora'))
for k in range(8):
    t0 = th - (8 - k) * SIX; f0 = 90 + k * 12
    t = tt(.3); tom = np.sin(2 * np.pi * np.cumsum(f0 + 60 * np.exp(-t * 20)) / SR) * np.exp(-t * 10) * .22
    M(t0, tom, .5 + k * .07, pan=-.5 + k * .14)

# ------------------------------------------------------------------ EFEITOS (todos na grade)
def noise(d): return rng.standard_normal(int(d * SR))


def sweep_bp(d, f0, f1, q_=.35):
    x = noise(d); y = np.zeros_like(x); seg = int(.02 * SR)
    for a in range(0, len(x), seg):
        u = a / len(x); fc = f0 * (f1 / f0) ** u
        y[a:a + seg] = bp(x[max(0, a - 2000):a + seg], fc * (1 - q_), fc * (1 + q_))[-len(x[a:a + seg]):]
    return y


def gust(d=.6, up=True):        # rajada de vento das transições
    y = sweep_bp(d, 400 if up else 2500, 2500 if up else 300)
    t = tt(d); e = np.sin(np.pi * np.minimum(1, t / d)) ** 2
    return y * e * .5


def jet_flyby(d=5.0, peak=2.8):
    t = tt(d); rum = lp(noise(d), 300, 4) * 2.5
    hiss = sweep_bp(d, 900, 350, .5)
    whine = np.sin(2 * np.pi * np.cumsum(2600 * (1 + .04 * np.tanh((peak - t) * 2))) / SR) * .05
    e = 1 / (1 + ((t - peak) / .9) ** 2)
    return (rum * .5 + hiss * .9 + whine) * e


def boom(g=1.0):
    t = tt(1.4); f = 32 + 60 * np.exp(-t * 6)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.5) + lp(noise(1.4), 200) * np.exp(-t * 5) * .6) * .6 * g


def thud():                     # passo de elefante
    t = tt(.35); f = 55 + 40 * np.exp(-t * 25)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) + lp(noise(.35), 400) * .5) * np.exp(-t * 12) * .45


def nope():                     # buzina grave de "errado"
    t = tt(.16); x = np.sign(np.sin(2 * np.pi * 155 * t)) * .5 + np.sign(np.sin(2 * np.pi * 147 * t)) * .5
    return lp(x, 1200) * env(.16, .005, .1) * .18


def shimmer(notes, d=1.4):
    t = tt(d); x = np.zeros_like(t)
    for k, m in enumerate(notes):
        tk = np.maximum(0, t - k * SIX / 2)
        x += np.sin(2 * np.pi * mtof(m) * tk) * np.exp(-tk * 3) * (tk > 0)
    return x * .09


def slice_():                   # lâmina cortando metal
    t = tt(.5); ring = np.sin(2 * np.pi * 2350 * t) * np.exp(-t * 7) + np.sin(2 * np.pi * 3720 * t) * np.exp(-t * 9) * .6
    return (hp(noise(.5), 3000) * env(.5, .002, .05) * 1.2 + ring * .35) * .4


def tick(m): return np.sin(2 * np.pi * mtof(m) * tt(.12)) * env(.12, .002, .04) * .16


def ping(m, d=1.4):
    t = tt(d); return (np.sin(2 * np.pi * mtof(m) * t) + .3 * np.sin(2 * np.pi * mtof(m) * 2.01 * t)) * np.exp(-t * 2.2) * np.minimum(1, t / .003) * .17


def rise(d, f0, f1):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / d) ** 1.5 * .13


def airflow(d, f=1200):         # fluxo de ar do túnel
    x = bp(noise(d), f * .5, f * 1.6); t = tt(d)
    return x * (.75 + .25 * np.sin(2 * np.pi * .4 * t)) * np.minimum(1, t / 1.0) * np.minimum(1, (d - t) / .8) * .12


def spool(d):                   # turbina acelerando
    t = tt(d); f = 70 + 120 * (t / d) ** 1.4; ph = np.cumsum(f) / SR
    x = sum(np.sin(2 * np.pi * ph * h) / h for h in range(1, 9))
    w = np.sin(2 * np.pi * np.cumsum(1800 + 1800 * (t / d)) / SR) * .15
    return (lp(x, 900) * .25 + lp(noise(d), 600) * .4 + w) * np.minimum(1, t / .4) * .5


def whine(d, f0, f1, am=9):     # hidráulico dos flaps / zumbido da turbina
    t = tt(d); f = f0 + (f1 - f0) * np.minimum(1, t / (d * .8))
    x = (np.sin(2 * np.pi * np.cumsum(f) / SR) + .4 * np.sin(2 * np.pi * np.cumsum(2 * f) / SR)) * (1 + .3 * np.sin(2 * np.pi * am * t))
    return x * np.minimum(1, t / .08) * np.minimum(1, (d - t) / .15) * .08


def clunk():
    t = tt(.3); return (lp(noise(.3), 900) * 1.2 + np.sin(2 * np.pi * 120 * t)) * np.exp(-t * 22) * .35


def chirp():                    # pneu tocando a pista
    t = tt(.35); return bp(noise(.35), 1500, 4000) * np.exp(-t * 9) * .3 + lp(noise(.35), 150) * np.exp(-t * 8) * .5


# s1: aproximação do jumbo
X(S('s1'), lp(noise(7.6), 500) * np.minimum(1, tt(7.6) / 2) * .06)           # ar ambiente do aeroporto
X(4.5, jet_flyby(5.0, 2.8), .9, 0)                                            # passa por cima em ~7,3 s
add(sfxL, sfxR, q(4.5) + 2.2, jet_flyby(2.5, .9) * .5, 1.0, .7)               # cauda do som indo pra direita
X(W('s1', 'toneladas'), boom(.8))
for k in range(8): X(W('s1', 'tipo') - .1 + k * 2 * SIX, thud(), .8 + .05 * k, pan=-.6 + k * .17)
# transições: rajadas que terminam no corte
for c in ['s2', 's8', 's9', 's10', 's11']: X(S(c) - .45, gust(.6, True), .85, pan=.3)
for c in ['s3', 's12']: X(S(c) - .75, gust(.9, False), 1.0, pan=-.2)
# s2
X(W('s2', 'motor') + .35, nope(), 1.0)
X(W('s2', 'asa'), shimmer([69, 73, 76, 81]), 1.0, .2)
X(S('s2'), lp(noise(S('s3') - S('s2')), 700) * .05)                           # vento de cruzeiro
# s3..s7 túnel
X(W('s3', 'corta'), slice_(), 1.0)
X(W('s3', 'curvada'), tick(78), 1.0, -.3); X(W('s3', 'curvada') + SIX, tick(81), .8, -.2)
X(W('s3', 'reta'), tick(66), 1.0, .3)
X(W('s3', 'aerofólio'), shimmer([62, 69, 73, 78], 1.8), 1.0)
X(S('s4') - .2, airflow(S('s8') - S('s4'), 1300), 1.0)
X(W('s4', 'rápido'), rise(.6, 900, 2400), .8, -.4)
X(W('s4', 'menos'), ping(81), 1.0, -.3)
X(W('s5', 'devagar'), rise(.6, 500, 260), .8, .4)
X(W('s5', 'mais'), ping(50, 1.8), 1.2, .3)
X(W('s6', 'pra'), rise(1.2, 220, 880), 1.1)
X(W('s6', 'sustentação'), shimmer([62, 66, 69, 74, 78], 2.0), 1.0)
X(W('s7', 'baixo') - .2, gust(.7, False), .7, .5)
X(W('s7', 'cima'), rise(.6, 440, 1320), .7)
# s8 carro
X(S('s8'), lp(noise(S('s9') - S('s8')), 180, 4) * .35 * np.minimum(1, tt(S('s9') - S('s8')) / .3))  # ronco da estrada
X(S('s8') + .3, bp(noise(5.2), 300, 1800) * np.minimum(1, tt(5.2) / 1.2) * np.minimum(1, (5.2 - tt(5.2)) / .4) * .12, 1.0, .3)
X(W('s8', 'inclina'), tick(74), .9)
X(W('s8', 'levanta'), rise(.7, 300, 1200), 1.0)
# s9 decolagem
tLO = q(W('s9', 'hora') + .1)
X(S('s9'), spool(tLO - S('s9') + .3), 1.0)
for k in range(int((tLO - S('s9')) / BEAT)): X(S('s9') + k * BEAT, thud(), .35)   # juntas da pista no tempo
X(tLO, boom(.7)); X(tLO, hp(noise(1.6), 4000) * np.exp(-tt(1.6) * 2.5) * .1)       # prato/ar soltando
X(W('s9', 'pista'), gust(1.2, False), .8, -.3)
# s10 motor
X(S('s10'), whine(S('s11') - S('s10'), 3200, 3400, 31) * .6 + lp(noise(S('s11') - S('s10')), 400) * .1, 1.0, .2)
X(W('s10', 'levantam') + .35, nope(), 1.0)
X(W('s10', 'empurram'), gust(.8, True), 1.0, .6)
# s11 flaps + toque na pista
tf = W('s11', 'flaps')
X(tf - .1, whine(1.2, 300, 520, 14), 1.2, .3); X(tf + 1.1, clunk(), 1.0, .3)
X(L['s11']['end'] + .1, chirp(), .9)
# s12 final
X(S('s12'), lp(noise(DUR - S('s12')), 500) * .05 * np.minimum(1, (DUR - S('s12') - tt(DUR - S('s12'))) / 1.5))
X(W('s12', 'carregando'), shimmer([62, 69, 74, 78, 81, 86], 2.6), 1.0)

# ------------------------------------------------------------------ MIX
sr0, vo = wavfile.read('assets/narracao.wav'); vo = vo.astype(np.float64)
if vo.ndim > 1: vo = vo.mean(1)
vo /= 32768.0
if sr0 != SR:
    from scipy.signal import resample_poly
    vo = resample_poly(vo, SR, sr0)
vo = np.pad(vo, (0, max(0, N - len(vo))))[:N]
e = np.abs(vo); win = int(.05 * SR); e = np.convolve(e, np.ones(win) / win, 'same')
duck = 1 - .55 * np.clip(e / (e.max() * .25 + 1e-9), 0, 1)
duck = np.convolve(duck, np.ones(int(.15 * SR)) / int(.15 * SR), 'same')
fade = np.minimum(1, (DUR - np.arange(N) / SR) / 1.2).clip(0, 1)
mus_g, sfx_g = .24, .38
Lc = vo + (musL * mus_g + sfxL * sfx_g * (.6 + .4 * duck)) * duck * fade
Rc = vo + (musR * mus_g + sfxR * sfx_g * (.6 + .4 * duck)) * duck * fade
out = np.stack([Lc, Rc], 1)[:int(DUR * SR)]
out /= max(1.0, np.abs(out).max() / .95)
wavfile.write('out/trilha.wav', SR, (out * 32767).astype(np.int16))
print('ok', out.shape[0] / SR, 's  BPM', BPM)
