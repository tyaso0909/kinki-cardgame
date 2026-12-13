# boss_collector_sketches.py — ボス「蒐集者」の戦闘曲のすり合わせ用スケッチ2案（優雅で不気味なワルツ。「展示が完成する」に向けてじわじわ盛り上がる）
#   A 標本室のワルツ（D マイナー、3/4・168 BPM。チェンバロのズン・チャッ・チャッ、パイプオルガンの旋律、半音で這う内声）
#   B 展示室の夜会（F# マイナー、3/4・150 BPM。弦の重いワルツ、少し狂ったオルガン、合唱の「アー」、最後に金管と鐘で「完成」）
import numpy as np, subprocess, sys
from synth import *
from shop_sketches import ks, pizz
from victory_sketches import brass, timpani, cymbal
from explore_sketches import glass

OUT = '/home/claude/work/bgm/'

def harpsichord(m, dur=1.0, seed=0):
    """チェンバロ：明るく弾いて、少しずらした2本の弦。"""
    a = ks(m, dur, 0.994, 0.95, seed=seed)
    b = ks(m, dur, 0.993, 0.95, seed=seed + 101)
    k = 2 ** (4 / 1200); idx = np.arange(0, len(b) - 1, k); b = np.interp(idx, np.arange(len(b)), b)
    n = min(len(a), len(b)); x = a[:n] + 0.7 * b[:n]
    return highpass(x, 180, 1) * 0.7

def organ(m, dur, stops=(1, 0.8, 0.5, 0.35, 0.2), detune=0.0, att=0.06):
    """パイプオルガン：倍音（8'・4'・2 2/3'・2'・1 3/5'）を足す。detune で少し狂わせる（セント）。"""
    n = int((dur + 0.3) * SR); t = np.arange(n) / SR; f = mtof(m) * 2 ** (detune / 1200)
    ratios = (1, 2, 3, 4, 5)
    x = sum(a * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6.28)) for a, r in zip(stops, ratios))
    x *= 1 + 0.03 * np.sin(2 * np.pi * 6.2 * t)                 # ゆらぎ（トレモロ）
    return x * env_adsr(n, att, 0.1, 0.95, 0.25, dur) * 0.16

def choir(ms, dur, vowel='a'):
    """合唱の「アー」：ノコギリ波を母音の帯域で絞る。"""
    n = int((dur + 1.0) * SR); t = np.arange(n) / SR
    x = np.zeros(n)
    for m in ms:
        for d in (-12, -4, 4, 12):
            f = mtof(m) * 2 ** (d / 1200) * (1 + 0.004 * np.sin(2 * np.pi * (4.5 + d * 0.05) * t))
            ph = 2 * np.pi * np.cumsum(f) / SR + rng.uniform(0, 6.28)
            x += sum(np.sin(k * ph) / k for k in range(1, 18))
    form = {'a': [(700, 1100, 1.0), (1100, 1400, 0.6), (2400, 2800, 0.25)], 'o': [(400, 650, 1.0), (750, 950, 0.5), (2300, 2600, 0.15)]}[vowel]
    y = sum(g * bandpass(x, lo, hi) for lo, hi, g in form)
    return y / (len(ms) * 4) * env_adsr(n, 0.8, 0.3, 0.9, 1.0, dur) * 0.9

def strings_chord(ms, dur, cutoff=2400):
    return pad(ms, dur, cutoff=cutoff, a=0.03, r=0.25, voices=3, spread=10)

def tick(f=1500, g=1.0):
    n = int(0.06 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) * np.exp(-t / 0.01) + highpass(rng.standard_normal(n), 4000, 2) * np.exp(-t / 0.003) * 0.5) * g * 0.3

def render(name, tr, length, reverb=0.35, rev_s=3.0, tail=3.5):
    st = apply_reverb(tr.stereo(), reverb, rev_s, 4200)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -17)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name, round(n / SR, 1), 's')

