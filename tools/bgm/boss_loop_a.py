# boss_loop_a.py — ボス「ループ職人」の戦闘曲「無限機構」をループ用に仕上げる（boss_loop_sketches.py の案A）
#   3周ぶん同じ音で並べて真ん中の1周を切り出す。
#   ループでは頭が戦闘のまっ最中なので、最初の4小節も2層目の粒とキックから始める（層はそこから積み上がり、1周ごとに組み直される）。
import numpy as np
from synth import *
from victory_sketches import brass, cymbal
from boss_loop_sketches import pluck, gear, ratchet, sbass, square_lead, clap, riser

OUT = '/home/claude/work/bgm/'
BPM = 140; B = 60 / BPM; S = B / 4; BAR = 4 * B; NB = 24; L = NB * BAR
N = int(round(L * SR))
ROOTS = [40, 40, 36, 36, 38, 38, 35, 35] * 3
PA = [0, 7, 12, 7, 0, 7, 12, 15, 12, 7, 0, 7]
PB = [12, None, 15, None, 19, None, 15, None, 12, None, 14, None, 15, None, 19, 22]
PC = [24, 19, None, 22, 19, None, 24, 26, 22, None]
MEL = {12: [(0, 64, 3), (3, 67, 1)], 13: [(0, 66, 2), (2, 64, 1), (3, 62, 1)], 14: [(0, 60, 3), (3, 62, 1)], 15: [(0, 63, 4)],
       16: [(0, 64, 1), (1, 67, 1), (2, 71, 2)], 17: [(0, 72, 2), (2, 71, 1), (3, 69, 1)], 18: [(0, 67, 2), (2, 69, 2)], 19: [(0, 71, 4)],
       20: [(0, 76, 3), (3, 74, 1)], 21: [(0, 72, 2), (2, 71, 2)], 22: [(0, 69, 2), (2, 67, 1), (3, 66, 1)], 23: [(0, 63, 4)]}

def build():
    tr = Track(3 * L + 5)
    cache = {}
    def c(key, fn):
        if key not in cache: cache[key] = fn()
        return cache[key]
    for p in range(3):
        step = 0
        for bar in range(NB):
            t0 = p * L + bar * BAR; r = ROOTS[bar]
            layer = max(1, bar // 4)
            for s16 in range(16):
                ts = t0 + s16 * S; k = step + s16
                m = r + 24 + PA[k % len(PA)]
                tr.add(c(('pa', m), lambda: pluck(m, 0.12, 3800, 600)), ts, 0.13, -0.35)
                if PB[k % len(PB)] is not None:
                    m2 = r + 24 + PB[k % len(PB)]
                    tr.add(c(('pb', m2), lambda: pluck(m2, 0.14, 5200, 900, 'square')), ts, 0.09, 0.35)
                if layer >= 3 and PC[k % len(PC)] is not None:
                    m3 = r + 24 + PC[k % len(PC)]
                    tr.add(c(('pc', m3), lambda: pluck(m3, 0.1, 6500, 1500)), ts, 0.06, 0.0)
                gf, gg = (2600 if s16 % 4 == 2 else 3400), (1.0 if s16 % 2 else 0.5)
                tr.add(c(('gr', gf, gg), lambda: gear(gf, gg)), ts, 0.10, pan=0.55 if s16 % 2 else -0.55)
            step += 16
            for e in range(8):
                bm = r - 12 + (7 if e % 4 == 3 else 0); cut = 700 + 60 * layer
                tr.add(c(('sb', bm, cut), lambda: sbass(bm, S * 1.6, cut)), t0 + e * 2 * S, 0.22)
            kg = 0.30 if bar >= 4 else 0.24
            for q in range(4): tr.add(c('kick', lambda: kick(0.9)), t0 + q * B, kg)
            if layer >= 2:
                tr.add(c('clap', clap), t0 + B, 0.18); tr.add(c('clap', clap), t0 + 3 * B, 0.18)
                for e in range(8): tr.add(c('hat', lambda: hat(0.03)), t0 + e * 2 * S + S, 0.05, pan=0.3)
            if bar % 4 == 3:
                tr.add(c('rat', lambda: ratchet(B * 1.0, 30)), t0 + 3 * B, 0.35, pan=-0.2)
                tr.add(c('ris', lambda: riser(BAR)), t0, 0.35 if bar >= 7 else 0.22)
            if bar % 8 == 0:
                tr.add(c('cy', lambda: cymbal(2.0)), t0, 0.15)
                for n_ in [r + 12, r + 19, r + 24]: tr.add(c(('br', n_), lambda: brass(n_, B * 0.8, 1.0)), t0, 0.07)
            for i, (b, m, l) in enumerate(MEL.get(bar, [])):
                tr.add(c(('ld', bar, i), lambda: square_lead(m, l * B * 0.95)), t0 + b * B, 0.20, 0.1)
    return tr.stereo()

def main():
    from scipy.io import wavfile
    st = pingpong(build(), B * 0.75, 0.25, 0.12)
    st = apply_reverb(st, 0.2, 1.8, 5000)
    loop = st[:, N: 2 * N]
    wavfile.write(OUT + 'boss_loop_raw.wav', SR, (loop.T / np.abs(loop).max() * 0.6 * 32767).astype(np.int16))
    print('loop samples', N, 'seconds', round(N / SR, 3))

if __name__ == '__main__':
    main()
