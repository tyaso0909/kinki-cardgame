# boss_mirror_a.py — 最終ボス「鏡の主」の戦闘曲「鏡の玉座」をループ用に仕上げる（boss_mirror_sketches.py の案A）
#   1周ぶんの音（残響の前）を作り、0・L・2L に重ねて3周にしてから残響をかけ、真ん中の1周を取り出す。
#   ループでは最後の小節の小太鼓のロールから頭へ入るので、頭の小節にもシンバルを入れる。
import numpy as np
from synth import *
from victory_sketches import brass, timpani, cymbal, snare
from elite_sketches import spicc, tremolo, legato, taiko, snare_roll
from boss_collector_sketches import choir, organ
from explore_sketches import glass
from boss_loop_sketches import riser
from boss_mirror_sketches import invert

OUT = '/home/claude/work/bgm/'
BPM = 120; B = 60 / BPM; E = B / 2; BAR = 4 * B; NB = 24; L = NB * BAR
N = int(round(L * SR))

def one_pass():
    tr = Track(L + 6)
    prog = [(36, [60, 63, 67]), (36, [60, 63, 67]), (32, [60, 63, 68]), (32, [60, 63, 68]),
            (29, [60, 65, 68]), (29, [60, 65, 68]), (31, [59, 62, 67]), (31, [59, 62, 67])] * 3
    theme = [(0, 72, 1.5), (1.5, 75, 0.5), (2, 74, 1), (3, 72, 1), (4, 71, 1.5), (5.5, 72, 0.5), (6, 67, 2)]
    mirror = invert(theme, 67)
    for bar in range(NB):
        t0 = bar * BAR; root, ch = prog[bar]
        sec = bar // 8
        for e in range(8): tr.add(spicc(root + 12 + (7 if e % 4 == 2 else 0), 0.16), t0 + e * E, 0.22 if e % 2 == 0 else 0.15, -0.15)
        if bar % 2 == 0: tr.add(organ(root, BAR * 2 * 0.98, (1, 0.7, 0.3, 0.2, 0.1), att=0.2), t0, 0.55, 0.0)
        tr.add(timpani(root + 12, 1.0), t0, 0.42); tr.add(timpani(root + 12, 0.6), t0 + 2.5 * B, 0.25)
        tr.add(taiko(0.9), t0, 0.25); tr.add(taiko(0.7), t0 + 2 * B, 0.2)
        tr.add(snare(0.7), t0 + B, 0.08); tr.add(snare(0.7), t0 + 3 * B, 0.10)
        if bar % 4 == 0: tr.add(choir([ch[0], ch[1], ch[2], ch[0] + 12], BAR * 3.9, 'a' if sec < 2 else 'o'), t0, 0.26 + 0.04 * sec)
        if bar % 2 == 0:
            if sec in (0, 2):
                for (b, m, l) in theme: tr.add(brass(m - 12, l * B * 0.95, 1.0), t0 + b * B, 0.22, -0.2)
            if sec in (1, 2):
                for (b, m, l) in mirror:
                    tr.add(legato(m, l * B * 0.95, 3600), t0 + b * B, 0.17, 0.25); tr.add(legato(m - 12, l * B * 0.95), t0 + b * B, 0.10, 0.25)
            if sec == 2:
                for (b, m, l) in theme: tr.add(glass(m + 12, 2.0, 0.6), t0 + b * B, 0.08, -0.35)
                for (b, m, l) in mirror: tr.add(glass(m + 12, 2.0, 0.6), t0 + b * B, 0.06, 0.35)
        if bar % 8 == 7: tr.add(snare_roll(BAR, 0.05, 1.0), t0, 0.16); tr.add(riser(BAR), t0, 0.25)
        if bar % 8 == 0: tr.add(cymbal(3.0), t0, 0.22)
        if sec == 2 and bar % 2 == 1: tr.add(tremolo([ch[0] + 24, ch[2] + 24], BAR, 4500), t0, 0.06, 0.3)
    return tr.stereo()

def main():
    from scipy.io import wavfile
    one = one_pass()
    st = np.zeros((2, 3 * N + one.shape[1]))
    for p in range(3): st[:, p * N: p * N + one.shape[1]] += one
    st = apply_reverb(st, 0.36, 3.4, 4500)
    loop = st[:, N: 2 * N]
    wavfile.write(OUT + 'boss_mirror_raw.wav', SR, (loop.T / np.abs(loop).max() * 0.6 * 32767).astype(np.int16))
    print('loop samples', N, 'seconds', round(N / SR, 3))

if __name__ == '__main__':
    main()
