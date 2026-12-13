# boss_collector_a.py — ボス「蒐集者」の戦闘曲「標本室のワルツ」をループ用に仕上げる（boss_collector_sketches.py の案A）
#   3周ぶん同じ音で並べて真ん中の1周を切り出す。
#   ループの頭が薄くなりすぎないよう、最初の8小節も半音で這う内声のオルガンを小さく鳴らす（旋律は9小節目から）。
import numpy as np
from synth import *
from shop_sketches import pizz
from victory_sketches import timpani, cymbal
from explore_sketches import glass
from boss_collector_sketches import harpsichord, organ, tick

OUT = '/home/claude/work/bgm/'
BPM = 168; B = 60 / BPM; BAR = 3 * B; NB = 32; L = NB * BAR
N = int(round(L * SR))
PROG = [(38, [62, 65, 69]), (38, [62, 67, 70]), (37, [61, 64, 67]), (38, [62, 65, 69]),
        (34, [62, 65, 70]), (31, [62, 67, 70]), (39, [63, 67, 70]), (33, [61, 64, 67])]
CREEP = [69, 68, 67, 66, 65, 64, 63, 64]
MEL = [[(0, 74, 2), (2, 73, 1)], [(0, 74, 1), (1, 77, 1), (2, 76, 1)], [(0, 73, 2), (2, 70, 1)], [(0, 69, 3)],
       [(0, 70, 2), (2, 69, 1)], [(0, 67, 1), (1, 70, 1), (2, 74, 1)], [(0, 75, 2), (2, 74, 1)], [(0, 73, 3)]]

def build():
    tr = Track(3 * L + 6)
    cache = {}
    def c(key, fn):
        if key not in cache: cache[key] = fn()
        return cache[key]
    for p in range(3):
        for bar in range(NB):
            t0 = p * L + bar * BAR
            root, ch = PROG[bar % 8]
            sec = bar // 8
            tr.add(c(('hr', bar), lambda: harpsichord(root, 1.0, seed=bar)), t0, 0.28, -0.1)
            for q in (1, 2):
                for j, n_ in enumerate(ch):
                    tr.add(c(('hc', bar, q, j), lambda: harpsichord(n_, 0.6, seed=bar * 7 + q * 3 + j)), t0 + q * B + j * 0.006, 0.09, 0.2)
            tr.add(c(('pz', root), lambda: pizz(root - 12, 0.8)), t0, 0.22)
            cm = CREEP[bar % 8] - 12
            tr.add(c(('cr', cm), lambda: organ(cm, BAR * 0.98, (0.6, 0.6, 0.3, 0.2, 0.1))), t0, 0.5 if sec >= 1 else 0.3, 0.25)
            if sec >= 1:
                for i, (b, m, l) in enumerate(MEL[bar % 8]):
                    tr.add(c(('om', bar % 8, i), lambda: organ(m, l * B * 0.98)), t0 + b * B, 0.85 if sec < 3 else 1.0, -0.15)
                    if sec >= 2: tr.add(c(('ol', bar % 8, i), lambda: organ(m - 12, l * B * 0.98, (1, 0.5, 0.3, 0.2, 0.1))), t0 + b * B, 0.5, 0.15)
            if sec >= 2:
                tr.add(c(('ti', root), lambda: timpani(root + 12, 0.8)), t0, 0.28)
                tr.add(c('t1', lambda: tick(1700)), t0 + B, 0.12, pan=0.5); tr.add(c('t2', lambda: tick(1400)), t0 + 2 * B, 0.10, pan=0.5)
            if sec == 3:
                for (b, m, l) in MEL[bar % 8]: tr.add(glass(m + 12, 2.0, 0.6), t0 + b * B, 0.08, 0.35)
                if bar % 4 == 0: tr.add(c('cy', lambda: cymbal(2.0)), t0, 0.10)
    return tr.stereo()

def main():
    from scipy.io import wavfile
    st = apply_reverb(build(), 0.38, 3.2, 4200)
    loop = st[:, N: 2 * N]
    wavfile.write(OUT + 'boss_collector_raw.wav', SR, (loop.T / np.abs(loop).max() * 0.6 * 32767).astype(np.int16))
    print('loop samples', N, 'seconds', round(N / SR, 3))

if __name__ == '__main__':
    main()
