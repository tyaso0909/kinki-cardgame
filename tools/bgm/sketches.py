# sketches.py — 通常戦闘BGMのすり合わせ用スケッチ3案（各約28秒、138 BPM）
import numpy as np, subprocess, sys
from synth import *

BPM = 138
BEAT = 60 / BPM
S16 = BEAT / 4
BARS = 16
LEN = BARS * 4 * BEAT

def tail_fade(st, start, length=2.5):
    n = st.shape[1]; i0 = int(start * SR); i1 = min(n, int((start + length) * SR))
    g = np.ones(n); g[i0:i1] = np.linspace(1, 0, i1 - i0); g[i1:] = 0
    return st * g

def render(name, tr, reverb=0.3, rev_s=2.6, delay=None):
    st = tr.stereo()
    if delay: st = pingpong(st, *delay)
    st = apply_reverb(st, reverb, rev_s)
    st = tail_fade(st, LEN - 0.4, 2.8)
    st = st[:, : int((LEN + 2.4) * SR)]
    wav = f'/home/claude/work/bgm/{name}.wav'
    finish(st, wav, -17)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', wav.replace('.wav', '.mp3')], check=True)
    print('done', name)

# ---------------------------------------------------------------- A 静かな駆動（Dマイナー、16分のアルペジオが淡々と進む）
def sketch_a():
    tr = Track(LEN)
    # i – VI – III – VII（Dm9 – B♭maj7 – Fmaj7 – Csus2）を2小節ずつ
    chords = [
        ([50, 57, 60, 64, 65], 38),   # Dm9:   D A C E F   / bass D
        ([46, 53, 57, 62, 65], 34),   # B♭maj7(9)
        ([53, 57, 60, 64, 67], 41),   # Fmaj7(9)
        ([48, 55, 62, 64, 67], 36),   # Csus2(add E)
    ]
    arp_shape = [0, 2, 4, 3, 1, 4, 2, 3, 0, 2, 4, 3, 1, 3, 2, 4]
    for bar in range(BARS):
        ci = (bar // 2) % 4
        notes, root = chords[ci]
        t0 = bar * 4 * BEAT
        if bar % 2 == 0:
            tr.add(pad([n - 12 for n in notes[:3]] + notes[1:3], 8 * BEAT, cutoff=1000, a=0.9, r=1.6), t0, 0.16)
            tr.add(sub(root, 8 * BEAT - 0.05, a=0.08, r=0.3), t0, 0.32)
        for k in range(16):
            m = notes[arp_shape[k]] + 12
            acc = 1.0 if k % 4 == 0 else 0.72
            bright = 1800 + 900 * ((bar % 8) / 7)          # 8小節かけて少し明るく
            tr.add(pluck(m, S16 * 0.8, bright, 0.16, 'saw'), t0 + k * S16, 0.085 * acc, pan=(-0.35 if k % 2 else 0.35))
        # パーカッション：小節頭だけ柔らかいキック、裏拍にハイハット、後半からシェイカー
        tr.add(kick(0.8), t0, 0.32)
        for b in range(4):
            tr.add(hat(0.03, 9000), t0 + (b + 0.5) * BEAT, 0.05, pan=0.2)
        if bar >= 8:
            for k in range(16):
                tr.add(shaker(0.04), t0 + k * S16, 0.035 * (1.0 if k % 2 else 0.6), pan=-0.25)
    render('A_shizukana_kudou', tr, reverb=0.28, delay=(BEAT * 0.75, 0.35, 0.22))

# ---------------------------------------------------------------- B 浮遊する遺跡（Eマイナー、ハーフタイムの拍＋まばらな鐘の旋律）
def sketch_b():
    tr = Track(LEN)
    chords = [
        ([52, 59, 62, 66, 67], 40),   # Em9
        ([48, 55, 59, 62, 66], 36),   # Cmaj7(#11)
        ([45, 52, 55, 59, 60], 33),   # Am9
        ([47, 54, 57, 62, 64], 35),   # Bm7(11)
    ]
    melody = [  # (小節内の拍, MIDI, 長さ拍) 2小節ぶん × 4、ペンタトニック中心
        [(0, 79, 2), (2.5, 76, 1.5), (5, 74, 1), (6, 71, 2)],
        [(0, 76, 3), (3.5, 74, 0.5), (4, 71, 2), (6.5, 69, 1.5)],
        [(0, 72, 2), (2, 74, 1), (3, 76, 3), (7, 79, 1)],
        [(0, 78, 4), (5, 76, 1), (6, 74, 2)],
    ]
    for bar in range(BARS):
        ci = (bar // 2) % 4
        notes, root = chords[ci]
        t0 = bar * 4 * BEAT
        if bar % 2 == 0:
            tr.add(pad(notes, 8 * BEAT, cutoff=1700, a=1.4, r=2.2, voices=3, spread=14), t0, 0.15)
            for (b, m, l) in melody[ci]:
                if bar >= 4 or b < 4:                    # 最初の2周は旋律を少なめに
                    tr.add(bell(m, 2.4), t0 + b * BEAT, 0.14, pan=0.15)
        # 8分で刻むベース（音量は控えめ、ルートとオクターブ）
        for e in range(8):
            m = root if e % 2 == 0 else root + 12
            tr.add(pluck(m, BEAT * 0.4, 700, 0.1, 'saw'), t0 + e * BEAT / 2, 0.16 * (1 if e % 2 == 0 else 0.7))
        # ハーフタイム：1拍目キック、3拍目リム風、16分の細かいハイハット
        tr.add(kick(0.9), t0, 0.34)
        tr.add(bandpass(hat(0.06, 2000), 1200, 3000) * 2.2, t0 + 2 * BEAT, 0.12, pan=-0.1)
        for k in range(16):
            if k % 2 == 1 or bar >= 8:
                tr.add(hat(0.018, 10000), t0 + k * S16, 0.03 * (1 if k % 4 == 2 else 0.6), pan=0.3)
    render('B_fuyuu_suru_iseki', tr, reverb=0.38, rev_s=3.2, delay=(BEAT * 1.5, 0.3, 0.18))

# ---------------------------------------------------------------- C 深い思索（Aドリア、3音ずつ繰り返すアルペジオ＝4拍子とずれて回る）
def sketch_c():
    tr = Track(LEN)
    chords = [
        ([57, 60, 64, 67, 71], 33),   # Am9
        ([57, 62, 66, 69, 72], 38),   # D9/A（ドリアの明るいIV）
        ([53, 57, 60, 64, 67], 29),   # Fmaj7(9)
        ([55, 59, 62, 64, 69], 31),   # G6(9)
    ]
    cell = [0, 1, 3]                                     # 3音セルを16分で回す → 3拍ごとに頭が戻らずに揺れる
    k_global = 0
    for bar in range(BARS):
        ci = (bar // 2) % 4
        notes, root = chords[ci]
        t0 = bar * 4 * BEAT
        if bar % 2 == 0:
            tr.add(pad(notes[:4], 8 * BEAT, cutoff=900, a=1.6, r=2.0, wave='tri', voices=2, spread=8), t0, 0.22)
            tr.add(sub(root, 8 * BEAT - 0.05, a=0.3, r=0.6), t0, 0.3)
        for k in range(16):
            step = cell[k_global % 3] + (1 if (k_global // 3) % 4 == 3 else 0)
            m = notes[step] + 12
            tr.add(pluck(m, S16 * 0.9, 1500, 0.2, 'square'), t0 + k * S16, 0.075 * (1 if k_global % 3 == 0 else 0.65),
                   pan=[-0.4, 0.0, 0.4][k_global % 3])
            k_global += 1
        for k in range(16):
            if k % 2 == 1:
                tr.add(shaker(0.05), t0 + k * S16, 0.03, pan=0.25)
        if bar >= 8:                                     # 後半は心拍のような二つ打ちのキック
            tr.add(kick(0.7), t0, 0.28); tr.add(kick(0.5), t0 + 0.75 * BEAT, 0.18)
            tr.add(kick(0.7), t0 + 2 * BEAT, 0.28); tr.add(kick(0.5), t0 + 2.75 * BEAT, 0.18)
        if bar % 4 == 3:                                 # 4小節ごとに遠くの鐘
            tr.add(bell(chords[ci][0][4] + 12, 3.0), t0 + 3 * BEAT, 0.08, pan=-0.3)
    render('C_fukai_shisaku', tr, reverb=0.34, rev_s=3.0, delay=(BEAT * 0.75, 0.4, 0.2))

which = sys.argv[1] if len(sys.argv) > 1 else 'abc'
if 'a' in which: sketch_a()
if 'b' in which: sketch_b()
if 'c' in which: sketch_c()
