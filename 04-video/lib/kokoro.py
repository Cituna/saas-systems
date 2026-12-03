"""The free voice: Kokoro v1.0 run locally through kokoro-onnx. No API key, nothing spent per line.

Model files live outside the project in KOKORO_DIR (default ~/.cache/kokoro): kokoro-v1.0.onnx and
voices-v1.0.bin from the kokoro-onnx GitHub releases, tag model-files-v1.0. install.sh fetches them.
Kokoro reads the text as written: it cannot act a feeling, so punctuation carries the delivery.
"""
import os
import re
from pathlib import Path

RATE = 24000
FILES = ("kokoro-v1.0.onnx", "voices-v1.0.bin")
RELEASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"
# the first letter of a voice name is its language: a is American English, b is British English
LANGS = {"a": "en-us", "b": "en-gb", "e": "es", "f": "fr-fr", "h": "hi", "i": "it", "j": "ja", "p": "pt-br", "z": "cmn"}
# silence kept around each read: a breath before, a little more after
EDGE = (0.06, 0.12)
# Kokoro reads at most 510 phonemes at once, so a long line is read a few sentences at a time
PHONEME_LIMIT, SENTENCE_GAP = 450, 0.3
_MODEL = {}


def model_dir():
    return Path(os.path.expanduser(os.environ.get("KOKORO_DIR") or "~/.cache/kokoro"))


def load():
    """The model, loaded once per process (a few seconds)."""
    folder = model_dir()
    if folder not in _MODEL:
        missing = [f for f in FILES if not (folder / f).is_file()]
        if missing:
            raise SystemExit(f"Kokoro model files missing in {folder}: {', '.join(missing)}. Run ./install.sh, "
                             f"or download them from {RELEASE}/ into that folder, or set KOKORO_DIR to the folder that holds them.")
        try:
            from kokoro_onnx import Kokoro
        except ImportError:
            raise SystemExit("kokoro-onnx is not installed. Run ./install.sh (it makes .venv), then run video.py again.")
        _MODEL[folder] = Kokoro(str(folder / FILES[0]), str(folder / FILES[1]), espeak_config=espeak_config())
    return _MODEL[folder]


def espeak_config():
    """eSpeak NG ignores a data path of 160 characters or more and exits looking for its build folder,
    so an install in a deep folder reads a short copy of the phoneme data instead."""
    import espeakng_loader
    from kokoro_onnx import EspeakConfig
    src = os.path.realpath(espeakng_loader.get_data_path())
    if len(src) < 150:
        return None
    from importlib.metadata import version
    dest = os.path.expanduser(f"~/.cache/kokoro/espeak-ng-data-{version('espeakng-loader')}")
    if len(os.path.realpath(os.path.dirname(dest))) >= 140:
        raise SystemExit(f"the eSpeak NG data path is too long for eSpeak NG ({len(src)} characters): install this folder somewhere shorter")
    if not os.path.isfile(os.path.join(dest, "phontab")):
        import shutil
        shutil.copytree(src, dest, dirs_exist_ok=True)
    return EspeakConfig(data_path=dest)


def voices():
    return sorted(load().get_voices())


def trim(samples, rate=RATE, edge=EDGE):
    """Cut the silence before the first and after the last loud 10 ms (3% of the loudest), keeping `edge` seconds."""
    import numpy as np
    frame = rate // 100
    n = len(samples) // frame
    if not n:
        return samples
    rms = np.sqrt(np.mean(samples[:n * frame].reshape(n, frame).astype(np.float64) ** 2, axis=1))
    loud = np.nonzero(rms >= max(rms.max() * 0.03, 1e-5))[0]
    if not len(loud):
        return samples
    a = max(0, loud[0] * frame - int(edge[0] * rate))
    b = min(len(samples), (loud[-1] + 1) * frame + int(edge[1] * rate))
    return samples[a:b]


def chunks(text, size, limit=PHONEME_LIMIT):
    """The text as one piece, or, when it is too long, whole sentences grouped under the limit."""
    text = " ".join(text.split())
    if size(text) <= limit:
        return [text]
    out, cur = [], ""
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        joined = f"{cur} {sentence}".strip()
        if cur and size(joined) > limit:
            out.append(cur)
            cur = sentence
        else:
            cur = joined
    return out + [cur]


def speak(text, voice, speed=1.0):
    """One read of `text`. Returns float32 mono samples at 24000 Hz with the edges trimmed.
    The same text, voice and speed give the same read."""
    import numpy as np
    k = load()
    known = k.get_voices()
    if voice not in known:
        english = ", ".join(v for v in sorted(known) if v[:1] in "ab")
        raise SystemExit(f"no Kokoro voice \"{voice}\". English voices: {english}")
    lang = LANGS.get(voice[0], "en-us")
    parts = [np.asarray(k.create(piece, voice=voice, speed=float(speed), lang=lang)[0], dtype=np.float32)
             for piece in chunks(text, lambda t: len(k.tokenizer.phonemize(t, lang)))]
    gap = np.zeros(int(SENTENCE_GAP * RATE), np.float32)
    samples = np.concatenate([x for part in parts for x in (gap, part)][1:])
    return trim(samples)


def speech_span(samples, rate=RATE):
    """(first, last) loud 10 ms window in seconds, for placing word times inside a read."""
    import numpy as np
    frame = rate // 100
    n = len(samples) // frame
    if not n:
        return 0.0, len(samples) / rate
    rms = np.sqrt(np.mean(samples[:n * frame].reshape(n, frame).astype(np.float64) ** 2, axis=1))
    loud = np.nonzero(rms >= max(rms.max() * 0.03, 1e-5))[0]
    if not len(loud):
        return 0.0, len(samples) / rate
    return loud[0] / 100, (loud[-1] + 1) / 100


def estimate_words(text, start, end):
    """Word times by proportional estimate: each word gets time in proportion to its letters,
    with a little extra after a comma or a full stop, where the voice pauses."""
    tokens = text.split()
    if not tokens:
        return []
    weights = []
    for tok in tokens:
        letters = len(re.sub(r"[^A-Za-z0-9]", "", tok)) or 1
        pause = 3 if re.search(r"[,;:]$", tok) else 5 if re.search(r"[.!?]$", tok) else 0
        weights.append((letters + 2, pause))
    total = sum(w + p for w, p in weights)
    span = max(0.01, end - start)
    out, t = [], start
    for tok, (w, p) in zip(tokens, weights):
        dur = span * w / total
        out.append({"text": tok, "start": round(t, 3), "end": round(t + dur, 3)})
        t += dur + span * p / total
    return out
