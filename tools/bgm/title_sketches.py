# title_sketches.py — タイトル／メインメニューBGMのすり合わせ用スケッチ3案（ゆったり・物悲しく不穏・旋律ははっきり）
import numpy as np, subprocess, sys
from synth import *

OUT = '/home/claude/work/bgm/'

# ---------------------------------------------------------------- 楽器（タイトル用に追加）
def epiano(m, dur, bright=1.0):
    """FMの電子ピアノ風。打鍵の明るさがすぐ落ちる。"""
    n = int((dur + 1.8) * SR); t = np.arange(n) / SR; f = mtof(m)
    idx = (1.6 * bright) * np.exp(-t / 0.35) + 0.15
    x = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    x += 0.25 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / 0.4)
    amp = np.exp(-t / 1.4) * np.minimum(1, t / 0.004)
    rel = np.ones(n); i = int(dur * SR); rel[i:] = np.exp(-(t[i:] - dur) / 0.25)
    return x * amp * rel * 0.5

def mbox(m, dur=2.2):
    """オルゴール風：澄んだ基音＋少し金属的な倍音、短いアタック。"""
    n = int(dur * SR); t = np.arange(n) / SR; f = mtof(m)
    x = (np.sin(2 * np.pi * f * t) * np.exp(-t / 0.9)
         + 0.35 * np.sin(2 * np.pi * f * 3.0 * t) * np.exp(-t / 0.25)
         + 0.12 * np.sin(2 * np.pi * f * 4.17 * t) * np.exp(-t / 0.12))
    x[:40] *= np.linspace(0, 1, 40)
    return x * 0.5

def choir(ms, dur, a=1.5, r=2.0):
    """合唱風のパッド：ノコギリ波を「あー」の母音（フォルマント）で絞る。"""
    n = int((dur + r) * SR); t = np.arange(n) / SR
    src = np.zeros(n)
    for m in ms:
        for d in (-9, 0, 8):
            f = mtof(m) * 2 ** (d / 1200) * (1 + 0.003 * np.sin(2 * np.pi * (4.8 + d * 0.03) * t + d))
            ph = 2 * np.pi * np.cumsum(f) / SR
            k = np.arange(1, 30)[:, None]
            src += (np.sin(k * ph[None, :]) / k).sum(0)
    src /= (len(ms) * 3) ** 0.5
    x = bandpass(src, 600, 900) * 1.0 + bandpass(src, 1000, 1250) * 0.55 + bandpass(src, 2400, 2800) * 0.2
    x = lowpass(x, 3200, 2)
    return x * env_adsr(n, a, 0.6, 0.85, r, dur) * 1.6

def drone(m, dur, cutoff=320):
    n = int(dur * SR); t = np.arange(n) / SR
    x = osc(mtof(m), n, 'saw', -6) + osc(mtof(m), n, 'saw', 6) + 0.6 * osc(mtof(m) / 2, n, 'sine', 0)
    x = sweep_lowpass(x, cutoff * 0.7, cutoff * 1.3, 32)
    x *= 0.8 + 0.2 * np.sin(2 * np.pi * 0.11 * t)
    fade = np.minimum(1, np.minimum(t / 2.0, (dur - t) / 2.0).clip(0))
    return x * fade * 0.35

def boom():
    n = int(3.5 * SR); t = np.arange(n) / SR
    f = 34 + 30 * np.exp(-t / 0.08)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 1.1)
    x += lowpass(rng.standard_normal(n), 180, 2) * np.exp(-t / 0.3) * 0.6
    return x

def wind(dur):
    n = int(dur * SR); t = np.arange(n) / SR
    x = bandpass(rng.standard_normal(n), 350, 1300)
    x *= 0.5 + 0.5 * np.sin(2 * np.pi * 0.07 * t) ** 2
    fade = np.minimum(1, np.minimum(t / 3.0, (dur - t) / 3.0).clip(0))
    return x * fade * 0.25

def lead(m, dur, vib=0.005):
    n = int((dur + 1.0) * SR); t = np.arange(n) / SR
    f = mtof(m) * (1 + vib * np.sin(2 * np.pi * 5.0 * t) * np.minimum(1, t / 0.5))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * 0.75 + 0.22 * np.sin(2 * ph) + 0.1 * np.sin(3 * ph) + 0.05 * np.sin(5 * ph)
    x *= env_adsr(n, 0.07, 0.5, 0.75, 0.9, dur)
    return lowpass(x, 3500, 1)

