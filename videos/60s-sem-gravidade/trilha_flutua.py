# Trilha própria do "60 segundos sem gravidade": "Flutua" — Sol lídio, 96 bpm. Ukulele dedilhado, vibrafone, pads reversos,
# assobio e um baixo que some junto com a gravidade (só volta no CLACK). Efeitos exclusivos, na grade de 1/8.
from som import *
BPM = 96; B = 60 / BPM; BAR = 4 * B; E8 = B / 2; S16 = B / 4; q8 = lambda t: round(t / E8) * E8
music = np.zeros((N, 2)); sfx = np.zeros((N, 2))
def uke(m, v=.3, d=1.1):  # Karplus-Strong, nylon
    f = float(mf(m)); p = SR / f; n_ = int(d * SR); L_ = int(p); r = np.random.default_rng(int(m * 7)); buf = filt(r.uniform(-1, 1, L_ + 400), 'lowpass', 4200)[400:]; out = np.zeros(n_ + L_ + 1); out[:L_] = buf - buf.mean()
    for i in range(L_, n_, L_): seg = out[i - L_:i]; out[i:i + L_] = .9965 * (.5 * seg + .5 * np.roll(seg, 1))[:len(out[i:i + L_])]
    out = out[:n_]; t = tt(d)[:n_]; return (out + .35 * filt(out, 'bandpass', [300, 900])) * np.exp(-t * 2.6) * v * 1.6
def vib(m, d=2.2, v=.2): t = tt(d); f = mf(m); trem = 1 + .28 * np.sin(2 * np.pi * 5.2 * t); return (np.sin(2 * np.pi * f * t) + .22 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 6) + .06 * np.sin(2 * np.pi * f * 10 * t) * np.exp(-t * 18)) * np.exp(-t * 1.7) * (1 - np.exp(-t * 900)) * trem * v
def pad(ms, d, v=.06, rev=True):
    t = tt(d); x = sum(osc(mf(m) * (1 + .002 * np.sin(2 * np.pi * (.3 + .07 * i) * t + i)), d) + .4 * osc(mf(m) * 2.004, d) + .25 * osc(mf(m) * .5, d) for i, m in enumerate(ms)); e = (t / d) ** 2.2 if rev else np.sin(np.pi * t / d); return x * e * np.clip((d - t) / .06, 0, 1) * v
def bass(m, d, v=.4): t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) + .3 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 2.4) * np.clip((d - t) / .05, 0, 1) * (1 - np.exp(-t * 300)) * v
def whis(m, d, v=.07): t = tt(d); f = mf(m) * (1 + .009 * np.sin(2 * np.pi * 5.6 * t) * np.clip(t * 3, 0, 1)) * (1 - .05 * np.exp(-t * 26)); return (osc(f, d) + .02 * noise(d)) * np.clip(t / .05, 0, 1) * np.clip((d - t) / .09, 0, 1) * v
def shk(v=.06): t = tt(.07); return filt(noise(.07), 'highpass', 6500) * np.exp(-t * 55) * v
def fing(v=.3): t = tt(.05); return filt(noise(.05), 'bandpass', [1600, 4200]) * np.exp(-t * 120) * v
# G lydian: G - A/G - Bm7 - Cmaj7... (C# is the floating note)
CH = [[67, 71, 74, 78], [69, 73, 76, 81], [66, 71, 74, 78], [69, 73, 76, 79]]; RT = [43, 45, 47, 45]
MEL = [[86, None, 85, 83], [81, None, 78, None], [79, 81, 83, 85], [86, None, 81, None], [90, None, 88, 85], [83, None, 85, None], [81, 83, 85, 86], [85, None, None, None]]
spc = [(T('s3'), T('s4')), (T('s7'), W('s8', 'aqui') - .2)]; inS = lambda t: any(a <= t < b for a, b in spc); tCut = W('s11', 'gravidade') - .1  # music holds its breath here
for b in range(int(DUR / B) + 1):
    t = b * B; bar = b // 4; k = b % 4; c = CH[bar % 4]; sp = inS(t)
    if t >= tCut: break
    if k == 0: add(music, t - BAR * .5 if t > BAR else t, pad(c, BAR * 1.0 if t > BAR else BAR * .5, .035 if not sp else .06), 1, -.3); add(music, t, pad([x + 12 for x in c[:3]], BAR, .018, False), 1, .4)
    # the bass is only there on the very first hit: it loses weight and slides away with gravity
    if b == 0: d = 1.6; f = mf(43) * 2 ** (tt(d) * 1.1); add(music, 0, osc(f, d) * np.exp(-tt(d) * 1.8) * .5)
    if not sp:
        for j, (o, m) in enumerate([(0, c[0]), (1, c[2]), (2, c[1]), (3, c[3])]):
            if t > .5 or j == 0: add(music, t + o * S16 * (1 if k % 2 else 1), uke(m + (12 if (k + j) % 4 == 3 else 0), .2 if j else .3), 1, -.35 + .1 * j)
        if k in (1, 3): add(music, t, fing(.16), 1, .1); [add(music, t + .012 * i, uke(m, .13, .7), 1, -.2) for i, m in enumerate(c)]
        add(music, t + E8, shk(.05), 1, .4); add(music, t + E8 + S16, shk(.025), 1, -.4)
    else:
        add(music, t, vib(c[k] + 12, 2.6, .12), 1, .3 - .2 * k); add(music, t + E8, vib(c[(k + 2) % 4] + 24, 1.6, .05), 1, -.4)
    m = MEL[bar % 8][k]
    if m and bar >= 1: add(music, t, vib(m, 2.0, .14), 1, .25); 
    if m and bar >= 8 and not sp: add(music, t, whis(m, B * .95, .05), 1, -.15)
