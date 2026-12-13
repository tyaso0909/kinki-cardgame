# boss_time_sketches.py — ボス「時間泥棒」の戦闘曲のすり合わせ用スケッチ2案（時計の音が刻み、ときどき時が止まる・音程ごと落ちる・逆回りする）
#   A 盗まれた秒針（A マイナー、138 BPM。秒針の刻みが主役。8小節ごとにテープが止まるように音程ごと落ちて無音→逆回しの吸い込みで再開）
#   B 逆さ時計（D マイナー、132 BPM。弦と鐘の時計台の旋律。旋律がすぐ後ろ向きに鳴り返し、8小節ごとに響きが凍りつく）
import numpy as np, subprocess, sys
from synth import *
from victory_sketches import brass, timpani, cymbal, snare
from elite_sketches import spicc, legato, snare_roll
from explore_sketches import glass
from boss_loop_sketches import sbass, gear
from shop_sketches import pizz

OUT = '/home/claude/work/bgm/'

def tick(g=1.0, hi=True):
    """秒針：チッ（高い）／タッ（低い）。"""
    n = int(0.07 * SR); t = np.arange(n) / SR
    f = 3200 if hi else 2300
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.006) + highpass(rng.standard_normal(n), 5000, 2) * np.exp(-t / 0.002) * 0.6
    x += np.sin(2 * np.pi * 900 * t) * np.exp(-t / 0.012) * 0.4
    return x * g * 0.35

def chime(m, dur=4.0):
    """時計台の鐘：低めの、うなりのある鐘。"""
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    parts = [(0.5, 1.0, 1.6), (1.0, 1.0, 2.5), (1.19, 0.6, 1.6), (1.5, 0.5, 1.2), (2.0, 0.45, 1.0), (2.51, 0.3, 0.6), (3.0, 0.2, 0.5)]
    x = sum(a * np.sin(2 * np.pi * f * r * t + 0.002 * np.sin(2 * np.pi * 3 * t)) * np.exp(-t / d) for r, a, d in parts)
    x[:40] *= np.linspace(0, 1, 40)
    return x * 0.18

def tape_stop(st, t0, dur, sr=SR):
    """t0 から dur 秒かけて、テープが止まるように音程とテンポを落とす（そのあとは無音）。"""
    i0 = int(t0 * sr); n = int(dur * sr)
    seg = st[:, i0:i0 + n * 2].copy()
    sp = np.linspace(1, 0, n) ** 1.3
    pos = np.cumsum(sp)
    out = np.stack([np.interp(pos, np.arange(seg.shape[1]), seg[c]) for c in range(seg.shape[0])])
    out *= np.linspace(1, 0.3, n) ** 0.5
    st[:, i0:i0 + n] = out
    return st

def freeze(st, t0, dur, grain=0.09, sr=SR):
    """t0 の瞬間の響きを凍りつかせる（小さな切れ端を少しずつずらしながら重ねる）。"""
    i0 = int(t0 * sr); g = int(grain * sr); n = int(dur * sr)
    w = np.hanning(g)
    out = np.zeros((st.shape[0], n + g))
    hop = g // 4; k = 0
    r = np.random.default_rng(1)
    while k * hop < n:
        j = i0 + int(r.integers(0, g // 2))
        out[:, k * hop:k * hop + g] += st[:, j:j + g] * w * 0.5
        k += 1
    out = out[:, :n]
    out = np.stack([lowpass(out[c], 2500, 2) for c in range(out.shape[0])])
    fade = np.minimum(1, np.minimum(np.arange(n) / (0.02 * sr), (n - np.arange(n)) / (0.25 * sr)))
    st[:, i0:i0 + n] = out * fade
    return st

def reverse_swell(st, t_end, dur, src_t, sr=SR):
    """src_t からの dur 秒の音を逆回しにして、t_end で終わるように置く（逆回りの吸い込み）。"""
    n = int(dur * sr); s0 = int(src_t * sr)
    seg = st[:, s0:s0 + n][:, ::-1] * (np.linspace(0, 1, n) ** 2)
    e = int(t_end * sr)
    st[:, e - n:e] += seg
    return st

def finish_mix(name, st, length, reverb=0.28, rev_s=2.4, tail=3.0):
    st = apply_reverb(st, reverb, rev_s, 4500)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -17)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name, round(n / SR, 1), 's')

