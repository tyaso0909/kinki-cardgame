# title_v2.py — タイトル／メインメニューBGM「封印の子守歌」アナログホラー版。
# 元の曲（title_c.py と同じ旋律・構成）に、古いテレビの砂嵐・ハム・ところどころの映像ノイズ、
# ビデオテープのような音揺れとこもり、調子の外れたオルゴール、不協和音の層を加える。
# 継ぎ目なくループさせるため、3周ぶん同じものを鳴らして加工し、真ん中の1周だけを切り出す
# （揺れやノイズはすべて1周の長さで周期的にしてある）。
import numpy as np, subprocess
from synth import *
from title_sketches import epiano, choir, drone, wind, lead
from title_c import B, BAR, NB, LEN, PA, PB, SECTIONS

OUT = '/home/claude/work/bgm/'
N = int(round(LEN * SR))          # 1周のサンプル数
det = np.random.default_rng(1234) # 毎回同じ「狂い方」にするための乱数

# ---------------------------------------------------------------- 楽器（不気味さを足したもの）
def mbox_eerie(m, cents=0.0, droop=-18.0, dur=2.8):
    """オルゴール：わずかに音程がずれ、鳴っている間に少しずつ下がる（ゼンマイの切れかけ）。"""
    n = int(dur * SR); t = np.arange(n) / SR
    f = mtof(m) * 2 ** ((cents + droop * (1 - np.exp(-t / 1.2))) / 1200)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(ph) * np.exp(-t / 0.9) + 0.35 * np.sin(3 * ph) * np.exp(-t / 0.25) + 0.12 * np.sin(4.17 * ph) * np.exp(-t / 0.12))
    x[:40] *= np.linspace(0, 1, 40)
    return x * 0.5

def cluster(ms, dur, trem=0.3):
    """半音でぶつかる高い持続音（うなりが出る）。"""
    n = int(dur * SR); t = np.arange(n) / SR
    x = sum(np.sin(2 * np.pi * mtof(m) * t) for m in ms) / len(ms)
    x *= 0.6 + 0.4 * np.sin(2 * np.pi * trem * t)
    fade = np.clip(np.minimum(t / 2.5, (dur - t) / 2.5), 0, 1)
    return x * fade

def reverse_swell(m):
    """逆再生した鐘の響き：吸い込まれるように次の小節頭へ。"""
    x = mbox_eerie(m, 0, 0, 2.2) + 0.6 * mbox_eerie(m + 7, 0, 0, 2.2)
    x = fftconvolve(x, reverb_ir(2.0, 3000, 5)[0])[: int(2.6 * SR)]
    return x[::-1] / (np.max(np.abs(x)) + 1e-9)

# ---------------------------------------------------------------- 曲（3周ぶん）
def build():
    tr = Track(LEN * 3)
    cache = {}
    def ep(m, d, br):
        k = (m, round(d, 3), br)
        if k not in cache: cache[k] = epiano(m, d, br)
        return cache[k]
    # 音ごとの音程のずれは、周に関係なく同じにする（周ごとに違うとループの継ぎ目でずれる）
    detune = {}
    def mb(key, m):
        if key not in detune: detune[key] = (det.uniform(-14, 14), det.uniform(-30, -10))
        c, d = detune[key]
        k = ('mb', m, round(c, 2), round(d, 2))
        if k not in cache: cache[k] = mbox_eerie(m, c, d)
        return cache[k]
    for rep in range(3):
        base = rep * LEN
        for si, (prog, mel, under, ch, inst) in enumerate(SECTIONS):
            s0 = base + si * 6 * BAR
            if ('dr', si) not in cache: cache[('dr', si)] = drone(33 if prog is PA else 29, 6 * BAR + 2.0, 240)
            if ('wi', si) not in cache: cache[('wi', si)] = wind(6 * BAR + 3.0)
            tr.add(cache[('dr', si)], s0 - 1.0, 0.36)
            tr.add(cache[('wi', si)], s0 - 1.5, 0.16, pan=(-0.2 if si % 2 else 0.2))
            # 不協和の層
            if si == 0:
                if 'cl0' not in cache: cache['cl0'] = cluster([88, 89], 6 * BAR + 2.0, 0.23)       # E6/F6 の半音
                tr.add(cache['cl0'], s0 - 1.0, 0.035, pan=0.4)
            if si == 3:
                if 'tt' not in cache: cache['tt'] = cluster([39, 45], 6 * BAR + 2.0, 0.17)          # E♭ と A（三全音）の低いうなり
                tr.add(cache['tt'], s0 - 1.0, 0.11)
                if 'cl3' not in cache: cache['cl3'] = cluster([83, 84, 85], 6 * BAR + 2.0, 0.31)   # 高い音の塊
                tr.add(cache['cl3'], s0 - 1.0, 0.025, pan=-0.4)
            if si == 5:
                if 'cl5' not in cache: cache['cl5'] = cluster([76, 77], 6 * BAR + 2.0, 0.2)
                tr.add(cache['cl5'], s0 - 1.0, 0.03, pan=-0.3)
            if si in (1, 4):                                                                         # 区間の頭へ吸い込む逆再生
                if 'rv' not in cache: cache['rv'] = reverse_swell(76)
                tr.add(cache['rv'], s0 - 2.6 + 0.05, 0.09)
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
                    for ni, (b, mm, l) in enumerate(m):
                        key = (si, lb, ni)
                        if inst == 'mbox':
                            gain = 0.34 if si != 2 else 0.26
                            if si == 5 and lb == 4: gain = 0.26
                            tr.add(mb(key, mm), t0 + b * B, gain, 0.12)
                            if si == 5:   # 終わりの区間：四分の一音ずれた低いオルゴールが影のように重なる
                                tr.add(mb(key + ('sh',), mm - 12) , t0 + b * B + 0.03, 0.12, -0.3)
                        else:
                            tr.add(lead(mm + 12, l * B, 0.005), t0 + b * B, 0.2, 0.05)
                            tr.add(mb(key, mm + 12), t0 + b * B, 0.1, 0.25)
                if under and under[lb]:
                    for (b, mm, l) in under[lb]:
                        tr.add(lead(mm, l * B, 0.005), t0 + b * B, 0.1, -0.15)
    return tr.stereo()

