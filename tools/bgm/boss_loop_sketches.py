# boss_loop_sketches.py — ボス「ループ職人」の戦闘曲のすり合わせ用スケッチ2案（機械じかけで、同じ刻みが積み上がっていく。シンセ寄り）
#   A 無限機構（E マイナー、140 BPM。かみ合う16分のシンセの粒が4小節ごとに1層ずつ増え、歯車やラチェットの音が回る）
#   B 歯車の工房（G マイナー、128 BPM。マリンバと金床の機械的な反復、低い金管の一撃、刻みが8分→3連→16分と細かくなって加速して聞こえる）
import numpy as np, subprocess, sys
from synth import *
from victory_sketches import brass, timpani, cymbal, snare

OUT = '/home/claude/work/bgm/'

def pluck(m, dur=0.22, cut0=4500, cut1=500, wave='saw'):
    """シンセの粒：フィルタがすぐ閉じる短い音。"""
    n = int((dur + 0.1) * SR); t = np.arange(n) / SR
    x = osc(mtof(m), n, wave, -4) + osc(mtof(m), n, wave, 4)
    # フィルタの閉じ方を2つの帯の混ぜ具合で近似する
    hi = lowpass(x, cut0, 2); lo = lowpass(x, cut1, 2)
    k = np.exp(-t / 0.05)
    y = hi * k + lo * (1 - k)
    return y * env_adsr(n, 0.002, 0.08, 0.3, 0.06, dur) * 0.25

def gear(f=2400, g=1.0):
    """歯車の噛み合う音（金属的な短いクリック）。"""
    n = int(0.08 * SR); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t + 3 * np.sin(2 * np.pi * f * 1.41 * t)) * np.exp(-t / 0.008)
    x += highpass(rng.standard_normal(n), 3000, 2) * np.exp(-t / 0.004) * 0.6
    return x * g * 0.4

def ratchet(dur=0.5, rate=28):
    """ラチェット（ジジジッと巻き上げる音）。"""
    n = int((dur + 0.1) * SR); out = np.zeros(n); k = 0
    while k / rate < dur:
        i = int(k / rate * SR); s = gear(2000 + 400 * (k % 3), 0.6)[: n - i]; out[i:i + len(s)] += s; k += 1
    return out

def anvil(m=84, g=1.0):
    """金床を打つ音。"""
    n = int(1.2 * SR); t = np.arange(n) / SR; f = mtof(m)
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for a, r, d in [(1, 1, 0.5), (0.7, 2.76, 0.3), (0.5, 5.4, 0.15), (0.3, 8.9, 0.08)])
    x += bandpass(rng.standard_normal(n), 2000, 8000) * np.exp(-t / 0.01) * 0.5
    return x * g * 0.3

def marimba(m, dur=0.6):
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.28) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / 0.05) + 0.1 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t / 0.015)
    x[:20] *= np.linspace(0, 1, 20)
    return x * 0.45

def sbass(m, dur, cutoff=900):
    n = int((dur + 0.05) * SR)
    x = osc(mtof(m), n, 'saw', 0) + 0.6 * osc(mtof(m), n, 'square', 3)
    x = lowpass(x, cutoff, 2)
    return x * env_adsr(n, 0.003, 0.1, 0.7, 0.04, dur) * 0.3

def square_lead(m, dur, vib=0.004):
    n = int((dur + 0.25) * SR); t = np.arange(n) / SR
    f = mtof(m) * (1 + vib * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.2) / 0.3, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(k * ph) / k for k in range(1, 14, 2))
    x = lowpass(x, 3000, 2)
    return x * env_adsr(n, 0.01, 0.1, 0.8, 0.15, dur) * 0.25

def clap():
    n = int(0.3 * SR); t = np.arange(n) / SR
    e = sum(np.exp(-np.clip(t - d, 0, None) / 0.01) * (t >= d) for d in (0, 0.01, 0.022)) + np.exp(-t / 0.08) * 0.6
    return bandpass(rng.standard_normal(n), 900, 5000) * e * 0.35

def riser(dur):
    n = int(dur * SR); t = np.arange(n) / SR
    x = bandpass(rng.standard_normal(n), 800, 7000)
    return x * (t / dur) ** 2 * 0.3

