# Trilha própria do "60 segundos sem atrito": "Contagem" — Mi menor, 120 bpm (2 batidas = 1 s, então o tique do
# relógio cai no tempo). Pizzicato, marimba de vidro, baixo synth, tique-taque no lugar do chimbal.
# Efeitos exclusivos deste vídeo, todos afinados em Mi menor e encaixados na grade de semicolcheias (0,125 s).
# Saída: out/mix_body.wav (0-58 s, voz+trilha+efeitos) e out/mix_end.wav (58-60 s, por cima da vinheta zuum.).
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
SR = 48000; BPM = 120; BEAT = 60 / BPM; BAR = 4 * BEAT; S16 = BEAT / 4
n = json.load(open('narracao.json')); L = {l['id']: l for l in n['lines']}; IDS = [l['id'] for l in n['lines']]; DUR = n['duration']
S = lambda i: L[i]['start']; E = lambda i: L[i]['end']
def T(i): k = IDS.index(i); return 0 if k == 0 else (E(IDS[k - 1]) + S(i)) / 2
def W(i, w, k=0):
    ws = [x for x in L[i]['words'] if x['w'].lower().startswith(w)]; return (ws[k] if len(ws) > k else ws[0])['start']
q16 = lambda t: round(t / S16) * S16
qb = lambda t: round(t / BEAT) * BEAT
TOT = 60.0; N = int(TOT * SR); music = np.zeros(N); sfx = np.zeros(N)
rng = np.random.default_rng(11)
mf = lambda m: 440 * 2 ** ((m - 69) / 12)
tt = lambda d: np.arange(int(d * SR)) / SR
noise = lambda d: rng.standard_normal(int(d * SR))
def add(buf, t0, sig, g=1.0):
    i = int(round(t0 * SR))
    if i >= len(buf) or i + len(sig) <= 0: return
    s = sig[max(0, -i):]; i = max(i, 0); e = min(len(buf), i + len(s)); buf[i:e] += s[:e - i] * g
def filt(x, kind, f, order=2): return sosfilt(butter(order, f, btype=kind, fs=SR, output='sos'), x)
# ---------------- instruments
def pizz(m, v=.3):  # plucked string with body resonance
    d = .45; t = tt(d); f = mf(m); x = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (14 + 9 * k)) / k for k in range(1, 6))
    return filt(x, 'bandpass', [180, 4200]) * (1 - np.exp(-t * 900)) * v
def marimba(m, d=.9, v=.22):  # glassy bar: inharmonic partials
    t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) * np.exp(-t * 4) + .35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 11) + .12 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t * 25)) * (1 - np.exp(-t * 600)) * v
def sbass(m, d=.45, v=.5):
    t = tt(d); f = mf(m); saw = 2 * ((f * t) % 1) - 1; return filt(saw, 'lowpass', 600 + 1400 * np.exp(-3)) * np.exp(-t * 4) * (1 - np.exp(-t * 300)) * v
def kick(v=.8):
    t = tt(.32); return np.sin(2 * np.pi * np.cumsum(48 + 110 * np.exp(-t * 34)) / SR) * np.exp(-t * 10) * v
def tick(hi=True, v=.2):  # clock tick / tock
    t = tt(.045); f = 3800 if hi else 2600; return (filt(noise(.045), 'bandpass', [f * .7, f * 1.4]) * .6 + np.sin(2 * np.pi * f * t) * .5) * np.exp(-t * 160) * v
def snap(v=.3):
    t = tt(.18); return (filt(noise(.18), 'bandpass', [1200, 5200]) * np.exp(-t * 32) + .3 * np.sin(2 * np.pi * 220 * t) * np.exp(-t * 40)) * v
def pad(ms, d, v=.05):
    t = tt(d); x = sum(np.sin(2 * np.pi * mf(m) * t + .3 * np.sin(2 * np.pi * .3 * t + m)) for m in ms) / len(ms)
    return filt(x, 'lowpass', 1800) * np.minimum(1, np.minimum(t / .6, (d - t) / .6)) * v