# ---------------------------------------------------------------- A 標本室のワルツ
def sketch_a():
    BPM = 168; B = 60 / BPM; BAR = 3 * B; NB = 32; L = NB * BAR
    tr = Track(L + 5)
    # Dm → Gm/D → A7/C# → Dm → B♭ → Gm → E♭(ナポリ風の影) → A7 を4回
    prog = [(38, [62, 65, 69]), (38, [62, 67, 70]), (37, [61, 64, 67]), (38, [62, 65, 69]),
            (34, [62, 65, 70]), (31, [62, 67, 70]), (39, [63, 67, 70]), (33, [61, 64, 67])]
    # 半音で這う内声（2小節ごと）
    creep = [69, 68, 67, 66, 65, 64, 63, 64]
    # オルガンの旋律（2小節で1つのまとまり）
    mel = [[(0, 74, 2), (2, 73, 1)], [(0, 74, 1), (1, 77, 1), (2, 76, 1)], [(0, 73, 2), (2, 70, 1)], [(0, 69, 3)],
           [(0, 70, 2), (2, 69, 1)], [(0, 67, 1), (1, 70, 1), (2, 74, 1)], [(0, 75, 2), (2, 74, 1)], [(0, 73, 3)]]
    for bar in range(NB):
        t0 = bar * BAR
        root, ch = prog[bar % 8]
        sec = bar // 8
        # ズン・チャッ・チャッ（チェンバロ）
        tr.add(harpsichord(root, 1.0, seed=bar), t0, 0.28, -0.1)
        for q in (1, 2):
            for j, n_ in enumerate(ch): tr.add(harpsichord(n_, 0.6, seed=bar * 7 + q * 3 + j), t0 + q * B + j * 0.006, 0.09, 0.2)
        tr.add(pizz(root - 12, 0.8), t0, 0.22)
        if sec >= 1:
            tr.add(organ(creep[bar % 8] - 12, BAR * 0.98, (0.6, 0.6, 0.3, 0.2, 0.1)), t0, 0.5, 0.25)
        if sec >= 1:
            for (b, m, l) in mel[bar % 8]:
                tr.add(organ(m, l * B * 0.98), t0 + b * B, 0.85 if sec < 3 else 1.0, -0.15)
                if sec >= 2: tr.add(organ(m - 12, l * B * 0.98, (1, 0.5, 0.3, 0.2, 0.1)), t0 + b * B, 0.5, 0.15)
        if sec >= 2:
            tr.add(timpani(root + 12, 0.8), t0, 0.28)
            tr.add(tick(1700), t0 + B, 0.12, pan=0.5); tr.add(tick(1400), t0 + 2 * B, 0.10, pan=0.5)
        if sec == 3:
            for (b, m, l) in mel[bar % 8]: tr.add(glass(m + 12, 2.0, 0.6), t0 + b * B, 0.08, 0.35)
            if bar % 4 == 0: tr.add(cymbal(2.0), t0, 0.10)
    render('BC_A_hyouhonshitsu', tr, L, 0.38, 3.2)

# ---------------------------------------------------------------- B 展示室の夜会
def sketch_b():
    BPM = 150; B = 60 / BPM; BAR = 3 * B; NB = 32; L = NB * BAR
    tr = Track(L + 6)
    # F#m → D/F# → C#7/E# → F#m → Bm → G → C#7 → C#7
    prog = [(42, [61, 66, 69]), (42, [62, 66, 69]), (41, [61, 65, 68, 71]), (42, [61, 66, 69]),
            (47, [62, 66, 71]), (43, [62, 67, 71]), (37, [61, 65, 68, 71]), (37, [61, 65, 68, 71])]
    mel = [[(0, 73, 2), (2, 74, 1)], [(0, 73, 1), (1, 69, 1), (2, 66, 1)], [(0, 65, 2), (2, 68, 1)], [(0, 66, 3)],
           [(0, 71, 2), (2, 74, 1)], [(0, 78, 2), (2, 76, 1)], [(0, 74, 1), (1, 73, 1), (2, 71, 1)], [(0, 73, 3)]]
    for bar in range(NB):
        t0 = bar * BAR
        root, ch = prog[bar % 8]
        sec = bar // 8
        tr.add(pizz(root - 12, 0.9), t0, 0.30); tr.add(pizz(root, 0.6), t0, 0.12)
        for q in (1, 2):
            tr.add(strings_chord(ch, B * 0.45, 2200 + 300 * sec), t0 + q * B, 0.10 + 0.02 * sec, 0.15)
        for (b, m, l) in mel[bar % 8]:
            det = 14 * np.sin(bar * 0.9)                                     # 少し狂ったオルガン
            tr.add(organ(m, l * B * 0.98, (1, 0.7, 0.4, 0.3, 0.15), det), t0 + b * B, 0.75 if sec else 0.55, -0.1)
            if sec >= 2: tr.add(organ(m + 12, l * B * 0.98, (0.7, 0.4, 0.2, 0, 0), -det), t0 + b * B, 0.4, 0.2)
        if bar % 4 == 0 and sec >= 1:
            tr.add(choir([ch[0] + 12, ch[1] + 12, ch[2] + 12] if sec >= 2 else [ch[0], ch[2]], BAR * 3.9, 'a' if sec < 3 else 'o'), t0, 0.22 + 0.05 * sec, 0.0)
        tr.add(tick(1600), t0, 0.08, pan=-0.5); tr.add(tick(1300), t0 + B, 0.05, pan=-0.5); tr.add(tick(1300), t0 + 2 * B, 0.05, pan=-0.5)
        if sec >= 2: tr.add(timpani(root, 0.9), t0, 0.30)
        if sec == 3 and bar % 8 >= 6:                                       # 展示が完成する：金管と鐘
            for n_ in ch: tr.add(brass(n_, BAR * 0.95, 1.0), t0, 0.08)
            tr.add(glass(ch[-1] + 24, 3.0, 0.9), t0, 0.15, 0.3)
            if bar % 8 == 6: tr.add(cymbal(3.0, BAR * 0.5), t0 - BAR * 0.5, 0.2)
    render('BC_B_tenjishitsu', tr, L, 0.4, 3.4)

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
