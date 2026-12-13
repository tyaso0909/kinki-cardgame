# elite_a.py — エリート戦 BGM「重圧」をループ用に仕上げる（elite_sketches.py の案A）
#   3周ぶん同じ音で並べて真ん中の1周を切り出す。ループでは頭も「入り」ではないので、小太鼓は最初の小節から鳴らす。
import numpy as np, subprocess
from synth import *
from victory_sketches import brass, timpani, cymbal, snare
from elite_sketches import spicc, tremolo, legato, snare_roll

OUT = '/home/claude/work/bgm/'
BPM = 132; B = 60 / BPM; E = B / 2; BAR = 4 * B; NB = 20; L = NB * BAR
N = int(round(L * SR))
ROOTS = [38, 38, 38, 38, 34, 34, 36, 37, 38, 38, 38, 38, 34, 34, 31, 33, 38, 38, 33, 33]
CELL = [0, 0, 1, 0, 0, -2, 0, 1]
HORN = {4: [(0, 50, 2), (2, 53, 2)], 5: [(0, 51, 3), (3, 50, 1)], 6: [(0, 45, 2), (2, 46, 2)], 7: [(0, 49, 4)],
        12: [(0, 50, 2), (2, 53, 2)], 13: [(0, 56, 3), (3, 55, 1)], 14: [(0, 53, 2), (2, 51, 2)], 15: [(0, 49, 4)]}
VLN = {8: [(0, 74, 3), (3, 75, 1)], 9: [(0, 74, 2), (2, 72, 1), (3, 70, 1)], 10: [(0, 69, 3), (3, 70, 1)], 11: [(0, 73, 4)],
       16: [(0, 74, 1), (1, 77, 1), (2, 75, 1), (3, 74, 1)], 17: [(0, 82, 3), (3, 81, 1)], 18: [(0, 77, 2), (2, 76, 2)], 19: [(0, 73, 4)]}

def build():
    tr = Track(3 * L + 6)
    cache = {}
    def c(key, fn):
        if key not in cache: cache[key] = fn()
        return cache[key]
    for p in range(3):
        for bar in range(NB):
            t0 = p * L + bar * BAR; r = ROOTS[bar]
            for e, s in enumerate(CELL):
                g = 0.30 if e in (0, 4) else 0.20
                tr.add(c(('sp', r + 12 + s), lambda: spicc(r + 12 + s, 0.14)), t0 + e * E, g, -0.2)
                tr.add(c(('sph', r + 24 + s), lambda: spicc(r + 24 + s, 0.12, 1.2)), t0 + e * E + 0.005, g * 0.5, 0.2)
            tr.add(c(('ti', r, 1.0), lambda: timpani(r, 1.0)), t0, 0.45)
            if bar % 2 == 1: tr.add(c(('ti', r, 0.7), lambda: timpani(r, 0.7)), t0 + 2.5 * B, 0.3)
            tr.add(c('sn', lambda: snare(0.6)), t0 + B, 0.07); tr.add(c('sn', lambda: snare(0.6)), t0 + 3 * B, 0.09)
            if bar % 4 == 0:
                for n_ in [r + 12, r + 13, r + 18, r + 24]: tr.add(c(('st', n_), lambda: brass(n_, B * 0.6, 1.1)), t0, 0.09)
                tr.add(c('cy', lambda: cymbal(2.0)), t0, 0.18)
            if bar % 4 == 3: tr.add(c('roll', lambda: snare_roll(BAR * 0.5, 0.05, 0.8)), t0 + 2 * B, 0.18)
            for i, (b, m, l) in enumerate(HORN.get(bar, [])):
                tr.add(c(('hr', bar, i), lambda: brass(m, l * B, 0.75)), t0 + b * B, 0.22, 0.0)
            for i, (b, m, l) in enumerate(VLN.get(bar, [])):
                tr.add(c(('v1', bar, i), lambda: legato(m, l * B)), t0 + b * B, 0.20, 0.25)
                tr.add(c(('v2', bar, i), lambda: legato(m - 12, l * B)), t0 + b * B, 0.12, -0.25)
            if bar >= 8 and bar % 2 == 0:
                tr.add(c(('tr', bar), lambda: tremolo([r + 36, r + 37 + (1 if bar % 4 else 0)], BAR * 2, 4200)), t0, 0.07, 0.3)
    return tr.stereo()

def main():
    from scipy.io import wavfile
    st = apply_reverb(build(), 0.26, 2.2, 4500)
    loop = st[:, N: 2 * N]
    wavfile.write(OUT + 'elite_raw.wav', SR, (loop.T / np.abs(loop).max() * 0.6 * 32767).astype(np.int16))
    print('loop samples', N, 'seconds', round(N / SR, 3))

if __name__ == '__main__':
    main()
