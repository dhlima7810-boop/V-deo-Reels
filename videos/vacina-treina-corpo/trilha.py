# Trilha própria da vacina: "Treino no quartel" — marcha cinematográfica eletrônica, 120 bpm, Lá menor que vira
# Lá maior no final (a vitória). Caixa de marcha, tímpanos, ostinato staccato de cordas sintéticas, kalimba de vidro
# (o mundo microscópico). Efeitos exclusivos deste vídeo, afinados no tom e encaixados na grade de semicolcheias:
# tic da agulha, injeção, blips de RNA, impressora do ribossomo, squelch da célula sentinela, fluxo da linfa,
# varredura do holograma, travas dos anticorpos, estouros dos linfócitos T, folhas do calendário, sirene afinada,
# escudos, catraca do contador e coração no fim.
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
SR = 48000; BPM = 120; BEAT = 60 / BPM; BAR = 4 * BEAT; S16 = BEAT / 4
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
    i = int(round(t0 * SR))
    if i >= len(buf) or i + len(sig) <= 0: return
    s = sig[max(0, -i):]; i = max(i, 0); e = min(len(buf), i + len(s)); buf[i:e] += s[:e - i] * g
def filt(x, kind, f, order=2): return sosfilt(butter(order, f, btype=kind, fs=SR, output='sos'), x)
noise = lambda d: rng.standard_normal(int(d * SR))
def layer(parts):
    n_ = max(int(o * SR) + len(x) for o, x in parts); out = np.zeros(n_)
    for o, x in parts: i = int(o * SR); out[i:i + len(x)] += x
    return out
# ---------------- instruments
def strings_stac(m, d=.16, v=.2):  # detuned saw stab, short
    t = tt(d); x = sum(2 * ((mf(m) * (1 + dt) * t) % 1) - 1 for dt in (-.006, 0, .007)) / 3
    return filt(x, 'lowpass', 3200) * np.minimum(1, t * 120) * np.exp(-t * 14) * v
def pad(ms, d, v=.08):
    t = tt(d); x = sum(sum(2 * ((mf(m) * (1 + dt) * t) % 1) - 1 for dt in (-.004, .004)) for m in ms) / (2 * len(ms))
    env = np.minimum(1, np.minimum(t / .6, (d - t) / .8)); return filt(x, 'lowpass', 1400) * env * v
def brass(ms, d=1.2, v=.12):
    t = tt(d); x = sum(2 * ((mf(m) * t) % 1) - 1 for m in ms) / len(ms); cut = 600 + 2400 * np.minimum(1, t / .15) * np.exp(-t * 1.2)
    y = np.zeros_like(x); seg = len(x) // 12
    for k in range(12): sl = slice(k * seg, (k + 1) * seg if k < 11 else len(x)); y[sl] = filt(x, 'lowpass', float(np.mean(cut[sl])))[sl]
    return y * np.minimum(1, t * 20) * np.minimum(1, (d - t) * 6) * v
def sub(m, d=.45, v=.5):
    t = tt(d); return np.sin(2 * np.pi * mf(m) * t) * np.minimum(1, t * 200) * np.exp(-t * 4) * v
def timp(m=33, v=.7):
    t = tt(1.4); f = mf(m) * (1 + .15 * np.exp(-t * 30)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) + .3 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR)
    return (x * np.exp(-t * 3) + filt(noise(1.4), 'lowpass', 400) * np.exp(-t * 25) * .5) * v
def snare(v=.35):
    t = tt(.22); return (filt(noise(.22), 'bandpass', [1800, 7000]) * np.exp(-t * 22) + .5 * np.sin(2 * np.pi * 190 * t) * np.exp(-t * 40)) * v
def kick(v=.8):
    t = tt(.35); return np.sin(2 * np.pi * np.cumsum(48 + 110 * np.exp(-t * 35)) / SR) * np.exp(-t * 8) * v
def hat(v=.1, d=.04):
    t = tt(d); return filt(noise(d), 'highpass', 8000) * np.exp(-t * 110) * v
def kalimba(m, d=.9, v=.18):
    t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 14)) * np.exp(-t * 4.5) * np.minimum(1, t * 600) * v