def render(name, tr, length, reverb=0.4, rev_s=3.8, delay=None):
    st = tr.stereo()
    if delay: st = pingpong(st, *delay)
    st = apply_reverb(st, reverb, rev_s, 3600)
    n = int((length + 3.5) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + 3.5 - t) / 3.5, 0, 1); g = np.minimum(g, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -18)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name)

def play_mel(tr, mel, t0, beat, inst, gain, pan=0.0, transpose=0):
    for (b, m, l) in mel:
        tr.add(inst(m + transpose, l * beat), t0 + b * beat, gain, pan)

# ---------------------------------------------------------------- A 忘れられた祈り（Aマイナー、70 BPM、電子ピアノ＋弦＋はっきりした旋律）
def sketch_a():
    BPM = 70; B = 60 / BPM; BAR = 4 * B; NB = 8; L = NB * BAR
    tr = Track(L + 4)
    chords = [([57, 60, 64], 45), ([53, 57, 60], 41), ([50, 53, 57], 38), ([52, 56, 59], 40),
              ([57, 60, 64], 45), ([53, 57, 60], 41), None, ([57, 60, 64], 45)]
    half = {6: [([50, 53, 57], 38), ([52, 56, 59], 40)]}
    mel = [[(0, 76, 1.5), (1.5, 74, .5), (2, 72, 1), (3, 71, 1)],
           [(0, 69, 3), (3, 72, 1)],
           [(0, 74, 1.5), (1.5, 76, .5), (2, 77, 1), (3, 76, 1)],
           [(0, 71, 2), (2, 68, 2)],
           [(0, 76, 1.5), (1.5, 74, .5), (2, 72, 1), (3, 76, 1)],
           [(0, 81, 2), (2, 79, 1), (3, 77, 1)],
           [(0, 77, 1), (1, 76, 1), (2, 74, 1), (3, 71, 1)],
           [(0, 69, 4)]]
    tr.add(drone(33, L + 2), 0, 0.5)
    tr.add(wind(L + 2), 0, 0.3, pan=-0.2)
    for bar in range(NB):
        t0 = bar * BAR
        parts = half.get(bar) or [chords[bar]] * 1
        span = BAR / len(parts)
        for pi, (notes, root) in enumerate(parts):
            ts = t0 + pi * span
            tr.add(pad([n for n in notes] + [notes[0] + 12], span, cutoff=1500, a=0.8, r=1.8, voices=3, spread=10), ts, 0.12)
            # 8分の分散和音（ルート・5度・10度…）
            seq = [root, root + 7, notes[1] + 12, notes[2] + 12, notes[0] + 24, notes[2] + 12, notes[1] + 12, root + 7]
            for e in range(int(8 / len(parts))):
                tr.add(epiano(seq[e], B / 2 * 0.9, 0.8), ts + e * B / 2, 0.16 * (1 if e % 2 == 0 else 0.75), pan=0.25 if e % 2 else -0.25)
        play_mel(tr, mel[bar], t0, B, lead, 0.22, 0.05, 12)
        if bar in (0, 4): tr.add(boom(), t0, 0.45)
    render('T_A_wasurerareta_inori', tr, L, 0.42, 3.8, (B * 0.75, 0.3, 0.15))