# ---------------------------------------------------------------- A 盗まれた秒針
A_BPM = 138
def a_events(tr, base, NB=24):
    B = 60 / A_BPM; S = B / 4; BAR = 4 * B
    prog = [(45, [57, 60, 64]), (45, [57, 60, 64]), (41, [57, 60, 65]), (43, [55, 59, 62]),
            (45, [57, 60, 64]), (40, [56, 59, 64]), (41, [57, 60, 65]), (40, [56, 59, 62])] * 3
    mel = {2: [(0, 76, 1), (1, 77, 1), (2, 76, 1), (3, 72, 1)], 3: [(0, 74, 3), (3, 71, 1)],
           4: [(0, 72, 1), (1, 76, 1), (2, 81, 2)], 5: [(0, 80, 3), (3, 76, 1)],
           10: [(0, 76, 1), (1, 77, 1), (2, 79, 1), (3, 81, 1)], 11: [(0, 83, 3), (3, 79, 1)],
           12: [(0, 81, 1), (1, 84, 1), (2, 88, 2)], 13: [(0, 86, 3), (3, 83, 1)],
           18: [(0, 88, 2), (2, 86, 1), (3, 84, 1)], 19: [(0, 83, 3), (3, 80, 1)], 20: [(0, 81, 2), (2, 77, 2)], 21: [(0, 76, 4)]}
    for bar in range(NB):
        t0 = base + bar * BAR; root, ch = prog[bar]
        if bar % 8 == 7: continue                                  # 時が止まる小節（後で前の小節の最後をテープストップさせる）
        for s in range(16):                                          # 秒針は8分で、裏が「タッ」
            if s % 2 == 0: tr.add(tick(1.0, s % 4 == 0), t0 + s * S, 0.30 if s % 4 == 0 else 0.22, pan=0.4)
            else: tr.add(tick(0.35, False), t0 + s * S, 0.10, pan=-0.4)
        for e in range(8):
            tr.add(pizz(ch[e % 3] + 12 * (e % 2), 0.5), t0 + e * 2 * S, 0.12, -0.2 + 0.4 * (e % 2))
        for q in range(4): tr.add(sbass(root - 12, B * 0.8, 800), t0 + q * B, 0.22)
        tr.add(kick(0.8), t0, 0.25); tr.add(kick(0.6), t0 + 2 * B, 0.20); tr.add(kick(0.5), t0 + 2.75 * B, 0.12)
        tr.add(snare(0.6), t0 + B, 0.08); tr.add(snare(0.6), t0 + 3 * B, 0.10)
        if bar % 8 == 0: tr.add(chime(root + 12, 4.0), t0, 0.35)
        for (b, m, l) in mel.get(bar, []):
            tr.add(glass(m, 2.0, 0.8), t0 + b * B, 0.20, 0.15)
            tr.add(legato(m - 12, l * B * 0.95, 3000), t0 + b * B, 0.13, -0.15)
        if bar % 8 == 6: tr.add(gear(2000, 1.0), t0 + 3.5 * B, 0.3)
    return BAR