def render(name, tr, length, reverb=0.2, rev_s=1.8, delay=None, tail=2.5):
    st = tr.stereo()
    if delay: st = pingpong(st, *delay)
    st = apply_reverb(st, reverb, rev_s, 5000)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -17)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name, round(n / SR, 1), 's')

# ---------------------------------------------------------------- A 無限機構
def sketch_a():
    BPM = 140; B = 60 / BPM; S = B / 4; BAR = 4 * B; NB = 24; L = NB * BAR
    tr = Track(L + 4)
    # 根音（2小節ずつ）：Em → C → D → B（4回目は Bm→B7 風に）
    roots = [40, 40, 36, 36, 38, 38, 35, 35] * 3
    # かみ合う3つの粒のパターン（16分×16）。長さの違う繰り返し（12・16・10）でずれていく
    pa = [0, 7, 12, 7, 0, 7, 12, 15, 12, 7, 0, 7]
    pb = [12, None, 15, None, 19, None, 15, None, 12, None, 14, None, 15, None, 19, 22]
    pc = [24, 19, None, 22, 19, None, 24, 26, 22, None]
    # 不気味な旋律（四角い波の音）：13小節目から
    mel = {12: [(0, 64, 3), (3, 67, 1)], 13: [(0, 66, 2), (2, 64, 1), (3, 62, 1)], 14: [(0, 60, 3), (3, 62, 1)], 15: [(0, 63, 4)],
           16: [(0, 64, 1), (1, 67, 1), (2, 71, 2)], 17: [(0, 72, 2), (2, 71, 1), (3, 69, 1)], 18: [(0, 67, 2), (2, 69, 2)], 19: [(0, 71, 4)],
           20: [(0, 76, 3), (3, 74, 1)], 21: [(0, 72, 2), (2, 71, 2)], 22: [(0, 69, 2), (2, 67, 1), (3, 66, 1)], 23: [(0, 63, 4)]}
    step = 0
    for bar in range(NB):
        t0 = bar * BAR; r = roots[bar]
        layer = bar // 4                                         # 4小節ごとに1層ずつ増える
        for s16 in range(16):
            ts = t0 + s16 * S; k = step + s16
            if layer >= 0:
                iv = pa[k % len(pa)]
                tr.add(pluck(r + 24 + iv, 0.12, 3800, 600), ts, 0.13, -0.35)
            if layer >= 1 and pb[k % len(pb)] is not None:
                tr.add(pluck(r + 24 + pb[k % len(pb)], 0.14, 5200, 900, 'square'), ts, 0.09, 0.35)
            if layer >= 3 and pc[k % len(pc)] is not None:
                tr.add(pluck(r + 24 + pc[k % len(pc)], 0.1, 6500, 1500), ts, 0.06, 0.0)
            # 歯車のクリック（16分、裏を強く）
            tr.add(gear(2600 if s16 % 4 == 2 else 3400, 1.0 if s16 % 2 else 0.5), ts, 0.10 if layer >= 1 else 0.06, pan=0.55 if s16 % 2 else -0.55)
        step += 16
        # 低音：8分で根音、裏で5度
        for e in range(8):
            tr.add(sbass(r - 12 + (7 if e % 4 == 3 else 0), S * 1.6, 700 + 60 * layer), t0 + e * 2 * S, 0.22)
        if layer >= 1:
            for q in range(4): tr.add(kick(0.9), t0 + q * B, 0.30)
        if layer >= 2:
            tr.add(clap(), t0 + B, 0.18); tr.add(clap(), t0 + 3 * B, 0.18)
            for e in range(8): tr.add(hat(0.03), t0 + e * 2 * S + S * 2 * 0.5, 0.05, pan=0.3)
        if bar % 4 == 3:
            tr.add(ratchet(B * 1.0, 30), t0 + 3 * B, 0.35, pan=-0.2)
            if bar >= 7: tr.add(riser(BAR), t0, 0.35)
        if bar % 8 == 0 and bar >= 8:
            tr.add(cymbal(2.0), t0, 0.15)
            for n_ in [r + 12, r + 19, r + 24]: tr.add(brass(n_, B * 0.8, 1.0), t0, 0.07)
        for (b, m, l) in mel.get(bar, []):
            tr.add(square_lead(m, l * B * 0.95), t0 + b * B, 0.20, 0.1)
    render('BL_A_mugen_kikou', tr, L, 0.2, 1.8, (B * 0.75, 0.25, 0.12))

