# Trilha própria do "60 segundos sem tensão superficial": "Pele d'água" — Fá maior, 84 bpm. Harpa, copos de cristal com água
# (glass harp), contrabaixo com arco e percussão de gotas. Efeitos exclusivos, na grade de semicolcheias e afinados em Fá.
from som import *
BPM = 84; B = 60 / BPM; BAR = 4 * B; S16 = B / 4; q16 = lambda t: round(t / S16) * S16
music = np.zeros((N, 2)); sfx = np.zeros((N, 2))
def harp(m, v=.3, d=2.4):
    t = tt(d); f = mf(m); x = sum(np.sin(2 * np.pi * f * k * (1 + .0004 * k * k) * t + k) * np.exp(-t * (1.6 + 1.5 * k)) / k ** 1.25 for k in range(1, 9)); return x * (1 - np.exp(-t * 1400)) * v
def glassh(m, d, v=.1):  # wet finger on a crystal rim: slow swell, beating partials
    t = tt(d); f = mf(m); vib = 1 + .0025 * np.sin(2 * np.pi * 4.6 * t); x = osc(f * vib, d) + .32 * osc(f * 2.003, d) + .12 * osc(f * 3.01 * vib, d) + .5 * osc(f * 1.0035, d)
    return x * np.clip(t / (d * .35), 0, 1) ** 1.5 * np.clip((d - t) / (d * .4), 0, 1) * v * (1 + .15 * np.sin(2 * np.pi * 5.5 * t))
def bass(m, d, v=.32):  # bowed double bass
    t = tt(d); f = mf(m) * (1 + .003 * np.sin(2 * np.pi * 5 * t)); ph = np.cumsum(f) / SR; x = filt(2 * (ph % 1) - 1, 'lowpass', 520) + .5 * np.sin(2 * np.pi * ph); return x * np.clip(t / .12, 0, 1) * np.clip((d - t) / .18, 0, 1) * v
def drop(m, v=.3, d=.22):  # a water drop: fast upward chirp
    t = tt(d); f = mf(m) * (1 + .9 * (1 - np.exp(-t * 26))); return osc(f, d) * np.exp(-t * 24) * (1 - np.exp(-t * 900)) * v
def thump(v=.5): t = tt(.35); return osc(52 + 60 * np.exp(-t * 30), .35) * np.exp(-t * 11) * v
# harmony: Fmaj7 - Dm7 - Bbmaj7 - C6/9 ; the lung section floats over Bb - F ; last bars lift to F
CH = [[41, 53, 57, 60, 64], [38, 53, 57, 60, 62], [34, 53, 58, 62, 65], [36, 52, 55, 62, 67]]
MEL = [[76, 72, 69, 72], [74, 77, 74, 69], [70, 74, 77, 81], [79, 76, 74, 72]]
tMic = [(T('s3'), T('s4')), (W('s6', 'pontinhas'), T('s7')), (W('s9', 'essa'), T('s11'))]; tEnd = T('s11')
inn = lambda t: any(a <= t < b for a, b in tMic)
for b in range(int(DUR / B) + 1):
    t = b * B; bar = b // 4; k = b % 4; c = CH[bar % 4]; ton = c[1:]
    if t >= DUR: break
    intro = t < 2 * BAR; last = t >= tEnd; mic = inn(t)
    if k == 0: add(music, t, bass(c[0], BAR * .96, .36 if not intro else .22)); [add(music, t, glassh(m + 12, BAR * 1.15, .055), 1, p) for m, p in zip(ton[1:4], (-.6, 0, .6))]
    if last and t > W('s11', 'pele') - .1:
        [add(music, t + j * S16, harp([65, 69, 72, 76, 77, 81, 84, 88][(b * 4 + j) % 8], .2), 1, .5 - j * .3) for j in range(4)]; continue
    # harp: broken chords in 16ths, sparser in the macro shots
    pat = [0, 2, 1, 3] if not mic else [0, None, 3, None]
    for j, p in enumerate(pat):
        if p is None: continue
        add(music, t + j * S16, harp(ton[(p + k) % 4] + (12 if (j + k) % 3 == 0 else 0), .2 if intro else .25), 1, -.4 + .27 * j)
    # crystal melody every other pair of bars
    if (bar % 4) in (1, 2, 3) and not intro: add(music, t, glassh(MEL[bar % 4][k] + (12 if mic else 0), B * 1.7, .1), 1, .25)
    # drops as percussion
    if not intro:
        add(music, t, thump(.42 if k in (0, 2) else .12)); add(music, t + 2 * S16, drop(77 if k % 2 else 84, .16), 1, .5); add(music, t + 3 * S16, drop([89, 81, 86, 93][k], .09), 1, -.5)
        if k in (1, 3): add(music, t, filt(noise(.12), 'highpass', 5200) * np.exp(-tt(.12) * 45) * .12)
