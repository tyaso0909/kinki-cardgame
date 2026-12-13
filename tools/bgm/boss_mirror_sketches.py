# boss_mirror_sketches.py — 最終ボス「鏡の主」の戦闘曲のすり合わせ用スケッチ2案（合唱・オルガン・管弦楽の壮大な最終決戦。旋律を鏡に映す）
#   A 鏡の玉座（C マイナー、120 BPM。金管が主題を吹き、弦がその「上下ひっくり返し」で応える。最後は主題と鏡像を同時に重ねる）
#   B 千の映し身（F# マイナー、150 BPM。合唱が主題を歌うと同時に鐘が同じ主題を後ろから鳴らす。左右に映し身が追いかけ、後半は半音上へ転調）
import numpy as np, subprocess, sys
from synth import *
from victory_sketches import brass, timpani, cymbal, snare
from elite_sketches import spicc, tremolo, legato, taiko, snare_roll
from boss_collector_sketches import choir, organ
from explore_sketches import glass
from boss_loop_sketches import riser

OUT = '/home/claude/work/bgm/'

def invert(ph, axis):
    return [(b, 2 * axis - m, l) for (b, m, l) in ph]

def retro(ph, span):
    return [(span - b - l, m, l) for (b, m, l) in reversed(ph)]

def render(name, tr, length, reverb=0.36, rev_s=3.4, tail=4.0):
    st = apply_reverb(tr.stereo(), reverb, rev_s, 4500)
    n = int((length + tail) * SR); st = st[:, :n]
    t = np.arange(n) / SR; g = np.clip((length + tail - t) / tail, 0, 1)
    st = st * np.where(t > length, g, 1)
    wav = OUT + name + '.wav'
    finish(st, wav, -17)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '192k', OUT + name + '.mp3'], check=True)
    print('done', name, round(n / SR, 1), 's')

# ---------------------------------------------------------------- A 鏡の玉座
def sketch_a():
    BPM = 120; B = 60 / BPM; E = B / 2; BAR = 4 * B; NB = 24; L = NB * BAR
    tr = Track(L + 6)
    # Cm → A♭ → Fm → G（2小節ずつ）、後半は Cm → E♭ → A♭ → G
    prog = [(36, [60, 63, 67]), (36, [60, 63, 67]), (32, [60, 63, 68]), (32, [60, 63, 68]),
            (29, [60, 65, 68]), (29, [60, 65, 68]), (31, [59, 62, 67]), (31, [59, 62, 67])] * 3
    # 主題（2小節＝8拍）。鏡の軸は G4(67)
    theme = [(0, 72, 1.5), (1.5, 75, 0.5), (2, 74, 1), (3, 72, 1), (4, 71, 1.5), (5.5, 72, 0.5), (6, 67, 2)]
    mirror = invert(theme, 67)                       # 上下ひっくり返し
    for bar in range(NB):
        t0 = bar * BAR; root, ch = prog[bar]
        sec = bar // 8
        # 8分の弦の刻みと、オルガンの足鍵盤
        for e in range(8): tr.add(spicc(root + 12 + (7 if e % 4 == 2 else 0), 0.16), t0 + e * E, 0.22 if e % 2 == 0 else 0.15, -0.15)
        if bar % 2 == 0: tr.add(organ(root, BAR * 2 * 0.98, (1, 0.7, 0.3, 0.2, 0.1), att=0.2), t0, 0.55, 0.0)
        tr.add(timpani(root + 12, 1.0), t0, 0.42); tr.add(timpani(root + 12, 0.6), t0 + 2.5 * B, 0.25)
        tr.add(taiko(0.9), t0, 0.25); tr.add(taiko(0.7), t0 + 2 * B, 0.2)
        tr.add(snare(0.7), t0 + B, 0.08); tr.add(snare(0.7), t0 + 3 * B, 0.10)
        if bar % 4 == 0: tr.add(choir([ch[0], ch[1], ch[2], ch[0] + 12], BAR * 3.9, 'a' if sec < 2 else 'o'), t0, 0.26 + 0.04 * sec)
        if bar % 2 == 0:
            if sec == 0 or sec == 2:                 # 金管の主題
                for (b, m, l) in theme: tr.add(brass(m - 12, l * B * 0.95, 1.0), t0 + b * B, 0.22, -0.2)
            if sec == 1 or sec == 2:                 # 弦の鏡像（後半は主題と同時に）
                for (b, m, l) in mirror: tr.add(legato(m, l * B * 0.95, 3600), t0 + b * B, 0.17, 0.25); tr.add(legato(m - 12, l * B * 0.95), t0 + b * B, 0.10, 0.25)
            if sec == 2:
                for (b, m, l) in theme: tr.add(glass(m + 12, 2.0, 0.6), t0 + b * B, 0.08, -0.35)
                for (b, m, l) in mirror: tr.add(glass(m + 12, 2.0, 0.6), t0 + b * B, 0.06, 0.35)
        if bar % 8 == 7: tr.add(snare_roll(BAR, 0.05, 1.0), t0, 0.16); tr.add(riser(BAR), t0, 0.25)
        if bar % 8 == 0 and bar > 0: tr.add(cymbal(3.0), t0, 0.22)
        if sec == 2 and bar % 2 == 1: tr.add(tremolo([ch[0] + 24, ch[2] + 24], BAR, 4500), t0, 0.06, 0.3)
    render('BM_A_kagami_no_gyokuza', tr, L)