# ---------------------------------------------------------------- B 歯車の工房
def sketch_b():
    BPM = 128; B = 60 / BPM; BAR = 4 * B; NB = 24; L = NB * BAR
    tr = Track(L + 4)
    roots = [43, 43, 39, 39, 41, 41, 38, 38] * 3          # Gm → E♭ → F → D
    # マリンバの反復：8小節ごとに刻みが細かくなる（8分 → 3連 → 16分）
    shapes = {2: [0, 7, 10, 7], 3: [0, 7, 10, 12, 10, 7], 4: [0, 7, 10, 12, 15, 12, 10, 7]}
    mel = {8: [(0, 67, 2), (2, 70, 1), (3, 69, 1)], 9: [(0, 67, 3), (3, 62, 1)], 10: [(0, 63, 2), (2, 65, 1), (3, 67, 1)], 11: [(0, 66, 4)],
           12: [(0, 67, 2), (2, 70, 1), (3, 74, 1)], 13: [(0, 75, 3), (3, 74, 1)], 14: [(0, 72, 2), (2, 70, 2)], 15: [(0, 69, 4)],
           16: [(0, 79, 2), (2, 77, 1), (3, 75, 1)], 17: [(0, 74, 3), (3, 70, 1)], 18: [(0, 72, 2), (2, 74, 1), (3, 75, 1)], 19: [(0, 78, 4)],
           20: [(0, 79, 1), (1, 82, 1), (2, 81, 1), (3, 79, 1)], 21: [(0, 77, 3), (3, 75, 1)], 22: [(0, 74, 2), (2, 72, 2)], 23: [(0, 74, 4)]}
    for bar in range(NB):
        t0 = bar * BAR; r = roots[bar]
        sec = bar // 8
        sub_n = [8, 12, 16][sec]
        shp = shapes[[2, 3, 4][sec]]
        for i in range(sub_n):
            m = r + 24 + shp[i % len(shp)] + (12 if (i % len(shp) == len(shp) - 1 and sec == 2) else 0)
            tr.add(marimba(m, 0.5), t0 + i * BAR / sub_n, 0.14 if i % (sub_n // 4) == 0 else 0.09, pan=-0.3 + 0.6 * ((i % 4) / 3))
        # 時計の振り子（4分）と、裏で歯車
        for q in range(4):
            tr.add(gear(1800 if q % 2 == 0 else 1400, 1.0), t0 + q * B, 0.09, pan=0.5)
            tr.add(gear(3200, 0.5), t0 + q * B + B / 2, 0.06, pan=-0.5)
        # 金床：1拍目と3拍目の裏
        tr.add(anvil(84 if bar % 2 == 0 else 86, 1.0), t0, 0.22, 0.2)
        tr.add(anvil(91, 0.7), t0 + 2.5 * B, 0.14, -0.2)
        # 低音とティンパニ
        for q in range(4):
            tr.add(sbass(r - 12, B * 0.7, 800), t0 + q * B, 0.22)
        tr.add(timpani(r - 12 + 12, 1.0), t0, 0.32)
        tr.add(kick(0.8), t0, 0.22); tr.add(kick(0.6), t0 + 2 * B, 0.18)
        tr.add(snare(0.6), t0 + B, 0.08); tr.add(snare(0.6), t0 + 3 * B, 0.10)
        if bar % 4 == 0:
            for n_ in [r, r + 6, r + 12]: tr.add(brass(n_, B * 0.9, 0.9), t0, 0.12)
        if bar % 8 == 7: tr.add(ratchet(BAR * 0.5, 34), t0 + 2 * B, 0.35); tr.add(cymbal(2.2, 0.5), t0 + 3.5 * B, 0.18)
        for (b, m, l) in mel.get(bar, []):
            tr.add(square_lead(m, l * B * 0.95, 0.006), t0 + b * B, 0.16, 0.1)
            tr.add(brass(m - 12, l * B * 0.95, 0.8), t0 + b * B, 0.06, -0.1)
    render('BL_B_haguruma_no_koubou', tr, L, 0.24, 2.0, (B * 0.5, 0.2, 0.1))

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
