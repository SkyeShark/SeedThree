"""Calls of a bird, cut out of longer recordings: freed of rumble and hiss, soft at both ends, all equally loud.

    python scripts/audio/bird-calls.py scripts/audio/gull.json

Writes assets/audio/<name>_1.mp3, _2 ... in the form the other birds have (32 kHz, mono, 96 kbit/s). The recipe:
  "name", "loudness" (LUFS): how loud every file is; "peak" (dB): what its highest point must not pass
  "even": by how many dB the loudest cry may stand above the whole; a louder one is turned down, so that none startles
  "calls": one file each, with a "loudness", "peak" or "even" of its own where it needs one
    "page", "license", "url"   where the recording is described, under which licence (CC0 or public domain), its sound
    "from", "to"               the piece to cut, in seconds, both in a quiet moment
    "channel"                  0 left, 1 right; without it the mean of both (microphones that stand apart weaken each other)
    "above", "below"           the bird's voice in Hz; what lies outside is rumble or hiss
    "hiss"                     by how many dB goes down what sounds on between the calls
    "end"                      in how many seconds the last call fades
    "without"                  knocks between the calls that are taken out: [from, to] for each, in seconds as above
The recordings are fetched once into tmp/audio. Needs ffmpeg and Python 3 with numpy.
"""
import site; site.ENABLE_USER_SITE = True; site.addsitedir(site.getusersitepackages())
import json, os, re, subprocess, sys, urllib.request
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SR, N, HOP = 32000, 1024, 256
LEAD, TAIL = 0.35, 0.8  # silence before the first call and after the last: ambience.js fades in and out for as long, and would swallow a call that stood there


def ffmpeg(*words, sound=None):
    """Runs ffmpeg, on the samples `sound` if there are any; returns what it writes and what it says."""
    given = ['-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-'] if sound is not None else []
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-y', *given, *words], input=None if sound is None else sound.astype(np.float32).tobytes(), capture_output=True, check=True)
    return r.stdout, r.stderr.decode(errors='replace')


def fetch(url, page):
    path = os.path.join(ROOT, 'tmp', 'audio', re.sub(r'\W+', '_', page.split('//')[1]).strip('_') + os.path.splitext(url)[1])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if not os.path.exists(path):
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=120) as r, open(path, 'wb') as f: f.write(r.read())
    return path


def read(path, channel=None):
    pick = ['-ac', '1'] if channel is None else ['-af', f'pan=mono|c0=c{channel}']
    return np.frombuffer(ffmpeg('-i', path, *pick, '-ar', str(SR), '-f', 'f32le', '-')[0], np.float32).astype(float)


def loudness(x):
    """Integrated loudness (LUFS, EBU R 128) and true peak (dB)."""
    _, said = ffmpeg('-af', 'ebur128=peak=true', '-f', 'null', '-', sound=x)
    return [float(re.findall(rf'{word}:\s+(-?[\d.]+)', said)[-1]) for word in ('I', 'Peak')]


def cleaned(x, above, below, hiss):
    """The recording without what sounds on between the calls, and without what lies outside the bird's voice."""
    w = np.sqrt(np.hanning(N + 1)[:N]); y = np.pad(x, N); at = range(0, len(y) - N, HOP)
    S = np.array([np.fft.rfft(y[i:i + N] * w) for i in at]); P = np.abs(S) ** 2
    # how loud each pitch sounds on: a quarter of the time nobody calls (and 0.2877 is a noise's lowest quarter against its mean)
    steady = np.quantile(P, 0.25, axis=0) / 0.2877
    over = P / (1.6 * np.convolve(np.pad(steady, 2, 'edge'), np.ones(5) / 5, 'valid') + 1e-14)

    def wiener(order):
        g, last = np.zeros_like(over), np.zeros(over.shape[1])
        for t in order:
            stands_out = 0.96 * last + 0.04 * np.maximum(over[t] - 1, 0)
            g[t] = stands_out / (1 + stands_out); last = g[t] ** 2 * over[t]
        return g
    # forwards it is late at the beginning of a call, backwards at its end: the larger of the two keeps both
    g = np.maximum(wiener(range(len(over))), wiener(range(len(over) - 1, -1, -1)))
    g = np.maximum(np.apply_along_axis(np.convolve, 1, g, [0.25, 0.5, 0.25], 'same'), 10 ** (-hiss / 20))
    f = np.fft.rfftfreq(N, 1 / SR) + 1e-3; g /= np.sqrt((1 + (above / f) ** 24) * (1 + (f / below) ** 16))
    out = np.zeros(len(y))
    for i, s in zip(at, S * g): out[i:i + N] += np.fft.irfft(s) * w
    return out[N:N + len(x)] * 2 * HOP / N


def call(c):
    """One piece of a recording, cleaned, with soft ends and the silence round it."""
    x = read(fetch(c['url'], c['page']), c.get('channel')); a, b = int(c['from'] * SR), int(c['to'] * SR)
    near = max(0, a - 4 * SR)  # (what sounds on is measured in the four seconds round the piece, not in the whole recording)
    y = cleaned(x[near:b + 4 * SR], c.get('above', 300), c.get('below', 12000), c.get('hiss', 14))[a - near:b - near]
    for p, q in c.get('without', []): y *= np.interp(np.arange(len(y)) / SR + c['from'], [p - 0.01, p, q, q + 0.01], [1, 0, 0, 1])
    for n, end in ((int(0.03 * SR), y), (int(c.get('end', 0.15) * SR), y[::-1])): end[:n] *= 0.5 - 0.5 * np.cos(np.pi * (np.arange(n) + 0.5) / n)
    return np.r_[np.zeros(int(LEAD * SR)), y, np.zeros(int(TAIL * SR))]


def evened(x, most):
    """The call with no cry more than `most` dB above the loudness of the whole: turned down slowly, as a hand at the control would do it."""
    n = SR // 200; hand = np.hanning(26); hand /= hand.sum(); at = np.arange(len(x)) / n - 0.5  # (steps of 5 ms, a hand that takes an eighth of a second)
    for _ in range(8):  # (what is turned down counts less in the whole, so again until it holds)
        level = 10 * np.log10(np.convolve((x[:len(x) // n * n].reshape(-1, n) ** 2).mean(1), hand, 'same') + 1e-12)
        down = np.convolve(np.maximum(level - loudness(x)[0] - most, 0), hand, 'same')
        x = x * 10 ** (-np.interp(at, np.arange(len(down)), down) / 20)
    return x


if __name__ == '__main__':
    recipe = json.load(open(sys.argv[1], encoding='utf-8'))
    for n, c in enumerate(({**recipe, **c} for c in recipe['calls']), 1):
        assert c['license'] in ('CC0', 'public domain'), c['page']
        y = evened(call(c), c.get('even', 99)); heard, top = loudness(y); up = c['loudness'] - heard
        assert top + up <= c['peak'], f"{c['page']}: {top + up:.1f} dB at its highest"
        name = f"{recipe['name']}_{n}.mp3"; path = os.path.join(ROOT, 'assets', 'audio', name)
        ffmpeg('-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '96k', path, sound=y * 10 ** (up / 20) / 0.95)  # (the encoder itself takes away 5 %)
        heard, top = loudness(read(path)); print(f"{name} {len(y) / SR:5.2f} s {os.path.getsize(path) / 1000:4.0f} KB {heard:6.1f} LUFS, peak {top:5.1f} dB   {c['page']}")
