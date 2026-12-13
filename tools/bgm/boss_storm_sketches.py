# boss_storm_sketches.py — ボス「ストームの魔術師」の戦闘曲のすり合わせ用スケッチ2案（嵐が渦巻く、速くて激しい。オーケストラ寄り）
#   A 嵐の詠唱（B マイナー、150 BPM。駆け回る弦の16分、合唱の短い詠唱、雷鳴と風、金管の旋律）
#   B 雷雲の螺旋（E マイナー、160 BPM。シンセの低音で押し、弦の分散和音が螺旋状に駆け上がる。8小節ごとに「嵐が来る」溜めから落雷）
import numpy as np, subprocess, sys
from synth import *
from victory_sketches import brass, timpani, cymbal, snare
from elite_sketches import spicc, tremolo, legato, taiko, snare_roll
from boss_collector_sketches import choir
from boss_loop_sketches import sbass, riser

OUT = '/home/claude/work/bgm/'

def thunder(dur=4.0, g=1.0, seed=0):
    """雷鳴：はじける音のあと、不規則にうなる低い響き。"""
    r = np.random.default_rng(seed)
    n = int(dur * SR); t = np.arange(n) / SR
    crack = highpass(r.standard_normal(n), 1500, 2) * np.exp(-t / 0.05)
    env = np.exp(-t / (dur / 3.0)) * (0.6 + 0.4 * np.abs(np.sin(2 * np.pi * r.uniform(1.5, 3) * t + r.uniform(0, 3))))
    rumble = lowpass(r.standard_normal(n), 180, 2) * env * 3.0 + bandpass(r.standard_normal(n), 150, 700) * env * 0.8
    return (crack * 0.6 + rumble) * g * 0.4

def wind(dur, seed=0):
    """風：帯域がゆっくり動くノイズ。"""
    r = np.random.default_rng(seed)
    n = int(dur * SR); t = np.arange(n) / SR
    x = r.standard_normal(n)
    a = bandpass(x, 400, 1200); b = bandpass(x, 1200, 3500)
    k = 0.5 + 0.5 * np.sin(2 * np.pi * 0.17 * t + 1.0)
    y = a * (1 - k) + b * k
    fade = np.minimum(1, np.minimum(t / 2.0, (dur - t) / 2.0).clip(0))
    return y * (0.6 + 0.4 * np.sin(2 * np.pi * 0.11 * t) ** 2) * fade * 0.25

def chant(ms, dur=0.25, vowel='a'):
    """合唱の短い詠唱（スタッカート）。"""
    return choir(ms, dur, vowel)[: int((dur + 0.35) * SR)] * np.exp(-np.arange(int((dur + 0.35) * SR)) / SR / 0.2) * 1.6

def zap(g=1.0, seed=0):
    """電気のはじける音（連鎖する稲妻）。"""
    r = np.random.default_rng(seed)
    n = int(0.35 * SR); t = np.arange(n) / SR
    x = np.sign(np.sin(2 * np.pi * (900 + 2500 * r.random()) * t * (1 + 3 * t))) * (r.random(n) > 0.7)
    x = bandpass(x.astype(float), 1500, 8000) * np.exp(-t / 0.08)
    return x * g * 0.25

def render(name, tr, length, reverb=0.3, rev_s=2.6, tail=3.5):
    st = apply_reverb(tr.stereo(), reverb, rev_s, 4500)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -17)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name, round(n / SR, 1), 's')