music = reverb(music, 2.8, .32); music[int(DUR * SR):] = 0
# ---------------- SFX
def shimmer(ms, v=.12, rev=False, gap=S16):
    x = layer([(i * gap, glassh(m, .9, v)) for i, m in enumerate(ms)]); return x[::-1] if rev else x
def plic(v=.4): return layer([(0, drop(72, v)), (S16, drop(79, v * .6)), (2 * S16, drop(84, v * .4))])
def splat(v=.3): t = tt(.6); return filt(noise(.6), 'bandpass', [500, 3800]) * np.exp(-t * 9) * v * (1 + .6 * np.sin(2 * np.pi * 17 * t)) + layer([(0, osc(150 - 70 * t, .6) * np.exp(-t * 12) * v)])
def trickle(d, v=.08): t = tt(d); x = layer([(rng.random() * (d - .2), drop(74 + rng.integers(0, 20), v * rng.random(), .15)) for _ in range(int(d * 16))]); return x
def glub(v=.4): return layer([(i * S16 * 1.0, osc(mf(48 + i * 3) * (1 + 1.4 * tt(.16) / .16), .16) * np.sin(np.pi * tt(.16) / .16) * v * (1 - .13 * i)) for i in range(5)])
def under(d, v=.1): t = tt(d); return filt(noise(d), 'lowpass', 320) * np.sin(np.pi * t / d) * v * 3
def blow(d=.55, v=.16): t = tt(d); return filt(noise(d), 'bandpass', [500, 2200]) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .7 * v
def psst(v=.3): t = tt(.7); return layer([(0, osc(mf(96) * np.exp(-t[:2400] * 30), .05) * v), (0, filt(noise(.7), 'highpass', 3800) * np.exp(-t * 7) * v)])
def tear(v=.35): return layer([(0, sweep(.9, 600, 6500, v)), (.05, trickle(.9, .3)), (0, thump(v))])
def fog(d, v=.07): t = tt(d); return filt(noise(d), 'bandpass', [1500, 7000]) * np.sin(np.pi * t / d) ** .6 * v
def sandfall(d=1.8, v=.3): t = tt(d); g = (rng.random(len(t)) < .02) * rng.standard_normal(len(t)) * 5; return (filt(noise(d) * .5 + g, 'bandpass', [1400, 7500]) + filt(noise(d), 'lowpass', 260) * 1.6) * np.sin(np.pi * np.clip(t / d, 0, 1) ** .6) * v
def pops(k=8, v=.2): return layer([(i * S16 / 2, drop(65 + [0, 4, 7, 12, 16, 19, 24, 28][i % 8], v, .12)) for i in range(k)])
def rocks(v=.3): return layer([(o, filt(noise(.12), 'bandpass', [250, 1600]) * np.exp(-tt(.12) * 38) * v * g) for o, g in [(0, 1), (S16, .8), (S16 * 2, .9), (S16 * 3.5, .6), (S16 * 5, .5), (S16 * 6, .4)]])
def pen(d, v=.12): t = tt(d); s = .35 + .65 * np.abs(np.sin(2 * np.pi * 2.8 * t)); return filt(noise(d), 'bandpass', [2300, 6200]) * s * v
def dry(d, v=.12): t = tt(d); return filt(np.sign(np.sin(2 * np.pi * 1300 * t * (1 + .1 * np.sin(20 * t)))) * (.5 + .5 * np.sin(2 * np.pi * 9 * t)), 'bandpass', [1200, 5000]) * v * .4
def sap(d, v=.1): t = tt(d); return osc(mf(53) * (1 + .8 * t / d), d) * (.6 + .4 * np.sin(2 * np.pi * 5.6 * t)) * np.sin(np.pi * t / d) * v
def crackle(v=.25): return layer([(i * S16, osc(mf(60 + [0, 5, 9, 4, 12, 7][i]) * (1 + tt(.1) * 6), .1) * np.exp(-tt(.1) * 30) * v + filt(noise(.1), 'highpass', 4000) * np.exp(-tt(.1) * 90) * v) for i in range(6)])
def breathe(d=1.7, v=.2): t = tt(d); return sweep(d, 380, 1700, v, 1.9) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .8
def squeeze(v=.2): t = tt(.9); return osc(mf(57) * (1 - .28 * t / .9), .9) * np.sin(np.pi * t / .9) * v + filt(noise(.9), 'bandpass', [200, 700]) * np.sin(np.pi * t / .9) * v * .7
def swish(up=True, v=.2): x = sweep(.5, 350, 3800, v) if up else sweep(.5, 3800, 350, v); return x * np.sin(np.pi * tt(.5) / .5) ** 2
C = [(.42 - .1, shimmer([96, 93, 89, 84, 81], .1), -.2), (.42, plic(.4), 0), (.42 + S16 * 2, splat(.3), .1), (1.4, trickle(2.6, .16), 0)]
for i, u in [('s2', 1), ('s3', 0), ('s4', 1), ('s5', 0), ('s6', 1), ('s7', 0), ('s8', 1), ('s9', 0), ('s11', 1)]: C.append((T(i) - .25, swish(u, .2), 0))
C += [(W('s2', 'mas') - .1, shimmer([77, 81, 84, 88, 93], .12), 0), (E('s2') - .3, shimmer([89, 84, 81, 77], .09, True), 0)]
C += [(W('s3', 'afunda') + .1, glub(.42), .1), (W('s3', 'afunda') + .2, under(2.6, .12), 0), (W('s3', 'segurava') - .1, shimmer([77, 84], .1), -.3)]
C += [(T('s4') + .4, blow(), .2), (W('s4', 'não') - .12, psst(.32), .3)]
C += [(T('s5'), fog(2.2, .06), 0), (W('s5', 'despedaça') - .1, tear(.36), 0), (W('s5', 'desce') - .25, fog(2.6, .1), 0)]
C += [(W('s6', 'areia') - .3, sandfall(), 0), (W('s6', 'pontinhas') - .1, pops(8, .17), 0), (W('s6', 'grãos') + .1, rocks(.4), 0), (W('s6', 'grãos') + .5, rocks(.25), .3)]
C += [(W('s7', 'puxa') - .15, shimmer([84, 88, 91], .08), 0), (W('s7', 'e') - .2, pen(1.0, .16), .1), (W('s7', 'para') - .1, dry(.9, .13), .3)]
C += [(T('s8') + .2, sap(2.0, .13), 0), (W('s8', 'entra') - .1, crackle(.24), 0), (W('s8', 'canos'), crackle(.13), -.3)]
C += [(W('s9', 'fica') - .2, breathe(), 0), (W('s9', 'tenta') - .1, squeeze(.24), 0)]
C += [(W('s10', 'fabrica') - .1, shimmer([72, 77, 81, 84, 89, 93, 96], .09, False, S16), .1), (W('s10', 'sabão'), pops(8, .1), .2)]
C += [(W('s11', 'volta') - .35, shimmer([77, 81, 84, 89, 93, 96], .13), 0)]
for t0, s, p in C: add(sfx, max(0, q16(t0)), s, 1, p)
sfx = reverb(sfx, 1.4, .18, 6500, 8)
finish(music, sfx, gm=.16, gs=.55, end_cues=[(59.75, drop(77, .5)), (59.75 + .09, drop(84, .35))])
