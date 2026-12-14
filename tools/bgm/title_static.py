# title_static.py — タイトル画面の「砂嵐」の音（アナログテレビの受信していないチャンネルの音）。音楽は無し。
#   12秒のループ。ノイズは同じ音を3回並べてフィルタをかけ、真ん中を取り出すので、継ぎ目でフィルタの立ち上がりが出ない。
#   ザーッという帯域を絞ったノイズに、ゆっくりした強弱のゆらぎ、ときどきのプツッという雑音、ごく小さな電源のうなりを足す。
import numpy as np, subprocess, re
from scipy.io import wavfile
from synth import SR, bandpass, lowpass, highpass

OUT = '/home/claude/work/bgm/'
LEN = 12.0
N = int(LEN * SR)

def lufs(path):
    out = subprocess.run(['ffmpeg', '-i', path, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', out)[-1])

def main():
    r = np.random.default_rng(7)
    t = np.arange(N) / SR
    chans = []
    for c in range(2):
        w = r.standard_normal(N)
        w3 = np.concatenate([w, w, w])
        hiss = bandpass(w3, 900, 7000)[N:2 * N] + 0.25 * highpass(w3, 7000, 2)[N:2 * N] + 0.35 * bandpass(w3, 250, 900)[N:2 * N]
        chans.append(hiss)
    x = np.stack(chans)
    # 強弱のゆらぎ（1周で整数回になる周期にして、継ぎ目でそろえる）
    mod = 1 + 0.10 * np.sin(2 * np.pi * 3 * t / LEN) + 0.06 * np.sin(2 * np.pi * 7 * t / LEN + 1.3) + 0.04 * np.sin(2 * np.pi * 41 * t / LEN)
    x *= mod
    # 受信が乱れる瞬間（ザッと少し大きく・こもる）を2回
    for tc, d in [(3.4, 0.35), (8.1, 0.22)]:
        e = np.exp(-((t - tc) / d) ** 2)
        x = x * (1 + 0.5 * e)
    # プツッという雑音
    for k in range(9):
        i = int(r.uniform(0.2, LEN - 0.2) * SR); n = int(0.004 * SR)
        x[:, i:i + n] += r.uniform(-1, 1, (2, n)) * np.exp(-np.arange(n) / (0.001 * SR)) * r.uniform(1.5, 3.5)
    # 電源のうなり（ごく小さく。周期は1周で整数回）
    hum_f = round(60 * LEN) / LEN
    hum = 0.02 * (np.sin(2 * np.pi * hum_f * t) + 0.5 * np.sin(2 * np.pi * 2 * hum_f * t) + 0.3 * np.sin(2 * np.pi * 3 * hum_f * t))
    x += hum * np.std(x)
    probe = '/tmp/_static_probe.wav'
    wavfile.write(probe, SR, (x.T / np.abs(x).max() * 0.5 * 32767).astype(np.int16))
    g = 10 ** ((-25 - lufs(probe)) / 20) * 0.5 / np.abs(x).max()
    y = np.clip(x * g, -0.95, 0.95)
    wavfile.write(OUT + 'title_static.wav', SR, (y.T * 32767).astype(np.int16))
    print('loop samples', N, 'LUFS', lufs(OUT + 'title_static.wav'), 'peak', round(float(np.abs(y).max()), 3))

if __name__ == '__main__':
    main()
