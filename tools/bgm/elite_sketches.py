# elite_sketches.py — エリート戦 BGM のすり合わせ用スケッチ2案（緊張感・強敵の圧、速め、オーケストラ風、ほかの曲とは別の曲）
#   A 重圧（D マイナー、132 BPM、4/4。低弦の刻み、ティンパニ、低い金管の不協和な一撃、高弦のトレモロ）
#   B 迫る影（C マイナー、140 BPM、7/8＝2+2+3。変拍子の弦の刻み、大太鼓、金管の駆け上がり、高弦のオクターブの旋律）
import numpy as np, subprocess, sys
from synth import *
from victory_sketches import brass, timpani, cymbal, snare

OUT = '/home/claude/work/bgm/'

def spicc(m, dur=0.16, bright=1.0):
    """弦の短い刻み（スピッカート）。"""
    n = int((dur + 0.12) * SR); t = np.arange(n) / SR
    x = osc(mtof(m), n, 'saw', -6) + osc(mtof(m), n, 'saw', 6) + 0.5 * osc(mtof(m) * 0.5, n, 'saw', 0)
    x = lowpass(x, 2400 * bright, 2) + bandpass(rng.standard_normal(n), 2000, 5000) * np.exp(-t / 0.01) * 0.3
    return x * env_adsr(n, 0.004, 0.06, 0.45, 0.08, dur) * 0.25

def tremolo(ms, dur, cutoff=3800, rate=13.0):
    """高弦のトレモロ（細かく揺れる持続音）。"""
    n = int((dur + 0.6) * SR); t = np.arange(n) / SR
    x = np.zeros(n)
    for m in ms:
        for d in (-8, 0, 8): x += osc(mtof(m), n, 'saw', d)
    x = lowpass(x / (3 * len(ms)), cutoff, 2)
    am = 0.6 + 0.4 * np.abs(np.sin(np.pi * rate * t + rng.uniform(0, 3)))
    return x * am * env_adsr(n, 0.25, 0.3, 0.9, 0.5, dur) * 0.3

def legato(m, dur, cutoff=3200):
    """高弦の旋律（なめらかに弓で弾く）。"""
    n = int((dur + 0.4) * SR); t = np.arange(n) / SR
    f = mtof(m) * (1 + 0.005 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.15) / 0.3, 0, 1))
    x = np.zeros(n)
    for d in (-7, 0, 7):
        ph = 2 * np.pi * np.cumsum(f * 2 ** (d / 1200)) / SR
        x += sum(np.sin(k * ph) / k for k in range(1, 16))
    x = lowpass(x / 3, cutoff, 2)
    return x * env_adsr(n, 0.07, 0.2, 0.85, 0.3, dur) * 0.3

def taiko(g=1.0):
    n = int(1.2 * SR); t = np.arange(n) / SR
    f = 58 + 50 * np.exp(-t / 0.04)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(ph) + 0.5 * np.sin(2.3 * ph)) * np.exp(-t / 0.35)
    x += bandpass(rng.standard_normal(n), 120, 900) * np.exp(-t / 0.05) * 0.8
    return x * g * 0.7

def snare_roll(dur, g0=0.1, g1=1.0):
    n = int((dur + 0.3) * SR); out = np.zeros(n); step = 0.045; k = 0
    while k * step < dur:
        g = g0 + (g1 - g0) * (k * step / dur); i = int(k * step * SR)
        s = snare(0.5 * g)[: n - i]; out[i:i + len(s)] += s; k += 1
    return out

def brass_rip(m0, m1, dur=0.4):
    """金管の駆け上がり（下から一気にしゃくり上げる）。"""
    n = int((dur + 0.5) * SR); t = np.arange(n) / SR
    k = np.clip(t / dur, 0, 1) ** 2
    f = mtof(m0) * (mtof(m1) / mtof(m0)) ** k
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(h * ph) / h for h in range(1, 20))
    x = lowpass(x, 3500, 2)
    e = np.minimum(1, t / dur) * np.exp(-np.clip(t - dur, 0, None) / 0.18)
    return x * e * 0.25

def render(name, tr, length, reverb=0.28, rev_s=2.4, tail=3.0):
    st = tr.stereo()
    st = apply_reverb(st, reverb, rev_s, 4500)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -17)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name, round(n / SR, 1), 's')