# ---------------------------------------------------------------- A 嵐の詠唱
def sketch_a():
    BPM = 150; B = 60 / BPM; S = B / 4; BAR = 4 * B; NB = 24; L = NB * BAR
    tr = Track(L + 6)
    prog = [(47, [59, 62, 66]), (43, [59, 62, 67]), (45, [57, 61, 64]), (42, [58, 61, 66])] * 6        # Bm G A F#
    # 弦の16分：音階を駆け上がって下りる
    run = [0, 2, 3, 5, 7, 5, 3, 2, 0, 2, 3, 5, 7, 8, 7, 5]
    scale = [0, 2, 3, 5, 7, 8, 10, 12]
    mel = {8: [(0, 71, 3), (3, 74, 1)], 9: [(0, 73, 2), (2, 71, 1), (3, 69, 1)], 10: [(0, 69, 3), (3, 73, 1)], 11: [(0, 70, 4)],
           12: [(0, 71, 1), (1, 74, 1), (2, 78, 2)], 13: [(0, 79, 2), (2, 78, 1), (3, 76, 1)], 14: [(0, 76, 2), (2, 73, 2)], 15: [(0, 78, 4)],
           16: [(0, 83, 3), (3, 81, 1)], 17: [(0, 79, 2), (2, 78, 2)], 18: [(0, 76, 2), (2, 73, 1), (3, 76, 1)], 19: [(0, 78, 4)],
           20: [(0, 71, 1), (1, 74, 1), (2, 78, 1), (3, 83, 1)], 21: [(0, 86, 3), (3, 83, 1)], 22: [(0, 81, 2), (2, 85, 2)], 23: [(0, 82, 4)]}
    tr.add(wind(L + 2, 3), 0, 0.9, pan=0.0)
    for bar in range(NB):
        t0 = bar * BAR; root, ch = prog[bar]
        for s in range(16):
            m = ch[0] + 12 + run[s] if True else 0
            tr.add(spicc(m, 0.09, 1.1), t0 + s * S, 0.13 if s % 4 == 0 else 0.09, -0.3 if (s // 4) % 2 == 0 else 0.3)
        for e in range(8): tr.add(spicc(root - 12 + (12 if e % 2 else 0), 0.12), t0 + e * 2 * S, 0.22, 0.0)
        tr.add(timpani(root, 1.0), t0, 0.40); tr.add(timpani(root + 7, 0.7), t0 + 2 * B, 0.28)
        if bar >= 4:
            tr.add(taiko(0.8), t0, 0.22); tr.add(taiko(0.6), t0 + 1.5 * B, 0.16); tr.add(taiko(0.7), t0 + 2.5 * B, 0.18)
            tr.add(snare(0.6), t0 + B, 0.07); tr.add(snare(0.6), t0 + 3 * B, 0.09)
        # 合唱の詠唱：「アッ・アッ・・アー」
        if bar >= 4:
            for (pos, l) in [(0, 0.2), (0.75, 0.2), (2.0, 0.6)]:
                tr.add(chant([ch[0] + 12, ch[2] + 12], l, 'a' if bar % 2 == 0 else 'o'), t0 + pos * B, 0.30, 0.0)
        if bar % 4 == 3: tr.add(snare_roll(BAR * 0.5, 0.05, 0.9), t0 + 2 * B, 0.16)
        if bar % 8 == 0 and bar > 0:
            tr.add(thunder(4.0, 1.0, seed=bar), t0 - 0.05, 0.55); tr.add(cymbal(2.2), t0, 0.18)
        for (b, m, l) in mel.get(bar, []):
            tr.add(brass(m - 12, l * B * 0.95, 1.0), t0 + b * B, 0.22, -0.05)
            tr.add(legato(m, l * B * 0.95, 3800), t0 + b * B, 0.15, 0.2)
        if bar >= 16 and bar % 2 == 0: tr.add(tremolo([ch[0] + 24, ch[1] + 24, ch[2] + 24], BAR * 2, 4500), t0, 0.06, 0.25)
    render('BS_A_arashi_no_eishou', tr, L, 0.3, 2.6)

# ---------------------------------------------------------------- B 雷雲の螺旋
def sketch_b():
    BPM = 160; B = 60 / BPM; S = B / 4; BAR = 4 * B; NB = 24; L = NB * BAR
    tr = Track(L + 6)
    prog = [(40, [52, 55, 59]), (40, [52, 55, 59]), (36, [52, 55, 60]), (38, [50, 54, 57]),
            (40, [52, 55, 59]), (35, [51, 54, 59]), (36, [52, 55, 60]), (35, [51, 54, 57])] * 3
    mel = {4: [(0, 76, 2), (2, 79, 2)], 5: [(0, 78, 3), (3, 76, 1)], 6: [(0, 72, 2), (2, 74, 2)], 7: [(0, 75, 4)],
           12: [(0, 76, 1), (1, 79, 1), (2, 83, 2)], 13: [(0, 81, 3), (3, 79, 1)], 14: [(0, 84, 2), (2, 83, 2)], 15: [(0, 82, 4)],
           20: [(0, 88, 2), (2, 86, 2)], 21: [(0, 83, 3), (3, 86, 1)], 22: [(0, 84, 2), (2, 81, 2)], 23: [(0, 83, 4)]}
    tr.add(wind(L + 2, 7), 0, 0.7)
    for bar in range(NB):
        t0 = bar * BAR; root, ch = prog[bar]
        ph = bar % 8
        # 螺旋：分散和音が小節ごとに1段ずつ高く始まる（8小節で一回り）
        arp = [ch[0], ch[1], ch[2], ch[0] + 12]
        for s in range(16):
            m = arp[s % 4] + 12 + 12 * ((s // 4 + ph) // 4 % 2)
            tr.add(spicc(m + (ph % 4), 0.08, 1.2), t0 + s * S, 0.11, (-0.4 + 0.8 * (s % 8) / 7))
        # シンセの低音（8分の連打）
        for e in range(8): tr.add(sbass(root - 12, S * 1.7, 900 + 80 * ph), t0 + e * 2 * S, 0.24)
        for q in range(4): tr.add(kick(0.9), t0 + q * B, 0.26)
        tr.add(snare(0.7), t0 + B, 0.10); tr.add(snare(0.7), t0 + 3 * B, 0.12)
        for e in range(8): tr.add(hat(0.03), t0 + e * 2 * S + S, 0.05, pan=0.35)
        tr.add(timpani(root + 12, 0.9), t0, 0.30)
        if ph % 2 == 1: tr.add(zap(1.0, seed=bar), t0 + 3.5 * B, 0.35, pan=0.6 if bar % 4 == 1 else -0.6)
        # 「嵐が来る」：8小節目で溜めて、次の頭で落雷
        if ph == 7:
            tr.add(riser(BAR), t0, 0.45); tr.add(snare_roll(BAR, 0.05, 1.0), t0, 0.2)
            tr.add(choir([ch[0] + 12, ch[1] + 12, ch[2] + 12], BAR * 0.95, 'o'), t0, 0.3)
        if ph == 0 and bar > 0:
            tr.add(thunder(4.0, 1.0, seed=bar + 50), t0 - 0.03, 0.6); tr.add(cymbal(2.5), t0, 0.22)
            for n_ in [root, root + 7, root + 12, root + 15]: tr.add(brass(n_ + 12, B * 1.5, 1.2), t0, 0.08)
        for (b, m, l) in mel.get(bar, []):
            tr.add(brass(m - 12, l * B * 0.95, 1.0), t0 + b * B, 0.20, 0.0)
            tr.add(choir([m], l * B * 0.95, 'a'), t0 + b * B, 0.20, 0.0)
    render('BS_B_raiun_no_rasen', tr, L, 0.28, 2.4)

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
