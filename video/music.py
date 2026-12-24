"""Composes assets/music.m4a from scratch: an old game console playing a hopping tune, with a toy piano on top.
Every sound is made by code. Nothing is sampled, so there is nothing to license. Needs numpy and ffmpeg.   python3 video/music.py [seconds]"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR, BPM = 44100, 140
BEAT = 60 / BPM
LENGTH = float(sys.argv[1]) if len(sys.argv) > 1 else 80.0
BARS = int((LENGTH - 3.5) / (4 * BEAT))
N = int(SR * LENGTH)
rng = np.random.default_rng(7)
mix, echo = np.zeros((N, 2)), np.zeros((N, 2))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def put(s, at, gain, pan=0.0, wet=0.0):
    i = int(at * SR)
    if 0 <= i < N:
        s = s[: N - i, None] * gain * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)])
        mix[i : i + len(s)] += s
        echo[i : i + len(s)] += s * wet


def pulse(m, beats, duty=0.25, fade=5.0, slide=0.0):
    """A soft-edged pulse wave, built from its harmonics so it does not hiss."""
    n = int(SR * beats * BEAT)
    t = np.arange(n) / SR
    f = hz(m + slide * np.exp(-t * 28) + 0.12 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.18) * 5, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = sum(np.sin(np.pi * k * duty) / k * np.cos(k * ph) / (1 + (k / 11) ** 2) for k in range(1, max(2, min(26, int(15000 / hz(m))))))
    return s * np.exp(-fade * t) * np.minimum(1, t * 500) * np.clip((n / SR - t) * 200, 0, 1)


def triangle(m, beats):
    n = int(SR * beats * BEAT)
    t = np.arange(n) / SR
    return sum((-1) ** k / (2 * k + 1) ** 2 * np.sin(2 * np.pi * (2 * k + 1) * hz(m) * t) for k in range(7)) * np.minimum(1, t * 400) * np.clip((n / SR - t) * 120, 0, 1)


def toy(m):
    t = np.arange(int(SR * 1.2)) / SR
    return sum(a * np.sin(2 * np.pi * hz(m) * r * t) * np.exp(-d * t) for r, a, d in [(1, 1, 5), (2.76, 0.35, 9), (5.4, 0.18, 16), (8.9, 0.07, 30)]) * np.minimum(1, t * 1500)


def hiss(long, decay, low):
    n = int(SR * long)
    s, f = np.fft.rfft(rng.normal(0, 1, n)), np.fft.rfftfreq(n, 1 / SR)
    x = np.fft.irfft(s * (f > low), n)
    return x / np.abs(x).max() * np.exp(-decay * np.arange(n) / SR)


def kick():
    t = np.arange(int(SR * 0.2)) / SR
    return np.sin(2 * np.pi * (48 * t + 5.2 * (1 - np.exp(-t * 32)))) * np.exp(-17 * t)


# D major: D, Bm, G, A | D, F#m, G, A   then a lighter middle part
A = [(38, [62, 66, 69]), (35, [59, 62, 66]), (43, [59, 62, 67]), (45, [61, 64, 69]), (38, [62, 66, 69]), (42, [61, 66, 69]), (43, [59, 62, 67]), (45, [61, 64, 69])]
B = [(43, [59, 62, 67]), (45, [61, 64, 69]), (42, [61, 66, 69]), (35, [59, 62, 66]), (43, [59, 62, 67]), (45, [61, 64, 69]), (38, [62, 66, 69]), (45, [61, 64, 67])]
# (eighth, note, length in eighths)
TUNE_A = [[(0, 74, 1), (1, 78, 1), (3, 81, 2), (6, 78, 1)], [(0, 74, 1), (1, 78, 1), (3, 83, 2), (6, 81, 2)], [(0, 79, 1), (2, 83, 1), (4, 79, 1), (5, 76, 2)], [(0, 73, 1), (1, 76, 1), (3, 81, 3)],
          [(0, 74, 1), (1, 78, 1), (3, 81, 2), (6, 86, 2)], [(0, 85, 1), (2, 81, 1), (4, 78, 3)], [(0, 79, 1), (1, 78, 1), (2, 76, 1), (3, 74, 2), (6, 79, 1)], [(0, 76, 2), (3, 73, 1), (4, 74, 1), (6, 76, 1)]]
TUNE_B = [[(0, 86, 3), (4, 83, 2)], [(0, 85, 3), (4, 81, 2), (6, 85, 1)], [(0, 81, 3), (4, 78, 3)], [(0, 83, 2), (3, 78, 3)], [(0, 79, 2), (2, 83, 2), (4, 86, 3)], [(0, 88, 2), (3, 85, 2), (6, 81, 1)], [(0, 86, 4), (6, 81, 1)], [(0, 81, 2), (3, 79, 1), (4, 76, 3)]]
for bar in range(BARS - 1):
    part, at, e = bar // 8, bar * 4 * BEAT, BEAT / 2
    middle = part % 3 == 2
    root, notes = (B if middle else A)[bar % 8]
    if bar >= 2:
        for k, step in enumerate([0, 0, 12, 0, 7, 0, 12, 7]):
            put(triangle(root + step - (12 if root + step > 52 else 0), 0.42), at + k * e, 0.34)
    for k in range(16):  # fast broken chords, the classic console trick
        if not middle or k % 2 == 0:
            put(pulse(notes[k % 3] + (12 if k % 6 > 2 else 0), 0.24, 0.125, 14), at + k * e / 2, 0.05 if bar >= 2 else 0.075, -0.4, 0.25)
    if bar >= 2:
        for k, m, long in (TUNE_B if middle else TUNE_A)[bar % 8]:
            if middle:
                put(toy(m), at + k * e, 0.17, 0.2, 0.6)
            else:
                put(pulse(m, long / 2 * 0.92, 0.5 if part % 3 else 0.25, 3.4, -1.5), at + k * e, 0.15, 0.15, 0.4)
                if part % 3 == 1:
                    put(toy(m + 12), at + k * e, 0.05, 0.5, 0.5)
    if bar >= 4 and not middle:
        for b in (0, 2, 2.75):
            put(kick(), at + b * BEAT, 0.42)
        for b in (1, 3):
            put(hiss(0.16, 30, 1500), at + b * BEAT, 0.12, 0.05)
    if bar >= 4:
        for k in range(8):
            put(hiss(0.05, 90, 6500), at + k * e, 0.05 if k % 2 else 0.03, 0.3)
    if bar % 8 == 7 and not middle:
        for k in range(6):
            put(hiss(0.09, 45, 2200), at + (2.5 + k / 4) * BEAT, 0.05 + k * 0.012, -0.2 + k * 0.08)
end = (BARS - 1) * 4 * BEAT
for k, m in enumerate([62, 66, 69, 74, 78, 81, 86]):
    put(pulse(m, 0.3, 0.25, 8), end + k * BEAT / 4, 0.12, k / 8 - 0.4, 0.5)
put(triangle(38, 4), end, 0.3)
put(toy(98), end + 7 * BEAT / 4, 0.2, 0, 0.7)
d = int(SR * BEAT * 0.75)
for k in range(1, 4):  # echo, swapping sides
    mix[d * k :] += echo[: N - d * k, :: (-1) ** k] * 0.42**k
mix = np.tanh(mix / np.abs(mix).max() * 1.4)
mix *= np.minimum(1, (N - np.arange(N)) / (SR * 1.2))[:, None] * 0.89 / np.abs(mix).max()
out = Path(__file__).parent / "assets/music.m4a"
out.parent.mkdir(exist_ok=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-af", "loudnorm=I=-17:TP=-1.5", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", str(out)], input=mix.astype("<f4").tobytes(), check=True)
print(f"{LENGTH:.1f} s, {BARS} bars")
