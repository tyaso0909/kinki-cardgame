# explore_a.py — パック開封・ルート選択（マップ）の BGM「禁域の星図」をループ用に仕上げる
#   explore_sketches.py の案A を、継ぎ目なく回る1周（16小節）にする。
#   3周ぶん同じ音で並べて真ん中の1周を切り出すので、前の周の残響や伸ばした音がそのまま頭に重なる。
import numpy as np, subprocess
from synth import *
from title_sketches import drone
from explore_sketches import glass, kalimba, flute, soft_pad, air

OUT = '/home/claude/work/bgm/'
BPM = 58; B = 60 / BPM; BAR = 4 * B; NB = 16; L = NB * BAR
N = int(round(L * SR))

PROG = [([53, 57, 60, 64, 71], 41), ([55, 59, 62, 67], 41), ([52, 55, 59, 62], 40), ([57, 60, 64, 71], 45),
        ([53, 57, 60, 64, 71], 41), ([55, 59, 62, 67], 41), ([52, 55, 59, 62], 40), ([57, 60, 64, 71], 45),
        ([50, 53, 57, 60, 64], 38), ([55, 59, 62, 67], 41), ([53, 57, 60, 64], 41), ([52, 57, 59, 64], 40),
        ([50, 53, 57, 60, 64], 38), ([55, 59, 62, 67], 41), ([52, 55, 59, 62], 40), ([53, 57, 60, 64, 71], 41)]
MOTIF = {0: [(0, 84, 2), (1, 83, 1), (2.5, 79, 2)],
         1: [(0.5, 81, 2), (2, 79, 1.5)],
         2: [(0, 83, 2), (1.5, 79, 1), (2.5, 76, 2)],
         3: [(1, 76, 2), (2, 72, 3)],
         4: [(0, 84, 2), (1, 83, 1), (2.5, 88, 2)],
         5: [(0.5, 86, 2), (2, 83, 2)],
         6: [(0, 83, 1), (1, 81, 1), (2, 79, 2)],
         7: [(0, 76, 4)],
         8: [(0, 77, 2), (1.5, 76, 1), (2.5, 72, 2)],
         9: [(0, 74, 2), (2, 79, 2)],
         10: [(0, 81, 1.5), (1.5, 83, 1), (2.5, 84, 2)],
         11: [(0, 83, 3)],
         12: [(0, 88, 2), (1.5, 86, 1), (2.5, 84, 2)],
         13: [(0, 83, 2), (2, 79, 2)],
         14: [(0, 81, 1), (1, 79, 1), (2, 76, 2)],
         15: [(0, 77, 2), (2, 83, 3)]}

def build():
    tr = Track(3 * L + 8)
    cache = {}
    def c(key, fn):
        if key not in cache: cache[key] = fn()
        return cache[key]
    for p in range(3):
        base = p * L
        # 持続低音と空気の音：4小節ごとに同じ音を少し重ねて並べる（端はフェードするので重なりで滑らかにつながる）
        for s in range(4):
            s0 = base + s * 4 * BAR
            tr.add(c(('dr', s % 2), lambda: drone(29, 4 * BAR + 2.0, 200)), s0 - 1.0, 0.32)
            tr.add(c(('air', s % 2), lambda: air(4 * BAR + 6.0)), s0 - 3.0, 0.3)
        for bar in range(NB):
            t0 = base + bar * BAR
            notes, root = PROG[bar]
            if bar % 2 == 0:
                nxt = PROG[bar + 1][0]
                tr.add(c(('padA', bar), lambda: soft_pad(notes, BAR * 1.05, 950, 2.6, 3.4, 0.35)), t0, 0.16, -0.15)
                tr.add(c(('padB', bar), lambda: soft_pad(nxt, BAR * 1.05, 950, 2.6, 3.4, 0.35)), t0 + BAR, 0.16, 0.15)
            tr.add(c(('sub', bar), lambda: sub(root - 12, BAR * 0.9, 1.2, 1.5)), t0, 0.16)
            for i, (b, m, l) in enumerate(MOTIF[bar]):
                tr.add(c(('gl', bar, i), lambda: glass(m, 3.5 + l * B * 0.3)), t0 + b * B, 0.30, 0.2 if bar % 2 else -0.2)
            r = np.random.default_rng(bar + 11)
            for k in range(3 if bar >= 8 else 2):
                tb = t0 + r.choice([0.5, 1.5, 2.25, 3.0, 3.5]) * B
                m = int(r.choice(notes)) + 12; pan = float(r.uniform(-0.7, 0.7))
                tr.add(c(('ka', bar, k), lambda: kalimba(m, 1.4)), tb, 0.10, pan=pan)
            if bar >= 8:
                fm = notes[1] + 12 if bar % 2 == 0 else notes[2] + 12
                tr.add(c(('fl', bar), lambda: flute(fm, BAR * 0.95, 0.004, 0.14)), t0, 0.07, -0.3)
    return tr.stereo()

def main():
    st = build()
    st = pingpong(st, B * 0.75, 0.38, 0.2)
    st = apply_reverb(st, 0.5, 5.0, 3600)
    loop = st[:, N: 2 * N].copy()
    finish(loop, OUT + 'explore.wav', -19)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-stream_loop', '1', '-i', OUT + 'explore.wav', '-b:a', '192k', OUT + 'explore_x2.mp3'], check=True)
    print('loop samples', N, 'seconds', N / SR)

if __name__ == '__main__':
    main()
