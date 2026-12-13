# title_c.py — タイトル／メインメニューBGM「封印の子守歌」本番版（案Cを発展）。
# Aマイナー、3拍子・66 BPM、36小節（約98秒）のループ。2回続けて鳴らし、2回目だけを切り出して継ぎ目をなくす。
import numpy as np, subprocess
from synth import *
from title_sketches import epiano, mbox, choir, drone, wind, lead

BPM = 66
B = 60 / BPM
BAR = 3 * B
NB = 36
LEN = NB * BAR
OUT = '/home/claude/work/bgm/'

# 半音ずつ下がる低音の進行（主題）: Am – E/G# – C/G – D/F# – Fmaj7 – E7
PA = [([57, 60, 64], 45), ([56, 59, 64], 44), ([55, 60, 64], 43), ([54, 57, 62], 42), ([53, 57, 60, 64], 41), ([52, 56, 59, 62], 40)]
# 中間部: Fmaj7 – G – Em7 – Am – Dm7 – E7(♭9)
PB = [([53, 57, 60, 64], 41), ([55, 59, 62], 43), ([52, 55, 59, 62], 40), ([57, 60, 64], 45), ([53, 57, 60, 62], 38), ([56, 59, 62, 65], 40)]

M1 = [[(0, 76, 2), (2, 72, 1)], [(0, 71, 1), (1, 72, 1), (2, 71, 1)], [(0, 72, 2), (2, 67, 1)],
      [(0, 69, 1), (1, 72, 1), (2, 74, 1)], [(0, 77, 2), (2, 76, 1)], [(0, 74, 1), (1, 71, 1), (2, 68, 1)]]
M2 = [[(0, 81, 2), (2, 76, 1)], [(0, 83, 1), (1, 84, 1), (2, 83, 1)], [(0, 84, 2), (2, 79, 1)],
      [(0, 81, 1), (1, 84, 1), (2, 86, 1)], [(0, 89, 2), (2, 88, 1)], [(0, 86, 1), (1, 83, 1), (2, 80, 1)]]
MB = [[(0, 72, 1), (1, 77, 1), (2, 76, 1)], [(0, 74, 2), (2, 71, 1)], [(0, 76, 1), (1, 79, 1), (2, 76, 1)],
      [(0, 72, 3)], [(0, 74, 1), (1, 77, 1), (2, 81, 1)], [(0, 80, 2), (2, 71, 1)]]
INTRO = [None, None, None, None, [(0, 88, 2), (2, 84, 1)], [(0, 83, 1), (1, 80, 1), (2, 83, 1)]]
OUTRO = [[(0, 76, 2), (2, 72, 1)], [(0, 71, 3)], [(0, 72, 2), (2, 67, 1)], [(0, 69, 3)], [(0, 77, 3)], [(0, 74, 1), (1, 71, 1), (2, 68, 1)]]

# 区間: (進行, 主旋律, 下で重ねる旋律, 合唱, 主旋律の楽器)
SECTIONS = [
    (PA, INTRO, None, False, 'mbox'),     # 1 導入：伴奏だけ、終わりに旋律の気配
    (PA, M1, None, False, 'mbox'),        # 2 主題
    (PA, M2, M1, False, 'mbox'),          # 3 主題（1オクターブ上＋下で主題）
    (PB, MB, None, True, 'lead'),         # 4 中間部：笛のような旋律と合唱
    (PA, M1, None, True, 'mbox'),         # 5 主題の再現（合唱つき）
    (PA, OUTRO, None, False, 'mbox'),     # 6 ほどけて導入へ戻る
]

def place(tr, mel, t0, inst, gain, pan, transpose=0):
    for (b, m, l) in mel:
        if inst == 'mbox': tr.add(mbox(m + transpose, 2.6), t0 + b * B, gain, pan)
        else: tr.add(lead(m + transpose, l * B, 0.005), t0 + b * B, gain, pan)

def build():
    tr = Track(LEN * 3)
    cache = {}
    def ep(m, d, br):
        k = (m, round(d, 3), br)
        if k not in cache: cache[k] = epiano(m, d, br)
        return cache[k]
    for rep in range(3):   # 前後の周も鳴らし、真ん中の周だけ使う（先取りで始まる持続音の頭も入る）
        base = rep * LEN
        for si, (prog, mel, under, ch, inst) in enumerate(SECTIONS):
            s0 = base + si * 6 * BAR
            # 持続低音と風：区間ごとに少し重ねてつなぐ（両端2秒で交差）
            # 2回とも同じ波形を使う（乱数の位相・ノイズが違うと、ループの継ぎ目で波形が飛ぶ）
            if ('dr', si) not in cache: cache[('dr', si)] = drone(33 if prog is PA else 29, 6 * BAR + 2.0, 240)
            if ('wi', si) not in cache: cache[('wi', si)] = wind(6 * BAR + 3.0)
            tr.add(cache[('dr', si)], s0 - 1.0, 0.36)
            tr.add(cache[('wi', si)], s0 - 1.5, 0.26 if si != 3 else 0.18, pan=(-0.2 if si % 2 else 0.2))
            for lb in range(6):
                t0 = s0 + lb * BAR
                notes, root = prog[lb]
                soft = 0.8 if si in (0, 5) else 1.0
                tr.add(ep(root, B * 0.95, 0.6), t0, 0.3 * soft)
                for b in (1, 2):
                    for j, n in enumerate(notes):
                        tr.add(ep(n, B * 0.8, 0.5), t0 + b * B + j * 0.012, 0.07 * soft, pan=0.3 if b == 2 else -0.3)
                if ch and lb % 2 == 0:
                    tr.add(choir([n for n in prog[lb][0][:3]], 2 * BAR, a=1.4, r=1.8), t0, 0.12)
                m = mel[lb]
                if m:
                    if inst == 'mbox':
                        gain = 0.34 if si != 2 else 0.26
                        if si == 5 and lb == 4: gain = 0.26
                        place(tr, m, t0, 'mbox', gain, 0.12)
                    else:
                        place(tr, m, t0, 'lead', 0.2, 0.05, 12)
                        place(tr, m, t0, 'mbox', 0.1, 0.25, 12)          # 中間部は笛にオルゴールを薄く重ねる
                if under and under[lb]:
                    place(tr, under[lb], t0, 'lead', 0.1, -0.15)
    return tr

def main():
    st = build().stereo()
    st = pingpong(st, B * 0.5, 0.3, 0.12)
    st = apply_reverb(st, 0.45, 4.0, 3600)
    n0 = int(round(LEN * SR)); loop = st[:, n0: 2 * n0]
    finish(loop, OUT + 'title.wav', -18)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', OUT + 'title.wav', '-b:a', '192k', OUT + 'title.mp3'], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-stream_loop', '1', '-i', OUT + 'title.wav', '-b:a', '192k', OUT + 'title_x2.mp3'], check=True)
    print('loop seconds', loop.shape[1] / SR)

if __name__ == '__main__':
    main()