def bowed(m, d, v=.25):  # violin-ish: saw + vibrato, formant filtered
    t = tt(d); f = mf(m) * (1 + .006 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t * 2)); ph = np.cumsum(f) / SR
    x = 2 * (ph % 1) - 1; x = filt(x, 'bandpass', [450, 3800]) + .3 * filt(x, 'bandpass', [2500, 3200])
    return x * np.minimum(1, t * 8) * v
# ---------------- harmony: Em - C - Am - B7
CH = [[40, 64, 67, 71], [36, 64, 67, 72], [45, 64, 69, 72], [47, 63, 66, 71]]
ARP = [[64, 67, 71, 76], [64, 67, 72, 76], [64, 69, 72, 76], [63, 66, 71, 75]]
chord = lambda t: int(t // BAR) % 4
tMudo = W('s9', 'mudo'); MUTE = (q16(tMudo), q16(T('s10')))
MICRO = (qb(T('s5')), qb(T('s6'))); FINAL = (qb(T('s11')), DUR)
inn = lambda t, r: r[0] <= t < r[1]
for b in range(int(DUR / BEAT)):
    t = b * BEAT; bi = b % 4; c = chord(t)
    muted = inn(t, MUTE); intro = t < 4.0
    # clock: tick on beats (the timer seconds land on even beats), tock on offbeats
    add(music, t, tick(bi % 2 == 0, .22 if bi % 2 == 0 else .14))
    if inn(t, FINAL): [add(music, t + k * S16, tick(True, .07)) for k in (1, 3)]
    if muted: continue
    if not intro:
        if bi in (0, 2): add(music, t, kick(.75 if not inn(t, MICRO) else .4))
        if bi in (1, 3): add(music, t, snap(.22))
        root = CH[c][0]; add(music, t, sbass(root + (12 if bi == 2 else 0), .4, .42))
        if bi == 1: add(music, t + BEAT * .75, sbass(root + 7, .2, .3))
    # pizzicato: 8th-note ostinato on chord tones
    tones = CH[c][1:]
    for k in range(2): add(music, t + k * BEAT / 2, pizz(tones[(b * 2 + k) % 3] - (12 if k else 0), .2 if intro else .26))
    # glass marimba 16th arps in the micro world and in the final rush
    if inn(t, MICRO) or inn(t, FINAL):
        for k in range(4): add(music, t + k * S16, marimba(ARP[c][(b * 4 + k) % 4] + 12, .5, .11))
    elif bi == 0 and (b // 4) % 2 == 1 and not intro:
        for j, (dt, m) in enumerate([(0, 76), (.5, 79), (1, 83), (2.5, 81)]): add(music, t + dt * BEAT, marimba(m - (1 if c == 3 and m == 76 else 0), .8, .13))
# pads per bar
for bar in range(int(DUR / BAR) + 1):
    t = bar * BAR
    if not inn(t, MUTE) and not inn(t + BAR * .5, MUTE): add(music, t, pad(CH[bar % 4][1:], BAR + .3, .045))
# final rush riser 55-58
d = DUR - FINAL[0]; tr = tt(d); add(music, FINAL[0], filt(noise(d), 'bandpass', [700, 7000]) * (tr / d) ** 2 * .1)
music[int(DUR * SR):] = 0  # music stops dead at the cut to the zuum. closing
# ---------------- SFX
def layer(parts):
    n = max(int(o * SR) + len(x) for o, x in parts); out = np.zeros(n)
    for o, x in parts: i = int(o * SR); out[i:i + len(x)] += x
    return out
def whoosh(d=.5, v=.25, up=True):
    t = tt(d); x = noise(d); out = np.zeros_like(x)
    for k in range(8):
        seg = slice(k * len(x) // 8, (k + 1) * len(x) // 8); fc = 400 * 2 ** ((k if up else 7 - k) * .6); out[seg] = filt(x, 'bandpass', [fc, fc * 2.2])[seg]
    return out * np.sin(np.pi * t / d) ** 2 * v
def iceSweep(v=.35):  # the friction vanishing: glassy shimmer + airy sweep
    return layer([(0, whoosh(1.4, v * .6, True))] + [(k * S16, marimba(m, 1.6, v * .5)) for k, m in enumerate([76, 83, 88, 91, 95, 100])])
def glide(d, v=.08, f0=900):  # smooth frictionless slide (soft airy hiss, no scrape)
    t = tt(d); return filt(noise(d), 'bandpass', [f0, f0 * 2.5]) * np.sin(np.pi * t / d) * v
def thud(v=.4, f=70):
    t = tt(.4); return np.sin(2 * np.pi * np.cumsum(f + 60 * np.exp(-t * 20)) / SR) * np.exp(-t * 10) * v
def bonk(v=.45):  # head vs metal post, pitched E
    t = tt(1.2); f = mf(76); x = (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 3) + .3 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 6)) * np.exp(-t * 3.5) * v
    x[:len(t)] += np.pad(thud(.3, 120), (0, len(t)))[:len(t)]; return x
def boing(v=.25):
    t = tt(.5); f = mf(64) * (1 + .5 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 5)); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5) * v