# ---------------------------------------------------------------- ビデオテープ風の加工（1周で周期的）
def periodic_lfo(t, cycles, phase=0.0):
    return np.sin(2 * np.pi * cycles * t / LEN + phase)

# ところどころの映像ノイズ（1周の中の秒）
GLITCHES = [
    dict(t=15.2, kind='burst', len=0.55),
    dict(t=31.9, kind='warble', len=2.2),
    dict(t=48.8, kind='flip', len=1.6),
    dict(t=64.9, kind='swell', len=1.5),
    dict(t=83.4, kind='stutter', len=0.5),
    dict(t=93.6, kind='tone', len=0.7),
]

def wow_flutter(st):
    n = st.shape[1]; t = np.arange(n) / SR
    # 揺れ（秒単位の遅れ）：ゆっくりした揺れ＋細かい震え＋所々の大きな揺れ。すべて1周で周期的
    d = 0.0016 * periodic_lfo(t, 37) + 0.0009 * periodic_lfo(t, 23, 1.3) + 0.00012 * periodic_lfo(t, 589, 0.4)
    tl = t % LEN
    for g in GLITCHES:
        if g['kind'] == 'warble':
            w = np.clip(1 - np.abs(tl - (g['t'] + g['len'] / 2)) / (g['len'] / 2), 0, 1) ** 2
            d += 0.006 * w * np.sin(2 * np.pi * 1.7 * tl)
    d += 0.004
    idx = np.arange(n) - d * SR
    out = np.empty_like(st)
    for ch in range(2): out[ch] = np.interp(idx, np.arange(n), st[ch])
    return out

def vhs_tone(st):
    out = np.empty_like(st)
    for ch in range(2):
        x = highpass(st[ch], 95, 2)
        x = lowpass(x, 6200, 2)
        out[ch] = np.tanh(x * 1.4) / 1.4
    return out

def glitch_gain_and_band(st):
    """映像ノイズの瞬間に曲を消したり、電話のようにこもらせたりする。"""
    n = st.shape[1]; t = np.arange(n) / SR; tl = t % LEN
    gain = np.ones(n); tele = np.zeros(n)
    for g in GLITCHES:
        a = g['t']; L = g['len']
        if g['kind'] == 'burst':
            m = (tl > a + 0.05) & (tl < a + 0.2); gain[m] = 0.05
        elif g['kind'] == 'flip':
            m = (tl > a) & (tl < a + 0.25); gain[m] = 0.0
            m2 = (tl >= a + 0.25) & (tl < a + L); tele[m2] = 1 - (tl[m2] - (a + 0.25)) / (L - 0.25)
        elif g['kind'] == 'swell':
            m = (tl > a) & (tl < a + L); gain[m] = 1 - 0.75 * ((tl[m] - a) / L) ** 2
        elif g['kind'] == 'stutter':
            for k in range(3):
                m = (tl > a + k * 0.16) & (tl < a + k * 0.16 + 0.07); gain[m] = 0.0
    gain = lowpass(gain, 400, 1)   # クリックを和らげる（ただし少しは残す）
    tele = lowpass(tele, 30, 1)
    out = np.empty_like(st)
    for ch in range(2):
        band = bandpass(st[ch], 400, 2800) * 1.6
        out[ch] = (st[ch] * (1 - tele) + band * tele) * gain
    return out

