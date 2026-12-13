# battle_a.py — 通常戦闘BGM「静かな駆動」本番版（案Aを発展）。Dマイナー、138 BPM、48小節（約84秒）のループ。
# 継ぎ目なくループさせるため、曲を2回続けて鳴らし、2回目だけを切り出す（1回目の残響・ディレイが頭に乗る＝ループ時と同じ）。
import numpy as np, subprocess, functools
from synth import *

BPM = 138
BEAT = 60 / BPM
S16 = BEAT / 4
BAR = 4 * BEAT
BARS = 48
LEN = BARS * BAR

# ---------------------------------------------------------------- 和音（ボイシング5音, ベース音）
DM9   = ([50, 57, 60, 64, 65], 38)   # Dm9
BBM7  = ([46, 53, 57, 62, 65], 34)   # B♭maj7(9)
FM7   = ([53, 57, 60, 64, 67], 41)   # Fmaj7(9)
CSUS  = ([48, 55, 62, 64, 67], 36)   # Csus2(add E)
GM9   = ([43, 50, 53, 57, 58], 31)   # Gm9（G D F A B♭）
ASUS  = ([45, 52, 57, 62, 64], 33)   # Asus4
A7    = ([45, 52, 55, 61, 64], 33)   # A7（Dへ戻る一瞬の緊張）
DMSUS = ([50, 57, 62, 64, 69], 38)   # Dm(add9)の開いた形

P1 = [DM9, BBM7, FM7, CSUS]                       # 主題（2小節ずつ）
P2 = [GM9, BBM7, FM7, ASUS]                       # 展開
P3 = [BBM7, CSUS, DMSUS, DMSUS]                   # 静かな間（ブレイク）

# 各8小節の区間: (和音進行, 設定)
SECTIONS = [
    (P1, dict(arp=1, bright=(1300, 1900), kick='bar', hat=True, shaker=False, mel=None, bell=False)),   # 1 導入
    (P1, dict(arp=1, bright=(1900, 2600), kick='bar', hat=True, shaker=True,  mel=None, bell=True)),    # 2 主題
    (P2, dict(arp=2, bright=(2000, 2600), kick='half', hat=True, shaker=True, mel='B', bell=False)),    # 3 展開
    (P1, dict(arp=1, bright=(2300, 2900), kick='bar', hat=True, shaker=True,  mel='A', bell=False)),    # 4 主題＋旋律
    (P3, dict(arp=3, bright=(1100, 1500), kick=None, hat=False, shaker=True,  mel=None, bell=True)),    # 5 静かな間
    (P1, dict(arp=1, bright=(2000, 1400), kick='bar', hat=True, shaker='fade', mel='A2', bell=False)),  # 6 戻り（最後は導入の明るさへ）
]

ARP = {
    1: [0, 2, 4, 3, 1, 4, 2, 3, 0, 2, 4, 3, 1, 3, 2, 4],
    2: [0, 1, 2, 4, 2, 1, 3, 4, 0, 1, 2, 4, 3, 2, 1, 3],
    3: [0, 2, 4, 2, 1, 3, 4, 3, 0, 2, 4, 2, 1, 3, 4, 3],
}

# 旋律（2小節ごと, (拍, MIDI, 長さ拍)）。ゆったりした長い音だけで、考えごとの邪魔をしない
MEL = {
    'A':  [[(0, 69, 3), (3, 65, 1), (4, 64, 2), (6, 62, 2)],          # Dm9
           [(0, 65, 2), (2, 69, 2), (4, 70, 3), (7, 69, 1)],          # B♭
           [(0, 72, 3), (3, 69, 1), (4, 67, 4)],                       # F
           [(0, 64, 2), (2, 67, 2), (4, 69, 4)]],                      # C
    'A2': [[(0, 69, 3), (3, 65, 1), (4, 64, 2), (6, 62, 2)],
           [(0, 65, 2), (2, 69, 2), (4, 70, 4)],
           [(0, 69, 4), (4, 67, 4)],
           [(0, 64, 8)]],
    'B':  [[(0, 62, 2), (2, 65, 2), (4, 69, 4)],                       # Gm9
           [(0, 70, 3), (3, 69, 1), (4, 65, 4)],                       # B♭
           [(0, 67, 2), (2, 69, 2), (4, 72, 4)],                       # F
           [(0, 69, 4), (4, 67, 2), (6, 64, 2)]],                      # Asus → A
}

