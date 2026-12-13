# explore_sketches.py — パック開封・ルート選択（マップ）BGMのすり合わせ用スケッチ2案（ゆったり、ほかの2曲とは別の曲）
#   A 静かで神秘的   B 探索・旅立ち
import numpy as np, subprocess, sys
from synth import *
from title_sketches import drone

OUT = '/home/claude/work/bgm/'

# ---------------------------------------------------------------- 楽器
def glass(m, dur=3.0, bright=1.0):
    """ガラスのような澄んだ鐘（FM）。ゆっくり消える。"""
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    idx = 1.2 * bright * np.exp(-t / 0.6)
    x = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * 3.5 * t))
    x += 0.18 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t / 0.8)
    amp = np.exp(-t / (dur / 3.2)) * np.minimum(1, t / 0.006)
    return x * amp * 0.45

def kalimba(m, dur=1.6):
    """カリンバ風：短い打鍵と少しの金属的な倍音。"""
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    x = (np.sin(2 * np.pi * f * t) * np.exp(-t / 0.55)
         + 0.3 * np.sin(2 * np.pi * f * 5.95 * t) * np.exp(-t / 0.05)
         + 0.1 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t / 0.3))
    x[:30] *= np.linspace(0, 1, 30)
    return x * 0.5

def flute(m, dur, vib=0.006, breath=0.10):
    """息の混じった笛。立ち上がりがやわらかく、少し遅れてビブラート。"""
    n = int((dur + 0.6) * SR); t = np.arange(n) / SR
    f = mtof(m) * (1 + vib * np.sin(2 * np.pi * 4.6 * t) * np.clip((t - 0.35) / 0.6, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.12 * np.sin(2 * ph) + 0.04 * np.sin(3 * ph)
    nz = bandpass(rng.standard_normal(n), mtof(m) * 0.9, mtof(m) * 2.6) * breath * 3
    x = x + nz
    return x * env_adsr(n, 0.12, 0.3, 0.8, 0.5, dur) * 0.5

def soft_pad(ms, dur, cutoff=900, a=2.5, r=3.0, move=0.4):
    """ゆっくり明るさが揺れる柔らかいパッド（三角波＋サイン）。"""
    n = int((dur + r) * SR); t = np.arange(n) / SR
    out = np.zeros(n)
    for m in ms:
        for d in (-7, 0, 7):
            out += osc(mtof(m), n, 'tri', d) * 0.7 + osc(mtof(m), n, 'sine', -d) * 0.3
    out /= (len(ms) * 3) ** 0.5
    out = sweep_lowpass(out, cutoff * (1 - move), cutoff * (1 + move), 24)
    return out * env_adsr(n, a, 1.0, 0.85, r, dur)

def low_tom(soft=1.0):
    n = int(0.9 * SR); t = np.arange(n) / SR
    f = 70 + 40 * np.exp(-t / 0.05)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.35)
    x += lowpass(rng.standard_normal(n), 900, 2) * np.exp(-t / 0.03) * 0.3
    return x * soft

def air(dur, lo=2500, hi=7000):
    """遠くの空気のような、ごく薄い高い息の音。"""
    n = int(dur * SR); t = np.arange(n) / SR
    x = bandpass(rng.standard_normal(n), lo, hi)
    x *= 0.6 + 0.4 * np.sin(2 * np.pi * 0.05 * t) ** 2
    fade = np.minimum(1, np.minimum(t / 3.0, (dur - t) / 3.0).clip(0))
    return x * fade * 0.12

def render(name, tr, length, reverb=0.4, rev_s=3.8, delay=None, tail=4.5):
    st = tr.stereo()
    if delay: st = pingpong(st, *delay)
    st = apply_reverb(st, reverb, rev_s, 3600)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -19)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name)

def play_mel(tr, mel, t0, beat, inst, gain, pan=0.0, transpose=0):
    for (b, m, l) in mel:
        tr.add(inst(m + transpose, l * beat), t0 + b * beat, gain, pan)

