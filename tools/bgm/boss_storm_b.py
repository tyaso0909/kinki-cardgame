# boss_storm_b.py — ボス「ストームの魔術師」の戦闘曲「雷雲の螺旋」をループ用に仕上げる（boss_storm_sketches.py の案B）
#   3周ぶん同じ音で並べて真ん中の1周を切り出す。ループでは最後の小節の「溜め」から頭の落雷へつながるので、頭の小節にも落雷を入れる。
#   風は8小節ごとに同じ音を少し重ねて並べ、端のフェードどうしが重なってつながるようにする。
import numpy as np
from synth import *
from victory_sketches import brass, timpani, cymbal, snare
from elite_sketches import spicc, snare_roll
from boss_collector_sketches import choir
from boss_loop_sketches import sbass, riser
from boss_storm_sketches import thunder, wind, zap

OUT = '/home/claude/work/bgm/'
BPM = 160; B = 60 / BPM; S = B / 4; BAR = 4 * B; NB = 24; L = NB * BAR
N = int(round(L * SR))
PROG = [(40, [52, 55, 59]), (40, [52, 55, 59]), (36, [52, 55, 60]), (38, [50, 54, 57]),
        (40, [52, 55, 59]), (35, [51, 54, 59]), (36, [52, 55, 60]), (35, [51, 54, 57])] * 3
MEL = {4: [(0, 76, 2), (2, 79, 2)], 5: [(0, 78, 3), (3, 76, 1)], 6: [(0, 72, 2), (2, 74, 2)], 7: [(0, 75, 4)],
       12: [(0, 76, 1), (1, 79, 1), (2, 83, 2)], 13: [(0, 81, 3), (3, 79, 1)], 14: [(0, 84, 2), (2, 83, 2)], 15: [(0, 82, 4)],
       20: [(0, 88, 2), (2, 86, 2)], 21: [(0, 83, 3), (3, 86, 1)], 22: [(0, 84, 2), (2, 81, 2)], 23: [(0, 83, 4)]}

def build():
    tr = Track(3 * L + 6)
    cache = {}
    def c(key, fn):
        if key not in cache: cache[key] = fn()
        return cache[key]
    for p in range(3):
        base = p * L
        for s in range(3):
            tr.add(c(('wind', s), lambda: wind(8 * BAR + 4.0, 7 + s)), base + s * 8 * BAR - 2.0, 0.7)
        for bar in range(NB):
            t0 = base + bar * BAR; root, ch = PROG[bar]
            ph = bar % 8
            arp = [ch[0], ch[1], ch[2], ch[0] + 12]
            for s in range(16):
                m = arp[s % 4] + 12 + 12 * ((s // 4 + ph) // 4 % 2) + (ph % 4)
                tr.add(c(('sp', m), lambda: spicc(m, 0.08, 1.2)), t0 + s * S, 0.11, (-0.4 + 0.8 * (s % 8) / 7))
            cut = 900 + 80 * ph
            for e in range(8): tr.add(c(('sb', root, cut), lambda: sbass(root - 12, S * 1.7, cut)), t0 + e * 2 * S, 0.24)
            for q in range(4): tr.add(c('kick', lambda: kick(0.9)), t0 + q * B, 0.26)
            tr.add(c('sn', lambda: snare(0.7)), t0 + B, 0.10); tr.add(c('sn', lambda: snare(0.7)), t0 + 3 * B, 0.12)
            for e in range(8): tr.add(c('hat', lambda: hat(0.03)), t0 + e * 2 * S + S, 0.05, pan=0.35)
            tr.add(c(('ti', root), lambda: timpani(root + 12, 0.9)), t0, 0.30)
            if ph % 2 == 1: tr.add(zap(1.0, seed=bar), t0 + 3.5 * B, 0.35, pan=0.6 if bar % 4 == 1 else -0.6)
            if ph == 7:
                tr.add(c('ris', lambda: riser(BAR)), t0, 0.45); tr.add(c('roll', lambda: snare_roll(BAR, 0.05, 1.0)), t0, 0.2)
                tr.add(c(('ch', bar), lambda: choir([ch[0] + 12, ch[1] + 12, ch[2] + 12], BAR * 0.95, 'o')), t0, 0.3)
            if ph == 0:
                tr.add(thunder(4.0, 1.0, seed=bar + 50), t0 - 0.03, 0.6); tr.add(c('cy', lambda: cymbal(2.5)), t0, 0.22)
                for n_ in [root, root + 7, root + 12, root + 15]: tr.add(brass(n_ + 12, B * 1.5, 1.2), t0, 0.08)
            for i, (b, m, l) in enumerate(MEL.get(bar, [])):
                tr.add(c(('br', bar, i), lambda: brass(m - 12, l * B * 0.95, 1.0)), t0 + b * B, 0.20, 0.0)
                tr.add(c(('cm', bar, i), lambda: choir([m], l * B * 0.95, 'a')), t0 + b * B, 0.20, 0.0)
    return tr.stereo()

def main():
    from scipy.io import wavfile
    st = apply_reverb(build(), 0.28, 2.4, 4500)
    loop = st[:, N: 2 * N]
    wavfile.write(OUT + 'boss_storm_raw.wav', SR, (loop.T / np.abs(loop).max() * 0.6 * 32767).astype(np.int16))
    print('loop samples', N, 'seconds', round(N / SR, 3))

if __name__ == '__main__':
    main()
