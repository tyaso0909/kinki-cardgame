"""ループ用 WAV の低音を抑えて、小さなスピーカー（ノートPC・スマホ）でも聴こえるように整える。

  python3 master.py in.wav out.wav --shelf-db -12 --shelf-hz 180 --lufs -17

ループの継ぎ目を崩さないよう、3周つなげてからフィルタをかけて真ん中の1周を取り出す（フィルタの立ち上がりが継ぎ目に出ない）。
音量は ffmpeg の ebur128 で測った LUFS（耳の感じ方に近い大きさ）でそろえる。
"""
import argparse, subprocess, re, numpy as np
from scipy.io import wavfile
from scipy.signal import lfilter, butter

def low_shelf(fs, f0, gain_db, S=0.8):
    A = 10 ** (gain_db / 40); w0 = 2 * np.pi * f0 / fs
    alpha = np.sin(w0) / 2 * np.sqrt((A + 1 / A) * (1 / S - 1) + 2); c = np.cos(w0)
    b = [A * ((A + 1) - (A - 1) * c + 2 * np.sqrt(A) * alpha), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - 2 * np.sqrt(A) * alpha)]
    a = [(A + 1) + (A - 1) * c + 2 * np.sqrt(A) * alpha, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - 2 * np.sqrt(A) * alpha]
    return np.array(b) / a[0], np.array(a) / a[0]

def peaking(fs, f0, gain_db, Q=0.9):
    A = 10 ** (gain_db / 40); w0 = 2 * np.pi * f0 / fs; alpha = np.sin(w0) / (2 * Q); c = np.cos(w0)
    b = [1 + alpha * A, -2 * c, 1 - alpha * A]; a = [1 + alpha / A, -2 * c, 1 - alpha / A]
    return np.array(b) / a[0], np.array(a) / a[0]

def lufs(path):
    out = subprocess.run(['ffmpeg', '-i', path, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', out)[-1])

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--shelf-hz', type=float, default=180); ap.add_argument('--shelf-db', type=float, default=-10)
ap.add_argument('--presence-hz', type=float, default=0); ap.add_argument('--presence-db', type=float, default=0)
ap.add_argument('--hp', type=float, default=35); ap.add_argument('--lufs', type=float, default=-17)
a = ap.parse_args()

sr, x = wavfile.read(a.src); x = x.astype(np.float64) / 32767
N = len(x)
y = np.concatenate([x, x, x])
b, c = butter(2, a.hp / (sr / 2), 'high'); y = lfilter(b, c, y, axis=0)
b, c = low_shelf(sr, a.shelf_hz, a.shelf_db); y = lfilter(b, c, y, axis=0)
if a.presence_hz and a.presence_db:
    b, c = peaking(sr, a.presence_hz, a.presence_db); y = lfilter(b, c, y, axis=0)
y = y[N:2 * N]
tmp = '/tmp/_master_probe.wav'
wavfile.write(tmp, sr, (np.clip(y / max(1e-9, np.abs(y).max()) * 0.5, -1, 1) * 32767).astype(np.int16))
gain = 10 ** ((a.lufs - lufs(tmp)) / 20) * 0.5 / max(1e-9, np.abs(y).max())
y = np.tanh(y * gain / 0.95) * 0.95          # 大きく出たところだけやわらかく抑える（1周の中で完結する処理なので継ぎ目は崩れない）
wavfile.write(a.dst, sr, (y * 32767).astype(np.int16))
print('LUFS', round(lufs(a.dst), 1), 'peak', round(float(np.abs(y).max()), 3))
