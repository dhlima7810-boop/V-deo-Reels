# Music bed + SFX (motion-studio's procedural audio) + ElevenLabs narration (Roger), ducked.
import json, sys, glob
S = glob.glob('/root/.claude/skills/synced/*/motion-studio/scripts')[0]
sys.path.insert(0, S)
import audio
n = json.load(open('narracao.json')); L = {l['id']: l for l in n['lines']}
def W(i, w, k=0):
    ws = [x for x in L[i]['words'] if x['w'].lower().startswith(w)]; return (ws[k] if len(ws) > k else ws[0])['start']
dur = n['duration']
whips = [L[i]['start'] for i in ['s6', 's7', 's8', 's9', 's10']]
dives = [L[i]['start'] for i in ['s3', 's5', 's12']]
cues = [{'t': x - .1, 'type': 'whoosh', 'gain': .55} for x in whips] + [{'t': x - .15, 'type': 'swoosh', 'gain': .7} for x in dives]
cues += [{'t': W('s1', 'fogo'), 'type': 'pop', 'gain': .6}, {'t': W('s1', 'nenhum'), 'type': 'impact', 'gain': .45}, {'t': W('s1', 'como'), 'type': 'pop', 'gain': .5},
         {'t': W('s2', 'magnetron'), 'type': 'zap', 'gain': .5}, {'t': W('s3', 'metal'), 'type': 'chime', 'gain': .4}, {'t': W('s4', 'água'), 'type': 'pop', 'gain': .6},
         {'t': W('s5', 'ímã'), 'type': 'pop', 'gain': .55}, {'t': W('s5', 'mais'), 'type': 'pop', 'gain': .45}, {'t': W('s5', 'menos'), 'type': 'pop', 'gain': .45},
         {'t': W('s6', 'bilhões'), 'type': 'impact', 'gain': .45}, {'t': W('s7', 'calor'), 'type': 'boom', 'gain': .4}, {'t': W('s8', 'gira'), 'type': 'swoosh', 'gain': .45},
         {'t': W('s9', 'meio'), 'type': 'pop', 'gain': .5}, {'t': W('s10', 'telinha'), 'type': 'pop', 'gain': .5}, {'t': W('s11', 'luz'), 'type': 'chime', 'gain': .5},
         {'t': W('s11', 'presa'), 'type': 'impact', 'gain': .4}, {'t': W('s12', 'ou'), 'type': 'chime', 'gain': .6}, {'t': W('s12', 'dançar'), 'type': 'chime', 'gain': .7}]
scenes = [{'start': L[i]['start'] if i != 's1' else 0, 'end': (L[i]['end'] + .6) if i != 's12' else dur, 'energy': e} for i, e in zip(L, [.7, .6, .7, .6, .6, .8, .8, .6, .6, .6, .7, .8])]
meta = {'duration': dur, 'scenes': scenes, 'cues': cues}
resolved = {'audio': {'music': 'whimsical', 'voiceover': 'assets/narracao.wav', 'sfx': True}, 'style': {'sound': {'bpm': 112, 'key': 'F', 'sfx': 'clean', 'music': 'whimsical'}}, 'bpm': 112, 'seed': 53}
audio.build('.', meta, resolved, 'out/mix.wav')
