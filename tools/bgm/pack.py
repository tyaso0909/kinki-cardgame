"""ループ用の WAV を、ゲームで使う MP3（audio/bgm/*.mp3）にまとめる。

  python3 pack.py battle_normal.wav ../../audio/bgm/battle.mp3
  python3 pack.py title_v2.wav      ../../audio/bgm/title.mp3

  python3 pack.py victory_loop.wav ../../audio/bgm/victory.mp3 victory_intro.wav   （前奏つき）
  python3 pack.py D_B_kinki_no_kuchi.wav ../../audio/bgm/defeat.mp3 --once         （一度だけ鳴る曲）

ファイルの形: [目印 2ms＋無音 0.25秒][ループの最後1秒][ループ本体][ループの最初0.5秒]
前奏つき:     [目印 2ms＋無音 0.25秒][前奏][ループ本体][ループの最初0.5秒]
一度だけ:     [目印 2ms＋無音 0.25秒][曲]
js/ui/bgm.js が目印の位置から loopStart を決める。loopSamples（と introSamples）を TRACKS に書く。
"""
import sys, subprocess, numpy as np
from scipy.io import wavfile

def load(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float32) / 32767
    if x.ndim == 1: x = np.stack([x, x], 1)
    return sr, x

src, dst = sys.argv[1], sys.argv[2]
sr, x = load(src)
N = len(x)
mark = np.zeros((int(0.25 * sr), 2), np.float32); mark[:int(0.002 * sr)] = 0.9
if len(sys.argv) > 3 and sys.argv[3] == '--once':
    y = np.concatenate([mark, x])
elif len(sys.argv) > 3:
    _, intro = load(sys.argv[3])
    y = np.concatenate([mark, intro, x, x[:sr // 2]])
    print('introSamples', len(intro))
else:
    y = np.concatenate([mark, x[N - sr:], x, x[:sr // 2]])
wavfile.write('/tmp/_pack.wav', sr, (np.clip(y, -1, 1) * 32767).astype(np.int16))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/_pack.wav', '-b:a', '128k', dst], check=True)
print('loopSamples', N, 'rate', sr)