# ---------------------------------------------------------------- B 千の映し身
def sketch_b():
    BPM = 150; B = 60 / BPM; E = B / 2; BAR = 4 * B; NB = 24; L = NB * BAR
    tr = Track(L + 6)
    base_prog = [(42, [54, 57, 61]), (38, [54, 57, 62]), (40, [52, 56, 59]), (37, [53, 56, 61])]   # F#m D E C#
    theme = [(0, 66, 1), (1, 69, 1), (2, 73, 1.5), (3.5, 71, 0.5), (4, 69, 1), (5, 68, 1), (6, 66, 2)]
    rtheme = retro(theme, 8)                         # 後ろから
    for bar in range(NB):
        t0 = bar * BAR
        up = 1 if bar >= 16 else 0                   # 後半は半音上へ
        root, ch = base_prog[(bar // 2) % 4]; root += up; ch = [c + up for c in ch]
        sec = bar // 8
        # オルガンの分散和音（16分）
        arp = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 12]
        for s in range(16): tr.add(organ(arp[s % 4] + 12 * (s // 8), E * 0.45, (0.7, 0.5, 0.3, 0.2, 0.0), att=0.005), t0 + s * E / 2, 0.30, -0.3 + 0.6 * (s % 4) / 3)
        for e in range(8): tr.add(spicc(root + (12 if e % 2 else 0), 0.14), t0 + e * E, 0.22, 0.0)
        for q in range(4): tr.add(kick(0.8), t0 + q * B, 0.18)
        tr.add(taiko(1.0), t0, 0.28); tr.add(taiko(0.7), t0 + 1.5 * B, 0.18); tr.add(taiko(0.8), t0 + 2.5 * B, 0.2)
        tr.add(snare(0.7), t0 + B, 0.09); tr.add(snare(0.7), t0 + 3 * B, 0.11)
        tr.add(timpani(root + 12, 0.9), t0, 0.3)
        if bar % 2 == 0 and bar >= 2:
            # 合唱が主題、鐘が同時に後ろから。左右の映し身が1拍遅れで追いかける
            for (b, m, l) in theme:
                tr.add(choir([m + up - 12, m + up], l * B * 0.95, 'a' if sec < 2 else 'o'), t0 + b * B, 0.24, 0.0)
                tr.add(brass(m + up - 12, l * B * 0.95, 1.0), t0 + b * B, 0.12 + 0.04 * sec, 0.0)
                tr.add(legato(m + up + 12, l * B * 0.9, 4000), t0 + (b + 1) * B, 0.06, -0.6)
                tr.add(legato(m + up + 12, l * B * 0.9, 4000), t0 + (b + 1.5) * B, 0.05, 0.6)
            for (b, m, l) in rtheme: tr.add(glass(m + up + 12, 2.0, 0.8), t0 + b * B, 0.12, 0.3)
        if bar == 15: tr.add(riser(BAR), t0, 0.4); tr.add(snare_roll(BAR, 0.05, 1.0), t0, 0.2)
        if bar % 8 == 0 and bar > 0:
            tr.add(cymbal(3.0), t0, 0.22)
            for n_ in ch: tr.add(brass(n_, BAR * 0.9, 1.2), t0, 0.07)
        if bar >= 16: tr.add(tremolo([ch[0] + 24, ch[1] + 24, ch[2] + 24], BAR, 4500), t0, 0.05, 0.3)
    render('BM_B_sen_no_utsushimi', tr, L)

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'ab'
    if 'a' in which: sketch_a()
    if 'b' in which: sketch_b()
