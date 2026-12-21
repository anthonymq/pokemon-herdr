#!/usr/bin/env python3
"""The shiny encounter's sparkle chime, an original tone: a quick rising arpeggio of soft square
blips with a shimmer on top. Writes a WAV; encode it with lame for Herdr, which plays MP3 only:

    python3 scripts/shiny-chime.py /tmp/shiny.wav
    lame --quiet -V 4 /tmp/shiny.wav mods/pokedex-agents/sounds/shiny.mp3
"""
import sys
import wave

import numpy as np

RATE = 44100
NOTES = [988, 1319, 1661, 1976, 2637]  # B5 E6 G#6 B6 E7
STEP_SECONDS = 0.065
LENGTH = 0.95


def blip(freq, dur):
    t = np.arange(int(RATE * dur)) / RATE
    square = np.sign(np.sin(2 * np.pi * freq * t)) * 0.35 + np.sin(2 * np.pi * freq * t) * 0.65
    return square * np.exp(-t * 9)


out = np.zeros(int(RATE * LENGTH))
for i, f in enumerate(NOTES):
    start = int(RATE * i * STEP_SECONDS)
    b = blip(f, LENGTH - i * STEP_SECONDS)
    out[start:start + len(b)] += b * (0.55 if i < len(NOTES) - 1 else 0.8)

t = np.arange(len(out)) / RATE
shimmer_from = len(NOTES) * STEP_SECONDS
gate = (t > shimmer_from) * (np.sin(2 * np.pi * 22 * t) > 0)
out += np.sin(2 * np.pi * 3951 * t) * gate * np.exp(-(t - shimmer_from).clip(0) * 6) * 0.18

out *= 0.8 / np.max(np.abs(out))
fade = int(RATE * 0.02)
out[-fade:] *= np.linspace(1, 0, fade)

with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(RATE)
    w.writeframes((out * 32767).astype("<i2").tobytes())
