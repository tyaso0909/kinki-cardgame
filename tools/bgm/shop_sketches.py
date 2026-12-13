# shop_sketches.py — ショップ BGM のすり合わせ用スケッチ2案（怪しげな闇商人、ゆったり、ほかの曲とは別の曲）
#   A 黒い天幕（D のヒジャーズ風の音階、70 BPM。撥弦楽器の反復、太鼓、くすんだ木管の旋律）
#   B 骨董の囁き（A マイナー、64 BPM。ゆっくりしたハバネラのリズム、半音ずつ下がる低音、木管、時計の音）
import numpy as np, subprocess, sys
from scipy.signal import lfilter
from synth import *

OUT = '/home/claude/work/bgm/'

# ---------------------------------------------------------------- 楽器
def ks(m, dur, decay=0.996, bright=0.5, seed=0):
    """カープラス・ストロング法の撥弦（ウード／ダルシマー風）。lfilter で一気に計算する。"""
    f = mtof(m); Nd = max(2, int(round(SR / f)))
    n = int(dur * SR)
    r = np.random.default_rng(seed + m)
    exc = np.zeros(n); burst = r.uniform(-1, 1, Nd)
    burst = lfilter([bright, 1 - bright], [1], burst)             # 弾き始めの明るさ
    exc[:Nd] = burst
    a = np.zeros(Nd + 2); a[0] = 1; a[Nd] = -decay * 0.5; a[Nd + 1] = -decay * 0.5
    y = lfilter([1], a, exc)
    y *= np.minimum(1, (n - np.arange(n)) / (0.02 * SR))           # 最後だけ短くフェード
    return y * 0.5

def clarinet(m, dur, vib=0.006, breath=0.05, bend=0.0):
    """くすんだ木管：奇数倍音の多い波を絞る。bend で音の入りを少ししゃくる（半音単位）。"""
    n = int((dur + 0.4) * SR); t = np.arange(n) / SR
    bendc = bend * np.exp(-t / 0.08)
    f = mtof(m) * 2 ** (bendc / 12) * (1 + vib * np.sin(2 * np.pi * 4.8 * t) * np.clip((t - 0.3) / 0.5, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.33 * np.sin(3 * ph) + 0.18 * np.sin(5 * ph) + 0.08 * np.sin(7 * ph) + 0.12 * np.sin(2 * ph)
    x = lowpass(x, 2200, 2)
    x += bandpass(rng.standard_normal(n), mtof(m), mtof(m) * 3) * breath * 2
    return x * env_adsr(n, 0.06, 0.2, 0.85, 0.25, dur) * 0.4

def zil(m=96, dur=2.0):
    """指シンバル風：高い金属の響き（倍音がずれている）。"""
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for a, r, d in [(1, 1, 0.8), (0.6, 2.32, 0.5), (0.4, 4.1, 0.3), (0.25, 6.7, 0.2)])
    x[:30] *= np.linspace(0, 1, 30)
    return x * 0.25

def dum():
    n = int(0.6 * SR); t = np.arange(n) / SR
    f = 95 + 60 * np.exp(-t / 0.02)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22) + lowpass(rng.standard_normal(n), 600, 2) * np.exp(-t / 0.015) * 0.4
    return x * 0.7

def tek():
    n = int(0.25 * SR); t = np.arange(n) / SR
    x = bandpass(rng.standard_normal(n), 1800, 6000) * np.exp(-t / 0.025) + 0.4 * np.sin(2 * np.pi * 620 * t) * np.exp(-t / 0.03)
    return x * 0.45

def woodblock(f=900):
    n = int(0.2 * SR); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.035) + 0.3 * np.sin(2 * np.pi * f * 2.7 * t) * np.exp(-t / 0.015)
    return x * 0.4

def bowed(m, dur, cutoff=700):
    """低い弓の弦：ゆれる持続音。"""
    n = int(dur * SR); t = np.arange(n) / SR
    x = osc(mtof(m), n, 'saw', -5) + osc(mtof(m), n, 'saw', 5)
    x = lowpass(x, cutoff, 2) * (0.85 + 0.15 * np.sin(2 * np.pi * 0.23 * t))
    fade = np.minimum(1, np.minimum(t / 1.5, (dur - t) / 1.5).clip(0))
    return x * fade * 0.3

