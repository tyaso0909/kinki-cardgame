# boss_time_a.py — ボス「時間泥棒」の戦闘曲「盗まれた秒針」をループ用に仕上げる（boss_time_sketches.py の案A）
#   1周ぶんの音（残響の前）を作り、それを 0・L・2L の位置に重ねて3周にする（前の周の伸びた音がそのまま次の頭に重なる）。
#   そのあと各周の「時が止まる」処理（テープストップ → 無音と秒針1つ → 逆回しの吸い込み）を同じ位置にかけ、残響をかけて真ん中の1周を取り出す。
import numpy as np
from synth import *
from boss_time_sketches import a_events, A_BPM, tape_stop, reverse_swell, tick

OUT = '/home/claude/work/bgm/'
B = 60 / A_BPM; BAR = 4 * B; NB = 24; L = NB * BAR
N = int(round(L * SR))

def main():
    from scipy.io import wavfile
    tr = Track(L + 6)
    a_events(tr, 0.0, NB)
    one = tr.stereo()
    st = np.zeros((2, 3 * N + one.shape[1]))
    for p in range(3): st[:, p * N: p * N + one.shape[1]] += one
    tk = tick(1.0, True)
    for p in range(3):
        base = p * N / SR
        for k in range(3):
            stop_t = base + (k * 8 + 6) * BAR + 2 * B
            st = tape_stop(st, stop_t, 2 * B)
            z0 = int((stop_t + 2 * B) * SR); z1 = int((base + (k * 8 + 8) * BAR - 1.2 * B) * SR)
            st[:, z0:z1] = 0
            i = int((base + (k * 8 + 7) * BAR + B) * SR); st[:, i:i + len(tk)] += tk * 0.25
            st = reverse_swell(st, base + (k * 8 + 8) * BAR, 1.2 * B, base + (k * 8 + 5) * BAR)
    st = apply_reverb(st, 0.28, 2.4, 4500)
    loop = st[:, N: 2 * N]
    wavfile.write(OUT + 'boss_time_raw.wav', SR, (loop.T / np.abs(loop).max() * 0.6 * 32767).astype(np.int16))
    print('loop samples', N, 'seconds', round(N / SR, 3))

if __name__ == '__main__':
    main()
