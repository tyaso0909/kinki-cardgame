# victory_b.py — 勝利〜報酬画面の BGM「宝物庫の灯」を仕上げる（前奏つきループ）
#   前奏（勝利のファンファーレ、4小節）→ 本体16小節のループ。
#   1本の時間軸に [前奏][本体][本体][本体] と同じ音で並べ、前奏と2周目の本体を切り出す。
#   2周目は前の周の残響が頭に重なっているので、本体の終わり→頭が継ぎ目なくつながる。
#   前奏の最後の2小節は本体の最後の2小節と同じなので、前奏→本体の頭もほぼ同じ響きでつながる。
import numpy as np, subprocess, re
from synth import *
from explore_sketches import glass, flute, soft_pad
from victory_sketches import brass, timpani, cymbal, snare, harp, B_PROG, B_MEL

OUT = '/home/claude/work/bgm/'
BPM = 104; B = 60 / BPM; BAR = 4 * B; INTRO = 4; NB = 16
I = int(round(INTRO * BAR * SR)); N = int(round(NB * BAR * SR))

def build():
    tr = Track((INTRO + 3 * NB) * BAR + 8)
    cache = {}
    def c(key, fn):
        if key not in cache: cache[key] = fn()
        return cache[key]
    def b_bar(bar, t0):
        notes, root = B_PROG[bar]
        tr.add(c(('pad', bar), lambda: soft_pad(notes, BAR, 1800, 0.6, 1.4, 0.2)), t0, 0.12)
        tr.add(c(('s1', bar), lambda: sub(root - 12, B * 1.8, 0.01, 0.2)), t0, 0.16)
        tr.add(c(('s2', bar), lambda: sub(root - 12, B * 0.8, 0.01, 0.2)), t0 + 2.5 * B, 0.12)
        up = [notes[0] + 12, notes[1] + 12, notes[2] + 12, notes[0] + 24]
        seq = (up + up[::-1][1:] + [notes[1] + 12]) * 2
        for e in range(16):
            m = seq[e]
            tr.add(c(('hp', m), lambda: harp(m, 1.0)), t0 + e * B / 4, 0.09 if e % 4 == 0 else 0.06, pan=-0.3 + 0.6 * (e % 4) / 3)
        tr.add(c('k1', lambda: kick(0.7)), t0, 0.15); tr.add(c('k2', lambda: kick(0.5)), t0 + 2.5 * B, 0.11)
        tr.add(c('sn', lambda: snare(0.5)), t0 + B, 0.08); tr.add(c('sn', lambda: snare(0.5)), t0 + 3 * B, 0.08)
        for e in range(8): tr.add(c(('sh', e % 2), lambda: shaker(0.05)), t0 + e * B / 2, 0.05 if e % 2 else 0.03, pan=0.4)
        if bar in (0, 8): tr.add(c('cy', lambda: cymbal(2.2)), t0, 0.16)
        for i, (bb, m, l) in enumerate(B_MEL[bar]):
            tr.add(c(('gl', bar, i), lambda: glass(m, 2.2 + l * B * 0.3, 0.8)), t0 + bb * B, 0.24, 0.1)
            tr.add(c(('fl', bar, i), lambda: flute(m - 12, l * B, 0.005, 0.05)), t0 + bb * B + 0.01, 0.12 if bar >= 8 else 0.07, -0.2)
            if bar >= 8:
                tr.add(c(('br', bar, i), lambda: brass(m - 12, l * B, 0.8)), t0 + bb * B, 0.08, 0.0)
    # 前奏：鐘が駆け上がるきらめき → E の和音が開く → 本体の最後の2小節
    run = [64, 68, 71, 76, 80, 83, 88, 92]
    for i, m in enumerate(run): tr.add(glass(m, 2.4, 0.9), i * B / 4, 0.16, pan=-0.5 + i / 7)
    tr.add(cymbal(3.0, 2 * B), 0, 0.25)
    t1 = 2 * B
    tr.add(soft_pad([64, 68, 71, 76], BAR * 1.4, 2400, 0.05, 2.0, 0.2), t1, 0.18)
    for n in [64, 68, 71, 76]: tr.add(brass(n, B * 2.0, 1.0), t1, 0.10)
    tr.add(timpani(40, 1.0), t1, 0.5); tr.add(cymbal(3.0), t1, 0.25)
    for i, m in enumerate([83, 88, 92, 95]): tr.add(glass(m, 2.6, 0.7), t1 + B + i * B / 2, 0.13, pan=0.4 - i * 0.25)
    for i, m in enumerate([76, 80, 83, 88, 92, 88, 83, 80]): tr.add(harp(m, 1.2), BAR + 2 * B + i * B / 4, 0.08)
    for k in range(2): b_bar(14 + k, (2 + k) * BAR)
    for p in range(3):
        for bar in range(NB): b_bar(bar, (INTRO + p * NB + bar) * BAR)
    return tr.stereo()

def lufs(path):
    out = subprocess.run(['ffmpeg', '-i', path, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', out)[-1])

def main():
    from scipy.io import wavfile
    st = build()
    st = pingpong(st, B * 0.75, 0.3, 0.12)
    st = apply_reverb(st, 0.34, 3.0, 4200)
    intro = st[:, :I]
    loop = st[:, I + N: I + 2 * N]
    # 音量：本体の LUFS を -17 にそろえ、同じ倍率を前奏にもかける
    pk = np.abs(loop).max(); probe = '/tmp/_v_probe.wav'
    wavfile.write(probe, SR, (loop.T / pk * 0.5 * 32767).astype(np.int16))
    g = 10 ** ((-17 - lufs(probe)) / 20) * 0.5 / pk
    shape = lambda x: np.tanh(x * g / 0.95) * 0.95
    wavfile.write(OUT + 'victory_intro.wav', SR, (shape(intro).T * 32767).astype(np.int16))
    wavfile.write(OUT + 'victory_loop.wav', SR, (shape(loop).T * 32767).astype(np.int16))
    # 試聴用：前奏＋本体2周
    full = np.concatenate([shape(intro), shape(loop), shape(loop)], axis=1)
    wavfile.write(OUT + 'victory_x2.wav', SR, (full.T * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', OUT + 'victory_x2.wav', '-b:a', '192k', OUT + 'victory_x2.mp3'], check=True)
    print('intro samples', I, 'loop samples', N, 'peak', round(float(np.abs(full).max()), 3), 'LUFS loop', lufs(OUT + 'victory_loop.wav'))
    # つなぎ目の確認：前奏の最後→本体の頭、本体の最後→本体の頭（どちらも普段の1サンプルの変化と比べる）
    a = shape(st[:, I - 1: I + 1]); b = shape(loop)
    print('intro→loop', np.abs(shape(intro)[:, -1] - b[:, 0]).round(4), 'loop wrap', np.abs(b[:, -1] - b[:, 0]).round(4),
          'typical', np.abs(np.diff(b[:, :4000], axis=1)).mean(1).round(4))

if __name__ == '__main__':
    main()