# ---------------------------------------------------------------- A 禁域の星図（F リディア、58 BPM。ガラスの鐘の短い動機、ゆっくり揺れるパッド）
def sketch_a():
    BPM = 58; B = 60 / BPM; BAR = 4 * B; NB = 16; L = NB * BAR
    tr = Track(L + 6)
    # Fmaj7(#11) → G/F → Em7 → Am(add9) を2回、後半は Dm9 → G/F → Fmaj7 → E(sus4)
    prog = [([53, 57, 60, 64, 71], 41), ([55, 59, 62, 67], 41), ([52, 55, 59, 62], 40), ([57, 60, 64, 71], 45),
            ([53, 57, 60, 64, 71], 41), ([55, 59, 62, 67], 41), ([52, 55, 59, 62], 40), ([57, 60, 64, 71], 45),
            ([50, 53, 57, 60, 64], 38), ([55, 59, 62, 67], 41), ([53, 57, 60, 64], 41), ([52, 57, 59, 64], 40),
            ([50, 53, 57, 60, 64], 38), ([55, 59, 62, 67], 41), ([52, 55, 59, 62], 40), ([53, 57, 60, 64, 71], 41)]
    # ガラスの鐘の動機（#11 の B が神秘的な響き）。小節の中で間を多く取る
    motif = {0: [(0, 84, 2), (1, 83, 1), (2.5, 79, 2)],
             1: [(0.5, 81, 2), (2, 79, 1.5)],
             2: [(0, 83, 2), (1.5, 79, 1), (2.5, 76, 2)],
             3: [(1, 76, 2), (2, 72, 3)],
             4: [(0, 84, 2), (1, 83, 1), (2.5, 88, 2)],
             5: [(0.5, 86, 2), (2, 83, 2)],
             6: [(0, 83, 1), (1, 81, 1), (2, 79, 2)],
             7: [(0, 76, 4)],
             8: [(0, 77, 2), (1.5, 76, 1), (2.5, 72, 2)],
             9: [(0, 74, 2), (2, 79, 2)],
             10: [(0, 81, 1.5), (1.5, 83, 1), (2.5, 84, 2)],
             11: [(0, 83, 3)],
             12: [(0, 88, 2), (1.5, 86, 1), (2.5, 84, 2)],
             13: [(0, 83, 2), (2, 79, 2)],
             14: [(0, 81, 1), (1, 79, 1), (2, 76, 2)],
             15: [(0, 77, 2), (2, 83, 3)]}
    tr.add(drone(29, L + 3, 200), 0, 0.32)                 # F の持続低音
    tr.add(air(L + 3), 0, 0.3, pan=0.0)
    for bar in range(NB):
        t0 = bar * BAR
        notes, root = prog[bar]
        if bar % 2 == 0:                                     # 2小節ごとに和音を重ねる（長く伸ばして溶け合わせる）
            nxt = prog[bar + 1][0] if bar + 1 < NB else notes
            tr.add(soft_pad(notes, BAR * 1.05, 950, 2.6, 3.4, 0.35), t0, 0.16, -0.15)
            tr.add(soft_pad(nxt, BAR * 1.05, 950, 2.6, 3.4, 0.35), t0 + BAR, 0.16, 0.15)
        tr.add(sub(root - 12, BAR * 0.9, 1.2, 1.5), t0, 0.16)
        play_mel(tr, motif[bar], t0, B, lambda m, d: glass(m, 3.5 + d * 0.3), 0.30, 0.2 if bar % 2 else -0.2)
        # 遠くで鳴る小さなカリンバの粒（上の和音音を、ゆっくり不規則に）
        r = np.random.default_rng(bar + 11)
        for k in range(3 if bar >= 8 else 2):
            tb = t0 + r.choice([0.5, 1.5, 2.25, 3.0, 3.5]) * B
            tr.add(kalimba(int(r.choice(notes)) + 12, 1.4), tb, 0.10, pan=float(r.uniform(-0.7, 0.7)))
        if bar >= 8:                                         # 後半は低い笛がゆっくり長い音を重ねる
            tr.add(flute(notes[1] + 12 if bar % 2 == 0 else notes[2] + 12, BAR * 0.95, 0.004, 0.14), t0, 0.07, -0.3)
    render('E_A_kinki_no_seizu', tr, L, 0.5, 5.0, (B * 0.75, 0.38, 0.2), 5.0)