def engine(d, v=.12):
    t = tt(d); f = 55 + 25 * t / d; ph = np.cumsum(f) / SR; x = 2 * (ph % 1) - 1 + .5 * (2 * ((ph * 2.02) % 1) - 1)
    return filt(x, 'lowpass', 900) * np.minimum(1, t * 3) * (.4 + .6 * (t / d) ** 2) * v
def crunch(v=.5):  # car into cardboard boxes
    return layer([(0, filt(noise(.5), 'lowpass', 2500) * np.exp(-tt(.5) * 9) * v), (0, thud(v * .9, 55)), (.06, thud(v * .5, 90)), (.13, filt(noise(.25), 'bandpass', [400, 1800]) * np.exp(-tt(.25) * 14) * v * .6)])
def flap(v=.25): t = tt(.12); return filt(noise(.12), 'bandpass', [300, 1500]) * np.exp(-t * 30) * v
def popB(m, v=.22): t = tt(.12); f = mf(m) * (1 + 2 * t / .12); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / .12) * v
def chime(ms, v=.14): return layer([(k * S16, marimba(m, 1.0, v)) for k, m in enumerate(ms)])
def zip_(d=.6, v=.18, up=False):
    t = tt(d); f = mf(83) * 2 ** ((-1 if not up else 1) * 1.5 * t / d); x = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * (np.sin(2 * np.pi * 38 * t) > 0)
    return filt(x, 'bandpass', [800, 5000]) * np.sin(np.pi * t / d) * v
def screw(m, v=.22):  # squeaky turn + tink
    t = tt(.32); f = mf(m) * (1 + .03 * np.sin(2 * np.pi * 30 * t)); sq = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / .32) * .5
    return (sq + .6 * np.sin(2 * np.pi * mf(m + 24) * t) * np.exp(-t * 30)) * v
def clatter(v=.5):  # wooden sign hitting the sidewalk
    return layer([(0, thud(v, 80)), (0, filt(noise(.35), 'bandpass', [500, 3000]) * np.exp(-tt(.35) * 16) * v * .7), (.11, thud(v * .45, 110)), (.18, filt(noise(.2), 'bandpass', [700, 3000]) * np.exp(-tt(.2) * 20) * v * .4)])
def unravel(v=.16): return layer([(k * S16, pizz(m, v)) for k, m in enumerate([83, 79, 76, 71, 67, 64, 59, 55])])
def clack(v=.7):  # friction returns: hard mechanical clack + everything stopping at once
    t = tt(.25); c = filt(noise(.25), 'bandpass', [1500, 6000]) * np.exp(-t * 60) * v + np.sin(2 * np.pi * 180 * t) * np.exp(-t * 50) * v * .6
    return layer([(0, c), (0, thud(v * .8, 60)), (.02, filt(noise(.3), 'lowpass', 3000) * np.exp(-tt(.3) * 14) * v * .5)])