def circular_filtered_noise(n, lo, hi, seed):
    r = np.random.default_rng(seed)
    X = np.fft.rfft(r.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    X *= ((f > lo) & (f < hi)) * 1.0
    x = np.fft.irfft(X, n)
    return x / np.std(x)

def tv_noise_layer():
    """1周ぶんの砂嵐・ハム・プチプチ音・映像ノイズの音（周期的）。"""
    t = np.arange(N) / SR
    L = np.zeros(N); R = np.zeros(N)
    # 砂嵐（ずっと鳴っている）：高めの帯域のノイズ、ゆっくり強弱
    # 2026-12-13: 主張を弱めた（音量 約-5dB、いちばん高い帯域を少し削ってやわらかく）
    s1 = circular_filtered_noise(N, 900, 7000, 11); s2 = circular_filtered_noise(N, 900, 7000, 12)
    lvl = 0.0045 * (1 + 0.25 * periodic_lfo(t, 11) + 0.15 * periodic_lfo(t, 29, 2.0))
    L += s1 * lvl; R += s2 * lvl
    # 電源のハム（約60Hzと倍音）
    f0 = round(60 * LEN) / LEN
    hum = 0.6 * np.sin(2 * np.pi * f0 * t) + 0.3 * np.sin(2 * np.pi * 2 * f0 * t) + 0.15 * np.sin(2 * np.pi * 3 * f0 * t)
    L += hum * 0.004; R += hum * 0.004
    # プチプチ音
    r = np.random.default_rng(21)
    for _ in range(int(LEN * 3)):
        i = r.integers(0, N - 200); a = r.uniform(0.01, 0.05)
        k = np.exp(-np.arange(120) / 18.0) * r.choice([-1, 1])
        (L if r.random() < 0.5 else R)[i:i + 120] += k * a
    # 映像ノイズの瞬間
    burst_src = circular_filtered_noise(N, 300, 12000, 31)
    for g in GLITCHES:
        a = g['t']; i0 = int(a * SR); n = int(g['len'] * SR); tt = np.arange(n) / SR
        if g['kind'] == 'burst':
            e = np.minimum(1, tt / 0.01) * np.exp(-tt / 0.18)
            x = burst_src[i0:i0 + n] * e * 0.12
        elif g['kind'] == 'flip':
            e = np.zeros(n); e[: int(0.25 * SR)] = 1.0
            x = burst_src[i0:i0 + n] * e * 0.11
            x[:60] += np.linspace(0.25, 0, 60)                       # チャンネルを切り替えたような「ポン」
        elif g['kind'] == 'swell':
            e = (tt / g['len']) ** 2; e[-int(0.02 * SR):] = 0
            x = burst_src[i0:i0 + n] * e * 0.13
        elif g['kind'] == 'stutter':
            e = np.zeros(n)
            for k in range(3): e[int(k * 0.16 * SR): int((k * 0.16 + 0.07) * SR)] = 1
            x = burst_src[i0:i0 + n] * e * 0.09
        elif g['kind'] == 'warble':
            x = np.zeros(n)
        elif g['kind'] == 'tone':                                   # 遠くで鳴る試験信号のような音
            e = np.clip(np.minimum(tt / 0.03, (g['len'] - tt) / 0.03), 0, 1)
            x = np.sin(2 * np.pi * 1000 * tt) * e * 0.012
        L[i0:i0 + n] += x; R[i0:i0 + n] += x * 0.9
    return np.vstack([L, R])

def main():
    st = build()
    st = pingpong(st, B * 0.5, 0.3, 0.12)
    st = apply_reverb(st, 0.45, 4.0, 3600)
    st = vhs_tone(st)
    st = wow_flutter(st)
    st = glitch_gain_and_band(st)
    loop = st[:, N: 2 * N].copy()
    loop *= 0.1 / np.sqrt(np.mean(loop ** 2))     # 曲の大きさをそろえてからノイズを足す（ノイズ量は曲に対する割合で決まる）
    loop += tv_noise_layer()
    finish(loop, OUT + 'title_v2.wav', -18)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', OUT + 'title_v2.wav', '-b:a', '192k', OUT + 'title_v2.mp3'], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-stream_loop', '1', '-i', OUT + 'title_v2.wav', '-b:a', '192k', OUT + 'title_v2_x2.mp3'], check=True)
    print('loop seconds', loop.shape[1] / SR)

if __name__ == '__main__':
    main()
