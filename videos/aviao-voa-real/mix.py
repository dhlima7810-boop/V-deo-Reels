# Music bed + SFX (motion-studio procedural audio) under the ElevenLabs narration (Roger), ducked; loudnorm in final mux.
import json, sys
S = '/root/.claude/skills/synced/d6609b77-e2a1-4b3e-806d-535b14b5cb42_1bdba0e6-bdf2-44b2-b901-d4d290344d99/motion-studio/scripts'
sys.path.insert(0, S)
import audio
n = json.load(open('narracao.json')); L = {l['id']: l for l in n['lines']}
def W(i, w, k=0):
    ws = [x for x in L[i]['words'] if x['w'].lower().startswith(w)]; return (ws[k] if len(ws) > k else ws[0])['start']
dur = n['duration']
whips = [L[i]['start'] for i in ['s2', 's8', 's9', 's10', 's11']]
dives = [L[i]['start'] for i in ['s3', 's12']]
cues = [{'t': x - .1, 'type': 'whoosh', 'gain': .55} for x in whips] + [{'t': x - .15, 'type': 'swoosh', 'gain': .7} for x in dives]
cues += [{'t': W('s1', 'toneladas'), 'type': 'impact', 'gain': .5}, {'t': W('s1', 'voa') - .5, 'type': 'swoosh', 'gain': .6},
         {'t': W('s2', 'motor'), 'type': 'pop', 'gain': .55}, {'t': W('s2', 'asa'), 'type': 'chime', 'gain': .55},
         {'t': W('s3', 'corta'), 'type': 'zap', 'gain': .5}, {'t': W('s3', 'aerofólio'), 'type': 'chime', 'gain': .6},
         {'t': W('s4', 'menos'), 'type': 'pop', 'gain': .5}, {'t': W('s5', 'mais'), 'type': 'pop', 'gain': .5},
         {'t': W('s6', 'empurra'), 'type': 'boom', 'gain': .45}, {'t': W('s6', 'sustentação'), 'type': 'chime', 'gain': .65},
         {'t': W('s7', 'baixo'), 'type': 'swoosh', 'gain': .5}, {'t': W('s8', 'levanta'), 'type': 'pop', 'gain': .55},
         {'t': W('s9', 'trezentos'), 'type': 'zap', 'gain': .5}, {'t': W('s10', 'avião'), 'type': 'pop', 'gain': .5},
         {'t': W('s11', 'flaps'), 'type': 'chime', 'gain': .55}, {'t': L['s11']['end'] + .1, 'type': 'impact', 'gain': .4},
         {'t': W('s12', 'carregando'), 'type': 'chime', 'gain': .65}]
for i in range(80):  # elephants popping in
    if i % 8 == 0: cues.append({'t': W('s1', 'tipo') - .1 + i / 80 * 1.5, 'type': 'pop', 'gain': .3})
ids = list(L)
scenes = [{'start': L[i]['start'] if i != 's1' else 0, 'end': (L[ids[k + 1]]['start']) if k + 1 < len(ids) else dur, 'energy': e} for k, (i, e) in enumerate(zip(ids, [.7, .6, .6, .7, .7, .8, .7, .6, .8, .7, .6, .8]))]
meta = {'duration': dur, 'scenes': scenes, 'cues': cues}
resolved = {'audio': {'music': 'documentary', 'voiceover': 'assets/narracao.wav', 'sfx': True}, 'style': {'sound': {'bpm': 96, 'key': 'D', 'sfx': 'clean', 'music': 'documentary'}}, 'bpm': 96, 'seed': 41}
audio.build('.', meta, resolved, 'out/mix.wav')