# event times (same formulas as scene.js)
tStep = W('s2', 'tenta'); tSlip = W('s2', 'empurra') - .15; tSplit = W('s2', 'escorrega') + .2
tFall = T('s3') + .25; tLand = tFall + .55; X_LAND = .35; X_STOP = 3.4 - 1.02; tBonk = tLand + (X_STOP - X_LAND) / 1.15
tCar0 = T('s4') - .2; tHit = tCar0 + (3.3 + 40) / 13
tScrew = [W('s7', 'parafuso') + .1 + i * .25 for i in range(4)]; tSignFall = W('s7', 'despenca') - .05; tSignLand = tSignFall + np.sqrt(2 * 3.49 / 9.8)
tThrow = W('s10', 'joga') + .2
C = []
C += [(.12, iceSweep())]
C += [(tSlip, glide(1.2, .09, 1400)), (tSlip + .1, boing(.18)), (W('s2', 'escorrega'), zip_(.5, .12))]
C += [(tLand, thud(.45, 60)), (tLand + .05, glide(tBonk - tLand, .08, 700)), (tBonk, bonk(.42))]
C += [(tCar0 + .2, engine(tHit - tCar0 - .2, .16)), (tHit, crunch(.55))]
C += [(tHit + .55 + k * .25, thud(.16, 95 + 12 * k)) for k in range(4)]
C += [(T('s5') - .4, whoosh(.55, .22, True)), (W('s5', 'montanhas'), chime([64, 71, 76])), (W('s5', 'átomos'), chime([76, 79, 83, 88], .12))]
C += [(W('s5', 'acabou') + k * S16, popB(83 + (k % 3) * 3, .2)) for k in range(5)] + [(W('s5', 'acabou') + .4, glide(1.4, .08, 1100))]
C += [(T('s6') - .4, whoosh(.5, .2, True)), (W('s6', 'desamarra') - .1, zip_(.9, .16)), (W('s6', 'nó'), flap(.25))]
C += [(T('s7') - .4, whoosh(.5, .2, False))] + [(ts, screw(76 + 3 * (i % 2), .2)) for i, ts in enumerate(tScrew)] + [(tSignLand, clatter(.5)), (tSignLand + .2, glide(1.5, .05, 800))]
C += [(T('s8') - .4, whoosh(.5, .2, True)), (W('s8', 'sem') - .3, unravel(.15)), (W('s8', 'desmanchar'), unravel(.12))]
C += [(T('s9') - .4, whoosh(.5, .2, False))]
C += [(T('s10') - .3, whoosh(.4, .16, False)), (tThrow - .1, whoosh(.35, .25, True)), (tThrow + .6, glide(3.0, .045, 600))]
C += [(T('s11') - .3, whoosh(.4, .16, True))]
for t0, sig in C: add(sfx, max(0, q16(t0)), sig)
# the violin: a bowed E5 that dies at "mudo" (the bow can't grab the string)
vs = q16(T('s9') + .2); add(sfx, vs, bowed(76, MUTE[0] - vs, .12) * np.minimum(1, (MUTE[0] - vs - tt(MUTE[0] - vs)) / .08))
# end over the zuum. closing: tick 58.0, tock 58.5, tick 59.0, tock 59.5, CLACK 59.75
add(sfx, 58.0, tick(True, .45)); add(sfx, 58.5, tick(False, .3)); add(sfx, 59.0, tick(True, .5)); add(sfx, 59.5, tick(False, .35)); add(sfx, 59.75, clack(.75))
# ---------------- mix
voice, vsr = sf.read('assets/narracao.wav')
voice = np.interp(np.arange(N) / SR, np.arange(len(voice)) / vsr, voice); voice[int(DUR * SR):] = 0
env = filt(np.abs(voice), 'lowpass', 6); env = env / (env.max() + 1e-9); duck = 1 - .5 * np.clip(env * 3, 0, 1)
mix = voice * 1.0 + music * .24 * duck + sfx * .85
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
st = np.stack([mix, mix], 1).astype(np.float32)
sf.write('out/mix_body.wav', st[:int(DUR * SR)], SR); sf.write('out/mix_end.wav', st[int(DUR * SR):], SR)
print('ok', len(C), 'sfx; bpm', BPM, 'tBonk', round(tBonk, 2), 'tHit', round(tHit, 2), 'tThrow', round(tThrow, 2))
