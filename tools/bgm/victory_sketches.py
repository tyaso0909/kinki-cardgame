# victory_sketches.py — 勝利〜報酬画面の BGM のすり合わせ用スケッチ2案（中くらいのテンポ、誇らしさ＋宝を手にする高揚、ほかの曲とは別の曲）
#   1曲で通す：勝利の瞬間に短いファンファーレ（前奏）→ そのまま報酬画面でループする本体へ。
#   前奏の最後の2小節は、本体の最後の2小節と同じ（ループの頭に入るときの響きをそろえるため）。
#   A 凱歌（D、100 BPM。金管風のファンファーレ、ティンパニ、弦）
#   B 宝物庫の灯（E、104 BPM。鐘とハープのきらめく分散和音、軽い打楽器）
import numpy as np, subprocess, sys
from synth import *
from explore_sketches import glass, kalimba, flute, soft_pad

OUT = '/home/claude/work/bgm/'

# ---------------------------------------------------------------- 楽器
def brass(m, dur, bright=1.0, vib=0.004):
    """金管風：ノコギリ波の束。吹き始めにフィルタが開き、少し遅れてビブラート。"""
    n = int((dur + 0.35) * SR); t = np.arange(n) / SR
    f = mtof(m) * (1 + vib * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.25) / 0.4, 0, 1))
    x = np.zeros(n)
    for d in (-6, 0, 6):
        ph = 2 * np.pi * np.cumsum(f * 2 ** (d / 1200)) / SR
        k = np.arange(1, 24)[:, None]
        x += (np.sin(k * ph[None, :]) / k).sum(0)
    x /= 3
    env = env_adsr(n, 0.04, 0.25, 0.75, 0.3, dur)
    # フィルタの開き：吹き始め明るく、伸ばすと少し落ち着く（区間ごとに切り替える簡易版）
    lo = lowpass(x, 900 * bright, 2); hi = lowpass(x, 3200 * bright, 2)
    mix = np.clip(1 - t / 0.35, 0, 1) * 0.6 + 0.4
    y = hi * mix + lo * (1 - mix)
    return y * env * 0.35

def timpani(m, soft=1.0):
    n = int(1.8 * SR); t = np.arange(n) / SR
    f = mtof(m) * (1 + 0.04 * np.exp(-t / 0.05))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.7) + 0.4 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR) * np.exp(-t / 0.3)
    x += lowpass(rng.standard_normal(n), 1200, 2) * np.exp(-t / 0.02) * 0.4
    return x * soft * 0.6

def timp_roll(m, dur, peak=1.0):
    n = int((dur + 1.5) * SR); out = np.zeros(n); step = 0.055; k = 0
    while k * step < dur:
        g = peak * (0.25 + 0.75 * (k * step / dur)); i = int(k * step * SR)
        s = timpani(m, g * 0.45)[: n - i]; out[i:i + len(s)] += s; k += 1
    return out

def cymbal(dur=2.5, swell=0.0):
    """シンバル：swell>0 なら前に盛り上がってから鳴る（そのぶん前から始める）。"""
    n = int((swell + dur) * SR); t = np.arange(n) / SR
    x = highpass(rng.standard_normal(n), 5000, 2) * 0.7 + bandpass(rng.standard_normal(n), 2500, 6000) * 0.4
    e = np.where(t < swell, (t / max(swell, 1e-3)) ** 2 * 0.6, np.exp(-(t - swell) / (dur / 3.5)))
    return x * e * 0.35

def snare(soft=1.0):
    n = int(0.3 * SR); t = np.arange(n) / SR
    x = bandpass(rng.standard_normal(n), 1500, 7000) * np.exp(-t / 0.07) + 0.5 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.05)
    return x * soft * 0.5

def strings(ms, dur, cutoff=2600, a=0.5, r=1.2):
    return pad(ms, dur, cutoff=cutoff, a=a, r=r, voices=3, spread=9)

