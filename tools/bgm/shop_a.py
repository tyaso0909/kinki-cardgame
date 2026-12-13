# shop_a.py — ショップ BGM「黒い天幕」をループ用に仕上げる（shop_sketches.py の案A）
#   3周ぶん同じ音で並べて真ん中の1周を切り出す（前の周の残響や伸ばした音がそのまま頭に重なる）。
#   低い弦の持続音は4小節ごとに同じ音を少し重ねて並べ、端のフェードどうしが重なってつながるようにする。
import numpy as np, subprocess
from synth import *
from shop_sketches import ks, clarinet, zil, dum, tek, bowed, whisper

OUT = '/home/claude/work/bgm/'
BPM = 70; B = 60 / BPM; BAR = 4 * B; NB = 16; L = NB * BAR
N = int(round(L * SR))
D = 50
OST = [[0, 1, 4, 1, 0, 1, 4, 5], [7, 5, 4, 1, 0, 1, 4, 1], [0, 1, 4, 5, 7, 8, 7, 5], [4, 5, 4, 1, 0, -2, 0, 1]]
MEL = {4: [(0, 62, 1.5, 1), (1.5, 63, .5, 0), (2, 66, 2, 0)],
       5: [(0, 67, 1, 0), (1, 66, 1, 0), (2, 63, 2, 1)],
       6: [(0, 62, 1, 0), (1, 63, .5, 0), (1.5, 62, .5, 0), (2, 60, 2, 1)],
       7: [(0, 62, 4, 2)],
       8: [(0, 69, 1.5, 1), (1.5, 70, .5, 0), (2, 69, 1, 0), (3, 67, 1, 0)],
       9: [(0, 66, 1.5, 0), (1.5, 67, .5, 0), (2, 66, 1, 0), (3, 63, 1, 0)],
       10: [(0, 66, 1, 0), (1, 67, 1, 0), (2, 69, 1, 0), (3, 72, 1, 1)],
       11: [(0, 70, 3, 0), (3, 69, 1, 0)],
       12: [(0, 67, 1.5, 1), (1.5, 66, .5, 0), (2, 63, 2, 0)],
       13: [(0, 66, 1, 0), (1, 63, 1, 0), (2, 62, 2, 0)],
       14: [(0, 60, 1, 0), (1, 62, 1, 0), (2, 63, 1, 0), (3, 66, 1, 0)],
       15: [(0, 62, 4, 2)]}

def build():
    tr = Track(3 * L + 8)
    cache = {}
    def c(key, fn):
        if key not in cache: cache[key] = fn()
        return cache[key]
    for p in range(3):
        base = p * L
        for s in range(4):
            s0 = base + s * 4 * BAR
            tr.add(c(('bw1', s % 2), lambda: bowed(D - 12, 4 * BAR + 3.0, 500)), s0 - 1.5, 0.35)
            tr.add(c(('bw2', s % 2), lambda: bowed(D - 5, 4 * BAR + 3.0, 600)), s0 - 1.5, 0.16)
        tr.add(c('wh1', lambda: whisper(6.0)), base + 3 * BAR, 0.5, pan=-0.6)
        tr.add(c('wh2', lambda: whisper(6.0)), base + 11 * BAR, 0.5, pan=0.6)
        for bar in range(NB):
            t0 = base + bar * BAR
            pat = OST[bar % 4]
            for e, s in enumerate(pat):
                tr.add(c(('ud', bar, e), lambda: ks(D + 12 + s, 1.2, 0.995, 0.6, seed=bar * 8 + e)),
                       t0 + e * B / 2 + (0.03 if e % 2 else 0), 0.17 if e % 2 == 0 else 0.11, pan=-0.25)
            # 太鼓は頭の2小節も鳴らす（ループでは曲の頭が「入り」ではないので、刻みを途切れさせない）
            g = 1.0 if bar >= 2 else 0.7
            tr.add(c('dum', dum), t0, 0.35 * g); tr.add(c('tek', tek), t0 + 1.5 * B, 0.18 * g); tr.add(c('tek', tek), t0 + 2 * B, 0.14 * g)
            tr.add(c('dum', dum), t0 + 2.5 * B, 0.28 * g); tr.add(c('tek', tek), t0 + 3 * B, 0.18 * g)
            if bar % 4 == 0: tr.add(c('z1', lambda: zil(96)), t0, 0.25, pan=0.5)
            if bar % 4 == 2: tr.add(c('z2', lambda: zil(98)), t0 + 2 * B, 0.18, pan=-0.5)
            for i, (b, m, l, bend) in enumerate(MEL.get(bar, [])):
                tr.add(c(('cl', bar, i), lambda: clarinet(m, l * B, 0.007, 0.06, -bend)), t0 + b * B, 0.26, 0.15)
                if bar >= 8:
                    tr.add(c(('dl', bar, i), lambda: ks(m, 1.4, 0.996, 0.8, seed=bar * 3 + int(b * 2))), t0 + b * B + 0.01, 0.10, -0.4)
    return tr.stereo()

def main():
    from scipy.io import wavfile
    st = build()
    st = pingpong(st, B * 0.75, 0.25, 0.1)
    st = apply_reverb(st, 0.3, 2.6, 3800)
    loop = st[:, N: 2 * N]
    pk = np.abs(loop).max()
    wavfile.write(OUT + 'shop_raw.wav', SR, (loop.T / pk * 0.6 * 32767).astype(np.int16))
    print('loop samples', N, 'seconds', round(N / SR, 3))

if __name__ == '__main__':
    main()