def bell(m, d=2.5, v=.15):
    t = tt(d); f = mf(m); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 2) + .2 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 5)) * np.exp(-t * 1.4) * v
# ---------------- harmony: Am - F - C - G  (i-VI-III-VII), final in A major
CH = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]]
AMAJ = [45, 57, 61, 64, 69]
def chord_at(t): return CH[int(t // BAR) % 4]
sec = lambda a, b: (qb(S(a)), qb(S(b)) if b else DUR)
INTRO, MICRO, TRAVEL, CAMP, WEEKS, MEMO, ATTACK, CROWD, END = (0, qb(S('s2'))), sec('s2', 's4'), sec('s4', 's5'), sec('s5', 's7'), sec('s7', 's8'), sec('s8', 's9'), sec('s9', 's10'), sec('s10', 's11'), (qb(S('s11')), DUR)
inn = lambda t, r: r[0] <= t < r[1]
nb = int(DUR / BEAT) + 1
for b in range(nb):
    t = b * BEAT; bi = b % 4; c = chord_at(t) if t < END[0] else AMAJ
    if t > 57.0: break
    big = any(inn(t, r) for r in (CAMP, ATTACK, END)); march = big or inn(t, TRAVEL) or inn(t, WEEKS) or inn(t, CROWD)
    if bi == 0: add(music, t, pad(c[1:], BAR + .3, .07 if not inn(t, MEMO) else .1))
    # staccato ostinato (8ths), off in intro/memory
    if march or inn(t, MICRO):
        for k in range(2): add(music, t + k * BEAT / 2, strings_stac(c[1 + (b * 2 + k) % 3] + 12, .16, .1 if inn(t, MICRO) else .14))
    # pulse bass
    if march: [add(music, t + k * BEAT / 2, sub(c[0], .22, .32)) for k in range(2)]
    elif inn(t, MICRO) and bi in (0, 2): add(music, t, sub(c[0], .5, .3))
    # military snare pattern + kick
    if march:
        if bi in (0, 2): add(music, t, kick(.7))
        add(music, t + BEAT / 2, snare(.12)); add(music, t + 3 * S16, snare(.07))
        if bi in (1, 3): add(music, t, snare(.3))
        add(music, t + S16 * 2, hat(.08))
    if big and bi == 0: add(music, t, timp(33 if c[0] in (45, 57) else c[0] - 12, .45))
    # glassy kalimba arpeggio = the microscopic world (micro, memory, end)
    if inn(t, MICRO) or inn(t, MEMO) or inn(t, END) or inn(t, INTRO):
        tones = [m + 12 for m in c[1:]] + [c[1] + 24]
        for k in range(4 if not inn(t, INTRO) else 2): add(music, t + k * (S16 if not inn(t, INTRO) else BEAT / 2), kalimba(tones[(b * 4 + k) % len(tones)], .8, .1))
    # brass motif on the big sections (the "hino do quartel")
    if (inn(t, CAMP) or inn(t, ATTACK)) and bi == 0 and (b // 4) % 2 == 0:
        for dt, m, d in [(0, 69, .45), (.75, 72, .2), (1, 76, .9), (2, 74, .45), (2.5, 72, .45), (3, 71, .9)]:
            add(music, t + dt * BEAT, brass([m - 12, m - 5 if m != 71 else m - 4], d, .07))
# snare rolls into the big sections
for start in (CAMP[0], ATTACK[0], END[0]):
    for k in range(16): add(music, start - BEAT * 2 + k * BEAT / 8, snare(.05 + k * .012))
# final: A major brass + bells
add(music, END[0], brass([57, 61, 64], 2.5, .07))
for k, m in enumerate([69, 73, 76, 81]): add(music, 55.0 + k * S16 * 2, bell(m, 2.5, .09))
add(music, 56.0, brass([45, 57, 61, 64, 69], 1.6, .09)); add(music, 56.0, timp(33, .6))
# ---------------- SFX (exclusive to this video)
def tic(v=.4):
    t = tt(.05); return filt(noise(.05), 'bandpass', [3000, 9000]) * np.exp(-t * 160) * v + np.sin(2 * np.pi * mf(93) * t) * np.exp(-t * 90) * v * .4
def squirt(v=.25):
    t = tt(.6); return filt(noise(.6), 'bandpass', [900, 2600]) * np.sin(np.pi * t / .6) ** 2 * v
def gulp(v=.35):
    t = tt(.4); return np.sin(2 * np.pi * np.cumsum(mf(57) * (1.6 - t)) / SR) * np.exp(-t * 9) * v
def blip(m, v=.18):
    t = tt(.12); return np.sin(2 * np.pi * mf(m) * t * (1 + t * 3)) * np.sin(np.pi * t / .12) * v
def printer(d=1.0, v=.12):
    out = np.zeros(int(d * SR))
    for k in range(int(d / (S16 / 2))): x = tic(.6) * .5; i = int(k * S16 / 2 * SR); out[i:i + len(x)] += x[:max(0, len(out) - i)]
    return out * v * 3
def squelch(v=.3):
    t = tt(.35); return filt(noise(.35), 'lowpass', 900) * np.sin(np.pi * t / .35) * (1 + np.sin(2 * np.pi * 18 * t)) * v
def flow(d, v=.12):
    t = tt(d); x = filt(noise(d), 'bandpass', [120, 700]) * (1 + .5 * np.sin(2 * np.pi * 1.0 * t)); return x * np.minimum(1, np.minimum(t / .5, (d - t) / .4)) * v
def scan(v=.12):
    t = tt(1.0); x = noise(1.0); y = np.zeros_like(x)
    for k in range(16): sl = slice(k * len(x) // 16, (k + 1) * len(x) // 16); fc = 500 * 2 ** (k / 4); y[sl] = filt(x, 'bandpass', [fc, fc * 1.15], 2)[sl]
    return y * np.sin(np.pi * t) * v * 3
def clack(m, v=.3):
    t = tt(.12); return (np.sin(2 * np.pi * mf(m) * t) * np.exp(-t * 50) + filt(noise(.12), 'bandpass', [2500, 5000]) * np.exp(-t * 90) * .5) * v
def tpop(v=.3):
    t = tt(.2); return np.sin(2 * np.pi * np.cumsum(mf(64) * (1 + 2 * np.exp(-t * 30))) / SR) * np.exp(-t * 18) * v
def crumble(v=.25):
    out = np.zeros(int(1.0 * SR))
    for k in range(10): x = clack(52 + (k * 5) % 12, .5) * (1 - k / 12); i = int(k * S16 / 2 * SR); out[i:i + len(x)] += x
    return out * v + filt(noise(1.0), 'lowpass', 1500) * np.exp(-tt(1.0) * 4) * v * .5
def page(v=.2):
    t = tt(.09); return filt(noise(.09), 'bandpass', [1500, 5000]) * np.sin(np.pi * t / .09) * v
def warmth(v=.18):
    t = tt(1.4); return np.sin(2 * np.pi * mf(45) * t) * (1 + .5 * np.sin(2 * np.pi * 4 * t)) * np.minimum(1, np.minimum(t / .3, (1.4 - t) / .5)) * v
def siren(d=2.0, v=.12):
    t = tt(d); f = np.where((t // BEAT) % 2 == 0, mf(76), mf(81)); return filt(np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)), 'lowpass', 2500) * np.minimum(1, (d - t) * 3) * v
def shield(m, v=.12):
    t = tt(.8); return (np.sin(2 * np.pi * mf(m) * t) + .3 * np.sin(2 * np.pi * mf(m + 19) * t)) * np.exp(-t * 4) * np.minimum(1, t * 80) * v
def fizz(v=.2):
    t = tt(.3); return filt(noise(.3), 'highpass', 2500) * np.exp(-t * 12) * v
def ratchet(d, v=.08):
    out = np.zeros(int(d * SR)); k = 0
    while True:
        i = int(k * S16 / 2 * SR)
        if i >= len(out): break
        x = clack(81 + (k % 2) * 3, .5); out[i:i + len(x)] += x[:len(out) - i]; k += 1
    return out * v * 2
def heartbeat(v=.5):
    return layer([(0, kick(.6) * v), (S16 * 2, kick(.4) * v)])
C = []
C += [(W('s1', 'picadinha'), tic(.5)), (W('s1', 'braço'), squirt()), (W('s1', 'treinamento'), gulp()), (S('s2') - .35, flow(.5, .3))]
C += [(W('s2', 'boneco'), timp(45, .3)), (W('s2', 'pedaço'), blip(76, .25)), (W('s2', 'enfraquecido'), layer([(0, blip(69, .2)), (S16, blip(64, .18)), (S16 * 2, blip(57, .16))]))]
for k in range(6): C.append((W('s3', 'receita') + k * S16 * 2, blip([69, 72, 76, 79, 76, 81][k], .12)))
C += [(W('s3', 'fazerem'), printer(1.5)), (W('s3', 'rna'), bell(81, 1.2, .12))]
C += [(W('s4', 'sentinelas'), squelch()), (W('s4', 'pegam'), squelch(.22)), (S('s4'), flow(S('s5') - S('s4'), .14)), (W('s4', 'linfonodo'), timp(33, .35))]
C += [(W('s5', 'estudam') - .2, scan())]
for k in range(8): C.append((W('s5', 'anticorpos') + .6 + k * S16 * 1.0, clack([69, 72, 76, 81, 76, 72, 69, 64][k], .22)))
C += [(W('s5', 'chaves'), clack(88, .3))]
for k in range(5): C.append((W('s6', 'caçar') + .1 + k * S16, tpop(.22)))
C += [(W('s6', 'infectadas') + .15, crumble())]
for k in range(10): C.append((S('s7') + .05 + k * S16 * 2, page(.16)))
C += [(W('s7', 'dolorido'), warmth()), (W('s7', 'quartel'), snare(.25))]
C += [(W('s8', 'memória'), bell(76, 2.0, .14)), (W('s8', 'cara'), layer([(i * S16, kalimba(m, .7, .12)) for i, m in enumerate([81, 84, 88])]))]
C += [(S('s9') - .1, siren(qb(W('s9', 'reconhece')) - qb(S('s9') - .1)))]
C += [(W('s9', 'reconhece'), timp(33, .45))]
for k in range(12): C.append((W('s9', 'reconhece') + .15 + k * S16, clack([69, 76, 72, 81][k % 4], .16)))
C += [(W('s9', 'rápido'), layer([(0, kick(.6)), (0, snare(.4))]))]
for k in range(6): C.append((S('s10') + .3 + k * S16 * 2, shield([64, 69, 71, 76, 81, 83][k], .1)))
for k in range(6): C.append((S('s10') + .9 + k * .45 + .5, fizz(.16)))
C += [(S('s11') + .2, ratchet(W('s11', 'milhões') + .3 - S('s11') - .2)), (W('s11', 'milhões'), bell(81, 2.2, .14)), (W('s11', 'seis'), heartbeat(.6)), (W('s11', 'minuto') + .3, heartbeat(.45))]
for nm in ['s3', 's4', 's6', 's7', 's10']: C.append((S(nm) - .3, filt(noise(.4), 'bandpass', [500, 4000]) * np.sin(np.pi * tt(.4) / .4) ** 2 * .14))   # whips
for nm in ['s5', 's8']: C.append((S(nm) - .4, flow(.5, .35)))                                                                                     # dives
for t0, sig in C: add(sfx, max(0, q16(t0)), sig)
# ---------------- mix: duck music under the voice, normalise
voice, vsr = sf.read('assets/narracao.wav'); assert vsr == 24000
voice = np.interp(np.arange(N) / SR, np.arange(len(voice)) / vsr, voice)[:N]
env = filt(np.abs(voice), 'lowpass', 6); env = env / (env.max() + 1e-9)
duck = 1 - .55 * np.clip(env * 3, 0, 1)
tail = np.ones(N); tail[int(57.4 * SR):] = np.linspace(1, 0, N - int(57.4 * SR))
MG, SG = .26, .45
mix = voice * 1.0 + music * MG * duck * tail + sfx * SG * tail
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
sf.write('out/mix.wav', np.stack([mix, mix], 1).astype(np.float32), SR)
rms = lambda x: round(float(np.sqrt((x ** 2).mean())), 4)
print('rms voice', rms(voice), 'music', rms(music * MG * duck), 'sfx', rms(sfx * SG))
print('ok', len(C), 'sfx; bpm', BPM, 'peak music', round(float(np.abs(music).max()), 2), 'sfx', round(float(np.abs(sfx).max()), 2))