add(music, tCut - BAR * .75, pad([67, 71, 74, 78, 85], BAR * .75, .05), 1, 0)
music = reverb(music, 2.6, .3); music[int(DUR * SR):] = 0
# ---------------- SFX
def off(v=.8): return layer([(0, fing(1.0) * v), (.01, osc(170 * np.exp(-tt(.5) * 5) + 38, .5) * np.exp(-tt(.5) * 7) * v), (.05, sweep(1.1, 5200, 240, v * .35) * np.exp(-tt(1.1) * 1.8))])  # "switch off" and power-down
def sea(d, v=.12): t = tt(d); w = .35 + .65 * np.sin(np.pi * ((t / 3.2) % 1)) ** 3; return (filt(noise(d), 'bandpass', [260, 2600]) * w + filt(noise(d), 'lowpass', 240) * w * .8) * np.clip(t / .3, 0, 1) * np.clip((d - t) / .5, 0, 1) * v
def hiss(d, v=.05): t = tt(d); return filt(noise(d), 'bandpass', [1800, 8000]) * np.sin(np.pi * t / d) ** .7 * v  # waves with no fall: a continuous hiss
def sand(d, v=.12): t = tt(d); g = (rng.random(len(t)) < .004) * rng.standard_normal(len(t)) * 9; return filt(g, 'bandpass', [3200, 9500]) * np.sin(np.pi * t / d) * v
def ballup(v=.3): return layer([(0, osc(mf(55) * np.exp(-tt(.18) * 9) + 60, .18) * np.exp(-tt(.18) * 18) * v * 1.4), (.03, osc(mf(67) * 2 ** (tt(1.4) * .9), 1.4) * np.exp(-tt(1.4) * 2.6) * v * .35)])
def gull(up=True, v=.16): 
    def cry(f0, f1, d): t = tt(d); f = f0 + (f1 - f0) * (t / d) ** (.6 if up else 1.4); x = osc(f, d) + .5 * osc(f * 2.01, d) + .3 * osc(f * 3.02, d); return filt(x * (1 + .5 * np.sin(2 * np.pi * 38 * t)), 'bandpass', [900, 5200]) * np.sin(np.pi * t / d) ** .7
    return layer([(0, cry(1175, 1760, .28) * v), (E8, cry(1320, 1976, .3) * v), (E8 * 2, cry(1480, 740, .5) * v * .8)])