# ---------------------------------------------------------------- B 沈む聖堂（Dの持続低音の上で和音が移ろう、合唱＋オルゴールの旋律）
def sketch_b():
    BPM = 72; B = 60 / BPM; BAR = 4 * B; NB = 8; L = NB * BAR
    tr = Track(L + 4)
    chords = [[62, 65, 69], [58, 62, 65], [55, 58, 62], [57, 61, 64]]    # Dm, B♭/D, Gm/D, A/D（低音はずっとD）
    mel = [[(0, 81, 1), (1, 77, 1), (2, 74, 1), (3, 76, 1), (4, 77, 2), (6, 76, 1), (7, 74, 1)],
           [(0, 77, 1), (1, 74, 1), (2, 70, 1), (3, 72, 1), (4, 74, 3)],
           [(0, 79, 1), (1, 82, 1), (2, 81, 1), (3, 79, 1), (4, 77, 2), (6, 76, 1), (7, 74, 1)],
           [(0, 73, 2), (2, 76, 2), (4, 69, 4)]]
    tr.add(drone(26, L + 2, 260), 0, 0.45)              # D の持続低音
    for i in range(4):
        t0 = i * 2 * BAR
        tr.add(choir(chords[i], 2 * BAR, a=1.6, r=2.2), t0, 0.19)
        play_mel(tr, mel[i], t0, B, lambda m, d: mbox(m, 2.4), 0.55, 0.1, 0)
        play_mel(tr, mel[i], t0 + B * 0.02, B, lambda m, d: lead(m - 12, d, 0.003), 0.11, -0.1, 0)   # 下で薄く重ねる
        for bb in range(2):                               # 心臓の鼓動のような低い二つ打ち
            tb = t0 + bb * BAR
            tr.add(kick(0.6), tb, 0.22); tr.add(kick(0.45), tb + 0.42 * B, 0.14)
    tr.add(wind(L + 2), 0, 0.22, pan=0.3)
    render('T_B_shizumu_seidou', tr, L, 0.48, 4.5, (B * 1.0, 0.35, 0.18))

# ---------------------------------------------------------------- C 封印の子守歌（3拍子・66 BPM、半音ずつ下がる低音、オルゴールの旋律）
def sketch_c():
    BPM = 66; B = 60 / BPM; BAR = 3 * B
    prog = [([57, 60, 64], 45), ([56, 59, 64], 44), ([55, 60, 64], 43), ([54, 57, 62], 42), ([53, 57, 60, 64], 41), ([52, 56, 59, 62], 40)]
    m1 = [[(0, 76, 2), (2, 72, 1)], [(0, 71, 1), (1, 72, 1), (2, 71, 1)], [(0, 72, 2), (2, 67, 1)],
          [(0, 69, 1), (1, 72, 1), (2, 74, 1)], [(0, 77, 2), (2, 76, 1)], [(0, 74, 1), (1, 71, 1), (2, 68, 1)]]
    m2 = [[(0, 81, 2), (2, 76, 1)], [(0, 83, 1), (1, 84, 1), (2, 83, 1)], [(0, 84, 2), (2, 79, 1)],
          [(0, 81, 1), (1, 84, 1), (2, 86, 1)], [(0, 89, 2), (2, 88, 1)], [(0, 86, 1), (1, 83, 1), (2, 80, 1)]]
    NB = 13; L = NB * BAR
    tr = Track(L + 4)
    tr.add(drone(33, L + 2, 240), 0, 0.4)
    tr.add(wind(L + 2), 0, 0.3)
    for bar in range(NB):
        t0 = bar * BAR
        if bar == 12:
            tr.add(epiano(33, 2 * B, 0.6), t0, 0.3); tr.add(mbox(81, 3.0), t0, 0.32)
            tr.add(pad([57, 60, 64], 2 * B, cutoff=1200, a=0.6, r=2.5), t0, 0.1)
            break
        notes, root = prog[bar % 6]
        tr.add(epiano(root, B * 0.95, 0.6), t0, 0.3)                    # 1拍目：低音
        for b in (1, 2):                                                # 2・3拍目：和音（ゆれるように少しずらす）
            for j, n in enumerate(notes):
                tr.add(epiano(n, B * 0.8, 0.5), t0 + b * B + j * 0.012, 0.07, pan=0.3 if b == 2 else -0.3)
        mel = (m1 if bar < 6 else m2)[bar % 6]
        play_mel(tr, mel, t0, B, lambda m, d: mbox(m, 2.6), 0.34 if bar < 6 else 0.26, 0.12, 0)
        if bar >= 6:
            play_mel(tr, m1[bar % 6], t0, B, lambda m, d: lead(m, d, 0.004), 0.1, -0.15, 0)   # 後半は前半の旋律が下で重なる
    render('T_C_fuuin_no_komoriuta', tr, L, 0.45, 4.0, (B * 0.5, 0.3, 0.12))

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'abc'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
    if 'c' in which: sketch_c()