def harp(m, dur=1.5):
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    x = osc(f, n, 'tri', 0) * np.exp(-t / 0.6) + 0.3 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / 0.25)
    x[:25] *= np.linspace(0, 1, 25)
    return x * 0.5

def render(name, tr, length, reverb=0.32, rev_s=2.8, delay=None, tail=4.0):
    st = tr.stereo()
    if delay: st = pingpong(st, *delay)
    st = apply_reverb(st, reverb, rev_s, 4200)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -17)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name)

def play_mel(tr, mel, t0, beat, inst, gain, pan=0.0, transpose=0):
    for (b, m, l) in mel:
        tr.add(inst(m + transpose, l * beat), t0 + b * beat, gain, pan)

# ---------------------------------------------------------------- A 凱歌
A_PROG = [([62, 66, 69], 50), ([59, 62, 66], 47), ([55, 59, 62], 43), ([57, 61, 64], 45),
          ([62, 66, 69], 50), ([54, 57, 61], 42), ([55, 59, 62], 43), ([57, 61, 64], 45),
          ([59, 62, 66], 47), ([55, 59, 62], 43), ([54, 57, 62], 42), ([52, 55, 59, 62], 40),
          ([55, 59, 62], 43), ([57, 61, 64, 67], 43), ([57, 62, 64, 67], 45), ([57, 61, 64, 67], 45)]
A_MEL = {0: [(0, 74, 1.5), (1.5, 76, .5), (2, 78, 1), (3, 81, 1)],
         1: [(0, 83, 2), (2, 81, 1), (3, 78, 1)],
         2: [(0, 79, 1.5), (1.5, 78, .5), (2, 76, 1), (3, 74, 1)],
         3: [(0, 76, 3), (3, 69, 1)],
         4: [(0, 74, 1.5), (1.5, 76, .5), (2, 78, 1), (3, 81, 1)],
         5: [(0, 85, 2), (2, 83, 1), (3, 81, 1)],
         6: [(0, 83, 1), (1, 81, 1), (2, 79, 1), (3, 78, 1)],
         7: [(0, 76, 4)],
         8: [(0, 78, 1.5), (1.5, 79, .5), (2, 81, 2)],
         9: [(0, 83, 1.5), (1.5, 81, .5), (2, 79, 2)],
         10: [(0, 78, 1), (1, 81, 1), (2, 86, 2)],
         11: [(0, 83, 3), (3, 79, 1)],
         12: [(0, 79, 1.5), (1.5, 81, .5), (2, 83, 2)],
         13: [(0, 85, 1.5), (1.5, 83, .5), (2, 81, 2)],
         14: [(0, 81, 2), (2, 79, 1), (3, 81, 1)],
         15: [(0, 85, 2), (2, 88, 2)]}

def a_bar(tr, bar, t0, B, BAR, strength=1.0):
    notes, root = A_PROG[bar]
    tr.add(strings(notes + [notes[0] + 12], BAR, 2400, 0.4, 1.0), t0, 0.10 * strength)
    for q in range(4):                                             # 低音：4分で刻む（3・4拍目は5度も）
        tr.add(sub(root - 12 + (7 if q == 3 else 0), B * 0.8, 0.01, 0.15), t0 + q * B, 0.11)
    # 和音の刻み（金管、2・4拍目の裏に短く）
    for q in (1.5, 3.5):
        for n in notes: tr.add(brass(n, B * 0.35, 0.8), t0 + q * B, 0.035)
    tr.add(kick(0.8), t0, 0.17); tr.add(kick(0.6), t0 + 2 * B, 0.13)
    tr.add(snare(0.7), t0 + B, 0.12); tr.add(snare(0.7), t0 + 3 * B, 0.12)
    for e in range(8): tr.add(hat(0.03), t0 + e * B / 2, 0.035 if e % 2 else 0.05, pan=0.3)
    if bar in (0, 8): tr.add(cymbal(2.4), t0, 0.22)
    play_mel(tr, A_MEL[bar], t0, B, lambda m, d: brass(m, d, 1.0), 0.22 if bar < 8 else 0.16, 0.05)
    if bar >= 8:                                                   # 後半は鐘とフルートが旋律に寄り添う
        play_mel(tr, A_MEL[bar], t0, B, lambda m, d: glass(m + 12, 2.0, 0.6), 0.10, 0.3)
        play_mel(tr, A_MEL[bar], t0, B, lambda m, d: flute(m, d, 0.005, 0.06), 0.10, -0.3)

