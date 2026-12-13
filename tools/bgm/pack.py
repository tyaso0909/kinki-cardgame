"""ループ用の WAV を、ゲームで使う MP3（audio/bgm/*.mp3）にまとめる。

  python3 pack.py battle_normal.wav ../../audio/bgm/battle.mp3
  python3 pack.py title_v2.wav      ../../audio/bgm/title.mp3

ファイルの形: [目印 2ms＋無音 0.25秒][ループの最後1秒][ループ本体][ループの最初0.5秒]
js/ui/bgm.js が目印の位置から loopStart を決め、loopSamples（下で表示する値）を TRACKS に書く。
"""
import sys, subprocess, numpy as np
from scipy.io import wavfile

src, dst = sys.argv[1], sys.argv[2]
sr, x = wavfile.read(src)
x = x.astype(np.float32) / 32767
if x.ndim == 1: x = np.stack([x, x], 1)
N = len(x)
mark = np.zeros((int(0.25 * sr), 2), np.float32); mark[:int(0.002 * sr)] = 0.9
y = np.concatenate([mark, x[N - sr:], x, x[:sr // 2]])
wavfile.write('/tmp/_pack.wav', sr, (np.clip(y, -1, 1) * 32767).astype(np.int16))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/_pack.wav', '-b:a', '128k', dst], check=True)
print('loopSamples', N, 'rate', sr)