def fiu(v=.3): t = tt(1.5); f = mf(74) * 2 ** (1.7 * (1 - np.exp(-t * 2.2))); return (osc(f, 1.5) + .05 * noise(1.5)) * np.clip(t / .03, 0, 1) * np.exp(-t * 1.5) * v
def spring(v=.4): t = tt(.3); return osc(120 + 420 * t / .3, .3) * np.exp(-t * 11) * v + filt(noise(.3), 'bandpass', [300, 1400]) * np.exp(-t * 26) * v
def hum(d, v=.3): t = tt(d); return .3 * (osc(mf(31) * (1 + .004 * np.sin(2 * np.pi * .7 * t)), d) + .5 * osc(mf(38), d) + .35 * filt(noise(d), 'lowpass', 160) * 3) * np.sin(np.pi * t / d) ** .6 * v
def snap(v=.35): return layer([(0, uke(83, v, 1.2)), (S16 / 2, uke(90, v * .7, 1.2)), (0, sweep(.9, 700, 6500, v * .4) * np.sin(np.pi * tt(.9) / .9))])  # the orbit "string" lets go
def leak(d=2.6, v=.22): t = tt(d); return (sweep(d, 700, 5200, v, 1.5)) * np.clip(t / .3, 0, 1) * np.clip((d - t) / .9, 0, 1) * (1 + .25 * np.sin(2 * np.pi * 6.4 * t))
def breathe(v=.24): return layer([(0, sweep(1.2, 420, 1900, v, 1.9) * np.sin(np.pi * tt(1.2) / 1.2)), (1.35, sweep(1.1, 1500, 340, v * .8, 1.9) * np.sin(np.pi * tt(1.1) / 1.1))])
def ding(v=.28): return layer([(0, vib(86, 1.8, v)), (E8, vib(83, 1.8, v * .9))])  # lift arriving at the 10th floor
def swish(up=True, v=.2): x = sweep(.5, 420, 4600, v) if up else sweep(.5, 4600, 420, v); return x * np.sin(np.pi * tt(.5) / .5) ** 2
def wind(d, v=.1): t = tt(d); return filt(noise(d), 'bandpass', [220, 900]) * (.6 + .4 * np.sin(2 * np.pi * .8 * t)) * np.sin(np.pi * t / d) * v * 1.6
def pluck(ms, v=.12): return layer([(i * S16, vib(m, 1.2, v)) for i, m in enumerate(ms)])
C = [(0, off(.75), 0), (0, ballup(.3), .1), (0, sea(1.3, .12), 0), (.6, hiss(4.4, .05), 0), (E8 * 5, gull(True, .1), -.5), (1.6, sand(6.5, .13), .2)]
for i, u in [('s2', 1), ('s4', 0), ('s5', 1), ('s6', 0), ('s8', 1), ('s9', 1), ('s11', 0)]: C.append((T(i) - .25, swish(u, .2), 0))
C += [(T('s3') - .3, sweep(.9, 300, 7000, .24) * np.sin(np.pi * tt(.9) / .9) ** 2, 0), (T('s3'), hum(T('s4') - T('s3'), .2), 0), (W('s3', 'mil') - .1, pluck([74, 78, 81, 85, 86], .1), 0), (W('s3', 'você') - .1, snap(.35), .2)]
C += [(T('s4') + .2, sand(5.5, .15), -.2), (W('s4', 'um') - .1, pluck([79, 83, 86], .13), .2), (W('s2', 'empurrou') - .1, wind(1.6, .1), 0)]
C += [(W('s5', 'bola') - .05, ballup(.2), .3), (W('s5', 'mar') - .3, sea(3.0, .2)[::-1], 0), (W('s5', 'mar'), hum(2.6, .22), 0), (W('s5', 'elevador') - .1, pluck([74, 78, 81, 85, 88, 90], .09), 0)]
C += [(W('s6', 'proibido') - .05, layer([(0, uke(55, .4, .5)), (E8, uke(54, .4, .6))]), 0), (W('s6', 'pulinho') + .1, spring(.4), -.2), (W('s6', 'pulinho') + .2, fiu(.26), -.2), (W('s6', 'mais'), gull(False, .12), .5)]
C += [(T('s7') - .2, hum(T('s8') - T('s7') + .3, .34), 0), (W('s7', 'escapa'), snap(.5), .2), (W('s7', 'escapa') + .3, sweep(2.2, 180, 900, .16) * np.sin(np.pi * tt(2.2) / 2.2), .4)]
C += [(W('s8', 'começa') - .3, leak(), 0), (W('s8', 'ainda') - .6, breathe(), 0)]
C += [(T('s9') + .2, wind(4.2, .13), 0), (W('s9', 'dez') - .2, ding(), .3), (W('s9', 'está'), pluck([86, 90], .08), .4)]
C += [(T('s10') - .3, sweep(.9, 6000, 300, .24) * np.sin(np.pi * tt(.9) / .9) ** 2, 0), (T('s10'), wind(4.4, .16), 0), (W('s10', 'praia'), gull(False, .07), -.6), (W('s10', 'maquete') - .1, pluck([98, 95, 93, 90], .07), 0)]
C += [(tCut, off(.18)[::-1], 0), (W('s11', 'volta') - .1, wind(1.4, .14), 0)]
for t0, s, p in C: add(sfx, max(0, q8(t0)), s, 1, p)
sfx = reverb(sfx, 1.5, .16, 6500, 8)
# over the closing: a long falling whistle that lands on the CLACK (nobody is shown falling)
fd = 1.75; ft = tt(fd); fall = (osc(mf(98) * 2 ** (-2.6 * (ft / fd) ** 1.5), fd) + .04 * noise(fd)) * np.clip(ft / .08, 0, 1) * np.clip((fd - ft) / .02, 0, 1) * (.35 + .65 * ft / fd) * .3
finish(music, sfx, gm=.4, gs=.7, end_cues=[(58.0, fall), (59.75, bass(43, .24, .9)), (59.75, uke(67, .3, .24)), (59.75, uke(74, .3, .24))])