def sketch_a():
    BPM = 100; B = 60 / BPM; BAR = 4 * B
    INTRO = 4; NB = 16; L = (INTRO + NB) * BAR
    tr = Track(L + 6)
    # 前奏：ティンパニのロール → 金管の三連のファンファーレ → D、G/D の和音 → 本体の最後の2小節（A sus4 → A7）
    tr.add(timp_roll(38, B * 1.0, 1.0), 0, 0.5); tr.add(cymbal(2.6, B * 1.0), 0, 0.3)
    t1 = B * 1.0
    for i, m in enumerate([62, 62, 62]): tr.add(brass(m, B / 3 * 0.8, 1.2), t1 + i * B / 3, 0.25)
    for n in [62, 66, 69, 74]: tr.add(brass(n, B * 2.6, 1.2), t1 + B, 0.13)
    tr.add(timpani(38, 1.0), t1 + B, 0.6); tr.add(cymbal(3.0), t1 + B, 0.3)
    tr.add(strings([62, 66, 69, 74], B * 2.8, 2800, 0.15, 1.2), t1 + B, 0.12)
    t2 = BAR
    for n in [62, 67, 71, 74]: tr.add(brass(n, B * 1.6, 1.1), t2 + B, 0.12)
    for n in [69, 74, 78]: tr.add(glass(n + 12, 2.5), t2 + B + 0.03 * (n % 3), 0.12)
    tr.add(timpani(43, 0.9), t2 + B, 0.5)
    for i, m in enumerate([74, 76, 78]): tr.add(brass(m, B / 3 * 0.8, 1.2), t2 + 3 * B + i * B / 3 - B / 3 * 0 , 0.18)
    for k in range(2):
        a_bar(tr, 14 + k, (2 + k) * BAR, B, BAR)
    for bar in range(NB):
        a_bar(tr, bar, (INTRO + bar) * BAR, B, BAR)
    render('V_A_gaika', tr, L, 0.3, 2.6, (B * 0.75, 0.25, 0.1))

# ---------------------------------------------------------------- B 宝物庫の灯
B_PROG = [([64, 68, 71], 52), ([61, 64, 68], 49), ([57, 61, 64], 45), ([59, 63, 66], 47),
          ([64, 68, 71], 52), ([56, 59, 63], 44), ([57, 61, 64], 45), ([59, 63, 66], 47),
          ([61, 64, 68], 49), ([57, 61, 64], 45), ([56, 59, 64], 44), ([54, 57, 61, 64], 42),
          ([57, 61, 64], 45), ([59, 63, 66, 69], 45), ([59, 64, 66, 69], 47), ([59, 63, 66, 69], 47)]
B_MEL = {0: [(0, 76, 1), (1, 80, 1), (2, 83, 2)],
         1: [(0, 85, 1.5), (1.5, 83, .5), (2, 80, 2)],
         2: [(0, 81, 1), (1, 80, 1), (2, 78, 1), (3, 76, 1)],
         3: [(0, 78, 4)],
         4: [(0, 76, 1), (1, 80, 1), (2, 83, 2)],
         5: [(0, 87, 1.5), (1.5, 85, .5), (2, 83, 2)],
         6: [(0, 85, 1), (1, 83, 1), (2, 81, 1), (3, 80, 1)],
         7: [(0, 78, 3), (3, 83, 1)],
         8: [(0, 85, 1.5), (1.5, 83, .5), (2, 80, 2)],
         9: [(0, 81, 1.5), (1.5, 80, .5), (2, 76, 2)],
         10: [(0, 80, 1), (1, 83, 1), (2, 88, 2)],
         11: [(0, 85, 4)],
         12: [(0, 81, 1), (1, 83, 1), (2, 85, 2)],
         13: [(0, 87, 1.5), (1.5, 85, .5), (2, 83, 2)],
         14: [(0, 83, 2), (2, 81, 1), (3, 83, 1)],
         15: [(0, 87, 2), (2, 90, 2)]}

