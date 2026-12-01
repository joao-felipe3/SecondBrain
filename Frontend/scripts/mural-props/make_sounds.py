"""Sintetiza o som da espada saindo do suporte e voltando (numpy; sem amostras de terceiros).

Uso (na pasta Frontend):  python scripts/mural-props/make_sounds.py [--variants PASTA]

Grava public/vfx/sword-draw.wav (a variante em uso, CHOSEN). Os tempos acompanham a animação da
espada em MuralProps.vue: sobe nos primeiros 0,35 s e bate de volta no suporte aos 0,97 s.
"""

import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'vfx' / 'sword-draw.wav'
RATE = 44100
LENGTH = 1.5
LANDING = 0.97
CHOSEN = 'desembainhar'


def silence():
    return np.zeros(int(RATE * LENGTH))


def add(track, at, sound):
    start = int(at * RATE)
    end = min(len(track), start + len(sound))
    track[start:end] += sound[: end - start]


def time(duration):
    return np.arange(int(duration * RATE)) / RATE


def band(signal, frequency, q):
    """Filtro passa-faixa de segunda ordem com frequência que pode variar no tempo."""
    frequency = np.broadcast_to(frequency, signal.shape)
    out = np.zeros_like(signal)
    x1 = x2 = y1 = y2 = 0.0
    for i, x in enumerate(signal):
        w = 2 * np.pi * frequency[i] / RATE
        alpha = np.sin(w) / (2 * q)
        a0 = 1 + alpha
        y = (alpha * x - alpha * x2 + 2 * np.cos(w) * y1 - (1 - alpha) * y2) / a0
        out[i] = y
        x2, x1, y2, y1 = x1, x, y1, y
    return out


def ring(random, partials, duration):
    """Metal vibrando: parciais fora da série harmônica, cada uma em par levemente desafinado."""
    t = time(duration)
    out = np.zeros_like(t)
    for frequency, level, decay in partials:
        for detune in (-1.7, 1.9):
            phase = random.uniform(0, 2 * np.pi)
            out += level / 2 * np.sin(2 * np.pi * (frequency + detune) * t + phase) * np.exp(-t / decay)
    return out * np.minimum(1, t / 0.004)


def scrape(random, duration, low, high):
    """Lâmina raspando: ruído agudo que sobe de tom, com o atrito irregular."""
    t = time(duration)
    noise = random.normal(0, 1, len(t))
    sweep = low * (high / low) ** (t / duration)
    body = band(noise, sweep, 2.4) + 0.6 * band(noise, sweep * 1.9, 5)
    grain = np.interp(t, np.arange(0, duration, 1 / 260), random.uniform(0.35, 1,
                      len(np.arange(0, duration, 1 / 260))))
    envelope = np.minimum(1, t / 0.035) * np.clip((duration - t) / 0.07, 0, 1)
    return body * grain * envelope


def clack(random, level=1.0):
    """A espada assentando no suporte: batida de madeira com um toque de metal."""
    t = time(0.25)
    wood = band(random.normal(0, 1, len(t)), 620, 1.6) * np.exp(-t / 0.022) * 2.2
    thump = np.sin(2 * np.pi * 185 * t) * np.exp(-t / 0.045) * 0.7
    tick = ring(random, [(1930, 0.2, 0.05), (3410, 0.12, 0.03)], 0.25)
    return (wood + thump + tick) * level


def desembainhar(random):
    track = silence()
    add(track, 0.0, scrape(random, 0.36, 1500, 5600) * 0.9)
    add(track, 0.29, ring(random, [(2093, 0.30, 0.34), (3136, 0.24, 0.30), (4435, 0.17, 0.22),
                                   (5919, 0.10, 0.16), (7460, 0.06, 0.10)], 0.9))
    add(track, LANDING, clack(random, 0.8))
    return track, 0.5


def tinido(random):
    track = silence()
    base = 1046
    add(track, 0.05, ring(random, [(base, 0.28, 0.55), (base * 2.76, 0.30, 0.38),
                                   (base * 5.40, 0.14, 0.20), (base * 8.93, 0.06, 0.09)], 1.2))
    add(track, 0.05, band(random.normal(0, 1, int(0.03 * RATE)), 4200, 1.2)
        * np.exp(-time(0.03) / 0.006) * 1.2)
    add(track, LANDING, clack(random, 0.5))
    return track, 0.45


def discreto(random):
    track = silence()
    add(track, 0.0, scrape(random, 0.30, 900, 2300) * 0.6)
    add(track, LANDING, clack(random, 1.0))
    return track, 0.35


VARIANTS = {'desembainhar': desembainhar, 'tinido': tinido, 'discreto': discreto}


def write(path, track, peak):
    data = np.clip(track / np.abs(track).max() * peak, -1, 1)
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), 'wb') as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((data * 32767).astype('<i2').tobytes())


def main():
    folder = Path(sys.argv[sys.argv.index('--variants') + 1]) if '--variants' in sys.argv else None
    for name, build in VARIANTS.items():
        if name != CHOSEN and not folder:
            continue
        track, peak = build(np.random.default_rng(11))
        if folder:
            write(folder / f'espada-{name}.wav', track, peak)
        if name == CHOSEN:
            write(OUT, track, peak)
    print('ok', OUT)


if __name__ == '__main__':
    main()