def sketch_a():
    B = 60 / A_BPM; BAR = 4 * B; NB = 24; L = NB * BAR
    tr = Track(L + 5)
    a_events(tr, 0.0, NB)
    st = tr.stereo()
    for k in range(3):
        stop_t = (k * 8 + 6) * BAR + 2 * B               # 7小節目の3拍目から2拍かけて止まる
        st = tape_stop(st, stop_t, 2 * B)
        z0 = int((stop_t + 2 * B) * SR); z1 = int(((k * 8 + 8) * BAR - 1.2 * B) * SR)
        st[:, z0:z1] = 0                                   # 止まっている間は無音（伸びていた音も止める）
        tk = tick(1.0, True); i = int(((k * 8 + 7) * BAR + B) * SR); st[:, i:i + len(tk)] += tk * 0.25   # 止まった時間の中で一度だけ秒針
        # 止まったあと（8小節目）は無音に近く、最後の1拍で逆回しの吸い込み → 次の頭へ
        st = reverse_swell(st, (k * 8 + 8) * BAR, 1.2 * B, (k * 8 + 5) * BAR)
    finish_mix('BT_A_nusumareta_byoushin', st, L)

# ---------------------------------------------------------------- B 逆さ時計
def sketch_b():
    BPM = 132; B = 60 / BPM; S = B / 4; BAR = 4 * B; NB = 24; L = NB * BAR
    tr = Track(L + 6)
    prog = [(38, [62, 65, 69]), (34, [62, 65, 70]), (36, [60, 64, 67]), (33, [61, 64, 69])] * 6
    # 時計台の旋律（2小節）と、その逆向き（後ろから）を交互に
    phrase = [(0, 74, 1), (1, 70, 1), (2, 72, 1), (3, 65, 2), (5, 65, 1), (6, 72, 1), (7, 74, 1)]   # 8拍
    for bar in range(NB):
        t0 = bar * BAR; root, ch = prog[bar]
        # 弦の刻み（8分、2拍ごとに逆向きの順）
        ordr = [0, 1, 2, 1] if (bar // 2) % 2 == 0 else [2, 1, 0, 1]
        for e in range(8): tr.add(spicc(ch[ordr[e % 4]], 0.14), t0 + e * 2 * S, 0.17, -0.25)
        for e in range(8): tr.add(spicc(root - 12 + (7 if e % 4 == 2 else 0), 0.14), t0 + e * 2 * S, 0.20, 0.1)
        # 秒針：前半の小節は前向き、後半の小節は「逆再生の秒針」（音を後ろ向きに）
        for q in range(4):
            tk = tick(1.0, q % 2 == 0)
            if (bar // 4) % 2 == 1: tk = (tk[::-1] * 1.2)
            tr.add(tk, t0 + q * B, 0.28, pan=0.45)
        tr.add(timpani(root + 12, 0.9), t0, 0.32)
        tr.add(snare(0.6), t0 + B, 0.07); tr.add(snare(0.6), t0 + 3 * B, 0.09)
        tr.add(kick(0.7), t0, 0.20); tr.add(kick(0.6), t0 + 2.5 * B, 0.14)
        if bar % 2 == 0 and bar >= 2:
            fwd = ((bar // 2) % 2 == 1)
            ph = phrase if fwd else [(7 - b - l + 1, m, l) for (b, m, l) in phrase]   # 逆向き：時間を折り返す
            for (b, m, l) in ph:
                tr.add(chime(m - 12, 3.0), t0 + b * B, 0.20, 0.2)
                tr.add(legato(m, l * B * 0.95, 3400), t0 + b * B, 0.14, -0.2)
                if bar >= 12: tr.add(brass(m - 12, l * B * 0.95, 0.9), t0 + b * B, 0.09, 0.0)
        if bar % 8 == 0: tr.add(chime(root, 5.0), t0, 0.4)
        if bar % 8 == 6: tr.add(snare_roll(BAR, 0.05, 0.9), t0 + 2 * B, 0.14)
    st = tr.stereo()
    for k in range(3):
        st = freeze(st, (k * 8 + 7) * BAR, BAR * 0.98, 0.09)        # 8小節目：時が止まる（響きが凍る）
    finish_mix('BT_B_sakasa_dokei', st, L)

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