def whisper(dur):
    """ささやき声のような息の音のうねり（母音っぽく帯域を絞ったノイズ）。"""
    n = int(dur * SR); t = np.arange(n) / SR
    x = bandpass(rng.standard_normal(n), 1800, 3200) * 0.6 + bandpass(rng.standard_normal(n), 500, 900) * 0.3
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    return x * e * 0.12

def coin(m=100):
    """硬貨がきらっと鳴る音。"""
    n = int(0.9 * SR); t = np.arange(n) / SR; f = mtof(m)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.25) + 0.5 * np.sin(2 * np.pi * f * 1.48 * t) * np.exp(-t / 0.18)
    x[:20] *= np.linspace(0, 1, 20)
    return x * 0.2

def pizz(m, dur=0.6):
    return lowpass(ks(m, dur, 0.985, 0.2), 1800, 1) * 1.2

def render(name, tr, length, reverb=0.3, rev_s=2.6, delay=None, tail=3.5):
    st = tr.stereo()
    if delay: st = pingpong(st, *delay)
    st = apply_reverb(st, reverb, rev_s, 3800)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -18)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name)

# ---------------------------------------------------------------- A 黒い天幕
def sketch_a():
    BPM = 70; B = 60 / BPM; BAR = 4 * B; NB = 16; L = NB * BAR
    tr = Track(L + 5)
    D = 50   # D3
    # ウードの反復（8分）。小節ごとに少しずつ形を変える。音階: D E♭ F# G A B♭ C
    ost = [[0, 1, 4, 1, 0, 1, 4, 5], [7, 5, 4, 1, 0, 1, 4, 1], [0, 1, 4, 5, 7, 8, 7, 5], [4, 5, 4, 1, 0, -2, 0, 1]]
    # くすんだ木管の旋律（ゆっくり、しゃくりながら）
    mel = {4: [(0, 62, 1.5, 1), (1.5, 63, .5, 0), (2, 66, 2, 0)],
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
    tr.add(bowed(D - 12, L + 2, 500), 0, 0.35); tr.add(bowed(D - 5, L + 2, 600), 0, 0.16)
    tr.add(whisper(6.0), 3 * BAR, 0.5, pan=-0.6); tr.add(whisper(6.0), 11 * BAR, 0.5, pan=0.6)
    for bar in range(NB):
        t0 = bar * BAR
        pat = ost[bar % 4]
        for e, s in enumerate(pat):
            tr.add(ks(D + 12 + s, 1.2, 0.995, 0.6, seed=bar * 8 + e), t0 + e * B / 2 + (0.03 if e % 2 else 0), 0.17 if e % 2 == 0 else 0.11, pan=-0.25)
        if bar >= 2:  # 太鼓：ドゥム・・テッ テッ・ドゥム テッ
            tr.add(dum(), t0, 0.35); tr.add(tek(), t0 + 1.5 * B, 0.18); tr.add(tek(), t0 + 2 * B, 0.14)
            tr.add(dum(), t0 + 2.5 * B, 0.28); tr.add(tek(), t0 + 3 * B, 0.18)
        if bar % 4 == 0: tr.add(zil(96), t0, 0.25, pan=0.5)
        if bar % 4 == 2: tr.add(zil(98), t0 + 2 * B, 0.18, pan=-0.5)
        for (b, m, l, bend) in mel.get(bar, []):
            tr.add(clarinet(m, l * B, 0.007, 0.06, -bend), t0 + b * B, 0.26, 0.15)
        if bar >= 8:  # 後半は1オクターブ下でダルシマーが旋律をなぞる
            for (b, m, l, bend) in mel.get(bar, []):
                tr.add(ks(m, 1.4, 0.996, 0.8, seed=bar * 3 + int(b * 2)), t0 + b * B + 0.01, 0.10, -0.4)
    render('S_A_kuroi_tenmaku', tr, L, 0.3, 2.6, (B * 0.75, 0.25, 0.1))

# ---------------------------------------------------------------- B 骨董の囁き
def sketch_b():
    BPM = 64; B = 60 / BPM; BAR = 4 * B; NB = 16; L = NB * BAR
    tr = Track(L + 5)
    # 半音ずつ下がる低音（A → G# → G → F# → F → E）とそこに乗る和音
    bass = [45, 44, 43, 42, 41, 40, 41, 40, 45, 44, 43, 42, 38, 41, 40, 40]
    chords = [[57, 60, 64], [56, 60, 64], [55, 60, 64], [54, 57, 60, 64], [53, 57, 60], [52, 56, 59, 62], [53, 57, 60], [52, 56, 59],
              [57, 60, 64], [56, 60, 64], [55, 60, 64], [54, 57, 60, 63], [50, 53, 57, 60], [53, 57, 59, 62], [52, 56, 59, 62], [52, 56, 59, 64]]
    mel = {2: [(0, 69, 1.5, 1), (1.5, 68, .5, 0), (2, 67, 1, 0), (3, 64, 1, 0)],
           3: [(0, 66, 3, 1), (3, 64, 1, 0)],
           4: [(0, 65, 1.5, 0), (1.5, 64, .5, 0), (2, 62, 1, 0), (3, 60, 1, 0)],
           5: [(0, 59, 3, 2), (3, 62, 1, 0)],
           6: [(0, 65, 1, 0), (1, 69, 1, 1), (2, 72, 1.5, 0), (3.5, 71, .5, 0)],
           7: [(0, 68, 4, 1)],
           10: [(0, 76, 1.5, 1), (1.5, 75, .5, 0), (2, 74, 1, 0), (3, 72, 1, 0)],
           11: [(0, 71, 2, 0), (2, 69, 1, 0), (3, 66, 1, 0)],
           12: [(0, 65, 1.5, 1), (1.5, 64, .5, 0), (2, 62, 1, 0), (3, 65, 1, 0)],
           13: [(0, 68, 2, 0), (2, 71, 2, 1)],
           14: [(0, 74, 1, 0), (1, 72, 1, 0), (2, 71, 1, 0), (3, 68, 1, 0)],
           15: [(0, 69, 2, 2), (2, 64, 2, 0)]}
    for bar in range(NB):
        t0 = bar * BAR
        # ハバネラ：付点8分＋16分＋8分＋8分（2拍ぶん）×2
        for half in range(2):
            th = t0 + half * 2 * B
            for (pos, g) in [(0, 0.34), (0.75, 0.2), (1.0, 0.26), (1.5, 0.22)]:
                m = bass[bar] if pos != 1.5 else bass[bar] + 7
                tr.add(pizz(m, 0.7), th + pos * B, g, -0.1)
        # 和音：弱く短い弦のピチカート（2・4拍目の裏）
        for q in (1.5, 3.5):
            for j, n in enumerate(chords[bar]):
                tr.add(pizz(n + 12, 0.5), t0 + q * B + j * 0.015, 0.06, 0.25)
        # 時計のような木の音（チッ・タッ）
        for q in range(4):
            tr.add(woodblock(1300 if q % 2 == 0 else 1000), t0 + q * B, 0.05, pan=0.55)
        for (b, m, l, bend) in mel.get(bar, []):
            tr.add(clarinet(m - 12 if bar < 8 else m - 12, l * B, 0.006, 0.07, -bend), t0 + b * B, 0.28, 0.1)
            if bar >= 8: tr.add(clarinet(m, l * B, 0.004, 0.03, -bend), t0 + b * B + 0.02, 0.09, -0.3)
        if bar in (1, 9): tr.add(coin(100), t0 + 3.5 * B, 0.5, pan=0.6)
        if bar in (5, 13): tr.add(coin(103), t0 + 1.25 * B, 0.4, pan=-0.6); tr.add(coin(98), t0 + 1.4 * B, 0.3, pan=-0.5)
        if bar in (3, 11): tr.add(whisper(5.0), t0, 0.55, pan=(-0.5 if bar == 3 else 0.5))
    tr.add(bowed(33, L + 2, 450), 0, 0.12)
    render('S_B_kottou_no_sasayaki', tr, L, 0.32, 2.8, (B * 0.5, 0.25, 0.1))

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
