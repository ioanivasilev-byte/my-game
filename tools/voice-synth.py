# Записва изреченията с мъжкия глас MMS-TTS (facebook/mms-tts-bul, CC-BY-NC 4.0).
# python3 tools/voice-synth.py lines.json outdir [worker] [workers]
import json, os, re, sys, subprocess, torch, numpy as np, scipy.io.wavfile as wav
from transformers import VitsModel, AutoTokenizer
torch.set_num_threads(1)
L = json.load(open(sys.argv[1])); out = sys.argv[2]; wi = int(sys.argv[3]) if len(sys.argv) > 3 else 0; wn = int(sys.argv[4]) if len(sys.argv) > 4 else 1
os.makedirs(out, exist_ok=True)
U = ['', 'едно', 'две', 'три', 'четири', 'пет', 'шест', 'седем', 'осем', 'девет']
T = ['десет', 'единадесет', 'дванадесет', 'тринадесет', 'четиринадесет', 'петнадесет', 'шестнадесет', 'седемнадесет', 'осемнадесет', 'деветнадесет']
D = ['', '', 'двадесет', 'тридесет', 'четиридесет', 'петдесет', 'шестдесет', 'седемдесет', 'осемдесет', 'деветдесет']
H = ['', 'сто', 'двеста', 'триста', 'четиристотин', 'петстотин', 'шестстотин', 'седемстотин', 'осемстотин', 'деветстотин']
def n2w(n):
    if n == 0: return 'нула'
    if n >= 1000:
        th, r = divmod(n, 1000); a = 'хиляда' if th == 1 else n2w(th).replace('едно', 'една').replace('две', 'две') + ' хиляди'
        return a + ((' и ' if r < 100 or r % 100 == 0 else ' ') + n2w(r) if r else '')
    h, r = divmod(n, 100); parts = []
    if h: parts.append(H[h])
    if r:
        if r < 10: w = U[r]
        elif r < 20: w = T[r - 10]
        else:
            d, u = divmod(r, 10); w = D[d] + (' и ' + U[u] if u else '')
        parts.append(w)
    if len(parts) == 2 and (r < 20 or r % 10 == 0): return parts[0] + ' и ' + parts[1]
    return ' '.join(parts)
def prep(t):
    t = re.sub(r'(\d+):(\d+)(?:-(\d+))?', lambda m: n2w(int(m[1])) + ', ' + n2w(int(m[2])) + (' до ' + n2w(int(m[3])) if m[3] else ''), t)
    t = re.sub(r'\bкм\b', 'километра', t); t = re.sub(r'\bм\b', 'метра', t); t = re.sub(r'\bг\.', 'година', t); t = re.sub(r'\bпр\. Хр\.', 'преди Христа', t)
    t = re.sub(r'\d+', lambda m: n2w(int(m[0])), t)
    return t.lower().replace('ѝ', 'и').replace('ё', 'е')
m = VitsModel.from_pretrained('facebook/mms-tts-bul'); tok = AutoTokenizer.from_pretrained('facebook/mms-tts-bul')
m.config.speaking_rate = 0.94; m.config.noise_scale = 0.6
sr = m.config.sampling_rate
for i, x in enumerate(L):
    if i % wn != wi: continue
    mp3 = f"{out}/{x['h']}.mp3"
    if os.path.exists(mp3): continue
    txt = prep(x['text'])
    if not re.search('[а-я]', txt): continue
    torch.manual_seed(1)
    ids = tok(txt, return_tensors='pt')
    if ids['input_ids'].shape[1] < 2: continue
    with torch.no_grad(): w = m(**ids).waveform[0].numpy()
    w = np.concatenate([w, np.zeros(int(sr * 0.12), dtype=w.dtype)])
    w = (w / max(1e-4, np.abs(w).max()) * 0.9 * 32767).astype(np.int16)
    tmp = f"{out}/{x['h']}.wav"; wav.write(tmp, sr, w)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp, '-ac', '1', '-ar', '16000', '-b:a', '24k', mp3], check=True)
    os.remove(tmp)
    if i % 200 == wi: print(wi, i, flush=True)
