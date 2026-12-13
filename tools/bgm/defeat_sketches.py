# defeat_sketches.py — 敗北の短い曲（一度だけ鳴る）のすり合わせ用スケッチ2案（不気味・飲み込まれる、中くらいのテンポ、ほかの曲とは別の曲）
#   A 呑まれる（96 BPM。半音ずつ沈む低い木管の不協和、遅くなっていく心音、音程ごと沈む和音、最後に深い一撃）
#   B 禁域の口（96 BPM。逆再生の吸い込み、少しずつ音程が狂って暗くなる鐘、不協和な弦の膨らみ、最後にごくりと呑む音）
import numpy as np, subprocess, sys
from synth import *
from shop_sketches import ks, clarinet, bowed, whisper
from victory_sketches import timpani, cymbal

OUT = '/home/claude/work/bgm/'

def glide_pad(ms, dur, fall=12, cutoff0=1600, cutoff1=250):
    """音程ごとゆっくり沈んでいく和音（fall 半音ぶん下がる）。明るさも閉じていく。"""
    n = int(dur * SR); t = np.arange(n) / SR
    k = (t / dur) ** 1.6
    out = np.zeros(n)
    for m in ms:
        for d in (-9, 0, 9):
            f = mtof(m) * 2 ** ((-fall * k) / 12) * 2 ** (d / 1200)
            ph = 2 * np.pi * np.cumsum(f) / SR + rng.uniform(0, 6.28)
            out += sum(np.sin(h * ph) / h for h in range(1, 9))
    out /= (len(ms) * 3)
    out = sweep_lowpass(out, cutoff0, cutoff1, 24)
    return out * np.minimum(1, t / 0.8) * np.minimum(1, (dur - t) / 1.5).clip(0) * 0.5

def heartbeat(g=1.0):
    n = int(0.5 * SR); t = np.arange(n) / SR
    f = 55 + 25 * np.exp(-t / 0.03)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(ph) + 0.6 * np.sin(2 * ph) + 0.35 * np.sin(3 * ph)) * np.exp(-t / 0.12)   # 小さなスピーカーでも聴こえるよう倍音を足す
    x += bandpass(rng.standard_normal(n), 150, 600) * np.exp(-t / 0.02) * 0.5
    return lowpass(x, 700, 2) * g

def boom():
    n = int(4.0 * SR); t = np.arange(n) / SR
    f = 30 + 40 * np.exp(-t / 0.15)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 1.4)
    x += lowpass(rng.standard_normal(n), 400, 2) * np.exp(-t / 0.6) * 0.5
    return x * 0.8

def gulp():
    """ごくりと呑み込む音：低い音が一気に落ち、詰まった息のノイズ。"""
    n = int(1.6 * SR); t = np.arange(n) / SR
    f = 160 * np.exp(-t / 0.18) + 28
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.5)
    x += bandpass(rng.standard_normal(n), 300, 1200) * np.exp(-t / 0.06) * 0.5
    return x * 0.8

def reverse(x):
    return x[::-1].copy()

def render(name, tr, length, reverb=0.4, rev_s=3.5, tail=3.0, closing=True):
    st = tr.stereo()
    st = apply_reverb(st, reverb, rev_s, 3000)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -18)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name, round(n / SR, 1), 's')

# ---------------------------------------------------------------- A 呑まれる
def sketch_a():
    BPM = 96; B = 60 / BPM
    tr = Track(20)
    # 半音ずつ沈む2声（下の声と増4度上の声）：A→G#→G→F#→F→E→E♭→D
    low = [57, 56, 55, 54, 53, 52, 51, 50]
    for i, m in enumerate(low):
        tr.add(clarinet(m - 12, B * 1.05, 0.004, 0.08, -0.5), i * B, 0.30, -0.15)
        tr.add(clarinet(m - 6, B * 1.05, 0.006, 0.06, -0.5), i * B + 0.03, 0.18, 0.2)
    # 音程ごと沈む和音（不協和）
    tr.add(glide_pad([57, 60, 63, 68], 11.0, 14, 1600, 220), 0, 0.30)
    # 遅くなっていく心音（ドク・ドク）
    t = 0.0; gap = B
    while t < 9.0:
        tr.add(heartbeat(1.0), t, 0.45); tr.add(heartbeat(0.7), t + 0.22, 0.35)
        t += gap; gap *= 1.12
    # ささやき、最後の一撃と、閉じていく低いうなり
    tr.add(whisper(6.0), 2.0, 0.6, pan=-0.5); tr.add(whisper(5.0), 4.5, 0.5, pan=0.5)
    tr.add(boom(), 8 * B + 0.4, 0.35)
    tr.add(timpani(28, 1.0), 8 * B + 0.4, 0.4)
    tr.add(bowed(38, 7.0, 420), 8 * B, 0.26)
    render('D_A_nomareru', tr, 13.5, 0.45, 3.8, 2.5)

# ---------------------------------------------------------------- B 禁域の口
def sketch_b():
    BPM = 96; B = 60 / BPM
    tr = Track(20)
    # 吸い込み：逆再生のシンバルと鐘
    tr.add(reverse(cymbal(2.4)), 0, 0.35)
    tr.add(reverse(ks(76, 2.2, 0.998, 0.9)), 0.2, 0.25, pan=0.4)
    t1 = 2.4
    # 下がっていく鐘の動機。繰り返すたびに音程が狂って（少しずつ下がって）暗くなる
    motif = [76, 75, 72, 71, 68, 67, 64, 63]
    for rep in range(3):
        det = -0.35 * rep               # 半音単位
        for i, m in enumerate(motif):
            x = ks(m, 1.4, 0.996 - 0.003 * rep, 0.9 - 0.25 * rep, seed=rep * 10 + i)
            if det:
                # 音程を少し下げる（読み出し位置をずらして伸ばす）
                k = 2 ** (det / 12); idx = np.arange(0, len(x) - 1, k)
                x = np.interp(idx, np.arange(len(x)), x)
            tr.add(lowpass(x, 5000 - 1500 * rep, 1), t1 + (rep * 8 + i) * B / 2, 0.20 - 0.03 * rep, pan=(-0.4 if i % 2 else 0.4) * (1 - 0.3 * rep))
    # 不協和な弦の膨らみ（C・D♭・F#・G）
    for m, pn in [(48, -0.3), (49, 0.3), (54, -0.2), (55, 0.2)]:
        tr.add(bowed(m, 9.0, 900), t1, 0.16, pan=pn)
    tr.add(glide_pad([60, 61, 66, 67], 9.0, 5, 1200, 300), t1 + 1.0, 0.18)
    tr.add(whisper(5.0), t1 + 3.0, 0.6, pan=0.6)
    # ごくり
    tend = t1 + 24 * B / 2 + 0.3
    tr.add(gulp(), tend, 0.55)
    tr.add(boom(), tend + 0.05, 0.3)
    tr.add(whisper(4.0), tend + 0.6, 0.35, pan=-0.6)
    render('D_B_kinki_no_kuchi', tr, tend + 3.5, 0.42, 3.5, 2.5)

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