# ---------------------------------------------------------------- B 地図の余白へ（D、74 BPM。8分のカリンバの刻み＋笛の旋律、低いタムで一歩ずつ進む）
def sketch_b():
    BPM = 74; B = 60 / BPM; BAR = 4 * B; NB = 16; L = NB * BAR
    tr = Track(L + 6)
    # Dsus2 → Bm7 → Gmaj7 → A(sus4)  /  Em7 → Gmaj7 → Bm7 → A  /  Gmaj7 → A → F#m7 → Bm7  /  Em7 → Gmaj7 → Asus4 → A
    prog = [([50, 52, 57, 62], 38), ([47, 50, 54, 57], 35), ([43, 47, 50, 54], 31), ([45, 50, 52, 57], 33),
            ([52, 55, 59, 62], 40), ([43, 47, 50, 54], 31), ([47, 50, 54, 57], 35), ([45, 49, 52, 57], 33),
            ([43, 47, 50, 54], 31), ([45, 49, 52, 57], 33), ([42, 45, 49, 52], 30), ([47, 50, 54, 57], 35),
            ([52, 55, 59, 62], 40), ([43, 47, 50, 54], 31), ([45, 50, 52, 57], 33), ([45, 49, 52, 57], 33)]
    mel = {0: [(0, 74, 1.5), (1.5, 76, .5), (2, 78, 2)],
           1: [(0, 81, 1.5), (1.5, 78, .5), (2, 76, 2)],
           2: [(0, 74, 1), (1, 76, 1), (2, 78, 1), (3, 79, 1)],
           3: [(0, 76, 4)],
           4: [(0, 74, 1.5), (1.5, 76, .5), (2, 79, 2)],
           5: [(0, 83, 1.5), (1.5, 81, .5), (2, 78, 2)],
           6: [(0, 78, 1), (1, 76, 1), (2, 74, 1.5), (3.5, 73, .5)],
           7: [(0, 76, 3), (3, 69, 1)],
           8: [(0, 74, 2), (2, 79, 1), (3, 81, 1)],
           9: [(0, 81, 2), (2, 85, 2)],
           10: [(0, 85, 1.5), (1.5, 83, .5), (2, 81, 2)],
           11: [(0, 78, 4)],
           12: [(0, 79, 1.5), (1.5, 78, .5), (2, 76, 1), (3, 74, 1)],
           13: [(0, 78, 2), (2, 83, 2)],
           14: [(0, 81, 3), (3, 79, 1)],
           15: [(0, 81, 4)]}
    tr.add(air(L + 3, 2000, 6000), 0, 0.25)
    for bar in range(NB):
        t0 = bar * BAR
        notes, root = prog[bar]
        tr.add(soft_pad(notes, BAR, 1200, 1.2, 2.2, 0.3), t0, 0.13)
        tr.add(sub(root, BAR * 0.95, 0.05, 0.6), t0, 0.22)
        # 8分のカリンバの刻み（上がって下りる分散和音）。左右に振って歩く感じ
        up = [notes[0] + 12, notes[1] + 12, notes[2] + 12, notes[3] + 12]
        seq = [up[0], up[2], up[1], up[3], up[2], up[1], up[3], up[2]]
        for e in range(8):
            g = 0.12 if e % 2 == 0 else 0.085
            if bar < 2: g *= 0.6 + 0.2 * bar                 # 最初はひかえめに入る
            tr.add(kalimba(seq[e], 1.3), t0 + e * B / 2, g, pan=-0.35 if e % 2 == 0 else 0.35)
        if bar >= 2:                                         # 一歩ずつ進む低いタム（1拍目と3拍目の裏）
            tr.add(low_tom(0.8), t0, 0.22); tr.add(low_tom(0.5), t0 + 2.5 * B, 0.13)
            for e in range(8):
                tr.add(shaker(0.05), t0 + e * B / 2 + 0.01, 0.025 if e % 2 else 0.04, pan=0.4)
        if bar >= 4:
            play_mel(tr, mel[bar], t0, B, lambda m, d: flute(m, d), 0.20, 0.08, 0)
        else:
            play_mel(tr, mel[bar + 4] if bar < 4 else [], t0, B, lambda m, d: glass(m, 2.8, 0.7), 0.14, -0.2, 0)
        if bar >= 8:                                         # 後半は鐘が旋律を1オクターブ上でなぞる
            play_mel(tr, mel[bar], t0 + 0.02, B, lambda m, d: glass(m + 12, 2.6, 0.6), 0.07, 0.3, 0)
    render('E_B_chizu_no_yohaku', tr, L, 0.38, 3.5, (B * 0.75, 0.32, 0.16), 4.0)

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