# ---------------------------------------------------------------- A 重圧
def sketch_a():
    BPM = 132; B = 60 / BPM; E = B / 2; BAR = 4 * B; NB = 20; L = NB * BAR
    tr = Track(L + 5)
    # 低弦の刻み：D を軸に半音上の E♭ と全音下の C を混ぜる（4小節ごとに根音が D→B♭→G→A と動く）
    roots = [38, 38, 38, 38, 34, 34, 36, 37, 38, 38, 38, 38, 34, 34, 31, 33, 38, 38, 33, 33]
    cell = [0, 0, 1, 0, 0, -2, 0, 1]
    # 低い金管の動機（重く、ゆっくり）：D – F – E♭ – D ／ A – B♭ – C# – D
    horn = {4: [(0, 50, 2), (2, 53, 2)], 5: [(0, 51, 3), (3, 50, 1)], 6: [(0, 45, 2), (2, 46, 2)], 7: [(0, 49, 4)],
            12: [(0, 50, 2), (2, 53, 2)], 13: [(0, 56, 3), (3, 55, 1)], 14: [(0, 53, 2), (2, 51, 2)], 15: [(0, 49, 4)]}
    # 高弦の旋律（後半）
    vln = {8: [(0, 74, 3), (3, 75, 1)], 9: [(0, 74, 2), (2, 72, 1), (3, 70, 1)], 10: [(0, 69, 3), (3, 70, 1)], 11: [(0, 73, 4)],
           16: [(0, 74, 1), (1, 77, 1), (2, 75, 1), (3, 74, 1)], 17: [(0, 82, 3), (3, 81, 1)], 18: [(0, 77, 2), (2, 76, 2)], 19: [(0, 73, 4)]}
    for bar in range(NB):
        t0 = bar * BAR; r = roots[bar]
        for e, s in enumerate(cell):
            g = 0.30 if e in (0, 4) else 0.20
            tr.add(spicc(r + 12 + s, 0.14), t0 + e * E, g, -0.2)
            tr.add(spicc(r + 24 + s, 0.12, 1.2), t0 + e * E + 0.005, g * 0.5, 0.2)
        tr.add(timpani(r, 1.0), t0, 0.45)
        if bar % 2 == 1: tr.add(timpani(r, 0.7), t0 + 2.5 * B, 0.3)
        if bar >= 2:
            tr.add(snare(0.6), t0 + B, 0.07); tr.add(snare(0.6), t0 + 3 * B, 0.09)
        # 不協和な一撃（4小節に1回、強拍で金管がぶつかる）
        if bar % 4 == 0 and bar >= 4:
            for n_ in [r + 12, r + 13, r + 18, r + 24]: tr.add(brass(n_, B * 0.6, 1.1), t0, 0.09)
            tr.add(cymbal(2.0), t0, 0.18)
        if bar % 4 == 3: tr.add(snare_roll(BAR * 0.5, 0.05, 0.8), t0 + 2 * B, 0.18)
        for (b, m, l) in horn.get(bar, []): tr.add(brass(m, l * B, 0.75), t0 + b * B, 0.22, 0.0)
        for (b, m, l) in vln.get(bar, []):
            tr.add(legato(m, l * B), t0 + b * B, 0.20, 0.25); tr.add(legato(m - 12, l * B), t0 + b * B, 0.12, -0.25)
        if bar >= 8 and bar % 2 == 0:
            tr.add(tremolo([r + 36, r + 37 + (1 if bar % 4 else 0)], BAR * 2, 4200), t0, 0.07, 0.3)
    render('L_A_juuatsu', tr, L, 0.26, 2.2)

# ---------------------------------------------------------------- B 迫る影
def sketch_b():
    BPM = 140; E = 60 / BPM / 2; BAR = 7 * E; NB = 24; L = NB * BAR
    tr = Track(L + 5)
    # 7/8（2+2+3）。根音: C C A♭ A♭ F F G G を3回
    roots = ([36, 36, 32, 32, 29, 29, 31, 31] * 3)
    accents = [0, 2, 4]
    cell = [0, 7, 0, 8, 0, 7, 3]          # 刻みの形（根音からの半音数）
    mel = {8: [(0, 72, 4), (4, 74, 3)], 9: [(0, 75, 4), (4, 74, 2), (6, 72, 1)], 10: [(0, 68, 7)], 11: [(0, 67, 4), (4, 68, 3)],
           12: [(0, 72, 4), (4, 74, 3)], 13: [(0, 75, 2), (2, 77, 2), (4, 79, 3)], 14: [(0, 80, 7)], 15: [(0, 79, 7)],
           16: [(0, 84, 4), (4, 83, 3)], 17: [(0, 80, 4), (4, 79, 3)], 18: [(0, 77, 4), (4, 75, 3)], 19: [(0, 74, 7)],
           20: [(0, 72, 2), (2, 75, 2), (4, 79, 3)], 21: [(0, 84, 4), (4, 86, 3)], 22: [(0, 87, 7)], 23: [(0, 86, 4), (4, 83, 3)]}
    for bar in range(NB):
        t0 = bar * BAR; r = roots[bar]
        for e in range(7):
            g = 0.30 if e in accents else 0.18
            tr.add(spicc(r + 12 + cell[e], 0.13), t0 + e * E, g, -0.25)
            tr.add(spicc(r + 24 + cell[e], 0.11, 1.2), t0 + e * E + 0.004, g * 0.45, 0.25)
        # 大太鼓は 2+2+3 の頭に
        tr.add(taiko(1.0), t0, 0.40); tr.add(taiko(0.6), t0 + 2 * E, 0.25); tr.add(taiko(0.8), t0 + 4 * E, 0.32)
        if bar >= 4:
            tr.add(snare(0.5), t0 + 3 * E, 0.06); tr.add(snare(0.5), t0 + 6 * E, 0.08)
        if bar % 8 == 7: tr.add(brass_rip(r + 12, r + 24, 0.35), t0 + 4.5 * E, 0.35, 0.1); tr.add(cymbal(2.2, 0.4), t0 + 4 * E, 0.2)
        if bar % 8 == 0 and bar >= 8:
            for n_ in [r + 12, r + 19, r + 24, r + 27]: tr.add(brass(n_, E * 3, 1.1), t0, 0.08)
        if bar % 2 == 0 and bar >= 4:
            for n_ in [r + 12, r + 15, r + 19]: tr.add(brass(n_, E * 1.2, 0.8), t0 + 4 * E, 0.05)
        for (b, m, l) in mel.get(bar, []):
            tr.add(legato(m, l * E), t0 + b * E, 0.17, 0.2); tr.add(legato(m - 12, l * E), t0 + b * E, 0.13, -0.2)
        if 4 <= bar < 8:
            tr.add(tremolo([r + 36, r + 43], BAR, 4000), t0, 0.06, 0.3)
    render('L_B_semaru_kage', tr, L, 0.26, 2.2)

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