@functools.lru_cache(maxsize=None)
def pluck_c(m, bright, decay, wave):
    return pluck(m, S16 * 0.8, bright, decay, wave)

def lead(m, beats):
    dur = beats * BEAT
    n = int((dur + 0.8) * SR); t = np.arange(n) / SR
    f = mtof(m) * (1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / 0.6))   # 遅れてかかる軽いビブラート
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * 0.7 + 0.3 * np.sin(2 * ph) * 0.4 + 0.15 * np.sin(3 * ph) * 0.3
    x = x * env_adsr(n, 0.08, 0.4, 0.7, 0.7, dur)
    return lowpass(x, 3000, 1)

def build():
    tr = Track(LEN * 2)
    pads = {}
    for rep in range(2):                      # 2回ぶん並べる
        base = rep * LEN
        for si, (prog, cfg) in enumerate(SECTIONS):
            for lb in range(8):
                bar = si * 8 + lb
                t0 = base + bar * BAR
                notes, root = prog[(lb // 2) % 4]
                # 区間3の最後の2小節：Asus → A7 に解決してから主題へ戻る
                if cfg.get('mel') == 'B' and lb == 7: notes, root = A7
                b0, b1 = cfg['bright']
                bright = int(b0 + (b1 - b0) * lb / 7)
                if lb % 2 == 0:
                    key = (tuple(notes), si == 4)
                    if key not in pads:
                        pads[key] = pad([n - 12 for n in notes[:3]] + notes[1:3], 2 * BAR,
                                        cutoff=1300 if si == 4 else 1000, a=0.9, r=1.6)
                    tr.add(pads[key], t0, 0.19 if si == 4 else 0.16)
                    tr.add(sub(root, 2 * BAR - 0.05, a=0.08, r=0.3), t0, 0.32 if si != 4 else 0.24)
                # アルペジオ
                shape = ARP[cfg['arp']]
                for k in range(16):
                    m = notes[shape[k]] + 12
                    acc = 1.0 if k % 4 == 0 else 0.72
                    g = 0.085 * acc * (0.8 if si == 4 else 1.0)
                    tr.add(pluck_c(m, bright // 50 * 50, 0.16, 'saw'), t0 + k * S16, g, pan=(-0.35 if k % 2 else 0.35))
                # 打楽器
                if cfg['kick'] == 'bar':
                    tr.add(kick(0.8), t0, 0.32)
                elif cfg['kick'] == 'half':
                    tr.add(kick(0.8), t0, 0.30); tr.add(kick(0.55), t0 + 2 * BEAT, 0.18)
                if cfg['hat']:
                    for b in range(4):
                        tr.add(hat(0.03, 9000), t0 + (b + 0.5) * BEAT, 0.05, pan=0.2)
                sh = cfg['shaker']
                if sh:
                    lvl = 1.0 if sh is True else max(0.0, 1 - lb / 6)
                    for k in range(16):
                        tr.add(shaker(0.04), t0 + k * S16, 0.035 * lvl * (1.0 if k % 2 else 0.6), pan=-0.25)
                # 旋律
                mel = cfg['mel']
                if mel and lb % 2 == 0:
                    for (b, m, l) in MEL[mel][(lb // 2) % 4]:
                        tr.add(lead(m + 12, l), t0 + b * BEAT, 0.075, pan=0.05)
                # 鐘（主題区間と静かな間で、2小節に一度だけ遠くに）
                if cfg['bell'] and lb % 2 == 1:
                    tr.add(bell(notes[4] + 12, 2.6), t0 + 2 * BEAT, 0.07, pan=-0.3 if lb % 4 == 1 else 0.3)
    return tr

def main():
    tr = build()
    st = tr.stereo()
    st = pingpong(st, BEAT * 0.75, 0.35, 0.22)
    st = apply_reverb(st, 0.28, 2.6)
    n0 = int(round(LEN * SR)); loop = st[:, n0: 2 * n0]       # 2回目を1周ぶん切り出す
    finish(loop, '/home/claude/work/bgm/battle_normal.wav', -17)
    out = '/home/claude/work/bgm/'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', out + 'battle_normal.wav', '-b:a', '192k', out + 'battle_normal.mp3'], check=True)
    # 試聴用：継ぎ目確認のため2周ぶん
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-stream_loop', '1', '-i', out + 'battle_normal.wav', '-b:a', '192k', out + 'battle_normal_x2.mp3'], check=True)
    print('loop seconds', loop.shape[1] / SR)

main()