def b_bar(tr, bar, t0, B, BAR):
    notes, root = B_PROG[bar]
    tr.add(soft_pad(notes, BAR, 1800, 0.6, 1.4, 0.2), t0, 0.12)
    tr.add(sub(root - 12, B * 1.8, 0.01, 0.2), t0, 0.16); tr.add(sub(root - 12, B * 0.8, 0.01, 0.2), t0 + 2.5 * B, 0.12)
    # 16分のハープの分散和音（上がって下りる）
    up = [notes[0] + 12, notes[1] + 12, notes[2] + 12, notes[0] + 24]
    seq = up + up[::-1][1:] + [notes[1] + 12]
    seq = seq * 2
    for e in range(16):
        tr.add(harp(seq[e], 1.0), t0 + e * B / 4, 0.09 if e % 4 == 0 else 0.06, pan=-0.3 + 0.6 * (e % 4) / 3)
    tr.add(kick(0.7), t0, 0.15); tr.add(kick(0.5), t0 + 2.5 * B, 0.11)
    tr.add(snare(0.5), t0 + B, 0.08); tr.add(snare(0.5), t0 + 3 * B, 0.08)
    for e in range(8): tr.add(shaker(0.05), t0 + e * B / 2, 0.05 if e % 2 else 0.03, pan=0.4)
    if bar in (0, 8): tr.add(cymbal(2.2), t0, 0.16)
    play_mel(tr, B_MEL[bar], t0, B, lambda m, d: glass(m, 2.2 + d * 0.3, 0.8), 0.24, 0.1)
    play_mel(tr, B_MEL[bar], t0 + 0.01, B, lambda m, d: flute(m - 12, d, 0.005, 0.05), 0.12 if bar >= 8 else 0.07, -0.2)
    if bar >= 8:
        play_mel(tr, B_MEL[bar], t0, B, lambda m, d: brass(m - 12, d, 0.8), 0.08, 0.0)

def sketch_b():
    BPM = 104; B = 60 / BPM; BAR = 4 * B
    INTRO = 4; NB = 16; L = (INTRO + NB) * BAR
    tr = Track(L + 6)
    # 前奏：鐘が駆け上がるきらめき → E の和音が開く → 本体の最後の2小節（B sus4 → B7）
    run = [64, 68, 71, 76, 80, 83, 88, 92]
    for i, m in enumerate(run): tr.add(glass(m, 2.4, 0.9), i * B / 4, 0.16, pan=-0.5 + i / 7)
    tr.add(cymbal(3.0, 2 * B), 0, 0.25)
    t1 = 2 * B
    tr.add(soft_pad([64, 68, 71, 76], BAR * 1.4, 2400, 0.05, 2.0, 0.2), t1, 0.18)
    for n in [64, 68, 71, 76]: tr.add(brass(n, B * 2.0, 1.0), t1, 0.10)
    tr.add(timpani(40, 1.0), t1, 0.5); tr.add(cymbal(3.0), t1, 0.25)
    for i, m in enumerate([83, 88, 92, 95]): tr.add(glass(m, 2.6, 0.7), t1 + B + i * B / 2, 0.13, pan=0.4 - i * 0.25)
    for i, m in enumerate([76, 80, 83, 88, 92, 88, 83, 80]): tr.add(harp(m, 1.2), BAR + 2 * B + i * B / 4, 0.08)
    for k in range(2):
        b_bar(tr, 14 + k, (2 + k) * BAR, B, BAR)
    for bar in range(NB):
        b_bar(tr, bar, (INTRO + bar) * BAR, B, BAR)
    render('V_B_houmotsuko_no_akari', tr, L, 0.34, 3.0, (B * 0.75, 0.3, 0.12))

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
