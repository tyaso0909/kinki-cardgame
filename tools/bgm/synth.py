# synth.py — 禁域 BGM 試作用の小さなシンセ（numpy）。あとで Web Audio に移せる素朴な部品だけで作る。
import numpy as np
from scipy.signal import butter, lfilter, fftconvolve

SR = 44100
rng = np.random.default_rng(7)

def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)

def env_adsr(n, a, d, s, r, hold):
    """n samples total; hold = seconds before release starts."""
    t = np.arange(n) / SR
    e = np.empty(n)
    a = max(a, 1e-4); d = max(d, 1e-4); r = max(r, 1e-4)
    e[:] = s
    m = t < a; e[m] = t[m] / a
    m = (t >= a) & (t < a + d); e[m] = 1 - (1 - s) * (t[m] - a) / d
    # level at release start
    if hold < a: lv = hold / a
    elif hold < a + d: lv = 1 - (1 - s) * (hold - a) / d
    else: lv = s
    m = t >= hold; e[m] = lv * np.exp(-(t[m] - hold) / (r / 4.6))
    return e

def osc(freq, n, wave='saw', detune_cents=0.0, phase=None):
    f = freq * 2 ** (detune_cents / 1200)
    t = np.arange(n) / SR
    ph = rng.random() if phase is None else phase
    if wave == 'sine':
        return np.sin(2 * np.pi * (f * t + ph))
    if wave == 'tri':
        out = np.zeros(n); k = 1
        while k * f < SR / 2.2 and k < 40:
            out += ((-1) ** ((k - 1) // 2)) / (k * k) * np.sin(2 * np.pi * k * (f * t + ph)); k += 2
        return out * 8 / np.pi ** 2
    if wave == 'square':
        out = np.zeros(n); k = 1
        while k * f < SR / 2.2 and k < 60:
            out += np.sin(2 * np.pi * k * (f * t + ph)) / k; k += 2
        return out * 4 / np.pi
    # saw
    out = np.zeros(n); k = 1
    while k * f < SR / 2.2 and k < 60:
        out += np.sin(2 * np.pi * k * (f * t + ph)) / k; k += 1
    return out * 2 / np.pi

def lowpass(x, cutoff, order=2):
    cutoff = min(cutoff, SR / 2 * 0.95)
    b, a = butter(order, cutoff / (SR / 2), 'low')
    return lfilter(b, a, x)

def highpass(x, cutoff, order=2):
    b, a = butter(order, cutoff / (SR / 2), 'high')
    return lfilter(b, a, x)

def bandpass(x, lo, hi, order=2):
    b, a = butter(order, [lo / (SR / 2), hi / (SR / 2)], 'band')
    return lfilter(b, a, x)

def sweep_lowpass(x, c0, c1, steps=24):
    """time-varying lowpass approximated in blocks (c0 → c1, exponential)."""
    n = len(x); out = np.zeros(n)
    edges = np.linspace(0, n, steps + 1).astype(int)
    zi = None
    for i in range(steps):
        c = c0 * (c1 / c0) ** (i / max(1, steps - 1))
        b, a = butter(2, min(c, SR / 2 * 0.95) / (SR / 2), 'low')
        if zi is None: zi = np.zeros(max(len(a), len(b)) - 1)
        out[edges[i]:edges[i + 1]], zi = lfilter(b, a, x[edges[i]:edges[i + 1]], zi=zi)
    return out

class Track:
    def __init__(self, seconds):
        self.n = int(seconds * SR) + SR * 4
        self.L = np.zeros(self.n); self.R = np.zeros(self.n)
    def add(self, sig, at, gain=1.0, pan=0.0):
        i = int(at * SR)
        if i >= self.n: return
        if i < 0: sig = sig[-i:]; i = 0
        sig = sig[: self.n - i] * gain
        l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
        self.L[i:i + len(sig)] += sig * l * 1.414
        self.R[i:i + len(sig)] += sig * r * 1.414
    def stereo(self):
        return np.vstack([self.L, self.R])

def reverb_ir(seconds=2.6, damp=4000, seed=1):
    r = np.random.default_rng(seed)
    n = int(seconds * SR); t = np.arange(n) / SR
    decay = np.exp(-t / (seconds / 6.9))
    irs = []
    for ch in range(2):
        noise = r.standard_normal(n) * decay
        noise = lowpass(noise, damp, 1)
        noise[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
        irs.append(noise / np.sqrt(np.sum(noise ** 2)))
    return irs

def apply_reverb(st, wet=0.3, seconds=2.6, damp=4000):
    irs = reverb_ir(seconds, damp)
    out = np.empty_like(st)
    for ch in range(2):
        w = fftconvolve(st[ch], irs[ch])[: st.shape[1]]
        out[ch] = st[ch] * (1 - wet) + w * wet * 2.2
    return out

def pingpong(st, delay_s, fb=0.4, wet=0.3, damp=3500):
    n = st.shape[1]; d = int(delay_s * SR)
    out = st.copy()
    tapL = np.zeros(n); tapR = np.zeros(n)
    src = (st[0] + st[1]) * 0.5
    src = lowpass(src, damp, 1)
    g = 1.0; side = 0
    for k in range(1, 9):
        g *= fb if k > 1 else 1.0
        off = d * k
        if off >= n or g < 0.01: break
        (tapL if side == 0 else tapR)[off:] += src[: n - off] * g
        side ^= 1
    out[0] += tapL * wet; out[1] += tapR * wet
    return out

# ---------------------------------------------------------------- instruments
def pluck(m, dur, bright=2600, decay=0.22, wave='saw'):
    n = int((dur + decay * 3) * SR)
    x = osc(mtof(m), n, wave) * 0.6 + osc(mtof(m), n, wave, 7) * 0.4
    e = env_adsr(n, 0.003, decay, 0.0, 0.05, dur + decay)
    x = x * e
    x = sweep_lowpass(x, bright, bright * 0.25, 8)
    return x

def pad(ms, dur, cutoff=1400, a=1.2, r=1.8, wave='saw', voices=3, spread=11):
    n = int((dur + r) * SR)
    out = np.zeros(n)
    for m in ms:
        for v in range(voices):
            det = (v - (voices - 1) / 2) * spread
            out += osc(mtof(m), n, wave, det)
    out /= max(1, len(ms) * voices) ** 0.5
    out = lowpass(out, cutoff, 2)
    out *= env_adsr(n, a, 0.5, 0.85, r, dur)
    return out

def sub(m, dur, a=0.01, r=0.12):
    n = int((dur + r) * SR)
    x = osc(mtof(m), n, 'sine', 0, 0.0) + 0.25 * osc(mtof(m) * 2, n, 'sine', 0, 0.0)
    return x * env_adsr(n, a, 0.1, 0.8, r, dur)

def bell(m, dur=1.6):
    n = int(dur * SR)
    f = mtof(m); t = np.arange(n) / SR
    x = (np.sin(2 * np.pi * f * t) * np.exp(-t / 0.9)
         + 0.5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.35)
         + 0.25 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / 0.15))
    x[: 60] *= np.linspace(0, 1, 60)
    return x * 0.5

def kick(soft=1.0):
    n = int(0.45 * SR); t = np.arange(n) / SR
    f = 46 + 90 * np.exp(-t / 0.03)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t / 0.16)
    return x * soft

def hat(length=0.05, cut=8000):
    n = int(length * 3 * SR); t = np.arange(n) / SR
    x = highpass(rng.standard_normal(n), cut, 2) * np.exp(-t / length)
    return x * 0.5

def shaker(length=0.07):
    n = int(length * 3 * SR); t = np.arange(n) / SR
    x = bandpass(rng.standard_normal(n), 3500, 9000) * np.exp(-t / length) * np.minimum(1, t / 0.008)
    return x * 0.5

def finish(st, path_wav, target=-16.0):
    st = st / (np.max(np.abs(st)) + 1e-9) * 0.89
    # gentle loudness normalization (RMS-based)
    rms = np.sqrt(np.mean(st ** 2)); want = 10 ** (target / 20)
    st = np.tanh(st * (want / rms) * 0.9) * 0.95
    from scipy.io import wavfile
    wavfile.write(path_wav, SR, (st.T * 32767).astype(np.int16))
